// MCP tool: render_board — the one image that shows the whole brand.
import path from 'node:path';
import sharp from 'sharp';
import { z } from 'zod';
import { BrandSpec } from '../spec.js';
import { renderBoard } from '../render/board.js';
import { closeBrowser } from '../render/browser.js';
import { brandDir } from '../lib/out.js';

export const tools = [
  {
    name: 'render_board',
    description:
      'Render the brand board: one 3200×2000 image with the logo on the primary colour, the symbol and its meaning, the brand world, three "brand in use" mockups (taken from spec.applications), the palette in its real proportions and the type. Returns the image so you can look at it, plus the file path. Look at it like a stranger would: if it reads as one of the four default brands, go back to the sentence.',
    inputSchema: {
      spec: BrandSpec.describe('The full brand spec'),
      outDir: z.string().optional().describe('Folder to write board.png into. Default: ~/Documents/Charte/<slug>/ (or $CHARTE_OUT/<slug>/)'),
    },
    async handler({ spec, outDir }) {
      const dir = outDir ?? brandDir(spec.slug);
      let file;
      try {
        file = await renderBoard(spec, dir);
      } finally {
        await closeBrowser();
      }
      // The file is full size; the copy sent back is smaller so it stays light to look at.
      const preview = await sharp(file).resize({ width: 1600 }).png({ compressionLevel: 9 }).toBuffer();
      return {
        content: [
          { type: 'image', data: preview.toString('base64'), mimeType: 'image/png' },
          { type: 'text', text: `Brand board written to ${file} (3200×2000).` },
        ],
      };
    },
  },
];
