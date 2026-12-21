// Lends the game to an iPad on the same Wi-Fi. Needs only Node: `node scripts/host.mjs`
import { createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Only these files are ever handed out.
const FILES = { 'index.html': 'text/html; charset=utf-8', 'sw.js': 'text/javascript', 'manifest.webmanifest': 'application/manifest+json', 'icon-180.png': 'image/png', 'icon-512.png': 'image/png' };
const root = resolve(import.meta.dirname, '..');

export const makeServer = () => createServer((req, res) => {
  const name = new URL(req.url ?? '/', 'http://x').pathname.slice(1) || 'index.html';
  if (!Object.hasOwn(FILES, name)) { res.writeHead(404).end('Not found'); return; }
  const file = join(root, name);
  res.writeHead(200, { 'content-type': FILES[name], 'content-length': statSync(file).size, 'cache-control': 'no-cache' });
  createReadStream(file).pipe(res);
});

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT ?? 4180);
  makeServer().listen(port, '0.0.0.0', () => {
    const ips = Object.values(networkInterfaces()).flat().filter((n) => n && n.family === 'IPv4' && !n.internal).map((n) => n.address);
    console.log('PTCG Learn is ready. On the iPad, open Safari and go to:\n');
    for (const ip of ips) console.log(`   http://${ip}:${port}`);
    console.log(`\nOn this computer: http://localhost:${port}\nPress Control-C to stop.`);
  });
}
