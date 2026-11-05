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
