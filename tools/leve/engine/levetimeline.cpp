/*
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * View > Timeline (item L10n2). See levetimeline.h.
 */
#include "levetimeline.h"

#include <cstdio>
#include <cstdlib>
#include <map>
#include <set>

#include "engraving/dom/barline.h"
#include "engraving/dom/chordrest.h"
#include "engraving/dom/jump.h"
#include "engraving/dom/keysig.h"
#include "engraving/dom/marker.h"
#include "engraving/dom/measure.h"
#include "engraving/dom/part.h"
#include "engraving/dom/rehearsalmark.h"
#include "engraving/dom/score.h"
#include "engraving/dom/segment.h"
#include "engraving/dom/select.h"
#include "engraving/dom/staff.h"
#include "engraving/dom/tempotext.h"
#include "engraving/dom/textbase.h"
#include "engraving/dom/timesig.h"
#include "engraving/types/typesconv.h"

using namespace muse;
using namespace mu::engraving;

namespace {
std::string jsonOf(const String& text)
{
    std::string out = "\"";
    for (const char c : text.toStdString()) {
        if (c == '"' || c == '\\') {
            out += '\\';
            out += c;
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

//! QTextDocument::setHtml(name).toPlainText(), as the desktop reads an instrument's name: the tags dropped, the
//! entities read, the white space (a line break too) one space
String plainName(const String& name)
{
    String out;
    bool tag = false;
    for (size_t i = 0; i < name.size(); ++i) {
        const Char c = name.at(i);
        if (c.unicode() == u'<') {
            tag = true;
        } else if (c.unicode() == u'>') {
            tag = false;
        } else if (!tag) {
            out.append(c);
        }
    }
    out = TextBase::unEscape(out);
    String spaced;
    bool space = false;
    for (size_t i = 0; i < out.size(); ++i) {
        const Char c = out.at(i);
        const char16_t code = c.unicode();
        if (code == u' ' || code == u'\n' || code == u'\t' || code == u'\r' || code == u' ') {
            space = !spaced.isEmpty();
            continue;
        }
        if (space) {
            spaced.append(u' ');
            space = false;
        }
        spaced.append(c);
    }
    return spaced;
}

//! The name of a staff's row (Timeline::getLabels and drawGrid's tooltip): the part's long name, else its name, else
//! its instrument's
String partLabel(const Part* part)
{
    String name = plainName(part->longName());
    if (name.isEmpty()) {
        name = plainName(part->partName());
    }
    if (name.isEmpty()) {
        name = part->instrumentName();
    }
    return name;
}

bool endBarline(BarLineType type)
{
    switch (type) {
    case BarLineType::END_REPEAT:
    case BarLineType::END:
    case BarLineType::DOUBLE:
    case BarLineType::REVERSE_END:
    case BarLineType::HEAVY:
    case BarLineType::DOUBLE_HEAVY:
        return true;
    default:
        return false;
    }
}

//! Timeline::keyMeta: the key most of the shown pitched staves have at `seg` (the score's start without one), as text
//! and tooltip; false for a key signature the layout made (a courtesy one)
bool keyValue(Score* score, const Segment* seg, String& text, String& tip)
{
    std::map<Key, int> keyFrequencies;
    track_idx_t track = 0;
    const Fraction tick = seg ? seg->tick() : Fraction(0, 1);
    for (Staff* staff : score->staves()) {
        if (!staff->show() || !staff->isPitchedStaff(tick)) {
            track += VOICES;
            continue;
        }
        const KeySig* keySig = seg ? toKeySig(seg->element(track)) : nullptr;
        Key key = staff->concertKey(tick);
        if (keySig) {
            if (keySig->generated()) {
                return false;
            }
            key = keySig->concertKey();
        }
        if (keySig && keySig->isAtonal()) {
            key = Key::INVALID;
        } else if (keySig && keySig->isCustom()) {
            key = Key::NUM_OF;
        }
        keyFrequencies[key]++;
        track += VOICES;
    }
    Key newKey = Key::C;
    int maxKeyFreq = 0;
    for (const auto& [key, count] : keyFrequencies) {
        if (count > maxKeyFreq) {
            newKey = key;
            maxKeyFreq = count;
        }
    }
    if (newKey == Key::INVALID) {
        text = u"X";
        tip = TConv::translatedUserName(Key::INVALID, true);
    } else if (newKey == Key::NUM_OF) {
        //! (its tooltip, "Custom key signature", is the Timeline's own text: the page says it)
        text = u"?";
        tip = String();
    } else if (int(newKey) == 0) {
        text = String(Char(u'\u266E'));
        tip = TConv::translatedUserName(Key::C);
    } else if (int(newKey) < 0) {
        text = String::number(std::abs(int(newKey))) + String(Char(u'\u266D'));
        tip = TConv::translatedUserName(newKey);
    } else {
        text = String::number(std::abs(int(newKey))) + String(Char(u'\u266F'));
        tip = TConv::translatedUserName(newKey);
    }
    return true;
}
}

std::vector<leve::TimelineMeta> leve::timelineMetas(Score* score)
{
    std::vector<TimelineMeta> metas;
    if (!score || !score->firstMeasure()) {
        return metas;
    }
    Measure* first = score->firstMeasure();
    bool noKey = true;
    int column = 0;
    int group = 0;
    for (Measure* cm = first; cm; cm = cm->nextMeasure(), ++column) {
        auto add = [&](int row, Measure* measure, const String& text, ElementType type, EngravingItem* element, Segment* seg) -> TimelineMeta& {
            TimelineMeta meta;
            meta.row = row;
            meta.column = column;
            meta.group = group;
            meta.measure = measure;
            meta.text = text;
            meta.type = static_cast<int>(type);
            meta.element = element;
            meta.segment = seg;
            metas.push_back(meta);
            return metas.back();
        };
        for (Segment* seg = cm->first(); seg; seg = seg->next()) {
            if (seg->isKeySigType() && cm == first && noKey && seg->tick().isZero()) {
                noKey = false;
            }
            //! (no key signature at the start: the key there, in the first measure, which a press does nothing with)
            if (cm == first && noKey && (seg->isTimeSigType() || seg->isChordRestType())) {
                String text;
                String tip;
                ++group;
                if (keyValue(score, nullptr, text, tip)) {
                    add(KeySigRow, nullptr, text, ElementType::KEYSIG, nullptr, nullptr).tip = tip;
                }
                noKey = false;
            }
            ++group;
            //! tempoMeta
            for (EngravingItem* element : seg->annotations()) {
                if (element->isTempoText()) {
                    add(TempoRow, seg->measure(), toTempoText(element)->plainText(), ElementType::TEMPO_TEXT, element, nullptr);
                }
            }
            //! timeMeta: the same on every staff
            if (seg->isTimeSigType()) {
                const TimeSig* original = toTimeSig(seg->element(0));
                bool same = original;
                for (size_t staff = 0; same && staff < score->staves().size(); ++staff) {
                    const TimeSig* timeSig = toTimeSig(seg->element(staff * VOICES));
                    same = timeSig && *timeSig == *original;
                }
                if (same) {
                    add(TimeSigRow, seg->measure(), String::number(original->numerator()) + u"/" + String::number(original->denominator()),
                        ElementType::TIMESIG, nullptr, seg);
                }
            }
            //! rehearsalMeta
            for (EngravingItem* element : seg->annotations()) {
                if (element->isRehearsalMark()) {
                    add(RehearsalRow, seg->measure(), toRehearsalMark(element)->plainText(), ElementType::REHEARSAL_MARK, element, nullptr);
                }
            }
            //! keyMeta
            if (seg->isKeySigType()) {
                String text;
                String tip;
                if (keyValue(score, seg, text, tip)) {
                    add(KeySigRow, seg->measure(), text, ElementType::KEYSIG, nullptr, seg).tip = tip;
                }
            }
            //! barlineMeta (Segment::isBarLine is the element's type, never a segment's: the barlines inside a measure are
            //! not shown)
            if (seg->isBeginBarLineType() || seg->isEndBarLineType() || seg->isStartRepeatBarLineType()) {
                const BarLine* barline = toBarLine(seg->element(0));
                const BarLineType type = barline ? barline->barLineType() : BarLineType::NORMAL;
                if (barline && (type == BarLineType::START_REPEAT || endBarline(type))) {
                    TimelineMeta& meta = add(BarlineRow, seg->measure(), BarLine::translatedUserTypeName(type), ElementType::BAR_LINE, nullptr, seg);
                    meta.bar = static_cast<int>(type);
                    meta.end = endBarline(type);
                    meta.tip = meta.text;
                }
            }
        }
        //! jumpMarkerMeta: the markers, then the jumps (at the measure's end, as the markers that end a section)
        ++group;
        for (EngravingItem* element : cm->el()) {
            if (!element->isMarker()) {
                continue;
            }
            const Marker* marker = toMarker(element);
            String text;
            for (const TextFragment& fragment : marker->fragmentList()) {
                text.append(fragment.text);
            }
            if (text.isEmpty()) {
                continue;
            }
            const MarkerType type = marker->markerType();
            TimelineMeta& meta = add(JumpRow, marker->measure(), text, ElementType::MARKER, element, nullptr);
            meta.stagger = 1;
            meta.end = type == MarkerType::FINE || type == MarkerType::TOCODA || type == MarkerType::TOCODASYM || type == MarkerType::DA_CODA
                       || type == MarkerType::DA_DBLCODA;
        }
        ++group;
        for (EngravingItem* element : cm->el()) {
            if (!element->isJump()) {
                continue;
            }
            Jump* jump = toJump(element);
            const String text = jump->plainText();
            if (text.isEmpty()) {
                continue;
            }
            TimelineMeta& meta = add(JumpRow, jump->measure(), text, ElementType::JUMP, element, nullptr);
            meta.stagger = 2;
            meta.end = true;
        }
    }
    return metas;
}

std::string leve::timelineJson(Score* score)
{
    if (!score || !score->firstMeasure()) {
        return "null";
    }
    std::map<const Measure*, int> columns;
    std::vector<Measure*> measures;
    for (Measure* m = score->firstMeasure(); m; m = m->nextMeasure()) {
        columns[m] = static_cast<int>(measures.size());
        measures.push_back(m);
    }
    const size_t staves = score->nstaves();

    //! Timeline::drawSelection: the measures of the selection's elements, by staff (the meta rows' elements apart)
    const Selection& selection = score->selection();
    std::set<std::pair<int, size_t> > selected;
    for (EngravingItem* element : selection.elements()) {
        if (element->tick() == Fraction(-1, 1)) {
            continue;
        }
        switch (element->type()) {
        case ElementType::INSTRUMENT_NAME:
        case ElementType::VBOX:
        case ElementType::HBOX:
        case ElementType::TEXT:
        case ElementType::TIE_SEGMENT:
        case ElementType::SLUR_SEGMENT:
        case ElementType::TIE:
        case ElementType::SLUR:
        case ElementType::HAMMER_ON_PULL_OFF:
            continue;
        default:
            break;
        }
        const size_t staffIdx = element->staffIdx();
        if (staffIdx < staves && !score->staff(staffIdx)->show()) {
            continue;
        }
        if (((element->isTempoText() || element->isKeySig() || element->isTimeSig() || element->isRehearsalMark() || element->isJump()
              || element->isMarker()) && !element->generated())
            || element->isBarLine()) {
            continue;
        }
        Measure* measure = score->tick2measure(element->tick());
        if (!measure) {
            continue;
        }
        if (measure->mmRest() && score->style().styleB(Sid::createMultiMeasureRests)) {
            Measure* m = measure;
            for (int i = 0; m && i < measure->mmRest()->mmRestCount(); ++i, m = m->nextMeasure()) {
                if (columns.count(m)) {
                    selected.insert({ columns[m], staffIdx });
                }
            }
        } else if (columns.count(measure)) {
            selected.insert({ columns[measure], staffIdx });
        }
    }

    //! (each measure's number, no() + 1; measureMeta writes "( )" for an irregular one, the grid's tooltip its number)
    std::string json = "{\"measures\": [";
    std::string irregular;
    for (size_t i = 0; i < measures.size(); ++i) {
        json += (i ? ", " : "") + std::to_string(measures[i]->no() + 1);
        if (measures[i]->irregular()) {
            irregular += (irregular.empty() ? "" : ", ") + std::to_string(i);
        }
    }
    json += "], \"irregular\": [" + irregular;
    json += "], \"staves\": [";
    for (size_t staff = 0; staff < staves; ++staff) {
        const Part* part = score->staff(staff)->part();
        //! (item L26g: with its instrument's id, and which part it is of)
        json += std::string(staff ? ", " : "") + "[" + jsonOf(partLabel(part)) + ", " + (part->show() ? "true" : "false") + ", "
                + jsonOf(part->instrumentId()) + ", " + std::to_string(muse::indexOf(score->parts(), part)) + "]";
    }
    json += "], \"cells\": [";
    for (size_t staff = 0; staff < staves; ++staff) {
        std::string row;
        row.reserve(measures.size());
        for (size_t i = 0; i < measures.size(); ++i) {
            //! colorBox: a chord or a measure repeat in one of the staff's voices
            int cell = 0;
            for (Segment* seg = measures[i]->first(); seg && !cell; seg = seg->next()) {
                if (!seg->isChordRestType()) {
                    continue;
                }
                for (track_idx_t track = staff * VOICES; track < staff * VOICES + VOICES; ++track) {
                    const ChordRest* chordRest = seg->cr(track);
                    if (chordRest && (chordRest->isChord() || chordRest->isMeasureRepeat())) {
                        cell = 1;
                        break;
                    }
                }
            }
            if (selected.count({ static_cast<int>(i), staff })) {
                cell += 2;
            }
            row += static_cast<char>('0' + cell);
        }
        json += std::string(staff ? ", " : "") + "\"" + row + "\"";
    }
    json += "], \"metas\": [";
    bool firstMeta = true;
    for (const TimelineMeta& meta : timelineMetas(score)) {
        //! drawSelection: a meta value with its element marked when that is selected, one of a segment when one of the
        //! segment's elements is (a key or time signature the layout made, or of a hidden staff, marks the grid instead)
        bool on = false;
        if (meta.element) {
            on = meta.element->selected() && !meta.element->generated();
        } else if (meta.segment) {
            for (track_idx_t track = 0; track < score->ntracks() && !on; ++track) {
                const EngravingItem* e = meta.segment->element(track);
                on = e && e->selected() && (e->isBarLine() || !e->generated()) && !(e->staffIdx() < staves && !score->staff(e->staffIdx())->show());
            }
        }
        json += std::string(firstMeta ? "" : ", ") + "[" + std::to_string(meta.row) + ", " + std::to_string(meta.column) + ", "
                + jsonOf(meta.text) + ", " + jsonOf(meta.tip) + ", " + (meta.end ? "1" : "0") + ", " + std::to_string(meta.stagger) + ", "
                + std::to_string(meta.bar) + ", " + (on ? "1" : "0") + ", " + (meta.measure ? "1" : "0") + ", " + std::to_string(meta.group) + "]";
        firstMeta = false;
    }
    json += std::string("], \"range\": ") + (selection.isRange() ? "true" : "false") + "}";
    return json;
}
