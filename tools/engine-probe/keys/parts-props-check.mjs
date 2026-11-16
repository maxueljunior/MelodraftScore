// Lote H of docs/TABLET.md: Parts and Project properties on a touch tablet, by taps, in Chrome's emulation. For each
// size: each dialog opens inside the page (no moving it sideways or up and down), nothing goes past its right edge (the
// dialog's own check, "overflow"), and its buttons are inside the dialog and the screen, below the list. Parts:
// "Create new part" and each part's "···" inside the dialog; a tap on "Create new part" adds a part; with more parts
// than the list shows, a finger moves the list; Close closes it. Project properties: each name beside its field inside
// the dialog, the file's version, revision and API level inside it (one below the other upright); a finger moves the
// list; a tap on "New property" adds a row, shown in the list; Cancel closes it. Where things are comes from the app's
// log ("parts layout:", "properties layout:", PartsDialog.qml and ProjectPropertiesDialog.qml), in the screen's logical
// px. With `desktop` (1600 × 1000, a mouse), only screenshots of the score and the two dialogs, to compare with the
// ones of the build before. Screenshots go to <outDir>.
// Expects `npm run dev:wasm` on port 8091.
// Usage: node tools/engine-probe/keys/parts-props-check.mjs <outDir> [device ...]   (tablet tablet-land tab tab-land desktop)
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const [outArg, ...deviceArgs] = process.argv.slice(2);
const outDir = resolve(outArg ?? '.cache/parts-props-check');
mkdirSync(outDir, { recursive: true });
const SCORE = resolve('tests/fixtures/canvas/triumph.mscz');
const DEVICES = {
  tablet: { viewport: { width: 820, height: 1180 }, deviceScaleFactor: 2, upright: true },
  'tablet-land': { viewport: { width: 1180, height: 820 }, deviceScaleFactor: 2, upright: false },
  tab: { viewport: { width: 640, height: 1024 }, deviceScaleFactor: 2.5, upright: true },
  'tab-land': { viewport: { width: 1024, height: 640 }, deviceScaleFactor: 2.5, upright: false },
  desktop: { viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1, desktop: true },
};
const names = deviceArgs.length ? deviceArgs : Object.keys(DEVICES).filter((n) => n !== 'desktop');

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};

const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
});

const inside = (r, box) => Boolean(r && box) && r[0] >= box[0] - 1 && r[0] + r[2] <= box[0] + box[2] + 1;
const insideFully = (r, box) => inside(r, box) && r[1] >= box[1] - 1 && r[1] + r[3] <= box[1] + box[3] + 1;
const J = (v) => JSON.stringify(v);

for (const name of names) {
  const d = DEVICES[name];
  const context = await browser.newContext(d.desktop
    ? { viewport: d.viewport, deviceScaleFactor: 1, locale: 'en-US' }
    : { viewport: d.viewport, deviceScaleFactor: d.deviceScaleFactor, isMobile: true, hasTouch: true, locale: 'en-US' });
  const page = await context.newPage();
  const log = [];
  const errors = [];
  page.on('console', (m) => log.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  const wait = (ms) => page.waitForTimeout(ms);
  const shot = (n) => page.screenshot({ path: join(outDir, `${name}-${n}.png`) });
  const dispatch = (action) => page.evaluate((a) => window.muapi.Module.ccall('dispatchAction', null, ['string'], [a]), action);

  await page.goto('http://localhost:8091/', { waitUntil: 'commit' });
  await page.locator('#open:not([disabled])').waitFor({ timeout: 180_000 });
  await wait(1500);
  await page.locator('#file').setInputFiles(SCORE);
  await page.waitForFunction(() => document.querySelector('#status').textContent === 'triumph.mscz', null, { timeout: 60_000 });
  await wait(2500);

  if (d.desktop) {
    await shot('0-score');
    await dispatch('parts');
    await wait(3000);
    await shot('1-parts');
    await page.keyboard.press('Escape');
    await wait(1500);
    await dispatch('project-properties');
    await wait(3000);
    await shot('2-properties');
    await page.keyboard.press('Escape');
    await wait(1500);
    await shot('3-score-after');
    check(`${name}: no page error`, errors.length === 0, errors.join(' | '));
    writeFileSync(join(outDir, `${name}.console.log`), log.join('\n'));
    await context.close();
    continue;
  }

  const cdp = await context.newCDPSession(page);
  const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id, radiusX: 4, radiusY: 4, force: 1 })) });
  const top = async () => page.evaluate(() => document.querySelector('#screen').getBoundingClientRect().top);
  const onPage = async ([x, y]) => [Math.round(x * 1.5), Math.round((await top()) + y * 1.5)];
  const center = (r) => [r[0] + r[2] / 2, r[1] + r[3] / 2];
  const tap = async (logical, ms = 1200) => {
    const [x, y] = await onPage(logical);
    await touch('touchStart', [[x, y]]);
    await wait(60);
    await touch('touchEnd', []);
    await wait(ms);
  };
  // One finger moved and held still before it lifts: no flick
  const slide = async (from, to, ms = 900) => {
    const [x1, y1] = await onPage(from);
    const [x2, y2] = await onPage(to);
    await touch('touchStart', [[x1, y1]]);
    for (let i = 1; i <= 24; i++) {
      await touch('touchMove', [[x1 + ((x2 - x1) * i) / 24, y1 + ((y2 - y1) * i) / 24]]);
      await wait(16);
    }
    await wait(300);
    await touch('touchEnd', []);
    await wait(ms);
  };
  let seen = 0;
  // The newest line with this start logged after the last read
  const next = async (prefix, ms = 6000) => {
    for (let t = 0; t < ms; t += 200) {
      for (let i = log.length - 1; i >= seen; i--) {
        const at = log[i].indexOf(prefix);
        if (at >= 0) {
          seen = log.length;
          return JSON.parse(log[i].slice(at + prefix.length, log[i].lastIndexOf('}') + 1));
        }
      }
      await wait(200);
    }
    return null;
  };
  const screen = [0, 0, d.viewport.width / 1.5, (d.viewport.height - (await top())) / 1.5];
  const buttonsInSight = (label, l, keys) => {
    const bad = keys.filter((k) => !(insideFully(l[k], l.dialog) && insideFully(l[k], screen)));
    check(`${label} in sight`, bad.length === 0, keys.map((k) => `${k} ${J(l[k])}`).join(' ') + ` in ${J(l.dialog)}`);
  };

  // Parts
  seen = log.length;
  await dispatch('parts');
  let p = await next('parts layout: ', 10000);
  check(`${name}: Parts logs its layout, laid out at the size it got`, Boolean(p) && Boolean(p.close));
  if (p) {
    await shot('parts-1');
    check(`${name}: Parts is inside the page`, insideFully(p.dialog, screen), `${J(p.dialog)} in ${J(screen)}`);
    // The line under "NAME" runs from edge to edge by negative margins (the tag's PartsView, clipped by the dialog, on a
    // desktop too): not a control, not counted
    const past = p.overflow.items.filter((s) => !s.startsWith('SeparatorLine'));
    check(`${name}: Parts, nothing past the right edge`, p.overflow.count - (p.overflow.items.length - past.length) === 0,
      `${p.overflow.count} of width ${p.overflow.width}: ${p.overflow.items.join('; ')}`);
    check(`${name}: "Create new part" inside the dialog`, insideFully(p.create, p.dialog), `${J(p.create)}${p.stacked ? ', below the title' : ''}`);
    check(`${name}: each part's "···" inside the dialog`, p.menus.length > 0 && p.menus.every((m) => insideFully(m, p.dialog)), `${p.parts} parts: ${J(p.menus)}`);
    buttonsInSight(`${name}: Close, Open all and Open selected`, p, ['close', 'openAll', 'openSelected']);
    check(`${name}: Parts, the list above the buttons, with room for two parts`, p.list[1] + p.list[3] <= p.close[1] + 1 && p.list[3] >= 2 * 42,
      `list ${J(p.list)} close ${J(p.close)}`);
    // Create new part, until the list has more than it shows (at most twelve)
    const before = p.parts;
    for (let i = 0; i < 12; i++) {
      seen = log.length;
      await tap(center(p.create), 1500);
      const n = await next('parts layout: ');
      if (!n || n.closed) {
        check(`${name}: "Create new part" ${i + 1} adds a part`, false, n ? 'closed' : 'nothing logged');
        break;
      }
      p = n;
      if (i === 0) {
        check(`${name}: a tap on "Create new part" adds a part`, p.parts === before + 1, `${before} → ${p.parts}`);
        await shot('parts-2-created');
      }
      if (p.listContentHeight > p.list[3] + 20) {
        break;
      }
    }
    if (p.listContentHeight > p.list[3] + 20) {
      // the newest part is in sight at the end; the list moves back up under a finger
      const y0 = p.listContentY;
      seen = log.length;
      await slide([p.list[0] + p.list[2] / 2, p.list[1] + 20], [p.list[0] + p.list[2] / 2, p.list[1] + p.list[3] - 10]);
      const s = await next('parts layout: ');
      check(`${name}: a finger moves the list of parts`, Boolean(s) && s.listContentY !== y0, `contentY ${y0} → ${s ? s.listContentY : '?'}`);
      if (s) {
        p = s;
      }
      await shot('parts-3-scrolled');
    } else {
      check(`${name}: a finger moves the list of parts`, false, `the list still shows every part (${p.parts}, ${p.listContentHeight} in ${p.list[3]})`);
    }
    buttonsInSight(`${name}: with ${p.parts} parts, Close, Open all and Open selected`, p, ['close', 'openAll', 'openSelected']);
    seen = log.length;
    await tap(center(p.close), 1500);
    const c = await next('parts layout: ');
    check(`${name}: Close closes Parts`, Boolean(c && c.closed));
  }

  // Project properties
  seen = log.length;
  await dispatch('project-properties');
  let q = await next('properties layout: ', 10000);
  check(`${name}: Project properties logs its layout`, Boolean(q), q ? (q.compact ? 'laid out at the size it got' : 'fits the page: the tag\'s layout') : '');
  if (q) {
    await shot('props-1');
    check(`${name}: Project properties is inside the page`, insideFully(q.dialog, screen), `${J(q.dialog)} in ${J(screen)}`);
    check(`${name}: Project properties, nothing past the right edge`, q.overflow.count === 0, `${q.overflow.count} of width ${q.overflow.width}: ${q.overflow.items.join('; ')}`);
    const f = q.first;
    check(`${name}: the first name beside its field, inside the dialog`, Boolean(f && f.name && f.field) && f.name[0] + f.name[2] <= f.field[0]
      && inside(f.field, q.dialog) && inside(f.remove, q.dialog), `name width ${q.nameWidth}: ${J(f)}`);
    const infos = ['filePath', 'openLocation', 'version', 'revision', 'apiLevel'];
    check(`${name}: the file's details inside the dialog`, infos.every((k) => inside(q[k], q.dialog)), infos.map((k) => `${k} ${J(q[k])}`).join(' '));
    check(`${name}: version, revision and API level ${q.narrow ? 'one below the other' : 'in one row'}`,
      Boolean(q.version && q.revision && q.apiLevel) && (q.narrow ? q.revision[1] > q.version[1] && q.apiLevel[1] > q.revision[1]
        : Math.abs(q.revision[1] - q.version[1]) < 4 && Math.abs(q.apiLevel[1] - q.version[1]) < 4), `narrow ${q.narrow}`);
    buttonsInSight(`${name}: New property, OK and Cancel`, q, ['newProperty', 'ok', 'cancel']);
    check(`${name}: Project properties, the list above the buttons`, q.list[1] + q.list[3] <= q.newProperty[1] + 1, `list ${J(q.list)} new ${J(q.newProperty)}`);
    if (q.listContentHeight > q.list[3] + 20) {
      const y0 = q.listContentY;
      seen = log.length;
      // a finger on the names, which are not fields
      const x = q.first.name[0] + 20;
      await slide([x, q.list[1] + q.list[3] - 20], [x, q.list[1] + 20]);
      const s = await next('properties layout: ');
      check(`${name}: a finger moves the list of fields`, Boolean(s) && s.listContentY > y0, `contentY ${y0} → ${s ? s.listContentY : '?'}`);
      if (s) {
        q = s;
      }
      await shot('props-2-scrolled');
    }
    const count = q.count;
    seen = log.length;
    await tap(center(q.newProperty), 1500);
    const n = await next('properties layout: ');
    check(`${name}: a tap on "New property" adds a row, in sight`, Boolean(n) && n.count === count + 1 && n.lastIsNew
      && Boolean(n.last && n.last.name && n.last.field) && insideFully(n.last.field, n.list) && inside(n.last.remove, n.dialog),
    n ? `${count} → ${n.count}, last ${J(n.last)} in ${J(n.list)}` : 'nothing logged');
    await shot('props-3-new');
    if (n) {
      q = n;
    }
    buttonsInSight(`${name}: after it, New property, OK and Cancel`, q, ['newProperty', 'ok', 'cancel']);
    seen = log.length;
    await tap(center(q.cancel), 1500);
    const c = await next('properties layout: ');
    check(`${name}: Cancel closes Project properties`, Boolean(c && c.closed));
  }
  check(`${name}: no page error`, errors.length === 0, errors.join(' | '));
  writeFileSync(join(outDir, `${name}.console.log`), log.join('\n'));
  await context.close();
}

await browser.close();
writeFileSync(join(outDir, 'results.json'), JSON.stringify(results, null, 2));
const failed = results.filter((r) => !r.ok).length;
console.log(`${results.length - failed} of ${results.length} passed`);
process.exit(failed ? 1 : 0);
