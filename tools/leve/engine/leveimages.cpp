/*
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * Item L4g: a score's images without Qt (leveimages.h).
 */
#include "leveimages.h"

#include <cctype>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <string>
#include <vector>

#include <zlib.h>

using namespace muse;
using namespace muse::draw;

namespace leve {
// --- MD4 (RFC 1320), what QCryptographicHash::Md4 gives.

static inline uint32_t rotl(uint32_t x, int s)
{
    return (x << s) | (x >> (32 - s));
}

static void md4Block(uint32_t v[4], const uint8_t* p)
{
    uint32_t x[16];
    for (int i = 0; i < 16; ++i) {
        x[i] = uint32_t(p[i * 4]) | (uint32_t(p[i * 4 + 1]) << 8) | (uint32_t(p[i * 4 + 2]) << 16) | (uint32_t(p[i * 4 + 3]) << 24);
    }
    static const int order2[16] = { 0, 4, 8, 12, 1, 5, 9, 13, 2, 6, 10, 14, 3, 7, 11, 15 };
    static const int order3[16] = { 0, 8, 4, 12, 2, 10, 6, 14, 1, 9, 5, 13, 3, 11, 7, 15 };
    static const int shifts[3][4] = { { 3, 7, 11, 19 }, { 3, 5, 9, 13 }, { 3, 9, 11, 15 } };
    uint32_t r[4] = { v[0], v[1], v[2], v[3] };
    for (int round = 0; round < 3; ++round) {
        for (int i = 0; i < 16; ++i) {
            // [abcd k s], [dabc k s], [cdab k s], [bcda k s]
            const int t = (4 - (i % 4)) % 4;
            const uint32_t b = r[(t + 1) % 4];
            const uint32_t c = r[(t + 2) % 4];
            const uint32_t d = r[(t + 3) % 4];
            uint32_t f;
            uint32_t k;
            if (round == 0) {
                f = (b & c) | (~b & d);
                k = x[i];
            } else if (round == 1) {
                f = (b & c) | (b & d) | (c & d);
                k = x[order2[i]] + 0x5A827999u;
            } else {
                f = b ^ c ^ d;
                k = x[order3[i]] + 0x6ED9EBA1u;
            }
            r[t] = rotl(r[t] + f + k, shifts[round][i % 4]);
        }
    }
    for (int i = 0; i < 4; ++i) {
        v[i] += r[i];
    }
}

ByteArray LeveCryptographicHash::hash(const ByteArray& data, Algorithm) const
{
    uint32_t v[4] = { 0x67452301u, 0xefcdab89u, 0x98badcfeu, 0x10325476u };
    const uint8_t* p = data.constData();
    const size_t size = data.size();
    size_t at = 0;
    for (; at + 64 <= size; at += 64) {
        md4Block(v, p + at);
    }
    uint8_t tail[128] = {};
    const size_t rest = size - at;
    if (rest) {
        std::memcpy(tail, p + at, rest);
    }
    tail[rest] = 0x80;
    const size_t blocks = rest + 1 + 8 <= 64 ? 1 : 2;
    const uint64_t bits = uint64_t(size) * 8;
    for (int i = 0; i < 8; ++i) {
        tail[blocks * 64 - 8 + i] = uint8_t(bits >> (8 * i));
    }
    for (size_t b = 0; b < blocks; ++b) {
        md4Block(v, tail + b * 64);
    }
    uint8_t out[16];
    for (int i = 0; i < 16; ++i) {
        out[i] = uint8_t(v[i / 4] >> (8 * (i % 4)));
    }
    return ByteArray(out, 16);
}

// --- Images

static uint32_t be16(const uint8_t* p) { return (uint32_t(p[0]) << 8) | p[1]; }
static uint32_t be32(const uint8_t* p) { return (be16(p) << 16) | be16(p + 2); }
static uint32_t le16(const uint8_t* p) { return uint32_t(p[0]) | (uint32_t(p[1]) << 8); }
static uint32_t le24(const uint8_t* p) { return le16(p) | (uint32_t(p[2]) << 16); }
static uint32_t le32(const uint8_t* p) { return le16(p) | (le16(p + 2) << 16); }

bool LeveImageProvider::imageSize(const ByteArray& data, int& width, int& height)
{
    const uint8_t* p = data.constData();
    const size_t n = data.size();
    width = height = 0;
    if (n >= 24 && std::memcmp(p, "\x89PNG\r\n\x1a\n", 8) == 0 && std::memcmp(p + 12, "IHDR", 4) == 0) {
        width = int(be32(p + 16));
        height = int(be32(p + 20));
    } else if (n >= 10 && (std::memcmp(p, "GIF87a", 6) == 0 || std::memcmp(p, "GIF89a", 6) == 0)) {
        width = int(le16(p + 6));
        height = int(le16(p + 8));
    } else if (n >= 26 && p[0] == 'B' && p[1] == 'M') {
        if (le32(p + 14) == 12) {
            width = int(le16(p + 18));
            height = int(le16(p + 20));
        } else {
            width = int(int32_t(le32(p + 18)));
            height = int(int32_t(le32(p + 22)));
            height = height < 0 ? -height : height;
        }
    } else if (n >= 4 && p[0] == 0xFF && p[1] == 0xD8) {
        // JPEG: the first "start of frame" marker has the size.
        size_t at = 2;
        while (at + 4 <= n) {
            if (p[at] != 0xFF) {
                return false;
            }
            const uint8_t marker = p[at + 1];
            if (marker == 0xFF) {
                at += 1;
                continue;
            }
            if (marker == 0x01 || (marker >= 0xD0 && marker <= 0xD8)) {
                at += 2;
                continue;
            }
            if (marker == 0xD9 || marker == 0xDA) {
                return false;
            }
            const size_t length = be16(p + at + 2);
            if (marker >= 0xC0 && marker <= 0xCF && marker != 0xC4 && marker != 0xC8 && marker != 0xCC) {
                if (at + 9 > n) {
                    return false;
                }
                height = int(be16(p + at + 5));
                width = int(be16(p + at + 7));
                break;
            }
            at += 2 + length;
        }
    } else if (n >= 30 && std::memcmp(p, "RIFF", 4) == 0 && std::memcmp(p + 8, "WEBP", 4) == 0) {
        if (std::memcmp(p + 12, "VP8 ", 4) == 0) {
            width = int(le16(p + 26) & 0x3FFF);
            height = int(le16(p + 28) & 0x3FFF);
        } else if (std::memcmp(p + 12, "VP8L", 4) == 0) {
            const uint8_t* b = p + 21;
            width = 1 + int(((b[1] & 0x3F) << 8) | b[0]);
            height = 1 + int(((b[3] & 0xF) << 10) | (b[2] << 2) | ((b[1] & 0xC0) >> 6));
        } else if (std::memcmp(p + 12, "VP8X", 4) == 0) {
            width = 1 + int(le24(p + 24));
            height = 1 + int(le24(p + 27));
        }
    }
    return width > 0 && height > 0;
}

std::shared_ptr<Pixmap> LeveImageProvider::createPixmap(const ByteArray& data) const
{
    int width = 0;
    int height = 0;
    if (!imageSize(data, width, height)) {
        return std::make_shared<Pixmap>();
    }
    return std::make_shared<Pixmap>(data, Size(width, height));
}

std::shared_ptr<Pixmap> LeveImageProvider::createPixmap(int w, int h, int, const Color&) const
{
    return std::make_shared<Pixmap>(w, h);
}

Pixmap LeveImageProvider::scaled(const Pixmap& origin, const Size& s) const
{
    if (origin.isNull()) {
        return Pixmap();
    }
    return Pixmap(origin.data(), s);
}

IPaintProviderPtr LeveImageProvider::painterForImage(std::shared_ptr<Pixmap>)
{
    return nullptr;
}

void LeveImageProvider::saveAsPng(std::shared_ptr<Pixmap>, io::IODevice*)
{
}

// --- SVG images (item L4r)

namespace {
enum class SvgUnit { Px, Percent, Pt, Pc, Mm, Cm, In };

//! QSvgHandler::parseLength: a number and its unit (none is px).
double svgLength(std::string s, SvgUnit& unit)
{
    while (!s.empty() && std::isspace(uint8_t(s.back()))) {
        s.pop_back();
    }
    size_t from = 0;
    while (from < s.size() && std::isspace(uint8_t(s[from]))) {
        ++from;
    }
    s = s.substr(from);
    unit = SvgUnit::Px;
    static const struct { const char* name; SvgUnit unit; } units[] = {
        { "%", SvgUnit::Percent }, { "px", SvgUnit::Px }, { "pc", SvgUnit::Pc }, { "pt", SvgUnit::Pt },
        { "mm", SvgUnit::Mm }, { "cm", SvgUnit::Cm }, { "in", SvgUnit::In },
    };
    for (const auto& u : units) {
        const size_t n = std::strlen(u.name);
        if (s.size() >= n && s.compare(s.size() - n, n, u.name) == 0) {
            s.resize(s.size() - n);
            unit = u.unit;
            break;
        }
    }
    return std::strtod(s.c_str(), nullptr);
}

//! QSvgHandler's convertToPixels, at its 90 dpi (pc is left as it is, as there).
double svgPixels(double length, SvgUnit unit)
{
    switch (unit) {
    case SvgUnit::Pt: return length * 1.25;
    case SvgUnit::Mm: return length * 3.543307;
    case SvgUnit::Cm: return length * 35.43307;
    case SvgUnit::In: return length * 90;
    default: return length;
    }
}

//! QSvgHandler's parseViewBox: four numbers, apart by spaces or commas.
bool svgViewBox(const std::string& s, double box[4])
{
    std::vector<std::string> parts;
    std::string part;
    for (char c : s) {
        if (std::isspace(uint8_t(c)) || c == ',') {
            if (!part.empty()) {
                parts.push_back(part);
            }
            part.clear();
        } else {
            part += c;
        }
    }
    if (!part.empty()) {
        parts.push_back(part);
    }
    if (parts.size() != 4) {
        return false;
    }
    for (int i = 0; i < 4; ++i) {
        char* end = nullptr;
        box[i] = std::strtod(parts[i].c_str(), &end);
        if (end == parts[i].c_str() || *end) {
            return false;
        }
    }
    return true;
}

//! An .svgz file: gzip around the SVG, as Qt's QSvgTinyDocument::load reads it.
ByteArray gunzip(const ByteArray& data)
{
    z_stream zs = {};
    if (inflateInit2(&zs, 16 + MAX_WBITS) != Z_OK) {
        return ByteArray();
    }
    std::string out;
    zs.next_in = const_cast<Bytef*>(data.constData());
    zs.avail_in = uInt(data.size());
    char buffer[16384];
    int status = Z_OK;
    while (status == Z_OK) {
        zs.next_out = reinterpret_cast<Bytef*>(buffer);
        zs.avail_out = sizeof(buffer);
        status = inflate(&zs, Z_NO_FLUSH);
        out.append(buffer, sizeof(buffer) - zs.avail_out);
    }
    inflateEnd(&zs);
    return status == Z_STREAM_END ? ByteArray(reinterpret_cast<const uint8_t*>(out.data()), out.size()) : ByteArray();
}

std::string svgNumber(double v)
{
    char text[32];
    std::snprintf(text, sizeof(text), "%.10g", v);
    return text;
}
}

void readSvg(const ByteArray& file, ByteArray& drawn, SizeF& size)
{
    drawn = ByteArray();
    size = SizeF();
    const ByteArray svg = file.size() >= 2 && file.constData()[0] == 0x1f && file.constData()[1] == 0x8b ? gunzip(file) : file;
    const std::string text(reinterpret_cast<const char*>(svg.constData()), svg.size());

    // The root element: the first <svg, and its attributes up to the end of its start tag.
    size_t root = 0;
    for (;;) {
        root = text.find("<svg", root);
        if (root == std::string::npos) {
            return;
        }
        const char next = root + 4 < text.size() ? text[root + 4] : '\0';
        if (std::isspace(uint8_t(next)) || next == '>' || next == '/') {
            break;
        }
        root += 4;
    }
    std::vector<std::pair<std::string, std::string> > attributes; // name, and the whole attribute as written
    size_t at = root + 4;
    size_t end = std::string::npos;
    while (at < text.size()) {
        while (at < text.size() && std::isspace(uint8_t(text[at]))) {
            ++at;
        }
        if (at >= text.size()) {
            return;
        }
        if (text[at] == '>' || text[at] == '/') {
            end = at;
            break;
        }
        const size_t nameStart = at;
        while (at < text.size() && text[at] != '=' && !std::isspace(uint8_t(text[at])) && text[at] != '>') {
            ++at;
        }
        const std::string name = text.substr(nameStart, at - nameStart);
        while (at < text.size() && std::isspace(uint8_t(text[at]))) {
            ++at;
        }
        if (at >= text.size() || text[at] != '=') {
            return;
        }
        ++at;
        while (at < text.size() && std::isspace(uint8_t(text[at]))) {
            ++at;
        }
        if (at >= text.size() || (text[at] != '"' && text[at] != '\'')) {
            return;
        }
        const size_t close = text.find(text[at], at + 1);
        if (close == std::string::npos) {
            return;
        }
        attributes.emplace_back(name, text.substr(nameStart, close + 1 - nameStart));
        at = close + 1;
    }
    if (end == std::string::npos) {
        return;
    }
    auto value = [&](const char* name) -> std::string {
        for (const auto& [n, whole] : attributes) {
            if (n == name) {
                const size_t quote = whole.find_first_of("\"'");
                return whole.substr(quote + 1, whole.size() - quote - 2);
            }
        }
        return std::string();
    };

    // QSvgHandler's createSvgNode: width and height in pixels (whole ones for the size), and the viewBox, or one from
    // the width and height. The unit of the height decides, for both, whether points are turned into pixels there.
    SvgUnit unit = SvgUnit::Px;
    double width = 0;
    double height = 0;
    int sizeWidth = -1;
    int sizeHeight = -1;
    bool widthPercent = false;
    bool heightPercent = false;
    const std::string widthText = value("width");
    const std::string heightText = value("height");
    if (!widthText.empty()) {
        width = svgLength(widthText, unit);
        if (unit != SvgUnit::Pt) {
            width = svgPixels(width, unit);
        }
        sizeWidth = int(width);
        widthPercent = unit == SvgUnit::Percent;
    }
    if (!heightText.empty()) {
        height = svgLength(heightText, unit);
        if (unit != SvgUnit::Pt) {
            height = svgPixels(height, unit);
        }
        sizeHeight = int(height);
        heightPercent = unit == SvgUnit::Percent;
    }
    double box[4] = { 0, 0, 0, 0 };
    bool hasBox = svgViewBox(value("viewBox"), box);
    if (!hasBox && width != 0 && height != 0) {
        if (unit == SvgUnit::Pt) {
            width = svgPixels(width, unit);
            height = svgPixels(height, unit);
        }
        box[2] = width;
        box[3] = height;
        hasBox = true;
    }
    // QSvgTinyDocument::size. Without a viewBox Qt takes the drawing's bounds, which only drawing it gives: none here.
    if (!hasBox) {
        return;
    }
    if (sizeWidth <= 0 || sizeHeight <= 0) {
        size = SizeF(std::lround(box[2]), std::lround(box[3]));
    } else {
        size = SizeF(widthPercent ? std::lround(0.01 * sizeWidth * box[2]) : sizeWidth,
                     heightPercent ? std::lround(0.01 * sizeHeight * box[3]) : sizeHeight);
    }

    // The file the page draws: the root with that viewBox, the same width and height, and stretched to the rect as
    // QSvgRenderer draws it (Qt::IgnoreAspectRatio).
    std::string tag = "<svg";
    for (const auto& [n, whole] : attributes) {
        if (n != "width" && n != "height" && n != "viewBox" && n != "preserveAspectRatio") {
            tag += ' ' + whole;
        }
    }
    tag += " width=\"" + svgNumber(box[2]) + "\" height=\"" + svgNumber(box[3]) + "\" viewBox=\"" + svgNumber(box[0]) + ' '
           + svgNumber(box[1]) + ' ' + svgNumber(box[2]) + ' ' + svgNumber(box[3]) + "\" preserveAspectRatio=\"none\"";
    const std::string out = text.substr(0, root) + tag + text.substr(end);
    drawn = ByteArray(reinterpret_cast<const uint8_t*>(out.data()), out.size());
}
}
