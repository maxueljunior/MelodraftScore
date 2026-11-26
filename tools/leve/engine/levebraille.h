/*
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * The Braille panel (item L3f): View > Braille shows the selected measure in braille, and a cursor moved in that text
 * selects the element under it. NotationBraille (src/braille/internal/notationbraille.cpp) without Qt and without the
 * desktop's services around it: what it does with the selection is written here, each function naming the one it
 * follows. The braille itself is MuseScore's (Braille::convertMeasure and convertItem in braille.cpp), and the text's
 * translation is liblouis's (louis.cpp), with its tables read from the engine's data files.
 * This code and liblouis are in the engine's braille part, downloaded when the panel opens.
 */
#pragma once

#include <string>

namespace mu::engraving {
class Score;
}

namespace leve {
struct SelectionClick;

//! NotationBraille::init: liblouis reads its tables from `tablesDir`; the panel shows the welcome until a selection;
//! the lyrics and texts are translated with `table`, the preference "Braille table for lyrics" as the desktop keeps it
//! (e.g. "Unified English uncontracted braille [en-ueb-g1.ctb]", BrailleConfiguration).
void brailleInit(const std::string& tablesDir, const std::string& table);

//! What the panel shows (NotationBraille's brailleInfo, currentItemPositionStart and currentItemPositionEnd): the text,
//! and where the current item is in it, in UTF-16 units as the desktop's text area counts (-1 before any)
struct BrailleText {
    std::string text;
    int start = -1;
    int end = -1;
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

//! NotationBraille::setCursorPosition in navigation mode: the cursor moved to `pos` in the text; on an element, it is
//! selected (a chord's top note) and, when another than before, heard (`out.play`). Then the panel follows the
//! selection (brailleUpdate). True when the selection was asked to change.
bool brailleCursor(mu::engraving::Score* score, int pos, SelectionClick& out);

//! NotationBraille::setKeys in navigation mode, `keys` as the panel joins the keys pressed together ("Ctrl+Left"):
//! the moves (Ctrl or Alt with an arrow, the arrows, Ctrl+Home and Ctrl+End), then the panel follows the selection.
//! False for keys that do nothing in navigation mode (Delete and N need editing and the note input, not in the app yet).
bool brailleKeys(mu::engraving::Score* score, const std::string& keys, SelectionClick& out);

//! The panel's text as it is
BrailleText brailleText();
}
