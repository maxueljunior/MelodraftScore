/*
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * Item L10h: the Properties panel's General section, its Appearance and the notes' and rests' sections (leveinspector.h),
 * as MuseScore 4.7.6's src/inspector/qml/MuseScore/Inspector: abstractinspectormodel.cpp, general/
 * generalsettingsmodel.cpp, general/appearance/appearancesettingsmodel.cpp, notation/notes, notation/rests,
 * notation/beams/beammodesmodel.cpp, and internal/elementrepositoryservice.cpp. Item L10h2: the sections of the other
 * signs (notation/accidentals, articulations, clefs, keysignatures, timesignatures, barlines, tremolos, tuplets, frames,
 * fermatas, brackets, spacers, sectionbreaks, mmrests, measurerepeats, jumps, markers and playcounttext) and the rest of
 * the beams' (notation/notes/beams/beamsettingsmodel.cpp: feathering and height).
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
#include "engraving/dom/bracket.h"
#include "engraving/dom/bracketItem.h"
#include "engraving/dom/chord.h"
#include "engraving/dom/clef.h"
#include "engraving/dom/engravingitem.h"
#include "engraving/dom/fret.h"
#include "engraving/dom/harmony.h"
#include "engraving/dom/hook.h"
#include "engraving/dom/layoutbreak.h"
#include "engraving/dom/measure.h"
#include "engraving/dom/mmrest.h"
#include "engraving/dom/mscore.h"
#include "engraving/dom/note.h"
#include "engraving/dom/page.h"
#include "engraving/dom/property.h"
#include "engraving/dom/score.h"
#include "engraving/dom/segment.h"
#include "engraving/dom/spanner.h"
#include "engraving/dom/staff.h"
#include "engraving/dom/stem.h"
#include "engraving/dom/tapping.h"
#include "engraving/dom/tremolotwochord.h"
#include "engraving/style/style.h"
#include "engraving/types/dimension.h"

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

//! Item L10h2: what the beams' and the barlines' models do that is not a property's value: names of their own for
//! "inspector-set" (BeamSettingsModel's setFeatheringMode, setBeamHeightLeft and setBeamHeightRight, and
//! BarlineSettingsModel's applySpanPreset and setSpanIntervalAsStaffDefault)
const char FEATHERING[] = "beam/feathering";
const char POS_LEFT[] = "beam/posLeft";
const char POS_RIGHT[] = "beam/posRight";
const char SPAN_PRESET[] = "barline/spanPreset";
const char STAFF_DEFAULT[] = "barline/staffDefault";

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
};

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
        default:
            break;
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
    addFrame(properties, "fbox", &lists.fboxes, { Pid::SIZE_SPATIUM_DEPENDENT, Pid::FRET_FRAME_TEXT_SCALE, Pid::FRET_FRAME_DIAGRAM_SCALE,
                                                  Pid::FRET_FRAME_COLUMN_GAP, Pid::FRET_FRAME_ROW_GAP, Pid::FRET_FRAME_CHORDS_PER_ROW,
                                                  Pid::FRET_FRAME_H_ALIGN, Pid::TOP_GAP, Pid::BOTTOM_GAP,
                                                  Pid::PADDING_TO_NOTATION_ABOVE, Pid::PADDING_TO_NOTATION_BELOW, Pid::LEFT_MARGIN,
                                                  Pid::RIGHT_MARGIN, Pid::TOP_MARGIN, Pid::BOTTOM_MARGIN });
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
        return true;
    default:
        return false;
    }
}

//! Whether the panel shows the property in percent
bool percentPid(Pid pid)
{
    return pid == Pid::USER_STRETCH || pid == Pid::FRET_FRAME_TEXT_SCALE || pid == Pid::FRET_FRAME_DIAGRAM_SCALE;
}

//! AbstractInspectorModel::valueFromElementUnits, then the model's conversion (formatDoubleFunc for the leading space
//! and the minimum distance; the measure width in percent), as JSON; "" for a value the panel does not show
std::string shownValue(Pid pid, const PropertyValue& value, const EngravingItem* element, int part)
{
    if (!value.isValid()) {
        return "";
    }
    double real = 0.0;
    switch (value.type()) {
    case P_TYPE::BOOL:
        return value.toBool() ? "true" : "false";
    case P_TYPE::INT:
        return std::to_string(value.toInt());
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
    if (roundedPid(pid)) {
        real = roundDouble(real);
    } else if (percentPid(pid)) {
        real = roundDouble(real) * 100;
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
        out = PropertyValue(static_cast<int>(real));
        return true;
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
        out = PropertyValue(percentPid(pid) ? real / 100 : real);
        return true;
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
    if (pid == Pid::USER_STRETCH) {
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

const char* jsonBool(bool value)
{
    return value ? "true" : "false";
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
        { "playcount", &lists.playCounts },
    };
    for (const auto& [name, items] : others) {
        add(name, *items, "");
    }
    return "{" + json + "}";
}
}

bool leve::inspectorAction(const std::string& code)
{
    return code == INSPECTOR_SET || code == INSPECTOR_RESET || code == INSPECTOR_STYLE || code == INSPECTOR_ARRANGE;
}

bool leve::inspectorDo(Score* score, const std::string& code, const std::string& args)
{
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
    if (code == INSPECTOR_SET
        && (key == FEATHERING || key == POS_LEFT || key == POS_RIGHT || key == SPAN_PRESET || key == STAFF_DEFAULT)) {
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
        if (pid == Pid::SCALE) {
            //! Item L10h2: TimeSignatureSettingsModel: one way changed, the other as shown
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
    if (!score || score->selection().isNone()) {
        return "null";
    }
    const Lists lists = listsOf(score);
    if (lists.all.empty()) {
        return "null";
    }

    //! GeneralSettingsModel::updateAreGeneralPropertiesAvailable: not with a layout break or a system lock
    bool general = true;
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
                       + ", \"rest\": " + jsonBool(lists.rest) + ", \"signs\": " + signsJson(lists) + ", \"properties\": {";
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
