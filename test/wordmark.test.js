import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { listFonts, fontFile, wordmarkToSvg, lockupSvg, wordmarkPreviewSvg, TWEAKS } from '../src/lib/wordmark.js';
import { tools } from '../src/tools/wordmark.js';

const symbol = {
  grid: 24,
  meaning: 'a round loaf sliced once',
  shapes: [{ type: 'circle', cx: 12, cy: 12, r: 11, fill: 'primary' }, { type: 'rect', x: 0, y: 10.5, w: 24, h: 3, op: 'subtract' }],
};
const palette = [
  { name: 'Night', hex: '#14213D', role: 'ink', share: 20 },
  { name: 'Ember', hex: '#E4572E', role: 'primary', share: 20 },
  { name: 'Flour', hex: '#F6F4EE', role: 'paper', share: 60 },
];
const spec = (wordmark) => ({ name: wordmark.text, symbol, palette, wordmark });
const crescent = {
  grid: 24,
  meaning: 'a crescent moon',
  shapes: [{ type: 'circle', cx: 12, cy: 12, r: 9, fill: 'primary' }, { type: 'circle', cx: 16, cy: 9, r: 8, op: 'subtract' }],
};
const samples = [
  { ...spec({ text: 'Nightshift', font: 'bricolage-grotesque', weight: 700, tweak: { letter: 1, kind: 'swap-symbol' } }), symbol: crescent },
  spec({ text: 'Oslo', font: 'dm-sans', weight: 700, tweak: { letter: 0, kind: 'swap-symbol' } }),
  spec({ text: 'Halte', font: 'space-grotesk', weight: 500, tweak: { letter: 2, kind: 'swap-symbol' } }),
  spec({ text: 'Fournil', font: 'fraunces', weight: 700, tweak: { letter: 0, kind: 'cut' } }),
  spec({ text: 'moka', font: 'unbounded', weight: 500, case: 'lower', tweak: { letter: 1, kind: 'swap-symbol' } }),
];

test('catalog: at least 14 OFL fonts, every file is there and has its licence text', () => {
  const fonts = listFonts();
  assert.ok(fonts.length >= 14);
  for (const f of fonts) {
    assert.equal(f.licence, 'OFL-1.1');
    assert.match(f.style, /^(serif|sans|mono|display)$/);
    assert.match(f.source, /^https:\/\//);
    for (const w of Object.keys(f.weights)) assert.ok(existsSync(fontFile(f.id, Number(w)).file), `${f.id} ${w}`);
    assert.ok(existsSync(path.join(path.dirname(fontFile(f.id).file), 'OFL.txt')));
  }
});

test('every font sets a word as real paths, with no <text>', () => {
  for (const f of listFonts()) {
    const { svg, width, height } = wordmarkToSvg({ wordmark: { text: 'Charte', font: f.id, weight: 500 } });
    assert.ok(width > 0 && height > 0);
    assert.match(svg, /<path d="M/);
    assert.doesNotMatch(svg, /<text/);
  }
});

test('nearest weight is used when the asked one is missing', () => {
  assert.equal(fontFile('young-serif', 700).weight, 400);
  assert.equal(fontFile('archivo', 600).weight, 500);
});

test('case and tracking change the setting', () => {
  const base = wordmarkToSvg({ wordmark: { text: 'Norde', font: 'archivo', weight: 700 } });
  const upper = wordmarkToSvg({ wordmark: { text: 'Norde', font: 'archivo', weight: 700, case: 'upper' } });
  const tracked = wordmarkToSvg({ wordmark: { text: 'Norde', font: 'archivo', weight: 700, tracking: 100 } });
  assert.ok(upper.width > base.width);
  assert.ok(Math.abs(tracked.width - base.width - 4 * 20) < 0.5); // 4 gaps × 100/1000 em (1 em = 200)
});

test('every tweak changes the drawing, on several fonts', () => {
  for (const font of ['instrument-sans', 'fraunces', 'unbounded', 'dm-mono', 'instrument-serif']) {
    for (const kind of TWEAKS) {
      for (const letter of [0, 2]) {
        const s = spec({ text: 'Salopette', font, weight: 500, tweak: { letter, kind } });
        const plain = wordmarkToSvg(s, { tweak: false });
        const tweaked = wordmarkToSvg(s);
        assert.notEqual(tweaked.svg, plain.svg, `${font} ${kind} ${letter}`);
        assert.doesNotMatch(tweaked.svg, /NaN|Infinity/);
        assert.equal(tweaked.tweak.kind, kind);
      }
    }
  }
});

test('extend: ascender goes up, descender goes down, others get wider', () => {
  const h = (text, letter) => {
    const s = { wordmark: { text, font: 'hanken-grotesk', weight: 500, tweak: { letter, kind: 'extend' } } };
    return [wordmarkToSvg(s, { tweak: false }), wordmarkToSvg(s)];
  };
  let [a, b] = h('halo', 2);
  assert.ok(b.baseline > a.baseline + 20 && b.width === a.width);
  [a, b] = h('nope', 2);
  assert.ok(b.height > a.height + 20 && b.baseline === a.baseline);
  [a, b] = h('nose', 1);
  assert.ok(b.width > a.width + 40 && b.height === a.height);
});

test('swap-symbol takes the optical size of the letter it replaces', () => {
  const box = (text, font, letter) => {
    const { svg, capHeight, xHeight } = wordmarkToSvg(spec({ text, font, weight: 500, tweak: { letter, kind: 'swap-symbol' } }));
    return { h: Number(/<svg [^>]*x="[\d.-]+" y="[\d.-]+" width="[\d.]+" height="([\d.]+)"/.exec(svg.slice(5))[1]), capHeight, xHeight };
  };
  let b = box('moka', 'unbounded', 1);
  assert.ok(Math.abs(b.h - b.xHeight * 1.1) < 0.5);
  b = box('Halte', 'space-grotesk', 2);
  assert.ok(b.h >= b.capHeight);
  b = box('Oslo', 'dm-sans', 0);
  assert.ok(b.h >= b.capHeight && b.h < b.capHeight * 1.06);
});

test('swap-symbol lockups: horizontal is the word alone, stacked keeps the full symbol above', () => {
  const s = samples[4];
  const h = lockupSvg(s, { layout: 'horizontal' }), v = lockupSvg(s, { layout: 'stacked' });
  assert.notEqual(h, v);
  assert.equal(h.match(/<svg /g).length, 2);
  assert.equal(v.match(/<svg /g).length, 3);
});

test('bad input is refused with a clear message', () => {
  assert.throws(() => wordmarkToSvg({ wordmark: { text: 'Abc', font: 'nope' } }), /unknown font/);
  assert.throws(() => wordmarkToSvg({ wordmark: { text: '', font: 'archivo' } }), /no text/);
  assert.throws(() => wordmarkToSvg({ wordmark: { text: 'Abc', font: 'archivo', tweak: { letter: 9, kind: 'cut' } } }), /between 0 and 2/);
  assert.throws(() => wordmarkToSvg({ wordmark: { text: 'Abc', font: 'archivo', tweak: { letter: 2, kind: 'join' } } }), /letter right after/);
  assert.throws(() => wordmarkToSvg({ wordmark: { text: 'Abc', font: 'archivo', tweak: { letter: 0, kind: 'swap-symbol' } } }), /needs the brand symbol/);
  assert.throws(() => wordmarkToSvg({ wordmark: { text: 'A b', font: 'archivo', tweak: { letter: 1, kind: 'cut' } } }), /space/);
  assert.throws(() => wordmarkToSvg({ wordmark: { text: 'Abc', font: 'archivo' } }, { colour: 'red' }), /#RRGGBB/);
  assert.throws(() => wordmarkToSvg({ wordmark: { text: '日本', font: 'archivo' } }), /no glyph/);
});

test('lockups: clear space is the cap height, colour and background are applied', () => {
  const s = samples[3];
  const wm = wordmarkToSvg(s);
  for (const layout of ['horizontal', 'stacked']) {
    const svg = lockupSvg(s, { layout, colour: '#FFFFFF', background: '#14213D' });
    assert.ok(svg.includes(`translate(${wm.capHeight} ${wm.capHeight})`));
    assert.match(svg, /<rect width="[\d.]+" height="[\d.]+" fill="#14213D"\/>/);
    assert.doesNotMatch(svg, /#E4572E/);
  }
  const [, w1, h1] = /width="([\d.]+)" height="([\d.]+)"/.exec(lockupSvg(s, { layout: 'horizontal' }));
  const [, w2, h2] = /width="([\d.]+)" height="([\d.]+)"/.exec(lockupSvg(s, { layout: 'stacked' }));
  assert.ok(w1 / h1 > w2 / h2);
  assert.throws(() => lockupSvg(s, { layout: 'diagonal' }), /layout/);
});

test('MCP tools: list_fonts lists, set_wordmark returns an image and the SVG', async () => {
  const byName = Object.fromEntries(tools.map((t) => [t.name, t]));
  const list = await byName.list_fonts.handler({ style: 'serif' });
  assert.match(list.content[0].text, /fraunces/);
  assert.doesNotMatch(list.content[0].text, /archivo/);
  const res = await byName.set_wordmark.handler({ wordmark: samples[3].wordmark, symbol, palette });
  assert.equal(res.content[0].type, 'image');
  const meta = await sharp(Buffer.from(res.content[0].data, 'base64')).metadata();
  assert.equal(meta.width, 1640);
  assert.match(res.content[2].text, /lockup-stacked\.svg/);
});

test('sample sheet for the eye (5 names)', async () => {
  const dir = process.env.CHARTE_SAMPLE_DIR;
  if (!dir) return; // only written when asked
  mkdirSync(dir, { recursive: true });
  const sheets = await Promise.all(samples.map((s) => sharp(Buffer.from(wordmarkPreviewSvg(s).svg)).png().toBuffer()));
  const h = 760;
  await sharp({ create: { width: 1640, height: h * sheets.length, channels: 4, background: '#ffffff' } })
    .composite(sheets.map((input, i) => ({ input, left: 0, top: i * h })))
    .png()
    .toFile(path.join(dir, 'wordmark-sample.png'));
});
