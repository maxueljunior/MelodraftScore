// Checks what a published copy needs (item 3): over HTTPS at a network address, Chrome gets the Brotli
// copies (over plain http at the same address, only gzip), the app starts, and the page's link leads to
// source.html, whose files (the source code and THIRD-PARTY-NOTICES.txt) are all there.
// Expects two copies of serve.mjs reachable at this computer's address, for example:
//   HOST=0.0.0.0 node tools/engine-probe/serve.mjs .cache/phase0/out/web 8091
//   HOST=0.0.0.0 TLS_CERT=.cache/tls/cert.pem TLS_KEY=.cache/tls/key.pem node tools/engine-probe/serve.mjs .cache/phase0/out/web 8443
// (bash tools/engine-probe/make-test-cert.sh <address> makes the test certificate.)
// Usage: node tools/engine-probe/keys/https-check.mjs <outDir> <address> [httpPort] [httpsPort]
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const out = resolve(process.argv[2]);
const address = process.argv[3];
const httpPort = process.argv[4] ?? '8091';
const httpsPort = process.argv[5] ?? '8443';
mkdirSync(out, { recursive: true });
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};

const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--ignore-certificate-errors'],
});

async function visit(base, expectEncoding) {
  const context = await browser.newContext({ viewport: { width: 1600, height: 1000 }, ignoreHTTPSErrors: true });
  const page = await context.newPage();
  const encodings = {};
  page.on('response', async (r) => {
    const name = new URL(r.url()).pathname.split('/').pop();
    if (['MuseScoreStudio.wasm', 'MuseScoreStudio.js', 'MuseAudio.js'].includes(name)) encodings[name] = (await r.allHeaders())['content-encoding'] ?? 'none';
  });
  const started = Date.now();
  await page.goto(`${base}/`, { waitUntil: 'commit' });
  let ready = true;
  await page.locator('#open:not([disabled])').waitFor({ timeout: 240_000 }).catch(() => { ready = false; });
  const seconds = ((Date.now() - started) / 1000).toFixed(1);
  const secure = await page.evaluate(() => window.isSecureContext);
  const label = base.startsWith('https') ? 'https' : 'http';
  check(`${label}: the app starts`, ready, `${seconds} s`);
  check(`${label}: secure context is ${expectEncoding === 'br'}`, secure === (expectEncoding === 'br'), String(secure));
  check(`${label}: the .wasm comes as ${expectEncoding}`, encodings['MuseScoreStudio.wasm'] === expectEncoding, JSON.stringify(encodings));
  await page.screenshot({ path: join(out, `${label}.png`) });

  // The link in the page's bar opens source.html in a new tab
  const [tab] = await Promise.all([context.waitForEvent('page'), page.locator('#source').click()]);
  await tab.waitForLoadState('domcontentloaded');
  check(`${label}: the bar's link opens source.html`, new URL(tab.url()).pathname.endsWith('/source.html'), tab.url());
  const links = await tab.$$eval('a', (as) => as.map((a) => a.href));
  const local = links.filter((h) => h.startsWith(base));
  for (const href of local) {
    const res = await context.request.fetch(href, { method: 'HEAD' });
    check(`${label}: ${new URL(href).pathname} answers 200`, res.status() === 200, `${res.status()} ${res.headers()['content-type'] ?? ''} ${res.headers()['content-length'] ?? ''}`);
  }
  const notices = await (await context.request.get(`${base}/THIRD-PARTY-NOTICES.txt`)).text();
  check(`${label}: THIRD-PARTY-NOTICES.txt has the license texts`, notices.includes('License text: GPL-3.0-only') && notices.includes('Fraunhofer'), `${notices.length} characters`);
  await tab.screenshot({ path: join(out, `${label}-source.png`), fullPage: true });
  await context.close();
}

try {
  await visit(`http://${address}:${httpPort}`, 'gzip');
  await visit(`https://${address}:${httpsPort}`, 'br');
} finally {
  await browser.close();
  writeFileSync(join(out, 'results.json'), JSON.stringify(results, null, 2));
  const failed = results.filter((r) => !r.ok).length;
  console.log(`${results.length - failed} of ${results.length} passed`);
}
