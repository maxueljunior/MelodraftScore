/*
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * Item L4g: a score's images without Qt (leveimages.h).
 */
#include "leveimages.h"

#include <algorithm>
#include <cctype>
#include <cerrno>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <array>
#include <cstring>
#include <map>
#include <set>
#include <string>
#include <vector>

#include <zlib.h>

#include "draw/bufferedpaintprovider.h"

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
static uint32_t le32(const uint8_t* p) { return le16(p) | (le16(p + 2) << 16); }

// --- Item L4t: the size of an image in the formats Qt's own handlers read, and whether they read it (a file they
// refuse gives a null image, which draws nothing). leve/src/qtImage.ts decodes them the same way.

//! qicohandler.cpp: ICOReader::canRead, then iconAt(0), the first icon (QImageReader reads image 0).
static bool icoSize(const uint8_t* p, size_t n, int& width, int& height)
{
    if (n < 22 || le16(p) != 0 || (le16(p + 2) != 1 && le16(p + 2) != 2)) {
        return false;
    }
    const bool cursor = le16(p + 2) == 2;
    const uint8_t* entry = p + 6;
    if (entry[3] != 0 || (le16(entry + 4) > 1 && !cursor) || (le16(entry + 6) > 32 && !cursor) || le32(entry + 8) < 40) {
        return false;
    }
    if (le16(p + 4) == 0) {
        return true; // no icon: an ICO, which gives no image
    }
    const uint32_t bytes = le32(entry + 8);
    const uint32_t offset = le32(entry + 12);
    if (offset > n || bytes > n - offset) {
        return true;
    }
    const uint8_t* image = p + offset;
    if (std::memcmp(image, "\x89PNG\r\n\x1a\n", 8) == 0) {
        // A PNG icon, read by Qt's PNG reader. (Its bytes are 40 or more: canRead.)
        if (std::memcmp(image + 12, "IHDR", 4) == 0) {
            width = int(be32(image + 16));
            height = int(be32(image + 20));
        }
        return true;
    }
    const int nbits = le16(image + 14) ? int(le16(image + 14)) : int(le16(entry + 6));
    int depth = 0;
    switch (nbits) {
    case 32: case 24: depth = 32; break;
    case 8: case 4: depth = 8; break;
    case 1: depth = 1; break;
    default: return true; // also 16 bits: findColorInfo leaves no image
    }
    const uint32_t colors = depth == 32 ? 0 : (le32(image + 32) ? le32(image + 32) : 1u << nbits);
    if (colors > 256) {
        return true;
    }
    const int w = entry[0] ? entry[0] : int(int32_t(le32(image + 4)));
    const int h = entry[1] ? entry[1] : int(int32_t(le32(image + 8))) / 2;
    if (w <= 0 || h <= 0 || w > 256 || h > 256) {
        return true;
    }
    // What the reader reads after the header: the colour table, the pixels' rows, and the mask's, bottom up.
    const bool mono = nbits == 1 && colors == 2;
    const uint64_t row = nbits == 1 ? (mono ? uint64_t((w + 31) / 32) * 4 : uint64_t((w + 3) & ~3))
                         : nbits == 4 ? uint64_t((w + 7) / 8) * 4
                         : nbits == 8 ? uint64_t((w + 3) & ~3)
                         : uint64_t((uint64_t(w) * nbits + 31) / 32) * 4;
    const uint64_t mask = nbits == 32 ? 0 : uint64_t((w + 31) / 32) * 4 * h;
    if (40 + uint64_t(colors) * 4 + row * h + mask > n - offset) {
        return true;
    }
    width = w;
    height = h;
    return true;
}

//! qxpmhandler.cpp: QXpmHandler::canRead ("/* XPM"), read_xpm_header and the strings read_xpm_body reads, each colour
//! with a c, g, g4 or m key and a value.
static bool xpmSize(const uint8_t* p, size_t n, int& width, int& height)
{
    if (n < 6 || std::memcmp(p, "/* XPM", 6) != 0) {
        return false;
    }
    size_t at = 0;
    // read_xpm_string: skip to a quote, read to the next.
    auto next = [&](std::string& s) {
        const uint8_t* open = static_cast<const uint8_t*>(std::memchr(p + at, '"', n - at));
        if (!open) {
            return false;
        }
        const size_t from = size_t(open - p) + 1;
        const uint8_t* close = static_cast<const uint8_t*>(std::memchr(p + from, '"', n - from));
        if (!close) {
            return false;
        }
        s.assign(reinterpret_cast<const char*>(p + from), size_t(close - p) - from);
        at = size_t(close - p) + 1;
        return true;
    };
    std::string s;
    int w = 0, h = 0, ncols = 0, cpp = 0;
    if (!next(s) || std::sscanf(s.c_str(), "%d %d %d %d", &w, &h, &ncols, &cpp) < 4) {
        return true;
    }
    if (w <= 0 || w > 32767 || h <= 0 || h > 32767 || ncols <= 0 || ncols > 64 * 64 * 64 * 64 || cpp <= 0 || cpp > 15) {
        return true;
    }
    for (int i = 0; i < ncols; ++i) {
        if (!next(s)) {
            return true;
        }
        std::vector<std::string> tokens;
        std::string token;
        for (size_t k = std::min(s.size(), size_t(cpp)); k <= s.size(); ++k) {
            const char c = k < s.size() ? s[k] : ' ';
            if (std::isspace(uint8_t(c))) {
                if (!token.empty()) {
                    tokens.push_back(token);
                }
                token.clear();
            } else {
                token += char(std::tolower(uint8_t(c)));
            }
        }
        size_t key = tokens.size();
        for (const char* name : { "c", "g", "g4", "m" }) {
            for (size_t k = 0; k < tokens.size() && key == tokens.size(); ++k) {
                if (tokens[k] == name) {
                    key = k;
                }
            }
            if (key < tokens.size()) {
                break;
            }
        }
        const auto isKey = [](const std::string& t) { return t == "c" || t == "g" || t == "g4" || t == "m" || t == "s"; };
        if (key + 1 >= tokens.size() || isKey(tokens[key + 1])) {
            return true; // no colour key, or no value after it
        }
    }
    for (int y = 0; y < h; ++y) {
        if (!next(s)) {
            return true;
        }
    }
    width = w;
    height = h;
    return true;
}

//! qppmhandler.cpp: read_pbm_int.
static int pnmInt(const uint8_t* p, size_t n, size_t& at, bool& ok, int maxDigits = -1)
{
    int val = -1;
    bool overflow = false;
    const auto discardLine = [&]() {
        while (at < n && p[at++] != '\n') {
        }
    };
    for (;;) {
        if (at >= n) {
            break;
        }
        const char c = char(p[at++]);
        const bool digit = c >= '0' && c <= '9';
        if (val != -1) {
            if (digit) {
                const int v = c - '0';
                if (val <= (INT32_MAX - v) / 10) {
                    val = 10 * val + v;
                } else {
                    overflow = true;
                }
                if (maxDigits > 0 && --maxDigits == 0) {
                    break;
                }
                continue;
            }
            if (c == '#') {
                discardLine();
            }
            break;
        }
        if (digit) {
            val = c - '0';
        } else if (c == ' ' || (c >= '\t' && c <= '\r')) {
            continue;
        } else if (c == '#') {
            discardLine();
        } else {
            break;
        }
        if (maxDigits > 0 && --maxDigits == 0) {
            break;
        }
    }
    if (val < 0) {
        ok = false;
    }
    return overflow ? -1 : val;
}

//! qppmhandler.cpp: QPpmHandler::canRead ("P1" to "P6"), read_pbm_header, and as much data as read_pbm_body reads.
static bool pnmSize(const uint8_t* p, size_t n, int& width, int& height)
{
    if (n < 2 || p[0] != 'P' || p[1] < '1' || p[1] > '6') {
        return false;
    }
    if (n < 3 || !(p[2] == ' ' || (p[2] >= '\t' && p[2] <= '\r'))) {
        return true;
    }
    const char type = char(p[1]);
    size_t at = 3;
    bool ok = true;
    const int w = pnmInt(p, n, at, ok);
    const int h = pnmInt(p, n, at, ok);
    const int mcc = type == '1' || type == '4' ? 1 : pnmInt(p, n, at, ok);
    if (!ok || w <= 0 || w > 32767 || h <= 0 || h > 32767 || mcc <= 0 || mcc > 0xffff) {
        return true;
    }
    if (type >= '4') {
        const uint64_t row = type == '4' ? uint64_t(w + 7) / 8 : type == '5' ? uint64_t(w) * (mcc > 255 ? 2 : 1)
                             : uint64_t(w) * (mcc < 256 ? 3 : 6);
        if (row * h > n - at) {
            return true;
        }
    } else {
        const uint64_t count = uint64_t(w) * h * (type == '3' ? 3 : 1);
        for (uint64_t i = 0; i < count && ok; ++i) {
            pnmInt(p, n, at, ok, type == '1' ? 1 : -1);
        }
        if (!ok) {
            return true;
        }
    }
    width = w;
    height = h;
    return true;
}

//! qxbmhandler.cpp: QXbmHandler::canRead, which reads the whole image (read_xbm_header and read_xbm_body), each line
//! as QIODevice::readLine reads it into 300 bytes.
static bool xbmSize(const uint8_t* p, size_t n, int& width, int& height)
{
    const int buflen = 300;
    size_t at = 0;
    std::string line;
    auto readLine = [&]() -> long {
        if (at >= n) {
            return -1;
        }
        const size_t from = at;
        while (at < n && at - from < size_t(buflen - 1)) {
            if (p[at++] == '\n') {
                break;
            }
        }
        line.assign(reinterpret_cast<const char*>(p + from), at - from);
        return long(at - from);
    };
    long total = 0;
    long read = 0;
    do {
        read = readLine();
        if (read <= 0 || read >= buflen - 1) {
            return false;
        }
        total += read;
        if (total >= 4096) {
            return false;
        }
    } while (line[0] != '#');
    // "#define <name> <number>", the number as QByteArray::toInt reads it (spaces around it allowed).
    auto define = [&](long len) -> int {
        const std::string s = line.substr(0, size_t(std::max(0L, len)));
        if (s.compare(0, 7, "#define") != 0) {
            return 0;
        }
        size_t i = 7;
        while (i < s.size() && (s[i] == ' ' || s[i] == '\t')) {
            ++i;
        }
        while (i < s.size() && (std::isalnum(uint8_t(s[i])) || s[i] == '_' || s[i] == '.')) {
            ++i;
        }
        while (i < s.size() && (s[i] == ' ' || s[i] == '\t')) {
            ++i;
        }
        const std::string number = s.substr(i, s.find('\0', i) == std::string::npos ? std::string::npos : s.find('\0', i) - i);
        char* end = nullptr;
        errno = 0;
        const long v = std::strtol(number.c_str(), &end, 10);
        if (end == number.c_str() || errno || v > INT32_MAX || v < INT32_MIN) {
            return 0;
        }
        while (*end == ' ' || (*end >= '\t' && *end <= '\r')) {
            ++end;
        }
        return *end ? 0 : int(v);
    };
    const int w = define(read - 1);
    read = readLine();
    if (read <= 0) {
        return false;
    }
    const int h = define(read - 1);
    if (w <= 0 || w > 32767 || h <= 0 || h > 32767) {
        return false;
    }
    // The body: the first line with "0x", then each byte's two hex digits until the image is full or the file ends.
    size_t hex = std::string::npos;
    do {
        if (readLine() <= 0) {
            return false;
        }
        hex = line.find("0x");
    } while (hex == std::string::npos);
    const auto fromHex = [](char c) { return c >= '0' && c <= '9' ? c - '0' : c >= 'a' && c <= 'f' ? c - 'a' + 10 : c >= 'A' && c <= 'F' ? c - 'A' + 10 : -1; };
    const long bytes = long((w + 7) / 8) * h;
    for (long done = 0; done < bytes;) {
        if (hex != std::string::npos && hex + 3 < line.size()) {
            if (fromHex(line[hex + 2]) < 0 || fromHex(line[hex + 3]) < 0) {
                return false;
            }
            ++done;
            hex = line.find("0x", hex + 2);
        } else {
            if (readLine() <= 0) {
                break;
            }
            hex = line.find("0x");
        }
    }
    width = w;
    height = h;
    return true;
}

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
    } else if (!icoSize(p, n, width, height) && !xpmSize(p, n, width, height) && !pnmSize(p, n, width, height)) {
        // Item L4t: the formats the desktop's Qt reads besides those (its qico plugin, then its own XPM, PBM/PGM/PPM
        // and XBM handlers, in QImageReader's order), which the page decodes as Qt does (qtImage.ts). Not WebP nor
        // TIFF: the desktop app 4.7.6 has no plugin for either (only qgif, qico, qjpeg and qsvg), so it draws neither.
        xbmSize(p, n, width, height);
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

namespace {
//! Item L10u2: the thumbnail of the save under way (LeveImageProvider::setThumbnail)
ByteArray s_thumbnail;
}

void LeveImageProvider::setThumbnail(const ByteArray& png)
{
    s_thumbnail = png;
}

std::shared_ptr<Pixmap> LeveImageProvider::createPixmap(int w, int h, int, const Color&) const
{
    //! (only Score::createThumbnail makes a pixmap of a size: item L10u2, the page's PNG of it)
    if (!s_thumbnail.empty()) {
        return std::make_shared<Pixmap>(s_thumbnail, Size(w, h));
    }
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
    //! Item L10u2: Score::createThumbnail prints page 1 with it; the picture is the page's already (createPixmap), so
    //! what it draws is let go.
    return std::make_shared<BufferedPaintProvider>();
}

void LeveImageProvider::saveAsPng(std::shared_ptr<Pixmap> px, io::IODevice* device)
{
    //! Item L9r9: Score::cmdPaste saves the image pasted from another program as PNG; its Pixmap keeps the PNG the
    //! page made of the browser's paste event (leveedit.cpp's ClipboardMimeData), so it is written as it is. Item
    //! L10u2: so is the thumbnail's, the page's PNG of page 1.
    if (px && device && !px->data().empty()) {
        device->write(px->data());
    }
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

//! Item L4t2: the bounds of the drawing of each SVG file without a viewBox, width or height, by its text, as the page
//! measured them (svgImage.ts's qtBounds: QSvgNode::bounds): x, y, width and height. Kept while the engine runs.
std::map<std::string, std::array<double, 4> > s_svgBounds;
//! The files read without their bounds known yet (leve_svg_unmeasured), and those handed to the page to measure.
std::set<std::string> s_svgUnmeasured;
std::vector<std::string> s_svgMeasuring;
}

std::string svgUnmeasuredJson()
{
    s_svgMeasuring.assign(s_svgUnmeasured.begin(), s_svgUnmeasured.end());
    s_svgUnmeasured.clear();
    std::string out = "[";
    for (const std::string& text : s_svgMeasuring) {
        if (out.size() > 1) {
            out += ',';
        }
        out += '"';
        for (const char c : text) {
            if (c == '"' || c == '\\') {
                out += '\\';
                out += c;
            } else if (static_cast<unsigned char>(c) < 0x20) {
                char escaped[8];
                std::snprintf(escaped, sizeof(escaped), "\\u%04x", c);
                out += escaped;
            } else {
                out += c;
            }
        }
        out += '"';
    }
    return out + "]";
}

void svgMeasured(int index, double x, double y, double width, double height)
{
    if (index >= 0 && size_t(index) < s_svgMeasuring.size()) {
        s_svgBounds[s_svgMeasuring[size_t(index)]] = { x, y, width, height };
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
    // QSvgTinyDocument::size. Without a viewBox Qt takes the drawing's bounds (QSvgTinyDocument::viewBox, which is
    // QSvgNode::bounds then, and draws that rectangle stretched to the target, as with preserveAspectRatio="none"). Item
    // L4t2: the page measures them (svgImage.ts's qtBounds, with the fonts of the texts) after the score opens, and
    // opens it again; until then the file has no size, and none when the page could not read it (0 by 0).
    bool implicitBox = false;
    if (!hasBox) {
        const auto measured = s_svgBounds.find(text);
        if (measured == s_svgBounds.end()) {
            s_svgUnmeasured.insert(text);
            return;
        }
        for (int i = 0; i < 4; ++i) {
            box[i] = measured->second[i];
        }
        hasBox = true;
        implicitBox = true;
    }
    if (sizeWidth <= 0 || sizeHeight <= 0) {
        size = SizeF(std::lround(box[2]), std::lround(box[3]));
    } else {
        size = SizeF(widthPercent ? std::lround(0.01 * sizeWidth * box[2]) : sizeWidth,
                     heightPercent ? std::lround(0.01 * sizeHeight * box[3]) : sizeHeight);
    }
    // (an empty drawing: Qt maps nothing to the target, QSvgTinyDocument::mapSourceToTarget)
    if (implicitBox && !(box[2] > 0 && box[3] > 0)) {
        return;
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
