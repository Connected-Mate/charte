// MCP tools: list_fonts (what can be used) and set_wordmark (set the name, redraw one letter, look at it).
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { z } from 'zod';
import { Wordmark as WordmarkSchema, Symbol as SymbolSchema } from '../spec.js';
import { listFonts, wordmarkToSvg, lockupSvg, wordmarkPreviewSvg } from '../lib/wordmark.js';

const PaletteColour = z.looseObject({
  hex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  role: z.string().optional(),
  name: z.string().optional(),
});

export const tools = [
  {
    name: 'list_fonts',
    description:
      'List the open-licence fonts (all SIL OFL 1.1, free for commercial logos) that set_wordmark can use: id, style, weights and what each one feels like. ' +
      'Pick from the character of the brand sentence, not from habit.',
    inputSchema: {
      style: z.enum(['serif', 'sans', 'mono', 'display']).optional().describe('Only this kind of font.'),
    },
    handler: async ({ style } = {}) => {
      const fonts = listFonts().filter((f) => !style || f.style === style);
      const lines = fonts.map((f) => `- ${f.id} — ${f.family} (${f.style}; weights ${Object.keys(f.weights).join(', ')}; ${f.licence})\n  ${f.note}`);
      return { content: [{ type: 'text', text: `${fonts.length} fonts, all OFL-1.1 (sources and copyright: fonts/LICENCES.md).\n${lines.join('\n')}` }] };
    },
  },
  {
    name: 'set_wordmark',
    description:
      'Set the brand name in a real font, converted to vector paths, and redraw one letter so the word is the brand\'s own. Then look at it. ' +
      'wordmark = { text, font (id from list_fonts), weight, tracking (em/1000), case: as-is|lower|upper, tweak: { letter (index, from 0), kind } }. ' +
      'Tweak kinds: cut (one thin straight horizontal cut through the letter), notch (a corner bitten off), ' +
      'extend (a stroke pulled longer: ascender up, descender down, otherwise the letter is drawn out sideways), ' +
      'join (the letter is tied to the next one by a bar on the baseline), swap-symbol (the letter is replaced by the brand symbol; needs the symbol). ' +
      'The tweak should echo the idea or the symbol (a sliced loaf → cut), not decorate. ' +
      'Returns one image: the plain setting next to the redrawn one, then the horizontal and stacked lockups if a symbol is given (clear space = cap height). ' +
      'If the redrawn letter looks broken or hurts reading, change the letter or the kind. Also returns the SVG. Writes nothing unless outDir is given.',
    inputSchema: {
      wordmark: WordmarkSchema.optional().describe('The wordmark to set. Not needed if spec is given.'),
      symbol: SymbolSchema.optional().describe('The brand symbol, for the lockups and for swap-symbol.'),
      palette: z.array(PaletteColour).optional().describe('Brand colours: ink is used for the letters, paper for the background.'),
      spec: z.looseObject({}).optional().describe('A full brand spec: its wordmark, symbol and palette are used.'),
      colour: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional().describe('Draw everything in this one colour instead of the palette.'),
      background: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional().describe('Background of the check image.'),
      outDir: z.string().optional().describe('Brand output folder. If given, writes logo/wordmark.svg, logo/lockup-horizontal.svg, logo/lockup-stacked.svg and logo/wordmark-preview.png there.'),
    },
    handler: async ({ wordmark, symbol, palette, spec, colour, background, outDir }) => {
      const rawWordmark = wordmark ?? spec?.wordmark;
      if (!rawWordmark) throw new Error('give a wordmark, or a spec that has one');
      const rawSymbol = symbol ?? spec?.symbol;
      const src = {
        name: spec?.name,
        wordmark: WordmarkSchema.parse(rawWordmark),
        symbol: rawSymbol ? SymbolSchema.parse(rawSymbol) : undefined,
        palette: palette ?? spec?.palette ?? [],
      };

      const wm = wordmarkToSvg(src, { colour });
      const preview = wordmarkPreviewSvg(src, { background });
      const png = await sharp(Buffer.from(preview.svg)).png().toBuffer();
      const lockups = src.symbol
        ? { horizontal: lockupSvg(src, { layout: 'horizontal', colour }), stacked: lockupSvg(src, { layout: 'stacked', colour }) }
        : null;

      const lines = [
        `Font: ${wm.font.family} ${wm.font.weight} (${wm.font.licence}).`,
        wm.tweak
          ? `Redrawn letter: "${wm.tweak.char}" (index ${wm.tweak.letter}), ${wm.tweak.kind}${wm.tweak.how ? ` — ${wm.tweak.how}` : ''}.`
          : 'No tweak yet: as it stands this is only a font. Redraw one letter so the word is the brand\'s own.',
        lockups ? 'Image: plain vs redrawn (top), horizontal and stacked lockups (bottom).' : 'Image: plain vs redrawn. No symbol given, so no lockups.',
      ];

      if (outDir) {
        const dir = path.join(outDir, 'logo');
        await mkdir(dir, { recursive: true });
        const files = { 'wordmark.svg': wm.svg, 'wordmark-preview.png': png };
        if (lockups) {
          files['lockup-horizontal.svg'] = lockups.horizontal;
          files['lockup-stacked.svg'] = lockups.stacked;
        }
        for (const [name, data] of Object.entries(files)) await writeFile(path.join(dir, name), data);
        lines.push(`Saved: ${Object.keys(files).map((f) => path.join(dir, f)).join(', ')}`);
      }

      const svgText = ['wordmark.svg', wm.svg];
      if (lockups) svgText.push('lockup-horizontal.svg', lockups.horizontal, 'lockup-stacked.svg', lockups.stacked);
      return {
        content: [
          { type: 'image', data: png.toString('base64'), mimeType: 'image/png' },
          { type: 'text', text: lines.join('\n') },
          { type: 'text', text: svgText.join('\n') },
        ],
      };
    },
  },
];
