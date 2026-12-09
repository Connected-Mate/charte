// Brand board: renders a real PNG with the real modules.
// If a sibling module (wordmark, world) is not there yet, a local stub stands in and the test says so.
// BOARD_SAMPLE_DIR=<dir> also keeps the rendered board (and the all-mockups board) in that folder.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, copyFile, stat } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { renderBoard, boardHtml, BOARD_W, BOARD_H } from '../src/render/board.js';
import { htmlToPng, htmlToPdf, closeBrowser, fontFaceCss, fontId } from '../src/render/browser.js';
import { tools } from '../src/tools/board.js';

// An invented business: a bike workshop that only opens at night.
export const sampleSpec = {
  slug: 'nightshift',
  name: 'Nightshift',
  business: {
    description: 'A bicycle workshop beside the central hospital, open from 9 pm to 6 am. Nurses, bakers and couriers drop a bike before their shift and ride it home fixed.',
    facts: ['Open 9 pm to 6 am only', 'Next door to the hospital staff entrance', 'Repairs are done before the customer\'s shift ends'],
    competitors: [
      { name: 'Cycle Hub', colours: ['#D0021B', '#111111'] },
      { name: 'Green Wheel', colours: ['#2E7D32', '#FFFFFF'] },
    ],
    audience: 'People who work nights and ride to work',
    locale: 'en',
  },
  sentence: 'The only workshop that fixes your bike while you work the night shift.',
  tagline: 'Fixed by sunrise.',
  direction: { title: 'Wheel and moon', rationale: 'The workshop lives at night; the wheel becomes the moon.' },
  symbol: {
    grid: 24,
    shapes: [
      { type: 'circle', cx: 12, cy: 12, r: 10 },
      { type: 'circle', cx: 16, cy: 9, r: 8, op: 'subtract' },
      { type: 'circle', cx: 16, cy: 9, r: 2.2, fill: 'accent' },
    ],
    meaning: 'A bike wheel that is also a crescent moon, with its hub lit.',
  },
  wordmark: { text: 'Nightshift', font: 'bricolage-grotesque', weight: 700, tracking: -20, case: 'as-is', tweak: { letter: 1, kind: 'swap-symbol' } },
  palette: [
    { name: 'Small Hours', hex: '#15173A', role: 'ink', share: 34 },
    { name: 'Sodium', hex: '#FF7A1A', role: 'primary', share: 30 },
    { name: 'Ward Light', hex: '#F4F1E8', role: 'paper', share: 22 },
    { name: 'Reflector', hex: '#D9FF4A', role: 'accent', share: 8 },
    { name: 'Dusk', hex: '#5B5FD6', role: 'support', share: 6 },
  ],
  type: { display: 'bricolage-grotesque', text: 'instrument-sans' },
  world: { gradient: { stops: ['#15173A', '#5B5FD6', '#FF7A1A'], angle: 160, grain: 0.4 }, pattern: { kind: 'repeat', scale: 1 }, images: [], treatment: 'duotone' },
  applications: ['sign', 'app', 'tote'],
};

const stubbed = [];
async function realOrStub(file, stub) {
  try { return await import(`../src/lib/${file}`); } catch (err) {
    if (err.code !== 'ERR_MODULE_NOT_FOUND') throw err;
    stubbed.push(file);
    return stub;
  }
}

const xml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const stubWordmark = {
  wordmarkToSvg(spec, { colour = '#000000' } = {}) {
    const width = spec.wordmark.text.length * 62;
    return { width, height: 120, svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} 120" width="${width}" height="120"><text x="0" y="92" font-family="Helvetica" font-weight="700" font-size="110" fill="${colour}">${xml(spec.wordmark.text)}</text></svg>` };
  },
  lockupSvg(spec, { colour = '#000000' } = {}) {
    const width = 150 + spec.wordmark.text.length * 62;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} 120" width="${width}" height="120"><circle cx="60" cy="60" r="56" fill="${colour}"/><text x="150" y="92" font-family="Helvetica" font-weight="700" font-size="110" fill="${colour}">${xml(spec.wordmark.text)}</text></svg>`;
  },
};
const stubWorld = {
  async gradientPng(spec, { w, h }) {
    const stops = spec.world.gradient.stops.map((c, i, a) => `<stop offset="${i / (a.length - 1)}" stop-color="${c}"/>`).join('');
    return sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">${stops}</linearGradient><rect width="100%" height="100%" fill="url(#g)"/></svg>`)).png().toBuffer();
  },
  patternSvg(spec, { w, h }) {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"><pattern id="p" width="80" height="80" patternUnits="userSpaceOnUse"><circle cx="40" cy="40" r="18" fill="#ffffff"/></pattern><rect width="100%" height="100%" fill="url(#p)"/></svg>`;
  },
  async treatImage(spec, img, { w, h }) { return sharp(img).resize(w, h, { fit: 'cover' }).png().toBuffer(); },
};

async function deps() {
  const geometry = await import('../src/lib/geometry.js');
  const wordmark = await realOrStub('wordmark.js', stubWordmark);
  const world = await realOrStub('world.js', stubWorld);
  return {
    symbolToSvg: geometry.symbolToSvg,
    wordmarkToSvg: wordmark.wordmarkToSvg, lockupSvg: wordmark.lockupSvg,
    gradientPng: world.gradientPng, patternSvg: world.patternSvg, treatImage: world.treatImage,
  };
}

const keep = process.env.BOARD_SAMPLE_DIR;
let tmp;
const tmpDir = async () => (tmp ??= await mkdtemp(path.join(os.tmpdir(), 'charte-board-test-')));

after(async () => {
  await closeBrowser();
  if (tmp) await rm(tmp, { recursive: true, force: true });
  if (stubbed.length) console.log(`NOTE: board test ran with local stubs for: ${stubbed.join(', ')}`);
});

test('browser: html → png at the asked size, fonts from fonts/ load', async () => {
  assert.equal(fontId('Bricolage Grotesque'), 'bricolage-grotesque');
  const css = fontFaceCss(['bricolage-grotesque']);
  assert.match(css, /font-family:"bricolage-grotesque"/);
  const html = (family) => `<style>${css}body{margin:0;background:#fff}</style><span id="t" style="font:700 80px '${family}',monospace">Nightshift</span>`;
  const brand = await sharp(await htmlToPng(html('bricolage-grotesque'), { w: 800, h: 200 })).raw().toBuffer({ resolveWithObject: true });
  const fallback = await sharp(await htmlToPng(html('no-such-font'), { w: 800, h: 200 })).raw().toBuffer();
  assert.deepEqual([brand.info.width, brand.info.height], [800, 200]);
  assert.ok(!brand.data.equals(fallback), 'the brand font must render differently from the fallback');
});

test('browser: html → pdf', async () => {
  const pdf = await htmlToPdf('<h1>Nightshift</h1>', { w: 800, h: 500 });
  assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
});

test('board: 3200×2000 PNG with every tile filled', async () => {
  const dir = await tmpDir();
  const file = await renderBoard(sampleSpec, dir, { deps: await deps() });
  assert.equal(file, path.join(dir, 'board.png'));
  const meta = await sharp(file).metadata();
  assert.deepEqual([meta.width, meta.height], [BOARD_W, BOARD_H]);
  // hero tile is the primary colour (sampled in its top-left corner)
  const { data } = await sharp(file).extract({ left: 60, top: 60, width: 4, height: 4 }).raw().toBuffer({ resolveWithObject: true });
  assert.deepEqual([data[0], data[1], data[2]], [0xff, 0x7a, 0x1a]);
  // no tile is left empty: every grid cell holds more than one colour
  const cells = [[40, 40, 1546, 720], [1614, 40, 1546, 720], [40, 788, 759, 640], [827, 788, 759, 640], [1614, 788, 759, 640], [2401, 788, 759, 640], [40, 1456, 1546, 504], [1614, 1456, 1546, 504]];
  for (const [left, top, width, height] of cells) {
    const { channels } = await sharp(file).extract({ left, top, width, height }).stats();
    assert.ok(channels.some((c) => c.stdev > 4), `tile at ${left},${top} looks empty`);
  }
  if (keep) await copyFile(file, path.join(keep, 'board-sample.png'));
});

test('board: every application mockup draws, any three can be asked', async () => {
  const d = await deps();
  const all = ['bag', 'cup', 'van', 'social', 'card', 'poster', 'packaging', 'sign', 'app', 'tote'];
  for (let i = 0; i < all.length; i += 3) {
    const kinds = all.slice(i, i + 3);
    const html = await boardHtml({ ...sampleSpec, applications: kinds }, { deps: d });
    for (const kind of kinds) assert.match(html, new RegExp(`data-use="${kind}"`));
    if (keep) {
      const dir = path.join(await tmpDir(), `set-${i}`);
      const file = await renderBoard({ ...sampleSpec, applications: kinds }, dir, { deps: d });
      await copyFile(file, path.join(keep, `board-mockups-${i / 3 + 1}.png`));
    }
  }
});

test('board: a brand with three colours, no world and a long sentence still renders', async () => {
  const lean = { ...sampleSpec, tagline: undefined, world: {}, palette: sampleSpec.palette.slice(0, 3), applications: ['card'] };
  const file = await renderBoard(lean, path.join(await tmpDir(), 'lean'), { deps: await deps() });
  assert.ok((await stat(file)).size > 20000);
  if (keep) await copyFile(file, path.join(keep, 'board-lean.png'));
});

test('render_board tool: returns the image and the path', async (t) => {
  try { await import('../src/lib/wordmark.js'); await import('../src/lib/world.js'); } catch { t.skip('wordmark.js / world.js not there yet'); return; }
  const tool = tools.find((x) => x.name === 'render_board');
  const dir = path.join(await tmpDir(), 'tool');
  const res = await tool.handler({ spec: sampleSpec, outDir: dir });
  const image = res.content.find((c) => c.type === 'image');
  assert.equal(image.mimeType, 'image/png');
  assert.equal((await sharp(Buffer.from(image.data, 'base64')).metadata()).width, 1600);
  assert.match(res.content.find((c) => c.type === 'text').text, /board\.png/);
  assert.ok((await stat(path.join(dir, 'board.png'))).size > 20000);
});

test('board: shows the sentence large and real facts on the mockups, on a dark-paper palette too', async () => {
  const d = await deps();
  const flipped = { ...sampleSpec, palette: sampleSpec.palette.map((c) => (c.role === 'ink' ? { ...c, hex: '#F4F1E8' } : c.role === 'paper' ? { ...c, hex: '#15173A' } : c)) };
  for (const spec of [sampleSpec, flipped]) {
    const html = await boardHtml(spec, { deps: d });
    assert.ok(html.includes('class="t-big"') && html.includes('fixes your bike while you work the night shift'), 'sentence on the type tile');
    assert.ok(html.includes('Open 9 pm to 6 am only'), 'a fact from the spec on a mockup');
  }
});
