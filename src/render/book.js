// The brand book: a 15-page guidelines PDF (16:10 landscape) with the bones of a classic
// graphics standards manual. Text stays text, logos stay vectors; only the gradient and the
// treated photographs are bitmaps. Also writes book/page-01..15.png and a contact sheet.
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { PDFDocument } from 'pdf-lib';

export const PAGE = { w: 1440, h: 900 };
export const PAGE_COUNT = 15;

// The real modules, loaded on first use. Tests may pass their own through `options.deps`.
async function loadDeps(over = {}) {
  const [geometry, wordmark, world, colour, browser] = await Promise.all([
    over.geometry ?? import('../lib/geometry.js'),
    over.wordmark ?? import('../lib/wordmark.js'),
    over.world ?? import('../lib/world.js'),
    over.colour ?? import('../lib/colour.js'),
    over.browser ?? import('./browser.js'),
  ]);
  return { geometry, wordmark, world, colour, browser };
}

const STRINGS = {
  en: {
    guidelines: 'Brand guidelines', guidelines2: ['Brand', 'guidelines'], version: 'Version 1.0',
    idea: 'The idea', ideaNote: 'Everything in this book comes from one sentence. When a choice is unclear, go back to it.',
    onlyHere: 'True only here', direction: 'Direction', audience: 'For',
    logo: 'The logo', logoText: 'The logo is the symbol and the name set together. Use the horizontal version first; the stacked version when the space is square or tall. The symbol may stand alone once the name is known.',
    logoText2: 'Always reproduce the logo from the supplied vector files. Never redraw it, never retype the name.',
    horizontal: 'Horizontal', stacked: 'Stacked', symbol: 'Symbol', wordmark: 'Wordmark', inverse: 'Inverse',
    construction: 'Construction', constructionText: (g) => `The symbol is drawn on a square grid of ${g} × ${g} units. Solid outlines are shapes that add; dashed outlines are shapes that cut away. Nothing is drawn by eye.`,
    shapes: 'Shapes, in drawing order', adds: 'adds', cuts: 'cuts', name: 'The name', font: 'Typeface', weight: 'Weight', tracking: 'Tracking', kase: 'Case', tweak: 'Redrawn letter',
    cases: { 'as-is': 'As written', lower: 'Lowercase', upper: 'Capitals' },
    tweaks: { cut: 'cut', extend: 'extended', 'swap-symbol': 'replaced by the symbol', notch: 'notched', join: 'joined to its neighbour' },
    clear: 'Clear space and minimum size', clearText: 'Keep an empty margin of x on every side of the logo, where x is the height of the capitals in the name. No text, edge or image enters it.',
    minText: (px) => `The logo is never set smaller than ${px} px high. Below that, use the symbol alone, down to 16 px.`,
    clearCap: 'Clear space: x = the height of the capitals', scaleCap: 'Logo scaling', favCap: 'Favicon, 16 px, real size and enlarged ×10', minimum: 'minimum',
    misuse: 'Misuse', misuseText: 'The logo is one fixed drawing. These are the changes people make most often. None is allowed.',
    dont: ['Do not stretch or squeeze', 'Do not tilt', 'Do not recolour outside the palette', 'Do not place on a background without contrast', 'Do not add shadows or effects', 'Do not retype the name'],
    meaning: 'What the symbol means', meaningText: 'The symbol says one thing, and it can be said out loud.', steps: 'How it is drawn',
    colour: 'Colour', colourText: 'These are the only colours of the brand. Each has one job. Use the values below exactly; do not tint, shade or add to them.',
    roles: { ink: 'Ink', paper: 'Paper', primary: 'Primary', accent: 'Accent', support: 'Support' },
    proportions: 'Proportions and contrast', proportionsText: 'How much of each colour, seen across everything the brand makes. The bar is the recipe: a layout that looks like it is on brand.',
    contrastText: 'Text is only set in the pairs shown here. The ratio is the WCAG contrast; 4.5 : 1 is the floor for reading text.',
    on: 'on', never: 'Never for text', largeOnly: 'large text only', noPairs: 'No pair in this palette reaches 4.5 : 1.',
    type: 'Typography', typeText: 'Each typeface has one voice. Do not add others.', display: 'Display', text: 'Text', detail: 'Detail',
    displayUse: 'Headlines, the name, short lines.', textUse: 'Reading text and everything practical.', detailUse: 'Labels, numbers, small print.',
    headline: 'Headline', subhead: 'Subhead', body: 'Body', label: 'Label',
    world: 'Brand world', worldText: 'What surrounds the logo: surfaces made from the palette and the symbol. They carry the brand where the logo is absent.',
    gradient: 'Gradient', grain: 'grain', pattern: 'Pattern', patternKinds: { repeat: 'the symbol, repeated', scatter: 'the symbol, scattered', stripe: 'stripes from the palette', crop: 'the symbol, cropped large' },
    imagery: 'Imagery', imageryText: 'Photographs are the owner\'s own, never stock. Each one is redrawn in brand colours so that any picture belongs to the brand.',
    treatments: { duotone: 'Duotone: two palette colours, dark to light', tritone: 'Tritone: three palette colours, dark to light', riso: 'Riso: two inks printed as a fine dot screen, paper showing through', screenprint: 'Screenprint: a few flat palette colours with crisp edges', blocks: 'Blocks: a quiet picture with flat palette colour blocks on a grid', none: 'Untreated: shown as taken' },
    original: 'As taken', treated: 'Treated', noPhotos: 'No photograph was supplied. Until then, the gradient and the pattern stand in for pictures.',
    use: 'Brand in use', useText: 'The pieces together, on the things people hold, read and walk past.',
    apps: { bag: 'Bag', cup: 'Cup', sign: 'Sign', app: 'App', van: 'Van', social: 'Social post', card: 'Card', poster: 'Poster', tote: 'Tote bag', packaging: 'Packaging' },
    close: 'In the kit', kit: ['logo/ — symbol, wordmark, lockups (SVG, PNG, inverse)', 'favicon-16.png', 'tokens.css, tokens.json — colours and type', 'world/ — gradient, pattern, treated pictures', 'board.png, book.pdf'],
  },
  fr: {
    guidelines: 'Charte graphique', guidelines2: ['Charte', 'graphique'], version: 'Version 1.0',
    idea: 'L\'idée', ideaNote: 'Tout ce livre vient d\'une seule phrase. Quand un choix n\'est pas clair, on y revient.',
    onlyHere: 'Vrai seulement ici', direction: 'Direction', audience: 'Pour',
    logo: 'Le logo', logoText: 'Le logo, c\'est le symbole et le nom posés ensemble. On utilise d\'abord la version horizontale ; la version empilée quand l\'espace est carré ou haut. Le symbole peut vivre seul une fois le nom connu.',
    logoText2: 'Le logo se reproduit toujours depuis les fichiers vectoriels fournis. On ne le redessine pas, on ne retape pas le nom.',
    horizontal: 'Horizontal', stacked: 'Empilé', symbol: 'Symbole', wordmark: 'Nom', inverse: 'Inversé',
    construction: 'Construction', constructionText: (g) => `Le symbole est tracé sur une grille carrée de ${g} × ${g} unités. Les contours pleins sont les formes qui ajoutent ; les contours en pointillés, celles qui retirent. Rien n\'est tracé à l\'œil.`,
    shapes: 'Formes, dans l\'ordre du tracé', adds: 'ajoute', cuts: 'retire', name: 'Le nom', font: 'Caractère', weight: 'Graisse', tracking: 'Approche', kase: 'Casse', tweak: 'Lettre redessinée',
    cases: { 'as-is': 'Comme écrit', lower: 'Minuscules', upper: 'Capitales' },
    tweaks: { cut: 'coupée', extend: 'prolongée', 'swap-symbol': 'remplacée par le symbole', notch: 'entaillée', join: 'liée à sa voisine' },
    clear: 'Zone de protection et taille minimale', clearText: 'On garde une marge vide de x de chaque côté du logo, x étant la hauteur des capitales du nom. Aucun texte, bord ou image n\'y entre.',
    minText: (px) => `Le logo ne descend jamais sous ${px} px de haut. En dessous, on utilise le symbole seul, jusqu\'à 16 px.`,
    clearCap: 'Zone de protection : x = la hauteur des capitales', scaleCap: 'Échelle du logo', favCap: 'Favicon, 16 px, taille réelle et agrandi ×10', minimum: 'minimum',
    misuse: 'Usages interdits', misuseText: 'Le logo est un dessin fixe. Voici les modifications les plus fréquentes. Aucune n\'est permise.',
    dont: ['Ne pas étirer ni écraser', 'Ne pas incliner', 'Ne pas recolorer hors palette', 'Ne pas poser sur un fond sans contraste', 'Ne pas ajouter d\'ombre ni d\'effet', 'Ne pas retaper le nom'],
    meaning: 'Ce que dit le symbole', meaningText: 'Le symbole dit une seule chose, et elle se dit à voix haute.', steps: 'Comment il se trace',
    colour: 'Couleur', colourText: 'Ce sont les seules couleurs de la marque. Chacune a un rôle. Les valeurs s\'utilisent telles quelles : on ne les éclaircit pas, on ne les fonce pas, on n\'en ajoute pas.',
    roles: { ink: 'Encre', paper: 'Papier', primary: 'Principale', accent: 'Accent', support: 'Soutien' },
    proportions: 'Proportions et contraste', proportionsText: 'La part de chaque couleur, sur tout ce que la marque produit. La barre est la recette : une mise en page qui lui ressemble est dans la marque.',
    contrastText: 'Le texte ne se compose que dans les couples montrés ici. Le chiffre est le contraste WCAG ; 4,5 : 1 est le minimum pour du texte à lire.',
    on: 'sur', never: 'Jamais pour du texte', largeOnly: 'grands textes seulement', noPairs: 'Aucun couple de cette palette n\'atteint 4,5 : 1.',
    type: 'Typographie', typeText: 'Chaque caractère a une voix. On n\'en ajoute pas d\'autre.', display: 'Titres', text: 'Texte', detail: 'Détail',
    displayUse: 'Titres, nom, phrases courtes.', textUse: 'Texte de lecture et tout ce qui est pratique.', detailUse: 'Étiquettes, chiffres, petites lignes.',
    headline: 'Titre', subhead: 'Sous-titre', body: 'Texte', label: 'Étiquette',
    world: 'Univers de marque', worldText: 'Ce qui entoure le logo : des surfaces faites avec la palette et le symbole. Elles portent la marque là où le logo est absent.',
    gradient: 'Dégradé', grain: 'grain', pattern: 'Motif', patternKinds: { repeat: 'le symbole, répété', scatter: 'le symbole, dispersé', stripe: 'des bandes de la palette', crop: 'le symbole, recadré en grand' },
    imagery: 'Images', imageryText: 'Les photographies sont celles du propriétaire, jamais des images de banque. Chacune est redessinée aux couleurs de la marque : n\'importe quelle photo lui appartient alors.',
    treatments: { duotone: 'Bichromie : deux couleurs de la palette, du sombre au clair', tritone: 'Trichromie : trois couleurs de la palette, du sombre au clair', riso: 'Riso : deux encres en trame fine, le papier apparaît', screenprint: 'Sérigraphie : quelques couleurs pleines de la palette, bords nets', blocks: 'Aplats : l\'image calme, avec des blocs de couleur de la palette posés sur une grille', none: 'Sans traitement : telle que prise' },
    original: 'Telle que prise', treated: 'Traitée', noPhotos: 'Aucune photographie n\'a été fournie. En attendant, le dégradé et le motif tiennent lieu d\'images.',
    use: 'La marque en usage', useText: 'Les pièces ensemble, sur ce que les gens tiennent, lisent et croisent.',
    apps: { bag: 'Sac', cup: 'Gobelet', sign: 'Enseigne', app: 'Application', van: 'Véhicule', social: 'Publication', card: 'Carte', poster: 'Affiche', tote: 'Sac en toile', packaging: 'Emballage' },
    close: 'Dans le kit', kit: ['logo/ — symbole, nom, logos (SVG, PNG, inversés)', 'favicon-16.png', 'tokens.css, tokens.json — couleurs et typographie', 'world/ — dégradé, motif, images traitées', 'board.png, book.pdf'],
  },
};

// French typography: a space before : ; ! ? » and after « must not break (no colon alone at the start of a line)
const frenchSpaces = (s) => s.replace(/ ([:;!?»])/g, '\u00a0$1').replace(/« /g, '«\u00a0');
const esc = (s) => frenchSpaces(String(s ?? '')).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const mix = (a, b, t) => {
  const A = rgb(a), B = rgb(b);
  return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('');
};
const pad2 = (n) => String(n).padStart(2, '0');
const jpegUri = async (buf, w) => {
  let img = sharp(buf);
  if (w) img = img.resize({ width: w, withoutEnlargement: true });
  return 'data:image/jpeg;base64,' + (await img.flatten({ background: '#ffffff' }).jpeg({ quality: 88, chromaSubsampling: '4:4:4' }).toBuffer()).toString('base64');
};

// An SVG string → the same drawing, sized by its box: no fixed width/height, viewBox kept.
function fit(svg) {
  let s = String(svg).replace(/<\?xml[^>]*\?>/, '').replace(/<!DOCTYPE[^>]*>/i, '').trim();
  const open = /<svg\b[^>]*>/.exec(s)?.[0];
  if (!open) return { svg: s, ar: 1, vb: null };
  const w = Number(/\swidth="([\d.]+)/.exec(open)?.[1]);
  const h = Number(/\sheight="([\d.]+)/.exec(open)?.[1]);
  const vb = /\sviewBox="([^"]+)"/.exec(open)?.[1]?.trim().split(/[\s,]+/).map(Number);
  let tag = open.replace(/\s(width|height)="[^"]*"/g, '');
  if (!vb && w && h) tag = tag.replace('<svg', `<svg viewBox="0 0 ${w} ${h}"`);
  const ar = vb ? vb[2] / vb[3] : w && h ? w / h : 1;
  return { svg: s.replace(open, tag), ar: ar > 0 && Number.isFinite(ar) ? ar : 1, vb: vb ?? (w && h ? [0, 0, w, h] : null) };
}
// The same drawing with `m` units cut off every side (lockups carry their clear space; most uses want the bare logo).
function inset(art, m) {
  if (!art.vb || !(m > 0) || art.vb[2] <= 2 * m || art.vb[3] <= 2 * m) return art;
  const vb = [art.vb[0] + m, art.vb[1] + m, art.vb[2] - 2 * m, art.vb[3] - 2 * m];
  return { svg: art.svg.replace(/(<svg\b[^>]*\sviewBox=")[^"]+"/, `$1${vb.join(' ')}"`), ar: vb[2] / vb[3], vb };
}
// A logo placed at a given height (or width); the box takes the drawing's own proportions.
function box(art, { h, w, style = '' } = {}) {
  const height = h ?? w / art.ar;
  const width = w ?? h * art.ar;
  return `<div class="lg" style="width:${width.toFixed(1)}px;height:${height.toFixed(1)}px;${style}">${art.svg}</div>`;
}

const CSS = (c, fonts) => `
${fonts.css}
*{box-sizing:border-box;margin:0;padding:0}
html,body{background:${c.paper};-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{font-family:"${fonts.text}",Helvetica,Arial,sans-serif;font-size:15px;line-height:1.45;color:${c.ink};font-kerning:normal;text-rendering:geometricPrecision}
.page{position:relative;width:${PAGE.w}px;height:${PAGE.h}px;overflow:hidden;background:${c.paper};break-after:page;page-break-after:always}
.page:last-child{break-after:auto;page-break-after:auto}
.lg svg{display:block;width:100%;height:100%;overflow:visible}
.d{font-family:"${fonts.display}",Helvetica,Arial,sans-serif}
.m{font-family:"${fonts.detail}",Helvetica,Arial,sans-serif}
.head{position:absolute;left:64px;right:64px;top:52px;display:grid;grid-template-columns:316px 1fr 1fr;column-gap:40px}
.head h2{font-family:"${fonts.display}",Helvetica,Arial,sans-serif;font-size:21px;line-height:1.2;font-weight:700;letter-spacing:-0.01em}
.head .no{font-family:"${fonts.detail}",Helvetica,Arial,sans-serif;font-size:12px;letter-spacing:.08em;opacity:.6;margin-bottom:8px}
.head p{max-width:420px}
.fig{position:absolute;left:64px;right:64px;top:196px;bottom:92px}
.rule{position:absolute;left:64px;right:64px;top:172px;height:1px;background:currentColor;opacity:.22}
.foot{position:absolute;left:64px;right:64px;bottom:36px;display:flex;align-items:center;justify-content:space-between;font-family:"${fonts.detail}",Helvetica,Arial,sans-serif;font-size:12px;letter-spacing:.04em}
.foot .l{display:flex;align-items:center;gap:10px}
.foot .l span+span{opacity:.6}
.panel{background:${c.tint};position:relative;overflow:hidden}
.c{display:flex;align-items:center;justify-content:center}
.cap{font-family:"${fonts.detail}",Helvetica,Arial,sans-serif;font-size:11.5px;letter-spacing:.07em;text-transform:uppercase;opacity:.7}
.abs{position:absolute}
.row{display:flex;gap:24px}
.col{display:flex;flex-direction:column;gap:24px}
.grow{flex:1;min-width:0;min-height:0}
img.fill{display:block;width:100%;height:100%;object-fit:cover}
table{border-collapse:collapse;width:100%;font-size:13px}
td{padding:6px 0;border-top:1px solid ${c.line};vertical-align:top}
td:first-child{opacity:.6;width:190px;padding-right:12px;white-space:nowrap}
`;

/** Build the 15 pages as HTML strings (each a `<section class="page">`), plus the shared CSS. */
export async function buildBook(spec, options = {}) {
  const deps = await loadDeps(options.deps);
  const { geometry, wordmark, world, colour, browser } = deps;
  const t = STRINGS[String(spec.business?.locale ?? 'en').toLowerCase().startsWith('fr') ? 'fr' : 'en'];
  const role = (r) => spec.palette.find((p) => p.role === r)?.hex;
  const ink = role('ink') ?? '#111111';
  const paper = role('paper') ?? '#ffffff';
  const primary = role('primary') ?? spec.palette[0].hex;
  const accent = role('accent') ?? role('support') ?? primary;
  const c = { ink, paper, primary, accent, tint: mix(paper, ink, 0.055), line: mix(paper, ink, 0.2) };
  const ratio = (a, b) => Number(colour.contrast(a, b));
  // The readable colour on a background: paper or ink, whichever contrasts more.
  const on = (bg) => (ratio(paper, bg) >= ratio(ink, bg) ? paper : ink);
  // Never assume ink is the dark one: a brand may have a dark paper and a light ink.
  const paperIsLight = ratio(paper, '#000000') >= ratio(ink, '#000000');
  const dark = paperIsLight ? ink : paper;
  const light = paperIsLight ? paper : ink;
  c.sheet = paperIsLight ? '#ffffff' : mix(paper, ink, 0.1); // a printed sheet lying on the paper colour

  // Fonts: css family = font id (browser.fontFaceCss); family names for display come from the catalog.
  const fid = (n) => (browser.fontId ? browser.fontId(n) : String(n).toLowerCase().replace(/\s+/g, '-'));
  const fonts = { display: fid(spec.type.display), text: fid(spec.type.text), detail: fid(spec.type.detail ?? spec.type.text) };
  fonts.css = browser.fontFaceCss ? browser.fontFaceCss([...new Set([fonts.display, fonts.text, fonts.detail])]) : '';
  let catalog = [];
  try { catalog = (await wordmark.listFonts()) ?? []; } catch { /* names fall back to the id */ }
  const family = (n) => catalog.find((f) => f.id === fid(n))?.family ?? String(n).replace(/-/g, ' ').replace(/\b[a-z]/g, (m) => m.toUpperCase());

  // Logos, always from the real vector modules.
  const sym = (o = {}) => fit(geometry.symbolToSvg(spec, { size: 512, ...o }));
  const wm0 = await wordmark.wordmarkToSvg(spec);
  const cap = Number(wm0.capHeight) || 0; // lockupSvg keeps one cap height of clear space on every side
  const word = async (o = {}) => fit((await wordmark.wordmarkToSvg(spec, o)).svg);
  const lockFull = async (layout = 'horizontal', o = {}) => fit(await wordmark.lockupSvg(spec, { layout, ...o }));
  const lock = async (layout = 'horizontal', o = {}) => inset(await lockFull(layout, o), cap);
  // The right logo for a background: full colour on paper, one colour elsewhere.
  const isPaper = (bg) => bg.toLowerCase() === paper.toLowerCase() || bg.toLowerCase() === c.tint.toLowerCase();
  const lockOn = (bg, layout) => lock(layout, isPaper(bg) ? {} : { colour: on(bg) });
  const symOn = (bg) => sym(isPaper(bg) ? {} : { colour: on(bg) });

  const L = {
    h: await lock('horizontal'), s: await lock('stacked'), w: await word(), sym: sym(),
    hInv: await lock('horizontal', { colour: on(primary) }), sInv: await lock('stacked', { colour: on(ink) }),
    symInv: sym({ colour: on(primary) }),
  };

  // Bitmaps of the brand world (the only raster parts of the book).
  let gradient = null;
  if (spec.world?.gradient) {
    try { gradient = await jpegUri(await world.gradientPng(spec, { w: PAGE.w, h: PAGE.h })); } catch { gradient = null; }
  }
  let pattern = null;
  try { pattern = fit(await world.patternSvg(spec, { w: 800, h: 600 })); } catch { pattern = null; }
  const photos = [];
  for (const img of (spec.world?.images ?? []).slice(0, 3)) {
    try {
      photos.push({
        treated: await jpegUri(await world.treatImage(spec, img, { w: 900, h: 1100 })),
        original: await jpegUri(await sharp(img).rotate().resize(360, 440, { fit: 'cover' }).toBuffer()),
      });
    } catch { /* an unreadable picture is left out */ }
  }
  const gradientBg = gradient ? `background:url(${gradient}) center/cover` : `background:${primary}`;
  const gradientMid = spec.world?.gradient ? spec.world.gradient.stops[Math.floor(spec.world.gradient.stops.length / 2)] : primary;

  const foot = (n, col = ink) => `<div class="foot" style="color:${col}"><div class="l">${box(sym({ colour: col }), { h: 16 })}<span>${esc(spec.name)}</span><span>${esc(t.guidelines)}</span></div><div>${pad2(n)} / ${PAGE_COUNT}</div></div>`;
  const page = (n, title, cols, fig) => `<section class="page"><div class="head"><div><div class="no">${pad2(n)}</div><h2>${esc(title)}</h2></div>${cols.map((p) => `<p>${esc(p)}</p>`).join('')}</div><div class="rule"></div><div class="fig">${fig}</div>${foot(n)}</section>`;
  const pages = [];

  // 01 — Cover
  {
    const col = on(gradient ? gradientMid : primary);
    const now = new Intl.DateTimeFormat(t === STRINGS.fr ? 'fr-FR' : 'en-GB', { month: 'long', year: 'numeric' }).format(options.date ?? new Date());
    pages.push(`<section class="page" style="${gradientBg};color:${col}">
      <div class="abs" style="right:-150px;top:70px">${box(sym({ colour: col }), { h: 760 })}</div>
      <div class="abs" style="left:64px;top:56px">${box(await lock('horizontal', { colour: col }), { h: 40 })}</div>
      <h1 class="d abs" style="left:60px;bottom:104px;font-size:148px;line-height:.94;font-weight:500;letter-spacing:-0.035em">${t.guidelines2.map(esc).join('<br>')}</h1>
      <div class="foot" style="color:${col}"><div class="l"><span>${esc(spec.name)}</span><span>${esc(t.version)} · ${esc(now)}</span></div><div>${pad2(1)} / ${PAGE_COUNT}</div></div>
    </section>`);
  }

  // 02 — The idea
  {
    const n = spec.sentence.length;
    const size = n < 60 ? 112 : n < 110 ? 88 : n < 170 ? 66 : n < 240 ? 52 : 40;
    const facts = (spec.business?.facts ?? []).filter((f) => !/^\[placeholder\]/i.test(f)).slice(0, 3);
    const cols = [];
    if (facts.length) cols.push(`<div class="grow"><div class="cap" style="margin-bottom:10px">${esc(t.onlyHere)}</div>${facts.map((f) => `<p style="padding:8px 0;border-top:1px solid ${c.line}">${esc(f)}</p>`).join('')}</div>`);
    if (spec.direction) cols.push(`<div class="grow"><div class="cap" style="margin-bottom:10px">${esc(t.direction)}</div><p class="d" style="font-size:22px;line-height:1.2;font-weight:700;margin-bottom:8px">${esc(spec.direction.title)}</p><p>${esc(spec.direction.rationale)}</p></div>`);
    if (spec.business?.audience) cols.push(`<div class="grow"><div class="cap" style="margin-bottom:10px">${esc(t.audience)}</div><p>${esc(spec.business.audience)}</p></div>`);
    pages.push(page(2, t.idea, [t.ideaNote], `<div class="col" style="height:100%;justify-content:space-between">
      <p class="d" style="font-size:${size}px;line-height:1.04;font-weight:500;letter-spacing:-0.03em;max-width:1240px;text-wrap:balance">${esc(spec.sentence)}</p>
      <div class="row" style="gap:40px;max-height:230px;overflow:hidden">${cols.join('')}</div></div>`));
  }

  // 03 — The logo
  {
    const small = [
      [t.stacked, box(L.s, { h: 104 }), c.tint, ink],
      [t.symbol, box(L.sym, { h: 84 }), c.tint, ink],
      [t.wordmark, box(L.w, L.w.ar > 5 ? { w: 220 } : { h: 44 }), c.tint, ink],
      [`${t.horizontal}, ${t.inverse.toLowerCase()}`, box(L.hInv, L.hInv.ar > 5 ? { w: 230 } : { h: 50 }), primary, on(primary)],
      [`${t.stacked}, ${t.inverse.toLowerCase()}`, box(L.sInv, { h: 104 }), ink, on(ink)],
    ];
    pages.push(page(3, t.logo, [t.logoText, t.logoText2], `<div class="col" style="height:100%;gap:20px">
      <div class="panel c grow"><div class="cap abs" style="left:20px;top:16px">${esc(t.horizontal)}</div>${box(L.h, L.h.ar > 4.6 ? { w: 780 } : { h: 170 })}</div>
      <div class="row" style="height:200px;gap:20px">${small.map(([cap, art, bg, col]) => `<div class="panel c grow" style="background:${bg};color:${col}"><div class="cap abs" style="left:16px;top:12px">${esc(cap)}</div>${art}</div>`).join('')}</div></div>`));
  }

  // 04 — Construction
  {
    const grid = spec.symbol.grid ?? 24;
    const describe = (s) => {
      const f = (v) => +Number(v).toFixed(2);
      if (s.type === 'circle') return `cx ${f(s.cx)} · cy ${f(s.cy)} · r ${f(s.r)}`;
      if (s.type === 'rect') return `x ${f(s.x)} · y ${f(s.y)} · ${f(s.w)} × ${f(s.h)}${s.rx ? ` · r ${f(s.rx)}` : ''}`;
      if (s.type === 'arc') return `cx ${f(s.cx)} · cy ${f(s.cy)} · r ${f(s.r)} · ${f(s.start)}°→${f(s.end)}° · ${f(s.width)}`;
      if (s.type === 'polygon') return s.points.map((p) => p.map(f).join(',')).join('  ');
      return String(s.d).slice(0, 60);
    };
    const shapes = spec.symbol.shapes.slice(0, 7);
    const wm = spec.wordmark;
    const shown = wm.case === 'upper' ? wm.text.toUpperCase() : wm.case === 'lower' ? wm.text.toLowerCase() : wm.text;
    const rows = [[t.font, family(wm.font)], [t.weight, wm.weight], [t.tracking, `${wm.tracking} / 1000 em`], [t.kase, t.cases[wm.case] ?? wm.case]];
    if (wm.tweak) rows.push([t.tweak, `« ${shown[wm.tweak.letter] ?? ''} » ${t.tweaks[wm.tweak.kind] ?? wm.tweak.kind}${wm.tweak.note ? ` — ${wm.tweak.note}` : ''}`]);
    pages.push(page(4, t.construction, [t.constructionText(grid)], `<div class="row" style="height:100%;gap:40px">
      <div class="panel c" style="width:612px;background:${paper};border:1px solid ${c.line}">${box(sym({ showGrid: true, size: 460 }), { h: 460 })}
        <div class="cap abs" style="left:14px;bottom:10px">${grid} × ${grid}</div></div>
      <div class="col grow" style="gap:22px">
        <div><div class="cap" style="margin-bottom:8px">${esc(t.shapes)}</div><table>${shapes.map((s, i) => `<tr><td class="m">${pad2(i + 1)} · ${esc(s.type)} · ${s.op === 'subtract' ? t.cuts : t.adds}</td><td class="m">${esc(describe(s))}</td></tr>`).join('')}</table></div>
        <div class="grow col" style="gap:8px;justify-content:flex-end"><div class="cap">${esc(t.name)}</div>
          <div class="panel c" style="height:118px;flex:none">${box(L.w, L.w.ar > 6 ? { w: 480 } : { h: 64 })}</div>
          <table>${rows.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join('')}</table></div>
      </div></div>`));
  }

  // 05 — Clear space and minimum size
  {
    const full = await lockFull('horizontal');
    const fw = Math.min(440, 190 * full.ar); // drawn width of the logo with its clear space
    const fh = fw / full.ar;
    const x = cap && full.vb ? (cap / full.vb[2]) * fw : fh / 4;
    const mark = (style) => `<div class="abs m c" style="${style};font-size:13px;color:${primary}">x</div>`;
    const top = Math.max(24, Math.min(96, Math.floor(390 / L.h.ar))); // the largest step always fits the panel
    const sizes = [top, ...[64, 40, 24].filter((h) => h < top)];
    const minPx = 24;
    let fav = '';
    try {
      const png16 = await geometry.svgToPng(geometry.symbolToSvg(spec, { size: 16, background: paper }), 16);
      const big = await sharp(png16).resize(160, 160, { kernel: 'nearest' }).png().toBuffer();
      fav = `<img src="data:image/png;base64,${png16.toString('base64')}" width="16" height="16" style="image-rendering:pixelated"><img src="data:image/png;base64,${big.toString('base64')}" width="160" height="160" style="image-rendering:pixelated;border:1px solid ${c.line}">`;
    } catch { fav = box(L.sym, { h: 16 }); }
    pages.push(page(5, t.clear, [t.clearText, t.minText(minPx)], `<div class="row" style="height:100%;gap:20px">
      <div class="panel c" style="width:540px"><div class="cap abs" style="left:20px;top:16px">${esc(t.clearCap)}</div>
        <div style="position:relative;width:${fw.toFixed(1)}px;height:${fh.toFixed(1)}px;border:1px dashed ${primary}">
          <div class="abs" style="left:0;top:0">${box(full, { w: fw })}</div>
          <div class="abs" style="left:${x.toFixed(1)}px;top:${x.toFixed(1)}px;right:${x.toFixed(1)}px;bottom:${x.toFixed(1)}px;outline:1px solid ${mix(primary, c.tint, 0.5)}"></div>
          ${mark(`left:0;top:0;width:${x.toFixed(1)}px;height:${x.toFixed(1)}px;border-right:1px solid ${primary};border-bottom:1px solid ${primary}`)}
          ${mark(`right:0;bottom:0;width:${x.toFixed(1)}px;height:${x.toFixed(1)}px;border-left:1px solid ${primary};border-top:1px solid ${primary}`)}
        </div></div>
      <div class="panel grow" style="padding:52px 28px 24px"><div class="cap abs" style="left:20px;top:16px">${esc(t.scaleCap)}</div>
        <div class="col" style="gap:22px;height:100%;justify-content:center">${sizes.map((h) => `<div>${box(L.h, { h })}<div class="m" style="font-size:12px;opacity:.7;white-space:nowrap;margin-top:8px">${h} px${h === minPx ? ` · ${esc(t.minimum)}` : ''}</div></div>`).join('')}</div></div>
      <div class="panel" style="width:280px;padding:52px 24px 24px"><div class="cap abs" style="left:20px;top:16px;right:20px">${esc(t.symbol)}</div>
        <div class="col" style="gap:20px;height:100%;justify-content:space-between">
          <div style="display:flex;align-items:flex-end;gap:18px">${[64, 32, 16].map((h) => `<div>${box(L.sym, { h })}<div class="m" style="font-size:11px;opacity:.7;margin-top:6px">${h}</div></div>`).join('')}</div>
          <div><div style="display:flex;align-items:flex-end;gap:14px">${fav}</div><div class="cap" style="margin-top:10px">${esc(t.favCap)}</div></div>
        </div></div></div>`));
  }

  // 06 — Misuse (drawn with the real logo)
  {
    const base = (art = L.h, extra = '') => box(art, art.ar > 4.6 ? { w: 300, style: extra } : { h: 70, style: extra });
    const weak = await lock('horizontal', { colour: mix(primary, on(primary), 0.16) });
    const inkSym = sym({ colour: ink });
    const tiles = [
      [base(L.h, 'transform:scale(1.25,.62)'), c.tint],
      [base(L.h, 'transform:rotate(-14deg)'), c.tint],
      [base(L.h, 'filter:hue-rotate(150deg) saturate(1.6)'), c.tint],
      [base(weak), primary],
      [base(L.h, 'filter:drop-shadow(5px 7px 3px rgba(0,0,0,.45))'), c.tint],
      [`<div style="display:flex;align-items:center;gap:14px">${box(inkSym, { h: 62 })}<span style="font-family:'Times New Roman',Times,serif;font-style:italic;font-size:50px;color:${ink}">${esc(spec.wordmark.text)}</span></div>`, c.tint],
    ];
    pages.push(page(6, t.misuse, [t.misuseText], `<div style="display:grid;grid-template-columns:repeat(3,1fr);grid-template-rows:1fr 1fr;gap:20px;height:100%">${tiles.map(([art, bg], i) => `<div class="col" style="gap:8px;min-height:0"><div class="panel c grow" style="background:${bg}">${art}
        <svg class="abs" style="left:0;top:0;width:100%;height:100%" viewBox="0 0 100 100" preserveAspectRatio="none"><line x1="0" y1="100" x2="100" y2="0" stroke="${on(bg)}" stroke-width="1.5" vector-effect="non-scaling-stroke"/></svg></div>
        <div style="font-size:13.5px">${esc(t.dont[i])}</div></div>`).join('')}</div>`));
  }

  // 07 — What the symbol means
  {
    const steps = [];
    const all = spec.symbol.shapes;
    for (let i = 0; i < all.length; i++) {
      try { steps.push(fit(geometry.symbolToSvg({ ...spec, symbol: { ...spec.symbol, shapes: all.slice(0, i + 1) } }, { size: 256 }))); } catch { /* a cut with nothing under it */ }
    }
    const pick = steps.length > 4 ? [0, 1, 2, 3].map((i) => steps[Math.round((i * (steps.length - 1)) / 3)]) : steps;
    const m = spec.symbol.meaning;
    const size = m.length < 50 ? 64 : m.length < 100 ? 50 : m.length < 160 ? 40 : 32;
    pages.push(page(7, t.meaning, [t.meaningText], `<div class="row" style="height:100%;gap:40px">
      <div class="panel c" style="width:612px;background:${primary}">${box(L.symInv, { h: 380 })}</div>
      <div class="col grow" style="justify-content:space-between">
        <p class="d" style="font-size:${size}px;line-height:1.08;font-weight:500;letter-spacing:-0.025em;text-wrap:balance">${esc(m)}</p>
        ${pick.length > 1 ? `<div><div class="cap" style="margin-bottom:10px">${esc(t.steps)}</div><div class="row" style="gap:16px">${pick.map((s, i) => `<div class="panel c grow" style="height:150px">${box(s, { h: 92 })}<div class="m abs" style="left:10px;top:8px;font-size:11px;opacity:.6">${i + 1}</div></div>`).join('')}</div></div>` : ''}
      </div></div>`));
  }

  // 08 — Colour
  {
    pages.push(page(8, t.colour, [t.colourText], `<div class="row" style="height:100%;gap:0">${spec.palette.map((p) => {
      const col = on(p.hex);
      const edge = ratio(p.hex, paper) < 1.25 ? `box-shadow:inset 0 0 0 1px ${c.line};` : '';
      return `<div style="flex:${Math.max(p.share, 1)} 1 0;min-width:150px;background:${p.hex};color:${col};${edge}padding:20px 18px;display:flex;flex-direction:column;justify-content:space-between">
        <div><div class="d" style="font-size:25px;line-height:1.1;font-weight:700;letter-spacing:-0.01em">${esc(p.name)}</div><div class="cap" style="margin-top:8px;opacity:.85">${esc(t.roles[p.role] ?? p.role)}</div>${p.note ? `<p style="font-size:13px;margin-top:12px;max-width:230px">${esc(p.note)}</p>` : ''}</div>
        <div class="m" style="font-size:12.5px;line-height:1.6;letter-spacing:.03em">${p.hex.toUpperCase()}<br>RGB ${rgb(p.hex).join(' ')}<br>${p.share} %</div></div>`;
    }).join('')}</div>`));
  }

  // 09 — Proportions and contrast pairs
  {
    const pal = spec.palette;
    const pairs = [];
    for (let i = 0; i < pal.length; i++) for (let j = i + 1; j < pal.length; j++) {
      const [bg, fg] = pal[i].share >= pal[j].share ? [pal[i], pal[j]] : [pal[j], pal[i]];
      pairs.push({ bg, fg, r: ratio(bg.hex, fg.hex) });
    }
    pairs.sort((a, b) => b.r - a.r);
    const num = (r) => r.toFixed(1).replace('.', t === STRINGS.fr ? ',' : '.');
    const good = pairs.filter((p) => p.r >= 4.5).slice(0, 8);
    const large = pairs.filter((p) => p.r >= 3 && p.r < 4.5).slice(0, 8 - good.length);
    const bad = pairs.filter((p) => p.r < 3).slice(-3).reverse();
    const perRow = good.length + large.length <= 4 ? Math.max(good.length + large.length, 1) : Math.ceil((good.length + large.length) / 2);
    const total = pal.reduce((s, p) => s + Math.max(p.share, 0), 0) || 1;
    const tile = (p, note) => `<div style="flex:1 1 ${(100 / perRow - 2).toFixed(2)}%;background:${p.bg.hex};color:${p.fg.hex};padding:16px 18px;display:flex;flex-direction:column;justify-content:space-between;${ratio(p.bg.hex, paper) < 1.25 ? `box-shadow:inset 0 0 0 1px ${c.line};` : ''}">
      <div class="d" style="font-size:22px;line-height:1.15;font-weight:700">${esc(p.fg.name)} ${esc(t.on)} ${esc(p.bg.name)}</div>
      <div class="m" style="font-size:13px;letter-spacing:.03em">${num(p.r)} : 1 · ${note ?? (p.r >= 7 ? 'AAA' : 'AA')}</div></div>`;
    pages.push(page(9, t.proportions, [t.proportionsText, t.contrastText], `<div class="col" style="height:100%;gap:20px">
      <div style="display:flex;height:150px;flex:none">${pal.map((p) => `<div style="width:${(Math.max(p.share, 0) / total) * 100}%;background:${p.hex};color:${on(p.hex)};${ratio(p.hex, paper) < 1.25 ? `box-shadow:inset 0 0 0 1px ${c.line};` : ''}padding:12px 12px;overflow:hidden;white-space:nowrap" class="m"><span style="font-size:${p.share >= 8 ? 15 : 11}px">${p.share >= 3 ? `${p.share} %` : ''}</span>${p.share >= 12 ? `<br><span style="font-size:12px;opacity:.85">${esc(p.name)}</span>` : ''}</div>`).join('')}</div>
      ${good.length + large.length ? `<div class="grow" style="display:flex;flex-wrap:wrap;align-items:stretch;gap:12px">${good.map((p) => tile(p)).join('')}${large.map((p) => tile(p, t.largeOnly)).join('')}</div>` : `<p class="grow">${esc(t.noPairs)}</p>`}
      ${bad.length ? `<div style="flex:none;display:flex;gap:28px;align-items:center;font-size:13px"><span class="cap">${esc(t.never)}</span>${bad.map((p) => `<span style="display:inline-flex;align-items:center;gap:8px"><span style="display:inline-block;width:34px;height:20px;background:${p.bg.hex};box-shadow:inset 0 0 0 1px ${c.line};position:relative"><span style="position:absolute;left:9px;top:5px;width:16px;height:10px;background:${p.fg.hex}"></span></span>${esc(p.fg.name)} ${esc(t.on)} ${esc(p.bg.name)} · ${num(p.r)} : 1</span>`).join('')}</div>` : ''}
    </div>`));
  }

  // 10 — Typography
  {
    const roles = [[t.display, spec.type.display, fonts.display, t.displayUse, 700], [t.text, spec.type.text, fonts.text, t.textUse, 400]];
    if (spec.type.detail) roles.push([t.detail, spec.type.detail, fonts.detail, t.detailUse, 400]);
    const head = spec.tagline ?? spec.sentence;
    const hs = head.length < 40 ? 54 : head.length < 80 ? 42 : 32;
    const line = (label, html) => `<div style="display:grid;grid-template-columns:120px 1fr;align-items:baseline;padding:11px 0;border-top:1px solid ${mix(ink, paper, 0.75)}"><span class="cap">${esc(label)}</span>${html}</div>`;
    pages.push(page(10, t.type, [t.typeText], `<div class="row" style="height:100%;gap:20px">
      <div class="col" style="width:600px;gap:20px">${roles.map(([cap, name, id, use, wgt]) => `<div class="panel grow" style="padding:16px 22px 18px 18px;display:flex;align-items:center;gap:22px">
          <div style="font-family:'${id}';font-size:${roles.length === 3 ? 118 : 150}px;line-height:1;font-weight:${wgt};letter-spacing:-0.03em;width:${roles.length === 3 ? 170 : 210}px;flex:none">Aa</div>
          <div class="grow"><div class="cap">${esc(cap)}</div><div style="font-family:'${id}';font-size:24px;line-height:1.2;font-weight:700;margin:4px 0 8px">${esc(family(name))}</div>
          <p style="font-family:'${id}';font-size:13.5px;line-height:1.5;word-break:break-all">ABCDEFGHIJKLMNOPQRSTUVWXYZ abcdefghijklmnopqrstuvwxyz 0123456789 &amp;?!€</p><p style="font-size:12.5px;margin-top:8px;opacity:.75">${esc(use)}</p></div></div>`).join('')}</div>
      <div class="grow" style="background:${ink};color:${on(ink)};padding:26px 30px;display:flex;flex-direction:column;justify-content:center">
        ${line(`${t.headline} · ${hs}`, `<span class="d" style="font-size:${hs}px;line-height:1.05;font-weight:700;letter-spacing:-0.025em;padding-bottom:8px">${esc(head)}</span>`)}
        ${line(`${t.subhead} · 24`, `<span class="d" style="font-size:24px;line-height:1.2;font-weight:500">${esc(spec.direction?.title ?? spec.name)}</span>`)}
        ${line(`${t.body} · 15`, `<span style="font-size:15px;line-height:1.5;display:-webkit-box;-webkit-line-clamp:6;-webkit-box-orient:vertical;overflow:hidden">${esc(spec.business?.description ?? spec.sentence)}</span>`)}
        ${line(`${t.label} · 12`, `<span class="m" style="font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:${ratio(accent, ink) >= 3 ? accent : on(ink)}">${esc(spec.name)} · ${esc(family(spec.type.detail ?? spec.type.text))}</span>`)}
      </div></div>`));
  }

  // 11 — Brand world
  {
    const g = spec.world?.gradient;
    const gCap = g ? `${t.gradient} · ${g.stops.map((s) => s.toUpperCase()).join(' → ')} · ${g.angle}° · ${t.grain} ${Math.round(g.grain * 100)} %` : '';
    const pCap = `${t.pattern} · ${t.patternKinds[spec.world?.pattern?.kind ?? 'repeat']}`;
    const patternPanel = (extra = '') => pattern ? `<div class="panel grow" style="${extra}"><div class="lg abs" style="inset:0">${pattern.svg.replace('<svg', '<svg preserveAspectRatio="xMidYMid slice"')}</div></div>` : '';
    const block = `<div class="grow" style="display:grid;grid-template-columns:2fr 1fr;grid-template-rows:1fr 1fr">
      <div class="c" style="background:${primary};grid-row:1/3">${box(L.symInv, { h: 110 })}</div><div style="background:${accent === primary ? ink : accent}"></div><div style="background:${ink}"></div></div>`;
    const fig = gradient
      ? `<div class="row" style="height:100%;gap:20px"><div class="col" style="width:820px;gap:8px"><div class="grow" style="${gradientBg}"></div><div class="cap">${esc(gCap)}</div></div>
          <div class="col grow" style="gap:8px">${pattern ? `${patternPanel()}<div class="cap">${esc(pCap)}</div>` : ''}${block}</div></div>`
      : `<div class="row" style="height:100%;gap:20px">${pattern ? `<div class="col" style="width:820px;gap:8px">${patternPanel()}<div class="cap">${esc(pCap)}</div></div>` : ''}<div class="col grow">${block}</div></div>`;
    pages.push(page(11, t.world, [t.worldText], fig));
  }

  // 12 — Imagery
  {
    const treat = t.treatments[spec.world?.treatment ?? 'duotone'];
    let fig;
    if (photos.length) {
      fig = `<div class="row" style="height:100%;gap:20px">
        <div class="col" style="width:230px;gap:8px;justify-content:flex-end"><img src="${photos[0].original}" style="width:230px;height:281px;object-fit:cover;display:block"><div class="cap">${esc(t.original)}</div></div>
        ${photos.map((p, i) => `<div class="col grow" style="gap:8px"><div class="grow" style="position:relative;overflow:hidden"><img class="fill abs" style="inset:0" src="${p.treated}"></div><div class="cap">${i === 0 ? esc(t.treated) : '&nbsp;'}</div></div>`).join('')}</div>`;
    } else {
      fig = `<div class="col" style="height:100%;gap:12px"><div class="row grow">
        <div class="grow" style="${gradientBg}"></div>${pattern ? `<div class="panel grow"><div class="lg abs" style="inset:0">${pattern.svg.replace('<svg', '<svg preserveAspectRatio="xMidYMid slice"')}</div></div>` : ''}
        <div class="grow c" style="background:${ink}">${box(sym({ colour: on(ink) }), { h: 200 })}</div></div><p style="flex:none">${esc(t.noPhotos)}</p></div>`;
    }
    pages.push(page(12, t.imagery, [t.imageryText, treat + '.'], fig));
  }

  // 13, 14 — Brand in use
  {
    const order = [...new Set([...(spec.applications ?? []), 'sign', 'card', 'social', 'poster', 'app', 'bag', 'cup', 'tote', 'van', 'packaging'])].slice(0, 6);
    const bgs = [c.tint, primary, ink, accent === primary ? ink : accent, c.tint, primary];
    const shadow = 'box-shadow:0 18px 36px rgba(0,0,0,.16),0 2px 6px rgba(0,0,0,.10)';
    const tag = spec.tagline ?? spec.name;
    const draw = {
      async card(bg, o) {
        const back = isPaper(bg) ? c.sheet : paper;
        return `<div class="abs c" style="left:28px;top:60px;width:270px;height:168px;background:${o};${shadow};transform:rotate(-5deg)">${box(symOn(o), { h: 70 })}</div>
          <div class="abs" style="left:104px;top:186px;width:270px;height:168px;background:${back};${shadow};padding:20px 22px;display:flex;flex-direction:column;justify-content:space-between">${box(await lock('horizontal'), L.h.ar > 5 ? { w: 180 } : { h: 34 })}<div style="font-size:11px;line-height:1.5;color:${ink}"><b>${esc(spec.name)}</b><br>${esc(tag)}</div></div>`;
      },
      async sign(bg, o) {
        const pole = on(bg);
        return `<div class="abs" style="left:0;top:0;width:26px;height:400px;background:${pole};opacity:.9"></div><div class="abs" style="left:26px;top:76px;width:300px;height:8px;background:${pole}"></div>
          <div class="abs" style="left:112px;top:84px;width:3px;height:30px;background:${pole}"></div><div class="abs" style="left:290px;top:84px;width:3px;height:30px;background:${pole}"></div>
          <div class="abs c" style="left:86px;top:112px;width:236px;height:236px;background:${o};${shadow}">${box(await lockOn(o, 'stacked'), L.s.ar > 1.5 ? { w: 180 } : { h: 150 })}</div>`;
      },
      async social(bg) {
        const col = on(gradient ? gradientMid : primary);
        const size = tag.length < 24 ? 40 : tag.length < 50 ? 30 : 22;
        return `<div class="abs" style="left:44px;top:22px;width:312px;height:356px;background:#ffffff;${shadow};color:#111">
          <div style="display:flex;align-items:center;gap:8px;height:44px;padding:0 12px"><div class="c" style="width:26px;height:26px;border-radius:50%;background:${primary}">${box(L.symInv, { h: 15 })}</div><b style="font-size:12px">${esc(spec.slug)}</b></div>
          <div style="position:relative;width:312px;height:312px;${gradientBg};color:${col}"><div class="d abs" style="left:22px;top:22px;right:22px;font-size:${size}px;line-height:1.05;font-weight:700;letter-spacing:-0.02em">${esc(tag)}</div><div class="abs" style="left:22px;bottom:22px">${box(await lock('horizontal', { colour: col }), L.h.ar > 5 ? { w: 150 } : { h: 28 })}</div></div></div>`;
      },
      async poster(bg, o) {
        const col = on(o);
        return `<div class="abs" style="left:64px;top:14px;width:272px;height:372px;background:${o};color:${col};${shadow};overflow:hidden">
          <div class="abs" style="left:-40px;top:50px">${box(sym({ colour: col }), { h: 300 })}</div>
          <div class="d abs" style="left:18px;top:16px;right:18px;font-size:26px;line-height:1.05;font-weight:700;letter-spacing:-0.02em">${esc(tag)}</div>
          <div class="abs" style="left:18px;bottom:16px">${box(await lock('horizontal', { colour: col }), L.h.ar > 5 ? { w: 130 } : { h: 24 })}</div></div>`;
      },
      async app(bg, o) {
        const frame = ratio(dark, bg) < 1.4 ? mix(dark, light, 0.3) : dark;
        return `<div class="abs" style="left:104px;top:8px;width:192px;height:384px;border-radius:36px;background:${frame};${shadow};padding:8px"><div class="c" style="width:100%;height:100%;border-radius:29px;background:${o};flex-direction:column;gap:14px">
          ${box(symOn(o), { h: 84 })}${box(await word({ colour: on(o) }), L.w.ar > 5 ? { w: 120 } : { h: 22 })}</div></div>
          <div class="abs c" style="left:24px;top:270px;width:88px;height:88px;border-radius:21px;background:${primary};${shadow}">${box(L.symInv, { h: 52 })}</div>`;
      },
      async bag(bg, o) {
        const stroke = mix(o, ink, 0.35);
        return `<svg class="abs" style="left:110px;top:16px" width="180" height="90" viewBox="0 0 180 90"><path d="M30 90V50a30 30 0 0 1 60 0v40M90 90V50a30 30 0 0 1 60 0v40" fill="none" stroke="${stroke}" stroke-width="5" transform="translate(-30 0) scale(1.33 1)"/></svg>
          <div class="abs c" style="left:84px;top:100px;width:232px;height:284px;background:${o};${shadow}"><div class="abs" style="left:0;right:0;top:0;height:22px;background:${mix(o, ink, 0.12)}"></div>${box(await lockOn(o, 'stacked'), L.s.ar > 1.5 ? { w: 170 } : { h: 132 })}</div>`;
      },
      async cup(bg, o) {
        const body = isPaper(bg) ? c.sheet : paper;
        return `<div class="abs" style="left:98px;top:40px;width:204px;height:26px;border-radius:8px 8px 3px 3px;background:${ratio(dark, bg) < 1.4 ? mix(dark, light, 0.3) : mix(dark, light, 0.08)}"></div>
          <div class="abs" style="left:106px;top:66px;width:188px;height:300px;filter:drop-shadow(0 16px 20px rgba(0,0,0,.18))"><div style="width:100%;height:100%;padding-top:84px;background:${body};clip-path:polygon(0 0,100% 0,86% 100%,14% 100%)">
          <div class="c" style="height:130px;background:${o === body ? primary : o}">${box(symOn(o === body ? primary : o), { h: 66 })}</div></div></div>`;
      },
      async tote(bg) {
        const cloth = isPaper(bg) ? c.sheet : paper;
        return `<svg class="abs" style="left:122px;top:6px" width="156" height="130" viewBox="0 0 156 130"><path d="M8 130V60a70 56 0 0 1 140 0v70" fill="none" stroke="${mix(cloth, ink, 0.18)}" stroke-width="13"/></svg>
          <div class="abs c" style="left:74px;top:122px;width:252px;height:262px;background:${cloth};${shadow};flex-direction:column;gap:18px">${box(L.sym, { h: 128 })}${box(L.w, L.w.ar > 5 ? { w: 150 } : { h: 26 })}</div>`;
      },
      async van(bg, o) {
        const glass = mix(o, ink, 0.55), tyre = ratio(dark, bg) < 1.4 ? mix(dark, light, 0.4) : dark;
        return `<svg class="abs" style="left:10px;top:92px;filter:drop-shadow(0 14px 16px rgba(0,0,0,.16))" width="380" height="210" viewBox="0 0 380 210">
          <path d="M14 172V44a16 16 0 0 1 16-16h214c10 0 18 4 24 12l42 58 44 12c8 2 12 8 12 16v46z" fill="${o}"/>
          <path d="M252 46h-4a4 4 0 0 0-4 4v44a4 4 0 0 0 4 4h52z" fill="${glass}"/><rect x="14" y="150" width="352" height="22" fill="${mix(o, ink, 0.18)}"/>
          <circle cx="92" cy="174" r="30" fill="${tyre}"/><circle cx="92" cy="174" r="12" fill="${mix(paper, ink, 0.25)}"/><circle cx="296" cy="174" r="30" fill="${tyre}"/><circle cx="296" cy="174" r="12" fill="${mix(paper, ink, 0.25)}"/></svg>
          <div class="abs c" style="left:34px;top:130px;width:200px;height:100px">${box(await lockOn(o, 'horizontal'), L.h.ar > 3.4 ? { w: 180 } : { h: 54 })}</div>`;
      },
      async packaging(bg, o) {
        return `<div class="abs" style="left:57px;top:72px;width:224px;height:60px;background:${mix(o, isPaper(o) ? ink : paper, 0.16)};transform:skewX(-45deg);transform-origin:bottom left"></div>
          <div class="abs" style="left:281px;top:132px;width:60px;height:230px;background:${mix(o, ink, 0.3)};transform:skewY(-45deg);transform-origin:top left"></div>
          <div class="abs c" style="left:57px;top:132px;width:224px;height:230px;background:${o};${shadow}">${box(await lockOn(o, 'stacked'), L.s.ar > 1.5 ? { w: 164 } : { h: 124 })}</div>`;
      },
    };
    for (const [pi, n] of [[0, 13], [1, 14]]) {
      const tiles = [];
      for (let i = 0; i < 3; i++) {
        const kind = order[pi * 3 + i];
        const bg = bgs[pi * 3 + i];
        const o = isPaper(bg) ? primary : bg === primary ? paper : primary; // colour of the object itself
        tiles.push(`<div class="col grow" style="gap:8px"><div class="grow c" style="background:${bg};overflow:hidden"><div style="position:relative;width:400px;height:400px;flex:none;transform:scale(1.18)">${await draw[kind](bg, o)}</div></div><div class="cap">${esc(t.apps[kind])}</div></div>`);
      }
      pages.push(page(n, `${t.use} ${pi + 1}`, pi === 0 ? [t.useText] : [], `<div class="row" style="height:100%;gap:20px">${tiles.join('')}</div>`));
    }
  }

  // 15 — Close
  {
    const col = on(primary);
    pages.push(`<section class="page" style="background:${primary};color:${col}">
      <div class="abs" style="left:64px;top:56px">${box(await lock('horizontal', { colour: col }), { h: 40 })}</div>
      <div class="abs c" style="left:0;right:0;top:150px;height:380px">${box(sym({ colour: col }), { h: 340 })}</div>
      <div class="abs" style="left:64px;right:64px;bottom:96px;display:grid;grid-template-columns:1fr 420px;align-items:end;column-gap:60px">
        <p class="d" style="font-size:${(spec.tagline ?? spec.name).length < 40 ? 56 : 38}px;line-height:1.05;font-weight:500;letter-spacing:-0.03em;text-wrap:balance">${esc(spec.tagline ?? spec.name)}</p>
        <div class="m" style="font-size:12px;line-height:1.5"><div class="cap" style="margin-bottom:8px;opacity:.85">${esc(t.close)}</div>${t.kit.map((k) => `<div style="padding:5px 0;border-top:1px solid ${mix(primary, col, 0.35)}">${esc(k)}</div>`).join('')}</div>
      </div>${foot(15, col)}</section>`);
  }

  const css = CSS(c, fonts);
  const doc = (body) => `<!doctype html><html lang="${t === STRINGS.fr ? 'fr' : 'en'}"><head><meta charset="utf-8"><title>${esc(spec.name)} — ${esc(t.guidelines)}</title><style>${css}</style></head><body>${body}</body></html>`;
  return { pages, doc, deps, title: `${spec.name} — ${t.guidelines}` };
}

/** A 5 × 3 sheet of the 15 page previews, to look at the whole book at once. */
export async function contactSheet(pagePngs) {
  const tw = 480, th = 300, gap = 16, cols = 5;
  const rows = Math.ceil(pagePngs.length / cols);
  const thumbs = await Promise.all(pagePngs.map((p) => sharp(p).resize(tw, th, { fit: 'fill' }).png().toBuffer()));
  return sharp({ create: { width: gap + cols * (tw + gap), height: gap + rows * (th + gap), channels: 3, background: '#8f8f8b' } })
    .composite(thumbs.map((input, i) => ({ input, left: gap + (i % cols) * (tw + gap), top: gap + Math.floor(i / cols) * (th + gap) })))
    .png().toBuffer();
}

/**
 * Render the brand book of a spec into outDir.
 * @returns {{pdf:string, pages:string[], contactSheet:string}} absolute paths:
 *   book.pdf (15 vector pages), book/page-01..15.png, book/contact-sheet.png
 */
export async function renderBook(spec, outDir, options = {}) {
  const { pages, doc, deps, title } = await buildBook(spec, options);
  const { htmlToPng, htmlToPdf } = deps.browser;
  outDir = path.resolve(outDir);
  const bookDir = path.join(outDir, 'book');
  await mkdir(bookDir, { recursive: true });

  const rawPdf = await htmlToPdf(doc(pages.join('\n')), PAGE);
  const pdfDoc = await PDFDocument.load(rawPdf);
  if (pdfDoc.getPageCount() !== PAGE_COUNT) throw new Error(`book: expected ${PAGE_COUNT} pages, the PDF has ${pdfDoc.getPageCount()}`);
  pdfDoc.setTitle(title);
  pdfDoc.setAuthor(spec.name);
  pdfDoc.setCreator('Charte');
  const pdf = path.join(outDir, 'book.pdf');
  await writeFile(pdf, await pdfDoc.save());

  const files = [];
  const pngs = [];
  for (let i = 0; i < pages.length; i += 5) {
    const batch = await Promise.all(pages.slice(i, i + 5).map((p) => htmlToPng(doc(p), PAGE)));
    for (const [j, buf] of batch.entries()) {
      const file = path.join(bookDir, `page-${pad2(i + j + 1)}.png`);
      await writeFile(file, buf);
      files.push(file);
      pngs.push(buf);
    }
  }
  const sheet = path.join(bookDir, 'contact-sheet.png');
  await writeFile(sheet, await contactSheet(pngs));
  return { pdf, pages: files, contactSheet: sheet };
}
