// The Notavia name and icons (item 3d), made from site/icon.svg:
//   site/apple-touch-icon.png   180×180, for iPhone and iPad home screens (they don't take an SVG icon)
//   overlay/src/importexport/videoexport/internal/resources/video_made_with.mp4
//                               the clip that File > Export > MP4 video puts at the end of every video. The
//                               desktop's shows "Made with musescore studio" with its logo; this one shows
//                               "Made with Notavia" with this icon, in the same format: 3840×2160, 30 fps,
//                               120 frames (4 s), H.264 Main, yuv420p, no sound, as VideoWriter expects.
// The text is set in FreeSans (GNU FreeFont, in MuseScore's fonts/ folder), fetched from the clone:
//   git -C .cache/ms archive -o ../brand/fonts.tar HEAD fonts/FreeSans.ttf && tar -xf .cache/brand/fonts.tar -C .cache/brand
// and encoded with the FFmpeg build in .cache/ffmpeg-win (item 2c3).
// Usage: node tools/engine-probe/make-brand-assets.mjs
import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const ROOT = join(HERE, '..', '..');
const ICON = readFileSync(join(HERE, 'site', 'icon.svg'), 'utf8');
const FONT = process.env.FONT ?? join(ROOT, '.cache', 'brand', 'fonts', 'FreeSans.ttf');
const FFMPEG = process.env.FFMPEG ?? join(ROOT, '.cache', 'ffmpeg-win', 'ffmpeg-n8.1-latest-win64-gpl-shared-8.1', 'bin', 'ffmpeg.exe');
const WORK = join(ROOT, '.cache', 'brand');
const CLIP = join(HERE, 'overlay', 'src', 'importexport', 'videoexport', 'internal', 'resources', 'video_made_with.mp4');
const BACKGROUND = '#0b1622';

for (const [what, path] of [['font', FONT], ['ffmpeg', FFMPEG]]) {
  if (!existsSync(path)) {
    console.error(`No ${what} at ${path}; see the comment at the top of this script.`);
    process.exit(1);
  }
}
mkdirSync(WORK, { recursive: true });

const iconDataUrl = `data:image/svg+xml;base64,${Buffer.from(ICON).toString('base64')}`;
const fontDataUrl = `data:font/ttf;base64,${readFileSync(FONT).toString('base64')}`;

const browser = await chromium.launch();
try {
  // The home screen icon: the SVG at 180×180. iOS rounds the corners itself, so the square goes to the edges.
  const iconPage = await browser.newPage({ viewport: { width: 180, height: 180 } });
  await iconPage.setContent(`<style>html,body{margin:0}</style>
    <svg width="180" height="180" viewBox="0 0 512 512"><rect width="512" height="512" fill="#0f4c5c"/>
    <image href="${iconDataUrl}" width="512" height="512"/></svg>`);
  await iconPage.screenshot({ path: join(HERE, 'site', 'apple-touch-icon.png') });

  // The card of the clip, at the clip's size
  const card = await browser.newPage({ viewport: { width: 3840, height: 2160 } });
  await card.setContent(`<style>
      @font-face { font-family: FreeSans; src: url(${fontDataUrl}); }
      html, body { margin: 0; width: 3840px; height: 2160px; background: ${BACKGROUND}; }
      body { display: flex; flex-direction: column; align-items: center; justify-content: center; font-family: FreeSans; color: #fff; }
      img { width: 480px; height: 480px; margin-bottom: 96px; }
      .with { font-size: 120px; opacity: 0.8; }
      .name { font-size: 300px; font-weight: bold; letter-spacing: 6px; margin-top: 8px; }
    </style>
    <img src="${iconDataUrl}" alt="">
    <div class="with">Made with</div>
    <div class="name">Notavia</div>`);
  await card.evaluate(() => document.fonts.ready);
  await card.screenshot({ path: join(WORK, 'made-with-card.png') });
} finally {
  await browser.close();
}

// 4 s at 30 fps: the card fades in from the background colour in the first half second, then stays.
mkdirSync(join(CLIP, '..'), { recursive: true });
execFileSync(FFMPEG, [
  '-v', 'error', '-y',
  '-loop', '1', '-framerate', '30', '-i', join(WORK, 'made-with-card.png'),
  '-vf', `fade=in:st=0:d=0.5:color=${BACKGROUND.replace('#', '0x')},format=yuv420p`,
  '-frames:v', '120', '-r', '30',
  '-c:v', 'libx264', '-profile:v', 'main', '-preset', 'slow', '-crf', '18', '-movflags', '+faststart',
  '-map_metadata', '-1', '-fflags', '+bitexact', '-flags:v', '+bitexact',
  CLIP,
], { stdio: 'inherit' });
console.log(`wrote ${join(HERE, 'site', 'apple-touch-icon.png')} and ${CLIP}`);
