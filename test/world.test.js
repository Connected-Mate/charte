import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { mkdtemp, rm, readdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import sharp from 'sharp';
import { gradientPng, patternSvg, patternPng, treatImage, treatPicture, photoSheet, worldSheet, PATTERN_KINDS, TREATMENTS } from '../src/lib/world.js';
import { World } from '../src/spec.js';
import { tools } from '../src/tools/world.js';

const fx = (f) => path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', f);
const PHOTOS = ['horse-fair.jpg', 'wheat-field.jpg', 'terminus.jpg'].map(fx);
// large photographs (1600px and more): a face, bread, a room, a landscape
const LARGE = ['migrant-mother.jpg', 'bread.jpg', 'cafe.jpg', 'lake.jpg'].map(fx);

export const spec = {
  slug: 'test-brand',
  name: 'Test Brand',
  palette: [
    { name: 'Night', hex: '#14161F', role: 'ink', share: 15 },
    { name: 'Chalk', hex: '#F6F1E6', role: 'paper', share: 45 },
    { name: 'Signal', hex: '#1F5BFF', role: 'primary', share: 25 },
    { name: 'Ember', hex: '#FF7A1A', role: 'accent', share: 10 },
    { name: 'Moss', hex: '#5E9B3A', role: 'support', share: 5 },
  ],
  symbol: {
    grid: 24,
    meaning: 'a door left open',
    shapes: [
      { type: 'rect', x: 3, y: 3, w: 18, h: 18, rx: 0 },
      { type: 'rect', x: 12, y: 12, w: 9, h: 9, op: 'subtract' },
      { type: 'circle', cx: 16.5, cy: 16.5, r: 3 },
    ],
  },
  world: { gradient: { stops: ['#1F5BFF', '#FF7A1A', '#F6F1E6', '#5E9B3A'], angle: 120, grain: 0.4 }, pattern: { kind: 'scatter', scale: 1 }, images: [], treatment: 'duotone' },
};

async function stats(png) {
  const { data, info } = await sharp(png).raw().toBuffer({ resolveWithObject: true });
  return { data, info };
}
const hexRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

test('gradient: right size, several colours, grain present and controllable', async () => {
  const png = await gradientPng(spec, { w: 400, h: 240 });
  const { data, info } = await stats(png);
  assert.equal(info.width, 400);
  assert.equal(info.height, 240);
  // not flat: far corners differ a lot
  const px = (x, y) => [...data.subarray((y * 400 + x) * info.channels, (y * 400 + x) * info.channels + 3)];
  const spread = Math.max(dist(px(5, 5), px(394, 234)), dist(px(394, 5), px(5, 234)), dist(px(5, 5), px(200, 120)));
  assert.ok(spread > 60, `gradient looks flat (spread ${spread})`);
  // grain: neighbouring pixels differ more with grain than without
  const rough = async (grain) => {
    const { data: d, info: i } = await stats(await gradientPng(spec, { w: 200, h: 120, grain }));
    let s = 0;
    for (let k = i.channels; k < d.length; k += i.channels) s += Math.abs(d[k] - d[k - i.channels]);
    return s / (d.length / i.channels);
  };
  const [none, some] = [await rough(0), await rough(0.4)];
  assert.ok(none < 2, `no-grain gradient should be smooth (${none})`);
  assert.ok(some > none + 4, `grain not visible (${none} → ${some})`);
});

test('gradient: same brand, same picture; works without world.gradient', async () => {
  const a = await gradientPng(spec, { w: 120, h: 80 });
  const b = await gradientPng(spec, { w: 120, h: 80 });
  assert.ok(a.equals(b));
  const bare = await gradientPng({ ...spec, world: {} }, { w: 120, h: 80 });
  assert.equal((await sharp(bare).metadata()).width, 120);
});

test('patterns: every kind is valid SVG made from the symbol, in palette colours', async () => {
  for (const kind of PATTERN_KINDS) {
    const svg = await patternSvg(spec, { w: 600, h: 400, kind });
    assert.match(svg, /^<svg[^>]+width="600"[^>]+height="400"/);
    assert.match(svg, /<symbol id="sym0"/);
    assert.ok((svg.match(/<use /g) ?? []).length >= 1, `${kind}: no symbol placed`);
    assert.match(svg, /<mask /, `${kind}: the symbol's cut-out is lost`);
    const png = await patternPng(spec, { w: 600, h: 400, kind });
    const { data, info } = await stats(png);
    assert.equal(info.width, 600);
    assert.equal(info.height, 400);
    // at least two clearly different colours on the sheet
    const seen = new Set();
    for (let k = 0; k < data.length; k += info.channels * 97) seen.add(`${data[k] >> 5},${data[k + 1] >> 5},${data[k + 2] >> 5}`);
    assert.ok(seen.size >= 2, `${kind}: one flat colour`);
  }
  const many = (await patternSvg(spec, { w: 600, h: 400, kind: 'repeat' })).match(/<use /g).length;
  const one = (await patternSvg(spec, { w: 600, h: 400, kind: 'crop' })).match(/<use /g).length;
  assert.ok(many > 10);
  assert.equal(one, 1);
});

test('patterns: default kind from the spec, unknown kind refused, no symbol refused', async () => {
  const svg = await patternSvg(spec, { w: 300, h: 200 });
  assert.match(svg, /rotate\(/); // scatter turns the symbols
  await assert.rejects(patternSvg(spec, { kind: 'zigzag' }), /unknown pattern/);
  await assert.rejects(patternSvg({ ...spec, symbol: undefined }), /no symbol/);
});

test('duotone: only the two brand colours, shadows dark and lights light', async () => {
  const png = await treatImage(spec, PHOTOS[0], { w: 300, h: 200, treatment: 'duotone' });
  const { data, info } = await stats(await sharp(png).blur(3).toBuffer());
  assert.equal(info.width, 300);
  assert.equal(info.height, 200);
  // every pixel is blue ink (deep to full) or paper: nothing saturated in another hue
  let off = 0, min = 255, max = 0, n = 0;
  for (let k = 0; k < data.length; k += info.channels * 7, n++) {
    const p = [data[k], data[k + 1], data[k + 2]];
    const sat = Math.max(...p) - Math.min(...p);
    if (sat > 40 && p[2] !== Math.max(...p)) off++;
    const l = 0.2126 * p[0] + 0.7152 * p[1] + 0.0722 * p[2];
    min = Math.min(min, l); max = Math.max(max, l);
  }
  assert.ok(off / n < 0.02, `colours outside the two inks: ${((off / n) * 100).toFixed(1)}%`);
  assert.ok(max - min > 110, `muddy: luminance range only ${Math.round(max - min)}`);
});

test('tritone and blocks give different pictures; blocks shows flat brand colour', async () => {
  const duo = await treatImage(spec, PHOTOS[1], { w: 300, h: 200, treatment: 'duotone' });
  const tri = await treatImage(spec, PHOTOS[1], { w: 300, h: 200, treatment: 'tritone' });
  const blk = await treatImage(spec, PHOTOS[1], { w: 300, h: 200, treatment: 'blocks' });
  assert.ok(!duo.equals(tri));
  assert.ok(!tri.equals(blk));
  const { data, info } = await stats(blk);
  // each brand colour shows as a flat rectangle of its own
  const near = (hex) => {
    const c = hexRgb(hex);
    let n = 0;
    for (let k = 0; k < data.length; k += info.channels) if (dist([data[k], data[k + 1], data[k + 2]], c) < 70) n++;
    return n / (data.length / info.channels);
  };
  assert.ok(near('#1F5BFF') > 0.012, 'no blue block');
  assert.ok(near('#FF7A1A') > 0.012, 'no orange block');
  // most of the picture stays quiet (not saturated)
  let quiet = 0;
  for (let k = 0; k < data.length; k += info.channels) if (Math.max(data[k], data[k + 1], data[k + 2]) - Math.min(data[k], data[k + 1], data[k + 2]) < 50) quiet++;
  assert.ok(quiet / (data.length / info.channels) > 0.3, 'the base picture is not quiet');
});

test('treatImage: crops to any shape, "none" keeps the picture, bad input says why', async () => {
  for (const [w, h] of [[200, 400], [500, 150], [64, 64]]) {
    const m = await sharp(await treatImage(spec, PHOTOS[2], { w, h })).metadata();
    assert.deepEqual([m.width, m.height], [w, h]);
  }
  const plain = await treatImage(spec, PHOTOS[0], { w: 100, h: 100, treatment: 'none' });
  assert.equal((await sharp(plain).metadata()).width, 100);
  await assert.rejects(treatImage(spec, '/nowhere/missing.jpg', { w: 100, h: 100 }), /cannot read the picture/);
  await assert.rejects(treatImage(spec, PHOTOS[0], { treatment: 'sepia' }), /unknown treatment/);
  await assert.rejects(treatImage(spec, PHOTOS[0], { w: 0, h: 10 }), /w and h/);
  // picture with transparency and a two-colour palette still work
  const dir = await mkdtemp(path.join(tmpdir(), 'charte-world-'));
  try {
    const alpha = path.join(dir, 'a.png');
    await writeFile(alpha, await sharp({ create: { width: 50, height: 40, channels: 4, background: { r: 200, g: 30, b: 30, alpha: 0.5 } } }).png().toBuffer());
    const small = { slug: 'x', palette: spec.palette.slice(0, 3), symbol: spec.symbol };
    for (const treatment of TREATMENTS) {
      // 50×40 asked at 120×90: never enlarged, same shape, and it says so
      const png = await treatImage(small, alpha, { w: 120, h: 90, treatment });
      const m = await sharp(png).metadata();
      assert.deepEqual([m.width, m.height], [50, 37], treatment);
      assert.equal(png.info.capped, true);
      assert.match(png.info.note, /smaller than the 120×90 asked/);
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('contact sheet: no holes, with and without pictures', async () => {
  const empty = await worldSheet(spec, { width: 900 });
  assert.deepEqual(empty.pieces.map((p) => p.name), ['gradient', 'pattern-scatter', 'pattern-crop', 'pattern-stripe', 'pattern-repeat']);
  const full = await worldSheet(spec, { width: 900, images: [PHOTOS[0], { path: PHOTOS[1], treatment: 'blocks' }] });
  assert.deepEqual(full.pieces.map((p) => p.name), ['gradient', 'pattern-scatter', 'pattern-crop', 'image-1-duotone', 'image-2-blocks']);
  const m = await sharp(full.sheet).metadata();
  assert.equal(m.width, 900);
  assert.equal(m.height, full.height);
});

test('brand_world tool: returns the sheet as an image and writes world/*.png', async () => {
  const tool = tools.find((t) => t.name === 'brand_world');
  const dir = await mkdtemp(path.join(tmpdir(), 'charte-world-'));
  try {
    const res = await tool.handler({ spec, images: [PHOTOS[0], { path: PHOTOS[2], treatment: 'tritone' }], outDir: dir });
    assert.equal(res.content[0].type, 'image');
    assert.equal(res.content[0].mimeType, 'image/png');
    assert.equal((await sharp(Buffer.from(res.content[0].data, 'base64')).metadata()).format, 'png');
    const info = JSON.parse(res.content.at(-1).text);
    const written = (await readdir(path.join(dir, 'world'))).sort();
    assert.deepEqual(written, ['contact-sheet.png', 'gradient.png', 'image-1-compare.jpg', 'image-1-duotone.png', 'image-2-compare.jpg', 'image-2-tritone.png', 'pattern-crop.png', 'pattern-scatter.png']);
    // one comparison sheet per picture follows the contact sheet: original + every treatment
    assert.deepEqual(res.content.map((c) => c.type), ['image', 'image', 'image', 'text']);
    assert.equal(res.content[1].mimeType, 'image/jpeg');
    assert.deepEqual(info.compare[0].treatments.map((t) => t.name), ['none', 'duotone', 'tritone', 'riso', 'screenprint', 'blocks']);
    assert.ok(info.warnings.some((w) => /smaller than/.test(w)), 'small pictures are flagged');
    const quiet = await tool.handler({ spec, images: [PHOTOS[0]], compare: false });
    assert.deepEqual(quiet.content.map((c) => c.type), ['image', 'text']);
    assert.equal(info.files.length, written.length);

    // palette + symbol only, nothing written
    const light = await tool.handler({ palette: spec.palette, symbol: spec.symbol });
    assert.equal(light.content[0].type, 'image');
    assert.deepEqual(JSON.parse(light.content.at(-1).text).files, []);

    await assert.rejects(tool.handler({ palette: spec.palette }), /symbol/);
    await assert.rejects(tool.handler({ symbol: spec.symbol }), /palette/);
    await assert.rejects(tool.handler({ spec, images: ['relative.jpg'] }), /absolute/);
    await assert.rejects(tool.handler({ spec, images: ['/nowhere/missing.jpg'] }), /not found/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

// ---------- pictures: printed, readable, on every kind of palette ----------

const P = (list) => list.map(([name, hex, role]) => ({ name, hex, role }));
const PALETTES = {
  'light paper': P([['Pine', '#1C2B24', 'ink'], ['Flour', '#F6F1E6', 'paper'], ['Forest', '#2F6B4F', 'primary'], ['Crust', '#E2A63B', 'accent']]),
  'dark paper': P([['Cream', '#F3EDE2', 'ink'], ['Night', '#15131C', 'paper'], ['Magenta', '#D6247F', 'primary'], ['Honey', '#F2B33D', 'accent']]),
  'high chroma': P([['Coal', '#1A1A1A', 'ink'], ['White', '#FBFAF7', 'paper'], ['Flame', '#FF4B14', 'primary'], ['Cobalt', '#1F3BFF', 'accent'], ['Lime', '#C6E84A', 'support']]),
};
const luma = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

test('every treatment, every palette, every photo: deep shadows, real highlights, never mud', async () => {
  for (const [pname, pal] of Object.entries(PALETTES)) {
    const s = { slug: 'p', palette: pal, symbol: spec.symbol };
    for (const photo of LARGE) {
      for (const treatment of TREATMENTS.filter((t) => t !== 'none')) {
        const r = await treatPicture(s, photo, { w: 360, h: 260, treatment });
        const where = `${pname} / ${path.basename(photo)} / ${treatment}`;
        assert.deepEqual([r.width, r.height, r.capped], [360, 260, false], where);
        const { data, info } = await stats(await sharp(r.png).blur(2).toBuffer());
        const hist = new Uint32Array(256);
        let n = 0;
        for (let k = 0; k < data.length; k += info.channels, n++) hist[Math.round(luma(data[k], data[k + 1], data[k + 2]))]++;
        const pct = (f) => { let acc = 0; for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc >= n * f) return v; } return 255; };
        const [lo, mid, hi] = [pct(0.03), pct(0.5), pct(0.97)];
        assert.ok(hi - lo > 95, `${where}: flat, luminance ${lo}–${hi}`);
        assert.ok(hi > 150, `${where}: no highlights (97% of the picture under ${hi})`);
        assert.ok(mid > 30 && mid < 235, `${where}: crushed, median ${mid}`);
      }
    }
  }
});

test('inks are chosen by measured lightness, not by role name', async () => {
  // dark-paper brand: "paper" is the dark one. Shadows must still be dark, highlights light.
  const s = { slug: 'p', palette: PALETTES['dark paper'], symbol: spec.symbol };
  const L = (hex) => luma(...hexRgb(hex));
  for (const treatment of ['duotone', 'tritone', 'screenprint']) {
    const r = await treatPicture(s, LARGE[1], { w: 200, h: 150, treatment, keepWarmth: false });
    const ls = r.inks.map(L);
    assert.deepEqual(ls, [...ls].sort((a, b) => a - b), `${treatment}: inks not dark → light (${r.inks})`);
    assert.ok(ls.at(-1) - ls[0] > 120, `${treatment}: too little range between ${r.inks[0]} and ${r.inks.at(-1)}`);
    assert.ok(r.inks.includes('#D6247F'), `${treatment}: the brand colour is missing`);
  }
  // a brand colour too light to print shadows alone gets the darkest colour under it, and says so
  const duo = await treatPicture({ slug: 'p', palette: PALETTES['high chroma'] }, LARGE[1], { w: 200, h: 150, treatment: 'duotone', keepWarmth: false });
  assert.deepEqual(duo.inks, ['#1A1A1A', '#FF4B14', '#FBFAF7']);
  assert.match(duo.fallback, /too light/);
  // a palette of two close colours still gives a readable picture
  const close = await treatPicture({ slug: 'c', palette: P([['A', '#7A8C99', 'primary'], ['B', '#8FA3B0', 'paper']]) }, LARGE[0], { w: 200, h: 150 });
  const { data, info } = await stats(await sharp(close.png).blur(2).toBuffer());
  let min = 255, max = 0;
  for (let k = 0; k < data.length; k += info.channels * 5) { const l = luma(data[k], data[k + 1], data[k + 2]); min = Math.min(min, l); max = Math.max(max, l); }
  assert.ok(max - min > 100, `two close colours: range only ${Math.round(max - min)}`);
});

test('screenprint is flat palette colours; riso is paper and inks through a screen', async () => {
  const pal = PALETTES['light paper'];
  const s = { slug: 'p', palette: pal, symbol: spec.symbol };
  const sp = await treatPicture(s, LARGE[0], { w: 400, h: 300, treatment: 'screenprint' });
  assert.ok(sp.inks.length >= 3 && sp.inks.length <= 4);
  const inks = sp.inks.map(hexRgb);
  let { data, info } = await stats(sp.png);
  let flat = 0, n = 0;
  const used = new Set();
  for (let k = 0; k < data.length; k += info.channels, n++) {
    const p = [data[k], data[k + 1], data[k + 2]];
    const i = inks.findIndex((c) => dist(c, p) < 12);
    if (i >= 0) { flat++; used.add(i); }
  }
  assert.ok(flat / n > 0.7, `screenprint: only ${Math.round((flat / n) * 100)}% flat colour`); // the rest is anti-aliased edge
  assert.equal(used.size, inks.length, 'screenprint: a colour is never used');
  // clean shapes, no specks: a 3×3 median changes almost nothing
  const calm = await stats(await sharp(sp.png).median(3).toBuffer());
  let specks = 0;
  for (let k = 0; k < data.length; k += info.channels) {
    if (dist([data[k], data[k + 1], data[k + 2]], [calm.data[k], calm.data[k + 1], calm.data[k + 2]]) > 60) specks++;
  }
  assert.ok(specks / n < 0.04, `screenprint: ${((specks / n) * 100).toFixed(1)}% specks`); // thin key lines count too

  const ri = await treatPicture(s, LARGE[0], { w: 400, h: 300, treatment: 'riso' });
  assert.deepEqual(ri.inks, ['#F6F1E6', '#2F6B4F', '#1C2B24']);
  ({ data, info } = await stats(ri.png));
  let paper = 0, sat = 0;
  n = 0;
  for (let k = 0; k < data.length; k += info.channels, n++) {
    const p = [data[k], data[k + 1], data[k + 2]];
    if (dist(p, hexRgb('#F6F1E6')) < 30) paper++;
    if (p[1] !== Math.max(...p) && Math.max(...p) - Math.min(...p) > 40) sat++;
  }
  assert.ok(paper / n > 0.1, 'riso: the paper does not show through');
  assert.ok(sat / n < 0.01, 'riso: a colour that is not paper or ink');
});

test('blocks sit in the empty part of the picture, on a grid, as one group; never on a face', async () => {
  for (const photo of LARGE) {
    const r = await treatPicture(spec, photo, { w: 480, h: 360, treatment: 'blocks' });
    assert.equal(r.rects.length, 3);
    const u = 360 / 8;
    if (photo === LARGE[0]) {
      // Migrant Mother: no block on the mother's face nor on the children's (hair may be brushed)
      const heads = [[0.33, 0.04, 0.58, 0.6], [0.1, 0.4, 0.33, 0.6], [0.6, 0, 0.95, 0.45]].map(([x0, y0, x1, y1]) => [x0 * 480, y0 * 360, x1 * 480, y1 * 360]);
      for (const b of r.rects) for (const [x0, y0, x1, y1] of heads) {
        assert.ok(b.x >= x1 || b.x + b.w <= x0 || b.y >= y1 || b.y + b.h <= y0, `a block (${b.x},${b.y} ${b.w}×${b.h}) touches a head`);
      }
    }
    for (const b of r.rects) {
      assert.ok(b.w % u === 0 && b.h % u === 0, 'block not on the grid');
      assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.w <= 480 && b.y + b.h <= 360, 'block outside the frame');
      const inside = (x, y) => x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h;
      assert.ok(!inside(240, 162), `${path.basename(photo)}: a block covers the middle of the picture`);
      assert.ok(!inside(r.subject.x, r.subject.y), `${path.basename(photo)}: a block covers the busiest spot`);
    }
    const meet = (a, b) => a.x <= b.x + b.w && b.x <= a.x + a.w && a.y <= b.y + b.h && b.y <= a.y + a.h;
    assert.ok(r.rects.slice(1).every((b, i) => r.rects.slice(0, i + 1).some((a) => meet(a, b))), 'blocks do not form one group');
  }
});

test('a large picture is printed at the size asked, sharp; the face stays in the crop', async () => {
  const big = await treatPicture(spec, LARGE[1], { w: 1600, h: 1100, treatment: 'duotone' });
  assert.deepEqual([big.width, big.height, big.capped, big.note], [1600, 1100, false, undefined]);
  // sharp: fine detail survives (an enlarged small picture has almost none)
  const detail = async (png) => {
    const { data, info } = await stats(await sharp(png).greyscale().median(3).toBuffer());
    let s = 0;
    for (let k = 2 * info.channels; k < data.length; k += info.channels) s += Math.abs(data[k] - data[k - 2 * info.channels]);
    return s / (data.length / info.channels);
  };
  const soft = await sharp(await sharp(LARGE[1]).resize(320).toBuffer()).resize(1600, 1100, { fit: 'cover' }).png().toBuffer();
  const [d1, d0] = [await detail(big.png), await detail(soft)];
  assert.ok(d1 > d0 * 1.5, `not sharper than an enlarged thumbnail (${d1.toFixed(2)} vs ${d0.toFixed(2)})`);
  // portrait photo cropped wide: the window stays in the upper half, where the face is
  const wide = await sharp(await treatImage(spec, LARGE[0], { w: 400, h: 200, treatment: 'none' })).greyscale().raw().toBuffer();
  const src = await sharp(LARGE[0]).greyscale().resize(400, 520).raw().toBuffer();
  let best = Infinity, top = 0;
  for (let y = 0; y <= 320; y += 4) {
    let e = 0;
    for (let k = 0; k < 400 * 200; k += 37) e += Math.abs(wide[k] - src[y * 400 + k]);
    if (e < best) { best = e; top = y; }
  }
  assert.ok(top < 140, `the crop starts at ${top}/520: the face is cut out`);
  await assert.rejects(treatImage(spec, LARGE[0], { crop: 'left' }), /unknown crop/);
});

test('comparison sheet: the original and every treatment; the spec accepts the new treatments', async () => {
  const r = await photoSheet(spec, LARGE[2], { width: 900 });
  assert.deepEqual(r.pieces.map((p) => p.name), ['original', 'duotone', 'tritone', 'riso', 'screenprint', 'blocks']);
  const m = await sharp(r.sheet).metadata();
  assert.deepEqual([m.format, m.width, m.height], ['jpeg', 900, r.height]);
  assert.equal(r.note, undefined);
  assert.match((await photoSheet(spec, PHOTOS[0], { width: 1800 })).note, /smaller than/);
  for (const treatment of TREATMENTS) assert.equal(World.parse({ treatment }).treatment, treatment);
});

test('a warm subject keeps its warmth: the golden loaf prints in the warm colour, not the cold primary', async () => {
  const tide = { slug: 't', palette: [
    { name: 'Harbour', hex: '#0C2B2A', role: 'ink', share: 15 },
    { name: 'Flour', hex: '#F1F5F3', role: 'paper', share: 45 },
    { name: 'Sea green', hex: '#0B7D6C', role: 'primary', share: 27 },
    { name: 'Three o\'clock', hex: '#F0A33A', role: 'accent', share: 8 },
    { name: 'Foam', hex: '#BFE3D9', role: 'support', share: 5 },
  ] };
  for (const treatment of ['duotone', 'tritone', 'riso']) {
    const warm = await treatPicture(tide, LARGE[1], { w: 240, h: 180, treatment, keepWarmth: true });
    assert.ok(warm.inks.includes('#F0A33A'), `${treatment}: the bread lost its warmth (${warm.inks})`);
  }
  // a grey picture has no colour of its own: the brand order is kept
  const cold = await treatPicture(tide, LARGE[0], { w: 240, h: 180, treatment: 'duotone', keepWarmth: true });
  // off by default: the brand colour leads even on a warm picture
  const off = await treatPicture(tide, LARGE[1], { w: 240, h: 180, treatment: 'duotone' });
  assert.ok(off.inks.includes('#0B7D6C'), `default should keep the primary (${off.inks})`);
  assert.ok(cold.inks.includes('#0B7D6C'), `grey photo should keep the primary (${cold.inks})`);
});
