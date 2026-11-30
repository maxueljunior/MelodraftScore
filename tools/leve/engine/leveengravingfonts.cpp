/*
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * The fallback music font's symbol codes without the font (item L2m): see leveengravingfonts.h.
 */
#include "leveengravingfonts.h"

#include <cstdio>
#include <cstdlib>
#include <functional>
#include <map>
#include <string>
#include <unordered_map>
#include <vector>

#include "global/io/file.h"
#include "global/stringutils.h"
#include "global/types/bytearray.h"

#include "draw/fontmetrics.h"
#include "draw/types/font.h"

#include "engraving/iengravingfont.h"
#include "engraving/infrastructure/smufl.h"
#include "engraving/internal/engravingfont.h"
#include "engraving/types/symnames.h"

using namespace mu::engraving;

namespace mu::engraving {
//! EngravingFont lets a class of this name read its symbols (friend class SymbolFonts), a class MuseScore 4.7.6 no
//! longer has. Here it reads, for the table, each symbol's code and whether it is valid, as the font loaded them.
class SymbolFonts
{
public:
    static size_t count(const EngravingFont& font) { return font.m_symbols.size(); }
    static char32_t code(const EngravingFont& font, SymId id) { return font.sym(id).code; }
    static bool isValid(const EngravingFont& font, SymId id) { return font.sym(id).isValid(); }
};
}

namespace leve {
//! The table's file, next to the font it is made from.
static const char* const SYM_CODES_PATH = ":/fonts/bravura/symcodes.txt";
//! As many symbols as each music font has (EngravingFont::m_symbols, Smufl::s_symIdCodes).
static const size_t SYMBOLS = static_cast<size_t>(SymId::lastSym) + 1;

//! The fallback font's symbols as it loaded them (EngravingFont::ensureLoad): each one's code (Sym::code) and whether
//! it is valid (Sym::isValid), and the first symbol with each code (EngravingFont::fromCode).
struct SymCodes {
    std::vector<char32_t> codes;
    std::vector<bool> valid;
    std::unordered_map<char32_t, SymId> byCode;
};

//! The table's text: a first line "symbols <count>", then one line for each symbol that the font loaded otherwise
//! than SMuFL's list says (glyphnames.json, which Smufl::init reads at start: the code there, valid when it has one):
//! "<symbol's number> <code in hexadecimal> <valid: 1 or 0> <symbol's name>". Null when it is not such a text, or is
//! for another count of symbols (another build of MuseScore): then the font answers itself.
static std::unique_ptr<SymCodes> readSymCodes(const muse::ByteArray& data)
{
    std::unique_ptr<SymCodes> table = std::make_unique<SymCodes>();
    table->codes.resize(SYMBOLS);
    table->valid.resize(SYMBOLS);
    for (size_t i = 0; i < SYMBOLS; ++i) {
        table->codes[i] = Smufl::smuflCode(static_cast<SymId>(i));
        table->valid[i] = table->codes[i] != 0;
    }

    const std::string text(reinterpret_cast<const char*>(data.constData()), data.size());
    bool counted = false;
    size_t at = 0;
    while (at < text.size()) {
        size_t end = text.find('\n', at);
        if (end == std::string::npos) {
            end = text.size();
        }
        std::string line = text.substr(at, end - at);
        at = end + 1;
        if (!line.empty() && line.back() == '\r') {
            line.pop_back();
        }
        if (line.empty() || line[0] == '#') {
            continue;
        }
        if (!counted) {
            if (line != "symbols " + std::to_string(SYMBOLS)) {
                return nullptr;
            }
            counted = true;
            continue;
        }
        const char* p = line.c_str();
        char* next = nullptr;
        const unsigned long id = std::strtoul(p, &next, 10);
        if (next == p || id >= SYMBOLS) {
            return nullptr;
        }
        p = next;
        const unsigned long code = std::strtoul(p, &next, 16);
        if (next == p) {
            return nullptr;
        }
        p = next;
        const unsigned long valid = std::strtoul(p, &next, 10);
        if (next == p || valid > 1) {
            return nullptr;
        }
        table->codes[id] = static_cast<char32_t>(code);
        table->valid[id] = valid == 1;
    }
    if (!counted) {
        return nullptr;
    }

    for (size_t i = 0; i < SYMBOLS; ++i) {
        table->byCode.emplace(table->codes[i], static_cast<SymId>(i)); // the first one stays
    }
    return table;
}

//! The fallback font the provider hands out: symCode, fromCode and toString from the table, as EngravingFont answers
//! them; everything else from the font itself, opened when first asked.
class LeveFallbackFont : public IEngravingFont
{
public:
    explicit LeveFallbackFont(const LeveEngravingFontsProvider* provider)
        : m_provider(provider) {}

    //! The table, read the first time it is needed; null when there is none (the font answers itself then).
    const SymCodes* table() const
    {
        if (!m_read) {
            m_read = true;
            muse::io::File file(SYM_CODES_PATH);
            if (file.open(muse::io::IODevice::ReadOnly)) {
                m_table = readSymCodes(file.readAll());
            }
        }
        return m_table.get();
    }

    //! EngravingFont::symCode
    char32_t symCode(SymId id) const override
    {
        const SymCodes* t = table();
        if (!t) {
            return font()->symCode(id);
        }
        const size_t i = static_cast<size_t>(id);
        return t->valid.at(i) ? t->codes.at(i) : Smufl::smuflCode(id);
    }

    //! EngravingFont::fromCode
    SymId fromCode(char32_t code) const override
    {
        const SymCodes* t = table();
        if (!t) {
            return font()->fromCode(code);
        }
        auto it = t->byCode.find(code);
        return it == t->byCode.end() ? static_cast<SymId>(0) : it->second;
    }

    //! EngravingFont::toString
    muse::String toString(SymId id) const override
    {
        return muse::String::fromUcs4(symCode(id));
    }

    const std::string& name() const override { return font()->name(); }
    const std::string& family() const override { return font()->family(); }
    bool isValid(SymId id) const override { return font()->isValid(id); }
    std::unordered_map<Sid, PropertyValue> engravingDefaults() const override { return font()->engravingDefaults(); }

    double width(SymId id, double mag) const override { return font()->width(id, mag); }
    double width(const SymIdList& ids, double mag) const override { return font()->width(ids, mag); }
    double height(SymId id, double mag) const override { return font()->height(id, mag); }
    double advance(SymId id, double mag) const override { return font()->advance(id, mag); }

    RectF bbox(SymId id, double mag) const override { return font()->bbox(id, mag); }
    RectF bbox(SymId id, const SizeF& mag) const override { return font()->bbox(id, mag); }
    RectF bbox(const SymIdList& ids, double mag) const override { return font()->bbox(ids, mag); }
    RectF bbox(const SymIdList& ids, const SizeF& mag) const override { return font()->bbox(ids, mag); }
    Shape shape(const SymIdList& ids, double mag) const override { return font()->shape(ids, mag); }
    Shape shape(const SymIdList& ids, const SizeF& mag) const override { return font()->shape(ids, mag); }
    Shape shapeWithCutouts(SymId id, double mag) override { return font()->shapeWithCutouts(id, mag); }
    Shape shapeWithCutouts(SymId id, const SizeF& mag) override { return font()->shapeWithCutouts(id, mag); }

    PointF smuflAnchor(SymId symId, SmuflAnchorId anchorId, double mag) const override
    {
        return font()->smuflAnchor(symId, anchorId, mag);
    }

    void draw(SymId id, muse::draw::Painter* p, double mag, const PointF& pos, const double angle = 0) const override
    {
        font()->draw(id, p, mag, pos, angle);
    }

    void draw(SymId id, muse::draw::Painter* p, const SizeF& mag, const PointF& pos, const double angle = 0) const override
    {
        font()->draw(id, p, mag, pos, angle);
    }

    void draw(const SymIdList& ids, muse::draw::Painter* p, double mag, const PointF& pos, const double angle = 0) const override
    {
        font()->draw(ids, p, mag, pos, angle);
    }

    void draw(const SymIdList& ids, muse::draw::Painter* p, const SizeF& mag, const PointF& pos,
              const double angle = 0) const override
    {
        font()->draw(ids, p, mag, pos, angle);
    }

private:
    IEngravingFontPtr font() const { return m_provider->openedFallbackFont(); }

    const LeveEngravingFontsProvider* m_provider = nullptr;
    mutable bool m_read = false;
    mutable std::unique_ptr<SymCodes> m_table;
};

//! Item L3q2: a music font while leve_wanted_files reads a score a first time without its files: it opens nothing. As
//! EngravingFont, a symbol it has not got (by the table, LeveEngravingFontsProvider::lacks) goes to the fallback font;
//! the others measure nothing (the reading only has to go on: what it measures is thrown away with the score). The
//! fallback font's own has every symbol.
class LeveProbeFont : public IEngravingFont
{
public:
    LeveProbeFont(const LeveEngravingFontsProvider* provider, const std::string& name, const std::string& family,
                  const std::string& lowerName)
        : m_provider(provider), m_name(name), m_family(family), m_lowerName(lowerName) {}

    const std::string& name() const override { return m_name; }
    const std::string& family() const override { return m_family; }
    std::unordered_map<Sid, PropertyValue> engravingDefaults() const override { return {}; }

    bool isValid(SymId id) const override { return !lacks(id); }
    char32_t symCode(SymId id) const override { return lacks(id) ? fallback()->symCode(id) : Smufl::smuflCode(id); }
    SymId fromCode(char32_t code) const override { return fallback()->fromCode(code); }
    muse::String toString(SymId id) const override { return muse::String::fromUcs4(symCode(id)); }

    RectF bbox(SymId id, double mag) const override { return bbox(id, SizeF(mag, mag)); }
    RectF bbox(SymId id, const SizeF& mag) const override { return lacks(id) ? fallback()->bbox(id, mag) : RectF(); }
    RectF bbox(const SymIdList& ids, double mag) const override { return bbox(ids, SizeF(mag, mag)); }
    RectF bbox(const SymIdList& ids, const SizeF& mag) const override
    {
        RectF r;
        PointF pos;
        for (SymId id : ids) {
            r.unite(bbox(id, mag).translated(pos));
            pos.rx() += advance(id, mag.width());
        }
        return r;
    }
    Shape shape(const SymIdList& ids, double mag) const override { return shape(ids, SizeF(mag, mag)); }
    Shape shape(const SymIdList& ids, const SizeF& mag) const override
    {
        Shape sh;
        PointF pos;
        for (SymId id : ids) {
            sh.add(Shape(bbox(id, mag)).translate(pos));
            pos.rx() += advance(id, mag.width());
        }
        return sh;
    }
    Shape shapeWithCutouts(SymId id, double mag) override { return shapeWithCutouts(id, SizeF(mag, mag)); }
    Shape shapeWithCutouts(SymId id, const SizeF& mag) override
    {
        return lacks(id) ? fallback()->shapeWithCutouts(id, mag) : Shape(RectF());
    }

    double width(SymId id, double mag) const override { return bbox(id, mag).width(); }
    double width(const SymIdList& ids, double mag) const override { return bbox(ids, mag).width(); }
    double height(SymId id, double mag) const override { return bbox(id, mag).height(); }
    double advance(SymId id, double mag) const override { return lacks(id) ? fallback()->advance(id, mag) : 0.0; }

    PointF smuflAnchor(SymId symId, SmuflAnchorId anchorId, double mag) const override
    {
        return lacks(symId) ? fallback()->smuflAnchor(symId, anchorId, mag) : PointF();
    }

    //! (the reading draws nothing)
    void draw(SymId, muse::draw::Painter*, double, const PointF&, const double = 0) const override {}
    void draw(SymId, muse::draw::Painter*, const SizeF&, const PointF&, const double = 0) const override {}
    void draw(const SymIdList&, muse::draw::Painter*, double, const PointF&, const double = 0) const override {}
    void draw(const SymIdList&, muse::draw::Painter*, const SizeF&, const PointF&, const double = 0) const override {}

private:
    bool lacks(SymId id) const { return m_provider->lacks(m_lowerName, id); }
    IEngravingFontPtr fallback() const { return m_provider->fallbackFont(); }

    const LeveEngravingFontsProvider* m_provider = nullptr;
    std::string m_name;
    std::string m_family;
    std::string m_lowerName;
};

LeveEngravingFontsProvider::LeveEngravingFontsProvider()
    : EngravingFontsProvider(nullptr), m_fallbackFont(std::make_shared<LeveFallbackFont>(this))
{
}

IEngravingFontPtr LeveEngravingFontsProvider::fallbackFont() const
{
    return m_fallbackFont;
}

IEngravingFontPtr LeveEngravingFontsProvider::openedFallbackFont() const
{
    if (IEngravingFontPtr font = probeFont(m_fallbackName)) {
        return font;
    }
    return EngravingFontsProvider::fallbackFont();
}

void LeveEngravingFontsProvider::addInternalFont(const std::string& name, const std::string& family, const muse::io::path_t& filePath)
{
    m_internal[muse::strings::toLower(name)] = { name, family, filePath.toStdString() };
    EngravingFontsProvider::addInternalFont(name, family, filePath);
}

void LeveEngravingFontsProvider::setFallbackFont(const std::string& name)
{
    m_fallbackName = name;
    EngravingFontsProvider::setFallbackFont(name);
}

IEngravingFontPtr LeveEngravingFontsProvider::fontByName(const std::string& name) const
{
    if (IEngravingFontPtr font = probeFont(name)) {
        return font;
    }
    return EngravingFontsProvider::fontByName(name);
}

bool LeveEngravingFontsProvider::isFallbackFont(const IEngravingFont* f) const
{
    auto it = m_probeFonts.find(muse::strings::toLower(m_fallbackName));
    return (it != m_probeFonts.end() && it->second.get() == f) || EngravingFontsProvider::isFallbackFont(f);
}

void LeveEngravingFontsProvider::startProbe(std::function<bool(const std::string&)> ready)
{
    m_probeReady = std::move(ready);
    m_probeFonts.clear();
    m_probeMissed.clear();
}

std::set<std::string> LeveEngravingFontsProvider::stopProbe()
{
    m_probeReady = nullptr;
    m_probeFonts.clear();
    std::set<std::string> missed;
    missed.swap(m_probeMissed);
    return missed;
}

IEngravingFontPtr LeveEngravingFontsProvider::probeFont(const std::string& name) const
{
    if (!m_probeReady) {
        return nullptr;
    }
    //! A name it has not got is the fallback font (EngravingFontsProvider::fontByName)
    std::string key = muse::strings::toLower(name);
    auto it = m_internal.find(key);
    if (it == m_internal.end()) {
        key = muse::strings::toLower(m_fallbackName);
        it = m_internal.find(key);
        if (it == m_internal.end()) {
            return nullptr;
        }
    }
    auto made = m_probeFonts.find(key);
    if (made != m_probeFonts.end()) {
        return made->second;
    }
    //! The files EngravingFont::ensureLoad reads (EngravingFontsProvider::addInternalFont)
    const std::string metadata = muse::io::dirpath(muse::io::path_t(it->second.path)).toStdString() + "/metadata.json";
    if (m_probeReady(it->second.path) && m_probeReady(metadata)) {
        return nullptr;
    }
    m_probeMissed.insert(it->second.path);
    m_probeMissed.insert(metadata);
    std::shared_ptr<LeveProbeFont> font = std::make_shared<LeveProbeFont>(this, it->second.name, it->second.family, key);
    m_probeFonts[key] = font;
    return font;
}

bool LeveEngravingFontsProvider::writeSymCodes(const std::string& path) const
{
    //! EngravingFontsProvider::fallbackFont hands out one of its EngravingFont objects (doFallbackFont)
    std::shared_ptr<EngravingFont> font = std::static_pointer_cast<EngravingFont>(openedFallbackFont());
    if (!font || SymbolFonts::count(*font) != SYMBOLS) {
        return false;
    }
    std::string text = "symbols " + std::to_string(SYMBOLS) + "\n";
    text += "# " + font->name() + "'s symbols that it loads otherwise than SMuFL's glyphnames.json says (item L2m: tools/leve/sym-codes.mjs)\n";
    text += "# symbol's number, code (hexadecimal), valid (1 or 0), symbol's name\n";
    for (size_t i = 0; i < SYMBOLS; ++i) {
        const SymId id = static_cast<SymId>(i);
        const char32_t code = SymbolFonts::code(*font, id);
        const bool valid = SymbolFonts::isValid(*font, id);
        const char32_t listed = Smufl::smuflCode(id);
        if (code != listed || valid != (listed != 0)) {
            char line[200];
            std::snprintf(line, sizeof(line), "%zu %X %d %s\n", i, static_cast<unsigned>(code), valid ? 1 : 0,
                          SymNames::nameForSymId(id).ascii());
            text += line;
        }
    }
    std::FILE* out = std::fopen(path.c_str(), "wb");
    if (!out) {
        return false;
    }
    const bool written = std::fwrite(text.data(), 1, text.size(), out) == text.size();
    return std::fclose(out) == 0 && written;
}

std::string LeveEngravingFontsProvider::checkSymCodes() const
{
    const SymCodes* table = m_fallbackFont->table();
    if (!table) {
        return "{\"table\": false}";
    }
    size_t lines = 0;
    for (size_t i = 0; i < SYMBOLS; ++i) {
        const char32_t listed = Smufl::smuflCode(static_cast<SymId>(i));
        lines += table->codes[i] != listed || table->valid[i] != (listed != 0);
    }

    IEngravingFontPtr font = openedFallbackFont();
    size_t symbolsDiffering = 0;
    for (size_t i = 0; i < SYMBOLS; ++i) {
        const SymId id = static_cast<SymId>(i);
        if (m_fallbackFont->symCode(id) != font->symCode(id) || m_fallbackFont->toString(id) != font->toString(id)) {
            ++symbolsDiffering;
        }
    }
    //! Every Unicode code, and a few beyond it
    size_t codes = 0;
    size_t codesDiffering = 0;
    auto checkCode = [&](char32_t code) {
        ++codes;
        codesDiffering += m_fallbackFont->fromCode(code) != font->fromCode(code);
    };
    for (char32_t code = 0; code <= 0x10FFFF; ++code) {
        checkCode(code);
    }
    for (char32_t code : { char32_t(0x110000), char32_t(0x7FFFFFFF), char32_t(0xFFFFFFFF) }) {
        checkCode(code);
    }
    return "{\"table\": true, \"lines\": " + std::to_string(lines) + ", \"symbols\": " + std::to_string(SYMBOLS)
           + ", \"symbolsDiffering\": " + std::to_string(symbolsDiffering) + ", \"codes\": " + std::to_string(codes)
           + ", \"codesDiffering\": " + std::to_string(codesDiffering) + "}";
}

//! Item L2o: the table of the symbols each music font has not got, next to the fonts.
static const char* const FALLBACK_SYMS_PATH = ":/fonts/fallbacksyms.txt";

//! The table's text: a first line "symbols <count>", then one line for each music font but the fallback one:
//! "<font's name in lower case>: <the numbers of the symbols it has not got, single or as from-to ranges>".
//! Empty when it is not such a text, or is for another count of symbols (another build of MuseScore).
static std::map<std::string, std::vector<bool> > readFallbackSyms(const muse::ByteArray& data)
{
    std::map<std::string, std::vector<bool> > fonts;
    const std::string text(reinterpret_cast<const char*>(data.constData()), data.size());
    bool counted = false;
    size_t at = 0;
    while (at < text.size()) {
        size_t end = text.find('\n', at);
        if (end == std::string::npos) {
            end = text.size();
        }
        std::string line = text.substr(at, end - at);
        at = end + 1;
        if (!line.empty() && line.back() == '\r') {
            line.pop_back();
        }
        if (line.empty() || line[0] == '#') {
            continue;
        }
        if (!counted) {
            if (line != "symbols " + std::to_string(SYMBOLS)) {
                return {};
            }
            counted = true;
            continue;
        }
        const size_t colon = line.find(':');
        if (colon == std::string::npos || colon == 0) {
            return {};
        }
        std::vector<bool>& lacking = fonts[line.substr(0, colon)];
        lacking.assign(SYMBOLS, false);
        const char* p = line.c_str() + colon + 1;
        while (*p) {
            if (*p == ' ') {
                ++p;
                continue;
            }
            char* next = nullptr;
            const unsigned long from = std::strtoul(p, &next, 10);
            if (next == p) {
                return {};
            }
            p = next;
            unsigned long to = from;
            if (*p == '-') {
                ++p;
                to = std::strtoul(p, &next, 10);
                if (next == p) {
                    return {};
                }
                p = next;
            }
            if (to < from || to >= SYMBOLS) {
                return {};
            }
            for (unsigned long id = from; id <= to; ++id) {
                lacking[id] = true;
            }
        }
    }
    return fonts;
}

//! Item L2p: whether a music text font has not got a symbol's code, as a text asks it (TextBase::createBlocks: the
//! fallback font's code, a space for SymId::space; TextFragment::font: the family as MusicSymbolText, without font
//! merging), which opens the font.
static bool textFontLacks(const IEngravingFontPtr& fallback, const std::string& family, SymId id)
{
    const char32_t code = id == SymId::space ? U' ' : fallback->symCode(id);
    muse::draw::Font font(muse::String::fromStdString(family), muse::draw::Font::Type::MusicSymbolText);
    font.setNoFontMerging(true);
    return !muse::draw::FontMetrics(font).inFont(code);
}

//! One line of the table: the font's name and the numbers of the symbols it has not got, as from-to ranges.
static std::string lackingLine(const std::string& name, const std::function<bool(SymId)>& lacking)
{
    std::string line = name + ":";
    size_t id = 0;
    while (id < SYMBOLS) {
        if (!lacking(static_cast<SymId>(id))) {
            ++id;
            continue;
        }
        size_t to = id;
        while (to + 1 < SYMBOLS && lacking(static_cast<SymId>(to + 1))) {
            ++to;
        }
        line += " " + std::to_string(id) + (to > id ? "-" + std::to_string(to) : std::string());
        id = to + 1;
    }
    return line + "\n";
}

bool LeveEngravingFontsProvider::writeFallbackSyms(const std::string& path) const
{
    std::string text = "symbols " + std::to_string(SYMBOLS) + "\n";
    text += "# The symbols each music font has not got (Sym::isValid), which it measures and draws with the fallback font, "
            "Bravura (item L2o: tools/leve/sym-codes.mjs)\n";
    text += "# And the symbols whose codes each music text font has not got, which a text draws with Bravura Text (item L2p)\n";
    text += "# font's name: symbol's number, or from-to\n";
    for (const IEngravingFontPtr& listed : fonts()) {
        if (isFallbackFont(listed.get())) {
            continue;
        }
        const IEngravingFontPtr font = fontByName(listed->name()); // opened
        if (!font) {
            return false;
        }
        text += lackingLine(muse::strings::toLower(font->name()), [&font](SymId id) { return !font->isValid(id); });
    }
    const IEngravingFontPtr fallback = fallbackFont();
    for (const std::string& family : m_musicTextFonts) {
        text += lackingLine(muse::strings::toLower(family), [&](SymId id) { return textFontLacks(fallback, family, id); });
    }
    std::FILE* out = std::fopen(path.c_str(), "wb");
    if (!out) {
        return false;
    }
    const bool written = std::fwrite(text.data(), 1, text.size(), out) == text.size();
    return std::fclose(out) == 0 && written;
}

std::string LeveEngravingFontsProvider::checkFallbackSyms() const
{
    muse::io::File file(FALLBACK_SYMS_PATH);
    if (!file.open(muse::io::IODevice::ReadOnly)) {
        return "{\"table\": false}";
    }
    const std::map<std::string, std::vector<bool> > table = readFallbackSyms(file.readAll());
    if (table.empty()) {
        return "{\"table\": false}";
    }
    size_t fontsChecked = 0;
    size_t fontsMissing = 0;
    size_t lacking = 0;
    size_t differing = 0;
    for (const IEngravingFontPtr& listed : fonts()) {
        if (isFallbackFont(listed.get())) {
            continue;
        }
        const IEngravingFontPtr font = fontByName(listed->name());
        auto it = table.find(muse::strings::toLower(font->name()));
        if (it == table.end()) {
            ++fontsMissing;
            continue;
        }
        ++fontsChecked;
        for (size_t i = 0; i < SYMBOLS; ++i) {
            const SymId id = static_cast<SymId>(i);
            const bool inTable = it->second[i];
            lacking += inTable;
            differing += inTable != !font->isValid(id) || inTable != lacks(it->first, id);
        }
    }
    //! Item L2p: the music text fonts, each code as a text asks it
    const IEngravingFontPtr fallback = fallbackFont();
    for (const std::string& family : m_musicTextFonts) {
        auto it = table.find(muse::strings::toLower(family));
        if (it == table.end()) {
            ++fontsMissing;
            continue;
        }
        ++fontsChecked;
        for (size_t i = 0; i < SYMBOLS; ++i) {
            const SymId id = static_cast<SymId>(i);
            const bool inTable = it->second[i];
            lacking += inTable;
            differing += inTable != textFontLacks(fallback, family, id) || inTable != lacks(it->first, id);
        }
    }
    return "{\"table\": true, \"fonts\": " + std::to_string(fontsChecked) + ", \"fontsMissing\": " + std::to_string(fontsMissing)
           + ", \"fontsInTable\": " + std::to_string(table.size()) + ", \"symbols\": " + std::to_string(SYMBOLS)
           + ", \"lacking\": " + std::to_string(lacking) + ", \"differing\": " + std::to_string(differing) + "}";
}

bool LeveEngravingFontsProvider::lacks(const std::string& fontName, SymId id) const
{
    if (!m_fallbackSymsRead) {
        m_fallbackSymsRead = true;
        muse::io::File file(FALLBACK_SYMS_PATH);
        if (file.open(muse::io::IODevice::ReadOnly)) {
            m_fallbackSyms = readFallbackSyms(file.readAll());
        }
    }
    auto it = m_fallbackSyms.find(fontName);
    const size_t i = static_cast<size_t>(id);
    return it != m_fallbackSyms.end() && i < it->second.size() && it->second[i];
}
}
