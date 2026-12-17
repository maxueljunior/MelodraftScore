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
// long cache on hashed files, the 404 page with status 404 in the prefix's language, robots.txt and sitemap). Exits non-zero if any step fails; Coolify keeps the old
// container when the new one is unhealthy. Last, it tells IndexNow (scripts/indexnow.mjs) the addresses of the published
// sitemap: if that fails it only says so, since the site is already up.
import { execSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { indexNowNotice, sendIndexNow } from './scripts/indexnow.mjs';

const landing = path.dirname(fileURLToPath(import.meta.url));

// Step 4, also run on its own with --check.
async function checkSite(base, site) {
  base = base.replace(/\/+$/, '');
  site = site.replace(/\/+$/, '');
  const problems = [];
  const get = async (p, headers = {}) => {
    const r = await fetch(base + p, { headers: { 'Accept-Encoding': 'br, gzip', ...headers }, redirect: 'manual' });
    const body = await r.text();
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
  if (problems.length) {
    console.error(`site check failed:\n  ${problems.join('\n  ')}`);
    return false;
  }
  return true;
}

// process.exit() right after a fetch trips a libuv assertion on Windows (Node 24, "UV_HANDLE_CLOSING"):
// set the exit code and return instead.
const fail = (code) => { process.exitCode = code; };

if (process.argv[2] === '--check') {
  const url = process.argv[3];
  if (!url) {
    console.error('usage: node landing/deploy-coolify.mjs --check <url> [site]');
    fail(2);
  } else if (!(await checkSite(url, process.argv[4] || url))) {
    fail(1);
  }
} else if (process.argv[2] === '--indexnow') {
  const send = process.argv.at(-1) === '--send';
  const [url, site = url] = process.argv.slice(3, send ? -1 : undefined);
  if (!url || url.startsWith('--')) {
    console.error('usage: node landing/deploy-coolify.mjs --indexnow <url> [site] [--send]');
    fail(2);
  } else if (send) {
    if (!(await sendIndexNow(url, site))) fail(1);
  } else {
    try {
      console.log(JSON.stringify(await indexNowNotice(url, site), null, 2));
      console.error('(not sent)');
    } catch (error) {
      console.error(`IndexNow: ${error.message}`);
      fail(1);
    }
  }
} else {
  await deploy();
}

async function deploy() {
  const envFile = path.join(os.homedir(), '.config', 'notavia', 'coolify-landing.env');
  if (!fs.existsSync(envFile)) {
    console.error(`missing ${envFile}: create the landing's resource in Coolify (docs/COOLIFY.md, "Landing") and write it`);
    return fail(2);
  }
  const env = Object.fromEntries(fs.readFileSync(envFile, 'utf8').split(/\r?\n/)
    .filter(l => l && !l.startsWith('#') && l.includes('='))
    .map(l => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]));
  for (const k of ['COOLIFY_URL', 'COOLIFY_TOKEN', 'COOLIFY_APP_UUID', 'IMAGE', 'SITE_URL', 'PUBLIC_APP_URL', 'PUBLIC_SOURCE_URL']) {
    if (!env[k]) { console.error(`${k} is missing in ${envFile}`); return fail(2); }
  }
  const buildEnv = { SITE_URL: env.SITE_URL, PUBLIC_APP_URL: env.PUBLIC_APP_URL, PUBLIC_SOURCE_URL: env.PUBLIC_SOURCE_URL, PUBLIC_GA_ID: env.PUBLIC_GA_ID || '' };
  // Same rule as the build inside the image, checked before the image is built.
  const pre = spawnSync(process.execPath, [path.join(landing, 'scripts', 'require-release-env.mjs')], {
    stdio: 'inherit', env: { ...process.env, ...buildEnv },
  });
  if (pre.status !== 0) return fail(2);

  const sh = cmd => execSync(cmd, { encoding: 'utf8', cwd: landing }).trim();
  const dirty = sh('git status --porcelain -- .') !== '';
  const tag = process.argv[2] || `${sh('git rev-parse --short HEAD')}${dirty ? '-dirty' : ''}`;
  const api = async (method, p, body) => {
    const r = await fetch(env.COOLIFY_URL.replace(/\/$/, '') + '/api/v1' + p, {
      method,
      headers: { Authorization: 'Bearer ' + env.COOLIFY_TOKEN, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
    const text = await r.text();
    if (!r.ok) throw new Error(`${method} ${p}: ${r.status} ${text.slice(0, 300)}`);
    return text ? JSON.parse(text) : {};
  };

  console.log(`1/4 build and push ${env.IMAGE}:${tag}`);
  const b = spawnSync('docker', [
    'buildx', 'build', '--platform', process.env.PLATFORMS || 'linux/amd64', '--push',
    ...Object.entries(buildEnv).flatMap(([k, v]) => ['--build-arg', `${k}=${v}`]),
    '-t', `${env.IMAGE}:${tag}`, landing,
  ], { stdio: 'inherit', env: { ...process.env, MSYS_NO_PATHCONV: '1' } });
  if (b.status !== 0) { console.error('image build or push failed'); return fail(1); }

  console.log('2/4 point the Coolify resource at the new tag');
  await api('PATCH', `/applications/${env.COOLIFY_APP_UUID}`, { docker_registry_image_tag: tag });

  console.log('3/4 deploy');
  // POST since Coolify 4.7 (GET answers 405).
  const q = await api('POST', `/deploy?uuid=${env.COOLIFY_APP_UUID}&force=false`);
  const depUuid = q.deployments?.[0]?.deployment_uuid;
  let dep;
  for (let i = 0; i < 60; i++) {
    await new Promise(r => setTimeout(r, 5000));
    const list = await api('GET', `/deployments/applications/${env.COOLIFY_APP_UUID}`);
    dep = (list.deployments || list).find(d => d.deployment_uuid === depUuid) || (list.deployments || list)[0];
    if (['finished', 'failed', 'cancelled-by-user'].includes(dep.status)) break;
  }
  let logs = [];
  try { logs = JSON.parse(dep.logs || '[]'); } catch { /* no logs */ }
  const tail = logs.map(e => e.output).filter(o => !/Pulling|Download|Pull complete|Waiting|Verifying|Extracting/.test(o)).slice(-8);
  console.log(tail.join('\n'));
  const app = await api('GET', `/applications/${env.COOLIFY_APP_UUID}`);
  console.log(`deployment ${dep.status}; resource ${app.status}; tag ${app.docker_registry_image_tag}`);
  if (dep.status !== 'finished' || !String(app.status).startsWith('running') || logs.some(e => /rolling back/i.test(e.output))) {
    console.error('deploy failed (Coolify keeps the previous container)');
    return fail(1);
  }

  console.log('4/4 check the site from outside');
  if (!(await checkSite(env.SITE_URL, env.SITE_URL))) return fail(1);
  console.log(`published: ${env.SITE_URL} (image ${env.IMAGE}:${tag})`);
  await sendIndexNow(env.SITE_URL, env.SITE_URL);
}
