// Item 7a4 (docs/PARIDADE.md): the small targets inside the dialogs on a tablet, and the top row of Home > Plugins.
// Opens the dialogs of item 7a1's survey (keys/dialogs-check.mjs) on the desktop of the other checks and on the four
// tablets of items 4a and 4b, and asks the app for every target of its shown windows (_parityDumpTargets,
// src/web/appshell/internal/webtouchtargets.cpp): the check boxes, radio buttons, number fields and their arrows,
// buttons and the rest, each with the place a finger is taken by it (a QML item's contains(), with a MouseArea's
// margins or a mask; a widget's own click rectangle), in CSS px. Then, on the tablets:
//   - every check box and radio button of the dialogs (QML and widget) takes a finger at least 44 px high (the
//     criterion of item 4a), and on the desktop they are as in the tag (28 logical px for a QML check box, 20 for a
//     radio button);
//   - a finger off the box, inside the new target and outside the old one, checks a widget radio button (Create
//     tuplet), and a QML radio button and check box (Export);
//   - a finger on a number field brings the stepper beside it (QML: Insert measures; widget: Create tuplet's ratio),
//     whose buttons are at least 44 px and step the value up and down; and the dialog's first focus alone doesn't;
//   - Home > Plugins on the iPad upright: the title shown, above the search and the category list, which are inside
//     the page; on the desktop the tag's row (the title beside the search).
// Keeps everything in <outDir>/targets.json, the table in <outDir>/targets.md and the checks in <outDir>/results.json,
// and a screenshot of each step. Expects `npm run dev:wasm` on port 8091.
// Usage: node tools/engine-probe/keys/targets-check.mjs <outDir> [device ...] [--only=<case,case>] [--no-survey]
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';

const args = process.argv.slice(2);
const outDir = resolve(args.find((a) => !a.startsWith('--')) ?? '.cache/targets-check');
mkdirSync(outDir, { recursive: true });
const only = (args.find((a) => a.startsWith('--only='))?.slice(7).split(',')) ?? null;
const survey = !args.includes('--no-survey');
const BASE = process.env.BASE ?? 'http://localhost:8091/';
const SCORE = resolve(process.env.SCORE ?? 'tests/fixtures/editor/real-wizard.mscz');
const FINGER = 44;

const DEVICES = {
  desktop: { viewport: { width: 1600, height: 1000 } },
  ipad: { viewport: { width: 820, height: 1180 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  'ipad-land': { viewport: { width: 1180, height: 820 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  tab: { viewport: { width: 640, height: 1024 }, deviceScaleFactor: 2.5, isMobile: true, hasTouch: true },
  'tab-land': { viewport: { width: 1024, height: 640 }, deviceScaleFactor: 2.5, isMobile: true, hasTouch: true },
};
const deviceNames = args.filter((a) => !a.startsWith('--')).slice(1);
const devices = deviceNames.length ? deviceNames : Object.keys(DEVICES);

// The dialogs of item 7a1's survey (keys/dialogs-check.mjs), but the question of File > Close (no targets of its own)
const CASES = [
  { id: 'newscore', action: 'file-new', kind: 'qml', home: true },
  { id: 'preferences', action: 'preference-dialog', kind: 'qml' },
  { id: 'style', action: 'edit-style', kind: 'widget' },
  { id: 'pagesettings', action: 'page-settings', kind: 'widget' },
  { id: 'parts', action: 'parts', kind: 'qml' },
  { id: 'export', action: 'file-export', kind: 'qml' },
  { id: 'properties', action: 'project-properties', kind: 'qml' },
  { id: 'instruments', action: 'instruments', kind: 'qml' },
  { id: 'masterpalette', action: 'masterpalette', kind: 'widget' },
  { id: 'specialchars', action: 'show-keys', kind: 'widget', select: 'text' },
  { id: 'workspaces', action: 'configure-workspaces', kind: 'qml' },
  { id: 'newworkspace', action: 'create-workspace', kind: 'qml' },
  { id: 'playbacksetup', action: 'playback-setup', kind: 'qml' },
  { id: 'grid', action: 'config-raster', kind: 'qml' },
  { id: 'transpose', action: 'transpose', kind: 'widget', select: 'note' },
  { id: 'breaks', action: 'measures-per-system', kind: 'widget', select: 'all' },
  { id: 'insertmeasures', action: 'insert-measures', kind: 'qml', select: 'note' },
  { id: 'staffproperties', action: 'staff-properties', kind: 'widget', select: 'note' },
  { id: 'measureproperties', action: 'measure-properties', kind: 'widget', select: 'note' },
  { id: 'tuplet', action: 'tuplet-dialog', kind: 'widget', select: 'note' },
  { id: 'selectmore', action: 'select-dialog', kind: 'widget', select: 'note' },
];

const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
});

async function session(name) {
  const d = DEVICES[name];
  const context = await browser.newContext({ ...d, locale: 'en-US' });
  await context.addInitScript(() => {
    delete window.showSaveFilePicker;
    window.showSaveFilePicker = undefined;
  });
  const page = await context.newPage();
  const errors = [];
  const log = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => log.push(m.text()));
  const cdp = d.hasTouch ? await context.newCDPSession(page) : null;
  const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', {
    type, touchPoints: points.map(([x, y], id) => ({ x, y, id, radiusX: 4, radiusY: 4, force: 1 })),
  });
  const s = {
    page, errors, log, d, name, scale: 1, screen: { x: 0, y: 0 },
    async load() {
      await page.goto(BASE, { waitUntil: 'commit' });
      await page.locator('#open:not([disabled])').waitFor({ timeout: 180_000 });
      await page.waitForTimeout(1500);
      s.scale = await page.evaluate(() => Number(window.muapi?.Module?.ENV?.QT_SCALE_FACTOR ?? 1) || 1);
      s.screen = await page.evaluate(() => {
        const r = document.querySelector('#screen').getBoundingClientRect();
        return { x: r.x, y: r.y };
      });
    },
    async score() {
      await page.locator('#file').setInputFiles(SCORE);
      await page.waitForFunction((n) => document.querySelector('#status').textContent === n, basename(SCORE), { timeout: 60_000 });
      await page.waitForTimeout(2500);
    },
    async tap([x, y], wait = 900) {
      if (cdp) {
        await touch('touchStart', [[x, y]]);
        await page.waitForTimeout(60);
        await touch('touchEnd', []);
      } else {
        await page.mouse.click(x, y);
      }
      await page.waitForTimeout(wait);
    },
    async key(k, wait = 700) {
      await page.keyboard.press(k);
      await page.waitForTimeout(wait);
    },
    async dispatch(code, wait = 2500) {
      await page.evaluate((c) => window.muapi.Module.ccall('dispatchAction', null, ['string'], [c]), code);
      await page.waitForTimeout(wait);
    },
    // The app's targets of its shown windows, in CSS px of the page (labels: also the texts shown, and the main window)
    async targets(labels = false) {
      const before = s.log.length;
      await page.evaluate((l) => window.muapi.Module.ccall('parityDumpTargets', null, ['number'], [l ? 1 : 0]), labels);
      await page.waitForTimeout(300);
      const line = s.log.slice(before).find((l) => l.includes('parity targets: '));
      if (!line) throw new Error('no targets from the app');
      const json = line.slice(line.indexOf('parity targets: ') + 16);
      const data = JSON.parse(json.slice(0, json.lastIndexOf('}') + 1));
      // Qt's windows on the page (.qt-window in the shadow roots): each window's place in CSS px, by which the app's
      // logical coordinates are put on the page (the offset of Qt's screen from the page is read, not assumed)
      const dom = await page.evaluate(() => {
        const found = [];
        const walk = (root) => {
          for (const e of root.querySelectorAll('*')) {
            if (typeof e.className === 'string' && e.className.split(' ').includes('qt-window')) {
              const r = e.getBoundingClientRect();
              if (r.width > 0 && r.height > 0) found.push([r.x, r.y, r.width, r.height]);
            }
            if (e.shadowRoot) walk(e.shadowRoot);
          }
        };
        walk(document);
        return found;
      });
      for (const w of data.windows) {
        const [gx, gy, gw, gh] = w.geometry;
        const match = dom.map((d) => ({ d, e: Math.abs(d[2] - gw * s.scale) + Math.abs(d[3] - gh * s.scale) + Math.abs(d[0] - gx * s.scale - s.screen.x) / 1000 }))
          .sort((a, b) => a.e - b.e)[0];
        const off = match && match.e < 6 ? [match.d[0] - gx * s.scale, match.d[1] - gy * s.scale] : [s.screen.x, s.screen.y];
        const css = (r) => r && [off[0] + r[0] * s.scale, off[1] + r[1] * s.scale, r[2] * s.scale, r[3] * s.scale].map((v) => Math.round(v * 10) / 10);
        w.css = css(w.geometry);
        for (const it of w.items) {
          it.cssRect = css(it.rect);
          it.cssHit = css(it.hit);
          it.cssShown = css(it.shown);
        }
      }
      return data;
    },
    async shot(file) {
      await page.screenshot({ path: join(outDir, `${name}-${file}.png`), scale: 'css' });
    },
    close: () => context.close(),
  };
  return s;
}

async function select(s, how) {
  if (!how) return;
  await s.key('Escape', 300);
  if (how === 'all') {
    await s.dispatch('notation-select-all', 800);
    return;
  }
  await s.dispatch('first-element', 500);
  await s.dispatch('notation-move-right', 800);
  if (how === 'text') await s.dispatch('staff-text', 1200);
}

// What a target is, for the table: the QML type (CheckBox, RoundedRadioButton, the arrows of ValueAdjustControl,
// FlatButton...) or the widget's kind (checkbox, radio, spin-up...)
function kindOf(it) {
  if (it.kind !== 'quick') return `widget ${it.kind}`;
  if (it.name === 'webTouchStepperUp' || it.name === 'webTouchStepperDown') return 'QML stepper';
  // the control itself (a RoundedRadioButton is a RadioDelegate), or a MouseArea of a control (a CheckBox's); any
  // other item of a control is named with its class
  if (it.class === 'QQuickMouseArea' || it.class.startsWith(`${it.type}_QML`)) return `QML ${it.type}`;
  return `QML ${it.type || it.class} (${it.class.replace(/_QML.*/, '')})`;
}

const CHECKS = new Set(['QML CheckBox', 'QML RoundedRadioButton', 'widget checkbox', 'widget radio', 'widget button', 'widget spinbox']);
// Texts and icons take the mouse for their tooltips and links: not targets
const NOT_TARGETS = new Set(['StyledTextLabel', 'StyledIconLabel']);

// The dialog's windows: all but the main window (and the page's own popups of the main window, none here)
const dialogItems = (data) => data.windows.filter((w) => !w.main).flatMap((w) => w.items.map((it) => ({ ...it, window: w.title || w.class, win: w.css })));
// Wholly shown on the page (not cut by a scroll area or the page's edge): only those are counted
function wholly(s, it) {
  const [x, y, w, h] = it.cssShown;
  const [hx, hy, hw, hh] = it.cssHit;
  const { width: W, height: H } = s.d.viewport;
  return w > 0 && h > 0 && Math.abs(w - hw) < 1 && Math.abs(h - hh) < 1 && hx >= 0 && hy >= 0 && hx + hw <= W && hy + hh <= H;
}

const records = [];
const skipped = [];
const checks = [];
const check = (name, ok, detail = '') => {
  checks.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};

async function closeDialogs(s, baseline) {
  for (let i = 0; i < 4; i++) {
    const data = await s.targets();
    if (data.windows.filter((w) => !w.main).length <= baseline) return true;
    await s.key('Escape', 900);
  }
  return false;
}

// The survey: each dialog's targets, by kind
async function surveyDevice(s) {
  let baseline = (await s.targets()).windows.filter((w) => !w.main).length;
  for (const c of CASES.filter((x) => x.home && (!only || only.includes(x.id)))) {
    await s.dispatch(c.action, 3000);
    const data = await s.targets();
    records.push({ device: s.name, id: c.id, items: dialogItems(data) });
    await s.shot(c.id);
    await closeDialogs(s, baseline);
  }
  await s.score();
  baseline = (await s.targets()).windows.filter((w) => !w.main).length;
  for (const c of CASES.filter((x) => !x.home && (!only || only.includes(x.id)))) {
    await select(s, c.select);
    await s.dispatch(c.action, 3000);
    const data = await s.targets();
    const items = dialogItems(data);
    records.push({ device: s.name, id: c.id, items });
    console.log(`  ${c.id}: ${items.length} targets`);
    await s.shot(c.id);
    if (!(await closeDialogs(s, baseline))) {
      console.log(`  (${c.id}: page loaded again)`);
      await s.load();
      await s.score();
      baseline = (await s.targets()).windows.filter((w) => !w.main).length;
    }
  }
}

const centre = (r) => [Math.round(r[0] + r[2] / 2), Math.round(r[1] + r[3] / 2)];

// A finger off the box of a check box or radio button: inside the new target, outside the old one (the tag's: the
// box and its text, 30 CSS px high for a radio button; 42 for a QML check box), below the box. The finger goes near
// the left of the target (the box's side), where it is shown on the page (a narrowed dialog shows its left part)
const inside = (r, [x, y]) => x >= r[0] && x <= r[0] + r[2] && y >= r[1] && y <= r[1] + r[3];
async function fingerOffTheBox(s, label, pick, offset) {
  let data = await s.targets();
  // not where a scroll bar lies over the target (the scroll bars of a dialog narrowed by items 4a and 4b, over the
  // bottom of its content): there, above the box instead
  const bars = dialogItems(data).filter((it) => it.type === 'StyledScrollBar');
  const at = (it, dy) => [Math.round(it.cssRect[0] + Math.min(it.cssRect[2] / 2, 20)), Math.round(it.cssRect[1] + it.cssRect[3] / 2) + dy];
  const point = (it) => (bars.some((b) => inside(b.cssShown, at(it, offset))) ? at(it, -offset) : at(it, offset));
  const target = dialogItems(data).find((it) => pick(it) && inside(it.win, point(it)) && inside(it.cssShown, point(it)) && inside([0, 0, s.d.viewport.width, s.d.viewport.height], point(it)));
  if (!target) {
    // none shown where a finger can reach it without moving the dialog (a narrowed dialog shows its left part): not tried
    console.log(`  ${s.name} ${label}: none in view, not tried`);
    skipped.push(`${s.name} ${label}`);
    return;
  }
  const before = target.checked;
  await s.tap(point(target), 1200);
  data = await s.targets();
  const after = dialogItems(data).find((it) => it.kind === target.kind && it.label === target.label && it.type === target.type && it.name === target.name
    && Math.abs(it.cssRect[1] - target.cssRect[1]) < 2);
  const dy = point(target)[1] - at(target, 0)[1];
  check(`${s.name} ${label}: a finger ${Math.abs(dy)} px ${dy > 0 ? 'below' : 'above'} the box's middle ${target.kind === 'quick' ? 'toggles' : 'checks'} it`, Boolean(after) && after.checked !== before,
    `checked ${before} -> ${after?.checked}; "${target.label}", rect ${target.cssRect.join(',')}, finger's target ${target.cssHit.join(',')}`);
}

async function functional(s) {
  const tablet = Boolean(s.d.hasTouch);
  // Create tuplet: a widget radio button ("Ratio") by a finger 18 px below its box; the ratio's stepper
  await s.score();
  await select(s, 'note');
  await s.dispatch('tuplet-dialog', 3000);
  await s.shot('f-tuplet');
  let data = await s.targets();
  let items = dialogItems(data);
  check(`${s.name} tuplet: no stepper at the dialog's first focus`, !items.some((it) => it.name?.startsWith('webTouchStepper')));
  if (tablet) {
    await fingerOffTheBox(s, 'tuplet "Ratio" radio button', (it) => it.kind === 'radio' && it.label === 'Ratio' && !it.checked, 18);
    const spin = items.find((it) => it.kind === 'spinbox');
    if (spin) {
      await s.tap(centre([spin.cssRect[0], spin.cssRect[1], spin.cssRect[2] * 0.4, spin.cssRect[3]]), 1200);
      await s.shot('f-tuplet-stepper');
      data = await s.targets();
      items = dialogItems(data);
      const up = items.find((it) => it.name === 'webTouchStepperUp');
      const down = items.find((it) => it.name === 'webTouchStepperDown');
      check(`${s.name} tuplet: a finger on the ratio brings the stepper beside it`, Boolean(up && down), up ? `up ${up.cssHit.join(',')}` : 'none');
      if (up && down) {
        check(`${s.name} tuplet: the stepper's buttons at least ${FINGER} px`, [up, down].every((b) => b.cssHit[2] >= FINGER && b.cssHit[3] >= FINGER), `${up.cssHit[2]}x${up.cssHit[3]}`);
        const value = () => dialogItems(data).find((it) => it.kind === 'spinbox' && Math.abs(it.cssRect[1] - spin.cssRect[1]) < 2 && Math.abs(it.cssRect[0] - spin.cssRect[0]) < 2)?.label;
        const v0 = value();
        await s.tap(centre(up.cssHit), 900);
        await s.tap(centre(up.cssHit), 900);
        data = await s.targets();
        const v2 = value();
        await s.tap(centre(down.cssHit), 900);
        data = await s.targets();
        const v1 = value();
        await s.shot('f-tuplet-stepped');
        check(`${s.name} tuplet: up, up, down: the ratio ${v0} -> ${v2} -> ${v1}`, Number(v2) === Number(v0) + 2 && Number(v1) === Number(v0) + 1, `${v0}, ${v2}, ${v1}`);
        check(`${s.name} tuplet: the stepper stays while the field is edited`, dialogItems(data).some((it) => it.name === 'webTouchStepperUp'));
      }
    } else {
      check(`${s.name} tuplet: a number field`, false);
    }
  } else {
    // the desktop: no stepper on a click either, and Qt's own click rectangle
    const spin = items.find((it) => it.kind === 'spinbox');
    if (spin) await s.tap(centre([spin.cssRect[0], spin.cssRect[1], spin.cssRect[2] * 0.4, spin.cssRect[3]]), 1000);
    data = await s.targets();
    check(`${s.name} tuplet: no stepper on the desktop`, !dialogItems(data).some((it) => it.name?.startsWith('webTouchStepper')));
  }
  await s.key('Escape', 1200);

  // Insert measures: the QML number field's stepper
  await select(s, 'note');
  await s.dispatch('insert-measures', 3000);
  data = await s.targets();
  items = dialogItems(data);
  check(`${s.name} insert measures: no stepper at the dialog's first focus`, !items.some((it) => it.name?.startsWith('webTouchStepper')));
  const field = items.find((it) => it.type === 'TextField');
  if (field) {
    await s.tap(centre([field.cssRect[0], field.cssRect[1], field.cssRect[2] * 0.5, field.cssRect[3]]), 1200);
    await s.shot('f-insert-stepper');
    data = await s.targets();
    items = dialogItems(data);
    const up = items.find((it) => it.name === 'webTouchStepperUp');
    const down = items.find((it) => it.name === 'webTouchStepperDown');
    if (tablet) {
      check(`${s.name} insert measures: a finger on the field brings the stepper beside it`, Boolean(up && down), up ? `up ${up.cssHit.join(',')}` : 'none');
      if (up && down) {
        check(`${s.name} insert measures: the stepper's buttons at least ${FINGER} px`, [up, down].every((b) => b.cssHit[2] >= FINGER && b.cssHit[3] >= FINGER), `${up.cssHit[2]}x${up.cssHit[3]}`);
        const value = () => dialogItems(data).find((it) => it.type === 'TextField')?.label;
        const v0 = value();
        await s.tap(centre(up.cssHit), 900);
        await s.tap(centre(up.cssHit), 900);
        data = await s.targets();
        const v2 = value();
        await s.tap(centre(down.cssHit), 900);
        data = await s.targets();
        const v1 = value();
        await s.shot('f-insert-stepped');
        check(`${s.name} insert measures: up, up, down: ${v0} -> ${v2} -> ${v1}`, Number(v2) === Number(v0) + 2 && Number(v1) === Number(v0) + 1, `${v0}, ${v2}, ${v1}`);
      }
    } else {
      check(`${s.name} insert measures: no stepper on the desktop`, !up && !down);
    }
  } else {
    check(`${s.name} insert measures: the number field`, false);
  }
  await s.key('Escape', 1200);
  await s.key('Escape', 800);

  // Export: a QML radio button and check box by a finger off the box
  if (tablet) {
    await s.dispatch('file-export', 3000);
    await s.shot('f-export');
    await fingerOffTheBox(s, 'export radio button', (it) => it.type === 'RoundedRadioButton' && it.checked === false, 18);
    await fingerOffTheBox(s, 'export check box', (it) => it.type === 'CheckBox' && it.cssHit[3] >= FINGER, 20);
    await s.shot('f-export-after');
    await s.key('Escape', 1200);
  }

  // Home > Plugins: the top row
  await s.dispatch('manage-plugins', 3000);
  await s.page.waitForTimeout(1500);
  await s.shot('f-plugins');
  data = await s.targets(true);
  const main = data.windows.find((w) => w.main);
  const texts = main ? main.items : [];
  // the category list by its text; the search, the text field in its row at its left; the title, the text "Plugins"
  // right of the Home menu (260 logical px wide on the desktop, 76 with icons only) and not far above the list
  const category = texts.find((it) => it.kind === 'quick' && (it.label ?? '').startsWith('Category:'));
  const middleY = (r) => r[1] + r[3] / 2;
  const search = category && texts.filter((it) => it.kind === 'quick' && it.type === 'TextField'
    && Math.abs(middleY(it.cssRect) - middleY(category.cssRect)) < 30 && it.cssRect[0] < category.cssRect[0])
    .sort((a, b) => b.cssRect[0] - a.cssRect[0])[0];
  const menuRight = (s.name === 'desktop' ? 260 : 76) * s.scale;
  // (the menu bar's "Plugins" too, in a smaller font: the page's title is the tallest)
  const title = category && texts.filter((it) => it.label === 'Plugins' && it.type === 'StyledTextLabel' && it.cssRect[0] > menuRight
    && it.cssRect[1] > category.cssRect[1] - 150 && it.cssRect[1] < category.cssRect[1] + 30 && it.cssShown[2] > 20)
    .sort((a, b) => b.cssRect[3] - a.cssRect[3])[0];
  const { width: W } = s.d.viewport;
  check(`${s.name} plugins: the title shown`, Boolean(title), title ? `${title.cssShown.join(',')}` : 'not found');
  check(`${s.name} plugins: the search and the category list inside the page`, Boolean(search && category) && search.cssRect[0] + search.cssRect[2] <= W && category.cssRect[0] + category.cssRect[2] <= W,
    `${search?.cssRect.join(',')} / ${category?.cssRect.join(',')}`);
  if (title && search) {
    const beside = Math.abs((title.cssRect[1] + title.cssRect[3] / 2) - (search.cssRect[1] + search.cssRect[3] / 2)) < 30;
    if (s.name === 'desktop') check(`${s.name} plugins: the tag's row, the title beside the search`, beside, `title y ${title.cssRect[1]}, search y ${search.cssRect[1]}`);
    else if (s.name === 'ipad' || s.name === 'tab') check(`${s.name} plugins: the title above the search`, !beside && title.cssRect[1] < search.cssRect[1], `title y ${title.cssRect[1]}, search y ${search.cssRect[1]}`);
  }
}

for (const name of devices) {
  const s = await session(name);
  await s.load();
  console.log(`${name}: scale ${s.scale}`);
  if (survey) await surveyDevice(s);
  if (!only) {
    await s.load();
    await functional(s);
  }
  if (s.errors.length) console.log(`  page errors: ${s.errors.join('; ')}`);
  check(`${name}: no page error`, s.errors.length === 0, s.errors.join('; '));
  writeFileSync(join(outDir, `${name}-console.txt`), s.log.join('\n'));
  await s.close();
}
await browser.close();

// The table: for each kind of target and each device, how many wholly shown, the smallest finger's target height and
// width, and how many are under 44 px high
const kinds = new Map();
for (const r of records) {
  const s = { d: DEVICES[r.device] };
  for (const it of r.items) {
    if (!wholly(s, it) || NOT_TARGETS.has(it.type)) continue;
    const k = kindOf(it);
    const key = `${k}|${r.device}`;
    const e = kinds.get(key) ?? { kind: k, device: r.device, n: 0, minH: Infinity, minW: Infinity, under: 0, dialogs: new Set(), smallest: '' };
    e.n++;
    if (it.cssHit[3] < e.minH) {
      e.minH = it.cssHit[3];
      e.smallest = `${r.id}: ${it.label || it.name || ''}`.slice(0, 50);
    }
    e.minW = Math.min(e.minW, it.cssHit[2]);
    if (it.cssHit[3] < FINGER) e.under++;
    e.dialogs.add(r.id);
    kinds.set(key, e);
  }
}
const rows = [...kinds.values()].sort((a, b) => a.kind.localeCompare(b.kind) || a.device.localeCompare(b.device));
const lines = ['| target | device | wholly shown | smallest height (CSS px) | smallest width | under 44 high | the smallest |', '|---|---|---|---|---|---|---|'];
for (const e of rows) lines.push(`| ${e.kind} | ${e.device} | ${e.n} | ${e.minH} | ${e.minW} | ${e.under} | ${e.smallest} |`);
writeFileSync(join(outDir, 'targets.md'), `${lines.join('\n')}\n`);
writeFileSync(join(outDir, 'targets.json'), JSON.stringify(records, null, 1));

// The survey's checks: the check boxes and radio buttons at a finger's size on a tablet, the tag's on the desktop
for (const e of rows.filter((x) => CHECKS.has(x.kind))) {
  if (DEVICES[e.device].hasTouch) {
    check(`${e.device} ${e.kind}: every one (${e.n}) takes a finger at least ${FINGER} px high`, e.under === 0, `smallest ${e.minH} (${e.smallest})`);
  } else if (e.kind === 'QML CheckBox') {
    check(`${e.device} ${e.kind}: the tag's target (the box of 20 and 4 px around it, 28 high)`, e.minH >= 27.5 && e.minH <= 28.5, `smallest ${e.minH}`);
  } else if (e.kind === 'QML RoundedRadioButton') {
    check(`${e.device} ${e.kind}: the tag's target (20 high, no mask)`, e.minH >= 19.5 && e.minH <= 20.5, `smallest ${e.minH}`);
  }
}

if (skipped.length) console.log(`not tried (not in view): ${skipped.join(", ")}`);
writeFileSync(join(outDir, 'results.json'), JSON.stringify(checks, null, 1));
const failed = checks.filter((c) => !c.ok).length;
console.log(`${checks.length - failed} of ${checks.length} passed`);
process.exitCode = failed ? 1 : 0;
