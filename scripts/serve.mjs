// Minimal static server for `out/` with Cloudflare Pages-style clean URLs (/posts → posts.html).
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';

const root = path.resolve(process.argv[2] ?? 'out');
const port = Number(process.env.PORT ?? 4173);
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.xml': 'application/xml',
  '.txt': 'text/plain',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
  '.pf_meta': 'application/octet-stream',
  '.pf_index': 'application/octet-stream',
  '.pf_fragment': 'application/octet-stream',
  '.pf_filter': 'application/octet-stream',
};
async function isFile(p) {
  try {
    return (await stat(p)).isFile();
  } catch {
    return false;
  }
}

createServer(async (req, res) => {
  const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const base = path.join(root, url);
  if (!base.startsWith(root)) {
    res.writeHead(403).end();
    return;
  }
  const candidates = [base, base + '.html', path.join(base, 'index.html')];
  for (const c of candidates) {
    if (await isFile(c)) {
      res.writeHead(200, { 'content-type': types[path.extname(c)] ?? 'application/octet-stream' });
      res.end(await readFile(c));
      return;
    }
  }
  const nf = path.join(root, '404.html');
  res.writeHead(404, { 'content-type': 'text/html; charset=utf-8' });
  res.end((await isFile(nf)) ? await readFile(nf) : 'Not found');
}).listen(port, () => console.log(`Serving ${root} at http://localhost:${port}`));
