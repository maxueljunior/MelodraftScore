/*
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * The actions that write the score (item L9a). See leveedit.h.
 */
#include "leveedit.h"

#include <algorithm>
#include <cctype>
#include <climits>
#include <cstdlib>
#include <cstring>
#include <limits>
#include <map>
#include <set>
#include <sstream>
#include <utility>
#include <vector>

#include "draw/fontmetrics.h"
#include "draw/painter.h"
#include "draw/types/drawdata.h"
#include "draw/types/font.h"
#include "engraving/dom/accidental.h"
#include "engraving/dom/actionicon.h"
#include "engraving/dom/articulation.h"
#include "engraving/dom/barline.h"
#include "engraving/dom/box.h"
#include "engraving/dom/capo.h"
#include "engraving/dom/bsp.h"
#include "engraving/dom/chord.h"
#include "engraving/dom/clef.h"
#include "engraving/dom/drumset.h"
#include "engraving/dom/dynamic.h"
#include "engraving/dom/factory.h"
#include "engraving/dom/figuredbass.h"
#include "engraving/dom/fret.h"
#include "engraving/dom/guitarbend.h"
#include "engraving/dom/gradualtempochange.h"
#include "engraving/dom/hairpin.h"
#include "engraving/dom/harppedaldiagram.h"
#include "engraving/dom/image.h"
#include "engraving/dom/input.h"
#include "engraving/dom/instrchange.h"
#include "engraving/dom/instrtemplate.h"
#include "engraving/dom/instrument.h"
#include "engraving/dom/interval.h"
#include "engraving/dom/keysig.h"
#include "engraving/dom/layoutbreak.h"
#include "engraving/dom/linkedobjects.h"
#include "engraving/dom/lyrics.h"
#include "engraving/dom/masterscore.h"
#include "engraving/dom/measure.h"
#include "engraving/dom/mscore.h"
#include "engraving/dom/navigate.h"
#include "engraving/dom/note.h"
#include "engraving/dom/ottava.h"
#include "engraving/dom/page.h"
#include "engraving/dom/part.h"
#include "engraving/dom/partialtie.h"
#include "engraving/dom/pitchspelling.h"
#include "engraving/dom/property.h"
#include "engraving/dom/rest.h"
#include "engraving/dom/score.h"
#include "engraving/dom/segment.h"
#include "engraving/dom/select.h"
#include "engraving/dom/shadownote.h"
#include "engraving/dom/sig.h"
#include "engraving/dom/slur.h"
#include "engraving/dom/soundflag.h"
#include "engraving/dom/staff.h"
#include "engraving/dom/staffvisibilityindicator.h"
#include "engraving/dom/stafflines.h"
#include "engraving/dom/stafftype.h"
#include "engraving/dom/stringdata.h"
#include "engraving/dom/stringtunings.h"
#include "engraving/dom/spanner.h"
#include "engraving/dom/symbol.h"
#include "engraving/dom/system.h"
#include "engraving/dom/textlinebase.h"
#include "engraving/dom/tie.h"
#include "engraving/dom/tiejumppointlist.h"
#include "engraving/dom/timesig.h"
#include "engraving/dom/tuplet.h"
#include "engraving/dom/utils.h"
#include "engraving/editing/editdata.h"
#include "engraving/editing/editpart.h"
#include "engraving/editing/editscoreproperties.h"
#include "engraving/editing/editsystemlocks.h"
#include "engraving/editing/mscoreview.h"
#include "engraving/editing/splitjoinmeasure.h"
#include "engraving/editing/textedit.h"
#include "engraving/editing/transpose.h"
#include "engraving/editing/undo.h"
#include "engraving/infrastructure/imimedata.h"
#include "engraving/rendering/iscorerenderer.h"
#include "engraving/rendering/score/systemlayout.h"
#include "engraving/rw/rwregister.h"
#include "engraving/rw/xmlreader.h"
#include "engraving/style/style.h"
#include "engraving/types/symnames.h"
#include "engraving/types/typesconv.h"

#include "leveconfiguration.h"
#include "levedialogs.h"
#include "leveimages.h"
#include "leveinspector.h"
#include "levenoteinput.h"
#include "levepalette.h"
#include "leveplugins.h"
#include "leveplayback.h"
#include "levestyle.h"

using namespace mu::engraving;

namespace {
const char UNDO[] = "action://notation/undo";
const char REDO[] = "action://notation/redo";
const char CANCEL[] = "action://notation/cancel";
const char DELETE_SELECTION[] = "action://notation/delete";
const char NOTE_INPUT[] = "note-input";
const char MOVE_LEFT[] = "notation-move-left";
//! Item L9r6: registerAction("notation-move-right", &Controller::move, MoveDirection::Right, false) and the others: on a
//! text selected they nudge it (NotationInteraction::nudge), else they are the selection's (leve::selectionAction)
const char MOVE_RIGHT[] = "notation-move-right";
const char MOVE_LEFT_QUICKLY[] = "notation-move-left-quickly";
const char MOVE_RIGHT_QUICKLY[] = "notation-move-right-quickly";
const char REST[] = "rest";
const char TIE[] = "tie";
const char SLUR[] = "add-slur";
const char DOUBLE_DURATION[] = "double-duration";
const char HALF_DURATION[] = "half-duration";
const char COPY[] = "action://notation/copy";
const char CUT[] = "action://notation/cut";
const char PASTE[] = "action://notation/paste";
//! Item L9r4: registerAction("notation-paste-half", ... PastingType::Half), "-double" and "-special" (isNotationPage),
//! and registerAction("notation-swap", &Interaction::swapSelection, &Controller::hasSelection)
const char PASTE_HALF[] = "notation-paste-half";
const char PASTE_DOUBLE[] = "notation-paste-double";
const char PASTE_SPECIAL[] = "notation-paste-special";
const char SWAP[] = "notation-swap";
const char PUT_NOTE[] = "put-note";
const char REMOVE_NOTE[] = "remove-note";
//! Item L9f2: registerAction("custom-tuplet", &Controller::putTuplet, &Controller::noteOrRestSelected): the dialog's choice
const char CUSTOM_TUPLET[] = "custom-tuplet";
//! Item L9f2: registerAction("tuplet-dialog", &Controller::openTupletOtherDialog, &Controller::noteOrRestSelected)
const char TUPLET_DIALOG[] = "tuplet-dialog";
//! Item L9r: registerAction("flip", &Interaction::flipSelection, &Controller::hasSelection)
const char FLIP[] = "flip";
//! Item L9r: registerAction("enh-both", &Interaction::changeEnharmonicSpelling, true) and "enh-current" (false)
const char ENH_BOTH[] = "enh-both";
const char ENH_CURRENT[] = "enh-current";
//! Item L9r: registerAction("repeat-sel", &Controller::repeatSelection)
const char REPEAT_SELECTION[] = "repeat-sel";
//! Item L9r2: registerAction("realtime-advance", &Controller::realtimeAdvance, &Controller::isNoteInputMode) and
//! registerAction("toggle-insert-mode", toggleNoteInputInsert, isNotEditingElement)
const char REALTIME_ADVANCE[] = "realtime-advance";
const char TOGGLE_INSERT_MODE[] = "toggle-insert-mode";
//! Item L5r2: the page's own codes for NotationMidiInput (leveedit.h): a MIDI keyboard's batch, and the real-time advance
//! of the page's clocks
const char MIDI_INPUT[] = "midi-input";
const char MIDI_REALTIME_ADVANCE[] = "midi-realtime-advance";
//! Item L9r12: the view's events on an element edited (see leveedit.h)
const char EDIT_KEY[] = "edit-key";
const char EDIT_GRIP[] = "edit-grip";
const char EDIT_DRAG[] = "edit-drag";
//! Item L10b: registerAction("split-measure", &Interaction::splitSelectedMeasure), "join-measures" (joinSelectedMeasures),
//! "time-delete" (removeSelectedRange), "del-empty-measures" (removeEmptyTrailingMeasures) and "add-image" (addImage);
//! the measures and frames are boxActionOf's
const char SPLIT_MEASURE[] = "split-measure";
const char JOIN_MEASURES[] = "join-measures";
const char TIME_DELETE[] = "time-delete";
const char DEL_EMPTY_MEASURES[] = "del-empty-measures";
const char ADD_IMAGE[] = "add-image";
//! Item L42b: the measures of a converted score whose notes last half of their time, with each twice as long (see
//! doubleMeasures). The desktop has it in steps, and no code for all of them
const char DOUBLE_MEASURES[] = "double-measures";

//! Item L9r2: registerNoteInputAction("note-input-by-note-name", NoteInputMethod::BY_NOTE_NAME)… (toggleNoteInputMethod,
//! startNoteInputAllowed)
bool methodOf(const std::string& code, NoteEntryMethod& method)
{
    static const std::pair<const char*, NoteEntryMethod> methods[] = {
        { "note-input-by-note-name", NoteEntryMethod::BY_NOTE_NAME }, { "note-input-by-duration", NoteEntryMethod::BY_DURATION },
        { "note-input-rhythm", NoteEntryMethod::RHYTHM }, { "note-input-repitch", NoteEntryMethod::REPITCH },
        { "note-input-realtime-auto", NoteEntryMethod::REALTIME_AUTO },
        { "note-input-realtime-manual", NoteEntryMethod::REALTIME_MANUAL }, { "note-input-timewise", NoteEntryMethod::TIMEWISE },
    };
    for (const auto& [name, m] : methods) {
        if (code == name) {
            method = m;
            return true;
        }
    }
    return false;
}

//! Item L9r2: nameOfNoteInputMethod, what the desktop tells the screen reader when the note input starts
const char* nameOfNoteInputMethod(NoteEntryMethod method)
{
    switch (method) {
    case NoteEntryMethod::BY_NOTE_NAME: return "Input by note name mode";
    case NoteEntryMethod::BY_DURATION: return "Input by duration mode";
    case NoteEntryMethod::REPITCH: return "Re-pitch existing notes mode";
    case NoteEntryMethod::RHYTHM: return "Rhythm-only input mode";
    case NoteEntryMethod::REALTIME_AUTO: return "Metronome real-time input mode";
    case NoteEntryMethod::REALTIME_MANUAL: return "Pedal real-time input mode";
    case NoteEntryMethod::TIMEWISE: return "Insert mode (grow measures)";
    default: break;
    }
    return "Unknown note input mode";
}

//! Item L9r: registerAction("interval" + std::to_string(i), &Interaction::addIntervalToSelectedNotes, i, PlayMode::PlayChord)
//! for each i of MIN_NOTES_INTERVAL (-10) to MAX_NOTES_INTERVAL (10) that isNotesIntervalValid (not 0 nor -1): the
//! interval, or 0
int intervalOf(const std::string& code)
{
    if (code.compare(0, 8, "interval") != 0 || code.size() < 9 || code.size() > 11) {
        return 0;
    }
    const std::string number = code.substr(8);
    const bool negative = number[0] == '-';
    const std::string digits = negative ? number.substr(1) : number;
    if (digits.empty() || digits.size() > 2 || digits[0] == '0' || !std::all_of(digits.begin(), digits.end(), ::isdigit)) {
        return 0;
    }
    const int interval = (negative ? -1 : 1) * std::stoi(digits);
    return interval >= -10 && interval <= 10 && interval != 0 && interval != -1 ? interval : 0;
}

//! Item L9r: registerAction("add-marcato", [this]() { toggleArticulation(SymbolId::articMarcatoAbove); })… (the four of
//! the note input toolbar: Shift+O, Shift+V, Shift+N and Shift+S)
bool articulationOf(const std::string& code, SymId& id)
{
    static const std::pair<const char*, SymId> articulations[] = {
        { "add-marcato", SymId::articMarcatoAbove }, { "add-sforzato", SymId::articAccentAbove },
        { "add-tenuto", SymId::articTenutoAbove }, { "add-staccato", SymId::articStaccatoAbove },
    };
    for (const auto& [name, symbol] : articulations) {
        if (code == name) {
            id = symbol;
            return true;
        }
    }
    return false;
}

//! Item L9e: the tie, the slur and the duration doubled and halved
bool tieSlurOrDurationOf(const std::string& code)
{
    return code == TIE || code == SLUR || code == DOUBLE_DURATION || code == HALF_DURATION;
}

//! Item L9f: registerAction("duplet", [this]() { putTuplet(2); })… to "nonuplet" (putTuplet(9)): the count, or 0
int tupletOf(const std::string& code)
{
    static const char* const tuplets[] = { "duplet", "triplet", "quadruplet", "quintuplet", "sextuplet", "septuplet", "octuplet",
                                           "nonuplet" };
    for (int k = 0; k < 8; ++k) {
        if (code == tuplets[k]) {
            return k + 2;
        }
    }
    return 0;
}

//! NotationActionController::init's registerPadNoteAction: the durations, the dots and the rest (item L9d)
bool padOf(const std::string& code, Pad& pad)
{
    static const std::pair<const char*, Pad> pads[] = {
        { "note-longa", Pad::NOTE00 }, { "note-breve", Pad::NOTE0 }, { "pad-note-1", Pad::NOTE1 }, { "pad-note-2", Pad::NOTE2 },
        { "pad-note-4", Pad::NOTE4 }, { "pad-note-8", Pad::NOTE8 }, { "pad-note-16", Pad::NOTE16 }, { "pad-note-32", Pad::NOTE32 },
        { "pad-note-64", Pad::NOTE64 }, { "pad-note-128", Pad::NOTE128 }, { "pad-note-256", Pad::NOTE256 },
        { "pad-note-512", Pad::NOTE512 }, { "pad-note-1024", Pad::NOTE1024 }, { "pad-dot", Pad::DOT }, { "pad-dot2", Pad::DOT2 },
        { "pad-dot3", Pad::DOT3 }, { "pad-dot4", Pad::DOT4 }, { "pad-rest", Pad::REST },
    };
    for (const auto& [name, p] : pads) {
        if (code == name) {
            pad = p;
            return true;
        }
    }
    return false;
}

//! registerNoteAction("note-c", NoteName::C)…: the NoteName (notationtypes.h: C = 0 to B = 6), or -1. Item L9d: and
//! registerNoteAction("chord-c", NoteName::C, NoteAddingMode::CurrentChord)…, with `chord` true
int noteOf(const std::string& code, bool* chord = nullptr, bool* insert = nullptr)
{
    static const char names[] = "cdefgab";
    const bool isChord = code.compare(0, 6, "chord-") == 0;
    //! Item L9r2: registerNoteAction("insert-c", NoteName::C, NoteAddingMode::InsertChord)…, with `insert` true
    const bool isInsert = code.compare(0, 7, "insert-") == 0;
    if (code.size() != (isChord ? 7 : isInsert ? 8 : 6) || (!isChord && !isInsert && code.compare(0, 5, "note-") != 0)) {
        return -1;
    }
    const char* at = std::strchr(names, code.back());
    if (!at || !*at) {
        return -1;
    }
    if (chord) {
        *chord = isChord;
    }
    if (insert) {
        *insert = isInsert;
    }
    return static_cast<int>(at - names);
}

//! Item L9d: the accidentals' actions (registerAction("flat2", toggleAccidental(AccidentalType::FLAT2))…)
bool accidentalOf(const std::string& code, AccidentalType& type)
{
    static const std::pair<const char*, AccidentalType> accidentals[] = {
        { "flat2", AccidentalType::FLAT2 }, { "flat", AccidentalType::FLAT }, { "nat", AccidentalType::NATURAL },
        { "sharp", AccidentalType::SHARP }, { "sharp2", AccidentalType::SHARP2 },
    };
    for (const auto& [name, t] : accidentals) {
        if (code == name) {
            type = t;
            return true;
        }
    }
    return false;
}

//! Item L9d: registerAction("pitch-up", &Controller::move, MoveDirection::Up, false)…: 0 up, 1 down, 2 an octave up, 3
//! an octave down; -1 for another code
int pitchOf(const std::string& code)
{
    static const char* const moves[] = { "pitch-up", "pitch-down", "pitch-up-octave", "pitch-down-octave" };
    for (int k = 0; k < 4; ++k) {
        if (code == moves[k]) {
            return k;
        }
    }
    return -1;
}

//! Item L9d: registerAction("voice-1", changeVoice(0))… to "voice-4": the voice, or -1
int voiceOf(const std::string& code)
{
    return code.size() == 7 && code.compare(0, 6, "voice-") == 0 && code[6] >= '1' && code[6] <= '4' ? code[6] - '1' : -1;
}

//! Item L9r5: the tablature's actions (NotationActionController::init, "// TAB"): registerAction("string-above",
//! &Controller::move, MoveDirection::Up, false, &Controller::isTablatureStaff) and "string-below";
//! registerAction("rest-TAB", &Interaction::putRestToSelection); and registerAction("note-action",
//! &Controller::handleNoteAction), the percussion's keys (NotationViewInputController::tryPercussionShortcut dispatches
//! it with the drum's pitch and the adding mode: args "pitch mode", 0 the next chord, 1 the current chord, 2 inserted)
const char STRING_ABOVE[] = "string-above";
const char STRING_BELOW[] = "string-below";
const char REST_TAB[] = "rest-TAB";
const char NOTE_ACTION[] = "note-action";

//! Item L9r5: for (int i = 0; i < MAX_FRET; ++i) registerAction("fret-" + std::to_string(i), addFret(i),
//! &Controller::isTablatureStaff) (notationtypes.h: MAX_FRET = 14): the fret, or -1
int fretOf(const std::string& code)
{
    constexpr int MAX_FRET = 14;
    if (code.size() < 6 || code.size() > 7 || code.compare(0, 5, "fret-") != 0) {
        return -1;
    }
    int fret = 0;
    for (size_t k = 5; k < code.size(); ++k) {
        if (code[k] < '0' || code[k] > '9' || (k == 5 && code[k] == '0' && code.size() > 6)) {
            return -1;
        }
        fret = fret * 10 + (code[k] - '0');
    }
    return fret < MAX_FRET ? fret : -1;
}

//! Item L9r5: registerTabPadNoteAction("pad-note-1-TAB", Pad::NOTE1)… to "pad-note-1024-TAB" (isTablatureStaff)
bool tabPadOf(const std::string& code, Pad& pad)
{
    static const std::string suffix = "-TAB";
    if (code.size() <= suffix.size() || code.compare(code.size() - suffix.size(), suffix.size(), suffix) != 0
        || code.compare(0, 9, "pad-note-") != 0) {
        return false;
    }
    return padOf(code.substr(0, code.size() - suffix.size()), pad);
}

//! Item L9r11: registerAction("edit-strings", &Controller::openEditStringsDialog), which opens EditStringData
//! (musescore://notation/editstrings) and which the Inspector's "Edit strings" of a string tunings dispatches
//! (StringTuningsSettingsModel::editStrings). The page shows the dialog (leve::editStringsJson gives what it starts from)
//! and does the action with what its OK keeps (args: "frets;pitch,open,startFret,useFlat;…", from the lowest string)
const char EDIT_STRINGS[] = "edit-strings";

//! Item L10h: the visibility and the automatic placement (NotationActionController::init: "toggle-visible", V, with
//! isToggleVisibleAllowed; "set-visible" and "unset-visible", Score::cmdSetVisible and cmdUnsetVisible; "toggle-autoplace"
//! and "autoplace-enabled", NotationInteraction::toggleAutoplace(false and true)) and the hairpins' and gradual tempo
//! changes' snapping ("toggle-snap-to-previous" and "toggle-snap-to-next", NotationInteraction::toggleSnapToPrevious and
//! toggleSnapToNext). The Properties panel's own codes are leveinspector.cpp's (leve::inspectorAction).
const char TOGGLE_VISIBLE[] = "toggle-visible";
const char SET_VISIBLE[] = "set-visible";
const char UNSET_VISIBLE[] = "unset-visible";
const char TOGGLE_AUTOPLACE[] = "toggle-autoplace";
const char AUTOPLACE_ENABLED[] = "autoplace-enabled";
const char SNAP_TO_PREVIOUS[] = "toggle-snap-to-previous";
const char SNAP_TO_NEXT[] = "toggle-snap-to-next";

//! Item L10k: the breaks and the system locks (NotationActionController::init: "system-break", Return, "page-break",
//! Ctrl+Return, and "section-break", NotationInteraction::toggleLayoutBreak while toggleLayoutBreakAvailable;
//! "apply-system-lock", Alt+Return, applySystemLock; "toggle-score-lock", Ctrl+Alt+L, toggleScoreLock), and Format's
//! layout ("stretch+" and "stretch-", } and {, addStretch by STRETCH_STEP, and "reset-stretch", on a range only;
//! "reset-text-style-overrides"; "reset-beammode", without a selection or on a range; "reset", Ctrl+R, with a selection,
//! resetShapesAndPosition; "reset-to-default-layout"; and "measures-per-system", the BreaksDialog: "" opens it, its OK
//! "interval <n>", "lock" or "remove")
const char SYSTEM_BREAK[] = "system-break";
const char PAGE_BREAK[] = "page-break";
const char SECTION_BREAK[] = "section-break";
const char APPLY_SYSTEM_LOCK[] = "apply-system-lock";
const char TOGGLE_SCORE_LOCK[] = "toggle-score-lock";
const char STRETCH_MORE[] = "stretch+";
const char STRETCH_LESS[] = "stretch-";
const char RESET_STRETCH[] = "reset-stretch";
const char RESET_TEXT_STYLE_OVERRIDES[] = "reset-text-style-overrides";
const char RESET_BEAM_MODE[] = "reset-beammode";
const char RESET_SHAPES[] = "reset";
const char RESET_TO_DEFAULT_LAYOUT[] = "reset-to-default-layout";
const char MEASURES_PER_SYSTEM[] = "measures-per-system";
//! NotationActionController's STRETCH_STEP
constexpr double STRETCH_STEP = 0.1;

bool breakAction(const std::string& code)
{
    return code == SYSTEM_BREAK || code == PAGE_BREAK || code == SECTION_BREAK;
}

bool l10kAction(const std::string& code)
{
    return breakAction(code) || code == APPLY_SYSTEM_LOCK || code == TOGGLE_SCORE_LOCK || code == STRETCH_MORE || code == STRETCH_LESS
           || code == RESET_STRETCH || code == RESET_TEXT_STYLE_OVERRIDES || code == RESET_BEAM_MODE || code == RESET_SHAPES
           || code == RESET_TO_DEFAULT_LAYOUT || code == MEASURES_PER_SYSTEM;
}

//! Item L10l: Tools (NotationActionController::init): "transpose" (openTransposeDialog: TransposeDialog, "" as it opens,
//! its OK "<mode> <direction> <key> <interval> <keys> <chord names> <double accidentals>", TransposeOptions' values),
//! "explode" and "implode" (explodeSelectedStaff and implodeSelectedStaff), "slash-fill" (fillSelectionWithSlashes),
//! "slash-rhythm" (replaceSelectedNotesWithSlashes), "pitch-spell" (spellPitches), "pitch-spell-sharps" and
//! "pitch-spell-flats" (spellPitchesWithSharps and WithFlats), "reset-groupings" (regroupNotesAndRests),
//! "resequence-rehearsal-marks" (resequenceRehearsalMarks) and registerAction("voice-x12", &Interaction::swapVoices,
//! 0, 1)… to "voice-x34". ("unroll-repeats" is NOT_IMPLEMENTED in the desktop's controller, and no menu has it.)
const char TRANSPOSE[] = "transpose";
const char EXPLODE[] = "explode";
const char IMPLODE[] = "implode";
const char SLASH_FILL[] = "slash-fill";
const char SLASH_RHYTHM[] = "slash-rhythm";
const char PITCH_SPELL[] = "pitch-spell";
const char PITCH_SPELL_SHARPS[] = "pitch-spell-sharps";
const char PITCH_SPELL_FLATS[] = "pitch-spell-flats";
const char RESET_GROUPINGS[] = "reset-groupings";
const char RESEQUENCE_REHEARSAL_MARKS[] = "resequence-rehearsal-marks";

//! "voice-x12"… "voice-x34": the two voices (0 to 3), or false
bool swapVoicesOf(const std::string& code, voice_idx_t& first, voice_idx_t& second)
{
    static const char* const swaps[] = { "voice-x12", "voice-x13", "voice-x14", "voice-x23", "voice-x24", "voice-x34" };
    for (const char* swap : swaps) {
        if (code == swap) {
            first = static_cast<voice_idx_t>(swap[7] - '1');
            second = static_cast<voice_idx_t>(swap[8] - '1');
            return true;
        }
    }
    return false;
}

bool l10lAction(const std::string& code)
{
    voice_idx_t first = 0;
    voice_idx_t second = 0;
    return code == TRANSPOSE || code == EXPLODE || code == IMPLODE || code == SLASH_FILL || code == SLASH_RHYTHM || code == PITCH_SPELL
           || code == PITCH_SPELL_SHARPS || code == PITCH_SPELL_FLATS || code == RESET_GROUPINGS
           || code == RESEQUENCE_REHEARSAL_MARKS || swapVoicesOf(code, first, second);
}

//! Item L10m: View > Show (NotationActionController::toggleScoreConfig, then NotationInteraction::setScoreConfig, on the
//! notation shown: "show-invisible", "show-unprintable", "show-frames", "show-pageborders", "show-soundflags" and
//! "show-irregular"), and the status bar's Concert pitch ("concert-pitch", toggleConcertPitch)
const char SHOW_INVISIBLE[] = "show-invisible";
const char SHOW_UNPRINTABLE[] = "show-unprintable";
const char SHOW_FRAMES[] = "show-frames";
const char SHOW_PAGEBORDERS[] = "show-pageborders";
const char SHOW_SOUNDFLAGS[] = "show-soundflags";
const char SHOW_IRREGULAR[] = "show-irregular";
const char CONCERT_PITCH[] = "concert-pitch";

bool showAction(const std::string& code)
{
    return code == SHOW_INVISIBLE || code == SHOW_UNPRINTABLE || code == SHOW_FRAMES || code == SHOW_PAGEBORDERS
           || code == SHOW_SOUNDFLAGS || code == SHOW_IRREGULAR;
}

//! Item L10m2: the status bar's view modes (NotationStatusBarModel's ALL_VIEW_MODE_MAP, NotationViewInputController::
//! setViewMode): the page view, the continuous view (horizontal, LayoutMode::LINE) and (vertical, LayoutMode::SYSTEM).
//! "view-mode-float" is only the desktop's developer mode's, which is not here.
const char VIEW_MODE_PAGE[] = "view-mode-page";
const char VIEW_MODE_CONTINUOUS[] = "view-mode-continuous";
const char VIEW_MODE_SINGLE[] = "view-mode-single";

bool viewModeAction(const std::string& code)
{
    return code == VIEW_MODE_PAGE || code == VIEW_MODE_CONTINUOUS || code == VIEW_MODE_SINGLE;
}

bool l10mAction(const std::string& code)
{
    return showAction(code) || code == CONCERT_PITCH || viewModeAction(code);
}

//! Item L10d: Add > Lines (NotationActionController::init: "add-hairpin", Shift+, and "add-hairpin-reverse", Shift+., on a
//! note or rest, NotationInteraction::addHairpinsToSelection; "add-8va" and "add-8vb", addOttavaToSelection; and
//! "add-noteline", addAnchoredLineToSelectedNotes)
const char ADD_HAIRPIN[] = "add-hairpin";
const char ADD_HAIRPIN_REVERSE[] = "add-hairpin-reverse";
const char ADD_8VA[] = "add-8va";
const char ADD_8VB[] = "add-8vb";
const char ADD_NOTELINE[] = "add-noteline";

bool hairpinAction(const std::string& code)
{
    return code == ADD_HAIRPIN || code == ADD_HAIRPIN_REVERSE;
}

bool lineAction(const std::string& code)
{
    return hairpinAction(code) || code == ADD_8VA || code == ADD_8VB || code == ADD_NOTELINE;
}

bool l10hAction(const std::string& code)
{
    return code == TOGGLE_VISIBLE || code == SET_VISIBLE || code == UNSET_VISIBLE || code == TOGGLE_AUTOPLACE
           || code == AUTOPLACE_ENABLED || code == SNAP_TO_PREVIOUS || code == SNAP_TO_NEXT || leve::inspectorAction(code)
           || leve::dialogAction(code) || leve::styleAction(code) || l10kAction(code) || l10lAction(code) || l10mAction(code);
}

//! EditStringData::initStringsData: the instrument of the first string tunings among the selected elements (its part's
//! at its tick, muse::findLessOrEqual), or null
Instrument* editStringsInstrument(const Score* score)
{
    const StringTunings* stringTunings = nullptr;
    for (const EngravingItem* element : score->selection().elements()) {
        if (element && element->isStringTunings()) {
            stringTunings = toStringTunings(element);
            break;
        }
    }
    if (!stringTunings || !stringTunings->staff()) {
        return nullptr;
    }
    const InstrumentList& list = stringTunings->staff()->part()->instruments();
    auto it = list.upper_bound(stringTunings->tick().ticks());
    if (it == list.begin()) {
        return nullptr;
    }
    return (--it)->second;
}

//! Item L9r11: EditStringData::accept with what the dialog kept: StringData(frets, strings), and lastHit->score()->
//! undo(new ChangeStringData(m_instrument, newStringData)), with no command open: the undo stack does it at once and
//! keeps nothing (UndoStack::pushAndPerform), so Undo does not take it back and nothing is laid out. False for args
//! that are not the dialog's.
bool editStrings(Score* score, const std::string& args, leve::ActionOut& out)
{
    Instrument* instrument = editStringsInstrument(score);
    if (!instrument) {
        return false;
    }
    StringData newStringData;
    if (!leve::stringDataFrom(args, newStringData)) {
        return false;
    }
    score->undo(new ChangeStringData(instrument, newStringData));
    out.outsideStack = true;
    return true;
}

//! Item L9r17: what the Percussion panel changes in its drumset (PercussionPanelModel), done with
//! NotationParts::replaceDrumset (undoable: "Edit drumset"). The desktop has no action code for them (they are the
//! panel's menus); the page sends "percussion-drumset" with args, one of:
//! - "columns N": the Layout menu's "N columns" (setColumns)
//! - "layout p p …": Edit layout's "Finish editing" (finishEditing), with the pitch at each place of the grid (-1 for an
//!   empty pad), row by row, in the drumset's columns; a drum of the drumset not there was deleted (deleteRow)
//! - "delete P": a pad's "Delete pad" (onDeletePadRequested)
//! - "shortcut P K": a pad's "Define keyboard shortcut…" saved (onDefinePadShortcutRequested: K the new shortcut, "" when
//!   cleared; another drum with K loses its own, EditPercussionShortcutModel::conflictDrumPitch)
//! - "reset": the Layout menu's "Reset layout" (resetLayout, the instrument's template's drumset: no MuseSampler here)
//! - "kit" and a line for each drum: item L9r18, Customize kit's changes (leve::kitDrumset)
const char PERCUSSION_DRUMSET[] = "percussion-drumset";

//! Item L9r22: the drum the note input writes, chosen without writing. The desktop has no action code for it either;
//! the page sends "drum-note" with args "P" (the shadow note's popup, PercussionNotePopupContentModel::prevDrumNote and
//! nextDrumNote: NotationNoteInput::setDrumNote) or "P V" (a drum clicked in the legacy panel,
//! DrumsetPalette::drumNoteClicked: setCurrentTrack to the voice V of the input's staff, then setDrumNote).
const char DRUM_NOTE[] = "drum-note";

//! Item L9r23: a drum of the legacy panel (Drumset tools, DrumsetPalette) double-clicked: the PaletteWidget applies its
//! cell's chord (PaletteWidget::applyElementAtIndex, NotationInteraction::applyPaletteElement, "Apply palette element:
//! Chord"). The page sends "drum-apply" with args "P" or "P 1" (with Shift: the drum added to the chord).
const char DRUM_APPLY[] = "drum-apply";

//! Item L10g: a cell of the Palettes panel applied (PaletteGridView's click: UserPaletteController::applyPaletteElement,
//! NotationInteraction::applyPaletteElement), and a cell of Insert special characters with no text edited (the same, from
//! its dialog). The page sends "palette-apply" with args "cell P C M", "master P C M" (a cell
//! of the master palette tree, the search's: item L10g2), "sym <name> M" or "char <hex> M" (paletteApply).
const char PALETTE_APPLY[] = "palette-apply";

//! Item L10g4: a cell of the Palettes panel or of Insert special characters dragged to the score and let go there
//! (NotationViewInputController's dragEnterEvent, dragMoveEvent and dropEvent). The page sends "palette-drop" with args
//! "page x y M source" (paletteDrop).
const char PALETTE_DROP[] = "palette-drop";

//! Item L9r22: "drum-note" (see above). False for args that are not a drum of the input's drumset.
//! Item L9r23: "-1" alone too, the drum note DrumsetPalette::updateDrumset sets with no cell selected
bool drumNote(Score* score, const std::string& args)
{
    InputState& is = score->inputState();
    const Drumset* ds = is.drumset();
    std::istringstream in(args);
    int pitch = -1;
    int voice = -1;
    if (ds && args == "-1") {
        if (is.drumNote() != -1) {
            is.setDrumNote(-1);
            leve::noteInputSetupInputNote(score);
        }
        return true;
    }
    if (!ds || !(in >> pitch) || pitch < 0 || pitch >= DRUM_INSTRUMENTS || !ds->isValid(pitch)) {
        return false;
    }
    if (in >> voice) {
        if (voice < 0 || voice >= static_cast<int>(VOICES) || is.track() == muse::nidx) {
            return false;
        }
        //! NotationNoteInput::setCurrentTrack
        is.setTrack((is.track() / VOICES) * VOICES + static_cast<track_idx_t>(voice));
    }
    //! NotationNoteInput::setDrumNote
    if (is.drumNote() != pitch) {
        is.setDrumNote(pitch);
        leve::noteInputSetupInputNote(score);
    }
    return true;
}

//! PercussionPanelModel::getCurrentInstrumentAndPart: the input state's staff's part, and its instrument at the input
//! segment
Instrument* percussionInstrument(const Score* score, Part** part)
{
    const InputState& is = score->inputState();
    const Staff* staff = is.staff();
    Part* p = staff ? staff->part() : nullptr;
    if (part) {
        *part = p;
    }
    return p && is.segment() ? p->instrument(is.segment()->tick()) : nullptr;
}

//! PercussionPanelPadListModel::constructDefaultLayout(defaultDrumset), on the panel's drumset `current` in `columns`
Drumset percussionDefaultLayout(const Drumset& current, int columns, const Drumset& defaultDrumset)
{
    Drumset defaultLayout = current;
    defaultLayout.setPercussionPanelColumns(defaultDrumset.percussionPanelColumns());
    int highestIndex = -1;
    std::vector<int> noTemplateFound;
    for (int pitch = 0; pitch < DRUM_INSTRUMENTS; ++pitch) {
        if (defaultDrumset.isValid(pitch) && !defaultLayout.isValid(pitch)) {
            // Pitch was deleted - restore it...
            defaultLayout.drum(pitch) = defaultDrumset.drum(pitch);
            continue;
        }
        if (!defaultDrumset.isValid(pitch) || defaultLayout.name(pitch) != defaultDrumset.name(pitch)) {
            //! (also a pitch with no drum in either, as the desktop's loop: it takes a place too, though nothing shows it)
            noTemplateFound.push_back(pitch);
            continue;
        }
        const int templateRow = defaultDrumset.drum(pitch).panelRow;
        const int templateColumn = defaultDrumset.drum(pitch).panelColumn;
        defaultLayout.drum(pitch).panelRow = templateRow;
        defaultLayout.drum(pitch).panelColumn = templateColumn;
        //! (numColumns(): the panel's columns, not the template's, as the desktop's)
        const int modelIndex = templateRow * columns + templateColumn;
        if (modelIndex > highestIndex) {
            highestIndex = modelIndex;
        }
    }
    for (int pitch : noTemplateFound) {
        ++highestIndex;
        defaultLayout.drum(pitch).panelRow = highestIndex / columns;
        defaultLayout.drum(pitch).panelColumn = highestIndex % columns;
    }
    return defaultLayout;
}

bool percussionPanelDrumset(Score* score, std::istringstream& in, const std::string& op, Part*& part, Instrument*& inst, Drumset& updated);

//! Item L9r17: "percussion-drumset" (see above). False for args that are not the panel's, or when nothing changes.
bool percussionDrumset(Score* score, const std::string& args)
{
    std::istringstream in(args);
    std::string op;
    in >> op;
    Part* part = nullptr;
    Instrument* inst = nullptr;
    Drumset updated;
    if (op == "kit") {
        //! Item L9r18: Customize kit's valueChanged and cancel (replaceDrumset with m_editedDrumset, or m_originDrumset).
        //! As the desktop, done even when nothing changes (each change of the dialog is an "Edit drumset"). Item L10i9: on
        //! the dialog's m_instrumentKey (initDrumsetAndKey: the staff hit, which may not be the note input's)
        inst = leve::kitInstrument(score, &part);
        if (!inst || !part || !leve::kitDrumset(score, args, updated)) {
            return false;
        }
    } else if (!percussionPanelDrumset(score, in, op, part, inst, updated)) {
        return false;
    }

    //! NotationParts::replaceDrumset(key, updatedDrumset): each instrument of the part with the instrument's id
    const String id = inst->id();
    score->startCmd(TranslatableString("undoableAction", "Edit drumset"));
    for (const auto& [tick, instrument] : part->instruments()) {
        if (instrument && instrument->drumset() && instrument->id() == id) {
            EditPart::replaceDrumset(score, part, Fraction::fromTicks(tick), updated);
        }
    }
    score->endCmd();
    return true;
}

//! The Percussion panel's changes of "percussion-drumset" (all but "kit"), on the note input's instrument: `updated` the
//! drumset to put on `inst` of `part`. False for args that are not the panel's, or when nothing changes.
bool percussionPanelDrumset(Score* score, std::istringstream& in, const std::string& op, Part*& part, Instrument*& inst, Drumset& updated)
{
    inst = percussionInstrument(score, &part);
    Drumset panel;
    std::vector<int> pads;
    if (!inst || !inst->drumset() || !part || !leve::percussionPads(score, panel, pads)) {
        return false;
    }
    const int columns = static_cast<int>(panel.percussionPanelColumns());
    updated = panel;
    if (op == "columns") {
        //! setColumns, from the menu's 4, 6, 8, 12, 16, 20 and 24 (layoutMenuItems)
        int numColumns = 0;
        static const std::set<int> menu { 4, 6, 8, 12, 16, 20, 24 };
        if (!(in >> numColumns) || !menu.count(numColumns) || numColumns == columns) {
            return false;
        }
        for (int pitch = 0; pitch < DRUM_INSTRUMENTS; ++pitch) {
            if (!updated.isValid(pitch)) {
                continue;
            }
            DrumInstrument& drum = updated.drum(pitch);
            const int index = drum.panelRow * columns + drum.panelColumn;
            drum.panelRow = index / numColumns;
            drum.panelColumn = index % numColumns;
        }
        updated.setPercussionPanelColumns(numColumns);
    } else if (op == "layout") {
        //! finishEditing: removeEmptyRows, then each pad's row and column (and its shortcut, which a move keeps)
        std::vector<int> list;
        std::set<int> seen;
        for (int pitch = 0; in >> pitch;) {
            if (pitch != -1 && (!panel.isValid(pitch) || !seen.insert(pitch).second)) {
                return false;
            }
            list.push_back(pitch);
        }
        if (!in.eof() || list.empty() || list.size() % columns != 0) {
            return false;
        }
        for (int row = static_cast<int>(list.size()) / columns - 1; row >= 0; --row) {
            const bool empty = std::all_of(list.begin() + row * columns, list.begin() + (row + 1) * columns, [](int p) { return p < 0; });
            if (empty && list.size() / columns > 1) {
                list.erase(list.begin() + row * columns, list.begin() + (row + 1) * columns);
            }
        }
        for (int pitch = 0; pitch < DRUM_INSTRUMENTS; ++pitch) {
            //! (deleteRow: the drums of a row deleted go from the drumset)
            if (updated.isValid(pitch) && !seen.count(pitch)) {
                updated.setDrum(pitch, DrumInstrument());
            }
        }
        for (size_t i = 0; i < list.size(); ++i) {
            if (list[i] < 0) {
                continue;
            }
            DrumInstrument& drum = updated.drum(list[i]);
            drum.panelRow = static_cast<int>(i) / columns;
            drum.panelColumn = static_cast<int>(i) % columns;
        }
        //! ("Return if nothing changed after edit": the instrument's drumset is the panel's, PercussionPanelModel::
        //! setDrumset, which leve_action_percussion does too)
        if (updated == panel) {
            return false;
        }
    } else if (op == "delete") {
        int pitch = -1;
        if (!(in >> pitch) || !panel.isValid(pitch)) {
            return false;
        }
        updated.setDrum(pitch, DrumInstrument());
    } else if (op == "shortcut") {
        int pitch = -1;
        if (!(in >> pitch) || !panel.isValid(pitch)) {
            return false;
        }
        std::string key;
        std::getline(in, key);
        if (!key.empty() && key[0] == ' ') {
            key.erase(0, 1);
        }
        const String shortcut = String::fromStdString(key);
        //! EditPercussionShortcutModel::trySave: nothing when the shortcut is the same, or cleared when there was none
        if (panel.shortcut(pitch) == shortcut) {
            return false;
        }
        updated.drum(pitch).shortcut = shortcut;
        //! PercussionUtilities::editPercussionShortcut: the conflicting drum's shortcut cleared
        for (int other = 0; other < DRUM_INSTRUMENTS && !shortcut.isEmpty(); ++other) {
            if (other != pitch && updated.isValid(other) && updated.shortcut(other) == shortcut) {
                updated.drum(other).shortcut.clear();
                break;
            }
        }
    } else if (op == "reset") {
        //! standardDefaultDrumset: InstrumentsRepository::instrumentTemplate(inst->id())'s drumset
        const InstrumentTemplate* instTemplate = searchTemplate(inst->id());
        if (!instTemplate || !instTemplate->drumset) {
            return false;
        }
        updated = percussionDefaultLayout(panel, columns, *instTemplate->drumset);
        //! ("Nothing changed after reset...")
        if (updated == panel) {
            return false;
        }
    } else {
        return false;
    }
    return true;
}

//! What NotationInteraction::select compares to notify selectionChanged: the elements, the state and the range
struct Before {
    std::vector<EngravingItem*> elements;
    SelState state;
    Fraction startTick;
    Fraction endTick;
    staff_idx_t startStaff;
    staff_idx_t endStaff;

    explicit Before(const Selection& s)
        : elements(s.elements()), state(s.state()), startTick(s.tickStart()), endTick(s.tickEnd()), startStaff(s.staffStart()),
        endStaff(s.staffEnd()) {}

    bool changed(const Selection& s) const
    {
        const bool rangeChanged = s.isRange()
                                  && (startTick != s.tickStart() || endTick != s.tickEnd() || startStaff != s.staffStart()
                                      || endStaff != s.staffEnd());
        return rangeChanged || state != s.state() || elements != s.elements();
    }
};

//! NotationNoteInput::startNoteInput(configuration()->defaultNoteInputMethod(): by note name), with what it shows
//! (showItem) and says (nameOfNoteInputMethod). Nothing when in note input already.
void startNoteInput(Score* score, leve::ActionOut& out, NoteEntryMethod method = NoteEntryMethod::BY_NOTE_NAME)
{
    const EngravingItem* started = nullptr;
    if (leve::noteInputStart(score, &started, method)) {
        out.click.show = started;
        //! (the name of the method asked for, as the desktop's, also when the staff has it not)
        out.announce = nameOfNoteInputMethod(method);
    }
}

//! NotationActionController::toggleNoteInput
void toggleNoteInput(Score* score, leve::ActionOut& out)
{
    if (leve::noteInputMode(score)) {
        //! NotationNoteInput::endNoteInput
        leve::noteInputEnd(score);
        out.announce = "Normal mode";
        return;
    }
    startNoteInput(score, out);
}

//! Item L9r2: NotationActionController::toggleNoteInputMethod
void toggleNoteInputMethod(Score* score, NoteEntryMethod method, leve::ActionOut& out)
{
    if (!leve::noteInputMode(score)) {
        startNoteInput(score, out, method);
    } else if (score->inputState().usingNoteEntryMethod(method)) {
        toggleNoteInput(score, out);
    } else {
        leve::noteInputSetMethod(score, method);
    }
}

void seekAndPlaySelectedElement(Score* score, leve::ActionOut& out, bool play = true);

//! NotationActionController::padNote
void padNote(Score* score, Pad pad, leve::ActionOut& out)
{
    if (score->selection().isNone()) {
        //! (startNoteInputAllowed: the page's, see leveedit.h)
        startNoteInput(score, out);
    }

    if (pad >= Pad::DOT && pad <= Pad::DOT4) {
        //! (item L9r13: NotationConfiguration::addAccidentalDotsArticulationsToNextNoteEntered)
        if (!leve::noteInputMode(score) || !leve::noteInputSettings.addAccidentalDotsArticulationsToNextNoteEntered) {
            leve::noteInputToggleDots(score, pad);
            return;
        }
    }

    leve::noteInputPadNote(score, pad);

    //! Item L9r2: by duration and rhythm the duration enters the note
    const InputState& is = score->inputState();
    if (is.usingNoteEntryMethod(NoteEntryMethod::BY_DURATION) || is.usingNoteEntryMethod(NoteEntryMethod::RHYTHM)) {
        seekAndPlaySelectedElement(score, out);
    }
}

//! NotationActionController::seekAndPlaySelectedElement: the selected element heard where the playback goes (the loop
//! on, it does not go: seekUnlessLoop). Item L9d: `play` false, seekSelectedElement alone.
void seekAndPlaySelectedElement(Score* score, leve::ActionOut& out, bool play)
{
    const EngravingItem* element = score->selection().element();
    if (element) {
        out.click.seekTick = element->tick().ticks();
        out.click.seekUnlessLoop = true;
    }
    if (!play) {
        return;
    }
    leve::selectionHear(element, out.click);
    score->setPlayChord(false);
    score->setPlayNote(false);
}

//! Item L5r2: the notes the last "midi-input" entered, with their keys' velocities, for the sound (leve_play_midi_input)
std::vector<std::pair<Note*, int> > s_midiNotes;
//! Item L5r2: NotationMidiInput::m_holdingNotesInInputByDuration, of the score whose keys are held (the desktop has one
//! NotationMidiInput for each score open), and the input notes they made: a score opened where another was (the same
//! address) does not take them
const Score* s_holdingNotesInInputByDuration = nullptr;
NoteValList s_heldInputNotes;

//! Item L5r2: the args of "midi-input": the flags (MIDI_INPUT_* of the page's midiInput.ts, added up), then the batch's
//! messages packed as WinMM gives them (status | data1 << 8 | data2 << 16), separated by commas
enum MidiInputFlag {
    MIDI_WRITTEN_PITCH = 1,
    MIDI_START_NOTE_INPUT = 2,
    MIDI_DEFAULT_BY_DURATION = 4,
    MIDI_SHIFT = 8,
};
bool midiInputArgs(const std::string& args, int& flags, std::vector<uint32_t>& messages)
{
    std::istringstream in(args);
    std::string list;
    if (!(in >> flags)) {
        return false;
    }
    in >> list;
    for (const char* p = list.c_str(); *p;) {
        char* end = nullptr;
        const unsigned long value = std::strtoul(p, &end, 10);
        if (end == p) {
            return false;
        }
        messages.push_back(static_cast<uint32_t>(value));
        p = *end == ',' ? end + 1 : end;
    }
    return true;
}

//! Item L5r2: a channel message's kind as muse::midi::Event gives it after toMIDI20: a note on of velocity 0 is a note off
enum class MidiKind {
    NoteOn,
    NoteOff,
    Controller,
    Other,
};
MidiKind midiKindOf(uint32_t message)
{
    const int status = message & 0xF0;
    if (status == 0x90) {
        return ((message >> 16) & 0x7F) ? MidiKind::NoteOn : MidiKind::NoteOff;
    }
    if (status == 0x80) {
        return MidiKind::NoteOff;
    }
    return status == 0xB0 || status == 0xE0 ? MidiKind::Controller : MidiKind::Other;
}

bool realtimeMethod(const Score* score)
{
    const InputState& is = score->inputState();
    return is.usingNoteEntryMethod(NoteEntryMethod::REALTIME_AUTO) || is.usingNoteEntryMethod(NoteEntryMethod::REALTIME_MANUAL);
}

//! Item L5r2: NotationMidiInput::addNoteToScore: the key's note at the input position ("Enter note": Score::addMidiPitch,
//! in the chord before it while other keys are held, or with Shift); a key released in real time takes its note (and
//! its tie) back from the chord at the input position. The note entered, or null.
Note* addNoteToScore(Score* score, uint32_t message, bool released, int flags)
{
    MidiInputEvent inputEv;
    inputEv.pitch = (message >> 8) & 0x7F;
    inputEv.velocity = (message >> 16) & 0x7F;

    score->activeMidiPitches().remove_if([&inputEv](const MidiInputEvent& val) { return inputEv.pitch == val.pitch; });

    const InputState& is = score->inputState();
    if (!is.noteEntryMode() || !is.isValid()) {
        return nullptr;
    }

    score->startCmd(TranslatableString("undoableAction", "Enter note"));
    Note* note = nullptr;
    if (released) {
        if (realtimeMethod(score) && is.cr() && is.cr()->isChord()) {
            if (Note* n = toChord(is.cr())->findNote(inputEv.pitch)) {
                score->deleteItem(n->tieBack());
                score->deleteItem(n);
            }
        }
    } else {
        inputEv.chord = !score->activeMidiPitches().empty();
        //! holding shift while inputting midi will add the new pitch to the prior existing chord
        if (flags & MIDI_SHIFT) {
            EngravingItem* cr = is.lastSegment() ? is.lastSegment()->element(is.track()) : nullptr;
            if (cr && cr->isChord()) {
                inputEv.chord = true;
            }
        }
        note = score->addMidiPitch(inputEv.pitch, inputEv.chord, flags & MIDI_WRITTEN_PITCH);
        score->activeMidiPitches().push_back(inputEv);
    }
    score->endCmd();
    leve::noteInputSelectionNotify(score);
    return note;
}

//! Item L5r2: NotationMidiInput::doProcessEvents, the score's part (the sound is leve_play_midi_input's, the real-time
//! clocks and the metronome the page's): startNoteInputIfNeed (a key pressed with a note or rest selected starts the note
//! input, by the default method, with "When pressing a key, begin note input…" on); by duration the keys held are the
//! input's notes (addNoteEventsToInputState: "playInput" to hear them); in the other methods each key is entered
//! (addNoteToScore), what the input shows is shown (showItem) and the playback goes to the first note (seekElement).
//! Out of note input nothing (the sound preview).
bool midiInput(Score* score, const std::string& args, leve::ActionOut& out)
{
    int flags = 0;
    std::vector<uint32_t> messages;
    if (!midiInputArgs(args, flags, messages)) {
        return false;
    }
    s_midiNotes.clear();
    if (score->noStaves() || messages.empty()) {
        return true;
    }

    //! startNoteInputIfNeed
    if (!leve::noteInputMode(score) && (flags & MIDI_START_NOTE_INPUT)
        && leve::noteInputNoteOrRestSelected(score)
        && std::any_of(messages.begin(), messages.end(), [](uint32_t m) { return midiKindOf(m) == MidiKind::NoteOn; })) {
        //! dispatch("note-input"): NotationActionController::toggleNoteInput, by the default method
        if (flags & MIDI_DEFAULT_BY_DURATION) {
            toggleNoteInputMethod(score, NoteEntryMethod::BY_DURATION, out);
        } else {
            toggleNoteInput(score, out);
        }
    }
    if (!leve::noteInputMode(score)) {
        return true;
    }

    InputState& is = score->inputState();
    if (is.usingNoteEntryMethod(NoteEntryMethod::BY_DURATION)) {
        //! addNoteEventsToInputState
        const staff_idx_t staffIdx = is.staffIdx();
        NoteValList notesOn;
        if (s_holdingNotesInInputByDuration == score && s_heldInputNotes == is.notes()) {
            notesOn = is.notes();
        }
        for (const uint32_t message : messages) {
            const MidiKind kind = midiKindOf(message);
            if (kind == MidiKind::NoteOn) {
                NoteVal nval = score->noteVal((message >> 8) & 0x7F, staffIdx, flags & MIDI_WRITTEN_PITCH);
                nval.velocityOverride = (message >> 16) & 0x7F;
                notesOn.push_back(nval);
                s_holdingNotesInInputByDuration = score;
            } else if (kind == MidiKind::NoteOff) {
                s_holdingNotesInInputByDuration = nullptr;
            }
        }
        if (!notesOn.empty() && notesOn != is.notes()) {
            //! setRestMode(false), setInputNotes, and the notes heard (playNotes)
            is.setRest(false);
            leve::noteInputSetInputNotes(score, notesOn);
            out.playInput = true;
        }
        s_heldInputNotes = is.notes();
        return true;
    }

    for (const uint32_t message : messages) {
        const MidiKind kind = midiKindOf(message);
        if (kind != MidiKind::NoteOn && kind != MidiKind::NoteOff) {
            continue;
        }
        if (Note* note = addNoteToScore(score, message, kind == MidiKind::NoteOff, flags)) {
            s_midiNotes.push_back({ note, static_cast<int>((message >> 16) & 0x7F) });
        }
    }
    if (is.cr()) {
        out.click.show = is.cr();
    }
    if (!s_midiNotes.empty()) {
        out.click.seekTick = s_midiNotes.front().first->tick().ticks();
    }
    return true;
}

//! Item L5r2: NotationMidiInput::doRealtimeAdvance, as the page's clocks call it (the automatic real time's, and the
//! first key's): args "allowRests writtenPitch" (1 or 0). Nothing, and false, out of the real-time methods and note
//! input, or without keys held when rests are not allowed (the page then stops its clock and the metronome); else the
//! metronome's click at the input's tick ("metronome") and "Realtime advance" (Score::realtimeAdvance, the keys held
//! tied on).
bool midiRealtimeAdvance(Score* score, const std::string& args, leve::ActionOut& out)
{
    std::istringstream in(args);
    int allowRests = 1;
    int written = 1;
    in >> allowRests >> written;
    if (!realtimeMethod(score) || !leve::noteInputMode(score) || (!allowRests && score->activeMidiPitches().empty())) {
        return false;
    }
    out.metronomeTick = score->inputState().tick().ticks();
    leve::noteInputRealtimeAdvance(score, written != 0);
    return true;
}

//! NotationActionController::handleNoteAction(note, NoteAddingMode::NextChord), by note name. Item L9d: and with
//! NoteAddingMode::CurrentChord (`chord`), the note added to the chord before the input position
void handleNoteAction(Score* score, int note, bool chord, leve::ActionOut& out, bool insert = false)
{
    startNoteInput(score, out);

    NoteInputParams params;
    if (!score->resolveNoteInputParams(note, chord, params)) {
        return;
    }

    //! Item L9r2: by duration a letter (NoteAddingMode::NextChord) is the note the next duration enters
    if (!chord && !insert && score->inputState().usingNoteEntryMethod(NoteEntryMethod::BY_DURATION)) {
        //! NotationNoteInput::setRestMode(false) and setInputNote, then the input's notes heard (item L9r8: playNotes,
        //! with isPlayPreviewNotesInInputByDuration: the page's)
        score->inputState().setRest(false);
        leve::noteInputSetInputNote(score, params);
        out.playInput = true;
        return;
    }

    //! (NoteAddingMode::InsertChord, item L9r2: "insert-c"… "Insert note")
    leve::noteInputAddNote(score, params, chord, insert);
    //! NotationNoteInput::addNote's showItem(state().cr())
    out.click.show = score->inputState().cr();

    seekAndPlaySelectedElement(score, out);
}

//! Item L9r5: NotationActionController::handleNoteAction(const ActionData&), as the percussion's keys dispatch
//! "note-action" (NotationViewInputController::tryPercussionShortcut: NoteInputParams with the drum's pitch, and the
//! adding mode): args "pitch mode" (0 NextChord, 1 CurrentChord, 2 InsertChord). False when the args are not those.
bool handleDrumNoteAction(Score* score, const std::string& args, leve::ActionOut& out)
{
    std::istringstream in(args);
    int pitch = -1;
    int mode = -1;
    if (!(in >> pitch >> mode) || pitch < 0 || pitch > 127 || mode < 0 || mode > 2) {
        return false;
    }

    startNoteInput(score, out);

    NoteInputParams params;
    params.drumPitch = pitch;

    if (mode == 0 && score->inputState().usingNoteEntryMethod(NoteEntryMethod::BY_DURATION)) {
        //! NotationNoteInput::setRestMode(false) and setInputNote, then the input's notes heard (item L9r8)
        score->inputState().setRest(false);
        leve::noteInputSetInputNote(score, params);
        out.playInput = true;
        return true;
    }

    leve::noteInputAddNote(score, params, mode == 1, mode == 2);
    //! NotationNoteInput::addNote's showItem(state().cr())
    out.click.show = score->inputState().cr();

    seekAndPlaySelectedElement(score, out);
    return true;
}

//! Item L9r5: NotationActionController::addFret and NotationInteraction::addFret ("Enter note at fret %1":
//! Score::cmdAddFret, the fret on the input's string), then seekAndPlaySelectedElement
void addFret(Score* score, int fret, leve::ActionOut& out)
{
    score->startCmd(TranslatableString("undoableAction", "Enter note at fret %1").arg(fret));
    score->cmdAddFret(fret);
    score->endCmd();
    leve::noteInputSelectionNotify(score);
    seekAndPlaySelectedElement(score, out);
}

//! Item L9d: NotationActionController::toggleAccidental
void toggleAccidental(Score* score, AccidentalType type, leve::ActionOut& out)
{
    if (score->selection().isNone()) {
        //! (startNoteInputAllowed: the page's, see leveedit.h)
        startNoteInput(score, out);
    }

    //! (item L9r13: NotationConfiguration::addAccidentalDotsArticulationsToNextNoteEntered)
    if (leve::noteInputMode(score) && leve::noteInputSettings.addAccidentalDotsArticulationsToNextNoteEntered) {
        //! NotationNoteInput::setAccidental
        leve::noteInputSetAccidental(score, type);
    } else {
        leve::noteInputToggleAccidentalForSelection(score, type);
        seekAndPlaySelectedElement(score, out);
    }
}

//! Item L9d: NotationInteraction::putRestToSelection, by note name (the only method the app has: by duration and rhythm
//! it pads a rest, in re-pitch it keeps the chord's duration)
void putRestToSelection(Score* score, leve::ActionOut& out)
{
    InputState& is = score->inputState();
    if (!is.duration().isValid() || is.duration().isZero() || is.duration().isMeasure()) {
        is.setDuration(DurationType::V_QUARTER);
    }

    if (!leve::noteInputMode(score)) {
        startNoteInput(score, out);
    }

    //! NotationInteraction::putRest (its change ends in Score::cmdEnterRest: what the undo stack's stackChanged does after
    //! it, noteInputSelectionNotify). Item L9r2: by duration and rhythm a rest pad (NotationNoteInput::padNote), in
    //! re-pitch a rest of the chord's duration (a measure rest: the input goes on)
    if (is.usingNoteEntryMethod(NoteEntryMethod::BY_DURATION) || is.usingNoteEntryMethod(NoteEntryMethod::RHYTHM)) {
        leve::noteInputPadNote(score, Pad::REST);
    } else if (is.usingNoteEntryMethod(NoteEntryMethod::REPITCH)) {
        if (ChordRest* cr = is.cr()) {
            const TDuration duration = cr->durationType();
            if (duration.isValid() && !duration.isZero()) {
                if (duration.isMeasure()) {
                    is.moveToNextInputPos();
                } else {
                    leve::noteInputPutRest(score, duration);
                    leve::noteInputSelectionNotify(score);
                }
            }
        }
    } else {
        leve::noteInputPutRest(score, is.duration());
        leve::noteInputSelectionNotify(score);
    }
    //! (registerAction with an interaction's function: seekSelectedElement after it)
    seekAndPlaySelectedElement(score, out, false);
}

//! Item L9r5: NotationInteraction::moveStringSelection: the input's string, the one above or below (the tablature
//! drawn upside down the other way), and the note on it in the input's chord selected
void moveStringSelection(Score* score, bool up)
{
    InputState& is = score->inputState();
    Staff* staff = score->staff(track2staff(is.track()));
    int instrStrgs = static_cast<int>(staff->part()->stringData(is.tick(), staff->idx())->strings());
    int delta = (staff->staffType(is.tick())->upsideDown() ? -1 : 1);

    if (up) {
        delta = -delta;
    }

    int strg = is.string() + delta;
    if (strg >= 0 && strg < instrStrgs && strg != is.string()) {
        is.setString(strg);

        const ChordRest* chordRest = is.cr();
        if (chordRest && chordRest->isChord()) {
            const Chord* chord = toChord(chordRest);

            for (Note* note : chord->notes()) {
                if (note->string() == strg) {
                    score->select(note, SelectType::SINGLE, 0);
                    leve::noteInputSelectionNotify(score);
                }
            }
        }
        //! (notifyAboutNoteInputStateChanged: the page's, from the action's answer)
    }
}

void moveLyrics(Score* score, bool up);
void nudgeElement(Score* score, char direction, bool quickly);

// --- Item L9r12: the editing of an element by its grips, as NotationInteraction keeps it (m_editData)

void startEditGrip(Score* score, EngravingItem* element, Grip grip);
void startEditElement(Score* score, EngravingItem* element);
//! (item L10c's text editing, below)
bool textEditing(const Score* score);
void startEditText(Score* score, EngravingItem* element, const PointF& cursorPos);

//! ScoreCallbacks, the view the engraving asks while an element is edited (EditData::view): the element near a point
//! (MuseScoreView::elementNear, within the proximity the last drag set, NotationInteraction::startDrag), and the element
//! edited changed (a slur's anchor moved to another system: changeEditElement)
class EditView : public MuseScoreView
{
public:
    void dataChanged(const RectF&) override {}
    void updateAll() override {}
    void drawBackground(muse::draw::Painter*, const RectF&) const override {}
    double selectionProximity() const override { return m_proximity; }
    void changeEditElement(EngravingItem* newElement) override;
    //! (setDropTarget, the note under a slur's end grip drawn as a drop target, is only a color on the screen: not here)
    //! Item L10g4: Measure::acceptDrop's rectangle, for the drop under way (NotationInteraction::setDropRect)
    void setDropRectangle(const RectF& rect) override;

    double m_proximity = 0.0;
};

EditView s_editView;
//! NotationInteraction::m_editData, and the score of the element edited
EditData s_editData(&s_editView);
Score* s_editScore = nullptr;

//! The editing is over without asking the element (it may be gone)
void forgetEdit()
{
    s_editData.clear();
    s_editScore = nullptr;
}

//! Whether an element of `score` is edited: the element edited is the one selected (NotationInteraction's editing
//! ends when the selection changes, needEndElementEditing, and when the element is destroyed, onElementDestroyed: a
//! destroyed element leaves the selection, Score::onElementDestruction)
bool editValid(const Score* score)
{
    if (!s_editData.element) {
        return false;
    }
    if (s_editScore != score) {
        //! (another notation is shown: the one edited may be closed)
        forgetEdit();
        return false;
    }
    const std::vector<EngravingItem*>& selected = score->selection().elements();
    if (std::find(selected.begin(), selected.end(), s_editData.element) == selected.end()) {
        //! (endEdit: the time anchors a line's grip showed hidden)
        const_cast<Score*>(score)->hideAnchors();
        forgetEdit();
        return false;
    }
    return true;
}

//! Item L10f: how many times the end of an editing moved the undo stack (leve::editEndings)
size_t s_editEndings = 0;

//! NotationInteraction::doEndEditElement
void doEndEditElement()
{
    if (s_editData.element) {
        const UndoStack* stack = s_editScore ? s_editScore->undoStack() : nullptr;
        const auto place = [&]() { return std::make_pair(stack ? stack->currentIndex() : size_t(0), stack ? stack->last() : nullptr); };
        const auto before = place();
        s_editData.element->endEdit(s_editData);
        if (place() != before) {
            ++s_editEndings;
        }
    }
    s_editData.clear();
    s_editScore = nullptr;
}

//! NotationInteraction::drawGripPoints: the grips' rectangles around their positions, in the canvas (a paint sets them
//! on the desktop, before any key or drag reads them; their size is the view's, which only the page's hit takes)
void updateGripRects()
{
    EngravingItem* element = s_editData.element;
    s_editData.grips = element->gripsCount();
    s_editData.grip.resize(s_editData.grips);
    constexpr double GRIP_SIZE = 1.0;
    const RectF rect(-GRIP_SIZE / 2, -GRIP_SIZE / 2, GRIP_SIZE, GRIP_SIZE);
    const EngravingItem* page = element->findAncestor(ElementType::PAGE);
    const PointF pageOffset = page ? page->pos() : element->pos();
    for (RectF& gripRect : s_editData.grip) {
        gripRect = rect.translated(pageOffset);
    }
    if (s_editData.grips) {
        element->updateGrips(s_editData);
    }
}

//! NotationInteraction::startEditGrip(element, grip)
void startEditGrip(Score* score, EngravingItem* element, Grip grip)
{
    if (s_editData.element == element && s_editData.curGrip == grip) {
        return;
    }
    s_editScore = score;
    s_editView.setScore(score);
    s_editData.element = element;
    s_editData.curGrip = grip;
    //! (updateGripAnchorLines: editGripsJson's)
    s_editData.element->startEdit(s_editData);
}

//! NotationInteraction::startEditElement, without the text editing (item L10c)
void startEditElement(Score* score, EngravingItem* element)
{
    if (!element || !element->isEditable() || element->isTextBase()) {
        return;
    }
    if (editValid(score)) {
        return;
    }
    if (element->hasGrips() && !element->isImage()) {
        startEditGrip(score, element, element->defaultGrip());
    } else {
        s_editScore = score;
        s_editView.setScore(score);
        element->startEdit(s_editData);
        s_editData.element = element;
    }
}

//! NotationInteraction::changeEditElement. The app also selects the new element: the editing here lasts while its
//! element is selected (editValid), and the old one may be gone with the layout
void EditView::changeEditElement(EngravingItem* newElement)
{
    if (!newElement || s_editData.element == newElement) {
        return;
    }
    Score* score = s_editScore;
    const Grip currentGrip = s_editData.curGrip;
    const bool gripEditStarted = s_editData.element && currentGrip != Grip::NO_GRIP;
    doEndEditElement();
    if (!score) {
        return;
    }
    score->select(newElement, SelectType::SINGLE, 0);
    if (gripEditStarted) {
        startEditGrip(score, newElement, currentGrip);
    } else {
        startEditElement(score, newElement);
    }
}

//! NotationInteraction's nudgeDistance(editData) and nudgeDistance(editData, raster)
double nudgeDistance(const EditData& editData, double raster)
{
    const double spatium = editData.element->spatium();
    double distance = spatium * MScore::nudgeStep;
    if (editData.element->isBeam()) {
        distance = (editData.modifiers & ControlModifier) ? spatium : (editData.modifiers & AltModifier) ? spatium * 4 : spatium * 0.25;
    } else if (editData.modifiers & ControlModifier) {
        distance = spatium * MScore::nudgeStep10;
    } else if (editData.modifiers & AltModifier) {
        distance = spatium * MScore::nudgeStep50;
    }
    if (raster > 0) {
        raster = editData.element->spatium() / raster;
        if (distance < raster) {
            distance = raster;
        }
    }
    return distance;
}

//! The grip moved by `delta`, or the element when no grip is current (handleKeyPress and nudgeAnchors), in a change
//! named `name`
void nudgeGrip(Score* score, const PointF& delta, double hRaster, double vRaster, const char* name)
{
    EngravingItem* element = s_editData.element;
    s_editData.delta = delta;
    s_editData.evtDelta = s_editData.moveDelta = s_editData.delta;
    s_editData.hRaster = hRaster != 0.0;
    s_editData.vRaster = vRaster != 0.0;
    s_editData.isEditMode = true;

    score->startCmd(TranslatableString("undoableAction", name));
    if (s_editData.curGrip != Grip::NO_GRIP && int(s_editData.curGrip) < s_editData.grips) {
        s_editData.pos = s_editData.grip[int(s_editData.curGrip)].center() + s_editData.delta;
        element->startDragGrip(s_editData);
        element->dragGrip(s_editData);
        element->endDragGrip(s_editData);
    } else {
        element->startDrag(s_editData);
        element->drag(s_editData);
        element->endDrag(s_editData);
    }
    score->endCmd();
    leve::noteInputSelectionNotify(score);
}

//! NotationInteraction::nudgeAnchors ("Nudge"): NotationActionController::move on an element whose grip is edited;
//! `direction` 'l', 'r', 'u' or 'd'
void nudgeAnchors(Score* score, char direction)
{
    updateGripRects();
    //! getVRaster and getHRaster: the grid (MScore's, main.cpp), a quarter spatium on a barline, none on a lyrics line
    const EngravingItem* element = s_editData.element;
    const double raster = element->isBarLine() ? 4.0 : element->isLyricsLineSegment() ? 0.0 : -1.0;
    const double vRaster = raster >= 0 ? raster : MScore::vRaster();
    const double hRaster = raster >= 0 ? raster : MScore::hRaster();
    PointF delta;
    switch (direction) {
    case 'l': delta = PointF(-nudgeDistance(s_editData, hRaster), 0);
        break;
    case 'r': delta = PointF(nudgeDistance(s_editData, hRaster), 0);
        break;
    case 'u': delta = PointF(0, -nudgeDistance(s_editData, vRaster));
        break;
    default: delta = PointF(0, nudgeDistance(s_editData, vRaster));
        break;
    }
    nudgeGrip(score, delta, hRaster, vRaster, "Nudge");
}

//! NotationInteraction::editElement and handleKeyPress for a key while an element is edited (the arrows, Tab and
//! Shift+Tab, Home: what isEditAllowed lets through), `args` "<key> <modifiers>": the key "left", "right", "up",
//! "down", "tab", "backtab" or "home", the modifiers 1 Shift, 2 Ctrl and 4 Alt. False when nothing is edited.
bool editKey(Score* score, const std::string& args)
{
    if (!editValid(score)) {
        return false;
    }
    std::istringstream in(args);
    std::string name;
    int mods = 0;
    in >> name >> mods;
    static const std::map<std::string, int> KEYS = {
        { "left", Key_Left }, { "right", Key_Right }, { "up", Key_Up }, { "down", Key_Down }, { "tab", Key_Tab },
        { "backtab", Key_Backtab }, { "home", Key_Home },
    };
    const auto found = KEYS.find(name);
    if (found == KEYS.end()) {
        return false;
    }
    const int key = found->second;
    KeyboardModifiers modifiers = NoModifier;
    if (mods & 1) {
        modifiers |= ShiftModifier;
    }
    if (mods & 2) {
        modifiers |= ControlModifier;
    }
    if (mods & 4) {
        modifiers |= AltModifier;
    }
    const bool arrow = key == Key_Left || key == Key_Right || key == Key_Up || key == Key_Down;

    EngravingItem* editElem = s_editData.element;
    s_editData.modifiers = modifiers;
    s_editData.key = key;
    s_editData.s = String();
    updateGripRects();

    //! needStartEditGrip
    if (editElem->hasGrips() && s_editData.curGrip == Grip::NO_GRIP && arrow) {
        s_editData.curGrip = editElem->defaultGrip();
    }

    //! handleKeyPress: "Keystroke edit", the element's own edit first (a slur's end moved by Shift and an arrow, Home)
    score->startCmd(TranslatableString("undoableAction", "Keystroke edit"));
    if (editElem->edit(s_editData)) {
        score->endCmd();
        leve::noteInputSelectionNotify(score);
        return true;
    }
    score->endCmd(true);

    if (modifiers & AltModifier) {
        return true;
    }

    const double vRaster = editElem->isBeam() ? 4 : MScore::vRaster();
    const double hRaster = editElem->isBeam() ? 4 : MScore::hRaster();
    PointF delta;
    switch (key) {
    case Key_Tab:
        if (editElem->hasGrips()) {
            editElem->nextGrip(s_editData);
        }
        return true;
    case Key_Backtab:
        if (editElem->hasGrips()) {
            editElem->prevGrip(s_editData);
        }
        return true;
    case Key_Left:
        delta = PointF(-nudgeDistance(s_editData, hRaster), 0);
        break;
    case Key_Right:
        delta = PointF(nudgeDistance(s_editData, hRaster), 0);
        break;
    case Key_Up:
        delta = PointF(0, -nudgeDistance(s_editData, vRaster));
        break;
    case Key_Down:
        delta = PointF(0, nudgeDistance(s_editData, vRaster));
        break;
    default:
        return true;
    }
    nudgeGrip(score, delta, hRaster, vRaster, "Keystroke edit");
    return true;
}

//! A point of the page given as "page x y" (the units of leve_page_json), in the canvas, as clickOf
bool canvasPointOf(const Score* score, std::istringstream& in, PointF& pos)
{
    int page = -1;
    double x = 0.0;
    double y = 0.0;
    if (!(in >> page >> x >> y) || page < 0 || page >= static_cast<int>(score->npages())) {
        return false;
    }
    const double scale = DPI / muse::draw::DrawData::CANVAS_DPI;
    pos = score->pages().at(page)->pos() + PointF(x * scale, y * scale);
    return true;
}

//! A press on a grip of the element edited, and the drag that may follow (NotationViewInputController::
//! mousePress_considerGrip: startEditGrip; then NotationInteraction::startDrag, drag for each move of the mouse and
//! endDrag, "Drag element(s)"), `args` "<grip> <proximity> <modifiers> <page x y of the press> [<page x y> …]": the
//! grip pressed, the proximity of the view (NotationConfiguration::selectionProximity's half, in the units of
//! leve_page_json), the modifiers as editKey's, and the points the mouse went through. With only the press, the grip
//! becomes the current one. False when nothing is edited or the grip is not the element's.
bool editDrag(Score* score, const std::string& args, bool* dragged)
{
    *dragged = false;
    if (!editValid(score)) {
        return false;
    }
    std::istringstream in(args);
    int grip = -1;
    double proximity = 0.0;
    int mods = 0;
    in >> grip >> proximity >> mods;
    std::vector<PointF> points;
    for (PointF pos; canvasPointOf(score, in, pos);) {
        points.push_back(pos);
    }
    if (grip < 0 || grip >= s_editData.element->gripsCount() || points.empty()) {
        return false;
    }
    startEditGrip(score, s_editData.element, Grip(grip));
    if (points.size() < 2) {
        return true;
    }
    *dragged = true;

    KeyboardModifiers modifiers = NoModifier;
    if (mods & 1) {
        modifiers |= ShiftModifier;
    }
    if (mods & 2) {
        modifiers |= ControlModifier;
    }
    if (mods & 4) {
        modifiers |= AltModifier;
    }

    //! startDrag
    s_editData.modifiers = modifiers;
    score->startCmd(TranslatableString("undoableAction", "Drag element(s)", nullptr, 1));
    s_editView.m_proximity = proximity * DPI / muse::draw::DrawData::CANVAS_DPI;
    updateGripRects();
    s_editData.element->startDragGrip(s_editData);

    //! drag, at each point (NotationViewInputController::mouseMoveEvent: Shift drags only up and down, Ctrl only
    //! sideways; the element offset, startDragElements', the selected element's; the grid with
    //! the Properties panel's "Snap to grid" on, NotationConfiguration::isSnappedToGrid: modifiers & 8, item L10h)
    const bool snap = mods & 8;
    EditData dragData(&s_editView);
    const PointF beginMove = points.front();
    const PointF elementOffset = s_editData.element->offset();
    dragData.pos = beginMove;
    for (size_t k = 1; k < points.size(); ++k) {
        const PointF toPos = points[k];
        const PointF normalizedBegin = beginMove - elementOffset;
        PointF delta = toPos - normalizedBegin;
        PointF evtDelta = toPos - dragData.pos;
        PointF moveDelta = delta - elementOffset;
        if (mods & 1) {
            delta.setX(dragData.delta.x());
            moveDelta.setX(dragData.moveDelta.x());
            evtDelta.setX(0.0);
        } else if (mods & 2) {
            delta.setY(dragData.delta.y());
            moveDelta.setY(dragData.moveDelta.y());
            evtDelta.setY(0.0);
        }
        dragData.lastPos = dragData.pos;
        dragData.hRaster = snap;
        dragData.vRaster = snap;
        dragData.delta = delta;
        dragData.moveDelta = moveDelta;
        dragData.evtDelta = evtDelta;
        dragData.pos = toPos;
        dragData.modifiers = modifiers;
        dragData.isEditMode = true;
        dragData.curGrip = s_editData.curGrip;
        dragData.delta = evtDelta;
        dragData.moveDelta = dragData.delta - elementOffset;
        dragData.addData(s_editData.getData(s_editData.element));
        s_editData.element->dragGrip(dragData);
        score->update();
    }

    //! endDrag (doEndDrag, apply)
    s_editData.element->endDragGrip(s_editData);
    s_editData.element->endEdit(s_editData);
    score->endCmd();
    leve::noteInputSelectionNotify(score);
    return true;
}

//! Item L9d: NotationActionController::move(MoveDirection::Up or Down, quickly): what the app can move of it
bool movePitch(Score* score, bool up, bool quickly, leve::ActionOut& out)
{
    const bool previousSelectionExists = score->selection().currentCR();
    if (score->selection().isNone() && previousSelectionExists) {
        //! moveSelection(direction, MoveSelectionType::EngravingItem) moves only left and right: nothing up or down, and
        //! nothing selected to seek nor hear
        return true;
    }

    const EngravingItem* selectedElement = score->selection().element();
    if (selectedElement && ((!quickly && selectedElement->isLyrics()) || selectedElement->isTextBase()
                            || selectedElement->isArticulationFamily())) {
        //! Item L9r6: NotationInteraction::moveLyrics (the verse above or below) and nudge (with Ctrl, a lyric too),
        //! then seekAndPlaySelectedElement(playChord false)
        if (!quickly && selectedElement->isLyrics()) {
            moveLyrics(score, up);
        } else {
            nudgeElement(score, up ? 'u' : 'd', quickly);
        }
        seekAndPlaySelectedElement(score, out);
        return true;
    }
    if (selectedElement && selectedElement->hasGrips() && leve::editGripStarted(score)) {
        //! Item L9r12: NotationInteraction::nudgeAnchors, then seekAndPlaySelectedElement(playChord false)
        nudgeAnchors(score, up ? 'u' : 'd');
        seekAndPlaySelectedElement(score, out);
        return true;
    }
    if (leve::noteInputMode(score) && score->inputState().usingNoteEntryMethod(NoteEntryMethod::BY_DURATION)) {
        //! Item L9r2: NotationActionController::moveInputNotes (setRestMode(false); item L9r8: the input's notes heard),
        //! and nothing sought
        score->inputState().setRest(false);
        leve::noteInputMoveInputNotes(score, up, quickly ? UpDownMode::OCTAVE : UpDownMode::DIATONIC);
        out.playInput = true;
        return true;
    }
    if (leve::noteInputMode(score) && score->inputState().staffGroup() == StaffGroup::TAB) {
        //! Item L9r5: NotationInteraction::movePitch by octave (quickly), then moveSelection(MoveSelectionType::String),
        //! and nothing sought
        if (quickly) {
            leve::noteInputMovePitch(score, up, UpDownMode::OCTAVE);
        }
        moveStringSelection(score, up);
        return true;
    }
    if (score->selection().isNone()) {
        //! selectFirstElement(false), as the "first-element" action
        leve::selectionAction(score, "first-element", out.click);
    } else {
        //! NotationInteraction::movePitch
        leve::noteInputMovePitch(score, up, quickly ? UpDownMode::OCTAVE : UpDownMode::CHROMATIC);
    }

    //! seekAndPlaySelectedElement(playChord false)
    seekAndPlaySelectedElement(score, out);
    return true;
}

//! Item L9d: NotationActionController::changeVoice
void changeVoice(Score* score, voice_idx_t voice, leve::ActionOut& out)
{
    if (score->selection().isNone()) {
        //! (startNoteInputAllowed: the page's, see leveedit.h)
        startNoteInput(score, out);
    }

    //! NotationNoteInput::setCurrentVoice
    leve::noteInputSetVoice(score, voice);

    if (!leve::noteInputMode(score)) {
        leve::noteInputChangeVoice(score, voice);
    }
}

//! Item L9e: NotationActionController::addTie
void addTie(Score* score, leve::ActionOut& out)
{
    if (leve::noteInputMode(score)) {
        //! NotationNoteInput::addTie (Score::cmdAddTie makes its change itself; what the undo stack's stackChanged does
        //! after it, noteInputSelectionNotify)
        score->cmdAddTie();
        leve::noteInputSelectionNotify(score);
        leve::checkAndShowError();
        seekAndPlaySelectedElement(score, out);
        return;
    }

    //! NotationInteraction::addTieToSelection (Score::cmdToggleTie makes its change itself)
    Tie* newTie = score->cmdToggleTie();
    leve::noteInputSelectionNotify(score);

    if (newTie && newTie->tieJumpPoints() && newTie->tieJumpPoints()->size() > 1) {
        //! selectAndStartEditIfNeeded: its front segment selected, and edited (item L9r12)
        EngravingItem* element = newTie->segmentsEmpty() ? static_cast<EngravingItem*>(newTie) : newTie->frontSegment();
        score->select(element, SelectType::SINGLE, 0);
        leve::noteInputSelectionNotify(score);
        if (element->needStartEditingAfterSelecting()) {
            startEditElement(score, element);
        }
    }
}

//! Item L9e: NotationNoteInput::addSlur: the input's slur, which the notes entered next make longer (Score::cmdAddPitch
//! and putNote), its front segment drawn selected
void noteInputAddSlur(Score* score, Slur* slur)
{
    score->inputState().setSlur(slur);

    if (slur) {
        const std::vector<SpannerSegment*>& slurSpannerSegments = slur->spannerSegments();
        if (!slurSpannerSegments.empty()) {
            slurSpannerSegments.front()->setSelected(true);
        }
    }
}

//! Item L9e: NotationInteraction::doAddSlur(firstItem, secondItem, slurTemplate)
void doAddSlur(Score* score, EngravingItem* firstItem, EngravingItem* secondItem, const Slur* slurTemplate)
{
    ChordRest* firstChordRest = nullptr;
    ChordRest* secondChordRest = nullptr;

    Measure* meas = firstItem ? firstItem->findMeasure() : nullptr;
    bool header = meas && meas->header() && firstItem->tick() == meas->tick() && !firstItem->isChordRest();

    if (firstItem && secondItem
        && ((firstItem->isBarLine() != secondItem->isBarLine()) || (header && secondItem->isChordRest()))) {
        const bool outgoing = firstItem->isChordRest();
        const EngravingItem* otherElement = outgoing ? secondItem : firstItem;
        ChordRest* cr = outgoing ? toChordRest(firstItem) : toChordRest(secondItem);

        // Check that cr and otherElement are part of the same repeat section
        Segment* seg1 = toSegment(firstItem->findAncestor(ElementType::SEGMENT));
        Segment* seg2 = toSegment(secondItem->findAncestor(ElementType::SEGMENT));

        bool differentRepeatSegments = segmentsAreInDifferentRepeatSegments(seg1, seg2);
        bool validBarline = isValidBarLineForRepeatSection(seg1, seg2);

        if (!cr || (!header && (differentRepeatSegments && !validBarline))) {
            return;
        }

        Slur* partialSlur = slurTemplate ? slurTemplate->clone() : Factory::createSlur(score->dummy());
        if (outgoing) {
            partialSlur->undoSetOutgoing(true);
            firstChordRest = toChordRest(cr);
            const Measure* endMeas = otherElement->findMeasure();
            ChordRest* endCr = endMeas->lastChordRest(otherElement->track());
            secondChordRest = endCr;
        } else {
            partialSlur->undoSetIncoming(true);
            secondChordRest = toChordRest(cr);
            const Measure* startMeas = otherElement->findMeasure();
            if (otherElement->isBarLine()) {
                if (toBarLine(otherElement)->barLineType() == BarLineType::END_REPEAT) {
                    startMeas = startMeas->nextMeasure();
                }
            }
            ChordRest* startCr = startMeas->firstChordRest(otherElement->track());
            firstChordRest = startCr;
        }
        slurTemplate = partialSlur;
    } else {
        firstChordRest = toChordRest(firstItem);
        secondChordRest = toChordRest(secondItem);
    }

    Slur* slur = firstChordRest->slur(secondChordRest);
    if (!slur || slur->slurDirection() != DirectionV::AUTO) {
        slur = score->addSlur(firstChordRest, secondChordRest, slurTemplate);
    }
    //! (a hammer-on or pull-off replacing the slur: not "add-slur"'s)

    if (leve::noteInputMode(score)) {
        noteInputAddSlur(score, slur);
    } else if (!secondItem) {
        SlurSegment* segment = slur->frontSegment();
        //! select({ segment }, SelectType::SINGLE), and startEditGrip(segment, Grip::END) (item L9r12)
        score->select(segment, SelectType::SINGLE, 0);
        startEditGrip(score, segment, Grip::END);
    }
}

//! Item L9e: NotationInteraction::doAddSlur(slurTemplate), with no template ("Add slur": NotationInteraction::startEdit
//! and apply). Item L10g: with the palette's slur as the template (Palette's applyPaletteElement, inside its command)
void doAddSlur(Score* score, const Slur* slurTemplate = nullptr)
{
    score->startCmd(TranslatableString("undoableAction", "Add slur"));

    ChordRest* firstChordRest = nullptr;
    ChordRest* secondChordRest = nullptr;
    const auto& sel = score->selection();
    auto el = sel.uniqueElements();

    if (sel.isRange()) {
        track_idx_t startTrack = staff2track(sel.staffStart());
        track_idx_t endTrack = staff2track(sel.staffEnd());
        for (track_idx_t track = startTrack; track < endTrack; ++track) {
            firstChordRest = nullptr;
            secondChordRest = nullptr;
            for (EngravingItem* e : el) {
                if (e->track() != track) {
                    continue;
                }
                if (e->isNote()) {
                    e = toNote(e)->chord();
                }
                if (!e->isChord()) {
                    continue;
                }
                ChordRest* cr = toChordRest(e);
                if (!firstChordRest || firstChordRest->tick() > cr->tick()) {
                    firstChordRest = cr;
                }
                if (!secondChordRest || secondChordRest->tick() < cr->tick()) {
                    secondChordRest = cr;
                }
            }

            bool firstCrTrill = firstChordRest && firstChordRest->isChord() && toChord(firstChordRest)->isTrillCueNote();
            bool secondCrTrill = secondChordRest && secondChordRest->isChord() && toChord(secondChordRest)->isTrillCueNote();

            if (firstChordRest && (firstChordRest != secondChordRest)
                && !(firstCrTrill || secondCrTrill)) {
                doAddSlur(score, firstChordRest, secondChordRest, slurTemplate);
            }
        }
    } else if (sel.isSingle()) {
        if (sel.element()->isNote() && !toNote(sel.element())->isTrillCueNote()) {
            doAddSlur(score, toNote(sel.element())->chord(), nullptr, slurTemplate);
        }
        //! (a slur segment selected: only a hammer-on or pull-off's)
    } else {
        EngravingItem* firstItem = nullptr;
        EngravingItem* secondItem = nullptr;
        for (EngravingItem* e : el) {
            if (e->isNote()) {
                e = toNote(e)->chord();
            }

            Measure* meas = e->findMeasure();
            bool header = meas && meas->header() && e->tick() == meas->tick();

            if (!e->isChord() && !e->isBarLine() && !header) {
                continue;
            }

            if (!firstItem || e->isBefore(firstItem)) {
                firstItem = e;
            }
            if (!secondItem || secondItem->isBefore(e)) {
                secondItem = e;
            }
        }

        if (firstChordRest == secondItem && (!firstItem || firstItem->isChordRest())) {
            ChordRestNavigateOptions options;
            options.disableOverRepeats = true;
            secondItem = nextChordRest(toChordRest(firstItem), options);
        }

        bool firstCrTrill = firstItem && firstItem->isChord() && toChord(firstItem)->isTrillCueNote();
        bool secondCrTrill = secondItem && secondItem->isChord() && toChord(secondItem)->isTrillCueNote();

        if (firstItem && secondItem && (firstItem->isChordRest() || secondItem->isChordRest()) && !(firstCrTrill || secondCrTrill)) {
            doAddSlur(score, firstItem, secondItem, slurTemplate);
        }
    }

    score->endCmd();
    leve::noteInputSelectionNotify(score);
}

//! Item L9e: NotationActionController::addSlur
void addSlur(Score* score)
{
    if (leve::noteInputMode(score) && score->inputState().slur()) {
        //! NotationNoteInput::resetSlur
        Slur* slur = score->inputState().slur();
        score->deselect(slur);
        noteInputAddSlur(score, nullptr);
        return;
    }

    //! NotationInteraction::addSlurToSelection
    if (score->selection().isNone()) {
        return;
    }
    doAddSlur(score);
}

//! Item L9e: NotationActionController::doubleNoteInputDuration and halveNoteInputDuration
void doubleNoteInputDuration(Score* score, bool halve)
{
    if (leve::noteInputMode(score)) {
        leve::noteInputDoubleDuration(score, halve);
    } else {
        //! NotationInteraction::increaseDecreaseDuration(-1 or 1, false)
        leve::noteInputIncDecDuration(score, halve ? 1 : -1, false);
    }
}

//! Item L9f: TupletOptions (notationtypes.h), as NotationActionController::putTuplet(int tupletCount) fills it
struct TupletOptions {
    Fraction ratio;
    TupletNumberType numberType = TupletNumberType::SHOW_NUMBER;
    TupletBracketType bracketType = TupletBracketType::AUTO_BRACKET;
    bool autoBaseLen = false;
};

//! Item L9f: NotationInteraction::canAddTupletToSelectedChordRests
bool canAddTupletToSelectedChordRests(const Score* score)
{
    for (ChordRest* chordRest : score->getSelectedChordRests()) {
        if (chordRest->isGrace() || (chordRest->isChord() && toChord(chordRest)->isTrillCueNote())) {
            continue;
        }

        if (chordRest->durationType() < TDuration(DurationType::V_512TH)
            && chordRest->durationType() != TDuration(DurationType::V_MEASURE)) {
            return false;
        }
    }

    return true;
}

//! Item L9f: NotationNoteInput::addTuplet ("Add tuplet": startEdit and apply). The Braille panel's (levenoteinput.cpp,
//! leve::noteInputAddTuplet) gives its own ratio and the default number and bracket; this one takes the options.
void addTupletInNoteInput(Score* score, const TupletOptions& options)
{
    const InputState& inputState = score->inputState();

    score->startCmd(TranslatableString("undoableAction", "Add tuplet"));
    score->expandVoice();
    ChordRest* chordRest = inputState.cr();
    if (chordRest) {
        Fraction ratio = options.ratio;
        if (options.autoBaseLen) {
            ratio.setDenominator(Tuplet::computeTupletDenominator(ratio.numerator(), inputState.ticks()));
        }
        score->changeCRlen(chordRest, inputState.duration());
        score->addTuplet(chordRest, ratio, options.numberType, options.bracketType);
    }
    score->endCmd();
    leve::noteInputSelectionNotify(score);
}

//! Item L9f: NotationInteraction::addTupletToSelectedChordRests ("Add tuplet")
void addTupletToSelectedChordRests(Score* score, const TupletOptions& options)
{
    if (score->selection().isNone()) {
        return;
    }

    score->startCmd(TranslatableString("undoableAction", "Add tuplet"));

    for (ChordRest* chordRest : score->getSelectedChordRests()) {
        if (!chordRest->isGrace() && !(chordRest->isChord() && toChord(chordRest)->isTrillCueNote())) {
            Fraction ratio = options.ratio;
            if (options.autoBaseLen) {
                ratio.setDenominator(Tuplet::computeTupletDenominator(ratio.numerator(), chordRest->ticks()));
            }
            score->addTuplet(chordRest, ratio, options.numberType, options.bracketType);
        }
    }

    score->endCmd();
    leve::noteInputSelectionNotify(score);
}

//! Item L9f: NotationActionController::putTuplet(int tupletCount) and putTuplet(const TupletOptions&). The error the
//! desktop shows (interactive()->error) goes to the page by its English title, as the announcements do.
void putTuplet(Score* score, const TupletOptions& options, leve::ActionOut& out)
{
    if (!canAddTupletToSelectedChordRests(score)) {
        //! interactive()->error(trc("notation", "Cannot create tuplet"), trc("notation", "Note value is too short"))
        out.error = "Cannot create tuplet";
        return;
    }

    if (leve::noteInputMode(score)) {
        addTupletInNoteInput(score, options);
    } else {
        addTupletToSelectedChordRests(score, options);
    }
}

void putTuplet(Score* score, int tupletCount, leve::ActionOut& out)
{
    TupletOptions options;
    options.ratio.setNumerator(tupletCount);
    options.ratio.setDenominator(2);
    options.autoBaseLen = true;
    // get the bracket type from score style settings
    options.bracketType = static_cast<TupletBracketType>(score->style().styleV(Sid::tupletBracketType).toInt());
    options.numberType = static_cast<TupletNumberType>(score->style().styleV(Sid::tupletNumberType).toInt());
    putTuplet(score, options, out);
}

//! Item L9f2: TupletDialog::apply (src/notationscene/widgets/tupletdialog.cpp): the ratio of its two spin boxes (1 to
//! 9999 each), and the number and the bracket of its radio buttons, dispatched as "custom-tuplet" with these options
//! (autoBaseLen stays false: the denominator is the one chosen). The page's args: "actual normal number bracket", the
//! number (0 number, 1 ratio, 2 none) and the bracket (0 auto, 1 bracket, 2 none) as the enums' values. False when the
//! args are not that.
bool customTuplet(Score* score, const std::string& args, leve::ActionOut& out)
{
    std::istringstream in(args);
    int actual = 0;
    int normal = 0;
    int number = -1;
    int bracket = -1;
    in >> actual >> normal >> number >> bracket;
    if (in.fail() || actual < 1 || actual > 9999 || normal < 1 || normal > 9999 || number < 0
        || number > static_cast<int>(TupletNumberType::NO_TEXT) || bracket < 0
        || bracket > static_cast<int>(TupletBracketType::SHOW_NO_BRACKET)) {
        return false;
    }

    TupletOptions options;
    options.ratio = Fraction(actual, normal);
    options.numberType = static_cast<TupletNumberType>(number);
    options.bracketType = static_cast<TupletBracketType>(bracket);
    putTuplet(score, options, out);
    return true;
}

//! Item L9g: MuseScore's clipboard as the page's worker keeps it ("<MIME type>\n<data>", ActionOut's clipboard), for
//! Score::cmdPaste as the desktop gives it the system's (QMimeDataAdapter): one format, or none when it is empty
class ClipboardMimeData : public IMimeData
{
public:
    explicit ClipboardMimeData(const std::string& clipboard)
    {
        const size_t lineEnd = clipboard.find('\n');
        if (lineEnd == std::string::npos) {
            return;
        }
        m_type = clipboard.substr(0, lineEnd);
        m_data = muse::ByteArray(clipboard.data() + lineEnd + 1, clipboard.size() - lineEnd - 1);
        if (m_type == IMAGE_FORMAT) {
            //! Item L9r9: an image from another program (QMimeData::hasImage), which the page gives as a PNG in base64
            const std::string png = fromBase64(clipboard.substr(lineEnd + 1));
            m_image = muse::ByteArray(png.data(), png.size());
        }
    }

    std::vector<std::string> formats() const override
    {
        return m_type.empty() ? std::vector<std::string>() : std::vector<std::string> { m_type };
    }

    bool hasFormat(const std::string& mimeType) const override { return !m_type.empty() && mimeType == m_type; }
    muse::ByteArray data(const std::string& mimeType) const override { return hasFormat(mimeType) ? m_data : muse::ByteArray(); }
    //! Item L9r9: an image comes only from another program; QMimeDataAdapter::imageData gives Qt's image, here a
    //! Pixmap that keeps the PNG's bytes (LeveImageProvider::createPixmap), which saveAsPng writes back
    bool hasImage() const override { return !m_image.empty(); }
    std::shared_ptr<muse::draw::Pixmap> imageData() const override
    {
        return hasImage() ? leve::LeveImageProvider().createPixmap(m_image) : nullptr;
    }

    //! Item L9r9: the page's MIME type for an image pasted from another program ("image/png\n<base64 of the PNG>")
    static constexpr const char* IMAGE_FORMAT = "image/png";

    //! QByteArray::fromBase64, as leveaudiosettings.cpp's: the standard alphabet, other characters skipped, '=' ends it
    //! (item L10b: Add > Image's file comes in base64 too)
    static std::string fromBase64(const std::string& text)
    {
        std::string result;
        unsigned int buffer = 0;
        int bits = 0;
        for (const char c : text) {
            int v;
            if (c >= 'A' && c <= 'Z') {
                v = c - 'A';
            } else if (c >= 'a' && c <= 'z') {
                v = c - 'a' + 26;
            } else if (c >= '0' && c <= '9') {
                v = c - '0' + 52;
            } else if (c == '+') {
                v = 62;
            } else if (c == '/') {
                v = 63;
            } else if (c == '=') {
                break;
            } else {
                continue;
            }
            buffer = (buffer << 6) | static_cast<unsigned int>(v);
            bits += 6;
            if (bits >= 8) {
                bits -= 8;
                result.push_back(static_cast<char>((buffer >> bits) & 0xFF));
            }
        }
        return result;
    }

private:
    std::string m_type;
    muse::ByteArray m_data;
    muse::ByteArray m_image;
};

//! Item L9g: NotationInteraction::copySelection (no text is edited in the app): the selection's MIME data into `out`,
//! for the page's worker to keep as the clipboard (QApplication::clipboard()->setMimeData)
void copySelection(Score* score, leve::ActionOut& out)
{
    //! NotationSelection::canCopy
    if (score->selection().isNone() || !score->selection().canCopy()) {
        leve::checkAndShowError();
        return;
    }

    //! NotationSelection::qMimeData
    const String mimeType = score->selection().mimeType();
    if (mimeType.isEmpty()) {
        return;
    }
    const muse::ByteArray data = score->selection().mimeData();
    out.copied = true;
    out.clipboard = mimeType.toStdString() + "\n" + std::string(reinterpret_cast<const char*>(data.constData()), data.size());
}

//! Item L9g: NotationInteraction::pasteSelection(scale 1) ("Paste": startEdit, then apply or rollback), with the
//! clipboard the page's worker keeps, and NotationActionController::pasteSelection's seekAndPlaySelectedElement
//! (DONT_PLAY_CHORD)
//! (item L9r4: with the scale of NotationActionController::resolvePastingScale, and swapSelection's without the seek)
void pasteSelection(Score* score, const std::string& clipboard, leve::ActionOut& out, const Fraction& scale = Fraction(1, 1),
                    bool seekAndPlay = true)
{
    score->startCmd(TranslatableString("undoableAction", "Paste"));

    const ClipboardMimeData mimeData(clipboard);
    const bool succeeded = score->cmdPaste(&mimeData, nullptr, scale);

    if (succeeded) {
        score->endCmd();
        leve::noteInputSelectionNotify(score);
        if (EngravingItem* pastedElement = score->selection().element()) {
            //! selectAndStartEditIfNeeded: a spanner's front segment selected (the app edits no element yet, so none
            //! starts editing: needStartEditingAfterSelecting, item L9r)
            if (pastedElement->isSpanner() && !toSpanner(pastedElement)->segmentsEmpty()) {
                pastedElement = toSpanner(pastedElement)->frontSegment();
            }
            score->select(pastedElement, SelectType::SINGLE, 0);
            leve::noteInputSelectionNotify(score);
        }
    } else {
        score->endCmd(true);
    }

    leve::checkAndShowError();

    if (seekAndPlay) {
        seekAndPlaySelectedElement(score, out);
    }
}

//! Item L9r4: NotationActionController::resolvePastingScale (Default, Half, Double; Special by the note input's duration)
Fraction pastingScale(Score* score, const std::string& code)
{
    if (code == PASTE_HALF) {
        return Fraction(1, 2);
    }
    if (code == PASTE_DOUBLE) {
        return Fraction(2, 1);
    }
    Fraction scale(1, 1);
    if (code == PASTE_SPECIAL) {
        const Fraction duration = score->inputState().duration().fraction();
        if (duration.isValid() && !duration.isZero()) {
            scale = duration * 4;
            scale.reduce();
        }
    }
    return scale;
}

//! Item L9r4: NotationInteraction::swapSelection: the selection's data kept, the clipboard pasted (no seek nor sound:
//! pasteSelection of the interaction), and the old selection on the clipboard, with the MIME type of the selection then;
//! then registerAction's seekSelectedElement (PlayMode::NoPlay)
void swapSelection(Score* score, const std::string& clipboard, leve::ActionOut& out)
{
    //! NotationSelection::canCopy (no error shown)
    if (score->selection().isNone() || !score->selection().canCopy()) {
        return;
    }
    const muse::ByteArray oldSelection = score->selection().mimeData();

    pasteSelection(score, clipboard, out, Fraction(1, 1), false);

    const String mimeType = score->selection().mimeType();
    out.copied = true;
    out.clipboard = mimeType.toStdString() + "\n"
                    + std::string(reinterpret_cast<const char*>(oldSelection.constData()), oldSelection.size());
    seekAndPlaySelectedElement(score, out, false);
}

//! Item L42b: args "<measure> <first staff> <staff after the last>" for each place, the measures counted from 0 as they
//! are (not as the multimeasure rests show them). What one does in the desktop with a measure whose notes last half of
//! its time signature: its actual duration made the nominal one (MeasurePropertiesDialog::apply), its notes selected,
//! Copy, and "Paste double duration" over them; all of it one step to undo, and the clipboard and the selection filter
//! left alone. The ties with the measures beside it, which the paste takes off, are put back.
bool doubleMeasures(Score* score, const std::string& args)
{
    UndoStack* stack = score->undoStack();
    const size_t commands = stack->currentIndex();
    const SelectionFilter filter = score->selectionFilter();
    score->selectionFilter() = SelectionFilter();

    const auto put = [score](Note* from, Note* to) {
        Tie* tie = Factory::createTie(score->dummy());
        tie->setStartNote(from);
        tie->setEndNote(to);
        tie->setTrack(from->track());
        tie->setTick(from->chord()->segment()->tick());
        tie->setTicks(to->chord()->segment()->tick() - from->chord()->segment()->tick());
        score->undoAddElement(tie);
    };
    //! The chord of a track that begins, or ends, at a tick of the measure
    const auto chordAt = [](const Measure* measure, track_idx_t track, const Fraction& tick, bool ends) -> Chord* {
        for (Segment* s = measure->first(SegmentType::ChordRest); s; s = s->next(SegmentType::ChordRest)) {
            EngravingItem* e = s->element(track);
            if (e && e->isChord() && (ends ? toChord(e)->endTick() : s->tick()) == tick) {
                return toChord(e);
            }
        }
        return nullptr;
    };
    struct Tied {
        track_idx_t track;
        Note* other;
        int pitch;
        bool before;
    };

    bool done = true;
    bool any = false;
    std::istringstream in(args);
    int index = 0;
    int first = 0;
    int last = 0;
    while (in >> index >> first >> last) {
        Measure* measure = score->firstMeasure();
        for (int i = 0; measure && i < index; ++i) {
            measure = measure->nextMeasure();
        }
        if (!measure || first < 0 || last <= first || static_cast<size_t>(last) > score->nstaves()) {
            done = false;
            break;
        }
        const Fraction whole = measure->timesig();
        const Fraction half = whole / 2;
        const Fraction start = measure->tick();
        std::vector<Tied> ties;
        for (track_idx_t track = first * VOICES; track < static_cast<track_idx_t>(last) * VOICES; ++track) {
            if (const Chord* chord = chordAt(measure, track, start, false)) {
                for (const Note* note : chord->notes()) {
                    if (const Tie* tie = note->tieBack(); tie && tie->startNote()) {
                        ties.push_back({ track, tie->startNote(), note->pitch(), true });
                    }
                }
            }
            if (const Chord* chord = chordAt(measure, track, start + half, true)) {
                for (const Note* note : chord->notes()) {
                    if (const Tie* tie = note->tieFor(); tie && tie->endNote() && tie->endNote()->chord()->measure() != measure) {
                        ties.push_back({ track, tie->endNote(), note->pitch(), false });
                    }
                }
            }
        }

        score->startCmd(TranslatableString("undoableAction", "Increase duration"));
        if (measure->ticks() != whole) {
            measure->adjustToLen(whole);
        }
        Segment* from = score->tick2segment(start, true, SegmentType::ChordRest);
        Segment* to = score->tick2segment(start + half, true, SegmentType::ChordRest);
        bool pasted = false;
        if (measure->ticks() == whole && from && to) {
            score->deselectAll();
            score->selection().setRange(from, to, static_cast<staff_idx_t>(first), static_cast<staff_idx_t>(last));
            score->selection().updateSelectedElements();
            if (score->selection().canCopy()) {
                const muse::ByteArray data = score->selection().mimeData();
                const ClipboardMimeData mimeData(score->selection().mimeType().toStdString() + "\n"
                                                 + std::string(reinterpret_cast<const char*>(data.constData()), data.size()));
                pasted = score->cmdPaste(&mimeData, nullptr, Fraction(2, 1));
            }
        }
        if (!pasted) {
            score->endCmd(true);
            done = false;
            break;
        }
        for (const Tied& tied : ties) {
            const Chord* chord = chordAt(measure, tied.track, tied.before ? start : start + whole, !tied.before);
            Note* note = chord ? chord->findNote(tied.pitch) : nullptr;
            if (note && tied.before && !note->tieBack() && !tied.other->tieFor()) {
                put(tied.other, note);
            } else if (note && !tied.before && !note->tieFor() && !tied.other->tieBack()) {
                put(note, tied.other);
            }
        }
        score->endCmd();
        any = true;
    }
    if (stack->currentIndex() > commands + 1) {
        stack->mergeCommands(commands);
    }
    score->selectionFilter() = filter;
    leve::noteInputSelectionNotify(score);
    //! (what the paste did not take, a tuplet cut in two or a local time signature, is told by the page)
    MScore::setError(MsError::MS_NO_ERROR);
    return done && any;
}

//! Item L9r: NotationInteraction::startEdit and apply (Score::startCmd and endCmd, then what the undo stack's
//! stackChanged does, noteInputSelectionNotify)
template<typename Change>
void execute(Score* score, const char* name, Change change)
{
    score->startCmd(TranslatableString("undoableAction", name));
    change();
    score->endCmd();
    leve::noteInputSelectionNotify(score);
}

//! Item L9r6: NotationInteraction::moveLyrics ("Move lyrics": Score::cmdMoveLyrics, the verse above or below)
void moveLyrics(Score* score, bool up)
{
    EngravingItem* el = score->selection().element();
    if (!el || !el->isLyrics()) {
        return;
    }
    execute(score, "Move lyrics", [&]() { score->cmdMoveLyrics(toLyrics(el), up ? DirectionV::UP : DirectionV::DOWN); });
}

//! Item L10k: BreaksDialog selected the whole score as it opened (showEvent, without a range), and clears it at its OK
bool s_breaksAllSelected = false;

//! Item L10k: Format > Measures per system (BreaksDialog): "" as it opens, its OK with the choice
bool measuresPerSystem(Score* score, const std::string& args, leve::ActionOut& out)
{
    if (args.empty()) {
        //! BreaksDialog::showEvent: without a range, NotationInteraction::selectAll
        s_breaksAllSelected = !score->selection().isRange();
        if (s_breaksAllSelected) {
            score->cmdSelectAll();
            leve::noteInputSelectionNotify(score);
            out.click.changed = true;
        }
        out.dialog = MEASURES_PER_SYSTEM;
        return true;
    }
    std::istringstream in(args);
    std::string kind;
    int interval = 0;
    in >> kind >> interval;
    if ((kind != "interval" || interval < 1) && kind != "lock" && kind != "remove") {
        return false;
    }
    //! BreaksDialog::accept: NotationInteraction::addRemoveSystemLocks (the interval only with "Lock layout with")
    execute(score, "Measures per system", [&]() {
        EditSystemLocks::addRemoveSystemLocks(score, kind == "interval" ? interval : 0, kind == "lock");
    });
    if (s_breaksAllSelected) {
        leve::selectionClear(score);
        out.click.changed = true;
    }
    s_breaksAllSelected = false;
    return true;
}

//! Item L10k: the breaks, the system locks and Format's layout (see SYSTEM_BREAK)
bool layoutAction(Score* score, const std::string& code, const std::string& args, leve::ActionOut& out)
{
    const Selection& selection = score->selection();
    if (breakAction(code)) {
        const LayoutBreakType type = code == SYSTEM_BREAK ? LayoutBreakType::LINE : code == PAGE_BREAK ? LayoutBreakType::PAGE
                                     : LayoutBreakType::SECTION;
        execute(score, "Toggle layout break", [&]() { score->cmdToggleLayoutBreak(type); });
    } else if (code == APPLY_SYSTEM_LOCK) {
        execute(score, "Apply system lock to selection", [&]() { EditSystemLocks::applyLockToSelection(score); });
    } else if (code == TOGGLE_SCORE_LOCK) {
        execute(score, "Lock/unlock all systems", [&]() { EditSystemLocks::toggleScoreLock(score); });
    } else if (code == STRETCH_MORE || code == STRETCH_LESS) {
        //! NotationActionController::addStretch: on a range only
        if (selection.isRange()) {
            const double value = code == STRETCH_MORE ? STRETCH_STEP : -STRETCH_STEP;
            execute(score, value >= 0 ? "Increase layout stretch" : "Decrease layout stretch", [&]() { score->cmdAddStretch(value); });
        }
    } else if (code == RESET_STRETCH) {
        //! NotationActionController::resetStretch: on a range only
        if (selection.isRange()) {
            execute(score, "Reset layout stretch", [&]() { score->resetUserStretch(); });
        }
    } else if (code == RESET_TEXT_STYLE_OVERRIDES) {
        execute(score, "Reset text style overrides", [&]() { score->cmdResetTextStyleOverrides(); });
    } else if (code == RESET_BEAM_MODE) {
        //! NotationActionController::resetBeamMode: without a selection or on a range
        if (selection.isNone() || selection.isRange()) {
            execute(score, "Reset beams", [&]() { score->cmdResetBeamMode(); });
        }
    } else if (code == RESET_SHAPES) {
        //! NotationInteraction::resetShapesAndPosition: the element selected alone, or each of the selection's
        const auto reset = [](EngravingItem* item) {
            item->reset();
            if (item->isSpanner()) {
                for (SpannerSegment* segment : toSpanner(item)->spannerSegments()) {
                    segment->reset();
                }
            }
        };
        execute(score, "Reset shapes and positions", [&]() {
            if (EngravingItem* element = score->selection().element()) {
                reset(element);
                return;
            }
            for (EngravingItem* element : score->selection().elements()) {
                reset(element);
            }
        });
    } else if (code == RESET_TO_DEFAULT_LAYOUT) {
        execute(score, "Reset to default layout", [&]() { score->cmdResetToDefaultLayout(); });
    } else if (code == MEASURES_PER_SYSTEM) {
        return measuresPerSystem(score, args, out);
    } else {
        return false;
    }
    return true;
}

//! Item L10l: TransposeDialog selected the whole score as it opened (its constructor, without a selection), and clears
//! it after its OK (apply)
bool s_transposeAllSelected = false;

//! Item L10l: Tools > Transpose (TransposeDialog): "" as it opens, which tells the page "transpose <range> <chord
//! names>" (setEnableTransposeKeys and setEnableTransposeToKey with a range, setEnableTransposeChordNames with a chord
//! symbol or a fretboard diagram selected); its OK with TransposeOptions
bool transposeAction(Score* score, const std::string& args, leve::ActionOut& out)
{
    if (args.empty()) {
        s_transposeAllSelected = score->selection().isNone();
        if (s_transposeAllSelected) {
            //! NotationInteraction::selectAll
            score->cmdSelectAll();
            leve::noteInputSelectionNotify(score);
        }
        const Selection& selection = score->selection();
        const std::vector<EngravingItem*>& elements = selection.elements();
        const bool chordNames = std::any_of(elements.cbegin(), elements.cend(), [](const EngravingItem* item) {
            return item->isHarmony() || item->isFretDiagram();
        });
        out.dialog = std::string(TRANSPOSE) + (selection.isRange() ? " 1" : " 0") + (chordNames ? " 1" : " 0");
        return true;
    }
    std::istringstream in(args);
    int mode = 0;
    int direction = 0;
    int key = 0;
    int interval = 0;
    int keys = 0;
    int chordNames = 0;
    int doubles = 0;
    if (!(in >> mode >> direction >> key >> interval >> keys >> chordNames >> doubles)
        || mode < int(TransposeMode::TO_KEY) || mode > int(TransposeMode::DIATONICALLY)
        || direction < int(TransposeDirection::UP) || direction > int(TransposeDirection::CLOSEST)
        || key < int(Key::MIN) || key > int(Key::MAX)
        || interval < 0 || interval >= int(Interval::allIntervals.size())
        || (TransposeMode(mode) == TransposeMode::DIATONICALLY && (interval < 1 || interval > 6))) {
        return false;
    }
    //! TransposeDialog::apply: NotationInteraction::transpose ("Transposition"), then clearSelection when it selected
    //! all; openTransposeDialog's onResolve: checkAndShowError
    execute(score, "Transposition", [&]() {
        Transpose::transpose(score, TransposeMode(mode), TransposeDirection(direction), Key(key), interval, keys != 0, chordNames != 0,
                             doubles != 0);
    });
    if (s_transposeAllSelected) {
        leve::selectionClear(score);
    }
    s_transposeAllSelected = false;
    leve::checkAndShowError();
    return true;
}

//! Item L10l: Tools' other actions (see TRANSPOSE), each the interaction's, then the registerAction's
//! seekSelectedElement (PlayMode::NoPlay)
bool toolsAction(Score* score, const std::string& code, const std::string& args, leve::ActionOut& out)
{
    if (code == TRANSPOSE) {
        return transposeAction(score, args, out);
    }
    const Selection& selection = score->selection();
    voice_idx_t first = 0;
    voice_idx_t second = 0;
    if (code == EXPLODE || code == IMPLODE) {
        //! NotationInteraction::explodeSelectedStaff and implodeSelectedStaff: on a range only, rolled back when it fails
        if (!selection.isRange()) {
            return true;
        }
        const bool explode = code == EXPLODE;
        score->startCmd(TranslatableString("undoableAction", explode ? "Explode" : "Implode"));
        if (explode ? score->cmdExplode() : score->cmdImplode()) {
            score->endCmd();
            leve::noteInputSelectionNotify(score);
        } else {
            score->endCmd(true);
        }
        leve::checkAndShowError();
    } else if (swapVoicesOf(code, first, second)) {
        //! NotationInteraction::swapVoices (its error, "No staff selected", shows with the next checkAndShowError)
        if (!selection.isNone()) {
            execute(score, "Swap voices", [&]() { score->cmdExchangeVoice(first, second); });
        }
    } else if (code == SLASH_FILL || code == SLASH_RHYTHM) {
        //! NotationInteraction::fillSelectionWithSlashes and replaceSelectedNotesWithSlashes
        if (!selection.isNone()) {
            if (code == SLASH_FILL) {
                execute(score, "Fill with slashes", [&]() { score->cmdSlashFill(); });
            } else {
                execute(score, "Toggle rhythmic slash notation", [&]() { score->cmdSlashRhythm(); });
            }
        }
    } else if (code == PITCH_SPELL) {
        execute(score, "Optimize enharmonic spelling", [&]() { score->spell(); });
    } else if (code == PITCH_SPELL_SHARPS || code == PITCH_SPELL_FLATS) {
        const bool sharps = code == PITCH_SPELL_SHARPS;
        execute(score, sharps ? "Respell pitches with sharps" : "Respell pitches with flats", [&]() {
            score->spellWithSharpsOrFlats(sharps ? Prefer::SHARPS : Prefer::FLATS);
        });
    } else if (code == RESET_GROUPINGS) {
        execute(score, "Regroup rhythms", [&]() { score->cmdResetNoteAndRestGroupings(); });
    } else if (code == RESEQUENCE_REHEARSAL_MARKS) {
        execute(score, "Resequence rehearsal marks", [&]() { score->cmdResequenceRehearsalMarks(); });
    } else {
        return false;
    }
    seekAndPlaySelectedElement(score, out, false);
    return true;
}

//! Item L9r6: NotationInteraction::nudge ("Nudge element"): the offset of the text or articulation selected moved by
//! MScore::nudgeStep spatiums (nudgeStep10 quickly), unstyled; `direction` 'l', 'r', 'u' or 'd' (notifyAboutDragChanged:
//! the page draws again)
void nudgeElement(Score* score, char direction, bool quickly)
{
    EngravingItem* el = score->selection().element();
    if (!el || !(el->isTextBase() || el->isArticulationFamily())) {
        return;
    }
    const double step = (quickly ? MScore::nudgeStep10 : MScore::nudgeStep) * el->spatium();
    //! (as the desktop's switch: the offset minus the step to the left and up, plus it to the right and down)
    PointF offset;
    switch (direction) {
    case 'l': offset = el->offset() - PointF(step, 0.0);
        break;
    case 'r': offset = el->offset() + PointF(step, 0.0);
        break;
    case 'u': offset = el->offset() - PointF(0.0, step);
        break;
    default: offset = el->offset() + PointF(0.0, step);
        break;
    }
    execute(score, "Nudge element", [&]() { el->undoChangeProperty(Pid::OFFSET, offset, PropertyFlags::UNSTYLED); });
}

//! Item L9r: NotationInteraction::addIntervalToSelectedNotes ("Add interval"), with the registerAction's
//! seekSelectedElement and playSelectedElement (PlayMode::PlayChord)
void addIntervalToSelectedNotes(Score* score, int interval, leve::ActionOut& out)
{
    std::vector<Note*> notes;

    if (score->selection().isRange()) {
        const bool hasMultiNoteChords = score->selection().rangeContainsMultiNoteChords();
        for (const ChordRest* chordRest : score->getSelectedChordRests()) {
            if (!chordRest->isChord()) {
                continue;
            }
            const Chord* chord = toChord(chordRest);
            const std::vector<Note*> nl = chord->notes();
            if (interval > 0) {
                for (size_t noteIdx = nl.size(); noteIdx > 0; --noteIdx) {
                    if (score->selectionFilter().canSelectNoteIdx(noteIdx - 1, nl.size(), hasMultiNoteChords)) {
                        notes.push_back(nl.at(noteIdx - 1));
                        break;
                    }
                }
            } else {
                for (size_t noteIdx = 0; noteIdx < nl.size(); ++noteIdx) {
                    if (score->selectionFilter().canSelectNoteIdx(noteIdx, nl.size(), hasMultiNoteChords)) {
                        notes.push_back(nl.at(noteIdx));
                        break;
                    }
                }
            }
        }
    } else {
        notes = score->selection().noteList();
    }

    if (notes.empty()) {
        MScore::setError(MsError::NO_NOTE_SELECTED);
        leve::checkAndShowError();
        return;
    }

    execute(score, "Add interval", [&]() { score->addInterval(interval, notes); });
    seekAndPlaySelectedElement(score, out);
}

//! Item L9r: NotationInteraction::notesHaveActiculation
bool notesHaveArticulation(const std::vector<Note*>& notes, SymId articulationSymbolId)
{
    for (Note* note : notes) {
        std::set<SymId> chordArticulations = note->chord()->articulationSymbolIds();
        chordArticulations = flipArticulations(chordArticulations, PlacementV::ABOVE);
        chordArticulations = splitArticulations(chordArticulations);

        if (chordArticulations.find(articulationSymbolId) == chordArticulations.end()) {
            return false;
        }
    }

    return true;
}

//! Item L9r: NotationActionController::toggleArticulation: in note input the input's articulation
//! (NotationNoteInput::setArticulation), otherwise NotationInteraction::toggleArticulationForSelection ("Toggle
//! articulation")
void toggleArticulation(Score* score, SymId articulationSymbolId, leve::ActionOut& out)
{
    if (score->selection().isNone()) {
        //! (startNoteInputAllowed: the page's, see leveedit.h)
        startNoteInput(score, out);
    }

    //! (item L9r13: NotationConfiguration::addAccidentalDotsArticulationsToNextNoteEntered)
    if (leve::noteInputMode(score) && leve::noteInputSettings.addAccidentalDotsArticulationsToNextNoteEntered) {
        InputState& inputState = score->inputState();
        inputState.setArticulationIds(updateArticulations(inputState.articulationIds(), articulationSymbolId,
                                                          ArticulationsUpdateMode::Remove));
        leve::checkAndShowError();
        return;
    }

    //! NotationInteraction::toggleArticulationForSelection
    if (score->selection().isNone()) {
        return;
    }
    std::vector<Note*> notes = score->selection().noteList();
    if (notes.empty()) {
        // no notes, but maybe they have an articulation selected. we should use that chord
        EngravingItem* e = score->selection().element();
        if (e && e->isArticulationFamily()) {
            Chord* c = toChord(toArticulation(e)->explicitParent());
            if (c) {
                notes.insert(notes.begin(), c->notes().begin(), c->notes().end());
            }
        }
    }

    const ArticulationsUpdateMode updateMode = notesHaveArticulation(notes, articulationSymbolId)
                                               ? ArticulationsUpdateMode::Remove : ArticulationsUpdateMode::Insert;

    std::set<Chord*> chords;
    for (Note* note : notes) {
        if (note->isTrillCueNote()) {
            return;
        }
        chords.insert(note->chord());
    }

    execute(score, "Toggle articulation", [&]() {
        for (Chord* chord : chords) {
            chord->updateArticulations({ articulationSymbolId }, updateMode);
        }
    });
}

//! Item L9r: NotationInteraction::repeatSelection (NotationActionController::repeatSelection seeks and plays after it)
void interactionRepeatSelection(Score* score, leve::ActionOut& out)
{
    const Selection& selection = score->selection();
    if (score->noteEntryMode() && selection.isSingle()) {
        // Single selections require special handling in note entry mode...
        EngravingItem* el = selection.element();
        if (!el || score->inputState().endOfScore()) {
            return;
        }
        Chord* c = nullptr;
        if (el->isNote()) {
            c = toNote(el)->chord();
        } else if (el->isRest()) {
            Segment* prevSegment = toRest(el)->segment()->prev1WithElemsOnTrack(el->track());

            // Looking for the previous Chord
            while (prevSegment) {
                if (prevSegment->element(el->track())->isChord()) {
                    c = toChord(prevSegment->element(el->track()));
                    break;
                }
                prevSegment = prevSegment->prev1WithElemsOnTrack(el->track());
            }
        }
        if (c) {
            execute(score, "Repeat selection", [&]() {
                for (Note* note : c->notes()) {
                    NoteVal nval = note->noteVal();
                    score->addPitch(nval, note != c->notes()[0]);
                }
            });
        }
        return;
    }

    //! NOTE: Ideally we would use our copy-paste logic for this case, but this isn't
    //! fully compatible with list selections right now...
    if (selection.isList() && !selection.noteList().empty()) {
        // Only "single-tick" list selections are currently supported...
        if (selection.tickStart() != selection.tickEnd()) {
            MScore::setError(MsError::CANNOT_REPEAT_SELECTION);
            leve::checkAndShowError();
            return;
        }
        score->startCmd(TranslatableString("undoableAction", "Repeat selection"));
        if (!score->cmdRepeatListSelection()) {
            score->endCmd(true);
            MScore::setError(MsError::CANNOT_REPEAT_SELECTION);
            return;
        }
        score->endCmd();
        leve::noteInputSelectionNotify(score);
        return;
    }

    // If a list selection with no notes is a rest, convert to a range selection
    if (selection.isList()) {
        ChordRest* cr = score->getSelectedChordRest();
        if (!cr) {
            MScore::setError(MsError::CANNOT_REPEAT_SELECTION);
            leve::checkAndShowError();
            return;
        }
        score->select(cr, SelectType::RANGE);
    }

    // Use copy-paste logic for range selections... (NotationSelection::canCopy)
    if (!selection.isRange() || !selection.canCopy()) {
        MScore::setError(MsError::CANNOT_REPEAT_SELECTION);
        leve::checkAndShowError();
        return;
    }

    const muse::ByteArray mimeData = selection.mimeData();
    XmlReader xml(mimeData);
    const staff_idx_t dStaff = selection.staffStart();
    Segment* endSegment = selection.endSegment();

    if (endSegment && endSegment->segmentType() != SegmentType::ChordRest) {
        endSegment = endSegment->next1(SegmentType::ChordRest);
    }
    if (!endSegment) {
        return;
    }
    for (track_idx_t track = staff2track(dStaff); track < staff2track(dStaff + 1); ++track) {
        EngravingItem* e = endSegment->element(track);
        if (!e) {
            continue;
        }
        score->startCmd(TranslatableString("undoableAction", "Repeat selection"));
        ChordRest* cr = toChordRest(e);
        if (!score->pasteStaff(xml, cr->segment(), cr->staffIdx())) {
            score->endCmd(true);
            leve::checkAndShowError();
            return;
        }
        score->endCmd();
        leve::noteInputSelectionNotify(score);

        //! showItem(cr)
        out.click.show = cr;
        break;
    }
}

void repeatSelection(Score* score, leve::ActionOut& out)
{
    interactionRepeatSelection(score, out);
    seekAndPlaySelectedElement(score, out);
}

//! Item L10b: Add > Measures and Frames (NotationActionController::addBoxes and addMeasures: AddBoxesTarget and the
//! BoxType's element), by the code: false for another code. `ask` for the measures that ask how many first
//! (musescore://notation/selectmeasurescount, when the action comes without its count)
enum class BoxTarget : char {
    AfterSelection, BeforeSelection, AtStartOfScore, AtEndOfScore,
};
struct BoxAction {
    ElementType type;
    BoxTarget target;
    bool ask;
};

bool boxActionOf(const std::string& code, BoxAction& action)
{
    static const std::map<std::string, BoxAction> actions = {
        { "insert-measure", { ElementType::MEASURE, BoxTarget::BeforeSelection, false } },
        { "insert-measures", { ElementType::MEASURE, BoxTarget::BeforeSelection, true } },
        { "insert-measures-after-selection", { ElementType::MEASURE, BoxTarget::AfterSelection, true } },
        { "insert-measures-at-start-of-score", { ElementType::MEASURE, BoxTarget::AtStartOfScore, true } },
        { "append-measure", { ElementType::MEASURE, BoxTarget::AtEndOfScore, false } },
        { "append-measures", { ElementType::MEASURE, BoxTarget::AtEndOfScore, true } },
        { "insert-hbox", { ElementType::HBOX, BoxTarget::BeforeSelection, false } },
        { "insert-vbox", { ElementType::VBOX, BoxTarget::BeforeSelection, false } },
        { "insert-textframe", { ElementType::TBOX, BoxTarget::BeforeSelection, false } },
        { "insert-fretframe", { ElementType::FBOX, BoxTarget::BeforeSelection, false } },
        { "append-hbox", { ElementType::HBOX, BoxTarget::AtEndOfScore, false } },
        { "append-vbox", { ElementType::VBOX, BoxTarget::AtEndOfScore, false } },
        { "append-textframe", { ElementType::TBOX, BoxTarget::AtEndOfScore, false } },
        { "append-fretframe", { ElementType::FBOX, BoxTarget::AtEndOfScore, false } },
    };
    const auto found = actions.find(code);
    if (found == actions.end()) {
        return false;
    }
    action = found->second;
    return true;
}

//! Item L10b: NotationInteraction::addBoxes(boxType, count, beforeBoxIndex, moveSignaturesClef): `count` boxes of `type`
//! before the measure of that index (-1 at the end), then the first added selected and shown, and for measures the range
//! of all of them
void addBoxes(Score* score, ElementType type, int count, int beforeBoxIndex, bool moveSignaturesClef, leve::ActionOut& out)
{
    if (count < 1) {
        return;
    }
    //! boxTypeDescription ("Add %Ln measure(s)" with the count)
    const char* name = type == ElementType::HBOX ? "Add horizontal frame" : type == ElementType::VBOX ? "Add vertical frame"
                       : type == ElementType::TBOX ? "Add text frame" : type == ElementType::FBOX ? "Add fretboard diagram legend"
                       : "Add %Ln measure(s)";
    score->startCmd(TranslatableString("undoableAction", name, nullptr, type == ElementType::MEASURE ? count : -1));
    MeasureBase* beforeBox = beforeBoxIndex >= 0 ? score->measure(beforeBoxIndex) : nullptr;
    Score::InsertMeasureOptions options;
    options.createEmptyMeasures = false;
    options.moveSignaturesClef = moveSignaturesClef;
    options.needDeselectAll = false;
    options.cloneBoxToAllParts = type != ElementType::FBOX;
    for (int i = 0; i < count; ++i) {
        score->insertMeasure(type, beforeBox, options);
    }
    score->endCmd();
    leve::noteInputSelectionNotify(score);

    const int indexOfFirstAddedMeasure = beforeBoxIndex >= 0 ? beforeBoxIndex : static_cast<int>(score->measures()->size()) - count;
    MeasureBase* firstAddedMeasure = score->measure(indexOfFirstAddedMeasure);
    if (!firstAddedMeasure) {
        return;
    }
    //! doSelect({ firstAddedMeasure }, SelectType::REPLACE) and showItem; for measures, doSelect(last, SelectType::RANGE)
    leve::editEnd(score);
    score->deselectAll();
    score->select(std::vector<EngravingItem*> { firstAddedMeasure }, SelectType::ADD, 0);
    out.click.show = firstAddedMeasure;
    if (type == ElementType::MEASURE) {
        if (MeasureBase* last = score->measure(indexOfFirstAddedMeasure + count - 1)) {
            score->select(std::vector<EngravingItem*> { last }, SelectType::RANGE, 0);
        }
    }
    leve::noteInputSelectionNotify(score);
}

//! Item L10b: NotationInteraction::addBoxes(boxType, count, target): where the boxes go, from the selection (the special
//! cases of a clef, a barline, a time or key signature at a measure's start or end), the score's start or its end
void addBoxes(Score* score, const BoxAction& action, int count, leve::ActionOut& out)
{
    int beforeBoxIndex = -1;
    bool moveSignaturesClefs = action.target != BoxTarget::AfterSelection;
    switch (action.target) {
    case BoxTarget::AfterSelection:
    case BoxTarget::BeforeSelection: {
        const Selection& selection = score->selection();
        if (selection.isNone()) {
            MScore::setError(MsError::NO_MEASURE_SELECTED);
            leve::checkAndShowError();
            return;
        }
        if (selection.isRange()) {
            Measure* startMeasure = nullptr;
            Measure* endMeasure = nullptr;
            selection.measureRange(&startMeasure, &endMeasure);
            const int startMeasureIndex = startMeasure ? startMeasure->index() : 0;
            const int endMeasureIndex = endMeasure ? endMeasure->index() + 1 : 0;
            beforeBoxIndex = action.target == BoxTarget::BeforeSelection ? startMeasureIndex : endMeasureIndex;
            break;
        }
        const EngravingItem* selectedItem = nullptr;
        const MeasureBase* selectedItemMeasure = nullptr;
        for (const EngravingItem* item : selection.elements()) {
            const MeasureBase* itemMeasure = item->findMeasureBase();
            if (!itemMeasure) {
                continue;
            }
            const int itemMeasureIndex = itemMeasure->index();
            if (itemMeasureIndex < 0) {
                continue;
            }
            if (action.target == BoxTarget::BeforeSelection) {
                if (beforeBoxIndex < 0 || itemMeasureIndex < beforeBoxIndex) {
                    beforeBoxIndex = itemMeasureIndex;
                    selectedItem = item;
                    selectedItemMeasure = itemMeasure;
                }
            } else if (itemMeasureIndex + 1 > beforeBoxIndex) {
                beforeBoxIndex = itemMeasureIndex + 1;
                selectedItem = item;
                selectedItemMeasure = itemMeasure;
            }
        }
        //! special cases for "between measures elements"
        const ElementType selectedItemType = selectedItem && selectedItemMeasure ? selectedItem->type() : ElementType::INVALID;
        if (selectedItemType == ElementType::CLEF || selectedItemType == ElementType::BAR_LINE || selectedItemType == ElementType::TIMESIG
            || selectedItemType == ElementType::KEYSIG) {
            const Fraction itemTick = selectedItem->tick();
            const Fraction measureTick = selectedItemMeasure->tick();
            const Fraction measureLastTick = measureTick + selectedItemMeasure->ticks();
            if (itemTick == measureTick) {
                if (action.target == BoxTarget::AfterSelection) {
                    beforeBoxIndex -= 1;
                }
                moveSignaturesClefs = action.target == BoxTarget::AfterSelection;
            } else if (itemTick == measureLastTick) {
                if (action.target == BoxTarget::BeforeSelection) {
                    beforeBoxIndex += 1;
                }
                moveSignaturesClefs = action.target == BoxTarget::AfterSelection;
            }
        }
        if (beforeBoxIndex < 0) {
            MScore::setError(MsError::NO_MEASURE_SELECTED);
            leve::checkAndShowError();
            return;
        }
    } break;
    case BoxTarget::AtStartOfScore: {
        Measure* firstMeasure = score->firstMeasure();
        beforeBoxIndex = firstMeasure ? firstMeasure->index() : -1;
    } break;
    case BoxTarget::AtEndOfScore:
        beforeBoxIndex = -1;
        break;
    }
    addBoxes(score, action.type, count, beforeBoxIndex, moveSignaturesClefs, out);
}

//! Item L10b: Tools > Measures > Split measure before selected note/rest (NotationInteraction::splitSelectedMeasure)
void splitSelectedMeasure(Score* score)
{
    EngravingItem* selectedElement = score->selection().element();
    if (!selectedElement || (!selectedElement->isNote() && !selectedElement->isRest())) {
        return;
    }
    if (selectedElement->isNote()) {
        selectedElement = toNote(selectedElement)->chord();
    }
    const ChordRest* chordRest = toChordRest(selectedElement);
    execute(score, "Split measure", [&]() { SplitJoinMeasure::splitMeasure(score->masterScore(), chordRest->tick()); });
    leve::checkAndShowError();
}

//! Item L10b: Tools > Measures > Join selected measures (NotationInteraction::joinSelectedMeasures)
void joinSelectedMeasures(Score* score)
{
    if (!score->selection().isRange()) {
        return;
    }
    Measure* startMeasure = nullptr;
    Measure* endMeasure = nullptr;
    score->selection().measureRange(&startMeasure, &endMeasure);
    if (!startMeasure || !endMeasure) {
        return;
    }
    execute(score, "Join measures",
            [&]() { SplitJoinMeasure::joinMeasures(score->masterScore(), startMeasure->tick(), endMeasure->tick()); });
    leve::checkAndShowError();
}

//! Item L10b: Add > Image (NotationActionController::addImage, NotationInteraction::addImageToItem) on the context item
//! (contextItem: the element selected, or else the one the last click hit), when it is a measure or a frame
//! (canAddImageToItem). `args` "" asks the page for the file ("addimage": selectOpeningFileSync); else the file the user
//! chose, "<name>\n<its bytes in base64>", added as the desktop reads it (Image::loadFromFile: the image's type from its
//! suffix, ImageStore by its bytes). False when the context item takes no image, or for a file that is not an image's.
bool addImage(Score* score, const std::string& args, leve::ActionOut& out)
{
    EngravingItem* item = score->selection().element();
    if (!item) {
        item = leve::hitContext(score);
    }
    if (!item || !item->isMeasureBase()) {
        return false;
    }
    if (args.empty()) {
        out.dialog = "addimage";
        return true;
    }
    const size_t lineEnd = args.find('\n');
    if (lineEnd == std::string::npos) {
        return false;
    }
    const std::string name = args.substr(0, lineEnd);
    std::string suffix = name.rfind('.') == std::string::npos ? std::string() : name.substr(name.rfind('.') + 1);
    std::transform(suffix.begin(), suffix.end(), suffix.begin(), [](unsigned char c) { return std::tolower(c); });
    static const std::map<std::string, ImageType> suffixToType = {
        { "svg", ImageType::SVG }, { "svgz", ImageType::SVG }, { "jpg", ImageType::RASTER }, { "jpeg", ImageType::RASTER },
        { "png", ImageType::RASTER }, { "bmp", ImageType::RASTER }, { "tif", ImageType::RASTER }, { "tiff", ImageType::RASTER },
    };
    const auto type = suffixToType.find(suffix);
    if (type == suffixToType.end()) {
        return false;
    }
    const std::string bytes = ClipboardMimeData::fromBase64(args.substr(lineEnd + 1));
    if (bytes.empty()) {
        //! (File::open failed)
        return false;
    }
    Image* image = Factory::createImage(item);
    image->setImageType(type->second);
    image->loadFromData(name, muse::ByteArray(bytes.data(), bytes.size()));
    execute(score, "Add image", [&]() { score->undoAddElement(image); });
    return true;
}

//! Item L9r3: the other actions on notes, as NotationActionController registers them: the change ("what the undo stack
//! names it") and after it seekSelectedElement, and playSelectedElement where it is PlayMode::PlayNote
enum class NoteTool : char {
    NONE, CHORD_TIE, LAISSEZ_VIB, INC_DURATION_DOTTED, DEC_DURATION_DOTTED, EXTEND_TO_NEXT_NOTE, FLIP_HORIZONTALLY, MIRROR_NOTE,
    FULL_MEASURE_REST, PITCH_UP_DIATONIC, PITCH_DOWN_DIATONIC, PITCH_UP_DIATONIC_ALTERATIONS, PITCH_DOWN_DIATONIC_ALTERATIONS,
    TRANSPOSE_UP, TRANSPOSE_DOWN, MOVE_UP, MOVE_DOWN, VOICE_ASSIGNMENT_INSTRUMENT, VOICE_ASSIGNMENT_STAFF,
};

NoteTool noteToolOf(const std::string& code)
{
    static const std::pair<const char*, NoteTool> tools[] = {
        { "chord-tie", NoteTool::CHORD_TIE }, { "lv", NoteTool::LAISSEZ_VIB },
        { "inc-duration-dotted", NoteTool::INC_DURATION_DOTTED }, { "dec-duration-dotted", NoteTool::DEC_DURATION_DOTTED },
        { "extend-to-next-note", NoteTool::EXTEND_TO_NEXT_NOTE }, { "flip-horizontally", NoteTool::FLIP_HORIZONTALLY },
        { "mirror-note", NoteTool::MIRROR_NOTE }, { "full-measure-rest", NoteTool::FULL_MEASURE_REST },
        { "pitch-up-diatonic", NoteTool::PITCH_UP_DIATONIC }, { "pitch-down-diatonic", NoteTool::PITCH_DOWN_DIATONIC },
        { "pitch-up-diatonic-alterations", NoteTool::PITCH_UP_DIATONIC_ALTERATIONS },
        { "pitch-down-diatonic-alterations", NoteTool::PITCH_DOWN_DIATONIC_ALTERATIONS },
        { "transpose-up", NoteTool::TRANSPOSE_UP }, { "transpose-down", NoteTool::TRANSPOSE_DOWN },
        { "move-up", NoteTool::MOVE_UP }, { "move-down", NoteTool::MOVE_DOWN },
        { "voice-assignment-all-in-instrument", NoteTool::VOICE_ASSIGNMENT_INSTRUMENT },
        { "voice-assignment-all-in-staff", NoteTool::VOICE_ASSIGNMENT_STAFF },
    };
    for (const auto& [name, tool] : tools) {
        if (code == name) {
            return tool;
        }
    }
    return NoteTool::NONE;
}

//! Item L9r3: NotationInteraction's asChordRest (moveChordRestToStaff)
ChordRest* asChordRest(EngravingItem* e)
{
    if (e && e->isNote()) {
        return toNote(e)->chord();
    } else if (e && e->isChordRest()) {
        return toChordRest(e);
    }
    return nullptr;
}

void noteTool(Score* score, NoteTool tool, leve::ActionOut& out)
{
    const bool selected = !score->selection().isNone();
    bool play = false;
    switch (tool) {
    case NoteTool::CHORD_TIE:
        //! NotationActionController::chordTie: in note input as the tie (NotationNoteInput::addTie), otherwise
        //! NotationInteraction::addTiedNoteToChord (Score::cmdAddTie(true) makes its change itself)
        if (leve::noteInputMode(score)) {
            addTie(score, out);
        } else {
            score->cmdAddTie(true);
            leve::noteInputSelectionNotify(score);
        }
        return;
    case NoteTool::LAISSEZ_VIB:
        //! NotationActionController::addLaissezVib: NotationNoteInput::addLaissezVib in note input, otherwise
        //! NotationInteraction::addLaissezVibToSelection (Score::cmdToggleLaissezVib makes its change itself)
        score->cmdToggleLaissezVib();
        leve::noteInputSelectionNotify(score);
        if (leve::noteInputMode(score)) {
            leve::checkAndShowError();
            seekAndPlaySelectedElement(score, out);
        }
        return;
    case NoteTool::INC_DURATION_DOTTED:
    case NoteTool::DEC_DURATION_DOTTED:
        //! NotationInteraction::increaseDecreaseDuration(-1 or 1, true)
        leve::noteInputIncDecDuration(score, tool == NoteTool::INC_DURATION_DOTTED ? -1 : 1, true);
        break;
    case NoteTool::EXTEND_TO_NEXT_NOTE:
        if (selected) {
            execute(score, "Extend to next note", [&]() { score->cmdExtendToNextNote(); });
        }
        break;
    case NoteTool::FLIP_HORIZONTALLY:
        if (selected) {
            execute(score, "Flip horizontally", [&]() { score->cmdFlipHorizontally(); });
        }
        break;
    case NoteTool::MIRROR_NOTE:
        execute(score, "Mirror notehead", [&]() { score->cmdMirrorNoteHead(); });
        break;
    case NoteTool::FULL_MEASURE_REST:
        execute(score, "Enter full-measure rest", [&]() { score->cmdFullMeasureRest(); });
        break;
    case NoteTool::PITCH_UP_DIATONIC:
    case NoteTool::PITCH_DOWN_DIATONIC: {
        //! NotationActionController::movePitchDiatonic
        const bool up = tool == NoteTool::PITCH_UP_DIATONIC;
        if (leve::noteInputMode(score) && score->inputState().usingNoteEntryMethod(NoteEntryMethod::BY_DURATION)) {
            //! moveInputNotes (setRestMode(false); item L9r8: the input's notes heard)
            score->inputState().setRest(false);
            leve::noteInputMoveInputNotes(score, up, UpDownMode::DIATONIC);
            out.playInput = true;
            return;
        }
        leve::noteInputMovePitch(score, up, UpDownMode::DIATONIC);
        seekAndPlaySelectedElement(score, out);
        return;
    }
    case NoteTool::PITCH_UP_DIATONIC_ALTERATIONS:
    case NoteTool::PITCH_DOWN_DIATONIC_ALTERATIONS:
        //! NotationInteraction::transposeDiatonicAlterations (PlayMode::PlayNote)
        execute(score, "Transpose diatonically", [&]() {
            Transpose::transposeDiatonicAlterations(score, tool == NoteTool::PITCH_UP_DIATONIC_ALTERATIONS ? TransposeDirection::UP
                                                    : TransposeDirection::DOWN);
        });
        play = true;
        break;
    case NoteTool::TRANSPOSE_UP:
    case NoteTool::TRANSPOSE_DOWN:
        //! NotationInteraction::transposeSemitone (PlayMode::PlayNote)
        execute(score, "Transpose semitone", [&]() { Transpose::transposeSemitone(score, tool == NoteTool::TRANSPOSE_UP ? 1 : -1); });
        play = true;
        break;
    case NoteTool::MOVE_UP:
    case NoteTool::MOVE_DOWN:
        //! NotationInteraction::moveChordRestToStaff
        execute(score, "Move chord/rest to staff", [&]() {
            for (EngravingItem* e : score->selection().uniqueElements()) {
                ChordRest* cr = asChordRest(e);
                if (cr != nullptr) {
                    if (tool == NoteTool::MOVE_UP) {
                        score->moveUp(cr);
                    } else {
                        score->moveDown(cr);
                    }
                }
            }
        });
        break;
    case NoteTool::VOICE_ASSIGNMENT_INSTRUMENT:
    case NoteTool::VOICE_ASSIGNMENT_STAFF:
        //! NotationInteraction::changeSelectedElementsVoiceAssignment
        if (selected) {
            execute(score, "Change voice assignment", [&]() {
                score->changeSelectedElementsVoiceAssignment(tool == NoteTool::VOICE_ASSIGNMENT_INSTRUMENT
                                                             ? VoiceAssignment::ALL_VOICE_IN_INSTRUMENT
                                                             : VoiceAssignment::ALL_VOICE_IN_STAFF);
            });
        }
        break;
    case NoteTool::NONE:
        return;
    }
    seekAndPlaySelectedElement(score, out, play);
}

//! Item L10g3: the actions of the palettes' cells by their codes (the shortcuts and the menus), as
//! NotationActionController::init registers them: the ornaments (toggleOrnament), the bowings (toggleArticulation), the
//! grace notes (addGraceNotesToSelectedNotes), the beams (addBeamToSelectedChordRests), the brackets
//! (addBracketsToSelection), the two clefs (insertClef), the accidentals after (changeAccidental) and the guitar bends
//! (addGuitarBend)
enum class CellFamily { NONE, ORNAMENT, BOWING, GRACE, BEAM, BRACKETS, CLEF, ACCIDENTAL, BEND };
struct CellAction {
    CellFamily family = CellFamily::NONE;
    int value = 0;
};

CellAction cellActionOf(const std::string& code)
{
    static const std::pair<const char*, CellAction> actions[] = {
        { "add-turn", { CellFamily::ORNAMENT, int(SymId::ornamentTurn) } },
        { "add-turn-inverted", { CellFamily::ORNAMENT, int(SymId::ornamentTurnInverted) } },
        { "add-turn-slash", { CellFamily::ORNAMENT, int(SymId::ornamentTurnSlash) } },
        { "add-turn-up", { CellFamily::ORNAMENT, int(SymId::ornamentTurnUp) } },
        { "add-turn-inverted-up", { CellFamily::ORNAMENT, int(SymId::ornamentTurnUpS) } },
        { "add-trill", { CellFamily::ORNAMENT, int(SymId::ornamentTrill) } },
        { "add-short-trill", { CellFamily::ORNAMENT, int(SymId::ornamentShortTrill) } },
        { "add-mordent", { CellFamily::ORNAMENT, int(SymId::ornamentMordent) } },
        { "add-haydn", { CellFamily::ORNAMENT, int(SymId::ornamentHaydn) } },
        { "add-tremblement", { CellFamily::ORNAMENT, int(SymId::ornamentTremblement) } },
        { "add-prall-mordent", { CellFamily::ORNAMENT, int(SymId::ornamentPrallMordent) } },
        { "add-shake", { CellFamily::ORNAMENT, int(SymId::ornamentShake3) } },
        { "add-shake-muffat", { CellFamily::ORNAMENT, int(SymId::ornamentShakeMuffat1) } },
        { "add-tremblement-couperin", { CellFamily::ORNAMENT, int(SymId::ornamentTremblementCouperin) } },
        { "add-up-bow", { CellFamily::BOWING, int(SymId::stringsUpBow) } },
        { "add-down-bow", { CellFamily::BOWING, int(SymId::stringsDownBow) } },
        { "acciaccatura", { CellFamily::GRACE, int(NoteType::ACCIACCATURA) } },
        { "appoggiatura", { CellFamily::GRACE, int(NoteType::APPOGGIATURA) } },
        { "grace4", { CellFamily::GRACE, int(NoteType::GRACE4) } },
        { "grace16", { CellFamily::GRACE, int(NoteType::GRACE16) } },
        { "grace32", { CellFamily::GRACE, int(NoteType::GRACE32) } },
        { "grace8after", { CellFamily::GRACE, int(NoteType::GRACE8_AFTER) } },
        { "grace16after", { CellFamily::GRACE, int(NoteType::GRACE16_AFTER) } },
        { "grace32after", { CellFamily::GRACE, int(NoteType::GRACE32_AFTER) } },
        { "beam-auto", { CellFamily::BEAM, int(BeamMode::AUTO) } },
        { "beam-none", { CellFamily::BEAM, int(BeamMode::NONE) } },
        { "beam-break-left", { CellFamily::BEAM, int(BeamMode::BEGIN) } },
        { "beam-break-inner-8th", { CellFamily::BEAM, int(BeamMode::BEGIN16) } },
        { "beam-break-inner-16th", { CellFamily::BEAM, int(BeamMode::BEGIN32) } },
        { "beam-join", { CellFamily::BEAM, int(BeamMode::MID) } },
        //! (BracketsType: 0 Brackets, 1 Braces, 2 Parentheses)
        { "add-brackets", { CellFamily::BRACKETS, 0 } },
        { "add-braces", { CellFamily::BRACKETS, 1 } },
        { "add-parentheses", { CellFamily::BRACKETS, 2 } },
        { "clef-violin", { CellFamily::CLEF, int(ClefType::G) } },
        { "clef-bass", { CellFamily::CLEF, int(ClefType::F) } },
        { "sharp2-post", { CellFamily::ACCIDENTAL, int(AccidentalType::SHARP2) } },
        { "sharp-post", { CellFamily::ACCIDENTAL, int(AccidentalType::SHARP) } },
        { "nat-post", { CellFamily::ACCIDENTAL, int(AccidentalType::NATURAL) } },
        { "flat-post", { CellFamily::ACCIDENTAL, int(AccidentalType::FLAT) } },
        { "flat2-post", { CellFamily::ACCIDENTAL, int(AccidentalType::FLAT2) } },
        { "standard-bend", { CellFamily::BEND, int(GuitarBendType::BEND) } },
        { "pre-bend", { CellFamily::BEND, int(GuitarBendType::PRE_BEND) } },
        { "grace-note-bend", { CellFamily::BEND, int(GuitarBendType::GRACE_NOTE_BEND) } },
        { "slight-bend", { CellFamily::BEND, int(GuitarBendType::SLIGHT_BEND) } },
        { "dive", { CellFamily::BEND, int(GuitarBendType::DIVE) } },
        { "pre-dive", { CellFamily::BEND, int(GuitarBendType::PRE_DIVE) } },
        { "dip", { CellFamily::BEND, int(GuitarBendType::DIP) } },
        { "scoop", { CellFamily::BEND, int(GuitarBendType::SCOOP) } },
    };
    for (const auto& [name, action] : actions) {
        if (code == name) {
            return action;
        }
    }
    return {};
}

//! NotationInteraction::addGuitarBend ("Enter guitar bend"): from the first note of two selected to the other, or on each
//! note selected; the bend made is selected, and with none the change is rolled back
void addGuitarBend(Score* score, GuitarBendType bendType)
{
    const Selection& selection = score->selection();
    const std::vector<Note*> noteList = selection.noteList();
    if (selection.isNone() || noteList.empty()) {
        MScore::setError(MsError::NO_NOTE_SELECTED);
        leve::checkAndShowError();
        return;
    }

    score->startCmd(TranslatableString("undoableAction", "Enter guitar bend"));
    Note* startNote = nullptr;
    Note* endNote = nullptr;
    bool noteToNote = false;
    if (selection.isList() && noteList.size() == 2) {
        startNote = noteList.front();
        endNote = noteList.back();
        if (endNote->tick() > startNote->tick()) {
            noteToNote = true;
        }
    }

    GuitarBend* guitarBend = nullptr;
    if (noteToNote) {
        guitarBend = score->addGuitarBend(bendType, startNote, endNote);
    } else {
        for (Note* note : noteList) {
            // (will select the last one)
            guitarBend = score->addGuitarBend(bendType, note, nullptr);
        }
    }

    if (guitarBend) {
        score->endCmd();
        score->select(guitarBend, SelectType::SINGLE, 0);
    } else {
        score->endCmd(true);
    }
    leve::noteInputSelectionNotify(score);
}

//! Item L10d: NotationInteraction::addHairpinsToSelection, addOttavaToSelection and addAnchoredLineToSelectedNotes, then
//! registerAction's seekSelectedElement (PlayMode::NoPlay)
void addLine(Score* score, const std::string& code, leve::ActionOut& out)
{
    if (!score->selection().isNone()) {
        if (hairpinAction(code)) {
            std::vector<Hairpin*> hairpins;
            execute(score, "Add hairpin", [&]() {
                hairpins = score->addHairpins(code == ADD_HAIRPIN ? HairpinType::CRESC_HAIRPIN : HairpinType::DIM_HAIRPIN);
            });
            if (!leve::noteInputMode(score) && hairpins.size() == 1 && !hairpins.front()->segmentsEmpty()) {
                //! select({ segment }), and startEditGrip(segment, Grip::END)
                LineSegment* segment = hairpins.front()->frontSegment();
                score->select(segment, SelectType::SINGLE, 0);
                startEditGrip(score, segment, Grip::END);
            }
        } else if (code == ADD_NOTELINE) {
            execute(score, "Add note-anchored line", [&]() { score->addNoteLine(); });
        } else {
            execute(score, "Add ottava", [&]() {
                score->cmdAddOttava(code == ADD_8VA ? OttavaType::OTTAVA_8VA : OttavaType::OTTAVA_8VB);
            });
        }
    }
    seekAndPlaySelectedElement(score, out, false);
}

void cellAction(Score* score, const CellAction& action, leve::ActionOut& out)
{
    const bool selected = !score->selection().isNone();
    switch (action.family) {
    case CellFamily::ORNAMENT:
        execute(score, "Toggle ornament", [&]() { score->toggleOrnament(SymId(action.value)); });
        break;
    case CellFamily::BOWING:
        //! (Score::toggleArticulation, not the toolbar's toggleArticulationForSelection)
        execute(score, "Toggle articulation", [&]() { score->toggleArticulation(SymId(action.value)); });
        break;
    case CellFamily::GRACE: {
        if (!selected) {
            return;
        }
        const NoteType type = NoteType(action.value);
        int denominator = 1;
        switch (type) {
        case NoteType::ACCIACCATURA:
        case NoteType::APPOGGIATURA:
        case NoteType::GRACE8_AFTER:
            denominator = 2;
            break;
        case NoteType::GRACE16:
        case NoteType::GRACE16_AFTER:
            denominator = 4;
            break;
        case NoteType::GRACE32:
        case NoteType::GRACE32_AFTER:
            denominator = 8;
            break;
        default:
            break;
        }
        execute(score, "Add grace note", [&]() { score->cmdAddGrace(type, Constants::DIVISION / denominator); });
        break;
    }
    case CellFamily::BEAM:
        if (!selected) {
            return;
        }
        execute(score, "Set beam type", [&]() { score->cmdSetBeamMode(BeamMode(action.value)); });
        break;
    case CellFamily::BRACKETS:
        if (!selected) {
            return;
        }
        if (action.value == 0) {
            execute(score, "Add brackets", [&]() { score->cmdAddBracket(); });
        } else if (action.value == 1) {
            execute(score, "Add braces", [&]() { score->cmdAddBraces(); });
        } else {
            execute(score, "Add parentheses", [&]() { score->cmdToggleParentheses(); });
        }
        break;
    case CellFamily::CLEF:
        //! NotationActionController::insertClef (registered by a lambda: no seek)
        if (score->canInsertClef(ClefType(action.value))) {
            execute(score, "Add clef", [&]() { score->cmdInsertClef(ClefType(action.value)); });
        }
        return;
    case CellFamily::ACCIDENTAL:
        //! (PlayMode::PlayNote)
        execute(score, "Add accidental", [&]() { score->changeAccidental(AccidentalType(action.value)); });
        seekAndPlaySelectedElement(score, out, true);
        return;
    case CellFamily::BEND:
        //! (registered by a lambda: no seek)
        addGuitarBend(score, GuitarBendType(action.value));
        return;
    case CellFamily::NONE:
        return;
    }
    //! (registerAction's seekSelectedElement, PlayMode::NoPlay)
    seekAndPlaySelectedElement(score, out, false);
}

//! Item L9h: where a click of the note input is, from the `args` of "put-note" and "remove-note": "page x y" in the
//! units of leve_page_json on the page `page` of the notation (as leve_select takes a click), and for "put-note" then
//! "replace insert" (Shift and Ctrl held: 1 or 0), as the point of the canvas NotationViewInputController gives
//! (m_view->toLogical). False when the page is not there.
bool clickOf(const Score* score, const std::string& args, PointF& pos, bool* replace = nullptr, bool* insert = nullptr)
{
    std::istringstream in(args);
    int page = -1;
    double x = 0.0;
    double y = 0.0;
    int shift = 0;
    int ctrl = 0;
    in >> page >> x >> y >> shift >> ctrl;
    if (page < 0 || page >= static_cast<int>(score->npages())) {
        return false;
    }
    const double scale = DPI / muse::draw::DrawData::CANVAS_DPI;
    pos = score->pages().at(page)->pos() + PointF(x * scale, y * scale);
    if (replace) {
        *replace = shift != 0;
    }
    if (insert) {
        *insert = ctrl != 0;
    }
    return true;
}

//! Item L9h: NotationActionController::putNote and NotationNoteInput::putNote ("Enter note": Score::putNote, the
//! click's note on the line clicked, added to the chord there or taken out of it, the chord replaced with Shift,
//! inserted with Ctrl), then seekAndPlaySelectedElement when it put one. (By note name there is no input note to set
//! up, shouldSetupInputNote.)
void putNote(Score* score, const PointF& pos, bool replace, bool insert, leve::ActionOut& out)
{
    score->startCmd(TranslatableString("undoableAction", "Enter note"));
    const muse::Ret ret = score->putNote(pos, replace, insert);
    score->endCmd();
    leve::noteInputSelectionNotify(score);
    //! Item L9r2: by duration and rhythm, the input note again
    if (ret) {
        leve::noteInputSetupInputNote(score);
    }

    leve::checkAndShowError();

    if (ret) {
        seekAndPlaySelectedElement(score, out);
    }
}

//! Item L9h: NotationActionController::removeNote and NotationNoteInput::removeNote ("Delete note": Score::putNote with
//! the rest mode the other way, so the chord clicked becomes a rest of the input's duration), then seekSelectedElement
void removeNote(Score* score, const PointF& pos, leve::ActionOut& out)
{
    InputState& inputState = score->inputState();
    const bool restMode = inputState.rest();

    score->startCmd(TranslatableString("undoableAction", "Delete note"));
    inputState.setRest(!restMode);
    score->putNote(pos, false, false);
    inputState.setRest(restMode);
    score->endCmd();
    leve::noteInputSelectionNotify(score);

    leve::checkAndShowError();

    seekAndPlaySelectedElement(score, out, false);
}

//! Item L9r23: "drum-apply" (see DRUM_APPLY). NotationInteraction::applyPaletteElement with the cell's chord
//! (PercussionUtilities::getDrumNoteForPreview: the drum's pitch, notehead group, voice and stem direction; what the drop
//! reads of it) on a list selection, its drum staff branch (applyPaletteElementToList: isEntryDrumStaff and a chord):
//! without Shift the chord rest of the input's track at the input segment or before it (expandVoice), else the first
//! element selected; its up note when a chord; applyDropPaletteElement (acceptDrop and drop, as a drag and drop: Note::
//! drop and Rest::drop of a chord); nothing heard; the input goes on in that track. False for args that are not a drum of
//! the input's drumset.
bool drumApply(Score* score, const std::string& args, leve::ActionOut& out)
{
    InputState& is = score->inputState();
    const Drumset* ds = is.drumset();
    std::istringstream in(args);
    int pitch = -1;
    int shift = 0;
    if (!ds || !(in >> pitch) || pitch < 0 || pitch >= DRUM_INSTRUMENTS || !ds->isValid(pitch)) {
        return false;
    }
    in >> shift;
    const Selection sel = score->selection();
    if (sel.isNone()) {
        return false;
    }
    const Staff* staff = score->staff(track2staff(is.track()));
    if (!staff || staff->staffType(is.tick())->group() != StaffGroup::PERCUSSION) {
        return false;
    }

    Chord* chord = Factory::createChord(score->dummy()->segment());
    chord->setDurationType(DurationType::V_QUARTER);
    chord->setStemDirection(ds->stemDirection(pitch));
    chord->setTrack(ds->voice(pitch));
    Note* note = Factory::createNote(chord);
    note->setParent(chord);
    note->setTrack(ds->voice(pitch));
    note->setPitch(pitch);
    note->setTpcFromPitch();
    note->setLine(ds->line(pitch));
    note->setHeadGroup(ds->noteHead(pitch));
    chord->add(note);

    score->startCmd(TranslatableString("undoableAction", "Apply palette element: %1").arg(chord->typeUserName()));
    if (sel.isList()) {
        EngravingItem* e = nullptr;
        if (!shift) {
            if (is.segment()) {
                Segment* seg = is.segment();
                while (seg) {
                    if (seg->element(is.track())) {
                        break;
                    }
                    seg = seg->prev(SegmentType::ChordRest);
                }
                if (seg) {
                    is.setSegment(seg);
                } else {
                    is.setSegment(is.segment()->measure()->first(SegmentType::ChordRest));
                }
            }
            score->expandVoice();
            e = is.cr();
        }
        if (!e) {
            e = sel.elements().front();
        }
        if (e) {
            if (e->isChord()) {
                e = toChord(e)->upNote();
            }
            const track_idx_t track = e->track();
            EditData dropData(&s_editView);
            dropData.modifiers = shift ? ShiftModifier : NoModifier;
            dropData.dropElement = chord;
            dropData.track = track;
            if (e->acceptDrop(dropData)) {
                //! (the drop deletes the chord)
                e->drop(dropData);
                chord = nullptr;
            }
            score->setPlayNote(false);
            score->setPlayChord(false);
            is.setTrack(track);
        }
    }
    delete chord;
    score->setSelectionChanged(true);
    score->endCmd();
    leve::noteInputSelectionNotify(score);
    leve::checkAndShowError();
    out.click.show = is.cr();
    return true;
}

//! Item L9h: QColor::lighter(135), which EngravingConfiguration::highlightSelectionColor takes of the voice's color: in
//! HSV with 16 bits a channel (QColor::toHsv), the value 135% (past the top, the saturation less by as much), and back
//! to RGB (QColor::toRgb), in float as Qt 6 does
Color lighter135(const Color& color)
{
    const auto round = [](float v) { return v >= 0.0f ? int(v + 0.5f) : int(v - 0.5f); };
    const float r = color.red() * 257 / 65535.0f;
    const float g = color.green() * 257 / 65535.0f;
    const float b = color.blue() * 257 / 65535.0f;
    const float max = std::max(r, std::max(g, b));
    const float min = std::min(r, std::min(g, b));
    const float delta = max - min;
    int hue = 65535;
    int saturation = 0;
    unsigned value = static_cast<unsigned>(round(max * 65535));
    if (delta != 0.0f) {
        saturation = round((delta / max) * 65535);
        float h = r == max ? (g - b) / delta : g == max ? 2.0f + (b - r) / delta : 4.0f + (r - g) / delta;
        h *= 60.0f;
        if (h < 0.0f) {
            h += 360.0f;
        }
        hue = round(h * 100.0f);
    }
    value = (135 * value) / 100;
    if (value > 65535) {
        saturation -= static_cast<int>(value - 65535);
        if (saturation < 0) {
            saturation = 0;
        }
        value = 65535;
    }
    int out[3];
    if (saturation == 0 || hue == 65535) {
        out[0] = out[1] = out[2] = static_cast<int>(value);
    } else {
        const float h = hue == 36000 ? 0.0f : hue / 6000.0f;
        const float s = saturation / 65535.0f;
        const float v = value / 65535.0f;
        const int i = int(h);
        const float f = h - i;
        const float p = v * (1.0f - s);
        const float q = v * (1.0f - s * f);
        const float t = v * (1.0f - s * (1.0f - f));
        const float rgb[6][3] = { { v, t, p }, { q, v, p }, { p, v, t }, { p, q, v }, { t, p, v }, { v, p, q } };
        for (int k = 0; k < 3; ++k) {
            out[k] = round(rgb[i % 6][k] * 65535);
        }
    }
    //! QColor::red() and the others: qt_div_257
    const auto div257 = [](int x) { return (x - (x >> 8) + 0x80) >> 8; };
    return Color(div257(out[0]), div257(out[1]), div257(out[2]), color.alpha());
}
}

namespace {
//! NotationInteraction::ShadowNoteParams
struct ShadowNoteParams {
    TDuration duration;
    AccidentalType accidentalType = AccidentalType::NONE;
    std::set<SymId> articulationIds;
    Position position;
};

//! NotationInteraction::doShowShadowNote
bool doShowShadowNote(Score* score, ShadowNote& shadowNote, ShadowNoteParams& params)
{
    Position& position = params.position;
    const InputState& inputState = score->inputState();
    const TDuration& duration = params.duration;
    const AccidentalType accidentalType = params.accidentalType;
    const std::set<SymId>& articulationIds = params.articulationIds;

    const Staff* staff = score->staff(position.staffIdx);

    Segment* segment = position.segment;
    double segmentSkylineTopY = 0;
    double segmentSkylineBottomY = 0;

    Segment* shadowNoteActualSegment = position.segment->prev1enabled();
    if (shadowNoteActualSegment) {
        segment = shadowNoteActualSegment;
        segmentSkylineTopY = shadowNoteActualSegment->elementsTopOffsetFromSkyline(position.staffIdx);
        segmentSkylineBottomY = shadowNoteActualSegment->elementsBottomOffsetFromSkyline(position.staffIdx);
    }

    const Fraction tick = segment->tick();
    const double mag = staff->staffMag(tick);

    const Instrument* instr = staff->part()->instrument(tick);

    // in any empty measure, pos will be right next to barline
    // so pad this by barNoteDistance
    const double relX = position.pos.x() - position.segment->measure()->canvasPos().x();
    position.pos.rx() -= std::min(relX - double(score->style().styleMM(Sid::barNoteDistance)) * mag, 0.0);

    NoteHeadGroup noteheadGroup = NoteHeadGroup::HEAD_NORMAL;
    const NoteHeadType noteHead = duration.headType();

    const int line = position.line;
    voice_idx_t voice = 0;
    int drumNotePitch = -1;

    if (instr->useDrumset()) {
        const Drumset* ds = instr->drumset();

        const int noteInputPitch = inputState.drumNote();

        if (ds->isValid(noteInputPitch) && ds->line(noteInputPitch) == line) {
            noteheadGroup = ds->noteHead(noteInputPitch);
            voice = ds->voice(noteInputPitch);
            drumNotePitch = noteInputPitch;
        } else {
            const int pitch = ds->defaultPitchForLine(line);
            if (ds->isValid(pitch)) {
                noteheadGroup = ds->noteHead(pitch);
                voice = ds->voice(pitch);
                drumNotePitch = pitch;
            }
            if (drumNotePitch < 0) {
                shadowNote.setVisible(false);
                return false;
            }
        }
    } else {
        voice = inputState.voice();
    }

    shadowNote.setVisible(true);
    shadowNote.mutldata()->setMag(mag);
    shadowNote.setTick(tick);
    shadowNote.setStaffIdx(position.staffIdx);
    shadowNote.setVoice(voice);
    shadowNote.setLineIndex(line);

    //! NotationConfiguration::noteInputPreviewColor is by default its selectionColor: then the voice's highlight color
    //! (EngravingConfiguration::highlightSelectionColor: the voice's selection color made lighter)
    shadowNote.setColor(lighter135(shadowNote.configuration()->selectionColor(voice)));

    SymId symNotehead;

    if (inputState.rest()) {
        Rest* rest = Factory::createRest(gpaletteScore->dummy()->segment(), duration.type());
        rest->setTicks(duration.fraction());
        symNotehead = rest->getSymbol(duration.type(), 0, staff->lines(position.segment->tick()));
        shadowNote.setState(symNotehead, duration, true, segmentSkylineTopY, segmentSkylineBottomY);
        delete rest;
    } else {
        if (NoteHeadGroup::HEAD_CUSTOM == noteheadGroup) {
            symNotehead = instr->drumset()->noteHeads(drumNotePitch, noteHead);
        } else {
            symNotehead = Note::noteHead(0, noteheadGroup, noteHead);
        }

        shadowNote.setState(symNotehead, duration, false, segmentSkylineTopY, segmentSkylineBottomY, accidentalType, articulationIds);
    }

    score->renderer()->layoutItem(&shadowNote);

    shadowNote.setPos(position.pos);

    return true;
}

//! NotationInteraction's accidentalType (for previewNotes): the accidental the input note would get at `line`
AccidentalType previewAccidentalType(const InputState& is, const NoteVal& nval, int line)
{
    if (is.rest()) {
        return AccidentalType::NONE;
    }

    AccidentalVal accVal = AccidentalVal::NATURAL;
    if (is.accidentalType() != AccidentalType::NONE) {
        accVal = Accidental::subtype2value(is.accidentalType());
    } else {
        accVal = mu::engraving::noteValToAccidentalVal(nval, is.staff(), is.tick());
    }

    bool error = false;
    const AccidentalVal existingAccVal = is.segment()->measure()->findAccidental(is.segment(), is.staffIdx(), line, error);

    if (!error && accVal != existingAccVal) {
        AccidentalType type = Accidental::value2subtype(accVal);
        if (type == AccidentalType::NONE) {
            type = AccidentalType::NATURAL;
        }

        return type;
    }

    return AccidentalType::NONE;
}

//! NotationInteraction::previewNotes
std::vector<ShadowNoteParams> previewNotes(Score* score)
{
    std::vector<ShadowNoteParams> result;

    const InputState& is = score->inputState();
    if (!is.isValid()) {
        return result;
    }

    Segment* segment = is.segment();
    const staff_idx_t staffIdx = is.staffIdx();
    const Staff* staff = score->staff(staffIdx);
    const System* system = segment->system();
    const SysStaff* sysStaff = system ? system->staff(staffIdx) : nullptr;
    const Measure* measure = segment->measure();

    if (!staff || !sysStaff || !measure) {
        return result;
    }

    const Fraction tick = is.tick();
    const PointF measurePos = measure->canvasPos();
    const double lineDist = staff->staffType(tick)->lineDistance().val()
                            * (staff->isTabStaff(tick) ? 1 : .5)
                            * staff->staffMag(tick)
                            * score->style().spatium();

    NoteValList nvals;
    if (is.rest()) {
        nvals.push_back(NoteVal());
    } else {
        nvals = is.notes();
    }

    ShadowNoteParams params;
    params.duration = is.rest() ? is.duration() : TDuration();
    params.position.segment = segment;
    params.position.staffIdx = staffIdx;

    result.reserve(nvals.size());

    for (const NoteVal& nval : nvals) {
        const int line = mu::engraving::noteValToLine(nval, staff, tick);
        const double y = sysStaff->y() + line * lineDist;

        params.accidentalType = previewAccidentalType(is, nval, line);
        params.position.line = line;
        params.position.pos = PointF(segment->x(), y) + measurePos;

        result.push_back(params);
    }

    std::sort(result.begin(), result.end(), [](const ShadowNoteParams& p1, const ShadowNoteParams& p2) {
        return p1.position.line < p2.position.line;
    });

    return result;
}
}

bool leve::shadowNoteShow(Score* score, const PointF& pos)
{
    //! NotationInteraction::showShadowNoteForPosition
    const InputState& inputState = score->inputState();
    ShadowNote& shadowNote = *score->shadowNote();

    ShadowNoteParams params;
    if (!score->getPosition(&params.position, pos, inputState.voice())) {
        shadowNote.setVisible(false);
        return false;
    }

    params.duration = inputState.duration();
    params.accidentalType = inputState.accidentalType();
    params.articulationIds = inputState.articulationIds();

    return doShowShadowNote(score, shadowNote, params);
}

bool leve::shadowNoteShowForMidiPitch(Score* score, int pitch)
{
    //! NotationInteraction::showShadowNoteForMidiPitch
    const InputState& inputState = score->inputState();
    ShadowNote& shadowNote = *score->shadowNote();

    Segment* inputSegment = inputState.segment();
    const Staff* inputStaff = inputState.staff();
    //! (the desktop reads the segment's tick before it looks whether there is one)
    const Fraction tick = inputSegment ? inputSegment->tick() : Fraction();
    if (pitch < 0 || pitch > 127 || !inputSegment || !inputStaff || !tick.isValid() || inputStaff->isDrumStaff(tick)
        || inputStaff->isTabStaff(tick) || !inputSegment->system()) {
        //! NOTE: Not yet compatible with drum or tab staves...
        shadowNote.setVisible(false);
        return false;
    }

    const double mag = inputStaff->staffMag(tick);
    const double lineDist = inputStaff->staffType(tick)->lineDistance().val()
                            * 0.5 * mag * score->style().spatium();

    const int octave = pitch / 12;
    const int line = octave * 7 + mu::engraving::pitch2step(pitch);
    const ClefType clef = inputStaff->clef(tick);
    const int rLine = mu::engraving::relStep(line, clef);

    const double xPos = inputSegment->canvasPos().x();
    const double yPos = inputSegment->system()->staffCanvasYpage(inputStaff->idx()) + rLine * lineDist;

    ShadowNoteParams params;
    params.duration = inputState.duration();
    params.accidentalType = inputState.accidentalType();
    params.articulationIds = inputState.articulationIds();
    params.position = Position { inputSegment, inputStaff->idx(), rLine, INVALID_FRET_INDEX, PointF(xPos, yPos) };

    return doShowShadowNote(score, shadowNote, params);
}

std::vector<ShadowNote*> leve::inputPreviewNotes(Score* score)
{
    std::vector<ShadowNote*> drawn;
    //! NotationInteraction::shouldDrawInputPreview
    if (!leve::noteInputMode(score) || !score->inputState().usingNoteEntryMethod(NoteEntryMethod::BY_DURATION)) {
        return drawn;
    }

    //! NotationInteraction::drawInputPreview
    std::vector<ShadowNoteParams> paramsList = previewNotes(score);
    if (paramsList.empty()) {
        return drawn;
    }

    std::vector<ShadowNote*> previewList;
    previewList.reserve(paramsList.size());

    const InputState& is = score->inputState();

    for (ShadowNoteParams& params : paramsList) {
        ShadowNote* preview = new ShadowNote(score);
        doShowShadowNote(score, *preview, params);
        previewList.push_back(preview);
    }

    const bool isUp = !is.rest() && previewList.front()->computeUp();
    bool isLeft = isUp;
    int prevLine = INT_MAX;

    auto correctNotePositionIfNeed = [&](ShadowNote* note) {
        if (paramsList.size() == 1) {
            return;
        }

        const bool conflict = std::abs(prevLine - note->lineIndex()) < 2;
        prevLine = note->lineIndex();

        if (conflict || (isUp != isLeft)) {
            isLeft = !isLeft;
        }

        if (isUp == isLeft) {
            return;
        }

        const RectF noteheadBbox = note->symBbox(note->noteheadSymbol());

        if (isLeft) {
            note->move(PointF(-noteheadBbox.width(), 0.));
        } else {
            note->move(PointF(noteheadBbox.width(), 0.));
        }
    };

    //! (each drawn as it is moved: here they are given in that order)
    if (isUp) {
        for (auto it = previewList.rbegin(); it != previewList.rend(); ++it) {
            correctNotePositionIfNeed(*it);
            drawn.push_back(*it);
        }
    } else {
        for (auto it = previewList.begin(); it != previewList.end(); ++it) {
            correctNotePositionIfNeed(*it);
            drawn.push_back(*it);
        }
    }

    return drawn;
}

namespace {
//! NotationRuler::LineType
enum class RulerLine {
    CurrentPosition,
    MainBeat,
    Subdivision,
};

//! NotationRuler::lineType
RulerLine rulerLineType(int lineTicks, int inputTicks, size_t lineIdx)
{
    if (lineTicks == inputTicks) {
        return RulerLine::CurrentPosition;
    }

    return lineIdx % 2 == 0 ? RulerLine::MainBeat : RulerLine::Subdivision;
}

//! NotationRuler::paintLine; gives the rectangle painted
muse::RectF paintRulerLine(muse::draw::Painter& painter, RulerLine type, const muse::PointF& point, double spatium, voice_idx_t voiceIdx,
                           const Score* score)
{
    using namespace muse::draw;
    muse::RectF rect;
    //! (NotationConfiguration::selectionColor: the engraving's)
    Color color = score->shadowNote()->configuration()->selectionColor(voiceIdx);

    switch (type) {
    case RulerLine::CurrentPosition:
        rect.setHeight(spatium * 4.);
        rect.setWidth(spatium * 2.);
        rect.setX(point.x() - rect.width() / 2);
        color.setAlpha(192);
        break;
    case RulerLine::MainBeat:
        rect.setHeight(spatium * 2.);
        rect.setWidth(spatium / 6.);
        rect.setX(point.x());
        color.setAlpha(192);
        break;
    case RulerLine::Subdivision:
        rect.setHeight(spatium);
        rect.setWidth(spatium / 6.);
        rect.setX(point.x());
        color.setAlpha(128);
        break;
    }

    rect.setY(point.y() - rect.height());

    if (type == RulerLine::CurrentPosition) {
        //! (UiConfiguration::iconsFontFamily, "MusescoreIcon")
        Font font(u"MusescoreIcon", Font::Type::Icon);
        font.setPointSizeF(spatium / 6.);

        painter.setPen(color);
        painter.setFont(font);
        //! drawText(rect, AlignHCenter | AlignBottom, DURATION_CURSOR): the page's text commands are drawn at a point
        //! (draw.ts), so the point Qt's alignment gives: the advance centred, the baseline the descent above the bottom
        const muse::String icon(muse::Char(static_cast<char16_t>(0xF492)));
        const FontMetrics metrics(font);
        painter.drawText(muse::PointF(rect.center().x() - metrics.horizontalAdvance(icon) / 2, rect.bottom() - metrics.descent()), icon);
    } else {
        painter.fillRect(rect, color);
    }
    return rect;
}
}

muse::RectF leve::paintInputRuler(const Score* score, muse::draw::Painter& painter)
{
    muse::RectF painted;
    const InputState& state = score->inputState();
    //! AbstractNotationPaintView::paint: usingNoteInputMethod(BY_DURATION), in note input
    if (!leve::noteInputMode(score) || !state.usingNoteEntryMethod(NoteEntryMethod::BY_DURATION)) {
        return painted;
    }

    //! NotationRuler::paint
    if (!state.isValid()) {
        return painted;
    }

    const Staff* staff = state.staff();
    const Segment* currSegment = state.segment();
    const System* system = currSegment->system();
    const Measure* measure = currSegment->measure();
    const SysStaff* sysStaff = system ? system->staff(state.staffIdx()) : nullptr;
    const TimeSig* timeSig = staff ? staff->timeSig(state.tick()) : nullptr;

    if (!measure || !sysStaff || !timeSig) {
        return painted;
    }

    const muse::PointF measurePos = measure->canvasPos();
    const int inputTicks = state.tick().ticks();
    const int measureTicks = measure->tick().ticks();
    const int ticksBeat = mu::engraving::ticks_beat(timeSig->denominator());
    const int subdivisionTicks = ticksBeat / 2;

    std::map<size_t, const Segment*> lineToSegment;

    for (const Segment& segment : measure->segments()) {
        if (!segment.isChordRestType()) {
            continue;
        }

        const int segmentTicks = segment.tick().ticks();
        if (segmentTicks % subdivisionTicks != 0) {
            continue; // this segment does not correspond to any line
        }

        const size_t line = (segmentTicks - measureTicks) / subdivisionTicks;
        lineToSegment[line] = &segment;
    }

    const size_t lineCount = timeSig->numerator() * 2;
    const double spatium = staff->score()->style().spatium();
    const double aboveStaffSpacing = spatium * 2;
    const double lineY = measurePos.y() + sysStaff->y() - aboveStaffSpacing;

    size_t prevAccurateLine = muse::nidx;
    bool currentPositionPainted = false;

    for (size_t i = 0; i < lineCount; ++i) {
        const int lineTicks = measureTicks + subdivisionTicks * static_cast<int>(i);
        double lineX = 0.0;

        auto it = lineToSegment.find(i);
        if (it != lineToSegment.end()) {
            lineX = measurePos.x() + it->second->x();
            prevAccurateLine = i;
        } else if (prevAccurateLine != muse::nidx) {
            auto prevIt = lineToSegment.find(prevAccurateLine);
            auto nextIt = std::next(prevIt);

            if (nextIt != lineToSegment.end()) {
                const size_t dist = nextIt->first - prevIt->first;
                const double segmentWidth = (nextIt->second->x() - prevIt->second->x()) / static_cast<double>(dist);
                lineX = measurePos.x() + prevIt->second->x() + segmentWidth * (i % dist);
            } else {
                const size_t dist = lineCount - prevIt->first;
                const double segmentWidth = (measure->width() - prevIt->second->x()) / static_cast<double>(dist);
                lineX = measurePos.x() + prevIt->second->x() + segmentWidth * (i % dist);
            }
        } else {
            //! (UNREACHABLE there)
            continue;
        }

        const RulerLine type = rulerLineType(lineTicks, inputTicks, i);
        painted = painted.united(paintRulerLine(painter, type, muse::PointF(lineX, lineY), spatium, state.voice(), score));
        currentPositionPainted |= type == RulerLine::CurrentPosition;
    }

    if (!currentPositionPainted) {
        const double lineX = measurePos.x() + currSegment->x();
        painted = painted.united(paintRulerLine(painter, RulerLine::CurrentPosition, muse::PointF(lineX, lineY), spatium, state.voice(),
                                                score));
    }
    return painted;
}

//! Item L9r6: Left and Right, with Ctrl or not (NotationActionController::move, MoveDirection::Left and Right)
static bool sidewaysOf(const std::string& code)
{
    return code == MOVE_LEFT || code == MOVE_RIGHT || code == MOVE_LEFT_QUICKLY || code == MOVE_RIGHT_QUICKLY;
}

//! Item L9r: the intervals, the four articulations, flip, the enharmonic spellings and repeat
static bool l9rAction(const std::string& code)
{
    SymId id;
    return intervalOf(code) != 0 || articulationOf(code, id) || code == FLIP || code == ENH_BOTH || code == ENH_CURRENT
           || code == REPEAT_SELECTION;
}

//! Item L9r2: the methods, Insert/overwrite and the real-time advance (the notes inserted are noteOf's)
static bool l9r2Action(const std::string& code)
{
    NoteEntryMethod method;
    return methodOf(code, method) || code == TOGGLE_INSERT_MODE || code == REALTIME_ADVANCE;
}

//! Item L9r3: the other actions on notes (noteToolOf)
static bool l9r3Action(const std::string& code)
{
    return noteToolOf(code) != NoteTool::NONE;
}

//! Item L9r4: the pastes with a scale, and the swap
static bool l9r4Action(const std::string& code)
{
    return code == PASTE_HALF || code == PASTE_DOUBLE || code == PASTE_SPECIAL || code == SWAP;
}

//! Item L9r5: the tablature's (the frets, the strings, its durations and its rest) and the percussion's keys
static bool l9r5Action(const std::string& code)
{
    Pad pad;
    return fretOf(code) >= 0 || code == STRING_ABOVE || code == STRING_BELOW || tabPadOf(code, pad) || code == REST_TAB
           || code == NOTE_ACTION;
}

//! Item L10b: the measures, the frames, split, join, remove range, remove empty trailing measures and the image (item
//! L42b: and the measures' notes twice as long)
static bool l10bAction(const std::string& code)
{
    BoxAction box;
    return boxActionOf(code, box) || code == SPLIT_MEASURE || code == JOIN_MEASURES || code == TIME_DELETE || code == DEL_EMPTY_MEASURES
           || code == ADD_IMAGE || code == DOUBLE_MEASURES;
}

//! Item L9r5: the ones on only when the input's staff is a tablature (NotationActionController::isTablatureStaff)
static bool tablatureAction(const std::string& code)
{
    Pad pad;
    return fretOf(code) >= 0 || code == STRING_ABOVE || code == STRING_BELOW || tabPadOf(code, pad);
}

bool leve::editing(const Score* score)
{
    return score && editValid(score);
}

bool leve::editGripStarted(const Score* score)
{
    return editing(score) && s_editData.curGrip != Grip::NO_GRIP;
}

void leve::editStart(Score* score, EngravingItem* element)
{
    startEditElement(score, element);
}

void leve::editEnd(Score* score)
{
    //! NotationInteraction::endEditElement (no text edited, no drag going on: the page's drag is one action)
    if (!editing(score)) {
        return;
    }
    doEndEditElement();
}

size_t leve::editEndings()
{
    return s_editEndings;
}

bool leve::editMoveAvailable(Score* score)
{
    return !editing(score) || editGripStarted(score) || s_editData.element->isTextBase();
}

void leve::editEndGrip(Score* score)
{
    if (editGripStarted(score)) {
        s_editData.curGrip = Grip::NO_GRIP;
    }
}

void leve::editAfterSelecting(Score* score, EngravingItem* element)
{
    if (element && score->selection().element() == element && element->needStartEditingAfterSelecting()) {
        startEditElement(score, element);
    }
}

std::string leve::editGripsJson(Score* score)
{
    if (!editing(score)) {
        return "null";
    }
    EngravingItem* element = s_editData.element;
    const EngravingItem* pageItem = element->findAncestor(ElementType::PAGE);
    const std::vector<Page*>& pages = score->pages();
    const auto found = pageItem ? std::find(pages.begin(), pages.end(), pageItem) : pages.end();
    if (element->gripsCount() == 0 || found == pages.end()) {
        return "null";
    }
    const PointF pageOffset = pageItem->pos();
    const double scale = muse::draw::DrawData::CANVAS_DPI / DPI;
    std::string points;
    for (const PointF& p : element->gripsPositions(s_editData)) {
        points += std::string(points.empty() ? "" : ", ") + "[" + std::to_string(p.x() * scale) + ", " + std::to_string(p.y() * scale) + "]";
    }
    //! updateGripAnchorLines: those of the current grip, else of the default one, but a line from a point to itself
    const Grip anchorLinesGrip = s_editData.curGrip == Grip::NO_GRIP ? element->defaultGrip() : s_editData.curGrip;
    std::string lines;
    for (const LineF& line : element->gripAnchorLines(anchorLinesGrip)) {
        if (line.p1() == line.p2()) {
            continue;
        }
        const LineF l = line.translated(-pageOffset);
        lines += std::string(lines.empty() ? "" : ", ") + "[" + std::to_string(l.p1().x() * scale) + ", " + std::to_string(l.p1().y() * scale)
                 + ", " + std::to_string(l.p2().x() * scale) + ", " + std::to_string(l.p2().y() * scale) + "]";
    }
    //! (EditModeRenderer::drawItem: those it draws with drawSlurTieSegment)
    const bool slur = element->isSlurTieSegment() || element->isLaissezVibSegment() || element->isPartialTieSegment()
                      || element->isHammerOnPullOffSegment() || element->isTappingHalfSlurSegment();
    return "{\"page\": " + std::to_string(found - pages.begin()) + ", \"points\": [" + points + "], \"cur\": "
           + std::to_string(static_cast<int>(s_editData.curGrip)) + ", \"slur\": " + (slur ? "true" : "false")
           + ", \"lines\": [" + lines + "]}";
}

void leve::editSave(const Score* score, std::string& state)
{
    //! Item L10c: a text edited, "G T <startUndoIdx> <row> <column> <selectLine> <selectColumn> <style> <valign> <size>
    //! <family> <oldXmlText>" (its TextEditData, the cursor without the input method's preedit; item L10c2: the cursor's
    //! format, which text-b and the others change for what is typed next, the family with "%" and spaces as "%25" and
    //! "%20"; and the text before the editing, its backslashes and line breaks escaped by a backslash, "\n" for a line
    //! break)
    if (::textEditing(score)) {
        const TextBase* text = toTextBase(s_editData.element);
        const TextEditData* ted = static_cast<const TextEditData*>(s_editData.getData(text).get());
        const TextCursor* cursor = ted->cursor();
        const size_t preedit = s_editData.preeditString.size();
        const size_t column = cursor->column() >= preedit ? cursor->column() - preedit : 0;
        std::string old;
        for (char c : ted->oldXmlText.toStdString()) {
            if (c == '\\') {
                old += "\\\\";
            } else if (c == '\n') {
                old += "\\n";
            } else {
                old += c;
            }
        }
        const CharFormat* format = cursor->format();
        std::string family;
        for (char c : format->fontFamily().toStdString()) {
            family += c == '%' ? std::string("%25") : c == ' ' ? std::string("%20") : std::string(1, c);
        }
        char size[32];
        std::snprintf(size, sizeof(size), "%.17g", format->fontSize());
        state += "G T " + std::to_string(ted->startUndoIdx) + " " + std::to_string(cursor->row()) + " " + std::to_string(column) + " "
                 + std::to_string(cursor->selectLine()) + " " + std::to_string(cursor->hasSelection() ? cursor->selectColumn() : column)
                 + " " + std::to_string(static_cast<int>(format->style())) + " " + std::to_string(static_cast<int>(format->valign())) + " "
                 + size + " " + (family.empty() ? std::string("%") : family) + " " + old + "\n";
        return;
    }
    if (editing(score)) {
        state += "G " + std::to_string(static_cast<int>(s_editData.curGrip)) + "\n";
    }
}

void leve::editRestore(Score* score, const std::string& grip)
{
    EngravingItem* element = score->selection().element();
    if (grip.empty() || !element) {
        editEnd(score);
        return;
    }
    //! Item L10c: the text edited, as editSave kept it
    if (grip.rfind("T ", 0) == 0) {
        std::istringstream in(grip.substr(2));
        int startUndoIdx = 0;
        size_t row = 0, column = 0, selectLine = 0, selectColumn = 0;
        int style = 0, valign = 0;
        double size = 0;
        std::string familyText;
        in >> startUndoIdx >> row >> column >> selectLine >> selectColumn >> style >> valign >> size >> familyText;
        in.get();
        std::string family;
        for (size_t k = 0; k < familyText.size(); ++k) {
            if (familyText[k] == '%' && k + 2 < familyText.size()) {
                family += static_cast<char>(std::strtol(familyText.substr(k + 1, 2).c_str(), nullptr, 16));
                k += 2;
            } else if (familyText[k] != '%') {
                family += familyText[k];
            }
        }
        std::string rest;
        std::getline(in, rest);
        std::string old;
        for (size_t k = 0; k < rest.size(); ++k) {
            if (rest[k] == '\\' && k + 1 < rest.size()) {
                ++k;
                old += rest[k] == 'n' ? '\n' : rest[k];
            } else {
                old += rest[k];
            }
        }
        if (!element->isTextBase()) {
            editEnd(score);
            return;
        }
        if (!::textEditing(score) || s_editData.element != element) {
            if (editing(score)) {
                doEndEditElement();
            }
            ::startEditText(score, element, PointF());
        }
        TextBase* text = toTextBase(element);
        TextEditData* ted = static_cast<TextEditData*>(s_editData.getData(text).get());
        if (!ted) {
            return;
        }
        ted->startUndoIdx = startUndoIdx;
        ted->oldXmlText = String::fromUtf8(old.c_str());
        s_editData.preeditString.clear();
        TextCursor* cursor = ted->cursor();
        cursor->setRow(row);
        cursor->setColumn(column);
        cursor->setSelectLine(selectLine);
        cursor->setSelectColumn(selectColumn);
        cursor->updateCursorFormat();
        //! (item L10c2: the format text-b and the others gave what is typed next)
        cursor->format()->setStyle(static_cast<FontStyle>(style));
        cursor->format()->setValign(static_cast<VerticalAlignment>(valign));
        cursor->format()->setFontSize(size);
        cursor->format()->setFontFamily(String::fromUtf8(family.c_str()));
        return;
    }
    if (::textEditing(score)) {
        doEndEditElement();
    }
    if (editing(score) && s_editData.element != element) {
        doEndEditElement();
    }
    const int index = std::atoi(grip.c_str());
    if (index >= 0 && index < element->gripsCount()) {
        startEditGrip(score, element, Grip(index));
    } else {
        startEditElement(score, element);
        if (editing(score)) {
            s_editData.curGrip = Grip::NO_GRIP;
        }
    }
}

bool leve::stringDataFrom(const std::string& args, StringData& data)
{
    std::istringstream in(args);
    std::string field;
    if (!std::getline(in, field, ';')) {
        return false;
    }
    char* end = nullptr;
    const long frets = std::strtol(field.c_str(), &end, 10);
    //! (the spin box's range: QSpinBox's minimum 0 and maximum 99)
    if (end == field.c_str() || *end || frets < 0 || frets > 99) {
        return false;
    }
    std::vector<instrString> strings;
    while (std::getline(in, field, ';')) {
        int pitch = 0;
        int open = 0;
        int startFret = 0;
        int useFlat = 0;
        char rest = 0;
        if (std::sscanf(field.c_str(), "%d,%d,%d,%d%c", &pitch, &open, &startFret, &useFlat, &rest) != 4 || pitch < 0 || pitch > 127) {
            return false;
        }
        instrString string(pitch, open != 0, startFret);
        string.useFlat = useFlat != 0;
        strings.push_back(string);
    }
    data = StringData(static_cast<int>(frets), strings);
    return true;
}

std::string leve::editStringsJson(const Score* score)
{
    const Instrument* instrument = score ? editStringsInstrument(score) : nullptr;
    if (!instrument) {
        return "null";
    }
    const StringData* data = instrument->stringData();
    std::string strings;
    for (const instrString& string : data->stringList()) {
        strings += std::string(strings.empty() ? "" : ", ") + "[" + std::to_string(string.pitch) + ", " + (string.open ? "1" : "0") + ", "
                   + std::to_string(string.startFret) + ", " + (string.useFlat ? "1" : "0") + "]";
    }
    return "{\"frets\": " + std::to_string(data->frets()) + ", \"strings\": [" + strings + "]}";
}

bool leve::percussionPads(const Score* score, Drumset& drumset, std::vector<int>& pads)
{
    const Drumset* inputDrumset = score ? score->inputState().drumset() : nullptr;
    if (!inputDrumset) {
        return false;
    }
    drumset = *inputDrumset;
    const int columns = static_cast<int>(drumset.percussionPanelColumns());
    if (columns <= 0) {
        return false;
    }
    std::map<int, int> placed; // index -> pitch
    std::vector<int> toAppend;
    for (int pitch = 0; pitch < DRUM_INSTRUMENTS; ++pitch) {
        if (!drumset.isValid(pitch)) {
            continue;
        }
        const int row = drumset.panelRow(pitch);
        const int column = drumset.panelColumn(pitch);
        if (column >= columns || row < 0 || column < 0) {
            toAppend.push_back(pitch);
            continue;
        }
        placed[row * columns + column] = pitch;
    }
    int requiredSize = placed.empty() ? 0 : placed.rbegin()->first + 1;
    for (int pitch : toAppend) {
        DrumInstrument& drum = drumset.drum(pitch);
        drum.panelRow = requiredSize / columns;
        drum.panelColumn = requiredSize % columns;
        placed[requiredSize++] = pitch;
    }
    requiredSize = ((requiredSize + columns - 1) / columns) * columns;
    pads.assign(requiredSize, -1);
    for (const auto& [index, pitch] : placed) {
        pads[index] = pitch;
    }
    //! removeEmptyRows: an empty row goes, but the first
    for (int row = static_cast<int>(pads.size()) / columns - 1; row >= 0; --row) {
        const bool empty = std::all_of(pads.begin() + row * columns, pads.begin() + (row + 1) * columns, [](int p) { return p < 0; });
        if (empty && pads.size() / columns > 1) {
            pads.erase(pads.begin() + row * columns, pads.begin() + (row + 1) * columns);
        }
    }
    return true;
}

namespace {
//! Item L9r21: Customize kit's m_originDrumset (kept by leve_action_kit) and the drumset its Load… read (kept by
//! leve_action_kit_load), while the dialog is open
Drumset s_kitOrigin;
Drumset s_kitLoaded;
//! Item L10i9: its m_instrumentKey (the part's id and the tick; the score, to know it is still the one shown)
const Score* s_kitScore = nullptr;
muse::ID s_kitPart;
int s_kitTicks = 0;
}

void leve::kitKeep(const Drumset& origin, const Score* score, const Part* part, int ticks)
{
    s_kitOrigin = origin;
    s_kitLoaded = Drumset();
    s_kitScore = score;
    s_kitPart = part ? part->id() : muse::ID();
    s_kitTicks = ticks;
}

Instrument* leve::kitInstrument(const Score* score, Part** part)
{
    //! NotationParts::replaceDrumset: the part of the key's id, and its instrument at the key's tick
    Part* p = score && score == s_kitScore && s_kitPart.isValid() ? score->partById(s_kitPart) : nullptr;
    Instrument* inst = p ? p->instrument(Fraction::fromTicks(s_kitTicks)) : nullptr;
    if (part) {
        *part = p;
    }
    return inst && inst->drumset() ? inst : nullptr;
}

void leve::kitKeepLoaded(const Drumset& loaded)
{
    s_kitLoaded = loaded;
}

bool leve::kitDrumset(const Score* score, const std::string& args, Drumset& out)
{
    std::istringstream in(args);
    std::string first;
    std::getline(in, first);
    const bool origin = first == "kit origin";
    const bool loaded = first == "kit loaded";
    if (!origin && !loaded && first != "kit") {
        return false;
    }
    const Instrument* inst = leve::kitInstrument(score, nullptr);
    if (!inst) {
        return false;
    }
    out = origin ? s_kitOrigin : loaded ? s_kitLoaded : *inst->drumset();
    std::string line;
    bool any = false;
    while (std::getline(in, line)) {
        std::vector<std::string> field;
        for (size_t from = 0;;) {
            const size_t tab = line.find('\t', from);
            field.push_back(line.substr(from, tab == std::string::npos ? std::string::npos : tab - from));
            if (tab == std::string::npos) {
                break;
            }
            from = tab + 1;
        }
        if (field.size() != 8) {
            return false;
        }
        char* end = nullptr;
        const long pitch = std::strtol(field[0].c_str(), &end, 10);
        const long staffLine = std::strtol(field[2].c_str(), nullptr, 10);
        const long voice = std::strtol(field[3].c_str(), nullptr, 10);
        const long stem = std::strtol(field[4].c_str(), nullptr, 10);
        if (*end || pitch < 0 || pitch >= DRUM_INSTRUMENTS || voice < 0 || voice >= static_cast<long>(VOICES) || stem < 0 || stem > 2) {
            return false;
        }
        DrumInstrument& drum = out.drum(static_cast<int>(pitch));
        if (field[1].empty()) {
            drum.notehead = NoteHeadGroup::HEAD_INVALID;
        } else if (field[1] == "custom") {
            drum.notehead = NoteHeadGroup::HEAD_CUSTOM;
        } else {
            drum.notehead = TConv::fromXml(AsciiStringView(field[1].c_str()), NoteHeadGroup::HEAD_NORMAL);
        }
        drum.line = static_cast<int>(staffLine);
        drum.voice = static_cast<int>(voice);
        drum.stemDirection = DirectionV(stem);
        drum.shortcut = String::fromStdString(field[5]);
        //! (the noteheads of the four types, by their SMuFL names: noSym for "")
        std::istringstream heads(field[6]);
        std::string sym;
        for (int type = 0; type < int(NoteHeadType::HEAD_TYPES); ++type) {
            if (!std::getline(heads, sym, ' ')) {
                return false;
            }
            drum.noteheads[type] = sym.empty() || sym == "-" ? SymId::noSym : SymNames::symIdByName(AsciiStringView(sym.c_str()));
        }
        drum.name = String::fromStdString(field[7]);
        any = true;
    }
    return any || origin || loaded;
}

// --- Item L10c: the text editing, as NotationInteraction keeps it in m_editData (startEditText, editElement on a text,
// editText, endEditText, changeTextCursorPosition, selectText, and the text's part of copySelection, deleteSelection and
// pasteSelection), and Add > Text (NotationActionController::addText, NotationInteraction::addTextToItem and addText)

namespace mu::engraving {
//! main.cpp's (patch 0048's hook): the pages laid out, for the page to draw again; a preedit is laid out by
//! layoutText1 only (NotationInteraction::editText), which no layout of the score tells of
void levePagesLaidOut(const Score* score, size_t first, size_t end, bool all);
}

namespace {
//! Item L10m: View > Show and Concert pitch (see SHOW_INVISIBLE). A setting of View > Show is the notation's, not
//! undoable: setScoreConfig's command (startEdit "Set score view settings", then apply) has nothing to undo, so it
//! leaves no step and the score as saved or not; the page keeps it to be done again (out.kept) and draws every page
//! again, the canvas showing it (patch 0053). Then, as setScoreConfig, an element selected alone that is no more shown
//! (an invisible one, Show invisible off) is no more selected. Concert pitch is the style's, undoable ("Display concert
//! pitch" or "Display transposed": NotationStyle::setStyleValue, Score::cmdConcertPitchChanged).
bool viewAction(Score* score, const std::string& code, leve::ActionOut& out)
{
    //! Item L10m2: a view mode (NotationViewInputController::setViewMode): the notation's view state takes it, which
    //! marks the project not saved outside the undo stack (NotationProject's listenNonUndoStackChanges: viewState()->
    //! stateChanged, markAsUnsaved) and is saved with it (NotationViewState::write, main.cpp's writeProjectExtras); and
    //! the score is laid out in it (NotationPainting::setViewMode). Nothing changes when it is the mode already. The
    //! desktop's NotationInteraction::onViewModeChanged deselects, in the horizontal views, only an element inside both a
    //! vertical frame and a fret diagram frame (its test), which none is: nothing to do for it here.
    if (viewModeAction(code)) {
        const LayoutMode mode = code == VIEW_MODE_PAGE ? LayoutMode::PAGE : code == VIEW_MODE_CONTINUOUS ? LayoutMode::LINE : LayoutMode::SYSTEM;
        if (score->layoutMode() == mode) {
            return true;
        }
        score->setLayoutMode(mode);
        score->doLayout();
        mu::engraving::levePagesLaidOut(score, 0, 0, true);
        out.outsideStack = true;
        return true;
    }
    if (code == CONCERT_PITCH) {
        const bool concert = !score->style().styleB(Sid::concertPitch);
        execute(score, concert ? "Display concert pitch" : "Display transposed", [&]() { score->cmdConcertPitchChanged(concert); });
        return true;
    }
    execute(score, "Set score view settings", [&]() {
        if (code == SHOW_INVISIBLE) {
            score->setShowInvisible(!score->isShowInvisible());
        } else if (code == SHOW_UNPRINTABLE) {
            score->setShowUnprintable(!score->showUnprintable());
        } else if (code == SHOW_FRAMES) {
            score->setShowFrames(!score->showFrames());
        } else if (code == SHOW_PAGEBORDERS) {
            score->setShowPageborders(!score->showPageborders());
        } else if (code == SHOW_SOUNDFLAGS) {
            score->setShowSoundFlags(!score->showSoundFlags());
        } else {
            score->setMarkIrregularMeasures(!score->markIrregularMeasures());
        }
    });
    const EngravingItem* selected = score->selection().element();
    if (selected && !selected->isInteractionAvailable()) {
        leve::selectionClear(score);
    }
    mu::engraving::levePagesLaidOut(score, 0, 0, true);
    out.kept = true;
    return true;
}

//! The page's own codes for the view's events on a text edited (leveedit.h)
const char TEXT_KEY[] = "text-key";
const char TEXT_INPUT[] = "text-input";
const char TEXT_PREEDIT[] = "text-preedit";
const char TEXT_CLICK[] = "text-click";
const char TEXT_SELECT[] = "text-select";
//! Item L10c4: a cell of Insert special characters applied to the text edited (PaletteWidget::applyElementAtIndex,
//! NotationInteraction::applyPaletteElement): `args` "sym <SMuFL name>" (a Symbol) or "char <code in hexadecimal>" (an
//! FSymbol)
const char TEXT_INSERT[] = "text-insert";
//! registerAction("edit-element", &Controller::startEditSelectedElement) and "edit-text" (startEditSelectedText)
const char EDIT_ELEMENT[] = "edit-element";
const char EDIT_TEXT[] = "edit-text";
//! registerAction("add-dynamic", &Interaction::toggleDynamicPopup, &Controller::noteOrRestSelected)
const char ADD_DYNAMIC[] = "add-dynamic";
//! Item L10c5: a button of the DynamicPopup (the app leve's: the desktop's popup calls DynamicPopupModel), "<page> <index>"
const char DYNAMIC_POPUP[] = "dynamic-popup";
//! Item L10i8: a control of the HarpPedalPopup or the CapoPopup (the app leve's: the desktop's popups call their
//! models), "<what> <value>" (elementPopup)
const char ELEMENT_POPUP[] = "element-popup";
//! Item L10i12: the partial tie popup closed (the app leve's: the desktop's popup calls PartialTiePopupModel::onClosed),
//! "<its tie's number>" (partialTieClosed)
const char PARTIAL_TIE_CLOSED[] = "partial-tie-closed";

//! registerAction("title-text", [this]() { addText(TextStyleType::TITLE); }) and the others of Add > Text that the app
//! has (the lyrics move between notes as they are typed: not yet, docs/LEVE.md). Item L10c3: instrument-change-text, whose
//! `args` is the instrument chosen (the page asks for it first, as for the palette's cell: item L10g7)
bool textStyleOf(const std::string& code, TextStyleType& type)
{
    static const std::pair<const char*, TextStyleType> codes[] = {
        { "instrument-change-text", TextStyleType::INSTRUMENT_CHANGE },
        { "title-text", TextStyleType::TITLE }, { "subtitle-text", TextStyleType::SUBTITLE },
        { "composer-text", TextStyleType::COMPOSER }, { "poet-text", TextStyleType::LYRICIST },
        { "part-text", TextStyleType::INSTRUMENT_EXCERPT }, { "frame-text", TextStyleType::FRAME },
        { "system-text", TextStyleType::SYSTEM }, { "staff-text", TextStyleType::STAFF },
        { "expression-text", TextStyleType::EXPRESSION }, { "rehearsalmark-text", TextStyleType::REHEARSAL_MARK },
        { "tempo", TextStyleType::TEMPO },
        //! (item L10f)
        { "chord-text", TextStyleType::HARMONY_A }, { "roman-numeral-text", TextStyleType::HARMONY_ROMAN },
        { "nashville-number-text", TextStyleType::HARMONY_NASHVILLE }, { "fingering-text", TextStyleType::FINGERING },
        { "sticking-text", TextStyleType::STICKING },
        //! (item L10e: registerAction("lyrics", [this]() { addText(TextStyleType::LYRICS_ODD); }))
        { "lyrics", TextStyleType::LYRICS_ODD },
    };
    for (const auto& [name, style] : codes) {
        if (code == name) {
            type = style;
            return true;
        }
    }
    return false;
}

bool textEditCode(const std::string& code)
{
    return code == TEXT_KEY || code == TEXT_INPUT || code == TEXT_PREEDIT || code == TEXT_CLICK || code == TEXT_SELECT
           || code == TEXT_INSERT;
}

//! Item L10c2: the formatting of the text edited. registerAction("text-b", &Interaction::toggleBold,
//! &Controller::isEditingText) and text-i, text-u, text-s (the font's style), text-sub and text-sup (its vertical
//! alignment); and the page's "text-font" and "text-size" (`args` the family, or the size in points), the Properties
//! panel's font and size on the text edited (TextSettingsModel's FONT_FACE and FONT_SIZE items)
const char TEXT_FONT[] = "text-font";
const char TEXT_SIZE[] = "text-size";
bool textFormatOf(const std::string& code, FontStyle& style, VerticalAlignment& align)
{
    static const std::pair<const char*, FontStyle> styles[] = {
        { "text-b", FontStyle::Bold }, { "text-i", FontStyle::Italic }, { "text-u", FontStyle::Underline }, { "text-s", FontStyle::Strike },
    };
    style = FontStyle::Normal;
    align = VerticalAlignment::AlignNormal;
    for (const auto& [name, s] : styles) {
        if (code == name) {
            style = s;
            return true;
        }
    }
    if (code == "text-sub" || code == "text-sup") {
        align = code == "text-sub" ? VerticalAlignment::AlignSubScript : VerticalAlignment::AlignSuperScript;
        return true;
    }
    return code == TEXT_FONT || code == TEXT_SIZE;
}

bool textFormatCode(const std::string& code)
{
    FontStyle style;
    VerticalAlignment align;
    return textFormatOf(code, style, align);
}

bool l10cAction(const std::string& code)
{
    TextStyleType type;
    return textStyleOf(code, type) || textEditCode(code) || textFormatCode(code) || code == EDIT_ELEMENT || code == EDIT_TEXT
           || code == ADD_DYNAMIC || code == DYNAMIC_POPUP || code == ELEMENT_POPUP || code == PARTIAL_TIE_CLOSED;
}

//! The actions of L10c that may change the score (the others only start the editing or move its cursor, which the next
//! one keeps with the editing: editSave)
bool l10cMayEdit(const std::string& code)
{
    TextStyleType type;
    return textStyleOf(code, type) || code == ADD_DYNAMIC || code == DYNAMIC_POPUP || code == ELEMENT_POPUP || code == PARTIAL_TIE_CLOSED
           || code == TEXT_KEY || code == TEXT_INPUT || code == TEXT_INSERT
           || textFormatCode(code);
}

//! NotationInteraction::isTextEditingStarted
bool textEditing(const Score* score)
{
    if (!editValid(score)) {
        return false;
    }
    const EngravingItem* element = s_editData.element;
    return element->isTextBase() && toTextBase(element)->cursor() && toTextBase(element)->cursor()->editing();
}

//! NotationInteraction::textEditingAllowed
bool textEditingAllowed(const EngravingItem* element)
{
    return element && element->isEditable() && (element->isTextBase() || element->isTBox());
}

//! notationinteraction.cpp's bindCursorPosToText
PointF bindCursorPosToText(const PointF& cursorPos, const EngravingItem* text)
{
    if (cursorPos.isNull() || !text || !text->isTextBase()) {
        return PointF();
    }
    const RectF bbox = text->canvasBoundingRect();
    return PointF(cursorPos.x() < bbox.left() ? bbox.left() : cursorPos.x() >= bbox.right() ? bbox.right() - 1 : cursorPos.x(),
                  cursorPos.y() < bbox.top() ? bbox.top() : cursorPos.y() >= bbox.bottom() ? bbox.bottom() - 1 : cursorPos.y());
}

//! NotationInteraction::endEditText (and endEditElement on a text): the text's changes become one (TextBase::endEdit)
void endEditText(Score* score)
{
    if (!textEditing(score)) {
        return;
    }
    doEndEditElement();
    leve::noteInputSelectionNotify(score);
}

//! NotationInteraction::startEditText(element, cursorPos): a text frame's text, selected alone, the cursor where the
//! point is (none: TextBase::startEdit keeps it where it was)
void startEditText(Score* score, EngravingItem* element, const PointF& cursorPos)
{
    if (!element) {
        return;
    }
    if (element->isTBox()) {
        element = toTBox(element)->text();
    }
    //! (select's needEndTextEditing: another text edited ends first)
    if (textEditing(score) && s_editData.element != element) {
        endEditText(score);
    }
    if (element != score->selection().element() || score->selection().elements().size() != 1) {
        score->select(element, SelectType::SINGLE, 0);
        leve::noteInputSelectionNotify(score);
    }
    s_editData.clear();
    s_editScore = score;
    s_editView.setScore(score);
    s_editData.element = element;
    s_editData.startMove = bindCursorPosToText(cursorPos, element);
    element->startEdit(s_editData);
}

//! NotationInteraction::startEditText(TextBase*), after adding a text: the editing of before ended, the text (or its
//! copy on the measure rest of a part) selected, and the cursor at its end
void startEditNewText(Score* score, TextBase* text)
{
    if (textEditing(score)) {
        endEditText(score);
    } else {
        doEndEditElement();
    }
    score->select(text, SelectType::SINGLE, 0);
    //! ScoreView::cmdAddText
    Measure* measure = text->findMeasure();
    if (measure && measure->hasMMRest() && text->links()) {
        Measure* mmRest = measure->mmRest();
        for (EngravingObject* link : *text->links()) {
            TextBase* linkedText = toTextBase(link);
            if (text != linkedText && linkedText->findMeasure() == mmRest) {
                text = linkedText;
                break;
            }
        }
    }
    startEditText(score, text, PointF());
    text->cursor()->moveCursorToEnd();
}

//! notationtypes.h's isVerticalBoxTextStyle
bool isVerticalBoxTextStyle(TextStyleType type)
{
    return type == TextStyleType::TITLE || type == TextStyleType::SUBTITLE || type == TextStyleType::COMPOSER
           || type == TextStyleType::LYRICIST || type == TextStyleType::INSTRUMENT_EXCERPT;
}

//! NotationInteraction::scoreHasMeasure
bool scoreHasMeasure(const Score* score)
{
    const Page* page = score->pages().empty() ? nullptr : score->pages().front();
    return page && !page->systems().empty() && !page->systems().front()->measures().empty();
}

//! NotationInteraction::canAddTextToItem (for the text styles the app adds)
bool canAddTextToItem(TextStyleType type, const EngravingItem* item)
{
    if (isVerticalBoxTextStyle(type)) {
        return item && item->isVBox();
    }
    if (type == TextStyleType::FRAME) {
        return item && item->isBox();
    }
    const bool harmony = type == TextStyleType::HARMONY_A || type == TextStyleType::HARMONY_ROMAN
                         || type == TextStyleType::HARMONY_NASHVILLE;
    if (harmony && item && item->isFretDiagram()) {
        return true;
    }
    static const std::set<TextStyleType> needSelectNoteOrRestTypes {
        TextStyleType::SYSTEM, TextStyleType::STAFF, TextStyleType::DYNAMICS, TextStyleType::EXPRESSION,
        TextStyleType::REHEARSAL_MARK, TextStyleType::INSTRUMENT_CHANGE, TextStyleType::FINGERING,
        TextStyleType::LH_GUITAR_FINGERING, TextStyleType::RH_GUITAR_FINGERING, TextStyleType::STRING_NUMBER,
        TextStyleType::STICKING, TextStyleType::HARMONY_A, TextStyleType::HARMONY_ROMAN, TextStyleType::HARMONY_NASHVILLE,
        TextStyleType::LYRICS_ODD, TextStyleType::TEMPO,
    };
    if (needSelectNoteOrRestTypes.count(type)) {
        static const std::set<ElementType> requiredElementTypes {
            ElementType::NOTE, ElementType::REST, ElementType::MMREST, ElementType::MEASURE_REPEAT, ElementType::CHORD,
        };
        return item && requiredElementTypes.count(item->type());
    }
    return true;
}

//! Item L10g7: the instrument chosen for an instrument change applied or dropped (NotationInteraction::selectInstrument's
//! dialog, which the page shows: it sends the action again with the template's id); empty when none is chosen yet (item
//! L10c3: Add > Text > Instrument change's too)
std::string s_changeInstrument;
//! Item L10g7: an instrument change was dropped with no instrument chosen (the page is to ask for one)
bool s_instrumentAsked = false;
//! Item L10g7: the command of the cell applied or dropped is rolled back (selectInstrument gave nothing: rollback)
bool s_paletteRollback = false;
//! Item L10g7: a fretboard diagram was applied or dropped (doFinishAddFretboardDiagram, once its command is done)
bool s_finishFretDiagram = false;
bool selectInstrument(Score* score, InstrumentChange* instrumentChange);

//! NotationInteraction::addText(type, item): "Add text", then showItem and the editing started (with the word of a
//! rehearsal mark or a tempo selected). Item L10c3: an instrument change asks for its instrument (selectInstrument: the
//! command rolled back and the page asked, s_instrumentAsked, until it is done again with one) and is not edited.
void addTextTo(Score* score, TextStyleType type, EngravingItem* item, leve::ActionOut& out)
{
    if (leve::noteInputMode(score)) {
        leve::noteInputEnd(score);
    }
    score->startCmd(TranslatableString("undoableAction", "Add text"));
    TextBase* text = score->addText(type, item);
    if (!text) {
        score->endCmd(true);
        return;
    }
    if (text->isInstrumentChange() && !selectInstrument(score, toInstrumentChange(text))) {
        score->endCmd(true);
        return;
    }
    if (text->hasVoiceAssignmentProperties()) {
        text->setInitialTrackAndVoiceAssignment(item->track(), false);
    }
    score->endCmd();
    leve::noteInputSelectionNotify(score);
    out.click.show = text;
    if (text->isInstrumentChange()) {
        return;
    }
    startEditNewText(score, text);
    if (text->isRehearsalMark() || text->isTempoText()) {
        text->cursor()->selectWord();
    }
}

//! NotationInteraction::addTextToItem
void addTextToItem(Score* score, TextStyleType type, EngravingItem* item, leve::ActionOut& out)
{
    if (!scoreHasMeasure(score)) {
        return;
    }
    if (!canAddTextToItem(type, item)) {
        MScore::setError(MsError::NO_NOTE_REST_SELECTED);
        leve::checkAndShowError();
        return;
    }
    addTextTo(score, type, item, out);
}

//! NotationActionController::addText: the item is the range's first element (NotationSelectionRange::
//! rangeStartSegment's firstElementForNavigation on its first staff) or the context item (the element selected, or else
//! the one the last click hit); the styles of a vertical frame go to the first one when the item is none
//! (addTextToTopFrame)
void addText(Score* score, TextStyleType type, leve::ActionOut& out)
{
    EngravingItem* item = nullptr;
    const Selection& selection = score->selection();
    if (selection.isRange()) {
        Segment* startSegment = selection.startSegment();
        if (startSegment && !startSegment->enabled()) {
            startSegment = startSegment->next1MMenabled();
        }
        if (startSegment && !startSegment->measure()->system()) {
            const Measure* mmr = startSegment->measure()->coveringMMRestOrThis();
            startSegment = !mmr || mmr->system() ? nullptr : mmr->first(SegmentType::ChordRest);
        }
        item = startSegment ? startSegment->firstElementForNavigation(selection.staffStart()) : nullptr;
    } else {
        item = selection.element();
        if (!item) {
            item = leve::hitContext(score);
        }
    }
    if (isVerticalBoxTextStyle(type) && (!item || !item->isVBox())) {
        addTextTo(score, type, nullptr, out);
        return;
    }
    addTextToItem(score, type, item, out);
}

//! NotationInteraction::toggleDynamicPopup on a note or a rest: a dynamic there, empty and edited (the page shows the
//! DynamicPopup while a dynamic is selected alone: leve_selection's "dynamic"). A hairpin's is toggleHairpinDynamic.
void addDynamic(Score* score, leve::ActionOut& out)
{
    EngravingItem* element = score->selection().element();
    if (!element || element->isHairpinSegment()) {
        return;
    }
    addTextToItem(score, TextStyleType::DYNAMICS, element, out);
}

// --- Item L10c5: the DynamicPopup and the dynamics at a hairpin's ends

void selectAndStartEditIfNeeded(Score* score, EngravingItem* element);

//! NotationInteraction::autoFlipHairpinsType: the hairpins that end or start at a dynamic chosen become a crescendo or a
//! diminuendo by the dynamics at their two ends
void autoFlipHairpinsType(Score* score, Dynamic* selDyn)
{
    const auto plain = [](const Dynamic* dynamic) {
        return dynamic->dynamicType() == DynamicType::OTHER || dynamic->dynamicType() >= DynamicType::FP;
    };
    if (!selDyn || plain(selDyn)) {
        return;
    }
    selDyn->findAdjacentHairpins();
    score->startCmd(TranslatableString("undoableAction", "Change hairpin type"));
    if (Hairpin* leftHp = selDyn->leftHairpin()) {
        const Dynamic* startDyn = leftHp->dynamicSnappedBefore();
        if (startDyn && !plain(startDyn) && !leftHp->isLineType()) {
            const bool dim = int(startDyn->dynamicType()) > int(selDyn->dynamicType());
            leftHp->undoChangeProperty(Pid::HAIRPIN_TYPE, int(dim ? HairpinType::DIM_HAIRPIN : HairpinType::CRESC_HAIRPIN));
        }
    }
    if (Hairpin* rightHp = selDyn->rightHairpin()) {
        const Dynamic* endDyn = rightHp->dynamicSnappedAfter();
        if (endDyn && !plain(endDyn) && !rightHp->isLineType()) {
            const bool cresc = int(endDyn->dynamicType()) > int(selDyn->dynamicType());
            rightHp->undoChangeProperty(Pid::HAIRPIN_TYPE, int(cresc ? HairpinType::CRESC_HAIRPIN : HairpinType::DIM_HAIRPIN));
        }
    }
    score->endCmd();
}

//! NotationInteraction::toggleDynamicPopup on a hairpin, after a drag of its start or end grip (NotationViewInputController::
//! mouseReleaseEvent: the "add-dynamic" action itself is off with a hairpin selected, noteOrRestSelected): the dynamic or
//! expression the grip's end snaps to selected (a dynamic's hairpins flipped by it), else an empty dynamic there, edited
void toggleHairpinDynamic(Score* score)
{
    EngravingItem* element = score->selection().element();
    if (!element || !element->isHairpinSegment() || !s_editData.element || s_editData.element != element
        || (s_editData.curGrip != Grip::START && s_editData.curGrip != Grip::END)) {
        return;
    }
    HairpinSegment* hairpinSeg = toHairpinSegment(element);
    Hairpin* hairpin = hairpinSeg->hairpin();
    const bool start = s_editData.curGrip == Grip::START;
    if (EngravingItem* dynOrExp = start ? hairpinSeg->findElementToSnapBefore() : hairpinSeg->findElementToSnapAfter()) {
        //! (if there is already a dynamic, select it instead of opening an empty popup)
        score->select(dynOrExp, SelectType::SINGLE, 0);
        leve::noteInputSelectionNotify(score);
        if (dynOrExp->isDynamic()) {
            autoFlipHairpinsType(score, toDynamic(dynOrExp));
        }
        return;
    }
    const Fraction tick = start ? hairpin->tick() : hairpin->tick2();
    score->startCmd(TranslatableString("undoableAction", "Add dynamic"));
    Measure* measure = score->tick2measure(tick);
    Segment* segment = measure ? measure->undoGetChordRestOrTimeTickSegment(tick) : nullptr;
    if (!segment) {
        score->endCmd(true);
        return;
    }
    Dynamic* dynamic = Factory::createDynamic(segment);
    dynamic->setParent(segment);
    dynamic->setTrack(start ? hairpin->track() : hairpin->track2());
    dynamic->setVoiceAssignment(hairpin->voiceAssignment());
    score->undoAddElement(dynamic);
    score->endCmd();
    startEditText(score, dynamic, PointF());
}

//! The dynamic the DynamicPopup is for (AbstractElementPopupModel's m_item: the element selected alone, or the text edited)
Dynamic* popupDynamic(Score* score)
{
    EngravingItem* element = score->selection().element();
    return element && element->isDynamic() ? toDynamic(element) : nullptr;
}

//! DynamicPopupModel's DYN_POPUP_PAGES: the dynamics of its pages (OTHER: page 6, the crescendo and the diminuendo)
const std::vector<std::vector<DynamicType> >& dynamicPopupPages()
{
    static const std::vector<std::vector<DynamicType> > pages = {
        { DynamicType::PP, DynamicType::P, DynamicType::MP, DynamicType::MF, DynamicType::F, DynamicType::FF },
        { DynamicType::FFF, DynamicType::FFFF, DynamicType::FFFFF },
        { DynamicType::FP, DynamicType::PF, DynamicType::SF, DynamicType::SFZ, DynamicType::SFF },
        { DynamicType::SFFZ, DynamicType::SFP, DynamicType::RFZ, DynamicType::RF, DynamicType::FZ },
        { DynamicType::PPPPPP, DynamicType::FFFFFF },
        { DynamicType::OTHER, DynamicType::OTHER },
        { DynamicType::PPPPP, DynamicType::PPPP, DynamicType::PPP },
    };
    return pages;
}

//! The DynamicPopup's buttons (`args` "<page> <index>", as DYN_POPUP_PAGES): DynamicPopupModel::addOrChangeDynamic, the
//! dynamic's type and text, its hairpins flipped by it and, while it is edited, its editing ended for its grips (Grip::DRAG);
//! and addHairpinToDynamic for the crescendo and the diminuendo (page 6): a hairpin after it, the one there removed when of
//! the same type or changed
bool dynamicPopup(Score* score, const std::string& args)
{
    Dynamic* dynamic = popupDynamic(score);
    std::istringstream in(args);
    int page = -1;
    int index = -1;
    in >> page >> index;
    const auto& pages = dynamicPopupPages();
    if (!dynamic || page < 0 || page >= int(pages.size()) || index < 0 || index >= int(pages[page].size())) {
        return false;
    }
    const DynamicType type = pages[page][index];
    if (type != DynamicType::OTHER) {
        score->startCmd(TranslatableString("undoableAction", "Add dynamic"));
        dynamic->undoChangeProperty(Pid::TEXT, Dynamic::dynamicText(type));
        dynamic->undoChangeProperty(Pid::DYNAMIC_TYPE, type);
        score->endCmd();
        autoFlipHairpinsType(score, dynamic);
        //! (hide the bounding box which appears when called using Ctrl+D)
        if (textEditing(score)) {
            endEditText(score);
            startEditGrip(score, dynamic, Grip::DRAG);
        }
        return true;
    }
    endEditText(score);
    const HairpinType hairpinType = index == 0 ? HairpinType::CRESC_HAIRPIN : HairpinType::DIM_HAIRPIN;
    if (Hairpin* existingHairpin = dynamic->rightHairpin()) {
        if (existingHairpin->hairpinType() == hairpinType) {
            score->startCmd(TranslatableString("undoableAction", "Remove hairpin"));
            score->undoRemoveElement(existingHairpin);
        } else {
            score->startCmd(TranslatableString("undoableAction", "Change hairpin type"));
            existingHairpin->undoChangeProperty(Pid::HAIRPIN_TYPE, int(hairpinType));
        }
        score->endCmd();
        return true;
    }
    score->startCmd(TranslatableString("undoableAction", "Add hairpin"));
    Hairpin* hairpin = Factory::createHairpin(score->dummy()->segment());
    hairpin->setHairpinType(hairpinType);
    score->addHairpinToDynamic(hairpin, dynamic);
    score->endCmd();
    selectAndStartEditIfNeeded(score, hairpin);
    leve::noteInputSelectionNotify(score);
    return true;
}

// --- Item L10i8: the other element popups (AbstractElementPopupModel): the harp pedal diagram's (HarpPedalPopupModel)
// and the capo's (CapoSettingsModel). Each is for the element selected alone (the model's m_item), and each change is
// one undo step.

//! The element the popup is for, when the app has its popup (hasElementEditPopup)
EngravingItem* popupElement(const Score* score)
{
    EngravingItem* element = score->selection().element();
    return leve::elementHasPopup(element) ? element : nullptr;
}

//! AbstractElementPopupModel::changeItemProperty: "Edit %1", the property unstyled when it was styled (with `keep`,
//! its flags as they are: the harp's "Diagram" and "Text", which the model passes as STYLED)
void changePopupProperty(Score* score, EngravingItem* item, Pid id, const PropertyValue& value, bool keep = false)
{
    PropertyFlags flags = keep ? PropertyFlags::STYLED : item->propertyFlags(id);
    if (flags == PropertyFlags::STYLED && !keep) {
        flags = PropertyFlags::UNSTYLED;
    }
    score->startCmd(TranslatableString("undoableAction", "Edit %1").arg(propertyUserName(id)));
    item->undoChangeProperty(id, value, flags);
    score->endCmd();
}

//! A text as a JSON string (a quote and a backslash escaped, a control character a space)
std::string popupJsonText(const String& value)
{
    std::string text = "\"";
    for (const char c : value.toStdString()) {
        if (c == '"' || c == '\\') {
            text += '\\';
            text += c;
        } else if (static_cast<unsigned char>(c) < 0x20) {
            text += ' ';
        } else {
            text += c;
        }
    }
    return text + "\"";
}

//! HarpPedalPopupModel: "pedals <7 positions>" (setDiagramPedalState: 0 flat, 1 natural, 2 sharp, D C B E F G A) and
//! "diagram 0|1" (setIsDiagram)
bool harpPopup(Score* score, HarpPedalDiagram* diagram, const std::string& what, std::istream& in)
{
    if (what == "diagram") {
        int on = -1;
        in >> on;
        if (on != 0 && on != 1) {
            return false;
        }
        if (diagram->isDiagram() != (on == 1)) {
            changePopupProperty(score, diagram, Pid::HARP_IS_DIAGRAM, PropertyValue(on == 1), true);
        }
        return true;
    }
    if (what != "pedals") {
        return false;
    }
    std::array<PedalPosition, HARP_STRING_NO> state;
    for (PedalPosition& position : state) {
        int value = -1;
        in >> value;
        if (value < 0 || value > int(PedalPosition::UNSET)) {
            return false;
        }
        position = PedalPosition(value);
    }
    if (state == diagram->getPedalState()) {
        return true;
    }
    score->startCmd(TranslatableString("undoableAction", "Edit harp pedal diagram"));
    diagram->undoChangePedalState(state);
    score->endCmd();
    return true;
}

//! The strings the capo may be on: CapoSettingsModel::init's (Part::stringData at its tick and staff)
size_t capoStrings(const EngravingItem* capo)
{
    const Part* part = capo->part();
    const StringData* data = part && capo->staff() ? part->stringData(capo->tick(), capo->staff()->idx()) : nullptr;
    return data ? data->strings() : 0;
}

//! CapoSettingsModel: "on 0|1" (setCapoIsOn), "mode <0-2>" (setTransposeMode), "fret <1-12>" (setFretPosition), "string
//! <index>" (toggleCapoForString), "user 0|1" (setCapoTextSpecifiedByUser), "text <text>" (setUserCapoText, the rest of
//! the line) and "placement <0|1>" (setCapoPlacement)
bool capoPopup(Score* score, Capo* capo, const std::string& what, std::istream& in)
{
    const CapoParams& params = capo->params();
    if (what == "text") {
        std::string rest;
        std::getline(in >> std::ws, rest);
        const String text = String::fromUtf8(rest.c_str());
        //! (userCapoText: the text only when the user gives it)
        const bool user = !capo->getProperty(Pid::CAPO_GENERATE_TEXT).toBool();
        if ((user ? capo->getProperty(Pid::TEXT).value<String>() : String()) != text) {
            changePopupProperty(score, capo, Pid::TEXT, PropertyValue(text));
        }
        return true;
    }
    int value = -1;
    in >> value;
    if (what == "on" && (value == 0 || value == 1)) {
        if (params.active != (value == 1)) {
            changePopupProperty(score, capo, Pid::ACTIVE, PropertyValue(value == 1));
        }
        return true;
    }
    if (what == "mode" && value >= 0 && value <= 2) {
        if (int(params.transposeMode) != value) {
            changePopupProperty(score, capo, Pid::CAPO_TRANSPOSE_MODE, PropertyValue(value));
        }
        return true;
    }
    if (what == "fret" && value >= 1 && value <= 12) {
        if (params.fretPosition != value) {
            changePopupProperty(score, capo, Pid::CAPO_FRET_POSITION, PropertyValue(value));
        }
        return true;
    }
    if (what == "string" && value >= 0 && size_t(value) < capoStrings(capo)) {
        std::vector<int> ignoredStrings;
        for (size_t i = 0; i < capoStrings(capo); ++i) {
            const bool ignored = params.ignoredStrings.count(string_idx_t(i)) > 0;
            if (int(i) == value ? !ignored : ignored) {
                ignoredStrings.push_back(int(i));
            }
        }
        changePopupProperty(score, capo, Pid::CAPO_IGNORED_STRINGS, PropertyValue(ignoredStrings));
        return true;
    }
    if (what == "user" && (value == 0 || value == 1)) {
        if (capo->getProperty(Pid::CAPO_GENERATE_TEXT).toBool() == (value == 1)) {
            changePopupProperty(score, capo, Pid::CAPO_GENERATE_TEXT, PropertyValue(value == 0));
        }
        return true;
    }
    if (what == "placement" && (value == int(PlacementV::ABOVE) || value == int(PlacementV::BELOW))) {
        if (int(capo->placement()) != value) {
            changePopupProperty(score, capo, Pid::PLACEMENT, PropertyValue(value));
        }
        return true;
    }
    return false;
}

// --- Item L10i10: the string tunings' popup (StringTuningsSettingsModel). The page knows the presets
// (string_tunings_presets.json, InstrumentsRepository::stringTuningsPresets) and sends the strings they give; the strings
// go from the lowest, the StringData's order (the popup lists them from the highest, "1").

//! changeItemProperty's change inside a command already open (the model's beginMultiCommands locks the undo stack)
void undoPopupProperty(EngravingItem* item, Pid id, const PropertyValue& value)
{
    PropertyFlags flags = item->propertyFlags(id);
    if (flags == PropertyFlags::STYLED) {
        flags = PropertyFlags::UNSTYLED;
    }
    item->undoChangeProperty(id, value, flags);
}

//! saveStrings: the StringData with these strings (a pitch and its flat each), its frets and the strings' other fields
//! kept (the list cut or grown to their number)
void saveTuningStrings(StringTunings* tunings, const std::vector<std::pair<int, bool> >& strings)
{
    const StringData* origin = tunings->stringData();
    std::vector<instrString> list = origin->stringList();
    list.resize(strings.size());
    for (size_t i = 0; i < strings.size(); ++i) {
        list[i].pitch = strings[i].first;
        list[i].useFlat = strings[i].second;
    }
    StringData data(origin->frets(), list);
    tunings->undoStringData(data);
}

//! "<count> <useFlats> <count pitches> <name>": a preset's strings and its name (the rest of the line), or false
bool readTuningPreset(std::istream& in, std::vector<std::pair<int, bool> >& strings, String& name)
{
    int count = -1;
    int flats = -1;
    in >> count >> flats;
    if (!in || count < 1 || count > 64 || (flats != 0 && flats != 1)) {
        return false;
    }
    for (int i = 0; i < count; ++i) {
        int pitch = -1;
        in >> pitch;
        if (!in || pitch < 0 || pitch > 127) {
            return false;
        }
        strings.emplace_back(pitch, flats == 1);
    }
    std::string rest;
    std::getline(in >> std::ws, rest);
    name = String::fromUtf8(rest.c_str());
    return !name.empty();
}

//! StringTuningsSettingsModel: "visible <indexes>" (toggleString: saveStringsVisibleState's list, "Edit visible
//! strings"), "preset <preset>" (setCurrentPreset, "Load string tunings preset": its name, its strings, all of them
//! shown), "count <preset>" (setCurrentNumberOfStrings, "Set number of strings": the number of the preset's strings, and
//! then the preset, the first one for that number) and "string <index> <pitch> <useFlat> [<name>]" (setStringValue, "Set
//! string tuning": the preset's name when updateCurrentPreset changes it, and that string's pitch)
bool tuningsPopup(Score* score, StringTunings* tunings, const std::string& what, std::istream& in)
{
    const std::vector<instrString>& current = tunings->stringData()->stringList();
    if (what == "visible") {
        std::vector<int> visible;
        int index = -1;
        while (in >> index) {
            if (index < 0 || size_t(index) >= current.size()) {
                return false;
            }
            visible.push_back(index);
        }
        changePopupProperty(score, tunings, Pid::STRINGTUNINGS_VISIBLE_STRINGS, PropertyValue(visible));
        return true;
    }
    if (what == "preset" || what == "count") {
        std::vector<std::pair<int, bool> > strings;
        String name;
        if (!readTuningPreset(in, strings, name)) {
            return false;
        }
        score->startCmd(what == "count" ? TranslatableString("undoableAction", "Set number of strings")
                        : TranslatableString("undoableAction", "Load string tunings preset"));
        if (what == "count") {
            undoPopupProperty(tunings, Pid::STRINGTUNINGS_STRINGS_COUNT, PropertyValue(int(strings.size())));
        }
        undoPopupProperty(tunings, Pid::STRINGTUNINGS_PRESET, PropertyValue(name));
        saveTuningStrings(tunings, strings);
        //! (saveStringsVisibleState: every string, from the highest)
        std::vector<int> visible;
        for (size_t i = strings.size(); i-- > 0;) {
            visible.push_back(int(i));
        }
        undoPopupProperty(tunings, Pid::STRINGTUNINGS_VISIBLE_STRINGS, PropertyValue(visible));
        score->endCmd();
        return true;
    }
    if (what != "string") {
        return false;
    }
    int index = -1;
    int pitch = -1;
    int flat = -1;
    in >> index >> pitch >> flat;
    if (!in || index < 0 || size_t(index) >= current.size() || pitch < 0 || pitch > 127 || (flat != 0 && flat != 1)) {
        return false;
    }
    std::string rest;
    std::getline(in >> std::ws, rest);
    std::vector<std::pair<int, bool> > strings;
    for (const instrString& string : current) {
        strings.emplace_back(string.pitch, string.useFlat);
    }
    strings[size_t(index)] = { pitch, flat == 1 };
    score->startCmd(TranslatableString("undoableAction", "Set string tuning"));
    if (!rest.empty()) {
        undoPopupProperty(tunings, Pid::STRINGTUNINGS_PRESET, PropertyValue(String::fromUtf8(rest.c_str())));
    }
    saveTuningStrings(tunings, strings);
    score->endCmd();
    return true;
}

// --- Item L10i11: the staff visibility popup (StaffVisibilityPopupModel and its EmptyStavesVisibilityModel), for the
// system of the StaffVisibilityIndicator selected. Each change is one undo step on that system's measures
// (cmdSetHideStaffIfEmptyOverride), named as the model names it.

//! The name of a part in the popup (EmptyStavesVisibilityModel::reload: its instrument's at the system's tick, its
//! whitespace collapsed)
String popupPartName(const Part* part, const System* system)
{
    return part->instrument(system->tick())->nameAsPlainText().simplified();
}

//! The name of a staff in the popup (Staff::staffName: its clef's, translated in the app's language, with the status
//! bar's texts)
String popupStaffName(const Staff* staff)
{
    const bool was = leve::statusScope(true);
    const String name = staff->staffName();
    leve::statusScope(was);
    return name;
}

//! EmptyStavesVisibilityModel: "part <index> 0|1" (setPartVisibility: each of its staves in the system, "Change part
//! visibility: %1"), "staff <index> 0|1" (setStaffVisibility, "Change staff visibility: %1") and "reset"
//! (resetAllVisibility: every staff back to automatic, "Reset all staff visibility"). As setData, 1 is AutoOnOff::ON (hide
//! when empty) and 0 OFF (always show): the popup's eye gives the visibility it shows (VisibilityBox::visibleToggled), so
//! the eye of a staff shown hides it and that of a staff hidden shows it.
bool stavesPopup(Score* score, StaffVisibilityIndicator* indicator, const std::string& what, std::istream& in)
{
    System* system = indicator->system();
    if (!system || system->staves().size() != score->nstaves()) {
        return false;
    }
    if (what == "reset") {
        score->startCmd(TranslatableString("notation/staffvisibilitypopup", "Reset all staff visibility"));
        for (staff_idx_t staffIdx = 0; staffIdx < score->nstaves(); ++staffIdx) {
            score->cmdSetHideStaffIfEmptyOverride(staffIdx, system, AutoOnOff::AUTO);
        }
        score->endCmd();
        return true;
    }
    int index = -1;
    int on = -1;
    in >> index >> on;
    if (!in || index < 0 || (on != 0 && on != 1)) {
        return false;
    }
    const AutoOnOff value = on == 1 ? AutoOnOff::ON : AutoOnOff::OFF;
    if (what == "part" && size_t(index) < score->parts().size()) {
        const Part* part = score->parts()[size_t(index)];
        score->startCmd(TranslatableString("notation/staffvisibilitypopup", "Change part visibility: %1").arg(popupPartName(part, system)));
        for (const Staff* staff : part->staves()) {
            score->cmdSetHideStaffIfEmptyOverride(staff->idx(), system, value);
        }
        score->endCmd();
        return true;
    }
    if (what == "staff" && size_t(index) < score->nstaves()) {
        score->startCmd(TranslatableString("notation/staffvisibilitypopup", "Change staff visibility: %1")
                        .arg(popupStaffName(score->staff(size_t(index)))));
        score->cmdSetHideStaffIfEmptyOverride(size_t(index), system, value);
        score->endCmd();
        return true;
    }
    return false;
}

// --- Item L10i12: the partial tie popup (PartialTiePopupModel): the places a tie before a repeat or a jump goes to, each
// toggled (TieJumpPointList::toggleJumpPoint, "Toggle partial tie"); a tie left with none removed when the popup closes
// (onClosed, "Remove partial tie", one undo step with the toggle before it).

//! PartialTiePopupModel::tie: the tie of the tie segment selected (ELEMENT_POPUP_TYPES: TIE_SEGMENT and
//! PARTIAL_TIE_SEGMENT, not a laissez vibrer's)
Tie* popupTie(const EngravingItem* element)
{
    return element && (element->type() == ElementType::TIE_SEGMENT || element->type() == ElementType::PARTIAL_TIE_SEGMENT)
           ? toTieSegment(element)->tie() : nullptr;
}

//! PartialTiePopupModel::canOpen: a tie with two places at least to go to, and a partial tie only going out
bool partialTieCanOpen(const EngravingItem* element)
{
    Tie* tie = popupTie(element);
    if (!tie) {
        return false;
    }
    tie->updatePossibleJumpPoints();
    if (!tie->tieJumpPoints() || tie->tieJumpPoints()->size() < 2) {
        return false;
    }
    return tie->isPartialTie() ? toPartialTie(tie)->isOutgoing() : true;
}

//! A tie as the page names it: its start note's track, tick and place in its chord ("<track> <tick> <index>"), which
//! names it again when the score is opened again and its changes are done again (the page says which tie's popup closed,
//! once another element may be selected)
std::string popupTieKey(const Tie* tie)
{
    const Note* note = tie ? tie->startNote() : nullptr;
    const Chord* chord = note ? note->chord() : nullptr;
    if (!chord) {
        return std::string();
    }
    const std::vector<Note*>& notes = chord->notes();
    const size_t index = size_t(std::find(notes.begin(), notes.end(), note) - notes.begin());
    return std::to_string(chord->track()) + " " + std::to_string(chord->tick().ticks()) + " " + std::to_string(index);
}

//! The tie a key names: the one its note starts
Tie* popupTieOf(Score* score, const std::string& key)
{
    std::istringstream in(key);
    long long track = -1;
    int tick = -1;
    long long index = -1;
    in >> track >> tick >> index;
    if (!in || track < 0 || tick < 0 || index < 0) {
        return nullptr;
    }
    const Segment* segment = score->tick2segment(Fraction::fromTicks(tick), true, SegmentType::ChordRest);
    const EngravingItem* element = segment ? segment->element(track_idx_t(track)) : nullptr;
    if (!element || !element->isChord() || size_t(index) >= toChord(element)->notes().size()) {
        return nullptr;
    }
    return toChord(element)->notes()[size_t(index)]->tieFor();
}

//! PartialTiePopupModel::toggleItemChecked: "jump <id>". A tie whose kind changes (a tie to the next note made partial,
//! or back) is replaced: the new one's first segment is edited and selected in its place.
bool tiePopup(Score* score, EngravingItem* element, const std::string& what, std::istream& in)
{
    Tie* tie = popupTie(element);
    std::string id;
    in >> id;
    if (what != "jump" || !tie || !tie->tieJumpPoints() || !tie->tieJumpPoints()->findJumpPoint(String::fromStdString(id))) {
        return false;
    }
    TieJumpPointList* jumpList = tie->tieJumpPoints();
    jumpList->toggleJumpPoint(String::fromStdString(id));
    Tie* newTie = jumpList->startTie();
    if (newTie && newTie != tie) {
        EngravingItem* front = newTie->segmentsEmpty() ? nullptr : newTie->frontSegment();
        //! (endEditGrip, endEditElement, startEditGrip(m_item, Grip::DRAG), and the old tie's segments unselected)
        doEndEditElement();
        for (SpannerSegment* seg : tie->spannerSegments()) {
            score->selection().remove(seg);
        }
        if (front) {
            score->select(front, SelectType::SINGLE, 0);
            startEditGrip(score, front, Grip::DRAG);
        }
    }
    return true;
}

//! PartialTiePopupModel::onClosed, for the tie `args` names (the page's "partial-tie-closed"): when no place it goes to
//! is left and its note still starts it, it is removed in the same undo step as the toggle before
bool partialTieClosed(Score* score, const std::string& args)
{
    Tie* tie = popupTieOf(score, args);
    Note* startNote = tie ? tie->startNote() : nullptr;
    if (!tie || !tie->allJumpPointsInactive() || !startNote || startNote->tieFor() != tie) {
        return false;
    }
    score->startCmd(TranslatableString("engraving", "Remove partial tie"));
    score->undoRemoveElement(tie);
    score->endCmd();
    if (s_editData.element && s_editData.element->isSpannerSegment() && toSpannerSegment(s_editData.element)->spanner() == tie) {
        doEndEditElement();
    }
    for (SpannerSegment* seg : tie->spannerSegments()) {
        score->selection().remove(seg);
    }
    //! ("Combine this with the last undoable action (which will be to remove a tie) so the user cannot undo to get a
    //! translucent tie")
    UndoStack* stack = score->undoStack();
    if (stack && stack->currentIndex() >= 2) {
        stack->mergeCommands(stack->currentIndex() - 2);
        //! (the stack's place is the toggle's again: the page is told the score changed, as for an editing's end)
        ++s_editEndings;
    }
    return true;
}

//! "element-popup <what> <value>" on the element selected alone
bool elementPopup(Score* score, const std::string& args)
{
    EngravingItem* element = popupElement(score);
    std::istringstream in(args);
    std::string what;
    in >> what;
    if (!element) {
        return false;
    }
    if (element->isHarpPedalDiagram()) {
        return harpPopup(score, toHarpPedalDiagram(element), what, in);
    }
    if (element->isCapo()) {
        return capoPopup(score, toCapo(element), what, in);
    }
    if (element->isStringTunings()) {
        return tuningsPopup(score, toStringTunings(element), what, in);
    }
    if (element->isStaffVisibilityIndicator()) {
        return stavesPopup(score, toStaffVisibilityIndicator(element), what, in);
    }
    if (popupTie(element)) {
        return tiePopup(score, element, what, in);
    }
    //! (the sound flag popup has no control here: its options come from the sound's presets, which MS Basic has not,
    //! item L10i12)
    return false;
}

//! NotationActionController::startEditSelectedElement and startEditSelectedText, `args` "" or "page x y" (the point of
//! the click that started it, as leve_page_json's units): a text is edited (startEditText), and edit-element edits any
//! other element as by its grips (startEditElement). The instrument name's Staff properties, the popups of the
//! elements item L10i8 has not got yet and the header and footer's Style dialog are not in the app yet.
bool startEditSelected(Score* score, const std::string& args, bool anyElement)
{
    EngravingItem* element = score->selection().element();
    if (!element) {
        return false;
    }
    PointF pos;
    std::istringstream in(args);
    if (!args.empty() && !canvasPointOf(score, in, pos)) {
        return false;
    }
    //! Item L10i8: an element with a popup that is not a text toggles its popup ("notation-popup-menu"), which the page
    //! does: nothing is edited
    if (anyElement && leve::elementHasPopup(element) && !textEditingAllowed(element)) {
        return true;
    }
    if (textEditingAllowed(element)) {
        if (!textEditing(score) || s_editData.element != (element->isTBox() ? toTBox(element)->text() : element)) {
            startEditText(score, element, pos);
        }
        return true;
    }
    if (anyElement) {
        startEditElement(score, element);
    }
    return true;
}

KeyboardModifiers modifiersOf(int mods)
{
    KeyboardModifiers modifiers = NoModifier;
    if (mods & 1) {
        modifiers |= ShiftModifier;
    }
    if (mods & 2) {
        modifiers |= ControlModifier;
    }
    if (mods & 4) {
        modifiers |= AltModifier;
    }
    if (mods & 8) {
        modifiers |= KeypadModifier;
    }
    return modifiers;
}

//! NotationInteraction::editElement and handleKeyPress for a key on the text edited (doTextEdit, with the straight
//! quotes made curly in a change of their own), `args` "<Qt key> <modifiers> <text>": the key's code (Qt::Key), the
//! modifiers (1 Shift, 2 Ctrl, 4 Alt, 8 the number pad) and the text it types (QKeyEvent::text, "" for none). A key the
//! text does not take moves it, as handleKeyPress does after (the arrows).
bool textKey(Score* score, const std::string& args)
{
    if (!textEditing(score)) {
        return false;
    }
    const size_t first = args.find(' ');
    const size_t second = first == std::string::npos ? std::string::npos : args.find(' ', first + 1);
    if (second == std::string::npos) {
        return false;
    }
    const int key = std::atoi(args.substr(0, first).c_str());
    const int mods = std::atoi(args.substr(first + 1, second - first - 1).c_str());
    const String typed = String::fromUtf8(args.substr(second + 1).c_str());

    TextBase* text = toTextBase(s_editData.element);
    s_editData.modifiers = modifiersOf(mods);
    s_editData.key = key;
    s_editData.s = typed;

    //! editElement: Enter ends a chord symbol's editing
    if (text->isHarmony() && (key == Key_Return || key == Key_Enter)) {
        endEditText(score);
        return true;
    }

    //! doTextEdit
    score->startCmd(TranslatableString("undoableAction", "Keystroke edit"));
    if (text->edit(s_editData)) {
        score->endCmd();
        const bool singleQuote = typed == u"'";
        const bool doubleQuote = typed == u"\"";
        if ((singleQuote || doubleQuote) && textEditing(score)) {
            TextEditData* ted = static_cast<TextEditData*>(s_editData.getData(text).get());
            TextCursor* cursor = ted ? ted->cursor() : nullptr;
            if (cursor) {
                bool useCloseQuote = false;
                const int row = static_cast<int>(cursor->row());
                const int col = static_cast<int>(cursor->column());
                if (col > 1) {
                    const String prev = cursor->extractText(row, col - 2, row, col - 1);
                    useCloseQuote = !prev.isEmpty() && !prev.front().isSpace();
                }
                score->startCmd(TranslatableString("undoableAction", "Keystroke edit"));
                cursor->movePosition(TextCursor::MoveOperation::Left);
                score->undo(new RemoveText(cursor, typed), &s_editData);
                //! (muse::mtrc("notation", …): the engine has no translations, the English marks)
                const String replacement = singleQuote ? (useCloseQuote ? u"’" : u"‘") : (useCloseQuote ? u"”" : u"“");
                text->insertText(s_editData, replacement);
                score->endCmd();
            }
        }
        leve::noteInputSelectionNotify(score);
        return true;
    }
    score->endCmd(true);

    //! handleKeyPress: the element's own edit again ("Keystroke edit", rolled back), then the arrows move it
    if (mods & 4) {
        return true;
    }
    const double vRaster = MScore::vRaster();
    const double hRaster = MScore::hRaster();
    PointF delta;
    switch (key) {
    case Key_Left:
        delta = PointF(-nudgeDistance(s_editData, hRaster), 0);
        break;
    case Key_Right:
        delta = PointF(nudgeDistance(s_editData, hRaster), 0);
        break;
    case Key_Up:
        delta = PointF(0, -nudgeDistance(s_editData, vRaster));
        break;
    case Key_Down:
        delta = PointF(0, nudgeDistance(s_editData, vRaster));
        break;
    default:
        return true;
    }
    updateGripRects();
    nudgeGrip(score, delta, hRaster, vRaster, "Keystroke edit");
    return true;
}

//! NotationInteraction::editText (TextBase::inputTransition): the input method's text, `commit` the text it gives for
//! good ("Edit text") or else `preedit`, what it shows while composing, in the text without a change of the undo stack
void textInputMethod(Score* score, const String& commit, const String& preedit)
{
    TextBase* text = toTextBase(s_editData.element);
    TextCursor* cursor = text->cursor();
    String& preeditString = s_editData.preeditString;
    //! (the preedit before removed)
    size_t n = preeditString.size();
    while (n--) {
        if (cursor->movePosition(TextCursor::MoveOperation::Left)) {
            TextBlock& curLine = cursor->curLine();
            curLine.remove(static_cast<int>(cursor->column()), cursor);
            text->triggerLayout();
            text->setTextInvalid();
        }
    }
    if (!commit.isEmpty()) {
        score->startCmd(TranslatableString("undoableAction", "Edit text"));
        text->insertText(s_editData, commit);
        score->endCmd();
        preeditString.clear();
        leve::noteInputSelectionNotify(score);
        return;
    }
    preeditString = preedit;
    if (!preeditString.isEmpty()) {
        cursor->updateCursorFormat();
        text->editInsertText(cursor, preeditString);
        text->setTextInvalid();
    }
    score->renderer()->layoutText1(text);
    score->update();
    if (const Page* page = toPage(text->findAncestor(ElementType::PAGE))) {
        const size_t index = page->pageNumber();
        mu::engraving::levePagesLaidOut(score, index, index + 1, false);
    }
}

//! NotationViewInputController's press on the text edited (updateTextCursorPosition: changeTextCursorPosition, the
//! cursor there; with Shift the selection grown to it) and the drag that may follow (NotationInteraction::drag: the
//! selection to each point, TextBase::dragTo), `args` "<modifiers> <page x y of the press> [<page x y> …]"
bool textClick(Score* score, const std::string& args)
{
    if (!textEditing(score)) {
        return false;
    }
    std::istringstream in(args);
    int mods = 0;
    in >> mods;
    std::vector<PointF> points;
    for (PointF pos; canvasPointOf(score, in, pos);) {
        points.push_back(pos);
    }
    if (points.empty()) {
        return false;
    }
    TextBase* text = toTextBase(s_editData.element);
    s_editData.modifiers = modifiersOf(mods);
    s_editData.startMove = bindCursorPosToText(points.front(), text);
    text->mousePress(s_editData);
    for (size_t k = 1; k < points.size(); ++k) {
        s_editData.pos = points[k];
        text->dragTo(s_editData);
    }
    return true;
}

//! NotationInteraction::selectText: "word" (a double click on the text edited) or "all" (a triple click)
bool textSelect(Score* score, const std::string& args)
{
    if (!textEditing(score) || (args != "word" && args != "all")) {
        return false;
    }
    TextBase* text = toTextBase(s_editData.element);
    text->select(s_editData, args == "word" ? SelectTextType::Word : SelectTextType::All);
    text->endHexState(s_editData);
    text->setPrimed(false);
    return true;
}

//! NotationInteraction::copySelection on the text edited: the selected text, rich (TextEditData::mimeRichTextFormat)
//! and plain, when there is some
void copyText(leve::ActionOut& out)
{
    TextBase* text = toTextBase(s_editData.element);
    text->editCopy(s_editData);
    TextEditData* ted = static_cast<TextEditData*>(s_editData.getData(text).get());
    if (!ted->selectedText.isEmpty()) {
        out.copied = true;
        out.clipboard = std::string(TextEditData::mimeRichTextFormat) + "\n" + ted->selectedText.toStdString();
        out.plainText = ted->selectedPlainText.toStdString();
        out.textCopied = true;
    }
}

//! NotationInteraction::deleteSelection on the text edited ("Delete"): the selected text, or else the character before
//! the cursor
void deleteText(Score* score)
{
    TextBase* text = toTextBase(s_editData.element);
    score->startCmd(TranslatableString("undoableAction", "Delete"));
    if (!text->deleteSelectedText(s_editData)) {
        s_editData.key = Key_Backspace;
        s_editData.modifiers = {};
        text->edit(s_editData);
    }
    leve::checkAndShowError();
    score->endCmd();
    leve::noteInputSelectionNotify(score);
}

//! NotationInteraction::pasteSelection and pasteIntoTextEdit on the text edited ("Paste"): the rich text a text's copy
//! gave, or else the plain text, from `clipboard` ("<MIME type>\n<data>": TextEditData::mimeRichTextFormat or
//! "text/plain"). Item L10e: a lyric takes only the first syllable of another program's text (extractSyllable) and goes
//! on to the next one as its separator says ("-" navigateToNextSyllable, "_" addMelisma, else navigateToLyrics), all in
//! the paste's command; the rest of the text is what the clipboard keeps for the next paste (out.systemText)
String extractSyllable(const String& text);
void navigateNextSyllable(Score* score, leve::ActionOut& out);
void addMelisma(Score* score, leve::ActionOut& out);
void navigateLyrics(Score* score, bool back, bool moveOnly, bool end, leve::ActionOut& out);
void pasteText(Score* score, const std::string& clipboard, leve::ActionOut& out)
{
    TextBase* text = toTextBase(s_editData.element);
    const size_t lineEnd = clipboard.find('\n');
    const std::string type = lineEnd == std::string::npos ? std::string() : clipboard.substr(0, lineEnd);
    const String data = lineEnd == std::string::npos ? String() : String::fromUtf8(clipboard.substr(lineEnd + 1).c_str());
    score->startCmd(TranslatableString("undoableAction", "Paste"));
    if (type == TextEditData::mimeRichTextFormat) {
        text->paste(s_editData, data);
    } else if (type == "text/plain") {
        const bool lyrics = text->isLyrics();
        const String textForPaste = (!data.startsWith(u'<') || !data.contains(u'>')) && lyrics ? extractSyllable(data) : data;
        text->paste(s_editData, textForPaste);
        if (!textForPaste.isEmpty() && lyrics) {
            out.click.wasRange = score->selection().isRange();
            if (textForPaste.endsWith(u'-')) {
                navigateNextSyllable(score, out);
            } else if (textForPaste.endsWith(u'_')) {
                addMelisma(score, out);
            } else {
                navigateLyrics(score, false, false, false, out);
            }
            out.click.isRange = score->selection().isRange();
            out.click.changed = true;
            //! (QString::remove(0, indexOf + size): the text after the syllable)
            const int at = static_cast<int>(data.indexOf(textForPaste));
            const int removed = std::max(0, std::min(static_cast<int>(data.size()), at + static_cast<int>(textForPaste.size())));
            out.systemTextSet = true;
            out.systemText = data.mid(removed).toStdString();
        }
    }
    score->endCmd();
    leve::noteInputSelectionNotify(score);
    leve::checkAndShowError();
}

//! Item L10c4: Insert special characters' cell applied to the text edited (TEXT_INSERT). NotationInteraction::
//! applyPaletteElement ("Apply palette element: %1") with the text the selection, and applyDropPaletteElement with the
//! editing's EditData: TextBase::acceptDrop and drop (a Symbol: insertSym, the symbol in the font ScoreText, which the
//! file keeps as <sym>; an FSymbol: its character, in the text's font when the cursor's was ScoreText)
bool textInsert(Score* score, const std::string& args)
{
    EngravingItem* dropped = nullptr;
    if (args.rfind("sym ", 0) == 0) {
        const SymId id = SymNames::symIdByName(String::fromUtf8(args.substr(4).c_str()));
        if (id == SymId::noSym) {
            return false;
        }
        Symbol* symbol = Factory::createSymbol(score->dummy());
        symbol->setSym(id);
        dropped = symbol;
    } else if (args.rfind("char ", 0) == 0) {
        char* end = nullptr;
        const unsigned long code = std::strtoul(args.c_str() + 5, &end, 16);
        if (end == args.c_str() + 5 || *end || code == 0 || code > 0x10FFFF || (code >= 0xD800 && code <= 0xDFFF)) {
            return false;
        }
        FSymbol* symbol = Factory::createFSymbol(score->dummy());
        symbol->setCode(static_cast<char32_t>(code));
        dropped = symbol;
    } else {
        return false;
    }
    TextBase* text = toTextBase(s_editData.element);
    s_editData.dropElement = dropped;
    s_editData.track = text->track();
    if (score->selection().isNone() || !text->acceptDrop(s_editData)) {
        s_editData.dropElement = nullptr;
        delete dropped;
        return false;
    }
    score->startCmd(TranslatableString("undoableAction", "Apply palette element: %1").arg(dropped->typeUserName()));
    //! (drop deletes the element dropped)
    text->drop(s_editData);
    s_editData.dropElement = nullptr;
    score->setSelectionChanged(true);
    score->endCmd();
    leve::noteInputSelectionNotify(score);
    leve::checkAndShowError();
    return true;
}

// --- Item L10g: a palette's cell applied to the selection (PALETTE_APPLY)

//! NotationInteraction::selectAndStartEditIfNeeded. (Item L10g7: select's needEndTextEditing: a text edited while a
//! cell was dropped ends here, inside the drop's command, as the desktop's does)
void selectAndStartEditIfNeeded(Score* score, EngravingItem* element)
{
    if (element->isSpanner() && !toSpanner(element)->segmentsEmpty()) {
        element = toSpanner(element)->frontSegment();
    }
    if (textEditing(score) && element != s_editData.element
        && !(s_editData.element && s_editData.element->isStaffText() && element->isSoundFlag()
             && element->parentItem() == s_editData.element)) {
        endEditText(score);
    }
    score->select(element, SelectType::SINGLE, 0);
    if (element->needStartEditingAfterSelecting()) {
        startEditElement(score, element);
    }
}

//! NotationInteraction::cleanupDrumsetChanges
void cleanupDrumsetChanges(Score* score, InstrumentChange* instrumentChange)
{
    Part* part = instrumentChange ? instrumentChange->part() : nullptr;
    Instrument* newInstrument = instrumentChange ? instrumentChange->instrument() : nullptr;
    if (!part || !newInstrument) {
        return;
    }
    for (auto pair : part->instruments()) {
        const Instrument* otherInst = pair.second;
        if (!otherInst || otherInst == newInstrument) {
            continue;
        }
        // If the following conditional is true, it means that we're trying to change to a drumset that already exists
        // for this part (see the desktop's comment): the patch of the existing drumset is copied into the new one
        if (otherInst->drumset() && newInstrument->id() == otherInst->id()) {
            score->undo(new ChangeDrumset(newInstrument, *otherInst->drumset(), part));
            return;
        }
    }
}

//! NotationInteraction::selectInstrument: the instrument chosen (s_changeInstrument) set up on the instrument change;
//! false when none is chosen yet (s_instrumentAsked) or there is no such template
bool selectInstrument(Score* score, InstrumentChange* instrumentChange)
{
    if (!instrumentChange) {
        return false;
    }
    if (s_changeInstrument.empty()) {
        s_instrumentAsked = true;
        return false;
    }
    const InstrumentTemplate* found = leve::instrumentTemplate(s_changeInstrument);
    if (!found) {
        return false;
    }
    //! (a copy, as SelectInstrumentsScenario gives one; Instrument::fromTemplate, as the dialog's onResolve)
    const InstrumentTemplate copy(*found);
    Instrument newInstrument = Instrument::fromTemplate(&copy);
    instrumentChange->setInit(true);
    instrumentChange->setupInstrument(&newInstrument);
    if (newInstrument.useDrumset()) {
        cleanupDrumsetChanges(score, instrumentChange);
    }
    return true;
}

//! NotationInteraction::doFinishAddFretboardDiagram, after the command of the drop: a fretboard diagram selected alone,
//! without a chord symbol, gets one ("Add chord symbol to fretboard diagram", a command of its own, so that the text
//! left empty takes away only itself), selected and edited
void finishAddFretboardDiagram(Score* score)
{
    EngravingItem* selectedElement = score->selection().element();
    if (!selectedElement || !selectedElement->isFretDiagram()) {
        return;
    }
    FretDiagram* fretDiagram = toFretDiagram(selectedElement);
    if (!fretDiagram->harmonyPlainText().empty()) {
        return;
    }
    score->startCmd(TranslatableString("undoableAction", "Add chord symbol to fretboard diagram"));
    TextBase* text = score->addText(TextStyleType::HARMONY_A, fretDiagram);
    score->endCmd();
    if (text) {
        startEditNewText(score, text);
        leve::noteInputSelectionNotify(score);
    }
}

// --- Item L10f: the figured bass, the chord symbols' diagrams and notes, and the navigation of the chord symbols and of
// the figured bass as they are typed

//! registerAction("figured-bass", …addFiguredBass), "add-fretboard-diagram" (addFretboardDiagram) and
//! "realize-chord-symbols" (openRealizeChordSymbolsDialog; `args` "" for the dialog, or "<literal> <voicing> <duration>",
//! what its OK does)
const char FIGURED_BASS[] = "figured-bass";
const char ADD_FRETBOARD_DIAGRAM[] = "add-fretboard-diagram";
const char REALIZE_CHORD_SYMBOLS[] = "realize-chord-symbols";

bool l10fAction(const std::string& code)
{
    return code == FIGURED_BASS || code == ADD_FRETBOARD_DIAGRAM || code == REALIZE_CHORD_SYMBOLS;
}

//! Where a key of the text's navigation goes
struct TextMove {
    enum class To {
        NONE,
        NEAR,       //!< the next or the previous note, rest, beat or sign (next-word, next- and prev-text-element)
        BEAT,       //!< the next or the previous beat (next- and prev-beat-TEXT)
        MEASURE,    //!< the next or the previous measure (notation-move-left and -right, quickly too)
        TICKS       //!< a duration after (advance-longa to advance-64)
    } to = To::NONE;
    bool back = false;
    Fraction ticks;
};

TextMove textMoveOf(const std::string& code)
{
    using To = TextMove::To;
    static const std::pair<const char*, TextMove> codes[] = {
        { "next-word", { To::NEAR, false, {} } }, { "next-text-element", { To::NEAR, false, {} } },
        { "prev-text-element", { To::NEAR, true, {} } }, { "next-beat-TEXT", { To::BEAT, false, {} } },
        { "prev-beat-TEXT", { To::BEAT, true, {} } }, { MOVE_LEFT, { To::MEASURE, true, {} } },
        { MOVE_LEFT_QUICKLY, { To::MEASURE, true, {} } }, { MOVE_RIGHT, { To::MEASURE, false, {} } },
        { MOVE_RIGHT_QUICKLY, { To::MEASURE, false, {} } }, { "advance-longa", { To::TICKS, false, Fraction(4, 1) } },
        { "advance-breve", { To::TICKS, false, Fraction(2, 1) } }, { "advance-1", { To::TICKS, false, Fraction(1, 1) } },
        { "advance-2", { To::TICKS, false, Fraction(1, 2) } }, { "advance-4", { To::TICKS, false, Fraction(1, 4) } },
        { "advance-8", { To::TICKS, false, Fraction(1, 8) } }, { "advance-16", { To::TICKS, false, Fraction(1, 16) } },
        { "advance-32", { To::TICKS, false, Fraction(1, 32) } }, { "advance-64", { To::TICKS, false, Fraction(1, 64) } },
    };
    for (const auto& [name, move] : codes) {
        if (code == name) {
            return move;
        }
    }
    return {};
}

//! The codes that only move between texts (the arrows are also the selection's)
bool textMoveCode(const std::string& code)
{
    return !sidewaysOf(code) && textMoveOf(code).to != TextMove::To::NONE;
}

//! Item L10c3: the texts that go to the one of the next or previous note or rest, and only so (resolveTextNavigationAvailable's
//! NearNoteOrRest without the chord symbols, the figured bass and the lyrics: navigateToNearText)
bool nearText(const EngravingItem* text)
{
    return text->isFingering() || text->isSticking();
}

//! Whether the text edited moves by `move` (NotationActionController's conditions: the beats only between chord symbols;
//! item L10c3: a fingering and a sticking only to the next or previous note or rest)
bool textMoves(const Score* score, const TextMove& move)
{
    if (move.to == TextMove::To::NONE || !textEditing(score)) {
        return false;
    }
    const EngravingItem* text = s_editData.element;
    return text->isHarmony() || (text->isFiguredBass() && move.to != TextMove::To::BEAT)
           || ((nearText(text) || text->isLyrics()) && move.to == TextMove::To::NEAR);
}

//! NotationInteraction::harmonySegment
Segment* harmonySegment(const Harmony* harmony)
{
    EngravingObject* parent = harmony ? harmony->parent() : nullptr;
    if (!parent) {
        return nullptr;
    }
    return parent->isSegment() ? toSegment(parent) : parent->isFretDiagram() ? toFretDiagram(parent)->segment() : nullptr;
}

//! NotationInteraction::findHarmonyInSegment
Harmony* findHarmonyInSegment(const Segment* segment, track_idx_t track, TextStyleType textStyleType)
{
    for (EngravingItem* e : segment->annotations()) {
        Harmony* harmony = e->isHarmony() ? toHarmony(e) : e->isFretDiagram() ? toFretDiagram(e)->harmony() : nullptr;
        if (harmony && harmony->track() == track && harmony->textStyleType() == textStyleType) {
            return harmony;
        }
    }
    return nullptr;
}

//! The text that a navigation went to, edited and shown
void editTextGoneTo(Score* score, TextBase* text, leve::ActionOut& out)
{
    startEditNewText(score, text);
    leve::noteInputSelectionNotify(score);
    out.click.show = text;
}

//! NotationInteraction::navigateToNearHarmony, navigateToHarmonyInNearMeasure and navigateToHarmony. (What is read of the
//! chord symbol left, and the segment after or before its own, is read before its editing ends: left empty, it goes,
//! and the segment it made with it; the desktop reads them after.)
void navigateHarmony(Score* score, const TextMove& move, leve::ActionOut& out)
{
    Harmony* const harmony = toHarmony(s_editData.element);
    Segment* segment = harmonySegment(harmony);
    Measure* measure = segment ? segment->measure() : nullptr;
    if (!measure) {
        return;
    }
    const track_idx_t track = harmony->track();
    const TextStyleType style = harmony->textStyleType();
    const HarmonyType type = harmony->harmonyType();
    const auto goTo = [&](Segment* to) {
        Harmony* next = findHarmonyInSegment(to, track, style);
        if (!next) {
            next = Factory::createHarmony(score->dummy()->segment());
            next->setScore(score);
            next->setParent(to);
            next->setTrack(track);
            next->setHarmonyType(type);
            score->undoAddElement(next);
        }
        return next;
    };
    const TranslatableString nextName("undoableAction", "Navigate to next chord symbol");
    Harmony* next = nullptr;

    if (move.to == TextMove::To::MEASURE) {
        measure = move.back ? measure->prevMeasure() : measure->nextMeasure();
        segment = measure ? measure->findSegment(SegmentType::ChordRest, measure->tick()) : nullptr;
        if (!segment) {
            return;
        }
        doEndEditElement();
        next = findHarmonyInSegment(segment, track, style);
        if (!next) {
            score->startCmd(nextName);
            next = goTo(segment);
            score->endCmd();
        }
    } else if (move.to == TextMove::To::TICKS) {
        const Fraction newTick = segment->tick() + move.ticks;
        while (newTick >= measure->endTick()) {
            measure = measure->nextMeasure();
            if (!measure) {
                return;
            }
        }
        while (segment && segment->tick() < newTick) {
            segment = segment->next1(SegmentType::ChordRest);
        }
        doEndEditElement();
        score->startCmd(TranslatableString("undoableAction", "Navigate to chord symbol"));
        if (!segment || segment->tick() > newTick) {
            segment = measure->undoGetSegment(SegmentType::ChordRest, newTick);
        }
        next = goTo(segment);
        score->endCmd();
    } else {
        const bool back = move.back;
        const Fraction tick = segment->tick();
        if (back && tick == measure->tick()) {
            measure = measure->prevMeasure();
            if (!measure) {
                return;
            }
        }
        const Fraction f = measure->ticks();
        const int ticksPerBeat = f.ticks() / ((f.numerator() > 3 && (f.numerator() % 3) == 0 && f.denominator() > 4) ? f.numerator() / 3
                                              : f.numerator());
        const Fraction tickInBar = tick - measure->tick();
        const Fraction newTick = measure->tick()
                                 + Fraction::fromTicks((tickInBar.ticks() + (back ? -1 : ticksPerBeat)) / ticksPerBeat * ticksPerBeat);
        Segment* other = back ? segment->prev1(SegmentType::ChordRest) : segment->next1(SegmentType::ChordRest);
        endEditText(score);
        score->startCmd(nextName);
        for (segment = other;; segment = back ? segment->prev1(SegmentType::ChordRest) : segment->next1(SegmentType::ChordRest)) {
            if (!segment || (back ? segment->tick() < newTick : segment->tick() > newTick)) {
                if (!back && newTick >= measure->tick() + f) {
                    measure = measure->nextMeasure();
                    if (!measure) {
                        score->endCmd(true);
                        return;
                    }
                }
                segment = measure->undoGetSegment(SegmentType::ChordRest, newTick);
                break;
            }
            if (segment->tick() == newTick) {
                break;
            }
            if (move.to == TextMove::To::NEAR) {
                const track_idx_t minTrack = trackZeroVoice(track);
                if (segment->hasAnnotationOrElement(ElementType::HARMONY, minTrack, minTrack + VOICES - 1)) {
                    break;
                }
            }
        }
        next = goTo(segment);
        score->endCmd();
    }
    editTextGoneTo(score, next, out);
}

//! NotationInteraction::navigateToNearFiguredBass, navigateToFiguredBassInNearMeasure and navigateToFiguredBass (what is
//! read of the one left, before its editing ends)
void navigateFiguredBass(Score* score, const TextMove& move, leve::ActionOut& out)
{
    FiguredBass* const fb = toFiguredBass(s_editData.element);
    Segment* segment = fb->segment();
    if (!segment) {
        return;
    }
    const track_idx_t track = fb->track();
    Segment* next = nullptr;
    Fraction ticks(0, 1);
    if (move.to == TextMove::To::MEASURE) {
        Measure* measure = segment->measure();
        if (measure) {
            measure = move.back ? measure->prevMeasure() : measure->nextMeasure();
        }
        next = measure ? measure->findSegment(SegmentType::ChordRest, measure->tick()) : nullptr;
        if (!next) {
            return;
        }
    } else if (move.to == TextMove::To::TICKS) {
        ticks = move.ticks;
        Measure* measure = segment->measure();
        const Fraction tick = segment->tick() + ticks;
        while (tick >= measure->endTick()) {
            measure = measure->nextMeasure();
            if (!measure) {
                return;
            }
        }
        next = segment;
        while (next && next->tick() < tick) {
            next = next->next1(SegmentType::ChordRest);
        }
        if (!next || next->tick() > tick) {
            next = measure->undoGetSegment(SegmentType::ChordRest, tick);
            if (!next) {
                return;
            }
        }
    } else {
        const track_idx_t minTrack = trackZeroVoice(track);
        const track_idx_t maxTrack = minTrack + VOICES - 1;
        const auto step = [&](Segment* from) {
            return move.back ? from->prev1(SegmentType::ChordRest) : from->next1(SegmentType::ChordRest);
        };
        for (next = step(segment); next; next = step(next)) {
            if (next->hasAnnotationOrElement(ElementType::FIGURED_BASS, minTrack, maxTrack)) {
                break;
            }
        }
        if (!next) {
            return;
        }
    }
    doEndEditElement();
    bool isNew = false;
    const bool byTicks = move.to == TextMove::To::TICKS;
    if (byTicks) {
        score->startCmd(TranslatableString("undoableAction", "Navigate to figured bass"));
    }
    FiguredBass* added = FiguredBass::addFiguredBassToSegment(next, track, ticks, &isNew);
    if (isNew) {
        if (!byTicks) {
            score->startCmd(TranslatableString("undoableAction", "Navigate to next figured bass"));
        }
        score->undoAddElement(added);
    }
    if (byTicks || isNew) {
        score->endCmd();
    }
    if (added) {
        editTextGoneTo(score, added, out);
    }
}

//! Item L10c3: NotationInteraction::navigateToNearText (ScoreView::textTab), a fingering's or a sticking's next-word,
//! next-text-element and prev-text-element: the text of the same kind of the next or previous note (in the chord, its
//! grace notes, the other voices, then the next chords) or chord or rest, edited with all of it selected, or a new one
void navigateNearText(Score* score, bool back, leve::ActionOut& out)
{
    EngravingItem* oe = s_editData.element;
    EngravingItem* op = oe->parentItem();
    if (!op || !(op->isSegment() || op->isNote())) {
        return;
    }
    TextBase* ot = toTextBase(oe);
    const TextStyleType textStyleType = ot->textStyleType();
    const ElementType type = ot->type();
    const staff_idx_t staffIdx = ot->staffIdx();
    const int minTrack = static_cast<int>(trackZeroVoice(oe->track()));
    const int maxTrack = minTrack + static_cast<int>(VOICES) - 1;
    EngravingItem* el = nullptr;
    //! (the first note of a chord's grace chords and own, from the end that is met first)
    const auto chordNote = [back](Chord* chord) {
        const std::vector<Chord*> chordList = chord->allGraceChordsOfMainChord();
        return back ? chordList.back()->notes().front() : chordList.front()->notes().back();
    };

    if (op->isNote()) {
        Note* origNote = toNote(op);
        Chord* ch = origNote->chord();
        const std::vector<Note*>& notes = ch->notes();
        if (origNote != (back ? notes.back() : notes.front())) {
            auto it = std::find(notes.begin(), notes.end(), origNote);
            if (it != notes.end()) {
                el = back ? *std::next(it) : *std::prev(it);
            }
        }
        const std::vector<Chord*> chordList = ch->allGraceChordsOfMainChord();
        if (!el && ch != (back ? chordList.front() : chordList.back())) {
            auto it = std::find(chordList.begin(), chordList.end(), ch);
            if (it != chordList.end()) {
                el = back ? (*std::prev(it))->notes().front() : (*std::next(it))->notes().back();
            }
        }
        if (!el) {
            Segment* seg = ch->segment();
            if (!seg) {
                return;
            }
            const int inc = back ? -1 : 1;
            const int eTrack = back ? minTrack : maxTrack;
            for (int track = static_cast<int>(oe->track()) + inc; back ? (track >= eTrack) : (track <= eTrack); track += inc) {
                EngravingItem* e = seg->element(track);
                if (e && e->isChord()) {
                    el = chordNote(toChord(e));
                    break;
                }
            }
        }
        if (!el) {
            Segment* seg = back ? ch->segment()->prev1(SegmentType::ChordRest) : ch->segment()->next1(SegmentType::ChordRest);
            const int sTrack = back ? maxTrack : minTrack;
            const int eTrack = back ? minTrack : maxTrack;
            const int inc = back ? -1 : 1;
            while (seg && !el) {
                for (int track = sTrack; back ? (track >= eTrack) : (track <= eTrack); track += inc) {
                    EngravingItem* e = seg->element(track);
                    if (e && e->isChord()) {
                        el = chordNote(toChord(e));
                        break;
                    }
                }
                seg = back ? seg->prev1(SegmentType::ChordRest) : seg->next1(SegmentType::ChordRest);
            }
        }
    } else {
        //! the first segment with a chord or a text of the kind
        Segment* seg = toSegment(op);
        seg = back ? seg->prev1(SegmentType::ChordRest) : seg->next1(SegmentType::ChordRest);
        while (seg) {
            for (int track = minTrack; track <= maxTrack; ++track) {
                EngravingItem* e = seg->element(track);
                if (e && e->isChord()) {
                    el = e;
                    break;
                }
            }
            if (el) {
                break;
            }
            for (EngravingItem* e : seg->annotations()) {
                if (e->staffIdx() == staffIdx && e->type() == type && toTextBase(e)->textStyleType() == textStyleType) {
                    el = seg->firstElement(staffIdx);
                    break;
                }
            }
            if (el) {
                break;
            }
            seg = back ? seg->prev1(SegmentType::ChordRest) : seg->next1(SegmentType::ChordRest);
        }
    }
    if (!el) {
        return;
    }

    //! the text there is
    EngravingItem* textEl = nullptr;
    if (op->isNote()) {
        if (!el->isNote()) {
            return;
        }
        for (EngravingItem* e : toNote(el)->el()) {
            if (e->type() == type && toTextBase(e)->textStyleType() == textStyleType) {
                textEl = e;
                break;
            }
        }
    } else {
        if (!el->isChordRest()) {
            return;
        }
        for (EngravingItem* e : toChordRest(el)->segment()->annotations()) {
            if (e->staffIdx() == staffIdx && e->type() == type && toTextBase(e)->textStyleType() == textStyleType) {
                textEl = e;
                break;
            }
        }
    }

    doEndEditElement();
    if (textEl) {
        TextBase* text = toTextBase(textEl);
        startEditText(score, text, PointF());
        text->selectAll(text->cursor());
        leve::noteInputSelectionNotify(score);
        out.click.show = text;
    } else if (type != ElementType::TEMPO_TEXT) {
        addTextToItem(score, textStyleType, el, out);
    }
}

// --- Item L10e: the lyrics as they are typed (NotationInteraction's navigateToLyrics, navigateToNextSyllable, addMelisma,
// navigateToLyricsVerse and addLyricsVerse, copied there from ScoreView's lyricsTab, lyricsMinus, lyricsUnderscore,
// lyricsUpDown and lyricsReturn)

//! registerAction("next-syllable", &Interaction::navigateToNextSyllable, &Controller::isEditingLyrics) and the others
const char NEXT_SYLLABLE[] = "next-syllable";
const char ADD_MELISMA[] = "add-melisma";
const char ADD_LYRIC_VERSE[] = "add-lyric-verse";
const char NEXT_LYRIC_VERSE[] = "next-lyric-verse";
const char PREV_LYRIC_VERSE[] = "prev-lyric-verse";
//! registerAction("copy-lyrics-to-clipboard", &Interaction::copyLyrics)
const char COPY_LYRICS[] = "copy-lyrics-to-clipboard";

bool lyricsActionCode(const std::string& code)
{
    return code == NEXT_SYLLABLE || code == ADD_MELISMA || code == ADD_LYRIC_VERSE || code == NEXT_LYRIC_VERSE || code == PREV_LYRIC_VERSE;
}

//! NotationActionController::isEditingLyrics
bool editingLyrics(const Score* score)
{
    return textEditing(score) && s_editData.element->isLyrics() && score->selection().element() == s_editData.element;
}

//! A lyric made where the navigation goes, as the one left is (its verse, style, placement and font style)
Lyrics* newLyricsLike(ChordRest* cr, track_idx_t track, int verse, TextStyleType styleType, PlacementV placement,
                      PropertyFlags pFlags, FontStyle fStyle, PropertyFlags fFlags, LyricsSyllabic syllabic)
{
    Lyrics* lyrics = Factory::createLyrics(cr);
    lyrics->setTrack(track);
    lyrics->setParent(cr);
    lyrics->setVerse(verse);
    lyrics->setTextStyleType(styleType);
    lyrics->setPlacement(placement);
    lyrics->setPropertyFlags(Pid::PLACEMENT, pFlags);
    lyrics->setSyllabic(syllabic);
    lyrics->setFontStyle(fStyle);
    lyrics->setPropertyFlags(Pid::FONT_STYLE, fFlags);
    return lyrics;
}

//! A partial dash or melisma coming into `cr` from before a repeat (navigateToNextSyllable and addMelisma)
PartialLyricsLine* newPartialLyricsLine(Score* score, ChordRest* cr, int verse, PlacementV placement, bool melisma, const Fraction& ticks)
{
    PartialLyricsLine* line = Factory::createPartialLyricsLine(score->dummy());
    line->setIsEndMelisma(melisma);
    line->setVerse(verse);
    line->setPlacement(placement);
    line->setTick(cr->tick());
    line->setTicks(ticks);
    line->setTrack(cr->track());
    line->setTrack2(cr->track());
    return line;
}

//! The lyric a navigation went to, edited (NotationInteraction::startEditText) and shown
void editLyricsGoneTo(Score* score, Lyrics* lyrics, leve::ActionOut& out)
{
    startEditText(score, lyrics, PointF());
    leve::noteInputSelectionNotify(score);
    out.click.show = lyrics;
}

//! NotationInteraction::navigateToLyrics(back, moveOnly, end): Space (next-word, not moveOnly), Shift+Space and Left at
//! the start (prev-text-element), Right at the end (next-text-element): the lyric of the next or previous chord (or rest
//! with one), made when there is none, with the syllables of the one left and of it as a Space (not moveOnly) makes them
void navigateLyrics(Score* score, bool back, bool moveOnly, bool end, leve::ActionOut& out)
{
    Lyrics* lyrics = toLyrics(s_editData.element);
    const track_idx_t track = lyrics->track();
    Segment* segment = lyrics->segment();
    const int verse = lyrics->verse();
    const PlacementV placement = lyrics->placement();
    const PropertyFlags pFlags = lyrics->propertyFlags(Pid::PLACEMENT);
    const FontStyle fStyle = lyrics->fontStyle();
    const PropertyFlags fFlags = lyrics->propertyFlags(Pid::FONT_STYLE);
    const TextStyleType styleType = lyrics->textStyleType();

    Segment* nextSegment = segment;
    while ((nextSegment = back ? nextSegment->prev1(SegmentType::ChordRest) : nextSegment->next1(SegmentType::ChordRest))) {
        EngravingItem* el = nextSegment->element(track);
        if (!el) {
            continue;
        }
        if (el->isChord() || (el->isRest() && toChordRest(el)->lyrics(verse, placement))) {
            break;
        }
    }
    if (!nextSegment) {
        return;
    }

    endEditText(score);

    //! the lyric moved from: this one or one before it, when Spaces skipped chords
    Lyrics* fromLyrics = nullptr;
    if (!back) {
        while (segment) {
            ChordRest* cr = toChordRest(segment->element(track));
            if (cr) {
                fromLyrics = cr->lyrics(verse, placement);
                if (fromLyrics) {
                    break;
                }
            }
            segment = segment->prev1(SegmentType::ChordRest);
        }
    }

    ChordRest* cr = toChordRest(nextSegment->element(track));
    if (!cr) {
        return;
    }
    Lyrics* nextLyrics = cr->lyrics(verse, placement);
    bool newLyrics = false;
    if (!nextLyrics) {
        nextLyrics = newLyricsLike(cr, track, verse, styleType, placement, pFlags, fStyle, fFlags, LyricsSyllabic::SINGLE);
        newLyrics = true;
    }

    score->startCmd(TranslatableString("undoableAction", "Navigate to lyrics"));
    if (fromLyrics && !moveOnly) {
        //! (arrived at by a Space: it can be the beginning of a word, and the one left its end)
        switch (nextLyrics->syllabic()) {
        case LyricsSyllabic::SINGLE:
        case LyricsSyllabic::BEGIN:
            break;
        case LyricsSyllabic::END:
            nextLyrics->undoChangeProperty(Pid::SYLLABIC, int(LyricsSyllabic::SINGLE));
            break;
        case LyricsSyllabic::MIDDLE:
            nextLyrics->undoChangeProperty(Pid::SYLLABIC, int(LyricsSyllabic::BEGIN));
            break;
        }
        switch (fromLyrics->syllabic()) {
        case LyricsSyllabic::SINGLE:
        case LyricsSyllabic::END:
            break;
        case LyricsSyllabic::BEGIN:
            fromLyrics->undoChangeProperty(Pid::SYLLABIC, int(LyricsSyllabic::SINGLE));
            break;
        case LyricsSyllabic::MIDDLE:
            fromLyrics->undoChangeProperty(Pid::SYLLABIC, int(LyricsSyllabic::END));
            break;
        }
        if (fromLyrics->separator() && !fromLyrics->separator()->isEndMelisma()) {
            fromLyrics->undoChangeProperty(Pid::LYRIC_TICKS, Fraction::fromTicks(0));
        }
    }
    if (newLyrics) {
        score->undoAddElement(nextLyrics);
    }
    score->endCmd();
    score->select(nextLyrics, SelectType::SINGLE, 0);
    score->setLayoutAll();

    editLyricsGoneTo(score, nextLyrics, out);
    TextCursor* cursor = nextLyrics->cursor();
    if (end) {
        nextLyrics->selectAll(cursor);
    } else if (!newLyrics) {
        cursor->movePosition(TextCursor::MoveOperation::End, TextCursor::MoveMode::MoveAnchor);
        cursor->movePosition(TextCursor::MoveOperation::Start, TextCursor::MoveMode::KeepAnchor);
    }
}

//! NotationInteraction::navigateToNextSyllable ("-"): the lyric of the next chord, the two joined by a dash (and the
//! partial dashes around repeats)
void navigateNextSyllable(Score* score, leve::ActionOut& out)
{
    Lyrics* lyrics = toLyrics(s_editData.element);
    ChordRest* initialCR = lyrics->chordRest();
    const bool hasPrecedingRepeat = initialCR->hasPrecedingJumpItem();
    const bool hasFollowingRepeat = initialCR->hasFollowingJumpItem();
    const track_idx_t track = lyrics->track();
    track_idx_t toLyricTrack = track;
    Segment* segment = lyrics->segment();
    const int verse = lyrics->verse();
    const PlacementV placement = lyrics->placement();
    const PropertyFlags pFlags = lyrics->propertyFlags(Pid::PLACEMENT);
    const FontStyle fStyle = lyrics->fontStyle();
    const PropertyFlags fFlags = lyrics->propertyFlags(Pid::FONT_STYLE);
    const TextStyleType styleType = lyrics->textStyleType();

    //! the next chord (or another voice's with a lyric of the verse)
    Segment* nextSegment = segment;
    while ((nextSegment = nextSegment->next1(SegmentType::ChordRest))) {
        EngravingItem* el = nextSegment->element(track);
        if (!el || !el->isChord()) {
            const track_idx_t strack = trackZeroVoice(track);
            const track_idx_t etrack = strack + VOICES;
            for (track_idx_t t = strack; t < etrack; ++t) {
                el = nextSegment->element(t);
                if (el && el->isChord() && toChord(el)->lyrics(verse, placement)) {
                    toLyricTrack = t;
                    break;
                }
            }
        }
        if (el && el->isChord()) {
            break;
        }
    }
    if (!segmentsAreAdjacent(segment, nextSegment)) {
        nextSegment = nullptr;
    }
    if (!nextSegment && !hasFollowingRepeat && !hasPrecedingRepeat) {
        return;
    }

    PartialLyricsLine* prevPartialLyricsLine = findPrevPartialLyricsLineDash(lyrics);

    endEditText(score);

    //! the lyric moved from: this one or one before it, extended by several dashes
    Lyrics* fromLyrics = nullptr;
    Segment* curSeg = segment;
    while (segment && segmentsAreAdjacent(segment, curSeg)) {
        ChordRest* cr = toChordRest(segment->element(track));
        if (!cr) {
            segment = segment->prev1(SegmentType::ChordRest);
            continue;
        }
        fromLyrics = cr->lyrics(verse, placement);
        if (fromLyrics) {
            break;
        }
        segment = segment->prev1(SegmentType::ChordRest);
    }

    if (!nextSegment) {
        score->startCmd(TranslatableString("undoableAction", "Navigate to next syllable"));
        if (fromLyrics && hasFollowingRepeat) {
            //! a dash with no end syllable, before a repeat
            switch (fromLyrics->syllabic()) {
            case LyricsSyllabic::BEGIN:
            case LyricsSyllabic::MIDDLE:
                break;
            case LyricsSyllabic::SINGLE:
                fromLyrics->undoChangeProperty(Pid::SYLLABIC, int(LyricsSyllabic::BEGIN));
                break;
            case LyricsSyllabic::END:
                fromLyrics->undoChangeProperty(Pid::SYLLABIC, int(LyricsSyllabic::MIDDLE));
                break;
            }
            fromLyrics->undoChangeProperty(Pid::LYRIC_TICKS, Fraction(0, 1));
            score->setLayoutAll();
            score->endCmd();
            return;
        }
        if (hasPrecedingRepeat) {
            score->endCmd();
            score->startCmd(TranslatableString("undoableAction", "Add partial lyrics dash"));
            //! no lyric moved from: an incoming partial dash, the cursor not moved
            score->undoAddElement(newPartialLyricsLine(score, initialCR, verse, placement, false, Fraction(0, 1)));
            Lyrics* toLyrics = newLyricsLike(initialCR, track, verse, styleType, placement, pFlags, fStyle, fFlags, LyricsSyllabic::END);
            score->undoAddElement(toLyrics);
            score->endCmd();
            score->select(toLyrics, SelectType::SINGLE, 0);
            score->setLayoutAll();
            editLyricsGoneTo(score, toLyrics, out);
            toLyrics->selectAll(toLyrics->cursor());
            return;
        }
    }

    score->startCmd(TranslatableString("undoableAction", "Navigate to next syllable"));
    ChordRest* cr = nextSegment ? toChordRest(nextSegment->element(toLyricTrack)) : nullptr;
    Lyrics* toLyrics = cr ? cr->lyrics(verse, placement) : nullptr;
    if (!toLyrics && !cr) {
        //! (the desktop leaves its command open here; it is ended, with nothing in it)
        score->endCmd();
        return;
    }
    //! none in this track: another's
    if (!toLyrics) {
        const track_idx_t strack = trackZeroVoice(track);
        const track_idx_t etrack = strack + VOICES;
        for (track_idx_t t = strack; t < etrack; ++t) {
            if (t == track) {
                continue;
            }
            cr = toChordRest(nextSegment->element(t));
            if (cr) {
                toLyrics = cr->lyrics(verse, placement);
                if (toLyrics) {
                    break;
                }
            }
        }
    }
    //! (a partial dash at the start of a measure after a repeat does not want it)
    toLyrics = hasPrecedingRepeat && !fromLyrics ? nullptr : toLyrics;
    cr = !toLyrics ? toChordRest(nextSegment->element(track)) : cr;

    //! no dash between repeat sections that do not follow each other (1st volta, 2nd volta): partial dashes instead
    if (cr && fromLyrics) {
        Measure* toLyricsMeasure = cr->measure();
        Measure* fromLyricsMeasure = fromLyrics->measure();
        if (toLyricsMeasure != fromLyricsMeasure && fromLyricsMeasure->lastChordRest(track)->hasFollowingJumpItem()) {
            const std::vector<Measure*> previousRepeats = findPreviousRepeatMeasures(toLyricsMeasure);
            const bool inPrecedingRepeatSeg = std::find(previousRepeats.begin(), previousRepeats.end(), fromLyricsMeasure) != previousRepeats.end();
            if (!previousRepeats.empty() && !inPrecedingRepeatSeg) {
                fromLyrics = nullptr;
            }
        }
    }

    const bool startIncomingPartialDash = hasPrecedingRepeat && !fromLyrics && !prevPartialLyricsLine && lyrics->xmlText().empty();
    const bool newLyrics = !toLyrics || startIncomingPartialDash;
    if (newLyrics) {
        ChordRest* toLyricsChord = startIncomingPartialDash ? initialCR : cr;
        toLyrics = newLyricsLike(toLyricsChord, track, verse, styleType, placement, pFlags, fStyle, fFlags, LyricsSyllabic::END);
    } else if (toLyrics->syllabic() == LyricsSyllabic::BEGIN) {
        //! (arrived at by a dash: not the first nor alone)
        toLyrics->undoChangeProperty(Pid::SYLLABIC, int(LyricsSyllabic::MIDDLE));
    } else if (toLyrics->syllabic() == LyricsSyllabic::SINGLE) {
        toLyrics->undoChangeProperty(Pid::SYLLABIC, int(LyricsSyllabic::END));
    }

    if (fromLyrics) {
        //! (left by a dash: not alone nor the last, and no melisma)
        switch (fromLyrics->syllabic()) {
        case LyricsSyllabic::BEGIN:
        case LyricsSyllabic::MIDDLE:
            break;
        case LyricsSyllabic::SINGLE:
            fromLyrics->undoChangeProperty(Pid::SYLLABIC, int(LyricsSyllabic::BEGIN));
            break;
        case LyricsSyllabic::END:
            fromLyrics->undoChangeProperty(Pid::SYLLABIC, int(LyricsSyllabic::MIDDLE));
            break;
        }
        fromLyrics->undoChangeProperty(Pid::LYRIC_TICKS, Fraction(0, 1));
    } else if (hasPrecedingRepeat && !prevPartialLyricsLine) {
        score->undoAddElement(newPartialLyricsLine(score, initialCR, verse, lyrics->placement(), false, Fraction(0, 1)));
    } else if (prevPartialLyricsLine) {
        const Fraction tickDiff = cr->tick() - prevPartialLyricsLine->tick2();
        prevPartialLyricsLine->undoMoveEnd(tickDiff);
        score->undoAddElement(prevPartialLyricsLine);
        prevPartialLyricsLine->triggerLayout();
    }
    if (newLyrics) {
        score->undoAddElement(toLyrics);
    }
    score->endCmd();
    score->select(toLyrics, SelectType::SINGLE, 0);
    score->setLayoutAll();
    editLyricsGoneTo(score, toLyrics, out);
    toLyrics->selectAll(toLyrics->cursor());
}

//! NotationInteraction::addMelisma ("_"): the lyric's extension line to the next chord, whose lyric is edited (made when
//! there is none); with no next chord, the line to the end of this one and the lyric left selected
void addMelisma(Score* score, leve::ActionOut& out)
{
    Lyrics* lyrics = toLyrics(s_editData.element);
    ChordRest* initialCR = lyrics->chordRest();
    const bool hasPrecedingRepeat = initialCR->hasPrecedingJumpItem();
    const track_idx_t track = lyrics->track();
    Segment* segment = lyrics->segment();
    const int verse = lyrics->verse();
    const PlacementV placement = lyrics->placement();
    const PropertyFlags pFlags = lyrics->propertyFlags(Pid::PLACEMENT);
    const FontStyle fStyle = lyrics->fontStyle();
    const PropertyFlags fFlags = lyrics->propertyFlags(Pid::FONT_STYLE);
    const Fraction endTick = segment->tick(); // a previous melisma cannot extend beyond this point
    endEditText(score);

    Segment* nextSegment = segment;
    while ((nextSegment = nextSegment->next1(SegmentType::ChordRest))) {
        EngravingItem* el = nextSegment->element(track);
        if (el && el->isChord()) {
            break;
        }
    }
    if (!segmentsAreAdjacent(segment, nextSegment)) {
        nextSegment = nullptr;
    }

    //! the lyric moved from: this one or one before it, extended by several underscores (or a partial melisma)
    Segment* curSeg = segment;
    Lyrics* fromLyrics = nullptr;
    PartialLyricsLine* prevPartialLyricsLine = nullptr;
    while (segment && segmentsAreAdjacent(segment, curSeg)) {
        ChordRest* cr = toChordRest(segment->element(track));
        if (cr) {
            fromLyrics = cr->lyrics(verse, placement);
            if (fromLyrics) {
                break;
            }
            auto spanners = score->spannerMap().findOverlapping(cr->tick().ticks(), cr->endTick().ticks());
            for (auto& spanner : spanners) {
                if (!spanner.value->isPartialLyricsLine() || spanner.value->staffIdx() != cr->staffIdx()) {
                    continue;
                }
                PartialLyricsLine* lyricsLine = toPartialLyricsLine(spanner.value);
                if (lyricsLine->verse() != verse || lyricsLine->placement() != placement || !lyricsLine->isEndMelisma()) {
                    continue;
                }
                prevPartialLyricsLine = lyricsLine;
                break;
            }
            if (prevPartialLyricsLine) {
                break;
            }
        }
        segment = segment->prev1(SegmentType::ChordRest);
        //! (a rest in this track stops it)
        EngravingItem* e = segment ? segment->element(track) : nullptr;
        if (e && !e->isChord()) {
            break;
        }
    }

    //! a one-chord melisma: a temporary duration
    if (fromLyrics == lyrics && nextSegment) {
        score->startCmd(TranslatableString("undoableAction", "Enter lyrics extension line"));
        lyrics->undoChangeProperty(Pid::LYRIC_TICKS, Lyrics::TEMP_MELISMA_TICKS);
        score->setLayoutAll();
        score->endCmd();
    }

    auto getPartialLyricLineEndSegment = [&]() -> Fraction {
        Segment* endSegment = segment;
        while (endSegment && endSegment->tick() < endTick) {
            endSegment = endSegment->nextCR(track, true);
        }
        EngravingItem* endSegmentElement = endSegment->element(track);
        if (endSegment->tick() == endTick && endSegmentElement && endSegmentElement->isChord()) {
            Segment* endChordSeg = endSegment;
            Chord* endChord = toChord(endSegmentElement);
            endSegment = endChordSeg->nextCR(track, false);
            if (!endSegment || endSegment->tick() > endChord->endTick()) {
                endSegment = endChordSeg;
                while (endSegment && endSegment->tick() < endChord->endTick()) {
                    endSegment = endSegment->nextCR(muse::nidx, true);
                }
            }
        }
        return endSegment ? endSegment->tick() : score->endTick();
    };

    if (!nextSegment) {
        score->startCmd(TranslatableString("undoableAction", "Enter lyrics extension line"));
        if (fromLyrics) {
            switch (fromLyrics->syllabic()) {
            case LyricsSyllabic::SINGLE:
            case LyricsSyllabic::END:
                break;
            default:
                fromLyrics->undoChangeProperty(Pid::SYLLABIC, int(LyricsSyllabic::END));
                break;
            }
            if (fromLyrics->segment()->tick() < endTick
                || (endTick + initialCR->actualTicks() == segment->measure()->endTick() && initialCR->hasFollowingJumpItem())) {
                const Fraction ticks = std::max(endTick - fromLyrics->segment()->tick(), Lyrics::TEMP_MELISMA_TICKS);
                fromLyrics->undoChangeProperty(Pid::LYRIC_TICKS, ticks);
            }
        }
        if (hasPrecedingRepeat && !prevPartialLyricsLine) {
            score->undoAddElement(newPartialLyricsLine(score, initialCR, verse, lyrics->placement(), true, initialCR->ticks()));
        } else if (prevPartialLyricsLine) {
            const Fraction tickDiff = getPartialLyricLineEndSegment() - prevPartialLyricsLine->tick2();
            prevPartialLyricsLine->undoMoveEnd(tickDiff);
        }
        if (fromLyrics) {
            score->select(fromLyrics, SelectType::SINGLE, 0);
        }
        score->setLayoutAll();
        score->endCmd();
        leve::noteInputSelectionNotify(score);
        return;
    }

    ChordRest* nextCR = toChordRest(nextSegment->element(track));
    //! no melisma between repeat sections that do not follow each other: a partial one instead
    if (nextCR && fromLyrics) {
        Measure* toLyricsMeasure = nextCR->measure();
        Measure* fromLyricsMeasure = fromLyrics->measure();
        if (toLyricsMeasure != fromLyricsMeasure && fromLyricsMeasure->lastChordRest(track)->hasFollowingJumpItem()) {
            const std::vector<Measure*> previousRepeats = findPreviousRepeatMeasures(toLyricsMeasure);
            const bool inPrecedingRepeatSeg = std::find(previousRepeats.begin(), previousRepeats.end(), fromLyricsMeasure) != previousRepeats.end();
            if (!previousRepeats.empty() && !inPrecedingRepeatSeg) {
                fromLyrics = nullptr;
            }
        }
    }

    score->startCmd(TranslatableString("undoableAction", "Enter lyrics extension line"));
    Lyrics* toLyrics = nextCR->lyrics(verse, placement);
    const bool newLyrics = toLyrics == nullptr;
    if (!toLyrics) {
        toLyrics = newLyricsLike(nextCR, track, verse, TextStyleType::LYRICS_ODD, placement, pFlags, fStyle, fFlags, LyricsSyllabic::SINGLE);
        toLyrics->setTextStyleType(toLyrics->isEven() ? TextStyleType::LYRICS_EVEN : TextStyleType::LYRICS_ODD);
    } else if (toLyrics->syllabic() == LyricsSyllabic::MIDDLE) {
        //! (arrived at by an underscore: no dashes before it)
        toLyrics->undoChangeProperty(Pid::SYLLABIC, int(LyricsSyllabic::BEGIN));
    } else if (toLyrics->syllabic() == LyricsSyllabic::END) {
        toLyrics->undoChangeProperty(Pid::SYLLABIC, int(LyricsSyllabic::SINGLE));
    }
    if (fromLyrics) {
        //! (left by an underscore: no dashes after it, and its melisma not past toLyrics)
        switch (fromLyrics->syllabic()) {
        case LyricsSyllabic::SINGLE:
        case LyricsSyllabic::END:
            break;
        default:
            fromLyrics->undoChangeProperty(Pid::SYLLABIC, int(LyricsSyllabic::END));
            break;
        }
        if (fromLyrics->segment()->tick() < endTick) {
            fromLyrics->undoChangeProperty(Pid::LYRIC_TICKS, endTick - fromLyrics->segment()->tick());
        }
    } else if (hasPrecedingRepeat && !prevPartialLyricsLine) {
        score->undoAddElement(newPartialLyricsLine(score, initialCR, verse, lyrics->placement(), true, initialCR->ticks()));
    } else if (prevPartialLyricsLine) {
        const Fraction tickDiff = getPartialLyricLineEndSegment() - prevPartialLyricsLine->tick2();
        prevPartialLyricsLine->undoMoveEnd(tickDiff);
        prevPartialLyricsLine->triggerLayout();
    }
    score->endCmd();

    score->startCmd(TranslatableString("undoableAction", "Enter lyrics extension line"));
    if (newLyrics) {
        score->undoAddElement(toLyrics);
    }
    score->endCmd();

    score->select(toLyrics, SelectType::SINGLE, 0);
    editLyricsGoneTo(score, toLyrics, out);
    toLyrics->selectAll(toLyrics->cursor());
}

//! NotationInteraction::navigateToLyricsVerse (Up and Down): the verse above or below on the same chord, made when there
//! is none (below only to the chord's last verse)
void navigateLyricsVerse(Score* score, bool up, leve::ActionOut& out)
{
    Lyrics* lyrics = toLyrics(s_editData.element);
    const track_idx_t track = lyrics->track();
    ChordRest* cr = lyrics->chordRest();
    int verse = lyrics->verse();
    const PlacementV placement = lyrics->placement();
    const PropertyFlags pFlags = lyrics->propertyFlags(Pid::PLACEMENT);
    const FontStyle fStyle = lyrics->fontStyle();
    const PropertyFlags fFlags = lyrics->propertyFlags(Pid::FONT_STYLE);
    const TextStyleType styleType = lyrics->textStyleType();
    if (up) {
        if (verse == 0) {
            return;
        }
        --verse;
    } else {
        ++verse;
        if (verse > cr->lastVerse(placement)) {
            return;
        }
    }

    endEditText(score);

    lyrics = cr->lyrics(verse, placement);
    if (!lyrics) {
        lyrics = Factory::createLyrics(cr);
        lyrics->setTrack(track);
        lyrics->setParent(cr);
        lyrics->setVerse(verse);
        lyrics->setTextStyleType(styleType);
        lyrics->setPlacement(placement);
        lyrics->setPropertyFlags(Pid::PLACEMENT, pFlags);
        lyrics->setFontStyle(fStyle);
        lyrics->setPropertyFlags(Pid::FONT_STYLE, fFlags);
        score->startCmd(TranslatableString("undoableAction", "Navigate to verse"));
        score->undoAddElement(lyrics);
        score->endCmd();
    }
    score->select(lyrics, SelectType::SINGLE, 0);
    editLyricsGoneTo(score, lyrics, out);
    lyrics = toLyrics(s_editData.element);
    score->setLayoutAll();
    score->update();
    lyrics->selectAll(lyrics->cursor());
}

//! NotationInteraction::addLyricsVerse (Enter): a new verse below on the same chord, edited
void addLyricsVerse(Score* score, leve::ActionOut& out)
{
    Lyrics* oldLyrics = toLyrics(s_editData.element);
    const FontStyle fStyle = oldLyrics->fontStyle();
    const PropertyFlags fFlags = oldLyrics->propertyFlags(Pid::FONT_STYLE);

    endEditText(score);

    score->startCmd(TranslatableString("undoableAction", "Add lyrics verse"));
    Lyrics* lyrics = Factory::createLyrics(oldLyrics->chordRest());
    lyrics->setTrack(oldLyrics->track());
    lyrics->setParent(oldLyrics->chordRest());
    lyrics->setPlacement(oldLyrics->placement());
    lyrics->setPropertyFlags(Pid::PLACEMENT, oldLyrics->propertyFlags(Pid::PLACEMENT));
    lyrics->setVerse(oldLyrics->verse() + 1);
    lyrics->setTextStyleType(lyrics->isEven() ? TextStyleType::LYRICS_EVEN : TextStyleType::LYRICS_ODD);
    lyrics->setFontStyle(fStyle);
    lyrics->setPropertyFlags(Pid::FONT_STYLE, fFlags);
    score->undoAddElement(lyrics);
    score->endCmd();

    score->select(lyrics, SelectType::SINGLE, 0);
    editLyricsGoneTo(score, lyrics, out);
}

//! The lyrics' actions on the lyric edited
void lyricsAction(Score* score, const std::string& code, leve::ActionOut& out)
{
    out.click.wasRange = score->selection().isRange();
    if (code == NEXT_SYLLABLE) {
        navigateNextSyllable(score, out);
    } else if (code == ADD_MELISMA) {
        addMelisma(score, out);
    } else if (code == ADD_LYRIC_VERSE) {
        addLyricsVerse(score, out);
    } else {
        navigateLyricsVerse(score, code == PREV_LYRIC_VERSE, out);
    }
    out.click.isRange = score->selection().isRange();
    out.click.changed = true;
}

//! notationinteraction.cpp's extractSyllable: the first syllable of a text pasted into a lyric, with the separator after
//! it (a space, "-", "_" or a line break)
String extractSyllable(const String& text)
{
    std::u16string s = text.toStdU16String();
    //! (the line breaks, each run of them one "\n"; a first one removes them all)
    std::u16string joined;
    for (size_t i = 0; i < s.size(); ++i) {
        if (s[i] == u'\r' || s[i] == u'\n') {
            while (i + 1 < s.size() && (s[i + 1] == u'\r' || s[i + 1] == u'\n')) {
                ++i;
            }
            joined += u'\n';
        } else {
            joined += s[i];
        }
    }
    if (!joined.empty() && joined.front() == u'\n') {
        joined.erase(std::remove(joined.begin(), joined.end(), u'\n'), joined.end());
    }
    //! (QRegularExpression's \S: not a white space character, as QChar::isSpace)
    const auto space = [](char16_t c) {
        return c == u' ' || (c >= u'\t' && c <= u'\r') || c == 0x85 || c == 0xA0 || c == 0x1680 || (c >= 0x2000 && c <= 0x200A)
               || c == 0x2028 || c == 0x2029 || c == 0x202F || c == 0x205F || c == 0x3000;
    };
    size_t textPos = 0;
    while (textPos < joined.size() && space(joined[textPos])) {
        ++textPos;
    }
    if (textPos == joined.size()) {
        return String();
    }
    size_t splitPos = joined.find_first_of(u"_ -\n", textPos);
    splitPos = splitPos == std::u16string::npos ? joined.size() : splitPos + 1;
    return String(joined.substr(textPos, splitPos - textPos).c_str());
}

//! NotationActionController's navigation of the text edited: the chord symbol left is heard (playElements) when it has a
//! text. Item L10e: a lyric's (navigateToLyrics: next-word is not moveOnly)
void navigateText(Score* score, const TextMove& move, leve::ActionOut& out, bool moveOnly = true)
{
    out.click.wasRange = score->selection().isRange();
    if (s_editData.element->isLyrics()) {
        navigateLyrics(score, move.back, moveOnly, false, out);
    } else if (nearText(s_editData.element)) {
        navigateNearText(score, move.back, out);
    } else if (s_editData.element->isHarmony()) {
        //! (one left empty goes away with its editing)
        const Harmony* harmony = toHarmony(s_editData.element);
        const bool heard = !harmony->plainText().isEmpty() && !harmony->harmonyName().isEmpty();
        navigateHarmony(score, move, out);
        if (heard) {
            leve::selectionHear(harmony, out.click);
        }
    } else {
        navigateFiguredBass(score, move, out);
    }
    out.click.isRange = score->selection().isRange();
    out.click.changed = true;
}

//! Item L10c3: a text-key's Left or Right (`args` as textKey's) that a fingering or a sticking edited does not take
//! (Fingering and Sticking::isEditAllowed: at the cursor's first or last column, no text selected), which the desktop
//! gives to the shortcuts: -1 for Left's (prev-text-element), 1 for Right's (next-text-element), 2 with a modifier (Ctrl's
//! is notation-move-left-quickly, whose navigateToTextElementInNearMeasure does nothing there; the others are left
//! alone), 0 for a key the text takes. Here, so that the keys typed one after the other go in their order.
//! Item L10e: and a lyric's (Lyrics::isEditAllowed), whose Backspace at the first column is Left's too (the second key of
//! prev-text-element)
int nearTextEdge(const Score* score, const std::string& args)
{
    if (!textEditing(score) || !(nearText(s_editData.element) || s_editData.element->isLyrics())) {
        return 0;
    }
    std::istringstream in(args);
    int key = 0;
    int mods = 0;
    if (in >> key >> mods && key == Key_Backspace && s_editData.element->isLyrics()) {
        key = Key_Left;
    }
    if (key != Key_Left && key != Key_Right) {
        return 0;
    }
    const TextBase* text = toTextBase(s_editData.element);
    const TextCursor* cursor = text->cursor();
    if (cursor->hasSelection()) {
        return 0;
    }
    const bool edge = key == Key_Left ? cursor->column() == 0 : cursor->column() == cursor->curLine().columns();
    if (!edge) {
        return 0;
    }
    return mods != 0 ? 2 : key == Key_Left ? -1 : 1;
}

//! Item L10e2: a text-key (`args` as textKey's) that the text edited does not take (its own isEditAllowed: Lyrics',
//! Fingering's, Sticking's, Harmony's and FiguredBass's navigation keys), which the desktop gives to the shortcuts: true,
//! with `code` the shortcut's action of the default keys (empty for a key whose shortcut is not the text's, which is left
//! alone). The page sends such keys only before it knows the kind of the text edited (typed before the engine answered
//! the action that began the editing, Ctrl+L or the fingering's): decided here, so that they go in their order. The
//! Left and Right (and the lyric's Backspace) at the edges are nearTextEdge's.
bool textKeyShortcut(Score* score, const std::string& args, std::string& code)
{
    code.clear();
    if (!textEditing(score)) {
        return false;
    }
    EngravingItem* text = s_editData.element;
    const bool lyrics = text->isLyrics();
    if (!(lyrics || nearText(text) || text->isHarmony() || text->isFiguredBass())) {
        return false;
    }
    std::istringstream in(args);
    int key = 0;
    int mods = 0;
    if (!(in >> key >> mods)) {
        return false;
    }
    //! (the key's text too, which TextBase::isEditAllowed asks for: "<key> <modifiers> <text>")
    const size_t first = args.find(' ');
    const size_t second = first == std::string::npos ? std::string::npos : args.find(' ', first + 1);
    s_editData.key = key;
    s_editData.modifiers = modifiersOf(mods);
    s_editData.s = second == std::string::npos ? String() : String::fromUtf8(args.substr(second + 1).c_str());
    //! (only those its own isEditAllowed refuses: a key that any text refuses goes on as before, to textKey)
    if (text->isEditAllowed(s_editData) || !toTextBase(text)->TextBase::isEditAllowed(s_editData)) {
        return false;
    }
    //! (the default shortcuts, as the page's: Space next-word, Shift+Space prev-text-element; a lyric's "-" (also the
    //! number pad's) next-syllable, Shift+- ("_") add-melisma, Return add-lyric-verse, Down and Up next- and
    //! prev-lyric-verse; a chord symbol's ";" and ":" next- and prev-beat-TEXT; Ctrl+Left and Ctrl+Right the measures')
    const bool plain = mods == 0;
    const bool shift = mods == 1;
    if (key == Key_Space) {
        code = plain ? "next-word" : shift ? "prev-text-element" : "";
    } else if (lyrics && key == Key_Minus && (plain || mods == 8)) {
        code = NEXT_SYLLABLE;
    } else if (lyrics && key == Key_Underscore && (plain || shift)) {
        code = ADD_MELISMA;
    } else if (lyrics && key == Key_Return && plain) {
        code = ADD_LYRIC_VERSE;
    } else if (lyrics && (key == Key_Up || key == Key_Down) && (plain || mods == 8)) {
        code = key == Key_Up ? PREV_LYRIC_VERSE : NEXT_LYRIC_VERSE;
    } else if (text->isHarmony() && key == Key_Semicolon && plain) {
        code = "next-beat-TEXT";
    } else if (text->isHarmony() && key == Key_Colon && (plain || shift)) {
        code = "prev-beat-TEXT";
    } else if ((key == Key_Left || key == Key_Right) && mods == 2) {
        code = key == Key_Left ? MOVE_LEFT_QUICKLY : MOVE_RIGHT_QUICKLY;
    }
    return true;
}

//! NotationInteraction::addFiguredBass
void addFiguredBass(Score* score, leve::ActionOut& out)
{
    if (!score->selection().elementsSelected({ ElementType::NOTE, ElementType::FIGURED_BASS, ElementType::REST })) {
        MScore::setError(MsError::NO_NOTE_FIGUREDBASS_SELECTED);
        leve::checkAndShowError();
        return;
    }
    score->startCmd(TranslatableString("undoableAction", "Add figured bass"));
    FiguredBass* figuredBass = score->addFiguredBass();
    if (!figuredBass) {
        score->endCmd(true);
        return;
    }
    score->endCmd();
    leve::noteInputSelectionNotify(score);
    startEditText(score, figuredBass, PointF());
    out.click.show = figuredBass;
}

//! NotationInteraction::addFretboardDiagram: a diagram for each chord symbol selected that has none, the last one
//! selected
void addFretboardDiagram(Score* score, leve::ActionOut& out)
{
    std::vector<Harmony*> harmonies;
    for (EngravingItem* element : score->selection().elements()) {
        if (element && element->isHarmony() && !element->explicitParent()->isFretDiagram()) {
            harmonies.push_back(toHarmony(element));
        }
    }
    if (harmonies.empty()) {
        MScore::setError(MsError::NO_NOTE_REST_HARMONY_SELECTED);
        leve::checkAndShowError();
        return;
    }
    score->startCmd(TranslatableString("undoableAction", "Add fretboard diagram"));
    std::vector<FretDiagram*> created;
    for (Harmony* harmony : harmonies) {
        FretDiagram* diagram = Factory::createFretDiagram(score->dummy()->segment());
        diagram->setTrack(harmony->track());
        diagram->updateDiagram(harmony->harmonyName());
        diagram->setParent(harmony->parent());
        score->undoAddElement(diagram);
        created.push_back(diagram);
    }
    for (size_t i = created.size(); i-- > 0;) {
        score->undoChangeParent(harmonies[i], created[i], track2staff(harmonies[i]->track()));
    }
    score->endCmd();
    score->select(created.back(), SelectType::SINGLE, 0);
    leve::noteInputSelectionNotify(score);
    out.click.show = created.back();
}

//! NotationInteraction::realizeSelectedChordSymbols, with what the dialog's OK gives in `args`
bool realizeChordSymbols(Score* score, const std::string& args)
{
    int literal = 1, voicing = -1, duration = -1;
    if (std::sscanf(args.c_str(), "%d %d %d", &literal, &voicing, &duration) != 3 || voicing < -1 || voicing > 6 || duration < -1
        || duration > 2) {
        return false;
    }
    if (!score->selection().isNone()) {
        execute(score, "Realize chord symbols", [&]() {
            score->cmdRealizeChordSymbols(literal != 0, Voicing(voicing), HDuration(duration));
        });
    }
    return true;
}

//! NotationInteraction::applyDropPaletteElement ("Copied from Palette applyDrop"): the element read again from its
//! XML (the drag and drop's way) and dropped on `target`. (No text is edited here: the action ends its editing first.
//! Item L10g7: an instrument change asks for its instrument, selectInstrument; a fretboard diagram gets its chord
//! symbol after the command, s_finishFretDiagram.)
void applyDropPaletteElement(Score* score, EngravingItem* target, EngravingItem* e, KeyboardModifiers modifiers,
                             track_idx_t track = muse::nidx)
{
    if (!target) {
        return;
    }
    EditData dropData(&s_editView);
    dropData.modifiers = modifiers;
    dropData.dropElement = e;
    dropData.track = (track == muse::nidx) ? target->track() : track;

    if (target->acceptDrop(dropData)) {
        // use same code path as drag&drop
        muse::ByteArray a = e->mimeData();
        XmlReader n(a);
        Fraction duration;      // dummy
        PointF dragOffset;
        ElementType type = EngravingItem::readType(n, &dragOffset, &duration);
        dropData.dropElement = Factory::createItem(type, score->dummy());
        rw::RWRegister::reader()->readItem(dropData.dropElement, n);
        dropData.dropElement->styleChanged();       // update to local style

        EngravingItem* el = target->drop(dropData);

        if (el && el->isInstrumentChange()) {
            if (!selectInstrument(score, toInstrumentChange(el))) {
                s_paletteRollback = true;
                return;
            }
        }

        if (el && el->hasVoiceAssignmentProperties()) {
            // If target has voice assignment properties, dropped element takes those and discards the default
            if (!target->hasVoiceAssignmentProperties()) {
                el->setInitialTrackAndVoiceAssignment(target->track(), !!(modifiers & ControlModifier));
            }
        }

        if (el && !score->inputState().noteEntryMode()) {
            selectAndStartEditIfNeeded(score, el);
        }

        if (score->selection().elements().size() == 1) {
            s_finishFretDiagram = true;
        }

        dropData.dropElement = nullptr;
    }
}

//! NotationInteraction::applyLineNoteToNote
void applyLineNoteToNote(Score* score, Note* note1, Note* note2, EngravingItem* line)
{
    EditData dropData(&s_editView);

    Chord* chord1 = note1->chord();
    Chord* chord2 = note2->chord();
    bool swapNotes = chord2->tick() < chord1->tick() || chord2->graceIndex() > chord1->graceIndex()
                     || (chord2->isGraceBefore() && chord2->parent() == chord1)
                     || (chord1->isGraceAfter() && chord1->parent() == chord2);

    if (swapNotes) {
        std::swap(note1, note2);
    }

    if (line->isActionIcon() && (toActionIcon(line)->actionType() == ActionIconType::STANDARD_BEND
                                 || toActionIcon(line)->actionType() == ActionIconType::DIVE)) {
        score->addGuitarBend(toActionIcon(line)->actionType() == ActionIconType::STANDARD_BEND
                             ? GuitarBendType::BEND : GuitarBendType::DIVE, note1, note2);
    } else if (line->isActionIcon() && toActionIcon(line)->actionType() == ActionIconType::NOTE_ANCHORED_LINE) {
        score->addNoteLine();
    } else if (line->isSLine()) {
        SLine* dropLine = ((SLine*)line->clone());
        dropData.dropElement = dropLine;
        if (note1->acceptDrop(dropData)) {
            dropLine->setEndElement(note2);
            dropLine->styleChanged();

            EngravingItem* el = note1->drop(dropData);
            if (el && !score->inputState().noteEntryMode()) {
                //! doSelect({ el }, SINGLE)
                score->select(el, SelectType::SINGLE, 0);
            }

            dropData.dropElement = nullptr;
        }
    }
}

//! NotationInteraction::applyPaletteElementToList
void applyPaletteElementToList(EngravingItem* element, Score* score, const Selection& sel, KeyboardModifiers modifiers)
{
    const ElementType elementType = element->type();

    ChordRest* cr1 = sel.firstChordRest();
    ChordRest* cr2 = sel.lastChordRest();
    bool addSingle = false;           // add a single line only
    if (cr1 && cr2 == cr1) {
        // one chordrest selected, ok to add line
        addSingle = true;
    } else if (sel.elements().size() == 2 && cr1 && cr2 && cr1 != cr2) {
        // two chordrests selected
        // must be on same staff in order to add line, except for slur
        if (element->isSlur() || cr1->staffIdx() == cr2->staffIdx()) {
            addSingle = true;
        } else if (sel.element() && sel.element()->isSlurSegment() && element->isHammerOnPullOff()) {
            addSingle = true;
        }
    }

    auto isEntryDrumStaff = [score]() {
        const InputState& is = score->inputState();
        const Staff* staff = score->staff(track2staff(is.track()));
        return staff ? staff->staffType(is.tick())->group() == StaffGroup::PERCUSSION : false;
    };

    const bool elementIsStandardBend = element->isActionIcon() && (toActionIcon(element)->actionType() == ActionIconType::STANDARD_BEND
                                                                   || toActionIcon(element)->actionType() == ActionIconType::DIVE);
    const bool elementIsNoteLine = element->isActionIcon() && toActionIcon(element)->actionType() == ActionIconType::NOTE_ANCHORED_LINE;
    const bool isLineNoteToNote = (element->isGlissando() || elementIsStandardBend || elementIsNoteLine)
                                  && sel.isList() && sel.elements().size() == 2
                                  && sel.elements()[0]->isNote() && sel.elements()[1]->isNote()
                                  && sel.elements()[1]->tick() != sel.elements()[0]->tick();

    if (isEntryDrumStaff() && element->isChord()) {
        //! (the palettes' chords are the legacy percussion panel's: its "drum-apply", item L9r23)
        return;
    }

    if (element->isLayoutBreak()) {
        LayoutBreak* breakElement = toLayoutBreak(element);
        score->cmdToggleLayoutBreak(breakElement->layoutBreakType());
        return;
    }

    if (element->isActionIcon()) {
        const ActionIcon* icon = toActionIcon(element);
        switch (icon->actionType()) {
        case ActionIconType::SYSTEM_LOCK: {
            EditSystemLocks::applyLockToSelection(score);
            return;
        }
        case ActionIconType::PARENTHESES: {
            if (!sel.noteList().empty()) {
                score->cmdAddParenthesesToNotes();
                return;
            }
        }
        default:
            break;
        }
    }

    if (element->isSlur()) {
        doAddSlur(score, toSlur(element));
        return;
    }

    if (element->isSLine() && !element->isGlissando() && !element->isGuitarBend() && addSingle) {
        Segment* startSegment = cr1->segment();
        Segment* endSegment = cr2->segment();
        if (elementType == ElementType::PEDAL && cr2 != cr1) {
            endSegment = endSegment->nextCR(cr2->track());
        } else {
            // Ensure that list-selection results in the same endSegment as range selection
            endSegment = cr2->nextSegmentAfterCR(SegmentType::ChordRest | SegmentType::EndBarLine | SegmentType::Clef);
        }
        Spanner* spanner = toSpanner(element->clone());
        spanner->setScore(score);
        spanner->styleChanged();
        if (spanner->isHairpin()) {
            score->addHairpin(toHairpin(spanner), cr1, cr2);
            if (!spanner->segmentsEmpty() && !score->noteEntryMode()) {
                SpannerSegment* frontSegment = spanner->frontSegment();
                score->select(frontSegment);
                startEditElement(score, frontSegment);
            }
        } else {
            bool firstStaffOnly = isSystemTextLine(element) && !(modifiers & ControlModifier);
            staff_idx_t targetStaff = firstStaffOnly ? 0 : cr1->staffIdx();
            score->cmdAddSpanner(spanner, targetStaff, startSegment, endSegment, !!(modifiers & ControlModifier));
        }
        if (spanner->hasVoiceAssignmentProperties()) {
            spanner->setInitialTrackAndVoiceAssignment(cr1->track(), !!(modifiers & ControlModifier));
        } else if (spanner->isVoiceSpecific()) {
            spanner->setTrack(cr1->track());
        }
        return;
    }

    if (element->isArticulationFamily() && sel.elements().size() == 1) {
        // understand adding an articulation to another articulation as adding it to the chord it's attached to
        EngravingItem* e = sel.elements().front();
        if (e->isArticulationFamily()) {
            if (Chord* c = toChord(toArticulation(e)->explicitParent())) {
                applyDropPaletteElement(score, c->notes().front(), element, modifiers);
            }
        } else {
            applyDropPaletteElement(score, e, element, modifiers);
        }
        return;
    }

    if (isLineNoteToNote) {
        applyLineNoteToNote(score, toNote(sel.elements()[0]), toNote(sel.elements()[1]), element);
        return;
    }

    if ((element->isClef() || element->isTimeSig() || element->isKeySig()) && score->noteEntryMode()) {
        // in note input mode place clef / time sig / key sig before cursor
        EngravingItem* e = score->inputState().cr();
        if (!e) {
            e = sel.elements().front();
        } else if (e->isChord()) {
            e = toChord(e)->notes().front();
        }
        applyDropPaletteElement(score, e, element, modifiers);
        return;
    }

    bool unique;
    std::vector<EngravingItem*> targetElements = filterTargetElements(sel, element, unique);

    for (EngravingItem* target : targetElements) {
        applyDropPaletteElement(score, target, element, modifiers);
    }
}

//! NotationInteraction::applyPaletteElementToRange
void applyPaletteElementToRange(EngravingItem* element, Score* score, const Selection& sel, KeyboardModifiers modifiers)
{
    const ElementType elementType = element->type();

    bool isMeasureAnchoredElement = false;
    std::vector<EngravingItem*> targetElements = filterTargetElements(sel, element, isMeasureAnchoredElement);
    if (isMeasureAnchoredElement) {
        if (elementType == ElementType::BAR_LINE) {
            // In a range selection, add barlines to all selected measures
            for (EngravingItem* target : targetElements) {
                applyDropPaletteElement(score, target->findMeasure(), element, modifiers, target->track());
            }
        } else {
            for (EngravingItem* target : targetElements) {
                applyDropPaletteElement(score, target, element, modifiers);
            }
        }
        return;
    }

    if (elementType == ElementType::LAYOUT_BREAK) {
        LayoutBreak* breakElement = toLayoutBreak(element);
        score->cmdToggleLayoutBreak(breakElement->layoutBreakType());
        return;
    }

    if (element->isClef() || element->isKeySig() || element->isTimeSig()) {
        Measure* m1 = sel.startSegment()->measure();
        Measure* m2 = sel.endSegment() ? sel.endSegment()->measure() : nullptr;
        if (m2 == m1 && sel.startSegment()->rtick().isZero()) {
            m2 = nullptr;             // don't restore original if one full measure selected
        } else if (m2) {
            m2 = m2->nextMeasureMM();
        }
        // Clefs always apply to every selected staff, key and time signatures only when added locally
        const bool applyToEachStaff = element->isClef() || !!(modifiers & ControlModifier);
        staff_idx_t staffIdx1 = sel.staffStart();
        staff_idx_t staffIdx2 = applyToEachStaff ? sel.staffEnd() : staffIdx1 + 1;
        for (staff_idx_t i = staffIdx1; i < staffIdx2; ++i) {
            // For clefs, use mid-measure changes if appropriate
            // Mid-measure key signature changes are done via list selections
            EngravingItem* e1 = nullptr;
            EngravingItem* e2 = nullptr;
            if (element->isClef()) {
                if (sel.startSegment()->isChordRestType() && sel.startSegment()->rtick().isNotZero()) {
                    ChordRest* cr = toChordRest(sel.startSegment()->nextChordRest(staff2track(i)));
                    if (cr && cr->isChord()) {
                        e1 = toChord(cr)->upNote();
                    } else {
                        e1 = cr;
                    }
                }
                if (sel.endSegment() && sel.endSegment()->segmentType() == SegmentType::ChordRest) {
                    ChordRest* cr = toChordRest(sel.endSegment()->nextChordRest(staff2track(i)));
                    if (cr && cr->isChord()) {
                        e2 = toChord(cr)->upNote();
                    } else {
                        e2 = cr;
                    }
                }
            }
            // restore clef/keysig/timesig that was in effect at end of selection
            if (m2 || e2) {
                Staff* staff = score->staff(i);
                Fraction tick2 = sel.endSegment()->tick();
                EngravingItem* oelement = nullptr;
                switch (elementType) {
                case ElementType::CLEF:
                {
                    Clef* oclef = Factory::createClef(score->dummy()->segment());
                    oclef->setClefType(staff->clef(tick2));
                    oelement = oclef;
                    break;
                }
                case ElementType::KEYSIG:
                {
                    KeySig* okeysig = Factory::createKeySig(score->dummy()->segment());
                    okeysig->setKeySigEvent(staff->keySigEvent(tick2));
                    Key ck = okeysig->concertKey();
                    okeysig->setKey(ck);
                    oelement = okeysig;
                    break;
                }
                case ElementType::TIMESIG:
                {
                    TimeSig* otimesig = Factory::createTimeSig(score->dummy()->segment());
                    otimesig->setFrom(staff->timeSig(tick2));
                    oelement = otimesig;
                    break;
                }
                default:
                    break;
                }
                if (oelement) {
                    if (e2) {
                        applyDropPaletteElement(score, e2, oelement, modifiers);
                    } else {
                        applyDropPaletteElement(score, m2, oelement, modifiers, staff2track(i));
                    }
                    delete oelement;
                }
            }
            // apply new clef/keysig/timesig
            if (e1) {
                applyDropPaletteElement(score, e1, element, modifiers);
            } else {
                applyDropPaletteElement(score, m1, element, modifiers, staff2track(i));
            }
        }
        return;
    }

    if (element->isSlur()) {
        doAddSlur(score, toSlur(element));
        return;
    }

    if (element->isSLine() && elementType != ElementType::GLISSANDO) {
        Segment* startSegment = sel.startSegment();
        Segment* endSegment = sel.endSegment();
        bool firstStaffOnly = isSystemTextLine(element) && !(modifiers & ControlModifier);
        staff_idx_t startStaff = firstStaffOnly ? 0 : sel.staffStart();
        staff_idx_t endStaff   = firstStaffOnly ? 1 : sel.staffEnd();
        for (staff_idx_t i = startStaff; i < endStaff; ++i) {
            Spanner* spanner = toSpanner(element->clone());
            spanner->setScore(score);
            spanner->styleChanged();
            score->cmdAddSpanner(spanner, i, startSegment, endSegment, !!(modifiers & ControlModifier));
            if (spanner->hasVoiceAssignmentProperties()) {
                spanner->setInitialTrackAndVoiceAssignment(staff2track(i), !!(modifiers & ControlModifier));
            }
            selectAndStartEditIfNeeded(score, spanner);
        }
        return;
    }

    if (element->isTextBase() && !element->isFingering() && !element->isSticking()) {
        Segment* firstSegment = sel.startSegment();
        staff_idx_t firstStaffIndex = sel.staffStart();
        staff_idx_t lastStaffIndex = sel.staffEnd();

        // A text should only be added at the start of the selection
        // There shouldn't be a text at each element
        if (element->systemFlag()) {
            applyDropPaletteElement(score, firstSegment->firstElementForNavigation(0), element, modifiers);
        } else {
            for (staff_idx_t staff = firstStaffIndex; staff < lastStaffIndex; staff++) {
                applyDropPaletteElement(score, firstSegment->firstElementForNavigation(staff), element, modifiers);
            }
        }
        return;
    }

    if (element->isActionIcon()) {
        const ActionIconType actionType = toActionIcon(element)->actionType();
        switch (actionType) {
        case ActionIconType::SYSTEM_LOCK: {
            EditSystemLocks::applyLockToSelection(score);
            return;
        }
        case ActionIconType::PARENTHESES: {
            score->cmdAddParenthesesToNotes();
            return;
        }
        case ActionIconType::STANDARD_BEND:
        case ActionIconType::PRE_BEND:
        case ActionIconType::GRACE_NOTE_BEND:
        case ActionIconType::SLIGHT_BEND:
        case ActionIconType::DIVE:
        case ActionIconType::PRE_DIVE:
        case ActionIconType::DIP:
        case ActionIconType::SCOOP:
        {
            // Insertion of bend may alter the segment list, so collect the original list here and loop on this
            std::vector<Segment*> segList;
            for (Segment* seg = sel.startSegment(); seg && seg != sel.endSegment(); seg = seg->next1()) {
                if (seg->isChordRestType()) {
                    segList.push_back(seg);
                }
            }
            const track_idx_t track1 = staff2track(sel.staffStart());
            const track_idx_t track2 = staff2track(sel.staffEnd());
            for (Segment* seg : segList) {
                for (track_idx_t track = track1; track < track2; ++track) {
                    EngravingItem* item = seg->element(track);
                    if (!item || !item->isChord()) {
                        continue;
                    }
                    for (Note* note : toChord(item)->notes()) {
                        applyDropPaletteElement(score, note, element, modifiers);
                    }
                }
            }
            return;
        }
        default: break;
        }
    }

    const track_idx_t track1 = staff2track(sel.staffStart());
    const track_idx_t track2 = staff2track(sel.staffEnd());
    Segment* startSegment = sel.startSegment();
    Segment* endSegment = sel.endSegment();           //keep it, it could change during the loop

    const bool rangeContainsMultiNoteChords = sel.rangeContainsMultiNoteChords();

    const auto applyDropPaletteElementToChord = [score, element, modifiers, rangeContainsMultiNoteChords](Chord* chord) {
        const size_t totalNotesInChord = chord->notes().size();
        for (size_t noteIdx = 0; noteIdx < totalNotesInChord; ++noteIdx) {
            Note* note = chord->notes().at(noteIdx);
            if (!note || !score->selectionFilter().canSelectNoteIdx(noteIdx, totalNotesInChord, rangeContainsMultiNoteChords)) {
                continue;
            }
            applyDropPaletteElement(score, note, element, modifiers);
            if (!element->isAccidental() && !element->isNoteHead() && !element->isGlissando() && !element->isChordLine()) {
                // Only need to apply to one note...
                break;
            }
        }
    };

    for (Segment* s = startSegment; s && s != endSegment; s = s->next1()) {
        for (track_idx_t track = track1; track < track2; ++track) {
            EngravingItem* e = s->element(track);
            if (!e || !score->selectionFilter().canSelect(e) || !score->selectionFilter().canSelectVoice(track)) {
                continue;
            }
            if (!e->isChord()) {
                // do not apply articulation or fermata to barline in a range selection
                if (!e->isBarLine() || !element->isArticulationOrFermata()) {
                    applyDropPaletteElement(score, e, element, modifiers);
                }
                continue;
            }

            Chord* chord = toChord(e);
            applyDropPaletteElementToChord(chord);
        }
        if (!element->placeMultiple()) {
            break;
        }
    }
}

//! Item L10g: "palette-apply" (see PALETTE_APPLY). NotationInteraction::applyPaletteElement ("Apply palette element:
//! %1") with the element of a palette's cell, `args` "cell P C M" (the cell C of the palette P of leve::paletteTree;
//! "master P C M", of leve::masterPaletteTree; item L10g6: "editor P C M", of leve::editorPaletteTree; item L10g9:
//! "symbols 0 C M", of the Master palette's Symbols, leve::symbolPalette), or
//! of a cell of Insert special characters with no text edited, "sym <SMuFL name> M" (a Symbol) or "char <hexadecimal>
//! M" (an FSymbol); M the keys held, 1 for Shift and 2 for Ctrl. False when there is nothing selected or no such cell.
//! The element of a palette's cell or of a cell of Insert special characters, read from `in`: "cell P C", "master P C", "editor P C",
//! "sym <SMuFL name>" or "char <hexadecimal>" (paletteApply's). Null for no such cell. `owned` keeps the element made
//! here (a Symbol or an FSymbol). Item L10g7: an instrument change's action may end with the instrument chosen, the
//! template's id (paletteApply, paletteDrop).
//! The tree of the cells "cell", "master", "editor" and (item L10g9: the Master palette's Symbols) "symbols", as
//! leve::paletteCell numbers them
int paletteTreeNumber(const std::string& kind)
{
    return kind == "symbols" ? 3 : kind == "editor" ? 2 : kind == "master" ? 1 : 0;
}

EngravingItem* paletteElementOf(std::istream& in, std::unique_ptr<EngravingItem>& owned, Score* score = nullptr)
{
    std::string kind;
    in >> kind;
    if (kind == "score") {
        //! Item L10g8: the element dragged out of the score `score` with Ctrl+Shift, the one its press selected alone
        //! (NotationInteraction::startOutgoingDragElement's MIME data: a line's, for a segment of it)
        EngravingItem* element = score ? score->selection().element() : nullptr;
        if (!leve::outgoingDragAllowed(element)) {
            return nullptr;
        }
        return element->isSpannerSegment() ? toSpannerSegment(element)->spanner() : element;
    }
    if (kind == "cell" || kind == "master" || kind == "editor" || kind == "symbols") {
        size_t palette = 0;
        size_t cell = 0;
        if (!(in >> palette >> cell)) {
            return nullptr;
        }
        const mu::palette::PaletteCell* found = leve::paletteCell(palette, cell, paletteTreeNumber(kind));
        if (!found || !found->element) {
            return nullptr;
        }
        return found->element.get();
    }
    if (kind == "msym") {
        //! Item L10g9: a cell of the Master palette's Symbols (SymbolDialog::createSymbols' Symbol: setSym with the music
        //! font chosen, and the system flag of systemFlagChanged), by itself, so that it is the same done again
        std::string name;
        size_t font = 0;
        int system = 0;
        if (!(in >> name >> font >> system)) {
            return nullptr;
        }
        static muse::GlobalInject<IEngravingFontsProvider> engravingFonts;
        const std::vector<IEngravingFontPtr> fonts = engravingFonts()->fonts();
        const SymId id = SymNames::symIdByName(String::fromUtf8(name.c_str()));
        if (id == SymId::noSym || font >= fonts.size()) {
            return nullptr;
        }
        engravingFonts()->fontByName(fonts[font]->name());
        Symbol* symbol = Factory::createSymbol(gpaletteScore->dummy());
        symbol->setSym(id, fonts[font]);
        symbol->setSystemFlag(system != 0);
        owned.reset(symbol);
        return owned.get();
    }
    if (kind != "sym" && kind != "char") {
        return nullptr;
    }
    std::string value;
    in >> value;
    if (kind == "sym") {
        const SymId id = SymNames::symIdByName(String::fromUtf8(value.c_str()));
        if (id == SymId::noSym) {
            return nullptr;
        }
        //! (SpecialCharactersDialog's cells: setSym with the palettes' engraving font, which the symbol keeps and
        //! writes, <font>; item L10g2, against the real app's gNN)
        Symbol* symbol = Factory::createSymbol(gpaletteScore->dummy());
        symbol->setSym(id, gpaletteScore->engravingFont());
        owned.reset(symbol);
    } else {
        char* end = nullptr;
        const unsigned long code = std::strtoul(value.c_str(), &end, 16);
        if (value.empty() || *end || code == 0 || code > 0x10FFFF || (code >= 0xD800 && code <= 0xDFFF)) {
            return nullptr;
        }
        FSymbol* symbol = Factory::createFSymbol(gpaletteScore->dummy());
        symbol->setCode(static_cast<char32_t>(code));
        owned.reset(symbol);
    }
    return owned.get();
}

//! The keys held, as the page sends them: 1 for Shift, 2 for Ctrl
KeyboardModifiers paletteKeys(int keys)
{
    KeyboardModifiers modifiers = NoModifier;
    if (keys & 1) {
        modifiers |= ShiftModifier;
    }
    if (keys & 2) {
        modifiers |= ControlModifier;
    }
    return modifiers;
}

bool paletteApply(Score* score, const std::string& args, leve::ActionOut& out)
{
    std::istringstream in(args);
    std::unique_ptr<EngravingItem> owned;
    EngravingItem* element = paletteElementOf(in, owned);
    if (!element) {
        return false;
    }
    int keys = 0;
    in >> keys;
    const KeyboardModifiers modifiers = paletteKeys(keys);
    //! (item L10g7: the instrument chosen for an instrument change, after the page asked for it)
    s_changeInstrument.clear();
    in >> s_changeInstrument;

    const Selection sel = score->selection();   // make a copy of selection state before applying the operation.
    if (sel.isNone()) {
        s_changeInstrument.clear();
        return false;
    }
    out.click.wasRange = sel.isRange();

    s_instrumentAsked = s_paletteRollback = s_finishFretDiagram = false;
    score->startCmd(TranslatableString("undoableAction", "Apply palette element: %1").arg(element->typeUserName()));
    if (sel.isList()) {
        applyPaletteElementToList(element, score, sel, modifiers);
    } else if (sel.isRange()) {
        applyPaletteElementToRange(element, score, sel, modifiers);
    }
    score->setSelectionChanged(true);
    score->endCmd(s_paletteRollback);
    s_changeInstrument.clear();
    if (s_instrumentAsked) {
        out.dialog = "selectinstrument";
    } else if (!s_paletteRollback && s_finishFretDiagram) {
        finishAddFretboardDiagram(score);
    }
    leve::noteInputSelectionNotify(score);
    leve::checkAndShowError();
    out.click.isRange = score->selection().isRange();
    out.click.changed = true;
    return !s_paletteRollback;
}

//! Item L10g: "palette-apply" while a text is edited: a palette's Symbol or FSymbol goes into the text as Insert special
//! characters' cells do (textInsert); anything else is not taken (TextBase::acceptDrop)
bool paletteApplyToText(Score* score, const std::string& args)
{
    std::istringstream in(args);
    std::string kind;
    size_t palette = 0;
    size_t cell = 0;
    //! (item L10g9: a symbol of the Master palette's Symbols, as Insert special characters' symbols: TextBase::drop takes
    //! its SymId alone)
    if (args.rfind("msym ", 0) == 0) {
        std::string name;
        in >> kind >> name;
        return textInsert(score, "sym " + name);
    }
    if (!(in >> kind >> palette >> cell) || (kind != "cell" && kind != "master" && kind != "editor" && kind != "symbols")) {
        return false;
    }
    const mu::palette::PaletteCell* found = leve::paletteCell(palette, cell, paletteTreeNumber(kind));
    const EngravingItem* element = found ? found->element.get() : nullptr;
    if (element && element->isSymbol()) {
        return textInsert(score, "sym " + std::string(SymNames::nameForSymId(toSymbol(element)->sym()).ascii()));
    }
    if (element && element->isFSymbol()) {
        char hex[16];
        std::snprintf(hex, sizeof(hex), "%x", static_cast<unsigned>(toFSymbol(element)->code()));
        return textInsert(score, std::string("char ") + hex);
    }
    return false;
}

// --- Item L10g4: a palette's cell dropped on the score (PALETTE_DROP), as NotationInteraction does the drag and drop of
// an element (NotationViewInputController's dragEnterEvent, dragMoveEvent and dropEvent: startDropSingle,
// updateDropSingle and dropSingle)

//! NotationInteraction's m_dropData.elementDropData (ElementDropData), with m_anchorLines, m_currentDropPage and
//! m_droppableTree. One drop each: the page's drop (the cell let go on the score) is one action, done whole; what the
//! drag shows while it moves (leve::paletteDropPaint) is a drop of its own, not let go.
struct ElementDrop {
    EditData ed { &s_editView };
    EngravingItem* dropTarget = nullptr;
    RectF dropRect;
    std::vector<LineF> anchorLines;
    Page* currentDropPage = nullptr;
    BspTree droppableTree;

    ElementDrop() = default;
    ElementDrop(const ElementDrop&) = delete;
    ElementDrop& operator=(const ElementDrop&) = delete;
    ~ElementDrop()
    {
        if (dropTarget) {
            dropTarget->setDropTarget(false);
        }
        //! (resetDropData)
        delete ed.dropElement;
    }
};
//! The drop under way, which Measure::acceptDrop tells its drop rectangle (ScoreCallbacks::setDropRectangle)
ElementDrop* s_drop = nullptr;

//! NotationInteraction::setDropRect
void setDropRect(ElementDrop& drop, const RectF& rect)
{
    if (drop.dropRect == rect) {
        return;
    }
    drop.dropRect = rect;
    if (drop.dropTarget) {
        drop.dropTarget->setDropTarget(false);
    } else if (!drop.anchorLines.empty()) {
        drop.anchorLines.clear();
    }
}

void EditView::setDropRectangle(const RectF& rect)
{
    if (s_drop) {
        setDropRect(*s_drop, rect);
    }
}

//! NotationInteraction::setDropTarget
void setDropTarget(ElementDrop& drop, EngravingItem* item)
{
    if (drop.dropTarget != item) {
        if (drop.dropTarget) {
            drop.dropTarget->setDropTarget(false);
            drop.ed.track = muse::nidx;
            drop.dropTarget = nullptr;
        }
        drop.dropTarget = item;
        if (drop.dropTarget) {
            drop.dropTarget->setDropTarget(true);
            drop.ed.track = drop.dropTarget->track();
        }
    }
    drop.anchorLines.clear();
    if (drop.dropRect.isValid()) {
        drop.dropRect = RectF();
    }
}

//! NotationInteraction::point2page
Page* dropPage(const Score* score, const PointF& p, bool useNearestPage)
{
    if (score->linearMode()) {
        return score->pages().empty() ? nullptr : score->pages().front();
    }
    double shortestDistance = std::numeric_limits<double>::max();
    Page* nearestPage = nullptr;
    for (Page* page : score->pages()) {
        const RectF pageRect = page->ldata()->bbox().translated(page->pos());
        if (pageRect.contains(p)) {
            return page;
        } else if (useNearestPage && pageRect.distanceTo(p) < shortestDistance) {
            shortestDistance = pageRect.distanceTo(p);
            nearestPage = page;
        }
    }
    return nearestPage;
}

//! NotationInteraction::elementAt
EngravingItem* dropElementAt(const Score* score, const PointF& p)
{
    const std::vector<EngravingItem*> el = leve::elementsAt(score, p);
    return el.empty() || el.back()->isPage() ? nullptr : el.back();
}

//! NotationInteraction::dropTarget (ScoreView::getDropTarget)
EngravingItem* dropTargetAt(const Score* score, EditData& ed)
{
    Measure* fallbackMeasure = nullptr;
    for (EngravingItem* e : leve::elementsAt(score, ed.pos)) {
        if (e->isStaffLines()) {
            fallbackMeasure = toStaffLines(e)->measure();
            continue;
        }
        if (e->acceptDrop(ed)) {
            return e;
        }
    }
    if (fallbackMeasure && fallbackMeasure->acceptDrop(ed)) {
        return fallbackMeasure;
    }
    return nullptr;
}

//! NotationInteraction::startDropSingle (ScoreView::dragEnterEvent) with the cell's MIME data (PaletteTreeModel::
//! mimeData and PaletteWidget's drag: the element's mimeData)
bool startDropSingle(Score* score, ElementDrop& drop, EngravingItem* element)
{
    const muse::ByteArray edata = element->mimeData();
    XmlReader e(edata);
    drop.ed.dragOffset = PointF();
    Fraction duration;      // dummy
    const ElementType type = EngravingItem::readType(e, &drop.ed.dragOffset, &duration);
    EngravingItem* el = Factory::createItem(type, score->dummy());
    if (!el) {
        return false;
    }
    if (type == ElementType::BAR_LINE || type == ElementType::BRACKET) {
        el->setHeight(score->style().spatium() * 5);
    }
    drop.ed.dropElement = el;
    rw::RWRegister::reader()->readItem(drop.ed.dropElement, e);
    //! Two layouts read what the element does not have before it is dropped, and are left out: a slur's (SlurTieLayout::
    //! createSlurSegments asserts its start and end, and goes through the null start in a build without asserts) and a
    //! fermata's (TLayout::layoutFermata takes the dummy root, its parent here, for a segment, and reads its element of
    //! the track: the desktop reads past it unharmed, WebAssembly goes out of the memory's bounds). Nothing of the drop
    //! uses either (the targets' acceptDrop and the anchor line need only the type), and the element dropped is laid
    //! out again where it lands, as the desktop's. Item L10g7: an instrument change's too (its text's layout calls through
    //! a null function pointer with the dummy root for its parent, where the desktop's reads past it)
    if (!el->isSlur() && !el->isHammerOnPullOff() && !el->isFermata() && !el->isInstrumentChange()) {
        score->renderer()->layoutItem(drop.ed.dropElement);
    }
    return true;
}

//! NotationInteraction::prepareDropStandardElement
bool prepareDropStandardElement(Score* score, ElementDrop& drop, const PointF& pos, KeyboardModifiers modifiers)
{
    Page* page = dropPage(score, pos, true);
    if (!page) {
        return false;
    }
    // Update the tree when starting a new drag (ed.pos hasn't been set yet), if the modifier changed, or when crossing a page
    if (drop.ed.pos.isNull() || drop.ed.modifiers != modifiers || page != drop.currentDropPage) {
        drop.currentDropPage = page;
        drop.ed.modifiers = modifiers;
        drop.droppableTree.initialize(page->pageBoundingRect(), static_cast<int>(page->elements().size()));
        for (EngravingItem* elem : page->elements()) {
            if (elem->acceptDrop(drop.ed)) {
                drop.droppableTree.insert(elem);
            }
        }
    }
    const PointF posInPage(pos.x() - page->pos().x(), pos.y() - page->pos().y());
    EngravingItem* targetElem = drop.droppableTree.nearestNeighbor(posInPage);
    EngravingItem* dropElem = drop.ed.dropElement;
    if (!targetElem || !dropElem) {
        return false;
    }
    // Clefs are a special case somewhere between a measure anchored and standard element: they switch targets to the
    // whole measure if the target element is the first in the measure
    if (dropElem->isClef() && targetElem->rtick() == Fraction(0, 1)) {
        Measure* targetMeasure = targetElem->findMeasure();
        if (targetMeasure && dropElem->type() != targetElem->type()) {
            setDropTarget(drop, targetMeasure);
            RectF measureRect = targetMeasure->staffPageBoundingRect(targetElem->staffIdx());
            measureRect.adjust(page->x(), page->y(), page->x(), page->y());
            drop.ed.pos = measureRect.center();
            drop.ed.track = trackZeroVoice(targetElem->track());
            drop.anchorLines = { LineF(pos, measureRect.topLeft()) };
            return targetMeasure->acceptDrop(drop.ed);
        }
    }
    setDropTarget(drop, targetElem);
    drop.ed.pos = targetElem->canvasBoundingRect().center();
    drop.anchorLines = { LineF(pos, targetElem->canvasBoundingRect().center()) };
    return true;
}

//! NotationInteraction::prepareDropMeasureAnchorElement (ScoreView::dragMeasureAnchorElement)
bool prepareDropMeasureAnchorElement(Score* score, ElementDrop& drop, const PointF& pos)
{
    EngravingItem* dropElem = drop.ed.dropElement;
    Page* page = dropPage(score, pos, false);
    if (!dropElem || !page) {
        return false;
    }
    staff_idx_t staffIdx = 0;
    MeasureBase* mb = score->pos2measure(pos, &staffIdx, 0, nullptr, 0);

    //! NOTE: Should match Measure::acceptDrop
    switch (dropElem->type()) {
    case ElementType::VOLTA:
    case ElementType::GRADUAL_TEMPO_CHANGE:
    case ElementType::KEYSIG:
    case ElementType::TIMESIG:
        // If ctrl is pressed, break and target a specific staff
        if (drop.ed.modifiers & ControlModifier) {
            break;
        }
        [[fallthrough]];
    case ElementType::JUMP:
    case ElementType::LAYOUT_BREAK:
    case ElementType::MARKER:
    case ElementType::MEASURE_NUMBER:
    case ElementType::VBOX:
    case ElementType::TBOX:
    case ElementType::FBOX:
    case ElementType::HBOX:
        // Target all staves
        staffIdx = 0;
        break;
    default:
        break;
    }
    // Apart from STAFF_TYPE_CHANGE, measure anchored action icons are applied to all staves
    if (dropElem->isActionIcon() && toActionIcon(dropElem)->actionType() != ActionIconType::STAFF_TYPE_CHANGE) {
        staffIdx = 0;
    }
    if (mb && mb->isMeasure()) {
        Measure* targetMeasure = toMeasure(mb);
        setDropTarget(drop, targetMeasure);
        drop.ed.track = staff2track(staffIdx);
        RectF measureRect = targetMeasure->staffPageBoundingRect(staffIdx);
        measureRect.adjust(page->x(), page->y(), page->x(), page->y());
        drop.ed.pos = measureRect.center();
        const bool dropAccepted = targetMeasure->acceptDrop(drop.ed);
        if (dropAccepted) {
            drop.anchorLines = { LineF(pos, measureRect.topLeft()) };
        }
        return dropAccepted;
    }
    setDropTarget(drop, nullptr);
    return false;
}

//! NotationInteraction::prepareDropTimeAnchorElement (ScoreView::dragTimeAnchorElement)
bool prepareDropTimeAnchorElement(Score* score, ElementDrop& drop, const PointF& pos)
{
    staff_idx_t staffIdx = 0;
    Segment* seg = nullptr;
    MeasureBase* mb = score->pos2measure(pos, &staffIdx, 0, &seg, 0);
    const track_idx_t track = staff2track(staffIdx);
    if (mb && mb->isMeasure() && seg && seg->element(track)) {
        const Measure* m = toMeasure(mb);
        const System* s = m->system();
        const double y = s->staff(staffIdx)->y() + s->pos().y() + s->page()->pos().y();
        const PointF anchor(seg->canvasBoundingRect().x(), y);
        drop.anchorLines = { LineF(pos, anchor) };
        drop.ed.dropElement->setTrack(track);
        return true;
    }
    setDropTarget(drop, nullptr);
    return false;
}

//! NotationInteraction::updateDropSingle (ScoreView::dragMoveEvent): where the element would go, true when it is
//! taken there
bool updateDropSingle(Score* score, ElementDrop& drop, const PointF& pos, KeyboardModifiers modifiers)
{
    EngravingItem* dropElem = drop.ed.dropElement;
    if (!dropElem) {
        return false;
    }
    switch (dropElem->type()) {
    case ElementType::BRACKET:
    case ElementType::GRADUAL_TEMPO_CHANGE:
    case ElementType::JUMP:
    case ElementType::KEYSIG:
    case ElementType::LAYOUT_BREAK:
    case ElementType::MARKER:
    case ElementType::MEASURE_REPEAT:
    case ElementType::MEASURE_NUMBER:
    case ElementType::TIMESIG:
    case ElementType::SPACER:
    case ElementType::STAFFTYPE_CHANGE:
    case ElementType::STRING_TUNINGS:
    case ElementType::VOLTA:
        drop.ed.modifiers = modifiers;
        return prepareDropMeasureAnchorElement(score, drop, pos);
    case ElementType::PEDAL:
    case ElementType::LET_RING:
    case ElementType::VIBRATO:
    case ElementType::PALM_MUTE:
    case ElementType::OTTAVA:
    case ElementType::TRILL:
    case ElementType::HAIRPIN:
    case ElementType::TEXTLINE:
    case ElementType::WHAMMY_BAR:
        drop.ed.modifiers = modifiers;
        return prepareDropTimeAnchorElement(score, drop, pos);
    case ElementType::IMAGE:
    case ElementType::SYMBOL:
    case ElementType::FSYMBOL:
    case ElementType::DYNAMIC:
    case ElementType::CLEF:
    case ElementType::BAR_LINE:
    case ElementType::ARPEGGIO:
    case ElementType::CHORD_BRACKET:
    case ElementType::BREATH:
    case ElementType::GLISSANDO:
    case ElementType::ARTICULATION:
    case ElementType::TAPPING:
    case ElementType::FERMATA:
    case ElementType::CHORDLINE:
    case ElementType::BEND:
    case ElementType::ACCIDENTAL:
    case ElementType::TEXT:
    case ElementType::FINGERING:
    case ElementType::TEMPO_TEXT:
    case ElementType::ORNAMENT:
    case ElementType::EXPRESSION:
    case ElementType::STAFF_TEXT:
    case ElementType::SYSTEM_TEXT:
    case ElementType::TRIPLET_FEEL:
    case ElementType::PLAYTECH_ANNOTATION:
    case ElementType::CAPO:
    case ElementType::NOTEHEAD:
    case ElementType::TREMOLO_SINGLECHORD:
    case ElementType::TREMOLO_TWOCHORD:
    case ElementType::STAFF_STATE:
    case ElementType::INSTRUMENT_CHANGE:
    case ElementType::REHEARSAL_MARK:
    case ElementType::CHORD:
    case ElementType::SLUR:
    case ElementType::HAMMER_ON_PULL_OFF:
    case ElementType::HARMONY:
    case ElementType::BAGPIPE_EMBELLISHMENT:
    case ElementType::AMBITUS:
    case ElementType::TREMOLOBAR:
    case ElementType::FIGURED_BASS:
    case ElementType::LYRICS:
    case ElementType::FRET_DIAGRAM:
    case ElementType::HARP_DIAGRAM:
        return prepareDropStandardElement(score, drop, pos, modifiers);
    //! NOTE: See Measure::acceptDrop
    case ElementType::ACTION_ICON:
        switch (toActionIcon(dropElem)->actionType()) {
        case ActionIconType::VFRAME:
        case ActionIconType::HFRAME:
        case ActionIconType::TFRAME:
        case ActionIconType::FFRAME:
        case ActionIconType::MEASURE:
        case ActionIconType::SYSTEM_LOCK:
        case ActionIconType::STAFF_TYPE_CHANGE:
            drop.ed.modifiers = modifiers;
            return prepareDropMeasureAnchorElement(score, drop, pos);
        // Other action icons (e.g parenthesis) can be dragged normally
        default:
            return prepareDropStandardElement(score, drop, pos, modifiers);
        }
    default:
        break;
    }
    return false;
}

//! NotationInteraction::dropCanvas (ScoreView::dropCanvas)
bool dropCanvas(Score* score, EngravingItem* e)
{
    if (!e->isActionIcon()) {
        return false;
    }
    switch (toActionIcon(e)->actionType()) {
    case ActionIconType::VFRAME:
        score->insertBox(ElementType::VBOX);
        break;
    case ActionIconType::HFRAME:
        score->insertBox(ElementType::HBOX);
        break;
    case ActionIconType::TFRAME:
        score->insertBox(ElementType::TBOX);
        break;
    case ActionIconType::FFRAME:
        score->insertBox(ElementType::FBOX);
        break;
    case ActionIconType::MEASURE:
        score->insertMeasure(ElementType::MEASURE);
        break;
    default:
        return false;
    }
    delete e;
    return true;
}

//! NotationInteraction::doDropStandard. (Item L10g7: an instrument change asks for its instrument, selectInstrument.)
bool doDropStandard(Score* score, ElementDrop& drop)
{
    EngravingItem* el = drop.dropTarget ? drop.dropTarget : dropTargetAt(score, drop.ed);
    if (!el) {
        if (dropCanvas(score, drop.ed.dropElement)) {
            drop.ed.dropElement = nullptr;
        }
        return false;
    }
    EngravingItem* dropElement = el->drop(drop.ed);
    drop.ed.dropElement = nullptr;
    if (dropElement && dropElement->isInstrumentChange()) {
        if (!selectInstrument(score, toInstrumentChange(dropElement))) {
            s_paletteRollback = true;
            return true; // Really? (the desktop's)
        }
    }
    if (dropElement && !score->inputState().noteEntryMode()) {
        selectAndStartEditIfNeeded(score, dropElement);
    }
    return true;
}

//! NotationInteraction::doDropTextBaseAndSymbols
bool doDropTextBaseAndSymbols(Score* score, ElementDrop& drop, const PointF& pos, bool applyUserOffset)
{
    EngravingItem* el = drop.dropTarget ? drop.dropTarget : dropElementAt(score, pos);
    if (!el || el->isStaffLines()) {
        staff_idx_t staffIdx = 0;
        Segment* seg = nullptr;
        PointF offset;
        el = score->pos2measure(pos, &staffIdx, 0, &seg, &offset);
        if (el && el->isMeasure()) {
            drop.ed.dropElement->setTrack(staff2track(staffIdx));
            drop.ed.dropElement->setParent(seg);
            if (applyUserOffset) {
                drop.ed.dropElement->setOffset(offset);
            }
            score->undoAddElement(drop.ed.dropElement);
            drop.ed.dropElement = nullptr;
        }
    } else {
        if (!el->acceptDrop(drop.ed)) {
            return false;
        }
        drop.ed.pos = pos;
        EngravingItem* dropElement = el->drop(drop.ed);
        drop.ed.dropElement = nullptr;
        if (dropElement) {
            selectAndStartEditIfNeeded(score, dropElement);
        }
    }
    return true;
}

//! NotationInteraction::dropSingle (ScoreView::dropEvent): the element let go at `pos`, after updateDropSingle took it
//! there ("Drop element: %1"). (Item L10g7: a fretboard diagram gets its chord symbol after the command,
//! doFinishAddFretboardDiagram: s_finishFretDiagram; the command is rolled back for an instrument change with no
//! instrument chosen.)
bool dropSingle(Score* score, ElementDrop& drop, const PointF& pos, KeyboardModifiers modifiers)
{
    if (!drop.ed.dropElement) {
        return false;
    }
    bool accepted = false;
    // If the drop position hasn't been set already through isDropAccepted's helper methods, use the mouse position
    if (drop.ed.pos.isNull()) {
        drop.ed.pos = pos;
    }
    drop.ed.modifiers = modifiers;
    drop.ed.dropElement->styleChanged();

    bool systemStavesOnly = false;
    bool applyUserOffset = false;

    score->startCmd(TranslatableString("undoableAction", "Drop element: %1").arg(drop.ed.dropElement->typeUserName()));
    switch (drop.ed.dropElement->type()) {
    case ElementType::TEXTLINE:
        systemStavesOnly = drop.ed.dropElement->systemFlag();
        [[fallthrough]];
    case ElementType::VOLTA:
    case ElementType::GRADUAL_TEMPO_CHANGE:
        // voltas drop to system staves by default, or closest staff if Control is held
        systemStavesOnly = systemStavesOnly || !(drop.ed.modifiers & ControlModifier);
        [[fallthrough]];
    case ElementType::OTTAVA:
    case ElementType::TRILL:
    case ElementType::PEDAL:
    case ElementType::LET_RING:
    case ElementType::VIBRATO:
    case ElementType::PALM_MUTE:
    case ElementType::HAIRPIN:
    case ElementType::WHAMMY_BAR: {
        Spanner* spanner = toSpanner(drop.ed.dropElement);
        drop.ed.dropElement = nullptr;
        score->cmdAddSpanner(spanner, pos, systemStavesOnly);
        score->setUpdateAll();
        accepted = true;
        break;
    }
    case ElementType::SYMBOL:
    case ElementType::FSYMBOL:
    case ElementType::IMAGE:
        applyUserOffset = true;
        [[fallthrough]];
    case ElementType::DYNAMIC:
    case ElementType::HARMONY:
        accepted = doDropTextBaseAndSymbols(score, drop, pos, applyUserOffset);
        break;
    case ElementType::FRET_DIAGRAM:
        accepted = doDropTextBaseAndSymbols(score, drop, pos, applyUserOffset);
        if (accepted) {
            s_finishFretDiagram = true;
        }
        break;
    case ElementType::HBOX:
    case ElementType::VBOX:
    case ElementType::KEYSIG:
    case ElementType::CLEF:
    case ElementType::TIMESIG:
    case ElementType::BAR_LINE:
    case ElementType::ARPEGGIO:
    case ElementType::CHORD_BRACKET:
    case ElementType::BREATH:
    case ElementType::GLISSANDO:
    case ElementType::MEASURE_NUMBER:
    case ElementType::BRACKET:
    case ElementType::ARTICULATION:
    case ElementType::TAPPING:
    case ElementType::FERMATA:
    case ElementType::CHORDLINE:
    case ElementType::BEND:
    case ElementType::ACCIDENTAL:
    case ElementType::TEXT:
    case ElementType::FINGERING:
    case ElementType::TEMPO_TEXT:
    case ElementType::ORNAMENT:
    case ElementType::EXPRESSION:
    case ElementType::STAFF_TEXT:
    case ElementType::SYSTEM_TEXT:
    case ElementType::TRIPLET_FEEL:
    case ElementType::PLAYTECH_ANNOTATION:
    case ElementType::CAPO:
    case ElementType::STRING_TUNINGS:
    case ElementType::NOTEHEAD:
    case ElementType::TREMOLO_SINGLECHORD:
    case ElementType::TREMOLO_TWOCHORD:
    case ElementType::LAYOUT_BREAK:
    case ElementType::MARKER:
    case ElementType::STAFF_STATE:
    case ElementType::INSTRUMENT_CHANGE:
    case ElementType::REHEARSAL_MARK:
    case ElementType::JUMP:
    case ElementType::MEASURE_REPEAT:
    case ElementType::ACTION_ICON:
    case ElementType::NOTE:
    case ElementType::CHORD:
    case ElementType::SPACER:
    case ElementType::BAGPIPE_EMBELLISHMENT:
    case ElementType::AMBITUS:
    case ElementType::TREMOLOBAR:
    case ElementType::FIGURED_BASS:
    case ElementType::LYRICS:
    case ElementType::HARP_DIAGRAM:
    case ElementType::STAFFTYPE_CHANGE:
        accepted = doDropStandard(score, drop);
        break;
    case ElementType::SLUR:
    case ElementType::HAMMER_ON_PULL_OFF: {
        //! (the slur is the template of the one added, doAddSlur; the desktop does not check the note)
        EngravingItem* el = dropTargetAt(score, drop.ed);
        if (el && el->isNote() && toNote(el)->chord()) {
            doAddSlur(score, toNote(el)->chord(), nullptr, toSlur(drop.ed.dropElement));
            accepted = true;
        }
        break;
    }
    default:
        break;
    }
    setDropTarget(drop, nullptr);
    score->endCmd(s_paletteRollback);
    return accepted;
}

//! The canvas's point of (x, y) on page `page`, in the units of leve_page_json
PointF pagePoint(const Score* score, int page, double x, double y)
{
    const double toEngine = mu::engraving::DPI / muse::draw::DrawData::CANVAS_DPI;
    return score->pages().at(page)->pos() + PointF(x * toEngine, y * toEngine);
}

//! Item L10g4: "palette-drop" (see PALETTE_DROP). A palette's cell, or a cell of Insert special characters, dragged to
//! the score and let go there: `args` "page x y M source", the point in the units of leve_page_json on page `page`, M
//! the keys held (1 Shift, 2 Ctrl) and `source` the cell as palette-apply names it ("cell P C", "master P C", "sym
//! <name>" or "char <hex>"). True when the score took it (dropSingle's "accepted").
bool paletteDrop(Score* score, const std::string& args, leve::ActionOut& out)
{
    std::istringstream in(args);
    int page = -1;
    double x = 0.0;
    double y = 0.0;
    int keys = 0;
    if (!(in >> page >> x >> y >> keys) || page < 0 || page >= static_cast<int>(score->npages())) {
        return false;
    }
    std::unique_ptr<EngravingItem> owned;
    EngravingItem* element = paletteElementOf(in, owned, score);
    if (!element) {
        return false;
    }
    //! (item L10g7: the instrument chosen for an instrument change, after the page asked for it)
    s_changeInstrument.clear();
    in >> s_changeInstrument;
    const PointF pos = pagePoint(score, page, x, y);
    const KeyboardModifiers modifiers = paletteKeys(keys);
    out.click.wasRange = score->selection().isRange();
    bool accepted = false;
    s_instrumentAsked = s_paletteRollback = s_finishFretDiagram = false;
    {
        ElementDrop drop;
        s_drop = &drop;
        if (startDropSingle(score, drop, element) && updateDropSingle(score, drop, pos, modifiers)) {
            accepted = dropSingle(score, drop, pos, modifiers);
        }
        s_drop = nullptr;
    }
    s_changeInstrument.clear();
    if (s_instrumentAsked) {
        out.dialog = "selectinstrument";
    } else if (accepted && !s_paletteRollback && s_finishFretDiagram) {
        finishAddFretboardDiagram(score);
    }
    score->setSelectionChanged(true);
    leve::noteInputSelectionNotify(score);
    leve::checkAndShowError();
    out.click.isRange = score->selection().isRange();
    out.click.changed = true;
    return accepted && !s_paletteRollback;
}

//! Item L10c2: the formatting of the text edited (textFormatOf's codes). NotationInteraction::toggleFontStyle ("Format
//! text": the style the selection has, or the cursor's, with the one asked for switched) and toggleVerticalAlignment
//! (the subscript or superscript, or back to normal when it is that already); and for the font and the size,
//! AbstractInspectorModel::setPropertyValue on the text ("Edit %1", the property unstyled). TextBase::undoChangeProperty
//! applies them to the text selected, or to what the cursor types next.
bool textFormat(Score* score, const std::string& code, const std::string& args)
{
    FontStyle style;
    VerticalAlignment align;
    textFormatOf(code, style, align);
    TextBase* text = toTextBase(s_editData.element);
    if (code == TEXT_FONT || code == TEXT_SIZE) {
        const Pid pid = code == TEXT_FONT ? Pid::FONT_FACE : Pid::FONT_SIZE;
        PropertyValue value;
        if (pid == Pid::FONT_FACE) {
            if (args.empty()) {
                return false;
            }
            value = String::fromUtf8(args.c_str());
        } else {
            char* end = nullptr;
            const double size = std::strtod(args.c_str(), &end);
            //! (the Properties panel's size box: 1 to 99 points, IncrementalPropertyControl in TextSettings.qml)
            if (end == args.c_str() || !(size >= 1.0 && size <= 99.0)) {
                return false;
            }
            value = size;
        }
        PropertyFlags ps = text->propertyFlags(pid);
        if (ps == PropertyFlags::STYLED) {
            ps = PropertyFlags::UNSTYLED;
        }
        score->startCmd(TranslatableString("undoableAction", "Edit %1").arg(propertyUserName(pid)));
        text->undoChangeProperty(pid, value, ps);
        score->endCmd();
    } else if (style != FontStyle::Normal) {
        const int currentStyle = text->getProperty(Pid::FONT_STYLE).toInt();
        score->startCmd(TranslatableString("undoableAction", "Format text"));
        text->undoChangeProperty(Pid::FONT_STYLE, PropertyValue::fromValue(currentStyle ^ static_cast<int>(style)),
                                 PropertyFlags::UNSTYLED);
        score->endCmd();
    } else {
        const int ialign = static_cast<int>(align);
        const int currentAlign = text->getProperty(Pid::TEXT_SCRIPT_ALIGN).toInt();
        score->startCmd(align == VerticalAlignment::AlignSubScript ? TranslatableString("undoableAction", "Toggle subscript")
                        : TranslatableString("undoableAction", "Toggle superscript"));
        text->undoChangeProperty(Pid::TEXT_SCRIPT_ALIGN,
                                 PropertyValue::fromValue(currentAlign == ialign ? static_cast<int>(VerticalAlignment::AlignNormal) : ialign),
                                 PropertyFlags::UNSTYLED);
        score->endCmd();
    }
    leve::noteInputSelectionNotify(score);
    return true;
}

//! The color as "#rrggbb"
std::string colorText(const Color& color)
{
    char text[8];
    std::snprintf(text, sizeof(text), "#%02x%02x%02x", color.red(), color.green(), color.blue());
    return text;
}

//! Item L10c2: the format of the text edited, as the Properties panel's text section shows it (TextSettingsModel's
//! FONT_FACE, FONT_SIZE, FONT_STYLE and TEXT_SCRIPT_ALIGN, TextBase::getProperty: the selected fragments' format, or
//! the cursor's): "style" the FontStyle's bits (-1 when they differ), "family" ("" when they differ), "size" (0 when
//! they differ) and "valign" (0 normal, 1 superscript, 2 subscript, -1 when they differ)
std::string textFormatJson(const TextBase* text)
{
    const int style = text->getProperty(Pid::FONT_STYLE).toInt();
    const String family = text->getProperty(Pid::FONT_FACE).value<String>();
    const double size = text->getProperty(Pid::FONT_SIZE).toReal();
    const int valign = text->getProperty(Pid::TEXT_SCRIPT_ALIGN).toInt();
    std::string familyJson = "\"";
    if (family != TextBase::UNDEFINED_FONT_FAMILY) {
        for (const char c : family.toStdString()) {
            if (c == '"' || c == '\\') {
                familyJson += '\\';
            }
            if (static_cast<unsigned char>(c) >= 0x20) {
                familyJson += c;
            }
        }
    }
    familyJson += "\"";
    char sizeText[32];
    std::snprintf(sizeText, sizeof(sizeText), "%g", size <= 0.0 ? 0.0 : size);
    return "{\"style\": " + std::to_string(style) + ", \"family\": " + familyJson + ", \"size\": " + sizeText + ", \"valign\": "
           + std::to_string(valign) + "}";
}

std::string rectJson(const RectF& r, double scale)
{
    return "[" + std::to_string(r.x() * scale) + ", " + std::to_string(r.y() * scale) + ", " + std::to_string(r.width() * scale)
           + ", " + std::to_string(r.height() * scale) + "]";
}
}

EngravingItem* leve::paletteSourceElement(Score* score, std::istream& in, std::unique_ptr<EngravingItem>& owned)
{
    return paletteElementOf(in, owned, score);
}

bool leve::textEditing(const Score* score)
{
    return score && ::textEditing(score);
}

bool leve::textEditingAllowed(const EngravingItem* element)
{
    return ::textEditingAllowed(element);
}

bool leve::elementHasPopup(const EngravingItem* element)
{
    //! (item L10i12: a sound flag's, and a tie's that can go to two places at least: PartialTiePopupModel::canOpen)
    return element
           && (element->isHarpPedalDiagram() || element->isCapo() || element->isStringTunings() || element->isStaffVisibilityIndicator()
               || element->isSoundFlag() || partialTieCanOpen(element));
}

std::string leve::elementPopupJson(const Score* score)
{
    const EngravingItem* item = score ? popupElement(score) : nullptr;
    const EngravingItem* pageItem = item ? item->findAncestor(ElementType::PAGE) : nullptr;
    if (!pageItem) {
        return "null";
    }
    const Page* page = toPage(pageItem);
    const double scale = muse::draw::DrawData::CANVAS_DPI / DPI;
    const auto yes = [](bool on) { return std::string(on ? "true" : "false"); };
    const RectF box = item->canvasBoundingRect();
    const char* type = item->isCapo()                     ? "capo"
                       : item->isStringTunings()          ? "tunings"
                       : item->isStaffVisibilityIndicator() ? "staves"
                       : item->isSoundFlag()              ? "sound"
                       : popupTie(item)                   ? "tie"
                                                          : "harp";
    std::string json = "{\"type\": \"" + std::string(type)
                       + "\", \"page\": "
                       + std::to_string(page->pageNumber()) + ", \"box\": "
                       + rectJson(RectF(box.x() - page->pos().x(), box.y() - page->pos().y(), box.width(), box.height()), scale);
    if (item->isHarpPedalDiagram()) {
        const HarpPedalDiagram* diagram = toHarpPedalDiagram(item);
        //! HarpPedalPopupModel::staffPos: the top of the harp's first staff and the bottom of its last, in its measure
        std::string staff = "null";
        const Measure* measure = item->findMeasure();
        const std::set<staff_idx_t> staves = item->part() ? item->part()->staveIdxList() : std::set<staff_idx_t>();
        if (measure && measure->system() && !staves.empty()) {
            const StaffLines* top = measure->staffLines(*staves.begin());
            const StaffLines* bottom = measure->staffLines(*staves.rbegin());
            if (top && bottom) {
                const double y = top->canvasBoundingRect().y() - page->pos().y();
                const double height = bottom->canvasBoundingRect().bottom() - top->canvasBoundingRect().y();
                staff = "[" + std::to_string(y * scale) + ", " + std::to_string(height * scale) + "]";
            }
        }
        std::string pedals;
        for (const PedalPosition position : diagram->getPedalState()) {
            pedals += (pedals.empty() ? "" : ", ") + std::to_string(int(position));
        }
        return json + ", \"staff\": " + staff + ", \"pedals\": [" + pedals + "], \"diagram\": " + yes(diagram->isDiagram()) + "}";
    }
    if (item->isSoundFlag()) {
        //! Item L10i12: SoundFlagSettingsModel::initTitle; the presets and the playing techniques are the sound's
        //! (availableSoundPresets), which MS Basic has not (FluidResolver::resolveSoundPresets): none
        return json + ", \"title\": " + popupJsonText(String::fromStdString(leve::playbackSoundFlagTitle(item))) + "}";
    }
    if (const Tie* tie = popupTie(item)) {
        //! Item L10i12: PartialTiePopupModel: the tie's number (the page says it with "partial-tie-closed"), whether it is
        //! up (tieDirection: the popup opens above), dialogPosition (the start note's left, and a spatium past two thirds
        //! of the segment's height, away from the note), and makeMenuItems: each place [id, menuTitle in English, active],
        //! one for each note
        const TieSegment* segment = toTieSegment(item);
        const Note* startNote = tie->startNote();
        const RectF segRect = segment->canvasBoundingRect();
        const double x = startNote ? startNote->canvasBoundingRect().x() : segRect.x();
        const double y = (tie->up() ? segRect.top() + segRect.height() * 2 / 3 : segRect.bottom() - segRect.height() / 3)
                         + tie->spatium() * (tie->up() ? -1 : 1);
        std::string items;
        std::set<const Note*> found;
        if (const TieJumpPointList* list = tie->tieJumpPoints()) {
            for (const TieJumpPoint* jumpPoint : *list) {
                if (found.count(jumpPoint->note())) {
                    continue;
                }
                found.insert(jumpPoint->note());
                items += std::string(items.empty() ? "" : ", ") + "[" + popupJsonText(jumpPoint->id()) + ", "
                         + popupJsonText(jumpPoint->menuTitle().translated()) + ", " + yes(jumpPoint->active()) + "]";
            }
        }
        return json + ", \"tie\": " + popupJsonText(String::fromStdString(popupTieKey(tie))) + ", \"up\": " + yes(tie->up()) + ", \"at\": ["
               + std::to_string((x - page->pos().x()) * scale) + ", " + std::to_string((y - page->pos().y()) * scale) + "], \"items\": ["
               + items + "]}";
    }
    if (item->isStaffVisibilityIndicator()) {
        //! Item L10i11: StaffVisibilityPopupModel: the system's index (0 the first, as the popup's "System %1" shows it), and
        //! EmptyStavesVisibilityModel::reload's rows: each part [name, shown, can be changed, its staves [name, shown, can be
        //! changed]], a part shown when one of its staves is and changeable when one of them is; and canResetAll: a staff
        //! with an override in one of the system's measures
        const System* system = toStaffVisibilityIndicator(item)->system();
        const Score* owner = item->score();
        if (!system || system->staves().size() != owner->nstaves()) {
            return "null";
        }
        std::string parts;
        bool canReset = false;
        staff_idx_t staffIdx = 0;
        for (const Part* part : owner->parts()) {
            std::string staves;
            bool partShown = false;
            bool partChange = false;
            for (const Staff* staff : part->staves()) {
                const bool shown = system->staff(staffIdx)->show();
                const bool change = mu::engraving::rendering::score::SystemLayout::canChangeSysStaffVisibility(system, staffIdx);
                partShown = partShown || shown;
                partChange = partChange || change;
                for (const MeasureBase* mb : system->measures()) {
                    if (mb->isMeasure() && toMeasure(mb)->hideStaffIfEmpty(staffIdx) != AutoOnOff::AUTO) {
                        canReset = true;
                        break;
                    }
                }
                staves += std::string(staves.empty() ? "" : ", ") + "[" + popupJsonText(popupStaffName(staff)) + ", " + yes(shown) + ", "
                          + yes(change) + "]";
                ++staffIdx;
            }
            parts += std::string(parts.empty() ? "" : ", ") + "[" + popupJsonText(popupPartName(part, system)) + ", " + yes(partShown)
                     + ", " + yes(partChange) + ", [" + staves + "]]";
        }
        const std::vector<System*>& systems = owner->systems();
        const size_t index = size_t(std::find(systems.begin(), systems.end(), system) - systems.begin());
        return json + ", \"system\": " + std::to_string(index) + ", \"canResetAll\": " + yes(canReset) + ", \"parts\": [" + parts
               + "]}";
    }
    if (item->isStringTunings()) {
        //! StringTuningsSettingsModel::init: the instrument at its tick (its id, or else its family, finds its presets),
        //! the number of strings (STRINGTUNINGS_STRINGS_COUNT), the preset's name, and each string from the lowest: its
        //! pitch, its flat, and whether it is shown
        const StringTunings* tunings = toStringTunings(item);
        const Instrument* instrument = tunings->part() ? tunings->part()->instrument(tunings->tick()) : nullptr;
        std::string strings;
        const std::vector<instrString>& list = tunings->stringData()->stringList();
        for (size_t i = 0; i < list.size(); ++i) {
            strings += std::string(i ? ", " : "") + "[" + std::to_string(list[i].pitch) + ", " + yes(list[i].useFlat) + ", "
                       + yes(muse::contains(tunings->visibleStrings(), string_idx_t(i))) + "]";
        }
        return json + ", \"instrument\": " + popupJsonText(instrument ? instrument->id() : String()) + ", \"family\": "
               + popupJsonText(instrument ? instrument->family() : String()) + ", \"count\": "
               + std::to_string(tunings->getProperty(Pid::STRINGTUNINGS_STRINGS_COUNT).toInt()) + ", \"preset\": "
               + popupJsonText(tunings->getProperty(Pid::STRINGTUNINGS_PRESET).value<String>()) + ", \"strings\": [" + strings
               + "]}";
    }
    const Capo* capo = toCapo(item);
    const CapoParams& params = capo->params();
    std::string strings;
    for (size_t i = 0; i < capoStrings(capo); ++i) {
        strings += (i ? ", " : "") + yes(!params.ignoredStrings.count(string_idx_t(i)));
    }
    const bool user = !capo->getProperty(Pid::CAPO_GENERATE_TEXT).toBool();
    return json + ", \"on\": " + yes(params.active) + ", \"mode\": " + std::to_string(int(params.transposeMode)) + ", \"fret\": "
           + std::to_string(params.fretPosition) + ", \"strings\": [" + strings + "], \"user\": " + yes(user) + ", \"text\": "
           + popupJsonText(user ? capo->getProperty(Pid::TEXT).value<String>() : String()) + ", \"placement\": "
           + std::to_string(int(capo->placement())) + "}";
}

void leve::editStartText(Score* score, EngravingItem* element, const PointF& pos)
{
    ::startEditText(score, element, pos);
}

void leve::editTextClick(Score* score, const PointF& pos)
{
    if (!leve::textEditing(score)) {
        return;
    }
    TextBase* text = toTextBase(s_editData.element);
    s_editData.modifiers = NoModifier;
    s_editData.startMove = bindCursorPosToText(pos, text);
    text->mousePress(s_editData);
}

void leve::editSelectText(Score* score, bool all)
{
    ::textSelect(score, all ? "all" : "word");
}

EditData* leve::textEditData(const Score* score)
{
    return leve::textEditing(score) ? &s_editData : nullptr;
}

bool leve::paletteDropPaint(Score* score, const std::string& source, const PointF& pos, int keys, double pixel,
                            muse::draw::Painter& painter, RectF& area)
{
    area = RectF();
    std::istringstream in(source);
    std::unique_ptr<EngravingItem> owned;
    EngravingItem* element = score ? paletteElementOf(in, owned, score) : nullptr;
    if (!element) {
        return false;
    }
    ElementDrop drop;
    s_drop = &drop;
    const bool accepted = startDropSingle(score, drop, element) && updateDropSingle(score, drop, pos, paletteKeys(keys));
    s_drop = nullptr;

    //! NotationInteraction::drawDrop: the drop rectangle in dropRectColor (the selection's color, alpha 80)
    if (drop.dropRect.isValid()) {
        Color color = score->shadowNote()->configuration()->selectionColor();
        color.setAlpha(80);
        painter.fillRect(drop.dropRect, muse::draw::Brush(color));
        area = area.united(drop.dropRect);
    }
    //! The drop target, drawn by the score in the highlight color while it is one (curColor's DROP_TARGET): drawn over it
    //! here (a measure draws nothing of its own)
    if (drop.dropTarget && drop.dropTarget->dropTarget() && !drop.dropTarget->isMeasure()) {
        rendering::PaintOptions opt;
        opt.isPrinting = false;
        painter.save();
        painter.translate(drop.dropTarget->canvasPos() - drop.dropTarget->pagePos());
        score->renderer()->paintItem(painter, drop.dropTarget, opt);
        painter.restore();
        area = area.united(drop.dropTarget->canvasBoundingRect());
    }
    //! NotationInteraction::drawAnchorLines: dotted, 2 pixels wide, a dot of 4 pixels at each end, in formattingColor
    if (!drop.anchorLines.empty()) {
        const Color color = score->shadowNote()->configuration()->formattingColor();
        const double d = 4.0 * pixel;
        for (const LineF& anchor : drop.anchorLines) {
            painter.setPen(muse::draw::Pen(color, 2.0 * pixel, muse::draw::PenStyle::DotLine));
            painter.drawLine(anchor);
            painter.setBrush(muse::draw::Brush(color));
            painter.setNoPen();
            RectF rect(-d, -d, 2 * d, 2 * d);
            rect.moveCenter(anchor.p1());
            painter.drawEllipse(rect);
            area = area.united(rect);
            rect.moveCenter(anchor.p2());
            painter.drawEllipse(rect);
            area = area.united(rect);
        }
    }
    return accepted;
}

std::string leve::editTextJson(Score* score)
{
    if (!leve::textEditing(score)) {
        return "null";
    }
    const TextBase* text = toTextBase(s_editData.element);
    const EngravingItem* pageItem = text->findAncestor(ElementType::PAGE);
    const std::vector<Page*>& pages = score->pages();
    const auto found = pageItem ? std::find(pages.begin(), pages.end(), pageItem) : pages.end();
    const TextEditData* ted = static_cast<const TextEditData*>(s_editData.getData(text).get());
    const TextBase::LayoutData* ldata = text->ldata();
    if (found == pages.end() || !ted || !ldata) {
        return "null";
    }
    const double scale = muse::draw::DrawData::CANVAS_DPI / DPI;
    const PointF pos = text->canvasPos() - pageItem->pos();
    //! EditModeRenderer::drawTextBase: the selection's rectangles, or the cursor; and the frame, a spatium around
    const TextCursor* cursor = ted->cursor();
    std::string selection;
    if (cursor->hasSelection()) {
        size_t r1 = cursor->selectLine();
        size_t r2 = cursor->row();
        size_t c1 = cursor->selectColumn();
        size_t c2 = cursor->column();
        TextBase::sort(r1, c1, r2, c2);
        size_t row = 0;
        for (const TextBlock& t : ldata->blocks) {
            if (row >= r1 && row <= r2) {
                RectF br;
                if (row == r1 && r1 == r2) {
                    br = t.boundingRect(static_cast<int>(c1), static_cast<int>(c2), text);
                } else if (row == r1) {
                    br = t.boundingRect(static_cast<int>(c1), static_cast<int>(t.columns()), text);
                } else if (row == r2) {
                    br = t.boundingRect(0, static_cast<int>(c2), text);
                } else {
                    br = t.boundingRect();
                }
                br.translate(pos.x(), pos.y() + t.y());
                selection += (selection.empty() ? "" : ", ") + rectJson(br, scale);
            }
            ++row;
        }
    }
    const std::string cursorRect = cursor->hasSelection() ? std::string("null") : rectJson(cursor->cursorRect().translated(pos), scale);
    const double m = text->spatium();
    const RectF box = text->canvasBoundingRect().translated(-pageItem->pos());
    rendering::PaintOptions opt;
    opt.isPrinting = false;
    return "{\"page\": " + std::to_string(found - pages.begin()) + ", \"box\": " + rectJson(box, scale) + ", \"frame\": "
           + rectJson(box.adjusted(-m, -m, m, m), scale) + ", \"cursor\": " + cursorRect + ", \"selection\": [" + selection
           + "], \"color\": \"" + colorText(text->curColor(opt)) + "\", \"selectionColor\": \""
           + colorText(text->configuration()->selectionColor()) + "\", \"frameColor\": \""
           + colorText(text->configuration()->frameColor()) + "\", \"harmony\": " + (text->isHarmony() ? "true" : "false")
           + ", \"figuredBass\": " + (text->isFiguredBass() ? "true" : "false") + ", \"lyrics\": " + (text->isLyrics() ? "true" : "false")
           //! (item L10c3: a fingering or a sticking, whose Space goes to the next one: Fingering and
           //! Sticking::isEditAllowed; its Left and Right at the edges are the engine's, nearTextEdge)
           + ", \"near\": " + (nearText(text) ? "true" : "false") + ", \"format\": " + textFormatJson(text) + "}";
}

namespace {
//! Item L10h: NotationInteraction::toggleSnapToPrevious (the hairpins' SNAP_BEFORE) and toggleSnapToNext (their
//! SNAP_AFTER and the gradual tempo changes'): on when any of them is off, in "Toggle snap to previous" or "next"
void toggleSnap(Score* score, bool next)
{
    bool newSnapValue = false;
    std::vector<Hairpin*> hairpins;
    std::vector<GradualTempoChange*> tempoChanges;
    for (EngravingItem* e : score->selection().elements()) {
        if (e->isHairpinSegment()) {
            Hairpin* h = toHairpinSegment(e)->hairpin();
            if (!(next ? h->snapToItemAfter() : h->snapToItemBefore())) {
                newSnapValue = true;
            }
            if (std::find(hairpins.begin(), hairpins.end(), h) == hairpins.end()) {
                hairpins.push_back(h);
            }
        }
        if (next && e->isGradualTempoChangeSegment()) {
            GradualTempoChange* gtc = toGradualTempoChangeSegment(e)->tempoChange();
            if (!gtc->snapToItemAfter()) {
                newSnapValue = true;
            }
            if (std::find(tempoChanges.begin(), tempoChanges.end(), gtc) == tempoChanges.end()) {
                tempoChanges.push_back(gtc);
            }
        }
    }
    if (hairpins.empty() && tempoChanges.empty()) {
        return;
    }
    const Pid pid = next ? Pid::SNAP_AFTER : Pid::SNAP_BEFORE;
    execute(score, next ? "Toggle snap to next" : "Toggle snap to previous", [&]() {
        for (Hairpin* h : hairpins) {
            if ((next ? h->snapToItemAfter() : h->snapToItemBefore()) != newSnapValue) {
                h->undoChangeProperty(pid, PropertyValue(newSnapValue));
            }
        }
        for (GradualTempoChange* gtc : tempoChanges) {
            if (gtc->snapToItemAfter() != newSnapValue) {
                gtc->undoChangeProperty(pid, PropertyValue(newSnapValue));
            }
        }
    });
}

const char PROJECT_PROPERTIES[] = "project-properties";

//! Item L10o: File > Project properties (ProjectActionsController::openProjectProperties): without args, the dialog
//! (the page asks dialogJson for the tags); with them, its OK (ProjectPropertiesModel::saveProperties and
//! NotationProject::setMetaInfo, undoable): every tag the score is to have, setMetaInfo's map, one per line,
//! "name=value", where "\\n" is a line break, "\\\\" a backslash and, in the name, "\\=" an equals sign; the score's
//! tags become those (ChangeMetaTags), in one undo, "Edit project properties". The page sends them only when the dialog
//! changed the project's information (setMetaInfo's meta == metaInfo()).
bool projectProperties(Score* score, const std::string& args, leve::ActionOut& out)
{
    if (args.empty()) {
        out.dialog = PROJECT_PROPERTIES;
        return true;
    }
    std::map<String, String> tags;
    std::istringstream lines(args);
    for (std::string line; std::getline(lines, line);) {
        std::string name;
        std::string value;
        bool inName = true;
        for (size_t k = 0; k < line.size(); ++k) {
            char c = line[k];
            if (c == '=' && inName) {
                inName = false;
                continue;
            }
            if (c == '\\' && k + 1 < line.size()) {
                ++k;
                c = line[k] == 'n' ? '\n' : line[k];
            }
            (inName ? name : value) += c;
        }
        if (!inName) {
            tags[String::fromUtf8(name.c_str())] = String::fromUtf8(value.c_str());
        }
    }
    MasterScore* master = score->masterScore();
    execute(master, "Edit project properties", [&]() { master->undo(new ChangeMetaTags(master, tags)); });
    return true;
}
}

bool leve::actionKnown(const std::string& code)
{
    Pad pad;
    AccidentalType type;
    return code == UNDO || code == REDO || code == NOTE_INPUT || l9r2Action(code) || code == CANCEL || code == DELETE_SELECTION
           || sidewaysOf(code) || code == REST || padOf(code, pad) || noteOf(code) >= 0 || accidentalOf(code, type) || pitchOf(code) >= 0
           || voiceOf(code) >= 0 || tieSlurOrDurationOf(code) || tupletOf(code) > 0 || code == COPY || code == CUT || code == PASTE
           || code == PUT_NOTE || code == REMOVE_NOTE || code == CUSTOM_TUPLET
           || code == TUPLET_DIALOG || l9rAction(code) || l9r3Action(code) || l9r4Action(code) || l9r5Action(code)
           || code == EDIT_STRINGS || code == EDIT_KEY || code == EDIT_GRIP || code == EDIT_DRAG || code == PERCUSSION_DRUMSET
           || code == DRUM_NOTE || code == DRUM_APPLY || code == MIDI_INPUT || code == MIDI_REALTIME_ADVANCE || l10bAction(code)
           || l10cAction(code) || l10fAction(code) || textMoveCode(code) || code == PALETTE_APPLY || code == PALETTE_DROP || cellActionOf(code).family != CellFamily::NONE
           || l10hAction(code) || lineAction(code) || lyricsActionCode(code) || code == COPY_LYRICS || code == PROJECT_PROPERTIES
           || leve::pluginAction(code);
}

const std::vector<std::pair<Note*, int> >& leve::midiNotesEntered()
{
    return s_midiNotes;
}

bool leve::actionMayEdit(const std::string& code)
{
    Pad pad;
    AccidentalType type;
    return code == DELETE_SELECTION || sidewaysOf(code) || code == REST || padOf(code, pad) || noteOf(code) >= 0 || accidentalOf(code, type)
           || pitchOf(code) >= 0 || voiceOf(code) >= 0 || tieSlurOrDurationOf(code) || tupletOf(code) > 0 || code == CUT
           || code == PASTE || code == PUT_NOTE || code == REMOVE_NOTE || code == CUSTOM_TUPLET || l9rAction(code)
           || code == REALTIME_ADVANCE || l9r3Action(code) || l9r4Action(code) || l9r5Action(code) || code == EDIT_STRINGS
           || code == EDIT_KEY || code == EDIT_DRAG || code == PERCUSSION_DRUMSET || code == DRUM_APPLY || code == MIDI_INPUT
           || code == MIDI_REALTIME_ADVANCE || l10bAction(code) || l10cMayEdit(code) || l10fAction(code) || textMoveCode(code) || code == PALETTE_APPLY || code == PALETTE_DROP
           || cellActionOf(code).family != CellFamily::NONE || l10hAction(code) || lineAction(code) || lyricsActionCode(code)
           || code == PROJECT_PROPERTIES || leve::pluginAction(code);
}

bool leve::actionEnabled(Score* score, const std::string& code)
{
    if (!score || !actionKnown(code)) {
        return false;
    }
    const UndoStack* stack = score->undoStack();
    if (code == UNDO) {
        return stack && stack->canUndo();
    }
    if (code == REDO) {
        return stack && stack->canRedo();
    }

    if (code == PROJECT_PROPERTIES) {
        //! Item L10o: File > Project properties is on with any score (UiCtxAny), also one without parts
        return true;
    }

    // Actions other than undo and redo can only be handled when the current
    // notation contains at least one part.
    if (score->masterScore()->parts().empty()) {
        return false;
    }

    //! (item L9r3: flip-horizontally, move-up and move-down too)
    const NoteTool tool = noteToolOf(code);
    if (code == DELETE_SELECTION || code == COPY || code == CUT || code == FLIP || code == SWAP || tool == NoteTool::FLIP_HORIZONTALLY
        || tool == NoteTool::MOVE_UP || tool == NoteTool::MOVE_DOWN) {
        //! hasSelection
        return !score->selection().isNone();
    }
    if (noteOf(code) >= 0) {
        //! noteInputActionAllowed: not on a tablature (isTablatureStaff)
        return score->inputState().staffGroup() != StaffGroup::TAB;
    }
    if (tablatureAction(code)) {
        //! Item L9r5: isTablatureStaff
        return score->inputState().staffGroup() == StaffGroup::TAB;
    }
    if (tupletOf(code) > 0 || code == CUSTOM_TUPLET || code == TUPLET_DIALOG) {
        //! noteOrRestSelected
        return noteInputNoteOrRestSelected(score);
    }
    if (code == REALTIME_ADVANCE || code == MIDI_REALTIME_ADVANCE) {
        //! Item L9r2: isNoteInputMode
        return noteInputMode(score);
    }
    if (textEditCode(code) || textFormatCode(code)) {
        //! Item L10c: while a text is edited (item L10c2: the formatting too, isEditingText)
        return ::textEditing(score);
    }
    if (textMoveCode(code)) {
        //! Item L10f: while a chord symbol or a figured bass is edited
        return textMoves(score, textMoveOf(code));
    }
    if (lyricsActionCode(code)) {
        //! Item L10e: isEditingLyrics
        return editingLyrics(score);
    }
    if (code == ADD_DYNAMIC || hairpinAction(code)) {
        //! noteOrRestSelected (item L10d: the hairpins' too)
        return noteInputNoteOrRestSelected(score);
    }
    if (code == DYNAMIC_POPUP) {
        //! Item L10c5: the popup is there while a dynamic is selected alone (or edited)
        return popupDynamic(score) != nullptr;
    }
    if (code == ELEMENT_POPUP) {
        //! Item L10i8: while the popup's element is selected alone
        return popupElement(score) != nullptr;
    }
    if (code == PARTIAL_TIE_CLOSED) {
        //! Item L10i12: whatever is selected then (the popup closes when another element is)
        return true;
    }
    if (code == EDIT_KEY || code == EDIT_GRIP || code == EDIT_DRAG) {
        //! Item L9r12: while an element is edited
        return editing(score);
    }
    if (code == TOGGLE_VISIBLE) {
        //! Item L10h: isToggleVisibleAllowed, not while a text is edited
        return !::textEditing(score);
    }
    if (breakAction(code)) {
        //! Item L10k: toggleLayoutBreakAvailable
        return !score->selection().isNone() && !::textEditing(score);
    }
    if (code == RESET_SHAPES) {
        //! Item L10k: hasSelection
        return !score->selection().isNone();
    }
    if (code == EDIT_STRINGS) {
        //! Item L9r11: the desktop's action is on with a score open (CTX_NOTATION_OPENED) and its dialog changes the
        //! instrument of a string tunings selected (EditStringData::initStringsData): the page's dialog asks for one
        return editStringsInstrument(score) != nullptr;
    }
    if (code == PERCUSSION_DRUMSET) {
        //! Item L9r17: the panel is enabled (PercussionPanelModel::enabled: a drumset) and its instrument has one
        //! Item L10i9: or Customize kit's instrument, which may not be the note input's (a range on more staves than the
        //! drumset's, right-clicked on its staff)
        const Instrument* inst = percussionInstrument(score, nullptr);
        return (score->inputState().drumset() && inst && inst->drumset()) || leve::kitInstrument(score, nullptr);
    }
    if (code == DRUM_NOTE || code == DRUM_APPLY) {
        //! Item L9r22: in note input, with the input's drumset (the popup and the legacy panel are there only then)
        return noteInputMode(score) && score->inputState().drumset();
    }
    //! note-input and the methods (startNoteInputAllowed; item L9r2: toggle-insert-mode, isNotEditingElement), cancel, the pads, the accidentals, the rest, the
    //! voices, the tie, the slur, the duration doubled and halved and the paste (isNotationPage) and the arrows
    //! (isNotEditingOrHasPopup): no element is being edited in the app
    return true;
}

bool leve::action(Score* score, const std::string& code, const std::string& args, ActionOut& out)
{
    if (!score || code == UNDO || code == REDO || !actionEnabled(score, code)) {
        return false;
    }
    if (!leve::styleAction(code)) {
        //! Item L10j: the Style dialog's preview does not outlive the dialog
        leve::stylePreviewEnd(score);
    }

    //! Item L10c: while a text is edited, Esc ends its editing (resetState: endEditElement, the text left selected), and
    //! copy, cut, paste and delete are the text's (copySelection, cutSelection, pasteSelection and deleteSelection on
    //! the text edited); the view's events on it are its own. Any other action ends the editing first (the desktop sends
    //! the text the keys it takes, and the others go to the shortcuts with the text still edited: here, as the menus'
    //! actions do through the score's, the editing ends, a decision of item L10c).
    if (::textEditing(score)) {
        if (code == CANCEL) {
            endEditText(score);
            return true;
        }
        if (code == COPY || code == CUT) {
            copyText(out);
            if (code == CUT) {
                deleteText(score);
            }
            return true;
        }
        if (code == PASTE) {
            pasteText(score, args, out);
            return true;
        }
        if (code == DELETE_SELECTION) {
            deleteText(score);
            return true;
        }
        if (code == TEXT_KEY) {
            //! (item L10c3: Left and Right at a fingering's or sticking's edge, which it does not take)
            if (const int edge = nearTextEdge(score, args)) {
                if (edge != 2) {
                    navigateText(score, textMoveOf(edge < 0 ? "prev-text-element" : "next-text-element"), out);
                }
                return true;
            }
            //! (item L10e2: a key whose shortcut the text edited's is, typed before the page knew its kind)
            std::string shortcut;
            if (textKeyShortcut(score, args, shortcut)) {
                if (const TextMove move = textMoveOf(shortcut); textMoves(score, move)) {
                    navigateText(score, move, out, shortcut != "next-word");
                } else if (lyricsActionCode(shortcut) && editingLyrics(score)) {
                    lyricsAction(score, shortcut, out);
                }
                return true;
            }
            return textKey(score, args);
        }
        if (code == TEXT_INPUT || code == TEXT_PREEDIT) {
            const String typed = String::fromUtf8(args.c_str());
            textInputMethod(score, code == TEXT_INPUT ? typed : String(), code == TEXT_PREEDIT ? typed : String());
            return true;
        }
        if (code == TEXT_CLICK) {
            return textClick(score, args);
        }
        if (code == TEXT_SELECT) {
            return textSelect(score, args);
        }
        if (textFormatCode(code)) {
            return textFormat(score, code, args);
        }
        if (const TextMove move = textMoveOf(code); textMoves(score, move)) {
            //! Item L10f (item L10e: a lyric's next-word is not moveOnly)
            navigateText(score, move, out, code != "next-word");
            return true;
        }
        if (lyricsActionCode(code) && editingLyrics(score)) {
            //! Item L10e
            lyricsAction(score, code, out);
            return true;
        }
        if (code == TEXT_INSERT) {
            return textInsert(score, args);
        }
        if (leve::inspectorAction(code) && args.compare(0, 5, "text/") == 0) {
            //! Item L10h3: the Properties panel's Text section: on the text edited, which stays so
            return leve::inspectorDo(score, code, args);
        }
        if (code == PALETTE_APPLY) {
            //! Item L10g: with a text edited, applyDropPaletteElement drops on it with the editing's EditData, and only a
            //! symbol is taken (TextBase::acceptDrop): the editing goes on either way
            return paletteApplyToText(score, args);
        }
        if (code == DYNAMIC_POPUP) {
            //! Item L10c5: the popup's buttons on the dynamic edited (they end its editing themselves)
            out.click.changed = true;
            return dynamicPopup(score, args);
        }
        //! (item L10g7: a cell dropped on the score leaves the editing on, as the desktop's drag and drop: the editing
        //! ends when the drop selects what it added, selectAndStartEditIfNeeded, inside the drop's command)
        if (code != EDIT_ELEMENT && code != EDIT_TEXT && code != PALETTE_DROP) {
            endEditText(score);
        }
    }
    {
        TextStyleType textStyle = TextStyleType::DEFAULT;
        if (textStyleOf(code, textStyle)) {
            out.click.wasRange = score->selection().isRange();
            //! (item L10c3: the instrument of an instrument change, once the page asked for it: "<template id>")
            std::istringstream in(args);
            s_changeInstrument.clear();
            in >> s_changeInstrument;
            s_instrumentAsked = false;
            addText(score, textStyle, out);
            s_changeInstrument.clear();
            if (s_instrumentAsked) {
                out.dialog = "selectinstrument";
            }
            out.click.isRange = score->selection().isRange();
            out.click.changed = true;
            return true;
        }
        if (code == FIGURED_BASS) {
            out.click.wasRange = score->selection().isRange();
            addFiguredBass(score, out);
            out.click.isRange = score->selection().isRange();
            out.click.changed = true;
            return true;
        }
        if (code == ADD_DYNAMIC) {
            out.click.wasRange = score->selection().isRange();
            addDynamic(score, out);
            out.click.isRange = score->selection().isRange();
            out.click.changed = true;
            return true;
        }
        if (code == DYNAMIC_POPUP) {
            out.click.wasRange = out.click.isRange = false;
            out.click.changed = true;
            return dynamicPopup(score, args);
        }
        if (code == ELEMENT_POPUP) {
            //! Item L10i8 (the Properties panel shows the change: "changed", as for the dynamics' popup)
            out.click.wasRange = out.click.isRange = false;
            out.click.changed = true;
            return elementPopup(score, args);
        }
        if (code == PARTIAL_TIE_CLOSED) {
            out.click.wasRange = score->selection().isRange();
            const bool removed = partialTieClosed(score, args);
            out.click.isRange = score->selection().isRange();
            out.click.changed = removed;
            return removed;
        }
        if (code == EDIT_ELEMENT || code == EDIT_TEXT) {
            out.click.wasRange = out.click.isRange = score->selection().isRange();
            out.click.changed = true;
            return startEditSelected(score, args, code == EDIT_ELEMENT);
        }
        if (code == COPY_LYRICS) {
            //! Item L10e: NotationInteraction::copyLyrics, the clipboard's text (QClipboard::setText)
            out.systemTextSet = true;
            out.systemText = score->extractLyrics().toStdString();
            return true;
        }
    }

    //! NotationActionController::move(MoveDirection::Left and Right): the selection's (item L5j2), but on a text
    //! selected (item L9r6: selectedElement->isTextBase(), interaction->nudge). (The playback's beats while it plays and
    //! the text's navigation while it is edited are the page's.)
    const EngravingItem* selected = score->selection().element();
    const bool nudgeSideways = sidewaysOf(code) && selected && selected->isTextBase();
    //! Item L9r12: on an element whose grip is edited, NotationInteraction::nudgeAnchors
    const bool nudgeGripSideways = sidewaysOf(code) && !nudgeSideways && selected && selected->hasGrips() && editGripStarted(score);
    if (sidewaysOf(code) && !nudgeSideways && !nudgeGripSideways) {
        return selectionAction(score, code, out.click);
    }

    SelectionClick& click = out.click;
    click.wasRange = score->selection().isRange();
    const Before before(score->selection());

    Pad pad = Pad::NOTE4;
    AccidentalType accidental = AccidentalType::NONE;
    bool chord = false;
    bool insert = false;
    const int note = noteOf(code, &chord, &insert);
    const int pitch = pitchOf(code);
    const int voice = voiceOf(code);
    const int tuplet = tupletOf(code);
    const int interval = intervalOf(code);
    SymId articulation = SymId::noSym;
    NoteEntryMethod method = NoteEntryMethod::UNKNOWN;
    const NoteTool tool = noteToolOf(code);
    const int fret = fretOf(code);
    BoxAction box;
    bool done = true;
    if (nudgeSideways) {
        //! Item L9r6: nudge, then seekAndPlaySelectedElement(playChord false)
        const bool quickly = code == MOVE_LEFT_QUICKLY || code == MOVE_RIGHT_QUICKLY;
        nudgeElement(score, code == MOVE_LEFT || code == MOVE_LEFT_QUICKLY ? 'l' : 'r', quickly);
        seekAndPlaySelectedElement(score, out);
    } else if (nudgeGripSideways) {
        //! Item L9r12: nudgeAnchors, then seekAndPlaySelectedElement(playChord false)
        nudgeAnchors(score, code == MOVE_LEFT || code == MOVE_LEFT_QUICKLY ? 'l' : 'r');
        seekAndPlaySelectedElement(score, out);
    } else if (boxActionOf(code, box)) {
        //! Item L10b: Add > Measures and Frames (NotationActionController::addBoxes; addMeasures: the count in `args`, or
        //! the dialog that asks for it)
        if (!box.ask) {
            addBoxes(score, box, 1, out);
        } else if (args.empty()) {
            out.dialog = "selectmeasurescount";
        } else {
            const int count = std::atoi(args.c_str());
            done = count >= 1;
            if (done) {
                addBoxes(score, box, count, out);
            }
        }
    } else if (code == SPLIT_MEASURE || code == JOIN_MEASURES || code == TIME_DELETE || code == DEL_EMPTY_MEASURES) {
        //! Item L10b: the interaction's, then registerAction's seekSelectedElement (PlayMode::NoPlay)
        if (code == SPLIT_MEASURE) {
            splitSelectedMeasure(score);
        } else if (code == JOIN_MEASURES) {
            joinSelectedMeasures(score);
        } else if (code == TIME_DELETE) {
            //! NotationInteraction::removeSelectedRange
            if (!score->selection().isNone()) {
                execute(score, "Delete range", [&]() { score->cmdTimeDelete(); });
            }
        } else {
            //! NotationInteraction::removeEmptyTrailingMeasures
            execute(score, "Remove empty trailing measures", [&]() { score->cmdRemoveEmptyTrailingMeasures(); });
        }
        seekAndPlaySelectedElement(score, out, false);
    } else if (code == DOUBLE_MEASURES) {
        done = doubleMeasures(score, args);
    } else if (code == ADD_FRETBOARD_DIAGRAM) {
        addFretboardDiagram(score, out);
    } else if (code == PROJECT_PROPERTIES) {
        //! Item L10o
        done = projectProperties(score, args, out);
    } else if (code == REALIZE_CHORD_SYMBOLS) {
        if (args.empty()) {
            out.dialog = code;
        } else {
            done = realizeChordSymbols(score, args);
        }
    } else if (code == ADD_IMAGE) {
        done = addImage(score, args, out);
    } else if (tool != NoteTool::NONE) {
        //! Item L9r3
        noteTool(score, tool, out);
    } else if (fret >= 0) {
        //! Item L9r5: the frets
        addFret(score, fret, out);
    } else if (code == STRING_ABOVE || code == STRING_BELOW) {
        //! Item L9r5: NotationActionController::move(MoveDirection::Up or Down, false)
        done = movePitch(score, code == STRING_ABOVE, false, out);
    } else if (tabPadOf(code, pad)) {
        //! Item L9r5: registerTabPadNoteAction's padNote
        padNote(score, pad, out);
    } else if (code == REST_TAB) {
        //! Item L9r5: NotationInteraction::putRestToSelection
        putRestToSelection(score, out);
    } else if (code == NOTE_ACTION) {
        //! Item L9r5: the percussion's keys
        done = handleDrumNoteAction(score, args, out);
    } else if (code == TOGGLE_VISIBLE) {
        //! Item L10h: NotationInteraction::toggleVisible
        execute(score, "Toggle visible", [&]() { score->cmdToggleVisible(); });
    } else if (code == SET_VISIBLE || code == UNSET_VISIBLE) {
        //! Item L10h: Interaction::execute with Score::cmdSetVisible and cmdUnsetVisible
        execute(score, code == SET_VISIBLE ? "Make element(s) visible" : "Make element(s) invisible", [&]() {
            if (code == SET_VISIBLE) {
                score->cmdSetVisible();
            } else {
                score->cmdUnsetVisible();
            }
        });
    } else if (code == TOGGLE_AUTOPLACE || code == AUTOPLACE_ENABLED) {
        //! Item L10h: NotationInteraction::toggleAutoplace
        execute(score, "Toggle automatic placement", [&]() { score->cmdToggleAutoplace(code == AUTOPLACE_ENABLED); });
    } else if (code == SNAP_TO_PREVIOUS || code == SNAP_TO_NEXT) {
        //! Item L10h
        toggleSnap(score, code == SNAP_TO_NEXT);
    } else if (leve::pluginAction(code)) {
        //! Item L10q: a plugin run (its script, in the page's worker)
        done = leve::pluginRun(score, args, out);
    } else if (leve::inspectorAction(code)) {
        //! Item L10h: the Properties panel
        done = leve::inspectorDo(score, code, args);
    } else if (leve::dialogAction(code)) {
        //! Item L10h5: the properties dialogs
        done = leve::dialogDo(score, code, args, out.dialog, out.error);
    } else if (leve::styleAction(code)) {
        //! Item L10j: the style of the score (item L10k: and Page settings)
        done = leve::styleDo(score, code, args, out.dialog, out.error);
    } else if (l10kAction(code)) {
        //! Item L10k: the breaks, the system locks and Format's layout
        done = layoutAction(score, code, args, out);
    } else if (l10lAction(code)) {
        //! Item L10l: Tools
        done = toolsAction(score, code, args, out);
    } else if (l10mAction(code)) {
        //! Item L10m: View > Show and Concert pitch
        done = viewAction(score, code, out);
    } else if (code == EDIT_STRINGS) {
        //! Item L9r11: Edit strings' OK
        done = editStrings(score, args, out);
    } else if (code == PERCUSSION_DRUMSET) {
        //! Item L9r17: the Percussion panel's Layout menu, Edit layout and each pad's menu
        done = percussionDrumset(score, args);
    } else if (code == DRUM_NOTE) {
        //! Item L9r22: the shadow note's popup and the legacy panel
        done = drumNote(score, args);
    } else if (code == DRUM_APPLY) {
        //! Item L9r23: a drum of the legacy panel double-clicked
        done = drumApply(score, args, out);
    } else if (code == PALETTE_APPLY) {
        //! Item L10g
        done = paletteApply(score, args, out);
    } else if (code == PALETTE_DROP) {
        //! Item L10g4
        done = paletteDrop(score, args, out);
    } else if (code == NOTE_INPUT) {
        toggleNoteInput(score, out);
    } else if (methodOf(code, method)) {
        //! NotationActionController::toggleNoteInputMethod (item L9r2: each method)
        toggleNoteInputMethod(score, method, out);
    } else if (code == TOGGLE_INSERT_MODE) {
        //! Item L9r2: NotationActionController::toggleNoteInputInsert
        toggleNoteInputMethod(score,
                              score->inputState().usingNoteEntryMethod(NoteEntryMethod::TIMEWISE) ? NoteEntryMethod::BY_NOTE_NAME
                              : NoteEntryMethod::TIMEWISE, out);
    } else if (code == REALTIME_ADVANCE) {
        //! Item L9r2: NotationMidiInput::onRealtimeAdvance. By the pedal, doRealtimeAdvance: item L9r8, the metronome's
        //! click at the input's tick before the advance (playMetronome; enableMetronome and disableMetronome 500 ms
        //! later: the page's); by the metronome it starts and stops the clock that advances (item L5r2); in the other
        //! methods nothing
        //! (item L5r2: args "0" for the MIDI input's sounding pitch, Playback > MIDI input pitch)
        if (score->inputState().usingNoteEntryMethod(NoteEntryMethod::REALTIME_MANUAL)) {
            out.metronomeTick = score->inputState().tick().ticks();
            leve::noteInputRealtimeAdvance(score, args != "0");
        }
    } else if (code == MIDI_INPUT) {
        done = midiInput(score, args, out);
    } else if (code == MIDI_REALTIME_ADVANCE) {
        done = midiRealtimeAdvance(score, args, out);
    } else if (code == CANCEL) {
        //! NotationActionController::resetState (what plays stops: the page's). Item L9r12: a grip edited ends its
        //! editing, the element left selected; an element edited without a grip ends it, and the selection goes
        if (noteInputMode(score)) {
            toggleNoteInput(score, out);
        } else if (editGripStarted(score)) {
            editEnd(score);
        } else {
            editEnd(score);
            if (!score->selection().isNone()) {
                selectionClear(score);
            }
        }
    } else if (code == EDIT_KEY) {
        //! Item L9r12: a key while an element is edited (NotationViewInputController::keyPressEvent: editElement)
        done = editKey(score, args);
    } else if (code == EDIT_GRIP || code == EDIT_DRAG) {
        //! Item L9r12: a press on a grip, and its drag
        bool dragged = false;
        done = editDrag(score, args, &dragged);
        if (done && dragged) {
            //! Item L10c5: a hairpin's start or end grip dragged opens the dynamic popup there (mouseReleaseEvent)
            toggleHairpinDynamic(score);
        }
    } else if (padOf(code, pad)) {
        padNote(score, pad, out);
    } else if (note >= 0) {
        handleNoteAction(score, note, chord, out, insert);
    } else if (code == DELETE_SELECTION) {
        //! NotationInteraction::deleteSelection
        noteInputDeleteSelection(score);
    } else if (accidentalOf(code, accidental)) {
        toggleAccidental(score, accidental, out);
    } else if (code == REST) {
        putRestToSelection(score, out);
    } else if (pitch >= 0) {
        done = movePitch(score, pitch % 2 == 0, pitch >= 2, out);
    } else if (voice >= 0) {
        changeVoice(score, static_cast<voice_idx_t>(voice), out);
    } else if (code == TIE) {
        addTie(score, out);
    } else if (code == SLUR) {
        addSlur(score);
    } else if (lineAction(code)) {
        //! Item L10d
        addLine(score, code, out);
    } else if (code == DOUBLE_DURATION || code == HALF_DURATION) {
        doubleNoteInputDuration(score, code == HALF_DURATION);
    } else if (tuplet > 0) {
        putTuplet(score, tuplet, out);
    } else if (code == CUSTOM_TUPLET) {
        done = customTuplet(score, args, out);
    } else if (code == TUPLET_DIALOG) {
        //! NotationActionController::openTupletOtherDialog: the page opens the dialog, which starts from the style's
        //! number and bracket (TupletDialog::defaultToStyleSettings)
        out.dialog = "othertupletdialog " + std::to_string(score->style().styleV(Sid::tupletNumberType).toInt()) + " "
                     + std::to_string(score->style().styleV(Sid::tupletBracketType).toInt());
    } else if (code == COPY) {
        copySelection(score, out);
    } else if (code == CUT) {
        //! NotationActionController::cutSelection
        copySelection(score, out);
        noteInputDeleteSelection(score);
    } else if (code == PASTE) {
        //! NotationActionController::pasteSelection(PastingType::Default)
        pasteSelection(score, args, out);
    } else if (code == PASTE_HALF || code == PASTE_DOUBLE || code == PASTE_SPECIAL) {
        //! Item L9r4: NotationActionController::pasteSelection(PastingType::Half, Double and Special)
        pasteSelection(score, args, out, pastingScale(score, code));
    } else if (code == SWAP) {
        swapSelection(score, args, out);
    } else if (interval != 0) {
        addIntervalToSelectedNotes(score, interval, out);
    } else if (articulationOf(code, articulation)) {
        toggleArticulation(score, articulation, out);
    } else if (code == FLIP) {
        //! NotationInteraction::flipSelection ("Flip direction"), then seekSelectedElement (PlayMode::NoPlay)
        execute(score, "Flip direction", [&]() { score->cmdFlip(); });
        seekAndPlaySelectedElement(score, out, false);
    } else if (code == ENH_BOTH || code == ENH_CURRENT) {
        //! NotationInteraction::changeEnharmonicSpelling ("Change enharmonic spelling"), then seekSelectedElement
        execute(score, "Change enharmonic spelling", [&]() { score->changeEnharmonicSpelling(code == ENH_BOTH); });
        seekAndPlaySelectedElement(score, out, false);
    } else if (code == REPEAT_SELECTION) {
        repeatSelection(score, out);
    } else if (const CellAction cell = cellActionOf(code); cell.family != CellFamily::NONE) {
        //! Item L10g3
        cellAction(score, cell, out);
    } else if (code == PUT_NOTE || code == REMOVE_NOTE) {
        //! Item L9h: the click of the note input (NotationViewInputController::handleClickInNoteInputMode)
        PointF pos;
        bool replace = false;
        bool insert = false;
        if (!clickOf(score, args, pos, &replace, &insert)) {
            done = false;
        } else if (code == PUT_NOTE) {
            putNote(score, pos, replace, insert, out);
        } else {
            removeNote(score, pos, out);
        }
    }

    click.changed = before.changed(score->selection());
    click.isRange = score->selection().isRange();
    return done;
}
