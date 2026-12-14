/*
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * Item L10q: the plugins' runtime in the engine (see leveplugins.h). The API's wrappers (src/engraving/api/v1:
 * ScoreElement, EngravingItem, Note...) are handles into a table that lives while the plugin runs; each property is
 * looked up as the desktop's QJSEngine finds it on the wrapper: in the class apiv1::wrap gives the element, then in its
 * parents (leveapiproperties.h, from elements.h).
 */
#include "leveplugins.h"

#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <map>
#include <sstream>
#include <vector>

#include <emscripten.h>

#include "engraving/dom/accidental.h"
#include "engraving/dom/chord.h"
#include "engraving/dom/engravingitem.h"
#include "engraving/dom/note.h"
#include "engraving/dom/notedot.h"
#include "engraving/dom/property.h"
#include "engraving/dom/score.h"
#include "engraving/dom/select.h"

#include "leveapiproperties.h"
#include "leveedit.h"
#include "levenoteinput.h"
#include "leveselection.h"

using namespace mu::engraving;
using leve::api::ApiClass;

//! The worker runs the plugin that `args` says (Module.leveRunPlugin, leve/src/engine.worker.ts): 1 when it ran
EM_JS(int, leve_plugin_script, (const char* args), {
    return Module.leveRunPlugin ? Module.leveRunPlugin(UTF8ToString(args)) : 0;
});

namespace {
const char PLUGIN_RUN[] = "plugin-run";

//! The score of the plugin running (PluginAPI::curScore), null when none runs
Score* s_score = nullptr;
//! The wrappers handed to the script: a handle is the index here
std::vector<EngravingObject*> s_handles;
//! A command the plugin opened (Score::startCmd) and has not ended
bool s_cmdOpen = false;

int handleOf(EngravingObject* object)
{
    for (size_t i = 0; i < s_handles.size(); ++i) {
        if (s_handles[i] == object) {
            return static_cast<int>(i);
        }
    }
    s_handles.push_back(object);
    return static_cast<int>(s_handles.size() - 1);
}

EngravingObject* objectOf(const std::string& handle)
{
    char* end = nullptr;
    const long index = std::strtol(handle.c_str(), &end, 10);
    if (end == handle.c_str() || index < 0 || static_cast<size_t>(index) >= s_handles.size()) {
        return nullptr;
    }
    return s_handles[static_cast<size_t>(index)];
}

std::string jsonText(const std::string& text)
{
    std::string out = "\"";
    for (const unsigned char c : text) {
        switch (c) {
        case '"': out += "\\\""; break;
        case '\\': out += "\\\\"; break;
        case '\n': out += "\\n"; break;
        case '\r': out += "\\r"; break;
        case '\t': out += "\\t"; break;
        default:
            if (c < 0x20) {
                char escaped[8];
                std::snprintf(escaped, sizeof(escaped), "\\u%04x", c);
                out += escaped;
            } else {
                out += static_cast<char>(c);
            }
        }
    }
    return out + "\"";
}

std::string jsonNumber(double value)
{
    if (!std::isfinite(value)) {
        return "null";
    }
    char text[32];
    std::snprintf(text, sizeof(text), "%.17g", value);
    return text;
}

//! The wrapper class apiv1::wrap gives an element (its API_WRAP order), Staff for a staff, ScoreElement for the rest
ApiClass apiClassOf(const EngravingObject* object)
{
    if (!object->isEngravingItem()) {
        return object->isStaff() ? ApiClass::Staff : ApiClass::ScoreElement;
    }
    const EngravingItem* e = toEngravingItem(object);
    if (e->isTie()) {
        return ApiClass::Tie;
    }
    if (e->isOrnament()) {
        return ApiClass::Ornament;
    }
    if (e->isNote()) {
        return ApiClass::Note;
    }
    if (e->isChord()) {
        return ApiClass::Chord;
    }
    if (e->isChordRest()) {
        return ApiClass::ChordRest;
    }
    if (e->isTuplet()) {
        return ApiClass::Tuplet;
    }
    if (e->isDurationElement()) {
        return ApiClass::DurationElement;
    }
    if (e->isBeam()) {
        return ApiClass::Beam;
    }
    if (e->isLyrics()) {
        return ApiClass::Lyrics;
    }
    if (e->isSegment()) {
        return ApiClass::Segment;
    }
    if (e->isMeasure()) {
        return ApiClass::Measure;
    }
    if (e->isMeasureBase()) {
        return ApiClass::MeasureBase;
    }
    if (e->isSystem()) {
        return ApiClass::System;
    }
    if (e->isPage()) {
        return ApiClass::Page;
    }
    if (e->isSpannerSegment()) {
        return ApiClass::SpannerSegment;
    }
    if (e->isSpanner()) {
        return ApiClass::Spanner;
    }
    return ApiClass::EngravingItem;
}

//! The property `name` of the element's wrapper (or of a parent class), or null
const leve::api::ApiProperty* apiProperty(const EngravingObject* object, const std::string& name)
{
    for (ApiClass cls = apiClassOf(object);; cls = leve::api::apiParent(cls)) {
        for (const leve::api::ApiProperty& property : leve::api::API_PROPERTIES) {
            if (property.cls == cls && name == property.name) {
                return &property;
            }
        }
        if (cls == ApiClass::ScoreElement) {
            return nullptr;
        }
    }
}

//! ScoreElement::spatium
double spatiumOf(const EngravingObject* object)
{
    return object->isEngravingItem() ? toEngravingItem(object)->spatium() : object->score()->style().spatium();
}

std::string handleJson(EngravingObject* object)
{
    if (!object) {
        return "null";
    }
    //! ScoreElement::type (API 1: the number) and name (typeName)
    return "{\"h\": " + std::to_string(handleOf(object)) + ", \"t\": " + std::to_string(static_cast<int>(object->type()))
           + ", \"n\": " + jsonText(object->typeName()) + "}";
}

template<typename List>
std::string listJson(const List& list)
{
    std::string out = "[";
    for (auto* object : list) {
        out += (out.size() > 1 ? ", " : "") + handleJson(object);
    }
    return out + "]";
}

//! ScoreElement::get, as the script sees the value: {"v": ...}, or {} for undefined (a property the element has not)
std::string valueJson(const EngravingObject* object, Pid pid)
{
    const PropertyValue value = object->getProperty(pid);
    if (!value.isValid()) {
        return "{}";
    }
    const double spatium = spatiumOf(object);
    switch (value.type()) {
    case P_TYPE::BOOL:
        return std::string("{\"v\": ") + (value.toBool() ? "true" : "false") + "}";
    case P_TYPE::INT:
    case P_TYPE::SIZE_T:
        return "{\"v\": " + std::to_string(value.toInt()) + "}";
    case P_TYPE::REAL:
        return "{\"v\": " + jsonNumber(value.toReal()) + "}";
    case P_TYPE::SPATIUM:
        return "{\"v\": " + jsonNumber(value.value<Spatium>().val()) + "}";
    case P_TYPE::MILLIMETRE:
        return "{\"v\": " + jsonNumber(value.toReal() / spatium) + "}";
    case P_TYPE::POINT: {
        const PointF point = value.value<PointF>() / spatium;
        return "{\"v\": {\"x\": " + jsonNumber(point.x()) + ", \"y\": " + jsonNumber(point.y()) + "}}";
    }
    case P_TYPE::STRING:
        return "{\"v\": " + jsonText(value.value<String>().toStdString()) + "}";
    case P_TYPE::COLOR: {
        //! A QColor, which the script compares with a text as QVariant's QString conversion gives it (QColor::name:
        //! "#rrggbb", "#aarrggbb" when not opaque)
        const Color color = value.value<Color>();
        char text[16];
        if (color.alpha() == 255) {
            std::snprintf(text, sizeof(text), "#%02x%02x%02x", color.red(), color.green(), color.blue());
        } else {
            std::snprintf(text, sizeof(text), "#%02x%02x%02x%02x", color.alpha(), color.red(), color.green(), color.blue());
        }
        return std::string("{\"v\": \"") + text + "\"}";
    }
    case P_TYPE::FRACTION: {
        //! FractionWrapper (numerator, denominator, ticks, str)
        const Fraction f = value.value<Fraction>();
        return "{\"v\": {\"numerator\": " + std::to_string(f.numerator()) + ", \"denominator\": " + std::to_string(f.denominator())
               + ", \"ticks\": " + std::to_string(f.ticks()) + ", \"str\": " + jsonText(f.toString().toStdString()) + "}}";
    }
    default:
        break;
    }
    //! The enums (API 1: their numbers)
    if (value.isEnum()) {
        return "{\"v\": " + std::to_string(value.toInt()) + "}";
    }
    //! The other kinds (an alignment, a list, a curve...) wait for the plugins that use them
    return "{}";
}

//! A "#rrggbb" or "#aarrggbb" (QColor's text forms), or a "#rgb"
bool parseColor(const std::string& text, Color& color)
{
    if (text.empty() || text[0] != '#') {
        return false;
    }
    std::string hex = text.substr(1);
    if (hex.size() == 3) {
        hex = { hex[0], hex[0], hex[1], hex[1], hex[2], hex[2] };
    }
    if (hex.size() != 6 && hex.size() != 8) {
        return false;
    }
    char* end = nullptr;
    const unsigned long number = std::strtoul(hex.c_str(), &end, 16);
    if (*end != '\0') {
        return false;
    }
    const int alpha = hex.size() == 8 ? static_cast<int>((number >> 24) & 0xff) : 255;
    color = Color(static_cast<int>((number >> 16) & 0xff), static_cast<int>((number >> 8) & 0xff), static_cast<int>(number & 0xff), alpha);
    return true;
}

//! ScoreElement::set: the value converted as PropertyValue::fromQVariant does for the property's type
bool setValue(EngravingObject* object, Pid pid, const std::string& value)
{
    if (value.size() < 2 || value[1] != ':') {
        return false;
    }
    const char kind = value[0];
    const std::string text = value.substr(2);
    const double number = std::strtod(text.c_str(), nullptr);
    const double spatium = spatiumOf(object);
    PropertyValue newValue;
    switch (propertyType(pid)) {
    case P_TYPE::BOOL:
        newValue = PropertyValue(kind == 's' ? !text.empty() : number != 0.0);
        break;
    case P_TYPE::INT:
        newValue = PropertyValue(static_cast<int>(number));
        break;
    case P_TYPE::REAL:
        newValue = PropertyValue(number);
        break;
    case P_TYPE::SPATIUM:
        newValue = PropertyValue(Spatium(number));
        break;
    case P_TYPE::MILLIMETRE:
        newValue = PropertyValue(Millimetre(number * spatium));
        break;
    case P_TYPE::POINT: {
        const size_t comma = text.find(',');
        if (kind != 'p' || comma == std::string::npos) {
            return false;
        }
        newValue = PropertyValue(PointF(std::strtod(text.c_str(), nullptr), std::strtod(text.c_str() + comma + 1, nullptr)) * spatium);
        break;
    }
    case P_TYPE::STRING:
        newValue = PropertyValue(String::fromStdString(text));
        break;
    case P_TYPE::COLOR: {
        Color color;
        if (kind != 's' || !parseColor(text, color)) {
            return false;
        }
        newValue = PropertyValue(color);
        break;
    }
    default:
        //! The enums take their numbers (PropertyValue's int to enum)
        if (kind != 'n' && kind != 'b') {
            return false;
        }
        newValue = PropertyValue(static_cast<int>(number));
        break;
    }
    const PropertyFlags flags = object->propertyFlags(pid);
    object->undoChangeProperty(pid, newValue, flags == PropertyFlags::NOSTYLE ? flags : PropertyFlags::UNSTYLED);
    return true;
}

//! The wrappers' own properties (Q_PROPERTY with a getter of their own), those the plugins use so far
bool ownProperty(EngravingObject* object, const std::string& name, std::string& out)
{
    if (name == "type") {
        out = "{\"v\": " + std::to_string(static_cast<int>(object->type())) + "}";
    } else if (name == "name") {
        out = "{\"v\": " + jsonText(object->typeName()) + "}";
    } else if (name == "userName") {
        out = "{\"v\": " + jsonText(object->translatedTypeUserName().toStdString()) + "}";
    } else if (name == "parent" && object->isEngravingItem()) {
        EngravingObject* parent = object->explicitParent();
        out = "{\"v\": " + handleJson(parent && parent->isEngravingItem() ? parent : nullptr) + "}";
    } else if (name == "staffIdx" && object->isEngravingItem()) {
        out = "{\"v\": " + std::to_string(toEngravingItem(object)->staffIdx()) + "}";
    } else if (name == "accidental" && object->isNote()) {
        out = "{\"v\": " + handleJson(toNote(object)->accidental()) + "}";
    } else if (name == "dots" && object->isNote()) {
        out = "{\"v\": " + listJson(toNote(object)->dots()) + "}";
    } else if (name == "notes" && object->isChord()) {
        out = "{\"v\": " + listJson(toChord(object)->notes()) + "}";
    } else {
        return false;
    }
    return true;
}

//! PluginAPI::cmd's old codes (COMPAT_CMD_MAP)
std::string compatCode(const std::string& code)
{
    static const std::map<std::string, std::string> COMPAT = {
        { "escape", "action://notation/cancel" },
        { "cut", "action://notation/cut" },
        { "copy", "action://notation/copy" },
        { "paste", "action://notation/paste" },
        { "paste-half", "notation-paste-half" },
        { "paste-double", "notation-paste-double" },
        { "select-all", "notation-select-all" },
        { "delete", "action://notation/delete" },
        { "next-chord", "notation-move-right" },
        { "prev-chord", "notation-move-left" },
        { "prev-measure", "notation-move-left-quickly" },
    };
    const auto it = COMPAT.find(code);
    return it == COMPAT.end() ? code : it->second;
}
}

bool leve::pluginAction(const std::string& code)
{
    return code == PLUGIN_RUN;
}

bool leve::pluginRun(Score* score, const std::string& args, ActionOut& out)
{
    s_score = score;
    s_handles.clear();
    s_cmdOpen = false;
    const bool ran = leve_plugin_script(args.c_str()) == 1;
    if (s_cmdOpen) {
        score->endCmd();
        s_cmdOpen = false;
    }
    s_score = nullptr;
    s_handles.clear();
    //! The notation changed (Score::endCmd's notationChanged): the page asks for the selection again
    out.click.changed = true;
    leve::noteInputSelectionNotify(score);
    return ran;
}

std::string leve::pluginRequest(const std::string& request)
{
    Score* score = s_score;
    if (!score) {
        return "null";
    }
    std::vector<std::string> lines;
    std::istringstream in(request);
    for (std::string line; std::getline(in, line);) {
        lines.push_back(line);
    }
    const std::string op = lines.empty() ? std::string() : lines[0];
    const auto line = [&](size_t i) { return i < lines.size() ? lines[i] : std::string(); };

    if (op == "selection") {
        return "{\"v\": " + listJson(score->selection().elements()) + "}";
    }
    if (op == "get" || op == "set") {
        EngravingObject* object = objectOf(line(1));
        const std::string name = line(2);
        if (!object) {
            return "{}";
        }
        std::string own;
        if (op == "get" && ownProperty(object, name, own)) {
            return own;
        }
        const leve::api::ApiProperty* property = apiProperty(object, name);
        if (!property) {
            return op == "get" ? "{\"absent\": true}" : "{\"v\": false}";
        }
        if (op == "get") {
            return valueJson(object, property->pid);
        }
        //! (a read-only property: the QJSEngine leaves it as it is)
        //! (the value is the rest of the request, a text with its line breaks)
        size_t at = 0;
        for (int breaks = 0; breaks < 3 && at != std::string::npos; ++breaks) {
            at = request.find('\n', at == 0 && breaks == 0 ? 0 : at + 1);
        }
        const std::string value = at == std::string::npos ? std::string() : request.substr(at + 1);
        const bool done = !property->readOnly && setValue(object, property->pid, value);
        return std::string("{\"v\": ") + (done ? "true" : "false") + "}";
    }
    if (op == "start") {
        //! apiv1::Score::startCmd: NotationUndoStack::prepareChanges ("Plugin edit" without a name), locked
        if (!s_cmdOpen) {
            const std::string name = line(1);
            score->startCmd(name.empty() ? TranslatableString("undoableAction", "Plugin edit")
                            : TranslatableString::untranslatable(String::fromStdString(name)));
            s_cmdOpen = true;
        }
        return "{\"v\": true}";
    }
    if (op == "end") {
        if (s_cmdOpen) {
            score->endCmd(line(1) == "1");
            s_cmdOpen = false;
            leve::noteInputSelectionNotify(score);
        }
        return "{\"v\": true}";
    }
    if (op == "cmd") {
        //! PluginAPI::cmd: the dispatcher, with the selection's actions and the others of the page
        const std::string code = compatCode(line(1));
        leve::SelectionClick click;
        if (leve::selectionAction(score, code, click)) {
            return "{\"v\": true}";
        }
        leve::ActionOut actionOut;
        const bool done = leve::actionKnown(code) && leve::action(score, code, std::string(), actionOut);
        return std::string("{\"v\": ") + (done ? "true" : "false") + "}";
    }
    return "{}";
}
