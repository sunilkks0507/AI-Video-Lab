import { h, field, select, action, toast } from '../lib/dom.js';
import { state, find, save, remove, byNewest, toolName, upload } from '../lib/store.js';
import { FIELDS, labelOf } from '../lib/prompt.js';
import { SKILLS, average } from '../lib/progress.js';
import { RIGHTS } from '../lib/consent.js';
import { head, empty, video, card, copyButton, rightsForm, openDraft, go, date } from './shared.js';
import { logForm, logEntry } from './progress.js';

export default function library({ id, refresh }) {
  const item = id && find('items', id);
  if (id && !item) return empty('This clip is not in your library', 'It may have been deleted.', '#/library', 'Back to the library');
  return item ? itemPage(item, refresh) : list();
}

// Filters stay as you left them while the lab is open.
const filter = { text: '', tag: '', tool: '', sort: 'new' };

function list() {
  if (!state.items.length) return h('div', {}, head('Library'), empty('Nothing saved yet', 'Every clip and prompt you make in the playground is kept here with its settings, scores and notes.', '#/playground', 'Make your first clip'));
  const grid = h('div', { class: 'cards' });
  const count = h('p', { class: 'meta', role: 'status' });
  const chosen = new Set();
  const compareBar = h('div', { class: 'bar', hidden: true });
  const tags = [...new Set(state.items.flatMap((i) => i.tags ?? []))].sort();
  const tools = [...new Set(state.items.map((i) => i.tool))];
  if (!tags.includes(filter.tag)) filter.tag = '';
  if (!tools.includes(filter.tool)) filter.tool = '';

  function draw() {
    const terms = filter.text.toLowerCase().split(/\s+/).filter(Boolean);
    const shown = byNewest(state.items).filter((i) => {
      const log = state.log.filter((l) => l.itemId === i.id).map((l) => `${l.worked} ${l.failed} ${l.changed}`).join(' ');
      const text = [i.title, i.prompt, i.notes, toolName(i.tool), ...(i.tags ?? []), log].join(' ').toLowerCase();
      return terms.every((t) => text.includes(t)) && (!filter.tag || i.tags?.includes(filter.tag)) && (!filter.tool || i.tool === filter.tool);
    });
    if (filter.sort === 'best') shown.sort((a, b) => (average(b.scores) ?? 0) - (average(a.scores) ?? 0));
    count.textContent = `${shown.length} of ${state.items.length} shown`;
    grid.replaceChildren(...shown.map((i) => card(i, i.clip && h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: chosen.has(i.id), onchange: (e) => { if (e.target.checked) chosen.add(i.id); else chosen.delete(i.id); bar(); } }), 'Compare'))));
    if (!shown.length) grid.append(h('p', {}, 'Nothing matches. Try fewer words or clear the filters.'));
  }
  function bar() {
    compareBar.hidden = chosen.size === 0;
    compareBar.replaceChildren(h('span', {}, chosen.size === 1 ? 'Choose one more clip to compare' : `${chosen.size} clips chosen`),
      action('Compare them', () => {
        if (chosen.size < 2 || chosen.size > 4) throw new Error('Choose two, three or four clips.');
        go(`#/compare?ids=${[...chosen].join(',')}`);
      }, { class: 'primary' }));
  }
  const search = h('input', { type: 'search', value: filter.text, placeholder: 'Words in the prompt, notes or tags', oninput: () => { filter.text = search.value; draw(); } });
  const pick = (key, options) => select(options, filter[key], (v) => { filter[key] = v; draw(); });
  draw();
  return h('div', {}, head('Library', 'Your prompts, clips, scores and notes.', h('a', { class: 'button', href: '#/playground' }, 'New clip')),
    h('div', { class: 'filters' }, field('Search', search), field('Tag', pick('tag', [['', 'All tags'], ...tags])), field('Tool', pick('tool', [['', 'All tools'], ...tools.map((t) => [t, toolName(t)])])), field('Order', pick('sort', [['new', 'Newest first'], ['best', 'Best score first']]))),
    count, grid, compareBar);
}

function itemPage(item, refresh) {
  // Always saves on top of the newest copy, so two quick edits can't undo each other.
  const update = (changes) => save('items', { ...find('items', item.id), ...changes });
  const quiet = (key, read) => (event) => update({ [key]: read(event.target) }).then(() => toast('Saved.')).catch((err) => toast(err.message, true));
  const parent = item.parentId && find('items', item.parentId);
  const children = state.items.filter((i) => i.parentId === item.id);
  const log = byNewest(state.log.filter((l) => l.itemId === item.id));
  const title = h('input', { type: 'text', value: item.title, onchange: quiet('title', (el) => el.value.trim() || 'Untitled') });
  const st = item.settings ?? {};

  return h('div', {},
    h('p', {}, h('a', { href: '#/library' }, '← Library')),
    head(item.title, `${toolName(item.tool)} · ${date(item.createdAt)}`),
    parent ? h('p', { class: 'note' }, 'Variation of ', h('a', { href: `#/library/${parent.id}` }, parent.title), '. ', parent.clip && item.clip ? h('a', { href: `#/compare?ids=${parent.id},${item.id}` }, 'Compare the two') : null) : null,
    item.jobError ? h('p', { class: 'warn' }, item.jobError) : null,
    h('div', { class: 'split' },
      h('div', {},
        h('div', { class: 'stage' }, video(item)),
        !item.clip && !(item.jobId && !item.jobError) ? addClip(item, update, refresh) : null,
        h('h2', {}, 'Prompt'), h('p', { class: 'prompt' }, item.prompt),
        h('p', { class: 'meta' }, [st.mode?.replaceAll('-', ' '), st.aspect, st.duration && `${st.duration} seconds`, item.tool !== 'practice' && st.resolution, st.audio && 'with sound', item.cost && `about $${item.cost}`].filter(Boolean).join(' · ')),
        h('div', { class: 'row' }, copyButton(() => item.prompt), action('Use this prompt again', () => openDraft({ fields: item.fields ?? {}, prompt: item.prompt, edited: !item.fields, settings: st, tool: item.tool, image: item.image }))),
        variation(item),
        children.length ? [h('h2', {}, 'Variations'), h('ul', {}, children.map((c) => h('li', {}, h('a', { href: `#/library/${c.id}` }, c.title), c.clip && item.clip ? [' · ', h('a', { href: `#/compare?ids=${item.id},${c.id}` }, 'compare')] : null)))] : null),
      h('div', {},
        item.clip ? scores(item, update, refresh) : null,
        h('section', { class: 'panel' }, h('h2', {}, 'What did you learn?'), logForm(item.id, refresh), log.map((l) => logEntry(l, refresh))),
        h('section', { class: 'panel' }, h('h2', {}, 'Details'),
          field('Title', title),
          field('Tags', h('input', { type: 'text', value: (item.tags ?? []).join(', '), onchange: quiet('tags', (el) => [...new Set(el.value.split(',').map((t) => t.trim().toLowerCase()).filter(Boolean))]) }), 'Separate tags with commas.'),
          field('Notes', h('textarea', { rows: 4, value: item.notes ?? '', onchange: quiet('notes', (el) => el.value) })),
          h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: item.practiceOnly !== false, onchange: quiet('practiceOnly', (el) => el.checked) }), 'Practice only. Untick after you have checked that this tool\'s plan allows the use you want.'),
          item.rights?.uses.length ? h('p', { class: 'meta' }, `Uses: ${item.rights.uses.map((k) => RIGHTS.find((r) => r.kind === k)?.label.toLowerCase()).join(', ')}. You confirmed you have permission.`) : null,
          action('Delete this clip', async () => {
            if (!confirm(`Delete "${item.title}"? Its video file is deleted too. This can't be undone.`)) return;
            await remove('items', item.id);
            go('#/library');
          }, { class: 'danger' })))));
}

function addClip(item, update, refresh) {
  const rights = rightsForm(() => item.prompt, item.rights);
  const input = h('input', { type: 'file', accept: 'video/mp4,video/webm,video/quicktime,.mov', onchange: async () => {
    if (!input.files[0]) return;
    try {
      const answer = rights.value();
      await update({ clip: await upload(input.files[0], input.files[0].name), rights: answer, jobError: null });
      refresh();
    } catch (err) { toast(err.message, true); input.value = ''; }
  } });
  return h('section', { class: 'panel' }, rights.el, field('Add the finished video', input, 'MP4, WebM or MOV.'));
}

function scores(item, update, refresh) {
  const values = { ...item.scores };
  return h('section', { class: 'panel' }, h('h2', {}, 'Score this clip'),
    h('p', { class: 'meta' }, item.tool === 'practice' ? 'Practice previews are drawings, so these scores don\'t count towards your progress.' : '1 is poor and 5 is excellent. Choose n/a for a skill that doesn\'t apply.'),
    SKILLS.map((skill) => h('fieldset', { class: 'rate' }, h('legend', {}, skill.name), h('small', {}, skill.ask),
      h('div', { class: 'stars' }, [1, 2, 3, 4, 5, 0].map((n) => h('label', {}, h('input', { type: 'radio', name: `s-${skill.id}`, value: String(n), checked: (values[skill.id] === null ? 0 : values[skill.id]) === n, onchange: () => { values[skill.id] = n || null; } }), h('span', {}, n || 'n/a')))))),
    action('Save scores', async () => {
      if (SKILLS.some((s) => values[s.id] === undefined)) throw new Error('Give every skill a score, or choose n/a.');
      if (average(values) === null) throw new Error('Score at least one skill.');
      await update({ scores: values, scoredAt: item.scoredAt ?? new Date().toISOString() });
      toast('Scores saved.');
      refresh();
    }, { class: 'primary' }));
}

function variation(item) {
  if (!item.fields) return h('section', { class: 'panel' }, h('h2', {}, 'Try one change'), h('p', {}, 'You wrote this prompt by hand. Change one phrase and compare the results.'),
    action('Edit a copy', () => openDraft({ prompt: item.prompt, edited: true, settings: item.settings, tool: item.tool, image: item.image, parentId: item.id })));
  const value = h('input', { type: 'text', autocomplete: 'off' });
  const list = h('datalist', { id: 'change-options' });
  value.setAttribute('list', 'change-options');
  const show = (id) => { value.value = item.fields[id] ?? ''; list.replaceChildren(...(FIELDS.find((f) => f.id === id).options ?? []).map((o) => h('option', { value: o }))); };
  const part = select(FIELDS.map((f) => [f.id, f.label]), 'camera', show);
  show('camera');
  return h('section', { class: 'panel' }, h('h2', {}, 'Try one change'), h('p', {}, 'Change a single part, make the clip again, and compare.'),
    h('div', { class: 'grid' }, field('Change', part), field('To', value)), list,
    action('Make this variation', () => {
      if (value.value.trim() === (item.fields[part.value] ?? '').trim()) throw new Error(`Type a different ${labelOf(part.value).toLowerCase()} first.`);
      openDraft({ fields: { ...item.fields, [part.value]: value.value }, settings: item.settings, tool: item.tool, image: item.image, parentId: item.id, changed: part.value });
    }));
}
