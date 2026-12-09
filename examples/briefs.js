// The four example brands, written the way the method asks:
// facts first, one sentence from the facts only, a symbol that means one thing,
// a colour taken from the space the competitors leave free (measured with colour_space),
// an OFL font with one redrawn letter, and two public-domain / CC0 photos each (see SOURCES.md).
// The businesses, their owners and their competitors are invented for the examples.
// Tidewater is the bakery of Tobi's article: same brief, same facts, run through Charte.
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const photo = (name) => path.join(here, 'photos', name);

// A seaweed frond hanging from the rope: a ribbon that sways and ends in a round tip.
function frond(cx, top, length, sway, width, phase = 0) {
  const n = 28;
  const left = [];
  const right = [];
  for (let i = 0; i <= n; i += 1) {
    const t = i / n;
    const y = top + t * length;
    const x = cx + Math.sin(t * Math.PI * 3 + phase) * sway * Math.min(1, t * 3);
    const w = (width / 2) * Math.sqrt(Math.max(0, 1 - t ** 3.2));
    left.push([x - w, y]);
    right.push([x + w, y]);
  }
  const pts = [...left, ...right.reverse()];
  return `M${pts.map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`).join(' L')} Z`;
}

const nocturne = {
  slug: 'nocturne',
  name: 'Nocturne',
  business: {
    description:
      'A bike repair workshop in Lyon that opens when the other shops close. Most of the people who come in are delivery riders in the middle of their shift, so we fix the bike while they wait.',
    facts: [
      'Open from 7 pm to 3 am, six nights a week, closed on Mondays',
      'A puncture is fixed in 20 minutes or the repair is free',
      'Seven customers out of ten are delivery riders in the middle of a shift',
      'A loan bike is lent free while yours is on the stand',
      'The workshop is under a railway arch, cours Gambetta, in La Guillotière, Lyon',
      'Opened in 2022 by Samir, who rode as a courier for six years',
    ],
    competitors: [
      { name: 'Décathlon Atelier', colours: ['#0082C3'], note: 'chain, closes at 8 pm' },
      { name: 'Cyclable', colours: ['#8DB92E'], note: 'city bikes, daytime' },
      { name: 'La P\'tite Rustine', colours: ['#E8601C'], note: 'self-repair co-op' },
      { name: 'Vélo Station', colours: ['#D7262E'], note: 'sales first, repairs by appointment' },
    ],
    audience: 'Delivery riders and night workers in Lyon who cannot stop riding for a day',
    locale: 'en',
  },
  sentence: 'The bike workshop in Lyon that is open while the couriers ride: 7 pm to 3 am, a puncture fixed in 20 minutes or it is free.',
  tagline: 'Open while you ride.',
  direction: {
    title: 'The lit wheel',
    rationale: 'The opening hours are the one thing no other workshop in the city can say, so the night is the brand.',
  },
  symbol: {
    grid: 24,
    meaning: 'A bike wheel lit like the moon: the workshop that turns at night.',
    shapes: [
      // tyre, six spokes, hub; then the moon: the lit part of the wheel is filled in
      { type: 'arc', cx: 12, cy: 12, r: 10.4, start: 0, end: 360, width: 3, fill: 'primary' },
      ...[30, 90, 150].map((a) => ({ type: 'rect', x: 11.25, y: 3, w: 1.5, h: 18, fill: 'primary', transform: `rotate(${a} 12 12)` })),
      { type: 'circle', cx: 12, cy: 12, r: 2.2, fill: 'primary' },
      { type: 'path', d: 'M12 2.9 A9.1 9.1 0 1 0 12 21.1 A4.2 9.1 0 1 1 12 2.9 Z', fill: 'primary' },
    ],
  },
  wordmark: {
    text: 'Nocturne',
    font: 'unbounded',
    weight: 700,
    tracking: -10,
    case: 'as-is',
    tweak: { letter: 1, kind: 'swap-symbol', note: 'The o is the wheel.' },
  },
  // Free space measured with colour_space: 144° from blue (241°) round to red (25°). Nobody owns violet-pink.
  palette: [
    { name: 'Three a.m.', hex: '#17101F', role: 'ink', share: 45, note: 'The street when the workshop is open.' },
    { name: 'Arc light', hex: '#F4F1F7', role: 'paper', share: 20, note: 'The strip light under the arch.' },
    { name: 'Sign', hex: '#E840AA', role: 'primary', share: 25, note: 'The lit sign: the colour no bike shop in Lyon has.' },
    { name: 'Loan bike', hex: '#F2B01E', role: 'accent', share: 5, note: 'The yellow loan bikes. Small touches only.' },
    { name: 'Inner tube', hex: '#5B4B6E', role: 'support', share: 5, note: 'Quiet text and lines on dark.' },
  ],
  type: { display: 'unbounded', text: 'instrument-sans', detail: 'dm-mono' },
  world: {
    gradient: { stops: ['#17101F', '#6A1E66', '#E840AA'], angle: 150, grain: 0.4 },
    pattern: { kind: 'repeat', scale: 1 },
    images: [photo('nocturne-truing-stand.jpg'), photo('nocturne-night-street.jpg')],
    treatment: 'duotone',
  },
  applications: ['sign', 'card', 'social', 'poster', 'van'],
};

const estran = {
  slug: 'estran',
  name: 'Estran',
  business: {
    description:
      'We are two sisters and we grow seaweed on ropes in the Trieux estuary, in Brittany. We cut it by hand when the tide is low enough, dry it the same day and sell it to cooks.',
    facts: [
      'Four hectares of ropes in the Trieux estuary, off Lézardrieux',
      'Cut by hand, only on the 12 days a month when the tide goes low enough',
      'Three seaweeds: royal kombu, wakame and dulse',
      'Dried within 6 hours of the cut, in a former oyster shed',
      'Sold to 30 restaurants and on the Paimpol market every Tuesday',
      'Run by two sisters, Maëlle and Enora Le Goff, since 2017',
    ],
    competitors: [
      { name: 'Algues d\'Armor', colours: ['#009B8E'], note: 'supermarket jars' },
      { name: 'Maison Penn ar Bed', colours: ['#1B3A6B'], note: 'tinned fish and seaweed, gift shops' },
      { name: 'Bio-Goémon', colours: ['#5B8C2A'], note: 'organic shops' },
      { name: 'Côte & Récolte', colours: ['#EFE6D2', '#55602F'], note: 'kraft paper, hand-drawn frond' },
    ],
    audience: 'Restaurant cooks in Brittany and people who cook at home and buy at the market',
    locale: 'en',
  },
  sentence: 'Seaweed grown on ropes in the Trieux estuary and cut by hand on the 12 days a month the tide lets us.',
  tagline: 'Twelve tides a month.',
  direction: {
    title: 'Three on a rope',
    rationale: 'Everyone else shows the sea; only they can show the rope, the three seaweeds and the tide that decides the day.',
  },
  symbol: {
    grid: 24,
    meaning: 'Three seaweeds hanging from one rope: kombu, wakame, dulse.',
    shapes: [
      { type: 'path', d: frond(5.6, 5, 12.5, 1.1, 4.4, 0), fill: 'primary' },
      { type: 'path', d: frond(12, 5, 16.5, 1.3, 4.6, 0.6), fill: 'primary' },
      { type: 'path', d: frond(18.4, 5, 9.5, 0.9, 4.4, 1.2), fill: 'primary' },
      { type: 'rect', x: 1.5, y: 2.6, w: 21, h: 3, rx: 1.5, fill: 'primary' },
    ],
  },
  wordmark: {
    text: 'Estran',
    font: 'bricolage-grotesque',
    weight: 700,
    tracking: -15,
    case: 'as-is',
    tweak: { letter: 2, kind: 'extend', note: 'The t is pulled taller, like a frond on its rope.' },
  },
  // Free space measured with colour_space: 220° from navy (259°) round to green (120°). Dulse red-purple sits in the middle.
  palette: [
    { name: 'Wet slate', hex: '#1E1B2E', role: 'ink', share: 15, note: 'The rock at low water. All text.' },
    { name: 'Sea mist', hex: '#EEF0F3', role: 'paper', share: 45, note: 'A cold, grey-white morning. Never cream.' },
    { name: 'Dulse', hex: '#8E2A5C', role: 'primary', share: 28, note: 'The red seaweed. Nobody on the coast uses it.' },
    { name: 'Kombu gold', hex: '#D9A21B', role: 'accent', share: 7, note: 'Wet kombu in the sun. Prices, dates, tide marks.' },
    { name: 'Low tide', hex: '#B9AFC6', role: 'support', share: 5, note: 'Backgrounds behind the gold and the slate.' },
  ],
  type: { display: 'bricolage-grotesque', text: 'hanken-grotesk', detail: 'ibm-plex-mono' },
  world: {
    gradient: { stops: ['#1E1B2E', '#8E2A5C', '#D9A21B'], angle: 170, grain: 0.45 },
    pattern: { kind: 'stripe', scale: 1 },
    images: [photo('estran-rope.jpg'), photo('estran-wrack.jpg')],
    treatment: 'duotone',
  },
  applications: ['packaging', 'sign', 'tote', 'card', 'social'],
};

const coupure = {
  slug: 'coupure',
  name: 'Coupure',
  business: {
    description:
      'A rota tool for restaurants that close between lunch and dinner. I was a head waiter for nine years and I built the thing I never had: the week\'s rota, sent by text, that the team can swap without calling me.',
    facts: [
      'Made for restaurants with split shifts: lunch service, a break, dinner service',
      'Staff get the rota and swap shifts by text message, with no app to install',
      'It refuses any rota that breaks the 11 hours of rest the law requires between two days',
      'The rota goes out every Thursday at 3 pm',
      '29 euros a month per restaurant, whatever the size of the team',
      'Built in Nantes by Inès, head waiter for nine years, and used by 140 restaurants',
    ],
    competitors: [
      { name: 'Plannio', colours: ['#2F6BFF'], note: 'generic staff planning, per-user price' },
      { name: 'Shiftly', colours: ['#6C4CF1'], note: 'retail and restaurants, purple gradient' },
      { name: 'Kitchn Rota', colours: ['#19B37B'], note: 'UK tool, app only' },
      { name: 'Staffeo', colours: ['#FF5A4E'], note: 'HR suite with payroll' },
    ],
    audience: 'Owners and managers of independent restaurants with 5 to 30 staff',
    locale: 'en',
  },
  sentence: 'The rota for restaurants that close between lunch and dinner: the team swaps shifts by text, and it refuses any week that breaks the 11 hours of rest.',
  tagline: 'Lunch. Break. Dinner.',
  direction: {
    title: 'The empty slot',
    rationale: 'The split shift is the fact the generic tools ignore, and it is already the name: the break is drawn, not hidden.',
  },
  symbol: {
    grid: 24,
    meaning: 'One day on the rota: lunch, the break left empty, dinner.',
    shapes: [
      { type: 'rect', x: 1, y: 5, w: 6.6, h: 14, rx: 1.6, fill: 'primary' },
      { type: 'rect', x: 8.7, y: 5, w: 6.6, h: 14, rx: 1.6, fill: 'primary' },
      { type: 'rect', x: 10.2, y: 6.5, w: 3.6, h: 11, rx: 0.5, op: 'subtract' },
      { type: 'rect', x: 16.4, y: 5, w: 6.6, h: 14, rx: 1.6, fill: 'primary' },
    ],
  },
  wordmark: {
    text: 'Coupure',
    font: 'young-serif',
    weight: 400,
    tracking: -5,
    case: 'as-is',
    tweak: { letter: 3, kind: 'cut', note: 'The p is cut through, like the day.' },
  },
  // Free space measured with colour_space: 134° from coral (28°) to green (161°). Mustard sits at 76°, in the middle.
  // The bright ticket yellow cannot carry the logo on a light page (1.5:1), so it is the accent and the mustard leads.
  palette: [
    { name: 'Closing time', hex: '#221A24', role: 'ink', share: 20, note: 'Text and dark screens.' },
    { name: 'Tablecloth', hex: '#F3F3F0', role: 'paper', share: 45, note: 'Clean, slightly grey white.' },
    { name: 'Mustard', hex: '#B67C00', role: 'primary', share: 22, note: 'The pot on every table. No rota tool is mustard.' },
    { name: 'Ticket', hex: '#F2C230', role: 'accent', share: 8, note: 'The order ticket on the pass: today, now, your shift.' },
    { name: 'House red', hex: '#7A2E3B', role: 'support', share: 5, note: 'Warnings: a week that breaks the rest rule.' },
  ],
  type: { display: 'young-serif', text: 'dm-sans', detail: 'dm-mono' },
  world: {
    gradient: { stops: ['#F2C230', '#B67C00', '#7A2E3B'], angle: 120, grain: 0.3 },
    pattern: { kind: 'repeat', scale: 1 },
    images: [photo('coupure-pass.jpg'), photo('coupure-kitchen-1950s.jpg')],
    treatment: 'duotone',
  },
  applications: ['app', 'social', 'card', 'poster', 'sign'],
};

// The brief of the article, word for word: "make a brand identity for tidewater, a sourdough bakery
// on the harbour in margate. make it look great". Facts: only the ones the article gives, no placeholder added
// (opening days, prices and address are the owner's to supply). Competitors: invented, plausible.
const tidewater = {
  slug: 'tidewater',
  name: 'Tidewater',
  business: {
    description:
      'A sourdough bakery on the harbour in Margate. The bread comes out twice a day, at 6 in the morning and at 3 in the afternoon.',
    facts: [
      'Bread comes out twice a day',
      'The first bake comes out at 6 am',
      'The second bake comes out at 3 pm',
      'Sourdough only',
      'On the harbour in Margate',
    ],
    // Invented for the example: the kind of bakeries a seaside town has, and the colours they tend to wear.
    competitors: [
      { name: 'Old Town Bakehouse', colours: ['#C4623A', '#F1E6D0'], note: 'invented: cream and terracotta, serif name, wheat drawing' },
      { name: 'Cliftonville Loaf', colours: ['#D9A441'], note: 'invented: ochre, kraft paper bags' },
      { name: 'Northdown Crumb', colours: ['#6B4226'], note: 'invented: crust brown on black' },
      { name: 'The Pier Pantry', colours: ['#1F2F4F'], note: 'invented: navy and white, anchor' },
      { name: 'Sands Doughnuts', colours: ['#EE5D8A'], note: 'invented: seaside pink' },
    ],
    audience: 'People who live in Margate and buy their bread on the way to work or on the way home',
    locale: 'en',
  },
  sentence: 'Bread comes in twice a day, like the tide: 6 am and 3 pm, on the harbour in Margate.',
  tagline: 'Twice a day, like the tide.',
  direction: {
    title: 'The loaf, sliced once',
    rationale: 'Every bakery can say sourdough and harbour. Only this one can say twice a day, so the two bakes are the brand.',
  },
  symbol: {
    grid: 24,
    meaning: 'A round loaf sliced once and shifted: the top half is the 6 am bake, the bottom half the 3 pm bake.',
    shapes: [
      // the two halves of one round loaf, slid apart along the cut
      { type: 'path', d: 'M1.6 11.2 A9 9 0 0 1 19.6 11.2 Z', fill: 'primary' },
      { type: 'path', d: 'M4.4 12.8 A9 9 0 0 0 22.4 12.8 Z', fill: 'primary' },
      // the three score cuts on the crust (added after the blind test said "nothing says bread")
      ...[6.6, 10.6, 14.6].map((cx) => ({ type: 'rect', x: cx - 0.85, y: 4.4, w: 1.7, h: 5.4, rx: 0.85, op: 'subtract', transform: `rotate(28 ${cx} 7.1)` })),
    ],
  },
  wordmark: {
    text: 'Tidewater',
    font: 'familjen-grotesk',
    weight: 700,
    tracking: -12,
    case: 'as-is',
    tweak: { letter: 4, kind: 'notch', note: 'The w is scored, like the crust.' },
  },
  // Free space measured with colour_space: every bakery in town sits between pink and ochre, plus one navy.
  // The widest gap runs from ochre round to navy; sea green is in the middle of it. The warm accent is the 3 pm bake.
  palette: [
    { name: 'Harbour at six', hex: '#0C2B2A', role: 'ink', share: 15, note: 'The water before the light. All text.' },
    { name: 'Flour', hex: '#F1F5F3', role: 'paper', share: 45, note: 'A cold white. Never cream.' },
    { name: 'Sea green', hex: '#0B7D6C', role: 'primary', share: 27, note: 'The tide. No bakery in Margate uses it.' },
    { name: 'Three o\'clock', hex: '#F2A23A', role: 'accent', share: 8, note: 'The afternoon bake: warmer. Times and prices only.' },
    { name: 'Foam', hex: '#BFE3D8', role: 'support', share: 5, note: 'Backgrounds behind the green and the ink.' },
  ],
  type: { display: 'familjen-grotesk', text: 'schibsted-grotesk', detail: 'dm-mono' },
  world: {
    // morning to afternoon: the green of 6 am warms towards the 3 pm bake
    gradient: { stops: ['#0C2B2A', '#0B7D6C', '#F2A23A'], angle: 160, grain: 0.4 },
    pattern: { kind: 'repeat', scale: 1 },
    images: [photo('tidewater-loaf.jpg'), photo('tidewater-harbour.jpg')],
    treatment: 'duotone',
    // bread sells on its colour: the loaf prints in the 3 pm orange over the darkest ink; the sea green stays on the logo
    keepWarmth: true,
  },
  applications: ['bag', 'sign', 'cup', 'social', 'tote'],
};

export const briefs = [nocturne, estran, coupure, tidewater];
export default briefs;
