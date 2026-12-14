/*
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * Item L10h5: the properties dialogs (levedialogs.h), as MuseScore 4.7.6's src/notationscene/widgets: editstaff.cpp,
 * editstafftype.cpp, measureproperties.cpp and stafftextpropertiesdialog.cpp, src/palette/widgets/
 * timesignaturepropertiesdialog.cpp, and what they call of src/notation/internal: notationparts.cpp and
 * masternotationparts.cpp.
 */
#include "levedialogs.h"

#include <algorithm>
#include <climits>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <list>
#include <map>
#include <memory>
#include <sstream>
#include <vector>

#include "global/containers.h"

#include "engraving/dom/chord.h"
#include "engraving/dom/drumset.h"
#include "engraving/dom/excerpt.h"
#include "engraving/dom/harmony.h"
#include "engraving/dom/instrtemplate.h"
#include "engraving/dom/instrumentname.h"
#include "engraving/dom/masterscore.h"
#include "engraving/dom/measure.h"
#include "engraving/dom/mscore.h"
#include "engraving/dom/note.h"
#include "engraving/dom/page.h"
#include "engraving/dom/part.h"
#include "engraving/dom/pitchspelling.h"
#include "engraving/dom/realizedharmony.h"
#include "engraving/dom/segment.h"
#include "engraving/dom/staff.h"
#include "engraving/dom/stafftextbase.h"
#include "engraving/dom/stafftype.h"
#include "engraving/dom/stringdata.h"
#include "engraving/dom/system.h"
#include "engraving/dom/text.h"
#include "engraving/dom/timesig.h"
#include "engraving/dom/utils.h"
#include "engraving/editing/editexcerpt.h"
#include "engraving/editing/editpart.h"
#include "engraving/editing/editstaff.h"
#include "engraving/editing/transpose.h"
#include "engraving/editing/undo.h"
#include "engraving/engravingproject.h"
#include "engraving/infrastructure/localfileinfoprovider.h"
#include "engraving/infrastructure/mscio.h"
#include "engraving/infrastructure/mscreader.h"
#include "engraving/rw/inoutdata.h"
#include "engraving/style/textstyle.h"
#include "engraving/types/symnames.h"

#include "leveedit.h"
#include "levenoteinput.h"
#include "levepalette.h"
#include "levestyle.h"

using namespace mu::engraving;
using muse::TranslatableString;

namespace {
const char STAFF_PROPERTIES[] = "staff-properties";
const char MEASURE_PROPERTIES[] = "measure-properties";
const char STAFF_TEXT_PROPERTIES[] = "staff-text-properties";
const char SYSTEM_TEXT_PROPERTIES[] = "system-text-properties";
const char TIME_SIGNATURE_PROPERTIES[] = "time-signature-properties";

//! The NoteGroups of the time signature's dialog (leve_action_note_groups)
constexpr int TIME_GROUPS = 2;

//! The window a name that is not valid shows (interactive()->warning), by its title in English
const char INVALID_NAME[] = "Invalid instrument name";

using Args = std::map<std::string, std::string>;

Args argsOf(const std::string& text)
{
    Args args;
    std::istringstream lines(text);
    for (std::string line; std::getline(lines, line);) {
        const size_t equal = line.find('=');
        if (equal == std::string::npos) {
            continue;
        }
        std::string value;
        for (size_t k = equal + 1; k < line.size(); ++k) {
            if (line[k] == '\\' && k + 1 < line.size()) {
                ++k;
                value += line[k] == 'n' ? '\n' : line[k];
            } else {
                value += line[k];
            }
        }
        args[line.substr(0, equal)] = value;
    }
    return args;
}

bool has(const Args& args, const char* key)
{
    return args.count(key) > 0;
}

std::string textOf(const Args& args, const char* key)
{
    const auto it = args.find(key);
    return it == args.end() ? std::string() : it->second;
}

//! A number of the args, kept in the range of the dialog's field; `otherwise` when it is not there
double numberOf(const Args& args, const char* key, double otherwise, double min = -1e6, double max = 1e6)
{
    const std::string text = textOf(args, key);
    char* end = nullptr;
    const double value = std::strtod(text.c_str(), &end);
    if (end == text.c_str() || *end || !std::isfinite(value)) {
        return otherwise;
    }
    return std::min(max, std::max(min, value));
}

int intOf(const Args& args, const char* key, int otherwise, int min = -1000000, int max = 1000000)
{
    return static_cast<int>(std::lround(numberOf(args, key, otherwise, min, max)));
}

bool boolOf(const Args& args, const char* key, bool otherwise)
{
    return has(args, key) ? textOf(args, key) == "1" : otherwise;
}

std::string jsonText(const std::string& text)
{
    std::string out = "\"";
    for (const char c : text) {
        if (c == '"' || c == '\\') {
            out += '\\';
            out += c;
        } else if (c == '\n') {
            out += "\\n";
        } else if (static_cast<unsigned char>(c) < 0x20) {
            char code[8];
            std::snprintf(code, sizeof(code), "\\u%04x", c);
            out += code;
        } else {
            out += c;
        }
    }
    return out + "\"";
}

std::string jsonText(const String& text)
{
    return jsonText(text.toStdString());
}

std::string yes(bool on)
{
    return on ? "true" : "false";
}

std::string number(double value)
{
    char text[32];
    std::snprintf(text, sizeof(text), "%.6g", value);
    return text;
}

// --- The staff type (EditStaffType)

std::string colorName(const Color& color)
{
    char text[16];
    if (color.alpha() == 255) {
        std::snprintf(text, sizeof(text), "#%02x%02x%02x", color.red(), color.green(), color.blue());
    } else {
        std::snprintf(text, sizeof(text), "#%02x%02x%02x%02x", color.red(), color.green(), color.blue(), color.alpha());
    }
    return text;
}

bool colorFrom(const std::string& text, Color& color)
{
    if ((text.size() != 7 && text.size() != 9) || text[0] != '#' || text.find_first_not_of("0123456789abcdefABCDEF", 1) != std::string::npos) {
        return false;
    }
    const auto part = [&text](size_t at) { return static_cast<int>(std::strtol(text.substr(at, 2).c_str(), nullptr, 16)); };
    color = Color(part(1), part(3), part(5), text.size() == 9 ? part(7) : 255);
    return true;
}

//! EditStaffType::setValues
std::string typeJson(const StaffType& type)
{
    std::string json = "{\"group\": " + std::to_string(static_cast<int>(type.group())) + ", \"name\": " + jsonText(type.name())
                       + ", \"lines\": " + std::to_string(type.lines()) + ", \"lineDistance\": " + number(type.lineDistance().val())
                       + ", \"genClef\": " + yes(type.genClef()) + ", \"showBarlines\": " + yes(type.showBarlines())
                       + ", \"genTimesig\": " + yes(type.genTimesig()) + ", \"invisible\": " + yes(type.invisible())
                       + ", \"color\": " + jsonText(colorName(type.color())) + ", \"mag\": " + number(type.userMag() * 100.0)
                       + ", \"genKeysig\": " + yes(type.genKeysig()) + ", \"ledgerLines\": " + yes(type.showLedgerLines())
                       + ", \"stemless\": " + yes(type.stemless()) + ", \"headScheme\": "
                       + std::to_string(static_cast<int>(type.noteHeadScheme()));
    if (type.group() == StaffGroup::TAB) {
        json += ", \"upsideDown\": " + yes(type.upsideDown()) + ", \"fingering\": " + yes(type.showTabFingering())
                + ", \"fretTextStyle\": " + yes(type.fretUseTextStyle()) + ", \"fretStyle\": "
                + std::to_string(static_cast<int>(type.fretTextStyle())) + ", \"fretFont\": " + std::to_string(type.fretPresetIdx())
                + ", \"fretSize\": " + number(type.fretFontSize()) + ", \"fretY\": " + number(type.fretFontUserY())
                + ", \"numbers\": " + yes(type.useNumbers()) + ", \"onLines\": " + yes(type.onLines()) + ", \"linesThrough\": "
                + yes(type.linesThrough()) + ", \"durFont\": " + jsonText(type.durationFontName()) + ", \"durSize\": "
                + number(type.durationFontSize()) + ", \"durY\": " + number(type.durationFontUserY()) + ", \"stemsDown\": "
                + yes(type.stemsDown()) + ", \"stemThrough\": " + yes(type.stemThrough()) + ", \"minim\": "
                + std::to_string(static_cast<int>(type.minimStyle())) + ", \"repeat\": " + std::to_string(static_cast<int>(type.symRepeat()))
                + ", \"durations\": " + yes(type.genDurations()) + ", \"rests\": " + yes(type.showRests());
    }
    return json + "}";
}

const InstrumentTemplate* templateOf(const Args& args)
{
    const std::string id = textOf(args, "instrument");
    return id.empty() ? nullptr : leve::instrumentTemplate(id);
}

//! The staff type EditStaff::showReplaceInstrumentDialog gives with an instrument
const StaffType* staffTypeOf(const InstrumentTemplate* instrument)
{
    const StaffType* type = instrument ? instrument->staffTypePreset : nullptr;
    return type ? type : StaffType::getDefaultPreset(StaffGroup::STANDARD);
}

//! The staff type the dialogs leave: the one they start from ("base"), EditStaff's fields on it, and, with "full" (Advanced
//! style properties was used), EditStaffType::setFromDlg
StaffType typeFrom(const Args& args, const StaffType& own)
{
    StaffType type = own;
    const std::string base = textOf(args, "base");
    if (base == "template") {
        type = *staffTypeOf(templateOf(args));
    } else if (!base.empty() && base != "own") {
        const int preset = intOf(args, "base", -1);
        if (preset >= 0 && preset < static_cast<int>(StaffTypes::STAFF_TYPES)) {
            type = *StaffType::preset(StaffTypes(preset));
        }
    }
    type.setLines(intOf(args, "lines", type.lines(), 1, 14));
    type.setLineDistance(Spatium(numberOf(args, "lineDistance", type.lineDistance().val(), 0.0, 99.99)));
    type.setGenClef(boolOf(args, "genClef", type.genClef()));
    type.setGenTimesig(boolOf(args, "genTimesig", type.genTimesig()));
    type.setShowBarlines(boolOf(args, "showBarlines", type.showBarlines()));
    type.setInvisible(boolOf(args, "invisible", type.invisible()));
    Color color;
    if (colorFrom(textOf(args, "color"), color)) {
        type.setColor(color);
    }
    if (has(args, "mag")) {
        type.setUserMag(numberOf(args, "mag", type.userMag() * 100.0, 10.0, 1000.0) / 100.0);
    }
    if (!has(args, "full")) {
        return type;
    }

    if (has(args, "name")) {
        type.setName(String::fromUtf8(textOf(args, "name").c_str()));
    }
    if (type.group() != StaffGroup::TAB) {
        type.setGenKeysig(boolOf(args, "genKeysig", type.genKeysig()));
        type.setShowLedgerLines(boolOf(args, "ledgerLines", type.showLedgerLines()));
        type.setStemless(boolOf(args, "stemless", type.stemless()));
        if (type.group() == StaffGroup::STANDARD) {
            type.setNoteHeadScheme(static_cast<NoteHeadScheme>(intOf(args, "headScheme", static_cast<int>(type.noteHeadScheme()), 0, 10)));
        }
        return type;
    }
    if (has(args, "durFont")) {
        type.setDurationFontName(String::fromUtf8(textOf(args, "durFont").c_str()));
    }
    type.setDurationFontSize(numberOf(args, "durSize", type.durationFontSize(), 5.0, 99.9));
    type.setDurationFontUserY(numberOf(args, "durY", type.durationFontUserY(), -99.99, 99.99));
    type.setFretUseTextStyle(boolOf(args, "fretTextStyle", type.fretUseTextStyle()));
    if (type.fretUseTextStyle()) {
        type.setFretTextStyle(static_cast<TextStyleType>(intOf(args, "fretStyle", static_cast<int>(type.fretTextStyle()), 1,
                                                               static_cast<int>(TextStyleType::TEXT_TYPES) - 1)));
    } else {
        const int fonts = static_cast<int>(StaffType::tabFontNames(false).size());
        type.setFretPresetIdx(static_cast<size_t>(intOf(args, "fretFont", static_cast<int>(type.fretPresetIdx()), 0, fonts - 1)));
        type.setFretFontSize(numberOf(args, "fretSize", type.fretFontSize(), 5.0, 99.9));
        type.setFretFontUserY(numberOf(args, "fretY", type.fretFontUserY(), -99.99, 99.99));
    }
    type.setLinesThrough(boolOf(args, "linesThrough", type.linesThrough()));
    type.setMinimStyle(static_cast<TablatureMinimStyle>(intOf(args, "minim", static_cast<int>(type.minimStyle()), 0, 2)));
    type.setSymbolRepeat(static_cast<TablatureSymbolRepeat>(intOf(args, "repeat", static_cast<int>(type.symRepeat()), 0, 3)));
    type.setOnLines(boolOf(args, "onLines", type.onLines()));
    type.setShowRests(boolOf(args, "rests", type.showRests()));
    type.setUpsideDown(boolOf(args, "upsideDown", type.upsideDown()));
    type.setShowTabFingering(boolOf(args, "fingering", type.showTabFingering()));
    type.setUseNumbers(boolOf(args, "numbers", type.useNumbers()));
    type.setStemsDown(boolOf(args, "stemsDown", type.stemsDown()));
    type.setStemsThrough(boolOf(args, "stemThrough", type.stemThrough()));
    type.setGenKeysig(false);
    type.setGenDurations(boolOf(args, "durations", type.genDurations()));
    type.setStemless(type.genDurations() || boolOf(args, "stemless", type.stemless()));
    return type;
}

//! The templates of EditStaffType's combo box (the page offers those of the instrument, as setInstrument), the tablature's
//! fonts ([name, size, offset]) and the text styles
std::string presetsJson()
{
    std::string presets;
    for (const StaffType& type : StaffType::presets()) {
        presets += (presets.empty() ? "" : ", ") + typeJson(type);
    }
    const auto fonts = [](bool durations) {
        std::string list;
        size_t index = 0;
        for (const String& name : StaffType::tabFontNames(durations)) {
            double size = 0.0;
            double offset = 0.0;
            StaffType::tabFontData(durations, index++, size, offset);
            list += (list.empty() ? "[" : ", [") + jsonText(name) + ", " + number(size) + ", " + number(offset) + "]";
        }
        return "[" + list + "]";
    };
    std::string styles;
    for (const TextStyleType style : allTextStyles()) {
        styles += (styles.empty() ? "" : ", ") + std::to_string(static_cast<int>(style));
    }
    return "\"presets\": [" + presets + "], \"fretFonts\": " + fonts(false) + ", \"durFonts\": " + fonts(true) + ", \"textStyles\": ["
           + styles + "]";
}

// --- Staff/Part properties (EditStaff)

//! EditStaff::updateInstrument and updateInterval
std::string instrumentJson(const Instrument& instrument)
{
    const InstrumentTemplate* known = leve::instrumentTemplate(instrument.id().toStdString());
    const Interval transpose = instrument.transpose();
    const bool up = !(transpose.chromatic < 0 || transpose.diatonic < 0);
    int chromatic = std::abs(transpose.chromatic);
    int diatonic = std::abs(transpose.diatonic);
    int octave = chromatic / 12;
    chromatic %= 12;
    diatonic %= 7;
    if (diatonic == 0 && chromatic == 11) {
        diatonic = 7;
    } else if (chromatic == 0 && diatonic == 6) {
        chromatic = 12;
        --octave;
    }
    size_t interval = muse::indexOf(Interval::allIntervals, Interval(static_cast<int8_t>(diatonic), static_cast<int8_t>(chromatic)));
    if (interval == muse::nidx) {
        interval = 0;
    }
    const StringData* data = instrument.stringData();
    std::string strings;
    for (const instrString& string : data->stringList()) {
        strings += std::string(strings.empty() ? "" : ", ") + "[" + std::to_string(string.pitch) + ", " + (string.open ? "1" : "0") + ", "
                   + std::to_string(string.startFret) + ", " + (string.useFlat ? "1" : "0") + "]";
    }
    return "{\"id\": " + jsonText(instrument.id()) + ", \"title\": "
           + (known ? jsonText(leve::instrumentTitle(known->trackName, known->trait)) : std::string("null")) + ", \"long\": "
           + jsonText(instrument.nameAsPlainText()) + ", \"short\": " + jsonText(instrument.abbreviatureAsPlainText()) + ", \"pitches\": ["
           + std::to_string(instrument.minPitchA()) + ", " + std::to_string(instrument.maxPitchA()) + ", "
           + std::to_string(instrument.minPitchP()) + ", " + std::to_string(instrument.maxPitchP()) + "], \"octave\": "
           + std::to_string(octave) + ", \"interval\": " + std::to_string(interval) + ", \"up\": " + yes(up) + ", \"drums\": "
           + yes(instrument.drumset() != nullptr) + ", \"frets\": " + std::to_string(data->frets()) + ", \"strings\": [" + strings + "]}";
}

//! EditStaff::initStaff: the staff and the tick of the selection; null without one
Staff* selectedStaff(Score* score, Fraction& tick)
{
    tick = Fraction(-1, 1);
    const Selection& selection = score->selection();
    const EngravingItem* element = selection.element();
    if (!element && selection.isRange()) {
        Measure* first = nullptr;
        Measure* last = nullptr;
        if (!selection.measureRange(&first, &last) || !last || selection.staffEnd() == 0) {
            return nullptr;
        }
        tick = last->tick();
        return score->staff(selection.staffEnd() - 1);
    }
    if (!element && !selection.elements().empty()) {
        element = selection.elements().front();
    }
    if (!element) {
        return nullptr;
    }
    if (element->isChordRest()) {
        tick = toChordRest(element)->tick();
    } else if (element->isNote()) {
        tick = toNote(element)->chord()->tick();
    } else if (element->isMeasure()) {
        tick = toMeasure(element)->tick();
    } else if (element->isInstrumentName()) {
        const EngravingObject* parent = element->explicitParent();
        const Measure* measure = parent && parent->isSystem() ? toSystem(parent)->firstMeasure() : nullptr;
        if (measure) {
            tick = measure->tick();
        }
    }
    return element->staff();
}

std::string staffJson(Score* score, const std::string& where)
{
    Staff* staff = nullptr;
    Fraction tick(-1, 1);
    if (where.empty()) {
        staff = selectedStaff(score, tick);
    } else {
        int index = -1;
        int ticks = -1;
        if (std::sscanf(where.c_str(), "%d %d", &index, &ticks) == 2 && index >= 0 && index < static_cast<int>(score->nstaves())) {
            staff = score->staff(static_cast<size_t>(index));
            tick = ticks < 0 ? Fraction(-1, 1) : Fraction::fromTicks(ticks);
        }
    }
    if (!staff) {
        return "null";
    }
    const InstrumentList& instruments = staff->part()->instruments();
    const auto it = muse::findLessOrEqual(instruments, tick.ticks());
    if (it == instruments.cend()) {
        return "null";
    }
    //! (m_tickStart: the first instrument's is -1/1)
    const int start = it == instruments.cbegin() ? -1 : it->first;
    return "{\"staff\": " + std::to_string(staff->idx()) + ", \"staves\": " + std::to_string(score->nstaves()) + ", \"tick\": "
           + std::to_string(it->first) + ", \"start\": " + std::to_string(start) + ", \"distance\": " + number(staff->userDist().val())
           + ", \"hideBarline\": " + yes(staff->hideSystemBarLine()) + ", \"merge\": "
           + std::to_string(static_cast<int>(staff->mergeMatchingRests())) + ", \"reflect\": " + yes(staff->reflectTranspositionInLinkedTab())
           + ", \"sharpFlat\": " + std::to_string(static_cast<int>(staff->part()->preferSharpFlat())) + ", \"type\": "
           + typeJson(*staff->staffType(Fraction(0, 1))) + ", \"instrument\": " + instrumentJson(*it->second) + ", " + presetsJson() + "}";
}

//! NotationParts::replaceInstrument, in the command that is open; false when it could not
bool replaceIn(Score* score, Part* part, const String& instrumentId, const Fraction& tick, const Instrument& instrument)
{
    if (instrumentId == part->instrumentId()) {
        EditPart::replacePartInstrument(score, part, instrument, nullptr, leve::instrumentTitle(instrument.trackName(), instrument.trait()));
        return true;
    }
    return EditPart::replaceInstrumentAtTick(score, part, tick, instrument);
}

void replaceInstrument(Score* score, Part* part, const String& instrumentId, const Fraction& tick, const Instrument& instrument)
{
    score->startCmd(TranslatableString("undoableAction", "Replace instrument"));
    const bool done = replaceIn(score, part, instrumentId, tick, instrument);
    score->endCmd(!done);
}

//! MasterNotationParts::replaceInstrument
void replaceInstrumentEverywhere(MasterScore* master, const muse::ID& partId, const String& instrumentId, const Fraction& tick,
                                 const Instrument& instrument)
{
    Part* part = master->partById(partId);
    if (!part) {
        return;
    }
    master->startCmd(TranslatableString("undoableAction", "Replace instrument"));
    const bool isMain = instrumentId == part->instrumentId();
    const Interval oldTranspose = part->instrument()->transpose();
    replaceIn(master, part, instrumentId, tick, instrument);
    for (Excerpt* excerpt : master->excerpts()) {
        Score* score = excerpt->excerptScore();
        Part* other = score ? score->partById(partId) : nullptr;
        if (other) {
            replaceIn(score, other, instrumentId, tick, instrument);
        }
    }
    Transpose::transpositionChanged(master, part, Part::MAIN_INSTRUMENT_TICK, oldTranspose);
    for (Excerpt* excerpt : master->excerpts()) {
        if (!isMain || excerpt->initialPartId() != partId) {
            continue;
        }
        StringList names;
        for (const Excerpt* other : master->excerpts()) {
            names.push_back(other->name().toLower());
        }
        if (excerpt->excerptScore()) {
            excerpt->excerptScore()->undo(new ChangeExcerptTitle(excerpt, formatUniqueExcerptName(part->partName(), names)));
        }
        break;
    }
    master->endCmd();
}

//! NotationParts::setPartSharpFlat's names
const char* sharpFlatName(PreferSharpFlat prefer)
{
    switch (prefer) {
    case PreferSharpFlat::NONE: return "Set sharps/flats no preference";
    case PreferSharpFlat::FLATS: return "Set prefer flats";
    case PreferSharpFlat::SHARPS: return "Set prefer sharps";
    case PreferSharpFlat::AUTO: return "Set sharps/flats automatic";
    }
    return "Set sharps/flats preference";
}

//! EditStaff::apply
bool applyStaff(Score* score, const Args& args, std::string& error)
{
    const int index = intOf(args, "staff", -1);
    if (index < 0 || index >= static_cast<int>(score->nstaves())) {
        return false;
    }
    Staff* staff = score->staff(static_cast<size_t>(index));
    Part* part = staff->part();
    const auto it = muse::findLessOrEqual(part->instruments(), intOf(args, "tick", -1, -1, INT_MAX));
    if (it == part->instruments().cend()) {
        return false;
    }
    const Fraction instrumentTick = Fraction::fromTicks(it->first);
    const Instrument original = *it->second;
    const String instrumentId = original.id();
    Instrument instrument = original;
    const InstrumentTemplate* found = templateOf(args);
    if (found) {
        const InstrumentTemplate copy(*found);
        instrument = Instrument::fromTemplate(&copy);
    }

    const size_t commands = score->undoStack()->currentIndex();

    //! applyStaffProperties: NotationParts::setStaffConfig, when something differs (the dialog's StaffConfig has no cutaway)
    const StaffType type = typeFrom(args, *staff->staffType(Fraction(0, 1)));
    const ClefTypeList clef = found ? instrument.clefType(0) : staff->defaultClefType();
    const Spatium distance(numberOf(args, "distance", staff->userDist().val(), -50.0, 50.0));
    const bool hideBarline = boolOf(args, "hideBarline", staff->hideSystemBarLine());
    const AutoOnOff merge = static_cast<AutoOnOff>(intOf(args, "merge", static_cast<int>(staff->mergeMatchingRests()), 0, 2));
    const bool reflect = boolOf(args, "reflect", staff->reflectTranspositionInLinkedTab());
    if (staff->userDist() != distance || staff->cutaway() || staff->hideSystemBarLine() != hideBarline
        || staff->mergeMatchingRests() != merge || !(staff->defaultClefType() == clef)
        || !(*staff->staffType(Fraction(0, 1)) == type) || staff->reflectTranspositionInLinkedTab() != reflect) {
        score->startCmd(TranslatableString("undoableAction", "Edit staff properties"));
        score->undo(new ChangeStaff(staff, staff->visible(), clef, distance, false, hideBarline, merge, reflect));
        score->undo(new ChangeStaffType(staff, type));
        score->endCmd();
    }

    //! applyPartProperties
    String shortName = has(args, "short") ? String::fromUtf8(textOf(args, "short").c_str()) : instrument.abbreviatureAsPlainText();
    String longName = has(args, "long") ? String::fromUtf8(textOf(args, "long").c_str()) : instrument.nameAsPlainText();
    if (!Text::validateText(shortName) || !Text::validateText(longName)) {
        error = INVALID_NAME;
        leve::noteInputSelectionNotify(score);
        return true;
    }
    int interval = -1;
    if (has(args, "interval")) {
        interval = intOf(args, "interval", 0, 0, static_cast<int>(Interval::allIntervals.size()) - 1);
        Interval transpose = Interval::allIntervals[static_cast<size_t>(interval)];
        const int octave = intOf(args, "octave", 0, 0, 10);
        transpose.diatonic = static_cast<int8_t>(transpose.diatonic + octave * 7);
        transpose.chromatic = static_cast<int8_t>(transpose.chromatic + octave * 12);
        if (!boolOf(args, "up", true)) {
            transpose.flip();
        }
        instrument.setTranspose(transpose);
    }
    int pitches[4] = { instrument.minPitchA(), instrument.maxPitchA(), instrument.minPitchP(), instrument.maxPitchP() };
    std::sscanf(textOf(args, "pitches").c_str(), "%d,%d,%d,%d", &pitches[0], &pitches[1], &pitches[2], &pitches[3]);
    instrument.setMinPitchA(std::min(127, std::max(0, pitches[0])));
    instrument.setMaxPitchA(std::min(127, std::max(0, pitches[1])));
    instrument.setMinPitchP(std::min(127, std::max(0, pitches[2])));
    instrument.setMaxPitchP(std::min(127, std::max(0, pitches[3])));
    StringData strings;
    if (has(args, "strings") && leve::stringDataFrom(textOf(args, "strings"), strings)) {
        instrument.setStringData(strings);
    }
    StaffNameList shortNames;
    if (!shortName.empty()) {
        shortNames.push_back(StaffName(shortName, 0));
    }
    instrument.setShortNames(shortNames);
    StaffNameList longNames;
    if (!longName.empty()) {
        longNames.push_back(StaffName(longName, 0));
    }
    instrument.setLongNames(longNames);

    //! (in the main score, notationParts() is MasterNotationParts too: another transposition goes to the notes and the parts)
    if (instrument.id() != original.id() || (instrument != original && score->isMaster())) {
        replaceInstrumentEverywhere(score->masterScore(), part->id(), instrumentId, instrumentTick, instrument);
    } else if (instrument != original) {
        replaceInstrument(score, part, instrumentId, instrumentTick, instrument);
    }

    //! (an instrument that does not transpose, or by octaves: nothing to prefer)
    const PreferSharpFlat prefer = interval == 0 || interval == 25 ? PreferSharpFlat::NONE
                                   : static_cast<PreferSharpFlat>(intOf(args, "sharpFlat", static_cast<int>(part->preferSharpFlat()), 0, 3));
    if (interval >= 0 && part->preferSharpFlat() != prefer) {
        score->startCmd(TranslatableString("undoableAction", sharpFlatName(prefer)));
        EditPart::setPartSharpFlat(score, part, prefer);
        score->endCmd();
    }
    if (score->undoStack()->currentIndex() > commands + 1) {
        score->undoStack()->mergeCommands(commands);
    }
    leve::noteInputSelectionNotify(score);
    return true;
}

// --- Measure properties

//! NotationInteraction::selectedMeasure
Measure* selectedMeasure(Score* score)
{
    const Selection& selection = score->selection();
    if (selection.isRange()) {
        Measure* first = nullptr;
        Measure* last = nullptr;
        return selection.measureRange(&first, &last) ? last : nullptr;
    }
    EngravingItem* element = selection.element();
    if (!element && !selection.elements().empty()) {
        element = selection.elements().front();
    }
    return element ? element->findMeasure() : nullptr;
}

//! getNextMeasure and getPrevMeasure: multimeasure rests skipped
Measure* measureBeside(const Measure* measure, bool next)
{
    Measure* other = next ? measure->nextMeasureMM() : measure->prevMeasureMM();
    while (other && other->isMMRest()) {
        other = next ? other->nextMeasureMM() : other->prevMeasureMM();
    }
    return other;
}

void selectMeasure(Score* score, Measure* measure)
{
    score->deselectAll();
    score->select(measure, SelectType::ADD, 0);
    leve::noteInputSelectionNotify(score);
}

std::string measureJson(Score* score)
{
    const Measure* measure = selectedMeasure(score);
    if (!measure) {
        return "null";
    }
    std::string staves;
    for (staff_idx_t staff = 0; staff < score->nstaves(); ++staff) {
        staves += std::string(staves.empty() ? "" : ", ") + "[" + yes(measure->visible(staff)) + ", " + yes(measure->stemless(staff)) + "]";
    }
    return "{\"tick\": " + std::to_string(measure->tick().ticks()) + ", \"number\": " + std::to_string(measure->no() + 1) + ", \"next\": "
           + yes(measureBeside(measure, true) != nullptr) + ", \"prev\": " + yes(measureBeside(measure, false) != nullptr) + ", \"staves\": ["
           + staves + "], \"len\": [" + std::to_string(measure->ticks().numerator()) + ", "
           + std::to_string(measure->ticks().denominator()) + "], \"nominal\": [" + std::to_string(measure->timesig().numerator()) + ", "
           + std::to_string(measure->timesig().denominator()) + "], \"irregular\": " + yes(measure->irregular()) + ", \"breakMmr\": "
           + yes(measure->breakMultiMeasureRest()) + ", \"count\": " + std::to_string(measure->repeatCount()) + ", \"repeat\": "
           + yes(measure->repeatEnd()) + ", \"stretch\": " + number(measure->userStretch()) + ", \"offset\": "
           + std::to_string(measure->noOffset()) + ", \"numberMode\": " + std::to_string(static_cast<int>(measure->measureNumberMode())) + "}";
}

//! MeasurePropertiesDialog::apply, and gotoNextMeasure or gotoPreviousMeasure
bool applyMeasure(Score* score, const Args& args)
{
    Measure* measure = selectedMeasure(score);
    if (!measure || measure->tick().ticks() != intOf(args, "tick", -1, -1, INT_MAX)) {
        return false;
    }
    score->startCmd(TranslatableString("undoableAction", "Edit measure properties"));
    const std::string visible = textOf(args, "visible");
    const std::string stemless = textOf(args, "stemless");
    bool changed = false;
    for (staff_idx_t staff = 0; staff < score->nstaves(); ++staff) {
        const bool v = staff < visible.size() ? visible[staff] == '1' : measure->visible(staff);
        const bool s = staff < stemless.size() ? stemless[staff] == '1' : measure->stemless(staff);
        if (measure->visible(staff) != v || measure->stemless(staff) != s) {
            score->undo(new ChangeMStaffProperties(measure, staff, v, s));
            changed = true;
        }
    }
    measure->undoChangeProperty(Pid::REPEAT_COUNT, intOf(args, "count", measure->repeatCount(), 1, 9999));
    measure->undoChangeProperty(Pid::BREAK_MMR, boolOf(args, "breakMmr", measure->breakMultiMeasureRest()));
    measure->undoChangeProperty(Pid::USER_STRETCH, numberOf(args, "stretch", measure->userStretch(), 0.0, 99.99));
    measure->undoChangeProperty(Pid::MEASURE_NUMBER_MODE, intOf(args, "numberMode", static_cast<int>(measure->measureNumberMode()), 0, 2));
    measure->undoChangeProperty(Pid::NO_OFFSET, intOf(args, "offset", measure->noOffset(), -9999, 9999));
    measure->undoChangeProperty(Pid::IRREGULAR, boolOf(args, "irregular", measure->irregular()));
    int z = 0;
    int n = 0;
    if (std::sscanf(textOf(args, "len").c_str(), "%d/%d", &z, &n) == 2 && z >= 1 && z <= 10000 && n >= 1 && n <= 128 && (n & (n - 1)) == 0) {
        const Fraction len(z, n);
        if (measure->ticks() != len) {
            measure->adjustToLen(len);
        }
    }
    if (changed) {
        measure->triggerLayout();
    }
    score->endCmd();
    score->select(measure, SelectType::SINGLE, 0);
    leve::noteInputSelectionNotify(score);
    const std::string go = textOf(args, "go");
    if (go == "next" || go == "prev") {
        if (Measure* other = measureBeside(measure, go == "next")) {
            selectMeasure(score, other);
        }
    }
    return true;
}

// --- Staff text properties

StaffTextBase* selectedText(Score* score)
{
    for (EngravingItem* element : score->selection().elements()) {
        if (element->isStaffTextBase()) {
            return toStaffTextBase(element);
        }
    }
    return nullptr;
}

std::string textDialogJson(Score* score)
{
    const StaffTextBase* text = selectedText(score);
    if (!text) {
        return "null";
    }
    //! (the .ui's own: Eighth and 60 %, for a text without swing)
    int unit = Constants::DIVISION / 2;
    int ratio = 60;
    if (text->swing()) {
        unit = text->swingParameters().swingUnit;
        ratio = text->swingParameters().swingRatio;
    }
    return "{\"system\": " + yes(text->systemFlag()) + ", \"swing\": " + yes(text->swing()) + ", \"unit\": " + std::to_string(unit)
           + ", \"ratio\": " + std::to_string(ratio) + "}";
}

//! StaffTextPropertiesDialog::saveValues
bool applyText(Score* score, const Args& args)
{
    StaffTextBase* original = selectedText(score);
    if (!original) {
        return false;
    }
    StaffTextBase* text = toStaffTextBase(original->clone());
    text->setScore(score);
    if (boolOf(args, "swing", false)) {
        text->setSwing(true);
        const int unit = intOf(args, "unit", 0);
        text->setSwingParameters(unit == Constants::DIVISION / 2 || unit == Constants::DIVISION / 4 ? unit : 0,
                                 intOf(args, "ratio", 60, 25, 99));
    } else {
        text->setSwing(false);
    }
    score->startCmd(TranslatableString("undoableAction", "Edit staff text properties"));
    score->undoChangeElement(original, text);
    score->masterScore()->updateChannel();
    score->updateSwing();
    score->setPlaylistDirty();
    score->endCmd();
    leve::noteInputSelectionNotify(score);
    return true;
}

// --- Time signature properties

const SymId PROLATIONS[] = {
    SymId::mensuralProlation1, SymId::mensuralProlation2, SymId::mensuralProlation3, SymId::mensuralProlation4,
    SymId::mensuralProlation5, SymId::mensuralProlation6, SymId::mensuralProlation7, SymId::mensuralProlation8,
    SymId::mensuralProlation9, SymId::mensuralProlation10, SymId::mensuralProlation11,
};

TimeSig* selectedTimeSig(Score* score)
{
    for (EngravingItem* element : score->selection().elements()) {
        if (element->isTimeSig() && !element->generated()) {
            return toTimeSig(element);
        }
    }
    return nullptr;
}

std::string timeJson(Score* score)
{
    TimeSig* time = selectedTimeSig(score);
    if (!time) {
        return "null";
    }
    std::string other;
    if (time->timeSigType() == TimeSigType::NORMAL && time->denominatorString().isEmpty() && !time->numeratorString().isEmpty()) {
        for (const SymId symbol : PROLATIONS) {
            if (time->numeratorString() == score->engravingFont()->toString(symbol)) {
                other = std::string(SymNames::nameForSymId(symbol).ascii());
            }
        }
    }
    Groups groups = time->groups();
    if (groups.empty()) {
        groups = Groups::endings(time->sig());
    }
    leve::noteGroupsSet(TIME_GROUPS, time->sig(), groups, time->numeratorString(), time->denominatorString());
    return "{\"type\": " + std::to_string(static_cast<int>(time->timeSigType())) + ", \"z\": "
           + jsonText(other.empty() ? time->numeratorString() : String()) + ", \"n\": "
           + jsonText(other.empty() ? time->denominatorString() : String()) + ", \"other\": " + jsonText(other) + "}";
}

//! TimeSignaturePropertiesDialog::accept
bool applyTime(Score* score, const Args& args)
{
    TimeSig* time = selectedTimeSig(score);
    if (!time) {
        return false;
    }
    const int type = intOf(args, "type", 0, 0, 2);
    String z = has(args, "z") ? String::fromUtf8(textOf(args, "z").c_str()) : time->numeratorString();
    String n = has(args, "n") ? String::fromUtf8(textOf(args, "n").c_str()) : time->denominatorString();
    const std::string other = textOf(args, "other");
    if (type == 0 && !other.empty()) {
        for (const SymId symbol : PROLATIONS) {
            if (other == SymNames::nameForSymId(symbol).ascii()) {
                z = score->engravingFont()->toString(symbol);
                n = String();
            }
        }
    }
    Groups groups;
    std::istringstream nodes(textOf(args, "groups"));
    for (std::string node; std::getline(nodes, node, ',');) {
        int pos = 0;
        int action = 0;
        if (std::sscanf(node.c_str(), "%d:%d", &pos, &action) == 2) {
            groups.addNode(GroupNode { pos, action });
        }
    }
    const bool courtesy = time->showCourtesySig();
    score->startCmd(TranslatableString("undoableAction", "Edit time signature properties"));
    const std::list<EngravingObject*> linked = time->linkList();
    for (EngravingObject* object : linked) {
        TimeSig* sig = toTimeSig(object);
        if (sig == time || (sig->track() == time->track() && sig->score() == time->score())) {
            sig->undoChangeProperty(Pid::TIMESIG_TYPE, type);
            sig->undoChangeProperty(Pid::SHOW_COURTESY, courtesy);
            sig->undoChangeProperty(Pid::NUMERATOR_STRING, z);
            sig->undoChangeProperty(Pid::DENOMINATOR_STRING, n);
            sig->undoChangeProperty(Pid::GROUP_NODES, groups.nodes());
        }
    }
    time->triggerLayoutAll();
    score->endCmd();
    leve::noteInputSelectionNotify(score);
    return true;
}

// --- EditStaffType's preview

//! The sample scores read, by their files
std::map<std::string, std::shared_ptr<EngravingProject> > s_samples;

MasterScore* sampleOf(const std::string& path)
{
    const auto it = s_samples.find(path);
    if (it != s_samples.end()) {
        return it->second->masterScore();
    }
    const muse::io::path_t filePath(path);
    std::shared_ptr<EngravingProject> project = EngravingProject::create(nullptr);
    project->setFileInfoProvider(std::make_shared<LocalFileInfoProvider>(filePath));
    MscReader::Params params;
    params.filePath = filePath;
    params.mode = MscIoMode::Dir;
    MscReader reader(params);
    rw::ReadInOutData data;
    if (!reader.open() || !project->loadMscz(reader, &data, true)) {
        return nullptr;
    }
    project->setupMasterScore(true);
    MasterScore* score = project->masterScore();
    if (!score || score->nstaves() == 0) {
        return nullptr;
    }
    //! ExampleView::setScore
    score->setLayoutMode(LayoutMode::LINE);
    s_samples[path] = project;
    return score;
}
}

namespace {
//! Item L10f: RealizeHarmonyDialog::setChordList: the chord symbols selected, [id, name, intervals, notes] each
std::string realizeJson(const Score* score)
{
    std::string rows;
    for (EngravingItem* element : score->selection().elements()) {
        if (!element->isHarmony() || !toHarmony(element)->isRealizable()) {
            continue;
        }
        Harmony* harmony = toHarmony(element);
        const int rootTpc = harmony->rootTpc();
        String intervals;
        String notes = tpc2name(rootTpc, NoteSpellingType::STANDARD, NoteCaseType::AUTO);
        for (const auto& [pitch, tpc] : harmony->getRealizedHarmony().notes()) {
            intervals += String::number((pitch - tpc2pitch(rootTpc)) % 128 % 12) + u" ";
            notes += u", " + tpc2name(tpc, NoteSpellingType::STANDARD, NoteCaseType::AUTO);
        }
        rows += std::string(rows.empty() ? "" : ", ") + "[" + std::to_string(harmony->id()) + ", " + jsonText(harmony->harmonyName()) + ", " + jsonText(intervals) + ", "
                + jsonText(notes) + "]";
    }
    return "{\"chords\": [" + rows + "]}";
}
}

namespace {
//! Item L10o: what File > Project properties starts from (ProjectPropertiesModel::init, NotationProject::metaInfo): the
//! score's tags in their order ([name, value]), and the file information panel's: the version and revision of the
//! program that saved it and its API level (MasterScore::mscoreVersion, mscoreRevision and mscVersion)
std::string projectPropertiesJson(Score* score)
{
    const MasterScore* master = score->masterScore();
    std::string tags;
    for (const auto& [name, value] : master->metaTags()) {
        tags += std::string(tags.empty() ? "" : ", ") + "[" + jsonText(name) + ", " + jsonText(value) + "]";
    }
    return "{\"tags\": [" + tags + "], \"version\": " + jsonText(master->mscoreVersion()) + ", \"revision\": "
           + std::to_string(master->mscoreRevision()) + ", \"mscVersion\": " + std::to_string(master->mscVersion()) + "}";
}
}

bool leve::dialogAction(const std::string& code)
{
    return code == STAFF_PROPERTIES || code == MEASURE_PROPERTIES || code == STAFF_TEXT_PROPERTIES || code == SYSTEM_TEXT_PROPERTIES
           || code == TIME_SIGNATURE_PROPERTIES;
}

bool leve::dialogDo(Score* score, const std::string& code, const std::string& text, std::string& dialog, std::string& error)
{
    if (text.empty()) {
        Fraction tick;
        if (code == STAFF_PROPERTIES ? !selectedStaff(score, tick) : code == TIME_SIGNATURE_PROPERTIES ? !selectedTimeSig(score)
            : code == MEASURE_PROPERTIES ? !selectedMeasure(score) : !selectedText(score)) {
            return false;
        }
        if (code == MEASURE_PROPERTIES) {
            //! MeasurePropertiesDialog::setMeasure
            selectMeasure(score, selectedMeasure(score));
        }
        dialog = code;
        return true;
    }
    const Args args = argsOf(text);
    if (code == STAFF_PROPERTIES) {
        return applyStaff(score, args, error);
    }
    if (code == MEASURE_PROPERTIES) {
        return applyMeasure(score, args);
    }
    if (code == TIME_SIGNATURE_PROPERTIES) {
        return applyTime(score, args);
    }
    return applyText(score, args);
}

std::string leve::dialogJson(Score* score, const std::string& request)
{
    if (!score) {
        return "null";
    }
    const size_t end = request.find('\n');
    const std::string code = request.substr(0, end);
    const std::string rest = end == std::string::npos ? std::string() : request.substr(end + 1);
    //! Item L10j
    if (code == "edit-style") {
        return styleJson(score);
    }
    if (code == "save-style") {
        return styleFileJson(score);
    }
    //! Item L10k
    if (code == "page-settings") {
        return pageSettingsJson(score);
    }
    if (code == STAFF_PROPERTIES) {
        return staffJson(score, rest);
    }
    //! Item L10o
    if (code == "project-properties") {
        return projectPropertiesJson(score);
    }
    if (code == MEASURE_PROPERTIES) {
        return measureJson(score);
    }
    if (code == TIME_SIGNATURE_PROPERTIES) {
        return timeJson(score);
    }
    if (code == STAFF_TEXT_PROPERTIES || code == SYSTEM_TEXT_PROPERTIES) {
        return textDialogJson(score);
    }
    //! Item L10f
    if (code == "realize-chord-symbols") {
        return realizeJson(score);
    }
    if (code == "instrument") {
        const InstrumentTemplate* found = leve::instrumentTemplate(rest);
        if (!found) {
            return "null";
        }
        const InstrumentTemplate copy(*found);
        return "{\"instrument\": " + instrumentJson(Instrument::fromTemplate(&copy)) + ", \"type\": " + typeJson(*staffTypeOf(&copy)) + "}";
    }
    return "null";
}

bool leve::staffPreview(Score* score, const std::string& path, const std::string& text, double scale, double& width, double& height)
{
    const Args args = argsOf(text);
    const int index = intOf(args, "staff", -1);
    MasterScore* sample = sampleOf(path);
    if (!sample || !score || index < 0 || index >= static_cast<int>(score->nstaves())) {
        return false;
    }
    sample->staff(0)->setStaffType(Fraction(0, 1), typeFrom(args, *score->staff(static_cast<size_t>(index))->staffType(Fraction(0, 1))));
    sample->doLayout();
    leve::exampleSize(sample, scale, width, height);
    return true;
}

void leve::paintStaffPreview(const std::string& path, double scale, muse::draw::Painter& painter)
{
    const auto it = s_samples.find(path);
    if (it != s_samples.end()) {
        leve::paintExample(it->second->masterScore(), scale, painter);
    }
}
