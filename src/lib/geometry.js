// Symbol drawing: geometry on a square grid → real vector SVG, then PNG.
// Shapes are drawn in order. op "subtract" cuts the shape out of everything drawn before it
// (done with an SVG mask, so the result reads as one clean figure on any background).
//
// Angles (arc): degrees, 0 = 12 o'clock, clockwise — like a clock face.
// An arc is a filled band of `width` centred on radius `r`; when width >= 2r it becomes a pie wedge.
import { createHash } from 'node:crypto';
import sharp from 'sharp';

const HEX = /^#[0-9a-fA-F]{3,8}$/;

function num(v, what) {
  const x = Number(v);
  if (!Number.isFinite(x)) throw new Error(`symbol: ${what} must be a number, got ${JSON.stringify(v)}`);
  return +x.toFixed(4);
}

// Only what an SVG path / transform can legally contain: nothing that could break out of the attribute.
function cleanPath(d) {
  if (typeof d !== 'string' || !/^[\sMmLlHhVvCcSsQqTtAaZz0-9.,eE+-]+$/.test(d)) throw new Error('symbol: path "d" has characters that are not SVG path data');
  return d.trim().replace(/\s+/g, ' ');
}
function cleanTransform(t) {
  if (t == null || t === '') return '';
  if (typeof t !== 'string' || !/^[\sa-zA-Z0-9.,()+-]+$/.test(t)) throw new Error('symbol: transform has characters that are not allowed');
  return t.trim();
}

function polar(cx, cy, r, deg) {
  const a = ((deg - 90) * Math.PI) / 180;
  return [num(cx + r * Math.cos(a), 'arc'), num(cy + r * Math.sin(a), 'arc')];
}

/** Path data of an arc drawn as a filled shape (band, ring or pie wedge). */
export function arcPath({ cx, cy, r, start, end, width }) {
  cx = num(cx, 'arc.cx'); cy = num(cy, 'arc.cy'); r = num(r, 'arc.r');
  start = num(start, 'arc.start'); end = num(end, 'arc.end'); width = num(width, 'arc.width');
  const ro = r + width / 2;
  const ri = Math.max(0, r - width / 2);
  if (ro <= 0) throw new Error('symbol: arc has no size');
  let sweep = (((end - start) % 360) + 360) % 360;
  if (sweep === 0) {
    if (end === start) throw new Error('symbol: arc start and end are the same angle');
    sweep = 360;
  }
  const circle = (rad, cw) => {
    const f = cw ? 1 : 0;
    return `M${num(cx, '')} ${num(cy - rad, '')}A${rad} ${rad} 0 1 ${f} ${num(cx, '')} ${num(cy + rad, '')}A${rad} ${rad} 0 1 ${f} ${num(cx, '')} ${num(cy - rad, '')}Z`;
  };
  if (sweep === 360) return ri > 0 ? circle(ro, true) + circle(ri, false) : circle(ro, true);
  const large = sweep > 180 ? 1 : 0;
  const [ox1, oy1] = polar(cx, cy, ro, start);
  const [ox2, oy2] = polar(cx, cy, ro, start + sweep);
  if (ri === 0) return `M${cx} ${cy}L${ox1} ${oy1}A${ro} ${ro} 0 ${large} 1 ${ox2} ${oy2}Z`;
  const [ix1, iy1] = polar(cx, cy, ri, start);
  const [ix2, iy2] = polar(cx, cy, ri, start + sweep);
  return `M${ox1} ${oy1}A${ro} ${ro} 0 ${large} 1 ${ox2} ${oy2}L${ix2} ${iy2}A${ri} ${ri} 0 ${large} 0 ${ix1} ${iy1}Z`;
}

// One shape → one SVG element. `paint` is the attribute string for fill/stroke.
function shapeEl(s, paint) {
  const t = cleanTransform(s.transform);
  const tr = t ? ` transform="${t}"` : '';
  switch (s.type) {
    case 'circle':
      return `<circle cx="${num(s.cx, 'circle.cx')}" cy="${num(s.cy, 'circle.cy')}" r="${num(s.r, 'circle.r')}"${tr} ${paint}/>`;
    case 'rect': {
      const rx = s.rx ? ` rx="${num(s.rx, 'rect.rx')}"` : '';
      return `<rect x="${num(s.x, 'rect.x')}" y="${num(s.y, 'rect.y')}" width="${num(s.w, 'rect.w')}" height="${num(s.h, 'rect.h')}"${rx}${tr} ${paint}/>`;
    }
    case 'polygon': {
      if (!Array.isArray(s.points) || s.points.length < 3) throw new Error('symbol: polygon needs at least 3 points');
      const pts = s.points.map(([x, y]) => `${num(x, 'polygon point')},${num(y, 'polygon point')}`).join(' ');
      return `<polygon points="${pts}"${tr} ${paint}/>`;
    }
    case 'arc':
      return `<path d="${arcPath(s)}"${tr} ${paint}/>`;
    case 'path':
      return `<path d="${cleanPath(s.d)}"${tr} ${paint}/>`;
    default:
      throw new Error(`symbol: unknown shape type "${s.type}"`);
  }
}

/** Palette role or #hex → hex. Tolerant: works with a full spec or just { symbol, palette }. */
export function resolveFill(spec, fill = 'primary') {
  if (typeof fill === 'string' && HEX.test(fill)) return fill;
  const palette = spec?.palette ?? [];
  const hit = palette.find((c) => c.role === fill) ?? palette.find((c) => c.name === fill);
  return hit?.hex ?? palette.find((c) => c.role === 'primary')?.hex ?? palette[0]?.hex ?? '#111111';
}

function checkHex(v, what) {
  if (v == null) return undefined;
  if (!HEX.test(v)) throw new Error(`symbol: ${what} must be a #hex colour`);
  return v;
}

// The construction view: unit grid, quarter lines, and the outline of every shape used
// (full circles behind arcs, cut shapes dashed, centres marked).
function constructionLayer(shapes, grid, size, line) {
  const px = grid / size; // one output pixel, in grid units
  const thin = num(px * 1, '');
  const mid = num(px * 1.5, '');
  const out = [];
  let d = '';
  for (let i = 0; i <= grid; i++) d += `M${i} 0V${grid}M0 ${i}H${grid}`;
  out.push(`<path d="${d}" fill="none" stroke="${line}" stroke-opacity="0.16" stroke-width="${thin}"/>`);
  const h = grid / 2;
  out.push(`<path d="M${h} 0V${grid}M0 ${h}H${grid}M0 0L${grid} ${grid}M${grid} 0L0 ${grid}" fill="none" stroke="${line}" stroke-opacity="0.3" stroke-width="${thin}"/>`);
  const key = `fill="none" stroke="${line}" stroke-opacity="0.85" stroke-width="${mid}"`;
  const dash = `${key} stroke-dasharray="${num(px * 6, '')} ${num(px * 4, '')}"`;
  const tick = num(px * 5, '');
  for (const s of shapes) {
    const paint = s.op === 'subtract' ? dash : key;
    const t = cleanTransform(s.transform);
    const tr = t ? ` transform="${t}"` : '';
    if (s.type === 'arc') {
      const ro = num(s.r + s.width / 2, 'arc');
      const ri = num(Math.max(0, s.r - s.width / 2), 'arc');
      out.push(`<circle cx="${num(s.cx, '')}" cy="${num(s.cy, '')}" r="${ro}"${tr} fill="none" stroke="${line}" stroke-opacity="0.4" stroke-width="${thin}"/>`);
      if (ri > 0) out.push(`<circle cx="${num(s.cx, '')}" cy="${num(s.cy, '')}" r="${ri}"${tr} fill="none" stroke="${line}" stroke-opacity="0.4" stroke-width="${thin}"/>`);
    }
    out.push(shapeEl(s, paint));
    if (s.type === 'circle' || s.type === 'arc') {
      const cx = num(s.cx, ''), cy = num(s.cy, '');
      out.push(`<path d="M${num(cx - tick, '')} ${cy}H${num(cx + tick, '')}M${cx} ${num(cy - tick, '')}V${num(cy + tick, '')}"${tr} fill="none" stroke="${line}" stroke-width="${mid}"/>`);
    }
  }
  return out.join('');
}

/**
 * Symbol → standalone SVG string (viewBox in grid units).
 * @param spec  full BrandSpec, or just { symbol, palette? }
 * @param opts  size (px, default 512) · colour (#hex: draw the whole symbol in one colour)
 *              · background (#hex) · showGrid (construction grid + key circles)
 */
export function symbolToSvg(spec, { size = 512, colour, background, showGrid = false } = {}) {
  const symbol = spec?.symbol ?? spec;
  if (!symbol || !Array.isArray(symbol.shapes) || symbol.shapes.length === 0) throw new Error('symbol: no shapes to draw');
  const grid = num(symbol.grid ?? 24, 'grid');
  if (grid <= 0) throw new Error('symbol: grid must be positive');
  size = num(size, 'size');
  colour = checkHex(colour, 'colour');
  background = checkHex(background, 'background');
  const shapes = symbol.shapes.map((s) => ({ op: 'add', fill: 'primary', ...s }));

  // Ids are derived from the content, so several symbols can sit inline in one HTML page.
  const uid = 's' + createHash('sha1').update(JSON.stringify([shapes, grid, size, colour, background, showGrid])).digest('hex').slice(0, 8);
  const defs = [];
  let body = '';
  for (const s of shapes) {
    if (s.op === 'subtract') {
      if (!body) continue; // nothing drawn yet: nothing to cut
      const id = `${uid}-m${defs.length}`;
      defs.push(`<mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="${grid}" height="${grid}"><rect width="${grid}" height="${grid}" fill="#fff"/>${shapeEl(s, 'fill="#000"')}</mask>`);
      body = `<g mask="url(#${id})">${body}</g>`;
    } else {
      body += shapeEl(s, `fill="${colour ?? resolveFill(spec, s.fill)}"`);
    }
  }
  if (!body) throw new Error('symbol: every shape is a subtract, nothing is left to see');

  const bg = background ? `<rect width="${grid}" height="${grid}" fill="${background}"/>` : '';
  let content = body;
  if (showGrid) {
    const line = resolveFill({ palette: (spec?.palette ?? []).filter((c) => c.role === 'ink') }, 'ink');
    content = `<g opacity="0.22">${body}</g>${constructionLayer(shapes, grid, size, line)}`;
  }
  const label = symbol.meaning ? `<title>${String(symbol.meaning).replace(/[<>&]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' })[c])}</title>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${grid} ${grid}" role="img">${label}${defs.length ? `<defs>${defs.join('')}</defs>` : ''}${bg}${content}</svg>`;
}

/** SVG string → square PNG buffer, rasterised from the vectors at the asked size (crisp at 16px too). */
export async function svgToPng(svg, size = 512) {
  const w = Number(/<svg[^>]*\swidth="([\d.]+)"/.exec(svg)?.[1]) || size;
  const density = Math.min(2400, Math.max(1, (72 * size) / w));
  return sharp(Buffer.from(svg), { density }).resize(size, size, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
}

/**
 * One check image: construction view, 512px, then 64px, 16px, and the 16px blown up ×8
 * (so the real pixels can be judged). Returns a PNG buffer.
 */
export async function symbolPreviewPng(spec, { background } = {}) {
  const paper = background ?? (spec?.palette ?? []).find((c) => c.role === 'paper')?.hex ?? '#ffffff';
  const ink = (spec?.palette ?? []).find((c) => c.role === 'ink')?.hex ?? '#111111';
  const big = await svgToPng(symbolToSvg(spec, { size: 512, background: paper }), 512);
  const cons = await svgToPng(symbolToSvg(spec, { size: 512, background: paper, showGrid: true }), 512);
  const s64 = await svgToPng(symbolToSvg(spec, { size: 64, background: paper }), 64);
  const s16 = await svgToPng(symbolToSvg(spec, { size: 16, background: paper }), 16);
  const s16x = await sharp(s16).resize(128, 128, { kernel: 'nearest' }).png().toBuffer();
  const pad = 32, top = 32, labelH = 40;
  const colX = pad * 3 + 1024;
  const W = colX + 128 + pad, H = top + 512 + labelH + pad;
  const text = (x, y, t) => `<text x="${x}" y="${y}" font-family="Helvetica, Arial, sans-serif" font-size="15" fill="#555">${t}</text>`;
  const labels = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${text(pad, top + 512 + 26, 'construction')}${text(pad * 2 + 512, top + 512 + 26, '512 px')}${text(colX, top + 64 + 22, '64 px')}${text(colX, top + 150 + 16 + 22, '16 px')}${text(colX, top + 250 + 128 + 22, '16 px, enlarged x8')}<rect x="${pad - 0.5}" y="${top - 0.5}" width="513" height="513" fill="none" stroke="${ink}" stroke-opacity="0.15"/><rect x="${pad * 2 + 511.5}" y="${top - 0.5}" width="513" height="513" fill="none" stroke="${ink}" stroke-opacity="0.15"/></svg>`;
  return sharp({ create: { width: W, height: H, channels: 4, background: '#f4f4f2' } })
    .composite([
      { input: cons, left: pad, top },
      { input: big, left: pad * 2 + 512, top },
      { input: s64, left: colX, top },
      { input: s16, left: colX, top: top + 150 },
      { input: s16x, left: colX, top: top + 250 },
      { input: Buffer.from(labels), left: 0, top: 0 },
    ])
    .png()
    .toBuffer();
}
