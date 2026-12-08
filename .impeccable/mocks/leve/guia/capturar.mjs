// L11a: captures of the real light app (dist-leve, served by `npm run preview:leve`), the backgrounds of the guide's
// mockups. For each screen it saves the app at each moment the guide shows (fundo/<tela>-<estado>.png) and the boxes of
// the elements the balloons point at (fundo/alvos.js). Two backgrounds carry the proposal itself, put into the live page
// only for the picture (the app is not changed): the Help item and the strip on Home (guia.css).
// Run: npm run build:leve, npm run preview:leve, then node .impeccable/mocks/leve/guia/capturar.mjs
import { chromium } from '@playwright/test';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, 'fundo');
mkdirSync(out, { recursive: true });
const URL = process.env.LEVE_URL || 'http://127.0.0.1:4174/';
const SCREENS = {
  pc: { width: 1600, height: 1000, touch: false },
  tablet: { width: 820, height: 1180, touch: true },
  celular: { width: 390, height: 844, touch: true },
};

async function box(page, sel) {
  const el = page.locator(sel).filter({ visible: true }).first();
  if (!(await el.count())) return null;
  const b = await el.boundingBox();
  return b && { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) };
}
const quiet = (page) => page.waitForFunction(() => !document.querySelector('.toast:not(:empty)'), null, { timeout: 8000 }).catch(() => {}).then(() => page.waitForTimeout(900));

/** File > New from Home, Piano, Done: the score the guide makes */
async function newPianoScore(page, t, shot) {
  await page.locator('#new-score').click();
  await page.waitForSelector('dialog[open] .dlg-foot .btn.primary', { timeout: 30000 });
  await page.waitForTimeout(1200);
  if (t) t.dialog = await box(page, 'dialog[open]');
  if (shot) await shot('novo');
  const search = page.locator('dialog[open] input[type="search"]').filter({ visible: true }).first();
  if (t) t.instSearch = await box(page, 'dialog[open] input[type="search"]');
  await search.fill('Piano');
  await page.waitForTimeout(500);
  const rows = page.locator('dialog[open] .inst-row').filter({ visible: true });
  const exact = rows.filter({ hasText: /^Piano$/ });
  await ((await exact.count()) ? exact.first() : rows.filter({ hasText: /Piano/ }).first()).click();
  await page.waitForTimeout(200);
  await page.locator('dialog[open] .inst-add').click();
  await page.waitForTimeout(500);
  if (t) t.done = await box(page, 'dialog[open] .dlg-foot .btn.primary');
  if (shot) await shot('novo-piano');
  await page.locator('dialog[open] .dlg-foot .btn.primary').click();
  await page.waitForSelector('dialog[open]', { state: 'detached', timeout: 10000 }).catch(() => {});
  await page.waitForTimeout(3000);
}

const all = {};
const browser = await chromium.launch();
// The real engraving of the four notes, sharp (2x), for the balloon and the strip
{
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 2, locale: 'pt-BR' });
  const page = await ctx.newPage();
  await page.goto(URL);
  await page.waitForSelector('#new-score', { state: 'visible' });
  await newPianoScore(page);
  await page.keyboard.press('n');
  for (const k of ['c', 'd', 'e', 'f']) {
    await page.keyboard.press(k);
    await page.waitForTimeout(300);
  }
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(1200);
  await quiet(page);
  await page.screenshot({ path: join(out, 'quatro-notas.png'), clip: { x: 640, y: 300, width: 200, height: 136 } });
  await ctx.close();
}
const notesPic = 'data:image/png;base64,' + readFileSync(join(out, 'quatro-notas.png')).toString('base64');
for (const [name, s] of Object.entries(SCREENS)) {
  const ctx = await browser.newContext({
    viewport: { width: s.width, height: s.height },
    deviceScaleFactor: 1,
    locale: 'pt-BR',
    hasTouch: s.touch,
    isMobile: s.touch && s.width < 500,
    acceptDownloads: true,
  });
  // Saving without the File System Access picker (headless has no window for it): the app's download path
  await ctx.addInitScript(() => {
    delete window.showSaveFilePicker;
  });
  const page = await ctx.newPage();
  const t = (all[name] = {});
  const shot = async (state) => page.screenshot({ path: join(out, `${name}-${state}.png`) });
  await page.goto(URL);
  await page.waitForSelector('#new-score', { state: 'visible' });
  await page.waitForTimeout(800);
  t.newScore = await box(page, '#new-score');
  await shot('inicio');

  // Home with the strip that brings the guide back (the proposal, put into the page for the picture)
  await page.addStyleTag({ path: join(here, 'guia.css') });
  await page.evaluate((pic) => {
    const strip = document.createElement('section');
    strip.className = 'g-strip';
    strip.id = 'g-strip';
    strip.innerHTML = `<img src="${pic}" alt="" width="132" height="90"><div><h2>Sua primeira partitura</h2><p>Um guia de uns três minutos: criar, escrever notas, tocar, salvar e exportar, na tela de verdade.</p></div><button class="g-btn" type="button">Abrir o guia</button><button class="g-x" type="button" aria-label="Esconder" title="Esconder (o guia continua em Ajuda e em Aprender)"><svg class="g-i" viewBox="0 0 20 20" aria-hidden="true"><path d="M5.5 5.5l9 9M14.5 5.5l-9 9"/></svg></button>`;
    document.getElementById('no-recent').after(strip);
  }, notesPic);
  t.strip = await box(page, '#g-strip');
  await shot('inicio-faixa');
  await page.evaluate(() => document.getElementById('g-strip').remove());

  // The Learn page with the guide's entry
  await page.locator('.home-only [data-home-page="learn"]').filter({ visible: true }).first().click().catch(() => {});
  await page.waitForTimeout(400);
  await page.evaluate((pic) => {
    const learn = document.querySelector('[data-home="learn"]');
    if (!learn) return;
    const strip = document.createElement('section');
    strip.className = 'g-strip';
    strip.style.marginTop = '24px';
    strip.innerHTML = `<img src="${pic}" alt="" width="132" height="90"><div><h2>Sua primeira partitura</h2><p>Um guia de uns três minutos: criar, escrever notas, tocar, salvar e exportar, na tela de verdade.</p></div><button class="g-btn primary" type="button">Abrir o guia</button><span></span>`;
    learn.querySelector('.none')?.remove();
    learn.querySelector('.disp').after(strip);
  }, notesPic);
  await shot('aprender');
  await page.locator('.home-only [data-home-page="scores"]').filter({ visible: true }).first().click().catch(() => {});
  await page.waitForTimeout(300);

  await newPianoScore(page, t, shot);
  t.noteInput = await box(page, s.width < 600 ? '[data-a="note-input"]' : '#notes button:first-child');
  t.tab = await box(page, '.tablist [role="tab"], .title-sel');
  t.play = await box(page, '#play');
  t.exportBtn = await box(page, s.width < 600 ? '.head .exp' : '.btn.exp');
  await quiet(page);
  await shot('partitura');

  // Note input on (N): the durations and, on touch, the letter keys
  await page.keyboard.press('n');
  await page.waitForTimeout(600);
  await quiet(page);
  t.quarter = await box(page, '#notes button[aria-pressed="true"]:not(:first-child)');
  t.knotes = await box(page, '#note-keys .knotes');
  t.noteTip = await box(page, '#note-tip');
  await shot('entrada');
  for (const k of ['c', 'd']) {
    await page.keyboard.press(k);
    await page.waitForTimeout(300);
  }
  await page.waitForTimeout(800);
  await quiet(page);
  await shot('notas2');
  for (const k of ['e', 'f']) {
    await page.keyboard.press(k);
    await page.waitForTimeout(300);
  }
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(800);
  await quiet(page);
  await shot('escrita');

  // Saved (Ctrl+S: the download path, as a browser without the picker saves)
  const dl = page.waitForEvent('download', { timeout: 15000 }).catch(() => null);
  await page.keyboard.press('Control+s');
  await page.waitForTimeout(1500);
  // a Save dialog of the app (name, where): its main action
  const primary = page.locator('dialog[open] .dlg-foot .btn.primary');
  if (await primary.count()) {
    t.saveDialog = true;
    await primary.click();
  }
  const d = await dl;
  t.saved = d ? d.suggestedFilename() : null;
  await page.waitForTimeout(1500);
  await quiet(page);
  t.tabSaved = await box(page, '.tablist [role="tab"], .title-sel');
  await shot('salva');

  // The Help menu (on a narrow screen, under "Menu"), with the guide's item after "Ask for help"
  if (await page.locator('#menubar').isVisible()) {
    await page.locator('#menubar [role="menuitem"]').filter({ hasText: /Ajuda/ }).first().click();
  } else {
    await page.locator('#menu1').click();
    await page.waitForTimeout(400);
    await page.locator('[role="menuitem"]').filter({ visible: true }).filter({ hasText: /Ajuda/ }).first().click();
  }
  await page.waitForTimeout(500);
  await shot('ajuda');
  await page.evaluate(() => {
    const menus = [...document.querySelectorAll(".pop, [role=menu]")].filter((m) => m.checkVisibility() && /Manual online/.test(m.textContent));
    const menu = menus.at(-1);
    const items = [...menu.querySelectorAll('[role="menuitem"]')];
    const handbook = items.find((i) => /Manual online/.test(i.textContent));
    const ask = items.find((i) => /Pedir ajuda/.test(i.textContent)) || handbook;
    const item = handbook.cloneNode(true);
    item.id = 'g-help-item';
    const label = [...item.querySelectorAll('*')].filter((n) => n.textContent.trim() === handbook.textContent.trim()).at(-1);
    label.textContent = 'Guia: sua primeira partitura';
    item.removeAttribute('aria-disabled');
    ask.after(item);
    item.focus();
  });
  await page.waitForTimeout(200);
  t.helpItem = await box(page, '#g-help-item');
  await shot('ajuda-guia');
  await ctx.close();
}

await browser.close();
writeFileSync(join(out, 'alvos.js'), `// Written by capturar.mjs: the boxes the balloons point at, per screen.\nwindow.ALVOS = ${JSON.stringify(all, null, 1)};\n`);
console.log(JSON.stringify(all.pc));
