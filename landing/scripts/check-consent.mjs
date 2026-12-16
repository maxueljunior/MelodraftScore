// Checks the cookie banner and Google Analytics (docs/LANDING.md, task L7) in a real browser (Playwright, Chrome):
//   - with an Analytics ID: no request to google-analytics.com or googletagmanager.com before Accept, nor after
//     Decline (also on the next pages and after a reload); a request after Accept; Accept and Decline the same size;
//     the choice kept in localStorage; "Cookie settings" in the footer reopens the banner, and Decline after Accept
//     stops the requests and deletes the _ga cookies;
//   - without PUBLIC_GA_ID: no banner, no settings button, no request, and nothing of Analytics in the HTML.
// It builds the site twice into .consent-test/ (the test ID G-TEST000000 exists only here) and serves each build
// itself. Run from landing/: `npm run check:consent`. Screenshots of the banner go to .consent-test/shots/.
import { chromium } from '@playwright/test';
import { spawnSync } from 'node:child_process';
import { createReadStream, existsSync, mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, resolve } from 'node:path';

const TEST_ID = 'G-TEST000000';
// Kept from before the name Melodraft (task L46): the names of stored data do not change.
const STORAGE_KEY = 'notavia-consent';
const root = resolve(import.meta.dirname, '..');
const out = join(root, '.consent-test');
const shots = join(out, 'shots');
mkdirSync(shots, { recursive: true });

function build(dir, gaId) {
  const env = { ...process.env };
  delete env.PUBLIC_GA_ID;
  if (gaId) env.PUBLIC_GA_ID = gaId;
  const r = spawnSync(process.execPath, [join(root, 'node_modules/astro/bin/astro.mjs'), 'build', '--outDir', dir], {
    cwd: root,
    env,
    encoding: 'utf8',
  });
  if (r.status !== 0) {
    console.error(r.stdout, r.stderr);
    throw new Error(`build failed (${gaId || 'no ID'})`);
  }
}

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.woff2': 'font/woff2',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.xml': 'application/xml',
  '.txt': 'text/plain',
};

function serve(dir) {
  const server = createServer((req, res) => {
    let path = join(dir, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (existsSync(path) && statSync(path).isDirectory()) path = join(path, 'index.html');
    if (!path.startsWith(dir) || !existsSync(path)) {
      res.writeHead(404).end('not found');
      return;
    }
    res.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream' });
    createReadStream(path).pipe(res);
  });
  return new Promise((ok) => server.listen(0, '127.0.0.1', () => ok(server)));
}

const failures = [];
const passes = [];
function check(ok, what) {
  (ok ? passes : failures).push(what);
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
}

const isGoogle = (url) => {
  const host = new URL(url).hostname;
  return /(^|\.)google-analytics\.com$/.test(host) || /(^|\.)googletagmanager\.com$/.test(host);
};

/** A browser context that records every request to Google Analytics or Google Tag Manager. */
async function newContext(browser, options = {}) {
  const context = await browser.newContext(options);
  const google = [];
  context.on('request', (r) => isGoogle(r.url()) && google.push(r.url()));
  return { context, google };
}

const idle = async (page) => {
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.waitForTimeout(1500);
};

function walkHtml(dir) {
  const files = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) files.push(...walkHtml(p));
    else if (name.endsWith('.html') || name.endsWith('.js')) files.push(p);
  }
  return files;
}

console.log('Building with the test ID and without an ID...');
const gaDir = join(out, 'ga');
const noneDir = join(out, 'none');
build(gaDir, TEST_ID);
build(noneDir, '');

// The SEO check on both builds: among the rest, the privacy page's description names Google Analytics only with the ID.
for (const [dir, what] of [[gaDir, 'with the test ID'], [noneDir, 'no ID']]) {
  const r = spawnSync(process.execPath, [join(root, 'scripts/check-seo.mjs'), '--dist', dir], { cwd: root, encoding: 'utf8' });
  if (r.status !== 0) console.error(r.stdout, r.stderr);
  check(r.status === 0, `${what}: check-seo passes (the privacy description fits the build)`);
}

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const gaServer = await serve(gaDir);
const noneServer = await serve(noneDir);
const GA = `http://127.0.0.1:${gaServer.address().port}`;
const NONE = `http://127.0.0.1:${noneServer.address().port}`;

try {
  // ---------- With the Analytics ID: before any answer ----------
  {
    const { context, google } = await newContext(browser, { viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`${GA}/`);
    await idle(page);
    const banner = page.locator('[data-consent]');
    check(await banner.isVisible(), 'with ID: the banner shows on a first visit');
    const accept = banner.locator('[data-consent-choice="granted"]');
    const decline = banner.locator('[data-consent-choice="denied"]');
    const a = await accept.boundingBox();
    const d = await decline.boundingBox();
    check(
      a && d && Math.abs(a.width - d.width) < 0.5 && Math.abs(a.height - d.height) < 0.5,
      `with ID: Accept and Decline the same size at 1440 px (${a?.width}×${a?.height} and ${d?.width}×${d?.height})`,
    );
    const styleOf = (l) =>
      l.evaluate((el) => {
        const s = getComputedStyle(el);
        return [s.backgroundColor, s.color, s.fontSize, s.fontWeight, s.borderTopWidth, s.borderTopColor].join('|');
      });
    check((await styleOf(accept)) === (await styleOf(decline)), 'with ID: Accept and Decline look the same (colors, type, border)');
    await page.screenshot({ path: join(shots, 'banner-1440.png') });
    await page.goto(`${GA}/privacy/`);
    await idle(page);
    await page.goto(`${GA}/de/open-source/`);
    await idle(page);
    check(google.length === 0, `with ID: no request to Google before Accept (3 pages; seen: ${google.length})`);
    check(!(await context.cookies()).some((c) => c.name.startsWith('_ga')), 'with ID: no _ga cookie before Accept');
    check(errors.length === 0, `with ID: no page errors (${errors.join('; ') || 'none'})`);
    await context.close();
  }

  // ---------- Decline ----------
  {
    const { context, google } = await newContext(browser, {
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      deviceScaleFactor: 2,
    });
    const page = await context.newPage();
    await page.goto(`${GA}/`);
    await idle(page);
    const banner = page.locator('[data-consent]');
    const a = await banner.locator('[data-consent-choice="granted"]').boundingBox();
    const d = await banner.locator('[data-consent-choice="denied"]').boundingBox();
    check(
      a && d && Math.abs(a.width - d.width) < 0.5 && Math.abs(a.height - d.height) < 0.5,
      `with ID: Accept and Decline the same size at 390 px (${a?.width}×${a?.height} and ${d?.width}×${d?.height})`,
    );
    await page.screenshot({ path: join(shots, 'banner-390.png') });
    // The banner is not a modal: the sticker (the page's one action) can still be pressed while it is open.
    const stickerFree = await page.evaluate(() => {
      const s = document.querySelector('[data-sticker]');
      const r = s.getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return Boolean(hit && s.contains(hit));
    });
    check(stickerFree, 'with ID: at 390 × 844 the open banner leaves the sticker pressable (its centre is not covered)');
    // Nor does it cover what a phone visitor has to read on the first screen (L17): the line and the origin note, the
    // sticker with its small line, and "Plays on desktop, tablet and phone. / Phones: tested on an iPhone."
    const uncovered = () =>
      page.evaluate(() => {
        const b = document.querySelector('[data-consent]').getBoundingClientRect();
        return ['.cover__words', '[data-sticker]', '.sticker__note', '.compat__plays']
          .filter((s) => {
            const r = document.querySelector(s).getBoundingClientRect();
            return r.bottom > b.top && r.top < b.bottom && r.right > b.left && r.left < b.right;
          })
          .join(', ');
      });
    const coveredEn = await uncovered();
    check(!coveredEn, `with ID: at 390 × 844 (en) the banner covers nothing of the first screen's text (${coveredEn || 'none'})`);
    await page.goto(`${GA}/de/`);
    await idle(page);
    const coveredDe = await uncovered();
    check(!coveredDe, `with ID: at 390 × 844 (de) the banner covers nothing of the first screen's text (${coveredDe || 'none'})`);
    await page.screenshot({ path: join(shots, 'banner-390-de.png') });
    // The jacket's Menu opens where the card lies: the card steps aside while the slip is open.
    await page.locator('.cover__menu summary').click();
    await page.waitForTimeout(400);
    check(await banner.isHidden(), 'with ID: at 390 px the banner steps aside while the jacket Menu is open');
    await page.screenshot({ path: join(shots, 'banner-390-de-menu.png') });
    await page.locator('.cover__menu summary').click();
    await page.waitForTimeout(400);
    check(await banner.isVisible(), 'with ID: at 390 px the banner comes back when the Menu closes');
    await banner.locator('[data-consent-choice="denied"]').click();
    await idle(page);
    check(await banner.isHidden(), 'Decline: the banner closes');
    check((await page.evaluate((k) => localStorage.getItem(k), STORAGE_KEY)) === 'denied', 'Decline: "denied" in localStorage');
    await page.reload();
    await idle(page);
    check(await banner.isHidden(), 'Decline: no banner after a reload');
    await page.goto(`${GA}/pt-br/privacy/`);
    await idle(page);
    const status = (await page.locator('[data-consent-status]').textContent())?.trim();
    check(status === 'recusou', `Decline: the privacy page shows the choice ("${status}")`);
    await page.screenshot({ path: join(shots, 'privacy-390.png'), fullPage: true });
    await page.goto(`${GA}/ja/`);
    await idle(page);
    check(google.length === 0, `Decline: no request to Google after Decline (3 more pages; seen: ${google.length})`);
    check(!(await context.cookies()).some((c) => c.name.startsWith('_ga')), 'Decline: no _ga cookie');
    await context.close();
  }

  // ---------- Accept, then change the choice ----------
  {
    const { context, google } = await newContext(browser, { viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    await page.goto(`${GA}/`);
    await idle(page);
    const banner = page.locator('[data-consent]');
    check(google.length === 0, 'Accept: nothing from Google before the click');
    await banner.locator('[data-consent-choice="granted"]').click();
    await idle(page);
    check(await banner.isHidden(), 'Accept: the banner closes');
    check((await page.evaluate((k) => localStorage.getItem(k), STORAGE_KEY)) === 'granted', 'Accept: "granted" in localStorage');
    const tag = google.find((u) => u.includes('googletagmanager.com/gtag/js') && u.includes(`id=${TEST_ID}`));
    check(Boolean(tag), `Accept: gtag.js requested from googletagmanager.com (${google.length} request(s) to Google)`);
    const consent = await page.evaluate(() =>
      (window.dataLayer ?? []).filter((e) => e[0] === 'consent').map((e) => [e[1], e[2]]),
    );
    const def = consent.find((c) => c[0] === 'default')?.[1] ?? {};
    const upd = consent.find((c) => c[0] === 'update')?.[1] ?? {};
    check(
      ['ad_storage', 'ad_user_data', 'ad_personalization', 'analytics_storage'].every((k) => def[k] === 'denied') &&
        upd.analytics_storage === 'granted' &&
        Object.keys(upd).length === 1,
      `Accept: Consent Mode v2 default all denied, update grants only analytics_storage (${JSON.stringify(consent)})`,
    );
    const collect = google.find((u) => u.includes('/g/collect'));
    if (collect) {
      const gcs = new URL(collect).searchParams.get('gcs');
      check(gcs === 'G101', `Accept: the hit says analytics granted, ads denied (gcs=${gcs})`);
    } else {
      console.log('note no /g/collect hit seen (offline, or gtag.js did not run): the gcs check was skipped');
    }
    const gaCookies = (await context.cookies()).filter((c) => c.name.startsWith('_ga')).map((c) => c.name);
    if (collect) check(gaCookies.length > 0, `Accept: Analytics set its cookies (${gaCookies.join(', ')})`);
    const before = google.length;
    await page.goto(`${GA}/privacy/`);
    await idle(page);
    await page.screenshot({ path: join(shots, 'privacy-1440.png'), fullPage: true });
    await page.goto(`${GA}/fr/`);
    await idle(page);
    check(await banner.isHidden(), 'Accept: no banner on the next page');
    check(google.length > before, 'Accept: the next page requests Analytics again, without asking');

    // Change the choice from the footer.
    const settings = page.locator('footer [data-consent-open]');
    check(await settings.isVisible(), 'Footer: the "Cookie settings" button is there');
    await settings.click();
    check(await banner.isVisible(), 'Footer: "Cookie settings" reopens the banner');
    const focused = await page.evaluate(() => document.activeElement?.getAttribute('data-consent-choice'));
    check(focused === 'granted', `Footer: focus moves into the banner (${focused})`);
    await page.keyboard.press('Escape');
    check(await banner.isHidden(), 'Footer: Escape closes a reopened banner');
    await settings.click();
    await banner.locator('[data-consent-choice="denied"]').click();
    await page.waitForTimeout(300);
    check((await page.evaluate((k) => localStorage.getItem(k), STORAGE_KEY)) === 'denied', 'Change: "denied" stored');
    check(!(await context.cookies()).some((c) => c.name.startsWith('_ga')), 'Change: the _ga cookies are deleted');
    const afterDecline = google.length;
    await page.goto(`${GA}/es/`);
    await idle(page);
    await page.goto(`${GA}/`);
    await idle(page);
    check(google.length === afterDecline, `Change: no request to Google after Decline (seen: ${google.length - afterDecline})`);
    await context.close();
  }

  // ---------- Without PUBLIC_GA_ID ----------
  {
    const { context, google } = await newContext(browser, { viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    for (const path of ['/', '/privacy/', '/zh-cn/open-source/']) {
      await page.goto(`${NONE}${path}`);
      await idle(page);
      check((await page.locator('[data-consent]').count()) === 0, `no ID: no banner on ${path}`);
      check((await page.locator('[data-consent-open]').count()) === 0, `no ID: no "Cookie settings" on ${path}`);
    }
    check(google.length === 0, 'no ID: no request to Google');
    await page.goto(`${NONE}/privacy/`);
    await idle(page);
    await page.screenshot({ path: join(shots, 'privacy-none-1440.png'), fullPage: true });
    const text = await page.locator('main').innerText();
    check(text.includes('This website sets no cookies and loads no analytics.'), 'no ID: the privacy page says there are no cookies');
    await context.close();
    const leaks = walkHtml(noneDir).filter((f) => /googletagmanager|google-analytics|data-consent|G-TEST/.test(readFileSync(f, 'utf8')));
    check(leaks.length === 0, `no ID: nothing of Analytics in the built HTML or JS (${leaks.length} file(s))`);
  }
} finally {
  await browser.close();
  gaServer.close();
  noneServer.close();
}

console.log(`\n${passes.length} passed, ${failures.length} failed.`);
if (failures.length) process.exit(1);
