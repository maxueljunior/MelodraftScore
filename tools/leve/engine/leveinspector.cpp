/*
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * Item L10h: the Properties panel's General section, its Appearance and the notes' and rests' sections (leveinspector.h),
 * as MuseScore 4.7.6's src/inspector/qml/MuseScore/Inspector: abstractinspectormodel.cpp, general/
 * generalsettingsmodel.cpp, general/appearance/appearancesettingsmodel.cpp, notation/notes, notation/rests,
 * notation/beams/beammodesmodel.cpp, and internal/elementrepositoryservice.cpp.
 */
#include "leveinspector.h"

#include <algorithm>
#include <climits>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <functional>
#include <set>
#include <vector>

#include "engraving/dom/beam.h"
#include "engraving/dom/bracket.h"
#include "engraving/dom/bracketItem.h"
#include "engraving/dom/chord.h"
#include "engraving/dom/engravingitem.h"
#include "engraving/dom/fret.h"
#include "engraving/dom/harmony.h"
#include "engraving/dom/hook.h"
#include "engraving/dom/mscore.h"
#include "engraving/dom/note.h"
#include "engraving/dom/page.h"
#include "engraving/dom/property.h"
#include "engraving/dom/score.h"
#include "engraving/dom/stem.h"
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
};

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
};

std::vector<Property> propertiesOf(const Lists& lists)
{
    return {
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
    };
}

//! The property's name in the page's actions and in inspectorJson
std::string keyOf(const Property& property)
{
    const std::string name = propertyName(property.pid);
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

//! AbstractInspectorModel::valueFromElementUnits, then the model's conversion (formatDoubleFunc for the leading space
//! and the minimum distance; the measure width in percent), as JSON; "" for a value the panel does not show
std::string shownValue(Pid pid, const PropertyValue& value, const EngravingItem* element)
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
    if (pid == Pid::LEADING_SPACE || pid == Pid::MIN_DISTANCE || pid == Pid::LINE_WIDTH || pid == Pid::USER_LEN) {
        real = roundDouble(real);
    } else if (pid == Pid::USER_STRETCH) {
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

Shown shownOf(Pid pid, const Items& items)
{
    Shown shown;
    for (const EngravingItem* element : items) {
        const std::string current = shownValue(pid, element->getProperty(pid), element);
        if (current.empty()) {
            continue;
        }
        const std::string defaultValue = shownValue(pid, element->propertyDefault(pid), element);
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
        out = PropertyValue(pid == Pid::USER_STRETCH ? real / 100 : real);
        return true;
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
           + "\", \"stemUnits\": \"" + unitsOf(lists.stems) + "\", \"hookUnits\": \"" + unitsOf(lists.hooks) + "\"}";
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
        const std::string text = args.substr(newline + 1);
        PropertyValue probe;
        if (!elementValue(pid, text, property->items->front(), probe)) {
            return false;
        }
        if (pid == Pid::STEM_DIRECTION && property->items == &lists.stems) {
            setStemDirection(score, lists.stems, probe);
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
        const Shown shown = shownOf(pid, *property->items);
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
                       + ", \"rest\": " + jsonBool(lists.rest) + ", \"properties\": {";
    bool first = true;
    for (const Property& property : propertiesOf(lists)) {
        const Shown shown = shownOf(property.pid, *property.items);
        const bool styled = styleOf(property.pid, *property.model) != Sid::NOSTYLE;
        json += std::string(first ? "" : ", ") + "\"" + keyOf(property) + "\": {\"value\": "
                + (shown.enabled && !shown.undefined ? shown.value : "null") + ", \"enabled\": "
                + (shown.enabled ? "true" : "false") + ", \"modified\": " + (shown.modified ? "true" : "false")
                + ", \"styled\": " + (styled ? "true" : "false") + "}";
        first = false;
    }
    return json + "}}";
}
