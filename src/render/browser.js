// One shared headless Chromium for every renderer (board, book).
// Never downloads a browser, never opens a window: playwright-core + the chromium already in the cache.
import { chromium } from 'playwright-core';
import { readdirSync, existsSync } from 'node:fs';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import os from 'node:os';
import path from 'node:path';

export const FONTS_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../fonts');

let browserPromise = null;

async function getBrowser() {
  if (!browserPromise) {
    browserPromise = chromium.launch({ headless: true, args: ['--allow-file-access-from-files'] }).catch((err) => {
      browserPromise = null;
      throw err;
    });
  }
  return browserPromise;
}

export async function closeBrowser() {
  const pending = browserPromise;
  browserPromise = null;
  if (pending) {
    const browser = await pending.catch(() => null);
    await browser?.close();
  }
}

// "Young Serif" / "young-serif" / "YoungSerif" → "young-serif" (the folder name in fonts/).
export function fontId(nameOrId) {
  const wanted = String(nameOrId ?? '').trim();
  const direct = wanted.toLowerCase().replace(/\s+/g, '-');
  if (existsSync(path.join(FONTS_DIR, direct))) return direct;
  const flat = wanted.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (existsSync(FONTS_DIR)) {
    for (const dir of readdirSync(FONTS_DIR)) {
      if (dir.replace(/[^a-z0-9]/g, '') === flat) return dir;
    }
  }
  return direct;
}

// @font-face rules (file URLs) for the given font ids; all fonts when none given.
// The CSS family name is the font id: font-family: "young-serif".
export function fontFaceCss(ids) {
  if (!existsSync(FONTS_DIR)) return '';
  const wanted = ids?.length ? [...new Set(ids.map(fontId))] : readdirSync(FONTS_DIR);
  let css = '';
  for (const id of wanted) {
    const dir = path.join(FONTS_DIR, id);
    if (!existsSync(dir)) continue;
    let files;
    try { files = readdirSync(dir); } catch { continue; }
    for (const file of files.filter((f) => /\.(ttf|otf)$/i.test(f)).sort()) {
      const weight = file.match(/-(\d{3})(?=[.-])/)?.[1] ?? '400';
      const style = /italic/i.test(file) ? 'italic' : 'normal';
      css += `@font-face{font-family:"${id}";src:url("${pathToFileURL(path.join(dir, file)).href}");font-weight:${weight};font-style:${style};}\n`;
    }
  }
  return css;
}

// The page is loaded from a temporary file so that file:// fonts and images are allowed.
async function withPage(html, { w, h, scale = 1 }, fn) {
  const browser = await getBrowser();
  const dir = await mkdtemp(path.join(os.tmpdir(), 'charte-'));
  const file = path.join(dir, 'page.html');
  const context = await browser.newContext({ viewport: { width: Math.round(w), height: Math.round(h) }, deviceScaleFactor: scale });
  try {
    await writeFile(file, html);
    const page = await context.newPage();
    await page.goto(pathToFileURL(file).href, { waitUntil: 'load' });
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all([...document.images].map((img) => (img.decode ? img.decode().catch(() => {}) : null)));
    });
    return await fn(page);
  } finally {
    await context.close();
    await rm(dir, { recursive: true, force: true });
  }
}

// html → PNG Buffer of exactly w×h CSS pixels (× scale device pixels).
export async function htmlToPng(html, { w = 1600, h = 1000, scale = 1 } = {}) {
  return withPage(html, { w, h, scale }, (page) =>
    page.screenshot({ type: 'png', clip: { x: 0, y: 0, width: Math.round(w), height: Math.round(h) } }));
}

// html → PDF Buffer; every page is w×h CSS pixels, backgrounds printed, no margins.
export async function htmlToPdf(html, { w = 1600, h = 1000 } = {}) {
  return withPage(html, { w, h }, (page) =>
    page.pdf({ width: `${Math.round(w)}px`, height: `${Math.round(h)}px`, printBackground: true, margin: { top: 0, right: 0, bottom: 0, left: 0 }, preferCSSPageSize: false }));
}
