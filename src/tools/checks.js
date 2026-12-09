// MCP tool: check_brand — the quality gates. Measures the spec, fixes nothing.
import { BrandSpec } from '../spec.js';
import { checkBrand } from '../lib/checks.js';

export const tools = [
  {
    name: 'check_brand',
    description:
      'Run the quality gates on a brand spec before rendering the board and the book. Checks: the sentence states only facts the owner gave; ' +
      'the symbol meaning is one concrete thing (not "represents growth and connection"); WCAG contrast of every text pair in use; ' +
      'the symbol still reads as a 16px favicon (not mush); every font is OFL; and the default-brand detector ' +
      '(artisan, startup, monogram, luxury: three shared features with one of them = go back to the sentence). ' +
      'Returns pass/fail per gate with the measured figures. Fix every failed gate, then run it again.',
    inputSchema: {
      spec: BrandSpec.describe('The full brand spec'),
    },
    handler: async ({ spec }) => {
      const result = await checkBrand(spec);
      const failed = result.items.filter((i) => !i.ok);
      const lines = [
        result.pass ? 'PASS: every gate is green. Next: render_board.' : `FAIL: ${failed.length} of ${result.items.length} gates. Fix them, then run check_brand again.`,
        '',
        ...result.items.map((i) => `${i.ok ? '[ok]  ' : '[FAIL]'} ${i.id}: ${i.detail}`),
      ];
      return {
        content: [{ type: 'text', text: lines.join('\n') }],
        structuredContent: result,
      };
    },
  },
];
