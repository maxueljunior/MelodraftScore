// The two engravings of the home page's Convert file insert (task L63), drawn by the app's own engine at 240 dpi (twice
// the app's band, leve/src/convert-band.webp, so they stay sharp on a 2x screen):
//   convert-band.webp: the four bars of the app's band, for piano (tools/leve/convert-band.musicxml), in the same frame;
//   convert-melody.webp: their melody alone, on one staff (landing/scripts/proof/convert-melody.musicxml).
// Usage, from the repository root (needs the engine of tools/leve/render.mjs): node landing/scripts/proof/convert-band.mjs
import { execFileSync, execSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const out = join(root, 'landing/src/assets/proof');
const work = mkdtempSync(join(tmpdir(), 'l63-'));
// render.mjs draws at 120 dpi (scale 1/3 of the engine's unit); a copy beside it, at twice that, keeps its imports.
const renderer = join(root, 'tools/leve/render-2x.tmp.mjs');
const source = readFileSync(join(root, 'tools/leve/render.mjs'), 'utf8');
if (!source.includes('const scale = 1 / 3;')) throw new Error('render.mjs no longer draws at 1/3: check the scale here');
writeFileSync(renderer, source.replace('const scale = 1 / 3;', 'const scale = 2 / 3;'));

const ORIGIN =
  'Not generated: engraved by the real app engine (Melodraft, the light version, built on the MuseScore Studio 4.7.6 engine) ' +
  'with tools/leve/render.mjs at 240 dpi, from SCORE (Beethoven, the theme of the Ninth, public domain), and cropped by ' +
  'landing/scripts/proof/convert-band.mjs.';

const ff = (args) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const cli = join(root, '.claude/skills/impeccable/scripts', process.platform === 'win32' ? 'impeccable.cmd' : 'impeccable');

try {
  for (const { score, name, frame } of [
    // The app's frame (840 x 224 at 96:176 in its 120 dpi page), doubled.
    { score: 'tools/leve/convert-band.musicxml', name: 'convert-band.webp', frame: { x: 192, y: 352, w: 1680, h: 448 } },
    // The same width and top (the system is justified to the page and starts where the piano's does), down to under the
    // dynamic below the one staff.
    { score: 'landing/scripts/proof/convert-melody.musicxml', name: 'convert-melody.webp', frame: { x: 192, y: 352, w: 1680, h: 256 } },
  ]) {
    const dir = join(work, name.replace('.webp', ''));
    execFileSync(process.execPath, [renderer, join(root, score), dir, '--png', '--pages', '1'], { stdio: 'inherit' });
    const page = join(dir, 'page-1.png');
    const { x, y, w, h } = frame;
    const file = join(out, name);
    ff(['-i', page, '-vf', `crop=${w}:${h}:${x}:${y}`, '-c:v', 'libwebp', '-lossless', '1', file]);
    const origin = ORIGIN.replace('SCORE', score);
    if (process.platform === 'win32') execSync(`"${cli}" embed-prompt "${file}" --prompt "${origin}"`, { stdio: 'inherit' });
    else execFileSync(cli, ['embed-prompt', file, '--prompt', origin], { stdio: 'inherit' });
    console.log(`${name}: ${w} x ${h} from ${score}`);
  }
} finally {
  rmSync(renderer, { force: true });
  rmSync(work, { recursive: true, force: true });
}
