#!/usr/bin/env node
// Builds the example brands (examples/briefs.js: nocturne, estran, coupure, tidewater) THROUGH the MCP server, the way Claude would:
// spawns src/server.js over stdio and calls the tools in the order of the method.
//   node scripts/build-examples.js            all of them
//   node scripts/build-examples.js estran     one (several slugs allowed)
// Output: examples/<slug>/ (board.png, book.pdf, book/page-XX.png, logo/, tokens.css, process/, build-report.json)
import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { converter } from 'culori';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { briefs } from '../examples/briefs.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const examples = path.join(root, 'examples');
const ORDER = ['brand_start', 'colour_space', 'list_fonts', 'set_wordmark', 'draw_symbol', 'brand_world', 'check_brand', 'render_board', 'render_book', 'export_brand', 'blind_test'];
const REQUIRED = ['brand_start', 'colour_space', 'set_wordmark', 'draw_symbol', 'brand_world', 'check_brand', 'render_board', 'render_book', 'export_brand'];
const TIMEOUT = 300_000;
const oklch = converter('oklch');

const exists = (p) => stat(p).then(() => true, () => false);
const textOf = (res) => (res.content ?? []).filter((c) => c.type === 'text').map((c) => c.text).join('\n');
const imagesOf = (res) => (res.content ?? []).filter((c) => c.type === 'image');
const hueGap = (a, b) => Math.abs(((a - b + 540) % 360) - 180);

async function shrinkPng(file, { maxWidth, maxBytes }) {
  const src = await readFile(file);
  const meta = await sharp(src).metadata();
  let width = Math.min(meta.width, maxWidth);
  let out = src;
  // full colour first: a 256-colour palette dithers soft shadows and gradients into dotted blobs
  for (let i = 0; i < 6; i += 1) {
    out = await sharp(src).resize({ width }).png({ compressionLevel: 9, effort: 8 }).toBuffer();
    if (out.length <= maxBytes) break;
    const pal = await sharp(src).resize({ width }).png({ compressionLevel: 9, palette: true, quality: 100, dither: 0, effort: 10 }).toBuffer();
    if (pal.length <= maxBytes) { out = pal; break; }
    width = Math.round(width * 0.85);
  }
  if (out.length < src.length || meta.width > maxWidth) await writeFile(file, out);
  return (await stat(file)).size;
}

async function saveImage(res, file, maxWidth = 1600) {
  const img = imagesOf(res)[0];
  if (!img) return null;
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, Buffer.from(img.data, 'base64'));
  await shrinkPng(file, { maxWidth, maxBytes: 600_000 });
  return file;
}

// Where does the chosen primary sit compared with the competitors? (rule 3, checked on the tool's own numbers)
function colourVerdict(spec, colourResult) {
  const primary = spec.palette.find((c) => c.role === 'primary').hex;
  const h = oklch(primary).h ?? 0;
  const taken = (colourResult?.competitorHues ?? []).map((x) => x.h);
  const nearest = taken.length ? Math.min(...taken.map((t) => hueGap(t, h))) : 180;
  const gap = (colourResult?.gaps ?? []).find((g) => {
    const width = g.width;
    const d = (h - g.from + 360) % 360;
    return d >= 0 && d <= width;
  });
  return { primary, hue: Math.round(h), nearestCompetitorHue: Math.round(nearest), inGap: gap ? `${Math.round(gap.from)}°→${Math.round(gap.to)}° (${Math.round(gap.width)}° free)` : null, ok: nearest >= 30 };
}

async function buildOne(client, tools, spec) {
  const dir = path.join(examples, spec.slug);
  const proc = path.join(dir, 'process');
  // start clean, but keep the blind test (it is written by hand after looking at the board)
  const keep = (await exists(path.join(dir, 'blind-test.md'))) ? await readFile(path.join(dir, 'blind-test.md')) : null;
  await rm(dir, { recursive: true, force: true });
  await mkdir(proc, { recursive: true });
  if (keep) await writeFile(path.join(dir, 'blind-test.md'), keep);

  const report = { slug: spec.slug, name: spec.name, sentence: spec.sentence, steps: [], files: {} };
  const bag = {
    name: spec.name,
    business: spec.business,
    competitors: spec.business.competitors.map(({ name, colours }) => ({ name, colours })),
    mood: undefined,
    slug: spec.slug,
    spec,
    symbol: spec.symbol,
    palette: spec.palette,
    wordmark: spec.wordmark,
    world: spec.world,
    images: spec.world.images,
    outDir: dir,
    out_dir: dir,
    out: dir,
    dir,
    board: path.join(dir, 'board.png'),
    sentence: spec.sentence,
  };

  const call = async (name) => {
    const tool = tools.get(name);
    if (!tool) {
      report.steps.push({ tool: name, ok: false, missing: true, detail: 'tool not registered by the server' });
      return null;
    }
    const props = Object.keys(tool.inputSchema?.properties ?? {});
    const args = Object.fromEntries(props.filter((k) => bag[k] !== undefined).map((k) => [k, bag[k]]));
    const t0 = Date.now();
    try {
      const res = await client.callTool({ name, arguments: args }, undefined, { timeout: TIMEOUT });
      const text = textOf(res);
      report.steps.push({ tool: name, ok: !res.isError, ms: Date.now() - t0, args: Object.keys(args), images: imagesOf(res).length, detail: text.slice(0, res.isError ? 2000 : 300) });
      return res.isError ? null : res;
    } catch (err) {
      report.steps.push({ tool: name, ok: false, ms: Date.now() - t0, detail: `client error: ${err.message}` });
      return null;
    }
  };

  for (const name of ORDER) {
    const res = await call(name);
    if (!res) continue;
    if (name === 'brand_start') await writeFile(path.join(proc, '01-brand-start.txt'), textOf(res));
    if (name === 'colour_space') {
      await saveImage(res, path.join(proc, '02-colour-space.png'));
      let parsed = null;
      try {
        parsed = JSON.parse(textOf(res));
      } catch { /* text is not JSON: verdict stays empty */ }
      report.colour = colourVerdict(spec, parsed);
    }
    if (name === 'set_wordmark') await saveImage(res, path.join(proc, '03-wordmark.png'));
    if (name === 'draw_symbol') await saveImage(res, path.join(proc, '04-symbol.png'));
    if (name === 'brand_world') await saveImage(res, path.join(proc, '05-world.png'));
    if (name === 'check_brand') {
      await writeFile(path.join(proc, '06-checks.txt'), textOf(res));
      report.checksPass = /^PASS/m.test(textOf(res));
    }
    if (name === 'blind_test') await writeFile(path.join(proc, '07-blind-test-instructions.txt'), textOf(res));
  }

  // tidy: files the colour tool saved at the root go to process/, pictures are made small enough for git
  if (await exists(path.join(dir, 'colour-space.png'))) await rm(path.join(dir, 'colour-space.png'));
  const board = path.join(dir, 'board.png');
  if (await exists(board)) report.files.board = await shrinkPng(board, { maxWidth: 2400, maxBytes: 2_000_000 });
  const bookDir = path.join(dir, 'book');
  if (await exists(bookDir)) {
    const pages = (await readdir(bookDir)).filter((f) => /^page-\d+\.png$/.test(f)).sort();
    for (const f of await readdir(bookDir)) if (f.endsWith('.png') && !pages.includes(f)) await shrinkPng(path.join(bookDir, f), { maxWidth: 1600, maxBytes: 400_000 });
    for (const p of pages) await shrinkPng(path.join(bookDir, p), { maxWidth: 1400, maxBytes: 350_000 });
    report.files.bookPages = pages.length;
  }
  for (const sub of ['world', 'logo', '.']) {
    const d = path.join(dir, sub);
    if (!(await exists(d))) continue;
    for (const f of await readdir(d)) {
      if (!f.endsWith('.png') || (sub === '.' && f === 'board.png')) continue;
      await shrinkPng(path.join(d, f), { maxWidth: 1600, maxBytes: 400_000 });
    }
  }
  const pdf = path.join(dir, 'book.pdf');
  if (await exists(pdf)) report.files.bookPdf = (await stat(pdf)).size;
  for (const f of ['tokens.css', 'tokens.json', 'logo/symbol.svg', 'logo/wordmark.svg', 'logo/lockup-horizontal.svg', 'logo/lockup-stacked.svg']) {
    report.files[f] = await exists(path.join(dir, f));
  }
  // the committed spec must not carry this machine's paths
  const specFile = path.join(dir, 'spec.json');
  const portable = { ...spec, world: { ...spec.world, images: spec.world.images.map((p) => path.relative(dir, p)) } };
  await writeFile(specFile, `${JSON.stringify(portable, null, 2)}\n`);

  report.ok = REQUIRED.every((n) => report.steps.find((s) => s.tool === n)?.ok) && Boolean(report.files.board) && report.files.bookPages === 15 && Boolean(report.files.bookPdf);
  const tmp = path.join(dir, 'build-report.json.tmp');
  await writeFile(tmp, `${JSON.stringify(report, null, 2)}\n`);
  await rename(tmp, path.join(dir, 'build-report.json'));
  // the examples are published: no machine path (user name) in any text file, paths start at the repo
  for (const f of ['build-report.json', 'process/01-brand-start.txt', 'process/06-checks.txt', 'process/07-blind-test-instructions.txt']) {
    const p = path.join(dir, f);
    if (await exists(p)) await writeFile(p, (await readFile(p, 'utf8')).split(`${root}${path.sep}`).join('').split(root).join('.').replace(/(?:\/Users|\/home|[A-Z]:\\Users)[^\s",]*/g, '…'));
  }
  return report;
}

export async function buildExamples(only = []) {
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [path.join(root, 'src', 'server.js')],
    cwd: root,
    env: { ...process.env, CHARTE_OUT: examples },
    stderr: 'pipe',
  });
  let serverErr = '';
  transport.stderr?.on('data', (d) => { serverErr += d; });
  const client = new Client({ name: 'charte-build-examples', version: '0.1.0' });
  const reports = [];
  try {
    await client.connect(transport);
    const { tools: list } = await client.listTools();
    const tools = new Map(list.map((t) => [t.name, t]));
    for (const spec of briefs) {
      if (only.length && !only.includes(spec.slug)) continue;
      reports.push(await buildOne(client, tools, spec));
    }
  } catch (err) {
    throw new Error(`${err.message}${serverErr ? `\nserver stderr:\n${serverErr.slice(-2000)}` : ''}`);
  } finally {
    await client.close().catch(() => {});
  }
  return reports;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const only = process.argv.slice(2);
  const unknown = only.filter((slug) => !briefs.some((b) => b.slug === slug));
  if (unknown.length) {
    console.error(`Unknown example: ${unknown.join(', ')}. Known: ${briefs.map((b) => b.slug).join(', ')}`);
    process.exit(1);
  }
  const reports = await buildExamples(only);
  for (const r of reports) {
    console.log(`\n${r.ok ? 'BUILT ' : 'FAILED'} ${r.slug}  board ${r.files.board ?? '-'} B, book ${r.files.bookPages ?? 0} pages, pdf ${r.files.bookPdf ?? '-'} B, checks ${r.checksPass ? 'pass' : 'not passing'}, colour ${JSON.stringify(r.colour ?? null)}`);
    for (const s of r.steps) console.log(`  ${s.ok ? 'ok  ' : s.missing ? 'MISS' : 'FAIL'} ${s.tool}${s.ok ? ` (${s.ms} ms, ${s.images} image)` : `: ${s.detail.slice(0, 600)}`}`);
  }
  process.exit(reports.length && reports.every((r) => r.ok) ? 0 : 1);
}
