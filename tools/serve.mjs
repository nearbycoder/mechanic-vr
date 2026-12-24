import { createServer } from 'node:http';
import { statSync, createReadStream } from 'node:fs';
import { resolve, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
const types = {
  '.vtt': 'text/vtt',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.html': 'text/html',
  '.css': 'text/css',
  '.json': 'application/json',
  '.wasm': 'application/wasm',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.mp4': 'video/mp4',
  '.webmanifest': 'application/manifest+json',
};
export function serve(port = 0, host = '127.0.0.1', root = 'dist') {
  const base = resolve(root);
  const server = createServer((req, res) => {
    try {
      let path = decodeURIComponent(new URL(req.url, 'http://localhost/').pathname);
      if (path.endsWith('/')) path += 'index.html';
      const file = resolve(base, '.' + path);
      if (!file.startsWith(base + sep)) throw Error();
      const info = statSync(file);
      if (!info.isFile()) throw Error();
      const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '');
      const start = range ? Number(range[1]) : 0,
        end = range?.[2] ? Math.min(info.size - 1, Number(range[2])) : info.size - 1;
      if (end < start && info.size) {
        res.writeHead(416);
        res.end();
        return;
      }
      const headers = {
        'Content-Type': types[extname(file)] || 'application/octet-stream',
        'Cache-Control': 'no-store',
        'Content-Length': end - start + 1,
        'Accept-Ranges': 'bytes',
      };
      if (range) headers['Content-Range'] = 'bytes ' + start + '-' + end + '/' + info.size;
      res.writeHead(range ? 206 : 200, headers);
      if (req.method === 'HEAD' || info.size === 0) res.end();
      else createReadStream(file, { start, end }).pipe(res);
    } catch {
      res.writeHead(404);
      res.end('File not found');
    }
  });
  return new Promise((ok, fail) => server.once('error', fail).listen(port, host, () => ok(server)));
}
if (resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const server = await serve(Number(process.env.PORT || 4173));
  console.log('Mechanic VR at http://127.0.0.1:' + server.address().port + '/');
}
