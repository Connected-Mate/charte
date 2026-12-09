import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';
import { analyseCompetitors, proposePalettes, contrast, contrastTable, defaultPaletteHits, hueDistance, oklchOf } from '../src/lib/colour.js';
import { tools } from '../src/tools/colour.js';
import { Colour } from '../src/spec.js';

// A coffee-shop street: reds, oranges, browns, one green, plus black and white.
const street = [
  { name: 'Costa', colours: ['#6D1F37', '#FFFFFF'] },
  { name: 'Starbucks', colours: ['#00704A', '#000000'] },
  { name: 'Pret', colours: ['#8E1537', '#F5F0E6'] },
  { name: 'Dunkin', colours: ['#FF671F', '#DA1884'] },
  { name: 'Tim Hortons', colours: ['#C8102E'] },
  { name: 'Local roaster', colours: ['#B5651D', '#2B2B2B'] },
];
const streetHexes = street.flatMap((c) => c.colours);
const by = (p, role) => p.find((c) => c.role === role);

test('contrast is the WCAG 2 ratio', () => {
  assert.equal(contrast('#000000', '#FFFFFF'), 21);
  assert.equal(contrast('#FFFFFF', '#000000'), 21);
  assert.equal(contrast('#777777', '#777777'), 1);
  assert.equal(contrast('#767676', '#FFFFFF'), 4.54);
});

test('analyseCompetitors: greys claim no hue', () => {
  const a = analyseCompetitors(['#000000', '#FFFFFF', '#808080', '#2B2B2B']);
  assert.equal(a.hues.length, 0);
  assert.equal(a.greys, 4);
  assert.deepEqual(a.gaps, [{ from: 0, to: 360, width: 360 }]);
});

test('analyseCompetitors: histogram and gaps', () => {
  const a = analyseCompetitors(['#FF0000', '#FE0505', '#0000FF', '#FFFFFF']);
  assert.equal(a.hues.length, 2);
  assert.equal(a.hues.reduce((s, h) => s + h.count, 0), 3);
  assert.equal(a.greys, 1);
  assert.ok(a.gaps[0].width >= a.gaps.at(-1).width, 'widest first');
  assert.ok(Math.abs(a.gaps.reduce((s, g) => s + g.width, 0) - 360) < 1, 'gaps cover the circle');
  // red ≈ 29°, blue ≈ 264°: the big hole is red → blue through green.
  assert.ok(a.gaps[0].width > 200);
  assert.ok(Math.abs(a.gaps[0].from - 29) < 3 && Math.abs(a.gaps[0].to - 264) < 3);
});

test('analyseCompetitors accepts [{name, colours}] too and a single hue', () => {
  assert.deepEqual(analyseCompetitors(street).gaps, analyseCompetitors(streetHexes).gaps);
  const one = analyseCompetitors(['#00704A']);
  assert.equal(one.gaps.length, 1);
  assert.equal(one.gaps[0].width, 360);
});

for (const [label, input] of [
  ['street', { competitors: street }],
  ['street, calm', { competitors: street, mood: 'calm' }],
  ['street, bold', { competitors: street, mood: 'bold' }],
  ['street, dark', { competitors: street, mood: 'dark and bold' }],
  ['no competitors', { competitors: [] }],
  ['greys only', { competitors: ['#000000', '#FFFFFF'] }],
  ['blue banks', { competitors: ['#003DA5', '#0055B8', '#00AEEF', '#1E22AA', '#005EB8'] }],
  ['blue banks, dark', { competitors: ['#003DA5', '#0055B8', '#00AEEF', '#1E22AA', '#005EB8'], mood: 'dark' }],
  ['greens', { competitors: ['#00704A', '#2E7D32', '#8BC34A'], mood: 'dark' }],
  ['crowded circle', { competitors: ['#E53935', '#FB8C00', '#FDD835', '#43A047', '#00ACC1', '#1E88E5', '#8E24AA', '#D81B60'] }],
]) {
  test(`proposePalettes (${label}): valid, legible, not a default brand`, () => {
    const a = analyseCompetitors(input.competitors);
    const out = proposePalettes(input);
    assert.equal(out.length, 3);
    const compHues = input.competitors.flatMap((c) => (typeof c === 'string' ? [c] : c.colours)).map(oklchOf).filter((c) => c.c >= 0.04).map((c) => c.h);

    for (const { palette, why, name } of out) {
      assert.ok(palette.length >= 5 && palette.length <= 6, 'five or six colours');
      for (const c of palette) Colour.parse(c);
      for (const role of ['ink', 'paper', 'primary', 'accent', 'support']) assert.ok(by(palette, role), `has ${role}`);
      assert.equal(palette.reduce((s, c) => s + c.share, 0), 100, 'shares sum to 100');
      assert.equal(new Set(palette.map((c) => c.name)).size, palette.length, 'names are unique');
      assert.equal(new Set(palette.map((c) => c.hex)).size, palette.length, 'colours are distinct');
      assert.ok(why.length > 20 && name.length > 3);

      const ink = by(palette, 'ink').hex;
      const paper = by(palette, 'paper').hex;
      const primary = by(palette, 'primary').hex;
      assert.ok(contrast(ink, paper) >= 7, `ink on paper ${contrast(ink, paper)}`);
      assert.ok(Math.max(contrast(primary, ink), contrast(primary, paper)) >= 4.5, `primary text pair for ${primary}`);
      assert.ok(oklchOf(primary).c >= 0.06, 'primary is a real colour, not a grey');
      assert.deepEqual(defaultPaletteHits(palette), [], `default palette in ${name}`);
    }

    // First primary: centre of the widest free gap.
    const first = oklchOf(by(out[0].palette, 'primary').hex).h;
    const g = a.gaps[0];
    assert.ok(hueDistance(first, g.from + g.width / 2) <= 6, `first primary ${first} at centre of widest gap`);
    assert.equal(out[0].gap.width, g.width);
    // Every primary keeps its distance from competitors when there is room.
    if (compHues.length && g.width >= 90) {
      for (const p of out) {
        const h = oklchOf(by(p.palette, 'primary').hex).h;
        assert.ok(Math.min(...compHues.map((c) => hueDistance(c, h))) >= 20, `primary ${h} too close to a competitor`);
      }
    }
    // Three distinct palettes.
    const hs = out.map((p) => oklchOf(by(p.palette, 'primary').hex).h);
    assert.ok(hueDistance(hs[0], hs[1]) >= 15 && hueDistance(hs[0], hs[2]) >= 15 && hueDistance(hs[1], hs[2]) >= 15, `primaries differ: ${hs}`);
  });
}

test('defaultPaletteHits recognises the three default palettes', () => {
  const mk = (rows) => rows.map(([role, hex, share]) => ({ name: role, hex, role, share }));
  assert.deepEqual(defaultPaletteHits(mk([['paper', '#F5EBDD', 60], ['ink', '#3B2A20', 20], ['primary', '#C4623A', 20]])), ['cream+terracotta']);
  assert.deepEqual(defaultPaletteHits(mk([['paper', '#FFFFFF', 60], ['ink', '#111827', 20], ['primary', '#7C3AED', 12], ['accent', '#3B82F6', 8]])), ['purple→blue']);
  assert.deepEqual(defaultPaletteHits(mk([['paper', '#0B0B0B', 70], ['ink', '#F5F5F5', 10], ['primary', '#D4AF37', 20]])), ['black+gold']);
});

test('contrastTable lists the text pairs', () => {
  const [{ palette }] = proposePalettes({ competitors: street });
  const t = contrastTable(palette);
  assert.ok(t.find((r) => r.pair === 'ink / paper').ratio >= 7);
  assert.ok(t.every((r) => r.ratio >= 1 && r.level));
});

test('colour_space tool: JSON + PNG, sample saved', async () => {
  const tool = tools.find((t) => t.name === 'colour_space');
  assert.ok(tool && tool.description);
  const args = z.object(tool.inputSchema).parse({ competitors: street, mood: 'bold' });
  const res = await tool.handler(args);
  const text = res.content.find((c) => c.type === 'text');
  const img = res.content.find((c) => c.type === 'image');
  const json = JSON.parse(text.text);
  assert.equal(json.palettes.length, 3);
  assert.ok(json.gaps.length > 0 && json.palettes[0].contrast.length > 0);
  assert.equal(img.mimeType, 'image/png');
  const buf = Buffer.from(img.data, 'base64');
  assert.deepEqual([...buf.subarray(0, 4)], [0x89, 0x50, 0x4e, 0x47]);
  assert.ok(buf.length > 20000);
  const dir = process.env.CHARTE_SAMPLE_DIR ?? '/private/tmp/claude-502/s/016382791055/scratchpad';
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, 'colour-sample.png'), buf);

  // Empty input still answers.
  const empty = await tool.handler(z.object(tool.inputSchema).parse({}));
  assert.equal(JSON.parse(empty.content[0].text).gaps[0].width, 360);
  assert.throws(() => z.object(tool.inputSchema).parse({ competitors: [{ name: 'x', colours: ['red'] }] }));
});
