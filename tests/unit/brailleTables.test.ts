import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  EMBEDDED_TABLES,
  TABLES_DIR,
  createBrailleTables,
  isTableName,
  tableClosure,
  tableFileOf,
} from '../../tools/engine-probe/overlay/src/web/appjs/distr/brailletables.js';
import { decodeTable, includesOf, installedNames } from '../../tools/engine-probe/make-braille-tables.mjs';

// The braille tables in the WebAssembly version (item 2e3e): the build embeds the files of the default settings, and
// the page downloads any other table of Preferences > Braille, with the tables it includes, when the app asks.

describe('tableFileOf', () => {
  it('reads the file between the brackets, as NotationBraille::updateTableForLyricsFromPreferences', () => {
    expect(tableFileOf('Portuguese contracted braille [pt.tbl]')).toBe('pt.tbl');
    expect(tableFileOf('Danish 6-dot uncontracted braille (1993 standard) [da-dk-g16-lit_1993.ctb]')).toBe('da-dk-g16-lit_1993.ctb');
    expect(tableFileOf('no brackets')).toBe('');
    expect(tableFileOf('empty []')).toBe('');
    expect(tableFileOf(undefined)).toBe('');
  });
});

describe('isTableName', () => {
  it('takes one file name of the tables folder, and no path', () => {
    expect(isTableName('en_US-comp8-ext.tbl')).toBe(true);
    expect(isTableName('Es-Es-G0.utb')).toBe(true);
    expect(isTableName('../MuseScoreStudio.wasm')).toBe(false);
    expect(isTableName('a/b.ctb')).toBe(false);
    expect(isTableName('')).toBe(false);
    expect(isTableName(3)).toBe(false);
  });
});

describe('tableClosure', () => {
  const includes = { 'a.ctb': ['b.cti', 'c.uti'], 'b.cti': ['c.uti', 'd.dis'], 'c.uti': ['a.ctb'] };
  it('gives the included files first, the table last, once each, and follows a cycle once', () => {
    expect(tableClosure('a.ctb', includes)).toEqual(['c.uti', 'd.dis', 'b.cti', 'a.ctb']);
    expect(tableClosure('x.tbl', includes)).toEqual(['x.tbl']);
    expect(tableClosure('x.tbl', null)).toEqual(['x.tbl']);
  });
});

describe('make-braille-tables.mjs', () => {
  it('reads the install list of a CMakeLists.txt, without the commented names', () => {
    const cmake = 'install(FILES\n    # Alphabetical order please!\n    a.ctb\n    # old.ctb\n    b.utb c.tbl\n    DESTINATION ${X}tables\n)\n';
    expect(installedNames(cmake)).toEqual(['a.ctb', 'b.utb', 'c.tbl']);
  });
  it('finds the include lines, also in a table written in UTF-16', () => {
    const text = '# include not-this.cti\ninclude en-chardefs.cti # a comment\n  include  spaces.uti\nsign \\x0020 0\ninclude \\\n  joined.uti\n';
    expect(includesOf(text)).toEqual(['en-chardefs.cti', 'spaces.uti', 'joined.uti']);
    const utf16 = new Uint8Array([0xff, 0xfe, ...[...'include x.uti\n'].flatMap((c) => [c.charCodeAt(0), 0])]);
    expect(includesOf(decodeTable(utf16))).toEqual(['x.uti']);
  });
});

describe('EMBEDDED_TABLES', () => {
  it('is the list that exported_functions.cmake embeds in the build', () => {
    const cmake = readFileSync('tools/engine-probe/overlay/src/app/exported_functions.cmake', 'utf8');
    const list = /set\(PARITY_BRAILLE_TABLES([\s\S]*?)\)/.exec(cmake)![1].trim().split(/\s+/);
    expect(new Set(list)).toEqual(EMBEDDED_TABLES);
  });
});

// A stand-in for Emscripten's FS: the files written, and analyzePath
function memoryFs(existing: string[] = []) {
  const files = new Map<string, Uint8Array>(existing.map((p) => [p, new Uint8Array()]));
  const dirs = new Set<string>();
  return {
    files,
    dirs,
    mkdir: (p: string) => {
      if (dirs.has(p)) throw new Error('EEXIST');
      dirs.add(p);
    },
    writeFile: (p: string, d: Uint8Array) => files.set(p, d),
    analyzePath: (p: string) => ({ exists: files.has(p) || dirs.has(p) }),
  };
}

function site(manifest: unknown, files: Record<string, string>) {
  const asked: string[] = [];
  const fetch = async (url: string) => {
    asked.push(url);
    const name = decodeURIComponent(url.replace(/^braille-tables\//, ''));
    if (name === 'tables.json') return { ok: true, status: 200, json: async () => manifest, arrayBuffer: async () => new ArrayBuffer(0) };
    if (!(name in files)) return { ok: false, status: 404, json: async () => null, arrayBuffer: async () => new ArrayBuffer(0) };
    const bytes = new TextEncoder().encode(files[name]);
    return { ok: true, status: 200, json: async () => null, arrayBuffer: async () => bytes.buffer };
  };
  return { asked, fetch };
}

describe('createBrailleTables', () => {
  const manifest = {
    files: ['pt.tbl', 'pt-chardefs.cti', 'braille-patterns.cti', 'unicode.dis', 'loop.ctb'],
    includes: { 'pt.tbl': ['pt-chardefs.cti', 'braille-patterns.cti'], 'loop.ctb': ['loop.ctb', 'missing.cti'] },
  };
  const files = { 'pt.tbl': 'include pt-chardefs.cti', 'pt-chardefs.cti': 'letter a 1', 'braille-patterns.cti': '', 'loop.ctb': '' };

  it('downloads the table and what it includes, but not the embedded files, and writes the table last', async () => {
    const fs = memoryFs();
    const s = site(manifest, files);
    const tables = createBrailleTables({ fetch: s.fetch, fs: () => fs });
    const r = await tables.load('pt.tbl');
    expect(r).toEqual({ ok: true, written: [`${TABLES_DIR}/pt-chardefs.cti`, `${TABLES_DIR}/pt.tbl`], error: '' });
    expect(s.asked).toEqual(['braille-tables/tables.json', 'braille-tables/pt-chardefs.cti', 'braille-tables/pt.tbl']);
    expect(new TextDecoder().decode(fs.files.get(`${TABLES_DIR}/pt.tbl`))).toBe('include pt-chardefs.cti');
    expect(fs.dirs.has('/files') && fs.dirs.has(TABLES_DIR)).toBe(true);
  });

  it('downloads nothing for a table already there, and the list only once', async () => {
    const fs = memoryFs([`${TABLES_DIR}/pt-chardefs.cti`, `${TABLES_DIR}/pt.tbl`]);
    const s = site(manifest, files);
    const tables = createBrailleTables({ fetch: s.fetch, fs: () => fs });
    expect(await tables.load('pt.tbl')).toEqual({ ok: true, written: [], error: '' });
    expect(await tables.load('pt.tbl')).toEqual({ ok: true, written: [], error: '' });
    expect(s.asked).toEqual(['braille-tables/tables.json']);
  });

  it('asks once for two requests of the same table at the same time', async () => {
    const fs = memoryFs();
    const s = site(manifest, files);
    const tables = createBrailleTables({ fetch: s.fetch, fs: () => fs });
    const [a, b] = await Promise.all([tables.load('pt.tbl'), tables.load('pt.tbl')]);
    expect(a.ok && b.ok).toBe(true);
    expect(s.asked.filter((u) => u.endsWith('/pt.tbl'))).toHaveLength(1);
  });

  it('writes nothing when a file is missing on the site, a name is not a table, or there is no file system yet', async () => {
    const fs = memoryFs();
    const s = site(manifest, files);
    const tables = createBrailleTables({ fetch: s.fetch, fs: () => fs });
    const loop = await tables.load('loop.ctb');
    expect(loop.ok).toBe(false);
    expect(loop.error).toMatch(/404/);
    expect(fs.files.size).toBe(0);
    expect((await tables.load('../x.ctb')).ok).toBe(false);
    expect((await tables.load('nothere.ctb')).error).toMatch(/not on the site/);
    const none = createBrailleTables({ fetch: s.fetch, fs: () => null });
    expect((await none.load('pt.tbl')).error).toMatch(/no file system/);
  });

  it('tries the list again after a failure', async () => {
    const fs = memoryFs();
    let fail = true;
    const s = site(manifest, files);
    const fetch = async (url: string) => {
      if (fail && url.endsWith('tables.json')) {
        fail = false;
        return { ok: false, status: 503, json: async () => null, arrayBuffer: async () => new ArrayBuffer(0) };
      }
      return s.fetch(url);
    };
    const tables = createBrailleTables({ fetch, fs: () => fs });
    expect((await tables.load('pt.tbl')).ok).toBe(false);
    expect((await tables.load('pt.tbl')).ok).toBe(true);
  });
});
