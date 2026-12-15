/*
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * Items L10q and L10q2: the plugins' runtime in the engine (see leveplugins.h). The API's wrappers (src/engraving/api/v1:
 * ScoreElement, EngravingItem, Note, Score, Part, Staff, Cursor...) are handles into a table that lives while the plugin
 * runs; each property is looked up as the desktop's QJSEngine finds it on the wrapper: the wrapper's own properties and
 * methods (Q_PROPERTY with a getter of its own, Q_INVOKABLE), then the element's properties in the class apiv1::wrap
 * gives the element and in its parents (leveapiproperties.h, from elements.h). The code of each own property and method
 * is the desktop's (api/v1/elements.h and .cpp, score.cpp, part.h, cursor.cpp, selection.cpp, style.cpp,
 * qmlpluginapi.cpp), on the engine's types instead of Qt's.
 */
#include "leveplugins.h"

#include <algorithm>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <map>
#include <memory>
#include <set>
#include <sstream>
#include <unordered_map>
#include <vector>

#include <emscripten.h>

#include "engraving/dom/accidental.h"
#include "engraving/dom/anchors.h"
#include "engraving/dom/arpeggio.h"
#include "engraving/dom/beam.h"
#include "engraving/dom/bracketItem.h"
#include "engraving/dom/chord.h"
#include "engraving/dom/chordrest.h"
#include "engraving/dom/clef.h"
#include "engraving/dom/engravingitem.h"
#include "engraving/dom/factory.h"
#include "engraving/dom/hook.h"
#include "engraving/dom/input.h"
#include "engraving/dom/lyrics.h"
#include "engraving/dom/measure.h"
#include "engraving/dom/measurebase.h"
#include "engraving/dom/measurenumber.h"
#include "engraving/dom/note.h"
#include "engraving/dom/notedot.h"
#include "engraving/dom/page.h"
#include "engraving/dom/part.h"
#include "engraving/dom/pitchspelling.h"
#include "engraving/dom/property.h"
#include "engraving/dom/repeatlist.h"
#include "engraving/dom/rest.h"
#include "engraving/dom/score.h"
#include "engraving/dom/segment.h"
#include "engraving/dom/select.h"
#include "engraving/dom/spanner.h"
#include "engraving/dom/staff.h"
#include "engraving/dom/stafftype.h"
#include "engraving/dom/stem.h"
#include "engraving/dom/stemslash.h"
#include "engraving/dom/system.h"
#include "engraving/dom/tie.h"
#include "engraving/dom/timesig.h"
#include "engraving/dom/tremolosinglechord.h"
#include "engraving/dom/tremolotwochord.h"
#include "engraving/dom/tuplet.h"
#include "engraving/editing/undo.h"
#include "engraving/style/defaultstyle.h"
#include "engraving/style/style.h"
#include "engraving/types/symnames.h"

#include "leveapienums.h"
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

//---------------------------------------------------------
//   The values a script gives (one line each): "b:<0|1>", "n:<number>", "s:<text, \n and \\ escaped>",
//   "p:<x>,<y>", "f:<numerator>/<denominator>", "h:<handle>", "u:" (null)
//---------------------------------------------------------

struct Arg {
    char kind = 'u';
    std::string text;
    double number = 0.0;
};

Arg parseArg(const std::string& line)
{
    Arg arg;
    if (line.size() < 2 || line[1] != ':') {
        return arg;
    }
    arg.kind = line[0];
    const std::string raw = line.substr(2);
    if (arg.kind == 's') {
        for (size_t i = 0; i < raw.size(); ++i) {
            if (raw[i] == '\\' && i + 1 < raw.size()) {
                ++i;
                arg.text += raw[i] == 'n' ? '\n' : raw[i];
            } else {
                arg.text += raw[i];
            }
        }
    } else {
        arg.text = raw;
    }
    arg.number = std::strtod(arg.text.c_str(), nullptr);
    return arg;
}

bool argFraction(const Arg& arg, Fraction& f)
{
    if (arg.kind != 'f') {
        return false;
    }
    const size_t slash = arg.text.find('/');
    if (slash == std::string::npos) {
        return false;
    }
    f = Fraction(std::atoi(arg.text.c_str()), std::atoi(arg.text.c_str() + slash + 1));
    return true;
}

int argInt(const Arg& arg) { return static_cast<int>(arg.number); }
bool argBool(const Arg& arg) { return arg.kind == 's' ? !arg.text.empty() : arg.number != 0.0; }

//---------------------------------------------------------
//   PluginCursor: apiv1::Cursor (api/v1/cursor.cpp), on the engine's types
//---------------------------------------------------------

class PluginCursor
{
public:
    explicit PluginCursor(Score* s)
        : m_score(s), m_is(std::make_unique<InputState>()) {}

    Score* m_score = nullptr;
    SegmentType m_filter = SegmentType::ChordRest;
    std::unique_ptr<InputState> m_is;
    int m_inputStateMode = 0; // INPUT_STATE_INDEPENDENT

    InputState& inputState() { return m_is ? *m_is : m_score->inputState(); }
    Segment* segment() { return inputState().segment(); }
    void setSegment(Segment* seg) { inputState().setSegment(seg); }
    int track() { return static_cast<int>(inputState().track()); }

    void setTrack(int t)
    {
        if (m_score->ntracks() == 0) {
            return;
        }
        inputState().setTrack(static_cast<track_idx_t>(std::clamp(t, 0, int(m_score->ntracks() - 1))));
    }

    void setInputStateMode(int val)
    {
        if (val == 1) {
            m_is.reset();
        } else {
            m_is = std::make_unique<InputState>();
        }
        m_inputStateMode = val;
    }

    Fraction fraction()
    {
        const Segment* seg = segment();
        return seg ? seg->tick() : Fraction(0, 1);
    }

    EngravingItem* currentElement()
    {
        const int t = track();
        Segment* seg = segment();
        return seg && seg->element(t) ? seg->element(t) : nullptr;
    }

    void nextInTrack()
    {
        const int t = track();
        Segment* seg = segment();
        while (seg && !seg->element(t)) {
            seg = seg->next1(m_filter);
        }
        setSegment(seg);
    }

    void prevInTrack()
    {
        const int t = track();
        Segment* seg = segment();
        if (seg) {
            seg = seg->prev1(m_filter);
        }
        while (seg && !seg->element(t)) {
            seg = seg->prev1(m_filter);
        }
        setSegment(seg);
    }

    void rewind(int mode)
    {
        if (mode == 0) { // SCORE_START
            Measure* m = m_score->firstMeasure();
            if (m) {
                setSegment(m->first(m_filter));
                nextInTrack();
            } else {
                setSegment(nullptr);
            }
        } else if (mode == 1) { // SELECTION_START
            if (!m_score->selection().isRange()) {
                return;
            }
            setSegment(m_score->selection().startSegment());
            setTrack(static_cast<int>(m_score->selection().staffStart() * VOICES));
            nextInTrack();
        } else if (mode == 2) { // SELECTION_END
            if (!m_score->selection().isRange()) {
                return;
            }
            setSegment(m_score->selection().endSegment());
            setTrack(static_cast<int>((m_score->selection().staffEnd() * VOICES) - 1));
        }
    }

    void rewindToTick(int tick)
    {
        Segment* seg = m_score->tick2leftSegment(Fraction::fromTicks(tick + 1));
        if (seg && !(seg->segmentType() & m_filter)) {
            seg = m_score->tick2segment(seg->tick(), true, m_filter);
        }
        setSegment(seg);
        nextInTrack();
    }

    void rewindToFraction(const Fraction& fraction)
    {
        if (!fraction.isValid() || fraction.negative()) {
            return;
        }
        Segment* seg = m_score->tick2segment(fraction, true, m_filter);
        if (!seg && m_filter & SegmentType::TimeTick) {
            Measure* measure = m_score->tick2measure(fraction);
            if (measure) {
                TimeTickAnchor* anchor = EditTimeTickAnchors::createTimeTickAnchor(measure, fraction - measure->tick(),
                                                                                   track2staff(track()));
                EditTimeTickAnchors::updateLayout(measure);
                seg = anchor->segment();
            }
        }
        setSegment(seg);
    }

    bool next()
    {
        if (!segment()) {
            return false;
        }
        setSegment(segment()->next1(m_filter));
        nextInTrack();
        return segment();
    }

    bool prev()
    {
        if (!segment()) {
            return false;
        }
        prevInTrack();
        return segment();
    }

    bool nextMeasure()
    {
        if (!segment()) {
            return false;
        }
        Measure* m = segment()->measure()->nextMeasure();
        if (!m) {
            setSegment(nullptr);
            return false;
        }
        setSegment(m->first(m_filter));
        nextInTrack();
        return segment();
    }

    void setDuration(int z, int n)
    {
        TDuration d(Fraction(z, n));
        if (!d.isValid()) {
            d = TDuration(DurationType::V_QUARTER);
        }
        inputState().setDuration(d);
    }

    void addNote(int pitch, bool addToChord)
    {
        if (!pitchIsValid(pitch) || !segment()) {
            return;
        }
        if (!inputState().duration().isValid()) {
            setDuration(1, 4);
        }
        NoteVal nval(pitch);
        m_score->addPitch(nval, addToChord, m_is.get());
    }

    void addRest()
    {
        if (!segment()) {
            return;
        }
        if (!inputState().duration().isValid()) {
            setDuration(1, 4);
        }
        m_score->enterRest(inputState().duration(), m_is.get());
    }

    void addTuplet(const Fraction& fRatio, const Fraction& fDuration)
    {
        if (!segment()) {
            return;
        }
        if (!fRatio.isValid() || fRatio.isZero() || fRatio.negative()
            || !fDuration.isValid() || fDuration.isZero() || fDuration.negative()) {
            return;
        }
        Measure* tupletMeasure = segment()->measure();
        const Fraction tupletTick = segment()->tick();
        if (tupletTick + fDuration > tupletMeasure->endTick()) {
            return;
        }
        const Fraction baseLen = fDuration * Fraction(1, fRatio.denominator());
        if (!TDuration::isValid(baseLen)) {
            return;
        }
        m_score->expandVoice(inputState().segment(), inputState().track());
        ChordRest* cr = inputState().cr();
        if (!cr) {
            return;
        }
        m_score->changeCRlen(cr, fDuration);
        Tuplet* tuplet = new Tuplet(tupletMeasure);
        tuplet->setParent(tupletMeasure);
        tuplet->setTrack(track());
        tuplet->setTick(tupletTick);
        tuplet->setRatio(fRatio);
        tuplet->setTicks(fDuration);
        tuplet->setBaseLen(baseLen);
        m_score->cmdCreateTuplet(cr, tuplet);
        inputState().setSegment(tupletMeasure->tick2segment(tupletTick));
        inputState().setDuration(baseLen);
    }
};

//---------------------------------------------------------
//   The handles
//---------------------------------------------------------

struct Wrapper {
    EngravingObject* object = nullptr;
    PluginCursor* cursor = nullptr;
};

//! The score of the plugin running (PluginAPI::curScore), null when none runs
Score* s_score = nullptr;
//! The wrappers handed to a script: a handle is the index here
struct Table {
    std::vector<Wrapper> handles;
    //! Each element's handle in this run, and all the ones it has (one for each run that read it)
    std::unordered_map<const EngravingObject*, int> index;
    std::unordered_multimap<const EngravingObject*, int> all;
    std::vector<std::unique_ptr<PluginCursor> > cursors;
    //! The elements the plugin owns (Ownership::PLUGIN: made by newElement or clone, not added to the score yet)
    std::set<EngravingObject*> owned;
};
//! The table of the plugin running, and (item L10q20) the ones of the windows of plugins that are open, kept between
//! their runs: a window's properties may hold an element, a cursor or a new element, as the desktop's do
Table s_table;
std::string s_kept;
std::map<std::string, Table> s_tables;
//! A command the plugin opened (Score::startCmd) and has not ended
bool s_cmdOpen = false;

int handleOf(EngravingObject* object)
{
    const auto known = s_table.index.find(object);
    if (known != s_table.index.end()) {
        return known->second;
    }
    s_table.handles.push_back({ object, nullptr });
    const int handle = static_cast<int>(s_table.handles.size() - 1);
    s_table.index[object] = handle;
    s_table.all.emplace(object, handle);
    return handle;
}

//! `object` as the handle `at` (an element of an earlier run, in a run done again)
void setHandle(size_t at, EngravingObject* object)
{
    if (s_table.handles.size() <= at) {
        s_table.handles.resize(at + 1);
    }
    s_table.handles[at].object = object;
    s_table.index[object] = static_cast<int>(at);
    s_table.all.emplace(object, static_cast<int>(at));
}

//! An element, a segment or a score goes (EngravingObject's destructor, patch 0054): no table names it any more
void forgetObject(Table& table, const EngravingObject* object)
{
    const auto known = table.all.equal_range(object);
    for (auto handle = known.first; handle != known.second; ++handle) {
        table.handles[static_cast<size_t>(handle->second)].object = nullptr;
    }
    table.all.erase(known.first, known.second);
    table.index.erase(object);
    table.owned.erase(const_cast<EngravingObject*>(object));
    if (object->isScore()) {
        //! (the new elements made for it are left as they are: nothing of theirs can be read any more)
        for (auto owned = table.owned.begin(); owned != table.owned.end();) {
            if ((*owned)->score() != object) {
                ++owned;
                continue;
            }
            const auto handles = table.all.equal_range(*owned);
            for (auto handle = handles.first; handle != handles.second; ++handle) {
                table.handles[static_cast<size_t>(handle->second)].object = nullptr;
            }
            table.all.erase(handles.first, handles.second);
            table.index.erase(*owned);
            owned = table.owned.erase(owned);
        }
    }
    for (auto& cursor : table.cursors) {
        if (cursor->m_score == object) {
            for (Wrapper& w : table.handles) {
                w.cursor = w.cursor == cursor.get() ? nullptr : w.cursor;
            }
            cursor->m_score = nullptr;
        } else if (cursor->m_is) {
            if (cursor->m_is->segment() == object) {
                cursor->m_is->setSegment(nullptr);
            }
            if (cursor->m_is->lastSegment() == object) {
                cursor->m_is->setLastSegment(nullptr);
            }
        }
    }
}

void objectDestroyed(EngravingObject* object)
{
    forgetObject(s_table, object);
    for (auto& kept : s_tables) {
        forgetObject(kept.second, object);
    }
}

//! Empties s_table: the elements the plugin made and did not add go with it (their wrappers delete them,
//! ScoreElement::~ScoreElement); one that goes with another leaves `owned` (objectDestroyed)
void emptyTable()
{
    while (!s_table.owned.empty()) {
        EngravingObject* object = *s_table.owned.begin();
        s_table.owned.erase(s_table.owned.begin());
        delete object;
    }
    s_table = Table();
}

Wrapper* wrapperOf(const std::string& handle)
{
    char* end = nullptr;
    const long index = std::strtol(handle.c_str(), &end, 10);
    if (end == handle.c_str() || index < 0 || static_cast<size_t>(index) >= s_table.handles.size()) {
        return nullptr;
    }
    Wrapper* w = &s_table.handles[static_cast<size_t>(index)];
    return w->object || w->cursor ? w : nullptr;
}

EngravingObject* argObject(const Arg& arg)
{
    if (arg.kind != 'h') {
        return nullptr;
    }
    Wrapper* w = wrapperOf(arg.text);
    return w ? w->object : nullptr;
}

EngravingItem* argItem(const Arg& arg)
{
    EngravingObject* o = argObject(arg);
    return o && o->isEngravingItem() ? toEngravingItem(o) : nullptr;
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

std::string jsonText(const String& text) { return jsonText(text.toStdString()); }

std::string jsonNumber(double value)
{
    if (!std::isfinite(value)) {
        return "null";
    }
    char text[32];
    std::snprintf(text, sizeof(text), "%.17g", value);
    return text;
}

//! A Q_PROPERTY of type float (EngravingItem's offsetX, posX...): the value as the float the desktop gives
std::string jsonFloat(double value) { return jsonNumber(static_cast<double>(static_cast<float>(value))); }
std::string jsonBool(bool value) { return value ? "true" : "false"; }
std::string jsonInt(long long value) { return std::to_string(value); }

std::string fractionJson(const Fraction& f)
{
    return "{\"f\": [" + std::to_string(f.numerator()) + ", " + std::to_string(f.denominator()) + "]}";
}

std::string pointJson(double x, double y) { return "{\"pt\": [" + jsonNumber(x) + ", " + jsonNumber(y) + "]}"; }

std::string rectJson(const RectF& r, double spatium)
{
    return "{\"rect\": [" + jsonNumber(r.x() / spatium) + ", " + jsonNumber(r.y() / spatium) + ", " + jsonNumber(r.width() / spatium)
           + ", " + jsonNumber(r.height() / spatium) + "]}";
}

std::string handleJson(EngravingObject* object)
{
    if (!object) {
        return "null";
    }
    //! ScoreElement::type (API 1: the number) and name (typeName)
    return "{\"h\": " + std::to_string(handleOf(object)) + ", \"t\": " + std::to_string(static_cast<int>(object->type()))
           + ", \"n\": " + jsonText(std::string(object->typeName())) + "}";
}

std::string cursorJson(PluginCursor* cursor)
{
    s_table.handles.push_back({ nullptr, cursor });
    return "{\"h\": " + std::to_string(s_table.handles.size() - 1) + ", \"t\": -1, \"n\": \"Cursor\"}";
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

//! A color as the script reads it: QColor's text ("#rrggbb", "#aarrggbb" when not opaque)
std::string colorJson(const Color& color)
{
    char text[16];
    if (color.alpha() == 255) {
        std::snprintf(text, sizeof(text), "#%02x%02x%02x", color.red(), color.green(), color.blue());
    } else {
        std::snprintf(text, sizeof(text), "#%02x%02x%02x%02x", color.alpha(), color.red(), color.green(), color.blue());
    }
    return std::string("\"") + text + "\"";
}

//! PropertyValue::toQVariant as the script sees it; with `spatium`, ScoreElement::get's units (points, millimetres
//! and spatium values in spatium units, a fraction as a Fraction wrapper)
std::string variantJson(const PropertyValue& value, double spatium)
{
    if (!value.isValid()) {
        return "";
    }
    switch (value.type()) {
    case P_TYPE::BOOL: return jsonBool(value.toBool());
    case P_TYPE::INT:
    case P_TYPE::SIZE_T: return jsonInt(value.toInt());
    case P_TYPE::REAL: return jsonNumber(value.toReal());
    case P_TYPE::SPATIUM: return jsonNumber(value.value<Spatium>().val());
    case P_TYPE::MILLIMETRE: return jsonNumber(spatium > 0 ? value.toReal() / spatium : value.value<Millimetre>().val());
    case P_TYPE::POINT: {
        const PointF point = spatium > 0 ? value.value<PointF>() / spatium : value.value<PointF>();
        return pointJson(point.x(), point.y());
    }
    case P_TYPE::STRING: return jsonText(value.value<String>());
    case P_TYPE::COLOR: return colorJson(value.value<Color>());
    case P_TYPE::FRACTION: return fractionJson(value.value<Fraction>());
    case P_TYPE::SYMID: return jsonInt(static_cast<int>(value.value<SymId>()));
    case P_TYPE::ALIGN: {
        const Align a = value.value<Align>();
        return "[" + jsonInt(static_cast<int>(a.horizontal)) + ", " + jsonInt(static_cast<int>(a.vertical)) + "]";
    }
    default:
        break;
    }
    //! The enums (API 1: their numbers)
    if (value.isEnum()) {
        return jsonInt(value.toInt());
    }
    //! The other kinds (a list, a curve...) wait for the plugins that use them
    return "";
}

//! ScoreElement::get, as the script sees the value: {"v": ...}, or {} for undefined
std::string valueJson(const EngravingObject* object, Pid pid)
{
    const std::string v = variantJson(object->getProperty(pid), spatiumOf(object));
    return v.empty() ? "{}" : "{\"v\": " + v + "}";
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

//! enums::Align's number as the engine's Align (scoreelement.cpp's alignHFromApiValue and alignVFromApiValue)
Align alignFromApi(int api)
{
    AlignH h = AlignH::LEFT;
    switch (api & (1 | 2 | 32)) {
    case 1: h = AlignH::RIGHT; break;
    case 2: h = AlignH::HCENTER; break;
    default: break;
    }
    AlignV v = AlignV::TOP;
    switch (api & (4 | 8 | 16)) {
    case 4: v = AlignV::BOTTOM; break;
    case 8: v = AlignV::VCENTER; break;
    case 16: v = AlignV::BASELINE; break;
    default: break;
    }
    return Align { h, v };
}

//! The value as a property of type `type` (PropertyValue::fromQVariant, and ScoreElement::set's units when `spatium`)
bool toPropertyValue(P_TYPE type, const Arg& arg, double spatium, PropertyValue& out)
{
    switch (type) {
    case P_TYPE::BOOL: out = PropertyValue(argBool(arg)); return true;
    case P_TYPE::INT: out = PropertyValue(argInt(arg)); return true;
    case P_TYPE::REAL: out = PropertyValue(arg.number); return true;
    case P_TYPE::SPATIUM: out = PropertyValue(Spatium(arg.number)); return true;
    case P_TYPE::MILLIMETRE: out = PropertyValue(Millimetre(spatium > 0 ? arg.number * spatium : arg.number)); return true;
    case P_TYPE::POINT: {
        const size_t comma = arg.text.find(',');
        if (arg.kind != 'p' || comma == std::string::npos) {
            return false;
        }
        PointF p(std::strtod(arg.text.c_str(), nullptr), std::strtod(arg.text.c_str() + comma + 1, nullptr));
        out = PropertyValue(spatium > 0 ? p * spatium : p);
        return true;
    }
    case P_TYPE::STRING: out = PropertyValue(String::fromStdString(arg.text)); return true;
    case P_TYPE::COLOR: {
        Color color;
        if (arg.kind != 's' || !parseColor(arg.text, color)) {
            return false;
        }
        out = PropertyValue(color);
        return true;
    }
    case P_TYPE::FRACTION: {
        Fraction f;
        if (!argFraction(arg, f)) {
            return false;
        }
        out = PropertyValue(f);
        return true;
    }
    case P_TYPE::ALIGN:
        if (arg.kind != 'n') {
            return false;
        }
        out = PropertyValue(alignFromApi(argInt(arg)));
        return true;
    default:
        //! The enums take their numbers (PropertyValue's int to enum)
        if (arg.kind != 'n' && arg.kind != 'b') {
            return false;
        }
        out = PropertyValue(argInt(arg));
        return true;
    }
}

//! ScoreElement::set: with undo for an element of the score, directly for one the plugin owns
bool setValue(EngravingObject* object, Pid pid, const Arg& arg)
{
    PropertyValue newValue;
    if (pid == Pid::TIMESIG_ACTUAL && object->isMeasure() && !s_table.owned.count(object)) {
        Fraction f;
        if (!argFraction(arg, f)) {
            return false;
        }
        Measure* m = toMeasure(object);
        if (m->ticks() != f) {
            m->adjustToLen(f);
        }
        return true;
    }
    if (!toPropertyValue(propertyType(pid), arg, spatiumOf(object), newValue)) {
        return false;
    }
    const PropertyFlags f = object->propertyFlags(pid);
    const PropertyFlags newFlags = f == PropertyFlags::NOSTYLE ? f : PropertyFlags::UNSTYLED;
    if (s_table.owned.count(object)) {
        object->setProperty(pid, newValue);
        object->setPropertyFlags(pid, newFlags);
    } else {
        object->undoChangeProperty(pid, newValue, newFlags);
    }
    return true;
}

//---------------------------------------------------------
//   Adding and removing (elements.cpp's addInternal and remove)
//---------------------------------------------------------

bool noteChildAllowed(ElementType type)
{
    switch (type) {
    case ElementType::NOTEHEAD:
    case ElementType::NOTEDOT:
    case ElementType::FINGERING:
    case ElementType::SYMBOL:
    case ElementType::IMAGE:
    case ElementType::TEXT:
    case ElementType::BEND:
    case ElementType::TIE:
    case ElementType::PARTIAL_TIE:
    case ElementType::LAISSEZ_VIB:
    case ElementType::ACCIDENTAL:
    case ElementType::TEXTLINE:
    case ElementType::NOTELINE:
    case ElementType::GLISSANDO:
    case ElementType::HAMMER_ON_PULL_OFF:
        return true;
    default:
        return false;
    }
}

void noteAddInternal(Note* note, EngravingItem* s)
{
    s->setScore(note->score());
    s->setParent(note);
    s->setTrack(note->track());
    if (noteChildAllowed(s->type())) {
        note->score()->undoAddElement(s);
    }
}

void chordAddInternal(Chord* chord, EngravingItem* s)
{
    s->setScore(chord->score());
    s->setParent(chord);
    if (s->isNote()) {
        s->setTrack(chord->track());
        toNote(s)->setTpcFromPitch();
    }
    chord->score()->undoAddElement(s);
}

void measureBaseAddInternal(MeasureBase* measureBase, EngravingItem* s)
{
    s->setScore(measureBase->score());
    s->setParent(measureBase);
    measureBase->score()->undoAddElement(s);
}

//! Takes an element the plugin owns for the score (the wrapper's ownership becomes SCORE); false when the score has it
bool takeOwned(EngravingItem* s)
{
    if (!s || !s_table.owned.count(s)) {
        return false;
    }
    s_table.owned.erase(s);
    return true;
}

//! Cursor::add
void cursorAdd(PluginCursor& c, EngravingItem* s)
{
    if (!c.segment() || !s || !s_table.owned.count(s)) {
        return;
    }
    const int track = c.track();
    Segment* segment = c.segment();
    Score* score = c.m_score;
    s_table.owned.erase(s);
    s->setScore(score);
    s->setTrack(track);
    s->setParent(segment);

    if (s->isChordRest()) {
        score->undoAddCR(toChordRest(s), segment->measure(), segment->tick());
        return;
    }
    switch (s->type()) {
    case ElementType::KEYSIG: {
        Segment* ns = segment->measure()->undoGetSegment(SegmentType::KeySig, segment->tick());
        s->setParent(ns);
        score->undoAddElement(s);
        break;
    }
    case ElementType::TIMESIG: {
        Measure* m = segment->measure();
        const Fraction tick = m->tick();
        score->cmdAddTimeSig(m, track, toTimeSig(s), false);
        m = score->tick2measure(tick);
        c.setSegment(m->first(c.m_filter));
        c.nextInTrack();
        break;
    }
    case ElementType::LAYOUT_BREAK:
        measureBaseAddInternal(segment->measure(), s);
        break;
    case ElementType::MEASURE_NUMBER:
    case ElementType::SPACER:
    case ElementType::JUMP:
    case ElementType::MARKER:
    case ElementType::HBOX:
    case ElementType::STAFFTYPE_CHANGE:
        s->setParent(segment->measure());
        score->undoAddElement(s);
        break;
    case ElementType::NOTE:
    case ElementType::ARPEGGIO:
    case ElementType::CHORD_BRACKET:
    case ElementType::TREMOLO_SINGLECHORD:
    case ElementType::TREMOLO_TWOCHORD:
    case ElementType::CHORDLINE:
    case ElementType::ORNAMENT:
    case ElementType::TAPPING:
    case ElementType::ARTICULATION: {
        EngravingItem* cur = c.currentElement();
        if (cur && cur->isChord()) {
            chordAddInternal(toChord(cur), s);
        }
        break;
    }
    case ElementType::LYRICS: {
        EngravingItem* cur = c.currentElement();
        if (cur && cur->isChordRest()) {
            s->setParent(cur);
            score->undoAddElement(s);
        }
        break;
    }
    case ElementType::SYMBOL: {
        EngravingItem* cur = c.currentElement();
        if (cur && cur->isRest()) {
            s->setParent(cur);
            score->undoAddElement(s);
        }
    }
        [[fallthrough]];
    case ElementType::FINGERING:
    case ElementType::BEND:
    case ElementType::NOTEHEAD: {
        EngravingItem* cur = c.currentElement();
        if (cur && cur->isChord()) {
            Chord* chord = toChord(cur);
            if (!chord->notes().empty()) {
                noteAddInternal(chord->notes().front(), s);
            }
        }
        break;
    }
    case ElementType::CLEF: {
        Clef* clef = toClef(s);
        if (clef->clefType() == ClefType::INVALID) {
            clef->setClefType(ClefType::G);
        }
        SegmentType st = SegmentType::Clef;
        Measure* measure = segment->measure();
        Fraction rt = segment->rtick();
        if (rt == Fraction(0, 1)) {
            Measure* prevMeasure = measure->prevMeasure();
            if (prevMeasure && !prevMeasure->sectionBreak()) {
                measure = measure->prevMeasure();
                rt = measure->ticks();
            } else {
                st = SegmentType::HeaderClef;
            }
        }
        Segment* destSeg = measure->undoGetSegmentR(st, rt);
        clef->setParent(destSeg);
        clef->setTrack(track);
        clef->setIsHeader(st == SegmentType::HeaderClef);
        score->undoAddElement(clef);
        break;
    }
    case ElementType::AMBITUS: {
        for (Measure* m = segment->measure(); m; m = m->prevMeasure()) {
            Segment* seg = m->findSegment(SegmentType::Clef | SegmentType::HeaderClef, m->tick());
            if (!seg) {
                continue;
            }
            Segment* parent = m->undoGetSegmentR(SegmentType::Ambitus, Fraction(0, 1));
            s->setParent(parent);
            s->setTrack(track);
            score->undoAddElement(s);
            break;
        }
        break;
    }
    default:
        score->undoAddElement(s);
        break;
    }
}

//---------------------------------------------------------
//   The wrappers' own properties and methods
//---------------------------------------------------------

const char METHOD[] = "{\"m\": true}";
std::string v(const std::string& json) { return "{\"v\": " + json + "}"; }

bool isMethod(const EngravingObject* o, const std::string& name)
{
    static const std::set<std::string> ITEM = { "clone", "subtypeName", "_name" };
    static const std::set<std::string> STAFF = { "clefType", "timeStretch", "timeSig", "key", "stemless", "staffHeight",
                                                 "isPitchedStaff", "isTabStaff", "isDrumStaff", "lines", "lineDistance",
                                                 "isLinesInvisible", "middleLine", "bottomLine", "staffMag", "spatium",
                                                 "pitchOffset", "isVoiceVisible" };
    static const std::set<std::string> SCORE = { "newCursor", "metaTag", "setMetaTag", "appendMeasures", "tick2measure",
                                                 "firstSegment", "findSegmentAtTick", "doLayout" };
    static const std::set<std::string> PART = { "longNameAtTick", "shortNameAtTick", "instrumentNameAtTick", "instrumentIdAtTick" };
    if (o->isScore()) {
        return SCORE.count(name);
    }
    if (o->isPart()) {
        return PART.count(name);
    }
    if (o->isStaff()) {
        return STAFF.count(name);
    }
    if (!o->isEngravingItem()) {
        return false;
    }
    if (ITEM.count(name)) {
        return true;
    }
    if ((o->isNote() || o->isChord() || o->isMeasureBase()) && (name == "add" || name == "remove")) {
        return true;
    }
    if (o->isSegment() && name == "elementAt") {
        return true;
    }
    if (o->isChordRest() && name == "actualBeamMode") {
        return false; // (Groups::actualBeamMode: not yet)
    }
    if (o->isMeasure() && (name == "vspacerUp" || name == "vspacerDown" || name == "measureNumber" || name == "mmRangeText"
                           || name == "corrupted" || name == "visible" || name == "stemless")) {
        return true;
    }
    return false;
}

bool cursorGet(PluginCursor& c, const std::string& name, std::string& out)
{
    static const std::set<std::string> METHODS = { "rewind", "rewindToTick", "rewindToFraction", "next", "nextMeasure", "prev",
                                                   "add", "addNote", "addRest", "addTuplet", "setDuration", "time" };
    if (METHODS.count(name)) {
        out = METHOD;
    } else if (name == "track") {
        out = v(jsonInt(c.track()));
    } else if (name == "staffIdx") {
        out = v(jsonInt(c.track() / static_cast<int>(VOICES)));
    } else if (name == "voice") {
        out = v(jsonInt(c.track() % static_cast<int>(VOICES)));
    } else if (name == "filter") {
        out = v(jsonInt(static_cast<int>(c.m_filter)));
    } else if (name == "tick") {
        out = v(jsonInt(c.segment() ? c.segment()->tick().ticks() : 0));
    } else if (name == "utick") {
        out = v(jsonInt(c.m_score->repeatList(true).tick2utick(c.segment() ? c.segment()->tick().ticks() : 0)));
    } else if (name == "fraction") {
        out = v(fractionJson(c.fraction()));
    } else if (name == "tempo") {
        out = v(jsonNumber(c.m_score->tempo(c.fraction()).val));
    } else if (name == "keySignature") {
        out = v(jsonInt(static_cast<int>(c.inputState().staff()->key(c.fraction()))));
    } else if (name == "score") {
        out = v(handleJson(c.m_score));
    } else if (name == "element") {
        out = v(handleJson(c.currentElement()));
    } else if (name == "segment") {
        out = v(handleJson(c.segment()));
    } else if (name == "measure") {
        out = v(handleJson(c.segment() ? c.segment()->measure() : nullptr));
    } else if (name == "staff") {
        out = v(handleJson(c.inputState().staff()));
    } else if (name == "inputStateMode") {
        out = v(jsonInt(c.m_inputStateMode));
    } else if (name == "stringNumber") {
        InputState& is = c.inputState();
        out = v(jsonInt(is.staff()->staffType(is.tick())->visualStringToPhys(is.string())));
    } else {
        return false;
    }
    return true;
}

bool cursorSet(PluginCursor& c, const std::string& name, const Arg& arg)
{
    if (name == "track") {
        c.setTrack(argInt(arg));
    } else if (name == "staffIdx") {
        c.setTrack(argInt(arg) * static_cast<int>(VOICES) + c.track() % static_cast<int>(VOICES));
    } else if (name == "voice") {
        c.setTrack((c.track() / static_cast<int>(VOICES)) * static_cast<int>(VOICES) + argInt(arg));
    } else if (name == "filter") {
        c.m_filter = SegmentType(argInt(arg));
    } else if (name == "inputStateMode") {
        c.setInputStateMode(argInt(arg));
    } else if (name == "staff") {
        EngravingObject* o = argObject(arg);
        if (o && o->isStaff() && toStaff(o) != c.inputState().staff()) {
            c.setTrack(static_cast<int>(toStaff(o)->idx()) + c.track() % static_cast<int>(VOICES));
        }
    } else if (name == "stringNumber") {
        InputState& is = c.inputState();
        is.setString(is.staff()->staffType(is.tick())->visualStringToPhys(argInt(arg)));
    } else {
        return false;
    }
    return true;
}

std::string cursorCall(PluginCursor& c, const std::string& name, const std::vector<Arg>& args)
{
    const auto arg = [&](size_t i) { return i < args.size() ? args[i] : Arg(); };
    Fraction f1;
    Fraction f2;
    if (name == "rewind") {
        c.rewind(argInt(arg(0)));
    } else if (name == "rewindToTick") {
        c.rewindToTick(argInt(arg(0)));
    } else if (name == "rewindToFraction") {
        if (argFraction(arg(0), f1)) {
            c.rewindToFraction(f1);
        }
    } else if (name == "next") {
        return v(jsonBool(c.next()));
    } else if (name == "prev") {
        return v(jsonBool(c.prev()));
    } else if (name == "nextMeasure") {
        return v(jsonBool(c.nextMeasure()));
    } else if (name == "add") {
        cursorAdd(c, argItem(arg(0)));
    } else if (name == "addNote") {
        c.addNote(argInt(arg(0)), argBool(arg(1)));
    } else if (name == "addRest") {
        c.addRest();
    } else if (name == "addTuplet") {
        if (argFraction(arg(0), f1) && argFraction(arg(1), f2)) {
            c.addTuplet(f1, f2);
        }
    } else if (name == "setDuration") {
        c.setDuration(argInt(arg(0)), argInt(arg(1)));
    } else if (name == "time") {
        const int tick = c.segment() ? c.segment()->tick().ticks() : 0;
        const int t = argBool(arg(0)) ? c.m_score->repeatList(true).tick2utick(tick) : tick;
        return v(jsonNumber(c.m_score->utick2utime(t) * 1000));
    }
    return "{}";
}

bool scoreGet(Score* s, const std::string& name, std::string& out)
{
    if (name == "scoreName") {
        out = v(jsonText(s->name()));
    } else if (name == "title") {
        out = v(jsonText(s->metaTag(u"workTitle")));
    } else if (name == "composer") {
        out = v(jsonText(s->metaTag(u"composer")));
    } else if (name == "lyricist") {
        out = v(jsonText(s->metaTag(u"lyricist")));
    } else if (name == "duration") {
        out = v(jsonInt(s->duration()));
    } else if (name == "keysig") {
        out = v(jsonInt(s->keysig()));
    } else if (name == "npages") {
        out = v(jsonInt(static_cast<long long>(s->npages())));
    } else if (name == "pages") {
        out = v(listJson(s->pages()));
    } else if (name == "pageNumberOffset") {
        out = v(jsonInt(s->pageNumberOffset()));
    } else if (name == "parts") {
        out = v(listJson(s->parts()));
    } else if (name == "nstaves") {
        out = v(jsonInt(static_cast<long long>(s->nstaves())));
    } else if (name == "staves") {
        out = v(listJson(s->staves()));
    } else if (name == "ntracks") {
        out = v(jsonInt(static_cast<long long>(s->ntracks())));
    } else if (name == "systems") {
        out = v(listJson(s->systems()));
    } else if (name == "harmonyCount") {
        out = v(jsonInt(s->harmonyCount()));
    } else if (name == "hasHarmonies") {
        out = v(jsonBool(s->hasHarmonies()));
    } else if (name == "nmeasures") {
        out = v(jsonInt(static_cast<long long>(s->nmeasures())));
    } else if (name == "firstMeasure") {
        out = v(handleJson(s->firstMeasure()));
    } else if (name == "firstMeasureMM") {
        out = v(handleJson(s->firstMeasureMM()));
    } else if (name == "lastMeasure") {
        out = v(handleJson(s->lastMeasure()));
    } else if (name == "lastMeasureMM") {
        out = v(handleJson(s->lastMeasureMM()));
    } else if (name == "lastSegment") {
        out = v(handleJson(s->lastSegment()));
    } else if (name == "layoutMode") {
        out = v(jsonInt(static_cast<int>(s->layoutMode())));
    } else if (isMethod(s, name)) {
        out = METHOD;
    } else {
        return false;
    }
    return true;
}

std::string scoreCall(Score* s, const std::string& name, const std::vector<Arg>& args)
{
    const auto arg = [&](size_t i) { return i < args.size() ? args[i] : Arg(); };
    Fraction f;
    if (name == "newCursor") {
        s_table.cursors.push_back(std::make_unique<PluginCursor>(s));
        return v(cursorJson(s_table.cursors.back().get()));
    }
    if (name == "metaTag") {
        return v(jsonText(s->metaTag(String::fromStdString(arg(0).text))));
    }
    if (name == "setMetaTag") {
        s->setMetaTag(String::fromStdString(arg(0).text), String::fromStdString(arg(1).text));
    } else if (name == "appendMeasures") {
        s->appendMeasures(argInt(arg(0)));
    } else if (name == "doLayout") {
        // apiv1::Score::doLayout (item L10q7: Tuning and temperaments lays out the chords it annotates, then reads their bbox)
        Fraction f2;
        if (argFraction(arg(0), f) && argFraction(arg(1), f2)) {
            s->doLayoutRange(f, f2);
        }
    } else if (name == "tick2measure") {
        return argFraction(arg(0), f) ? v(handleJson(s->tick2measure(f))) : v("null");
    } else if (name == "firstSegment") {
        const int type = args.empty() ? static_cast<int>(SegmentType::All) : argInt(arg(0));
        return v(handleJson(s->firstSegment(SegmentType(type))));
    } else if (name == "findSegmentAtTick") {
        if (!argFraction(arg(1), f)) {
            return v("null");
        }
        Segment* seg = s->tick2segment(f, true, SegmentType(argInt(arg(0))));
        return v(handleJson(seg));
    }
    return "{}";
}

bool partGet(Part* p, const std::string& name, std::string& out)
{
    if (name == "startTrack") {
        out = v(jsonInt(static_cast<long long>(p->startTrack())));
    } else if (name == "endTrack") {
        out = v(jsonInt(static_cast<long long>(p->endTrack())));
    } else if (name == "instrumentId") {
        out = v(jsonText(p->instrument()->id()));
    } else if (name == "musicXmlId") {
        out = v(jsonText(p->instrument()->musicXmlId()));
    } else if (name == "harmonyCount") {
        out = v(jsonInt(p->harmonyCount()));
    } else if (name == "hasChordSymbol") {
        out = v(jsonBool(p->hasChordSymbol()));
    } else if (name == "hasPitchedStaff") {
        out = v(jsonBool(p->hasPitchedStaff()));
    } else if (name == "hasTabStaff") {
        out = v(jsonBool(p->hasTabStaff()));
    } else if (name == "hasDrumStaff") {
        out = v(jsonBool(p->hasDrumStaff()));
    } else if (name == "lyricCount") {
        out = v(jsonInt(p->lyricCount()));
    } else if (name == "midiChannel") {
        out = v(jsonInt(p->midiChannel()));
    } else if (name == "midiProgram") {
        out = v(jsonInt(p->midiProgram()));
    } else if (name == "longName") {
        out = v(jsonText(p->longName()));
    } else if (name == "shortName") {
        out = v(jsonText(p->shortName()));
    } else if (name == "partName") {
        out = v(jsonText(p->partName()));
    } else if (name == "show") {
        out = v(jsonBool(p->show()));
    } else if (name == "staves") {
        out = v(listJson(p->staves()));
    } else if (name == "masterPart") {
        out = v(handleJson(const_cast<Part*>(p->masterPart())));
    } else if (isMethod(p, name)) {
        out = METHOD;
    } else {
        return false;
    }
    return true;
}

std::string partCall(Part* p, const std::string& name, const std::vector<Arg>& args)
{
    Fraction f;
    if (args.empty() || !argFraction(args[0], f)) {
        return v("null");
    }
    if (name == "longNameAtTick") {
        return v(jsonText(p->longName(f)));
    }
    if (name == "shortNameAtTick") {
        return v(jsonText(p->shortName(f)));
    }
    if (name == "instrumentNameAtTick") {
        return v(jsonText(p->instrumentName(f)));
    }
    if (name == "instrumentIdAtTick") {
        return v(jsonText(p->instrumentId(f)));
    }
    return "{}";
}

bool staffGet(Staff* s, const std::string& name, std::string& out)
{
    if (name == "part") {
        out = v(handleJson(s->part()));
    } else if (name == "idx") {
        out = v(jsonInt(static_cast<long long>(s->idx())));
    } else if (name == "show") {
        out = v(jsonBool(s->show()));
    } else if (name == "primaryStaff") {
        out = v(handleJson(s->primaryStaff()));
    } else if (name == "brackets") {
        out = v(listJson(s->brackets()));
    } else if (isMethod(s, name)) {
        out = METHOD;
    } else {
        return false;
    }
    return true;
}

std::string staffCall(Staff* s, const std::string& name, const std::vector<Arg>& args)
{
    if (name == "isVoiceVisible") {
        return v(jsonBool(!args.empty() && s->isVoiceVisible(static_cast<voice_idx_t>(argInt(args[0])))));
    }
    Fraction t;
    if (args.empty() || !argFraction(args[0], t)) {
        return "{}";
    }
    if (name == "clefType") {
        return v(jsonInt(static_cast<int>(s->clef(t))));
    }
    if (name == "timeStretch") {
        return v(fractionJson(s->timeStretch(t)));
    }
    if (name == "timeSig") {
        return v(handleJson(s->timeSig(t)));
    }
    if (name == "key") {
        return v(jsonInt(static_cast<int>(s->key(t))));
    }
    if (name == "stemless") {
        return v(jsonBool(s->stemless(t)));
    }
    if (name == "staffHeight") {
        return v(jsonNumber(s->staffHeight(t)));
    }
    if (name == "isPitchedStaff") {
        return v(jsonBool(s->isPitchedStaff(t)));
    }
    if (name == "isTabStaff") {
        return v(jsonBool(s->isTabStaff(t)));
    }
    if (name == "isDrumStaff") {
        return v(jsonBool(s->isDrumStaff(t)));
    }
    if (name == "lines") {
        return v(jsonInt(s->lines(t)));
    }
    if (name == "lineDistance") {
        return v(jsonNumber(s->lineDistance(t)));
    }
    if (name == "isLinesInvisible") {
        return v(jsonBool(s->isLinesInvisible(t)));
    }
    if (name == "middleLine") {
        return v(jsonInt(s->middleLine(t)));
    }
    if (name == "bottomLine") {
        return v(jsonInt(s->bottomLine(t)));
    }
    if (name == "staffMag") {
        return v(jsonNumber(s->staffMag(t)));
    }
    if (name == "spatium") {
        return v(jsonNumber(s->spatium(t)));
    }
    if (name == "pitchOffset") {
        return v(jsonInt(s->pitchOffset(t)));
    }
    return "{}";
}

//! EngravingItem and its subclasses (elements.h)
bool itemGet(EngravingItem* e, const std::string& name, std::string& out)
{
    const double sp = e->spatium();
    if (isMethod(e, name)) {
        out = METHOD;
        return true;
    }
    if (name == "parent") {
        out = v(handleJson(e->parentItem()));
    } else if (name == "staff") {
        out = v(handleJson(e->staff()));
    } else if (name == "staffIdx") {
        out = v(jsonInt(static_cast<int>(e->staffIdx())));
    } else if (name == "effectiveStaffIdx") {
        out = v(jsonInt(static_cast<int>(e->effectiveStaffIdx())));
    } else if (name == "vStaffIdx") {
        out = v(jsonInt(static_cast<int>(e->vStaffIdx())));
    } else if (name == "offsetX") {
        out = v(jsonFloat(e->offset().x() / sp));
    } else if (name == "offsetY") {
        out = v(jsonFloat(e->offset().y() / sp));
    } else if (name == "posX") {
        out = v(jsonFloat(e->pos().x() / sp));
    } else if (name == "posY") {
        out = v(jsonFloat(e->pos().y() / sp));
    } else if (name == "pos") {
        out = v(pointJson(e->pos().x() / sp, e->pos().y() / sp));
    } else if (name == "pagePos") {
        out = v(pointJson(e->pagePos().x() / sp, e->pagePos().y() / sp));
    } else if (name == "canvasPos") {
        out = v(pointJson(e->canvasPos().x() / sp, e->canvasPos().y() / sp));
    } else if (name == "bbox") {
        out = v(rectJson(e->ldata()->bbox(), sp));
    } else if (name == "subtype") {
        out = v(jsonInt(e->subtype()));
    } else if (name == "header") {
        out = v(jsonBool(e->header()));
    } else if (name == "trailer") {
        out = v(jsonBool(e->trailer()));
    } else if (name == "isMovable") {
        out = v(jsonBool(e->isMovable()));
    } else if (name == "enabled") {
        out = v(jsonBool(e->enabled()));
    } else if (name == "addToSkyline") {
        out = v(jsonBool(e->addToSkyline()));
    } else if (name == "fraction") {
        out = v(fractionJson(e->tick()));
    } else if (name == "beat") {
        out = v(fractionJson(e->beat()));
    } else if (e->isNote()) {
        Note* n = toNote(e);
        if (name == "accidental") {
            out = v(handleJson(n->accidental()));
        } else if (name == "accidentalType") {
            out = v(jsonInt(static_cast<int>(n->accidentalType())));
        } else if (name == "dots") {
            out = v(listJson(n->dots()));
        } else if (name == "elements") {
            out = v(listJson(n->el()));
        } else if (name == "spannerForward") {
            out = v(listJson(n->spannerFor()));
        } else if (name == "spannerBack") {
            out = v(listJson(n->spannerBack()));
        } else if (name == "tieBack") {
            out = v(handleJson(n->tieBack()));
        } else if (name == "tieForward") {
            out = v(handleJson(n->tieFor()));
        } else if (name == "firstTiedNote") {
            out = v(handleJson(n->firstTiedNote()));
        } else if (name == "lastTiedNote") {
            out = v(handleJson(n->lastTiedNote()));
        } else if (name == "noteType") {
            out = v(jsonInt(static_cast<int>(n->noteType())));
        } else if (name == "tpc") {
            out = v(jsonInt(n->tpc()));
        } else if (name == "isTrillCueNote") {
            out = v(jsonBool(n->isTrillCueNote()));
        } else {
            return false;
        }
    } else if (e->isDurationElement() && (name == "duration" || name == "globalDuration" || name == "actualDuration"
                                          || name == "tuplet" || name == "topTuplet" || name == "measure")) {
        DurationElement* d = toDurationElement(e);
        if (name == "duration") {
            out = v(fractionJson(d->ticks()));
        } else if (name == "globalDuration") {
            out = v(fractionJson(d->globalTicks()));
        } else if (name == "actualDuration") {
            out = v(fractionJson(d->actualTicks()));
        } else if (name == "tuplet") {
            out = v(handleJson(d->tuplet()));
        } else if (name == "topTuplet") {
            out = v(handleJson(d->topTuplet()));
        } else {
            out = v(handleJson(d->measure()));
        }
    } else if (e->isTuplet()) {
        Tuplet* t = toTuplet(e);
        if (name == "hasBracket") {
            out = v(jsonBool(t->hasBracket()));
        } else if (name == "elements") {
            out = v(listJson(t->elements()));
        } else {
            return false;
        }
    } else if (e->isChordRest() && (name == "lyrics" || name == "beam" || name == "isFullMeasureRest" || (name == "elements"))) {
        ChordRest* cr = toChordRest(e);
        if (name == "lyrics") {
            out = v(listJson(cr->lyrics()));
        } else if (name == "beam") {
            out = v(handleJson(cr->beam()));
        } else if (name == "isFullMeasureRest") {
            out = v(jsonBool(cr->isFullMeasureRest()));
        } else {
            out = v(listJson(cr->el()));
        }
    } else if (e->isChord()) {
        Chord* c = toChord(e);
        if (name == "graceNotes") {
            out = v(listJson(c->graceNotes()));
        } else if (name == "graceNotesBefore") {
            out = v(listJson(c->graceNotesBefore()));
        } else if (name == "graceNotesAfter") {
            out = v(listJson(c->graceNotesAfter()));
        } else if (name == "notes") {
            out = v(listJson(c->notes()));
        } else if (name == "articulations") {
            out = v(listJson(c->articulations()));
        } else if (name == "stem") {
            out = v(handleJson(c->stem()));
        } else if (name == "stemSlash") {
            out = v(handleJson(c->stemSlash()));
        } else if (name == "hook") {
            out = v(handleJson(c->hook()));
        } else if (name == "noteType") {
            out = v(jsonInt(static_cast<int>(c->noteType())));
        } else if (name == "playEventType") {
            out = v(jsonInt(static_cast<int>(c->playEventType())));
        } else if (name == "isTrillCueNote") {
            out = v(jsonBool(c->isTrillCueNote()));
        } else if (name == "upNote") {
            out = v(handleJson(c->upNote()));
        } else if (name == "downNote") {
            out = v(handleJson(c->downNote()));
        } else if (name == "arpeggio") {
            out = v(handleJson(c->arpeggio()));
        } else if (name == "spanArpeggio") {
            out = v(handleJson(c->spanArpeggio()));
        } else if (name == "tremoloSingleChord") {
            out = v(handleJson(c->tremoloSingleChord()));
        } else if (name == "tremoloTwoChord") {
            out = v(handleJson(c->tremoloTwoChord()));
        } else {
            return false;
        }
    } else if (e->isSegment()) {
        Segment* s = toSegment(e);
        if (name == "annotations") {
            out = v(listJson(s->annotations()));
        } else if (name == "nextInMeasure") {
            out = v(handleJson(s->next()));
        } else if (name == "next") {
            out = v(handleJson(s->next1()));
        } else if (name == "prevInMeasure") {
            out = v(handleJson(s->prev()));
        } else if (name == "prev") {
            out = v(handleJson(s->prev1()));
        } else if (name == "segmentType") {
            out = v(jsonInt(static_cast<int>(s->segmentType())));
        } else if (name == "tick") {
            out = v(jsonInt(s->tick().ticks()));
        } else if (name == "fraction") {
            out = v(fractionJson(s->tick()));
        } else {
            return false;
        }
    } else if (e->isMeasureBase()) {
        MeasureBase* mb = toMeasureBase(e);
        if (name == "no") {
            out = v(jsonInt(mb->no()));
        } else if (name == "tick") {
            out = v(fractionJson(mb->tick()));
        } else if (name == "ticks") {
            out = v(fractionJson(mb->ticks()));
        } else if (name == "elements") {
            out = v(listJson(mb->el()));
        } else if (name == "nextMeasure") {
            out = v(handleJson(mb->nextMeasure()));
        } else if (name == "nextMeasureMM") {
            out = v(handleJson(mb->nextMeasureMM()));
        } else if (name == "prevMeasure") {
            out = v(handleJson(mb->prevMeasure()));
        } else if (name == "prevMeasureMM") {
            out = v(handleJson(mb->prevMeasureMM()));
        } else if (name == "next") {
            out = v(handleJson(mb->next()));
        } else if (name == "nextMM") {
            out = v(handleJson(mb->nextMM()));
        } else if (name == "prev") {
            out = v(handleJson(mb->prev()));
        } else if (name == "prevMM") {
            out = v(handleJson(mb->prevMM()));
        } else if (mb->isMeasure()) {
            Measure* m = toMeasure(mb);
            if (name == "firstSegment") {
                out = v(handleJson(m->firstEnabled()));
            } else if (name == "lastSegment") {
                out = v(handleJson(m->last()));
            } else if (name == "showsMeasureNumberInAutoMode") {
                out = v(jsonBool(m->showMeasureNumberInAutoMode()));
            } else if (name == "mmRest") {
                out = v(handleJson(m->mmRest()));
            } else if (name == "isMMRestStart") {
                out = v(jsonBool(m->isMMRest()));
            } else if (name == "segments") {
                std::vector<Segment*> segments;
                for (Segment* s = m->first(); s; s = s->next()) {
                    segments.push_back(s);
                }
                out = v(listJson(segments));
            } else {
                return false;
            }
        } else {
            return false;
        }
    } else if (e->isSystem()) {
        System* s = toSystem(e);
        if (name == "measures") {
            out = v(listJson(s->measures()));
        } else if (name == "firstMeasure") {
            out = v(handleJson(s->firstMeasure()));
        } else if (name == "lastMeasure") {
            out = v(handleJson(s->lastMeasure()));
        } else if (name == "first") {
            out = v(handleJson(s->first()));
        } else if (name == "last") {
            out = v(handleJson(s->last()));
        } else if (name == "isLocked") {
            out = v(jsonBool(s->isLocked()));
        } else if (name == "pageBreak") {
            out = v(jsonBool(s->pageBreak()));
        } else {
            return false;
        }
    } else if (e->isPage()) {
        Page* p = toPage(e);
        if (name == "pageNumber" || name == "pagenumber") {
            out = v(jsonInt(static_cast<long long>(p->pageNumber())));
        } else if (name == "systems") {
            out = v(listJson(p->systems()));
        } else {
            return false;
        }
    } else if (e->isTie() && (name == "startNote" || name == "endNote" || name == "isInside")) {
        Tie* t = toTie(e);
        out = name == "startNote" ? v(handleJson(t->startNote())) : name == "endNote" ? v(handleJson(t->endNote()))
              : v(jsonBool(t->isInside()));
    } else if (e->isSpanner() && (name == "startElement" || name == "endElement" || name == "spannerSegments")) {
        Spanner* s = toSpanner(e);
        out = name == "startElement" ? v(handleJson(s->startElement())) : name == "endElement" ? v(handleJson(s->endElement()))
              : v(listJson(s->spannerSegments()));
    } else if (e->isSpannerSegment() && (name == "spanner" || name == "spannerSegmentType")) {
        SpannerSegment* s = toSpannerSegment(e);
        out = name == "spanner" ? v(handleJson(s->spanner())) : v(jsonInt(static_cast<int>(s->spannerSegmentType())));
    } else if (e->isLyrics() && (name == "plainText" || name == "isMelisma" || name == "separator")) {
        Lyrics* l = toLyrics(e);
        out = name == "plainText" ? v(jsonText(l->plainText())) : name == "isMelisma" ? v(jsonBool(l->isMelisma()))
              : v(handleJson(l->separator()));
    } else {
        return false;
    }
    return true;
}

//! The wrappers' own writable properties (Q_PROPERTY with a setter of its own)
bool itemSet(EngravingItem* e, const std::string& name, const Arg& arg)
{
    const double sp = e->spatium();
    if (name == "offsetX" || name == "offsetY") {
        const double x = name == "offsetX" ? arg.number : e->offset().x() / sp;
        const double y = name == "offsetY" ? arg.number : e->offset().y() / sp;
        Arg point;
        point.kind = 'p';
        point.text = jsonNumber(x) + "," + jsonNumber(y);
        setValue(e, Pid::OFFSET, point);
        return true;
    }
    if (e->isNote() && name == "accidentalType") {
        //! Note::setAccidentalType (Score::changeAccidental)
        if (e->score()) {
            e->score()->changeAccidental(toNote(e), AccidentalType(argInt(arg)));
        }
        return true;
    }
    if (e->isNote() && name == "tpc") {
        const int tpc = argInt(arg);
        if (tpcIsValid(tpc)) {
            Arg n;
            n.kind = 'n';
            n.number = tpc;
            setValue(e, toNote(e)->concertPitch() ? Pid::TPC1 : Pid::TPC2, n);
        }
        return true;
    }
    if (e->isDurationElement() && name == "duration") {
        //! DurationElement::changeCRlen
        Fraction f;
        if (!e->isChordRest() || !argFraction(arg, f) || !f.isValid() || f.isZero() || f.negative()) {
            return true;
        }
        if (e->isChord() && toChord(e)->isGrace()) {
            e->score()->undoChangeChordRestLen(toChord(e), f);
        } else {
            e->score()->changeCRlen(toChordRest(e), f);
        }
        return true;
    }
    return false;
}

std::string itemCall(EngravingItem* e, const std::string& name, const std::vector<Arg>& args)
{
    const auto arg = [&](size_t i) { return i < args.size() ? args[i] : Arg(); };
    if (name == "clone") {
        EngravingItem* c = e->clone();
        s_table.owned.insert(c);
        return v(handleJson(c));
    }
    if (name == "subtypeName") {
        return v(jsonText(e->translatedSubtypeUserName()));
    }
    if (name == "_name") {
        return v(jsonText(std::string(e->typeName())));
    }
    if (name == "elementAt" && e->isSegment()) {
        return v(handleJson(toSegment(e)->element(argInt(arg(0)))));
    }
    if (name == "add") {
        EngravingItem* s = argItem(arg(0));
        if (!takeOwned(s)) {
            return "{}";
        }
        if (e->isNote()) {
            noteAddInternal(toNote(e), s);
        } else if (e->isChord()) {
            chordAddInternal(toChord(e), s);
        } else if (e->isMeasureBase()) {
            measureBaseAddInternal(toMeasureBase(e), s);
        }
        return "{}";
    }
    if (name == "remove") {
        EngravingItem* s = argItem(arg(0));
        if (!s || s->explicitParent() != e) {
            return "{}";
        }
        if (e->isNote() && !noteChildAllowed(s->type())) {
            return "{}";
        }
        if (e->isChord() && toChord(e)->notes().size() <= 1 && s->isNote()) {
            return "{}";
        }
        e->score()->deleteItem(s);
        return "{}";
    }
    if (e->isMeasure()) {
        Measure* m = toMeasure(e);
        const staff_idx_t staff = static_cast<staff_idx_t>(argInt(arg(0)));
        if (name == "vspacerUp") {
            return v(handleJson(m->vspacerUp(staff)));
        }
        if (name == "vspacerDown") {
            return v(handleJson(m->vspacerDown(staff)));
        }
        if (name == "measureNumber") {
            return v(handleJson(m->measureNumber(staff)));
        }
        if (name == "mmRangeText") {
            return v(handleJson(m->mmRangeText(staff)));
        }
        if (name == "corrupted") {
            return v(jsonBool(m->corrupted(staff)));
        }
        if (name == "visible") {
            return v(jsonBool(m->visible(staff)));
        }
        if (name == "stemless") {
            return v(jsonBool(m->stemless(staff)));
        }
    }
    return "{}";
}

//! The wrappers' own properties: the answer in `out`, false when the wrapper has none of that name
bool ownGet(Wrapper& w, const std::string& name, std::string& out)
{
    if (w.cursor) {
        return cursorGet(*w.cursor, name, out);
    }
    EngravingObject* o = w.object;
    if (name == "type") {
        out = v(jsonInt(static_cast<int>(o->type())));
        return true;
    }
    if (name == "name") {
        out = v(jsonText(std::string(o->typeName())));
        return true;
    }
    if (name == "userName") {
        out = v(jsonText(o->translatedTypeUserName()));
        return true;
    }
    if (o->isScore()) {
        return scoreGet(toScore(o), name, out);
    }
    if (o->isPart()) {
        return partGet(toPart(o), name, out);
    }
    if (o->isStaff()) {
        return staffGet(toStaff(o), name, out);
    }
    if (o->isEngravingItem()) {
        return itemGet(toEngravingItem(o), name, out);
    }
    return false;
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

//! The plugin API's enums (PluginAPI's DECLARE_API_ENUM), {"Element": {"NOTE": 93, ...}, ...}; SymId's keys are the
//! symbol names
std::string enumsJson()
{
    std::string out = "{";
    bool first = true;
    for (const leve::api::ApiEnum& e : leve::api::API_ENUMS) {
        out += std::string(first ? "" : ", ") + jsonText(std::string(e.name)) + ": {";
        first = false;
        if (e.keys) {
            for (int i = 0; i < e.count; ++i) {
                out += std::string(i ? ", " : "") + jsonText(std::string(e.keys[i].key)) + ": " + std::to_string(e.keys[i].value);
            }
        } else {
            for (int i = 0; i < static_cast<int>(SymId::lastSym); ++i) {
                const muse::AsciiStringView symName = SymNames::nameForSymId(SymId(i));
                out += std::string(i ? ", " : "") + jsonText(std::string(symName.ascii(), symName.size())) + ": "
                       + std::to_string(i);
            }
        }
        out += "}";
    }
    return out + "}";
}

std::string selectionGet(Score* score, const std::string& name)
{
    Selection& sel = score->selection();
    if (name == "isRange") {
        return v(jsonBool(sel.isRange()));
    }
    if (name == "startSegment") {
        return v(handleJson(sel.startSegment()));
    }
    if (name == "endSegment") {
        return v(handleJson(sel.endSegment()));
    }
    if (name == "startStaff") {
        return v(jsonInt(static_cast<long long>(sel.staffStart())));
    }
    if (name == "endStaff") {
        return v(jsonInt(static_cast<long long>(sel.staffEnd())));
    }
    return "{}";
}

//! apiv1::Selection's methods (selection.cpp)
std::string selectionCall(Score* score, const std::string& name, const std::vector<Arg>& args)
{
    Selection& sel = score->selection();
    if (sel.isLocked()) {
        return v("false");
    }
    const auto arg = [&](size_t i) { return i < args.size() ? args[i] : Arg(); };
    if (name == "select") {
        EngravingItem* e = argItem(arg(0));
        if (!e || !UndoMacro::canRecordSelectedElement(e) || e->score() != score || s_table.owned.count(e)) {
            return v("false");
        }
        score->select(e, argBool(arg(1)) ? SelectType::ADD : SelectType::SINGLE);
        return v("true");
    }
    if (name == "selectRange") {
        const int nstaves = static_cast<int>(score->nstaves());
        const int startStaff = std::clamp(argInt(arg(2)), 0, nstaves - 1);
        const int endStaff = std::clamp(argInt(arg(3)), 1, nstaves);
        if (startStaff >= endStaff) {
            return v("false");
        }
        Segment* segStart = score->tick2leftSegmentMM(Fraction::fromTicks(argInt(arg(0))));
        Segment* segEnd = score->tick2leftSegmentMM(Fraction::fromTicks(argInt(arg(1))));
        if (!segStart || (segEnd && !((*segEnd) > (*segStart)))) {
            return v("false");
        }
        if (segEnd && score->undoStack()->hasActiveCommand()) {
            sel.setRangeTicks(segStart->tick(), segEnd->tick(), startStaff, endStaff);
        } else {
            sel.setRange(segStart, segEnd, startStaff, endStaff);
        }
        return v("true");
    }
    if (name == "deselect") {
        EngravingItem* e = argItem(arg(0));
        if (!e) {
            return v("false");
        }
        score->deselect(e);
        return v("true");
    }
    if (name == "clear") {
        sel.deselectAll();
        return v("true");
    }
    return "{}";
}

//! apiv1::MStyle (style.cpp): a style value by its name
std::string styleRequest(Score* score, const std::vector<std::string>& lines)
{
    const std::string method = lines.size() > 1 ? lines[1] : std::string();
    const Sid sid = MStyle::styleIdx(String::fromStdString(lines.size() > 2 ? lines[2] : std::string()));
    if (sid == Sid::NOSTYLE) {
        return "{}";
    }
    if (method == "value") {
        const std::string value = variantJson(score->style().value(sid), 0.0);
        return value.empty() ? "{}" : v(value);
    }
    if (method == "setValue") {
        PropertyValue value;
        if (toPropertyValue(MStyle::valueType(sid), parseArg(lines.size() > 3 ? lines[3] : std::string()), 0.0, value)) {
            score->undoChangeStyleVal(sid, value);
        }
    } else if (method == "resetValue") {
        score->undoChangeStyleVal(sid, DefaultStyle::defaultStyle().value(sid));
    }
    return "{}";
}

//---------------------------------------------------------
//   Item L10q20: where an element a window's plugin holds from an earlier run is, for the run to be done again when the
//   score opens again (its requests are kept, not its script: leve/src/pluginRuntime.ts)
//---------------------------------------------------------

int segmentAt(Score* score, const Segment* segment)
{
    int n = 0;
    for (Segment* s = score->firstSegment(SegmentType::All); s; s = s->next1(), ++n) {
        if (s == segment) {
            return n;
        }
    }
    return -1;
}

Segment* segmentOf(Score* score, int at)
{
    Segment* s = at < 0 ? nullptr : score->firstSegment(SegmentType::All);
    for (; s && at > 0; --at) {
        s = s->next1();
    }
    return s;
}

int scannedAt(Score* score, const EngravingObject* object)
{
    int n = 0;
    int found = -1;
    score->scanElements([&](EngravingItem* e) {
        found = e == object && found < 0 ? n : found;
        ++n;
    });
    return found;
}

//! "C" the score; "S <n>" a segment; "M <n>" a measure or frame; "T <n>" a staff; "P <n>" a part; "K <segment> <track>" a
//! segment's element, "N <segment> <track> <n>" its note; "E <n>" another, in the order Score::scanElements gives; "U
//! <filter> <track> <segment>" a cursor; "" when the score has it not (a new element, or one removed)
std::string locate(Score* score, const Wrapper& w)
{
    const auto two = [](const char* kind, int at) { return at < 0 ? std::string() : kind + std::string(" ") + std::to_string(at); };
    if (w.cursor) {
        PluginCursor& c = *w.cursor;
        return "U " + std::to_string(static_cast<int>(c.m_filter)) + " " + std::to_string(c.track()) + " "
               + std::to_string(c.m_is ? segmentAt(score, c.segment()) : -2);
    }
    const EngravingObject* o = w.object;
    if (o == score) {
        return "C";
    }
    if (o->isSegment()) {
        return two("S", segmentAt(score, toSegment(o)));
    }
    if (o->isStaff()) {
        return two("T", static_cast<int>(toStaff(o)->idx()));
    }
    if (o->isPart()) {
        const auto& parts = score->parts();
        const auto at = std::find(parts.begin(), parts.end(), toPart(o));
        return two("P", at == parts.end() ? -1 : static_cast<int>(at - parts.begin()));
    }
    if (o->isMeasureBase()) {
        int n = 0;
        for (MeasureBase* m = score->first(); m; m = m->next(), ++n) {
            if (m == o) {
                return two("M", n);
            }
        }
        return std::string();
    }
    const EngravingObject* held = o->isNote() ? static_cast<const EngravingObject*>(toNote(o)->chord()) : o;
    if (held && held->isEngravingItem() && held->parent() && held->parent()->isSegment()) {
        const Segment* segment = toSegment(held->parent());
        const track_idx_t track = toEngravingItem(held)->track();
        const int at = segment->element(track) == held ? segmentAt(score, segment) : -1;
        if (at >= 0) {
            const std::string place = std::to_string(at) + " " + std::to_string(static_cast<int>(track));
            if (held == o) {
                return "K " + place;
            }
            const auto& notes = toChord(held)->notes();
            const auto note = std::find(notes.begin(), notes.end(), toNote(o));
            return note == notes.end() ? std::string() : "N " + place + " " + std::to_string(note - notes.begin());
        }
    }
    return two("E", scannedAt(score, o));
}

//! The handle `at` made the element that `locate` found
void place(Score* score, size_t at, const std::string& locator)
{
    if (s_table.handles.size() <= at) {
        s_table.handles.resize(at + 1);
    }
    std::istringstream in(locator);
    std::string kind;
    int a = -1, b = -1, c = -1;
    in >> kind >> a >> b >> c;
    EngravingObject* o = nullptr;
    if (kind == "U") {
        s_table.cursors.push_back(std::make_unique<PluginCursor>(score));
        PluginCursor* cursor = s_table.cursors.back().get();
        cursor->m_filter = static_cast<SegmentType>(a);
        if (c == -2) {
            cursor->setInputStateMode(1);
        } else {
            cursor->setTrack(b);
            cursor->setSegment(segmentOf(score, c));
        }
        s_table.handles[at].cursor = cursor;
        return;
    }
    if (kind == "C") {
        o = score;
    } else if (kind == "S") {
        o = segmentOf(score, a);
    } else if (kind == "T") {
        o = score->staff(static_cast<staff_idx_t>(a));
    } else if (kind == "P") {
        o = a >= 0 && static_cast<size_t>(a) < score->parts().size() ? score->parts().at(static_cast<size_t>(a)) : nullptr;
    } else if (kind == "M") {
        MeasureBase* m = score->first();
        for (; m && a > 0; --a) {
            m = m->next();
        }
        o = m;
    } else if (kind == "K" || kind == "N") {
        Segment* segment = segmentOf(score, a);
        EngravingItem* e = segment ? segment->element(static_cast<track_idx_t>(b)) : nullptr;
        if (kind == "N") {
            e = e && e->isChord() && c >= 0 && static_cast<size_t>(c) < toChord(e)->notes().size()
                ? toChord(e)->notes().at(static_cast<size_t>(c)) : nullptr;
        }
        o = e;
    } else if (kind == "E") {
        int n = 0;
        score->scanElements([&](EngravingItem* e) { o = n++ == a ? e : o; });
    }
    if (o) {
        setHandle(at, o);
    }
}
}

namespace mu::engraving {
extern void (* leveObjectDestroyed)(EngravingObject*);
}

bool leve::pluginAction(const std::string& code)
{
    return code == PLUGIN_RUN;
}

void leve::pluginForget(const std::string& window)
{
    const auto kept = s_tables.find(window);
    if (kept != s_tables.end()) {
        Table table = std::move(kept->second);
        s_tables.erase(kept);
        std::swap(s_table, table);
        emptyTable();
        std::swap(s_table, table);
    }
    if (s_tables.empty() && !s_score) {
        leveObjectDestroyed = nullptr;
    }
}

bool leve::pluginRun(Score* score, const std::string& args, ActionOut& out)
{
    s_score = score;
    s_table = Table();
    s_kept.clear();
    s_cmdOpen = false;
    leveObjectDestroyed = objectDestroyed;
    const bool ran = leve_plugin_script(args.c_str()) == 1;
    if (s_cmdOpen) {
        score->undoStack()->setLocked(false);
        score->endCmd();
        s_cmdOpen = false;
    }
    if (s_kept.empty()) {
        emptyTable();
    } else {
        //! (item L10q20: a window's, kept for its next run)
        s_tables[s_kept] = std::move(s_table);
        s_table = Table();
        s_kept.clear();
    }
    s_score = nullptr;
    if (s_tables.empty()) {
        leveObjectDestroyed = nullptr;
    }
    //! The notation changed (Score::endCmd's notationChanged): the page asks for the selection again
    out.click.changed = true;
    leve::noteInputSelectionNotify(score);
    return ran;
}

std::string leve::pluginRequest(const std::string& request)
{
    if (request.rfind("forget\n", 0) == 0) {
        pluginForget(request.substr(7));
        return "{}";
    }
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
    const auto argsFrom = [&](size_t first) {
        std::vector<Arg> args;
        for (size_t i = first; i < lines.size(); ++i) {
            args.push_back(parseArg(lines[i]));
        }
        return args;
    };

    if (op == "keep") {
        //! Item L10q20: the run is a window's: its table of the runs before, without the handles its script holds no more
        //! (the lines after the third); a run done again ("": of no window) starts with as many as it had then
        s_kept = line(1);
        const auto kept = s_tables.find(s_kept);
        if (kept != s_tables.end()) {
            s_table = std::move(kept->second);
            s_tables.erase(kept);
        }
        s_table.index.clear();
        for (size_t i = 3; i < lines.size(); ++i) {
            const size_t at = static_cast<size_t>(std::atoi(lines[i].c_str()));
            if (at >= s_table.handles.size()) {
                continue;
            }
            Wrapper& w = s_table.handles[at];
            if (w.object && !s_table.owned.count(w.object)) {
                const auto known = s_table.all.equal_range(w.object);
                for (auto handle = known.first; handle != known.second; ++handle) {
                    if (handle->second == static_cast<int>(at)) {
                        s_table.all.erase(handle);
                        break;
                    }
                }
                w.object = nullptr;
            } else if (w.cursor) {
                auto& cursors = s_table.cursors;
                cursors.erase(std::remove_if(cursors.begin(), cursors.end(), [&w](const auto& c) { return c.get() == w.cursor; }), cursors.end());
                w.cursor = nullptr;
            }
        }
        while (!s_table.handles.empty() && !s_table.handles.back().object && !s_table.handles.back().cursor) {
            s_table.handles.pop_back();
        }
        s_table.handles.resize(std::max(s_table.handles.size(), static_cast<size_t>(std::atoi(line(2).c_str()))));
        return v(jsonInt(static_cast<int>(s_table.handles.size())));
    }
    if (op == "same") {
        //! ScoreElement::is
        const Wrapper* a = wrapperOf(line(1));
        const Wrapper* b = wrapperOf(line(2));
        return v(a && b && a->object == b->object && a->cursor == b->cursor ? "true" : "false");
    }
    if (op == "locate") {
        const Wrapper* w = wrapperOf(line(1));
        return v(jsonText(w ? locate(score, *w) : std::string()));
    }
    if (op == "place") {
        place(score, static_cast<size_t>(std::atoi(line(1).c_str())), line(2));
        return "{}";
    }
    if (op == "selection") {
        return v(listJson(score->selection().elements()));
    }
    if (op == "score") {
        return v(handleJson(score));
    }
    if (op == "enums") {
        return v(enumsJson());
    }
    if (op == "sel") {
        return selectionGet(score, line(1));
    }
    if (op == "selcall") {
        return selectionCall(score, line(1), argsFrom(2));
    }
    if (op == "style") {
        return styleRequest(score, lines);
    }
    if (op == "new") {
        //! PluginAPI::newElement
        const int type = std::atoi(line(1).c_str());
        if (type <= int(ElementType::INVALID) || type >= int(ElementType::ROOT_ITEM)) {
            return v("null");
        }
        EngravingItem* e = Factory::createItem(ElementType(type), score->dummy());
        if (!e) {
            return v("null");
        }
        s_table.owned.insert(e);
        //! (item L10q20: a new element of an earlier run, made again as the handle it had)
        if (!line(2).empty()) {
            setHandle(static_cast<size_t>(std::atoi(line(2).c_str())), e);
        }
        return v(handleJson(e));
    }
    if (op == "remove") {
        //! PluginAPI::removeElement
        EngravingItem* e = argItem(parseArg(line(1)));
        if (e && e->score()) {
            e->score()->deleteItem(e);
        }
        return "{}";
    }
    if (op == "get" || op == "set" || op == "call") {
        Wrapper* w = wrapperOf(line(1));
        const std::string name = line(2);
        if (!w) {
            return "{}";
        }
        if (op == "call") {
            const std::vector<Arg> args = argsFrom(3);
            if (w->cursor) {
                return cursorCall(*w->cursor, name, args);
            }
            EngravingObject* o = w->object;
            if (o->isScore()) {
                return scoreCall(toScore(o), name, args);
            }
            if (o->isPart()) {
                return partCall(toPart(o), name, args);
            }
            if (o->isStaff()) {
                return staffCall(toStaff(o), name, args);
            }
            if (o->isEngravingItem()) {
                return itemCall(toEngravingItem(o), name, args);
            }
            return "{}";
        }
        const Arg value = parseArg(line(3));
        if (w->cursor) {
            std::string own;
            if (op == "get") {
                return cursorGet(*w->cursor, name, own) ? own : "{\"absent\": true}";
            }
            return v(jsonBool(cursorSet(*w->cursor, name, value)));
        }
        EngravingObject* object = w->object;
        if (op == "get") {
            std::string own;
            if (ownGet(*w, name, own)) {
                return own;
            }
        } else {
            if (object->isEngravingItem() && itemSet(toEngravingItem(object), name, value)) {
                return v("true");
            }
            if (object->isPart() && name == "show") {
                return v(jsonBool(setValue(object, Pid::VISIBLE, value)));
            }
        }
        const leve::api::ApiProperty* property = apiProperty(object, name);
        if (!property) {
            return op == "get" ? "{\"absent\": true}" : v("false");
        }
        if (op == "get") {
            return valueJson(object, property->pid);
        }
        //! (a read-only property: the QJSEngine leaves it as it is)
        return v(jsonBool(!property->readOnly && setValue(object, property->pid, value)));
    }
    if (op == "start") {
        //! apiv1::Score::startCmd: NotationUndoStack::prepareChanges ("Plugin edit" without a name), locked
        if (!s_cmdOpen) {
            const std::string name = line(1);
            score->startCmd(name.empty() ? TranslatableString("undoableAction", "Plugin edit")
                            : TranslatableString::untranslatable(String::fromStdString(name)));
            //! (item L10q5: locked, so that the actions of PluginAPI::cmd stay in this one command, as in the desktop)
            score->undoStack()->setLocked(true);
            s_cmdOpen = true;
        }
        return v("true");
    }
    if (op == "end") {
        if (s_cmdOpen) {
            score->undoStack()->setLocked(false);
            score->endCmd(line(1) == "1");
            s_cmdOpen = false;
            leve::noteInputSelectionNotify(score);
        }
        return v("true");
    }
    if (op == "cmd") {
        //! PluginAPI::cmd: the dispatcher, with the selection's actions and the others of the page
        const std::string code = compatCode(line(1));
        leve::SelectionClick click;
        if (leve::selectionAction(score, code, click)) {
            return v("true");
        }
        leve::ActionOut actionOut;
        const bool done = leve::actionKnown(code) && leve::action(score, code, std::string(), actionOut);
        return v(jsonBool(done));
    }
    return "{}";
}
