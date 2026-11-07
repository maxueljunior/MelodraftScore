// Compares the MP4 videos of the WebAssembly version (export-video.mjs) with those of the real app
// (real-export-video.ps1), item 2c3, with the ffprobe and ffmpeg of a desktop FFmpeg build (FFMPEG_BIN,
// by default the shared build the real app was given in .cache/ffmpeg-win):
//   - the streams: codec, profile, size, pixel format, frame rate, frame count and duration of the video;
//     codec, sample rate, channels, frame count and duration of the audio; the container's brands;
//   - the pictures: PSNR of every frame of the web video against the same frame of the real one (both are
//     lossy H.264 of the same pictures, so not equal byte for byte), the lowest per part (title, score,
//     "Made with MuseScore"), and a few frames of each saved as PNG for a look;
//   - the sound: both AAC tracks decoded, and the difference, sample by sample, in dB below full scale.
// Usage: node tools/engine-probe/keys/compare-video.mjs <webDir> <realDir> [name ...]   (names without .mp4)
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const [webArg, realArg, ...nameArgs] = process.argv.slice(2);
const webDir = resolve(webArg);
const realDir = resolve(realArg);
const bin = resolve(process.env.FFMPEG_BIN ?? '.cache/ffmpeg-win/ffmpeg-n8.1-latest-win64-gpl-shared-8.1/bin');
const ffprobe = join(bin, 'ffprobe.exe');
const ffmpeg = join(bin, 'ffmpeg.exe');
const names = nameArgs.length ? nameArgs : readdirSync(webDir).filter((f) => f.endsWith('.mp4')).map((f) => f.slice(0, -4));
const framesDir = join(webDir, 'compare-frames');
mkdirSync(framesDir, { recursive: true });

const probe = (file) => JSON.parse(execFileSync(ffprobe, ['-v', 'error', '-show_format', '-show_streams', '-of', 'json', file], { encoding: 'utf8' }));
const VIDEO_KEYS = ['codec_name', 'profile', 'width', 'height', 'pix_fmt', 'r_frame_rate', 'nb_frames', 'duration', 'has_b_frames', 'level'];
const AUDIO_KEYS = ['codec_name', 'profile', 'sample_rate', 'channels', 'nb_frames', 'duration'];

function streamDiffs(web, real) {
  const diffs = [];
  for (const type of ['video', 'audio']) {
    const w = web.streams.find((s) => s.codec_type === type);
    const r = real.streams.find((s) => s.codec_type === type);
    if (!w || !r) {
      if (w || r) diffs.push(`${type}: only in ${w ? 'web' : 'real'}`);
      continue;
    }
    for (const key of type === 'video' ? VIDEO_KEYS : AUDIO_KEYS) {
      if (String(w[key]) !== String(r[key])) diffs.push(`${type}.${key}: web ${w[key]}, real ${r[key]}`);
    }
  }
  for (const key of ['major_brand', 'compatible_brands']) {
    if (web.format.tags?.[key] !== real.format.tags?.[key]) diffs.push(`${key}: web ${web.format.tags?.[key]}, real ${real.format.tags?.[key]}`);
  }
  return diffs;
}

// PSNR per frame, from ffmpeg's psnr filter (web against real)
function psnrPerFrame(webFile, realFile) {
  // run in framesDir, so the filter's file name needs no drive letter (its ':' would need escaping)
  spawnSync(ffmpeg, ['-v', 'error', '-i', webFile, '-i', realFile, '-lavfi', '[0:v][1:v]psnr=stats_file=psnr.log', '-f', 'null', '-'], { encoding: 'utf8', cwd: framesDir });
  const text = readFileSync(join(framesDir, 'psnr.log'), 'utf8');
  return text.trim().split('\n').map((line) => {
    const m = /psnr_avg:(\S+)/.exec(line);
    return m ? (m[1] === 'inf' ? Infinity : Number(m[1])) : NaN;
  });
}

function saveFrames(file, tag, frames) {
  for (const n of frames) {
    spawnSync(ffmpeg, ['-v', 'error', '-y', '-i', file, '-vf', `select=eq(n\\,${n})`, '-vframes', '1', join(framesDir, `${tag}-${n}.png`)]);
  }
}

function decodeAudio(file) {
  const r = spawnSync(ffmpeg, ['-v', 'error', '-i', file, '-map', '0:a:0', '-f', 'f32le', '-ac', '2', '-ar', '44100', '-'], { maxBuffer: 1 << 30 });
  const b = r.stdout;
  return new Float32Array(b.buffer, b.byteOffset, Math.floor(b.length / 4));
}

const db = (x) => (x > 0 ? 20 * Math.log10(x) : -Infinity);
const report = [];
for (const name of names) {
  const webFile = join(webDir, `${name}.mp4`);
  const realFile = join(realDir, `${name}.mp4`);
  if (!existsSync(realFile)) {
    console.log(`${name}: no real video`);
    continue;
  }
  const web = probe(webFile);
  const real = probe(realFile);
  const diffs = streamDiffs(web, real);
  const fps = 24;
  const rv = real.streams.find((s) => s.codec_type === 'video');
  const total = Number(rv.nb_frames);
  const lead = 3 * fps;
  const trail = 3 * fps;
  const psnr = psnrPerFrame(webFile, realFile);
  const part = (from, to) => {
    const values = psnr.slice(from, to).filter((v) => !Number.isNaN(v));
    if (!values.length) return null;
    const finite = values.filter(Number.isFinite);
    return { min: Math.min(...values), avg: finite.length ? finite.reduce((a, b) => a + b, 0) / finite.length : Infinity, frames: values.length };
  };
  const parts = { title: part(0, lead), score: part(lead, total - trail), madeWith: part(total - trail, total) };
  const pick = [Math.floor(lead / 2), lead, lead + Math.floor((total - lead - trail) / 2), total - trail - 1, total - Math.floor(trail / 2)];
  saveFrames(webFile, `${name}-web`, pick);
  saveFrames(realFile, `${name}-real`, pick);

  const wa = decodeAudio(webFile);
  const ra = decodeAudio(realFile);
  let maxDiff = 0;
  let sumSq = 0;
  let peak = 0;
  const n = Math.min(wa.length, ra.length);
  for (let i = 0; i < n; i++) {
    const d = wa[i] - ra[i];
    maxDiff = Math.max(maxDiff, Math.abs(d));
    sumSq += d * d;
    peak = Math.max(peak, Math.abs(ra[i]));
  }
  const audio = { webSamples: wa.length / 2, realSamples: ra.length / 2, maxDiffDb: db(maxDiff), rmsDiffDb: db(Math.sqrt(sumSq / Math.max(1, n))), realPeakDb: db(peak) };
  const fmt = (p) => (p ? `min ${p.min.toFixed(1)} dB, mean ${Number.isFinite(p.avg) ? p.avg.toFixed(1) : 'inf'} dB over ${p.frames} frames` : 'none');
  console.log(`${name}: ${diffs.length ? `streams differ: ${diffs.join('; ')}` : 'streams alike'}`);
  console.log(`  bytes web ${web.format.size}, real ${real.format.size}; frames compared ${psnr.length} of ${total}`);
  console.log(`  PSNR title ${fmt(parts.title)}; score ${fmt(parts.score)}; made with ${fmt(parts.madeWith)}`);
  console.log(`  audio: ${audio.webSamples} and ${audio.realSamples} samples, difference max ${audio.maxDiffDb.toFixed(1)} dB, rms ${audio.rmsDiffDb.toFixed(1)} dB (real peak ${audio.realPeakDb.toFixed(1)} dB)`);
  report.push({ name, diffs, bytes: { web: Number(web.format.size), real: Number(real.format.size) }, framesCompared: psnr.length, totalFrames: total, psnr: parts, audio, framesSaved: pick });
}
writeFileSync(join(webDir, 'compare-video.json'), JSON.stringify(report, null, 2));
