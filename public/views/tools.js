import { h, field, select } from '../lib/dom.js';
import { state } from '../lib/store.js';
import { head } from './shared.js';

let use = '';

export default function tools() {
  const { tools: all, uses, updated, notes } = state.tools;
  const list = h('div', {});
  const name = (id) => all.find((t) => t.id === id)?.name ?? id;
  const jump = (id) => h('a', { href: `#tool-${id}`, onclick: (event) => {
    event.preventDefault();
    use = '';
    pick.value = '';
    draw();
    const el = document.getElementById(`tool-${id}`);
    el.open = true;
    el.scrollIntoView({ block: 'start' });
    el.querySelector('summary').focus({ preventScroll: true });
  } }, name(id));
  const pick = select([['', 'Everything'], ...uses.map((u) => [u.id, u.name])], use, (v) => { use = v; draw(); });
  function draw() {
    list.replaceChildren(...all.filter((t) => !use || t.uses.includes(use)).map((t) => h('details', { class: 'tool', id: `tool-${t.id}` },
      h('summary', {}, h('strong', {}, t.name), h('span', {}, t.freeTier ? `Free: ${t.freeTier}` : '')),
      h('dl', { class: 'facts' }, [['Good at', t.strengths], ['Limits', t.limits], ['Clip length', t.clipLength], ['Resolution', t.resolution], ['Price', t.price], ['Free tier', t.freeTier], ['API', t.api], ['Commercial use', t.commercialUse]].map(([k, v]) => [h('dt', {}, k), h('dd', {}, v || 'Not confirmed')])),
      h('p', { class: 'meta' }, `Checked ${t.checked}. Sources: `, t.sources.map((s, i) => [i ? ', ' : '', h('a', { href: s.url, target: '_blank', rel: 'noopener' }, s.title)])),
      h('a', { class: 'button', href: t.url, target: '_blank', rel: 'noopener' }, `Open ${t.name}`))));
  }
  draw();
  return h('div', {}, head('Tools', `One free and one paid pick for each job. Checked ${updated}. Prices and free plans change often.`),
    h('div', { class: 'scroll' }, h('table', { class: 'picks' }, h('thead', {}, h('tr', {}, ['Job', 'Free pick', 'Paid pick'].map((t) => h('th', { scope: 'col' }, t)))),
      h('tbody', {}, uses.map((u) => h('tr', {}, h('th', { scope: 'row' }, u.name), [u.free, u.paid].map((p) => h('td', {}, p ? [jump(p.tool), h('small', {}, p.why)] : 'None'))))))),
    h('h2', {}, 'All tools'), h('div', { class: 'narrow' }, field('Show tools for', pick)), list, notes && h('p', { class: 'meta' }, notes));
}
