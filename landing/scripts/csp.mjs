// The site's Content-Security-Policy, made from the built pages so it never goes stale: every inline script and style
// is allowed by the hash of its own text, and nothing else inline runs. scripts/pages.mjs puts it in the _headers of
// Cloudflare Pages. In the Docker image (landing/Dockerfile) this file, run on the finished build, writes the line the
// Caddyfile imports:
//   node scripts/csp.mjs dist csp.caddy
// Without a second argument it prints the policy.
//
// Not Astro's own `security.csp`: on a static site with no adapter it writes a <meta> in each page, where
// frame-ancestors does not count, and which a reader of the headers never sees.
//
// One policy for every answer: the pages share the same few scripts and styles.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

// What Google Analytics asks for after Accept, and nothing more (measured with the real ID on 2026-12-17, and all of it in
// Google's own list, https://developers.google.com/tag-platform/security/guides/csp, "without Ads features"):
//   - the script, at that one path: the rest of the host also serves anybody's Tag Manager containers;
//   - where the events go: www.google-analytics.com (region1 and the like by the visitor's country), and when that one does
//     not answer, the same path on www.google.com.
// Google's list is wider (all of google.com, images, the script's host in connect-src); none of that was asked for here.
const GOOGLE_SCRIPT = 'https://www.googletagmanager.com/gtag/js';
const GOOGLE_EVENTS = 'https://*.google-analytics.com https://www.google.com/g/collect';

const sha256 = (text) => `'sha256-${createHash('sha256').update(text, 'utf8').digest('base64')}'`;

/** The hashes of a page's inline scripts and styles. Data blocks (the JSON-LD) never run, so they need none. Throws on
 *  what no hash here can allow: a style="" or an on…="" attribute. */
export function inlineHashes(html) {
  const scripts = [];
  const styles = [];
  // Out of the way first: their text is not markup.
  const markup = html.replace(/<(script|style)\b([^>]*)>([\s\S]*?)<\/\1>/gi, (_, tag, attributes, text) => {
    if (tag.toLowerCase() === 'style') styles.push(sha256(text));
    else {
      const type = attributes.match(/\btype="?([^"\s]*)/i)?.[1] ?? '';
      if (!/\bsrc=/i.test(attributes) && /^(module|text\/javascript)?$/i.test(type)) scripts.push(sha256(text));
    }
    return '';
  });
  const attribute = markup.match(/<[a-z][^>]*?\s(style|on[a-z]+)=(?:"[^"]*"|'[^']*'|[^\s>]+)/i);
  if (attribute) {
    throw new Error(`a ${attribute[1]}="" attribute, which the policy blocks (a class does the same): ${attribute[0].slice(-120)}`);
  }
  return { scripts, styles };
}

const pagesIn = (dir) =>
  readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? pagesIn(full) : name.endsWith('.html') ? [full] : [];
  });

/** The policy for the site built in `dist`. Google's addresses are in it only when the pages carry an Analytics ID. */
export function contentSecurityPolicy(dist) {
  const scripts = new Set();
  const styles = new Set();
  let analytics = false;
  const files = pagesIn(dist);
  if (!files.length) throw new Error(`no page in ${dist}`);
  for (const file of files) {
    const html = readFileSync(file, 'utf8');
    analytics ||= /\sdata-ga-id="[^"]/.test(html);
    try {
      const found = inlineHashes(html);
      found.scripts.forEach((hash) => scripts.add(hash));
      found.styles.forEach((hash) => styles.add(hash));
    } catch (error) {
      throw new Error(`${file}: ${error.message}`);
    }
  }
  return [
    "default-src 'none'",
    ["script-src 'self'", ...[...scripts].sort(), ...(analytics ? [GOOGLE_SCRIPT] : [])].join(' '),
    ["style-src 'self'", ...[...styles].sort()].join(' '),
    "img-src 'self'",
    "font-src 'self'",
    // The cover's clip, which src/scripts/clip-source.ts may play from memory (blob:). It fetches it first, hence 'self' in
    // connect-src, which tools that read llms.txt from inside the page need too (Lighthouse's "Agentic Browsing").
    "media-src 'self' blob:",
    ["connect-src 'self'", ...(analytics ? [GOOGLE_EVENTS] : [])].join(' '),
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
  ].join('; ');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [dist, out] = process.argv.slice(2);
  if (!dist) {
    console.error('usage: node scripts/csp.mjs <dist> [file for the Caddyfile]');
    process.exit(2);
  }
  const policy = contentSecurityPolicy(dist);
  if (out) writeFileSync(out, `header Content-Security-Policy "${policy}"\n`);
  console.log(policy);
}
