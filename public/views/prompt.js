import { h, field, action } from '../lib/dom.js';
import { getDraft, setDraft, newDraft } from '../lib/store.js';
import { FIELDS, buildPrompt } from '../lib/prompt.js';
import { coach } from '../lib/coach.js';
import { head, copyButton, openDraft, mayReplaceDraft, go } from './shared.js';

const grade = (score) => (score >= 85 ? 'Ready to generate' : score >= 65 ? 'Good, with gaps to fill' : score >= 40 ? 'A start, but the tool will guess a lot' : 'Too little to go on');

export default function promptPage({ refresh }) {
  const draft = getDraft();
  if (!draft.edited) draft.prompt = buildPrompt(draft.fields);
  const report = h('section', { class: 'coach', 'aria-label': 'Prompt coach' });
  const editedNote = h('p', { class: 'warn', hidden: !draft.edited }, 'You edited the prompt by hand, so the fields no longer change it. ', action('Rebuild from the fields', () => { draft.edited = false; text.value = draft.prompt = buildPrompt(draft.fields); keep(); }, { class: 'link' }));
  const text = h('textarea', { rows: 9, value: draft.prompt, placeholder: 'Fill in the fields, or paste a prompt here to have it checked.', oninput: () => { draft.prompt = text.value; draft.edited = text.value !== buildPrompt(draft.fields); keep(); } });

  function keep() {
    setDraft(draft);
    editedNote.hidden = !draft.edited;
    report.replaceChildren(...coachReport(draft.prompt, (improved) => { draft.prompt = text.value = improved; draft.edited = true; keep(); }));
  }

  const inputs = FIELDS.map((f) => {
    const list = f.options && h('datalist', { id: `list-${f.id}` }, f.options.map((o) => h('option', { value: o })));
    const input = h('input', { type: 'text', value: draft.fields[f.id] ?? '', placeholder: f.example, autocomplete: 'off', list: f.options ? `list-${f.id}` : null, oninput: () => {
      draft.fields[f.id] = input.value;
      if (!draft.edited) text.value = draft.prompt = buildPrompt(draft.fields);
      keep();
    } });
    return [field(f.label, input, f.help), list];
  });

  keep();
  return h('div', {},
    head('Prompt builder and coach', 'Fill in what you know. The prompt and its score update as you type.',
      action('Fill in an example', () => { openDraft({ fields: Object.fromEntries(FIELDS.map((f) => [f.id, f.example])) }, 'prompt'); refresh(); }),
      action('Start again', () => { if (mayReplaceDraft()) { newDraft(); refresh(); } })),
    h('div', { class: 'split' },
      h('section', { class: 'fields', 'aria-label': 'Prompt parts' }, inputs),
      h('div', { class: 'sticky' },
        field('Your prompt', text), editedNote,
        h('div', { class: 'row' }, action('Use in the playground', () => { if (!draft.prompt.trim()) throw new Error('Write a prompt first.'); go('#/playground'); }, { class: 'primary' }), copyButton(() => text.value)),
        report)));
}

function coachReport(prompt, use) {
  const result = coach(prompt);
  if (!result) return [h('h2', {}, 'Prompt coach'), h('p', {}, 'Start typing and the coach will tell you what is clear and what is missing.')];
  const mark = (s) => (s >= 0.9 ? ['ok', '✓'] : s >= 0.5 ? ['part', '~'] : ['low', '!']);
  return [
    h('h2', {}, 'Prompt coach'),
    h('p', { class: 'total' }, h('strong', {}, String(result.score)), h('span', {}, `out of 100. ${grade(result.score)}.`)),
    result.weakest.length ? h('p', {}, `Fix first: ${result.weakest.map((c) => c.name.toLowerCase()).join(', ')}.`) : null,
    result.score < 100 && result.improved !== prompt.trim() ? h('div', { class: 'better' },
      h('h3', {}, 'A stronger version'), h('p', { class: 'prompt' }, result.improved),
      result.added.length ? h('p', { class: 'meta' }, `The coach guessed: ${result.added.map((a) => a.label.toLowerCase()).join(', ')}. Change these to fit your idea.`) : null,
      result.checks[0].score < 1 ? h('p', { class: 'meta' }, 'Only you can describe your subject, so add those details yourself.') : null,
      action('Use this version', () => use(result.improved))) : null,
    h('ul', { class: 'checks' }, result.checks.map((c) => {
      const [cls, icon] = mark(c.score);
      return h('li', { class: cls }, h('span', { class: 'icon', 'aria-label': { ok: 'Good', part: 'Partly there', low: 'Weak' }[cls], role: 'img' }, icon), h('div', {}, h('strong', {}, c.name), h('p', {}, c.text)));
    })),
    result.tips.map((t) => h('p', { class: 'meta' }, t)),
    h('p', { class: 'meta' }, 'The coach checks your wording with simple rules, in English only. It has not seen a video, so trust your own scores more.'),
  ].filter(Boolean).flat();
}
