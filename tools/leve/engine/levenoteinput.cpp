/*
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * The note input the Braille panel calls (item L3f2). See levenoteinput.h.
 */
#include "levenoteinput.h"

#include <algorithm>

#include "engraving/dom/chord.h"
#include "engraving/dom/hook.h"
#include "engraving/dom/input.h"
#include "engraving/dom/masterscore.h"
#include "engraving/dom/measure.h"
#include "engraving/dom/mscore.h"
#include "engraving/dom/note.h"
#include "engraving/dom/page.h"
#include "engraving/dom/part.h"
#include "engraving/dom/instrument.h"
#include "engraving/dom/rest.h"
#include "engraving/dom/segment.h"
#include "engraving/dom/slur.h"
#include "engraving/dom/staff.h"
#include "engraving/dom/stafftype.h"
#include "engraving/dom/stringdata.h"
#include "engraving/dom/system.h"
#include "engraving/dom/tuplet.h"
#include "engraving/dom/utils.h"

using namespace muse;
using namespace mu::engraving;

namespace {
//! NotationNoteInput::updateInputState: the input state from the selection. ("Add accidental, dots and articulations to
//! the next note entered" is on by default, NotationConfiguration: what InputState::update gives is kept.)
void updateInputState(Score* score)
{
    score->inputState().update(score->selection());
}

//! The view (noteInputSetView), as m_getViewRectFunc gives it
leve::NoteInputView& view()
{
    static leve::NoteInputView s_view;
    return s_view;
}

//! NotationNoteInput::resolveNoteInputStartPosition. Item L3f4: without a selection, the first note or rest of voice 1
//! of the page in the view (the page finds the page and the part of the view on it, noteInputSetView).
EngravingItem* resolveNoteInputStartPosition(Score* score)
{
    ChordRest* topLeftChordRest = nullptr;

    const leve::NoteInputView& viewOnPage = view();
    if (score->selection().isNone() && viewOnPage.page) {
        // no selection
        // choose page in current view (favor top left quadrant if possible)
        // select first (top/left) chordrest of that page in current view
        // or, CR at last selected position if that is in view
        Page* page = viewOnPage.page;

        if (page) {
            double tlY = 0.0;
            Fraction tlTick = Fraction(0, 1);
            //! (the page gives `intersect` already in the page's units)
            const RectF intersect = viewOnPage.rect;
            std::vector<EngravingItem*> el = page->items(intersect);

            const ChordRest* lastSelected = score->selection().currentCR();

            if (lastSelected && lastSelected->voice()) {
                // if last selected CR was not in voice 1,
                // find CR in voice 1 instead
                track_idx_t track = trackZeroVoice(lastSelected->track());
                const Segment* s = lastSelected->segment();
                if (s) {
                    lastSelected = s->nextChordRest(track, true);
                }
            }

            for (EngravingItem* e : el) {
                // loop through visible elements
                // looking for the CR in voice 1 with earliest tick and highest staff position
                // but stop if we find the last selected CR
                ElementType et = e->type();
                if (et == ElementType::NOTE || et == ElementType::REST) {
                    if (e->voice()) {
                        continue;
                    }
                    ChordRest* cr;
                    if (et == ElementType::NOTE) {
                        cr = toChordRest(e->parent());
                        if (!cr) {
                            continue;
                        }
                    } else {
                        cr = toChordRest(e);
                    }
                    if (cr == lastSelected) {
                        topLeftChordRest = cr;
                        break;
                    }
                    // compare ticks rather than x position
                    // to make sure we favor earlier rather than later systems
                    // even though later system might have note farther to left
                    Fraction crTick = Fraction(0, 1);
                    if (cr->segment()) {
                        crTick = cr->segment()->tick();
                    } else {
                        continue;
                    }
                    // compare staff Y position rather than note Y position
                    // to be sure we do not reject earliest note
                    // just because it is lower in pitch than subsequent notes
                    double crY = 0.0;
                    if (cr->measure() && cr->measure()->system()) {
                        crY = cr->measure()->system()->staffYpage(cr->staffIdx());
                    } else {
                        continue;
                    }
                    if (topLeftChordRest) {
                        if (crTick <= tlTick && crY <= tlY) {
                            topLeftChordRest = cr;
                            tlTick = crTick;
                            tlY = crY;
                        }
                    } else {
                        topLeftChordRest = cr;
                        tlTick = crTick;
                        tlY = crY;
                    }
                }
            }
        }
    }

    EngravingItem* el = topLeftChordRest ? topLeftChordRest : score->selection().element();
    if (!el) {
        el = score->selection().firstChordRest();
    }

    const InputState& is = score->inputState();

    if (!el) {
        if (const Segment* segment = is.lastSegment()) {
            el = segment->element(is.track());
        }
    }

    if (!el || (!el->isChordRest() && !el->isNote())) {
        // if no note/rest is selected, start with voice 0
        track_idx_t track = is.track() == muse::nidx ? 0 : (is.track() / VOICES) * VOICES;
        // try to find an appropriate measure to start in
        Fraction tick = el ? el->tick() : Fraction(0, 1);
        el = score->searchNote(tick, track);
        if (!el) {
            el = score->searchNote(Fraction(0, 1), track);
        }
    }

    if (!el) {
        return nullptr;
    }

    if (el->isChord()) {
        Chord* c = toChord(el);
        Note* note = c->selectedNote();
        if (note == 0) {
            note = c->upNote();
        }
        el = note;
    }

    return el;
}

//! MScoreErrorsController's state as the engine keeps it (item L3f4): the error of the dialog open
//! (m_currentDialogError, by its name), the errors whose "Don't show this message again" was checked
//! (NotationConfiguration::needToShowMScoreError false), and the errors to show, in order
struct Errors {
    std::string dialogOpen;
    std::set<std::string> hidden;
    std::vector<std::string> toShow;
};
Errors& errors()
{
    static Errors s_errors;
    return s_errors;
}

//! NotationNoteInput::startEdit and apply (NotationUndoStack::prepareChanges and commitChanges)
void startEdit(Score* score, const TranslatableString& actionName)
{
    score->startCmd(actionName);
}

void apply(Score* score)
{
    score->endCmd();
}
}

void leve::noteInputSetView(const NoteInputView& v)
{
    view() = v;
}

void leve::checkAndShowError()
{
    //! MScoreErrorsController::checkAndShowMScoreError
    MsError err = MScore::_error;
    Errors& state = errors();
    if (err == MsError::MS_NO_ERROR || MScore::errorToString(err) == state.dialogOpen) {
        return;
    }

    MScore::setError(MsError::MS_NO_ERROR); // reset

    const std::string name = MScore::errorToString(err);
    if (state.hidden.count(name)) {
        return;
    }

    //! (the title and the message are the page's: the dialog is)
    state.dialogOpen = name;
    state.toShow.push_back(name);
}

void leve::errorsBegin(const std::string& dialogOpen, const std::set<std::string>& hidden)
{
    Errors& state = errors();
    state.dialogOpen = dialogOpen;
    state.hidden = hidden;
    state.toShow.clear();
}

std::vector<std::string> leve::errorsTake()
{
    std::vector<std::string> shown;
    shown.swap(errors().toShow);
    return shown;
}

bool leve::noteInputMode(const Score* score)
{
    return score && score->inputState().noteEntryMode();
}

bool leve::noteInputStart(Score* score)
{
    if (!score || noteInputMode(score)) {
        return false;
    }

    EngravingItem* el = resolveNoteInputStartPosition(score);
    if (!el) {
        return false;
    }

    //! m_interaction->select({ el }, SelectType::SINGLE, 0), and the listener of its selectionChanged (not yet in note
    //! input: updateInputState)
    score->select(el, SelectType::SINGLE, 0);
    score->setSelectionChanged(false);
    updateInputState(score);

    InputState& is = score->inputState();

    TDuration d(is.duration());
    if (!d.isValid() || d.isZero() || d.type() == DurationType::V_MEASURE) {
        is.setDuration(TDuration(DurationType::V_QUARTER));
    }
    is.setAccidentalType(AccidentalType::NONE);

    is.setRest(false);
    is.setNoteEntryMode(true);
    //! (BY_NOTE_NAME is there on every staff, and needs no input note: shouldSetupInputNote is false)
    is.setNoteEntryMethod(NoteEntryMethod::BY_NOTE_NAME);

    const Staff* staff = score->staff(is.track() / VOICES);
    if (staff && staff->staffType(is.tick())->group() == StaffGroup::TAB) {
        int strg = 0;                           // assume topmost string as current string
        // if entering note entry with a note selected and the note has a string
        // set InputState::_string to note physical string
        if (el->isNote()) {
            strg = (toNote(el))->string();
        }
        is.setString(strg);
    }
    return true;
}

void leve::noteInputEnd(Score* score)
{
    if (!noteInputMode(score)) {
        return;
    }

    InputState& is = score->inputState();
    is.setNoteEntryMode(false);

    if (is.slur()) {
        const std::vector<SpannerSegment*>& el = is.slur()->spannerSegments();
        if (!el.empty()) {
            el.front()->setSelected(false);
        }
        is.setSlur(0);
    }

    updateInputState(score);
}

void leve::noteInputAddNote(Score* score, const NoteInputParams& params, bool currentChord)
{
    startEdit(score, currentChord ? TranslatableString("undoableAction", "Add note to chord")
              : TranslatableString("undoableAction", "Enter note"));
    score->cmdAddPitch(params, currentChord, false);
    apply(score);

    checkAndShowError();
}

void leve::noteInputSetAccidental(Score* score, AccidentalType type)
{
    score->toggleAccidental(type);

    checkAndShowError();
}

void leve::noteInputSetVoice(Score* score, voice_idx_t voice)
{
    InputState& inputState = score->inputState();
    //! (isVoiceIndexValid: below VOICES)
    if (voice >= VOICES || voice == inputState.voice()) {
        return;
    }
    inputState.setVoice(voice);
}

void leve::noteInputAddTuplet(Score* score, const Fraction& ratio)
{
    const InputState& inputState = score->inputState();

    startEdit(score, TranslatableString("undoableAction", "Add tuplet"));
    score->expandVoice();
    ChordRest* chordRest = inputState.cr();
    if (chordRest) {
        //! (TupletOptions: autoBaseLen false, the number shown and the bracket where needed)
        score->changeCRlen(chordRest, inputState.duration());
        score->addTuplet(chordRest, ratio, TupletNumberType::SHOW_NUMBER, TupletBracketType::AUTO_BRACKET);
    }
    apply(score);
}

void leve::noteInputDoubleDuration(Score* score, bool halve)
{
    startEdit(score, halve ? TranslatableString("undoableAction", "Halve note input duration")
              : TranslatableString("undoableAction", "Double note input duration"));
    if (halve) {
        score->cmdPadNoteDecreaseTAB();
    } else {
        score->cmdPadNoteIncreaseTAB();
    }
    apply(score);

    checkAndShowError();
}

void leve::noteInputPutRest(Score* score, const TDuration& duration)
{
    if (score->selection().isNone()) {
        return;
    }
    // Calls `startEdit` internally
    score->cmdEnterRest(duration);
}

void leve::noteInputMovePitch(Score* score, bool up, UpDownMode mode)
{
    if (score->selection().element() && score->selection().element()->isRest()) {
        startEdit(score, TranslatableString("undoableAction", "Change vertical position"));
        score->cmdMoveRest(toRest(score->selection().element()), up ? DirectionV::UP : DirectionV::DOWN);
    } else {
        startEdit(score, TranslatableString("undoableAction", "Change pitch"));
        score->upDown(up, mode);
    }
    apply(score);
}

void leve::noteInputIncDecDuration(Score* score, int steps, bool stepByDots)
{
    if (score->selection().isNone()) {
        return;
    }
    startEdit(score, steps > 0 // negative: increase, positive: decrease
              ? TranslatableString("undoableAction", "Decrease duration")
              : TranslatableString("undoableAction", "Increase duration"));
    score->cmdIncDecDuration(steps, stepByDots);
    apply(score);
}

void leve::noteInputDeleteSelection(Score* score)
{
    if (score->selection().isNone()) {
        return;
    }
    startEdit(score, TranslatableString("undoableAction", "Delete"));
    score->cmdDeleteSelection();

    checkAndShowError();
    apply(score);
}

namespace {
RectF segmentContentRect(const Segment* segment, track_idx_t track)
{
    RectF result;

    const EngravingItem* el = segment->element(track);
    if (!el) {
        return result;
    }

    if (el->isChord()) {
        const Chord* chord = toChord(el);
        for (const Note* note: chord->notes()) {
            result.unite(note->ldata()->bbox().translated(note->pos()));
        }

        if (Hook* hook = chord->hook()) {
            result.unite(hook->ldata()->bbox().translated(hook->pos()));
        }
    } else if (el->isRest() && !toRest(el)->isFullMeasureRest()) {
        result.unite(el->ldata()->bbox());
    }

    return result;
}
}

leve::NoteInputCursor leve::noteInputCursor(const Score* score)
{
    NoteInputCursor cursor;
    if (!noteInputMode(score)) {
        return cursor;
    }

    const InputState& inputState = score->inputState();
    cursor.voice = static_cast<int>(inputState.voice());
    const Segment* segment = inputState.segment();
    if (!segment) {
        return cursor;
    }

    const System* system = segment->measure()->system();
    if (!system || !system->page()) {
        return cursor;
    }

    const track_idx_t track = inputState.track() == muse::nidx ? 0 : inputState.track();
    const staff_idx_t staffIdx = track2staff(track);

    const Staff* staff = score->staff(staffIdx);
    if (!staff) {
        return cursor;
    }

    const double globalSpatium = score->style().spatium();

    const StaffType* staffType = staff->staffType(inputState.tick());
    const bool isTabStaff = staffType->isTabStaff();
    const double localSpatium = staffType->spatium();

    const double defaultWidth = score->noteHeadWidth() * localSpatium / globalSpatium;

    const RectF contentRect = segmentContentRect(segment, track);
    double x = contentRect.x() + segment->pagePos().x();

    const Millimetre barNoteDist = score->style().styleMM(Sid::barNoteDistance);
    if (segment->x() < barNoteDist) {
        x += barNoteDist - segment->x();
    }

    double y = system->staffCanvasYpage(staffIdx);
    double w = contentRect.width() > 0 ? contentRect.width() : defaultWidth;
    double h = 0.0;

    double sideMargin = 0.0;

    if (isTabStaff) {
        const double minWidth = 2.0 * globalSpatium;
        sideMargin = std::max(0.3 * globalSpatium, 0.5 * (minWidth - w));
    } else {
        sideMargin = 0.5 * globalSpatium;
    }

    // Don't extend further to the left than the center between the current and previous segment
    const Segment* prevSeg = segment->prev1WithElemsOnTrack(track, SegmentType::ChordRest);
    if (prevSeg && prevSeg->measure() == segment->measure()) {
        const RectF prevSegContentRect = segmentContentRect(prevSeg, track);
        if (prevSegContentRect.width() > 0) {
            const double centerBetweenPrevSegRightAndCurrSegLeft = (prevSeg->pagePos().x() + prevSegContentRect.right() + x) * 0.5;
            sideMargin = std::min(sideMargin, x - centerBetweenPrevSegRightAndCurrSegLeft);
        }
    }

    x -= sideMargin;
    w += 2 * sideMargin;

    const double yOffset = staffType->yoffset().val() * localSpatium;
    y += yOffset;

    const int inputStateStringsCount = inputState.string();
    const int instrumentStringsCount = static_cast<int>(staff->part()->instrument()->stringData()->strings());

    const double lineDist = staffType->lineDistance().val() * localSpatium;

    if (isTabStaff && inputStateStringsCount >= 0 && inputStateStringsCount <= instrumentStringsCount) {
        h = lineDist;
        y += staffType->physStringToYOffset(inputStateStringsCount) * localSpatium;
        y -= (staffType->onLines() ? lineDist * 0.5 : lineDist);
    } else {
        const double skylineMargin = 0.75 * localSpatium;
        const int lines = staffType->lines();

        h = (lines - 1) * lineDist + 2 * skylineMargin;
        y -= skylineMargin;
    }

    //! (NotationConfiguration::canvasOrientation: the desktop adds the page's place in its view, the page its own)
    cursor.rect = RectF(x, y, w, h);
    cursor.page = system->page();
    //! NoteInputCursor::paint's left line: an int there
    cursor.line = static_cast<int>(0.14 * localSpatium);
    return cursor;
}
