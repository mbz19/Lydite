// Minimal static server for `out/` with Cloudflare Pages-style clean URLs (/posts → posts.html).
// Text responses are gzipped when the client accepts it, as Cloudflare does, so Lighthouse measures real transfer sizes.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { gzipSync } from 'node:zlib';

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
const compressible = new Set(['.html', '.js', '.css', '.json', '.svg', '.xml', '.txt', '.wasm']);

function send(req, res, status, file, body) {
  const ext = path.extname(file);
  const headers = { 'content-type': types[ext] ?? 'application/octet-stream' };
  if (compressible.has(ext) && /\bgzip\b/.test(req.headers['accept-encoding'] ?? '')) {
    body = gzipSync(body);
    headers['content-encoding'] = 'gzip';
    headers.vary = 'Accept-Encoding';
  }
  res.writeHead(status, headers);
  res.end(body);
}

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
      send(req, res, 200, c, await readFile(c));
      return;
    }
  }
  const nf = path.join(root, '404.html');
  send(req, res, 404, nf, (await isFile(nf)) ? await readFile(nf) : Buffer.from('Not found'));
}).listen(port, () => console.log(`Serving ${root} at http://localhost:${port}`));
