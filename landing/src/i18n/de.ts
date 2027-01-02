import type { Dict } from './en';
import { CATALOG_NUMBER } from '../version.ts';

// Every key translated (task L8): no fallback to English, so `astro check` fails if one is missing.
export default {
  langName: 'Deutsch',
  langShort: 'Deutsch',
  nav: {
    label: 'Hauptmenü',
    home: 'Startseite',
    whatItDoes: 'Was es kann',
    supporters: 'Wer es nutzt',
    openSource: 'Open Source',
    privacy: 'Datenschutz',
    cookies: 'Cookie-Richtlinie',
    languages: 'Sprache',
    skip: 'Zu „Was es kann“ springen',
    menu: 'Menü',
  },
  cta: {
    open: 'Melodraft öffnen',
    note: 'Kostenlos · ohne Anmeldung',
    stickerVerb: 'Öffnen',
    stickerName: 'Melodraft',
    stickerNote: 'kostenlos · ohne Anmeldung',
  },
  home: {
    title: 'Melodraft: kostenloses Notensatzprogramm mit KI-Konverter',
    description:
      'Noten schreiben und bearbeiten im Browser, und aus Foto, PDF oder Audio mit KI eine Partitur machen. Auf Computer, Tablet oder Handy. Kostenlos, ohne Anmeldung.',
    heading: 'Ein vollwertiges Notensatzprogramm, in einem Browser-Tab.',
    lead: 'Kostenlos, ohne Anmeldung, ohne Installation.',
    edition: 'Kostenlose Ausgabe',
    origin:
      'Gebaut aus dem Quellcode von MuseScore Studio 4.7.6, unter der GPL-3.0. Unabhängig: weder mit Muse Group verbunden noch von ihr unterstützt.',
    compat: {
      yes: 'Für Desktop, Tablet und Handy.',
      phone: 'Handy: auf dem iPhone getestet.',
      note: 'Nichts zu installieren. Der erste Besuch lädt etwa 5 MB, das erste Abspielen etwa 11 MB Klänge. Danach öffnet es sich aus dem Browser-Cache.',
      /** On the first screen, under the notice: a link to the Convert file insert (task L65). */
      convert: 'Foto, PDF oder Audio wird mit KI zur Partitur',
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
      'Melodraft mit geöffneter „Ode an die Freude“ in drei Fenstern, so groß wie ein Computer, ein Tablet und ein Handy: in allen dieselben gestochenen Noten, im Computerfenster umgeben von Menüs, Notenleiste und Paletten.',
    videoLabel:
      'Melodraft spielt die „Ode an die Freude“ in Fenstern, so groß wie ein Computer, ein Tablet und ein Handy: In allen dreien läuft der Wiedergabe-Cursor gleichzeitig über die ersten vier Takte.',
    ogImageAlt:
      'Das Melodraft-Cover: eine kobaltblaue Plattenhülle mit dem Namen und einer Partitur, die echte App gleitet heraus, dazu ein orangefarbener Aufkleber Melodraft öffnen. Foto, PDF oder Audio wird mit KI zur Partitur.',
    play: 'Clip abspielen',
    pause: 'Clip anhalten',
    soundOn: 'Ton einschalten',
    soundOff: 'Ton ausschalten',
    // Who uses Melodraft and approves of it (src/supporters.ts has the names and the links): that, and only what each one
    // says of themselves.
    supporters: {
      heading: 'Genutzt und empfohlen von',
      website: 'Website',
      people: {
        alvaro: {
          role: 'Geiger und Violinlehrer.',
          approves: 'Er nutzt und empfiehlt Melodraft.',
          body: [
            'Álvaro hat einen Abschluss in Musik und eine Spezialisierung in Hochschullehre. Er ist Mitglied der Orquestra Joseense und einer der Gründer des Centro Musical Ysaÿe®.',
            'Als Leiter des Projekts La Folia arbeitet er in der musikalischen Bildung, mit Online-Unterricht, Lehrmaterial und digitalen Werkzeugen zum Lernen von Musik. Seine Arbeit hat in den sozialen Netzwerken mehr als 90.000 Follower.',
          ],
          logoAlt: 'Das Logo von La Folia: ein verzierter goldener Buchstabe L mit Notizbuch und Feder, auf Schwarz in einem goldenen Ring.',
        },
      },
    },
    // The way to the Vitrine (docs/VITRINE.md): the wall where one sees oneself, after "Used and approved by", and the
    // invitation at the end of the guides. The button and the kinds of people are the Vitrine's own words (vitrine/src/i18n).
    vitrine: {
      heading: 'Zeigen Sie sich in der Vitrine',
      lead: 'Eine eigene Seite mit Foto, Kontakten und dem, was Sie spielen. So finden Sie Schüler und Bands.',
      label: 'So sieht es aus: Namen eingeben',
      name: 'Ihr Name',
      placeholder: 'Ihr Name oder der Ihrer Band',
      kind: 'Was Sie sind',
      small: 'Kostenlos. Nur wer veröffentlicht, legt ein Konto an: der Editor braucht weiterhin keines.',
      teach: {
        heading: 'Geben Sie Unterricht?',
        lead: 'Werden Sie gefunden, wenn jemand Unterricht in Ihrer Stadt oder online sucht. Kostenlos, in der Vitrine von Melodraft.',
      },
    },
    // Convert file (task L63): the insert between “Used and approved by” and the obi. Only what the app does today,
    // checked against leve/src/convertTexts.ts and the band on the app’s Home (leve/src/i18n.ts, cvb…); the small print
    // agrees with privacy.convert. The picture is a drawing made from the app’s own engraving, and says so.
    convert: {
      spine: 'Datei umwandeln',
      formats: 'Foto · PDF · Audio',
      heading: 'Foto, PDF oder Audio wird mit KI zur Partitur.',
      /** The words of the heading printed in cobalt, as they stand in it. */
      ai: 'mit KI',
      lead: 'Die KI liest die Seite oder hört die Aufnahme, schreibt die Noten und öffnet die Partitur, bereit zum Bearbeiten, Abspielen und Exportieren. Einige Noten trifft sie falsch: Sehen Sie die Partitur durch.',
      sourcesLabel: 'Was hineingeht',
      beta: 'Beta',
      // D1 to D5, in this order: a photo, a PDF, a piano recording, another instrument or a voice, a tab's sound.
      sources: [
        {
          title: 'Ein Foto gedruckter Noten',
          detail: 'Mit dem Handy aufgenommen: ein Bild der Seite.',
          tag: 'Foto',
          caption: 'Links eine gedruckte Seite, wie ein Handyfoto sie zeigt; rechts dieselben Takte als Partitur in Melodraft.',
        },
        {
          title: 'Ein PDF',
          detail: 'Heruntergeladen oder gescannt.',
          tag: 'PDF',
          caption: 'Links die Seite eines gescannten PDFs; rechts dieselben Takte als Partitur in Melodraft.',
        },
        {
          title: 'Eine Klavieraufnahme',
          detail: 'Am genauesten: Es entstehen Klaviernoten.',
          tag: 'Klavier',
          caption: 'Links der Klang eines Klaviers; rechts Klaviernoten, wie Melodraft sie schreibt.',
        },
        {
          title: 'Ein anderes Instrument oder Gesang',
          detail: 'Ein Notensystem für jedes Instrument, das es hört: ein guter Entwurf zum Durchsehen.',
          tag: 'Audio',
          caption: 'Links der Klang einer Geige; rechts ein Notensystem, wie Melodraft eines für jedes Instrument schreibt.',
        },
        {
          title: 'Der Ton eines anderen Tabs',
          detail: 'Nehmen Sie auf, was in einem Tab spielt: nur in Chrome und Edge auf einem Computer.',
          tag: 'Tab',
          caption: 'Links der Ton eines Tabs, der gerade spielt; rechts die Partitur, wie Melodraft sie schreibt.',
        },
      ],
      captionLead: 'Ziehen Sie die Linie.',
      drawing: 'Eine Zeichnung, gemacht aus dem Notensatz der App selbst.',
      drag: 'Ziehen',
      slider: 'Die Linie zwischen dem, was hineingeht, und der Partitur',
      value: '{in} {a}\u00a0%, Partitur {b}\u00a0%',
      score: 'Partitur',
      youtube: {
        heading: 'Aus einem YouTube-Video? Einen Link zum Einfügen gibt es nicht.',
        steps: ['Wählen Sie eine Audio- oder Videodatei, die Sie schon haben.', 'Oder nehmen Sie den Ton des Video-Tabs auf, in Chrome oder Edge auf einem Computer.'],
      },
      fine: 'Foto, PDF und Audio gehen an den Konvertierungsdienst von Melodraft und trainieren keine KI. Sie werden nach der Konvertierung gelöscht, es sei denn, Sie senden uns eine Datei, um bei der Verbesserung zu helfen. In Chrome und Edge auf einem Computer kann ein Foto oder ein PDF stattdessen im Browser konvertiert werden.',
      privacy: 'Was gesendet wird, und wie lange es bleibt',
      // The stamp's three lines: it opens the app's Home, where the Convert file band is (DESIGN.md, the One Sticker Rule).
      stamp: { verb: 'Umwandeln', name: 'eine Datei', note: 'kostenlos · ohne Konto' },
    },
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
            title: 'Ihre Dateien bleiben Ihre',
            detail: 'Öffnet, was die Desktop-App öffnet, von .mscz und MusicXML an, und speichert zurück auf Ihr Gerät oder, wenn Sie möchten, in Ihr eigenes Google Drive oder OneDrive. Beim Öffnen und Speichern wird nichts an uns gesendet.',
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
    obi: [CATALOG_NUMBER, 'Kostenlos', 'Ohne Anmeldung', 'Nichts zu installieren', 'Desktop, Tablet und Handy', 'GPL-3.0'],
    faq: {
      side: 'Seite C',
      title: 'Fragen',
      items: [
        {
          q: 'Was ist Melodraft?',
          a: 'Melodraft ist ein kostenloses Notensatzprogramm, das in einem Browser-Tab läuft, auf Computer, Tablet oder Handy. Es ist aus dem Quellcode von MuseScore Studio 4.7.6 gebaut: derselbe Notenstich, dieselben Dateien, dieselben Menüs und Tastenkürzel, in einer eigenen Oberfläche.',
        },
        {
          q: 'Ist Melodraft kostenlos?',
          a: 'Ja. Melodraft ist kostenlos und Open Source, unter der GPL-3.0. Es gibt keine Anmeldung, kein Konto und kein Bezahlangebot. Nur wer in der Vitrine, der Seite für Musikerinnen und Musiker, ein Profil veröffentlicht, legt dort ein Konto an.',
        },
        {
          q: 'Muss ich etwas installieren?',
          a: 'Nein. Melodraft öffnet sich im Browser. Der erste Besuch lädt etwa 5 MB, die Klänge beim ersten Abspielen etwa 11 MB mehr. Danach öffnet es sich aus dem Browser-Cache.',
        },
        {
          q: 'Läuft es auf Chromebook, Tablet oder Handy?',
          a: 'Ja. Es läuft auf Computern, auf Tablets und auf Handys, mit größeren Schaltflächen, Touch-Tasten zum Schreiben der Noten und einem Stift, der wie die Maus funktioniert. Es läuft in Chrome, dem Browser des Chromebooks, wurde aber noch nicht auf einem Chromebook getestet. Das Handy, auf dem es getestet wurde, ist ein iPhone.',
        },
        {
          q: 'Öffnet es MuseScore-Dateien?',
          a: 'Ja. Melodraft öffnet, was das Desktop-Programm öffnet, von .mscz und MusicXML an, und speichert zurück auf Ihr Gerät.',
        },
        {
          q: 'Kann es ein Foto, ein PDF oder Audio in Noten umwandeln?',
          a: 'Ja, mit KI. Melodraft hat einen kostenlosen KI-Notenkonverter: In der App liest Datei › Convert file das Foto gedruckter Noten oder ein PDF oder hört eine Aufnahme und öffnet in einem neuen Tab eine Partitur zum Bearbeiten. Bei Audio wird Klavier am genauesten; andere Instrumente und Gesang ergeben einen Entwurf. Die KI trifft einige Noten falsch: Prüfen Sie die Partitur, bevor Sie sie verwenden. Die Zahl der Konvertierungen pro Tag ist begrenzt.',
        },
        {
          q: 'Wo nutzt Melodraft KI?',
          a: 'Nur beim Umwandeln von Dateien. Dort lesen KI-Modelle das Foto oder das PDF oder hören das Audio und schreiben die Noten auf, die darin sind: Sie komponieren nicht. Bearbeiten, Notenstich und Wiedergabe kommen ohne KI aus. Die Dateien, die Sie umwandeln, werden nicht zum Training einer KI verwendet. Sie werden danach gelöscht, es sei denn, Sie senden uns eine, um bei der Verbesserung zu helfen.',
        },
        {
          q: 'Wohin kann ich exportieren?',
          a: 'PDF, PNG, SVG, MIDI, MusicXML, MEI, MNX, Braille und LRC; Audio als MP3, WAV, OGG, FLAC und AAC; und ein MP4-Video der Partitur beim Abspielen.',
        },
        {
          q: 'Wo werden meine Partituren gespeichert?',
          a: 'Auf Ihrem eigenen Gerät oder, wenn Sie möchten, in Ihrem eigenen Google Drive oder OneDrive. In beiden Fällen wird beim Öffnen und Speichern nichts an uns gesendet. Schließt sich der Tab vor dem Speichern, bietet der nächste Besuch die letzte Kopie an, die der Browser alle fünf Minuten ablegt.',
        },
        {
          q: 'Kann ich meine Partituren auf einem anderen Computer öffnen?',
          a: 'Ja. Speichern Sie die Partitur mit dem Pfeil neben Speichern in Ihrem Google Drive oder OneDrive und öffnen Sie sie auf dem anderen Computer über den Tab mit diesem Namen auf der Startseite. Es ist keine Synchronisierung: Eine Änderung wird dort gespeichert, wenn Sie auf Speichern klicken.',
        },
        {
          q: 'Was fehlt in der Browser-Version?',
          a: 'Muse Sounds und Muse Sampler, VST-Plugins, Muse Hub, eigene SoundFonts und die Konten bei MuseScore.com und Audio.com, samt Speichern und Veröffentlichen in der Cloud.',
        },
        {
          q: 'Ist Melodraft MuseScore?',
          a: 'Nein. Melodraft ist ein unabhängiges Projekt, gebaut aus dem Quellcode von MuseScore Studio 4.7.6, der unter der GPL-3.0 steht. Es ist weder mit Muse Group verbunden noch von ihr unterstützt.',
        },
      ],
    },
    notes: {
      // A soft hyphen: where the heading may break when its column is narrow.
      heading: 'Platten­text',
      body: [
        'Manche Computer lassen keine Installation zu: der in der Schule, der im Büro, ein Chromebook, ein Tablet. Für sie ist Melodraft gemacht. Es ist ein vollwertiges Notensatzprogramm, das in einem Browser-Tab läuft und auch auf dem Handy dabei ist.',
        'Es ist kein Nachbau. Melodraft ist aus dem Quellcode von MuseScore Studio 4.7.6 gebaut, der unter der GPL-3.0 lizenziert ist, und auch Melodraft steht unter der GPL-3.0. Notenbild und Klang kommen aus den Engines dieses Programms; die Oberfläche darum herum ist die von Melodraft. Der vollständige Quellcode liegt im Repository des Projekts auf GitHub.',
        'Es ist kostenlos und quelloffen. Es gibt keine Anmeldung und kein Bezahlangebot. Ihre Partituren öffnen sich von Ihrem Gerät und werden dort wieder gespeichert, oder in Ihrem eigenen Google Drive oder OneDrive.',
        'Melodraft ist ein unabhängiges Projekt. Es ist weder mit Muse Group verbunden noch von Muse Group unterstützt.',
      ],
      absent: 'Was es im Browser nicht gibt: Muse Sounds und Muse Sampler, VST-Plugins, Muse Hub, eigene SoundFonts und die Konten bei MuseScore.com und Audio.com, samt Speichern und Veröffentlichen in der Cloud.',
      source: 'Den vollständigen Quellcode holen',
      more: 'Open Source und Lizenz',
      trademark: 'MuseScore ist eine Marke von MuseScore Limited. Der Name steht hier nur, um zu sagen, woher Melodraft kommt.',
    },
    close: {
      heading: 'Nichts zu installieren. Nichts zu bezahlen.',
    },
  },
  openSource: {
    title: 'Open Source und Lizenz | Melodraft',
    description:
      'Melodraft ist kostenlos und quelloffen unter der GPL-3.0, gebaut aus dem Quellcode von MuseScore Studio 4.7.6. Wo es den vollständigen Quellcode gibt.',
    heading: 'Open Source und Lizenz',
    lead: 'Melodraft ist kostenlos und quelloffen. Es gibt keine Anmeldung und kein Bezahlangebot.',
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
      body: ['Melodraft kostet nichts. Es gibt keine Anmeldung, kein Konto und kein Bezahlangebot: Sie öffnen die App und fangen an zu schreiben.'],
    },
    origin: {
      heading: 'Woher es kommt',
      body: [
        'Melodraft ist aus dem Quellcode von MuseScore Studio 4.7.6 gebaut, einer freien, quelloffenen Notensatzsoftware, die unter der GPL-3.0 lizenziert ist. Die Notensatz- und die Klang-Engine dieses Programms laufen mit WebAssembly in einem Browser-Tab, in einer Oberfläche, die dieses Projekt gemacht hat.',
        'Auch Melodraft steht unter der GPL-3.0. Sie dürfen es unter dieser Lizenz nutzen, untersuchen, weitergeben und verändern. Es wird ohne Gewährleistung bereitgestellt.',
      ],
      absent: 'Was es im Browser nicht gibt: Muse Sounds und Muse Sampler, VST-Plugins, Muse Hub, eigene SoundFonts und die Konten bei MuseScore.com und Audio.com, samt Speichern und Veröffentlichen in der Cloud.',
    },
    source: {
      heading: 'Der vollständige Quellcode',
      body: 'Der vollständige Quellcode von Melodraft liegt unter der GPL-3.0 im Repository des Projekts auf GitHub.',
      link: 'Den vollständigen Quellcode holen',
    },
    independent: {
      heading: 'Unabhängig',
      body: ['Melodraft ist ein unabhängiges Projekt. Es ist weder mit Muse Group verbunden noch von Muse Group unterstützt.'],
    },
    names: {
      heading: 'Namen',
      body: [
        'Melodraft ist der Name dieses Projekts. MuseScore ist eine Marke von MuseScore Limited. Der Name steht hier nur im Text, um zu sagen, woher Melodraft kommt; ein Logo von MuseScore wird nicht verwendet.',
      ],
    },
    license: 'Die GNU General Public License v3.0 lesen (auf Englisch)',
  },
  // The guide pages (task L41), written for what people search for in this language. Only the facts of en.ts.
  guides: {
    heading: 'Singles',
    intro: 'Eine Frage pro Seite.',
    plates: {
      scan: {
        label: 'Ein Foto einer Seite und die Partitur daraus, Takt für Takt',
        photo: 'Foto',
        score: 'Partitur',
        again: 'Noch einmal lesen',
        previous: 'Voriger Takt',
        next: 'Nächster Takt',
        bar: 'Takt {n} von {total}',
        captionLead: 'Wählen Sie einen Takt, im Foto oder in der Partitur.',
        caption:
          'Er leuchtet in beiden auf, wie in der App. Das Foto der gedruckten Seite ist simuliert; die Partitur ist das, was die Konvertierung aus genau diesem Bild geschrieben hat, nicht korrigiert.',
      },
      audio: {
        label: 'Eine Klavieraufnahme und die Partitur daraus',
        play: 'Abspielen',
        pause: 'Pause',
        position: 'Position in der Aufnahme',
        clock: '{now} von {total}',
        captionLead: 'Drücken Sie „Abspielen“: Jede Note wird geschrieben, wenn sie erklingt.',
        caption:
          'Die Aufnahme ist ein Menuett von Petzold, gespielt vom Klavier der App; die Partitur ist das, was die Konvertierung aus genau dieser Datei geschrieben hat, nicht korrigiert.',
      },
      online: {
        label: 'Ein Notensystem und ein Klavier zum Ausprobieren',
        hear: 'Anhören',
        stop: 'Stopp',
        again: 'Neu beginnen',
        keys: 'Klaviertasten',
        written: '{note}: Note {n} von {total}',
        names: ['C', 'D', 'E', 'F', 'G', 'A', 'H'],
        captionLead: 'Drücken Sie die Tasten und schreiben Sie.',
        caption:
          'Nach der ersten Taste gehen auch die Buchstaben A bis G Ihrer Tastatur; B steht dabei für das H. Die blassen Noten sind die „Ode an die Freude“: Folgen Sie ihnen oder schreiben Sie Ihre eigene Musik. Das ganze Programm ist einen Klick entfernt.',
      },
    },
    pages: {
      scan: {
        title: 'PDF oder Foto in Noten umwandeln, kostenlos | Melodraft',
        description:
          'Aus einem PDF oder Foto gedruckter Noten wird mit KI eine Partitur zum Bearbeiten, Abspielen und Exportieren als MusicXML, im Browser. Kostenlos, ohne Anmeldung.',
        heading: 'Aus PDF oder Foto werden Noten',
        lead: 'Die KI liest die gedruckte Seite und schreibt die Noten, bereit zum Prüfen, Abspielen und Ändern.',
        link: 'PDF oder Foto in Noten umwandeln',
        facts: [
          { term: 'Nimmt', value: 'PDF, JPG, PNG' },
          { term: 'Ergibt', value: 'Partitur zum Bearbeiten' },
          { term: 'Preis', value: 'Kostenlos' },
          { term: 'Anmeldung', value: 'Keine' },
        ],
        figure: {
          alt: 'Melodraft nach der Konvertierung eines Fotos von „Für Elise“: die Partitur in der Mitte, daneben das Foto im Bereich für das Original, und derselbe Takt in beiden markiert.',
          caption: 'In der App: die Partitur, daneben das Original, und ein Takt, in beiden markiert.',
        },
        entries: [
          {
            heading: 'So geht es',
            steps: [
              'Öffnen Sie Melodraft und drücken Sie „Eine Datei umwandeln“.',
              'Drücken Sie „Auswählen“ und nehmen Sie ein PDF oder bis zu 10 Fotos der Seiten. Auf dem Handy öffnet „Foto aufnehmen“ die Kamera.',
              'Drücken Sie „Konvertieren“. Die Partitur öffnet sich in einem neuen Tab, mit dem Original daneben.',
            ],
          },
          {
            heading: 'Mit der Seite vergleichen',
            body: [
              'Einige Noten trifft die KI falsch. Wählen Sie einen Takt in der Partitur oder im Original aus, und er ist in beiden markiert: So findet sich ein Fehler schnell. Korrigieren Sie ihn an Ort und Stelle und hören Sie sich das Ergebnis an.',
            ],
          },
          {
            heading: 'Was sie liest',
            body: [
              'Gedruckte Noten: Noten und Pausen, Schlüssel, Vorzeichen und Taktart, den Titel und ein gedrucktes Tempo. Auch den Liedtext liest sie und setzt jede Silbe unter ihre Note. Nur in lateinischer Schrift, und einzelne Silben müssen Sie vielleicht korrigieren.',
              'Für ein gutes Foto: die ganze Seite, gerade von oben, bei gutem Licht. Das Foto eines Bildschirms gelingt schlechter als das eines Blatts.',
            ],
          },
          {
            heading: 'Wohin Ihre Datei geht',
            body: [
              'An den Konvertierungsdienst von Melodraft. Dort wird sie nach der Konvertierung gelöscht, es sei denn, Sie senden sie uns, um bei der Verbesserung zu helfen. Sie trainiert keine KI. In Chrome und Edge auf einem Computer kann ein Foto oder ein PDF stattdessen im Browser konvertiert werden.',
              'Es gibt kein Konto und nichts zu bezahlen, nur eine Grenze für Konvertierungen pro Tag.',
            ],
          },
        ],
        question: {
          q: 'Wie wird aus einem PDF eine MusicXML-Datei?',
          a: 'Konvertieren Sie das PDF, prüfen Sie die Partitur, drücken Sie „Export“ und wählen Sie MusicXML. Im selben Fenster gibt es sie auch als MIDI, MP3 oder sauberes PDF.',
        },
      },
      audio: {
        title: 'Audio in Noten umwandeln mit KI, kostenlos | Melodraft',
        description:
          'Aus einer Aufnahme von Klavier, Gesang oder anderen Instrumenten werden mit KI Noten zum Bearbeiten, im Browser. MP3, WAV, FLAC, M4A. Kostenlos, ohne Anmeldung.',
        heading: 'Aus Audio werden Noten',
        lead: 'Die KI hört die Aufnahme und schreibt die Noten: ein erster Entwurf zum Korrigieren, Abspielen und Drucken.',
        link: 'Audio in Noten umwandeln',
        facts: [
          { term: 'Nimmt', value: 'MP3, WAV, FLAC, M4A, AAC und Video' },
          { term: 'Länge', value: 'Bis 10 min' },
          { term: 'Preis', value: 'Kostenlos' },
          { term: 'Anmeldung', value: 'Keine' },
        ],
        figure: {
          alt: 'Das Fenster von Melodraft, das Audio in Noten umwandelt: die gewählte Datei und zur Frage, was im Audio zu hören ist, drei Antworten: Klavier, Gesang und andere Instrumente.',
          caption: 'In der App: die Datei und was darin zu hören ist.',
        },
        entries: [
          {
            heading: 'So geht es',
            steps: [
              'Öffnen Sie Melodraft und drücken Sie „Eine Datei umwandeln“.',
              'Drücken Sie „Auswählen“ und nehmen Sie eine MP3-, WAV-, FLAC-, M4A- (so speichern die Sprachmemos des iPhones) oder AAC-Datei oder ein Video als MP4, MOV, M4V oder WEBM, höchstens 10 Minuten lang.',
              'Sagen Sie, was darin zu hören ist, „Klavier“, „Gesang“ oder „Andere Instrumente“, und drücken Sie „Konvertieren“. Die Partitur öffnet sich in einem neuen Tab.',
            ],
          },
          {
            heading: 'Was am besten gelingt',
            body: [
              'Klavier ist am genauesten und ergibt Klaviernoten. Gesang meint eine Person, die allein singt, ohne Begleitung.',
              'Andere Instrumente bekommen je ein System: Streicher, Bläser, ein Chor oder eine Band. Je weniger es sind, desto besser das Ergebnis.',
            ],
          },
          {
            heading: 'Ein Entwurf, nicht das letzte Wort',
            body: [
              'Die Konvertierung von Audio ist eine Beta, und einige Noten und Rhythmen trifft die KI falsch. Die Partitur öffnet sich in einem vollwertigen Programm: Hören Sie sie an, vergleichen Sie sie mit der Aufnahme und korrigieren Sie, was nötig ist.',
              'Wenn alles stimmt, drucken Sie sie oder exportieren Sie sie als PDF, MusicXML oder MIDI.',
            ],
          },
          {
            heading: 'Wohin Ihre Datei geht',
            body: [
              'An den Konvertierungsdienst von Melodraft. Dort wird sie nach der Konvertierung gelöscht, es sei denn, Sie senden sie uns, um bei der Verbesserung zu helfen. Sie trainiert keine KI. Von einem Video wird nur der Ton gesendet: Das Bild bleibt auf Ihrem Gerät.',
              'Es gibt kein Konto und nichts zu bezahlen, nur eine Grenze für Konvertierungen pro Tag.',
            ],
          },
        ],
        question: {
          q: 'Kann ich ein YouTube-Video in Noten umwandeln?',
          a: 'Einen Link zum Einfügen gibt es nicht. Nehmen Sie eine Audio- oder Videodatei, die Sie schon haben, oder in Chrome oder Edge auf einem Computer „Tab aufnehmen“: Damit nehmen Sie den Ton des Tabs auf, in dem das Video läuft.',
        },
      },
      online: {
        title: 'Noten online schreiben, kostenlos, ohne Konto | Melodraft',
        description:
          'Noten online schreiben in einem vollwertigen Notensatzprogramm: Noten, Liedtext, Akkorde, Stimmen und Wiedergabe, im Browser. Kostenlos, ohne Installation.',
        heading: 'Noten online schreiben',
        lead: 'Probieren Sie es gleich hier. Danach öffnen Sie das ganze Programm: kostenlos und ohne Konto.',
        link: 'Noten online schreiben',
        facts: [
          { term: 'Läuft', value: 'Im Browser' },
          { term: 'Speichert', value: '.mscz' },
          { term: 'Preis', value: 'Kostenlos' },
          { term: 'Anmeldung', value: 'Keine' },
        ],
        figure: {
          alt: 'Melodraft mit den ersten Noten der „Ode an die Freude“ in einer neuen Partitur: die Leiste mit den Notenwerten, die Paletten und das Notensystem mit dem Eingabecursor.',
          caption: 'Dieselben ersten Noten, in der App.',
        },
        entries: [
          {
            heading: 'Ihre erste Partitur',
            steps: [
              'Öffnen Sie Melodraft und drücken Sie „Neue Partitur“. Wählen Sie eine Vorlage oder Ihre Instrumente.',
              'Drücken Sie N, wählen Sie einen Notenwert und tippen Sie die Noten, A bis G; B steht für das H. Auf Handy oder Tablet tippen Sie auf die Buchstaben.',
              'Starten Sie die Wiedergabe und hören Sie zu.',
            ],
          },
          {
            heading: 'Ein vollwertiges Programm',
            body: [
              'N-tolen, Dynamik, Liedtext, Akkordsymbole, Tabulatur und Stimmen, mit Wiedergabe und Mischpult. Melodraft ist aus dem Quellcode von MuseScore Studio 4.7.6 gebaut, mit denselben Menüs und Tastenkürzeln.',
            ],
          },
          {
            heading: 'Ihre Musik bleibt bei Ihnen',
            body: [
              'Was Sie schreiben, bleibt auf Ihrem Gerät oder in Ihrem eigenen Google Drive oder OneDrive, wenn Sie es dort speichern: Es wird nicht an uns gesendet. Speichern Sie es als .mscz, drucken Sie es oder exportieren Sie es als PDF, MusicXML, MIDI oder MP3.',
            ],
          },
          {
            heading: 'Auf jedem Bildschirm',
            body: [
              'Es ist dasselbe Programm auf Computer, Tablet und Handy. Der erste Besuch lädt etwa 5 MB, die Klänge beim ersten Abspielen etwa 11 MB mehr.',
            ],
          },
        ],
        question: {
          q: 'Gibt es eine Grenze für Partituren?',
          a: 'Nein. Die Partituren sind Ihre eigenen Dateien, auf Ihrem Gerät oder in Ihrem Google Drive oder OneDrive, Sie schreiben also so viele, wie Sie möchten. Melodraft ist kostenlos und Open Source, und es gibt kein Konto anzulegen.',
        },
      },
      mscz: {
        title: '.mscz-Datei im Browser öffnen, kostenlos | Melodraft',
        description:
          'Eine .mscz-Partitur online öffnen, auf Computer, Tablet oder Handy: lesen, abspielen, bearbeiten und wieder speichern. Kostenlos, ohne Anmeldung.',
        // A word joiner after the hyphen: the heading never breaks ".mscz- / Datei".
        heading: 'Eine .mscz-⁠Datei im Browser öffnen',
        lead: 'Die Partitur lesen, abspielen, ändern und wieder speichern, ohne etwas zu installieren.',
        link: 'Eine .mscz-Datei öffnen',
        facts: [
          { term: 'Öffnet', value: '.mscz' },
          { term: 'Speichert', value: '.mscz' },
          { term: 'Preis', value: 'Kostenlos' },
          { term: 'Anmeldung', value: 'Keine' },
        ],
        figure: {
          alt: 'Melodraft mit der geöffneten Datei ode-to-joy.mscz beim Abspielen: die gestochenen Noten, der Wiedergabe-Cursor am Ende des ersten Takts und daneben die Paletten.',
          caption: 'Eine .mscz-Datei in Melodraft, beim Abspielen.',
        },
        entries: [
          {
            heading: 'So öffnen Sie sie',
            steps: [
              'Öffnen Sie Melodraft. Es beginnt bei Ihren Partituren.',
              'Klicken Sie auf „Andere öffnen…“ und wählen Sie die .mscz-Datei. Am Computer können Sie sie auch auf die Seite ziehen.',
              'Die Partitur erscheint in Seiten, wie gedruckt. Starten Sie die Wiedergabe, um sie zu hören, oder fangen Sie an, sie zu bearbeiten.',
            ],
          },
          {
            heading: 'Dieselben Seiten',
            body: [
              'Eine .mscz-Datei ist eine Partitur, die MuseScore Studio gespeichert hat. Melodraft ist aus dem Quellcode von MuseScore Studio 4.7.6 gebaut: Die Engine dieses Programms selbst liest die Datei und setzt die Seiten.',
              'Auch Dateien aus älteren Versionen lassen sich öffnen.',
            ],
          },
          {
            heading: 'Wieder speichern',
            body: [
              'Speichern schreibt eine .mscz-Datei auf Ihr Gerät. In Chrome und Edge am Computer wählen Sie, wohin; in anderen Browsern landet sie in Ihren Downloads. So gespeichert, wird nichts hochgeladen.',
              'Sie können die Partitur auch als PDF, MusicXML, MIDI oder Audio exportieren.',
            ],
          },
          {
            heading: 'In Google Drive oder OneDrive speichern',
            steps: [
              'Klicken Sie auf den Pfeil neben Speichern und wählen Sie Google Drive oder OneDrive.',
              'Melden Sie sich auf der Seite an, die sich öffnet, und erlauben Sie Melodraft den Zugriff. Die Partitur kommt in einen Ordner namens Melodraft in Ihrem eigenen Konto.',
              'Danach schreibt Speichern in dieselbe Datei. Auf einem anderen Gerät öffnen Sie sie über den Tab Google Drive oder OneDrive auf der Startseite.',
            ],
          },
        ],
        question: {
          q: 'Muss ich ein Programm installieren, um eine .mscz-Datei zu öffnen?',
          a: 'Nein. Melodraft öffnet die Datei allein, im Browser. Muse Sounds und VST-Plugins hat es nicht: Eine Partitur, die sie verwendet, spielt mit den Klängen von Melodraft.',
        },
      },
      chromebook: {
        title: 'Notensatzprogramm für Chromebook, kostenlos | Melodraft',
        description:
          'Ein vollwertiges Notensatzprogramm für das Chromebook, online im Browser-Tab. Noten schreiben, abspielen, drucken und exportieren. Kostenlos, ohne Installation.',
        // A soft hyphen: where the heading may break when its column is narrow.
        heading: 'Ein Notensatz­programm für Ihr Chromebook',
        lead: 'Es öffnet sich in einem Browser-Tab: nichts zu installieren, kein Konto anzulegen.',
        link: 'Noten schreiben auf dem Chromebook',
        facts: [
          { term: 'Läuft', value: 'Im Browser' },
          { term: 'Erster Besuch', value: 'Etwa 5 MB' },
          { term: 'Preis', value: 'Kostenlos' },
          { term: 'Anmeldung', value: 'Keine' },
        ],
        figure: {
          alt: 'Das Fenster für eine neue Partitur in Melodraft, bei den Vorlagen: acht Kategorien, von Allgemein bis Orchester, und eine Vorschau der Seite.',
          caption: 'Eine neue Partitur aus einer der 41 Vorlagen.',
        },
        entries: [
          {
            heading: 'Nichts zu installieren',
            body: [
              'Auf einem Chromebook der Schule oder der Arbeit dürfen Sie vielleicht keine Programme hinzufügen. Melodraft ist eine Webseite: öffnen und losschreiben.',
              'Der erste Besuch lädt etwa 5 MB, die Klänge beim ersten Abspielen etwa 11 MB mehr. Danach öffnet es sich aus dem Browser-Cache. Eine Verbindung brauchen Sie zum Öffnen trotzdem.',
            ],
          },
          {
            heading: 'Ein vollwertiges Programm',
            body: [
              'Noten, N-tolen, Dynamik, Liedtext, Akkordsymbole und Stimmen, mit Wiedergabe und Mischpult. Menüs und Tastenkürzel sind die von MuseScore Studio 4.7.6, dem Desktop-Programm, aus dessen Quellcode Melodraft gebaut ist.',
            ],
          },
          {
            heading: 'Abgeben',
            body: [
              'Speichern Sie die Partitur auf dem Chromebook oder in Ihrem Google Drive, drucken Sie sie oder exportieren Sie sie als PDF, MusicXML, MIDI oder MP3. Sie wird nicht an uns gesendet. Bei einem Google-Konto der Schule muss die Schule Google Drive vielleicht erst erlauben.',
            ],
          },
        ],
        question: {
          q: 'Läuft es auf einem von der Schule verwalteten Chromebook?',
          a: 'Das sollte es, sofern die Schule dem Browser erlaubt, die Seite zu öffnen: Es gibt keine Erweiterung und kein Programm hinzuzufügen. Geprüft wurde Melodraft in Chrome auf einem Computer, noch nicht auf einem Chromebook.',
        },
      },
      tablet: {
        title: 'Notensatzprogramm für iPad und Tablet, kostenlos | Melodraft',
        description:
          'Noten schreiben auf dem iPad oder einem anderen Tablet, mit Finger oder Stift. Ein vollwertiges Notensatzprogramm im Browser. Kostenlos, ohne Installation.',
        heading: 'Ein Notensatz­programm für iPad und Tablet',
        lead: 'Schreiben Sie mit Finger oder Stift, im Browser.',
        link: 'Noten schreiben auf iPad oder Tablet',
        facts: [
          { term: 'Schreiben mit', value: 'Finger oder Stift' },
          { term: 'Läuft', value: 'Im Browser' },
          { term: 'Preis', value: 'Kostenlos' },
          { term: 'Anmeldung', value: 'Keine' },
        ],
        figure: {
          alt: 'Melodraft in der Größe eines quer gehaltenen iPads bei der Noteneingabe: unter der Werkzeugleiste eine Reihe großer Tasten mit den Noten C bis H, einer Pause und Pfeilen, darunter die Partitur.',
          caption: 'Noteneingabe in der Größe eines iPads, mit den Touch-Tasten.',
        },
        entries: [
          {
            heading: 'Tasten für Ihre Finger',
            body: [
              'Wählen Sie eine Dauer und tippen Sie dann auf den Buchstaben der Note oder an ihre Stelle im Notensystem. Die Pfeile schieben die Note nach oben und unten, und es gibt Tasten für Pausen und zum Löschen.',
              'Auf einem Touchscreen sind die Schaltflächen größer, langes Drücken öffnet das Rechtsklick-Menü, und ein Stift funktioniert wie die Maus.',
            ],
          },
          {
            heading: 'Ihre Dateien bleiben bei Ihnen',
            body: [
              'Öffnen Sie eine .mscz- oder MusicXML-Datei vom Tablet oder aus Ihrem Google Drive oder OneDrive und speichern Sie sie wieder, wenn Sie fertig sind. In Safari landen auf dem Tablet gespeicherte Dateien in Ihren Downloads. Ihre Partituren werden nicht an uns gesendet.',
            ],
          },
          {
            heading: 'Gut zu wissen',
            body: [
              'Safari gibt Webseiten kein MIDI, ein MIDI-Keyboard funktioniert dort also nicht.',
              'Das Gerät, auf dem Melodraft getestet wurde, ist ein iPhone, in Safari. Die Tablet-Ansichten wurden in der Größe eines iPads im Browser eines Computers geprüft, noch nicht auf einem iPad.',
            ],
          },
        ],
        question: {
          q: 'Gibt es eine App zum Laden im App Store?',
          a: 'Nein. Melodraft läuft im Browser, aus einem Store gibt es also nichts zu laden. Öffnen Sie die Seite und fangen Sie an zu schreiben.',
        },
      },
      export: {
        title: 'Noten als PDF, MIDI oder MP3 exportieren, gratis | Melodraft',
        description:
          'Eine .mscz- oder MusicXML-Partitur in PDF, MIDI, MP3, WAV und andere Formate umwandeln, im Browser. Nichts wird hochgeladen. Kostenlos, ohne Anmeldung.',
        heading: 'Noten als PDF, MIDI oder MP3 exportieren',
        lead: 'Öffnen Sie die Partitur in einem Browser-Tab und holen Sie sie in dem Format heraus, das Sie brauchen.',
        link: 'Als PDF, MIDI oder MP3 exportieren',
        facts: [
          { term: 'Seiten', value: 'PDF, PNG, SVG' },
          { term: 'Klang', value: 'MP3, WAV, MIDI' },
          { term: 'Preis', value: 'Kostenlos' },
          { term: 'Anmeldung', value: 'Keine' },
        ],
        figure: {
          alt: 'Das Export-Fenster von Melodraft über einer Partitur: links die Stimmen, die exportiert werden, rechts das Format, PDF, mit seinen Einstellungen.',
          caption: 'Das Export-Fenster: welche Stimmen, welches Format.',
        },
        entries: [
          {
            heading: 'So exportieren Sie',
            steps: [
              'Öffnen Sie Melodraft und dann Ihre Partitur: .mscz, MusicXML, MIDI und andere.',
              'Klicken Sie auf „Export“ und wählen Sie das Format und die Stimmen.',
              'Klicken Sie im Fenster auf „Export…“. Die Datei wird auf Ihrem Gerät gespeichert.',
            ],
          },
          {
            heading: 'PDF, fürs Papier',
            body: [
              'Exportieren Sie die ganze Partitur, jede Stimme in eine eigene Datei oder alle Stimmen in eine einzige. PNG und SVG geben jede Seite als Bild aus.',
              'Um gleich zu drucken, nehmen Sie Drucken: Es öffnet den Druckdialog des Browsers.',
            ],
          },
          {
            heading: 'MIDI und MusicXML, für andere Programme',
            body: [
              'MIDI bringt die Noten in einen Sequenzer. MusicXML bringt die Partitur in ein anderes Notensatzprogramm. MEI, MNX, Braille und LRC gibt es auch.',
            ],
          },
          {
            heading: 'Audio und Video',
            body: [
              'MP3, WAV, OGG, FLAC und AAC, mit den Klängen, die Sie in der App hören, und ein MP4-Video der Partitur, während sie spielt. Das Video zu erstellen dauert ein Mehrfaches der Länge der Musik.',
            ],
          },
        ],
        question: {
          q: 'Wird meine Partitur zum Umwandeln hochgeladen?',
          a: 'Nein. Die Datei entsteht in Ihrem Browser, auf Ihrem eigenen Gerät, und nichts wird hochgeladen.',
        },
      },
      musicxml: {
        title: 'MusicXML in bearbeitbare Noten umwandeln | Melodraft',
        description:
          'Eine MusicXML-Datei (.musicxml, .xml oder .mxl) im Browser öffnen und eine Partitur zum Abspielen, Bearbeiten und Drucken erhalten. Kostenlos, ohne Anmeldung.',
        heading: 'MusicXML in bearbeitbare Noten umwandeln',
        lead: 'Öffnen Sie die Datei in einem Browser-Tab: Sie wird zu Notenseiten, bereit zum Abspielen und Ändern.',
        link: 'MusicXML in Noten umwandeln',
        facts: [
          { term: 'Öffnet', value: '.musicxml, .xml, .mxl' },
          { term: 'Speichert', value: '.mscz' },
          { term: 'Preis', value: 'Kostenlos' },
          { term: 'Anmeldung', value: 'Keine' },
        ],
        figure: {
          alt: 'Melodraft mit der geöffneten Datei ode-to-joy.musicxml: Ein Takt der Partitur ist ausgewählt, und das Eigenschaften-Panel daneben zeigt, was sich ändern lässt.',
          caption: 'Eine MusicXML-Datei in Melodraft, mit einem ausgewählten Takt.',
        },
        entries: [
          {
            heading: 'So wandeln Sie sie um',
            steps: [
              'Öffnen Sie Melodraft, klicken Sie auf „Andere öffnen…“ und wählen Sie die Datei: .musicxml, .xml oder .mxl.',
              'Ändern Sie, was nötig ist: Noten, Tonart, Taktart, Liedtext, Akkordsymbole, Instrumente, Stimmen und Layout.',
              'Speichern Sie als .mscz, oder exportieren Sie als PDF, MIDI, Audio oder wieder als MusicXML.',
            ],
          },
          {
            heading: 'Woher die Datei kommt',
            body: [
              'MusicXML ist das Format, in dem Notensatzprogramme Partituren untereinander austauschen. Wenn Ihres es exportieren kann, kommt die Partitur mit dieser Datei zu Melodraft.',
            ],
          },
          {
            heading: 'Kurz durchsehen',
            body: [
              'MusicXML sagt mehr über die Noten als über die Seite, Abstände und Zeilenumbrüche können also vom Ursprungsprogramm abweichen. Prüfen Sie sie, bevor Sie drucken.',
            ],
          },
        ],
        question: {
          q: 'Kann es ein PDF oder ein Foto von Noten lesen?',
          a: 'Ja, mit KI. In der App macht Datei › Convert file aus einem PDF oder dem Foto gedruckter Noten eine Partitur zum Bearbeiten, die in einem neuen Tab öffnet: Vergleichen Sie sie mit der Seite. Dateien, die die Noten selbst enthalten, wie MusicXML, MIDI und .mscz, öffnen direkt, ohne Umwandlung.',
        },
      },
    },
  },
  privacy: {
    title: 'Datenschutz | Melodraft',
    description: 'Website und App von Melodraft laden Google Analytics nur, wenn Sie dessen Cookies akzeptieren. Was gespeichert wird, was Convert file sendet und wie Sie Ihre Wahl ändern.',
    descriptionNone: 'Die Website von Melodraft setzt keine Cookies und lädt keine Analysewerkzeuge. Keine Anmeldung, kein Formular, keine Werbung.',
    heading: 'Datenschutz',
    lead: {
      analytics: 'Keine Analyse ohne Ihr Ja.',
      none: 'Keine Cookies, keine Analyse.',
    },
    facts: {
      cookies: 'Cookies',
      cookiesAnalytics: '1, mit Ja 3',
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
        'Bei Ihrem ersten Besuch fragt ein Hinweis, ob Google Analytics Cookies setzen darf. „Akzeptieren“ und „Ablehnen“ sind gleich groß, und vor Ihrer Antwort wird Google Analytics in keinem Land geladen.',
        'Ihre Antwort bleibt in diesem Browser und gilt für diese Website, die App und die Vitrine. Ändern Sie sie hier, mit „Cookie-Einstellungen“ am Fuß jeder Seite und der Startseite der App oder mit „Cookies“ am Fuß der Vitrine. Wer nach dem Akzeptieren ablehnt, stoppt Google Analytics und löscht dessen Cookies.',
      ],
    },
    analytics: {
      heading: 'Wenn Sie akzeptieren',
      body: [
        'Diese Website lädt Google Analytics 4, einen Dienst von Google. Es erfasst, welche Seiten Sie hier wann öffnen, die Klicks, die die App oder die Vitrine öffnen, von welcher Website Sie kommen, Ihre Sprache, die Art von Gerät und Browser, die Bildschirmgröße und einen ungefähren Standort (Land und Stadt), den Google aus Ihrer IP-Adresse ableitet. Google Analytics protokolliert und speichert keine IP-Adressen.',
        'Auch die App lädt es. Dort erfasst es, dass die App geöffnet wurde, wann und wie lange, und welche ihrer Funktionen genutzt werden: eine neue Partitur, das Format einer geöffneten oder exportierten Partitur (etwa PDF oder MusicXML), Abspielen, ein mitgeliefertes Plugin mit seinem Namen sowie die Konvertierung einer Datei in eine Partitur: dass sie begonnen hat, fertig wurde oder fehlgeschlagen ist, nur mit der Art der Datei (Bild, PDF, Audiodatei oder Aufnahme eines Tabs; Klavier oder nicht), dem Ort (Konvertierungsdienst oder Browser), dem Grund eines Fehlschlags aus einer festen Liste (etwa Dienst ausgelastet oder keine Musik gefunden) und dem Gut oder Schlecht, das Sie dem Ergebnis geben. Es erfasst auch, dass die Seite zum Unterstützen geöffnet wurde und von wo aus (support_open), und dass auf Portugiesisch (Brasilien) der Pix-Code kopiert (support_copy) oder in den anderen Sprachen der Link zu Ko-fi geöffnet wurde (support_kofi); nicht, ob Sie gezahlt haben, denn das weiß die App nicht. Dazu kommen dieselben Angaben zu Gerät, Sprache und Standort. Von Ihren Partituren und den Dateien, die Sie konvertieren, wird nichts an Google Analytics gesendet: weder ihr Name noch ihr Titel noch ihr Inhalt. Außerdem wird erfasst, dass die Einladung zur Vitrine nach einem Export erschien (vitrine_offer) und dass die Vitrine geöffnet wurde und von wo aus (vitrine_open). In der Vitrine erfasst es die Art der geöffneten Seite und ob jemand ein Profil veröffentlicht, einen Stern gegeben, geteilt oder einen Kontakt geöffnet hat; nie, welches Profil angesehen oder wonach gesucht wurde.',
        'Werbung ist ausgeschaltet: Google Signals und personalisierte Werbung sind deaktiviert, und es wird keine Einwilligung für Werbung erteilt. Die Zahlen zeigen nur, wie viele Menschen die Website besuchen, welche Seiten sie lesen, wie viele die App nutzen und welche ihrer Funktionen.',
      ],
      google: 'Wie Google Daten von Websites nutzt, die Google-Dienste verwenden',
    },
    declined: {
      heading: 'Wenn Sie ablehnen',
      body: [
        'Google Analytics wird nicht geladen und setzt kein Cookie; nur Ihre Antwort wird gespeichert. Website und App funktionieren genauso.',
      ],
    },
    none: {
      heading: 'Keine Cookies',
      body: [
        'Diese Website setzt keine Cookies und lädt keine Analysewerkzeuge.',
      ],
    },
    convert: {
      heading: 'Eine Datei zu Partitur konvertieren',
      body: [
        'In der App macht Datei › Convert file aus einem Foto, einem PDF oder einer Audiodatei eine Partitur. Dafür geht die gewählte Datei an den Konvertierungsdienst von Melodraft unter convert.melodraft.com: ein Programm auf einem Server, den die für diese Website verantwortliche Person bei Hostinger mietet, ausgeliefert über Cloudflare. Die KI, die sie liest oder hört, läuft auf demselben Server: Die Datei geht an keinen anderen KI-Dienst. Jedes Audio geht dorthin, ob Klavier oder ein anderes Instrument oder Gesang, ebenso der Klang eines Tabs, aufgenommen mit „Tab aufnehmen“ (in Chrome und Edge auf einem Computer), der zuerst zu einer Audiodatei wird. Aus einem Video holt die App zuerst den Ton heraus, auf Ihrem Gerät, und nur der Ton wird gesendet, auch wenn Sie uns die Datei senden: Das Bild verlässt Ihr Gerät nicht. Nur in Chrome und Edge auf einem Computer kann ein Foto oder ein PDF stattdessen im Browser selbst konvertiert werden, wenn das schneller geht oder der Dienst es nicht annehmen kann; dann verlässt es Ihr Gerät nicht, es sei denn, Sie senden es uns mit Ihrer Rückmeldung, wie unten erklärt.',
        'Was Sie zum Konvertieren senden, wird gelöscht, sobald die Konvertierung endet oder Sie sie abbrechen. Es wird nicht zum Training einer KI verwendet. Die entstandene Partitur wird gelöscht, sobald die App sie herunterlädt, oder 30 Minuten nachdem sie fertig ist, wenn die App das nicht tut. Es gibt kein Konto und keinen Namen. Um zu begrenzen, wie viele Konvertierungen jede Person am Tag macht, sendet die App mit der Datei eine auf Ihrem Gerät ausgeloste Zahl, die jeden Tag durch eine andere ersetzt wird: Sie sagt nicht, wer Sie sind, und verbindet keinen Tag mit dem nächsten. Der Dienst behält diese Zahl und Ihre IP-Adresse nur als unkenntlich gemachte Codes, im Arbeitsspeicher und nie auf der Festplatte, und vergisst sie am nächsten Tag. Sein Protokoll enthält nur den Konverter, die Zahl der Seiten oder Sekunden der Datei, die Dauer und den benutzten Speicher: nichts darüber, wer was gesendet hat.',
        'Der Dienst behält außerdem Summen für jeden Tag: wie viele Geräte ihn genutzt haben, wie viele Konvertierungen von Fotos, PDFs und Audio begonnen haben, fertig wurden, fehlgeschlagen sind oder abgebrochen wurden und warum, wie viele Dateien abgelehnt wurden und warum (bei einem nicht unterstützten Format auch die Dateiendung, etwa „docx“, nie der Dateiname) und wie lange in der Schlange gewartet wurde. Es sind nur Summen, die nicht sagen, wer jemand ist; deshalb zählen sie alle, auch wer die Cookies ablehnt.',
        'Nach einer Konvertierung fragt die App, wie Ihre Partitur aussieht. Wenn Sie Schlecht antworten, können Sie in einem Feld schreiben, was schiefgelaufen ist; der Text wird nur gesendet, wenn Sie auf Rückmeldung senden drücken. Dieser Text geht an den Konvertierungsdienst, mit dem Tag (nicht der Uhrzeit), der Art der Datei, dem verwendeten Konverter und der Sprache der App: kein Name und keine IP-Adresse. Die Datei und die Partitur gehen nur mit, wenn Sie die unten beschriebene Option ankreuzen. Der Text wird auf diesem Server aufbewahrt, um die Konvertierung zu verbessern, und die Texte jedes Monats werden 12 Monate nach dem Ende dieses Monats gelöscht. Schreiben Sie nichts hinein, das verrät, wer Sie sind.',
        'Dort kann auch die Option „Auch die Datei senden, um bei der Verbesserung zu helfen“ stehen, die anfangs nie angekreuzt ist. Nur wenn Sie sie ankreuzen und absenden, erhalten wir auch die Datei, die Sie konvertiert haben (alle Seiten, wenn es mehrere sind), und die entstandene Partitur, um die Ursache des Fehlers zu finden und die Konvertierung zu verbessern. Der Name der Datei wird nicht gesendet. Aus Fotos und Bildern entfernt die App vorher den Ort, das Datum und die übrigen Daten, die eine Kamera darin speichert; ein PDF oder eine Audiodatei als MP3, WAV oder FLAC geht so, wie sie ist, mit allem, was darin steht; von einer Audiodatei als M4A oder AAC geht nur der Ton. Die Dateien bleiben auf demselben bei Hostinger gemieteten Server, der die Konvertierung macht, nur die für diese Website verantwortliche Person kann sie öffnen, und sie werden nicht zum Training einer KI verwendet. Sie können auf den Computer dieser Person kopiert werden, um den Fehler zu untersuchen, und für diese Kopie gilt dieselbe Frist. Senden Sie keine Datei, die Sie nicht weitergeben dürfen.',
        'Die Datei und die Partitur werden innerhalb von 90 Tagen gelöscht, der Text innerhalb seiner eigenen, oben genannten Frist. Wenn alles früher gelöscht werden soll, schreiben Sie an die Kontaktadresse auf dieser Seite und nennen Sie den Code, den die App nach dem Senden zeigt. Ohne den Code wissen wir nicht, welche Dateien Ihre sind, denn wir halten nicht fest, wer sie gesendet hat. Der Server legt außerdem automatische Sicherungskopien an: Nachdem etwas auf ihm gelöscht wurde, nach Ablauf der Frist oder auf Ihren Wunsch, kann es in diesen Kopien noch bis zu drei Wochen erhalten bleiben.',
        'Wenn eine Konvertierung keine Partitur ergibt oder die App die gewählte Datei nicht annehmen kann, enthält die Meldung mit dem Grund einen Link, „Uns sagen, was passiert ist“. Es wird nichts gesendet, solange Sie dort nichts schreiben und nicht auf Rückmeldung senden drücken. Dieser Text wird wie der oben beschriebene gesendet und ebenso lange aufbewahrt, mit einer Angabe mehr: dem Grund, den die App genannt hat, aus einer festen Liste (etwa keine Musik gefunden oder Datei zu groß). Wenn die Datei die Ursache zeigen könnte, können Sie sie über dieselbe, stets nicht angekreuzte Option mitsenden, nach denselben Regeln und mit denselben 90 Tagen; eine Partitur, die mitgehen könnte, gibt es nicht. Eine Datei, die die App wegen ihrer Art oder Größe abgelehnt hat, wird nicht gesendet.',
      ],
      host: 'Datenschutzerklärung von Hostinger',
    },
    cloud: {
      heading: 'Google Drive und OneDrive',
      body: [
        'Das ist freiwillig: Die App kann Partituren in Ihrem eigenen Google Drive oder OneDrive öffnen und speichern. Solange Sie in der App keinen der beiden Dienste wählen, wird nichts von ihm geladen und nichts an ihn gesendet.',
        'Sie melden sich auf der Seite von Google oder Microsoft an, und wir sehen Ihr Passwort nie. In Google Drive bittet die App nur um die Erlaubnis für die Dateien, die sie selbst anlegt, und für die, die Sie dort auswählen (drive.file). In OneDrive nur für ihren eigenen Ordner, Melodraft, unter Apps. Ihre anderen Dateien sieht sie nicht.',
        'Die App liest Name, Datum und Version dieser Partituren, um die Liste zu zeigen, und die Datei, die Sie öffnen, um sie anzuzeigen. Sie schreibt die Partitur, wenn Sie auf Speichern klicken. Die Datei geht direkt zwischen Ihrem Browser und Ihrem Konto hin und her: nicht über unsere Server, und wir sehen sie nicht, bewahren sie nicht auf und geben sie an niemanden weiter. Sie wird nicht für Werbung und nicht zum Trainieren von KI verwendet.',
        'Die Erlaubnis bleibt nur in dem Browser-Tab, in dem Sie sie gegeben haben, damit beim Neuladen der Seite nicht noch einmal gefragt wird: etwa 1 Stunde für Google Drive und bis zu 24 Stunden für OneDrive. Sie ist früher weg, wenn Sie den Tab schließen oder den Dienst abschalten. Öffnet Ihr Browser einen geschlossenen Tab wieder, kann die Erlaubnis bis zum Ende dieser Zeit mit ihm zurückkommen. Ihr Browser behält, welchen Dienst Sie nutzen, und mit den letzten Partituren und den automatischen Kopien eine Kopie der Partitur sowie ihre Kennung, ihren Namen, ihre Version und ihr Datum dort. Google Analytics erfährt nicht, dass Sie in einem der beiden eine Partitur geöffnet oder gespeichert haben.',
        'Zum Beenden öffnen Sie in der App „So funktioniert es“ im Pfeil neben Speichern und schalten den Dienst ab. Um auch die Erlaubnis zu entfernen, entfernen Sie Melodraft auf der Seite Ihres Kontos, unten. Ihre Partituren bleiben in Ihrem Konto.',
      ],
      limited: 'Die Nutzung von Informationen aus Google-APIs durch Melodraft und ihre Übertragung an andere Apps erfolgen gemäß der Google API Services User Data Policy, einschließlich der Anforderungen zur eingeschränkten Nutzung (Limited Use).',
      links: {
        googleAccount: 'Apps mit Zugriff auf Ihr Google-Konto',
        microsoftAccount: 'Apps mit Zugriff auf Ihr Microsoft-Konto',
        google: 'Datenschutzerklärung von Google',
        microsoft: 'Datenschutzbestimmungen von Microsoft',
      },
    },
    support: {
      heading: 'Melodraft unterstützen',
      body: [
        'In allen Sprachen außer Portugiesisch (Brasilien) können Sie Melodraft auf der Startseite und in der App über Ko-fi unterstützen. Hier gibt es nur einen Link, der Ko-fi in einem neuen Tab öffnet: Von Ko-fi wird auf dieser Website und in der App nichts geladen. Die Zahlung läuft über Ko-fi und das Unternehmen, das sie abwickelt, PayPal oder Stripe, jeweils mit eigener Datenschutzerklärung. Diese Website und die App fragen Sie dafür nach nichts, sehen die Zahlung nicht und wissen nicht, wer gezahlt hat.',
        'Die für diese Website verantwortliche Person erhält von Ko-fi Ihre E-Mail-Adresse, den Namen, den Sie dort verwenden, den Betrag und die Nachricht, die Sie schreiben, und von PayPal oder Stripe, was diese zu einer Zahlung anzeigen, etwa Ihren rechtlichen Namen, Ihre E-Mail-Adresse, die Adresse der Karte und einen Teil ihrer Nummer. Der Name und, sofern Sie sie nicht als privat markieren, die Nachricht können auf der öffentlichen Ko-fi-Seite von Melodraft erscheinen. Nichts davon läuft über diese Website oder die App.',
        'Nur auf Portugiesisch (Brasilien) können Sie Melodraft auf der Startseite und in der App mit einem Pix unterstützen, der Sofortzahlung der brasilianischen Banken. Der Pix läuft über Ihre Bank: Hier gibt es nur einen fertigen Code zum Kopieren oder Scannen. Diese Website und die App fragen Sie dafür nach nichts, sehen die Zahlung nicht und wissen nicht, wer gezahlt hat.',
        'Wie bei jedem Pix erhält die für diese Website verantwortliche Person Ihren Namen und den Betrag und was die Bank sonst auf dem Beleg zeigt, etwa einen Teil Ihrer Steuernummer (CPF) und die Nachricht, die Sie schreiben. Nichts davon läuft über diese Website oder die App.',
      ],
      kofi: 'Datenschutzerklärung von Ko-fi',
    },
    delivery: {
      heading: 'Wie die Website zu Ihnen kommt',
      body: [
        'Cloudflare ist das Unternehmen, das diese Website, die App und ihren Konvertierungsdienst ausliefert. Dafür und zum Schutz vor Angriffen erhält es, was ein Browser an jede Website sendet: Ihre IP-Adresse, die Adresse, die Sie öffnen, und Angaben zum Browser. Das geschieht bei jedem Besuch.',
        'Auch Nachrichten an die Kontaktadresse auf dieser Seite laufen über Cloudflare, das sie an das Postfach der für diese Website verantwortlichen Person weiterleitet.',
      ],
      policy: 'Datenschutzerklärung von Cloudflare',
    },
    rest: {
      heading: 'Sonst nichts',
      body: [
        'Auf dieser Website gibt es keine Anmeldung, kein Formular und keine Werbung. Schriften und Bilder kommen von der Adresse dieser Website selbst.',
        'Die App arbeitet mit Ihren Partituren auf Ihrem eigenen Gerät: Sie werden von dort geöffnet und dort wieder gespeichert. In Google Drive oder OneDrive kommt eine Partitur nur, wenn Sie sie dort speichern. Die App sendet unserem Dienst eine Datei nur, wenn Sie eine konvertieren, und schickt uns die Datei und ihre Partitur zur Untersuchung nur, wenn Sie das nach der Antwort Schlecht wählen, oder nur die Datei, wenn Sie uns von einer Konvertierung ohne Partitur berichten, wie oben beschrieben.',
        'Die Vitrine unter vitrine.melodraft.com, in der Musikerinnen und Musiker ihr eigenes Profil veröffentlichen, ist ein eigener Dienst. Website und App verlinken nur dorthin und senden ihr nichts. Auf der Startseite können Sie Ihren Namen eingeben, um zu sehen, wie es aussähe: Er verlässt Ihren Browser nicht, und wenn Sie auf den Knopf drücken, öffnet sich die Vitrine mit dem schon ausgefüllten Namen. Gesendet wird er nur, wenn Sie dort veröffentlichen. Ein Konto gibt es nur dort und nur für alle, die etwas veröffentlichen; was gespeichert wird, steht auf ihrer eigenen Datenschutzseite.',
      ],
    },
    policy: 'Zur Cookie-Richtlinie',
    contact: {
      heading: 'Kontakt',
      body: 'Wer für diese Website verantwortlich ist und wohin Sie mit Fragen zum Datenschutz hier schreiben können:',
    },
  },
  cookies: {
    title: 'Cookie-Richtlinie | Melodraft',
    description: 'Jeder Cookie von Website und App: wer ihn setzt, wozu er dient und wie lange er bleibt. Wie Sie akzeptieren, ablehnen, Ihre Wahl ändern und löschen.',
    descriptionNone: 'Die Website von Melodraft setzt keine Cookies. Was die App in Ihrem Browser auf Ihrem eigenen Gerät speichert und wie Sie es löschen.',
    heading: 'Cookie-Richt\u00adlinie',
    lead: {
      analytics: 'Ein Cookie merkt sich Ihre Antwort. Die zwei von Google kommen nur, wenn Sie akzeptieren.',
      none: 'Diese Website setzt keine Cookies.',
    },
    facts: {
      cookies: 'Cookies',
      none: 'Keine',
      ours: 'Von uns',
      oursValue: '1, Ihre Antwort',
      google: 'Von Google',
      googleValue: '2, nur mit Ja',
      ads: 'Für Werbung',
      updated: 'Stand',
    },
    choice: {
      heading: 'Ihre Wahl',
      body: [
        'Bei Ihrem ersten Besuch fragt ein Hinweis. Vor Ihrer Antwort setzen weder diese Website noch die App noch die Vitrine Cookies von Google Analytics oder laden etwas von dort, in keinem Land. „Akzeptieren“ und „Ablehnen“ sind gleich groß, je ein Klick, und alles funktioniert in beiden Fällen gleich.',
        'Sie können Ihre Wahl jederzeit ändern, hier oder mit „Cookie-Einstellungen“ am Fuß jeder Seite und der Startseite der App. Wer nach dem Akzeptieren ablehnt, stoppt Google Analytics sofort und löscht dessen zwei Cookies.',
      ],
    },
    list: {
      heading: 'Die Cookies',
      by: 'Gesetzt von',
      lasts: 'Dauer',
      ours: 'Melodraft',
      google: 'Google Analytics',
      consent: {
        purpose: 'Merkt sich Ihre Antwort auf den Hinweis, damit nicht bei jedem Besuch gefragt wird. Darin steht nur „granted“ (akzeptiert) oder „denied“ (abgelehnt), nichts, was Sie identifiziert.',
        lasts: '1 Jahr ab Ihrem letzten Besuch',
      },
      ga: {
        purpose: 'Eine Zufallszahl, die Besuche aus demselben Browser unterscheidet. Nur wenn Sie akzeptieren.',
        lasts: '2 Jahre ab Ihrem letzten Besuch',
      },
      session: {
        purpose: 'Speichert den Stand des Besuchs, damit dessen Seiten zusammen gezählt werden. Nur wenn Sie akzeptieren.',
        lasts: '2 Jahre ab Ihrem letzten Besuch',
      },
      after: [
        'Alle drei gelten für melodraft.com und die Adressen darunter; deshalb dienen sie auch der App unter app.melodraft.com und der Vitrine unter vitrine.melodraft.com: eine Antwort für alle drei. Die App verwendet dieselben drei nach denselben Regeln und zählt damit auch, welche ihrer Funktionen genutzt werden, nie den Inhalt Ihrer Partituren. Auch die Vitrine verwendet die drei; ihre anderen Cookies, für alle, die einen Stern geben, etwas melden oder ein Konto haben, stehen auf ihrer eigenen Datenschutzseite.',
        'Ihr Browser kann diese Zeiten verkürzen: Chrome behält keinen Cookie länger als 400 Tage, und Safari kann sie nach 7 Tagen Nutzung ohne Besuch löschen.',
      ],
      privacy: 'Was Google Analytics erfasst',
    },
    stored: {
      heading: 'Gespeichert, aber kein Cookie',
      body: 'Im lokalen Speicher Ihres Browsers können zwei Dinge liegen: eine Kopie Ihrer Antwort und die Sprache, die Sie selbst wählen. Dort kann nur die Adresse dieser Website sie lesen, und sie werden nirgendwohin gesendet.',
      answer: {
        purpose: 'Eine Kopie Ihrer Antwort, falls der Cookie fehlt. Der Name stammt aus der Zeit, als Melodraft noch Notavia hieß.',
        lasts: 'Bis Sie oder Ihr Browser sie löschen',
      },
      language: {
        purpose: 'Die Sprache, die Sie selbst im Menü oder unten auf der Seite gewählt haben, damit sich die Startseite beim nächsten Mal in ihr öffnet. Nur vorhanden, wenn Sie eine wählen.',
        lasts: 'Bis Sie oder Ihr Browser sie löschen',
      },
    },
    none: {
      heading: 'Keine Cookies',
      body: [
        'Diese Website setzt keine Cookies und lädt keine Analysewerkzeuge; es gibt also nichts zu akzeptieren oder abzulehnen. Den lokalen Speicher Ihres Browsers nutzt sie nur für eines: Wählen Sie die Sprache selbst, im Menü oder unten auf der Seite, legt sie sie dort unter dem Namen melodraft-language ab, damit sich die Startseite beim nächsten Mal in ihr öffnet. Nur die Adresse dieser Website kann sie lesen, sie wird nirgendwohin gesendet und bleibt, bis Sie oder Ihr Browser sie löschen.',
      ],
      privacy: 'Zur Datenschutzseite',
    },
    app: {
      heading: 'Was die App speichert',
      body: 'Die App öffnet sich unter app.melodraft.com. Wenn Sie akzeptieren, zählt sie mit Google Analytics Besuche und welche ihrer Funktionen genutzt werden (eine neue Partitur, das Format einer geöffneten oder exportierten Partitur, Abspielen, ein Plugin, die Seite zum Unterstützen, der kopierte Pix-Code, der geöffnete Link zu Ko-fi, die geöffnete Vitrine, die Konvertierung einer Datei, wie sie ausging und das Gut oder Schlecht dazu); wenn Sie ablehnen, wird Google Analytics nicht geladen. In beiden Fällen wird von Ihren Partituren nichts an Google Analytics gesendet. Wenn Sie Google Drive oder OneDrive wählen, lädt die App, was dieser Dienst braucht, und die Partituren, die Sie dort speichern, gehen direkt in Ihr Konto; die Anmeldefenster der beiden können eigene Cookies verwenden. Convert file sendet die Datei, die Sie wählen, und die unten beschriebene Zahl des Tages an den Konvertierungsdienst von Melodraft, der die Datei nach der Konvertierung löscht. Wenn Sie das Ergebnis mit Schlecht bewerten oder uns sagen möchten, warum es keines gab, kann die App auch Ihre Rückmeldung senden und, nur wenn Sie das wählen, die Datei und die Partitur, falls es eine gibt: Mehr dazu auf der Datenschutzseite. Für ihre Arbeit speichert die App Folgendes in Ihrem Browser auf Ihrem Gerät und sendet außer dieser Zahl und dem, was Sie in Google Drive oder OneDrive speichern, nichts davon irgendwohin:',
      items: [
        'Die letzten 10 Partituren, die Sie geöffnet oder gespeichert haben, und die von der alten Adresse der App mitgebrachten: eine Kopie jeder Datei und ein kleines Bild der ersten Seite.',
        'Eine Kopie einer Partitur mit nicht gespeicherten Änderungen, alle 5 Minuten, sofern Sie das nicht in den Einstellungen ändern. Sie verschwindet, wenn Sie die Partitur speichern oder schließen.',
        'Zu einer Partitur aus Google Drive oder OneDrive, zusammen mit diesen Kopien: in welchem der beiden sie liegt, und ihre Kennung, ihr Name, ihre Version und ihr Datum dort, damit Speichern in dieselbe Datei schreibt.',
        'Welchen der beiden Dienste Sie nutzen (leve.cloud), bis Sie ihn abschalten. Ihr Passwort wird nie gespeichert.',
        'Die Erlaubnis, diesen Dienst zu nutzen, nur in dem Tab, in dem Sie sie gegeben haben, und nur an ihn gesendet: bis Sie den Tab schließen oder den Dienst abschalten, und höchstens etwa 1 Stunde für Google Drive oder 24 Stunden für OneDrive. Im selben Tab auch, welche Partitur von dort geöffnet war, um sie beim Neuladen der Seite wieder zu öffnen.',
        'Ihre Einstellungen, Tastenkürzel, Paletten und Arbeitsbereiche.',
        'Die Plugins, die Sie installieren, und den Zugriff, den Sie auf Dateien und Ordner Ihres Computers geben.',
        'Die Klänge, damit sie nicht erneut heruntergeladen werden.',
        'In Chrome und Edge auf einem Computer den Konverter für Fotos und PDFs, wenn er heruntergeladen wurde, um dort eines zu konvertieren, damit er nicht erneut heruntergeladen wird.',
        'Eine ausgeloste Zahl, jeden Tag durch eine andere ersetzt, die entsteht, wenn Sie eine Datei konvertieren. Sie geht mit der Datei an den Konvertierungsdienst, nur um zu begrenzen, wie viele Konvertierungen jedes Gerät am Tag macht.',
        'Dass Sie den Streifen zum Unterstützen von Melodraft geschlossen haben, damit er nicht wiederkommt, und den Tag, an dem Sie dieselbe Bitte nach einer Konvertierung auf später verschoben haben, damit sie 90 Tage lang nicht erscheint.',
        'Der Tag, an dem die Einladung zur Vitrine nach einem Export erschien, damit sie 90 Tage lang nicht wiederkommt.',
      ],
      after: 'Alles bleibt, bis Sie oder Ihr Browser es löschen: Safari kann es nach 7 Tagen Nutzung ohne Besuch entfernen. Bewahren Sie wichtige Partituren als Dateien auf Ihrem Gerät auf. „Zuletzt geöffnete Dateien löschen“ im Menü „Datei“ der App entfernt die letzten Partituren. Der nächste Abschnitt erklärt, wie Sie alles löschen.',
    },
    remove: {
      heading: 'So löschen Sie alles',
      how: 'Jeder Browser zeigt, was jede Website speichert, und lässt es Sie löschen. Suchen Sie melodraft.com:',
      routes: [
        'Chrome am Computer: Geben Sie chrome://settings/content/all in die Adressleiste ein.',
        'Safari auf dem iPhone: Einstellungen › Apps › Safari › Erweitert › Website-Daten.',
        'Firefox am Computer: Geben Sie about:preferences#privacy in die Adressleiste ein und suchen Sie den Teil zu Cookies.',
        'Andere Browser: die Datenschutzeinstellungen.',
      ],
      again: 'Wenn Sie die Daten von melodraft.com gelöscht haben, fragt der Hinweis beim nächsten Besuch wieder.',
      app: 'Achtung: Manche Browser zeigen die Website und die App zusammen unter melodraft.com. Wer die Daten der App löscht, löscht auch die letzten Partituren und die Kopien, die sie speichert. Speichern Sie Ihre Partituren vorher als Dateien auf Ihrem Gerät.',
    },
    rights: {
      heading: 'Ihre Rechte',
      body: [
        'Google Analytics läuft auf dieser Website und in der App nur mit Ihrer Einwilligung. Sie können sie jederzeit widerrufen, so einfach, wie Sie sie gegeben haben. Das löscht nicht, was schon gezählt wurde. Die mit dem Cookie verknüpften Daten löscht Google Analytics von selbst, spätestens 15 Monate nach Ihrem letzten Besuch; nur die Summen bleiben.',
        'Gesetze wie die DSGVO in der Europäischen Union und die LGPD in Brasilien erlauben Ihnen zu fragen, welche Daten es über Sie gibt, und sie berichtigen oder löschen zu lassen. Diese Website weiß nicht, wer Sie sind: Um Ihre Besuche in Google Analytics zu finden, brauchen wir die Zahl aus Ihrem Cookie _ga; schreiben Sie sie in Ihre Nachricht. Sie können sich auch bei der Datenschutzbehörde Ihres Landes beschweren.',
      ],
    },
    contact: 'Wer für diese Website verantwortlich ist und wohin Sie zu Cookies oder Ihren Daten schreiben können:',
  },
  notFound: {
    title: 'Seite nicht gefunden | Melodraft',
    description: 'Unter dieser Adresse gibt es auf der Melodraft-Website keine Seite. Zurück zur Startseite, oder die App öffnen.',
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
      homeDetail: 'Was Melodraft ist und was es kann.',
      appDetail: 'Das Notensatzprogramm selbst, kostenlos und ohne Anmeldung.',
    },
  },
  consent: {
    label: 'Cookies',
    heading: 'Diesen Besuch zählen?',
    body: 'Wenn Sie akzeptieren, setzt Google Analytics Cookies, um Besuche dieser Website, der App und der Vitrine, gelesene Seiten, Klicks, die die App oder die Vitrine öffnen, und die in der App genutzten Funktionen zu zählen. Wenn Sie ablehnen, wird Google Analytics nicht geladen.',
    accept: 'Akzeptieren',
    decline: 'Ablehnen',
    settings: 'Cookie-Einstellungen',
    status: 'Ihre Wahl in diesem Browser:',
    granted: 'akzeptiert',
    denied: 'abgelehnt',
    none: 'noch nicht getroffen',
    change: 'Wahl ändern',
  },
  footer: {
    follow: 'Melodraft folgen',
    free: 'Melodraft ist kostenlos und quelloffen. Es gibt keine Anmeldung und kein Bezahlangebot.',
    origin:
      'Melodraft ist aus dem Quellcode von MuseScore Studio 4.7.6 gebaut, der unter der GPL-3.0 lizenziert ist. Auch Melodraft steht unter der GPL-3.0.',
    affiliation: 'Melodraft ist ein unabhängiges Projekt. Es ist weder mit Muse Group verbunden noch von Muse Group unterstützt.',
    trademark: 'MuseScore ist eine Marke von MuseScore Limited und wird hier nur genannt, um zu sagen, woher Melodraft kommt.',
    source: 'Vollständiger Quellcode',
    license: 'GNU General Public License v3.0 (auf Englisch)',
  },
} satisfies Dict;
