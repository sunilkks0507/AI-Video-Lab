export const SKILLS = [
  { id: 'prompt', name: 'Prompt match', ask: 'Did you get what you asked for?', lesson: 'l1-2', tip: 'Write one subject and one action, then compare the clip with your prompt word by word.' },
  { id: 'motion', name: 'Motion', ask: 'Do people, objects and camera move naturally?', lesson: 'l2-3', tip: 'Use one action and one camera move, and change only the move between two clips.' },
  { id: 'consistency', name: 'Consistency', ask: 'Do faces, clothes and places stay the same?', lesson: 'l3-2', tip: 'Start from an image and paste the same character description into every prompt.' },
  { id: 'visual', name: 'Visual quality', ask: 'Is it sharp, well lit and free of glitches?', lesson: 'l2-2', tip: 'Name the light source and its direction, then try the same shot with a different light.' },
  { id: 'audio', name: 'Audio', ask: 'Does the sound fit and stay in time?', lesson: 'l4-2', tip: 'List each sound you want, or add voice and music in an editor.' },
  { id: 'story', name: 'Storytelling', ask: 'Would a viewer understand and care?', lesson: 'l4-1', tip: 'Plan a beginning, a change and an ending in the storyboard before you generate.' },
];

const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;

// Audio can be null ("not applicable") and is then left out.
export function average(scores) {
  const values = SKILLS.map((s) => scores?.[s.id]).filter((v) => v >= 1);
  return values.length ? mean(values) : null;
}

// Practice previews are drawings, not AI video, so they don't count towards your skills.
export const scoredVideos = (items) => items
  .filter((i) => i.tool !== 'practice' && i.scoredAt && average(i.scores) !== null)
  .sort((a, b) => a.scoredAt.localeCompare(b.scoredAt));

export function skillReport(items) {
  const recent = scoredVideos(items).slice(-5);
  const skills = SKILLS.map((s) => {
    const values = recent.map((i) => i.scores[s.id]).filter((v) => v >= 1);
    return { ...s, count: values.length, average: values.length ? mean(values) : null };
  });
  const ready = skills.filter((s) => s.count >= 3).sort((a, b) => a.average - b.average);
  return { skills, videos: recent.length, weakest: ready[0] ?? null };
}
