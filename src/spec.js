// The brand spec: the one object every part of Charte reads and writes.
// Claude fills it step by step through the MCP tools; renderers only read it.
import { z } from 'zod';

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'colour must be #RRGGBB');

export const Competitor = z.object({
  name: z.string(),
  colours: z.array(hex).default([]),
  note: z.string().optional(),
});

export const Business = z.object({
  description: z.string().describe('Two or three lines, in the owner\'s words'),
  facts: z.array(z.string()).default([]).describe('Things true only for this business'),
  competitors: z.array(Competitor).default([]),
  audience: z.string().optional(),
  locale: z.string().default('en'),
});

// Symbol = geometry on a square grid (default 24 units). Shapes are drawn in order;
// op "subtract" cuts the shape out of everything drawn before it.
export const Shape = z.discriminatedUnion('type', [
  z.object({ type: z.literal('circle'), cx: z.number(), cy: z.number(), r: z.number() }),
  z.object({ type: z.literal('rect'), x: z.number(), y: z.number(), w: z.number(), h: z.number(), rx: z.number().default(0) }),
  z.object({ type: z.literal('polygon'), points: z.array(z.tuple([z.number(), z.number()])).min(3) }),
  z.object({ type: z.literal('arc'), cx: z.number(), cy: z.number(), r: z.number(), start: z.number(), end: z.number(), width: z.number() }),
  z.object({ type: z.literal('path'), d: z.string() }),
]).and(z.object({
  op: z.enum(['add', 'subtract']).default('add'),
  fill: z.string().default('primary').describe('palette role or #hex'),
  transform: z.string().optional().describe('SVG transform in grid units, e.g. "translate(2 0)"'),
}));

export const Symbol = z.object({
  grid: z.number().int().default(24),
  shapes: z.array(Shape).min(1),
  meaning: z.string().describe('What it is, said out loud in one line'),
});

export const Wordmark = z.object({
  text: z.string(),
  font: z.string().describe('id from list_fonts'),
  weight: z.number().default(500),
  tracking: z.number().default(0).describe('em/1000'),
  case: z.enum(['as-is', 'lower', 'upper']).default('as-is'),
  tweak: z.object({
    letter: z.number().int().describe('index of the letter to redraw'),
    kind: z.enum(['cut', 'extend', 'swap-symbol', 'notch', 'join']),
    note: z.string().optional(),
  }).optional(),
});

export const Colour = z.object({
  name: z.string(),
  hex,
  role: z.enum(['ink', 'paper', 'primary', 'accent', 'support']),
  share: z.number().min(0).max(100).describe('percent of use'),
  note: z.string().optional(),
});

export const World = z.object({
  gradient: z.object({ stops: z.array(hex).min(2), angle: z.number().default(135), grain: z.number().min(0).max(1).default(0.35) }).optional(),
  pattern: z.object({ kind: z.enum(['repeat', 'scatter', 'stripe', 'crop']), scale: z.number().default(1) }).optional(),
  images: z.array(z.string()).default([]).describe('absolute paths of the owner\'s photos'),
  treatment: z.enum(['duotone', 'tritone', 'riso', 'screenprint', 'blocks', 'none']).default('duotone'),
  keepWarmth: z.boolean().optional().describe('Print the subject in the palette colour nearest its own (food, skin); off = brand colours lead'),
});

export const BrandSpec = z.object({
  slug: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string(),
  business: Business,
  sentence: z.string().describe('The idea in one sentence, using only facts given'),
  tagline: z.string().optional(),
  direction: z.object({ title: z.string(), rationale: z.string() }).optional(),
  symbol: Symbol,
  wordmark: Wordmark,
  palette: z.array(Colour).min(3).max(8),
  type: z.object({ display: z.string(), text: z.string(), detail: z.string().optional() }),
  world: World.default({}),
  applications: z.array(z.enum(['bag', 'cup', 'sign', 'app', 'van', 'social', 'card', 'poster', 'tote', 'packaging'])).default(['sign', 'social', 'card']),
});

export function parseSpec(input) {
  return BrandSpec.parse(input);
}

export function colourByRole(spec, role) {
  if (role?.startsWith('#')) return role;
  return spec.palette.find((c) => c.role === role)?.hex ?? spec.palette[0].hex;
}
