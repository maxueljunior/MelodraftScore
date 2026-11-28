/*
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * The light version's font tools for File > Export and Print (item L6b of docs/LEVE.md): HarfBuzz, the same
 * library and version the engine shapes text with, built on its own (tools/leve/setup.sh) and downloaded only when
 * a score is exported as PDF or SVG. Nothing of it is in the engine.
 *
 * It shapes a text as the page's canvas does (HarfBuzz with its default features, which are the browser's and
 * Qt's), gives a glyph's outline (for SVG, whose text MuseScore writes as outlines), and makes a subset of a font
 * file with only the glyphs a PDF uses, keeping their numbers, as Chromium's own PDF writer does (SkPDFSubsetFont).
 * Every position and outline is in the font's units (a font at the size of its em), y upwards.
 */
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <string>
#include <vector>

#include <emscripten/emscripten.h>

#include "hb.h"
#include "hb-ot.h"
#include "hb-subset.h"

namespace {
struct Font {
    hb_face_t* face = nullptr;
    hb_font_t* font = nullptr;
};

//! The outline being drawn: op (0 move, 1 line, 2 quadratic, 3 cubic, 4 close) and then its points.
using Outline = std::vector<float>;

void moveTo(hb_draw_funcs_t*, void* data, hb_draw_state_t*, float x, float y, void*)
{
    static_cast<Outline*>(data)->insert(static_cast<Outline*>(data)->end(), { 0, x, y });
}

void lineTo(hb_draw_funcs_t*, void* data, hb_draw_state_t*, float x, float y, void*)
{
    static_cast<Outline*>(data)->insert(static_cast<Outline*>(data)->end(), { 1, x, y });
}

void quadraticTo(hb_draw_funcs_t*, void* data, hb_draw_state_t*, float cx, float cy, float x, float y, void*)
{
    static_cast<Outline*>(data)->insert(static_cast<Outline*>(data)->end(), { 2, cx, cy, x, y });
}

void cubicTo(hb_draw_funcs_t*, void* data, hb_draw_state_t*, float c1x, float c1y, float c2x, float c2y, float x, float y, void*)
{
    static_cast<Outline*>(data)->insert(static_cast<Outline*>(data)->end(), { 3, c1x, c1y, c2x, c2y, x, y });
}

void closePath(hb_draw_funcs_t*, void* data, hb_draw_state_t*, void*)
{
    static_cast<Outline*>(data)->push_back(4);
}

hb_draw_funcs_t* drawFuncs()
{
    static hb_draw_funcs_t* funcs = nullptr;
    if (!funcs) {
        funcs = hb_draw_funcs_create();
        hb_draw_funcs_set_move_to_func(funcs, moveTo, nullptr, nullptr);
        hb_draw_funcs_set_line_to_func(funcs, lineTo, nullptr, nullptr);
        hb_draw_funcs_set_quadratic_to_func(funcs, quadraticTo, nullptr, nullptr);
        hb_draw_funcs_set_cubic_to_func(funcs, cubicTo, nullptr, nullptr);
        hb_draw_funcs_set_close_path_func(funcs, closePath, nullptr, nullptr);
        hb_draw_funcs_make_immutable(funcs);
    }
    return funcs;
}

char* copyOf(const std::string& s)
{
    char* out = static_cast<char*>(std::malloc(s.size() + 1));
    std::memcpy(out, s.c_str(), s.size() + 1);
    return out;
}

std::string escaped(const char* s)
{
    std::string out;
    for (; *s; ++s) {
        const unsigned char c = static_cast<unsigned char>(*s);
        if (c == '"' || c == '\\') {
            out += '\\';
            out += static_cast<char>(c);
        } else if (c >= 0x20) {
            out += static_cast<char>(c);
        }
    }
    return out;
}
}

extern "C" {
//! Opens a font file the caller put in memory with malloc; the font frees it when closed.
EMSCRIPTEN_KEEPALIVE Font* lh_open(char* data, unsigned length)
{
    hb_blob_t* blob = hb_blob_create(data, length, HB_MEMORY_MODE_READONLY, data, std::free);
    Font* f = new Font();
    f->face = hb_face_create(blob, 0);
    hb_blob_destroy(blob);
    f->font = hb_font_create(f->face); // the scale is the em: positions in font units
    return f;
}

EMSCRIPTEN_KEEPALIVE void lh_close(Font* f)
{
    hb_font_destroy(f->font);
    hb_face_destroy(f->face);
    delete f;
}

//! What a PDF's font descriptor needs, as JSON: units per em, glyph count, the PostScript name, ascent and descent,
//! cap height, italic angle, the bounding box of all glyphs (head), and whether the outlines are CFF.
EMSCRIPTEN_KEEPALIVE char* lh_info(Font* f)
{
    hb_font_extents_t extents {};
    hb_font_get_h_extents(f->font, &extents);
    hb_position_t capHeight = 0;
    hb_ot_metrics_get_position(f->font, HB_OT_METRICS_TAG_CAP_HEIGHT, &capHeight);
    const float italicAngle = hb_style_get_value(f->font, HB_STYLE_TAG_SLANT_ANGLE);

    char name[128] = { 0 };
    unsigned nameLength = sizeof(name);
    hb_ot_name_get_utf8(f->face, HB_OT_NAME_ID_POSTSCRIPT_NAME, HB_LANGUAGE_INVALID, &nameLength, name);

    int bbox[4] = { 0, 0, 0, 0 };
    hb_blob_t* head = hb_face_reference_table(f->face, HB_TAG('h', 'e', 'a', 'd'));
    unsigned headLength = 0;
    const uint8_t* h = reinterpret_cast<const uint8_t*>(hb_blob_get_data(head, &headLength));
    if (headLength >= 44) {
        for (int i = 0; i < 4; ++i) {
            bbox[i] = static_cast<int16_t>((h[36 + 2 * i] << 8) | h[37 + 2 * i]);
        }
    }
    hb_blob_destroy(head);

    hb_blob_t* cff = hb_face_reference_table(f->face, HB_TAG('C', 'F', 'F', ' '));
    const bool isCff = hb_blob_get_length(cff) > 0;
    hb_blob_destroy(cff);

    char buffer[512];
    std::snprintf(buffer, sizeof(buffer),
                  "{\"upem\":%u,\"glyphs\":%u,\"name\":\"%s\",\"ascent\":%d,\"descent\":%d,\"capHeight\":%d,"
                  "\"italicAngle\":%g,\"bbox\":[%d,%d,%d,%d],\"cff\":%s}",
                  hb_face_get_upem(f->face), hb_face_get_glyph_count(f->face), escaped(name).c_str(),
                  extents.ascender, extents.descender, capHeight, italicAngle,
                  bbox[0], bbox[1], bbox[2], bbox[3], isCff ? "true" : "false");
    return copyOf(buffer);
}

//! Shapes UTF-16 text with HarfBuzz's default features (kerning and the standard ligatures on, as the canvas and
//! Qt draw text). Writes five numbers per glyph to `out`: glyph, cluster (a UTF-16 index), x advance, x offset,
//! y offset. Returns the number of glyphs; when more than `capacity`, nothing is written and the caller asks again.
//! `direction`: HarfBuzz's guess from the text's script when 0; else hb_direction_t (item L2u3: a piece of a text in
//! the direction of its bidi level, as Qt shapes it, the glyphs from the left).
EMSCRIPTEN_KEEPALIVE int lh_shape(Font* f, const uint16_t* text, int length, int32_t* out, int capacity, int direction)
{
    hb_buffer_t* buffer = hb_buffer_create();
    hb_buffer_add_utf16(buffer, text, length, 0, length);
    if (direction) {
        hb_buffer_set_direction(buffer, static_cast<hb_direction_t>(direction));
    }
    hb_buffer_guess_segment_properties(buffer);
    hb_shape(f->font, buffer, nullptr, 0);
    unsigned count = hb_buffer_get_length(buffer);
    if (static_cast<int>(count) <= capacity) {
        const hb_glyph_info_t* infos = hb_buffer_get_glyph_infos(buffer, nullptr);
        const hb_glyph_position_t* positions = hb_buffer_get_glyph_positions(buffer, nullptr);
        for (unsigned i = 0; i < count; ++i) {
            out[5 * i] = static_cast<int32_t>(infos[i].codepoint);
            out[5 * i + 1] = static_cast<int32_t>(infos[i].cluster);
            out[5 * i + 2] = positions[i].x_advance;
            out[5 * i + 3] = positions[i].x_offset;
            out[5 * i + 4] = positions[i].y_offset;
        }
    }
    hb_buffer_destroy(buffer);
    return static_cast<int>(count);
}

//! The advance widths of `count` glyphs, into `out`.
EMSCRIPTEN_KEEPALIVE void lh_advances(Font* f, const uint32_t* glyphs, int count, int32_t* out)
{
    for (int i = 0; i < count; ++i) {
        out[i] = hb_font_get_glyph_h_advance(f->font, glyphs[i]);
    }
}

//! A glyph's outline, as floats (see Outline), in memory the caller frees with lh_free; `*length` is their number.
EMSCRIPTEN_KEEPALIVE float* lh_outline(Font* f, unsigned glyph, int* length)
{
    Outline outline;
    hb_font_draw_glyph(f->font, glyph, drawFuncs(), &outline);
    *length = static_cast<int>(outline.size());
    float* out = static_cast<float*>(std::malloc(sizeof(float) * (outline.size() + 1)));
    std::memcpy(out, outline.data(), sizeof(float) * outline.size());
    return out;
}

//! A copy of the font with only the glyphs listed (and .notdef, with its outline), each keeping its number, without
//! the tables a PDF does not read (layout, kerning, names of glyphs). In memory the caller frees with lh_free;
//! `*length` is its size, 0 when HarfBuzz could not make it.
EMSCRIPTEN_KEEPALIVE char* lh_subset(Font* f, const uint32_t* glyphs, int count, unsigned* length)
{
    *length = 0;
    hb_subset_input_t* input = hb_subset_input_create_or_fail();
    if (!input) {
        return nullptr;
    }
    hb_set_t* glyphSet = hb_subset_input_glyph_set(input);
    for (int i = 0; i < count; ++i) {
        hb_set_add(glyphSet, glyphs[i]);
    }
    hb_subset_input_set_flags(input, HB_SUBSET_FLAGS_RETAIN_GIDS | HB_SUBSET_FLAGS_NOTDEF_OUTLINE
                              | HB_SUBSET_FLAGS_NO_LAYOUT_CLOSURE);
    hb_set_t* drop = hb_subset_input_set(input, HB_SUBSET_SETS_DROP_TABLE_TAG);
    for (hb_tag_t tag : { HB_TAG('G', 'S', 'U', 'B'), HB_TAG('G', 'P', 'O', 'S'), HB_TAG('G', 'D', 'E', 'F'),
                          HB_TAG('B', 'A', 'S', 'E'), HB_TAG('J', 'S', 'T', 'F'), HB_TAG('M', 'A', 'T', 'H'),
                          HB_TAG('k', 'e', 'r', 'n'), HB_TAG('D', 'S', 'I', 'G'), HB_TAG('V', 'O', 'R', 'G') }) {
        hb_set_add(drop, tag);
    }
    hb_face_t* subset = hb_subset_or_fail(f->face, input);
    hb_subset_input_destroy(input);
    if (!subset) {
        return nullptr;
    }
    hb_blob_t* blob = hb_face_reference_blob(subset);
    unsigned size = 0;
    const char* data = hb_blob_get_data(blob, &size);
    char* out = static_cast<char*>(std::malloc(size ? size : 1));
    std::memcpy(out, data, size);
    *length = size;
    hb_blob_destroy(blob);
    hb_face_destroy(subset);
    return out;
}

//! The text of each of `count` glyphs in a PDF's ToUnicode, as Qt's PDF writer gives it (item L6o): the first
//! character of the Basic Multilingual Plane the font's cmap gives that glyph (QFontSubset::getReverseMap, with
//! QFontEngineFT::glyphIndex, which gives a tab and a no-break space the space's glyph when the font has none for
//! them), 0 when none does (a ligature of its own, a half form; Qt writes nothing for it). Into `out`. The .notdef
//! is not looked up: Qt writes U+0000 for it, as the caller does.
EMSCRIPTEN_KEEPALIVE void lh_unicodes(Font* f, const uint32_t* glyphs, int count, uint32_t* out)
{
    const unsigned total = hb_face_get_glyph_count(f->face);
    std::vector<uint32_t> first(total, 0);
    hb_codepoint_t space = 0;
    hb_font_get_nominal_glyph(f->font, 0x20, &space);
    for (uint32_t uc = 0; uc < 0x10000; ++uc) {
        hb_codepoint_t glyph = 0;
        if (!hb_font_get_nominal_glyph(f->font, uc, &glyph) || !glyph) {
            glyph = (uc == 0x09 || uc == 0xA0) ? space : 0;
        }
        if (glyph && glyph < total && !first[glyph]) {
            first[glyph] = uc;
        }
    }
    for (int i = 0; i < count; ++i) {
        out[i] = glyphs[i] && glyphs[i] < total ? first[glyphs[i]] : 0;
    }
}

EMSCRIPTEN_KEEPALIVE void lh_free(void* p)
{
    std::free(p);
}
}
