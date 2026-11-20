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
 */
#pragma once

#include <memory>
#include <string>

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

private:
    friend class LeveFallbackFont;
    //! The fallback font itself, opened (EngravingFontsProvider::fallbackFont).
    mu::engraving::IEngravingFontPtr openedFallbackFont() const;

    std::shared_ptr<LeveFallbackFont> m_fallbackFont;
};
}
