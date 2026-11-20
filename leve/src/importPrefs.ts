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
  /** MNX's "Require exact schema validation" (item L4c). */
  mnxExactValidation: boolean;
}

/** The desktop app's defaults (musicxmlconfiguration.cpp, midiconfiguration.cpp, meiconfiguration.cpp,
 *  oveconfiguration.cpp, mnxconfiguration.cpp, notationconfiguration.cpp). */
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
  mnxExactValidation: true,
};

/** The list of "Overture import character set", as the desktop app has it (items L4b4 and L4m): every name and alias
 *  of Qt's codecs (QTextCodec::availableCodecs(); the engine has them all, tools/leve/engine/levetextcodec.cpp, in the
 *  order Qt registers them, as here), sorted as the desktop sorts it, byte by byte. */
export const OVERTURE_CHARSETS: readonly string[] = [
  'TSCII',
  'iscii-dev', 'iscii-bng', 'iscii-pnj', 'iscii-gjr', 'iscii-ori', 'iscii-tml', 'iscii-tlg', 'iscii-knd', 'iscii-mlm',
  'KOI8-R', 'csKOI8R', 'KOI8-U', 'KOI8-RU',
  'ISO-8859-2', 'latin2', 'iso-ir-101', 'csISOLatin2', 'ISO-8859-3', 'latin3', 'iso-ir-109', 'csISOLatin3',
  'ISO-8859-4', 'latin4', 'iso-ir-110', 'csISOLatin4', 'ISO-8859-5', 'cyrillic', 'iso-ir-144', 'csISOLatinCyrillic',
  'ISO-8859-6', 'ISO-8859-6-I', 'ECMA-114', 'ASMO-708', 'arabic', 'iso-ir-127', 'csISOLatinArabic',
  'ISO-8859-7', 'ECMA-118', 'greek', 'iso-ir-126', 'csISOLatinGreek',
  'ISO-8859-8', 'ISO 8859-8-I', 'iso-ir-138', 'hebrew', 'csISOLatinHebrew', 'ISO-8859-9', 'iso-ir-148', 'latin5', 'csISOLatin5',
  'ISO-8859-10', 'iso-ir-157', 'latin6', 'ISO-8859-10:1992', 'csISOLatin6', 'ISO-8859-13',
  'ISO-8859-14', 'iso-ir-199', 'latin8', 'iso-celtic', 'ISO-8859-16', 'iso-ir-226', 'latin10',
  'IBM850', 'CP850', 'csPC850Multilingual', 'IBM874', 'CP874', 'IBM866', 'CP866', 'csIBM866',
  'windows-1250', 'CP1250', 'windows-1251', 'CP1251', 'windows-1252', 'CP1252', 'windows-1253', 'CP1253',
  'windows-1254', 'CP1254', 'windows-1255', 'CP1255', 'windows-1256', 'CP1256', 'windows-1257', 'CP1257',
  'windows-1258', 'CP1258', 'macintosh', 'Apple Roman', 'MacRoman', 'WINSAMI2', 'WS2', 'TIS-620', 'ISO 8859-11',
  'hp-roman8', 'roman8', 'csHPRoman8',
  'GB18030', 'GBK', 'CP936', 'MS936', 'windows-936', 'GB2312', 'EUC-JP', 'ISO-2022-JP', 'JIS7', 'Shift_JIS', 'SJIS', 'MS_Kanji',
  'EUC-KR', 'windows-949', 'CP949', 'Big5', 'Big5-ETen', 'CP950', 'Big5-HKSCS', 'System',
  'UTF-16', 'UTF-16BE', 'UTF-16LE', 'UTF-32', 'UTF-32BE', 'UTF-32LE',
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
      ['import/mnx/requireExactSchemaValidation', on(prefs.mnxExactValidation)],
    ],
    style: prefs.style?.text,
  };
}
