// The clip on the home page, for a screen reader, the network, the keyboard and touch (docs/LANDING.md, task L16).
// Expects `npm run preview` (port 4321) running in landing/. Run from the repository root:
//   node landing/scripts/check-clip.mjs [base url] [locale path, e.g. "/" or "/ja/"]
// Checks:
// - the two clip buttons have one model: a label that says what they will do, no aria-pressed (accessibility tree
//   before and after each press); the notch keeps a fixed label with aria-pressed, and aria-controls the app;
// - the first load fetches no poster (1440 and 390), and pulling the app out fetches one, at the width it is shown;
// - with the app out by the notch, Tab goes notch, sound, play, sticker, and Shift+Tab back the same way; from the
//   notch Shift+Tab does not land on the clip buttons; with reduced motion the page's own order stands;
// - the hover lift of the sticker, the stamp, the source link and the 404 lines only where a pointer hovers.
import { chromium } from '@playwright/test';

const base = process.argv[2] ?? 'http://localhost:4321';
const path = process.argv[3] ?? '/';
const problems = [];
const fail = (message) => problems.push(message);

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const DESKTOP = { viewport: { width: 1440, height: 900 } };
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };

const open = async (options, url = base + path) => {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  const requests = [];
  page.on('request', (request) => requests.push(request.url()));
  page.on('pageerror', (error) => fail(`page error: ${error.message}`));
  // The sticker leads to the app's address, which does not exist here.
  await page.route(/notavia\.example/, (route) => route.abort());
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  return { context, page, requests };
};
const posters = (requests) => requests.filter((url) => url.includes('app-playback-poster'));
const focused = (page) =>
  page.evaluate(() => {
    const el = document.activeElement;
    return el?.dataset.sound !== undefined ? 'sound' : el?.dataset.toggle !== undefined ? 'play' : el?.dataset.notch !== undefined ? 'notch' : el?.dataset.sticker !== undefined ? 'sticker' : `${el?.tagName} ${el?.textContent?.trim().slice(0, 30)}`;
  });

// 1. The accessibility tree of the buttons, before and after a press, and the network, on a desktop.
{
  const { context, page, requests } = await open(DESKTOP);
  if (posters(requests).length) fail(`1440: the first load fetched the poster: ${posters(requests)}`);
  const notch = await page.locator('[data-notch]').evaluate((el) => ({ pressed: el.getAttribute('aria-pressed'), controls: el.getAttribute('aria-controls'), label: el.getAttribute('aria-label'), target: !!document.getElementById(el.getAttribute('aria-controls') ?? '') }));
  if (notch.pressed !== 'false' || notch.controls !== 'record' || !notch.target || !notch.label) fail(`notch: ${JSON.stringify(notch)}`);

  await page.evaluate(() => window.scrollTo(0, window.innerHeight * 0.7));
  await page.waitForTimeout(1600);
  const tree = async () => page.locator('[data-controls]').ariaSnapshot();
  const before = await tree();
  await page.click('[data-sound]');
  await page.click('[data-toggle]');
  await page.waitForTimeout(300);
  const after = await tree();
  console.log('1440 buttons before:\n' + before + '\n1440 buttons after both presses:\n' + after);
  if (/pressed/.test(before + after)) fail('the clip buttons still expose a pressed state');
  if (before === after) fail('the clip buttons did not change their names');
  const got = posters(requests);
  const shown = await page.evaluate(() => {
    const video = document.querySelector('[data-video]');
    const chosen = Number(video.dataset.posters.split(', ').find((entry) => entry.startsWith(new URL(video.poster).pathname))?.split(' ')[1]);
    return { chosen, shown: Math.round(document.querySelector('.record__screen').getBoundingClientRect().width), dpr: devicePixelRatio };
  });
  console.log('1440 poster after the pull:', JSON.stringify({ ...shown, requests: got.length }));
  if (got.length !== 1) fail(`1440: ${got.length} poster requests after the pull`);
  if (!(shown.chosen >= shown.shown * shown.dpr * 0.9)) fail(`1440: poster ${shown.chosen} for ${shown.shown} px`);
  await context.close();
}

// 2. The network on a phone: no poster on the first load, then the one that covers the app as shown (~358 px at 2x).
{
  const { context, page, requests } = await open(PHONE);
  if (posters(requests).length) fail(`390: the first load fetched the poster: ${posters(requests)}`);
  await page.evaluate(() => window.scrollTo(0, window.innerHeight * 0.7));
  await page.waitForTimeout(1600);
  const info = await page.evaluate(() => {
    const video = document.querySelector('[data-video]');
    return { poster: video.poster, shown: document.querySelector('.record__screen').getBoundingClientRect().width, dpr: devicePixelRatio, posters: video.dataset.posters };
  });
  const chosen = Number(info.posters.split(', ').find((entry) => entry.startsWith(new URL(info.poster).pathname))?.split(' ')[1]);
  console.log('390 poster after the pull:', JSON.stringify({ chosen, shown: info.shown, dpr: info.dpr, requests: posters(requests).length }));
  if (!(chosen >= info.shown * info.dpr) || chosen > 1200) fail(`390: poster ${chosen} for ${info.shown} px at ${info.dpr}x`);
  await context.close();
}

// 3. The keyboard after the notch, on a desktop and on a portrait tablet (the narrow drawing, still with the notch).
for (const [name, options] of [
  ['1440', DESKTOP],
  ['820', { viewport: { width: 820, height: 1180 } }],
]) {
  const { context, page } = await open(options);
  await page.focus('[data-notch]');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(1600);
  const forward = [await focused(page)];
  for (let i = 0; i < 3; i++) {
    await page.keyboard.press('Tab');
    forward.push(await focused(page));
  }
  const back = [];
  for (let i = 0; i < 3; i++) {
    await page.keyboard.press('Shift+Tab');
    back.push(await focused(page));
  }
  await page.keyboard.press('Shift+Tab');
  const beforeNotch = await focused(page);
  console.log(`${name} Tab from the notch: ${forward.join(' > ')}; back: ${back.join(' > ')}; before the notch: ${beforeNotch}`);
  if (forward.join() !== 'notch,sound,play,sticker') fail(`${name}: Tab after the notch went ${forward.join(' > ')}`);
  if (back.join() !== 'play,sound,notch') fail(`${name}: Shift+Tab went ${back.join(' > ')}`);
  if (['sound', 'play'].includes(beforeNotch)) fail(`${name}: Shift+Tab from the notch went to ${beforeNotch}`);
  // Enter on the play button still works from there.
  await page.focus('[data-notch]');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  const wasPaused = await page.evaluate(() => document.querySelector('[data-video]').paused);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  if (wasPaused === (await page.evaluate(() => document.querySelector('[data-video]').paused))) fail(`${name}: Enter on the play button did nothing`);
  await context.close();
}
{
  // Reduced motion: no notch, the app already out; the buttons keep their place in the page's order.
  const { context, page } = await open({ ...DESKTOP, reducedMotion: 'reduce' });
  const tabbable = await page.evaluate(() => [document.querySelector('[data-sound]').tabIndex, document.querySelector('[data-toggle]').tabIndex]);
  await page.focus('[data-sound]');
  await page.keyboard.press('Tab');
  const next = await focused(page);
  console.log('reduced motion: tabIndex', tabbable.join(','), '; Tab from sound:', next);
  if (tabbable.some((n) => n !== 0) || next !== 'play') fail(`reduced motion: ${tabbable} / ${next}`);
  await context.close();
}

// 4. Hover only where a pointer hovers.
const lift = async (options, url, selector, property) => {
  const { context, page } = await open(options, url);
  const element = page.locator(selector).first();
  await element.scrollIntoViewIfNeeded();
  const read = () => element.evaluate((el, p) => getComputedStyle(el)[p], property);
  const rest = await read();
  await element.hover();
  await page.waitForTimeout(700);
  const hovered = await read();
  await context.close();
  return { rest, hovered };
};
const prefix = path === '/' ? '' : path.replace(/\/$/, '');
for (const [what, url, selector, property] of [
  ['sticker', base + path, '[data-sticker]', 'scale'],
  ['stamp', base + path, '.stamp', 'scale'],
  ['liner notes link', base + path, '.notes__links a', 'color'],
  ['source link', `${base}${prefix}/open-source/`, '.source-link a svg', 'translate'],
  ['404 line', `${base}${prefix}/404/`, '.way__link svg', 'translate'],
]) {
  const desk = await lift(DESKTOP, url, selector, property);
  const touch = await lift(PHONE, url, selector, property);
  console.log(`hover ${what}: desktop ${desk.rest} -> ${desk.hovered}; touch ${touch.rest} -> ${touch.hovered}`);
  if (desk.rest === desk.hovered) fail(`${what}: no hover on a desktop`);
  if (touch.rest !== touch.hovered) fail(`${what}: the hover stays on a touch screen`);
}

await browser.close();
console.log(problems.length ? `PROBLEMS\n${problems.join('\n')}` : 'all clip checks pass');
process.exitCode = problems.length ? 1 : 0;
