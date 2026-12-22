import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { FIELDS, buildPrompt, splitAvoid } from '../public/lib/prompt.js';
import { coach, CHECKS } from '../public/lib/coach.js';
import { KINDS, draftShots, shotPrompt, parseShots } from '../public/lib/storyboard.js';
import { differences } from '../public/lib/compare.js';
import { average, skillReport, SKILLS } from '../public/lib/progress.js';
import { hintsIn } from '../public/lib/consent.js';
import { readScene } from '../public/lib/practice.js';
import { LESSONS, LEVELS } from '../public/data/lessons.js';

const example = Object.fromEntries(FIELDS.map((f) => [f.id, f.example]));
let n = 0;
const id = () => `s${++n}`;

test('the builder uses all 12 fields and keeps "avoid" separate', () => {
  const prompt = buildPrompt(example);
  for (const f of FIELDS) assert.ok(prompt.toLowerCase().includes(f.example.toLowerCase()), f.id);
  const parts = splitAvoid(prompt);
  assert.equal(parts.negative, example.avoid);
  assert.ok(!/avoid/i.test(parts.prompt));
  assert.equal(buildPrompt({}), '');
});

test('the coach ranks a full prompt far above a vague one', () => {
  assert.equal(CHECKS.reduce((sum, c) => sum + c.weight, 0), 100);
  const strong = coach(buildPrompt(example));
  const weak = coach('make an amazing cinematic video of a dog');
  assert.ok(strong.score >= 90, `strong was ${strong.score}`);
  assert.ok(weak.score <= 40, `weak was ${weak.score}`);
  assert.equal(coach('   '), null);
});

test('the improved version keeps the idea, scores higher and lists what it added', () => {
  for (const text of ['make an amazing cinematic video of a dog', 'a red sports watch', 'A woman walks in Tokyo at night, no people', 'a chef cooks pasta in a kitchen with beautiful lighting']) {
    const before = coach(text);
    const after = coach(before.improved);
    assert.ok(after.score >= before.score + 20, `${text}: ${before.score} to ${after.score}\n${before.improved}`);
    for (const a of before.added) assert.ok(before.improved.toLowerCase().includes(a.text.toLowerCase()));
  }
  assert.match(coach('make a video of a dog').improved, /dog/);
  assert.match(coach('A woman walks in Tokyo at night, no people').improved, /\nAvoid: people\.$/);
});

test('the coach does not flag "no music" in the audio part', () => {
  assert.equal(coach(buildPrompt(example)).checks.find((c) => c.id === 'focus').score, 1);
});

test('every storyboard type gives filled-in shots that repeat the character exactly', () => {
  for (const kind of Object.keys(KINDS)) {
    const board = { kind, hero: 'a small blue robot', place: 'in a hall', lighting: 'soft light', style: 'clay', mood: 'calm' };
    board.shots = draftShots(kind, { goal: 'dance' }, 30, id);
    assert.ok(Math.abs(board.shots.reduce((s, x) => s + x.seconds, 0) - 30) <= 3);
    for (const shot of board.shots) {
      const prompt = shotPrompt(board, shot);
      assert.ok(prompt.toLowerCase().includes('a small blue robot'));
      assert.ok(!/[{}]|undefined/.test(prompt + shot.line));
    }
  }
});

test('a chatbot answer is read even with text around it, and nonsense is refused', () => {
  const { look, shots } = parseShots('Sure!\n```json\n{"hero":"a cat","shots":[{"purpose":"Hook","seconds":"4","action":"jumps"},{"seconds":900}]}\n```', id);
  assert.deepEqual(look, { hero: 'a cat' });
  assert.equal(shots[0].seconds, 4);
  assert.equal(shots[1].seconds, 60);
  assert.throws(() => parseShots('no idea', id));
});

test('compare reports exactly what changed', () => {
  const item = (fields, more = {}) => ({ tool: 'practice', settings: { aspect: '16:9', duration: 5 }, fields, prompt: buildPrompt(fields), ...more });
  assert.deepEqual(differences([item(example), item({ ...example, camera: 'static camera' })]).map((d) => d.id), ['camera']);
  assert.deepEqual(differences([item(example), item(example)]), []);
  assert.deepEqual(differences([item(example), item({}, { fields: null, prompt: 'x' })]).map((d) => d.id), ['prompt']);
});

test('weakest skill uses the last five AI videos and needs three scores', () => {
  const video = (day, scores, tool = 'kling') => ({ tool, scoredAt: `2026-01-0${day}`, scores: { ...Object.fromEntries(SKILLS.map((s) => [s.id, 4])), ...scores } });
  assert.equal(average({ prompt: 4, audio: null }), 4);
  assert.equal(skillReport([video(1, { motion: 1 }), video(2, { motion: 1 })]).weakest, null);
  const items = [video(1, { visual: 1 }), ...[2, 3, 4, 5, 6].map((d) => video(d, { motion: 2, audio: d < 5 ? null : 1 })), video(7, { story: 1 }, 'practice')];
  const report = skillReport(items);
  assert.equal(report.weakest.id, 'motion');
  assert.equal(report.skills.find((s) => s.id === 'visual').average, 4);
});

test('consent hints notice real people and brands', () => {
  assert.deepEqual(hintsIn('a Disney castle'), ['brand']);
  assert.deepEqual(hintsIn('a video of my boss'), ['person']);
  assert.deepEqual(hintsIn(buildPrompt(example)), []);
});

test('practice previews read the camera and light from the prompt', () => {
  const scene = readScene('Close-up, slow pan left. A man in the city at night in the rain.', { aspect: '9:16', duration: 5 });
  assert.equal(scene.camera, 'pan-left');
  assert.equal(scene.light, 'night');
  assert.equal(scene.weather, 'rain');
  assert.equal(readScene('tracking shot following the subject', {}).camera, 'track');
});

test('lessons and tool data are complete', () => {
  assert.equal(new Set(LESSONS.map((l) => l.id)).size, LESSONS.length);
  for (const level of LEVELS) assert.ok(LESSONS.some((l) => l.level === level.id));
  for (const l of LESSONS) assert.ok(l.text.length && l.example.weak && l.example.strong && l.exercise && l.try && l.checklist.length >= 3, l.id);
  for (const s of SKILLS) assert.ok(LESSONS.some((l) => l.id === s.lesson));
  const data = JSON.parse(fs.readFileSync(new URL('../public/data/tools.json', import.meta.url)));
  const ids = data.tools.map((t) => t.id);
  for (const t of data.tools) assert.ok(t.url.startsWith('https://') && t.sources.length && t.checked, t.id);
  for (const u of data.uses) for (const p of [u.free, u.paid]) assert.ok(ids.includes(p.tool), `${u.id}: ${p.tool}`);
});
