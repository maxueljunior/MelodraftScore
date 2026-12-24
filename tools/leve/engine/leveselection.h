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
class Staff;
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
    //! Item L10n2: the staff showItem is given (the Timeline's), -1 for the system's height
    int showStaff = -1;
    //! Item L10i8: the element with a popup clicked again while it was selected alone, not a text: its popup is shown
    //! or hidden (handleLeftClickRelease's togglePopupForItemIfSupports)
    bool togglePopup = false;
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

//! Item L10i: a press of the right button at `pos` (NotationViewInputController::mousePressEvent with Qt::RightButton:
//! the hit element context set, mousePress_considerSelect, which leaves an element already selected and a range that
//! holds it as they are, mousePress_seekSelection, then handleRightClick, which shows the context menu: contextMenuJson)
SelectionClick selectionRightClick(mu::engraving::Score* score, const muse::PointF& pos, double width, int modifiers);

//! Item L10i: what the score's context menu shows (NotationContextMenuModel::loadItems, with the element type of
//! NotationViewInputController::selectionType and its tests), as JSON: {"kind": the list of items (makeItemsByElementType:
//! "measure", "page", "staff-text", "system-text", "timesig", "instrument-name", "harmony", "fret", "instrument-change",
//! "vbox", "hbox", "hairpin", "gradual-tempo", "text" or "element"), "single" (isSingleSelection), "range", "current"
//! (canSelectSimilar: an element hit or selected alone), "editing" (isTextEditingStarted), "editable" (the current
//! element's isEditable), "inFretBox", "linkedFret" (a chord symbol on a fretboard diagram), "fretHarmony" (a diagram with
//! its chord symbol), "snapPrev" and "snapNext" (a hairpin's or a gradual tempo change's snaps, null without them),
//! "drumset" (isDrumsetStaff), "playCount" (a text on a barline), "style": [page, subpage] (EditStyleUtils, [] or one),
//! "at": [page, x, y] where the keyboard opens it (selectionElementPos, on its page, the units multiplied by `scale`;
//! null for none)}
std::string contextMenuJson(mu::engraving::Score* score, double scale);

//! Item L10i: a press of the right button that hits nothing (off the pages): the hit context let go
//! (setHitElementContext with no element), the grip's and the element's editing ended (mousePress_considerGrip, "End
//! editing"); the selection stays.
void selectionPressNothing(mu::engraving::Score* score);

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
//! "select-end-score"), "notation-select-all" and "notation-select-section"; item L10i: "select-similar",
//! "select-similar-staff" and "select-similar-range" (NotationActionController::selectAllSimilarElements, InStaff and
//! InRange). False for another code. (While the score
//! plays, the arrows move the playback instead: the page sends them there.)
bool selectionAction(mu::engraving::Score* score, const std::string& code, SelectionClick& out);

//! Item L10i2: Find / Go to (SearchPopupModel::search, on each change of its text): the selection cleared, then the
//! measure ("12"), the range of measures ("4-8"), the page ("p2") or the rehearsal mark (its text's start, "r" before
//! it or not) selected, a measure on the staff of the input state, and shown. True when the text found something.
bool selectionFind(mu::engraving::Score* score, const std::string& text, SelectionClick& out);

//! Item L26g (writing notes by voice): the note input taken to another place, with its length and the rest of its state as they
//! are, and no note put there: "<track> <tick>", "<track> m<measure>" (its start; the first is 1), or "at <page> <x> <y>",
//! where a click would put one, in the units of leve_page_json. What is there is selected and shown. False out of note
//! input, or when the score has no such place (nothing changes then).
bool selectionInputGo(mu::engraving::Score* score, const std::string& to, SelectionClick& out);

//! Item L10i4: the Selection filter panel of the score (SelectionFilterPanel: VoicesSelectionFilterModel,
//! NotesInChordSelectionFilterModel and ElementsSelectionFilterModel over Score::selectionFilter), as JSON:
//! {"voices": [4 on/off], "chords": null, or for a range with chords of several notes {"rows": [8 [shown, on]], from
//! the top note to the bottom one, "single": "Include single notes"}, "elements": [21 on/off, "All" first], "mixed": "All"
//! indeterminate, "all" and "none": what disables Select all and Clear all}
std::string selectionFilterJson(mu::engraving::Score* score);
//! Item L10i4: a button of the panel, as its model's setData (NotationSelectionFilter::setSelectionTypeFiltered: a range
//! selects again what the filter lets it): "voice <0-3> <0|1>", "chord <row 0-7> <0|1>", "single <0|1>", "element <row
//! 0-20> <0|1>" (row 0 "All"), "clear" and "all" (Clear all and Select all). False for another `what`.
bool selectionFilterSet(mu::engraving::Score* score, const std::string& what, SelectionClick& out);
//! Item L10i4: the score's filter as text ("" when it lets everything be selected, as a score just opened), and set
//! back from it, for the score opened anew (the desktop keeps it with the score while it is open; it is not saved)
std::string selectionFilterSave(const mu::engraving::Score* score);
void selectionFilterRestore(mu::engraving::Score* score, const std::string& saved);

//! Item L10i5: Select > More… (NotationActionController::openSelectionMoreOptions): what its dialog shows of the
//! context item (NotationInteraction::contextItem: the element selected alone, or else the one the last press hit), as
//! JSON, or "null" without one. A note opens SelectNoteDialog: {"note": true, "notehead", "pitch", "string", "type",
//! "durationType" (the duration's name, which the page puts in "%1 note"), "duration", "name", "single"}; another element
//! SelectDialog: {"note": false, "type", "subtype", "hasSubtype" (sameSubtype enabled), "sameSubtype" (checked at
//! first), "rest" (sameDuration enabled), "single"}; "single" unchecks and disables "In selection". The texts are the
//! engine's (in the app's language under the status bar's translations).
std::string selectDialogJson(mu::engraving::Score* score);
//! Item L10i5: the dialog's OK (SelectDialog::apply, SelectNoteDialog::apply): "<replace|add|subtract> <flag>...", the
//! boxes checked: "subtype", "staff", "voice", "selection", "duration", "system", "beat", "measure", and the note's
//! "notehead", "pitch", "string", "type", "notetype" (Same note type) ("duration" is its Same duration). False without a
//! context item or for another mode.
bool selectDialogApply(mu::engraving::Score* score, const std::string& what, SelectionClick& out);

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
//! in canvas units (empty when it has none). Item L10n2: with `staffIndex`, only that staff's part of it.
muse::RectF selectionShowRect(const mu::engraving::Score* score, const mu::engraving::EngravingItem* el, int staffIndex = -1);

//! Item L10n2: a press on View > Timeline (Timeline::mousePressEvent with the left button): `what` "cell <column>
//! <staff>" (a measure of a staff), "meta <index>" (a value of leve::timelineMetas), "measures <column>" (the Measures
//! row, which only shows the measure) or "none" (off the grid: the selection cleared); `modifiers` 1 Shift, 2 Ctrl
//! (alone). The selection, showItem and seekSelection as it does them. Item L10n3: "lasso <column> <staff> <column>
//! <staff>", a Shift and drag's lasso from its top left cell to its bottom right one (Timeline::mouseReleaseEvent).
//! False for a `what` it does not know.
bool selectionTimeline(mu::engraving::Score* score, const std::string& what, int modifiers, SelectionClick& out);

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

//! Item L10i9: the whole hitElementContext (the element and the staff the last press hit), when both are still of
//! `score` (CustomizeKitDialog::initDrumsetAndKey's hitContextValid), or null (and `staff` null)
mu::engraving::EngravingItem* hitElementContext(mu::engraving::Score* score, const mu::engraving::Staff** staff);

//! Item L10g4: NotationInteraction::elementsAt: the elements of the page at `p` (a point of the canvas), with the one in
//! front last (elementIsLess); none between the pages
std::vector<mu::engraving::EngravingItem*> elementsAt(const mu::engraving::Score* score, const muse::PointF& p);
std::string hitContextSave(const mu::engraving::Score* score);
void hitContextRestore(const mu::engraving::Score* score, const std::string& saved);

void selectionForget();
}
