/*
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * See levefontprovider.h. All sizes inside are FreeType's 26.6 fixed point (1/64 pixel) unless named "px".
 */
#include "levefontprovider.h"

#include <algorithm>
#include <cctype>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <cstdint>
#include <unordered_map>

#include <ft2build.h>
#include FT_FREETYPE_H
#include FT_MODULE_H
#include FT_BBOX_H
#include FT_OUTLINE_H
#include FT_SYNTHESIS_H
#include FT_TRUETYPE_TABLES_H
#include <hb.h>
#include <hb-ot.h>

#include "draw/types/fontstypes.h"
#include "global/io/file.h"
#include "global/types/bytearray.h"

#include "levebidi.h"
#include "log.h"

using namespace muse;
using namespace muse::draw;

namespace leve {
//! mu::engraving::DPI, the resolution QFontProvider measures at (its FontPaintDevice)
static constexpr double MEASURE_DPI = 1200.0;

//! QFontProvider::boundingRect measures music symbols on a font four times larger
static constexpr int SYMBOL_UPSCALING = 4;

//! QT_MAX_CACHED_GLYPH_SIZE
static constexpr int OUTLINE_DRAWING_ABOVE_PX = 64;

using fixed_t = long;

static inline fixed_t fxFloor(fixed_t v) { return v & -64; }
static inline fixed_t fxCeil(fixed_t v) { return (v + 63) & -64; }
static inline fixed_t fxRound(fixed_t v) { return (v + 32) & -64; }
static inline fixed_t fxFromPx(long px) { return px * 64; }
static inline double toPx(fixed_t v) { return static_cast<double>(v) / 64.0; }
//! QFixed::fromReal
static inline fixed_t fxFromReal(double v) { return static_cast<fixed_t>(static_cast<int>(v * 64.0)); }

//! QFontEngineFT's hint styles. Qt's default on Windows is full hinting (ftInitialDefaultHintStyle).
enum class Hint {
    None, Light, Full
};

static Hint hintOf(const Font& f)
{
    switch (f.hinting()) {
    case Font::Hinting::PreferNoHinting: return Hint::None;
    case Font::Hinting::PreferVerticalHinting: return Hint::Light;
    case Font::Hinting::PreferFullHinting:
    case Font::Hinting::PreferDefaultHinting: break;
    }
    return Hint::Full;
}

//! QFontDatabasePrivate::load: the size in pixels is a whole number
static int pixelSizeOf(const Font& f, int sizeFactor)
{
    if (f.pointSizeF() > 0) {
        double px = std::floor(((f.pointSizeF() * sizeFactor * MEASURE_DPI) / 72.0) * 100.0 + 0.5) / 100.0;
        return static_cast<int>(px + 0.5);
    }
    return f.pixelSize() > 0 ? f.pixelSize() * sizeFactor : 12 * sizeFactor;
}

static FT_Library ftLibrary()
{
    static FT_Library library = nullptr;
    if (!library) {
        FT_Init_FreeType(&library);
        //! qt_getFreetypeData: "Freetype defaults to disabling stem-darkening on CFF, we re-enable it."
        FT_Bool noDarkening = false;
        FT_Property_Set(library, "cff", "no-stem-darkening", &noDarkening);
    }
    return library;
}

//! Item L2f: the table tools/leve/text-subsets.mjs puts in a copy of a font cut to the Latin, Greek and Cyrillic
//! scripts: a version (1), the number of ranges, and each range's first and last character, all big-endian.
static constexpr FT_ULong COVERAGE_TABLE = FT_MAKE_TAG('L', 'E', 'V', 'E');

using Ranges = std::vector<std::pair<char32_t, char32_t> >;

//! Whether `u` is in one of `ranges` (sorted, apart)
static bool inRanges(const Ranges& ranges, char32_t u)
{
    auto it = std::upper_bound(ranges.begin(), ranges.end(), u,
                               [](char32_t c, const std::pair<char32_t, char32_t>& range) { return c < range.first; });
    return it != ranges.begin() && u <= std::prev(it)->second;
}

//! Item L2k3: one simple glyph of Segoe UI's glyph for a character (the glyph itself, or one component of a composite):
//! the box of its points and its offset, in units of the em.
struct SegoeInk {
    long xMin = 0;
    long yMin = 0;
    long xMax = 0;
    long yMax = 0;
    long dx = 0;
    long dy = 0;
};

//! Item L2k4: Segoe UI's glyph for a character Segoe UI has and Selawik has not, which HarfBuzz would compose in Selawik
//! from its canonical decomposition ("ĉ" from Selawik's "c" and its combining circumflex): its advance (hmtx's, which is
//! FreeType's: its first phantom point is 0) and its ink, in units of the em.
struct SegoeGlyph {
    long advance = 0;
    std::vector<SegoeInk> parts;
    //! Item L2k5: a character Segoe UI has and Selawik has not nor composes ("ĸ", "ơ", "ạ"), which the page draws in the
    //! font the web prototype takes it from (textRuns), at this advance
    bool other = false;
};

//! Item L2k4: the glyph index a face of Selawik gives such a character (its code in the low bits), beyond any font's
//! glyphs: shaped as one glyph, measured with Segoe UI's numbers (Face::glyph).
static constexpr unsigned int SEGOE_GLYPH = 0x01000000u;

//! One font file: FreeType's and HarfBuzz's view of it, shared by every size.
struct LeveFontProvider::File {
    ByteArray data;
    FT_Face face = nullptr;
    hb_face_t* hbFace = nullptr;
    int currentPixelSize = 0;
    //! The file read: the font itself, or the copy of it cut to the Latin, Greek and Cyrillic scripts (item L2f).
    std::string path;
    //! The characters the cut copy measures as the font does, as ranges; empty when this is the font itself.
    std::vector<std::pair<char32_t, char32_t> > covered;
    //! The font has a hinting program of its own (fpgm or prep): FreeType hints it fully with it, not with its
    //! autohinter (FT_Load_Glyph).
    bool hintingProgram = false;
    //! Item L2k2: Segoe UI's kerning, where this file is Selawik standing for Segoe UI (readSegoeKerning): for each pair
    //! of characters (the first one in the high 32 bits), how much HarfBuzz moves the second one in Segoe UI, in units
    //! of the em (2048, Selawik's and Segoe UI's). Empty for any other file.
    std::unordered_map<uint64_t, int> segoeKerning;
    //! Item L2k3: Segoe UI's ink, from the same table: for each glyph of this file of Selawik that is a character's own
    //! (its cmap's), the parts of that character's glyph in Segoe UI, where Selawik's glyph has another box (segoeInkBox).
    std::unordered_map<unsigned int, std::vector<SegoeInk> > segoeInk;
    //! Item L2k4: the characters of the same table that Segoe UI has and this file of Selawik composes, by their code.
    std::unordered_map<char32_t, SegoeGlyph> segoeGlyphs;

    ~File()
    {
        release();
    }

    void release()
    {
        if (hbFace) {
            hb_face_destroy(hbFace);
            hbFace = nullptr;
        }
        if (face) {
            FT_Done_Face(face);
            face = nullptr;
        }
        currentPixelSize = 0;
    }

    //! Reads the file at `p` whole, for good. False when FreeType cannot read it.
    bool load(const std::string& p)
    {
        release();
        path = p;
        covered.clear();
        data = ByteArray();
        const io::path_t filePath(p);
        io::File source(filePath);
        if (source.open(io::IODevice::ReadOnly)) {
            data = source.readAll();
        }
        if (FT_New_Memory_Face(ftLibrary(), reinterpret_cast<const FT_Byte*>(data.constData()),
                               static_cast<FT_Long>(data.size()), 0, &face) != 0) {
            LOGE() << "cannot read the font file: " << p;
            face = nullptr;
            return false;
        }
        hb_blob_t* blob = hb_blob_create(reinterpret_cast<const char*>(data.constData()), static_cast<unsigned int>(data.size()),
                                         HB_MEMORY_MODE_READONLY, nullptr, nullptr);
        hbFace = hb_face_create(blob, 0);
        hb_blob_destroy(blob);

        FT_ULong program = 0;
        FT_ULong preProgram = 0;
        hintingProgram = (FT_Load_Sfnt_Table(face, FT_MAKE_TAG('f', 'p', 'g', 'm'), 0, nullptr, &program) == 0 && program > 0)
                         || (FT_Load_Sfnt_Table(face, FT_MAKE_TAG('p', 'r', 'e', 'p'), 0, nullptr, &preProgram) == 0 && preProgram > 0);

        FT_ULong length = 0;
        if (FT_Load_Sfnt_Table(face, COVERAGE_TABLE, 0, nullptr, &length) == 0 && length >= 8) {
            std::vector<FT_Byte> table(length);
            if (FT_Load_Sfnt_Table(face, COVERAGE_TABLE, 0, table.data(), &length) == 0) {
                auto u32 = [&table](size_t at) {
                    return (char32_t(table[at]) << 24) | (char32_t(table[at + 1]) << 16) | (char32_t(table[at + 2]) << 8)
                           | char32_t(table[at + 3]);
                };
                const size_t count = u32(4);
                if (table[0] == 0 && table[1] == 1 && length >= 8 + 8 * count) {
                    for (size_t i = 0; i < count; ++i) {
                        covered.emplace_back(u32(8 + 8 * i), u32(12 + 8 * i));
                    }
                }
            }
        }
        return true;
    }

    bool isCut() const { return !covered.empty(); }

    //! Whether the file measures `u` as the whole font does
    bool covers(char32_t u) const
    {
        return covered.empty() || inRanges(covered, u);
    }

    bool coversAll(const std::u32string& text) const
    {
        return std::all_of(text.begin(), text.end(), [this](char32_t u) { return covers(u); });
    }

    void setPixelSize(int px)
    {
        if (currentPixelSize != px) {
            //! QFreetypeFace::computeSize and QFontEngineFT::lockFace
            FT_Set_Char_Size(face, px * 64, px * 64, 0, 0);
            currentPixelSize = px;
        }
    }
};

//! What QFontEngineFT keeps of a glyph (QFontEngineFT::Glyph), in whole pixels but for linearAdvance.
struct GlyphBox {
    fixed_t linearAdvance = 0;
    long advancePx = 0;
    long x = 0;
    long y = 0; // top, upwards
    long width = 0;
    long height = 0;
};

struct ShapedGlyph {
    unsigned int index = 0;
    fixed_t advance = 0;
    fixed_t xOffset = 0;
    fixed_t yOffset = 0; // downwards
    bool dontPrint = false; // QGlyphAttributes::dontPrint: not measured, nor counted in the width
    size_t cluster = 0; // HarfBuzz's cluster: the index of its first character in the text shaped
};

//! QTextEngine's applyVisibilityRules: characters Qt hides after shaping. The soft hyphen is hidden only in a
//! font that is not a symbol font (QFontEngine::symbol), and none of the engine's fonts is one (no (3,0) cmap).
static bool isHiddenByQt(char32_t ucs4)
{
    switch (ucs4) {
    case 0x000A: // line feed
    case 0x000C: // form feed
    case 0x000D: // carriage return
    case 0x2028: // line separator
    case 0x2029: // paragraph separator
    case 0x00AD: // soft hyphen
        return true;
    default:
        return false;
    }
}

static hb_position_t hbAdvance(hb_font_t*, void* fontData, hb_codepoint_t glyph, void*);
static hb_bool_t hbSegoeGlyph(hb_font_t* font, void* fontData, hb_codepoint_t unicode, hb_codepoint_t* glyph, void*);

//! Item L2k2: Selawik's files stand for Segoe UI's (item L2k), with Segoe UI's advances but no kerning. The desktop app
//! shapes a text in Segoe UI with HarfBuzz (QTextEngine::shapeTextWithHarfbuzzNG), which kerns pairs such as "AV" and
//! "To" with Segoe UI's GPOS table; the engine adds those pairs from a table of numbers made from Segoe UI by
//! tools/leve/segoe-kerning.mjs (item L4t7), next to Selawik's files. The page reads the same file (draw.ts). Item L2k3:
//! the same file has Segoe UI's ink, the boxes Qt measures a text by (QFontEngineFT::loadGlyph's metrics), which are not
//! Selawik's ("R" 3 pixels narrower at 167 pixels): the engine reads them too (segoeInkBox).
static const char* const SELAWIK_DIR = ":/fonts/selawik/";
static const char* const SEGOE_KERNING_PATH = ":/fonts/selawik/segoe-kerning.txt";

std::string LeveFontProvider::kerningFileOf(const std::string& path)
{
    const std::string dir(SELAWIK_DIR);
    const bool font = path.size() > dir.size() + 4 && path.compare(path.size() - 4, 4, ".ttf") == 0;
    return path.rfind(dir, 0) == 0 && font ? std::string(SEGOE_KERNING_PATH) : std::string();
}

//! The pairs of the file of Selawik at `fontPath` from the table (its "font <file>" part: a line per right class, the
//! characters' codes in hexadecimal; a line per left class, its codes and, after ":", each right class it kerns by its
//! number, "13=-140"), and item L2k3's ink (a line per character, "box", its code and its parts apart by ";", each the
//! box of a simple glyph's points and, when not 0 0, its offset: "box c0 22 0 1298 1434 ; 82 1218 471 1546 287 348"),
//! by the glyph `file`'s cmap gives the character; and item L2k4's characters Selawik composes (a line per character,
//! "char", its code, Segoe UI's advance, how far that is from Selawik's composition, which the page reads, and after ":"
//! its parts as in a "box" line), for those `file`'s cmap has not (item L2k6: and the 3 it has with another advance,
//! "ľ", and "ö" and "ď" in bold, against its glyph's advance); and item L2k5's characters Selawik has not nor
//! composes (a line per character, "other", its code, Segoe UI's advance and after ":" its parts), the same way. Nothing
//! for another font, or when the table cannot be read.
static void readSegoeTable(const std::string& fontPath, LeveFontProvider::File& file)
{
    std::unordered_map<uint64_t, int>& pairs = file.segoeKerning;
    const std::string tablePath = LeveFontProvider::kerningFileOf(fontPath);
    if (tablePath.empty()) {
        return;
    }
    io::File table{ io::path_t(tablePath) };
    if (!io::File::exists(io::path_t(tablePath)) || !table.open(io::IODevice::ReadOnly)) {
        LOGE() << "cannot read Segoe UI's kerning: " << tablePath;
        return;
    }
    const ByteArray bytes = table.readAll();
    const std::string text(reinterpret_cast<const char*>(bytes.constData()), bytes.size());
    const std::string name = fontPath.substr(fontPath.rfind('/') + 1);
    bool mine = false;
    std::vector<std::vector<char32_t> > rights;
    auto codes = [](const char*& p, const char* end) {
        std::vector<char32_t> chars;
        for (;;) {
            while (p < end && *p == ' ') {
                ++p;
            }
            char* next = nullptr;
            const unsigned long code = std::strtoul(p, &next, 16);
            if (next == p || next > end) {
                return chars;
            }
            chars.push_back(static_cast<char32_t>(code));
            p = next;
        }
    };
    //! A line's parts from `p`: four or six numbers each, apart by ";"
    auto inkParts = [](const char* p, const char* end) {
        std::vector<SegoeInk> parts;
        while (p < end) {
            long v[6] = {};
            int n = 0;
            for (; n < 6; ++n) {
                char* next = nullptr;
                const long value = std::strtol(p, &next, 10);
                if (next == p) {
                    break;
                }
                v[n] = value;
                p = next;
            }
            if (n != 4 && n != 6) {
                break;
            }
            parts.push_back(SegoeInk { v[0], v[1], v[2], v[3], v[4], v[5] });
            while (p < end && (*p == ' ' || *p == ';')) {
                ++p;
            }
        }
        return parts;
    };
    for (size_t at = 0; at < text.size();) {
        const size_t lineEnd = std::min(text.find('\n', at), text.size());
        std::string line = text.substr(at, lineEnd - at);
        at = lineEnd + 1;
        if (!line.empty() && line.back() == '\r') {
            line.pop_back();
        }
        if (mine && line.rfind("box ", 0) == 0 && file.face) {
            const char* p = line.c_str() + 4;
            const char* end = line.c_str() + line.size();
            char* next = nullptr;
            const unsigned long code = std::strtoul(p, &next, 16);
            const FT_UInt glyph = next != p ? FT_Get_Char_Index(file.face, code) : 0;
            if (glyph == 0) {
                continue;
            }
            file.segoeInk[glyph] = inkParts(next, end);
        } else if (mine && line.rfind("char ", 0) == 0 && file.face) {
            const char* p = line.c_str() + 5;
            const char* end = line.c_str() + line.size();
            char* next = nullptr;
            const unsigned long code = std::strtoul(p, &next, 16);
            const char* rest = next;
            const long advance = std::strtol(rest, &next, 10);
            const char* colon = std::strchr(next, ':');
            //! (item L2k6: also one `file`'s cmap has, with another advance than Segoe UI's: "ľ", and "ö" and "ď" in bold)
            if (next == p || next == rest || !colon || code == 0) {
                continue;
            }
            file.segoeGlyphs[static_cast<char32_t>(code)] = SegoeGlyph { advance, inkParts(colon + 1, end) };
        } else if (mine && line.rfind("other ", 0) == 0 && file.face) {
            const char* p = line.c_str() + 6;
            const char* end = line.c_str() + line.size();
            char* next = nullptr;
            const unsigned long code = std::strtoul(p, &next, 16);
            const char* rest = next;
            const long advance = std::strtol(rest, &next, 10);
            const char* colon = std::strchr(next, ':');
            if (next == p || next == rest || !colon || code == 0 || FT_Get_Char_Index(file.face, code) != 0) {
                continue;
            }
            file.segoeGlyphs[static_cast<char32_t>(code)] = SegoeGlyph { advance, inkParts(colon + 1, end), true };
        } else if (line.rfind("font ", 0) == 0) {
            mine = line.substr(5) == name;
        } else if (mine && line.rfind("right ", 0) == 0) {
            const char* p = line.c_str() + 6;
            rights.push_back(codes(p, line.c_str() + line.size()));
        } else if (mine && line.rfind("left ", 0) == 0) {
            const char* p = line.c_str() + 5;
            const char* end = line.c_str() + line.size();
            const std::vector<char32_t> lefts = codes(p, end);
            const char* colon = std::strchr(p, ':');
            for (p = colon ? colon + 1 : end; p < end;) {
                char* next = nullptr;
                const long right = std::strtol(p, &next, 10);
                if (next == p || *next != '=') {
                    break;
                }
                p = next + 1;
                const long value = std::strtol(p, &next, 10);
                if (next == p || right < 0 || static_cast<size_t>(right) >= rights.size()) {
                    break;
                }
                p = next;
                for (char32_t a : lefts) {
                    for (char32_t b : rights[right]) {
                        pairs[(static_cast<uint64_t>(a) << 32) | b] = static_cast<int>(value);
                    }
                }
            }
        }
    }
}

//! Item L2k3: the metrics' box FreeType gives Segoe UI's glyph at a size (its scales), unhinted, from the table's parts:
//! the control box of its points (compute_glyph_metrics), each point scaled by FT_MulFix (TT_Process_Simple_Glyph) and
//! each component moved by its offset scaled the same way (TT_Process_Composite_Component), which is each part's box
//! scaled, plus its offset scaled (FT_MulFix keeps the order of the points). Checked against every point of Segoe UI's
//! glyphs at each size from 1 to 1000 pixels by tools/leve/segoe-kerning.mjs. All 0 for a glyph without points.
static void segoeInkBox(const std::vector<SegoeInk>& parts, FT_Fixed xScale, FT_Fixed yScale, fixed_t& left, fixed_t& right,
                        fixed_t& top, fixed_t& bottom)
{
    left = right = top = bottom = 0;
    for (size_t i = 0; i < parts.size(); ++i) {
        const SegoeInk& p = parts[i];
        const fixed_t dx = FT_MulFix(p.dx, xScale);
        const fixed_t dy = FT_MulFix(p.dy, yScale);
        const fixed_t l = FT_MulFix(p.xMin, xScale) + dx;
        const fixed_t r = FT_MulFix(p.xMax, xScale) + dx;
        const fixed_t b = FT_MulFix(p.yMin, yScale) + dy;
        const fixed_t t = FT_MulFix(p.yMax, yScale) + dy;
        left = i ? std::min(left, l) : l;
        right = i ? std::max(right, r) : r;
        bottom = i ? std::min(bottom, b) : b;
        top = i ? std::max(top, t) : t;
    }
}

//! One file at one size and hint style: QFontEngineFT.
struct LeveFontProvider::Face {
    File* file = nullptr;
    int pixelSize = 0;
    Hint hint = Hint::Full;
    bool oblique = false; // italic asked from an upright file: Qt slants the outlines
    hb_font_t* hbFont = nullptr;
    hb_font_funcs_t* hbFuncs = nullptr;

    fixed_t ascent = 0;
    fixed_t descent = 0;
    fixed_t leading = 0;

    std::unordered_map<unsigned int, GlyphBox> glyphs;
    std::unordered_map<unsigned int, RectF> outlines;

    ~Face()
    {
        if (hbFont) {
            hb_font_destroy(hbFont);
        }
        if (hbFuncs) {
            hb_font_funcs_destroy(hbFuncs);
        }
    }

    //! hb_qt_font_get_for_engine: the font's own tables, Qt's advances, the size in 26.6 pixels. Made again, and
    //! what was measured forgotten, when the file changes from the cut copy to the whole font (item L2f).
    void open()
    {
        if (hbFont) {
            hb_font_destroy(hbFont);
        }
        if (hbFuncs) {
            hb_font_funcs_destroy(hbFuncs);
        }
        glyphs.clear();
        outlines.clear();
        qtBoxes.clear();
        hb_font_t* base = hb_font_create(file->hbFace);
        hb_ot_font_set_funcs(base);
        hb_font_set_scale(base, pixelSize * 64, pixelSize * 64);
        hb_font_set_ppem(base, pixelSize, pixelSize);
        hbFont = hb_font_create_sub_font(base);
        hb_font_destroy(base);
        hbFuncs = hb_font_funcs_create();
        hb_font_funcs_set_glyph_h_advance_func(hbFuncs, hbAdvance, nullptr, nullptr);
        //! Item L2k4: a face of Selawik standing for Segoe UI has a glyph of its own for each character Segoe UI has and
        //! Selawik composes, as Segoe UI has (not in an italic imitated from the upright file, as the kerning and the ink)
        if (!oblique && !file->segoeGlyphs.empty()) {
            hb_font_funcs_set_nominal_glyph_func(hbFuncs, hbSegoeGlyph, nullptr, nullptr);
        }
        hb_font_set_funcs(hbFont, hbFuncs, this, nullptr);

        initLineMetrics();
    }

    //! QFontEngineFT::supportsHorizontalSubPixelPositions and shouldUseDesignMetrics
    bool designMetrics() const { return hint != Hint::Full; }

    //! Whether FreeType hints this face's glyphs with its own autohinter (FT_Load_Glyph): light hinting, or a font
    //! without a hinting program, at the sizes Qt hints (glyph). The autohinter measures each script's zones on
    //! glyphs of that script, which a copy cut to the Latin, Greek and Cyrillic scripts has not got (item L2f): such a face reads the
    //! whole font. Only the music fonts ask for light hinting (EngravingFont); the text fonts hint fully, with the
    //! font's own program.
    bool autohinted() const
    {
        return hint != Hint::None && pixelSize <= OUTLINE_DRAWING_ABOVE_PX && (hint == Hint::Light || !file->hintingProgram);
    }

    unsigned int glyphIndex(char32_t ucs4) const
    {
        hb_codepoint_t glyph = 0;
        hb_font_get_nominal_glyph(hbFont, ucs4, &glyph);
        return glyph;
    }

    //! QFontEngineFT::loadGlyph with fetchMetricsOnly, and the fallback of QFontEngineFT::boundingBox
    const GlyphBox& glyph(unsigned int index)
    {
        auto it = glyphs.find(index);
        if (it != glyphs.end()) {
            return it->second;
        }
        GlyphBox& box = glyphs[index];

        file->setPixelSize(pixelSize);
        FT_Face ft = file->face;

        auto set = [&box](fixed_t l, fixed_t r, fixed_t t, fixed_t b) {
            l = fxFloor(l);
            r = fxCeil(r);
            b = fxFloor(b);
            t = fxCeil(t);
            box.x = l >> 6;
            box.y = t >> 6;
            box.width = (r - l) >> 6;
            box.height = (t - b) >> 6;
        };

        //! Item L2k4: a character Segoe UI has and Selawik composes (item L2k5: or has not nor composes; hbSegoeGlyph) is
        //! Segoe UI's glyph, as FreeType loads
        //! it unhinted: the advance scaled by FT_MulFix (its phantom points, the first one 0, tools/leve/segoe-kerning.mjs),
        //! the linear advance by FT_MulDiv (FT_Load_Glyph), and the ink as in item L2k3. Where FreeType hints (64 pixels
        //! and below: texts under 4 points) the desktop has Segoe UI's own hinting, which no table of numbers gives: the
        //! same numbers, rounded as Qt rounds them.
        if (index & SEGOE_GLYPH) {
            auto it = file->segoeGlyphs.find(static_cast<char32_t>(index & ~SEGOE_GLYPH));
            if (it == file->segoeGlyphs.end()) {
                return box;
            }
            const FT_Size_Metrics& scale = ft->size->metrics;
            box.linearAdvance = FT_MulDiv(it->second.advance, scale.x_scale, 64) >> 10;
            box.advancePx = fxRound(FT_MulFix(it->second.advance, scale.x_scale)) >> 6;
            fixed_t left = 0;
            fixed_t right = 0;
            fixed_t top = 0;
            fixed_t bottom = 0;
            segoeInkBox(it->second.parts, scale.x_scale, scale.y_scale, left, right, top, bottom);
            set(left, right, top, bottom);
            return box;
        }

        //! QFontEngineFT::loadFlags. Above 64 pixels Qt draws glyphs as outlines (QT_MAX_CACHED_GLYPH_SIZE,
        //! QFreetypeFace::computeSize) and then loads them without hinting, whatever the hint style;
        //! at 1200 dpi that is every text size from 4 points up.
        FT_Int32 flags = FT_LOAD_DEFAULT | FT_LOAD_IGNORE_GLOBAL_ADVANCE_WIDTH | FT_LOAD_NO_BITMAP;
        if (hint == Hint::None || pixelSize > OUTLINE_DRAWING_ABOVE_PX) {
            flags |= FT_LOAD_NO_HINTING;
        } else {
            flags |= hint == Hint::Light ? FT_LOAD_TARGET_LIGHT : FT_LOAD_TARGET_NORMAL;
        }
        if (FT_Load_Glyph(ft, index, flags) != 0) {
            return box;
        }
        FT_GlyphSlot slot = ft->glyph;

        box.linearAdvance = slot->linearHoriAdvance >> 10;
        box.advancePx = fxRound(slot->advance.x) >> 6;

        fixed_t left = slot->metrics.horiBearingX;
        fixed_t right = slot->metrics.horiBearingX + slot->metrics.width;
        fixed_t top = slot->metrics.horiBearingY;
        fixed_t bottom = slot->metrics.horiBearingY - slot->metrics.height;

        //! Item L2k3: a glyph of Selawik standing for a character of Segoe UI has the box FreeType gives Segoe UI's glyph,
        //! where FreeType loads it unhinted (above 64 pixels, every text the engine lays out from 4 points up, or with no
        //! hinting). Not where it hints (Segoe UI's own bytecode, which no table of numbers gives), nor for an italic
        //! imitated from the upright file (the desktop draws Segoe UI's own italic).
        if ((flags & FT_LOAD_NO_HINTING) && !oblique) {
            auto ink = file->segoeInk.find(index);
            if (ink != file->segoeInk.end()) {
                segoeInkBox(ink->second, ft->size->metrics.x_scale, ft->size->metrics.y_scale, left, right, top, bottom);
            }
        }

        if (oblique && slot->format == FT_GLYPH_FORMAT_OUTLINE) {
            //! transformBoundingBox with FT_GlyphSlot_Oblique's matrix (x moves by 0x6000 / 0x10000 of y)
            auto slant = [](fixed_t x, fixed_t y) { return x + FT_MulFix(y, 0x6000); };
            fixed_t l = std::min({ slant(left, top), slant(right, top), slant(right, bottom), slant(left, bottom) });
            fixed_t r = std::max({ slant(left, top), slant(right, top), slant(right, bottom), slant(left, bottom) });
            set(l, r, top, bottom);
            //! areMetricsTooLarge: Qt then drops the glyph and measures the slot again, without the slant
            if (box.width > 0xFF || box.height > 0xFF || box.linearAdvance > 0x7FFF) {
                set(left, right, top, bottom);
            }
        } else {
            set(left, right, top, bottom);
        }
        return box;
    }

    //! QFontEngineFT::recalcAdvances
    fixed_t advance(unsigned int index)
    {
        const GlyphBox& box = glyph(index);
        return designMetrics() ? box.linearAdvance : fxFromPx(box.advancePx);
    }

    //! QFontEngine::initializeHeightMetrics, processHheaTable and processOS2Table,
    //! for a font with QFont::PreferTypoLineMetrics (Font::toQFont sets it)
    void initLineMetrics()
    {
        file->setPixelSize(pixelSize);
        FT_Face ft = file->face;
        const FT_Size_Metrics& metrics = ft->size->metrics;
        ascent = metrics.ascender;
        descent = -metrics.descender;
        leading = metrics.height - metrics.ascender + metrics.descender;

        const double unitsPerEm = ft->units_per_EM;
        TT_HoriHeader* hhea = static_cast<TT_HoriHeader*>(FT_Get_Sfnt_Table(ft, FT_SFNT_HHEA));
        if (hhea && !(hhea->Ascender == 0 && hhea->Descender == 0) && unitsPerEm > 0) {
            ascent = fxFromReal(hhea->Ascender * pixelSize / unitsPerEm);
            descent = -fxFromReal(hhea->Descender * pixelSize / unitsPerEm);
            leading = fxFromReal(hhea->Line_Gap * pixelSize / unitsPerEm);
        }
        TT_OS2* os2 = static_cast<TT_OS2*>(FT_Get_Sfnt_Table(ft, FT_SFNT_OS2));
        if (os2 && os2->version != 0xFFFF && !(os2->sTypoAscender == 0 && os2->sTypoDescender == 0) && unitsPerEm > 0) {
            ascent = fxFromReal(os2->sTypoAscender * pixelSize / unitsPerEm);
            descent = -fxFromReal(os2->sTypoDescender * pixelSize / unitsPerEm);
            leading = fxFromReal(os2->sTypoLineGap * pixelSize / unitsPerEm);
        }
        if (!designMetrics()) {
            const fixed_t actualHeight = ascent + descent + leading;
            ascent = fxRound(ascent);
            descent = fxRound(descent);
            leading = fxRound(actualHeight) - ascent - descent;
        }
    }

    //! QTextEngine::shapeTextWithHarfbuzzNG for one run of text
    std::vector<ShapedGlyph> shape(const String& text)
    {
        return shape(text.toStdU32String());
    }

    std::vector<ShapedGlyph> shape(const std::u32string& ucs4)
    {
        if (ucs4.empty()) {
            return std::vector<ShapedGlyph>();
        }

        hb_buffer_t* buffer = hb_buffer_create();
        hb_buffer_add_utf32(buffer, reinterpret_cast<const uint32_t*>(ucs4.data()), static_cast<int>(ucs4.size()), 0, -1);
        hb_buffer_guess_segment_properties(buffer);
        return shaped(buffer, ucs4);
    }

    //! Item L2d: QTextEngine::shapeTextWithHarfbuzzNG for the piece of a script item that comes from this font: the whole
    //! text as HarfBuzz's context, the item's script and direction, the default language.
    std::vector<ShapedGlyph> shapeIn(const std::u32string& text, size_t from, size_t length, hb_script_t script, hb_direction_t direction)
    {
        hb_buffer_t* buffer = hb_buffer_create();
        hb_buffer_add_utf32(buffer, reinterpret_cast<const uint32_t*>(text.data()), static_cast<int>(text.size()),
                            static_cast<unsigned int>(from), static_cast<int>(length));
        hb_segment_properties_t props = HB_SEGMENT_PROPERTIES_DEFAULT;
        props.direction = direction;
        props.script = script;
        props.language = hb_language_get_default();
        hb_buffer_set_segment_properties(buffer, &props);
        return shaped(buffer, text);
    }

    //! Item L2k2: Segoe UI's kerning on a shaped run of a file of Selawik, as HarfBuzz kerns the run in Segoe UI: the pair
    //! of each cluster's first character and the next cluster's, a soft hyphen between them skipped (a default ignorable,
    //! which GPOS skips), added to the last glyph of the first cluster (a pair adjustment's value on the first glyph,
    //! after its marks) and scaled as hb_font_t::em_scale_x scales a GPOS value. Measured: Selawik with the table puts
    //! each character where HarfBuzz puts it in Segoe UI (tools/leve/segoe-kerning.mjs, 20000 strings of each weight).
    //! Left to right only, as Selawik's text is; not for an italic imitated from the upright file (the desktop draws
    //! Segoe UI's own italic, whose kerning is not in the table).
    void kernAsSegoe(hb_buffer_t* buffer, const std::u32string& ucs4) const
    {
        if (hb_buffer_get_direction(buffer) != HB_DIRECTION_LTR) {
            return;
        }
        const unsigned int count = hb_buffer_get_length(buffer);
        const hb_glyph_info_t* infos = hb_buffer_get_glyph_infos(buffer, nullptr);
        hb_glyph_position_t* positions = hb_buffer_get_glyph_positions(buffer, nullptr);
        int xScale = 0;
        int yScale = 0;
        hb_font_get_scale(hbFont, &xScale, &yScale);
        //! hb_font_t::mults_changed and em_mult
        const int64_t mult = (static_cast<int64_t>(xScale) << 16) / static_cast<int64_t>(hb_face_get_upem(file->hbFace));
        auto charOf = [&](unsigned int glyph) { return infos[glyph].cluster < ucs4.size() ? ucs4[infos[glyph].cluster] : char32_t(0); };
        for (unsigned int i = 0; i < count; ++i) {
            if ((i + 1 < count && infos[i + 1].cluster == infos[i].cluster) || charOf(i) == 0 || charOf(i) == 0x00AD) {
                continue;
            }
            unsigned int j = i + 1;
            while (j < count && charOf(j) == 0x00AD) {
                ++j;
            }
            if (j >= count || charOf(j) == 0) {
                continue;
            }
            const auto pair = file->segoeKerning.find((static_cast<uint64_t>(charOf(i)) << 32) | charOf(j));
            if (pair != file->segoeKerning.end()) {
                positions[i].x_advance += static_cast<hb_position_t>((pair->second * mult + 32768) >> 16);
            }
        }
    }

    //! Shapes `buffer` (which it destroys) and reads the glyphs as QTextEngine does; `ucs4` is the buffer's text, which the
    //! glyphs' clusters index.
    std::vector<ShapedGlyph> shaped(hb_buffer_t* buffer, const std::u32string& ucs4)
    {
        std::vector<ShapedGlyph> result;
        const hb_feature_t kerning = { HB_TAG('k', 'e', 'r', 'n'), 1, HB_FEATURE_GLOBAL_START, HB_FEATURE_GLOBAL_END };
        static const char* shapers[] = { "ot", "fallback", nullptr };
        hb_shape_full(hbFont, buffer, &kerning, 1, shapers);
        if (HB_DIRECTION_IS_BACKWARD(hb_buffer_get_direction(buffer))) {
            hb_buffer_reverse(buffer);
        } else if (!file->segoeKerning.empty() && !oblique) {
            kernAsSegoe(buffer, ucs4);
        }

        unsigned int count = hb_buffer_get_length(buffer);
        hb_glyph_info_t* infos = hb_buffer_get_glyph_infos(buffer, nullptr);
        hb_glyph_position_t* positions = hb_buffer_get_glyph_positions(buffer, nullptr);
        result.reserve(count);
        unsigned int lastCluster = ~0u;
        for (unsigned int i = 0; i < count; ++i) {
            ShapedGlyph g;
            g.index = infos[i].codepoint;
            g.advance = positions[i].x_advance;
            g.xOffset = positions[i].x_offset;
            g.yOffset = -positions[i].y_offset;
            //! QTextEngine::shapeTextWithHarfbuzzNG applies the visibility rules to the first glyph of each cluster
            const unsigned int cluster = infos[i].cluster;
            g.cluster = cluster;
            if (cluster != lastCluster) {
                lastCluster = cluster;
                g.dontPrint = cluster < ucs4.size() && isHiddenByQt(ucs4[cluster]);
            }
            if (!designMetrics()) {
                g.advance = fxRound(g.advance);
                g.xOffset = fxRound(g.xOffset);
            }
            result.push_back(g);
        }
        hb_buffer_destroy(buffer);
        return result;
    }

    //! The glyph's outline at this size, without hinting: what QPainterPath::addText gives
    RectF outlineBox(unsigned int index)
    {
        auto it = outlines.find(index);
        if (it != outlines.end()) {
            return it->second;
        }
        RectF& rect = outlines[index];

        file->setPixelSize(pixelSize);
        FT_Face ft = file->face;
        if (FT_Load_Glyph(ft, index, FT_LOAD_NO_HINTING | FT_LOAD_NO_BITMAP) != 0) {
            return rect;
        }
        FT_GlyphSlot slot = ft->glyph;
        if (slot->format != FT_GLYPH_FORMAT_OUTLINE || slot->outline.n_points <= 0) {
            return rect;
        }
        if (oblique) {
            FT_GlyphSlot_Oblique(slot);
        }
        FT_BBox box;
        if (FT_Outline_Get_BBox(&slot->outline, &box) != 0) {
            return rect;
        }
        rect = RectF(toPx(box.xMin), -toPx(box.yMax), toPx(box.xMax - box.xMin), toPx(box.yMax - box.yMin));
        return rect;
    }

    //! Item L6l3: the box QFontProvider::boundingRect gives a music symbol, QPainterPath::addText's and then its
    //! boundingRect. Qt puts the glyph in the path as QFontEngineFT::addGlyphsToPath does: loaded at the size of the
    //! em (lockFace(Unscaled)) with FT_LOAD_NO_BITMAP, so hinted (with the CFF stem darkening Qt turns on), each point
    //! scaled to the pixel size by QFreetypeFace::scaleOutline (FT_MulFix) and the contours read by addGlyphToPath; the
    //! box takes each curve's extrema in floating point (QPainterPath::computeBoundingRect). The outline box above,
    //! unhinted at the pixel size and in whole 1/64 pixels, was up to 1/256 of a unit off.
    RectF qtPathBox(unsigned int index)
    {
        auto it = qtBoxes.find(index);
        if (it != qtBoxes.end()) {
            return it->second;
        }
        RectF& rect = qtBoxes[index];

        //! A new QPainterPath starts with a move to (0, 0), which the glyph's first move takes the place of
        std::vector<PathElement> path { { MOVE, 0.0, 0.0 } };
        FT_Face ft = file->face;
        file->setPixelSize(ft->units_per_EM);
        if (FT_Load_Glyph(ft, index, FT_LOAD_NO_BITMAP) == 0 && ft->glyph->format == FT_GLYPH_FORMAT_OUTLINE) {
            FT_GlyphSlot slot = ft->glyph;
            if (oblique) {
                FT_GlyphSlot_Oblique(slot);
            }
            const FT_Long scale = FT_MulDiv(static_cast<FT_Long>(pixelSize) * 64, 1 << 10, ft->units_per_EM);
            addGlyphToPath(slot->outline, scale, path);
        }
        rect = pathBoundingRect(path);
        return rect;
    }

    std::unordered_map<unsigned int, RectF> qtBoxes;

private:
    enum PathType {
        MOVE, LINE, CURVE
    };
    struct PathElement {
        PathType type;
        double x;
        double y;
    };

    //! QFreetypeFace::addGlyphToPath at the point (0, 0), with scaleOutline's scale, into QPainterPath's elements
    //! (moveTo after a moveTo takes its place; what lineTo, cubicTo and closeSubpath leave out adds nothing to the box)
    static void addGlyphToPath(const FT_Outline& outline, FT_Long scale, std::vector<PathElement>& path)
    {
        const double factor = 1.0 / 64.0;
        auto point = [&](int i) {
            return std::pair<double, double>(FT_MulFix(outline.points[i].x, scale) * factor,
                                             -FT_MulFix(outline.points[i].y, scale) * factor);
        };
        auto moveTo = [&path](std::pair<double, double> p) {
            if (path.back().type == MOVE) {
                path.back().x = p.first;
                path.back().y = p.second;
            } else {
                path.push_back({ MOVE, p.first, p.second });
            }
        };
        auto lineTo = [&path](std::pair<double, double> p) { path.push_back({ LINE, p.first, p.second }); };
        using P = std::pair<double, double>;
        auto mid = [](P a, P b) { return P((a.first + b.first) / 2, (a.second + b.second) / 2); };
        auto third = [](P a, P b) { return P((2 * a.first + b.first) / 3, (2 * a.second + b.second) / 3); };
        auto cubicTo = [&path](P c1, P c2, P e) {
            path.push_back({ CURVE, c1.first, c1.second });
            path.push_back({ CURVE, c2.first, c2.second });
            path.push_back({ CURVE, e.first, e.second });
        };

        int i = 0;
        for (int j = 0; j < outline.n_contours; ++j) {
            const int lastPoint = outline.contours[j];
            P start = point(i);
            if (!(outline.tags[i] & 1)) { // start point is not on curve
                if (!(outline.tags[lastPoint] & 1)) { // end point is not on curve either
                    start = mid(point(lastPoint), start);
                } else {
                    start = point(lastPoint);
                }
                --i; // to use original start point as control point below
            }
            moveTo(start);
            P c[4];
            c[0] = start;
            int n = 1;
            while (i < lastPoint) {
                ++i;
                c[n] = point(i);
                ++n;
                switch (outline.tags[i] & 3) {
                case 2: // cubic bezier element
                    if (n < 4) {
                        continue;
                    }
                    c[3] = mid(c[3], c[2]);
                    --i;
                    break;
                case 0: // quadratic bezier element
                    if (n < 3) {
                        continue;
                    }
                    c[3] = mid(c[1], c[2]);
                    c[2] = third(c[1], c[3]);
                    c[1] = third(c[1], c[0]);
                    --i;
                    break;
                case 1:
                case 3:
                    if (n == 2) {
                        lineTo(c[1]);
                        c[0] = c[1];
                        n = 1;
                        continue;
                    } else if (n == 3) {
                        c[3] = c[2];
                        c[2] = third(c[1], c[3]);
                        c[1] = third(c[1], c[0]);
                    }
                    break;
                }
                cubicTo(c[1], c[2], c[3]);
                c[0] = c[3];
                n = 1;
            }
            if (n != 1) {
                c[3] = start;
                if (n == 2) {
                    c[2] = third(c[1], c[3]);
                    c[1] = third(c[1], c[0]);
                }
                cubicTo(c[1], c[2], c[3]);
            }
            ++i;
        }
    }

    //! QPainterPath::computeBoundingRect, with qt_painterpath_bezier_extrema and QBezier::pointAt
    static RectF pathBoundingRect(const std::vector<PathElement>& e)
    {
        double minx = e[0].x;
        double maxx = e[0].x;
        double miny = e[0].y;
        double maxy = e[0].y;
        auto fuzzyNull = [](double d) { return std::fabs(d) <= 0.000000000001; };
        for (size_t i = 1; i < e.size(); ++i) {
            if (e[i].type != CURVE) {
                if (e[i].x > maxx) {
                    maxx = e[i].x;
                } else if (e[i].x < minx) {
                    minx = e[i].x;
                }
                if (e[i].y > maxy) {
                    maxy = e[i].y;
                } else if (e[i].y < miny) {
                    miny = e[i].y;
                }
                continue;
            }
            const double x1 = e[i - 1].x, y1 = e[i - 1].y, x2 = e[i].x, y2 = e[i].y;
            const double x3 = e[i + 1].x, y3 = e[i + 1].y, x4 = e[i + 2].x, y4 = e[i + 2].y;
            double bminx, bmaxx, bminy, bmaxy;
            if (x1 < x4) {
                bminx = x1;
                bmaxx = x4;
            } else {
                bminx = x4;
                bmaxx = x1;
            }
            if (y1 < y4) {
                bminy = y1;
                bmaxy = y4;
            } else {
                bminy = y4;
                bmaxy = y1;
            }
            auto check = [&](double t) {
                if (t >= 0 && t <= 1) {
                    const double m_t = 1. - t;
                    double a = x1 * m_t + x2 * t;
                    double b = x2 * m_t + x3 * t;
                    double c = x3 * m_t + x4 * t;
                    a = a * m_t + b * t;
                    b = b * m_t + c * t;
                    const double px = a * m_t + b * t;
                    a = y1 * m_t + y2 * t;
                    b = y2 * m_t + y3 * t;
                    c = y3 * m_t + y4 * t;
                    a = a * m_t + b * t;
                    b = b * m_t + c * t;
                    const double py = a * m_t + b * t;
                    if (px < bminx) {
                        bminx = px;
                    } else if (px > bmaxx) {
                        bmaxx = px;
                    }
                    if (py < bminy) {
                        bminy = py;
                    } else if (py > bmaxy) {
                        bmaxy = py;
                    }
                }
            };
            //! the x extrema (a root when the discriminant is 0 too), then the y ones (only above 0), as Qt has them
            auto extrema = [&](double p1, double p2, double p3, double p4, bool zeroToo) {
                const double a = 3 * (-p1 + 3 * p2 - 3 * p3 + p4);
                const double b = 6 * (p1 - 2 * p2 + p3);
                const double c = 3 * (-p1 + p2);
                if (fuzzyNull(a)) {
                    if (!fuzzyNull(b)) {
                        check(-c / b);
                    }
                } else {
                    const double d = b * b - 4 * a * c;
                    if (zeroToo ? d >= 0 : d > 0) {
                        const double temp = std::sqrt(d);
                        const double rcp = 1 / (2 * a);
                        check((-b + temp) * rcp);
                        check((-b - temp) * rcp);
                    }
                }
            };
            extrema(x1, x2, x3, x4, true);
            extrema(y1, y2, y3, y4, false);
            //! the curve's box is a QRectF: its right and bottom are summed back from the width and height
            const double right = bminx + (bmaxx - bminx);
            const double bottom = bminy + (bmaxy - bminy);
            if (bminx < minx) {
                minx = bminx;
            }
            if (right > maxx) {
                maxx = right;
            }
            if (bminy < miny) {
                miny = bminy;
            }
            if (bottom > maxy) {
                maxy = bottom;
            }
            i += 2;
        }
        return RectF(minx, miny, maxx - minx, maxy - miny);
    }
};

static hb_position_t hbAdvance(hb_font_t*, void* fontData, hb_codepoint_t glyph, void*)
{
    return static_cast<hb_position_t>(static_cast<LeveFontProvider::Face*>(fontData)->advance(glyph));
}

//! Item L2k4: the desktop finds in Segoe UI's cmap characters Selawik's has not, such as "ĉ", "ǎ" and "ố", and measures
//! and draws each as its glyph (QFontEngineMulti::stringToCMap, then HarfBuzz); with Selawik the engine sent them to
//! another font (lacks), and HarfBuzz alone would compose them from Selawik's base and marks. A face of Selawik standing
//! for Segoe UI gives each character of the table's "char" lines a glyph of its own (SEGOE_GLYPH), which HarfBuzz keeps
//! whole (its normalizer composes a character the font has, as it would in Segoe UI: "c" and U+0302 too) and the
//! engine measures with Segoe UI's numbers (Face::glyph). The page draws it as Selawik's composition, moved to Segoe
//! UI's advance (draw.ts's segoeComposed). Item L2k5: and so each character of the "other" lines, which Selawik cannot
//! compose ("ĸ", "ơ", "ạ"): the page draws it in the font the engine took it from before (textRuns), at Segoe UI's
//! advance. Item L2k6: and so the 3 characters Selawik has with another advance than Segoe UI's ("ľ" 785 for 629, and
//! "ö" and "ď" in bold), drawn as Selawik's glyph, moved to Segoe UI's advance as a composition. Every other character
//! is the font's own.
static hb_bool_t hbSegoeGlyph(hb_font_t* font, void* fontData, hb_codepoint_t unicode, hb_codepoint_t* glyph, void*)
{
    const LeveFontProvider::Face* fc = static_cast<LeveFontProvider::Face*>(fontData);
    if (fc->file->segoeGlyphs.count(static_cast<char32_t>(unicode))) {
        *glyph = SEGOE_GLYPH | unicode;
        return true;
    }
    return hb_font_get_nominal_glyph(hb_font_get_parent(font), unicode, glyph);
}

int LeveFontProvider::addSymbolFont(const String&, const io::path_t&)
{
    return 1;
}

//! QFont's splitIntoFamilies (Qt 6): "Times New Roman, Arial" is two families, tried in turn, each one trimmed
//! (QChar::isSpace) and without the quotes around it. A text of a Capella file can name its font so (item L2j).
static std::vector<String> splitIntoFamilies(const String& family)
{
    std::vector<String> families;
    if (family.empty()) {
        return families;
    }
    for (const String& part : family.split(Char(u','))) {
        size_t begin = 0;
        size_t end = part.size();
        while (begin < end && part.at(begin).isSpace()) {
            ++begin;
        }
        while (end > begin && part.at(end - 1).isSpace()) {
            --end;
        }
        String name = part.mid(begin, end - begin);
        if (name.size() >= 2 && ((name.startsWith(u'"') && name.endsWith(u'"')) || (name.startsWith(u'\'') && name.endsWith(u'\'')))) {
            name = name.mid(1, name.size() - 2);
        }
        families.push_back(name);
    }
    return families;
}

//! Qt picks the family first and then the closest style in it, and imitates the bold or the italic the
//! family doesn't have. Upstream's FontsDatabase falls to the default font as soon as the exact style is missing.
LeveFontProvider::Resolved LeveFontProvider::resolve(const String& family, bool bold, bool italic, Font::Type type) const
{
    if (type == Font::Type::Undefined || type == Font::Type::Unknown) {
        type = Font::Type::Text;
    }
    std::string id = family.toStdString() + (bold ? "|b" : "|") + (italic ? "i|" : "|") + std::to_string(static_cast<int>(type));
    auto it = m_resolved.find(id);
    if (it != m_resolved.end()) {
        return it->second;
    }

    //! The families asked for, then the default family for this kind of text (FontsDatabase::setDefaultFont)
    Resolved resolved;
    const std::vector<std::pair<bool, bool> > styles = { { bold, italic }, { false, italic }, { bold, false }, { false, false } };
    const FontDataKey fallback = fontsDatabase()->actualFont(FontDataKey(family, bold, italic), type);
    std::vector<String> families = splitIntoFamilies(family);
    families.push_back(fallback.family().id());
    bool found = false;
    for (size_t i = 0; i < families.size() && !found; ++i) {
        for (const auto& style : styles) {
            FontDataKey key(families[i], style.first, style.second);
            if (fontsDatabase()->actualFont(key, type) == key) {
                resolved.path = fontsDatabase()->fontPath(key, type);
                resolved.bold = style.first;
                resolved.italic = style.second;
                resolved.substituted = i > 0;
                found = true;
                break;
            }
        }
    }
    if (!found) {
        resolved.path = fontsDatabase()->fontPath(fallback, type);
        resolved.bold = fallback.bold();
        resolved.italic = fallback.italic();
        resolved.substituted = true;
    }
    m_resolved[id] = resolved;
    return resolved;
}

void LeveFontProvider::startProbe(std::function<bool(const std::string&)> musicReady)
{
    m_probing = true;
    m_musicReady = std::move(musicReady);
    m_probed.clear();
    m_whole.clear();
}

std::set<std::string> LeveFontProvider::stopProbe()
{
    m_probing = false;
    m_musicReady = nullptr;
    return std::move(m_probed);
}

//! Item L2f: where the copy of a font cut to the Latin, Greek and Cyrillic scripts is (tools/leve/text-subsets.mjs):
//! ":/fonts/FreeSerif.ttf" → ":/fonts/cut/FreeSerif.ttf". Empty when there is none.
static std::string cutCopyOf(const std::string& path)
{
    const size_t slash = path.rfind('/');
    if (slash == std::string::npos) {
        return std::string();
    }
    std::string copy = path.substr(0, slash + 1) + "cut" + path.substr(slash);
    return io::File::exists(io::path_t(copy)) ? copy : std::string();
}

std::string LeveFontProvider::cutCopy(const std::string& path)
{
    return cutCopyOf(path);
}

//! Item L2t: whether a font's cut copy, not read yet, lacks a character of `text`, by what tools/leve/text-subsets.mjs
//! writes next to the copies (fonts/cut/coverage.txt: a line per copy, its file name and then the ranges it covers, as
//! the copy's own LEVE table has them, each in hexadecimal as how far it starts after the one before and how many more
//! characters it has: "FreeSerif.ttf 0+52f d5 2dc …" for 0-52f, 605, 8e2 …). So the guess can ask for the whole font,
//! and not for the copy too, before the copy is read. False when that file does not say.
bool LeveFontProvider::copyLacks(const std::string& path, const std::u32string& text) const
{
    const size_t slash = path.rfind('/');
    if (slash == std::string::npos || text.empty()) {
        return false;
    }
    const std::string dir = path.substr(0, slash + 1) + "cut/";
    if (m_coverageRead.insert(dir).second) {
        const io::path_t listPath(dir + "coverage.txt");
        io::File list(listPath);
        if (io::File::exists(listPath) && list.open(io::IODevice::ReadOnly)) {
            const ByteArray bytes = list.readAll();
            const std::string text(reinterpret_cast<const char*>(bytes.constData()), bytes.size());
            for (size_t at = 0; at < text.size();) {
                const size_t end = std::min(text.find('\n', at), text.size());
                const std::string line = text.substr(at, end - at);
                at = end + 1;
                const size_t space = line.find(' ');
                if (space == std::string::npos || space == 0) {
                    continue;
                }
                Ranges& ranges = m_coverage[dir + line.substr(0, space)];
                unsigned long after = 0; // the character after the last range
                for (const char* p = line.c_str() + space;;) {
                    char* next = nullptr;
                    const unsigned long first = after + std::strtoul(p, &next, 16);
                    if (next == p) {
                        break;
                    }
                    unsigned long last = first;
                    if (*next == '+') {
                        p = next + 1;
                        last += std::strtoul(p, &next, 16);
                    }
                    ranges.emplace_back(static_cast<char32_t>(first), static_cast<char32_t>(last));
                    after = last + 1;
                    p = next;
                }
            }
        }
    }
    auto it = m_coverage.find(dir + path.substr(slash + 1));
    if (it == m_coverage.end() || it->second.empty()) {
        return false;
    }
    const Ranges& ranges = it->second;
    const bool lacks = !std::all_of(text.begin(), text.end(), [&ranges](char32_t u) { return inRanges(ranges, u); });
    return lacks && !cutCopyOf(path).empty();
}

std::string LeveFontProvider::fileToOpen(const std::string& path) const
{
    auto it = m_files.find(path);
    if (it != m_files.end()) {
        return it->second->path;
    }
    if (m_whole.count(path)) {
        return path;
    }
    std::string copy = cutCopyOf(path);
    return copy.empty() ? path : copy;
}

std::string LeveFontProvider::fileFor(const std::string& path, const std::u32string& text) const
{
    auto it = m_files.find(path);
    if (it != m_files.end() && it->second->isCut() && !it->second->coversAll(text)) {
        return path;
    }
    if (it == m_files.end() && !m_whole.count(path) && copyLacks(path, text)) {
        m_whole.insert(path);
    }
    return fileToOpen(path);
}

const muse::ByteArray* LeveFontProvider::fileData(const std::string& path) const
{
    for (const auto& [_, file] : m_files) {
        if (file->face && file->path == path) {
            return &file->data;
        }
    }
    return nullptr;
}

//! The file of the font at `path`, read once and kept for good. Item L2f: the copy cut to the Latin, Greek and
//! Cyrillic scripts, when there is one; the whole font is read when a text has a character the copy does not cover
//! (faceFor, textDrawn). Item L2t: the whole font at once when the guess found a text the copy does not cover.
LeveFontProvider::File* LeveFontProvider::openFile(const std::string& path) const
{
    std::unique_ptr<File>& file = m_files[path];
    if (!file) {
        file = std::make_unique<File>();
        const std::string copy = m_whole.count(path) ? std::string() : cutCopyOf(path);
        if (copy.empty() || !file->load(copy) || !file->isCut()) {
            file->load(path);
            file->covered.clear();
        }
        //! Item L2k2: Selawik's file with Segoe UI's kerning (and item L2k3: its ink)
        readSegoeTable(path, *file);
    }
    return file.get();
}

LeveFontProvider::Face* LeveFontProvider::face(const Font& f, int sizeFactor) const
{
    Resolved resolved = resolve(f.family().id(), f.bold(), f.italic(), f.type());
    return faceAt(resolved.path.toStdString(), resolved.italic, f, sizeFactor);
}

//! The face of the file at `path` (italic itself or not) at the size and hinting of `f`, slanted when `f` asks for an
//! italic the file is not.
LeveFontProvider::Face* LeveFontProvider::faceAt(const std::string& path, bool fileItalic, const Font& f, int sizeFactor) const
{
    const int pixelSize = pixelSizeOf(f, sizeFactor);
    const Hint hint = hintOf(f);
    const bool oblique = f.italic() && !fileItalic;

    std::string id = path + "|" + std::to_string(pixelSize) + "|" + std::to_string(static_cast<int>(hint)) + (oblique ? "|o" : "|");
    auto it = m_faces.find(id);
    if (it != m_faces.end()) {
        return it->second.get();
    }

    if (m_probing && m_files.find(path) == m_files.end()
        && (f.type() != Font::Type::MusicSymbol || (m_musicReady && !m_musicReady(path)))) {
        m_probed.insert(fileToOpen(path));
        //! Item L2k2: and Segoe UI's kerning, which the file of Selawik reads with it
        const std::string kerning = kerningFileOf(path);
        if (!kerning.empty()) {
            m_probed.insert(kerning);
        }
        return nullptr;
    }

    File* file = openFile(path);
    if (!file->face) {
        return nullptr;
    }

    std::unique_ptr<Face> created = std::make_unique<Face>();
    created->file = file;
    created->pixelSize = pixelSize;
    created->hint = hint;
    created->oblique = oblique;
    created->open();

    Face* result = created.get();
    m_faces[id] = std::move(created);
    return result;
}

//! The face for measuring `text`. Item L2f: when the file is the cut copy and the text has a character the copy does
//! not cover, the whole font is read first, and from then on it measures every text of that file. While probing
//! (leve_wanted_files) the whole font is only noted, to be downloaded ahead, and nothing is measured. Item L2t: also
//! for a font not read yet, by what its copy covers (copyLacks).
LeveFontProvider::Face* LeveFontProvider::faceFor(const Font& f, const std::u32string& text, int sizeFactor) const
{
    if (m_probing && f.type() != Font::Type::MusicSymbol && !f.noFontMerging()) {
        //! Item L2d: the fonts the text falls back to, downloaded ahead
        const Resolved r = resolve(f.family().id(), f.bold(), f.italic(), f.type());
        for (const std::string& file : fallbackFilesOf(r.path.toStdString(), f.bold(), f.italic(), text)) {
            m_probed.insert(file);
        }
    }
    Face* fc = face(f, sizeFactor);
    if (!fc && m_probing && f.type() != Font::Type::MusicSymbol) {
        const std::string path = resolve(f.family().id(), f.bold(), f.italic(), f.type()).path.toStdString();
        if (m_files.find(path) == m_files.end() && !m_whole.count(path) && copyLacks(path, text)) {
            m_whole.insert(path);
        }
        return fc;
    }
    if (!fc || !fc->file->isCut() || (!fc->autohinted() && fc->file->coversAll(text))) {
        return fc;
    }
    for (const auto& [path, file] : m_files) {
        if (file.get() != fc->file) {
            continue;
        }
        if (m_probing) {
            m_probed.insert(path);
            return nullptr;
        }
        openWhole(path, file.get());
        break;
    }
    return fc;
}

LeveFontProvider::Face* LeveFontProvider::faceFor(const Font& f, char32_t ucs4, int sizeFactor) const
{
    return faceFor(f, std::u32string(1, ucs4), sizeFactor);
}

//! Item L2f: reads the whole font in place of its cut copy, and makes every face of it again. What was measured
//! with the copy stays measured: for the characters it covers, the copy measures as the whole font does
//! (leve_text_subset_check, after each build).
void LeveFontProvider::openWhole(const std::string& path, File* file) const
{
    //! Item L7g: what was measured before is measured again, as it was before the measures were kept
    m_advances.clear();
    m_boundingRects.clear();
    m_tightRects.clear();
    File whole;
    if (!whole.load(path)) {
        LOGE() << "cannot read the whole font: " << path << "; measuring with its cut copy";
        file->covered.clear();
        return;
    }
    std::swap(file->data, whole.data);
    std::swap(file->face, whole.face);
    std::swap(file->hbFace, whole.hbFace);
    std::swap(file->path, whole.path);
    std::swap(file->hintingProgram, whole.hintingProgram);
    file->covered.clear();
    file->currentPixelSize = 0;
    // `whole` now holds the copy, which goes when it does; each face of the file takes the whole font's tables.
    for (const auto& [_, fc] : m_faces) {
        if (fc->file == file) {
            fc->open();
        }
    }
}

//! Item L2f: a text a page draws with the font `f` (leve_page_json). The copy cut to the Latin, Greek and Cyrillic
//! scripts has empty glyphs for the characters it does not cover, so when the text has one the engine reads the whole
//! font now, before the page asks which file to draw with (leve_font_file). The layout measures every text it draws,
//! and so has read the whole font already: this only makes sure. A font the layout never read is read here, to know.
void LeveFontProvider::textDrawn(const Font& f, const String& text) const
{
    if (m_probing || f.type() == Font::Type::MusicSymbol || text.isEmpty()) {
        return;
    }
    const std::string path = resolve(f.family().id(), f.bold(), f.italic(), f.type()).path.toStdString();
    if (m_files.find(path) == m_files.end() && cutCopyOf(path).empty()) {
        return;
    }
    File* file = openFile(path);
    //! Item L2d: a character the font has not got is drawn with another font, or as the .notdef glyph, which the copy has
    std::u32string had;
    for (char32_t u : text.toStdU32String()) {
        if (!file->face || FT_Get_Char_Index(file->face, u) != 0) {
            had += u;
        }
    }
    if (file->face && file->isCut() && !file->coversAll(had)) {
        //! On stderr, so tools/leve/compare-engines.mjs counts it whatever the log level
        std::fprintf(stderr, "a text drawn and not measured has a character the cut copy of %s does not cover\n", path.c_str());
        openWhole(path, file);
    }
}

// --- Item L2d: Qt's font merging, as the web prototype (MuseScore in WebAssembly, Qt 6.10.2) measures and draws a text
// with characters its font has not got. Each such character comes from the first font of a list that has it
// (QFontEngineMulti::stringToCMap); the list is every font of Qt's database that supports the writing system of the
// text's script item, by family name (QPlatformFontDatabase::fallbacksForFamily), then DejaVu Sans
// (QWasmFontDatabase::fallbacksForFamily). The fonts and what each has: fonts/fallback.txt (tools/leve/fallback-fonts.mjs).
// A text its font has whole is measured as before, by the code above.

namespace {
//! QFontDatabase::WritingSystem
constexpr int WS_ANY = 0;
constexpr int WS_SIMPLIFIED_CHINESE = 25;
constexpr int WS_JAPANESE = 27;

//! QFontDatabase's writing system for a script (qt_writing_system_for_script, scriptForWritingSystem); Any for one
//! it has not got
int writingSystemOf(hb_script_t script)
{
    switch (script) {
    case HB_SCRIPT_LATIN: return 1;
    case HB_SCRIPT_GREEK: return 2;
    case HB_SCRIPT_CYRILLIC: return 3;
    case HB_SCRIPT_ARMENIAN: return 4;
    case HB_SCRIPT_HEBREW: return 5;
    case HB_SCRIPT_ARABIC: return 6;
    case HB_SCRIPT_SYRIAC: return 7;
    case HB_SCRIPT_THAANA: return 8;
    case HB_SCRIPT_DEVANAGARI: return 9;
    case HB_SCRIPT_BENGALI: return 10;
    case HB_SCRIPT_GURMUKHI: return 11;
    case HB_SCRIPT_GUJARATI: return 12;
    case HB_SCRIPT_ORIYA: return 13;
    case HB_SCRIPT_TAMIL: return 14;
    case HB_SCRIPT_TELUGU: return 15;
    case HB_SCRIPT_KANNADA: return 16;
    case HB_SCRIPT_MALAYALAM: return 17;
    case HB_SCRIPT_SINHALA: return 18;
    case HB_SCRIPT_THAI: return 19;
    case HB_SCRIPT_LAO: return 20;
    case HB_SCRIPT_TIBETAN: return 21;
    case HB_SCRIPT_MYANMAR: return 22;
    case HB_SCRIPT_GEORGIAN: return 23;
    case HB_SCRIPT_KHMER: return 24;
    case HB_SCRIPT_HAN: return WS_SIMPLIFIED_CHINESE;
    case HB_SCRIPT_HANGUL: return 28;
    case HB_SCRIPT_OGHAM: return 31;
    case HB_SCRIPT_RUNIC: return 32;
    case HB_SCRIPT_NKO: return 33;
    default: return WS_ANY;
    }
}

//! QFontEngine::scriptRequiresOpenType: from Syriac to Sinhala in QChar::Script's order, Khmer and N'Ko
bool requiresOpenType(hb_script_t script)
{
    switch (script) {
    case HB_SCRIPT_SYRIAC:
    case HB_SCRIPT_THAANA:
    case HB_SCRIPT_DEVANAGARI:
    case HB_SCRIPT_BENGALI:
    case HB_SCRIPT_GURMUKHI:
    case HB_SCRIPT_GUJARATI:
    case HB_SCRIPT_ORIYA:
    case HB_SCRIPT_TAMIL:
    case HB_SCRIPT_TELUGU:
    case HB_SCRIPT_KANNADA:
    case HB_SCRIPT_MALAYALAM:
    case HB_SCRIPT_SINHALA:
    case HB_SCRIPT_KHMER:
    case HB_SCRIPT_NKO:
        return true;
    default:
        return false;
    }
}

//! Qt's scripts up to Common (Unknown, Inherited, Common), which join the item around them (QUnicodeTools::initScripts)
bool commonScript(hb_script_t script)
{
    return script == HB_SCRIPT_COMMON || script == HB_SCRIPT_INHERITED || script == HB_SCRIPT_UNKNOWN || script == HB_SCRIPT_INVALID;
}

//! The OpenType tags of a script (hb_ot_tags_from_script_and_language, as QFontEngine::supportsScript asks them)
std::vector<hb_tag_t> scriptTags(hb_script_t script)
{
    unsigned int count = HB_OT_MAX_TAGS_PER_SCRIPT;
    hb_tag_t tags[HB_OT_MAX_TAGS_PER_SCRIPT];
    hb_ot_tags_from_script_and_language(script, HB_LANGUAGE_INVALID, &count, tags, nullptr, nullptr);
    return std::vector<hb_tag_t>(tags, tags + count);
}

//! QFontEngine::isIgnorableChar (the emoji segmenter on): never taken from another font
bool ignorable(char32_t u)
{
    return u == 0x2028 || u == 0x000A || u == 0x000D || u == 0x2029 || (u & 0xFFF0) == 0xFE00
           || hb_unicode_general_category(hb_unicode_funcs_get_default(), u) == HB_UNICODE_GENERAL_CATEGORY_CONTROL;
}

//! glyph_metrics_t: x and y start at 100000 pixels, so the first glyph's are the least
constexpr fixed_t METRICS_UNSET = 100000L * 64;

struct Metrics {
    fixed_t x = METRICS_UNSET;
    fixed_t y = METRICS_UNSET;
    fixed_t width = 0;
    fixed_t height = 0;
    fixed_t xoff = 0;
};
}

//! One font of the prototype's font database (a line of fonts/fallback.txt).
struct FallbackFont {
    std::string path; // ":/fonts/dejavu/DejaVuSans.ttf"
    std::string family;
    bool bold = false;
    bool italic = false;
    int weight = 400;
    uint64_t writingSystems = 0;
    std::vector<hb_tag_t> gsubScripts;
    Ranges chars;

    //! QFontEngineFT::glyphIndex: a glyph in the character map, or the space for a no-break space and a tab
    bool has(char32_t u) const
    {
        return inRanges(chars, u) || ((u == 0x00A0 || u == 0x0009) && inRanges(chars, U' '));
    }

    //! QFontEngine::supportsScript, for a script that requires OpenType: GSUB has the script
    bool supports(hb_script_t script) const
    {
        for (hb_tag_t tag : scriptTags(script)) {
            if (std::find(gsubScripts.begin(), gsubScripts.end(), tag) != gsubScripts.end()) {
                return true;
            }
        }
        return false;
    }
};

struct LeveFontProvider::Fallbacks {
    std::vector<FallbackFont> fonts;
    //! The families as Qt's database keeps them (QFontDatabasePrivate::family: by name, case apart), each with its fonts in
    //! the order Qt registered them, and the writing systems of all of them (QtFontFamily::writingSystems)
    struct Family {
        std::string name;
        std::vector<const FallbackFont*> fonts;
        uint64_t writingSystems = 0;
    };
    std::vector<Family> families;

    const FallbackFont* byPath(const std::string& path) const
    {
        for (const FallbackFont& font : fonts) {
            if (font.path == path) {
                return &font;
            }
        }
        return nullptr;
    }

    //! familySupportsWritingSystem: a Chinese text takes a Chinese or Japanese font
    static bool supports(const Family& family, int ws)
    {
        if (ws >= WS_SIMPLIFIED_CHINESE && ws <= WS_JAPANESE) {
            return (family.writingSystems >> WS_SIMPLIFIED_CHINESE) & 0x7;
        }
        return (family.writingSystems >> ws) & 1;
    }

    //! The font of a family Qt loads for a style (bestStyle: the weight's distance in tens, an italic not matched
    //! weighing 0x1000), or nullptr when the database has not got the family.
    const FallbackFont* styled(const std::string& family, bool bold, bool italic) const
    {
        for (const Family& f : families) {
            if (f.name != family) {
                continue;
            }
            const FallbackFont* best = nullptr;
            int distance = 0xffff;
            for (const FallbackFont* font : f.fonts) {
                int d = std::abs(((bold ? 700 : 400) - font->weight) / 10);
                if (font->italic != italic) {
                    d += 0x1000;
                }
                if (d < distance) {
                    best = font;
                    distance = d;
                }
            }
            return best;
        }
        return nullptr;
    }

    //! QFontDatabase's fallbacksForFamily: the families that support the writing system (every one for Any), those with
    //! a font of the text's style first, each once per font; then DejaVu Sans when it was left out
    std::vector<std::string> list(const std::string& family, bool italic, int ws) const
    {
        std::vector<std::string> preferred;
        std::vector<std::string> others;
        for (const Family& f : families) {
            if (ws != WS_ANY && !supports(f, ws)) {
                continue;
            }
            for (const FallbackFont* font : f.fonts) {
                (font->italic == italic ? preferred : others).push_back(f.name);
            }
        }
        preferred.insert(preferred.end(), others.begin(), others.end());
        static const std::string dejaVu = "DejaVu Sans";
        if (family != dejaVu && std::find(preferred.begin(), preferred.end(), dejaVu) != preferred.end()) {
            return preferred;
        }
        if (family != dejaVu) {
            preferred.push_back(dejaVu);
        }
        return preferred;
    }
};

// Here, where Fallbacks is whole (the unique_ptr that holds it)
LeveFontProvider::LeveFontProvider() = default;
LeveFontProvider::~LeveFontProvider() = default;

//! The prototype's fonts, from fonts/fallback.txt (tools/leve/fallback-fonts.mjs): a line per font file, tab-separated:
//! its path in res/, its family, "b" and "i" when bold and italic, its weight, its writing systems as a hexadecimal mask,
//! the scripts of its GSUB table, and its characters as coverage.txt has them. Read once; nullptr without the file.
const LeveFontProvider::Fallbacks* LeveFontProvider::fallbacks() const
{
    if (m_fallbacksRead) {
        return m_fallbacks.get();
    }
    m_fallbacksRead = true;
    const io::path_t listPath(":/fonts/fallback.txt");
    io::File list(listPath);
    if (!io::File::exists(listPath) || !list.open(io::IODevice::ReadOnly)) {
        LOGE() << "no list of the fonts to fall back to: " << listPath;
        return nullptr;
    }
    const ByteArray bytes = list.readAll();
    const std::string text(reinterpret_cast<const char*>(bytes.constData()), bytes.size());
    auto fallbacks = std::make_unique<Fallbacks>();
    for (size_t at = 0; at < text.size();) {
        const size_t end = std::min(text.find('\n', at), text.size());
        const std::string line = text.substr(at, end - at);
        at = end + 1;
        std::vector<std::string> fields;
        for (size_t from = 0;;) {
            const size_t tab = line.find('\t', from);
            fields.push_back(line.substr(from, tab == std::string::npos ? std::string::npos : tab - from));
            if (tab == std::string::npos) {
                break;
            }
            from = tab + 1;
        }
        if (fields.size() != 7) {
            continue;
        }
        FallbackFont font;
        font.path = ":/" + fields[0];
        font.family = fields[1];
        font.bold = fields[2].find('b') != std::string::npos;
        font.italic = fields[2].find('i') != std::string::npos;
        font.weight = std::atoi(fields[3].c_str());
        font.writingSystems = std::strtoull(fields[4].c_str(), nullptr, 16);
        for (size_t from = 0; from + 4 <= fields[5].size(); from += 5) {
            const std::string& t = fields[5];
            font.gsubScripts.push_back(HB_TAG(t[from], t[from + 1], t[from + 2], t[from + 3]));
        }
        unsigned long after = 0;
        for (const char* p = fields[6].c_str();;) {
            char* next = nullptr;
            const unsigned long first = after + std::strtoul(p, &next, 16);
            if (next == p) {
                break;
            }
            unsigned long last = first;
            if (*next == '+') {
                p = next + 1;
                last += std::strtoul(p, &next, 16);
            }
            font.chars.emplace_back(static_cast<char32_t>(first), static_cast<char32_t>(last));
            after = last + 1;
            p = next;
        }
        fallbacks->fonts.push_back(std::move(font));
    }
    for (const FallbackFont& font : fallbacks->fonts) {
        auto lower = [](std::string s) {
            std::transform(s.begin(), s.end(), s.begin(), [](unsigned char c) { return static_cast<char>(std::tolower(c)); });
            return s;
        };
        auto it = std::find_if(fallbacks->families.begin(), fallbacks->families.end(),
                               [&font](const Fallbacks::Family& f) { return f.name == font.family; });
        if (it == fallbacks->families.end()) {
            const std::string key = lower(font.family);
            auto pos = std::find_if(fallbacks->families.begin(), fallbacks->families.end(),
                                    [&](const Fallbacks::Family& f) { return lower(f.name) > key; });
            it = fallbacks->families.insert(pos, Fallbacks::Family { font.family, {}, 0 });
        }
        it->fonts.push_back(&font);
        it->writingSystems |= font.writingSystems;
    }
    m_fallbacks = std::move(fallbacks);
    return m_fallbacks.get();
}

//! A text measured as Qt measures it: its items (QTextEngine::itemize), each made of the pieces that come from one
//! font (QTextEngine::shapeText's itemBoundaries), each shaped by itself.
struct LeveFontProvider::Merged {
    struct Run {
        Face* face = nullptr;
        size_t from = 0; // the characters, as indices in the text
        size_t to = 0;
        std::vector<ShapedGlyph> glyphs;
    };
    std::vector<std::vector<Run> > items;
    std::vector<uint8_t> levels; // each item's bidi level
    Face* own = nullptr; // the text's font
};

namespace {
//! QFontDatabasePrivate::Script_Emoji, the script an emoji sequence's characters take (ISO 15924's Zsye, which no
//! character has): its font is found as Common's, and HarfBuzz shapes it as Common
constexpr hb_script_t EMOJI_SCRIPT = static_cast<hb_script_t>(HB_TAG('Z', 's', 'y', 'e'));

//! One item of QTextEngine::itemize: where it starts, its script and its bidi level
struct TextItem {
    size_t start = 0;
    hb_script_t script = HB_SCRIPT_COMMON;
    uint8_t level = 0;
};

//! QTextEngine::itemize, for a text with no format (QFontMetricsF, and QPainter::drawText on a device that is not a
//! widget: QPainter::begin sets Qt::LayoutDirectionAuto), as the Itemizer's generateScriptItems divides it: an item
//! ends where the bidi level, the script or the flags change, or at 4096 UTF-16 units.
//! - The level: QBidiAlgorithm (levebidi.cpp), the paragraph right to left when its first strong character is
//!   (item L2u3: "שלום 123" is "שלום " at level 1 and "123" at level 2).
//! - The script: QUnicodeTools::initScripts (Common, Inherited and Unknown join the script around them, those before
//!   the first script the one after them, and a mark its base, item L2u2), then Script_Emoji for the characters of
//!   an emoji sequence (the emoji segmenter, item L2u3); a "." stays in the item whatever its script.
//! - The flags: a line separator's (U+2028) are LineOrParagraphSeparator. A tab would be an item of its own, as wide as
//!   to the next tab stop, but no text reaches here with one: MuseScore makes it a space (TextBase::insert).
std::vector<TextItem> textItems(const std::u32string& text)
{
    const size_t n = text.size();
    std::vector<TextItem> items;
    if (!n) {
        return items;
    }
    // QUnicodeTools::initScripts: where each script starts
    hb_unicode_funcs_t* unicode = hb_unicode_funcs_get_default();
    std::vector<std::pair<size_t, hb_script_t> > scriptStarts;
    {
        hb_script_t script = HB_SCRIPT_COMMON;
        size_t start = 0;
        for (size_t i = 0; i < n; ++i) {
            const hb_script_t next = hb_unicode_script(unicode, text[i]);
            if (next == script || commonScript(next)) {
                continue;
            }
            if (commonScript(script)) {
                script = next;
                continue;
            }
            const hb_unicode_general_category_t category = hb_unicode_general_category(unicode, text[i]);
            if (category == HB_UNICODE_GENERAL_CATEGORY_NON_SPACING_MARK || category == HB_UNICODE_GENERAL_CATEGORY_SPACING_MARK
                || category == HB_UNICODE_GENERAL_CATEGORY_ENCLOSING_MARK) {
                continue;
            }
            scriptStarts.emplace_back(start, script);
            start = i;
            script = next;
        }
        scriptStarts.emplace_back(start, script);
    }

    char32_t highest = 0;
    for (char32_t u : text) {
        highest = std::max(highest, u);
    }
    // Every character that can be right to left, or start an isolate or an embedding, is from U+0590 on, and a line
    // separator and every emoji sequence has one from U+203C on (below it only [0-9#*©®] are emoji, and in a sequence
    // only with U+20E3 or U+FE0F): a text below U+0590 is in its script items
    if (highest < 0x0590 && n < 4096) {
        for (const auto& [start, script] : scriptStarts) {
            items.push_back({ start, script, 0 });
        }
        return items;
    }
    std::vector<hb_script_t> scripts(n, HB_SCRIPT_COMMON);
    for (size_t k = 0; k < scriptStarts.size(); ++k) {
        const size_t to = k + 1 < scriptStarts.size() ? scriptStarts[k + 1].first : n;
        std::fill(scripts.begin() + static_cast<std::ptrdiff_t>(scriptStarts[k].first), scripts.begin() + static_cast<std::ptrdiff_t>(to),
                  scriptStarts[k].second);
    }
    std::vector<uint8_t> levels(n, 0);
    if (highest >= 0x0590) {
        bidi::levels(text, bidi::isRightToLeft(text.data(), n), levels);
    }
    if (highest >= 0x203C) {
        const std::vector<bool> emoji = bidi::emojiSequences(text);
        for (size_t i = 0; i < n; ++i) {
            if (emoji[i]) {
                scripts[i] = EMOJI_SCRIPT;
            }
        }
    }
    auto separator = [&text](size_t i) { return text[i] == 0x2028; };

    size_t start = 0;
    size_t units = text[0] > 0xFFFF ? 2 : 1; // UTF-16 units from `start` up to the character before `i`
    for (size_t i = 1; i < n; ++i) {
        if (levels[i] == levels[start] && separator(i) == separator(start) && (scripts[i] == scripts[start] || text[i] == U'.')
            && units < 4096) {
            units += text[i] > 0xFFFF ? 2 : 1;
            continue;
        }
        items.push_back({ start, scripts[start], levels[start] });
        start = i;
        units = text[i] > 0xFFFF ? 2 : 1;
    }
    items.push_back({ start, scripts[start], levels[start] });
    return items;
}

//! The direction QTextEngine::shapeTextWithHarfbuzzNG shapes an item in: by its bidi level
hb_direction_t directionOf(uint8_t level)
{
    return level & 1 ? HB_DIRECTION_RTL : HB_DIRECTION_LTR;
}

//! The script it shapes an item with: Common for an emoji sequence (a script beyond QChar's)
hb_script_t shapingScript(hb_script_t script)
{
    return script == EMOJI_SCRIPT ? HB_SCRIPT_COMMON : script;
}
}

namespace {
//! QFontEngineMulti's test for a character the font has not got: no glyph (a no-break space and a tab take the space's)
//! and not one Qt never looks for elsewhere
bool lacks(LeveFontProvider::Face* fc, char32_t u);

//! QFontEngine::supportsScript for a font read
bool faceSupports(LeveFontProvider::Face* fc, hb_script_t script);
}

//! A text measured as Qt measures it, in its items, when that is not the same as measuring it whole with its font:
//! when it has more than one item (of more than one script, item L2u2, or bidi level or with an emoji sequence, item
//! L2u3), or one item HarfBuzz would shape in another direction than its level's, or a character of a script that
//! needs OpenType, which a font without that script in GSUB is not used for at all, or a character its font has not
//! got, which comes from another font (Qt's font merging, item L2d). False when it is measured whole, as the text's one
//! item.
bool LeveFontProvider::merge(const Font& f, const std::u32string& text, int sizeFactor, Merged& out) const
{
    if (text.empty() || m_probing) {
        return false;
    }
    Face* own = face(f, sizeFactor);
    if (!own) {
        return false;
    }
    hb_unicode_funcs_t* unicode = hb_unicode_funcs_get_default();
    bool needed = false;
    //! A font with QFont::NoFontMerging is a single engine: no other font, but the same script items
    for (size_t i = 0; i < text.size() && !f.noFontMerging(); ++i) {
        const char32_t u = text[i];
        if (lacks(own, u)
            || (u >= 0x0700 && requiresOpenType(hb_unicode_script(unicode, u)) && !faceSupports(own, hb_unicode_script(unicode, u)))) {
            needed = true;
            break;
        }
    }
    const std::vector<TextItem> items = textItems(text);
    const Fallbacks* fb = needed ? fallbacks() : nullptr;
    if (!fb) {
        //! One item, at the level of the direction HarfBuzz guesses from its script (the first character's that is not
        //! Common, as initScripts gives the item), is the whole text shaped as before
        if (items.size() < 2
            && (items.empty() || directionOf(items[0].level)
                == (hb_script_get_horizontal_direction(items[0].script) == HB_DIRECTION_RTL ? HB_DIRECTION_RTL : HB_DIRECTION_LTR))) {
            return false;
        }
        //! Item L2u2: QTextEngine measures each item by itself (shaped with its script and its level's direction, the
        //! whole text as context) and joins the items' boxes (boundingBox, tightBoundingBox), even when the text's font
        //! has every character: "Ωmega" is "Ω" (Greek) and "mega" (Latin), and its tight box is as high as the higher
        //! of the two.
        out.own = own;
        out.items.clear();
        out.levels.clear();
        for (size_t k = 0; k < items.size(); ++k) {
            Merged::Run run;
            run.face = own;
            run.from = items[k].start;
            run.to = k + 1 < items.size() ? items[k + 1].start : text.size();
            readsWholeFor(own, text, run.from, run.to);
            run.glyphs = own->shapeIn(text, run.from, run.to - run.from, shapingScript(items[k].script), directionOf(items[k].level));
            if (run.glyphs.empty()) {
                //! "If Harfbuzz returns zero glyphs, we have to manually add a missing glyph"
                ShapedGlyph missing;
                missing.dontPrint = true;
                run.glyphs.push_back(missing);
            }
            out.items.push_back({ std::move(run) });
            out.levels.push_back(items[k].level);
        }
        return true;
    }

    const std::string family = f.family().id().toStdString();
    const bool bold = f.bold();
    const bool italic = f.italic();
    std::map<const FallbackFont*, Face*> opened;
    auto faceOf = [&](const FallbackFont* font) -> Face* {
        auto it = opened.find(font);
        if (it == opened.end()) {
            it = opened.emplace(font, faceAt(font->path, font->italic, f, sizeFactor)).first;
        }
        return it->second;
    };

    out.own = own;
    out.items.clear();
    out.levels.clear();
    for (size_t k = 0; k < items.size(); ++k) {
        const size_t from = items[k].start;
        const size_t to = k + 1 < items.size() ? items[k + 1].start : text.size();
        const hb_script_t itemScript = items[k].script;
        //! QFontPrivate::engineForScript: Latin and the scripts before it take Common's font, whose list has every family.
        //! Item L2u3: an emoji sequence's (Script_Emoji) asks for a color font first, and the prototype has none: so the
        //! text's own font, with the list of every family (QFontDatabasePrivate::findFont's last pass), as Common's.
        const hb_script_t engineScript = commonScript(itemScript) || itemScript == HB_SCRIPT_LATIN || itemScript == EMOJI_SCRIPT
                                         ? HB_SCRIPT_COMMON : itemScript;
        const int ws = writingSystemOf(engineScript);

        //! QFontDatabasePrivate::findFont: a font without the script that needs OpenType gives its place to the first
        //! family of its list that has it (loadSingleEngine's supportsScript)
        Face* primary = own;
        std::string primaryFamily = family;
        if (requiresOpenType(engineScript) && !faceSupports(own, engineScript)) {
            for (const std::string& name : fb->list(family, italic, ws)) {
                const FallbackFont* font = fb->styled(name, bold, italic);
                if (font && font->supports(engineScript)) {
                    if (Face* replacement = faceOf(font)) {
                        primary = replacement;
                        primaryFamily = name;
                    }
                    break;
                }
            }
        }

        //! QFontEngineMulti::stringToCMap: each character the font has not got from the first font of the list that has it
        //! (each family's font for the style asked, QFontEngineMulti::loadEngine), a joiner after one from that one too
        const std::vector<std::string> names = fb->list(primaryFamily, italic, ws);
        std::vector<const FallbackFont*> list;
        list.reserve(names.size());
        for (const std::string& name : names) {
            list.push_back(fb->styled(name, bold, italic));
        }
        std::vector<Face*> engines(to - from, primary);
        int lastFallback = -1;
        for (size_t i = from; i < to; ++i) {
            const char32_t u = text[i];
            if (lastFallback >= 0 && (u == 0x200D || u == 0x200C)) {
                if (list[lastFallback]->has(u)) {
                    engines[i - from] = faceOf(list[lastFallback]);
                    continue;
                }
                lastFallback = -1;
            } else {
                lastFallback = -1;
            }
            if (!lacks(primary, u)) {
                continue;
            }
            for (size_t x = 0; x < list.size(); ++x) {
                if (list[x] && list[x]->has(u)) {
                    if (Face* fallback = faceOf(list[x])) {
                        engines[i - from] = fallback;
                        lastFallback = static_cast<int>(x);
                        break;
                    }
                }
            }
        }

        //! QTextEngine::shapeTextWithHarfbuzzNG: each piece shaped by its font, the item's script and its level's direction
        const hb_direction_t direction = directionOf(items[k].level);
        std::vector<Merged::Run> runs;
        for (size_t i = from; i < to;) {
            size_t j = i + 1;
            while (j < to && engines[j - from] == engines[i - from]) {
                ++j;
            }
            Merged::Run run;
            run.face = engines[i - from];
            run.from = i;
            run.to = j;
            readsWholeFor(run.face, text, i, j);
            run.glyphs = run.face->shapeIn(text, i, j - i, shapingScript(itemScript), direction);
            if (run.glyphs.empty()) {
                //! "If Harfbuzz returns zero glyphs, we have to manually add a missing glyph"
                ShapedGlyph missing;
                missing.dontPrint = true;
                run.glyphs.push_back(missing);
            }
            runs.push_back(std::move(run));
            i = j;
        }
        out.items.push_back(std::move(runs));
        out.levels.push_back(items[k].level);
    }
    return true;
}

namespace {
bool lacks(LeveFontProvider::Face* fc, char32_t u)
{
    if (ignorable(u) || fc->glyphIndex(u) != 0) {
        return false;
    }
    return !((u == 0x00A0 || u == 0x0009) && fc->glyphIndex(U' ') != 0);
}

bool faceSupports(LeveFontProvider::Face* fc, hb_script_t script)
{
    if (!requiresOpenType(script)) {
        return true;
    }
    const std::vector<hb_tag_t> tags = scriptTags(script);
    return hb_ot_layout_table_select_script(fc->file->hbFace, HB_OT_TAG_GSUB, static_cast<unsigned int>(tags.size()), tags.data(),
                                            nullptr, nullptr);
}

//! QFontEngineFT::boundingBox(glyphs): at least the line's height, and each glyph's box from a whole pixel
Metrics ftBoundingBox(LeveFontProvider::Face* fc, const std::vector<ShapedGlyph>& glyphs)
{
    Metrics m;
    m.y = -fc->ascent;
    m.height = fc->ascent + fc->descent;
    fixed_t xmax = 0;
    fixed_t ymax = 0;
    for (const ShapedGlyph& g : glyphs) {
        if (g.advance == 0 || g.dontPrint) {
            continue;
        }
        const GlyphBox& gb = fc->glyph(g.index);
        const fixed_t x = m.xoff + g.xOffset + fxFromPx(gb.x);
        const fixed_t y = g.yOffset - fxFromPx(gb.y);
        m.x = std::min(m.x, x);
        m.y = std::min(m.y, y);
        xmax = std::max(xmax, fxCeil(x) + fxFromPx(gb.width));
        ymax = std::max(ymax, fxCeil(y) + fxFromPx(gb.height));
        m.xoff += g.advance;
    }
    m.height = std::max(m.height, ymax - m.y);
    m.width = xmax - m.x;
    return m;
}

//! QFontEngineMulti::boundingBox(glyphs): each piece's box, joined as Qt joins them (the width is the last piece's, from
//! where it starts)
Metrics multiBoundingBox(const std::vector<LeveFontProvider::Merged::Run>& runs)
{
    Metrics overall;
    for (const LeveFontProvider::Merged::Run& run : runs) {
        const Metrics gm = ftBoundingBox(run.face, run.glyphs);
        overall.x = std::min(overall.x, gm.x);
        overall.y = std::min(overall.y, gm.y);
        overall.width = overall.xoff + gm.width;
        overall.height = std::max(overall.height + overall.y, gm.height + gm.y) - std::min(overall.y, gm.y);
        overall.xoff += gm.xoff;
    }
    return overall;
}

//! QFontEngine::tightBoundingBox, each glyph's box from its own font (QFontEngineMulti::boundingBox(glyph))
Metrics tightBoundingBox(const std::vector<LeveFontProvider::Merged::Run>& runs)
{
    Metrics overall;
    fixed_t xmax = 0;
    fixed_t ymax = 0;
    for (const LeveFontProvider::Merged::Run& run : runs) {
        for (const ShapedGlyph& g : run.glyphs) {
            if (g.advance == 0 || g.dontPrint) {
                continue;
            }
            const GlyphBox& gb = run.face->glyph(g.index);
            const fixed_t x = overall.xoff + g.xOffset + fxFromPx(gb.x);
            const fixed_t y = g.yOffset - fxFromPx(gb.y);
            overall.x = std::min(overall.x, x);
            overall.y = std::min(overall.y, y);
            xmax = std::max(xmax, fxCeil(x) + fxFromPx(gb.width));
            ymax = std::max(ymax, fxCeil(y) + fxFromPx(gb.height));
            overall.xoff += g.advance;
        }
    }
    overall.height = std::max(overall.height, ymax - overall.y);
    overall.width = xmax - overall.x;
    return overall;
}

//! QTextEngine::boundingBox and tightBoundingBox: the items' boxes, one after the other
Metrics joined(const LeveFontProvider::Merged& merged, bool tight)
{
    Metrics gm;
    for (const std::vector<LeveFontProvider::Merged::Run>& item : merged.items) {
        const Metrics m = tight ? tightBoundingBox(item) : multiBoundingBox(item);
        gm.x = std::min(gm.x, m.x + gm.xoff);
        gm.y = std::min(gm.y, m.y);
        gm.width = std::max(gm.width, m.width + gm.xoff);
        gm.height = std::max(gm.height, m.height);
        gm.xoff += m.xoff;
    }
    return gm;
}
}

//! Item L2d: a font with a copy cut to the Latin, Greek and Cyrillic scripts reads the whole font before it measures a
//! character of `text` from `from` to `to` that it has and the copy does not cover (faceFor's rule, for one piece).
void LeveFontProvider::readsWholeFor(Face* fc, const std::u32string& text, size_t from, size_t to) const
{
    if (!fc->file->isCut()) {
        return;
    }
    bool whole = fc->autohinted();
    for (size_t i = from; i < to && !whole; ++i) {
        whole = fc->glyphIndex(text[i]) != 0 && !fc->file->covers(text[i]);
    }
    if (!whole) {
        return;
    }
    for (const auto& [path, file] : m_files) {
        if (file.get() == fc->file) {
            openWhole(path, file.get());
            break;
        }
    }
}

//! Item L2d: the font a single character is measured with (QFontMetricsF::horizontalAdvance(QChar) and
//! boundingRect(QChar): the font of the character's script, QFontEngineMulti::glyphIndex)
LeveFontProvider::Face* LeveFontProvider::charFace(const Font& f, char32_t ucs4, int sizeFactor) const
{
    Merged merged;
    if (merge(f, std::u32string(1, ucs4), sizeFactor, merged) && !merged.items.empty() && !merged.items.front().empty()) {
        return merged.items.front().front().face;
    }
    return faceFor(f, ucs4, sizeFactor);
}

std::vector<LeveFontProvider::TextRun> LeveFontProvider::textRuns(const Font& f, const String& text) const
{
    std::vector<TextRun> runs;
    const std::u32string ucs4 = text.toStdU32String();
    std::vector<TextItem> items;
    //! Item L2k5: whether a face of Selawik standing for Segoe UI measures a character of `text` from `from` to `to` as
    //! Segoe UI's glyph that it has not nor composes ("other" in the table; not in an italic it imitates, which has none)
    auto other = [](Face* fc, char32_t u) {
        if (fc->oblique) {
            return false;
        }
        auto it = fc->file->segoeGlyphs.find(u);
        return it != fc->file->segoeGlyphs.end() && it->second.other;
    };
    auto drawsOther = [&](Face* fc, size_t from, size_t to) {
        return std::any_of(ucs4.begin() + static_cast<std::ptrdiff_t>(from), ucs4.begin() + static_cast<std::ptrdiff_t>(to),
                           [&](char32_t u) { return other(fc, u); });
    };
    Merged merged;
    if (!merge(f, ucs4, 1, merged)) {
        //! Item L2u3: a text that is one item right to left ("(שלום)", "שלום, עולם!") is one piece of the text's own
        //! font, so the page draws it right to left as Qt does, its glyphs in the text's order, and not in the direction
        //! the canvas gives the text's end ("!" on the right)
        if (!ucs4.empty() && !m_probing) {
            items = textItems(ucs4);
        }
        if (items.size() == 1 && (items[0].level & 1)) {
            TextRun piece;
            piece.length = text.size();
            piece.rtl = true;
            runs.push_back(piece);
            return runs;
        }
        //! Item L2k5: a text its font has whole, one item, with a character the page draws in another font: the text one
        //! run of its own font, cut into pieces below
        Face* own = items.size() == 1 ? face(f, 1) : nullptr;
        if (!own || !drawsOther(own, 0, ucs4.size())) {
            return runs;
        }
        merged.own = own;
        Merged::Run whole;
        whole.face = own;
        whole.to = ucs4.size();
        whole.glyphs = own->shape(ucs4);
        merged.items.push_back({ std::move(whole) });
        merged.levels.push_back(items[0].level);
    }
    //! Item L2k5: the font the page draws such a character with: the first of Qt's list that has it, as the web prototype
    //! takes a character its font has not got (merge, for the item's script), or none (the .notdef glyph). The page draws
    //! the file leve_font_file names for that font: its cut copy (item L2f) unless the copy lacks a character it draws.
    const Fallbacks* fb = nullptr;
    auto otherFont = [&](hb_script_t itemScript, char32_t u) -> const FallbackFont* {
        fb = fb ? fb : fallbacks();
        if (!fb) {
            return nullptr;
        }
        const hb_script_t script = commonScript(itemScript) || itemScript == HB_SCRIPT_LATIN || itemScript == EMOJI_SCRIPT
                                   ? HB_SCRIPT_COMMON : itemScript;
        for (const std::string& name : fb->list(f.family().id().toStdString(), f.italic(), writingSystemOf(script))) {
            const FallbackFont* font = fb->styled(name, f.bold(), f.italic());
            if (font && font->has(u)) {
                return font;
            }
        }
        return nullptr;
    };
    auto readsWholeToDraw = [this](const std::string& path, const std::u32string& chars) {
        auto it = m_files.find(path);
        if (it == m_files.end()) {
            fileFor(path, chars);
        } else if (it->second->isCut() && !it->second->coversAll(chars)) {
            openWhole(path, it->second.get());
        }
    };
    // UTF-16 offsets of the characters
    std::vector<size_t> utf16(ucs4.size() + 1, 0);
    for (size_t i = 0; i < ucs4.size(); ++i) {
        utf16[i + 1] = utf16[i] + (ucs4[i] > 0xFFFF ? 2 : 1);
    }
    auto fileOf = [this, &merged](Face* fc) {
        if (fc == merged.own) {
            return std::string();
        }
        for (const auto& [path, file] : m_files) {
            if (file.get() == fc->file) {
                return path.rfind(":/", 0) == 0 ? path.substr(2) : path;
            }
        }
        return std::string();
    };
    //! Item L2u3: the items as QPainter::drawText draws them, from the left (QTextEngine::bidiReorder), and in an item
    //! right to left its pieces from the right (QPainter::drawTextItem's loop for QFontEngineMulti)
    for (int k : bidi::visualOrder(merged.levels)) {
        const std::vector<Merged::Run>& item = merged.items[static_cast<size_t>(k)];
        const bool rtl = merged.levels[static_cast<size_t>(k)] & 1;
        const size_t first = runs.size();
        for (const Merged::Run& run : item) {
            // The characters whose cluster has the .notdef glyph (a cluster: its first character up to the next
            // cluster's, as indices in the text): no font has them, and they are drawn as that glyph
            std::vector<bool> notdef(run.to - run.from, false);
            std::vector<size_t> clusters;
            for (const ShapedGlyph& g : run.glyphs) {
                clusters.push_back(g.cluster);
            }
            std::sort(clusters.begin(), clusters.end());
            clusters.erase(std::unique(clusters.begin(), clusters.end()), clusters.end());
            for (const ShapedGlyph& g : run.glyphs) {
                if (g.index != 0 || g.dontPrint || g.cluster < run.from || g.cluster >= run.to) {
                    continue;
                }
                auto next = std::upper_bound(clusters.begin(), clusters.end(), g.cluster);
                const size_t end = next == clusters.end() ? run.to : std::min(*next, run.to);
                for (size_t c = g.cluster; c < end; ++c) {
                    notdef[c - run.from] = true;
                }
            }
            const std::string file = fileOf(run.face);
            //! Item L2k5: in a run of the text's own font (Selawik standing for Segoe UI, as Segoe UI shapes it, kerned
            //! across), each character it measures as Segoe UI's glyph and has not is drawn with its font (otherFont), or
            //! as the .notdef glyph, at that glyph's advance (`segoe`); the run's pieces after its first are drawn with
            //! it as one (`joined`). Left to right only, as the kerning (kernAsSegoe).
            const bool others = !rtl && run.face == merged.own && drawsOther(run.face, run.from, run.to);
            std::vector<bool> drawnOther(run.to - run.from, false);
            std::vector<std::string> otherFile(run.to - run.from);
            if (others) {
                if (items.empty()) {
                    items = textItems(ucs4);
                }
                const hb_script_t script = static_cast<size_t>(k) < items.size() ? items[static_cast<size_t>(k)].script : HB_SCRIPT_COMMON;
                for (size_t i = run.from; i < run.to; ++i) {
                    if (!other(run.face, ucs4[i])) {
                        continue;
                    }
                    drawnOther[i - run.from] = true;
                    const FallbackFont* font = otherFont(script, ucs4[i]);
                    if (font) {
                        otherFile[i - run.from] = font->path;
                    } else {
                        notdef[i - run.from] = true;
                    }
                }
            }
            for (size_t i = run.from; i < run.to;) {
                const size_t at = i - run.from;
                size_t j = i + 1;
                while (j < run.to && notdef[j - run.from] == notdef[at] && drawnOther[j - run.from] == drawnOther[at]
                       && otherFile[j - run.from] == otherFile[at]) {
                    ++j;
                }
                TextRun piece;
                piece.start = utf16[i];
                piece.length = utf16[j] - utf16[i];
                piece.file = file;
                piece.notdef = notdef[at];
                piece.rtl = rtl;
                if (drawnOther[at]) {
                    piece.segoe = true;
                    if (!otherFile[at].empty()) {
                        readsWholeToDraw(otherFile[at], std::u32string(ucs4.begin() + static_cast<std::ptrdiff_t>(i),
                                                                       ucs4.begin() + static_cast<std::ptrdiff_t>(j)));
                        piece.file = otherFile[at].rfind(":/", 0) == 0 ? otherFile[at].substr(2) : otherFile[at];
                    } else {
                        piece.file.clear();
                    }
                }
                piece.joined = others && i > run.from;
                runs.push_back(piece);
                i = j;
            }
        }
        if (rtl) {
            std::reverse(runs.begin() + static_cast<std::ptrdiff_t>(first), runs.end());
        }
    }
    return runs;
}

std::set<std::string> LeveFontProvider::fallbackFiles(const std::string& path, bool bold, bool italic, const String& text) const
{
    return fallbackFilesOf(path, bold, italic, text.toStdU32String());
}

//! The guess (leve_wanted_files) of the fonts a text falls back to, by the character maps in fonts/fallback.txt: only for
//! a text with a character beyond Latin Extended-B, whose font is one of the prototype's (the others' maps are not there).
std::set<std::string> LeveFontProvider::fallbackFilesOf(const std::string& path, bool bold, bool italic, const std::u32string& text) const
{
    std::set<std::string> files;
    if (std::none_of(text.begin(), text.end(), [](char32_t u) { return u >= 0x0250; })) {
        return files;
    }
    const Fallbacks* fb = fallbacks();
    if (!fb) {
        return files;
    }
    files.insert(":/fonts/fallback.txt");
    const FallbackFont* own = fb->byPath(path);
    if (!own) {
        return files;
    }
    //! Item L3q4: each character in the script of its item, as the layout finds its font (a Common character takes the
    //! script around it: the "♩" of "Привет ♩ World" is Cyrillic's, whose list has DejaVu Sans first)
    const std::vector<TextItem> items = textItems(text);
    std::map<const FallbackFont*, std::u32string> taken;
    for (size_t k = 0, at = 0; at < text.size(); ++at) {
        while (k + 1 < items.size() && items[k + 1].start <= at) {
            ++k;
        }
        const char32_t u = text[at];
        const hb_script_t script = items.empty() ? HB_SCRIPT_COMMON : items[k].script;
        const hb_script_t engineScript = commonScript(script) || script == HB_SCRIPT_LATIN || script == EMOJI_SCRIPT
                                         ? HB_SCRIPT_COMMON : script;
        const int ws = writingSystemOf(engineScript);
        const FallbackFont* primary = own;
        if (requiresOpenType(engineScript) && !own->supports(engineScript)) {
            for (const std::string& name : fb->list(own->family, italic, ws)) {
                const FallbackFont* font = fb->styled(name, bold, italic);
                if (font && font->supports(engineScript)) {
                    primary = font;
                    break;
                }
            }
        }
        if (ignorable(u) || primary->has(u)) {
            taken[primary] += u;
            continue;
        }
        for (const std::string& name : fb->list(primary->family, italic, ws)) {
            const FallbackFont* font = fb->styled(name, bold, italic);
            if (font && font->has(u)) {
                taken[font] += u;
                break;
            }
        }
    }
    for (const auto& [font, chars] : taken) {
        if (font != own) {
            files.insert(fileFor(font->path, chars));
        }
    }
    return files;
}

bool LeveFontProvider::fallbackFileStyle(const std::string& path, bool& bold, bool& italic) const
{
    const Fallbacks* fb = fallbacks();
    const FallbackFont* font = fb ? fb->byPath(":/" + path) : nullptr;
    if (!font) {
        return false;
    }
    bold = font->bold;
    italic = font->italic;
    return true;
}

double LeveFontProvider::lineSpacing(const Font& f) const
{
    Face* fc = face(f);
    return fc ? toPx(fc->leading + fc->ascent + fc->descent) : 0.0;
}

double LeveFontProvider::height(const Font& f) const
{
    Face* fc = face(f);
    return fc ? toPx(fc->ascent + fc->descent) : 0.0;
}

double LeveFontProvider::ascent(const Font& f) const
{
    Face* fc = face(f);
    return fc ? toPx(fc->ascent) : 0.0;
}

double LeveFontProvider::descent(const Font& f) const
{
    Face* fc = face(f);
    return fc ? toPx(fc->descent) : 0.0;
}

//! QFontEngineFT::xHeight
double LeveFontProvider::xHeight(const Font& f) const
{
    Face* fc = faceFor(f, U'x');
    if (!fc) {
        return 0.0;
    }
    FT_Face ft = fc->file->face;
    TT_OS2* os2 = static_cast<TT_OS2*>(FT_Get_Sfnt_Table(ft, FT_SFNT_OS2));
    if (os2 && os2->sxHeight && ft->units_per_EM) {
        //! QFixed(sxHeight * y_ppem) / emSquareSize: a division rounded to 1/64
        const long long a = static_cast<long long>(os2->sxHeight) * fc->pixelSize * 64;
        const long long b = static_cast<long long>(ft->units_per_EM) * 64;
        return toPx(static_cast<fixed_t>(((a << 6) + (b >> 1)) / b));
    }
    return static_cast<double>(fc->glyph(fc->glyphIndex(U'x')).height);
}

//! QFontProvider asks the whole-number QFontMetrics here; QFontEngineFT::capHeight
double LeveFontProvider::capHeight(const Font& f) const
{
    Face* fc = faceFor(f, U'H');
    if (!fc) {
        return 0.0;
    }
    fc->file->setPixelSize(fc->pixelSize);
    FT_Face ft = fc->file->face;
    TT_OS2* os2 = static_cast<TT_OS2*>(FT_Get_Sfnt_Table(ft, FT_SFNT_OS2));
    if (os2 && os2->version != 0xFFFF && os2->version >= 2) {
        fixed_t value = FT_MulFix(os2->sCapHeight, ft->size->metrics.y_scale);
        return static_cast<double>((value + 32) >> 6);
    }
    return static_cast<double>(fc->glyph(fc->glyphIndex(U'H')).height);
}

//! QFontProvider::inFont: the character has a glyph, and the glyph has a shape
bool LeveFontProvider::inFont(const Font& f, char32_t ucs4) const
{
    Face* fc = faceFor(f, ucs4);
    if (!fc) {
        //! Item L2q: while leve_wanted_files probes, a font not downloaded yet is taken as having the character, so
        //! the reading does not ask the fallback font for it (TextFragment::resolveFallback): Guitar Pro's reading
        //! asked Bravura Text (500 KB) for what Leland Text has. The guess finds the characters fonts lack by itself.
        return m_probing;
    }
    unsigned int index = fc->glyphIndex(ucs4);
    if (index == 0) {
        return false;
    }
    const GlyphBox& box = fc->glyph(index);
    return box.width > 0 && box.height > 0;
}

//! Item L7g: a font, by each of its fields, and a text, for the measures kept (m_advances and the others). The family
//! as it is written (resolve tells the files by it), and the text's UTF-16 as it is.
static std::u16string measureKey(const Font& f, const String& string)
{
    std::u16string key = f.family().id().toStdU16String();
    key += u'\0';
    const auto put = [&key](const void* value, size_t size) {
        char16_t units[8] = {};
        std::memcpy(units, value, size);
        key.append(units, (size + 1) / 2);
    };
    const double pointSize = f.pointSizeF();
    const int numbers[] = { static_cast<int>(f.type()), f.pixelSize(), static_cast<int>(f.weight()), static_cast<int>(f.hinting()),
                            (f.bold() ? 1 : 0) | (f.italic() ? 2 : 0) | (f.underline() ? 4 : 0) | (f.strike() ? 8 : 0)
                            | (f.noFontMerging() ? 16 : 0) | (Font::g_disableFontMerging ? 32 : 0) };
    put(&pointSize, sizeof(pointSize));
    for (const int number : numbers) {
        put(&number, sizeof(number));
    }
    key += string.toStdU16String();
    return key;
}

//! Item L7g: the measure kept for `key`, or `measure()` kept. At most so many texts, for the memory: past them, they
//! are measured again.
template<typename T, typename Measure>
static T remembered(std::unordered_map<std::u16string, T>& kept, bool probing, const Font& f, const String& string, Measure measure)
{
    if (probing) {
        return measure();
    }
    std::u16string key = measureKey(f, string);
    auto it = kept.find(key);
    if (it != kept.end()) {
        return it->second;
    }
    const T value = measure();
    if (kept.size() >= 8192) {
        kept.clear();
    }
    kept.emplace(std::move(key), value);
    return value;
}

double LeveFontProvider::horizontalAdvance(const Font& f, const String& string) const
{
    return remembered(m_advances, m_probing, f, string, [&]() { return measureAdvance(f, string); });
}

RectF LeveFontProvider::boundingRect(const Font& f, const String& string) const
{
    return remembered(m_boundingRects, m_probing, f, string, [&]() { return measureBoundingRect(f, string); });
}

RectF LeveFontProvider::tightBoundingRect(const Font& f, const String& string) const
{
    return remembered(m_tightRects, m_probing, f, string, [&]() { return measureTightBoundingRect(f, string); });
}

//! QFontMetricsF::horizontalAdvance(QString): QTextEngine::width
double LeveFontProvider::measureAdvance(const Font& f, const String& string) const
{
    const std::u32string ucs4 = string.toStdU32String();
    Merged merged;
    if (merge(f, ucs4, 1, merged)) {
        //! QTextEngine::width: every glyph's advance but the hidden ones'
        fixed_t width = 0;
        for (const std::vector<Merged::Run>& item : merged.items) {
            for (const Merged::Run& run : item) {
                for (const ShapedGlyph& g : run.glyphs) {
                    if (!g.dontPrint) {
                        width += g.advance;
                    }
                }
            }
        }
        return toPx(width);
    }
    Face* fc = faceFor(f, ucs4);
    if (!fc) {
        return 0.0;
    }
    fixed_t width = 0;
    for (const ShapedGlyph& g : fc->shape(string)) {
        if (!g.dontPrint) {
            width += g.advance;
        }
    }
    return toPx(width);
}

//! QFontMetricsF::horizontalAdvance(QChar)
double LeveFontProvider::horizontalAdvance(const Font& f, char32_t ucs4) const
{
    if (ucs4 > 0xFFFF) {
        return horizontalAdvance(f, String::fromUcs4(ucs4));
    }
    Face* fc = charFace(f, ucs4, 1);
    return fc ? toPx(fc->advance(fc->glyphIndex(ucs4))) : 0.0;
}

namespace {
struct TextBox {
    bool any = false;
    fixed_t x = 0;
    fixed_t y = 0;
    fixed_t xmax = 0;
    fixed_t ymax = 0;
};
}

//! The loop shared by QFontEngineFT::boundingBox(glyphs) and QFontEngine::tightBoundingBox.
//! Qt rounds each glyph's place up to a whole pixel before adding its width (x.ceil()), and so does this.
//! "If shaping has found this should be ignored, ignore it": a glyph without advance or hidden, and its advance too.
static TextBox textBox(LeveFontProvider::Face* fc, const std::vector<ShapedGlyph>& glyphs)
{
    TextBox box;
    fixed_t xoff = 0;
    for (const ShapedGlyph& g : glyphs) {
        if (g.advance == 0 || g.dontPrint) {
            continue;
        }
        const GlyphBox& gb = fc->glyph(g.index);
        const fixed_t x = xoff + g.xOffset + fxFromPx(gb.x);
        const fixed_t y = g.yOffset - fxFromPx(gb.y);
        if (!box.any) {
            box.x = x;
            box.y = y;
            box.any = true;
        } else {
            box.x = std::min(box.x, x);
            box.y = std::min(box.y, y);
        }
        box.xmax = std::max(box.xmax, fxCeil(x) + fxFromPx(gb.width));
        box.ymax = std::max(box.ymax, fxCeil(y) + fxFromPx(gb.height));
        xoff += g.advance;
    }
    return box;
}

//! QFontMetricsF::boundingRect(QString): QFontEngineFT::boundingBox(glyphs), at least one line high
RectF LeveFontProvider::measureBoundingRect(const Font& f, const String& string) const
{
    const std::u32string ucs4 = string.toStdU32String();
    Merged merged;
    if (merge(f, ucs4, 1, merged)) {
        const Metrics gm = joined(merged, false);
        if (gm.x == METRICS_UNSET) {
            return RectF();
        }
        return RectF(toPx(gm.x), toPx(gm.y), toPx(gm.width), toPx(gm.height));
    }
    Face* fc = faceFor(f, ucs4);
    if (!fc || string.isEmpty()) {
        return RectF();
    }
    TextBox box = textBox(fc, fc->shape(string));
    if (!box.any) {
        return RectF();
    }
    const fixed_t y = std::min(-fc->ascent, box.y);
    const fixed_t height = std::max(fc->ascent + fc->descent, box.ymax - y);
    return RectF(toPx(box.x), toPx(y), toPx(box.xmax - box.x), toPx(height));
}

RectF LeveFontProvider::boundingRect(const Font& f, char32_t ucs4) const
{
    if (ucs4 > 0xFFFF) {
        return boundingRect(f, String::fromUcs4(ucs4));
    }

    if (f.type() == Font::Type::MusicSymbol || f.type() == Font::Type::MusicSymbolText) {
        //! QFontProvider::boundingRect: the outline's own box, on a font four times larger (QPainterPath's, item L6l3)
        Face* fc = faceFor(f, ucs4, SYMBOL_UPSCALING);
        if (!fc) {
            return RectF();
        }
        RectF r = fc->qtPathBox(fc->glyphIndex(ucs4));
        const double k = 1.0 / SYMBOL_UPSCALING;
        return RectF(r.x() * k, r.y() * k, r.width() * k, r.height() * k);
    }

    //! QFontMetricsF::boundingRect(QChar): QFontEngineFT::boundingBox(glyph)
    Face* fc = charFace(f, ucs4, 1);
    if (!fc) {
        return RectF();
    }
    const GlyphBox& box = fc->glyph(fc->glyphIndex(ucs4));
    return RectF(box.x, -box.y, box.width, box.height);
}

//! QFontMetricsF::tightBoundingRect: QFontEngine::tightBoundingBox
RectF LeveFontProvider::measureTightBoundingRect(const Font& f, const String& string) const
{
    const std::u32string ucs4 = string.toStdU32String();
    Merged merged;
    if (merge(f, ucs4, 1, merged)) {
        const Metrics gm = joined(merged, true);
        if (gm.x == METRICS_UNSET || gm.width <= 0 || gm.height <= 0) {
            //! QFontProvider drops a rectangle that is not valid
            return RectF();
        }
        return RectF(toPx(gm.x), toPx(gm.y), toPx(gm.width), toPx(gm.height));
    }
    Face* fc = faceFor(f, ucs4);
    if (!fc || string.isEmpty()) {
        return RectF();
    }
    TextBox box = textBox(fc, fc->shape(string));
    const fixed_t width = box.xmax - box.x;
    const fixed_t height = box.ymax - box.y;
    if (!box.any || width <= 0 || height <= 0) {
        //! QFontProvider drops a rectangle that is not valid
        return RectF();
    }
    return RectF(toPx(box.x), toPx(box.y), toPx(width), toPx(height));
}

//! Item L2f: measures with the cut copy of a font and with the whole font, as the layout measures, and counts what
//! differs: for every covered character the whole font has (and one in seven of the covered ones it has not got,
//! below U+30000), the glyph and its box and advances at sizes from 6 to 1000 pixels, with no hinting and with the
//! font's own where FreeType hints (64 pixels and below; a face FreeType autohints reads the whole font, so it is not
//! measured here: Face::autohinted), slanted or not, and the outline's box; the line metrics at each size; and,
//! shaped, each character alone, and before and after each of the characters most texts have (ASCII, Latin-1, the
//! combining marks, the quotes and dashes). The first differences found are listed. tools/leve/text-subsets.mjs runs it
//! after each build.
std::string LeveFontProvider::checkCut(const std::string& cutPath, const std::string& wholePath)
{
    File cut;
    File whole;
    if (!cut.load(cutPath) || !cut.isCut() || !whole.load(wholePath)) {
        return "{\"cut\": false}";
    }
    std::vector<char32_t> chars;
    size_t without = 0;
    for (const auto& [first, last] : cut.covered) {
        for (char32_t u = first; u <= last; ++u) {
            if (FT_Get_Char_Index(whole.face, u) != 0 || (u < 0x30000 && ++without % 7 == 0)) {
                chars.push_back(u);
            }
        }
    }
    std::vector<char32_t> partners;
    for (char32_t u = 0x20; u < 0x0370; ++u) {
        if ((u < 0x7F || u >= 0xA0) && (u < 0x0100 || u >= 0x0300) && FT_Get_Char_Index(whole.face, u) != 0) {
            partners.push_back(u);
        }
    }
    for (char32_t u : { 0x2013, 0x2014, 0x2018, 0x2019, 0x201C, 0x201D, 0x2026, 0x266D, 0x266F }) {
        partners.push_back(u);
    }

    size_t measures = 0;
    size_t differing = 0;
    size_t pairs = 0;
    std::string list;
    auto check = [&](bool same, const char* what, const std::u32string& text, int px, Hint hint, bool oblique) {
        ++measures;
        if (!same && differing++ < 10) {
            list += std::string(list.empty() ? "" : "; ") + what + " at " + std::to_string(px) + " px, hinting "
                     + std::to_string(static_cast<int>(hint)) + (oblique ? ", slanted" : "") + ":";
            for (char32_t u : text) {
                char code[16];
                std::snprintf(code, sizeof(code), " U+%04X", static_cast<unsigned>(u));
                list += code;
            }
        }
    };
    auto faceOf = [](File& file, int px, Hint hint, bool oblique) {
        auto fc = std::make_unique<Face>();
        fc->file = &file;
        fc->pixelSize = px;
        fc->hint = hint;
        fc->oblique = oblique;
        fc->open();
        return fc;
    };
    auto sameShape = [](const std::vector<ShapedGlyph>& a, const std::vector<ShapedGlyph>& b) {
        return std::equal(a.begin(), a.end(), b.begin(), b.end(), [](const ShapedGlyph& x, const ShapedGlyph& y) {
            return x.index == y.index && x.advance == y.advance && x.xOffset == y.xOffset && x.yOffset == y.yOffset
                   && x.dontPrint == y.dontPrint;
        });
    };
    auto sameRect = [](const RectF& a, const RectF& b) {
        return a.x() == b.x() && a.y() == b.y() && a.width() == b.width() && a.height() == b.height();
    };
    auto measure = [&](int px, Hint hint, bool oblique, bool outlines, bool shapes) {
        auto a = faceOf(cut, px, hint, oblique);
        auto b = faceOf(whole, px, hint, oblique);
        if (a->autohinted()) {
            return;
        }
        check(a->ascent == b->ascent && a->descent == b->descent && a->leading == b->leading, "line metrics", U"", px, hint, oblique);
        for (char32_t u : chars) {
            const std::u32string text(1, u);
            const unsigned int ia = a->glyphIndex(u);
            const unsigned int ib = b->glyphIndex(u);
            check(ia == ib, "glyph", text, px, hint, oblique);
            const GlyphBox& ga = a->glyph(ia);
            const GlyphBox& gb = b->glyph(ib);
            check(ga.linearAdvance == gb.linearAdvance && ga.advancePx == gb.advancePx && ga.x == gb.x && ga.y == gb.y
                  && ga.width == gb.width && ga.height == gb.height, "glyph box", text, px, hint, oblique);
            if (outlines) {
                check(sameRect(a->outlineBox(ia), b->outlineBox(ib)), "outline", text, px, hint, oblique);
            }
            if (shapes) {
                check(sameShape(a->shape(text), b->shape(text)), "shaped", text, px, hint, oblique);
            }
        }
        if (!shapes) {
            return;
        }
        for (char32_t u : chars) {
            for (char32_t v : partners) {
                for (const std::u32string& text : { std::u32string { u, v }, std::u32string { v, u } }) {
                    ++pairs;
                    check(sameShape(a->shape(text), b->shape(text)), "shaped", text, px, hint, oblique);
                }
            }
        }
    };

    for (int px : { 6, 8, 10, 12, 14, 16, 20, 24, 28, 32, 40, 48, 56, 64 }) {
        for (Hint hint : { Hint::None, Hint::Light, Hint::Full }) {
            measure(px, hint, false, false, false);
        }
    }
    for (int px : { 65, 83, 100, 133, 200, 250, 333, 500, 664, 1000 }) {
        measure(px, Hint::Full, false, px == 664, false);
    }
    measure(166, Hint::None, false, true, true);
    measure(166, Hint::Full, false, false, true);
    measure(40, Hint::Full, true, false, false);
    measure(166, Hint::Full, true, true, false);

    std::string escaped;
    for (char c : list) {
        escaped += c == '"' || c == '\\' ? std::string("\\") + c : std::string(1, c);
    }
    return "{\"cut\": true, \"characters\": " + std::to_string(chars.size()) + ", \"pairs\": " + std::to_string(pairs)
           + ", \"measures\": " + std::to_string(measures) + ", \"differing\": " + std::to_string(differing)
           + ", \"differences\": \"" + escaped + "\"}";
}
}
