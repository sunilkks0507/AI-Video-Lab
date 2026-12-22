import { h, field, select, action, toast } from '../lib/dom.js';
import { state, find, save, remove, newId, byNewest, clipUrl } from '../lib/store.js';
import { KINDS, draftShots, shotFields, shotPrompt, chatbotPrompt, parseShots, scriptText } from '../lib/storyboard.js';
import { FIELDS } from '../lib/prompt.js';
import { head, empty, video, copyButton, openDraft, go, date } from './shared.js';

const options = (id) => FIELDS.find((f) => f.id === id).options;

export default function storyboard({ id, query, refresh }) {
  if (id === 'new') return create(query.get('kind'));
  if (id) {
    const board = find('boards', id);
    return board ? editor(board, refresh) : empty('This storyboard no longer exists', 'It may have been deleted.', '#/storyboard', 'All storyboards');
  }
  if (!state.boards.length) return create();
  return h('div', {}, head('Storyboards', null, h('a', { class: 'button primary', href: '#/storyboard/new' }, 'New storyboard')),
    h('ul', { class: 'lessons' }, byNewest(state.boards).map((b) => h('li', {}, h('a', { href: `#/storyboard/${b.id}` }, h('span', {}, b.idea), h('small', {}, `${KINDS[b.kind].name} · ${b.shots.length} shots · ${date(b.createdAt)}`))))));
}

function create(startKind) {
  const values = { kind: KINDS[startKind] ? startKind : 'reel' };
  const input = (key, label, placeholder, help) => field(label, h('input', { type: 'text', placeholder, oninput: (e) => { values[key] = e.target.value; } }), help);
  const length = h('input', { type: 'number', min: 5, max: 180, value: KINDS[values.kind].length });
  const form = h('form', { class: 'narrow', onsubmit: async (event) => {
    event.preventDefault();
    try {
      if (!values.idea?.trim() || !values.hero?.trim()) throw new Error('Add your idea and describe the main character or product.');
      const total = Math.min(180, Math.max(5, Number(length.value) || KINDS[values.kind].length));
      const board = await save('boards', {
        id: newId(), createdAt: new Date().toISOString(), kind: values.kind, idea: values.idea.trim(), hero: values.hero.trim(), place: values.place?.trim() || 'in a quiet, open place',
        length: total, lighting: 'soft natural daylight', style: 'photorealistic, natural colours', mood: KINDS[values.kind].mood, shots: draftShots(values.kind, values, total, newId),
      });
      go(`#/storyboard/${board.id}`);
    } catch (err) { toast(err.message, true); }
  } },
    field('What are you making?', select(Object.entries(KINDS).map(([k, v]) => [k, v.name]), values.kind, (v) => { values.kind = v; length.value = KINDS[v].length; })),
    input('idea', 'Your idea in one sentence', 'A shy robot learns to dance'),
    input('hero', 'Main character or product', 'a small round robot with a dented blue body and one green eye', 'Describe it exactly. These words go into every shot, which helps it stay the same.'),
    input('place', 'Place', 'in an empty community hall with wooden floors'),
    h('fieldset', {}, h('legend', {}, 'The story (optional)'),
      input('goal', 'They want to…', 'learn to dance'), input('change', 'But then…', 'the music stops and everyone stares'), input('ending', 'In the end…', 'the whole room joins in')),
    field('Length in seconds', length),
    h('button', { class: 'primary' }, 'Create the storyboard'));
  return h('div', {}, head('New storyboard', 'Your idea becomes a script, a shot list and a prompt for each shot. You can edit everything afterwards.'), form);
}

function editor(board, refresh) {
  const update = (changes) => save('boards', { ...find('boards', board.id), ...changes });
  const note = (promise) => promise.catch((err) => toast(err.message, true));
  const current = () => find('boards', board.id);
  const total = h('strong', {});
  const showTotal = () => { total.textContent = `${current().shots.reduce((sum, s) => sum + s.seconds, 0)} seconds`; };
  const prompts = new Map();
  const redraw = () => { for (const shot of current().shots) prompts.get(shot.id)?.replaceChildren(shotPrompt(current(), shot)); showTotal(); };
  const boardInput = (key, label, list) => {
    const el = h('input', { type: 'text', value: board[key], list, onchange: () => note(update({ [key]: el.value.trim() }).then(redraw)) });
    return field(label, el);
  };
  const setShots = (shots) => update({ shots }).then(refresh);

  const shotCard = (shot, i) => {
    const item = shot.itemId && find('items', shot.itemId);
    const edit = (key, label, props = {}, tag = 'input') => {
      const el = h(tag, { ...(tag === 'input' ? { type: 'text' } : { rows: 2 }), value: shot[key], ...props, onchange: () => {
        const value = key === 'seconds' ? Math.min(60, Math.max(1, Math.round(Number(el.value)) || 5)) : el.value.trim();
        el.value = value;
        note(update({ shots: current().shots.map((s) => (s.id === shot.id ? { ...s, [key]: value } : s)) }).then(redraw));
      } });
      return field(label, el);
    };
    const promptEl = h('p', { class: 'prompt' }, shotPrompt(board, shot));
    prompts.set(shot.id, promptEl);
    const move = (by) => { const shots = [...current().shots]; const [s] = shots.splice(i, 1); shots.splice(i + by, 0, s); return setShots(shots); };
    return h('li', { class: 'shot' },
      h('div', { class: 'shot-head' }, h('h3', {}, h('span', { class: 'tape' }, String(i + 1)), shot.purpose || 'Shot'), h('div', { class: 'row' },
        i > 0 ? action('↑', () => move(-1), { 'aria-label': `Move shot ${i + 1} up` }) : null,
        i < board.shots.length - 1 ? action('↓', () => move(1), { 'aria-label': `Move shot ${i + 1} down` }) : null,
        action('Remove', () => { if (confirm(`Remove shot ${i + 1}?`)) return setShots(current().shots.filter((s) => s.id !== shot.id)); }))),
      h('div', { class: 'shot-body' },
        h('div', {}, edit('action', 'What happens', {}, 'textarea'), edit('line', 'Voice-over', {}, 'textarea'),
          h('div', { class: 'grid' }, edit('shot', 'Shot type', { list: 'opt-shot' }), edit('camera', 'Camera', { list: 'opt-camera' }), edit('audio', 'Sound'), edit('seconds', 'Seconds', { type: 'number', min: 1, max: 60 }))),
        h('div', {}, promptEl, h('div', { class: 'row' },
          action(item ? 'Make it again' : 'Make this shot', () => openDraft({ fields: shotFields(current(), current().shots.find((s) => s.id === shot.id)), settings: { duration: Math.max(3, shot.seconds), aspect: board.kind === 'reel' ? '9:16' : '16:9' }, boardId: board.id, shotId: shot.id }), { class: 'primary' }),
          copyButton(() => promptEl.textContent)),
        item ? [h('div', { class: 'stage small' }, video(item)), h('a', { href: `#/library/${item.id}` }, 'Open and score')] : null)));
  };

  const answer = h('textarea', { rows: 4, placeholder: 'Paste the chatbot\'s whole answer here' });
  showTotal();
  return h('div', {},
    h('p', {}, h('a', { href: '#/storyboard' }, '← Storyboards')),
    head(board.idea, `${KINDS[board.kind].name}`, action('Play story', () => playStory(current()), { class: 'primary' }), copyButton(() => scriptText(current()), 'Copy script and prompts', 'Script'),
      action('Delete', async () => { if (confirm('Delete this storyboard? Clips in your library are kept.')) { await remove('boards', board.id); go('#/storyboard'); } }, { class: 'danger' })),
    h('datalist', { id: 'opt-shot' }, options('shot').map((o) => h('option', { value: o }))), h('datalist', { id: 'opt-camera' }, options('camera').map((o) => h('option', { value: o }))),
    h('details', { class: 'panel' }, h('summary', {}, 'Get a more original story from a free chatbot'),
      h('p', {}, 'The shots below come from a simple template. For fresher ideas, copy this request into any free AI chatbot and paste its answer here. It replaces the shots below.'),
      copyButton(() => chatbotPrompt(current()), 'Copy the request', 'Request'), field('Answer', answer),
      action('Use this answer', async () => {
        const { look, shots } = parseShots(answer.value, newId);
        if (current().shots.some((s) => s.itemId) && !confirm('Replace the shots? Your clips stay in the library but leave this storyboard.')) return;
        await update({ ...look, shots });
        refresh();
      })),
    h('section', { class: 'panel' }, h('h2', {}, 'Same in every shot'), h('p', { class: 'meta' }, 'These words are repeated exactly in each prompt, which helps the shots match.'),
      h('div', { class: 'grid' }, boardInput('hero', 'Character or product'), boardInput('place', 'Place'), boardInput('lighting', 'Lighting'), boardInput('style', 'Style'), boardInput('mood', 'Mood'))),
    h('p', {}, 'Total length: ', total),
    h('ol', { class: 'shots' }, board.shots.map(shotCard)),
    action('Add a shot', () => setShots([...current().shots, { id: newId(), purpose: 'New shot', shot: 'Medium shot', camera: 'static camera', action: '', line: '', audio: '', seconds: 5 }])));
}

function playStory(board) {
  const clips = board.shots.map((s) => ({ shot: s, item: s.itemId && find('items', s.itemId) })).filter((c) => c.item?.clip);
  if (!clips.length) throw new Error('No shot has a clip yet. Use "Make this shot" first.');
  let at = 0;
  const player = h('video', { controls: true, playsinline: true });
  const line = h('p', { class: 'line' });
  const label = h('p', { class: 'meta' });
  const show = () => {
    const { shot, item } = clips[at];
    player.src = clipUrl(item.clip);
    label.textContent = `${shot.purpose} · clip ${at + 1} of ${clips.length}${clips.length < board.shots.length ? ` (${board.shots.length - clips.length} shots have no clip yet)` : ''}`;
    line.textContent = shot.line;
    player.play().catch(() => {});
  };
  player.onended = () => { if (at < clips.length - 1) { at += 1; show(); } };
  const dialog = h('dialog', { onclose: () => { player.pause(); dialog.remove(); } }, h('div', { class: 'stage' }, player), line, label, h('div', { class: 'row' }, action('Play again', () => { at = 0; show(); }), action('Close', () => dialog.close())));
  document.body.append(dialog);
  dialog.showModal();
  show();
}
