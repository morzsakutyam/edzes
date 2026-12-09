// Local test server: serves the app and a tiny fake of GitHub's "contents" API
// (GET/PUT with the same sha conflict rule), so sync can be tested without a real token.
// Run: node tools/dev-server.js [port]   then open http://localhost:8765/
// In the app: Settings → Sync → Advanced → API address = http://localhost:8790/mockgh
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.join(__dirname, '..');
const PORT = Number(process.argv[2]) || 8765;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const files = new Map(); // fake repo: path -> { content(base64), sha }

function send(res, code, body, type = 'application/json') {
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': 'GET,PUT,OPTIONS' });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (req.method === 'OPTIONS') return send(res, 204, '');
  const m = url.pathname.match(/^\/mockgh\/repos\/([^/]+)\/([^/]+)\/contents\/(.+)$/);
  if (m) {
    if (!/^Bearer test-/.test(req.headers.authorization || '')) return send(res, 401, { message: 'Bad credentials' });
    const key = m.slice(1).join('/');
    if (req.method === 'GET') {
      const f = files.get(key);
      if (!f) return send(res, 404, { message: 'Not Found' });
      return send(res, 200, { sha: f.sha, content: f.content, encoding: 'base64' });
    }
    if (req.method === 'PUT') {
      let body = '';
      req.on('data', (d) => { body += d; });
      req.on('end', () => {
        const j = JSON.parse(body);
        const f = files.get(key);
        if ((f && j.sha !== f.sha) || (!f && j.sha)) return send(res, 409, { message: 'sha does not match' });
        const sha = crypto.createHash('sha1').update(j.content).digest('hex');
        files.set(key, { content: j.content, sha });
        console.log('mockgh PUT', key, Buffer.from(j.content, 'base64').length, 'bytes');
        send(res, f ? 200 : 201, { content: { sha } });
      });
      return;
    }
  }
  if (/^\/mockgh\/repos\/[^/]+\/[^/]+$/.test(url.pathname)) { // repository check
    if (!/^Bearer test-/.test(req.headers.authorization || '')) return send(res, 401, { message: 'Bad credentials' });
    return send(res, 200, { name: url.pathname.split('/').pop(), private: true });
  }
  if (url.pathname === '/mockgh/dump') return send(res, 200, Object.fromEntries([...files].map(([k, v]) => [k, JSON.parse(Buffer.from(v.content, 'base64').toString('utf8'))])));
  let p = path.normalize(decodeURIComponent(url.pathname)).replace(/^([/\\])+/, '');
  if (!p) p = 'index.html';
  const full = path.join(ROOT, p);
  if (!full.startsWith(ROOT)) return send(res, 403, 'forbidden', 'text/plain');
  fs.readFile(full, (err, data) => {
    if (err) return send(res, 404, 'not found', 'text/plain');
    send(res, 200, data, TYPES[path.extname(full)] || 'application/octet-stream');
  });
}).listen(PORT, '127.0.0.1', () => console.log('Edzés dev server on http://localhost:' + PORT + ' (this PC only)'));
