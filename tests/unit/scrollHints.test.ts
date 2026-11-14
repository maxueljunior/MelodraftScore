// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  BAR_HINT_FADE,
  BAR_HINT_WIDTH,
  barScrollState,
  barScrollStep,
  installBarScrollHints,
} from '../../tools/engine-probe/overlay/src/web/appjs/distr/touchinput.js';

// Item 7b (an exception the user accepted): the bars that scroll sideways on a narrow or a touch screen show where they
// have more, with a chevron that scrolls them. In the browser: tools/engine-probe/keys/bars-check.mjs.
const QML = 'tools/engine-probe/overlay/src/web/appshell';
const read = (path: string) => readFileSync(path, 'utf8');

describe('the page bar\'s chevrons (item 7b)', () => {
  it('a chevron at each end where the bar has more, none where it fits', () => {
    expect(barScrollState({ scrollWidth: 400, clientWidth: 400, scrollLeft: 0 })).toEqual({ left: false, right: false });
    expect(barScrollState({ scrollWidth: 900, clientWidth: 400, scrollLeft: 0 })).toEqual({ left: false, right: true });
    expect(barScrollState({ scrollWidth: 900, clientWidth: 400, scrollLeft: 200 })).toEqual({ left: true, right: true });
    expect(barScrollState({ scrollWidth: 900, clientWidth: 400, scrollLeft: 500 })).toEqual({ left: true, right: false });
    // A browser's fraction of a pixel at an end is no more
    expect(barScrollState({ scrollWidth: 900.5, clientWidth: 900, scrollLeft: 0 })).toEqual({ left: false, right: false });
    expect(barScrollState({ scrollWidth: 900, clientWidth: 400, scrollLeft: 499.5 })).toEqual({ left: true, right: false });
  });

  it('a chevron scrolls by most of the bar, half of it at least', () => {
    expect(barScrollStep(393)).toBe(393 - 2 * (BAR_HINT_WIDTH + BAR_HINT_FADE));
    expect(barScrollStep(200)).toBe(100);
  });

  it('adds the two chevrons after the bar, shown by its scrolling, and a press keeps the focus', () => {
    document.body.innerHTML = '<div id="bar"><button id="b">Open score</button></div><div id="screen"></div>';
    const bar = document.querySelector('#bar') as HTMLElement;
    const size = { scrollWidth: 900, clientWidth: 393, scrollLeft: 0 };
    Object.defineProperty(bar, 'scrollWidth', { get: () => size.scrollWidth });
    Object.defineProperty(bar, 'clientWidth', { get: () => size.clientWidth });
    Object.defineProperty(bar, 'scrollLeft', { get: () => size.scrollLeft });
    const scrolled: number[] = [];
    (bar as unknown as { scrollBy: (o: { left: number }) => void }).scrollBy = ({ left }) => scrolled.push(left);
    installBarScrollHints(window, document, bar);
    const left = document.querySelector('.bar-hint-left') as HTMLButtonElement;
    const right = document.querySelector('.bar-hint-right') as HTMLButtonElement;
    expect(bar.nextElementSibling).toBe(left);
    expect(left.nextElementSibling).toBe(right);
    expect([left.hidden, right.hidden]).toEqual([true, false]);
    right.click();
    expect(scrolled).toEqual([barScrollStep(393)]);
    size.scrollLeft = 507;
    bar.dispatchEvent(new Event('scroll'));
    expect([left.hidden, right.hidden]).toEqual([false, true]);
    left.click();
    expect(scrolled[1]).toBe(-barScrollStep(393));
    const press = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
    left.dispatchEvent(press);
    expect(press.defaultPrevented).toBe(true);
    // A bar that fits (a desktop): none
    size.scrollWidth = 393;
    size.scrollLeft = 0;
    window.dispatchEvent(new Event('resize'));
    expect([left.hidden, right.hidden]).toEqual([true, true]);
  });

  it('the page installs them, with a fade that takes no press', () => {
    const html = read('tools/engine-probe/site/index.html');
    expect(html).toMatch(/installBarScrollHints\(window, document, document\.querySelector\('#bar'\), t\)/);
    expect(html).toMatch(/\.bar-hint::before \{[^}]*pointer-events: none/);
    expect(html).toMatch(/html\.touch-ui \.bar-hint \{ height: 44px; \}/);
  });
});

describe('the app\'s bars\' chevrons (item 7b)', () => {
  it('every bar that scrolls sideways has them', () => {
    expect(read(`${QML}/appshell.qrc`)).toMatch(/<file>qml\/WebScrollHints\.qml<\/file>/);
    const hinted = (file: string) => [...read(`${QML}/qml/${file}`).matchAll(/WebScrollHints \{\s*anchors\.fill: (\w+)\s*flickable: (\w+)/g)]
      .map((m) => [m[1], m[2]]);
    expect(hinted('Main.qml')).toEqual([['appMenuBar', 'appMenuBar'], ['topRow', 'topRow']]);
    expect(hinted('NotationFrame.qml')).toEqual([['toolbars', 'toolbars'], ['statusBarFlickable', 'statusBarFlickable']]);
    expect(hinted('PublishFrame.qml')).toEqual([['toolbars', 'toolbars'], ['statusBarFlickable', 'statusBarFlickable']]);
  });

  it('shows them only where the row scrolls and has more, with a target of 45 px on a touch screen', () => {
    const qml = read(`${QML}/qml/WebScrollHints.qml`);
    expect(qml).toMatch(/overflow: flickable && flickable\.interactive \? flickable\.contentWidth - flickable\.width : 0/);
    expect(qml).toMatch(/property real buttonWidth: 30/);
    expect(qml).toMatch(/icon: hint\.atLeft \? IconCode\.CHEVRON_LEFT : IconCode\.CHEVRON_RIGHT/);
  });
});
