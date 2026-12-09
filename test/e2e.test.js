// End to end, through the MCP server itself (stdio), the way Claude uses it:
// every tool of the method is there, the four example briefs pass the gates,
// and one brand goes from brand_start to export_brand with real files on disk.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm, stat } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { PDFDocument } from 'pdf-lib';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { briefs } from '../examples/briefs.js';
import { parseSpec } from '../src/spec.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const METHOD = ['brand_start', 'colour_space', 'list_fonts', 'set_wordmark', 'draw_symbol', 'brand_world', 'check_brand', 'render_board', 'render_book', 'export_brand', 'blind_test'];
const LONG = { timeout: 300_000 };

let client;
let tools;
let out;
const text = (res) => (res.content ?? []).filter((c) => c.type === 'text').map((c) => c.text).join('\n');
const images = (res) => (res.content ?? []).filter((c) => c.type === 'image');
// Send only the arguments the tool declares, like build-examples.js does.
const call = (name, bag) => {
  const props = Object.keys(tools.get(name).inputSchema?.properties ?? {});
  return client.callTool({ name, arguments: Object.fromEntries(props.filter((k) => bag[k] !== undefined).map((k) => [k, bag[k]])) }, undefined, LONG);
};

before(async () => {
  out = await mkdtemp(path.join(os.tmpdir(), 'charte-e2e-'));
  client = new Client({ name: 'charte-e2e', version: '0.1.0' });
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [path.join(root, 'src', 'server.js')], cwd: root, env: { ...process.env, CHARTE_OUT: out }, stderr: 'ignore' }));
  tools = new Map((await client.listTools()).tools.map((t) => [t.name, t]));
});

after(async () => {
  await client?.close().catch(() => {});
  if (out) await rm(out, { recursive: true, force: true });
});

test('the server registers every tool of the method', () => {
  for (const name of METHOD) assert.ok(tools.has(name), `missing tool ${name}`);
});

test('the four example briefs are valid specs that follow the method', () => {
  assert.equal(briefs.length, 4);
  for (const b of briefs) {
    const spec = parseSpec(b);
    assert.ok(spec.business.facts.length >= 4 && spec.business.facts.length <= 6, `${b.slug}: 4 to 6 facts`);
    assert.ok(spec.business.competitors.length >= 3 && spec.business.competitors.every((c) => c.colours.length), `${b.slug}: competitors with colours`);
    assert.ok(spec.wordmark.tweak, `${b.slug}: one redrawn letter`);
    assert.ok(spec.world.images.length >= 1, `${b.slug}: one photo`);
  }
});

test('check_brand passes on the four example brands', async () => {
  for (const spec of briefs) {
    const res = await call('check_brand', { spec });
    assert.ok(!res.isError, text(res));
    assert.match(text(res), /^PASS/m, `${spec.slug}: ${text(res)}`);
  }
});

test('colour_space puts each example primary in space no competitor owns', async () => {
  const { converter } = await import('culori');
  const oklch = converter('oklch');
  for (const spec of briefs) {
    const res = await call('colour_space', { competitors: spec.business.competitors.map(({ name, colours }) => ({ name, colours })) });
    assert.ok(!res.isError, text(res));
    assert.equal(images(res).length, 1, 'returns the swatch sheet as an image');
    const { competitorHues } = JSON.parse(text(res));
    const h = oklch(spec.palette.find((c) => c.role === 'primary').hex).h;
    for (const c of competitorHues) {
      const d = Math.abs(((c.h - h + 540) % 360) - 180);
      assert.ok(d >= 30, `${spec.slug}: primary at ${Math.round(h)}° is ${Math.round(d)}° from a competitor`);
    }
  }
});

test('one brand goes through the whole method and lands on disk', LONG, async () => {
  const spec = briefs[0];
  const dir = path.join(out, spec.slug);
  const bag = { name: spec.name, business: spec.business, competitors: spec.business.competitors.map(({ name, colours }) => ({ name, colours })), slug: spec.slug, spec, symbol: spec.symbol, palette: spec.palette, wordmark: spec.wordmark, world: spec.world, images: spec.world.images, outDir: dir, out_dir: dir, board: path.join(dir, 'board.png'), sentence: spec.sentence };

  for (const name of METHOD) {
    const res = await call(name, bag);
    assert.ok(!res.isError, `${name}: ${text(res)}`);
    if (['colour_space', 'set_wordmark', 'draw_symbol', 'brand_world', 'render_board', 'render_book', 'export_brand'].includes(name)) {
      assert.ok(images(res).length >= 1, `${name} returns an image to look at`);
    }
  }

  const board = await sharp(path.join(dir, 'board.png')).metadata();
  assert.equal(board.format, 'png');
  assert.ok(board.width >= 2000, `board is ${board.width}px wide`);

  const pdf = await PDFDocument.load(await readFile(path.join(dir, 'book.pdf')));
  assert.equal(pdf.getPageCount(), 15);
  const pages = (await readdir(path.join(dir, 'book'))).filter((f) => /^page-\d+\.png$/.test(f));
  assert.equal(pages.length, 15);

  for (const f of ['symbol', 'wordmark', 'lockup-horizontal', 'lockup-stacked', 'symbol-inverse', 'wordmark-inverse']) {
    const svg = await readFile(path.join(dir, 'logo', `${f}.svg`), 'utf8');
    assert.match(svg, /<svg[\s\S]*<path/, `logo/${f}.svg is a real vector`);
    assert.doesNotMatch(svg, /<text/, `logo/${f}.svg has no live text`);
    assert.ok((await stat(path.join(dir, 'logo', `${f}.png`))).size > 0);
  }
  const fav = await sharp(path.join(dir, 'favicon-16.png')).metadata();
  assert.equal(fav.width, 16);
  const css = await readFile(path.join(dir, 'tokens.css'), 'utf8');
  for (const c of spec.palette) assert.ok(css.toLowerCase().includes(c.hex.toLowerCase()), `tokens.css has ${c.name}`);
  JSON.parse(await readFile(path.join(dir, 'tokens.json'), 'utf8'));
  assert.equal(JSON.parse(await readFile(path.join(dir, 'spec.json'), 'utf8')).slug, spec.slug);
});

test('the committed examples are complete and small enough for git', async (t) => {
  for (const { slug } of briefs) {
    const dir = path.join(root, 'examples', slug);
    const board = await stat(path.join(dir, 'board.png')).catch(() => null);
    if (!board) return t.skip(`examples/${slug} not built yet: npm run examples`);
    assert.ok(board.size <= 2_100_000, `${slug}/board.png is ${board.size} bytes`);
    assert.ok((await stat(path.join(dir, 'book.pdf'))).size > 10_000);
    assert.equal((await readdir(path.join(dir, 'book'))).filter((f) => /^page-\d+\.png$/.test(f)).length, 15);
    const spec = await readFile(path.join(dir, 'spec.json'), 'utf8');
    assert.doesNotMatch(spec, /\/Users\//, `${slug}/spec.json carries no machine path`);
  }
});
