/*
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * The selection in the score (item L5j). See leveselection.h.
 */
#include "leveselection.h"

#include <algorithm>
#include <set>

#include "engraving/dom/engravingitem.h"
#include "engraving/dom/measure.h"
#include "engraving/dom/note.h"
#include "engraving/dom/notedot.h"
#include "engraving/dom/page.h"
#include "engraving/dom/score.h"
#include "engraving/dom/segment.h"
#include "engraving/dom/select.h"
#include "engraving/dom/soundflag.h"
#include "engraving/dom/staff.h"
#include "engraving/dom/stafflines.h"
#include "engraving/dom/system.h"

using namespace muse;
using namespace mu::engraving;

namespace {
//! NotationSelection::onElementHit, as a tick
int s_lastHitTick = -1;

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

//! NotationInteraction::doSelect, without editing (and its Ctrl+click, as the modifier it reads from the keyboard)
void doSelect(Score* score, const std::vector<EngravingItem*>& elements, SelectType type, staff_idx_t staffIndex, bool ctrl)
{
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
    score->setSelectionChanged(false);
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

    if (playing) {
        //! playbackController()->seekElement(hitElement)
        SelectionClick out;
        out.wasRange = out.isRange = score->selection().isRange();
        out.seekTick = hit ? hit->tick().ticks() : -1;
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
            out.isRange = score->selection().isRange();
            return out;
        }
    }

    return selectionClickOn(score, hit, hitStaff, modifiers, pos);
}

leve::SelectionClick leve::selectionClickOn(Score* score, EngravingItem* hit, size_t hitStaff, int modifiers, const PointF& pos)
{
    SelectionClick out;
    out.wasRange = score->selection().isRange();
    const bool ctrl = modifiers & Ctrl;
    const bool shift = modifiers & Shift;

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

    //! mousePress_seekSelection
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

    //! mouseReleaseEvent, the click ending where it started: with neither Ctrl nor Shift alone, a click on nothing
    //! clears the selection; then handleLeftClickRelease (no modifier): the selection made on release
    if (modifiers != Ctrl && modifiers != Shift && !hit) {
        if (!score->selection().isNone()) {
            score->deselectAll();
            out.changed = true;
        }
    }
    if (modifiers == 0 && hit && shouldSelectOnRelease) {
        notationSelect(score, { hit }, SelectType::SINGLE, hitStaff, false, out);
    }

    out.isRange = score->selection().isRange();
    return out;
}

bool leve::selectionClear(Score* score)
{
    if (!score || score->selection().isNone()) {
        return false;
    }
    score->deselectAll();
    score->setSelectionChanged(false);
    return true;
}

int leve::selectionLastHitTick()
{
    return s_lastHitTick;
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
    s_news = SelectionNews();
    s_toldRange = false;
}
