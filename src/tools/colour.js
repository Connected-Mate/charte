// MCP tool `colour_space` — measure competitors' colours, propose palettes in the free space,
// and return a swatch sheet image so Claude can see where everything sits.
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import sharp from 'sharp';
import { clampChroma, formatHex } from 'culori';
import { analyseCompetitors, proposePalettes, contrastTable, contrast, oklchOf, GREY_CHROMA } from '../lib/colour.js';
import { outRoot } from '../lib/out.js';

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'colour must be #RRGGBB');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const cut = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const FONT = 'font-family="Helvetica Neue, Helvetica, Arial, sans-serif"';
const INK = '#16181D';
const MUTED = '#6B7078';

// Hue 0° at the top, clockwise.
const polar = (cx, cy, r, deg) => {
  const a = ((deg - 90) * Math.PI) / 180;
  return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
};
const arcPath = (cx, cy, r, from, width) => {
  if (width >= 359.9) return `M ${cx - r} ${cy} A ${r} ${r} 0 1 1 ${cx + r} ${cy} A ${r} ${r} 0 1 1 ${cx - r} ${cy}`;
  const [x1, y1] = polar(cx, cy, r, from);
  const [x2, y2] = polar(cx, cy, r, from + width);
  return `M ${x1.toFixed(1)} ${y1.toFixed(1)} A ${r} ${r} 0 ${width > 180 ? 1 : 0} 1 ${x2.toFixed(1)} ${y2.toFixed(1)}`;
};
const textOn = (bg) => (contrast(bg, INK) >= contrast(bg, '#FFFFFF') ? INK : '#FFFFFF');

export function swatchSheetSvg({ competitors, analysis, palettes }) {
  const W = 1600;
  const rowH = 300;
  const H = Math.max(1000, 110 + palettes.length * rowH + 20);
  const cx = 350;
  const cy = 400;
  const R = 215; // outer radius of the hue ring
  const ring = 24;
  const plotR = R - ring - 8; // chroma 0 → centre, 0.3 → plotR
  const rOf = (c) => Math.min(c / 0.3, 1) * plotR;
  const p = [];

  p.push(`<rect width="${W}" height="${H}" fill="#FFFFFF"/>`);
  p.push(`<text x="60" y="62" ${FONT} font-size="30" font-weight="700" fill="${INK}">Colour space</text>`);
  p.push(`<text x="60" y="92" ${FONT} font-size="16" fill="${MUTED}">Dots: competitors (centre = grey, edge = vivid). Numbers: proposed primaries.</text>`);

  // hue ring
  for (let d = 0; d < 360; d += 4) {
    const col = formatHex(clampChroma({ mode: 'oklch', l: 0.72, c: 0.14, h: d }, 'oklch'));
    p.push(`<path d="${arcPath(cx, cy, R - ring / 2, d - 0.3, 4.6)}" stroke="${col}" stroke-width="${ring}" fill="none"/>`);
  }
  p.push(`<circle cx="${cx}" cy="${cy}" r="${plotR}" fill="#F4F5F6"/>`);
  p.push(`<circle cx="${cx}" cy="${cy}" r="${rOf(GREY_CHROMA).toFixed(1)}" fill="none" stroke="#C9CCD1" stroke-dasharray="3 4"/>`);
  for (let d = 0; d < 360; d += 30) {
    const [x1, y1] = polar(cx, cy, rOf(GREY_CHROMA), d);
    const [x2, y2] = polar(cx, cy, plotR, d);
    p.push(`<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="#E1E3E6"/>`);
  }

  // free gaps: widest drawn strong, the rest light
  analysis.gaps.forEach((g, i) => {
    if (g.width < 20) return;
    const strong = i === 0;
    p.push(`<path d="${arcPath(cx, cy, R + 14, g.from + 2, Math.max(g.width - 4, 1))}" stroke="${strong ? INK : '#B5B9BF'}" stroke-width="${strong ? 6 : 3}" fill="none" stroke-linecap="round"/>`);
    if (strong || g.width >= 45) {
      const mid = g.from + g.width / 2;
      const [tx, ty] = polar(cx, cy, R + 30, mid);
      const side = Math.sin((mid * Math.PI) / 180);
      const anchor = side > 0.3 ? 'start' : side < -0.3 ? 'end' : 'middle';
      const dy = anchor === 'middle' ? (Math.cos((mid * Math.PI) / 180) > 0 ? -4 : 16) : 5;
      p.push(`<text x="${tx.toFixed(1)}" y="${(ty + dy).toFixed(1)}" text-anchor="${anchor}" ${FONT} font-size="${strong ? 16 : 13}" font-weight="${strong ? 700 : 400}" fill="${strong ? INK : MUTED}">${Math.round(g.width)}° free</text>`);
    }
  });

  // competitors
  for (const comp of competitors) {
    for (const h of comp.colours) {
      const o = oklchOf(h);
      const [x, y] = polar(cx, cy, rOf(o.c), o.h);
      p.push(`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="11" fill="${h}" stroke="#FFFFFF" stroke-width="2.5"/>`);
    }
  }
  // proposed primaries
  palettes.forEach((pal, i) => {
    const prim = pal.palette.find((c) => c.role === 'primary');
    const o = oklchOf(prim.hex);
    const [x, y] = polar(cx, cy, rOf(o.c), o.h);
    p.push(`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="21" fill="${prim.hex}" stroke="${INK}" stroke-width="3"/>`);
    p.push(`<text x="${x.toFixed(1)}" y="${(y + 6).toFixed(1)}" text-anchor="middle" ${FONT} font-size="18" font-weight="700" fill="${textOn(prim.hex)}">${i + 1}</text>`);
  });

  // competitor legend
  let ly = 740;
  p.push(`<text x="60" y="${ly}" ${FONT} font-size="15" font-weight="700" fill="${INK}">Competitors</text>`);
  const maxRows = Math.floor((H - ly - 40) / 30);
  const shown = competitors.slice(0, competitors.length > maxRows ? maxRows - 1 : maxRows);
  for (const comp of shown) {
    ly += 30;
    p.push(`<text x="60" y="${ly + 5}" ${FONT} font-size="15" fill="${INK}">${esc(cut(comp.name, 26))}</text>`);
    comp.colours.slice(0, 8).forEach((h, j) => {
      p.push(`<rect x="${300 + j * 34}" y="${ly - 11}" width="28" height="22" rx="4" fill="${h}" stroke="#D5D8DC"/>`);
    });
  }
  if (shown.length < competitors.length) {
    p.push(`<text x="60" y="${ly + 35}" ${FONT} font-size="14" fill="${MUTED}">+ ${competitors.length - shown.length} more</text>`);
  }
  if (!competitors.length) p.push(`<text x="60" y="${ly + 30}" ${FONT} font-size="15" fill="${MUTED}">None given: the whole circle is free.</text>`);

  // palettes
  const px = 700;
  const pw = 840;
  palettes.forEach((pal, i) => {
    const y0 = 60 + i * rowH;
    const by = (role) => pal.palette.find((c) => c.role === role);
    p.push(`<text x="${px}" y="${y0 + 22}" ${FONT} font-size="22" font-weight="700" fill="${INK}">${i + 1} · ${esc(pal.name)}</text>`);
    p.push(`<text x="${px + pw}" y="${y0 + 22}" text-anchor="end" ${FONT} font-size="14" fill="${MUTED}">primary at ${Math.round(pal.primaryHue)}°</text>`);

    // proportion bar, in the order the palette is used
    let x = px;
    const barY = y0 + 40;
    const barH = 96;
    const order = [...pal.palette].sort((a, b) => b.share - a.share);
    p.push(`<clipPath id="bar${i}"><rect x="${px}" y="${barY}" width="${pw}" height="${barH}" rx="10"/></clipPath><g clip-path="url(#bar${i})">`);
    for (const c of order) {
      const w = (c.share / 100) * pw;
      p.push(`<rect x="${x.toFixed(1)}" y="${barY}" width="${(w + 0.5).toFixed(1)}" height="${barH}" fill="${c.hex}"/>`);
      if (w >= 34) p.push(`<text x="${(x + 10).toFixed(1)}" y="${barY + barH - 12}" ${FONT} font-size="14" font-weight="700" fill="${textOn(c.hex)}">${c.share}%</text>`);
      x += w;
    }
    p.push('</g>');
    p.push(`<rect x="${px}" y="${barY}" width="${pw}" height="${barH}" rx="10" fill="none" stroke="#D5D8DC"/>`);
    // type sample on the paper block
    const paperW = (by('paper').share / 100) * pw;
    const paperX = px + order.slice(0, order.indexOf(by('paper'))).reduce((s, c) => s + (c.share / 100) * pw, 0);
    if (paperW > 220) {
      p.push(`<text x="${(paperX + 22).toFixed(1)}" y="${barY + 46}" ${FONT} font-size="30" font-weight="700" fill="${by('ink').hex}">Aa</text>`);
      const primOnPaper = contrast(by('primary').hex, by('paper').hex) >= 4.5;
      p.push(`<text x="${(paperX + 78).toFixed(1)}" y="${barY + 46}" ${FONT} font-size="30" font-weight="700" fill="${primOnPaper ? by('primary').hex : by('ink').hex}">Aa</text>`);
    }

    // chips
    const n = pal.palette.length;
    const gap = 12;
    const cw = (pw - gap * (n - 1)) / n;
    const chipY = barY + barH + 16;
    pal.palette.forEach((c, j) => {
      const xx = px + j * (cw + gap);
      p.push(`<rect x="${xx.toFixed(1)}" y="${chipY}" width="${cw.toFixed(1)}" height="44" rx="8" fill="${c.hex}" stroke="#D5D8DC"/>`);
      p.push(`<text x="${xx.toFixed(1)}" y="${chipY + 64}" ${FONT} font-size="14" font-weight="700" fill="${INK}">${esc(cut(c.name, Math.floor(cw / 8.5)))}</text>`);
      p.push(`<text x="${xx.toFixed(1)}" y="${chipY + 83}" ${FONT} font-size="13" fill="${MUTED}">${c.hex} · ${c.role}</text>`);
    });
    const ip = contrast(by('ink').hex, by('paper').hex);
    const pp = contrast(by('primary').hex, by('paper').hex);
    const pi = contrast(by('primary').hex, by('ink').hex);
    p.push(`<text x="${px}" y="${chipY + 110}" ${FONT} font-size="13" fill="${MUTED}">Contrast — ink/paper ${ip}:1 · primary/paper ${pp}:1 · primary/ink ${pi}:1</text>`);
  });

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${p.join('')}</svg>`;
}

async function handler({ competitors = [], mood, slug }) {
  const analysis = analyseCompetitors(competitors);
  const palettes = proposePalettes({ competitors, mood, count: 3 });
  const svg = swatchSheetSvg({ competitors, analysis, palettes });
  const png = await sharp(Buffer.from(svg)).png().toBuffer();

  let image;
  if (slug) {
    const root = outRoot();
    const dir = path.join(root, slug);
    await mkdir(dir, { recursive: true });
    image = path.join(dir, 'colour-space.png');
    await writeFile(image, png);
  }

  const result = {
    competitorHues: analysis.hues,
    greys: analysis.greys,
    gaps: analysis.gaps,
    palettes: palettes.map((p) => ({ name: p.name, why: p.why, primaryHue: p.primaryHue, palette: p.palette, contrast: contrastTable(p.palette) })),
    ...(image ? { image } : {}),
    next: 'Pick one palette (or adjust it) and put it in spec.palette. Look at the image: the primary must sit away from the competitor dots.',
  };
  return {
    content: [
      { type: 'text', text: JSON.stringify(result, null, 2) },
      { type: 'image', data: png.toString('base64'), mimeType: 'image/png' },
    ],
  };
}

export const tools = [
  {
    name: 'colour_space',
    description:
      'Rule 3: take the colour nobody near you has. Give the competitors and their brand colours; returns where they sit on the hue circle, the free gaps, 3 palettes whose primary sits in the free space (roles, shares, names, contrast table), and a swatch-sheet image to look at.',
    inputSchema: {
      competitors: z.array(z.object({ name: z.string(), colours: z.array(hex).default([]) })).default([]).describe('Nearby competitors and their main brand colours (#RRGGBB)'),
      mood: z.string().optional().describe('Optional feel, e.g. "calm", "bold", "dark"'),
      slug: z.string().regex(/^[a-z0-9-]+$/).optional().describe('Brand slug: if given, the sheet is also saved to ~/Documents/Charte/<slug>/colour-space.png'),
    },
    handler,
  },
];
