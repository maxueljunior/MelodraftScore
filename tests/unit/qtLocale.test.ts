import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { systemUiLanguages } from '../../tools/engine-probe/overlay/src/web/appjs/distr/qtlocale.js';
import { effectiveLanguageCode } from '../../tools/engine-probe/overlay/src/web/appjs/distr/localefiles.js';

// Item 7f: the app picks its language from QLocale::system().uiLanguages(), which on the web is the browser's
// navigator.languages with the forms Qt adds to each. The page does the same in JavaScript (qtlocale.js) to download
// the right translation before the app starts. The oracle is Qt 6.10.2 itself, the Qt of the build, with the system's
// languages given as Qt for WebAssembly gives them (tools/engine-probe/make-qt-locale-data.sh).

const oracle: { system: string; uiLanguages: string }[] = JSON.parse(
  readFileSync(new URL('../fixtures/locale/ui-languages.json', import.meta.url), 'utf8'),
);
// The tag's share/locale/languages.json, the app's 71 languages
const LANGUAGES = new Set(Object.keys(JSON.parse(
  readFileSync(new URL('../fixtures/locale/languages.json', import.meta.url), 'utf8'),
)));

// LanguagesService::effectiveLanguageCode over Qt's own list (the oracle)
function pickFrom(uiLanguages: string[]): string {
  const special: Record<string, string> = {
    ca_valencia: 'ca@valencia', ca_ES_valencia: 'ca@valencia', en_AU: 'en_GB', en_NZ: 'en_GB', en: 'en_US', hi: 'hi_IN', mn: 'mn_MN', zh: 'zh_CN',
  };
  for (let code of uiLanguages) {
    code = code.replace(/-/g, '_');
    if (code === 'sv_SE') code = 'sv';
    if (LANGUAGES.has(code)) return code;
    if (special[code]) return special[code];
  }
  return '';
}

describe("QLocale::system().uiLanguages() from the browser's languages", () => {
  it('has the oracle', () => {
    expect(oracle.length).toBeGreaterThan(150);
  });

  it.each(oracle.filter((c) => c.system).map((c) => [c.system, c.uiLanguages]))('%s gives %s, as Qt 6.10.2', (system, expected) => {
    expect(systemUiLanguages(system.split(',')).join(',')).toBe(expected);
  });

  it.each(oracle.filter((c) => c.system).map((c) => [c.system, pickFrom(c.uiLanguages.split(','))]))(
    '%s: the page downloads %j, the language the app picks',
    (system, code) => {
      expect(effectiveLanguageCode('system', LANGUAGES, system.split(','))).toBe(code);
    },
  );

  it("Safari's one language gives the app's language, not none (the defect of item 7f)", () => {
    expect(effectiveLanguageCode('system', LANGUAGES, ['de-DE'])).toBe('de');
    expect(effectiveLanguageCode('system', LANGUAGES, ['fr-FR'])).toBe('fr');
    expect(effectiveLanguageCode('system', LANGUAGES, ['ja-JP'])).toBe('ja');
    expect(effectiveLanguageCode('system', LANGUAGES, ['ar-SA'])).toBe('ar');
    expect(effectiveLanguageCode('system', LANGUAGES, ['he-IL'])).toBe('he');
    expect(effectiveLanguageCode('system', LANGUAGES, ['pt-BR'])).toBe('pt_BR');
    expect(effectiveLanguageCode('system', LANGUAGES, ['pt-PT'])).toBe('pt');
    expect(effectiveLanguageCode('system', LANGUAGES, ['no'])).toBe('nb');
    expect(effectiveLanguageCode('system', LANGUAGES, ['zh-Hant-TW'])).toBe('zh_TW');
  });

  it('an empty list is the fallback, en-US, as Qt 6.10.2 gives it', () => {
    const empty = oracle.find((c) => c.system === '');
    expect(systemUiLanguages([]).join(',')).toBe(empty?.uiLanguages);
  });
});
