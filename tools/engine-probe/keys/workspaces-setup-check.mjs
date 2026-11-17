// Lote M of docs/TABLET.md: Workspaces, Create workspace and Playback setup on a touch tablet, by taps, in Chrome's
// emulation. For each size and dialog: it opens inside the page (no moving it sideways or up and down), nothing goes past
// its right edge (the dialog's own check, "overflow"), and its buttons are inside the dialog and the screen, below the
// list. Workspaces: the title, "Save layout as new workspace" and Remove inside the dialog (the two buttons below the
// title where they don't fit beside it), the description inside, at least two rows of the list, a tap on a workspace
// selects it, Cancel closes it (nothing applied). Create workspace: the name's field as wide as the dialog, Create and
// Cancel in sight, Cancel closes it. Playback setup: the list of profiles and "Settings" (below the list upright, beside
// it on its side), a tap on another profile shows "Activate this profile" in sight beside OK, OK closes it (nothing
// activated). Where things are comes from the app's log ("workspaces layout:", "new workspace layout:", "playback setup
// layout:", WorkspacesDialog.qml, NewWorkspaceDialog.qml and SoundProfilesDialog.qml), in the screen's logical px. With
// `desktop` (1600 × 1000, a mouse), only screenshots of the score and the three dialogs, to compare with the ones of the
// build before. Screenshots go to <outDir>.
// Expects `npm run dev:wasm` on port 8091.
// Usage: node tools/engine-probe/keys/workspaces-setup-check.mjs <outDir> [device ...]   (tablet tablet-land tab tab-land desktop)
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const [outArg, ...deviceArgs] = process.argv.slice(2);
const outDir = resolve(outArg ?? '.cache/workspaces-setup-check');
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
    const dialogs = [['1-workspaces', 'configure-workspaces'], ['2-newworkspace', 'create-workspace'], ['3-playbacksetup', 'playback-setup']];
    for (const [n, action] of dialogs) {
      await dispatch(action);
      await wait(3000);
      await shot(n);
      await page.keyboard.press('Escape');
      await wait(1500);
    }
    await shot('4-score-after');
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
  const common = (label, l) => {
    check(`${name}: ${label} is inside the page`, insideFully(l.dialog, screen), `${J(l.dialog)} in ${J(screen)}${l.compact ? ', laid out at the size it got' : ', fits: the tag\'s layout'}`);
    check(`${name}: ${label}, nothing past the right edge, no moving it sideways`, l.overflow.count === 0 && !l.panSideways,
      `${l.overflow.count} of width ${l.overflow.width}: ${l.overflow.items.join('; ')}; panSideways ${l.panSideways}`);
  };

  // Create workspace (first: a tap on Create makes a second workspace, so Workspaces has one to select)
  seen = log.length;
  await dispatch('create-workspace');
  const n = await next('new workspace layout: ', 10000);
  check(`${name}: Create workspace logs its layout`, Boolean(n) && Boolean(n.create));
  if (n) {
    await shot('newworkspace-1');
    common('Create workspace', n);
    check(`${name}: the name's field as wide as the dialog`, inside(n.field, n.dialog) && n.field[2] >= n.dialog[2] - 2, `field ${J(n.field)} in ${J(n.dialog)}`);
    buttonsInSight(`${name}: Create and Cancel`, n, ['create', 'cancel']);
    seen = log.length;
    await tap(center(n.createEnabled ? n.create : n.cancel), 2000);
    const c = await next('new workspace layout: ');
    check(`${name}: ${n.createEnabled ? 'Create' : 'Cancel'} closes Create workspace`, Boolean(c && c.closed));
  }

  // Workspaces
  seen = log.length;
  await dispatch('configure-workspaces');
  let w = await next('workspaces layout: ', 10000);
  check(`${name}: Workspaces logs its layout`, Boolean(w) && Boolean(w.select));
  if (w) {
    await shot('workspaces-1');
    common('Workspaces', w);
    check(`${name}: the title, "Save layout as new workspace" and Remove inside the dialog`,
      ['title', 'create', 'remove'].every((k) => insideFully(w[k], w.dialog))
        && (!w.stacked || (w.create[1] >= w.title[1] + w.title[3] && w.remove[1] >= w.title[1] + w.title[3])),
      `title ${J(w.title)} create ${J(w.create)} remove ${J(w.remove)}${w.stacked ? ', the buttons below the title' : ', side by side'}`);
    check(`${name}: the description inside the dialog`, insideFully(w.description, w.dialog), `${J(w.description)}, ${w.descriptionLines} lines`);
    check(`${name}: Workspaces, the list above the buttons, with at least two rows`, Boolean(w.list) && w.list[1] + w.list[3] <= w.select[1] + 1
      && w.list[3] >= 2 * 46 && w.rows.length >= Math.min(2, w.count), `list ${J(w.list)}, ${w.rows.length} of ${w.count} rows in sight, select ${J(w.select)}`);
    check(`${name}: each row in sight inside the dialog`, w.rows.every((r) => inside(r.rect, w.dialog)), J(w.rows.map((r) => r.rect)));
    buttonsInSight(`${name}: Select and Cancel`, w, ['select', 'cancel']);
    if (w.listContentHeight > w.list[3] + 20) {
      const y0 = w.listContentY;
      seen = log.length;
      await slide([w.list[0] + 40, w.list[1] + w.list[3] - 10], [w.list[0] + 40, w.list[1] + 20]);
      const s = await next('workspaces layout: ');
      check(`${name}: a finger moves the list of workspaces`, Boolean(s) && s.listContentY !== y0, `contentY ${y0} → ${s ? s.listContentY : '?'}`);
      if (s) {
        w = s;
      }
    }
    const other = w.rows.find((r) => !r.selected);
    if (other) {
      seen = log.length;
      await tap([other.rect[0] + 60, other.rect[1] + other.rect[3] / 2], 1500);
      const s = await next('workspaces layout: ');
      const now = s && s.rows.find((r) => r.name === other.name);
      check(`${name}: a tap on "${other.name}" selects it`, Boolean(now && now.selected), s ? J(s.rows.map((r) => `${r.name}${r.selected ? '*' : ''}`)) : 'nothing logged');
      if (s) {
        w = s;
        await shot('workspaces-2-selected');
      }
    }
    seen = log.length;
    await tap(center(w.cancel), 1500);
    const c = await next('workspaces layout: ');
    check(`${name}: Cancel closes Workspaces`, Boolean(c && c.closed));
  }

  // Playback setup
  seen = log.length;
  await dispatch('playback-setup');
  let p = await next('playback setup layout: ', 10000);
  check(`${name}: Playback setup logs its layout`, Boolean(p) && Boolean(p.ok));
  if (p) {
    await shot('playbacksetup-1');
    common('Playback setup', p);
    check(`${name}: Playback setup, "Settings" ${p.narrow ? 'below' : 'beside'} the list of profiles`, Boolean(p.list && p.settingsTitle && p.defaultCheckBox)
      && (p.narrow ? p.settingsTitle[1] >= p.list[1] + p.list[3] : p.settingsTitle[0] >= p.list[0] + p.list[2])
      && ['profilesTitle', 'list', 'settingsTitle', 'defaultCheckBox'].every((k) => insideFully(p[k], p.dialog)),
    `list ${J(p.list)} settings ${J(p.settingsTitle)} checkbox ${J(p.defaultCheckBox)}`);
    check(`${name}: each profile inside the list`, p.rows.length > 0 && p.rows.every((r) => insideFully(r.rect, p.list) || p.listContentHeight > p.list[3]),
      J(p.rows.map((r) => `${r.title}${r.active ? ' (active)' : ''} ${J(r.rect)}`)));
    check(`${name}: the settings above OK`, p.defaultCheckBox[1] + p.defaultCheckBox[3] <= p.ok[1] + 1 && p.list[1] + p.list[3] <= p.ok[1] + 1,
      `checkbox ${J(p.defaultCheckBox)} list ${J(p.list)} ok ${J(p.ok)}`);
    buttonsInSight(`${name}: OK`, p, ['ok']);
    const other = p.rows.find((r) => !r.active && r.enabled && r.rect);
    if (other) {
      seen = log.length;
      await tap(center(other.rect), 1500);
      const s = await next('playback setup layout: ');
      check(`${name}: a tap on "${other.title}" selects it, "Activate this profile" beside OK`, Boolean(s && s.activate)
        && s.rows.some((r) => r.title === other.title && r.selected) && s.activate[0] + s.activate[2] <= s.ok[0] + 1,
      s ? `activate ${J(s.activate)} ok ${J(s.ok)}` : 'nothing logged');
      if (s) {
        p = s;
        buttonsInSight(`${name}: Activate this profile and OK`, p, ['activate', 'ok']);
        await shot('playbacksetup-2-selected');
      }
    } else {
      // On the web MuseSounds can't be chosen (no Muse Hub): its row is greyed out, as in the app without it
      console.log(`NOTE  ${name}: no other profile can be chosen: ${J(p.rows.map((r) => `${r.title}${r.enabled ? '' : ' (disabled)'}`))}`);
    }
    seen = log.length;
    await tap(center(p.ok), 1500);
    const c = await next('playback setup layout: ');
    check(`${name}: OK closes Playback setup`, Boolean(c && c.closed));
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
