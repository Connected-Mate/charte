// Brand book: renders the real PDF and previews with the real modules.
// BOOK_SAMPLE_DIR=<dir> also keeps book-sample.png (contact sheet), book-sample.pdf and the pages in that folder.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, rm, copyFile, readFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { PDFDocument, PDFDict, PDFName, PDFRawStream } from 'pdf-lib';
import { parseSpec } from '../src/spec.js';
import { renderBook, PAGE, PAGE_COUNT } from '../src/render/book.js';
import { closeBrowser } from '../src/render/browser.js';
import { tools } from '../src/tools/book.js';

const fixtures = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures');

// An invented business: a bouldering gym built inside a disused tram terminus.
export const sampleSpec = parseSpec({
  slug: 'last-stop',
  name: 'Last Stop',
  business: {
    description: 'A bouldering gym inside the old Line 12 tram terminus. The climbing walls stand on the original rails, one sector per track, and the doors close when the last tram of the night has gone by.',
    facts: ['Built inside the former Line 12 tram terminus', 'Twelve tracks, twelve climbing sectors', 'Closes with the last tram of the night'],
    competitors: [
      { name: 'Block Party', colours: ['#FF5A1F', '#1B1B1B'] },
      { name: 'Vertical Lab', colours: ['#2D5BFF', '#FFFFFF'] },
      { name: 'Granite', colours: ['#C62828', '#F5F5F5'] },
    ],
    audience: 'People who climb after work and come by tram',
    locale: 'en',
  },
  sentence: 'The only gym where the tram line ends and keeps going, straight up the wall.',
  tagline: 'End of the line. Start of the wall.',
  direction: { title: 'Rails that leave the ground', rationale: 'Two tram rails run flat, then turn and climb. The route does not stop at the terminus; it changes direction.' },
  symbol: {
    grid: 24,
    meaning: 'Two tram rails that leave the ground and climb the wall; the dot is the first hold.',
    shapes: [
      { type: 'rect', x: 2, y: 18, w: 8, h: 3 },
      { type: 'arc', cx: 10, cy: 10, r: 9.5, start: 90, end: 180, width: 3 },
      { type: 'rect', x: 18, y: 2, w: 3, h: 8 },
      { type: 'rect', x: 2, y: 12.5, w: 8, h: 3 },
      { type: 'arc', cx: 10, cy: 10, r: 4, start: 90, end: 180, width: 3 },
      { type: 'rect', x: 12.5, y: 2, w: 3, h: 8 },
      { type: 'circle', cx: 5.5, cy: 5.5, r: 2.6, fill: 'accent' },
    ],
  },
  wordmark: { text: 'Last Stop', font: 'familjen-grotesk', weight: 700, tracking: -10, case: 'as-is', tweak: { letter: 3, kind: 'extend', note: 'the t reaches up like a rail' } },
  palette: [
    { name: 'Platform', hex: '#F2F0E6', role: 'paper', share: 44, note: 'The lit hall. Backgrounds, breathing room.' },
    { name: 'Depot Green', hex: '#0B5D46', role: 'primary', share: 24, note: 'The paint of the old trams. The logo, big surfaces.' },
    { name: 'Tunnel', hex: '#12181C', role: 'ink', share: 20, note: 'Text and the dark ground.' },
    { name: 'Signal', hex: '#EDE63A', role: 'accent', share: 8, note: 'The first hold. One spot per layout.' },
    { name: 'Ballast', hex: '#9BA5A1', role: 'support', share: 4, note: 'Quiet lines and secondary panels.' },
  ],
  type: { display: 'familjen-grotesk', text: 'instrument-sans', detail: 'dm-mono' },
  world: {
    gradient: { stops: ['#0B5D46', '#12181C', '#EDE63A'], angle: 120, grain: 0.4 },
    pattern: { kind: 'repeat', scale: 1 },
    images: ['terminus.jpg', 'horse-fair.jpg', 'wheat-field.jpg'].map((f) => path.join(fixtures, f)),
    treatment: 'duotone',
  },
  applications: ['sign', 'tote', 'social', 'poster', 'app', 'card'],
});

let tmp;
after(async () => {
  await closeBrowser();
  if (tmp) await rm(tmp, { recursive: true, force: true });
});

function pdfText(file) {
  try {
    return execFileSync('pdftotext', ['-layout', file, '-'], { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
  } catch {
    return null; // pdftotext is not installed
  }
}

test('renderBook writes a 15-page PDF with real text, 15 previews and a contact sheet', async () => {
  tmp = await mkdtemp(path.join(os.tmpdir(), 'charte-book-'));
  const book = await renderBook(sampleSpec, tmp);

  assert.equal(book.pdf, path.join(tmp, 'book.pdf'));
  const bytes = await readFile(book.pdf);
  const pdf = await PDFDocument.load(bytes);
  assert.equal(pdf.getPageCount(), PAGE_COUNT);
  const { width, height } = pdf.getPage(0).getSize();
  assert.ok(width > height, 'landscape');
  assert.ok(Math.abs(width / height - PAGE.w / PAGE.h) < 0.01, '16:10');
  assert.match(pdf.getTitle(), /Last Stop/);

  // Vector book, not screenshots: fonts are embedded, and the only bitmaps are the gradient, the photos and the favicon.
  const kinds = { Font: 0, Image: 0 };
  for (const [, obj] of pdf.context.enumerateIndirectObjects()) {
    const dict = obj instanceof PDFDict ? obj : obj instanceof PDFRawStream ? obj.dict : null;
    if (!dict) continue;
    if (dict.get(PDFName.of('Type')) === PDFName.of('Font')) kinds.Font++;
    if (dict.get(PDFName.of('Subtype')) === PDFName.of('Image')) kinds.Image++;
  }
  assert.ok(kinds.Font >= 3, `embedded fonts: ${kinds.Font}`);
  assert.ok(kinds.Image < 40, `bitmaps: ${kinds.Image}`);
  assert.ok(bytes.length < 12 * 1024 * 1024, `PDF is ${(bytes.length / 1048576).toFixed(1)} MB`);

  const text = pdfText(book.pdf);
  if (text !== null) {
    const flat = text.replace(/\s+/g, ' ');
    assert.match(flat, /straight up the wall/, 'the sentence is selectable text');
    assert.match(flat, /Depot Green/);
    assert.match(flat, /#0B5D46/);
    assert.match(flat, /Familjen Grotesk/);
    assert.match(flat, /15 \/ 15/);
    assert.equal(text.split('\f').filter((p) => p.trim()).length, PAGE_COUNT, 'every page carries text');
  }

  assert.equal(book.pages.length, PAGE_COUNT);
  for (const [i, file] of book.pages.entries()) {
    assert.equal(path.basename(file), `page-${String(i + 1).padStart(2, '0')}.png`);
    const meta = await sharp(file).metadata();
    assert.equal(meta.width, PAGE.w);
    assert.equal(meta.height, PAGE.h);
    const { channels } = await sharp(file).stats();
    assert.ok(channels.some((c) => c.stdev > 4), `page ${i + 1} is not blank`);
  }
  const sheet = await sharp(book.contactSheet).metadata();
  assert.ok(sheet.width > 2000 && sheet.height > 900);

  if (process.env.BOOK_SAMPLE_DIR) {
    const keep = process.env.BOOK_SAMPLE_DIR;
    await mkdir(path.join(keep, 'book-sample-pages'), { recursive: true });
    await copyFile(book.contactSheet, path.join(keep, 'book-sample.png'));
    await copyFile(book.pdf, path.join(keep, 'book-sample.pdf'));
    for (const f of book.pages) await copyFile(f, path.join(keep, 'book-sample-pages', path.basename(f)));
  }
});

test('a French spec with no photos, no gradient and three colours still makes 15 pages', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'charte-book-min-'));
  try {
    const spec = parseSpec({
      ...sampleSpec,
      business: { ...sampleSpec.business, locale: 'fr', facts: [], audience: undefined },
      tagline: undefined,
      direction: undefined,
      palette: sampleSpec.palette.slice(0, 3),
      symbol: { ...sampleSpec.symbol, shapes: sampleSpec.symbol.shapes.slice(0, 6) },
      wordmark: { text: 'Last Stop', font: 'familjen-grotesk' },
      type: { display: 'familjen-grotesk', text: 'instrument-sans' },
      world: {},
      applications: ['van', 'cup', 'bag', 'packaging'],
    });
    const book = await renderBook(spec, dir);
    assert.equal((await PDFDocument.load(await readFile(book.pdf))).getPageCount(), PAGE_COUNT);
    const text = pdfText(book.pdf);
    if (text !== null) assert.match(text.replace(/\s+/g, ' '), /Charte graphique/);
    if (process.env.BOOK_SAMPLE_DIR) await copyFile(book.contactSheet, path.join(process.env.BOOK_SAMPLE_DIR, 'book-sample-min.png'));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('a dark-paper palette (light ink) and a very wide name still render', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'charte-book-dark-'));
  try {
    const spec = parseSpec({
      ...sampleSpec,
      wordmark: { ...sampleSpec.wordmark, text: 'Last Stop Terminus', tweak: undefined },
      palette: [
        { name: 'Night', hex: '#221A24', role: 'paper', share: 55 },
        { name: 'Lamp', hex: '#F2C230', role: 'primary', share: 25 },
        { name: 'Chalk', hex: '#F3F3F0', role: 'ink', share: 20 },
      ],
      world: { ...sampleSpec.world, gradient: undefined },
      applications: ['card', 'van', 'cup', 'tote', 'app', 'packaging'],
    });
    const book = await renderBook(spec, dir);
    assert.equal(book.pages.length, PAGE_COUNT);
    // Page 2 is the sentence on paper: mostly dark, with light text.
    const { channels } = await sharp(book.pages[1]).stats();
    assert.ok(channels[0].mean < 90, 'the page ground is the dark paper');
    assert.ok(channels[0].max > 200, 'the text is light');
    if (process.env.BOOK_SAMPLE_DIR) {
      const keep = process.env.BOOK_SAMPLE_DIR;
      await copyFile(book.contactSheet, path.join(keep, 'book-sample-dark.png'));
      for (const n of ['04', '05', '13', '14']) await copyFile(path.join(dir, 'book', `page-${n}.png`), path.join(keep, `book-sample-dark-${n}.png`));
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('render_book tool returns the contact sheet as an image and the paths', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'charte-book-tool-'));
  try {
    const tool = tools.find((t) => t.name === 'render_book');
    assert.ok(tool?.inputSchema.spec && tool.inputSchema.outDir);
    const res = await tool.handler({ spec: sampleSpec, outDir: dir });
    const image = res.content.find((c) => c.type === 'image');
    assert.equal(image.mimeType, 'image/png');
    const meta = await sharp(Buffer.from(image.data, 'base64')).metadata();
    assert.equal(meta.width, 1800);
    assert.match(res.content.find((c) => c.type === 'text').text, /book\.pdf/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
