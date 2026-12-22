import { h, action, copyText } from '../lib/dom.js';
import { clipUrl, toolName, newDraft, getDraft, state } from '../lib/store.js';
import { RIGHTS, hintsIn } from '../lib/consent.js';
import { average } from '../lib/progress.js';
import { buildPrompt } from '../lib/prompt.js';

export const go = (hash) => { location.hash = hash; };
export const date = (iso) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
export const head = (title, intro, ...actions) => h('div', { class: 'head' }, h('div', {}, h('h1', {}, title), intro && h('p', {}, intro)), actions.length ? h('div', { class: 'row' }, actions) : null);
export const empty = (title, text, link, label) => h('div', { class: 'empty' }, h('h2', {}, title), h('p', {}, text), link && h('a', { class: 'button', href: link }, label));

export function video(item, props = {}) {
  if (item.clip) return h('video', { src: clipUrl(item.clip), controls: true, playsinline: true, preload: 'metadata', 'aria-label': item.title, ...props });
  const text = item.jobError ? 'This clip failed' : item.jobId ? 'Making your clip…' : 'No clip yet';
  return h('div', { class: 'noclip' }, text);
}

export function scoreBadge(item) {
  const value = item.scoredAt ? average(item.scores) : null;
  return value === null ? null : h('span', { class: 'score', title: 'Average score out of 5' }, value.toFixed(1));
}

export function card(item, extra) {
  return h('article', { class: 'card' },
    video(item, { controls: false, muted: true, onmouseenter: (e) => e.target.play().catch(() => {}), onmouseleave: (e) => e.target.pause() }),
    h('div', { class: 'card-body' },
      h('h3', {}, h('a', { href: `#/library/${item.id}` }, item.title)),
      h('p', { class: 'meta' }, `${toolName(item.tool)} · ${date(item.createdAt)}`, scoreBadge(item)),
      item.tags?.length ? h('p', { class: 'tags' }, item.tags.map((t) => h('span', {}, t))) : null,
      extra));
}

export const copyButton = (getText, label = 'Copy prompt', what) => action(label, () => copyText(getText(), what));

// Asks about consent before a clip is made or saved. value() returns the answer, or throws if it is missing.
export function rightsForm(getText, before) {
  const uses = new Set(before?.uses);
  const none = h('input', { type: 'checkbox', checked: Boolean(before) && uses.size === 0 });
  const agreed = h('input', { type: 'checkbox', checked: Boolean(before?.confirmed) });
  const confirm = h('div', { class: 'confirm' });
  const hint = h('p', { class: 'warn', hidden: true });
  const boxes = RIGHTS.map((r) => {
    const box = h('input', { type: 'checkbox', checked: uses.has(r.kind), onchange: () => { if (box.checked) { uses.add(r.kind); none.checked = false; } else uses.delete(r.kind); agreed.checked = false; draw(); } });
    return h('label', { class: 'check' }, box, r.label);
  });
  none.addEventListener('change', () => { if (none.checked) { uses.clear(); boxes.forEach((l) => { l.querySelector('input').checked = false; }); } draw(); });
  function draw() {
    confirm.replaceChildren(...(uses.size ? [h('label', { class: 'check' }, agreed, h('span', {}, RIGHTS.filter((r) => uses.has(r.kind)).map((r) => r.ask).join(' ')))] : []));
    check();
  }
  function check() {
    const missing = hintsIn(getText()).filter((k) => !uses.has(k));
    hint.hidden = missing.length === 0;
    hint.textContent = `Your prompt seems to mention ${missing.map((k) => RIGHTS.find((r) => r.kind === k).label.toLowerCase()).join(' and ')}. Tick it if so, or describe an invented one.`;
  }
  const el = h('fieldset', { class: 'rights' }, h('legend', {}, 'Does this clip use any of these?'), boxes, h('label', { class: 'check' }, none, 'None of these'), hint, confirm);
  draw();
  return {
    el, check,
    value() {
      if (!uses.size && !none.checked) { el.scrollIntoView({ block: 'center' }); throw new Error('First answer the question about real people, voices and brands.'); }
      if (uses.size && !agreed.checked) { el.scrollIntoView({ block: 'center' }); throw new Error('Confirm that you have permission, or remove that person, voice or brand.'); }
      return { uses: [...uses], confirmed: agreed.checked };
    },
  };
}

export const freePick = (use) => state.tools.uses.find((u) => u.id === use)?.free?.tool;

// Asks before replacing a prompt you wrote and have not saved to the library.
export function mayReplaceDraft() {
  const { prompt, opened } = getDraft();
  const saved = !prompt.trim() || prompt === opened || state.items.some((i) => i.prompt === prompt.trim());
  return saved || confirm('Replace the prompt you are working on? It is not in your library yet.');
}

export function openDraft(draft, page = 'playground') {
  if (!mayReplaceDraft()) return;
  const prompt = draft.edited ? draft.prompt : buildPrompt(draft.fields);
  newDraft({ ...draft, prompt, opened: prompt });
  go(`#/${page}`);
}
