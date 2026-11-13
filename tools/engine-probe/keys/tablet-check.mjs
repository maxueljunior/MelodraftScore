// Item 4a: the tablet's criterion (docs/PARIDADE.md, item 4). The musician's flow of item 5 done with a finger
// only (taps, and text as an on-screen keyboard sends it; no physical keyboard, no mouse) on the iPad of item 6
// (820×1180 at 2×, Chrome's touch emulation, touch events through DevTools), upright and on its side: the New
// score dialog (an instrument, a key signature, title, composer, the tempo marking), notes by the touch bar,
// a dynamic from the palette drawer, a lyric by Add > Text > Lyrics (a submenu, by a tap), playback, and
// File > Save; the saved score must have all of it. Also the sizes of the touch targets (at least 44 px), what
// a finger can't reach (a submenu or a popup past the page's edge, a dialog narrower than its content), the
// part of the screen left to the score, and the on-screen keyboard (a focused text field when typing).
// Item 4b: also the Android tablet (Galaxy Tab S9) upright and on its side, `tab` and `tab-land`.
// Item 4c: ENGINE=webkit runs the iPad's flow in Playwright's WebKit (Safari's engine, its Windows build) with
// what an iPad's Safari tells a page: by default a Mac's user agent and navigator.platform "MacIntel" (iPadOS
// asks for desktop websites) and 5 touch points; IPAD_UA=mobile gives the iPad's own ("iPad"). Touches go
// through WebKit's own protocol (Input.dispatchTouchEvent), text through Page.insertText (Playwright's
// keyboard.insertText), as an on-screen keyboard sends it.
// Item 4e: the phone, `phone` (an iPhone 15, 393×852 at 3×, upright: the same flow, at the same 1.5) and
// `phone-land` (the same phone on its side: no flow, only the strip left to the score and the page's notice).
// Item 4f: `phone360` (an Android phone's size, 360×800 at 3×, the same flow), BASE=<address> (another server, as
// the published test site), and with ENGINE=webkit the phone says what an iPhone's Safari says.
// Keeps screenshots and the saved scores in <outDir>. Expects `npm run dev:wasm` on port 8091.
// Usage: [ENGINE=webkit] [IPAD_UA=mobile] node tools/engine-probe/keys/tablet-check.mjs <outDir> [device ...]
//        node tools/engine-probe/keys/tablet-check.mjs <outDir> explore <device>   (screenshots only)
import { chromium, webkit } from '@playwright/test';
import { strFromU8, unzipSync } from 'fflate';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const outDir = resolve(process.argv[2] ?? '.cache/tablet-check');
mkdirSync(outDir, { recursive: true });
// Item 4f: BASE=<address> runs the same flow on another server (the published test site, over HTTPS)
const BASE = process.env.BASE ?? 'http://localhost:8091/';

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};

// Places in CSS pixels, read from the screenshots of each screen at the tablet's scale (1.5). The New score
// dialog wants 1024 px and is narrower on both (item 4a: its content moves sideways under a finger), so its
// places depend on how far it was moved: "start" (all the way right) or "end" (all the way left).
const DEVICES = {
  // iPad (10th generation) upright: 547 × 757 for the app at 1.5
  ipad: {
    viewport: { width: 820, height: 1180 }, deviceScaleFactor: 2,
    file: [25, 66], fileNew: [90, 119], fileSave: [90, 312], add: [208, 66], addText: [218, 361],
    // The dialog: a free strip to move it by (under the lists and fields, over the buttons)
    panY: 1010, panFrom: 700, panTo: 100,
    flute: [426, 456], addArrowAtEnd: [84, 639], chosenAtEnd: [150, 395, 320, 428], nextAtEnd: [451, 1044], doneAtEnd: [667, 1044],
    // Page 2 opens moved as page 1 was (the end)
    page2AtEnd: [['tap', 399, 626], ['ime', 'Notavia'], ['tap', 210, 418], ['check', 'tempo popup'], ['tap', 81, 581], ['tap', 600, 240]],
    page2AtStart: [['tap', 233, 418], ['check', 'key popup'], ['tap', 367, 700], ['tap', 300, 240], ['tap', 420, 626], ['focus', 'title'], ['ime', 'Tablet test']],
    firstRest: [205, 448], pencil: [31, 180], quarter: [364, 180],
    // Since item 5h the bar ends with Redo: on one row the keys are 32 wide here (48 px), and the row is longer
    barY: 1107, barKeys: { C: 38, D: 92, E: 146, F: 200, Esc: 665, Undo: 728, Redo: 782 },
    firstNote: [186, 451], drawer: [80, 291], dynamics: [104, 635], mf: [395, 680], outside: [650, 700],
    lyrics: [['tap', 44, 1006]],
    // The top row (Parts, Mixer, playback) scrolls sideways upright (item 2f3): the play button is past the edge
    play: [['swipe', 700, 112, 200, 112], ['tap', 404, 112]], playButton: [404, 112],
    menuItem: [480, 361], durationButton: [345, 165], barKey: [20, 1107],
  },
  // iPad on its side: 787 × 503. Since item 4b New score (453 of the 600 px it wants in height) pans up and down
  // too: sideways along the strip under the page's heading (y 190, at the top), up and down along the empty
  // "Your score" list (x 1050) on page 1 and the gap between the columns (x 382) on page 2 moved to its end.
  'ipad-land': {
    viewport: { width: 1180, height: 820 }, deviceScaleFactor: 2,
    file: [25, 66], fileNew: [90, 119], fileSave: [90, 312], add: [208, 66], addText: [218, 361],
    panY: 190, panFrom: 900, panTo: 200, panV: [1050, 700, 150],
    flute: [426, 375],
    addInstrument: [['tap', 860, 558], ['pan', 'end']],
    chosenAtEnd: [510, 315, 700, 348],
    toNext: [['pan', 'end', 'y']], nextAtEnd: [811, 743], doneAtEnd: [1028, 743],
    page2: [['pan', 'start', 'y', 382], ['pan', 'start'], ['tap', 233, 337], ['check', 'key popup'], ['tap', 426, 580], ['tap', 300, 152],
      ['tap', 420, 545], ['focus', 'title'], ['ime', 'Tablet test'], ['tap', 980, 545], ['ime', 'Notavia'], ['tap', 980, 337],
      ['check', 'tempo popup'], ['tap', 596, 500], ['tap', 300, 152], ['shot', '04-page2'], ['pan', 'end'], ['pan', 'end', 'y', 382],
      ['dark', 'the dialog, lower than its content, moves up under a finger: Lyricist and Copyright on page 2', [398, 385, 470, 410], 40]],
    firstRest: [356, 448], pencil: [31, 180], quarter: [364, 180],
    barY: 747, barKeys: { C: 179, D: 239, E: 299, F: 359, Esc: 872, Undo: 941, Redo: 1001 },
    firstNote: [337, 451], drawer: [80, 291], dynamics: [104, 635], mf: [395, 579], outside: [900, 500],
    // On its side the Text submenu is taller than the screen: a finger scrolls it to Lyrics
    lyrics: [['swipe', 770, 600, 770, 250], ['tap', 611, 646]],
    play: [['tap', 861, 112]], playButton: [861, 112],
    menuItem: [480, 361], durationButton: [345, 165], barKey: [190, 747],
  },
  // Item 4b. An Android tablet, the Galaxy Tab S9 of Playwright's list (640×1024 at 2.5, the smallest tablet in it),
  // upright: 427 × 653 for the app at 1.5. The touch bar takes two rows. The New score dialog is 584 px wide for
  // the 1536 it wants: its Add button is at neither end, so a slide (no flick) from the end brings it into view.
  tab: {
    viewport: { width: 640, height: 1024 }, deviceScaleFactor: 2.5,
    file: [27, 66], fileNew: [90, 119], fileSave: [90, 312], add: [208, 66], addText: [218, 361],
    panY: 930, panFrom: 560, panTo: 60,
    flute: [426, 378],
    // From the end, a slide of 300 px to the right puts the Add button at 166, 552 and "Your score" beside it
    addInstrument: [['pan', 'end'], ['slide', 100, 930, 400, 930], ['tap', 166, 552]],
    chosenAtEnd: [240, 320, 300, 345],
    toNext: [['pan', 'end']], nextAtEnd: [271, 947], doneAtEnd: [488, 947],
    // 587 of the 600 px it wants in height: not panned up and down (less than a tenth short)
    page2: [['pan', 'start'], ['tap', 220, 340], ['check', 'key popup'], ['tap', 396, 620], ['tap', 300, 160],
      ['tap', 300, 541], ['focus', 'title'], ['ime', 'Tablet test'], ['pan', 'end'], ['tap', 300, 541], ['ime', 'Notavia'],
      ['tap', 120, 340], ['check', 'tempo popup'], ['tap', 81, 502], ['tap', 300, 160], ['shot', '04-page2']],
    firstRest: [205, 448], pencil: [31, 180], quarter: [364, 180],
    // Since item 5h, on two rows Esc is as wide as the other keys and the groups are 6 apart (WebTouchBar.qml)
    barY: 888, barY2: 951, bar2: ['Esc', 'Undo', 'Redo'], barKeys: { C: 39, D: 98, E: 158, F: 218, Esc: 282, Undo: 342, Redo: 402 },
    firstNote: [184, 453], drawer: [80, 291], dynamics: [104, 635], mf: [395, 680], outside: [550, 700],
    lyrics: [['tap', 44, 869]],
    // Since item 5g the row ends with Undo and Redo: at its end the play button is past the left edge, so a slide back
    // Since item 7b the row's right end (595 to 640) is its chevron's button, which a finger there taps: the swipes start left of it
    play: [['swipe', 540, 112, 40, 112], ['swipe', 540, 112, 40, 112], ['slide', 100, 112, 300, 112], ['tap', 155, 112]], playButton: [155, 112],
    menuItem: [480, 361], durationButton: [345, 165], barKey: [20, 888],
  },
  // On its side: 683 × 397. New score gets 333 of the 600 px it wants in height too, so it pans both ways (item
  // 4b): "start"/"end" sideways as above, and up and down along a gap between columns (x 368 on page 1, x 226 on
  // page 2 moved to its end). The palettes' list is taller than the drawer: Dynamics is reached by scrolling it.
  'tab-land': {
    viewport: { width: 1024, height: 640 }, deviceScaleFactor: 2.5,
    file: [27, 66], fileNew: [90, 119], fileSave: [136, 291], add: [208, 66], addText: [218, 361],
    // Sideways along the strip under the page's heading (y 190) at the top, or under the lists (y 520) at the bottom
    panY: 190, panFrom: 900, panTo: 100, panV: [368, 560, 150],
    flute: [426, 375],
    addInstrument: [['tap', 860, 558], ['pan', 'end']],
    chosenAtEnd: [350, 315, 450, 345],
    toNext: [['pan', 'start'], ['pan', 'end', 'y'], ['pan', 'end', 'x', 520]],
    nextAtEnd: [655, 563], doneAtEnd: [871, 563],
    page2: [['pan', 'start', 'y', 226], ['pan', 'start'], ['tap', 233, 337], ['check', 'key popup'], ['tap', 410, 400], ['tap', 300, 152],
      ['tap', 420, 545], ['focus', 'title'], ['ime', 'Tablet test'], ['pan', 'end'], ['tap', 600, 545], ['ime', 'Notavia'],
      ['tap', 415, 337], ['check', 'tempo popup'], ['tap', 398, 368], ['tap', 300, 152], ['shot', '04-page2'], ['pan', 'end', 'y', 226],
      ['dark', 'the dialog, lower than its content, moves up under a finger: Lyricist and Copyright on page 2', [242, 200, 320, 230], 40]],
    firstRest: [277, 448], pencil: [31, 180], quarter: [364, 180],
    barY: 567, barKeys: { C: 101, D: 161, E: 221, F: 281, Esc: 794, Undo: 863, Redo: 923 },
    firstNote: [259, 453], drawer: [80, 291], toDynamics: [['slide', 200, 560, 200, 330], ['dark', 'the list of palettes scrolls under a finger (a drag on the headers): Dynamics comes into the drawer', [60, 424, 150, 446], 40]],
    // Opened, Dynamics is brought up to the top of the list (the tag's positionViewAtIndex), its cells under it
    dynamics: [104, 434], mf: [395, 409], outside: [900, 450],
    // The Text submenu is taller than the screen: two swipes take it to its end, where Lyrics is (one may stop short)
    lyrics: [['swipe', 770, 540, 770, 120], ['swipe', 770, 540, 770, 120], ['tap', 611, 466]],
    play: [['tap', 861, 112]], playButton: [861, 112],
    menuItem: [480, 361], durationButton: [345, 165], barKey: [112, 567],
  },
  // Item 4e. A phone upright, the iPhone 15 of item 6 (393×852 at 3×): 262 × 539 for the app at 1.5. New score
  // gets 222 × 475 of the 1024 × 600 it wants and pans both ways: sideways along the strip over the lists (y 160,
  // six swipes from one end to the other, or slides of 260 px for a place between the ends), up and down along
  // x 200. The popups of page 2, wider than the page, are as wide as the page and pan sideways too. The touch bar
  // takes two rows (the letters; the arrows, Esc and Undo), the palettes' drawer leaves 72 px of the score, the
  // Text submenu covers the page and scrolls, and the top row scrolls to the playback buttons.
  phone: {
    phone: true, edge: 32,
    viewport: { width: 393, height: 852 }, deviceScaleFactor: 3,
    file: [25, 66], fileNew: [90, 119], fileSave: [90, 312], add: [208, 66], addText: [218, 361],
    panY: 160, panFrom: 320, panTo: 60, panTimes: 6, panV: [200, 700, 300],
    toFlute: [['slide', 320, 160, 60, 160]],
    flute: [200, 376],
    addInstrument: [['slide', 320, 160, 60, 160], ['slide', 320, 160, 60, 160], ['tap', 180, 558], ['slide', 320, 160, 120, 160]],
    chosenAtEnd: [80, 315, 140, 345],
    toNext: [['pan', 'end'], ['pan', 'end', 'y']], nextAtEnd: [70, 776], doneAtEnd: [240, 776],
    page2: [['pan', 'start', 'y'], ['pan', 'start'], ['tap', 130, 340], ['check', 'key popup'],
      ['slide', 330, 740, 130, 740], ['shot', '04-key-popup-panned'], ['tap', 193, 620], ['tap', 200, 160],
      ['tap', 150, 541], ['focus', 'title'], ['ime', 'Tablet test'], ['pan', 'end'], ['tap', 200, 545], ['ime', 'Notavia'],
      ['slide', 60, 160, 320, 160], ['tap', 100, 340], ['check', 'tempo popup'], ['tap', 81, 500], ['tap', 200, 160], ['shot', '04-page2'],
      ['pan', 'end'], ['pan', 'end', 'y']],
    firstRest: [198, 448], pencil: [31, 180], quarter: [364, 180],
    barY: 717, barY2: 780, bar2: ['Esc', 'Undo', 'Redo'], barKeys: { C: 36, D: 88, E: 140, F: 193, Esc: 248, Undo: 301, Redo: 353 },
    firstNote: [185, 451], drawer: [60, 291], dynamics: [104, 635], mf: [47, 611], outside: [360, 500],
    lyrics: [['swipe', 200, 700, 200, 250], ['swipe', 200, 700, 200, 250], ['tap', 44, 679]],
    play: [['swipe', 380, 112, 20, 112], ['swipe', 380, 112, 20, 112], ['tap', 207, 112]], playButton: [207, 112],
    // The submenu covers its parent, so no item is drawn highlighted: the items' height from the rows of text
    menuRows: [16, 60, 80, 230], durationButton: [347, 165], barKey: [20, 717],
  },
  'phone-land': { sideways: true, viewport: { width: 852, height: 393 }, deviceScaleFactor: 3 },
};
// Item 4f. An Android phone's size, 360×800 at 3× (the Galaxy S of Playwright's list), upright: 240 × 504 for the
// app at 1.5. The places of the iPhone, with what hangs from the bottom 52 px higher and what hangs from the
// right edge 33 px to the left.
DEVICES.phone360 = {
  ...DEVICES.phone,
  viewport: { width: 360, height: 800 }, deviceScaleFactor: 3,
  panFrom: 300, panV: [200, 650, 280],
  toFlute: [['slide', 300, 160, 40, 160]],
  addInstrument: [['slide', 300, 160, 40, 160], ['slide', 300, 160, 40, 160], ['tap', 180, 558], ['slide', 300, 160, 100, 160]],
  nextAtEnd: [50, 724], doneAtEnd: [207, 724],
  barY: 665, barY2: 728, barKeys: { C: 33, D: 81, E: 129, F: 177, Esc: 228, Undo: 276, Redo: 324 },
  // The key signatures' popup is held 52 px higher by the page's lower edge
  page2: DEVICES.phone.page2.map((step) => (step[0] === 'slide' && step[2] === 740 ? ['slide', 300, 688, 100, 688]
    : step[0] === 'tap' && step[1] === 193 && step[2] === 620 ? ['tap', 193, 568] : step)),
  // Over the dynamic's own popup (pp p mp mf f ff, which opens over the drawer and whose margin takes a tap at y 500)
  outside: [335, 420], barKey: [20, 665],
  // The Add menu (387 px with its shortcuts) is wider than the page, and its Text submenu (411 px) too: they are
  // cut at the right, where the shortcuts are, by up to 51 px, and the edge allowed here is that much. Until
  // item 2e3 the Add menu was cut 27 px at the left instead (docs/EVIDENCE.md, item 4f); now no menu may start
  // past the left edge, on any device (the check after this one).
  edge: 64,
  // The quarter is the last button before the edge; opened, Dynamics is brought up to the top of the drawer
  quarter: [352, 180], mf: [143, 475], afterDynamic: [['tap', 335, 420]],
  lyrics: [['swipe', 200, 650, 200, 250], ['swipe', 200, 650, 200, 250], ['tap', 44, 627]],
  play: [['swipe', 340, 112, 20, 112], ['swipe', 340, 112, 20, 112], ['tap', 260, 112]], playButton: [260, 112],
};

const ENGINE = process.env.ENGINE === 'webkit' ? 'webkit' : 'chrome';
const IPAD_MOBILE = process.env.IPAD_UA === 'mobile';
// What an iPad's Safari says (iPadOS 18): a Mac's, unless the user asks for mobile websites
const IPAD = IPAD_MOBILE
  ? { userAgent: 'Mozilla/5.0 (iPad; CPU OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1', platform: 'iPad' }
  : { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15', platform: 'MacIntel' };
// Item 4f: the phone in WebKit says what an iPhone's Safari says (iOS 18)
const IPHONE = { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1', platform: 'iPhone' };
const browser = ENGINE === 'webkit'
  ? await webkit.launch({ headless: true })
  : await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
  });
const ENGINE_LABEL = ENGINE === 'webkit' ? `webkit${IPAD_MOBILE ? ' (mobile UA)' : ''} ` : '';

async function session(name) {
  const d = DEVICES[name];
  const context = await browser.newContext({
    viewport: d.viewport, deviceScaleFactor: d.deviceScaleFactor, isMobile: true, hasTouch: true, locale: 'en-US', acceptDownloads: true,
    ...(ENGINE === 'webkit' ? { userAgent: (d.phone ? IPHONE : IPAD).userAgent } : {}),
  });
  await context.addInitScript(() => {
    delete window.showSaveFilePicker;
    window.showSaveFilePicker = undefined;
  });
  if (ENGINE === 'webkit') {
    await context.addInitScript((platform) => {
      Object.defineProperty(Navigator.prototype, 'platform', { get: () => platform, configurable: true });
      Object.defineProperty(Navigator.prototype, 'maxTouchPoints', { get: () => 5, configurable: true });
    }, (d.phone ? IPHONE : IPAD).platform);
  }
  const page = await context.newPage();
  const errors = [];
  const log = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => log.push(m.text()));
  // Chrome: DevTools' touch events. WebKit (item 4c): its own protocol, through Playwright's page proxy session
  // (in process); a touchEnd there needs the lifted points, or no pointerup comes and the touch is held.
  let touch;
  let insertText;
  if (ENGINE === 'webkit') {
    const proxy = page._connection.toImpl(page).delegate._pageProxySession;
    let last = [];
    touch = (type, points) => {
      const sent = type === 'touchEnd' ? last : points;
      if (type !== 'touchEnd') last = points;
      return proxy.send('Input.dispatchTouchEvent', { type, touchPoints: sent.map(([x, y], id) => ({ x: Math.round(x), y: Math.round(y), id })) });
    };
    insertText = (text) => page.keyboard.insertText(text);
  } else {
    const cdp = await context.newCDPSession(page);
    touch = (type, points) => cdp.send('Input.dispatchTouchEvent', {
      type, touchPoints: points.map(([x, y], id) => ({ x, y, id, radiusX: 4, radiusY: 4, force: 1 })),
    });
    insertText = (text) => cdp.send('Input.insertText', { text });
  }
  const size = d.viewport;
  const s = {
    page, errors, log, d,
    async open() {
      await page.goto(BASE, { waitUntil: 'commit' });
      await page.locator('#open:not([disabled])').waitFor({ timeout: 180_000 });
      await page.waitForTimeout(2500);
    },
    async tap([x, y], wait = 900) {
      await touch('touchStart', [[x, y]]);
      await page.waitForTimeout(60);
      await touch('touchEnd', []);
      await page.waitForTimeout(wait);
    },
    async dtap([x, y], wait = 900) {
      for (let i = 0; i < 2; i++) {
        await touch('touchStart', [[x, y]]);
        await page.waitForTimeout(50);
        await touch('touchEnd', []);
        await page.waitForTimeout(120);
      }
      await page.waitForTimeout(wait);
    },
    async swipe([x1, y1], [x2, y2], wait = 900, holdMs = 0) {
      const steps = holdMs ? 24 : 16;
      await touch('touchStart', [[x1, y1]]);
      for (let i = 1; i <= steps; i++) {
        await touch('touchMove', [[x1 + ((x2 - x1) * i) / steps, y1 + ((y2 - y1) * i) / steps]]);
        await page.waitForTimeout(16);
      }
      if (holdMs) await page.waitForTimeout(holdMs);
      await touch('touchEnd', []);
      await page.waitForTimeout(wait);
    },
    // A finger moved and held still before it lifts (item 4b): no flick, the content stops where the finger did
    slide: (a, b, wait = 900) => s.swipe(a, b, wait, 400),
    // Text as an on-screen keyboard sends it: input events on the focused element, no key presses
    async ime(text, wait = 500) {
      await insertText(text);
      await page.waitForTimeout(wait);
    },
    // What has the focus inside Qt's shadow root: a text field (inputmode "text") brings up the on-screen keyboard
    focus: () => page.evaluate(() => {
      let e = document.activeElement;
      while (e?.shadowRoot?.activeElement) e = e.shadowRoot.activeElement;
      return e ? `${e.tagName}.${e.className} inputmode=${e.inputMode ?? ''}` : 'none';
    }),
    // Qt's windows on the page: [x, y, width, height, title]
    windows: () => page.evaluate(() => {
      const found = [];
      const walk = (root) => {
        for (const e of root.querySelectorAll('*')) {
          if (typeof e.className === 'string' && e.className.split(' ').includes('qt-window') && e.offsetParent !== null) {
            const r = e.getBoundingClientRect();
            const title = e.parentElement?.querySelector(':scope > .title-bar .window-name')?.textContent ?? '';
            found.push([Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height), title]);
          }
          if (e.shadowRoot) walk(e.shadowRoot);
        }
      };
      walk(document);
      return found;
    }),
    async shot(file) {
      const png = await page.screenshot({ path: join(outDir, `${name}-${file}.png`), scale: 'css' });
      const data = await page.evaluate(async ({ src, width, height }) => {
        const img = new Image();
        img.src = src;
        await img.decode();
        const c = document.createElement('canvas');
        c.width = width;
        c.height = height;
        const g = c.getContext('2d');
        g.drawImage(img, 0, 0);
        return Array.from(g.getImageData(0, 0, width, height).data);
      }, { src: `data:image/png;base64,${png.toString('base64')}`, ...size });
      return { width: size.width, height: size.height, data };
    },
    close: () => context.close(),
  };
  return s;
}

const px = (img, x, y) => {
  const i = (Math.round(y) * img.width + Math.round(x)) * 4;
  return [img.data[i], img.data[i + 1], img.data[i + 2]];
};
const isDark = ([r, g, b]) => (r + g + b) / 3 < 110;
function dark(img, [x1, y1, x2, y2]) {
  let n = 0;
  for (let y = y1; y < y2; y++) for (let x = x1; x < x2; x++) if (isDark(px(img, x, y))) n++;
  return n;
}
// The run of pixels of the same colour as (x, y), along a row or a column: a button's size
function runLength(img, [x, y], vertical) {
  const c = px(img, x, y);
  const same = (p) => Math.abs(p[0] - c[0]) + Math.abs(p[1] - c[1]) + Math.abs(p[2] - c[2]) < 12;
  let a = 0;
  let b = 0;
  while (same(vertical ? px(img, x, y - a - 1) : px(img, x - a - 1, y))) a++;
  while (same(vertical ? px(img, x, y + b + 1) : px(img, x + b + 1, y))) b++;
  return a + b + 1;
}

function scoreFiles(path) {
  const files = {};
  for (const [file, data] of Object.entries(unzipSync(readFileSync(path)))) if (file.endsWith('.mscx')) files[file] = strFromU8(data);
  return files;
}

async function explore(name) {
  const s = await session(name);
  await s.open();
  await s.shot('explore-start');
  console.log(JSON.stringify(await s.windows()));
  await s.close();
}

if (process.argv[3] === 'explore') {
  await explore(process.argv[4] ?? 'ipad');
  await browser.close();
  process.exit(0);
}

const blue = (img, [x1, y1, x2, y2]) => {
  let n = 0;
  for (let y = y1; y < y2; y++) for (let x = x1; x < x2; x++) {
    const [r, g, b] = px(img, x, y);
    if (b > r + 50 && b > 150) n++;
  }
  return n;
};
// A popup's window has a margin of up to 16 px around its content (the shadow, the arrow), which may be past the edge
const offPage = (windows, width, edge = 16) => windows.filter(([x, , w]) => x < -edge || x + w > width + edge);
// The distance between the first two rows of text in a region [x1, x2, y1, y2]: a menu's item height where no
// item is drawn highlighted (item 4e)
function rowPitch(img, [x1, x2, y1, y2]) {
  const bands = [];
  let from = null;
  let last = null;
  for (let y = y1; y < y2; y++) {
    let any = false;
    for (let x = x1; x < x2 && !any; x++) any = isDark(px(img, x, y));
    if (any) {
      if (from === null) from = y;
      last = y;
    } else if (from !== null && y - last > 8) {
      bands.push((from + last) / 2);
      from = null;
    }
  }
  if (from !== null) bands.push((from + last) / 2);
  return bands.length >= 2 ? Math.round(bands[1] - bands[0]) : 0;
}
// A popup wider than the page (the key signatures upright, item 4a) starts at the page's left edge; what doesn't fit is at the right
const startsInside = (windows) => windows.every(([x]) => x >= -16);

async function flow(name) {
  const s = await session(name);
  const { d } = s;
  const W = d.viewport.width;
  const label = (text) => `${ENGINE_LABEL}${name}: ${text}`;
  const run = async (steps) => {
    for (const [kind, ...a] of steps) {
      if (kind === 'tap') await s.tap(a);
      else if (kind === 'ime') await s.ime(a[0]);
      else if (kind === 'swipe') await s.swipe([a[0], a[1]], [a[2], a[3]]);
      else if (kind === 'slide') await s.slide([a[0], a[1]], [a[2], a[3]]);
      else if (kind === 'pan') await pan(a[0] === 'end', a[1] ?? 'x', a[2] ?? null);
      else if (kind === 'shot') await s.shot(a[0]);
      else if (kind === 'dark') {
        // Something drawn where it should be after a pan: [what, region, at least this many dark pixels]
        const img = await s.shot(a[0].replace(/\W+/g, '-'));
        const n = dark(img, a[1]);
        check(label(a[0]), n >= a[2], `${n} dark pixels`);
      }
      else if (kind === 'focus') {
        const f = await s.focus();
        check(label(`typing the ${a[0]}, the focus is on a text field (what brings up the on-screen keyboard)`), /^INPUT\..*inputmode=text/.test(f), f);
      } else if (kind === 'check') {
        const w = await s.windows();
        // Since item 4e a popup that asks for more than the page is as wide as the page (a pixel more, by rounding)
        const wide = w.length >= 3 && w.at(-1)[2] > W + 2;
        check(label(wide ? `the ${a[0]}, wider than the page, starts at its left edge (cut at the right)` : `the ${a[0]} is inside the page`),
          w.length >= 3 && (wide ? startsInside(w) : offPage(w, W, 0).length === 0 || offPage(w, W).length === 0), JSON.stringify(w));
      }
    }
  };
  // The dialog moved all the way to one side: swipes, as one may stop short. Sideways ('x', end = all the way
  // left) or, when the dialog is also lower than it wants (item 4b, a tablet on its side), up and down ('y', end =
  // all the way up, to its bottom), along the strip d.panX
  // A key of the touch bar: on a narrow screen (item 4b) the bar takes two rows, and the keys of d.bar2 are on the second
  const barKey = (k) => [d.barKeys[k], d.barY2 && d.bar2.includes(k) ? d.barY2 : d.barY];
  // `at` is the strip to swipe along when the default one is covered there (a list would scroll instead)
  async function pan(toEnd, axis = 'x', at = null) {
    // Three swipes: on the Android tablet upright the dialog has 952 px to move, more than two swipes give.
    // A phone (item 4e) has 1203 px to move and shorter swipes: d.panTimes
    for (let i = 0; i < (d.panTimes ?? 3); i++) {
      if (axis === 'y') {
        const [x0, from, to] = d.panV;
        const x = at ?? x0;
        await s.swipe(toEnd ? [x, from] : [x, to], toEnd ? [x, to] : [x, from], 600);
      } else {
        const y = at ?? d.panY;
        await s.swipe(toEnd ? [d.panFrom, y] : [d.panTo, y], toEnd ? [d.panTo, y] : [d.panFrom, y], 600);
      }
    }
  }

  await s.open();
  check(label('the interface is drawn at 1.5'), s.log.includes('[js] interface scale: 1.5'));
  if (d.phone) {
    const hint = await s.page.evaluate(() => document.querySelector('#turn-upright').hidden);
    check(label('upright, the page does not ask to turn the phone'), hint === true);
  }
  const bar = await s.page.evaluate(() => [...document.querySelectorAll('#bar button')].filter((b) => b.offsetParent).map((b) => b.offsetHeight));
  check(label("the page bar's buttons are 44 px high"), bar.length > 0 && bar.every((h) => h >= 44), bar.join(', '));
  await s.shot('01-start');
  // The touch bar is checked once the score is there (below): since item 2i1 the app starts on the Home page,
  // which has no touch bar (the check was made here until then)
  const touchBarCheck = (img) => {
    const keyH = runLength(img, d.barKey, true);
    const [undoX, undoY] = barKey('Redo');
    const rows = d.barY2 ? 'two rows (the letters, then the arrows, Esc, Undo and Redo)' : 'one row';
    check(label(`the touch bar is on ${rows}, its keys 44 px or more high`), dark(img, [0, d.barY - 10, W / 3, d.barY + 10]) > 100 && dark(img, [undoX - 20, undoY - 10, undoX + 20, undoY + 10]) > 20 && keyH >= 44,
      `key ${keyH} px`);
  };

  // 1. File > New: the New score dialog
  await s.tap(d.file);
  const menu = await s.shot('02-file-menu');
  await s.tap(d.fileNew, 2500);
  let w = await s.windows();
  check(label('File > New, by taps, opens the New score dialog'), w.some((x) => x[4] === 'New score'), JSON.stringify(w));
  // On a phone (item 4e) the list of instruments is past the dialog's edge: own steps to it
  await run(d.toFlute ?? []);
  await s.tap(d.flute, 600);
  // The Add button: at the end (the iPad), or, on a narrower screen, between the two ends (item 4b): own steps
  await run(d.addInstrument ?? [['pan', 'end'], ['tap', ...d.addArrowAtEnd]]);
  const chosen = await s.shot('03-instrument-added');
  check(label('the dialog, narrower than its content, moves sideways under a finger: the Add button and "Your score" with the Flute'),
    dark(chosen, d.chosenAtEnd) > 40, `${dark(chosen, d.chosenAtEnd)} dark pixels where the Flute is listed`);
  await run(d.toNext ?? []);
  await s.tap(d.nextAtEnd, 1500);
  if (d.page2) {
    await run(d.page2);
  } else {
    await run(d.page2AtEnd);
    await pan(false);
    await run(d.page2AtStart);
    await s.shot('04-page2');
    await pan(true);
  }
  await s.tap(d.doneAtEnd, 4000);
  w = await s.windows();
  const status = await s.page.locator('#status').textContent();
  check(label('Done creates the score'), w.length === 1 && status === 'Tablet test', `${status}, ${w.length} windows`);
  touchBarCheck(await s.shot('05-score'));

  // 2. Notes: the first measure, note input, a quarter, C D E F on the touch bar, Esc
  await s.tap(d.firstRest, 800);
  await s.tap(d.pencil, 800);
  await s.tap(d.quarter, 600);
  const noteInput = await s.shot('06-note-input');
  const durH = runLength(noteInput, d.durationButton, true);
  check(label("a toolbar button (the chosen duration) is 44 px or more high"), durH >= 44, `${durH} px`);
  for (const k of ['C', 'D', 'E', 'F']) await s.tap(barKey(k), 400);
  await s.tap(barKey('Esc'), 600);

  // 3. A dynamic from the palette drawer
  await s.tap(d.firstNote, 800);
  await s.tap(d.drawer, 1200);
  // On a short screen (item 4b) Dynamics is below the drawer's edge: a finger scrolls the list of palettes first
  await run(d.toDynamics ?? []);
  await s.tap(d.dynamics, 1000);
  await s.shot('07-dynamics');
  await s.tap(d.mf, 1000);
  await s.tap(d.outside, 1000);
  // At 360 px (item 4f) the dynamic's own popup (pp p mp mf f ff) opens over the drawer, and the first tap
  // outside closes the popup only: own steps (a second tap)
  await run(d.afterDynamic ?? []);
  await s.shot('07b-drawer-closed');

  // 4. A lyric: Add > Text > Lyrics, a submenu opened by a tap
  await s.tap(d.firstNote, 800);
  await s.shot('07c-note-selected');
  await s.tap(d.add, 800);
  await s.tap(d.addText, 1200);
  const sub = await s.shot('08-add-text');
  const menuH = d.menuRows ? rowPitch(sub, d.menuRows) : runLength(sub, d.menuItem, true);
  w = await s.windows();
  check(label('a tap on Add > Text opens its submenu, inside the page'), w.length === 3 && offPage(w, W, d.edge).length === 0, JSON.stringify(w));
  // Item 2e3 (found in 4f): a menu wider than the page starts at its left edge (16 px is the window's own margin)
  check(label('no menu starts past the page\'s left edge'), w.every(([x]) => x >= -16), JSON.stringify(w));
  check(label('a menu item is 44 px or more high'), menuH >= 44, `${menuH} px`);
  await run(d.lyrics);
  await s.page.waitForTimeout(600);
  await run([['focus', 'lyric']]);
  await s.ime('la');
  await s.tap(barKey('Esc'), 800);
  await s.tap(barKey('Esc'), 800);
  await s.shot('09-lyric');

  // 5. Playback
  const before = await s.shot('10-before-play');
  await run(d.play.slice(0, -1));
  await s.tap(d.play.at(-1).slice(1), 3000);
  const playing = await s.shot('11-playing');
  const audio = s.log.find((l) => l.startsWith('[js] audio started'));
  check(label('playback: audio started on the lifting of the finger'), audio === '[js] audio started on pointerup (touch), user activation: true', audio);
  // Playwright's WebKit for Windows has no Web Audio (item 4c): the app goes on without sound, and playback stays off
  const noAudio = s.log.find((l) => l.startsWith('[js] no Web Audio in this browser'));
  if (noAudio) {
    check(label('no Web Audio in this browser: the app says so and goes on without sound (no page error)'), !s.errors.some((e) => /Audio/.test(e)), noAudio);
  } else {
    check(label('playback: the cursor moves over the score'), blue(playing, [0, 380, W, 520]) > blue(before, [0, 380, W, 520]) + 50,
      `${blue(before, [0, 380, W, 520])} -> ${blue(playing, [0, 380, W, 520])} blue pixels`);
  }
  await s.tap(d.playButton, 1000);

  // 6. File > Save: a download (no save picker, as on an iPad or an Android tablet)
  await s.tap(d.file);
  const download = s.page.waitForEvent('download', { timeout: 15_000 }).catch(() => null);
  await s.tap(d.fileSave, 500);
  const saved = await download;
  check(label('File > Save, by taps, saves the score (a download)'), Boolean(saved));
  if (saved) {
    const path = join(outDir, `${name}-saved.mscz`);
    copyFileSync(await saved.path(), path);
    const text = Object.values(scoreFiles(path)).join('\n');
    const pitches = [...text.matchAll(/<pitch>(\d+)<\/pitch>/g)].map((m) => Number(m[1]));
    const wanted = {
      'a Flute': /<instrumentId>wind\.flutes\.flute<\/instrumentId>/.test(text),
      'D major': /<concertKey>2<\/concertKey>/.test(text),
      'the title': /<metaTag name="workTitle">Tablet test<\/metaTag>/.test(text),
      'the composer': /<metaTag name="composer">Notavia<\/metaTag>/.test(text),
      'the tempo marking': /<Tempo>/.test(text),
      'the notes C♯ D E F♯': pitches.join() === '73,74,76,78',
      'mf': /<Dynamic>[\s\S]*?<subtype>mf<\/subtype>/.test(text),
      'the lyric': /<Lyrics>[\s\S]*?<text>la<\/text>/.test(text),
    };
    const missing = Object.entries(wanted).filter(([, ok]) => !ok).map(([k]) => k);
    check(label('the saved score has the instrument, key, title, composer, tempo, notes, dynamic and lyric'), missing.length === 0,
      missing.length ? `missing: ${missing.join(', ')}; pitches ${pitches.join(',')}` : `pitches ${pitches.join(',')}`);
  }
  check(label('no page error'), s.errors.length === 0, s.errors.join('; '));
  // The page's console, for what the app logged (item 4c: the gestures that came without user activation)
  writeFileSync(join(outDir, `${name}-console.log`), s.log.join('\n'));
  void menu;
  await s.close();
}

// Item 4e: a phone held sideways. No flow: the app's bars leave the score a strip, at any scale, and the page's
// bar says to turn the phone upright. Measures the strip (the empty score area's colour, down the middle of the
// page, with no score open) and checks the notice.
async function sideways(name) {
  const s = await session(name);
  const { d } = s;
  const label = (text) => `${name}: ${text}`;
  await s.open();
  const hint = await s.page.evaluate(() => {
    const e = document.querySelector('#turn-upright');
    return { hidden: e.hidden, text: e.textContent, left: Math.round(e.getBoundingClientRect().left), width: Math.round(e.getBoundingClientRect().width) };
  });
  check(label("sideways, the page's bar says to turn the phone upright"), hint.hidden === false && hint.left < d.viewport.width, JSON.stringify(hint));
  const img = await s.shot('sideways');
  // The empty score area is one flat colour, a bluish grey darker than the bars: its longest run down the middle
  const x = Math.round(d.viewport.width / 2);
  let best = 0;
  let run = 0;
  for (let y = 46; y < d.viewport.height; y++) {
    const a = px(img, x, y - 1);
    const b = px(img, x, y);
    const same = Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) < 6;
    run = same && b[2] > b[0] + 8 && b[0] < 215 ? run + 1 : 0;
    if (run > best) best = run;
  }
  check(label('sideways, with no score open, the score area is a strip of less than a third of the page (why the notice is there)'), best > 0 && best < d.viewport.height / 3, `${best} of ${d.viewport.height} px`);
  check(label('no page error'), s.errors.length === 0, s.errors.join('; '));
  await s.close();
}

try {
  // In WebKit, the iPad only (an Android tablet's browser is Chrome)
  const names = process.argv.slice(3).length ? process.argv.slice(3) : ENGINE === 'webkit' ? ['ipad', 'ipad-land'] : Object.keys(DEVICES);
  for (const name of names) if (!DEVICES[name]) throw new Error(`unknown device ${name}`);
  for (const name of names) await (DEVICES[name].sideways ? sideways(name) : flow(name));
} finally {
  await browser.close();
  writeFileSync(join(outDir, 'results.json'), JSON.stringify(results, null, 1));
  const failed = results.filter((r) => !r.ok).length;
  console.log(`${results.length - failed} of ${results.length} passed`);
  process.exitCode = failed ? 1 : 0;
}
