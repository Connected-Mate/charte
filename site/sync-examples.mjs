#!/usr/bin/env node
// Copies the real brands made by Charte (../examples/<slug>/) into site/examples/ as light images
// and rewrites site/examples/manifest.js. Run: node site/sync-examples.mjs
import { readdir, mkdir, writeFile, readFile, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const here = path.dirname(fileURLToPath(import.meta.url));
const src = path.resolve(here, '..', 'examples');
const dst = path.join(here, 'examples');
const exists = (p) => stat(p).then(() => true, () => false);

async function shrink(from, to, width) {
  await sharp(from).resize({ width, withoutEnlargement: true }).webp({ quality: 82 }).toFile(to);
  const { width: w, height: h } = await sharp(to).metadata();
  return { w, h };
}

const PHOTO_FIRST = ['tidewater', 'nocturne']; // the brand whose photo leads the "your photos" section, first one found
const MAX_BYTES = 250 * 1024;

/** Web-sized WebP that always stays under MAX_BYTES: quality steps down, then the size, until it fits. */
async function light(input, to, { w, h, position } = {}) {
  let buf;
  fit: for (const scale of [1, 0.85, 0.7, 0.55]) {
    const size = { width: Math.round(w * scale), height: h ? Math.round(h * scale) : undefined };
    for (const quality of [80, 70, 60, 50]) {
      buf = await sharp(input).resize({ ...size, fit: 'cover', position, withoutEnlargement: !h }).webp({ quality }).toBuffer();
      if (buf.length <= MAX_BYTES) break fit;
    }
  }
  await writeFile(to, buf);
  const meta = await sharp(buf).metadata();
  return { w: meta.width, h: meta.height };
}

// The board is one fixed grid (src/render/board.js): 3200×2000, 40 padding, 28 gap, four 759 columns, rows 720 / 640 / 504.
const BOARD = { w: 3200, h: 2000 };
const TILES = [
  { id: 'world', x: 1614, y: 40, w: 1546, h: 720 },
  { id: 'use1', x: 827, y: 788, w: 759, h: 640 },
  { id: 'use2', x: 1614, y: 788, w: 759, h: 640 },
  { id: 'use3', x: 2401, y: 788, w: 759, h: 640 },
];

/** The owner's photo as taken, in every print treatment Charte knows, and on the brand (tiles cut from the real board). */
async function photoSet(slug, dir, out, spec) {
  const photosDir = path.join(src, 'photos');
  let from = null;
  for (const p of spec?.world?.images ?? []) {
    const abs = path.resolve(dir, p);
    if (await exists(abs)) { from = abs; break; }
  }
  if (!from && (await exists(photosDir))) {
    const f = (await readdir(photosDir)).sort().find((n) => n.startsWith(`${slug}-`));
    if (f) from = path.join(photosDir, f);
  }
  if (!from) return null;

  const w = 1400, h = 875, tw = 360, th = 225;
  const position = sharp.strategy.attention; // the same crop as the treatments, so before and after line up
  const original = await sharp(from, { failOn: 'none' }).rotate().resize(w, h, { fit: 'cover', position }).png().toBuffer();
  await light(original, path.join(out, 'photo-before.webp'), { w, h });
  await light(original, path.join(out, 'photo-before-s.webp'), { w: tw, h: th });

  let world = null;
  try { world = await import('../src/lib/world.js'); } catch {}
  const names = (world?.TREATMENTS ?? ['duotone']).filter((t) => t !== 'none');
  const treatments = [];
  for (const id of names) {
    let buf = null;
    try { buf = await world.treatImage(spec, from, { w, h, treatment: id }); } catch {}
    if (!buf) { // falls back to the small print made with the brand
      const made = path.join(dir, 'world', `image-1-${id}.png`);
      if (await exists(made)) buf = await readFile(made);
    }
    if (!buf) continue;
    await light(buf, path.join(out, `photo-${id}.webp`), { w, h });
    await light(buf, path.join(out, `photo-${id}-s.webp`), { w: tw, h: th });
    treatments.push({ id, src: `examples/${slug}/photo-${id}.webp`, thumb: `examples/${slug}/photo-${id}-s.webp` });
  }
  if (!treatments.length) return null;

  // On the brand: the world tile (the photo under the brand's line) and the three "in use" tiles of the board.
  const use = [];
  const boardPng = path.join(dir, 'board.png');
  const meta = await sharp(boardPng).metadata();
  const k = meta.width / BOARD.w;
  if (Math.abs(meta.height / meta.width - BOARD.h / BOARD.w) < 0.01) {
    for (const t of TILES) {
      const cut = await sharp(boardPng)
        .extract({ left: Math.round(t.x * k), top: Math.round(t.y * k), width: Math.round(t.w * k), height: Math.round(t.h * k) })
        .png().toBuffer();
      const size = await light(cut, path.join(out, `use-${t.id}.webp`), { w: t.id === 'world' ? 1160 : 570 });
      use.push({ id: t.id, src: `examples/${slug}/use-${t.id}.webp`, ...size });
    }
  }

  const chosen = treatments.some((t) => t.id === spec?.world?.treatment) ? spec.world.treatment : treatments[0].id;
  return { w, h, chosen, before: `examples/${slug}/photo-before.webp`, beforeThumb: `examples/${slug}/photo-before-s.webp`, treatments, use };
}


/** The pieces of the brand, chapter by chapter, from what Charte really wrote for it. */
async function brandPieces(slug, dir, out, spec) {
  const p = {};
  if (spec) {
    p.sentence = spec.sentence;
    p.tagline = spec.tagline ?? null;
    p.meaning = spec.symbol?.meaning ?? null;
    p.facts = (spec.business?.facts ?? []).filter((f) => !/^\[placeholder\]/i.test(f)).slice(0, 5);
    p.palette = (spec.palette ?? []).map(({ name, hex, role, share }) => ({ name, hex, role, share }));
    p.fonts = { display: spec.type?.display, text: spec.type?.text, detail: spec.type?.detail ?? null };
    p.competitors = (spec.business?.competitors ?? []).map(({ name, colours }) => ({ name, colours: colours ?? [] }));
  }
  const shots = {};
  for (const [id, file, width] of [['colour', 'process/02-colour-space.png', 1400], ['wordmark', 'process/03-wordmark.png', 1400], ['symbol', 'process/04-symbol.png', 1280]]) {
    const from = path.join(dir, file);
    if (await exists(from)) shots[id] = { src: `examples/${slug}/${id}.webp`, ...(await light(from, path.join(out, `${id}.webp`), { w: width })) };
  }
  p.shots = shots;
  // the brand on things: the three "in use" tiles and the world tile of the real board
  const boardPng = path.join(dir, 'board.png');
  const meta = await sharp(boardPng).metadata();
  const k = meta.width / BOARD.w;
  p.use = [];
  if (Math.abs(meta.height / meta.width - BOARD.h / BOARD.w) < 0.01) {
    for (const t of TILES) {
      const cut = await sharp(boardPng).extract({ left: Math.round(t.x * k), top: Math.round(t.y * k), width: Math.round(t.w * k), height: Math.round(t.h * k) }).png().toBuffer();
      const size = await light(cut, path.join(out, `use-${t.id}.webp`), { w: t.id === 'world' ? 1160 : 570 });
      p.use.push({ id: t.id, src: `examples/${slug}/use-${t.id}.webp`, ...size });
    }
  }
  p.blind = await readBlind(path.join(dir, 'blind-test.md'));
  return p;
}

/** blind-test.md → { first: { title, quotes, changed }, rows: [{ q, said, against }], open: [] } */
async function readBlind(file) {
  if (!(await exists(file))) return null;
  const md = await readFile(file, 'utf8');
  const parts = md.split(/^## /m);
  const r1 = parts.find((x) => /^Round 1/i.test(x));
  const first = r1 ? {
    title: r1.split('\n')[0].replace(/^Round 1\s*[—-]\s*/i, '').trim(),
    quotes: [...r1.matchAll(/^- "(.+)"\s*$/gm)].map((m) => m[1]),
    changed: (r1.match(/^What changed:\s*(.+)$/m) ?? [])[1] ?? null,
  } : null;
  const rows = [...md.matchAll(/^\| ([^|]+?) \| ([^|]+?) \| ([^|]+?) \|$/gm)]
    .map((m) => ({ q: m[1].trim(), said: m[2].trim(), against: m[3].trim() }))
    .filter((r) => !/^-+$/.test(r.q) && r.q !== 'Question');
  const verdictPart = parts.find((x) => /^Verdict/i.test(x)) ?? '';
  const verdict = verdictPart.split('\n')[0].replace(/^Verdict:\s*/i, '').trim() || null;
  const open = [...verdictPart.matchAll(/^- (.+)$/gm)].map((m) => m[1].trim());
  return { first, rows, verdict, open };
}

const brands = [];
const slugs = (await exists(src)) ? (await readdir(src, { withFileTypes: true })).filter((d) => d.isDirectory()).map((d) => d.name).sort() : [];

for (const slug of slugs) {
  const dir = path.join(src, slug);
  if (!(await exists(path.join(dir, 'board.png')))) continue;
  const out = path.join(dst, slug);
  await rm(out, { recursive: true, force: true });
  await mkdir(out, { recursive: true });

  let name = slug, spec = null;
  try { spec = JSON.parse(await readFile(path.join(dir, 'spec.json'), 'utf8')); name = spec.name ?? slug; } catch {}

  const board = await shrink(path.join(dir, 'board.png'), path.join(out, 'board.webp'), 1400);
  const pages = [];
  const bookDir = path.join(dir, 'book');
  if (await exists(bookDir)) {
    const files = (await readdir(bookDir)).filter((f) => /^page-\d+\.png$/.test(f)).sort();
    for (const f of files) {
      const n = f.match(/\d+/)[0];
      const size = await shrink(path.join(bookDir, f), path.join(out, `page-${n}.webp`), 900);
      pages.push({ src: `examples/${slug}/page-${n}.webp`, ...size });
    }
  }
  const entry = { slug, name, board: { src: `examples/${slug}/board.webp`, ...board }, pages };
  try { Object.assign(entry, await brandPieces(slug, dir, out, spec)); } catch (err) { console.warn(`${slug}: pieces skipped (${err.message})`); }

  try {
    const photo = await photoSet(slug, dir, out, spec);
    if (photo) entry.photo = photo;
  } catch (err) { console.warn(`${slug}: photo skipped (${err.message})`); }
  brands.push(entry);
}

const withPhoto = brands.filter((b) => b.photo).map((b) => b.slug);
const photoFrom = PHOTO_FIRST.find((s) => withPhoto.includes(s)) ?? withPhoto[0] ?? null;

await mkdir(dst, { recursive: true });
// "Claude alone": the same request as the article, no Charte (examples/plain-claude/) — the top of its page
let plain = null;
const plainPng = path.join(src, 'plain-claude', 'tidewater.png');
if (await exists(plainPng)) {
  const m = await sharp(plainPng).metadata();
  const top = await sharp(plainPng).extract({ left: 0, top: 0, width: m.width, height: Math.min(m.height, Math.round(m.width * 2.31)) }).png().toBuffer();
  plain = { src: 'examples/plain-tidewater.webp', ...(await light(top, path.join(dst, 'plain-tidewater.webp'), { w: 900 })) };
}
await writeFile(
  path.join(dst, 'manifest.js'),
  `// Written by site/sync-examples.mjs from ../examples/<slug>/ — do not edit by hand.\nwindow.CHARTE_EXAMPLES = ${JSON.stringify({ brands, photoFrom, plain })};\n`,
);
console.log(`${brands.length} brand(s) wired: ${brands.map((b) => `${b.slug} (${b.pages.length} pages)`).join(', ') || 'none yet'}; photos: ${withPhoto.map((x) => `${x} (${brands.find((b) => b.slug === x).photo.treatments.length} treatments)`).join(', ') || 'none'}; leads: ${photoFrom ?? 'none'}`);
