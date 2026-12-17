// Publishes the landing page to its Coolify resource (a "Docker Image" resource, apart from the app's).
// In the mould of tools/engine-probe/deploy-coolify.mjs, which publishes the app.
//
// Usage (from any folder):
//   node landing/deploy-coolify.mjs [tag]
//       tag defaults to <short commit>; with uncommitted changes under landing/ it adds -dirty.
//   node landing/deploy-coolify.mjs --check <url> [site]
//       only the last step: checks a running copy at <url> (a local container, or the published site);
//       the canonical address in its pages must be [site] (default: <url>).
//   node landing/deploy-coolify.mjs --indexnow <url> [site]
//       shows the IndexNow notice of that copy, without sending anything; with --send as the last argument, sends it
//       (to repeat a notice that failed).
//
// Reads its settings from ~/.config/notavia/coolify-landing.env (outside the repository, never committed):
//   COOLIFY_URL, COOLIFY_TOKEN (a token with write and deploy), COOLIFY_APP_UUID (the landing's resource),
//   IMAGE (e.g. docker.io/<user>/melodraft-landing), SITE_URL (https://melodraft.com),
//   PUBLIC_APP_URL (the app's address), PUBLIC_SOURCE_URL (the project's repository on GitHub), and PUBLIC_GA_ID (optional: without it, no banner, no Analytics).
// Needs "docker login" to the registry of IMAGE on this computer.
//
// Steps: builds and pushes IMAGE:tag (linux/amd64, or PLATFORMS) from landing/Dockerfile, whose build is
// `npm run build:release` with SITE_URL, PUBLIC_APP_URL, PUBLIC_SOURCE_URL and PUBLIC_GA_ID; points the Coolify resource at the
// new tag; deploys and waits; then checks the site from outside (pages 200 in Brotli, canonical on SITE_URL,
// long cache on hashed files, the 404 page with status 404 in the prefix's language, robots.txt and sitemap, and the
// security headers on all of them). Exits non-zero if any step fails, saying the step and the reason, on GitHub also as an
// annotation of the run; Coolify keeps the old container when the new one is unhealthy. A panel that does not answer is
// asked again a few times (scripts/coolify.mjs). Last, it tells IndexNow (scripts/indexnow.mjs) the addresses of the published
// sitemap: if that fails it only says so, since the site is already up.
//
// Exit codes: 0 published; 1 a step failed; 2 settings or arguments missing or wrong; 75 ("try again later") the panel
// could not be reached from this computer and nothing was changed in Coolify, so the same command can be run again from
// another one.
import { execSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { coolify, why } from './scripts/coolify.mjs';
import { inlineHashes } from './scripts/csp.mjs';
import { indexNowNotice, sendIndexNow } from './scripts/indexnow.mjs';

const landing = path.dirname(fileURLToPath(import.meta.url));

// What is wrong with an answer's security headers (landing/Caddyfile). With a page's HTML, also whether the policy allows
// that page's own inline scripts and styles: a policy from another build would leave the site without them.
function headerProblems(headers, html) {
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

// Step 4, also run on its own with --check. Returns what is wrong, as text; nothing when all is well.
async function checkSite(base, site) {
  base = base.replace(/\/+$/, '');
  site = site.replace(/\/+$/, '');
  const problems = [];
  const get = async (p, headers = {}) => {
    const r = await fetch(base + p, { headers: { 'Accept-Encoding': 'br, gzip', ...headers }, redirect: 'manual' });
    const body = await r.text();
    const html = /^text\/html/.test(r.headers.get('content-type') || '') ? body : '';
    problems.push(...headerProblems(r.headers, html).map((found) => `${p}: ${found}`));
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
    if (r.status !== 200 || r.headers.get('content-encoding') !== 'br' || !/immutable/.test(cache)) {
      problems.push(`${css}: ${r.status}, ${r.headers.get('content-encoding')}, ${cache}`);
    }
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
  if (!problems.length) console.log('security headers: all there');
  return problems.length ? `site check failed:\n  ${problems.join('\n  ')}` : '';
}

// process.exit() right after a fetch trips a libuv assertion on Windows (Node 24, "UV_HANDLE_CLOSING"):
// set the exit code and return instead.
// On GitHub the message is also an annotation, which is read on the run's page without signing in.
let step = '';
const UNREACHED = 75;
const fail = (message, code = 1) => {
  const text = step ? `step ${step}: ${message}` : message;
  console.error(text);
  if (process.env.GITHUB_ACTIONS) {
    console.log(`::error title=Landing not published::${text.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A')}`);
  }
  process.exitCode = code;
};
const startStep = (name) => {
  step = name;
  console.log(name);
};

try {
  await main();
} catch (error) {
  fail(why(error));
}

async function main() {
  if (process.argv[2] === '--check') {
    const url = process.argv[3];
    if (!url) return fail('usage: node landing/deploy-coolify.mjs --check <url> [site]', 2);
    const wrong = await checkSite(url, process.argv[4] || url);
    if (wrong) fail(wrong);
  } else if (process.argv[2] === '--indexnow') {
    const send = process.argv.at(-1) === '--send';
    const [url, site = url] = process.argv.slice(3, send ? -1 : undefined);
    if (!url || url.startsWith('--')) return fail('usage: node landing/deploy-coolify.mjs --indexnow <url> [site] [--send]', 2);
    if (send) {
      if (!(await sendIndexNow(url, site))) process.exitCode = 1;
    } else {
      console.log(JSON.stringify(await indexNowNotice(url, site), null, 2));
      console.error('(not sent)');
    }
  } else {
    await deploy();
  }
}

async function deploy() {
  startStep('0/4 settings');
  const envFile = path.join(os.homedir(), '.config', 'notavia', 'coolify-landing.env');
  if (!fs.existsSync(envFile)) {
    return fail(`missing ${envFile}: create the landing's resource in Coolify (docs/COOLIFY.md, "Landing") and write it`, 2);
  }
  const env = Object.fromEntries(fs.readFileSync(envFile, 'utf8').split(/\r?\n/)
    .filter(l => l && !l.startsWith('#') && l.includes('='))
    .map(l => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]));
  for (const k of ['COOLIFY_URL', 'COOLIFY_TOKEN', 'COOLIFY_APP_UUID', 'IMAGE', 'SITE_URL', 'PUBLIC_APP_URL', 'PUBLIC_SOURCE_URL']) {
    if (!env[k]) return fail(`${k} is missing in ${envFile}`, 2);
  }
  const buildEnv = { SITE_URL: env.SITE_URL, PUBLIC_APP_URL: env.PUBLIC_APP_URL, PUBLIC_SOURCE_URL: env.PUBLIC_SOURCE_URL, PUBLIC_GA_ID: env.PUBLIC_GA_ID || '' };
  // Same rule as the build inside the image, checked before the image is built.
  const pre = spawnSync(process.execPath, [path.join(landing, 'scripts', 'require-release-env.mjs')], {
    stdio: 'inherit', env: { ...process.env, ...buildEnv },
  });
  if (pre.status !== 0) return fail('the addresses of the release are not the real ones (above)', 2);

  const sh = cmd => execSync(cmd, { encoding: 'utf8', cwd: landing }).trim();
  const dirty = sh('git status --porcelain -- .') !== '';
  const tag = process.argv[2] || `${sh('git rev-parse --short HEAD')}${dirty ? '-dirty' : ''}`;
  const panel = coolify({ url: env.COOLIFY_URL, token: env.COOLIFY_TOKEN, app: env.COOLIFY_APP_UUID });

  startStep(`1/4 build and push ${env.IMAGE}:${tag}`);
  const b = spawnSync('docker', [
    'buildx', 'build', '--platform', process.env.PLATFORMS || 'linux/amd64', '--push',
    ...Object.entries(buildEnv).flatMap(([k, v]) => ['--build-arg', `${k}=${v}`]),
    '-t', `${env.IMAGE}:${tag}`, landing,
  ], { stdio: 'inherit', env: { ...process.env, MSYS_NO_PATHCONV: '1' } });
  if (b.status !== 0) return fail(`the image build or push failed${b.error ? `: ${why(b.error)}` : ' (docker says why, above)'}`);

  startStep('2/4 point the Coolify resource at the new tag');
  try {
    await panel.setTag(tag);
  } catch (error) {
    if (!error.unreached) throw error;
    return fail(`${why(error)}. Nothing was changed in Coolify`, UNREACHED);
  }

  startStep('3/4 deploy');
  const dep = await panel.finished(await panel.deploy());
  if (!dep) return fail('the deployment did not end in five minutes (look at it in Coolify)');
  let logs = [];
  try { logs = JSON.parse(dep.logs || '[]'); } catch { /* no logs */ }
  const tail = logs.map(e => e.output).filter(o => !/Pulling|Download|Pull complete|Waiting|Verifying|Extracting/.test(o)).slice(-8);
  console.log(tail.join('\n'));
  const app = await panel.resource();
  console.log(`deployment ${dep.status}; resource ${app.status}; tag ${app.docker_registry_image_tag}`);
  if (dep.status !== 'finished' || !String(app.status).startsWith('running') || logs.some(e => /rolling back/i.test(e.output))) {
    return fail(`deployment ${dep.status}, resource ${app.status} (Coolify keeps the previous container)`);
  }

  startStep('4/4 check the site from outside');
  const wrong = await checkSite(env.SITE_URL, env.SITE_URL);
  if (wrong) return fail(wrong);
  console.log(`published: ${env.SITE_URL} (image ${env.IMAGE}:${tag})`);
  await sendIndexNow(env.SITE_URL, env.SITE_URL);
}
