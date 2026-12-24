/*
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * The note input the Braille panel calls (item L3f2). See levenoteinput.h.
 */
#include "levenoteinput.h"

#include <algorithm>
#include <set>
#include <sstream>

#include "engraving/dom/articulation.h"
#include "engraving/dom/chord.h"
#include "engraving/dom/drumset.h"
#include "engraving/dom/hook.h"
#include "engraving/dom/input.h"
#include "engraving/dom/masterscore.h"
#include "engraving/dom/measure.h"
#include "engraving/dom/mscore.h"
#include "engraving/dom/note.h"
#include "engraving/dom/page.h"
#include "engraving/dom/part.h"
#include "engraving/dom/pitchspelling.h"
#include "engraving/dom/instrument.h"
#include "engraving/dom/rest.h"
#include "engraving/dom/segment.h"
#include "engraving/dom/slur.h"
#include "engraving/dom/staff.h"
#include "engraving/dom/stafftype.h"
#include "engraving/dom/stem.h"
#include "engraving/dom/stringdata.h"
#include "engraving/dom/system.h"
#include "engraving/dom/tie.h"
#include "engraving/dom/tuplet.h"
#include "engraving/dom/utils.h"

#include "leveconfiguration.h"
#include "leveselection.h"

using namespace muse;
using namespace mu::engraving;

namespace {
//! NotationNoteInput::updateInputState: the input state from the selection. Item L9r13: with accidentals, dots and
//! articulations applied to the previous note entered (NotationConfiguration), the input's are cleared.
void updateInputState(Score* score)
{
    InputState& is = score->inputState();
    is.update(score->selection());
    if (!leve::noteInputSettings.addAccidentalDotsArticulationsToNextNoteEntered) {
        is.setAccidentalType(AccidentalType::NONE);
        is.setDots(0);
        is.setArticulationIds({});
    }
}

//! Item L9r2: noteInputMethodAvailable (by duration is not on a tablature)
bool noteInputMethodAvailable(NoteEntryMethod method, const Staff* staff, const Fraction& tick)
{
    if (method == NoteEntryMethod::BY_DURATION) {
        return staff && !staff->isTabStaff(tick);
    }
    return true;
}

//! Item L9r2: NotationNoteInput::shouldSetupInputNote
bool shouldSetupInputNote(const Score* score)
{
    const InputState& is = score->inputState();
    return is.usingNoteEntryMethod(NoteEntryMethod::BY_DURATION) || is.usingNoteEntryMethod(NoteEntryMethod::RHYTHM);
}

//! Item L9r2: NotationNoteInput::noteValForLine
NoteVal noteValForLine(Score* score, int line)
{
    const InputState& is = score->inputState();
    Position pos;
    pos.segment = is.segment();
    pos.staffIdx = is.staffIdx();
    pos.line = line;
    bool error = false;
    return score->noteValForPosition(pos, is.accidentalType(), error);
}

//! Item L9r2: NotationNoteInput::setupInputNote: the selected note's, or the middle line's (a tablature's top string's
//! open fret, a drumset's note)
void setupInputNote(Score* score)
{
    InputState& is = score->inputState();
    const EngravingItem* selectedItem = score->selection().element();

    if (selectedItem && selectedItem->isNote()) {
        is.setNotes({ toNote(selectedItem)->noteVal() });
        return;
    }

    const Fraction tick = is.tick();
    Staff* staff = is.staff();
    if (!staff) {
        return;
    }
    NoteVal nval;

    if (staff->isTabStaff(tick)) {
        if (const StringData* stringData = staff->part()->stringData(tick, is.staffIdx())) {
            nval.fret = 0;
            nval.string = is.string();
            nval.pitch = stringData->getPitch(nval.string, nval.fret, staff);
        }
    } else if (staff->isDrumStaff(tick)) {
        if (const Drumset* drumset = is.drumset()) {
            nval.pitch = is.drumNote();

            if (nval.pitch < 0) {
                nval.pitch = drumset->nextPitch(nval.pitch);
            }

            if (drumset->isValid(nval.pitch)) {
                nval.headGroup = drumset->noteHead(nval.pitch);
            }
        }
    } else {
        nval = noteValForLine(score, staff->middleLine(tick));
    }

    if (nval.pitch > 0) {
        is.setNotes({ nval });
    }
}

//! Item L9r2: NotationNoteInput::setInputNotes
void setInputNotes(Score* score, const NoteValList& notes)
{
    InputState& is = score->inputState();
    if (is.notes() == notes) {
        return;
    }
    if (!notes.empty()) {
        if (const Drumset* drumset = is.drumset()) {
            const int pitch = notes.front().pitch;
            is.setDrumNote(pitch);
            is.setVoice(drumset->voice(pitch));
        }
    }
    is.setNotes(notes);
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

//! NotationNoteInput::startEdit and apply (NotationUndoStack::prepareChanges and commitChanges). Item L9a: and, as the
//! undo stack's stackChanged does after the change, NotationInteraction::notifyAboutSelectionChangedIfNeed, whose
//! listener sets the input state from the selection out of note input (noteInputSelectionNotify)
void startEdit(Score* score, const TranslatableString& actionName)
{
    score->startCmd(actionName);
}

void apply(Score* score)
{
    score->endCmd();
    leve::noteInputSelectionNotify(score);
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

bool leve::noteInputStart(Score* score, const EngravingItem** started, NoteEntryMethod method)
{
    if (!score || noteInputMode(score)) {
        return false;
    }

    EngravingItem* el = resolveNoteInputStartPosition(score);
    if (!el) {
        return false;
    }
    if (started) {
        *started = el;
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

    const Staff* staff = score->staff(is.track() / VOICES);

    //! Item L9r2: the method asked for, when the staff has it (by note name otherwise), and its input note
    if (noteInputMethodAvailable(method, staff, is.tick())) {
        is.setNoteEntryMethod(method);
    } else {
        is.setNoteEntryMethod(NoteEntryMethod::BY_NOTE_NAME);
    }

    if (shouldSetupInputNote(score)) {
        setupInputNote(score);
    }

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

void leve::noteInputFollowSelection(Score* score)
{
    if (!score) {
        return;
    }
    if (!noteInputMode(score)) {
        updateInputState(score);
    } else if (shouldSetupInputNote(score)) {
        //! Item L9r2: by duration and rhythm, the input note set up again on another staff
        const InputState& is = score->inputState();
        if (track2staff(is.prevTrack()) != is.staffIdx()) {
            setupInputNote(score);
        }
    }
}

void leve::noteInputSetMethod(Score* score, NoteEntryMethod method)
{
    InputState& is = score->inputState();
    if (is.usingNoteEntryMethod(method)) {
        return;
    }
    if (!noteInputMethodAvailable(method, is.staff(), is.tick())) {
        return;
    }
    is.setNoteEntryMethod(method);
    if (shouldSetupInputNote(score)) {
        setupInputNote(score);
    }
}

void leve::noteInputSetInputNote(Score* score, const NoteInputParams& params)
{
    InputState& is = score->inputState();
    if (!is.isValid()) {
        return;
    }
    const Staff* staff = is.staff();
    const Fraction tick = is.tick();

    NoteVal nval;
    if (staff->isDrumStaff(tick)) {
        const Drumset* drumset = is.drumset();
        if (drumset && drumset->isValid(params.drumPitch)) {
            nval.pitch = params.drumPitch;
            nval.headGroup = drumset->noteHead(params.drumPitch);
        }
    } else {
        nval = noteValForLine(score, relStep(params.step, staff->clef(tick)));
    }

    if (nval.pitch > 0) {
        setInputNotes(score, { nval });
    }
}

void leve::noteInputMoveInputNotes(Score* score, bool up, UpDownMode mode)
{
    InputState& is = score->inputState();
    if (!is.isValid()) {
        return;
    }

    is.setAccidentalType(AccidentalType::NONE);

    const Staff* staff = is.staff();
    const Fraction tick = is.tick();

    NoteValList notes;
    for (const NoteVal& val : is.notes()) {
        NoteVal newVal;

        if (staff->isDrumStaff(tick)) {
            if (const Drumset* drumset = is.drumset()) {
                newVal.pitch = up ? drumset->nextPitch(val.pitch) : drumset->prevPitch(val.pitch);

                if (drumset->isValid(newVal.pitch)) {
                    newVal.headGroup = drumset->noteHead(newVal.pitch);
                    notes.push_back(newVal);
                }
            }
            continue;
        }

        switch (mode) {
        case UpDownMode::CHROMATIC:
            newVal.pitch = val.pitch + (up ? 1 : -1);
            break;
        case UpDownMode::DIATONIC: {
            const int oldLine = noteValToLine(val, staff, tick);
            const int newLine = oldLine + (up ? -1 : 1);
            newVal = noteValForLine(score, newLine);
        } break;
        case UpDownMode::OCTAVE:
            newVal = val;
            newVal.pitch += up ? PITCH_DELTA_OCTAVE : -PITCH_DELTA_OCTAVE;
            break;
        }

        newVal.pitch = clampPitch(newVal.pitch);
        notes.push_back(newVal);
    }

    setInputNotes(score, notes);
}

void leve::noteInputRealtimeAdvance(Score* score, bool allowTransposition)
{
    startEdit(score, TranslatableString("undoableAction", "Realtime advance"));
    score->realtimeAdvance(allowTransposition);
    apply(score);
}

void leve::noteInputSetInputNotes(Score* score, const NoteValList& notes)
{
    setInputNotes(score, notes);
}

bool leve::noteInputSelectionNotify(Score* score)
{
    if (!score || !score->selectionChanged()) {
        return false;
    }
    score->setSelectionChanged(false);
    noteInputFollowSelection(score);
    return true;
}

std::string leve::noteInputStateSave(Score* score)
{
    if (!score) {
        return std::string();
    }
    std::ostringstream out;
    const InputState& is = score->inputState();
    out << (is.noteEntryMode() ? 1 : 0) << " " << static_cast<int>(is.noteEntryMethod()) << " "
        << static_cast<long long>(is.prevTrack() == muse::nidx ? -1 : static_cast<long long>(is.prevTrack())) << " "
        << static_cast<long long>(is.track() == muse::nidx ? -1 : static_cast<long long>(is.track())) << " " << is.drumNote() << " "
        << is.string() << " " << selectionSegmentKey(score, is.segment()) << " " << selectionSegmentKey(score, is.lastSegment()) << " "
        << static_cast<int>(is.duration().type()) << " " << is.duration().dots() << " " << (is.rest() ? 1 : 0) << " "
        << static_cast<int>(is.noteType()) << " " << static_cast<int>(is.beamMode()) << " " << static_cast<int>(is.accidentalType())
        << " " << is.articulationIds().size();
    for (SymId id : is.articulationIds()) {
        out << " " << static_cast<int>(id);
    }
    out << " " << is.notes().size();
    for (const NoteVal& v : is.notes()) {
        out << " " << v.pitch << " " << v.velocityOverride << " " << v.tpc1 << " " << v.tpc2 << " " << v.fret << " " << v.string << " "
            << static_cast<int>(v.headGroup);
    }
    //! Item L9e: the input's slur (the slur action's, which the notes entered next make longer), when there is one: "L",
    //! its tick, its track and its place among the score's slurs of that tick and track (Score::spanner)
    if (const Slur* slur = is.slur()) {
        int place = 0;
        const auto range = score->spanner().equal_range(slur->tick().ticks());
        for (auto it = range.first; it != range.second && it->second != slur; ++it) {
            if (it->second->isSlur() && it->second->track() == slur->track()) {
                ++place;
            }
        }
        out << " L " << slur->tick().ticks() << " " << slur->track() << " " << place;
    }
    return out.str();
}

void leve::noteInputStateRestore(Score* score, const std::string& saved)
{
    if (!score) {
        return;
    }
    std::istringstream i(saved);
    int entry = 0;
    int method = 0;
    long long prevTrack = 0;
    long long track = 0;
    int drumNote = -1;
    int string = 0;
    std::string segment;
    std::string lastSegment;
    int durationType = 0;
    int dots = 0;
    int rest = 0;
    int noteType = 0;
    int beamMode = 0;
    int accidental = 0;
    size_t count = 0;
    i >> entry >> method >> prevTrack >> track >> drumNote >> string >> segment >> lastSegment >> durationType >> dots >> rest >> noteType
    >> beamMode >> accidental >> count;
    std::set<SymId> articulations;
    for (size_t k = 0; k < count; ++k) {
        int id = 0;
        i >> id;
        articulations.insert(static_cast<SymId>(id));
    }
    i >> count;
    NoteValList notes;
    for (size_t k = 0; k < count; ++k) {
        NoteVal v;
        int headGroup = 0;
        i >> v.pitch >> v.velocityOverride >> v.tpc1 >> v.tpc2 >> v.fret >> v.string >> headGroup;
        v.headGroup = static_cast<NoteHeadGroup>(headGroup);
        notes.push_back(v);
    }
    InputState& is = score->inputState();
    is.setNoteEntryMode(entry != 0);
    is.setNoteEntryMethod(static_cast<NoteEntryMethod>(method));
    is.setTrack(prevTrack < 0 ? muse::nidx : static_cast<track_idx_t>(prevTrack));
    is.setTrack(track < 0 ? muse::nidx : static_cast<track_idx_t>(track));
    is.setDrumNote(drumNote);
    is.setString(string);
    is.setSegment(selectionSegmentOf(score, segment));
    is.setLastSegment(selectionSegmentOf(score, lastSegment));
    TDuration duration(static_cast<DurationType>(durationType));
    duration.setDots(dots);
    is.setDuration(duration);
    is.setRest(rest != 0);
    is.setNoteType(static_cast<NoteType>(noteType));
    is.setBeamMode(static_cast<BeamMode>(beamMode));
    is.setAccidentalType(static_cast<AccidentalType>(accidental));
    is.setArticulationIds(articulations);
    is.setNotes(notes);
    //! Item L9e: the input's slur, as NotationNoteInput::addSlur sets it (its front segment drawn selected)
    Slur* slur = nullptr;
    std::string tag;
    int slurTick = 0;
    long long slurTrack = 0;
    int place = 0;
    if (i >> tag && tag == "L" && i >> slurTick >> slurTrack >> place) {
        const auto range = score->spanner().equal_range(slurTick);
        for (auto it = range.first; it != range.second && !slur; ++it) {
            if (it->second->isSlur() && static_cast<long long>(it->second->track()) == slurTrack && place-- == 0) {
                slur = toSlur(it->second);
            }
        }
    }
    is.setSlur(slur);
    if (slur && !slur->spannerSegments().empty()) {
        slur->spannerSegments().front()->setSelected(true);
    }
}

void leve::noteInputPadNote(Score* score, Pad pad)
{
    startEdit(score, TranslatableString("undoableAction", "Pad note"));
    score->padToggle(pad);
    apply(score);

    checkAndShowError();
}

void leve::noteInputToggleDots(Score* score, Pad dots)
{
    if (dots < Pad::DOT || dots > Pad::DOT4 || score->selection().isNone()) {
        return;
    }

    startEdit(score, TranslatableString("undoableAction", "Toggle augmentation dots"));
    score->padToggle(dots, true /*toggleForSelectionOnly*/);
    apply(score);
}

namespace {
//! NoteInputBarModel::elementToChordRest
const ChordRest* elementToChordRest(const EngravingItem* element)
{
    if (!element) {
        return nullptr;
    }
    if (element->isChordRest()) {
        return toChordRest(element);
    }
    if (element->isNote()) {
        return toNote(element)->chord();
    }
    if (element->isStem()) {
        return toStem(element)->chord();
    }
    if (element->isHook()) {
        return toHook(element)->chord();
    }
    return nullptr;
}

//! NoteInputBarModel::resolveCurrentDurationType
DurationType resolveCurrentDurationType(const Score* score)
{
    if (leve::noteInputMode(score)) {
        return score->inputState().duration().type();
    }
    const Selection& selection = score->selection();
    if (selection.isNone() || selection.isRange()) {
        return DurationType::V_INVALID;
    }
    DurationType result = DurationType::V_INVALID;
    bool isFirstElement = true;
    for (const EngravingItem* element : selection.elements()) {
        const ChordRest* chordRest = elementToChordRest(element);
        if (!chordRest) {
            continue;
        }
        if (isFirstElement) {
            result = chordRest->durationType().type();
            isFirstElement = false;
        } else if (result != chordRest->durationType().type()) {
            return DurationType::V_INVALID;
        }
    }
    return result;
}

//! NoteInputBarModel::resolveCurrentVoiceIndex
int resolveCurrentVoiceIndex(const Score* score)
{
    constexpr int INVALID_VOICE = -1;
    if (leve::noteInputMode(score)) {
        return static_cast<int>(score->inputState().voice());
    }
    const Selection& selection = score->selection();
    if (selection.isNone() || selection.elements().empty()) {
        return INVALID_VOICE;
    }
    int voice = INVALID_VOICE;
    for (const EngravingItem* element : selection.elements()) {
        if (element->hasVoiceAssignmentProperties()) {
            VoiceAssignment voiceAssignment = element->getProperty(Pid::VOICE_ASSIGNMENT).value<VoiceAssignment>();
            if (voiceAssignment == VoiceAssignment::ALL_VOICE_IN_INSTRUMENT || voiceAssignment == VoiceAssignment::ALL_VOICE_IN_STAFF) {
                return INVALID_VOICE;
            }
        }
        int elementVoice = static_cast<int>(element->voice());
        if (elementVoice != voice && voice != INVALID_VOICE) {
            return INVALID_VOICE;
        }
        voice = elementVoice;
    }
    return voice;
}

//! NoteInputBarModel::resolveCurrentArticulations
std::set<SymId> resolveCurrentArticulations(const Score* score)
{
    if (leve::noteInputMode(score)) {
        return splitArticulations(score->inputState().articulationIds());
    }
    const Selection& selection = score->selection();
    if (selection.isNone()) {
        return {};
    }
    auto chordArticulations = [](const Chord* chord) {
        std::set<SymId> result;
        for (Articulation* articulation : chord->articulations()) {
            result.insert(articulation->symId());
        }
        result = flipArticulations(result, PlacementV::ABOVE);
        return splitArticulations(result);
    };
    std::set<SymId> result;
    bool isFirstNote = true;
    for (const EngravingItem* element : selection.elements()) {
        if (!element->isNote()) {
            continue;
        }
        const Note* note = toNote(element);
        if (isFirstNote) {
            result = chordArticulations(note->chord());
            isFirstNote = false;
        } else {
            std::set<SymId> currentNoteArticulations = chordArticulations(note->chord());
            for (auto it = result.begin(); it != result.end();) {
                if (currentNoteArticulations.find(*it) == currentNoteArticulations.end()) {
                    it = result.erase(it);
                } else {
                    ++it;
                }
            }
        }
    }
    return result;
}

//! NoteInputBarModel::resolveRestSelected
bool resolveRestSelected(const Score* score)
{
    if (leve::noteInputMode(score)) {
        return score->inputState().rest();
    }
    const Selection& selection = score->selection();
    if (selection.isNone() || selection.isRange()) {
        return false;
    }
    for (const EngravingItem* element : selection.elements()) {
        if (!element->isRest()) {
            return false;
        }
    }
    return true;
}
}

std::string leve::noteInputBarJson(const Score* score)
{
    //! NoteInputBarModel::isInputAllowed: the master notation has parts
    const bool allowed = score && !score->masterScore()->parts().empty();
    std::vector<const char*> checked;
    if (allowed) {
        const InputState& is = score->inputState();
        const bool noteInput = noteInputMode(score);
        //! NotationUiActions::actionChecked: the note input's own button
        if (noteInput) {
            checked.push_back("note-input");
        }
        //! updateNoteInputModeState (NOTE_INPUT_METHOD_ACTIONS)
        static const std::pair<const char*, NoteEntryMethod> methods[] = {
            { "note-input-by-note-name", NoteEntryMethod::BY_NOTE_NAME }, { "note-input-by-duration", NoteEntryMethod::BY_DURATION },
            { "note-input-rhythm", NoteEntryMethod::RHYTHM }, { "note-input-repitch", NoteEntryMethod::REPITCH },
            { "note-input-realtime-auto", NoteEntryMethod::REALTIME_AUTO },
            { "note-input-realtime-manual", NoteEntryMethod::REALTIME_MANUAL }, { "note-input-timewise", NoteEntryMethod::TIMEWISE },
        };
        for (const auto& [code, method] : methods) {
            if (noteInput && method == is.noteEntryMethod()) {
                checked.push_back(code);
            }
        }
        //! updateNoteDotState (NotationUiActions::actionDotCount)
        static const char* const dots[] = { "pad-dot", "pad-dot2", "pad-dot3", "pad-dot4" };
        for (int k = 0; k < 4; ++k) {
            if (is.duration().dots() == k + 1) {
                checked.push_back(dots[k]);
            }
        }
        //! updateNoteDurationState (NotationUiActions::actionDurationType)
        static const std::pair<const char*, DurationType> durations[] = {
            { "note-longa", DurationType::V_LONG }, { "note-breve", DurationType::V_BREVE }, { "pad-note-1", DurationType::V_WHOLE },
            { "pad-note-2", DurationType::V_HALF }, { "pad-note-4", DurationType::V_QUARTER }, { "pad-note-8", DurationType::V_EIGHTH },
            { "pad-note-16", DurationType::V_16TH }, { "pad-note-32", DurationType::V_32ND }, { "pad-note-64", DurationType::V_64TH },
            { "pad-note-128", DurationType::V_128TH }, { "pad-note-256", DurationType::V_256TH },
            { "pad-note-512", DurationType::V_512TH }, { "pad-note-1024", DurationType::V_1024TH },
        };
        const DurationType durationType = resolveCurrentDurationType(score);
        for (const auto& [code, type] : durations) {
            if (type == durationType) {
                checked.push_back(code);
            }
        }
        //! updateNoteAccidentalState (NotationUiActions::actionAccidentalType)
        static const std::pair<const char*, AccidentalType> accidentals[] = {
            { "flat2", AccidentalType::FLAT2 }, { "flat", AccidentalType::FLAT }, { "nat", AccidentalType::NATURAL },
            { "sharp", AccidentalType::SHARP }, { "sharp2", AccidentalType::SHARP2 },
        };
        for (const auto& [code, type] : accidentals) {
            if (type == is.accidentalType()) {
                checked.push_back(code);
            }
        }
        //! updateTieState and updateLvState (NotationSelection::notes(NoteFilter::WithTie))
        const std::vector<Note*> tiedNotes = Score::cmdTieNoteList(score->selection(), false);
        bool tie = !tiedNotes.empty();
        bool lv = !tiedNotes.empty();
        for (const Note* note : tiedNotes) {
            if (!note->tieFor() || note->laissezVib()) {
                tie = false;
            }
            if (!note->laissezVib()) {
                lv = false;
            }
        }
        if (tie) {
            checked.push_back("tie");
        }
        if (lv) {
            checked.push_back("lv");
        }
        //! updateSlurState
        if (is.slur()) {
            checked.push_back("add-slur");
        }
        //! updateVoicesState (NotationUiActions::actionVoice)
        static const char* const voices[] = { "voice-1", "voice-2", "voice-3", "voice-4" };
        const int voice = resolveCurrentVoiceIndex(score);
        if (voice >= 0 && voice < 4) {
            checked.push_back(voices[voice]);
        }
        //! updateArticulationsState (NotationUiActions::actionArticulationSymbolId)
        static const std::pair<const char*, SymId> articulations[] = {
            { "add-marcato", SymId::articMarcatoAbove }, { "add-sforzato", SymId::articAccentAbove },
            { "add-tenuto", SymId::articTenutoAbove }, { "add-staccato", SymId::articStaccatoAbove },
        };
        const std::set<SymId> current = resolveCurrentArticulations(score);
        for (const auto& [code, id] : articulations) {
            if (current.count(id)) {
                checked.push_back(code);
            }
        }
        //! updateRestState
        if (resolveRestSelected(score)) {
            checked.push_back("pad-rest");
        }
    }
    std::string list;
    for (const char* code : checked) {
        list += std::string(list.empty() ? "\"" : ", \"") + code + "\"";
    }
    //! Item L9r5: whether the input's staff is a tablature (NotationActionController::isTablatureStaff, and the
    //! shortcut contexts of UiContextResolver::isShortcutContextAllowed with the note input's state), and the keys of the
    //! input's drumset (NotationViewInputController::tryPercussionShortcut: Drumset::pitchForShortcut, the first pitch
    //! with the key), which the page tries before the shortcuts
    std::string drums;
    if (allowed) {
        if (const Drumset* drumset = score->inputState().drumset()) {
            std::set<std::string> seen;
            for (int pitch = 0; pitch < DRUM_INSTRUMENTS; ++pitch) {
                if (!drumset->isValid(pitch) || drumset->drum(pitch).shortcut.isEmpty()) {
                    continue;
                }
                const std::string key = drumset->drum(pitch).shortcut.toStdString();
                if (!seen.insert(key).second) {
                    continue;
                }
                std::string quoted;
                for (char c : key) {
                    if (c == '"' || c == '\\') {
                        quoted += '\\';
                    }
                    quoted += c;
                }
                drums += std::string(drums.empty() ? "" : ", ") + "\"" + quoted + "\": " + std::to_string(pitch);
            }
        }
    }
    const bool tab = allowed && score->inputState().staffGroup() == StaffGroup::TAB;
    //! Item L9r6: whether the element selected is a text, which Left and Right nudge (NotationActionController::move),
    //! so the page sends them as an action
    const EngravingItem* selected = score->selection().element();
    const bool text = selected && selected->isTextBase();
    //! Item L9r22: NotationPageModel::doUpdatePercussionPanelVisibility's test of the selection: something selected,
    //! and all of it on unpitched percussion (a range: each part of its staves has a drum staff, Part::hasDrumStaff, as
    //! NotationSelectionRange::selectedParts lists them; else each element's staff is a drum staff at its tick); and
    //! doUpdateDrumsetPanelVisibility's, the note input's drumset (the legacy panel opens in note input with one)
    const Selection& selection = score->selection();
    bool drumSel = !selection.isNone();
    if (drumSel && selection.isRange()) {
        for (staff_idx_t i = selection.staffStart(); i < selection.staffEnd() && drumSel; ++i) {
            const Staff* staff = score->staff(i);
            if (staff && staff->part() && !staff->part()->hasDrumStaff()) {
                drumSel = false;
            }
        }
    } else if (drumSel) {
        for (const EngravingItem* e : selection.elements()) {
            const Staff* staff = e->staff();
            if (!staff || !staff->isDrumStaff(e->tick())) {
                drumSel = false;
                break;
            }
        }
    }
    const bool kit = score->inputState().drumset() != nullptr;
    return std::string("{\"allowed\": ") + (allowed ? "true" : "false") + ", \"checked\": [" + list + "], \"noteRest\": "
           + (allowed && noteInputNoteOrRestSelected(score) ? "true" : "false") + ", \"tab\": " + (tab ? "true" : "false")
           + ", \"drums\": {" + drums + "}, \"text\": " + (text ? "true" : "false") + ", \"drumSel\": " + (drumSel ? "true" : "false")
           + ", \"kit\": " + (kit ? "true" : "false") + "}";
}

bool leve::noteInputNoteOrRestSelected(const Score* score)
{
    if (noteInputMode(score)) {
        return true;
    }
    return score && score->selection().elementsSelected({ ElementType::NOTE, ElementType::REST });
}

void leve::noteInputAddNote(Score* score, const NoteInputParams& params, bool currentChord, bool insert)
{
    startEdit(score, currentChord ? TranslatableString("undoableAction", "Add note to chord")
              : insert ? TranslatableString("undoableAction", "Insert note")
              : TranslatableString("undoableAction", "Enter note"));
    score->cmdAddPitch(params, currentChord, insert);
    apply(score);

    //! Item L9r2: by duration and rhythm, the input note again
    noteInputSetupInputNote(score);

    checkAndShowError();
}

void leve::noteInputSetupInputNote(Score* score)
{
    if (shouldSetupInputNote(score)) {
        setupInputNote(score);
    }
}

void leve::noteInputSetAccidental(Score* score, AccidentalType type)
{
    score->toggleAccidental(type);

    checkAndShowError();
}

void leve::noteInputToggleAccidentalForSelection(Score* score, AccidentalType type)
{
    //! NotationInteraction::toggleAccidentalForSelection
    if (score->selection().isNone()) {
        return;
    }

    bool accidentalAlreadyAdded = false;
    for (const EngravingItem* item : score->selection().elements()) {
        if (!item->isNote()) {
            continue;
        }

        if (toNote(item)->accidentalType() != type) {
            accidentalAlreadyAdded = false;
            break;
        }

        accidentalAlreadyAdded = true;
    }

    startEdit(score, TranslatableString("undoableAction", "Toggle accidental"));

    if (accidentalAlreadyAdded) {
        score->changeAccidental(AccidentalType::NONE);
    } else {
        score->changeAccidental(type);
    }

    apply(score);
}

void leve::noteInputChangeVoice(Score* score, voice_idx_t voice)
{
    //! NotationInteraction::changeSelectedElementsVoice
    if (score->selection().isNone()) {
        return;
    }

    //! (isVoiceIndexValid: below VOICES)
    if (voice >= VOICES) {
        return;
    }

    startEdit(score, TranslatableString("undoableAction", "Change voice"));
    score->changeSelectedElementsVoice(voice);
    apply(score);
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
    cursor.track = static_cast<int>(track);
    cursor.tick = segment->tick().ticks();
    cursor.measure = segment->measure()->no() + 1;
    return cursor;
}
