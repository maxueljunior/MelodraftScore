// Each visitor in their own language (docs/LANDING.md, task L62; the rules are in src/scripts/language-choice.ts).
// Expects `npm run preview` (port 4321) running in landing/. Run from the repository root:
//   node landing/scripts/check-language.mjs [base url]
// Browsers in several languages open /, robots and browsers without JavaScript stay in English, a language picked by
// hand is kept, the other addresses never move. Exits 1 if a check fails.
import { chromium } from '@playwright/test';

const base = process.argv[2] ?? 'http://localhost:4321';
const GOOGLEBOT =
  'Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)';
const problems = [];
let passed = 0;

const browser = await chromium.launch({ channel: 'chrome', headless: true });

/** A fresh browser (empty storage) in `locale`, with `languages` as navigator.languages when given. */
async function visitor({ locale = 'en-US', languages, userAgent, javaScriptEnabled = true } = {}) {
  const context = await browser.newContext({ locale, userAgent, javaScriptEnabled, viewport: { width: 1440, height: 900 } });
  if (languages) {
    await context.addInitScript((list) => {
      Object.defineProperty(navigator, 'languages', { get: () => list });
      Object.defineProperty(navigator, 'language', { get: () => list[0] });
    }, languages);
  }
  const page = await context.newPage();
  page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
  return { context, page };
}

const where = async (page) => ({
  path: new URL(page.url()).pathname + new URL(page.url()).search + new URL(page.url()).hash,
  lang: await page.evaluate(() => document.documentElement.lang),
});

function expect(name, got, path, lang) {
  if (got.path === path && got.lang === lang) passed++;
  else problems.push(`${name}: at ${got.path} (${got.lang}), expected ${path} (${lang})`);
}

// 1. The browser's language, on the way in at /.
for (const [locale, path, lang] of [
  ['pt-BR', '/pt-br/', 'pt-BR'],
  ['pt-PT', '/pt-br/', 'pt-BR'],
  ['ja', '/ja/', 'ja'],
  ['ja-JP', '/ja/', 'ja'],
  ['es-MX', '/es/', 'es'],
  ['fr-CA', '/fr/', 'fr'],
  ['de-DE', '/de/', 'de'],
  ['zh-CN', '/zh-cn/', 'zh-CN'],
  ['en-US', '/', 'en'],
  ['en-GB', '/', 'en'],
  ['it-IT', '/', 'en'],
  ['zh-TW', '/', 'en'],
]) {
  const { context, page } = await visitor({ locale });
  await page.goto(base + '/', { waitUntil: 'load' });
  expect(`${locale} opens /`, await where(page), path, lang);
  await context.close();
}

// 2. The order of navigator.languages: the first of the seven wins, English included.
for (const [languages, path, lang] of [
  [['it-IT', 'es-ES', 'en'], '/es/', 'es'],
  [['en-US', 'pt-BR'], '/', 'en'],
  [['zh-TW', 'zh-Hans-CN', 'en'], '/zh-cn/', 'zh-CN'],
]) {
  const { context, page } = await visitor({ locale: languages[0], languages });
  await page.goto(base + '/', { waitUntil: 'load' });
  expect(`[${languages}] opens /`, await where(page), path, lang);
  await context.close();
}

// 3. The query and the fragment go along (a campaign link from a social profile).
{
  const { context, page } = await visitor({ locale: 'pt-BR' });
  await page.goto(base + '/?utm_source=instagram#what-it-does', { waitUntil: 'load' });
  expect('pt-BR opens /?utm_source=…#…', await where(page), '/pt-br/?utm_source=instagram#what-it-does', 'pt-BR');
  // Back leaves the site: / is not in the history (location.replace), so there is no loop. The new tab's blank page
  // and /pt-br/: two entries.
  const length = await page.evaluate(() => history.length);
  if (length === 2) passed++;
  else problems.push(`pt-BR: history has ${length} entries after the move, expected 2`);
  await page.goBack({ waitUntil: 'load' }).catch(() => null);
  if (!page.url().startsWith(base)) passed++;
  else problems.push(`pt-BR: Back went to ${page.url()}, expected to leave the site`);
  await context.close();
}

// 4. Robots and browsers without JavaScript stay on the English page, with no redirect.
for (const [name, options] of [
  ['Googlebot (pt-BR)', { locale: 'pt-BR', userAgent: GOOGLEBOT }],
  ['Googlebot (no locale)', { userAgent: GOOGLEBOT }],
  ['Bingbot (ja)', { locale: 'ja', userAgent: 'Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)' }],
  ['no JavaScript (pt-BR)', { locale: 'pt-BR', javaScriptEnabled: false }],
]) {
  const { context, page } = await visitor(options);
  const redirects = [];
  page.on('framenavigated', (frame) => frame === page.mainFrame() && redirects.push(frame.url()));
  const response = await page.goto(base + '/', { waitUntil: 'load' });
  await page.waitForTimeout(300);
  expect(name, await where(page), '/', 'en');
  if (response?.status() === 200 && redirects.length === 1) passed++;
  else problems.push(`${name}: status ${response?.status()}, navigations ${redirects.join(' → ')}`);
  await context.close();
}

// 5. The other addresses never move: a Japanese browser on the Portuguese pages.
for (const path of ['/pt-br/', '/de/open-source/', '/open-source/', '/privacy/']) {
  const { context, page } = await visitor({ locale: 'ja' });
  await page.goto(base + path, { waitUntil: 'load' });
  const got = await where(page);
  if (got.path === path) passed++;
  else problems.push(`ja opens ${path}: moved to ${got.path}`);
  await context.close();
}

// 6. English picked by hand stays: a Brazilian browser, taken to /pt-br/, picks English in the footer, then in the
//    menu, and opens / again later, as a new visit (typed, no referrer); also after closing the tab.
for (const via of ['footer', 'menu']) {
  const { context, page } = await visitor({ locale: 'pt-BR' });
  await page.goto(base + '/', { waitUntil: 'load' });
  expect(`pt-BR ${via}: first visit`, await where(page), '/pt-br/', 'pt-BR');
  if (via === 'footer') await page.locator('.site-footer__langs a[data-language="en"]').click();
  else {
    await page.locator('.sleeve__full details summary').click();
    await page.locator('.sleeve__full details a[data-language="en"]').click();
  }
  await page.waitForURL(base + '/');
  await page.waitForLoadState('load');
  expect(`pt-BR ${via}: English picked`, await where(page), '/', 'en');
  await page.goto(base + '/', { waitUntil: 'load' });
  expect(`pt-BR ${via}: / again`, await where(page), '/', 'en');
  await page.close();
  const again = await context.newPage();
  await again.goto(base + '/?utm_source=tiktok', { waitUntil: 'load' });
  expect(`pt-BR ${via}: / in a new tab`, await where(again), '/?utm_source=tiktok', 'en');
  await context.close();
}

// 7. Another language picked by hand: an English browser picks Deutsch; / follows the choice from then on.
{
  const { context, page } = await visitor({ locale: 'en-US' });
  await page.goto(base + '/', { waitUntil: 'load' });
  expect('en-US: first visit', await where(page), '/', 'en');
  await page.locator('.site-footer__langs a[data-language="de"]').click();
  await page.waitForURL(base + '/de/');
  await page.goto(base + '/', { waitUntil: 'load' });
  expect('en-US after Deutsch: / again', await where(page), '/de/', 'de');
  await context.close();
}

// 8. Inside the site, a link to / stays on /: a Brazilian browser that came in on an English page (from a search,
//    say) and follows the header's home link.
{
  const { context, page } = await visitor({ locale: 'pt-BR' });
  await page.goto(base + '/open-source/', { waitUntil: 'load' });
  await page.locator('.page-header__home').click();
  await page.waitForURL(base + '/');
  await page.waitForLoadState('load');
  await page.waitForTimeout(300);
  expect('pt-BR: home link from /open-source/', await where(page), '/', 'en');
  await context.close();
}

await browser.close();
console.log(`${passed} checks passed`);
if (problems.length) {
  console.log(problems.join('\n'));
  process.exit(1);
}
console.log('every visitor in their own language');
