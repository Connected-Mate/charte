// Wordmark: the name set in a real open-licence font, converted to vector paths,
// with one letter redrawn so the word belongs to the brand.
//
// Everything is geometry: glyph outlines come from the font file (opentype.js), the tweak
// edits those outlines (no mask, no image), and the result is one clean SVG.
//
// Tweaks (spec.wordmark.tweak = { letter, kind }):
//   cut          one thin straight horizontal cut through the letter
//   notch        a corner bitten off at 45°
//   extend       a stroke pulled longer: ascender up, descender down, otherwise the letter is drawn out sideways
//   join         the letter is tied to the next one by a bar on the baseline
//   swap-symbol  the letter is replaced by the brand symbol
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import opentype from 'opentype.js';
import { symbolToSvg } from './geometry.js';

const FONT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../fonts');
const EM = 200; // drawing size: 1 em = 200 SVG units
const HEX = /^#[0-9a-fA-F]{6}$/;
export const TWEAKS = ['cut', 'extend', 'swap-symbol', 'notch', 'join'];

let catalogCache;
const fontCache = new Map();

/** The font catalog: [{ id, family, licence, style, weights: {400: file}, note, source }]. */
export function listFonts() {
  catalogCache ??= JSON.parse(readFileSync(path.join(FONT_DIR, 'catalog.json'), 'utf8'));
  return catalogCache.map((f) => ({ ...f, weights: { ...f.weights } }));
}

/** Absolute path of the font file closest to the asked weight. */
export function fontFile(id, weight = 500) {
  const entry = listFonts().find((f) => f.id === id);
  if (!entry) throw new Error(`wordmark: unknown font "${id}". Use an id from list_fonts: ${listFonts().map((f) => f.id).join(', ')}`);
  const weights = Object.keys(entry.weights).map(Number);
  const w = Number(weight) || 500;
  const best = weights.reduce((a, b) => (Math.abs(b - w) < Math.abs(a - w) ? b : a));
  return { file: path.join(FONT_DIR, id, entry.weights[best]), weight: best, entry };
}

function loadFont(id, weight) {
  const { file, weight: used, entry } = fontFile(id, weight);
  if (!fontCache.has(file)) {
    const buf = readFileSync(file);
    fontCache.set(file, opentype.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)));
  }
  return { font: fontCache.get(file), weight: used, entry };
}

const r2 = (n) => +n.toFixed(2);

// ---------- outline helpers (commands are opentype's: M L Q C Z, y pointing down) ----------

function toData(cmds) {
  let d = '';
  for (const c of cmds) {
    if (c.type === 'M') d += `M${r2(c.x)} ${r2(c.y)}`;
    else if (c.type === 'L') d += `L${r2(c.x)} ${r2(c.y)}`;
    else if (c.type === 'Q') d += `Q${r2(c.x1)} ${r2(c.y1)} ${r2(c.x)} ${r2(c.y)}`;
    else if (c.type === 'C') d += `C${r2(c.x1)} ${r2(c.y1)} ${r2(c.x2)} ${r2(c.y2)} ${r2(c.x)} ${r2(c.y)}`;
    else d += 'Z';
  }
  return d;
}

function polyData(contours) {
  return contours.map((c) => 'M' + c.map(([x, y]) => `${r2(x)} ${r2(y)}`).join('L') + 'Z').join('');
}

/** Curves → closed polygons (fine enough to stay smooth at any print size). */
function flatten(cmds, steps = 24) {
  const contours = [];
  let cur = null;
  let px = 0, py = 0;
  for (const c of cmds) {
    if (c.type === 'M') {
      if (cur?.length > 2) contours.push(cur);
      cur = [[c.x, c.y]];
    } else if (c.type === 'L') {
      cur.push([c.x, c.y]);
    } else if (c.type === 'Q') {
      for (let i = 1; i <= steps; i++) {
        const t = i / steps, u = 1 - t;
        cur.push([u * u * px + 2 * u * t * c.x1 + t * t * c.x, u * u * py + 2 * u * t * c.y1 + t * t * c.y]);
      }
    } else if (c.type === 'C') {
      for (let i = 1; i <= steps; i++) {
        const t = i / steps, u = 1 - t;
        cur.push([
          u * u * u * px + 3 * u * u * t * c.x1 + 3 * u * t * t * c.x2 + t * t * t * c.x,
          u * u * u * py + 3 * u * u * t * c.y1 + 3 * u * t * t * c.y2 + t * t * t * c.y,
        ]);
      }
    } else if (c.type === 'Z') {
      if (cur?.length > 2) contours.push(cur);
      cur = null;
    }
    if (c.type !== 'Z') { px = c.x; py = c.y; }
  }
  if (cur?.length > 2) contours.push(cur);
  return contours;
}

function boundsOf(contours) {
  let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
  for (const c of contours) for (const [x, y] of c) {
    if (x < x1) x1 = x; if (x > x2) x2 = x;
    if (y < y1) y1 = y; if (y > y2) y2 = y;
  }
  return { x1, y1, x2, y2 };
}

/** Where the outline crosses the line axis=value (axis 0: vertical line x=value, 1: horizontal line y=value). Sorted. */
function crossings(contours, axis, value) {
  const o = 1 - axis;
  const out = [];
  for (const c of contours) {
    for (let i = 0; i < c.length; i++) {
      const a = c[i], b = c[(i + 1) % c.length];
      if ((a[axis] <= value) !== (b[axis] <= value)) {
        out.push(a[o] + ((value - a[axis]) / (b[axis] - a[axis])) * (b[o] - a[o]));
      }
    }
  }
  return out.sort((p, q) => p - q);
}

/** Length of ink along that line. */
function inkAlong(contours, axis, value) {
  const xs = crossings(contours, axis, value);
  let sum = 0;
  for (let i = 0; i + 1 < xs.length; i += 2) sum += xs[i + 1] - xs[i];
  return sum;
}

/** Keep the part of each polygon where n·p >= k. */
function clipHalfPlane(contours, n, k) {
  const out = [];
  for (const c of contours) {
    const res = [];
    for (let i = 0; i < c.length; i++) {
      const a = c[i], b = c[(i + 1) % c.length];
      const da = n[0] * a[0] + n[1] * a[1] - k;
      const db = n[0] * b[0] + n[1] * b[1] - k;
      if (da >= 0) res.push(a);
      if ((da >= 0) !== (db >= 0)) {
        const t = da / (da - db);
        res.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]);
      }
    }
    if (res.length > 2) out.push(res);
  }
  return out;
}

/**
 * Cut the outline along the line axis=thr and pull the far side away by delta, bridging the gap
 * with straight lines: strokes crossing the line get longer, everything else keeps its shape.
 * far = +1: the side with larger coordinates moves; -1: the smaller side moves.
 */
function stretch(cmds, axis, thr, delta, far) {
  const k = axis === 0 ? 'x' : 'y';
  const isFar = (v) => (far > 0 ? v > thr : v < thr);
  const sh = (pt, on) => (on ? (axis === 0 ? [pt[0] + delta, pt[1]] : [pt[0], pt[1] + delta]) : pt);
  const out = [];
  let p0 = [0, 0];
  for (const c of cmds) {
    if (c.type === 'Z') { out.push({ type: 'Z' }); continue; }
    const p = [c.x, c.y];
    const a = isFar(p0[axis]), b = isFar(p[axis]);
    if (c.type === 'M' || c.type === 'L') {
      const q = sh(p, b);
      out.push({ type: c.type, x: q[0], y: q[1] });
    } else if (a === b) {
      const q = sh(p, b), q1 = sh([c.x1, c.y1], b);
      if (c.type === 'Q') out.push({ type: 'Q', x1: q1[0], y1: q1[1], x: q[0], y: q[1] });
      else {
        const q2 = sh([c.x2, c.y2], b);
        out.push({ type: 'C', x1: q1[0], y1: q1[1], x2: q2[0], y2: q2[1], x: q[0], y: q[1] });
      }
    } else {
      // The curve crosses the line: split it there, keep each half rigid, bridge with a straight line.
      const pts = c.type === 'Q' ? [p0, [c.x1, c.y1], p] : [p0, [c.x1, c.y1], [c.x2, c.y2], p];
      const at = (t) => {
        let level = pts;
        while (level.length > 1) level = level.slice(1).map((q, i) => [level[i][0] + t * (q[0] - level[i][0]), level[i][1] + t * (q[1] - level[i][1])]);
        return level[0];
      };
      let lo = 0, hi = 1;
      for (let i = 0; i < 40; i++) {
        const mid = (lo + hi) / 2;
        if (isFar(at(mid)[axis]) === a) lo = mid; else hi = mid;
      }
      const t = (lo + hi) / 2;
      const left = [pts[0]], right = [pts[pts.length - 1]];
      let level = pts;
      while (level.length > 1) {
        level = level.slice(1).map((q, i) => [level[i][0] + t * (q[0] - level[i][0]), level[i][1] + t * (q[1] - level[i][1])]);
        left.push(level[0]);
        right.unshift(level[level.length - 1]);
      }
      const emit = (seg, on) => {
        const s = seg.map((q) => sh(q, on));
        if (s.length === 3) out.push({ type: 'Q', x1: s[1][0], y1: s[1][1], x: s[2][0], y: s[2][1] });
        else out.push({ type: 'C', x1: s[1][0], y1: s[1][1], x2: s[2][0], y2: s[2][1], x: s[3][0], y: s[3][1] });
      };
      emit(left, a);
      const bridge = sh(right[0], b);
      out.push({ type: 'L', x: bridge[0], y: bridge[1] });
      emit(right, b);
    }
    p0 = p;
  }
  return out;
}

// ---------- font measures ----------

function measures(font) {
  const s = EM / font.unitsPerEm;
  const glyphBox = (ch) => {
    const g = font.charToGlyph(ch);
    return g && g.index ? boundsOf(flatten(g.getPath(0, 0, EM).commands)) : null;
  };
  const cap = (font.tables.os2?.sCapHeight || 0) * s || -(glyphBox('H')?.y1 ?? -0.7 * EM);
  const xh = (font.tables.os2?.sxHeight || 0) * s || -(glyphBox('x')?.y1 ?? -0.5 * EM);
  // Stem: how thick a vertical stroke is, read through the middle of "l" (or "I").
  let stem = 0.09 * EM;
  for (const ch of ['l', 'I', 'i']) {
    const g = font.charToGlyph(ch);
    if (!g || !g.index) continue;
    const xs = crossings(flatten(g.getPath(0, 0, EM).commands), 1, -xh * 0.5);
    if (xs.length >= 2) { stem = xs[1] - xs[0]; break; }
  }
  return { cap, xh, stem };
}

// ---------- the tweaks ----------

function tweakCut(cmds, m) {
  // One straight horizontal cut, placed where it crosses the least ink (stems only, clear of bars and serifs).
  const polys = flatten(cmds);
  const b = boundsOf(polys);
  const h = b.y2 - b.y1;
  const gap = Math.max(0.018 * EM, m.stem * 0.25);
  let best = null;
  for (const f of [0.5, 0.45, 0.55, 0.4, 0.6, 0.35, 0.65, 0.3, 0.7]) {
    const y = b.y2 - h * f;
    const ink = Math.max(inkAlong(polys, 1, y), inkAlong(polys, 1, y - gap * 1.5), inkAlong(polys, 1, y + gap * 1.5));
    if (ink > 0 && (!best || ink < best.ink * 0.97)) best = { y, ink };
  }
  const y = best?.y ?? b.y2 - h / 2;
  const upper = clipHalfPlane(polys, [0, -1], -(y - gap / 2));
  const lower = clipHalfPlane(polys, [0, 1], y + gap / 2);
  return { d: polyData([...upper, ...lower]) };
}

// Ink box of the symbol in grid units (sampled, subtracts included), so a swapped-in symbol fills the
// place of the letter instead of floating inside its grid padding. Whole grid when it cannot tell.
function symbolInk(symbol) {
  const grid = symbol.grid ?? 24;
  const whole = { x: 0, y: 0, w: grid, h: grid };
  const tests = [];
  for (const sh of symbol.shapes) {
    if (sh.transform || sh.type === 'path') return whole;
    let inside;
    if (sh.type === 'circle') inside = (x, y) => Math.hypot(x - sh.cx, y - sh.cy) <= sh.r;
    else if (sh.type === 'rect') inside = (x, y) => x >= sh.x && x <= sh.x + sh.w && y >= sh.y && y <= sh.y + sh.h;
    else if (sh.type === 'polygon') inside = (x, y) => crossings([sh.points], 1, y).filter((v) => v < x).length % 2 === 1;
    else if (sh.type === 'arc') {
      const sweep = (((sh.end - sh.start) % 360) + 360) % 360 || 360;
      inside = (x, y) => {
        const d = Math.hypot(x - sh.cx, y - sh.cy);
        if (d > sh.r + sh.width / 2 || d < sh.r - sh.width / 2) return false;
        const ang = (((Math.atan2(y - sh.cy, x - sh.cx) * 180) / Math.PI + 90 - sh.start) % 360 + 720) % 360; // 0 = 12 o'clock, clockwise
        return ang <= sweep;
      };
    } else return whole;
    tests.push({ inside, cut: sh.op === 'subtract' });
  }
  const N = 96;
  let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const x = ((i + 0.5) * grid) / N, y = ((j + 0.5) * grid) / N;
    let on = false;
    for (const t of tests) if (t.inside(x, y)) on = !t.cut;
    if (on) { x1 = Math.min(x1, x); x2 = Math.max(x2, x); y1 = Math.min(y1, y); y2 = Math.max(y2, y); }
  }
  const half = grid / N / 2;
  if (!(x2 - x1 > grid * 0.15 && y2 - y1 > grid * 0.15)) return whole;
  return { x: x1 - half, y: y1 - half, w: x2 - x1 + half * 2, h: y2 - y1 + half * 2 };
}

function tweakNotch(cmds, m) {
  const polys = flatten(cmds);
  const n = [Math.SQRT1_2, Math.SQRT1_2]; // from the top-left corner inwards
  let min = Infinity;
  for (const c of polys) for (const p of c) min = Math.min(min, n[0] * p[0] + n[1] * p[1]);
  const depth = Math.max(0.035 * EM, m.stem * 0.62);
  return { d: polyData(clipHalfPlane(polys, n, min + depth)) };
}

function tweakExtend(cmds, m, ch) {
  const polys = flatten(cmds);
  const b = boundsOf(polys);
  const lower = ch !== ch.toUpperCase();
  if (lower && -b.y1 > m.xh * 1.12) {
    // ascender: pull the top up
    const thr = -(m.xh * 1.04 + (-b.y1 - m.xh * 1.04) * 0.45);
    return { d: toData(stretch(cmds, 1, thr, -0.24 * EM, -1)), how: 'ascender pulled up' };
  }
  if (b.y2 > 0.1 * EM) {
    // descender: pull the bottom down
    return { d: toData(stretch(cmds, 1, b.y2 * 0.5, 0.22 * EM, 1)), how: 'descender pulled down' };
  }
  // otherwise draw the letter out sideways, cutting where the least ink crosses (so stems keep their weight)
  const w = b.x2 - b.x1;
  let best = null;
  for (const f of [0.5, 0.58, 0.42, 0.66, 0.34, 0.74, 0.26]) {
    const ink = inkAlong(polys, 0, b.x1 + w * f);
    if (ink > 0 && (!best || ink < best.ink - 0.01 * EM)) best = { f, ink };
  }
  const delta = Math.max(0.3 * EM, w * 0.45);
  const thr = b.x1 + w * (best?.f ?? 0.5);
  return { d: toData(stretch(cmds, 0, thr, delta, 1)), advance: delta, how: 'drawn out sideways' };
}

// ---------- layout ----------

function casedChars(wm) {
  let t = String(wm.text ?? '');
  if (wm.case === 'lower') t = t.toLowerCase();
  else if (wm.case === 'upper') t = t.toUpperCase();
  return Array.from(t);
}

function esc(s) {
  return String(s).replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c]);
}

function checkColour(v, what) {
  if (v == null) return undefined;
  if (!HEX.test(v)) throw new Error(`wordmark: ${what} must be #RRGGBB`);
  return v;
}

function inkColour(spec, colour) {
  return colour ?? spec?.palette?.find((c) => c.role === 'ink')?.hex ?? '#111111';
}

/**
 * Lay the word out. Returns the pieces in drawing units (baseline at y = 0):
 * { body, bounds:{x1,y1,x2,y2}, cap, xh, stem, tweak:{kind,letter,char,how}|null, font }
 */
function build(spec, { colour, tweak = true } = {}) {
  const wm = spec?.wordmark;
  if (!wm || !wm.text || !String(wm.text).trim()) throw new Error('wordmark: no text to set');
  const { font, weight, entry } = loadFont(wm.font, wm.weight ?? 500);
  const m = measures(font);
  const chars = casedChars(wm);
  const fill = inkColour(spec, colour);
  const track = ((Number(wm.tracking) || 0) / 1000) * EM;
  const s = EM / font.unitsPerEm;

  let tw = tweak && wm.tweak ? wm.tweak : null;
  if (tw) {
    if (!TWEAKS.includes(tw.kind)) throw new Error(`wordmark: unknown tweak "${tw.kind}". Use one of: ${TWEAKS.join(', ')}`);
    if (!Number.isInteger(tw.letter) || tw.letter < 0 || tw.letter >= chars.length) throw new Error(`wordmark: tweak.letter must be between 0 and ${chars.length - 1} ("${chars.join('')}")`);
    if (!chars[tw.letter].trim()) throw new Error('wordmark: tweak.letter points at a space');
    if (tw.kind === 'join' && (tw.letter + 1 >= chars.length || !chars[tw.letter + 1].trim())) throw new Error('wordmark: join needs a letter right after the chosen one');
    if (tw.kind === 'swap-symbol' && !spec?.symbol?.shapes?.length) throw new Error('wordmark: swap-symbol needs the brand symbol (draw_symbol first)');
  }

  const missing = chars.filter((ch) => ch.trim() && !font.charToGlyph(ch)?.index);
  if (missing.length) throw new Error(`wordmark: ${entry.family} has no glyph for "${[...new Set(missing)].join('')}"`);

  const glyphs = chars.map((ch) => font.charToGlyph(ch));
  let d = '';
  let extra = '';
  let pen = 0;
  let how;
  const all = []; // polygons of everything drawn, for the bounds
  const flats = [];
  for (let i = 0; i < chars.length; i++) {
    const g = glyphs[i];
    if (i > 0) pen += font.getKerningValue(glyphs[i - 1], g) * s + track;
    let adv = (g.advanceWidth || 0) * s;
    const cmds = g.getPath(pen, 0, EM).commands;
    let polys = null;
    if (tw && tw.letter === i && tw.kind === 'swap-symbol') {
      // Optical size of the letter it replaces: its real height (dot, ascender or capital), and round
      // x-height letters get a little overshoot, centred on the x-height band.
      const gb = cmds.length ? boundsOf(flatten(cmds)) : { y1: -m.xh };
      const tall = -gb.y1 > m.xh * 1.12;
      const size = tall ? -gb.y1 : m.xh * 1.1;
      const top = tall ? -size : -m.xh / 2 - size / 2;
      const ink = symbolInk(spec.symbol);
      const sw = (size * ink.w) / ink.h;
      const side = 0.06 * EM;
      const inner = symbolToSvg(spec, { size: r2(size), colour });
      extra += inner.replace(/^<svg ([^>]*?)width="[^"]*" height="[^"]*" viewBox="[^"]*"/, `<svg $1x="${r2(pen + side)}" y="${r2(top)}" width="${r2(sw)}" height="${r2(size)}" viewBox="${r2(ink.x)} ${r2(ink.y)} ${r2(ink.w)} ${r2(ink.h)}"`);
      polys = [[[pen + side, top], [pen + side + sw, top], [pen + side + sw, top + size], [pen + side, top + size]]];
      adv = sw + side * 2;
      how = `replaced by the symbol, sized on the ${tall ? 'full height of the letter' : 'x-height'}`;
    } else if (cmds.length) {
      let piece = { d: toData(cmds) };
      if (tw && tw.letter === i) {
        if (tw.kind === 'cut') piece = tweakCut(cmds, m);
        else if (tw.kind === 'notch') piece = tweakNotch(cmds, m);
        else if (tw.kind === 'extend') piece = tweakExtend(cmds, m, chars[i]);
        how = piece.how;
      }
      d += piece.d;
      adv += piece.advance ?? 0;
      polys = flatten(pathCommands(piece.d));
    }
    flats.push(polys);
    if (polys) all.push(...polys);
    pen += adv;
  }

  if (tw?.kind === 'join') {
    // A bar on the baseline from the foot of this letter to the foot of the next.
    const t = Math.max(0.03 * EM, m.stem * 0.8);
    const a = flats[tw.letter], b = flats[tw.letter + 1];
    const xa = crossings(a, 1, -t / 2), xb = crossings(b, 1, -t / 2);
    const from = xa.length ? xa[xa.length - 1] : boundsOf(a).x2;
    const to = xb.length ? xb[0] : boundsOf(b).x1;
    if (to > from) {
      const bar = [[from - t * 0.5, -t], [to + t * 0.5, -t], [to + t * 0.5, 0], [from - t * 0.5, 0]];
      d += polyData([bar]);
      all.push(bar);
    }
    how = 'tied to the next letter by a bar on the baseline';
  }

  const bounds = boundsOf(all);
  if (!Number.isFinite(bounds.x1)) throw new Error('wordmark: nothing to draw');
  const body = (d ? `<path d="${d}" fill="${fill}"/>` : '') + extra;
  return {
    body, bounds, cap: m.cap, xh: m.xh, stem: m.stem, text: chars.join(''),
    font: { id: entry.id, family: entry.family, weight, licence: entry.licence },
    tweak: tw ? { kind: tw.kind, letter: tw.letter, char: chars[tw.letter], how } : null,
  };
}

// Path data written by this file → opentype-style commands (only M L Q C Z, absolute).
function pathCommands(d) {
  const out = [];
  const re = /([MLQCZ])([^MLQCZ]*)/g;
  let mt;
  while ((mt = re.exec(d))) {
    const v = mt[2].trim() ? mt[2].trim().split(/[\s,]+/).map(Number) : [];
    if (mt[1] === 'M' || mt[1] === 'L') out.push({ type: mt[1], x: v[0], y: v[1] });
    else if (mt[1] === 'Q') out.push({ type: 'Q', x1: v[0], y1: v[1], x: v[2], y: v[3] });
    else if (mt[1] === 'C') out.push({ type: 'C', x1: v[0], y1: v[1], x2: v[2], y2: v[3], x: v[4], y: v[5] });
    else out.push({ type: 'Z' });
  }
  return out;
}

/**
 * The wordmark as a standalone SVG: text as real paths, tracking, case, kerning, tweak applied.
 * @param spec  full BrandSpec or { wordmark, symbol?, palette? }
 * @param opts  colour (#RRGGBB, default: palette ink) · tweak (false = the plain setting, to compare)
 * @returns {{svg, width, height, baseline, capHeight, xHeight, font, tweak}} sizes in SVG units; baseline counted from the top
 */
export function wordmarkToSvg(spec, { colour, tweak = true } = {}) {
  colour = checkColour(colour, 'colour');
  const w = build(spec, { colour, tweak });
  const { x1, y1, x2, y2 } = w.bounds;
  const width = r2(x2 - x1), height = r2(y2 - y1);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${r2(x1)} ${r2(y1)} ${width} ${height}" role="img"><title>${esc(w.text)}</title>${w.body}</svg>`;
  return { svg, width, height, baseline: r2(-y1), capHeight: r2(w.cap), xHeight: r2(w.xh), font: w.font, tweak: w.tweak };
}

/**
 * Symbol + wordmark. Clear space on every side = the cap height of the wordmark.
 * @param opts  layout 'horizontal' | 'stacked' · colour (one colour for everything) · background (#RRGGBB)
 */
export function lockupSvg(spec, { layout = 'horizontal', colour, background } = {}) {
  if (layout !== 'horizontal' && layout !== 'stacked') throw new Error('wordmark: layout must be "horizontal" or "stacked"');
  colour = checkColour(colour, 'colour');
  background = checkColour(background, 'background');
  const w = build(spec, { colour });
  const cap = w.cap;
  const { x1, y1, x2, y2 } = w.bounds;
  const wmW = x2 - x1;
  // When the symbol already sits inside the word, the horizontal lockup is the word alone;
  // the stacked one still carries the full symbol above (it stays the brand's mark).
  const hasSymbol = !!spec?.symbol?.shapes?.length && (layout === 'stacked' || w.tweak?.kind !== 'swap-symbol');
  // The symbol is sized on the cap height and centred on the capitals, so the two read as one line.
  const size = layout === 'horizontal' ? cap * 1.9 : cap * 2.6;
  const gap = layout === 'horizontal' ? cap * 0.7 : cap * 0.8;

  let sym = '';
  let wmX, wmY; // where the wordmark's own origin (pen 0, baseline) lands
  let boxW, boxH;
  if (!hasSymbol) {
    wmX = -x1; wmY = -y1; boxW = wmW; boxH = y2 - y1;
  } else if (layout === 'horizontal') {
    const top = Math.min(-size / 2, y1 + cap / 2); // relative to the middle of the capitals
    const bottom = Math.max(size / 2, y2 + cap / 2);
    wmX = size + gap - x1;
    wmY = -top + cap / 2;
    boxW = size + gap + wmW;
    boxH = bottom - top;
    sym = place(spec, 0, -top - size / 2, size, colour);
  } else {
    boxW = Math.max(size, wmW);
    wmX = (boxW - wmW) / 2 - x1;
    wmY = size + gap + cap;
    boxH = size + gap + cap + Math.max(0, y2);
    sym = place(spec, (boxW - size) / 2, 0, size, colour);
  }
  const W = r2(boxW + cap * 2), H = r2(boxH + cap * 2);
  const bg = background ? `<rect width="${W}" height="${H}" fill="${background}"/>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img"><title>${esc(spec?.name ?? w.text)}</title>${bg}<g transform="translate(${r2(cap)} ${r2(cap)})">${sym}<g transform="translate(${r2(wmX)} ${r2(wmY)})">${w.body}</g></g></svg>`;
}

function place(spec, x, y, size, colour) {
  return symbolToSvg(spec, { size: r2(size), colour }).replace(/^<svg /, `<svg x="${r2(x)}" y="${r2(y)}" `);
}

// ---------- check image ----------

function label(text, x, y, colour) {
  const { font } = loadFont('instrument-sans', 500);
  // glyph by glyph: opentype.js cannot run every font's substitution features on a whole string
  const size = 17;
  let d = '';
  for (const ch of text) {
    const g = font.charToGlyph(ch);
    d += toData(g.getPath(x, y, size).commands);
    x += ((g.advanceWidth || 0) * size) / font.unitsPerEm;
  }
  return `<path d="${d}" fill="${colour}" fill-opacity="0.6"/>`;
}

/**
 * One image to judge the wordmark: plain setting vs tweaked (same scale), then the horizontal and
 * stacked lockups. Returns { svg, width, height } — rasterise with sharp.
 */
export function wordmarkPreviewSvg(spec, { background } = {}) {
  const paper = checkColour(background, 'background') ?? spec?.palette?.find((c) => c.role === 'paper')?.hex ?? '#f4f4f2';
  const ink = inkColour(spec);
  const CW = 820, CH = 380, PAD = 60, LBL = 44;
  const hasTweak = !!spec?.wordmark?.tweak;
  const hasSymbol = !!spec?.symbol?.shapes?.length;
  const plain = wordmarkToSvg(spec, { tweak: false });
  const tweaked = wordmarkToSvg(spec);
  const k = Math.min((CW - PAD * 2) / Math.max(plain.width, tweaked.width), (CH - PAD * 2 - LBL) / (Math.max(plain.height, tweaked.height) + 0.5 * EM));
  const cells = [];
  // wordmarks sit on a shared baseline so the redrawn letter can be compared directly
  const setWm = (w, col, row, text) => {
    const x = col * CW + PAD, base = row * CH + LBL + (CH - LBL) / 2 + (plain.capHeight * k) / 2;
    cells.push(label(text, col * CW + PAD, row * CH + 40, ink));
    cells.push(w.svg.replace(/^<svg [^>]*?viewBox/, `<svg xmlns="http://www.w3.org/2000/svg" x="${r2(x)}" y="${r2(base - w.baseline * k)}" width="${r2(w.width * k)}" height="${r2(w.height * k)}" viewBox`));
  };
  setWm(plain, 0, 0, hasTweak ? 'as the font draws it' : 'wordmark (no tweak yet)');
  if (hasTweak) setWm(tweaked, 1, 0, `redrawn: ${tweaked.tweak.kind} on "${tweaked.tweak.char}"`);
  let rows = 1;
  if (hasSymbol) {
    rows = 2;
    ['horizontal', 'stacked'].forEach((layout, col) => {
      const l = lockupSvg(spec, { layout });
      const [, lw, lh] = /width="([\d.]+)" height="([\d.]+)"/.exec(l);
      const f = Math.min((CW - PAD) / lw, (CH - LBL - 20) / lh, 1.6);
      const w = lw * f, h = lh * f;
      cells.push(label(`lockup, ${layout}`, col * CW + PAD, CH + 40, ink));
      cells.push(l.replace(/^<svg [^>]*?viewBox/, `<svg xmlns="http://www.w3.org/2000/svg" x="${r2(col * CW + (CW - w) / 2)}" y="${r2(CH + LBL + (CH - LBL - h) / 2)}" width="${r2(w)}" height="${r2(h)}" viewBox`));
    });
  }
  const W = CW * 2, H = CH * rows;
  return { svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="${paper}"/>${cells.join('')}</svg>`, width: W, height: H };
}
