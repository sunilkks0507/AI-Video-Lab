import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createLab } from '../server/index.js';

const listen = (server) => new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(`http://127.0.0.1:${server.address().port}`)));
const SECRET = 'test-key-not-real';

async function lab(t, env = {}) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lab-'));
  const server = createLab({ dataDir, env });
  const url = await listen(server);
  t.after(() => { server.closeAllConnections(); server.close(); fs.rmSync(dataDir, { recursive: true }); });
  const call = async (method, route, body, headers = { 'X-Lab': '1' }) => {
    const res = await fetch(url + route, { method, headers, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) });
    return { status: res.status, body: await res.json() };
  };
  return { url, call, dataDir };
}

// A stand-in for fal.ai, so tests never spend money.
async function fakeFal(t) {
  const seen = [];
  const reply = { submit: 200 };
  const server = http.createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    seen.push({ method: req.method, url: req.url, auth: req.headers.authorization, body: body && JSON.parse(body) });
    if (req.url === '/video.mp4') { res.end('fake video'); return; }
    const base = `http://${req.headers.host}`;
    const status = req.method === 'POST' ? reply.submit : 200;
    const answers = { '/status': { status: 'COMPLETED' }, '/result': { video: { url: `${base}/video.mp4` } } };
    res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(status >= 400 ? { detail: 'refused' } : answers[req.url] ?? { status_url: `${base}/status`, response_url: `${base}/result` }));
  });
  process.env.FAL_QUEUE_URL = await listen(server);
  t.after(() => { server.closeAllConnections(); server.close(); delete process.env.FAL_QUEUE_URL; });
  return { seen, reply };
}
const order = (more) => ({ id: 'job-1', provider: 'fal-pixverse-v6', prompt: 'A cat jumps.', negative: 'text', settings: { mode: 'text-to-video', aspect: '16:9', resolution: '720p', duration: 5, audio: false }, ...more });

test('saves, reloads and deletes records and clips', async (t) => {
  const { url, call, dataDir } = await lab(t);
  const { body: { clip } } = await call('POST', '/api/clips?name=a.MP4', '0123456789');
  await call('PUT', '/api/data/items/i1', { title: 'One', clip });
  assert.equal(JSON.parse(fs.readFileSync(path.join(dataDir, 'items.json'))).i1.title, 'One');
  const part = await fetch(`${url}/clips/${clip}`, { headers: { Range: 'bytes=2-4' } });
  assert.equal(part.status, 206);
  assert.equal(await part.text(), '234');
  assert.equal((await fetch(`${url}/clips/${clip}`, { headers: { Range: 'bytes=99-' } })).status, 416);
  await call('DELETE', '/api/data/items/i1');
  assert.equal((await call('GET', '/api/data')).body.items.length, 0);
  assert.equal((await fetch(`${url}/clips/${clip}`)).status, 404);
});

test('refuses other sites, other file types and paths outside the lab', async (t) => {
  const { url, call } = await lab(t);
  assert.equal((await call('PUT', '/api/data/items/i1', { a: 1 }, {})).status, 403);
  assert.equal((await call('POST', '/api/clips?name=page.html', 'x')).status, 415);
  assert.equal((await call('POST', '/api/clips?name=a.mp4', '')).status, 400);
  assert.equal((await call('PUT', '/api/data/jobs/j1', { usd: -100 })).status, 404);
  const raw = (route, host) => new Promise((resolve) => { const u = new URL(url); http.get({ host: u.hostname, port: u.port, path: route, headers: host ? { Host: host } : {} }, (res) => { res.resume(); resolve(res.statusCode); }); });
  assert.equal(await raw('/', 'evil.example'), 403);
  assert.equal(await raw('/..%2f.env.example'), 404);
  assert.equal(await raw('/%2e%2e/package.json'), 404);
  assert.equal(await raw('/clips/..%2fitems.json'), 404);
});

test('works with no key and never sends a key to the page', async (t) => {
  const without = await lab(t);
  assert.equal((await without.call('GET', '/api/data')).body.providers[0].configured, false);
  await without.call('PUT', '/api/data/settings/main', { monthlyCap: 5 });
  assert.equal((await without.call('POST', '/api/jobs', order({ confirmedUsd: 0.225 }))).status, 400);
  const withKey = await lab(t, { FAL_KEY: SECRET });
  const { body } = await withKey.call('GET', '/api/data');
  assert.equal(body.providers[0].configured, true);
  assert.ok(!JSON.stringify(body).includes(SECRET));
});

test('a paid clip needs a confirmed price and room under the limit, and is sent once', async (t) => {
  const fal = await fakeFal(t);
  const { call } = await lab(t, { FAL_KEY: SECRET });
  assert.equal((await call('POST', '/api/estimate', order())).body.usd, 0.225);
  assert.equal((await call('POST', '/api/jobs', order())).status, 402, 'no confirmation');
  assert.equal((await call('POST', '/api/jobs', order({ confirmedUsd: 0.1 }))).status, 402, 'wrong price');
  assert.equal((await call('POST', '/api/jobs', order({ confirmedUsd: 0.225 }))).status, 402, 'the limit starts at zero');
  assert.equal(fal.seen.length, 0, 'nothing was sent');

  await call('PUT', '/api/data/settings/main', { monthlyCap: 0.4 });
  const [first, second] = await Promise.all([call('POST', '/api/jobs', order({ confirmedUsd: 0.225 })), call('POST', '/api/jobs', order({ confirmedUsd: 0.225 }))]);
  assert.deepEqual([first.status, second.status].sort(), [200, 409]);
  assert.equal(fal.seen.length, 1);
  assert.equal(fal.seen[0].url, '/fal-ai/pixverse/v6/text-to-video');
  assert.equal(fal.seen[0].auth, `Key ${SECRET}`);
  assert.deepEqual(fal.seen[0].body, { prompt: 'A cat jumps.', negative_prompt: 'text', resolution: '720p', duration: 5, generate_audio_switch: false, aspect_ratio: '16:9' });

  const done = (await call('GET', '/api/jobs/job-1')).body;
  assert.equal(done.status, 'done');
  assert.match(done.clip, /\.mp4$/);
  assert.equal(fal.seen.at(-1).auth, undefined, 'the key is not sent when downloading');
  assert.equal((await call('GET', '/api/budget')).body.spent, 0.225);
  assert.equal((await call('POST', '/api/jobs', order({ id: 'job-2', confirmedUsd: 0.225 }))).status, 402, 'over the limit');
});

test('a refused job is not counted, but an unclear failure is', async (t) => {
  const fal = await fakeFal(t);
  const { call } = await lab(t, { FAL_KEY: SECRET });
  await call('PUT', '/api/data/settings/main', { monthlyCap: 5 });
  fal.reply.submit = 422;
  assert.equal((await call('POST', '/api/jobs', order({ confirmedUsd: 0.225 }))).body.status, 'failed');
  assert.equal((await call('GET', '/api/budget')).body.spent, 0);
  fal.reply.submit = 500;
  await call('POST', '/api/jobs', order({ id: 'job-2', confirmedUsd: 0.225 }));
  assert.equal((await call('GET', '/api/budget')).body.spent, 0.225);
});

test('a damaged data file stops the lab instead of being overwritten', () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lab-'));
  fs.writeFileSync(path.join(dataDir, 'items.json'), '{"a":');
  assert.throws(() => createLab({ dataDir }), /damaged/);
  assert.equal(fs.readFileSync(path.join(dataDir, 'items.json'), 'utf8'), '{"a":');
  fs.rmSync(dataDir, { recursive: true });
});
