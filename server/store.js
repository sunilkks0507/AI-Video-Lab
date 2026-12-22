// Everything you save lives in the data/ folder as plain JSON files plus a clips/ folder.
import fs from 'node:fs';
import path from 'node:path';

export const COLLECTIONS = ['items', 'log', 'boards', 'lessons', 'settings', 'jobs'];
export const validId = (id) => /^[a-zA-Z0-9-]{1,64}$/.test(id);

export function openStore(dir) {
  const clipsDir = path.join(dir, 'clips');
  fs.mkdirSync(clipsDir, { recursive: true });
  const cache = {};
  const fileOf = (name) => path.join(dir, `${name}.json`);

  for (const name of COLLECTIONS) {
    const file = fileOf(name);
    if (!fs.existsSync(file)) { cache[name] = {}; continue; }
    try {
      cache[name] = JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch {
      // Stop instead of starting empty, because the next save would replace the damaged file.
      throw new Error(`${file} is damaged and can't be read. Restore it from a backup, or move it away to start fresh.`);
    }
  }

  const flush = (name) => {
    const tmp = `${fileOf(name)}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(cache[name], null, 2));
    fs.renameSync(tmp, fileOf(name));
  };

  return {
    clipsDir,
    all: (name) => Object.values(cache[name]),
    get: (name, id) => (Object.hasOwn(cache[name], id) ? cache[name][id] : undefined),
    put(name, record) {
      cache[name][record.id] = record;
      flush(name);
      return record;
    },
    remove(name, id) {
      delete cache[name][id];
      flush(name);
    },
  };
}
