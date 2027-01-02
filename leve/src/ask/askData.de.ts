// "What do you want to do?" (item L48) in German: downloaded only by who uses the app in German, with a small model of its
// own (../models/ask-small-de.bin), so nothing here changes an answer in another language. The functions, their places and
// their items are askData.ts's; here are the German names, explanations and phrases of each one. The names of the menus
// come from the menus themselves (locales/de.data.ts); the others are checked against the app by tests/unit/leveAskPlaces.
import type { AskOther } from './askCatalog';

/** id@what it does (or, for what the app does not do, why)@phrases */
const SAYS = `
fingering-text@Schreibt neben die Note die Nummer des Fingers, der sie spielt.@Fingersatz;Fingersätze;Fingernummern;Finger;welcher Finger;mit welchem Finger spielen;Fingersatz eintragen;Finger nummerieren;Fingerhaltung;Finger der rechten Hand;Finger der linken Hand;Daumen;Zeigefinger;Mittelfinger;Ringfinger;kleiner Finger;Zahl über der Note;1 2 3 4 5
sticking-text@Zeigt, welche Hand jeden Schlag spielt: R oder L.@Sticking;Handsatz;welche Hand schlägt;Hand mit dem Schlägel;Schlägel;rechts oder links am Schlagzeug
nashville-number-text@Schreibt den Akkord als Nummer seiner Stufe, wie in Nashville üblich.@Nashville Nummer;Akkord als Zahl;Akkorde in Zahlen;Nashville
roman-numeral-text@Schreibt die Harmonieanalyse in römischen Zahlen.@römische Zahlen;Harmonieanalyse;Stufe des Akkords;Stufenanalyse;Stufentheorie
figured-bass@Schreibt die Ziffern des Generalbasses.@Generalbass;bezifferter Bass;Basso continuo;Ziffern unter dem Bass
chord-text@Schreibt den Namen des Akkords (C, Am, G7) über die Notenzeile.@Akkorde;Akkord;Akkordsymbole;Name des Akkords;Akkord über der Note;Gitarrenakkorde;Akkordbezeichnung;Akkorde über den Noten;Harmonien;Noten mit Akkorden;Dm;das Em fehlt
add-fretboard-diagram@Setzt das Griffbild der Gitarre mit den Fingern des Akkords ein.@Griffbild;Griffbilder;Akkorddiagramm;Griffdiagramm;Griffbrett;Gitarrengriff;Akkordgriff;Pünktchen auf dem Griffbrett;Griffbild zum Lernen;Zeichnung der Griffe
realize-chord-symbols@Macht aus den Akkordsymbolen Noten in der Notenzeile.@Akkorde ausschreiben;Akkordsymbole in Noten;Akkorde in Noten umwandeln;Begleitung aus Akkorden
lyrics@Schreibt den Liedtext, Silbe für Silbe, unter die Noten.@Liedtext;Text des Liedes;Text unter den Noten;Silben;Text zum Singen;Gesangstext;Strophe;Lyrics;Songtext
copy-lyrics-to-clipboard@Kopiert den ganzen Liedtext, um ihn woanders einzufügen.@Liedtext kopieren;Text des Liedes herausholen
title-text@Schreibt den Namen des Stücks oben auf die Seite.@Titel;Name des Liedes;Name des Stücks;Name der Partitur;Titel eingeben;Überschrift
subtitle-text@Schreibt eine zweite, kleinere Zeile unter den Titel.@Untertitel;zweite Zeile unter dem Titel
composer-text@Schreibt, wer die Musik komponiert hat.@Komponist;Autor der Musik;wer hat es komponiert;Name des Komponisten;Arrangeur;Bearbeiter;Arrangement;Arrangement von
poet-text@Schreibt, wer den Text gemacht hat.@Textdichter;Texter;Dichter;Autor des Textes;wer hat den Text geschrieben
staff-text@Schreibt einen freien Text an die Notenzeile eines Instruments.@freier Text;Text schreiben;Kommentar in den Noten;Anmerkung;Bemerkung;Hinweis für den Musiker;Notiz
system-text@Schreibt einen Text, der für alle Instrumente gilt.@Systemtext;Text für alle Instrumente
expression-text@Schreibt den Charakter der Musik: dolce, con anima, legato.@Ausdruckstext;Ausdruck;dolce;Charakter der Musik
rehearsalmark-text@Setzt Buchstaben oder Nummern, die die Abschnitte für die Probe markieren.@Übungsmarke;Übungsmarken;Probenbuchstabe;Probenbuchstaben;Studierzeichen;Studierziffer;Teile des Liedes markieren;Teil A und Teil B;Refrain
add-dynamic@Sagt, ob die Note laut oder leise klingt: p, mf, f, sfz. Auch in Paletten > Dynamikbezeichnungen.@Dynamik;Dynamikzeichen;laut und leise;lauter;leiser;leise spielen;laut spielen;Lautstärke der Note;Intensität;sforzando;forte;piano;zart spielen;ganz sanft
instrument-change-text@Wechselt das Instrument mitten in der Notenzeile.@Instrument mittendrin wechseln;Musiker wechselt das Instrument;Instrumentenwechsel in derselben Zeile
part-text@Schreibt den Namen der Stimme oben auf die Seite.@Name der Stimme;Name des Instruments oben
tempo@Schreibt die Geschwindigkeit der Musik: Allegro oder Viertel gleich 120.@Tempo;Geschwindigkeit der Musik;bpm;schneller;langsamer;Musik schneller machen;Allegro;Viertel gleich 120;Tempoangabe;Tempo des Stücks;Metronomangabe;72 Schläge pro Minute;Schläge
add-slur@Verbindet verschiedene Noten, die auf einem Atem oder einem Bogenstrich gespielt werden.@Bindebogen;Legatobogen;Phrasierungsbogen;Noten binden;Bogen über den Noten;legato;Phrase;zwei Noten verbinden;gebunden;ohne Absetzen;in einem Zug;ohne zu atmen singen
add-hairpin@Setzt das Zeichen für immer lauter.@Crescendo;allmählich lauter;immer lauter;lauter werden;Gabel nach außen;von leise zu laut;von piano zu forte;anschwellen;Zeichen zum Lauterwerden
add-hairpin-reverse@Setzt das Zeichen für immer leiser.@Diminuendo;Decrescendo;allmählich leiser;immer leiser;leiser werden;Gabel, die sich schließt;von laut zu leise;von forte zu piano;abschwellen
add-8va@Sagt, dass die Stelle eine Oktave höher klingt als geschrieben.@8va;Oktave höher;eine Oktave höher spielen;Oktavlinie nach oben
add-8vb@Sagt, dass die Stelle eine Oktave tiefer klingt als geschrieben.@8vb;Oktave tiefer;eine Oktave tiefer spielen;Oktavlinie nach unten
add-noteline@Verbindet zwei Noten mit einer geraden Linie.@Linie zwischen zwei Noten;gerade Linie von Note zu Note;verankerte Linie
note-input@Schaltet das Schreiben ein: Jeder Buchstabe oder Klick wird eine Note.@Noten schreiben;Noten eingeben;Note hinzufügen;Noten hinzufügen;anfangen zu schreiben;Noten setzen;Eingabemodus;Stift
triplet@Setzt drei Noten in die Zeit von zwei.@Triolen;drei Noten in der Zeit von zwei;drei Noten auf einen Schlag;Achteltriole;drei Achtel mit einer 3;Dreierklammer;drei schnelle Noten;Klammer mit der Drei;in Triolen umwandeln
append-measures@Fügt am Ende so viele Takte hinzu, wie Sie wollen.@Takte hinzufügen;mehr Takte;Partitur verlängern;mehr Platz;ein Takt am Ende;noch ein Takt;Takte am Ende einfügen;Takte anhängen;den Refrain verlängern;das Stück verlängern
split-measure@Teilt einen Takt an der gewählten Note in zwei.@Takt teilen;Takt trennen;Takt aufspalten;aus einem Takt zwei machen
join-measures@Macht aus den gewählten Takten einen einzigen.@Takte verbinden;Takte zusammenfügen;Takte vereinigen
del-empty-measures@Entfernt die leeren Takte, die am Ende übrig sind.@leere Takte löschen;leere Takte entfernen;überflüssige leere Takte;Takte am Ende löschen
time-delete@Löscht die Stelle mitsamt den Takten und schließt die Lücke.@Takt löschen;Takt entfernen;Takte löschen;Takte entfernen;Bereich entfernen;einen Takt herausnehmen;einen Takt wegwerfen;Takt in den Müll
transpose@Setzt das ganze Stück oder eine Stelle in eine andere Tonart.@transponieren;Transposition;Tonart ändern;Tonart wechseln;andere Tonart;Tonlage ändern;höher setzen;tiefer setzen;einen Halbton höher;einen Ton höher;von C-Dur nach D-Dur;Geigennoten für Klarinette;ich spiele ein anderes Instrument
explode@Verteilt Akkorde, eine Note für jedes Instrument.@verteilen;Stimmen des Akkords trennen;Akkord aufteilen;Akkord auf die Instrumente verteilen;Sopran und Alt trennen;jede Stimme in eine eigene Zeile;Noten auseinandernehmen;Noten auf Zeilen verteilen
implode@Fasst mehrere Notenzeilen in einer zusammen.@sammeln;Notenzeilen zusammenfassen;auf eine Zeile reduzieren;Zeilen zusammenlegen;Klavierauszug;kompakte Partitur
reset-groupings@Ordnet die Achtel wieder so, wie es zum Takt passt.@Rhythmen umgruppieren;Achtel ordnen;Achtel gruppieren;Gruppierung korrigieren
edit-style@Ändert das Aussehen der Partitur: Schrift, Abstände, Taktzahlen.@Stil;Aussehen der Partitur;Abstand zwischen den Notenzeilen;Abstand zwischen den Systemen
page-settings@Ändert Papierformat, Ränder und Größe der Notenzeilen.@Seitenformat;Seitengröße;A4;Ränder;Querformat;Seite quer;Noten vergrößern;größere Noten;Notenzeile größer;Blattgröße;Papier;Seitenrand;der Rand ist zu schmal;Platz am Rand;größere Schrift
measures-per-system@Legt fest, wie viele Takte in jede Zeile passen.@Takte pro System;Takte pro Zeile;vier Takte pro Zeile;Anzahl der Takte pro Zeile;Zeilenumbrüche anpassen;Umbrüche anpassen
insert-textframe@Setzt einen Textblock zwischen die Notenzeilen.@Textrahmen;Textblock;Textfeld;Absatz;Erklärung der Übung
file-new@Beginnt eine leere Partitur oder eine nach Vorlage.@neu;neue Partitur;von null anfangen;leere Partitur;Partitur erstellen;Vorlage;neue Noten;Noten für zwei Instrumente;wie fange ich an;womit fange ich an;Ihre erste Partitur;meine erste Partitur;erste Schritte
file-open@Öffnet eine Partitur, die auf Ihrem Gerät gespeichert ist.@öffnen;Datei öffnen;Partitur öffnen;musicxml öffnen;midi öffnen
file-save@Speichert die Partitur in derselben Datei: auf Ihrem Gerät oder, wenn sie schon dort liegt, in Google Drive oder OneDrive.@speichern;sichern;Datei speichern;Partitur speichern;meine Arbeit nicht verlieren
file-save-as@Speichert die Partitur unter einem anderen Namen oder in einem anderen Ordner. Liegt sie in Google Drive oder OneDrive, wird gefragt, wohin.@speichern unter;unter anderem Namen speichern;Dateinamen ändern;Datei umbenennen
file-save-to-cloud@Speichert die Partitur in Ihrem eigenen Google Drive oder OneDrive, in einem Ordner namens Melodraft. Danach schreibt jeder Klick auf Speichern in dieselbe Datei.@in der Cloud speichern;Cloud;Google Drive;OneDrive;One Drive;in Google Drive speichern;in OneDrive speichern;im Internet speichern;online sichern;synchronisieren
file-save-a-copy@Speichert eine Kopie und lässt das Original, wie es ist.@Kopie speichern;Partitur duplizieren;Kopie der Datei
file-export@Erzeugt PDF, Bild, MP3, MIDI, MusicXML oder Video.@exportieren;als pdf speichern;pdf machen;pdf erstellen;mp3;Audiodatei;Partitur herunterladen;Bild der Partitur;png;als midi exportieren;musicxml;Video der Partitur;in ein Bild umwandeln
file-convert-to-score@Liest ein Foto, ein PDF, eine Aufnahme oder den Ton eines Videos und schreibt die Noten, samt gedrucktem Liedtext. Die Seiten des PDF und die Instrumente der Aufnahme lassen sich auswählen. Kann sich bei einigen Noten irren.@Datei umwandeln;Foto der Noten;Foto in Noten;pdf in Noten;Audio in Noten;Noten scannen;digitalisieren;Aufnahme transkribieren;vom Papier in den Computer;PDF bearbeitbar machen;bearbeitbar machen;langes PDF umwandeln;PDF mit vielen Seiten;Seiten des PDF auswählen;Instrumente der Aufnahme auswählen;welche Instrumente in der Aufnahme spielen;mp3 in Noten;Video umwandeln;Video in Noten;mp4 in Noten;Video transkribieren;Noten aus einem Video holen;ich habe ein Video und will die Noten;mp4 öffnen;Video öffnen;webm;m4a in Noten;m4a umwandeln;m4a öffnen;aac in Noten;Sprachmemo in Noten;Handyaufnahme in Noten
print@Druckt die Partitur.@drucken;Drucker;ausdrucken;auf Papier bringen;Druck
parts@Zeigt oder erzeugt das Blatt für jedes Instrument.@Auszüge;Einzelstimmen;Stimmen;Stimmenauszug;Noten für jedes Instrument;nach Instrumenten trennen;Blatt für jeden Musiker;Orchesterstimmen;eine Seite für jeden Musiker;ein Blatt für mich, eins fürs Klavier;Stimmen herausziehen
project-properties@Bewahrt die Angaben zum Werk: Titel, Autor, Rechte.@Projekteigenschaften;Urheberrecht;Copyright;Angaben zum Werk;Informationen zur Partitur
action://notation/undo@Nimmt die letzte Änderung zurück.@rückgängig;rückgängig machen;einen Schritt zurück;ich habe mich vertan;Strg Z;zurücknehmen
action://notation/redo@Macht wieder, was Sie rückgängig gemacht haben.@wiederherstellen;Rückgängiges wiederholen;Strg Y
action://notation/cut@Nimmt die Stelle heraus und merkt sie sich zum Einfügen.@ausschneiden;Stelle verschieben;ausschneiden und einfügen
action://notation/copy@Kopiert die gewählte Stelle.@kopieren;Stelle kopieren;Takt kopieren;eine Stelle woanders wiederholen;eine Stelle noch mal verwenden
action://notation/paste@Fügt ein, was Sie kopiert haben.@einfügen;Stelle einfügen;Kopiertes einfügen
action://notation/delete@Löscht, was ausgewählt ist.@entfernen;löschen;wegnehmen;Note löschen;Note entfernen;radieren;wegmachen
notation-select-all@Wählt die ganze Partitur aus.@alles auswählen;alles markieren;die ganze Partitur
find@Geht direkt zu einem Takt, einer Seite oder einer Übungsmarke.@finden;suchen;gehe zu;zum Takt gehen;zur Seite gehen;Takt suchen
preference-dialog@Ändert, wie die App arbeitet: Sprache, Farben, Tastenkürzel.@Einstellungen;Konfiguration;Optionen;Voreinstellungen
fullscreen@Nutzt den ganzen Bildschirm des Geräts.@Vollbild;ganzer Bildschirm
toggle-mixer@Regelt Lautstärke und Klang jedes Instruments.@Mischpult;Mixer;Lautstärke der Instrumente;Instrument leiser;Instrument stummschalten;stumm;Instrument lauter;Gitarre lauter;Klavier leiser;Klang ändern;ein Instrument ausschalten
toggle-piano-keyboard@Öffnet eine Klaviatur zum Spielen und Schreiben von Noten.@Klaviatur;Klaviertasten;Klavier auf dem Bildschirm;Klavier anzeigen;Klavier öffnen
toggle-instruments@Zeigt die Instrumente: hinzufügen, ausblenden, umordnen.@Layout;Instrument hinzufügen;anderes Instrument;Instrument entfernen;noch eine Notenzeile;Flöte hinzufügen;Geige hinzufügen;Reihenfolge der Instrumente;ohne Schlagzeug;Schlagzeug entfernen;nur Gesang und Klavier;Tuba hinzufügen;Instrument einbauen
toggle-palettes@Öffnet die Paletten: Schlüssel, Tonarten, Taktstriche, Zeichen.@Paletten;Symbole;Musikzeichen;wo sind die Symbole;Notensymbole
inspector@Zeigt und ändert die Einzelheiten dessen, was ausgewählt ist.@Eigenschaften;Einzelheiten der Note;Inspektor
toggle-braille-panel@Zeigt die Partitur in Brailleschrift.@Braille;Blindenschrift;Noten für Blinde;Sehbehinderte
toggle-undo-history-panel@Listet alles auf, was Sie gemacht haben, um zu jedem Punkt zurückzugehen.@Verlauf;sehen, was ich gemacht habe;mehrere Schritte zurück
toggle-selection-filter@Bestimmt, was in die Auswahl kommt: nur Noten, nur Liedtext.@Auswahlfilter;nur Noten auswählen
manage-plugins@Aktiviert und öffnet die Plug-Ins der App.@Plugins;Erweiterungen;Plug-Ins verwalten;Zusatzmodule
online-handbook@Öffnet das Handbuch im Internet.@Handbuch;Online-Handbuch;Bedienungsanleitung;Dokumentation;Anleitung;Tutorial;Einführung;Bedienung lernen;Kurs;bring mir bei, wie man es benutzt
p-clave@Ändert den Schlüssel: Violin-, Bass-, Altschlüssel.@Schlüssel;Notenschlüssel;Bassschlüssel;Violinschlüssel;Altschlüssel;Schlüssel ändern;Schlüssel wechseln;C-Schlüssel;F-Schlüssel;G-Schlüssel
p-armadura@Setzt die Kreuze oder b an den Anfang der Notenzeile.@Vorzeichnung;Tonart;Tonartvorzeichen;Generalvorzeichen;Vorzeichen am Anfang;Kreuze am Zeilenanfang;Be am Zeilenanfang;die Vorzeichen nur einmal setzen;vier b;drei Kreuze;das Lied hat zwei b
p-formula@Ändert die Taktart: 4/4, 3/4, 6/8.@Taktart;Taktangabe;Taktart ändern;Dreivierteltakt;3 4;6 8;Walzertakt;Viervierteltakt;Sechsachteltakt;der Bruch am Anfang;Walzer im Dreiertakt
p-repeticao@Setzt Wiederholungszeichen, D.C., Coda und die Klammern 1 und 2.@Wiederholung;eine Stelle wiederholen;Wiederholungszeichen;erstes und zweites Mal;Klammer 1 und 2;Voltenklammer;Coda;da capo;Segno;Sprung;zurück zum Anfang;Strich mit zwei Punkten;Haus 1 und Haus 2;zwei Schlüsse;verschiedene Schlüsse;Striche mit Pünktchen;dal segno;vorigen Takt wiederholen
p-barra@Ändert den Taktstrich: Doppelstrich, Schlussstrich, Wiederholung.@Taktstrich;Doppelstrich;Schlussstrich;dicker Strich am Ende
p-artic@Setzt Staccato, Akzent, Tenuto, Marcato und die Strichzeichen. Die ersten vier stehen auch in der Notenleiste.@Artikulation;Staccato;Punkt über der Note;Akzent;Tenuto;Marcato;Staccatissimo;Aufstrich;Abstrich;Bogenstriche;Betonung;kurze Noten;Noten kurz klingen lassen
b-sustenido@Erhöht die Note um einen Halbton.@Kreuz setzen;ein Kreuz vor die Note;Note erhöhen
b-bemol@Erniedrigt die Note um einen Halbton.@b setzen;ein b vor die Note;Note erniedrigen
b-pausa@Schreibt eine Pause.@Pause;Pausen;Viertelpause;Achtelpause;Pause einfügen;Stille
b-ponto@Verlängert die Note um die Hälfte ihres Werts.@Punktierung;punktierte Note;punktierte Viertel;Punkt neben der Note;Verlängerungspunkt
b-prolongar@Macht aus zwei gleichen Noten eine längere.@Haltebogen;Überbindung;zwei gleiche Noten verbinden;Note verlängern;Note in den nächsten Takt halten;überbunden;durchgehender Klang;Note nicht neu anschlagen
b-tocar@Spielt die Partitur ab.@Wiedergabe;abspielen;anhören;Partitur hören;Play;Musik starten;vorspielen
b-metronomo@Schaltet beim Abspielen den Klick der Zählzeiten ein.@Metronom;Klick der Zählzeiten;Puls angeben;Takt schlagen;Ticktack;im Takt bleiben;nicht rauskommen
x-junto@Zwei Personen können nicht gleichzeitig an derselben Partitur arbeiten.@mit einem Freund übers Internet arbeiten;gemeinsam bearbeiten;zusammenarbeiten;zu zweit gleichzeitig;in Echtzeit mit anderen
x-enviar@Melodraft verschickt keine Nachrichten. Sie exportieren die Datei und senden sie mit Ihrer eigenen App.@per WhatsApp senden;WhatsApp;per E-Mail schicken;jemandem schicken;teilen;Link teilen;veröffentlichen
x-compor@Melodraft komponiert nicht. Es schreibt, spielt und druckt die Musik, die Sie machen.@komponiere mir ein Lied;schreib mir ein Lied;Musik automatisch erzeugen;eine Melodie erfinden;automatisches Arrangement;automatische Musik
x-gravar@Melodraft nimmt nicht über das Mikrofon auf. Noten geben Sie mit Maus, Finger oder Keyboard ein, und eine fertige Aufnahme können Sie umwandeln, etwa die vom Rekorder Ihres Handys.@meine Stimme aufnehmen;Ton aufnehmen;mich beim Spielen aufnehmen;Audio aufnehmen;Mikrofon;aufnehmen
x-vst@Der Browser öffnet weder VST-Instrumente noch fremde Klangbibliotheken.@vst;vsti;Soundfont;Klänge installieren;Klangbibliothek;Kontakt;sf2;andere Soundfont benutzen
x-link@Es gibt keine Stelle, um den Link eines Videos einzufügen. Liegt das Video auf Ihrem Gerät, können Sie es umwandeln; in Chrome oder Edge am Computer können Sie den Ton des Tabs aufnehmen.@YouTube-Link;YouTube;Link des Videos einfügen;Spotify
x-conta@Der Editor hat weder Konto noch Passwort. Nur wer in der Vitrine veröffentlicht, legt eines an.@Konto erstellen;einloggen;anmelden;in mein Konto;Passwort;registrieren;Registrierung;Passwort vergessen
menu-file-open@Zeigt die Partituren, die Sie zuletzt geöffnet haben.@zuletzt geöffnet;letzte Partituren;zuletzt verwendete Dateien;frühere Partituren
file-close@Schließt die geöffnete Partitur.@schließen;Partitur schließen;Datei schließen;Tab schließen;zumachen
file-save-selection@Speichert nur die gewählte Stelle in eine neue Datei.@Auswahl speichern;nur eine Stelle speichern;ein Stück der Partitur speichern;nur einen Teil speichern
quit@Schließt alles und geht zurück zum Start.@beenden;Programm beenden;alles schließen;Schluss machen
a-nuvem-abrir@Öffnet eine Partitur aus Ihrem Google Drive oder OneDrive, auch eine, die Sie auf einem anderen Gerät gespeichert haben. Dieselben Tabs sind auf der Startseite neben den zuletzt geöffneten.@aus Google Drive öffnen;aus OneDrive öffnen;eine Partitur aus der Cloud öffnen;von einem anderen Computer;auf einem anderen Computer;auf einem anderen Gerät weiterarbeiten;in Google Drive suchen
a-nuvem-como@Sagt, was Melodraft in Ihrem Konto sieht, wo die Datei liegt und wann gespeichert wird, mit der Schaltfläche zum Abschalten. Auch im Pfeil neben Speichern.@Google Drive abschalten;OneDrive abschalten;Google Drive trennen;mein Google-Konto trennen;Erlaubnis entfernen;wo ist meine Datei;wo wird meine Partitur gespeichert;sieht Melodraft meine Dateien;Datenschutz
g-colar@Fügt die Stelle mit Noten halber oder doppelter Länge ein.@mit halber Länge einfügen;mit doppelter Länge einfügen;schneller einfügen;langsamer einfügen
notation-swap@Tauscht die gewählte Stelle gegen das Kopierte und merkt sich, was herauskommt.@mit Zwischenablage tauschen;gegen das Kopierte tauschen;zwei Stellen tauschen
g-selecionar@Wählt auf einmal alles Ähnliche aus oder einen ganzen Abschnitt.@Ähnliche auswählen;Gleiche auswählen;Abschnitt auswählen;alles Gleiche markieren;mehr auswählen
masterpalette@Öffnet die Liste aller Musiksymbole.@Gesamtpalette;alle Symbole;Liste der Symbole;Musiksymbole;seltenes Symbol
toggle-navigator@Zeigt die Seiten im Kleinen, um sich in der Partitur zu bewegen.@Navigator;Miniaturen der Seiten;kleine Seiten;Übersicht
toggle-timeline@Zeigt das ganze Stück in einem Raster: Takte, Tonarten und Tempi.@Zeitleiste;Zeitachse;Raster der Takte;Plan des Stücks;Form sehen;Aufbau des Stücks
toggle-percussion-panel@Öffnet die Schlagzeugtasten, um durch Antippen zu schreiben.@Schlagzeug;Percussion;Schlagzeugleiste;Drums;Schlagzeug schreiben;Schlagwerk
playback-setup@Wählt, wo die Instrumente sitzen und mit welchen Klängen sie spielen.@Wiedergabe einrichten;Klänge einrichten;Klangprofil;Klänge der Wiedergabe
g-barras-tela@Zeigt oder versteckt die Leisten: Wiedergabe, Noten und Status.@Werkzeugleiste;Werkzeugleisten;Leiste anzeigen;Leiste ausblenden;Statusleiste;Wiedergabeknöpfe
menu-workspaces@Merkt sich, wie der Bildschirm eingerichtet ist: Bedienfelder, Paletten und Leisten.@Arbeitsplätze;Arbeitsplatz;Arbeitsbereich;Bildschirmaufteilung speichern;Anordnung des Bildschirms
g-exibir@Zeigt oder versteckt, was nicht gedruckt wird: Unsichtbares, Rahmen, Ränder.@Unsichtbares anzeigen;Formatierung anzeigen;Rahmen anzeigen;Seitenränder anzeigen;unregelmäßige Takte anzeigen;graue Zeichen
dock-restore-default-layout@Stellt die Bedienfelder wieder so hin wie am Anfang.@Standard-Layout wiederherstellen;Bildschirm zurücksetzen;Fenster aufräumen;Fenster zurückholen
b-visao@Zeigt die Partitur in Seiten oder durchlaufend, waagerecht oder senkrecht.@Seitenansicht;fortlaufende Ansicht;durchlaufend;Endlosansicht;in Seiten anzeigen
b-zoom@Vergrößert oder verkleinert die Partitur am Bildschirm, ohne das Papier zu ändern. Beim Zeichnen lässt „Zoom sperren“ die Finger sie nur bewegen.@Zoom;am Bildschirm vergrößern;am Bildschirm verkleinern;näher ran;weiter weg;ganze Seite am Bildschirm;Seitenbreite
b-concerto@Zeigt transponierende Instrumente so, wie sie klingen, oder so, wie sie geschrieben sind.@klingende Notation;klingend;in C;transponierendes Instrument;Partitur in C
g-notas@Schreibt die Note mit ihrem Buchstaben. Die Taste B schreibt den Ton H.@Note C;Note D;Note E;Note F;Note G;Note A;Note H;Buchstaben der Noten
g-acorde@Setzt eine weitere Note zu der vorhandenen, so entsteht ein Akkord.@zum Akkord hinzufügen;Akkord bauen;Noten zusammen;zwei Noten gleichzeitig;einen Akkord schreiben;Noten übereinander;Note über eine andere
g-intervalos@Fügt der Note eine weitere im gewählten Abstand hinzu, nach oben oder unten.@Intervalle;Intervall hinzufügen;Terz;Quinte;Sexte;Oktave;zweite Stimme in Terzen;Terz darüber;in Oktaven verdoppeln;Oktave über der Note;Quarte;in Terzen harmonisieren
g-quialteras@Setzt eine andere Anzahl von Noten in die Zeit: 2, 4, 5, 6, 7 und weitere.@N-Tolen;N-Tole;Duole;Quartole;Quintole;Sextole;Septole;andere Tolen;unregelmäßige Teilung
g-inserir-compassos@Öffnet neue Takte vor oder nach der Stelle oder am Anfang der Musik.@Takte einfügen;Takt davor einfügen;Takt danach einfügen;Takt am Anfang;Takt in der Mitte;Takte in der Mitte einfügen;Takt dazwischen
g-quadros@Öffnet einen leeren Platz auf der Seite: oben, unten, daneben oder am Ende.@Rahmen;vertikaler Rahmen;horizontaler Rahmen;leerer Platz;Rahmen am Ende;Abstand zwischen zwei Stücken;Titelrahmen
g-espaco@Gibt den Noten der Stelle mehr oder weniger Platz.@Dehnen;Stauchen;Taktbreite;Noten auseinanderziehen;Noten zusammenrücken;mehr Abstand zwischen den Noten;weniger Abstand;Noten zu eng;Takt breiter machen
g-redefinir@Setzt auf den Standard zurück: Positionen, Texte, Balken oder die ganze Partitur.@zurücksetzen;Formen und Positionen zurücksetzen;zurück zum Standard;ganze Partitur zurücksetzen;Handänderungen entfernen;Positionen zurücksetzen;Verschobenes zurechtrücken
g-arquivo-estilo@Bewahrt das Aussehen der Partitur in einer Datei, um es in einer anderen zu benutzen.@Stil speichern;Stil laden;Aussehen kopieren;Stil einer anderen Partitur
g-trocar-vozes@Tauscht zwei Stimmen gegeneinander.@Stimmen tauschen;Stimme 1 und 2 tauschen;Stimme 1 und 3 tauschen;Stimmen vertauschen;von Stimme 1 nach 2
g-slash@Schreibt Striche statt Noten, für improvisierte Begleitung oder um den Rhythmus zu zeigen.@mit Schrägstrichen füllen;Schrägstriche;Rhythmusnotation mit Strichen;Rhythmusstriche;Slash
g-enarmonia@Schreibt dieselbe Note mit anderem Namen: Gis oder As.@enharmonisch;enharmonische Verwechslung;Enharmonik;Kreuz in b umwandeln;gleiche Note anderer Name;b in Kreuz umwandeln;mit Kreuzen schreiben;mit b schreiben;Dis statt Es;Es statt Dis
resequence-rehearsal-marks@Bringt die Übungsmarken wieder in die Reihenfolge: A, B, C.@Übungsmarken ordnen;Probenbuchstaben neu ordnen;Übungsmarken neu nummerieren
b-desenhar@Sie zeichnen Noten, Pausen, Vorzeichen und Bögen ins System, mit dem Stift, dem Finger oder der Maus, und Melodraft schreibt sie. Schließen Sie den Takt mit einem gezeichneten Taktstrich, dann ist er so lang, wie Sie ihn geschrieben haben; der Radierer löscht. Zwei Finger bewegen die Partitur, und „Zoom sperren“ in der Leiste lässt nur das Bewegen zu. Tippen Sie eine geschriebene Note an, um die Schaltflächen und Paletten auf sie anzuwenden. Wenn der Finger nur die Partitur bewegt, schalten Sie in den Optionen der Leiste „Mit dem Finger zeichnen“ ein. Das ist noch ein Test: Eine Note kann falsch sein.@Noten zeichnen;einen Bogen zeichnen;ein Kreuz zeichnen;eine Pause zeichnen;mit dem Stift schreiben;von Hand schreiben;Noten von Hand schreiben;Eingabestift;Tablet-Stift;Apple Pencil;S Pen;Handschrift;handschriftliche Noten;freihändig;Taktstrich zeichnen;den Takt zeichnen;Takt mit einem Strich schließen;Radierer des Stifts;Pro Takt;pro Takt umwandeln;Taktart zeichnen;Radierer;Radiergummi;mit dem Stift radieren;Zoom sperren;Zoom entsperren;Zoom feststellen;bewegen ohne zu zoomen;seitlich bewegen ohne Zoom;es zoomt ständig;Partitur mit zwei Fingern bewegen;was die Finger tun;mit dem Finger zeichnen;der Finger zeichnet nicht;wieder mit dem Finger zeichnen;Hand auf dem Bildschirm ablegen;Stiftleiste oben;Linkshänder;was man zeichnen kann
b-duracao@Wählt den Notenwert: Ganze, Halbe, Viertel, Achtel und die kleineren.@Notenlänge;Notenwert;ganze Note;Halbe;Viertel;Achtel;Sechzehntel;Zweiunddreißigstel;Vierundsechzigstel;Brevis;Viertelnote;Achtelnote;halbe Note;Dauer der Note
b-bequadro@Hebt das Kreuz oder das b der Note auf.@Auflösungszeichen;Auflöser;Auflösungszeichen setzen;Stammton;Kreuz aufheben;b aufheben;Kreuz wegnehmen
b-dobrados@Erhöht oder erniedrigt die Note um einen ganzen Ton.@Doppelkreuz;Doppel-b;zwei Kreuze vor der Note;zwei b vor der Note
b-vozes@Schreibt verschiedene Rhythmen in derselben Notenzeile: Stimme 1 bis 4.@Stimmen;Stimme 1;Stimme 2;Stimme 3;Stimme 4;zweite Stimme;zwei Stimmen in einer Zeile;mehrstimmig
b-inverter@Dreht Hals, Bogen oder Zeichen auf die andere Seite.@Richtung umkehren;Richtung ändern;Notenhals umdrehen;Hals nach oben;Hals nach unten;Bogen umdrehen;Notenhals auf der falschen Seite
b-modos@Bestimmt, wie Noten eingegeben werden: über den Namen, über die Länge, nur Rhythmus, nur Tonhöhen oder in Echtzeit.@Eingabearten;Eingabe über Notenlänge;Eingabe über Notenname;nur Rhythmus;nur Tonhöhen ändern;Echtzeit
b-loop@Spielt dieselbe Stelle ohne Ende.@Schleife;Wiedergabeschleife;Loop;in Schleife spielen;Stelle beim Abspielen wiederholen;Endlosschleife
b-rebobinar@Setzt die Wiedergabe an den Anfang zurück.@Zurückspulen;Wiedergabe zurück zum Anfang;von Anfang an spielen;zum Anfang springen
b-velocidade@Spielt langsamer oder schneller ab, ohne das geschriebene Tempo zu ändern.@Wiedergabegeschwindigkeit;Abspielgeschwindigkeit;langsamer abspielen;schneller abspielen;langsamer hören;Geschwindigkeit beim Anhören
b-contagem@Gibt einen Takt Klicks, bevor die Musik beginnt.@Einzähler;einzählen;vorzählen;vor dem Spielen zählen;Vorzähler;Countdown
b-midi@Schreibt die Noten, die Sie auf einem angeschlossenen Keyboard spielen.@MIDI-Keyboard;MIDI-Eingabe;Keyboard anschließen;Masterkeyboard;E-Piano anschließen;Digitalpiano anschließen
b-ajustes-tocar@Bestimmt, was klingt: Wiederholungen, Akkorde und der Ton beim Bearbeiten.@Wiedergabeeinstellungen;Wiederholungen abspielen;Akkordsymbole abspielen;Ton beim Bearbeiten;beim Schreiben hören;Wiederholungen werden nicht gespielt
k-mover@Setzt die gewählte Note höher oder tiefer: einen Halbton oder mit Strg eine Oktave.@Note höher;Note tiefer;Note höher setzen;Note tiefer setzen;Note verschieben;eine Oktave nach oben;eine Oktave nach unten;Tonhöhe ändern;Note ändern
k-dobrar@Halbiert oder verdoppelt die Länge der gewählten Noten.@Länge verdoppeln;Länge halbieren;längere Noten;kürzere Noten;Noten länger machen;Noten kürzer machen
k-ocultar@Blendet auf dem Papier aus, was ausgewählt ist, ohne es zu löschen. Am Computer die Taste V.@verstecken;ausblenden;unsichtbar machen;Pause verstecken;Element ausblenden;Note verstecken;unsichtbare Note
k-repetir@Kopiert die gewählte Stelle und fügt sie gleich danach ein.@Auswahl wiederholen;Takt wiederholen;Stelle verdoppeln;Ausgewähltes wiederholen
k-pauta@Bringt die Noten in die Zeile darüber oder darunter, am selben Balken.@in die obere Notenzeile verschieben;in die untere Notenzeile verschieben;Noten zwischen den Zeilen;Hände kreuzen
k-navegar@Bewegt sich in der Partitur: Seite, Anfang und Ende.@nächste Seite;vorige Seite;erste Seite;letzte Seite;zum Ende gehen;zum Anfang gehen
p-quebra@Schiebt die Musik ab diesem Takt in die nächste Zeile oder auf die nächste Seite.@Systemumbruch;Zeilenumbruch;Umbruch;Seitenumbruch;Abschnittsumbruch;neue Zeile beginnen;neue Seite beginnen
p-travar@Hält die Takte in einer Zeile oder schiebt einen in die Nachbarzeile. Wählen Sie zuerst die Takte aus.@System sperren;Zeile festhalten;System aus Auswahl erstellen;Takt ins nächste System verschieben;Takt ins vorige System verschieben
p-acidentes@Enthält alle Vorzeichen. Die für Vierteltöne, die Klammern und eckigen Klammern sind im Knopf Mehr der Palette.@Versetzungszeichen;Vorzeichen;Warnvorzeichen;Sicherheitsvorzeichen;Vorzeichen in Klammern;Viertelton;Mikrotöne;Akzidentien
p-andamento@Lässt die Musik allmählich schneller oder langsamer werden oder zum Tempo zurückkehren: rit., accel., a tempo.@ritardando;rallentando;accelerando;rit;rall;accel;a tempo;Tempo primo;allmählich langsamer;allmählich schneller;metrische Modulation;langsamer werden;schneller werden
p-tecnica@Schreibt, wie gespielt wird: pizz., arco, con sordino.@Pizzicato;pizz;wieder mit dem Bogen;arco;Dämpfer;con sordino;col legno;sul ponticello;Spieltechnik;gezupft;zupfen
p-altura@Setzt zwei Oktaven höher oder tiefer und den Ambitus: tiefste und höchste Note.@15ma;zwei Oktaven höher;zwei Oktaven tiefer;22ma;Ambitus;Tonumfang;Stimmumfang;tiefste und höchste Note
p-digitacoes@Setzt die Nummer der Saite und die Gitarrenfinger: p, i, m, a.@Saitennummer;Saite;Saite im Kreis;p i m a;Finger der rechten Hand an der Gitarre;Daumenlage;auf der H-Saite;auf welcher Saite
p-cabecas@Ändert die Form des Notenkopfs: Kreuz, Raute, Dreieck.@Notenkopf;Notenköpfe;Note als Kreuz;Note als Raute;Form der Note;x als Notenkopf
p-ornamentos@Setzt Triller, Mordent und Doppelschlag.@Verzierungen;Verzierung;Triller;Mordent;Praller;Doppelschlag;Verzierung auf der Note;Ornamente
p-acordeao@Setzt Register und Zeichen für Akkordeon.@Akkordeon;Akkordeonregister;Bandoneon;Ziehharmonika;Konzertina
p-colchetes@Verbindet die Notenzeilen links mit einer geschweiften oder eckigen Klammer.@Klammern;Akkolade;geschweifte Klammer;Klavierklammer;Notenzeilen verbinden;Notenzeilen gruppieren;Klammer links
p-fermata@Hält die Note oder die Pause länger aus als geschrieben.@Fermate;Fermaten;Haltezeichen;Ruhezeichen;Fermate setzen;Note aushalten;auf der Note anhalten;Corona
p-respiracao@Zeigt, wo geatmet oder der Klang unterbrochen wird: Atemzeichen und Zäsur.@Atemzeichen;Atemkomma;Zäsur;Atem holen;wo atmen;Luft holen;wo man atmet;atmen
p-arpejo@Setzt Arpeggio beim Akkord und Glissando zwischen Noten.@Arpeggio;Glissando;Portamento;gebrochener Akkord;von einer Note zur anderen gleiten
p-ornamentais@Setzt kleine Noten vor oder nach der Note: Acciaccatura, Appoggiatura.@Vorschlag;Vorschlagsnote;Vorschlagnote;Nachschlag;Appoggiatura;Acciaccatura;kleine Note vor der Note;kleine Verzierungsnoten
p-tremolo@Wiederholt die Note sehr schnell oder wechselt zwei Noten ab.@Tremolo;Wirbel;Trommelwirbel;kleine Striche am Notenhals
p-harpa@Setzt das Pedaldiagramm der Harfe.@Harfe;Harfenpedale;Pedaldiagramm
p-violao@Setzt Bending, Barré, Palm Mute, Vibrato und andere Zeichen für Saiten.@Gitarrenzeichen;Bending;Bend;Barré;Barrégriff;Kapodaster;Capo;Tremolohebel;Hammer-on;Pull-off;Palm Mute;Saite ziehen
p-gaita@Setzt die Verzierungen des Dudelsacks.@Dudelsack;schottischer Dudelsack;Sackpfeife;Dudelsackverzierungen
p-sinos@Setzt die Zeichen für Handglocken.@Handglocken;Glöckchen;Handglockenchor;Handbells
p-barra-ligacao@Verbindet oder trennt Achtel und kürzere Noten.@Balken;Balken der Achtel;Achtel verbinden;Achtel trennen;Achtel zusammen;ohne Balken;Balken trennen;Fähnchen
p-pedal@Zeigt, wo das Klavierpedal getreten und losgelassen wird.@Pedal;Klavierpedal;Ped;Pedal loslassen;Pedalzeichen;Sternchen für das Pedal
p-linhas@Enthält Linien über eine Stelle: Triller, Text, klingen lassen, Vibrato.@Linien;Trillerlinie;Textlinie;gestrichelte Linie;klingen lassen;Vibrato
p-adicionar@Zeigt die Paletten, die noch nicht im Bedienfeld sind, erstellt Ihre eigene und sucht ein Zeichen.@Paletten hinzufügen;mehr Paletten;eigene Palette;Palette erstellen;in den Paletten suchen
d-pauta@Ändert die Notenzeile: Anzahl der Linien, Tabulatur, Größe, Name des Instruments.@Eigenschaften der Notenzeile;Tabulatur;Tab;kleinere Notenzeile;Linien der Notenzeile;Instrumentenname;Art der Notenzeile
d-compasso@Ändert die wirkliche Dauer des Takts, etwa für den Auftakt, und wie er gezählt wird.@Takteigenschaften;Auftakt;unvollständiger Takt;unregelmäßiger Takt;Dauer des Takts;Takt nicht mitzählen;kürzerer Takt;Takt mit zu vielen Schlägen
d-imagem@Setzt ein Bild in einen Rahmen. Gibt es keinen, erstellen Sie einen unter Hinzufügen > Rahmen.@Bild;Bild einfügen;Foto in den Noten;Logo;Zeichnung
d-trocar@Ersetzt das Instrument der ganzen Notenzeile durch ein anderes.@Instrument ersetzen;Instrument austauschen;Instrument ändern;Instrument tauschen
d-som-acordes@Wählt, mit welchem Instrument die Akkordsymbole klingen: Klavier, Orgel, Gitarre, wie die Notenzeile oder ein anderes. Auch in den Eigenschaften des Akkordsymbols und im Mischpult.@Klang der Akkorde;Instrument der Akkorde;Instrument der Akkorde ändern;Klang der Akkorde ändern;Akkorde auf der Orgel;Akkorde mit Orgelklang;Akkorde mit anderem Klang;Akkordsymbole mit anderem Klang;Akkorde auf der Gitarre;Akkorde mit einem anderen Instrument spielen;Akkorde klingen wie Klavier;Akkordklang
d-kit@Wählt Linie, Notenkopf und Taste für jedes Teil des Schlagzeugs.@Kit anpassen;Schlagzeug anpassen;Schlagzeugbelegung;Linie jeder Trommel;Schlagzeug laden;Drumkit
d-cordas@Ändert die Stimmung der Saiten von Gitarre oder Bass.@Saitenstimmung;Stimmung der Gitarre;Gitarre stimmen;offene Stimmung;Open Tuning;Saiten ändern;Saiten stimmen
s-pautas-vazias@Blendet die Zeilen der Instrumente aus, die in diesem System nicht spielen. Erscheint, wenn nichts ausgewählt ist.@leere Notenzeilen ausblenden;leere Zeilen verstecken;Zeilen ohne Noten;Instrument ausblenden, das nicht spielt
s-espera@Fasst mehrere Pausentakte zu einem zusammen, mit der Anzahl darüber.@Mehrtaktpause;Mehrtaktpausen;Pausentakte;lange Pause;Pausen zusammenfassen;mehrere Takte Pause
s-numeros@Zeigt die Taktnummern, bei jedem Takt oder nur am Zeilenanfang, und bestimmt, wo sie stehen. Bei umgewandelten Noten steht „Alle Takte nummerieren“ darunter, auf dem Handy nach den anderen Hinweisen.@Taktnummern;Taktzahlen;Taktnummer;Taktzahl;Takte durchnummerieren;Taktnummerierung;alle Takte nummerieren;Nummer bei jedem Takt;jeden Takt nummerieren;Takte zählen
b-movimentos@Nummeriert die Takte jedes Satzes ab 1, statt die Partitur vom Anfang bis zum Ende zu zählen. Dafür braucht es mehr als einen Satz: Wo ein weiterer beginnt, setzen Sie einen Abschnittsumbruch. Bei umgewandelten Noten steht dieselbe Wahl darunter.@Takte pro Satz nummerieren;pro Satz nummerieren;Taktzählung pro Satz;Taktzählung neu beginnen;Taktnummern neu starten;in jedem Satz wieder bei 1 beginnen;jeder Satz beginnt mit Takt 1;Nummerierung pro Satz
s-cabecalho@Schreibt oben und unten auf alle Seiten: Seitenzahl, Titel, Rechte.@Kopfzeile;Fußzeile;Seitenzahl;Seitenzahlen;Text auf allen Seiten;Copyright unten
s-swing@Lässt die Achtel mit Swing klingen.@Swing;geswingte Achtel;Jazz-Swing;Jazz;Shuffle;ternär
s-fonte@Ändert das Bild der Noten und Buchstaben der Partitur.@Notenschrift;Schriftart;Schrift der Partitur;Schriftart ändern;Musikschrift;Aussehen der Noten
s-nomes@Zeigt, versteckt oder kürzt die Instrumentennamen links der Notenzeile.@Instrumentennamen;Instrumentennamen ausblenden;Namen links der Notenzeile;Namen abkürzen
t-formatar@Ändert die Schrift des Textes, den Sie gerade schreiben: fett, kursiv, Größe und Art.@fett;kursiv;unterstrichen;Schriftgröße;Schrift des Textes;hochgestellt;tiefgestellt
t-especiais@Setzt Musiksymbole in einen Text.@Sonderzeichen;Spezialzeichen;Symbol im Text;Note im Text;Kreuz im Text
t-estrofe@Beginnt die zweite Strophe des Liedtexts, unter der ersten.@zweite Strophe;mehrere Strophen;Strophe hinzufügen;dritte Strophe;noch eine Strophe;zweiter Vers
t-melisma@Trennt Silben mit einem Bindestrich und zieht eine Silbe mit der Linie über mehrere Noten.@Melisma;Bindestrich im Liedtext;Silben trennen;Haltelinie;eine Silbe auf mehrere Noten
t-espaco@Setzt ein Leerzeichen in die Silbe, ohne zur nächsten Note zu springen: Strg+Leertaste, oder Option+Leertaste auf dem Mac. Die Leertaste allein geht zur nächsten Note; Umschalt+Leertaste geht zurück.@Leerzeichen im Liedtext;Leerzeichen in der Silbe;Leerzeichen ohne weiterzuspringen;zwei Wörter auf einer Note;zwei Silben auf einer Note;Elision
pr-cor@Ändert die Farbe dessen, was ausgewählt ist.@Farbe;einfärben;Farbe ändern;farbige Note;anmalen;Farbe der Note
pr-pequena@Macht die Note kleiner, etwa für Stichnoten.@kleine Note;kleine Größe;kleinere Note;kleiner Notenkopf;Stichnoten
f-idioma@Ändert die Sprache von Melodraft.@Sprache;Sprache ändern;auf Deutsch;language
f-atalhos@Zeigt und ändert die Tasten jeder Funktion.@Tastenkürzel;Tastaturkürzel;Tastenkombinationen;Shortcuts;Kürzel ändern
f-aparencia@Ändert helles oder dunkles Design, Farben und Schriftgröße der App.@Design;dunkles Design;Dunkelmodus;Nachtmodus;Dark Mode;hoher Kontrast;Aussehen der App
f-autosave@Behält alle paar Minuten von selbst eine Kopie dessen auf diesem Gerät, was noch nicht gespeichert ist.@automatisch speichern;automatisches Speichern;Autosave;von selbst speichern;Zwischenspeichern
a-novidades@Sagt, was sich in Melodraft mit jeder Version geändert hat.@Neuigkeiten;was hat sich geändert;was ist neu;neue Version;Version der App;Versionsverlauf;Updates
a-vitrine@Öffnet in einem anderen Tab die Seite, auf der Musiker, Lehrkräfte, Bands, Schulen und Instrumentenbauer ihr eigenes Profil veröffentlichen. Nur wer veröffentlicht, legt ein Konto an.@Vitrine;Werbung für mich machen;meine Band bekannt machen;Profil veröffentlichen;Musiklehrer finden;Musiker finden
a-apoiar@Hilft, Melodraft online zu halten, mit einem Betrag Ihrer Wahl.@unterstützen;spenden;Spende;beitragen
a-original@Zeigt das umgewandelte Foto oder PDF neben der Partitur.@Original;Originalfoto ansehen;mit dem pdf vergleichen;Foto daneben
a-conferir@Listet die Takte auf, die beim Umwandeln vielleicht falsch gelesen wurden.@prüfen;Fehler der Umwandlung;zweifelhafte Takte;unsichere Noten
a-gravar-aba@Nimmt den Ton eines Browser-Tabs auf und schreibt die Noten. Nur in Chrome und Edge am Computer. Kann sich bei einigen Noten irren.@Ton eines Tabs aufnehmen;Ton des Browsers;Ton eines Videos aufnehmen
a-instalar@Richtet Melodraft als App auf dem Gerät ein.@installieren;App installieren;App;Symbol auf dem Startbildschirm;ohne Internet benutzen
`;

/** English = German, for the names and the steps that are not in the menus */
const NAMES = `
Palettes=Paletten
Clefs=Schlüssel
Key signatures=Tonarten
Time signatures=Taktarten
Repeats & jumps=Wiederholungen & Sprünge
Barlines=Taktstriche
Articulations=Artikulationen
Note bar=Notenleiste
Draw=Zeichnen
Draw with the pen=Mit dem Stift zeichnen
Sharp=Kreuz
Flat=B-Vorzeichen
Rest=Pause
Augmentation dot=Punktierung
Tie=Haltebogen
Top bar=Obere Leiste
Play=Wiedergabe
Metronome=Metronom
Edit=Bearbeiten
Paste half duration or Paste double duration=Halbierte Länge einfügen oder Verdoppelte Länge einfügen
Paste at half or double length=Mit halber oder doppelter Länge einfügen
Right-click a note=Rechtsklick auf die Note
Select=Auswählen
Hold a finger on the note=Finger auf der Note halten
Select similar=Ähnliche auswählen
Similar=Ähnlich
Similar on this staff=Ähnlich in dieser Notenzeile
More…=Mehr…
View=Ansicht
Toolbars=Werkzeugleisten
Show=Anzeigen
Show what is not printed=Anzeigen, was nicht gedruckt wird
Bottom bar=Untere Leiste
Page view=Seitenansicht
☰=☰
View mode=Ansichtsart
Continuous view (horizontal)=Kontinuierliche Ansicht (waagerecht)
Continuous view (vertical)=Kontinuierliche Ansicht (senkrecht)
Zoom=Zoom
Pinch the score with two fingers=Zwei Finger auf der Partitur, auseinander oder zusammen
Zoom in=Vergrößern
Zoom out=Verkleinern
Page width=Seitenbreite
Whole page=Ganze Seite
Two pages=Zwei Seiten
Concert pitch=Klingende Notation
Add=Hinzufügen
Notes=Noten
Intervals=Intervalle
Tuplets=N-Tolen
Measures=Takte
Frames=Rahmen
Stretch=Dehnen/Stauchen
C to B=C bis B
Notes by letter=Noten mit Buchstaben
Add C to chord=C zu Akkord hinzufügen
Add to chord=Zum Akkord hinzufügen
Format=Formatierung
Reset shapes and positions=Formen und Positionen zurücksetzen
Reset=Zurücksetzen
Load style… or Save style…=Stil laden… oder Stil speichern…
Load or save style=Stil laden oder speichern
Tools=Werkzeuge
Voices=Stimmen
Exchange voices=Stimmen tauschen
Fill with slashes=Mit Schrägstrichen füllen
Slash notation=Rhythmusstriche
Enharmonic spelling=Enharmonische Verwechselung
Duration=Länge
Note duration=Notenlänge
Whole note=Ganze Note
Half note=Halbe Note
Quarter note=Viertelnote
Eighth note=Achtelnote
16th note=16tel Note
32nd note=32stel Note
64th note=64stel Note
Double whole note=Doppelte ganze Note
Customize toolbar=Werkzeugleiste anpassen
Longa=Longa
Natural=Auflösungszeichen
Double sharp and double flat=Doppelkreuz und Doppel-B
Double sharp=Doppelkreuz
Double flat=Doppel-B
Voice 1=Stimme 1
Voice 2=Stimme 2
Voice 3=Stimme 3
Voice 4=Stimme 4
Flip direction=Richtung umdrehen
Input by note name or Input by duration=Eingabe über Notenname oder Eingabe über Notenlänge
Input modes=Eingabearten
Input by note name=Eingabe über Notenname
Input by duration=Eingabe über Notenlänge
Rhythm only (not pitch)=Nur Rhythmus (keine Tonhöhe)
Re-pitch existing notes=Tonhöhe bestehender Noten ändern
Real-time (metronome)=Echtzeit (Metronom)
Real-time (foot pedal)=Echtzeit (Fußpedal)
Insert=Einfügen
Loop playback=Schleifenwiedergabe
Set loop marker left=Linke Schleifenmarke setzen
Playback settings=Wiedergabeeinstellungen
Set loop marker right=Rechte Schleifenmarke setzen
Rewind=Zurückspulen
Tempo and playback speed=Tempo und Wiedergabegeschwindigkeit
Playback speed=Wiedergabegeschwindigkeit
Enable count-in when playing=Anzählen bei Wiedergabe aktivieren
Count-in=Einzähler
Enable MIDI input=MIDI-Eingabe einschalten
MIDI keyboard=MIDI-Keyboard
Audio & MIDI=Audio & MIDI
Preferences…=Einstellungen…
Written pitch=Geschriebene Tonhöhe
MIDI input pitch=MIDI Tonhöheneingabe
Sounding pitch=Klingende Tonhöhe
Play repeats=Wiederholungen wiedergeben
Play chord symbols=Akkordsymbole wiedergeben
Hear playback when editing=Hören der Wiedergabe bei Eingabe
Pan score automatically=Partitur automatisch nachführen
Keyboard=Tasteninstrument
↑ and ↓ arrows=Pfeile ↑ und ↓
Arrows=Pfeile
Move the note up or down=Note höher oder tiefer setzen
Up=Nach oben
Down=Nach unten
Up octave=Oktave nach oben
Down octave=Oktave nach unten
Q or W=Q oder W
Double or halve the duration=Länge verdoppeln oder halbieren
Double duration=Länge verdoppeln
Halve duration=Länge halbieren
Properties=Eigenschaften
General=Allgemein
Visible=Sichtbar
Hide=Verstecken
R=R
Copy and then Paste=Kopieren und dann Einfügen
Repeat selection=Auswahl wiederholen
Ctrl+Shift+↑ or ↓=Ctrl+Shift+↑ oder ↓
Cut and then Paste=Ausschneiden und dann Einfügen
Move to another staff=In eine andere Notenzeile verschieben
Move to staff above=Auf darüberliegende Notenzeile verschieben
Move to staff below=Auf darunterliegende Notenzeile verschieben
Home, End, Page Up and Page Down=Pos1, Ende, Bild auf und Bild ab
Drag the score with a finger=Partitur mit dem Finger ziehen
Move through the pages=Durch die Seiten blättern
Layout=Layout
Line and page breaks=Zeilen- und Seitenumbrüche
System break=Systemumbruch
Page break=Seitenumbruch
Section break=Abschnittsumbruch
Move to system=In System verschieben
Keep measures on a line=Takte in der Zeile halten
Move measure(s) to previous system=Takt(e) in voriges System verschieben
Move measure(s) to next system=Takt(e) in nächstes System verschieben
Lock selected system=Ausgewähltes System verriegeln
Create system from selection=System aus Auswahl erstellen
Accidentals=Versetzungszeichen
Add parentheses to element=Runde Klammern zu Element hinzufügen
More=Mehr
Add brackets to accidental=Eckige Klammern zu Versetzungszeichen hinzufügen
Tempo=Tempo
rit., accel. and a tempo=rit., accel. und a tempo
rit.=rit.
rall.=rall.
accel.=accel.
a tempo=a tempo
Metric modulation=Metrische Modulation
Text=Text
Pizzicato, arco and mute=Pizzicato, arco und Dämpfer
Pizzicato=Pizzicato
Arco=Arco
With a mute=Mit Dämpfer
Pitch=Tonhöhe
Two octaves and ambitus=Zwei Oktaven und Ambitus
15ma alta=15ma alta
15ma bassa=15ma bassa
Ambitus=Ambitus
Add palettes=Paletten hinzufügen
Fingerings=Fingersätze
String number and guitar fingers=Saitennummer und Gitarrenfinger
String number=Saitennummer
Noteheads=Notenköpfe
Ornaments=Verzierungen
Accordion=Akkordeon
Brackets=Klammern
Breaths & pauses=Fermaten, Atemzeichen & Zäsuren
Fermata=Fermate
Short fermata=Kurze Fermate
Long fermata=Lange Fermate
Arpeggios & glissandos=Arpeggien & Glissandi
Grace notes=Vor-/Nachschlagsnoten
Tremolos=Tremolos
Harp=Harfe
Guitar=Gitarre
Standard bend=Standard Bending
Pre-bend=Pre-Bend
Grace note bend=Vorschlagsnoten-Bending
Slight bend=Leichtes Bending
Dive=Dive
Dip=Dip
Scoop=Scoop
Capo=Kapodaster
Barré line=Barré-Linie
Palm mute=Palm Muting
Bagpipe embellishments=Dudelsackverzierungen
Handbells=Handbells
Beam properties=Balkeneigenschaften
Beams=Balken
Auto beam=Balken automatisch
No beam=Kein Balken
Join beams=Balken verbinden
Break beam left=Balken links aufbrechen
Piano pedal=Klavierpedal
Pedal (with ped and line)=Pedal (mit Ped und Linie)
Pedal (with ped and asterisk)=Pedal (mit Ped und Stern)
Pedal (straight hooks)=Pedal (gerade Haken)
Lines=Linien
Create custom palette=Benutzerdefinierte Palette erstellen
Search palettes=Paletten durchsuchen
Right-click a measure=Rechtsklick auf den Takt
Staff/Part properties…=Eigenschaften Notenzeile/Instrument…
Hold a finger on the measure=Finger auf dem Takt halten
Staff properties=Eigenschaften der Notenzeile
Measure properties…=Eigenschaften Takt…
Measure properties=Eigenschaften Takt
Right-click a frame=Rechtsklick auf einen Rahmen
Image=Bild
Hold a finger on a frame=Finger auf einem Rahmen halten
The instrument's cog=Zahnrad des Instruments
Sound of the chords=Klang der Akkorde
Replace instrument=Instrument ersetzen
Right-click a percussion measure=Rechtsklick auf einen Schlagzeugtakt
Customize kit…=Kit anpassen…
Hold a finger on a percussion measure=Finger auf einem Schlagzeugtakt halten
Customize kit=Kit anpassen
String tunings=Saitenstimmungen
Score appearance=Partituraussehen
Automatically hide all empty staves=Automatisch alle leeren Notenzeilen verstecken
Hide empty staves=Leere Notenzeilen verstecken
Style=Stil
Rests=Pausen
Multimeasure rests=Mehrtaktpausen
Measure numbers=Taktnummern
Header & footer=Kopf- & Fußzeile
Score=Partitur
Swing settings=Swing-Einstellungen
Swing=Swing
Score font=Schrift der Partitur
Instrument names=Instrumentennamen
Text bar=Textleiste
Bold, italic, size=Fett, kursiv, Größe
Bold, italic and size=Fett, kursiv und Größe
Bold face=Fett
Italic=Kursiv
Underline=Unterstrichen
Strikethrough=Durchgestrichen
Subscript=Tiefgestellt
Superscript=Hochgestellt
Insert special characters…=Spezialzeichen einfügen…
Special characters=Sonderzeichen
While writing lyrics=Beim Schreiben des Liedtexts
Enter=Eingabetaste
Second verse=Zweite Strophe
Hyphen or underscore=Bindestrich oder Unterstrich
Lyrics hyphen and line=Bindestrich und Linie im Liedtext
Space in syllable=Leerzeichen in Silbe
Appearance=Aussehen
Color=Farbe
Cue size=Klein
Language=Sprache
Shortcuts=Tastaturkürzel
Keyboard shortcuts=Tastenkürzel
App appearance=Aussehen der App
Save & publish=Speichern & veröffentlichen
Auto save=Automatisches Speichern
Help=Hilfe
Home=Startseite
What’s new=Neuigkeiten
Number measures by movement=Takte pro Satz nummerieren
Support us=Unterstützen
Vitrine, the musicians’ page=Vitrine der Musiker
Vitrine=Vitrine
Support Melodraft=Melodraft unterstützen
Side bar (at the bottom on a phone)=Seitenleiste (unten, auf dem Handy)
Original=Original
Open from the cloud…=Aus der Cloud öffnen…
How it works=So funktioniert es
Google Drive and OneDrive: how it works=Google Drive und OneDrive: so funktioniert es
Original beside the score=Original daneben
Review=Prüfen
Review the conversion=Umwandlung prüfen
File=Datei
Convert file…=Convert file…
Record a tab=Tab aufnehmen
Browser menu=Browsermenü
Install Melodraft=Melodraft installieren
`;

const set = (text: string) => new Set(text.split(' '));

const german: AskOther = {
  says: SAYS,
  names: NAMES,
  // (words without their accents, as askFold.ts leaves them)
  words: {
    empty: set(
      'ab als am an auch auf aus bei beim bis da das dass dem den der des die dies diese diesem diesen dieser dieses doch du dir dich ein eine einem einen einer eines er es fur fuer hat habe haben ich ihr ihre ihren im in ins ist ja kein keine man mein meine meinem meinen meiner mich mir mit nach nicht noch nur ob oder schon sein seine sich sie sind so soll sollen sollte und uns vom von vor war was wenn wer wie wieder wird wo zu zum zur ' +
        'will mochte moechte wurde wuerde brauche brauch braucht muss mussen muessen kann konnen koennen konnte darf gibt geht gehen machen mache mach macht gemacht tun hier dort dazu daraus rein ' +
        'setzen setze setzt hinzufugen hinzufuegen hinzu einfugen einfuegen fuge fuege eingeben schreiben schreibe schreib schreibt hinschreiben eintragen benutzen verwenden ' +
        'bitte hilf hilfe helfen sag sage zeig etwas was irgendwie mal gern gerne fehlt fehlen angeben',
    ),
    around: set(
      'note noten partitur partituren lied stuck stueck musik werk klavier gitarre geige violine flote floete keyboard schuler schueler schulerin kind kinder hand rechte linke rechten linken',
    ),
    deletes: /^(losch|geloscht|entfern|weg$|wegnehm|wegmach|radier|streich(en|e)?$|raus)/,
    stem: (word) =>
      word.length < 4
        ? word
        : word
            .replace(/(ungen|ung)$/, '')
            .replace(/(innen|in)$/, '')
            .replace(/(ieren|iere|iert)$/, 'ier')
            .replace(/(chen|lein)$/, '')
            .replace(/(ern|ere|erer|eren|eres|en|em|er|es|et|e|n|s|t)$/, '') || word,
  },
  texts: {
    title: 'Was möchten Sie in Melodraft tun?',
    clear: 'Löschen',
    close: 'Schließen',
    begin: 'Finden Sie eine Funktion von Melodraft',
    beginHint: 'Schreiben Sie mit Ihren Worten, was Sie tun möchten, auch ohne den genauen Namen. Das ist keine Internetsuche: Hier finden Sie nur Funktionen von Melodraft.',
    examples: ['das ist zu hoch für meine Stimme', 'das Klavier übertönt den Gesang', 'jeder Musiker mit seinem Blatt', 'jedes C in einer Farbe für die Schüler', 'ich will die Finger eintragen', 'Takt löschen'],
    menuCalls: (text) => `So heißt „${text}“ im Menü.`,
    menuSame: 'Sie kennen schon den Namen, der im Menü steht.',
    menuName: 'Dieser Name steht im Menü.',
    which: 'Was davon möchten Sie?',
    seeAll: (name) => `Alles zu ${name} anzeigen`,
    where: 'Wo es ist',
    whereMenu: 'Wo es ist: Beginnen Sie bei',
    menuButton: 'Menü',
    pencil: 'Stift (oben)',
    more: 'Mehr',
    useNow: 'Jetzt benutzen',
    openPalette: 'Palette öffnen',
    openPanel: 'Bedienfeld öffnen',
    open: 'Öffnen',
    showInMenu: 'Im Menü zeigen',
    needScore: 'Öffnen Sie dafür zuerst eine Partitur.',
    needSelection: 'Wählen Sie dafür zuerst die Stelle in der Partitur aus.',
    notNow: (why) => `Geht im Moment nicht: ${why}`,
    not: 'War es das nicht?',
    themesTitle: 'Wählen Sie ein Thema',
    themesHint: 'Die Funktionen sind danach geordnet, was sie tun.',
    maybe: 'Vielleicht eine von diesen',
    maybeOne: 'Ist es das?',
    maybeHint: (text) => `„${text}“ passt zu mehreren Funktionen. Welche möchten Sie?`,
    maybeOneHint: (text) => `„${text}“ habe ich vielleicht nicht richtig verstanden.`,
    maybeModel: 'Ich bin nicht sicher, was Sie meinen. Ist es eine dieser Funktionen von Melodraft?',
    near: 'Das Ähnlichste in Melodraft',
    nearHint: 'Ich weiß nicht, ob es das ist. Hier gibt es nur Funktionen von Melodraft: Auf Fragen zu anderen Themen gibt es keine Antwort.',
    deleting: 'Zum Löschen wählen Sie das Element in der Partitur aus und benutzen Entfernen.',
    none: 'Keine von diesen',
    back: 'Zurück zur Auswahl',
    backThemes: 'Zurück zu den Themen',
    cannot: 'Das kann Melodraft nicht',
    canInstead: 'Was Sie stattdessen tun können',
    unknown: 'Das habe ich in Melodraft nicht gefunden',
    unknownHint: (text) => `Hier finden Sie nur Funktionen von Melodraft, und keine passt zu „${text}“. Versuchen Sie es mit anderen Worten oder wählen Sie ein Thema.`,
    saidSure: (name) => `Gefunden: ${name}.`,
    saidMaybe: (n) => `${n} Möglichkeiten.`,
    modelReady: 'Hier antwortet eine KI.',
    modelReadyMore: 'Sie kennt nur die Funktionen von Melodraft und kann sich irren. Sie läuft auf diesem Gerät: Nichts von dem, was Sie hier schreiben, wird gesendet.',
    modelComing: (part) => (part ? `Die KI wird geladen (18 MB, nur beim ersten Mal): ${part} %` : 'Die KI wird geöffnet…'),
    modelComingMore: 'Bis dahin antwortet ein Wörterbuch.',
    modelFailed: 'Die KI hat sich diesmal nicht geöffnet.',
    modelFailedMore: 'Es antwortet ein Wörterbuch. Öffnen Sie die Suche noch einmal, um es erneut zu versuchen.',
    themes: {
      notas: 'Noten schreiben', texto: 'Text, Liedtext und Akkorde', sinais: 'Zeichen und Ausdruck', compassos: 'Takte und Tonart', som: 'Klang', tela: 'Bildschirm und Bedienfelder', trocar: 'Verschieben und korrigieren', app: 'Hilfe und Einstellungen', pagina: 'Aussehen der Seite', arquivo: 'Öffnen, speichern und drucken',
    },
  },
};
export default german;
