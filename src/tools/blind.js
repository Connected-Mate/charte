// MCP tool: blind_test — last step of the method. Someone who knows nothing sees only the board.
// The tool never judges the board itself: it sets up the test and the comparison.
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';

export const QUESTIONS = [
  'What kind of business is this?',
  'Who is it for?',
  'What would you expect to pay?',
  "What's the one thing you remember?",
  'Does anything look generic?',
];

const VIEWER_PROMPT = [
  'You are shown one image and nothing else. You know nothing about who made it or why.',
  'Look at it and answer these five questions, one or two lines each, saying only what you see:',
  ...QUESTIONS.map((q, i) => `${i + 1}. ${q}`),
  'Do not guess what the answer is supposed to be. If something is unclear, say it is unclear.',
].join('\n');

function compareStep(sentence) {
  return {
    sentence: sentence ?? '(read it from the spec: spec.sentence)',
    instruction: 'Put each answer next to the sentence. Quote the viewer\'s words; do not reinterpret them in the brand\'s favour.',
    checks: [
      'Kind of business: does the viewer name the real one? If not, the brand says something else.',
      'Who it is for: does it match the real customers in the facts?',
      'Price: is the expected price the real price level? Too cheap or too expensive both mislead.',
      'The one thing remembered: is it the idea in the sentence (the symbol, the colour, the fact)? If it is something else, or nothing, the idea is not visible yet.',
      'Generic: anything the viewer calls generic must be changed, starting with what they named.',
    ],
    verdict: 'Pass only if the business, the audience and the remembered thing all match the sentence and nothing is called generic. Otherwise say what missed, fix that part (go back to the sentence if the remembered thing is wrong), render the board again and run a new blind test with a new fresh viewer.',
  };
}

const MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' };

export const tools = [
  {
    name: 'blind_test',
    description:
      'Last step: the blind test. Give the path of the brand board image. Returns the exact five questions ' +
      '(what kind of business, who is it for, what would you expect to pay, the one thing you remember, does anything look generic), ' +
      'the instruction to run them with a fresh sub-agent that sees ONLY the image (no brief, no sentence, no spec), and how to compare the answers with the sentence. ' +
      'If the client supports MCP sampling, set use_sampling to true and the server asks a fresh model itself and returns its answers.',
    inputSchema: {
      board: z.string().describe('Absolute path of the board image (~/Documents/Charte/<slug>/board.png)'),
      sentence: z.string().optional().describe('The brand sentence, used only for the comparison step. It is never shown to the viewer.'),
      use_sampling: z.boolean().default(false).describe('Ask the client\'s model directly through MCP sampling, if the client supports it'),
    },
    // ctx is optional: { server } (the McpServer) when the loader passes it. Without it the tool returns the instructions.
    handler: async ({ board, sentence, use_sampling = false }, ctx) => {
      if (!path.isAbsolute(board)) throw new Error('give the absolute path of the board image');
      const mimeType = MIME[path.extname(board).toLowerCase()];
      if (!mimeType) throw new Error('the board must be a PNG, JPEG or WebP image');
      const info = await stat(board).catch(() => null);
      if (!info?.isFile()) throw new Error(`no board image at ${board}. Run render_board first.`);

      const low = ctx?.server?.server ?? ctx?.server;
      const canSample = Boolean(low?.getClientCapabilities?.()?.sampling) && typeof low?.createMessage === 'function';
      const compare = compareStep(sentence);
      const base = { board, questions: QUESTIONS, compare, sampling_available: canSample };

      if (use_sampling && canSample) {
        const data = (await readFile(board)).toString('base64');
        try {
          const res = await low.createMessage({
            messages: [
              { role: 'user', content: { type: 'image', data, mimeType } },
              { role: 'user', content: { type: 'text', text: VIEWER_PROMPT } },
            ],
            maxTokens: 700,
          });
          const answers = res?.content?.type === 'text' ? res.content.text : '';
          if (!answers) throw new Error('the client returned no text');
          const text = [
            'BLIND TEST: a fresh model saw only the board. Its answers, word for word:',
            '',
            answers,
            '',
            `Now compare with the sentence: ${compare.sentence}`,
            ...compare.checks.map((c) => `- ${c}`),
            compare.verdict,
          ].join('\n');
          return { content: [{ type: 'text', text }], structuredContent: { ...base, mode: 'sampling', answers, model: res.model } };
        } catch (err) {
          base.sampling_error = err.message;
        }
      }

      const text = [
        'BLIND TEST: run it now, do not answer the questions yourself (you know the brief, so your answers do not count).',
        '',
        '1. Start a fresh sub-agent with no context. Give it ONLY the image below and the prompt below. Do not give it the sentence, the name of the method, the spec or any hint.',
        `   Image: ${board}`,
        '   Prompt for the viewer:',
        ...VIEWER_PROMPT.split('\n').map((l) => `   | ${l}`),
        '',
        '2. Copy its five answers word for word.',
        '',
        `3. Compare with the sentence: ${compare.sentence}`,
        ...compare.checks.map((c) => `   - ${c}`),
        '',
        `4. ${compare.verdict}`,
        '',
        base.sampling_error
          ? `(Sampling was tried and failed: ${base.sampling_error}. Use a sub-agent as described.)`
          : canSample
            ? '(This client supports sampling: call blind_test again with use_sampling: true to let the server ask a fresh model itself.)'
            : use_sampling
              ? '(This client does not offer sampling: use a sub-agent as described.)'
              : '',
      ].join('\n').trimEnd();
      return { content: [{ type: 'text', text }], structuredContent: { ...base, mode: 'instructions', viewer_prompt: VIEWER_PROMPT } };
    },
  },
];
