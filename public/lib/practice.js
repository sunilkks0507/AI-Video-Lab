// Practice previews: a simple drawn scene that shows framing, camera movement and light.
// It is not AI video. It exists so you can practise and compare without an account.
const has = (text, words) => new RegExp(`\\b(?:${words})`, 'i').test(text);

export function readScene(prompt, settings) {
  const p = prompt.toLowerCase();
  const size = { '16:9': [960, 540], '9:16': [540, 960], '1:1': [720, 720], '4:3': [800, 600], '3:4': [600, 800], '21:9': [1050, 450] }[settings.aspect] ?? [960, 540];
  const zoom = has(p, 'extreme close') ? 4.6 : has(p, 'close[- ]?up|macro') ? 2.9 : has(p, 'medium') ? 1.7 : has(p, 'extreme wide|aerial|drone|bird') ? 0.42 : has(p, 'wide|establishing') ? 0.68 : has(p, 'full shot') ? 1.05 : 1.2;
  const left = has(p, 'left');
  const camera = [
    ['static', 'static|locked|tripod'], ['orbit', 'orbit|arc shot|circles around'], ['track', 'tracking|follow'], ['dolly-out', 'dolly out|pull(?:s)? (?:back|out)'],
    ['dolly-in', 'dolly|push(?:es)? in'], ['zoom-out', 'zoom out'], ['zoom-in', 'zoom'], ['crane', 'crane'], ['tilt-down', 'tilt(?:s)? down'], ['tilt-up', 'tilt'], [left ? 'pan-left' : 'pan-right', 'pan\\b|pans|panning'], ['handheld', 'handheld|hand-held'],
  ].find(([, w]) => has(p, w))?.[0] ?? 'static';
  const light = has(p, 'neon|night|moon') ? 'night' : has(p, 'blue hour|twilight|dusk') ? 'blue' : has(p, 'golden|sunset|sunrise|dawn|backlight') ? 'golden' : has(p, 'candle|fire|dark') ? 'candle' : has(p, 'studio') ? 'studio' : has(p, 'overcast|fog|rain') ? 'overcast' : 'day';
  const place = has(p, 'street|city|alley|market|town|village|rooftop') ? 'city' : has(p, 'forest|tree|park|jungle|garden') ? 'forest' : has(p, 'sea|ocean|beach|lake|river') ? 'sea' : has(p, 'kitchen|room|bakery|studio|office|table|caf|shop|workshop') ? 'indoor' : 'hills';
  return {
    size, zoom, camera, light, place, seconds: Math.min(10, Math.max(2, Number(settings.duration) || 5)),
    animal: has(p, 'dog|puppy|terrier|cat\\b|cats\\b|kitten|horse|fox|wolf|lion|tiger|bear\\b|deer|cow\\b|animal'),
    moving: has(p, 'walk|run|rid|jog|danc|cycl'), product: has(p, 'product|bottle|shoe|watch|perfume|mug|cup'),
    weather: has(p, 'rain') ? 'rain' : has(p, 'snow') ? 'snow' : null, slow: has(p, 'slow motion') ? 0.4 : 1, bw: has(p, 'black and white|noir'),
  };
}

const LIGHTS = {
  day: { sky: ['#6fb1e0', '#d9ecf5'], far: '#8fb0b0', mid: '#5c8a72', ground: '#7d9a5f', subject: '#2b3440', rim: '#ffffff', skin: '#c98f6b' },
  golden: { sky: ['#e58a4e', '#fbd894'], far: '#c98a68', mid: '#8a5a4a', ground: '#7a5636', subject: '#33211f', rim: '#ffdf9a', skin: '#a8653f' },
  blue: { sky: ['#1f3560', '#7d8fbd'], far: '#4a5d8c', mid: '#30426b', ground: '#26345a', subject: '#141c33', rim: '#a9bff0', skin: '#7b7898' },
  night: { sky: ['#0b1026', '#232a55'], far: '#1c2447', mid: '#141a36', ground: '#12162b', subject: '#05070f', rim: '#ff5fa8', skin: '#6a4a7c' },
  candle: { sky: ['#150c08', '#3a2013'], far: '#2b180f', mid: '#22130c', ground: '#1a0f09', subject: '#0c0604', rim: '#ffab52', skin: '#8c5230' },
  studio: { sky: ['#c9ced3', '#f3f5f6'], far: '#dadfe3', mid: '#c6ccd1', ground: '#e6e9eb', subject: '#2f343b', rim: '#ffffff', skin: '#c08a68' },
  overcast: { sky: ['#8b959c', '#c5ccd0'], far: '#939ea3', mid: '#6d7a7c', ground: '#69756b', subject: '#2c3338', rim: '#dfe6ea', skin: '#a98672' },
};
const rand = (n) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };

export function drawFrame(ctx, scene, t) {
  const [w, h] = scene.size;
  const c = LIGHTS[scene.light];
  const e = t * t * (3 - 2 * t);
  const clock = t * scene.seconds * scene.slow;
  let camX = 0, camY = 0, dolly = 1, lens = 1, roll = 0;
  const swing = (e - 0.5) * 2;
  if (scene.camera === 'dolly-in') dolly = 1 + e * 0.6;
  if (scene.camera === 'dolly-out') dolly = 1.6 - e * 0.6;
  if (scene.camera === 'zoom-in') lens = 1 + e * 0.6;
  if (scene.camera === 'zoom-out') lens = 1.6 - e * 0.6;
  if (scene.camera === 'pan-right') camX = swing * 0.7;
  if (scene.camera === 'pan-left') camX = -swing * 0.7;
  if (scene.camera === 'tilt-up') camY = swing * 0.45;
  if (scene.camera === 'tilt-down') camY = -swing * 0.45;
  if (scene.camera === 'crane') camY = e * 0.9;
  if (scene.camera === 'handheld') { camX = Math.sin(clock * 3.1) * 0.035 + Math.sin(clock * 7.3) * 0.015; camY = Math.cos(clock * 2.7) * 0.03; roll = Math.sin(clock * 2.2) * 0.008; }
  const orbit = scene.camera === 'orbit' ? swing * 1.4 : 0;
  const track = scene.camera === 'track' ? clock * 0.55 : 0;
  const walk = scene.moving ? clock * 0.55 : 0;

  ctx.save();
  ctx.filter = scene.bw ? 'grayscale(1)' : 'none';
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, c.sky[0]);
  sky.addColorStop(0.75, c.sky[1]);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  ctx.translate(w / 2, h / 2);
  ctx.rotate(roll);

  // Each layer has a depth from 0 (far) to 1 (where the subject stands). A dolly moves near layers more than
  // far ones. A zoom enlarges everything equally. That difference is worth seeing in the comparison.
  const focus = scene.product ? 0.22 : scene.animal ? (scene.zoom >= 1.6 ? 0.42 : 0.35) : scene.zoom >= 1.6 ? 0.8 : 0.5;
  const unit = Math.min(w, h) * 0.62;
  const layer = (depth, draw, turns = true) => {
    const near = 1 + (scene.zoom * dolly - 1) * (0.25 + 0.75 * depth);
    const k = unit * near * lens;
    ctx.save();
    ctx.scale(k, -k);
    ctx.translate(-(camX + track) * (0.25 + 0.75 * depth) + (turns ? orbit * (1 - depth) : 0), -(focus + camY) * (0.45 + 0.55 * depth));
    draw();
    ctx.restore();
  };
  const box = (x, y, bw, bh, color) => { ctx.fillStyle = color; ctx.fillRect(x, y, bw, bh); };
  const disc = (x, y, r, color) => { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); };

  if (scene.place !== 'indoor') {
    layer(0, () => {
      if (scene.light === 'golden') disc(0.7, 0.55, 0.24, '#fff0c4');
      if (scene.light === 'night' || scene.light === 'blue') disc(0.9, 1.25, 0.09, '#eef1ff');
      if (scene.light === 'day') disc(-0.9, 1.3, 0.12, '#fffbe6');
      ctx.fillStyle = c.far;
      if (scene.place === 'sea') ctx.fillRect(-20, -5, 40, 5.35);
      else {
        ctx.beginPath(); ctx.moveTo(-20, -2);
        for (let x = -20; x <= 20; x += 0.25) ctx.lineTo(x, 0.5 + Math.sin(x * 1.7) * 0.16 + Math.sin(x * 0.7 + 1) * 0.2);
        ctx.lineTo(20, -2); ctx.fill();
      }
    });
  }
  layer(0.45, () => {
    box(-20, -5, 40, 5.05, c.mid);
    if (scene.place === 'indoor') {
      box(-20, 0, 40, 6, c.far);
      box(-1.5, 0.6, 0.8, 0.9, scene.light === 'candle' || scene.light === 'night' ? c.mid : '#fff8e2');
      box(-1.12, 0.6, 0.04, 0.9, c.mid); box(0.7, 0.95, 1.1, 0.05, c.mid);
      for (let i = 0; i < 5; i++) box(0.78 + i * 0.2, 1, 0.11, 0.12 + rand(i) * 0.16, c.ground);
    }
    for (let i = -24; i < 24; i++) {
      const x = i * 0.55 + rand(i) * 0.2;
      if (scene.place === 'city') {
        const top = 0.8 + rand(i + 40) * 1.1;
        box(x, 0, 0.48, top, c.mid);
        for (let r = 0; r < top * 6 - 1; r++) for (let q = 0; q < 3; q++) if (rand(i * 31 + r * 7 + q) > 0.55) box(x + 0.06 + q * 0.13, 0.12 + r * 0.16, 0.07, 0.08, scene.light === 'night' ? ['#ffd37a', '#ff5fa8', '#59d6e6'][(r + q) % 3] : c.sky[1]);
      }
      if (scene.place === 'forest') {
        const top = 0.9 + rand(i) * 0.7;
        box(x + 0.1, 0, 0.05, 0.4, c.subject);
        ctx.fillStyle = i % 2 ? c.mid : c.ground;
        ctx.beginPath(); ctx.moveTo(x - 0.16, 0.25); ctx.lineTo(x + 0.125, top); ctx.lineTo(x + 0.41, 0.25); ctx.fill();
      }
    }
  });
  layer(1, () => {
    box(-30, -6, 60, 6, c.ground);
    for (let i = -40; i < 40; i++) box(i * 0.5, -0.07 - rand(i) * 0.25, 0.14, 0.012, c.mid);
  });

  layer(1, () => {
    ctx.translate(scene.camera === 'track' ? track : walk - (scene.moving ? scene.seconds * scene.slow * 0.275 : 0), 0);
    if (scene.camera === 'orbit') ctx.scale(1 - Math.abs(swing) * 0.18, 1);
    ctx.fillStyle = 'rgba(0,0,0,.28)';
    ctx.beginPath(); ctx.ellipse(0, -0.01, 0.24, 0.035, 0, 0, 7); ctx.fill();
    if (scene.product) {
      box(-0.4, 0, 0.8, 0.07, c.mid);
      box(-0.09, 0.07, 0.18, 0.3, c.subject); box(-0.035, 0.37, 0.07, 0.08, c.subject); box(-0.09, 0.17, 0.18, 0.1, c.rim); box(0.065, 0.08, 0.012, 0.28, c.rim);
      return;
    }
    if (scene.animal) {
      const trot = Math.sin(clock * 8) * (scene.moving ? 0.07 : 0);
      const wag = Math.sin(clock * 9) * 0.05;
      ctx.lineCap = 'round';
      ctx.strokeStyle = ctx.fillStyle = c.skin;
      const line = (x1, y1, x2, y2, width) => { ctx.lineWidth = width; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); };
      line(-0.2, 0.3, -0.2 + trot, 0.03, 0.06); line(-0.13, 0.3, -0.13 - trot, 0.03, 0.06); line(0.13, 0.3, 0.13 + trot, 0.03, 0.06); line(0.2, 0.3, 0.2 - trot, 0.03, 0.06);
      line(-0.23, 0.4, -0.36, 0.56 + wag, 0.045);
      ctx.beginPath(); ctx.roundRect(-0.27, 0.25, 0.52, 0.2, 0.09); ctx.fill();
      line(0.2, 0.4, 0.27, 0.55, 0.12);
      disc(0.29, 0.6, 0.095, c.skin); ctx.beginPath(); ctx.roundRect(0.33, 0.53, 0.13, 0.08, 0.035); ctx.fill();
      disc(0.455, 0.59, 0.018, '#111'); disc(0.325, 0.625, 0.012, '#111');
      ctx.fillStyle = c.subject;
      ctx.beginPath(); ctx.moveTo(0.2, 0.66); ctx.lineTo(0.17, 0.5); ctx.lineTo(0.26, 0.6); ctx.fill();
      ctx.strokeStyle = c.rim; line(-0.2, 0.445, 0.16, 0.445, 0.01);
      return;
    }
    const step = Math.sin(clock * 7) * (scene.moving ? 0.13 : 0);
    const breathe = Math.sin(clock * 2) * 0.006;
    ctx.lineCap = 'round';
    ctx.strokeStyle = c.subject;
    const limb = (x1, y1, x2, y2, width) => { ctx.lineWidth = width; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); };
    limb(0.03, 0.46, 0.05 + step, 0.04, 0.085); limb(-0.03, 0.46, -0.05 - step, 0.04, 0.085);
    ctx.beginPath(); ctx.roundRect(-0.12, 0.42, 0.24, 0.38 + breathe, 0.07); ctx.fillStyle = c.subject; ctx.fill();
    limb(0.12, 0.73, 0.16 - step, 0.45, 0.06); limb(-0.12, 0.73, -0.16 + step, 0.45, 0.06);
    box(-0.035, 0.78, 0.07, 0.07, c.skin); disc(0, 0.91 + breathe, 0.085, c.skin);
    ctx.fillStyle = c.subject; ctx.beginPath(); ctx.arc(0, 0.925 + breathe, 0.09, -0.15, Math.PI + 0.15); ctx.fill();
    disc(-0.03, 0.9 + breathe, 0.009, '#111'); disc(0.034, 0.9 + breathe, 0.009, '#111');
    ctx.strokeStyle = c.rim; ctx.lineWidth = 0.012;
    ctx.beginPath(); ctx.arc(0, 0.91 + breathe, 0.088, -0.9, 0.7); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0.118, 0.48); ctx.lineTo(0.118, 0.74); ctx.stroke();
  });
  ctx.restore();

  if (scene.weather) {
    ctx.strokeStyle = ctx.fillStyle = 'rgba(235,240,255,.55)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 90; i++) {
      const fall = scene.weather === 'rain' ? 1.6 : 0.18;
      const y = ((rand(i) + clock * fall * (0.7 + rand(i + 9) * 0.6)) % 1) * h;
      const x = rand(i + 200) * w + (scene.weather === 'snow' ? Math.sin(clock + i) * 12 : 0);
      if (scene.weather === 'rain') { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 3, y + 20); ctx.stroke(); } else ctx.fillRect(x, y, 4, 4);
    }
  }
  if (scene.light === 'candle' || scene.light === 'night') {
    const glow = ctx.createRadialGradient(w / 2, h * 0.5, 0, w / 2, h * 0.5, Math.max(w, h) * 0.6);
    glow.addColorStop(0, scene.light === 'candle' ? 'rgba(255,160,70,.32)' : 'rgba(255,95,168,.14)');
    glow.addColorStop(1, 'rgba(0,0,0,.35)');
    ctx.fillStyle = glow; ctx.fillRect(0, 0, w, h);
  }
  ctx.font = '600 15px system-ui, sans-serif';
  const label = 'Practice preview, not AI video';
  const width = ctx.measureText(label).width;
  ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(10, h - 36, width + 18, 26);
  ctx.fillStyle = '#fff'; ctx.fillText(label, 19, h - 18);
}

export async function recordPractice(prompt, settings, canvas, onProgress) {
  const type = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'].find((m) => window.MediaRecorder?.isTypeSupported(m));
  if (!type || !canvas.captureStream) throw new Error('This browser can\'t record a preview. Use a recent version of Chrome, Edge or Firefox.');
  const scene = readScene(prompt, settings);
  [canvas.width, canvas.height] = scene.size;
  const ctx = canvas.getContext('2d');
  drawFrame(ctx, scene, 0);

  const stream = canvas.captureStream(30);
  const recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 3_000_000 });
  const chunks = [];
  recorder.ondataavailable = (event) => chunks.push(event.data);
  const stopped = new Promise((resolve, reject) => { recorder.onstop = resolve; recorder.onerror = () => reject(new Error('The preview could not be recorded.')); });
  recorder.start();
  const start = performance.now();
  // A timer keeps going when the tab is in the background. Animation frames would stop.
  await new Promise((resolve) => {
    const timer = setInterval(() => {
      const t = Math.min(1, (performance.now() - start) / (scene.seconds * 1000));
      drawFrame(ctx, scene, t);
      onProgress?.(t);
      if (t === 1) { clearInterval(timer); resolve(); }
    }, 1000 / 30);
  });
  recorder.stop();
  await stopped;
  stream.getTracks().forEach((track) => track.stop());
  return { blob: new Blob(chunks, { type }), name: type.includes('mp4') ? 'practice.mp4' : 'practice.webm', seconds: scene.seconds };
}
