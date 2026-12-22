import { h, field, select, action, toast } from '../lib/dom.js';
import { state, getDraft, setDraft, save, remove, upload, estimate, startJob, refreshBudget, newId, clipUrl, find } from '../lib/store.js';
import { buildPrompt, splitAvoid, labelOf } from '../lib/prompt.js';
import { coach } from '../lib/coach.js';
import { recordPractice } from '../lib/practice.js';
import { head, copyButton, rightsForm, go } from './shared.js';

const MODES = { 'text-to-video': 'Text to video', 'image-to-video': 'Image to video', 'video-to-video': 'Video to video' };
const dollars = (n) => `$${n.toFixed(n < 1 ? 3 : 2)}`;
const cut = (text, max) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);
function titleFrom(draft) {
  const title = cut((!draft.edited && draft.fields.subject) || splitAvoid(draft.prompt).prompt || 'Untitled', 60);
  return draft.changed && !draft.edited ? `${title}, ${cut(draft.fields[draft.changed] || `no ${labelOf(draft.changed).toLowerCase()}`, 40)}` : title;
}

export default function playground({ refresh }) {
  const draft = getDraft();
  if (!draft.edited) draft.prompt = buildPrompt(draft.fields);
  const s = draft.settings;
  const manual = state.tools.tools.filter((t) => t.manual !== false && t.uses.some((u) => u in MODES));
  const provider = state.providers.find((p) => p.id === draft.tool);
  const tool = manual.find((t) => t.id === draft.tool);
  if (!provider && !tool && draft.tool !== 'other') draft.tool = 'practice';

  const modes = draft.tool === 'practice' ? ['text-to-video'] : provider?.options.modes ?? tool?.uses.filter((u) => u in MODES) ?? Object.keys(MODES);
  const aspects = provider?.options.aspects ?? ['16:9', '9:16', '1:1', '4:3', '3:4', '21:9'];
  const lengths = provider?.options.durations ?? (draft.tool === 'practice' ? [3, 4, 5, 6, 8, 10] : [3, 4, 5, 6, 8, 10, 12, 15, 20, 30]);
  const sizes = provider?.options.resolutions ?? ['360p', '480p', '720p', '1080p', '4K'];
  if (!modes.includes(s.mode)) s.mode = modes[0];
  if (!aspects.includes(s.aspect)) s.aspect = aspects[0];
  if (!lengths.includes(s.duration)) s.duration = 5;
  if (!sizes.includes(s.resolution)) s.resolution = '720p';
  setDraft(draft);

  const quick = h('p', { class: 'meta' });
  const costBox = h('div', {}); // cleared when the prompt changes, so an approval always matches what is sent
  const parent = draft.parentId && find('items', draft.parentId);
  const text = h('textarea', { rows: 7, value: draft.prompt, placeholder: 'Describe one shot: who, doing what, where, and how it is filmed.', oninput: () => { draft.prompt = text.value; draft.edited = text.value !== buildPrompt(draft.fields); setDraft(draft); showScore(); rights.check(); costBox.replaceChildren(); } });
  const rights = rightsForm(() => text.value);
  function showScore() {
    const result = coach(text.value);
    quick.replaceChildren(...(result ? [`Coach: ${result.score} out of 100. `, h('a', { href: '#/prompt' }, 'See why')] : [h('a', { href: '#/prompt' }, 'Build a prompt step by step')]));
  }
  showScore();
  const set = (key, number) => (value) => { s[key] = number ? Number(value) : value; setDraft(draft); refresh(); };

  async function saveItem(extra) {
    const item = await save('items', {
      id: newId(), createdAt: new Date().toISOString(), title: titleFrom(draft), prompt: draft.prompt.trim(), fields: draft.edited ? null : draft.fields,
      settings: s, tool: draft.tool, image: draft.image, parentId: draft.parentId, boardId: draft.boardId, shotId: draft.shotId,
      tags: [], notes: '', scores: {}, practiceOnly: true, ...extra,
    });
    return item;
  }
  // The next clip starts from the same prompt, but it is no longer the variation or the storyboard shot that was just made.
  async function finish(item, message, stay) {
    if (draft.boardId) {
      const board = find('boards', draft.boardId);
      if (board) await save('boards', { ...board, shots: board.shots.map((shot) => (shot.id === draft.shotId ? { ...shot, itemId: item.id } : shot)) });
    }
    setDraft({ ...getDraft(), parentId: null, changed: '', boardId: null, shotId: null });
    toast(message);
    if (!stay) go(`#/library/${item.id}`);
  }
  const needPrompt = () => { if (!text.value.trim()) throw new Error('Write a prompt first.'); };

  const picture = s.mode === 'image-to-video' && filePicker('Starting image', 'image/png,image/jpeg,image/webp', async (file) => { draft.image = await upload(file, file.name); setDraft(draft); refresh(); },
    'Use your own picture, or one you have permission to use.', draft.image && h('img', { src: clipUrl(draft.image), alt: 'Your starting image' }));

  return h('div', {},
    head('Playground', 'Write one shot, choose a tool and get a clip.'),
    parent ? h('p', { class: 'note' }, `This is a variation of "${parent.title}"`, draft.changed ? `, changing only ${labelOf(draft.changed).toLowerCase()}.` : '. Change one thing only, so you can tell what made the difference.') : null,
    draft.boardId ? h('p', { class: 'note' }, 'This clip will be added to your storyboard.') : null,
    h('div', { class: 'split' },
      h('div', {},
        field('Prompt', text), quick,
        field('Tool', toolSelect()),
        h('div', { class: 'grid' },
          field('Mode', select(modes.map((m) => [m, MODES[m]]), s.mode, set('mode'))),
          field('Shape', select(aspects.map((a) => [a, { '16:9': '16:9 wide', '9:16': '9:16 phone', '1:1': '1:1 square' }[a] ?? a]), s.aspect, set('aspect'))),
          field('Length', select(lengths.map((n) => [String(n), n === 1 ? '1 second' : `${n} seconds`]), String(s.duration), set('duration', true))),
          draft.tool === 'practice' ? null : field('Resolution', select(sizes, s.resolution, set('resolution')))),
        draft.tool === 'practice' ? null : h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: s.audio, onchange: (e) => set('audio')(e.target.checked) }), 'With sound'),
        picture || null,
        draft.tool === 'practice' ? null : rights.el),
      h('div', { class: 'sticky panel' }, draft.tool === 'practice' ? practicePanel() : provider ? paidPanel() : manualPanel(tool))));

  function toolSelect() {
    const el = h('select', { onchange: () => { draft.tool = el.value; setDraft(draft); refresh(); } },
      h('optgroup', { label: 'Built in, free, no account' }, h('option', { value: 'practice' }, 'Practice preview')),
      h('optgroup', { label: 'Copy the prompt, then upload the clip' }, manual.map((t) => h('option', { value: t.id }, t.name)), h('option', { value: 'other' }, 'Another tool')),
      h('optgroup', { label: 'Generate from here (costs money)' }, state.providers.map((p) => h('option', { value: p.id }, p.name))));
    el.value = draft.tool;
    return el;
  }

  function practicePanel() {
    const canvas = h('canvas', { width: 960, height: 540, 'aria-label': 'Practice preview' });
    const bar = h('progress', { max: 1, value: 0, hidden: true, 'aria-label': 'Recording' });
    return [
      h('h2', {}, 'Practice preview'),
      h('p', {}, 'A drawn stand-in figure shows your shot type, camera movement and light. It doesn\'t draw your exact subject or action, and it isn\'t AI video. It is free and quick, so it is good for learning camera words.'),
      canvas, bar,
      action('Make a preview', async (button) => {
        needPrompt();
        button.textContent = 'Recording…';
        bar.hidden = false;
        try {
          const clip = await recordPractice(draft.prompt, s, canvas, (t) => { bar.value = t; });
          const item = await saveItem({ clip: await upload(clip.blob, clip.name) });
          await finish(item, 'Preview saved to your library.', !canvas.isConnected);
        } finally { button.textContent = 'Make a preview'; bar.hidden = true; }
      }, { class: 'primary' }),
    ];
  }

  function uploadStep() {
    return filePicker('Choose the finished video', 'video/mp4,video/webm,video/quicktime,.mov', async (file) => {
      needPrompt();
      const answer = rights.value();
      const item = await saveItem({ clip: await upload(file, file.name), rights: answer });
      await finish(item, 'Clip saved. Now give it scores.');
    }, 'MP4, WebM or MOV.');
  }

  function manualPanel(t, reason) {
    const { prompt, negative } = splitAvoid(draft.prompt);
    return [
      h('h2', {}, t?.name ?? 'Another tool'),
      reason,
      h('ol', { class: 'steps' },
        h('li', {}, h('h3', {}, 'Copy your prompt'), h('div', { class: 'row' }, copyButton(() => { needPrompt(); return text.value; }), negative ? copyButton(() => splitAvoid(text.value).prompt, 'Copy without the avoid line') : null, negative ? copyButton(() => splitAvoid(text.value).negative, 'Copy the avoid list', 'Avoid list') : null),
          negative ? h('p', { class: 'meta' }, 'If the tool has a box called "negative prompt", put the avoid list there.') : null),
        h('li', {}, h('h3', {}, t ? `Generate it in ${t.name}` : 'Generate it in your tool'),
          h('p', {}, `Choose ${MODES[s.mode].toLowerCase()}, ${s.aspect}, ${s.duration} seconds and ${s.resolution}, or the closest it offers.`),
          t ? h('a', { class: 'button', href: t.url, target: '_blank', rel: 'noopener' }, `Open ${t.name}`) : null),
        h('li', {}, h('h3', {}, 'Bring the clip back'), uploadStep())),
      t ? h('dl', { class: 'facts' }, [['Free plan', t.freeTier], ['Clip length', t.clipLength], ['Resolution', t.resolution], ['Commercial use', t.commercialUse], ['Limits', t.limits]].map(([k, v]) => [h('dt', {}, k), h('dd', {}, v)])) : null,
      t ? h('p', { class: 'meta' }, `Checked ${t.checked}. Look at the tool's own page before you rely on this.`) : null,
      action('Save the prompt without a clip', async () => { needPrompt(); await finish(await saveItem({}), 'Prompt saved to your library.'); }, { class: 'link' }),
    ];
  }

  function paidPanel() {
    if (!provider.configured) {
      return manualPanel(null, h('div', { class: 'note' }, h('p', {}, h('strong', {}, `${provider.name} needs a key.`), ` Generating from here costs money. To set it up, copy .env.example to .env, add ${provider.keyName} and restart the lab. Never paste a key into this page.`), h('p', {}, 'Without a key, you can still copy the prompt and upload a clip you made elsewhere.')));
    }
    const limit = h('input', { type: 'number', min: 0, step: 1, value: state.budget.cap });
    const send = () => { const { prompt, negative } = splitAvoid(draft.prompt); return { provider: provider.id, prompt, negative, settings: s, image: s.mode === 'image-to-video' ? draft.image : null }; };
    return [
      h('h2', {}, provider.name),
      h('p', { class: 'warn' }, 'This costs real money. Nothing is sent until you approve the price.'),
      h('p', {}, `Used this month: ${dollars(state.budget.spent)} of your ${dollars(state.budget.cap)} limit.`),
      h('div', { class: 'row end' }, field('Monthly limit in US dollars', limit), action('Set limit', async () => {
        const cap = Number(limit.value);
        if (!(cap >= 0)) throw new Error('Enter 0 or more.');
        await save('settings', { ...find('settings', 'main'), id: 'main', monthlyCap: cap });
        await refreshBudget(); refresh();
      })),
      action('Check the cost', async () => {
        needPrompt();
        const answer = rights.value();
        const request = send();
        const cost = await estimate(request);
        const over = cost.spent + cost.usd > cost.cap + 1e-9;
        costBox.replaceChildren(h('div', { class: 'cost' },
          h('p', { class: 'price' }, `About ${dollars(cost.usd)}`),
          h('p', {}, `${cost.basis}. Tax may be added.`),
          h('p', { class: 'meta' }, h('a', { href: cost.price.source, target: '_blank', rel: 'noopener' }, 'Price source'), `, checked ${cost.price.checked}.`),
          over ? h('p', { class: 'warn' }, 'This is over your monthly limit, so it can\'t be sent.') : h('div', { class: 'row' },
            action(`Spend ${dollars(cost.usd)} and generate`, async () => {
              const id = newId();
              const item = await saveItem({ id, jobId: id, cost: cost.usd, rights: answer });
              let job;
              try { job = await startJob({ ...request, id, confirmedUsd: cost.usd }); } catch (err) { await remove('items', id); throw err; }
              await refreshBudget();
              if (job.status === 'failed') { await remove('items', id); throw new Error(job.error); }
              await finish(item, 'Sent. The clip will appear here when it is ready.');
            }, { class: 'primary' }),
            action('Cancel', () => costBox.replaceChildren()))));
      }, { class: 'primary' }),
      costBox,
    ];
  }
}

function filePicker(label, accept, onfile, help, preview) {
  const input = h('input', { type: 'file', accept, onchange: async () => {
    const file = input.files[0];
    if (!file) return;
    input.disabled = true;
    try { await onfile(file); } catch (err) { toast(err.message, true); } finally { input.disabled = false; input.value = ''; }
  } });
  return h('div', {}, field(label, input, help), preview);
}
