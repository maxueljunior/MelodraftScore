/*
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * The actions that write the score (item L9a), by MuseScore's codes, as NotationActionController (src/notationscene/
 * internal/notationactioncontroller.cpp) does each one: the function its init registers for the code (registerAction)
 * and the condition that enables it (canReceiveAction and its isEnabled). The note input itself is levenoteinput.cpp's
 * (NotationNoteInput and NotationInteraction), and the selection's moves leveselection.cpp's. The code that only the
 * actions run goes in the engine's part "edit" (split-engine.mjs), downloaded at the first action.
 *
 * Here: "note-input" (the pencil), "note-input-by-note-name" (N), "action://notation/cancel" (Esc), the durations
 * ("pad-note-1" to "pad-note-1024", "note-breve", "note-longa") and dots ("pad-dot" to "pad-dot4"), the letters
 * ("note-a" to "note-g"), "action://notation/delete", and the selection's moves (leve::selectionAction, as
 * "notation-move-left"). Item L9d: the rests ("rest", the 0, and "pad-rest", the toolbar's), the accidentals ("flat2",
 * "flat", "nat", "sharp", "sharp2"), the pitch ("pitch-up", "pitch-down", "pitch-up-octave", "pitch-down-octave"), the
 * notes added to the chord ("chord-a" to "chord-g") and the voices ("voice-1" to "voice-4"). Item L9e: the tie ("tie",
 * T), the slur ("add-slur", S: in note input it follows the notes entered next) and the duration doubled and halved
 * ("double-duration", W, and "half-duration", Q). Item L9f: the tuplets ("duplet" to "nonuplet", Ctrl+2 to Ctrl+9: in
 * note input at the input position, otherwise on each chord or rest selected). Item L9g: copy, cut and paste
 * ("action://notation/copy", "cut" and "paste"), with MuseScore's clipboard kept by the page's worker (ActionOut's
 * clipboard, and the paste's `args`). Item L9h: the click of the note input ("put-note", with Shift replacing the
 * chord and with Ctrl inserting, and "remove-note", the right button) and the shadow note that follows the mouse.
 * Item L9r6: the arrows on a lyric (Up and Down, its verse), a text or an articulation (nudged): "pitch-up" and the
 * others, and "notation-move-left" and "-right" (with "-quickly") on a text.
 * Item L9r12: the editing of an element by its grips (NotationInteraction's m_editData: startEditElement, startEditGrip,
 * endEditElement, editElement and handleKeyPress, nudgeAnchors, and the drag of a grip, startDrag, drag and endDrag), as
 * S on a note, a tie through a jump and the selection of a slur, a line and the others that need it start it
 * (needStartEditingAfterSelecting). The view's events have codes of their own here, which MuseScore's dispatcher has not
 * (the desktop's view calls the interaction): "edit-key" (a key while editing: NotationViewInputController::keyPressEvent),
 * "edit-grip" (a press on a grip: mousePress_considerGrip) and "edit-drag" (a grip dragged).
 * Item L5r2: a MIDI keyboard's keys (NotationMidiInput), with codes of their own too: "midi-input" (one 20 ms batch of
 * its messages: args "flags messages", see leveedit.cpp's midiInput) and "midi-realtime-advance" (the real-time advance
 * of the page's clocks: args "allowRests writtenPitch").
 * Item L10b: Add > Measures ("insert-measure", "append-measure", and "insert-measures", "insert-measures-after-selection",
 * "insert-measures-at-start-of-score" and "append-measures" with the count in `args`, or without it the dialog that asks
 * for it: ActionOut's dialog "selectmeasurescount"), Add > Frames ("insert-" and "append-" "hbox", "vbox", "textframe" and
 * "fretframe"), Tools > Measures ("split-measure", "join-measures"), "time-delete", "del-empty-measures" and Add > Image
 * ("add-image": without `args` the dialog "addimage", the file to choose; with them "<name>\n<base64 of its bytes>").
 * Item L10c: Add > Text ("title-text" and the others of leveedit.cpp's textStyleOf, "add-dynamic"), "edit-element"
 * and "edit-text" (args "" or "page x y"), and the text edited by the view's events, with codes of their own: "text-key",
 * "text-input", "text-preedit", "text-click" and "text-select" (see leveedit.cpp); Esc, copy, cut, paste and delete do
 * the text's part of theirs while a text is edited.
 * Undo and Redo are the engine's (main.cpp, leve_action), which keeps the score's parts.
 */
#pragma once

#include <istream>
#include <memory>
#include <string>
#include <utility>
#include <vector>

#include "draw/types/geometry.h"

#include "leveselection.h"

namespace mu::engraving {
class Drumset;
class EditData;
class EngravingItem;
class Instrument;
class InstrumentTemplate;
class Note;
class Part;
class Score;
class ShadowNote;
class StringData;
}
namespace muse::draw {
class Painter;
}

namespace leve {
//! What an action did besides the score: the selection's news for the page and the playback (the element shown,
//! NotationInteraction::showItem; the one heard and where the playback goes, seekAndPlaySelectedElement), and what
//! the desktop tells the screen reader (AccessibilityController::announce), as MuseScore's English text
struct ActionOut {
    SelectionClick click;
    std::string announce;
    //! Item L9f: the error the desktop shows in a dialog of its own (interactive()->error, not an MsError), by its
    //! English title ("Cannot create tuplet"); "" for none
    std::string error;
    //! Item L9f2: the dialog the desktop opens (interactive()->open) and what the page needs to fill it: "othertupletdialog
    //! <number> <bracket>" (musescore://notation/othertupletdialog; TupletDialog::defaultToStyleSettings, the style's
    //! tupletNumberType and tupletBracketType as the enums' values); "" for none
    std::string dialog;
    //! Item L9g: whether the action put the selection on MuseScore's clipboard (copySelection), and what it put there:
    //! the MIME type (Selection::mimeType), a line break, and the data (Selection::mimeData), as "action://notation/paste"
    //! takes it back in `args`
    bool copied = false;
    std::string clipboard;
    //! Item L10c: a copy of the text edited (NotationInteraction::copySelection while a text is edited), whose plain
    //! text (TextEditData::selectedPlainText) goes on the system clipboard too, as QMimeData::setText
    bool textCopied = false;
    std::string plainText;
    //! Item L10e: the text that goes on the system clipboard alone (QClipboard::setText): Copy lyrics to clipboard's
    //! (NotationInteraction::copyLyrics), and the rest of a text pasted into a lyric, for the next paste
    //! (pasteIntoTextEdit)
    bool systemTextSet = false;
    std::string systemText;
    //! Item L9r8: the input state's notes are to be heard (PlaybackController::playNotes with the input's notes, staff
    //! and segment, as NotationActionController::handleNoteAction and moveInputNotes do by duration with "Play when
    //! setting pitch" on: the page's setting)
    bool playInput = false;
    //! Item L9r8: the metronome's click at this raw tick (NotationMidiInput::doRealtimeAdvance: PlaybackController::
    //! playMetronome, with the metronome on for 500 ms by the pedal: enableMetronome), or -1
    int metronomeTick = -1;
    //! Item L9r11: the action changed the score outside the undo stack (Edit strings' OK: the desktop's ChangeStringData
    //! with no command open), so the page keeps it to be done again though the undo stack did not move
    bool outsideStack = false;
    //! Item L10m: the action changed what the notation shows (View > Show: NotationInteraction::setScoreConfig, whose
    //! command leaves nothing to undo and the score as saved or not), so the page keeps it to be done again
    bool kept = false;
};

//! Item L9r11: what Edit strings starts from (EditStringData's strings and frets): the instrument of the string tunings
//! selected, as {"frets", "strings": [[pitch, open (1 or 0), startFret, useFlat (1 or 0)], …] from the lowest string},
//! or "null" without one
std::string editStringsJson(const mu::engraving::Score* score);

//! Item L10h5: the strings and frets that the args of "edit-strings" say; false for args that are not the dialog's
bool stringDataFrom(const std::string& args, mu::engraving::StringData& data);

//! Item L9r10 (moved here by L9r17): the Percussion panel's grid for the note input's drumset (NoteInputState::
//! drumset), as PercussionPanelPadListModel::load and removeEmptyRows make it: `drumset` the drumset with the places load
//! gave the drums without one, and `pads` the pitch at each place, row by row (-1 for an empty pad). False without a
//! drumset.
bool percussionPads(const mu::engraving::Score* score, mu::engraving::Drumset& drumset, std::vector<int>& pads);

//! Item L9r21: Customize kit's drumsets while its dialog is open: kitKeep the one it started from (m_originDrumset; and
//! no Load… yet), kitKeepLoaded the one Load… read (m_editedDrumset after it). Item L10i9: kitKeep also keeps the
//! dialog's m_instrumentKey (`part` of `score`, at the tick `ticks`), which kitInstrument gives back.
void kitKeep(const mu::engraving::Drumset& origin, const mu::engraving::Score* score, const mu::engraving::Part* part, int ticks);
void kitKeepLoaded(const mu::engraving::Drumset& loaded);

//! Item L10i9: the instrument of Customize kit's m_instrumentKey (and its part in `part`, when given), while that part
//! is still `score`'s and the instrument has a drumset; null otherwise. The dialog's changes and Save as… are on it.
mu::engraving::Instrument* kitInstrument(const mu::engraving::Score* score, mu::engraving::Part** part);

//! Items L9r18 and L9r21: Customize kit's m_editedDrumset (or m_originDrumset) from `args`: a first line "kit" (on the
//! drumset now of kitInstrument), "kit origin" (on m_originDrumset, kitKeep's) or "kit loaded" (on the one Load… read,
//! kitKeepLoaded's), then the dialog's fields of each drum it changed, a line each:
//! "pitch\thead\tline\tvoice\tstem\tshortcut\tnoteheads\tname" (head: the group's XML tag, "" for none, "custom" for its
//! own noteheads; noteheads: the SMuFL names of the drum's whole, half, quarter and double whole noteheads, by spaces).
//! The rest (variants and places) is the base's. False for args that are not these, or without the instrument.
bool kitDrumset(const mu::engraving::Score* score, const std::string& args, mu::engraving::Drumset& out);

//! Item L10g7: the repository's instrument template of the id `id` (as the Instruments dialog gives it), the
//! instruments loaded first; null for none. In main.cpp.
const mu::engraving::InstrumentTemplate* instrumentTemplate(const std::string& id);

//! Item L5r2: the notes the last "midi-input" entered, each with its key's velocity, in order (for leve_play_midi_input)
const std::vector<std::pair<mu::engraving::Note*, int> >& midiNotesEntered();

//! Whether `code` is one of the actions here (Undo and Redo too)
bool actionKnown(const std::string& code);

//! Whether the action may change the score, so that what it reads besides the score is kept before it (leve_action's
//! "saved")
bool actionMayEdit(const std::string& code);

//! NotationActionController::canReceiveAction for `code`: Undo and Redo when the undo stack has something to undo or
//! redo, the others when the score has instruments (MasterNotation::hasParts) and their condition holds. The desktop's
//! conditions on the focus (startNoteInputAllowed: the score or the Braille panel focused, or a note input button) are
//! the page's: here only what the engine knows (no element is being edited in the app).
bool actionEnabled(mu::engraving::Score* score, const std::string& code);

//! The action `code` on the notation `score` (with `args`: for "action://notation/paste" the clipboard, as ActionOut's
//! clipboard gave it, "" for an empty one; item L9h: for "put-note" and "remove-note" the click, "page x y" in the
//! units of leve_page_json, then for "put-note" "replace insert", 1 or 0; none for the others), when it is one of here
//! but Undo and Redo, and enabled. False otherwise.
bool action(mu::engraving::Score* score, const std::string& code, const std::string& args, ActionOut& out);

//! Item L9h: NotationInteraction::showShadowNoteForPosition: the score's shadow note (Score::shadowNote) for the note
//! input at `pos`, a point of the canvas, as the mouse moves over the score (NotationViewInputController::
//! hoverMoveEvent): where the note would go, its line, the input's duration, accidental and articulations, in the
//! voice's highlight color, laid out. False, and hidden, where there is no place for a note.
bool shadowNoteShow(mu::engraving::Score* score, const muse::PointF& pos);

//! Item L9k2: NotationInteraction::showShadowNoteForMidiPitch: the score's shadow note for the MIDI pitch `pitch` at the
//! note input's segment and staff, as the mouse passes over a key of the piano keyboard (PianoKeyboardController::
//! setHoveredKey): the pitch's line by the staff's clef, the input's duration, accidental and articulations. False, and
//! hidden, without an input segment or on a drum or tablature staff ("not yet compatible", as there).
bool shadowNoteShowForMidiPitch(mu::engraving::Score* score, int pitch);

//! Item L9r8: NotationInteraction::drawInputPreview, which NotationInteraction::paint draws while the note input is by
//! duration (shouldDrawInputPreview): a shadow note for each note of the input state (previewNotes: on the input
//! segment, the input note's line, the accidental it would get; a rest for a rest), laid out and moved aside as
//! drawInputPreview moves them, in the order it draws them. Empty when there is none. The caller deletes them.
std::vector<mu::engraving::ShadowNote*> inputPreviewNotes(mu::engraving::Score* score);

//! Item L9r14: NotationRuler::paint, which AbstractNotationPaintView::paint draws instead of the note input cursor while
//! the note input is by duration and Preferences > Note input > "Input by duration cursor" is "Above staff"
//! (useNoteInputCursorInInputByDuration off, the default): over the input's measure, 2 spatium above its staff, a mark
//! for each beat and half beat of the time signature (MainBeat and Subdivision) and the DURATION_CURSOR icon at the
//! input's place (CurrentPosition), in the input voice's selection color, painted with `painter` in the canvas's
//! coordinates. Gives the rectangle painted (in the canvas's coordinates), empty when nothing was painted.
muse::RectF paintInputRuler(const mu::engraving::Score* score, muse::draw::Painter& painter);

//! Item L10g4: what the desktop draws while a palette's cell is dragged over the score with the pointer at `pos` (a point
//! of the canvas), after updateDropSingle with the cell `source` ("cell P C", "master P C", "sym <name>" or "char
//! <hex>", as "palette-drop" takes it) and the keys `keys` (1 Shift, 2 Ctrl): the drop rectangle (drawDrop, in
//! dropRectColor), the drop target in the highlight color (EngravingItem::curColor's DROP_TARGET) and the anchor lines
//! (drawAnchorLines), painted with `painter` in the canvas's coordinates; `pixel` is a pixel of the screen in the
//! canvas's units. Nothing of the score changes. Gives whether the drop would be taken there, and `area`, the rectangle
//! painted (empty for nothing).
bool paletteDropPaint(mu::engraving::Score* score, const std::string& source, const muse::PointF& pos, int keys, double pixel,
                      muse::draw::Painter& painter, muse::RectF& area);

//! Item L10g8: the element of a cell or of the score as "palette-drop" reads it from `in` ("cell P C", "master P C",
//! "editor P C", "symbols P C", "msym …", "sym …", "char …", or "score": the element dragged out of `score` with
//! Ctrl+Shift); `owned` keeps one made here. Null for none.
mu::engraving::EngravingItem* paletteSourceElement(mu::engraving::Score* score, std::istream& in,
                                                   std::unique_ptr<mu::engraving::EngravingItem>& owned);

//! Item L9r12: whether an element of `score` is being edited (NotationInteraction::isEditingElement), and by a grip
//! (isGripEditStarted). The element edited is always the one selected: once it is not (another selection, or it went
//! with an undo or a layout), the editing is over.
bool editing(const mu::engraving::Score* score);
bool editGripStarted(const mu::engraving::Score* score);

//! Item L10f: how many times the end of an editing moved the undo stack. A text left empty takes its command away, and the
//! action that ended it may add another: the stack's place is then as it was, but the score is not
size_t editEndings();

//! Item L9r12: NotationInteraction::startEditElement (by its default grip for an element with grips), endEditElement
//! and endEditGrip (a click on the element edited, not on a grip: the editing goes on without a grip)
void editStart(mu::engraving::Score* score, mu::engraving::EngravingItem* element);
void editEnd(mu::engraving::Score* score);
//! Item L10h5: NotationInteraction::moveSelectionAvailable(EngravingItem): not while an element without grips is edited
//! (a laissez vibrer stays selected)
bool editMoveAvailable(mu::engraving::Score* score);
void editEndGrip(mu::engraving::Score* score);

//! Item L9r12: what the desktop does after selecting `element` alone by a click or by Alt and an arrow (handleLeftClick,
//! moveElementSelection): it starts editing it when it is one that asks for it (needStartEditingAfterSelecting)
void editAfterSelecting(mu::engraving::Score* score, mu::engraving::EngravingItem* element);

//! Item L9r12: the grips NotationInteraction::drawGripPoints draws for the element edited, as JSON in the units of
//! leve_page_json on its page: {"page", "points": [[x, y], …] (its gripsPositions), "cur": the current grip or -1,
//! "slur": the grips are a slur's or a tie's (EditModeRenderer draws the line through them), "lines": [[x1, y1, x2,
//! y2], …] (the anchor lines, updateGripAnchorLines)}; "null" when no element with grips is edited.
std::string editGripsJson(mu::engraving::Score* score);

//! Item L9r12: the editing as leve_action keeps it before an action ("G <grip>\n", -1 for none, or "" when nothing is
//! edited), and put back on the element selected in the score opened anew the same way ("" ends any editing)
void editSave(const mu::engraving::Score* score, std::string& state);
void editRestore(mu::engraving::Score* score, const std::string& grip);

//! Item L10c: whether a text of `score` is being edited (NotationInteraction::isTextEditingStarted), and whether an
//! element is one whose text the desktop edits (textEditingAllowed: an editable text or text frame)
bool textEditing(const mu::engraving::Score* score);
bool textEditingAllowed(const mu::engraving::EngravingItem* element);

//! Item L10c: NotationInteraction::startEditText(element, pos) (the cursor at `pos`, a point of the canvas; a null
//! point keeps it), changeTextCursorPosition and selectText (a word, or all), on the text edited
void editStartText(mu::engraving::Score* score, mu::engraving::EngravingItem* element, const muse::PointF& pos);
void editTextClick(mu::engraving::Score* score, const muse::PointF& pos);
void editSelectText(mu::engraving::Score* score, bool all);

//! Item L10c: the edit data Undo and Redo take while a text is edited (m_undoStack->undo(&m_editData)), or null
mu::engraving::EditData* textEditData(const mu::engraving::Score* score);

//! Item L10c: what EditModeRenderer::drawTextBase draws for the text edited, as JSON in the units of leve_page_json on
//! its page: {"page", "box": the text's rectangle, "frame": the frame (a spatium around it), "cursor": [x, y, w, h] or
//! null with a selection, "selection": [[x, y, w, h], ...] (a rectangle a line), "color": the cursor's,
//! "selectionColor", "frameColor", "harmony", "lyrics"}; "null" when no text is edited
std::string editTextJson(mu::engraving::Score* score);

//! Item L10i8: AbstractElementPopupModel::hasElementEditPopup for the popups the app has besides the dynamics' (item
//! L10c5): the harp pedal diagram's, the capo's, (item L10i10) the string tunings' and (item L10i11) the staff visibility
//! indicator's
bool elementHasPopup(const mu::engraving::EngravingItem* element);

//! Item L10i8: the popup of the element selected alone, as JSON in the units of leve_page_json on its page: {"type":
//! "harp" or "capo", "page", "box": its canvasBoundingRect}, with the harp's {"staff": [top, height] of its part's
//! staves in that measure (HarpPedalPopupModel::staffPos) or null, "pedals": seven PedalPositions (D C B E F G A),
//! "diagram"} and the capo's {"on", "mode", "fret", "strings": [whether the capo is on each string], "user": the text
//! is the user's, "text", "placement"} and the string tunings' (type "tunings": {"instrument" and "family": its
//! instrument's, "count": STRINGTUNINGS_STRINGS_COUNT, "preset", "strings": [pitch, useFlat, shown] from the lowest});
//! and (item L10i11) the staff visibility indicator's (type "staves": {"system": its system's index, "canResetAll",
//! "parts": [name, shown, can be changed, [[name, shown, can be changed] for each staff]]}); "null" without one
std::string elementPopupJson(const mu::engraving::Score* score);
}
