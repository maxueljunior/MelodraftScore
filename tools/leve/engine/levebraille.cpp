/*
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * The Braille panel (item L3f). See levebraille.h.
 */
#include "levebraille.h"

#include <algorithm>
#include <vector>

#include "engraving/dom/chord.h"
#include "engraving/dom/engravingitem.h"
#include "engraving/dom/measure.h"
#include "engraving/dom/note.h"
#include "engraving/dom/score.h"
#include "engraving/dom/select.h"

#include "braille/internal/braille.h"
#include "braille/internal/louis.h"

#include "leveselection.h"

using namespace muse;
using namespace mu::engraving;

namespace {
//! NotationBraille's state (one panel, as the desktop has one NotationBraille for its window). Pointers, so that the
//! engine builds nothing for the panel when it starts.
BrailleEngravingItemList* s_list = nullptr;
Measure* s_currentMeasure = nullptr;
EngravingItem* s_currentItem = nullptr;
//! The score the list's elements are of
const Score* s_listScore = nullptr;
std::string* s_info = nullptr;
int s_cursorPosition = 0;
int s_start = -1;
int s_end = -1;

BrailleEngravingItemList* list()
{
    if (!s_list) {
        s_list = new BrailleEngravingItemList();
    }
    return s_list;
}

void setBrailleInfo(const std::string& info)
{
    if (!s_info) {
        s_info = new std::string();
    }
    *s_info = info;
}

//! NotationBraille::setCurrentItemPosition
void setCurrentItemPosition(int start, int end)
{
    s_start = start;
    s_end = end;
}

//! The list's elements are another score's, or of a score opened again: forgotten, the text kept
void forgetElements()
{
    list()->setBrailleStr(list()->brailleStr());
    s_currentMeasure = nullptr;
    s_currentItem = nullptr;
    s_listScore = nullptr;
}

//! NotationBraille::updateTableForLyricsFromPreferences
void updateTableForLyricsFromPreferences(const std::string& preference)
{
    const size_t startPos = preference.find('[');
    const size_t endPos = preference.find(']');
    if (startPos != std::string::npos && endPos != std::string::npos) {
        const std::string table = preference.substr(startPos + 1, endPos - startPos - 1);
        const std::string fullPath = tables_dir + "/" + table;
        if (check_tables(fullPath.c_str()) == 0) {
            updateTableForLyrics(table);
        }
    }
}

//! NotationBraille::doBraille
void doBraille(Score* score, bool force)
{
    const Selection& selection = score->selection();
    EngravingItem* e = nullptr;
    Measure* m = nullptr;

    if (selection.isSingle()) {
        e = selection.element();
        m = e->findMeasure();
    } else if (selection.isRange()) {
        for (EngravingItem* el : selection.elements()) {
            if (el->isMeasure()) {
                m = toMeasure(el);
                break;
            } else {
                m = el->findMeasure();
                if (m) {
                    break;
                }
            }
        }
        //! (selection.elements().front(): a range always has an element in the desktop; not when it is empty here)
        e = m ? m : (selection.elements().empty() ? nullptr : selection.elements().front());
    } else if (selection.isList()) {
        e = selection.elements().front();
        m = e->findMeasure();
    }
    if (!e) {
        return;
    }
    //! setCurrentEngravingItem(e, false)
    s_currentItem = e;
    s_listScore = score;

    if (!m) {
        list()->clear();
        Braille lb(score);
        const bool res = lb.convertItem(e, list());
        if (!res) {
            const String txt = e->accessibleInfo();
            const std::string braille = braille_long_translate(table_for_literature.c_str(), txt.toStdString());
            list()->setBrailleStr(String::fromStdString(braille));
            setBrailleInfo(braille);
        } else {
            setBrailleInfo(list()->brailleStr().toStdString());
        }
        s_currentMeasure = nullptr;
    } else {
        if (m != s_currentMeasure || force) {
            list()->clear();
            Braille lb(score);
            lb.convertMeasure(m, list());
            setBrailleInfo(list()->brailleStr().toStdString());
            s_currentMeasure = m;
        }
        if (BrailleEngravingItem* bei = list()->getItem(e)) {
            setCurrentItemPosition(bei->start(), bei->end());
        }
    }
}
}

void leve::brailleInit(const std::string& tablesDir, const std::string& table)
{
    //! NotationBraille::init (the panel in navigation mode, with no item yet)
    setCurrentItemPosition(-1, -1);
    setTablesDir(tablesDir.c_str());
    initTables(tablesDir);
    setBrailleInfo(braille_translate(table_for_literature.c_str(), "Welcome to MuseScore Studio!"));
    updateTableForLyricsFromPreferences(table);
}

leve::BrailleText leve::brailleUpdate(Score* score, BrailleChange change)
{
    if (change == BrailleChange::Other || (s_listScore && s_listScore != score)) {
        forgetElements();
    }
    if (score && (change == BrailleChange::Selection || change == BrailleChange::Notation)) {
        if (change == BrailleChange::Notation) {
            //! notationChanged
            setCurrentItemPosition(0, 0);
        }
        doBraille(score, change == BrailleChange::Notation);
    }
    return brailleText();
}

bool leve::brailleCursor(Score* score, int pos, SelectionClick& out)
{
    //! NotationBraille::setCursorPosition (always in navigation mode: the six-key input needs the note input)
    if (!score || s_cursorPosition == pos || pos == 0) {
        return false;
    }
    s_cursorPosition = pos;
    if (s_listScore && s_listScore != score) {
        forgetElements();
    }
    BrailleEngravingItem* bei = list()->getItem(pos);
    if (!bei || !bei->el() || (bei->type() != BEIType::EngravingItem && bei->type() != BEIType::LyricItem)) {
        return false;
    }
    //! setCurrentEngravingItem(el, true): heard when another than before, a chord by its top note
    EngravingItem* e = bei->el();
    const bool play = s_currentItem != e;
    s_currentItem = e;
    const EngravingItem* heard = play ? e : nullptr;
    if (e->isChord()) {
        e = toChord(e)->upNote();
    }
    selectionSelect(score, e, heard, out);
    //! The selection changed: doBraille (NotationBraille::init, selectionChanged)
    if (out.changed) {
        doBraille(score, false);
    }
    return true;
}

namespace {
//! notationbraille.cpp's matchPattern: the same keys, in any order
bool matchPattern(const std::string& sequence, const std::string& pattern)
{
    const auto split = [](const std::string& text) {
        std::vector<std::string> parts;
        size_t from = 0;
        for (size_t plus = text.find('+'); plus != std::string::npos; plus = text.find('+', from)) {
            parts.push_back(text.substr(from, plus - from));
            from = plus + 1;
        }
        parts.push_back(text.substr(from));
        std::sort(parts.begin(), parts.end());
        return parts;
    };
    return split(sequence) == split(pattern);
}
}

bool leve::brailleKeys(Score* score, const std::string& seq, SelectionClick& out)
{
    if (!score) {
        return false;
    }
    bool moved = false;
    if (seq == "Left" || seq == "Right") {
        moved = selectionMove(score, "chord", seq == "Left", out);
    } else if (matchPattern(seq, "Ctrl+Left") || matchPattern(seq, "Ctrl+Right")) {
        moved = selectionMove(score, "measure", matchPattern(seq, "Ctrl+Left"), out);
    } else if (matchPattern(seq, "Alt+Left") || matchPattern(seq, "Alt+Right")) {
        moved = selectionMove(score, "element", matchPattern(seq, "Alt+Left"), out);
    } else if (matchPattern(seq, "Ctrl+End")) {
        moved = selectionMove(score, "last", false, out);
    } else if (matchPattern(seq, "Ctrl+Home")) {
        moved = selectionMove(score, "first", false, out);
    }
    if (!moved) {
        return false;
    }
    if (s_listScore && s_listScore != score) {
        forgetElements();
    }
    if (out.changed) {
        doBraille(score, false);
    }
    return true;
}

leve::BrailleText leve::brailleText()
{
    BrailleText out;
    out.text = s_info ? *s_info : std::string();
    out.start = s_start;
    out.end = s_end;
    return out;
}
