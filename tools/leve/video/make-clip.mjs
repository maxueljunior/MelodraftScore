// Makes tools/leve/video/video_made_with.mp4: the clip that File > Export > MP4 video puts at the end of every video
// (L47 of docs/LANDING.md). The desktop's shows "Made with musescore studio" with its logo; this one shows "Made with
// Melodraft" with the app's icon (leve/public/icon.svg), in the interface's font, in the same format: 3840×2160, 30 fps,
// 120 frames (4 s), H.264 Main, yuv420p, no sound, as VideoWriter expects. tools/leve/setup.sh copies it to
// .cache/leve/video/, where the build takes it; run setup.sh (or copy it) after making it again. The prototype has
// its own (tools/engine-probe/make-brand-assets.mjs).
// Usage: node tools/leve/video/make-clip.mjs     (needs ffmpeg with libx264 on the PATH, or FFMPEG=<path>)
import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const CLIP = join(import.meta.dirname, 'video_made_with.mp4');
const FFMPEG = process.env.FFMPEG ?? 'ffmpeg';
const INK = '#0d1120';
const dataUrl = (type, path) => `data:${type};base64,${readFileSync(join(root, path)).toString('base64')}`;

const work = mkdtempSync(join(tmpdir(), 'made-with-'));
const card = join(work, 'card.png');
try {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 3840, height: 2160 } });
    await page.setContent(`<!doctype html><style>
        @font-face { font-family: Archivo; font-weight: 100 900; font-stretch: 62% 125%; src: url(${dataUrl('font/woff2', 'leve/src/fonts/archivo-latin-wdth-normal.woff2')}); }
        html, body { margin: 0; width: 3840px; height: 2160px; background: ${INK}; }
        body { display: flex; flex-direction: column; align-items: center; justify-content: center; font-family: Archivo; color: #fff; }
        img { width: 480px; height: 480px; margin-bottom: 96px; }
        .with { font-size: 120px; line-height: 1.2; color: #d2dbf4; }
        .name { font-size: 300px; line-height: 1.1; font-weight: 800; letter-spacing: -0.01em; }
      </style>
      <img src="${dataUrl('image/svg+xml', 'leve/public/icon.svg')}" alt="">
      <div class="with">Made with</div>
      <div class="name">Melodraft</div>`);
    await page.evaluate(() => document.fonts.ready);
    if (!(await page.evaluate(() => [...document.fonts].every((font) => font.status === 'loaded')))) throw new Error('Archivo did not load');
    await page.screenshot({ path: card });
  } finally {
    await browser.close();
  }
  // 4 s at 30 fps: the card fades in from the background colour in the first half second, then stays.
  execFileSync(FFMPEG, [
    '-v', 'error', '-y', '-loop', '1', '-framerate', '30', '-i', card,
    '-vf', `fade=in:st=0:d=0.5:color=${INK.replace('#', '0x')},format=yuv420p`,
    '-frames:v', '120', '-r', '30',
    '-c:v', 'libx264', '-profile:v', 'main', '-preset', 'slow', '-crf', '18', '-movflags', '+faststart',
    '-map_metadata', '-1', '-fflags', '+bitexact', '-flags:v', '+bitexact',
    CLIP,
  ], { stdio: 'inherit' });
} finally {
  rmSync(work, { recursive: true, force: true });
}
console.log(`wrote ${CLIP}`);
