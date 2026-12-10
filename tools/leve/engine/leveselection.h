/*
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * The selection in the score (item L5j): a click on the page selects what it hits, as the desktop app does. What in
 * the desktop lives in modules that need Qt is written here, each function naming the one it follows:
 * NotationInteraction (hitElement, hitElements, hitMeasure, elementIsLess, select, clearSelection),
 * NotationViewInputController (mousePressEvent and mouseReleaseEvent for the left button, without dragging nor
 * editing: mousePress_considerSelect, mousePress_seekSelection, cycleOverlappingHitElements, handleLeftClickRelease)
 * and NotationSelectionRange with ScoreRangeUtilities (the range's area). The selecting itself is the engraving's own
 * (Score::select).
 */
#pragma once

#include <string>
#include <vector>

#include "draw/types/geometry.h"

namespace mu::engraving {
class EngravingItem;
class Page;
class Score;
class Segment;
}

namespace leve {
//! What a click changed, for the playback (PlaybackController::onSelectionChanged and seekElement) and the page.
struct SelectionClick {
    //! The selection changed (NotationInteraction::selectionChanged notified)
    bool changed = false;
    //! The selection was a range before the click, and is one after
    bool wasRange = false;
    bool isRange = false;
    //! Where the playback goes (PlaybackController::seekElement, seekRangeSelection): a raw tick, or -1 for nowhere
    int seekTick = -1;
    //! Item L5j2: NotationActionController::seekSelectedElement, which does not seek while the loop is on
    bool seekUnlessLoop = false;
    //! Item L5j2: the element to hear (PlaybackController::playElements), or null; kept for selectionToPlay
    const mu::engraving::EngravingItem* play = nullptr;
    //! Item L5j2: the element the view is to show (NotationInteraction::showItem), or null
    const mu::engraving::EngravingItem* show = nullptr;
};

//! The modifiers of a click, as the page sends them
enum ClickModifier {
    Shift = 1,
    Ctrl = 2,
};

//! A left click at `pos` (the score's canvas units), `width` the hit width (NotationViewInputController::hitWidth, in
//! the same units). While the score plays the click only moves the playback (`playing`).
SelectionClick selectionClick(mu::engraving::Score* score, const muse::PointF& pos, double width, int modifiers, bool playing);

//! Item L10g8: NotationInteraction::isOutgoingDragElementAllowed: whether a Ctrl+Shift drag may take the element out
//! of the score (to a palette, or as a copy to another place of it)
bool outgoingDragAllowed(const mu::engraving::EngravingItem* element);

//! Item L10g8: a press with Ctrl+Shift at `pos` (mousePress_considerDragOutgoingElement): true when the element hit may
//! be dragged out, which is then selected alone; else nothing changes
bool selectionOutgoingPress(mu::engraving::Score* score, const muse::PointF& pos, double width, SelectionClick& out);

//! The same click on `hit` (a measure, by the tools), at the staff `staff`
SelectionClick selectionClickOn(mu::engraving::Score* score, mu::engraving::EngravingItem* hit, size_t staff, int modifiers,
                                const muse::PointF& pos);

//! NotationInteraction::clearSelection. True when there was a selection.
bool selectionClear(mu::engraving::Score* score);

//! Item L5j2: a selection action of NotationActionController by its code, as the keyboard runs it: the arrows
//! ("notation-move-right", "-left" and their "-quickly", "up-chord", "down-chord", "top-chord", "bottom-chord",
//! "first-element", "last-element", "next-element", "prev-element", "next-segment-element", "prev-segment-element"),
//! the range made longer ("select-next-chord", "select-prev-chord", "select-next-measure", "select-prev-measure",
//! "select-staff-above", "select-staff-below", "select-begin-line", "select-end-line", "select-begin-score",
//! "select-end-score"), "notation-select-all" and "notation-select-section". False for another code. (While the score
//! plays, the arrows move the playback instead: the page sends them there.)
bool selectionAction(mu::engraving::Score* score, const std::string& code, SelectionClick& out);

//! Item L3f: NotationInteraction's moves as the Braille panel calls them (NotationBraille::setKeys), without an action's
//! seek nor sound: moveSelection by "chord" or "measure" (Score::move) and by "element" (moveElementSelection), and
//! "first" and "last" (selectFirstElement(), frames too, and selectLastElement). False for another `what`.
bool selectionMove(mu::engraving::Score* score, const std::string& what, bool left, SelectionClick& out);

//! Item L3f: NotationInteraction::select({ element }), as the Braille panel selects what its cursor is on, with `play`
//! the element to hear (or null)
void selectionSelect(mu::engraving::Score* score, mu::engraving::EngravingItem* element, const mu::engraving::EngravingItem* play,
                     SelectionClick& out);

//! Item L5j2: a double click at `pos` (NotationViewInputController::mouseDoubleClickEvent, without text editing nor
//! note input): on a note its whole chord, on a fret diagram it with its chord symbol.
SelectionClick selectionDoubleClick(mu::engraving::Score* score, const muse::PointF& pos, double width, int modifiers);

//! The lasso on one page, in the page's own units (Page::items)
struct LassoPage {
    mu::engraving::Page* page = nullptr;
    muse::RectF rect;
};

//! Item L5j2: Shift and a drag that started on nothing (NotationInteraction::doDragLasso and endLasso): the elements
//! wholly inside the lasso, then with `end` a range when they hold notes or rests (Score::lassoSelectEnd). Item L5j3:
//! the lasso goes from one page to another, as Score::lassoSelect takes one rectangle of the canvas to each page it
//! covers; the view lays the pages out its own way, so `pages` gives it on each page (in the score's page order).
//! With `start`, the drag's first step: false (nothing done) when `startPoint` (canvas units) hits an element, which
//! the desktop would drag instead.
bool selectionLasso(mu::engraving::Score* score, const std::vector<LassoPage>& pages, const muse::PointF& startPoint, bool start,
                    bool end, double width, SelectionClick& out);

//! Item L5j2: what NotationInteraction::showItem asks the view to show for `el`: its measure with 3 spaces around it,
//! in canvas units (empty when it has none)
muse::RectF selectionShowRect(const mu::engraving::Score* score, const mu::engraving::EngravingItem* el);

//! Item L5j2: the element the last click or action is to make heard, while it is still selected; null otherwise.
const mu::engraving::EngravingItem* selectionToPlay(const mu::engraving::Score* score);

//! Item L5j2: the status bar's text for the selection (NotationAccessibility::updateAccessibilityInfo), in the
//! language of the engine's translator: empty without a selection.
std::string selectionInfo(const mu::engraving::Score* score);

//! Item L5j2: the selection as text, to be put back when the score opens again the same way (selectionRestore): a
//! range by its segments and staves, a list by the elements' places in the score (Score::scanElements).
std::string selectionSave(mu::engraving::Score* score);
bool selectionRestore(mu::engraving::Score* score, const std::string& saved);

//! Item L3f2: as selectionSave keeps the selection, a segment as text (by its measure's place and its place in it, "-"
//! for none; item L7n: an enabled one among the enabled segments, "e", as Score::scanElements skips the disabled
//! ones) and an element by
//! its place among the score's elements (Score::scanElements, -1 for none), to be found again in the score opened anew
//! the same way
std::string selectionSegmentKey(const mu::engraving::Score* score, const mu::engraving::Segment* segment);
mu::engraving::Segment* selectionSegmentOf(mu::engraving::Score* score, const std::string& key);
int selectionElementIndex(mu::engraving::Score* score, const mu::engraving::EngravingItem* element);
mu::engraving::EngravingItem* selectionElementAt(mu::engraving::Score* score, int index);

//! Item L3f2: `element` is to be heard (PlaybackController::playElements), as a click's (`out.play`, selectionToPlay)
void selectionHear(const mu::engraving::EngravingItem* element, SelectionClick& out);

//! NotationSelectionRange::boundingArea: the range's rectangles, in the score's canvas units (empty without a range)
std::vector<muse::RectF> selectionRangeArea(const mu::engraving::Score* score);

//! What the playback has not heard of yet: the selection became a range or stopped being one
//! (PlaybackController::onSelectionChanged), and where a click sent the playback. The playback code is downloaded only
//! at the first Play, so a click before keeps it here; the playback takes it when it can (playbackSelectionChanged,
//! and when it makes the score's sequence).
struct SelectionNews {
    bool any = false;
    bool wasRange = false;
    bool isRange = false;
    int seekTick = -1;
    //! Item L5j2: the seek is an action's (seekSelectedElement): not while the loop is on
    bool seekUnlessLoop = false;
};
//! A click, or another look at the selection, which is now a range or not (`isRange`)
void selectionTell(const SelectionClick& click, bool isRange);
//! "Play from selection" before the score's sequence is made: where it starts
void selectionTellSeek(int tick);
SelectionNews selectionTakeNews();

//! The tick of the element the last click hit (NotationSelection::lastElementHit), or -1: "Play from selection" starts
//! there when nothing is selected.
int selectionLastHitTick();

//! Item L10b: the element NotationInteraction::hitElementContext keeps (the one the last click hit), when it is a measure
//! or a frame of `score` (what NotationInteraction::contextItem gives Add > Image without a single element selected), or
//! null. Kept for an action done again as its place among the score's measures and frames ("" for none).
mu::engraving::EngravingItem* hitContext(const mu::engraving::Score* score);

//! Item L10g4: NotationInteraction::elementsAt: the elements of the page at `p` (a point of the canvas), with the one in
//! front last (elementIsLess); none between the pages
std::vector<mu::engraving::EngravingItem*> elementsAt(const mu::engraving::Score* score, const muse::PointF& p);
std::string hitContextSave(const mu::engraving::Score* score);
void hitContextRestore(const mu::engraving::Score* score, const std::string& saved);

void selectionForget();
}
