// Plays the game on this PC only. Run: node serve.mjs, then open http://127.0.0.1:8140/
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'
const root = import.meta.dirname, type = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.ttf': 'font/ttf', '.png': 'image/png', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg' }
http.createServer((q, r) => {
  const f = path.join(root, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html'))
  if (!f.startsWith(root + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { r.writeHead(404); return r.end() }
  r.writeHead(200, { 'content-type': type[path.extname(f)] || 'text/plain', 'cache-control': 'no-store' }); fs.createReadStream(f).pipe(r)
}).listen(8140, '127.0.0.1', () => console.log('http://127.0.0.1:8140/'))
