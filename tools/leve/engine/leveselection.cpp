/*
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * The selection in the score (item L5j). See leveselection.h.
 */
#include "leveselection.h"

#include <algorithm>
#include <cstdio>
#include <cstdlib>
#include <map>
#include <set>
#include <sstream>

#include "translation.h"

#include "engraving/dom/chord.h"
#include "engraving/dom/engravingitem.h"
#include "engraving/dom/fret.h"
#include "engraving/dom/gradualtempochange.h"
#include "engraving/dom/hairpin.h"
#include "engraving/dom/harmony.h"
#include "engraving/dom/instrchange.h"
#include "engraving/dom/instrument.h"
#include "engraving/dom/masterscore.h"
#include "engraving/dom/measure.h"
#include "engraving/dom/text.h"
#include "engraving/dom/textline.h"
#include "engraving/dom/navigate.h"
#include "engraving/dom/note.h"
#include "engraving/dom/notedot.h"
#include "engraving/dom/page.h"
#include "engraving/dom/part.h"
#include "engraving/dom/pitchspelling.h"
#include "engraving/dom/rest.h"
#include "engraving/dom/score.h"
#include "engraving/dom/segment.h"
#include "engraving/dom/select.h"
#include "engraving/dom/soundflag.h"
#include "engraving/dom/spanner.h"
#include "engraving/dom/staff.h"
#include "engraving/dom/stafflines.h"
#include "engraving/dom/system.h"
#include "draw/types/drawdata.h"
#include "engraving/types/typesconv.h"

#include "leveedit.h"
#include "levenoteinput.h"
#include "levetimeline.h"

using namespace muse;
using namespace mu::engraving;

namespace {
//! NotationSelection::onElementHit, as a tick
int s_lastHitTick = -1;
//! Item L5j2: the element the last click or action is to make heard (selectionToPlay)
const EngravingItem* s_play = nullptr;
//! Item L10b: NotationInteraction::hitElementContext's element, kept only when it is a measure or a frame (what
//! contextItem gives Add > Image); checked against the score's measures before it is used (hitContext)
const MeasureBase* s_hitMeasure = nullptr;
//! Item L10i: the whole hitElementContext (the element and the staff the last press hit: NotationContextMenuModel and
//! selectionType read it), and NotationSelection::lastElementHit (onElementHit, which "select-similar-range" reads);
//! checked against the score before they are used (inScore)
EngravingItem* s_hitElement = nullptr;
const Staff* s_hitStaff = nullptr;
EngravingItem* s_lastHit = nullptr;

//! Whether `item` is still an element of `score` (an edit or an undo may have taken it away since it was hit)
bool inScore(Score* score, const EngravingItem* item)
{
    if (!score || !item) {
        return false;
    }
    if (item->isMeasureBase()) {
        for (const MeasureBase* measure = score->first(); measure; measure = measure->next()) {
            if (measure == item) {
                return true;
            }
        }
        return false;
    }
    bool found = false;
    score->scanElements([&found, item](EngravingItem* e) {
        found = found || e == item;
    });
    return found;
}

//! The staff of the hit context, while it is one of `score`'s
const Staff* hitStaffOf(const Score* score)
{
    if (!score) {
        return nullptr;
    }
    for (const Staff* staff : score->staves()) {
        if (staff == s_hitStaff) {
            return staff;
        }
    }
    return nullptr;
}

//! NotationInteraction::elementIsLess
bool elementIsLess(const EngravingItem* e1, const EngravingItem* e2)
{
    if (e1->selectable() && !e2->selectable()) {
        return false;
    }
    if (!e1->selectable() && e2->selectable()) {
        return true;
    }
    if (e1->isNote() && (e2->isStem() || e2->isHook())) {
        return false;
    }
    if (e2->isNote() && (e1->isStem() || e1->isHook())) {
        return true;
    }
    if (e1->isStem() && e2->isHook()) {
        return false;
    }
    if (e2->isStem() && e1->isHook()) {
        return true;
    }
    if (e1->isText() && e2->isBox()) {
        return false;
    }
    if (e1->isBox() && e2->isText()) {
        return true;
    }
    if (e1->isImage() && e2->isBox()) {
        return false;
    }
    if (e1->isBox() && e2->isImage()) {
        return true;
    }
    if ((e1->isHarmony() || e1->isFretDiagram()) && e2->isFBox()) {
        return false;
    }
    if (e1->isFBox() && (e2->isHarmony() || e2->isFretDiagram())) {
        return true;
    }
    if (e1->z() == e2->z()) {
        // same stacking order, prefer non-hidden elements
        if (e1->type() == e2->type()) {
            if (e1->isNoteDot()) {
                const NoteDot* n1 = toNoteDot(e1);
                const NoteDot* n2 = toNoteDot(e2);
                if (n1->note() && n1->note()->hidden()) {
                    return false;
                } else if (n2->note() && n2->note()->hidden()) {
                    return true;
                }
            } else if (e1->isNote()) {
                const Note* n1 = toNote(e1);
                const Note* n2 = toNote(e2);
                if (n1->hidden()) {
                    return false;
                } else if (n2->hidden()) {
                    return true;
                }
            }
        }
        // different types, or same type but nothing hidden - use track
        return e1->track() < e2->track();
    }

    // default case, use stacking order
    return e1->z() <= e2->z();
}

//! NotationInteraction::point2page, without the nearest page (useNearestPage false, as hitElements asks)
Page* point2page(const Score* score, const PointF& p)
{
    if (score->linearMode()) {
        return score->pages().empty() ? nullptr : score->pages().front();
    }
    for (Page* page : score->pages()) {
        if (page->ldata()->bbox().translated(page->pos()).contains(p)) {
            return page;
        }
    }
    return nullptr;
}

struct HitMeasureData {
    Measure* measure = nullptr;
    Staff* staff = nullptr;
};

//! NotationInteraction::hitMeasure
HitMeasureData hitMeasure(Score* score, const PointF& pos)
{
    staff_idx_t staffIndex = muse::nidx;
    Segment* segment = nullptr;
    PointF offset;
    Measure* measure = score->pos2measure(pos, &staffIndex, 0, &segment, &offset);

    HitMeasureData result;
    if (measure && measure->staffLines(staffIndex)->canvasHitShape().contains(pos)) {
        result.measure = measure;
        result.staff = score->staff(staffIndex);
    }

    return result;
}

//! NotationInteraction::hitElements, without text editing
std::vector<EngravingItem*> hitElements(Score* score, const PointF& pos, double width)
{
    Page* page = point2page(score, pos);
    if (!page) {
        return {};
    }

    std::vector<EngravingItem*> hitElements;

    PointF posOnPage = pos - page->pos();

    RectF hitRect(posOnPage.x() - width, posOnPage.y() - width, 3.0 * width, 3.0 * width);

    std::vector<EngravingItem*> potentiallyHitElements = page->items(hitRect);

    auto canHitElement = [](const EngravingItem* element) {
        if (!element->selectable() || element->isPage()) {
            return false;
        }

        if (element->isSoundFlag()) {
            return !toSoundFlag(element)->shouldHide();
        } else if (!element->isInteractionAvailable()) {
            return false;
        }

        return true;
    };

    for (EngravingItem* element : potentiallyHitElements) {
        element->itemDiscovered = 0;

        if (!canHitElement(element)) {
            continue;
        }

        if (element->hitShapeContains(posOnPage)) {
            hitElements.push_back(element);
        }
    }

    if (hitElements.empty() || (hitElements.size() == 1 && hitElements.front()->isMeasure())) {
        //
        // if no relevant element hit, look nearby
        //
        for (EngravingItem* element : potentiallyHitElements) {
            if (!canHitElement(element)) {
                continue;
            }

            if (element->hitShapeIntersects(hitRect)) {
                hitElements.push_back(element);
            }
        }
    }

    if (!hitElements.empty()) {
        std::sort(hitElements.begin(), hitElements.end(), elementIsLess);
    } else {
        Measure* measure = hitMeasure(score, pos).measure;
        if (measure) {
            hitElements.push_back(measure);
        }
    }

    return hitElements;
}

//! NotationInteraction::hitElement
EngravingItem* hitElement(Score* score, const PointF& pos, double width)
{
    std::vector<EngravingItem*> elements = hitElements(score, pos, width);
    if (elements.empty()) {
        return nullptr;
    }
    s_lastHitTick = elements.back()->tick().ticks();
    s_lastHit = elements.back();
    return elements.back();
}

//! What NotationInteraction::select notifies, compared before and after
struct SelectionBefore {
    std::vector<EngravingItem*> elements;
    SelState state;
    Fraction startTick;
    Fraction endTick;
    staff_idx_t startStaff;
    staff_idx_t endStaff;

    explicit SelectionBefore(const Selection& s)
        : elements(s.elements()), state(s.state()), startTick(s.tickStart()), endTick(s.tickEnd()), startStaff(s.staffStart()),
        endStaff(s.staffEnd()) {}

    bool changed(const Selection& s) const
    {
        bool rangeChanged = false;
        if (s.isRange()) {
            rangeChanged = startTick != s.tickStart() || endTick != s.tickEnd() || startStaff != s.staffStart() || endStaff != s.staffEnd();
        }
        return rangeChanged || state != s.state() || elements != s.elements();
    }
};

//! NotationInteraction::doSelect, without editing a text (and its Ctrl+click, as the modifier it reads from the
//! keyboard)
void doSelect(Score* score, const std::vector<EngravingItem*>& elements, SelectType type, staff_idx_t staffIndex, bool ctrl)
{
    //! Item L9r12: needEndElementEditing, endEditElement
    if (leve::editing(score) && (elements.size() != 1 || elements.front() != score->selection().element())) {
        leve::editEnd(score);
    }

    if (elements.size() == 1 && type == SelectType::ADD && ctrl) {
        if (score->selection().isRange()) {
            score->selection().setState(SelState::LIST);
            score->setUpdateAll();
        }

        if (elements.front()->selected()) {
            score->deselect(elements.front());
            return;
        }
    }

    if (type == SelectType::REPLACE) {
        score->deselectAll();
        type = SelectType::ADD;
    }

    if (type == SelectType::SINGLE && elements.size() == 1) {
        const EngravingItem* element = elements.front();
        Segment* segment = nullptr;

        if (element->isKeySig()) {
            segment = element->parentItem() && element->parentItem()->isSegment() ? toSegment(element->parentItem()) : nullptr;
        } else if (element->isTimeSig()) {
            segment = element->parentItem() && element->parentItem()->isSegment() ? toSegment(element->parentItem()) : nullptr;
        }

        if (segment) {
            //! selectElementsWithSameTypeOnSegment
            score->deselectAll();
            std::vector<EngravingItem*> elementsToSelect;
            for (track_idx_t track = 0; track < score->ntracks(); track += VOICES) {
                EngravingItem* e = segment->element(track);
                if (e && e->type() == element->type()) {
                    elementsToSelect.push_back(e);
                }
            }
            score->select(elementsToSelect, SelectType::ADD);
            return;
        }
    }

    score->select(elements, type, staffIndex);
}

//! NotationInteraction::select, which tells the playback (onSelectionChanged) when something changed
void notationSelect(Score* score, const std::vector<EngravingItem*>& elements, SelectType type, staff_idx_t staffIndex, bool ctrl,
            leve::SelectionClick& out)
{
    const SelectionBefore before(score->selection());
    doSelect(score, elements, type, staffIndex, ctrl);
    if (before.changed(score->selection())) {
        out.changed = true;
    }
    //! (item L9a: and the note input's listener, NotationNoteInput's: out of note input the input state follows)
    leve::noteInputSelectionNotify(score);
}

//! NotationViewInputController's seekAllowed
bool seekAllowed(const EngravingItem* element)
{
    if (!element) {
        return false;
    }
    switch (element->type()) {
    case ElementType::NOTE:
    case ElementType::REST:
    case ElementType::MMREST:
    case ElementType::MEASURE:
    case ElementType::BAR_LINE:
        return true;
    default:
        return false;
    }
}

//! NotationSelectionRange::rangeStartSegment
Segment* rangeStartSegment(const Score* score)
{
    Segment* startSegment = score->selection().startSegment();

    if (!startSegment) {
        return nullptr;
    }

    if (!startSegment->enabled()) {
        startSegment = startSegment->next1MMenabled();
    }

    if (!startSegment->measure()->system()) {
        const Measure* mmr = startSegment->measure()->coveringMMRestOrThis();
        if (!mmr || mmr->system()) {
            return nullptr;
        }
        startSegment = mmr->first(SegmentType::ChordRest);
    }

    return startSegment;
}

//! NotationSelectionRange::rangeEndSegment
Segment* rangeEndSegment(const Score* score)
{
    Segment* endSegment = score->selection().endSegment();

    if (endSegment && !endSegment->enabled()) {
        endSegment = endSegment->next1MMenabled();
    }

    if (!endSegment) {
        endSegment = score->lastSegmentMM();
    }

    return endSegment;
}

struct RangeSection {
    const System* system = nullptr;
    const Segment* startSegment = nullptr;
    const Segment* endSegment = nullptr;
};

//! ScoreRangeUtilities::splitRangeBySections
std::vector<RangeSection> splitRangeBySections(const Segment* rangeStartSegment, const Segment* rangeEndSegment)
{
    std::vector<RangeSection> sections;

    const Segment* startSegment = rangeStartSegment;
    const Fraction rangeEndTick = rangeEndSegment->tick();

    for (const Segment* segment = startSegment; segment && segment != rangeEndSegment && segment->tick() < rangeEndTick;) {
        const System* currentSegmentSystem = segment->measure()->system();

        const Segment* nextSegment = segment->next1MMenabled();
        while (nextSegment && !nextSegment->visible()) {
            nextSegment = nextSegment->next1MMenabled();
        }

        if (!nextSegment) {
            RangeSection section;
            section.system = currentSegmentSystem;
            section.startSegment = startSegment;
            section.endSegment = segment;

            sections.push_back(section);
            break;
        }

        const System* nextSegmentSystem = nextSegment->measure()->system();
        if (!nextSegmentSystem) {
            const Measure* mmr = nextSegment->measure()->coveringMMRestOrThis();
            if (mmr) {
                nextSegmentSystem = mmr->system();
            }
            if (!nextSegmentSystem) {
                break;
            }
        }

        if (nextSegmentSystem != currentSegmentSystem || nextSegment->tick() >= rangeEndTick) {
            RangeSection section;
            section.system = currentSegmentSystem;
            section.startSegment = startSegment;
            section.endSegment = segment;

            sections.push_back(section);
            startSegment = nextSegment;
        }

        segment = nextSegment;
    }

    return sections;
}

//! ScoreRangeUtilities::firstVisibleStaffIdx
staff_idx_t firstVisibleStaffIdx(const Score* score, const System* system, staff_idx_t startStaffIndex)
{
    for (staff_idx_t i = startStaffIndex; i < score->nstaves(); ++i) {
        if (system->staff(i)->show()) {
            return i;
        }
    }

    return muse::nidx;
}

//! ScoreRangeUtilities::lastVisibleStaffIdx
staff_idx_t lastVisibleStaffIdx(const System* system, staff_idx_t endStaffIndex)
{
    for (int i = static_cast<int>(endStaffIndex) - 1; i >= 0; --i) {
        if (system->staff(i)->show()) {
            return static_cast<staff_idx_t>(i);
        }
    }

    return muse::nidx;
}

//! ScoreRangeUtilities::boundingArea
std::vector<RectF> boundingArea(const Score* score, const Segment* startSegment, const Segment* endSegment,
                                staff_idx_t startStaffIndex, staff_idx_t endStaffIndex)
{
    if (!startSegment || !endSegment || startSegment->tick() > endSegment->tick()) {
        return {};
    }

    std::vector<RectF> result;

    const std::vector<RangeSection> sections = splitRangeBySections(startSegment, endSegment);

    for (const RangeSection& section : sections) {
        const staff_idx_t firstStaff = firstVisibleStaffIdx(score, section.system, startStaffIndex);
        const staff_idx_t lastStaff = lastVisibleStaffIdx(section.system, endStaffIndex);
        if (firstStaff == muse::nidx || lastStaff == muse::nidx) {
            continue;
        }

        const SysStaff* segmentFirstStaff = section.system->staff(firstStaff);
        const SysStaff* segmentLastStaff = section.system->staff(lastStaff);

        const Staff* scoreFirstStaff = score->staff(firstStaff);
        const Staff* scoreLastStaff = score->staff(lastStaff);

        const double standardStaffHeight = 4 * scoreFirstStaff->spatium(Fraction(0, 1));
        const double firstStaffHeight = scoreFirstStaff->staffHeight();
        const double lastStaffHeight = scoreLastStaff->staffHeight();

        double topY = 0.0;
        if (firstStaffHeight < standardStaffHeight) {
            const double diff = standardStaffHeight - firstStaffHeight;
            topY -= 0.5 * diff;
        }

        double bottomY = lastStaffHeight;
        if (lastStaffHeight < standardStaffHeight) {
            const double diff = standardStaffHeight - lastStaffHeight;
            bottomY += 0.5 * diff;
        }

        double x1 = section.startSegment->pagePos().x();
        const double x2 = section.endSegment->pageBoundingRect().right();
        const int padding = 0.5 * scoreFirstStaff->spatium(startSegment->tick());
        const double y1 = topY + segmentFirstStaff->y() + section.startSegment->pagePos().y() - padding;
        const double y2 = bottomY + segmentLastStaff->y() + section.endSegment->pagePos().y() + padding;

        if (section.startSegment->measure()->firstEnabled() == section.startSegment) {
            x1 = section.startSegment->measure()->pagePos().x();
        }

        const RectF rect = RectF(PointF(x1, y1), PointF(x2, y2)).translated(section.system->page()->pos());
        result.push_back(rect);
    }

    return result;
}

//! NotationSelectionRange::containsItem
bool rangeContainsItem(const Score* score, const EngravingItem* item, staff_idx_t staffIdx)
{
    const Selection& selection = score->selection();
    Fraction itemTick = item->tick();

    if (itemTick < selection.tickStart() || itemTick >= selection.tickEnd()) {
        return false;
    }

    if (item->isMeasure()) {
        if (staffIdx != muse::nidx) {
            return selection.staffStart() <= staffIdx && staffIdx < selection.staffEnd();
        }

        return true;
    }

    track_idx_t itemTrack = item->track();
    track_idx_t selectionStartTrack = VOICES * selection.staffStart();
    track_idx_t selectionEndTrack = VOICES * (selection.staffEnd() - 1) + VOICES;

    return itemTrack >= selectionStartTrack && itemTrack < selectionEndTrack;
}

//! NotationSelectionRange::containsPoint
bool rangeContainsPoint(const Score* score, const PointF& point)
{
    for (const RectF& area : leve::selectionRangeArea(score)) {
        if (area.contains(point)) {
            return true;
        }
    }
    return false;
}

//! NotationViewInputController::mousePress_seekSelection: where the playback goes after a press on `hit`
void seekSelection(const Score* score, const EngravingItem* hit, leve::SelectionClick& out)
{
    const Selection& selection = score->selection();
    const std::vector<EngravingItem*>& elements = selection.elements();
    if (!elements.empty()) {
        if (!selection.isRange()) {
            out.seekTick = elements.back()->tick().ticks();
        } else {
            const EngravingItem* elementToSeek = hit;
            for (const EngravingItem* element : elements) {
                if (!element || element == elementToSeek) {
                    continue;
                }
                if (!seekAllowed(element)) {
                    continue;
                }
                if (elementToSeek && elementToSeek->tick() <= element->tick()) {
                    continue;
                }
                elementToSeek = element;
            }
            if (elementToSeek) {
                out.seekTick = elementToSeek->tick().ticks();
            }
        }
    }
    //! (a range just made seeks to its start first: onSelectionChanged's seekRangeSelection, then this)
    if (out.seekTick < 0 && selection.isRange() && !out.wasRange) {
        out.seekTick = selection.tickStart().ticks();
    }
}

//! EditStyleUtils::pageCodeForElement
std::string stylePageOf(const EngravingItem* element)
{
    switch (element->type()) {
    case ElementType::SCORE: return "score";
    case ElementType::PAGE: return "spacing";
    case ElementType::INSTRUMENT_NAME:
    case ElementType::TEXT:
    case ElementType::HARP_DIAGRAM:
        if (element->isText() && (toText(element)->textStyleType() == TextStyleType::FOOTER
                                  || toText(element)->textStyleType() == TextStyleType::HEADER)) {
            return "header-and-footer";
        }
        return "text-styles";
    case ElementType::MEASURE_NUMBER:
    case ElementType::MMREST_RANGE: return "measure-number";
    case ElementType::BRACKET:
    case ElementType::BRACKET_ITEM:
    case ElementType::SYSTEM_DIVIDER: return "system";
    case ElementType::CLEF:
    case ElementType::KEYSIG:
    case ElementType::TIMESIG: return "clefs-key-and-time-signatures";
    case ElementType::ACCIDENTAL: return "accidentals";
    case ElementType::MEASURE: return "spacing";
    case ElementType::BAR_LINE: return "barlines";
    case ElementType::NOTE:
    case ElementType::CHORD:
    case ElementType::STEM:
    case ElementType::STEM_SLASH:
    case ElementType::LEDGER_LINE:
    case ElementType::NOTEDOT: return "notes";
    case ElementType::REST:
    case ElementType::MMREST: return "rests";
    case ElementType::MEASURE_REPEAT:
    case ElementType::PLAY_COUNT_TEXT: return "repeats";
    case ElementType::BEAM: return "beams";
    case ElementType::TUPLET: return "tuplets";
    case ElementType::ARPEGGIO: return "arpeggios";
    case ElementType::SLUR:
    case ElementType::SLUR_SEGMENT:
    case ElementType::TIE:
    case ElementType::TIE_SEGMENT:
    case ElementType::LAISSEZ_VIB:
    case ElementType::LAISSEZ_VIB_SEGMENT:
    case ElementType::PARTIAL_TIE:
    case ElementType::PARTIAL_TIE_SEGMENT: return "slurs-and-ties";
    case ElementType::HAMMER_ON_PULL_OFF:
    case ElementType::HAMMER_ON_PULL_OFF_SEGMENT:
    case ElementType::HAMMER_ON_PULL_OFF_TEXT: return "hammer-ons-pull-offs-and-tapping";
    case ElementType::HAIRPIN:
    case ElementType::HAIRPIN_SEGMENT: return "dynamics-hairpins";
    case ElementType::VOLTA:
    case ElementType::VOLTA_SEGMENT: return "volta";
    case ElementType::OTTAVA:
    case ElementType::OTTAVA_SEGMENT: return "ottava";
    case ElementType::PEDAL:
    case ElementType::PEDAL_SEGMENT: return "pedal";
    case ElementType::TRILL:
    case ElementType::TRILL_SEGMENT: return "trill";
    case ElementType::VIBRATO:
    case ElementType::VIBRATO_SEGMENT: return "vibrato";
    case ElementType::BEND:
    case ElementType::GUITAR_BEND:
    case ElementType::GUITAR_BEND_SEGMENT:
    case ElementType::GUITAR_BEND_HOLD:
    case ElementType::GUITAR_BEND_HOLD_SEGMENT:
    case ElementType::GUITAR_BEND_TEXT: return "bend";
    case ElementType::TEXTLINE: return toTextLine(element)->systemFlag() ? "system-text-line" : "text-line";
    case ElementType::TEXTLINE_SEGMENT: return toTextLineSegment(element)->systemFlag() ? "system-text-line" : "text-line";
    case ElementType::GLISSANDO:
    case ElementType::GLISSANDO_SEGMENT:
    case ElementType::NOTELINE:
    case ElementType::NOTELINE_SEGMENT: return "glissando-note-line";
    case ElementType::ARTICULATION: return "articulations-and-ornaments";
    case ElementType::FERMATA: return "fermatas";
    case ElementType::PLAYTECH_ANNOTATION:
    case ElementType::STAFF_TEXT: return "staff-text";
    case ElementType::TEMPO_TEXT: return "tempo-text";
    case ElementType::LYRICS:
    case ElementType::LYRICSLINE:
    case ElementType::PARTIAL_LYRICSLINE:
    case ElementType::LYRICSLINE_SEGMENT:
    case ElementType::PARTIAL_LYRICSLINE_SEGMENT: return "lyrics";
    case ElementType::EXPRESSION: return "expression";
    case ElementType::DYNAMIC: return "dynamics-hairpins";
    case ElementType::REHEARSAL_MARK: return "rehearsal-marks";
    case ElementType::FIGURED_BASS: return "figured-bass";
    case ElementType::HARMONY: return "chord-symbols";
    case ElementType::FRET_DIAGRAM: return "fretboard-diagrams";
    default: return std::string();
    }
}

//! EditStyleUtils::subPageCodeForElement: the text style of a text on the page "text-styles", by the code of
//! ALL_TEXT_STYLE_SUBPAGE_CODES, which is the text style's name written in the file (TConv::toXml) but for these
std::string styleSubPageOf(const EngravingItem* element)
{
    if (stylePageOf(element) != "text-styles" || !element->isTextBase()) {
        return std::string();
    }
    static const std::map<TextStyleType, const char*> codes = {
        { TextStyleType::TITLE, "title" }, { TextStyleType::SUBTITLE, "subtitle" }, { TextStyleType::COMPOSER, "composer" },
        { TextStyleType::LYRICIST, "poet" }, { TextStyleType::TRANSLATOR, "translator" }, { TextStyleType::FRAME, "frame" },
        { TextStyleType::INSTRUMENT_EXCERPT, "instrument-name-part" }, { TextStyleType::INSTRUMENT_LONG, "instrument-name-long" },
        { TextStyleType::INSTRUMENT_SHORT, "instrument-name-short" }, { TextStyleType::INSTRUMENT_CHANGE, "instrument-change" },
        { TextStyleType::HEADER, "header" }, { TextStyleType::FOOTER, "footer" }, { TextStyleType::COPYRIGHT, "copyright" },
        { TextStyleType::PAGE_NUMBER, "page-number" }, { TextStyleType::MEASURE_NUMBER, "measure-number" },
        { TextStyleType::MEASURE_NUMBER_ALTERNATE, "measure-number-alternate" }, { TextStyleType::MMREST_RANGE, "multimeasure-rest-range" },
        { TextStyleType::TEMPO, "tempo" }, { TextStyleType::TEMPO_CHANGE, "tempo-change" }, { TextStyleType::METRONOME, "metronome" },
        { TextStyleType::REPEAT_PLAY_COUNT, "repeat-play-count" }, { TextStyleType::REPEAT_LEFT, "repeat-text-left" },
        { TextStyleType::REPEAT_RIGHT, "repeat-text-right" }, { TextStyleType::REHEARSAL_MARK, "rehearsal-mark" },
        { TextStyleType::SYSTEM, "system" }, { TextStyleType::STAFF, "staff" }, { TextStyleType::EXPRESSION, "expression" },
        { TextStyleType::HAIRPIN, "hairpin" }, { TextStyleType::LYRICS_ODD, "lyrics-odd-lines" },
        { TextStyleType::LYRICS_EVEN, "lyrics-even-lines" }, { TextStyleType::HARMONY_A, "chord-symbols" },
        { TextStyleType::HARMONY_B, "chord-symbols-alternate" }, { TextStyleType::HARMONY_ROMAN, "roman-numeral-analysis" },
        { TextStyleType::HARMONY_NASHVILLE, "nashville-number" }, { TextStyleType::TUPLET, "tuplet" },
        { TextStyleType::ARTICULATION, "articulation" }, { TextStyleType::STICKING, "sticking" }, { TextStyleType::FINGERING, "fingering" },
        { TextStyleType::TAB_FRET_NUMBER, "tab-fret-number" }, { TextStyleType::LH_GUITAR_FINGERING, "lh-guitar-fingering" },
        { TextStyleType::RH_GUITAR_FINGERING, "rh-guitar-fingering" },
        { TextStyleType::HAMMER_ON_PULL_OFF, "hammer-ons-pull-offs-and-tapping" }, { TextStyleType::STRING_NUMBER, "string-number" },
        { TextStyleType::STRING_TUNINGS, "string-tunings" }, { TextStyleType::FRET_DIAGRAM_FINGERING, "fretboard-diagram-fingering" },
        { TextStyleType::FRET_DIAGRAM_FRET_NUMBER, "fretboard-diagram-fret-number" },
        { TextStyleType::HARP_PEDAL_DIAGRAM, "harp-pedal-diagram" }, { TextStyleType::HARP_PEDAL_TEXT_DIAGRAM, "harp-pedal-text-diagram" },
        { TextStyleType::TEXTLINE, "text-line" }, { TextStyleType::SYSTEM_TEXTLINE, "system-text-line" },
        { TextStyleType::NOTELINE, "note-line" }, { TextStyleType::VOLTA, "volta" }, { TextStyleType::OTTAVA, "ottava" },
        { TextStyleType::GLISSANDO, "glissando" }, { TextStyleType::PEDAL, "pedal" }, { TextStyleType::BEND, "bend" },
        { TextStyleType::LET_RING, "let-ring" }, { TextStyleType::WHAMMY_BAR, "whammy-bar" }, { TextStyleType::PALM_MUTE, "palm-mute" },
        { TextStyleType::USER1, "user1" }, { TextStyleType::USER2, "user2" }, { TextStyleType::USER3, "user3" },
        { TextStyleType::USER4, "user4" }, { TextStyleType::USER5, "user5" }, { TextStyleType::USER6, "user6" },
        { TextStyleType::USER7, "user7" }, { TextStyleType::USER8, "user8" }, { TextStyleType::USER9, "user9" },
        { TextStyleType::USER10, "user10" }, { TextStyleType::USER11, "user11" }, { TextStyleType::USER12, "user12" },
    };
    const auto found = codes.find(toTextBase(element)->textStyleType());
    return found == codes.end() ? std::string() : found->second;
}
}

std::vector<RectF> leve::selectionRangeArea(const Score* score)
{
    if (!score || !score->selection().isRange()) {
        return {};
    }
    const Selection& selection = score->selection();
    return boundingArea(score, rangeStartSegment(score), rangeEndSegment(score), selection.staffStart(), selection.staffEnd());
}

leve::SelectionClick leve::selectionClick(Score* score, const PointF& pos, double width, int modifiers, bool playing)
{
    //! NotationViewInputController::mousePressEvent: the element and the staff hit
    EngravingItem* hit = hitElement(score, pos, width);
    HitMeasureData staff = hitMeasure(score, pos);
    const size_t hitStaff = staff.staff ? staff.staff->idx() : muse::nidx;
    //! (setHitElementContext; item L10b; item L10i: all of it)
    s_hitMeasure = hit && hit->isMeasureBase() ? toMeasureBase(hit) : nullptr;
    s_hitElement = hit;
    s_hitStaff = staff.staff;

    if (playing) {
        //! playbackController()->seekElement(hitElement)
        SelectionClick out;
        out.wasRange = out.isRange = score->selection().isRange();
        out.seekTick = hit ? hit->tick().ticks() : -1;
        s_play = nullptr;
        return out;
    }

    //! The Ctrl+click on overlapping elements cycles through them (mousePress_considerSelect)
    if (hit && (modifiers & Ctrl)) {
        const std::vector<EngravingItem*> overlapping = hitElements(score, pos, width);
        if (overlapping.size() > 1) {
            SelectionClick out;
            out.wasRange = score->selection().isRange();
            //! cycleOverlappingHitElements
            const size_t numHitElements = overlapping.size();
            size_t currTop = numHitElements - 1;
            EngravingItem* e = overlapping[currTop];
            std::set<EngravingItem*> selectedAtPosition;
            bool found = false;
            for (size_t i = 0; i <= numHitElements; ++i) {
                if (found) {
                    e = overlapping[currTop];
                    if (!e->isMeasure()) {
                        break;
                    }
                } else if (overlapping[currTop]->selected()) {
                    found = true;
                    selectedAtPosition.emplace(overlapping[currTop]);
                    e = nullptr;
                }
                currTop = (currTop + 1) % numHitElements;
            }
            if (e && !e->selected()) {
                const SelectionBefore before(score->selection());
                for (EngravingItem* selectedElem : selectedAtPosition) {
                    selectedElem->score()->deselect(selectedElem);
                }
                notationSelect(score, { e }, SelectType::ADD, hitStaff, true, out);
                out.changed = out.changed || before.changed(score->selection());
            }
            //! mousePress_seekSelection
            const std::vector<EngravingItem*>& elements = score->selection().elements();
            if (!elements.empty() && !score->selection().isRange()) {
                out.seekTick = elements.back()->tick().ticks();
            }
            //! handleLeftClick: the element hit, heard when selected (item L5j2)
            if (hit->selected() && hit->isPlayable()) {
                out.play = hit;
            }
            s_play = out.play;
            out.isRange = score->selection().isRange();
            return out;
        }
    }

    return selectionClickOn(score, hit, hitStaff, modifiers, pos);
}

bool leve::outgoingDragAllowed(const EngravingItem* element)
{
    //! NotationInteraction::isOutgoingDragElementAllowed
    if (!element) {
        return false;
    }
    switch (element->type()) {
    case ElementType::MEASURE:
    case ElementType::NOTE:
    case ElementType::VBOX:
    case ElementType::HBOX:
    case ElementType::TBOX:
    case ElementType::FBOX:
    case ElementType::GUITAR_BEND:
    case ElementType::GUITAR_BEND_SEGMENT:
    case ElementType::GUITAR_BEND_HOLD:
    case ElementType::GUITAR_BEND_HOLD_SEGMENT:
    case ElementType::GUITAR_BEND_TEXT:
    case ElementType::NOTELINE:
    case ElementType::NOTELINE_SEGMENT:
        return false;
    default:
        return true;
    }
}

bool leve::selectionOutgoingPress(Score* score, const PointF& pos, double width, SelectionClick& out)
{
    //! NotationViewInputController::mousePress_considerDragOutgoingElement: the element hit, when it may be dragged out,
    //! selected alone (and the playback moved to it), the press then the drag's
    EngravingItem* hit = hitElement(score, pos, width);
    if (!outgoingDragAllowed(hit)) {
        return false;
    }
    HitMeasureData staff = hitMeasure(score, pos);
    s_hitMeasure = nullptr;
    s_hitElement = hit;
    s_hitStaff = staff.staff;
    leve::editEndGrip(score);
    out.wasRange = score->selection().isRange();
    notationSelect(score, { hit }, SelectType::SINGLE, staff.staff ? staff.staff->idx() : muse::nidx, false, out);
    out.seekTick = hit->tick().ticks();
    out.isRange = score->selection().isRange();
    return true;
}

leve::SelectionClick leve::selectionClickOn(Score* score, EngravingItem* hit, size_t hitStaff, int modifiers, const PointF& pos)
{
    SelectionClick out;
    out.wasRange = score->selection().isRange();
    const bool ctrl = modifiers & Ctrl;
    const bool shift = modifiers & Shift;

    //! Item L9r12: mousePress_considerGrip, a press not on a grip (the page sends those apart): endEditGrip
    leve::editEndGrip(score);

    //! Item L10c: handleLeftClickRelease: the same element clicked again while it was selected alone
    //! (m_hitElementWasAlreadySingleSelected)
    const bool wasAlreadySingleSelected = hit && hit->selected() && score->selection().elements().size() == 1;

    //! mousePress_considerSelect
    bool shouldSelectOnRelease = false;
    if (hit) {
        SelectType selectType = SelectType::SINGLE;
        bool doIt = true;
        if (shift) {
            selectType = SelectType::RANGE;
        } else if (ctrl) {
            selectType = SelectType::ADD;
        } else {
            const Selection& selection = score->selection();
            if (selection.isRange() && (rangeContainsItem(score, hit, hitStaff) || rangeContainsPoint(score, pos))) {
                shouldSelectOnRelease = true;
                doIt = false;
            } else if (hit->selected()) {
                if (selection.elements().size() > 1) {
                    shouldSelectOnRelease = true;
                }
                doIt = false;
            }
        }
        if (doIt) {
            notationSelect(score, { hit }, selectType, hitStaff, ctrl, out);
        }
    }

    seekSelection(score, hit, out);

    //! handleLeftClick (item L5j2): the element hit, heard when it is selected (PlaybackController::playElements)
    if (hit && hit->selected() && hit->isPlayable()) {
        out.play = hit;
    }
    s_play = out.play;
    //! Item L9r12: and, alone selected, edited when it asks for it (startEditElement; one already edited goes on
    //! without a grip)
    if (hit && hit->selected()) {
        leve::editAfterSelecting(score, hit);
    }

    //! mouseReleaseEvent, the click ending where it started: with neither Ctrl nor Shift alone, a click on nothing
    //! clears the selection; then handleLeftClickRelease (no modifier): the selection made on release
    if (modifiers != Ctrl && modifiers != Shift && !hit) {
        //! (item L9r12: mousePressEvent's "End editing", no element hit)
        leve::editEnd(score);
        if (!score->selection().isNone()) {
            score->deselectAll();
            out.changed = true;
        }
    }
    //! Item L10c: a text clicked again while it was selected alone starts its editing, the cursor where the click was
    //! (startEditText(ctx.element, m_mouseDownInfo.logicalBeginPoint), when no text is edited)
    if (modifiers == 0 && hit && wasAlreadySingleSelected && !shouldSelectOnRelease && leve::textEditingAllowed(hit)
        && !leve::textEditing(score)) {
        leve::editStartText(score, hit, pos);
        out.changed = true;
    }
    //! Item L10i8: else its popup is shown or hidden (togglePopupForItemIfSupports), which the page does
    out.togglePopup = modifiers == 0 && hit && wasAlreadySingleSelected && !shouldSelectOnRelease && !leve::textEditingAllowed(hit)
                      && leve::elementHasPopup(hit);
    if (modifiers == 0 && hit && shouldSelectOnRelease) {
        notationSelect(score, { hit }, SelectType::SINGLE, hitStaff, false, out);
    }

    out.isRange = score->selection().isRange();
    return out;
}

leve::SelectionClick leve::selectionRightClick(Score* score, const PointF& pos, double width, int modifiers)
{
    //! NotationViewInputController::mousePressEvent: the element and the staff hit (setHitElementContext)
    EngravingItem* hit = hitElement(score, pos, width);
    HitMeasureData staff = hitMeasure(score, pos);
    const size_t hitStaff = staff.staff ? staff.staff->idx() : muse::nidx;
    s_hitMeasure = hit && hit->isMeasureBase() ? toMeasureBase(hit) : nullptr;
    s_hitElement = hit;
    s_hitStaff = staff.staff;

    SelectionClick out;
    out.wasRange = score->selection().isRange();
    //! mousePress_considerGrip: a press not on a grip ends the grip's editing
    leve::editEndGrip(score);
    //! End editing, no element hit
    if (!hit) {
        leve::editEnd(score);
    }

    //! mousePress_considerSelect with Qt::RightButton: an element already selected stays so, and so does a range that
    //! holds the element or the point (m_shouldSelectOnLeftClickRelease, which the right button's release does not read)
    const bool ctrl = modifiers & Ctrl;
    const bool shift = modifiers & Shift;
    if (hit && !hit->selected()) {
        SelectType selectType = SelectType::SINGLE;
        bool doIt = true;
        if (shift) {
            selectType = SelectType::RANGE;
        } else if (ctrl) {
            selectType = SelectType::ADD;
        } else if (score->selection().isRange()
                   && (rangeContainsItem(score, hit, hitStaff) || rangeContainsPoint(score, pos))) {
            doIt = false;
        }
        if (doIt) {
            notationSelect(score, { hit }, selectType, hitStaff, ctrl, out);
        }
    }

    seekSelection(score, hit, out);
    //! (handleRightClick: no sound, and the release does nothing: m_mouseDownInfo.dragAction is Nothing)
    s_play = nullptr;
    out.isRange = score->selection().isRange();
    return out;
}

void leve::selectionPressNothing(Score* score)
{
    s_hitMeasure = nullptr;
    s_hitElement = nullptr;
    s_hitStaff = nullptr;
    if (score) {
        leve::editEndGrip(score);
        leve::editEnd(score);
    }
}

std::string leve::contextMenuJson(Score* score, double scale)
{
    if (!score) {
        return "null";
    }
    const Selection& selection = score->selection();
    //! NotationContextMenuModel::currentElement: the element hit, or else the one selected alone
    EngravingItem* hit = inScore(score, s_hitElement) ? s_hitElement : nullptr;
    const EngravingItem* element = hit ? hit : selection.element();

    //! NotationViewInputController::selectionType
    ElementType type = ElementType::PAGE;
    if (hit) {
        type = hit->type();
    } else if (selection.isRange()) {
        type = ElementType::MEASURE;
    } else if (selection.element()) {
        type = selection.element()->type();
    }

    //! makeItemsByElementType
    std::string kind = "element";
    switch (type) {
    case ElementType::MEASURE: kind = "measure";
        break;
    case ElementType::PAGE: kind = "page";
        break;
    case ElementType::STAFF_TEXT: kind = "staff-text";
        break;
    case ElementType::SYSTEM_TEXT:
    case ElementType::TRIPLET_FEEL: kind = "system-text";
        break;
    case ElementType::TIMESIG: kind = "timesig";
        break;
    case ElementType::INSTRUMENT_NAME: kind = "instrument-name";
        break;
    case ElementType::HARMONY: kind = "harmony";
        break;
    case ElementType::FRET_DIAGRAM: kind = "fret";
        break;
    case ElementType::INSTRUMENT_CHANGE: kind = "instrument-change";
        break;
    case ElementType::VBOX: kind = "vbox";
        break;
    case ElementType::HBOX: kind = "hbox";
        break;
    case ElementType::HAIRPIN_SEGMENT: kind = "hairpin";
        break;
    case ElementType::GRADUAL_TEMPO_CHANGE_SEGMENT: kind = "gradual-tempo";
        break;
    case ElementType::TEXT: kind = "text";
        break;
    default:
        break;
    }

    const bool single = selection.element() != nullptr;
    const auto flag = [](bool on) { return std::string(on ? "true" : "false"); };
    std::string snapPrev = "null";
    std::string snapNext = "null";
    if (element && element->isHairpinSegment() && single) {
        const Hairpin* hairpin = toHairpinSegment(element)->hairpin();
        snapPrev = flag(hairpin->snapToItemBefore());
        snapNext = flag(hairpin->snapToItemAfter());
    } else if (element && element->isGradualTempoChangeSegment() && single) {
        snapNext = flag(toGradualTempoChangeSegment(element)->tempoChange()->snapToItemAfter());
    }

    //! isDrumsetStaff: the staff hit, with a drumset at the element's tick
    bool drumset = false;
    if (const Staff* staff = hitStaffOf(score)) {
        const Fraction tick = hit ? hit->tick() : Fraction(-1, 1);
        drumset = staff->part()->instrument(tick)->drumset() != nullptr;
    }

    std::string style;
    if (element) {
        const std::string page = stylePageOf(element);
        const std::string sub = styleSubPageOf(element);
        style = page.empty() ? std::string() : "\"" + page + "\"" + (sub.empty() ? std::string() : ", \"" + sub + "\"");
    }

    //! selectionElementPos: the middle of the element hit, of the range's first rectangle, or of the element selected
    std::string at = "null";
    PointF point;
    bool hasPoint = false;
    if (hit) {
        point = hit->canvasBoundingRect().center();
        hasPoint = true;
    } else if (selection.isRange()) {
        const std::vector<RectF> area = leve::selectionRangeArea(score);
        if (!area.empty()) {
            point = area.front().center();
            hasPoint = true;
        }
    } else if (selection.element()) {
        point = selection.element()->canvasBoundingRect().center();
        hasPoint = true;
    }
    if (hasPoint) {
        for (const Page* page : score->pages()) {
            if (page->ldata()->bbox().translated(page->pos()).contains(point)) {
                at = "[" + std::to_string(page->pageNumber()) + ", " + std::to_string((point.x() - page->pos().x()) * scale) + ", "
                     + std::to_string((point.y() - page->pos().y()) * scale) + "]";
                break;
            }
        }
    }

    //! Item L10i6: Select instrument (InstrumentsActionsController::changeInstrument) on the instrument change hit or
    //! selected: its InstrumentKey, as [the part's index in the main score, the tick, the instrument's id], or null
    std::string change = "null";
    if (element && element->isInstrumentChange()) {
        const InstrumentChange* ic = toInstrumentChange(element);
        const Part* part = ic->part();
        const std::vector<Part*>& parts = score->masterScore()->parts();
        for (size_t i = 0; part && ic->instrument() && i < parts.size(); ++i) {
            if (parts[i]->id() == part->id()) {
                change = "[" + std::to_string(i) + ", " + std::to_string(ic->tick().ticks()) + ", \""
                         + ic->instrument()->id().toStdString() + "\"]";
                break;
            }
        }
    }

    const bool isHarmony = element && element->isHarmony();
    const bool isFret = element && element->isFretDiagram();
    return "{\"kind\": \"" + kind + "\", \"single\": " + flag(single) + ", \"range\": " + flag(selection.isRange()) + ", \"current\": "
           + flag(element != nullptr) + ", \"editing\": " + flag(leve::textEditing(score)) + ", \"editable\": "
           + flag(element && element->isEditable()) + ", \"inFretBox\": "
           + flag((isHarmony && toHarmony(element)->isInFretBox()) || (isFret && toFretDiagram(element)->isInFretBox()))
           + ", \"linkedFret\": " + flag(isHarmony && element->explicitParent() && element->explicitParent()->isFretDiagram())
           + ", \"fretHarmony\": " + flag(isFret && toFretDiagram(element)->harmony() != nullptr) + ", \"snapPrev\": " + snapPrev
           + ", \"snapNext\": " + snapNext + ", \"drumset\": " + flag(drumset) + ", \"playCount\": "
           + flag(element && element->isText() && element->parentItem() && element->parentItem()->isBarLine()) + ", \"style\": ["
           + style + "], \"at\": " + at + ", \"change\": " + change + "}";
}

bool leve::selectionClear(Score* score)
{
    s_play = nullptr;
    //! Item L9r12: NotationInteraction::clearSelection ends the editing first
    if (score) {
        leve::editEnd(score);
    }
    if (!score || score->selection().isNone()) {
        return false;
    }
    score->deselectAll();
    leve::noteInputSelectionNotify(score);
    //! Item L10i: setHitElementContext(HitElementContext())
    s_hitMeasure = nullptr;
    s_hitElement = nullptr;
    s_hitStaff = nullptr;
    return true;
}

int leve::selectionLastHitTick()
{
    return s_lastHitTick;
}

mu::engraving::EngravingItem* leve::hitContext(const Score* score)
{
    for (MeasureBase* measure = score && s_hitMeasure ? score->first() : nullptr; measure; measure = measure->next()) {
        if (measure == s_hitMeasure) {
            return measure;
        }
    }
    return nullptr;
}

EngravingItem* leve::hitElementContext(Score* score, const Staff** staff)
{
    const Staff* hitStaff = hitStaffOf(score);
    const bool valid = hitStaff && inScore(score, s_hitElement);
    *staff = valid ? hitStaff : nullptr;
    return valid ? s_hitElement : nullptr;
}

std::vector<EngravingItem*> leve::elementsAt(const Score* score, const PointF& p)
{
    Page* page = point2page(score, p);
    if (!page) {
        return {};
    }
    std::vector<EngravingItem*> el = page->items(p - page->pos());
    std::sort(el.begin(), el.end(), elementIsLess);
    return el;
}

std::string leve::hitContextSave(const Score* score)
{
    int index = 0;
    for (MeasureBase* measure = score && s_hitMeasure ? score->first() : nullptr; measure; measure = measure->next(), ++index) {
        if (measure == s_hitMeasure) {
            return std::to_string(index);
        }
    }
    return std::string();
}

void leve::hitContextRestore(const Score* score, const std::string& saved)
{
    s_hitMeasure = nullptr;
    int index = saved.empty() ? -1 : std::atoi(saved.c_str());
    for (MeasureBase* measure = score && index >= 0 ? score->first() : nullptr; measure; measure = measure->next(), --index) {
        if (index == 0) {
            s_hitMeasure = measure;
            return;
        }
    }
}

namespace {
leve::SelectionNews s_news;
//! Whether the selection was a range when the playback last heard of it
bool s_toldRange = false;
}

void leve::selectionTell(const SelectionClick& click, bool isRange)
{
    if (!s_news.any) {
        s_news.wasRange = s_toldRange;
    }
    if (isRange != s_toldRange || click.changed || click.seekTick >= 0) {
        s_news.any = true;
    }
    s_news.isRange = isRange;
    if (click.seekTick >= 0) {
        s_news.seekTick = click.seekTick;
        s_news.seekUnlessLoop = click.seekUnlessLoop;
    }
    s_toldRange = isRange;
}

void leve::selectionTellSeek(int tick)
{
    if (!s_news.any) {
        s_news.wasRange = s_news.isRange = s_toldRange;
    }
    s_news.any = true;
    s_news.seekTick = tick;
    s_news.seekUnlessLoop = false;
}

leve::SelectionNews leve::selectionTakeNews()
{
    const SelectionNews news = s_news;
    s_news = SelectionNews();
    return news;
}

void leve::selectionForget()
{
    s_lastHitTick = -1;
    s_hitMeasure = nullptr;
    s_hitElement = nullptr;
    s_hitStaff = nullptr;
    s_lastHit = nullptr;
    s_play = nullptr;
    s_news = SelectionNews();
    s_toldRange = false;
}

// --- Item L5j2: the rest of the selection: the keyboard's actions, the double click, the lasso, the element heard,
// the status bar's text, and the selection kept while the engine opens another score.

namespace {
//! NotationInteraction::select from an action (no Ctrl on the keyboard: NotationInteraction::doSelect's Ctrl+click
//! toggle is the mouse's)
void selectItems(Score* score, const std::vector<EngravingItem*>& elements, SelectType type, staff_idx_t staffIndex = 0)
{
    doSelect(score, elements, type, staffIndex, false);
}

//! NotationInteraction::moveElementSelection (Alt+Right and Alt+Left; the arrows when nothing is selected)
const EngravingItem* moveElementSelection(Score* score, bool left)
{
    EngravingItem* el = score->selection().element();
    if (!el && !score->selection().elements().empty()) {
        el = score->selection().elements().back();
    }

    const bool isHorizontalLayout = score->isLayoutMode(LayoutMode::LINE) || score->isLayoutMode(LayoutMode::HORIZONTAL_FIXED);

    // VBoxes are not included in horizontal layouts - skip over them (and their contents) when moving selections...
    const auto nextNonVBox = [score, left](EngravingItem* currElem) -> EngravingItem* {
        if (!currElem) {
            return nullptr;
        }
        while (const EngravingItem* vBox = currElem->findAncestor(ElementType::VBOX)) {
            currElem = left ? toMeasureBase(vBox)->prevMM() : toMeasureBase(vBox)->nextMM();
            if (currElem && currElem->isMeasure()) {
                const ChordRest* cr = score->selection().currentCR();
                const staff_idx_t si = cr ? cr->staffIdx() : 0;
                Measure* mb = toMeasure(currElem);
                currElem = left ? mb->prevElementStaff(si, currElem) : mb->nextElementStaff(si, currElem);
            }
            if (!currElem) {
                break;
            }
        }
        return currElem;
    };

    EngravingItem* toEl = nullptr;
    if (el) {
        toEl = left ? score->prevElement() : score->nextElement();
        if (isHorizontalLayout) {
            toEl = nextNonVBox(toEl);
        }
    } else {
        // Nothing currently selected (e.g. because user pressed Esc or clicked on
        // an empty region of the page). Try to restore previous selection.
        if (ChordRest* cr = score->selection().currentCR()) {
            el = cr->isChord() ? toChord(cr)->upNote() : toEngravingItem(cr);
        }
        if (el) {
            toEl = el; // Restoring previous selection.
        } else {
            toEl = left ? score->lastElement() : score->firstElement();
            if (isHorizontalLayout) {
                toEl = nextNonVBox(toEl);
            }
        }
    }

    if (!toEl) {
        return nullptr;
    }
    //! Item L9r12: the editing ended, and started on an element that asks for it (needStartEditingAfterSelecting)
    leve::editEnd(score);
    selectItems(score, { toEl }, SelectType::REPLACE);
    leve::editAfterSelecting(score, toEl);
    return toEl;
}

//! NotationInteraction::moveSelection for chords and measures (Score::move); the item to show
const EngravingItem* moveSelection(Score* score, bool left, const char* type)
{
    return score->move(String(left ? u"prev-" : u"next-") + String::fromAscii(type));
}

//! NotationInteraction's activeCr
ChordRest* activeCr(Score* score)
{
    ChordRest* cr = score->selection().activeCR();
    if (!cr) {
        cr = score->selection().lastChordRest();
        if (!cr && score->noteEntryMode()) {
            cr = score->inputState().cr();
        }
    }
    return cr;
}

//! NotationInteraction::addToSelection (Shift and the arrows); the item to show
const EngravingItem* addToSelection(Score* score, char direction, bool measure, bool track)
{
    ChordRest* cr = activeCr(score);
    if (!cr) {
        return nullptr;
    }
    ChordRest* el = nullptr;
    if (track) {
        el = direction == 'u' ? score->upStaff(cr) : score->downStaff(cr);
    } else if (measure) {
        el = direction == 'r' ? score->nextMeasure(cr, true, true) : score->prevMeasure(cr, true);
    } else {
        ChordRestNavigateOptions options;
        options.skipGrace = true;
        el = direction == 'r' ? nextChordRest(cr, options) : prevChordRest(cr, options);
    }
    if (!el) {
        return nullptr;
    }
    selectItems(score, { el }, SelectType::RANGE, el->staffIdx());
    return el;
}

//! NotationInteraction::expandSelection (Shift+Home and Shift+End, with Ctrl to the score's ends)
void expandSelection(Score* score, bool begin, bool wholeScore)
{
    ChordRest* cr = activeCr(score);
    if (!cr) {
        return;
    }
    ChordRest* el = nullptr;
    Measure* measure = nullptr;
    if (wholeScore) {
        measure = begin ? score->firstMeasureMM() : score->lastMeasureMM();
    } else if (System* system = cr->segment()->measure()->system()) {
        measure = begin ? system->firstMeasure() : system->lastMeasure();
    }
    if (measure) {
        el = begin ? measure->first()->nextChordRest(cr->track()) : measure->last()->nextChordRest(cr->track(), true);
    }
    if (el) {
        selectItems(score, { el }, SelectType::RANGE, el->staffIdx());
    }
}

//! A shortest decimal text for a beat, as QString::arg(double) writes it (QLocale::FloatingPointShortest)
String shortestNumber(double value)
{
    char buffer[40];
    for (int precision = 1; precision <= 17; ++precision) {
        std::snprintf(buffer, sizeof(buffer), "%.*g", precision, value);
        if (std::strtod(buffer, nullptr) == value) {
            break;
        }
    }
    return String::fromAscii(buffer);
}

//! NotationAccessibility::rangeAccessibilityInfo
String rangeAccessibilityInfo(const Score* score)
{
    const Selection& selection = score->selection();
    const Segment* endSegment = selection.endSegment();
    if (!endSegment) {
        endSegment = score->lastSegment();
    } else {
        endSegment = endSegment->prev1MM();
    }
    if (!selection.startSegment() || !endSegment) {
        return String();
    }

    EngravingItem::BarBeat startBarbeat = selection.startSegment()->barbeat();
    String start = mtrc("engraving", "Start measure: %1").arg(String::number(startBarbeat.bar));
    if (startBarbeat.displayedBar != startBarbeat.bar) {
        start += String(u"; ") + mtrc("engraving", "Start displayed measure: %1").arg(startBarbeat.displayedBar);
    }
    start += String(u"; ") + mtrc("engraving", "Start beat: %1").arg(shortestNumber(startBarbeat.beat));

    EngravingItem::BarBeat endBarbeat = endSegment->barbeat();
    String end = mtrc("engraving", "End measure: %1").arg(String::number(endBarbeat.bar));
    if (endBarbeat.displayedBar != endBarbeat.bar) {
        end += String(u"; ") + mtrc("engraving", "End displayed measure: %1").arg(endBarbeat.displayedBar);
    }
    end += String(u"; ") + mtrc("engraving", "End beat: %1").arg(shortestNumber(endBarbeat.beat));

    return mtrc("notation", "Range selection; %1; %2").arg(start, end);
}

//! NotationAccessibility::singleElementAccessibilityInfo
String singleElementAccessibilityInfo(const Score* score)
{
    const EngravingItem* element = score->selection().element();
    if (!element) {
        return String();
    }

    String accessibilityInfo = element->accessibleInfo();
    String barsAndBeats = element->formatBarsAndBeats();

    if (!barsAndBeats.isEmpty()) {
        accessibilityInfo += String(u"; ") + barsAndBeats;
    }

    if (element->hasStaff()) {
        String staff = mtrc("notation", "Staff %1").arg(String::number(static_cast<int>(element->staffIdx()) + 1));

        String staffName = element->staff()->part()->longName(element->tick());
        if (staffName.isEmpty()) {
            staffName = element->staff()->partName();
        }

        if (staffName.isEmpty()) {
            accessibilityInfo = String(u"%1; %2").arg(accessibilityInfo, staff);
        } else {
            accessibilityInfo = String(u"%1; %2 (%3)").arg(accessibilityInfo, staff, staffName);
        }
    }

    return accessibilityInfo;
}

//! A segment as text, to be found again in the score opened anew: its measure's place among the score's measures and
//! frames (a multimeasure rest's by its first measure, with "m"), and its place in that measure. Item L7n: among the
//! measure's segments that are enabled. The layout makes a system's header and trailer segments in a measure (clef,
//! key signature, courtesy signatures) and, when the measure no longer starts or ends a system, disables them and keeps
//! them (MeasureLayout::removeSystemHeader and removeSystemTrailer): a measure keeps the disabled ones of every layout it
//! went through, and keys done again with one layout (item L7i) leave out the layouts in between. The enabled ones are
//! the layout's of the score as it is. So an enabled segment is by its place among the enabled ones ("e"), and a
//! disabled one by its place among all, as before the item (and so a key an engine before kept is read as it was).
std::string segmentKey(const Score* score, const Segment* segment)
{
    if (!segment) {
        return "-";
    }
    const Measure* measure = segment->measure();
    const bool mm = measure->isMMRest();
    const Measure* inChain = mm ? measure->mmRestFirst() : measure;
    int measureIndex = 0;
    const MeasureBase* mb = score->first();
    for (; mb && mb != inChain; mb = mb->next()) {
        ++measureIndex;
    }
    if (!mb) {
        return "-";
    }
    const bool all = !segment->enabled();
    int segmentIndex = 0;
    for (const Segment* s = measure->first(); s && s != segment; s = s->next()) {
        if (all || s->enabled()) {
            ++segmentIndex;
        }
    }
    return std::to_string(measureIndex) + (mm ? "m" : "") + ":" + (all ? "" : "e") + std::to_string(segmentIndex);
}

Segment* segmentOf(Score* score, const std::string& key)
{
    const size_t colon = key.find(':');
    if (colon == std::string::npos) {
        return nullptr;
    }
    const bool mm = colon > 0 && key[colon - 1] == 'm';
    const bool all = !(colon + 1 < key.size() && key[colon + 1] == 'e');
    int measureIndex = std::atoi(key.substr(0, colon).c_str());
    int segmentIndex = std::atoi(key.substr(colon + (all ? 1 : 2)).c_str());
    MeasureBase* mb = score->first();
    for (; mb && measureIndex > 0; mb = mb->next()) {
        --measureIndex;
    }
    if (!mb || !mb->isMeasure()) {
        return nullptr;
    }
    Measure* measure = toMeasure(mb);
    if (mm) {
        measure = measure->mmRest();
        if (!measure) {
            return nullptr;
        }
    }
    Segment* s = measure->first();
    while (s && !all && !s->enabled()) {
        s = s->next();
    }
    for (; s && segmentIndex > 0;) {
        --segmentIndex;
        s = s->next();
        while (s && !all && !s->enabled()) {
            s = s->next();
        }
    }
    return s;
}

//! Item L10i2: QString::toUInt as SearchCommandsParser calls it (base 10: white space around the number and a "+"
//! before it taken, anything else or more than a uint refused)
bool searchNumber(const String& text, size_t& value)
{
    const String s = text.trimmed();
    size_t i = !s.empty() && s.at(0) == u'+' ? 1 : 0;
    if (i >= s.size()) {
        return false;
    }
    uint64_t n = 0;
    for (; i < s.size(); ++i) {
        if (!s.at(i).isDigit()) {
            return false;
        }
        n = n * 10 + static_cast<uint64_t>(s.at(i).unicode() - u'0');
        if (n > 0xFFFFFFFFull) {
            return false;
        }
    }
    value = static_cast<size_t>(n);
    return true;
}

//! Item L10i2: NotationElements::search with SearchCommandsParser::parse: "12" a measure, "4-8" a range of measures,
//! "p2" a page, and anything else a rehearsal mark ("r" before it, or not), the first whose text starts so
std::vector<EngravingItem*> searchElements(Score* score, const String& searchText)
{
    if (searchText.empty()) {
        return {};
    }
    //! parseMeasureCommand
    const StringList parts = searchText.split(Char(u'-'), SkipEmptyParts);
    if (parts.size() == 2) {
        size_t start = 0;
        size_t end = 0;
        if (searchNumber(parts.at(0), start) && searchNumber(parts.at(1), end) && start <= end) {
            std::vector<EngravingItem*> result;
            Measure* startMeasure = score->crMeasure(static_cast<int>(start) - 1);
            Measure* endMeasure = score->crMeasure(static_cast<int>(end) - 1);
            if (startMeasure) {
                result.push_back(startMeasure);
            }
            if (endMeasure && endMeasure != startMeasure) {
                result.push_back(endMeasure);
            }
            return result;
        }
    } else {
        size_t index = 0;
        if (searchNumber(searchText, index)) {
            Measure* measure = score->crMeasure(static_cast<int>(index) - 1);
            return measure ? std::vector<EngravingItem*> { measure } : std::vector<EngravingItem*> {};
        }
    }
    const String lower = searchText.toLower();
    //! parsePageCommand
    if (lower.size() > 1 && lower.at(0) == u'p' && lower.at(1).isDigit()) {
        size_t index = 0;
        if (searchNumber(lower.mid(1), index)) {
            const int pageIndex = static_cast<int>(index) - 1;
            if (pageIndex < 0 || static_cast<size_t>(pageIndex) >= score->pages().size()) {
                return {};
            }
            return { score->pages().at(pageIndex) };
        }
    }
    //! parseRehearsalMarkCommand, and NotationElements::rehearsalMark
    const String name = lower.size() > 1 && lower.at(0) == u'r' ? lower.mid(1) : lower;
    for (Segment* segment = score->firstSegment(SegmentType::ChordRest); segment; segment = segment->next1(SegmentType::ChordRest)) {
        for (EngravingItem* element : segment->annotations()) {
            if (element->isRehearsalMark() && toTextBase(element)->plainText().toLower().startsWith(name)) {
                return { element };
            }
        }
    }
    return {};
}
}

bool leve::selectionFind(Score* score, const std::string& text, SelectionClick& out)
{
    //! SearchPopupModel::search, on each change of the text: clearSelection(), and what the text finds selected, on
    //! the staff of the input state (the last selection's, kept after Esc) or the first, and shown
    if (!score) {
        return false;
    }
    out.wasRange = score->selection().isRange();
    const SelectionBefore before(score->selection());
    s_play = nullptr;
    leve::selectionClear(score);
    const std::vector<EngravingItem*> elements = searchElements(score, String::fromUtf8(text.c_str()));
    if (!elements.empty()) {
        const InputState& is = score->inputState();
        SelectionClick selected;
        notationSelect(score, elements, elements.size() == 1 ? SelectType::SINGLE : SelectType::RANGE, is.isValid() ? is.staffIdx() : 0,
                       false, selected);
        out.show = elements.front();
    }
    out.changed = before.changed(score->selection());
    out.isRange = score->selection().isRange();
    return !elements.empty();
}

bool leve::selectionInputGo(Score* score, const std::string& to, SelectionClick& out)
{
    if (!score || !leve::noteInputMode(score)) {
        return false;
    }
    InputState& is = score->inputState();
    std::istringstream in(to);
    std::string first;
    in >> first;
    track_idx_t track = muse::nidx;
    Segment* segment = nullptr;
    if (first == "at") {
        //! (where a click would put a note: Score::putNote)
        int page = -1;
        double x = 0.0;
        double y = 0.0;
        in >> page >> x >> y;
        if (page < 0 || page >= static_cast<int>(score->npages())) {
            return false;
        }
        const double scale = DPI / muse::draw::DrawData::CANVAS_DPI;
        Position at;
        if (!score->getPosition(&at, score->pages().at(page)->pos() + PointF(x * scale, y * scale), is.voice())) {
            return false;
        }
        track = staff2track(at.staffIdx, is.voice());
        segment = at.segment;
    } else {
        std::string place;
        in >> place;
        const int wanted = std::atoi(first.c_str());
        if (wanted < 0 || static_cast<size_t>(wanted) >= score->ntracks() || place.empty()) {
            return false;
        }
        track = static_cast<track_idx_t>(wanted);
        if (place[0] == 'm') {
            Measure* measure = score->crMeasure(std::atoi(place.c_str() + 1) - 1);
            segment = measure ? measure->first(SegmentType::ChordRest) : nullptr;
        } else {
            const Fraction tick = Fraction::fromTicks(std::atoi(place.c_str()));
            Measure* measure = score->tick2measure(tick);
            for (Segment* s = measure ? measure->first(SegmentType::ChordRest) : nullptr; s && s->tick() <= tick;
                 s = s->next(SegmentType::ChordRest)) {
                segment = s;
            }
        }
        //! (in the middle of a note or a rest it is made shorter by the note put there, Score::handleOverlappingChordRest;
        //! not in a tuplet)
        for (Segment* s = segment; s; s = s->prev(SegmentType::ChordRest)) {
            if (const ChordRest* cr = s->cr(track)) {
                if (cr->tuplet() && cr->endTick() > segment->tick()) {
                    segment = s;
                }
                break;
            }
        }
    }
    if (!segment) {
        return false;
    }

    out.wasRange = score->selection().isRange();
    const SelectionBefore before(score->selection());
    s_play = nullptr;
    //! What is there is selected, or with nothing in its voice what the staff has there or before it
    EngravingItem* item = nullptr;
    for (Segment* s = segment; s && !item; s = s->prev(SegmentType::ChordRest)) {
        item = s == segment && s->cr(track) ? s->cr(track) : s->cr(staff2track(track2staff(track)));
    }
    if (item && item->isChord()) {
        item = toChord(item)->upNote();
    }
    if (item) {
        selectItems(score, { item }, SelectType::SINGLE, track2staff(track));
    }
    is.setTrack(track);
    is.setSegment(segment);
    leve::noteInputSelectionNotify(score);
    out.show = item ? item : static_cast<EngravingItem*>(segment->measure());
    out.changed = before.changed(score->selection());
    out.isRange = score->selection().isRange();
    return true;
}

// --- Item L10i4: the Selection filter panel (SelectionFilterPanel.qml and its three models, over the score's
// SelectionFilter, as NotationSelectionFilter changes it)

namespace {
constexpr size_t NOTE_TYPES = NUM_NOTES_IN_CHORD_SELECTION_FILTER_TYPES;

//! NotesInChordSelectionFilterModel::typeForNoteIdx: the button of a note of a chord (the rows are the types 1 << 0,
//! the top note, to 1 << 7, the bottom one, in reverse order of the notes); NONE past the "normal" notes
NotesInChordSelectionFilterTypes chordTypeForNoteIdx(size_t noteIdx)
{
    if (noteIdx >= NOTE_TYPES - 1) {
        return NotesInChordSelectionFilterTypes::NONE;
    }
    return static_cast<NotesInChordSelectionFilterTypes>(1u << (NOTE_TYPES - 1 - noteIdx));
}

//! NotesInChordSelectionFilterModel::updateTopNoteIdx: the place of the top note of the range's chord with the most
//! notes (NotationSelectionRange's rangeStartSegment and rangeEndSegment), or nidx without a range
size_t chordTopNoteIdx(Score* score)
{
    const Selection& selection = score->selection();
    size_t top = muse::nidx;
    if (!selection.isRange()) {
        return top;
    }
    Segment* startSeg = selection.startSegment();
    if (startSeg && !startSeg->enabled()) {
        startSeg = startSeg->next1MMenabled();
    }
    if (startSeg && !startSeg->measure()->system()) {
        const Measure* mmr = startSeg->measure()->coveringMMRestOrThis();
        startSeg = !mmr || mmr->system() ? nullptr : mmr->first(SegmentType::ChordRest);
    }
    const Segment* endSeg = selection.endSegment();
    if (endSeg && !endSeg->enabled()) {
        endSeg = endSeg->next1MMenabled();
    }
    if (!endSeg) {
        endSeg = score->lastSegmentMM();
    }
    const track_idx_t startTrack = staff2track(selection.staffStart());
    const track_idx_t endTrack = staff2track(selection.staffEnd());
    for (track_idx_t track = startTrack; track < endTrack; ++track) {
        for (Segment* seg = startSeg; seg != endSeg; seg = seg->next1MM()) {
            if (!seg || !endSeg || seg->tick() > endSeg->tick()) {
                break;
            }
            const EngravingItem* e = seg->element(track);
            if (!seg->enabled() || !e || !e->isChord()) {
                continue;
            }
            const size_t currIdx = toChord(e)->notes().size() - 1;
            if (top == muse::nidx || currIdx > top) {
                top = currIdx;
            }
        }
    }
    return top;
}

//! NotesInChordSelectionFilterModel::isFiltered: the top note's button is on when the top note's flag or the flag of
//! the note at its place is
bool chordFiltered(const SelectionFilter& filter, NotesInChordSelectionFilterTypes type, size_t top)
{
    if (type == NotesInChordSelectionFilterTypes::TOP_NOTE) {
        const NotesInChordSelectionFilterTypes indexType = chordTypeForNoteIdx(top);
        if (indexType != NotesInChordSelectionFilterTypes::NONE) {
            return filter.isFiltered(type) || filter.isFiltered(indexType);
        }
    }
    return filter.isFiltered(type);
}

//! NotesInChordSelectionFilterModel::setFiltered: the top note's button sets the flag of the note at its place too
void chordSetFiltered(SelectionFilter& filter, NotesInChordSelectionFilterTypes type, bool filtered, size_t top)
{
    filter.setFiltered(type, filtered);
    if (type == NotesInChordSelectionFilterTypes::TOP_NOTE && top < NOTE_TYPES - 1) {
        filter.setFiltered(chordTypeForNoteIdx(top), filtered);
    }
}

//! A flag set of one kind as a number (each type's own isFiltered), and set back from it
template<typename T>
unsigned int filterMask(const SelectionFilter& filter, size_t count)
{
    unsigned int mask = 0;
    for (size_t i = 0; i < count; ++i) {
        if (filter.isFiltered(static_cast<T>(1u << i))) {
            mask |= 1u << i;
        }
    }
    return mask;
}

template<typename T>
void filterSetMask(SelectionFilter& filter, size_t count, unsigned int mask)
{
    filter.setFiltered(static_cast<T>(~(~0u << count)), false);
    for (size_t i = 0; i < count; ++i) {
        if (mask & (1u << i)) {
            filter.setFiltered(static_cast<T>(1u << i), true);
        }
    }
}

const char* jsonBool(bool value)
{
    return value ? "true" : "false";
}
}

std::string leve::selectionFilterJson(Score* score)
{
    if (!score) {
        return "null";
    }
    const SelectionFilter& filter = score->selectionFilter();
    std::string json = "{\"voices\": [";
    for (size_t i = 0; i < NUM_VOICES_SELECTION_FILTER_TYPES; ++i) {
        json += std::string(i ? ", " : "") + jsonBool(filter.isFiltered(static_cast<VoicesSelectionFilterTypes>(1u << i)));
    }
    //! NotesInChordSelectionFilterModel: shown for a range with chords of more notes than one (enabled); a row is shown
    //! when its note is below the top note of the range's largest chord (isAllowed), the top note's always
    const Selection& selection = score->selection();
    const bool chords = selection.isRange() && selection.rangeContainsMultiNoteChords();
    const size_t top = chordTopNoteIdx(score);
    json += "], \"chords\": ";
    if (chords) {
        json += "{\"rows\": [";
        for (size_t i = 0; i < NOTE_TYPES; ++i) {
            const auto type = static_cast<NotesInChordSelectionFilterTypes>(1u << i);
            const size_t noteIdx = i == 0 ? muse::nidx : NOTE_TYPES - 1 - i;
            const bool allowed = i == 0 || noteIdx < top;
            json += std::string(i ? ", " : "") + "[" + jsonBool(allowed) + ", " + jsonBool(chordFiltered(filter, type, top)) + "]";
        }
        json += std::string("], \"single\": ") + jsonBool(filter.includeSingleNotes()) + "}";
    } else {
        json += "null";
    }
    //! ElementsSelectionFilterModel: "All" first (on when every type is, mixed when some are), then each type
    json += ", \"elements\": [";
    for (size_t i = 0; i <= NUM_ELEMENTS_SELECTION_FILTER_TYPES; ++i) {
        const auto type = i == 0 ? ElementsSelectionFilterTypes::ALL : static_cast<ElementsSelectionFilterTypes>(1u << (i - 1));
        json += std::string(i ? ", " : "") + jsonBool(filter.isFiltered(type));
    }
    const bool elementsAll = filter.isFiltered(ElementsSelectionFilterTypes::ALL);
    const bool elementsNone = filter.isFiltered(ElementsSelectionFilterTypes::NONE);
    //! (the panel's isAllSelected and isNoneSelected, of the chords' model and the elements', which Clear all and Select
    //! all are enabled by)
    const bool chordsAll = filter.includeSingleNotes() && filter.isFiltered(NotesInChordSelectionFilterTypes::ALL);
    const bool chordsNone = !filter.includeSingleNotes() && filter.isFiltered(NotesInChordSelectionFilterTypes::NONE);
    json += std::string("], \"mixed\": ") + jsonBool(!elementsAll && !elementsNone) + ", \"all\": " + jsonBool(chordsAll && elementsAll)
            + ", \"none\": " + jsonBool(chordsNone && elementsNone) + "}";
    return json;
}

bool leve::selectionFilterSet(Score* score, const std::string& what, SelectionClick& out)
{
    if (!score) {
        return false;
    }
    std::istringstream in(what);
    std::string kind;
    in >> kind;
    int row = 0;
    int on = 0;
    SelectionFilter& filter = score->selectionFilter();
    if (kind == "voice" && in >> row >> on && row >= 0 && row < static_cast<int>(NUM_VOICES_SELECTION_FILTER_TYPES)) {
        filter.setFiltered(static_cast<VoicesSelectionFilterTypes>(1u << row), on != 0);
    } else if (kind == "chord" && in >> row >> on && row >= 0 && row < static_cast<int>(NOTE_TYPES)) {
        chordSetFiltered(filter, static_cast<NotesInChordSelectionFilterTypes>(1u << row), on != 0, chordTopNoteIdx(score));
    } else if (kind == "single" && in >> on) {
        filter.setIncludeSingleNotes(on != 0);
    } else if (kind == "element" && in >> row >> on && row >= 0 && row <= static_cast<int>(NUM_ELEMENTS_SELECTION_FILTER_TYPES)) {
        filter.setFiltered(row == 0 ? ElementsSelectionFilterTypes::ALL : static_cast<ElementsSelectionFilterTypes>(1u << (row - 1)), on != 0);
    } else if (kind == "all" || kind == "clear") {
        //! Clear all and Select all: the chords' (with "Include single notes") and the elements', not the voices (by design)
        const bool all = kind == "all";
        filter.setIncludeSingleNotes(all);
        filter.setFiltered(NotesInChordSelectionFilterTypes::ALL, all);
        filter.setFiltered(ElementsSelectionFilterTypes::ALL, all);
    } else {
        return false;
    }
    //! NotationSelectionFilter::setSelectionTypeFiltered: a range selects again what the filter lets it
    out.wasRange = score->selection().isRange();
    const SelectionBefore before(score->selection());
    if (score->selection().isRange()) {
        score->selection().updateSelectedElements();
        score->setSelectionChanged(false);
    }
    out.changed = before.changed(score->selection());
    out.isRange = score->selection().isRange();
    return true;
}

std::string leve::selectionFilterSave(const Score* score)
{
    const SelectionFilter& filter = score->selectionFilter();
    if (filter == SelectionFilter()) {
        return std::string();
    }
    return std::to_string(filterMask<VoicesSelectionFilterTypes>(filter, NUM_VOICES_SELECTION_FILTER_TYPES)) + " "
           + std::to_string(filterMask<NotesInChordSelectionFilterTypes>(filter, NOTE_TYPES)) + " "
           + std::to_string(filterMask<ElementsSelectionFilterTypes>(filter, NUM_ELEMENTS_SELECTION_FILTER_TYPES)) + " "
           + (filter.includeSingleNotes() ? "1" : "0");
}

void leve::selectionFilterRestore(Score* score, const std::string& saved)
{
    SelectionFilter& filter = score->selectionFilter();
    filter = SelectionFilter();
    std::istringstream in(saved);
    unsigned int voices = 0;
    unsigned int notes = 0;
    unsigned int elements = 0;
    int single = 1;
    if (!(in >> voices >> notes >> elements >> single)) {
        return;
    }
    filterSetMask<VoicesSelectionFilterTypes>(filter, NUM_VOICES_SELECTION_FILTER_TYPES, voices);
    filterSetMask<NotesInChordSelectionFilterTypes>(filter, NOTE_TYPES, notes);
    filterSetMask<ElementsSelectionFilterTypes>(filter, NUM_ELEMENTS_SELECTION_FILTER_TYPES, elements);
    filter.setIncludeSingleNotes(single != 0);
}

bool leve::selectionAction(Score* score, const std::string& code, SelectionClick& out)
{
    if (!score) {
        return false;
    }
    out.wasRange = score->selection().isRange();
    const SelectionBefore before(score->selection());

    //! What the action does after it: seekSelectedElement, and playSelectedElement (with the chord: playChord)
    bool seek = true;
    int play = 0; //! 0 nothing, 1 the element, 2 its chord
    const EngravingItem* show = nullptr;
    const bool hasSelection = !score->selection().isNone();

    //! Item L10i: NotationActionController::selectAllSimilarElements, selectAllSimilarElementsInStaff and
    //! selectAllSimilarElementsInRange (registered with hasSelection; neither a seek nor a sound after them)
    if (code == "select-similar" || code == "select-similar-staff" || code == "select-similar-range") {
        if (hasSelection && code == "select-similar-range") {
            //! (Score::selectSimilarInRange on NotationSelection::lastElementHit)
            if (EngravingItem* lastHit = inScore(score, s_lastHit) ? s_lastHit : nullptr) {
                score->selectSimilarInRange(lastHit);
            }
        } else if (EngravingItem* selected = hasSelection ? score->selection().element() : nullptr) {
            //! elementsFilterOptions and NotationElements::elements (filterElements: Score::collectMatch on every element)
            ElementPattern pattern;
            pattern.type = static_cast<int>(selected->type());
            pattern.subtype = -1;
            pattern.subtypeValid = false;
            if (selected->isNote()) {
                pattern.subtype = toNote(selected)->chord()->isGrace() ? -1 : selected->subtype();
            } else if (selected->isHairpinSegment() || selected->isHarmony()) {
                pattern.subtype = selected->subtype();
                pattern.subtypeValid = true;
            }
            pattern.staffStart = muse::nidx;
            pattern.staffEnd = muse::nidx;
            if (code == "select-similar-staff") {
                pattern.staffStart = selected->staffIdx();
                pattern.staffEnd = pattern.staffStart + 1;
            }
            pattern.voice = muse::nidx;
            score->scanElements([&pattern](EngravingItem* item) { Score::collectMatch(&pattern, item); });
            if (!pattern.el.empty()) {
                //! interaction->clearSelection(), then select(elements, SelectType::ADD)
                SelectionClick cleared;
                leve::selectionClear(score);
                notationSelect(score, pattern.el, SelectType::ADD, 0, false, cleared);
            }
        }
        out.changed = before.changed(score->selection());
        leve::noteInputSelectionNotify(score);
        s_play = nullptr;
        out.isRange = score->selection().isRange();
        return true;
    }

    const bool right = code == "notation-move-right" || code == "notation-move-right-quickly";
    const bool left = code == "notation-move-left" || code == "notation-move-left-quickly";
    if (right || left) {
        //! NotationActionController::move, Right and Left (not while playing: the page moves the playback then)
        const bool quickly = code.size() > 8 && code.compare(code.size() - 8, 8, "-quickly") == 0;
        if (score->selection().isNone() && score->selection().currentCR()) {
            // Try to restore the previous selection...
            show = moveElementSelection(score, left);
            play = 2;
        } else {
            const EngravingItem* selected = score->selection().element();
            if (selected && selected->isTextBase()) {
                //! interaction->nudge: an edit, which the page sends as leve_action (item L9r6)
                seek = false;
            } else {
                if (score->selection().isNone()) {
                    //! selectFirstElement(false)
                    if (EngravingItem* first = score->firstElement(false)) {
                        selectItems(score, { first }, SelectType::SINGLE, first->staffIdx());
                    }
                }
                show = moveSelection(score, left, quickly ? "measure" : "chord");
                play = 2;
            }
        }
    } else if (code == "up-chord" || code == "down-chord") {
        //! NotationActionController::moveWithinChord (enabled with a selection)
        if (!hasSelection) {
            return true;
        }
        EngravingItem* current = score->selection().element();
        if (current && (current->isNote() || current->isRest())) {
            EngravingItem* chordElem = code == "up-chord" ? score->upAlt(current) : score->downAlt(current);
            if (chordElem && chordElem != current) {
                selectItems(score, { chordElem }, SelectType::SINGLE, chordElem->staffIdx());
                show = chordElem;
            }
        }
        play = 1;
    } else if (code == "top-chord" || code == "bottom-chord") {
        //! NotationActionController::selectTopOrBottomOfChord (enabled with a selection)
        if (!hasSelection) {
            return true;
        }
        EngravingItem* current = score->selection().element();
        if (current && current->isNote()) {
            EngravingItem* target = code == "top-chord" ? score->upAltCtrl(toNote(current)) : score->downAltCtrl(toNote(current));
            if (target && target != current) {
                selectItems(score, { target }, SelectType::SINGLE);
                show = target;
            }
        }
        play = 1;
    } else if (code == "first-element" || code == "last-element") {
        //! NotationInteraction::selectFirstElement(false) and selectLastElement, playing the chord
        if (EngravingItem* element = code == "first-element" ? score->firstElement(false) : score->lastElement()) {
            selectItems(score, { element }, SelectType::SINGLE, element->staffIdx());
            show = element;
        }
        play = 2;
    } else if (code == "next-element" || code == "prev-element") {
        //! registerMoveSelectionAction (EngravingItem, PlayNote)
        if (!leve::editMoveAvailable(score)) {
            return true;
        }
        show = moveElementSelection(score, code == "prev-element");
        play = 1;
    } else if (code == "next-segment-element" || code == "prev-segment-element") {
        //! NotationInteraction::moveSegmentSelection (PlayNote)
        const bool toLeft = code == "prev-segment-element";
        EngravingItem* e = score->selection().element();
        if (!e && !score->selection().elements().empty()) {
            e = toLeft ? score->selection().elements().front() : score->selection().elements().back();
        }
        if (!e || (e = toLeft ? e->prevSegmentElement() : e->nextSegmentElement()) == nullptr) {
            e = toLeft ? score->firstElement() : score->lastElement();
        }
        if (e) {
            selectItems(score, { e }, SelectType::SINGLE);
            show = e;
        }
        play = 1;
    } else if (code == "next-track" || code == "prev-track" || code == "next-frame" || code == "prev-frame" || code == "next-system"
               || code == "prev-system") {
        //! Item L10i6: registerMoveSelectionAction for Track (PlayChord), Frame and System (NoPlay):
        //! NotationInteraction::moveSelection (Score::move); enabled while no element is edited (moveSelectionAvailable)
        if (leve::editing(score)) {
            return true;
        }
        const bool toLeft = code.compare(0, 5, "prev-") == 0;
        show = moveSelection(score, toLeft, code.c_str() + 5);
        play = code == "next-track" || code == "prev-track" ? 2 : 0;
    } else if (code == "top-staff") {
        //! Item L10i6: NotationInteraction::selectTopStaff (PlayChord)
        EngravingItem* el = score->cmdTopStaff(activeCr(score));
        if (!el) {
            return true;
        }
        if (score->noteEntryMode()) {
            score->inputState().moveInputPos(el);
        }
        if (el->isChord()) {
            el = toChord(el)->upNote();
        }
        selectItems(score, { el }, SelectType::SINGLE, 0);
        show = el;
        play = 2;
    } else if (code == "empty-trailing-measure") {
        //! Item L10i6: NotationInteraction::selectEmptyTrailingMeasure (NoPlay; showItem is not called)
        ChordRest* cr = activeCr(score);
        const Measure* ftm = score->firstTrailingMeasure(cr ? &cr : nullptr);
        if (!ftm) {
            ftm = score->lastMeasure();
        }
        if (ftm) {
            if (score->style().styleB(Sid::createMultiMeasureRests) && ftm->hasMMRest()) {
                ftm = ftm->coveringMMRestOrThis();
            }
            EngravingItem* el = !cr ? ftm->first()->nextChordRest(0, false) : ftm->first()->nextChordRest(trackZeroVoice(cr->track()), false);
            score->inputState().moveInputPos(el);
            if (el) {
                selectItems(score, { el }, SelectType::SINGLE);
            }
        }
    } else if (code == "get-location") {
        //! Item L10i6: NotationInteraction::getLocation (Shift+L; NoPlay: its setPlayNote is heard by nothing)
        EngravingItem* e = score->selection().element();
        if (!e) {
            // no current selection - restore lost selection
            e = score->selection().currentCR();
            if (e && e->isChord()) {
                e = toChord(e)->upNote();
            }
        }
        if (!e) {
            e = score->firstElement(false);
        }
        if (e) {
            selectItems(score, { e }, SelectType::SINGLE);
            show = e;
        }
    } else if (code == "select-next-chord" || code == "select-prev-chord") {
        show = addToSelection(score, code == "select-next-chord" ? 'r' : 'l', false, false);
    } else if (code == "select-next-measure" || code == "select-prev-measure") {
        show = addToSelection(score, code == "select-next-measure" ? 'r' : 'l', true, false);
    } else if (code == "select-staff-above" || code == "select-staff-below") {
        show = addToSelection(score, code == "select-staff-above" ? 'u' : 'd', false, true);
    } else if (code == "select-begin-line" || code == "select-end-line") {
        expandSelection(score, code == "select-begin-line", false);
    } else if (code == "select-begin-score" || code == "select-end-score") {
        expandSelection(score, code == "select-begin-score", true);
    } else if (code == "notation-select-all") {
        score->cmdSelectAll();
    } else if (code == "notation-select-section") {
        score->cmdSelectSection();
    } else {
        return false;
    }

    out.changed = before.changed(score->selection());
    leve::noteInputSelectionNotify(score);
    score->setPlayChord(false);
    score->setPlayNote(false);

    const EngravingItem* selected = score->selection().element();
    if (seek && selected) {
        out.seekTick = selected->tick().ticks();
        out.seekUnlessLoop = true;
    }
    out.play = nullptr;
    if (play && selected) {
        //! (PlaybackController::playElements hears only what isPlayable)
        const EngravingItem* element = play == 2 ? selected->elementBase() : selected;
        out.play = element && element->isPlayable() ? element : nullptr;
    }
    s_play = out.play;
    out.show = show;
    out.isRange = score->selection().isRange();
    return true;
}

namespace {
//! Item L10i5: NotationInteraction::contextItem: the element selected alone, or else the hit context's
EngravingItem* selectDialogItem(Score* score)
{
    if (!score) {
        return nullptr;
    }
    if (EngravingItem* item = score->selection().element()) {
        return item;
    }
    return inScore(score, s_hitElement) ? s_hitElement : nullptr;
}

std::string dialogText(const String& text)
{
    std::string out = "\"";
    for (const char c : text.toStdString()) {
        if (c == '"' || c == '\\') {
            out += '\\';
            out += c;
        } else if (static_cast<unsigned char>(c) < 0x20) {
            char buf[8];
            std::snprintf(buf, sizeof(buf), "\\u%04x", c);
            out += buf;
        } else {
            out += c;
        }
    }
    return out + "\"";
}

//! SelectDialog::elementSystem. (The desktop's loop goes on past an element without a system, to a null parent; here
//! it stops there, without one.)
const System* elementSystem(const EngravingItem* element)
{
    for (const EngravingItem* e = element; e; e = e->parentItem()) {
        if (e->isSystem()) {
            return toSystem(e);
        }
    }
    return nullptr;
}
}

std::string leve::selectDialogJson(Score* score)
{
    const EngravingItem* element = selectDialogItem(score);
    if (!element) {
        return "null";
    }
    const auto flag = [](bool on) { return std::string(on ? "true" : "false"); };
    const bool single = score->selection().isSingle();
    if (element->isNote()) {
        //! SelectNoteDialog's constructor
        const Note* note = toNote(element);
        return "{\"note\": true, \"notehead\": " + dialogText(TConv::translatedUserName(note->headGroup())) + ", \"pitch\": "
               + dialogText(note->tpcUserName()) + ", \"string\": " + std::to_string(note->string() + 1) + ", \"type\": "
               + dialogText(note->noteTypeUserName()) + ", \"durationType\": "
               + dialogText(TConv::translatedUserName(note->chord()->durationType().type())) + ", \"duration\": "
               + dialogText(note->chord()->durationUserName()) + ", \"name\": "
               + dialogText(tpc2name(note->tpc(), NoteSpellingType::STANDARD, NoteCaseType::AUTO, false)) + ", \"single\": "
               + flag(single) + "}";
    }
    //! SelectDialog's constructor
    return "{\"note\": false, \"type\": " + dialogText(element->translatedTypeUserName()) + ", \"subtype\": "
           + dialogText(element->translatedSubtypeUserName()) + ", \"hasSubtype\": " + flag(element->subtype() != -1)
           + ", \"sameSubtype\": " + flag(element->isHairpinSegment() || element->isHarmony()) + ", \"rest\": "
           + flag(element->isRest()) + ", \"single\": " + flag(single) + "}";
}

bool leve::selectDialogApply(Score* score, const std::string& what, SelectionClick& out)
{
    EngravingItem* element = selectDialogItem(score);
    std::istringstream words(what);
    std::string mode;
    words >> mode;
    if (!element || (mode != "replace" && mode != "add" && mode != "subtract")) {
        return false;
    }
    std::set<std::string> on;
    for (std::string word; words >> word;) {
        on.insert(word);
    }
    const auto is = [&on](const char* name) { return on.count(name) > 0; };
    out.wasRange = score->selection().isRange();
    const SelectionBefore before(score->selection());
    const Selection& selection = score->selection();
    //! ("In selection" is unchecked and disabled for a single selection)
    const bool inSelection = is("selection") && !selection.isSingle();

    //! elementOptions and noteOptions, NotationElements::constructElementPattern and constructNotePattern
    staff_idx_t staffStart = muse::nidx;
    staff_idx_t staffEnd = muse::nidx;
    if (is("staff")) {
        staffStart = element->staffIdx();
        staffEnd = element->staffIdx() + 1;
    } else if (inSelection) {
        staffStart = selection.staffStart();
        staffEnd = selection.staffEnd();
    }
    const voice_idx_t voice = is("voice") ? element->voice() : muse::nidx;
    const Fraction beat = is("beat") ? element->beat() : Fraction(0, 0);

    std::vector<EngravingItem*> elements;
    if (element->isNote()) {
        //! NotationElements::filterNotes
        const Note* note = toNote(element);
        NotePattern pattern;
        if (is("notehead")) {
            pattern.notehead = note->headGroup();
        }
        if (is("pitch")) {
            pattern.pitch = note->pitch();
        }
        if (is("string")) {
            pattern.string = note->string();
        }
        if (is("name")) {
            pattern.tpc = note->tpc();
        }
        if (is("type")) {
            pattern.type = note->noteType();
        }
        if (is("notetype")) {
            pattern.durationType = note->chord()->actualDurationType();
        }
        pattern.durationTicks = is("duration") ? note->chord()->actualTicks() : Fraction(-1, 1);
        pattern.beat = beat;
        pattern.measure = is("measure") ? note->findMeasure() : nullptr;
        pattern.staffStart = staffStart;
        pattern.staffEnd = staffEnd;
        pattern.voice = voice;
        pattern.system = is("system") ? note->chord()->segment()->system() : nullptr;
        score->scanElements([&pattern](EngravingItem* item) { Score::collectNoteMatch(&pattern, item); });
        elements.assign(pattern.el.begin(), pattern.el.end());
    } else {
        //! NotationElements::filterElements
        ElementPattern pattern;
        pattern.type = static_cast<int>(element->type());
        pattern.subtype = element->subtype();
        pattern.subtypeValid = is("subtype");
        pattern.staffStart = staffStart;
        pattern.staffEnd = staffEnd;
        pattern.voice = voice;
        pattern.system = is("system") ? elementSystem(element) : nullptr;
        pattern.durationTicks = is("duration") && element->isRest() ? toRest(element)->actualTicks() : Fraction(-1, 1);
        pattern.beat = beat;
        const Measure* measure = nullptr;
        if (is("measure")) {
            measure = element->findMeasure();
            if (!measure && element->isSpannerSegment()) {
                if (const Spanner* spanner = toSpannerSegment(element)->spanner()) {
                    if (const EngravingItem* start = spanner->startElement()) {
                        measure = start->findMeasure();
                    }
                }
            }
        }
        pattern.measure = measure;
        score->scanElements([&pattern](EngravingItem* item) { Score::collectMatch(&pattern, item); });
        elements = pattern.el;
    }

    //! apply: nothing found, nothing done
    if (!elements.empty()) {
        if (inSelection) {
            const std::vector<EngravingItem*>& selected = selection.elements();
            elements.erase(std::remove_if(elements.begin(), elements.end(), [&selected](const EngravingItem* e) {
                return std::find(selected.begin(), selected.end(), e) == selected.end();
            }), elements.end());
        }
        SelectionClick done;
        if (mode == "replace") {
            leve::selectionClear(score);
            notationSelect(score, elements, SelectType::ADD, 0, false, done);
        } else if (mode == "subtract") {
            std::vector<EngravingItem*> kept = selection.elements();
            for (EngravingItem* e : elements) {
                kept.erase(std::remove(kept.begin(), kept.end(), e), kept.end());
            }
            leve::selectionClear(score);
            notationSelect(score, kept, SelectType::ADD, 0, false, done);
        } else {
            std::vector<EngravingItem*> all = elements;
            const std::vector<EngravingItem*>& selected = selection.elements();
            all.insert(all.end(), selected.begin(), selected.end());
            notationSelect(score, all, SelectType::ADD, 0, false, done);
        }
    }
    out.changed = before.changed(score->selection());
    leve::noteInputSelectionNotify(score);
    s_play = nullptr;
    out.isRange = score->selection().isRange();
    return true;
}

bool leve::selectionMove(Score* score, const std::string& what, bool left, SelectionClick& out)
{
    if (!score) {
        return false;
    }
    out.wasRange = score->selection().isRange();
    const SelectionBefore before(score->selection());
    const EngravingItem* show = nullptr;
    if (what == "chord" || what == "measure") {
        show = moveSelection(score, left, what.c_str());
    } else if (what == "element") {
        show = moveElementSelection(score, left);
    } else if (what == "first" || what == "last") {
        if (EngravingItem* element = what == "first" ? score->firstElement(true) : score->lastElement()) {
            selectItems(score, { element }, SelectType::SINGLE, element->staffIdx());
            show = element;
        }
    } else {
        return false;
    }
    out.changed = before.changed(score->selection());
    leve::noteInputSelectionNotify(score);
    score->setPlayChord(false);
    score->setPlayNote(false);
    s_play = out.play = nullptr;
    out.show = show;
    out.isRange = score->selection().isRange();
    return true;
}

void leve::selectionSelect(Score* score, EngravingItem* element, const EngravingItem* play, SelectionClick& out)
{
    out.wasRange = score->selection().isRange();
    const SelectionBefore before(score->selection());
    selectItems(score, { element }, SelectType::REPLACE);
    out.changed = before.changed(score->selection());
    leve::noteInputSelectionNotify(score);
    //! (PlaybackController::playElements hears only what isPlayable)
    s_play = out.play = play && play->isPlayable() ? play : nullptr;
    out.isRange = score->selection().isRange();
}

leve::SelectionClick leve::selectionDoubleClick(Score* score, const PointF& pos, double width, int modifiers)
{
    SelectionClick out;
    out.wasRange = out.isRange = score->selection().isRange();
    s_play = nullptr;

    //! Item L10c: on the text edited, its word selected (selectText(SelectTextType::Word))
    if (leve::textEditing(score)) {
        leve::editSelectText(score, false);
        out.changed = true;
        return out;
    }

    EngravingItem* hit = hitElement(score, pos, width);
    if (!hit) {
        return out;
    }

    //! Item L10c: a text (or a text frame) edited, the cursor where the double click was (startEditText)
    if (leve::textEditingAllowed(hit)) {
        leve::editStartText(score, hit, pos);
        out.changed = true;
        out.isRange = score->selection().isRange();
        return out;
    }

    //! (the instrument name's and a measure's note input are not in the app yet)
    bool supported = true;
    SelectType selectType = SelectType::REPLACE;
    if (modifiers == Ctrl) {
        selectType = SelectType::ADD;
    } else if (modifiers != 0) {
        supported = false;
    }

    const SelectionBefore before(score->selection());
    if (supported && hit->isNote() && toNote(hit)->chord()) {
        const std::vector<Note*>& notes = toNote(hit)->chord()->notes();
        if (selectType == SelectType::ADD && std::all_of(notes.begin(), notes.end(), [](Note* n) { return n->selected(); })) {
            for (Note* n : notes) {
                n->score()->deselect(n);
            }
        } else {
            doSelect(score, std::vector<EngravingItem*>(notes.begin(), notes.end()), selectType, 0, modifiers == Ctrl);
        }
    } else if (supported && hit->isFretDiagram()) {
        if (Harmony* harmony = toFretDiagram(hit)->harmony()) {
            doSelect(score, { hit, toEngravingItem(harmony) }, selectType, 0, modifiers == Ctrl);
        }
    }
    out.changed = before.changed(score->selection());
    leve::noteInputSelectionNotify(score);
    out.isRange = score->selection().isRange();
    return out;
}

bool leve::selectionLasso(Score* score, const std::vector<LassoPage>& pages, const PointF& startPoint, bool start, bool end,
                          double width, SelectionClick& out)
{
    out.wasRange = score->selection().isRange();
    s_play = nullptr;
    //! NotationViewInputController::mouseMoveEvent: the lasso is for a drag with Shift that started on nothing
    if (start && hitElement(score, startPoint, width)) {
        out.isRange = out.wasRange;
        return false;
    }
    const SelectionBefore before(score->selection());
    //! NotationInteraction::doDragLasso (Score::lassoSelect, with the lasso on each page it covers), and endLasso on
    //! release
    score->select(static_cast<EngravingItem*>(nullptr), SelectType::SINGLE, 0);
    for (const LassoPage& on : pages) {
        if (!on.page) {
            continue;
        }
        const RectF frr(on.rect.normalized());
        std::vector<EngravingItem*> itemsToSelect;
        for (EngravingItem* item : on.page->items(frr)) {
            if (frr.contains(item->pageBoundingRect())) {
                if (!item->isMeasure() && item->selectable()) {
                    itemsToSelect.push_back(item);
                }
            }
        }
        score->select(itemsToSelect, SelectType::ADD, 0);
    }
    if (end) {
        score->lassoSelectEnd();
    }
    out.changed = before.changed(score->selection());
    leve::noteInputSelectionNotify(score);
    out.isRange = score->selection().isRange();
    return true;
}

const EngravingItem* leve::selectionToPlay(const Score* score)
{
    const EngravingItem* wanted = s_play;
    s_play = nullptr;
    if (!score || !wanted) {
        return nullptr;
    }
    for (const EngravingItem* e : score->selection().elements()) {
        if (e == wanted || (e->isNote() && toNote(e)->chord() == wanted)) {
            return wanted;
        }
    }
    return nullptr;
}

std::string leve::selectionInfo(const Score* score)
{
    if (!score) {
        return std::string();
    }
    const Selection& selection = score->selection();
    String info;
    if (selection.isSingle()) {
        info = singleElementAccessibilityInfo(score);
    } else if (selection.isRange()) {
        info = rangeAccessibilityInfo(score);
    } else if (selection.isList()) {
        info = mtrc("notation", "List selection");
    }
    // Simplify whitespace and remove newlines
    return info.simplified().toStdString();
}

RectF leve::selectionShowRect(const Score* score, const EngravingItem* el, int staffIndex)
{
    //! NotationInteraction::showItem: the element's measure, with 3 spaces around it
    if (!score || !el) {
        return RectF();
    }
    const MeasureBase* m = nullptr;
    if (el->isNote()) {
        m = toNote(el)->chord()->measure();
    } else if (el->isRest()) {
        m = toRest(el)->measure();
    } else if (el->isChord()) {
        m = toChord(el)->measure();
    } else if (el->isSegment()) {
        m = toSegment(el)->measure();
    } else if (el->isLyrics()) {
        m = el->findMeasure();
    } else if ((el->isHarmony() || el->isFiguredBass()) && el->parent() && el->parent()->isSegment()) {
        m = toSegment(el->parent())->measure();
    } else if (el->isHarmony() && el->parent() && el->parent()->isFretDiagram() && el->parent()->parent()
               && el->parent()->parent()->isSegment()) {
        m = toSegment(el->parent()->parent())->measure();
    } else if (el->isMeasureBase()) {
        m = toMeasureBase(el);
    } else if (el->isSpannerSegment()) {
        const EngravingItem* se = toSpannerSegment(el)->spanner()->startElement();
        m = se ? se->findMeasure() : nullptr;
    } else if (el->isSpanner()) {
        const EngravingItem* se = toSpanner(el)->startElement();
        m = se ? se->findMeasure() : nullptr;
    } else if (el->isPage()) {
        //! Item L10i2: a page (Find / Go to "p2"), its first system's first measure
        const Page* p = toPage(el);
        const System* s = !p->systems().empty() ? p->systems().front() : nullptr;
        m = s && !s->measures().empty() ? s->measures().front() : nullptr;
    } else {
        const EngravingObject* e = el->parent();
        while (e && !e->isMeasureBase()) {
            e = e->parent();
        }
        if (!e) {
            return RectF();
        }
        m = toMeasureBase(e);
    }
    if (!m || !m->system()) {
        return RectF();
    }
    const double border = score->style().spatium() * 3;
    //! Item L10n2: with a staff, the box of that staff in the system (the Timeline's showItem(measure, staff))
    const System* sys = m->system();
    if (staffIndex >= 0 && static_cast<size_t>(staffIndex) < sys->staves().size()) {
        const RectF stave(sys->canvasBoundingRect().left(), sys->staffCanvasYpage(staffIndex), sys->width(),
                          sys->staff(staffIndex)->bbox().height());
        return m->canvasBoundingRect().intersected(stave).adjusted(-border, -border, border, border);
    }
    return m->canvasBoundingRect().adjusted(-border, -border, border, border);
}

bool leve::selectionTimeline(Score* score, const std::string& what, int modifiers, SelectionClick& out)
{
    if (!score) {
        return false;
    }
    std::istringstream in(what);
    std::string kind;
    in >> kind;
    int a = -1;
    int b = -1;
    in >> a >> b;
    out.wasRange = score->selection().isRange();
    const SelectionBefore before(score->selection());
    s_play = nullptr;
    const auto measureAt = [score](int column) {
        Measure* m = score->firstMeasure();
        for (int i = 0; m && i < column; ++i) {
            m = m->nextMeasure();
        }
        return column >= 0 ? m : nullptr;
    };
    //! (mmRests: a measure under one is selected as it, Timeline::mousePressEvent's "Focus selection of mmRests")
    const auto mmMeasure = [](Measure* m) {
        if (m && m->mmRest()) {
            return m->mmRest();
        }
        if (m && m->mmRestCount() == -1) {
            return m->prevMeasureMM();
        }
        return m;
    };
    bool seek = true;
    if (kind == "none") {
        leve::selectionClear(score);
        seek = false;
    } else if (kind == "measures") {
        //! the Measures row: the measure shown, nothing selected nor sought
        Measure* m = measureAt(a);
        if (!m) {
            return false;
        }
        out.show = m;
        seek = false;
    } else if (kind == "cell") {
        Measure* m = measureAt(a);
        if (!m || b < 0 || static_cast<size_t>(b) >= score->nstaves()) {
            return false;
        }
        //! (a staff that is not shown: nothing)
        if (!score->staff(b)->show()) {
            out.changed = false;
            out.isRange = out.wasRange;
            return true;
        }
        Measure* target = mmMeasure(m);
        SelectionClick selected;
        if (modifiers == 1) {
            if (target) {
                notationSelect(score, { target }, SelectType::RANGE, static_cast<staff_idx_t>(b), false, selected);
            }
        } else if (modifiers == 2) {
            if (score->selection().isNone()) {
                if (target) {
                    notationSelect(score, { target }, SelectType::RANGE, 0, false, selected);
                    notationSelect(score, { target }, SelectType::RANGE, score->nstaves() - 1, false, selected);
                }
            } else {
                leve::selectionClear(score);
            }
        } else if (target) {
            notationSelect(score, { target }, SelectType::SINGLE, static_cast<staff_idx_t>(b), false, selected);
        }
        if (target) {
            out.show = target;
            out.showStaff = b;
        }
    } else if (kind == "lasso") {
        //! Item L10n3: Shift and a drag (Timeline::mouseReleaseEvent's lasso): the measure of `a` on the staff `b` (the
        //! lasso's top left cell) selected, then a range to the measure of `c` on the staff `d` (its bottom right), and
        //! the first shown; the playback not sought
        int c = -1;
        int d = -1;
        in >> c >> d;
        Measure* first = mmMeasure(measureAt(a));
        Measure* last = mmMeasure(measureAt(c));
        if (!first || !last || b < 0 || d < 0 || static_cast<size_t>(std::max(b, d)) >= score->nstaves()) {
            return false;
        }
        leve::selectionClear(score);
        SelectionClick selected;
        notationSelect(score, { first }, SelectType::SINGLE, static_cast<staff_idx_t>(b), false, selected);
        notationSelect(score, { last }, SelectType::RANGE, static_cast<staff_idx_t>(d), false, selected);
        out.show = first;
        out.showStaff = b;
        seek = false;
    } else if (kind == "meta") {
        const std::vector<TimelineMeta> metas = leve::timelineMetas(score);
        if (a < 0 || static_cast<size_t>(a) >= metas.size()) {
            return false;
        }
        const TimelineMeta& meta = metas[a];
        if (!meta.measure) {
            out.changed = false;
            out.isRange = out.wasRange;
            return true;
        }
        //! showItem(currMeasure, 0), and the value's elements selected: a segment's on every track, a key or time
        //! signature's first element of each staff in its measure, else the element (or the measure)
        out.show = meta.measure;
        out.showStaff = 0;
        SelectionClick selected;
        if (meta.segment) {
            std::vector<EngravingItem*> elements;
            for (track_idx_t track = 0; track < score->nstaves() * VOICES; ++track) {
                if (EngravingItem* e = meta.segment->element(track)) {
                    elements.push_back(e);
                }
            }
            if (elements.empty()) {
                leve::selectionClear(score);
            } else {
                notationSelect(score, elements, SelectType::REPLACE, 0, false, selected);
            }
        } else if (meta.element) {
            notationSelect(score, { meta.element }, SelectType::REPLACE, 0, false, selected);
        } else {
            notationSelect(score, { meta.measure }, SelectType::REPLACE, 0, false, selected);
        }
    } else {
        return false;
    }
    //! Timeline::seekSelection: the playback to the selection's earliest element
    const std::vector<EngravingItem*>& elements = score->selection().elements();
    if (seek && !elements.empty()) {
        const EngravingItem* toSeek = elements.front();
        for (const EngravingItem* element : elements) {
            if (element->tick() <= toSeek->tick()) {
                toSeek = element;
            }
        }
        out.seekTick = toSeek->tick().ticks();
    }
    out.changed = before.changed(score->selection());
    out.isRange = score->selection().isRange();
    return true;
}

std::string leve::selectionSave(Score* score)
{
    if (!score) {
        return std::string();
    }
    const Selection& selection = score->selection();
    if (selection.isNone()) {
        return std::string();
    }
    if (selection.isRange()) {
        return "R " + segmentKey(score, selection.startSegment()) + " " + segmentKey(score, selection.endSegment()) + " "
               + std::to_string(selection.staffStart()) + " " + std::to_string(selection.staffEnd());
    }
    std::set<const EngravingItem*> selected(selection.elements().begin(), selection.elements().end());
    std::string out = "L";
    int index = 0;
    //! (item L10i6: an element the scan does not visit, a chord selected by empty-trailing-measure, as "p" and the place
    //! of the first element it visits whose parent it is)
    std::map<const EngravingItem*, int> parents;
    score->scanElements([&](EngravingItem* e) {
        if (selected.erase(e)) {
            out += " " + std::to_string(index);
        } else if (e->parentItem() && selected.count(e->parentItem()) && !parents.count(e->parentItem())) {
            parents[e->parentItem()] = index;
        }
        ++index;
    });
    for (const EngravingItem* e : selected) {
        if (parents.count(e)) {
            out += " p" + std::to_string(parents[e]);
        }
    }
    return out;
}

std::string leve::selectionSegmentKey(const Score* score, const Segment* segment)
{
    return segmentKey(score, segment);
}

Segment* leve::selectionSegmentOf(Score* score, const std::string& key)
{
    return key == "-" ? nullptr : segmentOf(score, key);
}

int leve::selectionElementIndex(Score* score, const EngravingItem* element)
{
    int found = -1;
    int index = 0;
    if (element) {
        score->scanElements([&](EngravingItem* e) {
            if (e == element && found < 0) {
                found = index;
            }
            ++index;
        });
    }
    return found;
}

EngravingItem* leve::selectionElementAt(Score* score, int index)
{
    EngravingItem* found = nullptr;
    int at = 0;
    if (index >= 0) {
        score->scanElements([&](EngravingItem* e) {
            if (at == index) {
                found = e;
            }
            ++at;
        });
    }
    return found;
}

void leve::selectionHear(const EngravingItem* element, SelectionClick& out)
{
    //! (PlaybackController::playElements hears only what isPlayable)
    s_play = out.play = element && element->isPlayable() ? element : nullptr;
}

bool leve::selectionRestore(Score* score, const std::string& saved)
{
    if (!score || saved.size() < 2) {
        return false;
    }
    std::istringstream in(saved.substr(2));
    if (saved[0] == 'R') {
        std::string startKey;
        std::string endKey;
        size_t staffStart = 0;
        size_t staffEnd = 0;
        in >> startKey >> endKey >> staffStart >> staffEnd;
        Segment* start = segmentOf(score, startKey);
        Segment* end = endKey == "-" ? nullptr : segmentOf(score, endKey);
        if (!start || staffEnd <= staffStart || staffEnd > score->nstaves()) {
            return false;
        }
        score->deselectAll();
        Selection& selection = score->selection();
        selection.setRange(start, end, staffStart, staffEnd);
        if (!selection.isRange()) {
            selection.setState(SelState::RANGE);
        }
        selection.updateSelectedElements();
        score->setSelectionChanged(false);
        return true;
    }
    std::set<int> wanted;
    std::set<int> parentOf;
    for (std::string token; in >> token;) {
        (token[0] == 'p' ? parentOf : wanted).insert(std::atoi(token.c_str() + (token[0] == 'p' ? 1 : 0)));
    }
    std::vector<EngravingItem*> elements;
    int index = 0;
    score->scanElements([&](EngravingItem* e) {
        if (wanted.erase(index)) {
            elements.push_back(e);
        }
        if (parentOf.erase(index) && e->parentItem()) {
            elements.push_back(e->parentItem());
        }
        ++index;
    });
    if (elements.empty()) {
        return false;
    }
    score->deselectAll();
    score->select(elements, SelectType::ADD, 0);
    score->setSelectionChanged(false);
    return true;
}
