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

#include <functional>
#include <map>
#include <memory>
#include <set>
#include <string>
#include <vector>

#include "engraving/internal/engravingfontsprovider.h"

namespace leve {
class LeveFallbackFont;
class LeveProbeFont;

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

    //! Item L3q2: while leve_wanted_files reads a score a first time, a music font whose files (the font and its
    //! metadata.json, by their path as given to addInternalFont) `ready` says the page has not downloaded yet is not
    //! loaded: loading it would wait for each file, one after the other, and a font loaded without its files would stay
    //! so. fontByName and the fallback font hand out in its place a font that opens nothing (LeveProbeFont): the symbols
    //! the table says it has not got go to the fallback font, as EngravingFont sends them, and the others measure
    //! nothing. stopProbe ends it and returns those fonts' files, to be downloaded before the score is read again.
    void startProbe(std::function<bool(const std::string&)> ready);
    std::set<std::string> stopProbe();

    void addInternalFont(const std::string& name, const std::string& family, const muse::io::path_t& filePath) override;
    void setFallbackFont(const std::string& name) override;
    mu::engraving::IEngravingFontPtr fontByName(const std::string& name) const override;
    bool isFallbackFont(const mu::engraving::IEngravingFont* f) const override;

private:
    friend class LeveFallbackFont;
    friend class LeveProbeFont;
    //! The fallback font itself, opened (EngravingFontsProvider::fallbackFont); while probing, without its files, the
    //! font that opens nothing in its place.
    mu::engraving::IEngravingFontPtr openedFallbackFont() const;
    //! Item L3q2: while probing, the font that opens nothing in place of the music font `name` (any case; a name it has
    //! not got is the fallback font, as EngravingFontsProvider::fontByName), when its files are not downloaded yet; null
    //! otherwise.
    mu::engraving::IEngravingFontPtr probeFont(const std::string& name) const;

    //! Item L3q2: each music font's name, family and file, by its name in lower case (addInternalFont)
    struct Internal {
        std::string name;
        std::string family;
        std::string path;
    };
    std::map<std::string, Internal> m_internal;
    std::string m_fallbackName;
    std::function<bool(const std::string&)> m_probeReady;
    mutable std::map<std::string, std::shared_ptr<LeveProbeFont> > m_probeFonts;
    mutable std::set<std::string> m_probeMissed;

    std::shared_ptr<LeveFallbackFont> m_fallbackFont;
    //! Item L2o: the table of the symbols each font has not got, by font name, read when first asked; empty when
    //! there is none.
    mutable bool m_fallbackSymsRead = false;
    mutable std::map<std::string, std::vector<bool> > m_fallbackSyms;
    std::vector<std::string> m_musicTextFonts;
};
}
