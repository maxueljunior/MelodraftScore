/*
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * Font measures for the layout, computed the way the desktop app gets them.
 *
 * The desktop app asks Qt (QFontProvider, with QFontMetricsF at 1200 dpi), and on Windows it runs Qt with
 * the FreeType font engine (src/app/configs/qt_win.conf). Where each note, text and system ends up depends
 * on these numbers, so this class repeats Qt's arithmetic step by step, with the same FreeType and
 * HarfBuzz calls: a whole number of pixels for the font size, hinted glyph boxes and advances rounded to
 * whole pixels for text, the outline itself for music symbols.
 * The Qt code followed is named next to each function (Qt 6.10, src/gui/text).
 */
#pragma once

#include <functional>
#include <map>
#include <set>
#include <memory>
#include <string>
#include <unordered_map>
#include <vector>

#include "draw/ifontprovider.h"
#include "draw/internal/ifontsdatabase.h"
#include "global/modularity/ioc.h"
#include "global/types/bytearray.h"

namespace leve {
class LeveFontProvider : public muse::draw::IFontProvider
{
public:
    LeveFontProvider();
    ~LeveFontProvider() override;

    int addSymbolFont(const muse::String& family, const muse::io::path_t& path) override;

    double lineSpacing(const muse::draw::Font& f) const override;
    double xHeight(const muse::draw::Font& f) const override;
    double height(const muse::draw::Font& f) const override;
    double capHeight(const muse::draw::Font& f) const override;
    double ascent(const muse::draw::Font& f) const override;
    double descent(const muse::draw::Font& f) const override;

    bool inFont(const muse::draw::Font& f, char32_t ucs4) const override;

    double horizontalAdvance(const muse::draw::Font& f, const muse::String& string) const override;
    double horizontalAdvance(const muse::draw::Font& f, char32_t ucs4) const override;

    muse::RectF boundingRect(const muse::draw::Font& f, const muse::String& string) const override;
    muse::RectF boundingRect(const muse::draw::Font& f, char32_t ucs4) const override;

    muse::RectF tightBoundingRect(const muse::draw::Font& f, const muse::String& string) const override;

    //! The font file used for a family and style, and whether bold or italic are missing from that file
    //! (so whoever draws the text has to imitate them). The page asks this, to draw with the same file.
    struct Resolved {
        muse::io::path_t path;
        bool bold = false;
        bool italic = false;
        bool substituted = false; // the family does not exist: this is the default font
    };
    Resolved resolve(const muse::String& family, bool bold, bool italic, muse::draw::Font::Type type) const;

    //! Between these two calls, a text font file that was not opened before is not opened: the file is noted
    //! and the font measures nothing. For leve_wanted_files, which reads a score once only to learn the files
    //! its reading opens, and then throws that score away. Music fonts are still opened, because the engine
    //! keeps their measures for good (EngravingFont::ensureLoad). Item L3q2: but not a music font file `musicReady`
    //! says the page has not downloaded yet (a text drawn in the music font, as a dynamic, measures it as a text, and
    //! nothing keeps that while probing): it is noted as a text font is.
    void startProbe(std::function<bool(const std::string&)> musicReady = nullptr);
    std::set<std::string> stopProbe();

    //! The bytes of a font file the engine has read (for good: the file stays for every size), or nullptr when
    //! it has not read it. `path` as the fonts database names it (":/fonts/FreeSerif.ttf"). So the worker keeps
    //! no copy of its own of what is here (item L3n). Item L2f: a font cut to the Latin, Greek and Cyrillic scripts
    //! answers by the copy's path (":/fonts/cut/FreeSerif.ttf") until the engine reads the whole font.
    const muse::ByteArray* fileData(const std::string& path) const;

    //! Item L2f: the file the engine reads, or will read, for the font at `path`: the font itself, or its copy cut to
    //! the Latin, Greek and Cyrillic scripts (tools/leve/text-subsets.mjs) until a text needs the whole font.
    std::string fileToOpen(const std::string& path) const;

    //! Item L2f: the file leve_wanted_files asks for a text in the font at `path`: the whole font when the copy does
    //! not cover a character of the text (item L2t: known before the copy is read, from coverage.txt); else fileToOpen.
    std::string fileFor(const std::string& path, const std::u32string& text) const;

    //! Item L2t: the fonts the last guess (leve_wanted_files) found a text for that their cut copy does not cover. The
    //! engine reads these whole, without their copy, and the guess asks for them and not for the copy.
    const std::set<std::string>& wholeWanted() const { return m_whole; }

    //! Item L2t: where the cut copy of the font at `path` is (":/fonts/cut/FreeSerif.ttf"), or "" when it has none.
    static std::string cutCopy(const std::string& path);

    //! Item L2k2: the table of Segoe UI's kerning (and, item L2k3, of its ink) that the font file at `path` reads with it
    //! (a file of Selawik, which stands for Segoe UI: ":/fonts/selawik/segoe-kerning.txt"), or "" for any other font.
    static std::string kerningFileOf(const std::string& path);

    //! Item L2f: a text a page draws: when its font's file is the cut copy and the text has a character the copy does
    //! not cover, the engine reads the whole font, which the page then draws with.
    void textDrawn(const muse::draw::Font& f, const muse::String& text) const;

    //! Item L2f: measures with the cut copy and with the whole font, and counts what differs (as JSON).
    static std::string checkCut(const std::string& cutPath, const std::string& wholePath);

    //! Item L2d: a piece of a text that the web prototype draws with Qt's font merging (a character the text's font has not
    //! got comes from another font): `length` UTF-16 units from `start`, drawn with the font file `file` ("fonts/dejavu/
    //! DejaVuSans.ttf"), or with the text's own font when empty; `notdef`: no font has its characters, which are drawn as
    //! that font's .notdef glyph. Item L2u3: `rtl`, shaped right to left (an item at an odd bidi level). Item L2k5:
    //! `segoe`, characters of a text in Segoe UI that the engine measures as Segoe UI's glyphs and Selawik has not nor
    //! composes, drawn with `file` (or as the .notdef glyph) at those glyphs' advances; `joined`, a piece of the same run
    //! of the text's own font as the piece before it, drawn with it as one (kerned across, one path in the SVG).
    struct TextRun {
        size_t start = 0;
        size_t length = 0;
        std::string file;
        bool notdef = false;
        bool rtl = false;
        bool segoe = false;
        bool joined = false;
    };

    //! Item L2d: the pieces of a text drawn with font `f`, when its font has not got a character of it (Qt's font merging),
    //! or none when the text is drawn with its font alone. Item L2u2: also a text of more than one script item, each
    //! item a piece of its own (Qt draws each item by itself: no kerning across them). Item L2u3: also of more than one
    //! bidi level or with an emoji sequence, the pieces in the order they are drawn from the left (QPainter::drawText).
    std::vector<TextRun> textRuns(const muse::draw::Font& f, const muse::String& text) const;

    //! Item L2d: the font files a text in the font at `path` falls back to, by the character maps in fonts/fallback.txt,
    //! without opening a font: for leve_wanted_files. Empty for a text its font has whole.
    std::set<std::string> fallbackFiles(const std::string& path, bool bold, bool italic, const muse::String& text) const;

    //! Item L2d: a fallback font file ("fonts/dejavu/DejaVuSans.ttf"): whether the file is bold and italic, as Qt reads it.
    //! False when it is not one of the fonts the prototype falls back to.
    bool fallbackFileStyle(const std::string& path, bool& bold, bool& italic) const;

    struct File;
    struct Face;
    struct Fallbacks;
    struct Merged;

private:
    muse::GlobalInject<muse::draw::IFontsDatabase> fontsDatabase;

    File* openFile(const std::string& path) const;
    Face* face(const muse::draw::Font& f, int sizeFactor = 1) const;
    Face* faceAt(const std::string& path, bool fileItalic, const muse::draw::Font& f, int sizeFactor) const;
    Face* faceFor(const muse::draw::Font& f, const std::u32string& text, int sizeFactor = 1) const;
    Face* faceFor(const muse::draw::Font& f, char32_t ucs4, int sizeFactor = 1) const;
    void openWhole(const std::string& path, File* file) const;
    bool copyLacks(const std::string& path, const std::u32string& text) const;

    const Fallbacks* fallbacks() const;
    std::set<std::string> fallbackFilesOf(const std::string& path, bool bold, bool italic, const std::u32string& text) const;
    Face* charFace(const muse::draw::Font& f, char32_t ucs4, int sizeFactor) const;
    bool merge(const muse::draw::Font& f, const std::u32string& text, int sizeFactor, Merged& out) const;
    void readsWholeFor(Face* fc, const std::u32string& text, size_t from, size_t to) const;

    double measureAdvance(const muse::draw::Font& f, const muse::String& string) const;
    muse::RectF measureBoundingRect(const muse::draw::Font& f, const muse::String& string) const;
    muse::RectF measureTightBoundingRect(const muse::draw::Font& f, const muse::String& string) const;

    //! Item L7g: what horizontalAdvance, boundingRect and tightBoundingRect gave for a text in a font, by the font's
    //! every field and the text (measureKey): the layout measures the same texts again at each edit (the header and
    //! footer of each page, the chord symbols), and a measure depends only on them (the files a font reads are read
    //! once, for good, and a font's cut copy measures as the whole font). Not while probing, which measures nothing.
    mutable std::unordered_map<std::u16string, double> m_advances;
    mutable std::unordered_map<std::u16string, muse::RectF> m_boundingRects;
    mutable std::unordered_map<std::u16string, muse::RectF> m_tightRects;

    mutable std::map<std::string, Resolved> m_resolved;
    mutable std::map<std::string, std::unique_ptr<File> > m_files;
    mutable std::map<std::string, std::unique_ptr<Face> > m_faces;
    bool m_probing = false;
    std::function<bool(const std::string&)> m_musicReady;
    mutable std::set<std::string> m_probed;
    mutable std::set<std::string> m_whole;
    //! Item L2t: what each cut copy covers, by the copy's path, read from coverage.txt next to the copies.
    mutable std::map<std::string, std::vector<std::pair<char32_t, char32_t> > > m_coverage;
    mutable std::set<std::string> m_coverageRead;
    //! Item L2d: the fonts the prototype falls back to (fonts/fallback.txt), read the first time a text needs one.
    mutable std::unique_ptr<Fallbacks> m_fallbacks;
    mutable bool m_fallbacksRead = false;
};
}
