// The link preview (og:image), one per language: the page's own first screen, captured at 1200 x 630 from the built
// site, with the menu left out (a preview has nothing to click) and, under the notice, the converter's line at the
// notice's own size in place of the download note, which nobody could read in a preview (task L65). Expects `npm run preview` (port 4321) in landing/.
// Run from the repository root:
//   node landing/scripts/og.mjs [base url]
// Writes landing/public/og/<locale>.jpg (through ffmpeg) and embeds where each image comes from (impeccable
// embed-prompt), so the provenance travels inside the file.
import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';

const base = process.argv[2] ?? 'http://localhost:4321';
// The address written in the image's origin text, which travels with the published file: the site's, not the local server's.
const SITE = 'https://melodraft.com';
const out = resolve('landing/public/og');
const tmp = resolve('landing/.og-tmp');
mkdirSync(out, { recursive: true });
mkdirSync(tmp, { recursive: true });

const LOCALES = [
  ['en', '/'],
  ['pt-br', '/pt-br/'],
  ['es', '/es/'],
  ['fr', '/fr/'],
  ['de', '/de/'],
  ['ja', '/ja/'],
  ['zh-cn', '/zh-cn/'],
];

const impeccable = resolve(
  process.platform === 'win32'
    ? '.claude/skills/impeccable/scripts/impeccable.cmd'
    : '.claude/skills/impeccable/scripts/impeccable',
);

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const context = await browser.newContext({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
for (const [locale, path] of LOCALES) {
  const page = await context.newPage();
  await page.goto(base + path, { waitUntil: 'networkidle' });
  await page.addStyleTag({
    content: `.sleeve__nav, .skip, .compat__convert svg { display: none !important; }
      .compat__note { max-width: none !important; }
      .compat__convert { width: auto !important; margin: 0 !important; font-size: 25px !important; line-height: 1.08 !important;
        font-weight: 800 !important; font-stretch: 80% !important; text-decoration: none !important; }`,
  });
  // The note is the converter's line and then its own words: only the line stays.
  await page.evaluate(() => {
    const line = document.querySelector('.compat__convert');
    line.parentElement.replaceChildren(line);
    return document.fonts.ready;
  });
  await page.waitForTimeout(800);
  const png = join(tmp, `${locale}.png`);
  const jpg = join(out, `${locale}.jpg`);
  await page.screenshot({ path: png });
  await page.close();
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', png, '-q:v', '3', jpg]);
  // The origin text holds no double quotes, so it can be quoted whole for cmd.exe on Windows.
  const origin =
    `Origin: a screenshot of the Melodraft landing page's own first screen (${SITE}${path}, locale ${locale}), ` +
    'captured at 1200x630 by landing/scripts/og.mjs from the built site, with the menu and the download note hidden and ' +
    'the converter line larger. The app shown in ' +
    'the sleeve is the real app, captured in three browser windows (landing/src/assets/proof/app-score.png). Nothing generated.';
  if (process.platform === 'win32') {
    execFileSync('cmd.exe', ['/d', '/s', '/c', `""${impeccable}" embed-prompt "${jpg}" --prompt "${origin}""`], {
      windowsVerbatimArguments: true,
      stdio: 'inherit',
    });
  } else {
    execFileSync(impeccable, ['embed-prompt', jpg, '--prompt', origin], { stdio: 'inherit' });
  }
  console.log(locale, jpg);
}
await browser.close();
rmSync(tmp, { recursive: true, force: true });
