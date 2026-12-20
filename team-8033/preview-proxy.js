// Local preview of the modded game for browsers that cannot load extensions (the Claude app's browser pane).
// It fetches the game's pages and files from https://rebuilt.frsim.com (read only: GET and HEAD), and adds to each HTML page what the
// extension would add: the settings attributes the bridge writes, and guard.js as the first script. The extension's own files are
// served from ../mods/extension (the built extension) under /__ext/. Nothing is sent to the game's site except the page and file requests themselves.
// Use: node preview/proxy.js [port]   then open http://localhost:<port>/
'use strict';
const http = require('http'), https = require('https'), fs = require('fs'), path = require('path');
const PORT = +(process.argv[2] || process.env.PORT || 8033), UP = 'rebuilt.frsim.com', EXT = path.resolve(__dirname, '..', 'mods', 'extension');
const SETTINGS = JSON.stringify({ badge: true, phoenix: true, bruiser: true, spike: true, dumper: true, v: 2 });
const INJECT = '<script>(function(){var S=' + JSON.stringify(SETTINGS) + ';function a(){try{var h=document.documentElement;h.setAttribute("data-nix-ext-id","local-preview");' +
  'h.setAttribute("data-nix-ext-url",location.origin+"/__ext/");if(h.getAttribute("data-nix-settings")!==S)h.setAttribute("data-nix-settings",S);}catch(e){}}a();setInterval(a,1000);})();</script>' +
  '<script src="/__ext/guard.js"></script>';
const TYPES = { '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.bin': 'application/octet-stream', '.woff2': 'font/woff2', '.png': 'image/png', '.html': 'text/html; charset=utf-8', '.txt': 'text/plain; charset=utf-8' };

function serveExt(req, res, rel) {
  const file = path.resolve(EXT, decodeURIComponent(rel.split('?')[0]));
  if (file !== EXT && !file.startsWith(EXT + path.sep)) { res.writeHead(403); return res.end('forbidden'); }
  fs.stat(file, (e, st) => {
    if (e || !st.isFile()) { res.writeHead(404); return res.end('not found'); }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'content-length': st.size, 'cache-control': 'no-store', 'access-control-allow-origin': '*' });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file).pipe(res);
  });
}

function forward(req, res) {
  const headers = {};
  for (const k of ['accept', 'accept-language', 'user-agent', 'range', 'if-none-match', 'if-modified-since', 'rsc', 'next-router-state-tree', 'next-router-prefetch', 'next-router-segment-prefetch', 'next-url']) if (req.headers[k]) headers[k] = req.headers[k];
  headers.host = UP; headers['accept-encoding'] = 'identity';
  const up = https.request({ host: UP, port: 443, method: req.method, path: req.url, headers }, (r) => {
    const h = Object.assign({}, r.headers);
    for (const k of ['content-security-policy', 'content-security-policy-report-only', 'strict-transport-security', 'set-cookie', 'alt-svc', 'report-to', 'nel', 'transfer-encoding', 'connection']) delete h[k];
    if (h.location) h.location = String(h.location).replace('https://' + UP, '');
    const html = /text\/html/i.test(String(h['content-type'] || '')) && req.method === 'GET' && r.statusCode === 200;
    if (!html) { res.writeHead(r.statusCode, h); return r.pipe(res); }
    const parts = []; r.on('data', (d) => parts.push(d));
    r.on('end', () => {
      let s = Buffer.concat(parts).toString('utf8');
      const m = /<head[^>]*>/i.exec(s);
      s = m ? s.slice(0, m.index + m[0].length) + INJECT + s.slice(m.index + m[0].length) : INJECT + s;
      const out = Buffer.from(s, 'utf8'); delete h['content-length']; delete h['content-encoding']; delete h.etag; h['content-length'] = out.length; h['cache-control'] = 'no-store';
      res.writeHead(200, h); res.end(out);
    });
  });
  up.on('error', (e) => { if (!res.headersSent) res.writeHead(502, { 'content-type': 'text/plain' }); res.end('preview proxy: ' + e.message); });
  up.end();
}

http.createServer((req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, { 'content-type': 'text/plain' }); return res.end('the preview only reads from the game site'); }
  if (req.url.startsWith('/__ext/')) return serveExt(req, res, req.url.slice(7));
  forward(req, res);
}).listen(PORT, '127.0.0.1', () => console.log('FRS Mods preview: http://localhost:' + PORT + '/  (game from https://' + UP + ', mod from ' + EXT + ')'));
