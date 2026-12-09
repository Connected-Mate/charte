// Colour engine — rule 3 of the method: take the colour nobody near you has.
// Measure where competitors sit on the hue circle (OKLCH), then propose palettes
// whose primary lives in the free space.
import { converter, clampChroma, formatHex, wcagContrast } from 'culori';

const toOklch = converter('oklch');

// Below this chroma a colour reads as grey/black/white: it claims no hue.
export const GREY_CHROMA = 0.04;
const BIN = 10; // histogram bin width, degrees

const mod360 = (h) => ((h % 360) + 360) % 360;
export const hueDistance = (a, b) => {
  const d = Math.abs(mod360(a) - mod360(b));
  return Math.min(d, 360 - d);
};
const round = (n, p = 1) => Math.round(n * 10 ** p) / 10 ** p;

export function oklchOf(hex) {
  const c = toOklch(hex);
  if (!c) throw new Error(`not a colour: ${hex}`);
  return { l: c.l, c: c.c ?? 0, h: mod360(c.h ?? 0) };
}

function hexFrom(l, c, h) {
  return formatHex(clampChroma({ mode: 'oklch', l, c, h: mod360(h) }, 'oklch')).toUpperCase();
}

function maxChroma(l, h) {
  return clampChroma({ mode: 'oklch', l, c: 0.4, h: mod360(h) }, 'oklch').c ?? 0;
}

/** WCAG 2 contrast ratio between two colours (1–21). */
export function contrast(a, b) {
  return round(wcagContrast(a, b), 2);
}

// Accepts ['#hex', …] or [{name, colours:['#hex', …]}, …].
function flattenHexes(competitors = []) {
  return competitors.flatMap((c) => (typeof c === 'string' ? [c] : c?.colours ?? []));
}

/**
 * Where competitors sit on the hue circle.
 * → { hues:[{h,count}], gaps:[{from,to,width}], greys, total }
 * hues: 10° histogram (h = mean hue of the bin's members). Greys are counted apart.
 * gaps: free stretches between neighbouring competitor hues, widest first (from → to, clockwise).
 */
export function analyseCompetitors(hexes = []) {
  const all = flattenHexes(hexes).map(oklchOf);
  const chromatic = all.filter((c) => c.c >= GREY_CHROMA);

  const bins = new Map();
  for (const c of chromatic) {
    const k = Math.floor(c.h / BIN) % (360 / BIN);
    const b = bins.get(k) ?? { x: 0, y: 0, count: 0 };
    b.x += Math.cos((c.h * Math.PI) / 180);
    b.y += Math.sin((c.h * Math.PI) / 180);
    b.count += 1;
    bins.set(k, b);
  }
  const hues = [...bins.values()]
    .map((b) => ({ h: round(mod360((Math.atan2(b.y, b.x) * 180) / Math.PI)), count: b.count }))
    .sort((a, b) => a.h - b.h);

  const sorted = [...new Set(chromatic.map((c) => round(c.h)))].sort((a, b) => a - b);
  let gaps;
  if (sorted.length === 0) {
    gaps = [{ from: 0, to: 360, width: 360 }];
  } else {
    gaps = sorted.map((from, i) => {
      const to = sorted[(i + 1) % sorted.length];
      const width = sorted.length === 1 ? 360 : round(mod360(to - from));
      return { from, to, width };
    });
    gaps.sort((a, b) => b.width - a.width);
  }
  return { hues, gaps, greys: all.length - chromatic.length, total: all.length };
}

// ---------- naming: plain colour words, chosen from what the colour really is ----------
const BANDS = [
  { to: 20, family: 'pink', pale: 'Blush', vivid: 'Raspberry', deep: 'Mulberry' },
  { to: 45, family: 'red', pale: 'Shell', vivid: 'Poppy', deep: 'Oxblood' },
  { to: 70, family: 'orange', pale: 'Apricot', vivid: 'Tangerine', deep: 'Rust' },
  { to: 95, family: 'amber', pale: 'Wheat', vivid: 'Saffron', deep: 'Bronze' },
  { to: 120, family: 'yellow', pale: 'Lemon Ice', vivid: 'Citron', deep: 'Olive' },
  { to: 145, family: 'green', pale: 'Pistachio', vivid: 'Leaf', deep: 'Moss' },
  { to: 170, family: 'green', pale: 'Mint', vivid: 'Clover', deep: 'Pine' },
  { to: 200, family: 'teal', pale: 'Sea Glass', vivid: 'Jade', deep: 'Deep Teal' },
  { to: 235, family: 'cyan', pale: 'Ice', vivid: 'Lagoon', deep: 'Petrol' },
  { to: 265, family: 'blue', pale: 'Mist', vivid: 'Cobalt', deep: 'Navy' },
  { to: 295, family: 'indigo', pale: 'Periwinkle', vivid: 'Iris', deep: 'Indigo' },
  { to: 325, family: 'purple', pale: 'Lilac', vivid: 'Violet', deep: 'Aubergine' },
  { to: 345, family: 'magenta', pale: 'Orchid', vivid: 'Fuchsia', deep: 'Plum' },
  { to: 360, family: 'pink', pale: 'Blush', vivid: 'Raspberry', deep: 'Mulberry' },
];
const bandOf = (h) => BANDS.find((b) => mod360(h) < b.to);
export const hueFamily = (h) => bandOf(h).family;

function nameOf(hex, role) {
  const { l, c, h } = oklchOf(hex);
  const band = bandOf(h);
  if (role === 'ink' || role === 'paper') {
    const dark = l < 0.5;
    const tinted = c >= 0.02;
    if (role === 'ink') return dark ? `${tinted ? band.deep : 'Soot'} Ink` : `${tinted ? band.pale : 'Chalk'} Ink`;
    return dark ? `${tinted ? band.deep : 'Soot'} Ground` : `${c >= 0.006 ? band.pale : 'Chalk'} Paper`;
  }
  if (c < 0.03) return l > 0.8 ? 'Chalk' : l > 0.45 ? 'Stone' : 'Soot';
  if (l >= 0.85) return band.pale;
  if (l <= 0.45) return band.deep;
  return band.vivid;
}

// ---------- the three default palettes we refuse to hand out ----------
/** Returns the default-brand palettes this palette falls into (empty = fine). */
export function defaultPaletteHits(palette) {
  const cols = palette.map((p) => ({ ...p, ...oklchOf(p.hex) }));
  const lead = cols.filter((p) => p.role === 'primary' || p.role === 'accent');
  const hits = [];
  const cream = cols.some((p) => p.l > 0.88 && p.c >= 0.015 && p.c < 0.08 && p.h >= 55 && p.h <= 110 && p.share >= 15);
  const terracotta = lead.some((p) => p.h >= 25 && p.h <= 65 && p.c >= 0.07 && p.l >= 0.45 && p.l <= 0.75);
  if (cream && terracotta) hits.push('cream+terracotta');
  const purple = lead.some((p) => p.c >= 0.08 && p.h >= 285 && p.h <= 330);
  const blue = lead.some((p) => p.c >= 0.08 && p.h >= 235 && p.h < 285);
  if (purple && blue) hits.push('purple→blue');
  const black = cols.some((p) => p.l < 0.3 && p.c < 0.04 && p.share >= 10);
  const gold = lead.some((p) => p.h >= 70 && p.h <= 110 && p.c >= 0.08 && p.l >= 0.6);
  if (black && gold) hits.push('black+gold');
  return hits;
}

// ---------- palette construction ----------
function readMood(mood = '') {
  const m = mood.toLowerCase();
  return {
    dark: /\b(dark|night|nuit|sombre|nocturne)\b/.test(m),
    chroma: /\b(calm|soft|quiet|gentle|muted|doux|douce|calme|sobre)\b/.test(m)
      ? 0.68
      : /\b(bold|loud|energetic|playful|vivid|vif|vive|fort|joyeux)\b/.test(m)
        ? 1
        : 0.88,
  };
}

// Most vivid in-gamut colour at this hue that reaches `min` contrast against ink or paper.
// A colour that works on paper is preferred unless that costs too much chroma (yellows stay yellow).
function pickLead(h, chromaScale, ink, paper, min) {
  let best = null;
  let bestOnPaper = null;
  for (let l = 0.4; l <= 0.88; l += 0.02) {
    const c = Math.min(maxChroma(l, h) * chromaScale, 0.26);
    const hex = hexFrom(l, c, h);
    const onPaper = wcagContrast(hex, paper) >= min;
    if (!onPaper && wcagContrast(hex, ink) < min) continue;
    const cand = { hex, c, score: c - Math.abs(l - 0.62) * 0.12 };
    if (!best || cand.score > best.score) best = cand;
    if (onPaper && (!bestOnPaper || cand.score > bestOnPaper.score)) bestOnPaper = cand;
  }
  if (bestOnPaper && bestOnPaper.c >= best.c * 0.7) return bestOnPaper.hex;
  return best?.hex ?? hexFrom(0.45, maxChroma(0.45, h) * chromaScale, h);
}

const SCHEMES = [
  { id: 'opposite', label: 'an accent from the far side of the circle', offsets: [180, 150, -150, 165, -165], shares: { paper: 52, ink: 16, primary: 18, accent: 6, tint: 5, neutral: 3 } },
  { id: 'side', label: 'an accent a third of the circle away', offsets: [-110, 110, -125, 125, -95, 95], shares: { paper: 45, ink: 15, primary: 25, accent: 7, tint: 5, neutral: 3 } },
  { id: 'neighbour', label: 'a close neighbour as accent, for a quieter set', offsets: [45, -45, 60, -60, 35, -35], shares: { paper: 55, ink: 18, primary: 15, accent: 5, tint: 7 } },
];

function buildPalette(h, scheme, mood, compHues) {
  const nearest = (x) => (compHues.length ? Math.min(...compHues.map((c) => hueDistance(c, x))) : 180);
  const accentHues = scheme.offsets.map((o) => mod360(h + o)).sort((a, b) => nearest(b) - nearest(a));

  let fallback = null;
  for (const ah of accentHues) {
    for (const guard of [false, true]) {
      // guard = second try: push neutrals away from cream / black.
      const warm = h >= 40 && h <= 115;
      const neutralHue = guard || warm ? 255 : h;
      const darkC = guard ? 0.06 : 0.035;
      const darkL = guard ? 0.27 : 0.2;
      const lightC = guard ? 0.006 : 0.011;
      const dark = hexFrom(darkL, darkC, neutralHue);
      const light = hexFrom(mood.dark ? 0.96 : 0.972, lightC, neutralHue);
      const ink = mood.dark ? light : dark;
      const paper = mood.dark ? dark : light;
      const primary = pickLead(h, mood.chroma, ink, paper, 4.5);
      const accent = pickLead(ah, mood.chroma, ink, paper, 3);
      const tint = mood.dark ? hexFrom(0.32, 0.05, h) : hexFrom(0.92, 0.04, h);
      const neutral = hexFrom(0.62, 0.02, ah);
      const s = scheme.shares;
      const entries = [
        ['ink', ink, s.ink, 'Text and fine detail.'],
        ['paper', paper, s.paper, 'Background: most of what people see.'],
        ['primary', primary, s.primary, `The owned colour, ${hueFamily(h)} at ${Math.round(h)}°.`],
        ['accent', accent, s.accent, 'Small doses only: one highlight per layout.'],
        ['support', tint, s.tint, 'Quiet tint of the primary for panels and fills.'],
        ...(s.neutral ? [['support', neutral, s.neutral, 'Neutral for rules and secondary text.']] : []),
      ];
      const used = new Set();
      const palette = entries.map(([role, hex, share, note]) => {
        let name = nameOf(hex, role);
        if (used.has(name)) name = `${name} ${oklchOf(hex).l > 0.6 ? 'Light' : 'Deep'}`;
        used.add(name);
        return { name, hex, role, share, note };
      });
      fallback ??= palette;
      if (defaultPaletteHits(palette).length === 0) return { palette, accentHue: ah };
    }
  }
  return { palette: fallback, accentHue: accentHues[0] };
}

function inGap(h, gap) {
  if (gap.width >= 360) return true;
  return mod360(h - gap.from) <= gap.width;
}

/**
 * proposePalettes({competitors, mood?, count=3}) → [{palette: Colour[], why, name, primaryHue, gap}]
 * competitors: hexes or [{name, colours}]. The first primary sits at the centre of the widest
 * free gap; the next ones take the remaining free space, staying in that gap while it has room.
 */
export function proposePalettes({ competitors = [], mood, count = 3 } = {}) {
  const analysis = analyseCompetitors(competitors);
  const compHues = flattenHexes(competitors).map(oklchOf).filter((c) => c.c >= GREY_CHROMA).map((c) => c.h);
  const m = readMood(mood);
  const widest = analysis.gaps[0];
  const chosen = [];
  const free = (x) => Math.min(...[...compHues, ...chosen].map((c) => hueDistance(c, x)), 180);

  const out = [];
  for (let i = 0; i < count; i++) {
    let h;
    if (i === 0) {
      h = mod360(widest.from + widest.width / 2);
    } else {
      let bestIn = null;
      let bestAny = null;
      for (let x = 0; x < 360; x++) {
        const f = free(x);
        if (!bestAny || f > bestAny.f) bestAny = { x, f };
        if (inGap(x, widest) && (!bestIn || f > bestIn.f)) bestIn = { x, f };
      }
      h = bestIn && bestIn.f >= 30 ? bestIn.x : bestAny.x;
    }
    chosen.push(h);
    const scheme = SCHEMES[i % SCHEMES.length];
    const { palette } = buildPalette(h, scheme, m, compHues);
    const primary = palette.find((p) => p.role === 'primary');
    const accent = palette.find((p) => p.role === 'accent');
    const ink = palette.find((p) => p.role === 'ink');
    const paper = palette.find((p) => p.role === 'paper');
    const realHue = oklchOf(primary.hex).h;
    const gap = analysis.gaps.find((g) => inGap(realHue, g)) ?? widest;
    const dist = compHues.length ? Math.round(Math.min(...compHues.map((c) => hueDistance(c, realHue)))) : null;
    const onPaper = contrast(primary.hex, paper.hex);
    const onInk = contrast(primary.hex, ink.hex);
    const why = [
      compHues.length
        ? `${primary.name} sits at ${Math.round(realHue)}° in ${gap === widest ? 'the widest' : 'a'} free stretch (${Math.round(gap.from)}°→${Math.round(gap.to)}°, ${Math.round(gap.width)}° wide), ${dist}° from the nearest competitor colour.`
        : `No competitor colour claims a hue, so the whole circle is free; ${primary.name} sits at ${Math.round(realHue)}°.`,
      `With ${scheme.label} (${accent.name}).`,
      `Text pairs: ink on paper ${contrast(ink.hex, paper.hex)}:1; primary ${onPaper >= onInk ? `on paper ${onPaper}` : `with ink ${onInk}`}:1.`,
      mood ? `Mood "${mood}": ${m.dark ? 'dark ground, ' : ''}${m.chroma < 0.8 ? 'softened chroma' : m.chroma === 1 ? 'full chroma' : 'standard chroma'}.` : '',
    ].filter(Boolean).join(' ');
    out.push({ name: `${primary.name} + ${accent.name}`, palette, why, primaryHue: round(realHue), gap });
  }
  return out;
}

/** Contrast table for the pairs people actually set text in. */
export function contrastTable(palette) {
  const by = (role) => palette.find((p) => p.role === role);
  const pairs = [['ink', 'paper'], ['primary', 'paper'], ['primary', 'ink'], ['accent', 'paper'], ['accent', 'ink'], ['paper', 'primary'], ['ink', 'primary']];
  const seen = new Set();
  return pairs.flatMap(([a, b]) => {
    const key = [a, b].sort().join('/');
    if (seen.has(key) || !by(a) || !by(b)) return [];
    seen.add(key);
    const ratio = contrast(by(a).hex, by(b).hex);
    const level = ratio >= 7 ? 'AAA' : ratio >= 4.5 ? 'AA' : ratio >= 3 ? 'large text only' : 'not for text';
    return [{ pair: `${a} / ${b}`, colours: [by(a).hex, by(b).hex], ratio, level }];
  });
}
