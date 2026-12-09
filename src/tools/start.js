// MCP tool: brand_start — the first step of the method. It invents nothing:
// it hands Claude a worksheet built only from what the owner said.
import { z } from 'zod';
import { Competitor } from '../spec.js';
import { analyseCompetitors } from '../lib/colour.js';

const slugify = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

export const DEFAULT_BRANDS = [
  { name: 'artisan', looks_like: 'cream background, terracotta, name in a serif, thin line icon' },
  { name: 'startup', looks_like: 'purple-to-blue gradient, lowercase rounded name, soft blob' },
  { name: 'monogram', looks_like: 'one letter in a circle' },
  { name: 'luxury', looks_like: 'black, gold, thin widely spaced capitals' },
];

// What a studio needs to know before writing the sentence. Each is asked only if nothing given answers it.
const NEEDS = [
  { test: (t, b) => b.competitors.length > 0, ask: 'Who are the two or three nearest competitors (names, and their website or shop front so their colours can be measured)?' },
  { test: (t, b) => b.competitors.length === 0 || b.competitors.some((c) => c.colours.length > 0), ask: 'What are the main colours of each competitor (a link or a photo is enough)?' },
  { test: (t) => /\d/.test(t), ask: 'Give one number that is true only for you (since when, how many, how long, how far, what time).' },
  { test: (t, b) => Boolean(b.audience) || /\b(for|customers?|clients?|guests?|regulars?|neighbou?rs?|families|students|pour|clients?|habitues?|voisins?|familles)\b/i.test(t), ask: 'Who exactly comes to you, and what do they come for?' },
  { test: (t) => /\b(in|at|on|near|from|street|road|market|station|village|town|city|rue|place|quartier|marche|gare|ville|a|au|chez)\s+\p{Lu}/u.test(t), ask: 'Where exactly are you (street, neighbourhood, town), and does the place matter to what you do?' },
  { test: (t) => /\b(we|i|our|by hand|every|each|always|never|only|nous|je|notre|chaque|toujours|jamais|seulement|a la main)\b/i.test(t), ask: 'What do you do that the others nearby do not (a way of making, a rule, a habit)?' },
];

export function buildWorksheet({ name, business }) {
  const b = { facts: [], competitors: [], ...business };
  b.competitors = b.competitors.map((c) => ({ colours: [], ...c }));
  const said = [b.description, ...b.facts].join(' \n ');
  const missing = [];
  if (b.facts.length < 3) missing.push('Give at least three facts that are true only for your business (not "quality" or "passion": things a competitor could not say).');
  for (const n of NEEDS) if (missing.length < 3 && !n.test(said, b)) missing.push(n.ask);

  const hexes = b.competitors.flatMap((c) => c.colours);
  let space = null;
  if (hexes.length) {
    try {
      space = analyseCompetitors(hexes);
    } catch {
      space = null;
    }
  }

  return {
    step: 'brand_start',
    rule: 'Invent nothing. Every word of the sentence must come from the facts below. If a fact is missing, ask the owner; do not fill the gap.',
    facts: b.facts.map((text, i) => ({ id: `F${i + 1}`, text })),
    description: b.description,
    missing_facts: {
      instruction: missing.length ? 'Ask the owner these questions (three at most) before writing the sentence. Add the answers to business.facts.' : 'Nothing essential is missing. Go on.',
      questions: missing.slice(0, 3),
    },
    sentence: {
      prompt: 'Write the one sentence only this business can say, using only the facts given. Test: swap in a competitor\'s name. If the sentence is still true, it is not the sentence.',
      rules: [
        'One sentence, plain words, no adjectives of praise (best, unique, quality, passion).',
        'No number, place, name or claim that is not in the facts.',
        'Say which facts it stands on (F1, F2...).',
      ],
    },
    competitors: {
      list: b.competitors.map((c) => ({ name: c.name, colours: c.colours, ...(c.note ? { note: c.note } : {}) })),
      colours_taken: hexes,
      ...(space ? { hues_taken: space.hues, free_space: space.gaps } : {}),
      instruction: hexes.length
        ? 'These colours are owned nearby. The brand colour must come from the free space: call colour_space with this list.'
        : 'No competitor colour is known yet. Get them (ask the owner, or look at the competitors\' sites) before choosing any colour.',
    },
    directions: {
      instruction: 'Propose exactly 3 directions to the owner, then recommend one and say why in one line. Draw nothing until the owner has chosen.',
      count: 3,
      each_direction_has: {
        title: 'Two or three words',
        sentence: 'The sentence, as this direction says it (same facts, different angle)',
        symbol_idea: 'The symbol said out loud in one line: one real thing, e.g. "a loaf sliced once, the two halves are the two bakes of the day"',
        colour_space: 'Which free part of the colour space it takes, and which competitor colours it stays away from',
        type_mood: 'The feel of the letters in plain words (e.g. "heavy, tight, lowercase, like a stamp")',
      },
      the_3_must_differ: 'Different symbol idea, different colour space and different type mood in each. Three shades of the same idea is one direction.',
      recommend: 'Name the one you would pick and the fact that decides it.',
    },
    avoid: {
      instruction: 'These are the four default brands. Sharing three features with one of them means the idea is missing: go back to the sentence.',
      default_brands: DEFAULT_BRANDS,
    },
    spec_skeleton: {
      slug: slugify(name) || 'TODO-slug',
      name: name ?? 'TODO: business name',
      business: { description: b.description, facts: b.facts, competitors: b.competitors, ...(b.audience ? { audience: b.audience } : {}), locale: b.locale ?? 'en' },
      sentence: 'TODO: the one sentence, from the facts only',
      direction: { title: 'TODO: the chosen direction', rationale: 'TODO: why this one, in one line' },
      symbol: { grid: 24, shapes: [], meaning: 'TODO: what the symbol is, said out loud in one line' },
      wordmark: { text: name ?? 'TODO', font: 'TODO: id from list_fonts', weight: 500, tracking: 0, case: 'as-is' },
      palette: [
        { name: 'TODO', hex: '#000000', role: 'ink', share: 10 },
        { name: 'TODO', hex: '#FFFFFF', role: 'paper', share: 60 },
        { name: 'TODO', hex: '#000000', role: 'primary', share: 25 },
        { name: 'TODO', hex: '#000000', role: 'accent', share: 5 },
      ],
      type: { display: 'TODO: font id', text: 'TODO: font id' },
      world: {},
      applications: ['sign', 'social', 'card'],
    },
    next: 'After the owner picks a direction: colour_space → list_fonts / set_wordmark → draw_symbol → brand_world → check_brand → render_board → render_book → export_brand → blind_test.',
  };
}

export const tools = [
  {
    name: 'brand_start',
    description:
      'First step of every brand. Give what the owner said (description, facts true only for this business, nearby competitors with their colours). ' +
      'It invents nothing: it returns a worksheet. You then write the one sentence only this business can say (from the facts only), ' +
      'ask the owner the missing facts (three at most), propose exactly 3 directions (sentence, symbol idea said out loud, colour space, type mood) and recommend one. ' +
      'Also returns the four default brands to avoid and a spec skeleton to fill step by step. Never draw before the sentence exists.',
    inputSchema: {
      name: z.string().optional().describe('Name of the business, if it has one'),
      business: z.object({
        description: z.string().describe('Two or three lines, in the owner\'s words'),
        facts: z.array(z.string()).default([]).describe('Things true only for this business, as the owner said them'),
        competitors: z.array(Competitor).default([]).describe('Nearby competitors and their main colours (#RRGGBB)'),
        audience: z.string().optional(),
        locale: z.string().optional(),
      }),
    },
    handler: async ({ name, business }) => {
      const sheet = buildWorksheet({ name, business });
      const q = sheet.missing_facts.questions;
      const lines = [
        'BRAND START. Nothing is drawn yet. Work in this order:',
        q.length ? `1. Ask the owner (${q.length} question${q.length > 1 ? 's' : ''}):\n${q.map((x) => `   - ${x}`).join('\n')}` : '1. No essential fact is missing.',
        `2. ${sheet.sentence.prompt}`,
        '3. Propose exactly 3 directions (sentence, symbol idea said out loud, colour space, type mood). Recommend one.',
        `4. Stay away from the four default brands: ${DEFAULT_BRANDS.map((d) => `${d.name} (${d.looks_like})`).join('; ')}.`,
        '',
        'Worksheet and spec skeleton:',
        JSON.stringify(sheet, null, 2),
      ];
      return { content: [{ type: 'text', text: lines.join('\n') }], structuredContent: sheet };
    },
  },
];
