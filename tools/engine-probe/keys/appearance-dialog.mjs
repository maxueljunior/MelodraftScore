// Item 2e2b: the cases of keys/appearance-check.mjs that go through the dialog itself (Preferences > Appearance on
// the web, 1600×1000): "dialog" (each option changed, then OK or Cancel, and Reset appearance to default), "reset"
// (Reset appearance to default from the real app's "reset" case, against what the real app wrote), "colors" (the
// page's and the background's colors chosen in the color dialog, whose lines the real app is then given) and
// "follow" (Follow system theme, with Chrome's prefers-color-scheme).
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// Places on the Appearance page (the page at its top), 1600×1000
const P = {
  dark: [840, 391], // the Dark theme's radio button
  follow: [621, 436], // Follow system theme
  highContrast: [621, 468], // Enable high-contrast
  accent2: [895, 508], // the second accent color
  invert: [628, 621], // Invert score colors
  pageColor: [886, 662], // the page's color field
};
// The page scrolled to its end (12 notches down at 900,600)
const END = {
  backgroundColor: [886, 469],
  textSize: [870, 664],
  reset: [712, 743],
};
// The color dialog (QColorDialog): its "HTML:" field and its OK button, from the top left of its window (with the
// title bar)
const COLOR = { html: [422, 385], ok: [349, 426] };

// Qt's windows on the page, in stacking order (the z-index Qt for WebAssembly gives them)
const windows = (page) => page.evaluate(() => {
  const found = [];
  const walk = (root) => {
    for (const e of root.querySelectorAll('*')) {
      if (typeof e.className === 'string' && e.className.split(' ').includes('qt-decorated-window') && getComputedStyle(e).display !== 'none') {
        const r = e.getBoundingClientRect();
        if (r.width > 0) found.push({ x: r.x, y: r.y, w: r.width, h: r.height, z: Number(e.style.zIndex) || 0, title: e.querySelector('.window-name')?.textContent ?? '' });
      }
      if (e.shadowRoot) walk(e.shadowRoot);
    }
  };
  walk(document);
  return found.sort((a, b) => a.z - b.z);
});

// A color typed into the color dialog opened by a click on a color field, then OK; and whether the dialog was the
// window in front
async function pickColor(t, field, color) {
  await t.click(field, 2500);
  const shown = await windows(t.page);
  const dlg = shown.find((w) => w.title === 'Select Color');
  const inFront = Boolean(dlg) && shown[shown.length - 1] === dlg;
  if (!dlg) return { inFront, shown };
  await t.click([dlg.x + COLOR.html[0], dlg.y + COLOR.html[1]], 300);
  await t.page.keyboard.press('Control+a');
  await t.page.keyboard.type(color, { delay: 30 });
  await t.page.keyboard.press('Tab');
  await t.page.waitForTimeout(300);
  await t.click([dlg.x + COLOR.ok[0], dlg.y + COLOR.ok[1]], 1500);
  return { inFront, shown };
}

const menubarColor = async (t, pixels, mode) => mode(await pixels(await t.page.screenshot({ scale: 'css' })), [300, 44, 1000, 66]);

// What "Reset appearance to default" leaves: the theme, the inversion and each theme's accent color
const resetKeys = (text) => ({
  theme: /currentThemeCode=(\S+)/.exec(text)?.[1] ?? null,
  inversion: /scoreColorInversion=(\S+)/.exec(text)?.[1] ?? null,
  accents: [...text.matchAll(/accentColor\\":\\"(#[0-9a-fA-F]+)\\".*?codeKey\\":\\"([a-z_]+)\\"/g)].map((m) => `${m[2]} ${m[1].toLowerCase()}`).sort().join(', '),
});

export async function run(name, h) {
  const { open, check, threeShots, compareColors, extra, saveExtra, CANCEL, OK, pixels, mode, hex, same, outDir } = h;
  if (name === 'dialog') {
    const t = await open(name, []);
    const before = await menubarColor(t, pixels, mode);
    // Dark, then Cancel: nothing written, and the app back to light
    await t.preferences();
    await t.click(P.dark, 1000);
    const dark = await menubarColor(t, pixels, mode);
    await t.click(CANCEL, 1500);
    const after = await menubarColor(t, pixels, mode);
    const ini0 = await t.keptIni();
    check('dialog: Dark shows at once, and Cancel puts the light theme back and writes nothing',
      !same(dark, before, 6) && same(after, before) && !ini0.includes('currentThemeCode'), `menu bar ${hex(before)} → ${hex(dark)} → ${hex(after)}; ini ${JSON.stringify(ini0)}`);
    // Each option, then OK
    await t.preferences();
    await t.page.screenshot({ path: join(outDir, name, '01-page.png'), scale: 'css' });
    await t.click(P.dark, 1000);
    await t.click(P.highContrast, 1000);
    await t.page.screenshot({ path: join(outDir, name, '02-hc.png'), scale: 'css' });
    await t.click(P.highContrast, 1000);
    await t.click(P.accent2, 800);
    await t.click(P.invert, 800);
    await t.wheel([900, 600], -12);
    await t.page.screenshot({ path: join(outDir, name, '03-end.png'), scale: 'css' });
    await t.click(END.textSize, 300);
    await t.page.keyboard.press('Control+a');
    await t.page.keyboard.type('14', { delay: 40 });
    await t.page.keyboard.press('Enter');
    await t.page.waitForTimeout(800);
    await t.page.screenshot({ path: join(outDir, name, '03b-size.png'), scale: 'css' });
    await t.click(OK, 1500);
    const ini = await t.keptIni();
    const want = ['application\\currentThemeCode=dark', 'application\\themes=', 'accentColor\\":\\"#e1720b', 'scoreColorInversion=true', 'theme\\fontSize=14'];
    const missing = want.filter((l) => !ini.includes(l));
    check('dialog: OK writes the real app\'s keys (theme, accent color, inverted colors, text size)', !missing.length, `missing ${JSON.stringify(missing)}`);
    // Follow system theme
    await t.preferences();
    await t.click(P.follow, 1000);
    await t.click(OK, 1500);
    const ini2 = await t.keptIni();
    check('dialog: Follow system theme writes application\\followSystemTheme=true', ini2.includes('application\\followSystemTheme=true'), '');
    check('dialog: no error in the page', !t.errors.length, t.errors.join(' | '));
    await t.close();
    return;
  }
  if (name === 'reset') {
    // "Reset appearance to default" from the dark theme, inverted colors and an accent color (the lines
    // appearance-real.ps1 gives the real app in its "reset" case), then OK: what is written, against the real app's
    // settings.after.ini
    const lines = extra.reset;
    if (!lines) {
      console.log('      (reset: no lines; the "accent" case\'s lines with the dark theme and inversion, in extra.txt)');
      return;
    }
    const t = await open(name, lines);
    await t.preferences();
    await t.wheel([900, 600], -12);
    await t.click(END.reset, 1500);
    await t.page.screenshot({ path: join(outDir, name, '04-reset.png'), scale: 'css' });
    await t.click(OK, 1500);
    const web = resetKeys(await t.keptIni());
    const realFile = h.realDir && join(h.realDir, 'reset', 'settings.after.ini');
    const real = realFile && existsSync(realFile) ? resetKeys(readFileSync(realFile, 'utf8')) : null;
    check('reset: Reset appearance to default writes what the real app writes (the theme stays, inversion off, every theme\'s default accent)',
      web.inversion === 'false' && web.accents.includes('dark #2093fe') && (!real || JSON.stringify(web) === JSON.stringify(real)),
      `web ${JSON.stringify(web)}; real ${real ? JSON.stringify(real) : 'none'}`);
    check('reset: no error in the page', !t.errors.length, t.errors.join(' | '));
    await t.close();
    return;
  }
  if (name === 'follow') {
    // The browser says the system is dark: the app, set to follow it, opens dark (the real app on this computer,
    // whose Windows is in dark mode, the same); then the system turns light while the app is open, and dark again
    const t = await open(name, h.INI.follow, { colorScheme: 'dark' });
    await threeShots(t);
    const darkMenu = await menubarColor(t, pixels, mode);
    await t.page.emulateMedia({ colorScheme: 'light' });
    await t.page.waitForTimeout(1500);
    const lightMenu = await menubarColor(t, pixels, mode);
    await t.page.emulateMedia({ colorScheme: 'dark' });
    await t.page.waitForTimeout(1500);
    const darkAgain = await menubarColor(t, pixels, mode);
    check('follow: the theme follows the system\'s when it changes while the app is open (dark → light → dark)',
      !same(darkMenu, lightMenu, 6) && same(darkMenu, darkAgain), `menu bar ${hex(darkMenu)} → ${hex(lightMenu)} → ${hex(darkAgain)}`);
    check('follow: no error in the page', !t.errors.length, t.errors.join(' | '));
    await t.close();
    await compareColors(name, null);
    return;
  }
  if (name === 'colors') {
    // The page's and the background's colors chosen in the color dialog (which must open in front of
    // Preferences), then OK; the lines written are given to a fresh profile here and to the real app
    // (appearance-real.ps1 -extra <outDir>/extra.txt)
    const t = await open(`${name}-dialog`, []);
    await t.preferences();
    const page = await pickColor(t, P.pageColor, '#ffe4b5');
    await t.wheel([900, 600], -12);
    const background = await pickColor(t, END.backgroundColor, '#3c6e5a');
    await t.page.screenshot({ path: join(outDir, `${name}-dialog`, 'picked.png'), scale: 'css' });
    check('colors: the color dialog opens in front of Preferences (both times)', page.inFront && background.inFront,
      JSON.stringify([page.shown.map((w) => w.title || 'main'), background.shown.map((w) => w.title || 'main')]));
    await t.click(OK, 1500);
    const ini = await t.keptIni();
    const lines = ini.split('\n').filter((l) => l.startsWith('canvas\\foreground\\') || l.startsWith('canvas\\background\\'));
    check('colors: OK writes the page\'s and the light theme\'s background color', lines.some((l) => l.startsWith('canvas\\foreground\\color='))
      && lines.some((l) => l.startsWith('canvas\\background\\lightTheme_score_background_color=')), JSON.stringify(lines));
    check('colors: no error in the page (dialog)', !t.errors.length, t.errors.join(' | '));
    await t.close();
    extra.colors = ['[ui]', ...lines];
    saveExtra();
    const t2 = await open(name, extra.colors);
    await threeShots(t2);
    check('colors: no error in the page', !t2.errors.length, t2.errors.join(' | '));
    await t2.close();
    await compareColors(name, (web) => {
      check('colors: the page is #ffe4b5 and the grey around it #3c6e5a', same(web.page, [0xff, 0xe4, 0xb5]) && same(web.around, [0x3c, 0x6e, 0x5a]),
        `page ${hex(web.page)}, around ${hex(web.around)}`);
    });
  }
}
