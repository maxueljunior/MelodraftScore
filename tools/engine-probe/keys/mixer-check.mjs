// Lote E of docs/TABLET.md: the Mixer by a finger. Opens a score with two instruments (tests/fixtures/playback/
// mixer.mscz: Flute and Violoncello), opens the mixer (View > Mixer, the action "toggle-mixer") and asks the app for
// every target of its main window (_parityDumpTargets with labels, src/web/appshell/internal/webtouchtargets.cpp),
// in CSS px. The mixer's controls are its items below the mixer's tab: Mute and Solo (FlatToggleButton), the pan
// and aux send knobs (KnobControl), the fader's handle (VolumeSlider's MouseArea), the number fields (TextInputField),
// the sound and effect buttons (AudioResourceControl's FlatButton), the aux sends' bypass buttons (FlatButton).
// Then, on the tablets:
//   - every control takes a finger at least 44 px wide and high (the criterion of item 4a), and two of them don't
//     overlap;
//   - a tap near the lower edge of Mute mutes the Flute and a second one unmutes it; the same for Solo; a slide on
//     the fader's handle (from inside the new target, off the drawn handle) moves the volume;
//   - a slow drag on a fader (a few px, still past the press-and-hold time, then on) moves it, and the mixer stays
//     open with no menu; a press and hold on Mute leaves the mixer open, no menu, Mute as it was;
//   - a tap on the first channel's sound and on its empty effect opens the list of sounds or effects (where the
//     mixer is lower than its content, a finger first moves it to its top), and a slide on the pan knob moves the pan;
//   - lote G: a tap on the section titles at the mixer's left and on the gap between the first two channels leaves the
//     mixer open, and, with the list of sounds open, the same taps close the list and leave the mixer open;
//   - the mixer tab's menu, View > Volume shows the volume's number fields, each at least 44 px;
//   - lote O: the mixer opens at its top (Sound in sight), and, where it is lower than its content, moved to its end
//     by a finger, closed and opened again, it is at its top again.
// On the desktop the sizes are the tag's (the table is for comparing them with a run on the build before), and the
// mouse is put over the first sound for a screenshot.
// Keeps the targets in <outDir>/<device>-targets.json, the table in <outDir>/mixer.md, the checks in
// <outDir>/results.json, and a screenshot of each step. Expects `npm run dev:wasm` on port 8091.
// Usage: node tools/engine-probe/keys/mixer-check.mjs <outDir> [device ...] [--measure-only]
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';

const args = process.argv.slice(2);
const outDir = resolve(args.find((a) => !a.startsWith('--')) ?? '.cache/mixer-check');
mkdirSync(outDir, { recursive: true });
const measureOnly = args.includes('--measure-only');
const BASE = process.env.BASE ?? 'http://localhost:8091/';
const SCORE = resolve(process.env.SCORE ?? 'tests/fixtures/playback/mixer.mscz');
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
    page, errors, log, d, name, scale: 1, screen: { x: 0, y: 0 }, touch: cdp ? touch : null,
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
    // a finger (or the mouse) pressed at from, moved to to in steps, held still, and lifted
    async slide(from, to, wait = 900) {
      const steps = 12;
      if (cdp) {
        await touch('touchStart', [from]);
        await page.waitForTimeout(80);
        for (let i = 1; i <= steps; i++) {
          await touch('touchMove', [[from[0] + ((to[0] - from[0]) * i) / steps, from[1] + ((to[1] - from[1]) * i) / steps]]);
          await page.waitForTimeout(25);
        }
        await page.waitForTimeout(150);
        await touch('touchEnd', []);
      } else {
        await page.mouse.move(from[0], from[1]);
        await page.mouse.down();
        await page.mouse.move(to[0], to[1], { steps });
        await page.mouse.up();
      }
      await page.waitForTimeout(wait);
    },
    // a quick finger stroke (a flick), as keys/web-session.mjs's swipe: what moves a list
    async swipe(from, to, wait = 1200) {
      await touch('touchStart', [from]);
      for (let i = 1; i <= 12; i++) {
        await touch('touchMove', [[from[0] + ((to[0] - from[0]) * i) / 12, from[1] + ((to[1] - from[1]) * i) / 12]]);
        await page.waitForTimeout(16);
      }
      await touch('touchEnd', []);
      await page.waitForTimeout(wait);
    },
    async dispatch(code, wait = 2500) {
      await page.evaluate((c) => window.muapi.Module.ccall('dispatchAction', null, ['string'], [c]), code);
      await page.waitForTimeout(wait);
    },
    // The app's targets of its main window, in CSS px of the page
    async targets() {
      const before = s.log.length;
      await page.evaluate(() => window.muapi.Module.ccall('parityDumpTargets', null, ['number'], [1]));
      await page.waitForTimeout(300);
      const line = s.log.slice(before).find((l) => l.includes('parity targets: '));
      if (!line) throw new Error('no targets from the app');
      const json = line.slice(line.indexOf('parity targets: ') + 16);
      const data = JSON.parse(json.slice(0, json.lastIndexOf('}') + 1));
      const main = data.windows.find((w) => w.main);
      s.windows = data.windows.map((w) => ({ title: w.title, class: w.class, main: w.main, items: w.main ? undefined : w.items.length }));
      // the main window's place on the page (its .qt-window element, in the shadow roots), as targets-check.mjs reads it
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
      const [gx, gy, gw, gh] = main.geometry;
      const match = dom.map((d) => ({ d, e: Math.abs(d[2] - gw * s.scale) + Math.abs(d[3] - gh * s.scale) }))
        .sort((a, b) => a.e - b.e)[0];
      const off = match && match.e < 6 ? [match.d[0] - gx * s.scale, match.d[1] - gy * s.scale] : [s.screen.x, s.screen.y];
      const css = (r) => r && [off[0] + r[0] * s.scale, off[1] + r[1] * s.scale, r[2] * s.scale, r[3] * s.scale]
        .map((v) => Math.round(v * 10) / 10);
      // the popups (menus) with their items on the page too
      s.popups = data.windows.filter((w) => !w.main).map((w) => ({
        title: w.title,
        class: w.class,
        items: w.items.map((it) => ({ ...it, cssHit: css(it.hit), cssShown: css(it.shown) })),
      }));
      for (const it of main.items) {
        it.cssRect = css(it.rect);
        it.cssHit = css(it.hit);
        it.cssShown = css(it.shown);
      }
      return main.items;
    },
    async shot(file) {
      await page.screenshot({ path: join(outDir, `${name}-${file}.png`), scale: 'css' });
    },
    close: () => context.close(),
  };
  return s;
}

const cdpTouch = (s) => Boolean(s.touch);

// What a control of the mixer is, for the table
function kindOf(it) {
  const t = it.type || it.class.replace(/_QML.*/, '');
  if (it.class === 'QQuickMouseArea') return `${t} (MouseArea)`;
  return t;
}
const NOT_TARGETS = new Set(['StyledTextLabel', 'StyledIconLabel', 'MixerPanel', 'StyledFlickable', 'StyledScrollBar',
  'MixerTitleSection', 'WebDockPanelTab', 'FlatButton (tab bar)']);

// The mixer's controls: the items below the mixer's tab (the menu button "Mixer" of its tab), right of its section
// titles ("Name"), and above its last row, the channels' names (a MouseArea for the tooltip of a cut name, not a control).
// What is under the mixer's drawer (the touch bar, the button that opens the left drawer) is left out by that, and the
// scroll bars aren't controls.
function mixerControls(items) {
  const tab = items.find((it) => it.kind === 'quick' && it.label === 'Mixer' && /^MenuButton/.test(kindOf(it)));
  const top = tab ? tab.cssRect[1] + tab.cssRect[3] + 2 : 1e9;
  const names = items.filter((it) => it.kind === 'quick' && kindOf(it) === 'QQuickRectangle (MouseArea)' && it.cssShown && it.cssShown[1] >= top);
  const bottom = names.length ? Math.min(...names.map((it) => it.cssShown[1])) - 1 : 1e9;
  const title = items.find((it) => it.kind === 'quick' && it.label === 'Name' && it.cssShown && it.cssShown[1] >= top);
  const left = title ? title.cssShown[0] + title.cssShown[2] - 1 : 0;
  // the touch bar's keys (C, D, E…), shown under the mixer's drawer, where its last rows lie over them: a finger there
  // takes the drawer (the taps on Mute and Solo near their lower edge)
  const key = items.find((it) => it.kind === 'quick' && it.label === 'C' && /^FlatButton/.test(kindOf(it)) && it.cssHit);
  const underDrawer = (it) => key && Math.abs(it.cssHit[1] - key.cssHit[1]) < 1 && Math.abs(it.cssHit[3] - key.cssHit[3]) < 1;
  return items.filter((it) => it.kind === 'quick' && it.cssShown && it.cssShown[1] >= top && it.cssShown[1] < bottom
      && it.cssShown[0] + it.cssShown[2] > left && !underDrawer(it)
      && it.cssShown[2] > 0 && it.cssShown[3] > 0 && kindOf(it) !== 'QQuickRectangle (MouseArea)')
    .map((it) => ({ ...it, what: kindOf(it) }))
    .filter((it) => !NOT_TARGETS.has(it.what) && !/^(StyledTextLabel|StyledIconLabel|MixerTitleSection|StyledScrollBar|ScrollBar)/.test(it.what)
      && !/ScrollBar/.test(it.class));
}

const results = [];
const check = (device, what, ok, detail = '') => {
  results.push({ device, what, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${device}: ${what}${detail ? ` (${detail})` : ''}`);
};
const table = [];
const overlap = (a, b) => a[0] < b[0] + b[2] - 0.5 && b[0] < a[0] + a[2] - 0.5 && a[1] < b[1] + b[3] - 0.5 && b[1] < a[1] + a[3] - 0.5;
const center = (r) => [r[0] + r[2] / 2, r[1] + r[3] / 2];

for (const name of devices) {
  const s = await session(name);
  const touchDevice = Boolean(DEVICES[name].hasTouch);
  try {
    await s.load();
    await s.score();
    // a gesture on an empty part of the score: the browser lets the sound start only after one
    const vp = DEVICES[name].viewport;
    await s.tap([Math.round(vp.width * 0.6), Math.round(vp.height * 0.6)], 1500);
    await s.dispatch('toggle-mixer', 3000);
    // the channels are there once the sound is loaded
    let items = await s.targets();
    let controls = mixerControls(items);
    for (let i = 0; i < 40 && !controls.some((c) => c.what === 'FlatToggleButton (MouseArea)'); i++) {
      await s.page.waitForTimeout(1500);
      items = await s.targets();
      controls = mixerControls(items);
    }
    await s.page.waitForTimeout(1000);
    items = await s.targets();
    controls = mixerControls(items);
    await s.shot('mixer');
    writeFileSync(join(outDir, `${name}-targets.json`), JSON.stringify(items, null, 1));
    for (const c of controls) {
      table.push(`| ${name} | ${c.what} | ${c.name || c.label || ''} | ${c.cssRect.map(Math.round).join(', ')} | ${Math.round(c.cssHit[2])} × ${Math.round(c.cssHit[3])} |`);
    }
    check(name, 'the mixer is open with controls', controls.length > 0, `${controls.length} controls`);
    // Lote O: on a touch screen the mixer opens at its top (its first section, Sound, in sight; the app's "mixer
    // position:" log with contentY 0), not scrolled to its end as the tag does (the tablets on their side)
    const mixerPosition = () => {
      const line = s.log.filter((l) => l.includes('mixer position: ')).pop();
      return line ? JSON.parse(line.slice(line.indexOf('mixer position: ') + 16).replace(/\u001b\[[0-9;]*m/g, '').trim()) : null;
    };
    const soundInSight = async () => (await s.targets()).some((it) => it.kind === 'quick' && it.label === 'Sound' && it.cssShown && it.cssShown[3] > 20);
    if (touchDevice && !measureOnly) {
      const pos = mixerPosition();
      check(name, 'the mixer opens at its top (Sound in sight)', Boolean(pos) && pos.contentY === 0 && await soundInSight(),
        JSON.stringify(pos));
      // the steps below start from its end (Mute, Solo and the channels' names in sight), as the mixer opened before
      // lote O: where it is lower than its content, finger strokes on its section titles move it there
      if (pos && pos.contentHeight > pos.height + 2) {
        const [, vy, , vh] = pos.view;
        const yAt = (f) => Math.round(s.screen.y + (vy + vh * f) * s.scale);
        for (let i = 0; i < 3; i++) await s.swipe([40, yAt(0.85)], [40, yAt(0.15)]);
        items = await s.targets();
        controls = mixerControls(items);
        console.log(`  ${name}: moved to its end for the steps below (${JSON.stringify(mixerPosition())})`);
      }
    }
    if (!touchDevice) {
      // the desktop's mouse over the first sound (the tag shows its arrow then), for comparing with the build before
      const sound = controls.filter((c) => c.what === 'FlatButton (MouseArea)').sort((a, b) => a.cssHit[1] - b.cssHit[1] || a.cssHit[0] - b.cssHit[0])[0];
      if (sound) {
        const [x, y] = center(sound.cssHit);
        await s.page.mouse.move(x, y, { steps: 4 });
        await s.page.waitForTimeout(800);
        await s.shot('hover-sound');
        await s.page.mouse.move(5, 500, { steps: 4 });
        await s.page.waitForTimeout(800);
      }
      continue;
    }
    if (measureOnly) continue;

    // a control's parts (a knob and its MouseArea, a field and its MouseArea) are one target: the largest
    const inside = (p, q) => p[0] >= q[0] - 0.5 && p[1] >= q[1] - 0.5 && p[0] + p[2] <= q[0] + q[2] + 0.5 && p[1] + p[3] <= q[1] + q[3] + 0.5;
    const big = (c) => c.cssHit[2] >= FINGER - 0.5 && c.cssHit[3] >= FINGER - 0.5;
    const small = controls.filter((c) => !big(c) && !controls.some((d) => d !== c && big(d) && inside(c.cssHit, d.cssHit)));
    check(name, `every control of the mixer at least ${FINGER} px`, small.length === 0,
      small.map((c) => `${c.what} ${c.name || c.label} ${Math.round(c.cssHit[2])}×${Math.round(c.cssHit[3])}`).join('; '));
    const pairs = [];
    for (let i = 0; i < controls.length; i++) {
      for (let j = i + 1; j < controls.length; j++) {
        const a = controls[i];
        const b = controls[j];
        // a control and an item inside it (a button's MouseArea) are one target
        if (inside(a.cssHit, b.cssHit) || inside(b.cssHit, a.cssHit)) continue;
        // a control and its own MouseArea (the fader and its handle's)
        if (a.type === b.type && (a.class === 'QQuickMouseArea') !== (b.class === 'QQuickMouseArea')) continue;
        if (overlap(a.cssHit, b.cssHit)) pairs.push(`${a.what}/${b.what}`);
      }
    }
    check(name, 'no two controls take the same finger', pairs.length === 0, pairs.slice(0, 6).join('; '));

    // Mute and Solo of the first channel (the Flute: the controls are left to right, channel by channel)
    const byX = (a, b) => a.cssHit[0] - b.cssHit[0];
    const mutes = controls.filter((c) => c.what === 'FlatToggleButton (MouseArea)').sort(byX);
    const flute = mutes.slice(0, 2);
    for (const [i, label] of [[0, 'Mute'], [1, 'Solo']]) {
      const b = flute[i];
      if (!b) {
        check(name, `${label} of the first channel found`, false);
        continue;
      }
      // a finger near the target's lower edge, out of the tag's 20 logical px (centred), and where the touch bar lies
      // under the drawer on the iPad upright
      const [cx] = center(b.cssHit);
      const point = [cx, b.cssHit[1] + b.cssHit[3] - 3];
      const was = b.checked;
      await s.tap(point, 1000);
      let after = mixerControls(await s.targets()).filter((c) => c.what === 'FlatToggleButton (MouseArea)').sort(byX)[i];
      check(name, `a tap near the edge of ${label} turns it on`, after && after.checked === !was, `${was} → ${after?.checked}`);
      await s.shot(`${label.toLowerCase()}-on`);
      await s.tap(point, 1000);
      after = mixerControls(await s.targets()).filter((c) => c.what === 'FlatToggleButton (MouseArea)').sort(byX)[i];
      check(name, `a second tap turns ${label} off`, after && after.checked === was, `${after?.checked}`);
    }

    // The volume: where the first channel's handle is before and after a slide on it, from its target's edge (off the
    // drawn handle, 16 logical px wide in the middle of the target; the part of it in sight, where the mixer is low)
    const handleY = async () => mixerControls(await s.targets()).filter((c) => c.what === 'VolumeSlider (MouseArea)').sort(byX)
      .map((c) => Math.round(c.cssHit[1]));
    controls = mixerControls(await s.targets());
    const handles = controls.filter((c) => c.what === 'VolumeSlider (MouseArea)').sort(byX);
    if (handles[0]) {
      const before = await handleY();
      const h = handles[0].cssShown;
      const from = [h[0] + 3, h[1] + h[3] / 2];
      await s.slide(from, [from[0], from[1] + 40], 1200);
      await s.shot('fader');
      const after = await handleY();
      check(name, 'a slide from the edge of the fader\'s target moves the volume', JSON.stringify(after) !== JSON.stringify(before),
        `handle at ${before.join('/')} → ${after.join('/')}`);
    } else {
      check(name, 'the fader\'s handle found', false);
    }

    // A finger pressed on the fader's handle that moves slowly (a few px, then still past the press-and-hold time,
    // then on): the handle follows, and the press and hold isn't taken for a right click (TouchLongPress), which
    // closed the mixer's drawer and opened the score's menu
    const mixerOpen = async () => (await s.targets()).some((it) => it.kind === 'quick' && it.label === 'Mixer' && /^MenuButton/.test(kindOf(it)));
    controls = mixerControls(await s.targets());
    const handle2 = controls.filter((c) => c.what === 'VolumeSlider (MouseArea)').sort(byX)[1];
    if (handle2 && cdpTouch(s)) {
      const before = await handleY();
      const h = handle2.cssShown;
      const from = [h[0] + h[2] / 2, h[1] + h[3] / 2];
      await s.touch('touchStart', [from]);
      await s.page.waitForTimeout(80);
      await s.touch('touchMove', [[from[0], from[1] + 3]]);
      await s.page.waitForTimeout(900);
      for (let i = 1; i <= 8; i++) {
        await s.touch('touchMove', [[from[0], from[1] + 3 + i * 5]]);
        await s.page.waitForTimeout(40);
      }
      await s.touch('touchEnd', []);
      await s.page.waitForTimeout(1200);
      await s.targets();
      const open = await mixerOpen();
      const after = open ? await handleY() : [];
      await s.shot('fader-slow');
      check(name, 'a slow drag on a fader (still past the hold time) moves it and keeps the mixer open, no menu',
        open && s.popups.length === 0 && JSON.stringify(after) !== JSON.stringify(before),
        `open ${open}, popups ${s.popups.length}, handle at ${before.join('/')} → ${after.join('/')}`);
    }
    // A press and hold on Mute: nothing (no menu), the mixer stays open, Mute as it was
    controls = mixerControls(await s.targets());
    const mute1 = controls.filter((c) => c.what === 'FlatToggleButton (MouseArea)').sort(byX)[0];
    if (mute1 && cdpTouch(s)) {
      await s.touch('touchStart', [center(mute1.cssHit)]);
      await s.page.waitForTimeout(1000);
      await s.touch('touchEnd', []);
      await s.page.waitForTimeout(1200);
      await s.targets();
      const open = await mixerOpen();
      const now = open ? mixerControls(await s.targets()).filter((c) => c.what === 'FlatToggleButton (MouseArea)').sort(byX)[0] : null;
      await s.shot('mute-hold');
      check(name, 'a press and hold on Mute keeps the mixer open, no menu, Mute unchanged', open && s.popups.length === 0 && now && now.checked === mute1.checked,
        `open ${open}, popups ${s.popups.length}, ${mute1.checked} → ${now?.checked}`);
      if (s.popups.length) await s.page.keyboard.press('Escape');
    }

    // Where the mixer is lower than its content (the tablets on their side) it shows its end: a finger moves it to its
    // top, by finger strokes on the section titles at its left (not controls)
    const area = async () => {
      const its = await s.targets();
      const tab = its.find((it) => it.kind === 'quick' && it.label === 'Mixer' && /^MenuButton/.test(kindOf(it)));
      const names = its.filter((it) => it.kind === 'quick' && kindOf(it) === 'QQuickRectangle (MouseArea)' && it.cssShown);
      // down to the channels' names, or (scrolled away) to above the status bar
      return [tab.cssRect[1] + tab.cssRect[3] + 40, Math.min(DEVICES[name].viewport.height - 60, ...names.map((it) => it.cssShown[1] - 10))];
    };
    const titleX = 40;
    const soundShown = async () => (await s.targets()).some((it) => it.kind === 'quick' && it.label === 'Sound' && it.cssShown && it.cssShown[3] > 20);
    let moved = 0;
    while (!(await soundShown()) && moved < 4) {
      const [top, bottom] = await area();
      console.log(`  ${name}: a finger stroke on the mixer from ${titleX},${Math.round(top)} to ${titleX},${Math.round(bottom)}`);
      await s.swipe([titleX, top], [titleX, bottom]);
      moved++;
    }
    if (moved) await s.shot('mixer-top');

    // The pan knob of the first channel (the knobs of the pan row: the last row of knobs, below the aux sends), and the
    // number beside it
    const panText = async () => mixerControls(await s.targets()).filter((c) => c.what === 'TextField')
      .sort((a, b) => a.cssHit[1] - b.cssHit[1] || a.cssHit[0] - b.cssHit[0]).map((c) => c.label);
    controls = mixerControls(await s.targets());
    const knobs = controls.filter((c) => c.what === 'KnobControl');
    const panRowY = Math.max(...knobs.map((k) => k.cssHit[1]));
    const pan = knobs.filter((k) => Math.abs(k.cssHit[1] - panRowY) < 2).sort(byX)[0];
    if (pan) {
      const before = await panText();
      const p = pan.cssShown;
      const from = [p[0] + 3, p[1] + p[3] / 2];
      await s.slide(from, [from[0] + 30, from[1]], 1200);
      await s.shot('pan');
      const after = await panText();
      check(name, 'a slide from the edge of the pan knob\'s target moves the pan', JSON.stringify(after) !== JSON.stringify(before),
        `${before.join('/')} → ${after.join('/')}`);
    } else {
      check(name, 'the pan knob found', false);
    }

    // The sound and the effect of the first channel: a tap on the sound's name (a SoundFont has no editor of its own)
    // and on the empty effect opens the list of sounds or effects (a popup window over the main one)
    for (const [row, what] of [[0, 'sound'], [1, 'effect']]) {
      const its = mixerControls(await s.targets());
      // the aux sends' bypass buttons are named after their aux channel ("Reverb")
      const buttons = its.filter((c) => c.what === 'FlatButton (MouseArea)' && !c.label);
      const rows = [...new Set(buttons.map((c) => Math.round(c.cssHit[1])))].sort((a, b) => a - b);
      const first = buttons.filter((c) => Math.round(c.cssHit[1]) === rows[row]).sort(byX)[0];
      if (!first) {
        check(name, `the first channel's ${what} button found`, false);
        continue;
      }
      const before = s.windows.length;
      await s.tap(center(first.cssShown), 2000);
      await s.targets();
      const popups = s.windows.filter((w) => !w.main);
      check(name, `a tap on the first channel's ${what} opens its list`, popups.length > 0 && s.windows.length >= before,
        popups.map((w) => `${w.class} ${w.items} items`).join('; '));
      await s.shot(`${what}-list`);
      // a second tap on the same button closes the list (a tap outside it, with Qt's popup replaying the press, can
      // land elsewhere: see docs/EVIDENCE.md, lote E)
      await s.tap(center(first.cssShown), 1200);
      await s.targets();
      if (s.windows.length > before) await s.page.keyboard.press('Escape');
      await s.page.waitForTimeout(600);
    }

    // Lote G: a tap where no control of the mixer takes it (the section titles at its left, the gap between the first
    // channel's Solo and the second channel's Mute) leaves the mixer open; with the list of sounds open, the same taps
    // close the list and leave the mixer open (both went through to the dimmed score under the drawer, which closed it)
    {
      const its = mixerControls(await s.targets());
      const toggles = its.filter((c) => c.what === 'FlatToggleButton (MouseArea)').sort(byX);
      const [top, bottom] = await area();
      const points = [['the section titles', [titleX, Math.round((top + bottom) / 2)]]];
      // on the tablets on their side the mixer may be scrolled past Mute and Solo: then the gap between the first two
      // channels' sound buttons
      const soundRow = its.filter((c) => c.what === 'FlatButton (MouseArea)' && !c.label);
      const soundTop = Math.min(...soundRow.map((c) => Math.round(c.cssHit[1])));
      const sounds = soundRow.filter((c) => Math.round(c.cssHit[1]) === soundTop).sort(byX);
      // the first gap along the row (a sound's name and its arrow touch each other)
      const gapAt = sounds.findIndex((c, i) => i + 1 < sounds.length && sounds[i + 1].cssHit[0] > c.cssHit[0] + c.cssHit[2] + 2);
      if (toggles.length >= 3 && toggles[2].cssHit[0] > toggles[1].cssHit[0] + toggles[1].cssHit[2] + 2) {
        points.push(['the gap between two channels', [Math.round((toggles[1].cssHit[0] + toggles[1].cssHit[2] + toggles[2].cssHit[0]) / 2),
          Math.round(center(toggles[1].cssHit)[1])]]);
      } else if (gapAt >= 0) {
        const [a, b] = [sounds[gapAt], sounds[gapAt + 1]];
        points.push(['the gap between two channels', [Math.round((a.cssHit[0] + a.cssHit[2] + b.cssHit[0]) / 2), Math.round(center(a.cssHit)[1])]]);
      } else {
        check(name, 'a gap between the first two channels found', false, toggles.map((c) => JSON.stringify(c.cssHit)).join(' '));
      }
      for (const [where, point] of points) {
        await s.tap(point, 1200);
        await s.targets();
        const open = await mixerOpen();
        await s.shot(`empty-tap-${where.split(' ').pop()}`);
        check(name, `a tap on ${where} leaves the mixer open, no menu`, open && s.popups.length === 0,
          `at ${point.join(',')}: open ${open}, popups ${s.popups.length}`);
        if (!open) await s.dispatch('toggle-mixer', 3000);
      }
      for (const [where, point] of points) {
        const buttons = mixerControls(await s.targets()).filter((c) => c.what === 'FlatButton (MouseArea)' && !c.label);
        const firstRow = Math.min(...buttons.map((c) => Math.round(c.cssHit[1])));
        const sound = buttons.filter((c) => Math.round(c.cssHit[1]) === firstRow).sort(byX)[0];
        if (!sound) {
          check(name, 'the first channel\'s sound button found', false);
          break;
        }
        await s.tap(center(sound.cssShown), 2000);
        await s.targets();
        const listed = s.windows.filter((w) => !w.main).length;
        await s.tap(point, 1500);
        await s.targets();
        const open = await mixerOpen();
        const left = s.windows.filter((w) => !w.main).length;
        await s.shot(`list-tap-${where.split(' ').pop()}`);
        check(name, `with the list of sounds open, a tap on ${where} closes the list and leaves the mixer open`,
          listed > 0 && left === 0 && open, `list windows ${listed} → ${left}, mixer open ${open}`);
        if (left) await s.page.keyboard.press('Escape');
        if (!open) await s.dispatch('toggle-mixer', 3000);
        await s.page.waitForTimeout(600);
      }
    }

    // The volume's number fields, a section the tag hides at first: shown by a tap on the mixer tab's menu (···), View,
    // Volume
    const popupItem = (text) => s.popups.flatMap((w) => w.items).find((it) => it.kind === 'quick' && it.label === text && it.cssShown);
    items = await s.targets();
    const menu = items.find((it) => it.kind === 'quick' && it.label === 'Mixer' && /^MenuButton/.test(kindOf(it)));
    if (menu) {
      await s.tap(center(menu.cssHit), 1500);
      await s.targets();
      const view = popupItem('View');
      if (view) {
        await s.tap(center(view.cssShown), 1500);
        await s.targets();
      }
      const volume = popupItem('Volume');
      if (volume) {
        await s.tap(center(volume.cssShown), 2000);
      }
      await s.targets();
      if (s.popups.length) await s.page.keyboard.press('Escape');
      await s.page.waitForTimeout(800);
      const fieldRows = async () => {
        const fs = mixerControls(await s.targets()).filter((c) => c.what === 'TextInputField (MouseArea)' && c.cssShown[3] > 20)
          .sort((a, b) => a.cssHit[1] - b.cssHit[1]);
        return [fs, [...new Set(fs.map((c) => Math.round(c.cssHit[1])))]];
      };
      let [fields, rowsY] = await fieldRows();
      if (rowsY.length < 2) {
        // the pan and volume rows not both in sight (the mixer shows its end again when a section is added, as in the
        // tag): a finger moves it down a little, and look again
        const [top, bottom] = await area();
        await s.slide([titleX, Math.round((top + bottom) / 2) - 60], [titleX, Math.round((top + bottom) / 2) + 60], 1200);
        [fields, rowsY] = await fieldRows();
      }
      await s.shot('volume-fields');
      const smallFields = fields.filter((c) => c.cssHit[2] < FINGER - 0.5 || c.cssHit[3] < FINGER - 0.5);
      // the volume's fields are the wider ones (46 logical px; the pan's 36)
      const volumeFields = fields.filter((c) => c.cssHit[2] > s.scale * 41);
      check(name, 'View > Volume shows the volume number fields, each field at least 44 px', Boolean(volume) && volumeFields.length > 0 && smallFields.length === 0,
        `${rowsY.length} rows; ${fields.map((c) => `${Math.round(c.cssHit[2])}×${Math.round(c.cssHit[3])}`).join(' ')}`);
    } else {
      check(name, 'the mixer tab\'s menu found', false);
    }

    // Lote O: where the mixer is lower than its content, a finger moves it to its end; closed and opened again, it is
    // at its top again
    const pos = mixerPosition();
    if (pos && pos.contentHeight > pos.height + 2) {
      const [top, bottom] = await area();
      for (let i = 0; i < 3; i++) await s.swipe([titleX, bottom], [titleX, top]);
      const atEnd = mixerPosition();
      await s.shot('mixer-end');
      await s.dispatch('toggle-mixer', 2000);
      const mark = s.log.length;
      await s.dispatch('toggle-mixer', 3000);
      const again = s.log.slice(mark).some((l) => l.includes('mixer position: ')) ? mixerPosition() : null;
      await s.shot('mixer-again');
      check(name, 'moved to its end, closed and opened again, the mixer is at its top', Boolean(again) && again.contentY === 0
        && atEnd && atEnd.contentY > 0 && await soundInSight(), `at the end ${atEnd?.contentY}, opened again ${JSON.stringify(again)}`);
    }
  } catch (e) {
    check(name, 'run', false, e.message);
    await s.shot('error').catch(() => {});
  } finally {
    if (s.errors.length) check(name, 'no page errors', false, s.errors.slice(0, 3).join(' | '));
    await s.close();
  }
}

await browser.close();
writeFileSync(join(outDir, 'mixer.md'), ['| device | control | name | rect (CSS px) | target (CSS px) |', '|---|---|---|---|---|', ...table].join('\n') + '\n');
writeFileSync(join(outDir, 'results.json'), JSON.stringify(results, null, 1));
const failed = results.filter((r) => !r.ok).length;
console.log(`${results.length - failed} of ${results.length} passed`);
process.exit(failed ? 1 : 0);
