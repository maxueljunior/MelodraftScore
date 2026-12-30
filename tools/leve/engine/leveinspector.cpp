/*
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * Item L10h: the Properties panel's General section, its Appearance and the notes' and rests' sections (leveinspector.h),
 * as MuseScore 4.7.6's src/inspector/qml/MuseScore/Inspector: abstractinspectormodel.cpp, general/
 * generalsettingsmodel.cpp, general/appearance/appearancesettingsmodel.cpp, notation/notes, notation/rests,
 * notation/beams/beammodesmodel.cpp, and internal/elementrepositoryservice.cpp. Item L10h2: the sections of the other
 * signs (notation/accidentals, articulations, clefs, keysignatures, timesignatures, barlines, tremolos, tuplets, frames,
 * fermatas, brackets, spacers, sectionbreaks, mmrests, measurerepeats, jumps, markers and playcounttext) and the rest of
 * the beams' (notation/notes/beams/beamsettingsmodel.cpp: feathering and height). Item L10h3: the lines', the slurs' and
 * ties', the dynamics' and expressions', the tempos', the lyrics' and the chord brackets' (notation/lines, dynamics,
 * expressions, tempos, lyrics, chordbrackets), and the Text section (text/textsettingsmodel.cpp). Item L10h6: those of the
 * ornaments, ambituses, images, symbols, bends and tremolo bars (notation/ornaments, ambituses, images, symbols, bends,
 * tremolobars), and the chords of the fretboard diagrams' frame (frames/fretframe/fretframechordssettingsmodel.cpp).
 * Item L10f2: the fretboard diagrams' (notation/fretdiagrams: fretdiagramsettingsmodel.cpp and internal/fretcanvas.cpp).
 */
#include "leveinspector.h"

#include <algorithm>
#include <climits>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <functional>
#include <initializer_list>
#include <set>
#include <vector>

#include "engraving/dom/accidental.h"
#include "engraving/dom/barline.h"
#include "engraving/dom/beam.h"
#include "engraving/dom/box.h"
#include "engraving/dom/bracket.h"
#include "engraving/dom/bracketItem.h"
#include "engraving/dom/chord.h"
#include "engraving/dom/clef.h"
#include "engraving/dom/engravingitem.h"
#include "engraving/dom/dynamic.h"
#include "engraving/dom/fret.h"
#include "engraving/dom/glissando.h"
#include "engraving/dom/guitarbend.h"
#include "engraving/dom/hairpin.h"
#include "engraving/dom/harmony.h"
#include "engraving/dom/hook.h"
#include "engraving/dom/instrumentname.h"
#include "engraving/dom/layoutbreak.h"
#include "engraving/dom/measure.h"
#include "engraving/dom/mmrest.h"
#include "engraving/dom/mscore.h"
#include "engraving/dom/note.h"
#include "engraving/dom/ornament.h"
#include "engraving/dom/page.h"
#include "engraving/dom/part.h"
#include "engraving/dom/pedal.h"
#include "engraving/dom/playcounttext.h"
#include "engraving/dom/property.h"
#include "engraving/dom/score.h"
#include "engraving/dom/segment.h"
#include "engraving/dom/spanner.h"
#include "engraving/dom/staff.h"
#include "engraving/dom/stem.h"
#include "engraving/dom/system.h"
#include "engraving/dom/tapping.h"
#include "engraving/dom/tempotext.h"
#include "engraving/dom/text.h"
#include "engraving/dom/textlinebase.h"
#include "engraving/dom/tremolotwochord.h"
#include "engraving/dom/trill.h"
#include "engraving/editing/editsystemlocks.h"
#include "engraving/iengravingfontsprovider.h"
#include "engraving/rendering/score/systemlayout.h"
#include "engraving/style/style.h"
#include "engraving/types/dimension.h"

#include "leveedit.h"
#include "levenoteinput.h"

using namespace mu::engraving;
using muse::PointF;
using muse::RectF;
using muse::TranslatableString;

namespace {
const char INSPECTOR_SET[] = "inspector-set";
const char INSPECTOR_RESET[] = "inspector-reset";
const char INSPECTOR_STYLE[] = "inspector-style";
const char INSPECTOR_ARRANGE[] = "inspector-arrange";
//! Item L10h4: the Measures section's buttons that are actions of the desktop (NotationActionController::init), those that
//! are not ("delete"), and the Empty staves visibility section's ("hide", "show" and "reset")
const char MOVE_TO_PREV_SYSTEM[] = "move-measure-to-prev-system";
const char MOVE_TO_NEXT_SYSTEM[] = "move-measure-to-next-system";
const char TOGGLE_SYSTEM_LOCK[] = "toggle-system-lock";
const char MAKE_INTO_SYSTEM[] = "make-into-system";
const char INSPECTOR_MEASURES[] = "inspector-measures";
const char INSPECTOR_EMPTY_STAVES[] = "inspector-empty-staves";

//! Item L10h2: what the beams' and the barlines' models do that is not a property's value: names of their own for
//! "inspector-set" (BeamSettingsModel's setFeatheringMode, setBeamHeightLeft and setBeamHeightRight, and
//! BarlineSettingsModel's applySpanPreset and setSpanIntervalAsStaffDefault)
const char FEATHERING[] = "beam/feathering";
const char POS_LEFT[] = "beam/posLeft";
const char POS_RIGHT[] = "beam/posRight";
const char SPAN_PRESET[] = "barline/spanPreset";
const char STAFF_DEFAULT[] = "barline/staffDefault";
//! Item L10h3: PedalSettingsModel::setLineType
const char PEDAL_LINE_TYPE[] = "pedal/lineType";

//! Item L10h6: AmbitusSettingsModel::matchRangesToStaff, BendSettingsModel::setBendCurve, and the buttons of the fretboard
//! diagrams' frame's chords (FretFrameChordListModel and FretFrameChordsSettingsModel::resetList)
const char AMBITUS_UPDATE[] = "ambitus/update";
const char BEND_CURVE[] = "bend/curve";
const char CHORD_VISIBLE[] = "fbox/chordVisible";
const char CHORDS_UP[] = "fbox/chordsUp";
const char CHORDS_DOWN[] = "fbox/chordsDown";
const char CHORDS_RESET[] = "fbox/chordsReset";

//! Item L10f2: FretCanvas::mousePressEvent ("<string>,<fret>,<Shift or barre>,<Ctrl or multiple dots>,<marker type>") and
//! the button Clear (FretDiagramSettings.qml)
const char FRET_CLICK[] = "fret/click";
const char FRET_CLEAR[] = "fret/clear";

//! The notes' "Flag style", a style and not a property: a name of its own for "inspector-set"
const char STRAIGHT_FLAGS[] = "straight-flags";

//! AppearanceSettingsModel's REARRANGE_ORDER_STEP
constexpr int REARRANGE_ORDER_STEP = 50;

using Items = std::vector<EngravingItem*>;

//! A list without the same element twice, in the order they came (the models' QSet)
void addOnce(Items& items, EngravingItem* item)
{
    if (item && std::find(items.begin(), items.end(), item) == items.end()) {
        items.push_back(item);
    }
}

//! The models' element lists for the selection (NotationSelection::elements, the repository's exposeRawElements, and
//! each model's requestElements)
struct Lists {
    //! ElementRepositoryService::takeAllElements: GeneralSettingsModel's m_elementList
    Items all;
    //! GeneralSettingsModel's m_elementsForIsSmallProperty, ...IsVisible..., ...IsAutoPlace... and ...IsPlayable...
    Items small, visible, autoplace, play;
    //! AppearanceSettingsModel's m_elementList, m_elementsForArrangeProperty and m_elementsForOffsetProperty
    Items appearance, arrange, offset;
    //! The notes' models': NoteheadSettingsModel, ChordSettingsModel, StemSettingsModel, HookSettingsModel and
    //! BeamSettingsModel; RestSettingsModel; and BeamModesModel (the chords and the rests)
    Items heads, chords, stems, hooks, beams, rests, beamModes;
    //! Whether the Notation section has the notes' view and the rests' (NOTATION_ELEMENT_MODEL_TYPES)
    bool note = false;
    bool rest = false;
    //! Item L10h2: the other signs' models' lists (requestElements, findElementsByType)
    Items accidentals, articulations, clefs, keys, times, barlines, tremolos, tuplets, vboxes, hboxes, tboxes, fboxes;
    Items fermatas, brackets, spacers, breaks, mmrests, repeats, jumps, markers, playCounts;
    //! Item L10h3: the lines', the signs' written as text, and the Text section's (TextSettingsModel)
    Items glissandos, vibratos, slurs, ties, laissezVibs, partialTies, hopos, pedals, ottavas, voltas, hairpins, crescs, dims;
    Items textLines, noteLines, tempoChanges, lyricsLines, partialLyricsLines, dynamics, expressions, tempos, lyrics;
    Items chordBrackets, texts;
    //! Item L10h5: the staff type changes (StaffTypeSettingsModel), and the instruments' names (InstrumentNameSettingsModel)
    Items staffTypes, instrumentNames;
    //! Item L10h6: OrnamentSettingsModel, AmbitusSettingsModel, ImageSettingsModel, SymbolSettingsModel, BendSettingsModel and
    //! TremoloBarSettingsModel
    Items ornaments, ambituses, images, symbols, bends, tremoloBars;
    //! Item L10f: ChordSymbolSettingsModel
    Items harmonies;
    //! Item L10f2: FretDiagramSettingsModel
    Items frets;
    //! Item L10h4: the Playback's (PlaybackProxyModel; its notes, fermatas, glissandos and tempo changes are above), and the
    //! Score and part synchronization section's (PartsSettingsModel::requestElements)
    Items arpeggios, breaths, partLinks, partTexts, partExcludes;
    //! Whether that section shows (AbstractInspectorModel::showPartsSection)
    bool parts = false;
    //! Whether the "Text line" section shows (its list is of every line with text), the tempos' kinds, and the Text section
    bool textLine = false;
    bool tempo = false;
    bool aTempo = false;
    bool tempoPrimo = false;
    bool text = false;
};

//! Item L10h3: the elements of the Text section: ElementRepositoryService's TEXT_ELEMENT_TYPES
bool isTextElement(const EngravingItem* element)
{
    switch (element->type()) {
    case ElementType::TEXT:
    case ElementType::STAFF_TEXT:
    case ElementType::SYSTEM_TEXT:
    case ElementType::TRIPLET_FEEL:
    case ElementType::DYNAMIC:
    case ElementType::EXPRESSION:
    case ElementType::FIGURED_BASS:
    case ElementType::FINGERING:
    case ElementType::HARMONY:
    case ElementType::INSTRUMENT_CHANGE:
    case ElementType::JUMP:
    case ElementType::LYRICS:
    case ElementType::MARKER:
    case ElementType::MEASURE_NUMBER:
    case ElementType::REHEARSAL_MARK:
    case ElementType::STICKING:
    case ElementType::TEMPO_TEXT:
    case ElementType::TUPLET:
    case ElementType::PLAY_COUNT_TEXT:
    case ElementType::PLAYTECH_ANNOTATION:
    case ElementType::CAPO:
    case ElementType::STRING_TUNINGS:
    case ElementType::HARP_DIAGRAM:
    case ElementType::SOUND_FLAG:
    case ElementType::HAMMER_ON_PULL_OFF_TEXT:
        return true;
    default:
        return false;
    }
}

//! Item L10h3: the Text section's elements (ElementRepositoryService::findTextDelegates and TextSettingsModel::
//! requestElements: a line with text in place of its texts) and whether the section shows (AbstractInspectorModel::
//! sectionTypesByElementKeys: not for dynamics alone, with the text of their kind)
void findTexts(Lists& lists)
{
    bool textElement = false;
    bool pureDynamics = true;
    for (EngravingItem* element : lists.all) {
        if (element->isTextBase() && !(element->isDynamic() && !toDynamic(element)->hasCustomText())) {
            pureDynamics = false;
        }
        if (element->isTextLineBaseSegment()) {
            TextLineBase* line = toTextLineBaseSegment(element)->textLineBase();
            for (SpannerSegment* other : line->spannerSegments()) {
                const TextLineBaseSegment* segment = toTextLineBaseSegment(other);
                if (segment->text() || segment->endText()) {
                    addOnce(lists.texts, line);
                }
            }
            const TextLineBaseSegment* segment = toTextLineBaseSegment(element);
            if ((segment->text() && !segment->text()->empty()) || (segment->endText() && !segment->endText()->empty())) {
                lists.text = true;
            }
        } else if (element->isBarLine()) {
            if (EngravingItem* text = toBarLine(element)->segment()->findAnnotation(ElementType::PLAY_COUNT_TEXT, 0, 0)) {
                addOnce(lists.texts, text);
                lists.text = true;
            }
        } else if (isTextElement(element)) {
            textElement = true;
            addOnce(lists.texts, element);
        }
    }
    lists.text = lists.text || (textElement && !pureDynamics);
}

//! Item L10h3: the lines' lists (ElementRepositoryService::findLines: a segment's line)
void findLines(Lists& lists)
{
    for (EngravingItem* element : lists.all) {
        if (!element->isSpannerSegment() || !toSpannerSegment(element)->spanner()) {
            continue;
        }
        Spanner* line = toSpannerSegment(element)->spanner();
        if (element->isTextLineBaseSegment()) {
            addOnce(lists.textLines, line);
        }
        switch (element->type()) {
        case ElementType::GLISSANDO_SEGMENT: addOnce(lists.glissandos, line);
            break;
        case ElementType::VIBRATO_SEGMENT: addOnce(lists.vibratos, line);
            break;
        case ElementType::SLUR_SEGMENT: addOnce(lists.slurs, line);
            break;
        case ElementType::TIE_SEGMENT: addOnce(lists.ties, line);
            break;
        case ElementType::LAISSEZ_VIB_SEGMENT: addOnce(lists.laissezVibs, line);
            break;
        case ElementType::PARTIAL_TIE_SEGMENT: addOnce(lists.partialTies, line);
            break;
        case ElementType::HAMMER_ON_PULL_OFF_SEGMENT: addOnce(lists.hopos, line);
            break;
        case ElementType::PEDAL_SEGMENT: addOnce(lists.pedals, line);
            break;
        case ElementType::OTTAVA_SEGMENT: addOnce(lists.ottavas, line);
            break;
        case ElementType::VOLTA_SEGMENT: addOnce(lists.voltas, line);
            break;
        case ElementType::HAIRPIN_SEGMENT:
            switch (toHairpin(line)->hairpinType()) {
            case HairpinType::CRESC_LINE: addOnce(lists.crescs, line);
                break;
            case HairpinType::DIM_LINE: addOnce(lists.dims, line);
                break;
            default: addOnce(lists.hairpins, line);
                break;
            }
            break;
        case ElementType::TEXTLINE_SEGMENT:
        case ElementType::PALM_MUTE_SEGMENT:
        case ElementType::LET_RING_SEGMENT:
        case ElementType::WHAMMY_BAR_SEGMENT: lists.textLine = true;
            break;
        case ElementType::NOTELINE_SEGMENT: addOnce(lists.noteLines, line);
            break;
        case ElementType::GRADUAL_TEMPO_CHANGE_SEGMENT: addOnce(lists.tempoChanges, line);
            break;
        case ElementType::LYRICSLINE_SEGMENT: addOnce(lists.lyricsLines, line);
            break;
        case ElementType::PARTIAL_LYRICSLINE_SEGMENT: addOnce(lists.partialLyricsLines, line);
            break;
        default:
            break;
        }
    }
    if (!lists.textLine) {
        lists.textLines.clear();
    }
}

//! Item L10h2: the other signs' lists, from those the panel exposes
void findSigns(Lists& lists)
{
    for (EngravingItem* element : lists.all) {
        switch (element->type()) {
        case ElementType::ACCIDENTAL: lists.accidentals.push_back(element);
            break;
        case ElementType::ARTICULATION:
        case ElementType::TAPPING: lists.articulations.push_back(element);
            break;
        case ElementType::TAPPING_HALF_SLUR_SEGMENT:
            //! (a tapping's half slur: its tapping)
            if (EngravingItem* tapping = toSpannerSegment(element)->spanner()->parentItem()) {
                lists.articulations.push_back(tapping);
            }
            break;
        case ElementType::CLEF: lists.clefs.push_back(element);
            break;
        case ElementType::KEYSIG: lists.keys.push_back(element);
            break;
        case ElementType::TIMESIG: lists.times.push_back(element);
            break;
        case ElementType::BAR_LINE: lists.barlines.push_back(element);
            break;
        case ElementType::TREMOLO_TWOCHORD:
            //! TremoloSettingsModel: only those that take a style
            if (item_cast<const TremoloTwoChord*>(element)->customStyleApplicable()) {
                lists.tremolos.push_back(element);
            }
            break;
        case ElementType::TUPLET: lists.tuplets.push_back(element);
            break;
        case ElementType::VBOX: lists.vboxes.push_back(element);
            break;
        case ElementType::HBOX: lists.hboxes.push_back(element);
            break;
        case ElementType::TBOX: lists.tboxes.push_back(element);
            break;
        case ElementType::FBOX: lists.fboxes.push_back(element);
            break;
        case ElementType::FERMATA: lists.fermatas.push_back(element);
            break;
        case ElementType::BRACKET_ITEM: lists.brackets.push_back(element);
            break;
        case ElementType::SPACER: lists.spacers.push_back(element);
            break;
        case ElementType::LAYOUT_BREAK:
            if (toLayoutBreak(element)->isSectionBreak()) {
                lists.breaks.push_back(element);
            }
            break;
        case ElementType::MMREST: lists.mmrests.push_back(element);
            break;
        case ElementType::MEASURE_REPEAT: lists.repeats.push_back(element);
            break;
        case ElementType::JUMP: lists.jumps.push_back(element);
            break;
        case ElementType::MARKER: lists.markers.push_back(element);
            break;
        case ElementType::PLAY_COUNT_TEXT: lists.playCounts.push_back(element);
            break;
        case ElementType::DYNAMIC: lists.dynamics.push_back(element);
            break;
        case ElementType::EXPRESSION: lists.expressions.push_back(element);
            break;
        case ElementType::TEMPO_TEXT:
            lists.tempos.push_back(element);
            switch (toTempoText(element)->tempoTextType()) {
            case TempoTextType::NORMAL: lists.tempo = true;
                break;
            case TempoTextType::A_TEMPO: lists.aTempo = true;
                break;
            case TempoTextType::TEMPO_PRIMO: lists.tempoPrimo = true;
                break;
            }
            break;
        case ElementType::LYRICS: lists.lyrics.push_back(element);
            break;
        case ElementType::HARMONY: lists.harmonies.push_back(element);
            break;
        case ElementType::FRET_DIAGRAM: lists.frets.push_back(element);
            break;
        case ElementType::CHORD_BRACKET: lists.chordBrackets.push_back(element);
            break;
        case ElementType::STAFFTYPE_CHANGE: lists.staffTypes.push_back(element);
            break;
        //! (item L10h6: ElementRepositoryService::findOrnaments: a trill's ornament)
        case ElementType::ORNAMENT: addOnce(lists.ornaments, element);
            break;
        case ElementType::TRILL_SEGMENT: addOnce(lists.ornaments, toTrillSegment(element)->trill()->ornament());
            break;
        case ElementType::AMBITUS: lists.ambituses.push_back(element);
            break;
        case ElementType::IMAGE: lists.images.push_back(element);
            break;
        case ElementType::SYMBOL:
        case ElementType::SYSTEM_DIVIDER: lists.symbols.push_back(element);
            break;
        case ElementType::GUITAR_BEND_SEGMENT:
        case ElementType::GUITAR_BEND_HOLD_SEGMENT: lists.bends.push_back(element);
            break;
        case ElementType::TREMOLOBAR: lists.tremoloBars.push_back(element);
            break;
        default:
            break;
        }
    }
    //! (item L10h6: BendSettingsModel::requestElements, one kind after the other; the system dividers after the symbols)
    const auto byType = [](Items& items) {
        std::stable_sort(items.begin(), items.end(), [](const EngravingItem* a, const EngravingItem* b) {
            return a->type() < b->type();
        });
    };
    byType(lists.bends);
    std::stable_partition(lists.symbols.begin(), lists.symbols.end(), [](const EngravingItem* item) { return item->isSymbol(); });
}

//! Item L10h4: the Playback's lists, and the Score and part synchronization section's
void findPlaybackAndParts(Lists& lists)
{
    for (EngravingItem* element : lists.all) {
        if (element->isArpeggio()) {
            lists.arpeggios.push_back(element);
        } else if (element->isBreath()) {
            lists.breaths.push_back(element);
        }
        const bool inPart = !element->score()->isMaster();
        const bool excludes = element->canBeExcludedFromOtherParts();
        const bool neverLinked = element->isLayoutBreak() || element->isAccidental() || element->type() == ElementType::SOUND_FLAG;
        lists.parts = lists.parts || (inPart && !neverLinked) || excludes;
        if (inPart && !element->isLayoutBreak() && !element->isFBox()) {
            lists.partLinks.push_back(element);
        }
        if (excludes) {
            lists.partExcludes.push_back(element);
        }
        if (element->isTextBase()) {
            lists.partTexts.push_back(element);
        }
    }
}

//! ElementRepositoryService::findNoteHeads, findChords, findStems, findHooks, findBeams and findRests
void findNotes(const Score* score, Lists& lists)
{
    for (EngravingItem* element : lists.all) {
        if (element->isNote()) {
            lists.heads.push_back(element);
        }
        if (element->isRest()) {
            lists.rests.push_back(element);
        }
        if (element->isChord()) {
            addOnce(lists.chords, element);
        } else if (element->isBeam()) {
            for (ChordRest* chordRest : toBeam(element)->elements()) {
                if (chordRest->isChord()) {
                    addOnce(lists.chords, chordRest);
                } else if (chordRest->isRest()) {
                    lists.rests.push_back(chordRest);
                }
            }
        } else {
            addOnce(lists.chords, element->findAncestor(ElementType::CHORD));
        }
    }
    for (EngravingItem* element : lists.chords) {
        Chord* chord = toChord(element);
        if (chord->stem()) {
            lists.stems.push_back(chord->stem());
        }
        if (chord->hook()) {
            lists.hooks.push_back(chord->hook());
        }
        addOnce(lists.beams, chord->beam());
    }
    lists.beamModes = lists.chords;
    lists.beamModes.insert(lists.beamModes.end(), lists.rests.begin(), lists.rests.end());

    for (const EngravingItem* element : score->selection().elements()) {
        switch (element->type()) {
        case ElementType::NOTE:
        case ElementType::STEM:
        case ElementType::NOTEDOT:
        case ElementType::NOTEHEAD:
        case ElementType::SHADOW_NOTE:
        case ElementType::HOOK:
        case ElementType::BEAM:
            lists.note = true;
            break;
        case ElementType::REST:
            lists.rest = true;
            break;
        default:
            break;
        }
    }
}

Lists listsOf(const Score* score)
{
    Lists lists;
    for (EngravingItem* element : score->selection().elements()) {
        //! exposeRawElements: no instrument names; a bracket's item
        if (!element || element->type() == ElementType::INSTRUMENT_NAME) {
            if (element) {
                lists.instrumentNames.push_back(element);
            }
            continue;
        }
        if (element->isBracket()) {
            lists.all.push_back(toBracket(element)->bracketItem());
            continue;
        }
        lists.all.push_back(element);
    }

    for (EngravingItem* element : lists.all) {
        //! GeneralSettingsModel::requestElements
        if (element->isHarmony() && toHarmony(element)->isInFretBox()) {
            continue;
        }
        if (element->isFretDiagram() && toFretDiagram(element)->isInFretBox()) {
            continue;
        }
        if (element->isNote() && toNote(element)->isTrillCueNote()) {
            continue;
        }
        EngravingItem* chord = element->findAncestor(ElementType::CHORD);
        addOnce(lists.small, chord ? chord : element);
        addOnce(lists.visible, element);
        addOnce(lists.autoplace, element);
        addOnce(lists.play, element);
    }

    for (EngravingItem* element : lists.all) {
        //! AppearanceSettingsModel::requestElements: not a sound flag
        if (element->type() != ElementType::SOUND_FLAG) {
            lists.appearance.push_back(element);
        }
    }
    for (EngravingItem* element : lists.appearance) {
        if (element->findAncestor(ElementType::PAGE)) {
            addOnce(lists.arrange, element);
        }
        //! (applyOffsetToChordTypes: a note, a stem and a hook move their chord)
        const ElementType type = element->type();
        if (type != ElementType::NOTE && type != ElementType::STEM && type != ElementType::HOOK) {
            addOnce(lists.offset, element);
            continue;
        }
        EngravingItem* parent = element->parentItem();
        if (parent && parent->isChord()) {
            addOnce(lists.offset, parent);
        }
    }
    findNotes(score, lists);
    findSigns(lists);
    findLines(lists);
    findTexts(lists);
    findPlaybackAndParts(lists);
    return lists;
}

//! The section's properties: which list the panel reads and writes each on (`items`), and the model's m_elementList,
//! which the style and the default callbacks use (`model`); `group` comes before its name ("head/small"), "" for the
//! General section's
struct Property {
    const char* group;
    Pid pid;
    const Items* items;
    const Items* model;
    //! Item L10h2: its name when it is not the property's own, and which part of a pair it is (a beam's height left, 1,
    //! or right, 2; a time signature's scale across or down)
    const char* name = nullptr;
    int part = 0;
};

//! Item L10h6: an ornament's interval: all of it (1: OrnamentTypes::BasicInterval), its step or its type
constexpr int INTERVAL_STEP = 2;
constexpr int INTERVAL_TYPE = 3;

//! Item L10h3: what the lines with text have (TextLineSettingsModel)
const std::initializer_list<Pid> LINE_PIDS = {
    Pid::LINE_VISIBLE, Pid::DIAGONAL, Pid::LINE_STYLE, Pid::LINE_WIDTH, Pid::DASH_LINE_LEN, Pid::DASH_GAP_LEN,
    Pid::BEGIN_HOOK_TYPE, Pid::END_HOOK_TYPE, Pid::BEGIN_HOOK_HEIGHT, Pid::END_HOOK_HEIGHT,
    Pid::BEGIN_LINE_ARROW_HEIGHT, Pid::BEGIN_LINE_ARROW_WIDTH, Pid::END_LINE_ARROW_HEIGHT, Pid::END_LINE_ARROW_WIDTH,
    Pid::BEGIN_FILLED_ARROW_HEIGHT, Pid::BEGIN_FILLED_ARROW_WIDTH, Pid::END_FILLED_ARROW_HEIGHT, Pid::END_FILLED_ARROW_WIDTH,
    Pid::GAP_BETWEEN_TEXT_AND_LINE, Pid::PLACEMENT, Pid::BEGIN_TEXT, Pid::BEGIN_TEXT_OFFSET, Pid::CONTINUE_TEXT,
    Pid::CONTINUE_TEXT_OFFSET, Pid::END_TEXT, Pid::END_TEXT_OFFSET
};
//! ... the voices and the position (InspectorModelWithVoiceAndPositionOptions; "voice" is changeVoice)
const std::initializer_list<Pid> VOICE_PIDS = { Pid::DIRECTION, Pid::VOICE_ASSIGNMENT, Pid::VOICE, Pid::CENTER_BETWEEN_STAVES };
//! ... and a text's frame (FrameSettings.qml)
const std::initializer_list<Pid> TEXT_FRAME_PIDS = {
    Pid::FRAME_TYPE, Pid::FRAME_FG_COLOR, Pid::FRAME_BG_COLOR, Pid::FRAME_WIDTH, Pid::FRAME_PADDING, Pid::FRAME_ROUND
};

//! Item L10h2: a frame's properties, as the models of the four kinds of frame build them
void addFrame(std::vector<Property>& properties, const char* group, const Items* items, std::initializer_list<Pid> pids)
{
    for (const Pid pid : pids) {
        properties.push_back({ group, pid, items, items });
    }
}

std::vector<Property> propertiesOf(const Lists& lists)
{
    std::vector<Property> properties = {
        { "", Pid::VISIBLE, &lists.visible, &lists.all },
        { "", Pid::SMALL, &lists.small, &lists.all },
        { "", Pid::AUTOPLACE, &lists.autoplace, &lists.all },
        { "", Pid::PLAY, &lists.play, &lists.all },
        { "", Pid::LEADING_SPACE, &lists.appearance, &lists.appearance },
        { "", Pid::USER_STRETCH, &lists.appearance, &lists.appearance },
        { "", Pid::MIN_DISTANCE, &lists.appearance, &lists.appearance },
        { "", Pid::COLOR, &lists.appearance, &lists.appearance },
        { "", Pid::Z, &lists.arrange, &lists.appearance },
        { "", Pid::OFFSET, &lists.offset, &lists.appearance },
        { "head", Pid::VISIBLE, &lists.heads, &lists.heads },
        { "head", Pid::SMALL, &lists.heads, &lists.heads },
        { "head", Pid::HAS_PARENTHESES, &lists.heads, &lists.heads },
        { "head", Pid::MIRROR_HEAD, &lists.heads, &lists.heads },
        { "head", Pid::HEAD_GROUP, &lists.heads, &lists.heads },
        { "head", Pid::HEAD_TYPE, &lists.heads, &lists.heads },
        { "head", Pid::HEAD_SCHEME, &lists.heads, &lists.heads },
        { "head", Pid::DOT_POSITION, &lists.heads, &lists.heads },
        { "head", Pid::OFFSET, &lists.heads, &lists.heads },
        { "chord", Pid::NO_STEM, &lists.chords, &lists.chords },
        { "chord", Pid::COMBINE_VOICE, &lists.chords, &lists.chords },
        { "chord", Pid::SHOW_STEM_SLASH, &lists.chords, &lists.chords },
        { "stem", Pid::LINE_WIDTH, &lists.stems, &lists.stems },
        { "stem", Pid::USER_LEN, &lists.stems, &lists.stems },
        { "stem", Pid::STEM_DIRECTION, &lists.stems, &lists.stems },
        { "stem", Pid::OFFSET, &lists.stems, &lists.stems },
        { "hook", Pid::OFFSET, &lists.hooks, &lists.hooks },
        { "beam", Pid::STEM_DIRECTION, &lists.beams, &lists.beams },
        { "beam", Pid::BEAM_NO_SLOPE, &lists.beams, &lists.beams },
        { "beam", Pid::BEAM_CROSS_STAFF_MOVE, &lists.beams, &lists.beams },
        { "beam", Pid::BEAM_MODE, &lists.beamModes, &lists.beamModes },
        { "rest", Pid::ALIGN_WITH_OTHER_RESTS, &lists.rests, &lists.rests },
        { "beam", Pid::GROW_LEFT, &lists.beams, &lists.beams },
        { "beam", Pid::GROW_RIGHT, &lists.beams, &lists.beams },
        { "beam", Pid::USER_MODIFIED, &lists.beams, &lists.beams, "userModified" },
        { "beam", Pid::BEAM_POS, &lists.beams, &lists.beams, "posLeft", 1 },
        { "beam", Pid::BEAM_POS, &lists.beams, &lists.beams, "posRight", 2 },
        { "accidental", Pid::ACCIDENTAL_BRACKET, &lists.accidentals, &lists.accidentals },
        { "accidental", Pid::SMALL, &lists.accidentals, &lists.accidentals },
        { "accidental", Pid::ACCIDENTAL_STACKING_ORDER_OFFSET, &lists.accidentals, &lists.accidentals },
        { "articulation", Pid::ARTICULATION_ANCHOR, &lists.articulations, &lists.articulations },
        { "clef", Pid::SHOW_COURTESY, &lists.clefs, &lists.clefs },
        { "clef", Pid::CLEF_TO_BARLINE_POS, &lists.clefs, &lists.clefs },
        { "key", Pid::SHOW_COURTESY, &lists.keys, &lists.keys },
        { "key", Pid::KEYSIG_MODE, &lists.keys, &lists.keys },
        { "time", Pid::SCALE, &lists.times, &lists.times, "scaleX", 1 },
        { "time", Pid::SCALE, &lists.times, &lists.times, "scaleY", 2 },
        { "time", Pid::SHOW_COURTESY, &lists.times, &lists.times },
        { "stafftype", Pid::SMALL, &lists.staffTypes, &lists.staffTypes },
        { "stafftype", Pid::STAFF_YOFFSET, &lists.staffTypes, &lists.staffTypes, "yoffset" },
        { "stafftype", Pid::MAG, &lists.staffTypes, &lists.staffTypes },
        { "stafftype", Pid::STAFF_LINES, &lists.staffTypes, &lists.staffTypes },
        { "stafftype", Pid::LINE_DISTANCE, &lists.staffTypes, &lists.staffTypes },
        { "stafftype", Pid::STEP_OFFSET, &lists.staffTypes, &lists.staffTypes },
        { "stafftype", Pid::STAFF_INVISIBLE, &lists.staffTypes, &lists.staffTypes, "invisible" },
        { "stafftype", Pid::STAFF_COLOR, &lists.staffTypes, &lists.staffTypes },
        { "stafftype", Pid::HEAD_SCHEME, &lists.staffTypes, &lists.staffTypes },
        { "stafftype", Pid::STAFF_STEMLESS, &lists.staffTypes, &lists.staffTypes, "stemless" },
        { "stafftype", Pid::STAFF_SHOW_BARLINES, &lists.staffTypes, &lists.staffTypes, "barlines" },
        { "stafftype", Pid::STAFF_SHOW_LEDGERLINES, &lists.staffTypes, &lists.staffTypes, "ledgerLines" },
        { "stafftype", Pid::STAFF_GEN_CLEF, &lists.staffTypes, &lists.staffTypes, "clefs" },
        { "stafftype", Pid::STAFF_GEN_TIMESIG, &lists.staffTypes, &lists.staffTypes, "timeSigs" },
        { "stafftype", Pid::STAFF_GEN_KEYSIG, &lists.staffTypes, &lists.staffTypes, "keySigs" },
        { "barline", Pid::BARLINE_TYPE, &lists.barlines, &lists.barlines, "type" },
        { "barline", Pid::REPEAT_COUNT, &lists.barlines, &lists.barlines },
        { "barline", Pid::PLAY_COUNT_TEXT, &lists.barlines, &lists.barlines },
        { "barline", Pid::PLAY_COUNT_TEXT_SETTING, &lists.barlines, &lists.barlines },
        { "barline", Pid::BARLINE_SPAN, &lists.barlines, &lists.barlines },
        { "barline", Pid::BARLINE_SPAN_FROM, &lists.barlines, &lists.barlines },
        { "barline", Pid::BARLINE_SPAN_TO, &lists.barlines, &lists.barlines },
        { "barline", Pid::BARLINE_SHOW_TIPS, &lists.barlines, &lists.barlines },
        { "tremolo", Pid::TREMOLO_STYLE, &lists.tremolos, &lists.tremolos },
        { "tremolo", Pid::STEM_DIRECTION, &lists.tremolos, &lists.tremolos },
        { "tuplet", Pid::DIRECTION, &lists.tuplets, &lists.tuplets },
        { "tuplet", Pid::NUMBER_TYPE, &lists.tuplets, &lists.tuplets },
        { "tuplet", Pid::BRACKET_TYPE, &lists.tuplets, &lists.tuplets },
        { "tuplet", Pid::LINE_WIDTH, &lists.tuplets, &lists.tuplets },
        { "fermata", Pid::PLACEMENT, &lists.fermatas, &lists.fermatas },
        { "bracket", Pid::BRACKET_COLUMN, &lists.brackets, &lists.brackets },
        { "bracket", Pid::BRACKET_SPAN, &lists.brackets, &lists.brackets },
        { "spacer", Pid::SPACE, &lists.spacers, &lists.spacers },
        { "break", Pid::PAUSE, &lists.breaks, &lists.breaks },
        { "break", Pid::START_WITH_LONG_NAMES, &lists.breaks, &lists.breaks },
        { "break", Pid::START_WITH_MEASURE_ONE, &lists.breaks, &lists.breaks },
        { "break", Pid::FIRST_SYSTEM_INDENTATION, &lists.breaks, &lists.breaks },
        { "break", Pid::SHOW_COURTESY, &lists.breaks, &lists.breaks },
        { "mmrest", Pid::MMREST_NUMBER_VISIBLE, &lists.mmrests, &lists.mmrests },
        { "mmrest", Pid::MMREST_NUMBER_OFFSET, &lists.mmrests, &lists.mmrests },
        { "repeat", Pid::MEASURE_REPEAT_NUMBER_POS, &lists.repeats, &lists.repeats },
        { "jump", Pid::JUMP_TO, &lists.jumps, &lists.jumps },
        { "jump", Pid::PLAY_UNTIL, &lists.jumps, &lists.jumps },
        { "jump", Pid::CONTINUE_AT, &lists.jumps, &lists.jumps },
        { "jump", Pid::PLAY_REPEATS, &lists.jumps, &lists.jumps },
        { "marker", Pid::MARKER_TYPE, &lists.markers, &lists.markers },
        { "marker", Pid::LABEL, &lists.markers, &lists.markers },
        { "marker", Pid::MARKER_CENTER_ON_SYMBOL, &lists.markers, &lists.markers },
        { "playcount", Pid::PLAY_COUNT_TEXT, &lists.playCounts, &lists.playCounts },
        { "playcount", Pid::PLAY_COUNT_TEXT_SETTING, &lists.playCounts, &lists.playCounts },
    };
    addFrame(properties, "vbox", &lists.vboxes, { Pid::SIZE_SPATIUM_DEPENDENT, Pid::BOX_HEIGHT, Pid::TOP_GAP, Pid::BOTTOM_GAP,
                                                  Pid::PADDING_TO_NOTATION_ABOVE, Pid::PADDING_TO_NOTATION_BELOW, Pid::LEFT_MARGIN,
                                                  Pid::RIGHT_MARGIN, Pid::TOP_MARGIN, Pid::BOTTOM_MARGIN });
    addFrame(properties, "tbox", &lists.tboxes, { Pid::SIZE_SPATIUM_DEPENDENT, Pid::TOP_GAP, Pid::BOTTOM_GAP,
                                                  Pid::PADDING_TO_NOTATION_ABOVE, Pid::PADDING_TO_NOTATION_BELOW, Pid::LEFT_MARGIN,
                                                  Pid::RIGHT_MARGIN, Pid::TOP_MARGIN, Pid::BOTTOM_MARGIN });
    addFrame(properties, "hbox", &lists.hboxes, { Pid::SIZE_SPATIUM_DEPENDENT, Pid::BOX_WIDTH, Pid::TOP_GAP, Pid::BOTTOM_GAP,
                                                  Pid::CREATE_SYSTEM_HEADER });
    addFrame(properties, "harmony", &lists.harmonies, { Pid::HARMONY_VOICE_LITERAL, Pid::HARMONY_VOICING, Pid::HARMONY_DURATION,
                                                       Pid::EXCLUDE_VERTICAL_ALIGN, Pid::HARMONY_DO_NOT_STACK_MODIFIERS,
                                                       Pid::HARMONY_BASS_SCALE });
    addFrame(properties, "fret", &lists.frets, { Pid::MAG, Pid::FRET_STRINGS, Pid::FRET_FRETS, Pid::FRET_NUT, Pid::ORIENTATION,
                                                 Pid::PLACEMENT, Pid::EXCLUDE_VERTICAL_ALIGN, Pid::FRET_SHOW_FINGERINGS,
                                                 Pid::FRET_FINGERING, Pid::FRET_OFFSET });
    addFrame(properties, "fbox", &lists.fboxes, { Pid::SIZE_SPATIUM_DEPENDENT, Pid::FRET_FRAME_TEXT_SCALE, Pid::FRET_FRAME_DIAGRAM_SCALE,
                                                  Pid::FRET_FRAME_COLUMN_GAP, Pid::FRET_FRAME_ROW_GAP, Pid::FRET_FRAME_CHORDS_PER_ROW,
                                                  Pid::FRET_FRAME_H_ALIGN, Pid::TOP_GAP, Pid::BOTTOM_GAP,
                                                  Pid::PADDING_TO_NOTATION_ABOVE, Pid::PADDING_TO_NOTATION_BELOW, Pid::LEFT_MARGIN,
                                                  Pid::RIGHT_MARGIN, Pid::TOP_MARGIN, Pid::BOTTOM_MARGIN });
    //! Item L10h6
    addFrame(properties, "ornament", &lists.ornaments, { Pid::ARTICULATION_ANCHOR, Pid::ORNAMENT_SHOW_ACCIDENTAL, Pid::ORNAMENT_SHOW_CUE_NOTE });
    properties.push_back({ "ornament", Pid::INTERVAL_ABOVE, &lists.ornaments, &lists.ornaments, "intervalAbove", 1 });
    properties.push_back({ "ornament", Pid::INTERVAL_BELOW, &lists.ornaments, &lists.ornaments, "intervalBelow", 1 });
    properties.push_back({ "ornament", Pid::INTERVAL_ABOVE, &lists.ornaments, &lists.ornaments, "intervalStep", INTERVAL_STEP });
    properties.push_back({ "ornament", Pid::INTERVAL_ABOVE, &lists.ornaments, &lists.ornaments, "intervalType", INTERVAL_TYPE });
    addFrame(properties, "ambitus", &lists.ambituses, { Pid::HEAD_GROUP, Pid::HEAD_TYPE, Pid::MIRROR_HEAD, Pid::LINE_WIDTH });
    //! (AmbitusSettingsModel: the properties an ambitus uses again for its own)
    const std::pair<const char*, Pid> ranges[] = {
        { "topTpc", Pid::TPC1 }, { "bottomTpc", Pid::FBPARENTHESIS1 }, { "topOctave", Pid::FBPARENTHESIS3 },
        { "bottomOctave", Pid::FBPARENTHESIS4 }, { "topPitch", Pid::PITCH }, { "bottomPitch", Pid::FBPARENTHESIS2 },
    };
    for (const auto& [name, pid] : ranges) {
        properties.push_back({ "ambitus", pid, &lists.ambituses, &lists.ambituses, name });
    }
    addFrame(properties, "image", &lists.images, { Pid::LOCK_ASPECT_RATIO, Pid::AUTOSCALE, Pid::IMAGE_HEIGHT, Pid::IMAGE_WIDTH,
                                                   Pid::SIZE_IS_SPATIUM, Pid::IMAGE_FRAMED });
    addFrame(properties, "symbol", &lists.symbols, { Pid::SCORE_FONT, Pid::SYMBOLS_SIZE, Pid::SYMBOL_ANGLE });
    addFrame(properties, "bend", &lists.bends, { Pid::DIRECTION, Pid::BEND_SHOW_HOLD_LINE, Pid::GUITAR_DIVE_TAB_POS, Pid::VIBRATO_LINE_TYPE,
                                                 Pid::LINE_STYLE });
    addFrame(properties, "tremolobar", &lists.tremoloBars, { Pid::TREMOLOBAR_TYPE, Pid::TREMOLOBAR_CURVE, Pid::LINE_WIDTH, Pid::MAG });
    addFrame(properties, "fbox", &lists.fboxes, { Pid::FRET_FRAME_DIAGRAMS_ORDER });
    //! Item L10h3
    using Group = std::pair<const char*, const Items*>;
    const Group hairpins[] = { { "hairpin", &lists.hairpins }, { "cresc", &lists.crescs }, { "dim", &lists.dims } };
    const Group lines[] = {
        { "pedal", &lists.pedals }, { "ottava", &lists.ottavas }, { "volta", &lists.voltas }, { "textline", &lists.textLines },
        { "noteline", &lists.noteLines }, { "tempochange", &lists.tempoChanges },
    };
    const Group slurs[] = {
        { "slur", &lists.slurs }, { "tie", &lists.ties }, { "lv", &lists.laissezVibs }, { "partialtie", &lists.partialTies },
        { "hopo", &lists.hopos },
    };
    for (const auto& [group, items] : hairpins) {
        addFrame(properties, group, items, LINE_PIDS);
        addFrame(properties, group, items, VOICE_PIDS);
        addFrame(properties, group, items, { Pid::SNAP_BEFORE, Pid::SNAP_AFTER });
    }
    for (const auto& [group, items] : lines) {
        addFrame(properties, group, items, LINE_PIDS);
    }
    for (const auto& [group, items] : slurs) {
        addFrame(properties, group, items, { Pid::SLUR_STYLE_TYPE, Pid::SLUR_DIRECTION, Pid::TIE_PLACEMENT, Pid::MIN_LENGTH });
    }
    addFrame(properties, "tempochange", &lists.tempoChanges, { Pid::SNAP_AFTER });
    addFrame(properties, "hairpin", &lists.hairpins, { Pid::HAIRPIN_CIRCLEDTIP, Pid::HAIRPIN_HEIGHT, Pid::HAIRPIN_CONT_HEIGHT });
    addFrame(properties, "ottava", &lists.ottavas, { Pid::OTTAVA_TYPE, Pid::NUMBERS_ONLY });
    addFrame(properties, "volta", &lists.voltas, { Pid::VOLTA_ENDING });
    addFrame(properties, "glissando", &lists.glissandos, { Pid::GLISS_TYPE, Pid::GLISS_SHOW_TEXT, Pid::GLISS_TEXT, Pid::LINE_WIDTH,
                                                            Pid::LINE_STYLE, Pid::DASH_LINE_LEN, Pid::DASH_GAP_LEN });
    addFrame(properties, "vibrato", &lists.vibratos, { Pid::VIBRATO_TYPE, Pid::PLACEMENT });
    addFrame(properties, "lyricsline", &lists.lyricsLines, { Pid::LINE_WIDTH });
    addFrame(properties, "partiallyrics", &lists.partialLyricsLines, { Pid::LINE_WIDTH, Pid::VERSE });
    addFrame(properties, "lyrics", &lists.lyrics, { Pid::VERSE, Pid::AVOID_BARLINES });
    addFrame(properties, "chordbracket", &lists.chordBrackets, { Pid::BRACKET_RIGHT_SIDE, Pid::BRACKET_HOOK_POS, Pid::BRACKET_HOOK_LEN });
    addFrame(properties, "dynamic", &lists.dynamics, { Pid::MUSICAL_SYMBOLS_SCALE, Pid::AVOID_BARLINES, Pid::CENTER_ON_NOTEHEAD });
    addFrame(properties, "dynamic", &lists.dynamics, VOICE_PIDS);
    addFrame(properties, "dynamic", &lists.dynamics, TEXT_FRAME_PIDS);
    addFrame(properties, "expression", &lists.expressions, { Pid::SNAP_TO_DYNAMICS });
    addFrame(properties, "expression", &lists.expressions, VOICE_PIDS);
    addFrame(properties, "tempo", &lists.tempos, { Pid::TEMPO_FOLLOW_TEXT, Pid::TEMPO });
    //! Item L10h4
    addFrame(properties, "head", &lists.heads, { Pid::USER_VELOCITY, Pid::TUNING });
    addFrame(properties, "arpeggio", &lists.arpeggios, { Pid::TIME_STRETCH });
    addFrame(properties, "fermata", &lists.fermatas, { Pid::TIME_STRETCH });
    addFrame(properties, "breath", &lists.breaths, { Pid::PAUSE });
    addFrame(properties, "glissando", &lists.glissandos, { Pid::GLISS_STYLE });
    addFrame(properties, "tempochange", &lists.tempoChanges, { Pid::TEMPO_CHANGE_FACTOR, Pid::TEMPO_EASING_METHOD });
    if (lists.parts) {
        addFrame(properties, "parts", &lists.partLinks, { Pid::POSITION_LINKED_TO_MASTER, Pid::APPEARANCE_LINKED_TO_MASTER });
        addFrame(properties, "parts", &lists.partTexts, { Pid::TEXT_LINKED_TO_MASTER });
        addFrame(properties, "parts", &lists.partExcludes, { Pid::EXCLUDE_FROM_OTHER_PARTS });
    }
    if (lists.text) {
        addFrame(properties, "text", &lists.texts, { Pid::FONT_FACE, Pid::FONT_STYLE, Pid::FONT_SIZE, Pid::TEXT_LINE_SPACING, Pid::POSITION,
                                                      Pid::MUSIC_SYMBOL_SIZE, Pid::MUSICAL_SYMBOLS_SCALE, Pid::SIZE_SPATIUM_DEPENDENT,
                                                      Pid::TEXT_STYLE, Pid::PLACEMENT });
        addFrame(properties, "text", &lists.texts, TEXT_FRAME_PIDS);
        properties.push_back({ "text", Pid::ALIGN, &lists.texts, &lists.texts, "alignH", 1 });
        properties.push_back({ "text", Pid::ALIGN, &lists.texts, &lists.texts, "alignV", 2 });
        properties.push_back({ "text", Pid::TEXT_SCRIPT_ALIGN, &lists.texts, &lists.texts, "script" });
    }
    return properties;
}

//! The property's name in the page's actions and in inspectorJson
std::string keyOf(const Property& property)
{
    const std::string name = property.name ? property.name : propertyName(property.pid);
    return *property.group ? std::string(property.group) + "/" + name : name;
}

const Property* findProperty(const std::vector<Property>& properties, const std::string& key)
{
    for (const Property& property : properties) {
        if (keyOf(property) == key) {
            return &property;
        }
    }
    return nullptr;
}

const char* jsonBool(bool value)
{
    return value ? "true" : "false";
}

//! A number as JSON
std::string number(double value)
{
    if (!std::isfinite(value)) {
        return "0";
    }
    char text[32];
    std::snprintf(text, sizeof(text), "%.10g", value == 0.0 ? 0.0 : value);
    return text;
}

//! DataFormatter::roundDouble (String::number(val, 2).toDouble)
double roundDouble(double value)
{
    char text[64];
    std::snprintf(text, sizeof(text), "%.2f", value);
    return std::strtod(text, nullptr);
}

double pointScale(Pid pid, const EngravingItem* element)
{
    const bool spatium = pid == Pid::OFFSET ? element->offsetIsSpatiumDependent() : element->sizeIsSpatiumDependent();
    return spatium ? element->spatium() : DPMM;
}

//! A text as JSON
std::string jsonString(const std::string& text)
{
    std::string json = "\"";
    for (const char c : text) {
        if (c == '"' || c == '\\') {
            json += '\\';
            json += c;
        } else if (static_cast<unsigned char>(c) < 0x20) {
            char code[8];
            std::snprintf(code, sizeof(code), "\\u%04x", static_cast<unsigned>(static_cast<unsigned char>(c)));
            json += code;
        } else {
            json += c;
        }
    }
    return json + "\"";
}

//! Whether the model shows the number to two decimals (formatDoubleFunc, or a rounding of its own)
bool roundedPid(Pid pid)
{
    switch (pid) {
    case Pid::LEADING_SPACE:
    case Pid::STAFF_YOFFSET:
    case Pid::LINE_DISTANCE:
    case Pid::MIN_DISTANCE:
    case Pid::LINE_WIDTH:
    case Pid::USER_LEN:
    case Pid::GROW_LEFT:
    case Pid::GROW_RIGHT:
    case Pid::BOX_HEIGHT:
    case Pid::BOX_WIDTH:
    case Pid::TOP_GAP:
    case Pid::BOTTOM_GAP:
    case Pid::SPACE:
    case Pid::PAUSE:
    case Pid::FRET_FRAME_COLUMN_GAP:
    case Pid::FRET_FRAME_ROW_GAP:
    case Pid::DASH_LINE_LEN:
    case Pid::DASH_GAP_LEN:
    case Pid::HAIRPIN_HEIGHT:
    case Pid::HAIRPIN_CONT_HEIGHT:
    case Pid::TEMPO:
    case Pid::TEXT_LINE_SPACING:
    case Pid::FRAME_WIDTH:
    case Pid::FRAME_PADDING:
    case Pid::FRAME_ROUND:
    case Pid::TUNING:
    case Pid::TIME_STRETCH:
    case Pid::IMAGE_HEIGHT:
    case Pid::IMAGE_WIDTH:
    case Pid::MAG:
        return true;
    default:
        return false;
    }
}

//! Item L10h6: OrnamentTypes::BasicInterval, from 1: the seconds' types
const IntervalType BASIC_INTERVALS[] = { IntervalType::AUTO, IntervalType::MAJOR, IntervalType::MINOR, IntervalType::AUGMENTED };

//! Whether the panel shows the property in percent (item L10h4: a fermata's time stretch, not an arpeggio's)
bool percentPid(Pid pid, const EngravingItem* element)
{
    if (pid == Pid::TIME_STRETCH) {
        return element->isFermata();
    }
    if (pid == Pid::MAG) {
        //! (item L10h6: not a tremolo bar's)
        return element->type() != ElementType::TREMOLOBAR;
    }
    return pid == Pid::HARMONY_BASS_SCALE || pid == Pid::TEMPO_CHANGE_FACTOR || pid == Pid::USER_STRETCH || pid == Pid::FRET_FRAME_TEXT_SCALE || pid == Pid::FRET_FRAME_DIAGRAM_SCALE
           || pid == Pid::MUSICAL_SYMBOLS_SCALE || pid == Pid::SYMBOLS_SIZE;
}

//! AbstractInspectorModel::valueFromElementUnits, then the model's conversion (formatDoubleFunc for the leading space
//! and the minimum distance; the measure width in percent), as JSON; "" for a value the panel does not show
std::string shownValue(Pid pid, const PropertyValue& value, const EngravingItem* element, int part)
{
    if (!value.isValid()) {
        return "";
    }
    //! Item L10h3: TextSettingsModel::loadProperties: what differs inside a text is undefined, and can still be set
    if ((pid == Pid::FONT_FACE && value.value<String>() == TextBase::UNDEFINED_FONT_FAMILY)
        || (pid == Pid::FONT_SIZE && value.toReal() == TextBase::UNDEFINED_FONT_SIZE)
        || ((pid == Pid::FONT_STYLE || pid == Pid::TEXT_SCRIPT_ALIGN) && value.toInt() == -1)) {
        return "null";
    }
    if (pid == Pid::VERSE) {
        return std::to_string(value.toInt() + 1);
    }
    //! (item L10f2: FretDiagramSettingsModel: the fret number from 1)
    if (pid == Pid::FRET_OFFSET) {
        return std::to_string(value.toInt() + 1);
    }
    double real = 0.0;
    switch (value.type()) {
    case P_TYPE::ALIGN: {
        const Align align = value.value<Align>();
        return std::to_string(part == 2 ? static_cast<int>(align.vertical) : static_cast<int>(align.horizontal));
    }
    case P_TYPE::INT_VEC: {
        std::string list;
        for (const int i : value.value<std::vector<int> >()) {
            list += (list.empty() ? "" : ",") + std::to_string(i);
        }
        return jsonString(list);
    }
    case P_TYPE::ORNAMENT_INTERVAL: {
        //! Item L10h6: OrnamentSettingsModel::loadProperties
        const OrnamentInterval interval = value.value<OrnamentInterval>();
        if (part == INTERVAL_STEP) {
            return std::to_string(static_cast<int>(interval.step));
        }
        if (part == INTERVAL_TYPE) {
            return std::to_string(static_cast<int>(interval.type));
        }
        const auto found = std::find(std::begin(BASIC_INTERVALS), std::end(BASIC_INTERVALS), interval.type);
        const bool basic = interval.step == IntervalStep::SECOND && found != std::end(BASIC_INTERVALS);
        return std::to_string(basic ? found - std::begin(BASIC_INTERVALS) + 1 : 0);
    }
    case P_TYPE::PITCH_VALUES: {
        //! Item L10h6: a tremolo bar's curve: "<time>,<pitch>[,1 with vibrato];..."
        std::string points;
        for (const PitchValue& point : value.value<PitchValues>()) {
            points += (points.empty() ? "" : ";") + std::to_string(point.time) + "," + std::to_string(point.pitch)
                      + (point.vibrato ? ",1" : "");
        }
        return jsonString(points);
    }
    case P_TYPE::TEMPO:
        real = value.value<BeatsPerSecond>().toBPM().val;
        break;
    case P_TYPE::BOOL:
        return value.toBool() ? "true" : "false";
    case P_TYPE::INT:
        //! (item L10h4: NotePlaybackModel::loadProperties: a velocity of 0 shows as 64)
        return std::to_string(pid == Pid::USER_VELOCITY && value.toInt() == 0 ? 64 : value.toInt());
    case P_TYPE::SIZE_T:
        return std::to_string(value.toInt());
    case P_TYPE::STRING:
        return jsonString(value.value<String>().toStdString());
    case P_TYPE::PAIR_REAL: {
        //! BeamSettingsModel::loadBeamHeightProperties
        const PairF pair = value.value<PairF>();
        return number(std::round((part == 2 ? pair.second : pair.first) * 100) / 100);
    }
    case P_TYPE::SCALE: {
        const ScaleF scale = value.value<ScaleF>();
        return number(roundDouble(part == 2 ? scale.height() : scale.width()));
    }
    case P_TYPE::POINT: {
        const PointF point = value.value<PointF>() / pointScale(pid, element);
        return "[" + number(point.x()) + ", " + number(point.y()) + "]";
    }
    case P_TYPE::COLOR: {
        const Color color = value.value<Color>();
        char text[16];
        if (color.alpha() == 255) {
            std::snprintf(text, sizeof(text), "\"#%02x%02x%02x\"", color.red(), color.green(), color.blue());
        } else {
            std::snprintf(text, sizeof(text), "\"#%02x%02x%02x%02x\"", color.red(), color.green(), color.blue(), color.alpha());
        }
        return text;
    }
    case P_TYPE::MILLIMETRE:
        real = Spatium::fromMM(value.toReal(), element->spatium()).val();
        break;
    case P_TYPE::SPATIUM:
        real = value.value<Spatium>().val();
        break;
    case P_TYPE::REAL:
        real = value.toReal();
        break;
    default:
        //! (the enums: directions, notehead groups, beam types...)
        return value.isEnum() ? std::to_string(value.toInt()) : std::string();
    }
    if (pid == Pid::TEMPO_CHANGE_FACTOR) {
        //! GradualTempoChangePlaybackModel::loadProperties: a whole percent
        real = std::trunc(roundDouble(real * 100));
    } else if (percentPid(pid, element)) {
        real = roundDouble(real) * 100;
    } else if (roundedPid(pid)) {
        real = roundDouble(real);
    }
    return number(real);
}

//! The value the panel shows for a property on `items` (AbstractInspectorModel::loadPropertyItem)
struct Shown {
    std::string value;
    bool enabled = false;
    bool undefined = false;
    bool modified = false;
};

Shown shownOf(Pid pid, const Items& items, int part = 0)
{
    Shown shown;
    for (const EngravingItem* element : items) {
        const std::string current = shownValue(pid, element->getProperty(pid), element, part);
        if (current.empty()) {
            continue;
        }
        const std::string defaultValue = shownValue(pid, element->propertyDefault(pid), element, part);
        if (!shown.enabled) {
            shown.enabled = true;
            shown.value = current;
        } else if (!shown.undefined && shown.value != current) {
            shown.undefined = true;
        }
        if (!shown.modified && (element->propertyFlags(pid) == PropertyFlags::UNSTYLED || current != defaultValue)) {
            shown.modified = true;
        }
        if (shown.undefined && shown.modified) {
            break;
        }
    }
    return shown;
}

//! AbstractInspectorModel::styleIdByPropertyId: the style of the first element of the model's list that has one
Sid styleOf(Pid pid, const Items& model)
{
    for (const EngravingItem* element : model) {
        const Sid sid = element->getPropertyStyle(pid);
        if (sid != Sid::NOSTYLE) {
            return sid;
        }
    }
    return Sid::NOSTYLE;
}

bool parseNumber(const std::string& text, double& value)
{
    char* end = nullptr;
    value = std::strtod(text.c_str(), &end);
    return end != text.c_str() && *end == '\0' && std::isfinite(value);
}

bool parsePoint(const std::string& text, PointF& point)
{
    const size_t comma = text.find(',');
    double x = 0.0;
    double y = 0.0;
    if (comma == std::string::npos || !parseNumber(text.substr(0, comma), x) || !parseNumber(text.substr(comma + 1), y)) {
        return false;
    }
    point = PointF(x, y);
    return true;
}

bool parseColor(const std::string& text, Color& color)
{
    if ((text.size() != 7 && text.size() != 9) || text[0] != '#') {
        return false;
    }
    int parts[4] = { 0, 0, 0, 255 };
    for (size_t i = 0; i * 2 + 1 < text.size(); ++i) {
        char* end = nullptr;
        const std::string hex = text.substr(1 + i * 2, 2);
        parts[i] = static_cast<int>(std::strtol(hex.c_str(), &end, 16));
        if (end != hex.c_str() + 2) {
            return false;
        }
    }
    color = Color(parts[0], parts[1], parts[2], parts[3]);
    return true;
}

//! Item L10h6: a curve's points, as shownValue gives them; false for a text that is not one
bool parsePoints(const std::string& text, std::vector<std::vector<int> >& points)
{
    points.clear();
    for (size_t from = 0; from <= text.size();) {
        const size_t end = std::min(text.find(';', from), text.size());
        std::vector<int> point;
        for (size_t at = from; at <= end;) {
            const size_t comma = std::min(text.find(',', at), end);
            double real = 0.0;
            if (!parseNumber(text.substr(at, comma - at), real) || real != std::floor(real) || std::abs(real) > 100000) {
                return false;
            }
            point.push_back(static_cast<int>(real));
            at = comma + 1;
        }
        if (point.size() < 2 || point.size() > 3) {
            return false;
        }
        points.push_back(point);
        from = end + 1;
    }
    return !points.empty();
}

//! A whole number from `min` to `max`, as the enum E's value
template<typename E>
bool parseEnum(const std::string& text, int min, int max, PropertyValue& out)
{
    double real = 0.0;
    if (!parseNumber(text, real) || real != std::floor(real) || real < min || real > max) {
        return false;
    }
    out = PropertyValue(static_cast<E>(static_cast<int>(real)));
    return true;
}

//! AbstractInspectorModel::valueToElementUnits, after the model's own conversion (the measure width from percent)
bool elementValue(Pid pid, const std::string& text, const EngravingItem* element, PropertyValue& out)
{
    double real = 0.0;
    switch (propertyType(pid)) {
    case P_TYPE::BOOL:
        if (text != "0" && text != "1") {
            return false;
        }
        out = PropertyValue(text == "1");
        return true;
    case P_TYPE::INT:
        if (!parseNumber(text, real) || real != std::floor(real) || real < INT_MIN || real > INT_MAX) {
            return false;
        }
        //! (item L10h3: the verses from 1)
        //! (item L10f2: and a diagram's fret number)
        out = PropertyValue(static_cast<int>(real) - (pid == Pid::VERSE || pid == Pid::FRET_OFFSET ? 1 : 0));
        //! (item L10f2: the limits of a fretboard diagram's fields, whose numbers the layout draws)
        switch (pid) {
        case Pid::VERSE: return real >= 1;
        case Pid::FRET_STRINGS: return real >= 1 && real <= 12;
        case Pid::FRET_FRETS:
        case Pid::FRET_OFFSET: return real >= 1 && real <= 24;
        default: return true;
        }
    case P_TYPE::POINT: {
        PointF point;
        if (!parsePoint(text, point)) {
            return false;
        }
        out = PropertyValue(point * pointScale(pid, element));
        return true;
    }
    case P_TYPE::COLOR: {
        Color color;
        if (!parseColor(text, color)) {
            return false;
        }
        out = PropertyValue(color);
        return true;
    }
    case P_TYPE::MILLIMETRE:
        if (!parseNumber(text, real)) {
            return false;
        }
        out = PropertyValue(Spatium(real).toMM(element->spatium()));
        return true;
    case P_TYPE::SPATIUM:
        if (!parseNumber(text, real)) {
            return false;
        }
        out = PropertyValue(Spatium(real));
        return true;
    case P_TYPE::REAL:
        if (!parseNumber(text, real)) {
            return false;
        }
        if (pid == Pid::FONT_SIZE && !(real >= 1.0 && real <= 99.0)) {
            return false;
        }
        out = PropertyValue(percentPid(pid, element) ? real / 100 : real);
        return true;
    case P_TYPE::TEMPO:
        if (!parseNumber(text, real) || real <= 0) {
            return false;
        }
        out = PropertyValue(BeatsPerSecond::fromBPM(BeatsPerMinute(real)));
        return true;
    case P_TYPE::INT_VEC: {
        //! (valueToElementUnits: the numbers between the commas, what is not one left out)
        std::vector<int> list;
        for (size_t from = 0; from <= text.size();) {
            const size_t comma = std::min(text.find(',', from), text.size());
            std::string item = text.substr(from, comma - from);
            item.erase(item.find_last_not_of(" \t") + 1);
            if (parseNumber(item, real) && real == std::floor(real) && std::abs(real) < INT_MAX) {
                list.push_back(static_cast<int>(real));
            }
            from = comma + 1;
        }
        out = PropertyValue(list);
        return true;
    }
    case P_TYPE::ORNAMENT_INTERVAL:
        //! Item L10h6: OrnamentSettingsModel's onIntervalChanged
        if (text.size() != 1 || text[0] < '1' || text[0] > '4') {
            return false;
        }
        out = PropertyValue(OrnamentInterval(IntervalStep::SECOND, BASIC_INTERVALS[text[0] - '1']));
        return true;
    case P_TYPE::ORNAMENT_SHOW_ACCIDENTAL:
        return parseEnum<OrnamentShowAccidental>(text, int(OrnamentShowAccidental::DEFAULT), int(OrnamentShowAccidental::ALWAYS), out);
    case P_TYPE::PITCH_VALUES: {
        std::vector<std::vector<int> > points;
        if (!parsePoints(text, points)) {
            return false;
        }
        PitchValues values;
        for (const std::vector<int>& point : points) {
            values.push_back(PitchValue(point[0], point[1], point.size() > 2 && point[2] != 0));
        }
        out = PropertyValue(values);
        return true;
    }
    case P_TYPE::ALIGN: {
        PointF pair;
        if (!parsePoint(text, pair) || pair.x() < 0 || pair.x() > int(AlignH::JUSTIFY) || pair.y() < 0 || pair.y() > int(AlignV::BASELINE)) {
            return false;
        }
        out = PropertyValue(Align(static_cast<AlignH>(static_cast<int>(pair.x())), static_cast<AlignV>(static_cast<int>(pair.y()))));
        return true;
    }
    case P_TYPE::ALIGN_H:
        return parseEnum<AlignH>(text, int(AlignH::LEFT), int(AlignH::JUSTIFY), out);
    case P_TYPE::LINE_TYPE:
        return parseEnum<LineType>(text, int(LineType::SOLID), int(LineType::DOTTED), out);
    case P_TYPE::HOOK_TYPE:
        return parseEnum<HookType>(text, int(HookType::NONE), int(HookType::ROSETTE), out);
    case P_TYPE::SLUR_STYLE_TYPE:
        return parseEnum<SlurStyleType>(text, int(SlurStyleType::Solid), int(SlurStyleType::WideDashed), out);
    case P_TYPE::TIE_PLACEMENT:
        return parseEnum<TiePlacement>(text, int(TiePlacement::AUTO), int(TiePlacement::OUTSIDE), out);
    case P_TYPE::GLISS_TYPE:
        return parseEnum<GlissandoType>(text, int(GlissandoType::STRAIGHT), int(GlissandoType::WAVY), out);
    case P_TYPE::GLISS_STYLE:
        return parseEnum<GlissandoStyle>(text, int(GlissandoStyle::CHROMATIC), int(GlissandoStyle::PORTAMENTO), out);
    case P_TYPE::CHANGE_METHOD:
        return parseEnum<ChangeMethod>(text, int(ChangeMethod::NORMAL), int(ChangeMethod::EASE_IN_OUT), out);
    case P_TYPE::VOICE_ASSIGNMENT:
        return parseEnum<VoiceAssignment>(text, int(VoiceAssignment::ALL_VOICE_IN_INSTRUMENT), int(VoiceAssignment::CURRENT_VOICE_ONLY), out);
    case P_TYPE::TEXT_STYLE:
        return parseEnum<TextStyleType>(text, int(TextStyleType::DEFAULT) + 1, int(TextStyleType::TEXT_TYPES) - 1, out);
    case P_TYPE::SIZE_T:
        if (!parseNumber(text, real) || real != std::floor(real) || real < 0 || real > INT_MAX) {
            return false;
        }
        out = PropertyValue(static_cast<size_t>(real));
        return true;
    case P_TYPE::STRING:
        out = PropertyValue(String::fromStdString(text));
        return true;
    case P_TYPE::PAIR_REAL:
    case P_TYPE::SCALE: {
        PointF pair;
        if (!parsePoint(text, pair)) {
            return false;
        }
        out = propertyType(pid) == P_TYPE::SCALE ? PropertyValue(ScaleF(pair.x(), pair.y())) : PropertyValue(PairF(pair.x(), pair.y()));
        return true;
    }
    case P_TYPE::BARLINE_TYPE:
        //! (BarLineType's are flags: one of them)
        return parseEnum<BarLineType>(text, int(BarLineType::NORMAL), int(BarLineType::DOUBLE_HEAVY), out)
               && (out.toInt() & (out.toInt() - 1)) == 0;
    case P_TYPE::KEY_MODE:
        return parseEnum<KeyMode>(text, int(KeyMode::UNKNOWN), int(KeyMode::LOCRIAN), out);
    case P_TYPE::CLEF_TO_BARLINE_POS:
        return parseEnum<ClefToBarlinePosition>(text, int(ClefToBarlinePosition::AUTO), int(ClefToBarlinePosition::AFTER), out);
    case P_TYPE::AUTO_CUSTOM_HIDE:
        return parseEnum<AutoCustomHide>(text, int(AutoCustomHide::AUTO), int(AutoCustomHide::HIDE), out);
    case P_TYPE::PLACEMENT_V:
        return parseEnum<PlacementV>(text, int(PlacementV::ABOVE), int(PlacementV::BELOW), out);
    case P_TYPE::ORIENTATION:
        return parseEnum<Orientation>(text, int(Orientation::VERTICAL), int(Orientation::HORIZONTAL), out);
    case P_TYPE::DIRECTION_V:
        return parseEnum<DirectionV>(text, int(DirectionV::AUTO), int(DirectionV::DOWN), out);
    case P_TYPE::DIRECTION_H:
        return parseEnum<DirectionH>(text, int(DirectionH::AUTO), int(DirectionH::RIGHT), out);
    case P_TYPE::AUTO_ON_OFF:
        return parseEnum<AutoOnOff>(text, int(AutoOnOff::AUTO), int(AutoOnOff::OFF), out);
    case P_TYPE::BEAM_MODE:
        return parseEnum<BeamMode>(text, int(BeamMode::AUTO), int(BeamMode::MID), out);
    case P_TYPE::NOTEHEAD_GROUP:
        //! (NoteheadGroupsModel: those before HEAD_DO_WALKER)
        return parseEnum<NoteHeadGroup>(text, int(NoteHeadGroup::HEAD_NORMAL), int(NoteHeadGroup::HEAD_DO_WALKER) - 1, out);
    case P_TYPE::NOTEHEAD_TYPE:
        return parseEnum<NoteHeadType>(text, int(NoteHeadType::HEAD_AUTO), int(NoteHeadType::HEAD_BREVIS), out);
    case P_TYPE::NOTEHEAD_SCHEME:
        return parseEnum<NoteHeadScheme>(text, int(NoteHeadScheme::HEAD_AUTO), int(NoteHeadScheme::HEAD_SHAPE_NOTE_7_WALKER), out);
    case P_TYPE::PARENTHESES_MODE:
        //! (the panel's choices: normal, or with both)
        return (text == "0" || text == "3") && parseEnum<ParenthesesMode>(text, 0, 3, out);
    default:
        return false;
    }
}

//! The value as the style's type (PropertyValue::fromQVariant(newValue, MStyle::valueType(sid)) of the value shown;
//! the measure width from percent, AppearanceSettingsModel's style callback)
bool styleValue(Sid sid, Pid pid, const std::string& shown, PropertyValue& out)
{
    double real = 0.0;
    const P_TYPE type = MStyle::valueType(sid);
    if (type == P_TYPE::POINT) {
        if (shown.size() < 2 || shown.front() != '[' || shown.back() != ']') {
            return false;
        }
        PointF point;
        if (!parsePoint(shown.substr(1, shown.size() - 2), point)) {
            return false;
        }
        out = PropertyValue(point);
        return true;
    }
    if (type == P_TYPE::COLOR) {
        Color color;
        if (shown.size() < 2 || !parseColor(shown.substr(1, shown.size() - 2), color)) {
            return false;
        }
        out = PropertyValue(color);
        return true;
    }
    if (type == P_TYPE::BOOL) {
        out = PropertyValue(shown == "true");
        return shown == "true" || shown == "false";
    }
    if (!parseNumber(shown, real)) {
        return false;
    }
    //! Item L10f2: the enums a fretboard diagram's style has
    if (type == P_TYPE::PLACEMENT_V) {
        return parseEnum<PlacementV>(shown, int(PlacementV::ABOVE), int(PlacementV::BELOW), out);
    }
    if (type == P_TYPE::ORIENTATION) {
        return parseEnum<Orientation>(shown, int(Orientation::VERTICAL), int(Orientation::HORIZONTAL), out);
    }
    if (pid == Pid::USER_STRETCH || pid == Pid::HARMONY_BASS_SCALE || sid == Sid::fretMag) {
        real /= 100;
    }
    switch (type) {
    case P_TYPE::INT: out = PropertyValue(static_cast<int>(real));
        return true;
    case P_TYPE::SPATIUM: out = PropertyValue(Spatium(real));
        return true;
    case P_TYPE::MILLIMETRE: out = PropertyValue(Millimetre(real));
        return true;
    case P_TYPE::REAL: out = PropertyValue(real);
        return true;
    default:
        return false;
    }
}

//! AbstractInspectorModel::setPropertyValue ("Edit %1": each element's property unstyled)
void setPropertyValue(Score* score, const Items& items, Pid pid, const std::string& text)
{
    score->startCmd(TranslatableString("undoableAction", "Edit %1").arg(propertyUserName(pid)));
    for (EngravingItem* item : items) {
        PropertyValue value;
        if (!elementValue(pid, text, item, value)) {
            continue;
        }
        PropertyFlags flags = item->propertyFlags(pid);
        if (flags == PropertyFlags::STYLED) {
            flags = PropertyFlags::UNSTYLED;
        }
        item->undoChangeProperty(pid, value, flags);
    }
    score->endCmd();
}

//! The elements of the stacking order's page (AppearanceSettingsModel::page and allElementsInPage)
Page* arrangePage(const Items& arrange)
{
    return toPage(arrange.front()->findAncestor(ElementType::PAGE));
}

//! AppearanceSettingsModel::allOverlappingElements
std::vector<EngravingItem*> overlapping(const Items& arrange)
{
    RectF bbox = arrange.front()->pageBoundingRect();
    for (const EngravingItem* element : arrange) {
        bbox |= element->pageBoundingRect();
    }
    if (bbox.width() == 0 || bbox.height() == 0) {
        return arrangePage(arrange)->elements();
    }
    return arrangePage(arrange)->items(bbox);
}

//! AppearanceSettingsModel's pushBackwardsInOrder, pushForwardsInOrder, pushToBackInOrder and pushToFrontInOrder: the
//! new stacking order, or false for a direction that is not theirs
bool arrangeZ(const Items& arrange, const std::string& direction, int& newZ)
{
    if (direction == "backwards" || direction == "forwards") {
        std::vector<EngravingItem*> elements = overlapping(arrange);
        if (elements.empty()) {
            return false;
        }
        std::sort(elements.begin(), elements.end(), elementLessThan);
        const int count = static_cast<int>(elements.size());
        if (direction == "backwards") {
            const int minZ = (*std::min_element(arrange.begin(), arrange.end(), elementLessThan))->z();
            int i = 0;
            for (; i < count; i++) {
                if (elements[i]->z() == minZ) {
                    break;
                }
            }
            const int behindZ = elements[std::clamp(i - 1, 0, count - 1)]->z();
            newZ = behindZ <= -INT_MAX + REARRANGE_ORDER_STEP ? behindZ : behindZ - REARRANGE_ORDER_STEP;
        } else {
            const int maxZ = (*std::max_element(arrange.begin(), arrange.end(), elementLessThan))->z();
            int i = count - 1;
            for (; i > 0; i--) {
                if (elements[i]->z() == maxZ) {
                    break;
                }
            }
            const int frontZ = elements[std::min(i + 1, count - 1)]->z();
            newZ = frontZ >= INT_MAX - REARRANGE_ORDER_STEP ? frontZ : frontZ + REARRANGE_ORDER_STEP;
        }
        return true;
    }
    if (direction != "back" && direction != "front") {
        return false;
    }
    std::vector<EngravingItem*> elements = arrangePage(arrange)->elements();
    if (elements.empty()) {
        return false;
    }
    if (direction == "back") {
        //! (the elements at -INT_MAX, as TimeTickAnchor, are not the minimum)
        EngravingItem* minElement = *std::min_element(elements.begin(), elements.end(),
                                                      [](const EngravingItem* const e1, const EngravingItem* const e2) {
            if (e1->z() == -INT_MAX) {
                return false;
            } else if (e2->z() == -INT_MAX) {
                return true;
            }
            return elementLessThan(e1, e2);
        });
        const int minZ = minElement->z();
        const bool own = std::find(arrange.begin(), arrange.end(), minElement) != arrange.end();
        newZ = own || minZ <= -INT_MAX + REARRANGE_ORDER_STEP ? minZ : minZ - REARRANGE_ORDER_STEP;
    } else {
        //! (the elements at INT_MAX, as SoundFlag, are not the maximum)
        EngravingItem* maxElement = *std::max_element(elements.begin(), elements.end(),
                                                      [](const EngravingItem* const e1, const EngravingItem* const e2) {
            if (e2->z() == INT_MAX) {
                return false;
            } else if (e1->z() == INT_MAX) {
                return true;
            }
            return elementLessThan(e1, e2);
        });
        const int maxZ = maxElement->z();
        const bool own = std::find(arrange.begin(), arrange.end(), maxElement) != arrange.end();
        newZ = own || maxZ >= INT_MAX - REARRANGE_ORDER_STEP ? maxZ : maxZ + REARRANGE_ORDER_STEP;
    }
    return true;
}

//! StemSettingsModel::onStemDirectionChanged: the beam's direction for a stem under one
void setStemDirection(Score* score, const Items& stems, const PropertyValue& direction)
{
    score->startCmd(TranslatableString("undoableAction", "Change stem direction"));
    for (EngravingItem* stem : stems) {
        EngravingItem* root = stem;
        if (Beam* beam = toStem(stem)->chord()->beam()) {
            root = beam;
        }
        root->undoChangeProperty(Pid::STEM_DIRECTION, direction);
    }
    score->endCmd();
}

//! NoteheadSettingsModel's m_hasHeadParentheses: the selection's notes, as Shift+9's
void setHeadParentheses(Score* score, bool add)
{
    score->startCmd(add ? TranslatableString("undoableAction", "Add notehead parentheses")
                    : TranslatableString("undoableAction", "Remove notehead parentheses"));
    if (add) {
        score->cmdAddParenthesesToNotes();
    } else {
        score->cmdRemoveParenthesesFromNotes();
    }
    score->endCmd();
}

//! Item L10h2: VerticalFrameSettingsModel::onFrameHeightSet: a height given, the frame no longer sizes itself
void setFrameHeight(Score* score, const Items& boxes, const std::string& text)
{
    score->startCmd(TranslatableString("undoableAction", "Edit %1").arg(propertyUserName(Pid::BOX_HEIGHT)));
    for (EngravingItem* box : boxes) {
        PropertyValue value;
        if (!elementValue(Pid::BOX_HEIGHT, text, box, value)) {
            continue;
        }
        box->undoChangeProperty(Pid::BOX_AUTOSIZE, PropertyValue(false));
        PropertyFlags flags = box->propertyFlags(Pid::BOX_HEIGHT);
        if (flags == PropertyFlags::STYLED) {
            flags = PropertyFlags::UNSTYLED;
        }
        box->undoChangeProperty(Pid::BOX_HEIGHT, value, flags);
    }
    score->endCmd();
}

//! Item L10h2: BarlineSettingsModel::setSpanIntervalAsStaffDefault
void setStaffDefault(Score* score, const Items& barlines)
{
    const Shown span = shownOf(Pid::BARLINE_SPAN, barlines);
    const Shown from = shownOf(Pid::BARLINE_SPAN_FROM, barlines);
    const Shown to = shownOf(Pid::BARLINE_SPAN_TO, barlines);
    //! (a value undefined is false or 0, as its QVariant is)
    const auto whole = [](const Shown& shown) {
        return shown.undefined ? 0 : std::atoi(shown.value.c_str());
    };
    score->startCmd(TranslatableString("undoableAction", "Set barline span interval as staff default"));
    std::set<const Staff*> staves;
    for (EngravingItem* item : barlines) {
        BarLine* barline = toBarLine(item);
        Staff* staff = barline->staff();
        if (staves.insert(staff).second) {
            staff->undoChangeProperty(Pid::STAFF_BARLINE_SPAN, PropertyValue(!span.undefined && span.value == "true"));
            staff->undoChangeProperty(Pid::STAFF_BARLINE_SPAN_FROM, PropertyValue(whole(from)));
            staff->undoChangeProperty(Pid::STAFF_BARLINE_SPAN_TO, PropertyValue(whole(to)));
        }
        if (barline->barLineType() == BarLineType::NORMAL) {
            barline->setGenerated(true);
        }
    }
    score->endCmd();
}

//! Item L10h6: OrnamentSettingsModel::setIntervalStep and setIntervalType
bool setOrnamentInterval(Score* score, const Items& ornaments, int part, const std::string& text)
{
    const bool isStep = part == INTERVAL_STEP;
    const int last = isStep ? int(IntervalStep::OCTAVE) : int(IntervalType::DIMINISHED);
    if (text.size() != 1 || text[0] < '0' || text[0] - '0' > last) {
        return false;
    }
    score->startCmd(isStep ? TranslatableString("undoableAction", "Set ornament interval step")
                    : TranslatableString("undoableAction", "Set ornament interval type"));
    for (EngravingItem* item : ornaments) {
        OrnamentInterval interval = toOrnament(item)->intervalAbove();
        if (isStep) {
            interval.step = static_cast<IntervalStep>(std::atoi(text.c_str()));
            if (interval.isPerfect() && (interval.type == IntervalType::MAJOR || interval.type == IntervalType::MINOR)) {
                interval.type = IntervalType::PERFECT;
            } else if (!interval.isPerfect() && interval.type == IntervalType::PERFECT) {
                interval.type = IntervalType::AUTO;
            }
        } else {
            interval.type = static_cast<IntervalType>(std::atoi(text.c_str()));
        }
        item->undoChangeProperty(Pid::INTERVAL_ABOVE, interval);
    }
    score->endCmd();
    return true;
}

//! Item L10h6: BendSettingsModel::guitarBend, and isHold
GuitarBend* guitarBendOf(EngravingItem* item)
{
    return item->isGuitarBendHoldSegment() ? toGuitarBendHoldSegment(item)->guitarBendHold()->guitarBend()
           : toGuitarBendSegment(item)->guitarBend();
}

//! A point of a bend's curve (BendTypes's CurvePoint): which ways it moves ("" none, "h", "v" or "b" both), and which of
//! the curve's it is (0 none, 1 the start, 2 the middle, 3 the end)
struct CurvePoint {
    int time = 0;
    int pitch = 0;
    const char* moves = "";
    bool dashed = false;
    int name = 0;
    bool limited = true;
    bool generated = false;
};

constexpr int CURVE_MAX_TIME = 60;

int bendAmountToCurvePitch(int amount)
{
    return amount / 4 * 100 + amount % 4 * 25;
}

int curvePitchToBendAmount(int pitch)
{
    return pitch / 100 * 4 + pitch % 100 / 25;
}

//! BendSettingsModel::loadBendCurve, of the first bend
std::vector<CurvePoint> bendCurve(const Items& bends)
{
    if (bends.empty()) {
        return {};
    }
    GuitarBend* bend = guitarBendOf(bends.front());
    if (!bend) {
        return {};
    }
    int endPitch = bendAmountToCurvePitch(bend->totBendAmountIncludingPrecedingBends());
    int startPitch = endPitch - bendAmountToCurvePitch(bend->bendAmountInQuarterTones());
    if (bends.front()->isGuitarBendHoldSegment()) {
        return { { 0, endPitch, "", false, 0, true, true }, { CURVE_MAX_TIME, endPitch, "", true } };
    }
    if (!bend->isDive()) {
        endPitch = std::max(endPitch, 0);
    } else if (bend->bendType() == GuitarBendType::SCOOP) {
        std::swap(startPitch, endPitch);
    }
    const int startTime = bend->startTimeFactor() * CURVE_MAX_TIME;
    const int endTime = bend->endTimeFactor() * CURVE_MAX_TIME;
    const int targetTime = bend->targetTimeFactor().has_value() ? bend->targetTimeFactor().value() * CURVE_MAX_TIME : endTime;
    switch (bend->bendType()) {
    case GuitarBendType::PRE_BEND:
    case GuitarBendType::PRE_DIVE:
        return { { 0, 0, "", false, 0, true, true }, { 0, endPitch, "", false, 0, true, true }, { endTime, endPitch, "v", true, 3 } };
    case GuitarBendType::DIP:
        return { { 0, startPitch, "", false, 0, true, true }, { startTime, startPitch, "h", true, 1 },
            { targetTime, endPitch, "b", false, 2, false }, { endTime, startPitch, "h", false, 1 },
            { CURVE_MAX_TIME, 0, "", true, 0, true, true } };
    case GuitarBendType::SLIGHT_BEND:
        return { { 0, startPitch, "", false, 0, true, true }, { startTime, startPitch, "h", true, 1 },
            { endTime, endPitch, "h", false, 3 }, { CURVE_MAX_TIME, endPitch, "", true, 0, true, true } };
    default:
        return { { 0, startPitch, "", false, 0, true, true }, { startTime, startPitch, "h", true, 1 },
            { endTime, endPitch, "b", false, 3, startPitch == 0 && !bend->isDive() },
            { CURVE_MAX_TIME, endPitch, "", true, 0, true, true } };
    }
}

//! BendSettingsModel::setBendCurve: the points as parsePoints gives them
bool setBendCurve(Score* score, const Items& bends, const std::string& text)
{
    const std::vector<CurvePoint> now = bendCurve(bends);
    std::vector<std::vector<int> > points;
    if (now.empty() || bends.front()->isGuitarBendHoldSegment() || !parsePoints(text, points) || points.size() != now.size()) {
        return false;
    }
    bool same = true;
    for (size_t i = 0; i < points.size(); ++i) {
        same = same && points[i][0] == now[i].time && points[i][1] == now[i].pitch;
    }
    if (same) {
        return true;
    }
    GuitarBend* bend = guitarBendOf(bends.front());
    const bool separateTarget = bend->bendType() == GuitarBendType::DIP;
    const size_t end = separateTarget ? 3 : 2;
    const size_t target = 2;
    score->startCmd(TranslatableString("undoableAction", "Edit bend curve"));
    if (points[target][1] != now[target].pitch) {
        bend->changeBendAmount(curvePitchToBendAmount(points[target][1]), curvePitchToBendAmount(points[1][1]));
    }
    bend->undoChangeProperty(Pid::BEND_START_TIME_FACTOR, static_cast<float>(points[1][0]) / CURVE_MAX_TIME);
    bend->undoChangeProperty(Pid::BEND_END_TIME_FACTOR, static_cast<float>(points[end][0]) / CURVE_MAX_TIME);
    if (separateTarget) {
        bend->undoChangeProperty(Pid::BEND_TARGET_TIME_FACTOR, static_cast<float>(points[target][0]) / CURVE_MAX_TIME);
    }
    score->endCmd();
    return true;
}

//! Item L10h6: the bends' section past its properties, null without it (BendSettingsModel's update... functions and
//! BendSettings.qml)
std::string bendJson(const Items& bends)
{
    if (bends.empty()) {
        return "null";
    }
    const auto all = [&bends](const std::function<bool(EngravingItem*)>& test) {
        return std::all_of(bends.begin(), bends.end(), test);
    };
    //! (of the bends themselves, not their hold lines)
    const auto tabBends = [&all](const std::function<bool(GuitarBendType)>& test) {
        return all([&test](EngravingItem* item) {
            return !item->isGuitarBendSegment() || (item->staffType() && item->staffType()->isTabStaff()
                                                    && test(toGuitarBendSegment(item)->guitarBend()->bendType()));
        });
    };
    const bool hold = all([](EngravingItem* item) {
        return item->isGuitarBendHoldSegment() && guitarBendOf(item)->bendType() != GuitarBendType::DIP;
    });
    const bool showHold = !hold && tabBends([](GuitarBendType type) { return type != GuitarBendType::DIP; });
    const bool tabPos = !hold && tabBends([](GuitarBendType type) { return type == GuitarBendType::DIVE || type == GuitarBendType::PRE_DIVE; });
    const bool tab = all([](EngravingItem* item) { return !item->staffType() || item->staffType()->isTabStaff(); });
    const bool dive = all([](EngravingItem* item) { return item->isGuitarBendSegment() && guitarBendOf(item)->isDive(); });
    const bool dip = all([](EngravingItem* item) {
        return item->isGuitarBendSegment() && guitarBendOf(item)->bendType() == GuitarBendType::DIP;
    });
    std::string curve;
    for (const CurvePoint& point : bendCurve(bends)) {
        curve += std::string(curve.empty() ? "" : ", ") + "{\"time\": " + std::to_string(point.time) + ", \"pitch\": "
                 + std::to_string(point.pitch) + ", \"moves\": \"" + point.moves + "\", \"dashed\": " + jsonBool(point.dashed)
                 + ", \"name\": " + std::to_string(point.name) + ", \"limited\": " + jsonBool(point.limited) + ", \"generated\": "
                 + jsonBool(point.generated) + "}";
    }
    return std::string("{\"hold\": ") + jsonBool(hold) + ", \"showHold\": " + jsonBool(showHold) + ", \"tabPos\": " + jsonBool(tabPos)
           + ", \"tab\": " + jsonBool(tab) + ", \"dive\": " + jsonBool(dive) + ", \"dip\": " + jsonBool(dip) + ", \"curve\": [" + curve
           + "]}";
}

//! Item L10h6: the chords of the first fretboard diagrams' frame (FretFrameChordListModel::load), null without one
std::string chordsJson(const Items& fboxes)
{
    if (fboxes.empty()) {
        return "null";
    }
    std::string json;
    for (const EngravingItem* item : toFBox(fboxes.front())->el()) {
        json += std::string(json.empty() ? "" : ", ") + "{\"title\": " + jsonString(toFretDiagram(item)->harmonyDisplayText().toStdString())
                + ", \"plain\": " + jsonString(toFretDiagram(item)->harmonyPlainText().toStdString())
                + ", \"visible\": " + jsonBool(item->visible()) + "}";
    }
    return "[" + json + "]";
}

//! Item L10h6: FretFrameChordListModel::setChordVisible ("<index>,<1 or 0>"), moveSelectionUp and moveSelectionDown
//! ("<first>,<count>"), and FretFrameChordsSettingsModel::resetList; false for args that are not theirs
bool chordsAction(Score* score, const Items& fboxes, const std::string& key, const std::string& text)
{
    if (fboxes.empty()) {
        return false;
    }
    FBox* box = toFBox(fboxes.front());
    const ElementList diagrams = box->el();
    if (key == CHORDS_RESET) {
        score->startCmd(TranslatableString("undoableAction", "Reset fretboard diagram legend chords list"));
        box->undoResetProperty(Pid::FRET_FRAME_DIAGRAMS_ORDER);
        for (EngravingItem* item : box->el()) {
            item->undoResetProperty(Pid::VISIBLE);
        }
        score->endCmd();
        return true;
    }
    const int size = static_cast<int>(diagrams.size());
    std::vector<std::vector<int> > args;
    if (!parsePoints(text, args) || args.size() != 1 || args[0].size() != 2 || args[0][0] < 0 || args[0][0] >= size) {
        return false;
    }
    const int first = args[0][0];
    if (key == CHORD_VISIBLE) {
        const bool visible = args[0][1] != 0;
        score->startCmd(visible ? TranslatableString("undoableAction", "Make chord(s) visible")
                        : TranslatableString("undoableAction", "Make chord(s) invisible"));
        diagrams[first]->undoChangeProperty(Pid::VISIBLE, visible);
        score->endCmd();
        return true;
    }
    const int count = args[0][1];
    const bool up = key == CHORDS_UP;
    if (count < 1 || first + count > size || (up ? first == 0 : first + count == size)) {
        return false;
    }
    std::vector<String> names;
    for (const EngravingItem* item : diagrams) {
        names.push_back(toFretDiagram(item)->harmonyDisplayText());
    }
    const auto begin = names.begin() + first;
    if (up) {
        std::rotate(begin - 1, begin, begin + count);
    } else {
        std::rotate(begin, begin + count, begin + count + 1);
    }
    StringList order;
    for (const String& name : names) {
        order.push_back(name);
    }
    score->startCmd(up ? TranslatableString("undoableAction", "Move chord(s) up") : TranslatableString("undoableAction", "Move chord(s) down"));
    box->undoReorderElements(order);
    score->endCmd();
    return true;
}

//! Item L10f2: the diagram the panel draws and edits, null without one alone (FretDiagramSettingsModel::fretDiagram and
//! areSettingsAvailable): what FretCanvas::draw takes
std::string fretJson(const Items& frets)
{
    if (frets.size() != 1) {
        return "null";
    }
    const FretDiagram* diagram = toFretDiagram(frets.front());
    std::string dots;
    for (const auto& [string, list] : diagram->dots()) {
        for (const FretItem::Dot& dot : list) {
            if (dot.exists()) {
                dots += std::string(dots.empty() ? "" : ", ") + "[" + std::to_string(string) + ", " + std::to_string(dot.fret) + ", "
                        + std::to_string(static_cast<int>(dot.dtype)) + "]";
            }
        }
    }
    std::string markers;
    for (const auto& [string, marker] : diagram->markers()) {
        if (marker.exists()) {
            markers += std::string(markers.empty() ? "" : ", ") + "[" + std::to_string(string) + ", "
                       + std::to_string(static_cast<int>(marker.mtype)) + "]";
        }
    }
    std::string barres;
    for (const auto& [fret, barre] : diagram->barres()) {
        barres += std::string(barres.empty() ? "" : ", ") + "[" + std::to_string(fret) + ", " + std::to_string(barre.startString) + ", "
                  + std::to_string(barre.endString) + "]";
    }
    std::string fingers;
    for (const int finger : diagram->fingering()) {
        fingers += std::string(fingers.empty() ? "" : ", ") + std::to_string(finger);
    }
    return "{\"strings\": " + std::to_string(diagram->strings()) + ", \"frets\": " + std::to_string(diagram->frets()) + ", \"offset\": "
           + std::to_string(diagram->fretOffset()) + ", \"nut\": " + jsonBool(diagram->showNut()) + ", \"slurs\": "
           + jsonBool(diagram->style().styleB(Sid::barreAppearanceSlur)) + ", \"barWidth\": "
           + number(diagram->style().styleD(Sid::barreLineWidth)) + ", \"showFingers\": " + jsonBool(diagram->showFingering())
           + ", \"dots\": [" + dots + "], \"markers\": [" + markers + "], \"barres\": [" + barres + "], \"fingers\": [" + fingers + "]}";
}

//! Item L10f2: FretCanvas::mousePressEvent, a click on a string (from 0) and a fret (0 above the first); false for args
//! that are not one
bool fretClick(Score* score, const Items& frets, const std::string& text)
{
    std::vector<int> args;
    for (size_t from = 0; from <= text.size();) {
        const size_t comma = std::min(text.find(',', from), text.size());
        double real = 0.0;
        if (!parseNumber(text.substr(from, comma - from), real) || real != std::floor(real) || real < 0 || real > 100) {
            return false;
        }
        args.push_back(static_cast<int>(real));
        from = comma + 1;
    }
    if (frets.size() != 1 || args.size() != 5 || args[4] > static_cast<int>(FretDotType::TRIANGLE)) {
        return false;
    }
    FretDiagram* diagram = toFretDiagram(frets.front());
    const int string = args[0];
    const int fret = args[1];
    const bool shift = args[2] != 0;
    const bool ctrl = args[3] != 0;
    if (string >= diagram->strings() || fret > diagram->frets()) {
        return false;
    }
    score->startCmd(TranslatableString("undoableAction", "Edit fretboard diagram"));
    if (fret == 0) {
        switch (diagram->marker(string).mtype) {
        case FretMarkerType::CIRCLE:
            diagram->undoSetFretMarker(string, FretMarkerType::CROSS);
            break;
        case FretMarkerType::CROSS:
            diagram->undoSetFretMarker(string, FretMarkerType::NONE);
            break;
        default:
            diagram->undoSetFretDot(string, 0);
            diagram->undoSetFretMarker(string, FretMarkerType::CIRCLE);
            break;
        }
    } else if (diagram->dot(string, fret).front().exists() && !shift) {
        diagram->undoSetFretDot(string, ctrl ? fret : 0, ctrl);
    } else if (shift) {
        diagram->undoSetFretBarre(string, fret, ctrl);
    } else {
        diagram->undoSetFretDot(string, fret, ctrl, static_cast<FretDotType>(args[4]));
    }
    diagram->triggerLayout();
    score->endCmd();
    return true;
}

//! Item L10h6: the music fonts, the choices of a symbol's font (SymbolSettingsModel::symFonts)
std::string symbolFontsJson(const Score* score, const Items& symbols)
{
    std::string json;
    if (!symbols.empty()) {
        for (const IEngravingFontPtr& font : score->engravingFonts()->fonts()) {
            json += (json.empty() ? "" : ", ") + jsonString(font->name());
        }
    }
    return "[" + json + "]";
}

//! Item L10h4: the Score appearance section's (ScoreAppearanceSettingsModel): the score's styles, as "score/<style>"
const std::pair<const char*, Sid> SCORE_STYLES[] = {
    { "score/hideEmptyStaves", Sid::hideEmptyStaves },
    { "score/dontHideStavesInFirstSystem", Sid::dontHideStavesInFirstSystem },
    { "score/alwaysShowBracketsWhenEmptyStavesAreHidden", Sid::alwaysShowBracketsWhenEmptyStavesAreHidden },
};

//! Item L10h4: NotationInteraction::moveMeasureToPrevSystem, moveMeasureToNextSystem, toggleSystemLock, makeIntoSystem and
//! removeSelectedMeasures (of a range: the section is a range's)
bool measuresAction(Score* score, const std::string& code, const std::string& args)
{
    Selection& selection = score->selection();
    MeasureBase* first = selection.startMeasureBase();
    MeasureBase* last = selection.endMeasureBase();
    const auto command = [score](const TranslatableString& name, const std::function<void()>& edit) {
        score->startCmd(name);
        edit();
        score->endCmd();
    };
    if (code == INSPECTOR_MEASURES) {
        Measure* firstMeasure = nullptr;
        Measure* lastMeasure = nullptr;
        if (args != "delete" || !selection.isRange() || !selection.measureRange(&firstMeasure, &lastMeasure) || !firstMeasure
            || !lastMeasure) {
            return false;
        }
        score->select(firstMeasure, SelectType::REPLACE);
        score->select(lastMeasure, SelectType::RANGE);
        const int count = 1 + lastMeasure->measureIndex() - firstMeasure->measureIndex();
        command(TranslatableString("undoableAction", "Delete %Ln measure(s)", nullptr, count), [score]() { score->cmdTimeDelete(); });
    } else if (code == TOGGLE_SYSTEM_LOCK) {
        command(TranslatableString("undoableAction", "Lock/unlock selected system(s)"),
                [&]() { EditSystemLocks::toggleSystemLock(score, selection.selectedSystems()); });
    } else if (code == MAKE_INTO_SYSTEM) {
        if (first && last) {
            command(TranslatableString("undoableAction", "Create system from selection"),
                    [&]() { EditSystemLocks::makeIntoSystem(score, first, last); });
        }
    } else if (code == MOVE_TO_PREV_SYSTEM) {
        if (last) {
            command(TranslatableString("undoableAction", "Move measure to previous system"),
                    [&]() { EditSystemLocks::moveMeasureToPrevSystem(score, last); });
        }
    } else if (first) {
        command(TranslatableString("undoableAction", "Move measure to next system"),
                [&]() { EditSystemLocks::moveMeasureToNextSystem(score, first); });
    }
    leve::noteInputSelectionNotify(score);
    return true;
}

//! Item L10h4: EmptyStavesVisibilitySettingsModel::hideEmptyStavesInSelection (the staves of the selection),
//! showAllEmptyStaves and resetEmptyStavesVisibility (every staff of its systems)
bool emptyStavesAction(Score* score, const std::string& args)
{
    if (!score->selection().isRange() || (args != "hide" && args != "show" && args != "reset")) {
        return false;
    }
    const bool hide = args == "hide";
    const std::vector<System*> systems = score->selection().selectedSystems();
    const staff_idx_t start = hide ? score->selection().staffStart() : 0;
    const staff_idx_t end = hide ? score->selection().staffEnd() : score->nstaves();
    const AutoOnOff value = hide ? AutoOnOff::ON : args == "show" ? AutoOnOff::OFF : AutoOnOff::AUTO;
    score->startCmd(hide ? TranslatableString("undoableAction", "Hide empty staves")
                    : args == "show" ? TranslatableString("undoableAction", "Show empty staves")
                    : TranslatableString("undoableAction", "Reset empty staves visibility"));
    for (System* system : systems) {
        for (staff_idx_t staffIdx = start; staffIdx < end; ++staffIdx) {
            score->cmdSetHideStaffIfEmptyOverride(staffIdx, system, value);
        }
    }
    score->endCmd();
    leve::noteInputSelectionNotify(score);
    return true;
}

//! Item L10h4: the Measures section (MeasuresSettingsModel: the systems selected, whether all are locked, and whether they
//! are not already one locked system) and the Empty staves visibility one's buttons (EmptyStavesVisibilitySettingsModel:
//! updateCanHideEmptyStavesInSelection, updateCanShowAllEmptyStaves and updateCanResetEmptyStavesVisibility)
std::string rangeJson(const Score* score)
{
    const Selection& selection = score->selection();
    if (!selection.isRange()) {
        return "\"measures\": null, \"emptyStaves\": null";
    }
    const std::vector<System*> systems = selection.selectedSystems();
    const bool locked = std::all_of(systems.begin(), systems.end(), [](const System* system) { return system && system->isLocked(); });
    const MeasureBase* first = selection.startMeasureBase();
    const MeasureBase* last = selection.endMeasureBase();
    const bool make = !(first && last && first->isStartOfSystemLock() && last->isEndOfSystemLock()
                        && first->systemLock() == last->systemLock());
    bool hide = false;
    bool show = false;
    bool reset = false;
    for (const System* system : systems) {
        if (!system) {
            continue;
        }
        for (staff_idx_t staffIdx = 0; staffIdx < score->nstaves() && staffIdx < system->staves().size(); ++staffIdx) {
            const bool shown = system->staff(staffIdx)->show();
            if (!rendering::score::SystemLayout::canChangeSysStaffVisibility(system, staffIdx)) {
                continue;
            }
            hide = hide || (shown && staffIdx >= selection.staffStart() && staffIdx < selection.staffEnd());
            show = show || !shown;
        }
        for (const MeasureBase* measure : system->measures()) {
            for (staff_idx_t staffIdx = 0; !reset && measure->isMeasure() && staffIdx < score->nstaves(); ++staffIdx) {
                reset = toMeasure(measure)->hideStaffIfEmpty(staffIdx) != AutoOnOff::AUTO;
            }
        }
    }
    //! Item L10m2: the system buttons only out of the horizontal continuous view (MeasuresSettingsModel::
    //! updateScoreIsInPageView: viewMode() != LayoutMode::LINE)
    return "\"measures\": {\"systems\": " + std::to_string(systems.size()) + ", \"locked\": " + jsonBool(locked) + ", \"makeSystem\": "
           + jsonBool(make) + ", \"pageView\": " + jsonBool(score->layoutMode() != LayoutMode::LINE) + "}, \"emptyStaves\": {\"hide\": "
           + jsonBool(hide) + ", \"show\": " + jsonBool(show) + ", \"reset\": " + jsonBool(reset) + "}";
}

//! Item L10h4: the Score and part synchronization section (PartsSettings.qml), null without it, and the Playback's
//! glissando, with a harp's choices (GlissandoPlaybackModel::updateIsHarpGliss)
std::string partsJson(const Lists& lists)
{
    const bool harp = std::any_of(lists.glissandos.begin(), lists.glissandos.end(), [](const EngravingItem* item) {
        return item->isGlissando() && toGlissando(item)->isHarpGliss().value_or(false);
    });
    const std::string parts = std::string("{\"linking\": ") + jsonBool(!lists.partLinks.empty()) + ", \"text\": "
                              + jsonBool(!lists.partTexts.empty()) + ", \"exclude\": " + jsonBool(!lists.partExcludes.empty()) + "}";
    return "\"parts\": " + (lists.parts ? parts : std::string("null")) + ", \"harpGliss\": " + jsonBool(harp);
}

//! Item L10h4: what the panel shows with nothing selected (InspectorListModel::buildModelsForEmptySelection)
std::string scoreJson(const Score* score)
{
    std::string json;
    for (const auto& [name, sid] : SCORE_STYLES) {
        json += std::string(json.empty() ? "" : ", ") + "\"" + name + "\": " + jsonBool(score->style().styleB(sid));
    }
    return "{\"score\": {" + json + "}}";
}

//! Item L10h2: the panel's value of a property on the score's selection now
Shown shownNow(const Score* score, const std::string& key)
{
    const Lists lists = listsOf(score);
    const std::vector<Property> properties = propertiesOf(lists);
    const Property* property = findProperty(properties, key);
    return property ? shownOf(property->pid, *property->items, property->part) : Shown();
}

//! Item L10h2: PropertyItem::setValue: one command, only when the value shown (as JSON) is another
void setShown(Score* score, const std::string& key, const std::string& json, const std::string& text)
{
    const Shown shown = shownNow(score, key);
    if (shown.enabled && (shown.undefined || shown.value != json)) {
        leve::inspectorDo(score, INSPECTOR_SET, key + "\n" + text);
    }
}

//! Item L10h3: InspectorModelWithVoiceAndPositionOptions::changeVoice
void changeVoice(Score* score, const Items& items, const PropertyValue& voice)
{
    score->startCmd(TranslatableString("undoableAction", "Change voice"));
    for (EngravingItem* item : items) {
        item->undoChangeProperty(Pid::VOICE_ASSIGNMENT, VoiceAssignment::CURRENT_VOICE_ONLY);
        item->undoChangeProperty(Pid::VOICE, voice);
    }
    score->endCmd();
}

//! Item L10h3: PedalSettingsModel's line type (PedalStyleSettings.qml): the end's hook, or the asterisk's; -1 when they differ
int pedalLineType(const Items& pedals)
{
    const Shown text = shownOf(Pid::END_TEXT, pedals);
    if (!text.undefined && text.value == jsonString(Pedal::STAR_SYMBOL.toStdString())) {
        return static_cast<int>(HookType::ROSETTE);
    }
    const Shown hook = shownOf(Pid::END_HOOK_TYPE, pedals);
    return hook.undefined ? -1 : std::atoi(hook.value.c_str());
}

//! Item L10h2: BeamSettingsModel::updateFeatheringMode (0 none, 1 slowing down, 2 speeding up: BeamTypes::FeatheringMode)
int featheringOf(const Shown& left, const Shown& right)
{
    const double l = std::atof(left.value.c_str());
    const double r = std::atof(right.value.c_str());
    return l == r ? 0 : l > r ? 1 : 2;
}

//! Item L10h2: BeamModesModel's isFeatheringAvailable, as BeamSettings.qml reads it (one is enough: "undefined" shows it
//! too): a chord or a rest shorter than an eighth
bool featheringAvailable(const Items& beamModes)
{
    return std::any_of(beamModes.begin(), beamModes.end(), [](const EngravingItem* item) {
        const DurationType type = toChordRest(item)->durationType().type();
        return type > DurationType::V_EIGHTH && type <= DurationType::V_1024TH;
    });
}

//! Item L10h2: what the beams' and the barlines' models do that is not one property's value; false for args that are
//! not theirs
bool setSpecial(Score* score, const Lists& lists, const std::string& key, const std::string& text)
{
    if (key == FEATHERING) {
        if (lists.beams.empty() || text.size() != 1 || text[0] < '0' || text[0] > '2') {
            return false;
        }
        const int mode = text[0] - '0';
        const Shown left = shownOf(Pid::GROW_LEFT, lists.beams);
        const Shown right = shownOf(Pid::GROW_RIGHT, lists.beams);
        if (left.undefined || right.undefined || featheringOf(left, right) != mode) {
            const char* newLeft = mode == 2 ? "0" : "1";
            const char* newRight = mode == 1 ? "0" : "1";
            setShown(score, "beam/growLeft", newLeft, newLeft);
            setShown(score, "beam/growRight", newRight, newRight);
        }
        return true;
    }
    if (key == POS_LEFT || key == POS_RIGHT) {
        //! setBeamHeightLeft and setBeamHeightRight; after a comma, "1" when the two heights are locked together
        const size_t comma = text.find(',');
        double side = 0.0;
        if (lists.beams.empty() || !parseNumber(text.substr(0, comma), side)) {
            return false;
        }
        const bool locked = comma != std::string::npos && text.substr(comma + 1) == "1";
        const bool isLeft = key == POS_LEFT;
        const double wasSide = std::atof(shownOf(Pid::BEAM_POS, lists.beams, isLeft ? 1 : 2).value.c_str());
        const Shown otherShown = shownOf(Pid::BEAM_POS, lists.beams, isLeft ? 2 : 1);
        double other = otherShown.undefined ? 0.0 : std::atof(otherShown.value.c_str());
        const Shown horizontal = shownOf(Pid::BEAM_NO_SLOPE, lists.beams);
        if (!horizontal.undefined && horizontal.value == "true") {
            other = side;
        } else if (locked) {
            other += side - wasSide;
        }
        setShown(score, "beam/userModified", "true", "1");
        const std::string pair = isLeft ? number(side) + "," + number(other) : number(other) + "," + number(side);
        setPropertyValue(score, listsOf(score).beams, Pid::BEAM_POS, pair);
        return true;
    }
    if (key == PEDAL_LINE_TYPE) {
        //! Item L10h3: setLineType
        if (lists.pedals.empty() || text.size() != 1 || text[0] < '0' || text[0] > '6') {
            return false;
        }
        const bool rosette = text[0] - '0' == static_cast<int>(HookType::ROSETTE);
        const std::string end = rosette ? Pedal::STAR_SYMBOL.toStdString() : std::string();
        if (rosette) {
            setShown(score, "pedal/beginHookType", "0", "0");
        }
        setShown(score, "pedal/endHookType", text, text);
        setShown(score, "pedal/endText", jsonString(end), end);
        setShown(score, "pedal/lineVisible", jsonBool(!rosette), rosette ? "0" : "1");
        return true;
    }
    if (lists.barlines.empty()) {
        return false;
    }
    if (key == STAFF_DEFAULT) {
        setStaffDefault(score, lists.barlines);
        return true;
    }
    //! applySpanPreset: the default, ticks 1 and 2, shorts 1 and 2
    static const int PRESETS[][2] = {
        { BARLINE_SPAN_TICK1_FROM, BARLINE_SPAN_TICK1_TO }, { BARLINE_SPAN_TICK2_FROM, BARLINE_SPAN_TICK2_TO },
        { BARLINE_SPAN_SHORT1_FROM, BARLINE_SPAN_SHORT1_TO }, { BARLINE_SPAN_SHORT2_FROM, BARLINE_SPAN_SHORT2_TO },
    };
    if (text.size() != 1 || text[0] < '0' || text[0] > '4') {
        return false;
    }
    if (text == "0") {
        for (const char* name : { "barline/span", "barline/spanFromOffset", "barline/spanToOffset" }) {
            leve::inspectorDo(score, INSPECTOR_RESET, name);
        }
        return true;
    }
    const std::string from = std::to_string(PRESETS[text[0] - '1'][0]);
    const std::string to = std::to_string(PRESETS[text[0] - '1'][1]);
    setShown(score, "barline/span", "false", "0");
    setShown(score, "barline/spanFromOffset", from, from);
    setShown(score, "barline/spanToOffset", to, to);
    return true;
}

//! AbstractInspectorModel::updatemeasurementUnits: "sp", "mm", or "" when the elements differ (or with none)
std::string unitsOf(const Items& items)
{
    std::string units;
    for (const EngravingItem* item : items) {
        const std::string itemUnits = item->offsetIsSpatiumDependent() ? "sp" : "mm";
        if (!units.empty() && itemUnits != units) {
            return "";
        }
        units = itemUnits;
    }
    return units;
}

//! Item L10h2: the beams' feathering as JSON: {"available": whether the tab shows it, "mode": its kind, null when they
//! differ} (BeamSettings.qml)
std::string featheringJson(const Lists& lists)
{
    const Shown left = shownOf(Pid::GROW_LEFT, lists.beams);
    const Shown right = shownOf(Pid::GROW_RIGHT, lists.beams);
    const bool known = left.enabled && right.enabled && !left.undefined && !right.undefined;
    return std::string("{\"available\": ") + jsonBool(featheringAvailable(lists.beamModes)) + ", \"mode\": "
           + (known ? std::to_string(featheringOf(left, right)) : "null") + "}";
}

//! The notes' section past its properties: its tabs (NoteSettingsProxyModel::resolveDefaultSubModelType, NoteSettings.qml)
//! and what the models show or hide
std::string noteJson(const Score* score, const Lists& lists)
{
    //! (not changed with a range, NoteSettingsProxyModel::onElementsUpdated)
    std::string tab;
    if (!score->selection().isRange()) {
        tab = "head";
        for (const EngravingItem* element : score->selection().elements()) {
            switch (element->type()) {
            case ElementType::NOTEHEAD:
            case ElementType::CHORD: tab = "head";
                break;
            case ElementType::STEM:
            case ElementType::HOOK: tab = "stem";
                break;
            case ElementType::BEAM: tab = "beam";
                break;
            default:
                break;
            }
        }
    }
    const bool trillCue = !lists.heads.empty() && std::all_of(lists.heads.begin(), lists.heads.end(), [](const EngravingItem* item) {
        return toNote(item)->isTrillCueNote();
    });
    const bool slash = std::any_of(lists.chords.begin(), lists.chords.end(), [](const EngravingItem* item) {
        return toChord(item)->noteType() != NoteType::NORMAL;
    });
    const bool slashEnabled = std::any_of(lists.chords.begin(), lists.chords.end(), [](const EngravingItem* item) {
        return !toChord(item)->noStem();
    });
    const bool cross = !lists.beams.empty() && std::all_of(lists.beams.begin(), lists.beams.end(), [](const EngravingItem* item) {
        return toBeam(item)->cross();
    });
    return std::string("{\"tab\": \"") + tab + "\", \"trillCue\": " + jsonBool(trillCue) + ", \"slash\": " + jsonBool(slash)
           + ", \"slashEnabled\": " + jsonBool(slashEnabled) + ", \"crossStaff\": " + jsonBool(cross) + ", \"straightFlags\": "
           + jsonBool(score->style().styleB(Sid::useStraightNoteFlags)) + ", \"headUnits\": \"" + unitsOf(lists.heads)
           + "\", \"stemUnits\": \"" + unitsOf(lists.stems) + "\", \"hookUnits\": \"" + unitsOf(lists.hooks) + "\", \"feathering\": "
           + featheringJson(lists) + "}";
}

//! Whether the section break before the element's measure hides the courtesy signs
bool courtesyHidden(const EngravingItem* item)
{
    const Measure* measure = item->findMeasure();
    const Measure* previous = measure ? measure->prevMeasure() : nullptr;
    const LayoutBreak* sectionBreak = previous ? previous->sectionBreakElement() : nullptr;
    return sectionBreak && !sectionBreak->showCourtesy();
}

//! AccidentalSettingsModel::updateIsStackingOrderAvailableAndEnabled
void accidentalStacking(const Items& accidentals, bool& available, bool& enabled)
{
    available = false;
    enabled = accidentals.size() == 1;
    for (const EngravingItem* item : accidentals) {
        const Note* note = toAccidental(item)->note();
        if (!note) {
            continue;
        }
        enabled = item->addToSkyline();
        const Segment* segment = note->chord()->segment();
        const track_idx_t first = trackZeroVoice(item->track());
        for (track_idx_t track = first; track < first + VOICES; ++track) {
            const EngravingItem* element = segment->element(track);
            if (!element || !element->isChord()) {
                continue;
            }
            for (const Note* other : toChord(element)->notes()) {
                if (other->accidental() && other->accidental()->ldata()->column > 0) {
                    available = true;
                    return;
                }
            }
        }
    }
}

//! BracketSettingsModel's maxBracketColumnPosition and maxBracketSpanStaves of the one bracket selected
void bracketLimits(const BracketItem* bracket, int& column, int& span)
{
    const int start = static_cast<int>(bracket->staff()->idx());
    const int end = start + static_cast<int>(bracket->bracketSpan()) - 1;
    int count = 0;
    for (const Staff* staff : bracket->score()->staves()) {
        const int otherStart = static_cast<int>(staff->idx());
        for (const BracketItem* other : staff->brackets()) {
            const int otherEnd = otherStart + static_cast<int>(other->bracketSpan()) - 1;
            if (otherStart <= end && otherEnd >= start) {
                ++count;
            }
        }
    }
    column = count - 1;
    span = static_cast<int>(bracket->score()->nstaves()) - start;
}

//! Item L10h2: the other signs' sections: {"<section>": {what its model shows or enables}}, of those with elements
std::string signsJson(const Lists& lists)
{
    std::string json;
    const auto add = [&json](const char* name, const Items& items, const std::string& fields) {
        if (!items.empty()) {
            json += std::string(json.empty() ? "" : ", ") + "\"" + name + "\": {" + fields + "}";
        }
    };
    const auto any = [](const Items& items, const std::function<bool(const EngravingItem*)>& test) {
        return std::any_of(items.begin(), items.end(), test);
    };
    const auto flag = [](const char* name, bool value) {
        return std::string("\"") + name + "\": " + jsonBool(value);
    };

    bool stacking = false;
    bool stackingEnabled = false;
    accidentalStacking(lists.accidentals, stacking, stackingEnabled);
    const bool ofOrnament = any(lists.accidentals, [](const EngravingItem* item) {
        const EngravingItem* parent = item->parentItem();
        return parent && (parent->isOrnament() || parent->isTrillSegment());
    });
    add("accidental", lists.accidentals,
        flag("small", !ofOrnament) + ", " + flag("stacking", stacking) + ", " + flag("stackingEnabled", stackingEnabled));
    //! ArticulationSettingsModel::updateIsPlacementAvailable
    add("articulation", lists.articulations, flag("placement", any(lists.articulations, [](const EngravingItem* item) {
        return !item->isTapping() || toTapping(item)->hand() == TappingHand::RIGHT
               || toTapping(item)->lhShowItems() != LHTappingShowItems::HALF_SLUR;
    })));
    //! ClefSettingsModel::updatePropertiesAvailable
    const bool announce = any(lists.clefs, [](const EngravingItem* item) {
        return toClef(item)->segment()->isClefRepeatAnnounceType();
    });
    const bool header = any(lists.clefs, [](const EngravingItem* item) {
        return toClef(item)->segment()->isHeaderClefType();
    });
    add("clef", lists.clefs,
        flag("position", !header && !announce) + ", " + flag("courtesy", !announce && !any(lists.clefs, courtesyHidden)));
    //! KeySignatureSettingsModel::loadProperties and TimeSignatureSettingsModel::loadProperties
    const auto isGenerated = [](const EngravingItem* item) {
        return item->generated();
    };
    add("key", lists.keys, flag("courtesy", !any(lists.keys, courtesyHidden)) + ", " + flag("mode", !any(lists.keys, isGenerated)));
    const bool generatedTime = any(lists.times, isGenerated);
    add("stafftype", lists.staffTypes, "");
    //! Item L55: the parts of the chord symbols selected (their ids), whose sound the panel shows
    std::set<uint64_t> chordParts;
    for (const EngravingItem* item : lists.harmonies) {
        if (item->part() && !toHarmony(item)->isInFretBox()) {
            chordParts.insert(item->part()->id().toUint64());
        }
    }
    std::string chordPartIds;
    for (const uint64_t id : chordParts) {
        chordPartIds += std::string(chordPartIds.empty() ? "" : ", ") + "\"" + std::to_string(id) + "\"";
    }
    //! Item L10f: ChordSymbolSettingsModel's isInFretBox, hasLinkedFretboardDiagram (all of them have a diagram) and
    //! isDoNotStackModifiersVisible
    add("harmony", lists.harmonies,
        flag("fretBox", any(lists.harmonies, [](const EngravingItem* item) { return toHarmony(item)->isInFretBox(); })) + ", "
        + flag("diagram", !any(lists.harmonies, [](const EngravingItem* item) { return !item->explicitParent()->isFretDiagram(); })) + ", "
        + flag("stack", any(lists.harmonies, [](const EngravingItem* item) {
        return item->style().styleB(Sid::verticallyStackModifiers) && toHarmony(item)->hasModifiers();
    })) + ", \"parts\": [" + chordPartIds + "]");
    //! Item L10f2: FretDiagramSettingsModel's areSettingsAvailable and isInFretBox
    add("fret", lists.frets, flag("single", lists.frets.size() == 1) + ", " + flag("fretBox", any(lists.frets, [](const EngravingItem* item) {
        return toFretDiagram(item)->isInFretBox();
    })));
    //! InstrumentNameSettingsModel::openStyleSettings: the first one's kind
    add("instrumentname", lists.instrumentNames, flag("short", !lists.instrumentNames.empty()
                                                       && toInstrumentName(lists.instrumentNames.front())->instrumentNameType()
                                                       == InstrumentNameType::SHORT));
    add("time", lists.times,
        flag("courtesy", !generatedTime && !any(lists.times, courtesyHidden)) + ", " + flag("scale", !generatedTime));
    //! BarlineSettingsModel::updateShowPlayCountSettings
    add("barline", lists.barlines, flag("playCountText", any(lists.barlines, [](const EngravingItem* item) {
        return item->staff()->idx() == 0 || item->staff()->isSystemObjectStaff();
    })));
    int column = 0;
    int span = 1;
    if (lists.brackets.size() == 1) {
        bracketLimits(toBracketItem(lists.brackets.front()), column, span);
    }
    add("bracket", lists.brackets, flag("single", lists.brackets.size() == 1) + ", \"maxColumn\": " + std::to_string(column)
        + ", \"maxSpan\": " + std::to_string(span));
    //! MMRestSettingsModel::updateNumberOptionsEnabled
    add("mmrest", lists.mmrests, flag("number", !any(lists.mmrests, [](const EngravingItem* item) {
        return !toMMRest(item)->shouldShowNumberByDefault();
    })));
    const std::pair<const char*, const Items*> others[] = {
        { "tremolo", &lists.tremolos }, { "tuplet", &lists.tuplets }, { "vbox", &lists.vboxes }, { "hbox", &lists.hboxes },
        { "tbox", &lists.tboxes }, { "fbox", &lists.fboxes }, { "fermata", &lists.fermatas }, { "spacer", &lists.spacers },
        { "break", &lists.breaks }, { "repeat", &lists.repeats }, { "jump", &lists.jumps }, { "marker", &lists.markers },
        { "playcount", &lists.playCounts }, { "glissando", &lists.glissandos }, { "lyricsline", &lists.lyricsLines },
        { "partiallyrics", &lists.partialLyricsLines }, { "lyrics", &lists.lyrics }, { "chordbracket", &lists.chordBrackets },
    };
    for (const auto& [name, items] : others) {
        add(name, *items, "");
    }
    //! Item L10h6: OrnamentSettingsModel's updateIsFullIntervalChoiceAvailable, updateIsIntervalAboveAvailable and ...Below...
    const auto every = [&any](const Items& items, bool (Ornament::* test)() const) {
        return !any(items, [test](const EngravingItem* item) { return !(toOrnament(item)->*test)(); });
    };
    const bool full = every(lists.ornaments, &Ornament::hasFullIntervalChoice);
    const Shown step = shownOf(Pid::INTERVAL_ABOVE, lists.ornaments, INTERVAL_STEP);
    add("ornament", lists.ornaments, flag("full", full) + ", " + flag("above", !full && every(lists.ornaments, &Ornament::hasIntervalAbove))
        + ", " + flag("below", !full && every(lists.ornaments, &Ornament::hasIntervalBelow)) + ", "
        + flag("perfect", !step.undefined && OrnamentInterval::isPerfectStep(static_cast<IntervalStep>(std::atoi(step.value.c_str())))));
    add("ambitus", lists.ambituses, "");
    add("image", lists.images, "");
    add("symbol", lists.symbols, "");
    add("bend", lists.bends, "");
    add("tremolobar", lists.tremoloBars, flag("single", lists.tremoloBars.size() == 1));

    //! Item L10h3: SlurAndTieSettingsModel's isTiePlacementAvailable, isMinLengthAvailable and isLineStyleAvailable
    const std::pair<const char*, const Items*> slurs[] = {
        { "slur", &lists.slurs }, { "tie", &lists.ties }, { "lv", &lists.laissezVibs }, { "partialtie", &lists.partialTies },
        { "hopo", &lists.hopos },
    };
    const auto laissezVib = [](bool symbol) {
        return [symbol](const EngravingItem* item) {
            return item->isLaissezVib() && item->style().styleB(Sid::laissezVibUseSmuflSym) == symbol;
        };
    };
    for (const auto& [name, items] : slurs) {
        add(name, *items, flag("tie", any(*items, [](const EngravingItem* item) { return item->isTie(); }))
            + ", " + flag("length", any(*items, laissezVib(false))) + ", " + flag("style", !any(*items, laissezVib(true))));
    }
    //! AbstractInspectorModel::isSystemObjectBelowBottomStaff, and the units of the model's elements; the voices'
    //! InspectorModelWithVoiceAndPositionOptions::updateIsMultiStaffInstrument and updateIsStaveCenteringAvailable
    const auto below = [&](const Items& items) {
        return flag("fixed", any(items, [](const EngravingItem* item) { return item->isSystemObjectBelowBottomStaff(); }));
    };
    const auto voices = [&](const Items& items) {
        const bool several = !any(items, [](const EngravingItem* item) {
            return !item->part() || item->part()->nstaves() <= 1;
        });
        const bool outside = several && any(items, [](const EngravingItem* item) {
            const DirectionV direction = item->getProperty(Pid::DIRECTION).value<DirectionV>();
            const std::vector<Staff*>& staves = item->part()->staves();
            return (direction == DirectionV::UP && item->staffIdx() == staves.front()->idx())
                   || (direction == DirectionV::DOWN && item->staffIdx() == staves.back()->idx());
        });
        return flag("staves", several) + ", " + flag("centering", several && !outside);
    };
    const auto units = [](const Items& items) {
        return ", \"mm\": " + std::string(jsonBool(unitsOf(items) == "mm"));
    };
    const std::pair<const char*, const Items*> lines[] = {
        { "ottava", &lists.ottavas }, { "volta", &lists.voltas }, { "textline", &lists.textLines }, { "noteline", &lists.noteLines },
        { "tempochange", &lists.tempoChanges }, { "vibrato", &lists.vibratos },
    };
    for (const auto& [name, items] : lines) {
        add(name, *items, below(*items) + units(*items));
    }
    if (!lists.pedals.empty()) {
        add("pedal", lists.pedals, "\"lineType\": " + std::to_string(pedalLineType(lists.pedals)) + units(lists.pedals));
    }
    const std::pair<const char*, const Items*> hairpins[] = {
        { "hairpin", &lists.hairpins }, { "cresc", &lists.crescs }, { "dim", &lists.dims },
    };
    for (const auto& [name, items] : hairpins) {
        add(name, *items, voices(*items) + units(*items));
    }
    add("dynamic", lists.dynamics, voices(lists.dynamics));
    add("expression", lists.expressions, voices(lists.expressions));
    //! (a section for each kind of tempo, all with the same list)
    const std::pair<const char*, bool> tempos[] = {
        { "tempo", lists.tempo }, { "atempo", lists.aTempo }, { "tempoprimo", lists.tempoPrimo }
    };
    for (const auto& [name, shows] : tempos) {
        add(name, shows ? lists.tempos : Items(), "");
    }
    return "{" + json + "}";
}

//! Item L10h3: the Text section past its properties (TextSettingsModel's update... functions, and TextSettings.qml)
std::string textJson(const Score* score, const Lists& lists)
{
    if (!lists.text) {
        return "null";
    }
    const Items& items = lists.texts;
    const auto any = [&items](const std::function<bool(const EngravingItem*)>& test) {
        return std::any_of(items.begin(), items.end(), test);
    };
    const bool harmony = any([](const EngravingItem* item) { return item->isHarmony(); });
    const bool dynamics = !any([](const EngravingItem* item) { return !item->isDynamic(); });
    const bool editing = leve::textEditing(score);
    const bool align = any([](const EngravingItem* item) { return !(item->isDynamic() && toDynamic(item)->centerOnNotehead()); });
    const bool symbolSize = any([](const EngravingItem* item) {
        return (item->isTextLineBase() && !item->isOttava() && !item->isPedal())
               || (item->isTextBase() && toTextBase(item)->hasSymbolSize());
    });
    const bool placement = !dynamics
                           && !any([](const EngravingItem* item) { return item->isTextLineBase() || item->isMeasureNumber(); })
                           && any([](const EngravingItem* item) { return !item->hasVoiceAssignmentProperties(); });
    const bool fixed = any([](const EngravingItem* item) { return item->isSystemObjectBelowBottomStaff(); });
    //! (updateLeftPositionText: the first element's)
    const char* relative = "barline";
    for (const EngravingItem* item : items) {
        const EngravingObject* parent = item->parent();
        if (!parent) {
            continue;
        }
        if (parent->isBox()) {
            relative = "frame";
        } else if (item->isTextBase() && toTextBase(item)->positionRelativeToNoteheadRest()) {
            relative = "note";
        }
        break;
    }
    const Sid names[] = { Sid::user1Name, Sid::user2Name, Sid::user3Name, Sid::user4Name, Sid::user5Name, Sid::user6Name,
                          Sid::user7Name, Sid::user8Name, Sid::user9Name, Sid::user10Name, Sid::user11Name, Sid::user12Name };
    std::string styles;
    for (const Sid name : names) {
        styles += (styles.empty() ? "" : ", ") + jsonString(score->style().styleSt(name).toStdString());
    }
    //! Item L10h5: TextSettingsModel::areStaffTextPropertiesAvailable, with the system texts' dialog too
    const bool properties = !items.empty() && !any([](const EngravingItem* item) { return !item->isStaffTextBase(); });
    return std::string("{\"properties\": ") + jsonBool(properties) + ", \"on\": " + jsonBool(!harmony || !editing) + ", \"editing\": " + jsonBool(editing) + ", \"harmony\": "
           + jsonBool(harmony) + ", \"dynamics\": " + jsonBool(dynamics) + ", \"align\": " + jsonBool(align) + ", \"symbolSize\": "
           + jsonBool(symbolSize) + ", \"placement\": " + jsonBool(placement) + ", \"fixed\": " + jsonBool(fixed)
           + ", \"relative\": \"" + relative + "\", \"userStyles\": [" + styles + "]}";
}
}

bool leve::inspectorAction(const std::string& code)
{
    return code == INSPECTOR_SET || code == INSPECTOR_RESET || code == INSPECTOR_STYLE || code == INSPECTOR_ARRANGE
           || code == INSPECTOR_MEASURES || code == INSPECTOR_EMPTY_STAVES || code == MOVE_TO_PREV_SYSTEM || code == MOVE_TO_NEXT_SYSTEM
           || code == TOGGLE_SYSTEM_LOCK || code == MAKE_INTO_SYSTEM;
}

bool leve::inspectorDo(Score* score, const std::string& code, const std::string& args)
{
    if (code == INSPECTOR_EMPTY_STAVES) {
        return emptyStavesAction(score, args);
    }
    if (code != INSPECTOR_SET && code != INSPECTOR_RESET && code != INSPECTOR_STYLE && code != INSPECTOR_ARRANGE) {
        return measuresAction(score, code, args);
    }
    const Lists lists = listsOf(score);
    const std::vector<Property> properties = propertiesOf(lists);

    if (code == INSPECTOR_ARRANGE) {
        //! PropertyItem::setValue: nothing when the order is the one shown already
        if (lists.arrange.empty()) {
            return false;
        }
        int newZ = 0;
        if (!arrangeZ(lists.arrange, args, newZ)) {
            return false;
        }
        const Shown shown = shownOf(Pid::Z, lists.arrange);
        if (!shown.undefined && shown.value == std::to_string(newZ)) {
            return true;
        }
        //! (m_arrangeOrder's callback: onPropertyValueChanged, on the model's list)
        setPropertyValue(score, lists.appearance, Pid::Z, std::to_string(newZ));
        leve::noteInputSelectionNotify(score);
        return true;
    }

    const size_t newline = args.find('\n');
    const std::string key = args.substr(0, newline);
    for (const auto& [name, sid] : SCORE_STYLES) {
        if (code != INSPECTOR_SET || key != name) {
            continue;
        }
        //! Item L10h4: ScoreAppearanceSettingsModel: updateStyleValue
        const std::string text = newline == std::string::npos ? std::string() : args.substr(newline + 1);
        if (text != "0" && text != "1") {
            return false;
        }
        const PropertyValue value(text == "1");
        if (score->style().styleV(sid) != value) {
            score->startCmd(TranslatableString("undoableAction", "Edit style"));
            score->undoChangeStyleVal(sid, value);
            score->endCmd();
        }
        return true;
    }
    if (code == INSPECTOR_SET && key == STRAIGHT_FLAGS) {
        //! StemSettingsModel::setUseStraightNoteFlags: the score's style
        const PropertyValue straight(args.substr(newline + 1) == "1");
        if (newline == std::string::npos) {
            return false;
        }
        if (score->style().styleV(Sid::useStraightNoteFlags) != straight) {
            score->startCmd(TranslatableString("undoableAction", "Edit style"));
            score->undoChangeStyleVal(Sid::useStraightNoteFlags, straight);
            score->endCmd();
        }
        return true;
    }
    if (code == INSPECTOR_SET && newline != std::string::npos) {
        //! Item L10h6
        const std::string text = args.substr(newline + 1);
        const bool chords = key == CHORD_VISIBLE || key == CHORDS_UP || key == CHORDS_DOWN || key == CHORDS_RESET;
        const bool step = key == "ornament/intervalStep";
        if (key == AMBITUS_UPDATE) {
            if (lists.ambituses.empty()) {
                return false;
            }
            for (const char* name : { "ambitus/topTpc", "ambitus/bottomTpc", "ambitus/topPitch", "ambitus/bottomPitch" }) {
                inspectorDo(score, INSPECTOR_RESET, name);
            }
            return true;
        }
        if (key == FRET_CLICK) {
            //! Item L10f2
            if (!fretClick(score, lists.frets, text)) {
                return false;
            }
            leve::noteInputSelectionNotify(score);
            return true;
        }
        if (key == FRET_CLEAR) {
            //! Item L10f2: FretCanvas::clear, then the model's fretNumber->resetToDefault() and resetFingerings()
            if (lists.frets.size() != 1) {
                return false;
            }
            score->startCmd(TranslatableString("undoableAction", "Clear fretboard diagram"));
            toFretDiagram(lists.frets.front())->undoFretClear();
            score->endCmd();
            inspectorDo(score, INSPECTOR_RESET, "fret/fretOffset");
            inspectorDo(score, INSPECTOR_RESET, "fret/fretFingering");
            return true;
        }
        if (chords || key == BEND_CURVE || step || key == "ornament/intervalType") {
            const bool done = chords ? chordsAction(score, lists.fboxes, key, text)
                              : key == BEND_CURVE ? setBendCurve(score, lists.bends, text)
                              : !lists.ornaments.empty()
                              && setOrnamentInterval(score, lists.ornaments, step ? INTERVAL_STEP : INTERVAL_TYPE, text);
            if (done) {
                leve::noteInputSelectionNotify(score);
            }
            return done;
        }
    }
    if (code == INSPECTOR_SET
        && (key == FEATHERING || key == POS_LEFT || key == POS_RIGHT || key == SPAN_PRESET || key == STAFF_DEFAULT
            || key == PEDAL_LINE_TYPE)) {
        //! Item L10h2
        if (newline == std::string::npos || !setSpecial(score, lists, key, args.substr(newline + 1))) {
            return false;
        }
        leve::noteInputSelectionNotify(score);
        return true;
    }
    const Property* property = findProperty(properties, key);
    if (!property || property->items->empty()) {
        return false;
    }
    const Pid pid = property->pid;
    const bool general = !*property->group;

    if (code == INSPECTOR_SET) {
        if (newline == std::string::npos) {
            return false;
        }
        std::string text = args.substr(newline + 1);
        if (pid == Pid::SCALE || pid == Pid::ALIGN) {
            //! Item L10h2: TimeSignatureSettingsModel: one way changed, the other as shown (item L10h3:
            //! TextSettingsModel's alignments too)
            const Shown other = shownOf(pid, *property->items, property->part == 1 ? 2 : 1);
            const std::string kept = other.undefined || other.value.empty() ? "0" : other.value;
            text = property->part == 1 ? text + "," + kept : kept + "," + text;
        }
        PropertyValue probe;
        if (!elementValue(pid, text, property->items->front(), probe)) {
            return false;
        }
        if (pid == Pid::STEM_DIRECTION && property->items == &lists.stems) {
            setStemDirection(score, lists.stems, probe);
        } else if (pid == Pid::VOICE) {
            changeVoice(score, *property->items, probe);
        } else if (pid == Pid::BOX_HEIGHT) {
            setFrameHeight(score, *property->items, text);
        } else if (pid == Pid::HAS_PARENTHESES) {
            setHeadParentheses(score, text != "0");
        } else if (general && pid == Pid::VISIBLE) {
            //! GeneralSettingsModel::onVisibleChanged: Score::undoChangeVisible on every element
            const bool visible = text == "1";
            score->startCmd(visible ? TranslatableString("undoableAction", "Make element(s) visible")
                            : TranslatableString("undoableAction", "Make element(s) invisible"));
            for (EngravingItem* item : lists.all) {
                score->undoChangeVisible(item, visible);
            }
            score->endCmd();
        } else {
            //! (the cue size and the offset on their lists; the others, onPropertyValueChanged, on the model's)
            const Items& items = pid == Pid::SMALL || pid == Pid::OFFSET ? *property->items : *property->model;
            setPropertyValue(score, items, pid, text);
        }
    } else if (code == INSPECTOR_RESET) {
        //! AbstractInspectorModel::resetPropertyValue ("Reset %1"); the offset's on its list (its reset callback)
        const Items& items = pid == Pid::OFFSET ? *property->items : *property->model;
        score->startCmd(TranslatableString("undoableAction", "Reset %1").arg(propertyUserName(pid)));
        for (EngravingItem* item : items) {
            item->undoResetProperty(pid);
        }
        score->endCmd();
    } else if (code == INSPECTOR_STYLE) {
        //! PropertyItem::applyToStyle with the value shown, and AbstractInspectorModel::updateStyleValue ("Edit style":
        //! NotationStyle::setStyleValue, Score::undoChangeStyleVal), only when the style's value differs
        const Sid sid = styleOf(pid, *property->model);
        const Shown shown = shownOf(pid, *property->items, property->part);
        PropertyValue value;
        if (sid == Sid::NOSTYLE || !shown.enabled || shown.undefined || !styleValue(sid, pid, shown.value, value)) {
            return false;
        }
        if (score->style().styleV(sid) != value) {
            score->startCmd(TranslatableString("undoableAction", "Edit style"));
            score->undoChangeStyleVal(sid, value);
            score->endCmd();
        }
        //! (then PropertyItem::resetToDefault)
        return inspectorDo(score, INSPECTOR_RESET, key);
    } else {
        return false;
    }
    leve::noteInputSelectionNotify(score);
    return true;
}

std::string leve::inspectorJson(const Score* score)
{
    if (!score) {
        return "null";
    }
    if (score->selection().isNone() || score->selection().elements().empty()) {
        return scoreJson(score);
    }
    const Lists lists = listsOf(score);
    if (lists.all.empty() && lists.instrumentNames.empty()) {
        return "null";
    }

    //! GeneralSettingsModel::updateAreGeneralPropertiesAvailable: not with a layout break or a system lock
    bool general = !lists.all.empty();
    for (const EngravingItem* item : lists.all) {
        if (item->type() == ElementType::LAYOUT_BREAK || item->type() == ElementType::SYSTEM_LOCK_INDICATOR) {
            general = false;
            break;
        }
    }
    //! AppearanceSettingsModel::updateIsVerticalOffsetAvailable
    const bool verticalOffset = std::none_of(lists.appearance.begin(), lists.appearance.end(), [](const EngravingItem* item) {
        return item->isBeam();
    });

    std::string json = "{\"general\": " + std::string(general ? "true" : "false") + ", \"master\": "
                       + (score->isMaster() ? "true" : "false") + ", \"units\": \"" + unitsOf(lists.appearance) + "\", \"verticalOffset\": "
                       + (verticalOffset ? "true" : "false") + ", \"appearance\": "
                       + (lists.appearance.empty() ? "false" : "true") + ", \"note\": " + (lists.note ? noteJson(score, lists) : "null")
                       + ", \"rest\": " + jsonBool(lists.rest) + ", \"signs\": " + signsJson(lists) + ", \"text\": " + textJson(score, lists)
                       + ", " + rangeJson(score) + ", " + partsJson(lists) + ", \"bend\": " + bendJson(lists.bends)
                       + ", \"chords\": " + chordsJson(lists.fboxes) + ", \"fret\": " + fretJson(lists.frets) + ", \"symbolFonts\": " + symbolFontsJson(score, lists.symbols)
                       + ", \"properties\": {";
    bool first = true;
    for (const Property& property : propertiesOf(lists)) {
        if (property.items->empty()) {
            //! (the page takes a property not here as one off)
            continue;
        }
        const Shown shown = shownOf(property.pid, *property.items, property.part);
        const bool styled = styleOf(property.pid, *property.model) != Sid::NOSTYLE;
        json += std::string(first ? "" : ", ") + "\"" + keyOf(property) + "\": {\"value\": "
                + (shown.enabled && !shown.undefined ? shown.value : "null") + ", \"enabled\": "
                + (shown.enabled ? "true" : "false") + ", \"modified\": " + (shown.modified ? "true" : "false")
                + ", \"styled\": " + (styled ? "true" : "false") + "}";
        first = false;
    }
    return json + "}}";
}
