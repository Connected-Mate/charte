// The brand world: gradients with grain, patterns made from the symbol,
// and the owner's pictures printed in the brand's colours.
// Everything is computed (sharp + culori), no image model.
import sharp from 'sharp';
import { converter } from 'culori';
import { colourByRole } from '../spec.js';

const toOklab = converter('oklab');
const toRgb = converter('rgb');

// ---------- small helpers ----------

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

function lab(hex) {
  const c = toOklab(hex);
  if (!c) throw new Error(`world: "${hex}" is not a colour`);
  return { l: c.l, a: c.a ?? 0, b: c.b ?? 0 };
}

function labToRgb({ l, a, b }) {
  const c = toRgb({ mode: 'oklab', l, a, b });
  return [clamp01(c.r), clamp01(c.g), clamp01(c.b)];
}

function labToHex(c) {
  return '#' + labToRgb(c).map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('');
}

/** Deterministic random numbers: the same brand always gives the same world. */
function rng(seedText) {
  let h = 1779033703 ^ seedText.length;
  for (let i = 0; i < seedText.length; i++) {
    h = Math.imul(h ^ seedText.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function seedOf(spec, salt) {
  return `${spec?.slug ?? spec?.name ?? 'charte'}:${(spec?.palette ?? []).map((c) => c.hex).join('')}:${salt}`;
}

function size(opts, dw, dh) {
  const w = Math.round(Number(opts?.w ?? dw));
  const h = Math.round(Number(opts?.h ?? dh));
  if (!(w >= 8 && h >= 8 && w <= 8000 && h <= 8000)) throw new Error('world: w and h must be between 8 and 8000');
  return { w, h };
}

function palette(spec) {
  const p = spec?.palette;
  if (!Array.isArray(p) || p.length === 0) throw new Error('world: the spec has no palette');
  return p;
}

/** The colours that carry the brand (not ink, not paper), most used first. */
function brandColours(spec) {
  const p = palette(spec);
  const order = { primary: 0, accent: 1, support: 2 };
  const list = p.filter((c) => c.role in order).sort((x, y) => order[x.role] - order[y.role]).map((c) => c.hex);
  return list.length ? list : [p[0].hex];
}

function inkPaper(spec) {
  const p = palette(spec);
  const byL = [...p].sort((x, y) => lab(x.hex).l - lab(y.hex).l);
  const ink = p.find((c) => c.role === 'ink')?.hex ?? byL[0].hex;
  const paper = p.find((c) => c.role === 'paper')?.hex ?? byL[byL.length - 1].hex;
  return { ink, paper };
}

/** Film grain on a raw RGB buffer: mostly luminance noise, a touch of colour noise. */
function addGrain(buf, channels, amount, rand) {
  if (!(amount > 0)) return buf;
  const sigma = amount * 30; // in 8-bit levels
  for (let i = 0; i < buf.length; i += channels) {
    // sum of 3 uniforms ≈ gaussian
    const n = (rand() + rand() + rand() - 1.5) * 2 * sigma;
    for (let k = 0; k < 3; k++) {
      const v = buf[i + k] + n + (rand() - 0.5) * sigma * 0.35;
      buf[i + k] = v < 0 ? 0 : v > 255 ? 255 : v;
    }
  }
  return buf;
}

// ---------- gradient ----------

/**
 * Mesh-like gradient: one soft blob per stop, blended in OKLCH (lightness and chroma are
 * blended separately so the middle never turns grey), warped a little, then covered with grain.
 * Stops and grain come from spec.world.gradient; without it, the brand colours are used.
 * @returns {Promise<Buffer>} PNG
 */
export async function gradientPng(spec, opts = {}) {
  const { w, h } = size(opts, 1600, 900);
  const g = spec?.world?.gradient;
  let stops = g?.stops?.length >= 2 ? g.stops : null;
  if (!stops) {
    const { ink, paper } = inkPaper(spec);
    const bc = brandColours(spec);
    stops = bc.length >= 2 ? [...bc, paper] : [ink, bc[0], paper];
  }
  const grain = opts.grain ?? g?.grain ?? 0.35;
  const angle = ((g?.angle ?? 135) * Math.PI) / 180;
  const rand = rng(seedOf(spec, 'gradient' + stops.join('')));

  // Blobs laid along the angle, pushed sideways so it never reads as a straight band.
  const dx = Math.sin(angle);
  const dy = -Math.cos(angle);
  const n = stops.length;
  const blobs = stops.map((hex, i) => {
    const c = lab(hex);
    const t = n === 1 ? 0.5 : i / (n - 1);
    const side = (i % 2 ? 1 : -1) * (0.16 + rand() * 0.2);
    return {
      ...c,
      chroma: Math.hypot(c.a, c.b),
      x: 0.5 + dx * (t - 0.5) * 0.95 - dy * side,
      y: 0.5 + dy * (t - 0.5) * 0.95 + dx * side,
      r: 0.3 + rand() * 0.16,
    };
  });
  const ph = [rand() * 6.28, rand() * 6.28, rand() * 6.28, rand() * 6.28];

  // Computed small (it is smooth), enlarged, then grain is added at full size.
  const scale = Math.max(1, Math.round(Math.max(w, h) / 400));
  const sw = Math.ceil(w / scale);
  const sh = Math.ceil(h / scale);
  const aspect = w / h;
  const small = Buffer.alloc(sw * sh * 3);
  for (let y = 0; y < sh; y++) {
    for (let x = 0; x < sw; x++) {
      let u = x / (sw - 1 || 1);
      let v = y / (sh - 1 || 1);
      // domain warp: slow waves bend the blobs into ribbons
      const wu = u + 0.09 * Math.sin(v * 5.1 + ph[0]) + 0.05 * Math.sin(u * 7.3 + v * 3.1 + ph[1]);
      const wv = v + 0.09 * Math.sin(u * 4.3 + ph[2]) + 0.05 * Math.sin(v * 6.7 - u * 2.9 + ph[3]);
      u = wu;
      v = wv;
      let sum = 0, L = 0, A = 0, B = 0, C = 0;
      for (const b of blobs) {
        const ddx = (u - b.x) * (aspect > 1 ? aspect : 1);
        const ddy = (v - b.y) * (aspect < 1 ? 1 / aspect : 1);
        const wgt = Math.exp(-(ddx * ddx + ddy * ddy) / (2 * b.r * b.r)) ** 1.6 + 1e-9;
        sum += wgt; L += wgt * b.l; A += wgt * b.a; B += wgt * b.b; C += wgt * b.chroma;
      }
      L /= sum; A /= sum; B /= sum; C /= sum;
      const m = Math.hypot(A, B);
      if (m > 1e-5) { A *= C / m; B *= C / m; }
      const [r, gg, bb] = labToRgb({ l: L, a: A, b: B });
      const o = (y * sw + x) * 3;
      small[o] = Math.round(r * 255); small[o + 1] = Math.round(gg * 255); small[o + 2] = Math.round(bb * 255);
    }
  }
  const { data } = await sharp(small, { raw: { width: sw, height: sh, channels: 3 } })
    .resize(w, h, { fit: 'fill', kernel: 'cubic' })
    .blur(Math.max(0.3, scale * 0.6))
    .raw()
    .toBuffer({ resolveWithObject: true });
  addGrain(data, 3, grain, rand);
  return sharp(data, { raw: { width: w, height: h, channels: 3 } }).png().toBuffer();
}

// ---------- patterns ----------

let geometryPromise;
/** symbolToSvg lives in geometry.js (another part). If it is missing, a plain drawer stands in. */
async function loadSymbolToSvg() {
  geometryPromise ??= import('./geometry.js').then((m) => m.symbolToSvg).catch(() => null);
  return (await geometryPromise) ?? fallbackSymbolToSvg;
}

function fallbackSymbolToSvg(spec, { size: px = 512, colour } = {}) {
  const symbol = spec?.symbol ?? spec;
  const grid = symbol.grid ?? 24;
  const el = (s, fill) => {
    const t = s.transform ? ` transform="${s.transform}"` : '';
    if (s.type === 'circle') return `<circle cx="${s.cx}" cy="${s.cy}" r="${s.r}" fill="${fill}"${t}/>`;
    if (s.type === 'rect') return `<rect x="${s.x}" y="${s.y}" width="${s.w}" height="${s.h}" rx="${s.rx ?? 0}" fill="${fill}"${t}/>`;
    if (s.type === 'polygon') return `<polygon points="${s.points.map((p) => p.join(',')).join(' ')}" fill="${fill}"${t}/>`;
    if (s.type === 'path') return `<path d="${s.d}" fill="${fill}"${t}/>`;
    if (s.type === 'arc') {
      const pt = (deg) => [s.cx + s.r * Math.cos((deg * Math.PI) / 180), s.cy + s.r * Math.sin((deg * Math.PI) / 180)];
      const [x1, y1] = pt(s.start);
      const [x2, y2] = pt(s.end);
      const large = Math.abs(s.end - s.start) > 180 ? 1 : 0;
      return `<path d="M${x1} ${y1}A${s.r} ${s.r} 0 ${large} 1 ${x2} ${y2}" fill="none" stroke="${fill}" stroke-width="${s.width}"${t}/>`;
    }
    return '';
  };
  let body = '';
  const defs = [];
  const uid = 'f' + (colour ?? 'x').replace('#', '');
  for (const s of symbol.shapes) {
    if (s.op === 'subtract') {
      const id = `${uid}-m${defs.length}`;
      defs.push(`<mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="${grid}" height="${grid}"><rect width="${grid}" height="${grid}" fill="#fff"/>${el(s, '#000')}</mask>`);
      body = `<g mask="url(#${id})">${body}</g>`;
    } else body += el(s, colour ?? colourByRole(spec, s.fill ?? 'primary'));
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 ${grid} ${grid}">${defs.length ? `<defs>${defs.join('')}</defs>` : ''}${body}</svg>`;
}

export const PATTERN_KINDS = ['repeat', 'scatter', 'stripe', 'crop'];

/** Light enough to carry dark marks? Used to pick readable pairs. */
const lightness = (hex) => lab(hex).l;

/** Of the candidates, the one that stands out most on the ground. */
function mostContrast(ground, candidates) {
  const g = lab(ground);
  let best = candidates[0];
  let bestD = -1;
  for (const c of candidates) {
    const k = lab(c);
    const d = Math.abs(k.l - g.l) * 2 + Math.hypot(k.a - g.a, k.b - g.b);
    if (d > bestD) { bestD = d; best = c; }
  }
  return best;
}

/**
 * Pattern built from the symbol, as an SVG string.
 * kind (opts.kind, else spec.world.pattern.kind, else "repeat"):
 *   repeat  — the symbol on a half-drop grid
 *   scatter — symbols thrown across the ground, turned and sized at random (same throw every time)
 *   stripe  — bands of brand colour, each carrying a row of symbols
 *   crop    — one giant symbol, cropped by the frame
 * @returns {Promise<string>} SVG
 */
export async function patternSvg(spec, opts = {}) {
  const { w, h } = size(opts, 1200, 900);
  const kind = opts.kind ?? spec?.world?.pattern?.kind ?? 'repeat';
  if (!PATTERN_KINDS.includes(kind)) throw new Error(`world: unknown pattern "${kind}" (use ${PATTERN_KINDS.join(', ')})`);
  const scale = Number(opts.scale ?? spec?.world?.pattern?.scale ?? 1) || 1;
  if (!spec?.symbol?.shapes?.length) throw new Error('world: the spec has no symbol to build a pattern from');

  const symbolToSvg = await loadSymbolToSvg();
  const { ink, paper } = inkPaper(spec);
  const bc = brandColours(spec);
  const primary = bc[0];
  const rand = rng(seedOf(spec, 'pattern' + kind));
  const unit = Math.min(w, h);

  // One <symbol> per colour, reused everywhere.
  const defs = new Map();
  const use = (colour, x, y, s, rot = 0, opacity = 1) => {
    if (!defs.has(colour)) {
      const svg = symbolToSvg(spec, { size: 512, colour });
      const viewBox = /viewBox="([^"]+)"/.exec(svg)?.[1] ?? `0 0 ${spec.symbol.grid ?? 24} ${spec.symbol.grid ?? 24}`;
      const inner = svg.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '').replace(/<title>[\s\S]*?<\/title>/, '');
      defs.set(colour, { id: `sym${defs.size}`, viewBox, inner });
    }
    const d = defs.get(colour);
    const r = rot ? ` transform="rotate(${rot.toFixed(1)} ${(x + s / 2).toFixed(1)} ${(y + s / 2).toFixed(1)})"` : '';
    const o = opacity < 1 ? ` opacity="${opacity}"` : '';
    return `<use href="#${d.id}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${s.toFixed(1)}" height="${s.toFixed(1)}"${r}${o}/>`;
  };

  let ground = paper;
  let body = '';

  if (kind === 'repeat') {
    ground = paper;
    const mark = mostContrast(ground, [primary, ink]);
    const s = unit * 0.11 * scale;
    const step = s * 1.9;
    for (let row = -1, y = -step / 2; y < h + step; y += step, row++) {
      const off = row % 2 ? step / 2 : 0;
      for (let x = -step + off; x < w + step; x += step) body += use(mark, x, y, s);
    }
  } else if (kind === 'scatter') {
    ground = primary;
    const marks = [paper, ink, ...bc.slice(1)].filter((c) => {
      const k = lab(c), g = lab(ground);
      return Math.abs(k.l - g.l) * 2 + Math.hypot(k.a - g.a, k.b - g.b) > 0.25;
    });
    if (!marks.length) marks.push(mostContrast(ground, [paper, ink]));
    // jittered grid: scattered, but no pile-ups and no holes
    const cell = unit * 0.2 * scale;
    for (let y = -cell; y < h + cell; y += cell) {
      for (let x = -cell; x < w + cell; x += cell) {
        const s = cell * (0.3 + rand() * 0.32); // even turned 45°, it stays inside its cell
        const px = x + s * 0.2 + rand() * (cell - s * 1.4);
        const py = y + s * 0.2 + rand() * (cell - s * 1.4);
        const colour = rand() < 0.62 ? marks[0] : marks[Math.floor(rand() * marks.length)];
        body += use(colour, px, py, s, Math.floor(rand() * 8) * 45);
      }
    }
  } else if (kind === 'stripe') {
    const grounds = [primary, paper, ...bc.slice(1), ink].filter((c, i, a) => a.indexOf(c) === i);
    const bands = Math.max(3, Math.round(5 / scale));
    const bh = h / bands;
    ground = grounds[0];
    for (let i = 0; i < bands; i++) {
      const g = grounds[i % grounds.length];
      const mark = mostContrast(g, [paper, ink, primary].filter((c) => c !== g));
      body += `<rect x="0" y="${(i * bh).toFixed(1)}" width="${w}" height="${(bh + 0.5).toFixed(1)}" fill="${g}"/>`;
      const s = bh * 0.56;
      const step = s * 1.7;
      const off = (i % 2 ? -step / 2 : 0) - step / 4;
      for (let x = off; x < w + step; x += step) body += use(mark, x, i * bh + (bh - s) / 2, s);
    }
  } else {
    // crop: the symbol so large the frame cuts it
    ground = primary;
    const mark = mostContrast(ground, [...bc.slice(1), paper, ink]);
    const s = Math.max(w, h) * 1.25 * scale;
    body += use(mark, w * 0.5 - s * 0.36, h * 0.5 - s * 0.42, s);
  }

  const defsSvg = [...defs.values()].map((d) => `<symbol id="${d.id}" viewBox="${d.viewBox}">${d.inner}</symbol>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><defs>${defsSvg}<clipPath id="frame"><rect width="${w}" height="${h}"/></clipPath></defs><rect width="${w}" height="${h}" fill="${ground}"/><g clip-path="url(#frame)">${body}</g></svg>`;
}

/** Pattern as PNG at exactly w×h. */
export async function patternPng(spec, opts = {}) {
  const { w, h } = size(opts, 1200, 900);
  const svg = await patternSvg(spec, { ...opts, w, h });
  return sharp(Buffer.from(svg)).resize(w, h, { fit: 'fill' }).flatten({ background: '#ffffff' }).png().toBuffer();
}

// ---------- pictures printed in the brand's colours ----------

/** 256-step ramp through the given colours (OKLab), as [r,g,b] bytes per tone level. */
function ramp(stops, positions) {
  const labs = stops.map(lab);
  const pos = positions ?? labs.map((_, i) => i / (labs.length - 1));
  const lut = new Uint8Array(256 * 3);
  for (let i = 0; i < 256; i++) {
    const t = i / 255;
    let k = 0;
    while (k < pos.length - 2 && t > pos[k + 1]) k++;
    const f = clamp01((t - pos[k]) / (pos[k + 1] - pos[k] || 1));
    const a = labs[k], b = labs[k + 1];
    const [r, g, bl] = labToRgb({ l: a.l + (b.l - a.l) * f, a: a.a + (b.a - a.a) * f, b: a.b + (b.b - a.b) * f });
    lut[i * 3] = Math.round(r * 255); lut[i * 3 + 1] = Math.round(g * 255); lut[i * 3 + 2] = Math.round(bl * 255);
  }
  return lut;
}

const smooth = (a, b, v) => { const t = clamp01((v - a) / (b - a || 1e-9)); return t * t * (3 - 2 * t); };
const rgb01 = (hex) => labToRgb(lab(hex));

export const TREATMENTS = ['duotone', 'tritone', 'riso', 'screenprint', 'blocks', 'none'];
export const CROPS = ['subject', 'attention', 'entropy', 'centre'];

/**
 * Which colour prints where, decided by measured lightness (OKLab L), never by role name:
 * the darkest colour of the palette carries the shadows, the lightest the highlights,
 * and a brand colour (primary first, then accent, support) sits where its own lightness puts it.
 */
function pickInks(spec, subject = null) {
  const p = palette(spec).map((c) => {
    const k = lab(c.hex);
    return { hex: c.hex, role: c.role, l: k.l, chroma: Math.hypot(k.a, k.b) };
  });
  const byL = [...p].sort((x, y) => x.l - y.l);
  let dark = byL[0], light = byL[byL.length - 1];
  // a palette with no real dark or no real light: the missing end is made from what is there
  if (light.l - dark.l < 0.45) {
    if (dark.l > 0.35) dark = { ...dark, hex: labToHex({ ...lab(dark.hex), l: dark.l * 0.45 }), l: dark.l * 0.45, made: true };
    if (light.l - dark.l < 0.45) {
      const k = lab(light.hex);
      light = { ...light, hex: labToHex({ l: 0.95, a: k.a * 0.25, b: k.b * 0.25 }), l: 0.95, made: true };
    }
  }
  const order = { primary: 0, accent: 1, support: 2 };
  let brand = p.filter((c) => c.role in order).sort((x, y) => order[x.role] - order[y.role]);
  if (!brand.length) brand = [[...p].sort((x, y) => y.chroma - x.chroma)[0]];
  // keep the subject's own warmth: a golden loaf prints in the warm colour of the palette, not in a cold one.
  // Only when the picture has a clear colour of its own and the palette has a colour near it (within 70°).
  if (subject && brand.length > 1) {
    const near = (c) => { const k = lab(c.hex); const d = Math.abs((Math.atan2(k.b, k.a) * 180) / Math.PI - subject.hue) % 360; return Math.min(d, 360 - d); };
    const best = [...brand].filter((c) => c.chroma >= 0.06).sort((x, y) => near(x) - near(y))[0];
    if (best && near(best) <= 70) brand = [best, ...brand.filter((c) => c !== best)];
  }
  return { dark, light, brand, all: byL, subject };
}

/** Ramp stops (dark → light) and where each sits, so lightness always rises with the picture's tone. */
function toneStops(list, light) {
  const lo = list[0].l, hi = list[list.length - 1].l;
  const pos = list.map((c, i) => (i === 0 ? 0 : i === list.length - 1 ? 1 : Math.min(0.72, Math.max(0.28, (c.l - lo) / (hi - lo || 1)))));
  return { stops: list.map((c) => c.hex), pos, light };
}

function duotoneInks(spec, subject) {
  const { dark, light, brand } = pickInks(spec, subject);
  const b = brand[0];
  // the brand colour as the one ink, on the lightest colour as paper
  if (b.hex !== light.hex && light.l - b.l >= 0.38) return { ...toneStops([b, light]), inks: [b.hex, light.hex] };
  // a very light brand colour (yellow…): it becomes the highlights, the darkest colour prints the shadows
  if (b.hex !== dark.hex && b.l >= 0.78 && b.l - dark.l >= 0.4) return { ...toneStops([dark, b]), inks: [dark.hex, b.hex] };
  // too close to the paper to carry the shadows alone: the classic duotone, dark ink + brand ink on the paper
  const mid = b.hex !== dark.hex && b.hex !== light.hex ? b : null;
  if (mid) return { ...toneStops([dark, mid, light]), inks: [dark.hex, mid.hex, light.hex], fallback: 'the brand colour is too light to print the shadows alone: the darkest colour of the palette is printed under it' };
  return { ...toneStops([dark, light]), inks: [dark.hex, light.hex] };
}

/** Darkest → up to two brand colours, in order of lightness → lightest. */
function tritoneInks(spec, subject) {
  const { dark, light, brand, all } = pickInks(spec, subject);
  const mids = [];
  const fits = (c) => [dark, light, ...mids].every((k) => k.hex !== c.hex && Math.abs(k.l - c.l) >= (mids.length ? 0.09 : 0.12));
  // a second brand colour joins only when its hue is a neighbour: opposite hues mix to mud in the mid-tones
  const hue = (c) => { const k = lab(c.hex); return (Math.atan2(k.b, k.a) * 180) / Math.PI; };
  const near = (c) => mids.every((m) => { const d = Math.abs(hue(c) - hue(m)) % 360; return Math.min(d, 360 - d) <= 110; });
  for (const c of brand) if (mids.length < (subject?.led ? 1 : 2) && fits(c) && near(c)) mids.push(c);
  if (!mids.length) {
    const c = [...all].sort((x, y) => y.chroma - x.chroma).find(fits);
    if (c) mids.push(c);
  }
  if (!mids.length) {
    // nothing sits in the middle: a mid-tone of the brand colour is mixed
    const k = lab(brand[0].hex);
    const l = (dark.l + light.l) / 2;
    mids.push({ hex: labToHex({ l, a: k.a, b: k.b }), l });
  }
  mids.sort((x, y) => x.l - y.l);
  // the subject leads: its colour holds the mid-tones, the brand colour only the deep shadows under it
  if (subject?.led && mids.length === 1) {
    const warm = mids[0];
    const deep = brand.find((c) => c.hex !== warm.hex && c.hex !== dark.hex && c.hex !== light.hex && warm.l - c.l >= 0.15 && c.l - dark.l >= 0.12);
    if (deep) {
      const list = [dark, deep, warm, light];
      return { stops: list.map((c) => c.hex), pos: [0, 0.2, 0.52, 1], light, inks: list.map((c) => c.hex) };
    }
  }
  return { ...toneStops([dark, ...mids, light]), inks: [dark, ...mids, light].map((c) => c.hex) };
}

/** 3–4 flat colours, darkest to lightest, at least 0.1 apart in lightness; the brand colours come first. */
function flatInks(spec) {
  const { dark, light, brand, all } = pickInks(spec);
  const chosen = [dark, light];
  const far = (c) => chosen.every((k) => Math.abs(k.l - c.l) >= 0.1);
  for (const c of [...brand, ...all]) if (chosen.length < 4 && far(c)) chosen.push(c);
  if (chosen.length < 3) { const hex = tritoneInks(spec).inks[1]; chosen.push({ hex, l: lightness(hex) }); }
  return chosen.sort((x, y) => x.l - y.l).map((c) => c.hex);
}

/** Paper + two inks for a riso print: a colour ink for the mid-tones, a dark key ink for the shadows. */
function risoInks(spec, subject) {
  const { dark, light, brand, all } = pickInks(spec, subject);
  const colour = brand.find((b) => b.hex !== light.hex && light.l - b.l >= (subject?.led ? 0.15 : 0.2)) ?? all.find((c) => c.hex !== light.hex && c.hex !== dark.hex) ?? dark;
  let key = colour.l - dark.l >= 0.18 ? dark : null;
  // the brand colour is itself the darkest: a second brand colour prints under it, lighter and wider
  let under = null;
  if (!key) under = brand.find((b) => b.hex !== colour.hex && b.hex !== light.hex && b.l - colour.l >= 0.15 && light.l - b.l >= 0.12) ?? null;
  return { paper: light.hex, colour: colour.hex, key: key?.hex ?? null, under: under?.hex ?? null };
}

/**
 * The part of the picture to keep for a given shape (ratio = w/h): the window holding the most detail and skin,
 * weighted towards its own middle; when cropping top/bottom, the upper part is preferred (heads sit high).
 */
async function subjectBox(imgPath, sw, sh, ratio) {
  const full = { left: 0, top: 0, width: sw, height: sh };
  let bw = Math.min(sw, Math.round(sh * ratio)), bh = Math.min(sh, Math.round(sw / ratio));
  bw = Math.max(1, bw); bh = Math.max(1, bh);
  if (bw >= sw && bh >= sh) return full;
  const k = 96 / Math.max(sw, sh);
  const mw = Math.max(2, Math.round(sw * k)), mh = Math.max(2, Math.round(sh * k));
  const { data } = await sharp(imgPath, { failOn: 'none' }).rotate().flatten({ background: '#ffffff' }).resize(mw, mh, { fit: 'fill' }).removeAlpha().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true });
  const lum = (i) => 0.2126 * data[i * 3] + 0.7152 * data[i * 3 + 1] + 0.0722 * data[i * 3 + 2];
  const sal = new Float32Array(mw * mh);
  for (let y = 1; y < mh; y++) for (let x = 1; x < mw; x++) {
    const i = y * mw + x;
    const r = data[i * 3], g = data[i * 3 + 1], b = data[i * 3 + 2];
    const skin = r > 80 && r > g && g > b && r - g > 12 && r - g < 90 && r - b > 25 && r - b < 150 ? 40 : 0;
    sal[i] = Math.abs(lum(i) - lum(i - 1)) + Math.abs(lum(i) - lum(i - mw)) + skin + (Math.max(r, g, b) - Math.min(r, g, b)) * 0.15;
  }
  const ww = Math.max(1, Math.round(bw * k)), wh = Math.max(1, Math.round(bh * k));
  const vertical = wh < mh; // sliding up/down
  const span = vertical ? mh - wh : mw - ww;
  let best = -1, at = 0;
  for (let o = 0; o <= span; o++) {
    let s = 0;
    const x0 = vertical ? 0 : o, y0 = vertical ? o : 0;
    for (let y = 0; y < wh; y++) for (let x = 0; x < ww; x++) {
      const dx = (x + 0.5) / ww - 0.5, dy = (y + 0.5) / wh - 0.45;
      s += sal[(y0 + y) * mw + x0 + x] * Math.exp(-(dx * dx + dy * dy) / 0.18);
    }
    if (vertical) { const c = (o + wh / 2) / mh - 0.4; s *= Math.exp(-(c * c) / 0.12); } // head-room
    if (s > best) { best = s; at = o; }
  }
  const off = span ? at / span : 0;
  return vertical ? { left: 0, top: Math.round((sh - bh) * off), width: sw, height: bh } : { left: Math.round((sw - bw) * off), top: 0, width: bw, height: sh };
}

/**
 * Crop on the subject and read the tones the way a printer prepares a picture:
 * black and white points set per picture, mid-tones brought to the middle, local contrast, gentle S-curve.
 * Never enlarges: a source smaller than the size asked gives a smaller picture of the same shape.
 */
async function prepare(imgPath, w, h, crop) {
  if (typeof imgPath !== 'string' || !imgPath) throw new Error('world: give the path of a picture');
  let colour, sw, sh, tw = w, th = h;
  try {
    const meta = await sharp(imgPath, { failOn: 'none' }).metadata();
    const turned = (meta.orientation ?? 1) >= 5;
    sw = turned ? meta.height : meta.width;
    sh = turned ? meta.width : meta.height;
    const up = Math.max(w / sw, h / sh);
    if (up > 1) { tw = Math.max(1, Math.floor(w / up)); th = Math.max(1, Math.floor(h / up)); }
    let img = sharp(imgPath, { failOn: 'none' }).rotate().flatten({ background: '#ffffff' });
    if (crop === 'subject') {
      const box = await subjectBox(imgPath, sw, sh, tw / th);
      img = img.extract(box).resize(tw, th, { fit: 'fill' });
    } else {
      const position = crop === 'centre' ? 'centre' : crop === 'entropy' ? sharp.strategy.entropy : sharp.strategy.attention;
      img = img.resize(tw, th, { fit: 'cover', position });
    }
    img = img.removeAlpha().toColourspace('srgb');
    if (Math.max(sw / tw, sh / th) > 1.5) img = img.sharpen({ sigma: 0.5 }); // reduced from a large source: keep it crisp
    const raw = await img.raw().toBuffer({ resolveWithObject: true });
    colour = raw.data;
    if (raw.info.channels !== 3 || colour.length !== tw * th * 3) throw new Error('unexpected pixel format');
  } catch (err) {
    throw new Error(`world: cannot read the picture ${imgPath} (${err.message})`);
  }
  const capped = tw !== w || th !== h;
  const info = {
    width: tw, height: th, asked: { w, h }, source: { w: sw, h: sh }, capped,
    note: capped ? `The picture is ${sw}×${sh}, smaller than the ${w}×${h} asked: printed at ${tw}×${th} so it stays sharp. Give a larger picture to fill the size.` : undefined,
  };

  const n = tw * th;
  const g = new Float32Array(n);
  const hist = new Uint32Array(256);
  for (let i = 0, p = 0; i < n; i++, p += 3) {
    const v = 0.2126 * colour[p] + 0.7152 * colour[p + 1] + 0.0722 * colour[p + 2];
    g[i] = v;
    hist[Math.min(255, Math.round(v))]++;
  }
  // black and white points: 0.5% of the pixels may clip at each end
  const pct = (f) => { let acc = 0; for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc >= n * f) return v; } return 255; };
  let lo = pct(0.005), hi = pct(0.995);
  if (hi - lo < 40) { const m = (hi + lo) / 2; lo = Math.max(0, m - 20); hi = Math.min(255, m + 20); } // a flat picture is not stretched into noise
  // mid-tones: the median is brought near the middle, so a dark room or a bright sky still reads
  const med = clamp01((pct(0.5) - lo) / (hi - lo));
  const gamma = med > 0.02 && med < 0.98 ? Math.min(1.45, Math.max(0.6, Math.log(0.47) / Math.log(med))) : 1;
  const flat = Buffer.alloc(n);
  for (let i = 0; i < n; i++) {
    const t = Math.pow(clamp01((g[i] - lo) / (hi - lo)), gamma);
    g[i] = t;
    flat[i] = Math.round(t * 255);
  }
  // local contrast: what stands out from its surroundings is pushed further (wide-radius unsharp + a little CLAHE)
  const one = { raw: { width: tw, height: th, channels: 1 } };
  const radius = Math.max(2, Math.min(tw, th) / 14);
  const wide = await sharp(flat, one).blur(radius).toColourspace('b-w').raw().toBuffer();
  let eq = null;
  const tile = Math.max(4, Math.round(Math.min(tw, th) / 4));
  if (tw >= 32 && th >= 32) eq = await sharp(flat, one).clahe({ width: tile, height: tile, maxSlope: 2 }).toColourspace('b-w').raw().toBuffer();
  const tone = Buffer.alloc(n);
  for (let i = 0; i < n; i++) {
    let t = g[i] + 0.22 * (g[i] - wide[i] / 255);
    if (eq) t = t * 0.85 + (eq[i] / 255) * 0.15;
    t = clamp01(t);
    t = t * t * (3 - 2 * t) * 0.45 + t * 0.55; // gentle S-curve
    tone[i] = Math.round(t * 255);
  }
  return { w: tw, h: th, colour, tone, info };
}

/** Thresholds that split a 256-bin histogram into n classes as different from each other as possible (multi-Otsu). */
function otsu(hist, n) {
  // 64 bins are enough and keep the search instant
  const B = 64, h = new Float64Array(B);
  let total = 0;
  for (let v = 0; v < 256; v++) { h[v >> 2] += hist[v]; total += hist[v]; }
  const P = new Float64Array(B + 1), M = new Float64Array(B + 1);
  for (let i = 0; i < B; i++) { P[i + 1] = P[i] + h[i] / total; M[i + 1] = M[i] + (i * h[i]) / total; }
  const score = (a, b) => { const w = P[b] - P[a]; if (w < 1e-6) return 0; const m = M[b] - M[a]; return (m * m) / w; };
  let best = -1, cut = [];
  const walk = (start, left, acc, cuts) => {
    if (left === 0) { const v = acc + score(start, B); if (v > best) { best = v; cut = cuts.slice(); } return; }
    for (let t = start + 1; t <= B - left; t++) { cuts.push(t); walk(t, left - 1, acc + score(start, t), cuts); cuts.pop(); }
  };
  walk(0, n - 1, 0, []);
  return cut.map((t) => (t * 4) / 255);
}

/**
 * Flat colours with clean drawn shapes — a screenprint.
 * Levels come from the picture's own histogram, objects are first separated from what surrounds them,
 * specks are removed, and a thin key line in the darkest colour keeps the subject's edges.
 */
async function screenprint(spec, pic, out) {
  const { w, h } = pic;
  const inks = flatInks(spec);
  const n = inks.length;
  // The shapes are always worked out on a copy whose short side is 720px, whatever the size asked:
  // a small preview and a large print show the same drawing. Larger prints are cut at full size (crisp edges),
  // smaller ones are drawn at 720 and reduced.
  const k = 720 / Math.min(w, h);
  const mw = Math.max(8, Math.round(w * k)), mh = Math.max(8, Math.round(h * k));
  const one = { raw: { width: mw, height: mh, channels: 1 } };
  const small = await sharp(pic.tone, { raw: { width: w, height: h, channels: 1 } }).resize(mw, mh, { fit: 'fill', kernel: 'cubic' }).toColourspace('b-w').raw().toBuffer();
  // objects against their surroundings, so a loaf on a pale wall is not one blob
  const around = await sharp(small, one).blur(36).toColourspace('b-w').raw().toBuffer();
  const local = Buffer.alloc(mw * mh);
  for (let i = 0; i < local.length; i++) {
    const t = small[i] / 255;
    const d = t - around[i] / 255; // limited, so a hard edge (trees on sky) gets no halo
    local[i] = Math.round(clamp01(t + 1.1 * Math.max(-0.2, Math.min(0.2, d))) * 255);
  }
  // median keeps edges and removes specks and texture
  const once = await sharp(local, one).median(7).toColourspace('b-w').raw().toBuffer();
  const flat = await sharp(once, one).median(7).toColourspace('b-w').raw().toBuffer();
  const hist = new Uint32Array(256);
  for (let i = 0; i < flat.length; i++) hist[flat[i]]++;
  const thr = otsu(hist, n);
  // cut at the larger of the two sizes
  const big = k < 1;
  const cw = big ? w : mw, chh = big ? h : mh;
  const up = (buf, sigma) => {
    const img = sharp(buf, one).blur(sigma);
    return (big ? img.resize(w, h, { fit: 'fill', kernel: 'cubic' }) : img).toColourspace('b-w').raw().toBuffer();
  };
  const soft = await up(flat, 1.2);
  // key line: the dark side of every real edge (difference of two blurs of the simplified picture)
  const [fine, coarse] = await Promise.all([up(flat, 2.2), up(flat, 5.3)]);

  const cols = inks.map(rgb01);
  const lut = new Uint8Array(256 * 3);
  const e = 0.012; // edge softness: anti-aliased, still crisp
  for (let v = 0; v < 256; v++) {
    const t = v / 255;
    let c = cols[0];
    for (let q = 0; q < thr.length; q++) {
      const f = smooth(thr[q] - e, thr[q] + e, t);
      c = [c[0] + (cols[q + 1][0] - c[0]) * f, c[1] + (cols[q + 1][1] - c[1]) * f, c[2] + (cols[q + 1][2] - c[2]) * f];
    }
    lut[v * 3] = Math.round(c[0] * 255); lut[v * 3 + 1] = Math.round(c[1] * 255); lut[v * 3 + 2] = Math.round(c[2] * 255);
  }
  const K = cols[0].map((v) => v * 255);
  const cut = big ? out : Buffer.alloc(cw * chh * 3);
  for (let i = 0, p = 0; i < soft.length; i++, p += 3) {
    const g = soft[i] * 3;
    const line = smooth(11, 16, coarse[i] - fine[i]); // clearly darker than what is around it
    cut[p] = lut[g] + (K[0] - lut[g]) * line;
    cut[p + 1] = lut[g + 1] + (K[1] - lut[g + 1]) * line;
    cut[p + 2] = lut[g + 2] + (K[2] - lut[g + 2]) * line;
  }
  if (!big) (await sharp(cut, { raw: { width: cw, height: chh, channels: 3 } }).resize(w, h, { fit: 'fill' }).raw().toBuffer()).copy(out);
  return { inks };
}

/** Two inks through a fine halftone on the paper colour, a little out of register — a riso print. */
function riso(spec, pic, out, rand, subject) {
  const { w, h, tone } = pic;
  const { paper, colour, key, under } = risoInks(spec, subject);
  const P = rgb01(paper), C = rgb01(colour), K = key ? rgb01(key) : null, U = under ? rgb01(under) : null;
  const cell = Math.max(3.2, Math.min(w, h) / 150); // halftone period in px
  const shift = Math.max(1, Math.round(Math.max(w, h) / 600)); // misregistration, ~2px on a 1200px print
  const screen = (deg) => {
    const a = (deg * Math.PI) / 180, ca = Math.cos(a) * ((2 * Math.PI) / cell), sa = Math.sin(a) * ((2 * Math.PI) / cell);
    return (x, y) => 0.5 + 0.25 * (Math.cos(x * ca + y * sa) + Math.cos(y * ca - x * sa));
  };
  const s1 = screen(15), s2 = screen(75), s3 = screen(45);
  const sharpness = cell * 0.9;
  // coverage is posterised into flat tints, then screened; full and empty areas stay solid
  const steps = (c) => { const q = c * 4, f = Math.floor(q); return (f + smooth(0.35, 0.65, q - f)) / 4; };
  const dot = (c, th) => (c <= 0.02 ? 0 : c >= 0.98 ? 1 : clamp01((c - th) * sharpness + 0.5));
  const at = (x, y) => tone[Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))] / 255;
  for (let y = 0, p = 0; y < h; y++) {
    for (let x = 0; x < w; x++, p += 3) {
      const t = tone[y * w + x] / 255;
      const tc = at(x - shift, y - Math.ceil(shift / 2)); // the colour ink is laid slightly off
      const mottle = 0.93 + 0.07 * rand(); // ink never lies perfectly even
      // colour ink: everything but the highlights. key ink: only the shadows.
      const aC = dot(steps(1 - smooth(K ? 0.3 : 0.08, 0.86, tc)), s1(x, y)) * mottle;
      const aK = K ? dot(steps(1 - smooth(0.04, 0.34, t)), s2(x, y)) * mottle : 0;
      const aU = U ? dot(steps(1 - smooth(0.45, 0.95, t)), s3(x + shift, y)) * mottle : 0;
      const speck = 1 - 0.035 * rand(); // paper tooth
      for (let k = 0; k < 3; k++) {
        let v = P[k] * speck;
        if (U) v *= 1 - aU * (1 - U[k]);
        v *= 1 - aC * (1 - C[k]);
        if (K) v *= 1 - aK * (1 - K[k]);
        out[p + k] = Math.round(clamp01(v) * 255);
      }
    }
  }
  return { inks: [paper, colour, key ?? under].filter(Boolean) };
}

/**
 * Saliency map, on a grid of square cells of side u: what stands out from its surroundings at two scales
 * (a head against a wall, a loaf on a shelf), fine detail, skin tones, all weighted towards the middle.
 * Each cell gets 0 (nothing there) … 1 (the subject).
 */
async function interest(pic, u) {
  const { w, h, colour } = pic;
  const gx = Math.max(1, Math.floor(w / u)), gy = Math.max(1, Math.floor(h / u));
  const ox = Math.round((w - gx * u) / 2), oy = Math.round((h - gy * u) / 2);
  // worked out small: saliency is about areas, not pixels
  const k = Math.min(1, 160 / Math.max(w, h));
  const mw = Math.max(8, Math.round(w * k)), mh = Math.max(8, Math.round(h * k));
  const small = await sharp(colour, { raw: { width: w, height: h, channels: 3 } }).resize(mw, mh, { fit: 'fill' }).raw().toBuffer();
  const grey = Buffer.alloc(mw * mh);
  for (let i = 0, p = 0; i < grey.length; i++, p += 3) grey[i] = Math.round(0.2126 * small[p] + 0.7152 * small[p + 1] + 0.0722 * small[p + 2]);
  const one = { raw: { width: mw, height: mh, channels: 1 } };
  const blur = (sigma) => sharp(grey, one).blur(Math.max(0.3, sigma)).toColourspace('b-w').raw().toBuffer();
  const unit = Math.min(mw, mh);
  const [b1, b2, b3, b4] = await Promise.all([blur(unit / 60), blur(unit / 12), blur(unit / 24), blur(unit / 5)]);
  const sal = new Float32Array(mw * mh);
  for (let i = 0, p = 0; i < sal.length; i++, p += 3) {
    const r = small[p], g = small[p + 1], b = small[p + 2];
    const skin = r > 80 && r > g && g > b && r - g > 12 && r - g < 90 && r - b > 25 && r - b < 150 ? 30 : 0;
    sal[i] = Math.abs(b1[i] - b2[i]) + 0.7 * Math.abs(b3[i] - b4[i]) + 4 * Math.abs(grey[i] - b1[i]) + 2.5 * Math.abs(b1[i] - b3[i]) + skin;
  }
  const raw = new Float32Array(gx * gy);
  const sorted = [];
  for (let cy = 0; cy < gy; cy++) for (let cx = 0; cx < gx; cx++) {
    let sum = 0, count = 0;
    const x0 = Math.floor(((ox + cx * u) / w) * mw), x1 = Math.max(x0 + 1, Math.floor(((ox + (cx + 1) * u) / w) * mw));
    const y0 = Math.floor(((oy + cy * u) / h) * mh), y1 = Math.max(y0 + 1, Math.floor(((oy + (cy + 1) * u) / h) * mh));
    for (let y = y0; y < Math.min(mh, y1); y++) for (let x = x0; x < Math.min(mw, x1); x++) { sum += sal[y * mw + x]; count++; }
    const mx = (cx + 0.5) / gx - 0.5, my = (cy + 0.5) / gy - 0.45;
    const v = (sum / (count || 1)) * (1 - 0.9 * (mx * mx + my * my));
    raw[cy * gx + cx] = v;
    sorted.push(v);
  }
  sorted.sort((a, b) => a - b);
  const lo = sorted[Math.floor(sorted.length * 0.1)], hi = sorted[Math.floor(sorted.length * 0.85)] || 1;
  const map = new Float32Array(gx * gy);
  let best = -1, bx = 0, by = 0;
  for (let cy = 0; cy < gy; cy++) for (let cx = 0; cx < gx; cx++) {
    const v = clamp01((raw[cy * gx + cx] - lo) / (hi - lo || 1));
    map[cy * gx + cx] = v;
    // the peak is the middle of the most salient 3×3 area, not one stray cell
    let s = 0, c = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const x = cx + dx, y = cy + dy;
      if (x >= 0 && y >= 0 && x < gx && y < gy) { s += raw[y * gx + x]; c++; }
    }
    if (s / c > best) { best = s / c; bx = cx; by = cy; }
  }
  return { gx, gy, ox, oy, map, peak: { cx: bx, cy: by } };
}

/**
 * The picture goes quiet and 2–3 translucent flat brand rectangles sit on a grid beside its subject,
 * touching each other; they never cover the centre of interest. Light colours multiply, dark ones screen.
 */
async function blocks(spec, pic, out, rand) {
  const { w, h, tone, colour } = pic;
  const { dark, light, brand } = pickInks(spec);
  // quiet base: the real picture, toned, most of its colour taken out, warmed by the palette's own dark and light
  // the base is near-neutral (a quarter of the palette's tint) so a strong ink never casts over the photo's own colours
  const calm = (c, l) => { const k = lab(c.hex); return labToHex({ l, a: k.a * 0.25, b: k.b * 0.25 }); };
  const base = ramp([calm(dark, Math.min(dark.l, 0.2)), calm(light, Math.max(light.l, 0.93))]);
  const keep = 0.32;
  for (let i = 0, p = 0; i < tone.length; i++, p += 3) {
    const g = tone[i] * 3;
    const lum = 0.2126 * colour[p] + 0.7152 * colour[p + 1] + 0.0722 * colour[p + 2] || 1;
    const gain = Math.min(3, tone[i] / lum); // the picture's own colours, at the corrected tone
    for (let k = 0; k < 3; k++) out[p + k] = Math.min(255, base[g + k] * (1 - keep) + Math.min(255, colour[p + k] * gain) * keep);
  }
  addGrain(out, 3, 0.06, rand);

  const u = Math.max(4, Math.round(Math.min(w, h) / 8));
  const { gx, gy, ox, oy, map, peak } = await interest(pic, u);
  let cols = brand.map((b) => b.hex);
  if (cols.length === 1) cols.push(labToHex({ ...lab(cols[0]), l: lightness(cols[0]) > 0.6 ? lightness(cols[0]) - 0.25 : Math.min(0.9, lightness(cols[0]) + 0.28) }));
  cols = cols.slice(0, 3);

  // each rectangle takes the emptiest cells of the grid, touching the one before;
  // a smaller shape is taken rather than sit on something that matters
  const shapes = [[3, 2], [2, 3], [2, 2], [3, 1], [1, 3], [2, 1], [1, 2]];
  const placed = [];
  const overlap = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
  // kept clear: the middle of the frame (the crop puts the subject there, a little above centre) and around the peak
  const guarded = (cx, cy) => {
    const dx = ((cx + 0.5) * u + ox) / w - 0.5, dy = ((cy + 0.5) * u + oy) / h - 0.45;
    const centre = (dx * dx) / (0.25 * 0.25) + (dy * dy) / (0.33 * 0.33) < 1;
    return centre || (Math.abs(cx - peak.cx) <= 1 && Math.abs(cy - peak.cy) <= 1);
  };
  cols.forEach(() => {
    let bestCost = Infinity, bestRect = null;
    for (const [sw0, sh0] of shapes) {
      const bw = Math.min(sw0, gx), bh = Math.min(sh0, gy);
      for (let y = 0; y + bh <= gy; y++) for (let x = 0; x + bw <= gx; x++) {
        const r = { x, y, w: bw, h: bh };
        if (placed.some((q) => q.x === x && q.y === y && q.w === bw && q.h === bh)) continue;
        let sal = 0, top = 0, hit = 0;
        for (let cy = y; cy < y + bh; cy++) for (let cx = x; cx < x + bw; cx++) {
          const v = map[cy * gx + cx];
          sal += v; if (v > top) top = v; if (guarded(cx, cy)) hit++;
        }
        // beside the subject rather than lost in a far corner; a larger block is better when it is free
        const dist = Math.hypot((x + bw / 2) / gx - 0.5, (y + bh / 2) / gy - 0.45);
        let cost = (sal / (bw * bh)) * 6 + top * 7 + hit * 4 + dist * 0.5 - bw * bh * 0.1;
        for (const q of placed) {
          // overprint a little, never hide one another
          const o = Math.max(overlap(r, q) / (bw * bh), overlap(r, q) / (q.w * q.h));
          cost += o > 0.4 ? 5 * o : o > 0 ? -0.8 : touching(r, q) ? -0.3 : 0;
        }
        // one group: every rectangle meets one already placed
        if (placed.length && !placed.some((q) => overlap(r, q) > 0 || touching(r, q))) cost += 50;
        if (cost < bestCost) { bestCost = cost; bestRect = r; }
      }
    }
    if (bestRect) placed.push(bestRect);
  });

  const rects = placed.map((r, k) => ({ x: ox + r.x * u, y: oy + r.y * u, w: r.w * u, h: r.h * u, hex: cols[k] }));
  const depth = new Uint8Array(w * h);
  for (const r of rects) {
    const c = rgb01(r.hex);
    const dark = lightness(r.hex) < 0.45;
    for (let y = Math.max(0, r.y); y < Math.min(h, r.y + r.h); y++) for (let x = Math.max(0, r.x); x < Math.min(w, r.x + r.w); x++) {
      const i = y * w + x, p = i * 3, t = tone[i] / 255;
      for (let k = 0; k < 3; k++) {
        let v;
        if (depth[i]) {
          // two rectangles overlap: the inks overprint
          const prev = out[p + k] / 255;
          v = dark ? 1 - (1 - prev) * (1 - c[k] * 0.6) : prev * (0.25 + 0.75 * c[k]);
        } else if (dark) v = 1 - (1 - c[k]) * (1 - 0.8 * Math.pow(t, 1.6)); // screen: the dark parts take the colour
        else v = c[k] * (0.55 + 0.45 * Math.pow(t, 0.55)); // multiply: the light parts take the colour
        out[p + k] = Math.round(clamp01(v) * 255);
      }
      depth[i] = 1;
    }
  }
  return { inks: cols, rects: rects.map(({ x, y, w: rw, h: rh, hex }) => ({ x, y, w: rw, h: rh, hex })), subject: { x: ox + (peak.cx + 0.5) * u, y: oy + (peak.cy + 0.5) * u } };
}

function touching(a, b) {
  const xs = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const ys = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return (xs === 0 && ys > 0) || (ys === 0 && xs > 0);
}

/**
 * The picture's own colour, measured on its middle (where the subject sits): chroma-weighted OKLab hue.
 * Returns null for a grey or washed-out picture, so the brand colour order is kept.
 */
function subjectHue(pic) {
  const { w, h, colour } = pic;
  let sa = 0, sb = 0, sw = 0;
  const x0 = Math.floor(w * 0.25), x1 = Math.ceil(w * 0.75), y0 = Math.floor(h * 0.2), y1 = Math.ceil(h * 0.8);
  const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  for (let y = y0; y < y1; y += 2) for (let x = x0; x < x1; x += 2) {
    const p = (y * w + x) * 3;
    const r = lin(colour[p]), g = lin(colour[p + 1]), b = lin(colour[p + 2]);
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
    const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
    const c = Math.hypot(A, B);
    sa += A * c; sb += B * c; sw += c;
  }
  if (!sw) return null;
  const a = sa / sw, b = sb / sw, chroma = Math.hypot(a, b);
  if (chroma < 0.035) return null;
  return { hue: (Math.atan2(b, a) * 180) / Math.PI, chroma, led: true };
}

/**
 * The owner's picture, cropped to w×h on its subject and printed in the brand's colours.
 * Returns { png, width, height, capped, note, treatment, inks, … }.
 * treatment (opts.treatment, else spec.world.treatment, else "duotone"):
 *   duotone     — two inks, clean: the brand colour and the lightest (or darkest) colour of the palette
 *   tritone     — three: darkest → brand colour → lightest
 *   riso        — two inks through a fine halftone on the paper colour, flat tints, slightly out of register
 *   screenprint — 3–4 flat palette colours cut at the picture's own levels, clean shapes, a thin key line
 *   blocks      — the picture goes quiet and 2–3 flat brand rectangles sit on a grid, in its emptiest part
 *   none        — only the crop
 * opts.crop: "subject" (default: detail, skin and a head-room rule), "attention" or "entropy" (sharp's own), "centre".
 * A source smaller than w×h is never enlarged: the result is smaller (same shape) and says so in note.
 */
export async function treatPicture(spec, imgPath, opts = {}) {
  const { w, h } = size(opts, 1200, 900);
  const treatment = opts.treatment ?? spec?.world?.treatment ?? 'duotone';
  if (!TREATMENTS.includes(treatment)) throw new Error(`world: unknown treatment "${treatment}" (use ${TREATMENTS.join(', ')})`);
  const crop = opts.crop ?? 'subject';
  if (!CROPS.includes(crop)) throw new Error(`world: unknown crop "${crop}" (use ${CROPS.join(', ')})`);

  const pic = await prepare(imgPath, w, h, crop);
  const raw3 = { raw: { width: pic.w, height: pic.h, channels: 3 } };
  if (treatment === 'none') return { png: await sharp(pic.colour, raw3).png().toBuffer(), ...pic.info, treatment, inks: [] };

  palette(spec);
  // opt-in: food and other subjects whose own colour sells them (a golden loaf). Otherwise the brand colours lead.
  const subject = (opts.keepWarmth ?? spec?.world?.keepWarmth) ? subjectHue(pic) : null;
  const rand = rng(seedOf(spec, 'image' + treatment));
  const out = Buffer.alloc(pic.w * pic.h * 3);
  let made;
  if (treatment === 'duotone' || treatment === 'tritone') {
    const t = treatment === 'duotone' ? duotoneInks(spec, subject) : tritoneInks(spec, subject);
    const lut = ramp(t.stops, t.pos);
    for (let i = 0, p = 0; i < pic.tone.length; i++, p += 3) {
      const g = pic.tone[i] * 3;
      out[p] = lut[g]; out[p + 1] = lut[g + 1]; out[p + 2] = lut[g + 2];
    }
    addGrain(out, 3, 0.07, rand);
    made = { inks: t.inks, fallback: t.fallback };
  } else if (treatment === 'screenprint') made = await screenprint(spec, pic, out);
  else if (treatment === 'riso') made = riso(spec, pic, out, rand, subject);
  else made = await blocks(spec, pic, out, rand);
  return { png: await sharp(out, raw3).png().toBuffer(), ...pic.info, treatment, ...made };
}

/**
 * Same as treatPicture, returning only the PNG (what the board and the book use).
 * The details ride along on the buffer as `.info` (width, height, capped, note, inks).
 * @returns {Promise<Buffer>} PNG
 */
export async function treatImage(spec, imgPath, opts = {}) {
  const { png, ...info } = await treatPicture(spec, imgPath, opts);
  png.info = info;
  return png;
}

// ---------- contact sheets ----------

// French typography: a space before : ; ! ? » and after « must not break (no colon alone at the start of a line)
const frenchSpaces = (s) => s.replace(/ ([:;!?»])/g, '\u00a0$1').replace(/« /g, '«\u00a0');
const esc = (s) => frenchSpaces(String(s)).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * One picture, every way of printing it: the original crop, then each treatment, labelled.
 * So the choice is made by looking. Returns { sheet (JPEG), width, height, pieces, note }.
 */
export async function photoSheet(spec, imgPath, { width = 1800, treatments, ratio = 0.72 } = {}) {
  const names = ['none', ...(treatments ?? TREATMENTS).filter((t) => t !== 'none')];
  const { paper } = inkPaper(spec);
  const lightGround = lightness(paper) > 0.5;
  const ground = lightGround ? labToHex({ ...lab(paper), l: lightness(paper) - 0.07 }) : labToHex({ ...lab(paper), l: Math.min(lightness(paper), 0.16) });
  const text = lightGround ? '#1a1a1a' : '#f2f2f2';
  const cols = 3;
  const gap = Math.round(width * 0.012);
  const cw = Math.floor((width - gap * (cols + 1)) / cols);
  const ch = Math.round(cw * ratio);
  const label = Math.round(width * 0.022);
  const rows = Math.ceil(names.length / cols);
  const height = gap + rows * (ch + label + gap);

  const pieces = [];
  const composite = [];
  let note;
  for (let i = 0; i < names.length; i++) {
    const t = names[i];
    const r = await treatPicture(spec, imgPath, { w: cw, h: ch, treatment: t });
    note ??= r.note;
    // a small source is shown at tile size here only, so the sheet has no hole (the files keep the true size)
    const tile = r.capped ? await sharp(r.png).resize(cw, ch, { fit: 'cover', kernel: 'nearest' }).png().toBuffer() : r.png;
    const left = gap + (i % cols) * (cw + gap), top = gap + Math.floor(i / cols) * (ch + label + gap);
    composite.push({ input: tile, left, top });
    const title = t === 'none' ? 'original' : t;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${cw}" height="${label}"><text x="0" y="${Math.round(label * 0.72)}" font-family="Helvetica, Arial, sans-serif" font-size="${Math.round(label * 0.6)}" font-weight="600" fill="${text}">${esc(title)}</text></svg>`;
    composite.push({ input: Buffer.from(svg), left, top: top + ch });
    pieces.push({ name: title, treatment: t, inks: r.inks, fallback: r.fallback, png: r.png });
  }
  const sheet = await sharp({ create: { width, height, channels: 3, background: ground } }).composite(composite).jpeg({ quality: 88, chromaSubsampling: '4:4:4' }).toBuffer();
  return { sheet, width, height, pieces, note, source: imgPath };
}

/**
 * One image to look at: the gradient, two patterns, then the treated pictures.
 * images: paths, or { path, treatment }. Returns the sheet and every piece (name + PNG buffer).
 */
export async function worldSheet(spec, { images, width = 1800 } = {}) {
  const list = (images ?? spec?.world?.images ?? []).map((i) => (typeof i === 'string' ? { path: i } : i));
  const { paper, ink } = inkPaper(spec);
  const gap = Math.round(width * 0.012);
  const cols = 3;
  const cw = Math.floor((width - gap * (cols + 1)) / cols);
  const ch = Math.round(cw * 0.72);

  const first = spec?.world?.pattern?.kind ?? 'repeat';
  const kinds = [first, ...['crop', 'scatter', 'stripe', 'repeat'].filter((k) => k !== first)];

  const pieces = [];
  pieces.push({ name: 'gradient', span: 2, png: await gradientPng(spec, { w: cw * 2 + gap, h: ch }) });
  pieces.push({ name: `pattern-${kinds[0]}`, span: 1, png: await patternPng(spec, { w: cw, h: ch, kind: kinds[0] }) });
  pieces.push({ name: `pattern-${kinds[1]}`, span: 1, png: await patternPng(spec, { w: cw, h: ch, kind: kinds[1] }) });
  for (let i = 0; i < list.length; i++) {
    const treatment = list[i].treatment ?? spec?.world?.treatment ?? 'duotone';
    const r = await treatPicture(spec, list[i].path, { w: cw, h: ch, treatment });
    // shown at tile size on the sheet even when the source is too small (the piece keeps its true size)
    const tile = r.capped ? await sharp(r.png).resize(cw, ch, { fit: 'cover', kernel: 'nearest' }).png().toBuffer() : r.png;
    pieces.push({ name: `image-${i + 1}-${treatment}`, span: 1, source: list[i].path, png: r.png, tile, note: r.note });
  }
  // no hole at the end of the sheet: the remaining pattern kinds fill the last row
  let cells = pieces.reduce((s, p) => s + p.span, 0);
  for (let k = 2; cells % cols !== 0 && k < kinds.length; k++, cells++) {
    pieces.push({ name: `pattern-${kinds[k]}`, span: 1, png: await patternPng(spec, { w: cw, h: ch, kind: kinds[k] }) });
  }

  const rows = Math.ceil(cells / cols);
  const height = gap + rows * (ch + gap);
  const ground = lightness(paper) > 0.5 ? labToHex({ ...lab(paper), l: lightness(paper) - 0.07 }) : ink;
  const composite = [];
  let cell = 0;
  for (const p of pieces) {
    const col = cell % cols, row = Math.floor(cell / cols);
    composite.push({ input: p.tile ?? p.png, left: gap + col * (cw + gap), top: gap + row * (ch + gap) });
    cell += p.span;
  }
  const sheet = await sharp({ create: { width, height, channels: 3, background: ground } }).composite(composite).png().toBuffer();
  return { sheet, width, height, pieces: pieces.map(({ name, png, source, note }) => ({ name, png, source, note })) };
}
