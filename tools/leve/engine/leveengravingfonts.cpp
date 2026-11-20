/*
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * The fallback music font's symbol codes without the font (item L2m): see leveengravingfonts.h.
 */
#include "leveengravingfonts.h"

#include <cstdio>
#include <cstdlib>
#include <string>
#include <unordered_map>
#include <vector>

#include "global/io/file.h"
#include "global/types/bytearray.h"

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
    return EngravingFontsProvider::fallbackFont();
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
}
