import { FIELDS, buildPrompt } from './prompt.js';

const SETTINGS = [['tool', 'Tool'], ['mode', 'Mode'], ['aspect', 'Shape'], ['duration', 'Length'], ['resolution', 'Resolution'], ['audio', 'Sound']];

// Lists what differs between clips. Prompts are compared part by part when each one still matches its fields.
export function differences(items) {
  const byParts = items.every((i) => i.fields && buildPrompt(i.fields) === i.prompt);
  const rows = [
    ...SETTINGS.map(([id, label]) => ({ id, label, values: items.map((i) => (id === 'tool' ? i.tool : i.settings?.[id] ?? '')) })),
    { id: 'image', label: 'Starting image', values: items.map((i) => i.image ?? '') },
    ...(byParts
      ? FIELDS.map((f) => ({ id: f.id, label: f.label, values: items.map((i) => (i.fields[f.id] ?? '').trim()) }))
      : [{ id: 'prompt', label: 'Prompt', values: items.map((i) => i.prompt.trim()) }]),
  ];
  return rows.filter((row) => new Set(row.values.map(String)).size > 1);
}
