// Checks the cookie banner and Google Analytics (docs/LANDING.md, task L7) in a real browser (Playwright, Chrome):
//   - with an Analytics ID: no request to google-analytics.com or googletagmanager.com before Accept, nor after
//     Decline (also on the next pages and after a reload); a request after Accept; Accept and Decline the same size;
//     the choice kept in localStorage; "Cookie settings" in the footer reopens the banner, and Decline after Accept
//     stops the requests and deletes the _ga cookies;
//   - on the real addresses (https://melodraft.com and https://app.melodraft.com, answered from the build, task L50):
//     the answer in a cookie of our own on .melodraft.com, for a year, which the app's address reads; an answer from
//     before the cookie gets one, and an answer given in the app wins; the click that opens the app counted only after
//     Accept; the cookies in the browser are the ones the cookie policy lists, with the durations it gives; Decline
//     deletes the two of Google;
//   - without PUBLIC_GA_ID: no banner, no settings button, no request, nothing of Analytics in the HTML, and nothing
//     kept in the browser, which the privacy page and the cookie policy say.
//   - the site's Content-Security-Policy (scripts/csp.mjs) on every answer, as the server sends it: nothing the pages do
//     here breaks it, and a script put in on purpose does not run.
// It builds the site twice into .consent-test/ (the test ID G-TEST000000 exists only here) and serves each build
// itself. Run from landing/: `npm run check:consent`. Screenshots of the banner go to .consent-test/shots/.
import { chromium } from '@playwright/test';
import { spawnSync } from 'node:child_process';
import { createReadStream, existsSync, mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, resolve } from 'node:path';

import { contentSecurityPolicy } from './csp.mjs';
import { CONSENT_COOKIE, CONSENT_SECONDS, CONSENT_STORAGE as STORAGE_KEY } from '../src/cookies.ts';

const TEST_ID = 'G-TEST000000';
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

function serve(dir, policy) {
  const server = createServer((req, res) => {
    let path = join(dir, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (existsSync(path) && statSync(path).isDirectory()) path = join(path, 'index.html');
    if (!path.startsWith(dir) || !existsSync(path)) {
      res.writeHead(404).end('not found');
      return;
    }
    res.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream', 'content-security-policy': policy });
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

const violations = [];

/** A browser context that records every request to Google Analytics or Google Tag Manager, and what the policy blocks. */
async function newContext(browser, options = {}) {
  const context = await browser.newContext(options);
  const google = [];
  context.on('request', (r) => isGoogle(r.url()) && google.push(r.url()));
  context.on('console', (m) => /Content Security Policy/i.test(m.text()) && violations.push(`${m.page()?.url()}: ${m.text()}`));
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
const gaPolicy = contentSecurityPolicy(gaDir);
const nonePolicy = contentSecurityPolicy(noneDir);
const gaServer = await serve(gaDir, gaPolicy);
const noneServer = await serve(noneDir, nonePolicy);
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

  // ---------- On the real addresses: the cookie shared with the app, and what the policy lists ----------
  {
    const SITE = 'https://melodraft.com';
    const APP = 'https://app.melodraft.com';
    const open = async () => {
      const { context, google } = await newContext(browser, { viewport: { width: 1440, height: 900 } });
      await context.route(`${SITE}/**`, (route) => {
        let file = join(gaDir, decodeURIComponent(new URL(route.request().url()).pathname));
        if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
        if (!existsSync(file)) return route.fulfill({ status: 404, body: 'not found' });
        return route.fulfill({
          headers: { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'content-security-policy': gaPolicy },
          body: readFileSync(file),
        });
      });
      await context.route(`${APP}/**`, (route) => route.fulfill({ contentType: 'text/html', body: '<title>app</title>' }));
      // Google's script stands in here for itself: it sets the two cookies as the real one does (measured with the real
      // ID on 2026-12-16: on the registrable domain, for two years), so the check does not depend on the network.
      await context.route('https://www.googletagmanager.com/**', (route) =>
        route.fulfill({
          contentType: 'text/javascript',
          body: `for (const n of ['_ga', '_ga_${TEST_ID.slice(2)}']) document.cookie = n + '=x; Domain=.melodraft.com; Path=/; Max-Age=63072000';`,
        }),
      );
      return { context, google, page: await context.newPage() };
    };
    const ours = async (context) => (await context.cookies(SITE)).filter((c) => c.name === CONSENT_COOKIE);
    const events = (page) => page.evaluate(() => (window.dataLayer ?? []).filter((e) => e[0] === 'event').map((e) => e[1]));
    // The link to the app, pressed without leaving the page (the click still reaches the page's own listeners).
    const pressApp = (page) =>
      page.evaluate(() => {
        addEventListener('click', (e) => e.preventDefault(), { once: true });
        document.querySelector('[data-sticker]').click();
      });

    {
      const { context, google, page } = await open();
      await page.goto(`${SITE}/cookie-policy/`);
      await idle(page);
      check((await context.cookies()).length === 0, 'Domain: no cookie at all before the answer');
      check((await page.evaluate(() => localStorage.length)) === 0, 'Domain: nothing in localStorage before the answer');
      const banner = page.locator('[data-consent]');
      check(
        (await banner.locator('a').getAttribute('href')) === '/cookie-policy/',
        'Domain: the banner links the cookie policy',
      );
      const status = page.locator('main [data-consent-status]');
      check((await status.textContent()) === 'not made yet', 'Policy: the choice reads "not made yet" before the answer');
      await page.screenshot({ path: join(shots, 'cookie-policy-1440.png'), fullPage: true });

      // By keyboard alone: the button on the page, then Accept.
      await page.locator('main [data-consent-open]').focus();
      await page.keyboard.press('Enter');
      check(
        (await page.evaluate(() => document.activeElement?.getAttribute('data-consent-choice'))) === 'granted',
        'Policy: "Change your choice" moves the focus into the banner',
      );
      await page.keyboard.press('Enter');
      await idle(page);
      check((await status.textContent()) === 'accepted', 'Policy: the choice reads "accepted" at once');
      const [cookie] = await ours(context);
      check(
        cookie?.value === 'granted' && cookie.domain === '.melodraft.com' && cookie.path === '/' && cookie.secure && cookie.sameSite === 'Lax',
        `Domain: the answer in ${CONSENT_COOKIE} (${cookie?.value}, ${cookie?.domain}, secure ${cookie?.secure}, ${cookie?.sameSite})`,
      );
      const left = (cookie?.expires ?? 0) - Date.now() / 1000;
      check(Math.abs(left - CONSENT_SECONDS) < 60, `Domain: it lasts a year (${(left / 86400).toFixed(1)} days)`);
      const listed = await page.locator('#ck-list ~ .entry__body .kept__name').allTextContents();
      const kept = (await context.cookies(SITE)).map((c) => c.name);
      check(
        listed.length === 3 && listed.toSorted().join() === kept.toSorted().join(),
        `Policy: it lists exactly the cookies in the browser (${listed.join(', ')})`,
      );
      // A language picked by hand in the footer is kept too (task L62): pick English (this same page) and compare.
      await Promise.all([page.waitForEvent('load'), page.locator('footer a[data-language="en"]').click()]);
      check(page.url() === `${SITE}/cookie-policy/`, `Policy: the footer's English link stays on the page (${page.url()})`);
      await idle(page);
      const storedListed = await page.locator('#ck-stored ~ .entry__body .kept__name').allTextContents();
      const storedKept = await page.evaluate(() => Object.keys(localStorage));
      check(
        storedListed.length === 2 && storedListed.toSorted().join() === storedKept.toSorted().join(),
        `Policy: it lists what is in localStorage (${storedKept.join(', ')})`,
      );

      await page.goto(`${SITE}/`);
      await idle(page);
      await pressApp(page);
      check((await events(page)).join() === 'open_app', 'Accept: the click that opens the app is counted, once');
      // The wall of the Vitrine: its click is counted too, and the name written there reaches neither Google nor the link.
      await context.route('https://vitrine.melodraft.com/**', (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Vitrine</title>' }));
      await page.locator('.vitrine input[type=text]').fill('Zulmira Exemplo');
      await page.locator('.vitrine__kinds label').nth(2).click();
      const [vitrine] = await Promise.all([context.waitForEvent('page'), page.locator('[data-publish]').click()]);
      const brought = new URLSearchParams(new URL(vitrine.url()).hash.slice(1));
      check(
        new URL(vitrine.url()).pathname === '/enter' && brought.get('name') === 'Zulmira Exemplo' && brought.get('kind') === 'band',
        `Vitrine: it opens with the name and the kind after the # (${vitrine.url()})`,
      );
      await vitrine.close();
      const layer = await page.evaluate(() => JSON.stringify(window.dataLayer.map((entry) => [...entry])));
      check((await events(page)).join() === 'open_app,vitrine_open', 'Accept: the click that opens the Vitrine is counted, once');
      check(
        !/Zulmira/.test(layer + google.join() + (await page.locator('[data-publish]').getAttribute('href'))),
        'Vitrine: the name is not in what Google is told, nor in the link',
      );
      const seen = google.length;
      await page.locator('footer [data-consent-open]').click();
      await banner.locator('[data-consent-choice="denied"]').click();
      await page.waitForTimeout(300);
      const after = await context.cookies(SITE);
      check(
        after.length === 1 && after[0].name === CONSENT_COOKIE && after[0].value === 'denied',
        `Change: only our cookie is left, "denied" (${after.map((c) => `${c.name}=${c.value}`).join('; ')})`,
      );
      await pressApp(page);
      check((await events(page)).join() === 'open_app,vitrine_open', 'Change: the click that opens the app is not counted after Decline');
      check(await page.evaluate((id) => window[`ga-disable-${id}`] === true, TEST_ID), 'Change: Google\'s own off switch is on');
      check(google.length === seen, 'Change: nothing more asked of Google');

      // The app's address: reads the answer, and an answer given there wins here.
      await page.goto(`${APP}/`);
      check((await page.evaluate(() => document.cookie)).includes(`${CONSENT_COOKIE}=denied`), 'App address: reads the answer given here');
      await page.evaluate((n) => (document.cookie = `${n}=granted; Domain=.melodraft.com; Path=/; Max-Age=1000; SameSite=Lax; Secure`), CONSENT_COOKIE);
      await page.goto(`${SITE}/cookie-policy/`);
      await idle(page);
      check((await status.textContent()) === 'accepted', 'App address: an answer given there wins over the copy here');
      const renewed = ((await ours(context))[0]?.expires ?? 0) - Date.now() / 1000;
      check(Math.abs(renewed - CONSENT_SECONDS) < 60, 'Domain: a visit starts the year again');
      await context.close();
    }

    // An answer from before the cookie existed still counts, and gets its cookie.
    {
      const { context, google, page } = await open();
      await page.addInitScript((k) => localStorage.setItem(k, 'denied'), STORAGE_KEY);
      await page.goto(`${SITE}/`);
      await idle(page);
      check(await page.locator('[data-consent]').isHidden(), 'Old answer: the banner does not ask again');
      check((await ours(context))[0]?.value === 'denied', 'Old answer: copied to the cookie');
      check(google.length === 0, 'Old answer: "denied" still asks nothing of Google');
      await context.close();
    }
  }

  // ---------- The Content-Security-Policy ----------
  {
    check([gaPolicy, nonePolicy].every((policy) => /connect-src 'self'/.test(policy)), "Policy header: the page can fetch the site's own files (the clip, llms.txt)");
    check(!/unsafe/.test(gaPolicy + nonePolicy), 'Policy header: no unsafe-inline and no unsafe-eval');
    check(/google/.test(gaPolicy) && !/https?:/.test(nonePolicy), 'Policy header: Google only with the ID, no other address without it');
    const { context, google } = await newContext(browser, { viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    const before = violations.length;
    await page.goto(`${GA}/`);
    const ran = await page.evaluate(() => {
      const script = document.createElement('script');
      script.textContent = 'window.__planted = true';
      document.head.append(script);
      return Boolean(window.__planted);
    });
    await page.waitForTimeout(300);
    check(!ran && violations.length > before, 'Policy header: a script put into the page on purpose does not run');
    violations.length = before;
    check(google.length === 0, 'Policy header: and asks nothing of Google');
    await context.close();
  }

  // ---------- Without PUBLIC_GA_ID ----------
  {
    const { context, google } = await newContext(browser, { viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    for (const path of ['/', '/privacy/', '/zh-cn/open-source/', '/cookie-policy/']) {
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
    await page.goto(`${NONE}/cookie-policy/`);
    await idle(page);
    await page.screenshot({ path: join(shots, 'cookie-policy-none-1440.png'), fullPage: true });
    // (but the part about the app, which has its own Analytics whatever this build has: leve/src/consent.ts)
    const aboutApp = await page.locator('section[aria-labelledby="ck-app"]').innerText();
    const policy = (await page.locator('main').innerText()).replace(aboutApp, '');
    check(
      policy.includes('This website sets no cookies and loads no analytics') && !/Google|_ga|-consent/.test(policy),
      'no ID: the cookie policy says there are no cookies, and lists none',
    );
    check(policy.includes('melodraft-language'), 'no ID: the cookie policy names the language kept when picked by hand');
    const held = await page.evaluate(() => [...Object.keys(localStorage), ...Object.keys(sessionStorage)]);
    check((await context.cookies()).length === 0 && held.length === 0, 'no ID: nothing kept in the browser, cookie or not');
    await context.close();
    const leaks = walkHtml(noneDir).filter((f) => /googletagmanager|google-analytics|data-consent|melodraft-consent|notavia-consent|G-TEST/.test(readFileSync(f, 'utf8')));
    check(leaks.length === 0, `no ID: nothing of Analytics in the built HTML or JS (${leaks.length} file(s))`);
  }
  // gtag.js comes from Google's server, so an address new to it is a change of Google's: said, but not a failure here.
  const theirs = violations.filter((v) => /google|doubleclick/i.test(v.slice(v.indexOf(': '))));
  for (const v of theirs) console.log(`note blocked, and asked for by Google's script (see scripts/csp.mjs): ${v}`);
  const own = violations.filter((v) => !theirs.includes(v));
  check(own.length === 0, `Policy header: nothing else on any page was blocked (${own.join('; ') || 'none'})`);
} finally {
  await browser.close();
  gaServer.close();
  noneServer.close();
}

console.log(`\n${passes.length} passed, ${failures.length} failed.`);
if (failures.length) process.exit(1);
