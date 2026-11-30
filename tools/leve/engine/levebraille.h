/*
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * The Braille panel (item L3f): View > Braille shows the selected measure in braille, and a cursor moved in that text
 * selects the element under it. NotationBraille (src/braille/internal/notationbraille.cpp) without Qt and without the
 * desktop's services around it: what it does with the selection is written here, each function naming the one it
 * follows. The braille itself is MuseScore's (Braille::convertMeasure and convertItem in braille.cpp), and the text's
 * translation is liblouis's (louis.cpp), with its tables read from the engine's data files.
 * Item L3f2: the six-key input (N), MuseScore's BrailleInputState and its parser (brailleinput.cpp and
 * brailleinputparser.cpp, without Qt by patch 0036), with the note input it calls (levenoteinput.cpp).
 * This code and liblouis are in the engine's braille part, downloaded when the panel opens.
 */
#pragma once

#include <string>

#include "leveselection.h"

namespace mu::engraving {
class Score;
}

namespace leve {
//! NotationBraille::init: liblouis reads its tables from `tablesDir`; the panel shows the welcome until a selection;
//! the lyrics and texts are translated with `table`, the preference "Braille table for lyrics" as the desktop keeps it
//! (e.g. "Unified English uncontracted braille [en-ueb-g1.ctb]", BrailleConfiguration).
void brailleInit(const std::string& tablesDir, const std::string& table);

//! Item L3f3: Preferences > Braille changed. "Braille table for lyrics" (as brailleInit takes it): the lyrics and texts
//! the panel converts from now on are translated with it, when liblouis can read it (updateTableForLyricsFromPreferences;
//! the text shown stays). "Interval direction": 0 Auto (by the clef), 1 Up, 2 Down (BrailleIntervalDirection), which
//! the six-key input reads for the intervals it enters; brailleSave keeps it with the keys, and brailleRestore puts it
//! back.
void brailleSetTable(const std::string& table);
int brailleIntervalDirection();
void brailleSetIntervalDirection(int direction);

//! What the panel shows (NotationBraille's brailleInfo, currentItemPositionStart and currentItemPositionEnd): the text,
//! and where the current item is in it, in UTF-16 units as the desktop's text area counts (-1 before any). Item L3f2:
//! and its mode (BrailleMode: 1 navigation, 2 the six-key input, with the green cursor: NotationBraille::setMode).
struct BrailleText {
    std::string text;
    int start = -1;
    int end = -1;
    int mode = 1;
};

//! Why the panel looks at the score again
enum class BrailleChange {
    //! The selection changed (NotationBraille::doBraille)
    Selection,
    //! The notation changed, an edit or an undo (notationChanged: the position to 0, and doBraille(true))
    Notation,
    //! Another notation is shown, or the score opened again: the text stays as it was (the desktop looks at the new
    //! notation's selection only when it changes), and the elements of the old one are forgotten
    Other,
    //! Nothing changed: the panel opened. The desktop's NotationBraille does nothing while the panel is closed
    //! (braillePanelEnabled), so it shows what it showed before, the welcome at first
    Show,
};

//! The panel's text after `change` in `score`
BrailleText brailleUpdate(mu::engraving::Score* score, BrailleChange change);

//! Item L7e: the panel's elements forgotten, its text kept (as BrailleChange::Other does), before the engine lets a
//! score go: a score made later where that one was is another.
void brailleForget();

//! Item L7f: each score kept open (leve_score_park) keeps its panel and its six-key input, as each desktop window has
//! its own NotationBraille: brailleKeep, as its score is kept under `key`, puts aside the panel's elements, its mode,
//! its text and the six-key input's state (BrailleInputState, with the tie and slurs waiting for their next note), and
//! the panel goes on as for a score opened anew (its text kept, no elements, navigation, a new six-key input);
//! brailleBack, as the score comes back, puts them back as they were (the next BrailleChange::Other keeps them: the
//! elements are that score's); brailleDrop lets them go with the score. Nothing kept under `key`: nothing done.
void brailleKeep(int key);
void brailleBack(int key);
void brailleDrop(int key);

//! NotationBraille::setCursorPosition in navigation mode: the cursor moved to `pos` in the text; on an element, it is
//! selected (a chord's top note) and, when another than before, heard (`out.play`). Then the panel follows the
//! selection (brailleUpdate). True when the selection was asked to change.
bool brailleCursor(mu::engraving::Score* score, int pos, SelectionClick& out);

//! What keys pressed in the panel did
struct BrailleKeysOut {
    //! The selection's change, what to hear and to show, as a click's
    SelectionClick click;
    //! The selection may have changed: the page looks at it again
    bool selected = false;
    //! What the desktop says to the screen reader (accessibilityController()->announce): "input" (Six-key input mode),
    //! "navigation" (Navigation mode), "tuplet <n>" (Tuplet %1), or empty
    std::string announce;
};

//! NotationBraille::setKeys, `keys` as the panel joins the keys pressed together ("Ctrl+Left"): the moves (Ctrl or Alt
//! with an arrow, Ctrl+Home and Ctrl+End); Delete; N, the six-key input mode on and off, with the note input; and in
//! that mode the six keys (F, D, S, J, K, L: the dots 1 to 6), Space and Space with F, D, S or S+D+J+K, Plus and
//! Minus. Then the panel follows the selection. False for keys that do nothing.
bool brailleKeys(mu::engraving::Score* score, const std::string& keys, BrailleKeysOut& out);

//! Item L3f2: all the panel and the note input keep between keys, as text: the selection, the panel's current element
//! and measure, its mode, the score's input state and the six-key input's (elements by their places, as selectionSave
//! keeps them). Given back by brailleRestore in the score opened anew the same way, the same keys do the same again:
//! the page keeps it with the keys that changed the score, to do them again when the engine opens the score again.
std::string brailleSave(mu::engraving::Score* score);
bool brailleRestore(mu::engraving::Score* score, const std::string& saved);

//! Item L7g: a score opened again with its changes done again (the engine had let it go), back in the note input it
//! was in when another score opened, with the panel and the six-key input as then (brailleSave gave `saved`): the
//! panel on the element the selection has, as after the last key (notationChanged), and the next BrailleChange::Other
//! keeps them, as after brailleBack.
bool brailleResume(mu::engraving::Score* score, const std::string& saved);

//! The panel's text as it is
BrailleText brailleText();
//! Item L3f2: the panel's text put back as it was (its mode follows the note input), after keys done again
void brailleSetText(const BrailleText& text);

//! Item L3f2: keys that changed the score (`keys`), done again in the score opened anew the same way, its changes before
//! them done again: what the panel and the note input kept before them (`saved`, brailleSave) put back, the keys, and
//! the panel's text and interval direction as before them, its elements forgotten (BrailleChange::Other). Item L7i: how,
//! by `mode`:
//! - ReplayMode::Alone, each key laid out as it was pressed, with all of that (as before the item);
//! - ReplayMode::Put, the first key of a sequence done again with one layout (or one after something else changed what
//!   the keys keep): what they kept put back, and the layout waits (patch 0037: leveLayoutDeferred);
//! - ReplayMode::GoOn, keys that go on from the ones before (the page marked them: what they kept is what the keys
//!   before left, leve_braille_keys's "chained"): nothing put back, the elements and the text kept, and the layout waits.
//! Before what reads the layout in the middle (what is put back, by the elements' places, which count the elements the
//! layout makes; a slur, made on its measure's system; a range selection) the layout is done; brailleReplayEnd does it
//! at the end, and puts the text and the interval direction back. Item L7j: the keys of more than one change (octave
//! moves, a tie, a tuplet, Delete, a slur after its layout), the notes and rests past the barline and the dots wait too,
//! in scores with multimeasure rests too; laid out as pressed, each change with its layout: a key that may change a beam
//! (a note or rest with a flag or a beam, or one around it: a stem keeps the beamCorrection of the layouts it went
//! through), and the keys on a drum set or a staff with a melisma (or one linked to them); and no key waits in a score
//! with a tablature (item L7o: but by `written`, below). GoOn after keys that were not done, or with a range selected, is
//! Put. True when the keys were done.
//! Item L7n: `beams`, what the keys did to the stems' beamCorrection when they were pressed (brailleBeamsKept): Kept,
//! none changed, and their layout waits near beams too; Changed, they are laid out as pressed, each change with its
//! layout, from their start; Unknown (kept by an engine before the item), as in L7j.
//! Item L7o: `written`, what the keys' layouts wrote in the score when they were pressed (brailleScoreKept): Kept,
//! nothing, and their layout waits in a score with a tablature too; Changed, they are laid out as pressed, from their
//! start; Unknown (kept by an engine before the item), as before: no key waits in a score with a tablature. A layout
//! that waited and writes in the score makes brailleReplayEnd false. And no key waits in a score with a tablature and a
//! symbol on a note smaller than its staff (levebraille.cpp, layoutRulesOf).
//! Item L7p: KeptAtEnd, the layouts left nothing written at their ends, nor a symbol on a note at another size
//! (brailleScoreKept now), and their layout waits in any score; the layout of the keys that waited puts the sizes back.
//! Kept (an engine before the item, which counted any write and no size) and Unknown do not wait in a score with a
//! symbol on a note smaller than its staff, or a note tied or bent back on a tablature to another pitch, whose fretting
//! each layout writes in the undo stack. `layouts`, those of the keys as pressed when one of them wrote such a fretting
//! (brailleLayouts): the commands of keys that wait write what those layouts wrote there.
enum class ReplayMode {
    Alone,
    Put,
    GoOn,
};
enum class ReplayBeams {
    Unknown,
    Changed,
    Kept,
};
enum class ReplayScore {
    Unknown,
    Changed,
    Kept,
    KeptAtEnd,
};
bool brailleReplay(mu::engraving::Score* score, const std::string& saved, const std::string& keys, ReplayMode mode,
                   ReplayBeams beams = ReplayBeams::Unknown, ReplayScore written = ReplayScore::Unknown,
                   const std::string& layouts = std::string());
//! Item L7i: the end of keys done again with one layout: the layout done, and the panel's text and interval direction
//! put back. False when one of them did not change the undo stack, as each did when pressed (or was not done): then the
//! one layout may have made another undo stack, and the page does them again with ReplayMode::Alone.
bool brailleReplayEnd();
//! Item L7o: whether the layout of the last key brailleReplay did waited (for brailleReplayEnd, or for what reads the
//! layout in the middle)
bool brailleReplayWaited();

//! Item L7n: brailleBeamsKept says whether the layouts since brailleBeamsWatch kept every stem's beamCorrection: none
//! wrote another value, nor took away a stem that had one (patch 0039)
void brailleBeamsWatch();
bool brailleBeamsKept();
//! Item L7o: brailleScoreKept says whether the layouts since brailleScoreWatch wrote nothing in the score that no later
//! layout puts back (patch 0040: a note's parentheses property; a guitar bend's or dive's notes made ghost, shown or
//! hidden, and its chord laid out again). Item L7p: counted at the end of each layout, with the size of each symbol on
//! a note (patch 0044): a note hidden and shown again in one layout is not written. And brailleLayouts, the layouts
//! since brailleScoreWatch (the score, the first measure each laid out and how many: "<score>:<first>+<measures>,..."),
//! when one wrote in the undo stack the fretting of a note tied or bent back on a tablature to another pitch; "" when
//! none did, and "-" when one did and the measures a layout laid out were not one after another (then the keys are laid
//! out as pressed)
void brailleScoreWatch();
bool brailleScoreKept();
std::string brailleLayouts();
}
