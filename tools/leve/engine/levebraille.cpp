/*
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * The Braille panel (items L3f and L3f2). See levebraille.h.
 */
#include "levebraille.h"

#include <algorithm>
#include <cmath>
#include <map>
#include <sstream>
#include <string>
#include <vector>

#include "engraving/dom/chord.h"
#include "engraving/dom/engravingitem.h"
#include "engraving/dom/factory.h"
#include "engraving/dom/guitarbend.h"
#include "engraving/dom/input.h"
#include "engraving/dom/instrument.h"
#include "engraving/dom/lyrics.h"
#include "engraving/dom/masterscore.h"
#include "engraving/dom/measure.h"
#include "engraving/dom/note.h"
#include "engraving/dom/part.h"
#include "engraving/dom/pitchspelling.h"
#include "engraving/dom/score.h"
#include "engraving/dom/segment.h"
#include "engraving/dom/select.h"
#include "engraving/dom/slur.h"
#include "engraving/dom/staff.h"
#include "engraving/dom/system.h"
#include "engraving/dom/tie.h"
#include "engraving/editing/undo.h"
#include "engraving/style/style.h"

#include "braille/internal/braille.h"
#include "braille/internal/braillecode.h"
#include "braille/internal/brailleinput.h"
#include "braille/internal/brailleinputparser.h"
#include "braille/internal/louis.h"

#include "log.h"

#include "leveselection.h"
#include "levenoteinput.h"

using namespace muse;
using namespace mu::engraving;
using mu::notation::NoteName;
using mu::braille::BrailleMode;

namespace mu::engraving {
//! Item L7i: the layout of the keys done again, kept until leveLayoutFlush (patch 0037, Score::update in cmd.cpp)
extern bool leveLayoutDeferred;
void leveLayoutFlush();
//! Item L7n: a layout changed a stem's beamCorrection (patch 0039, BeamLayout and ModifyDom::createStems)
extern bool leveBeamCorrectionChanged;
//! Item L7o: a layout wrote in the score what no later layout puts back (patch 0040: a note's parentheses property,
//! ChordLayout::createParenGroups; the ghost and visible of a guitar bend's or dive's notes, and the chord laid out again)
//! Item L7p: what a layout left written at its end (patch 0044: the ghost and visible of those notes as at the layout's
//! start, and the size of each symbol on a note; in the layout of what waited, leveLayoutFlush, the sizes put back)
extern bool leveLayoutWroteScore;
//! Item L7p: the layouts of the keys pressed, recorded when one wrote in the undo stack the fretting of a note tied or
//! bent back on a tablature (patch 0044, cmd.cpp), and done again by the commands of a key whose layout waits
void leveLayoutRecordBegin();
std::string leveLayoutRecordEnd();
void leveLayoutReplayBegin(const std::string& records);
bool leveLayoutReplayEnd();
}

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
//! Item L3f2: the mode (BrailleModel::load: navigation), and the six-key input's state (NotationBraille::brailleInput)
BrailleMode s_mode = BrailleMode::Navigation;
BrailleInputState* s_input = nullptr;
//! Preferences > Braille's "Interval direction" (BrailleConfiguration: Auto by default; the page sets it, item L3f3)
mu::braille::BrailleIntervalDirection s_intervalDirection = mu::braille::BrailleIntervalDirection::Auto;

BrailleEngravingItemList* list()
{
    if (!s_list) {
        s_list = new BrailleEngravingItemList();
    }
    return s_list;
}

BrailleInputState* brailleInput()
{
    if (!s_input) {
        s_input = new BrailleInputState();
        //! (left unset there until a duration is set: its value is read only for a note group the keys never choose)
        s_input->setCurrentDuration(DurationType::V_INVALID);
    }
    return s_input;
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

//! Item L7f: the panel of each score kept (brailleKeep), by the score's key. A pointer, as the others.
struct KeptPanel {
    BrailleEngravingItemList* list = nullptr;
    Measure* currentMeasure = nullptr;
    EngravingItem* currentItem = nullptr;
    const Score* listScore = nullptr;
    std::string info;
    int cursorPosition = 0;
    int start = -1;
    int end = -1;
    BrailleMode mode = BrailleMode::Navigation;
    BrailleInputState* input = nullptr;
};
std::map<int, KeptPanel>* s_keptPanels = nullptr;
//! The panel came back with its score (brailleBack): the next BrailleChange::Other keeps its elements
bool s_back = false;

//! Item L7i: keys being done again with one layout (leve::brailleReplay): the score, the panel's text and interval
//! direction from before them, put back after them (the end of each key's own replay, waiting while the next key goes
//! on from it), and whether each key was done and changed the undo stack. A pointer, as the others.
struct Replaying {
    const Score* score = nullptr;
    leve::BrailleText shown;
    int direction = 0;
    //! The end of the last key's replay is to be done (the text, the direction, the elements forgotten)
    bool ending = false;
    //! The last key was done (a key that goes on from one that was not is put back)
    bool lastDone = false;
    //! Every key was done and changed the undo stack, as when it was pressed
    bool asPressed = true;
    //! Item L7o: the score, or a part of it open, has a tablature (layoutRulesOf): a key kept before the item does not
    //! wait (ReplayScore::Unknown). Item L7p: or a symbol on a note smaller than its staff, or a note tied or bent back
    //! on a tablature to another pitch: nor does a key kept before the item (Unknown, and Kept, whose sizes and
    //! frettings were not counted)
    bool tablature = false;
    bool smallSymbols = false;
    bool frettings = false;
    //! Item L7j: the staff the last key wrote on, and whether the layout of a key on it can wait (staffMayWait)
    const Staff* staff = nullptr;
    bool staffWaits = true;
    //! Item L7n: the key being done again changed no stem's beamCorrection as it was pressed (beamsKept)
    bool beamsKept = false;
};
Replaying* s_replaying = nullptr;
//! Item L7o: the layout of the last key done again waited (leve::brailleReplayWaited)
bool s_lastKeyWaited = false;

//! Item L7i: the layout the keys done again kept is done now, before what reads it
void layoutNow()
{
    if (leveLayoutDeferred) {
        leveLayoutFlush();
    }
}

//! Item L7i: what is left of the key done again is laid out as it was pressed, each change with its layout: what it
//! did so far is laid out now, and the layout waits again from the next key. Item L7j: for a key that may change a beam
//! (beamsAround).
void layoutAsPressed()
{
    layoutNow();
    leveLayoutDeferred = false;
}

//! Item L7n: whether the key being done again changed no stem's beamCorrection when it was pressed (leve_braille_keys's
//! "beamsKept": no layout of it wrote another value, nor took away a stem that had one, patch 0039). Then its layout
//! waits near beams too (not beamsAround), and a key that changed one is laid out as pressed from its start
//! (brailleReplay): each layout the waiting leaves out had left every stem's beamCorrection as it was, and a stem the
//! key makes has none, as one made at the layout done later; so each layout done (of a state the keys' own layouts laid
//! out too: after a key or a change, before what reads the layout) finds every stem, in the score and in the undo stack,
//! with the beamCorrection it had there when the keys were pressed, and makes the same. The beams themselves are the
//! layout's, made again by it.
bool keyKeptBeams()
{
    return s_replaying && s_replaying->beamsKept;
}

//! Item L7j: a note or rest with a flag or a beam (shorter than a quarter), or a chord with grace notes
bool beamable(const ChordRest* cr)
{
    return cr->durationType().hooks() > 0 || (cr->isChord() && !toChord(cr)->graceNotes().empty());
}

//! Item L7j: whether `staff`, or a staff linked to it, has one (beamable) in the measures from `start` to `end` or the
//! ones next to them. The beams are the layout's: BeamLayout makes them and sets each stem's beamCorrection, which no
//! layout puts back (beamlayout.cpp; Stem::LayoutData); TLayout::layoutStem adds it to the stem's bounding box, and the
//! bounding boxes order the page's elements as they are drawn (Page::items, BspTree, Paint::paintItems). A stem that
//! leaves its beam keeps it, and one that Undo brings back keeps what it had. Laid out once with the keys around it, a
//! key that changes a beam leaves out the beams of the layouts in between, and stems keep another beamCorrection: the
//! same drawing in another order (barlines, 293 of 771 states, with the engine before too). So it is laid out as pressed
//! (item L7n: unless it changed no stem's beamCorrection when pressed, keyKeptBeams).
bool beamsAround(const Staff* staff, const Fraction& start, const Fraction& end)
{
    if (!staff) {
        return true;
    }
    for (const Staff* s : staff->staffList()) {
        const Score* sc = s->score();
        const Measure* first = sc->tick2measure(start);
        const Measure* last = sc->tick2measure(end > start ? end : start);
        if (!last) {
            last = sc->lastMeasure();
        }
        if (!first || !last) {
            return true;
        }
        first = first->prevMeasure() ? first->prevMeasure() : first;
        last = last->nextMeasure() ? last->nextMeasure() : last;
        const track_idx_t firstTrack = s->idx() * VOICES;
        for (const Measure* m = first; m; m = m->nextMeasure()) {
            for (const Segment* seg = m->first(SegmentType::ChordRest); seg; seg = seg->next(SegmentType::ChordRest)) {
                for (track_idx_t track = firstTrack; track < firstTrack + VOICES; ++track) {
                    const EngravingItem* e = seg->element(track);
                    if (e && e->isChordRest() && beamable(toChordRest(e))) {
                        return true;
                    }
                }
            }
            if (m == last) {
                break;
            }
        }
    }
    return false;
}

//! Item L7j: whether a change of `cr` (Delete, an interval added to it) may change a beam
bool beamsAt(const ChordRest* cr)
{
    return !cr || beamable(cr) || beamsAround(cr->staff(), cr->tick(), cr->tick() + cr->ticks());
}

//! The list's elements are another score's, or of a score opened again: forgotten, the text kept
void forgetElements()
{
    s_back = false;
    list()->setBrailleStr(list()->brailleStr());
    s_currentMeasure = nullptr;
    s_currentItem = nullptr;
    s_listScore = nullptr;
    //! (and the six-key input's notes, which were that score's)
    if (s_input) {
        s_input->clearTie();
        s_input->clearSlur();
        s_input->clearLongSlur();
    }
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
    //! (item L7i: a range selection's elements are updated after each layout)
    if (selection.isRange()) {
        layoutNow();
    }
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
        //! Item L3f2: an edit (or an undo) may have deleted what the panel was on, which the desktop's pointers would
        //! still point to: forgotten
        if (force) {
            s_currentItem = nullptr;
            s_currentMeasure = nullptr;
        }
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

//! The note input's stateChanged, as NotationBraille::init listens to it: the six-key input mode while the score is in
//! note input, the navigation otherwise (the desktop follows each change of the note input; the panel looks before
//! it does anything)
void followNoteInput(const Score* score)
{
    const bool input = leve::noteInputMode(score);
    if (input && s_mode == BrailleMode::Navigation) {
        s_mode = BrailleMode::BrailleInput;
    } else if (!input && s_mode == BrailleMode::BrailleInput) {
        s_mode = BrailleMode::Navigation;
    }
}

bool isNavigationMode()
{
    return s_mode == BrailleMode::Navigation;
}

bool isBrailleInputMode()
{
    return s_mode == BrailleMode::BrailleInput;
}

//! After each undoable change, as the desktop's listeners: notationChanged (the position to 0, and doBraille(true)),
//! which also follows the selection the change made
void notationChanged(Score* score)
{
    setCurrentItemPosition(0, 0);
    doBraille(score, true);
}

//! NotationBraille::currentIntervalDirection
IntervalDirection currentIntervalDirection()
{
    switch (s_intervalDirection) {
    case mu::braille::BrailleIntervalDirection::Up:
        return IntervalDirection::Up;
    case mu::braille::BrailleIntervalDirection::Down:
        return IntervalDirection::Down;
    case mu::braille::BrailleIntervalDirection::Auto:
        break;
    }
    if (EngravingItem* element = s_currentItem) {
        if (Staff* staff = element->staff()) {
            ClefType clef = staff->clef(element->tick());
            if (clef >= ClefType::G && clef <= ClefType::C3) {
                return IntervalDirection::Down;
            }
            return IntervalDirection::Up;
        }
    }
    return IntervalDirection::Down;
}

//! NotationBraille::setInputNoteDuration
void setInputNoteDuration(Score* score, TDuration d)
{
    InputState& inputState = score->inputState();
    inputState.setDuration(d);
    score->setInputState(inputState);
    brailleInput()->setCurrentDuration(d.type());
}

//! NotationBraille::setTupletDuration
void setTupletDuration(Score* score, int tuplet, TDuration d)
{
    brailleInput()->setCurrentDuration(d.type());

    switch (tuplet) {
    case 2:
        d = d.shiftRetainDots(-1, false);
        d = d.shiftRetainDots(-1, true);
        break;
    case 3:
        d = d.shiftRetainDots(-1, false);
        break;
    case 5: case 6: case 7:
        d = d.shiftRetainDots(-2, false);
        break;
    case 8:
        d = d.shiftRetainDots(-2, false);
        d = d.shiftRetainDots(-1, true);
        break;
    case 9:
        d = d.shiftRetainDots(-3, false);
        break;
    }
    InputState& inputState = score->inputState();
    inputState.setDuration(d);
    score->setInputState(inputState);
}

//! notationbraille.cpp's makeTupletOption: the ratio
Fraction tupletRatio(int num)
{
    switch (num) {
    case 2:
        return Fraction(2, 3);
    case 3:
        return Fraction(3, 2);
    case 5:
        return Fraction(5, 4);
    case 6:
        return Fraction(6, 4);
    case 7:
        return Fraction(7, 4);
    case 8:
        return Fraction(8, 6);
    case 9:
        return Fraction(9, 8);
    default:
        return Fraction(-1, -1);
    }
}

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

//! NotationBraille::addTie
bool addTie(Score* score)
{
    if (!brailleInput()->tieStartNote()) {
        return false;
    }

    if (!s_currentItem || !s_currentItem->isNote()) {
        return false;
    }

    //! (item L7j: a second change of the key, which reads nothing the layout makes: the notes' chords and segments, and
    //! Score::undoAddElement finds the linked chords by their segments, findLinkedChord)
    score->startCmd(TranslatableString("undoableAction", "Add tie"));
    Note* note = toNote(s_currentItem);

    Tie* tie = Factory::createTie(score->dummy());
    tie->setStartNote(brailleInput()->tieStartNote());
    tie->setEndNote(note);
    tie->setTrack(brailleInput()->tieStartNote()->track());
    tie->setTick(brailleInput()->tieStartNote()->chord()->segment()->tick());
    tie->setTicks(note->chord()->segment()->tick() - brailleInput()->tieStartNote()->chord()->segment()->tick());
    score->undoAddElement(tie);
    score->endCmd();
    notationChanged(score);
    return true;
}

//! NotationBraille::addSlur and addLongSlur, which differ only by their start note and name
bool addSlur(Score* score, Note* note1, const TranslatableString& name)
{
    if (note1 != NULL && s_currentItem != NULL && s_currentItem->isNote()) {
        Note* note2 = toNote(s_currentItem);

        if (note1->parent()->isChordRest() && note2->parent()->isChordRest()) {
            ChordRest* firstChordRest = toChordRest(note1->parent());
            ChordRest* secondChordRest = toChordRest(note2->parent());

            //! (item L7i: the slur is made on its measure's system, which the layout gives. Item L7j: then the layout
            //! waits again, as after the other changes; the slur's own is done as it comes, as it reaches a spanner)
            layoutNow();
            score->startCmd(name);

            Slur* slur = Factory::createSlur(firstChordRest->measure()->system());
            slur->setScore(firstChordRest->score());
            slur->setTick(firstChordRest->tick());
            slur->setTick2(secondChordRest->tick());
            slur->setTrack(firstChordRest->track());
            if (secondChordRest->staff()->part() == firstChordRest->staff()->part()
                && !secondChordRest->staff()->isLinked(firstChordRest->staff())) {
                slur->setTrack2(secondChordRest->track());
            } else {
                slur->setTrack2(firstChordRest->track());
            }
            slur->setStartElement(firstChordRest);
            slur->setEndElement(secondChordRest);

            firstChordRest->score()->undoAddElement(slur);
            SlurSegment* ss = new SlurSegment(firstChordRest->score()->dummy()->system());
            ss->setSpannerSegmentType(SpannerSegmentType::SINGLE);
            if (firstChordRest == secondChordRest) {
                ss->setSlurOffset(Grip::END, PointF(3.0 * firstChordRest->spatium(), 0.0));
            }
            slur->add(ss);

            score->endCmd();
            notationChanged(score);
            doBraille(score, true);
            return true;
        }
        return false;
    } else {
        return false;
    }
}

//! Item L7j: the note or rest the input state would enter, laid out as pressed when it may change a beam: it has a flag
//! or a beam, or one is around it (beamsAround). (Item L7i laid out as pressed one past the barline, which is split, a
//! note's parts tied: with one layout, the stems' beamCorrection came out otherwise when a part is shorter than a quarter,
//! and the beams around it, which the next key's beamsAround sees.)
void layoutAsPressedNearBeams(Score* score)
{
    const InputState& is = score->inputState();
    const Segment* segment = is.segment();
    //! (item L7n: not when the key changed no stem's beamCorrection as pressed)
    if (!segment || keyKeptBeams()) {
        return;
    }
    const Fraction start = segment->tick();
    if (is.duration().hooks() > 0 || beamsAround(is.staff(), start, start + is.duration().fraction())) {
        layoutAsPressed();
    }
}

//! Item L7j: whether the dots, making the note or rest selected longer as Score::cmdIncDecDuration does
//! (TDuration::shiftRetainDots), may change a beam; one in a tuplet, or a measure rest, as one
bool dotLaidOutAsPressed(Score* score, int dots)
{
    for (ChordRest* cr : score->getSelectedChordRests()) {
        TDuration duration = cr->durationType();
        if (cr->tuplet() || duration == DurationType::V_MEASURE) {
            return true;
        }
        const TDuration longer = duration.shiftRetainDots(-dots, true);
        if (!longer.isValid()) {
            continue;
        }
        const Fraction end = cr->tick() + longer.fraction();
        if (beamable(cr) || longer.hooks() > 0 || beamsAround(cr->staff(), cr->tick(), end)) {
            return true;
        }
    }
    return false;
}

//! NotationBraille::setVoice
bool setVoice(Score* score, bool new_voice)
{
    if (s_currentItem == NULL || s_currentMeasure == NULL) {
        return false;
    }

    staff_idx_t staff = s_currentItem->staffIdx();

    if (new_voice) {
        int voices = 0;
        for (size_t i = 1; i < VOICES; ++i) {
            if (s_currentMeasure->hasVoice(staff * VOICES + i)) {
                voices++;
            }
        }
        if (voices >= 3) {
            return false;
        }

        score->inputState().moveInputPos(s_currentMeasure->segments().firstCRSegment());
        leve::noteInputSetVoice(score, voices + 1);
        return true;
    } else {
        Segment* segment = score->inputState().segment();
        if (!segment) {
            //! (the desktop reads it as it is: there is one in note input)
            return false;
        }
        Measure* measure = segment->measure();
        if (!measure->hasVoice(staff + 1) && segment->tick() == measure->tick()) {
            leve::noteInputSetVoice(score, 0);
        }
        return false;
    }
}

//! The octave marks after a note or an interval (setKeys): the note moved by octaves to the one the braille gave
void moveToAddedOctave(Score* score, bool chordBase)
{
    BrailleInputState* in = brailleInput();
    if (in->addedOctave() == -1) {
        return;
    }
    //! (item L7j: changes after the note's, which read nothing the layout makes: Score::upDown changes the pitch by
    //! octaves; the order of the chord's notes, which the next key reads, is made in each change, patch 0037)
    if (in->addedOctave() < in->octave()) {
        for (int i = in->addedOctave(); i < in->octave(); i++) {
            leve::noteInputMovePitch(score, false, UpDownMode::OCTAVE);
            notationChanged(score);
        }
    } else if (in->addedOctave() > in->octave()) {
        for (int i = in->octave(); i < in->addedOctave(); i++) {
            leve::noteInputMovePitch(score, true, UpDownMode::OCTAVE);
            notationChanged(score);
        }
    }
    in->setOctave(in->addedOctave(), chordBase);
}

//! NotationNoteInput::addNote with its listeners: the change (notationChanged), then noteAdded (NotationBraille::init:
//! the octave of the note added)
void addNote(Score* score, int note, bool currentChord)
{
    NoteInputParams params;
    if (!score->resolveNoteInputParams(note, /*addFlag*/ currentChord, params)) {
        return;
    }
    leve::noteInputAddNote(score, params, currentChord);
    notationChanged(score);
    if (s_currentItem && s_currentItem->isNote()) {
        brailleInput()->setOctave(toNote(s_currentItem)->octave());
    }
}

//! NotationBraille::toggleMode, with the "note-input" action it dispatches (NotationActionController::toggleNoteInput)
//! and its announcement
void toggleMode(Score* score, leve::BrailleKeysOut& out)
{
    //! (item L7i: where the note input starts is read from the pages)
    layoutNow();
    s_mode = isBrailleInputMode() ? BrailleMode::Navigation : BrailleMode::BrailleInput;
    if (leve::noteInputMode(score)) {
        leve::noteInputEnd(score);
    } else if (leve::noteInputStart(score)) {
        //! (the selection where the note input starts: NotationBraille's selectionChanged)
        doBraille(score, false);
        out.click.show = score->inputState().cr();
    }
    followNoteInput(score);
    out.announce = leve::noteInputMode(score) ? "input" : "navigation";
}

//! NotationBraille::setKeys in the six-key input mode, for keys that are not a command: the dots go into the buffer, and
//! what the braille in it makes is entered
void brailleInputKeys(Score* score, const std::string& sequence, leve::BrailleKeysOut& out)
{
    BrailleInputState* in = brailleInput();
    std::string pattern = parseBrailleKeyInput(sequence);
    if (!pattern.empty()) {
        in->insertToBuffer(pattern);
    } else {
        in->insertToBuffer(sequence);
    }
    std::string braille = translate2Braille(in->buffer());
    BieRecognize(braille, in->tupletIndicator());

    NoteName prevNoteName = NoteName::C;
    int prevNoteOctave = -1; // unknown octave

    if (const Segment* seg = score->inputState().segment()) {
        const track_idx_t track = score->inputState().track();
        Chord* prevChord = nullptr;

        for (Segment* s = seg->prev1(SegmentType::ChordRest); s; s = s->prev1(SegmentType::ChordRest)) {
            EngravingItem* e = s->element(track);
            if (e && e->isChord()) {
                prevChord = toChord(e);
                break;
            }
        }

        if (prevChord) {
            Note* rootNote = (currentIntervalDirection() == IntervalDirection::Up) ? prevChord->downNote() : prevChord->upNote();
            String pitchName;
            String accidental; // needed for tpc2name
            tpc2name(rootNote->tpc(), NoteSpellingType::STANDARD, NoteCaseType::UPPER, pitchName, accidental);
            size_t inote = String("CDEFGAB").indexOf(pitchName.at(0));
            IF_ASSERT_FAILED(inote <= 6) {
            } else {
                prevNoteName = static_cast<NoteName>(inote);
                prevNoteOctave = rootNote->octave();
            }
        }
    }

    in->setNoteName(prevNoteName, true);
    in->setOctave(prevNoteOctave, true);

    BieSequencePatternType type = in->parseBraille(currentIntervalDirection());
    switch (type) {
    case BieSequencePatternType::Note: {
        if (in->accidental() != AccidentalType::NONE) {
            leve::noteInputSetAccidental(score, in->accidental());
        }

        setVoice(score, in->accord());

        if (in->tupletNumber() != -1
            && in->tupletDuration().type() != DurationType::V_INVALID) {
            //! (item L7j: the tuplet and the note in it, two changes, which read nothing the layout makes: the input's
            //! chord or rest and its length, Score::changeCRlen and addTuplet)
            TDuration duration = in->tupletDuration();
            int tuplet = in->tupletNumber();
            setTupletDuration(score, tuplet, duration);
            //! (laid out as pressed when its notes have a flag or a beam, or a beam is around, beamsAround; item L7n: but
            //! not when the key changed no stem's beamCorrection as pressed)
            const InputState& is = score->inputState();
            if (!keyKeptBeams() && (!is.segment() || duration.hooks() > 0
                                    || beamsAround(is.staff(), is.segment()->tick(), is.segment()->tick() + is.duration().fraction()))) {
                layoutAsPressed();
            }
            leve::noteInputAddTuplet(score, tupletRatio(in->tupletNumber()));
            notationChanged(score);
            in->clearTuplet();
        }

        DurationType d = in->getCloseDuration();
        TDuration duration = TDuration(d);
        setInputNoteDuration(score, duration);

        const int note = static_cast<int>(in->noteName());
        NoteInputParams params;
        if (!score->resolveNoteInputParams(note, /*addFlag*/ false, params)) {
            return;
        }

        layoutAsPressedNearBeams(score);
        addNote(score, note, false);
        moveToAddedOctave(score, true);

        if (in->longSlurStart()) {
            if (in->longSlurStartNote() == NULL) {
                if (s_currentItem != NULL && s_currentItem->isNote()) {
                    Note* currentNote = toNote(s_currentItem);
                    in->setLongSlurStartNote(currentNote);
                }
            }
        }

        if (in->tieStartNote() != NULL) {
            addTie(score);
            in->clearTie();
        }

        if (in->slurStartNote() != NULL) {
            addSlur(score, in->slurStartNote(), TranslatableString("undoableAction", "Add slur"));
            in->clearSlur();
        }

        //! playbackController()->playElements({ currentEngravingItem() })
        leve::selectionHear(s_currentItem, out.click);
        in->reset();
        break;
    }
    case BieSequencePatternType::Rest: {
        DurationType d = in->getCloseDuration();
        TDuration duration = TDuration(d);
        if (in->dots() > 0) {
            duration.setDots(in->dots());
        }
        setInputNoteDuration(score, duration);
        layoutAsPressedNearBeams(score);
        leve::noteInputPutRest(score, duration);
        notationChanged(score);
        in->reset();
        break;
    }
    case BieSequencePatternType::Interval: {
        if (in->accidental() != AccidentalType::NONE) {
            leve::noteInputSetAccidental(score, in->accidental());
        }

        const int note = static_cast<int>(in->noteName());
        NoteInputParams params;
        if (!score->resolveNoteInputParams(note, /*addFlag*/ true, params)) {
            return;
        }

        //! (item L7j: a note added to a chord with a beam, or near one, changes the beam: laid out as pressed; item L7n:
        //! but not when the key changed no stem's beamCorrection as pressed)
        if (!keyKeptBeams() && beamsAt(s_currentItem && s_currentItem->isNote() ? toNote(s_currentItem)->chord() : nullptr)) {
            layoutAsPressed();
        }
        addNote(score, note, true);
        moveToAddedOctave(score, false);
        leve::selectionHear(s_currentItem, out.click);
        in->reset();
        break;
    }
    case BieSequencePatternType::Tuplet: case BieSequencePatternType::Tuplet3: {
        //! accessibilityController()->announce("Tuplet %1")
        out.announce = "tuplet " + std::to_string(in->tupletNumber());
        break;
    }
    case BieSequencePatternType::Tie: {
        if (in->tie()) {
            if (s_currentItem != NULL && s_currentItem->isNote()) {
                Note* note = toNote(s_currentItem);
                in->setTieStartNote(note);
            }
        }
        in->reset();
        break;
    }
    case BieSequencePatternType::NoteSlur: {
        if (in->noteSlur()) {
            if (in->slurStartNote() == NULL) {
                if (s_currentItem != NULL && s_currentItem->isNote()) {
                    Note* note = toNote(s_currentItem);
                    in->setSlurStartNote(note);
                }
            }
        }
        in->reset();
        break;
    }
    case BieSequencePatternType::LongSlurStop: {
        if (in->longSlurStop()) {
            if (in->longSlurStartNote() != NULL) {
                addSlur(score, in->longSlurStartNote(), TranslatableString("undoableAction", "Add long slur"));
                in->clearLongSlur();
            }
        }
        in->reset();
        break;
    }
    case BieSequencePatternType::Dot: {
        if (in->dots() > 0) {
            //! (item L7i: a longer note may go past the barline. Item L7j: laid out as pressed only when it does, in a
            //! part shorter than a quarter, or it may change a beam. Item L7n: not when the key changed no stem's
            //! beamCorrection as pressed)
            if (!keyKeptBeams() && dotLaidOutAsPressed(score, in->dots())) {
                layoutAsPressed();
            }
            leve::noteInputIncDecDuration(score, -in->dots(), true);
            notationChanged(score);
        }
        in->reset();
        break;
    }
    default: {
        // TODO
    }
    }
}

// --- What the six-key input keeps between keys, as text (brailleSave): an element by its place in the score

//! The RemoveElement commands of an undo command and of the commands in it, in order
void removalsOf(const UndoCommand* command, std::vector<const UndoCommand*>& out)
{
    if (command->type() == CommandType::RemoveElement) {
        out.push_back(command);
    }
    for (const UndoCommand* child : command->commands()) {
        removalsOf(child, out);
    }
}

//! Item L7k: an element the panel or the six-key input holds that a key after took out of the score. The desktop's
//! NotationBraille holds them as pointers (BrailleInputState's tie, slur and long slur start notes, its current
//! element), and goes on using them: a long slur's start note whose chord the note input then wrote over (at the end
//! of the score the input stays on the last chord, and each note replaces it: Score::makeGap, removeChordRest) still
//! starts the slur that addLongSlur makes when the slur ends. Such an element has no place in the score; it is kept by
//! the undo stack, in the RemoveElement that took it out (or that took out its chord): "U<the undo macro, counted back
//! from the last one done>.<that RemoveElement among the macro's>.<the note's place among its chord's notes, or -1 for
//! the element itself>", or "-" when no command took it out.
std::string removedKey(Score* score, const EngravingItem* e)
{
    const UndoStack* stack = score->undoStack();
    const EngravingItem* chord = e->isNote() ? toNote(e)->chord() : nullptr;
    for (size_t back = 0; stack && back < stack->currentIndex(); ++back) {
        const UndoMacro* macro = stack->lastAtIndex(stack->currentIndex() - back);
        if (!macro) {
            break;
        }
        std::vector<const UndoCommand*> removals;
        removalsOf(macro, removals);
        //! (the last one, should a command put it back and another take it out again in one macro)
        for (size_t i = removals.size(); i-- > 0;) {
            int note = -2;
            if (removals[i]->isFiltered(UndoCommand::Filter::RemoveElement, e)) {
                note = -1;
            } else if (chord && removals[i]->isFiltered(UndoCommand::Filter::RemoveElement, chord)) {
                const std::vector<Note*>& notes = toChord(chord)->notes();
                const auto it = std::find(notes.begin(), notes.end(), e);
                note = it == notes.end() ? -2 : static_cast<int>(it - notes.begin());
            }
            if (note > -2) {
                return "U" + std::to_string(back) + "." + std::to_string(i) + "." + std::to_string(note);
            }
        }
    }
    return "-";
}

//! The element removedKey named, from the undo stack (nullptr when it has no such command)
EngravingItem* removedOf(Score* score, const std::string& key)
{
    long long back = -1;
    long long i = -1;
    int note = -2;
    char dot1 = 0;
    char dot2 = 0;
    std::istringstream in(key.substr(1));
    if (!(in >> back >> dot1 >> i >> dot2 >> note) || dot1 != '.' || dot2 != '.' || back < 0 || i < 0 || note < -1) {
        return nullptr;
    }
    const UndoStack* stack = score->undoStack();
    if (!stack || static_cast<size_t>(back) >= stack->currentIndex()) {
        return nullptr;
    }
    const UndoMacro* macro = stack->lastAtIndex(stack->currentIndex() - static_cast<size_t>(back));
    if (!macro) {
        return nullptr;
    }
    std::vector<const UndoCommand*> removals;
    removalsOf(macro, removals);
    if (static_cast<size_t>(i) >= removals.size()) {
        return nullptr;
    }
    //! (RemoveElement::objectItems: the element last, compoundObjects)
    const std::vector<EngravingObject*> objects = removals[i]->objectItems();
    EngravingObject* removed = objects.empty() ? nullptr : objects.back();
    if (!removed || !removed->isEngravingItem()) {
        return nullptr;
    }
    if (note == -1) {
        return toEngravingItem(removed);
    }
    if (!removed->isChord() || static_cast<size_t>(note) >= toChord(removed)->notes().size()) {
        return nullptr;
    }
    return toChord(removed)->notes().at(note);
}

std::string elementKey(Score* score, const EngravingItem* e)
{
    if (!e) {
        return "-";
    }
    if (e->isChord()) {
        const int index = leve::selectionElementIndex(score, toChord(e)->upNote());
        return index < 0 ? removedKey(score, e) : "C" + std::to_string(index);
    }
    if (e->isMeasureBase()) {
        int index = 0;
        for (const MeasureBase* mb = score->first(); mb; mb = mb->next(), ++index) {
            if (mb == e) {
                return "M" + std::to_string(index);
            }
        }
        return "-";
    }
    const int index = leve::selectionElementIndex(score, e);
    return index < 0 ? removedKey(score, e) : "E" + std::to_string(index);
}

EngravingItem* elementOf(Score* score, const std::string& key)
{
    if (key.size() < 2) {
        return nullptr;
    }
    if (key[0] == 'U') {
        return removedOf(score, key);
    }
    const int index = std::atoi(key.c_str() + 1);
    if (key[0] == 'M') {
        int at = 0;
        for (MeasureBase* mb = score->first(); mb; mb = mb->next(), ++at) {
            if (at == index) {
                return mb;
            }
        }
        return nullptr;
    }
    EngravingItem* e = leve::selectionElementAt(score, index);
    if (key[0] == 'C') {
        return e && e->isNote() ? toNote(e)->chord() : nullptr;
    }
    return e;
}

Note* noteOf(Score* score, const std::string& key)
{
    EngravingItem* e = elementOf(score, key);
    return e && e->isNote() ? toNote(e) : nullptr;
}

//! The text of a value with no spaces (the buffer): "-" for empty
std::string word(const std::string& text)
{
    return text.empty() ? "-" : text;
}
}

void leve::brailleInit(const std::string& tablesDir, const std::string& table)
{
    //! NotationBraille::init (the panel in navigation mode, with no item yet)
    setCurrentItemPosition(-1, -1);
    s_mode = BrailleMode::Navigation;
    setTablesDir(tablesDir.c_str());
    initTables(tablesDir);
    setBrailleInfo(braille_translate(table_for_literature.c_str(), "Welcome to MuseScore Studio!"));
    updateTableForLyricsFromPreferences(table);
}

void leve::brailleSetTable(const std::string& table)
{
    //! brailleTableChanged: updateTableForLyricsFromPreferences (the text shown stays until the panel converts again)
    updateTableForLyricsFromPreferences(table);
}

int leve::brailleIntervalDirection()
{
    return static_cast<int>(s_intervalDirection);
}

void leve::brailleSetIntervalDirection(int direction)
{
    //! intervalDirectionChanged: NotationBraille::setIntervalDirection (Auto, Up or Down; anything else is Auto)
    s_intervalDirection = direction == 1 ? mu::braille::BrailleIntervalDirection::Up
                          : direction == 2 ? mu::braille::BrailleIntervalDirection::Down
                          : mu::braille::BrailleIntervalDirection::Auto;
}

leve::BrailleText leve::brailleUpdate(Score* score, BrailleChange change)
{
    //! (item L7f: unless the panel just came back with this score, brailleBack)
    const bool back = s_back;
    s_back = false;
    if ((change == BrailleChange::Other && !back) || (s_listScore && s_listScore != score)) {
        forgetElements();
    }
    followNoteInput(score);
    if (score && (change == BrailleChange::Selection || change == BrailleChange::Notation)) {
        if (change == BrailleChange::Notation) {
            //! notationChanged
            setCurrentItemPosition(0, 0);
        }
        doBraille(score, change == BrailleChange::Notation);
    }
    return brailleText();
}

void leve::brailleForget()
{
    forgetElements();
}

void leve::brailleKeep(int key)
{
    if (!s_keptPanels) {
        s_keptPanels = new std::map<int, KeptPanel>();
    }
    brailleDrop(key);
    KeptPanel& kept = (*s_keptPanels)[key];
    kept.list = list();
    kept.currentMeasure = s_currentMeasure;
    kept.currentItem = s_currentItem;
    kept.listScore = s_listScore;
    kept.info = s_info ? *s_info : std::string();
    kept.cursorPosition = s_cursorPosition;
    kept.start = s_start;
    kept.end = s_end;
    kept.mode = s_mode;
    kept.input = s_input;
    //! The panel goes on as for a score opened anew: the text it shows stays (BrailleChange::Other), with no elements,
    //! in navigation mode (BrailleModel::load), with a six-key input of its own (a desktop window's new NotationBraille)
    s_list = nullptr;
    list()->setBrailleStr(kept.list->brailleStr());
    s_currentMeasure = nullptr;
    s_currentItem = nullptr;
    s_listScore = nullptr;
    s_mode = BrailleMode::Navigation;
    s_input = nullptr;
    s_back = false;
}

void leve::brailleBack(int key)
{
    if (!s_keptPanels) {
        return;
    }
    auto it = s_keptPanels->find(key);
    if (it == s_keptPanels->end()) {
        return;
    }
    KeptPanel& kept = it->second;
    delete s_list;
    s_list = kept.list;
    s_currentMeasure = kept.currentMeasure;
    s_currentItem = kept.currentItem;
    s_listScore = kept.listScore;
    setBrailleInfo(kept.info);
    s_cursorPosition = kept.cursorPosition;
    s_start = kept.start;
    s_end = kept.end;
    s_mode = kept.mode;
    delete s_input;
    s_input = kept.input;
    s_keptPanels->erase(it);
    s_back = true;
}

void leve::brailleDrop(int key)
{
    if (!s_keptPanels) {
        return;
    }
    auto it = s_keptPanels->find(key);
    if (it == s_keptPanels->end()) {
        return;
    }
    delete it->second.list;
    delete it->second.input;
    s_keptPanels->erase(it);
}

bool leve::brailleCursor(Score* score, int pos, SelectionClick& out)
{
    followNoteInput(score);
    //! NotationBraille::setCursorPosition: only in navigation mode
    if (!score || !isNavigationMode() || s_cursorPosition == pos || pos == 0) {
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

bool leve::brailleKeys(Score* score, const std::string& seq, BrailleKeysOut& out)
{
    if (!score) {
        return false;
    }
    if (s_listScore && s_listScore != score) {
        forgetElements();
    }
    followNoteInput(score);
    SelectionClick& click = out.click;
    bool moved = false;
    bool done = true;
    //! (item L7i: the moves change nothing, and are never done again; but they are not done on a layout kept. Delete
    //! deletes what is selected, which may be what the layout made, as a slur's segment, and joins the rests of a
    //! voice by the segments' lengths, which the layout counts: Score::deleteItem. Item L7j: so the layout is done
    //! before it, and then waits again; but a beam it may change is laid out as pressed, beamsAround. Item L7n: not when
    //! the key changed no stem's beamCorrection as pressed)
    if (seq == "Delete") {
        const EngravingItem* e = score->selection().element();
        const ChordRest* cr = e && e->isNote() ? toNote(e)->chord() : e && e->isChordRest() ? toChordRest(e) : nullptr;
        if (!keyKeptBeams() && beamsAt(cr)) {
            layoutAsPressed();
        } else {
            layoutNow();
        }
    } else if (seq == "Left" || seq == "Right" || seq.find("Ctrl+") != std::string::npos || seq.find("Alt+") != std::string::npos) {
        layoutNow();
    }
    if (seq == "Left" || seq == "Right") {
        moved = selectionMove(score, "chord", seq == "Left", click);
    } else if (matchPattern(seq, "Ctrl+Left") || matchPattern(seq, "Ctrl+Right")) {
        moved = selectionMove(score, "measure", matchPattern(seq, "Ctrl+Left"), click);
    } else if (matchPattern(seq, "Alt+Left") || matchPattern(seq, "Alt+Right")) {
        moved = selectionMove(score, "element", matchPattern(seq, "Alt+Left"), click);
    } else if (matchPattern(seq, "Ctrl+End")) {
        moved = selectionMove(score, "last", false, click);
    } else if (matchPattern(seq, "Ctrl+Home")) {
        moved = selectionMove(score, "first", false, click);
    } else if (seq == "Delete") {
        if (s_currentItem) {
            noteInputDeleteSelection(score);
            notationChanged(score);
            if (!brailleInput()->intervals().empty()) {
                brailleInput()->removeLastInterval();
            }
        }
    } else if (seq == "N") {
        toggleMode(score, out);
        brailleInput()->initialize();
    } else if (seq == "Plus") {
        if (isBrailleInputMode()) {
            noteInputDoubleDuration(score, false);
            notationChanged(score);
        }
    } else if (seq == "Minus") {
        if (isBrailleInputMode()) {
            noteInputDoubleDuration(score, true);
            notationChanged(score);
        }
    } else if (matchPattern(seq, "Space+F") && isBrailleInputMode()) {
        brailleInput()->setNoteGroup(NoteGroup::Group1);
        brailleInput()->resetBuffer();
    } else if (matchPattern(seq, "Space+D") && isBrailleInputMode()) {
        brailleInput()->setNoteGroup(NoteGroup::Group2);
        brailleInput()->resetBuffer();
    } else if (matchPattern(seq, "Space+S") && isBrailleInputMode()) {
        brailleInput()->setNoteGroup(NoteGroup::Group3);
        brailleInput()->resetBuffer();
    } else if (matchPattern(seq, "Space+S+D+J+K") && isBrailleInputMode()) {
        brailleInput()->setTupletIndicator(true);
        brailleInput()->resetBuffer();
    } else if (seq == "Space") {
        brailleInput()->reset();
    } else if (isBrailleInputMode() && !seq.empty()) {
        brailleInputKeys(score, seq, out);
    } else {
        done = false;
    }
    if (moved) {
        //! The selection changed: doBraille (selectionChanged)
        if (click.changed) {
            doBraille(score, false);
        }
        out.selected = true;
        return true;
    }
    if (!done) {
        return false;
    }
    //! (the note input follows the score's: Delete or an undo may have ended it, as there)
    followNoteInput(score);
    out.selected = true;
    click.changed = true;
    click.isRange = score->selection().isRange();
    return true;
}

std::string leve::brailleSave(Score* score)
{
    if (!score) {
        return std::string();
    }
    std::ostringstream out;
    //! The selection, the panel's current element and measure, its mode, and (item L3f3) the direction of intervals,
    //! which the keys read
    out << "S " << selectionSave(score) << "\n";
    out << "P " << elementKey(score, s_currentItem) << " " << elementKey(score, s_currentMeasure) << " " << static_cast<int>(s_mode)
        << " " << static_cast<int>(s_intervalDirection) << "\n";
    //! The score's input state
    const InputState& is = score->inputState();
    out << "I " << (is.noteEntryMode() ? 1 : 0) << " " << static_cast<int>(is.noteEntryMethod()) << " "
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
    out << "\n";
    //! The six-key input's state (BrailleInputState)
    BrailleInputState* in = brailleInput();
    out << "B " << static_cast<int>(in->accidental()) << " " << static_cast<int>(in->noteName()) << " "
        << static_cast<int>(in->chordBaseNoteName()) << " " << static_cast<int>(in->articulation()) << " " << in->octave() << " "
        << in->chordBaseNoteOctave() << " " << in->addedOctave() << " " << in->dots() << " " << in->voice() << " "
        << static_cast<int>(in->currentDuration()) << " " << static_cast<int>(in->noteGroup()) << " " << in->noteDurations().size();
    for (DurationType d : in->noteDurations()) {
        out << " " << static_cast<int>(d);
    }
    out << " " << in->intervals().size();
    for (int i : in->intervals()) {
        out << " " << i;
    }
    out << " " << (in->tie() ? 1 : 0) << " " << elementKey(score, in->tieStartNote()) << " " << (in->noteSlur() ? 1 : 0) << " "
        << (in->longSlurStart() ? 1 : 0) << " " << (in->longSlurStop() ? 1 : 0) << " " << elementKey(score, in->slurStartNote()) << " "
        << elementKey(score, in->longSlurStartNote()) << " " << (in->accord() ? 1 : 0) << " " << in->tupletNumber() << " "
        << static_cast<int>(in->tupletDuration().type()) << " " << in->tupletDuration().dots() << " " << (in->tupletIndicator() ? 1 : 0)
        << " " << word(in->buffer()) << "\n";
    return out.str();
}

bool leve::brailleRestore(Score* score, const std::string& saved)
{
    if (!score) {
        return false;
    }
    std::istringstream lines(saved);
    std::string line;
    //! The selection
    if (!std::getline(lines, line) || line.rfind("S ", 0) != 0) {
        return false;
    }
    const std::string selection = line.substr(2);
    if (selection.empty()) {
        score->deselectAll();
        score->setSelectionChanged(false);
    } else {
        selectionRestore(score, selection);
    }
    s_listScore = score;
    //! The panel's current element and measure, and its mode
    std::string current;
    std::string measure;
    int mode = 1;
    //! (kept before item L3f3 without it: Auto, the only one there was)
    int direction = 0;
    if (!std::getline(lines, line) || line.rfind("P ", 0) != 0) {
        return false;
    }
    std::istringstream p(line.substr(2));
    p >> current >> measure >> mode >> direction;
    s_currentItem = elementOf(score, current);
    EngravingItem* m = elementOf(score, measure);
    s_currentMeasure = m && m->isMeasure() ? toMeasure(m) : nullptr;
    s_mode = static_cast<BrailleMode>(mode);
    leve::brailleSetIntervalDirection(direction);
    //! The input state
    if (!std::getline(lines, line) || line.rfind("I ", 0) != 0) {
        return false;
    }
    {
        std::istringstream i(line.substr(2));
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
        i >> entry >> method >> prevTrack >> track >> drumNote >> string >> segment >> lastSegment >> durationType >> dots >> rest
        >> noteType >> beamMode >> accidental >> count;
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
        //! (the input's slur is the slur action's, which the app has not got)
        is.setSlur(nullptr);
    }
    //! The six-key input's state
    if (!std::getline(lines, line) || line.rfind("B ", 0) != 0) {
        return false;
    }
    {
        std::istringstream b(line.substr(2));
        int accidental = 0;
        int noteName = 0;
        int baseName = 0;
        int articulation = 0;
        int octave = 0;
        int baseOctave = 0;
        int addedOctave = 0;
        int dots = 0;
        voice_idx_t voice = 0;
        int currentDuration = 0;
        int group = 0;
        size_t count = 0;
        b >> accidental >> noteName >> baseName >> articulation >> octave >> baseOctave >> addedOctave >> dots >> voice >> currentDuration
        >> group >> count;
        std::vector<DurationType> durations;
        for (size_t k = 0; k < count; ++k) {
            int d = 0;
            b >> d;
            durations.push_back(static_cast<DurationType>(d));
        }
        b >> count;
        std::vector<int> intervals;
        for (size_t k = 0; k < count; ++k) {
            int interval = 0;
            b >> interval;
            intervals.push_back(interval);
        }
        int tie = 0;
        std::string tieStart;
        int noteSlur = 0;
        int longStart = 0;
        int longStop = 0;
        std::string slurStart;
        std::string longSlurStart;
        int accord = 0;
        int tupletNumber = -1;
        int tupletType = 0;
        int tupletDots = 0;
        int tupletIndicator = 0;
        std::string buffer;
        b >> tie >> tieStart >> noteSlur >> longStart >> longStop >> slurStart >> longSlurStart >> accord >> tupletNumber >> tupletType
        >> tupletDots >> tupletIndicator >> buffer;

        BrailleInputState* in = brailleInput();
        in->initialize();
        in->reset();
        in->setAccidental(static_cast<AccidentalType>(accidental));
        in->setNoteName(static_cast<NoteName>(baseName), true);
        in->setNoteName(static_cast<NoteName>(noteName), false);
        in->setArticulation(static_cast<SymId>(articulation));
        in->setOctave(baseOctave, true);
        in->setOctave(octave, false);
        in->setAddedOctave(addedOctave);
        in->setDots(dots);
        in->setVoice(voice);
        in->setCurrentDuration(static_cast<DurationType>(currentDuration));
        in->setNoteDurations(durations);
        for (int interval : intervals) {
            in->addInterval(interval);
        }
        in->setTie(tie != 0);
        in->setTieStartNote(noteOf(score, tieStart));
        in->setNoteSlur(noteSlur != 0);
        in->setLongSlurStart(longStart != 0);
        in->setLongSlurStop(longStop != 0);
        in->setSlurStartNote(noteOf(score, slurStart));
        in->setLongSlurStartNote(noteOf(score, longSlurStart));
        in->setAccord(accord != 0);
        in->setTupletNumber(tupletNumber);
        //! (setTupletDuration changes what it is given by the note group, which comes after)
        in->setNoteGroup(NoteGroup::Group1);
        TDuration tupletDuration(static_cast<DurationType>(tupletType));
        tupletDuration.setDots(tupletDots);
        in->setTupletDuration(tupletDuration);
        in->setNoteGroup(static_cast<NoteGroup>(group));
        in->setTupletIndicator(tupletIndicator != 0);
        in->resetBuffer();
        if (buffer != "-") {
            in->insertToBuffer(buffer);
        }
    }
    return true;
}

bool leve::brailleResume(Score* score, const std::string& saved)
{
    if (!brailleRestore(score, saved)) {
        return false;
    }
    notationChanged(score);
    s_back = true;
    return true;
}

void leve::brailleSetText(const BrailleText& text)
{
    setBrailleInfo(text.text);
    setCurrentItemPosition(text.start, text.end);
}

leve::BrailleText leve::brailleText()
{
    BrailleText out;
    out.text = s_info ? *s_info : std::string();
    out.start = s_start;
    out.end = s_end;
    out.mode = static_cast<int>(s_mode);
    return out;
}

namespace {
//! The end of a key's replay (item L3f2): the panel shows what it showed (the elements of the score opened again are
//! forgotten, BrailleChange::Other), and the interval direction is the preference's again
void replayEnding(Score* score, const leve::BrailleText& shown, int direction)
{
    leve::brailleSetIntervalDirection(direction);
    leve::brailleSetText(shown);
    leve::brailleUpdate(score, leve::BrailleChange::Other);
}

//! Item L7i: whether the layout of keys done again can wait for their end. The layout also changes the score through
//! the undo stack (in the command that laid it out, as each key did when pressed): the accidentals and the notes' lines
//! of each measure (ModifyDom::cmdUpdateNotes), which come out the same whenever they are done; but also the
//! multimeasure rests (MeasureLayout::createMMRest), the parentheses of a tablature's tied notes
//! (ChordLayout::createParenGroups), the noteheads of a drum set (SegmentLayout) and the length of a lyric's melisma
//! whose end went (LyricsLayout), which could come out otherwise after one layout. So not in a score laid out with
//! one of those (the score, and its parts open).
//! Item L7j: the multimeasure rests come out the same (MeasureLayout::createMMRest makes them from the measures as they
//! are, whichever layout does it), and the drum sets' noteheads and the melismas change only where the keys write
//! (staffMayWait). Not the tablature's parentheses: createParenGroups takes away and adds them again through the undo
//! stack at each layout of their measure, whatever the key changed, so one layout leaves another undo stack.
//! Item L7o: what createParenGroups writes through the undo stack is a note's parentheses property, once (the parentheses
//! themselves are made again, outside it, at each layout), and a guitar bend's or dive's layout writes the ghost and
//! visible of its notes and lays a chord out again: each key says whether its layouts wrote any of that when pressed
//! (patch 0040, leve_braille_keys's "scoreKept"), and one that wrote is laid out as pressed (brailleReplay). Whether
//! the score, or a part of it open, has a tablature (`tablature`) is also for the keys kept before the item, which wait
//! in none. (A tied fret shown in parentheses at the start of a system, Sid::tabParenthesizeTiedFret: Note::shouldHideFret
//! reads, as the chord is laid out, whether its measure starts a system, from the layout before; but each chord at the
//! start of a measure tied back is laid out again with its tie once its system is made, ChordLayout's layoutTieBack
//! calls, so nothing of it follows the layouts in between: done again with one layout, seven sequences in that style
//! came out as pressed.) And `smallSymbols`, in a score with a tablature: a symbol on a note smaller than its staff (a
//! grace note, a small or cue note). ChordLayout::layoutNote2 gives the symbol the note's size and lays it out, and
//! TLayout::layoutSymbol, when the symbol was not laid out since its measure's layout data were reset
//! (PassResetLayoutData), gives it the staff's size: so it is drawn at the note's size when its chord was laid out twice
//! in a layout (a tablature's tie and a guitar bend lay their chords out again), and at the staff's when once, and the
//! layouts in between decide (in guitar_bends, done again with one layout, 26 of 125 states with the parentheses
//! symbols of its pre-bend at another size; with its tablature made a standard staff, the same in its 125 states with
//! the engine before the item). No key waits there.
//! Item L7p: what a layout writes is counted at its end (patch 0044: the bends' layout hides and shows again the same
//! note in one layout, which marked every key of guitar_bends' other guitar), and a symbol's size is counted with it:
//! a key whose layouts left a symbol on a note at another size is laid out as pressed (ReplayScore::Changed),
//! and the layout of the keys that waited puts each size back as it was before it (leveLayoutFlush). By induction, as
//! in L7n: each layout left out left every size as it was, so the sizes after the keys pressed are the ones before
//! them. And what most of L7o's 26 states were: each layout writes in the undo stack the fretting of each note tied or
//! bent back on a tablature to another pitch, in every measure it lays out (layoutTablature gives a bend's end note
//! its start note's fretting, and the next layout's cmdUpdateNotes frets it anew through the undo stack), and undone
//! those commands leave the note unfretted, to be fretted again with the notes of its chord (in guitar_bends, after an
//! Undo, a B3 on string 2, fret 4, as in the file, came out on the open string 1). So each key whose layouts wrote one
//! has them recorded (leve_braille_keys's "layouts", patch 0044), and done again, its commands write them in the
//! measures its layouts laid out; the layout of what waited does not keep its own. So the keys wait with small symbols
//! and guitar bends too; a key kept before the item (Unknown, or Kept, whose layouts' sizes and frettings were not
//! counted) does not wait in a score with a symbol on a small note (`smallSymbols`, in any score now) or such a note
//! (`frettings`).
struct LayoutRules {
    bool tablature = false;
    bool smallSymbols = false;
    bool frettings = false;
};
//! A note whose fretting each layout writes in the undo stack (patch 0044): tied or bent back, on a tablature, to a note
//! of another pitch (ChordLayout::layoutTablature gives it that note's fretting, Note::updateFrettingForTiesAndBends)
bool fretsAnew(const Note* note)
{
    const Note* back = note->tieBack() ? note->tieBack()->startNote() : note->bendBack() ? note->bendBack()->startNote() : nullptr;
    return back && back->pitch() != note->pitch() && note->staff() && note->staff()->isTabStaff(note->tick());
}
bool fretsAnewIn(const Chord* chord)
{
    for (const Note* note : chord->notes()) {
        if (fretsAnew(note)) {
            return true;
        }
    }
    for (const Chord* grace : chord->graceNotes()) {
        if (fretsAnewIn(grace)) {
            return true;
        }
    }
    return false;
}
bool smallSymbolsIn(const Chord* chord)
{
    for (const Note* note : chord->notes()) {
        const double staffMag = note->staff() ? note->staff()->staffMag(note->tick()) : 1.0;
        for (const EngravingItem* e : note->el()) {
            if (e->isSymbol() && std::abs(note->mag() - staffMag) > 1e-9) {
                return true;
            }
        }
    }
    for (const Chord* grace : chord->graceNotes()) {
        if (smallSymbolsIn(grace)) {
            return true;
        }
    }
    return false;
}
LayoutRules layoutRulesOf(Score* score)
{
    LayoutRules out;
    MasterScore* master = score->masterScore();
    for (Score* s : master->scoreList()) {
        if (s != score && !s->isOpen() && master->scoreList().size() > 1) {
            continue;
        }
        for (Measure* m = s->firstMeasure(); m; m = m->nextMeasure()) {
            for (const Staff* staff : s->staves()) {
                if (staff->isTabStaff(m->tick())) {
                    out.tablature = true;
                }
            }
        }
    }
    for (Score* s : master->scoreList()) {
        if (s != score && !s->isOpen() && master->scoreList().size() > 1) {
            continue;
        }
        for (const Segment* seg = s->firstSegment(SegmentType::ChordRest); seg && !(out.smallSymbols && out.frettings);
             seg = seg->next1(SegmentType::ChordRest)) {
            for (const EngravingItem* e : seg->elist()) {
                if (e && e->isChord()) {
                    out.smallSymbols = out.smallSymbols || smallSymbolsIn(toChord(e));
                    out.frettings = out.frettings || fretsAnewIn(toChord(e));
                }
            }
        }
    }
    return out;
}

//! Item L7o: what the layouts done since the last look wrote in the score (leveLayoutWroteScore), looked at after the
//! layouts that waited: those are of keys whose layouts wrote nothing when pressed (or of keys kept before the item, in a
//! score with no tablature), so one that writes makes another score than the keys pressed, and the keys are not as
//! pressed (brailleReplayEnd false: the page does them again key by key)
void watchWrites(bool waited)
{
    if (waited && leveLayoutWroteScore && s_replaying) {
        s_replaying->asPressed = false;
    }
    leveLayoutWroteScore = false;
}

//! Item L7j: whether the layout of a key that writes on `staff` can wait: not on a drum set, whose noteheads the layout
//! sets through the undo stack (SegmentLayout's layoutDrumset), nor on a staff with a melisma, whose length the layout
//! sets when its end went (LyricsLayout::layout); nor when a staff linked to it is one (the keys write on those too)
bool staffMayWait(const Staff* staff)
{
    if (!staff) {
        return true;
    }
    for (const Staff* s : staff->staffList()) {
        const Score* sc = s->score();
        for (const Measure* m = sc->firstMeasure(); m; m = m->nextMeasure()) {
            if (s->part()->instrument(m->tick())->useDrumset()) {
                return false;
            }
        }
        const track_idx_t first = s->idx() * VOICES;
        for (const Segment* seg = sc->firstSegment(SegmentType::ChordRest); seg; seg = seg->next1(SegmentType::ChordRest)) {
            for (track_idx_t track = first; track < first + VOICES; ++track) {
                const EngravingItem* e = seg->element(track);
                if (e && e->isChordRest()) {
                    for (const Lyrics* lyrics : toChordRest(e)->lyrics()) {
                        if (lyrics->ticks().isNotZero()) {
                            return false;
                        }
                    }
                }
            }
        }
    }
    return true;
}

//! The keys pressed again, as when pressed, without the errors (item L3f4: they were shown then)
void replayKeys(Score* score, const std::string& keys)
{
    leve::BrailleKeysOut out;
    leve::errorsBegin(std::string(), {});
    leve::brailleKeys(score, keys, out);
    leve::errorsTake();
}
}

bool leve::brailleReplay(Score* score, const std::string& saved, const std::string& keys, ReplayMode mode, ReplayBeams beams,
                         ReplayScore written, const std::string& layouts)
{
    s_lastKeyWaited = false;
    if (!score) {
        return false;
    }
    if (mode == ReplayMode::Alone) {
        brailleReplayEnd();
        //! (item L3f3: the keys are done again with the interval direction they were pressed with, then the preference's)
        const BrailleText shown = brailleText();
        const int direction = brailleIntervalDirection();
        bool done = false;
        if (brailleRestore(score, saved)) {
            replayKeys(score, keys);
            done = true;
        }
        replayEnding(score, shown, direction);
        return done;
    }

    if (!s_replaying) {
        s_replaying = new Replaying();
    }
    if (s_replaying->score && s_replaying->score != score) {
        brailleReplayEnd();
    }
    Replaying& r = *s_replaying;
    if (!r.score) {
        r = Replaying();
        r.score = score;
        r.shown = brailleText();
        r.direction = brailleIntervalDirection();
        const LayoutRules rules = layoutRulesOf(score);
        r.tablature = rules.tablature;
        r.smallSymbols = rules.smallSymbols;
        r.frettings = rules.frettings;
        leveLayoutWroteScore = false;
    }
    //! Going on needs the state the key before left: done, and no range selected (its elements follow the layout)
    const bool goOn = mode == ReplayMode::GoOn && r.ending && r.lastDone && !score->selection().isRange();
    bool done = true;
    if (!goOn) {
        //! What is put back names the elements by their places, which count the elements the layout makes
        layoutNow();
        if (r.ending) {
            replayEnding(score, r.shown, r.direction);
            r.ending = false;
        }
        done = brailleRestore(score, saved);
    }
    const size_t before = score->undoStack()->currentIndex();
    if (done) {
        //! Item L7j: the staff the key writes on (the note input's), and the ones linked to it
        const Staff* staff = score->inputState().staff();
        if (staff != r.staff) {
            r.staff = staff;
            r.staffWaits = staffMayWait(staff);
        }
        //! Item L7n: a key that changed a stem's beamCorrection when pressed is laid out as pressed, from its start (and
        //! one that changed none waits, keyKeptBeams); a key kept before the item (Unknown) as in L7j, by beamsAround.
        //! Item L7o: and so is a key whose layouts wrote in the score when pressed (ReplayScore::Changed), or, kept before
        //! the item (Unknown), one in a score with a tablature, as in L7j.
        //! Item L7p: the keys wait with a symbol on a small note too (KeptAtEnd: their layouts left every size as it
        //! was), and by guitar bends on a tablature (their layouts' frettings written by their commands, `layouts`);
        //! one kept before the item (Unknown, Kept) does not wait in a score with either (layoutRulesOf)
        const bool asPressed = beams == ReplayBeams::Changed || written == ReplayScore::Changed
                               || (written == ReplayScore::Unknown && (r.tablature || r.smallSymbols))
                               || (written == ReplayScore::Kept && (r.smallSymbols || r.frettings));
        if (!r.staffWaits || asPressed) {
            layoutNow();
        }
        leveLayoutDeferred = r.staffWaits && !asPressed;
        //! Item L7o: the layouts that waited, done until now (before what is put back, and here), wrote nothing when the
        //! keys were pressed; nor did this key's, if it waits
        watchWrites(true);
        const bool waits = leveLayoutDeferred;
        s_lastKeyWaited = waits;
        r.beamsKept = beams == ReplayBeams::Kept;
        //! Item L7p: the layouts the key's commands wait for, as recorded when it was pressed (patch 0044); not as
        //! recorded, or a command that waits writing a fretting none recorded, and the keys are not as pressed
        leveLayoutReplayBegin(waits ? layouts : std::string());
        replayKeys(score, keys);
        if (!leveLayoutReplayEnd()) {
            r.asPressed = false;
        }
        r.beamsKept = false;
        watchWrites(waits);
    } else {
        watchWrites(true);
    }
    r.ending = true;
    r.lastDone = done;
    if (!done || score->undoStack()->currentIndex() == before) {
        r.asPressed = false;
    }
    return done;
}

bool leve::brailleReplayEnd()
{
    if (!s_replaying || !s_replaying->score) {
        return true;
    }
    Replaying& r = *s_replaying;
    leveLayoutFlush();
    leveLayoutDeferred = false;
    //! (item L7o: the layout that waited for the last keys, done now)
    watchWrites(true);
    if (r.ending) {
        replayEnding(const_cast<Score*>(r.score), r.shown, r.direction);
    }
    const bool asPressed = r.asPressed;
    r = Replaying();
    return asPressed;
}

bool leve::brailleReplayWaited()
{
    return s_lastKeyWaited;
}

void leve::brailleBeamsWatch()
{
    leveBeamCorrectionChanged = false;
}

bool leve::brailleBeamsKept()
{
    return !leveBeamCorrectionChanged;
}

void leve::brailleScoreWatch()
{
    leveLayoutWroteScore = false;
    //! (item L7p)
    leveLayoutRecordBegin();
}

bool leve::brailleScoreKept()
{
    return !leveLayoutWroteScore;
}

std::string leve::brailleLayouts()
{
    return leveLayoutRecordEnd();
}
