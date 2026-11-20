/*
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * The fallback music font's symbol codes without the font (item L2m).
 *
 * A <sym> in a text asks the fallback music font (Bravura) for the symbol's code when the text is laid out
 * (TextBase::createBlocks), and the code back for the symbol's name when the text is written (TextBlock::text); the
 * MusicXML import asks it for every symbol's code (text2syms), and the MEI import for the symbol of a code. For those
 * answers alone the page downloaded Bravura (382 KB with Brotli) for almost every score. Here they come from a table
 * made from Bravura itself, opened by this same engine, when the engine is built (tools/leve/sym-codes.mjs, which
 * tools/leve/setup.sh runs after each build and which checks every symbol and every code against the font).
 * Measuring or drawing a symbol still opens the font, as before.
 *
 * Item L2o: a second table, made in the same way from every other music font, says which symbols each one has not got
 * (res/fonts/fallbacksyms.txt): what measuring or drawing a symbol asks the fallback font for (EngravingFont's
 * useFallbackFont, and TextFragment::resolveFallback for a text's character). leve_wanted_files reads it to guess,
 * before a score opens, that its layout will open Bravura.
 *
 * Item L2p: the same table says, for each music text font (Leland Text and the others, but Bravura Text), which
 * symbols' codes it has not got: a <sym> in a text laid out at the symbol size (not a dynamic) is that code in the
 * style's music text font, and one it has not got opens the fallback text font, Bravura Text (1.2 MB;
 * TextFragment::resolveFallback). Leland Text, the default, has 127 characters: not the segno nor the coda.
 */
#pragma once

#include <map>
#include <memory>
#include <string>
#include <vector>

#include "engraving/internal/engravingfontsprovider.h"

namespace leve {
class LeveFallbackFont;

//! MuseScore's EngravingFontsProvider, but the fallback font it hands out answers symCode, fromCode and toString from
//! the table (res/fonts/bravura/symcodes.txt) and opens the font only for anything else. The engine sets Bravura as
//! the fallback font once, at start (main.cpp, initFonts), and never changes it.
class LeveEngravingFontsProvider : public mu::engraving::EngravingFontsProvider
{
public:
    LeveEngravingFontsProvider();

    mu::engraving::IEngravingFontPtr fallbackFont() const override;

    //! Writes the table from the fallback font itself, which it opens. False when it could not.
    bool writeSymCodes(const std::string& path) const;
    //! What the table answers against what the font answers, for every symbol and every code: JSON.
    std::string checkSymCodes() const;

    //! Item L2o: writes the table of the symbols each music font but the fallback one has not got, from the fonts
    //! themselves, which it opens. False when it could not.
    bool writeFallbackSyms(const std::string& path) const;
    //! What that table answers against what each font answers (EngravingFont::isValid), for every symbol: JSON.
    std::string checkFallbackSyms() const;
    //! Whether the music font of this name (in lower case) has not got the symbol, by the table alone: it opens no
    //! font. False for the fallback font, for a name the table has not got, and when there is no table. Item L2p: for
    //! a music text font's family (in lower case, "leland text"), whether it has not got the symbol's code.
    bool lacks(const std::string& fontName, mu::engraving::SymId id) const;
    //! Item L2p: the music text fonts the table is written for, by family (initFonts), the fallback one left out.
    void setMusicTextFonts(const std::vector<std::string>& families) { m_musicTextFonts = families; }

private:
    friend class LeveFallbackFont;
    //! The fallback font itself, opened (EngravingFontsProvider::fallbackFont).
    mu::engraving::IEngravingFontPtr openedFallbackFont() const;

    std::shared_ptr<LeveFallbackFont> m_fallbackFont;
    //! Item L2o: the table of the symbols each font has not got, by font name, read when first asked; empty when
    //! there is none.
    mutable bool m_fallbackSymsRead = false;
    mutable std::map<std::string, std::vector<bool> > m_fallbackSyms;
    std::vector<std::string> m_musicTextFonts;
};
}
