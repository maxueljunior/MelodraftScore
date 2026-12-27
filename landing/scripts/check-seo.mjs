// Checks the SEO of the built site in dist/: title, description, canonical, reciprocal hreflang,
// Open Graph, JSON-LD (the home page a WebApplication whose url is the app, with its publisher and screenshot, and a
// VideoObject for the cover's clip, whose files are in dist/; the other pages a WebPage about it, and the guide pages
// the question they answer, as a FAQPage),
// robots.txt and sitemap; Melodraft's own profiles (the publisher's sameAs, the footer of every page, llms.txt); and the 404 page of each language (noindex, no canonical, no
// hreflang, not in the sitemap). Run after `npm run build`: `npm run check:seo`. Another build: `--dist <dir>`
// (check-consent.mjs runs it on its builds with and without the test Analytics ID).
// The privacy page's description follows its version: it names Google Analytics (the cookies to accept) only in a build
// with PUBLIC_GA_ID, and without it is no longer than the home and open-source descriptions of its language. The cookie
// policy's description follows its version too (the texts of src/i18n), and every page links the policy.
// No page carries an HTML comment: notes for whoever works on the page go in {/* */}, which stays in the source.
// The IndexNow key file (scripts/indexnow.mjs) is at the root, and out of the sitemap like every text file.
// Exits with 1 and lists every problem when something is wrong.
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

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
const { t } = await import('../src/i18n/index.ts');
const { keysIn } = await import('./indexnow.mjs');

const LOCALES = ['en', 'pt-br', 'es', 'fr', 'de', 'ja', 'zh-cn'];
const DEFAULT_LOCALE = 'en';
const LANG_TAGS = { en: 'en', 'pt-br': 'pt-BR', es: 'es', fr: 'fr', de: 'de', ja: 'ja', 'zh-cn': 'zh-CN' };
const PAGES = ['', 'open-source', 'privacy', 'cookie-policy'];
// The guide pages (tasks L40 and L41).
const GUIDES = [
  'pdf-photo-to-sheet-music',
  'audio-to-sheet-music',
  'write-sheet-music-online',
  'open-mscz-file',
  'sheet-music-editor-chromebook',
  'sheet-music-editor-ipad-tablet',
  'export-sheet-music-pdf-midi-mp3',
  'musicxml-to-editable-score',
];

const site = (process.env.SITE_URL || 'https://melodraft.com').replace(/\/+$/, '') + '/';
const appUrl = (process.env.PUBLIC_APP_URL || 'https://app.melodraft.com').replace(/\/+$/, '');
const sourceUrl = (process.env.PUBLIC_SOURCE_URL || 'https://github.com/maxueljunior/MelodraftScore').replace(/\/+$/, '');
// Melodraft's own profiles, as src/config.ts (SOCIAL) has them: written out here so a wrong address there is caught.
const SOCIAL = [
  'https://www.instagram.com/melodraftapp/',
  'https://www.tiktok.com/@melodraftapp',
  'https://www.youtube.com/@melodraftapp',
];
const distArg = process.argv.indexOf('--dist');
const dist =
  distArg > 0 ? resolve(process.argv[distArg + 1]) + sep : fileURLToPath(new URL('../dist/', import.meta.url));
const problems = [];
const fail = (where, msg) => problems.push(`${where}: ${msg}`);

const decode = (s) =>
  s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const attrs = (tag) => Object.fromEntries([...tag.matchAll(/([\w:-]+)="([^"]*)"/g)].map((m) => [m[1], decode(m[2])]));
const tags = (html, name) => [...html.matchAll(new RegExp(`<${name}\\b[^>]*>`, 'gi'))].map((m) => attrs(m[0]));
const pathOf = (locale, page) => '/' + [locale === DEFAULT_LOCALE ? '' : locale, page].filter(Boolean).map((p) => p + '/').join('');
const abs = (path) => new URL(path, site).href;

// The file in dist/ a site-absolute address is served from, or null (another site, or no such file).
function fileOf(url) {
  if (typeof url !== 'string' || !url.startsWith(site)) return null;
  const file = join(dist, decodeURIComponent(new URL(url).pathname));
  return existsSync(file) && statSync(file).isFile() ? file : null;
}
const imageFile = (url) => (/\.(webp|png|jpe?g|svg)$/i.test(url ?? '') ? fileOf(url) : null);

// The length of an MP4 in seconds, from its movie header (mvhd).
function mp4Seconds(file) {
  const data = readFileSync(file);
  const at = data.indexOf('mvhd', 0, 'latin1') + 4;
  if (at < 4) return NaN;
  return data[at] === 1
    ? Number(data.readBigUInt64BE(at + 24)) / data.readUInt32BE(at + 20)
    : data.readUInt32BE(at + 16) / data.readUInt32BE(at + 12);
}

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

if (!existsSync(dist)) {
  console.error('dist/ not found: run `npm run build` first.');
  process.exit(1);
}

// 1. Exactly the expected pages exist.
const expected = new Map(); // canonical URL -> { locale, page }
for (const page of [...PAGES, ...GUIDES]) for (const locale of LOCALES) expected.set(abs(pathOf(locale, page)), { locale, page });

// The 404 page of each language: the server sends it for addresses it has no file for (scripts/pages.mjs).
const notFound = new Map(LOCALES.map((l) => [abs(pathOf(l, '404')), l])); // its file's URL -> locale
const notFoundSeen = new Set();
const titlesSeen = new Map();

const htmlFiles = walk(dist).filter((f) => f.endsWith('.html'));
const pages = new Map(); // canonical URL -> parsed page
for (const file of htmlFiles) {
  const rel = relative(dist, file).split(sep).join('/');
  const url = abs('/' + rel.replace(/index\.html$/, ''));
  const source = readFileSync(file, 'utf8');
  if (source.includes('<!--')) fail(rel, `an HTML comment is published: ${source.match(/<!--[^]{0,60}/)[0]}`);
  const footerLinks = tags(source.split('<footer')[1] ?? '', 'a').map((a) => a.href);
  for (const profile of SOCIAL) if (!footerLinks.includes(profile)) fail(rel, `the footer does not link ${profile}`);
  if (notFound.has(url)) {
    const html = readFileSync(file, 'utf8');
    const locale = notFound.get(url);
    notFoundSeen.add(url);
    const lang = (html.match(/<html\b[^>]*\blang="([^"]*)"/i) || [])[1];
    if (lang !== LANG_TAGS[locale]) fail(rel, `<html lang> is "${lang}", expected "${LANG_TAGS[locale]}"`);
    const title = decode((html.match(/<title>([^<]*)<\/title>/i) || [])[1] || '').trim();
    if (!title) fail(rel, 'no <title>');
    if (titlesSeen.has(title)) fail(rel, `same title as ${titlesSeen.get(title)}`);
    titlesSeen.set(title, rel);
    const metas = tags(html, 'meta');
    if (!metas.some((m) => m.name === 'robots' && /noindex/i.test(m.content || ''))) fail(rel, 'the 404 page is not noindex');
    if (!metas.some((m) => m.name === 'description' && m.content?.trim())) fail(rel, 'no meta description');
    if (metas.some((m) => m.property === 'og:url')) fail(rel, 'the 404 page has an og:url');
    const links = tags(html, 'link');
    if (links.some((l) => l.rel === 'canonical')) fail(rel, 'the 404 page has a canonical');
    if (links.some((l) => l.rel === 'alternate' && l.hreflang)) fail(rel, 'the 404 page has hreflang alternates');
    // Every link and asset is site-absolute: the page is sent at any address, at any depth.
    for (const m of html.matchAll(/\b(?:href|src|srcset)="([^"]*)"/g)) {
      if (!/^(\/|https?:|mailto:|#)/.test(m[1])) fail(rel, `relative link "${m[1]}" breaks when the page is sent at another address`);
    }
    continue;
  }
  if (!expected.has(url)) {
    fail(rel, `unexpected page (${url})`);
    continue;
  }
  const html = readFileSync(file, 'utf8');
  const { locale, page } = expected.get(url);
  const where = rel;

  const lang = (html.match(/<html\b[^>]*\blang="([^"]*)"/i) || [])[1];
  if (lang !== LANG_TAGS[locale]) fail(where, `<html lang> is "${lang}", expected "${LANG_TAGS[locale]}"`);

  const titles = [...html.matchAll(/<title>([^<]*)<\/title>/gi)].map((m) => decode(m[1]).trim());
  if (titles.length !== 1 || !titles[0]) fail(where, `expected one non-empty <title>, found ${titles.length}`);
  else if ([...titles[0]].length > 60) fail(where, `title longer than 60 characters: "${titles[0]}"`);

  const metas = tags(html, 'meta');
  const metaBy = (key, value) => metas.filter((m) => m[key] === value).map((m) => m.content);
  const descriptions = metaBy('name', 'description');
  if (descriptions.length !== 1 || !descriptions[0]?.trim()) fail(where, 'expected one non-empty meta description');
  else if ([...descriptions[0]].length > 170) fail(where, `description longer than 170 characters`);

  if (metas.some((m) => m.name === 'robots' && /noindex/i.test(m.content || ''))) fail(where, 'page is marked noindex');

  const links = tags(html, 'link');
  const canonicals = links.filter((l) => l.rel === 'canonical').map((l) => l.href);
  if (canonicals.length !== 1 || canonicals[0] !== url) fail(where, `canonical is ${JSON.stringify(canonicals)}, expected ${url}`);

  const alternates = links.filter((l) => l.rel === 'alternate' && l.hreflang);
  const hreflang = new Map();
  for (const a of alternates) {
    if (hreflang.has(a.hreflang)) fail(where, `duplicate hreflang "${a.hreflang}"`);
    hreflang.set(a.hreflang, a.href);
  }

  const ogUrl = metaBy('property', 'og:url');
  if (ogUrl.length !== 1 || ogUrl[0] !== url) fail(where, `og:url is ${JSON.stringify(ogUrl)}, expected ${url}`);
  for (const p of ['og:title', 'og:description', 'og:type', 'og:locale', 'og:site_name']) {
    if (metaBy('property', p).length !== 1) fail(where, `expected one ${p}`);
  }
  if (metaBy('property', 'og:title')[0] !== titles[0]) fail(where, 'og:title differs from <title>');
  if (metaBy('property', 'og:description')[0] !== descriptions[0]) fail(where, 'og:description differs from the description');

  const ldBlocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/gi)];
  if (ldBlocks.length !== 1) fail(where, `expected one JSON-LD block, found ${ldBlocks.length}`);
  else {
    try {
      const parsed = JSON.parse(ldBlocks[0][1]);
      // The home page holds a graph: the app, and the page's own questions and answers (Side C).
      const graph = parsed['@graph'] ?? [parsed];
      const ld = graph.find((node) => node['@type'] === 'WebApplication') ?? graph[0];
      if (ld.inLanguage !== LANG_TAGS[locale]) fail(where, `JSON-LD inLanguage is ${ld.inLanguage}`);
      if (page === '') {
        // The home page describes the app, and the app's address is where it runs.
        if (ld['@type'] !== 'WebApplication') fail(where, `JSON-LD @type is ${ld['@type']}, expected WebApplication`);
        if (ld.sameAs !== sourceUrl) fail(where, `JSON-LD sameAs is ${ld.sameAs}, expected the source code (${sourceUrl})`);
        if (!Array.isArray(ld.featureList) || !ld.featureList.length) fail(where, 'JSON-LD WebApplication has no featureList');
        // The publisher: the project itself, at the landing's root, with a logo that is there.
        const org = ld.publisher;
        if (org?.['@type'] !== 'Organization' || org.name !== 'Melodraft' || org.url !== site)
          fail(where, `JSON-LD publisher is ${JSON.stringify(org)}, expected the Organization Melodraft at ${site}`);
        else {
          if (!imageFile(org.logo)) fail(where, `JSON-LD publisher logo not in dist/: ${org.logo}`);
          if (JSON.stringify(org.sameAs) !== JSON.stringify(SOCIAL)) fail(where, `JSON-LD publisher sameAs is ${JSON.stringify(org.sameAs)}, expected ${SOCIAL}`);
          if (!org['@id'] || ld.author?.['@id'] !== org['@id']) fail(where, 'JSON-LD author is not the publisher');
        }
        if (!imageFile(ld.screenshot)) fail(where, `JSON-LD screenshot not in dist/: ${ld.screenshot}`);
        // No ratings: there are no real ones.
        if (/"(aggregateRating|review)"/.test(ldBlocks[0][1])) fail(where, 'JSON-LD has ratings or reviews');
        // The VideoObject is the clip the page plays, in the words of the video's own label.
        const clip = graph.find((node) => node['@type'] === 'VideoObject');
        if (!clip) fail(where, 'no VideoObject in the JSON-LD');
        else {
          const label = tags(html, 'video')[0]?.['aria-label'];
          if (!label || clip.description !== label) fail(where, 'VideoObject description is not the label of the video');
          if (!clip.name || !label?.startsWith(clip.name)) fail(where, `VideoObject name is not from the label: "${clip.name}"`);
          if (!imageFile(clip.thumbnailUrl)) fail(where, `VideoObject thumbnailUrl not in dist/: ${clip.thumbnailUrl}`);
          if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(Z|[+-]\d\d:\d\d)$/.test(clip.uploadDate ?? '') || Number.isNaN(Date.parse(clip.uploadDate)))
            fail(where, `VideoObject uploadDate is not a date with time and zone: ${clip.uploadDate}`);
          const clipFile = /\.mp4$/.test(clip.contentUrl ?? '') ? fileOf(clip.contentUrl) : null;
          if (!clipFile) fail(where, `VideoObject contentUrl not in dist/: ${clip.contentUrl}`);
          else {
            if (!tags(html, 'source').some((s) => s.src && abs(s.src) === clip.contentUrl))
              fail(where, 'VideoObject contentUrl is not a file the page plays');
            const seconds = Number((clip.duration?.match(/^PT([\d.]+)S$/) || [])[1]);
            const real = mp4Seconds(clipFile);
            if (!(Math.abs(seconds - real) < 0.05)) fail(where, `VideoObject duration is ${clip.duration}, the file has ${real} s`);
          }
        }
      }
      if (page === '' || GUIDES.includes(page)) {
        // The FAQPage says only what the page shows: every question and answer is in the visible text, word for word.
        const faq = graph.find((node) => node['@type'] === 'FAQPage');
        if (!faq) fail(where, 'no FAQPage in the JSON-LD');
        else {
          if (faq.inLanguage !== LANG_TAGS[locale]) fail(where, `FAQPage inLanguage is ${faq.inLanguage}`);
          if (faq.url !== url) fail(where, `FAQPage url is ${faq.url}, expected the page (${url})`);
          const visible = decode(html.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<[^>]+>/g, ''));
          if (!faq.mainEntity?.length) fail(where, 'the FAQPage has no questions');
          for (const q of faq.mainEntity ?? []) {
            if (!visible.includes(q.name)) fail(where, `FAQPage question not on the page: "${q.name}"`);
            if (!visible.includes(q.acceptedAnswer?.text)) fail(where, `FAQPage answer not on the page: "${q.acceptedAnswer?.text}"`);
          }
        }
      }
      if (page === '') {
        if (ld.url !== appUrl) fail(where, `JSON-LD url is ${ld.url}, expected the app (${appUrl})`);
        if (ld.offers?.price !== '0') fail(where, 'JSON-LD offers.price is not "0"');
        if (!/gpl-3\.0/i.test(ld.license || '')) fail(where, 'JSON-LD license is not the GPL-3.0');
      } else {
        // The other pages are pages about the app, not another copy of it.
        if (ld['@type'] !== 'WebPage') fail(where, `JSON-LD @type is ${ld['@type']}, expected WebPage`);
        if (ld.url !== url) fail(where, `JSON-LD url is ${ld.url}, expected the page (${url})`);
        if (ld.name !== titles[0]) fail(where, 'JSON-LD name differs from <title>');
        if (ld.about?.['@type'] !== 'WebApplication' || ld.about?.url !== appUrl || ld.about?.name !== 'Melodraft')
          fail(where, `JSON-LD about is ${JSON.stringify(ld.about)}, expected the app`);
      }
    } catch (e) {
      fail(where, `JSON-LD does not parse: ${e.message}`);
    }
  }

  // A build with PUBLIC_GA_ID has the cookie banner on every page.
  const banner = /\bdata-consent\b/.test(html);
  const hrefs = tags(html, 'a').map((a) => a.href);
  pages.set(url, { where, locale, page, title: titles[0], description: descriptions[0], hreflang, banner, hrefs });
}

for (const url of expected.keys()) if (!pages.has(url)) fail(url, 'page missing from dist/');
for (const url of notFound.keys()) if (!notFoundSeen.has(url)) fail(url, '404 page missing from dist/');
for (const p of pages.values()) if (titlesSeen.has(p.title)) fail(p.where, `same title as ${titlesSeen.get(p.title)}`);

// 2. hreflang: the seven languages plus x-default, each pointing to the same page in that language, and reciprocal.
for (const [url, p] of pages) {
  const { page } = expected.get(url);
  const want = new Map(LOCALES.map((l) => [LANG_TAGS[l], abs(pathOf(l, page))]));
  want.set('x-default', abs(pathOf(DEFAULT_LOCALE, page)));
  for (const [tag, href] of want) {
    if (p.hreflang.get(tag) !== href) fail(p.where, `hreflang "${tag}" is ${p.hreflang.get(tag)}, expected ${href}`);
  }
  for (const tag of p.hreflang.keys()) if (!want.has(tag)) fail(p.where, `unexpected hreflang "${tag}"`);
  if (p.hreflang.get(LANG_TAGS[p.locale]) !== url) fail(p.where, 'hreflang does not include the page itself');
  for (const [tag, href] of p.hreflang) {
    if (tag === 'x-default') continue;
    const target = pages.get(href);
    if (!target) fail(p.where, `hreflang "${tag}" points to a page that does not exist: ${href}`);
    else if (target.hreflang.get(LANG_TAGS[p.locale]) !== url) fail(p.where, `hreflang "${tag}" is not reciprocal (${href})`);
  }
}

// 3. Titles and descriptions are unique.
for (const key of ['title', 'description']) {
  const seen = new Map();
  for (const p of pages.values()) {
    if (seen.has(p[key])) fail(p.where, `same ${key} as ${seen.get(p[key])}`);
    else seen.set(p[key], p.where);
  }
}

// 3b. The privacy page's description says what its version says: accepting Google Analytics cookies only with the ID.
const builtWithAnalytics = [...pages.values()].some((p) => p.banner);
for (const p of pages.values()) {
  if (p.banner !== builtWithAnalytics) fail(p.where, `the cookie banner is ${p.banner ? '' : 'not '}on this page, unlike others`);
  const policy = pathOf(p.locale, 'cookie-policy');
  if (p.page !== 'cookie-policy' && !p.hrefs.includes(policy)) fail(p.where, `no link to the cookie policy (${policy})`);
  if (p.page === 'cookie-policy') {
    const texts = t(p.locale).cookies;
    const want = builtWithAnalytics ? texts.description : texts.descriptionNone;
    if (p.description !== want) fail(p.where, `the description is not the one for this build: "${p.description}"`);
  }
  if (p.page !== 'privacy') continue;
  const namesAnalytics = /Google/.test(p.description);
  if (builtWithAnalytics && !namesAnalytics) fail(p.where, 'built with PUBLIC_GA_ID, but the description does not name Google Analytics');
  if (!builtWithAnalytics && namesAnalytics)
    fail(p.where, `built without PUBLIC_GA_ID, but the description names Google Analytics: "${p.description}"`);
  const length = [...p.description].length;
  const others = [...pages.values()].filter((o) => o.locale === p.locale && o.page !== 'privacy');
  const longest = Math.max(...others.map((o) => [...o.description].length));
  if (!builtWithAnalytics && length > longest)
    fail(p.where, `the description (${length} characters) is longer than the other pages' of its language (${longest})`);
}

// 4. robots.txt allows everything and names the sitemap.
const robotsPath = join(dist, 'robots.txt');
const sitemapIndexUrl = abs('/sitemap-index.xml');
if (!existsSync(robotsPath)) fail('robots.txt', 'missing');
else {
  const robots = readFileSync(robotsPath, 'utf8');
  if (/^\s*Disallow:\s*\/\s*$/im.test(robots)) fail('robots.txt', 'disallows the whole site');
  if (!robots.includes(`Sitemap: ${sitemapIndexUrl}`)) fail('robots.txt', `does not name ${sitemapIndexUrl}`);
}

// 4b. llms.txt: plain text, names the app, the license and every language's home page.
const llmsPath = join(dist, 'llms.txt');
if (!existsSync(llmsPath)) fail('llms.txt', 'missing');
else {
  const llms = readFileSync(llmsPath, 'utf8');
  if (!llms.startsWith('# Melodraft')) fail('llms.txt', 'does not start with "# Melodraft"');
  if (!llms.includes(appUrl)) fail('llms.txt', `does not link the app (${appUrl})`);
  if (!llms.includes(`](${sourceUrl})`)) fail('llms.txt', `does not link the source code (${sourceUrl})`);
  if (!/GPL-3\.0/.test(llms) || !llms.includes('Muse Group')) fail('llms.txt', 'does not say the license and the affiliation');
  for (const profile of SOCIAL) if (!llms.includes(`](${profile})`)) fail('llms.txt', `does not link ${profile}`);
  for (const guide of GUIDES) if (!llms.includes(`](${abs(pathOf('en', guide))})`)) fail('llms.txt', `does not link ${guide}`);
  for (const locale of LOCALES) if (!llms.includes(abs(pathOf(locale, '')))) fail('llms.txt', `does not link the ${locale} home page`);
}

// 4c. The IndexNow key: one file at the root, named after the key it holds.
const keys = keysIn(pathToFileURL(dist));
if (keys.length !== 1) fail('IndexNow', `${keys.length} key files at the root, expected 1`);

// 5. The sitemap lists every page once, with the same language alternates as the page.
const indexPath = join(dist, 'sitemap-index.xml');
if (!existsSync(indexPath)) fail('sitemap-index.xml', 'missing');
else {
  const index = readFileSync(indexPath, 'utf8');
  const sitemaps = [...index.matchAll(/<loc>([^<]*)<\/loc>/g)].map((m) => decode(m[1]));
  if (!sitemaps.length) fail('sitemap-index.xml', 'lists no sitemap');
  const listed = new Map();
  for (const sm of sitemaps) {
    if (!sm.startsWith(site)) {
      fail('sitemap-index.xml', `sitemap outside the site: ${sm}`);
      continue;
    }
    const file = join(dist, sm.slice(site.length));
    if (!existsSync(file)) {
      fail('sitemap-index.xml', `${sm} not found in dist/`);
      continue;
    }
    const xml = readFileSync(file, 'utf8');
    for (const m of xml.matchAll(/<url>([\s\S]*?)<\/url>/g)) {
      const loc = decode((m[1].match(/<loc>([^<]*)<\/loc>/) || [])[1] || '');
      const alts = new Map(tags(m[1], 'xhtml:link').map((l) => [l.hreflang, l.href]));
      if (listed.has(loc)) fail(sm, `${loc} listed twice`);
      listed.set(loc, alts);
    }
  }
  for (const [loc, alts] of listed) {
    const p = pages.get(loc);
    if (!p) {
      fail('sitemap', `lists ${loc}, which is not a page`);
      continue;
    }
    for (const [tag, href] of p.hreflang) {
      if (tag === 'x-default') continue;
      if (alts.get(tag) !== href) fail('sitemap', `${loc}: alternate "${tag}" is ${alts.get(tag)}, expected ${href}`);
    }
    for (const tag of alts.keys()) if (!p.hreflang.has(tag)) fail('sitemap', `${loc}: unexpected alternate "${tag}"`);
  }
  for (const url of pages.keys()) if (!listed.has(url)) fail('sitemap', `does not list ${url}`);
  for (const url of notFound.keys()) if (listed.has(url)) fail('sitemap', `lists the 404 page ${url}`);
  if ([...listed.keys()].some((loc) => loc.endsWith('.txt'))) fail('sitemap', 'lists a text file');
}

if (problems.length) {
  console.error(`SEO check failed (${problems.length}):`);
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}
console.log(
  `SEO check passed: ${pages.size} pages (${LOCALES.length} languages x ${PAGES.length} and ${GUIDES.length} guides), site ${site}; ` +
    'titles (at most 60 characters), descriptions, canonicals, reciprocal hreflang + x-default, Open Graph, ' +
    `JSON-LD (a WebApplication at ${appUrl} with its publisher and screenshot, a VideoObject whose clip and poster are in dist/, and a FAQPage matching the visible Side C on the home pages, a WebPage about it on the others, with the question of each guide), robots.txt, llms.txt, the IndexNow key and sitemap; ` +
    `${notFoundSeen.size} 404 pages noindex, without canonical or hreflang, and out of the sitemap; ` +
    `every page links the cookie policy, whose description fits the build; the privacy descriptions ${builtWithAnalytics ? 'name Google Analytics (built with PUBLIC_GA_ID)' : 'leave Google Analytics out (built without PUBLIC_GA_ID)'}.`,
);
