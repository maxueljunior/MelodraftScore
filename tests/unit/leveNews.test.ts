// Item L46 of docs/LEVE-REGISTRO.md: what is new in each version (leve/src/news/news.ts). A version cannot change without its
// texts, in the seven languages, and it is never mixed with the version of MuseScore Studio written in the files.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CATALOG_NUMBER, MELODRAFT_VERSION } from '../../landing/src/version';
import { CODES, type Lang } from '../../leve/src/languages';
import { MUSESCORE_VERSION } from '../../leve/src/engineVersion';
import { NEWS, NEWS_TEXTS } from '../../leve/src/news/news';
import { newsDue } from '../../leve/src/news/newsDue';

const LANGS = Object.keys(CODES) as Lang[];
const every = NEWS.flatMap((release) => [...release.main.flatMap(({ title, text }) => [title, text]), ...release.more]);

describe('what is new in each version', () => {
  it('has the texts of the version the app says it is, first', () => {
    expect(NEWS[0].version, 'landing/src/version.ts changed: write what is new in leve/src/news/news.ts').toBe(MELODRAFT_VERSION);
    expect(CATALOG_NUMBER).toBe(`MLD ${MELODRAFT_VERSION}`);
  });

  it('goes from the newest version to the oldest, each with its month', () => {
    for (const [i, { version, month }] of NEWS.entries()) {
      expect(version).toMatch(/^\d+\.\d+\.\d+$/);
      expect(month).toMatch(/^20\d\d-(0[1-9]|1[0-2])$/);
      const older = NEWS[i + 1];
      if (!older) continue;
      expect(newsDue(older.version, version), `${version} over ${older.version}`).toBe(true);
      expect(month >= older.month, `${version}: ${month}`).toBe(true);
    }
  });

  it('says from 2 to 4 things in the popup, or one for a small fix, each with a drawing of the app', () => {
    const page = readFileSync('leve/index.html', 'utf8');
    for (const { version, main } of NEWS) {
      expect(main.length, version).toBeGreaterThanOrEqual(version.endsWith('.0') ? 2 : 1);
      expect(main.length, version).toBeLessThanOrEqual(4);
      for (const { icon } of main) expect(page, icon).toContain(`<symbol id="${icon}"`);
    }
  });

  it('says each thing once', () => {
    for (const { version, main, more } of NEWS) {
      const said = [...main.map(({ title }) => title.pt), ...main.map(({ text }) => text.pt), ...more.map(({ pt }) => pt)];
      expect(said.filter((text, i) => said.indexOf(text) !== i), version).toEqual([]);
    }
  });

  it('is written in the seven languages, short, without MuseScore\'s name', () => {
    for (const said of [...every, ...(['version', 'also', 'all'] as const).map((key) => Object.fromEntries(LANGS.map((l) => [l, NEWS_TEXTS[l][key]])) as Record<Lang, string>)]) {
      expect(Object.keys(said).sort(), said.pt).toEqual([...LANGS].sort());
      for (const lang of LANGS) {
        expect(said[lang]?.trim(), `${lang}: ${said.pt}`).toBeTruthy();
        expect(said[lang].length, said[lang]).toBeLessThanOrEqual(190);
        expect(said[lang]).not.toMatch(/muse ?score|\s$|^\s| {2}/i);
        // (a text left in another language)
        if (lang !== 'pt' && said.pt.length > 20) expect(said[lang]).not.toBe(said.pt);
      }
      // (French keeps its signs on the line of the word)
      expect(said.fr).not.toMatch(/ [:;?!»]|« /);
    }
  });

  it('is due once: to a newer version than the one seen, never to an older one', () => {
    expect(newsDue(undefined, '4.8.0')).toBe(true);
    expect(newsDue('4.8.0', '4.8.0')).toBe(false);
    expect(newsDue('4.8.0', '4.8.1')).toBe(true);
    expect(newsDue('4.9.0', '4.10.0')).toBe(true);
    expect(newsDue('4.10.0', '4.9.3')).toBe(false);
    expect(newsDue('4.8.1', '4.8.0')).toBe(false);
  });

  it('leaves the version inside the files alone', () => {
    expect(MUSESCORE_VERSION).toBe('4.7.6');
    for (const file of ['pdf', 'exportPages']) {
      const source = readFileSync(`leve/src/${file}.ts`, 'utf8');
      expect(source).toContain('${MUSESCORE_VERSION}');
      expect(source).not.toContain('MELODRAFT_VERSION');
    }
  });

  it('is the one place of the number: nowhere is it written by hand', () => {
    const files = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? files(join(dir, entry.name)) : /\.(ts|astro|html|css)$/.test(entry.name) ? [join(dir, entry.name)] : []));
    const byHand = [...files('landing/src'), ...files('leve/src'), 'leve/index.html'].filter((file) => /MLD \d/.test(readFileSync(file, 'utf8')));
    expect(byHand).toEqual([]);
  }, 30_000);
});
