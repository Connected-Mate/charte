import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { parseSpec } from '../src/spec.js';
import { checkBrand, checkSentence, checkMeaning, scoreDefaults, contrastPairs, loadCatalog } from '../src/lib/checks.js';
import { symbolToSvg, svgToPng } from '../src/lib/geometry.js';
import { tools as startTools } from '../src/tools/start.js';
import { tools as checkTools } from '../src/tools/checks.js';
import { tools as blindTools, QUESTIONS } from '../src/tools/blind.js';

// The brand every model makes when it has no idea: cream, terracotta, serif, thin line icon.
const artisan = () => parseSpec({
  slug: 'maison-doree',
  name: 'Maison Dorée',
  business: {
    description: 'A bakery in Paris.',
    facts: ['Two bakes a day, at 6am and 3pm', 'On rue Oberkampf since 2011'],
    competitors: [{ name: 'Paul', colours: ['#1A1A1A'] }],
  },
  sentence: 'The best artisanal bakery in Lyon, award-winning since 1987.',
  symbol: {
    grid: 24,
    shapes: [
      { type: 'arc', cx: 12, cy: 12, r: 10, start: 0, end: 360, width: 0.8 },
      { type: 'arc', cx: 12, cy: 12, r: 6, start: 200, end: 520, width: 0.8 },
      { type: 'rect', x: 11.6, y: 4, w: 0.8, h: 16 },
    ],
    meaning: 'It represents growth and connection',
  },
  wordmark: { text: 'Maison Dorée', font: 'fraunces', weight: 400 },
  palette: [
    { name: 'Espresso', hex: '#3B2A20', role: 'ink', share: 10 },
    { name: 'Cream', hex: '#F5EEDC', role: 'paper', share: 60 },
    { name: 'Terracotta', hex: '#C4623A', role: 'primary', share: 25 },
    { name: 'Sand', hex: '#D9B38C', role: 'accent', share: 5 },
  ],
  type: { display: 'fraunces', text: 'dm-sans' },
});

// A brand that stands on its own facts.
const specific = () => parseSpec({
  slug: 'deux-fournees',
  name: 'Deux Fournées',
  business: {
    description: 'A sourdough bakery on rue Oberkampf.',
    facts: ['Two bakes a day, at 6am and 3pm', 'On rue Oberkampf since 2011', 'Only sourdough, 4 loaves on the menu'],
    competitors: [{ name: 'Paul', colours: ['#1A1A1A', '#C8A45C'] }, { name: 'Landemaine', colours: ['#7A1E2C'] }],
  },
  sentence: 'Bread comes out twice a day here, at 6am and at 3pm.',
  symbol: {
    grid: 24,
    shapes: [
      { type: 'circle', cx: 12, cy: 12, r: 10 },
      { type: 'rect', x: 0, y: 10.5, w: 24, h: 3, op: 'subtract' },
    ],
    meaning: 'A round loaf sliced once: the top half is the 6am bake, the bottom half the 3pm bake',
  },
  wordmark: { text: 'Deux Fournées', font: 'bricolage-grotesque', weight: 700 },
  palette: [
    { name: 'Night oven', hex: '#0E1B2A', role: 'ink', share: 10 },
    { name: 'Flour', hex: '#F4F7FB', role: 'paper', share: 55 },
    { name: 'Dawn green', hex: '#0B6E4F', role: 'primary', share: 30 },
    { name: 'Three o\'clock pink', hex: '#F25CA2', role: 'accent', share: 5 },
  ],
  type: { display: 'bricolage-grotesque', text: 'instrument-sans' },
});

const item = (res, id) => res.items.find((i) => i.id === id);

test('the generic artisan brand fails, and is told to go back to the sentence', async () => {
  const res = await checkBrand(artisan());
  for (const i of res.items) console.log(`${i.ok ? '[ok]  ' : '[FAIL]'} ${i.id}: ${i.detail}`);
  assert.equal(res.pass, false);
  const d = item(res, 'default-brand');
  assert.equal(d.ok, false);
  assert.match(d.detail, /go back to the sentence/i);
  const a = d.scores.find((s) => s.archetype === 'artisan');
  assert.ok(a.score >= 3, `artisan score ${a.score}`);
  assert.deepEqual(a.matched, ['cream background', 'terracotta / warm earth colour', 'name set in a serif', 'thin line icon']);
  assert.equal(item(res, 'symbol-meaning').ok, false);
  assert.equal(item(res, 'favicon-16').ok, false, 'thin line icon is mush at 16px');
  const s = item(res, 'sentence-facts');
  assert.equal(s.ok, false);
  for (const absent of ['1987', 'best', 'award-winning', 'Lyon']) assert.ok(s.detail.includes(absent), `sentence check names ${absent}`);
});

test('the specific brand passes every gate', async () => {
  const res = await checkBrand(specific());
  for (const i of res.items) console.log(`${i.ok ? '[ok]  ' : '[FAIL]'} ${i.id}: ${i.detail}`);
  assert.deepEqual(res.items.filter((i) => !i.ok).map((i) => i.id), []);
  assert.equal(res.pass, true);
  assert.deepEqual(res.items.map((i) => i.id).sort(), ['contrast', 'default-brand', 'favicon-16', 'font-licence', 'sentence-facts', 'symbol-meaning']);
  const f = item(res, 'favicon-16').measures;
  assert.equal(f.blobs, 2, 'the two halves stay apart at 16px');
});

test('favicon check uses the real 16px render', async () => {
  const png = await svgToPng(symbolToSvg(specific(), { size: 512, colour: '#000000', background: '#ffffff' }), 16);
  assert.ok(png.length > 0);
  const merged = specific();
  merged.symbol.shapes[1] = { ...merged.symbol.shapes[1], y: 11.7, h: 0.6 }; // a hairline cut closes up at 16px
  const res = await checkBrand(merged);
  assert.equal(item(res, 'favicon-16').ok, false);
  assert.match(item(res, 'favicon-16').detail, /merge|thin/);
});

test('contrast: every pair has a WCAG ratio, low contrast fails', async () => {
  const { pairs } = contrastPairs(specific());
  assert.ok(pairs.length >= 4);
  const body = pairs.find((p) => p.use.startsWith('body text'));
  assert.ok(body.ratio > 15 && body.ok);
  const pale = specific();
  pale.palette[0].hex = '#9FB0C0';
  const res = await checkBrand(pale);
  assert.equal(item(res, 'contrast').ok, false);
  assert.match(item(res, 'contrast').detail, /body text/);
});

test('fonts: catalog is OFL, unknown or non-OFL fonts fail', async () => {
  const catalog = await loadCatalog();
  assert.ok(catalog.length > 0, 'fonts/catalog.json is readable');
  const unknown = specific();
  unknown.type.text = 'helvetica-neue';
  assert.equal(item(await checkBrand(unknown), 'font-licence').ok, false);
  const paid = await checkBrand(specific(), { catalog: catalog.map((f) => (f.id === 'instrument-sans' ? { ...f, licence: 'Commercial' } : f)) });
  assert.match(item(paid, 'font-licence').detail, /not OFL/);
});

test('meaning and sentence checks', () => {
  assert.equal(checkMeaning({ symbol: { meaning: 'Symbolizes trust' } }).ok, false);
  assert.equal(checkMeaning({ symbol: { meaning: 'Logo' } }).ok, false);
  assert.equal(checkMeaning({ symbol: { meaning: 'A tram ticket punched twice' } }).ok, true);
  const s = specific();
  assert.equal(checkSentence({ ...s, sentence: 'Four sourdough loaves, baked on rue Oberkampf since 2011.' }).ok, true);
  assert.equal(checkSentence({ ...s, sentence: 'Sourdough for 3 generations.' }).ok, false);
  assert.equal(checkSentence({ ...s, business: { ...s.business, facts: [] } }).ok, false);
});

test('default-brand detector: monogram, luxury and startup are caught', async () => {
  const catalog = await loadCatalog();
  const mono = specific();
  mono.symbol = { grid: 24, meaning: 'The letter D of the name', shapes: [{ type: 'circle', cx: 12, cy: 12, r: 11, op: 'add', fill: 'primary' }, { type: 'path', d: 'M8 6h4a6 6 0 0 1 0 12H8z', op: 'subtract', fill: 'primary' }] };
  assert.ok(scoreDefaults(mono, { catalog }).find((s) => s.archetype === 'monogram').hit);

  const lux = specific();
  lux.palette = [
    { name: 'Black', hex: '#0A0A0A', role: 'paper', share: 70 }, { name: 'Ivory', hex: '#F2EFE8', role: 'ink', share: 10 },
    { name: 'Gold', hex: '#C9A24B', role: 'primary', share: 20 },
  ];
  lux.wordmark = { ...lux.wordmark, font: 'instrument-serif', weight: 400, case: 'upper', tracking: 220 };
  assert.ok(scoreDefaults(lux, { catalog }).find((s) => s.archetype === 'luxury').hit);

  const su = specific();
  su.palette[2].hex = '#7C3AED';
  su.palette[3].hex = '#3B82F6';
  su.world = { gradient: { stops: ['#7C3AED', '#3B82F6'], angle: 135, grain: 0.3 }, images: [], treatment: 'duotone' };
  su.wordmark = { ...su.wordmark, text: 'fournee', font: 'dm-sans', weight: 700, case: 'lower' };
  su.symbol.shapes = [{ type: 'circle', cx: 10, cy: 12, r: 8, op: 'add', fill: 'primary' }, { type: 'circle', cx: 15, cy: 12, r: 6, op: 'add', fill: 'accent' }];
  const res = await checkBrand(su);
  assert.equal(item(res, 'default-brand').ok, false);
  assert.match(item(res, 'default-brand').detail, /startup/);

  assert.ok(scoreDefaults(specific(), { catalog }).every((s) => !s.hit));
});

test('brand_start returns a worksheet and invents nothing', async () => {
  const tool = startTools.find((t) => t.name === 'brand_start');
  const business = { description: 'A sourdough bakery.', facts: ['Two bakes a day'], competitors: [{ name: 'Paul', colours: ['#1A1A1A', '#C8A45C'] }] };
  const out = await tool.handler({ name: 'Deux Fournées', business });
  const sheet = out.structuredContent;
  assert.match(sheet.sentence.prompt, /only this business can say, using only the facts given/);
  assert.deepEqual(sheet.facts, [{ id: 'F1', text: 'Two bakes a day' }]);
  assert.ok(sheet.missing_facts.questions.length > 0 && sheet.missing_facts.questions.length <= 3);
  assert.deepEqual(sheet.competitors.colours_taken, ['#1A1A1A', '#C8A45C']);
  assert.equal(sheet.directions.count, 3);
  assert.deepEqual(Object.keys(sheet.directions.each_direction_has), ['title', 'sentence', 'symbol_idea', 'colour_space', 'type_mood']);
  assert.deepEqual(sheet.avoid.default_brands.map((d) => d.name), ['artisan', 'startup', 'monogram', 'luxury']);
  assert.equal(sheet.spec_skeleton.slug, 'deux-fournees');
  assert.deepEqual(sheet.spec_skeleton.business.facts, ['Two bakes a day']);
  assert.match(sheet.spec_skeleton.sentence, /^TODO/);
  assert.equal(out.content[0].type, 'text');
  const empty = await tool.handler({ business: { description: 'A shop.' } });
  assert.equal(empty.structuredContent.missing_facts.questions.length, 3);
});

test('check_brand tool reports each gate', async () => {
  const tool = checkTools.find((t) => t.name === 'check_brand');
  const bad = await tool.handler({ spec: artisan() });
  assert.match(bad.content[0].text, /^FAIL/);
  assert.match(bad.content[0].text, /\[FAIL\] default-brand/);
  const good = await tool.handler({ spec: specific() });
  assert.match(good.content[0].text, /^PASS/);
});

test('blind_test: instructions without sampling, real call with it', async () => {
  const tool = blindTools.find((t) => t.name === 'blind_test');
  assert.deepEqual(QUESTIONS, ['What kind of business is this?', 'Who is it for?', 'What would you expect to pay?', "What's the one thing you remember?", 'Does anything look generic?']);
  const dir = await mkdtemp(path.join(tmpdir(), 'charte-blind-'));
  try {
    const board = path.join(dir, 'board.png');
    await writeFile(board, await svgToPng(symbolToSvg(specific(), { size: 64, background: '#ffffff' }), 64));
    const sentence = 'Bread comes out twice a day here.';

    const plain = await tool.handler({ board, sentence });
    assert.equal(plain.structuredContent.mode, 'instructions');
    assert.equal(plain.structuredContent.sampling_available, false);
    for (const q of QUESTIONS) assert.ok(plain.content[0].text.includes(q));
    assert.match(plain.content[0].text, /fresh sub-agent/);
    assert.ok(plain.content[0].text.includes(sentence));
    assert.ok(!plain.structuredContent.viewer_prompt.includes(sentence), 'the viewer never sees the sentence');

    let asked;
    const server = { server: { getClientCapabilities: () => ({ sampling: {} }), createMessage: async (req) => { asked = req; return { model: 'fake', content: { type: 'text', text: '1. A bakery.' } }; } } };
    const offer = await tool.handler({ board, sentence }, { server });
    assert.equal(offer.structuredContent.mode, 'instructions');
    assert.match(offer.content[0].text, /use_sampling: true/);
    const sampled = await tool.handler({ board, sentence, use_sampling: true }, { server });
    assert.equal(sampled.structuredContent.mode, 'sampling');
    assert.equal(sampled.structuredContent.answers, '1. A bakery.');
    assert.equal(asked.messages[0].content.type, 'image');
    assert.ok(!JSON.stringify(asked.messages).includes(sentence));

    await assert.rejects(tool.handler({ board: path.join(dir, 'nope.png') }), /Run render_board first/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
