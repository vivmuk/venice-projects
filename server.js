'use strict';

/* Venice Projects — public showcase.
 * No key gate: the archive is meant to be read. The server is a small static
 * host with gzip, ETags and cache classes tuned per file type.
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const ROOT = __dirname;
const PORT = Number(process.env.PORT || 8080);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.txt': 'text/plain; charset=utf-8'
};

const COMPRESSIBLE = new Set(['.html', '.js', '.css', '.json', '.svg', '.txt']);

const SECURITY = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'SAMEORIGIN',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Content-Security-Policy': [
    "default-src 'self'",
    "img-src 'self' data:",
    "media-src 'self'",
    "script-src 'self' 'unsafe-inline' https://cdnjs.cloudflare.com",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    "connect-src 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'self'"
  ].join('; ')
};

/* gzip is deterministic for a given file version; keep a tiny cache so repeat
 * requests skip the compression cost. Keyed by path + mtime + size. */
const gzCache = new Map();

function cacheControl(ext) {
  if (ext === '.html') return 'no-cache';
  if (ext === '.mp4' || ext === '.webm') return 'public, max-age=604800';
  if (['.jpg', '.jpeg', '.png', '.webp', '.svg', '.ico'].includes(ext)) return 'public, max-age=86400';
  if (ext === '.woff2') return 'public, max-age=31536000, immutable';
  return 'public, max-age=600';
}

function send(res, status, body, headers = {}) {
  res.writeHead(status, { ...SECURITY, ...headers });
  res.end(body);
}

function notFound(res) {
  send(res, 404,
    '<!doctype html><meta charset="utf-8"><title>Not found</title>' +
    '<body style="margin:0;background:#05060a;color:#e8f0ff;font:16px/1.6 system-ui;display:grid;place-items:center;height:100vh">' +
    '<div style="text-align:center"><p style="letter-spacing:.3em;font-size:12px;color:#7a8699">404</p>' +
    '<p>That page is not in the archive. <a href="/" style="color:#00e5ff">Back to the projects</a>.</p></div>',
    { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
}

function redirect(res, location, status = 302) {
  send(res, status, '', { Location: location, 'Cache-Control': 'no-store' });
}

function serveFile(req, res, file, stat) {
  const ext = path.extname(file).toLowerCase();
  const etag = `W/"${stat.size.toString(16)}-${Math.floor(stat.mtimeMs).toString(16)}"`;
  const base = {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Cache-Control': cacheControl(ext),
    'ETag': etag,
    'Accept-Ranges': 'bytes',
    'Vary': 'Accept-Encoding'
  };

  if (req.headers['if-none-match'] === etag) {
    return send(res, 304, '', base);
  }

  const range = req.headers.range;
  if (range && /^bytes=/.test(range)) {
    const [rawStart, rawEnd] = range.replace(/bytes=/, '').split('-');
    const start = Number.isFinite(parseInt(rawStart, 10)) ? parseInt(rawStart, 10) : 0;
    const end = rawEnd ? Math.min(parseInt(rawEnd, 10), stat.size - 1) : stat.size - 1;
    if (!Number.isFinite(start) || start >= stat.size || end < start) {
      return send(res, 416, '', { ...base, 'Content-Range': `bytes */${stat.size}` });
    }
    res.writeHead(206, { ...SECURITY, ...base, 'Content-Range': `bytes ${start}-${end}/${stat.size}`, 'Content-Length': end - start + 1 });
    if (req.method === 'HEAD') return res.end();
    return fs.createReadStream(file, { start, end }).pipe(res);
  }

  const wantsGzip = COMPRESSIBLE.has(ext) && /\bgzip\b/.test(req.headers['accept-encoding'] || '');
  if (!wantsGzip) {
    res.writeHead(200, { ...SECURITY, ...base, 'Content-Length': stat.size });
    if (req.method === 'HEAD') return res.end();
    return fs.createReadStream(file).pipe(res);
  }

  const key = `${file}:${stat.size}:${stat.mtimeMs}`;
  let body = gzCache.get(key);
  if (!body) {
    body = zlib.gzipSync(fs.readFileSync(file), { level: 6 });
    if (gzCache.size > 64) gzCache.clear();
    gzCache.set(key, body);
  }
  res.writeHead(200, { ...SECURITY, ...base, 'Content-Encoding': 'gzip', 'Content-Length': body.length });
  if (req.method === 'HEAD') return res.end();
  res.end(body);
}

function serveStatic(req, res, pathname) {
  let rel = pathname === '/' ? '/index.html' : pathname;
  if (rel.endsWith('/')) rel += 'index.html';
  try {
    rel = decodeURIComponent(rel);
  } catch {
    return send(res, 400, 'Bad request', { 'Content-Type': 'text/plain; charset=utf-8' });
  }
  if (rel.includes('\0')) return send(res, 400, 'Bad request', { 'Content-Type': 'text/plain; charset=utf-8' });

  const file = path.normalize(path.join(ROOT, rel));
  if (!file.startsWith(ROOT + path.sep)) return send(res, 403, 'Forbidden', { 'Content-Type': 'text/plain; charset=utf-8' });

  fs.stat(file, (err, stat) => {
    if (!err && stat.isDirectory()) {
      const index = path.join(file, 'index.html');
      return fs.stat(index, (indexErr, indexStat) => {
        if (indexErr || !indexStat.isFile()) return notFound(res);
        serveFile(req, res, index, indexStat);
      });
    }
    if (err || !stat.isFile()) return notFound(res);
    serveFile(req, res, file, stat);
  });
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = url.pathname;

  if (pathname === '/health') {
    return send(res, 200, JSON.stringify({ status: 'ok', access: 'public' }),
      { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  }

  // Old private-archive links and bookmarks land home instead of a 404.
  if (pathname === '/login' || pathname === '/login.html' || pathname.startsWith('/api/')) {
    return redirect(res, '/', 301);
  }

  // One canonical URL per page: /films/ -> /films, so relative asset paths in a
  // page always resolve against the same base.
  if (pathname.length > 1 && pathname.endsWith('/')) {
    return redirect(res, pathname.slice(0, -1) + url.search, 301);
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return send(res, 405, 'Method not allowed', { 'Content-Type': 'text/plain; charset=utf-8', Allow: 'GET, HEAD' });
  }

  return serveStatic(req, res, pathname);
});

server.listen(PORT, () => {
  console.log(`Venice Projects (public) listening on ${PORT}`);
});
