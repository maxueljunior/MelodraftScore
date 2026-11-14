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
    description: 'Was die Website von Notavia über Sie speichert: nichts, außer Sie akzeptieren die Cookies von Google Analytics. Wie Sie Ihre Wahl ändern.',
    heading: 'Datenschutz',
    lead: {
      analytics: 'Keine Analyse ohne Ihr Ja.',
      none: 'Keine Cookies, keine Analyse.',
    },
    facts: {
      cookies: 'Cookies',
      cookiesAnalytics: 'Nur mit Ja',
      cookiesNone: 'Keine',
      analytics: 'Analyse',
      analyticsValue: 'Opt-in',
      analyticsNone: 'Keine',
      signUp: 'Anmeldung',
      signUpValue: 'Keine',
      ads: 'Werbung',
      adsValue: 'Keine',
    },
    choice: {
      heading: 'Ihre Wahl',
      body: [
        'Bei Ihrem ersten Besuch fragt ein Hinweis, ob Google Analytics Cookies setzen darf. „Akzeptieren“ und „Ablehnen“ sind gleich groß, und vor Ihrer Antwort wird in keinem Land etwas von Google geladen.',
        'Ihre Antwort liegt im lokalen Speicher Ihres Browsers, nicht in einem Cookie, und wird nirgendwohin gesendet. Ändern Sie sie hier oder mit „Cookie-Einstellungen“ am Fuß jeder Seite. Wer nach dem Akzeptieren ablehnt, löscht damit die Cookies von Google Analytics auf dieser Website.',
      ],
      status: 'Ihre Wahl in diesem Browser:',
      granted: 'akzeptiert',
      denied: 'abgelehnt',
      none: 'noch nicht getroffen',
      change: 'Wahl ändern',
    },
    analytics: {
      heading: 'Wenn Sie akzeptieren',
      body: [
        'Diese Website lädt Google Analytics 4, einen Dienst von Google. Es erfasst, welche Seiten Sie hier wann öffnen, von welcher Website Sie kommen, Ihre Sprache, die Art von Gerät und Browser und einen ungefähren Standort (Land und Stadt), den Google aus Ihrer IP-Adresse ableitet. Google Analytics protokolliert und speichert keine IP-Adressen.',
        'Werbung ist ausgeschaltet: Google Signals und personalisierte Werbung sind deaktiviert, und es wird keine Einwilligung für Werbung erteilt. Die Zahlen zeigen nur, wie viele Menschen die Website besuchen und welche Seiten sie lesen.',
      ],
      cookies: 'Die Cookies, die es auf dieser Website setzt:',
      gaCookie: 'Unterscheidet Besuche aus demselben Browser. Läuft nach 2 Jahren ab.',
      sessionCookie: 'Speichert den Stand des Besuchs. Läuft nach 2 Jahren ab.',
      google: 'Wie Google Daten von Websites nutzt, die Google-Dienste verwenden',
    },
    declined: {
      heading: 'Wenn Sie ablehnen',
      body: [
        'Es wird nichts von Google geladen und kein Cookie gesetzt. Die Website funktioniert genauso.',
      ],
    },
    none: {
      heading: 'Keine Cookies',
      body: [
        'Diese Website setzt keine Cookies und lädt keine Analysewerkzeuge.',
      ],
    },
    rest: {
      heading: 'Sonst nichts',
      body: [
        'Auf dieser Website gibt es keine Anmeldung, kein Formular und keine Werbung. Schriften und Bilder kommen von dieser Website selbst, nicht von einem anderen Unternehmen.',
        'Diese Seite betrifft diese Website. Die App, die sie öffnet, arbeitet mit Ihren Partituren auf Ihrem eigenen Computer: Sie werden von dort geöffnet und dort wieder gespeichert.',
      ],
    },
  },
  consent: {
    label: 'Cookies',
    heading: 'Diesen Besuch zählen?',
    body: 'Wenn Sie akzeptieren, setzt Google Analytics Cookies, um Besuche und gelesene Seiten zu zählen. Wenn Sie ablehnen, wird nichts von Google geladen.',
    accept: 'Akzeptieren',
    decline: 'Ablehnen',
    more: 'Datenschutz',
    settings: 'Cookie-Einstellungen',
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
