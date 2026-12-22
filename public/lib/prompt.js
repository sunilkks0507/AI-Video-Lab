// The 12 parts of a video prompt, and how they join into one.
export const FIELDS = [
  { id: 'subject', label: 'Subject', help: 'Who or what we see. Add two or three details you could point at.', example: 'an elderly baker with flour on her striped apron' },
  { id: 'action', label: 'Action', help: 'One thing that happens, in the present tense.', example: 'slides a tray of loaves into a stone oven' },
  { id: 'setting', label: 'Setting', help: 'Where and when.', example: 'in a small village bakery before sunrise' },
  { id: 'shot', label: 'Shot type', help: 'How much of the subject fills the frame.', example: 'Medium shot', options: ['Extreme wide shot', 'Wide shot', 'Full shot', 'Medium shot', 'Close-up', 'Extreme close-up', 'Over-the-shoulder shot', "Bird's-eye view", 'Low-angle shot'] },
  { id: 'camera', label: 'Camera movement', help: 'Pick one. Two moves in a short clip usually blur together.', example: 'slow dolly in', options: ['static camera', 'slow pan left', 'slow pan right', 'tilt up', 'tilt down', 'slow dolly in', 'slow dolly out', 'slow zoom in', 'tracking shot following the subject', 'orbit around the subject', 'crane up', 'handheld camera'] },
  { id: 'lens', label: 'Lens', help: 'Wide lenses show space. Long lenses isolate the subject.', example: '50mm lens, shallow depth of field', options: ['24mm wide-angle lens', '35mm lens', '50mm lens, shallow depth of field', '85mm lens, blurred background', 'macro lens', 'deep focus, everything sharp'] },
  { id: 'lighting', label: 'Lighting', help: 'Name the source and direction, not just "good lighting".', example: 'warm firelight from the oven on one side of her face', options: ['golden hour backlight', 'soft overcast daylight', 'soft window light from the left', 'blue hour twilight', 'neon signs reflecting on wet ground', 'candlelight in a dark room', 'bright, even studio light', 'hard midday sun'] },
  { id: 'style', label: 'Style', help: 'The overall look.', example: 'realistic documentary film', options: ['photorealistic, natural colours', 'realistic documentary film', '35mm film with light grain', 'clean product commercial', 'stop-motion clay', '2D hand-drawn animation', '3D animated film', 'black and white film'] },
  { id: 'mood', label: 'Mood', help: 'The feeling, in one or two words.', example: 'calm and hopeful', options: ['calm and hopeful', 'tense and quiet', 'playful and energetic', 'warm and nostalgic', 'mysterious', 'confident and premium'] },
  { id: 'pacing', label: 'Pacing', help: 'How fast things move.', example: 'slow and unhurried', options: ['slow and unhurried', 'real-time, natural speed', 'slow motion', 'fast and energetic', 'one continuous take'] },
  { id: 'audio', label: 'Audio', help: 'Only some tools make sound. Name each sound you want.', example: 'crackling fire, tray scraping on stone, no music' },
  { id: 'avoid', label: 'Things to avoid', help: 'Plain nouns, such as "text, logos, extra people".', example: 'text, logos, extra people' },
];
export const FIELD_IDS = FIELDS.map((f) => f.id);
export const labelOf = (id) => FIELDS.find((f) => f.id === id)?.label ?? id;

const tidy = (text) => (text ?? '').trim().replace(/\s+/g, ' ').replace(/[.,;]+$/, '');
const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1);
const sentence = (parts, join = ', ') => {
  const text = parts.map(tidy).filter(Boolean).join(join);
  return text ? `${capital(text)}.` : '';
};

export function buildPrompt(fields) {
  const f = fields;
  const lines = [
    sentence([f.shot, f.camera, f.lens]),
    sentence([f.subject, f.action, f.setting], ' '),
    tidy(f.lighting) && `Lighting: ${tidy(f.lighting)}.`,
    tidy(f.style) && `Style: ${tidy(f.style)}.`,
    tidy(f.mood) && `Mood: ${tidy(f.mood)}.`,
    tidy(f.pacing) && `Pacing: ${tidy(f.pacing)}.`,
    tidy(f.audio) && `Audio: ${tidy(f.audio)}.`,
  ].filter(Boolean);
  const body = lines.join(' ');
  return tidy(f.avoid) ? `${body}\nAvoid: ${tidy(f.avoid)}.`.trim() : body;
}

// Tools with a separate "negative prompt" box want the avoid line on its own.
export function splitAvoid(prompt) {
  const match = /(?:^|\n)\s*avoid:\s*([^\n]*)\s*$/i.exec(prompt);
  if (!match) return { prompt: prompt.trim(), negative: '' };
  return { prompt: prompt.slice(0, match.index).trim(), negative: tidy(match[1]) };
}
