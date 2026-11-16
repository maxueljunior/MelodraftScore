// Lote F of docs/TABLET.md: what a screen reader gets from the app. Qt for WebAssembly mirrors the app's accessibility
// tree into hidden DOM elements (qwasmaccessibility.cpp: a <button>, <input> or <div role=…> per accessible object,
// named by aria-label, title or its text) once its hidden "Enable Screen Reader" button, in the shadow root of
// #qt-shadow-container, is activated (by a screen reader user). This opens tests/fixtures/canvas/triumph.mscz, takes a
// screenshot, presses that button and reads every element Qt made: how many, how many named, by tag and role; then
// whether the side tabs ("drawer buttons:") and the touch bar's keys ("touch bar keys:"), both from the app's log,
// are there by their names, and the names of the buttons in the top part of the window (the toolbars' icon buttons).
// The audit's numbers (docs/EVIDENCE.md, "The tablet, audit 1") were taken the same way on the iPad upright.
// Keeps <outDir>/<device>-tree.json (every element), <outDir>/<device>-score.png and <outDir>/summary.json.
// Expects `npm run dev:wasm` on port 8091.
// Usage: node tools/engine-probe/keys/a11y-check.mjs <outDir> [device ...]   (desktop ipad ipad-land tab tab-land)
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';

const args = process.argv.slice(2);
const outDir = resolve(args[0] ?? '.cache/a11y-check');
mkdirSync(outDir, { recursive: true });
const BASE = process.env.BASE ?? 'http://localhost:8091/';
const SCORE = resolve(process.env.SCORE ?? 'tests/fixtures/canvas/triumph.mscz');

const DEVICES = {
  desktop: { viewport: { width: 1600, height: 1000 } },
  ipad: { viewport: { width: 820, height: 1180 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  'ipad-land': { viewport: { width: 1180, height: 820 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  tab: { viewport: { width: 640, height: 1024 }, deviceScaleFactor: 2.5, isMobile: true, hasTouch: true },
  'tab-land': { viewport: { width: 1024, height: 640 }, deviceScaleFactor: 2.5, isMobile: true, hasTouch: true },
};
const devices = args.slice(1).length ? args.slice(1) : Object.keys(DEVICES);

const summary = {};
for (const name of devices) {
  const browser = await chromium.launch({
    channel: 'chrome',
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
  });
  const context = await browser.newContext({ ...DEVICES[name], locale: 'en-US' });
  const page = await context.newPage();
  const log = [];
  page.on('console', (m) => log.push(m.text().replace(/\x1b\[[0-9;]*m/g, '').trim()));
  page.on('pageerror', (e) => log.push(`[pageerror] ${e.message}`));
  const logged = (prefix) => {
    const line = [...log].reverse().find((l) => l.includes(prefix));
    return line ? line.slice(line.indexOf(prefix) + prefix.length) : null;
  };

  await page.goto(BASE, { waitUntil: 'commit' });
  await page.locator('#open:not([disabled])').waitFor({ timeout: 180_000 });
  await page.waitForTimeout(1500);
  await page.locator('#file').setInputFiles(SCORE);
  await page.waitForFunction((n) => document.querySelector('#status').textContent === n, basename(SCORE), { timeout: 60_000 });
  await page.waitForTimeout(4000);
  await page.screenshot({ path: join(outDir, `${name}-score.png`), scale: 'css' });

  const enable = await page.evaluate(() => {
    const root = document.querySelector('#qt-shadow-container')?.shadowRoot;
    const buttons = root ? [...root.querySelectorAll('button')].filter((b) => b.innerText === 'Enable Screen Reader') : [];
    if (buttons[0]) buttons[0].click();
    return buttons.length;
  });
  await page.waitForTimeout(3000);

  const tree = await page.evaluate(() => {
    const root = document.querySelector('#qt-shadow-container')?.shadowRoot;
    if (!root) return [];
    const out = [];
    const containers = [...root.querySelectorAll('.qt-window-a11y-container')];
    containers.forEach((c, w) => {
      const elements = c.children[0] ? [...c.children[0].querySelectorAll('*')] : [];
      for (const e of elements) {
        const name = e.getAttribute('aria-label') || e.getAttribute('title')
          || (e.tagName === 'DIV' && !e.getAttribute('role') && e.children.length === 0 ? e.textContent.trim() : '')
          || (e.tagName === 'INPUT' ? e.getAttribute('name') || '' : '');
        out.push({
          window: w, tag: e.tagName.toLowerCase(), role: e.getAttribute('role'), type: e.getAttribute('type'), name,
          hidden: e.getAttribute('aria-hidden') === 'true' || e.ariaHidden === 'true',
          x: parseInt(e.style.left, 10), y: parseInt(e.style.top, 10), w: parseInt(e.style.width, 10), h: parseInt(e.style.height, 10),
        });
      }
    });
    return out;
  });
  writeFileSync(join(outDir, `${name}-tree.json`), JSON.stringify(tree, null, 1));

  const named = tree.filter((e) => e.name);
  const byKind = {};
  for (const e of tree) {
    const k = e.role ? `${e.tag}[role=${e.role}]` : e.type ? `${e.tag}[type=${e.type}]` : e.tag;
    byKind[k] = (byKind[k] ?? 0) + 1;
  }
  const names = new Set(named.map((e) => e.name));
  const tabs = JSON.parse(logged('drawer buttons: ') ?? '[]').map((t) => t.text);
  const keys = Object.keys(JSON.parse(logged('touch bar keys: ') ?? '{}'));
  const keyNames = keys.map((k) => ({ Left: 'Left', Up: 'Up', Down: 'Down', Right: 'Right', Esc: 'Esc', Undo: 'Undo', Redo: 'Redo' }[k] ?? k));
  const top = named.filter((e) => e.tag === 'button' && e.y >= 0 && e.y < 120 && !e.hidden).map((e) => e.name);
  summary[name] = {
    enableButtons: enable,
    nodes: tree.length,
    named: named.length,
    uniqueNames: names.size,
    visibleNamed: named.filter((e) => !e.hidden).length,
    byKind,
    sideTabs: tabs.map((t) => ({ name: t, found: names.has(t) })),
    touchBarKeys: keyNames.map((k) => ({ name: k, found: names.has(k) })),
    topButtons: [...new Set(top)],
    errors: log.filter((l) => l.startsWith('[pageerror]') || /\bqrc:.*(Error|TypeError)/.test(l)).slice(0, 20),
  };
  console.log(name, JSON.stringify({ nodes: tree.length, named: named.length, unique: names.size, enable }));
  await browser.close();
}
writeFileSync(join(outDir, 'summary.json'), JSON.stringify(summary, null, 1));
