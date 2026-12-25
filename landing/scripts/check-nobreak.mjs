// The names the required notices give never break across a line (docs/LANDING.md, tasks L21 and L25): "GPL-3.0",
// "MuseScore Studio 4.7.6", "MuseScore Limited" and "Muse Group" ("GPL- / 3.0", "Muse / Group" in Japanese). And (task
// L32) the sizes in the home page's download note never part from the word for "about" ("about / 22 MB", "約 / 51 MB").
// And (task L34) the hyphenated words "sign-up" and "código-fonte" never break at their hyphen ("sign- / up"), nor the
// file name "THIRD-PARTY-NOTICES.txt" ("THIRD-PARTY- / NOTICES.txt" in Japanese, once it breaks by phrase), and the
// second sentence of the back cover's last line ("Phones: tested on an iPhone.", "手机：已在 iPhone 上测试。") always takes a single line.
// And (task L36): in Japanese and Chinese that line has no space after the full-width stop ("動きます。 スマホ"), while
// the other languages keep theirs ("tablet. Phones"); in Japanese no line starts with a particle right after a Latin
// word or a number ("Melodraft / も", "Muse Group / とは", "）/ は"); and in French no ":" ";" "?" "!" or "»" starts a
// line (a plain space before it lets it wrap), measured on every French page from 320 to 1440 px in 8 px steps.
// And (task L41): no heading breaks inside a word ("Notensatzprogr / amm"), which a word wider than its column does with
// no error; a long one carries a soft hyphen where it may break.
// And (task L68): "Ko-fi" and the German "US-Dollar" stay whole ("Ko- / fi").
// Expects `npm run preview` (port 4321) running in landing/. Run from the repository root:
//   node landing/scripts/check-nobreak.mjs [base url] [locale,locale,...]
// Every language's five pages and its guides (the 404 at its built path, `404/`, since `astro preview` does not serve it at a missing
// address) at 1440, 1366 x 657, 1024 x 768 (also with reduced motion), 820, 390 and 360 px; every occurrence on the
// page, measured on its glyphs (Range rects). Exits 1 if one takes two lines, or if a home page shows no download size
// or no closing line. A third argument, "bare", strips the .nowrap spans and the no-break space after the word for
// "about" first: a test of the check itself (it must fail).
import { chromium } from '@playwright/test';
import { GUIDE_PAGES } from './guides.mjs';

const base = process.argv[2] ?? 'http://localhost:4321';
const locales = (process.argv[3] ?? 'en,pt-br,es,fr,de,ja,zh-cn').split(',');
const bare = process.argv[4] === 'bare';
const pre = (l) => (l === 'en' ? '/' : `/${l}/`);
const PAGES = [
  ['home', ''],
  ['open-source', 'open-source/'],
  ['privacy', 'privacy/'],
  ['cookie-policy', 'cookie-policy/'],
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

// Side C's answers are closed until asked for, one open at a time: open them all, so each is measured as it is read.
const openAnswers = () =>
  document.querySelectorAll('details[name="faq"]').forEach((answer) => {
    answer.removeAttribute('name');
    answer.open = true;
  });

const lines = () => {
  // The download note's approximations in the seven languages: about, cerca de / uns, unos, environ, etwa, 約, 约.
  const NAMES =
    /GPL-3\.0|MuseScore Studio 4\.7\.6|MuseScore Limited|Muse Group|[Ss]ign-up|[Cc]ódigo-fonte|THIRD-PARTY-NOTICES\.txt|Ko-fi|US-Dollar|(?:\b(?:about|cerca\sde|uns|unos|environ|etwa)|[約约])\s\d+/g;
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
  // A heading's word in two lines without a hyphen. A soft hyphen ends the match, so a break there is no find.
  for (const heading of document.querySelectorAll('h1, h2, h3')) {
    if (heading.closest('[aria-hidden="true"], [hidden], .sr-only') || !heading.getClientRects().length) continue;
    const w = document.createTreeWalker(heading, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      for (const m of n.data.matchAll(/[\p{Script=Latin}\d]{2,}/gu)) {
        // Its first and last letters (the last box of each: the first letter after a soft hyphen also reports the hyphen).
        const top = (i) => {
          const range = document.createRange();
          range.setStart(n, i);
          range.setEnd(n, i + 1);
          return [...range.getClientRects()].at(-1)?.top ?? 0;
        };
        if (Math.abs(top(m.index) - top(m.index + m[0].length - 1)) > 4) found.push(`heading breaks inside "${m[0]}"`);
      }
    }
  }
  // The back cover's last line, "Plays on desktop, tablet and phone. Phones: tested on an iPhone.": its second sentence on one line.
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
    // A full-width stop carries its own space: none after it. A Latin full stop takes one.
    if (/[。！？]\s/.test(text)) found.push(`closing "${text.trim()}" has a space after a full-width stop`);
    else if (!/[。！？]/.test(text) && !/\.\s+\S/.test(text)) found.push(`closing "${text.trim()}" has no space between its sentences`);
    const stop = text.match(/\.\s+(?=\S)|[。！？]\s*(?=\S)/);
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
  // Japanese: a line that starts with a particle (or 、。）」) right after a line that ends in a Latin word or a number.
  if (document.documentElement.lang.startsWith('ja')) {
    const PART = /^[もはがをにでとのへや、。）」]/;
    const seen = new Set();
    for (const el of document.querySelectorAll('p, li, h1, h2, h3, dd, dt, td, th, figcaption, span.track__detail')) {
      if (el.closest('[aria-hidden="true"], [hidden], .sr-only') || !el.getClientRects().length) continue;
      const rows = [];
      const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      const range = document.createRange();
      for (let n = w.nextNode(); n; n = w.nextNode()) {
        // A track's number is decoration in a column of its own, not the line before its words.
        if (n.parentElement.closest('[aria-hidden="true"]')) continue;
        for (let i = 0; i < n.data.length; i++) {
          range.setStart(n, i);
          range.setEnd(n, i + 1);
          const r = range.getClientRects()[0];
          if (!r || !r.width) continue;
          let row = rows.find((o) => Math.abs(o.top - r.top) < 4);
          if (!row) rows.push((row = { top: r.top, t: '' }));
          row.t += n.data[i];
        }
      }
      rows.sort((a, b) => a.top - b.top);
      for (let i = 1; i < rows.length; i++) {
        const prev = rows[i - 1].t.replace(/[\s⁠]+$/, '');
        const cur = rows[i].t.replace(/^[\s⁠]+/, '');
        const hit = `${prev.slice(-14)} / ${cur.slice(0, 8)}`;
        if (/[A-Za-z0-9.)）]$/.test(prev) && PART.test(cur) && !seen.has(hit)) {
          seen.add(hit);
          found.push(`particle starts a line: "${hit}"`);
        }
      }
    }
  }
  return { count, sizes, closing, found };
};

// French: a ":" ";" "?" "!" or "»" on a line below the character before it (a plain space let it wrap). Returns the
// hits and how many of those marks have a plain (breakable) space before them.
const frenchMarks = () => {
  const hits = [];
  let plain = 0;
  const range = document.createRange();
  const blocks = new Set();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const el = n.parentElement;
    if (!el || el.closest('[aria-hidden="true"], script, style, [hidden], .sr-only')) continue;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') continue;
    blocks.add(el.closest('p, li, dd, dt, h1, h2, h3, a, button, label, figcaption, td, th, summary') ?? el);
  }
  for (const block of blocks) {
    // The block's visible characters in order, each with its node and offset, so a mark at the start of a node (after
    // a span) is measured against the character before it in the previous node.
    const chars = [];
    const w = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) for (let i = 0; i < n.data.length; i++) chars.push([n, i]);
    for (let k = 0; k < chars.length; k++) {
      const [n, i] = chars[k];
      if (!/[:;?!»]/.test(n.data[i])) continue;
      range.setStart(n, i);
      range.setEnd(n, i + 1);
      const r = range.getClientRects()[0];
      if (!r || !r.width) continue;
      let j = k - 1;
      while (j >= 0 && /\s/.test(chars[j][0].data[chars[j][1]])) j--;
      if (j < 0) continue;
      if (j < k - 1 && chars.slice(j + 1, k).some(([m, o]) => m.data[o] === ' ')) plain++;
      range.setStart(chars[j][0], chars[j][1]);
      range.setEnd(chars[j][0], chars[j][1] + 1);
      const q = range.getClientRects()[0];
      if (q && r.top - q.top > 4) {
        const t = chars.slice(Math.max(0, j - 18), k + 1).map(([m, o]) => m.data[o]).join('');
        hits.push(t.replace(/\s+/g, ' '));
      }
    }
  }
  return { hits, plain };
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
    for (const [name, path] of [...PAGES, ...GUIDE_PAGES.map((g) => [g.name, g.path])]) {
      await page.goto(base + pre(l) + path, { waitUntil: 'networkidle' });
      await page.evaluate(() => document.fonts.ready);
      await page.evaluate(openAnswers);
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
// French punctuation, swept across widths (a line break lands anywhere): the four pages and the guides, 320 to 1440 px.
if (locales.includes('fr')) {
  const context = await browser.newContext({ viewport: { width: 320, height: 900 }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  for (const [name, path] of [...PAGES, ...GUIDE_PAGES.map((g) => [g.name, g.path])]) {
    await page.setViewportSize({ width: 320, height: 900 });
    await page.goto(base + pre('fr') + path, { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate(openAnswers);
    const seen = new Map();
    let plain = 0;
    for (let width = 320; width <= 1440; width += 8) {
      await page.setViewportSize({ width, height: 900 });
      await page.waitForTimeout(30);
      const r = await page.evaluate(frenchMarks);
      plain = Math.max(plain, r.plain);
      for (const h of r.hits) seen.set(h, [...(seen.get(h) ?? []), width]);
    }
    const stem = `fr ${name} 320-1440`;
    const hits = [...seen].map(([h, ws]) => `"${h}" starts a line at ${ws.slice(0, 6).join(', ')}${ws.length > 6 ? ` … (${ws.length} widths)` : ''}`);
    console.log(`${stem}: ${plain} marks after a plain space, ${hits.length ? hits.join('; ') : 'ok'}`);
    if (plain) problems.push(`${stem}: ${plain} of : ; ? ! » after a plain (breakable) space`);
    problems.push(...hits.map((h) => `${stem}: ${h}`));
  }
  await context.close();
}
await browser.close();
console.log(problems.length ? `PROBLEMS\n${problems.join('\n')}` : 'no name breaks across a line');
process.exit(problems.length ? 1 : 0);
