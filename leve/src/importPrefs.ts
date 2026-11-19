// Edit > Preferences > Import (item L4e of docs/LEVE.md): the settings MuseScore Studio's import page changes
// (ImportPreferencesModel), kept in this browser. Each import reads them: the page gives them to the engine with the
// file (leve_set_import_option), by the desktop app's settings keys, with the desktop's defaults.
import type { ImportOptions } from './protocol';

/** Preferences > Import. `style`: "Use style file", the file's name and text; null for "Built-in style". */
export interface ImportPrefs {
  style: { name: string; text: string } | null;
  musicXmlLayout: boolean;
  musicXmlBreaks: boolean;
  musicXmlDefaultFont: boolean;
  musicXmlInferText: boolean;
  /** "Shortest note", in ticks (a quarter is 480, Constants::DIVISION). */
  midiShortestNote: number;
  midiRoundTempo: boolean;
  meiLayout: boolean;
  /** "Overture import character set": a codec's name (item L4b4). */
  overtureCharset: string;
}

/** The desktop app's defaults (musicxmlconfiguration.cpp, midiconfiguration.cpp, meiconfiguration.cpp,
 *  oveconfiguration.cpp, notationconfiguration.cpp). */
export const IMPORT_DEFAULTS: Readonly<ImportPrefs> = {
  style: null,
  musicXmlLayout: true,
  musicXmlBreaks: true,
  musicXmlDefaultFont: false,
  musicXmlInferText: false,
  midiShortestNote: 480 / 4,
  midiRoundTempo: true,
  meiLayout: true,
  overtureCharset: 'GBK',
};

/** The character sets of "Overture import character set" that the engine has (tools/leve/engine/levetextcodec.cpp):
 *  of the desktop's list (QTextCodec::availableCodecs(), each codec's name and aliases, sorted as the desktop sorts it,
 *  byte by byte), the names of Qt's Chinese codecs, Latin-1, Latin-9 and UTF-8. */
export const OVERTURE_CHARSETS: readonly string[] = [
  'GB18030', 'GBK', 'CP936', 'MS936', 'windows-936', 'GB2312', 'Big5', 'Big5-ETen', 'CP950', 'Big5-HKSCS',
  'ISO-8859-15', 'latin9', 'ISO-8859-1', 'latin1', 'CP819', 'IBM819', 'iso-ir-100', 'csISOLatin1', 'UTF-8',
].sort();

const STORE = 'leve.prefs.import';

/** The settings as kept, or the defaults (also when the browser keeps nothing for this site). */
export function loadImportPrefs(): ImportPrefs {
  try {
    const kept = JSON.parse(localStorage.getItem(STORE) ?? '{}') as Partial<ImportPrefs>;
    const prefs = { ...IMPORT_DEFAULTS, ...kept };
    // Only what each setting can be
    for (const key of Object.keys(IMPORT_DEFAULTS) as (keyof ImportPrefs)[]) {
      if (key !== 'style' && typeof prefs[key] !== typeof IMPORT_DEFAULTS[key]) (prefs as Record<string, unknown>)[key] = IMPORT_DEFAULTS[key];
    }
    if (!OVERTURE_CHARSETS.includes(prefs.overtureCharset)) prefs.overtureCharset = IMPORT_DEFAULTS.overtureCharset;
    if (prefs.style && (typeof prefs.style.name !== 'string' || typeof prefs.style.text !== 'string')) prefs.style = null;
    return prefs;
  } catch {
    return { ...IMPORT_DEFAULTS };
  }
}

/** Keeps the settings; false when the browser would not keep them (no room, or storage turned off). */
export function saveImportPrefs(prefs: ImportPrefs): boolean {
  try {
    localStorage.setItem(STORE, JSON.stringify(prefs));
    return true;
  } catch {
    return false;
  }
}

/** What the engine is given before an import: every setting, by the desktop's key. */
export function importOptions(prefs = loadImportPrefs()): ImportOptions {
  const on = (value: boolean) => (value ? '1' : '0');
  return {
    options: [
      ['import/musicXml/importLayout', on(prefs.musicXmlLayout)],
      ['import/musicXml/importBreaks', on(prefs.musicXmlBreaks)],
      ['import/compatibility/apply_edwin_for_xml', on(prefs.musicXmlDefaultFont)],
      ['import/musicXml/importInferTextType', on(prefs.musicXmlInferText)],
      ['io/midi/shortestNote', String(prefs.midiShortestNote)],
      ['io/midi/roundTempo', on(prefs.midiRoundTempo)],
      ['import/mei/importMeiLayout', on(prefs.meiLayout)],
      ['import/overture/charset', prefs.overtureCharset],
    ],
    style: prefs.style?.text,
  };
}
