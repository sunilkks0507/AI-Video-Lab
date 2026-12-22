// Walks through the lab in a real browser. Needs Playwright: npm install --no-save playwright && npx playwright install chromium
// Set SHOTS=folder to keep screenshots. No real paid service is contacted.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { createLab } from '../server/index.js';

const { chromium } = createRequire(import.meta.url)('playwright');
const shots = process.env.SHOTS;
if (shots) fs.mkdirSync(shots, { recursive: true });
const listen = (server) => new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(`http://127.0.0.1:${server.address().port}`)));
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lab-browser-'));
const env = {};
const server = createLab({ dataDir, env });
const url = await listen(server);

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1280, height: 860 }, permissions: ['clipboard-read', 'clipboard-write'] });
const page = await context.newPage();
const problems = [];
page.on('pageerror', (err) => problems.push(err.message));
page.on('console', (msg) => { if (msg.type() === 'error') problems.push(msg.text()); });
page.on('dialog', (dialog) => dialog.accept());
page.setDefaultTimeout(15000);

const shot = async (name) => { if (shots) await page.screenshot({ path: path.join(shots, `${name}.png`), fullPage: true }); };
const step = async (name, run) => { await run(); console.log(`ok  ${name}`); };
const button = (name) => page.getByRole('button', { name, exact: true });
const open = (hash) => page.goto(`${url}/#/${hash}`);
const data = async () => (await fetch(`${url}/api/data`)).json();

try {
  await step('opens on the first lesson and finishes it', async () => {
    await page.goto(url);
    await shot('learn');
    await page.getByRole('link', { name: 'Start the first lesson' }).click();
    for (const box of await page.getByRole('checkbox').all()) await box.check();
    await page.getByText('✓ Lesson done').waitFor();
    await shot('lesson');
  });

  await step('makes a practice preview from the lesson', async () => {
    await button('Open in the playground').click();
    await page.getByLabel('Length').selectOption('3');
    await button('Make a preview').click();
    await page.waitForURL(/library\//);
    const size = await page.locator('.stage video').evaluate((v) => new Promise((resolve) => { const done = () => resolve([v.videoWidth, v.videoHeight, v.error]); if (v.readyState) done(); else { v.onloadeddata = done; v.onerror = done; } }));
    assert.deepEqual(size, [960, 540, null]);
  });

  await step('changes one thing and compares the two', async () => {
    await page.getByLabel('Change', { exact: true }).selectOption('camera');
    await page.getByLabel('To', { exact: true }).fill('slow dolly in');
    await button('Make this variation').click();
    await page.getByText('changing only camera movement').waitFor();
    await button('Make a preview').click();
    await page.getByRole('link', { name: 'Compare the two' }).click();
    await page.getByText('Only one thing changed: camera movement').waitFor();
    await button('Play all from the start').click();
    await page.waitForTimeout(1500);
    const times = await page.locator('.sides video').evaluateAll((all) => all.map((v) => v.currentTime));
    assert.equal(times.length, 2);
    assert.ok(times.every((t) => t > 0.5) && Math.abs(times[0] - times[1]) < 0.3, `in step: ${times}`);
    await page.getByLabel('Which is better, and why?').fill('The dolly feels more alive');
    await button('Save to my log').click();
    await page.getByText('Saved to your log.').waitFor();
    await shot('compare');
  });

  await step('builds a prompt and coaches a weak one', async () => {
    await open('prompt');
    await button('Fill in an example').click();
    const text = page.getByLabel('Your prompt');
    assert.match(await text.inputValue(), /Avoid: text, logos/);
    await shot('prompt');
    await text.fill('make an amazing cinematic video of a dog');
    const low = Number(await page.locator('.total strong').textContent());
    await shot('coach');
    await button('Use this version').click();
    assert.ok(Number(await page.locator('.total strong').textContent()) > low + 20);
    await button('Rebuild from the fields').click();
    assert.match(await text.inputValue(), /elderly baker/);
    await button('Copy prompt').click();
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), await text.inputValue());
    await button('Use in the playground').click();
  });

  await step('uploads a clip made in another tool, after the consent question', async () => {
    await page.getByLabel('Tool', { exact: true }).selectOption('google-flow');
    await shot('playground');
    const file = path.join(dataDir, 'clips', fs.readdirSync(path.join(dataDir, 'clips'))[0]);
    await page.getByLabel('Choose the finished video').setInputFiles(file);
    await page.getByText('First answer the question about real people').waitFor();
    assert.equal((await data()).items.length, 2);
    await page.getByLabel('A real person', { exact: true }).check();
    await page.getByLabel('Choose the finished video').setInputFiles(file);
    await page.getByText('Confirm that you have permission').waitFor();
    await page.getByLabel('None of these').check();
    await page.getByLabel('Choose the finished video').setInputFiles(file);
    await page.waitForURL(/library\//);
  });

  await step('scores, tags and finds it again after a reload', async () => {
    const scores = [4, 2, 4, 5, 0, 3];
    const names = ['Prompt match', 'Motion', 'Consistency', 'Visual quality', 'Audio', 'Storytelling'];
    for (const [i, name] of names.entries()) await page.getByRole('group', { name }).getByLabel(scores[i] ? String(scores[i]) : 'n/a', { exact: true }).check();
    await button('Save scores').click();
    await page.getByText('Scores saved.').waitFor();
    await page.getByLabel('What failed').fill('Hands melted into the tray');
    await button('Add to log').click();
    await page.getByLabel('Tags').fill('Bakery, first try');
    await page.getByLabel('Notes').fill('Try fewer hands');
    await page.getByLabel('Title').focus();
    await page.waitForTimeout(300);
    await page.reload();
    assert.equal(await page.getByLabel('Tags').inputValue(), 'bakery, first try');
    await shot('item');
    await open('library');
    await page.getByLabel('Search').fill('melted');
    await page.getByText('1 of 3 shown').waitFor();
    await page.getByLabel('Search').fill('');
    await shot('library');
  });

  await step('makes a storyboard, a shot and plays the story', async () => {
    await open('storyboard');
    await page.getByLabel('Your idea in one sentence').fill('A shy robot learns to dance');
    await page.getByLabel('Main character or product').fill('a small round robot with a dented blue body');
    await page.getByLabel('Place').fill('in an empty hall with wooden floors');
    await page.getByLabel('But then…').fill('the music stops');
    await button('Create the storyboard').click();
    await page.getByRole('heading', { name: 'A shy robot learns to dance' }).waitFor();
    assert.equal(await page.locator('.shot').count(), 4);
    await page.getByLabel('Character or product').fill('a tall green robot');
    await page.getByLabel('Character or product').blur();
    await page.locator('.shot .prompt', { hasText: 'A tall green robot' }).nth(3).waitFor();
    await shot('storyboard');
    await button('Make this shot').first().click();
    await page.getByText('will be added to your storyboard').waitFor();
    await button('Make a preview').click();
    await page.waitForURL(/library\//);
    await page.goto(`${url}/#/storyboard/${(await data()).boards[0].id}`);
    await button('Play story').click();
    await page.getByText('clip 1 of 1 (3 shots have no clip yet)').waitFor();
    await button('Close').click();
    await page.getByText('Get a more original story').click();
    await page.getByLabel('Answer').fill('{"hero":"a red fox","shots":[{"purpose":"Hook","seconds":4,"shot":"Close-up","camera":"static camera","action":"sniffs the snow","line":"","audio":"wind"}]}');
    await button('Use this answer').click();
    await page.locator('.shot .prompt', { hasText: 'A red fox sniffs the snow' }).waitFor();
  });

  await step('shows progress and the weakest skill', async () => {
    const base = (await data()).items.find((i) => i.scoredAt);
    for (let i = 1; i <= 5; i++) await fetch(`${url}/api/data/items/extra${i}`, { method: 'PUT', headers: { 'X-Lab': '1' }, body: JSON.stringify({ ...base, title: `Test clip ${i}`, scores: { prompt: 4, motion: 2, consistency: 3, visual: Math.min(5, 2 + i), audio: null, story: 3 + (i % 3) }, scoredAt: `2027-01-0${i}T10:00:00Z` }) });
    await page.reload();
    await open('progress');
    await page.getByRole('heading', { name: 'Motion', exact: true }).waitFor();
    await page.locator('.plot').hover();
    assert.ok(await page.locator('.tip').isVisible());
    await shot('progress');
  });

  await step('lists the tools with picks and sources', async () => {
    await open('tools');
    await page.locator('.picks a').first().click();
    assert.ok(await page.locator('#tool-google-flow dl').isVisible());
    await shot('tools');
  });

  await step('asks before spending, using a stand-in for the paid service', async () => {
    let sent = 0;
    const fal = http.createServer((req, res) => {
      const base = `http://${req.headers.host}`;
      if (req.url === '/v.webm') { res.end(fs.readFileSync(path.join(dataDir, 'clips', fs.readdirSync(path.join(dataDir, 'clips')).find((f) => f.endsWith('.webm'))))); return; }
      if (req.method === 'POST') sent += 1;
      req.resume();
      res.end(JSON.stringify(req.url === '/s' ? { status: 'COMPLETED' } : req.url === '/r' ? { video: { url: `${base}/v.webm` } } : { status_url: `${base}/s`, response_url: `${base}/r` }));
    });
    process.env.FAL_QUEUE_URL = await listen(fal);
    await open('prompt');
    await button('Fill in an example').click();
    await button('Use in the playground').click();
    await page.getByLabel('Tool', { exact: true }).selectOption('fal-pixverse-v6');
    await page.getByText('needs a key').waitFor();
    env.FAL_KEY = 'browser-test-not-real';
    await page.reload();
    await page.getByLabel('None of these').check();
    await button('Check the cost').click();
    await page.getByText('over your monthly limit').waitFor();
    await page.getByLabel('Monthly limit in US dollars').fill('1');
    await button('Set limit').click();
    await page.getByText('of your $1.00 limit').waitFor();
    await page.getByLabel('None of these').check();
    await button('Check the cost').click();
    await page.getByText('About $0.225').waitFor();
    await shot('paid');
    assert.equal(sent, 0);
    await button('Spend $0.225 and generate').click();
    await page.locator('.stage video').waitFor();
    assert.equal(sent, 1);
    assert.ok(!(await page.content()).includes(env.FAL_KEY));
    fal.closeAllConnections();
    fal.close();
  });

  await step('fits a phone screen', async () => {
    await page.setViewportSize({ width: 390, height: 800 });
    for (const hash of ['learn', 'learn/l1-1', 'prompt', 'playground', 'compare', 'storyboard/new', `storyboard/${(await data()).boards[0].id}`, 'library', 'library/extra1', 'progress', 'tools']) {
      await open(hash);
      await page.waitForTimeout(100);
      const extra = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      assert.ok(extra <= 0, `${hash} is ${extra}px too wide`);
      await shot(`phone-${hash.replace(/\W/g, '-').slice(0, 20)}`);
    }
  });

  assert.deepEqual(problems, [], 'no errors in the browser console');
  console.log('All browser checks passed.');
} catch (err) {
  await shot('failure');
  console.error('Console problems:', problems);
  throw err;
} finally {
  await browser.close();
  server.closeAllConnections();
  server.close();
  fs.rmSync(dataDir, { recursive: true, force: true });
}
