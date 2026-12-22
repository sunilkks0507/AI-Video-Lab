import { h, svg, field, action, toast } from '../lib/dom.js';
import { state, save, remove, newId, find, byNewest } from '../lib/store.js';
import { SKILLS, average, scoredVideos, skillReport } from '../lib/progress.js';
import { LESSONS, LEVELS } from '../data/lessons.js';
import { isDone, nextLesson } from './learn.js';
import { head, date } from './shared.js';

export function logForm(itemId, refresh) {
  const values = { worked: '', failed: '', changed: '' };
  const box = (key, label) => field(label, h('textarea', { rows: 2, oninput: (e) => { values[key] = e.target.value; } }));
  return h('div', {}, box('worked', 'What worked'), box('failed', 'What failed'), box('changed', 'What I changed or will change next'),
    action('Add to log', async () => {
      const entry = Object.fromEntries(Object.entries(values).map(([k, v]) => [k, v.trim()]));
      if (!Object.values(entry).some(Boolean)) throw new Error('Write in at least one box.');
      await save('log', { id: newId(), createdAt: new Date().toISOString(), itemId, ...entry });
      toast('Added to your log.');
      refresh();
    }));
}

export function logEntry(entry, refresh, withLink) {
  const item = withLink && entry.itemId && find('items', entry.itemId);
  return h('article', { class: 'entry' },
    h('p', { class: 'meta' }, date(entry.createdAt), item ? [' · ', h('a', { href: `#/library/${item.id}` }, item.title)] : null),
    [['worked', 'Worked'], ['failed', 'Failed'], ['changed', 'Changed']].filter(([k]) => entry[k]).map(([k, label]) => h('p', {}, h('strong', {}, `${label}: `), entry[k])),
    action('Delete', async () => { if (confirm('Delete this log entry?')) { await remove('log', entry.id); refresh(); } }, { class: 'link' }));
}

export default function progress({ refresh }) {
  const videos = scoredVideos(state.items);
  const report = skillReport(state.items);
  const next = nextLesson();
  const practise = report.weakest ? LESSONS.find((l) => l.id === report.weakest.lesson) : null;
  return h('div', {},
    head('Progress'),
    h('section', { class: 'next' },
      report.weakest
        ? [h('p', {}, 'Practise next'), h('h2', {}, report.weakest.name), h('p', {}, `It is your lowest skill, with an average of ${report.weakest.average.toFixed(1)} over your last ${report.videos} videos. ${report.weakest.tip}`), h('a', { class: 'button primary', href: `#/learn/${practise.id}` }, `Lesson: ${practise.title}`)]
        : [h('p', {}, 'Practise next'), h('h2', {}, next ? next.title : 'Score three videos'), h('p', {}, `Your weakest skill shows here after you score three AI videos. You have scored ${videos.length}. Practice previews don't count.`), h('a', { class: 'button primary', href: next ? `#/learn/${next.id}` : '#/playground' }, next ? 'Go to the lesson' : 'Make a clip')]),
    h('div', { class: 'two' },
      h('section', {}, h('h2', {}, 'Lessons'), LEVELS.map((level) => {
        const lessons = LESSONS.filter((l) => l.level === level.id);
        const done = lessons.filter(isDone).length;
        return meter(`Level ${level.id}`, done, lessons.length, `${done} of ${lessons.length}`);
      })),
      h('section', {}, h('h2', {}, 'Skills'), h('p', { class: 'meta' }, videos.length ? `Average of your last ${report.videos} scored ${report.videos === 1 ? 'video' : 'videos'}, out of 5` : 'Score an AI video to fill this in.'),
        videos.length ? report.skills.map((s) => meter(s.name, s.average ?? 0, 5, s.average === null ? 'n/a' : s.average.toFixed(1))) : null)),
    videos.length ? chart(videos) : null,
    h('section', {}, h('h2', {}, 'Log'), h('p', { class: 'meta' }, 'What worked, what failed and what you changed. Search it from the library.'),
      h('details', { class: 'panel' }, h('summary', {}, 'Add an entry'), logForm(null, refresh)),
      byNewest(state.log).map((l) => logEntry(l, refresh, true)), state.log.length ? null : h('p', {}, 'No entries yet. The best time to write one is right after you score a clip.')));
}

const meter = (label, value, max, text) => h('div', { class: 'meter' }, h('span', {}, label), h('div', { class: 'track' }, h('div', { class: 'fill', style: { width: `${(value / max) * 100}%` } })), h('span', { class: 'value' }, text));

function chart(videos) {
  const points = videos.map((v) => ({ title: v.title, day: date(v.scoredAt), value: average(v.scores), item: v }));
  const W = 720, H = 230, L = 34, R = 44, T = 16, B = 30;
  const x = (i) => (points.length === 1 ? (L + W - R) / 2 : L + (i * (W - L - R)) / (points.length - 1));
  const y = (v) => T + ((5 - v) / 4) * (H - T - B);
  const tip = h('div', { class: 'tip', hidden: true });
  const label = (tx, ty, text, anchor, cls = '') => svg('text', { x: tx, y: ty, 'text-anchor': anchor, class: cls }, text);
  const cross = svg('line', { class: 'cross', y1: T, y2: H - B, visibility: 'hidden' });
  const last = points.length - 1;
  const dots = points.map((p, i) => svg('circle', { cx: x(i), cy: y(p.value), r: 4.5, class: 'dot' }));
  const plot = svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `Average score of each video, from ${points[0].value.toFixed(1)} to ${points[last].value.toFixed(1)}. The table below has every value.` },
    ...[1, 2, 3, 4, 5].flatMap((v) => [svg('line', { class: 'gridline', x1: L, x2: W - R, y1: y(v), y2: y(v) }), label(L - 10, y(v) + 4, String(v), 'end')]),
    cross, svg('polyline', { class: 'line', points: points.map((p, i) => `${x(i)},${y(p.value)}`).join(' ') }), ...dots,
    label(x(last) + 10, y(points[last].value) + 4, points[last].value.toFixed(1), 'start', 'strong'),
    label(x(0), H - 8, points[0].day, points.length === 1 ? 'middle' : 'start'), ...(last ? [label(x(last), H - 8, points[last].day, 'end')] : []));
  const wrap = h('div', { class: 'plot' }, plot, tip);
  const show = (i) => {
    cross.setAttribute('x1', x(i)); cross.setAttribute('x2', x(i)); cross.setAttribute('visibility', 'visible');
    tip.hidden = false;
    tip.replaceChildren(h('strong', {}, points[i].value.toFixed(1)), h('span', {}, points[i].title), h('small', {}, points[i].day));
    tip.style.left = `${(x(i) / W) * 100}%`;
    tip.classList.toggle('flip', x(i) > W / 2);
  };
  wrap.addEventListener('pointermove', (event) => {
    const box = plot.getBoundingClientRect();
    const at = ((event.clientX - box.left) / box.width) * W;
    show(points.reduce((best, _, i) => (Math.abs(x(i) - at) < Math.abs(x(best) - at) ? i : best), 0));
  });
  wrap.addEventListener('pointerleave', () => { tip.hidden = true; cross.setAttribute('visibility', 'hidden'); });
  return h('section', {}, h('h2', {}, 'Scores over time'), h('p', { class: 'meta' }, 'Average score of each AI video, in the order you scored them'), wrap,
    h('details', {}, h('summary', {}, 'Show as a table'), h('div', { class: 'scroll' }, h('table', {}, h('thead', {}, h('tr', {}, ['Video', 'Scored', 'Average', ...SKILLS.map((s) => s.name)].map((t) => h('th', { scope: 'col' }, t)))),
      h('tbody', {}, points.map((p) => h('tr', {}, h('th', { scope: 'row' }, h('a', { href: `#/library/${p.item.id}` }, p.title)), h('td', {}, p.day), h('td', {}, p.value.toFixed(1)), SKILLS.map((s) => h('td', {}, p.item.scores[s.id] ?? 'n/a')))))))));
}
