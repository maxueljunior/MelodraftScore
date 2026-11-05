# Note input: implementation plan

Status: **built.** All 36 recorded scenarios match `tests/fixtures/note-input/golden.json`, and a saved result imported
into the real app comes back the same. See docs/EVIDENCE.md section 5. What's left is under "Not done yet" below.

## Reference data (already in the repo)

| File | What it is |
|---|---|
| `tests/fixtures/note-input/scenarios.json` | 36 key sequences, each with a start bar and how many bars to compare |
| `tests/fixtures/note-input/golden.json` | What MuseScore Studio 4.7.6 produced for each scenario |
| `tests/fixtures/note-input/describe.mjs` | The compact bar format golden.json uses. Use it for comparing |
| `tests/fixtures/note-input/base.musicxml` | Starting score as exported by the real app. Replay scenarios on this |
| `tests/fixtures/note-input/base.mscz`, `base.source.musicxml`, `generate-base.cjs` | How that score was made |
| `tests/fixtures/note-input/recorded.mscz`, `recorded.export.musicxml` | The real app's result, all scenarios in one score |
| `tools/record-note-input.ps1`, `tools/golden-note-input.mjs` | Re-record. Takes keyboard focus for minutes: tell the user first |

Scenarios run in order on one score, so earlier notes affect the octave of later ones. Key tokens:
`n` toggles input, `find:N` is Esc, Esc, Ctrl+F, the bar number, Enter. Every scenario starts with
`find:<bar>` and ends with Esc.

## Keys (`src/app/configs/data/shortcuts.xml`)

N input. 1-7 = 64th, 32nd, 16th, 8th, quarter, half, whole. `.` dot. 0 rest. A-G (and H = B) note. Shift+A-G add
to chord. Numpad/`+` sharp, `-` flat, `=` natural. T tie. Up/Down semitone. Ctrl+Up/Down octave. Left/Right move
the cursor. Ctrl+Alt+1-4 voice. Ctrl+Z undo. Delete clears a selection. Esc leaves.

Tuplets (Ctrl+2 to Ctrl+9) are recorded separately: `tuplets.json`, `tuplets.golden.json` and the real app's
`tuplets.recorded.mscz` and `tuplets.recorded.export.musicxml`, replayed from a fresh `base.musicxml`.
Record with `tools/record-note-input.ps1 <project> <dir> <project>\tests\fixtures\note-input\tuplets.json`.

Not recorded yet: insert (Ctrl+Shift+A-G), by-duration mode (M), mouse entry.

## Rules seen in the recording

- **Octave:** the closest to the previous chord's lowest note on that track, ignoring its accidental. See source below.
  With no earlier chord on that voice, it starts from the clef's middle line (treble gives C5 for C).
- **Shift+note** adds above the chord's top note: E5 then Shift+C gives C6.
- **Dots persist** until a duration key: `5 . 0 d` is a dotted rest then a dotted D. `4` clears the dot.
- **Rest (0)** enters a rest of the current duration and advances.
- **Accidental keys** apply to the next note only. Later notes on the same line in the bar inherit it. It ends at the barline.
- **Overflow** past the barline splits into tied notes: a half on beat 4 becomes `D q tie>` then `D q >tie`.
- **Overwriting a longer note keeps the rest of it as a note of the same pitch, untied:** quarter over a half C gives
  `G q | C q`. Rests keep rests. This is `addClone` in `makeGap`.
- **Overwriting shorter notes** swallows them: a half over quarters C D leaves E F.
- **Remainders** are split by `toRhythmicDurationList` with no dots: a quarter in 4/4 leaves `r q | r h`; in 3/4, `r q | r q`.
  A remainder is only re-split when it is overwritten, so sequences build up: 6/8 eighth gives `8 | r 8 | r 8 | r q | r 8`.
- **New notes** use `toDurationList` (dots allowed), not the rhythmic split.
- **Up/Down** act on the last entered note. Up spells sharps (C to C#, E to F), Down spells flats (D to Db).
- **T** adds the same pitch at the current duration, tied. On a chord it ties every note.
- **Voice 2** starts empty: leading time is a hidden gap, not exported as a rest, and the remainder is visible rests.
- **Delete** on a selected bar leaves a full-bar rest (`r bar`).
- **Pitches past MIDI 0-127** are ignored: with C9 before it, `a` does nothing.
- **Undo** puts back the whole input state the edit started with, duration included (UndoMacro).

## Tuplets (recorded)

- **Ctrl+N** turns the value at the cursor into the input duration (`changeCRlen`, a rest filling what's left), then
  into N notes: ratio N:`computeTupletDenominator(N, length)`, so a quarter gives 3:2 eighths, 5:4 16ths, 7:4, 9:8
  32nds, but also 2:2, 4:4 and 8:8, and a dotted quarter gives 3:3. Ratios like 3:3 write no `<time-modification>`.
- A chord at the cursor stays as the tuplet's first note, with the same pitches and nothing else; the cursor then goes to
  the second element. Otherwise it stays on the first rest. The input duration becomes the tuplet's unit.
- **Inside a tuplet** lengths are written values: a quarter in a triplet of eighths takes two places. What doesn't fit
  goes on past the tuplet, tied (`E 8 3:2 } tie> | E 8 >tie`), into the next bar if needed.
- **Overwriting from the tuplet's first note** still writes inside it: a half gives `G q. 3:2/8 { } tie> | G 8 >tie`.
  Met from outside, a tuplet is deleted whole, and what's left of it becomes rests.
- `<normal-type>` is written when the elements differ or their number isn't the ratio's. `bracket="no"` only when
  the notes are exactly one beam (or a stretch its sub-beams set apart); rests or unbeamed notes give `yes`.
- Beams: next to a tuplet it isn't part of, a value of the same length beams like the next shorter one (`baseBeamMode`).
- The real app's own MusicXML import drops ratios like 3:3 (no `<time-modification>`), so they don't survive a round trip.

## Source to port (tag v4.7.6)

Clone cheaply, then read with `git show HEAD:<path>`:
`git clone --filter=blob:none --no-checkout --depth 1 --branch v4.7.6 https://github.com/musescore/MuseScore.git ms`

| What | Where |
|---|---|
| Choosing the octave | `src/engraving/editing/cmd.cpp:5099-5153` |
| `setNoteRest`, `makeGap` | `src/engraving/editing/cmd.cpp:1093`, `:1290` |
| `upDown` | `src/engraving/editing/cmd.cpp:1924` |
| `putNote`, `noteValForPosition`, `addPitch` | `src/engraving/dom/noteentry.cpp:362`, `:65`, `:171` |
| `toDurationList`, `toRhythmicDurationList`, split rules | `src/engraving/dom/durationtype.cpp:484`, `:511-800` |
| `TDuration` from a fraction | `src/engraving/dom/durationtype.cpp` (not read yet) |
| Beat types and subbeat levels | `src/engraving/dom/sig.cpp:58-213`, `sig.h` (**sig.h not read yet**: `dUnitTicks`, `beatTicks`, `isCompound`, `ticksToNextDUnit`, `BeatType` order) |
| Next input position | `src/engraving/dom/input.cpp:377` |
| `addClone`, `cmdAddTie`, `setRests` | `src/engraving/editing/edit.cpp:442`, `:2052`, `:484` |
| Accidental state | `src/engraving/dom/measure.cpp:462`, `note.cpp:2206` |
| Pickup offset for rests | `src/engraving/dom/measure.cpp:2101`, `:3454` |
| Where input starts | `src/notation/internal/notationnoteinput.cpp:163` |
| Key handling | `src/notationscene/internal/notationactioncontroller.cpp:838`, `:916`, `:1095`, `:1343` |

## Design

1. **`src/edit/rhythm.ts`:** pure port of the duration lists and beat rules, on 480 ticks per quarter. Unit test it first.
2. **`src/edit/barTimeline.ts`:** parse a MusicXML bar into per-voice events (start, length, notes) plus positioned
   non-note elements (directions, attributes, harmony, barlines, print), and write it back with backup/forward.
   Group `<chord/>` members with their chord. Rescale the part's `divisions` to a multiple of 480 before editing.
3. **`src/edit/noteInput.ts`:** the input state (bar, tick, staff, voice, duration, dots, accidental, last note) and one
   function per key, working on a `Document`. Share key parsing with the scenarios so tests can replay them. Recompute
   each edited bar's `<accidental>` elements; `respellAccidentals` in `musicxmlEdit.ts` is the place to generalize.
4. **`tests/unit/noteInput.test.ts`:** with jsdom, replay every scenario in order on `base.musicxml` and compare
   with golden.json through `describeBar`. Make these pass before touching the UI.
5. **UI:** route keys in `App.handleShortcut` when the score has focus. Each key is one `ScoreDocument.edit`, then
   `reloadDocument` (keeps view and selection). Add a toolbar for durations, dot, rest, accidentals, tie and voices.
6. **Cursor in `ScoreView`:** flatten the layer's chords, notes and rests in order (they sit inside `beam` and `tuplet`
   groups); the event at the cursor's tick is the same index. Draw a rect using `getBBox()`, inserted in `g.page-margin`.
7. **Mouse entry:** y to staff line from the staff's line rect and clef, x to the nearest event. No recording yet.

Keep existing tuplets intact. Show a message, rather than corrupting a bar, when input lands inside one. Percussion
and tablature staves stay view-only until later, also with a message. Also update README ("What it doesn't do").

## Not done yet

- **Tuplets:** done, except tuplets inside tuplets, the Other… dialog (`tuplet-dialog`), tuplets outside note input
  (on a selection), and tuplets read from a file without start and stop marks, which input still refuses. Starting a
  note inside an element of a tuplet (with the cursor not on its start) is refused too.
- **Other modes:** insert (Ctrl+Shift+A-G), by-duration (M), repitch, real-time, MIDI.
- **Percussion and tablature staves.** Input refuses with a message.
- **Moving between staves by keyboard.** Clicking another staff moves there.
- **Mouse entry was not recorded.** It follows `Score::putNote` from the source and is only tested here.

## Verifying

After the golden tests pass, save a score from the web app, import it with `MuseScore4.exe -o out.mscz file.musicxml`,
export again, and compare, as in docs/EVIDENCE.md section 5. Add the results to that file.
