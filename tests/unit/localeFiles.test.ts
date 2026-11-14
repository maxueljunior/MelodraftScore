import { describe, expect, it } from 'vitest';
import {
  LOCALE_DIR,
  SETTINGS_INI,
  effectiveLanguageCode,
  fetchLocaleFiles,
  iniLanguage,
  languageFileNames,
  writeLocaleFiles,
  lastModifiedOf,
} from '../../tools/engine-probe/overlay/src/web/appjs/distr/localefiles.js';
import { STORAGE_PREFIX } from '../../tools/engine-probe/overlay/src/web/appjs/distr/keptfiles.js';

// The translation files of the WebAssembly version (item 5f): the page downloads the ones the app's
// LanguagesService will pick, as effectiveLanguageCode in src/framework/languages does.

const LANGUAGES = new Set(['de', 'en_GB', 'en_US', 'pt', 'pt_BR', 'sv', 'sv_SE', 'ca@valencia', 'zh_CN', 'hi_IN']);

describe('the language the app picks', () => {
  it.each([
    ['system', ['en-US', 'en'], 'en_US'],
    ['system', ['en'], 'en_US'],
    ['system', ['en-AU'], 'en_GB'],
    ['system', ['pt-BR', 'en-US'], 'pt_BR'],
    ['system', ['fr-FR', 'de'], 'de'],
    ['system', ['sv-SE'], 'sv'],
    ['system', ['xx'], ''],
    ['', ['en-US'], 'en_US'],
    ['de', ['en-US'], 'de'],
    ['en_GB', ['en-US'], 'en_GB'],
    ['zh', ['en-US'], 'zh_CN'],
    ['ca_ES_valencia', [], 'ca@valencia'],
    ['en@placeholder', [], 'en@placeholder'],
    ['xx', ['en-US'], ''],
  ])('setting %s, browser %j: %s', (setting, system, code) => {
    expect(effectiveLanguageCode(setting, LANGUAGES, system)).toBe(code);
  });

  it('reads the language from MuseScore4.ini', () => {
    expect(iniLanguage(null)).toBe('system');
    expect(iniLanguage('[application]\nfoo=1\n')).toBe('system');
    // QSettings puts the key "language" (no "/") in [General], as the app writes it (item 2e)
    expect(iniLanguage('[General]\nlanguage=pt_BR\n\n[application]\nlanguage=de\n')).toBe('pt_BR');
    expect(iniLanguage('[languages]\nlanguage=de\n')).toBe('system');
    expect(iniLanguage('[General]\r\nlanguage="en_GB"\r\n')).toBe('en_GB');
    expect(iniLanguage('[General]\nlanguage=\n')).toBe('system');
  });
});

function fakeFetch(files: Record<string, string | Uint8Array>) {
  const asked: string[] = [];
  const fetch = async (url: string) => {
    asked.push(url);
    const body = files[url];
    if (body === undefined) return { ok: false, status: 404, arrayBuffer: async () => new ArrayBuffer(0) };
    const bytes = typeof body === 'string' ? new TextEncoder().encode(body) : body;
    return { ok: true, status: 200, arrayBuffer: async () => new Uint8Array(bytes).buffer as ArrayBuffer };
  };
  return { fetch, asked };
}

function storageWith(ini: string | null): Storage {
  return {
    getItem: (key: string) => (key === STORAGE_PREFIX + SETTINGS_INI ? ini : null),
  } as unknown as Storage;
}

const JSON_TEXT = JSON.stringify({ en_GB: 'English (GB)', en_US: 'English (US)', de: 'Deutsch' });

describe('downloading the files', () => {
  it('downloads languages.json and the two files of the system language only', async () => {
    const { fetch, asked } = fakeFetch({
      'locale/languages.json': JSON_TEXT,
      'locale/musescore_en_US.qm': new Uint8Array([1, 2]),
      'locale/instruments_en_US.qm': new Uint8Array([3]),
      'locale/musescore_en_GB.qm': new Uint8Array([9]),
    });
    const result = await fetchLocaleFiles({ fetch, storage: storageWith(null), systemLanguages: ['en-US', 'en'] });
    expect(result.code).toBe('en_US');
    expect(result.errors).toEqual([]);
    expect(asked).toEqual(['locale/files.json', 'locale/languages.json', 'locale/musescore_en_US.qm', 'locale/instruments_en_US.qm']);
    expect(result.files.map((f) => f.path)).toEqual([
      `${LOCALE_DIR}/languages.json`, `${LOCALE_DIR}/musescore_en_US.qm`, `${LOCALE_DIR}/instruments_en_US.qm`,
    ]);
    expect([...result.files[1].data]).toEqual([1, 2]);
  });

  it('follows the language set in Preferences', async () => {
    const { fetch, asked } = fakeFetch({ 'locale/languages.json': JSON_TEXT });
    const result = await fetchLocaleFiles({ fetch, storage: storageWith('[General]\nlanguage=en_GB\n'), systemLanguages: ['en-US'] });
    expect(result.code).toBe('en_GB');
    expect(asked.slice(2)).toEqual(['locale/musescore_en_GB.qm', 'locale/instruments_en_GB.qm']);
  });

  it('starts without a language when a file is missing, without throwing', async () => {
    const { fetch } = fakeFetch({ 'locale/languages.json': JSON_TEXT });
    const result = await fetchLocaleFiles({ fetch, storage: null, systemLanguages: ['de-DE', 'de'] });
    expect(result.code).toBe('de');
    expect(result.files.map((f) => f.path)).toEqual([`${LOCALE_DIR}/languages.json`]);
    expect(result.errors.length).toBe(2);

    const offline = await fetchLocaleFiles({ fetch: async () => { throw new Error('offline'); }, storage: null, systemLanguages: ['en-US'] });
    expect(offline.code).toBe('');
    expect(offline.files).toEqual([]);
  });

  it('downloads nothing more when no language matches', async () => {
    const { fetch, asked } = fakeFetch({ 'locale/languages.json': JSON_TEXT });
    const result = await fetchLocaleFiles({ fetch, storage: null, systemLanguages: ['ja-JP'] });
    expect(result.code).toBe('');
    expect(asked).toEqual(['locale/files.json', 'locale/languages.json']);
  });

  it('downloads every file of the language listed in files.json, as the app scans the folder (item 2e)', async () => {
    const list = ['instruments_pt.qm', 'instruments_pt_BR.qm', 'musescore_pt.qm', 'musescore_pt_BR.qm', 'qt_pt_BR.qm', 'qt_pt_PT.qm', 'qtbase_pt_BR.qm'];
    const files: Record<string, string | Uint8Array> = {
      'locale/files.json': JSON.stringify(list),
      'locale/languages.json': JSON.stringify({ pt: 'Português', pt_BR: 'Português (Brasil)', en_US: 'English (US)' }),
    };
    for (const name of list) files['locale/' + name] = new Uint8Array([name.length]);
    const { fetch, asked } = fakeFetch(files);
    const result = await fetchLocaleFiles({ fetch, storage: storageWith('[General]\nlanguage=pt_BR\n'), systemLanguages: ['en-US'] });
    expect(result.code).toBe('pt_BR');
    expect(result.errors).toEqual([]);
    expect(asked.slice(2)).toEqual(['locale/instruments_pt_BR.qm', 'locale/musescore_pt_BR.qm', 'locale/qt_pt_BR.qm', 'locale/qtbase_pt_BR.qm']);
    expect(result.files.length).toBe(5);
  });

  it('picks the names that end with the language code', () => {
    const list = ['musescore_pt.qm', 'musescore_pt_BR.qm', 'qt_pt_PT.qm', 'instruments_ca@valencia.qm', 'qtbase_ca.qm'];
    expect(languageFileNames('pt', list)).toEqual(['musescore_pt.qm']);
    expect(languageFileNames('ca', list)).toEqual(['qtbase_ca.qm']);
    expect(languageFileNames('ca@valencia', list)).toEqual(['instruments_ca@valencia.qm']);
    expect(languageFileNames('de', null)).toEqual(['musescore_de.qm', 'instruments_de.qm']);
  });

  it('writes the files into the file system, making the folders', () => {
    const dirs: string[] = [];
    const files = new Map<string, Uint8Array>();
    const FS = {
      mkdir: (p: string) => { if (dirs.includes(p)) throw new Error('EEXIST'); dirs.push(p); },
      writeFile: (p: string, d: Uint8Array) => { files.set(p, d); },
    };
    const written = writeLocaleFiles(FS, [{ path: `${LOCALE_DIR}/languages.json`, data: new Uint8Array([1]) }, { path: `${LOCALE_DIR}/a.qm`, data: new Uint8Array([2]) }]);
    expect(dirs).toEqual(['/files', '/files/share', '/files/share/locale']);
    expect(written).toEqual([`${LOCALE_DIR}/languages.json`, `${LOCALE_DIR}/a.qm`]);
    expect(files.size).toBe(2);
  });

  it("gives each .qm file the site's time of change, so a newer downloaded translation wins (item 7f3)", async () => {
    const lastModified = 'Wed, 22 Oct 2026 13:11:18 GMT';
    const fetch = async (url: string) => {
      if (url.endsWith('files.json')) return { ok: false, status: 404, arrayBuffer: async () => new ArrayBuffer(0) };
      const body = url.endsWith('languages.json') ? new TextEncoder().encode(JSON_TEXT) : new Uint8Array([7]);
      return { ok: true, status: 200, arrayBuffer: async () => body.buffer as ArrayBuffer, headers: { get: (n: string) => (n === 'Last-Modified' ? lastModified : null) } };
    };
    const result = await fetchLocaleFiles({ fetch, storage: null, systemLanguages: ['en-US'] });
    expect(result.files.slice(1).map((f) => f.modified)).toEqual([Date.parse(lastModified), Date.parse(lastModified)]);
    const times = new Map<string, number>();
    const FS = { mkdir: () => {}, writeFile: () => {}, utime: (p: string, _a: number, m: number) => { times.set(p, m); } };
    writeLocaleFiles(FS, result.files);
    expect(times.get(`${LOCALE_DIR}/musescore_en_US.qm`)).toBe(Date.parse(lastModified));
    expect(lastModifiedOf({ headers: { get: () => null } })).toBe(0);
    expect(lastModifiedOf(undefined)).toBe(0);
  });
});
