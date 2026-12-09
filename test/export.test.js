// Export test. Uses the real drawing modules when they exist, small stand-ins otherwise.
// The board and the book are always stand-ins here (their own tests cover them).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { exportBrand, buildTokens, tokensToCss } from '../src/lib/export.js';
import { tools } from '../src/tools/export.js';

const lib = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'lib');
const real = existsSync(path.join(lib, 'geometry.js')) && existsSync(path.join(lib, 'wordmark.js'));

const spec = {
  slug: 'atelier-nord',
  name: 'Atelier Nord',
  business: { description: 'Bike repair shop that opens at 6 am for commuters.', facts: ['Opens at 6 am'] },
  sentence: 'Fixed before your first train.',
  symbol: { shapes: [{ type: 'circle', cx: 12, cy: 12, r: 9 }, { type: 'rect', x: 11, y: 3, w: 2, h: 9, op: 'subtract' }], meaning: 'A clock at six' },
  wordmark: { text: 'Atelier Nord', font: 'archivo', weight: 600 },
  palette: [
    { name: 'Night Ink', hex: '#10141F', role: 'ink', share: 30 },
    { name: 'Dawn Paper', hex: '#F4F1EA', role: 'paper', share: 50 },
    { name: 'Signal Lime', hex: '#B6E332', role: 'primary', share: 20 },
  ],
  type: { display: 'archivo', text: 'dm-sans' },
};

const box = (w, h, fill, bg) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${bg ? `<rect width="${w}" height="${h}" fill="${bg}"/>` : ''}<circle cx="${w / 2}" cy="${h / 2}" r="${Math.min(w, h) / 3}" fill="${fill ?? '#B6E332'}"/></svg>`;

const stubs = {
  symbolToSvg: (s, { size = 512, colour, background } = {}) => box(size, size, colour, background),
  svgToPng: (svg, size) => sharp(Buffer.from(svg)).resize({ width: size }).png().toBuffer(),
  wordmarkToSvg: (s, { colour } = {}) => ({ svg: box(800, 200, colour), width: 800, height: 200 }),
  lockupSvg: (s, { layout, colour, background } = {}) => (layout === 'stacked' ? box(600, 700, colour, background) : box(1200, 300, colour, background)),
  listFonts: () => [
    { id: 'archivo', family: 'Archivo', style: 'sans' },
    { id: 'dm-sans', family: 'DM Sans', style: 'sans' },
  ],
};
const renderStubs = {
  renderBoard: async (s, dir) => {
    const p = path.join(dir, 'board.png');
    await writeFile(p, await sharp({ create: { width: 8, height: 8, channels: 3, background: '#10141F' } }).png().toBuffer());
    return p;
  },
  renderBook: async (s, dir) => {
    const pdf = path.join(dir, 'book.pdf');
    await writeFile(pdf, '%PDF-1.4\n');
    return { pdf, pages: [] };
  },
  closeBrowser: async () => {},
};
const deps = real ? renderStubs : { ...stubs, ...renderStubs };

const logoNames = ['symbol', 'wordmark', 'lockup-horizontal', 'lockup-stacked'].flatMap((n) => [n, `${n}-inverse`]);
const expected = [
  'spec.json', 'tokens.css', 'tokens.json', 'favicon.svg', 'favicon-16.png', 'favicon-32.png', 'favicon-180.png', 'board.png', 'book.pdf',
  ...logoNames.flatMap((n) => [`logo/${n}.svg`, `logo/${n}.png`, `logo/${n}-512.png`]),
];

test(`exportBrand writes the whole folder (${real ? 'real' : 'stand-in'} drawing modules)`, async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'charte-export-'));
  try {
    const res = await exportBrand(spec, dir, deps);
    assert.equal(res.dir, dir);
    for (const f of expected) assert.ok(res.files.includes(f), `missing ${f}`);
    assert.deepEqual(res.skipped, []);

    for (const n of logoNames) {
      const svg = await readFile(path.join(dir, 'logo', `${n}.svg`), 'utf8');
      assert.match(svg, /<svg/);
      assert.equal((await sharp(path.join(dir, 'logo', `${n}.png`)).metadata()).width, 1024);
      assert.equal((await sharp(path.join(dir, 'logo', `${n}-512.png`)).metadata()).width, 512);
    }
    assert.notEqual(await readFile(path.join(dir, 'logo/symbol.svg'), 'utf8'), await readFile(path.join(dir, 'logo/symbol-inverse.svg'), 'utf8'));
    assert.match(await readFile(path.join(dir, 'logo/wordmark-inverse.svg'), 'utf8'), /<rect [^>]*fill="#10141F"\/>/);
    for (const size of [16, 32, 180]) {
      const meta = await sharp(path.join(dir, `favicon-${size}.png`)).metadata();
      assert.equal(meta.width, size);
      assert.equal(meta.height, size);
    }

    const saved = JSON.parse(await readFile(path.join(dir, 'spec.json'), 'utf8'));
    assert.equal(saved.slug, 'atelier-nord');
    assert.equal(saved.symbol.grid, 24); // defaults filled in

    const tokens = JSON.parse(await readFile(path.join(dir, 'tokens.json'), 'utf8'));
    assert.equal(tokens.colour.primary, '#B6E332');
    assert.equal(tokens.colour['signal-lime'], '#B6E332');
    assert.equal(tokens.font.display.family, 'Archivo');
    assert.equal(tokens.scale.size.base, '1rem');
    const css = await readFile(path.join(dir, 'tokens.css'), 'utf8');
    assert.match(css, /--colour-ink: #10141F;/);
    assert.match(css, /--font-text: "DM Sans", system-ui, sans-serif;/);
    assert.match(css, /--type-lg: 1\.563rem;/);

    // Running it again gives the same folder.
    const again = await exportBrand(spec, dir, deps);
    assert.deepEqual(again.files, res.files);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('missing board and book are reported, not fatal', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'charte-export-'));
  try {
    const res = await exportBrand(spec, dir, { ...stubs, renderBoard: undefined, renderBook: undefined, closeBrowser: undefined });
    assert.equal(res.board, null);
    assert.equal(res.skipped.length, 2);
    assert.ok((await stat(path.join(dir, 'tokens.css'))).size > 0);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('a bad spec is refused before anything is written', async () => {
  await assert.rejects(() => exportBrand({ ...spec, slug: 'Bad Slug' }, path.join(tmpdir(), 'charte-never'), deps));
  assert.equal(existsSync(path.join(tmpdir(), 'charte-never')), false);
});

test('tokens: unknown font id falls back to the id, accents in colour names are flattened', async () => {
  const t = await buildTokens(
    { ...spec, palette: [...spec.palette, { name: 'Bleu Élan', hex: '#2244FF', role: 'accent', share: 0 }], type: { display: 'mystery', text: 'dm-sans' } },
    stubs.listFonts,
  );
  assert.equal(t.font.display.family, 'mystery');
  assert.equal(t.colour['bleu-elan'], '#2244FF');
  assert.match(tokensToCss(t), /--colour-accent: #2244FF;/);
});

test('export_brand tool returns the file list and the board image', async () => {
  const tool = tools.find((t) => t.name === 'export_brand');
  assert.ok(tool.inputSchema.spec && tool.inputSchema.out_dir);
  if (!real) return; // the handler needs the real modules
  const dir = await mkdtemp(path.join(tmpdir(), 'charte-export-'));
  try {
    const res = await tool.handler({ spec, out_dir: dir });
    assert.match(res.content[0].text, /logo\/lockup-horizontal\.svg/);
    const img = res.content.find((c) => c.type === 'image');
    if (img) assert.equal(img.mimeType, 'image/png');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
