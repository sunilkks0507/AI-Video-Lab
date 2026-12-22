import { h, field, action, toast } from '../lib/dom.js';
import { state, find, byNewest, toolName, save, newId } from '../lib/store.js';
import { differences } from '../lib/compare.js';
import { SKILLS } from '../lib/progress.js';
import { head, empty, video, scoreBadge, go } from './shared.js';

export default function compare({ query }) {
  const clips = byNewest(state.items.filter((i) => i.clip));
  if (clips.length < 2) return h('div', {}, head('Compare'), empty('You need two clips to compare', 'Make a clip, then use "Try one change" on its page to make the second.', '#/playground', 'Make a clip'));
  const items = (query.get('ids') ?? '').split(',').map((id) => find('items', id)).filter((i) => i?.clip).slice(0, 4);
  return items.length >= 2 ? sideBySide(items) : chooser(clips);
}

function chooser(clips) {
  const chosen = new Set();
  return h('div', {}, head('Compare', 'Choose two to four clips. You learn most when only one thing is different.'),
    h('ul', { class: 'choose' }, clips.map((c) => h('li', {}, h('label', {}, h('input', { type: 'checkbox', onchange: (e) => { if (e.target.checked) chosen.add(c.id); else chosen.delete(c.id); } }), video(c, { controls: false, muted: true, 'aria-label': null }), h('span', {}, h('strong', {}, c.title), h('small', {}, [c.fields?.camera, c.fields?.lighting, toolName(c.tool)].filter(Boolean).join(' · '))))))),
    action('Compare', () => {
      if (chosen.size < 2 || chosen.size > 4) throw new Error('Choose two, three or four clips.');
      go(`#/compare?ids=${[...chosen].join(',')}`);
    }, { class: 'primary' }));
}

function sideBySide(items) {
  const letters = 'ABCD';
  const videos = items.map((i) => video(i, { muted: true, loop: true, preload: 'auto' }));
  const all = (fn) => Promise.all(videos.map(fn));
  const diff = differences(items);
  const verdict = diff.length === 0 ? ['note', 'The prompt and settings are identical, so any difference is chance. That is worth knowing too.']
    : diff.length === 1 ? ['good', `Only one thing changed: ${diff[0].label.toLowerCase()}. The difference you see is probably down to that, though chance plays a part too.`]
      : ['warn', `${diff.length} things changed: ${diff.map((d) => d.label.toLowerCase()).join(', ')}. You can't tell which one made the difference. Change one at a time for a clearer answer.`];
  const show = (row, value) => (row.id === 'tool' ? toolName(value) : row.id === 'image' ? (value ? 'Own image' : 'None') : row.id === 'audio' ? (value ? 'On' : 'Off') : row.id === 'duration' ? `${value} seconds` : String(value).replaceAll('-to-', ' to ') || '(empty)');
  const scored = items.some((i) => i.scoredAt);
  const lesson = h('textarea', { rows: 2, placeholder: 'Example: B, because the slow dolly kept the face sharp.' });
  return h('div', {},
    head('Compare', null, h('a', { class: 'button', href: '#/compare' }, 'Choose other clips')),
    h('p', { class: verdict[0] }, verdict[1]),
    h('div', { class: 'row' },
      action('Play all from the start', () => all((v) => { v.currentTime = 0; return v.play(); }), { class: 'primary' }),
      action('Pause all', () => all((v) => v.pause())),
      h('label', { class: 'check' }, h('input', { type: 'checkbox', onchange: (e) => all((v) => { v.playbackRate = e.target.checked ? 0.5 : 1; }) }), 'Half speed')),
    h('div', { class: 'sides', 'data-count': items.length }, items.map((item, i) => h('figure', {}, h('div', { class: 'stage' }, videos[i]), h('figcaption', {}, h('span', { class: 'tape' }, letters[i]), h('a', { href: `#/library/${item.id}` }, item.title), scoreBadge(item))))),
    diff.length || scored ? h('div', { class: 'scroll' }, h('table', {}, h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'What differs'), items.map((_, i) => h('th', { scope: 'col' }, letters[i])))),
      h('tbody', {}, diff.map((row) => h('tr', {}, h('th', { scope: 'row' }, row.label), row.values.map((v) => h('td', {}, show(row, v))))),
        scored ? SKILLS.map((s) => h('tr', { class: 'scores' }, h('th', { scope: 'row' }, `${s.name} score`), items.map((i) => h('td', {}, i.scoredAt ? i.scores[s.id] ?? 'n/a' : 'Not scored')))) : null))) : null,
    h('section', { class: 'panel' }, field('Which is better, and why?', lesson), action('Save to my log', async () => {
      if (!lesson.value.trim()) throw new Error('Write a few words first.');
      await save('log', { id: newId(), createdAt: new Date().toISOString(), itemId: items[0].id, worked: lesson.value.trim(), failed: '', changed: `Compared ${items.map((i, n) => `${letters[n]}: ${i.title}`).join(', ')}${diff.length ? `. Different: ${diff.map((d) => d.label.toLowerCase()).join(', ')}` : ''}` });
      lesson.value = '';
      toast('Saved to your log.');
    })));
}
