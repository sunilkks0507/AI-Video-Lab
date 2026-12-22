// PixVerse V6 through fal.ai.
// Queue API: https://fal.ai/docs/documentation/model-apis/inference/queue
// Fields:    https://fal.ai/models/fal-ai/pixverse/v6/text-to-video/api
const base = () => process.env.FAL_QUEUE_URL || 'https://queue.fal.run';

// US dollars per second of video: [without audio, with audio]
const PRICES = {
  '360p': [0.025, 0.035],
  '540p': [0.035, 0.045],
  '720p': [0.045, 0.06],
  '1080p': [0.09, 0.115],
};
const ASPECTS = ['16:9', '9:16', '1:1', '4:3', '3:4', '21:9'];

async function call(url, key, init = {}) {
  // The key only ever goes to fal's queue host.
  if (new URL(url).origin !== new URL(base()).origin) throw new Error('fal.ai returned an unexpected address.');
  const res = await fetch(url, {
    ...init,
    headers: { Authorization: `Key ${key}`, 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(60_000),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = typeof body.detail === 'string' ? body.detail : JSON.stringify(body.detail ?? body);
    throw Object.assign(new Error(`fal.ai refused the request (${res.status}): ${detail.slice(0, 300)}`), { status: res.status });
  }
  return body;
}

export default {
  id: 'fal-pixverse-v6',
  name: 'PixVerse V6 (via fal.ai)',
  keyName: 'FAL_KEY',
  options: {
    modes: ['text-to-video', 'image-to-video'],
    aspects: ASPECTS,
    resolutions: Object.keys(PRICES),
    durations: Array.from({ length: 15 }, (_, i) => i + 1),
  },
  price: { source: 'https://fal.ai/models/fal-ai/pixverse/v6/text-to-video', checked: '2026-12-22' },

  estimate({ resolution, duration, audio }) {
    const perSecond = PRICES[resolution][audio ? 1 : 0];
    return {
      usd: Math.round(perSecond * duration * 1000) / 1000,
      basis: `${duration} seconds at $${perSecond} per second (${resolution}, ${audio ? 'with' : 'no'} audio)`,
    };
  },

  validate({ prompt, negative, settings, image }) {
    if (!PRICES[settings.resolution]) return 'Choose a resolution this tool supports.';
    if (!Number.isInteger(settings.duration) || settings.duration < 1 || settings.duration > 15) return 'Length must be 1 to 15 seconds.';
    if (!this.options.modes.includes(settings.mode)) return 'This tool does text to video and image to video only.';
    if (settings.mode === 'text-to-video' && !ASPECTS.includes(settings.aspect)) return 'Choose a shape this tool supports.';
    if (settings.mode === 'image-to-video' && !image) return 'Add a starting image first.';
    if (!prompt) return 'Write a prompt first.';
    if (Buffer.byteLength(prompt) > 2048 || Buffer.byteLength(negative || '') > 2048) return 'The prompt is too long for this tool (2,048 bytes at most).';
    return null;
  },

  async submit({ prompt, negative, settings, image }, key) {
    const input = {
      prompt,
      negative_prompt: negative || '',
      resolution: settings.resolution,
      duration: settings.duration,
      generate_audio_switch: Boolean(settings.audio),
    };
    if (settings.mode === 'image-to-video') input.image_url = image;
    else input.aspect_ratio = settings.aspect;
    const job = await call(`${base()}/fal-ai/pixverse/v6/${settings.mode}`, key, { method: 'POST', body: JSON.stringify(input) });
    return { status: job.status_url, response: job.response_url };
  },

  async poll(ref, key) {
    const state = await call(ref.status, key);
    if (state.status !== 'COMPLETED') return { status: 'working' };
    if (state.error) return { status: 'failed', error: String(state.error) };
    const result = await call(ref.response, key);
    return result.video?.url ? { status: 'done', url: result.video.url } : { status: 'failed', error: 'fal.ai finished without a video.' };
  },
};
