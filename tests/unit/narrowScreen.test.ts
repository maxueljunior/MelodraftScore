import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';

// Item 2f3 (touch): the app and the page agree on what a narrow screen is. The app's QML switches to the
// drawers and the scrolling bars below the desktop's smallest window (AppWindow.qml, minimumWidth 1050),
// and the page's bar scrolls on one line below the same width. The behavior itself is checked in the
// browser by tools/engine-probe/keys/drawers-check.mjs.
const QML = 'tools/engine-probe/overlay/src/web/appshell/qml';
const read = (path: string) => readFileSync(path, 'utf8');

describe('narrow screens (item 2f3)', () => {
  it('the app uses the desktop window\'s minimum width, 1050 px', () => {
    for (const file of ['Main.qml', 'NotationFrame.qml']) {
      expect(read(`${QML}/${file}`)).toMatch(/readonly property bool narrow: width > 0 && width < 1050/);
    }
  });

  it('the mixer is a drawer below the minimum height too, 500 px', () => {
    expect(read(`${QML}/NotationFrame.qml`)).toMatch(/mixerAsDrawer: narrow \|\| \(windowHeight > 0 && windowHeight < 500\)/);
  });

  it('the page bar scrolls on one line below the same width, and since item 7f2 at any width', () => {
    const html = read('tools/engine-probe/site/index.html');
    const dom = new JSDOM(html);
    const css = [...dom.window.document.querySelectorAll('style')].map((s) => s.textContent).join('\n');
    // Item 7f2: the bar's texts in another language don't fit at the desktop's widths either, so the rule has no
    // media query any more (English fits from 1050 px, where nothing scrolls)
    expect(css).not.toMatch(/@media \(max-width: \d+px\)/);
    expect(css).toMatch(/\n\s*#bar \{ overflow-x: auto; overflow-y: hidden; scrollbar-width: none; \}/);
    expect(css).toMatch(/\n\s*#bar > \* \{ flex-shrink: 0; white-space: nowrap; \}/);
  });

  it('the note input bar gets the room it has, as on the desktop', () => {
    // Since lote A of docs/TABLET.md (2026-11-14) a narrow touch screen keeps the bar to the toolbar's width and puts
    // the buttons that don't fit in its "More" popup; a narrow screen with a mouse still scrolls it
    expect(read(`${QML}/NotationFrame.qml`)).toMatch(/maximumWidth: !root\.narrow \? toolbars\.width : webOverflow \? toolbars\.width - 4 : 100000/);
    expect(read(`${QML}/NotationFrame.qml`)).toMatch(/webOverflow: root\.narrow && touchBar\.isOpen/);
  });
});
