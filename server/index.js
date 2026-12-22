// A small local server with no packages to install. It listens on this computer only.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import { openStore, validId } from './store.js';
import { fail, paidJobs } from './paid.js';
import { providers as defaultProviders } from './providers/index.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const MAX_UPLOAD = 1024 ** 3;
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8',
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp',
};
const UPLOADS = ['.mp4', '.webm', '.mov', '.png', '.jpg', '.webp'];
// The page may write these. Jobs are written by the server alone.
const WRITABLE = ['items', 'log', 'boards', 'lessons', 'settings'];

export function createLab({ dataDir = path.join(root, 'data'), providers = defaultProviders, env = process.env } = {}) {
  const store = openStore(dataDir);

  async function writeClip(source, ext) {
    const name = `${randomUUID()}${ext}`;
    const file = path.join(store.clipsDir, name);
    let size = 0;
    const limit = new Transform({
      transform(chunk, _enc, done) {
        size += chunk.length;
        done(size > MAX_UPLOAD ? fail(413, 'That file is larger than 1 GB.') : null, chunk);
      },
    });
    try {
      await pipeline(source, limit, fs.createWriteStream(file));
      if (!size) throw fail(400, 'That file is empty.');
    } catch (err) {
      fs.rmSync(file, { force: true });
      throw err;
    }
    return name;
  }

  const clipPath = (name) => {
    if (!/^[a-f0-9-]{36}\.[a-z0-9]{3,4}$/.test(name)) throw fail(404, 'Not found.');
    return path.join(store.clipsDir, name);
  };

  const paid = paidJobs({
    store, providers, env,
    async saveClip(url) {
      const res = await fetch(url, { signal: AbortSignal.timeout(300_000) });
      if (!res.ok || !res.body) throw fail(502, 'The clip is ready but could not be downloaded yet.');
      const ext = path.extname(new URL(url).pathname).toLowerCase();
      return writeClip(Readable.fromWeb(res.body), ['.mp4', '.webm', '.mov'].includes(ext) ? ext : '.mp4');
    },
    readImage(name) {
      const file = clipPath(name);
      const type = TYPES[path.extname(file)];
      if (!type?.startsWith('image/') || !fs.existsSync(file)) throw fail(400, 'The starting image is missing.');
      return `data:${type};base64,${fs.readFileSync(file).toString('base64')}`;
    },
  });

  async function readJson(req) {
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > 5e6) throw fail(413, 'Too much data.');
      chunks.push(chunk);
    }
    let value;
    try { value = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { /* handled below */ }
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw fail(400, 'Expected JSON.');
    return value;
  }

  function sendFile(req, res, file) {
    let stat;
    try { stat = fs.statSync(file); } catch { throw fail(404, 'Not found.'); }
    if (!stat.isFile()) throw fail(404, 'Not found.');
    const headers = { 'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream', 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-cache' };
    let start = 0;
    let end = stat.size - 1;
    let status = 200;
    const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
    if (range && (range[1] || range[2])) {
      if (range[1]) {
        start = Number(range[1]);
        if (range[2]) end = Math.min(end, Number(range[2]));
      } else start = Math.max(0, stat.size - Number(range[2]));
      if (start > end) {
        res.writeHead(416, { 'Content-Range': `bytes */${stat.size}` }).end();
        return;
      }
      status = 206;
      headers['Content-Range'] = `bytes ${start}-${end}/${stat.size}`;
    }
    headers['Content-Length'] = Math.max(0, end - start + 1);
    res.writeHead(status, headers);
    if (req.method === 'HEAD' || stat.size === 0) { res.end(); return; }
    pipeline(fs.createReadStream(file, { start, end }), res).catch(() => {});
  }

  async function api(req, url) {
    const [, , area, name, id] = url.pathname.split('/');
    const route = `${req.method} ${area}`;

    if (route === 'GET data') {
      const data = Object.fromEntries(WRITABLE.map((c) => [c, store.all(c)]));
      return { ...data, providers: paid.list(), budget: paid.budget() };
    }
    if (area === 'data' && WRITABLE.includes(name) && validId(id ?? '')) {
      if (req.method === 'PUT') return store.put(name, { ...(await readJson(req)), id });
      if (req.method === 'DELETE') {
        const old = store.get(name, id);
        store.remove(name, id);
        if (name === 'items') {
          for (const clip of [old?.clip, old?.image].filter(Boolean)) {
            if (!store.all('items').some((i) => i.clip === clip || i.image === clip)) fs.rmSync(clipPath(clip), { force: true });
          }
        }
        return { ok: true };
      }
    }
    if (route === 'POST clips') {
      let ext = path.extname(url.searchParams.get('name') ?? '').toLowerCase();
      if (ext === '.jpeg') ext = '.jpg';
      if (!UPLOADS.includes(ext)) throw fail(415, 'Use an MP4, WebM or MOV video, or a PNG, JPG or WebP image.');
      return { clip: await writeClip(req, ext) };
    }
    if (route === 'POST estimate') return paid.estimate(await readJson(req));
    if (route === 'POST jobs') return paid.start(await readJson(req));
    if (route === 'GET jobs') return paid.status(name);
    if (route === 'GET budget') return paid.budget();
    throw fail(404, 'Not found.');
  }

  return http.createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' blob: data:; media-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'");
    try {
      // Other websites open in your browser must not be able to use this server.
      if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.host ?? '')) throw fail(403, 'Open the lab at localhost.');
      const read = req.method === 'GET' || req.method === 'HEAD';
      if (!read && req.headers['x-lab'] !== '1') throw fail(403, 'Requests must come from the lab page.');

      const url = new URL(req.url, 'http://localhost');
      if (url.pathname.startsWith('/api/')) {
        const body = await api(req, url);
        res.writeHead(200, { 'Content-Type': TYPES['.json'], 'Cache-Control': 'no-store' }).end(JSON.stringify(body));
      } else if (!read) {
        throw fail(405, 'Not allowed.');
      } else if (url.pathname.startsWith('/clips/')) {
        sendFile(req, res, clipPath(url.pathname.slice(7)));
      } else {
        const pub = path.join(root, 'public');
        const file = path.join(pub, path.normalize(decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname)));
        if (!file.startsWith(pub + path.sep)) throw fail(404, 'Not found.');
        sendFile(req, res, file);
      }
    } catch (err) {
      const status = err instanceof URIError ? 400 : err.status ?? 500;
      if (status === 500) console.error(err);
      if (res.headersSent) { res.destroy(); return; }
      if (!req.complete) res.setHeader('Connection', 'close');
      res.writeHead(status, { 'Content-Type': TYPES['.json'] }).end(JSON.stringify({ error: err.message }));
    }
  });
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const envFile = path.join(root, '.env');
  if (fs.existsSync(envFile)) process.loadEnvFile(envFile);
  const port = Number(process.env.PORT) || 4321;
  const server = createLab({ dataDir: process.env.LAB_DATA_DIR || undefined });
  server.on('error', (err) => {
    console.error(err.code === 'EADDRINUSE' ? `Port ${port} is already in use. The lab may already be running. If not, set another PORT in .env.` : err.message);
    process.exit(1);
  });
  server.listen(port, '127.0.0.1', () => console.log(`AI Video Lab is running. Open http://localhost:${port}\nPress Ctrl+C to stop it.`));
}
