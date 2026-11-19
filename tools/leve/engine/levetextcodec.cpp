/*
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * QTextCodec without Qt (levetextcodec.h, item L4b4). Each decoder follows its Qt 6.10.2 code (qt5compat,
 * src/core5/codecs: qgb18030codec.cpp, qbig5codec.cpp, qlatincodec.cpp, qutfcodec.cpp) with no converter state,
 * as QTextCodec::toUnicode(const QByteArray&) calls it: replacement U+FFFD, and a character cut off at the end
 * dropped. The tables are Qt's, as data files (tools/leve/qt-codec-tables.mjs, tools/leve/engine/codecs).
 */
#include "levetextcodec.h"

#include <cstdio>
#include <map>
#include <memory>

#include "log.h"

namespace mu::iex::midi::MidiCharset {
//! The MIDI import's UTF-8 decoder, which decodes as Qt does (patch 0015).
muse::String fromUtf8AsQt(const char* text, size_t size, bool dropByteOrderMark);
}

using namespace leve;

namespace {
constexpr char16_t REPLACEMENT = 0xFFFD;

struct CodecName {
    TextCodec::Kind kind;
    const char* name;
    std::vector<const char*> aliases;
};

//! The names and aliases of each codec, as Qt gives them (name() and aliases()).
const std::vector<CodecName>& codecNames()
{
    static const std::vector<CodecName> names = {
        { TextCodec::Kind::Gb18030, "GB18030", {} },
        { TextCodec::Kind::Gbk, "GBK", { "CP936", "MS936", "windows-936" } },
        { TextCodec::Kind::Gb2312, "GB2312", {} },
        { TextCodec::Kind::Big5, "Big5", { "Big5-ETen", "CP950" } },
        { TextCodec::Kind::Big5hkscs, "Big5-HKSCS", {} },
        { TextCodec::Kind::Latin15, "ISO-8859-15", { "latin9" } },
        { TextCodec::Kind::Latin1, "ISO-8859-1", { "latin1", "CP819", "IBM819", "iso-ir-100", "csISOLatin1" } },
        { TextCodec::Kind::Utf8, "UTF-8", {} },
    };
    return names;
}

char qtolower(char c)
{
    return (c >= 'A' && c <= 'Z') ? char(c + 0x20) : c;
}

bool qisalnum(char c)
{
    return (c >= '0' && c <= '9') || ((c | 0x20) >= 'a' && (c | 0x20) <= 'z');
}

//! qstricmp: equal without case (ASCII)
bool equalIgnoringCase(const char* a, const char* b)
{
    for (; *a && *b; ++a, ++b) {
        if (qtolower(*a) != qtolower(*b)) {
            return false;
        }
    }
    return *a == *b;
}

//! qTextCodecNameMatch (qtextcodec.cpp, without ICU)
bool nameMatch(const char* n, const char* h)
{
    if (equalIgnoringCase(n, h)) {
        return true;
    }
    // if the letters and numbers are the same, we have a match
    while (*n != '\0') {
        if (qisalnum(*n)) {
            for (;;) {
                if (*h == '\0') {
                    return false;
                }
                if (qisalnum(*h)) {
                    break;
                }
                ++h;
            }
            if (qtolower(*n) != qtolower(*h)) {
                return false;
            }
            ++h;
        }
        ++n;
    }
    while (*h && !qisalnum(*h)) {
        ++h;
    }
    return *h == '\0';
}

//! A table file of /res/codecs, read once; nullptr when it cannot be read.
template<typename T>
const std::vector<T>* table(const char* file)
{
    static std::map<std::string, std::unique_ptr<std::vector<T> > > tables;
    auto found = tables.find(file);
    if (found != tables.end()) {
        return found->second.get();
    }
    std::unique_ptr<std::vector<T> > data;
    const std::string path = std::string("/res/codecs/") + file;
    if (std::FILE* f = std::fopen(path.c_str(), "rb")) {
        std::fseek(f, 0, SEEK_END);
        const long size = std::ftell(f);
        std::fseek(f, 0, SEEK_SET);
        if (size > 0 && size % sizeof(T) == 0) {
            data = std::make_unique<std::vector<T> >(size_t(size) / sizeof(T));
            if (std::fread(data->data(), 1, size_t(size), f) != size_t(size)) {
                data.reset();
            }
        }
        std::fclose(f);
    }
    if (!data) {
        LOGE() << "cannot read " << path;
    }
    return (tables[file] = std::move(data)).get();
}

// qcodecmacros_p.h
inline bool inRange(unsigned c, unsigned lower, unsigned upper) { return c >= lower && c <= upper; }
inline bool isLatin(unsigned c) { return c <= 0x7F; }
inline bool isByteInGb2312(unsigned c) { return inRange(c, 0xA1, 0xFE); }
inline bool is1stByte(unsigned c) { return inRange(c, 0x81, 0xFE); }
inline bool is2ndByteIn2Bytes(unsigned c) { return inRange(c, 0x40, 0xFE) && c != 0x7F; }
inline bool is2ndByteIn4Bytes(unsigned c) { return inRange(c, 0x30, 0x39); }
inline bool is3rdByte(unsigned c) { return inRange(c, 0x81, 0xFE); }
inline bool is4thByte(unsigned c) { return inRange(c, 0x30, 0x39); }
inline bool isUDA1(unsigned a, unsigned b) { return inRange(a, 0xAA, 0xAF) && inRange(b, 0xA1, 0xFE); }
inline bool isUDA2(unsigned a, unsigned b) { return inRange(a, 0xF8, 0xFE) && inRange(b, 0xA1, 0xFE); }
inline bool isUDA3(unsigned a, unsigned b) { return inRange(a, 0xA1, 0xA7) && inRange(b, 0x40, 0xA0) && b != 0x7F; }
inline bool isSecondByte(unsigned c) { return inRange(c, 0x40, 0x7E) || inRange(c, 0xA1, 0xFE); }
//! qValidChar and QValidChar: 0 is U+FFFD. What is kept is 16 bits, as Qt stores the result (a GB18030 character
//! past U+FFFF loses its upper bits there).
inline char16_t validChar(uint32_t u) { return u ? char16_t(u) : REPLACEMENT; }

//! qt_Gb18030ToUnicode: the character of the `len` bytes at gbstr; len becomes the bytes it took, 1 when invalid.
uint32_t gb18030ToUnicode(const std::vector<uint16_t>& two, const std::vector<uint8_t>* four, const unsigned char* gbstr,
                          int& len)
{
    uint32_t uni;
    const unsigned first = *gbstr;
    if (isLatin(first)) {
        len = 1;
        uni = first;
    } else if (is1stByte(first) && len >= 2) {
        const unsigned second = gbstr[1];
        if (is2ndByteIn2Bytes(second)) {
            len = 2;
            if (isUDA1(first, second)) {
                uni = 0xE000 + (first - 0xAA) * 94 + (second - 0xA1);
            } else if (isUDA2(first, second)) {
                uni = 0xE234 + (first - 0xF8) * 94 + (second - 0xA1);
            } else if (isUDA3(first, second)) {
                uni = 0xE4C6 + (first - 0xA1) * 96 + (second - 0x40) - ((second >= 0x80) ? 1 : 0);
            } else {
                // Use the mapping table
                unsigned i = (first - 0x81) * 190 + (second - 0x40) - ((second >= 0x80) ? 1 : 0);
                if (inRange(first, 0xA1, 0xA7)) {
                    i -= (first - 0xA0) * 96;
                }
                if (first > 0xA7) {
                    i -= 672;
                }
                if (inRange(first, 0xAA, 0xAF)) {
                    i -= (first - 0xAA) * 94;
                }
                if (first > 0xAF) {
                    i -= 564;
                }
                if (first >= 0xF8) {
                    i -= (first - 0xF8) * 94;
                }
                uni = i < two.size() ? two[i] : 0;
            }
        } else if (is2ndByteIn4Bytes(second) && len >= 4 && four) {
            const unsigned third = gbstr[2];
            const unsigned fourth = gbstr[3];
            if (is3rdByte(third) && is4thByte(fourth)) {
                // Valid 4-byte GB18030, whether defined or not
                const uint32_t gb4lin = (first - 0x81) * 12600 + (second - 0x30) * 1260 + (third - 0x81) * 10 + (fourth - 0x30);
                len = 4;
                if (gb4lin <= 0x99FB) {
                    /* GB+81308130 - GB+8431A439 */
                    // gb18030_to_ucs_index: 154 entries of begin, end, table offset, algorithmic offset
                    const uint8_t* g2u = four->data() + (gb4lin >> 8) * 6;
                    const unsigned low = gb4lin & 0xFF;
                    const unsigned tblOffset = g2u[2] | (g2u[3] << 8);
                    const unsigned algOffset = g2u[4] | (g2u[5] << 8);
                    if (low >= g2u[0] && low <= g2u[1]) {
                        const size_t at = 154 * 6 + size_t(gb4lin - tblOffset) * 2;
                        uni = at + 1 < four->size() ? uint32_t((*four)[at] | ((*four)[at + 1] << 8)) : 0;
                    } else {
                        uni = algOffset + low;
                    }
                } else if (inRange(gb4lin, 0x2E248, 0x12E247)) {
                    /* GB+90308130 - GB+E3329A35 */
                    uni = gb4lin - 0xE248;
                } else {
                    /* undefined or reserved area */
                    len = 1;
                    uni = REPLACEMENT;
                }
            } else {
                len = 1;
                uni = REPLACEMENT;
            }
        } else {
            len = 1;
            uni = REPLACEMENT;
        }
    } else {
        len = 1;
        uni = REPLACEMENT;
    }
    return uni;
}

//! qt_Big5hkscsToUnicode: 2 and the character, or 0
int big5hkscsToUnicode(const std::vector<uint16_t>& hkscs, const unsigned char* s, uint32_t* pwc)
{
    const unsigned c1 = s[0];
    if (c1 >= 0x81 && c1 <= 0xfe) {
        const unsigned c2 = s[1];
        if ((c2 >= 0x40 && c2 < 0x7f) || (c2 >= 0xa1 && c2 < 0xff)) {
            const unsigned i = 157 * (c1 - 0x81) + (c2 - (c2 >= 0xa1 ? 0x62 : 0x40));
            uint16_t wc = 0xfffd;
            if (i < 19782 && i < hkscs.size()) {
                wc = hkscs[i];
            }
            if (wc != 0xfffd) {
                *pwc = wc;
                return 2;
            }
        }
        return 0;
    } else if (c1 < 0x80) {
        *pwc = c1;
        return 1;
    }
    return 0;
}

//! qt_Big5ToUnicode: the four Big5 maps (each a count, then x, y pairs, sorted by x), then Big5-HKSCS's table
int big5ToUnicode(const std::vector<uint16_t>& maps, const std::vector<uint16_t>& hkscs, const unsigned char* buf,
                  uint32_t* u)
{
    size_t at = 0;
    const unsigned b5 = (buf[0] << 8) + buf[1];
    for (int i = 0; i < 4 && at < maps.size(); i++) {
        const int tableSize = maps[at];
        const uint16_t* map = maps.data() + at + 1;
        at += 1 + size_t(tableSize) * 2;
        int start = 0;
        int end = tableSize - 1;
        while (start <= end) {
            const int middle = (end + start + 1) / 2;
            if (map[middle * 2] == b5) {
                *u = map[middle * 2 + 1];
                return 2;
            } else if (map[middle * 2] > b5) {
                end = middle - 1;
            } else {
                start = middle + 1;
            }
        }
    }
    return big5hkscsToUnicode(hkscs, buf, u);
}
}

TextCodec::TextCodec(Kind kind)
    : m_kind(kind)
{
}

bool TextCodec::load()
{
    switch (m_kind) {
    case Kind::Gb18030:
        m_gb4 = table<uint8_t>("gb18030-4.bin");
        m_gb2 = table<uint16_t>("gb18030-2.bin");
        return m_gb2 && m_gb4 && m_gb4->size() >= 154 * 6;
    case Kind::Gbk:
    case Kind::Gb2312:
        m_gb2 = table<uint16_t>("gb18030-2.bin");
        return m_gb2;
    case Kind::Big5:
        m_big5 = table<uint16_t>("big5.bin");
        m_big5hkscs = table<uint16_t>("big5hkscs.bin");
        return m_big5 && m_big5hkscs;
    case Kind::Big5hkscs:
        m_big5hkscs = table<uint16_t>("big5hkscs.bin");
        return m_big5hkscs;
    case Kind::Latin15:
    case Kind::Latin1:
    case Kind::Utf8:
        return true;
    }
    return false;
}

const TextCodec* TextCodec::codecForName(const std::string& name)
{
    if (name.empty()) {
        return nullptr;
    }
    static std::map<Kind, std::unique_ptr<TextCodec> > codecs;
    for (const CodecName& codec : codecNames()) {
        bool matches = nameMatch(codec.name, name.c_str());
        for (const char* alias : codec.aliases) {
            matches = matches || nameMatch(alias, name.c_str());
        }
        if (!matches) {
            continue;
        }
        std::unique_ptr<TextCodec>& made = codecs[codec.kind];
        if (!made) {
            made.reset(new TextCodec(codec.kind));
        }
        if (!made->m_loaded) {
            made->m_loaded = made->load();
        }
        return made->m_loaded ? made.get() : nullptr;
    }
    LOGW() << "no codec " << name << " in the light version: the text is read as UTF-8";
    return nullptr;
}

muse::String TextCodec::fromUtf8AsQt(const std::string& bytes)
{
    return mu::iex::midi::MidiCharset::fromUtf8AsQt(bytes.data(), bytes.size(), false);
}

muse::String TextCodec::toUnicode(const std::string& bytes) const
{
    const unsigned char* chars = reinterpret_cast<const unsigned char*>(bytes.data());
    const size_t len = bytes.size();
    std::u16string result;
    result.reserve(len);

    switch (m_kind) {
    case Kind::Utf8:
        // QUtf8Codec: a byte order mark at the start is left out (a stateless converter's default)
        return mu::iex::midi::MidiCharset::fromUtf8AsQt(bytes.data(), bytes.size(), true);
    case Kind::Latin1:
    case Kind::Latin15:
        for (size_t i = 0; i < len; ++i) {
            char16_t c = chars[i];
            if (m_kind == Kind::Latin15) {
                switch (c) {
                case 0xa4: c = 0x20ac;
                    break;
                case 0xa6: c = 0x0160;
                    break;
                case 0xa8: c = 0x0161;
                    break;
                case 0xb4: c = 0x017d;
                    break;
                case 0xb8: c = 0x017e;
                    break;
                case 0xbc: c = 0x0152;
                    break;
                case 0xbd: c = 0x0153;
                    break;
                case 0xbe: c = 0x0178;
                    break;
                default:
                    break;
                }
            }
            result.push_back(c);
        }
        break;
    case Kind::Gb18030: {
        // QGb18030Codec::convertToUnicode
        unsigned char buf[4] = { 0, 0, 0, 0 };
        int nbuf = 0;
        for (size_t i = 0; i < len; i++) {
            const unsigned char ch = chars[i];
            switch (nbuf) {
            case 0:
                if (isLatin(ch)) {
                    result.push_back(ch);
                } else if (is1stByte(ch)) {
                    buf[0] = ch;
                    nbuf = 1;
                } else {
                    result.push_back(REPLACEMENT);
                }
                break;
            case 1:
                if (is2ndByteIn2Bytes(ch)) {
                    buf[1] = ch;
                    int clen = 2;
                    const uint32_t u = gb18030ToUnicode(*m_gb2, m_gb4, buf, clen);
                    result.push_back(clen == 2 ? validChar(uint16_t(u)) : REPLACEMENT);
                    nbuf = 0;
                } else if (is2ndByteIn4Bytes(ch)) {
                    buf[1] = ch;
                    nbuf = 2;
                } else {
                    result.push_back(REPLACEMENT);
                    nbuf = 0;
                }
                break;
            case 2:
                if (is3rdByte(ch)) {
                    buf[2] = ch;
                    nbuf = 3;
                } else {
                    result.push_back(REPLACEMENT);
                    nbuf = 0;
                }
                break;
            case 3:
                if (is4thByte(ch)) {
                    buf[3] = ch;
                    int clen = 4;
                    const uint32_t u = gb18030ToUnicode(*m_gb2, m_gb4, buf, clen);
                    result.push_back(clen == 4 ? validChar(u) : REPLACEMENT);
                } else {
                    result.push_back(REPLACEMENT);
                }
                nbuf = 0;
                break;
            }
        }
        break;
    }
    case Kind::Gbk:
    case Kind::Gb2312: {
        // QGbkCodec::convertToUnicode and QGb2312Codec::convertToUnicode
        const bool gb2312 = m_kind == Kind::Gb2312;
        unsigned char buf[2] = { 0, 0 };
        int nbuf = 0;
        for (size_t i = 0; i < len; i++) {
            const unsigned char ch = chars[i];
            switch (nbuf) {
            case 0:
                if (isLatin(ch)) {
                    result.push_back(ch);
                } else if (gb2312 ? isByteInGb2312(ch) : is1stByte(ch)) {
                    buf[0] = ch;
                    nbuf = 1;
                } else {
                    result.push_back(REPLACEMENT);
                }
                break;
            case 1:
                if (gb2312 ? isByteInGb2312(ch) : is2ndByteIn2Bytes(ch)) {
                    buf[1] = ch;
                    int clen = 2;
                    const uint32_t u = gb18030ToUnicode(*m_gb2, nullptr, buf, clen);
                    result.push_back(clen == 2 ? validChar(uint16_t(u)) : REPLACEMENT);
                } else {
                    result.push_back(REPLACEMENT);
                }
                nbuf = 0;
                break;
            }
        }
        break;
    }
    case Kind::Big5:
    case Kind::Big5hkscs: {
        // QBig5Codec::convertToUnicode and QBig5hkscsCodec::convertToUnicode
        unsigned char buf[2] = { 0, 0 };
        int nbuf = 0;
        for (size_t i = 0; i < len; i++) {
            const unsigned char ch = chars[i];
            switch (nbuf) {
            case 0:
                if (isLatin(ch)) {
                    result.push_back(ch);
                } else if (is1stByte(ch)) {
                    buf[0] = ch;
                    nbuf = 1;
                } else {
                    result.push_back(REPLACEMENT);
                }
                break;
            case 1:
                if (isSecondByte(ch)) {
                    uint32_t u = 0;
                    buf[1] = ch;
                    const int got = m_kind == Kind::Big5 ? big5ToUnicode(*m_big5, *m_big5hkscs, buf, &u)
                                    : big5hkscsToUnicode(*m_big5hkscs, buf, &u);
                    result.push_back(got == 2 ? validChar(u) : REPLACEMENT);
                } else {
                    result.push_back(REPLACEMENT);
                }
                nbuf = 0;
                break;
            }
        }
        break;
    }
    }
    muse::String text;
    text.reserve(result.size());
    for (char16_t c : result) {
        text.append(muse::Char(c));
    }
    return text;
}
