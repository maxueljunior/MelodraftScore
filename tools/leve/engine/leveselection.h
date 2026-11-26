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

#include <vector>

#include "draw/types/geometry.h"

namespace mu::engraving {
class EngravingItem;
class Score;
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
};

//! The modifiers of a click, as the page sends them
enum ClickModifier {
    Shift = 1,
    Ctrl = 2,
};

//! A left click at `pos` (the score's canvas units), `width` the hit width (NotationViewInputController::hitWidth, in
//! the same units). While the score plays the click only moves the playback (`playing`).
SelectionClick selectionClick(mu::engraving::Score* score, const muse::PointF& pos, double width, int modifiers, bool playing);

//! The same click on `hit` (a measure, by the tools), at the staff `staff`
SelectionClick selectionClickOn(mu::engraving::Score* score, mu::engraving::EngravingItem* hit, size_t staff, int modifiers,
                                const muse::PointF& pos);

//! NotationInteraction::clearSelection. True when there was a selection.
bool selectionClear(mu::engraving::Score* score);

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
};
//! A click, or another look at the selection, which is now a range or not (`isRange`)
void selectionTell(const SelectionClick& click, bool isRange);
//! "Play from selection" before the score's sequence is made: where it starts
void selectionTellSeek(int tick);
SelectionNews selectionTakeNews();

//! The tick of the element the last click hit (NotationSelection::lastElementHit), or -1: "Play from selection" starts
//! there when nothing is selected.
int selectionLastHitTick();
void selectionForget();
}
