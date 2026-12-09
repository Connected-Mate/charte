// Export: writes the whole brand folder (see CONTRACT.md).
//   spec.json, logo/*.svg + png (1024 and -512), favicons, tokens.css, tokens.json,
//   then board.png and book.pdf when the renderers are present.
import { mkdir, writeFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { parseSpec, colourByRole } from '../spec.js';
import { brandDir } from './out.js';

const PNG_SIZES = [1024, 512];
const SCALE_RATIO = 1.25;
const SCALE_STEPS = { xs: -2, sm: -1, base: 0, md: 1, lg: 2, xl: 3, '2xl': 4, '3xl': 5, '4xl': 6 };
const FALLBACK = { serif: 'Georgia, serif', sans: 'system-ui, sans-serif', mono: 'ui-monospace, monospace', display: 'system-ui, sans-serif' };

export function defaultOutDir(spec) {
  return brandDir(spec.slug);
}

// Sibling modules are loaded when called, so a missing renderer never breaks the export.
async function load(file) {
  try {
    return await import(new URL(file, import.meta.url).href);
  } catch (err) {
    if (err.code === 'ERR_MODULE_NOT_FOUND' && String(err.message).includes(path.basename(file))) return null;
    throw err;
  }
}

async function loadDeps(overrides = {}) {
  const need = (name) => !(name in overrides);
  const geometry = need('symbolToSvg') || need('svgToPng') ? await load('./geometry.js') : null;
  const wordmark = need('wordmarkToSvg') || need('lockupSvg') || need('listFonts') ? await load('./wordmark.js') : null;
  const board = need('renderBoard') ? await load('../render/board.js') : null;
  const book = need('renderBook') ? await load('../render/book.js') : null;
  const browser = need('closeBrowser') ? await load('../render/browser.js') : null;
  return {
    symbolToSvg: geometry?.symbolToSvg,
    svgToPng: geometry?.svgToPng,
    wordmarkToSvg: wordmark?.wordmarkToSvg,
    lockupSvg: wordmark?.lockupSvg,
    listFonts: wordmark?.listFonts,
    renderBoard: board?.renderBoard,
    renderBook: book?.renderBook,
    closeBrowser: browser?.closeBrowser,
    ...overrides,
  };
}

const kebab = (s) => String(s).normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// Puts a background behind an SVG that has none (the wordmark has no background option),
// with a margin of half the height around it. The viewBox does not always start at 0 0.
function withBackground(svg, fill) {
  return svg.replace(/<svg\b[^>]*>/, (open) => {
    const vb = /viewBox="([^"]+)"/.exec(open)?.[1].trim().split(/[\s,]+/).map(Number);
    if (vb?.length !== 4 || !vb.every(Number.isFinite)) return `${open}<rect width="100%" height="100%" fill="${fill}"/>`;
    const m = vb[3] / 2;
    const [x, y, w, h] = [vb[0] - m, vb[1] - m, vb[2] + 2 * m, vb[3] + 2 * m].map((n) => +n.toFixed(2));
    const padded = open
      .replace(/viewBox="[^"]+"/, `viewBox="${x} ${y} ${w} ${h}"`)
      .replace(/\swidth="[^"]+"/, ` width="${w}"`)
      .replace(/\sheight="[^"]+"/, ` height="${h}"`);
    return `${padded}<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`;
  });
}

// Logo PNG: `size` px wide, in the logo's own proportions (no square padding).
async function logoPng(svg, size) {
  const w = Number(/<svg[^>]*\swidth="([\d.]+)"/.exec(svg)?.[1]) || size;
  const density = Math.min(2400, Math.max(1, (72 * size) / w));
  return sharp(Buffer.from(svg), { density }).resize({ width: size }).png().toBuffer();
}

async function fontFamilies(spec, listFonts) {
  let catalog = [];
  try {
    catalog = (await listFonts?.()) ?? [];
  } catch {
    catalog = [];
  }
  const out = {};
  for (const role of ['display', 'text', 'detail']) {
    const id = spec.type[role];
    if (!id) continue;
    const font = catalog.find((f) => f.id === id);
    out[role] = { id, family: font?.family ?? id, fallback: FALLBACK[font?.style] ?? FALLBACK.sans };
  }
  return out;
}

export async function buildTokens(spec, listFonts) {
  const colour = {};
  for (const c of spec.palette) {
    if (!(c.role in colour)) colour[c.role] = c.hex; // first colour of a role owns the role name
    const key = kebab(c.name);
    if (key && !(key in colour)) colour[key] = c.hex;
  }
  const scale = {};
  for (const [name, step] of Object.entries(SCALE_STEPS)) scale[name] = `${+(SCALE_RATIO ** step).toFixed(3)}rem`;
  return {
    name: spec.name,
    colour,
    palette: spec.palette.map(({ name, hex, role, share }) => ({ name, hex, role, share })),
    font: await fontFamilies(spec, listFonts),
    weight: { wordmark: spec.wordmark.weight },
    scale: { ratio: SCALE_RATIO, size: scale },
  };
}

export function tokensToCss(tokens) {
  const lines = [`/* ${tokens.name} — brand tokens, made with Charte */`, ':root {'];
  for (const [k, v] of Object.entries(tokens.colour)) lines.push(`  --colour-${k}: ${v};`);
  for (const [k, f] of Object.entries(tokens.font)) lines.push(`  --font-${k}: "${f.family}", ${f.fallback};`);
  lines.push(`  --type-ratio: ${tokens.scale.ratio};`);
  for (const [k, v] of Object.entries(tokens.scale.size)) lines.push(`  --type-${k}: ${v};`);
  lines.push('}', '');
  return lines.join('\n');
}

async function listFiles(dir, base = dir) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.name === '.DS_Store') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await listFiles(full, base)));
    else out.push(path.relative(base, full).split(path.sep).join('/'));
  }
  return out.sort();
}

export async function exportBrand(input, outDir, overrides) {
  const spec = parseSpec(input);
  const dir = path.resolve(outDir ?? defaultOutDir(spec));
  const d = await loadDeps(overrides);
  for (const fn of ['symbolToSvg', 'svgToPng', 'wordmarkToSvg', 'lockupSvg']) {
    if (typeof d[fn] !== 'function') throw new Error(`export needs ${fn}, which is not available yet`);
  }
  const logoDir = path.join(dir, 'logo');
  await mkdir(logoDir, { recursive: true });

  const ink = colourByRole(spec, 'ink');
  const paper = colourByRole(spec, 'paper');
  const skipped = [];

  await writeFile(path.join(dir, 'spec.json'), JSON.stringify(spec, null, 2) + '\n');

  // Logo files. Standard = brand colours on transparent. Inverse = paper colour on the ink colour.
  const wm = await d.wordmarkToSvg(spec, {});
  const wmInverse = await d.wordmarkToSvg(spec, { colour: paper });
  const logos = {
    symbol: await d.symbolToSvg(spec, { size: 1024 }),
    'symbol-inverse': await d.symbolToSvg(spec, { size: 1024, colour: paper, background: ink }),
    wordmark: wm.svg,
    'wordmark-inverse': withBackground(wmInverse.svg, ink),
    'lockup-horizontal': await d.lockupSvg(spec, { layout: 'horizontal' }),
    'lockup-horizontal-inverse': await d.lockupSvg(spec, { layout: 'horizontal', colour: paper, background: ink }),
    'lockup-stacked': await d.lockupSvg(spec, { layout: 'stacked' }),
    'lockup-stacked-inverse': await d.lockupSvg(spec, { layout: 'stacked', colour: paper, background: ink }),
  };
  for (const [name, svg] of Object.entries(logos)) {
    await writeFile(path.join(logoDir, `${name}.svg`), svg);
    for (const size of PNG_SIZES) {
      const file = size === 1024 ? `${name}.png` : `${name}-${size}.png`;
      await writeFile(path.join(logoDir, file), await logoPng(svg, size));
    }
  }

  // Favicons: the symbol alone; the 180 px one (home screen) sits on the paper colour.
  await writeFile(path.join(dir, 'favicon.svg'), await d.symbolToSvg(spec, { size: 32 }));
  for (const size of [16, 32]) {
    await writeFile(path.join(dir, `favicon-${size}.png`), await d.svgToPng(await d.symbolToSvg(spec, { size }), size));
  }
  await writeFile(path.join(dir, 'favicon-180.png'), await d.svgToPng(await d.symbolToSvg(spec, { size: 180, background: paper }), 180));

  const tokens = await buildTokens(spec, d.listFonts);
  await writeFile(path.join(dir, 'tokens.json'), JSON.stringify(tokens, null, 2) + '\n');
  await writeFile(path.join(dir, 'tokens.css'), tokensToCss(tokens));

  let board = null;
  try {
    if (typeof d.renderBoard === 'function') board = await d.renderBoard(spec, dir);
    else skipped.push('board.png (board renderer not available)');
    if (typeof d.renderBook === 'function') await d.renderBook(spec, dir);
    else skipped.push('book.pdf (book renderer not available)');
  } finally {
    await d.closeBrowser?.();
  }

  return { dir, files: await listFiles(dir), board, skipped };
}
