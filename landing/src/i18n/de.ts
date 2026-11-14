import en, { type Dict } from './en';

// Provisional copy (task L3). Translation reviewed in L8.
export default {
  langName: 'Deutsch',
  // Keys added in L5 fall back to English until L8 translates them.
  nav: {
    ...en.nav,
    label: 'Hauptmenü',
    home: 'Startseite',
    openSource: 'Open Source',
    privacy: 'Datenschutz',
    languages: 'Sprache',
  },
  cta: {
    ...en.cta,
    open: 'Notavia öffnen',
    note: 'Kostenlos · ohne Anmeldung',
  },
  home: {
    ...en.home,
    title: 'Notavia: das Notensatzprogramm im Browser, kostenlos',
    description:
      'Noten schreiben und bearbeiten im Browser, mit dem Notensatzprogramm für den Desktop. Kostenlos und quelloffen, ohne Anmeldung und ohne Installation.',
    heading: 'Das Notensatzprogramm für den Desktop, in Ihrem Browser.',
    lead: 'Kostenlos, ohne Anmeldung, ohne Installation.',
  },
  openSource: {
    title: 'Open Source und Lizenz | Notavia',
    description:
      'Notavia ist kostenlos und quelloffen unter der GPL-3.0, gebaut aus dem Quellcode von MuseScore Studio 4.7.6. Wo es den vollständigen Quellcode gibt.',
    heading: 'Open Source und Lizenz',
    body: [
      'Notavia ist kostenlos und quelloffen. Es gibt keine Anmeldung und kein Bezahlangebot.',
      'Der vollständige Quellcode (der Code, der Patch, die Qt-Quellen und THIRD-PARTY-NOTICES.txt) steht auf der Quellcode-Seite der App.',
    ],
  },
  privacy: {
    title: 'Datenschutz | Notavia',
    description: 'Wie die Website von Notavia mit Ihrer Privatsphäre umgeht.',
    heading: 'Datenschutz',
    body: ['Diese Website setzt keine Cookies und lädt keine Analysewerkzeuge.'],
  },
  footer: {
    origin:
      'Notavia ist aus dem Quellcode von MuseScore Studio 4.7.6 gebaut, der unter der GPL-3.0 lizenziert ist. Auch Notavia steht unter der GPL-3.0.',
    affiliation: 'Notavia ist ein unabhängiges Projekt. Es ist weder mit Muse Group verbunden noch von Muse Group unterstützt.',
    source: 'Vollständiger Quellcode',
    license: 'GNU General Public License v3.0 (auf Englisch)',
  },
} satisfies Dict;
