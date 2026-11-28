/*
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * The note input (item L3f2): what the Braille panel's six-key input calls of NotationNoteInput and NotationInteraction
 * (src/notation/internal), which need Qt there, written here without it, each function naming the one it follows. The
 * changes themselves are the engraving's (Score::cmdAddPitch, cmdEnterRest, upDown and the others), each one undoable
 * change as NotationUndoStack makes it (Score::startCmd and endCmd). For now only the Braille panel calls them, so they
 * go with it into the engine's braille part (split-engine.mjs: a function only a part calls is the part's).
 */
#pragma once

#include <set>
#include <string>
#include <vector>

#include "engraving/dom/durationtype.h"
#include "engraving/types/fraction.h"
#include "engraving/types/types.h"

#include "draw/types/geometry.h"

namespace mu::engraving {
class EngravingItem;
class Page;
class Score;
struct NoteInputParams;
enum class AccidentalType : unsigned char;
enum class UpDownMode : char;
}

namespace leve {
//! NotationNoteInput::isNoteInputMode
bool noteInputMode(const mu::engraving::Score* score);

//! Item L3f4: the view, as NotationNoteInput's m_getViewRectFunc gives it to resolveNoteInputStartPosition: the page
//! the desktop's searchPage finds at the first of its five points of the view (the middle of the view's top left
//! quarter, then its corners) and the part of the view on that page, in the page's own units (`view & pageRect`,
//! translated by the page's position). The page lays out the pages, so it finds them: no page when none of the points
//! is on one. Set by the caller of the keys that may start the note input (leve_braille_keys), empty after.
struct NoteInputView {
    mu::engraving::Page* page = nullptr;
    muse::RectF rect;
};
void noteInputSetView(const NoteInputView& view);

//! NotationNoteInput::startNoteInput(BY_NOTE_NAME, false), the default method (NotationActionController::toggleNoteInput):
//! where it starts selected (item L3f4: without a selection, the first note or rest of voice 1 in the view, as
//! resolveNoteInputStartPosition chooses it), the input state from the selection (updateInputState), a quarter when it
//! has no duration. False when there is nowhere to start.
bool noteInputStart(mu::engraving::Score* score);

//! Item L3f4: NotationInteraction::checkAndShowError, where the note input and the deleting call it (addNote,
//! setAccidental, double and halve the duration, deleteSelection): MScoreErrorsController::checkAndShowMScoreError's
//! part that is the engine's. The error MScore::_error holds, unless none or the one of the dialog open, is reset and,
//! unless "Don't show this message again" was checked for it, given to the page to show (MScore::errorToString's name),
//! and is then the dialog open. The page says what it shows and hides (errorsBegin) before the keys, and takes the
//! errors to show after them (errorsTake).
void checkAndShowError();
void errorsBegin(const std::string& dialogOpen, const std::set<std::string>& hidden);
std::vector<std::string> errorsTake();

//! NotationNoteInput::endNoteInput(false): the input state from the selection again (updateInputState)
void noteInputEnd(mu::engraving::Score* score);

//! NotationNoteInput::addNote: the note at the input position (`currentChord`: added to the chord before it, "Add note
//! to chord"; otherwise the next chord, "Enter note")
void noteInputAddNote(mu::engraving::Score* score, const mu::engraving::NoteInputParams& params, bool currentChord);

//! NotationNoteInput::setAccidental (Score::toggleAccidental)
void noteInputSetAccidental(mu::engraving::Score* score, mu::engraving::AccidentalType type);

//! NotationNoteInput::setCurrentVoice
void noteInputSetVoice(mu::engraving::Score* score, mu::engraving::voice_idx_t voice);

//! NotationNoteInput::addTuplet, with TupletOptions' number and bracket (a number, a bracket where needed)
void noteInputAddTuplet(mu::engraving::Score* score, const mu::engraving::Fraction& ratio);

//! NotationNoteInput::doubleNoteInputDuration and halveNoteInputDuration
void noteInputDoubleDuration(mu::engraving::Score* score, bool halve);

//! NotationInteraction::putRest (Score::cmdEnterRest), with a selection
void noteInputPutRest(mu::engraving::Score* score, const mu::engraving::TDuration& duration);

//! NotationInteraction::movePitch: a selected rest moves ("Change vertical position"), otherwise the pitch changes
void noteInputMovePitch(mu::engraving::Score* score, bool up, mu::engraving::UpDownMode mode);

//! NotationInteraction::increaseDecreaseDuration, with a selection
void noteInputIncDecDuration(mu::engraving::Score* score, int steps, bool stepByDots);

//! NotationInteraction::deleteSelection (Score::cmdDeleteSelection), with a selection
void noteInputDeleteSelection(mu::engraving::Score* score);

//! The note input cursor as NoteInputCursor::paint draws it: NotationNoteInput::cursorRect (empty out of note input),
//! in the units of the page it is on (the desktop adds the page's place in its view), filled in the selection color of
//! the input's voice, with a line of that color on its left (`line` wide)
struct NoteInputCursor {
    muse::RectF rect;
    const mu::engraving::Page* page = nullptr;
    int voice = 0;
    double line = 0;
};
NoteInputCursor noteInputCursor(const mu::engraving::Score* score);
}
