// @vitest-environment jsdom
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  PAGE_TEXTS,
  appText,
  createPageTexts,
  englishText,
  formatText,
  htmlLanguage,
  loadPageTexts,
  pageTextsFileName,
  textDirection,
  translateElements,
} from '../../tools/engine-probe/overlay/src/web/appjs/distr/pagetexts.js';
import { appFileStatus, exportStatus } from '../../tools/engine-probe/overlay/src/web/appjs/distr/exportfiles.js';
import { installBarScrollHints } from '../../tools/engine-probe/overlay/src/web/appjs/distr/touchinput.js';

// Item 7f2 (the user's decision of 2026-11-13): the page's own texts, which the desktop app doesn't have (its bar, its
// status messages, its notices), in the language the app picks, written for each of the app's languages; English
// for English (US and GB). The files are the site's locale/page_<code>.json.

const read = (path: string) => readFileSync(path, 'utf8');
const LANGUAGES = Object.keys(JSON.parse(read('tests/fixtures/locale/languages.json')));
const LOCALE_DIR = 'tools/engine-probe/site/locale';
const files = readdirSync(LOCALE_DIR).filter((name) => name.startsWith('page_'));
const fileOf = (code: string): Record<string, string> => JSON.parse(read(`${LOCALE_DIR}/page_${code}.json`));
const marks = (text: string) => (text.match(/%[1-9]/g) ?? []).sort().join(',');
const IDS = Object.keys(PAGE_TEXTS);

const fakeFetch = (files: Record<string, string>, asked: string[] = []) => async (url: string) => {
  asked.push(url);
  const body = files[url];
  return { ok: body !== undefined, status: body === undefined ? 404 : 200, text: async () => body ?? '' };
};
const site = (code: string) => ({
  'locale/languages.json': read('tests/fixtures/locale/languages.json'),
  [`locale/${encodeURIComponent(`page_${code}.json`)}`]: read(`${LOCALE_DIR}/page_${code}.json`),
});
const iniWith = (language: string) => ({
  getItem: (key: string) => (key.endsWith('MuseScore4.ini') ? `[General]\nlanguage=${language}\n` : null),
});

describe('the page\'s texts in the app\'s languages (item 7f2)', () => {
  it('every language of the app but English has its file, and no file is for another', () => {
    const expected = LANGUAGES.filter((code) => code !== 'en_US' && code !== 'en_GB').map((code) => `page_${code}.json`).sort();
    expect(files.sort()).toEqual(expected);
    expect(files.length).toBe(68);
    expect(pageTextsFileName('en_US')).toBe('');
    expect(pageTextsFileName('en_GB')).toBe('');
    expect(pageTextsFileName('')).toBe('');
    expect(pageTextsFileName('pt_BR')).toBe('page_pt_BR.json');
  });

  it('each file has every text, in the English order, with the same %1, %2', () => {
    for (const name of files) {
      const code = name.slice('page_'.length, -'.json'.length);
      const texts = fileOf(code);
      expect(Object.keys(texts), code).toEqual(IDS);
      for (const id of IDS) {
        expect(typeof texts[id] === 'string' && texts[id].trim().length > 0, `${code} ${id}`).toBe(true);
        expect(marks(texts[id]), `${code} ${id}`).toBe(marks(PAGE_TEXTS[id]));
      }
    }
  });

  it('the files are translations, not English, and keep the names that are not translated', () => {
    for (const name of files) {
      const code = name.slice('page_'.length, -'.json'.length);
      const texts = fileOf(code);
      expect(texts.ready, code).not.toBe(PAGE_TEXTS.ready);
      expect(texts.tabBlocked, code).not.toBe(PAGE_TEXTS.tabBlocked);
      expect(texts.sourceLink, code).toContain('GPL-3.0');
      expect(texts.sourceLink, code).toContain('MuseScore Studio');
      expect(texts.sourceLink, code).toContain('Muse Group');
      expect(texts.addSoundFont, code).toContain('SoundFont');
      expect(texts.downloadedPrint, code).toContain('PDF');
    }
  });

  it('every id the page and its modules use is a text, and every text is used', () => {
    const sources = [
      read('tools/engine-probe/site/index.html'),
      read('tools/engine-probe/overlay/src/web/appjs/distr/exportfiles.js'),
      read('tools/engine-probe/overlay/src/web/appjs/distr/touchinput.js'),
    ].join('\n');
    const used = new Set<string>();
    for (const m of sources.matchAll(/\bt\('([A-Za-z]+)'/g)) used.add(m[1]);
    for (const m of sources.matchAll(/data-text="([A-Za-z]+)"/g)) used.add(m[1]);
    // lote N of docs/TABLET.md: an accessible name (the ⋯ button's)
    for (const m of sources.matchAll(/data-label="([A-Za-z]+)"/g)) used.add(m[1]);
    for (const m of sources.matchAll(/t\(one \? '([A-Za-z]+)' : '([A-Za-z]+)'/g)) used.add(m[1]).add(m[2]);
    for (const m of sources.matchAll(/'(scroll(?:Left|Right))'/g)) used.add(m[1]);
    for (const id of used) expect(IDS, id).toContain(id);
    expect([...IDS].filter((id) => !used.has(id))).toEqual([]);
  });

  it('the page writes no English status of its own any more', () => {
    const html = read('tools/engine-probe/site/index.html');
    expect(html).not.toMatch(/status\.textContent = ['`]/);
    expect(html).not.toMatch(/\.textContent = `(?:Open|Choose)/);
    expect(html).not.toMatch(/READY_TEXT/);
    // the bar's texts wait for the language (no English first), and the chevrons get theirs
    expect(html).toMatch(/<html lang="en" class="texts-pending">/);
    expect(html).toMatch(/html\.texts-pending #bar > :not\(#brand\) \{ visibility: hidden; \}/);
    expect(html).toMatch(/classList\.remove\('texts-pending'\)/);
  });

  it('formats as QString::arg does, and falls back to English', () => {
    expect(formatText('%1 is not in the folder %2', ['a.mscx', 'Scores'])).toBe('a.mscx is not in the folder Scores');
    expect(formatText('%1, skipped %2', ['Exported %2', 3])).toBe('Exported %2, skipped 3');
    expect(formatText('Open %1', [])).toBe('Open %1');
    const t = createPageTexts({ ready: 'Pronto.', saved: '' });
    expect(t('ready')).toBe('Pronto.');
    expect(t('saved', 'x.mscz')).toBe('Saved x.mscz');
    expect(englishText('opening', 'a.mscz')).toBe('Opening a.mscz...');
  });

  it('picks the language as the app does, and downloads only its file', async () => {
    let asked: string[] = [];
    const de = await loadPageTexts({ fetch: fakeFetch(site('de'), asked), storage: null, systemLanguages: ['de-DE'] });
    expect(de.code).toBe('de');
    expect(de.lang).toBe('de');
    expect(de.dir).toBe('ltr');
    expect(de.t('openScore')).toBe('Partitur öffnen');
    expect(de.t('saved', 'Lied.mscz')).toBe('Lied.mscz gespeichert');
    expect(asked).toEqual(['locale/languages.json', 'locale/page_de.json']);

    // Preferences > General first, as for the app (MuseScore4.ini kept by the page)
    asked = [];
    const pt = await loadPageTexts({ fetch: fakeFetch(site('pt_BR'), asked), storage: iniWith('pt_BR'), systemLanguages: ['de-DE'] });
    expect([pt.code, pt.lang, pt.t('ready')]).toEqual(['pt_BR', 'pt-BR', 'Pronto. Abra uma partitura ou solte uma aqui.']);

    // Chrome's "pt-PT, pt, en-US": the app picks pt_BR (Qt's likely form of "pt" comes first), and so does the page
    const chrome = await loadPageTexts({ fetch: fakeFetch(site('pt_BR')), storage: null, systemLanguages: ['pt-PT', 'pt', 'en-US'] });
    expect(chrome.code).toBe('pt_BR');

    // Hebrew, right to left
    const he = await loadPageTexts({ fetch: fakeFetch(site('he')), storage: null, systemLanguages: ['he-IL'] });
    expect([he.code, he.dir]).toEqual(['he', 'rtl']);

    // English: no file
    asked = [];
    const en = await loadPageTexts({ fetch: fakeFetch(site('de'), asked), storage: null, systemLanguages: ['en-US', 'en'] });
    expect(en.code).toBe('en_US');
    expect(en.t('ready')).toBe(PAGE_TEXTS.ready);
    expect(asked).toEqual(['locale/languages.json']);

    // A language the app doesn't have, a file that isn't there, no languages.json: English, never a throw
    const none = await loadPageTexts({ fetch: fakeFetch(site('de')), storage: null, systemLanguages: ['xx'] });
    expect([none.code, none.t('ready')]).toEqual(['', PAGE_TEXTS.ready]);
    const missing = await loadPageTexts({ fetch: fakeFetch({ 'locale/languages.json': read('tests/fixtures/locale/languages.json') }), storage: null, systemLanguages: ['fr-FR'] });
    expect([missing.code, missing.t('ready'), missing.errors.length]).toEqual(['fr', PAGE_TEXTS.ready, 1]);
    const offline = await loadPageTexts({ fetch: async () => { throw new Error('offline'); }, storage: null, systemLanguages: ['fr-FR'] });
    expect([offline.code, offline.t('ready')]).toEqual(['', PAGE_TEXTS.ready]);
  });

  it('the lang attribute and the direction of each language', () => {
    expect(htmlLanguage('pt_BR')).toBe('pt-BR');
    expect(htmlLanguage('ca@valencia')).toBe('ca-valencia');
    expect(htmlLanguage('uz@Latn')).toBe('uz-Latn');
    expect(htmlLanguage('')).toBe('en');
    for (const code of ['ar', 'ar_DZ', 'ar_EG', 'ar_SD', 'fa', 'he']) expect(textDirection(code), code).toBe('rtl');
    for (const code of LANGUAGES.filter((c) => !['ar', 'ar_DZ', 'ar_EG', 'ar_SD', 'fa', 'he'].includes(c))) expect(textDirection(code), code).toBe('ltr');
  });

  it('translates the page\'s elements, the chevrons\' names too', () => {
    document.body.innerHTML = `<div id="bar"><button id="open" data-text="openScore">Open score</button>
      <span id="status" data-text="loading">Loading...</span></div>`;
    const bar = document.querySelector('#bar')!;
    installBarScrollHints(window, document, bar);
    expect(document.querySelector('.bar-hint-left')!.getAttribute('aria-label')).toBe('Scroll the bar left');
    const t = createPageTexts(fileOf('he'));
    translateElements(document, t, 'rtl');
    expect(document.querySelector('#open')!.textContent).toBe('פתיחת פרטיטורה');
    expect((document.querySelector('#open') as HTMLElement).dir).toBe('rtl');
    expect(document.querySelector('#status')!.textContent).toBe('בטעינה...');
    expect(document.querySelector('.bar-hint-left')!.getAttribute('aria-label')).toBe('גלילת הסרגל שמאלה');
    expect(document.querySelector('.bar-hint-right')!.getAttribute('aria-label')).toBe('גלילת הסרגל ימינה');
  });

  it('the export and save messages in the page\'s language', () => {
    const t = createPageTexts(fileOf('pt_BR'));
    expect(exportStatus({ written: ['a.pdf'], downloaded: [], failed: [], skipped: [], folder: null } as any, t)).toBe('a.pdf exportado');
    expect(exportStatus({ written: ['a.png', 'b.png'], downloaded: [], failed: [], skipped: ['c.png'], folder: 'Exports' } as any, t))
      .toBe('2 arquivos exportados para Exports; pulados: 1');
    expect(exportStatus({ written: [], downloaded: ['a.pdf', 'b.pdf'], failed: [], skipped: [], folder: null } as any, t)).toBe('2 arquivos baixados');
    expect(exportStatus({ written: [], downloaded: [], failed: [], skipped: ['a.pdf'], folder: null } as any, t)).toBe('Nada foi exportado: todos os arquivos foram pulados');
    expect(appFileStatus({ written: 'atalhos.xml' }, t)).toBe('atalhos.xml salvo');
    // English without one, as before
    expect(exportStatus({ written: ['c.png'], downloaded: [], failed: [], skipped: ['a', 'b'], folder: 'Exports' } as any)).toBe('Exported c.png to Exports, skipped 2');
  });

  it('asks the app for its own texts (the pickers\' file types), English before it runs', () => {
    const calls: unknown[][] = [];
    const Module = {
      _parityTranslate: () => 0,
      ccall: (...args: unknown[]) => {
        calls.push(args);
        return args[3] && (args[3] as string[])[1] === 'MuseScore files' ? 'Arquivos do MuseScore' : (args[3] as string[])[1];
      },
    };
    expect(appText(Module, 'project', 'MuseScore files')).toBe('Arquivos do MuseScore');
    expect(calls[0]).toEqual(['parityTranslate', 'string', ['string', 'string'], ['project', 'MuseScore files']]);
    expect(appText(undefined, 'project', 'MIDI files')).toBe('MIDI files');
    expect(appText({ ccall: () => { throw new Error('no'); }, _parityTranslate: () => 0 }, 'project', 'MEI files')).toBe('MEI files');
    // the page's picker types and the app's export of the call
    const html = read('tools/engine-probe/site/index.html');
    expect(html).toMatch(/description: appText\(window\.muapi\?\.Module, 'project', description\)/);
    expect(html).toMatch(/types: scoreTypes\(\)/);
    expect(html).toMatch(/types: saveTypes\(\)/);
    expect(read('tools/engine-probe/overlay/src/app/exported_functions.cmake')).toMatch(/_parityTranslate[,\]]/);
    expect(read('tools/engine-probe/overlay/src/app/webapi_export.cpp')).toMatch(/const char\* parityTranslate\(const char\* context, const char\* text\)/);
  });

  it('the touch bar\'s keys are named in the app\'s language', () => {
    const qml = read('tools/engine-probe/overlay/src/web/appshell/qml/WebTouchBar.qml');
    expect(qml).toMatch(/name: qsTrc\("action", "Undo"\)/);
    expect(qml).toMatch(/name: qsTrc\("action", "Redo"\)/);
    expect(qml).toMatch(/label: "Esc", name: qsTranslate\("QShortcut", "Esc"\)/);
    for (const key of ['Left', 'Up', 'Down', 'Right']) expect(qml).toContain(`name: qsTranslate("QShortcut", "${key}")`);
  });
});
