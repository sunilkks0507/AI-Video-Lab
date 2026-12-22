import { h, action } from '../lib/dom.js';
import { find, save } from '../lib/store.js';
import { LEVELS, LESSONS } from '../data/lessons.js';
import { head, openDraft, freePick, go } from './shared.js';

const checked = (lesson) => find('lessons', lesson.id)?.checks ?? [];
export const isDone = (lesson) => lesson.checklist.every((_, i) => checked(lesson).includes(i));
export const nextLesson = () => LESSONS.find((l) => !isDone(l));

export default function learn({ id, refresh }) {
  const lesson = LESSONS.find((l) => l.id === id);
  return lesson ? lessonPage(lesson, refresh) : overview();
}

function overview() {
  const next = nextLesson();
  const done = LESSONS.filter(isDone).length;
  return h('div', {},
    head('Learn by making', `${done} of ${LESSONS.length} lessons done. Every exercise can start free, and most take a few minutes.`),
    next
      ? h('section', { class: 'next' }, h('p', {}, done ? 'Next lesson' : 'Start here'), h('h2', {}, next.title), h('p', {}, next.exercise), h('a', { class: 'button primary', href: `#/learn/${next.id}` }, done ? 'Continue' : 'Start the first lesson'))
      : h('section', { class: 'next' }, h('h2', {}, 'You finished every lesson'), h('p', {}, 'Your progress page shows which skill to practise next.'), h('a', { class: 'button primary', href: '#/progress' }, 'See progress')),
    LEVELS.map((level) => {
      const lessons = LESSONS.filter((l) => l.level === level.id);
      return h('section', { class: 'level' },
        h('h2', {}, h('span', { class: 'tape' }, `Level ${level.id}`), level.name),
        h('ul', { class: 'lessons' }, lessons.map((l) => h('li', {}, h('a', { href: `#/learn/${l.id}` }, h('span', {}, l.title), h('small', {}, isDone(l) ? '✓ Done' : checked(l).length ? `${checked(l).length} of ${l.checklist.length}` : `${l.minutes} min`))))));
    }));
}

function start(lesson) {
  const t = lesson.try;
  if (t.to === 'playground' || t.to === 'prompt') {
    openDraft({ fields: t.fields, tool: t.tool === 'free' ? freePick('text-to-video') ?? 'practice' : 'practice', settings: { mode: t.mode ?? 'text-to-video' } }, t.to);
  } else go(`#/${t.to}${t.kind ? `/new?kind=${t.kind}` : ''}`);
}

function lessonPage(lesson, refresh) {
  const at = LESSONS.indexOf(lesson);
  const after = LESSONS[at + 1];
  const status = h('p', { class: 'meta' });
  const showStatus = () => { status.textContent = isDone(lesson) ? '✓ Lesson done' : 'Tick every line to finish the lesson.'; };
  showStatus();
  return h('article', { class: 'lesson' },
    h('p', {}, h('a', { href: '#/learn' }, '← All lessons')),
    head(lesson.title, `Level ${lesson.level} · about ${lesson.minutes} minutes`),
    lesson.text.map((p) => h('p', {}, p)),
    h('section', { class: 'example' },
      h('div', {}, h('h3', {}, 'Weaker'), h('p', {}, lesson.example.weak)),
      h('div', { class: 'strong' }, h('h3', {}, 'Stronger'), h('p', {}, lesson.example.strong)),
      h('p', { class: 'why' }, lesson.example.why)),
    h('section', { class: 'exercise' }, h('h2', {}, 'Your turn'), h('p', {}, lesson.exercise), action(lesson.try.label, () => start(lesson), { class: 'primary' })),
    h('section', {}, h('h2', {}, 'Checklist'),
      lesson.checklist.map((text, i) => {
        const box = h('input', { type: 'checkbox', checked: checked(lesson).includes(i), onchange: async () => {
          const checks = new Set(checked(lesson));
          if (box.checked) checks.add(i); else checks.delete(i);
          await save('lessons', { id: lesson.id, checks: [...checks], updatedAt: new Date().toISOString() });
          showStatus();
        } });
        return h('label', { class: 'check' }, box, text);
      }), status),
    after && h('p', {}, h('a', { href: `#/learn/${after.id}` }, `Next: ${after.title} →`)));
}
