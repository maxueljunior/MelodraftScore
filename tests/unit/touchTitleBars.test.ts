// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import {
  PAGE_THEME_PROPERTIES,
  TITLE_BAR_THEME_STYLE_ID,
  TOUCH_TITLE_BAR_CSS,
  TOUCH_TITLE_BAR_STYLE_ID,
  addTitleBarStyle,
  applyPageTheme,
  installTouchTitleBars,
  luminanceOf,
  pageThemeProperties,
  parsePageTheme,
  titleBarThemeCss,
} from '../../tools/engine-probe/overlay/src/web/appjs/distr/touchinput.js';

// Item 7a: the dialogs' title bars, which Qt for WebAssembly draws in the page with its own CSS (22 px high,
// a close button of 18), at a finger's size on a touch screen
describe('the title bars at a finger\'s size (item 7a)', () => {
  it('makes the bar 44 px high and its buttons 44 wide, with the title in a sans-serif', () => {
    const height = Number(TOUCH_TITLE_BAR_CSS.match(/\.title-bar \{ height: (\d+)px; padding-bottom: (\d+)px; \}/)?.slice(1).reduce((a, b) => Number(a) + Number(b), 0));
    expect(height).toBe(44);
    expect(TOUCH_TITLE_BAR_CSS).toMatch(/\.image-button\.action-button \{ width: 44px; \}/);
    expect(TOUCH_TITLE_BAR_CSS).toMatch(/\.image-button \{ height: 40px; \}/);
    expect(TOUCH_TITLE_BAR_CSS).toMatch(/\.window-name \{ font-family: system-ui, sans-serif; font-size: 16px; \}/);
  });

  it('puts its style into a shadow root once, after what is there (Qt\'s own style)', () => {
    const host = document.createElement('div');
    const root = host.attachShadow({ mode: 'open' });
    const qt = document.createElement('style');
    root.appendChild(qt);
    expect(addTitleBarStyle(root, document)).toBe(true);
    expect(addTitleBarStyle(root, document)).toBe(false);
    const styles = root.querySelectorAll('style');
    expect(styles.length).toBe(2);
    expect(styles[0]).toBe(qt);
    expect(styles[1].id).toBe(TOUCH_TITLE_BAR_STYLE_ID);
    expect(styles[1].textContent).toBe(TOUCH_TITLE_BAR_CSS);
  });

  it('waits for the shadow root Qt attaches to a <div> in the page\'s container when the app starts', () => {
    vi.useFakeTimers();
    try {
      const container = document.createElement('div');
      document.body.appendChild(container);
      installTouchTitleBars(window, document, container);
      vi.advanceTimersByTime(500);
      // Qt's screen: an intermediate <div> with the shadow root, and Qt's style in it
      const host = document.createElement('div');
      container.appendChild(host);
      const root = host.attachShadow({ mode: 'open' });
      root.appendChild(document.createElement('style'));
      expect(root.getElementById(TOUCH_TITLE_BAR_STYLE_ID)).toBeNull();
      vi.advanceTimersByTime(60);
      expect(root.getElementById(TOUCH_TITLE_BAR_STYLE_ID)).not.toBeNull();
      // and only once
      vi.advanceTimersByTime(1000);
      expect(root.querySelectorAll(`#${TOUCH_TITLE_BAR_STYLE_ID}`).length).toBe(1);
    } finally {
      vi.useRealTimers();
    }
  });
});

// Lote N of docs/TABLET.md: the page's two buttons, its menu and the title bars in the app's theme, as the app tells it
// (webpagetheme.cpp), on a touch screen; the light theme keeps the page's own colours
const DARK = {
  code: 'dark', backgroundPrimary: '#2d2d30', backgroundSecondary: '#363638', popupBackground: '#39393c', accent: '#2093fe',
  stroke: '#1e1e1e', button: '#595959', fontPrimary: '#ebebeb', link: '#8ec9ff', borderWidth: 0, buttonOpacityNormal: 0.7, buttonOpacityHit: 1,
};
const HC_BLACK = {
  ...DARK, code: 'high_contrast_black', backgroundSecondary: '#000000', popupBackground: '#000000', accent: '#0071da', stroke: '#ffffff',
  button: '#000000', fontPrimary: '#fffd38', link: '#ffffff', borderWidth: 1,
};
const HC_WHITE = {
  ...DARK, code: 'high_contrast_white', backgroundSecondary: '#ffffff', popupBackground: '#ffffff', accent: '#00d87d', stroke: '#000000',
  button: '#ffffff', fontPrimary: '#1e0073', link: '#000000', borderWidth: 1,
};
const LIGHT = { ...DARK, code: 'light', backgroundSecondary: '#e6e9ed', popupBackground: '#f5f5f6', button: '#cfd5dd', fontPrimary: '#111132' };

describe('the page in the app\'s theme (lote N)', () => {
  it('reads the theme the app sends, and refuses what it can\'t read', () => {
    expect(parsePageTheme(JSON.stringify(DARK))?.code).toBe('dark');
    expect(parsePageTheme(DARK)?.fontPrimary).toBe('#ebebeb');
    expect(parsePageTheme('{')).toBeNull();
    expect(parsePageTheme({ code: 'dark' })).toBeNull();
    expect(parsePageTheme({ ...DARK, button: 'grey' })).toBeNull();
    expect(parsePageTheme(null)).toBeNull();
  });

  it('keeps the page\'s own colours in the light theme', () => {
    expect(pageThemeProperties(LIGHT)).toEqual({});
    expect(titleBarThemeCss(LIGHT)).toBe('');
  });

  it('paints the buttons as the app\'s FlatButton and the menu as its popups', () => {
    const p = pageThemeProperties(DARK);
    expect(p['--page-button-bg']).toBe('rgba(89, 89, 89, 0.7)');
    expect(p['--page-button-bg-hit']).toBe('rgba(89, 89, 89, 1)');
    expect(p['--page-button-bg-open']).toBe('rgba(32, 147, 254, 0.7)');
    expect(p['--page-button-fg']).toBe('#ebebeb');
    expect(p['--page-button-border']).toBe('0');
    expect(p['--page-menu-bg']).toBe('#39393c');
    expect(p['--page-menu-fg']).toBe('#ebebeb');
    expect(p['--page-menu-link']).toBe('#8ec9ff');
    expect(p['--page-focus']).toBe('#ebebeb');
    for (const name of PAGE_THEME_PROPERTIES) expect(p[name], name).toBeTruthy();
    // the high-contrast themes: a border of the theme's width, and every text at full contrast
    const hc = pageThemeProperties(HC_BLACK);
    expect(hc['--page-button-border']).toBe('1px solid rgba(255, 255, 255, 0.7)');
    expect(hc['--page-menu-fg2']).toBe('#fffd38');
    expect(hc['--page-menu-border']).toBe('#ffffff');
  });

  it('keeps every text of the menu readable (WCAG AA, 4.5:1) in the dark and high-contrast themes', () => {
    const ratio = (a: string, b: string) => {
      const [la, lb] = [luminanceOf(a), luminanceOf(b)];
      return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
    };
    const hex = (rgb: string) => `#${(rgb.match(/\d+/g) ?? []).slice(0, 3).map((v) => Number(v).toString(16).padStart(2, '0')).join('')}`;
    for (const theme of [DARK, HC_BLACK, HC_WHITE]) {
      const p = pageThemeProperties(theme);
      const bg = p['--page-menu-bg'];
      for (const name of ['--page-menu-fg', '--page-menu-fg2', '--page-menu-link']) {
        const fg = p[name].startsWith('#') ? p[name] : hex(p[name]);
        expect(ratio(fg, bg), `${theme.code} ${name}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('colours the title bars, inverting the close and maximize buttons on a dark bar, not the window\'s icon', () => {
    const dark = titleBarThemeCss(DARK);
    expect(dark).toContain('.qt-decorated-window.has-border { background-color: #363638; border-color: #363638; }');
    expect(dark).toContain('.window-name { color: #ebebeb; }');
    expect(dark).toContain('.action-button img { filter: invert(1); }');
    expect(dark).not.toMatch(/frameless/);
    const hcBlack = titleBarThemeCss(HC_BLACK);
    expect(hcBlack).toContain('outline: 1px solid #ffffff;');
    expect(titleBarThemeCss(HC_WHITE)).not.toContain('invert(1)');
  });

  it('sets the custom properties on the page and the bars\' style in Qt\'s shadow root, and takes them back for light', () => {
    vi.useFakeTimers();
    try {
      const container = document.createElement('div');
      document.body.appendChild(container);
      const bars = installTouchTitleBars(window, document, container);
      // the theme can come before Qt's screen
      expect(applyPageTheme(document, JSON.stringify(DARK), bars)?.code).toBe('dark');
      expect(document.documentElement.style.getPropertyValue('--page-menu-bg')).toBe('#39393c');
      expect(document.documentElement.dataset.appTheme).toBe('dark');
      const host = document.createElement('div');
      container.appendChild(host);
      const root = host.attachShadow({ mode: 'open' });
      root.appendChild(document.createElement('style'));
      vi.advanceTimersByTime(60);
      const styles = root.querySelectorAll('style');
      expect(styles[1].id).toBe(TOUCH_TITLE_BAR_STYLE_ID);
      expect(styles[2].id).toBe(TITLE_BAR_THEME_STYLE_ID);
      expect(styles[2].textContent).toBe(titleBarThemeCss(DARK));
      // Preferences > Appearance: back to light
      applyPageTheme(document, LIGHT, bars);
      expect(document.documentElement.style.getPropertyValue('--page-menu-bg')).toBe('');
      expect(root.getElementById(TITLE_BAR_THEME_STYLE_ID)?.textContent).toBe('');
      expect(document.documentElement.dataset.appTheme).toBe('light');
      // something unreadable changes nothing
      expect(applyPageTheme(document, 'nonsense', bars)).toBeNull();
      expect(document.documentElement.dataset.appTheme).toBe('light');
    } finally {
      vi.useRealTimers();
    }
  });
});
