/*
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * The light version's glyph outlines for File > Export > SVG (item L6l2 of docs/LEVE.md): FreeType 2.14.1, the
 * version and options the desktop app's Qt 6.10.2 bundles (qtbase/src/3rdparty/freetype, the same ftoption.h), built
 * on its own by tools/leve/setup.sh and downloaded only to write an SVG. Nothing of it is in the engine.
 *
 * On Windows the desktop app draws text with Qt's FreeType engine (src/app/configs/qt_win.conf: fontengine=freetype),
 * and its SVG export takes each glyph as QFontEngineFT::addGlyphsToPath does: the face at the size of its em
 * (lockFace(Unscaled)), the glyph loaded with FT_LOAD_NO_BITMAP (so hinted: the CFF driver's Adobe engine, with the
 * stem darkening Qt turns on, TrueType's bytecode, or the autohinter for a TrueType font without instructions), then
 * FT_GlyphSlot_Embolden and FT_GlyphSlot_Oblique when Qt imitates a bold or an italic. qtOutline.ts scales the points
 * as QFreetypeFace::addGlyphToPath does.
 */
#include <stdint.h>
#include <stdlib.h>
#include <string.h>

#include <emscripten/emscripten.h>

#include <ft2build.h>
#include FT_FREETYPE_H
#include FT_DRIVER_H
#include FT_MODULE_H
#include FT_SYNTHESIS_H

static FT_Library library;
static int32_t* result;
static size_t resultSize;

/** Opens a font file (its bytes must stay while it is open), at the size of its em: a face, or 0. */
EMSCRIPTEN_KEEPALIVE FT_Face lf_open(const FT_Byte* data, int length, int index)
{
    if (!library) {
        if (FT_Init_FreeType(&library)) {
            return 0;
        }
        // QtFreetypeData: "Freetype defaults to disabling stem-darkening on CFF, we re-enable it."
        FT_Bool noDarkening = 0;
        FT_Property_Set(library, "cff", "no-stem-darkening", &noDarkening);
    }
    FT_Face face = 0;
    if (FT_New_Memory_Face(library, data, length, index, &face)) {
        return 0;
    }
    if (!FT_IS_SCALABLE(face) || FT_Set_Char_Size(face, face->units_per_EM << 6, face->units_per_EM << 6, 0, 0)) {
        FT_Done_Face(face);
        return 0;
    }
    return face;
}

EMSCRIPTEN_KEEPALIVE void lf_close(FT_Face face)
{
    FT_Done_Face(face);
}

/**
 * A glyph's outline as QFontEngineFT::addGlyphsToPath has it, in 26.6 at the size of the em, y up; `flags` 1 to
 * embolden, 2 to slant. Returns [contours, points, each contour's last point, x and y of each point, each point's
 * tag], or 0 when the glyph has no outline.
 */
EMSCRIPTEN_KEEPALIVE const int32_t* lf_glyph(FT_Face face, int glyph, int flags)
{
    if (FT_Load_Glyph(face, (FT_UInt)glyph, FT_LOAD_NO_BITMAP)) {
        return 0;
    }
    FT_GlyphSlot g = face->glyph;
    if (g->format != FT_GLYPH_FORMAT_OUTLINE) {
        return 0;
    }
    if (flags & 1) {
        FT_GlyphSlot_Embolden(g);
    }
    if (flags & 2) {
        FT_GlyphSlot_Oblique(g);
    }
    const FT_Outline* o = &g->outline;
    size_t size = (size_t)(2 + o->n_contours + 3 * o->n_points) * sizeof(int32_t);
    if (size > resultSize) {
        free(result);
        result = (int32_t*)malloc(size);
        resultSize = result ? size : 0;
        if (!result) {
            return 0;
        }
    }
    int32_t* out = result;
    *out++ = o->n_contours;
    *out++ = o->n_points;
    for (int i = 0; i < o->n_contours; ++i) {
        *out++ = o->contours[i];
    }
    for (int i = 0; i < o->n_points; ++i) {
        *out++ = (int32_t)o->points[i].x;
        *out++ = (int32_t)o->points[i].y;
    }
    for (int i = 0; i < o->n_points; ++i) {
        *out++ = FT_CURVE_TAG(o->tags[i]);
    }
    return result;
}
