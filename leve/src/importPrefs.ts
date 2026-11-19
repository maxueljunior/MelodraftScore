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
}

/** The desktop app's defaults (musicxmlconfiguration.cpp, midiconfiguration.cpp, meiconfiguration.cpp,
 *  notationconfiguration.cpp). */
export const IMPORT_DEFAULTS: Readonly<ImportPrefs> = {
  style: null,
  musicXmlLayout: true,
  musicXmlBreaks: true,
  musicXmlDefaultFont: false,
  musicXmlInferText: false,
  midiShortestNote: 480 / 4,
  midiRoundTempo: true,
  meiLayout: true,
};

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
    ],
    style: prefs.style?.text,
  };
}
