// The prompt coach. It is a set of rules, so it is free and works offline.
// It checks the wording of a prompt. It can't know how a video tool will respond.
import { buildPrompt, splitAvoid } from './prompt.js';

const words = (list) => new RegExp(`\\b(?:${list})\\b`, 'i');
const SHOT = words("(?:extreme |medium |big )?close[- ]?ups?|(?:extreme |ultra[- ]|medium )?(?:wide|long|full)[- ](?:shot|angle|view)|medium shot|establishing shot|over[- ]the[- ]shoulder(?: shot)?|bird'?s[- ]eye(?: view)?|low[- ]angle|high[- ]angle|aerial|drone shot|top[- ]down|point of view|pov|macro shot|two[- ]shot");
const MOVES = {
  static: words('static (?:camera|shot|frame)|locked[- ]off|fixed camera|tripod|camera (?:stays|holds|remains) still'),
  pan: words('pans?|panning|whip pan'),
  tilt: words('tilts?(?: up| down)|tilting'),
  dolly: words('doll(?:y|ies)|push(?:es)?[- ]in|pull(?:s)?[- ](?:back|out)|camera moves (?:in|closer|back|toward\\w*)'),
  zoom: words('zooms?|zooming'),
  track: words('tracking(?: shot)?|(?:camera )?follow(?:s|ing) (?:the|him|her|them|it)|steadicam'),
  orbit: words('orbits?|orbiting|arc shot|circles around'),
  crane: words('crane(?: up| down| shot)|boom (?:up|down)|jib'),
  handheld: words('hand[- ]?held'),
};
const LENS = words('\\d{2,3} ?mm|wide[- ]angle lens|macro(?: lens)?|telephoto|anamorphic|depth of field|deep focus|bokeh|blurred background|fisheye');
const LIGHT = words('light|lights|lighting|lit|sunlight|sunlit|moonlight|candlelight|firelight|backlit|backlight|golden hour|blue hour|neon|overcast|silhouette|shadows?|sun|glow\\w*|lamp\\w*|lantern\\w*');
const VAGUE_LIGHT = words('(?:good|nice|beautiful|great|perfect|cinematic|dramatic) light(?:ing)?');
const STYLE = words('photo-?realistic|realistic|documentary|film(?:ic)?(?: grain)?|animat(?:ed|ion)|anime|clay|stop[- ]motion|watercolou?r|commercial|noir|black and white|vintage|retro|3d|2d|pixel art|illustration|vhs|style');
const MOOD = words('mood|calm|hopeful|tense|playful|nostalgic|myster(?:y|ious)|peaceful|joyful|sad|melanchol\\w*|eerie|energetic|romantic|premium|serene|cozy|cosy|ominous|warm and|quiet');
const PACE = words('pacing|slow(?:ly)?|slow motion|real[- ]time|fast|quick(?:ly)?|unhurried|time[- ]?lapse|continuous take|gently|sudden(?:ly)?');
const SETTING = words("(?:in|on|at|inside|outside|beside|under|through|across|along|near|by|over|against|down|beneath|behind|between|among)\\s+(?:an?|the|her|his|their|its|some|two|three|wet|dark|empty|busy|\\w+ing)\\s+\\w+|indoors|outdoors|at (?:night|dawn|dusk|sunrise|sunset)|background");
const AUDIO = words('audio|sounds?|music|says?|voice(?:over)?|dialogue|silent|silence|sfx|ambien(?:t|ce)|no music|hum(?:ming)?|whisper\\w*');
const VAGUE = /\b(?:amazing|awesome|beautiful|cool|epic|great|good|nice|perfect|stunning|incredible|best|cinematic|high[- ]quality|masterpiece|4k|8k|ultra[- ]hd|very|really|something|some kind of|stuff|things?)\b/gi;
const NEGATIVE = /\b(?:no|without|don't|do not|not|never)\b/i;
const ACTION = /\b(?:walk|run|jump|turn|look|open|close|pour|lift|slid|slide|push|pull|smil|danc|sit|stand|fly|flie|fall|rise|spin|rotat|swim|driv|rid|writ|read|cook|stir|cut|chop|hold|pick|plac|put|reach|wav|laugh|talk|speak|say|cry|sleep|play|climb|crawl|chas|catch|throw|kick|drink|eat|paint|build|break|melt|grow|bloom|float|drift|glid|roll|swing|shak|nod|blink|leap|land|gallop|row|sweep|knead|sip|step|lean|bend|tie|unwrap|reveal|emerg|burn|flicker|splash|drip|fill|type|tap|press|race|hover|circl|enter|leav|wip|bark|sniff|stretch|wait|watch|gaz|feed|serv|deliver|search|explor|wash|clean|mix|bake|bak|march|crouch|kneel|whisper|shout|sing|juggl|ski|sail|bounc|crash|explod|approach|pet|hug|kiss|point|knock|sew|carv|repair|fold|stroll|sprint|jog|skat|surf|twirl)(?:s|es|ed|ing|ning|ting|ping|ies|e|en)?\b/gi;
const STOP = new Set('a an the and or of in on at to with for from by is are was be being it its his her their them they he she this that as into over under then while very shot camera video scene clip make show create generate please want i me my subject toward slowly small natural movements there'.split(' '));

export const CHECKS = [
  { id: 'subject', name: 'Subject', weight: 20 },
  { id: 'action', name: 'Action', weight: 18 },
  { id: 'setting', name: 'Setting', weight: 12 },
  { id: 'camera', name: 'Shot and camera', weight: 16 },
  { id: 'lighting', name: 'Lighting', weight: 12 },
  { id: 'look', name: 'Style and mood', weight: 10 },
  { id: 'focus', name: 'Focus and clear wording', weight: 12 },
];

const countWords = (text) => (text.match(/[\p{L}\p{N}']+/gu) ?? []).length;

// Words that carry detail about the scene, once camera, light and style words are set aside.
function detailWords(text) {
  // "Lighting: ..." and similar parts describe the shot, not the subject.
  let rest = text.replace(/\b(?:Setting|Lighting|Style|Mood|Pacing):[^.]*\.?/g, ' ');
  for (const re of [SHOT, ...Object.values(MOVES), LENS, VAGUE_LIGHT, STYLE, MOOD]) rest = rest.replace(new RegExp(re.source, 'gi'), ' ');
  rest = rest.replace(VAGUE, ' ').replace(ACTION, ' ');
  return new Set((rest.toLowerCase().match(/[\p{L}']{3,}/gu) ?? []).filter((w) => !STOP.has(w))).size;
}

export function coach(input) {
  const { prompt, negative } = splitAvoid(input ?? '');
  if (countWords(prompt) === 0) return null;

  // "Audio: ... no music" is a useful instruction, so the clear-wording check skips the audio part.
  const visual = prompt.replace(/\bAudio:[^.]*\.?/i, ' ');
  const total = countWords(prompt);
  const details = detailWords(visual);
  const actions = [...new Set((visual.match(ACTION) ?? []).map((a) => a.toLowerCase().slice(0, 4)))];
  const moves = Object.keys(MOVES).filter((m) => MOVES[m].test(visual));
  const vague = [...new Set((visual.match(VAGUE) ?? []).map((v) => v.toLowerCase()))];
  const hasShot = SHOT.test(visual);
  const notes = {};
  const note = (id, score, text) => { notes[id] = { score, text }; };

  if (details >= 6) note('subject', 1, 'There are enough concrete details to picture the scene.');
  else if (details >= 3) note('subject', 0.55, 'The subject is there, but plain. Add two details you could point at, such as age, clothing, colour or material.');
  else note('subject', 0.2, 'It is hard to picture the subject. Say exactly who or what we see.');

  if (actions.length === 0) note('action', 0.15, 'Nothing clearly happens. Give the subject one action, or the clip may look like a still photo.');
  else if (actions.length <= 3) note('action', 1, 'There is clear movement to show.');
  else note('action', 0.5, `There are about ${actions.length} actions. A clip of 5 to 10 seconds usually holds one or two, so split the rest into more shots.`);

  if (SETTING.test(visual)) note('setting', 1, 'The scene has a place.');
  else note('setting', 0.15, 'There is no place or time of day, so the tool will invent one.');

  if (moves.length > 2 || (moves.includes('static') && moves.length > 1)) note('camera', 0.4, `These camera moves may fight each other: ${moves.join(', ')}. Keep one.`);
  else if (hasShot && moves.length) note('camera', 1, 'Both the framing and the camera movement are set.');
  else if (hasShot) note('camera', 0.6, 'The framing is set, but not the movement. Add one move, or say "static camera".');
  else if (moves.length) note('camera', 0.6, 'The movement is set, but not the framing. Add a shot type, such as "medium shot".');
  else note('camera', 0.1, 'There is no shot type or camera movement, so you are leaving both to chance.');

  if (LIGHT.test(visual.replace(new RegExp(VAGUE_LIGHT.source, 'gi'), ' '))) note('lighting', 1, 'The light is described.');
  else if (VAGUE_LIGHT.test(visual)) note('lighting', 0.35, 'Words like "beautiful lighting" don\'t say what the light does. Name the source and direction.');
  else note('lighting', 0.1, 'There is no lighting. It changes the look more than almost anything else.');

  const look = [STYLE, MOOD].filter((re) => re.test(visual)).length;
  note('look', [0.15, 0.7, 1][look], ['Name a visual style and a feeling.', 'You have either a style or a mood. Adding the other gives a clearer look.', 'Style and mood are both set.'][look]);

  const issues = [];
  if (vague.length) issues.push(`Empty words: ${vague.join(', ')}. They sound good but give the tool nothing to draw.`);
  if (NEGATIVE.test(visual)) issues.push('The prompt says what you don\'t want. Naming a thing can make it appear, so move it to "Things to avoid".');
  if (total > 150) issues.push(`It is ${total} words long. Past about 150, tools tend to skip parts.`);
  if (total < 12) issues.push('It is very short, so the tool will fill in most of it by itself.');
  note('focus', Math.max(0, 1 - issues.length * 0.4), issues.join(' ') || 'The wording is concrete and a good length.');

  const checks = CHECKS.map((c) => ({ ...c, ...notes[c.id] }));
  return {
    score: Math.round(checks.reduce((sum, c) => sum + c.score * c.weight, 0)),
    checks,
    weakest: [...checks].sort((a, b) => (1 - b.score) * b.weight - (1 - a.score) * a.weight).filter((c) => c.score < 1).slice(0, 3),
    tips: [
      !AUDIO.test(prompt) && 'If your tool makes sound, add an audio line that names each sound.',
      !LENS.test(visual) && 'A lens, such as "35mm lens", is optional but gives you more control.',
    ].filter(Boolean),
    ...improve({ prompt, negative, visual, notes, moves, hasShot, actions }),
  };
}

const pick = (text, table, fallback) => table.find(([re]) => re.test(text))?.[1] ?? fallback;

// Keeps your idea and fills the gaps with sensible defaults. Every addition is listed so you can change it.
function improve({ prompt, negative, visual, notes, moves, hasShot, actions }) {
  let core = prompt
    .replace(new RegExp(VAGUE_LIGHT.source, 'gi'), ' ')
    .replace(VAGUE, ' ')
    .replace(/^\s*(?:please\s+)?(?:make|create|generate|show|give)\s+(?:me\s+)?(?:an?\s+)?(?:video|clip|scene|shot)?\s*(?:of|about|showing|where|with)?\s*/i, '');

  // Move "no people" and "without text" into the avoid line. Leave the audio part alone.
  const avoid = negative ? [negative] : [];
  const audioAt = core.search(/\bAudio:/i);
  const [scene, audio] = audioAt < 0 ? [core, ''] : [core.slice(0, audioAt), core.slice(audioAt)];
  core = scene.replace(/[,;]?\s*\b(?:and\s+)?(?:with\s+)?(?:no|without(?: any)?)\s+([\w' -]{2,40}?)(?=[,.;]|\s+(?:and|but)\b|$)/gi, (_all, what) => { avoid.push(what.trim()); return ''; }) + audio;

  core = core.replace(/\s+/g, ' ').replace(/\s+([,.;])/g, '$1').replace(/([,;])(?:\s*[,;.])+/g, '$1').replace(/\b(a|an) (?=[,.]|$)/gi, '')
    .replace(/\ba (?=[aeiou])/gi, (m) => `${m[0]}n `).replace(/\ban (?=[^aeiou\s])/gi, (m) => (/an (?=h)/i.test(m) ? m : `${m[0]} `)).replace(/^[\s,.;]+|[\s,;.]+$/g, '')
    .replace(/(?:[\s,]+(?:and|but|with|there is|there are|in|of))+$/i, '');

  const added = [];
  const add = (label, text) => { added.push({ label, text }); return text; };
  const product = words('product|bottle|shoe|watch|phone|perfume|package|cup|mug').test(visual);
  const night = words('night|midnight|neon|dark|moon').test(visual);
  const indoors = words('kitchen|room|office|bakery|cafe|café|shop|studio|house|inside|library|classroom|workshop').test(visual);

  const opening = [];
  if (!hasShot) opening.push(add('Shot type', product ? 'close-up' : words('landscape|mountains?|city|ocean|sea|desert|valley').test(visual) ? 'wide shot' : 'medium shot'));
  if (moves.length === 0) opening.push(add('Camera movement', pick(visual, [[words('run\\w*|walk\\w*|rid(?:es|ing)|driv\\w*|cycl\\w*'), 'tracking shot following the subject'], [words('product|bottle|shoe|watch|perfume'), 'orbit around the subject']], 'slow dolly in')));

  const extra = [];
  if (actions.length === 0) extra.push(`${add('Action', product ? 'It turns slowly on its base as light moves across the surface' : 'The subject slowly turns toward the camera, with small natural movements')}.`);
  if (notes.setting.score < 1) extra.push(`Setting: ${add('Setting', product ? 'on a plain stone table against a soft grey background' : night ? 'on a quiet city street at night' : 'in an open field in the early morning')}.`);
  if (notes.lighting.score < 1) extra.push(`Lighting: ${add('Lighting', product ? 'soft studio light from the left with a gentle rim light' : night ? 'neon signs reflecting on wet ground' : indoors ? 'soft window light from the left' : 'golden hour backlight with long shadows')}.`);
  if (!STYLE.test(visual)) extra.push(`Style: ${add('Style', product ? 'clean product commercial' : 'photorealistic, natural colours')}.`);
  if (!MOOD.test(visual)) extra.push(`Mood: ${add('Mood', product ? 'confident and premium' : 'calm and hopeful')}.`);
  if (!PACE.test(visual)) extra.push(`Pacing: ${add('Pacing', 'real-time, natural speed')}.`);

  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const body = [opening.length && `${cap(opening.join(', '))}.`, core && `${cap(core)}.`, ...extra].filter(Boolean).join(' ');
  const improved = avoid.length ? `${body}\nAvoid: ${[...new Set(avoid)].join(', ')}.` : body;
  return { improved, added };
}

export const coachFields = (fields) => coach(buildPrompt(fields));
