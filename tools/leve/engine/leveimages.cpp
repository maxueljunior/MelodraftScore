/*
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * Item L4g: a score's images without Qt (leveimages.h).
 */
#include "leveimages.h"

#include <cstdint>
#include <cstring>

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
}
