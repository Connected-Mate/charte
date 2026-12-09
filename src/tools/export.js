// export_brand: writes the full brand folder and shows the board.
import { readFile } from 'node:fs/promises';
import { z } from 'zod';
import { BrandSpec } from '../spec.js';
import { exportBrand } from '../lib/export.js';

export const tools = [
  {
    name: 'export_brand',
    description:
      'Last step. Writes the whole brand folder: spec.json, logo files (symbol, wordmark, horizontal and stacked lockups, inverse variants; SVG + PNG 1024 and 512), favicons (16, 32, 180, svg), tokens.css and tokens.json (colours, font families, type scale), board.png and the 15-page book.pdf. Returns the file list and the board image. Run check_brand first and export only once it passes.',
    inputSchema: {
      spec: BrandSpec.describe('The complete brand spec'),
      out_dir: z.string().optional().describe('Absolute folder to write into. Default: ~/Documents/Charte/<slug>/ (or $CHARTE_OUT/<slug>/)'),
    },
    handler: async ({ spec, out_dir }) => {
      const { dir, files, board, skipped } = await exportBrand(spec, out_dir);
      const lines = [`Brand exported to ${dir}`, `${files.length} files:`, ...files.map((f) => `- ${f}`)];
      if (skipped.length) lines.push('', 'Not made:', ...skipped.map((s) => `- ${s}`));
      const content = [{ type: 'text', text: lines.join('\n') }];
      if (board) {
        const png = await readFile(board);
        content.push({ type: 'image', data: png.toString('base64'), mimeType: 'image/png' });
      }
      return { content };
    },
  },
];
