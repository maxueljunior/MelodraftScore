/*
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * The note input (item L3f2): what the Braille panel's six-key input calls of NotationNoteInput and NotationInteraction
 * (src/notation/internal), which need Qt there, written here without it, each function naming the one it follows. The
 * changes themselves are the engraving's (Score::cmdAddPitch, cmdEnterRest, upDown and the others), each one undoable
 * change as NotationUndoStack makes it (Score::startCmd and endCmd). Item L9a: the actions (leveedit.cpp, the engine's
 * edit part) call them too; split-engine.mjs puts a function only the braille part calls in it, one only the edit part
 * calls in that, and one both call (or the engine) in the engine.
 */
#pragma once

#include <set>
#include <string>
#include <vector>

#include "engraving/dom/durationtype.h"
#include "engraving/dom/input.h"
#include "engraving/types/fraction.h"
#include "engraving/types/types.h"

#include "draw/types/geometry.h"

namespace mu::engraving {
class EngravingItem;
class Page;
class Score;
struct NoteInputParams;
enum class AccidentalType : unsigned char;
enum class Pad : char;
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
//! has no duration. False when there is nowhere to start. Item L9a: `started`, when given, is where it started (the
//! element the desktop shows, NotationInteraction::showItem).
bool noteInputStart(mu::engraving::Score* score, const mu::engraving::EngravingItem** started = nullptr,
                    mu::engraving::NoteEntryMethod method = mu::engraving::NoteEntryMethod::BY_NOTE_NAME);

//! Item L9r2: NotationNoteInput::startNoteInput(method) takes the method (by note name where the staff has not got it:
//! by duration on a tablature) and sets the input note up by duration and rhythm (setupInputNote: the selected note's,
//! or the middle line's); setNoteInputMethod changes it in note input
void noteInputSetMethod(mu::engraving::Score* score, mu::engraving::NoteEntryMethod method);
//! Item L9r2: NotationNoteInput::setInputNote (a letter by duration: the note the next duration enters), moveInputNotes
//! (the arrows by duration), and setupInputNote after a note entered (by duration and rhythm only)
void noteInputSetInputNote(mu::engraving::Score* score, const mu::engraving::NoteInputParams& params);
void noteInputMoveInputNotes(mu::engraving::Score* score, bool up, mu::engraving::UpDownMode mode);
void noteInputSetupInputNote(mu::engraving::Score* score);
//! Item L9r2: NotationMidiInput::doRealtimeAdvance's change ("Realtime advance": Score::realtimeAdvance; without MIDI
//! keys held, a rest; item L5r2: the keys held tied on, at their written pitch or, with `allowTransposition` false,
//! their sounding pitch)
void noteInputRealtimeAdvance(mu::engraving::Score* score, bool allowTransposition = true);
//! Item L5r2: NotationNoteInput::setInputNotes (the MIDI keys held by duration)
void noteInputSetInputNotes(mu::engraving::Score* score, const mu::engraving::NoteValList& notes);

//! Item L9a: NotationNoteInput's listener of NotationInteraction::selectionChanged: out of note input the input state
//! follows the selection (updateInputState). (In note input by note name it has nothing to do; by duration and rhythm,
//! which the app has not got yet, it sets the input note up.)
void noteInputFollowSelection(mu::engraving::Score* score);
//! Item L9a: NotationInteraction::notifyAboutSelectionChangedIfNeed, as the undo stack's stackChanged calls it after each
//! change, undo and redo: when the score's selection changed (Score::selectionChanged), that is reset and the listener
//! above runs. True when it had.
bool noteInputSelectionNotify(mu::engraving::Score* score);

//! Item L9a: the score's input state as text (InputState, its elements by their places in the score, as selectionSave
//! keeps them; item L9e: the slur by its tick, track and place among the slurs there), and put back in the score opened anew the same way: what the Braille panel's
//! keys and the actions keep with what they read besides the score (brailleSave's "I" line, leve_action's "saved").
std::string noteInputStateSave(mu::engraving::Score* score);
void noteInputStateRestore(mu::engraving::Score* score, const std::string& saved);

//! Item L9a: NotationNoteInput::padNote ("Pad note": Score::padToggle, which in note input only sets the input's duration
//! and dots, an empty change the undo stack drops, and out of it changes the selection's)
void noteInputPadNote(mu::engraving::Score* score, mu::engraving::Pad pad);
//! Item L9a: NotationInteraction::toggleDotsForSelection ("Toggle augmentation dots"), with a selection
void noteInputToggleDots(mu::engraving::Score* score, mu::engraving::Pad dots);

//! Item L9a: the note input toolbar's state, as NoteInputBarModel::updateState marks its buttons, as JSON:
//! {"allowed": isInputAllowed (the score has instruments), "checked": the codes of the actions marked}, the note input
//! (NotationUiActions::actionChecked), its method, the duration and dots, the accidental, the tie and laissez vibrer of
//! the selection, the input's slur, the voice, the articulations and the rest.
std::string noteInputBarJson(const mu::engraving::Score* score);

//! Item L9f: NotationActionController::noteOrRestSelected, which enables the tuplets: in note input, or a note or a rest
//! selected (NOTE_REST_TYPES). The toolbar's JSON says it too ("noteRest"), for the page's menus.
bool noteInputNoteOrRestSelected(const mu::engraving::Score* score);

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
void noteInputAddNote(mu::engraving::Score* score, const mu::engraving::NoteInputParams& params, bool currentChord,
                      bool insert = false);

//! NotationNoteInput::setAccidental (Score::toggleAccidental)
void noteInputSetAccidental(mu::engraving::Score* score, mu::engraving::AccidentalType type);

//! NotationNoteInput::setCurrentVoice
void noteInputSetVoice(mu::engraving::Score* score, mu::engraving::voice_idx_t voice);

//! Item L9d: NotationInteraction::toggleAccidentalForSelection ("Toggle accidental": the selection's notes get the
//! accidental, or lose it when all have it already), with a selection
void noteInputToggleAccidentalForSelection(mu::engraving::Score* score, mu::engraving::AccidentalType type);

//! Item L9d: NotationInteraction::changeSelectedElementsVoice ("Change voice"), with a selection
void noteInputChangeVoice(mu::engraving::Score* score, mu::engraving::voice_idx_t voice);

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
//! the input's voice, with a line of that color on its left (`line` wide). Item L26g: the place it is at, by its track, its tick
//! and its measure's number
struct NoteInputCursor {
    muse::RectF rect;
    const mu::engraving::Page* page = nullptr;
    int voice = 0;
    double line = 0;
    int track = 0;
    int tick = 0;
    int measure = 0;
};
NoteInputCursor noteInputCursor(const mu::engraving::Score* score);
}
