// MCP tool: render_book — the 15-page brand guidelines PDF, plus a contact sheet to look at.
import path from 'node:path';
import sharp from 'sharp';
import { z } from 'zod';
import { BrandSpec } from '../spec.js';
import { renderBook, PAGE_COUNT } from '../render/book.js';
import { closeBrowser } from '../render/browser.js';
import { brandDir } from '../lib/out.js';

export const tools = [
  {
    name: 'render_book',
    description:
      'Render the brand book: a 15-page landscape guidelines PDF built like a classic graphics standards manual, with real text and vector logos. ' +
      'Pages: cover, the idea (the sentence, large), the logo, construction on the grid, clear space and minimum size (16 px favicon shown), misuse (drawn with the real logo), ' +
      'what the symbol means, colour, proportions and contrast pairs with their ratios, typography, brand world, imagery (the owner\'s photos in brand colours), brand in use ×2, close. ' +
      'Writes book.pdf, book/page-01.png … page-15.png and book/contact-sheet.png. Returns the contact sheet of the 15 pages so you can look at it, plus the paths. ' +
      'Read every page like a client would: a page that looks empty or a logo that breaks means the spec needs fixing, not the book.',
    inputSchema: {
      spec: BrandSpec.describe('The full brand spec'),
      outDir: z.string().optional().describe('Folder to write book.pdf and book/ into. Default: ~/Documents/Charte/<slug>/ (or $CHARTE_OUT/<slug>/)'),
    },
    async handler({ spec, outDir }) {
      const dir = outDir ?? brandDir(spec.slug);
      let book;
      try {
        book = await renderBook(spec, dir);
      } finally {
        await closeBrowser();
      }
      // The file is full size; the copy sent back is smaller so it stays light to look at.
      const preview = await sharp(book.contactSheet).resize({ width: 1800 }).png({ compressionLevel: 9 }).toBuffer();
      return {
        content: [
          { type: 'image', data: preview.toString('base64'), mimeType: 'image/png' },
          {
            type: 'text',
            text: `Brand book written to ${book.pdf} (${PAGE_COUNT} pages, 16:10 landscape, selectable text, vector logos).\n` +
              `Page previews: ${path.dirname(book.pages[0])}/page-01.png … page-${PAGE_COUNT}.png\nContact sheet: ${book.contactSheet}`,
          },
        ],
      };
    },
  },
];
