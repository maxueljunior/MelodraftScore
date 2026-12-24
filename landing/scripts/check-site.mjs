// The check of the published site from outside, the same wherever it is served from (Cloudflare Pages, or the Docker image):
// deploy-pages.mjs and deploy-coolify.mjs run it after publishing, and on its own with --check.
import { readFileSync, readdirSync } from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import { join, relative, sep } from 'node:path';
import { brotliDecompressSync, gunzipSync } from 'node:zlib';
import { inlineHashes } from './csp.mjs';
import { why } from './steps.mjs';

// What is wrong with an answer's security headers (scripts/pages.mjs, Caddyfile). With a page's HTML, also whether the policy allows
// that page's own inline scripts and styles: a policy from another build would leave the site without them.
export function headerProblems(headers, html) {
  const found = [];
  const hsts = headers.get('strict-transport-security') || '';
  if (!(Number(hsts.match(/max-age=(\d+)/)?.[1]) >= 31536000) || /includeSubDomains|preload/i.test(hsts)) {
    found.push(`Strict-Transport-Security "${hsts}"`);
  }
  const frame = headers.get('x-frame-options');
  if (frame !== 'DENY') found.push(`X-Frame-Options "${frame ?? ''}"`);
  const permissions = headers.get('permissions-policy') || '';
  if (!['camera', 'microphone', 'geolocation'].every((name) => permissions.includes(`${name}=()`))) {
    found.push(`Permissions-Policy "${permissions}"`);
  }
  const csp = headers.get('content-security-policy') || '';
  const policy = new Map(csp.split(';').map((d) => d.trim().split(/\s+/)).map(([name, ...sources]) => [name, sources]));
  const closed = ['default-src', 'object-src', 'base-uri', 'form-action', 'frame-ancestors'];
  if (!closed.every((name) => policy.get(name)?.join() === "'none'") || /unsafe-/.test(csp)) {
    found.push(`Content-Security-Policy "${csp}"`);
  } else if (html) {
    const { scripts, styles } = inlineHashes(html);
    const missing = [...scripts.filter((h) => !policy.get('script-src')?.includes(h)), ...styles.filter((h) => !policy.get('style-src')?.includes(h))];
    if (missing.length) found.push(`Content-Security-Policy without ${missing.length} of the page's own inline scripts and styles`);
    if (/\sdata-ga-id="[^"]/.test(html) !== /googletagmanager/.test(csp)) found.push('Content-Security-Policy and page disagree on Google Analytics');
  }
  return found;
}

/** What is wrong with the answer of a file of /_astro/. Its name changes with its content, so Cloudflare's edge keeps it for
 *  a year as it was first asked for there: in gzip, when that was a crawler without Brotli (it stopped a publishing that was
 *  well, L30b of docs/LEVE.md). Either will do; not compressed, no. */
export function styleProblems(status, headers) {
  const encoding = headers.get('content-encoding');
  const cache = headers.get('cache-control') || '';
  return status === 200 && ['br', 'gzip'].includes(encoding) && /immutable/.test(cache) ? [] : [`${status}, ${encoding}, ${cache}`];
}

/** Asks for an address as a browser does when somebody opens it. Cloudflare adds its own code (Web Analytics, for one)
 *  only to those answers, so the same question from a script does not show it. Not with fetch, which always says
 *  "sec-fetch-mode: cors". Redirects are not followed. */
export function openAsBrowser(url) {
  const headers = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Safari/537.36',
    Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
    'Accept-Encoding': 'gzip, br',
    'Accept-Language': 'en-US,en;q=0.9',
    'Sec-Fetch-Dest': 'document',
    'Sec-Fetch-Mode': 'navigate',
    'Sec-Fetch-Site': 'none',
    'Sec-Fetch-User': '?1',
    'Upgrade-Insecure-Requests': '1',
  };
  return new Promise((resolve, reject) => {
    const request = (url.startsWith('https:') ? https : http).get(url, { headers, timeout: 30_000 }, (answer) => {
      const chunks = [];
      answer.on('data', (chunk) => chunks.push(chunk)).on('error', reject).on('end', () => {
        const unpack = { br: brotliDecompressSync, gzip: gunzipSync }[answer.headers['content-encoding']];
        try {
          const body = Buffer.concat(chunks);
          resolve({ status: answer.statusCode, headers: new Headers(Object.entries(answer.headers).map(([k, v]) => [k, String(v)])), body: unpack ? unpack(body) : body });
        } catch (error) {
          reject(error);
        }
      });
    });
    request.on('timeout', () => request.destroy(new Error('no answer in 30 s'))).on('error', reject);
  });
}

const AT_ONCE = 8;

/** Compares every file of `dir` (what went to Cloudflare Pages) with what the site answers: nothing missing, nothing old,
 *  and nothing added on the way, as Cloudflare's own features can do to a page. Pages are asked for twice, as a script and
 *  as a browser. Returns what is wrong, as a list. */
async function differences(base, dir) {
  const files = readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(dir, join(entry.parentPath, entry.name)).split(sep).join('/'))
    .filter((name) => !/^_(headers|redirects)$/.test(name));
  const found = [];
  const compare = async (name) => {
    const p = `/${name.replace(/(^|\/)index\.html$/, '$1').replace(/(^|\/)404\.html$/, '$1no-such-page/')}`;
    try {
      const r = await fetch(base + p, { redirect: 'manual' });
      const body = Buffer.from(await r.arrayBuffer());
      const published = readFileSync(join(dir, name));
      if (!body.equals(published)) found.push(`${p}: ${r.status}, not the file published`);
      else if (name.endsWith('.html')) {
        const opened = await openAsBrowser(base + p);
        if (!opened.body.equals(published)) found.push(`${p}: ${opened.status} to a browser, not the file published`);
      }
    } catch (error) {
      found.push(`${p}: ${why(error)}`);
    }
  };
  const left = [...files];
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    while (left.length) await compare(left.pop());
  }));
  if (!found.length) console.log(`${files.length} files: the same as published, the pages to a browser too`);
  return found;
}

/** Returns what is wrong, as text; nothing when all is well. `site` is the address the pages carry, `base` where they are
 *  being served; with `dir`, every file in it is compared with the one served. */
export async function checkSite(base, site, dir) {
  base = base.replace(/\/+$/, '');
  site = site.replace(/\/+$/, '');
  const problems = [];
  // Pages' own address for the project: the same site, kept out of the search engines.
  const spare = new URL(base).hostname.endsWith('.pages.dev');
  const get = async (p, headers = {}) => {
    const r = await fetch(base + p, { headers: { 'Accept-Encoding': 'br, gzip', ...headers }, redirect: 'manual' });
    const body = await r.text();
    const html = /^text\/html/.test(r.headers.get('content-type') || '') ? body : '';
    problems.push(...headerProblems(r.headers, html).map((found) => `${p}: ${found}`));
    // The cookie policy lists every cookie, and the server sets none.
    if (r.headers.has('set-cookie')) problems.push(`${p}: the server set a cookie (${r.headers.get('set-cookie').split('=')[0]})`);
    const noindex = /noindex/.test(r.headers.get('x-robots-tag') || '');
    if (noindex !== spare) problems.push(`${p}: X-Robots-Tag ${noindex ? 'noindex on the real address' : 'without noindex'}`);
    if (html && (await openAsBrowser(base + p)).body.toString() !== html) problems.push(`${p}: a browser gets another page than a script does`);
    return { r, body };
  };
  let css = '';
  for (const p of ['/', '/pt-br/', '/ja/', '/open-source/', '/privacy/', '/de/privacy/', '/cookie-policy/']) {
    const { r, body } = await get(p);
    const enc = r.headers.get('content-encoding');
    const canonical = body.match(/<link rel="canonical" href="([^"]*)"/)?.[1];
    console.log(`${p} ${r.status} ${enc} cache=${r.headers.get('cache-control')} canonical=${canonical}`);
    if (r.status !== 200) problems.push(`${p}: ${r.status}`);
    if (enc !== 'br') problems.push(`${p}: content-encoding ${enc}, not br`);
    if (canonical !== site + p) problems.push(`${p}: canonical ${canonical}, not ${site + p}`);
    css ||= body.match(/\/_astro\/[^"]+\.css/)?.[0] || '';
  }
  if (!css) problems.push('/: no stylesheet in /_astro/');
  else {
    const { r } = await get(css);
    const cache = r.headers.get('cache-control') || '';
    console.log(`${css} ${r.status} ${r.headers.get('content-encoding')} cache=${cache}`);
    problems.push(...styleProblems(r.status, r.headers).map((found) => `${css}: ${found}`));
  }
  // An address that does not exist: the 404 page, in the language of the prefix, with status 404 and in Brotli.
  for (const [p, lang] of [['/no-such-page/', 'en'], ['/de/no-such-page/', 'de'], ['/404/', 'en']]) {
    const { r, body } = await get(p);
    const enc = r.headers.get('content-encoding');
    const pageLang = body.match(/<html lang="([^"]*)"/)?.[1];
    console.log(`${p} ${r.status} ${enc} lang=${pageLang}`);
    if (r.status !== 404 || enc !== 'br' || pageLang !== lang || !body.includes('content="noindex"')) {
      problems.push(`${p}: ${r.status}, ${enc}, lang ${pageLang}: not the ${lang} 404 page`);
    }
  }
  for (const p of ['/robots.txt', '/sitemap-index.xml']) {
    const { r, body } = await get(p);
    console.log(`${p} ${r.status}`);
    if (r.status !== 200 || !body.includes(site)) problems.push(`${p}: ${r.status}, or without ${site}`);
  }
  // The other ways in lead to the site.
  if (base === site) {
    const { host } = new URL(site);
    for (const from of [`http://${host}/`, `https://www.${host}/`]) {
      const r = await fetch(from, { redirect: 'manual' });
      const to = r.headers.get('location');
      console.log(`${from} ${r.status} ${to}`);
      if (![301, 302, 307, 308].includes(r.status) || to !== `${site}/`) problems.push(`${from}: ${r.status} ${to}, not a redirect to ${site}/`);
    }
  }
  if (!problems.length) console.log('security headers: all there');
  if (!problems.length && dir) problems.push(...(await differences(base, dir)));
  return problems.length ? `site check failed:\n  ${problems.join('\n  ')}` : '';
}
