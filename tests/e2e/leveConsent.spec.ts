// Item L17 of docs/LEVE.md: Google Analytics in the light version (leve/src/consent.ts), and the app's own events (item
// L22, leve/src/appEvents.ts). The built page (dist-leve/) is answered at its real addresses from the disk, with the
// headers of _headers; nothing reaches Google. Google's script is a stand-in that sends what the real one would: the
// title, address and referrer it was given, or else the page's own, and each event with its parameters ("ep.").
// With REAL_GTAG=1 the real script is downloaded instead, and what it sends is read and dropped here.
import { existsSync, readFileSync } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { chromium, expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { CONVERTER_ADDRESS } from '../../leve/src/addresses';
import { CONVERT_TEXTS } from '../../leve/src/convertTexts';
import { KOFI_URL } from '../../landing/src/support';
import { CONSENT_COOKIE, CONSENT_SECONDS } from '../../leve/src/consentCookie';
import { headersFor, readRules } from '../../tools/leve/pages-headers.mjs';
import { headerComplaint } from './leveCsp';

const APP = 'https://app.melodraft.com';
const OLD = 'https://notavia.pages.dev';
const SITE = 'https://melodraft.com';
const DIST = process.env.LEVE_OUT || 'dist-leve';
const GA = 'G-M07SJB12B6';
const SECRET = 'Zanzibarquartett';
const REAL = process.env.REAL_GTAG === '1';
const executablePath = process.env.CHROMIUM_PATH || (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined);
const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2' };
/** What _headers says of each answer: its policy stops what it does not name (item L19), and that is an error here. */
const RULES = readRules(readFileSync(`${DIST}/_headers`, 'utf8'));

const STAND_IN = `(() => {
  const id = '${GA}', off = () => window['ga-disable-' + id];
  for (const name of ['_ga', '_ga_' + id.slice(2)]) if (!off()) document.cookie = name + '=GS1.1; Domain=.melodraft.com; Path=/; Max-Age=63072000';
  const config = [...dataLayer].find((entry) => entry[0] === 'config')[2];
  const send = (en, params = {}) => off() || navigator.sendBeacon('https://www.google-analytics.com/g/collect?' + new URLSearchParams({
    tid: id, en, dl: config.page_location ?? location.href, dt: config.page_title ?? document.title, dr: config.page_referrer ?? document.referrer,
    ...Object.fromEntries(Object.entries(params).map(([key, value]) => ['ep.' + key, value])) }));
  send('page_view');
  const take = (entry) => entry[0] === 'event' && send(entry[1], entry[2]);
  [...dataLayer].forEach(take);
  const push = dataLayer.push.bind(dataLayer);
  dataLayer.push = (...entries) => (entries.forEach(take), push(...entries));
  addEventListener('visibilitychange', () => send('user_engagement'));
  addEventListener('pagehide', () => send('user_engagement'));
})()`;

interface Visit {
  context: BrowserContext;
  page: Page;
  /** Every request to another address than the app's and the site's: its address and its body */
  out: string[];
  errors: string[];
}
let browser: Browser;
test.beforeAll(async () => void (browser = await chromium.launch({ executablePath })));
test.afterAll(() => browser.close());

/** `converter`: what the conversion service answers (item L28b); without it, nobody is there. */
async function visit(options: { converter?: (method: string, path: string) => { status?: number; body: unknown }; blocked?: boolean; mobile?: boolean; locale?: string } = {}): Promise<Visit> {
  const context = await browser.newContext({ locale: options.locale ?? 'en-US', viewport: options.mobile ? { width: 390, height: 844 } : { width: 1280, height: 800 }, hasTouch: options.mobile });
  const out: string[] = [];
  await context.route('**/*', async (route) => {
    const request = route.request();
    const { origin, pathname } = new URL(request.url());
    if (origin === SITE || request.url() === KOFI_URL) return route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>site</title>' });
    if (origin === CONVERTER_ADDRESS && options.converter) {
      const { status = 200, body } = options.converter(request.method(), pathname);
      return route.fulfill({ status, headers: { 'access-control-allow-origin': '*', 'access-control-allow-methods': '*' }, contentType: 'application/json', body: typeof body === 'string' ? body : JSON.stringify(body) });
    }
    if (origin !== APP && origin !== OLD) {
      out.push(`${decodeURIComponent(request.url())} ${request.postData() ?? ''} ${JSON.stringify(request.headers())}`);
      if (options.blocked) return route.abort('blockedbyclient');
      if (pathname !== '/gtag/js') return route.fulfill({ status: 204, body: '' });
      return REAL ? route.continue() : route.fulfill({ contentType: 'text/javascript', body: STAND_IN });
    }
    const path = join(DIST, normalize(decodeURIComponent(pathname === '/' ? '/index.html' : pathname)));
    if (!(await stat(path).catch(() => null))?.isFile()) return route.fulfill({ status: 404, body: '' });
    return route.fulfill({ headers: { ...headersFor(RULES, pathname), 'content-type': TYPES[extname(path)] ?? 'application/octet-stream' }, body: await readFile(path) });
  });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  context.on('console', (message) => {
    const complaint = headerComplaint(message);
    if (complaint) errors.push(complaint);
  });
  return { context, page, out, errors };
}
const open = async (page: Page, address = APP) => {
  await page.goto(address);
  await expect(page.locator('#home h1').first()).toBeVisible({ timeout: 60_000 });
  await expect(page.locator('#recent, #no-recent').locator('visible=true').first()).toBeVisible();
};
const strip = (page: Page) => page.locator('#consent');
const settings = (page: Page) => page.getByRole('button', { name: 'Cookie settings' });
const googles = async (context: BrowserContext) => (await context.cookies(APP)).filter((cookie) => cookie.name.startsWith('_ga'));
const answer = async (context: BrowserContext) => (await context.cookies(APP)).find((cookie) => cookie.name === CONSENT_COOKIE);
const collected = (out: string[]) => out.filter((line) => line.includes('/g/collect'));
/** The app's own events sent (item L22), each with its parameters */
const appEvents = (out: string[]) =>
  collected(out)
    .map((line) => new URL(line.split(' {')[0]).searchParams)
    .filter((params) => !['page_view', 'user_engagement'].includes(params.get('en')!))
    .map((params) => [params.get('en'), Object.fromEntries([...params].filter(([key]) => key.startsWith('ep.')).map(([key, value]) => [key.slice(3), value]))]);
/** Long enough for what waits for the page to be idle (5 s at most). */
const settle = (page: Page) => page.waitForTimeout(6500);

test('nothing of Google before the answer nor after Decline, and the answer stays', async () => {
  const { context, page, out, errors } = await visit();
  await open(page);
  await expect(strip(page)).toBeVisible();
  await settle(page);
  expect(out).toEqual([]);
  expect(await context.cookies()).toEqual([]);

  // Two equal answers
  const accept = strip(page).getByRole('button', { name: 'Accept' });
  const decline = strip(page).getByRole('button', { name: 'Decline' });
  const [a, d] = [(await accept.boundingBox())!, (await decline.boundingBox())!];
  expect([a.width, a.height, a.y]).toEqual([d.width, d.height, d.y]);
  const look = (el: Element) => ['backgroundColor', 'color', 'borderTopColor', 'fontWeight', 'fontSize'].map((key) => getComputedStyle(el)[key as 'color']).join();
  expect(await accept.evaluate(look)).toBe(await decline.evaluate(look));

  // A score open: the question is Home's, and never over the score
  await page.locator('#file').setInputFiles('tests/fixtures/playback/repeats.mscz');
  await expect(page.locator('#score')).toHaveAttribute('data-state', 'shown', { timeout: 60_000 });
  await expect(strip(page)).toBeHidden();
  await page.locator('.logo').click();
  await expect(strip(page)).toBeVisible();

  // Decline, by keyboard
  await decline.focus();
  await page.keyboard.press('Enter');
  await expect(strip(page)).toBeHidden();
  await expect(page.locator('#new-score')).toBeFocused();
  const cookie = (await answer(context))!;
  expect(cookie).toMatchObject({ value: 'denied', domain: '.melodraft.com', path: '/', secure: true, sameSite: 'Lax' });
  expect(Math.abs(cookie.expires - Date.now() / 1000 - CONSENT_SECONDS)).toBeLessThan(60);
  await open(page);
  await expect(strip(page)).toBeHidden();
  await settle(page);
  expect(out).toEqual([]);
  expect(await googles(context)).toEqual([]);
  expect(errors).toEqual([]);
  await context.close();
});

test('Accept loads Analytics, and the mind can be changed in the app', async () => {
  const { context, page, out, errors } = await visit();
  await open(page);
  await strip(page).getByRole('button', { name: 'Accept' }).click();
  await expect(strip(page)).toBeHidden();
  await expect.poll(() => collected(out).length, { timeout: 15_000 }).toBeGreaterThan(0);
  expect(out[0]).toContain(`https://www.googletagmanager.com/gtag/js?id=${GA}`);
  expect(collected(out)[0]).toContain(GA);
  expect((await googles(context)).map((cookie) => [cookie.name, cookie.domain]).sort()).toEqual([['_ga', '.melodraft.com'], [`_ga_${GA.slice(2)}`, '.melodraft.com']]);
  const consent = await page.evaluate(() => (window as unknown as { dataLayer: unknown[][] }).dataLayer.filter((entry) => entry[0] === 'consent').map((entry) => [entry[1], entry[2]]));
  expect(consent).toEqual([
    ['default', { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', analytics_storage: 'denied' }],
    ['update', { analytics_storage: 'granted' }],
  ]);

  // A second visit asks nothing and counts again
  const before = out.length;
  await open(page);
  await expect(strip(page)).toBeHidden();
  await expect.poll(() => collected(out.slice(before)).some((line) => line.includes('page_view')), { timeout: 15_000 }).toBe(true);

  // The link at the foot of Home: the question again, with the answer there is; Escape leaves it
  await settings(page).focus();
  await page.keyboard.press('Enter');
  await expect(strip(page)).toContainText('accepted');
  await expect(strip(page).getByRole('heading')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(strip(page)).toBeHidden();
  await expect(settings(page)).toBeFocused();
  await settings(page).click();
  await page.waitForTimeout(1500);
  const seen = out.length;
  await strip(page).getByRole('button', { name: 'Decline' }).click();
  expect(await googles(context)).toEqual([]);
  expect((await answer(context))!.value).toBe('denied');
  await settle(page);
  // (leaving the page sends nothing either)
  await open(page);
  await settle(page);
  expect(out.slice(seen)).toEqual([]);
  expect(await googles(context)).toEqual([]);

  // And back to yes
  await settings(page).click();
  await expect(strip(page)).toContainText('declined');
  await strip(page).getByRole('button', { name: 'Accept' }).click();
  await expect.poll(() => collected(out.slice(seen)).length, { timeout: 15_000 }).toBeGreaterThan(0);
  expect(errors).toEqual([]);
  await context.close();
});

test('the answer given on the site serves the app, and one given in the app serves the site', async () => {
  for (const given of ['granted', 'denied']) {
    const { context, page, out } = await visit();
    await page.goto(SITE);
    await page.evaluate(([name, value]) => void (document.cookie = `${name}=${value}; Max-Age=1000; Path=/; SameSite=Lax; Domain=.melodraft.com; Secure`), [CONSENT_COOKIE, given]);
    await open(page);
    await expect(strip(page)).toBeHidden();
    if (given === 'granted') await expect.poll(() => collected(out).length, { timeout: 15_000 }).toBeGreaterThan(0);
    else await settle(page);
    expect(out.length > 0).toBe(given === 'granted');
    // (the visit starts the year again)
    expect((await answer(context))!.expires - Date.now() / 1000).toBeGreaterThan(CONSENT_SECONDS - 60);

    // Changed on the site in another tab: taken when the app's window is looked at again
    const other = await context.newPage();
    await other.goto(SITE);
    const changed = given === 'granted' ? 'denied' : 'granted';
    await other.evaluate(([name, value]) => void (document.cookie = `${name}=${value}; Max-Age=1000; Path=/; SameSite=Lax; Domain=.melodraft.com; Secure`), [CONSENT_COOKIE, changed]);
    await other.close();
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    if (changed === 'denied') expect(await googles(context)).toEqual([]);
    else await expect.poll(() => collected(out).length, { timeout: 15_000 }).toBeGreaterThan(0);

    // Changed in the app: what the site reads
    await settings(page).click();
    await strip(page).getByRole('button', { name: given === 'granted' ? 'Accept' : 'Decline' }).click();
    await page.goto(SITE);
    expect(await page.evaluate(() => document.cookie)).toContain(`${CONSENT_COOKIE}=${given}`);
    await context.close();
  }
});

test('nothing of a score is sent', async () => {
  const { context, page, out, errors } = await visit();
  // (files go to the downloads, without the browser's own save dialog)
  await page.addInitScript(() => {
    delete (window as { showSaveFilePicker?: unknown }).showSaveFilePicker;
  });
  await page.goto(SITE);
  await page.evaluate((to) => void (document.body.innerHTML = `<a href="${to}/">app</a>`), APP);
  await page.locator('a').click();
  await expect(strip(page)).toBeVisible({ timeout: 60_000 });
  await strip(page).getByRole('button', { name: 'Accept' }).click();
  await page.locator('#file').setInputFiles({ name: `${SECRET}.mscz`, mimeType: 'application/octet-stream', buffer: readFileSync('tests/fixtures/playback/repeats.mscz') });
  await expect(page.locator('#score')).toHaveAttribute('data-state', 'shown', { timeout: 60_000 });
  await expect(page).toHaveTitle(new RegExp(SECRET));

  // Edited: the first note goes up
  await page.locator('#score').focus();
  await page.keyboard.press('Control+Home');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowUp');
  await expect(page).toHaveTitle(new RegExp(`^\\*${SECRET}`));

  // Saved, given a title with the word, saved as a new file, and exported
  const saved = async (act: () => Promise<unknown>) => {
    const download = page.waitForEvent('download');
    await act();
    expect((await download).suggestedFilename()).toContain(SECRET);
  };
  const command = (code: string) => page.evaluate((c) => void (window as unknown as { leveCommand(code: string): boolean }).leveCommand(c), code);
  await saved(() => page.keyboard.press('Control+s'));
  await command('project-properties');
  await page.locator('#props-dlg .pp-value').first().fill(`${SECRET} in C`);
  await page.locator('#props-dlg .btn.primary').click();
  await expect(page).toHaveTitle(/^\*/);
  await saved(() => command('file-save-as'));
  await page.locator('.tool .btn.exp').click();
  await saved(() => page.locator('#export-dlg .dlg-foot .btn.primary').click());

  // Another visit, with the score open again from the recent ones, and left: what is sent on leaving too
  await settle(page);
  await page.evaluate(() => (window.onbeforeunload = null));
  await open(page);
  await page.locator('#recent tbody').getByText(SECRET).first().click();
  await expect(page).toHaveTitle(new RegExp(SECRET), { timeout: 60_000 });
  await settle(page);
  await page.goto(SITE);
  await page.waitForTimeout(1000);

  const hits = collected(out);
  expect(hits.length).toBeGreaterThan(1);
  for (const line of out) expect(line.toLowerCase()).not.toContain(SECRET.toLowerCase());
  for (const line of hits) {
    const params = new URL(line.split(' {')[0]).searchParams;
    expect([params.get('dt'), params.get('dl')]).toEqual(['Melodraft', `${APP}/`]);
    expect(['', `${SITE}/`, null]).toContain(params.get('dr'));
  }
  if (REAL) console.log(hits.join('\n'));
  expect(errors).toEqual([]);
  await context.close();
});

// Item L22: what is used in the app, and nothing of the score: never before the answer nor after Decline
test("the app's own events: none before Accept nor after Decline, each with its parameters after Accept", async () => {
  test.setTimeout(300_000);
  const { context, page, out, errors } = await visit();
  await page.addInitScript(() => {
    delete (window as { showSaveFilePicker?: unknown }).showSaveFilePicker;
    delete (window as { showDirectoryPicker?: unknown }).showDirectoryPicker;
    localStorage.setItem('leve.plugins', '["musescore://extensions/v1/note_names/notenames.qml"]');
  });
  await open(page);
  const command = (code: string) => page.evaluate((c) => void (window as unknown as { leveCommand(code: string): boolean }).leveCommand(c), code);
  /** A file not open yet: its name becomes the window's title (with "*" for an import, not saved) */
  const openScore = async (file: string) => {
    await page.locator('#file').setInputFiles(file);
    await expect(page).toHaveTitle(new RegExp(`^\\*?${file.split('/').pop()!.split('.')[0]}`), { timeout: 60_000 });
    await expect(page.locator('#score')).toHaveAttribute('data-state', 'shown', { timeout: 60_000 });
  };
  const dialog = page.getByRole('dialog', { name: 'New score' });
  const made = page.getByRole('tab', { name: /^Untitled score/ });
  const newScore = async (template: boolean) => {
    const tabs = await made.count();
    await command('file-new');
    await expect(dialog).toBeVisible();
    if (template) {
      await dialog.getByRole('tab', { name: 'Create from template' }).click();
      await expect(dialog.getByRole('listbox', { name: 'Template' }).locator('[aria-selected="true"]')).toHaveText('Treble Clef');
    } else {
      await dialog.getByRole('tab', { name: 'Choose instruments' }).click();
      await dialog.getByRole('searchbox').fill('flute');
      await dialog.getByRole('listbox', { name: 'Instruments' }).locator('.inst-row', { has: page.locator('.inst-name', { hasText: /^Flute$/ }) }).dblclick();
    }
    await dialog.getByRole('button', { name: 'Done' }).click();
    await expect(dialog).toBeHidden();
    await expect.poll(() => made.count(), { timeout: 60_000 }).toBeGreaterThan(tabs);
    await expect(page.locator('#score')).toHaveAttribute('data-state', 'shown', { timeout: 60_000 });
  };
  const exportPdf = async () => {
    await page.locator('.tool .btn.exp').click();
    await expect(page.locator('#export-format')).toHaveValue('pdf');
    const download = page.waitForEvent('download');
    await page.locator('#export-dlg .dlg-foot .btn.primary').click();
    await download;
  };
  const runPlugin = async () => {
    await page.locator('#score').focus();
    await page.keyboard.press('Control+a');
    await page.getByRole('menuitem', { name: 'Plugins', exact: true }).click();
    let menu = page.getByRole('menu', { name: 'Plugins', exact: true });
    for (const item of ['Composing/arranging tools', 'Note Names']) {
      await menu.getByRole('menuitem', { name: item, exact: true }).click();
      menu = page.getByRole('menu', { name: item, exact: true });
    }
    await expect(page.locator('.undo [data-a="action://notation/undo"]')).toHaveAttribute('aria-label', /^Undo ‘Add note names/);
  };
  const guide = async () => {
    await page.locator('.logo').click();
    await page.locator('[data-guide-open]').locator('visible=true').first().click();
    const tip = page.locator('.g-tip');
    await tip.getByRole('button', { name: 'Start' }).click();
    // (Next on each step, for who only reads; a step the app finds done goes on by itself)
    for (let step = 0; step < 15 && (await tip.getAttribute('data-step')) !== 'end'; step++) {
      await tip.getByRole('button', { name: 'Next', exact: true }).click({ timeout: 3000 }).catch(() => {});
    }
    await expect(tip).toHaveAttribute('data-step', 'end');
    await tip.getByRole('button', { name: 'Finish' }).click();
  };

  // No answer yet: a score opened, played and exported, the guide; nothing goes
  await openScore('tests/fixtures/playback/repeats.mscz');
  await page.locator('#play').click();
  await exportPdf();
  await guide();
  await settle(page);
  expect(out).toEqual([]);

  // Declined: a score made and opened, a plugin; still nothing
  await strip(page).getByRole('button', { name: 'Decline' }).click();
  await newScore(false);
  await openScore('tests/fixtures/import-names/instrument_grand.mid');
  await runPlugin();
  await settle(page);
  expect(out).toEqual([]);

  // Accepted: each event once, with its parameters, and nothing else
  await page.locator('.logo').click();
  await settings(page).click();
  await strip(page).getByRole('button', { name: 'Accept' }).click();
  await expect.poll(() => collected(out).length, { timeout: 15_000 }).toBeGreaterThan(0);
  await newScore(false);
  await newScore(true);
  await openScore('tests/fixtures/playback/chords.mscz');
  await openScore('tests/fixtures/import-names/instrument_channels.mid');
  // Play, pause and play again in the same score: one event
  await page.locator('#play').click();
  await expect.poll(() => appEvents(out).some(([name]) => name === 'play'), { timeout: 15_000 }).toBe(true);
  await expect(page.locator('#play')).not.toHaveAttribute('aria-busy', 'true', { timeout: 60_000 });
  for (let press = 0; press < 3; press++) await page.locator('#play').click();
  await exportPdf();
  await runPlugin();
  await guide();
  const expected = [
    ['score_new', {}],
    ['score_open', { formato: 'modelo' }],
    ['score_open', { formato: 'mscz' }],
    ['score_open', { formato: 'midi' }],
    ['play', {}],
    ['export', { formato: 'pdf' }],
    ['plugin_run', { plugin: 'notenames' }],
    ['guide_start', {}],
    ['guide_done', {}],
  ];
  await expect.poll(() => appEvents(out).length, { timeout: 15_000 }).toBe(expected.length);
  await settle(page);
  expect(appEvents(out)).toEqual(expected);
  // (the page's title and address stay fixed on every one)
  for (const line of collected(out)) {
    const params = new URL(line.split(' {')[0]).searchParams;
    expect([params.get('dt'), params.get('dl')]).toEqual(['Melodraft', `${APP}/`]);
  }

  // Declined again: the events stop at once
  await page.locator('.logo').click();
  await settings(page).click();
  await strip(page).getByRole('button', { name: 'Decline' }).click();
  const seen = out.length;
  await openScore('tests/fixtures/playback/metronome.mscz');
  await settle(page);
  expect(out.slice(seen)).toEqual([]);
  expect(errors).toEqual([]);
  await context.close();
});

// Item L28b: a conversion begun and how it ended, by kind, place and reason, and nothing of the file
test('the events of Convert file: none before Accept, then one at the start and one at the end', async () => {
  test.setTimeout(180_000);
  const T = CONVERT_TEXTS.en;
  const XML = '<?xml version="1.0"?><score-partwise version="3.1"><part-list><score-part id="P1"><part-name>A</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes><note><rest/><duration>4</duration></note></measure></part></score-partwise>';
  let mode: 'done' | 'failed' | 'full' | 'running' = 'done';
  const { context, page, out, errors } = await visit({
    converter: (_method, path) => {
      const job = { id: 'a'.repeat(22), engine: 'homr', units: 1, estimate_s: 1, ahead: 0, wait_s: 0, elapsed_s: 1 };
      if (path === '/health') return { body: { ok: true, queued: 0, running: 0 } };
      if (path.endsWith('/result')) return { body: XML };
      if (path === '/jobs') return mode === 'full' ? { status: 503, body: { error: 'queue_full' } } : { status: 202, body: { ...job, state: 'queued' } };
      if (path.startsWith('/jobs/')) return { body: { ...job, state: mode, error: mode === 'failed' ? { code: 'dont_recognize_notes' } : undefined, result: { name: 'a.musicxml', bytes: XML.length } } };
      return { status: 404, body: { error: 'not_found' } };
    },
  });
  await open(page);
  const dialog = page.locator('#convert-dlg');
  const question = page.locator('#ask-dlg[open]');
  const convert = async (how: typeof mode, audio = false) => {
    mode = how;
    await page.evaluate(() => void (window as unknown as { leveCommand(code: string): boolean }).leveCommand('file-convert-to-score'));
    await expect(dialog).toBeVisible();
    await dialog.locator('input[type=file][multiple]').setInputFiles(
      audio ? { name: `${SECRET}.wav`, mimeType: 'audio/wav', buffer: Buffer.from('RIFF\0\0\0\0WAVE ') } : { name: `${SECRET}.pdf`, mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.7 ') });
    if (audio) await dialog.locator('.cv-source input').first().check({ force: true });
    await dialog.getByRole('button', { name: T.convert as string, exact: true }).click();
  };
  const dismiss = async () => {
    await question.getByRole('button', { name: T.ok as string, exact: true }).click();
    // (the files are still chosen: the app asks before it lets them go)
    await dialog.press('Escape');
    await question.getByRole('button', { name: T.yesCancel as string, exact: true }).click();
    await expect(dialog).toBeHidden();
  };

  await convert('done');
  await expect(page).toHaveTitle(new RegExp(SECRET), { timeout: 60_000 });
  await settle(page);
  expect(out).toEqual([]);

  await page.locator('.logo').click();
  await strip(page).getByRole('button', { name: 'Accept' }).click();
  await expect.poll(() => collected(out).length, { timeout: 15_000 }).toBeGreaterThan(0);
  await convert('done');
  await expect(dialog).toBeHidden({ timeout: 60_000 });
  await convert('failed');
  await dismiss();
  await convert('full', true);
  await dismiss();
  await convert('running');
  await dialog.getByRole('button', { name: T.cancelConversion as string }).click();
  await question.getByRole('button', { name: T.yesCancel as string }).click();

  const at = (tipo: string) => ({ tipo, onde: 'servico' });
  const expected = [
    ['convert_start', at('pdf')], ['score_convert', at('pdf')],
    ['convert_start', at('pdf')], ['convert_fail', { ...at('pdf'), motivo: 'sem_notas' }],
    ['convert_start', at('audio')], ['convert_fail', { ...at('audio'), motivo: 'cheio' }],
    ['convert_start', at('pdf')], ['convert_fail', { ...at('pdf'), motivo: 'cancelada' }],
  ];
  await expect.poll(() => appEvents(out).length, { timeout: 15_000 }).toBeGreaterThanOrEqual(expected.length);
  expect(appEvents(out)).toEqual(expected);
  for (const line of out) expect(line).not.toContain(SECRET);
  expect(errors).toEqual([]);
  await context.close();
});

// Item L39: the support page, with where it was opened from, and the code copied; nothing else of it
test('the events of the support by Pix: none before Accept nor after Decline, then only the page opened and the code copied', async () => {
  test.setTimeout(180_000);
  const XML = '<?xml version="1.0"?><score-partwise version="3.1"><part-list><score-part id="P1"><part-name>A</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes><sound tempo="120"/><note><rest/><duration>4</duration></note></measure></part></score-partwise>';
  const { context, page, out, errors } = await visit({
    locale: 'pt-BR',
    converter: (_method, path) => {
      const job = { id: 'a'.repeat(22), engine: 'homr', units: 1, estimate_s: 1, ahead: 0, wait_s: 0, elapsed_s: 1 };
      if (path === '/health') return { body: { ok: true, queued: 0, running: 0 } };
      if (path.endsWith('/result')) return { body: XML };
      return path === '/jobs' ? { status: 202, body: { ...job, state: 'queued' } } : { body: { ...job, state: 'done', result: { name: 'a.musicxml', bytes: XML.length } } };
    },
  });
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: APP });
  await open(page);
  const rail = page.locator('nav.rail.home-only').getByRole('button');
  const copy = page.locator('[data-home="support"]').getByRole('button');
  const answer = (name: string) => strip(page).getByRole('button', { name, exact: true }).click();
  const goThrough = async () => {
    await rail.last().click();
    // (pressed again, the page is already there)
    await rail.last().click();
    await copy.click();
    await expect(copy).toHaveText('Código copiado');
    await rail.first().click();
    await page.locator('#support-strip .btn').click();
    await expect(copy).toBeVisible();
    await rail.first().click();
  };
  await page.locator('#file').setInputFiles('tests/fixtures/playback/repeats.mscz');
  await expect(page.locator('#score')).toHaveAttribute('data-state', 'shown', { timeout: 60_000 });
  await page.locator('.logo').click();
  await goThrough();
  await answer('Recusar');
  await goThrough();
  await settle(page);
  expect(out).toEqual([]);

  await page.getByRole('button', { name: 'Configurar cookies' }).click();
  await answer('Aceitar');
  await expect.poll(() => collected(out).length, { timeout: 15_000 }).toBeGreaterThan(0);
  await goThrough();
  // A browser that refuses the copy copied nothing
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: () => Promise.reject(new Error('refused')) } }));
  await rail.last().click();
  await copy.click();
  await expect(page.locator('.sup-code')).toBeVisible();
  // And after "Good", from the slip
  await page.evaluate(() => void (window as unknown as { leveCommand(code: string): boolean }).leveCommand('file-convert-to-score'));
  await page.locator('#convert-dlg input[type=file][multiple]').setInputFiles({ name: 'a.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.7 ') });
  await page.locator('#convert-dlg').getByRole('button', { name: CONVERT_TEXTS.pt.convert as string, exact: true }).click();
  await page.locator('#cv-rate').getByRole('button', { name: CONVERT_TEXTS.pt.good as string, exact: true }).click({ timeout: 60_000 });
  await page.locator('#cv-rate').getByRole('button', { name: 'Apoiar com Pix' }).click({ delay: 600 });
  await expect(page.locator('[data-home="support"] h1')).toBeFocused();
  const expected = [
    ['support_open', { onde: 'barra' }],
    ['support_copy', {}],
    ['support_open', { onde: 'faixa' }],
    ['support_open', { onde: 'barra' }],
    ['convert_start', { tipo: 'pdf', onde: 'servico' }],
    ['score_convert', { tipo: 'pdf', onde: 'servico' }],
    ['convert_rating', { nota: 'boa', tipo: 'pdf' }],
    ['support_open', { onde: 'boa' }],
  ];
  await expect.poll(() => appEvents(out).length, { timeout: 15_000 }).toBe(expected.length);
  await settle(page);
  expect(appEvents(out)).toEqual(expected);
  for (const line of out) expect(line).not.toMatch(/contato@|br\.gov\.bcb/);
  expect(errors).toEqual([]);
  await context.close();
});

// Item L39b: in the other languages, the link to Ko-fi opened, each time, also with the middle button
test('the events of the support on Ko-fi: none before Accept nor after Decline, then only the page opened and the link', async () => {
  const { context, page, out, errors } = await visit();
  await open(page);
  const rail = page.locator('nav.rail.home-only').getByRole('button');
  const link = page.locator('[data-home="support"]').getByRole('link');
  const goThrough = async () => {
    await rail.last().click();
    const opened = context.waitForEvent('page');
    await link.click();
    const tab = await opened;
    await expect(tab).toHaveURL(KOFI_URL);
    await tab.close();
    // The middle button opens it too, and the right one does not (only what the page hears of them: the test's browser
    // stops at a real one)
    await link.dispatchEvent('auxclick', { button: 1 });
    await link.dispatchEvent('auxclick', { button: 2 });
    await rail.first().click();
  };
  await goThrough();
  await strip(page).getByRole('button', { name: 'Decline' }).click();
  await goThrough();
  await settle(page);
  expect(out).toEqual([]);
  await settings(page).click();
  await strip(page).getByRole('button', { name: 'Accept' }).click();
  await expect.poll(() => collected(out).length, { timeout: 15_000 }).toBeGreaterThan(0);
  await goThrough();
  const expected = [['support_open', { onde: 'barra' }], ['support_kofi', {}], ['support_kofi', {}]];
  await expect.poll(() => appEvents(out).length, { timeout: 15_000 }).toBe(expected.length);
  await settle(page);
  expect(appEvents(out)).toEqual(expected);
  for (const line of out) expect(line).not.toMatch(/ko-fi\.com/);
  expect(errors).toEqual([]);
  await context.close();
});

test('the app works with the script blocked, and without a network', async () => {
  const { context, page, out, errors } = await visit({ blocked: true });
  await open(page);
  await page.locator('#file').setInputFiles('tests/fixtures/playback/repeats.mscz');
  await expect(page.locator('#score')).toHaveAttribute('data-state', 'shown', { timeout: 60_000 });
  await context.setOffline(true);
  await page.locator('.logo').click();
  await strip(page).getByRole('button', { name: 'Accept' }).click();
  await expect.poll(() => out.length).toBe(1);
  await expect(strip(page)).toBeHidden();
  await page.locator('.areas [data-area="score"]:visible, .areas button:visible').nth(1).click();
  await page.locator('#score').focus();
  await page.keyboard.press('Control+Home');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowUp');
  await expect(page).toHaveTitle(/^\*/);
  expect(errors).toEqual([]);
  expect(await googles(context)).toEqual([]);
  await context.close();
});

test('no question and nothing of Google at the old address', async () => {
  const { context, page, out } = await visit();
  await open(page, OLD);
  await settle(page);
  await expect(page.locator('.mv')).toBeVisible();
  await expect(strip(page)).toHaveCount(0);
  await expect(settings(page)).toHaveCount(0);
  expect(out).toEqual([]);
  expect(await context.cookies()).toEqual([]);
  await context.close();
});
