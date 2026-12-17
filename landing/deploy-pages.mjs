// Publishes the landing page to Cloudflare Pages (the project "melodraft"), in the mould of the app's `npm run deploy:leve`.
// On GitHub it is the last step of .github/workflows/publish.yml. deploy-coolify.mjs, the way before it, stays as the spare.
//
// Usage (from any folder):
//   node landing/deploy-pages.mjs
//       builds, publishes, checks https://melodraft.com from outside and tells IndexNow.
//   node landing/deploy-pages.mjs --at https://melodraft.pages.dev
//       the same, checked at that address and with no notice to IndexNow: for when melodraft.com is not on Pages yet. The
//       pages still carry the address of the real site (canonical and the rest).
//   node landing/deploy-pages.mjs --build
//       only builds landing/dist-pages, for `npx wrangler pages dev landing/dist-pages`.
//   node landing/deploy-pages.mjs --check <url> [site] [--same]
//       only the check, of a copy at <url>; the canonical address in its pages must be [site] (default: <url>). With --same,
//       also compares every file with landing/dist-pages.
//   node landing/deploy-pages.mjs --indexnow <url> [site]
//       shows the IndexNow notice of that copy, without sending it; with --send as the last argument, sends it.
//
// Settings: SITE_URL, PUBLIC_APP_URL, PUBLIC_SOURCE_URL and PUBLIC_GA_ID (optional: without it, no banner and no Analytics)
// from the environment when SITE_URL is there (GitHub), otherwise from ~/.config/notavia/coolify-landing.env, of which nothing
// else is read. Cloudflare: the sign-in of this computer (npx wrangler login), or CLOUDFLARE_API_TOKEN and
// CLOUDFLARE_ACCOUNT_ID. Needs `npm ci` in the repository's root (wrangler) and in landing/.
//
// Exit codes: 0 published; 1 a step failed; 2 settings or arguments missing or wrong.
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkSite } from './scripts/check-site.mjs';
import { indexNowCommand, sendIndexNow } from './scripts/indexnow.mjs';
import { pagesSite } from './scripts/pages.mjs';
import { fail, startStep, why } from './scripts/steps.mjs';

const PROJECT = 'melodraft';
const landing = path.dirname(fileURLToPath(import.meta.url));
const root = path.dirname(landing);
const out = path.join(landing, 'dist-pages');
// The variable is for a test with a stand-in.
const wrangler = process.env.WRANGLER_JS || path.join(root, 'node_modules', 'wrangler', 'bin', 'wrangler.js');

// The new build takes a moment to show everywhere, and a new project's address a little longer.
const TRIES = 30;
const WAIT = 6_000;

const USAGE = 'usage: node landing/deploy-pages.mjs [--at <url> | --build | --check <url> [site] [--same] | --indexnow <url> [site] [--send]]';

try {
  await main(process.argv.slice(2));
} catch (error) {
  fail(why(error));
}

async function main([option, ...args]) {
  if (!option) return publish();
  if (option === '--at' && args.length === 1) return publish(args[0]);
  if (option === '--build' && !args.length) return void build();
  if (option === '--check' && args.length) {
    const same = args.at(-1) === '--same';
    const [url, site = url] = same ? args.slice(0, -1) : args;
    const wrong = await checkSite(url, site, same ? out : undefined);
    return wrong ? fail(wrong) : undefined;
  }
  if (option === '--indexnow' && (await indexNowCommand(args))) return;
  fail(USAGE, 2);
}

/** The public variables of the build, or nothing, when the failure is already said. */
function settings() {
  startStep('settings');
  const names = ['SITE_URL', 'PUBLIC_APP_URL', 'PUBLIC_SOURCE_URL', 'PUBLIC_GA_ID'];
  let from = process.env;
  if (!from.SITE_URL) {
    const file = path.join(os.homedir(), '.config', 'notavia', 'coolify-landing.env');
    if (!fs.existsSync(file)) return void fail(`SITE_URL is not set and there is no ${file}`, 2);
    const pairs = fs.readFileSync(file, 'utf8').matchAll(/^\s*(\w+)\s*=(.*)$/gm);
    from = Object.fromEntries([...pairs].map(([, name, value]) => [name, value.trim()]));
  }
  const values = Object.fromEntries(names.map((name) => [name, from[name] || '']));
  const missing = names.filter((name) => !values[name] && name !== 'PUBLIC_GA_ID');
  if (missing.length) return void fail(`missing: ${missing.join(', ')}`, 2);
  if (!values.PUBLIC_GA_ID) console.log('no PUBLIC_GA_ID: a site with no cookie banner and no Analytics');
  return values;
}

/** Builds landing/dist-pages. Returns the variables it was built with, or nothing, when the failure is already said. */
function build() {
  const values = settings();
  if (!values) return;
  startStep('build');
  const env = { ...process.env, ...values };
  // (a shell, because on Windows npm is a .cmd file)
  const built = spawnSync('npm run build:release', { cwd: landing, env, shell: true, stdio: 'inherit' });
  if (built.status !== 0) return void fail('npm run build:release failed (it says why, above)');
  pagesSite(path.join(landing, 'dist'), out);
  const limits = spawnSync(process.execPath, [path.join(root, 'tools', 'leve', 'check-pages-limits.mjs'), out], { stdio: 'inherit' });
  if (limits.status !== 0) return void fail('the site does not fit Cloudflare Pages (above)');
  const exposed = spawnSync(process.execPath, [path.join(root, 'tools', 'exposed', 'check.mjs'), out], { cwd: root, stdio: 'inherit' });
  if (exposed.status !== 0) return void fail('the site has something that should not be public (above; docs/PUBLICAR.md)');
  return values;
}

async function publish(at) {
  if (at && !URL.canParse(at)) return fail(USAGE, 2);
  if (!fs.existsSync(wrangler)) return fail(`no wrangler: run npm ci in ${root}`, 2);
  if (process.env.GITHUB_ACTIONS && !process.env.CLOUDFLARE_API_TOKEN) return fail('the secret CLOUDFLARE_API_TOKEN is missing (docs/PUBLICAR.md)', 2);
  const values = build();
  if (!values) return;
  const site = values.SITE_URL.replace(/\/+$/, '');
  const address = (at || site).replace(/\/+$/, '');

  startStep(`publish on Cloudflare Pages (${PROJECT})`);
  const git = (...args) => execFileSync('git', args, { cwd: landing, encoding: 'utf8' }).trim();
  const sent = spawnSync(process.execPath, [
    wrangler, 'pages', 'deploy', out, `--project-name=${PROJECT}`, '--branch=main',
    `--commit-hash=${git('rev-parse', 'HEAD')}`, `--commit-dirty=${git('status', '--porcelain', '--', '.') !== ''}`,
  ], { cwd: root, stdio: 'inherit' });
  if (sent.status !== 0) return fail('wrangler did not publish (it says why, above)');

  startStep(`check ${address} from outside`);
  for (let tries = 1; ; tries++) {
    const wrong = await checkSite(address, site, out).catch(why);
    if (!wrong) break;
    if (tries === TRIES) return fail(wrong);
    console.log(`not this build yet, or not well: ${wrong.split('\n').slice(0, 3).join(' ')}; trying again in ${WAIT / 1000} s`);
    await new Promise((r) => setTimeout(r, WAIT));
  }
  console.log(`published: ${address}`);
  if (address === site) await sendIndexNow(site, site);
  else console.log(`IndexNow not told: this is not ${site}`);
}
