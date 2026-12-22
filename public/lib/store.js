// The page's copy of your saved data, and the only place that talks to the local server.
export const state = { items: [], log: [], boards: [], lessons: [], settings: [], providers: [], budget: { cap: 0, spent: 0 }, tools: { tools: [], uses: [] } };

async function request(method, url, body, raw) {
  let res;
  try {
    res = await fetch(url, {
      method,
      headers: method === 'GET' ? {} : { 'X-Lab': '1', ...(raw ? {} : { 'Content-Type': 'application/json' }) },
      body: raw ?? (body ? JSON.stringify(body) : undefined),
    });
  } catch {
    throw new Error('The lab server is not answering. Check that the window where you ran "npm start" is still open.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? 'Something went wrong.');
  return data;
}

export async function load() {
  Object.assign(state, await request('GET', '/api/data'));
  state.tools = await request('GET', '/data/tools.json');
}

export async function save(collection, record) {
  const saved = await request('PUT', `/api/data/${collection}/${record.id}`, record);
  const list = state[collection];
  const at = list.findIndex((r) => r.id === saved.id);
  if (at < 0) list.push(saved); else list[at] = saved;
  return saved;
}

export async function remove(collection, id) {
  await request('DELETE', `/api/data/${collection}/${id}`);
  state[collection] = state[collection].filter((r) => r.id !== id);
}

export const upload = async (blob, name) => (await request('POST', `/api/clips?name=${encodeURIComponent(name)}`, null, blob)).clip;
export const estimate = (body) => request('POST', '/api/estimate', body);
export const startJob = (body) => request('POST', '/api/jobs', body);
export const jobStatus = (id) => request('GET', `/api/jobs/${id}`);
export const refreshBudget = async () => { state.budget = await request('GET', '/api/budget'); };

export const find = (collection, id) => state[collection].find((r) => r.id === id);
export const newId = () => crypto.randomUUID();
export const clipUrl = (name) => `/clips/${name}`;
export const byNewest = (list) => [...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

// The prompt you are working on. It survives a page reload.
const EMPTY = { fields: {}, prompt: '', edited: false, settings: { mode: 'text-to-video', aspect: '16:9', duration: 5, resolution: '720p', audio: false }, tool: 'practice', image: null, parentId: null, changed: '', boardId: null, shotId: null };
export function getDraft() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem('lab-draft')) ?? {}; } catch { /* start a fresh draft */ }
  return { ...EMPTY, ...saved, settings: { ...EMPTY.settings, ...saved.settings } };
}
export const setDraft = (draft) => localStorage.setItem('lab-draft', JSON.stringify(draft));
export const newDraft = (changes = {}) => setDraft({ ...structuredClone(EMPTY), ...changes, settings: { ...EMPTY.settings, ...changes.settings } });

export function toolName(id) {
  if (id === 'practice') return 'Practice preview';
  if (id === 'other') return 'Another tool';
  return state.providers.find((p) => p.id === id)?.name ?? state.tools.tools.find((t) => t.id === id)?.name ?? id;
}
