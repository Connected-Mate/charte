// Where brands are saved when the caller gives no folder: CHARTE_OUT, else ~/Documents/Charte.
// Never the process's working folder (an MCP server often runs from the home folder).
import os from 'node:os';
import path from 'node:path';

export const outRoot = () => path.resolve(process.env.CHARTE_OUT ?? path.join(os.homedir(), 'Documents', 'Charte'));
export const brandDir = (slug) => path.join(outRoot(), slug);
