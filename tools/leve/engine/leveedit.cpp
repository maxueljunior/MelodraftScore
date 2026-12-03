/*
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * The actions that write the score (item L9a). See leveedit.h.
 */
#include "leveedit.h"

#include <cstring>
#include <utility>
#include <vector>

#include "engraving/dom/input.h"
#include "engraving/dom/masterscore.h"
#include "engraving/dom/score.h"
#include "engraving/dom/select.h"
#include "engraving/editing/undo.h"

#include "levenoteinput.h"

using namespace mu::engraving;

namespace {
const char UNDO[] = "action://notation/undo";
const char REDO[] = "action://notation/redo";
const char CANCEL[] = "action://notation/cancel";
const char DELETE_SELECTION[] = "action://notation/delete";
const char NOTE_INPUT[] = "note-input";
const char BY_NOTE_NAME[] = "note-input-by-note-name";
const char MOVE_LEFT[] = "notation-move-left";

//! NotationActionController::init's registerPadNoteAction: the durations and the dots (not "pad-rest", item L9d)
bool padOf(const std::string& code, Pad& pad)
{
    static const std::pair<const char*, Pad> pads[] = {
        { "note-longa", Pad::NOTE00 }, { "note-breve", Pad::NOTE0 }, { "pad-note-1", Pad::NOTE1 }, { "pad-note-2", Pad::NOTE2 },
        { "pad-note-4", Pad::NOTE4 }, { "pad-note-8", Pad::NOTE8 }, { "pad-note-16", Pad::NOTE16 }, { "pad-note-32", Pad::NOTE32 },
        { "pad-note-64", Pad::NOTE64 }, { "pad-note-128", Pad::NOTE128 }, { "pad-note-256", Pad::NOTE256 },
        { "pad-note-512", Pad::NOTE512 }, { "pad-note-1024", Pad::NOTE1024 }, { "pad-dot", Pad::DOT }, { "pad-dot2", Pad::DOT2 },
        { "pad-dot3", Pad::DOT3 }, { "pad-dot4", Pad::DOT4 },
    };
    for (const auto& [name, p] : pads) {
        if (code == name) {
            pad = p;
            return true;
        }
    }
    return false;
}

//! registerNoteAction("note-c", NoteName::C)…: the NoteName (notationtypes.h: C = 0 to B = 6), or -1
int noteOf(const std::string& code)
{
    static const char names[] = "cdefgab";
    if (code.size() != 6 || code.compare(0, 5, "note-") != 0) {
        return -1;
    }
    const char* at = std::strchr(names, code[5]);
    return at && *at ? static_cast<int>(at - names) : -1;
}

//! What NotationInteraction::select compares to notify selectionChanged: the elements, the state and the range
struct Before {
    std::vector<EngravingItem*> elements;
    SelState state;
    Fraction startTick;
    Fraction endTick;
    staff_idx_t startStaff;
    staff_idx_t endStaff;

    explicit Before(const Selection& s)
        : elements(s.elements()), state(s.state()), startTick(s.tickStart()), endTick(s.tickEnd()), startStaff(s.staffStart()),
        endStaff(s.staffEnd()) {}

    bool changed(const Selection& s) const
    {
        const bool rangeChanged = s.isRange()
                                  && (startTick != s.tickStart() || endTick != s.tickEnd() || startStaff != s.staffStart()
                                      || endStaff != s.staffEnd());
        return rangeChanged || state != s.state() || elements != s.elements();
    }
};

//! NotationNoteInput::startNoteInput(configuration()->defaultNoteInputMethod(): by note name), with what it shows
//! (showItem) and says (nameOfNoteInputMethod). Nothing when in note input already.
void startNoteInput(Score* score, leve::ActionOut& out)
{
    const EngravingItem* started = nullptr;
    if (leve::noteInputStart(score, &started)) {
        out.click.show = started;
        out.announce = "Input by note name mode";
    }
}

//! NotationActionController::toggleNoteInput
void toggleNoteInput(Score* score, leve::ActionOut& out)
{
    if (leve::noteInputMode(score)) {
        //! NotationNoteInput::endNoteInput
        leve::noteInputEnd(score);
        out.announce = "Normal mode";
        return;
    }
    startNoteInput(score, out);
}

//! NotationActionController::padNote
void padNote(Score* score, Pad pad, leve::ActionOut& out)
{
    if (score->selection().isNone()) {
        //! (startNoteInputAllowed: the page's, see leveedit.h)
        startNoteInput(score, out);
    }

    if (pad >= Pad::DOT && pad <= Pad::DOT4) {
        //! (NotationConfiguration::addAccidentalDotsArticulationsToNextNoteEntered: on by default)
        if (!leve::noteInputMode(score)) {
            leve::noteInputToggleDots(score, pad);
            return;
        }
    }

    leve::noteInputPadNote(score, pad);
    //! (by duration and rhythm only, which the app has not got: seekAndPlaySelectedElement)
}

//! NotationActionController::handleNoteAction(note, NoteAddingMode::NextChord), by note name
void handleNoteAction(Score* score, int note, leve::ActionOut& out)
{
    startNoteInput(score, out);

    NoteInputParams params;
    if (!score->resolveNoteInputParams(note, false, params)) {
        return;
    }

    leve::noteInputAddNote(score, params, false);
    //! NotationNoteInput::addNote's showItem(state().cr())
    out.click.show = score->inputState().cr();

    //! seekAndPlaySelectedElement(false): the selected element, the note entered, heard where the playback goes (the
    //! loop on, it does not go: seekUnlessLoop)
    const EngravingItem* element = score->selection().element();
    if (element) {
        out.click.seekTick = element->tick().ticks();
        out.click.seekUnlessLoop = true;
    }
    leve::selectionHear(element, out.click);
    score->setPlayChord(false);
    score->setPlayNote(false);
}
}

bool leve::actionKnown(const std::string& code)
{
    Pad pad;
    return code == UNDO || code == REDO || code == NOTE_INPUT || code == BY_NOTE_NAME || code == CANCEL || code == DELETE_SELECTION
           || code == MOVE_LEFT || padOf(code, pad) || noteOf(code) >= 0;
}

bool leve::actionMayEdit(const std::string& code)
{
    Pad pad;
    return code == DELETE_SELECTION || padOf(code, pad) || noteOf(code) >= 0;
}

bool leve::actionEnabled(Score* score, const std::string& code)
{
    if (!score || !actionKnown(code)) {
        return false;
    }
    const UndoStack* stack = score->undoStack();
    if (code == UNDO) {
        return stack && stack->canUndo();
    }
    if (code == REDO) {
        return stack && stack->canRedo();
    }

    // Actions other than undo and redo can only be handled when the current
    // notation contains at least one part.
    if (score->masterScore()->parts().empty()) {
        return false;
    }

    if (code == DELETE_SELECTION) {
        //! hasSelection
        return !score->selection().isNone();
    }
    if (noteOf(code) >= 0) {
        //! noteInputActionAllowed: not on a tablature (isTablatureStaff)
        return score->inputState().staffGroup() != StaffGroup::TAB;
    }
    //! note-input and note-input-by-note-name (startNoteInputAllowed), cancel and the pads (isNotationPage) and the
    //! arrow (isNotEditingOrHasPopup): no element is being edited in the app
    return true;
}

bool leve::action(Score* score, const std::string& code, const std::string& args, ActionOut& out)
{
    (void)args;
    if (!score || code == UNDO || code == REDO || !actionEnabled(score, code)) {
        return false;
    }

    if (code == MOVE_LEFT) {
        //! NotationActionController::move(MoveDirection::Left, false): the selection's (item L5j2)
        return selectionAction(score, code, out.click);
    }

    SelectionClick& click = out.click;
    click.wasRange = score->selection().isRange();
    const Before before(score->selection());

    Pad pad = Pad::NOTE4;
    const int note = noteOf(code);
    if (code == NOTE_INPUT) {
        toggleNoteInput(score, out);
    } else if (code == BY_NOTE_NAME) {
        //! NotationActionController::toggleNoteInputMethod(NoteInputMethod::BY_NOTE_NAME)
        if (!noteInputMode(score)) {
            startNoteInput(score, out);
        } else if (score->inputState().usingNoteEntryMethod(NoteEntryMethod::BY_NOTE_NAME)) {
            toggleNoteInput(score, out);
        } else {
            //! NotationNoteInput::setNoteInputMethod (by note name sets no input note up)
            score->inputState().setNoteEntryMethod(NoteEntryMethod::BY_NOTE_NAME);
        }
    } else if (code == CANCEL) {
        //! NotationActionController::resetState (what plays stops: the page's)
        if (noteInputMode(score)) {
            toggleNoteInput(score, out);
        } else if (!score->selection().isNone()) {
            selectionClear(score);
        }
    } else if (padOf(code, pad)) {
        padNote(score, pad, out);
    } else if (note >= 0) {
        handleNoteAction(score, note, out);
    } else if (code == DELETE_SELECTION) {
        //! NotationInteraction::deleteSelection
        noteInputDeleteSelection(score);
    }

    click.changed = before.changed(score->selection());
    click.isRange = score->selection().isRange();
    return true;
}
