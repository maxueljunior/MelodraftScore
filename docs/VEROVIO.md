# The first version (Verovio)

> Kept for reference. This was the README of the project's first version, in `src/`, which draws scores with Verovio. The current app is the light version, in `leve/`: see the [README](../README.md).

A web score viewer and early editor, working toward the features of MuseScore Studio. Its **Find / Go to** was verified
query by query against MuseScore Studio 4.7.6. Evidence for how the original works, and how this was checked: [docs/EVIDENCE.md](EVIDENCE.md).

This is an independent project, not affiliated with or endorsed by MuseScore.

## Run it

```bash
npm install
npm run dev        # development server
npm run build      # production files in dist/, servable from any static host
```

Scores never leave the browser. Recent files are kept in its IndexedDB.

### The WebAssembly version

There is a second, separate version: MuseScore Studio's own code compiled to WebAssembly, with its patches in `tools/engine-probe/overlay/`. It lays out music at the same positions as the real app in most scores tested, and it can save, but it has no sound and much of the app is still missing. Use Chrome: other browsers are untested, and they save by downloading. The rest of this README describes the first version.

Building it needs Docker, about 30 minutes and a lot of memory (it ran out with 15 GB of RAM and 8 parallel jobs, so the script uses 4). See [docs/EVIDENCE.md](EVIDENCE.md), section 8, for what it does and doesn't do.

```bash
docker build -t parity-wasm:1 tools/engine-probe
bash tools/engine-probe/rebuild.sh first   # output goes to .cache/phase0/out/web
npm run dev:wasm                           # http://localhost:8091
```

## Using Find / Go to

Press **Ctrl+F** (Cmd+F on a Mac) with a score open. Results update as you type.

| Type | Goes to |
|---|---|
| `12` | Measure 12, counting physical measures, not printed numbers |
| `3-7` | Measures 3 to 7 |
| `p2` | Page 2 |
| `A` or `rA` | The first rehearsal mark starting with that text |

**Enter** or **Esc** closes the bar and keeps the selection. Reopening keeps your text, selected.

**One intentional improvement:** typing `refrain` finds a mark named "Refrain". The original app can't find it unless you
type `rrefrain`, which still works here too.

## Editing

Select bars by clicking them (Shift+click extends) or with Find / Go to, then:

- **Palettes:** clefs, key signatures, tempo, dynamics, articulations and slurs, text, rehearsal marks, and barlines. Search finds any of them by name.
- **Instruments:** search all 616 real instruments and add one to the score.
- **New score:** start from any of the 41 real templates, also searchable.

**Undo**, **Redo** and **Save** are in the header. Save downloads MusicXML, which MuseScore Studio can open. `.mei` files are view-only.

## Entering notes

Press **N**, or **Note input** in the toolbar. It starts at the selected bar, or at the top of the page you're viewing.

| Key | Does |
|---|---|
| `1` to `7` | 64th, 32nd, 16th, eighth, quarter, half, whole |
| `.` | Dot. It stays on until you pick another duration |
| `A` to `G` | Enter a note, in the octave closest to the note before |
| `Shift`+`A` to `G` | Add a note above the chord |
| `0` | Enter a rest |
| `+`, `-`, `=` | Sharp, flat or natural for the next note |
| `T` | Tie to a new note of the same pitch |
| `Up`, `Down` | Move the last note by a semitone. With Ctrl, by an octave |
| `Left`, `Right` | Move the cursor |
| `Ctrl+Alt+1` to `4` | Change voice |
| `Esc` or `N` | Stop |

Clicking a staff in note input also enters a note. **Delete** clears the selected bars when you're not entering notes.

## File formats

| Format | Notes |
|---|---|
| `.musicxml`, `.xml`, `.mxl` | Exports from MuseScore keep their exact page layout |
| `.mei` | |
| `.mscz`, `.mscx` | Converted in the browser. The app lists anything it could not convert when the score opens |

## What it doesn't do

It is not yet a full notation editor. Compared with MuseScore Studio, the largest gaps are:

- **Note input:** no insert or repitch modes, or MIDI. Tuplets (Ctrl+2 to Ctrl+9) work, but not tuplets inside tuplets, the Other… dialog, or tuplets read from a file without start and stop marks. Percussion and tablature staves can't be entered yet; the app says so when you try.
- **Playback**, including the mixer and sound libraries.
- **Palettes:** 7 of the 29 default ones. Time signatures, hairpins and other lines, ornaments and the rest aren't there yet.
- **Other search boxes:** symbols, advanced preferences, long menus, plugins, MuseSounds, Learn and online scores.
- **Saving back to `.mscz`:** only MusicXML is written.

Known differences:

- **Engraving differs** from MuseScore's, as [Verovio](https://www.verovio.org) draws the notes.
- **Page numbers can differ** for files without a saved layout, since pagination is then computed. Measures and rehearsal marks are unaffected.
- **Not converted from `.mscz`:** voltas, hairpins, ottavas, pedal lines and similar spanners. Export MusicXML from MuseScore to keep them.
- **Parts** are not separately searchable. Only the full score opens.

## Code map

| Path | Purpose |
|---|---|
| `src/search/` | Ported search logic: parser, lookups, selection and status text, list filters, catalogs |
| `src/edit/` | MusicXML edits, undo history, and note input (`noteInput.ts`, with `rhythm.ts` and `beaming.ts` ported from the original) |
| `src/data/`, `public/templates/` | Real instrument, palette and template data, made by `tools/generate-data.mjs` |
| `src/view/showItem.ts` | Ported panning rules |
| `src/view/scoreView.ts` | Pages, lazy rendering, selection drawing |
| `src/score/` | File import, `.mscx` conversion, score model |
| `src/engine/` | Verovio in a web worker |
| `tests/fixtures/oracle.ts` | Results recorded from the real app |

## Tests

```bash
npm test           # logic and .mscz conversion
npm run test:e2e   # real browser; first run needs: npx playwright install chromium
```

## License

GPL-3.0-only, because the search logic and data are taken from MuseScore Studio (GPL-3.0). Uses
[Verovio](https://github.com/rism-digital/verovio) (LGPL-3.0) and [fflate](https://github.com/101arrowz/fflate) (MIT).
