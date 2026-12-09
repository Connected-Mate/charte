// MCP tool: draw_symbol — draws the symbol from geometry and shows it at 512, 64 and 16 px.
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';
import { Symbol as SymbolSchema } from '../spec.js';
import { symbolToSvg, svgToPng, symbolPreviewPng } from '../lib/geometry.js';

const PaletteColour = z.looseObject({
  hex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  role: z.string().optional(),
  name: z.string().optional(),
});

export const tools = [
  {
    name: 'draw_symbol',
    description:
      'Draw the brand symbol from geometry on a square grid (default 24 units) and look at it. ' +
      'The symbol must mean ONE thing you can say out loud (put it in "meaning"), e.g. "a round loaf sliced once and shifted: top half is the 6am bake, bottom half the 3pm bake". ' +
      'Shapes are drawn in order: circle {cx,cy,r}, rect {x,y,w,h,rx}, polygon {points}, path {d}, ' +
      'arc {cx,cy,r,start,end,width} = a filled band centred on radius r (angles in degrees, 0 = 12 o\'clock, clockwise; width >= 2r gives a pie wedge, 0→360 a ring). ' +
      'Each shape takes op "add" or "subtract" (cuts it out of everything drawn before), fill (palette role or #hex) and an optional transform in grid units. ' +
      'Returns one image: construction view, 512 px, 64 px, 16 px and the 16 px enlarged — if the 16 px no longer reads as the same thing, simplify and redraw. Also returns the SVG. ' +
      'Writes nothing unless outDir is given.',
    inputSchema: {
      symbol: SymbolSchema.optional().describe('The symbol to draw. Not needed if spec is given.'),
      palette: z.array(PaletteColour).optional().describe('Brand colours, to resolve fills given as roles (primary, accent, ink, paper, support).'),
      spec: z.looseObject({}).optional().describe('A full brand spec: its symbol and palette are used.'),
      outDir: z.string().optional().describe('Brand output folder. If given, writes logo/symbol.svg, logo/symbol.png and logo/symbol-preview.png there.'),
    },
    handler: async ({ symbol, palette, spec, outDir }) => {
      const rawSymbol = symbol ?? spec?.symbol;
      if (!rawSymbol) throw new Error('give a symbol, or a spec that has one');
      const src = { symbol: SymbolSchema.parse(rawSymbol), palette: palette ?? spec?.palette ?? [] };

      const svg = symbolToSvg(src, { size: 512 });
      const preview = await symbolPreviewPng(src);
      const lines = [`Meaning: ${src.symbol.meaning}`, 'Left to right: construction, 512 px, then 64 px, 16 px, 16 px enlarged x8.'];

      if (outDir) {
        const dir = path.join(outDir, 'logo');
        await mkdir(dir, { recursive: true });
        const files = {
          'symbol.svg': svg,
          'symbol.png': await svgToPng(svg, 512),
          'symbol-preview.png': preview,
        };
        for (const [name, data] of Object.entries(files)) await writeFile(path.join(dir, name), data);
        lines.push(`Saved: ${Object.keys(files).map((f) => path.join(dir, f)).join(', ')}`);
      }

      return {
        content: [
          { type: 'image', data: preview.toString('base64'), mimeType: 'image/png' },
          { type: 'text', text: lines.join('\n') },
          { type: 'text', text: svg },
        ],
      };
    },
  },
];
