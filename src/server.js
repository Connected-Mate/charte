#!/usr/bin/env node
// Charte MCP server (stdio). Every file in src/tools/ exports
//   export const tools = [{ name, description, inputSchema /* zod raw shape */, handler }]
// handler(args) returns an MCP result: { content: [{ type: 'text'|'image', ... }] }.
import { readdir } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const server = new McpServer(
  { name: 'charte', version: '0.1.0' },
  {
    instructions:
      'Charte makes a brand like a real studio. Order: brand_start (write the one-sentence idea from the owner\'s facts, offer 3 directions) → colour_space → list_fonts/set_wordmark → draw_symbol → brand_world → check_brand → render_board → render_book → export_brand → blind_test. Never draw before the sentence exists. Avoid the four default brands (artisan, startup, monogram, luxury).',
  },
);

const files = (await readdir(path.join(here, 'tools'))).filter((f) => f.endsWith('.js')).sort();
for (const f of files) {
  const mod = await import(pathToFileURL(path.join(here, 'tools', f)).href);
  for (const t of mod.tools ?? []) {
    server.registerTool(t.name, { description: t.description, inputSchema: t.inputSchema }, async (args) => {
      try {
        return await t.handler(args, { server });
      } catch (err) {
        return { isError: true, content: [{ type: 'text', text: `${t.name} failed: ${err.message}` }] };
      }
    });
  }
}

await server.connect(new StdioServerTransport());
