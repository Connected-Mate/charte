import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { symbolToSvg, svgToPng, symbolPreviewPng, arcPath } from '../src/lib/geometry.js';
import { tools } from '../src/tools/symbol.js';

const palette = [
  { name: 'Crust', hex: '#B4421F', role: 'primary', share: 30 },
  { name: 'Night', hex: '#17202A', role: 'ink', share: 20 },
  { name: 'Flour', hex: '#F3EEE4', role: 'paper', share: 40 },
  { name: 'Butter', hex: '#F2B632', role: 'accent', share: 10 },
];

// 1. A round loaf sliced once and shifted.
export const loaf = {
  grid: 24,
  meaning: 'A round loaf sliced once and shifted: top half is the 6am bake, bottom half the 3pm bake',
  shapes: [
    { type: 'arc', cx: 12, cy: 11.4, r: 4.5, width: 9, start: 270, end: 90, fill: 'primary', transform: 'translate(-1.5 0)' },
    { type: 'arc', cx: 12, cy: 12.6, r: 4.5, width: 9, start: 90, end: 270, fill: 'accent', transform: 'translate(1.5 0)' },
  ],
};

// 2. A clock with five minutes cut out, which is also a plate with one slice gone.
export const clock = {
  grid: 24,
  meaning: 'A clock with five minutes cut out, which is also a plate with one slice gone',
  shapes: [
    { type: 'circle', cx: 12, cy: 12, r: 10, fill: 'ink' },
    { type: 'arc', cx: 12, cy: 12, r: 6, width: 12, start: 0, end: 30, op: 'subtract' },
  ],
};

// 3. A door left open: a square with a leaning door cut out, and the handle put back.
export const door = {
  grid: 24,
  meaning: 'A door left open: the shop that never locks',
  shapes: [
    { type: 'rect', x: 3, y: 3, w: 18, h: 18, rx: 2, fill: 'primary' },
    { type: 'polygon', points: [[9, 21], [9, 7], [16, 9], [16, 21]], op: 'subtract' },
    { type: 'circle', cx: 14, cy: 15, r: 0.9, fill: 'primary' },
  ],
};

async function pixel(png, x, y) {
  const { data, info } = await sharp(png).raw().toBuffer({ resolveWithObject: true });
  const i = (y * info.width + x) * info.channels;
  return [...data.subarray(i, i + info.channels)];
}

test('svg is standalone, in grid units, with palette colours', () => {
  const svg = symbolToSvg({ symbol: loaf, palette });
  assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" width="512" height="512" viewBox="0 0 24 24"/);
  assert.ok(svg.includes('fill="#B4421F"') && svg.includes('fill="#F2B632"'));
  assert.ok(svg.includes('transform="translate(-1.5 0)"'));
  assert.ok(!svg.includes('<mask'));
  assert.ok(svg.includes('<title>A round loaf'));
});

test('arc: pie wedge, band and ring', () => {
  assert.match(arcPath({ cx: 12, cy: 12, r: 5, width: 10, start: 0, end: 90 }), /^M12 12L12 2A10 10 0 0 1 22 12Z$/);
  assert.match(arcPath({ cx: 12, cy: 12, r: 8, width: 2, start: 0, end: 270 }), /^M12 3A9 9 0 1 1 3 12L5 12A7 7 0 1 0 12 5Z$/);
  assert.equal((arcPath({ cx: 12, cy: 12, r: 8, width: 2, start: 0, end: 360 }).match(/Z/g) || []).length, 2);
});

test('subtract cuts through to whatever is behind', async () => {
  const svg = symbolToSvg({ symbol: clock, palette });
  assert.equal((svg.match(/<mask /g) || []).length, 1);
  const png = await svgToPng(svg, 240);
  // 12:02 on the dial, 7 units out: inside the wedge → transparent
  assert.equal((await pixel(png, 135, 60))[3], 0);
  // 6 o'clock: still ink
  assert.deepEqual(await pixel(png, 120, 200), [0x17, 0x20, 0x2a, 255]);
  // outside the dial
  assert.equal((await pixel(png, 4, 4))[3], 0);
});

test('a shape added after a subtract is not cut', async () => {
  const png = await svgToPng(symbolToSvg({ symbol: door, palette }, { background: '#F3EEE4' }), 240);
  assert.deepEqual(await pixel(png, 110, 150), [0xf3, 0xee, 0xe4, 255]); // door opening shows paper
  assert.deepEqual(await pixel(png, 140, 150), [0xb4, 0x42, 0x1f, 255]); // handle
  assert.deepEqual(await pixel(png, 50, 50), [0xb4, 0x42, 0x1f, 255]); // wall
});

test('colour option draws everything in one colour; ids differ between renders', () => {
  const a = symbolToSvg({ symbol: clock, palette }, { colour: '#FFFFFF' });
  assert.ok(a.includes('fill="#FFFFFF"') && !a.includes('#17202A'));
  const b = symbolToSvg({ symbol: clock, palette });
  assert.notEqual(/mask id="([^"]+)"/.exec(a)[1], /mask id="([^"]+)"/.exec(b)[1]);
});

test('construction view shows grid and key circles', () => {
  const svg = symbolToSvg({ symbol: clock, palette }, { showGrid: true });
  assert.ok(svg.includes('stroke-dasharray'));
  assert.ok((svg.match(/<circle /g) || []).length >= 3);
});

test('png sizes, including 16px', async () => {
  for (const size of [512, 64, 16]) {
    const meta = await sharp(await svgToPng(symbolToSvg({ symbol: loaf, palette }, { size }), size)).metadata();
    assert.equal(meta.width, size);
    assert.equal(meta.height, size);
  }
});

test('bad input is refused with a clear message', () => {
  assert.throws(() => symbolToSvg({ symbol: { shapes: [] } }), /no shapes/);
  assert.throws(() => symbolToSvg({ symbol: { shapes: [{ type: 'path', d: 'M0 0"/><script>' }] } }), /path/);
  assert.throws(() => symbolToSvg({ symbol: { shapes: [{ type: 'circle', cx: 'a', cy: 1, r: 1 }] } }), /number/);
  assert.throws(() => symbolToSvg({ symbol: { shapes: [{ type: 'circle', cx: 1, cy: 1, r: 1, op: 'subtract' }] } }), /nothing is left/);
  assert.throws(() => symbolToSvg({ symbol: clock }, { colour: 'red' }), /hex/);
});

test('works without a palette', () => {
  assert.ok(symbolToSvg({ symbol: clock }).includes('fill="#111111"'));
  assert.ok(symbolToSvg(clock).includes('<mask'));
});

test('draw_symbol tool: image + svg, writes only with outDir', async () => {
  const tool = tools.find((t) => t.name === 'draw_symbol');
  const res = await tool.handler({ symbol: door, palette });
  assert.equal(res.content[0].type, 'image');
  assert.equal(res.content[0].mimeType, 'image/png');
  assert.ok(res.content.at(-1).text.startsWith('<svg'));
  assert.ok(!res.content[1].text.includes('Saved'));

  const dir = await mkdtemp(path.join(tmpdir(), 'charte-symbol-'));
  try {
    await tool.handler({ spec: { symbol: clock, palette }, outDir: dir });
    assert.deepEqual((await readdir(path.join(dir, 'logo'))).sort(), ['symbol-preview.png', 'symbol.png', 'symbol.svg']);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
  await assert.rejects(() => tool.handler({}), /symbol/);
});

test('preview sheet (sample kept when CHARTE_SAMPLE is set)', async () => {
  const sheets = [];
  for (const symbol of [loaf, clock, door]) sheets.push(await symbolPreviewPng({ symbol, palette }));
  const meta = await sharp(sheets[0]).metadata();
  assert.ok(meta.width > 1100 && meta.height > 512);
  if (process.env.CHARTE_SAMPLE) {
    await sharp({ create: { width: meta.width, height: meta.height * 3, channels: 4, background: '#f4f4f2' } })
      .composite(sheets.map((input, i) => ({ input, left: 0, top: i * meta.height })))
      .png()
      .toFile(process.env.CHARTE_SAMPLE);
  }
});
