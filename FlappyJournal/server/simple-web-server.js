// The browser talks to this origin. Only the journal API routes below reach
// the upstream service. The API verifies the bearer token on every read/write.
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { stat } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';

const root = fileURLToPath(new URL('../public/', import.meta.url));
const api = new URL(process.env.API_URL || 'http://127.0.0.1:3000');
const allowed = {
  GET: /^\/(?:auth\/method|core\/status|realities(?:\/[A-Za-z0-9_-]+)?)$/,
  POST: /^\/(?:login|core\/context|realities)$/
};
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png':'image/png', '.woff2':'font/woff2' };

function json(res, code, body) {
  res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' });
  res.end(JSON.stringify(body));
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    const pathname = url.pathname;
    if (pathname === '/health' && req.method === 'GET') return json(res, 200, { status: 'healthy', service: 'web-app' });
    if (pathname.startsWith('/api/')) {
      const route = pathname.slice(4);
      if (!allowed[req.method]?.test(route)) return json(res, 404, { error: 'Unknown API route' });
      const headers = { accept: 'application/json' };
      if (req.headers.authorization) headers.authorization = req.headers.authorization;
      let body;
      if (req.method === 'POST') {
        if (req.headers['content-type']?.split(';')[0] !== 'application/json') return json(res, 415, { error: 'Expected JSON' });
        const chunks = [];
        let length = 0;
        for await (const chunk of req) {
          length += chunk.length;
          if (length > 100 * 1024) return json(res, 413, { error: 'Request too large' });
          chunks.push(chunk);
        }
        body = Buffer.concat(chunks);
        headers['content-type'] = 'application/json';
      }
      const upstream = await fetch(new URL(route, api), { method: req.method, headers, body, redirect: 'error', signal: AbortSignal.timeout(12000) });
      res.writeHead(upstream.status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      if (upstream.body) await pipeline(Readable.fromWeb(upstream.body), res);
      else res.end();
      return;
    }
    if (!['GET','HEAD'].includes(req.method)) return json(res, 405, { error: 'Method unavailable' });
    let file;
    if (pathname === '/' || pathname === '/auth') file = path.join(root, 'index.html');
    else if (/^\/assets\/[a-zA-Z0-9._-]+$/.test(pathname)) file = path.join(root, pathname);
    else return json(res, 404, { error: 'Page not found' });
    const info = await stat(file).catch(() => null);
    if (!info?.isFile()) return json(res, 404, { error: 'File not found' });
    res.writeHead(200, { 'content-length': info.size, 'content-type': mime[path.extname(file)] || 'application/octet-stream',
      'content-security-policy': "default-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'",
      'x-content-type-options': 'nosniff', 'cache-control': pathname.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache' });
    if (req.method === 'HEAD') return res.end();
    await pipeline(createReadStream(file), res);
  } catch {
    if (!res.headersSent) json(res, 502, { error: 'Upstream service unavailable' });
    else res.destroy();
  }
});
server.listen(Number(process.env.PORT || 3000), process.env.HOST || '0.0.0.0');
