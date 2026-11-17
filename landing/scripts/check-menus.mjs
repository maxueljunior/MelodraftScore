// The two drop-downs (docs/LANDING.md, task L23): the language picker of the full menu and the compact Menu. Escape
// closes the open one and puts the focus back on its control; a click or a tap outside closes it. And (L25) the focus
// leaving it (Tab past its last link) closes it; Escape with the focus elsewhere closes it without moving the focus
// or the page.
// Expects `npm run preview` (port 4321) running in landing/. Run from the repository root:
//   node landing/scripts/check-menus.mjs [base url] [locale,locale,...]
// On the home page and on the open-source page (the other pages' header), at 1440 (the full menu's language picker)
// and 390 (the Menu), opened by a click or tap and by the keyboard. Exits 1 if a check fails.
import { chromium } from '@playwright/test';

const base = process.argv[2] ?? 'http://localhost:4321';
const locales = (process.argv[3] ?? 'en,ja').split(',');
const pre = (l) => (l === 'en' ? '/' : `/${l}/`);
const problems = [];

const CASES = [
  { name: '1440', options: { viewport: { width: 1440, height: 900 } }, home: '.sleeve__full details', other: '.page-header__full details' },
  {
    name: '390',
    options: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
    home: '.cover__menu details',
    other: '.page-header__compact details',
  },
];

const browser = await chromium.launch({ channel: 'chrome', headless: true });
for (const c of CASES) {
  for (const l of locales) {
    for (const [page, selector] of [
      ['', c.home],
      ['open-source/', c.other],
    ]) {
      const context = await browser.newContext(c.options);
      const p = await context.newPage();
      p.on('pageerror', (e) => problems.push(`${c.name} ${l} ${page}: ${e.message}`));
      await p.goto(base + pre(l) + page, { waitUntil: 'networkidle' });
      await p.evaluate(() => document.fonts.ready);
      const stem = `${c.name} ${l} ${page || 'home'}`;
      const details = p.locator(selector);
      const summary = details.locator('summary');
      const open = () => details.evaluate((d) => d.open);
      const focusOnSummary = () => summary.evaluate((s) => document.activeElement === s);
      const touch = !!c.options.hasTouch;
      const press = async () => (touch ? summary.tap() : summary.click());

      // 1. Opened by a click or a tap, closed by Escape: the focus back on the control.
      await press();
      const opened = await open();
      await p.keyboard.press('Escape');
      const escaped = { open: await open(), focus: await focusOnSummary() };
      // 2. Opened by the keyboard, focus on a link inside, Escape.
      await summary.focus();
      await p.keyboard.press('Enter');
      await p.keyboard.press('Tab');
      const inside = await details.evaluate((d) => d.contains(document.activeElement) && document.activeElement.tagName === 'A');
      await p.keyboard.press('Escape');
      const keyEscaped = { open: await open(), focus: await focusOnSummary() };
      // 3. Opened, then a click or a tap outside it (on the paper, or the jacket on a phone).
      await press();
      const point = c.name === '1440' ? { x: 1300, y: 880 } : { x: 120, y: page ? 700 : 300 };
      if (touch) await p.touchscreen.tap(point.x, point.y);
      else await p.mouse.click(point.x, point.y);
      await p.waitForTimeout(200);
      const outside = await open();
      // 4. (L25) Opened by the keyboard, Tab past its last link: it closes as the focus leaves it.
      await p.evaluate(() => window.scrollTo(0, 0));
      await summary.focus();
      await p.keyboard.press('Enter');
      const links = await details.evaluate((d) => [...d.querySelectorAll('a')].filter((a) => a.getClientRects().length).length);
      for (let i = 0; i <= links; i++) await p.keyboard.press('Tab');
      const tabbedOut = {
        open: await open(),
        focusOut: await details.evaluate((d) => !d.contains(document.activeElement) && document.activeElement !== document.body),
      };
      // 5. (L25) Opened again, the focus moved elsewhere further down the page (as a reader would, by the keyboard or
      //    a click), then Escape: it closes, and the focus and the scroll stay where they are.
      await press();
      const reopened = await open();
      const far = await p.evaluate(() => {
        const target = [...document.querySelectorAll('main a[href], footer a[href]')].filter((a) => a.getClientRects().length).at(-1);
        target.scrollIntoView({ block: 'center' });
        target.focus({ preventScroll: true });
        return { y: Math.round(window.scrollY), label: target.textContent.trim().slice(0, 30) };
      });
      // (Moving the focus by script does not fire the click that would close it; reopen if the focus move closed it.)
      if (!(await open())) await details.evaluate((d) => (d.open = true));
      await p.keyboard.press('Escape');
      await p.waitForTimeout(200);
      const farEscape = await p.evaluate(
        ({ label }) => ({
          y: Math.round(window.scrollY),
          same: document.activeElement?.textContent?.trim().slice(0, 30) === label,
        }),
        far,
      );
      const farClosed = !(await open());
      await context.close();

      const fails = [];
      if (!opened) fails.push('did not open');
      if (escaped.open) fails.push('Escape did not close it');
      if (!escaped.focus) fails.push('Escape did not put the focus on its control');
      if (!inside) fails.push('Tab did not reach a link inside it');
      if (keyEscaped.open || !keyEscaped.focus) fails.push(`Escape from a link inside: ${JSON.stringify(keyEscaped)}`);
      if (outside) fails.push('a click outside did not close it');
      if (tabbedOut.open || !tabbedOut.focusOut) fails.push(`Tab out of it: ${JSON.stringify(tabbedOut)}`);
      if (!reopened) fails.push('did not open again');
      if (!farClosed || !farEscape.same || Math.abs(farEscape.y - far.y) > 2)
        fails.push(`Escape with the focus elsewhere (y ${far.y}): ${JSON.stringify({ closed: farClosed, ...farEscape })}`);
      console.log(`${stem}: ${fails.length ? fails.join('; ') : 'ok'}`);
      problems.push(...fails.map((f) => `${stem}: ${f}`));
    }
  }
}
await browser.close();
console.log(problems.length ? `PROBLEMS\n${problems.join('\n')}` : 'Escape and a click outside close both drop-downs');
process.exit(problems.length ? 1 : 0);
