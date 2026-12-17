// The arrangement of the three takes (capture.mjs, step `compose`): the computer's window fills the record, and the
// tablet and the phone lie on it, at one scale for the three, each in a plain ink edge (no brand, no device). Nothing
// is drawn over or around what the app shows but those edges and their shadow. Two clips from the same board: the whole
// of it, and, for a phone's width, a camera over it that stops at each screen's score.
import { chromium } from '@playwright/test';
import { execFileSync, execSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const FPS = 30;
const LEAD = 1.4; // seconds of the score still before the first note
// The whole clip, always the same (Base.astro states it): the takes pause a few hundredths apart from one recording to the
// next, and the still at the end, some 1.3 s, takes up the difference.
const DURATION = 323 / FPS;
const RELEASE = 0.25; // the fade where the takes paused
const BAR = (4 * 60) / 116;

// The board, in the record's own 800 x 520
const BOARD = { width: 800, height: 520 };
const PLACES = {
  computer: { x: 0, y: 0, width: 800, height: 520, edge: 0, radius: 0 },
  tablet: { x: 397, y: 268, width: 236, height: 339.6, edge: 7, radius: 5 },
  phone: { x: 657, y: 244, width: 117, height: 253.2, edge: 4.5, radius: 9 },
};
// Where the camera of the phone's clip stops, by the left edge, the top and the width (the height follows)
const VIEWS = {
  all: [0, 0, 800],
  computer: [314, 0, 372],
  tablet: [388, 259, 254],
  phone: [646, 237, 139],
};
// When it leaves each stop and for where: it lands on the bar line
const MOVE = 0.6;
const CAMERA = [
  [LEAD, 'computer'],
  [LEAD + BAR, 'tablet'],
  [LEAD + 2 * BAR, 'phone'],
  [LEAD + 4 * BAR + 0.75, 'all'],
];

const ff = (args, options = {}) => execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { maxBuffer: 1 << 28, ...options });

// Both sounds as onset strength on a 5 ms grid: the rise of the log loudness
const STEP = 0.005;
function onsetCurve(points, start, end) {
  const bins = new Float64Array(Math.ceil((end - start) / STEP));
  for (const [t, v] of points) {
    const i = Math.floor((t - start) / STEP);
    if (i >= 0 && i < bins.length && v > bins[i]) bins[i] = v;
  }
  const out = new Float64Array(bins.length);
  for (let i = 2; i < bins.length; i++) out[i] = Math.max(0, Math.log10(bins[i] + 1e-4) - Math.log10(bins[i - 2] + 1e-4));
  return out;
}

// The clock time at which the take sounded the WAV's first sample: the WAV placed on the take's live sound by the best
// match of their onset curves, over the whole take and over each third of it (the thirds show whether it kept its tempo)
function placeTake(take, wavBlocks) {
  const { rate, env, clock, status } = take.live;
  const pausedAt = status.find(([s, t]) => s === 'paused' && t > take.playAt)[1];
  // Audio time to clock time, from the getOutputTimestamp pairs of the take (a least-squares line)
  const pairs = clock.filter(([, at]) => at >= take.playAt - 1.5 && at <= take.endAt);
  const mx = pairs.reduce((s, c) => s + c[0], 0) / pairs.length;
  const my = pairs.reduce((s, c) => s + c[1], 0) / pairs.length;
  const slope = pairs.reduce((s, c) => s + (c[0] - mx) * (c[1] - my), 0) / pairs.reduce((s, c) => s + (c[0] - mx) ** 2, 0);
  const start = take.playAt - 0.5;
  const live = onsetCurve(env.map(([frame, v]) => [my + slope * (frame / rate - mx), v]), start, pausedAt);
  const wav = onsetCurve(wavBlocks, 0, pausedAt - take.playAt + 1);
  const match = (from, to, lo, hi) => {
    const scores = [];
    for (let lag = lo; lag <= hi; lag++) {
      let s = 0;
      for (let i = Math.max(from, lag); i < to && i - lag < wav.length; i++) s += live[i] * wav[i - lag];
      scores.push(s);
    }
    const k = scores.indexOf(Math.max(...scores));
    const [a, b, c] = [scores[k - 1] ?? scores[k], scores[k], scores[k + 1] ?? scores[k]];
    return lo + k + (a - 2 * b + c < 0 ? (0.5 * (a - c)) / (a - 2 * b + c) : 0);
  };
  // The score goes by steady beats, so it also matches itself a beat away (0.517 s). The first note sounds just after
  // the app says it plays (some 50 ms): only there, less than a beat wide, is it looked for.
  const running = status.findLast(([s, t]) => s === 'running' && t < pausedAt)[1];
  const lag = match(0, live.length, Math.round((running - start) / STEP), Math.round((running + 0.4 - start) / STEP));
  const third = (pausedAt - take.playAt) / 3;
  const thirds = [0, 1, 2].map((k) => (match(Math.round((0.5 + k * third) / STEP), Math.round((0.5 + (k + 1) * third) / STEP), Math.round(lag) - 40, Math.round(lag) + 40) - lag) * STEP * 1000);
  return { startAt: start + lag * STEP, pausedAt, thirds };
}

// What runs in the page: the board drawn at a given moment, through the camera
const PAGE = ({ PLACES, BOARD }) => {
  const canvas = document.querySelector('canvas');
  const g = canvas.getContext('2d', { alpha: false });
  const held = new Map();
  window.load = async (key, url) => {
    const image = new Image();
    image.src = url;
    await image.decode();
    held.get(key)?.close?.();
    held.set(key, await createImageBitmap(image));
  };
  window.paint = ({ width, height, view }) => {
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const zoom = width / view[2];
    g.setTransform(zoom, 0, 0, zoom, -view[0] * zoom, -view[1] * zoom);
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    g.fillStyle = '#0d1120';
    g.fillRect(0, 0, BOARD.width, BOARD.height);
    for (const [name, p] of Object.entries(PLACES)) {
      if (p.edge) {
        g.save();
        // (shadows are measured in the canvas's own pixels, whatever the transform)
        g.shadowColor = 'rgb(13 17 32 / 0.38)';
        g.shadowBlur = 22 * zoom;
        g.shadowOffsetY = 8 * zoom;
        g.fillStyle = '#0d1120';
        g.beginPath();
        g.roundRect(p.x - p.edge, p.y - p.edge, p.width + 2 * p.edge, p.height + 2 * p.edge, p.radius + p.edge);
        g.fill();
        g.restore();
      }
      g.save();
      g.beginPath();
      g.roundRect(p.x, p.y, p.width, p.height, p.radius);
      g.clip();
      g.drawImage(held.get(name), p.x, p.y, p.width, p.height);
      g.restore();
    }
  };
  window.shot = async () => {
    const blob = await new Promise((done) => canvas.toBlob(done, 'image/png'));
    const url = await new Promise((done) => { const r = new FileReader(); r.onload = () => done(r.result); r.readAsDataURL(blob); });
    return url.slice(url.indexOf(',') + 1);
  };
};

// Provenance (impeccable: every shipping raster carries its origin), in the PNGs with `impeccable embed-prompt` and in
// the videos as their comment. (No double quotes, percent signs or carets: on Windows they go through cmd.)
const SOURCE = 'Not generated: the real app (Melodraft, the light version in dist-leve, built on the MuseScore Studio 4.7.6 engine), captured in headless Chrome by landing/scripts/proof/capture.mjs in three browser windows, the size of a computer (1600 x 1040), a tablet (820 x 1180, touch) and a phone (390 x 844, touch), not on devices, with the score Ode to Joy (Beethoven, public domain; landing/scripts/proof/ode-to-joy.musicxml) open. Arranged by landing/scripts/proof/compose.mjs: the only things drawn are the plain edges of the tablet and the phone and their shadow';

export async function compose({ work, wav, out, screens, say }) {
  const pcm = ff(['-i', wav, '-ac', '1', '-ar', '48000', '-f', 'f32le', '-']);
  const samples = new Float32Array(pcm.buffer.slice(pcm.byteOffset, pcm.byteOffset + pcm.length));
  const blocks = [];
  for (let i = 0; i + 128 <= 12 * 48000; i += 128) {
    let sum = 0;
    for (let j = i; j < i + 128; j++) sum += samples[j] * samples[j];
    blocks.push([i / 48000, Math.sqrt(sum / 128)]);
  }

  const takes = screens.map((name) => {
    const take = JSON.parse(readFileSync(join(work, name, 'take.json'), 'utf8'));
    const placed = placeTake(take, blocks);
    say(`${name}: first note ${((placed.startAt - take.playAt) * 1000).toFixed(0)} ms after Space, paused at ${(placed.pausedAt - placed.startAt).toFixed(3)} s of the score; thirds of the take off by ${placed.thirds.map((d) => `${d.toFixed(0)} ms`).join(', ')}`);
    if (placed.thirds.some((d) => Math.abs(d) > 40)) throw new Error(`${name}: the take did not keep its tempo; record it again`);
    return { ...take, ...placed };
  });

  // The takes against each other: where each one's playback cursor is (a share of the page's width) at the same moments
  // of the score. The page is the same, so the shares must be too.
  const cursorAt = (take, s) => take.live.cursor.findLast(([t]) => t <= take.startAt + s)?.[1];
  const spread = [];
  for (let s = 0.2; s < 8; s += 0.2) {
    const at = takes.map((take) => cursorAt(take, s));
    spread.push(Math.max(...at) - Math.min(...at));
  }
  say(`the three cursors at the same moment: at most ${(Math.max(...spread) * 100).toFixed(2)} % of the page's width apart, ${((spread.reduce((a, b) => a + b, 0) / spread.length) * 100).toFixed(2)} % on average`);
  if (!(Math.max(...spread) < 0.005)) throw new Error('the three cursors are not together: a take is off the sound, or it froze for a moment; record it again');

  const stop = Math.min(...takes.map((take) => take.pausedAt - take.startAt));
  const duration = DURATION;
  const frameAt = (take, time) => {
    const s = time - LEAD;
    const at = s <= stop ? take.startAt + s : take.pausedAt + (s - stop);
    return (take.frames.findLast((f) => f.t <= at) ?? take.frames[0]).file;
  };
  const ease = (x) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);
  const cameraAt = (time) => {
    let view = VIEWS.all;
    for (const [land, name] of CAMERA) {
      const x = Math.min(1, Math.max(0, (time - (land - MOVE)) / MOVE));
      if (x > 0) view = view.map((v, i) => v + (VIEWS[name][i] - v) * ease(x));
    }
    return view;
  };

  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await (await browser.newContext()).newPage();
  await page.setContent('<!doctype html><canvas></canvas>');
  await page.evaluate(PAGE, { PLACES, BOARD });
  const load = async (name, file) =>
    page.evaluate(([key, url]) => window.load(key, url), [name, `data:image/${file.endsWith('png') ? 'png' : 'jpeg'};base64,${readFileSync(file, 'base64')}`]);

  // The still: the takes' own screenshots before playing, at three times the record
  for (const name of screens) await load(name, join(work, name, 'still.png'));
  const shot = async (view, width) => {
    await page.evaluate((o) => window.paint(o), { view, width, height: Math.round((width * BOARD.height) / BOARD.width / 2) * 2 });
    return Buffer.from(await page.evaluate(() => window.shot()), 'base64');
  };
  writeFileSync(join(out, 'app-score.png'), await shot(VIEWS.all, 2400));

  const CLIPS = [
    { file: 'app-playback', width: 1600, view: () => VIEWS.all, crf: 23 },
    { file: 'app-playback-phone', width: 960, view: cameraAt, crf: 32 },
  ];
  const clips = [];
  for (const clip of CLIPS) {
    const height = Math.round((clip.width * BOARD.height) / BOARD.width / 2) * 2;
    const silent = join(work, `${clip.file}-silent.mp4`);
    const encoder = spawn('ffmpeg', [
      '-hide_banner', '-loglevel', 'error', '-y', '-f', 'image2pipe', '-c:v', 'png', '-framerate', String(FPS), '-i', '-',
      '-vf', 'scale=out_range=tv:out_color_matrix=bt709:flags=accurate_rnd+full_chroma_int,format=yuv420p',
      '-c:v', 'libx264', '-preset', 'veryslow', '-crf', String(clip.crf), '-tune', 'animation', '-g', '300', '-x264-params', 'chroma-qp-offset=-8',
      '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-color_range', 'tv', '-an', silent,
    ], { stdio: ['pipe', 'inherit', 'inherit'] });
    const loaded = {};
    const frames = Math.round(duration * FPS);
    for (let i = 0; i < frames; i++) {
      const time = i / FPS;
      for (const take of takes) {
        const file = frameAt(take, time);
        if (loaded[take.name] === file) continue;
        loaded[take.name] = file;
        await load(take.name, file);
      }
      if (!encoder.stdin.write(await shot(clip.view(time), clip.width))) await once(encoder.stdin, 'drain');
    }
    encoder.stdin.end();
    const [code] = await once(encoder, 'close');
    if (code) throw new Error(`ffmpeg: ${code}`);
    clips.push({ ...clip, height, silent });
    say(`${clip.file}: ${frames} frames, ${clip.width} x ${height}`);
  }
  await browser.close();

  // The sound: the WAV from the first note, cut where the takes paused (with the app's short release), raised to a peak
  // of -1 dBFS, then AAC next to the pictures.
  let peak = 0;
  for (let i = 0; i < (stop + RELEASE) * 48000; i++) peak = Math.max(peak, Math.abs(samples[i]));
  const gain = Math.max(0, Math.min(24, -1 - 20 * Math.log10(peak)));
  const filter = [
    `[1:a]atrim=0:${(stop + RELEASE).toFixed(4)}`,
    'asetpts=PTS-STARTPTS',
    `volume=${gain.toFixed(2)}dB`,
    `afade=t=out:st=${stop.toFixed(4)}:d=${RELEASE}`,
    `adelay=${Math.round(LEAD * 1000)}:all=1`,
    `apad=whole_dur=${duration}`,
    `atrim=0:${duration}[a]`,
  ].join(',');
  for (const clip of clips) {
    const comment = `${SOURCE}. Picture: each window's own Chrome screencast while the app played the score (a page screenshot once it had paused), the three put on one clock by the sound the app played in each take (tapped from its audio output)${clip.file.endsWith('phone') ? '; for a phone width, a camera over that arrangement' : ''}; encoded by ffmpeg. Sound: the same score exported by the app itself (File > Export > WAV), from ${LEAD} s in, cut with a ${RELEASE * 1000} ms fade where the takes paused; level raised ${gain.toFixed(1)} dB to peak at -1 dBFS; AAC.`;
    ff(['-i', clip.silent, '-i', wav, '-filter_complex', filter, '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '96k', '-movflags', '+faststart', '-metadata', `comment=${comment}`, join(out, `${clip.file}.mp4`)]);
  }
  ff(['-i', join(out, 'app-playback.mp4'), '-frames:v', '1', join(out, 'app-playback-poster.png')]);

  const cli = resolve(here, '../../../.claude/skills/impeccable/scripts', process.platform === 'win32' ? 'impeccable.cmd' : 'impeccable');
  for (const [file, text] of [
    ['app-score.png', `${SOURCE}. The windows before playback, each a page screenshot.`],
    ['app-playback-poster.png', `${SOURCE}. First frame of app-playback.mp4, before playback starts.`],
  ]) {
    if (process.platform === 'win32') execSync(`"${cli}" embed-prompt "${join(out, file)}" --prompt "${text}"`, { stdio: 'inherit' });
    else if (existsSync(cli)) execFileSync(cli, ['embed-prompt', join(out, file), '--prompt', text], { stdio: 'inherit' });
  }
  writeFileSync(join(work, 'compose.json'), JSON.stringify({ stop, duration, gain, takes: takes.map(({ name, startAt, playAt, pausedAt, thirds }) => ({ name, startAt, playAt, pausedAt, thirds })) }, null, 2));
  say(`clips: ${duration.toFixed(2)} s, the score from ${LEAD} s to ${(LEAD + stop).toFixed(2)} s`);
}
