// Melodraft's own version, the one place it is written (item L46 of docs/LEVE-REGISTRO.md): the app's bar, its popup and its
// page of what is new read it, and so does this site. A new thing raises the middle number, a small fix the last one, and each
// number has its texts in leve/src/news/news.ts (tests/unit/leveNews.test.ts fails without them). It is not the version of
// MuseScore Studio the app is made from, nor the one written in the files it saves: that one is 4.7.6
// (MUSESCORE_VERSION, leve/src/engineVersion.ts) and never follows this. No import here: plain Node reads it too.
export const MELODRAFT_VERSION = '4.10.1';

/** The catalogue number on the app's bar and on the site. */
export const CATALOG_NUMBER = `MLD ${MELODRAFT_VERSION}`;
