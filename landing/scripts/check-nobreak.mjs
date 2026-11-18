// The names the required notices give never break across a line (docs/LANDING.md, tasks L21 and L25): "GPL-3.0",
// "MuseScore Studio 4.7.6", "MuseScore Limited" and "Muse Group" ("GPL- / 3.0", "Muse / Group" in Japanese). And (task
// L32) the sizes in the home page's download note never part from the word for "about" ("about / 22 MB", "約 / 51 MB").
// And (task L34) the hyphenated words "sign-up" and "código-fonte" never break at their hyphen ("sign- / up"), nor the
// file name "THIRD-PARTY-NOTICES.txt" ("THIRD-PARTY- / NOTICES.txt" in Japanese, once it breaks by phrase), and the
// second sentence of the back cover's last line ("Phones: not yet.", "手机：暂不支持。") always takes a single line.
// Expects `npm run preview` (port 4321) running in landing/. Run from the repository root:
//   node landing/scripts/check-nobreak.mjs [base url] [locale,locale,...]
// Every language's four pages (the 404 at its built path, `404/`, since `astro preview` does not serve it at a missing
// address) at 1440, 1366 x 657, 1024 x 768 (also with reduced motion), 820, 390 and 360 px; every occurrence on the
// page, measured on its glyphs (Range rects). Exits 1 if one takes two lines, or if a home page shows no download size
// or no closing line. A third argument, "bare", strips the .nowrap spans and the no-break space after the word for
// "about" first: a test of the check itself (it must fail).
import { chromium } from '@playwright/test';

const base = process.argv[2] ?? 'http://localhost:4321';
const locales = (process.argv[3] ?? 'en,pt-br,es,fr,de,ja,zh-cn').split(',');
const bare = process.argv[4] === 'bare';
const pre = (l) => (l === 'en' ? '/' : `/${l}/`);
const PAGES = [
  ['home', ''],
  ['open-source', 'open-source/'],
  ['privacy', 'privacy/'],
  ['404', '404/'],
];
const VIEWPORTS = [
  { name: '1440', viewport: { width: 1440, height: 900 } },
  { name: '1366', viewport: { width: 1366, height: 657 } },
  { name: '1024', viewport: { width: 1024, height: 768 } },
  { name: '1024r', viewport: { width: 1024, height: 768 }, reducedMotion: 'reduce' },
  { name: '820', viewport: { width: 820, height: 1180 }, hasTouch: true },
  { name: '390', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
  { name: '360', viewport: { width: 360, height: 640 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
];

const lines = () => {
  // The download note's approximations in the seven languages: about, cerca de / uns, unos, environ, etwa, 約, 约.
  const NAMES =
    /GPL-3\.0|MuseScore Studio 4\.7\.6|MuseScore Limited|Muse Group|[Ss]ign-up|[Cc]ódigo-fonte|THIRD-PARTY-NOTICES\.txt|(?:\b(?:about|cerca\sde|uns|unos|environ|etwa)|[約约])\s\d+/g;
  const found = [];
  let count = 0;
  let sizes = 0;
  let closing = 0;
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  // A name can sit across text nodes (a span around it, an element inside it): walk the elements' text instead.
  const blocks = new Set();
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const block = node.parentElement?.closest('p, li, dd, dt, h1, h2, h3, a, span.cover__tag, figcaption, td');
    if (block && block.getClientRects().length && !block.closest('[hidden], .sr-only, details:not([open]) > :not(summary)')) blocks.add(block);
  }
  for (const block of blocks) {
    // The text nodes of the block in order, with their offsets in the block's text.
    const nodes = [];
    let text = '';
    const w = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      nodes.push({ n, start: text.length });
      text += n.data;
    }
    const at = (offset) => {
      let i = nodes.length - 1;
      while (i > 0 && nodes[i].start > offset) i--;
      return [nodes[i].n, offset - nodes[i].start];
    };
    for (const m of text.matchAll(NAMES)) {
      count++;
      if (/\d$/.test(m[0]) && !/^(GPL|Muse)/.test(m[0])) sizes++;
      const range = document.createRange();
      range.setStart(...at(m.index));
      range.setEnd(...at(m.index + m[0].length - 1));
      range.setEnd(range.endContainer, range.endOffset + 1);
      const tops = [...range.getClientRects()].filter((r) => r.width > 0.5 && r.height > 1).map((r) => r.top);
      const rows = tops.filter((t, i) => tops.findIndex((u) => Math.abs(u - t) < 4) === i);
      if (rows.length > 1) found.push(`"${m[0]}" on ${rows.length} lines: "${text.trim().slice(0, 60)}"`);
    }
  }
  // The back cover's last line, "Plays on desktop and tablet. Phones: not yet.": its second sentence on one line.
  const close = document.querySelector('.close__compat');
  if (close && close.getClientRects().length) {
    const nodes = [];
    let text = '';
    const w = document.createTreeWalker(close, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      nodes.push({ n, start: text.length });
      text += n.data;
    }
    const at = (offset) => {
      let i = nodes.length - 1;
      while (i > 0 && nodes[i].start > offset) i--;
      return [nodes[i].n, offset - nodes[i].start];
    };
    const stop = text.match(/[.。]\s+(?=\S)/);
    if (stop) {
      closing++;
      const start = stop.index + stop[0].length;
      const end = text.trimEnd().length;
      const range = document.createRange();
      range.setStart(...at(start));
      range.setEnd(...at(end - 1));
      range.setEnd(range.endContainer, range.endOffset + 1);
      const tops = [...range.getClientRects()].filter((r) => r.width > 0.5 && r.height > 1).map((r) => r.top);
      const rows = tops.filter((t, i) => tops.findIndex((u) => Math.abs(u - t) < 4) === i);
      if (rows.length > 1) found.push(`closing "${text.slice(start, end)}" on ${rows.length} lines`);
    }
  }
  return { count, sizes, closing, found };
};

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const problems = [];
for (const vp of VIEWPORTS) {
  const context = await browser.newContext({
    viewport: vp.viewport,
    deviceScaleFactor: vp.deviceScaleFactor ?? 1,
    isMobile: vp.isMobile ?? false,
    hasTouch: vp.hasTouch ?? false,
    reducedMotion: vp.reducedMotion ?? 'no-preference',
  });
  const page = await context.newPage();
  for (const l of locales) {
    for (const [name, path] of PAGES) {
      await page.goto(base + pre(l) + path, { waitUntil: 'networkidle' });
      await page.evaluate(() => document.fonts.ready);
      if (bare)
        await page.evaluate(() => {
          document.querySelectorAll('.nowrap').forEach((n) => n.classList.remove('nowrap'));
          const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
          for (let n = w.nextNode(); n; n = w.nextNode())
            n.data = n.data.replace(/(about|de|uns|unos|environ|etwa|約|约) (\d)/g, '$1 $2');
        });
      const { count, sizes, closing, found } = await page.evaluate(lines);
      const stem = `${l} ${name} ${vp.name}`;
      console.log(`${stem}: ${count} names (${sizes} sizes, ${closing} closing), ${found.length ? found.join('; ') : 'ok'}`);
      if (!count) problems.push(`${stem}: no name found (wrong page?)`);
      if (name === 'home' && sizes < 2) problems.push(`${stem}: ${sizes} download sizes found, expected 2 (the pattern?)`);
      if (name === 'home' && closing !== 1) problems.push(`${stem}: no closing line found (.close__compat?)`);
      problems.push(...found.map((f) => `${stem}: ${f}`));
    }
  }
  await context.close();
}
await browser.close();
console.log(problems.length ? `PROBLEMS\n${problems.join('\n')}` : 'no name breaks across a line');
process.exit(problems.length ? 1 : 0);
