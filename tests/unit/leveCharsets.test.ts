// The list of Preferences > Import > "Overture import character set" in the light version (leve/src/importPrefs.ts,
// item L4m of docs/LEVE.md): the desktop app lists every name and alias of Qt's codecs, sorted byte by byte
// (QTextCodec::availableCodecs()); the engine decodes each of them (tools/leve/engine/levetextcodec.cpp).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { IMPORT_DEFAULTS, OVERTURE_CHARSETS } from '../../leve/src/importPrefs';

/** The names and aliases of the engine's codec table ({ K::Kind, index, "name", { "alias", ... } }). */
function engineNames(): string[] {
  const source = readFileSync('tools/leve/engine/levetextcodec.cpp', 'utf8');
  const names: string[] = [];
  for (const row of source.matchAll(/\{ K::\w+, \d+, ("[^"]*"), \{([^}]*)\} \}/g)) {
    names.push(JSON.parse(row[1]) as string, ...[...row[2].matchAll(/"[^"]*"/g)].map((a) => JSON.parse(a[0]) as string));
  }
  return names;
}

describe('Overture import character sets', () => {
  it('are the names and aliases of all the engine’s codecs, as many as Qt has', () => {
    const engine = engineNames();
    // TSCII, 9 ISCII, 30 one-byte codecs (90 names), 10 Chinese, Japanese and Korean ones (19), System, 6 UTF-16 and
    // UTF-32, Latin-9, Latin-1 and UTF-8 (9)
    expect(new Set(engine).size).toBe(engine.length);
    expect([...engine].sort()).toEqual(OVERTURE_CHARSETS);
    expect(OVERTURE_CHARSETS).toHaveLength(135);
  });

  it('are sorted byte by byte, as the desktop sorts them, with GBK by default', () => {
    expect(OVERTURE_CHARSETS.slice(0, 4)).toEqual(['ASMO-708', 'Apple Roman', 'Big5', 'Big5-ETen']);
    expect(OVERTURE_CHARSETS.at(-1)).toBe('windows-949');
    expect(OVERTURE_CHARSETS).toContain(IMPORT_DEFAULTS.overtureCharset);
  });
});
