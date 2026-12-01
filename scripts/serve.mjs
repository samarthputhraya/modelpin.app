// Serve dist/ the way GitHub Pages does: under SITE_BASE, directories as index.html, 404.html for
// a missing path. Usage: node scripts/serve.mjs [port]   (also imported by the gates)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.json': 'application/json', '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.atom': 'application/atom+xml',
};

export function base() {
  const b = process.env.SITE_BASE || '/';
  return b.endsWith('/') ? b : b + '/';
}

/** Map a request path to a file in dist/, or null. */
export function resolveFile(urlPath) {
  const b = base();
  let p = decodeURIComponent(urlPath.split('?')[0].split('#')[0]);
  if (!p.startsWith(b)) return null;
  p = '/' + p.slice(b.length);
  let f = path.join(ROOT, p);
  if (!f.startsWith(ROOT)) return null;
  if (p.endsWith('/')) f = path.join(f, 'index.html');
  return fs.existsSync(f) && fs.statSync(f).isFile() ? f : null;
}

export function serve(port = 4321) {
  const server = http.createServer((req, res) => {
    const u = req.url || '/';
    const b = base();
    if (u === b.slice(0, -1)) { res.writeHead(301, { location: b }); return res.end(); }
    let f = resolveFile(u);
    if (!f && !path.extname(u.split('?')[0]) && !u.split('?')[0].endsWith('/') && resolveFile(u.split('?')[0] + '/')) {
      res.writeHead(301, { location: u.split('?')[0] + '/' });
      return res.end();
    }
    let status = 200;
    if (!f) { status = 404; f = path.join(ROOT, '404.html'); if (!fs.existsSync(f)) { res.writeHead(404); return res.end('not found'); } }
    res.writeHead(status, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
    fs.createReadStream(f).pipe(res);
  });
  return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve(server)));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const port = Number(process.argv[2] || 4321);
  serve(port).then(() => console.log(`serving dist/ at http://127.0.0.1:${port}${base()}`));
}
