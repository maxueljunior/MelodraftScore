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
    lead: 'Notavia ist kostenlos und quelloffen. Es gibt keine Anmeldung und kein Bezahlangebot.',
    facts: {
      price: 'Preis',
      priceValue: 'Kostenlos',
      signUp: 'Anmeldung',
      signUpValue: 'Keine',
      license: 'Lizenz',
      builtFrom: 'Gebaut aus',
    },
    free: {
      heading: 'Kostenlos',
      body: ['Notavia kostet nichts. Es gibt keine Anmeldung, kein Konto und kein Bezahlangebot: Sie öffnen die App und fangen an zu schreiben.'],
    },
    origin: {
      heading: 'Woher es kommt',
      body: [
        'Notavia ist aus dem Quellcode von MuseScore Studio 4.7.6 gebaut, einer freien, quelloffenen Notensatzsoftware, die unter der GPL-3.0 lizenziert ist. Die Änderungen dieses Projekts lassen dieses Programm in einem Browser-Tab laufen, mit WebAssembly.',
        'Auch Notavia steht unter der GPL-3.0. Sie dürfen es unter dieser Lizenz nutzen, untersuchen, weitergeben und verändern. Es wird ohne Gewährleistung bereitgestellt.',
      ],
    },
    source: {
      heading: 'Der vollständige Quellcode',
      intro: 'Alles, was man braucht, um das Programm zu bauen, das die App ausführt, steht auf der Quellcode-Seite der App selbst, ausgeliefert vom selben Server:',
      items: [
        'der Code von MuseScore Studio 4.7.6 mit den Änderungen dieses Projekts, bereits angewendet, und die Build-Skripte;',
        'der Patch, nur mit den Änderungen dieses Projekts;',
        'die Quellen von Qt, dem Framework, mit dem das Programm gebaut ist;',
        'THIRD-PARTY-NOTICES.txt: jede Bibliothek, jede Schrift und jeder Klang im Programm, mit ihrer Lizenz.',
      ],
      link: 'Den vollständigen Quellcode holen',
    },
    independent: {
      heading: 'Unabhängig',
      body: ['Notavia ist ein unabhängiges Projekt. Es ist weder mit Muse Group verbunden noch von Muse Group unterstützt.'],
    },
    names: {
      heading: 'Namen',
      body: [
        'Notavia ist der Name dieses Projekts. MuseScore ist eine Marke von MuseScore Limited. Der Name steht hier nur im Text, um zu sagen, woher Notavia kommt; ein Logo von MuseScore wird nicht verwendet.',
      ],
    },
    license: 'Die GNU General Public License v3.0 lesen (auf Englisch)',
  },
  privacy: {
    title: 'Datenschutz | Notavia',
    description: 'Wie die Website von Notavia mit Ihrer Privatsphäre umgeht.',
    heading: 'Datenschutz',
    body: ['Diese Website setzt keine Cookies und lädt keine Analysewerkzeuge.'],
  },
  footer: {
    free: 'Notavia ist kostenlos und quelloffen. Es gibt keine Anmeldung und kein Bezahlangebot.',
    origin:
      'Notavia ist aus dem Quellcode von MuseScore Studio 4.7.6 gebaut, der unter der GPL-3.0 lizenziert ist. Auch Notavia steht unter der GPL-3.0.',
    affiliation: 'Notavia ist ein unabhängiges Projekt. Es ist weder mit Muse Group verbunden noch von Muse Group unterstützt.',
    trademark: 'MuseScore ist eine Marke von MuseScore Limited und wird hier nur genannt, um zu sagen, woher Notavia kommt.',
    source: 'Vollständiger Quellcode',
    license: 'GNU General Public License v3.0 (auf Englisch)',
  },
} satisfies Dict;
