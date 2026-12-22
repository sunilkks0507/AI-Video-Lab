// Turns an idea into a script and shot list from templates. It is free and works offline.
// For a more original story, chatbotPrompt() asks any free chatbot, and parseShots() reads its answer.
import { buildPrompt } from './prompt.js';

const s = (purpose, share, shot, camera, action, line, audio) => ({ purpose, share, shot, camera, action, line, audio });

// In the text: {goal}, {change} and {ending} are your answers.
export const KINDS = {
  reel: {
    name: 'Short reel', length: 15, mood: 'playful and energetic',
    defaults: { goal: 'try something new', change: 'it does not go as planned', ending: 'it works at last' },
    shots: [
      s('Hook', 0.2, 'Close-up', 'handheld camera', 'looks up as if caught in the middle of something', 'Wait for it.', 'one short, sharp sound'),
      s('Set-up', 0.25, 'Medium shot', 'tracking shot following the subject', 'starts to {goal}', 'Today I am going to {goal}.', 'upbeat music starts'),
      s('Twist', 0.3, 'Close-up', 'slow zoom in', 'reacts with surprise as {change}', 'But {change}.', 'the music cuts out'),
      s('Payoff', 0.25, 'Wide shot', 'slow dolly out', 'celebrates as {ending}', 'And then {ending}.', 'the music returns at full volume'),
    ],
  },
  ad: {
    name: 'Product ad', length: 20, mood: 'confident and premium',
    defaults: { goal: 'make the day easier', change: 'one small detail makes the difference', ending: 'the day feels lighter' },
    shots: [
      s('Hook', 0.15, 'Extreme close-up', 'static camera', 'catches the light, with only one detail visible', 'Look closer.', 'a soft, low tone'),
      s('Reveal', 0.25, 'Medium shot', 'orbit around the subject', 'is revealed in full as the light grows', 'Made to {goal}.', 'gentle music starts'),
      s('Detail', 0.25, 'Close-up', 'slow dolly in', 'shows its texture and finish as a hand reaches for it', 'Because {change}.', 'a quiet, tactile click'),
      s('Benefit', 0.2, 'Wide shot', 'slow pan right', 'is being used naturally by one person', 'So {ending}.', 'the music lifts'),
      s('End frame', 0.15, 'Medium shot', 'static camera', 'rests in the centre with empty space above it', 'See it for yourself.', 'the last note fades'),
    ],
  },
  explainer: {
    name: 'Explainer', length: 40, mood: 'clear and friendly',
    defaults: { goal: 'understand one simple idea', change: 'the idea is easier than it looks', ending: 'you can use it today' },
    shots: [
      s('Question', 0.15, 'Medium shot', 'static camera', 'faces the camera and raises one hand, about to ask a question', 'Have you ever wanted to {goal}?', 'light background music'),
      s('Problem', 0.2, 'Close-up', 'slow dolly in', 'frowns at a messy table covered in papers', 'Most explanations make it harder than it needs to be.', 'papers shuffling'),
      s('Key idea', 0.25, 'Medium shot', 'static camera', 'clears the table and places one simple object in the centre', 'Here is the key: {change}.', 'a soft chime'),
      s('Example', 0.25, 'Over-the-shoulder shot', 'slow dolly in', 'moves the object step by step to show how it works', 'Take it one step at a time.', 'quiet movement sounds'),
      s('Recap', 0.15, 'Medium shot', 'slow dolly out', 'smiles and nods at the finished result', 'Now {ending}.', 'the music resolves'),
    ],
  },
  film: {
    name: 'Short film', length: 45, mood: 'quiet, then hopeful',
    defaults: { goal: 'find the way home', change: 'the path is gone', ending: 'a light appears in the distance' },
    shots: [
      s('World', 0.18, 'Extreme wide shot', 'slow pan right', 'is a small figure in a large, empty space', 'Some days start like any other.', 'wind and distant birds'),
      s('Want', 0.17, 'Medium shot', 'tracking shot following the subject', 'moves with purpose, trying to {goal}', 'There was only one thing to do: {goal}.', 'footsteps'),
      s('Problem', 0.17, 'Close-up', 'slow dolly in', 'stops suddenly, realising that {change}', 'Then {change}.', 'the sound drops to near silence'),
      s('Low point', 0.16, 'Wide shot', 'static camera', 'sits down alone and looks at the ground', '', 'one long, low note'),
      s('Choice', 0.16, 'Extreme close-up', 'static camera', 'slowly looks up with a determined expression', 'Giving up would have been easy.', 'a slow breath in'),
      s('Ending', 0.16, 'Wide shot', 'crane up', 'steps forward as {ending}', 'And {ending}.', 'warm music rises'),
    ],
  },
};

const clean = (text) => (text ?? '').trim().replace(/[.\s]+$/, '');

export function draftShots(kind, answers, length, makeId) {
  const template = KINDS[kind];
  const get = (key) => clean(answers[key]) || template.defaults[key];
  const fill = (text) => text.replace(/\{(\w+)\}/g, (_, key) => get(key));
  return template.shots.map(({ share, ...shot }) => ({
    ...shot, id: makeId(), action: fill(shot.action), line: fill(shot.line), seconds: Math.max(2, Math.round(length * share)),
  }));
}

// The character and place are pasted word for word into every shot. That repetition is what keeps them looking the same.
export const shotFields = (board, shot) => ({
  subject: board.hero, action: shot.action, setting: board.place, shot: shot.shot, camera: shot.camera,
  lighting: board.lighting, style: board.style, mood: board.mood, audio: shot.audio, avoid: 'text, logos, extra people',
});
export const shotPrompt = (board, shot) => buildPrompt(shotFields(board, shot));

export function chatbotPrompt(board) {
  return `You are a film director helping a beginner. Turn this idea into a ${KINDS[board.kind].name.toLowerCase()} of about ${board.length} seconds.

Idea: ${board.idea}
Main character or product: ${board.hero || 'you choose, and describe it in one precise sentence'}
Place: ${board.place || 'you choose'}

Rules:
- Use 4 to 7 shots of 2 to 10 seconds. Each shot has one action and one camera movement.
- Write actions in the present tense, so they read naturally after the character description.
- Don't use real people, brands or existing characters.

Answer with JSON only, in exactly this shape:
{"hero":"","place":"in ...","lighting":"","style":"","mood":"","shots":[{"purpose":"","seconds":5,"shot":"Medium shot","camera":"static camera","action":"","line":"voice-over or empty","audio":""}]}`;
}

export function parseShots(text, makeId) {
  let data;
  try { data = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)); } catch { /* handled below */ }
  if (!Array.isArray(data?.shots) || data.shots.length === 0) throw new Error('That answer is not in the expected format. Ask the chatbot to "answer with the JSON only", then paste all of it.');
  const str = (value) => (typeof value === 'string' ? value.trim() : '');
  const look = Object.fromEntries(['hero', 'place', 'lighting', 'style', 'mood'].map((k) => [k, str(data[k])]).filter(([, v]) => v));
  const shots = data.shots.slice(0, 20).map((shot) => ({
    id: makeId(),
    ...Object.fromEntries(['purpose', 'shot', 'camera', 'action', 'line', 'audio'].map((k) => [k, str(shot?.[k])])),
    seconds: Math.min(60, Math.max(1, Math.round(Number(shot?.seconds)) || 5)),
  }));
  return { look, shots };
}

export function scriptText(board) {
  let at = 0;
  const time = (n) => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;
  const rows = board.shots.map((shot, i) => {
    const from = at;
    at += shot.seconds;
    return `${i + 1}. ${shot.purpose} (${time(from)} to ${time(at)})\nPicture: ${shot.action}\nVoice: ${shot.line || '(none)'}\nSound: ${shot.audio || '(none)'}\nPrompt: ${shotPrompt(board, shot)}`;
  });
  return `${board.idea}\n\n${rows.join('\n\n')}`;
}
