// Checks the required notices of docs/LANDING.md ("Regras fixas") in the built site in dist/, in every language:
//   1. free and open source, no sign-up, no paid plan;
//   2. built from MuseScore Studio 4.7.6 under the GPL-3.0, and Melodraft is GPL-3.0 too;
//   3. an independent project, not affiliated with or endorsed by Muse Group;
//   4. the complete source code, in the project's repository on GitHub (PUBLIC_SOURCE_URL);
//   5. "MuseScore" only in text (not in a title, not in an image), and whose trademark it is.
// The home page and the open-source page must carry all five; the footer of every page too. Both also carry the
// line on what the browser leaves out (Muse Sounds, VST, Muse Hub, the accounts: user decision of 2026-11-15).
// The guide pages (task L40) carry them in the footer, link the app, and name MuseScore in no title, heading or address.
// The support (tasks L67 and L68) is a Pix on the Portuguese (Brazil) page, its code the one of src/support.ts, with a right
// checksum, and the QR printed beside it reading back as that code; in the other six it is Ko-fi, a plain link in a new tab
// with nothing loaded from there. Never the two together: a page with the other's way fails.
// Run after `npm run build`, with the same PUBLIC_APP_URL and PUBLIC_SOURCE_URL: `npm run check:notices`.
// With --online it also asks for the source address and the license page and expects 200.
import { readFileSync, existsSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';
import jsqr from 'jsqr';

// The dictionaries are TypeScript with extensionless imports: Node strips the types, this adds the extension.
registerHooks({
  resolve(specifier, context, next) {
    try {
      return next(specifier, context);
    } catch (error) {
      if (specifier.startsWith('.') && !specifier.endsWith('.ts')) return next(`${specifier}.ts`, context);
      throw error;
    }
  },
});
const { t, GUIDE_KEYS, LOCALES, localePath } = await import('../src/i18n/index.ts');

const APP_URL = (process.env.PUBLIC_APP_URL || 'https://app.melodraft.com').replace(/\/+$/, '');
const SOURCE_URL = (process.env.PUBLIC_SOURCE_URL || 'https://github.com/maxueljunior/MelodraftScore').replace(/\/+$/, '');
const GPL_URL = 'https://www.gnu.org/licenses/gpl-3.0.html';
const { CONTACT_NAME, CONTACT_EMAIL } = await import('../src/contact.ts');
const { COOKIES_UPDATED, PRIVACY_UPDATED } = await import('../src/cookies.ts');

const { KOFI_URL, PIX_CODE, PIX_KEY, PIX_QR, SUPPORT, supportId } = await import('../src/support.ts');

// The option of the app that sends the file after "Bad", as the app writes it: the privacy page names it (task L66).
const { CONVERT_TEXTS } = await import('../../leve/src/convertTexts.ts');
const SEND_FILE_TOO = Object.fromEntries(LOCALES.map((locale) => [locale, CONVERT_TEXTS[locale.slice(0, 2)].sendFileToo]));

const dist = fileURLToPath(new URL('../dist/', import.meta.url));
if (!existsSync(dist)) {
  console.error('dist/ not found: run `npm run build` first.');
  process.exit(1);
}

const problems = [];
const decode = (s) =>
  s
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&');
const norm = (s) => s.replace(/\s+/g, ' ').trim();

function load(path) {
  const file = dist + path.replace(/^\//, '') + 'index.html';
  const html = readFileSync(file, 'utf8');
  const body = html.replace(/<head>[\s\S]*?<\/head>/i, '').replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, '');
  return {
    html,
    // A <span> is inline (the unbreakable "GPL-3.0" and "MuseScore Studio 4.7.6"): it leaves no space behind.
    text: norm(decode(body.replace(/<\/?span\b[^>]*>/gi, '').replace(/<[^>]+>/g, ' '))),
    hrefs: [...html.matchAll(/<a\b[^>]*\bhref="([^"]*)"/gi)].map((m) => decode(m[1])),
    title: decode((html.match(/<title>([^<]*)<\/title>/i) || [])[1] || ''),
    images: [...html.matchAll(/<(?:img|source)\b[^>]*\b(?:src|srcset)="([^"]*)"/gi)].map((m) => m[1]),
  };
}

function expect(where, point, page, strings, hrefs = []) {
  for (const s of strings) if (!page.text.includes(norm(s))) problems.push(`${where}, point ${point}: missing "${s}"`);
  for (const h of hrefs) if (!page.hrefs.includes(h)) problems.push(`${where}, point ${point}: no link to ${h}`);
}

/** The checksum a Pix code ends with: CRC-16/CCITT-FALSE of all that comes before it. */
function pixChecksum(code) {
  let crc = 0xffff;
  for (const char of code.slice(0, -4)) {
    crc ^= char.charCodeAt(0) << 8;
    for (let i = 0; i < 8; i++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

/** What a phone reads in the QR: the page's path drawn 4 pixels a module on white, with the quiet zone the slip gives it. */
function readQr(path) {
  const [scale, quiet] = [4, 4];
  const side = (PIX_QR.size + 2 * quiet) * scale;
  const pixels = new Uint8ClampedArray(side * side * 4).fill(255);
  let x = 0;
  let y = 0;
  for (const [, command, a, , b] of path.matchAll(/([Mmh])(-?[\d.]+)( (-?[\d.]+))?/g)) {
    if (command === 'M') [x, y] = [Number(a), Math.floor(Number(b))];
    else if (command === 'm') x += Number(a);
    else {
      for (let py = (y + quiet) * scale; py < (y + quiet + 1) * scale; py++)
        for (let px = (x + quiet) * scale; px < (x + quiet + Number(a)) * scale; px++) pixels.fill(0, (py * side + px) * 4, (py * side + px) * 4 + 3);
      x += Number(a);
    }
  }
  return (jsqr.default ?? jsqr)(pixels, side, side)?.data;
}

const seen = { pix: 0, kofi: 0, home: 0, openSource: 0, guides: 0, footer: 0 };
for (const locale of LOCALES) {
  const d = t(locale);
  const footer = (where, page) => {
    expect(where + ' footer', 1, page, [d.footer.free]);
    expect(where + ' footer', 2, page, [d.footer.origin], [GPL_URL]);
    expect(where + ' footer', 3, page, [d.footer.affiliation]);
    expect(where + ' footer', 4, page, [], [SOURCE_URL]);
    expect(where + ' footer', 5, page, [d.footer.trademark]);
    seen.footer++;
  };
  const noNameInTitleOrImages = (where, page) => {
    if (/musescore/i.test(page.title)) problems.push(`${where}, point 5: "MuseScore" in the title "${page.title}"`);
    for (const src of page.images)
      if (/musescore/i.test(src)) problems.push(`${where}, point 5: an image named after MuseScore (${src})`);
  };

  // The home page: the liner notes say all five, with the source link and the way to the open-source page.
  {
    const where = localePath(locale, 'home');
    const page = load(where);
    const [audience, origin, free, independent] = d.home.notes.body;
    void audience;
    expect(where, 1, page, [free]);
    expect(where, 2, page, [origin]);
    expect(where, 3, page, [independent]);
    expect(where, 4, page, [d.home.notes.source], [SOURCE_URL, localePath(locale, 'openSource')]);
    expect(where, 5, page, [d.home.notes.trademark]);
    expect(where, 'not in the browser', page, [d.home.notes.absent]);
    noNameInTitleOrImages(where, page);
    footer(where, page);
    seen.home++;

    const support = SUPPORT[locale];
    const link = `${where}#${supportId(locale)}`;
    const pix = locale === 'pt-br';
    expect(where, 'support', page, [support.heading, support.lead, support.body], [link]);
    for (const cost of support.costs) expect(where, 'support', page, [cost.title, cost.detail]);
    if (!page.html.includes(`id="${supportId(locale)}"`)) problems.push(`${where}, support: nothing at #${supportId(locale)}`);
    for (const other of ['openSource', 'privacy', 'cookies'])
      if (!load(localePath(locale, other)).hrefs.includes(link)) problems.push(`${localePath(locale, other)}: no link to ${link}`);
    // What the reasons may not say, in any language: that something will never come, or lasts for ever.
    const always = JSON.stringify(support).match(/\bnunca\b|para sempre|para siempre|\bnever\b|\bforever\b|jamais|\bnie(mals)?\b|für immer|toujours|永遠|永远|永久|ずっと|決して|绝不/i);
    if (always) problems.push(`${where}, support: it promises "${always[0]}"`);
    if (pix) {
      expect(where, 'support', page, [support.pix.payee, PIX_KEY, PIX_CODE]);
      if (pixChecksum(PIX_CODE) !== PIX_CODE.slice(-4)) problems.push(`${where}, support: the Pix code's checksum is ${pixChecksum(PIX_CODE)}`);
      const read = readQr(page.html.match(/<svg class="pix__qr[\s\S]*?\bd="([^"]+)"/)?.[1] ?? '');
      if (read !== PIX_CODE) problems.push(`${where}, support: the QR reads "${read}"`);
      if (/ko-?fi/i.test(page.html)) problems.push(`${where}: Ko-fi, which Portuguese (Brazil) does not have`);
      seen.pix++;
    } else {
      expect(where, 'support', page, Object.values(support.kofi), [KOFI_URL]);
      const anchors = [...page.html.matchAll(/<a\b[^>]*ko-fi\.com[^>]*>/gi)].map((m) => m[0]);
      if (anchors.length !== 1 || !/target="_blank"/.test(anchors[0]) || !/rel="noopener"/.test(anchors[0]))
        problems.push(`${where}, support: expected one link to Ko-fi, in a new tab with rel="noopener", found ${anchors.length}: ${anchors.join(' ')}`);
      if (/(?:src|srcset|action|data)="[^"]*ko-?fi|url\([^)]*ko-?fi/i.test(page.html)) problems.push(`${where}: something loaded from Ko-fi`);
      if (/data-pix|class="pix|\bPix\b/.test(page.html) || page.html.includes(PIX_CODE)) problems.push(`${where}: the Pix, which only Portuguese (Brazil) has`);
      seen.kofi++;
    }
  }

  // The open-source page: one entry per point.
  {
    const where = localePath(locale, 'openSource');
    const page = load(where);
    const os = d.openSource;
    expect(where, 1, page, [os.lead, ...os.free.body]);
    expect(where, 2, page, [...os.origin.body, os.license], [GPL_URL]);
    expect(where, 3, page, os.independent.body);
    expect(where, 4, page, [os.source.body, os.source.link], [SOURCE_URL]);
    expect(where, 5, page, os.names.body);
    expect(where, 'not in the browser', page, [os.origin.absent]);
    noNameInTitleOrImages(where, page);
    footer(where, page);
    seen.openSource++;
  }

  // The privacy page carries the notices in its footer, says who answers for the website and how to write, what Convert
  // file sends (with the option's name as the app shows it), and its date.
  {
    const where = localePath(locale, 'privacy');
    const page = load(where);
    noNameInTitleOrImages(where, page);
    footer(where, page);
    expect(where + ' contact', '-', page, [d.privacy.contact.body, CONTACT_NAME, CONTACT_EMAIL], [`mailto:${CONTACT_EMAIL}`]);
    expect(where + ' convert', '-', page, [...d.privacy.convert.body, SEND_FILE_TOO[locale]]);
    expect(where + ' support', '-', page, [d.privacy.support.heading, ...d.privacy.support.body, d.privacy.support.kofi]);
    // The app's events about the support (docs/LEVE-REGISTRO.md, L39 and L39b), printed in a build with Analytics.
    for (const event of ['support_open', 'support_copy', 'support_kofi', 'vitrine_open']) if (!d.privacy.analytics.body.join(' ').includes(event)) problems.push(`${where}, support: the event ${event} is not told`);
    if (!page.html.includes(`<time datetime="${PRIVACY_UPDATED}"`)) problems.push(`${where}: no date of the last update`);
  }

  // The cookie policy: the footer, who answers for it, its date, and what the app keeps. The footer of every page and
  // the privacy page lead to it.
  {
    const where = localePath(locale, 'cookies');
    const page = load(where);
    noNameInTitleOrImages(where, page);
    footer(where, page);
    expect(where + ' contact', '-', page, [d.cookies.contact, CONTACT_NAME, CONTACT_EMAIL], [`mailto:${CONTACT_EMAIL}`]);
    expect(where, '-', page, [d.cookies.app.body, ...d.cookies.app.items, d.cookies.remove.app], [localePath(locale, 'privacy')]);
    if (!page.html.includes(`<time datetime="${COOKIES_UPDATED}"`)) problems.push(`${where}: no date of the last update`);
    for (const from of ['home', 'openSource', 'privacy'])
      if (!load(localePath(locale, from)).hrefs.includes(where)) problems.push(`${localePath(locale, from)}: no link to ${where}`);
  }

  // The guide pages: their whole text, the footer, the way to the app.
  for (const guide of GUIDE_KEYS) {
    const where = localePath(locale, guide);
    const page = load(where);
    const g = d.guides.pages[guide];
    noNameInTitleOrImages(where, page);
    footer(where, page);
    expect(where, '-', page, [g.heading, g.lead, g.figure.caption, g.question.q, g.question.a], [APP_URL]);
    for (const entry of g.entries) expect(where, '-', page, [entry.heading, ...(entry.steps ?? []), ...(entry.body ?? [])]);
    if (/musescore/i.test([where, g.heading, g.link, g.question.q, ...g.entries.map((e) => e.heading)].join())) problems.push(`${where}, point 5: "MuseScore" in the address, a heading or the link`);
    // Not an orphan: the home page and this page's own footer list it.
    for (const from of ['home', guide])
      if (!load(localePath(locale, from)).hrefs.includes(where)) problems.push(`${localePath(locale, from)}: no link to ${where}`);
    seen.guides++;
  }

  // The 404 page too, with its two ways on: the home page and the app.
  {
    const where = `/${locale === 'en' ? '' : locale + '/'}404/`;
    const page = load(where);
    noNameInTitleOrImages(where, page);
    footer(where, page);
    expect(where, '-', page, [d.notFound.heading, d.notFound.ways.home], [localePath(locale, 'home'), APP_URL]);
  }
}

if (process.argv.includes('--online')) {
  for (const url of [SOURCE_URL, GPL_URL]) {
    try {
      // gnu.org answers 403 to Node's default client name and to a bare browser one; a plain client name passes.
      const headers = { 'user-agent': 'curl/8.0', accept: '*/*' };
      const res = await fetch(url, { method: 'HEAD', redirect: 'follow', headers });
      console.log(`${res.status} ${url}`);
      if (res.status !== 200) problems.push(`${url} answered ${res.status}`);
    } catch (error) {
      problems.push(`${url} did not answer (${error.cause?.code || error.message})`);
    }
  }
}

if (problems.length) {
  console.error(`${problems.length} problem(s):\n${problems.join('\n')}`);
  process.exit(1);
}
console.log(
  `notices OK: the five points on ${seen.home} home pages and ${seen.openSource} open-source pages, ${seen.guides} guide pages, ` +
    `and in the footer of ${seen.footer} pages; the support by Pix on ${seen.pix} home page, its QR read back, and on Ko-fi on ${seen.kofi} (source link: ${SOURCE_URL})`,
);
