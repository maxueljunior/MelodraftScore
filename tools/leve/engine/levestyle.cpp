/*
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * Item L10j: see levestyle.h
 */
#include "levestyle.h"

#include <sys/stat.h>

#include <cstdio>
#include <cstdlib>
#include <sstream>
#include <unordered_map>
#include <vector>

#include "global/io/buffer.h"
#include "global/modularity/ioc.h"

#include "engraving/dom/excerpt.h"
#include "engraving/dom/masterscore.h"
#include "engraving/dom/mscore.h"
#include "engraving/editing/editstyle.h"
#include "engraving/editing/undo.h"
#include "engraving/iengravingfontsprovider.h"
#include "engraving/style/defaultstyle.h"
#include "engraving/style/pagestyle.h"
#include "engraving/style/style.h"
#include "engraving/types/constants.h"

using namespace mu::engraving;
using muse::TranslatableString;

namespace {
const char EDIT_STYLE[] = "edit-style";
const char LOAD_STYLE[] = "load-style";
const char STYLE_PREVIEW[] = "style-preview";
//! Item L10k: Format > Page settings (PageSettings)
const char PAGE_SETTINGS[] = "page-settings";
const char PAGE_PREVIEW[] = "page-preview";

//! The window of NotationActionController::loadStyle, by its title in English
const char NOT_LOADED[] = "The style file could not be loaded.";

constexpr char NEXT = '\x1e';

//! The score whose dialog is open with a preview (a command left open in its undo stack)
Score* s_previewed = nullptr;

std::shared_ptr<IEngravingFontsProvider> fonts()
{
    return muse::modularity::globalIoc()->resolve<IEngravingFontsProvider>("leve");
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

std::string fileText(MStyle style)
{
    muse::io::Buffer buffer;
    buffer.open(muse::io::IODevice::WriteOnly);
    style.write(&buffer);
    const muse::ByteArray data = buffer.data();
    return std::string(reinterpret_cast<const char*>(data.constData()), data.size());
}

bool openText(muse::io::Buffer& buffer)
{
    return buffer.open(muse::io::IODevice::ReadOnly);
}

//! NotationStyle::setStyleValue, the layout left for the end
void setValue(Score* score, Sid sid, const PropertyValue& value)
{
    if (sid == Sid::NOSTYLE || score->style().styleV(sid) == value) {
        return;
    }
    if (sid == Sid::concertPitch) {
        score->cmdConcertPitchChanged(value.toBool());
    } else {
        score->undoChangeStyleVal(sid, value);
    }
}

//! The values that the elements of a .mss file in `xml` change in the style
void setValues(Score* score, const std::string& xml)
{
    if (xml.empty()) {
        return;
    }
    const std::string text = std::string("<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<museScore version=\"")
                             + Constants::MSC_VERSION_STR + "\"><Style>" + xml + "</Style></museScore>";
    muse::io::Buffer buffer(reinterpret_cast<const uint8_t*>(text.data()), text.size());
    if (!openText(buffer)) {
        return;
    }
    MStyle read = score->style();
    read.read(&buffer);
    for (int k = 0; k < static_cast<int>(Sid::STYLES); ++k) {
        const Sid sid = static_cast<Sid>(k);
        setValue(score, sid, read.value(sid));
    }
}

//! NotationStyle::applyToAllParts
void applyToAllParts(Score* score)
{
    if (score->isMaster()) {
        return;
    }
    const MStyle style = score->style();
    for (Excerpt* excerpt : score->masterScore()->excerpts()) {
        if (Score* part = excerpt->excerptScore()) {
            part->undo(new ChangeStyle(part, style));
            part->update();
        }
    }
}

//! EditStyle::on_resetStylesButton_clicked
void resetAll(Score* score)
{
    static const StyleIdSet except {
        Sid::pageWidth, Sid::pageHeight, Sid::pagePrintableWidth, Sid::pageEvenTopMargin, Sid::pageEvenBottomMargin,
        Sid::pageEvenLeftMargin, Sid::pageOddTopMargin, Sid::pageOddBottomMargin, Sid::pageOddLeftMargin, Sid::pageTwosided,
        Sid::spatium, Sid::concertPitch, Sid::createMultiMeasureRests
    };
    score->cmdResetAllStyles(except);
}

//! Item L10j3: ChordSymbolsPageModel::selectChordDescriptionFile: the file chosen ("name\ntext") kept where the chord
//! list reads it, by its whole name (ChordList::read)
void chordFile(Score* score, const std::string& args)
{
    static const std::string FOLDER = "/chord-files";
    const size_t end = args.find('\n');
    if (end == std::string::npos || end == 0 || args.find('/') < end) {
        return;
    }
    ::mkdir(FOLDER.c_str(), 0777);
    const std::string path = FOLDER + "/" + args.substr(0, end);
    if (FILE* file = std::fopen(path.c_str(), "wb")) {
        std::fwrite(args.data() + end + 1, 1, args.size() - end - 1, file);
        std::fclose(file);
        setValue(score, Sid::chordDescriptionFile, String::fromStdString(path));
    }
}

//! What was done in the dialog (levestyle.h), in the command open
void apply(Score* score, const std::string& args)
{
    std::string values;
    const auto flush = [&]() {
        setValues(score, values);
        values.clear();
    };
    for (size_t from = 0; from <= args.size();) {
        const size_t to = std::min(args.find(NEXT, from), args.size());
        const std::string one = args.substr(from, to - from);
        from = to + 1;
        const std::string name = one.size() > 2 ? one.substr(2) : std::string();
        if (one.empty()) {
            continue;
        }
        if (one[0] == 'V') {
            values += one.substr(1);
            continue;
        }
        flush();
        if (one[0] == 'D') {
            const Sid sid = MStyle::styleIdx(String::fromStdString(name));
            if (sid != Sid::NOSTYLE) {
                setValue(score, sid, DefaultStyle::defaultStyle().value(sid));
            }
        } else if (one[0] == 'R') {
            resetAll(score);
        } else if (one[0] == 'F') {
            if (const IEngravingFontPtr font = fonts()->fontByName(name)) {
                for (const auto& [sid, value] : font->engravingDefaults()) {
                    setValue(score, sid, value);
                }
            }
        } else if (one[0] == 'C') {
            chordFile(score, name);
        } else if (one[0] == 'P') {
            applyToAllParts(score);
        }
    }
    flush();
}

//! Item L10k: a page style's value as the dialog gives it: a number, or "1" and "0" for pageTwosided
PropertyValue pageValueOf(Sid sid, const std::string& value)
{
    if (DefaultStyle::defaultStyle().value(sid).type() == P_TYPE::BOOL) {
        return PropertyValue(value == "1");
    }
    return PropertyValue(std::strtod(value.c_str(), nullptr));
}

//! Item L10k: PageSettings::applyToAllParts (applyToScore on each part): "name=value …" and "offset=<n>", the dialog's
//! fields as applyToScore reads them (inches, and the staff space in the score's units)
void pageToParts(Score* score, const std::string& fields)
{
    std::unordered_map<Sid, PropertyValue> values;
    int offset = 0;
    std::istringstream in(fields);
    for (std::string field; in >> field;) {
        const size_t equal = field.find('=');
        if (equal == std::string::npos) {
            continue;
        }
        const std::string name = field.substr(0, equal);
        const std::string value = field.substr(equal + 1);
        if (name == "offset") {
            offset = std::atoi(value.c_str());
            continue;
        }
        const Sid sid = MStyle::styleIdx(String::fromStdString(name));
        if (sid != Sid::NOSTYLE) {
            values.emplace(sid, pageValueOf(sid, value));
        }
    }
    for (Excerpt* excerpt : score->masterScore()->excerpts()) {
        if (Score* part = excerpt->excerptScore()) {
            part->undoChangeStyleValues(values);
            part->undoChangePageNumberOffset(offset);
        }
    }
}

//! Item L10k: what was done in Page settings (levestyle.h), in the command open
void pageApply(Score* score, const std::string& args)
{
    for (size_t from = 0; from <= args.size();) {
        const size_t to = std::min(args.find(NEXT, from), args.size());
        const std::string one = args.substr(from, to - from);
        from = to + 1;
        if (one.empty()) {
            continue;
        }
        const std::string rest = one.size() > 2 ? one.substr(2) : std::string();
        if (one[0] == 'S') {
            //! PageSettings::setStyleValue (NotationStyle::setStyleValue)
            std::istringstream in(rest);
            std::string name;
            std::string value;
            in >> name >> value;
            const Sid sid = MStyle::styleIdx(String::fromStdString(name));
            if (sid != Sid::NOSTYLE && !value.empty()) {
                setValue(score, sid, pageValueOf(sid, value));
            }
        } else if (one[0] == 'O') {
            //! PageSettings::pageOffsetChanged
            score->undoChangePageNumberOffset(std::atoi(rest.c_str()));
        } else if (one[0] == 'R') {
            //! PageSettings::on_resetPageStyleButton_clicked (NotationStyle::resetStyleValues)
            score->undoChangePageNumberOffset(0);
            for (const Sid sid : pageStyles()) {
                score->resetStyleValue(sid);
            }
        } else if (one[0] == 'P') {
            pageToParts(score, rest);
        }
    }
}

//! Item L10k: Page settings, as the Style dialog: its preview in a command left open (PageSettings::showEvent:
//! prepareChanges "Edit page settings"), each call going on from the one before; Cancel takes it back (rollbackChanges)
//! and OK keeps it (commitChanges), with what its args change besides
bool pageDo(Score* score, const std::string& code, const std::string& args, std::string& dialog)
{
    if (args.empty()) {
        leve::stylePreviewEnd(score);
        if (code == PAGE_SETTINGS) {
            dialog = code;
        }
        return true;
    }
    if (s_previewed != score || !score->undoStack()->hasActiveCommand()) {
        leve::stylePreviewEnd(score);
        score->startCmd(TranslatableString("undoableAction", "Edit page settings"));
        s_previewed = score;
    }
    pageApply(score, args);
    if (code == PAGE_SETTINGS) {
        s_previewed = nullptr;
        score->endCmd();
    } else {
        score->update();
    }
    return true;
}
}

bool leve::styleAction(const std::string& code)
{
    return code == EDIT_STYLE || code == LOAD_STYLE || code == STYLE_PREVIEW || code == PAGE_SETTINGS || code == PAGE_PREVIEW;
}

void leve::stylePreviewEnd(Score* score)
{
    if (s_previewed && s_previewed == score && score->undoStack()->hasActiveCommand()) {
        score->endCmd(true);
    }
    s_previewed = nullptr;
}

bool leve::styleDo(Score* score, const std::string& code, const std::string& args, std::string& dialog, std::string& error)
{
    if (code == PAGE_SETTINGS || code == PAGE_PREVIEW) {
        return pageDo(score, code, args, dialog);
    }
    if (code == STYLE_PREVIEW) {
        if (args.empty()) {
            stylePreviewEnd(score);
            return true;
        }
        if (s_previewed != score || !score->undoStack()->hasActiveCommand()) {
            //! EditStyle::showEvent: prepareChanges
            score->startCmd(TranslatableString("undoableAction", "Edit style"));
            s_previewed = score;
        }
        apply(score, args);
        score->update();
        return true;
    }
    if (code == EDIT_STYLE && !args.empty() && s_previewed == score && score->undoStack()->hasActiveCommand()) {
        // The dialog's OK keeps the preview's own command, as EditStyle::accept: taken back and done again, an element the
        // preview made (a system divider) would keep the size it had before. (What is already so stays.)
        s_previewed = nullptr;
        apply(score, args);
        score->endCmd();
        return true;
    }
    stylePreviewEnd(score);
    if (code == EDIT_STYLE) {
        if (args.empty()) {
            dialog = code;
            return true;
        }
        score->startCmd(TranslatableString("undoableAction", "Edit style"));
        apply(score, args);
        score->endCmd();
        return true;
    }
    //! NotationActionController::loadStyle
    muse::io::Buffer buffer(reinterpret_cast<const uint8_t*>(args.data()), args.size());
    if (!openText(buffer) || !MStyle::isValid(&buffer)) {
        error = NOT_LOADED;
        return false;
    }
    buffer.close();
    score->startCmd(TranslatableString("undoableAction", "Load style"));
    const bool loaded = score->loadStyle(buffer);
    score->endCmd();
    return loaded;
}

std::string leve::styleJson(const Score* score)
{
    std::string json = "{\"style\": " + jsonText(fileText(score->style())) + ", \"defaults\": " + jsonText(fileText(DefaultStyle::defaultStyle()))
                       + ", \"part\": " + (score->isMaster() ? "false" : "true") + ", \"fonts\": [";
    const char* comma = "";
    for (const IEngravingFontPtr& font : fonts()->fonts()) {
        json += comma + ("[" + jsonText(font->name())) + ", " + jsonText(font->family()) + "]";
        comma = ", ";
    }
    json += "], \"tags\": [";
    comma = "";
    const auto tags = [&](const Score* of) {
        for (const auto& [name, value] : of->metaTags()) {
            json += comma + ("[" + jsonText(name.toStdString())) + ", " + jsonText(value.toStdString()) + "]";
            comma = ", ";
        }
    };
    if (!score->isMaster()) {
        tags(score->masterScore());
    }
    tags(score);
    return json + "]}";
}

std::string leve::styleFileJson(Score* score)
{
    return jsonText(fileText(score->style()));
}

std::string leve::pageSettingsJson(const Score* score)
{
    //! PageSettings::updateValues: the page styles, the staff space, and the page number offset
    std::string json = "{\"values\": {";
    const char* comma = "";
    for (const Sid sid : pageStyles()) {
        const PropertyValue value = score->style().value(sid);
        json += comma + jsonText(MStyle::valueName(sid)) + ": "
                + (value.type() == P_TYPE::BOOL ? std::string(value.toBool() ? "true" : "false")
                   : String::number(value.toDouble(), 12).toStdString());
        comma = ", ";
    }
    return json + "}, \"offset\": " + std::to_string(score->pageNumberOffset()) + ", \"dpi\": " + String::number(DPI).toStdString()
           + ", \"inch\": " + String::number(INCH).toStdString() + "}";
}
