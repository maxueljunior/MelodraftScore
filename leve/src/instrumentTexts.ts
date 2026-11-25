// The instruments' names in the app's language, for the engine (items L5l11 and L5l12): MuseScore's translation of
// instruments.xml and orders.xml (locales/instruments.<code>.data.ts, written by tools/leve/menus.mjs), which the
// desktop reads at start. The engine needs it for the Instruments dialog and for every import (a MIDI's instruments
// get the templates' names; a MusicXML's are matched by name with them; Guitar Pro writes "Music by %1" in it, item
// L5l14), not for a MuseScore file, which keeps the names it has (but one of MuseScore 1: the worker asks for them,
// item L5l14): so it is downloaded the first time one of those comes, only the app's language.
import type { EngineClient } from './engineClient';
import { lang } from './i18n';

const LOADERS: Record<typeof lang, () => Promise<{ default: string }>> = {
  en: () => import('./locales/instruments.en.data'),
  pt: () => import('./locales/instruments.pt.data'),
  es: () => import('./locales/instruments.es.data'),
  fr: () => import('./locales/instruments.fr.data'),
  de: () => import('./locales/instruments.de.data'),
  ja: () => import('./locales/instruments.ja.data'),
  zh: () => import('./locales/instruments.zh.data'),
};

/** MuseScore's own files: the names are in the file, and nothing is looked up by them (a file of MuseScore 1, whose
 *  instruments have no MusicXML id, is the exception: the worker answers the 'open' with needsNames, item L5l14). */
const MUSESCORE_SUFFIXES = ['mscz', 'mscx', 'mscs', 'mscz~'];

/** Whether opening a file with this suffix imports it. */
export const importsWithNames = (suffix: string): boolean => !MUSESCORE_SUFFIXES.includes(suffix);

let given: Promise<void> | null = null;

/** Gives the engine the names, once: the worker keeps them (also for an engine started again, item L4k), and the
 *  engine client gives them again to a new worker (item L4q). Resolves once the request is sent, so a request sent
 *  after it finds them; if the file did not come, the engine keeps the English names and the next call tries again. */
export function giveInstrumentTexts(engine: EngineClient): Promise<void> {
  given ??= LOADERS[lang]().then(
    ({ default: texts }) => void engine.request('instrumentTexts', { texts }).catch(() => {}),
    (error: unknown) => {
      given = null;
      throw error;
    },
  );
  return given;
}
