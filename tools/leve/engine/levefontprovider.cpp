/*
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * See levefontprovider.h. All sizes inside are FreeType's 26.6 fixed point (1/64 pixel) unless named "px".
 */
#include "levefontprovider.h"

#include <algorithm>
#include <cmath>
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

//! One font file: FreeType's and HarfBuzz's view of it, shared by every size.
struct LeveFontProvider::File {
    ByteArray data;
    FT_Face face = nullptr;
    hb_face_t* hbFace = nullptr;
    int currentPixelSize = 0;

    ~File()
    {
        if (hbFace) {
            hb_face_destroy(hbFace);
        }
        if (face) {
            FT_Done_Face(face);
        }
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

    //! QFontEngineFT::supportsHorizontalSubPixelPositions and shouldUseDesignMetrics
    bool designMetrics() const { return hint != Hint::Full; }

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
        std::vector<ShapedGlyph> result;
        std::u32string ucs4 = text.toStdU32String();
        if (ucs4.empty()) {
            return result;
        }

        hb_buffer_t* buffer = hb_buffer_create();
        hb_buffer_add_utf32(buffer, reinterpret_cast<const uint32_t*>(ucs4.data()), static_cast<int>(ucs4.size()), 0, -1);
        hb_buffer_guess_segment_properties(buffer);

        const hb_feature_t kerning = { HB_TAG('k', 'e', 'r', 'n'), 1, HB_FEATURE_GLOBAL_START, HB_FEATURE_GLOBAL_END };
        static const char* shapers[] = { "ot", "fallback", nullptr };
        hb_shape_full(hbFont, buffer, &kerning, 1, shapers);
        if (HB_DIRECTION_IS_BACKWARD(hb_buffer_get_direction(buffer))) {
            hb_buffer_reverse(buffer);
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
};

static hb_position_t hbAdvance(hb_font_t*, void* fontData, hb_codepoint_t glyph, void*)
{
    return static_cast<hb_position_t>(static_cast<LeveFontProvider::Face*>(fontData)->advance(glyph));
}

LeveFontProvider::LeveFontProvider() = default;
LeveFontProvider::~LeveFontProvider() = default;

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

void LeveFontProvider::startProbe()
{
    m_probing = true;
    m_probed.clear();
}

std::set<std::string> LeveFontProvider::stopProbe()
{
    m_probing = false;
    return std::move(m_probed);
}

const muse::ByteArray* LeveFontProvider::fileData(const std::string& path) const
{
    auto it = m_files.find(path);
    if (it == m_files.end() || !it->second->face) {
        return nullptr;
    }
    return &it->second->data;
}

LeveFontProvider::Face* LeveFontProvider::face(const Font& f, int sizeFactor) const
{
    Resolved resolved = resolve(f.family().id(), f.bold(), f.italic(), f.type());
    const std::string path = resolved.path.toStdString();
    const int pixelSize = pixelSizeOf(f, sizeFactor);
    const Hint hint = hintOf(f);
    const bool oblique = f.italic() && !resolved.italic;

    std::string id = path + "|" + std::to_string(pixelSize) + "|" + std::to_string(static_cast<int>(hint)) + (oblique ? "|o" : "|");
    auto it = m_faces.find(id);
    if (it != m_faces.end()) {
        return it->second.get();
    }

    if (m_probing && f.type() != Font::Type::MusicSymbol && m_files.find(path) == m_files.end()) {
        m_probed.insert(path);
        return nullptr;
    }

    std::unique_ptr<File>& file = m_files[path];
    if (!file) {
        file = std::make_unique<File>();
        io::File source(resolved.path);
        if (source.open(io::IODevice::ReadOnly)) {
            file->data = source.readAll();
        }
        if (FT_New_Memory_Face(ftLibrary(), reinterpret_cast<const FT_Byte*>(file->data.constData()),
                               static_cast<FT_Long>(file->data.size()), 0, &file->face) != 0) {
            LOGE() << "cannot read the font file: " << path;
            file->face = nullptr;
        } else {
            hb_blob_t* blob = hb_blob_create(reinterpret_cast<const char*>(file->data.constData()),
                                             static_cast<unsigned int>(file->data.size()),
                                             HB_MEMORY_MODE_READONLY, nullptr, nullptr);
            file->hbFace = hb_face_create(blob, 0);
            hb_blob_destroy(blob);
        }
    }
    if (!file->face) {
        return nullptr;
    }

    std::unique_ptr<Face> created = std::make_unique<Face>();
    created->file = file.get();
    created->pixelSize = pixelSize;
    created->hint = hint;
    created->oblique = oblique;

    //! hb_qt_font_get_for_engine: the font's own tables, Qt's advances, the size in 26.6 pixels
    hb_font_t* base = hb_font_create(file->hbFace);
    hb_ot_font_set_funcs(base);
    hb_font_set_scale(base, pixelSize * 64, pixelSize * 64);
    hb_font_set_ppem(base, pixelSize, pixelSize);
    created->hbFont = hb_font_create_sub_font(base);
    hb_font_destroy(base);
    created->hbFuncs = hb_font_funcs_create();
    hb_font_funcs_set_glyph_h_advance_func(created->hbFuncs, hbAdvance, nullptr, nullptr);
    hb_font_set_funcs(created->hbFont, created->hbFuncs, created.get(), nullptr);

    created->initLineMetrics();

    Face* result = created.get();
    m_faces[id] = std::move(created);
    return result;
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
    Face* fc = face(f);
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
    Face* fc = face(f);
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
    Face* fc = face(f);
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

//! QFontMetricsF::horizontalAdvance(QString): QTextEngine::width
double LeveFontProvider::horizontalAdvance(const Font& f, const String& string) const
{
    Face* fc = face(f);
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
    Face* fc = face(f);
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
RectF LeveFontProvider::boundingRect(const Font& f, const String& string) const
{
    Face* fc = face(f);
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
        //! QFontProvider::boundingRect: the outline's own box, on a font four times larger
        Face* fc = face(f, SYMBOL_UPSCALING);
        if (!fc) {
            return RectF();
        }
        RectF r = fc->outlineBox(fc->glyphIndex(ucs4));
        const double k = 1.0 / SYMBOL_UPSCALING;
        return RectF(r.x() * k, r.y() * k, r.width() * k, r.height() * k);
    }

    //! QFontMetricsF::boundingRect(QChar): QFontEngineFT::boundingBox(glyph)
    Face* fc = face(f);
    if (!fc) {
        return RectF();
    }
    const GlyphBox& box = fc->glyph(fc->glyphIndex(ucs4));
    return RectF(box.x, -box.y, box.width, box.height);
}

//! QFontMetricsF::tightBoundingRect: QFontEngine::tightBoundingBox
RectF LeveFontProvider::tightBoundingRect(const Font& f, const String& string) const
{
    Face* fc = face(f);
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
}
