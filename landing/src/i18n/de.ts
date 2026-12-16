import type { Dict } from './en';

// Every key translated (task L8): no fallback to English, so `astro check` fails if one is missing.
export default {
  langName: 'Deutsch',
  langShort: 'Deutsch',
  nav: {
    label: 'Hauptmenü',
    home: 'Startseite',
    whatItDoes: 'Was es kann',
    openSource: 'Open Source',
    privacy: 'Datenschutz',
    languages: 'Sprache',
    skip: 'Zu „Was es kann“ springen',
    menu: 'Menü',
  },
  cta: {
    open: 'Notavia öffnen',
    note: 'Kostenlos · ohne Anmeldung',
    stickerVerb: 'Öffnen',
    stickerName: 'Notavia',
    stickerNote: 'kostenlos · ohne Anmeldung',
  },
  home: {
    title: 'Notavia: das Notensatzprogramm im Browser, kostenlos',
    description:
      'Noten schreiben und bearbeiten im Browser, auf Computer, Tablet oder Handy. Kostenlos und quelloffen, ohne Anmeldung und ohne Installation.',
    heading: 'Ein vollwertiges Notensatzprogramm, in einem Browser-Tab.',
    lead: 'Kostenlos, ohne Anmeldung, ohne Installation.',
    edition: 'Kostenlose Ausgabe',
    origin:
      'Gebaut aus dem Quellcode von MuseScore Studio 4.7.6, unter der GPL-3.0. Unabhängig: weder mit Muse Group verbunden noch von ihr unterstützt.',
    compat: {
      yes: 'Für Desktop, Tablet und Handy.',
      phone: 'Handy: auf dem iPhone getestet.',
      note: 'Nichts zu installieren. Der erste Besuch lädt etwa 5 MB, die Klänge beim ersten Abspielen etwa 11 MB mehr. Danach öffnet es sich aus dem Browser-Cache.',
    },
    pull: 'Die App aus der Hülle ziehen',
    catalog: {
      number: 'Katalog-Nr.',
      edition: 'Ausgabe',
      editionValue: 'Kostenlos',
      signUp: 'Anmeldung',
      signUpValue: 'Keine',
      license: 'Lizenz',
    },
    recordAlt:
      'Notavia mit geöffneter „Ode an die Freude“ in drei Fenstern, so groß wie ein Computer, ein Tablet und ein Handy: in allen dieselben gestochenen Noten, im Computerfenster umgeben von Menüs, Notenleiste und Paletten.',
    videoLabel:
      'Notavia spielt die „Ode an die Freude“ in Fenstern, so groß wie ein Computer, ein Tablet und ein Handy: In allen dreien läuft der Wiedergabe-Cursor gleichzeitig über die ersten vier Takte.',
    ogImageAlt:
      'Das Notavia-Cover: eine kobaltblaue Plattenhülle mit dem Namen und einer Partitur, die echte App gleitet heraus, dazu ein orangefarbener Aufkleber Notavia öffnen.',
    play: 'Clip abspielen',
    pause: 'Clip anhalten',
    soundOn: 'Ton einschalten',
    soundOff: 'Ton ausschalten',
    sides: {
      heading: 'Was es kann',
      intro: 'Notenstich, Menüs und Tastenkürzel des Desktop-Programms, in einer Oberfläche für Computer, Tablet und Handy.',
      a: {
        side: 'Seite A',
        title: 'Schreiben',
        tracks: [
          {
            title: 'Die ganze Noteneingabe',
            detail: 'Noten, N-tolen, Dynamik und Artikulationen, über die Tastatur, die Paletten oder das Eigenschaften-Panel.',
          },
          {
            title: 'Worte zur Musik',
            detail: 'Liedtext, Akkordsymbole und Text, dazu Tonart-, Taktart- und Tempowechsel mitten in der Partitur.',
          },
          {
            title: 'Neue Partitur, leer oder aus einer Vorlage',
            detail: 'Der Assistent für neue Partituren, mit den 41 Vorlagen der Desktop-App in denselben acht Kategorien.',
          },
          {
            title: 'Stimmen',
            detail: 'Die Stimmen erzeugen, jede einzeln bearbeiten und alle in derselben Datei behalten.',
          },
          {
            title: 'Jedes Panel',
            detail: 'Paletten, Eigenschaften, Zeitleiste, Klaviatur, Navigator, Verlauf, Auswahlfilter, Hauptpalette und Arbeitsbereiche.',
          },
          {
            title: 'Ein MIDI-Keyboard',
            detail: 'Spielen Sie die Noten über ein Keyboard am Computer ein. Nicht in Safari, das Webseiten kein MIDI gibt.',
          },
          {
            title: 'Ein Finger oder ein Stift',
            detail: 'Auf Tablet und Handy: größere Schaltflächen, Touch-Tasten zum Schreiben der Noten, langes Drücken für das Rechtsklick-Menü und ein Stift, der wie die Maus funktioniert.',
          },
          {
            title: 'Plugins',
            detail: 'Die sieben, die mit der Desktop-App kommen, und weitere, die Sie selbst installieren.',
          },
        ],
      },
      b: {
        side: 'Seite B',
        title: 'Hören und teilen',
        tracks: [
          {
            title: 'Wiedergabe',
            detail: 'Vom Anfang, ab einer Note oder einer Auswahl, mit Schleife, Metronom, Einzähler und Wiedergabetempo.',
          },
          {
            title: 'Das Mischpult',
            detail: 'Lautstärke, Panorama, Stumm und Solo für jedes Instrument, sein Klang, der Hall und die Pegelanzeigen.',
          },
          {
            title: 'Ihre Dateien, auf Ihrem Gerät',
            detail: 'Öffnet, was die Desktop-App öffnet, von .mscz und MusicXML an, und speichert zurück auf Ihr Gerät. Nichts wird hochgeladen.',
          },
          {
            title: 'Export',
            detail: 'PDF, PNG, SVG, MIDI, MusicXML, MEI, MNX, Braille und LRC.',
          },
          {
            title: 'Audio und Video',
            detail: 'MP3, WAV, OGG, FLAC und AAC, dazu ein MP4-Video der Partitur, während sie spielt.',
          },
          {
            title: 'Drucken',
            detail: 'Über den Druckdialog des Browsers, mit denselben Seiten wie in der Desktop-App.',
          },
          {
            title: 'Automatisches Speichern',
            detail: 'Alle fünf Minuten bleibt eine Kopie in Ihrem Browser. Schließt sich der Tab, bevor Sie speichern, bietet der nächste Besuch sie wieder an.',
          },
          {
            title: 'Sieben Sprachen',
            detail: 'Die Oberfläche gibt es auf Englisch, Portugiesisch, Spanisch, Französisch, Deutsch, Japanisch und Chinesisch.',
          },
        ],
      },
    },
    obi: ['NTV 4.7.6', 'Kostenlos', 'Ohne Anmeldung', 'Nichts zu installieren', 'Desktop, Tablet und Handy', 'GPL-3.0'],
    faq: {
      side: 'Seite C',
      title: 'Fragen',
      items: [
        {
          q: 'Was ist Notavia?',
          a: 'Notavia ist ein kostenloses Notensatzprogramm, das in einem Browser-Tab läuft, auf Computer, Tablet oder Handy. Es ist aus dem Quellcode von MuseScore Studio 4.7.6 gebaut: derselbe Notenstich, dieselben Dateien, dieselben Menüs und Tastenkürzel, in einer eigenen Oberfläche.',
        },
        {
          q: 'Ist Notavia kostenlos?',
          a: 'Ja. Notavia ist kostenlos und Open Source, unter der GPL-3.0. Es gibt keine Anmeldung, kein Konto und kein Bezahlangebot.',
        },
        {
          q: 'Muss ich etwas installieren?',
          a: 'Nein. Notavia öffnet sich im Browser. Der erste Besuch lädt etwa 5 MB, die Klänge beim ersten Abspielen etwa 11 MB mehr. Danach öffnet es sich aus dem Browser-Cache.',
        },
        {
          q: 'Läuft es auf Chromebook, Tablet oder Handy?',
          a: 'Ja. Es läuft auf Computern, Chromebooks eingeschlossen, auf Tablets und auf Handys, mit größeren Schaltflächen, Touch-Tasten zum Schreiben der Noten und einem Stift, der wie die Maus funktioniert. Das Handy, auf dem es getestet wurde, ist ein iPhone.',
        },
        {
          q: 'Öffnet es MuseScore-Dateien?',
          a: 'Ja. Notavia öffnet, was das Desktop-Programm öffnet, von .mscz und MusicXML an, und speichert zurück auf Ihr Gerät.',
        },
        {
          q: 'Wohin kann ich exportieren?',
          a: 'PDF, PNG, SVG, MIDI, MusicXML, MEI, MNX, Braille und LRC; Audio als MP3, WAV, OGG, FLAC und AAC; und ein MP4-Video der Partitur beim Abspielen.',
        },
        {
          q: 'Wo werden meine Partituren gespeichert?',
          a: 'Auf Ihrem eigenen Gerät: Partituren öffnen sich von dort und werden dort wieder gespeichert, nichts wird hochgeladen. Schließt sich der Tab vor dem Speichern, bietet der nächste Besuch die letzte Kopie an, die der Browser alle fünf Minuten ablegt.',
        },
        {
          q: 'Was fehlt in der Browser-Version?',
          a: 'Muse Sounds und Muse Sampler, VST-Plugins, Muse Hub, eigene SoundFonts und die Konten bei MuseScore.com und Audio.com, samt Speichern und Veröffentlichen in der Cloud.',
        },
        {
          q: 'Ist Notavia MuseScore?',
          a: 'Nein. Notavia ist ein unabhängiges Projekt, gebaut aus dem Quellcode von MuseScore Studio 4.7.6, der unter der GPL-3.0 steht. Es ist weder mit Muse Group verbunden noch von ihr unterstützt.',
        },
      ],
    },
    notes: {
      // A soft hyphen: where the heading may break when its column is narrow.
      heading: 'Platten­text',
      body: [
        'Manche Computer lassen keine Installation zu: der in der Schule, der im Büro, ein Chromebook, ein Tablet. Für sie ist Notavia gemacht. Es ist ein vollwertiges Notensatzprogramm, das in einem Browser-Tab läuft und auch auf dem Handy dabei ist.',
        'Es ist kein Nachbau. Notavia ist aus dem Quellcode von MuseScore Studio 4.7.6 gebaut, der unter der GPL-3.0 lizenziert ist, und auch Notavia steht unter der GPL-3.0. Notenbild und Klang kommen aus den Engines dieses Programms; die Oberfläche darum herum ist die von Notavia. Der vollständige Quellcode liegt im Repository des Projekts auf GitHub.',
        'Es ist kostenlos und quelloffen. Es gibt keine Anmeldung und kein Bezahlangebot. Ihre Partituren öffnen sich von Ihrem Gerät und werden dort wieder gespeichert.',
        'Notavia ist ein unabhängiges Projekt. Es ist weder mit Muse Group verbunden noch von Muse Group unterstützt.',
      ],
      absent: 'Was es im Browser nicht gibt: Muse Sounds und Muse Sampler, VST-Plugins, Muse Hub, eigene SoundFonts und die Konten bei MuseScore.com und Audio.com, samt Speichern und Veröffentlichen in der Cloud.',
      source: 'Den vollständigen Quellcode holen',
      more: 'Open Source und Lizenz',
      trademark: 'MuseScore ist eine Marke von MuseScore Limited. Der Name steht hier nur, um zu sagen, woher Notavia kommt.',
    },
    close: {
      heading: 'Nichts zu installieren. Nichts zu bezahlen.',
    },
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
        'Notavia ist aus dem Quellcode von MuseScore Studio 4.7.6 gebaut, einer freien, quelloffenen Notensatzsoftware, die unter der GPL-3.0 lizenziert ist. Die Notensatz- und die Klang-Engine dieses Programms laufen mit WebAssembly in einem Browser-Tab, in einer Oberfläche, die dieses Projekt gemacht hat.',
        'Auch Notavia steht unter der GPL-3.0. Sie dürfen es unter dieser Lizenz nutzen, untersuchen, weitergeben und verändern. Es wird ohne Gewährleistung bereitgestellt.',
      ],
      absent: 'Was es im Browser nicht gibt: Muse Sounds und Muse Sampler, VST-Plugins, Muse Hub, eigene SoundFonts und die Konten bei MuseScore.com und Audio.com, samt Speichern und Veröffentlichen in der Cloud.',
    },
    source: {
      heading: 'Der vollständige Quellcode',
      body: 'Der vollständige Quellcode von Notavia liegt unter der GPL-3.0 im Repository des Projekts auf GitHub.',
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
    descriptionNone: 'Die Website von Notavia setzt keine Cookies und lädt keine Analysewerkzeuge. Keine Anmeldung, kein Formular, keine Werbung.',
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
        'Diese Seite betrifft diese Website. Die App, die sie öffnet, arbeitet mit Ihren Partituren auf Ihrem eigenen Gerät: Sie werden von dort geöffnet und dort wieder gespeichert, nichts wird hochgeladen.',
      ],
    },
    contact: {
      heading: 'Kontakt',
      body: 'Wer für diese Website verantwortlich ist und wohin Sie mit Fragen zum Datenschutz hier schreiben können:',
    },
  },
  notFound: {
    title: 'Seite nicht gefunden | Notavia',
    description: 'Unter dieser Adresse gibt es auf der Notavia-Website keine Seite. Zurück zur Startseite, oder die App öffnen.',
    heading: 'Nicht auf dieser Platte',
    lead: 'Unter dieser Adresse gibt es keine Seite. Vielleicht ist sie umgezogen, oder ein Buchstabe stimmt nicht.',
    facts: {
      track: 'Titel',
      onRecord: 'Auf dieser Platte',
      onRecordValue: 'Nein',
    },
    ways: {
      heading: 'Wohin jetzt',
      home: 'Zurück zur Startseite',
      homeDetail: 'Was Notavia ist und was es kann.',
      appDetail: 'Das Notensatzprogramm selbst, kostenlos und ohne Anmeldung.',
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
