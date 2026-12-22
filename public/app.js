import { h, toast } from './lib/dom.js';
import { state, load, save, jobStatus, refreshBudget } from './lib/store.js';
import learn from './views/learn.js';
import prompt from './views/prompt.js';
import playground from './views/playground.js';
import compare from './views/compare.js';
import storyboard from './views/storyboard.js';
import library from './views/library.js';
import progress from './views/progress.js';
import tools from './views/tools.js';

const PAGES = [['learn', 'Learn', learn], ['prompt', 'Prompt', prompt], ['playground', 'Playground', playground], ['compare', 'Compare', compare], ['storyboard', 'Storyboard', storyboard], ['library', 'Library', library], ['progress', 'Progress', progress], ['tools', 'Tools', tools]];
const main = document.getElementById('main');

function render() {
  const [path, query = ''] = location.hash.slice(2).split('?');
  const [name, id] = path.split('/');
  const page = PAGES.find(([key]) => key === name) ?? PAGES[0];
  document.querySelector('nav').replaceChildren(...PAGES.map(([key, label]) => h('a', { href: `#/${key}`, 'aria-current': key === page[0] ? 'page' : null }, label)));
  document.querySelector('nav [aria-current]').scrollIntoView({ block: 'nearest', inline: 'center' });
  document.title = `${page[1]} · AI Video Lab`;
  main.replaceChildren(page[2]({ id, query: new URLSearchParams(query), refresh: render }));
}

// Paid clips take a while. Any that are still being made are checked here, even after a restart.
async function checkJobs() {
  for (const item of state.items.filter((i) => i.jobId && !i.clip && !i.jobError)) {
    try {
      const job = await jobStatus(item.jobId);
      if (job.status === 'done') await save('items', { ...item, clip: job.clip });
      else if (job.status === 'failed') await save('items', { ...item, jobError: job.error || 'The tool could not make this clip.' });
      else continue;
      await refreshBudget();
      toast(job.status === 'done' ? `"${item.title}" is ready.` : `"${item.title}" failed.`, job.status !== 'done');
      if (location.hash.startsWith('#/library')) render();
    } catch { /* try again on the next round */ }
  }
  setTimeout(checkJobs, 5000);
}

window.addEventListener('hashchange', () => { render(); scrollTo(0, 0); main.focus({ preventScroll: true }); });
document.querySelector('.skip').addEventListener('click', (event) => { event.preventDefault(); main.focus(); });
try {
  await load();
  render();
  checkJobs();
} catch (err) {
  main.replaceChildren(h('h1', {}, 'The lab could not start'), h('p', {}, err.message));
}
