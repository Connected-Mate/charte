// The quality gates of the method. checkBrand(spec) measures; it never fixes.
//   contrast of every text pair in use · favicon legible at 16px · fonts are OFL ·
//   symbol meaning is concrete · sentence uses only the facts given · default-brand detector.
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import sharp from 'sharp';
import { converter, wcagContrast } from 'culori';

const toOklch = converter('oklch');
const CATALOG = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'fonts', 'catalog.json');
const round = (n, d = 2) => Math.round(n * 10 ** d) / 10 ** d;
const norm = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

// ───────────────────────── contrast ─────────────────────────

/** Every text pair the board, the book and the tokens put on screen, with its WCAG ratio and its floor. */
export function contrastPairs(spec) {
  const by = (role) => spec.palette.filter((c) => c.role === role);
  const ink = by('ink')[0];
  const paper = by('paper')[0];
  const pairs = [];
  const add = (use, fg, bg, min) => pairs.push({ use, fg: fg.hex, bg: bg.hex, ratio: round(wcagContrast(fg.hex, bg.hex)), min, ok: wcagContrast(fg.hex, bg.hex) >= min });
  // A coloured block needs one readable text colour on it: the better of ink and paper is the one in use.
  const bestOn = (use, bg, min) => {
    const options = [ink, paper].filter(Boolean);
    if (!options.length) return;
    const fg = options.reduce((a, b) => (wcagContrast(a.hex, bg.hex) >= wcagContrast(b.hex, bg.hex) ? a : b));
    add(`${use} (${fg.role} on ${bg.name})`, fg, bg, min);
  };
  if (ink && paper) add('body text (ink on paper)', ink, paper, 4.5);
  for (const c of by('primary')) {
    if (paper) add(`logo and headings (${c.name} on paper)`, c, paper, 3);
    bestOn('text on primary block', c, 4.5);
  }
  for (const c of by('accent')) bestOn('text on accent block', c, 4.5);
  for (const c of by('support')) bestOn('text on support block', c, 4.5);
  return { pairs, missing: [!ink && 'ink', !paper && 'paper'].filter(Boolean) };
}

function checkContrast(spec) {
  const { pairs, missing } = contrastPairs(spec);
  const bad = pairs.filter((p) => !p.ok);
  const ok = missing.length === 0 && bad.length === 0;
  const list = (ps) => ps.map((p) => `${p.use} ${p.fg}/${p.bg} = ${p.ratio}:1 (needs ${p.min}:1)`).join('; ');
  const detail = missing.length
    ? `The palette has no ${missing.join(' and no ')} colour: text contrast cannot be guaranteed.`
    : ok
      ? `All ${pairs.length} text pairs pass: ${list(pairs)}.`
      : `${bad.length} of ${pairs.length} text pairs fail: ${list(bad)}.` +
        (bad.some((p) => p.use.startsWith('logo and headings'))
          ? ' A light primary cannot carry the logo on light paper: either use a dark paper, or set the logo in ink and keep the primary for blocks behind it.'
          : '');
  return { id: 'contrast', ok, detail, pairs };
}

// ───────────────────────── favicon 16px ─────────────────────────

async function inkMap(svg, size, svgToPng) {
  const png = await svgToPng(svg, size);
  const { data } = await sharp(png).flatten({ background: '#ffffff' }).greyscale().raw().toBuffer({ resolveWithObject: true });
  return data; // one byte per pixel, 0 = ink, 255 = paper
}

// Connected regions of a boolean grid (8-neighbour for ink, so a diagonal stays one piece).
function regions(mask, size, minArea = 1, diagonal = true) {
  const seen = new Uint8Array(mask.length);
  const out = [];
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i] || seen[i]) continue;
    let area = 0, border = false;
    const stack = [i];
    seen[i] = 1;
    while (stack.length) {
      const p = stack.pop();
      area++;
      const x = p % size, y = (p - x) / size;
      if (x === 0 || y === 0 || x === size - 1 || y === size - 1) border = true;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if ((!dx && !dy) || (!diagonal && dx && dy)) continue;
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
        const q = ny * size + nx;
        if (mask[q] && !seen[q]) { seen[q] = 1; stack.push(q); }
      }
    }
    if (area >= minArea) out.push({ area, border });
  }
  return out;
}

function erode(mask, size, passes) {
  let cur = mask;
  for (let n = 0; n < passes; n++) {
    const next = new Uint8Array(cur.length);
    for (let y = 1; y < size - 1; y++) for (let x = 1; x < size - 1; x++) {
      const p = y * size + x;
      next[p] = cur[p] && cur[p - 1] && cur[p + 1] && cur[p - size] && cur[p + size] ? 1 : 0;
    }
    cur = next;
  }
  return cur;
}

/** Draw the symbol in one colour at 16px and at 128px, and measure what survives the reduction. */
export async function measureFavicon(spec, geometry) {
  const { symbolToSvg, svgToPng } = geometry ?? (await import('./geometry.js'));
  const svg = symbolToSvg(spec, { size: 512, colour: '#000000', background: '#ffffff' });
  const BIG = 128;
  const small = await inkMap(svg, 16, svgToPng);
  const big = await inkMap(svg, BIG, svgToPng);

  const bigInk = Uint8Array.from(big, (v) => (v < 128 ? 1 : 0));
  const smallInk = Uint8Array.from(small, (v) => (v < 128 ? 1 : 0));
  const count = (m) => m.reduce((a, v) => a + v, 0);
  const holes = (ink, size, min) => regions(Uint8Array.from(ink, (v) => 1 - v), size, min, false).filter((r) => !r.border).length;

  const touched = small.reduce((a, v) => a + (v < 230 ? 1 : 0), 0); // any ink at all in the pixel
  const solid = small.reduce((a, v) => a + (v < 96 ? 1 : 0), 0); // pixels that are really dark
  const bigCount = count(bigInk);
  // Strokes thinner than ~2 grid units (of 24) disappear after this erosion: what is left is the solid mass.
  const massLeft = bigCount ? count(erode(bigInk, BIG, 5)) / bigCount : 0;
  return {
    coverage: round(count(smallInk) / 256, 3),
    coverageLarge: round(bigCount / (BIG * BIG), 3),
    solidPixels: solid,
    greyShare: touched ? round((touched - solid) / touched, 3) : 1,
    blobs: regions(smallInk, 16).length,
    blobsLarge: regions(bigInk, BIG, 48).length,
    holes: holes(smallInk, 16, 1),
    holesLarge: holes(bigInk, BIG, 48),
    massLeft: round(massLeft, 3),
  };
}

async function checkFavicon(spec, geometry) {
  let m;
  try {
    m = await measureFavicon(spec, geometry);
  } catch (err) {
    return { id: 'favicon-16', ok: false, detail: `The symbol could not be drawn at 16px: ${err.message}` };
  }
  const why = [];
  if (m.coverage < 0.1) why.push(`only ${Math.round(m.coverage * 100)}% of the 16px square is ink: it vanishes`);
  if (m.coverage > 0.92) why.push(`${Math.round(m.coverage * 100)}% of the 16px square is ink: it is a plain block`);
  if (m.solidPixels < 20 || m.greyShare > 0.6) why.push(`${Math.round(m.greyShare * 100)}% of its pixels are grey blur and only ${m.solidPixels} are solid: lines are too thin`);
  if (m.blobs < m.blobsLarge) why.push(`${m.blobsLarge} separate parts become ${m.blobs} at 16px: parts merge or disappear`);
  if (m.blobs > 5) why.push(`${m.blobs} separate specks at 16px: too many pieces`);
  if (m.holes < m.holesLarge) why.push(`${m.holesLarge} openings become ${m.holes} at 16px: the cut-outs fill in`);
  const ok = why.length === 0;
  const figures = `ink ${Math.round(m.coverage * 100)}%, ${m.blobs} part(s), ${m.holes} opening(s), ${m.solidPixels} solid pixels`;
  return { id: 'favicon-16', ok, detail: ok ? `Reads at 16px (${figures}).` : `Mush at 16px: ${why.join('; ')}. Simplify the symbol: fewer, thicker shapes.`, measures: m };
}

// ───────────────────────── fonts ─────────────────────────

export async function loadCatalog() {
  try {
    const raw = JSON.parse(await readFile(CATALOG, 'utf8'));
    return Array.isArray(raw) ? raw : raw.fonts ?? [];
  } catch {
    return [];
  }
}

function findFont(catalog, ref) {
  const key = norm(ref).replace(/[^a-z0-9]/g, '');
  return catalog.find((f) => [f.id, f.family].some((v) => norm(v).replace(/[^a-z0-9]/g, '') === key));
}

function fontStyle(catalog, ref) {
  const hit = findFont(catalog, ref)?.style;
  if (hit) return hit;
  const k = norm(ref);
  if (/mono/.test(k)) return 'mono';
  if (/sans|grotesk|grotesque/.test(k)) return 'sans';
  if (/serif|fraunces|garamond|playfair|baskerville|caslon|didot|bodoni|times/.test(k)) return 'serif';
  return 'sans';
}

function checkFonts(spec, catalog) {
  const used = [
    ['wordmark', spec.wordmark?.font],
    ['display', spec.type?.display],
    ['text', spec.type?.text],
    ['detail', spec.type?.detail],
  ].filter(([, f]) => f);
  if (!catalog.length) return { id: 'font-licence', ok: false, detail: 'fonts/catalog.json is missing or empty: no font licence can be confirmed.' };
  const bad = [];
  for (const [use, ref] of used) {
    const f = findFont(catalog, ref);
    if (!f) bad.push(`${use} font "${ref}" is not in the catalog (pick one from list_fonts)`);
    else if (!/^OFL/i.test(f.licence ?? f.license ?? '')) bad.push(`${use} font "${ref}" is ${f.licence ?? f.license ?? 'unlicensed'}, not OFL`);
  }
  const names = [...new Set(used.map(([, f]) => f))].join(', ');
  return { id: 'font-licence', ok: bad.length === 0, detail: bad.length ? `${bad.join('; ')}.` : `All fonts are OFL (free for commercial use): ${names}.` };
}

// ───────────────────────── symbol meaning ─────────────────────────

const VAGUE = ['growth', 'connection', 'connections', 'connectivity', 'innovation', 'innovative', 'synergy', 'trust', 'quality', 'excellence', 'modern', 'modernity', 'dynamic', 'dynamism', 'future', 'journey', 'unity', 'harmony', 'balance', 'passion', 'community', 'values', 'energy', 'progress', 'forward', 'movement', 'strength', 'reliability', 'professionalism', 'elegance', 'sophistication', 'creativity', 'simplicity', 'authenticity', 'tradition', 'craftsmanship', 'care', 'vision', 'success', 'possibilities', 'potential', 'togetherness', 'warmth',
  'croissance', 'connexion', 'confiance', 'qualite', 'modernite', 'dynamisme', 'avenir', 'harmonie', 'equilibre', 'valeurs', 'energie', 'progres', 'mouvement', 'force', 'fiabilite', 'creativite', 'simplicite', 'authenticite', 'savoir-faire', 'reussite', 'chaleur', 'communaute'];
const ABSTRACT_VERBS = ['represents', 'represent', 'representing', 'symbolizes', 'symbolises', 'symbolizing', 'symbolising', 'evokes', 'evoking', 'embodies', 'embodying', 'conveys', 'conveying', 'reflects', 'reflecting', 'stands for', 'signifies', 'suggests',
  'represente', 'symbolise', 'evoque', 'incarne', 'reflete', 'traduit', 'exprime'];

const hasWord = (text, w) => new RegExp(`(^|[^a-z])${w.replace(/[-]/g, '\\-')}([^a-z]|$)`).test(text);

export function checkMeaning(spec) {
  const raw = String(spec.symbol?.meaning ?? '').trim();
  const text = norm(raw);
  const words = text.split(/\s+/).filter(Boolean);
  const vague = VAGUE.filter((w) => hasWord(text, w));
  const verbs = ABSTRACT_VERBS.filter((w) => hasWord(text, w));
  const why = [];
  if (words.length < 3) why.push('it does not say what the symbol is');
  if (words.length > 40 || /\n/.test(raw)) why.push('it is longer than one line you can say out loud');
  if (vague.length >= 2 || (vague.length >= 1 && verbs.length >= 1)) why.push(`it is made of words any brand could use (${[...verbs, ...vague].join(', ')})`);
  const ok = why.length === 0;
  return {
    id: 'symbol-meaning',
    ok,
    detail: ok ? `The symbol says one thing: "${raw}"` : `The meaning "${raw}" is vague: ${why.join('; ')}. Name the real thing it draws, from this business only.`,
  };
}

// ───────────────────────── sentence vs facts ─────────────────────────

const CLAIMS = ['best', 'finest', 'first', 'only', 'leading', 'leader', 'award-winning', 'awarded', 'oldest', 'largest', 'biggest', 'cheapest', 'fastest', 'organic', 'certified', 'handmade', 'hand-made', 'family-owned', 'family-run', 'sustainable', 'local', 'original', 'authentic', 'traditional', 'premium', 'world-class', 'unique', 'guaranteed', 'since', 'generations', 'generation', 'daily', 'fresh', 'homemade', 'artisanal', 'number one', 'no. 1', '#1',
  'meilleur', 'meilleure', 'premier', 'premiere', 'seul', 'seule', 'leader', 'plus ancien', 'plus grand', 'bio', 'certifie', 'fait main', 'familial', 'familiale', 'durable', 'authentique', 'traditionnel', 'traditionnelle', 'depuis', 'generations', 'artisanal', 'artisanale', 'maison', 'frais'];
const NUMBER_WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, twenty: 20, thirty: 30, forty: 40, fifty: 50, hundred: 100, thousand: 1000 };

function numbersIn(text) {
  const out = new Set();
  for (const m of norm(text).matchAll(/\d+(?:[.,\s]\d{3})*(?:[.,]\d+)?/g)) out.add(m[0].replace(/[\s,](?=\d{3}\b)/g, '').replace(',', '.').replace(/\.0+$/, ''));
  for (const [w, n] of Object.entries(NUMBER_WORDS)) if (hasWord(norm(text), w)) out.add(String(n));
  return out;
}

export function checkSentence(spec) {
  const sentence = String(spec.sentence ?? '').trim();
  const facts = spec.business?.facts ?? [];
  const source = [...facts, spec.business?.description ?? '', spec.business?.audience ?? '', spec.name ?? ''].join(' \n ');
  if (!sentence) return { id: 'sentence-facts', ok: false, detail: 'There is no sentence yet. Write it before drawing anything.' };
  if (!facts.length) return { id: 'sentence-facts', ok: false, detail: 'No facts were given, so the sentence cannot be checked. Ask the owner for facts true only for this business.' };

  const s = norm(sentence), src = norm(source);
  const known = numbersIn(source);
  const numbers = [...numbersIn(sentence)].filter((n) => !known.has(n));
  const claims = [...new Set(CLAIMS)].filter((w) => hasWord(s, w) && !hasWord(src, w));
  // Names of places, people or things (capitalised, not at the start) that the owner never mentioned.
  const names = [...new Set((sentence.replace(/^[^\p{L}]*\p{L}+/u, '').match(/(?<![.!?]\s)\b\p{Lu}[\p{L}'’-]{2,}/gu) ?? []))].filter((w) => !src.includes(norm(w)));
  const absent = [
    ...numbers.map((n) => `number ${n}`),
    ...claims.map((c) => `claim "${c}"`),
    ...names.map((n) => `name "${n}"`),
  ];
  const ok = absent.length === 0;
  return {
    id: 'sentence-facts',
    ok,
    detail: ok ? 'The sentence states nothing beyond the facts given.' : `The sentence states things the owner did not give: ${absent.join(', ')}. Remove them or ask the owner to confirm.`,
  };
}

// ───────────────────────── default-brand detector ─────────────────────────

const lch = (hex) => { const c = toOklch(hex); return { l: c.l, c: c.c ?? 0, h: c.h ?? 0 }; };
const between = (v, a, b) => v >= a && v <= b;
const isCream = (hex) => { const c = lch(hex); return c.l >= 0.9 && between(c.c, 0.012, 0.08) && between(c.h, 50, 115); };
const isTerracotta = (hex) => { const c = lch(hex); return between(c.l, 0.42, 0.74) && between(c.c, 0.06, 0.2) && between(c.h, 22, 66); };
const isGold = (hex) => { const c = lch(hex); return between(c.l, 0.58, 0.88) && between(c.c, 0.05, 0.17) && between(c.h, 68, 108); };
const isBlack = (hex) => { const c = lch(hex); return c.l <= 0.24 && c.c <= 0.04; };
const isPurpleBlue = (hex) => { const c = lch(hex); return c.c >= 0.09 && between(c.h, 235, 325); };

function shapeFacts(spec) {
  const g = spec.symbol?.grid ?? 24;
  const shapes = (spec.symbol?.shapes ?? []).map((s) => ({ op: 'add', fill: 'primary', ...s }));
  const adds = shapes.filter((s) => s.op !== 'subtract');
  const isThin = (s) => (s.type === 'arc' && s.width <= g / 10) || (s.type === 'rect' && Math.min(s.w, s.h) <= g / 12);
  const round_ = (s) => s.type === 'circle' || (s.type === 'rect' && (s.rx ?? 0) >= 0.4 * Math.min(s.w, s.h));
  const first = shapes[0];
  const container = first?.type === 'circle' && first.r >= g * 0.4 && Math.abs(first.cx - g / 2) <= g * 0.1 && Math.abs(first.cy - g / 2) <= g * 0.1;
  const paper = spec.palette.find((c) => c.role === 'paper')?.hex?.toLowerCase();
  // A glyph sits wholly inside the circle; a cut that runs across it (a slice, a notch at the edge) is not a glyph.
  const sits = (s) => {
    if (!container) return false;
    let pts;
    if (s.type === 'circle' || s.type === 'arc') { const r = s.type === 'arc' ? s.r + s.width / 2 : s.r; pts = [[s.cx - r, s.cy], [s.cx + r, s.cy], [s.cx, s.cy - r], [s.cx, s.cy + r]]; }
    else if (s.type === 'rect') pts = [[s.x, s.y], [s.x + s.w, s.y], [s.x, s.y + s.h], [s.x + s.w, s.y + s.h]];
    else if (s.type === 'polygon') pts = s.points;
    else { const n = (String(s.d).match(/-?\d*\.?\d+/g) ?? []).map(Number); return n.length > 0 && Math.min(...n) >= 0 && Math.max(...n) <= Math.max(first.cx, first.cy) + first.r; }
    return pts.every(([x, y]) => Math.hypot(x - first.cx, y - first.cy) <= first.r * 1.02);
  };
  const inner = shapes.slice(1);
  const innerContrasts = inner.length > 0 && inner.every((s) => sits(s) && (s.op === 'subtract' || s.fill === 'paper' || String(s.fill).toLowerCase() === paper));
  return {
    count: shapes.length,
    thinShare: adds.length ? adds.filter(isThin).length / adds.length : 0,
    allRound: shapes.length > 0 && shapes.length <= 3 && shapes.every((s) => s.op !== 'subtract' && round_(s)),
    container,
    singleInner: container && inner.length === 1 && sits(inner[0]),
    innerContrasts: container && innerContrasts,
  };
}

/** Score the brand against the four defaults. Three shared features with one of them = start again. */
export function scoreDefaults(spec, { catalog = [], favicon } = {}) {
  const hexes = spec.palette.map((c) => c.hex);
  const role = (r) => spec.palette.filter((c) => c.role === r).map((c) => c.hex);
  const wm = spec.wordmark ?? {};
  const text = String(wm.text ?? '');
  const letters = text.replace(/[^\p{L}]/gu, '');
  const lower = wm.case === 'lower' || (wm.case !== 'upper' && letters !== '' && letters === letters.toLowerCase());
  const upper = wm.case === 'upper' || (wm.case !== 'lower' && letters.length > 1 && letters === letters.toUpperCase());
  const style = fontStyle(catalog, wm.font);
  const sh = shapeFacts(spec);
  const meaning = norm(spec.symbol?.meaning);
  const lineIcon = sh.thinShare >= 0.5 || (favicon ? favicon.massLeft < 0.25 && favicon.coverageLarge < 0.3 : false);
  const stops = spec.world?.gradient?.stops ?? [];
  const gradientPB = stops.length >= 2 && stops.filter(isPurpleBlue).length >= 2;
  const palettePB = [...role('primary'), ...role('accent')].filter(isPurpleBlue).length >= 2;
  const blackShare = spec.palette.filter((c) => isBlack(c.hex)).reduce((a, c) => a + (c.share ?? 0), 0);
  const blackLeads = [...role('paper'), ...role('primary')].some(isBlack) || blackShare >= 40;

  const feats = {
    artisan: [
      [role('paper').some(isCream) || hexes.filter(isCream).length > 0, 'cream background'],
      [hexes.some(isTerracotta), 'terracotta / warm earth colour'],
      [style === 'serif', 'name set in a serif'],
      [lineIcon, 'thin line icon'],
    ],
    startup: [
      [gradientPB || palettePB, 'purple-to-blue colours'],
      [lower, 'lowercase name'],
      [style === 'sans' && (wm.weight ?? 500) >= 500 && lower, 'rounded friendly sans name'],
      [sh.allRound, 'soft blob symbol'],
      [stops.length >= 2 && gradientPB, 'gradient as the brand world'],
    ],
    monogram: [
      [sh.container, 'symbol held in a circle'],
      [sh.singleInner, 'one single shape inside it'],
      [/\b(letter|initial|initials|monogram|lettre|initiale|initiales|monogramme)\b/.test(meaning), 'the symbol is the initial of the name'],
      [sh.innerContrasts, 'inner shape knocked out of the circle'],
    ],
    luxury: [
      [blackLeads, 'black as the main colour'],
      [hexes.some(isGold), 'gold'],
      [upper, 'name in capitals'],
      [(wm.tracking ?? 0) >= 80, 'widely spaced letters'],
      [(wm.weight ?? 500) <= 400 && upper, 'thin letters'],
    ],
  };
  return Object.entries(feats).map(([archetype, list]) => {
    const matched = list.filter(([hit]) => hit).map(([, label]) => label);
    return { archetype, score: matched.length, of: list.length, matched, hit: matched.length >= 3 };
  });
}

function checkDefaults(spec, ctx) {
  const scores = scoreDefaults(spec, ctx);
  const hits = scores.filter((s) => s.hit);
  const line = (s) => `${s.archetype} ${s.score}/${s.of}${s.matched.length ? ` (${s.matched.join(', ')})` : ''}`;
  const ok = hits.length === 0;
  return {
    id: 'default-brand',
    ok,
    detail: ok
      ? `Not a default brand: ${scores.map(line).join('; ')}.`
      : `This is the default ${hits.map((s) => s.archetype).join(' and ')} brand: ${hits.map(line).join('; ')}. Go back to the sentence: what can only this business say? Then redo colour, type and symbol from it.`,
    scores,
  };
}

// ───────────────────────── all gates ─────────────────────────

/**
 * Run every gate on a brand spec.
 * @param spec  a parsed BrandSpec
 * @param deps  optional overrides (tests): { geometry: {symbolToSvg, svgToPng}, catalog: [] }
 * @returns {Promise<{pass: boolean, items: {id, ok, detail}[]}>}
 */
export async function checkBrand(spec, deps = {}) {
  const catalog = deps.catalog ?? (await loadCatalog());
  const favicon = await checkFavicon(spec, deps.geometry);
  const items = [
    checkSentence(spec),
    checkMeaning(spec),
    checkContrast(spec),
    favicon,
    checkFonts(spec, catalog),
    checkDefaults(spec, { catalog, favicon: favicon.measures }),
  ];
  return { pass: items.every((i) => i.ok), items };
}
