// The built site as Cloudflare Pages serves it: a copy of dist/ plus the two files Pages reads, _headers and _redirects.
// They do there what the Caddyfile does in the Docker image. Run on the finished build (deploy-pages.mjs does it):
//   node scripts/pages.mjs dist dist-pages
// and to look at the result: npx wrangler pages dev landing/dist-pages (from the repository's root).
//
// Static files only: no Functions and no Worker, so every request is free.
import { cpSync, existsSync, renameSync, rmSync, rmdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { LOCALES, DEFAULT_LOCALE } from '../src/i18n/locales.ts';
import { contentSecurityPolicy } from './csp.mjs';

const PREFIXES = LOCALES.map((locale) => (locale === DEFAULT_LOCALE ? '' : `/${locale}`));

// Rules add up, in this order, and a header given by two of them gets both values: hence the "!" lines, which drop what came
// before. They count on every answer, the 404 page and the redirects too. On a 404 Pages itself says "no-store".
const headers = (policy) => `\
# Every answer. Access-Control-Allow-Origin is Pages' own, and nothing here needs it.
/*
  ! Access-Control-Allow-Origin
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  # A year of https only, for this address alone: the other names under the domain are other services, so no
  # includeSubDomains and no preload.
  Strict-Transport-Security: max-age=31536000
  X-Frame-Options: DENY
  # What the site never asks for. Not here, because the clip on the cover uses them: autoplay, fullscreen and
  # picture-in-picture.
  Permissions-Policy: accelerometer=(), camera=(), display-capture=(), geolocation=(), gyroscope=(), hid=(), idle-detection=(), local-fonts=(), magnetometer=(), microphone=(), midi=(), payment=(), publickey-credentials-create=(), publickey-credentials-get=(), screen-wake-lock=(), serial=(), usb=(), window-management=(), xr-spatial-tracking=()
  # Made from these very pages (scripts/csp.mjs)
  Content-Security-Policy: ${policy}
  # Pages, robots.txt and the sitemap: always checked again, so a new build shows at once.
  Cache-Control: no-cache

# Astro's files carry a hash of their content in the name: a new build gives new names.
/_astro/*
  ! Cache-Control
  Cache-Control: public, max-age=31536000, immutable

# Same name across builds: a day, then the browser asks again. The zone of melodraft.com has a cache of its own in front
# of Pages, which keeps .svg and .jpg files by their ending, and would serve the old file for that day after a new build.
# The header Cloudflare reads there, and does not pass on, says "ask Pages every time" (a 304 while the file is the same).
/og/*
  ! Cache-Control
  Cache-Control: public, max-age=86400
  Cloudflare-CDN-Cache-Control: no-cache

/favicon.svg
  ! Cache-Control
  Cache-Control: public, max-age=86400
  Cloudflare-CDN-Cache-Control: no-cache

# Only melodraft.com is for search engines.
https://:project.pages.dev/*
  X-Robots-Tag: noindex

https://:version.:project.pages.dev/*
  X-Robots-Tag: noindex
`;

// Pages looks for 404.html from the address's own folder up, so /de/anything gets the German one. But it would also serve
// that file at /404, as a page like any other (200): these rules look up an address with no file instead, which ends in the
// same 404 page, with status 404.
const redirects = `\
${PREFIXES.flatMap((prefix) => ['404', '404/', '404.html'].map((name) => `${prefix}/${name} ${prefix}/no-such-page/ 200`)).join('\n')}
`;

/** Writes the folder that goes to Pages. */
export function pagesSite(dist, out) {
  rmSync(out, { recursive: true, force: true });
  cpSync(dist, out, { recursive: true });
  for (const prefix of PREFIXES) {
    const folder = join(out, prefix, '404');
    renameSync(join(folder, 'index.html'), join(out, prefix, '404.html'));
    rmdirSync(folder);
  }
  writeFileSync(join(out, '_headers'), headers(contentSecurityPolicy(dist)));
  writeFileSync(join(out, '_redirects'), redirects);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [dist, out] = process.argv.slice(2);
  if (!out || !existsSync(dist) || resolve(dist) === resolve(out)) {
    console.error('usage: node scripts/pages.mjs <dist> <folder for Pages>');
    process.exit(2);
  }
  pagesSite(dist, out);
  console.log(`${out}: ready for Cloudflare Pages`);
}
