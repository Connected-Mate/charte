// MCP tool: brand_world — gradient with grain, patterns from the symbol, owner's pictures in brand colours.
import { mkdir, writeFile, access } from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';
import { Colour, Symbol as SymbolSpec, World } from '../spec.js';
import { worldSheet, photoSheet, TREATMENTS } from '../lib/world.js';

const ImageInput = z.union([
  z.string(),
  z.object({ path: z.string(), treatment: z.enum(TREATMENTS).optional() }),
]);

export const tools = [
  {
    name: 'brand_world',
    description:
      'Builds the brand world from the palette and the symbol: a mesh gradient with film grain, patterns made from the symbol, and the owner\'s own pictures printed in the brand\'s colours. Treatments: duotone, tritone, riso (two inks, halftone, slightly out of register), screenprint (3–4 flat colours), blocks (flat colour rectangles beside the subject). Returns one contact sheet, then one comparison sheet per picture (the original and every treatment, labelled) so the treatment is chosen by looking; with outDir, also writes world/*.png. Pictures are never enlarged: give them large (1600px or more). Give either the full spec, or palette + symbol (+ world).',
    inputSchema: {
      spec: z.any().optional().describe('The BrandSpec (or the part of it filled so far)'),
      palette: z.array(Colour).optional().describe('Used when no spec is given'),
      symbol: SymbolSpec.optional().describe('Used when no spec is given'),
      world: World.optional().describe('Gradient stops/grain, pattern kind, treatment. Overrides spec.world'),
      images: z.array(ImageInput).optional().describe('Absolute paths of the owner\'s pictures (or {path, treatment}). Default: spec.world.images'),
      outDir: z.string().optional().describe('Brand folder, e.g. ~/Documents/Charte/<slug>. Files go in <outDir>/world/'),
      compare: z.boolean().optional().describe('One comparison sheet per picture: original + every treatment. Default true'),
    },
    async handler(args = {}) {
      const base = args.spec && typeof args.spec === 'object' ? args.spec : {};
      const spec = {
        ...base,
        palette: args.palette ?? base.palette,
        symbol: args.symbol ?? base.symbol,
        world: World.parse({ ...(base.world ?? {}), ...(args.world ?? {}) }),
      };
      if (!Array.isArray(spec.palette) || spec.palette.length === 0) throw new Error('give a spec with a palette, or a palette');
      if (!spec.symbol?.shapes?.length) throw new Error('give a spec with a symbol, or a symbol (draw_symbol first)');
      z.array(Colour).parse(spec.palette);

      const images = (args.images ?? spec.world.images ?? []).map((i) => (typeof i === 'string' ? { path: i } : i));
      for (const img of images) {
        if (!path.isAbsolute(img.path)) throw new Error(`picture path must be absolute: ${img.path}`);
        try { await access(img.path); } catch { throw new Error(`picture not found: ${img.path}`); }
      }

      const { sheet, pieces } = await worldSheet(spec, { images });
      const compares = [];
      if (args.compare !== false) for (const img of images) compares.push(await photoSheet(spec, img.path));

      const files = [];
      if (args.outDir) {
        const dir = path.join(path.resolve(args.outDir), 'world');
        await mkdir(dir, { recursive: true });
        for (const p of pieces) {
          const file = path.join(dir, `${p.name}.png`);
          await writeFile(file, p.png);
          files.push(file);
        }
        for (let i = 0; i < compares.length; i++) {
          const file = path.join(dir, `image-${i + 1}-compare.jpg`);
          await writeFile(file, compares[i].sheet);
          files.push(file);
        }
        const sheetFile = path.join(dir, 'contact-sheet.png');
        await writeFile(sheetFile, sheet);
        files.push(sheetFile);
      }

      const notes = [...new Set([...pieces.map((p) => p.note), ...compares.map((c) => c.note)].filter(Boolean))];
      const summary = {
        pieces: pieces.map((p) => (p.source ? { name: p.name, from: p.source } : { name: p.name })),
        compare: compares.map((c, i) => ({
          picture: i + 1,
          from: c.source,
          treatments: c.pieces.map((p) => ({ name: p.treatment, inks: p.inks, note: p.fallback })),
        })),
        files,
        warnings: notes.length ? notes : undefined,
        note: files.length ? undefined : 'Nothing written: give outDir to save world/*.png',
        look: 'Check the sheet: real contrast, grain visible, the symbol readable in the patterns. For each picture, look at its comparison sheet and keep the treatment where the subject reads best and the brand colours are clear; set it in world.treatment (or per picture with {path, treatment}). For food, skin or any subject that sells on its own colour, set world.keepWarmth: true so it prints in the palette colour nearest its own instead of a cold brand colour.',
      };
      return {
        content: [
          { type: 'image', data: sheet.toString('base64'), mimeType: 'image/png' },
          ...compares.map((c) => ({ type: 'image', data: c.sheet.toString('base64'), mimeType: 'image/jpeg' })),
          { type: 'text', text: JSON.stringify(summary, null, 2) },
        ],
      };
    },
  },
];
