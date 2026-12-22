// The money rules. A paid job runs only with a key, a matching confirmed price, and room under the monthly limit.
import { validId } from './store.js';

export const fail = (status, message) => Object.assign(new Error(message), { status });

export function paidJobs({ store, providers, saveClip, readImage, env = process.env, now = () => new Date() }) {
  const find = (id) => providers.find((p) => p.id === id) ?? (() => { throw fail(404, 'Unknown tool.'); })();
  const month = () => now().toISOString().slice(0, 7);
  const spentThisMonth = () => store.all('jobs').filter((j) => j.at.startsWith(month())).reduce((sum, j) => sum + j.usd, 0);
  const cap = () => Number(store.get('settings', 'main')?.monthlyCap) || 0;
  const publicJob = ({ ref, ...job }) => job;
  const polling = new Map();

  for (const job of store.all('jobs').filter((j) => j.status === 'sending')) {
    store.put('jobs', { ...job, status: 'failed', error: 'The lab stopped while sending this. Check your account with the tool before trying again.' });
  }

  function budget() {
    return { cap: cap(), spent: Math.round(spentThisMonth() * 1000) / 1000 };
  }

  function check(body) {
    const provider = find(body.provider);
    const settings = body.settings ?? {};
    const request = { prompt: String(body.prompt ?? '').trim(), negative: String(body.negative ?? ''), settings, image: body.image ? readImage(body.image) : null };
    const problem = provider.validate(request);
    if (problem) throw fail(400, problem);
    return { provider, request, estimate: provider.estimate(settings) };
  }

  return {
    budget,
    list: () => providers.map((p) => ({ id: p.id, name: p.name, keyName: p.keyName, options: p.options, price: p.price, configured: Boolean(env[p.keyName]) })),

    estimate(body) {
      const { provider, estimate } = check(body);
      return { ...estimate, price: provider.price, ...budget() };
    },

    async start(body) {
      if (!validId(body.id ?? '')) throw fail(400, 'Missing job id.');
      if (store.get('jobs', body.id)) throw fail(409, 'This job was already sent. It will not be sent twice.');
      const { provider, request, estimate } = check(body);
      const key = env[provider.keyName];
      if (!key) throw fail(400, `Add ${provider.keyName} to your .env file first.`);
      if (body.confirmedUsd !== estimate.usd) throw fail(402, `Confirm the cost first: about $${estimate.usd}.`);
      const { cap: limit, spent } = budget();
      if (spent + estimate.usd > limit + 1e-9) throw fail(402, `This would pass your monthly limit of $${limit.toFixed(2)}. You have used about $${spent.toFixed(2)}.`);

      // Count the money before sending, so a crash or a second click can't hide a charge.
      const job = store.put('jobs', { id: body.id, provider: provider.id, usd: estimate.usd, at: now().toISOString(), status: 'sending' });
      try {
        job.ref = await provider.submit(request, key);
        job.status = 'working';
      } catch (err) {
        job.status = 'failed';
        job.error = err.message;
        // A clear refusal is not charged. After a lost connection we can't tell, so the cost stays counted.
        if (err.status >= 400 && err.status < 500) job.usd = 0;
      }
      return publicJob(store.put('jobs', job));
    },

    async status(id) {
      const job = store.get('jobs', id);
      if (!job) throw fail(404, 'Unknown job.');
      if (job.status !== 'working') return publicJob(job);
      if (!polling.has(id)) {
        polling.set(id, (async () => {
          const provider = find(job.provider);
          const state = await provider.poll(job.ref, env[provider.keyName]);
          if (state.status === 'done') Object.assign(job, { clip: await saveClip(state.url), status: 'done' });
          if (state.status === 'failed') Object.assign(job, { status: 'failed', error: state.error });
          if (state.status !== 'working') store.put('jobs', job);
        })().finally(() => polling.delete(id)));
      }
      await polling.get(id);
      return publicJob(job);
    },
  };
}
