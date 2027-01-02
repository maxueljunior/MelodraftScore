# Melodraft

A music notation editor that runs in the browser, on a computer, a tablet or a phone. Nothing to install, no account, no cost.

**Open the app: https://app.melodraft.com**

Melodraft is **built from the source code of [MuseScore Studio](https://github.com/musescore/MuseScore) 4.7.6**, under the GPL-3.0, with an interface of its own. It is an independent project, not affiliated with or endorsed by Muse Group. MuseScore is a trademark of MuseScore Limited, named here only to say where Melodraft comes from.

Until December 2026 the project was called Notavia. This repository and some names inside the code keep the old name.

## What it does

- **Opens** `.mscz` and `.mscx`, MusicXML, MIDI, MEI, MNX, Guitar Pro, Power Tab, TablEdit, Band-in-a-Box, MuseData, Bagpipe Music Writer, Capella and Overture.
- **Writes and edits** scores: notes, text, lyrics, chord symbols, palettes, properties, styles, parts, and undo.
- **Plays** them, with a mixer.
- **Converts** a photo or a PDF of printed music, or a recording (MP3, WAV, FLAC), into a score you can edit, with AI. It gets some notes wrong, so check the result.
- **Saves and exports** `.mscz`, `.mscx`, MusicXML, MIDI, MEI, MNX, LRC, Braille, PDF, PNG, SVG, WAV, MP3, OGG, FLAC, AAC and MP4.

Scores open from your device and save back to it or, if you choose, to your own Google Drive or OneDrive, straight from the browser: they do not pass through our servers. The one exception is what you choose to convert: the photo, PDF or recording goes to Melodraft's conversion service and is deleted once converted, unless you choose to send it to us to help improve it. It trains no AI.

It does not do everything the desktop program does. Not in the browser: Muse Sounds and Muse Sampler, VST plugins, Muse Hub, your own SoundFonts, and MuseScore.com and Audio.com accounts.

## What comes from MuseScore, and what was made here

| Part | Where it comes from |
|---|---|
| Notation engine: layout, editing, reading and writing files | MuseScore Studio, compiled to WebAssembly without Qt. Our changes are the patches in `tools/leve/engine/patches/` |
| Audio engine and the MS Basic sound | MuseScore Studio. Our changes are in `tools/engine-probe/overlay/` and `tools/leve/engine/patches/audio/` |
| Menu titles, shortcuts, palettes, instrument names and their translations | MuseScore Studio's data, mostly written into `leve/src/` by `tools/leve/menus.mjs` |
| Code that connects the engine to the page (`tools/leve/engine/leve*.cpp`) | Written for Melodraft, following MuseScore's code where the behavior has to match |
| The app's interface (`leve/`) | Designed and written for Melodraft in TypeScript. Many screens follow the behavior of MuseScore's own |
| The website (`landing/`) | Made for Melodraft |

## Run it

You need Node.js. Building the engine also needs Linux with git, cmake, ninja, python3, xz and apt, about 2 GB of disk and about 35 minutes the first time.

```bash
npm install
bash tools/leve/setup.sh   # downloads MuseScore 4.7.6 and the tools into .cache/leve, applies the patches, builds the engines
npm run dev:leve           # http://localhost:5174
```

| Command | Does |
|---|---|
| `npm run build:leve` | Writes the app to `dist-leve/`, for any static host |
| `npm run preview:leve` | Serves that build at http://127.0.0.1:4174 |
| `npm test` | Logic tests |
| `npm run test:leve` | Builds the app and tests it in a browser. The first run needs `npx playwright install` |

The website is a separate project: `cd landing && npm install && npm run dev`.

## What is in this repository

| Path | What |
|---|---|
| `leve/` | The app: interface, drawing, files, audio |
| `tools/leve/` | The engine's build, patches and checks |
| `landing/` | The website |
| `tools/engine-probe/` | An earlier prototype: all of MuseScore Studio, with Qt, in WebAssembly. The audio engine is still built from its changes |
| `src/` | The first version, drawn with Verovio: [docs/VEROVIO.md](docs/VEROVIO.md) |
| `tests/` | Tests and sample scores |
| `docs/` | Plans and measurements, mostly in Portuguese |

## License

Melodraft is free software under the [GNU General Public License, version 3](LICENSE) (GPL-3.0-only). You may use, study, change, share and sell it. If you distribute it, changed or not, you must keep the copyright and license notices, use the same license, and give the people who receive it the complete source code. It comes with no warranty.

MuseScore Studio is copyright MuseScore Limited and others. Libraries and fonts used here keep their own licenses.

**The name and the logo are not part of that permission.** If you publish a changed version, give it another name and icon: see [TRADEMARK.md](TRADEMARK.md).
