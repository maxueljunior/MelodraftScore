# How search works in MuseScore Studio: the evidence

Everything below was checked against **MuseScore Studio 4.7.6, build 261022093**, installed at
`C:\Program Files\MuseScore 4` (`MuseScore4.exe`, SHA-256 `c09852c113a183d4…b6c5`). Source links point at tag
[`v4.7.6`](https://github.com/musescore/MuseScore/tree/v4.7.6), commit `96480d5`, the revision the app itself writes
into the files it saves.

Three independent kinds of evidence were used, and each claim says which one backs it:

| Tag | Meaning | Strength |
|---|---|---|
| **[source]** | Read in the upstream code for the exact installed version | What was written |
| **[binary]** | Found in the bytes of the installed executable | What shipped |
| **[run]** | Observed in the real app, driven with real keystrokes | What actually happens |

## 1. "Search" is really one engine plus many list filters

When people say search in MuseScore Studio they mean **Find / Go to** (Ctrl+F). It is a navigation command, not a text
search: it cannot find notes, lyrics or arbitrary text. The other search boxes are plain list filters. See
[section 6](#6-every-other-search-box-in-the-app).

## 2. The path of one keystroke

```
Ctrl+F / Edit menu
  └─ action "find"  ─────────────  notationuiactions.cpp:562, shortcuts.xml:860 (std key 22 = QKeySequence::Find)
       └─ SearchPopupModel  ─────  searchpopupmodel.cpp:38   shows the bar
            └─ SearchPopup.qml  ─  a 50px bar under the score (NotationView.qml:340)

every text change
  └─ SearchPopupModel::search  ──  searchpopupmodel.cpp:43
       1. clearSelection()  ─────  line 50: runs first, so no match means nothing selected
       2. elements()->search()  ─  notationelements.cpp:50
            └─ SearchCommandsParser::parse  ─  searchcommandsparser.cpp:29
       3. select(...)  ──────────  line 55: staff 0 unless note input is active
       4. showItem(first)  ──────  line 57: pans the view
```

| What | Where (v4.7.6) | Tag |
|---|---|---|
| Action title "Find / Go to" | [`notationuiactions.cpp:562-567`](https://github.com/musescore/MuseScore/blob/v4.7.6/src/notationscene/internal/notationuiactions.cpp#L562-L567) | source |
| Edit menu entry | [`appmenumodel.cpp:260`](https://github.com/musescore/MuseScore/blob/v4.7.6/src/appshell/qml/MuseScore/AppShell/appmenumodel.cpp#L260) | source |
| Shortcut | [`shortcuts.xml:860-861`](https://github.com/musescore/MuseScore/blob/v4.7.6/src/app/configs/data/shortcuts.xml#L860-L861) | source, run |
| The bar, and search on every change | [`SearchPopup.qml:109-119`](https://github.com/musescore/MuseScore/blob/v4.7.6/src/notationscene/qml/MuseScore/NotationScene/internal/SearchPopup.qml#L109-L119) | source, binary, run |
| Controller | [`searchpopupmodel.cpp:43-59`](https://github.com/musescore/MuseScore/blob/v4.7.6/src/notationscene/qml/MuseScore/NotationScene/searchpopupmodel.cpp#L43-L59) | source, run |
| Command grammar | [`searchcommandsparser.cpp`](https://github.com/musescore/MuseScore/blob/v4.7.6/src/notation/internal/searchcommandsparser.cpp) | source, run |
| Lookups | [`notationelements.cpp:50-170`](https://github.com/musescore/MuseScore/blob/v4.7.6/src/notation/internal/notationelements.cpp#L50-L170) | source, run |
| Physical measure counting | [`score.cpp:1805-1817`](https://github.com/musescore/MuseScore/blob/v4.7.6/src/engraving/dom/score.cpp#L1805-L1817) | source, run |
| A measure becomes a one-staff range | [`score.cpp:3396-3399, 3548-3569`](https://github.com/musescore/MuseScore/blob/v4.7.6/src/engraving/dom/score.cpp#L3548-L3569) | source, run |
| What to pan to, 3 spatium padding | [`notationinteraction.cpp:8354-8436`](https://github.com/musescore/MuseScore/blob/v4.7.6/src/notation/internal/notationinteraction.cpp#L8354-L8436) | source |
| How the view moves | [`abstractnotationpaintview.cpp:970-1033, 1596-1618`](https://github.com/musescore/MuseScore/blob/v4.7.6/src/notationscene/qml/MuseScore/NotationScene/abstractnotationpaintview.cpp#L970-L1033) | source, run |

### The shipped binary contains this exact UI

The whole of `SearchPopup.qml` from tag `v4.7.6` is embedded in `MuseScore4.exe` as plain text, **byte for byte**: all
3,146 bytes, at file offset 117087932. **[binary]** This ties the source being read to the program installed here.

| File offset | Text |
|---|---|
| 117089627 | `SearchPopupModel {` |
| 117090227 | `Close search` |
| 117090547 | `Find / Go to:` |
| 117090819 | `model.search(newTextValue)` |

**Limit of this evidence:** the C++ parser could not be decompiled here. No decompiler for Windows executables is set up
on this machine, and symbol names like `SearchCommandsParser` are stripped from the binary. That is why the parser is
verified by behaviour instead, in the next section.

## 3. The command grammar, proven against the real app

The parser tries three readings in order and takes the first that fits.

| Reading | Rule | Example |
|---|---|---|
| Measure | Whole text is an unsigned integer, 1-based | `12` |
| Measure range | Exactly two `-`-separated integers with start ≤ end | `3-7` |
| Page | `p` or `P`, then an integer | `p2` |
| Rehearsal mark | Anything else. A leading `r` is stripped, then the first mark **starting with** the text wins, ignoring case | `rA`, `bridge` |

### Test method

A test score was built with traps: a pickup bar so printed and physical numbers differ, plus marks named `Refrain`
(starts with r), `5` (looks like a measure) and `r2` (looks like the prefix). The headless export `-o fixture.mpos` gave
the true layout: 40 measures, pages starting at 1, 14, 26 and 38.

Each query was then typed into the real Find / Go to bar, and the result read from the status bar, which prints the live
selection. **[run]** The full transcription is [`tests/fixtures/oracle.ts`](../tests/fixtures/oracle.ts). The contact
sheets show the raw results: [1-15](evidence/app-queries-01-15.png), [16-30](evidence/app-queries-16-30.png),
[31-45](evidence/app-queries-31-45.png).

![Queries 1 to 15 in the real app](evidence/app-queries-01-15.png)

### What the real app does

| Query | Real result | Why | Surprising? |
|---|---|---|---|
| `5` | Measure 5, **printed as 4** | `crMeasure` counts physical measures, ignoring printed numbers | Yes |
| `3-7` | Measures 3 to 7, first staff, across systems | Range selection | |
| `7-3` | Nothing | Start must be ≤ end. Falls through to a mark named `7-3` | |
| `38-999` | Measure 38 | Each end is looked up alone; a missing end is dropped | Yes |
| `0-3` | Measure 3 | Same: measure 0 does not exist, so the start is dropped | Yes |
| `0`, `41` | Nothing | Out of range | |
| ` 5`, `5 `, `+5`, `05` | Measure 5 | `QString::toUInt` tolerates all of these | Yes |
| `2-`, `-5`, `1-2-3`, `0x10` | Nothing | Not integers, so treated as mark names | |
| `p2`, `P3` | Goes to the page; no highlight | Status bar says just `Page` | |
| `p5`, `p0`, `p`, `p 2`, `p2x` | Nothing | Out of range, or read as a mark name | |
| `a`, `rA` | Mark `A` | Bare names and the `r` prefix both work | |
| `b` | Mark `B`, not `Bridge` | First match in score order | |
| `br` | Mark `Bridge` | Prefix match. `r` is not stripped because it isn't first | |
| `refrain` | **Nothing** | The `r` is stripped, so it looks for "efrain" | **Bug** |
| `rrefrain` | Mark `Refrain` | The workaround | |
| `r` | Mark `Refrain` | Too short to strip, so it means "starts with r" | Yes |
| `r5` | Mark `5` | How to reach a mark that looks like a number | |
| `r2` | Nothing | A mark named `r2` is only reachable as `rr2` | **Bug** |
| `zzz` | Nothing, and **no message** | There is no "not found" feedback at all | Yes |

The `refrain` bug means any mark starting with R, such as Refrain, Reprise or Recap, cannot be found by typing its name.

![Real app: typing "refrain" finds nothing, though the mark exists](evidence/app-refrain-no-match.png)

### Bar behaviour

| Action | Result | Tag |
|---|---|---|
| Enter or Escape | Bar closes and the **selection stays** | source, run |
| After closing | Focus returns to the score (`onClosed` in `NotationView.qml:348`) | source |
| Reopening | **Previous text is kept and selected**, so typing replaces it | run |
| No match | Selection is cleared | source, run |
| A match already on screen | The view does not move | source, run |
| Measure | First staff only, with attached marks highlighted | run |
| No "next match" | Only ever the first match, and Enter closes rather than advances | source, run |

The reopen behaviour is not visible in `SearchPopup.qml`; only the running app shows it.

## 4. Real app and web version, side by side

| | MuseScore Studio 4.7.6 | This project |
|---|---|---|
| `3-7` | ![app](evidence/app-range-3-7.png) | ![web](evidence/web-range-3-7.png) |
| `P3` | ![app](evidence/app-page-P3.png) | ![web](evidence/web-page-P3.png) |
| `RB` / `rB` | ![app](evidence/app-rehearsal-RB.png) | ![web](evidence/web-rehearsal-rB.png) |
| `refrain` (deliberately fixed here) | ![app](evidence/app-refrain-no-match.png) | ![web](evidence/web-refrain-found.png) |

The engraving differs because a different engine draws the notes.

## 5. How the web version was checked against the real app

| Check | Reference | Result |
|---|---|---|
| All 45 queries in a real browser, comparing status text, from `.musicxml`, native `.mscz` and the app's own export | The real app's status bar | 42 identical, 3 deliberate differences (below) |
| Pages of the test score | App's `-o .mpos` export | 13, 12, 12, 3 measures: identical |
| Large real score (`Big_Score.mscz`, shipped with the app) | App's `-o .mpos` export | 216 measures on 27 pages of 8: identical |
| `.mscz` conversion, note by note | App's own MusicXML export | 25 parts × 216 bars, plus a fixture with tuplets, ties, voices, transposition, and key and time changes: identical |
| Edits, exported from the web app and opened in the real app | The real app reading the file and exporting it again | Dynamics, articulations, slur, clef, key, tempo, text, rehearsal mark, barlines, repeat and an added instrument: all preserved, with no pitch changed |

**The three deliberate differences**, each fixing a bug in the original:

- Going to the *last* measure, the real status bar says `End measure: 41; End beat: 1` for a 40-measure score. The
  selection itself is measure 40, so this project shows `End measure: 40; End beat: 4`.
- `refrain` and `r2` find nothing in the real app. Here, the full text is tried when the original reading finds nothing,
  so they find their marks. Every query that found something in the real app still gives the same result.

The real-app comparison found real bugs in this project that simple tests had missed: drums treated as pitched, the
contrabass clef, a 216-measure score collapsing onto one page, page margins too narrow for the panning rule, and a
repeat sign lost on import because a newly added part did not carry it.

### Note input

`tools/record-note-input.ps1` typed 36 key sequences into MuseScore Studio 4.7.6, and the app's own export became
`tests/fixtures/note-input/golden.json`. `tests/unit/noteInput.test.ts` replays the same keys on the same starting score.

| Check | Result |
|---|---|
| Notes, rests, durations, dots, ties, accidentals and voices, per scenario | 36 of 36 identical |
| `<beam>` values, per note in every scenario's bars | Identical |
| Our saved score imported into the real app, then exported again | 36 of 36 identical, 100 of 100 bars present |

To repeat the import: set `NOTE_INPUT_OUT` to a path and run that test, then `MuseScore4.exe -o out.mscz <path>` and
`MuseScore4.exe -o again.musicxml out.mscz`.

Known limits of this evidence:

- **Beams on screen:** the real app breaks inner beams at some positions automatically, but doesn't write those breaks in
  its MusicXML. We write what it writes, so a run like 16th, 16th, 32nd, 32nd keeps its second beam unbroken.
- **Not in the recording, so taken from the source only:** Right, Redo, mouse entry, cutting a note in another position
  (`handleOverlappingChordRest`), and pickup bars.
- **Accidentals already implied by the bar:** pressing sharp on a note that would be sharp anyway shows the accidental in the
  real app. We save it as `cautionary="yes"`, so it survives later edits, and an importer may draw it in parentheses.

### Tuplets in note input (2026-11-05)

The same recorder typed 25 more key sequences (`tests/fixtures/note-input/tuplets.json`) into a fresh copy of the base
score: Ctrl+2 to Ctrl+9 on quarters, halves, a whole, a dotted quarter, in 3/4, 6/8 and 2/4, in voice 2, on an
existing note, on a rest shorter than the input duration, at the end of a bar, a quarter inside a triplet, a note longer
than what's left of the tuplet, overwriting a triplet, Left inside one, accidentals, and undo. The app's own export is
`tuplets.recorded.export.musicxml`, and `tuplets.golden.json` comes from it. The test replays the keys on
`base.musicxml` from scratch.

| Check | Result |
|---|---|
| Notes, rests, durations, ties, accidentals, `<time-modification>` (with `<normal-type>`), tuplet start and stop, `bracket` | 25 of 25 identical |
| `<beam>` values, per note | Identical in all 26 bars |
| Our saved score imported into the real app, then exported again | 21 of 25 identical to the golden. The other 4 are the 2:2, 3:3, 4:4 and 8:8 tuplets, which have no `<time-modification>`: the real app's import drops them. Its own export loses them the same way, so after that round trip ours and its own are 25 of 25 identical |
| Browser: Ctrl+3, then C D E, then Quintuplet from the toolbar menu, saved | Drawn as two tuplets, saved as expected (`tests/e2e/noteInput.spec.ts`) |

What the recording showed that the plan didn't say, now in `docs/note-input-plan.md`:

- After Ctrl+N the input duration stays the tuplet's unit, so the next note after a triplet of eighths is an eighth.
- Undo restores the duration the edit started with (UndoMacro keeps the whole input state).
- A pitch past MIDI 127 is ignored, which the scenarios reached by climbing octaves. This applies to all note input,
  not only tuplets, and was missing before.
- Overwriting from a tuplet's first note writes inside the tuplet: a half became `q. 3:2` plus a tied eighth.

Not compared with the real app, taken from the source only: overwriting a tuplet from a note before it (deleted whole,
the rest of it becomes rests), the "Cannot create tuplet" message, the toolbar menu itself (the real one is a dropdown
of the same actions), and a long value entered inside a tuplet that needs two values (the original puts the second one
outside the tuplet, overlapping it; here it stays inside). Ctrl+2 to Ctrl+9 were sent by Playwright, not by a physical
keyboard, so Chrome's own Ctrl+number tab shortcuts were not tested against them.

## 6. Every other search box in the app

All of these filter a list as you type. **[source]**

| Search box | Matches on | How | Where | In this project |
|---|---|---|---|---|
| Recent scores | Score name | Contains, ignoring case | [`ScoresListView.qml:75-79`](https://github.com/musescore/MuseScore/blob/v4.7.6/src/project/qml/MuseScore/Project/ScoresListView.qml#L75-L79) | **Yes** |
| Shortcuts | Action code + title + description + keys | Contains, ignoring case | [`shortcutsmodel.cpp:57-62`](https://github.com/musescore/MuseScore/blob/v4.7.6/src/framework/shortcuts/qml/Muse/Shortcuts/shortcutsmodel.cpp#L57-L62) | **Yes** |
| Palettes | Cell name, or its palette's name | Contains, ignoring case | [`palettemodel.cpp:1126`](https://github.com/musescore/MuseScore/blob/v4.7.6/src/palette/internal/palettemodel.cpp#L1126), [`paletteprovider.cpp:628`](https://github.com/musescore/MuseScore/blob/v4.7.6/src/palette/internal/paletteprovider.cpp#L628) | **Partly**: 7 of the 29 default palettes |
| Add instruments | Track name, sorted by match position | Contains, ignoring case | [`instrumentlistmodel.cpp:320-337, 502`](https://github.com/musescore/MuseScore/blob/v4.7.6/src/instrumentsscene/qml/MuseScore/InstrumentsScene/internal/instrumentlistmodel.cpp#L502) | **Yes**: all 616 searchable instruments |
| Symbols dialog | Symbol name | Contains, ignoring case | `symboldialog.cpp:65` | No |
| Advanced preferences | Setting description | Contains | `AdvancedPreferencesPage.qml:83` | No |
| New score templates | Template title, or its category | Contains, ignoring case | [`templatesmodel.cpp:221`](https://github.com/musescore/MuseScore/blob/v4.7.6/src/project/qml/MuseScore/Project/internal/NewScore/templatesmodel.cpp#L221) | **Yes**: all 41 templates |
| Plugins, MuseSounds, Learn, online scores | Their own catalogs | Per model | `PluginsPage.qml:93`, `MuseSoundsPage.qml:101`, `LearnPage.qml:108` | No: online services |
| Long menus | Item title | Filter | `StyledMenu.qml:304` | No |

Most list filters share one rule, `CompareType::Contains` in
[`SortFilterProxyModel::filterAcceptsRow`](https://github.com/musescore/MuseScore/blob/v4.7.6/src/framework/uicomponents/qml/Muse/UiComponents/sortfilterproxymodel.cpp).

## 7. What was not verified

- **Multimeasure rests** (`coveringMMRestOrThis`) are ported from source and unit tested, but not compared with the real app.
- **Note input mode** uses the active staff in the real app. The web version has no note input, so Find / Go to always uses the first staff. Not run.
- **Palette and instrument search rules** come from the source. The search boxes themselves were not compared with the real app query by query, as Find / Go to was. Their edits were: see section 5.
- **The order instruments are listed in** is the source file's order. The real dialog also sorts by score order and combines transpositions of one instrument into a single row.
- **Parser inputs not typed into the real app**, such as `-0` or `1,000`, follow the documented `QString::toUInt` rules.
- **Panning positions** were compared by rule and by eye, not pixel by pixel. The two engines lay out differently.

## 8. Can MuseScore itself run in the browser? (Phase 0, in progress)

**Status on 2026-11-05: it builds, runs and lays out music at the same positions as the real app in 6 of the 8 test scores.** All of these are file exports, and the comparison turns off a web-only migration of pre-4.0 scores. The other 2 scores differ because of text fonts. No page image matches exactly, and in the page checked by eye the difference is in the text. The scripts are in `tools/engine-probe/`.

Toolchain: Emscripten 4.0.7 and Qt 6.10.2 `wasm_singlethread`, the versions in upstream's `buildscripts/ci/linux/setup.sh` and `build_wasm.yml`. The installed `Qt6Core.dll` is also 6.10.2.0 **[binary]**.

### Upstream's web target does not build at v4.7.6

`MUSESCORE_BUILD_CONFIGURATION=app-web` stops at configure: `src/web/appshell/CMakeLists.txt:21` calls `declare_module`, which no longer exists **[run]**. The public GitHub API listed 9 runs of `build_wasm.yml`. The last `master` success was 2025-09-30, and the last success on any branch was 2026-01-08 **[run]**. The workflow's `pull_request` trigger is commented out **[source]**.

### What it took to build and start

`tools/engine-probe/overlay/` holds 29 changed files, copied over the tag before each build. One of them, `projectmigrator.cpp`, only adds the comparison switch described below. With `exportCurrent` and the import/export modules on, the build finishes (`ninja exit 0`) and no module had to be turned back off **[run]**. The `.wasm` with function names is 104,060,180 bytes, 32,619,811 with `gzip -9` **[run]**. The log also shows `failed coped ... MS Basic.sf3` **[run]**. The build sets `MUE_DOWNLOAD_SOUNDFONT=OFF`, which is the likely reason, but that was not confirmed.

| Problem | Where |
|---|---|
| Removed CMake macro | `src/web/appshell/CMakeLists.txt` |
| Web classes behind their interfaces | `webinteractive`, `webaudiodriver`, `websoundfontcontroller` |
| Global dependency injection replaced by contexts | `src/web/appshell`, `src/web/appjs` |
| `QProcess` and `QSslSocket` do not exist on WebAssembly | `engraving/api/v1/util`, `app/main.cpp` |
| Cloud "convert to score" service called with no implementation: crash on start | `project/projectmodule.cpp` |
| `src/app` used the desktop shell's headers with the web shell's objects: wrong vtable, crash on start | `guiapp`, `appfactory` |
| Window left at 1% opacity; `HEAPU8` no longer exported | `guiapp.cpp`, `SetupQt6.cmake` |

Everything else compiled without changes, including `engraving`, `notation`, `notationscene`, `palette` and `inspector` **[run]**.

### What was observed

All in headless Chromium with software rendering, served from localhost. Fixture: `tests/fixtures/rich-fixture.mscz`.

| What | Result | Tag |
|---|---|---|
| `.wasm` without import/export modules or function names | 81,121,685 bytes, 29,834,843 with `gzip -9` | **[run]** |
| App ready, with function names (94 MB), no network delay | About 3 s | **[run]** |
| The call that opens the 44 KB fixture | 376 ms, and the file's size is not representative | **[run]** |
| WebAssembly memory after typing | 157 MB | **[run]** |
| Toolbars, palette list, Layout and Properties tabs, score | Drawn | **[run]**, by eye |
| `n`, `5`, `c`, `d`, `e`, `f` | Reach `note-input-by-note-name`, `pad-note-4`, `note-c`...; layout recalculates and the tab shows `*current` | **[run]** |

### Comparison with the real app

The installed MuseScore Studio 4.7.6 (`-o`) and the web build (`exportCurrent`) exported the same scores. All numbers here are **[run]**. In the table below the web build does not migrate pre-4.0 scores, to match `-o` (`NO_MIGRATION=1` for `web-export.mjs`). Reports are in `.cache/phase0/cmp/`, which is not under version control.

| Score | Saved by | `.mpos` identical | `.spos` identical | `.musicxml` lines that differ |
|---|---|---|---|---|
| `base` | 4.7.6 | 100 of 100 | 100 of 100 | 0 of 937 |
| `search-fixture` | 4.7.6 | 40 of 40 | 157 of 157 | 0 of 3,618 |
| `All_Dudes` | 2.0.2 | 37 of 37 | 200 of 200 | 0 of 4,150 |
| `Reunion` | 3.0.0 | 23 of 23 | 158 of 158 | 0 of 5,459 |
| `Triumph` | 2.0.2 | 81 of 81 | 357 of 357 | 1 of 5,329 |
| `goldberg` (119 pages) | 2.1.0 | 990 of 990 | 11,123 of 11,123 | 0 of 279,686 |
| `rich-fixture` | 4.7.6 | 3 of 8, off by up to 12 | 3 of 25, off by up to 12 | 39 of 890 |
| `Amazing_grace` | 2.0.2 | 0 of 17, off by up to 264 | 0 of 65, off by up to 780 | 348 of 3,517 |

Playback events matched in all of these. The `Triumph` line that differs is the `default-y` of a coda (1.75 in the real app, 7.57 on the web).

Each difference was traced with a test:

| Cause | Test | Result |
|---|---|---|
| The web build migrates pre-4.0 scores without asking; `-o` does not. Upstream does this on purpose: `projectmigrator.cpp` skips the dialog when synchronous dialogs aren't available | A switch for this comparison (`__parityNoMigration`) | Before: 0 identical in `All_Dudes`, `Reunion`, `Triumph`. After: all identical. `goldberg` was only exported with the switch on; the empty `goldberg-119` files from the run without it were not investigated |
| Width of the instrument name in `rich-fixture`, which moves the system's left margin | Name removed in both apps (`rich-noname`) | 8 of 8 and 25 of 25 identical, 0 MusicXML lines differ |
| The `♭` in that name | Replaced with `b` in both apps (`rich-noflat`) | Still off by 12. **This suspicion was wrong** |
| Times New Roman, a Windows font, in `Amazing_grace` | Replaced with Edwin in both apps (`amazing-edwin`) | Largest offset falls from 780 to 12. Still not identical, and the offset is the same size as the instrument name's. That link was not tested |

Text is the difference that remains:

- **Text width:** `QFontProvider` measures text with `QFontMetricsF` **[source]**. Why the widths differ was not established. The two builds use different platforms, so a different Qt font engine is the likely reason, but this is not confirmed.
- **Pixels:** no page matches exactly at the real app's resolution. On the 11 pages of the 5 smaller scores whose positions match, between 851 and 270,851 of 134,640,000 pixels change. The image of `Reunion`, page 1, shows the difference only in text. Other pages weren't checked by eye. Pixels and SVG of `goldberg` weren't compared on this build.
- **SVG:** most lines change position, so the drawing order differs too, and its effect wasn't measured. Compared as sets of lines, the differences in `All_Dudes`, `Reunion` and `Triumph` are in text classes and a few line elements with labels (hairpin, ottava, volta, glissando). The cause in those line elements wasn't checked. `base` and `search-fixture` differ only in text classes and rehearsal marks.

Not compared at all: what the real app's dialog does to a pre-4.0 score, how the score looks on screen, and any interactive behavior beyond the keys listed under "What was observed".

**Time to open on the web**, on localhost: 181 ms to 524 ms for the 7 smaller scores, and about 4 s to 5 s for `goldberg` (153 KB, 119 pages).

### `src/engraving` without Qt

Upstream's `tools/check_build_without_qt` was built with Emscripten and no Qt (`build-noqt.sh`) **[run]**. 445 of 447 steps ran, and `libengraving.a` (34.7 MB) was produced. One file failed: `exportmusicxml.cpp:6033` uses `ushort`, a Qt type, so the test program did not link and nothing was run. Its font provider is a stub, so a real layout would still need a real font provider, and text width is exactly where the two apps differ.

### Both versions running

`tools/engine-probe/check-versions.mjs` opened `tests/fixtures/rich-fixture.mscz` in both versions, in headless Chromium, with no page errors **[run]**. In the WebAssembly version the score was opened through the page's own file picker, and `n`, `5`, `c`, `d` entered notes, confirmed in the log and the screenshot. The page was ready in about 3.5 s on localhost. This is a check that both run, not a comparison with the real app.

Its file picker and drop area are on our page, not in the app. Drag and drop was not tested.

### Saving, menus and shortcuts

**Status on 2026-11-05: the same keys give the same score in both apps.** The scripts are in `tools/engine-probe/keys/`. All numbers are **[run]**.

Causes of the three defects:

| Defect | Cause | Fix in the overlay |
|---|---|---|
| Empty menu titles | `src/web/appshell/qml/AppMenuBar.qml` reads `model.itemRole`, but the model's role is called `item` | Read `model.item` |
| Undo, redo, cut, copy, paste, delete and `Esc` ignored | `shortcuts.xml` binds them to `action://undo` and the others, which only the desktop shell registers | The same actions and handlers in the web shell |
| No way to save | Nothing in the page received the saved bytes, the save dialog is synchronous, and the location-type dialog can't run | The page writes the bytes; the dialogs are replaced as described below |

Testing also found three defects that were not on the list, all fixed:

| Defect | Cause | Fix |
|---|---|---|
| The View menu did not open | `dock-restore-default-layout` isn't registered on the web, so its menu item was null (`TypeError: Cannot read property 'icon' of null`) | Item removed until the web shell has docks |
| After 15 menus the whole app went blank, while still taking input | Each popup gets a WebGL context that Qt never releases. Chrome keeps 16 per page and drops the oldest, which is the main window. Measured: context #1 was lost on the 16th menu | The page releases the contexts of canvases that have left the document. After 60 menus, the main context is intact and the score's pixels are unchanged |
| A second score changed the page's status and save target, while the app stayed on the first score | `openProject` calls `openNewWindow`, which here only creates a context | A new browser tab, where the user picks the file |

**Comparison with the real app.** `run-real.ps1` typed 14 key sequences into the installed app, one fresh process and score copy each, and saved with `Ctrl+S`. `run-web.mjs` did the same in Chrome. `compare.mjs` then compared the archives file by file, ignoring the random `<eid>` values and the name of the `.mscx` inside.

| File in the `.mscz` | Identical |
|---|---|
| The score (`.mscx`) | 14 of 14 |
| `score_style.mss`, `viewsettings.json`, `automation.json`, `META-INF/container.xml` | 14 of 14 each |
| `audiosettings.json` | 0 of 14 |
| `Thumbnails/thumbnail.png` | 0 of 14 |

The scenarios: saving unchanged, saving after notes, undo (twice, and back to the start), redo with `Ctrl+Y` and with `Ctrl+Shift+Z`, `Esc` leaving note input, `Esc` clearing the selection, deleting a note, deleting a range, copy and paste of a note and of a range, cut and paste of a range, and select all then delete. The scenarios really change the music: there are 10 different scores among the 14, with the same hash in both apps, and the pasted notes are there (`72 74 76 77` then `74 76 77` in bar 2).

Other checks against the real app:

| Check | Result |
|---|---|
| The real app's `-o` on 2 scores saved by the web, and on the same 2 saved by the real app | 0 MusicXML lines differ |
| Undo after `Esc` turns note input back on, which looked like a defect | Same in the real app's screenshot |
| Items shared by the `File`, `Edit` and `View` menus, by eye | Same titles and shortcuts, including `Ctrl+Y; Alt+Shift+Backspace; Ctrl+Shift+Z`. Which items are enabled was not compared, because the selection differed. `Add`, `Format` and `Tools` were photographed but not compared |
| `.mpos`, `.spos`, `.musicxml` of `base` on the final build | Byte-identical to the real app's |

**Save paths**, in `check-save.mjs`, 33 of 33 passing. The browser's pickers can't be scripted, so the test replaces them with functions that return real file handles from the browser's private file system. Everything after the picker runs for real. Covered: saving over the opened file with no prompt, imports and pre-4.0 scores asking for a location and leaving the original alone, cancelling, Save as, Save a copy and Save selection with their suggested names, File > Open, Edit > Undo by mouse, the warning when leaving with unsaved work, and a second score. These follow the source, not a recording: the real app's dialogs were not driven.

What is different from the real app:

- **`audiosettings.json`:** the real app fills in tracks and effects when it opens a score, and the web has no audio. A score with no settings stays empty. A score with settings keeps them when saved on the web, with the two tracks swapped and default values written out (10 differences, on `base` after the real app saved it). Playback of such a file in the real app was not tested.
- **Thumbnail:** differs in every score. Not checked by eye; the text difference above is the likely reason.
- **Order of the dialog:** the real app asks for a location, then writes. The web writes to memory, then asks. Cancelling restores the unsaved mark, but after a cancelled Save as the app's internal path has changed, so the next `Ctrl+S` asks again.
- **Backup:** the real app can keep a `.mscbackup`. The web logs `failed to create backup directory: /mu/temp/.mscbackup` on each save and saves anyway. The cause was not investigated.
- **Second score:** a new tab where the user picks the file again, not a new window with the file already chosen. Each tab loads the app again.
- **Menus:** `Plugins` and `Help` are missing, and so are Save to cloud, Publish online, Convert file and Print in File, and Full screen, Workspaces and Restore the default layout in View. (Mixer and Playback setup were added in item 1d; New, Open recent, Close, Project properties, Parts… and Quit in item 2b, see "File: New, Open recent, Close, Project properties, Parts… and Quit"; Export in item 2c, see "File > Export"; Print in item 2d; Preferences in Edit in item 2e1, see "Edit > Preferences and the other languages".) The panel check marks in View are not shown.

Not tested:

- Browsers other than Chrome. Firefox and Safari have no file handles, so saving falls back to a download, and that path was tested only by removing the picker in Chrome. Qt also uses a different clipboard path outside Chrome.
- Playwright's headless shell can't paste: it has no `window.chrome`, so Qt takes the other clipboard path and `Ctrl+V` never reaches the app. This is why `run-web.mjs` uses real Chrome.
- The browser's real file pickers, clicked by a person. (Their options and the user's gesture were checked in item 2a; see "Opening every format, and the browser's real file dialogs".)
- Pasting between the web and the real app, or between two tabs.
- Selecting with the mouse. All scenarios use the keyboard.
- Whether the panel items in View do anything, `Alt+F` and the other menu keys, and shortcuts Chrome may keep for itself, such as `Ctrl+N` and `Ctrl+W`.
- Text editing with copy and paste, and Paste half, Paste double and Swap.
- Autosave. It writes only to the in-memory file system, so it can't recover from a closed tab.

### Load time, memory and key response (2026-11-05)

**Status: measured in Chrome with a simulated network and a slowed-down processor. Not yet on a real phone or tablet.** Scripts: `tools/engine-probe/measure-load.mjs`, `summarize-load.mjs` and `probe-touch.mjs`. Reports are in `.cache/load/`, which is not under version control. All numbers are **[run]**, one run each.

Setup: real Chrome 156, headless, software WebGL (SwiftShader), cold cache, on a Ryzen 7 7735HS with 15 GB. The network and processor limits come from the DevTools protocol (`Network.emulateNetworkConditions`, `Emulation.setCPUThrottlingRate`), with DevTools' presets: **fast 4G** 1.01 MB/s and 165 ms, **slow 4G** 0.18 MB/s and 563 ms. "gzip" is `COMPRESS=gzip` on our server, as an ordinary web host would send it; "raw" is how `npm run dev:wasm` serves today. Score: `rich-fixture.mscz` (44 KB), except where `goldberg` (119 pages) is named.

| Run | Downloaded (MB) | `.wasm` downloaded (s) | App ready (s) | Score drawn after opening (s) | Ready + score (s) | Key to screen, median / max (ms) | Event Timing, median / max (ms) | Wasm memory (MB) | Page process, private (MB) | GPU process, private (MB) |
|---|---|---|---|---|---|---|---|---|---|---|
| No limits, raw | 104.3 | 0.8 | 4.1 | 0.6 | 4.7 | 33 / 88 | 64 / 88 | 157 | 416 | 251 |
| Fast 4G, CPU ×4, raw | 104.4 | 106.2 | 120.3 | 1.6 | 121.9 | 137 / 346 | 160 / 224 | 157 | 389 | 250 |
| Fast 4G, CPU ×6, raw | 104.4 | 106.4 | 131.0 | 2.4 | 133.5 | 249 / 440 | 264 / 328 | 157 | 390 | 250 |
| Slow 4G, CPU ×4, raw | about 104 | not recorded | 604.3 | 1.6 | 605.8 | 128 / 257 | 160 / 184 | 157 | 396 | 241 |
| Fast 4G, CPU ×4, gzip | 32.9 | 34.9 | 49.3 | 1.6 | 50.9 | 124 / 322 | 144 / 224 | 157 | 387 | 250 |
| Fast 4G, CPU ×6, gzip | 32.9 | 35.3 | 61.7 | 2.5 | 64.1 | 232 / 534 | 248 / 352 | 157 | 387 | 242 |
| Slow 4G, CPU ×4, gzip | 32.9 | 190.1 | 204.2 | 1.6 | 205.8 | 128 / 256 | 152 / 200 | 157 | 390 | 250 |
| No network limit, CPU ×4, gzip, `goldberg` | 32.8 | 1.5 | 16.1 | 32.6 | 48.7 | 178 / 616 | 200 / 312 | 325 | 558 | 241 |
| Fast 4G, CPU ×6, gzip, phone screen (412×915, touch) | 32.9 | 35.2 | 62.1 | 2.4 | 64.5 | not typed | not typed | 188 | 417 | 272 |

What the columns mean:

- **App ready:** from the start of navigation to the app's `onLoaded`, when our "Open score" button turns on.
- **Score drawn after opening:** from choosing the file to the last frame the app drew for it. "Ready + score" adds the two: a user who opens a score as soon as the app is ready.
- **Key to screen:** for each of `Ctrl+Home n 5 c d e f g a Esc`, from the browser's `keydown` to the last WebGL draw call it caused. The app draws only in WebGL, so this is when the result is on its way to the screen. **Event Timing** is the browser's own measure of the same keys, to the next paint (the basis of Chrome's INP). The screenshots confirm the notes were entered.
- **Memory:** the WebAssembly heap, and what Windows reports as private bytes for the page's renderer process and for the GPU process. The page process includes the heap.
- In the slow 4G raw run the `.wasm` entry is missing from the browser's resource list (see the injected script below); the app started 592 s after navigation.

What the numbers say:

- **The download is the largest cost.** Raw, the 104 MB `.wasm` takes 106 s on fast 4G and about 10 minutes on slow 4G. With gzip it is 32.9 MB: 35 s and 190 s.
- **The `.wasm` already compiles while it downloads.** The Emscripten loader calls `WebAssembly.instantiateStreaming`, and Qt's loader doesn't replace it (`config.qt.module` is unset) **[source]**. In every run MuseScore's first log line came 1.5 to 3 s after the download ended **[run]**. Item 2's "compile while downloading" is already done.
- **Starting takes 14 s after the download with CPU ×4 and 25 to 26 s with ×6**, against 3 s with no limit. After the 1.5 to 3 s before MuseScore's first log line, a little under half is the modules' setup and a little over half is the QML main window: `GuiApp` logs "Detecting problems with graphics api" and waits for the first rendered frame before logging "No problems detected" (7 s at ×4, 12 to 13 s at ×6, 1.3 s with no limit). This is not a separate check that can be dropped: it is the time to the first frame **[source]**, `src/app/internal/guiapp.cpp`.
- **Typing stays usable when slowed down:** a median of 124 to 137 ms per key with CPU ×4 and 232 to 249 ms with ×6, the slowest key 534 ms. With `goldberg` and ×4, the median is 178 ms and one key took 616 ms.
- **Memory:** the WebAssembly heap is 157 MB with the small score and 325 MB with `goldberg`. The page process reaches about 390 to 560 MB, and the GPU process about 250 MB.
- **No browser cache headers** at the time of these runs. Fixed since; see "Smaller download and browser cache" below.

**Phone screen in Chrome's emulation** (`probe-touch.mjs`, 412×915 at 2.625×, touch): the app loads and draws, but the desktop layout is cramped. The palette panel takes about two thirds of the width and the score shows as a strip on the right. A tap reaches the app: tapping "Add palettes" opened its popup, a tap outside closed it, and a tap on "Clefs" expanded that palette. A tap on the staff scrolled the score with no visible selection, so selecting with a tap is **not confirmed**. The on-screen keyboard can't be tested in emulation.

**Opened at a network address over plain http,** as a phone on the same Wi-Fi would see it (`http://phone.test:8092/`, mapped to this computer): the page is not a secure context. The app still loads, opens a score and takes taps, but `showSaveFilePicker` and `navigator.clipboard` are missing, so saving falls back to a download and Qt's clipboard path changes. The audio worklet fails to start (`Cannot read properties of undefined (reading 'addModule')`), on top of the missing `MuseAudio.js`. A real phone test needs HTTPS for these to work.

**Injected script on this computer.** Kaspersky (`avp.exe`) injects `main.js?attr=…` into http pages, even on localhost, and it polls `from?get&nocache=…` every 2 s. It was present in every run. The requests are small, and the raw `.wasm` came in at the throttled rate (104 MB in 106 s, against 103 s expected), so the timings above are barely affected. They filled the browser's default list of 250 resource timings during the slow raw download; `measure-load.mjs` now enlarges it. The earlier localhost timings in this section were also taken with this software running.

Not measured:

- **A real phone or tablet**, including Safari on an iPhone or iPad. No device is connected to this computer, and `adb` isn't installed.
- Real GPU rendering: all runs use software WebGL.
- Repeat visits with a warm cache, Brotli, and a `.wasm` without function names (item 2). Measured since; see below.
- More than one run per setting, so there is no spread.

### Smaller download and browser cache (2026-11-05)

**Status: the first visit downloads 21.8 MB instead of 104 MB, and a second visit downloads 2 KB. Measured with the same simulation as above, not on a device.** All numbers are **[run]**, one run each unless stated. Reports are in `.cache/load2/`.

What changed:

| Change | How | Effect |
|---|---|---|
| No function names in the served `.wasm` | `tools/engine-probe/strip-names.sh` removes the `name` custom section with `llvm-objcopy`. The code and data sections are untouched. The copy with names is kept in `.cache/phase0/out/MuseScoreStudio.names.wasm`, for reading crash stacks. `rebuild.sh` now runs it after each build | 104.1 MB to 85.5 MB. The `name` section was 18.6 MB |
| Compressed copies made ahead of time | `tools/engine-probe/precompress.mjs` writes `.gz` (level 9), `.br` (quality 11, window 24) and `.zst` (level 19, window 8 MB, the browsers' limit) next to each file. Brotli takes 229 s for the `.wasm`, so it can't be done on request. `rebuild.sh` runs it too | See the next table |
| The server picks the smallest encoding the browser accepts | `serve.mjs`: `COMPRESS` lists the allowed encodings, by default `zstd,br,gzip`; `none` sends files as they are | Brotli when Chrome offers it |
| Cache headers | `Cache-Control: no-cache`, `ETag` (size, date and encoding) and `Last-Modified`, with a `304` answer when the file hasn't changed. "no-cache" makes the browser keep its copy and ask each time; a long `max-age` would keep an old `.wasm`, because the file names never change between builds | A second visit costs one small request per file |

Size of `MuseScoreStudio.wasm` without names:

| Encoding | Bytes | MB |
|---|---|---|
| none | 85,511,862 | 85.5 |
| gzip | 31,054,946 | 31.1 |
| zstd | 23,538,877 | 23.5 |
| Brotli | 21,741,123 | 21.7 |

Before, with names: 104.1 MB raw and 32.6 to 32.9 MB with gzip. The names compress so well that removing them saves only about 1.8 MB once gzipped; most of the gain comes from Brotli. Each encoding sent by the server decodes to the same bytes as the `.wasm` (checked with Node's decoders).

**Which encoding a browser gets** (Chrome 156, `Accept-Encoding` recorded by a test server): on `http://localhost`, `gzip, deflate, br, zstd`. On a plain-http network address (`http://phone.test`, mapped to this computer, as a phone on the same Wi-Fi would see it), only `gzip, deflate`. So a device opening this computer over plain http gets the 31.1 MB gzip copy; Brotli needs HTTPS. Safari and Firefox were not checked.

Measured with `measure-load.mjs`, the same score, machine and presets as the table above:

| Run | Downloaded (MB) | `.wasm` downloaded (s) | App ready (s) | Score drawn after opening (s) | Ready + score (s) | Key to screen, median / max (ms) | Wasm memory (MB) |
|---|---|---|---|---|---|---|---|
| No limits, Brotli | 21.8 | 1.2 | 3.9 | 0.7 | 4.6 | 36 / 76 | 157 |
| Fast 4G, CPU ×4, Brotli | 21.8 | 24.2 | 38.5 | 1.6 | 40.1 | 131 / 247 | 157 |
| Fast 4G, CPU ×6, Brotli | 21.8 | 24.3 | 48.4 | 2.8 | 51.3 | 253 / 518 | 157 |
| Slow 4G, CPU ×4, Brotli | 21.8 | 127.9 | 141.6 | 1.6 | 143.2 | 123 / 307 | 157 |
| Fast 4G, CPU ×4, gzip only (as over plain http) | 31.1 | 33.1 | 47.0 | 1.7 | 48.6 | 124 / 265 | 157 |
| Fast 4G, CPU ×4, Brotli, **second visit** | 0.002 | 2.1 | 13.0 | 1.7 | 14.7 | 122 / 337 | 157 |
| Slow 4G, CPU ×4, Brotli, **second visit**, two runs | 0.002 | 5.8 and 5.5 | 26.5 and 16.2 | 2.5 and 1.5 | 29.0 and 17.7 | 231 / 470 and 214 / 420 | 157 |

Compared with the table above, with the same network and processor:

| Setting | Before (raw, then gzip) | Now, first visit (Brotli) | Now, second visit |
|---|---|---|---|
| Fast 4G, CPU ×4 | 120.3 s, 49.3 s | 38.5 s | 13.0 s |
| Fast 4G, CPU ×6 | 131.0 s, 61.7 s | 48.4 s | not measured |
| Slow 4G, CPU ×4 | 604.3 s, 204.2 s | 141.6 s | 16.2 to 26.5 s |

What the numbers say:

- **First visit:** the download is now 24 s on fast 4G and 128 s on slow 4G. After it, starting still takes 14 s with CPU ×4 and 24 s with ×6, as before. The start is now the larger part on fast 4G.
- **Second visit:** every file comes back as a `304` with 300 bytes, and the app is ready in 13 s on fast 4G, all of it starting time. The gap between the `.wasm` arriving and the app being ready is about 3 s shorter than on the first visit (10.9 s against 14.3 s). Chrome's cache of compiled WebAssembly code is a likely reason, not confirmed.
- **The second visit with slow 4G varied** from 16.2 to 26.5 s, and in both runs the keys were slower (median 214 and 231 ms) than in every other run with CPU ×4 (122 to 131 ms). The cause was not found. It does not come from the network: no requests are made while typing.
- **Typing and memory did not change:** the same 157 MB of WebAssembly memory and the same key times as before, within the spread of single runs.

**The test browser's default profile does not keep the `.wasm`.** The first second-visit runs used Playwright's `newContext()`, which behaves like an incognito window. In those runs the small files came back as `304`, but the 21.7 MB `.wasm` downloaded again in full (37.7 s and 141.8 s). With a profile on disk, as an ordinary user has, it came from the cache. That the in-memory cache is too small for a file of this size is an **[inference]**; the two outcomes are **[run]**. `measure-load.mjs --warm` now uses a profile on disk. **A person using a private window, or a browser with a small cache, will download the `.wasm` on every visit.**

**Behaviour unchanged** with the stripped `.wasm` served with Brotli: `run-web.mjs` and `compare.mjs` against the real app's saved files: `.mscx` identical in 14 of 14 (thumbnail and `audiosettings.json` differ as before); `check-save.mjs`: 33 of 33.

Not done or not measured:

- **A real phone or tablet.** Still not done, as above.
- **A Service Worker, so the app works with no network on the second visit,** or so the `.wasm` is kept when the browser cache is small. Not tried.
- **`wasm-opt` with size settings** (`-Oz`) on the final `.wasm`. Not tried: it could change the generated code, and would need the behaviour checks again.
- **What the 36 MB data section holds** (probably fonts and Qt resources, which the start could load later). Not examined.
- Safari and Firefox: which encodings they accept, and whether they keep the `.wasm`.

### Audio and playback (2026-11-05)

**Status: the WebAssembly version plays the score with sound, and what it plays matches the real app's audio export of the same score.** Compared with the export, not with the real app's live playback. One score, `rich-fixture`, two runs. Reports are in `.cache/audio/`.

**Why `MuseAudio.js` was missing.** The audio engine is not part of the app build. It is a separate CMake project, `src/web/audioengine`, which upstream's CI builds after the app (`buildscripts/ci/wasm/build.sh`, "BUILD MuseAudio") **[source]**. `build-app-web.sh` only ran the app's build, so the page asked for `MuseAudio.js` and got a 404. That project no longer builds at `v4.7.6` either **[run]**.

How the pieces fit **[source]**: the app (`MuseScoreStudio.wasm`) only holds a facade of the audio module. The engine (FluidSynth, mixer, sequencer) is `MuseAudio.js`, compiled with the `.wasm` inside it and loaded into an `AudioWorklet` together with `distr/audio_worklet_processor.js`. Each audio block calls the engine's `process`. The two sides talk over a `MessageChannel` with the same RPC messages the desktop app uses between its threads. The sound font is downloaded by the app (`WebSoundFontController`) and sent to the engine as one 51 MB message (`AddSoundFontData`). The page starts audio on the first click, as browsers require. (Since item 1e the page downloads the font and hands it to the engine itself; see "The sound font: when it downloads, where it is kept, and its memory".)

What it took, all in `tools/engine-probe/overlay/` and the new `tools/engine-probe/build-audio.sh` (which `rebuild.sh` now runs after the app; about a minute):

| Problem | Where | Fix |
|---|---|---|
| CMake stops at configure: `target_link_libraries` before `add_executable` | `src/web/audioengine/CMakeLists.txt` | Moved after it |
| The audio libraries compiled against Qt headers: `NO_QT_SUPPORT` was defined after `add_subdirectory` | same | Definitions moved before; `include(GetPlatformInfo)` added, so `OS_IS_WASM` picks the web sources; audio work mode set to 2 (driver callback), as in the app |
| `QString` in code that the engine compiles without Qt | `audio/common/audiotypes.h`, `global/settings.h` | `String` in the no-Qt branch; `dataPath()` only with Qt |
| Old constructor signature | `webaudioengine.cpp` (`EngineController` now takes an IoC context) | Global context |
| `SoundFontRepository` is no longer an `Asyncable` | `soundfontrepository.cpp` (web branch) | `nullptr` |
| The sound font was never copied into the build: `install.js` looked in `src/share/sound` | `src/web/appjs/install.js` | Path fixed; `build-audio.sh` runs it again. `MS Basic.sf3` from the tag is byte-identical to the installed app's (SHA-256 `5ea2375e…`) |
| Sound font URL with `//sound/…`, which a server reads as another host | `distr/muapi.js` | One slash |
| Silent: the worklet read the samples through `MuseAudio.HEAPU8`, which Emscripten 4 no longer exports | `audioengine/CMakeLists.txt` | Exported, as the app needed in `SetupQt6.cmake` |
| `PrepareToPlay` never answered, so Play never started | Nothing runs the engine's async queue inside the worklet; on the desktop its thread loop does (`StartAudioController::init`) | `async::processMessages` at the start of each audio block (`webaudioengine.cpp`) |

`MuseAudio.js` is 2,105,878 bytes, 513,762 with Brotli **[run]**. The app's `.wasm` was not rebuilt for this. The two shared headers changed (`audiotypes.h`, `settings.h`) only add a branch for builds without Qt, so the app compiles the same code, but the next app build will recompile every file that includes them.

**Comparison with the real app.** `MuseScore4.exe -o rich-fixture.wav` (44.1 kHz) against what the web version played after Space, recorded from the worklet's output in Chrome (48 kHz) by `tools/engine-probe/probe-audio.mjs`, then compared by `tools/engine-probe/compare-audio.mjs`. The two can't match sample for sample: one is rendered offline, the other live, at another rate. So it compares what a listener hears. All **[run]**:

| Measure | Real app | Web | |
|---|---|---|---|
| Length of the sounding part | 12.50 s | 12.52 s | |
| Loudness over that part | −29.12 dB | −29.04 dB | 0.08 dB apart |
| Loudest 20 ms window | −19.21 dB | −19.06 and −19.16 dB | |
| Loudness over time, 20 ms windows | | | correlation 0.973 and 0.972 |
| Pitch classes in each 100 ms window (99 windows) | | | cosine median 0.9998; 93.9% of windows at 0.95 or more; lowest 0.84 |

Other things seen **[run]**: the playback cursor moves through the score and the time display reads 0:00:06 after 6 s at ♩ = 120; Space again pauses (`Pause` sent to the engine); no page error, no worklet error, and no assertion in the console. The RPC trace (`rpc.json`) shows every request answered, then the engine's position and level streams while playing.

**Behaviour unchanged** after this, with the same app `.wasm`: `run-web.mjs` and `compare.mjs`, `.mscx` identical in 14 of 14 (thumbnail and `audiosettings.json` differ as before); `check-save.mjs` 33 of 33; unit and browser tests passing.

What is different, or not checked:

- **The download grows by 51 MB.** The page downloads `MS Basic.sf3` as soon as the app starts, before any click. It is already compressed (Ogg samples), so Brotli doesn't help. Not measured with a slow network. The engine also gets the whole file as one message, so it is in memory at least twice. Memory not measured. Measured and changed since: the font now waits for the first press or key and goes straight to the engine; see "The sound font: when it downloads, where it is kept, and its memory".
- **Only playing from the start, and pausing, were tried here.** Playing from a selection, clicking notes while playing, hearing notes while editing, rewinding, repeats, tempo changes and percussion were tried since; see "Playback from a selection and while editing" below. Loop, metronome, count-in, the repeats and chord symbols options and the speed were tried since; see "Playback toolbar" below. The mixer and playback setup were tried since; see "Mixer, playback setup and audiosettings.json" below.
- **The real app's live playback** was not recorded here, only its export. Recorded since, for the cursor and the toolbar; see below.
- **`audiosettings.json`** differed from the real app's in the saved scores: those scenarios never click, so audio didn't start. Since item 1d, audio starts on the first key too, and the file is the real app's byte for byte in 13 of the 14 scenarios; see "Mixer, playback setup and audiosettings.json".
- **Upstream's `engine_export.cpp` clears only a quarter of the buffer** (`memset` with `samplesPerChannel * 2` bytes for that many floats). The level and pitch match anyway, so the engine seems to write the whole buffer. Left as upstream has it.
- **Only Chrome.** Safari and Firefox not tried. Over plain http on a network address the worklet can't start (see "Load time, memory and key response").

### Playback from a selection and while editing (2026-11-05)

**Status: playing from a note or a selection, clicking notes while playing, rewinding, hearing notes while editing, repeats, tempo changes and drums behave as in the real app. One defect was found and fixed: after a click on a toolbar button, no key reached the app.** The cursor and the toolbar were compared with the real app's live playback, on screen. The real app's live sound was not recorded (see the end). One run of each. Reports are in `.cache/playback/`.

New tools, all in `tools/engine-probe/`:

| Tool | What it does |
|---|---|
| `probe-playback.mjs` | Runs a list of steps (keys, clicks, waits, screenshots) in the web version and records each step's time, the playback commands the app sends to the audio engine (`Seek` with its position in seconds, `Play`, `Pause`, `Resume`), every focus change, and everything played |
| `summarize-playback.mjs` | Prints that as one timeline, with the loudest sound and the pitch class heard after each key or click |
| `keys/play-real.ps1` | The same steps in the real app, with screenshots on the same clock as the keys (QPC) |
| `track-cursor.mjs`, `compare-cursor.mjs` | Find the playback cursor in each screenshot, turn its position into bar number + fraction using the barlines (so windows of different sizes compare), and match each web screenshot to the moment the real app's cursor was at the same place |
| `audio-taps.mjs` | The audio and RPC taps, now shared with `probe-audio.mjs` |
| `tests/fixtures/playback/` | Three scores made by the real app from generated MusicXML, each bar with its own pitch: `repeats` (C, \|: D, E in ending 1 :\|, F in ending 2, G with D.C. al Fine, Fine after bar 1), `tempo` (2 bars at ♩ = 120, 2 at 60, 2 at 180) and `drums` (hi-hat, bass drum and snare, 4 bars). The MusicXML import makes "Fine" and "D.C. al Fine" plain text unless "infer text type" is on, so the generator writes them as a Marker and a Jump and the real app saves the result |

**The new scores, against the real app's audio export** (`compare-audio.mjs`, as in "Audio and playback"), all **[run]**:

| Score | Sounding part, real / web | Loudness, real / web | Loudness over time, correlation | Pitch classes per 100 ms, cosine median (windows at 0.95 or more) |
|---|---|---|---|---|
| `repeats` | 14.76 / 14.76 s | −34.87 / −34.94 dB | 0.979 | 1.000 (100% of 143) |
| `tempo` | 15.42 / 15.44 s | −35.75 / −36.01 dB | 0.989 | 1.000 (99.3% of 144) |
| `drums` | 8.12 / 8.10 s | −32.00 / −32.10 dB | 0.992 | 0.993 (100% of 52) |

Without the repeats and the jump, `repeats` would last 10 s, not 14; the pitch classes match window by window, so the bars sound in the same order (C D E D F G C) in both. The tempo changes come out at the same times.

**The same steps in both apps** (`keys/playback-web.txt` and `keys/playback-real.txt`, the same steps with each app's coordinates), on `tempo`. What the playback toolbar showed after each step, read from the screenshots, **[run]**:

| Step | Real app | Web |
|---|---|---|
| `Ctrl+Home` | clef selected, 0:00:00:0, 1.1 | the same |
| `Right` 5 times | D at bar 2 beat 1 selected, 0:00:02:0, 2.1 | the same |
| `Space`, about 3.1 s, `Space` | 0:00:05:2, 3.2, ♩ = 60 | 0:00:05:1, 3.2, ♩ = 60 |
| `Shift+Space` (play from selection), about 1.6 s, `Ctrl+Space` (pause and select) | 0:00:03:6, 2.4, D at bar 2 beat 4 selected | 0:00:03:5, 2.4, the same note |
| Click on G, bar 5 beat 2 | 0:00:12:3, 5.2, ♩ = 180 | the same |
| `Space`, click on D in bar 2 while playing, `Space`, the Rewind button | the cursor jumps to bar 2, G stays selected, then 0:00:00:0, 1.1 | the same |
| `Space` right after the Rewind button, about 1.2 s | plays: 0:00:01:1, 1.3 | plays (after the fix below): 0:00:01:2, 1.3 |
| Hear playback when editing off and on again in the playback settings menu, click on E at bar 3 beat 3, `N`, `D` | D entered there, 0:00:06:0, 3.3 | the same |

The paused times differ by 0.1 s because the two scripts don't press keys at exactly the same moment after a wait. The menu has the same items in both apps.

**The cursor while playing**, against the real app's live playback. For each web screenshot, the time at which the real app's cursor was at the same place, **[run]**:

| What | Web screenshots matched | Web cursor earlier than the real app's by |
|---|---|---|
| `Space` from bar 2, 3 s, across the change to ♩ = 60 | 12 of 12 | 42 to 107 ms, mean 72 |
| `Shift+Space` from bar 2, 1.5 s | 5 of 6 | 30 to 49 ms, mean 40 |
| After clicking a note while playing, 1.5 s | 4 of 6 | 68 to 102 ms, mean 81 |
| All of `repeats`, 16 s | 41 of 46 | −52 to 97 ms, mean 59 |

The difference doesn't grow over a series, so the cursor moves at the same speed in both apps, tempo changes included. How much of the 30 to 100 ms is the method was not established: each real-app screenshot is a 1936×1048 GDI copy, and its time is taken before the copy, which makes the real app look later. The unmatched screenshots are at the edges of a jump, where the other app has no screenshot nearby. In `repeats` both cursors go through bars 1, 2, 3, 2, 4, 5 and 1, and after the Fine both carry on into bar 2 in silence, at least until the screenshots end at 16 s. The web version sends `Stop` 17.1 s after `Play`.

**What the web version sends and plays** (from the RPC trace and the recording, web only), **[run]**:

- A click on a note sends `Seek` to that note's time (2.5 s for D at bar 2 beat 2; 12.333 s for G at bar 5 beat 2, after the changes to 60 and 180) and plays it: the pitch class heard is the note's, with 97 to 100% of the energy. So do the arrow keys, one `Seek` per note.
- `Space` sends `Play`, or `Resume` after a pause; `Shift+Space` sends `Seek` to the selection, then `Resume`; `Ctrl+Space` sends `Pause`; Rewind sends `Seek 0`.
- A click on a note while playing sends `Seek`, and the sound and cursor go there; the selection stays. No assertion in the console: the old note "`PlaybackController::seek` asserts on every note" did not come back.
- With "Hear playback when editing" off, a click on a note seeks but stays silent (loudest 50 ms: 0.0000); on again, the note sounds. A note typed in note input sounds (`D`: pitch class D).

**Defect: after a click on a toolbar button, no key reached the app.** After the Rewind button, `Space`, `Esc`, `Ctrl+Home` and the arrows did nothing, and the console showed no action at all; a click on the score didn't bring the keys back. The same after the note input toolbar, an empty part of a toolbar, a palette and the tabs. The real app plays with `Space` right after the Rewind button **[run]**. Cause **[run]**, with the focus trace of `probe-playback.mjs`: Qt cancels the browser's default action only for presses it accepts (`QWasmWindow::processPointer`, Qt 6.10.2 **[source]**). A press on a toolbar button isn't accepted (`defaultPrevented: false`), so the browser moves the focus from Qt's element to the page (`focusout` with no new target). Qt puts the focus back only when its own focus object changes (`QWasmInputContext::updateInputElement` **[source]**), which a click on the score doesn't do. Why Qt doesn't accept the press was not established. **Fix**, in our page (`tools/engine-probe/site/index.html`), not in the app: a press on one of Qt's elements that Qt let through gets its default action cancelled, so the focus stays in the app. After it, every press kept the focus, and `Space` after Rewind plays, as in the real app **[run]**. Checked again after the fix: `run-web.mjs` and `compare.mjs`, `.mscx` identical to the real app's in 14 of 14; `check-save.mjs` 33 of 33; unit and browser tests passing.

Not compared, or different:

- **The real app's live sound.** `keys/loopback-record.ps1` records what the computer plays (WASAPI loopback, on the same clock as the keys), and it worked in a first test. When `play-real.ps1` started it as its own process, Kaspersky asked whether to let it use the microphone. Only the user can answer that, so the prompt was left alone and recording is off by default (`-record` turns it on). So hearing a note while editing in the real app, and the toggle's effect there, follow the source (`PlaybackController::playElements`), not a recording. The toggle is in the same menu in both.
- `drums` was compared with the export only, not live.
- The real app's toolbar row also has Undo and Redo, Parts and Mixer; the web shell's doesn't. That is the web shell's layout, not playback.
- At the end of a score the web version sends `Stop` twice. Not compared: the real app's RPC can't be seen.
- Only Chrome, with software WebGL. Clicks only with the mouse; touch was not tried.

### Playback toolbar: loop, metronome, count-in, repeats, chord symbols and speed (2026-11-05)

**Status: the toolbar's loop button, the loop markers, the metronome, count-in, "Play repeats", "Play chord symbols" and the speed popup behave as in the real app. One defect was found and fixed: with count-in on, playback never started after the count-in, because the audio engine hung.** The sound was compared with the real app's audio export with the same settings. The cursor was compared with the real app's live playback, on screen. One run of each. Reports are in `.cache/playback/`. The real app's live sound was not recorded (see "Playback from a selection and while editing").

New tools, all in `tools/engine-probe/`:

| Tool | What it does |
|---|---|
| `real-export-wav.ps1` | Exports a score's audio with the real app, without a window, with playback settings changed for that run only (`playback\metronomeEnabled=true`, `playback\playRepeats=false`...). They go into `MuseScore4.ini`, which is backed up first and put back afterwards |
| `wav-onsets.mjs` | Lists where sounds start in a WAV, with their level and strongest pitch class: for metronome clicks and count-in, where the envelope comparison says little |
| `probe-settings-persist.mjs` | Turns an option on in the playback settings menu, reloads the page with a Chrome profile on disk, and screenshots the menu again |
| `track-cursor.mjs` | Now takes a background screenshot (the loop markers without the cursor), so the markers, drawn in nearly the cursor's blue, don't count as the cursor |
| `keys/play-real.ps1` | The guard now accepts the app's own popups (the speed popup is a window of its own) |
| `tests/fixtures/playback/` | Two more scores made by the real app: `chords` (E5 in quarters, with a chord symbol per bar that has no E: D, B♭, A♭, F♯) and `metronome` (only rests: 2 bars of 4/4 and 2 of 3/4) |
| `keys/1c-web-*.txt`, `keys/1c-real-*.txt` | The steps used, with each app's coordinates |

The settings menu of the playback toolbar has the same items in both apps, in the same order, with the same ones checked at the start, "Enable MIDI input" included **[run]**.

**Sound, against the real app's audio export with the same setting** (`compare-audio.mjs`; for the metronome also `wav-onsets.mjs`), all **[run]**:

| What | Sounding part, real / web | Loudness, real / web | Loudness over time, correlation | Pitch classes per 100 ms |
|---|---|---|---|---|
| `chords`, chord symbols on | 8.54 / 8.72 s | −30.67 / −30.72 dB | 0.986 | median 1.000, p10 0.998 |
| `chords`, chord symbols off | 8.82 / 8.82 s | −32.53 / −32.60 dB | 0.972 | median 1.000, p10 1.000 |
| the same, crossed (real off against web on) | | 1.67 dB apart | 0.858 | p10 0.713 |
| `repeats`, "Play repeats" off | 10.48 / 10.72 s | −34.83 / −34.90 dB | 0.985 | median 1.000, p10 1.000 |
| the same, crossed (real on against web off) | 14.76 / 10.72 s | | 0.382 | p10 0.0003 |
| `metronome`, metronome on | 6.76 / 6.70 s | −36.80 / −36.85 dB | 0.928 | median 0.974 |
| `tempo`, metronome on | 15.14 / 15.12 s | −33.62 / −33.80 dB | 0.994 | median 1.000 |

In `metronome`, both play 14 clicks 0.5 s apart, and the accented click (strongest pitch class F♯ instead of C♯) falls at 0, 2, 4 and 5.5 s in both: the first beat of each bar, through the change to 3/4. The crossed rows show the comparison tells the settings apart. With "Play repeats" off, both play C D E F G, once each.

**The same steps in both apps, live** (`keys/1c-web-live.txt` and `keys/1c-real-live.txt`, then `1c-*-speed.txt`), on `tempo`. **[run]**:

| Step | Real app | Web |
|---|---|---|
| Bar 2 beat 1 selected, `Shift+Right` 7 times, the loop button | range of bars 2 and 3; the button checked; loop markers at the start of bar 2 and the end of bar 3; 0:00:02:0, 2.1 | the same |
| `Space`, 8 s | plays bar 2, then bar 3 at ♩ = 60, and jumps back to bar 2 between 6.01 and 6.26 s | the same, between 5.83 and 6.10 s |
| The loop button again | markers gone, the button not checked | the same |
| Click F at bar 4 beat 1, "Set loop marker left" in the menu, click G at bar 5 beat 2, "Set loop marker right" | markers at bar 4 beat 1 and after the G (bar 5 beat 3); loop on; 0:00:12:3, 5.2, ♩ = 180 | the same |
| `Space`, 6.5 s | the cursor shows at the selected G, then jumps to bar 4, plays to bar 5 beat 3 and goes back to bar 4 | the same |
| "Enable count-in when playing", `Ctrl+Home`, `Space` | the cursor stays at the start for 2 s (one bar at ♩ = 120), and starts moving between 1.89 and 2.15 s | between 1.86 and 2.13 s |
| The speed popup, the down arrow 10 times | 50%, the toolbar reads ♩ = 60; `Esc` doesn't close the popup, and keys go to it | the same |
| Click on the score, `Ctrl+Home`, `Space` | bar 1 takes about 4 s instead of 2: the cursor enters bar 2 between 3.97 and 4.24 s | between 3.71 and 3.97 s |

The cursor while looping, against the real app's (`compare-cursor.mjs`): 28 of 31 web screenshots matched for the selection loop, the web cursor 32 to 114 ms earlier, mean 70; 19 of 24 for the marker loop, 36 to 110 ms earlier, mean 63. That is the same offset as in "Playback from a selection and while editing", so it doesn't come from the loop.

**What the web version sends** (RPC trace) **[run]**: the loop button sends `SetLoop`, and turning it off sends `ResetLoop`; `Space` with count-in on sends `Play 2` (2 s of delay); each step of the speed popup sends `SetDuration`.

**Defect: with count-in on, playback never started.** The 4 clicks of the count-in sounded, then nothing: the cursor stayed at the start, no note sounded for 4.5 s, and the engine stopped sending positions and answering requests (`Pause` got no answer) **[run]**. Cause **[source]**: when the count-in ends, the clock sends `countDownEnded` from inside `AudioEngine::process`, and `SequencePlayer` answers with `execOperation`, which waits until the processing has ended. On the desktop the driver and the engine run on different threads, so the notification is queued and runs later on the engine thread (the comment in `sequenceplayer.cpp` says so). In the browser both run on the AudioWorklet's thread, and the async library calls a receiver on the sender's thread at once (`ChannelImpl::sendAuto`), so `execOperation` waited for itself forever. **Fix**, in `overlay/src/framework/audio/engine/internal/sequenceplayer.cpp`, web only: the call is queued with `Async::call`, and the worklet runs it at the start of the next audio block, as the desktop's engine thread would. Only `MuseAudio.js` was rebuilt. After it, the 4 clicks sound, the notes start 2.0 s after `Space`, and the cursor moves from then on **[run]**. Checked again after the fix: `run-web.mjs` and `compare.mjs`, `.mscx` identical to the real app's in 14 of 14; `check-save.mjs` 33 of 33; unit and browser tests passing.

Not compared, or different:

- **The options are not kept after reloading the page.** The real app keeps them in `MuseScore4.ini`. In the web version, count-in turned on was off again after a reload, with a Chrome profile on disk **[run]** (`probe-settings-persist.mjs`). The app's settings file is in the page's memory. This affects all settings, not only playback; it is now item 1f in `docs/PARIDADE.md`. (Fixed in item 1f: see "Settings kept between visits".)
- **The real app's live sound**, so the count-in clicks and the metronome while playing live were heard only in the web version; in the real app they follow the export (metronome) and the source (count-in).
- "Pan score automatically" and the speed slider (only the arrows) were not tried. The loop with repeats in the score was not tried.
- At 50% the web version's cursor entered bar 2 about 0.25 s earlier than the real app's, from one pair of screenshots; the start of playback, not the speed, accounts for most of that, as in the other series.

### Mixer, playback setup and audiosettings.json (2026-11-05)

**Status: the web version has the mixer (View > Mixer, `F10`, and the Mixer button of the notation toolbar) and Playback setup, with the same channels, sections, menus and sound list as the real app. Mute, solo, pan, volume, master volume and the choice of an MS Basic sound play as in the real app, and the `.mscz` the web version saves after the same clicks has the same score and the same `audiosettings.json` data as the real app's.** Two defects were found and fixed on the way (below). One run of each. Files are in `.cache/mixer/`. All **[run]** unless marked.

What was missing: the web shell had no mixer at all. The mixer itself (`MixerPanel.qml` and its models) was already in the build; the desktop shows it in a dock panel, and the web build has no docking (`MUSE_MODULE_DOCKWINDOW` off). Changes, all in `tools/engine-probe/overlay/src/web/appshell/`:

| What | Where |
|---|---|
| Mixer and Playback setup in View, where the desktop has them | `view/appmenumodel.cpp` |
| `toggle-mixer` and `dock-set-open` (the panel menu's Close) do something; the View check mark follows the panel | `internal/applicationactioncontroller.cpp`, `internal/applicationuiactions.cpp`, `internal/webpanelsstate.h` (which panels are open, in place of the dock window) |
| The mixer at the bottom across the whole window, as the desktop's horizontal panels: a "Mixer" tab with its menu (the panel's items, then Close), then the panel at its content's height (100 to 520 px, as the desktop) | `qml/NotationFrame.qml`, `view/webpanelsmodel.cpp` |
| The notation toolbar (Parts, Mixer) before the playback controls, as on the desktop | `qml/Main.qml` |

**Against the real app, the same clicks in both** (`keys/play-real.ps1` and `probe-playback.mjs`, on `tests/fixtures/playback/mixer.mscz`, a new score: flute in G5 quarters and cello in C3 whole notes, 4 bars):

| Step | Real app | Web |
|---|---|---|
| `F10` | Mixer at the bottom, full width: channels Flute, Violoncello, Metronome, Master; rows Sound (MS Basic), Audio FX (empty), Aux sends (Reverb, not on the metronome or master), Pan, fader with meters, M and S (no S on the metronome or master), Name; the metronome muted | the same |
| The tab's `···` menu | Playback setup, View ▸, Close, Undock | the same without Undock (the web shell's panels can't float) |
| Playback setup | dialog: profiles MuseScore Basic (active) and MuseSounds (greyed, inactive), "Set as default for new scores" checked, OK | the same |
| View menu | Mixer (`F10`) and Playback setup in the same places | the same, Mixer checked while open |
| Flute's M, cello's pan field to −100 | M lit, knob at −100, the score marked changed | the same |
| The arrow of the cello's Sound button | Search, MS Basic (checked), SoundFonts ▸, Get more sounds | the same |
| Search "pizz" | Strings, Violins, Violins2, Violas, Celli and Basses Pizzicato, Get more sounds | the same 6 |
| Celli Pizzicato | the button reads "Celli Pizzicato" | the same |

**The saved files.** `Ctrl+S` after those steps in both apps, compared entry by entry (`compare-mscz.mjs`, `audiosettings.mjs diff`): the score, the style, `automation.json` and `viewsettings.json` are identical; `audiosettings.json` has the same data, track by track (sounds, pan, mute, aux sends, reverb), after muting and panning and after choosing Celli Pizzicato. Before the fixes below it differed in two ways. After them, `audiosettings.json` is byte for byte the real app's in the 3 cases tried: `mixer` after choosing Celli Pizzicato, `base` saved unchanged (against `base` saved by the real app), and the real app's saved `mixer` opened and saved again (against the same file read and written by `MuseScore4.exe -o`).

**Sound, against the real app's audio export of the same file** (`mixer-variants.mjs` writes copies of `mixer.mscz` with one mixer setting each; `MuseScore4.exe -o x.wav` for the real app, `probe-audio.mjs` for the web; `compare-variants.mjs`). "Control" is the same web recording against the real export of the unchanged score, to show the setting is heard:

| Setting | Loudness, real / web | Left minus right, real / web | Pitch classes, median (p10) | Control: loudness of the unchanged score, left minus right, pitch classes p10 |
|---|---|---|---|---|
| none | −25.20 / −25.07 dB | 1.14 / 1.12 dB | 1.000 (0.995) | |
| flute −12 dB | −27.52 / −27.47 | 1.52 / 1.54 | 1.000 (0.997) | −25.19 dB, 1.14 dB, 0.854 |
| flute hard right, cello hard left | −24.39 / −24.23 | 2.42 / 2.28 | 0.999 (0.983) | −25.20, 1.14, 0.950 |
| flute muted | −27.68 / −27.71 | 1.55 / 1.60 | 1.000 (0.997) | −25.20, 1.14, 0.836 |
| cello soloed | −27.68 / −27.71 | 1.55 / 1.60 | 1.000 (0.990) | −25.19, 1.14, 0.820 |
| master −10 dB | −35.20 / −35.07 | 1.14 / 1.12 | 1.000 (0.994) | −25.20 |
| cello Celli Pizzicato (the file the web saved) | −28.62 / −28.46 | 0.53 / 0.51 | 1.000 (0.999) | −25.20, 1.14, 0.736 |
| flute muted, cello pan −100 (the file the web saved) | −26.50 / −26.51 | 14.83 / 14.91 | 1.000 (0.993) | −25.20, 1.14, 0.703 |

The real app's export of the file the web saved and of the file it saved itself, after choosing Celli Pizzicato, are the same audio (envelope correlation 1.000, 0.00 dB). `compare-audio.mjs` now also reports left against right, for pan.

**Defect: the default sound was saved as `{ "": "MS Basic" }`.** Every track's `resourceMeta.attributes` in the web's `audiosettings.json` had an empty key where the real app has `soundFontName`. Cause **[source]**: the audio engine builds its default sound's attributes when the module loads (`audioengineconfiguration.cpp`), from `synth::SOUNDFONT_NAME_ATTRIBUTE`, an inline variable of another header, which in the web engine (`MuseAudio.js`) was still empty at that point. **Fix** (`overlay/.../audioengineconfiguration.cpp`): built on first use. After it, the data is the same as the real app's.

**Defect: the tracks were in another order.** The real app keeps the tracks in an `std::unordered_map`; MSVC and the web build's libc++ list the same keys in different orders. The real app's order **[run]**, from 6 files it saved (`base`, `mixer`, `chords`, `rich-fixture`, `drums`, and `mixer` read and written again by `MuseScore4.exe -o`), fits a model of MSVC's container (`msvc-hash-order.mjs`: FNV-1a hash, 8 buckets, a key into an empty bucket goes to the end, any other before the first key of its bucket): tracks read from the file are inserted in the file's order, and for a new score the metronome comes first, then the tracks in score order. The model predicts all 6, including the case where the cello and the metronome share a bucket (`tests/unit/msvcOrder.test.ts`). Why the metronome comes first was not established. **Fix** (`overlay/src/project/internal/projectaudiosettings.cpp`, web only): the tracks are written in the order the model gives. Score order isn't known there, so part ids stand in for it (they are given in score order when a score is made).

**Checked again after the changes:** `run-web.mjs` and `compare.mjs` against the real app's saved files: `.mscx` identical in 14 of 14, and now `audiosettings.json` identical in 13 of 14 (it was 0 of 14). The 14th is "save unchanged", whose only key is `Ctrl+S`: that key starts the audio, and the save comes before the tracks exist. `check-save.mjs` 33 of 33; unit tests (211, with the new `msvcOrder.test.ts`) and browser tests (32) passing.

The app build for this hit the memory limit twice at the final link (the memory guard stopped it; nothing else was closed). It linked with `MEM_LIMIT=2g MEM_SWAP_LIMIT=10g JOBS=1` and the guard at 400 MB. A link that is stopped half way leaves a `.wasm` that doesn't match its `.js` (the page then fails with `Import #0 "env": module is not an object or function`), and `rebuild.sh` still copies it over the working build.

Not compared, or different:

- **The panel can't be resized or undocked** (no "Undock" item), and its height follows its content. The desktop lets the user drag it. Its look was compared by eye only: the real app runs at 125% here, so its rows are 1.25 times taller, and the web panel is the same height in those units.
- **Audio FX:** the menu of an empty Audio FX slot was not opened in either app. Aux send levels, the fader by drag, the Labels and section items of View, and "Get more sounds" (opens Muse Hub) were not tried.
- **Where a score's track list starts in the web version:** the audio engine starts on the first press or key in the page (it was only a click), because browsers allow audio only after the user does something. Until then the mixer is empty and a save writes no tracks, as before; in the real app the tracks exist from the start.
- **Muse Sounds and VST:** not on this computer for the real app either (no `MuseSampler` library, no VST3 folder), so its Sound menu has only MS Basic, as on the web. In the browser, Muse Sounds would need Muse Group's native, closed sampler library and sound packs installed by Muse Hub, and VST plugins are native programs a browser can't load. Left as the question to the user in `docs/PARIDADE.md`.
- **SoundFonts the user adds:** the real app lists the SoundFonts in its SoundFonts folder; the web version had no way to add one. (Since item 1g it has; see "User SoundFonts".)
- Track order for scores whose parts were reordered after they were made, for parts with several instruments, and for files that already list some tracks: follows the model, not checked against the real app.

### The sound font: when it downloads, where it is kept, and its memory (2026-11-05)

**Status: the sound font (`MS Basic.sf3`, 51.3 MB) is now downloaded on the user's first press or key, not when the app starts; it goes straight to the audio engine, so the app's WebAssembly memory no longer grows by 360 MB; and a score opened before the font arrives now plays once it is there (before, it stayed silent until the page was reloaded).** The sound itself is the same font, byte for byte, so nothing was asked of the user. Measured in Chrome with the simulation of "Load time, memory and key response", one run each. Reports are in `.cache/load3/` and `.cache/late-sound/`.

**How it worked before [source, run].** As soon as the app started, `muimpl.js` called the app's `addSoundFont`. The app downloaded the font itself (`NetworkSFLoader`, an Emscripten fetch with `EMSCRIPTEN_FETCH_PERSIST_FILE`), copied it into its own memory, packed it into one RPC message (`AddSoundFontData`) and sent it to the engine, which copied it again, wrote it to its file system and read it from there. Emscripten's fetch kept a copy in IndexedDB (`emscripten_filesystem`) and took it from there on later visits without asking the server, so a font changed on the server would never have been seen again. Two problems came out of this:

- **Memory:** WebAssembly memory never shrinks, and the copies left the app's memory at 517 to 530 MB instead of 157 MB, for good. The page's process went from about 467 MB without the font to about 1,010 to 1,057 MB.
- **A late font meant no sound at all.** When audio starts, the app asks the engine which sounds exist and picks one for each instrument. Asked before the font arrived, the engine had none, so the instruments got no sound, and nothing picked again after the font came. With the font held back 15 s by `probe-late-sound.mjs`, playing before it and 3 s after it were both silent (peak 0); with no delay, both played (peak 0.24 and 0.17). On fast 4G the font took 52 s after the app was ready, so a user who opened a score and clicked within that time got a silent score until reloading. The desktop app never meets this: its engine reads its sound fonts from disk before it answers.

**What changed** (all in `tools/engine-probe/overlay/`; the app's `.wasm` was not rebuilt, only the engine, `MuseAudio.js`, with `build-audio.sh`):

| Change | Where |
|---|---|
| On the first press or key, the page sends the font's address to the engine (`ADD_SOUND_FONT`), and the engine adds it with its own `addSoundFont`, as the desktop engine does, so it counts the font as loading | `distr/muimpl.js`, `distr/audio_worklet_processor.js`, `audioengine/engine_export.cpp` (new export `addSoundFont`) |
| An AudioWorklet can't download (no `fetch`, no `XMLHttpRequest`), so the engine asks the page for the bytes (`LOAD_SOUND_FONT`). The page hands them over as a transferred buffer, not a copy, and the engine's file system keeps that same buffer as the file (`FS.writeFile` with `canOwn`) | `engine/internal/synthesizers/soundfontrepository.cpp` (web branch, `soundFontFileReady`), `distr/audiodriver.js`, `audioengine/CMakeLists.txt` (exports `FS`, `_addSoundFont`, `_soundFontFileReady`) |
| The app's audio starts only once the engine has read the font, so the app's first question about sounds already gets MS Basic. The browser's audio itself is resumed during the press, since some browsers allow that only then | `distr/muimpl.js` |
| The page keeps the font in Cache Storage (`sound-fonts-v1`) and asks the server each time whether it changed (`If-None-Match`, answered with a 300-byte `304`). If the server can't be reached, the kept copy is used. The request uses `cache: "no-store"`, so there is one copy on disk, not a second one in the HTTP cache. Without Cache Storage (plain http on a network address), the browser's HTTP cache keeps it | `distr/muimpl.js` |
| If the font can't be loaded, audio starts anyway, without it, as before | `distr/muimpl.js`, `soundfontrepository.cpp` (the font is no longer counted as loading) |

Measured with `measure-load.mjs`, which now also follows the font (when it was asked for and when the page had it, the request, the engine's memory read from inside the worklet, and the origin's storage) and has `--block-sound` and `--no-gesture`; table from `summarize-load.mjs`:

| Run | Font asked / ready (s) | Font downloaded (MB) | App's wasm memory (MB) | Engine's wasm memory (MB) | Page process, private (MB) | Key to screen, median (ms) | Event Timing, median (ms) |
|---|---|---|---|---|---|---|---|
| No limits, before | 4.3 / 5.0, before any press | 51.3 | 517 | 223 | 1,057 | 26 | 40 |
| No limits, now | 29.4 / 29.9, on the first key | 51.3 | **157** | 226 | **701** | 52 | 48 |
| No limits, font refused (`--block-sound`), before / now | | 0 | 157 / 157 | 52 / 52 | 467 / 471 | 25 / 24 | 40 / 40 |
| No limits, no press or key (`--no-gesture`), before | 3.8 / 4.5 | 51.3 | 517 | 186 | 992 | | |
| No limits, no press or key, now | not asked | **0** | 157 | 52 | 464 | | |
| Fast 4G, CPU ×4, before | 36.5 / 88.4 (ready at 35.7) | 51.3 | 530 | 188 | 1,010 | 127 | 120 |
| Fast 4G, CPU ×4, now | 53.4 / 105.2 (ready at 36.3, first key at 53.4) | 51.3 | **157** | 226 | **675** | 104 | 128 |
| Fast 4G, CPU ×4, second visit, before | 11.5 / 11.7, from IndexedDB, no request | 0 | 517 | 223 | 1,030 | 156 | 120 |
| Fast 4G, CPU ×4, second visit, now | 32.2 / 32.7, from Cache Storage after a `304` | 0.0003 | **157** | 226 | **704** | 142 | 136 |

What the numbers say:

- **Memory:** the app's WebAssembly memory stays at 157 MB with the font, as without it; the page's process uses about 330 to 360 MB less. The engine's memory is the same before and after (223 to 226 MB against 52 MB without the font): that is FluidSynth's decoded samples, which the desktop app also holds. The engine's file system keeps the 51 MB file outside the engine's WebAssembly memory.
- **Download:** the same 51.3 MB on a first visit, now only after a press or a key. A visit with no press downloads none of it. A second visit costs one 300-byte request.
- **When sound is ready:** on a first visit over fast 4G, 52 s after the first press (before: 52 s after the app was ready, which a user meets a few seconds earlier). Until then the playback toolbar stays greyed out, as it does before audio starts, and `Space` does nothing; with the font held back 15 s, `Space` before it gave nothing and after it played (peak 0.24, sound in 99% of the windows) **[run]**. On a second visit, 0.4 s after the first key.
- **Keys:** the browser's own measure (Event Timing) is unchanged within the spread of single runs. The first one or two keys of a run now show a longer "key to screen" (571, 669 ms) because the app redraws its toolbar when audio becomes ready a few hundred milliseconds after the first key, and that redraw is counted with the key; their first frame came at 30 and 96 ms.

**Behaviour unchanged after the change [run]:** the sound of `rich-fixture` against the real app's audio export (`probe-audio.mjs`, `compare-audio.mjs`): 0.06 dB apart, loudness over time correlated 0.974, pitch classes median 0.9998, as before. `run-web.mjs` and `compare.mjs`: `.mscx` identical to the real app's in 14 of 14 and `audiosettings.json` in 13 of 14, as before (the 14th is "save unchanged", as in item 1d). `check-save.mjs` 33 of 33. Unit tests (211, 1 skipped) and browser tests (32) passing.

Not compared, or different:

- **The real app was not run for this.** Its sound font is a file on disk, read at start, so it has no download, no cache and no wait; there is nothing on its side to compare except that it plays, which the audio comparison above covers.
- **A smaller or different sound font** was not considered: it would change the sound.
- **Waiting with no sign.** On a slow first visit the playback toolbar is greyed out for as long as the font downloads (52 s on fast 4G, about 285 s expected on slow 4G, not measured), and nothing says why. The desktop app has no such wait, so there is nothing to copy; a progress line in our page bar would be our own addition.
- **Not tried:** the kept copy with the server unreachable, a font changed on the server (the `304` path was run, the `200` that replaces the copy was not), Cache Storage full, private windows, Safari and Firefox. The upstream path through the app (`WebSoundFontController`, `AddSoundFontData`) is still in the app, unused, and still used if the audio worker mode (`MUSE_MODULE_AUDIO_WORKER`, off) were turned on. A browser that visited before keeps the old 51 MB copy in the `emscripten_filesystem` IndexedDB database; nothing removes it. (Since item 1f the page clears it at start; see "Settings kept between visits".)
- **Saving before the font arrives** on a slow first visit gives an `audiosettings.json` without the tracks, as "save unchanged" already does, because the tracks exist only once audio starts.

### Settings kept between visits (2026-11-05)

**Status: the app's settings file, `MuseScore4.ini`, now survives a reload of the page, as it survives a restart of the real app. The playback options (metronome, count-in, repeats, chord symbols and the others in that menu) and every other setting the app keeps in that file come back as they were left.** No app build was needed: only the page's scripts changed.

**Where the app writes it [run].** The web app uses the same code as the desktop app (`muse::Settings`, a `QSettings` in INI format, organization `MuseScore`, application `MuseScore4`), so it writes the same file at the place Qt gives on Unix: `/home/web_user/.config/MuseScore/MuseScore4.ini`, in Emscripten's in-memory file system. The file appears only when a setting is changed, and holds only the changed keys, as on the desktop. After turning on count-in and the metronome and turning off "Play repeats" in the web version, it read `[application]` / `playback\countInEnabled=true` / `playback\metronomeEnabled=true` / `playback\playRepeats=false`, the keys of `notationconfiguration.cpp` **[source]**. Nothing under the app's data directory (`~/.local/share`) is written on the web: recent files, workspaces and the other files the desktop keeps there are not written by this build at all. Qt's own browser formats for settings (`QSettings::WebLocalStorageFormat`, `WebIndexedDBFormat`) were not used, because the file would then no longer be an INI file, and the second needs JSPI.

**What changed** (`overlay/src/web/appjs/distr/keptfiles.js`, new, used by `muimpl.js`; `install.js` copies it):

| Change | How |
|---|---|
| Before the app's `main()` runs (an Emscripten `preRun`), the kept files are written back into the file system, so the app reads them at start as the desktop app reads its file | `restoreKeptFiles` |
| Each time the app writes in `~/.config/MuseScore` (QSettings writes a temporary file, closes it and renames it over the file, with a `.lock` file meanwhile), the directory's files are copied to `localStorage` once that call is over, without the lock file. A file the app removes is forgotten. `pagehide` copies them once more | `keepFiles` wraps `FS.close`, `FS.rename` and `FS.unlink`; `saveKeptFiles` |
| Another tab of the same site gets the other tab's copy into its own file system (the `storage` event), so its next write, which QSettings merges with what is on disk, keeps the other tab's change | `keepFiles` |
| `localStorage` and not IndexedDB: it is synchronous, so a copy made as the page closes is not lost half way, and the file is a few KB. If the browser blocks it, the settings last for the visit only, as before | `setupKeptFiles` in `muimpl.js` |
| The old 51 MB sound font copy in the IndexedDB database `emscripten_filesystem` (item 1e) is cleared at start. Only the app's old font download used that database. The database itself stays, empty, because the app's runtime opens it at every start; when it doesn't exist, it isn't created | `forgetOldFetchCopies` |

**Checked [run]:**

- `probe-settings-persist.mjs` (Chrome with a profile on disk, `metronome.mscz`): count-in on, "Play repeats" off and the metronome button on; after the reload the menu shows count-in checked and "Play repeats" unchecked, and the metronome button is lit (`.cache/settings-persist/c-after-reload.png`). The console says the file was restored before the app started. With a fake 1 MB file put first into `emscripten_filesystem` (`--seed-old-copy`), the database had 0 files after the visit.
- **The real app reads the file the web wrote.** `real-export-wav.ps1` with the same three lines in the real app's `MuseScore4.ini`: `metronome.mscz` exported with metronome clicks every 0.5 s (`wav-onsets.mjs`; none without them), and `repeats.mscz` exported shorter (4,586,446 bytes against 5,997,646), so the real app takes the web's keys and values as its own. The real app's file was put back after each run.
- Two tabs of the same profile: count-in turned on in the first, the metronome in the second; the kept file then held both keys, and so did the first tab's file system.
- Unit tests for `keptfiles.js` (`tests/unit/keptFiles.test.ts`, 6, with a fake file system that writes as QSettings does). `check-save.mjs` 33 of 33. Unit tests (217, 1 skipped) and browser tests (32) passing.

Not compared, or different:

- **The real app's window was not used.** A `MuseScore4.exe` was already open on this computer, possibly the user's, and a second instance shares its settings, so the real app was not made to write its file by its menu here. That the desktop app keeps these options after a restart follows from the same `muse::Settings` and `QSettings` code; what was run is that it reads what the web wrote.
- **Another tab does not see a change until it is reloaded.** The second tab's file system gets the change at once, and a write there keeps it, but its menus still show the old value. The desktop app with two windows (two processes) passes settings between them as they change (`MUSE_MODULE_MULTIWINDOWS`, off on the web).
- **What the desktop keeps elsewhere is still not kept:** which panels are open (the desktop keeps that in its workspace; workspaces are off on the web and the web's panels are kept in memory, `webpanelsstate.h`), recent files, and custom shortcuts and palettes.
- **Not tried:** a private window (the kept copy lasts for that window only), storage blocked by the browser, Safari and Firefox, and "Reset preferences" (the preferences dialog may crash on the web; see "Known defects"). The case where the app removes the file is covered by the unit test only.

### User SoundFonts (2026-11-06)

**What the real app does [source].** At start it scans its SoundFonts folders for `*.sf2` and `*.sf3` (`GeneralSoundFontController::doLoadSoundFonts`): the user's folder (Preferences > Folders, `Documents/MuseScore4/SoundFonts` by default) and the app's own, which holds MS Basic. The engine reads only each file's preset list at that point (`FluidSoundFontParser`). The mixer's Sound menu asks the engine for its sounds each time it opens and lists the SoundFonts under "SoundFonts ▸", sorted by name without case (`InputResourceItem::buildSoundFontsMenuItem`); each has "Choose automatically" and one submenu per bank. A `.sf2` or `.sf3` dropped on the window (`ApplicationActionController::onDropEvent`) is offered with "Do you want to add SoundFont <name>?" (No / Yes); Yes copies it into the first writable user folder, after "File already exists. Do you want to overwrite it?" with "File path: …" if one of that name is there, and ends with "SoundFont installed" / "You can assign soundfonts to instruments using the mixer panel.". File > Open does not take SoundFonts. Preferences is not in the web build (see "Known defects"), so there is no folder setting to mirror, and a browser has no folder to copy a file into by hand.

**What changed:**

| Change | Where |
|---|---|
| A SoundFont dropped on the page, or picked with a new "Add SoundFont" button in the page's bar (a phone can't drop a file), goes to the app's own `addSoundFont`, which asks the same questions with the same texts as the desktop and ends with the same message. The user folder is the same setting, `/home/web_user/Documents/MuseScore4/SoundFonts` on the web. The file's bytes never enter the app's memory: the app only gets its name | `overlay/.../main/platform/web/websoundfontcontroller.cpp` (new) and `.h`, `site/index.html`, `distr/muimpl.js`, `distr/muapi.js` (`addSoundFontFile`), `app/exported_functions.cmake` (`_userSoundFontInstalled`) |
| "Install" keeps the file in the browser, in IndexedDB (database `user-sound-fonts`), as a Blob under its file name. Not `localStorage` (text, a few MB) and not Cache Storage (only on HTTPS and localhost; the item 4 test uses http on the local network). A failure to keep it (a full disk) shows nothing, as a failed copy on the desktop only logs. The page then asks the browser to keep its storage (`navigator.storage.persist`), which the browser may refuse | `distr/usersoundfonts.js` (new; `install.js` copies it) |
| On each visit, when audio starts, the kept SoundFonts go to the engine with MS Basic, under the address `usersoundfont://<name>`; the engine asks the page for the bytes as it does for MS Basic (item 1e), and the page reads them from IndexedDB. The app's audio starts once the engine has read all of them, so a score whose tracks use one gets it. One added while audio runs goes to the engine at once | `distr/muimpl.js`, `distr/audio_worklet_processor.js` (reports which font was read) |

Only the app was rebuilt (`MEM_LIMIT=3g MEM_SWAP_LIMIT=10g JOBS=1`, `docker exit 0`, with `memory-guard.ps1` at 400 MB). The engine is unchanged.

**Checked in Chrome [run]** (`probe-playback.mjs` with the new `soundfont:` and `drop:` steps, and `PROFILE=<dir>` for a browser profile kept between runs), with `FluidR3Mono_GM.sf3` (23.7 MB, from upstream's `share/sound`) and `ParitySine.sf2` (41 KB, a sine wave in every preset of bank 0, written by `make-sine-sf2.mjs`):

- "Add SoundFont" and a drop on the app's canvas (the page gets the drop after Qt) both show "Do you want to add SoundFont FluidR3Mono_GM.sf3?" with No and Yes; Yes gives "SoundFont installed" with the info icon and the same text; dropping the same file again gives "File already exists. Do you want to overwrite it?" with "File path: /home/web_user/Documents/MuseScore4/SoundFonts/ParitySine.sf2" and the question icon.
- The cello's Sound menu then shows "SoundFonts ▸" with FluidR3Mono_GM above MS Basic (and MS Basic above ParitySine in the other profile), and FluidR3Mono_GM ▸ has Choose automatically, Bank 0, 1, 8, 16 and 128. Choosing it sets the button to "FluidR3Mon…" and marks the score changed.
- **Kept between visits:** on the next visit of the same profile the console shows the kept font read from IndexedDB ("kept user SoundFont") and the engine reading it before audio starts, and the menu lists it again. A new profile lists only MS Basic.
- **The saved file:** `audiosettings.json` gives the cello `id`/`soundFontName` "FluidR3Mono_GM", `type` `fluid_soundfont`, `playbackSetupData` "last.last.last", the same form as the MS Basic entries.

**Against the real app [run].** The file the web saved (cello on ParitySine, flute on MS Basic) was exported with `MuseScore4.exe -o x.wav` with `ParitySine.sf2` put in the real app's `Documents/MuseScore4/SoundFonts` for that run only, and again without it; the web played the same file in the profile that keeps the font and in a new profile. `compare-audio.mjs`, and `compare-timbre.mjs` (new: the average spectrum in third-octave bands, level taken out; RMS of the dB differences):

| Real app export | Web | Loudness real / web | Pitch classes, median (p10) | Timbre distance |
|---|---|---|---|---|
| with the font | font kept | −23.02 / −23.00 dB | 1.000 (0.995) | 2.97 dB |
| without it | new profile | −25.20 / −25.07 | 1.000 (0.995) | 0.68 |
| with the font | new profile (control) | −23.02 / −25.07 | 0.625 (0.469) | 16.34 |
| without it | font kept (control) | −25.20 / −23.00 | 0.651 (0.458) | 14.40 |

So the real app reads the web's file, finds the SoundFont by the name the web wrote, and both play it; without the file, both fall back to MS Basic the same way. With FluidR3Mono_GM, whose cello is close to MS Basic's, the loudness was −24.63 real / −24.51 web with the font, against −25.20 / −25.07 without it. The real app's folder was left empty afterwards, as it was.

Not compared, or different:

- **The real app's window was not used:** a `MuseScore4.exe` was open on this computer, possibly the user's. Its drop dialogs and its Sound menu with a user SoundFont were compared with its source only, not on screen; what was run against it is the audio of the same file.
- **No way to remove a kept SoundFont,** except clearing the site's data in the browser. On the desktop the user deletes the file from the folder, outside the app. The SoundFonts folder of Preferences can't be changed on the web (no Preferences).
- **Memory:** each visit, every kept SoundFont is read into the engine's file system (browser memory, outside the app's WebAssembly memory), so ten 50 MB SoundFonts would take 500 MB. The desktop keeps them on disk and reads only what an instrument uses. A kept font with the same name as the default one (`MS Basic.sf3`) would overwrite it in the engine; not tried.
- **Drag and drop** was run with a synthetic drop event (`DataTransfer` with the file) on Qt's canvas, not with a mouse drag from the file manager. Not tried: Safari, Firefox, a private window, IndexedDB blocked, a full disk, "No" in either question (the unit tests cover that nothing is kept).
- Unit tests for `usersoundfonts.js` (`tests/unit/userSoundFonts.test.ts`, 8); unit tests (225, 1 skipped), browser tests (32) and `check-save.mjs` (33 of 33) passing.

### Opening every format, and the browser's real file dialogs (2026-11-06)

**Status: the web version opens every format the real app's Open dialog lists, except uncompressed `.mscx` folders, and what it saves after opening each one is the same score the real app makes of it.** The browser's dialogs offer the same file types as the real app's. The native dialogs themselves were not driven: the screen was locked during this run (see below).

**What the real app offers [source].** File > Open (`ProjectActionsController::selectScoreOpeningFile`) has 17 file types, "All supported files" first, then MuseScore, MusicXML, MIDI (`.mid .midi .kar`), MNX (`.mnx .json`), MuseData (`.md`), Capella, BB (`.mgu .sgu`), Overture / Score Writer, Bagpipe Music Writer, Guitar Pro (`.gtp .gp3 .gp4 .gp5 .gpx .gp`), Power Tab, MEI, TablEdit, uncompressed folders (`.mscx`), developer files (`.mscs`) and backups (`.mscz~`), and no "All files". It starts in the folder last opened from (`defaultOpenProjectsPath`), and Save starts next to the score's own file (`defaultSavingFilePath`). The Save dialog offers "MuseScore file (*.mscz)" and "Uncompressed MuseScore folder (experimental)". The page offered five suffixes under one "Scores" entry.

**Defect found and fixed: MIDI, BB, Overture, Bagpipe Music Writer, Capella and MEI files did not open [run].** MIDI, `.kar`, Capella `.cap` and `.mscx` gave "Cannot read file /mu/temp/…", MEI gave "is corrupted and cannot be opened", and BB, Overture and Bagpipe Music Writer did nothing visible. Cause [source]: on the web, `muse::io::File` reads and writes an in-memory file system of the app's own (`MemFileSystem`, registered for `Q_OS_WASM` in `globalmodule.cpp`), but those importers open the file themselves, with `QFile` (`importmidi.cpp`, `bb.cpp`, `importove.cpp`, `importbww.cpp`, `capella.cpp`) or pugixml's `load_file` (`meiimporter.cpp`), which see only Emscripten's file system, where the file wasn't. Capella `.capx`, Guitar Pro, Power Tab, MNX, TablEdit and MusicXML read through `muse::io` and already worked.

| Change | Where |
|---|---|
| A file opened from the page's button, a drop, or File > Open is also written to Emscripten's file system, at the same path, and removed from both when the next one opens | `overlay/src/web/appjs/webapi.cpp` (`writeForDirectReaders`), `overlay/src/framework/global/internal/platform/web/webinteractive.cpp` |
| The browser's open picker offers the real app's file types, with the same names and order, and no "All files"; the page's file input takes the same suffixes and `.mscz~` | `site/index.html` (`OPEN_TYPES`) |
| The save picker offers "MuseScore file" only, and starts next to the opened file when the page has a handle for it, otherwise in the last folder saved to (`id`), or Documents the first time. The open picker starts in the last folder opened from, or Documents | `site/index.html` |
| A new or imported score gets the `platform` tag of the system the browser runs on ("Microsoft Windows", "Apple Macintosh", "Linux"), as the desktop app writes for its own system; it was "Unknown" | `overlay/src/engraving/dom/masterscore.cpp` (new in the overlay) |

Only the app was rebuilt (`MEM_LIMIT=3g MEM_SWAP_LIMIT=10g JOBS=1`, `docker exit 0`, `memory-guard.ps1` at 400 MB). About 4.5 minutes for the build itself.

**Against the real app [run].** 20 files in `tests/fixtures/open-formats/`, taken from upstream's own test data (one or two per format; `.kar` and `.json` are copies of the MIDI and MNX files, `.mscz~` a copy of `base.mscz`, and `.mscx` the real app's own export of `base.mscz`). `real-open-formats.ps1` converts each with `MuseScore4.exe -o <name>.mscz`; `open-formats.mjs` opens each in Chrome with the page's file input and saves it with Ctrl+S (an import asks for a place; here a download); `compare.mjs --all` compares the archives file by file, now also ignoring the random `<linkedTo>` ids, as it ignores `<eid>`:

| Formats | Opens on the web | Saved file equal to the real app's |
|---|---|---|
| Guitar Pro (`.gp3`, `.gp4`, `.gp5`, `.gpx`, `.gp`), Power Tab, MNX (`.mnx`, `.json`), TablEdit, Capella `.capx`, MusicXML `.mxl`, backup `.mscz~` | yes, before and after the fix | 11 of 11: the score, style, `audiosettings.json`, `viewsettings.json`, `automation.json` and `container.xml`; the only difference before the platform fix was `<metaTag name="platform">` |
| MIDI (`.mid`, `.kar`), BB (`.SGU`), Overture, Bagpipe Music Writer, Capella `.cap`, MEI | only after the fix | 8 of 8, the same files |
| Uncompressed folder (`.mscx`) | no: "Cannot read file" | — |

So 19 of 19 opened formats give the same saved score as the real app, except the thumbnail (it differs in every score, as in "Saving, menus and shortcuts"). The MIDI file (142 notes in 10 bars), the Capella file (88 notes) and the Guitar Pro key signatures (128 notes in 32 bars) are real music, not empty scores. One Capella `.cap` and two `.capx` test files that the real app also refuses (`-o` exit 1320) were left out. No MuseData (`.md`), `.mgu`, `.scw`, `.bmw`, `.gtp`, `.midi` or `.mscs` file was tried: upstream has no test file for them, and `-o` can't write `.mscs`.

**The browser's pickers [run]** (`picker-options.mjs`, real Chrome without a window, 11 of 11): the real pickers are called, and Chrome closes them at once without a window. Chrome accepts the open picker's 16 types (a suffix with `~` is refused with a `TypeError` before any dialog, which is why `.mscz~` is missing there). "Open score" calls the picker with the click's gesture. After Ctrl+S on an import, the app saves, then the page calls the save picker while the key press still counts as the user's gesture, so Chrome doesn't refuse it; the suggested name is `human_tempo.mscz` with "MuseScore file" only; and when the picker closes without a file, the page says "Not saved" and the score stays unsaved. Unit tests (225, 1 skipped), browser tests (32) and `check-save.mjs` (33 of 33) passing; `run-web.mjs` and `compare.mjs`: the `.mscx` equal to the real app's in 14 of 14, as before.

Not compared, or different:

- **The native dialogs were not driven.** `real-picker.mjs` and `picker-real.ps1` open Chrome with a window, wait for each Windows file dialog, take screenshots of it and of its file type list, type the path into it, and then check the file on disk: an import opened and saved through the real dialogs, and a `.mscz` opened through the real dialog, changed and saved with Ctrl+S over the same file. Run on 2026-11-06 at 02:00, the screen was locked (LogonUI running, no window in front), so no dialog could come to the front, and all 7 checks failed for that reason only. Still to run with the screen unlocked; it takes the keyboard while a dialog is open. Untested until then: how the Windows dialog shows the types, and whether Chrome asks before writing over a file the page only opened (Chrome may show a "Save changes?" prompt there, which the desktop app doesn't).
- **`.mscz~` is not in the open picker,** for the reason above; such a file still opens when dropped on the page or chosen with "All files" in a browser without the picker.
- **Uncompressed `.mscx` folders don't open, and Save as can't write one** (subitem 2g). The app's in-memory file system has no folders (`MemFileSystem::scanFiles` is not implemented), and the picker gives one file, not its folder.
- **Where the dialogs start:** the real app starts the Save dialog next to the score's file. The browser can do that only for a file opened through its picker; for a file opened with the page's input or dropped, it starts in the last folder saved to, or Documents. The real app's Scores folder (`Documents/MuseScore4/Scores`) is not reachable from a page.
- **Not tried:** Firefox and Safari (no pickers: the input and a download), files larger than these, and an import that asks a question on opening.

### File: New, Open recent, Close, Project properties, Parts… and Quit (2026-11-06)

**Status: the web's File menu now has the desktop's items in the desktop's order, except the ones of later steps (Save to cloud, Publish online, Convert file, Export, Print), and each one works in a browser tab: New makes a score, Open recent lists the files opened and saved and opens them again, also after the page is reloaded, Close and Quit ask to save first, and Project properties and Parts… open their dialogs.** Compared with the real app's source only: the screen was locked during the whole run (LogonUI running, no window in front), so the real app's window could not be photographed, and `keys/real-picker.mjs` (item 2a) could not run either.

**What the desktop does [source].** `AppMenuModel::makeFileMenu` (`appshell/qml/MuseScore/AppShell/appmenumodel.cpp`): New, Open, Open recent (the recent files, then a separator and "Clear list of recent files"; disabled when the list is empty), Close, then Save, Save as, Save to cloud, Save other, Publish online, Convert file, Export, Project properties, Parts…, Print and Quit. The recent list is `recent_files.json` in the app data folder, an array of paths (`RecentFilesController`): a file goes to the top when it is opened or saved, Save as moves the entry, and files that no longer exist leave the list. With a score open, New and opening another file start a new window (a new process with `--session-type start-with-new` or the file's path). Close asks "Do you want to save changes to the score “%1” before closing?" / "Your changes will be lost if you don’t save them." with Don't save, Cancel and Save (`askAboutSavingScore`), and then shows the Home page. Quit closes the score the same way and ends the process.

**What changed:**

| Change | Where |
|---|---|
| The File menu with New, Open recent (the desktop's list code, and "Clear list of recent files"), Close, Project properties, Parts… and Quit | `overlay/src/web/appshell/view/appmenumodel.cpp` and `.h` (new in the overlay) |
| Quit, with the desktop's title and Ctrl+Q; it closes the score through File > Close, then the page closes its tab if the browser lets it | `overlay/.../appshell/internal/applicationuiactions.cpp`, `applicationactioncontroller.cpp` |
| Close and Quit ask the same question, asynchronously: the synchronous one ends the app on the web (`InteractiveProvider::openSync` calls `std::abort` without `MUSE_MODULE_UI_SYNCINTERACTIVE_SUPPORTED`). After "Save" the score stays open until the page has written the file, and stays open and unsaved if the user cancels the browser's picker, as when the desktop's save dialog is cancelled | `overlay/src/project/internal/projectactionscontroller.cpp` and `.h` (new in the overlay), `site/index.html` (`_pageSaveWritten`) |
| New, or a recent file, while a score is open: a new tab with the same arguments (`?new=1` or `?open=<path>`), which starts File > New or opens the file once the app is ready | `projectactionscontroller.cpp` (`openNewBrowserWindow`), `site/index.html` (`openNewWindow`), `webapi.cpp` (`dispatchAction`) |
| Open recent after a reload: each file opened or saved with a browser handle gets a path of its own in the app (`/mu/files/<id>/<name>`), and the page keeps the handle in IndexedDB (`kept-scores`) under that path. The app's `recent_files.json` is written to Emscripten's file system at its own path (`/files/data/recent_files.json`, the app's data folder on the web) and kept with `MuseScore4.ini` in `localStorage`. A recent file the app no longer has in memory "exists" while the page has its handle; opening it asks the page to read it (the browser may ask the user first, and only during a click) and open it under the same path | `overlay/src/project/internal/recentfilescontroller.cpp` (new in the overlay), `distr/keptscores.js` (new), `distr/keptfiles.js`, `distr/muimpl.js`, `site/index.html` |
| The same file opened again keeps its path, so it stays one entry; a Save as over a file already in the list takes the older entry out (`_forgetRecentFile`); a file the browser no longer finds leaves the list. Handles of paths the app no longer lists are let go at the next visit | `keptscores.js`, `webapi.cpp` (`forgetRecentFile`) |
| The page follows the app's score: after Close it is back to its start, after New it shows the new score's title and its first save asks where | `webapi.cpp` (`notifyPageOfProject`), `site/index.html` (`onProjectChanged`) |

**Defects found and fixed [run]:**

| Defect | Cause | Fix |
|---|---|---|
| A score opened again in the same visit (Open recent after Close) failed with "empty document" | `WebApi::load` wrapped the page's bytes with `ByteArray::fromRawData`, and the app's in-memory file kept that pointer after the page freed the buffer | A copy (`webapi.cpp`) |
| A score saved under a name picked in the browser's save picker kept the suggested name in the app (title, Open recent, the next save's path) | The browser picks the place after the app has saved | The page tells the app the picked name, which moves the file as `moveProject` does (`renameSavedFile`) |

Only the app was rebuilt, twice (`MEM_LIMIT=2g MEM_SWAP_LIMIT=10g JOBS=1`, `memory-guard.ps1` at 400 MB, `docker exit 0` both times).

**Checked in Chrome [run]** (`keys/file-menu.mjs`, 33 of 33, real Chrome with a profile on disk, so IndexedDB and `localStorage` outlive each "visit"; the pickers return real handles from the browser's private file system, as in `check-save.mjs`): the menu's items, shortcuts and enabled states with and without a score (`menu-file.png`, `menu-file-closed.png`); `recent_files.json` as the app writes it; Project properties (the dialog with the score's fields, `project-properties.png`) and Parts… (the Parts dialog, `parts.png`); Close with no changes; Open recent in the same visit; Close with changes asks the desktop's question (`close-question.png`), Cancel keeps the score, Save writes the opened file with no picker and then closes, Don't save closes and leaves the file alone; Save as to a file named differently in the picker goes to the top of the list under that name; after a reload the list is the same and opening a file from it reads the kept handle; with a score open, a recent file opens in a new tab that opens it by itself, with the address back to the plain page, and Quit there closes that tab; New with a score open opens a new tab with the New score dialog; Quit with changes asks, and after Don't save the page says "Closed. To quit, close this tab."; Clear list empties the list, and the next visit lets go of the handles; New with no score opens the dialog in the same tab (`new-score.png`), Done with a flute makes "Untitled score", and its first Ctrl+S asks where with "Untitled score.mscz" suggested and puts it in the list. Unit tests for `keptscores.js` (`tests/unit/keptScores.test.ts`, 11) and one more for `keptfiles.js`; unit tests (237, 1 skipped), browser tests (32), `check-save.mjs` (33 of 33, with the File menu's new positions), `picker-options.mjs` (11 of 11), and the 14 key scenarios (the `.mscx` equal to the real app's in 14 of 14, `audiosettings.json` in 13 of 14, as before).

Not compared, or different:

- **The real app's window was not used** (screen locked). Its menu, dialogs and texts were compared with its source only. The web's menus show the same titles and shortcuts as the source (Close shows "Ctrl+F4; Ctrl+W", the Windows bindings of `QKeySequence::Close`).
- **No Home page.** After Close the desktop shows its Home page (recent scores with thumbnails, Learn, plugins); the web shows the empty notation view and logs that `musescore://home` is not registered.
- **Paths.** Project properties shows the app's own path (`/mu/files/<id>/song.mscz`), not the folder on the user's computer, which a page never learns; its "open folder" button was not tried.
- **Permission.** A file kept from an earlier visit can be read again only after the browser asks the user (Chrome: "Allow this time", "Allow on every visit"), during a click. In a new tab opened for a recent file, where there was no click, the page shows a button "Open <name>". The test's handles always have permission, so neither prompt was shown in this run: that path is covered by the unit tests only.
- **Other windows.** A file already open in another tab opens again in a new one (the desktop brings its window to the front). Another tab sees a change to the list only after a reload (the desktop's windows update each other).
- **Quit** closes the tab only when the page opened it, or the tab has nothing to go back to; otherwise the app keeps running there with no score, and the page says to close the tab.
- **Keys:** Ctrl+N and Ctrl+W belong to Chrome in a normal tab (a new window, closing the tab), so they don't reach the app; not tried, nor Ctrl+Q.
- A file opened without a handle (the page's file input, in browsers without pickers) is listed only while the app has it in memory.

### File > Export: the dialog and the score formats (2026-11-06)

**Status: File > Export opens the desktop's Export dialog, and its score formats (PDF, PNG, SVG, MIDI, MusicXML in its three file types, Braille, MEI, MNX and LRC) are written to the user's computer through the browser's pickers. What the web writes is the same as what the real app writes: byte for byte for MIDI, Braille and LRC, and line for line for MusicXML, MEI and MNX (after the date and the random ids), except where a text's width moves the layout, the difference already known from Phase 0.** The audio formats (MP3, WAV, OGG, FLAC, AAC) are listed but not written yet (subitem 2c2), and MP4 video is not listed (subitem 2c3). This time the screen was unlocked, so the real app's window was used too: its menu, the dialog, the format list, its save dialog, the "File already exists" question and its exports of parts (`play-real.ps1`, with a copy of the score in its own folder and the settings put back).

**What the desktop does [source, and the real app's window].** File > Export (`file-export`, between Convert file and Project properties) opens `ExportDialog.qml`: the parts to export on the left (the main score selected), and on the right the format, its settings page and, when the format's writer has more than one, "Each part to a separate file" / "All parts combined in one file" (or "Each page to a separate file"). The format list has 15 entries in the real app (`formats.png`): PDF file, PNG images, SVG images, MP3, WAV, OGG, FLAC and AAC audio, MP4 video, MIDI file, MusicXML (with "File type": Compressed `*.mxl`, Uncompressed `*.musicxml`, Uncompressed (outdated) `*.xml`), Braille, MEI, MNX (experimental) and LRC file. "Export…" calls `ExportProjectScenario::askExportPath`, a save dialog titled "Export" with the format's filter ("Braille files (*.brf)", `save-dialog.png`) and the suggested name; a cancel there leaves the Export dialog open. For several files (each part, or each page, to a file) it asks for one name and writes the files next to it, with `-<part>` or `-<page>` added (`completeExportPath`: `parts.pdf`, `parts-Flute.pdf`, `parts-Clarinet_in_Bb.pdf`…, the main score first). A file already there gets "File already exists" / "A file already exists with the filename parts.pdf. Do you want to replace it?" with Replace, Replace all, Skip and Skip all (`question.png`). The suggested name gets `-Score_and_Parts`, `-Parts`, `-<part>` or `-1` only the first time in a visit: later the dialog passes the last export's folder and the score's name, and those additions are not made (`ExportDialogModel::exportScores`). Seen in the real app: all parts combined as the first export gives `parts-Score_and_Parts.pdf`, and as the second export of the same run `parts.pdf`.

**What changed:**

| Change | Where |
|---|---|
| Export… in the web's File menu, at the desktop's place (after Save other, before Project properties) | `overlay/src/web/appshell/view/appmenumodel.cpp` |
| The dialog's "Export…" on the web: the app asks the page for the place (`pickExportLocation`, with the desktop's suggested name, the format's filter name and suffixes, and whether it is one file), and the Export dialog stays open until the user has picked one; a cancel leaves it open, as on the desktop. Then the dialog closes and the app writes the export into its in-memory file system, under the folder `selectSavingFileSync` makes | `overlay/src/project/qml/MuseScore/Project/internal/Export/exportdialogmodel.cpp` (new in the overlay), `overlay/src/project/internal/webexport.h` (new) |
| The written files go to the page (`writeExportedFiles`), and are removed from the app's memory. For each file already in the picked folder, the page asks the app, which shows the desktop's "File already exists" question with its four buttons (`askExportFileReplace`) | `overlay/src/project/internal/exportprojectscenario.cpp` (new in the overlay) |
| The page: one file through the save picker (the format's file types, no "All files", starting next to the score or where the last export went); several into a folder from the folder picker (`mode: 'readwrite'`), with the app's names; downloads without pickers; a button "Choose where to export …" if Chrome refuses a picker for want of a click | `overlay/src/web/appjs/distr/exportfiles.js` (new), `site/index.html` |
| The audio formats have no writer in this build: "Export…" says "Exporting to MP3 audio is not available in the web version yet." (`mp3-message.png`), and their settings pages no longer read a missing configuration | `exportdialogmodel.cpp` |
| The braille module, for Braille's writer (`brf`), with the 22 braille tables the default tables need (187 KB; the desktop installs all 421, 12 MB), embedded where the app looks for them on the web (`/files/sharetables`: `appDataPath()` is `/files/share`, with no slash) | `overlay/SetupConfigure.cmake`, `overlay/src/app/exported_functions.cmake` |
| liblouis did not compile: `emscripten.h` was included inside an `extern "C"` block | `overlay/src/braille/thirdparty/liblouis/liblouis/liblouis.h.in` and `internal.h` |

Only the app was rebuilt, four times (`MEM_LIMIT=2g MEM_SWAP_LIMIT=10g JOBS=1`, `memory-guard.ps1` at 400 MB): the first two stopped at liblouis, the third started without its notation view (`NotationView.qml` imports `MuseScore.Braille`, so the braille QML stays on); the fourth ended with `docker exit 0`. The `.wasm` without names is 82.2 MB.

**Against the real app [run].** Four scores: `base.mscz`, `parts.mscz` (upstream's `parts_data/input-from-parts.mscz`: four instruments with parts), `lyrics.mscz` (upstream's `partialLyricsLineVerse.mscx`, saved by the real app) and `search-fixture.mscz` (4 pages). `keys/real-export-formats.ps1` exports each with `MuseScore4.exe -o` to every format but Braille (`-o x.brf` ends with exit 1310), and Braille through the real app's Export dialog (`play-real.ps1`). `keys/export-formats.mjs` exports each in real Chrome through the app's own dialog, with the pickers replaced by ones that return handles of the browser's private file system, as in `check-save.mjs`; `keys/compare-exports.mjs` compares:

| Format | Result, 4 scores |
|---|---|
| MIDI, Braille, LRC | identical, byte for byte, 4 of 4 each |
| MEI, MNX | identical line for line, 4 of 4, after the export's date and the random ids |
| MusicXML (`.musicxml`, `.xml`, and the `.mxl` unzipped) | identical in `base` and `search-fixture`, after the date. `lyrics`: 2 of 186 lines (the lyrics' `default-x`, 5.2 against 5.23); `parts`: 33 of 365 (measure widths and note positions, by 0.02 to 0.12, after the left margin of 148.31 against 148.19, which the instrument names' width sets) |
| PDF | same page count and page size, same fonts, in 4 of 4; sizes within 0.4% (the drawing itself was not compared) |
| PNG (one per page, 7 pages) | same size; between 389 and 122,478 of 134,640,000 pixels differ (`parts`, with "Clarinet in B♭", is the most) |
| SVG (7 pages) | between 1 of 84 and 73 of 89 lines differ (as sets of lines) |

These differences are the text width described in "Comparison with the real app": the same score, laid out with text a little narrower or wider. Parts were compared too: each part to a separate PDF gives the same five names as the real app (`parts.pdf`, `parts-Bassoon.pdf`, `parts-Clarinet_in_Bb.pdf`, `parts-Flute.pdf`, `parts-Oboe.pdf`), each with the same pages, page size and fonts; all parts combined gives `parts-Score_and_Parts.pdf` (5 pages, as the real app's) the first time, and `parts.pdf` later in the visit, as the real app does.

**Checked in Chrome [run]** (`export-formats.mjs`, 53 of 53 on the four scores, and the checks of parts again on `parts.mscz`, 18 of 18): the File menu item and the dialog (`dialog.png`, the same parts, format, settings and buttons as the real app's); for each format, the picker the page shows, the suggested name and the file types (a save picker for one file: `base.pdf` with "PDF files", `.mid .midi .kar` with "MIDI files"…; a folder picker for the four pages of `search-fixture`, which become `search-fixture-1.png` to `-4.png`); a cancelled picker leaves the Export dialog open, and Export… then works; the "File already exists" question (`replace-question.png`) with Skip and then Replace all writes 4 files and skips 1; an audio format says it isn't available and asks for no place. Unit tests for `exportfiles.js` (`tests/unit/exportFiles.test.ts`, 10).

Not compared, or different:

- **The native dialogs were not driven.** The pickers were replaced in the test, as in items 2a and 2b. So it is not known yet how Chrome's Windows save dialog shows the format's type (the real app shows "Braille files (*.brf)"; the page gives "Braille files" and the suffix), nor how Chrome's folder picker and its permission prompt look. Chrome asks before a page can write into a folder ("Let site edit files?"), which the desktop doesn't.
- **Several files go into a folder the user picks, not next to a name the user types.** The desktop's save dialog lets the user change the name the files start with (`parts.pdf` → `song.pdf`, `song-Flute.pdf`…); the browser's folder picker has no name, so the files keep the suggested one.
- **"Open destination folder on export"** is shown and kept, but a page can't open a folder on the computer, so it does nothing.
- **Braille's name in the list:** "Braille (basic bar-over-bar)" on the web, "Braille (basic measure-over-measure)" in the real app, which loads its English (United States) translation; the web has no translations (languages module off), so the app's British English texts show everywhere ("bar" for "measure").
- **The buttons' order:** the web shows Cancel, then Export…; the real app on Windows shows Export…, then Cancel (`ButtonBox` orders them by platform).
- **Braille with other tables:** only the tables of the default settings are in the web build; a lyrics table picked in Preferences (not on the web yet, item 2e) would be missing.
- **Not done here:** the audio formats (2c2), MP4 video (2c3), and exports larger than these four scores (the files are kept in memory twice for a moment: the app's copy and the page's).

**Item 2a's real dialogs, run at last [run].** With the screen unlocked, `keys/real-picker.mjs` ran (Chrome with a window, the paths typed into the Windows dialogs): 7 of 8. The Open dialog ("Select a file this site can read") took the typed path and the MIDI file opened; after Ctrl+S on the import, the Save dialog ("Warning: this site can see edits you make") saved it to the typed path, a score with notes; a `.mscz` opened through the real dialog. The one that failed: Ctrl+S on that `.mscz` saved in the app (`success save file`, `onProjectSaved … save`), but the page's write to the opened file never finished, and the status stayed "base.mscz". The likely cause is the one item 2a expected, Chrome asking for permission to write to a file the page only opened, which the script doesn't answer; the screenshot taken then shows no prompt, so this is not confirmed. The desktop writes without asking. Left for a later look at item 2a.

Unit tests (247, 1 skipped), browser tests (32), `check-save.mjs` (33 of 33), `file-menu.mjs` (33 of 33, with the menu's new positions), `picker-options.mjs` (11 of 11) and `export-formats.mjs` (53 of 53, and 18 of 18 on `parts.mscz`) passing on the new build. The 14 key scenarios were not run again: this item changed no editing code.

### File > Export of audio: MP3, WAV, OGG, FLAC and AAC (2026-11-06)

**Status: the five audio formats of File > Export are written on the web, by the same writers and the same encoders as the desktop's, and what the web writes is the real app's file: the same length to the sample in 20 of 20 files, the same headers, the same loudness, and a difference sample by sample far below hearing (WAV: at most −119 dB on the first export of a visit; FLAC −69 to −81 dB; the lossy formats differ more, as their encoders amplify tiny input differences). A 66-minute score gives an MP3 of 63,154,049 bytes, as the real app's.** Item 2c had listed them with "not available in the web version yet".

**What the desktop does [source].** The audio formats' settings pages (`Mp3SettingsPage.qml` and the others, `AudioSettings.qml`): MP3 and AAC have Sample rate and Bit rate (the same setting for both), WAV and FLAC Sample rate and Sample format, OGG nothing (Opus is always 48 kHz); all say "Each selected part will be exported as a separate audio file." (audio writers only do `PER_PART`). On Export…, `ExportProjectScenario::exportScores` shows a progress dialog, "Exporting audio…" with a bar and Cancel, and for each file calls the writer, whose `AbstractAudioWriter::doWriteAndWait` waits for the audio to start, sets the notation (a part mutes the other instruments), asks the engine for `SaveSoundTrack`, and runs the event loop until the engine answers. The engine (`EnginePlayback::saveSoundTrack`, `SoundTrackWriter`) renders the score offline at the export's sample rate, in its own thread, and its encoder (lame, opus/opusenc, libFLAC, fdk-aac, or the WAV writer) writes the file at the path the app gave. Cancel aborts the engine's render.

**What changed:**

| Change | Where |
|---|---|
| The audio export module in the web build (`MUE_BUILD_IMPEXP_AUDIOEXPORT_MODULE`): its writers and settings run in the app | `overlay/SetupConfigure.cmake` |
| The encoders in the audio engine (`MUSE_MODULE_AUDIO_EXPORT` in the `MuseAudio.js` project): lame, opus and opusenc, flac and fdk-aac compile for WebAssembly from the same sources, with no change. `MuseAudio.js` grew from 2.0 to 3.6 MB | `overlay/src/web/audioengine/CMakeLists.txt` |
| The engine writes the file in its own in-memory file system (the worklet has one, the page another), making the folders first; once the encoder has closed it, the bytes go to the app on the RPC port, just before the answer to `SaveSoundTrack`, so the app has the file when it hears the export is done | `overlay/src/framework/audio/engine/internal/engineplayback.cpp` (new in the overlay) |
| The page hands those bytes to the app (`parityExportedAudioFile`), which puts them in its file system at the same path; a file for an export already given up on is dropped | `overlay/src/web/appjs/distr/muimpl.js`, `overlay/src/importexport/audioexport/internal/abstractaudiowriter.cpp` (new in the overlay) |
| `doWriteAndWait` can't wait on a page (the engine's answers arrive only between the page's tasks), so on the web it returns at once, as with `WAIT_FOR_COMPLETION` off (what the desktop's video export uses); if the audio hasn't started (the first press brings the sound font), the export starts when it does. A cancelled export puts the score back at once; the engine's late answer is ignored | `abstractaudiowriter.cpp` |
| `exportScores` for audio on the web (`exportAudioOnWeb`): the same progress dialog, files, names, retry question and Cancel, one file after another as each is done, then the files go to the page as for the other formats. On Cancel, the empty file the save picker made is removed (the desktop removes the file it had started) | `overlay/src/project/internal/exportprojectscenario.cpp` and `.h`, `overlay/src/web/appjs/distr/exportfiles.js`, `site/index.html` |
| The export starts once the Export dialog has closed, as on the desktop (it hides first): started while it was closing, the progress dialog opened but often did not show, and Cancel could not be clicked | `overlay/src/project/qml/.../Export/exportdialogmodel.cpp` |
| The engine's log goes to the worklet's console in release too (it was off), which is how the next defect was found | `overlay/src/web/audioengine/webaudioengine.cpp` |

**Defect found and fixed: the engine's stack.** Exporting OGG after another export, or a few exports in a row, stopped the engine: "RuntimeError: memory access out of bounds" in its `process`, then no sound and no answer, and the export never ended. Opus keeps large arrays on the stack (variable length arrays), and Emscripten's default stack is 64 KB: the OGG encoder overran it and corrupted the engine's memory, which showed only later. The engine now has 5 MB (`-s STACK_SIZE=5MB`, Emscripten's old default; a desktop thread has at least 1 MB). After that, FLAC, OGG, AAC, MP3, WAV and OGG again in one visit: 6 of 6, no error.

**Against the real app [run].** Four scores: `rich-fixture.mscz` (clarinet and piano, 15.5 s), `drums.mscz`, `tempo.mscz` (tempo changes) and `parts.mscz` (four instruments with parts; it renders silent in both apps). `keys/real-export-formats.ps1 -suffixes mp3,wav,ogg,flac,aac` exports each with `MuseScore4.exe -o` (the same writers as the dialog, with the default settings, as the web's); `keys/export-audio.mjs` exports each in real Chrome through the app's own dialog (the pickers replaced as in item 2c); `keys/compare-audio-exports.mjs` compares the headers, and the sound decoded by Chrome:

| Format | Result, 4 scores |
|---|---|
| WAV (32-bit float, 44,100 Hz, stereo) | same size to the byte and same header in 4 of 4; same length in samples; sample by sample, the first export of a visit differs by at most −119 dB (110 dB below the music, rounding), and later exports in the same visit by at most −68 to −85 dB; `parts` identical byte for byte |
| FLAC (16-bit, 44,100 Hz) | same header and length in samples, 4 of 4; size within 0.03%; difference at most −69 to −81 dB; `parts` identical |
| MP3 (128 kBit/s, 44,100 Hz) | same size to the byte, the same header and the same number of frames, 4 of 4; after decoding, same length, level and envelope, the difference 54 to 63 dB below the music; `parts` identical |
| AAC (ADTS, AAC-LC) | same size to the byte, same frames, 4 of 4; difference 34 to 43 dB below the music |
| OGG (Opus, 48 kHz) | same header, same length (last granule), 4 of 4; size within 1 byte; difference 31 to 36 dB below the music (Opus's random stream serial number alone already makes the bytes differ) |

In all 20: the same length in samples, the level within 0.00 dB, the envelope (20 ms windows) correlated 1.0000 (0.9999 for `tempo.ogg`), and no shift. The lossy codecs' larger differences are their encoders' choices after a different last bit of the input, not a different sound. **A long score:** `goldberg.mscz` (119 pages, 66 minutes) to MP3: 63,154,049 bytes on the web and in the real app (the bytes differ from byte 1,260 on; this file is too large for the decoding in the page, so its sound was not compared); 3 to 4.5 minutes on the web (Chrome, this computer), 150 s with `MuseScore4.exe -o`.

**Checked in Chrome [run]** (`export-audio.mjs` on the four scores): the dialog (`dialog-mp3.png`: Sample rate 44100 Hz and Bit rate 128 kBit/s, as the desktop's QML; OGG without them); each format through the save picker with the format's type (`MP3 audio files`, `.mp3`…) and the desktop's suggested name; each part to its own file (all five selected, WAV): a folder picker and `parts.wav`, `parts-Bassoon.wav`, `parts-Clarinet_in_Bb.wav`, `parts-Flute.wav`, `parts-Oboe.wav`, the desktop's names; the progress dialog ("Exporting audio…", the bar, Cancel; `progress-dialog.png`). Exports of these 15–18 s scores took 0.6 to 4.3 s, the page's writing included. **Cancel** (`CANCEL_SCORE=goldberg.mscz`, 5 of 5 with the parts checks): Cancel in "Exporting audio…" closes it at once, nothing is written and the empty file the save picker made is removed; the engine finished its file 171 s later, its answer and its file were ignored; then the same MP3 export to the end worked (63,154,049 bytes, 269 s).

Not compared, or different:

- **While the engine renders, the browser's audio stops.** The engine renders in the AudioWorklet, the thread that plays the sound, in one go (the desktop's engine has its own thread); Chrome logs "The AudioContext encountered an error from the audio device or the WebAudio renderer" during a long export, and the sound comes back after it. Nothing plays during an export in the desktop either, but its audio device keeps running.
- **Cancel stops the export at once in the app, but not the engine's render.** The engine hears of it only when it is done with the file (on the desktop it stops within a block): the score is usable at once, the late file is dropped, and a new export waits until the engine is free (about 3 minutes for the 66-minute score).
- **Later exports in a visit differ a little more from the real app** than the first (WAV: −68 to −85 dB against −119 dB): something in the engine is left from the earlier export. `MuseScore4.exe -o` always starts fresh; whether the desktop's second export in one session differs the same way was not checked.
- **Settings other than the defaults: one compared.** MP3 at 48000 Hz and 320 kBit/s, picked in the web dialog (`MP3_SETTINGS=1`): the web wrote `[export] audio\mp3Bitrate=320`, `audio\sampleRate=48000` in its `MuseScore4.ini`, and `MuseScore4.exe -o` with the same two lines gave a file of the same size (622,080 bytes), the same header and 648 frames, the same length, the difference 60 dB below the music. The sample formats of WAV and FLAC (16-bit, 24-bit) and the other rates were not tried.
- **Not checked in the real app's window:** its dialog with an audio format, its progress dialog and its Cancel (the source was followed; the web dialog shows the desktop's own QML). The real save dialog of the browser was not driven (as in item 2c).
- **The test harness's clicks:** in this headless Chrome a click on the app's File menu was lost now and then (`export-audio.mjs` then tries again), and reading a few MB back out of the app's tab made its software WebGL lose its context: the script reads the files from another tab.

The app was rebuilt five times (`MEM_LIMIT=3g MEM_SWAP_LIMIT=10g JOBS=1`, `memory-guard.ps1` at 400 MB; the first link, at 2 GB, had `wasm-opt` killed inside the container), the engine alone three more. On the last build: unit tests (249, 1 skipped; 2 new for the cancelled export in `tests/unit/exportFiles.test.ts`), browser tests (32), `export-audio.mjs` (25 of 26 on the four scores with the MP3 settings: the failing one, each part to a file, was a lost click on the File menu, before the script tried the menu again; then 5 of 5 for parts and Cancel), and item 2c's `export-formats.mjs` again, because the Export dialog now closes before the export starts: 53 of 54, the one failing being its old check that an audio format "is not available yet", now replaced ("an audio format asks for a place", 18 of 18 on `parts.mscz`).

### File > Export of video: MP4 (2026-11-07, item 2c3)

**Status: "MP4 video" is in File > Export on the web, with the desktop's settings page, and what the web writes is the real app's video: the same streams (H.264 Main 1920×1080 yuv420p at 24 fps with libx264's options, AAC-LC 44,100 Hz stereo), the same number of frames and the same durations in 5 of 5 scores, the pictures 37 to 45 dB PSNR from the real app's frame by frame (the same page, cursor and title; the differences are anti-aliasing and the known text widths), the "Made with MuseScore" end at 62 to 66 dB, and the sound the same length to the sample. It takes 6 to 10 times longer than the real app (44 to 75 s for these 11 to 19 s scores, against 5 to 7 s).** Before, the video module was off on the web and the format was not listed.

**What the desktop does [source and run].** The video export module (`src/importexport/videoexport`) registers a writer for `mp4`; the Export dialog lists "MP4 video" with `Mp4SettingsPage.qml`: the AAC settings (Sample rate, Bit rate), Video resolution (2160p, 1440p, 1080p; 1080p by default), "Use page layout" or "Reflow to fit video resolution", and "Each selected part will be exported as a separate video file." The desktop doesn't bring FFmpeg: `VideoEncoderResolver` looks for the user's FFmpeg 4 to 8 DLLs in the folder of Preferences > Video (setting `application/ffmpegLibsDir`) or in the folders the FFmpeg installers register, loads them with `LoadLibrary`, and looks up 41 functions by name; without them, the settings page says "To export to this file format, an FFmpeg installation is required…", with "Download FFmpeg" and "Locate existing installation", and Export… is off. This computer has no FFmpeg DLLs (only a static `ffmpeg.exe` from WinGet), so the real app here shows that page. `VideoWriter::write` opens the encoder (`avcodec_find_encoder(AV_CODEC_ID_H264)`, which in the builds users download is libx264, Main profile, gop fps/2, no B-frames, the bitrate from Google's table: 10 Mbit/s at 1080p and 24 fps), makes the frames in another thread (`muse::Concurrent`): 3 s of the title in Muse Sans on black, then one frame per 1/24 s of playback, each the page under the cursor painted by `paintPrint` with the playback cursor, then 3 s decoded from the resource `video_made_with.mp4` (4K, 30 fps), while the AAC writer renders the audio with 3 s of silence before and after; then it muxes the AAC into the MP4 (`addAudio`).

**The oracle.** `keys/real-export-video.ps1` points `ffmpegLibsDir` in `MuseScore4.ini` at a shared FFmpeg 8.1 build (BtbN's `ffmpeg-n8.1-latest-win64-gpl-shared-8.1`, in `.cache/ffmpeg-win`, the kind the handbook's "Download FFmpeg" leads to) for one run, exports with `MuseScore4.exe --score-video -o x.mp4 x.mscz` (the same writer and configuration as the dialog's defaults) and puts the settings back. The real app's videos carry `x264 - core 165 … threads=10 … keyint=12 … rc=abr … bitrate=10000 … qpmin=10 qpmax=51` and `Lavf62.12.103`.

**What changed:**

| Change | Where |
|---|---|
| FFmpeg 8.1.3 (avformat 62, the desktop's "v8" code) and x264 (core 165, the "stable" branch, r3222) built for WebAssembly as static libraries, cut down to what the writer uses: the libx264 encoder, the mp4 muxer, the mov and aac demuxers, the h264 and aac decoders and parsers, `aac_adtstoasc`, the file protocol, swscale and swresample; no threads, no assembly. About 2.5 minutes in the image. The static libraries are 8.7 MB; `MuseScoreStudio.wasm` is now 110.8 MB with names and 87.5 MB as served (without names), the 1.9 MB clip and the font included; with Brotli the download is 23.5 MB, against 21.8 MB measured in item "Smaller download" (precompress.mjs) | `build-ffmpeg.sh` (new), `ffmpeg-wasm-check.c` (new: encodes with the desktop's options in node, 9 fps at 1080p) |
| The video module on in the web build; it links without Qt Concurrent | `overlay/SetupConfigure.cmake`, `overlay/src/importexport/videoexport/CMakeLists.txt` |
| `muse_media` links the static libraries; the "v8" handler finds the 41 functions in a table instead of the DLLs; the resolver makes the v8 encoder at once (the folder setting is not used), so the dialog shows the video settings and Preferences would say FFmpeg 8 | `overlay/src/framework/media/CMakeLists.txt`, `.../internal/ffmpeg/v8/ffmpeglibhandler.cpp`, `.../internal/videoencoderresolver.cpp` |
| The writer on one thread: `write()` opens the encoder, prepares the score as `doGenerate` and returns; the frames are made in steps of about 100 ms between the page's tasks (the same `generateLeadingFrames` and `generateScoreFrames`, now with a range of frames), the AAC comes from the audio engine meanwhile (item 2c2's path), and when both are done the encoder finishes, the audio goes in and `progress()->finished()` reports the result. Cancel puts the score back and removes the half-made files; an error comes through `finished()` too, because `exportScores`'s "Do you want to retry?" waits, which stops the app on the web | `overlay/src/importexport/videoexport/internal/videowriter.cpp` and `.h` |
| Two file systems: `muse::io::File` is the app's MemFileSystem on the web, FFmpeg sees only Emscripten's. The video is made in Emscripten's at the same path (the folder made first), the AAC is copied there for `addAudio`, the muxed file replaces the video there (`std::rename`, where the desktop uses `io::File::copy`), and the finished MP4 goes into the app's file system for the page | `videowriter.cpp`, `overlay/src/framework/media/internal/ffmpeg/v8/videoencoder.cpp` |
| `exportScores` sends `mp4` through the path of the audio formats (`exportAudioOnWeb`: one file after another as each ends, the progress dialog, Cancel, the retry question, then the page), with the desktop's title "Exporting…" | `overlay/src/project/internal/exportprojectscenario.cpp` |
| The notices list FFmpeg, x264 (GPL-2.0-or-later, with their license texts and credits) and the Muse Sans font; `source/` carries `ffmpeg-n8.1.3.tar.xz` (11 MB) and `x264-b35605a.tar.xz` (0.7 MB), linked from `source.html` | `make-notices.mjs`, `make-source.sh`, `site/source.html` |

**Against the real app [run].** Five scores, `chords`, `drums`, `tempo` (tempo changes; `tests/fixtures/playback/`), `rich-fixture` (clarinet and piano) and `parts` (four instruments; silent in both apps, as in item 2c2), 1080p and the dialog's defaults. `keys/export-video.mjs` exports each in real Chrome through the app's dialog (pickers replaced as in item 2c); `keys/compare-video.mjs` compares with ffprobe and ffmpeg of the shared build:

| Score | Streams (codec, profile, size, fps, frames, durations, brands) | Bytes web / real | PSNR title / score / end | Audio |
|---|---|---|---|---|
| chords | alike (336 frames, video 14.000 s, audio 17.043 s) | 1,346,679 / 1,338,185 | 37.6 / 44.1 / 62.1–63.7 dB | same length; difference at most −47.8 dB, rms −77.4 dB |
| drums | alike | 1,355,814 / 1,345,542 | 44.3 / 45.3 / 62.1–63.7 dB | same length; at most −41.3 dB, rms −72.2 dB |
| tempo | alike (496 frames) | 1,792,339 / 1,781,350 | 39.1 / 43.1 / 61.9–66.4 dB | same length; at most −52.5 dB, rms −83.6 dB |
| rich-fixture | alike (444 frames) | 2,196,109 / 2,172,106 | 39.1 / 41.8 / 62.1–63.7 dB | same length; at most −46.4 dB, rms −71.1 dB |
| parts | alike | 1,419,948 / 1,411,075 | 37.4 / 45.4 / 62.1–63.7 dB | silent in both, identical |

The PSNR is the lowest frame of each part (title, score, end); it hardly changes inside a part, as the page stands still and only the cursor moves. A look at frames of `chords` side by side (`compare-frames/`): the same title, the same page, the cursor on the same note. The bytes differ because x264 runs with one thread on the web and ten in the real app (its choices depend on the threads), and the frames because the text is drawn a little differently (item 2c's known differences). The AAC is the same length to the sample; its difference is that of item 2c2's AAC (34 to 43 dB below the music there).

**Checked in Chrome [run]** (`export-video.mjs`: `chords` 2 of 2, then the other four with Cancel and parts 10 of 10): the dialog with "MP4 video" (`dialog-mp4.png`: Sample rate, Bit rate, Video resolution 1080p, the two layouts, the parts sentence, as the desktop's QML); the save picker with "MP4 video" and `.mp4` and the desktop's suggested name; the progress dialog "Exporting…" with the bar and Cancel (`cancel-progress.png`); Cancel closes it, nothing is written, and the next export works; all five parts of `parts` selected: a folder picker and `parts.mp4`, `parts-Bassoon.mp4`, `parts-Clarinet_in_Bb.mp4`, `parts-Flute.mp4`, `parts-Oboe.mp4`, the desktop's names, one video each (293 s for the five).

Not compared, or different:

- **Slower, and the page stops answering for up to 17 s.** One thread, no x264 assembly: 44 to 75 s on the web against 5 to 7 s. The frames go in 100 ms steps, so the dialog moves, but the end (decoding 72 frames of the 4K clip and encoding them) runs in one go, as on the desktop, and the page doesn't answer meanwhile (9 to 17 s here). A long score takes minutes: about 10 frames per second at 1080p in node, fewer at 2160p.
- **FFmpeg comes with the site, not from the user.** The desktop's own FFmpeg pages ("FFmpeg installation is required", "Locate existing installation", Preferences > Video) never show on the web; Preferences > Video is item 2e. Which FFmpeg the desktop uses depends on the user's download; the web always uses FFmpeg 8.1.3 with x264 r3222, the versions of the build the real app was checked with.
- **Not tried:** 1440p, 2160p and "Reflow to fit video resolution" (the same code, not compared), the real app's dialog and progress window (its window was not used; `--score-video` is the same writer), other browsers.
- **To decide by the user (see PARIDADE "Exceções a confirmar")**: the site now hands out an H.264 encoder (x264) from its server; H.264 is under patents (Via LA), and the desktop app avoids carrying one by asking the user to install FFmpeg. And Muse Sans, the title font, says "All rights reserved" with no license; MuseScore Studio carries it inside the desktop app in the same way.

The app was built twice (`MEM_LIMIT=3g MEM_SWAP_LIMIT=10g JOBS=1`, `memory-guard.ps1` at 400 MB; the first link went down to 460 MB available and finished). The first build's export failed at once ("failed open file", the two file systems) and then stopped the app (the retry question waits): both fixed in the second.

### File > Print (2026-11-06)

**Status: File > Print… (Ctrl+P) prints on the web, through the browser's print dialog, and what Chrome prints is the real app's print: the same pages, the same page size and the drawing in the same place, in 4 of 4 scores (7 pages), compared with the real app printing to "Microsoft Print to PDF".** Before this, the web's File menu had no Print, and the action had no printer behind it (the print module is off on the web).

**What the desktop does [source, and the real app's window].** `print` (File > Print…, Ctrl+P, between Parts… and Quit) calls `PrintProvider::printNotation` (`src/print/internal/printprovider.cpp`): a `QPrinter` at high resolution with the score's page size (matched to a standard size; a size that matches none is left to the printer's default paper) and orientation, the whole paper with no margins (`setFullPage(true)`), the score's title (and the part's name) as the document's name, then the system's print dialog with the page range; then `NotationPainting::paintPrint`, the same painting as the PDF export, on the printer. On this computer (Windows 11) the dialog is Windows' own, "Printing from Win32 application - Print", shown by explorer (`print-dialog.png`): Printer (Microsoft Print to PDF, the default, and the only printer besides OneNote), Orientation, Print to file, Pages, More settings, and "This app doesn't support print preview". Print to "Microsoft Print to PDF" then asks "Save Print Output As" with an empty file name (`save-dialog.png`); the PDF has the score's title as its title.

**What changed:**

| Change | Where |
|---|---|
| Print… in the web's File menu, at the desktop's place (after Parts…, between separators) | `overlay/src/web/appshell/view/appmenumodel.cpp` |
| `printScore` on the web: the same page setup as `printNotation` (the score's page size matched to a standard one, no margins, the doc name as the PDF's title, 1200 dpi as `QPrinter::HighResolution`) on a `QPdfWriter`, which is what a `QPrinter` is on Linux, and the same `paintPrint` of every page; the PDF goes to the page (`printScorePdf`, with the doc name and the page count). The pages and copies are left to the browser's dialog, as the desktop leaves them to the system's | `overlay/src/project/internal/projectactionscontroller.cpp` |
| The page puts the PDF in a hidden frame and prints the frame: Chrome shows its print dialog with the score's pages. While it is open the page takes the score's name as its title, which Chrome uses for the job and for "Save as PDF" (the desktop's doc name), and gets its own back at the next key, click or focus. A browser that can't show a PDF in a page (`navigator.pdfViewerEnabled` false: Chrome on Android, or set to download PDFs) can't print one from a frame either, so the PDF is downloaded, named after the score, for the system's viewer to print | `overlay/src/web/appjs/distr/printscore.js` (new), `site/index.html`, `overlay/src/web/appjs/install.js` |

The app was rebuilt once (`MEM_LIMIT=2g MEM_SWAP_LIMIT=10g JOBS=1`, `memory-guard.ps1` at 400 MB), ending with `docker exit 0`; the `.wasm` without names is 86.4 MB.

**Against the real app [run].** The four scores of item 2c (`base`, `parts`, `lyrics`, `search-fixture`, 7 pages in all). `keys/real-print.ps1` prints each in the real app's window (`play-real.ps1`, a copy of the score, the settings put back): Ctrl+P, Print in the Windows dialog with "Microsoft Print to PDF" (the script stops if that is not the default printer), the path typed into "Save Print Output As". `keys/print.mjs` prints each in Chrome with a window and `--kiosk-printing`, its destination set to "Save as PDF" in the profile, so Chrome writes what it prints to a file with no dialog; it also keeps the PDF the app gave the page. `keys/compare-print.mjs` renders both with pdf.js:

| Score | Pages | Page size | Drawing (100 dpi) |
|---|---|---|---|
| `base` | 1 / 1 | 612 × 792 pt (Letter) in both | ink in the same box; 0.19% of the pixels differ |
| `parts` | 1 / 1 | same | same box; 0.11% |
| `lyrics` | 1 / 1 | same | same box; 0.01% |
| `search-fixture` | 4 / 4 | same | same box within 1 px; 0.11 to 0.45% |

The pixels that differ are the edges of thin lines (staff lines, stems, barlines: the real printer rounds them to its 600 dpi device pixels; at 300 dpi, 0.14 to 0.83% differ, all on line edges, `base-crop.png`), and a few text edges, the text-width difference known since Phase 0: nothing moved. The PDF the app gives the page and what Chrome printed from it render the same (the same numbers for both).

**Checked in Chrome [run]** (`print.mjs`, 28 of 28 on the four scores): File > Print… and Ctrl+P each print once; the printed file is named after the score's title ("Note Input Base.pdf", "Search Fixture.pdf"; "Untitled score.pdf" for the two without a title, the desktop's `projectWorkTitleAndPartName` for them); the app's PDF has every page; the page's title comes back after a click; Ctrl+P right after a print prints again (the keys still reach the app); with no score, Print… is off in the menu (`no-score-menu-file.png`) and Ctrl+P prints nothing; with `pdfViewerEnabled` false, the PDF is downloaded as "Note Input Base.pdf" and the status says so. **Chrome's real print dialog** (`print-dialog.mjs`, without kiosk printing, keys through the system with `os-keys.ps1`, 3 of 3): Ctrl+P opens it with the score's page and "Note Input Base" in the window's title (`print-dialog.png`: Destination, Pages, Pages per sheet, "See more", Save/Cancel); Esc closes it, and then Ctrl+P from the keyboard reaches the app and opens it again; after that the page has its own title back. Unit tests for `printscore.js` (`tests/unit/printScore.test.ts`, 5).

Not compared, or different:

- **The dialog is the browser's, not the system's.** Chrome's has a preview, which the real app's doesn't; it has no Orientation choice for a PDF (the page's own is used, as `printNotation` sets it); copies and the other printer settings show only with a printer as the destination, which was not tried (there is no printer on this computer, and nothing was sent to one).
- **The file name:** "Save as PDF" in Chrome suggests the score's name; "Microsoft Print to PDF" from the real app suggests none. Chrome's PDF has no title, the real app's has the score's.
- **A page size that matches no standard size** keeps the score's own size on the web; the desktop leaves it to the printer's default paper. Not tried; all four scores are Letter. A landscape score was not tried either.
- **Printing a part** (the doc name with the part's name) was not tried; it uses the same `projectWorkTitleAndPartName` as the desktop.
- **Other browsers and phones:** only Chrome on Windows. On a browser without an inline PDF viewer the PDF is downloaded instead (checked only by faking `pdfViewerEnabled` in Chrome).

### The basic editor, part 1: the whole flow, the New score dialog and instruments (2026-11-06)

**Status: item 5a. A musician's whole flow was walked through on the web, and nothing in it is broken: the New score dialog, Layout > Add (add and remove instruments), Replace instrument, notes, a dynamic and an articulation from the palettes, the Properties panel, lyrics (Ctrl+L), chord symbols (Ctrl+K), Parts > Open all, and key signature, time signature and tempo from the palettes afterwards. The New score dialog and the instrument changes were then done in the real app's window with the same clicks, and the saved `.mscx` is identical to the real app's in both.** No code of the app changed; nothing was rebuilt.

**The walk-through [run, web only].** `keys/web-session.mjs` keeps one page open in real Chrome and runs steps sent to it, a few at a time, with screenshots (`.cache/item5/s/`). Flute and Piano in File > New, G major, 3/4, tempo 90 with "Show tempo marking", title and composer, Done; Layout > Add > New instrument, Violin and Viola added, Viola removed, OK; Flute's gear > Replace instrument > Oboe; notes with N, 5, G A B C D E; mf from the Dynamics palette, staccato from the toolbar, accent from the Articulations palette, its placement set to Below in Properties; Ctrl+L "la ri lo"; Ctrl+K "G", Space, "Am7"; Parts > Open all, the three parts in tabs, the Oboe part with its notes, dynamic, articulations, lyrics and chord symbols. The saved file has all of it (`<Dynamic>` mf, `articStaccatoBelow`, `articAccentBelow`, three `<Lyrics>`, two `<Harmony>` on beats 1 and 2, and `Excerpts/0_Oboe`, `1_Piano`, `2_Violin`). D major, 2/4 and Allegro from the palettes on measure 5 also landed. Only the New score dialog and the instruments were compared with the real app so far (below); the rest is items 5b to 5d.

**Against the real app [run].** `keys/play-real.ps1` now starts the app with no score (`none`: its Home page, then Ctrl+N) and takes `-ini` lines added to `MuseScore4.ini` for that run only (`[project]`, `shouldAskSaveLocationType=false`, `lastUsedSaveLocationType=1`, so the first save of a new score goes straight to the Windows file dialog, where `text:` types the path). A second `MuseScore4.exe` was started for this and closed after each run; the one already open was not touched. The steps are in `keys/editor/` (`wizard-real.txt` with `{dir}` for the folder, `wizard-web.txt`, `instruments-real.txt`, `instruments-web.txt`); the web runs them with `web-session.mjs <dir> <steps file>`, and `keys/compare.mjs <real dir> <web dir> <report> --all` compares (it now keeps parts at their own path instead of folding them into `score.mscx`). The real app's files are kept in `tests/fixtures/editor/` (`real-wizard.mscz`, `real-instruments.mscz`), so the web can be checked again without the real app.

| Flow | `.mscx` | `score_style.mss`, `viewsettings.json`, `automation.json` | `audiosettings.json` |
|---|---|---|---|
| File > New: Flute, Piano, G major, 3/4, ♩ = 90 shown, title, composer, Done | identical (also `creationDate` and `platform`) | identical | identical |
| On that score: Layout > Add > New instrument, Violin and Viola, Viola removed, OK; Flute's gear > Replace instrument > Oboe | identical | identical | the same tracks and values, in another order (below) |

**Which shortcuts reach the app from a real keyboard [run].** Playwright's keys go straight to the page, so Chrome's own shortcuts never meet them. `keys/os-shortcuts.mjs` presses each through the system (`os-keys.ps1`, which now also has F1 to F12, Space and Home), in Chrome with a window, with a note selected, and reads the action the app ran from its log. 18 of 21 reach the app: Ctrl+L, Ctrl+K, Ctrl+D, Ctrl+E, Ctrl+M, Ctrl+G, Alt+Shift+T, Ctrl+Shift+T (Chrome's "reopen closed tab" does not happen), Shift+S, Shift+V, Shift+N, Shift+O, Ctrl+J, Ctrl+R, Ctrl+B, Ctrl+A, Ctrl+F9 and Ctrl+Shift+I (no DevTools). **Ctrl+T (staff text) opens a new tab instead**: Chrome does not let a page have Ctrl+T, Ctrl+N or Ctrl+W, except, by Chrome's documentation, in full screen with the Keyboard Lock API (not tried; item 2f). **F9 (Palettes) and F7 (Layout) do nothing**, from the keyboard or from View: the panel actions have no handler on the web (no docking framework), which is item 2f.

What is different from the real app:

- **Plurals and other English wording.** The New score dialog says "32 measure(s), no pickup" where the real app says "32 measures, no pickup", and the Layout panel says "Tempo(s)" where it says "Tempo". These are the source texts; the real app shows them through its English (United States) translation (`locale/musescore_en_US.qm`, `instruments_en_US.qm`, picked from the system's languages), and the web build has the languages module off (`MUSE_MODULE_LANGUAGES OFF` in `SetupConfigure.cmake`) and ships no `.qm`. The same cause as "Braille (basic bar-over-bar)" in item 2c. Turning it on, or loading the English files, needs a build and the `.qm` files in the web package.
- **The order of the dialog buttons.** The real app on Windows shows OK, then Cancel (Add or remove instruments, Select instrument); the web shows Cancel, then OK, the Linux order (`ButtonBoxModel::chooseButtonLayoutType`, chosen at compile time; the web counts as Unix). Choosing by the user's system, as the `platform` tag already does, needs a build.
- **`audiosettings.json` after changing instruments:** the real app wrote `metronome, violin(3), piano(2), oboe(1)`, the web `metronome, piano(2), oboe(1), violin(3)`. The web's model of MSVC's `unordered_map` order (item 1d) assumes the tracks read from the file come first and the new ones after, by part id; in the real app the removed Flute was still in the map when Violin went in, which fits Violin going into Flute's bucket, just before it, and Oboe, added after Flute was gone, at the end (not checked with the hash model). Invisible to the user, and the file opens the same; fixing it means following the real sequence of inserts and erases, and a build.
- **Seen, not compared:** the web has no status bar (Workspace, Concert pitch, Page view, zoom buttons) and no Plugins or Help menu, and its top tabs are "Notation" and "Dev" where the real app has "Home", "Score" and "Publish". The fonts of the dialogs differ (the web's are not Windows' Segoe UI).

### The basic editor, part 2: notes, dynamics and articulations (2026-11-06)

**Status: item 5b. Notes, dynamics and articulations put in from the keyboard, from the palettes and the note input toolbar, and changed in the Properties panel give the same saved file as the real app with the same clicks and keys: the `.mscx`, `score_style.mss`, `audiosettings.json`, `viewsettings.json` and `automation.json` are identical in 3 of 3 flows.** No code of the app changed; nothing was rebuilt.

**Against the real app [run].** Each flow starts from `tests/fixtures/editor/real-wizard.mscz` (the real app's file of item 5a: Flute and Piano, G major, 3/4) and enters the same six notes first: the Flute's first rest clicked, N, 5 (quarter), G A B C D E, Esc. The steps are in `keys/editor/` (`keys-*.txt`, `palettes-*.txt`, `properties-*.txt`; the web's open the score themselves). The real app ran them in a second `MuseScore4.exe`, maximized, through `play-real.ps1` (settings, recent files and workspaces put back), saving with Ctrl+S over its copy; the web through `web-session.mjs <dir> <steps file>`. Both `play-real.ps1` and `web-session.mjs` now take `sclick:<x>,<y>` (Shift+click, for a range). `compare.mjs --all` compared the files; the real app's are kept as `tests/fixtures/editor/real-keys.mscz`, `real-palettes.mscz` and `real-properties.mscz`.

| Flow | What it does | `.mscx` and the other files |
|---|---|---|
| Keyboard | Left ×5 to the first note; Shift+S (staccato), Right, Shift+V (accent), Right, Shift+N (tenuto), Right, Shift+O (marcato), Right; Ctrl+D on the fifth note, the dynamics popup, `f`, Esc, Esc | identical |
| Palettes and toolbar | Dynamics and Articulations palettes opened; notes 1 to 3 (click, Shift+click) staccato from the palette; notes 4 to 6 the crescendo hairpin; note 1 mf; note 2 accent from the palette; note 5 tenuto from the note input toolbar | identical |
| Properties | Shift+V on note 2, the accent clicked, Placement Above; note 1 Notehead type cross; note 2 Small notehead; Ctrl+D `f` on note 4, the dynamic clicked, Position Above | identical |

The saved files hold what was asked: `articStaccatoBelow`, `articAccentBelow`, `articTenutoAbove`, `articMarcatoAbove` and a `<Dynamic>` `f` (keyboard); `mf`, three staccatos (`Below`, `Below`, `Above` on the stem-down B), `articAccentBelow`, a `<HairPin>` of subtype 0 and `articTenutoAbove` (palettes); `<head>cross</head>`, `articAccentAbove`, `<small>1</small>` and the dynamic with `<direction>up</direction>` (Properties). Both apps behave the same on screen as well: Ctrl+D opens the dynamics popup under the note; the first Esc after typing keeps the dynamic in edit mode with the popup, the second leaves it; a single click on a dynamic opens the same popup; and the Properties panel shows the same sections for a note (General; Note with Head, Stem and Beam), an articulation (Placement) and a dynamic (Scale, Avoid barlines, Voice assignment, Position).

What is different, or not compared:

- **Only the thumbnail differs** in the saved files (`Thumbnails/thumbnail.png`), as in every flow since item 2a: text drawn with other fonts.
- **Not tried:** the other dynamics and articulations of the palettes (one of each kind was), the palettes' More popups, dragging from a palette onto the score, double-clicking a palette cell with nothing selected, the `<` and `>` hairpin shortcuts (`add-hairpin`, `add-hairpin-reverse`), and the Playback and Appearance buttons of Properties.
- **The palettes left open** are kept in the real app's workspace between visits; on the web they start closed on every visit (no workspaces module, item 2f).

### The basic editor, part 3: lyrics, chord symbols and texts (2026-11-06)

**Status: item 5c. Lyrics (Ctrl+L with hyphen, Space, the arrows, Up and Down for verses, Shift+- for a melisma, Enter for a new verse, an accented syllable), chord symbols (Ctrl+K with Space, `;`, Shift+;, Ctrl+5 and the arrows), the title and composer changed by double-click, Add > Text > Subtitle, Lyricist and Staff text, key signature, time signature and tempo from the palettes in the middle of the score, Shift+, and Shift+. (hairpins), and an instrument change with its Select instrument… (`change-instrument`) give the same saved file as the real app with the same clicks and keys: the `.mscx`, `score_style.mss`, `audiosettings.json`, `viewsettings.json` and `automation.json` are identical in 7 of 7 flows.** Three defects were found and fixed, and the app was rebuilt.

**Defects fixed [run, built].**

- **Shift and a symbol key did nothing** (Shift+- add-melisma, Shift+, and Shift+. crescendo and diminuendo, Shift+; previous beat of a chord symbol, and Shift+digit durations of a tablature). The browser says what the key typed (`_` for Shift+-), and Qt for WebAssembly turns it into Shift+_, which matches no shortcut; on the desktop Qt also tries the same key without Shift (`QKeyMapper::possibleKeys`, from the Windows layout) and finds Shift+-. Fixed in two parts: the page follows each key in the capture phase and knows its unshifted character, from the keyboard's layout where the browser tells it (`navigator.keyboard.getLayoutMap()`, Chrome and Edge) or else from a US keyboard (`distr/keybase.js`, unit tests in `tests/unit/keyBase.test.ts`); and a key press that no shortcut took gets a second try in the app with that character, only when the focused item doesn't want the key itself, the same ShortcutOverride check Qt makes before a shortcut (`overlay/src/web/appshell/internal/shiftedkeyshortcuts.cpp`). Alt+Shift+digit (intervals) already worked.
- **An instrument change could not be added**: Add > Text > Instrument change (and the palette cell) showed "Sorry, instrument change on the web is not supported at this time." Upstream turns it off for the web because the desktop waits for the Select instrument dialog in a nested event loop, inside the edit that adds the element. On the web the instrument change now goes in at once, and the dialog's answer comes after: the chosen instrument is set up in a second edit merged into the first (one undo step, as on the desktop), and Cancel undoes the first (`overlay/src/notation/internal/notationinteraction.cpp`, `selectInstrument`).
- **The Add menu was not the desktop's**: it had no "Chords and fretboard diagrams" submenu (Chord symbol, Fretboard diagram, Fretboard diagram legend), Add > Measures lacked "Insert one measure before selection" and "Insert one measure at end of score" and had another order, and Add > Frames lacked "Insert fretboard diagram legend" and showed the "Insert at end of score" items flat instead of in a submenu. Now the same as `src/appshell/qml/MuseScore/AppShell/appmenumodel.cpp` (`overlay/src/web/appshell/view/appmenumodel.cpp`). The Text submenu also had the id of the Notes one.

**Against the real app [run].** Each flow starts from `tests/fixtures/editor/real-wizard.mscz`, and the ones with notes enter the same six notes first (as in item 5b). The real app ran each in a second `MuseScore4.exe`, maximized (`play-real.ps1`, which now takes `dblclick:`, `rclick:`, `move:` for a submenu, the keys `comma`, `semicolon` and `slash`, and writes the keyboard layout of the app's window to `steps.json`: `04090409`, US), the web in Chrome (`web-session.mjs <dir> <steps file>`). Text with capitals or accents went to the real app as characters (`text:`, SendInput with KEYEVENTF_UNICODE, whatever the layout), and `-`, `;` and `,` as keys. The steps are in `keys/editor/` (`lyrics-*`, `chords-*`, `texts-*`, `palettes-mid-*`, `hairpins-*`, `instrchange-*`), and the real app's files are kept as `tests/fixtures/editor/real-lyrics.mscz`, `real-chords.mscz`, `real-texts.mscz`, `real-palettes-mid.mscz`, `real-hairpins.mscz` and `real-instrchange.mscz`. `compare.mjs --all`:

| Flow | What it does | Files |
|---|---|---|
| Lyrics | Note 1, Ctrl+L, "Can" - "ção" Space "de" Space "a" - "mor" Space "meu"; Left ×2, "x", Right ×3; Down "fim" Up; Esc; note 1, Ctrl+L, Down, "Ou" - "tra", Shift+- ×2, "vez", Backspace ×4, Enter, "é", Esc | identical (before the fix: no melisma) |
| Chord symbols | Note 1, Ctrl+K, "G" Space "Am7" Space "D7" Left "m" Space "C/E" `;` "F#m7b5" Space "Bb" Shift+; "9" Ctrl+5 "E7" Esc | identical (G, Am7, Dm7, C/E, F♯m7♭5 9, B♭E7, the same in both) |
| Texts | Title double-clicked, Ctrl+A, "Nova Canção"; composer, "Beltrano"; Add > Text > Subtitle and Lyricist; Staff text "dolce" on measure 2 | identical |
| Palettes in the middle | Allegro on measure 9, 2/4 on measure 7, D major on measure 5 (the first rest clicked, then Right to the measure) | identical |
| Hairpins | Shift+, on note 1, Shift+. on note 4 | identical (before the fix: nothing) |
| Instrument change | Measure 3, Add > Text > Instrument change, Clarinet in B♭, OK; "To Clarinet" right-clicked, Select instrument…, Oboe, OK | identical (before the fix: refused) |

The flows of items 5a and 5b (`wizard`, `keys`, `palettes`, `properties`) were run again on the new build and are still identical to the real app's files. On screen the two behave the same: Tab in a chord symbol leaves it for the next panel in both (the status bar in the real app, the score's tab on the web, which has no status bar); the Select instrument dialog opens on Woodwinds with nothing chosen and OK off, from Add > Text and from the context menu; the context menu of an instrument change has the same items.

What is different, or not compared:

- **Cancel in the Select instrument dialog** leaves the score without the instrument change on the web (the saved file has none), as the desktop's rollback does, but by an undo: Redo then brings back an instrument change with the old instrument, where the desktop has nothing to redo. The real app's Cancel was not run: the screen was locked by then (`instrcancel-real.txt` is ready).
- **Keys from a real keyboard** were not tried for this item: the screen was locked. `keys/os-typing.mjs` is ready: it types lyrics and chord symbols through Windows into Chrome with a window (`os-keys.ps1` now has `char:` for a character whatever the layout and `layout:` to switch the Chrome window to the Brazilian ABNT2 layout and back), with the ç key, the tilde and acute dead keys, Shift+-, `;`, Shift+;, Shift+, and Shift+., and checks the saved `.mscx`. Playwright's keys carry the same `key` and `code` as Chrome's own, and Playwright types an accented letter as text input, which the app takes.
- **Ctrl+T** (staff text) stays with Chrome, as in item 5a; Add > Text > Staff text works. Ctrl+1 to Ctrl+9 (advance by a duration in a chord symbol) are Chrome's tab switching from a real keyboard; not tried.
- **AltGr on Windows**: `TextBase::isEditAllowed` takes Ctrl+Alt with a character as AltGr only when built for Windows (`Q_OS_WIN`), so on the web an AltGr character in a text (on ABNT2, for example ¹, ², ³, £, ¢, ¬, §, ª, º and °) may be refused. Not tried.
- **Not tried:** Add > Text > Title and Composer (the existing ones were changed by double-click), the other text types, Add > Chords and fretboard diagrams (only that it is in the menu), dragging from a palette, the palettes' More, and the instrument change from the Text palette's cell (the same `selectInstrument`).
- **Only the thumbnail differs** in the saved files, as before.

### The basic editor, part 4: parts (2026-11-06)

**Status: item 5d. The Parts dialog (Open all, Open selected, Create new part, and Duplicate, Rename, Reset and Delete in a part's menu, with their questions), the part tabs, editing in a part and in the score, closing a part's tab, and a saved score with parts opened again give the same saved file as the real app with the same clicks and keys: the score and every part in `Excerpts/` (`.mscx`, `.mss`, `viewsettings.json`, `audiosettings.json`), and the score's `score_style.mss`, `audiosettings.json`, `viewsettings.json` and `automation.json`, are identical in 4 of 4 flows.** One difference was found and fixed: each part's `audiosettings.json` listed its tracks in another order. The app was rebuilt.

**Against the real app [run].** Each flow ran in a second `MuseScore4.exe`, maximized (`play-real.ps1`, settings, recent files and workspaces put back; the one already open was not touched), and on the web through `web-session.mjs <dir> <steps file>`; `compare.mjs --all` compared the files, part by part at their own path. The steps are in `keys/editor/` (`parts-openall-*`, `parts-dialog-*`, `parts-edit-*`, `parts-reset-*`), and the real app's files are kept as `tests/fixtures/editor/real-parts-openall.mscz`, `real-parts-dialog.mscz`, `real-parts-edit.mscz` and `real-parts-reset.mscz`.

| Flow | What it does | Files |
|---|---|---|
| Open all | `real-wizard.mscz` (Flute and Piano), the Parts button, Open all | identical: `Excerpts/0_Flute`, `Excerpts/1_Piano`, both with `<open>1</open>`; the Piano tab in front |
| The dialog | The Flute's … > Duplicate, named "Flauta 2" (the name is ready to be typed over in both); Create new part, "Vazia"; the Piano's … > Rename, "Teclado"; Flauta 2's … > Delete, "Are you sure you want to delete this part?" answered No; Vazia's … > Delete (empty: no question in both); Flauta 2 clicked, Open selected | identical: only `Excerpts/0_Flauta_2` is saved, in both (the renamed Teclado and the deleted Vazia were never opened) |
| Editing | Open all; the Flute tab, its multimeasure rest, N, 5, G A B C D E, Esc, Enter (a system break, in the part only); the score's tab, the Piano's first rest, N, C D E, Esc; the Piano tab, then its close button (both then show the Flute tab) | identical: the notes in the score and in both parts, the `<LayoutBreak>` only in the Flute part, the Piano part with `<open>` off |
| Opened again, Reset | The editing flow's file opened (both show the score's tab and the Flute tab, not the closed Piano); the Parts button; the Flute's … > Reset, "Are you sure you want to reset this part?" answered Yes; Close; the Flute tab | identical: the Flute part without its break, and the parts saved in the same new order (`0_Piano`, `1_Flute`) |

On screen the two behave the same: the dialog has the same rows, menus (Duplicate, Rename, Reset off for a part never opened; Delete only for a part made in the dialog) and questions; a new or duplicated part starts with its name selected for typing; the tabs come in the same order, named after the parts, and the score's tab shows `*` after a change.

**Defect fixed [run, built]: the tracks in each part's `audiosettings.json`.** The real app wrote Flute then Piano, the web Piano then Flute, in every part of every flow (the same data, in another order). A part's solo and mute states are kept in a `std::unordered_map` (`NotationSoloMuteState`) and written in its iteration order, which differs between MSVC and the web's libc++, as with the score's own `audiosettings.json` in item 1d. The web now follows MSVC's order as the map changes (inserts from the file, from a new part and from the mixer, and erases), with the same model as item 1d (`overlay/src/notation/internal/notationsolomutestate.cpp`). After the rebuild all four flows are identical, `audiosettings.json` of each part included, and the earlier flows of items 5a to 5c (`compare.mjs --all` against `tests/fixtures/editor/`) still are: the instruments flow (from the opened `real-wizard.mscz`) with the `.mscx` identical and the known order of its `audiosettings.json` (item 5f), and the chord symbols flow only with the US layout given to the page (below).

**A note for the tests: the keyboard layout of this computer.** The chord symbols flow of item 5c first came out different after the rebuild (F♯m7♭5 without the 9, a "9" or "?9" on B♭): Windows had the Brazilian ABNT2 layout on by then, so `navigator.keyboard.getLayoutMap()` said `ç` for the `Semicolon` key, while Playwright's `Shift+Semicolon` is a US key (`:`); the app then tried Shift+ç, which is no shortcut. With the layout map replaced by the US one on the page (an `eval:` step first), the same steps give a file identical to `real-chords.mscz`. Not a defect of the app: a real ABNT2 keyboard sends `:` from the `Slash` key, whose layout character is `;`. Playwright cannot send that pair (its `Shift+Slash` is `?`), so this case is for `keys/os-typing.mjs`, which still has not run. Steps with Shift and a symbol key need the US layout on the page when Windows has another one.

The app was rebuilt once (`MEM_LIMIT=3g MEM_SWAP_LIMIT=10g JOBS=1`, `memory-guard.ps1` at 400 MB, `docker exit 0`).

What is different, or not compared:

- **The order of the buttons** of the questions: Yes, No in the real app, No, Yes on the web (the Linux order, item 5f).
- **Only the thumbnail differs** in the saved files, as before.
- **Not tried:** a part's instruments changed in its own Layout panel (an empty part from Create new part was made and deleted, never filled), several parts selected with Ctrl or Shift, Open selected with more than one, a part with an instrument change (the tracks of one part come from an `unordered_set`, whose order the web does not follow), the window title (the real app's shows "real-wizard - Piano"; the web's page has its own), removing a system break, and part-only changes other than a break (positions, styles of a part).
- **Printing and exporting a part** were checked in items 2c and 2c2 (exports), not in this item.

### The basic editor, part 5: the status bar (2026-11-07)

**Status: item 5e. The web now has the desktop's status bar at the bottom of the window: the description of the selection, Concert pitch, the view mode menu and the zoom controls, 28 px high, across the whole window under the mixer, with the dock separator above it, and View > Toolbars > Status bar shows and hides it with its check mark. With the same clicks and keys as the real app, the saved files are identical in 2 of 2 flows, and on screen the two behave the same.** Only the Workspace button is left out (no workspaces on the web yet, item 2f). The app was rebuilt.

**What was missing [run, built].** Upstream's web target has no status bar in its window (`src/web/appshell/qml/NotationFrame.qml`); it compiles an older copy of the model (`src/web/appshell/view/notationstatusbarmodel.cpp`) but nothing used it, and `toggle-statusbar` was in the View menu with nothing to run it. Now:

- `overlay/src/web/appshell/qml/NotationStatusBar.qml` is the desktop's `src/appshell/qml/MuseScore/AppShell/NotationPage/NotationStatusBar.qml` with one change: the Workspace button is hidden, because the web has no workspaces (`MUSE_MODULE_WORKSPACE` is off, and the stub has no name and no list, so the button would read "Workspace: " with an empty menu). The other controls (`PlaybackLoadingInfo`, `OnlineSoundsStatusView`, `ConcertPitchControl`, `ViewModeControl`, `ZoomControl`) come from the app's own QML modules, unchanged.
- `overlay/src/web/appshell/view/notationstatusbarmodel.{h,cpp}` are the desktop's model (v4.7.6) in place of upstream's older web copy, which subscribed to every score it had shown without letting go of the earlier ones (read in the code, not run: after switching to a part's tab and back, the old score's changes would still reach it).
- `NotationFrame.qml` draws it as `DockStatusBar` does (28 px, `backgroundPrimaryColor`, a 1 px separator above), at the very bottom, with the mixer above it, as in the real window.
- `WebPanelsState` starts with the status bar open, as the desktop's notation page does; `toggle-statusbar` toggles it (`applicationactioncontroller.cpp`), and View > Toolbars > Status bar shows the check mark from it (`applicationuiactions.cpp`).

**Against the real app [run].** The real app ran in a second `MuseScore4.exe`, maximized (`play-real.ps1`; settings, recent files and workspaces put back; the one already open was not touched), the web in Chrome (`web-session.mjs <dir> <steps file>`). The steps are in `keys/editor/` (`statusbar-*`, `statusbar-views-*`, `statusbar-toggle-*`), and the real app's files are kept as `tests/fixtures/editor/real-statusbar.mscz` and `real-statusbar-views.mscz`. `compare.mjs --all`:

| Flow | What it does | Files |
|---|---|---|
| Status bar | `real-wizard.mscz`; the Flute's first rest clicked; Concert pitch; the view menu, Continuous view (horizontal); zoom in; zoom out twice; the zoom menu, 50%; View > Toolbars opened; Ctrl+S | identical: `<concertPitch>1</concertPitch>` in `score_style.mss`, `"viewMode": "continuous_v"` in `viewsettings.json` (upstream's name for the horizontal view) |
| Views and zoom | The view menu, Continuous view (vertical); Page view; the zoom menu, Page width, Whole page, Two pages; Ctrl+0; Continuous view (vertical) again; Ctrl+S | identical: `"viewMode": "continuous_h"` |

On screen, step by step, the same in both: the selection's description on the left ("Rest; Duration: Measure; Voice: 1; Measure: 1; Beat: 1; Staff 1 (Flute)" in the real app); the Concert pitch box checked; the view menu with Page view, Continuous view (horizontal) and Continuous view (vertical), the current one highlighted, and the button reading "Continuous view" for both continuous modes; zoom in to 150%, out to 100% and 75%; the zoom menu with 25% to 1600%, Page width, Whole page and Two pages, the current one checked; typing 120 in the zoom field and Enter gives 120% in both; View > Toolbars > Status bar hides the bar (the score then reaches the bottom of the window, with no line left), the menu then shows it unchecked, and the same item brings it back. Page width and Whole page give other percentages (124% and 51% in the real window, 148% and 70% on the web), because the two windows have different sizes.

Ctrl+=, Ctrl+- and Ctrl+0 from a real keyboard (`os-shortcuts.mjs` with `ONLY=ctrl+equal,ctrl+minus,ctrl+0`; it now has these three, and `os-keys.ps1` the `equal` key) reach the app (zoomin, zoomout, zoom100: 150%, then 100%), and Chrome's own page zoom does not happen (the page's pixel ratio stays the same).

Earlier flows on the new build, with the mixer now above the status bar: `check-save.mjs` 33 of 33, and the flows `keys`, `properties`, `palettes`, `parts-edit` and `texts` still give files identical to the real app's (`compare.mjs --all`, 5 of 5, only the thumbnail differs). The app was rebuilt once (`MEM_LIMIT=3g MEM_SWAP_LIMIT=10g JOBS=1`, `memory-guard.ps1` at 400 MB, `docker exit 0`).

What is different, or not compared:

- **The Workspace button** is not shown (item 2f).
- **The description says "Rest(s)"** where the real app says "Rest": the web has no English translation files (item 5f, the same cause as "measure(s)").
- **Before the first click or key**, the left of the bar shows the playback loading bar, empty and without a title, until the sound font arrives (since item 1e it downloads on the first gesture); then "Loading audio samples" with its progress, and it goes away. The desktop shows the same bar while it loads sounds after opening a score, but it never waits for a gesture.
- **Whether the bar is shown is not kept** after reloading the page; the desktop keeps it in the workspace.
- **View > Toolbars:** Playback controls and Note input have no check marks on the web (their toolbars can't be hidden there), where the real app checks them (item 2f, with the panels' marks in the View menu).
- **Not tried:** the status bar in a part's tab, keyboard navigation into the bar (Tab, the arrows), the "more" button the desktop shows when a control doesn't fit (also off in the desktop's code), and Muse Sounds' online status (an accepted exception).

### The basic editor, part 6: English translations, the order of dialog buttons, and the track order (2026-11-07)

**Status: item 5f. The three differences seen in items 5a to 5e that needed a build are fixed and the app was rebuilt: the web now shows the real app's English (United States) texts, its dialogs put their buttons in the order of the user's system (the Windows order on Windows, as the real app), and `audiosettings.json` after adding and removing instruments lists the tracks in the real app's order. With the same clicks and keys, all 17 flows of items 5a to 5e give files identical to the real app's (only the thumbnail differs; the New score flow also has today's `creationDate`).**

**What changed [built].**

- **Translations.** The real app shows its texts through `locale/musescore_en_US.qm` and `instruments_en_US.qm`, picked from the system's languages; the web had the languages module off and no `.qm`, so it showed the source texts ("32 measure(s)", "Tempo(s)", "Rest(s)", "Braille (basic bar-over-bar)"). Now `MUSE_MODULE_LANGUAGES` is on (`overlay/SetupConfigure.cmake`), `LanguagesService` reads `languages.json` and the `.qm` files with `QFile` on the web (`overlay/src/framework/languages/internal/languagesservice.cpp`; the app's `MemFileSystem` lists no folders), and the page downloads `locale/languages.json` and the two `.qm` files of the language the app will pick (the language in `MuseScore4.ini`, or else the browser's languages, by the same rule as `LanguagesService::effectiveLanguageCode`), before `main()`, into `/files/share/locale` (`distr/localefiles.js`, unit tests in `tests/unit/localeFiles.test.ts`). `build-app-web.sh` makes the `en_GB` and `en_US` files with the Qt `lrelease` of the build image; they are byte for byte the ones in `C:\Program Files\MuseScore 4\locale`. One visit downloads 1.9 KB of `languages.json` and 197 KB of `.qm` with Brotli (`serve.mjs` and `precompress.mjs` now compress `.qm`).
- **Dialog buttons.** `ButtonBoxModel::chooseButtonLayoutType` picks the order when the app is built, for the system it is built for; the web counted as Unix and always had the Linux order (Cancel, OK; No, Yes; Don't save, Cancel, Save; Cancel, Export…). On the web it now picks it from the browser (`navigator.userAgentData.platform` or `navigator.platform`: Windows, macOS, or else Linux; Android counts as Linux), as the `platform` tag of a new score already did (`overlay/src/framework/uicomponents/qml/Muse/UiComponents/buttonboxmodel.cpp`).
- **Track order.** The web's model of MSVC's `unordered_map` order (item 1d) now replays the real sequence of inserts and erases of the project's `audiosettings.json` map, so a track added while a removed one is still in the map goes into the same bucket as on the desktop (`overlay/src/project/internal/projectaudiosettings.cpp`; the model, with `erase` in `msvc-hash-order.mjs`, gives `metronome, violin, piano, oboe`, the real app's in `real-instruments.mscz`; `tests/unit/msvcOrder.test.ts`).

**Against the real app [run].** On Chrome on this computer (Windows; Playwright's browser language is English, United States, as the real app's system language here):

| What | Real app | Web before | Web now |
|---|---|---|---|
| New score, Measures | "32 measures, no pickup" | "32 measure(s), no pickup" | "32 measures, no pickup" |
| Layout panel | "Tempo" | "Tempo(s)" | "Tempo" |
| Status bar, a measure rest | "Rest; Duration: Measure; …" | "Rest(s); …" | "Rest; Duration: Measure; Voice: 1; Measure: 1; Beat: 1; Staff 1 (Flute)" |
| Export, Format list | "Braille (basic measure-over-measure)" | "Braille (basic bar-over-bar)" | "Braille (basic measure-over-measure)" |
| Add or remove instruments, Select instrument | OK, Cancel | Cancel, OK | OK, Cancel |
| Parts: delete and reset questions | Yes, No | No, Yes | Yes, No |
| Do you want to save changes…? | Save, Don't save, Cancel (by the code, the same Windows layout) | Don't save, Cancel, Save | Save, Don't save, Cancel |
| Export dialog | Export…, Cancel (item 2c) | Cancel, Export… | Export…, Cancel |
| `audiosettings.json` of the instruments flow | `metronome, violin, piano, oboe` | `metronome, piano, oboe, violin` | identical |

The real app's button order comes from the positions its recorded steps click (`keys/editor/*-real.txt`: OK left of Cancel, Yes left of No) and from item 2c; it was not opened again for this item. The "File already exists" question (Replace, Replace all, Skip, Skip all) has its own buttons and did not move. The New score dialog's Cancel, Back, Next and Done are laid out by the dialog itself and did not move.

The web steps whose buttons moved were changed (`keys/editor/instruments-web.txt`, `instrchange-web.txt`, `instrcancel-web.txt`, `parts-dialog-web.txt`, `parts-reset-web.txt`, and the positions in `file-menu.mjs`, `export-formats.mjs` and `export-audio.mjs`). Then all 17 flows of items 5a to 5e (`wizard`, `instruments`, `keys`, `palettes`, `properties`, `lyrics`, `chords`, `texts`, `palettes-mid`, `hairpins`, `instrchange`, `parts-openall`, `parts-dialog`, `parts-edit`, `parts-reset`, `statusbar`, `statusbar-views`) were run on the new build (`web-session.mjs`, with the US layout given to the page, as in item 5d) and compared with the real app's files in `tests/fixtures/editor/` (`compare.mjs --all`): 17 of 17 identical, `audiosettings.json` of the instruments flow included; only the thumbnails differ, and the New score flow's `creationDate` (the fixture was saved the day before). `file-menu.mjs` 33 of 33, `check-save.mjs` 33 of 33 and `export-formats.mjs` on `parts.mscz` 18 of 18 with the new positions.

The unit tests of the page script had a type error that only `npm run build` (and so `npm run test:e2e`) caught: the fake `fetch` of `tests/unit/localeFiles.test.ts` returned a buffer typed `ArrayBuffer | SharedArrayBuffer`; it now returns a copy typed `ArrayBuffer`.

The app was rebuilt once (`MEM_LIMIT=3g MEM_SWAP_LIMIT=10g JOBS=1`, `memory-guard.ps1` at 400 MB, at least 1.36 GB available during the build, `docker exit 0` for the app and the audio engine). The first try, the day before, was stopped for lack of memory before linking.

What is different, or not compared:

- **Other languages.** With a browser in another language, the web downloads `languages.json` and asks for that language's files, which are not shipped yet (only `en_GB` and `en_US` are built): with `pt-BR`, both `.qm` give 404, the app says "Could not find resource", starts normally and shows the source texts ("measure(s)"), where the real app on a Brazilian Portuguese system shows Portuguese. The other languages, and Preferences > Language, are item 2e. **Done in item 2e1** ("Edit > Preferences and the other languages"); that item also found that the page looked for the language in a `[languages]` section of `MuseScore4.ini`, which the app never writes (it writes `[General]`).
- **The button order on macOS and Linux** follows the code (the same table as the desktop's) and was not tried: only Chrome on Windows.
- **The real app's window** was not opened for this item; the comparison of files is against the real app's files kept since items 5a to 5e.

### Phones and tablets, by simulation (2026-11-07, item 6)

**Status: an assessment, not a change to the app.** Real Chrome 156 on this computer, with Chrome's device emulation (screen size, pixel ratio, `isMobile`, touch), touch events sent through DevTools (`Input.dispatchTouchEvent`), the processor slowed down (`Emulation.setCPUThrottlingRate`) and software WebGL. No real phone or tablet, no Safari: that is item 4. The real app was not used: it is a desktop app, and this item asks how the same interface works with a finger, not whether something matches it. All results are **[run]**, one run each, unless marked **[source]** or **[inference]**. Screenshots are in `.cache/mobile/` (not under version control).

Tools: `keys/web-session.mjs` now takes `DEVICE=phone|phone-land|tablet|tablet-land` (iPhone 15, 393×852 at 3×, and iPad 10th generation, 820×1180 at 2×, in CSS pixels) and `CPU=<rate>`, and the touch steps `tap:`, `dtap:` (double tap), `hold:` (press and hold), `swipe:` (one finger), `pinch:`, `pan2:` (two fingers moved together), `ime:` (text as an on-screen keyboard sends it, as input events with no key presses) and `focus` (the focused element inside Qt's shadow root). `measure-load.mjs --mobile` now taps the score once, so the sound font is asked for: before, it waited for it forever, because a phone run types no keys.

**The screen.** The app draws its desktop layout at the browser's CSS pixel size, whatever the screen. The palette panel keeps its width of 300 px; dragging its edge with a finger did not make it narrower, and it can't be closed on the web (View > Palettes does nothing there, item 2f).

| Screen (CSS px) | Processor | Score area (about) | What happens |
|---|---|---|---|
| Phone, portrait, 393×852 | ×4 | 93×650 | Unusable for editing: the panel takes three quarters of the width, the toolbars and the status bar are cut off at the right, the page's own bar wraps to three lines. The Parts dialog is wider than the screen: its third button is cut off |
| Phone, landscape, 852×393 | ×4 | 550×190 | One strip of one system. The bars above take 177 px of the 393 |
| Tablet, portrait, 820×1180 | ×2 | 520×975 | Usable. The note input toolbar and the playback controls are cut off at the right. The mixer opens over the lower half |
| Tablet, landscape, 1180×820 | ×2 | 880×615 | Like the desktop: everything visible |

**Touch.** Tried on the landscape tablet, and the first three also on the phone:

| Gesture | Result |
|---|---|
| Tap on a note | Selects it; the status bar says "Note; Pitch: E5 (sounding as D5); Duration: Triplet Eighth…". On 2026-11-05 this was "not confirmed" |
| Tap on a palette, then on one of its cells, with a note selected | The palette opens, and the staccato is added ("Articulation: Staccato above") |
| Tap on the menu bar, then on a menu item | The menu opens; Edit > Undo undid the last change |
| Tap on toolbar buttons (note input, a duration), then on the staff | A note is added where the finger touched. The pitch is the line or space under the finger: at 100% a staff step is about 3.4 px, against a fingertip of about 40 px, and there is no shadow note before touching (it follows the mouse pointer on the desktop, and a finger doesn't hover). One note landed two octaves too high |
| Pinch with two fingers | Zooms around the fingers, 100% to 191% for 100 to 220 px apart (the app's own `PinchArea`, `StyledViewScrollAndZoomArea.qml` **[source]**) |
| One finger dragged on empty space | Scrolls the score with the finger |
| One finger dragged starting on a note | **Drags the note**: F4 became F6 ("Undo 'Drag element'"). On the desktop a mouse drag on a note does the same; with a finger, trying to scroll changes the music |
| Two fingers moved together | Nothing (the pinch area takes both fingers and sees no change of distance) |
| Press and hold for 1 s on a note | No context menu. The selection became a range of two measures; why was not looked into |
| Double tap on the title | Text editing starts, and Qt focuses a hidden `<input inputmode="text">`, which on a phone brings up the on-screen keyboard; text sent as an on-screen keyboard sends it reached the title ("Rich Sonata & Fixture"). Outside text editing the focus is on a helper with `inputmode="none"`, so the on-screen keyboard does not appear in note input |
| Tap on the zoom menu of the status bar, the Properties tab, the Mixer button | All work |

**Sizes.** Toolbar buttons are 30×30 px (`MINIMUM_BUTTON_SIZE = 30` in `themeapi.cpp` **[source]**, and the screenshots), menu items 32 px tall, palette cells 47×25, the mixer's M and S buttons about 18×18. Apple asks for at least 44×44 points and Android for 48×48 dp: the app's targets are about 55% to 70% of that, and the palette cells half.

**What needs a keyboard or a mouse:** entering notes by letter (A to G) and durations by number, moving the pitch and the selection with the arrows, Shift+click and Ctrl+click for selections, the right-click menus (pressing and holding doesn't open them), anything shown on hover (tooltips, the note input shadow note), Esc and every shortcut. Undo, delete, copy and paste are also in the Edit menu. Whether every key command has a menu or toolbar path was not checked.

**Memory** (`measure-load.mjs --mobile --cpu 4`, phone screen, after one tap and the sound font):

| Score | App's WebAssembly memory | Audio engine's WebAssembly memory | Page process, private | GPU process, private |
|---|---|---|---|---|
| `rich-fixture` (44 KB), score open | 188 MB | 52 MB | 524 MB | 274 MB |
| `rich-fixture`, with the sound font | 188 MB | 226 MB | 759 MB | 284 MB |
| `goldberg` (119 pages), score open | 325 MB | 52 MB | 632 MB | 265 MB |
| `goldberg`, with the sound font | 390 MB | 390 MB | 1,100 MB | 283 MB |

These are Chrome's processes on Windows; Safari divides the work differently, and the GPU process is not in the page's limit. A WebAssembly memory grows and never shrinks. Starting took 13 s with CPU ×4 (no network limit); `goldberg` took 32 s to draw.

**The limits on iPhone and iPad,** from WebKit's bug tracker, not from Apple's documentation, which does not give them: a WebKit engineer wrote that "on iPhones, for most devices, the limit is 1.5GB" for the page's process, higher on iPad depending on the device ("for an 8GB device, the limit will be in the 4GB+ range"), and that typed arrays and WebAssembly memories share a 2 GB area on iOS (the Gigacage) ([WebKit bug 268816](https://bugs.webkit.org/show_bug.cgi?id=268816), 2024). It is a soft limit, applied when the system needs memory. Another report has a WebAssembly app killed with reason `per_process_limit` above 1.4 GB on an iPad mini 6 and an iPhone 13 Pro ([WebKit bug 256703](https://bugs.webkit.org/show_bug.cgi?id=256703)), and `memory.grow()` doesn't fail on Safari: the tab is reloaded ([WebKit bug 221530](https://bugs.webkit.org/show_bug.cgi?id=221530)). So a small score (about 760 MB) fits on an iPhone with room to spare, a 119-page score (about 1.1 GB, and more while editing and playing) is close to the limit on an iPhone, and an iPad has room **[inference]**. The two WebAssembly memories together (780 MB for `goldberg`) are within the 2 GB area.

**A risk found by reading the page:** the page starts audio on the first `pointerdown`, `keydown` or `click`, and stops listening after the first one (`AUDIO_START_EVENTS` in `site/index.html`). With a finger, `pointerdown` comes first, and a browser counts a touch as a user gesture only when the finger lifts (`pointerup`, `touchend`, `click`). Chrome lets audio start later in the visit anyway, once the page has had any gesture; Safari may not, which would leave an iPhone silent **[inference]**, not tried. To check in item 4.

**What emulation can't show:** Safari and its own bars (they take part of the screen), whether iOS shows the on-screen keyboard when Qt focuses its field (iOS shows it only for a focus during the touch itself), how fast a real phone's processor and GPU are, the real memory limit, and how it feels to hold.

**Assessment.** On a tablet in landscape, the interface works with a finger as it is: selecting, palettes, menus, toolbars, the Properties panel, the mixer, pinch to zoom, scrolling and text with the on-screen keyboard. What gets in the way: targets of 30 px or less, a drag that starts on a note moves it, no right-click menus, no note entry by letter without a keyboard, and the pitch of a tapped note is imprecise unless zoomed in. In portrait, the tablet is still usable, with the toolbars cut off. On a phone in landscape the score is a strip; in portrait it is 93 px wide and the app can't be used for editing, because the panel can't be closed.

**Recommendation:** a light adaptation, not the full phone layout, and memory not first:

- Light adaptation (1 to 2 weeks), with item 2f, which makes the panels close on the web: the panels as drawers, closed at the start on a phone; toolbars that scroll instead of being cut off; on touch screens only, larger targets (a scale of about 1.4 on the whole interface takes the 30 px buttons to 42); press and hold opens the right-click menu; one finger on a note that isn't selected scrolls instead of dragging, and two fingers scroll; a small touch bar with what has no button (pitch up and down, the arrows, Esc, the note letters); and audio started when the finger lifts. The functions underneath stay the same; the layout on a touch screen would differ from the desktop's, which goes beyond "exactly the same" and is the user's decision in item 4.
- With that, a tablet becomes good and a phone in landscape usable for opening, playing and small edits. Writing music on a phone in portrait stays poor with this interface; the full phone layout (1 to 2 months) only pays if item 4 shows people want to write on a phone.
- Memory doesn't need to come first: everyday scores take about half the iPhone limit. It should come before the site is public and before claiming large scores on an iPhone; the audio engine's memory (226 MB with a small score, 390 MB with `goldberg`) is the first place to look. Measure on a real iPhone in item 4.

### Before publishing: licenses, the source code offer and HTTPS (2026-11-07, item 3)

Code and checks only. Nothing was published: no site, no repository, no upload. Not legal advice; the license findings below are a reading of the license files.

**What is in the program.** From the link lines of `MuseScoreStudio.js` and `MuseAudio.js` in `build.ninja` (the `.a` files linked): 43 Qt libraries and 33 Qt plugins, the MuseScore modules, and, from the MuseScore tree, FreeType 2.14.1, HarfBuzz 12.3.0, liblouis 3.24.0, pugixml, PicoJSON, UTF8-CPP, the `kors_*` libraries, dtl, intervaltree, rtf2html 0.2.0, BeatRoot, libmei, mnxdom, JSON for Modern C++ and the JSON schema validator; in the audio engine FluidSynth 2.3.3, LAME 3.100, FLAC 1.4.3, Opus 1.5.2, libopusenc 0.2.1, stb_vorbis and FDK AAC 2.0.3. Not linked: KDDockWidgets, Crashpad, FFmpeg, dr_libs. Inside the `.wasm` also all the score and text fonts (`src/engraving/data/fonts/*.qrc`, `src/app/CMakeLists.txt`) and the UI icon font, and the Emscripten runtime (musl, libc++, libc++abi, compiler-rt). The page downloads `MS Basic.sf3` on its own.

**Licenses, from Qt's own SBOM** (`/opt/qt/6.10.2/wasm_singlethread/sbom/*.spdx.json` in the image): every Qt module is "LicenseRef-Qt-Commercial OR LGPL-3.0-only OR GPL-2.0-only OR GPL-3.0-only", except the WebAssembly platform plugin, `QWasmIntegrationPlugin`, which is "LicenseRef-Qt-Commercial OR GPL-3.0-only". So the web build as a whole can only be distributed under GPL-3.0, which is what MuseScore Studio is (`LICENSE.txt`: "GNU General Public License version 3"). Qt's bundled code (zlib, libpng, libjpeg, PCRE2, FreeType, HarfBuzz, md4c, tinycbor, double-conversion, glslang, SPIRV-Cross and others) is permissive and compatible.

**Compatibility with GPL-3.0,** per component: MIT, BSD, BSL-1.0, zlib, IJG, libpng, Apache-2.0 (SPIRV-Cross, libc++) compatible; LGPL-2.0-or-later (LAME), LGPL-2.1-or-later (FluidSynth, liblouis, rtf2html) compatible; BeatRoot is GPL-2.0 "or any later version", so usable under 3.0; FreeType is "FTL OR GPL-2.0-only", and FTL is the GPL-3.0-compatible choice; the fonts are OFL-1.1 (Bravura, Campania, Edwin, Finale Broadway, Finale Maestro, Gootville, Leland, MuseJazz, Petaluma), GNU FreeFont (GPL with the font exception) or MuseScore's own. **One exception: the Fraunhofer FDK AAC library** (AAC export, in `MuseAudio.js`). Its license asks to keep its text, to give its source free of charge, to rename modified versions, and grants no patent license (section 3: "You may use this FDK AAC Codec software ... only for purposes that are authorized by appropriate patent licenses"). The Free Software Foundation lists that license as incompatible with the GPL **[from memory, to confirm]**. The desktop MuseScore Studio ships the same library. This is a decision for the user (question in the report of item 3).

**Obligations and what now meets them:**

- The license texts and copyright notices with the binary copy (MIT, BSD, zlib, OFL, FDK). `make-notices.mjs` writes `THIRD-PARTY-NOTICES.txt` (484 KB, 52 KB with Brotli): each component with version, license and where it is; the Qt rows from the SBOM with their copyright lines; the Emscripten runtime; then the license files from the MuseScore tree and the Emscripten folder, and the standard texts (GPL-3.0, LGPL-3.0, OFL-1.1 and every SPDX id the Qt rows name, 30 texts) from the `LICENSES` folders of the Qt 6.10.2 sources, fetched once into `.cache/qt-licenses` (the Qt binaries don't carry them). It stops with a list if any text is missing. It lists a few Qt attributions that are not compiled into the WebAssembly build (the D3D12 and Vulkan ones), because the SBOM doesn't say per platform: more than needed, not less.
- The complete corresponding source (GPL-3.0 section 6). `make-source.sh` writes `source/`: `web-patch.diff` (300 KB, the 94 files of `overlay/` against v4.7.6), `web-build.tar.gz` (352 KB, `tools/engine-probe`: overlay, Dockerfile, build scripts, page), `VERSION.txt` (commit `96480d5`) and, with `FULL=1`, `MuseScore-4.7.6-web-source.tar.xz` (124 MB; 644 MB unpacked: the tag, the overlay copied over it, and `web-build/` with `SOURCE.txt`). Checked in the image: the patch applied with `patch -p1` to a clean `git archive` of the tag gives the 94 overlay files byte for byte (94 of 94), and the full archive holds them too (0 differences). Qt and Emscripten are pointed to at their own download sites (Qt 6.10.2 submodules at download.qt.io, Emscripten 4.0.7 on GitHub). GPL-3.0 6(d) lets the source be on another server only if the distributor keeps it available; a copy of the five Qt module sources next to the site would remove that dependency (a decision for the user).
- A visible link. The bar's link now says "Source code and licenses (GPL-3.0). Built from MuseScore Studio; not affiliated with MuseScore." and opens `source.html` in a new tab (the app stays open): what the program is, the license, the four source files, Qt and Emscripten, the notices, and a line for the project's public repository, "not published yet", until there is one. `rebuild.sh` now runs both scripts after copying the build (`SOURCE_FULL=0` skips the 3-minute archive).

**HTTPS.** `serve.mjs` serves over HTTPS with `TLS_CERT` and `TLS_KEY`; `make-test-cert.sh` makes a self-signed certificate for `localhost` and an address (30 days, `.cache/tls`). `keys/https-check.mjs`, in real Chrome, at this computer's network address (`192.168.1.16`, not localhost), plain http on 8091 and HTTPS on 8443, both `HOST=0.0.0.0`: 22 of 22. Over http the page is not a secure context and the `.wasm` comes gzip; over HTTPS it is a secure context and `MuseScoreStudio.wasm`, `MuseScoreStudio.js` come Brotli (21.9 MB instead of 31.4 MB); the app starts in both (3.0 to 3.4 s, no throttling); the bar's link opens `source.html`, and its six local links answer 200 with the right types (`.txt` and `.diff` are now served as text and compressed; `.xz` and `.gz` as downloads). Chrome had `--ignore-certificate-errors`; a real site needs a real certificate.

**What a host must do,** from `serve.mjs`: send the `.br` copies with `Content-Encoding: br` (and `Vary: Accept-Encoding`), `application/wasm` for the `.wasm`, and `Cache-Control: no-cache` with an `ETag` (the file names don't change between builds); hold files of 86 MB (the `.wasm` itself, for clients without Brotli) and 124 MB (the source archive). The page's scripts use no `SharedArrayBuffer` (single-threaded Qt build), so the `Cross-Origin-Opener-Policy` and `Cross-Origin-Embedder-Policy` headers that `serve.mjs` sends should not be required; not tried without them. Known per-file limits that matter here: GitHub Pages 100 MB and Cloudflare Pages 25 MiB **[from memory, to confirm]**; the choice of host is the user's.

**Names and icons, not changed** (needs the new name from the user): the page title is already neutral ("Score Editor (WebAssembly)"). The app's own texts still say MuseScore: 93 of the English source strings (`share/locale/musescore_en.ts`) contain "MuseScore", among them file type names ("MuseScore files"), help messages pointing to MuseScore.org and MuseScore.com, and "MuseScore Studio" in dialogs; which of them show on the web was not surveyed. The desktop logo (`src/appshell/.../mu_logo.svg`) and the app icons (`share/icons/AppIcon`) belong to the desktop shell, which the web build doesn't link; the web shell was not checked screen by screen for logos.

### Publishing on Coolify, and the site's own copy of the Qt sources (2026-11-07, item 3e)

The user's decisions of 2026-11-07: keep FDK AAC (as the desktop app does), host on their own server with Coolify, and keep a copy of the Qt sources next to the site. Code and checks only: nothing was pushed to a registry, deployed or published.

**The Qt sources.** `fetch-qt-source.sh` fetches the release archives of the five Qt 6.10.2 modules the build links (the five whose SBOMs `make-notices.mjs` reads) from `download.qt.io/archive/qt/6.10/6.10.2/submodules/` once into `.cache/qt-src`, checks them against the SHA-256 values Qt publishes (written into the script), and copies them to `source/qt-6.10.2/` with `SHA256SUMS` and a `README.txt`: qtbase 50,374,380 bytes, qtdeclarative 38,060,952, qt5compat 14,619,684, qtsvg 2,614,740, qtshadertools 1,152,340 (about 102 MB). The prebuilt Qt of the image comes from these releases: the SBOMs of qtbase, qtdeclarative and qtsvg in the image name the commits `000d6c6`, `09c7054` and `b925029`, which are the `v6.10.2` tags of those repositories (`git ls-remote`); the SBOMs of qtshadertools and qt5compat name no commit. `source.html` now links the five archives and `SHA256SUMS` on this server, with download.qt.io as their origin. `rebuild.sh` runs the script after `make-source.sh`. The Emscripten runtime is still pointed to on GitHub (not part of the decision).

**The image.** `deploy/Dockerfile` (`node:24-alpine`): `serve.mjs` and `site/` from `tools/engine-probe`, the build folder as it is (with the `.gz`, `.br` and `.zst` copies, `THIRD-PARTY-NOTICES.txt`, `source/` and the Qt sources) in `/srv/web`, `HOST=0.0.0.0`, port 8080, user `node`, and a `HEALTHCHECK` with `wget`. HTTPS is left to the proxy in front, as Coolify does it (Traefik with a Let's Encrypt certificate). The build output is not in Git, so Coolify cannot build it from the repository; `make-site-image.sh [tag]` checks that the build has what a published copy must carry and builds the image with two contexts (`docker build --build-context app=tools/engine-probe ... .cache/phase0/out/web`); `PUSH=1` builds for `linux/amd64` and `linux/arm64` and pushes to a registry (not run: that is the user's step). The image is 1.1 GB unpacked; the build context is 459 MB. `make-source.sh` was run again so that `web-build.tar.gz` and the full archive carry the new scripts.

**`serve.mjs` for a server that stays up:** a malformed address (`/%E0%A4%A`) made `decodeURIComponent` throw inside the handler and would have stopped the process; it now answers 400. A file that fails while being read closes that response only. `SIGTERM` and `SIGINT` end the process (node is process 1 in the container and had no handler: `docker stop` would wait 10 s; now 0.5 s). `SHA256SUMS` is served as text.

**Checked here, the way Coolify serves it** (`keys/coolify-local.sh up`: the container on plain http, 8093, behind Traefik 3.6.25 on HTTPS, 8443, with the test certificate and the `gzip` compress middleware that Coolify attaches to every application's router):

- `keys/site-image-check.mjs`: 24 of 24. Through Traefik, with Chrome's `Accept-Encoding`, `MuseScoreStudio.wasm`, `MuseScoreStudio.js` and `MuseAudio.js` come with `Content-Encoding: br`, and the bytes received are the build's `.br` files (same SHA-256 and size: 21,940,344 bytes for the `.wasm`), so Traefik neither compressed them again nor decoded them; COOP and COEP, `application/wasm`, `no-cache`, and 304 for the same `ETag`; with `identity`, the `.wasm` as it is (86,460,847 bytes); the source archive (124 MB) and the qtbase and qtdeclarative archives arrive whole (SHA-256 of the decoded body equals the file); a malformed address gets 400 from the container and from Traefik, and the site answers after it.
- **Found:** Traefik's compress middleware gzips the `.xz` archives again (it ignores `Cache-Control: no-transform`; tried with a small server behind it). The browser still saves the right file, but the download has no `Content-Length` (no total size in the browser) and the server spends CPU for nothing. With the middleware off (`PROXY_GZIP=0`, as with Coolify's "Enable gzip compression" unticked in the application's Advanced settings) the archives go as they are, with their size: 24 of 24 again. The app itself is the same either way, because `serve.mjs` already compresses what should be compressed. Recommendation in `docs/COOLIFY.md`: untick it. The name of that setting comes from Coolify's issue tracker, not from its documentation **[to confirm on the user's Coolify]**.
- `keys/https-check.mjs` at this computer's network address, http on the container (8093) and HTTPS through Traefik (8443): 34 of 34. Over http, gzip and no secure context; over HTTPS, Brotli and a secure context; the app starts in 3.8 s and 3.4 s; the bar's link opens `source.html`, and its 12 local links (now with the Qt archives and `SHA256SUMS`) answer 200 with their types and sizes.
- The container reports `healthy`; `docker stop` takes 0.5 s.

Not checked: a real Coolify (its generated labels may differ from the ones written in `coolify-local.sh`), a real certificate, a real registry, the server's architecture, and the time to download over the internet. The steps for the user are in `docs/COOLIFY.md`.

### Edit > Preferences and the other languages (2026-11-07, item 2e1)

**Status: item 2e1, the first part of item 2e. Edit > Preferences… is on the web, the dialog opens with all its pages, OK, Cancel and Reset preferences work, and every language of the real app is on the site: Português brasileiro picked in the dialog is written to `MuseScore4.ini` as the real app writes it, and after a reload the web shows the same Portuguese texts as the real app. What each option of each page does is items 2e2 to 2e5 (docs/PARIDADE.md).**

**What changed [built].**

- **The dialog could not work.** The preferences module, built for the web all along, includes the desktop `appshell/iappshellconfiguration.h` (OK, Cancel and Reset use its `startEditSettings`, `applySettings`, `rollbackSettings` and `revertToFactorySettings`; General uses the program start and welcome screen settings). Upstream's web shell declared its own, smaller `mu::appshell::IAppShellConfiguration`, with five functions: two classes with one name and different virtual tables. Now the web shell's `iappshellconfiguration.h` and `appshelltypes.h` forward to the desktop files, and its `AppShellConfiguration` is the desktop's (the same settings keys and defaults; only the lock of the session file between app instances is left out) (`overlay/src/web/appshell/`).
- **Edit > Preferences…:** the desktop's `preference-dialog` action and menu item, after a separator at the end of Edit, and the desktop's `openPreferencesDialog` (playback stops first) (`applicationuiactions.cpp`, `applicationactioncontroller.cpp`, `view/appmenumodel.cpp`).
- **Preferences > Folders stopped the app** ("RuntimeError: null function" in `FoldersPreferencesModel::load`, found with the function names put back into the `.wasm`): it asks `IExtensionsConfiguration` for the plugins folder, and with the extensions module off nothing registered one. The stub module now registers a configuration with the desktop's key (`application/paths/myPlugins`) and default (`<user data>/Plugins`) (`overlay/src/framework/stubs/extensions/`). Plugins themselves still don't load on the web.
- **All the languages.** `build-app-web.sh` now makes the `.qm` of every `.ts` of the tag (71 languages, `musescore_` and `instruments_`) and copies Qt's `qt_*.qm` and `qtbase_*.qm` by the install rule of `share/locale/CMakeLists.txt`, plus `files.json`, the list of the folder's `.qm` files. The 209 `.qm` files are byte for byte the 209 of `C:\Program Files\MuseScore 4\locale`; `languages.json` is the same text (the installed copy has CRLF line ends). The page downloads only the files of the language the app will pick, as the app scans the folder: every name that ends with `_<code>.qm` (`distr/localefiles.js`, `languageFileNames`). For Português brasileiro that is four files, 262 KB with Brotli (`musescore_pt_BR.qm` 141 KB, `qtbase_pt_BR.qm` 65 KB, `instruments_pt_BR.qm` 56 KB, `qt_pt_BR.qm` 106 bytes). The folder is 48 MB on the server, 79 MB with the compressed copies.
- **Defect of item 5f fixed:** the page looked for the language in a `[languages]` section of `MuseScore4.ini`. `Settings::Key("languages", "language")` names the module, not a section; the QSettings key is `language`, which QSettings writes in `[General]`. So a language set in Preferences was never downloaded. Unit tests in `tests/unit/localeFiles.test.ts`.

**Against the real app [run].** The real app was opened three times with `keys/play-real.ps1` (a second instance next to the `MuseScore4.exe` open since 2026-11-05, which was not touched; nothing was changed in its dialog, every run ended with Cancel, and the settings were put back): the dialog and its 15 pages in English, and then the app and the dialog with `[General]` `language=pt_BR` added to `MuseScore4.ini` for that run. The web was checked with `keys/preferences.mjs` (8 of 8) and `keys/web-session.mjs`.

| What | Real app | Web |
|---|---|---|
| Edit menu | …, Find / Go to, separator, Preferences… | the same |
| Pages | General, Appearance, Canvas, Save & publish, Note input, Score, Audio & MIDI, MIDI mappings, Video, Percussion, Import, Shortcuts, Folders, Advanced, Braille | the same without MIDI mappings (the MIDI remote module is off on the web) |
| Buttons | Reset preferences; OK, Cancel | the same |
| Language set to Português brasileiro, OK | `[General]` `language=pt_BR` (the key the real app read in the third run) | `[General]` `language=pt_BR`, and "Restart required" under the box, as the desktop code shows it |
| Started again in Portuguese | menus Arquivo, Editar, Visualizar, Adicionar, Formatar, Ferramentas; File: Novo…, Abrir…, Abrir recentes, Fechar, Salvar, Salvar como…, Salvar outros, Exportar…, Propriedades do projeto, Partes…, Imprimir…, Sair; Preferências: Geral, Aparência, Tela, … "Inciar vazio" | the same words (with the same misspelling), after a reload; the items the web lacks (Salvar na nuvem, Publicar online, Convert file, Plugins, Ajuda) are the known ones |
| `qt_pt_BR.qm` | logs "Error loading translator …/qt_pt_BR.qm" (it is a catalog of other Qt catalogs that aren't installed) | the same error, the same cause |
| Cancel after a change | — (not changed in the real app) | nothing written, and the dialog opened again shows the old value |
| Program start: Continue last session, OK | by the code, `[application]` `startup\modeStart=1` | `[application]` `startup\modeStart=1` |
| Reset preferences | the question "Are you sure you want to reset preferences?" with Reset and Cancel (by the code) | the same question (seen in Portuguese); after Reset and OK the file holds only `hasCompletedFirstLaunchSetup=true`, which the desktop code writes back after a reset; the language box went back to System default |

What is different, or not compared:

- **Pages that differ** (seen side by side, page by page; to be done in items 2e2 to 2e5): General has no "Check to see if a new version of MuseScore Studio is available" (no updater on the web: the update module is off, which is an exception still to confirm); Audio & MIDI has no "Audio driver" row (WASAPI on the desktop; the web has one driver), shows the device "default" instead of "System default" and buffer size 480 instead of 1024, and shows empty MIDI boxes instead of "No device"; Folders has no VST3 row nor "Rescan VST3 plugins" (VST is an accepted exception) and shows `/home/web_user/Documents/MuseScore4/…` where the desktop shows `C:/Users/<user>/Documents/MuseScore4/…`; Video shows "FFmpeg library version: 8" where the desktop shows "FFmpeg library not found" (item 2c3: the web carries FFmpeg).
- **What the options do** was not compared: only that the dialog keeps and writes them. Program start, for one, is written but the web always starts with the page (its `StartupScenario` does not read it).
- **Check for language updates** asks musescore.org on the desktop; on the web the network module is off, so the button does nothing visible. The site carries the 4.7.6 files, which are the ones the real app installs.
- **Section titles** are bold on the desktop and regular on the web (the same font weight difference as elsewhere on the web).
- **The web's own "Notation" and "Dev" tabs** stay in English (they aren't the desktop's Home, Score and Publish; item 2i).
- **Changing the language needs a reload**, where the desktop needs a restart; the web says "Restart required", as the desktop does.
- **Only Português brasileiro** was compared on screen. For the other 70, the files are the real app's, and the page picks them with the same rule as the app.

Regression checks on the new build: `file-menu.mjs` 33 of 33, `check-save.mjs` 33 of 33, and the `keys`, `instruments` and `parts-edit` flows of items 5a to 5d give the real app's files (`compare.mjs --all`, 3 of 3, only the thumbnails differ). The app was rebuilt twice (`MEM_LIMIT=3g MEM_SWAP_LIMIT=10g JOBS=1`, `memory-guard.ps1` at 400 MB, `docker exit 0` both times; the second for the extensions stub). The Brotli `.wasm` is 24,608,739 bytes, as after item 2c3.

### The name Notavia (2026-11-07, item 3d)

**Status: the user chose the name Notavia on 2026-11-07. The site and the app now present themselves as Notavia, with its own icon, wherever they named the program; what names a file format, the program that saved a file, a style or a sound, or the MuseScore.com and MuseScore.org sites stays as it is (the list is in docs/PARIDADE.md, "Exceções a confirmar", for the user to confirm).**

**What the web showed with the MuseScore name, found by reading the code and the tag's `share/locale/musescore_en.ts`** (93 source texts with "MuseScore"): the page's own texts; the build's `viewer.html` (`<title>MuseScoreStudio</title>`); the clip at the end of every exported MP4, which shows the "musescore studio" logo and "Made with" (`video_made_with.mp4`, 3840×2160, 4 s); the Braille panel's greeting "Welcome to MuseScore Studio!" (a literal, not translated); and 17 translated texts that name the running program, of which the web reaches Preferences > General ("Show welcome screen when MuseScore Studio launches"), the tooltip of Format > Style > Score's "optimize style" box (a Qt Designer form), the messages for a file with errors or one that cannot be read, and the migration dialog of old scores. The others (About, the welcome dialog, the restart question, updates, MuseSounds, diagnostics) are not in the web build or not reachable. The desktop's logo and icons are in its Home, About, welcome and title bar, none of which the web has; the web had no icon at all (no favicon).

**What changed [built].**

- **The app's texts.** Every text keeps its source and its 71 translations; a translator installed after the language's own (`ProductNameTranslator` in `overlay/src/framework/languages/internal/languagesservice.cpp`, so asked first by `QCoreApplication::translate`) takes the translation the others give, or the source when none does, and puts "Notavia" in place of the name, only for the 17 texts that name the program (the exact source texts of the `.ts`, checked by a script against it). Translations inflect or abbreviate the name (Hungarian "MuseScore Studiót", Slovenian "MuseScoru studiu", "Musescore", Georgian "MuseScore &Studio"): the whole name with its endings is replaced. Of the 567 translations of those 17 texts in the tag, 541 have "MuseScore Studio" as it is, 22 "MuseScore" alone and 4 another spelling; all match the replaced pattern. Hooking `QCoreApplication::translate` through a translator, not `muse::qtrc`, also reaches the Qt Designer forms.
- **The Braille greeting:** "Welcome to Notavia!" (`overlay/src/braille/internal/notationbraille.cpp`).
- **The video clip:** "Made with Notavia" with the new icon, on a dark background, fading in for half a second, in the original's format (3840×2160, 30 fps, 120 frames, H.264 Main, yuv420p, no sound), made by `make-brand-assets.mjs` (the text in FreeSans from the MuseScore tree, encoded with the FFmpeg of `.cache/ffmpeg-win`); 105 KB in place of 2 MB.
- **The page:** the tab is called "Notavia", and "<score> - Notavia" with a score open, as the desktop's window title is the score's name and then the program's; the bar starts with the icon and the name, and its link says "Built from MuseScore Studio; not affiliated with Muse Group"; `source.html`, `THIRD-PARTY-NOTICES.txt` (with a line for the icon and the clip), `viewer.html` and the image labels of `deploy/Dockerfile` say Notavia and what it is built from. The icon (`site/icon.svg`: an N made of two notes joined by a beam) and `apple-touch-icon.png` (180×180) for iPhone and iPad; `serve.mjs` serves `.png` as `image/png`.

**Not changed, on purpose:** the file format names ("MuseScore files", "MuseScore style file", in the app and in the page's Open types), the program version a file records ("MuseScore Studio version:" in Project properties, "This file was saved using a newer version of MuseScore Studio"), the metadata of the files written (`<software>MuseScore Studio 4.7.6` in MusicXML, the PDF's creator, the SVG's title, the versions in the `.mscz`, all as the real app writes them, so the saved and exported files stay equal to the real app's), "Legacy MuseScore", "MuseScore Basic", the links to MuseScore.com and MuseScore.org, and internal names nobody sees (`MuseScoreStudio.wasm`, `MuseScore4.ini`, the folder `/home/web_user/Documents/MuseScore4`, which Preferences > Folders does show).

**Checked [run].** `keys/brand-check.mjs`, 11 of 11: the tab "Notavia", the two icons served with their types, the bar, `source.html`, `THIRD-PARTY-NOTICES.txt` and `viewer.html` of the new build; "real-wizard - Notavia" with the score open and "Notavia" again after File > Close; no page error. Its screenshots of Preferences > General show "Show welcome screen when Notavia launches" in English and, after picking Português brasileiro and reloading, "Mostrar tela de boas-vindas quando o Notavia for iniciado", with every other text of the page as before. `keys/export-video.mjs` on `real-wizard.mscz` (2 of 2): the MP4 has the same frame count as before (1680 at 24 fps), and its last seconds are the new clip. A script checked that the 17 texts in the overlay are, character for character, the 17 source texts of the `.ts`. Regression on the new build: `preferences.mjs` 8 of 8, `file-menu.mjs` 33 of 33, `check-save.mjs` 33 of 33, and the `keys`, `instruments`, `parts-edit` and `texts` flows give the real app's files (`compare.mjs --all`, 4 of 4, only the thumbnails differ).

**Against the real app:** nothing new to compare: the real app says "MuseScore Studio" where the web now says Notavia, on purpose, and everything else is unchanged (the saved files are still equal to the real app's). Not seen on screen: the Format > Style tooltip, the messages for a damaged or unreadable file, the migration dialog and the Braille panel (which the web doesn't show yet, item 2f); they go through the same translator as the Preferences text, or are a literal. Seen in passing: Preferences > General on the web also shows the desktop's "Automatic update check" note ("… MuseScore Studio does not store any personal information. See our privacy policy"), which speaks for Muse Group's update service and was left as it is; the section belongs to item 2e2, with the missing update checkbox.

The app was rebuilt once (`JOBS=2`, `memory-guard.ps1` at 700 MB, `docker exit 0`); `precompress.mjs` ran out of memory on the zstd copy during the build and was run again on its own.

### View: the panels and toolbars (2026-11-08, item 2f1)

**Status: View > Palettes, Layout and Properties (F9, F7, F8), the Close in each panel's tab menu, and View > Toolbars > Playback controls and Note input now open and close the panels and toolbars on the web, with their check marks, and the left panels sit in a tabbed frame drawn as the desktop's. With the same keys and clicks as the real app, the tabs, their order and the current tab are the same in 9 of 9 steps.** The app was rebuilt. Item 2f was split into 2f1 to 2f7 (docs/PARIDADE.md); this is the first.

**What was missing [read, run].** The web shell has no docking (`MUSE_MODULE_DOCKWINDOW` is off): on the desktop, `NotationPageModel` registers every toggle action and sends "dock-toggle" to the dock window; on the web nothing registered `toggle-palettes`, `toggle-instruments`, `inspector`, `toggle-transport` or `toggle-noteinput`, so the menu items and keys did nothing, and the left panels were a plain `StyledTabBar` that could not close.

**What the real app does [run].** Recorded with `play-real.ps1` on `real-keys.mscz`, maximized (a second `MuseScore4.exe`; the one already open was not touched; settings, recent files and workspaces put back). The desktop puts Palettes, Layout and Properties in one frame as tabs (`NotationPage.qml`, group `VERTICAL_PANELS`); `DockPageView::setDockOpen` adds a panel that opens again to an open panel of its group (`addPanelAsTab`), which KDDockWidgets appends (`Frame::addWidget`). Step by step:

| Step | Real app | Web |
|---|---|---|
| Start | Palettes, Layout, Properties; Palettes current | the same |
| F9 | Layout, Properties; Layout current (the tab now in Palettes' place) | the same |
| F9 | Layout, Properties, Palettes; Palettes current (appended, made current) | the same |
| F7 | Properties, Palettes; Palettes shown, but no tab highlighted | Properties, Palettes; Palettes current |
| F8 | one panel: a title bar "Palettes" with "···" at the right, no tabs; the contents move up | the same |
| F9 | no panel: the frame goes, the score takes the width | the same |
| F8 | title bar "Properties" | the same |
| F7 | Properties, Layout; Layout current | the same |
| F9 | Properties, Layout, Palettes; Palettes current | the same |

The current tab has its title in bold and the "···" button; the others only the title (`DockPanelTab.qml`). The View menu checks Palettes, Layout and Properties; View > Toolbars checks Playback controls, Note input and Status bar, and unchecking hides the toolbar (the score moves up for Note input; the playback controls leave the top bar). The Palettes tab's "···" menu: Single-click to open a palette, Open only one palette at a time, Allow reordering palettes, Collapse all palettes, Expand all palettes, Close, Undock; Close removes the tab, and Layout becomes current.

**What changed [built].**

- `overlay/src/web/appshell/internal/webpanelsstate.h`: the left panels, the note input bar and the playback controls start open; the left panels keep the order of their tabs and the current one, with the desktop's rules above (opened: appended and current; the current one closed: the tab now at its index, or the last).
- `applicationactioncontroller.cpp` registers the five toggle actions; `applicationuiactions.cpp` gives their check marks from the same state.
- `qml/NotationFrame.qml` draws the left frame as `DockFrame.qml` does: two or more panels, a 35 px tab bar (`qml/WebDockPanelTab.qml`, the desktop's `DockPanelTab.qml`) and a 12 px gap; one panel, the title bar of `DockTitleBar.qml`; none, no frame. Each tab's menu is the panel's own (`contextMenuModel` of `PalettesPanel` and `LayoutPanel`; none for Properties) and Close (`WebDockMenuModel`, which now follows a change of panel). The note input bar and (in `Main.qml`) the playback controls hide when closed.
- Because the tab bar is the desktop's, the panels' contents are 7 px lower than before, and the tabs are at other places: the web steps of `instruments`, `palettes`, `palettes-mid` and `properties` (`keys/editor/`) were moved to match.

**Against the real app [run].** The steps are `keys/editor/panels-keys-*` and `panels-menus-*` (web with `web-session.mjs`); the screenshots were compared step by step (table above), and also the tab menu (the same items but Undock), View > Toolbars before and after (the same marks), the two toolbars hidden and shown again, and Close from the tab menu (Layout, Properties left, Layout current, in both). F9, F7 and F8 from a real keyboard in Chrome with a window reach the app (`os-shortcuts.mjs` with `ONLY=f9,f7,f8`, 3 of 3; it now has F8); Chrome shows no caret browsing question for F7.

Regression on the new build: the `instruments`, `palettes`, `palettes-mid` and `properties` flows with the moved positions, and `keys`, `texts`, `parts-edit` and `statusbar`, give files identical to the real app's (`compare.mjs --all`, 8 of 8, only the thumbnails differ); `check-save.mjs` 33 of 33. The app was built twice (the first build's QML had a duplicate id and the window didn't load; `qmllint` from the image's host Qt, `/opt/qt/6.10.2/gcc_64/bin/qmllint`, now catches that kind of error before a build), with `JOBS=1`, `MEM_LIMIT=3g MEM_SWAP_LIMIT=10g` and `memory-guard.ps1` at 400 MB, `docker exit 0`; `precompress.mjs` was run on its own afterwards (it ran out of memory on the zstd copy inside the first build).

What is different, or not compared:

- **Closing a tab that is not the current one:** the real app leaves no tab highlighted for that moment (the frame's index and its current panel disagree); the web keeps the shown panel's tab highlighted.
- **The current tab's title is not bold on the web,** and the title bar is a few pixels shorter: the web's font, as the section titles in Preferences (item 2e1).
- **Not kept after a reload:** the desktop keeps the open panels in the workspace (item 2f6). Kept since item 2f6 ("View > Workspaces, Restore the default layout and the status bar's Workspace button").
- **The panels can't be dragged, undocked, resized or moved to the right** (no docking on the web); Undock is left out of the menu, as for the mixer (item 1d).
- **Not tried:** keyboard navigation into the tabs (Tab, the arrows) and the playback toolbar's floating mode.

### View > Full screen, and the keys a page gets in full screen (2026-11-08, item 2f2)

**Status: View > Full screen and F11 put the page in the browser's full screen and take it out, with the check mark in the View menu, as the real app does with its window. In full screen the page also gets the keys Chrome keeps for itself otherwise: from a real keyboard, Ctrl+T (staff text), Ctrl+N (new score), Ctrl+W (close), Ctrl+3 (triplet), Ctrl+PgDn (next page) and Esc reach the app.** The app was rebuilt.

**What the real app does [read, run].** `fullscreen` (F11, `shortcuts.xml`) is the first item of the View menu outside macOS (`appmenumodel.cpp`), checkable; `MainWindowBridge::toggleFullScreen` puts the window in full screen and back to the state it had, and the check mark follows the window (`updateFullScreen`). Recorded with `play-real.ps1` on `real-keys.mscz` (`keys/editor/fullscreen-real.txt`; a second `MuseScore4.exe`, the one already open was not touched): F11 fills the screen, the title bar keeps the menus but loses the title and the window buttons (`AppTitleBar.qml`), View shows Full screen checked; Esc does not leave full screen (it is the app's cancel); F11 again, and View > Full screen in and out (Alt+V, F), go back to the maximized window. The View menu opens with Full screen highlighted.

**What changed [built].**

- `overlay/src/web/appshell/internal/applicationuiactions.cpp`: the desktop's `fullscreen` action, its check mark read from `WebPanelsState::isFullScreen()` and sent again when it changes; `view/appmenumodel.cpp`: Full screen first in View, as on Windows and Linux.
- `applicationactioncontroller.cpp`: `fullscreen` calls the page (`Module.toggleFullScreen`), and the page calls `pageFullScreenChanged` (exported) whenever the browser enters or leaves full screen, also by its own way out.
- `appjs/distr/fullscreen.js` (new, `tests/unit/fullScreen.test.ts`): asks the browser for full screen on the whole page (`requestFullscreen`, or the prefixed one of older Safari), and before that locks keys with the Keyboard Lock API: Esc, N, T, W, PgUp, PgDn and 1 to 9, by key code, so with any modifier. Tab is left out (locking it would also take Alt+Tab from the system). Without the lock (an http page on a network address, a browser without it) full screen still works. `site/index.html` keeps F11 from the browser when the page is not in full screen.
- The page's own bar stays at the top in full screen, as the real app's title bar keeps its menus.

**How Chrome 156 behaves [run].** Found with a test page in a Chrome started without automation, keys through the system: the lock takes effect only in a full screen the page asked for; Ctrl+T, Ctrl+N, Ctrl+W and Ctrl+3 then reach the page instead of opening or closing tabs, and a short Esc reaches the page while Esc held down leaves full screen (Chrome says "To exit full screen, press and hold Esc" when full screen starts). F11 in full screen stays Chrome's even when locked: it leaves full screen and the page doesn't see it; out of full screen F11 reaches the page, which can keep it from the browser. **While Playwright (DevTools) is attached, a page's full screen only fills the tab and nothing is locked**, so the test starts Chrome on its own and attaches only to look.

**Against the real app [run].** `keys/fullscreen-keys.mjs` (11 of 11), on `base.mscz`, with every key and the full screen through the system (`os-keys.ps1`, which now brings the window to the front first with `-focus`, and has `pgup`, `pgdown` and `hold:<key>:<ms>`): F11 fills the screen (1536×864 of 1536×864) and checks Full screen; then, each on a selected note, Ctrl+T, Ctrl+3, Ctrl+PgDn, Esc and Ctrl+W run their actions and full screen stays; Ctrl+N runs File > New, which with a score open opens a new tab (as the desktop opens a window), and Chrome leaves full screen for it; F11 leaves full screen and clears the check mark; View > Full screen in and out (the menu by a click, the item by Enter) the same; Esc held down leaves full screen and clears the check mark. The View menu matches the real app's: Full screen first with F11, checked in full screen (`03-view-checked` there, `02-f11-view` here). Out of full screen Ctrl+T still opens a tab (`os-shortcuts.mjs`, which now also brings Chrome to the front).

Regression on the new build: Full screen moves the View menu down by one item (32 px): the web steps of `panels-menus`, `statusbar` and `statusbar-toggle` were moved (Toolbars at 168,539; Playback controls 402,539, Note input 402,571, Status bar 402,603), and give the same screens and the same file as before (`compare.mjs --all` on `statusbar`, only the thumbnail differs); `check-save.mjs` 33 of 33; `os-shortcuts.mjs` F9, F7, F8 and Ctrl+= reach the app.

`tools/generate-parity-actions.mjs` now reads action codes kept in constants (as `FULL_SCREEN_CODE`) and keeps the notes of unticked actions: 15 actions were missing from `docs/parity-actions.md` (now 533), among them `fullscreen`, `toggle-navigator`, `concert-pitch`, `note-input` and `play-from-selection`; the ones covered by earlier items are not ticked yet.

What is different, or not compared:

- **Esc held down leaves full screen** (the browser's rule; the real app has no such way out), and Chrome shows its notice at the top when full screen starts.
- **F11 in full screen is Chrome's:** it leaves full screen, as the app's F11 would, but the app doesn't run its action (the check mark still follows).
- **Ctrl+N leaves full screen,** because File > New with a score open opens a new tab.
- **Out of full screen,** Ctrl+T, Ctrl+N and Ctrl+W still go to Chrome, as before.
- **The page's bar stays** in full screen (40 px), where the real app keeps only its title bar row with the menus.
- **Alt+V does not open the View menu on the web** (the menu bar's Alt navigation is missing; found here, not part of this item).
- **macOS:** the real app has no Full screen item there (the system's own); the web shows it everywhere. Safari, Firefox and phones were not tried; Firefox and Safari have no Keyboard Lock, and Safari on the iPhone has no full screen for a page, so the item does nothing there.
- **Not tried:** Ctrl+PgUp, Ctrl+1 and the other digits, Ctrl+Shift+W from a real keyboard in full screen (the same locked keys as those tried), and the real app's Esc held down.

### Touch: the panels as drawers, and bars that scroll (2026-11-08, item 2f3)

**Status: the first part of the light touch adaptation recommended in item 6 ("Phones and tablets, by simulation"). On a screen narrower than the real app's smallest window, the left panels and the mixer open over the score as drawers, and the bars scroll sideways instead of being cut off. At 1050 px and wider nothing changes, except a defect of the note input bar found on the way.** The app was rebuilt.

**Where the line is [read].** The real app's window can't be smaller than 1050 × 500 (`AppWindow.qml`, `minimumWidth: 1050`, `minimumHeight: 500`), so below that there is no layout of the real app to follow. The web uses the same line: "narrow" is a window narrower than 1050 px (an iPhone either way, an iPad in portrait at 820 px, a desktop browser window made narrow); an iPad in landscape (1180 px) and a desktop keep the docked layout.

**What changed [built].**

- `overlay/src/web/appshell/qml/NotationFrame.qml`: on a narrow screen the left frame (Palettes, Layout, Properties, as in item 2f1) lies over the score, which takes the whole width, with a dark veil (20%) over the score while it is open. It starts closed; a tap on the score closes it and does nothing else (no selection, no note); a button at the score's left edge, with the name of the panel that will be shown (an arrow and "Palettes", "Layout" or "Properties", the app's own translated titles), opens it again with the same tabs and the same current tab. On a narrow screen, or one lower than 500 px, the mixer also opens over the score, at most up to 48 px below the toolbars so that there is score left to tap, and a tap on the score closes it.
- `internal/webpanelsstate.h` and `view/webpanelsmodel.*`: closing the drawer closes all its panels at once and keeps their tabs and current tab, so the View menu's check marks follow, as for any closed panel; the button opens them again. F9, F7, F8 and View still open one panel, with the rules of item 2f1. A window that becomes wide again opens the panels the drawer closed, unless a left panel was opened or closed in between.
- The note input bar, the top row (Notation and Dev, Parts, Mixer, the playback controls; `qml/Main.qml`) and the status bar are now horizontal `Flickable`s: on a narrow screen they scroll with a finger (or a mouse drag, or their scroll bar) instead of being cut off at the right; at 1050 px and wider they are laid out exactly as before and don't scroll. The status bar gets at least 640 px, room for the selection's description and the controls at the right.
- `site/index.html`: below 1050 px the page's own bar keeps one line of 40 px and scrolls sideways, instead of wrapping its buttons and texts onto two or three lines.
- **Defect fixed:** the web's note input bar left out its last three buttons, Voice 1, Voice 2 and Add (customize), so the cog came right after the flip button. `NoteInputBar.qml` drops three cells when it lacks room for three more, and measures the room by `maximumWidth`, which the desktop's `NotationPage.qml` sets to the toolbar's width and the web never set (0). Now it gets the frame's width; at 1600 px the bar ends with the same buttons as the real app's (`.cache/item2f1/real-1/01-f9.png`, recorded in item 2f1: flip, Voice 1, Voice 2, Add, cog). Like the desktop's, it would drop them in a window too narrow for three more cells.

**Checked [run].** `keys/drawers-check.mjs` (new), 22 of 22, in real Chrome with the screens and touch of item 6 and checks by the pixels of the screenshots: at 1600×1000 the frame is docked, no veil, the note input bar has Voice 1, Voice 2 and Add, and the page bar is one line that doesn't scroll; the same window made 900 px wide closes the frame into the drawer, and made 1600 px again shows the same tabs; on the iPhone in portrait (393×852) the frame is closed at the start and the score takes the width, the button opens it with the veil, Layout tapped, a tap on an empty measure closes it and selects nothing, the button opens it again with Layout current, a swipe scrolls the note input bar, the top row and the status bar (to the zoom), and the page bar (`scrollLeft` 366 of 1029), F10 opens the mixer over the score and a tap above it closes it; the iPad in portrait has the drawer, the iPad in landscape the docked frame; no page error. Also seen in screenshots: the mixer on the iPhone in landscape (852×393) opens from 48 px under the toolbars and scrolls inside; the drawer and the mixer can be open together and one tap closes both.

Regression on the new build: the `keys`, `palettes`, `properties`, `statusbar`, `instruments`, `texts` and `parts-edit` flows give files identical to the real app's (`compare.mjs --all`, 7 of 7, only the thumbnails differ); `check-save.mjs` 33 of 33. The app was built once (`JOBS=2`, `MEM_LIMIT=3g MEM_SWAP_LIMIT=10g`, `memory-guard.ps1` at 500 MB, `docker exit 0`), after `qmllint` on the two QML files.

What is different, or not compared:

- **Only narrow screens change,** and there the real app has no layout at all; the drawer button, the veil and the tap that closes are the web's own, not the real app's.
- **The bars scroll only on narrow screens.** The real app at 1050 px drops buttons from the note input bar instead; the web does the same at 1050 to about 1450 px.
- **The mixer as a drawer can be low** on a phone in landscape (about 150 px of 393); it scrolls inside, as the desktop's does when made low.
- **Not tried:** a real phone or tablet (item 4), Safari, the iPhone's own bars, turning a real device, a mouse wheel on the scrolling bars (Qt's `Flickable` may only scroll them with a drag or the scroll bar), and keyboard navigation (Tab) into a bar scrolled out of sight.

### Touch: larger targets, press and hold, a finger that scrolls, and sound on the lifting of the finger (2026-11-08, item 2f4)

**Status: the second part of the light touch adaptation of item 6. Only touch screens change; a desktop with a mouse behaves as before, and the real app has no touch layer to compare with (it is a desktop app; on its own window, a mouse does what the web's mouse does).** The app was rebuilt twice (the second build added the two fixes found by the first test, below).

**What changed [built].**

- **Larger targets on touch screens only** (`distr/touchinput.js`, `site/index.html`, `overlay/src/web/appjs/distr/muimpl.js`, `overlay/buildscripts/cmake/SetupQt6.cmake`). When the browser's primary pointer is coarse and there is no fine one (`pointer: coarse`, not `any-pointer: fine`), the page gives the app `QT_SCALE_FACTOR` through qtloader's `qt.environment` (the build now exports Emscripten's `ENV` for that), and Qt draws the whole interface larger, as the desktop app on a Windows screen set above 100%: the same layout and functions. A tablet (shorter side of 600 CSS px or more) gets 1.4, which takes the 30 px buttons to 42 and the 32 px menu items to 45; a phone gets 1.2 (36 and 38 px), because at 1.4 a phone held sideways keeps a strip of about 115 px for the score (190 px at 1.0, item 6). The page's own bar becomes 44 px with 36 px buttons, and the held finger gets no iOS callout or magnifier on the app. `?scale=<n>` in the address picks another factor (0.5 to 3; `?scale=1` turns it off). A screen with a mouse or trackpad as well keeps 1, because Qt for WebAssembly places a mouse event in a popup window at the wrong spot when scaled (**[read]**: `QWasmWindow::deliverPointerEvent` passes a native position to `QWindow::mapFromGlobal`, which takes a logical one; right for the main window at 0,0, off for a menu elsewhere; a finger's touch points are mapped another way and land right). The scaled window is narrower in the app's own units, so an iPad in landscape (1180 px, 843 at 1.4) now gets the drawer layout of item 2f3.
- **Press and hold for the right-click menu** (`overlay/src/web/appshell/internal/touchlongpress.*`, an event filter of the application). A finger held still (within Qt's drag distance, 10) for 500 ms, on something that takes the right button and is not a toolbar button that opens its own menu on a press and hold (`hasMenu`; those open it at 250 ms, `main.cpp`), becomes a right click: the touch is cancelled (`QWindowSystemInterface::handleTouchCancelEvent`, so what the finger pressed lets go without a click) and a right press and release go to the window at that place (`handleMouseEvent`, with the positions made native), as a mouse sends them. So every right-click menu works: the score's, a palette's title and cells, a score tab's. Anywhere else the hold does nothing, and holding a button still presses it.
- **The score's menu only for a right click on the score.** Qt Quick offers a right click's context menu event to every item under the mouse, top first, until one takes it, and the score takes any it gets (`AbstractNotationPaintView::event`). So a right click on a palette in the drawer of item 2f3, which lies over the score, also opened the score's menu on top of the palette's (seen in the first test; a mouse in a narrow window would do the same). The same filter now lets the score take a mouse's context menu event only when the topmost item there that takes a mouse button is the score itself. On the desktop layout nothing lies over the score, so nothing changes there.
- **A finger dragged off a selected element scrolls the score** (`overlay/src/notationscene/qml/MuseScore/NotationScene/notationviewinputcontroller.*`, a copy of the tag's file with a marked block). A finger's press reaches the score as a mouse press from the touch screen device (`QQuickDeliveryAgentPrivate::touchToMouseEvent`). Put down anywhere but on a selected element or one of its grips, it now waits: moved more than the drag distance, it scrolls the score (as a mouse drag on empty space does) and selects nothing; lifted where it went down, it does then the press a mouse would have done there, and the release after it. So a tap selects, a second tap edits a text or opens a popup as a second click does, a double tap works as a double click, and in note input a tap adds a note while a drag scrolls (on the desktop a left drag in note input doesn't scroll at all). On a selected element the finger does what the mouse does: it drags the note to another pitch. While playing, a tap seeks and a drag scrolls. For a finger, a drag starts after Qt's drag distance (10) instead of 4 pixels.
- **Sound starting when the finger leaves the screen** (`site/index.html`, `distr/touchinput.js`). Audio started on the first `pointerdown`, `keydown` or `click`; a touch's `pointerdown` is not a user gesture (the HTML standard's activation-triggering events are `keydown`, `mousedown`, a mouse's `pointerdown`, any other `pointerup`, and `touchend`), and Safari keeps to that. Now a mouse starts it on the press and a finger or pen on the lifting.
- **The menu bar scrolls sideways** on a narrow screen when its titles don't fit, like the toolbars of item 2f3 (`qml/Main.qml`). On the web the menu bar has File to Tools (no Plugins or Help), which fits an iPhone at 1.2; it matters for longer languages.

**Checked [run].** `keys/touch-check.mjs` (new), 21 of 21, in real Chrome with the screens and touch of item 6 and a desktop window with a mouse:

| Screen | What was done | Result |
|---|---|---|
| iPhone portrait | the page | scale 1.2 (`Module.ENV.QT_SCALE_FACTOR` "1.2"), page bar 44 px |
| | tap on E5 | selected; audio started on `pointerup (touch)` with `navigator.userActivation.isActive` true |
| | finger dragged up from B4 (not selected), then back | the score scrolled, then was where it was (0 pixels differ); B4 kept its pitch |
| | finger dragged up 28 px from the selected E5 | E5 became F♯6 (76 → 90), as a mouse drag does |
| | press and hold on A4, then Esc | the score's right-click menu (Cut, Copy, Paste…, a second Qt window); Esc closes it |
| | note input (N), tap on measure 11, then a drag | one note added (6 → 7 chords in the saved file), the drag scrolled and added none |
| | drawer: hold on the Dynamics title; hold on a Dynamics cell | that palette's menu only (Hide palette, Insert new palette…); the cell's menu (Delete, Properties…) |
| | hold on the note input button | no right click ("nothing there takes a right click"); the hold is a press, as before |
| iPad portrait | against the same screen with `?scale=1` | scale 1.4: the menu bar's titles end at 354 against 253 px (1.40) |
| Desktop 1600×1000, mouse | the page | scale 1, no `QT_SCALE_FACTOR`, page bar 40 px |
| | click, right click, a drag from B4 (not selected) | audio on `pointerdown (mouse)`; the menu opens; B4 dragged up to A5 (71 → 81), as before |

No page error on any screen. Also seen in screenshots: the File menu opened by a tap on the iPhone at 1.2, with items about 38 px tall; a tap on the score's right edge (x 375 of 393) lands on its scroll bar, not on the score.

Regression on the new build: 307 unit tests (1 skipped) and 32 browser tests; the browser tests had stopped building since item 2f3 (`tsc` found no types for `jsdom`, used by `tests/unit/narrowScreen.test.ts`), fixed with `tests/unit/jsdom.d.ts`. `keys/drawers-check.mjs` 22 of 22, now opened with `?scale=1` (its places are for the desktop size; the drawer logic is the same at any scale); `check-save.mjs` 33 of 33; the `keys`, `palettes`, `properties`, `statusbar`, `instruments`, `texts` and `parts-edit` flows give the real app's files (`compare.mjs --all`, 7 of 7, only the thumbnails differ). Both builds `JOBS=2`, `MEM_LIMIT=3g MEM_SWAP_LIMIT=10g`, `memory-guard.ps1` at 500 MB, `docker exit 0`.

What is different, or not compared:

- **Only touch screens change, and there the real app has nothing to follow:** the scale factors (1.4 and 1.2), the 500 ms hold, the finger that scrolls instead of dragging, and the score's menu kept to the score are the web's own choices. A phone at 1.2 has 36 px targets, below the 44 to 48 that Apple and Android ask for; 1.4 on a phone costs most of the score when the phone is held sideways. Which factor a phone gets is for the user to judge on a real phone (item 4).
- **The scale is chosen when the page loads:** a keyboard or mouse plugged in later doesn't change it, and turning a phone keeps it.
- **Not tried:** a real phone or tablet, Safari (whether the sound now starts with the first tap on an iPhone is the main thing to check in item 4), a pen, a hold on the score's tabs and in the Properties panel, two-finger gestures together with a hold, and a mouse in a popup on a scaled touch screen (the reason a fine pointer keeps scale 1).

### Touch: a touch bar with the note letters, the arrows, Esc and Undo (2026-11-08, item 2f5)

**Status: the third part of the light touch adaptation of item 6. On a touch screen a bar of keys lies under the score, so that notes can be written without a physical keyboard; each key of the bar is the keyboard's key, and a score written with the bar alone, on an emulated iPhone, is the file the real app saves with the same keys from its keyboard.** The real app has no such bar (a desktop app); a desktop with a mouse doesn't get it. The app was rebuilt twice (the second build put the bar on two rows where one doesn't fit, instead of a row that scrolls).

**What changed [built].**

- `overlay/src/web/appshell/qml/WebTouchBar.qml` (new) and `qml/NotationFrame.qml`: under the score, across the score's width, above the mixer (or above the status bar when the mixer is a drawer, item 2f3): C D E F G A B, then ←, ↑, ↓, →, then Esc and Undo (the app's own `FlatButton`s, 36 × 30 in the app's units: 50 × 42 px on a tablet at 1.4, 43 × 36 on a phone at 1.2). The three groups are on one row, centred, when they fit (an iPad either way, a phone held sideways), and the groups that don't fit go to a second row (a phone held upright: the letters, then the rest); the score gets 39 px less (one row) or 81 (two), in the app's units. The letters are in the order of the scale, from C, not alphabetical. The veil of an open drawer covers the bar too, so a tap there closes the drawer, as on the score.
- `overlay/src/web/appshell/view/webtouchbarmodel.*` (new): a key of the bar is pressed as the platform presses a key of the keyboard. Qt for WebAssembly hands a key to `QWindowSystemInterface::handleKeyEvent` with no window (Qt then takes the focus window), its Qt key code, its modifiers and the browser's `key` as text when it is one character (**[read]**: `QWasmWindow::processKey` and `KeyEvent::KeyEvent` in `qwasmevent.cpp`, Qt 6.10.2); `pressKey` makes the same call, a press and a release. So a key of the bar takes the keyboard's way through the app: the shortcuts first (`note-a`, `next-chord`, `pitch-up`, `escape`, `undo`…), after the focused item's `ShortcutOverride`, then the focused item; a text being edited takes the letters and the arrows, as it takes the keyboard's. Undo is Ctrl+Z in Qt's terms (`ControlModifier`, the Command key on a Mac or an iPad, as for a keyboard there). The bar's buttons don't take the focus (no navigation panel), as a keyboard doesn't.
- `distr/touchinput.js` and `site/index.html`: the page shows the bar on a touch screen only, with the rule of the larger targets of item 2f4 (a coarse primary pointer and no fine one), and tells the app by `NOTAVIA_TOUCH_BAR=1` in qtloader's `qt.environment`. It doesn't follow the scale (`?scale=1` keeps it); `?touchbar=1` shows it anywhere (a desktop, for a test) and `?touchbar=0` leaves it out.

**Compared with the real app [run].** The real app got, from its keyboard (`keys/editor/touchbar-real.txt` with `play-real.ps1`, on `real-wizard.mscz`): a click on the Flute's first rest, N, 5, C D E F G A B, Up, Left, Left, Down, Esc, Ctrl+Z, Right, Up, A, Esc, Esc, Ctrl+S (`tests/fixtures/editor/real-touchbar.mscz`). The web got N and 5 from the keyboard and every other key from the bar, clicked with the mouse on a desktop with `?touchbar=1`; and, on an emulated iPhone, every step by a finger: a tap on the rest, the note input button, the quarter, then the bar's keys (only Ctrl+S from the keyboard). Both saved files are the real app's (every file of the `.mscz` but the thumbnail, element ids aside, as `compare.mjs` compares).

**Checked [run].** `keys/touchbar-check.mjs` (new), 16 of 16, in real Chrome: a desktop with a mouse has no bar (`[js] touch bar: not shown`, no `NOTAVIA_TOUCH_BAR`); with `?touchbar=1` the keys lie under the score where the score was; each click or tap on a key pressed that key once (the app logs `touch bar key: "C"`…, 18 of 18 in order); the two saved scores above; a staff text (Ctrl+T on a note) gets "ceab" from C, A, B, ←, ←, E and Esc ends it (the letters typed, the arrows moved the cursor); on the iPhone the bar has two rows, on the iPad in portrait one; `?touchbar=0` on the iPhone leaves it out; no page error.

Regression on the new build: 311 unit tests (1 skipped) and 32 browser tests; `keys/touch-check.mjs` 21 of 21 and `keys/drawers-check.mjs` 22 of 22, both now opened with `?touchbar=0` on touch screens (their places on the iPhone are under the bar; the bar is checked by `touchbar-check.mjs`); `check-save.mjs` 33 of 33; the `keys`, `palettes`, `properties`, `statusbar`, `instruments`, `texts` and `parts-edit` flows give the real app's files (`compare.mjs --all`, 7 of 7, only the thumbnails differ). Both builds `JOBS=2`, `MEM_LIMIT=3g MEM_SWAP_LIMIT=10g`, `memory-guard.ps1` at 500 MB, `docker exit 0`.

What is different, or not compared:

- **The bar is the web's own,** as the other touch changes: the real app has none, and on a touch screen of the real app (Windows) the user has the system's on-screen keyboard. Which keys, their order (C to B), their size and the place under the score are the web's choices; the keys themselves do what the real app's keys do.
- **The bar takes room from the score:** about 47 px on a phone held sideways (one row at 1.2), where the score was already a strip (item 2f4), and 97 px on a phone held upright (two rows). There is no button to hide it on the page; `?touchbar=0` leaves it out.
- **Not in the bar:** the durations and the note input button (they are in the note input bar), Redo, accidentals, Ctrl+↑/↓ (octave), Shift with a letter (add to the chord), Delete, Tab and the digits. The bar has no key repeat: a key held down is one press, as any button held (item 2f4; not tried on the bar).
- **Not tried:** a real phone or tablet, Safari, an on-screen keyboard open together with the bar (a text being edited on a phone), a bar key while a menu or a dialog is open, and the bar on the score's other tabs (parts).

### View > Workspaces, Restore the default layout and the status bar's Workspace button (2026-11-08, item 2f6)

**Status: the web has the real app's workspaces. View > Workspaces lists them, with Edit workspaces… and Create new workspace, the status bar's "Workspace: Default" button opens the same menu, View > Restore the default layout is back at the end of the View menu, and the open panels are kept in the workspace file and come back on the next visit, as the real app keeps them when it quits and shows them at its next start.** The app was rebuilt twice (the second build for the mixer on a tablet and for the dialogs' title, below).

**What the real app does [run].** Two runs of `play-real.ps1` on `real-keys.mscz`, maximized, with a new option `-workspaces <folder | empty>`: the app starts with those workspaces instead of the user's (a first start for `empty`), and what it saved is copied to `workspaces.after` before the user's folder goes back. Steps in `keys/editor/workspaces-r1-real.txt` and `workspaces-r2-real.txt`.

- First start, no workspaces: View > Workspaces has "✓ Default", a separator, "Edit workspaces…" (a pencil) and "Create new workspace" (a plus); the status bar has a "Workspace: Default" button left of Concert pitch, which opens the same three items. F9 and F10 close Palettes and open the mixer; View > Restore the default layout (no question) shows Palettes, Layout and Properties again, Palettes current, and closes the mixer. After F9 and F10 again and a normal close, `%LOCALAPPDATA%\MuseScore\MuseScore4\workspaces\Default.mws` is a zip of `META-INF/container.xml`, `META-INF/metadata.xml` (`app_version` 4.7.6) and `ui_states`, a JSON object with the KDDockWidgets layout of each page (`Notation`, `Home`, `Publish`, `NotationReview`, `DevTools`) and of the window (`window`).
- Second start with that folder: Layout and Properties (Layout current) and the mixer, as left. Create new workspace opens a dialog titled "MuseScore Studio" with "Workspace name:" ("New", selected) and Create and Cancel (Enter in the field did nothing; the Create button did). "Tablet" becomes the current workspace with the same layout ("Workspace: Tablet"); in it, F10 and F9 leave Layout, Properties and Palettes (Palettes current, at the end), no mixer. View > Workspaces now lists Default and ✓ Tablet; choosing Default shows Default's layout again (Layout and Properties, the mixer). Edit workspaces… opens "Workspaces", "Save layout as new workspace", a delete button (grey for Default), the text "Workspaces allow you to choose different configurations of the MuseScore Studio interface…", the list (Default with Reset, Tablet), Select and Cancel. Both `.mws` files were written, and `MuseScore4.ini` got `[General] workspace=Default`.

**Why the web had none [read].** `MUSE_MODULE_WORKSPACE` was off in the web configuration, so the stub module answered (no name, no list), the status bar hid the button, and "dock-restore-default-layout" was out of the View menu (the action was not registered). The module is generic: the workspace is a zip whose data the other modules read and write by key (`ui_states`, `ui_settings`, `ui_toolconfigs` through `UiArrangement`, `palettes` through `PaletteWorkspaceSetup`). Three things stopped it on the web: it reads and writes through `IFileSystem`, which on the web is `MemFileSystem` (in the app's memory, gone at reload, and it can't list a folder); it asks its two dialogs with `openSync`, which ends the app on the web (as found in item 2b); and the desktop writes the file only when the app quits or another workspace is chosen.

**What changed [built].**

- `overlay/SetupConfigure.cmake`: `MUSE_MODULE_WORKSPACE ON` for the web; `overlay/src/app/exported_functions.cmake` puts the tag's `share/workspaces/Default.mws` at `/files/share/workspaces/Default.mws`, where `builtinWorkspacesFilePaths()` looks (`appDataPath()` is `/files/share` on the web).
- `overlay/src/framework/workspace/` (copies of the tag with marked blocks): `internal/webworkspacefiles.h` (new) reads, writes, lists, copies, moves and removes with Qt's file classes, in Emscripten's file system, with the results of the desktop's `FileSystem` (a missing file is removed already); `workspacefile.cpp` makes and reads the zip in memory (`ZipWriter`/`ZipReader` on an `io::Buffer`) and writes or reads the file with those; `workspace.cpp`, `workspacemanager.cpp` and `workspaceconfiguration.cpp` use them for their file calls; `workspacemanager.cpp` and `qml/Muse/Workspace/workspacelistmodel.cpp` open "Create new workspace" and "Edit workspaces…" asynchronously and do the same as the desktop with the answer; `workspacesdataprovider.cpp` writes the current workspace's file as soon as its data changes, since a page gets no reliable quit (only a change is written); `workspacelistmodel.cpp` says "Notavia interface" in the Edit dialog's text (the name comes from `application()->title()`, not from a translated text, so item 3d's translator didn't reach it).
- `distr/keptfiles.js`: the page keeps `/files/data/workspaces` (the web's `userAppDataPath()/workspaces`) in `localStorage` with `MuseScore4.ini` and `recent_files.json`; a `.mws` is a zip, so its bytes are kept in base64 after a mark no text file starts with. A workspace the app removes is forgotten.
- `overlay/src/web/appshell/internal/webworkspacelayout.*` (new): the web's panels (`WebPanelsState`) kept in the workspace, as the desktop's dock window keeps its docks: under the page's name `Notation` in `ui_states`, through `IUiConfiguration::setPageState`, the same file and key, but in the web's own form, `{"webPanels":{"open":[…],"leftTabs":[…],"leftCurrent":…}}` (KDDockWidgets' layout describes docks the web doesn't have; a desktop layout found there is ignored). It is written when the panels change (nothing is written for the default layout in a workspace that has none), and read at the start and when another workspace is chosen. On a narrow screen whose left panels are a drawer (item 2f3) the layout kept is the one the drawer will open, so a tablet upright doesn't make a wide screen lose its panels.
- `internal/webpanelsstate.h`: the layout read and set as a whole; and, for a tablet, a mixer the workspace keeps open is not opened at the start where the mixer is a drawer over the score (it would leave a 48 px strip, and the mixer is empty until the sound starts at the first touch, item 1e): it stays closed, the workspace still keeps it open, and a wider screen opens it (`setMixerAsDrawer`, from `NotationFrame.qml`), as the left drawer does. Opening or closing it by hand forgets that.
- `applicationuiactions.cpp`, `applicationactioncontroller.cpp`, `view/appmenumodel.cpp`: "dock-restore-default-layout" registered, in the View menu after a separator, as on the desktop; it empties the page's layout in the workspace and shows the page's default (Palettes, Layout, Properties with Palettes current; note input bar, playback controls and status bar; no mixer), as `DockWindow::restoreDefaultLayout`. The View > Workspaces submenu now has its items (the desktop's `WorkspacesMenuModel`, which the web's menu model had included from a path that no longer exists).
- `qml/NotationStatusBar.qml`: the Workspace button and the "more" button as on the desktop.
- `overlay/src/framework/uicomponents/qml/Muse/UiComponents/dialogview.cpp`: a dialog with no title of its own is titled "Notavia" on the web; it was titled `application()->title()`, "MuseScore Studio", on the web too (the workspace dialogs, and the questions with no title: an item 3d leftover found here).

**Compared with the real app [run].** `keys/workspaces-check.mjs` (new), 21 of 21, in real Chrome, one browser profile across reloads, the same steps as the two real runs: the View > Workspaces submenu and the status bar's menu have the real app's three items, in the same order, with the same icons; F9 and F10 write `Default.mws` with the real file's three entries (`app_version` 4.7.6) and the layout Layout + Properties (Layout current) and the mixer; a reload shows it again; View > Restore the default layout empties it (`"Notation": ""`) and shows the default, and a reload then shows the default; Create new workspace (the same dialog, now titled Notavia) makes Tablet current (`[General] workspace=Tablet` in the kept `MuseScore4.ini`, the real app's key); F10 and F9 in Tablet keep Layout, Properties, Palettes (Palettes current, at the end) and no mixer in `Tablet.mws`, while `Default.mws` keeps what it had; View > Workspaces > Default shows Default's layout again; Edit workspaces… shows the real dialog (Default with Reset, Tablet), and Tablet chosen, deleted and Select removes its file; no page error. On the iPad of item 6, upright and on its side (both narrow at 1.4): F9 and F10 are kept, and after a reload the score is not covered (0 pixels differ from the first start) while the workspace still keeps the mixer open; Restore the default layout empties it. Unit tests: `keptFiles.test.ts` keeps a 70 KB binary workspace byte for byte and forgets a removed one.

Regression on the new build: 313 unit tests (1 skipped); 32 browser tests; `keys/drawers-check.mjs` 22 of 22, `keys/touch-check.mjs` 21 of 21, `keys/touchbar-check.mjs` 16 of 16, `check-save.mjs` 33 of 33, and the `keys`, `palettes`, `properties`, `statusbar`, `instruments`, `texts` and `parts-edit` flows give the real app's files (`compare.mjs --all`, 7 of 7, only the thumbnails differ; the status bar's places didn't move: its controls are right-aligned, and the Workspace button takes room from the selection's text). Both builds `JOBS=2`, `MEM_LIMIT=3g MEM_SWAP_LIMIT=10g`, `memory-guard.ps1` at 450 MB, `docker exit 0`; a first try with `JOBS=4` and the default 5 GB was stopped by the guard during the link (629 MB free on the computer), and its broken `.wasm` was not used.

What is different, or not compared:

- **The layout in the file is the web's,** under the real key, not KDDockWidgets' (which also has the panels' sizes, places and floating state: the web's panels can't be moved, resized or undocked). A `.mws` from the desktop can't be brought to the web anyway (no import of workspaces in either app); the web ignores a desktop layout there and shows the default. Only the notation page's layout is kept (the web has no Home or Publish page) and no window geometry.
- **When the file is written:** at every change on the web, at quit (and when another workspace is chosen) on the desktop. A second tab of the same site sees another tab's change only after a reload, as for `MuseScore4.ini` (item 1f).
- **A mixer kept open**, on a desktop, comes back open but empty until the first click or key, when the sound starts (item 1e); the real app shows its channels at once. On a tablet it is not opened over the score at the start (above); the real app has no such screens.
- **Not compared:** Reset in the Edit dialog, renaming by a double click, "Save layout as new workspace" in the Edit dialog, palettes and toolbar customizations kept in a workspace (the same code as the desktop's, now with a real workspace, `PaletteWorkspaceSetup` and `UiArrangement`; not tried), and a phone. The real app's window of Create new workspace and Edit workspaces is a separate window; on the web it is drawn in the page, as every dialog.

### View > Selection filter, History, Navigator and Braille (2026-11-08, items 2f7a and 2f7b)

**Status: four more panels of the View menu open on the web, as in the real app: the Selection filter as a tab of the left frame, History at the right of the score (also from Edit > History), the Navigator and the Braille panel under the score (Braille also with Alt+F11).** The items were greyed out before: nothing on the web handled their actions. Built three times (one build was stopped by `memory-guard.ps1` during the link, at 708 MB free, and its output was not used; the others with `JOBS=2`, `MEM_LIMIT=3g MEM_SWAP_LIMIT=10g`, the guard at 400 MB, `docker exit 0`). Timeline, Piano keyboard, Percussion and the Master palette are left for items 2f7c and 2f7d.

**What the real app does [run].** `play-real.ps1 -workspaces empty`, maximized: `keys/editor/selfilter-real.txt` on `real-keys.mscz` (View > Selection filter; Dynamics unchecked; a click on an empty part of the page; Ctrl+A; Delete; Ctrl+S, saved as `tests/fixtures/editor/real-selfilter.mscz`), `history-real.txt` on `real-wizard.mscz` (six notes in note input; View > History; a click on the second "Enter note" and then on the fourth; the Edit menu; Ctrl+S, `real-history.mscz`), and `navigator-braille-real.txt` on `real-keys.mscz` (View > Navigator, Alt+F11, the View menu, both closed by the menu, the Navigator opened again).

- The Selection filter is a fourth tab of the left frame ("Selection filter ···"), made current, with Voices, Notation elements, and Clear all and Select all at the bottom; "Select all" is greyed out while everything is selected.
- History is alone at the right of the score, 300 px wide, with the title "History" and a "···" menu; the list starts with "File opened" and has one "Enter note" per note, the current step checked and the steps after it in italics. Edit > History is the same toggle, checked with the View item.
- The Navigator is a strip of page thumbnails under the score, across its width (the viewport's rectangle appears after the first scroll or click). The Braille panel is a text area under the Navigator. Neither is a dock panel: `NotationPageModel::toggleDock` flips a setting. The real app kept `"showNavigator": "1"` in the workspace's `ui_settings` (in `Default.mws`), not in `MuseScore4.ini`, and `[score] braille\status=false` in `MuseScore4.ini` after Braille was closed.

**Why the web had none [read].** The web shell (`overlay/src/web/appshell/qml/NotationFrame.qml`) only drew the three left panels, the mixer and the bars, and set `isNavigatorVisible: false` and `isBraillePanelVisible: false` on the score view; no web code registered `toggle-selection-filter`, `toggle-undo-history-panel`, `toggle-navigator` or `toggle-braille-panel` (the desktop does it in `NotationPageModel::init`, which the web page doesn't use), so the menu showed them disabled.

**What changed [built].**

- `internal/applicationactioncontroller.*`: the four actions registered; Selection filter and History toggle `WebPanelsState` as the other panels, Navigator and Braille flip the same settings as the desktop (`IAppShellConfiguration::setIsNotationNavigatorVisible`, `IBrailleConfiguration::setBraillePanelEnabled`), so they are kept where the real app keeps them (the workspace's `ui_settings` and `MuseScore4.ini`, both kept by the page since items 1f and 2f6).
- `internal/webpanelsstate.h`: the Selection filter is a left panel (the group `VERTICAL_PANELS` of `NotationPage.qml`, so it joins the tabs: added at the end, made current) and History the one right panel; both are kept in the workspace layout (item 2f6). On a narrow screen (item 2f3), opening a left panel while the drawer has closed them opens the drawer with all its tabs (before, only that panel), and History, like the mixer, is a drawer that a workspace keeping it open doesn't open over the score at the start (`setPanelAsDrawer`, for both).
- `NotationFrame.qml`: the Selection filter in the left frame's stack, made (a `Loader`) when its tab is shown with a score open, as the desktop makes it on a page that has a score: its models read the filter when they load, and only the filter's own changes update "Select all" and "Clear all" afterwards (made at the start, before a score, "Select all" stayed enabled with everything selected). History at the right in the desktop's title bar (`DockTitleBar`: the title and the "···" menu with Close), from the bars down to the horizontal panels; on a narrow screen a drawer from the right over the score, closed by a tap outside it. The score view gets `isNavigatorVisible` and `isBraillePanelVisible` from the settings (`WebPanelsModel`, which also tells whether a score is open).

**Compared with the real app [run].** The same steps on the web (`keys/editor/selfilter-web.txt`, `history-web.txt`, with `web-session.mjs`) give the real app's files: `compare.mjs --all`, 2 of 2, only the thumbnails differ (the filter deleted everything but the dynamic; History went back to two notes and forward to four). `keys/selection-history-check.mjs` (new), 29 of 29, in real Chrome: the tab order and current tab of the real app, "Select all" greyed and "Clear all" not, History at the right, the check marks in View (Selection filter, History, Navigator, Braille) and Edit (History), History's menu > Close and Edit > History, both kept in the workspace and back after a reload, the Navigator and the Braille panel under the score with `showNavigator` in the workspace's `ui_settings` and `braille\status` in `[score]` of the kept `MuseScore4.ini` (the real app's places), both back after a reload and closed again by the menu, and Restore the default layout closing the Selection filter and History; on the iPad of item 6, upright and on its side (both narrow at 1.4): History over the score from the right, a tap outside closes it and selects nothing, a History kept open isn't opened over the score after a reload, and the Selection filter opens in the left drawer with the other three tabs; no page error.

Regression on the last build: 313 unit tests (1 skipped); 32 browser tests; `keys/drawers-check.mjs` 22 of 22, `keys/touch-check.mjs` 21 of 21, `keys/touchbar-check.mjs` 16 of 16, `keys/workspaces-check.mjs` 21 of 21, `check-save.mjs` 33 of 33, and the `keys`, `palettes`, `properties`, `statusbar`, `instruments`, `texts` and `parts-edit` flows still give the real app's files (with `selfilter` and `history`, `compare.mjs --all` 9 of 9, only the thumbnails differ).

What is different, or not compared:

- **The panels can't be moved, resized or undocked,** as the others (item 2f1): History's menu has Close but not Undock.
- **The Braille panel's text area is white on the web;** in the real app it was dark grey with grey text, which looks like the Windows palette of this computer reaching Qt's default text area (the QML sets only the text color). Not changed.
- **The Selection filter is made again each time its tab is shown** (its scroll position is not kept); on the desktop it is made once. What it shows comes from the score either way.
- **Not compared:** the Navigator's scrolling and clicks, the Braille panel's typing (braille input), the Selection filter's voices and the other element types, History in a part, and a phone. On a tablet, the Navigator and the Braille panel take room from the score as on the desktop (no drawer).

### View > Timeline, Piano keyboard and Percussion (2026-11-08, item 2f7c)

**Status: View > Timeline (F12), Piano keyboard (P) and Percussion (O) open on the web, as tabs of the mixer's frame at the bottom, as in the real app; the Percussion panel also opens and closes by itself on a drum staff, and the old "Drumset tools" panel is there for those who turn the new percussion panel off.** The items were greyed out before (no web code handled their actions). Built twice (the second for the tablet's mixer drawer, below), both with `JOBS=2`, `MEM_LIMIT=3g MEM_SWAP_LIMIT=10g`, `memory-guard.ps1` at 400 MB, `docker exit 0`.

**What the real app does [run].** `play-real.ps1 -workspaces empty`, maximized, steps in `.cache/p2f7c/r1` to `r6` (not kept) and in `keys/editor/pianokeyboard-real.txt` and `timeline-real.txt`:

- The View menu has Timeline `F12`, Mixer `F10`, Piano keyboard `P`, Percussion `O` (Percussion greyed out when Preferences > Percussion has the new panel off).
- The four are one group (`HORIZONTAL_PANELS` in `NotationPage.qml`): a panel opened while another is open becomes a tab of its frame, at the end, current (Mixer, Timeline, Piano keyboard, Percussion in that order after F10, F12, P, O). A horizontal frame always has a tab bar, also with one panel ("Mixer ···"). The current tab's "···" menu is the panel's own items (the piano keyboard's key sizes and number of keys, the mixer's sections) and Close; the percussion panel's toolbar (Write, Preview in the middle, Layout and Customize kit at the right) sits in the tab bar after the tabs.
- Closing a tab that isn't current keeps the current one; closing the current one makes **the first tab** current: with Mixer, Timeline, Piano keyboard, Percussion (current), O made the Mixer current. This is KDDockWidgets' `TabWidgetQuick` ("The current dock widget was removed, set the first one as current"). Item 2f1 had written "the tab now at its place" for the left frame; its nine steps never closed a current tab other than the first, so both rules fit them. The web now uses the first-tab rule in both frames. Closing a tab to the left of the current one leaves no tab highlighted in the real app (its tab bar keeps the old index); the content and the current panel stay, and the web keeps the current tab highlighted, as in item 2f1.
- The frame's height: a frame opened with the piano keyboard (or the timeline) is about 200 px of content; the mixer and the percussion panel resize the frame to their content when shown; other tabs added keep the frame's height, and a click on another tab doesn't change it. A frame closed and opened again later has the last height (KDDockWidgets keeps the place's size).
- The Timeline lists Tempo, Time signature, Rehearsal mark, Key signature, Barlines, Jumps and markers, Measures, then one row per staff; a click on a staff's measure cell selects that measure (a range selection, "Range selection; Start measure: 2…"), and Delete then empties it.
- The piano keyboard shows 88 keys, the selected note's key highlighted; in note input a click on a key enters that note.
- On `drums.mscz` (one drum staff), with the default settings (`ui/percussionPanelAutoShowMode` UNPITCHED_STAFF, `autoClosePercussionPanel` true): a click on a drum note opens the Percussion panel by itself, with the kit's pads (Bass Drum 1 C2, Acoustic Snare D2, Closed Hi-Hat F#2) and "MS Basic"; Esc (nothing selected) closes it; O opens it by hand; with the piano keyboard open, a note selected doesn't open it.
- With `[ui] useNewPercussionPanel=false` (`play-real.ps1 -ini`): N on a drum note opens the old "Drumset tools" panel by itself, 64 px, with no title or tab, across the window under the horizontal panels' frame (Customize kit and the kit's notes); it closes when note input ends; View > Percussion is greyed out.

**Why the web had none [read].** The web shell's `NotationFrame.qml` drew only the mixer at the bottom; nothing registered `toggle-timeline`, `toggle-piano-keyboard` or `toggle-percussion-panel` (the desktop does it in `NotationPageModel::init`, which the web page doesn't use: its toggles would go to a dock window the web hasn't). The panels' own code (`notationscene`, `palette`) was already in the build.

**What changed [built].**

- `internal/webpanelsstate.h`: a second frame of tabs, the bottom one (Mixer, Piano keyboard, Timeline, Percussion), with the same rules as the left one; both now make the first tab current when the current one closes (above). The bottom tabs and the current one are kept in the workspace layout (item 2f6; `bottomTabs` and `bottomCurrent` in the web's `webPanels` form, `webworkspacelayout.cpp`; a layout kept before, with the mixer only in `open`, still reads). The old Drumset tools panel is a panel of its own, not kept in the workspace (it opens and closes by itself).
- `internal/applicationactioncontroller.cpp`, `applicationuiactions.cpp`: the three actions registered and checked in the View menu; their keys (F12, P, O) come from the same shortcuts file.
- `view/webpanelsmodel.*`: the bottom tabs for the QML; and the desktop's `NotationPageModel` code that opens and closes the Percussion panel and the Drumset tools by themselves (`doUpdatePercussionPanelVisibility`, `doUpdateDrumsetPanelVisibility`, scheduled as at the tag), with the web's panels instead of the dock window.
- `qml/NotationFrame.qml`: the bottom frame as the desktop's `DockFrame` draws a horizontal frame: the tab bar (the left frame's `WebDockPanelTab`, with the panel's menu and Close), the current panel's toolbar after the tabs, the 12 px gap, the panels (each made when first shown and kept); the heights above; the Drumset tools under it.
- For the tablet: where the mixer is a drawer over the score (item 2f3, a narrow or low screen), the frame is a drawer only while the mixer is its current tab; the piano keyboard, the timeline and the percussion panel are used with the score, so there they stay under it (at least 48 px of the score left), and a tap on the score doesn't close them. The mixer drawer has its own height, so a piano keyboard under the score keeps its height after the mixer drawer closes (with the desktop's rule it took the mixer's height and left a strip of score).

**Compared with the real app [run].**

- `keys/editor/pianokeyboard-web.txt` (six notes by clicks on the keys, one black) and `timeline-web.txt` (a click on the Flute's measure 2 cell, Delete), with `web-session.mjs`, give the real app's files (`tests/fixtures/editor/real-pianokeyboard.mscz`, `real-timeline.mscz`): `compare.mjs --all`, 2 of 2, only the thumbnails differ.
- `keys/bottom-panels-check.mjs` (new), 29 of 29, in real Chrome: the tab order and the current tab after each step of the real runs (F10, F12, P, O; View > Mixer closing a tab that isn't current; O closing the current one, the first tab made current; F12; F10; a click on a tab), the frame keeping the mixer's height for the Timeline and a tab click, the percussion panel resizing it to its content and the mixer back to its own, the four check marks in View, the tabs back after a reload in their order with the current one, Restore the default layout closing them; on `drums.mscz` the Percussion panel opening on a selected note, closing with Esc, opened by O, and not opened while the piano keyboard is open; on the iPad of item 6 upright, the piano keyboard under the score with no scrim, a tap on the score not closing it, the mixer added as a drawer over it, a tap outside closing the mixer with the piano keyboard current again and at its own height; no page error.

Regression on the last build: 313 unit tests (1 skipped); 32 browser tests; `keys/selection-history-check.mjs` 29 of 29, `keys/drawers-check.mjs` 22 of 22, `keys/touch-check.mjs` 21 of 21, `keys/touchbar-check.mjs` 16 of 16, `keys/workspaces-check.mjs` 21 of 21 (its expected layouts now carry `bottomTabs` and `bottomCurrent` for the mixer; one rerun stopped on a crash of the Chrome tab at Create new workspace, and the next run passed), `check-save.mjs` 33 of 33, and the `keys`, `palettes`, `properties`, `statusbar`, `instruments`, `texts`, `parts-edit`, `selfilter`, `history`, `pianokeyboard` and `timeline` flows give the real app's files (`compare.mjs --all`, 11 of 11, only the thumbnails differ).

What is different, or not compared:

- **The panels can't be moved, resized or undocked,** as the others (item 2f1): the tab menus have Close but not Undock, and the frame's height is the one the rules above give (the real app also lets the user drag it). The heights were compared by where the frame starts, not to the pixel: the web's mixer and percussion contents aren't exactly as tall as the real app's.
- **The Timeline's labels are larger on the web** (the timeline is a `QWidget` drawn into the page, with the web's default font), so its measure cells are 20 px wide in a 1600 px window where the real app's are 25 px. What it shows and does is the same.
- **A mixer on a tablet is still a drawer** (item 2f3), now only while it is the current tab; the real app has no such screens.
- **The old Drumset tools panel was seen only in the real app** (`useNewPercussionPanel=false`); on the web it is the same QML and the same code that opens it, but it was not run (Preferences > Percussion's effect is item 2e3).
- **Not compared:** the percussion panel's Write and Preview modes, its pads entering notes, Layout and Customize kit (and the pad swap dialog); the piano keyboard's menu items (key size, number of keys) and its pinch; the Timeline's other rows and its scrolling; a phone. A Timeline open redraws itself every 32 ms, as on the desktop (`TimelineView::doDraw`), which costs some processor while it is shown.

### View > Master palette (2026-11-08, item 2f7d)

**Status: View > Master palette… and Shift+F9 open the real app's Master palette on the web, and it now behaves as on Windows: it stays in front of the score when the score is clicked or a cell is applied, the View menu opens over it, and on a tablet it is kept inside the page.** Unlike the other items of 2f7, this one was not greyed out: the palette module (with `PaletteActionsController` and the `MasterPalette` widget dialog) was already in the web build, and the dialog opened. Built three times (the first stopped by hand before the link to add a second change; then twice to the end), all with `JOBS=2`, `MEM_LIMIT=3g MEM_SWAP_LIMIT=10g`, `memory-guard.ps1` at 400 MB, `docker exit 0`.

**What the real app does [run].** `play-real.ps1 -workspaces empty`, maximized, on `real-wizard.mscz` with six notes (runs in `.cache/p2f7d/r1` to `r7`, not kept; the last one is `keys/editor/masterpalette-real.txt`):

- Shift+F9 opens "Master palette", 878 by 587 logical px (1098 by 772 at this screen's 125%), centred on the window, with the focus: the list of 25 pages (Clefs … Beam properties, Symbols with its SMuFL ranges) and the first page's cells. Its title bar has minimize, maximize and close.
- While the dialog has the focus, Parts and Mixer are greyed out (`UiContextResolver`: the current URI is a dialog's, so actions of `UiCtxProjectOpened` are off); keys go to the dialog (Alt+V opens nothing), and Esc closes it (`WidgetDialogAdapter`).
- A click on the score gives the window the focus and leaves the dialog in front of it, inactive (an owned window on Windows: `TopLevelDialog` sets the main window as its transient parent). Parts and Mixer are enabled again, the View menu opens over the dialog with "Master palette…" checked, and Shift+F9 from the score closes it; then the item is unchecked.
- A cell clicked applies its element to the selection (`PaletteWidget::applyElementAtIndex`, on the mouse release) and activates the main window: the keys go to the score again, the dialog stays in front. The flow saved as `tests/fixtures/editor/real-masterpalette.mscz`: the rest of measure 12 clicked, Shift+F9, Key signatures, the third cell (A major, applied to the measure, all staves); Ctrl+Home and Right (the first note); Articulations, the second cell (accent below); a click on Clefs; Esc; Ctrl+S.
- Its place is kept in `MuseScore4.ini` (`MasterPalette=@ByteArray(…)`, `WidgetStateStore`) and used next time.

**What the web did [run, before the change].** The same dialog opened, at the same logical size, centred. But Qt for WebAssembly keeps a window above its transient parent only when it is modal or a tool, popup or splash window (`QWasmWindow::shouldBeAboveTransientParentFlags`, Qt 6.10.2), so a click on the score raised the main window over the dialog: the dialog vanished behind it, still open and checked in the View menu, and each cell applied hid it too (the main window is activated after a cell). On an iPad at the touch scale of item 2f4 (1.4), the dialog, at its contents' minimum of about 754 px, was wider than the page (585 logical px upright, 843 on its side), with its close button off the page.

**What changed [built].**

- `overlay/src/framework/uicomponents/view/topleveldialog.cpp` (the tag's file with marked blocks): on the web, `TopLevelDialog` (the Master palette and Insert special characters, the two non-modal widget dialogs) is a tool window, as upstream already does on macOS, so it stays above the main window as on Windows. After its show (and after the Master palette restored its saved place), a dialog larger than the page is made to fit: the layout no longer holds it at its contents' minimum, it is resized to the page and moved inside it; on a desktop window it fits as it is and nothing changes.
- `overlay/src/framework/uicomponents/qml/Muse/UiComponents/windowview.cpp`: a QML popup (the menus, which are tool windows of their own above the main window) is raised when shown. Qt for WebAssembly inserts a window that stays above its parent right above that parent, so the View menu opened under the dialog; on Windows the menus are above every window of the app.

**Compared with the real app [run].**

- `keys/editor/masterpalette-web.txt` with `web-session.mjs` gives the real app's file (`compare.mjs --all`, 1 of 1: `score.mscx`, `audiosettings.json`, `viewsettings.json`, the style identical, only the thumbnail differs): the key signature at measure 12 on all staves with its double barline, the accent below the first note.
- `keys/masterpalette-check.mjs` (new), 22 of 22, in real Chrome: Shift+F9 opens it at the real app's size, centred, in front; Parts and Mixer greyed while it has the focus and enabled after a click on the score; in front after the click (its z-index above the main window's); the View menu over it with the item checked; in front after an accent applied from it; Shift+F9 from the score closes it and the check mark goes; View > Master palette… opens it; Esc in it closes it; `MasterPalette=@ByteArray` in the kept `MuseScore4.ini`, and after a reload it opens at the same place. On the iPad of item 6, upright and on its side: the dialog inside the page with its title bar and close button, and in front after a tap on the score; no page error.

What is different, or not compared:

- **Its title bar is Qt for WebAssembly's:** maximize and close, no minimize, and the buttons are small (about 12 px), small for a finger. On a tablet the View menu (or Shift+F9 with a keyboard) also closes it.
- **On a tablet its contents are cut on the right** (upright, the cells beside the 264 px list; the key and time signature editors are wider than the page), and on its side it covers the score; a selection is made before opening it. The real app has no such screens.
- **The dialog can be moved and resized only with Qt for WebAssembly's frame** (dragging the title bar and the edges); neither was tried.
- **Not compared:** the key and time signature editors' Add (custom signatures written to `keySignaturesDirPath`/time signatures files, which the page may not keep between visits), dragging a cell to the score (Qt's drag on the web), the Symbols search and font, Insert special characters (the other `TopLevelDialog`, F2 in a text), and a phone.

### The tablet: the musician's flow with a finger only (2026-11-09, item 4a)

**Status: on the iPad of item 6 (820×1180, Chrome's touch emulation, touch events through DevTools), upright and on its side, the whole flow of a musician can be done with a finger only, and the saved file has all of it.** The criterion of item 4 was written here (`docs/PARIDADE.md`, item 4). Built twice (`JOBS=4`, default memory limits, `memory-guard.ps1` at 900 MB, `docker exit 0` both times): the second build because the first broke a dialog that fits (below, under "Checked").

**What was done by touch [run].** First with the build of item 2f7d and `?scale=1.5` (`web-session.mjs`, `.cache/tablet/s1` and `s2`, not kept), then with the new build (`keys/tablet-check.mjs`, new): File > New; the New score dialog (Flute, D major, title "Tablet test" and composer "Notavia" typed as an on-screen keyboard sends text, "Show tempo marking on my score"), Done; the first measure, the note input button, a quarter, C D E F on the touch bar, Esc; the first note, the Palettes drawer, Dynamics, mf, a tap outside; the first note, Add > Text > Lyrics, "la", Esc twice; play and stop; File > Save, which is a download (no save picker, as on an iPad or an Android tablet). The saved `.mscx`: `wind.flutes.flute`, `concertKey` 2, `workTitle` and `composer`, a `Tempo`, pitches 73, 74, 76, 78 (C♯5 D5 E5 F♯5), `Dynamic` mf, `Lyrics` "la".

**What failed with a finger, before the change [run].**

- **No submenu opened with a tap** (Add > Text, and so any submenu: View > Toolbars, Workspaces…). A tap reaches a menu item as a hover and a click at once: `StyledMenuItem` asks to open the submenu on the hover, and `StyledMenu` closes an open submenu when its item is clicked. A mouse moved onto the item and clicked at once does the same in the real app's code; with a mouse one doesn't notice, because the hover alone opened it.
- **A submenu with no room on either side went past the page's left edge.** On the iPad upright (547 logical px), the Text submenu (about 290 px) fits neither right nor left of the Add menu; `MenuView::updateGeometry` puts a cascade on the left without checking the screen's edge, so only its shortcuts were on the page.
- **A popup wider than the page lost its left part.** `PopupView::updateGeometry` moves a popup left until its right edge fits; wider than the screen, its left part was off the page. The New score dialog's key signatures (eight columns, 723 logical px) lost C, G and D major upright.
- **A dialog wider than the page cut its columns.** `DialogView::updateGeometry` narrows a dialog to the screen; the New score dialog asks for 1024 logical px, and its first page lays out its three columns for their widths, so upright the Add button and the "Your score" list were cut away (a double tap on an instrument still added it, unseen).
- At 1.4 (item 2f4) the toolbar buttons were 42 px, under the criterion's 44; on its side the page bar wrapped "Open score" and "Add SoundFont" onto two lines, and its buttons were 36 px.

**What changed [built].**

- `overlay/src/web/appjs/distr/touchinput.js`: a tablet's scale is 1.5 (it was 1.4): buttons 45 px, menu items 48, the touch bar's keys 44 high. A phone stays at 1.2 (item 4e).
- `overlay/src/web/appshell/qml/WebTouchBar.qml`: at 1.5 the iPad upright has 547 logical px, a little less than one row of keys (560); the keys narrow (not below 30 logical, 45 px) to keep one row, and below that the bar takes two rows of keys of 36, as on a phone.
- `site/index.html`: on a touch screen the page bar's buttons are 44 px high, and the bar stays on one line (scrolling sideways) at any width.
- `overlay/src/framework/uicomponents/qml/Muse/UiComponents/internal/StyledMenu.qml` (the tag's file with marked blocks): a click within half a second of the hover that opened the submenu keeps it open; a later click still closes it.
- `overlay/.../UiComponents/menuview.cpp` (web only): a submenu placed on the left that starts past the screen's left edge is moved right to it, over the menu it comes from.
- `overlay/.../UiComponents/popupview.cpp` (web only): a popup wider than the screen starts at its left edge; what doesn't fit is at the right.
- `overlay/.../UiComponents/dialogview.cpp` and `StyledDialogView.qml` (web only): when a dialog is narrowed to fit the page, the width it asked for goes to `webRequestedWidth`; the dialog's content is laid out at that width inside a `Flickable` that moves only sideways and only then, with an always-visible scroll bar. A dialog that fits keeps the tag's structure exactly (its content fills the frame, with no `Flickable` around it): the first build put every dialog's content in the `Flickable`, and in Create new workspace (a dialog that fits, at 1600×1000) the buttons were laid out wrongly, because `ButtonBox` places them once, when it is created, and the Create tap missed (`workspaces-check.mjs` 15 of 21).
- Older checks with iPad places read at 1.4 now open the iPad with `?scale=1.4` (`workspaces`, `selection-history`, `bottom-panels`, `masterpalette`, `touchbar`); `touch-check.mjs` checks 1.5.

**Checked [run].** `keys/tablet-check.mjs`, 36 of 36: on both iPad orientations, the scale, the page bar's buttons (44 px, DOM), the touch bar on one row with keys 44 px high, a toolbar button 48 and a menu item 48 (heights of their colour in the screenshots), File > New by taps, the dialog moved sideways to its Add button and its list with the Flute, the tempo popup inside the page and the key popup inside it (on its side) or starting at its left edge (upright), the focus on a text field (`inputmode="text"`, what brings up an on-screen keyboard) for the title and the lyric, Add > Text's submenu opened by a tap and inside the page, audio started on the finger's lifting with the cursor moving, the download, the saved file's contents, and no page error. With the second build, nothing older broke: `touch-check.mjs` 21 of 21, `touchbar-check.mjs` 16 of 16, `drawers-check.mjs` 22 of 22, `workspaces-check.mjs` 21 of 21 (15 of 21 with the first build), `selection-history-check.mjs` 29 of 29, `bottom-panels-check.mjs` 29 of 29, `masterpalette-check.mjs` 22 of 22, `check-save.mjs` 33 of 33, and the 15 desktop flows of `keys/editor/` (from `keys` and `wizard` to `timeline` and `masterpalette`, at 1600×1000 with a mouse) give the real app's files (`compare.mjs`, all but the thumbnail and the wizard's creation date). `npm test`: 313 passed, 1 skipped.

**Measured.** The part of the screen left to the score, with the touch bar: upright from y 250 to 1075 (70% of 1180), on its side from 265 to 718 (55% of 820). Under 44 px: a palette cell is 42 px high (its width 85), a check box 30, the arrows of a number field about 20 (the field itself is 45 and takes the on-screen keyboard), the title bar buttons of a Qt window about 12 (item 2f7d).

What is different, or not compared:

- **The real app has none of this:** it has no touch layer and no screen this narrow, so the scale, the half second, the panning dialog and the left-edge rules are the web's own. On a desktop window none of them changes anything (the dialogs fit, a submenu has room on one side, popups fit), except one: with a mouse too, a click on a submenu's item within half a second of moving onto it now leaves the submenu open, where the real app's code closes it again.
- **Upright, the key signature popup is still cut at the right** (F♯, C♯, G♭ and C♭ major): the palette or the tablet on its side reach them. The New score dialog's second page, which used to fit narrowed, is now laid out at its own width too and must be moved to reach the composer field and Done.
- **A tooltip can stay after a finger** (seen once on Parts after a swipe on the top row, gone a moment later).
- **Not tried yet:** the Android tablet (4b), WebKit (4c), a real Android system (4d), the phone (4e), and any device in a hand.

### The Android tablet: the same flow on a narrower and lower screen (2026-11-09, item 4b)

**Status: on the Galaxy Tab S9 of Playwright's device list (640×1024 at 2.5, the smallest tablet in it; Chrome's touch emulation, touch events through DevTools), upright and on its side, the musician's flow of item 4a can be done with a finger only, and the saved file has all of it; the iPad of 4a still passes with the changes.** At 1.5 the app has 427 × 653 logical px upright and 683 × 397 on its side. Built five times (`JOBS=4`, default memory limits, `memory-guard.ps1` at 900 MB, `docker exit 0` each time; `precompress.mjs` ran out of memory in zstd inside three of the builds, as in item 2f7a, and was run again on its own each time before any test, and the fifth build left it out, `PRECOMPRESS=0`, for the same run afterwards).

**What was done by touch [run].** The flow of 4a (`keys/tablet-check.mjs`, now with the devices `tab` and `tab-land`): File > New; Flute, D major, title, composer, the tempo marking; notes C D E F by the touch bar; mf from the palette drawer; a lyric by Add > Text > Lyrics; play and stop; File > Save (a download). Explored first with `web-session.mjs` (`DEVICE=tab` and `tab-land`, new; and a `slide:` step, a swipe held still before lifting, so that the content stops where the finger did).

**What already worked upright, with no change [run, with the build of 4a].** The touch bar takes two rows (letters, then arrows, Esc and Undo), its keys 44 px; File menu, Add > Text (inside the page), playback by the top row scrolled sideways, the palette drawer with Dynamics in view, the lyric's text field. The New score dialog is 584 px wide for the 1536 it wants: its Add button is at neither end of the pan, so the finger stops halfway (`slide`). The key signature popup (1122 px) starts at the dialog's left edge and is cut at the right after A major, as on the iPad upright; the tempo popup (666 px for 640) loses about 10 px at the right.

**What failed with a finger on its side, before the change [run].**

- **The New score dialog was cut in height.** It asks for 600 logical px and got 333 (`DialogView::updateGeometry` shrinks it to the screen, as for the width in 4a). Page 1 lays out its lists for any height, but page 2 has rows of a fixed height: the buttons were drawn over the Composer field, and Subtitle, Lyricist and Copyright were out of reach (`.cache/tab/l/04-page2end.png`, not kept).
- **The list of palettes could not be scrolled with a finger.** Dynamics is the seventh palette, below the drawer's edge on a screen this low. Every palette's header is covered by a `MouseArea` with `drag.target` (to move the palette up or down the list, "Enable dragging palettes", on by default: `paletteconfiguration.cpp` sets `application/paletteDragEnabled` to true), which takes every vertical drag; with a mouse the list scrolls by the wheel, with a finger it did not move at all, and moving the palette did nothing either (a `Drag.Automatic` drag, which Qt for WebAssembly does not carry out for a touch: the order stayed the same after each try). The search field was the only way to reach Dynamics.

**What changed [built].**

- `overlay/.../UiComponents/dialogview.cpp` and `StyledDialogView.qml` (web only): the 4a rule for the width now also holds for the height. When a dialog gets less than nine tenths of the height it asks for, the height it wanted goes to `webRequestedHeight`, its content is laid out at that height inside the same `Flickable`, which then moves up and down too, with a vertical scroll bar. Less than a tenth short is left as before: upright the same dialog gets 587 of its 600, and the second build, which panned it for those 13 px, put a scroll bar over the right column and the buttons half under the horizontal bar. A dialog that fits keeps the tag's structure, as since 4a.
- `overlay/src/palette/qml/MuseScore/Palette/internal/PaletteTree.qml` (the tag's file with a marked block, new in the overlay): a finger's vertical drag on a palette's header scrolls the list as the finger moves, with a flick when it lifts; a tap still opens and closes the palette, and a drag that scrolled doesn't. A finger is told by the press's source: Qt Quick gives the header's `MouseArea` a touch as a mouse press synthesized from it (source 2, `Qt::MouseEventSynthesizedByQt`; a mouse's is 0). A mouse is handled exactly as in the tag. Four builds went into this: the first two left the drag to the list only when dragging palettes was off, believing it off by default (it is on), so nothing changed; the third did its own scrolling for any finger and worked, but its `PointHandler` (a second way to tell a finger) kept the touch, so that a press and hold on a palette's title (item 2f4) toggled the palette instead of opening its menu (`touch-check.mjs` 19 of 21); the fourth tells a finger by the source only. The app's log says "palette list: scrolled by a finger (source 2)" once per drag.
- On the iPad on its side, New score (453 of 600 logical px) now pans up and down as well, so `tablet-check.mjs` has new places for it; upright it fits.

**Checked [run].** `keys/tablet-check.mjs`, 75 of 75, on the four screens (iPad upright and on its side, Galaxy Tab S9 upright and on its side): the scale, the page bar's buttons (44 px), the touch bar (one row, or two upright on the Android tablet) with keys 44 px high, a toolbar button and a menu item 48 px, File > New by taps, the dialog moved sideways to its Add button and its list with the Flute, on its side also moved up to Lyricist and Copyright on page 2 and to its buttons, the popups inside the page or starting at its left edge, the focus on a text field (`inputmode="text"`) for the title and the lyric, the list of palettes scrolled by a finger to Dynamics (the Android tablet on its side), Add > Text's submenu inside the page, audio started on the finger's lifting with the cursor moving, the download, the saved file (Flute, D major, title, composer, tempo, C♯5 D5 E5 F♯5, mf, "la"), and no page error (with the fifth build: 74 of 75 at first, the lyric missing on the Android tablet on its side, because one swipe had not taken the Text submenu to its end and the tap hit another text item; with two swipes, 20 of 20 on that screen). Nothing older broke: with the fifth build `touch-check.mjs` 21 of 21 (19 of 21 with the fourth, above), `check-save.mjs` 33 of 33 (31 of 33 at the first run, a menu left open after the 60 menus of the stress step; 33 of 33 when run again), and the flows `keys`, `palettes`, `palettes-mid` and `properties` give the real app's files (`compare.mjs`, all but the thumbnail); with the fourth build, whose dialogs are the same, `touchbar-check.mjs` 16 of 16, `drawers-check.mjs` 22 of 22, `workspaces-check.mjs` 21 of 21, `selection-history-check.mjs` 29 of 29, `bottom-panels-check.mjs` 29 of 29, `masterpalette-check.mjs` 22 of 22, and 19 desktop flows of `keys/editor/` at 1600×1000 with a mouse (from `keys` and `wizard` to `timeline` and `masterpalette`, with the New score dialog, the instrument dialogs, Parts and the Master palette): 17 give the real app's `score.mscx`, `wizard` differs only in the creation date, and `chords` in its chord symbols, because Windows has the ABNT2 layout on (the known case of item 5d, "A note for the tests"). `npm test`: 313 passed, 1 skipped.

**Measured.** The part of the screen left to the score, with the touch bar: on the Android tablet upright from y 250 to 860 (60% of 1024), on its side from 250 to 538 (45% of 640, a strip of about 290 px: the first system, seen whole). The palette drawer upright is 450 of the 640 px.

What is different, or not compared:

- **The real app has none of this** (no touch layer, no screen this small): panning a dialog up and down, the nine tenths and the finger that scrolls the palettes are the web's own. On a desktop window nothing changes: the dialogs fit, and a mouse on a palette's header drags it as in the tag.
- **Moving a palette up or down the list with a finger is not possible** (it wasn't before either). Press and hold on a header opens its menu (item 2f4).
- **On the Android tablet upright,** the key signature popup shows only C to A major (the palette, or the tablet on its side, reach the others), the tempo popup is cut by about 10 px at the right, and the dialog's arrow points at the middle of the popup when its box is partly off the page (the tag's rule). On its side the key signature popup loses C♯ and C♭ major at the right, and the popups end a few pixels under the page's bottom edge (their shadow).
- **A tooltip can stay after a finger** on a palette cell (seen once after a drag that started on the Dynamics header).
- **Not tried yet:** WebKit (4c), a real Android system (4d), the phone (4e), and any device in a hand.

### The iPad in Safari's engine: Playwright's WebKit (2026-11-09, item 4c)

**Status: in Playwright's WebKit (WebKit 27.2, the Windows build that Playwright 1.64.1 ships, `webkit-2370`), the WebAssembly app loads, draws with WebGL 2 and does the tablet's flow of item 4a with a finger only on the iPad (820×1180 at 2×), upright and on its side, with the saved file holding all of it; a keyboard flow gives the real app's `score.mscx`, also as a Mac (Command for Control). The one thing this build can't do is sound: it has no Web Audio at all (no `AudioContext`), which Safari has had since 14.1 (AudioWorklet too).** No build: two page scripts and the page itself changed (`audiodriver.js`, `touchinput.js`, `site/index.html`), copied into `.cache/phase0/out/web` and compressed again (`precompress.mjs` redoes only what changed).

**What the iPad tells a page [chosen].** An iPad's Safari asks for desktop websites by default (iPadOS 13 and later): a Mac's user agent and `navigator.platform` "MacIntel", with 5 touch points. So the WebKit runs give the page that (an init script for `platform` and `maxTouchPoints`; Playwright's WebKit says "Win32" and 0), and once the iPad's own user agent ("iPad", `IPAD_UA=mobile`). With "MacIntel" Qt for WebAssembly takes the page for a Mac (Command is its Control) and the dialogs' buttons take the Mac order (`buttonboxmodel.cpp`, item 5f); the flow has no such question. `(pointer: coarse)` matches and `(any-pointer: fine)` doesn't with `hasTouch`, so the page draws the app at 1.5 with the touch bar, as in Chrome's emulation.

**How the finger is sent [tool].** Playwright's WebKit has only `touchscreen.tap`; WebKit's own protocol has `Input.dispatchTouchEvent`, reached through Playwright's page proxy session (in process: `page._connection.toImpl(page).delegate._pageProxySession`). It gives trusted touch and pointer events (`pointerType` "touch"); a `touchEnd` there needs the lifted points, or no `pointerup` comes and the app sees a held finger (the first try opened nothing and `TouchLongPress` fired). No mouse events or `click` follow a touch in this build (Chrome's emulation sends them); Qt uses the pointer events, so that changes nothing. Text goes through `Page.insertText` (`keyboard.insertText`), as an on-screen keyboard sends it. `keys/tablet-check.mjs` takes `ENGINE=webkit` (the iPad only), and `keys/web-session.mjs` takes `ENGINE=webkit` and `PLATFORM=mac` (a Mac's user agent and platform; a key with Control is then pressed with Command).

**What this WebKit has [run].** WebAssembly (the app ready in about 9 s on this computer, no throttling), WebGL 2 (with a warning about `WEBGL_polygon_mode`), `SharedArrayBuffer`, `navigator.userActivation`, IndexedDB and `localStorage`. Not there: `AudioContext` and `AudioWorkletNode`, `navigator.keyboard` (no Keyboard Lock nor layout map: the page already did without them, as in Firefox), `showSaveFilePicker` and `showOpenFilePicker` (as in Safari: saving is a download, opening goes through `<input type=file>`).

**What failed, and what changed [run, then changed].**

- **No Web Audio was an error on the page.** `audiodriver.js` called `new AudioContext()` without asking, and "ReferenceError: Can't find variable: AudioContext" came out of the app's start (`STEP 1`); the app went on, without sound. Now the driver checks for `AudioContext` (or `webkitAudioContext`) and `AudioWorkletNode`, and without them logs "[js] no Web Audio in this browser (…): the app goes on without sound", stays uninitialised (so the app never opens it: playback stays off, the play button grey, as with no audio device), and its other calls do nothing instead of throwing; also when the worklet can't be made. Unit tests in `tests/unit/audioDriver.test.ts`.
- **A finger's `pointerup` once came without user activation.** In the first WebKit run the start of audio was taken on a `pointerup` with `navigator.userActivation.isActive` false (the touch's activation had run out on a busy main thread: each step took 25 to 30 s in this build); resuming audio then would leave a page silent, and the start is spent. Now (`touchinput.js`, `isAudioStartGesture(event, activation)`) a gesture without activation doesn't count where the browser says so, and the start waits for the `touchend` that follows or for the next gesture; a browser without `navigator.userActivation` is taken at its word. In the later runs every `pointerup` had activation (a test page in the same WebKit: `pointerdown`, `touchstart`, `pointerup` and `touchend` all active, with protocol touches and with `touchscreen.tap`).
- **The page bar's buttons were in a serif font** (WebKit's default for a button in this build; a button doesn't inherit the page's font). Now `#bar button { font: inherit; }`, the page's sans-serif, in every browser.

**Checked [run].** `ENGINE=webkit keys/tablet-check.mjs`: 37 of 37 on the iPad upright and on its side with the Mac's user agent (the scale, the page bar's buttons at 44 px, the touch bar on one row with keys of 44 px, File > New by taps, the New score dialog moved sideways and, on its side, up and down, the key signature and tempo popups starting inside the page, the focus on a text field for the title and the lyric, a toolbar button and a menu item of 48 px, Add > Text opening by a tap and inside the page, Done, notes by the touch bar, mf from the palette drawer, a lyric, the start of audio on the lifting of the finger with user activation, "no Web Audio" said without a page error, File > Save as a download, and the saved file with Flute, D major, title, composer, tempo, C♯ D E F♯, mf and the lyric; no page error); 18 of 18 on the iPad upright with the iPad's own user agent. The places of item 4a fit as they were: Qt draws its own text, so the app looks the same in both engines. `ENGINE=webkit keys/web-session.mjs` with `keys/editor/keys-web.txt` (notes, articulations and a dynamic from the keyboard, Ctrl+D, Ctrl+S, at 1600×1000 with a mouse): the saved `score.mscx`, `audiosettings.json` and the other files are the same as the real app's (`compare.mjs` against `tests/fixtures/editor/real-keys.mscz`, all but the thumbnail), with the default platform and with `PLATFORM=mac` (Command+D and Command+S). In Chrome, with the changed page and scripts: `keys/tablet-check.mjs` 75 of 75 on the four tablets of 4a and 4b, and `keys/touch-check.mjs` 21 of 21 (the start of audio on a finger's `pointerup` and on a mouse's press, with user activation). The source offer (`source/`, `make-source.sh` with `FULL=1`) was made again, so it carries the changed scripts.

What is different, or not compared:

- **Sound in Safari was not heard or checked here:** this WebKit has no Web Audio, so playback, the sound font, the AudioWorklet loaded from a `blob:` address, and whether Safari on iOS lets audio start on a finger's `pointerup` (the page also listens to `touchend`) are left to a real iPad (item 4f, a known risk). The flow's playback step only checks the start of audio on the lifting of the finger, and that the app goes on.
- **This is not Safari:** Playwright's WebKit for Windows (WinCairo) shares WebCore and JavaScriptCore with Safari, but not iOS's touch handling, its on-screen keyboard, its memory limit, its GPU nor its download sheet (Safari on iOS asks before a download). No `click` after a touch here, unlike iOS.
- **The status bar overlaps itself on a narrow screen while the sound isn't loaded:** the selection's description ("Note; Pitch: C♯5; …") is drawn over Workspace and Concert pitch, because the sound's loading bar takes its room and a text of width 0 isn't elided (Qt); in this WebKit always (no sound), in Chrome on a tablet upright until the sound font arrives on a first visit. Seen in the screenshots; it needs a QML change and a build (not done here: noted for the next build).
- **The real app has nothing to compare here** except the keyboard flow's file; the rest is the web's own behaviour in another engine.
- **Not tried in WebKit:** the Android tablet (its browser is Chrome), the phone, export, print, the mixer, Preferences, workspaces kept between visits, full screen.

### A real Android system: the tablet in the Android Emulator, with Android's own Chrome (2026-11-09, item 4d)

**Status: on an Android tablet emulated on this computer (Android 16 with its own Chrome 133 and Gboard), the musician's flow of item 4a is done by real touches and by the keys of the on-screen keyboard, upright and on its side, and the saved file has all of it; sound starts on the first touch and comes out of the engine; a 119-page score opens with Chrome's processes at 1.77 GB of the device's 3.9 GB. Six things that Chrome's touch emulation could not show were found and fixed, all in the page's scripts.** No build: `touchinput.js`, a new `glcontexts.js` and `site/index.html`, copied into `.cache/phase0/out/web` and compressed again.

**The device [set up].** The Android SDK lives in `.cache/android` (12.1 GB, not in Git: command-line tools, platform tools, emulator 37.2.13, the system image `system-images;android-36;google_apis_playstore_tablet;x86_64`, a JRE 17 for `sdkmanager`). The AVD `notavia-tab` is the Pixel Tablet profile with the screen of item 4b's Galaxy Tab S9 (1600×2560 at density 400: 640×1024 dp, 2.5 device pixels per CSS pixel), no hardware keyboard (so the on-screen one shows), 3 GB of memory asked for (the emulator raises it to 4096 MB; Android reports 3.9 GB), WHPX, the host's GPU, no window and no audio on this computer (`-no-window -no-audio`; Android's audio runs into a null device). A cold boot takes 31 to 33 s (213 s the first time). Its `qemu` process takes about 4.8 GB of this computer, which had 2.4 GB free during the runs. The image's Chrome is 133.0.6943.137 and its Gboard 15.1.08. An earlier run of this same item, interrupted before its commit, had installed all this and written most of `keys/android-check.mjs` and of the keyboard and Back code below; this run read that work, ran everything again from a cold boot, corrected the check that failed (the palettes' list on its side) and added the lost graphics, the sound level and the large score.

**How the finger and the keyboard are sent [tool].** `keys/android-check.mjs` (new). Touches go through Android's input system (`adb shell input tap`, `swipe`, and `motionevent` for a slide held still before lifting), so Chrome gets them as it gets a finger: the page sees trusted pointer events of type "touch", and a tap counts as a user gesture. Text is typed by taps on Gboard's keys, at places measured on its screenshots (upright, and its split layout on its side). Chrome reaches the dev server through `adb reverse` (the device's `http://localhost:8091`, a secure context, Brotli accepted). The page is read, never driven, through Chrome's DevTools socket (`adb forward` to `chrome_devtools_remote`, Playwright's `connectOverCDP`): the log, the windows of Qt, the focus, screenshots come from `adb exec-out screencap`.

**What this Chrome tells the page [run].** "Mozilla/5.0 (Linux; Android 10; K) … Chrome/133.0.0.0 Safari/537.36", `deviceMemory` 4, 4 processors, 5 touch points, `showSaveFilePicker` present. `(pointer: coarse)` matches, and so does **`(any-pointer: fine)`**, with `(any-hover: hover)` not matching. Upright the page is 640×872 CSS px (Chrome's tab strip and address bar take 152 of the 1024); on its side 1024×488, or 1024×640 in full screen.

**What failed, and what changed [run, then changed; page scripts only].** Items 1 to 6 were found and fixed by the earlier run (its sessions are in `.cache/android-run`, not kept: among them the keyboard up over New score with 536 of 872 px visible); this run measured the pointer queries of item 1 itself, saw the fixes of 2 to 6 hold in every flow below, and did not see their failures again. Item 7 was found, fixed and checked in this run.

1. **The tablet was taken for a desktop.** The page gave the desktop's size (scale 1) and no touch bar to any screen with a fine pointer ("any-pointer: fine": a mouse or trackpad, item 2f4). Android's Chrome also counts a stylus as a fine pointer, and the emulated touch screen has the stylus source, as a tablet with a pen has. A mouse or trackpad can hover and a stylus on Android can't, so the rule is now `(any-pointer: fine) and (any-hover: hover)` (`touchinput.js`, `FINE_POINTER`): the tablet is drawn at 1.5 with the touch bar. An iPad with a trackpad and a desktop with a mouse keep 1, as before.
2. **The on-screen keyboard came up by itself over the New score dialog.** Qt for WebAssembly focuses a hidden `<input inputmode="text">` whenever a text field gets the focus, by a finger or not, and the dialog focuses its instruments' search field when it opens: Gboard covered the lower 336 of the 872 px, the Next button among them, before the user touched anything. Now (`installSoftKeyboard`) the focus a new window gives a field by itself gets `inputmode="none"`; a tap that leaves the field focused brings the keyboard; a finger that pans the dialog and happens to start on a field (Qt focuses it on the press) does not. Fields of the main window, as a lyric started from the Add menu, bring the keyboard at once, as before.
3. **Text was typed behind the keyboard.** Chrome lays the keyboard over the page without making it smaller, and the page can't scroll, so the title of New score (at 545 px, with 536 visible upright and 352 on its side) was under it. While the keyboard is up for a field that would be under it, the page now moves up just enough (37 px upright, 221 on its side; `document.body`'s transform) and comes back when the keyboard goes. Qt leaves its `<input>` at the window's corner, so the field's place is taken from where the finger lifted.
4. **Gboard changed what was typed:** a capital at the start and corrections (a lyric typed "la" became "La"). The desktop app types what the keys say, so Qt's `<input>` now gets `autocapitalize`, `autocorrect` and `autocomplete` off and no spellcheck. A capital is typed with Gboard's shift.
5. **The keyboard stayed up after the text was done** (Esc on the touch bar ends a lyric, and Chrome left the keyboard over the touch bar). The page takes it down when Qt gives the focus back to its focus helper.
6. **Android's Back left the app,** to the blank page the tab came from, with the score not saved. Now (`installBackAsEscape`) the page keeps one entry of its own in the tab's history, added during a tap; Back takes it away and the app gets Esc (a menu, a popup or a dialog closes, note input ends), and the next tap adds it again. Two Backs with no tap between still leave the page.
7. **When Chrome's GPU process ended, the app's window stayed white for good.** Seen once by chance, in the first flow after a cold boot (Android's log: "GPU process exited unexpectedly", "crash or killed by oom", three minutes after the boot), and then made on purpose with DevTools' `Browser.crashGpuProcess`. Every WebGL context of the page is lost; the app itself runs on (a menu, being a new window with a new context, still opened, over the white). Nothing asked the browser for the contexts back, Emscripten threw "Cannot read properties of null (reading 'alpha')" at each of Qt's tries, and the score in the window was out of reach. Asking for the context back (`preventDefault` on "webglcontextlost") was not enough: Chrome restores it at once, before Qt draws a frame, so Qt never sees a lost device and goes on drawing with objects of the context that is gone (still white, "object does not belong to this context"). Qt Quick does recover when it sees the device lost. So `glcontexts.js` (new; it also carries the release of closed windows' contexts that was a script in the page) has a restored context say it is lost until Qt has seen that and asks for the canvas's context again, gives Qt no context while the browser has not given it back (no exception), and tells the page, which makes Qt draw a frame at once (a "resize" event on the window: an idle app draws nothing and stayed white until the next touch). After a second crash within minutes Chrome gives the page no WebGL at all until it is loaded again: then, after 4 s, the page's bar says "The browser stopped drawing the app." and shows two buttons, **Save the score** (the app's own File > Save, which still works) and **Load the page again**.

**Checked [run].** After a cold boot of the emulator, with the final scripts:

- `android-check.mjs flow`, **66 of 66** (31 upright, 35 on its side). The app ready 11.5 and 11.7 s after the address is opened (the files already in Chrome's cache; 36.9 s in the first run after the boot); drawn at 1.5 with the touch bar; audio started on the first lifting of a finger with user activation, and Android's audio service lists a started player of Chrome's (AAudio, 48 kHz) right after; File > New by taps; the dialog's own focus leaves the keyboard down, and so do the fingers that pan it; the dialog panned to its Add button and the Flute added; the key signature and tempo popups; a tap on the title and on the composer brings Gboard, the field shows above it, "Tablet test" and "Notavia" are typed key by key as typed, and the page is back in place when the keyboard goes; Done; C D E F by the touch bar; mf from the palette drawer (on its side, the list scrolled by a real finger's slide); Add > Text > Lyrics brings the keyboard at once and "la" stays "la"; Esc on the touch bar ends the lyric and the keyboard stays down; Back closes an open menu and the page stays (in full screen the first Back is Chrome's and leaves full screen); playback moves the cursor, and the level at the engine's output, read inside the page (`audio-taps.mjs`), peaks at 0.17 with the context "running"; File > Save opens Android's own "Save to" screen with "Tablet test.mscz", its SAVE writes the file into Download, and the file pulled from the device has the Flute, D major, title, composer, tempo, C♯5 D5 E5 F♯5, mf and the lyric; no page error. On its side the flow first takes View > Full screen by taps (the page is 488 px high otherwise).
- `android-check.mjs gpu`, **12 of 12**, with `real-keys.mscz` open: after the GPU process is ended once, the context is lost, asked back and restored, Qt logs "Graphics device lost, cleaning up scenegraph and releasing RHIs", and 7 s later, with no touch, the screen is the same as before the crash (0% of the pixels differ); a tap opens the File menu and Back closes it; after the second crash the bar shows the notice and the two buttons (44 px high, inside the 640 px), a tap on Save the score opens Android's save screen with "real-keys.mscz", and the file written has the score's notes; no page error from start to end.
- **Memory** (`dumpsys meminfo`, PSS, all of Chrome's processes): 1.30 GB with the app just loaded (the page's renderer 765 MB, the browser 300, the GPU process 186, the zygote 75), 1.43 GB after the flow (renderer 855 to 859 MB), with 1.7 GB of the device's 3.9 GB free. `android-check.mjs big` with `goldberg.mscz` (119 pages), opened in about 23 s: **1.77 GB** (renderer 1.22 GB), 1.57 GB free, the score drawn, nothing ended by the system, no page error.
- The first flow after the cold boot, before the system had settled, passed only 19 of 28: taps arrived as long presses, and the GPU process ended in the middle (item 7 above, before its fix). The same flow run again passed 29 of 29, and none of the later runs lost the GPU process by itself.
- In desktop Chrome with the changed page and scripts: `keys/graphics-lost-check.mjs` (new; the GPU process ended the same way, at 1600×1000 with a mouse) **8 of 8**: the app drawn again by itself after one crash (0% of the pixels differ), the File menu opening and closing, and after the second crash the bar's notice and Save the score giving the score as a download; `keys/tablet-check.mjs` 75 of 75 on the four tablets of 4a and 4b (emulated touch: the keyboard and Back code runs there too), `keys/touch-check.mjs` 21 of 21 (a desktop with a mouse still gets scale 1 and no touch bar), `check-save.mjs` 33 of 33 (its 60 menus go through the release of closed windows' contexts, now in `glcontexts.js`). `npm test`: 330 passed, 1 skipped (new: `tests/unit/softKeyboard.test.ts` and `glContexts.test.ts`); `npm run test:e2e`: 32 passed.

What is different, or not compared:

- **The real app has nothing to compare here** (no touch, no Android, no on-screen keyboard): the saved files are checked for what was put in them, and the same flow by Chrome's emulated touch gives the same content (items 4a and 4b).
- **An emulator is not a tablet in a hand.** The processor is this computer's, through WHPX (no ARM, no heat, no battery saver), the GPU is this computer's through the emulator's translation, and the memory is 4 GB (cheap tablets have 3). No real fingers: no palm, no two fingers (pinch was not tried here), no fat-finger misses. The sound was not heard: the emulator ran without this computer's audio, so the evidence is the level inside the page and Android's started player.
- **Gboard was typed on at measured places,** in its English layout, version 15.1: the Portuguese layout, accents by a long press, swipe typing and voice were not tried. With corrections off, Gboard offers no words for a title either.
- **The page moves up by where the finger lifted,** not by the field's true place (Qt does not place its `<input>`): a field reached by Tab, or a text that grows down, can still end under the keyboard.
- **On its side without full screen** the page is 488 px high (Chrome's bars), which leaves the score a strip of about 140 px by arithmetic (not looked at): the flow, as a musician would, takes View > Full screen first. Chrome hides its address bar on scroll, but this page doesn't scroll.
- **Back:** in full screen the first Back is Chrome's; two Backs without a tap between leave the page (meant as the way out; the page sets no question before leaving, so a score not saved is lost then, as with the tab closed); iOS has no Back.
- **Opening a score by touch was not tried** (Android's file picker): the scores of the GPU and memory checks were given to the page's file input through DevTools. A second Save onto the same file was not tried either.
- **The lost graphics were tried in Chrome only** (Android's and the desktop's), with the GPU process ended by DevTools; Safari and Firefox were not tried, and a context lost another way (the tab long in the background) was not either. When Android ends the page's own process (memory, or a tab left in the background), the page loads again and what was not saved is gone: nothing here changes that (the web has no autosave yet, item 2e3).
- **The status bar still overlaps itself upright while the sound isn't loaded** (item 4c; needs a build).
- **Not tried yet:** the phone (4e), and any device in a hand (the known risks go in 4f).

### The phone: the same interface at the tablet's scale, upright (2026-11-10, item 4e)

**Status: decided by the agent, as item 4 asks. The phone keeps the same interface as the tablet, with no layout of its own, drawn at the same 1.5; it is for use upright, where the musician's flow of item 4a is done with a finger only and the saved file has all of it. Sideways the score is a strip at any scale, and the page says to turn the phone upright. Four defects found on the way were fixed.** The app was rebuilt (three times: the first was stopped at the link by the memory guard with `JOBS=4`; the second and third linked with `MEM_LIMIT=3g MEM_SWAP_LIMIT=9g JOBS=2`, `docker exit 0`; `precompress.mjs` ran out of memory in zstd inside both and was run again alone).

**The phone [set up].** The iPhone 15 of item 6 (393×852 CSS px at 3×) in desktop Chrome with touch emulation, touches through DevTools (`keys/tablet-check.mjs`, devices `phone` and `phone-land`; `keys/web-session.mjs` with `DEVICE=phone` to look around). No phone in a hand, no Android phone in the emulator (item 4d's system image is a tablet's; a phone's is another download of some GB, the user's to decide), and not Playwright's WebKit.

**What was measured, and the decision [run, then decided].**

| | 1.2 (until now) | 1.5 (the tablet's) |
|---|---|---|
| Toolbar button, menu item | 36 px, 38 px | 45 px, 48 px |
| Touch bar key | 43 × 36 px | 46 × 45 px (after the change below) |
| Upright, the score's area with a score open | 393 × about 510 px | 393 × about 440 px (375 before the change below: the touch bar took three rows) |
| Sideways, the score's area with a score open | about 105 px high | about 45 px high (81 with no score, measured) |
| New score dialog (wants 1024 × 600 app px) | 346 × 716 px of the page | 333 × 713 px: 222 × 475 app px |

1. **The same interface, not a layout for phones.** A layout of its own is the one to two months of item 6, outside a prototype whose priority is the tablet; and the light adaptation made for the tablet (drawers, the touch bar, dialogs and now popups that pan, larger targets) already carries the whole flow on a phone upright. It is the desktop's interface in a small window: it works, and it is cramped (below).
2. **1.5, as the tablet.** A finger is the same size on a phone, and the tablet's criterion (targets of 44 px) was the reason for 1.5 there. The price is paid upright only, about 70 px of the score's height, which a phone upright has to spare (440 px of score left, more than the Android tablet has on its side, 290). 1.2 was chosen in item 2f4 for the phone held sideways, and sideways the score is a strip at either scale, with no room for one system of flute and piano: the scale doesn't save that position. `PHONE_SCALE` is 1.5 in `distr/touchinput.js` (apart from `TABLET_SCALE`, to change alone); `?scale=1.2` still gives the old size.
3. **Upright only.** Sideways, 349 px of height are left to the app and its menus, toolbars, tabs, touch bar and status bar take about 305 of them. Making room there means hiding or merging bars, which is the phone layout of point 1. The page's bar says "Turn the phone upright: sideways the score has little room." while a phone (a touch screen whose shorter side is under 600 px) is wider than it is high, and the notice goes when the phone is turned (`turnUprightHint` in `touchinput.js`, `site/index.html`).

**What failed at 1.5 on the phone, and what changed [run, then changed].**

1. **The touch bar's B was past the edge, and the bar took three rows.** Seven letters of 36 app px take 276 with their spacing, and the phone has 262. On two rows the keys are now narrowed until the letters fit on the first (31 app px, 46 px, on this phone; 28, 42 px, on a phone of 360 px), and the arrows, Esc and Undo fit on the second (`WebTouchBar.qml`). A tablet's bar is as it was.
2. **The palettes' drawer covered the whole page.** The side frames are 300 app px wide (450 px) and the page 393: nothing of the score was left to tap to close the drawer, and the last column of every palette was cut. A drawer now leaves 48 app px of the page (72 px here), the History drawer too (`NotationFrame.qml`); the palettes' cells wrap to the narrower drawer.
3. **A popup wider than the page was cut, with no way to the rest.** The key signatures of New score ask for 684 app px: the phone showed C, G, F major and Open/Atonal of the sixteen, and a tablet upright lost the last ones (noted in items 4a and 4b); the tempo and time signature popups lost their right part as well. A `StyledPopupView` that asks for more than the page has is now drawn as wide as the page, and its content, laid out at the width it asked for, moves sideways under a finger, with a scroll bar in its bottom margin (`internal/PopupContent.qml`, `StyledPopupView.qml`, new in the overlay). And a popup anchored to something narrower than the screen (these are, to the dialog's content) started at the anchor's left edge and ended 42 px past the page's right edge: it now moves left until it is inside the screen (`popupview.cpp`). Menus and dropdowns are not changed. On a desktop no popup is wider than the screen.
4. **A build left out `distr/glcontexts.js`** (item 4d's new script, copied by hand into the served folder then): `install.js`, which lists the page's scripts for the build, did not have it, and the page of the first build of this item did not start (404). Added.

**Checked [run].** With the third build:

- `keys/tablet-check.mjs <dir> phone`, **19 of 19**, every step by a tap, a swipe or text as an on-screen keyboard sends it: drawn at 1.5, the page bar's buttons 44 px, the touch bar on two rows with keys of 44 px or more, a toolbar button 48 px and a menu item 48 px high; File > New; the dialog panned to the instruments (a slide of 260 px), the Flute, panned to the Add button (two slides) and to "Your score"; panned to its end and down to Next; on page 2, the key signature popup inside the page, panned to D major; the title in a focused text field; the composer at the dialog's other end; the tempo popup inside the page and its check box; Done; C D E F by the touch bar; mf from the drawer, closed by a tap on what is left of the score; Add > Text, the submenu scrolled to Lyrics, "la" typed in a focused text field; the top row scrolled to the play button, audio started on the lifting of the finger and the cursor moving; File > Save, and the saved file has the Flute, D major, title, composer, tempo, C♯5 D5 E5 F♯5, mf and the lyric; no page error.
- `keys/tablet-check.mjs <dir> phone-land`, **3 of 3**: sideways the notice is in the page's bar, the empty score area is 81 px of the page's 393, no page error; upright the notice is hidden (one of the 19 above).
- What was there before, with the same build: `keys/tablet-check.mjs` **75 of 75** on the four tablets (the key signature and tempo popups that were cut at the right are now as wide as the page and pan; the check still called them "cut" for one pixel of rounding, and with that corrected the Galaxy Tab upright was run again, 18 of 18, both popups inside the page; panning them was done by a finger on the phone only); `touch-check.mjs` 22 of 22 (the iPhone's places at `?scale=1.2`, and a new check that it gets 1.5 by itself), `touchbar-check.mjs` 16 of 16 (the iPhone at `?scale=1.2`), `drawers-check.mjs` 22 of 22, `check-save.mjs` 33 of 33, `graphics-lost-check.mjs` 8 of 8, `selection-history-check.mjs` 29 of 29, `bottom-panels-check.mjs` 29 of 29, `masterpalette-check.mjs` 22 of 22, `workspaces-check.mjs` 21 of 21. On the desktop (1600×1000, mouse and keys), the flows `wizard` (the same popups, which fit there), `keys`, `palettes` and `texts` of `keys/editor/` give the real app's files (`compare.mjs --all`: `score.mscx` identical in three, and the creation date only in `wizard`, as before; the thumbnail differs). `npm test`: 331 passed, 1 skipped; `npm run test:e2e`: 32 passed.

What is different, or not compared:

- **The real app has nothing to compare here** (no touch, no phone): the saved file is checked for what was put in it. The desktop flows above are the comparison that the changed popups and frames still behave as the real app's where they fit.
- **On a phone the app works and is cramped.** New score shows 222 × 475 of the 1024 × 600 app px it wants: making a score takes about ten pans of the dialog, and nothing tells the user which way the rest is but the scroll bars. The Text submenu covers the page, scrolls, and goes 18 px past the right edge (its margin; no text is lost). The palettes' cells are 42 px high, check boxes 30 (as on the tablet).
- **One phone, in one browser.** The iPhone 15's size in desktop Chrome with emulated touch. Not run: an Android phone's size (360 px wide, where the touch bar's keys are 42 px wide and the File menu's shortcuts would be cut), the phone in Playwright's WebKit, a phone in the Android Emulator (another system image), any phone in a hand. The on-screen keyboard, Back and lost graphics of item 4d are the page's and apply to a phone, but were not seen on one: a phone's keyboard takes about half of a page this low, and the page moves the field up as on the tablet.
- **Memory was not measured again:** item 6 had about 760 MB for the page with a small score and 1.1 GB with `goldberg`, close to what an iPhone gives a page; item 4d's Android had room.
- **Sideways is not supported, only explained:** the notice is one line in the page's bar, in English, and does not stop the user from going on in the strip. A tablet never sees it.
- **The decisions are the agent's** (item 4 gave them to the agents); the user can look at the other choice with `?scale=1.2`.

### The prototype's verdict, and what only a device in a hand would show (2026-11-10, item 4f)

**Status: the verdict is the agent's, as item 4 asks. On a tablet the prototype passes its criterion, in every way a tablet can be tried on this computer, with the build that is published. On a phone it works upright and is cramped: usable, not good. No device was ever held: what that leaves open is listed below, with what would show it.** No build and no change to the app or the page: only `keys/tablet-check.mjs` (a new device, a new address, an iPhone's user agent). Nothing to publish.

**What was run again for the verdict [run].** Everything on the build of item 4e (commit `14b1b1c`, the one on the test site: the site's `MuseScoreStudio.wasm` is 22,953,446 bytes in Brotli, the same as the local build's). Items 4c and 4d had been run on the build before it, and item 4e changed dialogs, popups and the touch bar, so the WebKit and Android runs below are the first on the final build.

| Where | What | Result |
|---|---|---|
| Desktop Chrome, emulated touch (`keys/tablet-check.mjs`) | The musician's flow by a finger on the iPad and the Galaxy Tab S9, upright and on their sides; the iPhone 15 upright and on its side | **97 of 97** (75 on the four tablets, 19 and 3 on the phone) |
| The same, new device `phone360` | The flow at an Android phone's size, 360×800 at 3× | **19 of 19**, with two defects in sight (below) |
| Playwright's WebKit (`ENGINE=webkit`) | The flow on the iPad upright and on its side, as an iPad's Safari presents itself, and for the first time on the phone, with an iPhone's user agent | **56 of 56** (18, 19 and 19); no Web Audio in this WebKit, so no sound |
| Android Emulator, Android 16, Chrome 133, Gboard (`keys/android-check.mjs flow`) | The flow by real touches and the on-screen keyboard, upright and on its side, from the local server | **66 of 66**, in the first run after a cold boot |
| The same, `--url=` the published test site (HTTPS, over the network) | The flow upright | 26 of 30 the first time, **31 of 31** the second (below) |
| The same, `big` | `goldberg` (119 pages) | Chrome's processes 1.25 GB before, **1.74 GB** after (the page's renderer 1.21 GB), 1.52 GB of the device's 3.9 GB free, no error |
| The same device with a phone's screen (`wm size 1080x2400`, `wm density 480`: 360×800 dp), a session by hand | The page, the File menu, New score, a real finger's pan, Gboard over a field | Below |
| The same device, turned with the File menu open | Upright to its side and back | The app follows both ways, the menu stays open and inside the page, no page error |
| `npm test`, `npm run test:e2e` | | 331 passed and 1 skipped; 32 passed |

**The criterion of item 4a, point by point.**

1. *The musician's flow with a finger only, and the saved file has all of it.* Met on the four tablet screens in Chrome, on the iPad in WebKit, and on the emulated Android tablet by Android's own input and keyboard, upright and on its side.
2. *Both tablet sizes, upright and on their sides.* Met (iPad 10th generation, 820×1180; Galaxy Tab S9, 640×1024).
3. *Targets of 44 px.* Met for what the criterion names: page bar buttons 44, toolbar buttons 48 as drawn (45 by the scale), menu items 48, touch bar keys 44. **Below 44, all inside the app's own controls:** palette cells 42 px high, check boxes 30, the arrows of number fields about 20 (the number is typed instead), all measured in item 4a; and, by the scale and not measured, the M and S buttons of the mixer (about 27) and the maximize and close buttons of a dialog's title bar (Qt for WebAssembly's own, small). Dialog buttons were tapped in every flow and not measured.
4. *Nothing out of a finger's reach.* Met in the flow since item 4e (dialogs and popups wider or lower than the page pan). **Not met outside the flow:** the Master palette's key and time signature editors are cut at the right on a tablet (item 2f7d), and nothing is dragged by a finger (a palette cell onto the score, a palette to another place, a panel's edge): Qt for WebAssembly starts no drag from a touch. Cells are applied by a tap on a selection.
5. *Sound on the touch, the text field's focus, no page error.* Met. Sound starts on the lifting of the finger with user activation in all three engines' runs; that sound comes out is known only from the Android runs (the level at the engine's output, 0.17 to 0.18, and Android's started player), never by ear.
6. *What only a device shows is listed.* Below.

**The verdict.**

- **Tablet: passes.** The idea the prototype was to test, the same app with the same functions used from a browser on a tablet, holds as far as it can be tried without one: a musician's whole flow by a finger, in Chrome's engine at two sizes and two positions, in Safari's engine, and in a real Android system with its own Chrome and keyboard, over HTTPS from the published site. Confidence is not the same for the two families. **An Android tablet with Chrome: high.** The system, the browser, the keyboard, the save screen and the memory were the real ones; only the hardware was this computer's. **An iPad: medium.** The engine is Safari's, but the build for Windows, with no sound, no iOS, no iOS keyboard and no iOS memory limit: the app opens and the flow works there, and four things the flow depends on (the first three risks below) have never run on iOS at all.
- **Phone: works, not good.** Upright the whole flow is done by a finger at the iPhone's size (Chrome and WebKit) and at an Android phone's (Chrome). But the New score dialog shows a fifth of itself and takes about ten pans, menus are wider than a 360 px screen, and sideways there is no room for the score. It is fit for opening, playing and small corrections, not for writing a score. Making it good is the phone layout of item 6 (one to two months), outside this prototype, whose priority was the tablet.
- **What "passes" does not say.** Every run was a script made by an agent that knows where each thing is. Nobody has used the app on a tablet: whether a musician finds the drawer's button, understands that a dialog pans, or accepts ten pans is not known, and no test here can know it. The real app has no touch layer to compare with, so "equal to the real app" on a tablet means only that the saved files have what was put in them and that the desktop flows still give the real app's files.

**What the runs for the verdict found [run].**

1. **At 360 px a menu wider than the page loses its left edge.** A menu that does not fit to the right of its button is moved left by what is missing, with nothing stopping it at the page's edge (`menuview.cpp`, the move at "Move to the left"; the stop added in item 4a is for submenus only, `isCascade`). In desktop Chrome at 360 px the File menu (411 px with its margins) starts at −39: its icons are gone and "New…" reads "ew…"; the Add menu the same; the Text submenu loses 51 px at the right, where the shortcuts are. In Android's Chrome on the phone-sized screen the fonts are wider and the File menu is 461 px, starting at −89: "ew…", "pen…", "ave", "uit". Every item is still there and takes a tap. At the iPhone's 393 px the same menu starts at −6, inside its own margin, which is why item 4e did not see it. **Not fixed: it needs a build,** and a build for a phone-only defect was not worth risking the verified build of a prototype whose priority is the tablet. The fix is one condition (let the stop of item 4a apply to every menu); it goes with the next build, together with the status bar that overlaps itself (item 4c).
2. **At 360 px the dynamic's own popup (pp p mp mf f ff) opens over the palettes' drawer,** and a tap beside it lands in the popup's margin: the drawer needs a tap higher up, or two. A user would tap again. Not changed.
3. **The published site, first visit, on the emulated tablet: 26 of 30.** The app was ready 41.3 s after the address was opened (17.6 s the second time, from Chrome's cache; 26.9 and 11.7 s from the local server). After the lyric, Back closed the open File menu for the app (one window left) but the menu stayed drawn on the screen; the two taps on the play button arrived as long presses ("press and hold at 400, 45: nothing there takes a right click"), so nothing played; then the page's WebGL context was lost and given back ("WebGL context lost: asked back from the browser", "restored", "Graphics device lost, cleaning up scenegraph"): the main window was white in one screenshot and drawn again in the next, by itself, as item 4d made it do, still with the stale menu over it, and File > Save did not reach its item. No page error, and the score was never lost. **The same flow run again at once passed 31 of 31,** playing and saving through Android's save screen. Item 4d saw the same pair (taps as long presses, the GPU process ending) in its first flow after a boot and took it for the emulator settling; here it came in the third flow, about a quarter of an hour after the boot, on the first visit to the site, while the 51 MB sound font was coming over the network. **The cause is not known,** and it was seen once. A menu left drawn after a lost context is a defect of the recovery that a tablet whose GPU process ends would show.
4. **A phone-sized Android (360×800 dp, the same system image).** Chrome says "Mobile" in its user agent and gives the page 360×696. The page is drawn at 1.5 with the touch bar; New score opens with the keyboard down, pans under a real finger to the instruments; a tap on the search field brings Gboard, which leaves 369 of the 696 px, the field and the first result above it, and "flu" typed filters the list to Flute; Back takes the keyboard down. Chrome's processes: 1.33 GB with the app open. The flow was not run to its end there (the script's places and Gboard's are a tablet's).
5. **The phone in WebKit** (the iPhone's size and user agent): the same 19 checks as in Chrome.

**What only a device in a hand would show.** Each with why it could not be seen here, what is already in place, and what would show it in a minute. [inference] marks what comes from how browsers are known to behave, not from a run; none of those was looked up again for this item.

*An iPad or an iPhone (Safari; every browser on iOS has Safari's engine):*

1. **Does sound start, and is it heard.** Safari lets audio start only in a user's gesture. The page starts it on the lifting of the finger and waits for a gesture that counts (items 2f4, 4c); the logic is unit tested and ran in WebKit, but that WebKit has no Web Audio, so no AudioContext was ever started in Safari's engine. Also not known: whether the audio engine, WebAssembly in an audio worklet, keeps up on an iPad's processor without crackling, and whether the ring/silent switch mutes it (Web Audio follows that switch on an iPhone [inference]). *Shows it:* open a score, tap play.
2. **The on-screen keyboard of iOS.** iOS brings the keyboard only for a focus made during the touch itself [inference]; Qt focuses its hidden `<input>` on the press, which may or may not count. If the keyboard comes, iOS may zoom the page into a field whose text is under 16 px [inference] (the page asks for no zoom, which iOS can ignore), and the page's move of the field above the keyboard (item 4d, by `visualViewport`) has only run on Android. *Shows it:* File > New, tap the title, type.
3. **Memory.** Safari ends a page at about 1.4 to 1.5 GB on an iPhone, more on an iPad (item 6, from WebKit's bug tracker). Measured elsewhere: the page's process 0.76 GB with a small score and 1.1 GB with 119 pages in desktop Chrome, 0.79 to 0.86 GB and 1.21 GB in Android's. A small score should fit anywhere; a large one on an iPhone or an older iPad may not, and when Safari ends the page it loads again and what was not saved is gone. *Shows it:* open a long score, play, edit for ten minutes.
4. **Opening and saving files.** Safari has no file pickers for a page to write through, so Save is a download (as in the WebKit runs) that iOS puts in Files after a question, each save a new file; whether the Open picker lets a `.mscz` be chosen at all (iOS does not know the type) is not known [inference]. *Shows it:* save, then open what was saved.
5. **Leaving the page by accident.** A swipe from the screen's left edge is Safari's Back, and the palettes' drawer button sits on that edge; Safari on iOS shows no "leave this page?" question [inference], and iOS has no Back button for the page to turn into Esc. A score not saved is lost. *Shows it:* drag from the left edge with a score open.
6. **The screen's edges.** The page is as high as Safari leaves it, with no allowance for the home indicator or the notch (no `safe-area-inset` anywhere in the page): the status bar and the touch bar's lower row may sit under the home indicator on an iPhone. *Shows it:* look at the bottom of the screen.
7. **Graphics taken away.** iOS drops the WebGL contexts of a tab left in the background more readily than Chrome [inference]. The recovery of item 4d ran in Chrome only (and see finding 3). *Shows it:* open a score, go to another app for a few minutes, come back.
8. **An iPad with a trackpad, a mouse or a Pencil that hovers.** The page gives the desktop's size and no touch bar to a pointer that is fine and hovers (item 4d). That is right for a trackpad. A Pencil that hovers (recent iPad Pro) or a Samsung S Pen may be counted the same way, and then a tablet used by finger and pen gets 30 px buttons and no touch bar. `?scale=1.5&touchbar=1` in the address forces the touch layout. *Shows it:* open the page with the pen near the screen.
9. **What Safari keeps.** Safari deletes what a site stored (settings, workspaces, the user's SoundFonts, the cached 51 MB sound font) after seven days without a visit [inference]; a page added to the home screen is spared.
10. **Speed.** How long an iPad takes to compile 86 MB of WebAssembly, and whether Safari keeps the compiled code between visits, is not known; the only times are a desktop's with the processor slowed (38.5 s first visit, 13 s second) and the emulator's (41.3 s and 17.6 s from the site, on this computer's processor).

*An Android tablet or phone in a hand:*

11. **Android ending the page** (memory, or the tab left in the background): the page loads again, and what was not saved is gone. The web has no autosave yet (item 2e3; done since 2026-11-11, "Autosave, kept between visits, and two fixes found by the prototype"). This is the one risk here that loses a user's work in ordinary use, and it does not need a device to fix.
12. **The keyboard as people have it:** Gboard in Portuguese, accents by a long press, swipe typing, voice, and Samsung's keyboard, which may not honour the request for no capitals and no correction. Only Gboard in English, key by key, was typed on.
13. **Opening a file by Android's picker** (the scores of the memory and graphics checks were handed to the page through DevTools), and a second Save onto the same file.
14. **Real fingers:** pinch with two fingers (emulated in Chrome in item 6, never by Android's input), the palm on the screen, a fingertip on a staff whose steps are a few pixels apart.
15. **Sound by ear:** latency, crackling on a slow processor, Bluetooth. The emulator ran with no audio output.
16. **On its side without full screen** the page is 488 px high on the tablet (Chrome's bars), and with three-button navigation less; the flow takes View > Full screen first. A swipe from the edge is Back under gesture navigation: it reaches the app as Esc (item 4d), and two in a row leave the page.
17. **A cheap tablet:** 3 GB of memory (the emulator had 3.9, with 1.5 free under a 119-page score), an ARM processor several times slower than this computer's, and graphics drivers that end the GPU process more often (finding 3 is what that looks like).
18. **Other browsers:** Samsung Internet and Firefox for Android were never opened. On the desktop too only Chrome was used, apart from the WebKit runs: Firefox and Safari on a Mac are untested.

*Any device:*

19. **The download over a real mobile network.** From the site to this computer the 23 MB of the app took 20.6 s (about 9 Mbit/s); the sound font is 51 MB more, on the first tap. On 4G only simulated (item 1e: 52 s for the font).
20. **A person.** See "What 'passes' does not say" above.

**If a tablet is ever at hand, ten minutes in this order** settle most of the list: open the site; tap File > New and make a score with a title (2, and on an iPad 6); tap play and listen (1, 15); pinch and scroll (14); save, close the tab, open the saved file (4, 13); leave the browser for five minutes with a score open and come back (7, 11); a long score, if one is there (3, 17). A paid service of real devices (BrowserStack and the like) covers 1 to 8 and 12 to 16 without owning anything; that needs the user's account and decision (item 4).

What is different, or not compared:

- **The real app has nothing to compare here.** The verdict is against the criterion written in item 4a, not against the real app.
- **The first run on the published site failed 4 of 30 and is not explained** (finding 3). It was not seen again in one more run; two runs are not a rate.
- **The 360 px phone:** the flow ran in desktop Chrome only; on the phone-sized Android only the start of it, by hand. The cut menus are not fixed.
- **The risks marked [inference] were not checked** against documentation or a device in this item.
- **Not run again for the verdict:** `android-check.mjs gpu`, and the other conferences of item 4e (`touch-check`, `touchbar-check`, `drawers-check`, the panels', `check-save`, the desktop flows of `keys/editor/`): the build is the one they passed on.

### Autosave, kept between visits, and two fixes found by the prototype (2026-11-11, part of item 2e3)

**Status: the real app's autosave works on the web and outlives the page: the same file at the same moments, the same question at the next visit, and the same score after Yes. Compared with the real app: the autosave it writes and the score saved after restoring it are identical to the real app's, file by file (only the thumbnail differs). With it, the two defects of the prototype that waited for a build are fixed: menus wider than a 360 px phone no longer lose their left edge (item 4f), and the status bar no longer draws the selection over itself on a narrow screen while the sound loads (item 4c).** Built twice by the first attempt at this item (`build-2e3a`, `build-2e3b`, both `docker exit 0`; the second with `PRECOMPRESS=0`), which stopped before its checks and its commit; this one read its work, ran everything on the second build, ran `precompress.mjs` alone, and committed.

**What the real app does [read in the tag, then run].** `ProjectAutoSaver` (`src/project/internal/projectautosaver.cpp`) runs a timer of Preferences > Save & publish ("Autosave every 5 minutes", `[project] autoSaveInterval` and `autoSaveEnabled` in `MuseScore4.ini`). When it fires and the open score has changes not autosaved yet, it writes the score as `<file>.autosave` next to its file, or, for a score with no file yet, as `new_project.mscz` in the app's data folder (a new score is written there at once when it is made). The file goes when the score is saved or closed. `SessionsManager` keeps the open scores in `session.json`; a normal quit empties it. If the app ends any other way, the next start (in its first window) asks "The previous session quit unexpectedly. Do you want to restore the session?" (`StartupScenario::restoreLastSession`): Yes opens each score of the session, and `ProjectActionsController::loadProject` reads the autosave in the file's place, under the file's path, unsaved; No removes the autosaves. Seen in the real app with the same notes as the web (`keys/editor/keys-web.txt`'s first steps on `real-wizard.mscz`, `[project] autoSaveInterval=1` for that run): the `.autosave` written next to the file within the minute, the app ended by force (`play-real.ps1 -kill`, new); started again with that `session.json` (`-sessionFrom`, new), the question with Yes and No (Yes highlighted, the order of Windows); Yes opened `*real-wizard` with the six notes; Ctrl+S saved it and removed the `.autosave`; Esc on the question answered No and removed it. On the next start after Yes a promotion window of MuseScore.com ("Behemoth") came over the score: the real app's online content, not in the web.

**What the web does [built, run].** The app is the real app's: the same `ProjectAutoSaver` and timer write the same file, but into the app's in-memory file system, which is gone with the page. So:

1. **The page keeps a copy** (`distr/keptautosave.js`, new, in IndexedDB: a score can be several MB, too much for `localStorage`). `WebApi` (`overlay/src/web/appjs/webapi.cpp`) looks for the app's own autosave file after each event that makes `ProjectAutoSaver` look at it (a save of any kind, a new path, a change of "needs save", another score), and gives the page the file when it was written again, or tells it when the app removed it. What is mirrored is the app's file, whatever wrote or removed it.
2. **At the next visit the page gives the file back** and the app asks the real app's question, with its texts (`WebApi::askToRestoreSession`). Yes: the file goes back where the app wrote it and the score is opened from its own path, so `loadProject` reads the autosave in its place, as on the desktop (`projectactionscontroller.cpp`: a path the app does not have, which the page opens from a kept handle, now goes to `loadProject` instead when an autosave of it is there). A score opened through the browser's picker saves to its own file again with Ctrl+S (the page asks the browser for permission to write during the click on Yes, the only moment it may). No: the copy is let go, as the desktop removes the autosave.
3. **Tabs.** A browser has tabs where the desktop has windows. Each tab keeps its autosave under its own id and holds a Web Lock named after it while it lives; an autosave whose lock nobody holds was left by a tab that is gone, and that is the one offered. A tab opened for File > New or a recent file asks nothing, as the desktop asks only in its first window. Without Web Locks (a page over plain http on a network address) every other tab's autosave counts as left behind.
4. **Also when the page is hidden or left** (`visibilitychange` to hidden, `pagehide`, and before the browser's "Leave site?"): the page asks the app to do at once what the timer would do (`WebApi::autoSaveNow`, the same checks and the same file). The desktop's autosave waits for its timer; a phone or a tablet ends a page in the background without warning, far more often than a desktop app is killed, and the timer alone would lose up to five minutes there (risk 11 of item 4f). Nothing is written when nothing changed since the last autosave, or when autosave is off in Preferences.

**Defect found and fixed on the way [built, run].** In the first build the question appeared and no answer did anything: the app opens its main page a moment after the page of the browser hears that it is loaded, and a page opened after a dialog takes the dialog's place in `InteractiveProvider`'s stack, so the answer was lost (`ASSERT FAILED: obj.objectId.isValid()` in `InteractiveProvider::onClose`). The desktop asks once its startup page is open (`StartupScenario::onStartupPageOpened`); the web now does the same, waiting for `musescore://notation` (100 ms on this computer).

**Checked [run].** `keys/autosave-check.mjs` (new), in Chrome at 1600×1000 with a mouse and on the iPad upright by touch, each part in one browser profile loaded again as a user would, with `autoSaveInterval=1` in the kept `MuseScore4.ini`: **38 of 38**. The timer writes `/mu/temp/real-wizard.mscz.autosave` 50 s after six notes, without a thumbnail; loaded again, the question, and Yes gives `real-wizard - Notavia` with the six notes and unsaved changes; Ctrl+S saves it and the copy goes; loaded again, no question. Hidden, the page autosaves at once, and only once with nothing new; No opens nothing and lets the copy go; File > Close with "Don't save" lets it go. File > New autosaves `new_project.mscz` at once; after Yes the score is "Untitled score" again, unsaved, and Ctrl+S asks where to save it. Two tabs: a living tab's autosave is not offered; once it is closed, the next tab gets it and only that one; a tab opened for File > New asks nothing and leaves it for later. A file opened through the picker (a real handle of the origin's private file system): after Yes, Ctrl+S writes the six notes into that file with no picker. Autosave off in the settings: nothing kept, by the timer (70 s) or by hiding. The iPad: the question inside the page, Yes by a tap. No page error anywhere.

**Against the real app [run].** The real app's `.autosave` after its timer and the web's kept copy, and the score each saved after Yes and Ctrl+S, compared with `compare.mjs --all` (`.cache/autosave-cmp`): the autosaves **identical in every file** (`score.mscx`, styles, `audiosettings.json`, `viewsettings.json`, none has a thumbnail); the saved scores identical but the thumbnail.

**The two fixes found by the prototype [built, run].**

1. **Menus at 360 px (item 4f).** `menuview.cpp`'s stop at the page's left edge, added in item 4a for submenus, now holds for every menu (web only, `#ifdef Q_OS_WASM`): a menu wider than the page starts at its left edge, and what does not fit is at the right, where the shortcuts are. `keys/tablet-check.mjs` checks on every device that no menu starts past the left edge (16 px is the window's own margin); its `phone360` edge note is updated.
2. **The status bar while the sound loads (item 4c).** On a narrow screen the sound's loading bar takes the room of the selection's description, and a text given no width is not elided: it was drawn in full over Workspace and Concert pitch. It is now clipped to its room (`NotationStatusBar.qml`, `clip: true`). `keys/statusbar-loading-check.mjs` (new) holds the sound font back so the loading bar stays, selects nothing and then everything: **3 of 3**, nothing changes right of the loading bar on the iPad and the Galaxy Tab upright, and on the desktop the description is still shown.

**Regressions [run], on the same build.** `keys/tablet-check.mjs` on all six devices **121 of 122**, with the new left-edge check passing on each (on the 360 px phone the File menu now starts at its margin, −12, and shows "New…" with its icon); the one failure was the iPhone's playback cursor ("0 → 0 blue pixels"), and the iPhone alone run again passed **20 of 20**. `touch-check.mjs` 22 of 22, `check-save.mjs` 33 of 33, `file-menu.mjs` 33 of 33 (Open recent after a reload goes through the changed path of `openProject`). The desktop flows `keys`, `palettes`, `texts` and `wizard` of `keys/editor/` give the real app's files (`compare.mjs --all`: `score.mscx` identical in three, the creation date only in `wizard`, as before; the thumbnail differs). `npm test`: 341 passed, 1 skipped (10 new, `tests/unit/keptAutoSave.test.ts`); `npm run test:e2e`: 32 passed. Not run again: the WebKit and Android emulator runs, the panels' and workspaces' checks.

What is different, or not compared:

- **The web asks only when an autosave was left.** The desktop asks whenever its session had a score open when it ended (even a saved one) and then reopens the file. On the web a tab closed with a saved score is an ordinary end, and reopening a file of an earlier visit needs the browser's permission; so a saved score is not offered, and the score of a closed tab is offered only when it had changes not saved.
- **Autosaving when the page is hidden or left is the web's own.** The real app has only the timer; the file and its rules are the same.
- **Tabs, not windows:** the restored scores come one per tab; a desktop session with several windows restores all of them in its first window.
- **Not compared:** the real app answering No by a click (Esc was used), its "Autosave every" unchecked, more than one score in a session, a part open in a tab, and the browser actually ending a page on a phone or tablet (simulated by loading the page again or closing the tab). Safari keeps IndexedDB under its seven-day rule (risk 9 of item 4f) and a private window drops it.

### The mouse wheel (zoom and scrolling), and the Undo and Redo buttons (2026-11-11, item 5g)

**Status: the mouse wheel now does on the web what it does in the real app on Windows: one notch with Ctrl zooms by 2^(1/6) (100 % → 112 % → 126 %), a third of a notch by a third of that (96 %), and one notch with no key scrolls by a tenth of the score's height (Shift: sideways). Before, one notch with Ctrl zoomed ten times (100 % → 1008 % → 1600 %, the maximum). The top row now ends with the real app's Undo and Redo buttons, at the right, as in the real app; the web had none.** One build (`build-wheel`, `docker exit 0`, `PRECOMPRESS=0`, then `precompress.mjs` alone).

**What the real app does [run, and read in the tag].** `NotationViewInputController::wheelEvent` (`src/notationscene/.../notationviewinputcontroller.cpp`): with a `pixelDelta`, the steps are pixels / 5 and the view moves by those pixels; without one, the steps are `angleDelta` / 120 and the view moves by `angleDelta` / 120 × max(2, height / 10). With Ctrl the zoom is multiplied by 2^(steps / 6) (Preferences > Canvas, "Mouse zoom precision", 6 by default); with Shift the view moves sideways. On Windows Qt gives only `angleDelta` (120 a notch), never `pixelDelta`; on Linux with X11 the code drops `pixelDelta` itself; a touchpad's pinch on Windows arrives as Ctrl+wheel (the code says so). Run in the real app on `real-keys.mscz`, the wheel turned by the system's own wheel message (`keys/play-real.ps1`, new step `wheel:`; `keys/editor/wheel-real.txt`): Ctrl + one notch up 100 → 112 %, again 126 %, down 112 %, 100 %; a notch with no key moved the score 81 physical pixels (65 logical at 125 %, a tenth of the 650-pixel view), and back up the same; Shift + a notch moved it 81 pixels sideways; Ctrl + a third of a notch down (−40) 96 %.

**Why the web differed [read in Qt's sources, run].** Qt for WebAssembly (`qwasmwindow.cpp`, `processWheel`) gives the browser's `deltaY`, negated, as both `pixelDelta` and `angleDelta`. Chrome on Windows says `deltaY` 100 for a notch (`keys/wheel-check.mjs events`, the system's wheel message to a plain page: 100 pixels, `deltaMode` 0, `wheelDeltaY` 120; a third of a notch, 33.3 and 40). So the app took 100 pixels, 20 steps: Ctrl + one notch zoomed 2^(20/6) = 10.08 times (seen: 100 → 1008 → 1600 → 159 → 16 %), and a notch with no key scrolled 100 pixels instead of a tenth of the view (about twice as far in a window like this one). With viewport emulation (Playwright's `viewport`), Chrome scales the deltas (125 and 149 at 125 %): the check runs without it, as a user's Chrome is.

**The fix [built, run].** In the overlay's `notationviewinputcontroller.cpp` (web only): a listener on the window, in the capture phase, keeps the wheel event that Qt is handling (Qt for WebAssembly delivers it synchronously), and `wheelEvent` takes `angleDelta` from its `wheelDeltaX/Y`, the system's units (120 a notch in Chrome on Windows), with no `pixelDelta`, as Qt on Windows gives them; the rest of the function is the tag's. If the browser gives no `wheelDelta`, a notch is taken as 100 pixels or 3 lines (Firefox). The event kept must be the one Qt gave (its `deltaY` against Qt's `angleDelta`), or nothing changes. On a Mac (`navigator.platform`), where the real app does use `pixelDelta`, nothing changes: not compared. `keys/wheel-check.mjs app` (new), in Chrome with a window, the wheel turned through the system (`keys/os-keys.ps1`, new token `wheel:`), what the app did read back from the page: **8 of 8**: the zoom 100 → 112 → 126 → 112 → 100 % and 96 % for a third of a notch, as in the real app; a notch scrolls 52 pixels for a 526-pixel view (a tenth), up the same, Shift sideways the same; the angle delta 120; Chrome's own page zoom untouched. The status bar shows 112 % after the first notch.

**The Undo and Redo buttons [read in the tag, run].** In the real app the top row (`NotationPage.qml`) has the main tabs at the left, the notation toolbar (Parts, Mixer) in the middle, and at the right the playback controls and then the Undo/redo toolbar (`UndoRedoToolBar.qml`, two 30-pixel buttons, grey when there is nothing to undo or redo; `closable: false`). The web's top row (`overlay/src/web/appshell/qml/Main.qml`, its own) had the playback controls but no Undo nor Redo button: undo was only in the Edit menu, Ctrl+Z, History and, on a touch screen, the touch bar. Now the same `UndoRedoToolBar` ends the row, at its right edge; on a narrow screen, where the row scrolls (item 2f3), it comes last, after the playback controls. With the same clicks in the real app and on the web (`keys/editor/undoredo-*`: on `real-keys.mscz` the Flute's second and third notes deleted, Undo clicked twice and Redo once on the buttons, saved) the saved files are the same (`compare.mjs`: `score.mscx` and the other files identical, the thumbnail differs; `tests/fixtures/editor/real-undoredo.mscz`). The buttons are grey on opening and lit after an edit, as in the real app.

**Regressions [run], on the same build.** `keys/tablet-check.mjs` on all six devices 121 of 122 at first: on the Galaxy Tab upright the top row, scrolled to its end, now ends with Undo and Redo and the play button was past the left edge (about 130 CSS pixels further left, the new buttons at 1.5); the steps now slide back 200 pixels and tap it at 155, and the Galaxy Tab alone passed **19 of 19** (the iPad and the phones reach it as before). `touch-check.mjs` 22 of 22, `touchbar-check.mjs` 16 of 16, `check-save.mjs` 33 of 33; the desktop flows `keys` and `palettes` of `keys/editor/` give the real app's files (`compare.mjs --all`: all identical but the thumbnail). `npm test`: 341 passed, 1 skipped; `npm run test:e2e`: 32 passed. Not run again: the WebKit and Android emulator runs, the panels' and workspaces' checks.

What is different, or not compared:

- **A touchpad's pinch and two-finger scrolling were not compared:** they need fingers on a touchpad, and nothing on this computer sends them. Chrome sends a pinch as Ctrl+wheel with `deltaY` = 100 × ln(scale) (Chromium's convention, from its source; not run here); the web now treats it as the real app treats a Ctrl+wheel on Windows, which is what Windows sends to the real app for a pinch, but how large Windows makes those deltas is not known here: a pinch may zoom less on the web than on the desktop, or more.
- **Not compared:** a Mac (the web keeps what Qt for WebAssembly gives there), Linux, Firefox and Safari, a mouse with a free-spinning or high-resolution wheel, Windows' "lines to scroll" set to something other than 3, and the other places that scroll with the wheel (palettes, lists, the Timeline, the piano keyboard), which go through Qt Quick, not through this function.
- **The layout of the top row** is still the web's own (Notation and Dev tabs at the left, the toolbars packed after them); only the Undo and Redo buttons moved to the right edge, where the real app has them.

### Redo on the touch bar, beside Undo (2026-11-11, item 5h)

**Status: the touch bar (item 2f5, touch screens only) now ends with Redo, beside Undo. Pressing it runs the real app's `redo`, as the bar's Undo runs `undo`. After undoing and redoing on the bar, the saved score is the same as the real app's after Ctrl+Z and Ctrl+Y.** This is an exception the user accepted on 2026-11-11, after item 5g. The real app has no touch bar at all. On a touch screen, the top row's Undo and Redo buttons (item 5g) can scroll out of sight, and the bar had Undo but no Redo. One build (`build-redo2`, `docker exit 0`, `PRECOMPRESS=0`, then `precompress.mjs` alone). A first build was stopped before the link to fold in a layout change.

**What the real app does [read in the tag].** `action://redo` (`applicationuiactions.cpp`, "Redo", icon `REDO`) dispatches `action://notation/redo`. Its shortcut is the standard key Redo (`<std>12</std>` in `shortcuts.xml`, `shortcuts_mac.xml` and `shortcuts_azerty.xml`), which Qt expands to Ctrl+Y and Ctrl+Shift+Z on Windows and to Command+Shift+Z on a Mac. The web expands it the same way, and both Ctrl+Y and Ctrl+Shift+Z already worked from a keyboard (`keys/scenarios.json`, `redo-ctrl-y` and `redo-ctrl-shift-z`).

**The change [built, run].** In `overlay/src/web/appshell/qml/WebTouchBar.qml`, a Redo key (icon `REDO`) sits after Undo. Like every key of the bar, it is the keyboard's key (`WebTouchBarModel::pressKey`): Ctrl+Shift+Z, the one binding of `redo` on every system (Qt's Control is Command on a Mac or an iPad). On one row the keys narrow so the longer row still fits: 32 units (48 px) on an iPad upright, where they were 35, and never below 30. On two rows (phones, the Android tablet upright), the second row (four arrows, Esc, Undo, Redo) is now as long as the first. To fit it without a third row or narrower keys, Esc is not wider there and the groups are 6 apart. The rows stay 12 apart, the keys keep their widths (31 units, 46 px, on an iPhone; 28, 42 px, on a 360-pixel phone) and the bar keeps its height.

**Compared with the real app [run].** `keys/editor/touchbar-redo-real.txt`, with `play-real.ps1` on `real-wizard.mscz`, ran from the real app's keyboard: the first rest, N, 5, C D E F G A B, Ctrl+Z, Ctrl+Z, Ctrl+Y, Esc, Ctrl+Z ×3, Ctrl+Y ×2, Up, Esc, Esc, saved (`tests/fixtures/editor/real-touchbar-redo.mscz`: C D E | F♯ G♯). The web did the same steps on the bar's keys. `keys/touchbar-check.mjs`, **22 of 22**:
- **Desktop with `?touchbar=1`, clicked with the mouse:** the app logged `Ctrl+Shift+Z` for each Redo.
- **iPhone emulated, by taps alone** (N and 5 from the note input bar).
- **Result:** both saved files are the real app's (`score.mscx` and the other files the same, thumbnail aside).
- **Earlier checks:** the item 2f5 flow and the text check still pass, and the iPad shows one row.

**Regressions [run], on the same build.** **`keys/tablet-check.mjs` on all six devices: 119 of 122.** The three failures were on the 360-pixel phone. A tap on Add > Text left its submenu closed, so no lyric was typed or saved. The bar's rows passed on that phone. Run alone, the 360-pixel phone passed **20 of 20**. The bar's places in the script moved for the new key, and the "bar on its rows" check now looks at Redo, the last key: one row, keys 44 px high, on both iPads and on the Galaxy Tab on its side; two rows on the Galaxy Tab upright and on both phones. Also passing: `touch-check.mjs` 22 of 22, `npm test` (341 passed, 1 skipped) and `npm run test:e2e` (32 passed).

What is different, or not compared:

- **The whole bar is the web's**, Redo included (accepted exception). On a desktop with a mouse, nothing changes.
- **Not compared:** a Mac or an iPad (Command+Shift+Z there, from the code only), Redo inside a text being edited, and WebKit and the Android emulator for this build.

### Edit > Preferences > Canvas: the effect of each option (2026-11-11, item 2e2, Canvas part)

**Status: every option of Preferences > Canvas does on the web what it does in the real app.** The dialog writes the real app's keys. With the same keys, the real app and the web open the same score at the same zoom, zoom by the same step, lay the pages out the same way, stop scrolling at the same place, and select from the same distance. No build and no change to the app or the page: the page is the real app's `CanvasPreferencesPage.qml` and `CanvasPreferencesModel`, and each option is read by the tag's own code (`NotationConfiguration`, `NotationSceneConfiguration`, `NotationViewInputController`). Only the check is new. General and Appearance, the rest of item 2e2, are not done yet.

**What the real app does [read in the tag].** The page has five options, kept under `[ui]` in `MuseScore4.ini`:
- **Default zoom:** a percentage (`canvas\zoomDefaultLevel`, 100) or a type (`canvas\zoomDefaultType`: 0 percentage, 1 page width, 2 whole page, 3 two pages), applied when a score opens.
- **Mouse zoom precision:** `canvas\zoomPrecisionMouse`, 6. A Ctrl+wheel notch zooms by 2^(1/precision).
- **Scroll pages:** horizontal or vertical (`canvas\scroll\verticalOrientation`). This sets where the pages go and what "two pages" means.
- **Limit scroll area to page borders:** `canvas\scroll\limitScrollArea`.
- **Proximity for selecting elements:** `canvas\misc\selectionProximity`, 2 px. A click hits what lies within half of it (`hitWidth`).

**How it was compared [run].** The score is `tests/fixtures/canvas/triumph.mscz`: the Triumph demo of MuseScore (`demos/Triumph.mscz` in the tag), three pages, saved by the real app 4.7.6 with `-o` so that it opens without the migration question.
- **Real app:** `keys/canvas-real.ps1` ran it ten times, maximized, each run with one option set in its `MuseScore4.ini` for that run only (`play-real.ps1 -ini`; the user's file was put back after each run). The wheel was turned by the system's own wheel message.
- **Web:** `keys/canvas-check.mjs` did the same, in Chrome at 1600×1000, one browser profile per case with the same lines in the kept `MuseScore4.ini`.
- **Reading the result:** both apps' screenshots are read the same way: where the pages are in the score's view, against the grey around them (188,193,204 in both), as fractions of the view, so that two windows of different sizes can be compared. On the web the zoom is read from what the app reports for each Ctrl+wheel turn (item 5g); in the real app, from its zoom field.

**Result: `keys/canvas-check.mjs` 33 of 33.**
- **The dialog:** Cancel writes nothing. OK writes `[ui] canvas\misc\selectionProximity=6`, `canvas\scroll\limitScrollArea=true`, `canvas\scroll\verticalOrientation=true`, `canvas\zoomDefaultLevel=150` and `canvas\zoomPrecisionMouse=3`, the lines the real app was given and read. "Page width" in the list writes `canvas\zoomDefaultType=1`.
- **Defaults:** 100 %. A Ctrl+wheel notch out gives 89 %, 12 notches 25 %, as in the real app. At 25 % the three pages sit side by side in one row in both. 60 notches down go past the last page, with grey under it from 0.249 of the view down in both.
- **Default zoom 150 and precision 3:** both open at 150 %, a notch out gives 119 % (2^(-1/3)), and back gives 150 %.
- **Vertical:** at 25 % the pages are one column, taller than a page, in both (the web's column 0.417–0.583 of the view's width, the real app's 0.374–0.570).
- **Limit scroll area:** 60 notches down stop with the page reaching the view's bottom, with no grey, in both. At 25 % the pages sit in the middle of the view: 0.500, 0.500 on the web and 0.500, 0.499 in the real app. Without the limit they stay where the zoom left them.
- **Page width, whole page, two pages:** the page fills the same share of the view in both apps:
  - page width: 0.972 of the view's width on the web, 0.973 in the real app;
  - whole page and two pages: 0.985 of the height on the web, 0.983 in the real app, with two pages side by side;
  - two pages with the vertical orientation: two pages one under the other, 0.997 and 0.998 of the height.
  
  The percentages differ (148 %, 70 % and 35 % on the web; 124 %, 51 % and 25 % in the real app), because the windows differ in size and in what 100 % is (below).
- **Proximity:** a click 8 logical pixels right of the first chord symbol's ink:
  - with 2 (the default), it selects nothing in either app;
  - with 20, it selects the chord symbol in both: blue, and in the real app's status bar "Chord symbol: Fma7#5; Measure: 1; Beat: 1".

No error in the page in any case.

What is different, or not compared:

- **What 100 % means in size [run, read in the tag].** The real app's 100 % is the paper's size on the screen. The scaling is the screen's physical dots per inch over the score's 1,200 (`NotationConfiguration::notationScaling`, `UiConfiguration::physicalDpi`, which takes `QScreen::physicalDotsPerInch`). On this computer's screen that is about 141 physical pixels an inch, so a Letter page is 1,202 physical pixels wide at 100 %.
  
  On the web the app gets 100 dots per inch from Qt for WebAssembly: a scaling of 1/12 at 100 %, a page of 850 CSS pixels, 1,060 physical pixels at this screen's 125 %. So the web's 100 % is about 88 % of the real app's here. A browser does not tell a page the screen's real size, so the web cannot do exactly what the real app does. Every percentage, step and ratio above is the same; only the size of "100 %" on the screen differs. Not changed.
- **Not compared:** the keyboard zoom's precision (`canvas\zoomPrecisionKeyboard`, not on the page), a default zoom typed outside 10–1600 (the field stops it), the vertical orientation with continuous view, the limit in continuous view, and touch (the pinch and a finger's drag scroll through other code, item 2f4).
- **The dialog's look:** the same page, with the web's known font difference (item 2e1).

### Edit > Preferences > Appearance: the effect of each option (2026-11-11, item 2e2, Appearance part)

**Status: the themes, high contrast, the accent color, the text size, the inverted score colors, the page's and the background's colors, "Follow system theme" and "Reset appearance to default" do on the web what they do in the real app.** Not done yet: the images (wallpapers) for the page and the background, and the list of typefaces (below). One build, with two fixes. General, the rest of item 2e2, is not done yet.

**What the real app does [read in the tag].** The page is `AppearancePreferencesPage.qml` with `AppearancePreferencesModel`. Its options are kept in `MuseScore4.ini`:
- the theme: `[ui] application\currentThemeCode`, one of `light`, `dark`, `high_contrast_white`, `high_contrast_black`. "Enable high-contrast" switches between the two pairs;
- "Follow system theme": `application\followSystemTheme`. While it is on, the theme follows the system's light or dark mode (`IPlatformTheme`);
- the accent color, and in high contrast the UI colors: the theme's values as JSON in `application\themes`;
- the typeface and the body text size: `theme\fontFamily`, `theme\fontSize` (12);
- the page: `[engraving] scoreColorInversion`, `[ui] canvas\onlyInvertInDarkTheme`, `canvas\foreground\useColor`, `canvas\foreground\color` (`#f9f9f9`), `canvas\foreground\wallpaper`;
- the background: `canvas\background\useColor`, one color per theme (`canvas\background\lightTheme_score_background_color`, `#BCC1CC`, and three more), `canvas\background\wallpaper`;
- "Reset appearance to default": the themes' values (`resetThemes`, not the theme chosen), the fonts, the background and the page, inversion included (`NotationConfiguration::resetForeground`).

**Two defects found and fixed [run, with a build].**
- **"Follow system theme" was missing on the web.** The real app on Windows offers it (`WindowsPlatformTheme` reads `AppsUseLightTheme` in the registry and watches it). The web target compiles `StubPlatformTheme`, which said the option is not available, so the page hid it. In a browser, the system's mode is the `prefers-color-scheme` media query: Chrome on Windows answers it from the same system setting, and its `change` event says when the system switches. The stub now answers from it on the web and listens to it while the option is on (`overlay/src/framework/ui/internal/platform/stub/stubplatformtheme.*`).
- **The color dialog opened behind Preferences.** A click on the page's or the background's color field opened "Select Color" out of sight, and Preferences no longer took clicks. Qt for WebAssembly puts a modal window just above its transient parent (`QWasmWindowStack`, `StayAboveTransientParent`). This dialog has no parent, and it got the main window as its transient parent, so it went under the Preferences dialog. It is now made the child of the window in front (the modal one, or the one with the focus) and raised, on the web only (`overlay/src/framework/ui/view/interactiveprovider.cpp`). The same dialog serves every color field of the app, such as the colors in Properties.

**How it was compared [run].** The score is `tests/fixtures/canvas/triumph.mscz` (item 2e2a).
- **Real app:** `keys/appearance-real.ps1` ran it maximized, one run per case, with the case's lines in its `MuseScore4.ini` for that run only. Each run took three screenshots: the score, Edit > Preferences > Appearance, and the page scrolled to its end. The lines for an accent color and for the colors are the ones the web's dialog wrote (`-extra`), so the real app was given the web's own file. The user's `MuseScore4.ini` was put back after each run.
- **Web:** `keys/appearance-check.mjs` (with `keys/appearance-dialog.mjs`) did the same in Chrome at 1600×1000, one browser profile per case.
- **Reading the result:** both apps' screenshots are read the same way: the most common color in eight places that are the same thing in both windows (the menu bar, the note input toolbar, the palettes panel, the grey around the pages, the page, the status bar, the dialog's OK button and its selected page), and the width of the widest palette name.

**Result: `keys/appearance-check.mjs` 38 of 38.** In every case below, the eight colors are the same in both apps, to the unit (one channel of one button differs by 1 in white high contrast):

| Case | Menu bar, toolbar, panel, status bar | Around the pages | Page | OK button |
|---|---|---|---|---|
| Light (default) | `#f5f5f6` | `#bcc1cc` | `#f9f9f9` | `#98c4ee` |
| Dark | `#2d2d30` | `#27272b` | `#f9f9f9` | `#2474c0` |
| High contrast, white | `#ffffff` | `#000000` | `#f9f9f9` | `#4ce4a4` (real `#4de4a4`) |
| High contrast, black | `#000000` | `#000000` | `#f9f9f9` | `#004f99` |
| Accent color, the first (red), chosen in the web's dialog | `#f5f5f6` | `#bcc1cc` | `#f9f9f9` | `#f3a7a7` |
| Inverted score colors | `#f5f5f6` | `#bcc1cc` | `#000000` | `#98c4ee` |
| Inverted, "only in dark theme", in the light theme | `#f5f5f6` | `#bcc1cc` | `#f9f9f9` | `#98c4ee` |
| Inverted, "only in dark theme", in the dark theme | `#2d2d30` | `#27272b` | `#000000` | `#2474c0` |
| Page `#ffe4b5` and background `#3c6e5a`, chosen in the web's color dialog | `#f5f5f6` | `#3c6e5a` | `#ffe4b5` | `#98c4ee` |
| Follow system theme, with the light theme chosen and the system dark | `#2d2d30` | `#27272b` | `#f9f9f9` | `#2474c0` |

- **The text size:** with 16 pt, the widest palette name is 1.37 times as wide on the web (92 → 126 px) and 1.38 times in the real app (107 → 148 px).
- **Follow system theme:** this computer's Windows is in dark mode (`AppsUseLightTheme=0`). The real app, with the light theme chosen and the option on, opens dark; the web does the same with Chrome saying the system is dark. On the web, when the system's mode then changes to light and back to dark while the app is open, the app follows each time (the menu bar `#2d2d30` → `#f5f5f6` → `#2d2d30`). The real app's live switch was not tried: it would have meant changing the user's Windows theme.
- **The dialog:** Dark shows at once, and Cancel puts the light theme back and writes nothing. OK writes `application\currentThemeCode=dark`, the theme's JSON with the second accent color (`#e1720b` in the dark theme), `scoreColorInversion=true` and `theme\fontSize=14`. "Follow system theme" writes `application\followSystemTheme=true`. In both color fields the color dialog opens in front of Preferences, and OK writes `canvas\foreground\color` and `canvas\background\lightTheme_score_background_color`, which the real app then shows.
- **Reset appearance to default,** from the dark theme, inverted colors and an accent color, then OK, writes the same as the real app: the theme stays dark, inversion off, and each theme's default accent (`light #70afea`, `dark #2093fe`, `high_contrast_white #00d87d`, `high_contrast_black #0071da`).
- No error in the page in any case. `keys/preferences.mjs` (item 2e1) still passes 8 of 8.

What is different, or not done:

- **Images for the page and the background [run, read in the tag].** On the web the folder button next to "Image" does nothing. `FilePickerModel::selectFile` asks for a file synchronously (`selectOpeningFileSync`), which the web does not support (`NOT_SUPPORTED`). A file picked through the browser would also land in the app's memory and be gone after a reload, while the real app keeps the image's path on the disk. Left for item 2e2b2: an asynchronous picker, and a place in the browser that keeps the image between visits (an image can be larger than what `localStorage` holds). **Done in item 2e2b2 (next section).**
- **The typefaces [run].** The real app lists the fonts installed in Windows, with Segoe UI as the default. The web lists the fonts Qt for WebAssembly has, which are the ones the app brings (Bravura, Campania, DejaVu Sans, Edwin, FreeSans, Leland, MScore and others), with DejaVu Sans as the default. A page can only see the computer's fonts through Chrome's Local Font Access API, which asks the user for permission. **The user decided on 2026-11-11 to keep this as an exception:** the web lists only the fonts the app brings.
- **Not compared:** the high-contrast UI colors (text, border) chosen in the color dialog, the live switch of the real app's theme with the system's, and touch.

### Edit > Preferences > Appearance: the images of the page and of the background (2026-11-11, item 2e2b2)

**Status: an image for the page and one for the background are picked by the folder button, drawn as in the real app, and kept between visits.** One build. The list of typefaces stays an exception (the user's decision of 2026-11-11, above).

**What the real app does [read in the tag, run].** Next to "Image" (Page and Background) is a `FilePicker`: a path field and a folder button. The button calls `FilePickerModel::selectFile`, which opens the system's dialog synchronously (`IInteractive::selectOpeningFileSync`) with the field's filter, `Images (*.jpg *.jpeg *.png *.bmp *.tif *.tiff)` and `All (*)`, in the app's wallpapers folder (`wallpapersDefaultDirPath()`, `C:\Program Files\MuseScore 4\wallpapers`, with `background1.png` and `paper1.png` to `paper7.png`). On this computer the dialog is titled "Choose notepaper" for the page and "Choose background wallpaper" for the background. The path picked goes to `[ui] canvas\foreground\wallpaper` or `canvas\background\wallpaper` (with `useColor=false` once "Image" is chosen), as a path with forward slashes (`C:/Users/…/page-stripes.png`). The image is read with `QPixmap(path)` (`NotationConfiguration::foregroundWallpaper`, `backgroundWallpaper`) and tiled: on the page in the score's own units (`NotationPainting::paintPageSheet`, `drawTiledPixmap(pageRect, …)`: one pixel of the image is 1/1200 inch of paper, so it scales with the zoom), and on the background in the view's logical pixels, moving with the score (`AbstractNotationPaintView::paintBackground`). With "Image" and no file, the page is white and the background keeps its color.

**What the web does now [run, with a build].**
- `FilePickerModel::selectFile` asks the asynchronous `selectOpeningFile` on the web, returns nothing at once and gives the file later as a new signal, `fileSelected`, which `FilePicker.qml` takes as the desktop takes the function's result (`overlay/src/framework/uicomponents/qml/Muse/UiComponents/filepickermodel.*`, `FilePicker.qml`). Every file field of the app goes this way now, not only these two.
- `WebInteractive::selectOpeningFile` gives the page the field's filter. File > Open (its filter names `*.mscz`) goes on as before; any other file is picked with the browser's picker and does not remove the score opened before, nor is it removed by the next File > Open (until now the previous pick was always removed).
- The page (`site/index.html`, `distr/keptpicks.js`) asks Chrome's `showOpenFilePicker` with the filter as one group, "Images" with the six suffixes, keeps the browser's "All files" (the real dialog's `All (*)`), and starts in Pictures; without it (Firefox, Safari), a file input with the suffixes. The file goes to `/files/data/picked/<id>/<its name>` in the app's file system, and a copy to IndexedDB (database `kept-picked-files`). Before the next start the copy is written back to the same path, so the path kept in `MuseScore4.ini` (item 1f) finds it again, as the real app finds its file on the disk. A copy the settings no longer name (another image, Cancel, "Reset appearance to default") is let go at a later start once it is a day old (another tab may have just picked it).

**How it was compared [run].**
- **Real app:** `keys/wallpaper-real.ps1`, maximized, on `tests/fixtures/canvas/triumph.mscz`, with the user's settings put back after each run. `dialog`: Image and the folder button for the page, a test image typed into the Windows dialog, the same for the background, OK. `stripes` and `paper`: the same images given in `MuseScore4.ini` for that run only (`paper`: the app's own `paper5.png` and `background1.png`).
- **Web:** `keys/wallpaper-check.mjs` in Chrome at 1600×1000, one browser profile per case, picking the same files with the folder buttons, then OK, then the page loaded again in the same profile.
- **Test images:** `tests/fixtures/wallpapers/page-stripes.png` and `background-stripes.png` (`keys/make-wallpapers.mjs`), 64×16 with four vertical stripes of 16 px each, so a strip of the screen across many tiles has the mean of the four colors, and the width of a stripe on the screen says how large one pixel of the image is drawn.
- **Reading the result:** both apps' screenshots are read the same way: the mean color of a strip of the page's top margin and of a strip of the background above the pages, and, for the test image, the width and order of the stripes in that background strip.

**Result: `keys/wallpaper-check.mjs` 21 of 21.**

| | Page (mean) | Background (mean) | A stripe of the background |
|---|---|---|---|
| Test images, web (picked in the dialog) | `#e0e0d4` | `#585844` | 16 logical px, order 1-2-3-0 |
| Test images, real app (picked in its dialog) | `#e0e0d4` | `#575844` | 16 logical px (20 physical at 125 %), order 1-2-3-0 |
| Test images, real app (from `MuseScore4.ini`) | `#e0e0d4` | `#575844` | the same |
| `paper5.png` and `background1.png`, web | `#eceddb` | `#5a5a5a` | |
| `paper5.png` and `background1.png`, real app | `#eceddb` | `#5a5a5a` | |

- The page's mean is the test image's mean (`#e0e0d4`), and the background shows the image at one image pixel per logical pixel, in both apps.
- **The picker:** the folder button asks Chrome's picker with `{ types: [{ description: "Images", accept: { "image/*": [".jpg", ".jpeg", ".png", ".bmp", ".tif", ".tiff"] } }], excludeAcceptAllOption: false, startIn: "pictures" }`; the file input, with `.jpg,.jpeg,.png,.bmp,.tif,.tiff`. Cancel in the picker leaves the field empty and writes no path.
- **OK** writes the real app's keys: `canvas\foreground\useColor=false`, `canvas\foreground\wallpaper=/files/data/picked/<id>/page-stripes.png`, and the same for the background. The real app wrote `useColor=false` and `C:/Users/…/tests/fixtures/wallpapers/page-stripes.png`.
- **The next visit:** the two images are put back before the app starts ("[js] picked files put back: …"), and the page and the background look the same as before the reload.
- No error in the page. Regression on the new build: `npm test` (353 passed), `file-menu.mjs` 33 of 33 (File > Open, Open recent), `check-save.mjs` 33 of 33, `preferences.mjs` 8 of 8. The app was built once (`MEM_LIMIT=3g MEM_SWAP_LIMIT=10g JOBS=2`, `memory-guard.ps1` at 500 MB, `docker exit 0`).

What is different, or not done:

- **The app's own eight images are not offered [run].** The real dialog opens in the app's wallpapers folder, where `background1.png` and `paper1.png` to `paper7.png` are one click away. A browser's picker shows only the computer's folders: the web's starts in Pictures, and the user can pick these images only if they have them as files. Offering them would need something the real app does not have (the images on the site and a list of them on the page). A point for the user ("Exceções a confirmar" in `docs/PARIDADE.md`).
- **The dialog's title [run].** The real dialog says "Choose notepaper" or "Choose background wallpaper"; a browser's picker takes no title.
- **The path shown [run].** The field shows the web's own path (`/files/data/picked/<id>/paper5.png`), not a path of the computer: a page can't know where the file was.
- **A copy, not the file.** The real app reads the file again at each start, so a change to the file on the disk shows at the next start; the web keeps the copy made when the file was picked.
- **Not compared:** touch, Firefox and Safari (the file input), an image larger than a few hundred KB, and the other file fields that now go the same way (Score's default style files, Import's style file), whose effect belongs to item 2e3.

### Edit > Preferences > General: Program start (2026-11-11, item 2e2c, first part)

**Status: the four Program start choices now do on the web what they do in the real app, with the difference that the web has no Home page.** One build. The welcome screen, "Check for language updates" and the automatic update check wait for the user (below, and "Exceções a confirmar" in `docs/PARIDADE.md`).

**What the real app does [read in the tag, run].** `appshell/internal/startupscenario.cpp`: once its startup page is open, the app does what `[application] startup\modeStart` says. 0, Start empty (the default): the Home page. 1, Continue last session: the action `continue-last-session`, which opens the most recent file of File > Open recent (`ProjectActionsController::continueLastSession`), or the Home page when the list is empty. 2, Start with new score: the Home page, then File > New (the New score dialog over it). 3, Start with score: the file of `startup\startScore`, by default the app's own `templates/My_First_Score.mscx`. A file on the command line, and a session to restore after a crash ("The previous session quit unexpectedly"), come before the setting. The field next to "Start with score" is a `FilePicker` with the filter `MuseScore file (*.mscz)`, `All (*)`; the path picked is written with forward slashes.

**What the web did.** The web target's own `StartupScenario` (`src/web/appshell/internal/startupscenario.cpp` in the tag) opened the score page and nothing else: the setting was written and never read. And the folder button next to "Start with score" was taken for File > Open (its filter names `*.mscz`): with a score open it opened a new tab; without one, the page took the picked file for the open score.

**What the web does now [run, with a build].**
- `overlay/src/web/appshell/internal/startupscenario.*`: after the score page opens, the same switch as the desktop: Start with new score runs `file-new`, Continue last session runs `continue-last-session`, Start with score runs `file-open` with `startup\startScore`; Start empty does nothing (the empty score page, where the real app has its Home page, item 2i). When the page starts the app for something of its own (a new tab for File > New or for a recent file, or an autosave to restore, item 2e3), it says so (`NOTAVIA_PAGE_STARTUP=new|open|restore`, `site/index.html`) and the setting is left alone, as the desktop's command line and Recovery come first. The app logs "[startup] mode: <n>".
- The file of "Start with score": `WebInteractive::selectOpeningFile` and the page (`distr/keptpicks.js`) now tell File > Open's filter by the other formats it offers (`*.mxl`); a filter that asks for `*.mscz` only is the field's. The page then asks Chrome's picker with the field's filter (`{ types: [{ description: "MuseScore file", accept: { "application/octet-stream": [".mscz"] } }], excludeAcceptAllOption: false, id: "open-score", startIn: "documents" }`), opens nothing, and keeps a handle to the file itself in IndexedDB, as for Open recent (`distr/keptscores.js`, now with a `field` mark: kept whether or not Open recent lists it, until another file is chosen for the field). The app is given `/mu/files/<id>/<name>`, which goes into `startup\startScore`. At a later start the app asks the page for that path, and the page reads the file as it is then (the browser may ask first: then the page's "Open <name>" button, as for a recent file in a new tab). Without Chrome's pickers (Firefox, Safari), a copy is kept, as for the images of item 2e2b2.

**How it was compared [run].**
- **Real app:** `keys/general-real.ps1`, one run per case with the case's lines in `MuseScore4.ini` and, for Continue last session, `recent_files.json` (`play-real.ps1` has a new `-recentFiles`), started with no file, on a copy of `tests/fixtures/canvas/triumph.mscz`; the welcome screen off (`welcomeDialogLastShownVersion=99.0.0`).
- **Web:** `keys/general-check.mjs`, Chrome at 1600×1000, one persistent profile per case, the next visit being the page loaded again; Chrome's picker stood in for by one that records its options and answers with a file of the page's private file system (OPFS), whose handle IndexedDB keeps like one of the computer.

**Result: `keys/general-check.mjs` 32 of 32.**

| Program start | Real app | Web |
|---|---|---|
| Start empty | Home page | the empty score page, no dialog |
| Continue last session, triumph most recent | triumph opens | triumph opens (and, when the browser asks first, the page's "Open triumph.mscz" button, then triumph) |
| Continue last session, Open recent empty | Home page | the empty score page, no error |
| Start with new score | Home page and the New score dialog | the empty score page and the New score dialog; Cancel closes it |
| Start with score, triumph picked | triumph opens | triumph opens, at the next visit, from the file picked in Preferences (OK wrote `modeStart=3` and `startScore=/mu/files/<id>/triumph.mscz`; nothing opened at the pick) |
| Start with score, the default path | My_First_Score.mscx opens (Title, Composer, 16 empty measures) | "Could not open My_First_Score.mscx" in the page's bar: **the web has none of the app's templates** |

- In the real app the New score dialog opened on "Create from template", the tab the user's own settings keep (`[project] preferredScoreCreationMode=1`); the web's settings don't have that line.
- **Found on the way: the web has no templates.** New score > Create from template is empty on the web ("No results found" in Category and Template; the log says `TemplatesRepository::readTemplates` failed), where the real app has 41 templates in eight categories, and `My_First_Score.mscx` is one of them. A new item (2j in `docs/PARIDADE.md`).
- **The welcome screen [run].** With "Show welcome screen when MuseScore Studio launches" on, the real app did not show it on this computer, neither after 5 nor after 20 seconds (it waits for its update checks, `StartupScenario::showStartupDialogsIfNeed`, and wrote no `welcomeDialogLastShownVersion`). Its content is five pages that advertise MuseSounds Pro, MuseScore.com, MuseHub and MuseScore's videos (`welcomedialogmodel.cpp`); the web has no such dialog. A point for the user.
- **The page itself:** the same sections in the same order. On the web "Automatic update check" has no check box (`isAppUpdatable()` is false: no updater) and no "privacy policy" link; the real app has the check box, ticked.
- No error in the page. Regression on the new build: `npm test` (357 passed), `file-menu.mjs` 33 of 33 (File > Open, Open recent), `preferences.mjs` 8 of 8, `check-save.mjs` 33 of 33, `wallpaper-check.mjs picker dialog` 10 of 10 (the image fields, whose filter is told apart from File > Open's in a new way) and `autosave-check.mjs` 38 of 38 (the page now tells the app when it restores an autosave). The app was built once (`MEM_LIMIT=3g MEM_SWAP_LIMIT=9g JOBS=2`, `memory-guard.ps1` at 900 MB, `docker exit 0`).

What is different, or not done:

- **No Home page [run]:** Start empty, Start with new score and Continue last session with no recent file show the empty score page where the real app shows Home (item 2i).
- **The browser may ask before a kept file is read again [run, with a stand-in].** Chrome asks, on a later visit, before a page reads a file it kept a handle to, and asks only during a click: Continue last session and Start with score then show the page's "Open <name>" button instead of opening at once (unless the user allowed the site "on every visit"). Not seen with Chrome's real prompt (the test stands in for it).
- **The path shown** in the field is the web's own (`/mu/files/<id>/triumph.mscz`), as for the images of item 2e2b2.
- **Not compared:** the picker's real dialog (stood in for), Firefox and Safari (the kept copy), touch, and "Check for language updates" (it does nothing on the web: no network in the app).

### Edit > Preferences > General: the welcome screen, "Check for language updates" and the update check hidden (2026-11-11, item 2e2c, second part)

**Status: hidden on the web, as the user decided on 2026-11-11 (accepted exceptions, "Exceções a confirmar" in `docs/PARIDADE.md`); the rest of the page is the real app's, in the same places.** One build.

**What the real app has [read in the tag, run in item 2e2c1].** `preferences/qml/MuseScore/Preferences/GeneralPreferencesPage.qml`: Language (the list and "Check for language updates", which downloads newer translations from musescore.org), a line, Program start, a line, Welcome screen ("Show welcome screen when MuseScore Studio launches"), a line, Automatic update check (a check box, ticked, and a text with a "privacy policy" link). On the web the welcome screen box did nothing (there is no welcome dialog), the language button did nothing (no network in the app), and the update section showed only its text (no updater: `isAppUpdatable()` is false).

**What the web does now [run, with a build].** Two files of the tag, copied into `overlay/src/preferences/qml/MuseScore/Preferences/` with the parts commented out and marked "parity overlay (item 2e2c2)":
- `GeneralPreferencesPage.qml`: the Welcome screen section and the Automatic update check section, each with the line before it. The page ends with Program start.
- `internal/LanguagesSection.qml`: the "Check for language updates" button (and its progress, `setUpdateProgress`, now empty). The row keeps the height it has with the button, `Math.max(dropdown.height, ui.theme.defaultButtonSize)`: the button is `defaultButtonSize` high (the body font's height plus 8, at least 30), taller than the 30 px list when the font is large, so without this the sections below would move up with a large font.
- Nothing else changes: the model (`GeneralPreferencesModel`), the settings and their defaults are the tag's. The two settings stay where they are in `MuseScore4.ini` (`[application] welcomeDialogShowOnStartup`, `checkForUpdate`), unread on the web as before.

**How it was compared [run].** `keys/general-hidden-check.mjs`, Chrome at 1600×1000, one fresh profile per case, run once on the build before the change (`BASELINE=1`), whose page is the real app's QML (the order and the spacing of `.cache/general-real/dialog/02-general.png`, the real app's page from item 2e2c1), then on the new build against it: the rows drawn in the page's content area, found from the screenshots, at the same heights up to the end of Program start; nothing drawn below; the language list pixel for pixel the same, and nothing right of it, where the button was; and the `MuseScore4.ini` kept after OK and after Cancel the same as with the page before. Cases: the default page, the same page with `theme\fontSize=16`, the two hidden settings given in `MuseScore4.ini` (welcome screen off, update check on), and Continue last session clicked and OK.

**Result: `keys/general-hidden-check.mjs` 31 of 31.**

- In the four cases, the rows drawn now are the first 8 rows of before, at the same heights (Language title 252–264, list 282–312, line 336, Program start title 363–375, its four rows down to 526; with the 16 pt font, 253–269, 287–317, … down to 536): the same order and the same spacing, also where the button is taller than the list. Below Program start nothing is drawn (7 rows gone, 8 with the 16 pt font: the two lines, the two titles, the box and the text). Right of the language list, where the button was (6056 drawn pixels, 7736 with the 16 pt font), nothing.
- The language list and everything from it to the end of Program start are the same pixels as before, within 2 per channel: two runs of the page gave ±1 in one channel on 1 to 6 anti-aliased pixels of the text, and nothing more.
- `MuseScore4.ini`, kept by the page: the same as with the page before after OK and after Cancel (nothing written when nothing changed), after OK with the 16 pt font, after OK with the two hidden settings given (`welcomeDialogShowOnStartup=false`, `checkForUpdate=true`, still there as given) and after Continue last session and OK (`startup\modeStart=1`, the real app's key).
- No error in the page. Regression on the new build: `keys/general-check.mjs` 32 of 32 (Program start), `keys/preferences.mjs` 8 of 8, `npm test` 357 passed (1 skipped) and `npm run test:e2e` 32 passed. The app was built once (`JOBS=4 PRECOMPRESS=0`, `docker exit 0`; the `precompress.mjs` ran by itself after).

What is different, or not done:

- **The three are not on the web at all [run]:** an accepted exception. A user who had changed them in the real app and brought the same `MuseScore4.ini` keeps the lines; the web neither shows nor uses them.
- **The real app was not run again in this item:** the comparison is with the web's page before the change, which is the tag's QML; the real app's own screenshot of the page (item 2e2c1) shows the same order of sections. On the web the font is the web's (DejaVu Sans, item 2e2b2), so the heights are the web's, not the real app's pixels.
- **Not compared:** the other languages (a longer word for the list or the title changes nothing here: the button was right of the list) and touch (the same QML, scaled).

### Edit > Preferences > Note input and Percussion: the effect of each option (2026-11-11, item 2e3b)

**Status: the options of Note input that change what is entered or drawn, and the three of Percussion, do on the web what they do in the real app, with the same settings.** No build and no change to the app or the page: the pages, the models and the code that reads each option are the tag's, and they were in the build already. What was missing was the comparison.

**What each option is and where it is read [read in the tag].** Settings, `[section] key` as `MuseScore4.ini` has them:
- **Default input mode** (`[score] defaultInputMethod`, `BY_NOTE_NAME` or `BY_DURATION`): read by `NotationActionController::startNoteInput` and `toggleNoteInput`, that is the toolbar's pen ("note-input") and a duration or a note name typed on a selected rest or note. **N is not it:** N is `note-input-by-note-name` in `shortcuts.xml`, always by note name. A first real run with N showed no change, which is how this was found.
- **Apply accidentals, augmentation dots, and articulations** (`[score] addAccidentalDotsArticulationsToNextNoteEntered`, default true): `NotationActionController::padNote`, `toggleAccidental`, `toggleArticulation` and `NotationNoteInput::updateInputState`; false puts them on the note just entered.
- **Input by duration mode cursor** (`[ui] canvas\useNoteInputCursorInInputByDuration`, default false, "Above staff"): `AbstractNotationPaintView::paint` draws the ruler above the staff in input by duration, or the usual cursor when true.
- **Voice assignment** (`[score] dynamicsApplyToAllVoices`, default true): `EngravingItem::setInitialTrackAndVoiceAssignment`; false writes `<voiceAssignment>currentVoiceOnly</voiceAssignment>` on the dynamic.
- **Never autofill fretboard diagrams** (`[score] fretboardDiagramsAutoUpdate`, default true): `Harmony::setProperty(TEXT)`.
- **Color notes outside of usable pitch range** (`[score] note\warnPitchRange`, default true) and **Color guitar bends…** (`[score] note\warnGuitarBends`): read when the notes are drawn.
- **Percussion** (`[ui] percussionPanelAutoShowMode` 0, 1 or 2, `autoClosePercussionPanel`, `useNewPercussionPanel`): the desktop's `NotationPageModel` opens and closes the panels; on the web its copy in `WebPanelsModel` since item 2f7c.

**What the real app does, and the web [run].** `keys/noteinput-real.ps1` (the real app, maximized, one run per case with the option in its `MuseScore4.ini` for that run only, `-workspaces empty`, the score saved with Ctrl+S) and `keys/noteinput-check.mjs` (Chrome at 1600×1000, one profile per case with the same lines in the kept `MuseScore4.ini`, the same keys, the saved score compared with the real app's file by file, as `compare.mjs`, and both apps' screenshots read the same way). Scores: `tests/fixtures/editor/real-wizard.mscz` (the Flute's first rest selected) and `tests/fixtures/playback/drums.mscz` (the first bass drum note).

- **The dialog:** each option changed in the web's Note input and Percussion pages and OK writes the keys and values given to the real app above (`BY_DURATION`, `false`, `canvas\useNoteInputCursorInInputByDuration=true`, `note\warnPitchRange=false`, `fretboardDiagramsAutoUpdate=false`, `percussionPanelAutoShowMode=1`, `autoClosePercussionPanel=false`, `useNewPercussionPanel=false`); Cancel writes nothing.
- **Dots and articulations (`notes`, `notesprev`):** N, 5, C . D Shift+S E F, Esc, Ctrl+D, f. By default the dot and the staccato go to the next note entered (C, D dotted, a staccato on E…); with the option false, to the previous one (C dotted, the staccato on D). With "only the voice they are applied to", the dynamic gets `<voiceAssignment>currentVoiceOnly</voiceAssignment>`. Both scores saved by the web are the real app's, but the thumbnail.
- **Input by duration (`durationname`, `duration`, `durationcursor`):** 5 5 4 D 6 typed on the selected rest. By note name, the durations only change the rest and D is an eighth; by duration, the input starts with the rest's duration and the notes go in at the cursor's pitch (a half note D and a quarter rest at the end). The three scores saved by the web are the real app's. In input by duration the ruler is drawn above the staff (blue above the staff: web 116 pixels, real app 235, at its 125 % screen), and with "On staff" the usual cursor instead (0 and 0).
- **Out of range (`range`, `rangeoff`):** a C two octaves over the flute's range is dark yellow in both (web 39 yellow pixels, real app 85) and black with the option off (0 and 0).
- **Percussion (`perc*`), after a drum note selected, N, Esc (note input ends, the note stays selected), Esc (nothing selected):** P is the Percussion panel open, D the old Drumset tools, - neither; on the web from the kept workspace's bottom tabs (item 2f7c) and the strip above the status bar, in the real app from the pads' blue (151,196,237) and the same strip. Default: P P P -. "When inputting notation…": - P - -. Never: - - - -. "Close the panel automatically" off: P P P P. The legacy panel: - D - -, never the new one. The same in both apps in the five cases.

**Result: `keys/noteinput-check.mjs` 32 of 32.** No page error. `npm test` 357 passed (1 skipped) and `npm run test:e2e` 32 passed. The real app ran 16 times; two runs were stopped or spoiled by a window of the user's coming to the front (play-real.ps1 stops with "ABORTED", or a screenshot shows the other window) and were run again. Its `MuseScore4.ini`, recent files, session and workspaces were put back after each run.

What is different, or not compared:

- **Note preview (the sounds while editing) [not compared]:** "Hear playback when adding, editing, and selecting notes", the playback duration, "Play chord when editing", "Play chord symbols…", "Play when setting pitch (input by duration mode only)" and "Play preview notes with score dynamics". They gate the same code that plays a note while editing on the web (item 1b), but the real app's sound can't be recorded here (Kaspersky's microphone prompt). Item 2e3c, done since: see the next section.
- **MIDI devices [not done]:** the web has no MIDI input (the MIDI module is off, item 2e4), yet the page shows "Enable MIDI input" switched on and the MIDI preview boxes enabled, as the real app with a MIDI device. They belong with item 2e4.
- **Not compared:** the fretboard diagrams' autofill (its key was checked, not its effect: it needs a fretboard diagram with a chord symbol), the guitar bends' color, the accidentals' half of "Apply accidentals…" (no default key toggles a sharp; the dots and articulations are the same code path), the toolbar's pen with input by duration, and touch.

### Edit > Preferences > Note input > Note preview: the sound while editing (2026-11-11, item 2e3c)

**Status: the six options of Note preview do on the web what the tag's code says, note by note, and the dialog is the real app's.** No build and no change to the app or the page: the section, its model and the code that reads each option are the tag's and were in the build already. What was missing was the check. **The real app's sound was not compared:** recording it makes Kaspersky ask for the microphone, which only the user may answer (as in item 1b). So the effect is checked on the web against the tag's code, by what the app sends to the audio engine, and by the web's own sound; the dialog is compared with the real app.

**What each option is and where it is read [read in the tag].** Settings as `MuseScore4.ini` has them; the defaults in brackets:
- **Hear playback when adding, editing, and selecting notes** (`[score] note\playOnClick`, true): `PlaybackController::playElements` returns at once when false. Every sound while editing goes through it: a click on a note, a note entered, the arrows, a chord symbol, the preview in input by duration.
- **Playback duration** (`[score] note\defaultPlayDuration`, 500 ms): the length given to `triggerEventsForItems` when the caller gives none (all of the above). The field takes 0 to 999 (`IncrementalPropertyControl`'s `maxValue`); a larger value only through the file.
- **Play chord when editing** (`[score] chord\playOnAddNote`, true): `playElements` drops a `Chord`. What is played as a chord is the tag's choice per action: a note entered (`seekAndPlaySelectedElement`, the note's `elementBase()` is its chord), ← and → (`NotationActionController::move`, `playChord = true`), Ctrl+Home and others; a click on a note, ↑ and ↓ play the note. So with it off, entering notes and ← → are silent, and a click or ↑ still sounds.
- **Play chord symbols and Nashville numbers** (`[score] harmony\play\onedit`, true): `playElements` drops a `Harmony`. A chord symbol plays when its edit ends (`PlaybackController`'s `textEditingEnded` handler) and when Space, Tab or the arrows move from it to the next one (`navigateToTextElement…`): Space after typing one sends it twice.
- **Play when setting pitch (input by duration mode only)** (`[application] playback\playPreviewNotesInInputByDuration`, true): `NotationActionController::handleNoteAction` and `moveInputNotes`, a letter or ↑ ↓ in input by duration, which set the pitch without entering a note.
- **Play preview notes with score dynamics** (`[application] playback\playPreviewNotesWithScoreDynamics`, true): `PlaybackModel::triggerEventsForItems` takes the dynamic in force there (`appliableDynamicLevel`) and sends it with the notes; false, every note goes at the "Natural" level (5000, mf is 5250).
- All six are greyed out with the first off; the page then shows "Play chord when editing" and "Play chord symbols…" unchecked (`NoteInputPreferencesPage.qml`: `playNotesWhenEditing ? … : false`), and the two MIDI boxes below too (item 2e4).

**What the web sends [run].** Every note played while editing is one message on the audio RPC, a `PlaybackDataOffStream` stream message (`webrpcchannel.cpp`: the stream's name 102, its id and the payload, `RpcPacker::pack(events, dynamics, flushSound)`). New: `installRpcTrace(context, { keepStreams: [102] })` keeps those messages whole, and `tools/engine-probe/decode-offstream.mjs` reads them following `rpcpacker.h` (a struct is its fields one after another; containers and optionals have a header): each note's nominal and actual duration in µs, its pitch level (C5, MIDI 72, is 3000: level / 50 + 12, `mpetypes.h`) and its dynamic level, and the dynamics map. `keys/notepreview-check.mjs` (Chrome at 1600×1000, one profile per case with the option in the kept `MuseScore4.ini`) records them and the page's sound for each step, on `real-wizard.mscz`: a pp put under the Flute's first rest (Ctrl+D), then N 5 C (C5), Shift+E (E5 added), D, E, Esc, ←, ↑ (D♯5), Ctrl+K "G7" Space, Esc, a click on E5; and in input by duration, 5, D, ↑. Per case (each step: the notes in each message, or nothing and silence):

| Case | C | +E | D | E | ← | ↑ | G7, Space | click | Duration, level |
|---|---|---|---|---|---|---|---|---|---|
| default | 72 | 72 76 | 74 | 76 | 74 | 75 | 43 62 65 67 71, twice | 76 | 500 ms (495 ms actual), pp 3750 and the map {3750} |
| `note\playOnClick=false` | – | – | – | – | – | – | – | – | nothing at all, and silence |
| `note\defaultPlayDuration=900` | as default | | | | | | | | 900 ms |
| `chord\playOnAddNote=false` | – | – | – | – | – | 75 | twice | 76 | as default |
| `harmony\play\onedit=false` | as default | | | | | | – | | as default |
| `…WithScoreDynamics=false` | as default | | | | | | | | 5000 ("Natural"), no map |

Input by duration (`defaultInputMethod=BY_DURATION`): D and ↑ each send one note (D5, then E5); with `playback\playPreviewNotesInInputByDuration=false` nothing, and silence. Each of these is what the tag's code gives for that step (the paths above). The sound follows: where nothing is sent the page is silent; a single note is held (above half its peak) a median of 500 ms, and 850 ms with 900 ms (the flute stays near its peak until the note ends, then falls under half within 100 ms); the same notes after the pp peak at 0.0097 on average, and at 0.0483 without score dynamics. No page error.

**The dialog, against the real app [run].** `keys/notepreview-real.ps1` (the real app maximized; Preferences opened by clicking Edit > Preferences…, because Alt+E P pasted instead in this run: "No destination to paste"): the same section, the same six rows in the same order, with the same texts. "Hear playback…" off: in both, the five rows below are greyed out (dark text pixels: web 1499 → 0, real 1089 → 0), "Play chord when editing" and "Play chord symbols…" are shown unchecked and the other two checked and grey; OK writes `[score] note\playOnClick=false` in both. "1500" typed in Playback duration: both keep 150 (the last 0 refused) and write `note\defaultPlayDuration=150`. On the web, each of the other options changed and OK writes the keys above; Cancel writes nothing.

**Result: `keys/notepreview-check.mjs` 70 of 70.** `npm test` 357 passed (1 skipped), `npm run test:e2e` 32 passed. The real app ran four times (one spoiled by the paste, run again); its `MuseScore4.ini`, recent files, session and workspaces were put back after each run. Two things were learned while writing the check and are now in it: two wheel turns 150 ms apart scroll Preferences 318 px, not 400 (it waits 800 ms per turn), and the recording's clock can put a step's first sound up to a block (85 ms) early (each step's window ends 150 ms before the next).

What is different, or not compared:

- **The real app's sound [not compared]**, for the reason above: what it plays follows the tag's code, which the web runs unchanged; the web's messages match that code step by step. If the user lets the recorder use the microphone, `play-real.ps1 -record` can record it.
- **"Play MIDI input" and "Play MIDI notes with velocity…"** are in the same section but need a MIDI device (item 2e4).
- **Not compared:** the preview with a MIDI keyboard, the Percussion panel's pads, the Braille panel and the palette's drum set, which also call `playElements`; touch.

### Edit > Preferences > Save & publish: "Save to cloud" and "Publish to MuseScore.com" hidden (2026-11-11, item 2e3f)

**Status: hidden on the web, as the user decided on 2026-11-11 (option 1 of "Muse Hub, conta e publicação online" in `docs/PARIDADE.md`, for these two sections of Preferences only); Auto save, the rest of the page, is the real app's, in the same place.** One build.

**What the real app has [read in the tag, run].** `preferences/qml/MuseScore/Preferences/SaveAndPublishPreferencesPage.qml`: Auto save ("Auto save every", the minutes), a line, Save to cloud ("Generate MP3 audio for private cloud scores": Never, Always, Every N saves; `AudioGenerationSettings` of the project module, `[project] generateAudioTimePeriodType` and `numberOfSavesToGenerateAudio`), a line, Publish to MuseScore.com ("Always prompt to share on Audio.com after publishing to MuseScore.com", `[project] alsoShareAudioCom`). `keys/savepublish-real.ps1` (the real app maximized, Edit > Preferences… clicked, the page Save & publish, a screenshot, Cancel; `.cache/2e3f/real/savepublish.png`): the three sections in that order, Never and the box ticked by default; Cancel wrote nothing (its `MuseScore4.ini` after the run is the one before). On the web the two sections were the same and did nothing (the cloud module is off: no account, no cloud save, no publishing).

**What the web does now [run, with a build].** A copy of the tag's `SaveAndPublishPreferencesPage.qml` in `overlay/src/preferences/qml/MuseScore/Preferences/`, with the two sections, each with the line before it, commented out and marked "parity overlay (item 2e3f)". The page ends with Auto save. Nothing else changes: the model (`SaveAndPublishPreferencesModel`), the settings and their defaults are the tag's, and the three hidden settings stay where they are in `MuseScore4.ini`, unread on the web as before.

**How it was compared [run].** `keys/savepublish-hidden-check.mjs`, as `general-hidden-check.mjs` in item 2e2c2: Chrome at 1600×1000, one fresh profile per case, run once on the build before the change (`BASELINE=1`), whose page is the tag's QML (the same three sections, order and spacing as the real app's screenshot), then on the new build against it. Cases: the default page (OK, then the page again and Cancel), the same page with `theme\fontSize=16`, the hidden settings given in `MuseScore4.ini` (`alsoShareAudioCom=false`, `generateAudioTimePeriodType=2`, `numberOfSavesToGenerateAudio=3`: the page before showed "Every 3 saves" and the box unticked), and "Auto save every" unticked with 7 typed in the minutes, then OK.

**Result: `keys/savepublish-hidden-check.mjs` 23 of 23.**

- In the four cases, the rows drawn now are the first 2 rows of before, at the same heights (Auto save title 252–262, its row 282–312; with the 16 pt font 253–266 and 287–317), and the same pixels (0 differ). Below Auto save nothing is drawn: 9 rows of the page before are gone (the two lines, the two titles, the text, the three choices and the box).
- `MuseScore4.ini`, kept by the page: the same as with the page before after OK and after Cancel (nothing written when nothing changed), after OK with the 16 pt font, after OK with the hidden settings given (still there as given) and after the Auto save change (`[project] autoSaveEnabled=false`, `autoSaveInterval=7`, the real app's keys).
- No error in the page. Regression on the new build: `keys/preferences.mjs` 8 of 8, `npm test` 357 passed (1 skipped) and `npm run test:e2e` 32 passed. The app was built once (`JOBS=4 PRECOMPRESS=0`, `ninja exit 0`, `docker exit 0`; `precompress.mjs` ran by itself after).

What is different, or not done:

- **The two are not on the web at all [run]:** an accepted exception. A user who had changed them in the real app and brought the same `MuseScore4.ini` keeps the lines; the web neither shows nor uses them. The menu actions that go with them (File > Save to cloud, Publish online, item 2h) still wait for the user.
- **The real app's page was compared by its screenshot, not pixel for pixel:** the web's font is its own (DejaVu Sans, item 2e2b2), so the heights are the web's; the order, the texts and the defaults are the same.
- **Not compared:** other languages and touch (the same QML, scaled).

### Edit > Preferences > Score and Import: the default styles and the import options (2026-11-11, item 2e3d)

**Status: every option of the two pages does on the web what it does in the real app, with the same settings; the style files did nothing on the web after the visit they were picked in, and now do.** One build.

**What each option is and where it is read [read in the tag].** Settings as `MuseScore4.ini` has them; the defaults in brackets:
- **Score > Style for full score, Style for parts** (`[engraving] style\defaultStyleFile`, `style\partStyleFile`, empty): read once, when the app starts (`EngravingModule::onInit` → `DefaultStyle::init`, with `muse::io::File`). A new or imported score starts from the first; a part made by Parts starts from the second (`Excerpt`). Changing them takes effect at the next start, in both apps.
- **Import > Style used for import** (`[import] style\styleFile`, empty = Built-in style): `NotationProject::doImport`, at each import, `score->loadStyle(File(path))`.
- **Overture import character set** (`[import] overture\charset`, GBK): the text of an Overture file (`importove.cpp`, `QTextCodec`). The list is `QTextCodec::availableCodecs()`, sorted.
- **MusicXML** (`[import] musicXml\importLayout`, `musicXml\importBreaks`, true; `compatibility\apply_edwin_for_xml`, `musicXml\importInferTextType`, false): the MusicXML importer's two passes.
- **MIDI** (`[io] midi\shortestNote`, 120 ticks = a 16th; `midi\roundTempo`, true): the quantization (`importmidi_quant.cpp`; a file found to be a human performance is quantized by eighths whatever is set) and the tempo (`importmidi_tempo.cpp`).
- **MEI** (`[import] mei\importMeiLayout`, true): the `<sb>` and `<pb>` typed `mscore-manual` become breaks.
- **MNX** (`[import] mnx\requireExactSchemaValidation`, true): a file that fails the MNX schema but has a valid document root is imported when false, refused when true ("File is not a valid MNX document.").
- No option of the page is about Guitar Pro (the model has its configuration, the page shows nothing of it).

**The files [new].** `tests/fixtures/import-options`, made by `keys/make-import-fixtures.mjs` from the tag's own test files: five MusicXML files (`testLayout`, `testBreaksManual`, `testFormattedThings`, `testInferredDynamicsExpression`, `testInferredTempoText2`), two MIDI files (`human_tempo`, `simplify_32nd_staccato`), `bcl.mnx`, `cond-bar-number.ove` (its title, composer and a text are Chinese in GBK) and `MuseJazz.mss` (the style the real app installs); and three made here, because no test file of the tag shows the option: `mei-breaks.mei` (`breaks-01.mei` with a system break and a page break typed as MuseScore's export types them), `mnx-loose.mnx` (`bcl.mnx` with a number where the schema wants a vendor object) and `quant.mid` (quarter notes on the beats and three starting a 64th, a 32nd and a dotted 32nd late).

**The real app [run].** `keys/import-real.ps1` converts each case's files with `MuseScore4.exe -o` (the real app's own import, without a window) with the case's lines in its `MuseScore4.ini` for that case only (`keys/import-cases.json`, 19 cases; `MuseScore4.ini` backed up and put back). Each option changes the result: Import layout off, the page size and margins in `score_style.mss` (3 files); breaks off, the `<LayoutBreak>`s (3 files); Edwin, the fonts in the style and a text (4); infer, the tempo texts and dynamics (2); 32nd and quarter as the shortest note, where the late notes of `quant.mid` go (the other two files: human, and exact); round tempos off, `human_tempo`'s first tempo 2.19233 instead of 2.2; MEI layout off, the two breaks gone; exact schema off, `mnx-loose.mnx` imported (on, nothing written, exit 1320); ISO-8859-1 and Big5, the Chinese texts read wrongly ("×÷Õß", "釬氪" for "作者"); a style file, `score_style.mss` (140 and 218 lines, MuseJazz). `keys/import-dialog-real.ps1`: the two pages (the same sections, rows, texts and defaults as the web's; the Overture list the same names around GBK: CP936, CP949, CP950, ECMA-114, ECMA-118, EUC-JP, EUC-KR, GB18030, GB2312, GBK, IBM819…), and Parts > Open all on `real-wizard.mscz` with a style for parts (the parts' `.mss` and `.mscx` differ from item 5d's `real-parts-openall.mscz`; the score's own don't).

**The web, before this item [run].** `keys/import-check.mjs` (Chrome at 1600×1000, one context per case; the lines go into the kept `MuseScore4.ini` and a style file into the page's kept picked files, `kept-picked-files`, through a plain page of the same site before the app starts; each file opened by the page's Open button and saved with Ctrl+S, compared with the real app's file by file, the element ids and the thumbnail left out). 64 of 68: every MusicXML, MIDI, MEI, MNX and Overture case gives the real app's file (the refused MNX file shows "Cannot read file /mu/temp/mnx-loose.mnx. File is not a valid MNX document." and nothing is saved); **the four with a style file gave the built-in style.** The log said why: `DefaultStyle::doLoadStyle | failed load style: /files/data/picked/…/MuseJazz.mss` and `Score::loadStyle | The style data is not available.`

**The defect and the fix [read, run].** The page puts a picked file back, before the app starts, into Emscripten's file system (`distr/keptpicks.js`, item 2e2b2), where Qt reads it (an image). But the styles are read with `muse::io::File`, which on the web is the app's own in-memory file system (`MemFileSystem`), empty at each start; a file picked in the same visit was written to both (`WebInteractive::selectOpeningFile`), so only later visits failed, and the default styles, read only at the start, never worked. Now `MemFileSystem` (`overlay/src/framework/global/io/internal/memfilesystem.cpp`, a copy of the tag's with a block marked "parity overlay (item 2e3d)") reads a file under `/files/data/picked/` from Emscripten's file system when it doesn't have it (`exists`, `fileSize`, `readFile`); nothing else changes.

**The dialog [run].** `keys/import-check.mjs dialog`: on the Score page both folder buttons, and on the Import page "Use style file" and its folder button, ask for `.mss` only (the real dialog's filter has no "All"; the file picked through a file input, as in item 2e2b2); the four MusicXML boxes, 32nd as the shortest note, "Round tempos…", MEI and MNX changed; OK writes the 11 lines of `import-cases.json`'s `dialog` case (`[engraving] style\defaultStyleFile`, `style\partStyleFile`, `[import] style\styleFile` with the picked files' paths, `musicXml\importLayout=false`, `musicXml\importBreaks=false`, `compatibility\apply_edwin_for_xml=true`, `musicXml\importInferTextType=true`, `mei\importMeiLayout=false`, `mnx\requireExactSchemaValidation=false`, `[io] midi\shortestNote=60`, `midi\roundTempo=false`), the three picked files are kept in IndexedDB under those paths, and Cancel writes nothing. Then, at the next visits (the page loaded again for each file), seven files imported with these settings and Parts > Open all are the real app's given the same lines.

**Result, on the new build: `keys/import-check.mjs` 88 of 88** (the 18 import cases, `partstyle` and `dialog`). Every saved score is the real app's, file by file, the thumbnail and the element ids left out; with a style file, `score_style.mss` is MuseJazz's as in the real app (the four that failed before); Parts > Open all with a style for parts gives the real app's parts (their `.mss` and `.mscx` differ from item 5d's, as in the real app). No page error. Regression: `keys/preferences.mjs` 8 of 8, `keys/wallpaper-check.mjs - dialog` 7 of 7 (the images, the other kind of kept pick, still put back and shown), `npm test` 358 passed (1 skipped), `npm run test:e2e` 32 passed. The app was built once (`JOBS=4 PRECOMPRESS=0`, `ninja exit 0`, `docker exit 0`); `precompress.mjs` ran by itself after (twice it stopped, once with zstd's "not enough memory" and once without a message; the third run passed). The real app ran 19 cases of `-o` conversions and two windowed runs (`import-dialog-real.ps1`, one run of `dialog` again because the first clicked beside the Overture list); its `MuseScore4.ini`, recent files, session and workspaces were put back after each.

What is different, or not compared:

- **The file picker [run]:** the browser's, without the real dialog's title ("Choose default style for full score", "Choose default style for imports") and starting in Documents; the field shows the web's path (`/files/data/picked/<id>/MuseJazz.mss`), as for the images (item 2e2b2). The web keeps a copy of the style file; the real app reads it again at each start, so a style file changed on the computer after it was picked is not seen on the web until it is picked again.
- **The refused MNX file [run]:** the web's message names the page's internal path ("Cannot read file /mu/temp/mnx-loose.mnx"); the real app's window was not shown the file (only `-o`, which writes nothing and ends with 1320).
- **The Overture list [run]:** the same names around GBK in the window of the list shown by both; the whole list was not scrolled and compared name by name.
- **Not compared:** the effect of a default style on File > New (the same `DefaultStyle` as for an import, checked through imports), "Reset preferences" on these pages, Guitar Pro, BB, Capella and the other importers (no option on the page), other languages and touch.

### Edit > Preferences > Braille and Advanced: every braille table, and the list of advanced preferences (2026-11-11, item 2e3e)

**Status: every table of "Braille table for lyrics" now works on the web, downloaded when it is chosen; with six tables, the Braille panel shows on the web the same braille as in the real app. The Advanced page lists the real app's preferences, in its order and with its values, but one ("Show occasional MuseHub promotions", whose module is off on the web), and changing them or "Reset to default" writes the real app's keys.** One build.

**What the Braille page does [read in the tag].** "Show braille panel" (`[score] braille\status`, item 2f7b) and two lists, grey while the panel is off: "Braille table for lyrics" (`braille\table`, the default "Unified English uncontracted braille [en-ueb-g1.ctb]"), 201 entries written in `BrailleConfiguration::brailleTableList()`, and "Interval direction" (`braille\intervalDirection`: Auto, Up, Down), used by braille input in the panel (`NotationBraille::currentIntervalDirection`). `NotationBraille::updateTableForLyricsFromPreferences` takes the file between the brackets, checks it with liblouis (`lou_checkTable`) in the app's tables folder and makes it the table of the lyrics (`table_for_literature`, "unicode.dis,<table>"), at start and when the choice changes. **Only the Braille panel uses it**: the panel shows the selected measure and, under it, a line of lyrics for each verse (`Braille::brailleMeasureLyrics`); File > Export > Braille writes no lyrics at all (`Braille::write` never fills its `lyrics` lines), so the export is the same with any table (checked in the real app: the `.brf` of `lyrics-tables.mscz` has the title, the instruments and the notes, no lyrics).

**The tables [read, run].** The real app installs 421 files in `C:\Program Files\MuseScore 4\tables` (12.2 MB): the install lists of `src/braille/tables/CMakeLists.txt` and `src/braille/thirdparty/liblouis/tables/CMakeLists.txt`. The web build embedded only the 22 the default settings need (item 2c); any other choice failed the check, and the panel kept the default table. Embedding all 421 would put 12 MB more into every first visit. So now:
- `make-braille-tables.mjs` (run by `build-app-web.sh`) copies the 421 files the desktop installs into the site's `braille-tables/`, with `tables.json`: the list and each file's own `include`s (322 files include others; liblouis opens an included table itself, with `fopen`). The 421 are the installed ones, name for name and byte for byte but the line endings (the Windows install has CRLF, the build's Linux checkout LF, as the 22 embedded ones already had; liblouis reads both). `serve.mjs` and `precompress.mjs` now treat their extensions (`.ctb .cti .dic .dis .mus .tbl .utb .uti`) as text: Brotli copies like the other files.
- `NotationBraille` (`overlay/src/braille/internal/notationbraille.cpp`, blocks marked "parity overlay (item 2e3e)"): on the web, when the chosen table's file isn't in the tables folder, it asks the page (`Module.loadBrailleTable`) and returns; the page's `distr/brailletables.js` downloads the table and what it includes (following `tables.json`, but not the embedded files), writes them into the tables folder (the included first, the table last) and calls `_parityBrailleTableLoaded`, which runs the same check again, as a change of the choice does. Two requests for one table share one download; a failed download changes nothing (the previous table stays). At a start with a downloaded table chosen, the download happens again (the browser's cache answers with a 304).
- A test hook, web only: the panel's text goes to `globalThis.parityBraille` (`setBrailleInfo`), as the wheel's (item 5g).

**Every table of the list, with only the page's files [run].** `braille-tables-check.mjs` compiles the tag's liblouis natively in the `parity-wasm:1` image (gcc, `braille-tables-check.c`) and, for each of the 201 entries, in a folder with only the 22 embedded files and what `tableClosure` (the page's own code) gives, checks the table and translates "the and with knowledge Ou-tra Can-ção über 123" with "unicode.dis,<table>", as the app does: **201 of 201**; a control (`afr-za-g2.ctb` without its includes) fails, as it must.

**Against the real app [run].** The fixture `tests/fixtures/braille/lyrics-tables.mscz` (`keys/make-braille-fixture.mjs`: `real-lyrics.mscz` of item 5c with other words in its nine lyrics: "The", "and", "with", "knowledge", "ção", "über", "Straße 12", so that the grades and languages differ). Six tables: the default (UEB uncontracted, embedded), UEB contracted, Portuguese contracted (`pt.tbl`), German contracted (`de-g2.ctb`), French contracted (`fr-bfu-g2.ctb`) and Russian (`ru-litbrl.ctb`). In the real app (`keys/braille-advanced-real.ps1 panel-<case>`, the panel on and the table in `MuseScore4.ini` for that run only), the flute's first and fourth notes clicked, and the panel shot; in Chrome (`keys/braille-advanced-check.mjs`), the same, with the panel's text from the hook.
- **Reading the real panel.** Its text can't be copied (the panel takes every key for braille input, Ctrl+A and Ctrl+C too, and has no context menu), and UI Automation doesn't reach it (Qt shows the window and five elements: `keys/uia-text.ps1`, `play-real.ps1 uia:`). So it is read from the screenshot, dot by dot (`keys/braille-dots.mjs`): the dots are found as blobs; the cell's width, the distance between its two columns and the distance between rows are measured on the picture (11.2, 3.8 and 4.0 px in the real app); and the web's text is laid on the dots word by word, every dot in its place and row and none more (an ASCII space is narrower than a cell in both fonts, so the grid is not kept across words). The web's own panel is read the same way (at twice the pixels: at 1× its dots are one pixel), and must give the text the app gave: it does, which shows the reading works; and as a control, each real panel of a non-default table must not pass for the default table's text: it doesn't.
- **Result: `keys/braille-advanced-check.mjs` 72 of 72.** For each of the six tables and both measures, the app uses the table ("[braille] the table for lyrics: pt.tbl"), the web's panel shows the app's text, **the real app's panel shows the same text** (the measure's line and the first verse's lyrics, the two lines the real panel shows whole), and the lyrics differ from the default table's. The downloads: 1 file for `en-ueb-g2.ctb`, 3 for `ru-litbrl.ctb`, 4 for `pt.tbl`, 6 for `fr-bfu-g2.ctb`, 11 for `de-g2.ctb`. `change`: with the default table at the start, German contracted picked in the list of Preferences > Braille and OK: the app asks the page for `de-g2.ctb`, uses it at once, the kept `MuseScore4.ini` has it, and the panel shows what it shows with that table from the start. `tables`: the 421 files are served, each with its size.
- The list [run]: the same 201 entries in the same order in both apps (the same code), the same window of entries around the chosen one when it opens.

**Advanced [read, run].** The page lists every setting that its module marks `canBeManuallyEdited`, in the order of the settings' map (`AdvancedPreferencesModel::load`). In the real app (`braille-advanced-real.ps1 advanced`) 17 rows: Palette scale, Smooth panning, All voices color, Formatting color, Frame color, Invisible color, Desynchronized color, Voice 1 to 4 color, Export invisible elements to MusicXML, Limit MusicXML export for compatibility with MuseScore 3, Show occasional MuseHub promotions (ticked), Create backup of file on disk before saving new changes (ticked), Note input preview note color. On the web, the same rows in the same order with the same values and colors, **but "Show occasional MuseHub promotions"**: it belongs to the MuseSounds module (`musesoundsconfiguration.cpp`), off on the web (`MUE_BUILD_MUSESOUNDS_MODULE OFF`), and it shows MuseHub's promotions, which the web doesn't have. Changing the values (`advanced-change`: Palette scale's up arrow twice, Smooth panning and "Export invisible elements…" ticked, OK) writes in both `[application] paletteScale=3`, `playback\smoothPan=true` and `[export] musicXml\exportInvisibleElements=true`; "Reset to default" (`advanced-reset`, after `paletteScale=2`, `smoothPan=true`, `createBackupBeforeSaving=false`) writes in both `paletteScale=1`, `playback\smoothPan=false` and `[project] createBackupBeforeSaving=true`.

**Also changed [run].** `precompress.mjs` compressed every file at once; with the 421 tables, zstd ran out of memory ("Allocation error: not enough memory", twice). It now runs four at a time; the whole build compressed in one run.

Regression on the new build: `npm test` 369 passed (1 skipped), `keys/preferences.mjs` 8 of 8, `check-save.mjs` (below). The app was built once to the end (a first build was stopped before its link to add the test hook; `MEM_LIMIT=3g MEM_SWAP_LIMIT=9g JOBS=2 PRECOMPRESS=0`, `ninja exit 0`, `docker exit 0`), and `precompress.mjs` ran after (twice stopped by zstd's memory before the change above). The real app ran in 11 windowed runs (`play-real.ps1`), its `MuseScore4.ini`, recent files, session and workspaces put back after each.

What is different, or not compared:

- **"Show occasional MuseHub promotions" is not on the web's Advanced page [run]:** its module is off (no MuseHub on the web). Waiting for the user, in "Exceções a confirmar" (with the other MuseHub points).
- **A table not in the build comes over the network [run]:** the first time it is chosen, and again at the start of each visit while it stays chosen (the browser's cache answers with a 304 when nothing changed). Until it is there (a moment), the panel keeps the previous table; with no network, it keeps it, and the choice stays saved. The real app reads its tables from the disk.
- **The effect of the advanced preferences was not compared:** each belongs to another part of the app (the colors of voices and of invisible, unlinked and formatting elements, the palettes' scale, smooth panning during playback, the two MusicXML export options, the backup before saving, the color of the note input preview); only the list, the values and the keys written were. On the web, "Create backup of file on disk before saving new changes" writes its backup into the app's memory, not next to the user's file (the page saves the file).
- **Not compared:** the interval direction's effect (braille input typed in the panel), the lyrics of the second and third verses (the real panel shows two lines whole), the other 195 tables in the app (checked with the tag's liblouis natively, and on the site), other languages and touch.

### The score templates: File > New > Create from template, and My_First_Score.mscx (2026-11-11, item 2j)

**Status: the web has the real app's 41 templates in its eight categories, downloaded when the New score dialog opens; the lists, the search and the preview are the real app's, and a score created from a template is the real app's file. My_First_Score.mscx, the default of Preferences > General > "Start with score", opens at the start as in the real app.** One build.

**What the real app does [read in the tag].** It installs its templates next to the app (`share/templates/CMakeLists.txt`; `C:\Program Files\MuseScore 4\templates`, 254 files, 6.1 MB): `categories.json` (eight categories and their 41 templates), `My_First_Score.mscx`, six drumset files and one folder per template, an uncompressed score (the `.mscx`, `META-INF/container.xml`, `Thumbnails/thumbnail.png`, `audiosettings.json`, `score_style.mss`, `viewsettings.json`). `TemplatesRepository` reads `categories.json` and each template's title through `MscMetaReader` (an uncompressed folder: `MscReader`'s `DirReader`), from `appTemplatesPath()` (on the web `/files/share/templates`) and the user's folder; the template page of New score (`TemplatesModel`, made each time the tab is shown) lists them, `TemplatePaintView` draws the chosen one, and `NotationProject::createNew` loads it for Done. On the web all of that ran on the app's own file system (`MemFileSystem`), empty and unable to list a folder: "No results found", and "Could not open My_First_Score.mscx" at the start (item 2e2c1).

**What changed [run].**
- `make-templates.mjs` (run by `build-app-web.sh`) puts every installed file in one file of the site, `templates/templates.json` (6.4 MB; 423 KB with Brotli, 960 KB gzip): text as text, the thumbnails in base64.
- The page (`distr/apptemplates.js`, `Module.loadAppTemplates` in `muimpl.js`) downloads it when the app asks, writes the files into `/files/share/templates` of Emscripten's file system (`categories.json` last) and calls `_parityAppTemplatesLoaded`. Once per visit; after a failure, the next need asks again.
- `MemFileSystem` (`overlay/src/framework/global/io/internal/memfilesystem.cpp`) reads a file or folder of the app's data folder (`/files/share/`) from Emscripten's file system when it doesn't have it, and scans such a folder as the desktop's `FileSystem::scanFiles` does (an uncompressed score folder lists its parts and pictures this way).
- `TemplatesRepository` (overlay copy, web blocks marked "item 2j") asks the page when the templates aren't there, and tells who waits (`ITemplatesRepository::appTemplatesReady`, `requestAppTemplates`, `appTemplatesLoaded`, web only). `ProjectActionsController::newProject` asks as the New score dialog opens, so the templates are there when its tab is clicked; `TemplatesModel` reads them again when they arrive (keeping a search typed); and opening a file of that folder that isn't there yet (My_First_Score.mscx by "Start with score") waits for them, then opens it.

**Against the real app [run].** `keys/templates-real.ps1` (the real app maximized, `play-real.ps1 none`, its settings put back after each run): `list` (the eight categories, a search for "quartet", the preview of Orchestral > String Orchestra), four scores made from a template with Done at once and saved with Ctrl+S (Choral > SATB + Piano, Jazz > Jazz Lead Sheet, Solo > Guitar + Tablature, Jazz > Big Band), and `firstscore` (Start with score with the default path, then Save as). `keys/templates-check.mjs` does the same in Chrome, **32 of 32**:
- `files`: the 254 files of `templates.json`, decoded as the page decodes them, are the real app's 254, name for name and byte for byte **but the line ends**: the Windows install's text files have CRLF (its build checks the tag out with Git's autocrlf), the site has the tag's LF, as the Linux and macOS apps install them (41 files, the thumbnails, equal byte for byte; the others equal once CRLF is LF). The XML and JSON readers take both.
- The lists [run, by eye on the screenshots]: the same eight categories in the same order, the same templates in each (General 3, Choral 11, Chamber Music 6, Solo 4, Jazz 3, Popular 2, Band and Percussion 9, Orchestral 3), the same first one selected; "quartet" gives Choral and Chamber Music and the same six templates; the preview of String Orchestra is the same page (title, five staves, the second system with the short names).
- The scores: **`score.mscx`, `score_style.mss`, `viewsettings.json`, `automation.json` and `container.xml` identical in all five** (`compare.mjs --all`, the creation date included), `audiosettings.json` identical in four; the thumbnail differs, as always (fonts). Big Band's `audiosettings.json` has the same data in another track order (below).
- The download: nothing before New score opens; one request as it opens (about 1 s after File > New), 254 files written in about 350 ms on this computer; none again for a second New score in the visit. `slow` (the file held 5 s): the template page shows its lists empty, and they fill by themselves when it arrives, General selected. `offline` (the file refused): the lists stay empty, no error, and the next New score asks again and the lists fill.
- `firstscore`: My_First_Score.mscx opens at the start, after the page has downloaded the templates; the title, the tab ("*My_First_Score.mscx", unsaved, as in the real app) and the score are the real app's, and the score saved with Save as is the real app's file but the thumbnail (`audiosettings.json` too, once the web's audio has started, below).

Regression on the new build: `npm test` 377 passed (1 skipped), `tsc` no errors, `keys/general-check.mjs firstscore new score` 16 of 16 (the `firstscore` check now expects the score, not "Could not open"), `keys/preferences.mjs` 8 of 8, `keys/import-check.mjs importstyle defaultstyle xml-default` 12 of 12 (the style files of item 2e3d, read through the same `MemFileSystem`). The build: `MEM_LIMIT=3g MEM_SWAP_LIMIT=9g JOBS=3`, `ninja exit 0`, `docker exit 0`, about five minutes for the app. The real app ran in six windowed runs.

What is different, or not compared:

- **The templates come over the network [run]:** once per visit, as the New score dialog opens (423 KB with Brotli; the browser's cache answers later visits with a 304); on a slow connection the template page can show its lists empty for a moment, then filled. With no network they stay empty (the real app reads them from the disk). The real app's text files have CRLF line ends, the web's LF.
- **Big Band's `audiosettings.json` lists its 18 tracks in another order [run]:** the same data, track for track. The order the web writes for a new score is the model of item 1d (`msvc-order-check.mjs`, the real app's `std::unordered_map`), fitted to scores of up to eight tracks; with 18 the real app's order is another one, which neither that model nor the plain insert orders tried here give. It doesn't change what plays; the other four scores (up to six tracks) are identical. Not fixed here: a point for item 1d.
- **The web's audio starts on the first press (item 1e):** a score saved before any press has an `audiosettings.json` without its tracks (My_First_Score saved by Save as before a click had none); after a click it is the real app's.
- **Not compared:** the user's own templates ("My templates", the folder of Preferences > Folders; the real app's is empty here, and on the web that folder is in the app's memory), Next and the second page of New score with a template, the Save as file name the web suggests for My_First_Score.mscx ("templates.mscz", the folder's name), the other 37 templates made into scores (their preview and title only through the lists), other languages (the category titles are translated by the same `qtrc`) and touch.

### MIDI input from the browser: Preferences > Audio & MIDI > MIDI input, and a MIDI keyboard's notes (2026-11-12, item 2e4a)

**Status: the web reads a MIDI keyboard through the browser's Web MIDI, with the real app's MIDI module and the same rules: the MIDI input box lists "No device" and the browser's inputs, the first one is connected at start, the choice is kept, and the keyboard's notes go to the tag's note input and sound preview. Notes entered from a (fake) MIDI keyboard give the real app's file for the same pitches typed. This computer has no MIDI input, so the keyboard on the web is a fake one in place of `navigator.requestMIDIAccess`, and the real app's MIDI input could not be run at all.** One build (two runs; the first stopped on the module's header).

**What the real app does [read in the tag, and seen].** `MidiModule` makes the system's ports (`WinMidiInPort` on Windows: WinMM, "No device" first, then every input; a thread asks for the list every 5 s), `MidiInputOutputController` connects the one in `[io] inputDeviceId` (default "", the first device; `-1` is "No device") at start and when the choice changes, keeps "No device" when a device is unplugged, and hands each message to `MidiRemote` and then to the score's `NotationMidiInput` (note input, the sound of the key, real-time input). On this computer WinMM lists no input and one output, the Microsoft GS Wavetable Synth, which `WinMidiOutPort` leaves out (`MOD_SWSYNTH`): `keys/midi-real.ps1` shows MIDI input and MIDI output with "No device" only, both lists opened (`inbox`, `outbox`). The web had the module off (upstream's web configuration): stub ports with no device at all, so both boxes were empty, and Note input > MIDI devices showed its options with nothing behind them (item 2e3b).

**What changed [run].**
- `MUSE_MODULE_MIDI` on in the web configuration (`overlay/SetupConfigure.cmake`), with web ports instead of the dummy ones (`overlay/src/framework/midi/`: `CMakeLists.txt`, `midimodule.*`, and `internal/platform/web/webmidiinport.*`, `webmidioutport.*`). `WebMidiInPort` is `WinMidiInPort` with the page in place of WinMM: the list is "No device" and the page's inputs; a message comes packed as WinMM gives it (status | data1 << 8 | data2 << 16) through `Event::fromMidi10Package(...).toMIDI20()`; a device that is gone disconnects the port, as the desktop's listener does. `WebMidiOutPort` has "No device" only, as the real app has here (MIDI output is item 2e4b).
- The page (`distr/webmidi.js`, `Module.parityMidi` in `muimpl.js`; `_parityMidiDevicesChanged` and `_parityMidiMessage`) lists the browser's connected inputs, listens only to the connected one, splits a message into channel messages and leaves out system messages (as `fromMidi10Package` does), and tells the app when the list changes (not when a port is only opened).
- **The browser's permission.** A page must ask before it sees MIDI devices; the real app asks nothing. The page doesn't ask at start: if the site already has the permission (`navigator.permissions.query({ name: "midi" })`), the devices are there from the start, as on the desktop; otherwise it asks (`requestMIDIAccess({ sysex: false })`) when Preferences > Audio & MIDI opens (`overlay/src/preferences/.../audiomidipreferencesmodel.cpp`, the page with the MIDI input box). The first list after the permission makes the app connect as at start (the device chosen before, or the first one). Browsers without Web MIDI (Safari, also on the iPad) have only "No device".

**Against the real app [run].** `keys/midi-real.ps1` (the real app maximized, Cancel at the end of each Preferences run, the settings put back): `pages` (Audio & MIDI, MIDI mappings, Note input), `inbox`, `outbox`, `midisection` (Note input's MIDI devices section, and "Real-time input modes" opened), and `notes` / `notesup`: the Flute's first rest of `real-wizard.mscz`, N, 5, then C D E F (and C, Up, D E F) typed and saved with Ctrl+S (kept in `tests/fixtures/midi`). `keys/midi-check.mjs` does the web side in Chrome, **42 of 42**:
- `notes`, `notesup`, `velocity`: the same pitches sent from the fake keyboard (72 74 76 78; 73 74 76 78, the C sharp spelled C♯ as the real app's Up gives it) after N and 5: **the saved score is the real app's, file by file** (without the thumbnail), with "Play MIDI notes with velocity and duration…" off and on (the velocity only sounds while the key is held: `releasePlayingNotes` sets it back to 0).
- `page`: the keyboard connected at start; the MIDI input box shows it, and opened, "No device" and the keyboards, as the real app's list is built; a second keyboard plugged in with the page open is listed, the first stays connected; MIDI output "No device", as the real app here; Note input's MIDI devices section is the real app's (the toggle, the box, "Real-time input modes"), in the same place above Note preview.
- `start`: a MIDI key on a selected rest begins note input and enters the note; with "When pressing a key, begin note input…" off, nothing changes. `disabled`: "Enable MIDI input" off, MIDI notes change nothing. `preview`: with nothing selected the key is played (the G sent to the audio engine, read in the RPC as in item 2e3c); with "Play MIDI input" off, nothing is sent.
- `nodevice`: "No device" chosen writes `[io] inputDeviceId=-1` (the real app's key), the keyboard is no longer listened to and its notes are ignored, also after a reload. `unplug`: unplugged, the list is empty; plugged in again it is listed, and the port stays on "No device" until chosen again, as `MidiInputOutputController::checkConnection` does on the desktop.
- `prompt`: without the permission nothing is asked at start and no keyboard is heard; Preferences > Audio & MIDI asks once, without sysex, and then the keyboard is connected and its notes are entered.
- `realapi`: Chrome's own Web MIDI, the permission given: access granted, no input on this computer, the box with "No device" only, no error. Chrome lists no output either (the GS synth only comes with `software: true`). Under automation Chrome refused `requestMIDIAccess()` with only "midi" granted (while `permissions.query` said "granted"); with "midi-sysex" also granted it works. The page then says "MIDI access not given" and stays on "No device", without an error.

Regression on the new build: `npm test` 386 passed (1 skipped, 9 new in `tests/unit/webMidi.test.ts`), `tsc` no errors, `npm run test:e2e` 32 of 32, `keys/preferences.mjs` 8 of 8, `keys/noteinput-check.mjs dialog notes` 7 of 7. The build: `MEM_LIMIT=5g MEM_SWAP_LIMIT=10g JOBS=4`, `ninja exit 0`. The real app ran in eight windowed runs.

What is different, or not compared:

- **The real app's MIDI input was never run [not compared]:** this computer has no MIDI input device nor a virtual port (WinMM lists none; Windows MIDI Services is running but offers no loopback port without its tools). The comparison is the tag's code on both sides, plus the real app typing the same pitches. A virtual port (loopMIDI, or the Windows MIDI Services tools) would let the same notes go into both apps: a question for the user.
- **The permission prompt is the web's:** the first time, the browser asks "Control and reprogram your MIDI devices"-style permission when Preferences > Audio & MIDI opens; until then a keyboard plugged in is not heard. Whether the page should ask earlier (at the first click) is a question for the user.
- **No MIDI on Safari (iPhone, iPad):** no Web MIDI there; the box has only "No device".
- **A log line per message:** the MIDI remote module is still off (item 2e4c), and its stub answers each event with an error that `MidiInputOutputController` logs ("failed midi remote process"); nothing visible.
- **Not compared:** real-time input (auto and manual) and "Advance to next note on key release" / "Delay between notes", MIDI input for a transposing instrument (written or sounding pitch, `midi-input-written-pitch`), chords from several keys at once, the pedal and pitch bend, the percussion panel with MIDI, a real keyboard in a real browser, and touch devices.

### MIDI output from the browser: Preferences > Audio & MIDI > MIDI output, and the notes of playback (2026-11-12, item 2e4b)

**Status: the web sends what it plays to a MIDI output of the browser, as the real app sends it to a system MIDI output: the box lists "No device" and the browser's outputs without the system's software synthesizer, "No device" is the default, the choice is kept, and while an output is chosen every event the audio engine plays (playback, the note heard while editing, a MIDI key played) goes to it, on one channel per staff. With a fake synthesizer in place of the browser's output, the notes of two scores were sent with the pitches and times of the real app's MIDI export of the same scores (within 20 ms). The real app's own MIDI output could not be run: this computer has no MIDI output but the software synthesizer the real app leaves out, and no virtual port.** One build (two runs; the first stopped on a name used in both MIDI port files, which the module builds as one file).

**What the real app does [read in the tag].** `WinMidiOutPort` lists "No device" and the WinMM outputs, leaving out the software synthesizers (`MOD_SWSYNTH`: the "Microsoft GS Wavetable Synth"); `[io] outputDeviceId` defaults to `-1` ("No device", `midiconfiguration.cpp`), so unlike the input nothing is connected by itself; `MidiInputOutputController` connects the chosen output at start, when the choice changes (the box writes the setting at once) and when the device list changes (`checkConnection`: a device chosen before is connected again when it comes back). Nothing in the app sends to it: the audio engine does. Each `FluidSynth` (one per instrument) sends every event it plays to the port, in the engine's thread, as it renders (`handleEvent`: note on and off, controllers such as the expression CC 11, program changes, pitch bend), with the channel set to the staff (`STAFF_TO_MIDIOUT_CHANNEL`: staff index % 16), whatever the source: playback, the note heard while editing, a MIDI key played. When the sound is flushed (playback stopped) it sends all notes off (CC 123), the sustain pedal up (CC 64 0) and the pitch bend at its centre on its channel (`doFlushSound`). `WinMidiOutPort::sendEvent` turns each event into MIDI 1.0 messages (`toMIDI10`) and sends them with `midiOutShortMsg`; it has no MIDI 2.0 output, so "Produce MIDI 2.0 output if supported by the receiver" is hidden on Windows (shown on macOS only).

**What changed [run].**
- The app's `WebMidiOutPort` (`overlay/src/framework/midi/internal/platform/web/webmidioutport.*`) is now `WinMidiOutPort` with the page in place of WinMM: "No device" and the page's outputs, `connect` opens the output in the page, a device that is gone disconnects the port, and the first list after the browser's permission makes the app connect as at start (`_parityMidiOutputsChanged`, a new export). No MIDI 2.0, as on Windows.
- **The audio engine on the web runs in the page's audio worklet, which has no Web MIDI.** The engine (`MuseAudio.js`) now registers its own MIDI output port (`overlay/src/web/audioengine/webenginemidioutport.*`, in `engine_export.cpp` before the engine starts), which `FluidSynth` finds as on the desktop: it sends nothing unless the page says an output is open (`_setMidiOutputConnected`), and otherwise turns each event into MIDI 1.0 messages, as `WinMidiOutPort::sendEvent` does, and hands them to the worklet (`audio_worklet_processor.js`), which posts them to the page after each `process()` call (128 frames, 2.7 ms at 48 kHz); the page (`audiodriver.js`, `onMidiOut`) gives them to `webmidi.js`, which sends them to the open output at once (`MIDIOutput.send`, no timestamp, as `midiOutShortMsg` sends at once). The engine code that plays is the tag's: only the port is the web's.
- `distr/webmidi.js` lists the browser's outputs, leaving out the "Microsoft GS Wavetable Synth" by its name (Web MIDI doesn't say whether a port is a software synthesizer; Chrome's Windows backend leaves it out already), opens the chosen one, tells the worklet when one is open or closed, and logs "MIDI outputs: …" and "MIDI output connected: …".

**Against the real app [run].** `MuseScore4.exe -o mixer.mid tests/fixtures/playback/mixer.mscz` and `-o tempo.mid tempo.mscz` (the real app's MIDI export, read by `keys/midi-file.mjs`), and the real app's MIDI output box from item 2e4a ("No device" only, the GS synth left out). `keys/midi-check.mjs` with a fake synthesizer in place of the browser's output (`window.__fakeMidi.addOutput`, which keeps each message sent with the page's clock), **34 of 34**, and the 2e4a cases again on the new build, **39 of 39** (with the real app's saved scores of `tests/fixtures/midi`):
- `outbox`: a "Test Synth" and the "Microsoft GS Wavetable Synth": the box lists "No device" and Test Synth; nothing is opened by default; chosen, the output opens at once; OK keeps `[io] outputDeviceId=synth-1`, and after a reload it opens at start.
- `outplay` (`mixer.mscz`, Flute and Violoncello, 6 s from the start) and `outtempo` (`tempo.mscz`, the tempo halved in measure 3, 9 s): the notes go to channel 1 for the Flute and 2 for the Violoncello; **the pitches on each channel are the real app's export, in order, and the times from the first note within 10 ms and 20 ms** (the web a few ms early or late against the export: the worklet's blocks and the page's own work); every note is ended, by its note off or, for the one still sounding at the stop, by the all notes off; at the stop, CC 123, CC 64 0 and the pitch bend at 8192 on each channel. The expression (CC 11) the engine plays also goes out, as on the desktop.
- `outpreview`: a note entered (N 5 C on `real-wizard.mscz`) is sent as it is heard, on the Flute's channel; a key of the MIDI keyboard played with nothing selected too.
- `outoff`: "No device" chosen writes `-1`, the output is closed and nothing is sent. `outunplug`: the chosen output unplugged, closed and nothing sent; plugged in again, it opens again (still the chosen one) and the notes go to it.
- `realapi`: Chrome's own Web MIDI, permission given: no output here, the app logs "MIDI outputs: none", and the box has "No device" only, as the real app's.

Regression on the new build: `npm test` 390 passed (1 skipped; 4 new in `tests/unit/webMidi.test.ts`), `tsc` no errors, `npm run test:e2e` 32 of 32, `keys/preferences.mjs` 8 of 8, and the sound of `rich-fixture.mscz` against the real app's audio export unchanged (`probe-audio.mjs`, `compare-audio.mjs`: 0.08 dB, pitch classes median 0.9999).

What is different, or not compared:

- **The real app's MIDI output was never run [not compared]:** the only output on this computer is the software synthesizer it leaves out, and there is no virtual port (loopMIDI, Windows MIDI Services tools: the user's decision, still open). What it would send was read in the tag; the web was compared with its MIDI export, which is another path (the score's events, not the engine's), so the pitches and times are compared, not the velocities and controllers.
- **The timing path:** on the desktop the engine's thread calls `midiOutShortMsg` as it renders; on the web the messages pass through the page's main thread, so a page busy drawing can delay them by a few ms more; both send ahead of the sound by the audio buffer.
- **Only while the audio engine runs:** the engine starts on the first click or key of a visit (item 1e), so nothing goes to the output before it, as no sound does.
- **The software synthesizer is known by its name** on the web; another browser that lists it under another name would show it.
- **Safari has no Web MIDI** (iPhone, iPad): "No device" only. **The permission** is the 2e4a question still open.
- **Not compared:** a real MIDI synthesizer or keyboard with an output, program changes on the output (the engine sets its programs inside FluidSynth, so none were seen in these runs), a piano (two staves in one synthesizer: the channel is the staff of the last note, as in the tag), more than 16 staves, and touch devices.

### Edit > Preferences > MIDI mappings: the page, the Assign dialog, the mappings kept between visits, and a mapped key's action (2026-11-12, item 2e4c)

**Status: the web has the real app's page Preferences > MIDI mappings, between Audio & MIDI and Video, as in the real app (the web had 14 pages; now 15, like it): "MIDI remote control", the 19 actions in the same order, with the same names, icons and "Inactive", "Assign MIDI mapping…", Clear and Clear all; the Assign dialog waits for a key or a control of the MIDI keyboard and shows "<device> > Note C4" or "CC 64"; OK writes the same `midi_mappings.xml` as the real app, byte for byte, in the five cases compared; the file is kept between visits and removed by Reset preferences, as in the real app; and a mapped key runs its action (the score after mapped keys for note input, duration, dot, tie, rest and undo is the real app's with the same actions by their keys, file by file). Note input's "Advance to next note on key release" is now checked by default, as in the real app (the module's stub said false). The real app never got a MIDI key here (no MIDI input, no virtual port).** One build.

**What the real app does [read in the tag, and run].** The module `src/framework/midiremote` (on in the desktop build) adds the page (`MidiDeviceMappingPreferencesPage.qml`, under `#ifdef MUSE_MODULE_MIDIREMOTE` in `preferencesmodel.cpp`), its models (`MidiDeviceMappingModel`, `EditMidiMappingModel`) and `MidiRemote`, which `MidiInputOutputController::onMidiEventReceived` asks first for every MIDI message: a note on or a controller mapped to an action dispatches the action and goes no further; anything else goes on to note input as before. The mappings are kept in `userAppDataPath()/midi_mappings.xml` (`%LOCALAPPDATA%\MuseScore\MuseScore4\midi_mappings.xml`), read at start (only the valid ones) and written on OK with all 19 actions (`writeMidiMappings`; XmlStreamWriter puts the closing `</Event>` and `</MidiMapping>` one level too deep); Reset preferences removes it. "MIDI remote control" (`[io] midi\useRemoteControl`, default true) only greys the list and the buttons: `MidiRemote::process` doesn't read it, so mappings work with it unchecked too [read; not run in either app]. While the Assign dialog is open, `MidiRemote` ignores every message (setting mode). The dialog's field shows the connected input's name and the key: with no device, as here, "No device > Note C4" for a mapping read from the file.

**What changed [run].**
- `overlay/SetupConfigure.cmake`: `MUSE_MODULE_MIDIREMOTE ON` for the web (the tag's code, page and models, unchanged).
- `overlay/src/framework/midiremote/internal/midiremote.cpp`: the tag's file, with the mappings file read, written and removed with Qt's file classes in Emscripten's file system at the same path (`/files/data/midi_mappings.xml`), because the web's IFileSystem (MemFileSystem) forgets everything at a reload; the bytes are the ones the desktop writes.
- `distr/keptfiles.js`: the file is kept in localStorage (`kept-file:/files/data/midi_mappings.xml`) with the settings and the workspaces, put back before the app starts, and forgotten when the app removes it.

**Against the real app [run].** `keys/midimap-real.ps1` (the real app started with a given `midi_mappings.xml` by `play-real.ps1 -midiMappings`, the page clicked, OK, and the file it left; `tests/fixtures/midi/mappings/mapped.xml`: Play on the note C4, Toggle 'Loop playback' on CC 64) and `keys/midimap-check.mjs` (the web, with the fake keyboard of `midi-check.mjs`), **29 of 29**:
- `page`: the page and the list scrolled to its end, the same 19 rows as the real app's (compared on the screenshots); Cancel writes nothing in either.
- `ok`: OK with no file: the file the real app writes, byte for byte (all 19 actions, Inactive).
- `assign`: Play selected, "Assign MIDI mapping…": the dialog "MIDI remote control" as the real app's (title, the action with its icon, the text, "MIDI mapping:", Add and Cancel); the key C4 on the keyboard shows "Test Keyboard > Note C4" (the real app, with no device: "No device > Note C4"); Add; the loop assigned CC 64 the same way; OK: **the file is the real app's with the same two mappings and OK** (`mapped`), byte for byte; after a reload the page shows them again, pixel for pixel as the page read from the same file.
- `persist`: the key C4 starts playback and CC 64 turns the loop on.
- `clear` (Play cleared) and `clearall`: the real app's files, byte for byte.
- `uncheck`: `[io] midi\useRemoteControl=false` in both; the list and the buttons greyed in both.
- `reset`: Reset preferences, the question answered Reset (Enter is Cancel in both): the file removed in both, the page all Inactive.
- `effect`: notes 21 to 24 and controllers 20 and 21 mapped to note-input, pad-note-8, tie, rest, pad-dot and undo; on `real-wizard.mscz`, the Flute's first rest, then those keys and the notes C D, dot, E, tie, rest, undo, F: **the saved score is the real app's after the same actions by their keys and the note input button** (4, C D, ., E, T, 0, Ctrl+Z, F), file by file.
- `advance`: Note input > MIDI devices > Real-time input modes: "Advance to next note on key release" checked, as in the real app's screenshot of item 2e4a (the web showed it unchecked before: the stub).

Regression on the new build: `keys/preferences.mjs` 8 of 8 (now 15 pages), `keys/midi-check.mjs` (items 2e4a and 2e4b) 79 of 79, `npm test` 392 passed (1 skipped; 2 new in `tests/unit/keptFiles.test.ts`), `tsc` no errors, `npm run test:e2e` 32 of 32. The pages after Audio & MIDI moved 36 px down in the web's list, as in the real app; the scripts that click them (`noteinput-check.mjs`, `import-check.mjs`, `braille-advanced-check.mjs`, `preferences.mjs`) have the new places.

What is different, or not compared:

- **The real app never got a MIDI key here [not compared]:** no MIDI input and no virtual port (the user's decision, still open). The real app's file for assigned mappings was compared by starting it with them; that a key runs its action was compared through the same actions by their keys. MMC messages (Play, Stop, Locate from a device's transport) and "Real-time advance" with "Advance to next note on key release" were not run on either side.
- **"MIDI remote control" unchecked doesn't stop the mappings** [read in the tag]: the same code on the web; not run on the real app.
- **Found on the way:** the real app's Reset preferences also deletes `shortcuts.xml` in `%LOCALAPPDATA%\MuseScore\MuseScore4` ("delete all custom shortcuts"). One run of `midimap-real.ps1 reset` deleted the one there (32 KB, written 2026-11-11 22:17 by a test run, at the same second as the `midi_mappings.xml` that holds no mapping: most likely the defaults); `play-real.ps1` now backs it up and puts it back.
- **Not compared:** touch devices, Safari (no Web MIDI: the page is there, the dialog waits for nothing), a real MIDI keyboard.

### Edit > Preferences > Audio & MIDI: Audio device, Buffer size, the low-pass filter and the Mixer option (2026-11-12, item 2e4d)

**Status: the Audio device box lists "System default" (it said "default") and then the browser's audio outputs by their names, as the real app lists "System default" and the Windows endpoints; the chosen output plays the web's sound (`AudioContext.setSinkId`), is kept in `[io] outputDevice` and is opened again after a reload; an output unplugged sends the sound back to the system's default, as the real app's controller does. A browser names the outputs only to a page with the microphone permission, and the page doesn't ask for it, so for most visitors the list is "System default" alone (a question for the user). "Use warmer instrument sound…" (the low-pass filter) and "Toggle track mute by showing/hiding instruments" already did what the real app does, now compared: the audio export with the filter on and off is the real app's with the same setting (-110 dB apart), and hiding an instrument saves the real app's `audiosettings.json`, with the option on and off. Different: no "Audio driver" row (one driver), and Buffer size shows the browser's size only (480).** One build.

**What the real app does [read in the tag, and seen].** `WasapiAudioDriver::updateAudioDeviceList` lists `{ "default", trc("audio", "System default") }` and then every active render endpoint by its friendly name; here, "System default" and "Alto-falantes (Realtek(R) Audio)" (`keys/midi-real.ps1 devbox`). The box calls `AudioDriverController::selectOutputDevice`, which closes the driver and opens it on the device; `activeSpecChanged` writes `[io] outputDevice` (nothing is written while it is "default", the default value). When the device list changes, `handleOutputDeviceChange` opens the driver again with the same spec, and if the device is gone, on "default" (which is then written). Buffer size lists 4096 down to the device's minimum (here 4096, 2048, 1024, 512, 256; `bufbox`), 1024 by default, and a change reopens the driver; "Audio driver" (WASAPI, ASIO) is shown because there are two (`visible: audioApiList.length > 1` in `AudioApiSection.qml`). "Sound equalizer" is the en_US translation of the tag's "Playback quality" (`musescore_en_US.ts`), and its box sets `[synthesizer] useSoundFontLowPassFilter` (default true), sent to the engine (`EngineConfigChanged`), where each FluidSynth sets `synth.iir-lowpass-filter.active`. "Toggle track mute…" is `[playback] mixer\muteHiddenInstruments` (default true): `PlaybackController::onPartChanged` mutes the part's tracks when it is hidden and unmutes them when shown. Unchecking both and OK writes those two keys as `false` (`tests/fixtures/audio-midi/real-uncheck-settings.ini`).

**What changed [run].**
- `overlay/src/framework/audio/driver/platform/web/webaudiodriver.*`: the list is "System default" (id `default`, the WASAPI text, translated) and the page's outputs (`Module.driver.outputDevices()`); `open` asks the page to play to the spec's device (`setOutputDevice`) and fails for one that isn't there, so the controller falls back to the default, as with WASAPI; the page tells the driver when the list changes (`_parityAudioOutputsChanged`, a new export), and the driver notifies the controller only when the list really changed.
- `distr/audiooutputs.js` (new): `enumerateDevices()` at start, on `devicechange` and when the microphone permission changes; only named outputs, without Chrome's "Default - …" and "Communications - …" entries (ids `default` and `communications`), which aren't devices. Nothing is asked.
- `distr/audiodriver.js`: `outputDevices`, `canChooseOutput` (`AudioContext.prototype.setSinkId`: Chrome and Edge 110+, not Firefox nor Safari, which then list "System default" only) and `setOutputDevice` (`setSinkId(id)`, `""` for the default; one chosen before the context exists is set when it is made).

**Against the real app [run].** `keys/audio-check.mjs` **21 of 21**:
- `page` (no microphone permission): nothing asked; the box opened shows "System default" only; Buffer size shows 480 only.
- `real` (Chrome's own devices, the microphone permission given): the page logs "audio outputs: Alto-falantes (Realtek(R) Audio)"; the box lists "System default" and "Alto-falantes (Realtek(R) Audio)", **the real app's list** (compared on the screenshots); chosen, the driver is closed and opened on it and `setSinkId` is called at once; OK keeps `[io] outputDevice=<Chrome's id>`; after a reload the driver opens on it again.
- `plug` (a fake device list, `setSinkId` recorded): headphones plugged in with the page open are listed; chosen, the sound goes to them; unplugged, back to the default (`setSinkId("")`); plugged in again, it stays on the default; the setting is back to "System default" (not written), as the real app's controller does.
- `uncheck`: `[playback] mixer\muteHiddenInstruments=false` and `[synthesizer] useSoundFontLowPassFilter=false`, as the real app.
- `hide` and `hideoff` (`mixer.mscz`, Layout, the Flute's eye, Ctrl+S): **the real app's `audiosettings.json`, byte for byte**: with the option on, the Flute's `soloMuteState` muted; off, no mute (`tests/fixtures/audio-midi/real-hide-on.mscz`, `real-hide-off.mscz`, from `play-real.ps1` with the same clicks, and `-ini` for off).
- The low-pass filter: `MuseScore4.exe -o` of `mixer.mscz` with the filter on and off (`real-export-wav.ps1 … "[synthesizer]useSoundFontLowPassFilter=false"`; the two differ by -11 dB, and off has 2.3 times the energy above 4 kHz and 8 times above 8 kHz: `keys/wav-brightness.mjs`), against the web's WAV export (`keys/export-audio.mjs`) with the filter on, off from the settings file (`INI=`), and turned off in Preferences with the engine running (`LOWPASS_TOGGLE=1`): **each is the real app's file with the same setting, -110 dB apart** (the same numbers in every band). This and the mute were already right before this item (the tag's code on both sides); they are now compared.

Regression on the new build: `npm test` 402 passed (1 skipped; 10 new in `tests/unit/audioOutputs.test.ts`), `tsc` no errors, `npm run test:e2e` 32 of 32, `keys/preferences.mjs` 8 of 8, `keys/midi-check.mjs` `outplay`, `notes` and `page` 15 of 15.

What is different, or not compared:

- **The outputs are named only with the microphone permission [run]:** without it Chrome gives one output with no id and no name, so the list is "System default" alone; the page doesn't ask (a question for the user). Firefox and Safari can't play to a chosen output at all.
- **No "Audio driver" row [run]:** the web has one driver, and the tag's QML hides the row then (the real app here shows WASAPI, with ASIO in the list).
- **Buffer size [run]:** the real app lists 4096 to 256 (1024 chosen) and reopens its driver at once; the web shows the browser's size (480, the `AudioContext`'s `baseLatency` at 48 kHz) and nothing else. A context's buffer is chosen only when it is made (`latencyHint`), and the engine lives in that context's worklet; Chrome also rounds what it is asked (1024 gave 960, 2048 gave 2400, 4096 gave 4320 here). A question for the user.
- **The device ids differ [by nature]:** the real app keeps the WASAPI endpoint id, the web Chrome's id for that site (it changes if the site's data is cleared, and the choice then falls back to "System default").
- **Not compared:** a second output device on this computer (the switch between two real devices was run with the fake list), the sound actually coming out of the chosen device, and the default device changed in Windows while playing.

### Edit > Preferences > Shortcuts: the shortcuts kept between visits, Import and Export with the browser's pickers, and a defined key's action (2026-11-12, item 2e5a)

**Status: the page already listed the actions and its Define…, Clear and Reset to default already worked, but nothing it did lasted: the app wrote `shortcuts.xml` into its in-memory file system, gone at the next visit, and Import and Export did nothing (the tag's code asks for a path at once, which a browser can't give). Now the file is written where the real app writes it (`userAppDataPath()/shortcuts.xml`, `/files/data/shortcuts.xml` on the web), kept by the page between visits and read at start; Import asks with the browser's open picker and the file becomes the user's at once, as in the real app; Export asks with the browser's save picker (the real app's filter, no name) and writes the real app's bytes; Reset preferences removes the file, as in the real app. Against the real app, after the same clicks: the same shortcuts for every action both apps have, the exported file byte for byte but for one entry, the imported file byte for byte, and a score edited with a defined key is the real app's. Different: 22 actions of the real app don't exist on the web (Help menu, plugins, MuseSampler, update, restart), so they are not in the list nor in the file.** One build.

**What the real app does [read in the tag, and seen].** `ShortcutsRegister` reads the app's default shortcuts (a resource) and the user's `shortcuts.xml` at start and merges them. The page (`ShortcutsModel`) lists every action that may have a shortcut, sorted by its title; Define… opens "Enter shortcut sequence" (the key pressed is shown; a key another action has gives "This shortcut is already assigned to: …", and Save then asks "Reassign shortcut", whose OK takes the key from the other action); Clear and Reset to default change the list only. OK in Preferences calls `apply()` on every page, and the Shortcuts page then writes `shortcuts.xml` with every action of its list, in the list's order (528 entries here), even with nothing changed; Cancel writes nothing. Import (`selectOpeningFileSync`, "Import shortcuts", the home folder, "MuseScore Studio shortcuts file (*.xml)") copies the file over the user's at once and reloads (Cancel in Preferences doesn't undo it). Export (`selectSavingFileSync`, "Export shortcuts", the home folder, the same filter, an empty name: seen in the Windows dialog) writes the register's list (270 entries here). Reset preferences calls `reset()` on every page, and the Shortcuts page removes `shortcuts.xml` (`resetShortcuts`). There was no `shortcuts.xml` on this computer; `play-real.ps1 -shortcuts` starts the app with a given one (or none) and keeps what it left.

**What changed [run].**
- `overlay/src/framework/shortcuts/internal/shortcutsregister.cpp` (a copy of the tag's, the changes marked "parity overlay (item 2e5a)"): on the web the user's file is read, written, copied (Import) and removed with Qt's file classes in Emscripten's file system, at the same path, as `midi_mappings.xml` since item 2e4c; the app's own defaults are read as before. On the web the app's `IFileSystem` is `MemFileSystem`, whose files are gone at each reload, and whose `copy` of a file it doesn't have would have stopped the app.
- `overlay/src/framework/shortcuts/qml/Muse/Shortcuts/shortcutsmodel.cpp`: Import asks with `selectOpeningFile` (the browser's picker answers later, with the file put into the app's file system), then imports as the tag does; Export writes the same bytes with `exportToFile` to a file of the app's, and hands them to the page (`Module.saveFileFromApp`, with the title, the filter and `shortcuts.xml` for a download), during the click on Export.
- `distr/keptfiles.js`: `/files/data/shortcuts.xml` kept in localStorage with the other kept files (`kept-file:/files/data/shortcuts.xml`), put back before the app starts and forgotten when the app removes it. `distr/exportfiles.js`: `createAppFileSaver` (the save picker with the app's filter as `keptpicks.js` reads it, no name, `startIn: 'documents'`; a download without the picker; a button when the browser wants a fresh click). `site/index.html`: `Module.saveFileFromApp`.

**Against the real app [run].** `keys/shortcuts-real.ps1` (the real app, one run per case, `play-real.ps1 -shortcuts`) and `keys/shortcuts-check.mjs` **36 of 36** (the pickers stood in for: the open picker gives `defined.xml`, the save picker keeps what is written; the real app's files in `tests/fixtures/shortcuts`):
- `page`: Cancel keeps no file, as the real app.
- `ok`: OK with nothing changed: the web's file has the same standard key and sequences as the real app's for each of the **506 actions both have**. The real app's has 22 more (below). The order is the same but for 19 places among the actions with no title (the `nav-*` actions), which keep the order the actions were registered in (a hash table's order, as the tracks of item 1d).
- `define`: "accidental: flat" typed in the search field, Define…, Ctrl+Alt+K, Save, OK: `flat-post` is `Ctrl+Alt+K` in both, and every other action as the real app's; nothing kept before OK; after a reload the page shows the new shortcut. The real app's file is `tests/fixtures/shortcuts/defined.xml`.
- `conflict`: Shift+V (accent's) for flat: the same warning and the same question "Reassign shortcut" in both; after OK: flat has Shift+V and `add-sforzato` (accent) none, in both.
- `clear` (accent cleared) and `reset` (flat back to its default, none, from `defined.xml`): the real app's files, as data.
- `export` (from `defined.xml`): the save picker is asked with "MuseScore Studio shortcuts file" (`.xml`), no "all files", no name; the bytes written are **the real app's exported file byte for byte once its entry for `multiwindows-dev-show-info` (an action of a module off on the web, in the app's default file) is left out** (19,520 of its 19,602 bytes); the user's file is left as it was.
- `import`: the open picker is asked with the same filter; the user's file becomes `defined.xml` **byte for byte at once, as in the real app**, the list shows Ctrl+Alt+K at once, and Cancel in Preferences leaves it, as in the real app.
- `resetprefs` (from `defined.xml`): Reset preferences, Reset: the file is removed and no longer kept, as in the real app.
- `effect` (from `defined.xml`): `real-wizard.mscz`, the Flute's first rest, 5, C D E, Esc, Ctrl+Alt+K, Ctrl+S: **the real app's score with the same keys, file by file** (the E flattened: an `accidentalFlat`, pitch 75).

The same check with `tests/fixtures/shortcuts` as the real app's folder (`ok`, `import`, `export`) 13 of 13. Regression on the new build: `npm test` 407 passed (1 skipped; new: the shortcuts file in `tests/unit/keptFiles.test.ts`, `createAppFileSaver` in `tests/unit/exportFiles.test.ts`), `tsc` no errors, `npm run test:e2e` 32 of 32, `keys/preferences.mjs` 8 of 8, `keys/midimap-check.mjs` `ok`, `persist` and `reset` 10 of 10 (the other file kept in `/files/data`). The app was built once (`JOBS=4`, default memory limits, `memory-guard.ps1` at 900 MB, `docker exit 0`).

What is different, or not compared:

- **22 actions of the real app aren't on the web [run]:** `about-musescore`, `about-musicxml`, `about-qt`, `accessibility-statement`, `ask-help`, `online-handbook`, `check-update`, `restart`, `revert-factory`, `manage-plugins`, `musesampler-check`, `musesampler-reload`, `multiwindows-dev-show-info` and nine plugin actions (`action://extensions/...`). They are registered by modules or menus the web doesn't have (the Help menu, plugins, MuseSampler, update, multiple windows), so the page doesn't list them ("About MuseScore Studio…", "About MusicXML…", "About Qt…" and "Accessibility statement" are the first rows in the real app) and the files don't have them; a file from the real app imported on the web keeps them (the web ignores them, as the tag does with an unknown action).
- **The order of the untitled actions in the file [run]:** see `ok`; it has no effect (the file is read as a list of actions).
- **Where the pickers start [by nature]:** the real app's dialogs start in the home folder; a browser's picker can only be asked to start in a known folder (Documents), and then remembers the last one. Firefox and Safari have no save picker: Export downloads `shortcuts.xml`.
- **Import keeps a copy of the picked file for a day [run]:** the page's picker for a file of the app keeps what was picked (item 2e2b2, `kept-picked-files`), and lets go of it after a day, since no setting names it.
- **Not compared:** a key typed on the computer's own keyboard into the Define… dialog (Playwright's keys; the Chrome reserves some keys, such as Ctrl+N and Ctrl+T, item 2f2); the browser's real pickers (stood in for); another tab of the same site changing the shortcuts at the same time (the other tab sees them after a reload, as `MuseScore4.ini` since item 1f).

### Uncompressed score folders (.mscx): File > Open and File > Save as "Uncompressed MuseScore folder" (2026-11-12, item 2g)

**Status: before, File > Open of a `.mscx` read the main file alone (the app's in-memory file system had no folders), so a score of MuseScore 4 lost its style and its parts, and Save as had no folder type. Now the page asks the browser for the folder of the `.mscx` (the folder picker, started where the file is), gives the app what the real app reads of it, and the app opens it as the real app does; File > Save of such a score writes the folder back; File > Save as (and Save a copy, Save selection) offers "Uncompressed MuseScore folder (experimental)", and the app saves the score into a folder of that name as the real app does. Against the real app: the folder saved by the web is the real app's, file by file (but for the thumbnail); a folder opened on the web and saved as `.mscz` is the real app's `.mscz` of the same folder; the same keys on a folder opened in both, then Ctrl+S, give the same folder. Different: the browser's way of asking (a folder picker after the file picker, and a click on a button of the page when Chrome wants one).** One build.

**What the real app does [read in the tag, and run].** A `.mscx` is opened with `MscIoMode::Dir`: `MscReader`'s `DirReader` takes the folder of the main file as the container and reads `score_style.mss`, `META-INF/container.xml`, `Excerpts/<n>/…` (each part with its style and settings), `Pictures/…`, `Thumbnails/thumbnail.png`, `audiosettings.json`, `viewsettings.json`, `automation.json` and `chordlist.xml` next to it. Save as with "Uncompressed MuseScore folder (experimental) (*.)" and a name makes `<name>/<name>.mscx` (`OpenSaveProjectScenario::askLocalPath`), and `NotationProject::doSave` writes the folder into `<name>_saving` (`DirWriter`) and moves each entry of it into the folder, replacing the one there (`FileSystem::move`), leaving what it didn't write. `MuseScore4.exe -o parts/parts.mscx real-parts-openall.mscz` gives 15 files (`tests/fixtures/folders/parts`); the title of such a score is "parts.mscx", with its suffix (`NotationProject::displayName`: only a `.mscz` loses it). Save as of a folder score suggests `<folder>.mscz` next to the folder (`defaultSavingFilePath`).

**What changed [run].**
- `overlay/src/framework/global/io/internal/memfilesystem.{h,cpp}` (the app's file system on the web): folders, as the desktop's `FileSystem` has them: `makePath`, `exists` and `entryType` of a folder, `scanFiles` in the four modes with name filters, `remove` (also `onlyIfEmpty`), `clear`, `copy` and `move` of a folder with what is in it (replacing, as the desktop), and `absolutePath` giving the folder of an entry (it gave the entry itself, and `DirWriter` would have made each file a folder too). Before, `makePath` and `scanFiles` were "not implemented", so a Dir-mode save failed and the reader saw no parts.
- `overlay/src/web/appjs/webapi.{h,cpp}`, `overlay/src/app/webapi_export.cpp`, `exported_functions.cmake`: `_writeAppFile` and `_removeAppFolder` (the page puts the folder's files where the app reads them), `_saveScoreFolder(from, to, mode)` (the app saves the score again into `<folder>/<name>.mscx`: Save as makes it the score's, Open recent moved to it; a copy or a selection leaves the score as it was), and `onProjectSaved` gives the page the files of the folder for a `.mscx` save (`Module.onProjectSaved(data, path, mode, files)`; `distr/muapi.js` now passes the fourth argument). The autosave of a folder score is a folder too (`<folder>.autosave`) and isn't kept by the page.
- `distr/scorefolders.js` (new): what of a folder the app reads (from a folder handle, or from an `<input webkitdirectory>`), the folder written as `doSave` moves its entries in, a stored `.mscz` (zip) of the folder for a browser that can't write one, and the files given to the app. `distr/keptscores.js`: a folder kept for Open recent by a handle to the folder, under `/mu/files/<id>/<folder>/<main>.mscx`. `site/index.html`: File > Open, the Open button, a dropped `.mscx` and Open recent ask for the folder (Chrome: `showDirectoryPicker` started in the file's folder; then `resolve()` checks the file is at its top); Save as offers the folder type (`.mscx`) when the browser has the folder picker; picked, the empty file Chrome made for it goes, the page asks where the folder goes (started there), makes it, and writes what the app saved; File > Save writes the folder back (Chrome asks before a page writes where it was let read). When Chrome refuses a picker because the click is too long ago, a button of the page asks for one, and the keyboard goes back to the app afterwards (it stayed on the page's body, where no key reached the app, even after a click on the score).
- `keys/play-real.ps1`: a `.mscx` score copies its folder and opens its main file.

**Against the real app [run].** `keys/folders-check.mjs` **40 of 40** (Chrome's pickers stood in for by ones answering with handles of the page's private file system, OPFS, into which the real app's folders are put; as Chrome, the save picker makes the file at once, empty; the folder picker answers once with Chrome's "user gesture" error, so that the button is used):
- `open`: `parts/parts.mscx` by the Open button and the folder picker (the button first): the picker starts where the file is, to read; the app gets the 15 files the real app reads (not a `notes.txt` of the folder); the title is "parts.mscx", as in the real app; kept for Open recent by the folder. Saved as `.mscz`: **the real app's `.mscz` of the same folder (`MuseScore4.exe -o parts-from-folder.mscz parts/parts.mscx`), file by file, the two parts in it**; the save picker offers "MuseScore file" and "Uncompressed MuseScore folder (experimental)", "parts.mscz" suggested.
- `cancel` and `notin`: the folder picker cancelled, or a folder without the file: nothing opens, and the page says why.
- `saveas`: `real-parts-openall.mscz`, Save as, folder type, "parts": **the folder is the real app's (`MuseScore4.exe -o parts/parts.mscx`), file by file**; the empty `parts.mscx` the save picker made is gone; the score is the folder's (title "parts.mscx", saved), and Open recent lists `…/parts/parts.mscx` first, not the file saved first. Then N 5 C D on the Flute and Ctrl+S: the folder written again, no picker, the parts still in it.
- `save`: `wizard/wizard.mscx` (the real app's folder of `real-wizard.mscz`), the keys of `keys/editor/keys-web.txt`, Ctrl+S: **the folder the real app saved with the same keys on the same folder (`play-real.ps1` with `keys/editor/keys-real.txt`, kept in `tests/fixtures/folders/real/wizard-keys`), file by file, the main file but for the element ids.**
- `recent`: after a reload, File > Open recent opens the folder again from its kept handle.
- `copy`: Save a copy with the folder type: the real app's folder, and the score stays the `.mscz`.
- `input` (no Chrome pickers, as Firefox and Safari): the file input, the page's button and an `<input webkitdirectory>` open the folder; File > Save downloads `parts.mscz`, the folder zipped, whose files are the real app's folder.

Regression on the new build: `npm test` 423 passed (1 skipped; new: `tests/unit/scoreFolders.test.ts`, and folders in `keptScores.test.ts`), `tsc` no errors, `keys/check-save.mjs` 33 of 33, `keys/file-menu.mjs` 33 of 33, `keys/templates-check.mjs` `files`, `list` and `firstscore` 9 of 9 (the app's data folder, read through the same file system), `keys/autosave-check.mjs` `timer` 10 of 10. The app was built once (`JOBS=4`, default memory limits, `memory-guard.ps1` at 900 MB).

What is different, or not compared:

- **The way of asking [by nature]:** the real app's Open dialog gives it the folder of the `.mscx`; a browser gives a page the file only, so a folder picker follows the file picker (Chrome then asks "Let site view files?"), and when Chrome wants a fresh click a button of the page asks for it. Save as with the folder type: the save picker (the type shows as "(*.mscx)", where the real app's is "(*.)"), then the folder picker for where the folder goes (Chrome asks "Let site edit files?"), and File > Save asks once before writing to a folder the page was only let read. If the user picks another folder than the one the save picker was in, the empty file the save picker made there stays.
- **Save as of a folder score starts where the browser last saved** (the browser can't start in the folder above a handle; the real app starts next to the folder).
- **Firefox and Safari [run, by stand-in]:** they open a folder with `<input webkitdirectory>` (after a click on the page's button), have no folder type in Save as (no save picker), and File > Save of a folder score downloads it as one `.mscz` (a zip of the same files). A phone or a tablet with neither opens the `.mscx` alone, as before.
- **The autosave of a folder score [read in the tag]** is a folder (`<folder>.autosave`), which the page doesn't keep between visits (item 2e3 keeps one file).
- **A folder dropped on the page** isn't opened (what the real app's window does with one was not tried); a dropped `.mscx` goes the way of File > Open (not tried).
- **Not compared:** the real browser dialogs (stood in for), a score with images (`Pictures/`), a folder from before MuseScore 4 (the main file alone; read by the same code), and the touch screens.

### The Home page: the "Home | Score" tabs and Scores, with the recent files (2026-11-12, item 2i1)

**Status: before, the web had no Home page: the app always started on an empty score page, File > Close left an empty score page, and the top row had the web target's own "Notation | Dev" tabs. Now the top row starts with the real app's main toolbar ("Home | Score"), the app starts on the Home page as the real app does (Start empty, Start with new score, a session to restore), File > Close goes back to it, and the Home page has the real app's menu at the left and its Scores section: "New & recent" as a grid of cards ("New score", then each recent file with its thumbnail, its name and how long ago it changed) or as a list (with the time and the size), the search, the card's menu (Open, Show in File Manager, Remove from recent files list), "New" and "Open other…". Against the real app with the same three recent files: the same cards and thumbnails, the same list, search, menu and removal, the same pages after a click, Close and the tabs. Hidden on the web, waiting for the user: My accounts, MuseSounds, "My online scores", "Score manager (online)" and "Convert…" (they need MuseScore.com or the Muse Hub). Later parts of item 2i: Publish, Learn and Plugins.** One build.

**What the real app does [read in the tag, and run].** The window's main toolbar (`MainToolBar.qml`, `maintoolbarmodel.cpp`) has Home, Score and Publish (DevTools only in its dev mode); Score is bold while a score is open. The Home page (`HomePage/HomePage.qml`, `musescore://home`) is a dock page: the menu (`HomeMenu.qml`: the account button, "My accounts" when signed out; Scores, Plugins, MuseSounds, Learn) in a panel 260 px wide, 76 px with icons only when the window is narrower than its minimum width plus 184; and the chosen section in the middle, made anew each time the page loads. Scores (`project/qml/MuseScore/Project/ScoresPage.qml`): the title, the search, the tabs "New & recent" and "My online scores", the grid and list buttons (the choice kept in `[project] homeScoresPageViewType`), the recent files (`RecentScoresModel`: the "New score" item, then each file of `recent_files.json` with its size, `fileSystem()->fileSize`, and the time of change, `FileInfo::lastModified`, written as "Today", "Yesterday", "N days ago"…; the thumbnail read from the file by `RecentFilesController::thumbnail`, `Thumbnails/thumbnail.png`, cached by the time of change; a placeholder of the format for a file without one), and at the bottom "Score manager (online)", "New", "Convert…" and "Open other…". The app starts on the Home page with Start empty, Start with new score (then File > New) and Recovery, and on the score's page with Continue last session and Start with score (`StartupScenario::startupPageUri`); `ProjectActionsController` opens the Home page after File > Close and when Continue last session has no recent file. Run with `keys/home-real.ps1` (`play-real.ps1 none`, three recent files copied into the case's folder): `views` (the grid, the menu of a card, the list, the search "lyr"), `remove` (Remove from recent files list, `recent_files.json` after; `play-real.ps1` now copies it to `recent.after.json`), `open` (a click on a card opens the score, with the Score tab; then Ctrl+W, the Home page again; a MuseScore.com promotion may come up over the score, closed with Esc) and `start` (no recent file).

**What changed [run].**
- `overlay/src/web/appshell/qml/Main.qml`: the page shown (`currentPageUri`, as the dock window's), set by the page asked for (`InteractiveProvider.onRequestedDockPage`, with its parameters for the Home page); the Home page and the score's page in the StackLayout, in place of the score's page and the "Dev" frame; the main toolbar where the "Notation | Dev" tabs were, in the same 300 × 32 px, so that the rest of the row and the frames below stay where they were (every position used by the scripts); on the Home page the row has only the main toolbar, as on the desktop (the notation toolbar, the playback controls and Undo/Redo are the score page's).
- `overlay/src/web/appshell/qml/MainToolBar.qml` and `view/maintoolbarmodel.{h,cpp}` (new): the tag's, with Home and Score (Publish is item 2i2), and a tab opening its page through the app's interactive (the desktop's `api.launcher.open`). `appshellmodule.cpp` registers `musescore://home`, as the desktop's.
- `overlay/src/web/appshell/qml/HomeFrame.qml` and `HomeMenu.qml` (new): the tag's `HomePage.qml` without the dock module (the same widths and rule for icons only; the middle made only while the page is the current one, so each visit to it reads the list again, as the desktop's page does) and the tag's `HomeMenu.qml` with Scores only, the account button's place kept (so Scores is where it is on the desktop).
- `overlay/src/project/qml/MuseScore/Project/ScoresPage.qml`: the tag's, with "My online scores" (its view is the cloud module's stub on the web, without the signals the page connects: the file would not load), "Score manager (online)" and "Convert…" hidden, marked "parity overlay (item 2i1)"; the tab kept in the settings is neither read nor written.
- `overlay/src/web/appshell/internal/startupscenario.cpp`: the start page of the desktop (`startupPageUri`); the page's own starts are the desktop's command line and Recovery (a file: the score's page; File > New and a session to restore: the Home page).
- The size, the time of change and the thumbnail of a recent file: a page can't read a file of an earlier visit without a click (the browser asks), so the page keeps them with the file's handle (`distr/keptscores.js`: `scoreInfo`, from the browser's `File` and from the bytes, a small zip reader for `Thumbnails/thumbnail.png`, stored or deflated, or from the files of an uncompressed folder; kept in the same IndexedDB record), each time it opens or saves the file (`site/index.html`), and the app asks for them (`Module.keptScoreInfo`, `Module.keptScoreThumbnail`; `overlay/src/project/qml/MuseScore/Project/internal/ScoresPage/recentscoresmodel.cpp` and `overlay/src/project/internal/recentfilescontroller.cpp`, which also resolves the thumbnail on the next turn of the event loop: resolved in the promise's body, it would be lost).

**Against the real app [run].** `keys/home-check.mjs` **44 of 44** (the last full run 43 of 44: the check that a thumbnail has ink counted only cells darker than 200 of 255, and the thin staff lines of real-lyrics, scaled down, came out lighter in that run; with 230, the white of an empty card, `views` again 12 of 12; Chrome at 1600×1000, a profile per case; the three files opened by the page's Open button, one visit each, testHello.mxl, real-lyrics.mscz, triumph.mscz, so the list is the real app's order; the next visit is the one compared; Chrome's picker stood in for by one answering with files of the page's private file system):
- `start`: the app starts on the Home page; the "New score" card is the real app's (scaled to the same size and to gray, mean difference 1.7 of 255).
- `views`: the four cards are the real app's (New score 1.7; triumph 8.0 and real-lyrics 6.1, the thumbnails, the same pictures at another resolution; the MusicXML placeholder 2.2); the names ("triumph", "real-lyrics", "testHello.mxl") and "TODAY" under each, by eye; the menu of a card has the real app's three items; the list view has the real app's columns and values (TODAY; 99 KB, 49 KB, 990 bytes), by eye, and is kept in the settings (`homeScoresPageViewType=1`, as the real app writes it); the search "lyr" leaves real-lyrics alone, as in the real app.
- `remove`: "Remove from recent files list" on triumph: Open recent kept by the page is real-lyrics, testHello.mxl, the real app's list after the same (`recent.after.json`).
- `open`: a click on triumph opens it on the score's page (title "triumph - Notavia"); File > Close shows the Home page again, as in the real app.
- `buttons`: "New" opens the New score dialog, Cancel leaves the Home page; "Open other…" asks the browser's picker with the score types ("All supported files" first); the Score tab shows the score's page with no score, and Home the Home page again.
- `modes`: Start with new score: the New score dialog over the Home page; Continue last session: triumph.mscz on the score's page.
- `tablet` (the iPad upright, touch): the Home page with the menu as icons only and one column of cards; a tap on triumph opens it.
- A visit that ends with an imported file open (unsaved) leaves an autosave, and the next visit asks "The previous session quit unexpectedly" over the Home page, as the real app's Recovery does.

Unit tests: `tests/unit/keptScores.test.ts` (the thumbnail out of a .mscz, stored and deflated; the info from a File, from bytes and from a folder; kept with the handle, given to the app, there at the next visit, let go with the file). `npm test` 427 passed (1 skipped), `tsc` no errors. Regression on the new build (the app now starts on the Home page, and the top row's tabs changed): `keys/check-save.mjs` 33 of 33, `keys/file-menu.mjs` 33 of 33, `keys/general-check.mjs` 32 of 32 (Program start), `keys/touch-check.mjs` 22 of 22, `keys/drawers-check.mjs` 22 of 22, `keys/workspaces-check.mjs` 21 of 21. The app was built once (`JOBS=4`, `MEM_LIMIT=5g`, `memory-guard.ps1` at 900 MB).

What is different, or not compared:

- **Hidden, waiting for the user [by choice, see "Exceções a confirmar"]:** My accounts (its place is kept, empty), MuseSounds, "My online scores", "Score manager (online)" and "Convert…", which need the MuseScore.com account, the cloud or the Muse Hub (the web has none of these modules). Plugins and Learn come in later parts of item 2i, and Publish in the main toolbar with its page (2i2).
- **"Show in File Manager" [run]:** the real app's item shows the file in Explorer ("Show in Explorer" on Windows). A page can't do that; on the web the item is "Show in File Manager" (the text the tag gives a system that isn't Windows or macOS) and does nothing (no tab, no error). A question for the user.
- **The thumbnail, the size and the time are those of the last time the page opened or saved the file** [by nature]: the real app reads the file each time it shows the page, so a file changed by another program shows its new thumbnail; on the web, until the page opens it again. A file of an earlier version of the page (kept without them) shows the placeholder, no size and no time until it is opened again.
- **The text of the cards** is in the web's font (DejaVu Sans), not Segoe UI (the font list is an exception already accepted, item 2e2b2).
- **Not compared:** the narrow window of the real app (icons only; the web follows the same rule, run on the iPad), the keyboard navigation of the page, "My templates", a score from the cloud, a file that is no longer there, and the real browser dialogs (stood in for).

### The Publish tab and its page (2026-11-12, item 2i2)

**Status: before, the web's main toolbar had Home and Score only. Now it has the real app's third tab, Publish, and its page: the publish toolbar (Print… and Export…), the score drawn as it prints (page view; no selection, no frames, no layout break marks, no invisible elements) and the status bar, with no panels and no note input bar; the score can't be edited there. Against the real app: the same page with and without a score, the same behaviour of a click and a key there, page view on Publish and the score's own view back on Score, and the two buttons. Left out, waiting for the user: "Publish to MuseScore.com…" and "Share on Audio.com…" (accounts and uploads to MuseScore.com and Audio.com). Found on the way and fixed: on a narrow window or a tablet, the tabs of the top row could not be clicked or tapped on their lower half.** Two builds (the second for the fix).

**What the real app does [read in the tag, and run].** The main toolbar (`maintoolbarmodel.cpp`) has Home, Score and Publish, always (Publish with no score too). Publish opens `musescore://publish` (`PublishPage/PublishPage.qml`, a DockPage registered in `appshellmodule.cpp`): the same top row as the score page (the notation toolbar, the playback controls, Undo/Redo), the publish toolbar under it (`PublishToolBar.qml`, `publishtoolbarmodel.cpp`: `print`, `file-publish` with the description "Share this score and its audio on MuseScore.com", `file-share-audio` with "Share the audio from this score on Audio.com", and `file-export`, each with its title), the central `NotationView { publishMode: true }` and the status bar. In publish mode the notation view lays the score out in page view (`AbstractNotationPaintView::onLoadNotation`) and paints it as printing (`paintView(..., isPrinting)`); the UI context is `UiCtxPublishOpened` (`uicontextresolver.cpp`), so every action of the context "score open" (editing, note input, Parts, Mixer, Undo, Redo) is off, while the playback controls, the status bar and the toolbar's actions (`UiCtxAny`) work. A DockPage loads its central only while it is visible (`DockPage.qml`), so the score page's notation view is made anew when the Score tab is shown again, and its `onLoadNotation` sets the score's own view mode again. Run in the real app (`keys/publish-real.ps1`, maximized at 125 %): `page` (a note selected on Score, then Publish: the page as described, the selection not drawn but kept, the status bar describing it; a click on measure 2 makes a range selection, not drawn; Up changes nothing; the tooltip of "Publish to MuseScore.com…" is its title and the description; Score draws the selection again); `cont` (Score in continuous view; Publish shows page view and its status bar says "Page view"; Score shows continuous view again); `export` (Export… opens the Export dialog; "Publish to MuseScore.com…" asks "You are not signed in — Log in to MuseScore.com to save this score to the cloud" with Save to computer, Log in and Cancel; "Share on Audio.com…" "Log in or create a new account on Audio.com to share your music", with Create account, Log in and Cancel); `none` (no score: an empty page, the four buttons and the playback controls disabled). Also seen: choosing continuous view in the Publish page's status bar shows it there, and Score keeps it.

**What changed [run].**
- `overlay/src/web/appshell/view/maintoolbarmodel.cpp`: the Publish item, as the tag's; `appshellmodule.cpp` registers `musescore://publish`, as the desktop's.
- `overlay/src/web/appshell/qml/PublishFrame.qml` (new): the tag's `PublishPage.qml` without the dock module: the publish toolbar in a row of 32 px with the dock separator under it, the `NotationView` named "PublishNotationView" in publish mode, and the status bar; all of it made each time the page is shown and let go when it is left, as the desktop loads a page's central. `Main.qml` shows it as the third page of the StackLayout (the top row stays as on the score page, as the desktop's).
- `overlay/src/web/appshell/qml/PublishToolBar.qml` (the tag's) and `view/publishtoolbarmodel.{h,cpp}` (the tag's model, with `file-publish` and `file-share-audio` left out, see below). `PublishPageModel::restoreScoreViewMode`: the web keeps the score page's notation view, so each time the score page is shown the score's own view mode is set again, as the desktop's new view does.
- The scroll bars of the top row (`Main.qml`), of the note input bar (`NotationFrame.qml`) and of the publish toolbar: `interactive: false`. On a window narrower than 1050 these rows scroll sideways (item 2f3), and the scroll bar (8 px thick with 4 px of padding) lay over the lower 16 px of the row as a control, taking the clicks and taps meant for the buttons there: the Home, Score and Publish tabs could not be clicked on their lower half, nor tapped on the iPad. The bar is still shown while the row scrolls; the row is scrolled by dragging it, as before.

**Against the real app [run].** `keys/publish-check.mjs` ****34 of 34** (the full run 32 of 34: the two failures were places of the script itself, the toolbar's empty row taken at the desktop's place on the iPad and past the right edge of the 1000 px window; with the places fixed, the same screenshots pass, checked again on them without running the app)** (Chrome at 1600×1000, a profile per case; the same checks of drawn things made on the real app's screenshots, at their positions):
- `none`: the Publish tab with no score: an empty page (no white, no ink), as the real app's; Print… and Export… do nothing; the Score tab the score's page.
- `page`: the score's page draws the selection and the layout break marks (the real app's too); the Publish page draws neither (the real app's neither), and no panels; a click on measure 2 and Up change no pixel inside the view (the view's focus frame appears, as in the real app); Score draws the selection (now measure 2) and the marks again; the score unchanged.
- `cont`: continuous view on Score, page view on Publish, continuous again on Score, as in the real app's screenshots.
- `buttons`: the toolbar has Print… and Export… only; Print… gives the page the score's PDF to print (3 pages, "triumph"; File > Print, item 2d); Export… opens the Export dialog, Esc closes it.
- `tablet` (the iPad upright, touch): a tap on the Publish tab shows the page, a tap on Export… opens the dialog.
- `narrow` (1000×800): a click on the lower half of the Publish, Home and Score tabs reaches each.

By eye, the screenshots side by side: the top row (the main toolbar with Publish selected, Parts and Mixer greyed, the playback controls on, Undo and Redo greyed), the publish toolbar's buttons with their icons and titles ("Print…", "Export…"), the score's tab, and the page placed at the left of the view, as in the real app.

Regression on the new build: `npm test` 427 passed (1 skipped). The browser regression scripts of the earlier items (check-save, file-menu, home-check, drawers-check, touch-check) were not run: the system ran short of memory and stopped a background task during this item, and the project's rule is not to start heavy work again after that. The two changes they would cover (the main toolbar's third tab, and the row scroll bars that no longer take clicks) are covered by `none`, `tablet` and `narrow` above, and the positions of the Home and Score tabs did not change.

What is different, or not compared:

- **"Publish to MuseScore.com…" and "Share on Audio.com…" are not in the toolbar [by choice, waiting for the user, see "Exceções a confirmar"]:** they need a MuseScore.com or Audio.com account and upload the score and its audio there (the cloud module, off on the web; the same exception as File > Save to cloud and Publish online, item 2h).
- **The status bar of the Publish page is always shown** [read in the tag]: View > Status bar shows and hides the score page's (`toggle-statusbar`); the Publish page's is a dock of its own, not compared.
- **The keyboard navigation of the page (Tab, F6) and the tooltips of the web's buttons** were not compared.
- **The top row on the Publish page has no separator line under it**, as on the web's score page (the real app has a line under the main row; a difference of the web's shell since before this item). The publish toolbar has its separator, as the real app's.

### The Home page's Learn section (2026-11-12, item 2i3)

**Status: before, the web's Home page had Scores only (the `learn` module was off). Now its menu has Learn, with the real app's page: the title, the search, the tabs "Get started" and "Classes"; "Get started" lists the videos of the playlist the real app downloads (the same 34 videos, in the same order: the thumbnail from YouTube, the title, the author and the length), a click on one opens it on YouTube in a new tab, and without the list the page says "Sorry, we are unable to load these videos right now"; "Classes" is the real app's page about Marc Sabatella's course, with its button. Against the real app: the same videos and thumbnails, the same search result, the same Classes page. Found on the way and fixed: thumbnails downloaded by Qt Network broke the app's memory about one time in two when a search changed the list. A question for the user (third-party network and the Classes promotion), without blocking.** Two builds (the second for the fix).

**Where the lists come from [read in the tag, and run].** `LearnService::refreshPlaylists` (`src/framework/learn/internal/learnservice.cpp`) downloads two JSON files at the start (`onDelayedInit`) and each time the Learn page loads (`LearnPageModel::load`), with the app's network manager, from the addresses of `src/app/configs/learn.cfg`: `https://s3.amazonaws.com/extensions.musescore.org/4.0/learn/started_playlist.json` and `advanced_playlist.json` (".test" copies with `[learn] getPlaylistsTestMode`), Muse Group's Amazon S3 bucket, kept up to date by a workflow of the MuseScore repository (`update_learn_playlists.yml`, from YouTube playlists). Each item has a title, an author, a YouTube address, a thumbnail on `i.ytimg.com` and a length; the list of the user's locale is used if there is one, otherwise "default" (today only "default": 34 videos in "Get started", 4 in "Advanced", whose tab is commented out in the tag, issue 14886). A click opens the video's address in the system's browser (`api.launcher.openUrl`). "Classes" (`ClassesPage.qml`, `classes_enabled` in learn.cfg) is text and a picture inside the app (`marc_sabatella.jpg`) and a button that opens `https://www.masteringmusescore.com/musescore4`, a paid course of a third party. Checked from this computer: the bucket answers without CORS headers (no `Access-Control-Allow-Origin`, and 403 to a preflight), so a page of another site can't read it; `i.ytimg.com` answers `Access-Control-Allow-Origin: *` and `Cross-Origin-Resource-Policy: cross-origin`, so a page can read the thumbnails (with the site's `Cross-Origin-Embedder-Policy: require-corp`). The bucket also timed out from here for a minute once; the real app then shows the error text.

**What the real app does [run].** `keys/learn-real.ps1` (`play-real.ps1 none`, maximized at 125 %): Learn in the Home menu shows "Get started" with the videos in four columns ("MuseScore Studio 4.7: New engraving tools, video export, an…", 6:37, and so on); the pointer on a video makes its thumbnail clearer; the search "fret" leaves "MuseScore Studio 4.6: Fretboard diagrams tutorial" alone, and clearing it brings the others back; "Classes" shows the instructor card (no search there) with "Open Mastering MuseScore", all of it without scrolling. A click on a video or on the button was not made (it opens the system's browser).

**What changed [run].**
- `overlay/SetupConfigure.cmake`: `MUSE_MODULE_LEARN` on (the network module stays off).
- `overlay/src/framework/learn/internal/learnservice.cpp`: on the web, `downloadPlaylist` asks the page (`Module.loadLearnPlaylist`), which writes the answer into Emscripten's file system and calls `_parityLearnPlaylistLoaded`; the list is then read by the tag's own `parsePlaylist`, on the next turn of the event loop. Same addresses, same times as the desktop.
- `overlay/src/web/appjs/distr/learnplaylists.js` (new, in `muimpl.js` and `install.js`): the page fetches the site's `learn/<name>` for each of learn.cfg's four addresses (nothing else); `tools/engine-probe/learnproxy.mjs` (new, used by `serve.mjs` and copied by `deploy/Dockerfile`): the site's server fetches the same file from the bucket (10 s timeout, at most 1 MB, must be JSON) and keeps it 10 minutes, so many visits make one request; it sends nothing about the visitor. If the bucket can't be had, 502, and the page shows the tag's error text.
- `overlay/src/framework/learn/qml/Muse/Learn/learnpagemodel.cpp`: on the web the thumbnails go through an image provider (`image://learnthumbnail/<address>`, `QQuickAsyncImageProvider`): the page downloads the same YouTube address with the browser's `fetch` (`Module.loadLearnThumbnail`, no cookies) into the file system, and `_parityLearnThumbnailLoaded` hands the image to Qt Quick, which keeps it in its pixmap cache as it keeps a downloaded one. The first build let Qt Quick download them through Qt Network (`QNetworkReplyWasmImpl`, Qt 6.10.2): typing "fret" in the search and clearing it (Ctrl+A, Backspace) broke the app ("memory access out of bounds" in `malloc`, then "null function" twice a second: the page dead) in 2 of 3 runs, and in both first runs of `learn-check.mjs`; also with the thumbnails' requests stopped by the browser (2 of 4); with the same steps and no thumbnail (0 of 5) or the thumbnails taken from the app's resources (0 of 5), never; with the provider, 0 of 6. So the corruption comes from Qt Network's WebAssembly replies being cancelled by Qt Quick while a search changes the list; the web had no other remote image, so the provider is only for these thumbnails.
- `overlay/src/web/appshell/qml/HomeFrame.qml` and `HomeMenu.qml`: Learn in the menu (after Scores; Plugins and MuseSounds are not there yet), and the tag's `LearnPage` in the middle, made each time it is shown, as Scores.
- `overlay/src/app/exported_functions.cmake`: `_parityLearnPlaylistLoaded`, `_parityLearnThumbnailLoaded`.

**Against the real app [run].** `keys/learn-check.mjs` **26 of 26** (Chrome at 1600×1000, a profile per case; the same places and checks on `learn-real.ps1`'s screenshots):
- `learn`: the app starts on Scores (no video); Learn asks for both playlists at the start and again when shown, and the page gets them through the site (10 725 and 1 263 bytes); "Get started" shows the first four videos with their thumbnails, each the real app's in the same place (scaled to the same size, in gray: mean difference 6.5 to 9.8 of 255, the same pictures at another scale); the pointer on a video makes it clearer; "fret" leaves one video, the real app's; clearing brings them back; twelve quick searches and their clearing leave the page working (the case that broke it before the fix); "Classes" shows the picture (the real app's) and the accent button; Scores again.
- `open`: a click on a video asks for `https://www.youtube.com/watch?v=…` in a new tab (stopped by the test, not loaded), the app stays in its tab; the Classes button asks for `https://www.masteringmusescore.com/musescore4`.
- `offline` (the site's answer stopped): "Sorry, we are unable to load these videos right now" and "Please check your internet connection or try again later." where the tag puts them, no video; Classes still works.
- `tablet` (the iPad upright, touch): Learn by its icon (the menu is icons only), the videos in one column, a tap opens one.

Unit tests: `tests/unit/learnPlaylists.test.ts` (the four addresses and nothing else; the playlist written for the app; the failures; the thumbnail fetched without cookies; the server's answer, kept 10 minutes, one request for two visits at once, 502 for an error or for something that isn't JSON). `npm test` 435 passed (1 skipped), `tsc` no errors.

Regression. Before this item, on the build of item 2i2 (its agent could not run them: the system ran short of memory), one at a time: `keys/check-save.mjs` 33 of 33, `keys/file-menu.mjs` 33 of 33, `keys/general-check.mjs` 32 of 32, `keys/touch-check.mjs` 22 of 22, `keys/drawers-check.mjs` 22 of 22, `keys/workspaces-check.mjs` 21 of 21, `keys/home-check.mjs` 44 of 44: nothing broken by 2i2. On the new build: `keys/home-check.mjs` 44 of 44, `keys/publish-check.mjs` 30 of 30 (the web's checks), `keys/check-save.mjs` 33 of 33. The app was built twice (`JOBS=4`, `MEM_LIMIT=5g`, `memory-guard.ps1` at 900 MB; the lowest available memory during the link 1.7 GB).

What is different, or not compared:

- **The playlists come through the site's server** [by nature]: the real app fetches them from the bucket itself; a page can't (no CORS), so the site fetches the same files and keeps them 10 minutes (a new video shows up to 10 minutes later than in the real app). The thumbnails come from YouTube to the browser, as to the real app.
- **Learn is the menu's second item, not the fourth** [waiting]: Plugins (item 2i4) and MuseSounds (waiting for the user) are not on the web's menu yet.
- **A third party's network and a promotion [a question for the user, see "Exceções a confirmar"]:** each start of the app now asks the site for the playlists (and the site asks Amazon S3 at most every 10 minutes); opening Learn makes the browser download thumbnails from YouTube; and "Classes" advertises a paid course. The real app does all three.
- **Not compared:** the real app without network (its error text is the same QML, read in the tag), a click in the real app (it opens the system's browser), the keyboard navigation of the page, another language's list (there is only "default" today), and the hover border of a thumbnail by eye only.

### Known defects

- Playback was tried from the start, from a selection, while editing, with loop, metronome, count-in, repeats off, chord symbols off and at 50% speed; the mixer and playback setup since (see "Mixer, playback setup and audiosettings.json"). Since item 1f the playback options are kept after a reload ("Settings kept between visits").
- Fixed in item 2e1: `preferences` included the desktop `IAppShellConfiguration` while the web shell had its own class with that name, and Preferences > Folders called an `IExtensionsConfiguration` nobody registered on the web ("Edit > Preferences and the other languages").
- Turned off by upstream's web configuration: accessibility, docking panels, MIDI, workspaces, plugins (extensions), languages, cloud and printing. Workspaces are on since item 2f6, MIDI since item 2e4a (input; output since item 2e4b; the MIDI remote module, Preferences > MIDI mappings, since item 2e4c). The import/export modules were also off upstream; the overlay turns them on, and the languages module since item 5f (all 71 languages since item 2e1). The print module stays off (Qt for WebAssembly has no print support), but File > Print works through the browser since item 2d ("File > Print").

### Not done

- **Real download time on a real device.** Simulated on this computer; see "Load time, memory and key response".
- **Why text widths differ, and whether they can be made equal.**

REA could not help with the installed executable: `open_binary` works and confirms the SHA-256, but `binary_overview` and `search_strings` fail with `provider_unavailable`, because no provider here accepts PE files.

## Reproducing this

```bash
npm test                       # parser, selection, panning, .mscz conversion
npm run test:e2e               # all 45 queries and the UI in a real browser
```

To include the large-score note comparison, export it from the app and point the test at it:

```bash
MuseScore4.exe -o big.musicxml "C:\Program Files\MuseScore 4\autobotscripts\data\Big_Score.mscz"
BIG_SCORE_EXPORT=big.musicxml npm test
```
