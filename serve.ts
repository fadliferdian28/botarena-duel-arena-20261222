// Tiny static server for local viewing: `node serve.ts`, then open
// http://localhost:8080 (serves game/; ES modules need http, not file://).
import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(fileURLToPath(new URL('.', import.meta.url)), 'game');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };

createServer((request, response) => {
  const path = (request.url || '/').split('?')[0];
  const file = join(root, path === '/' ? 'index.html' : path);
  if (!existsSync(file)) { response.writeHead(404); response.end('not found'); return; }
  response.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream' });
  response.end(readFileSync(file));
}).listen(8080, () => console.log('BotArena at http://localhost:8080'));
