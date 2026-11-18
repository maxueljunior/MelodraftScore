// Publishes the current build (.cache/phase0/out/web) to the user's Coolify test site.
// Decision of the user on 2026-11-07: publish after every item that changed the site (docs/PARIDADE.md, "Modo automático").
//
// Usage (from the repository root):  node tools/engine-probe/deploy-coolify.mjs [tag]
//   tag defaults to 4.7.6-<short commit>; with uncommitted changes it adds -dirty.
//
// Reads its settings from ~/.config/notavia/coolify.env (outside the repository, never committed):
//   COOLIFY_URL, COOLIFY_TOKEN (a token with write and deploy), COOLIFY_APP_UUID, IMAGE, SITE_URL
// Needs "docker login" to Docker Hub on this computer (kept by Docker Desktop).
//
// Steps: builds and pushes IMAGE:tag (linux/amd64) with make-site-image.sh, points the Coolify app at the new
// tag, deploys, waits for the deployment, then checks the site from outside (HTTPS 200, .wasm in Brotli).
// Exits non-zero if any step fails; Coolify keeps the old container when the new one is unhealthy.
import { execSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const envFile = path.join(os.homedir(), '.config', 'notavia', 'coolify.env');
if (!fs.existsSync(envFile)) {
    console.error(`missing ${envFile}: ask the user for a Coolify token (write + deploy) and create it`);
    process.exit(2);
}
const env = Object.fromEntries(fs.readFileSync(envFile, 'utf8').split(/\r?\n/)
    .filter(l => l && !l.startsWith('#') && l.includes('='))
    .map(l => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]));
for (const k of ['COOLIFY_URL', 'COOLIFY_TOKEN', 'COOLIFY_APP_UUID', 'IMAGE', 'SITE_URL']) {
    if (!env[k]) { console.error(`${k} is missing in ${envFile}`); process.exit(2); }
}

const sh = cmd => execSync(cmd, { encoding: 'utf8' }).trim();
const dirty = sh('git status --porcelain --untracked-files=no') !== '';
const tag = process.argv[2] || `4.7.6-${sh('git rev-parse --short HEAD')}${dirty ? '-dirty' : ''}`;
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
const b = spawnSync('bash', ['tools/engine-probe/make-site-image.sh', `${env.IMAGE}:${tag}`], {
    stdio: 'inherit', env: { ...process.env, PUSH: '1', PLATFORMS: 'linux/amd64' },
});
if (b.status !== 0) { console.error('image build or push failed'); process.exit(1); }

console.log('2/4 point the Coolify app at the new tag');
await api('PATCH', `/applications/${env.COOLIFY_APP_UUID}`, { docker_registry_image_tag: tag });

console.log('3/4 deploy');
// Coolify answered 405 to the GET on 2026-11-18 ("This endpoint has changed to a POST request.")
const q = await api('POST', `/deploy?uuid=${env.COOLIFY_APP_UUID}&force=false`, { uuid: env.COOLIFY_APP_UUID, force: false });
const depUuid = q.deployments?.[0]?.deployment_uuid;
let dep;
for (let i = 0; i < 90; i++) {
    await new Promise(r => setTimeout(r, 10000));
    const list = await api('GET', `/deployments/applications/${env.COOLIFY_APP_UUID}`);
    dep = (list.deployments || list).find(d => d.deployment_uuid === depUuid) || (list.deployments || list)[0];
    if (['finished', 'failed', 'cancelled-by-user'].includes(dep.status)) break;
}
let logs = [];
try { logs = JSON.parse(dep.logs || '[]'); } catch { /* no logs */ }
const tail = logs.map(e => e.output).filter(o => !/Pulling|Download|Pull complete|Waiting|Verifying|Extracting/.test(o)).slice(-8);
console.log(tail.join('\n'));
const app = await api('GET', `/applications/${env.COOLIFY_APP_UUID}`);
console.log(`deployment ${dep.status}; app ${app.status}; tag ${app.docker_registry_image_tag}`);
if (dep.status !== 'finished' || !String(app.status).startsWith('running') || logs.some(e => /rolling back/i.test(e.output))) {
    console.error('deploy failed (Coolify keeps the previous container)');
    process.exit(1);
}

console.log('4/4 check the site from outside');
const root = await fetch(env.SITE_URL + '/');
const wasm = await fetch(env.SITE_URL + '/MuseScoreStudio.wasm', { method: 'HEAD', headers: { 'Accept-Encoding': 'br, gzip' } });
const enc = wasm.headers.get('content-encoding');
console.log(`/ ${root.status}; MuseScoreStudio.wasm ${wasm.status} ${enc} ${wasm.headers.get('content-length')} bytes`);
if (root.status !== 200 || wasm.status !== 200 || enc !== 'br') { console.error('site check failed'); process.exit(1); }
console.log(`published: ${env.SITE_URL} (image ${env.IMAGE}:${tag})`);
