/*
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * QTextCodec without Qt (levetextcodec.h, items L4b4 and L4m). Each decoder follows its Qt 6.10.2 code (qt5compat,
 * src/core5/codecs: qgb18030codec.cpp, qbig5codec.cpp, qeucjpcodec.cpp, qjiscodec.cpp, qsjiscodec.cpp, qjpunicode.cpp,
 * qeuckrcodec.cpp, qtsciicodec.cpp, qisciicodec.cpp, qsimplecodec.cpp, qlatincodec.cpp, qutfcodec.cpp,
 * qwindowscodec.cpp; and qtbase's qstringconverter.cpp for UTF-16, UTF-32 and System) as
 * QTextCodec::toUnicode(const QByteArray&) calls it, with a fresh stateless state: replacement U+FFFD, and a character
 * cut off at the end dropped (UTF-16 and UTF-32 put U+FFFD there). The tables are Qt's, as data files
 * (tools/leve/qt-codec-tables.mjs, tools/leve/engine/codecs).
 */
#include "levetextcodec.h"

#include <cstdio>
#include <cstring>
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
    int index;
    const char* name;
    std::vector<const char*> aliases;
};

//! The names and aliases of each codec, as Qt gives them (name() and aliases()), in the order Qt registers them
//! (setup() in qtextcodec.cpp). Preferences > Import lists them all (leve/src/importPrefs.ts, OVERTURE_CHARSETS).
const std::vector<CodecName>& codecNames()
{
    using K = TextCodec::Kind;
    static const std::vector<CodecName> names = {
        { K::Tscii, 0, "TSCII", {} },
        // qisciicodec.cpp
        { K::Iscii, 0, "iscii-dev", {} },
        { K::Iscii, 1, "iscii-bng", {} },
        { K::Iscii, 2, "iscii-pnj", {} },
        { K::Iscii, 3, "iscii-gjr", {} },
        { K::Iscii, 4, "iscii-ori", {} },
        { K::Iscii, 5, "iscii-tml", {} },
        { K::Iscii, 6, "iscii-tlg", {} },
        { K::Iscii, 7, "iscii-knd", {} },
        { K::Iscii, 8, "iscii-mlm", {} },
        // qsimplecodec.cpp (the order of simple.bin)
        { K::Simple, 0, "KOI8-R", { "csKOI8R" } },
        { K::Simple, 1, "KOI8-U", { "KOI8-RU" } },
        { K::Simple, 2, "ISO-8859-2", { "latin2", "iso-ir-101", "csISOLatin2" } },
        { K::Simple, 3, "ISO-8859-3", { "latin3", "iso-ir-109", "csISOLatin3" } },
        { K::Simple, 4, "ISO-8859-4", { "latin4", "iso-ir-110", "csISOLatin4" } },
        { K::Simple, 5, "ISO-8859-5", { "cyrillic", "iso-ir-144", "csISOLatinCyrillic" } },
        { K::Simple, 6, "ISO-8859-6", { "ISO-8859-6-I", "ECMA-114", "ASMO-708", "arabic", "iso-ir-127", "csISOLatinArabic" } },
        { K::Simple, 7, "ISO-8859-7", { "ECMA-118", "greek", "iso-ir-126", "csISOLatinGreek" } },
        { K::Simple, 8, "ISO-8859-8", { "ISO 8859-8-I", "iso-ir-138", "hebrew", "csISOLatinHebrew" } },
        { K::Simple, 9, "ISO-8859-9", { "iso-ir-148", "latin5", "csISOLatin5" } },
        { K::Simple, 10, "ISO-8859-10", { "iso-ir-157", "latin6", "ISO-8859-10:1992", "csISOLatin6" } },
        { K::Simple, 11, "ISO-8859-13", {} },
        { K::Simple, 12, "ISO-8859-14", { "iso-ir-199", "latin8", "iso-celtic" } },
        { K::Simple, 13, "ISO-8859-16", { "iso-ir-226", "latin10" } },
        { K::Simple, 14, "IBM850", { "CP850", "csPC850Multilingual" } },
        { K::Simple, 15, "IBM874", { "CP874" } },
        { K::Simple, 16, "IBM866", { "CP866", "csIBM866" } },
        { K::Simple, 17, "windows-1250", { "CP1250" } },
        { K::Simple, 18, "windows-1251", { "CP1251" } },
        { K::Simple, 19, "windows-1252", { "CP1252" } },
        { K::Simple, 20, "windows-1253", { "CP1253" } },
        { K::Simple, 21, "windows-1254", { "CP1254" } },
        { K::Simple, 22, "windows-1255", { "CP1255" } },
        { K::Simple, 23, "windows-1256", { "CP1256" } },
        { K::Simple, 24, "windows-1257", { "CP1257" } },
        { K::Simple, 25, "windows-1258", { "CP1258" } },
        { K::Simple, 26, "macintosh", { "Apple Roman", "MacRoman" } },
        { K::Simple, 27, "WINSAMI2", { "WS2" } },
        { K::Simple, 28, "TIS-620", { "ISO 8859-11" } },
        { K::Simple, 29, "hp-roman8", { "roman8", "csHPRoman8" } },
        { K::Gb18030, 0, "GB18030", {} },
        { K::Gbk, 0, "GBK", { "CP936", "MS936", "windows-936" } },
        { K::Gb2312, 0, "GB2312", {} },
        { K::EucJp, 0, "EUC-JP", {} },
        { K::Jis, 0, "ISO-2022-JP", { "JIS7" } },
        { K::Sjis, 0, "Shift_JIS", { "SJIS", "MS_Kanji" } },
        { K::EucKr, 0, "EUC-KR", {} },
        { K::Cp949, 0, "windows-949", { "CP949" } },
        { K::Big5, 0, "Big5", { "Big5-ETen", "CP950" } },
        { K::Big5hkscs, 0, "Big5-HKSCS", {} },
        // QWindowsLocalCodec, on Windows
        { K::System, 0, "System", {} },
        { K::Utf16, 0, "UTF-16", {} },
        { K::Utf16be, 0, "UTF-16BE", {} },
        { K::Utf16le, 0, "UTF-16LE", {} },
        { K::Utf32, 0, "UTF-32", {} },
        { K::Utf32be, 0, "UTF-32BE", {} },
        { K::Utf32le, 0, "UTF-32LE", {} },
        { K::Latin15, 0, "ISO-8859-15", { "latin9" } },
        { K::Latin1, 0, "ISO-8859-1", { "latin1", "CP819", "IBM819", "iso-ir-100", "csISOLatin1" } },
        { K::Utf8, 0, "UTF-8", {} },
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

// qcodecmacros_p.h, the Japanese and Korean ones
inline bool isKana(unsigned c) { return c >= 0xa1 && c <= 0xdf; }
inline bool isEucChar(unsigned c) { return c >= 0xa1 && c <= 0xfe; }
inline bool isCP949Char(unsigned c) { return c >= 0x81 && c <= 0xa0; }
inline bool isJisChar(unsigned c) { return c >= 0x21 && c <= 0x7e; }
inline bool isSjisChar1(unsigned c) { return (c >= 0x81 && c <= 0x9f) || (c >= 0xe0 && c <= 0xfc); }
inline bool isSjisChar2(unsigned c) { return c >= 0x40 && c != 0x7f && c <= 0xfc; }
inline bool isUserDefinedChar1(unsigned c) { return c >= 0xf0 && c <= 0xfc; }

//! QJpUnicodeConv as QJpUnicodeConv::newConverter(Default) makes it without UNICODEMAP_JP (the desktop app does not
//! set it): QJpUnicodeConv_Unicode_ASCII with no rules, so no user-defined, NEC, IBM or CP932 characters.
struct JpConv {
    const std::vector<uint16_t>* jisx0208 = nullptr;
    const std::vector<uint16_t>* jisx0212 = nullptr;

    //! jisx0201ToUnicode11
    static unsigned jisx0201ToUnicode11(unsigned h, unsigned l)
    {
        if (h == 0x00) {
            if (l < 0x80) {
                if (l == 0x5c) {
                    return 0x00a5; // YEN SIGN
                } else if (l == 0x7e) {
                    return 0x203e; // OVERLINE
                }
                return l;
            } else if (0xa1 <= l && l <= 0x00df) {
                return 0xff61 + l - 0x00a1;
            }
        }
        return 0;
    }

    //! QJpUnicodeConv::jisx0201ToUnicode(uint jis) (Latin and Kana as the base class has them)
    static unsigned jisx0201ToUnicode(unsigned jis)
    {
        const unsigned h = (jis & 0xff00) >> 8;
        const unsigned l = jis & 0x00ff;
        if (h == 0 && (isLatin(l) || isKana(l))) {
            return jisx0201ToUnicode11(h, l);
        }
        return 0;
    }

    //! QJpUnicodeConv_Unicode_ASCII::jisx0208ToUnicode, then QJpUnicodeConv's (no NEC characters), then the table
    unsigned jisx0208ToUnicode(unsigned h, unsigned l) const
    {
        if (h == 0x21 && l == 0x40) {
            return 0xff3c;
        }
        if (h == 0x2d && isJisChar(l)) {
            return 0;
        }
        if (0x21 <= h && h <= 0x7e && 0x21 <= l && l <= 0x7e) {
            const size_t i = (h - 0x21) * 0x5e + (l - 0x21);
            return i < jisx0208->size() ? (*jisx0208)[i] : 0;
        }
        return 0;
    }

    //! QJpUnicodeConv_Unicode_ASCII::jisx0212ToUnicode, then QJpUnicodeConv's (no IBM characters), then the table
    unsigned jisx0212ToUnicode(unsigned h, unsigned l) const
    {
        if (h == 0x22 && l == 0x37) {
            return 0xff5e;
        }
        if ((h == 0x73 && 0x73 <= l && l <= 0x7e) || (h == 0x74 && isJisChar(l))) {
            return 0;
        }
        if (0x21 <= h && h <= 0x7e && 0x21 <= l && l <= 0x7e) {
            const size_t i = (h - 0x21) * 0x5e + (l - 0x21);
            return i < jisx0212->size() ? (*jisx0212)[i] : 0;
        }
        return 0;
    }

    //! sjisToJisx0208
    static unsigned sjisToJisx0208(unsigned h, unsigned l)
    {
        if (((0x81 <= h && h <= 0x9f) || (0xe0 <= h && h <= 0xef)) && (0x40 <= l && l != 0x7f && l <= 0xfc)) {
            if (l < 0x9f) {
                return (((h << 1) - ((h <= 0x9f) ? 0x00e1 : 0x0161)) << 8) | (l - ((l <= 0x7f) ? 0x1f : 0x20));
            } else {
                return (((h << 1) - ((h <= 0x9f) ? 0x00e1 : 0x0161) + 1) << 8) | (l - 0x7e);
            }
        }
        return 0;
    }

    //! QJpUnicodeConv::sjisToUnicode, for a first byte that is not 0
    unsigned sjisToUnicode(unsigned h, unsigned l) const
    {
        if (isSjisChar1(h) && isSjisChar2(l)) {
            const unsigned jis = sjisToJisx0208(h, l);
            return jisx0208ToUnicode((jis & 0xff00) >> 8, jis & 0x00ff);
        }
        return 0;
    }
};

//! ksc2unicode (qeuckrcodec.cpp); ksc5601.bin holds the symbol (1115), hangul (2350) and hanja (4888) tables
unsigned ksc2unicode(const std::vector<uint16_t>& ksc, unsigned code)
{
    const int ch1 = int(code >> 8);
    const int ch2 = int(code & 0x00ff);
    if (ch1 < 0x80 || (ch1 - 0x80) <= 0x20 || (ch1 - 0x80) >= 0x7e || (ch1 - 0x80) == 0x49) {
        return 0;
    }
    if (ch2 < 0x80 || (ch2 - 0x80) <= 0x20 || (ch2 - 0x80) >= 0x7f) {
        return 0;
    }
    const int idx = (ch1 - 0x80 - 0x21) * 94 + (ch2 - 0x80 - 0x21);
    size_t at;
    if (idx >= 1410 && idx < 1410 + 2350) {
        at = 1115 + size_t(idx - 1410); // Hangul: row 16 - row 40
    } else if (idx >= 3854) {
        at = 1115 + 2350 + size_t(idx - 3854); // Hanja: row 42 - row 93
    } else if (idx <= 1114) {
        at = size_t(idx);
    } else {
        return 0;
    }
    return at < ksc.size() ? ksc[at] : 0;
}

// qisciicodec.cpp
const uint16_t ISCII_BASE[9] = { 0x900, 0x980, 0xa00, 0xa80, 0xb00, 0xb80, 0xc00, 0xc80, 0xd00 };
constexpr unsigned char ISCII_INV = 0xFF;
//! iscii_to_uni_table: iscii range from 0xa0 - 0xff
const unsigned char ISCII_TO_UNI[0x60] = {
    0x00, 0x01, 0x02, 0x03, 0x05, 0x06, 0x07, 0x08, 0x09, 0x0a, 0x0b, 0x0e, 0x0f, 0x20, 0x0d, 0x12,
    0x13, 0x14, 0x11, 0x15, 0x16, 0x17, 0x18, 0x19, 0x1a, 0x1b, 0x1c, 0x1d, 0x1e, 0x1f, 0x20, 0x21,
    0x22, 0x23, 0x24, 0x25, 0x26, 0x27, 0x28, 0x29, 0x2a, 0x2b, 0x2c, 0x2d, 0x2e, 0x2f, 0x5f, 0x30,
    0x31, 0x32, 0x33, 0x34, 0x35, 0x36, 0x37, 0x38, 0x39, ISCII_INV, 0x3e, 0x3f, 0x40, 0x41, 0x42, 0x43,
    0x46, 0x47, 0x48, 0x45, 0x4a, 0x4b, 0x4c, 0x49, 0x4d, 0x3c, 0x64, 0x00, 0x00, 0x00, 0x00, 0x00,
    0x00, 0x66, 0x67, 0x68, 0x69, 0x6a, 0x6b, 0x6c, 0x6d, 0x6e, 0x6f, 0x00, 0x00, 0x00, 0x00, 0x00
};

// qjiscodec.cpp
enum Iso2022State {
    Ascii, JISX0201_Latin, JISX0201_Kana, JISX0208_1978, JISX0208_1983, JISX0212, UnknownState
};
const char ESC_CHARS[] = "()*+-./";
}

TextCodec::TextCodec(Kind kind, int index)
    : m_kind(kind), m_index(index)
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
    case Kind::EucJp:
    case Kind::Jis:
        m_jisx0208 = table<uint16_t>("jisx0208.bin");
        m_jisx0212 = table<uint16_t>("jisx0212.bin");
        return m_jisx0208 && m_jisx0212;
    case Kind::Sjis:
        m_jisx0208 = table<uint16_t>("jisx0208.bin");
        return m_jisx0208;
    case Kind::EucKr:
        m_ksc5601 = table<uint16_t>("ksc5601.bin");
        return m_ksc5601;
    case Kind::Cp949:
        m_ksc5601 = table<uint16_t>("ksc5601.bin");
        m_cp949 = table<uint16_t>("cp949.bin");
        return m_ksc5601 && m_cp949;
    case Kind::Tscii:
        m_tscii = table<uint16_t>("tscii.bin");
        return m_tscii && m_tscii->size() == 128 * 3;
    case Kind::Simple:
        m_simple = table<uint16_t>("simple.bin");
        return m_simple && m_simple->size() == 30 * 128;
    case Kind::System:
    case Kind::Iscii:
    case Kind::Utf16:
    case Kind::Utf16be:
    case Kind::Utf16le:
    case Kind::Utf32:
    case Kind::Utf32be:
    case Kind::Utf32le:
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
    static std::map<size_t, std::unique_ptr<TextCodec> > codecs;
    const std::vector<CodecName>& names = codecNames();
    // Qt puts each codec it makes first in its list (QTextCodec::QTextCodec, prepend): the last one registered is
    // looked at first
    for (size_t at = names.size(); at-- > 0;) {
        const CodecName& codec = names[at];
        bool matches = nameMatch(codec.name, name.c_str());
        for (const char* alias : codec.aliases) {
            matches = matches || nameMatch(alias, name.c_str());
        }
        if (!matches) {
            continue;
        }
        std::unique_ptr<TextCodec>& made = codecs[at];
        if (!made) {
            made.reset(new TextCodec(codec.kind, codec.index));
        }
        if (!made->m_loaded) {
            made->m_loaded = made->load();
        }
        return made->m_loaded ? made.get() : nullptr;
    }
    LOGW() << "no codec " << name << ": the text is read as UTF-8";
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
    case Kind::System:
    // QWindowsLocalCodec: QLocal8Bit::convertToUnicode, which is QUtf8::convertToUnicode when the ANSI code page is
    // UTF-8, as in the desktop app: MuseScore4.exe's manifest sets it (activeCodePage UTF-8). Compared with the app.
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
    case Kind::EucJp: {
        // QEucJpCodec::convertToUnicode
        constexpr unsigned char Ss2 = 0x8e; // Single Shift 2
        constexpr unsigned char Ss3 = 0x8f; // Single Shift 3
        const JpConv conv { m_jisx0208, m_jisx0212 };
        unsigned char buf[2] = { 0, 0 };
        int nbuf = 0;
        for (size_t i = 0; i < len; i++) {
            const unsigned char ch = chars[i];
            switch (nbuf) {
            case 0:
                if (ch < 0x80) {
                    result.push_back(ch); // ASCII
                } else if (ch == Ss2 || ch == Ss3 || isEucChar(ch)) {
                    // JIS X 0201 Kana or JIS X 0212, or JIS X 0208
                    buf[0] = ch;
                    nbuf = 1;
                } else {
                    result.push_back(REPLACEMENT);
                }
                break;
            case 1:
                if (buf[0] == Ss2) {
                    // JIS X 0201 Kana
                    result.push_back(isKana(ch) ? validChar(JpConv::jisx0201ToUnicode(ch)) : REPLACEMENT);
                    nbuf = 0;
                } else if (buf[0] == Ss3) {
                    // JIS X 0212-1990
                    if (isEucChar(ch)) {
                        buf[1] = ch;
                        nbuf = 2;
                    } else {
                        result.push_back(REPLACEMENT);
                        nbuf = 0;
                    }
                } else {
                    // JIS X 0208-1990
                    result.push_back(isEucChar(ch) ? validChar(conv.jisx0208ToUnicode(buf[0] & 0x7f, ch & 0x7f)) : REPLACEMENT);
                    nbuf = 0;
                }
                break;
            case 2:
                // JIS X 0212
                result.push_back(isEucChar(ch) ? validChar(conv.jisx0212ToUnicode(buf[1] & 0x7f, ch & 0x7f)) : REPLACEMENT);
                nbuf = 0;
            }
        }
        break;
    }
    case Kind::Jis: {
        // QJisCodec::convertToUnicode
        constexpr unsigned char Esc = 0x1b;
        constexpr unsigned char So = 0x0e; // Shift Out
        constexpr unsigned char Si = 0x0f; // Shift In
        const JpConv conv { m_jisx0208, m_jisx0212 };
        unsigned char buf[4] = { 0, 0, 0, 0 };
        int nbuf = 0;
        Iso2022State state = Ascii;
        Iso2022State prev = Ascii;
        bool esc = false;
        for (size_t i = 0; i < len; i++) {
            const unsigned char ch = chars[i];
            if (esc) {
                // Escape sequence
                state = UnknownState;
                switch (nbuf) {
                case 0:
                    // (strchr also finds the 0 that ends ESC_CHARS)
                    if (ch == '$' || std::strchr(ESC_CHARS, ch)) {
                        buf[nbuf++] = ch;
                    } else {
                        nbuf = 0;
                        esc = false;
                    }
                    break;
                case 1:
                    if (buf[0] == '$') {
                        if (std::strchr(ESC_CHARS, ch)) {
                            buf[nbuf++] = ch;
                        } else {
                            switch (ch) {
                            case '@':
                                state = JISX0208_1978; // Esc $ @
                                break;
                            case 'B':
                                state = JISX0208_1983; // Esc $ B
                                break;
                            }
                            nbuf = 0;
                            esc = false;
                        }
                    } else {
                        if (buf[0] == '(') {
                            switch (ch) {
                            case 'B':
                                state = Ascii; // Esc (B
                                break;
                            case 'I':
                                state = JISX0201_Kana; // Esc (I
                                break;
                            case 'J':
                                state = JISX0201_Latin; // Esc (J
                                break;
                            }
                        }
                        nbuf = 0;
                        esc = false;
                    }
                    break;
                case 2:
                    if (buf[1] == '(' && ch == 'D') {
                        state = JISX0212; // Esc $ (D
                    }
                    nbuf = 0;
                    esc = false;
                    break;
                }
            } else if (ch == Esc) {
                // Escape sequence
                nbuf = 0;
                esc = true;
            } else if (ch == So) {
                // Shift out
                prev = state;
                state = JISX0201_Kana;
                nbuf = 0;
            } else if (ch == Si) {
                // Shift in
                state = (prev == Ascii || prev == JISX0201_Latin) ? prev : Ascii;
                nbuf = 0;
            } else if (nbuf == 0) {
                switch (state) {
                case Ascii:
                    if (ch < 0x80) {
                        result.push_back(ch);
                        break;
                    }
                    [[fallthrough]];
                case JISX0201_Latin:
                    result.push_back(validChar(JpConv::jisx0201ToUnicode(ch)));
                    break;
                case JISX0201_Kana:
                    result.push_back(validChar(JpConv::jisx0201ToUnicode(ch | 0x80)));
                    break;
                case JISX0208_1978:
                case JISX0208_1983:
                case JISX0212:
                    buf[nbuf++] = ch;
                    break;
                default:
                    result.push_back(REPLACEMENT);
                    break;
                }
            } else {
                switch (state) {
                case JISX0208_1978:
                case JISX0208_1983:
                    result.push_back(validChar(conv.jisx0208ToUnicode(buf[0] & 0x7f, ch & 0x7f)));
                    break;
                case JISX0212:
                    result.push_back(validChar(conv.jisx0212ToUnicode(buf[0] & 0x7f, ch & 0x7f)));
                    break;
                default:
                    result.push_back(REPLACEMENT);
                    break;
                }
                nbuf = 0;
            }
        }
        break;
    }
    case Kind::Sjis: {
        // QSjisCodec::convertToUnicode (sjisibmvdcToUnicode and cp932ToUnicode give nothing without their rules)
        const JpConv conv { m_jisx0208, nullptr };
        unsigned char buf = 0;
        int nbuf = 0;
        for (size_t i = 0; i < len; i++) {
            const unsigned char ch = chars[i];
            switch (nbuf) {
            case 0:
                if (ch < 0x80) {
                    result.push_back(validChar(ch));
                } else if (isKana(ch)) {
                    // JIS X 0201 Latin or JIS X 0201 Kana
                    result.push_back(validChar(JpConv::jisx0201ToUnicode(ch)));
                } else if (isSjisChar1(ch)) {
                    // JIS X 0208
                    buf = ch;
                    nbuf = 1;
                } else {
                    result.push_back(REPLACEMENT);
                }
                break;
            case 1:
                // JIS X 0208
                if (isSjisChar2(ch)) {
                    if (isUserDefinedChar1(buf)) {
                        result.push_back(REPLACEMENT);
                    } else {
                        result.push_back(validChar(conv.sjisToUnicode(buf, ch)));
                    }
                } else {
                    result.push_back(REPLACEMENT);
                }
                nbuf = 0;
                break;
            }
        }
        break;
    }
    case Kind::EucKr:
    case Kind::Cp949: {
        // QEucKrCodec::convertToUnicode and QCP949Codec::convertToUnicode
        const bool cp949 = m_kind == Kind::Cp949;
        unsigned char buf = 0;
        int nbuf = 0;
        for (size_t i = 0; i < len; i++) {
            const unsigned char ch = chars[i];
            switch (nbuf) {
            case 0:
                if (ch < 0x80) {
                    result.push_back(ch); // ASCII
                } else if (isEucChar(ch) || (cp949 && isCP949Char(ch))) {
                    // KSC 5601
                    buf = ch;
                    nbuf = 1;
                } else {
                    result.push_back(REPLACEMENT);
                }
                break;
            case 1:
                if (!cp949 || (isEucChar(ch) && !isCP949Char(buf))) {
                    // KSC 5601
                    result.push_back(isEucChar(ch) ? validChar(ksc2unicode(*m_ksc5601, (buf << 8) | ch)) : REPLACEMENT);
                } else {
                    // Rest of CP949
                    const int row = buf - 0x81;
                    int column;
                    if (0x41 <= ch && ch <= 0x5a) {
                        column = ch - 0x41;
                    } else if (0x61 <= ch && ch <= 0x7a) {
                        column = ch - 0x61 + 26;
                    } else if (0x81 <= ch && ch <= 0xfe) {
                        column = ch - 0x81 + 52;
                    } else {
                        result.push_back(REPLACEMENT);
                        nbuf = 0;
                        break;
                    }
                    const int internalCode = row < 32 ? row * 178 + column : 3008 + row * 84 + column;
                    // check whether the conversion is available in the table
                    if (internalCode < 0 || internalCode >= 8822 || size_t(internalCode) >= m_cp949->size()) {
                        result.push_back(REPLACEMENT);
                    } else {
                        result.push_back(validChar((*m_cp949)[size_t(internalCode)]));
                    }
                }
                nbuf = 0;
                break;
            }
        }
        break;
    }
    case Kind::Tscii:
        // QTsciiCodec::convertToUnicode: up to three characters a byte (qt_TSCIIToUnicode)
        for (size_t i = 0; i < len; i++) {
            const unsigned char ch = chars[i];
            if (ch < 0x80) {
                result.push_back(ch); // ASCII
            } else if (ch <= 0xfd) {
                const uint16_t* s = m_tscii->data() + (ch & 0x7f) * 3;
                int count = 0;
                for (int k = 0; k < 3; k++) {
                    if (s[k]) {
                        count = k + 1;
                    }
                }
                for (int k = 0; k < count; k++) {
                    result.push_back(s[k] ? char16_t(s[k]) : REPLACEMENT);
                }
            } else {
                result.push_back(REPLACEMENT); // Invalid
            }
        }
        break;
    case Kind::Iscii: {
        // QIsciiCodec::convertToUnicode
        const int base = ISCII_BASE[m_index];
        bool halant = false;
        for (size_t i = 0; i < len; ++i) {
            const char16_t ch = chars[i];
            if (ch < 0xa0) {
                result.push_back(ch);
            } else {
                const uint16_t c = ISCII_TO_UNI[ch - 0xa0];
                if (halant && (ch == ISCII_INV || ch == 0xe9)) {
                    // Consonant Halant inv -> Consonant Halant ZWJ; Consonant Halant Nukta -> Consonant Halant ZWJ
                    result.push_back(0x200d);
                } else if (halant && ch == 0xe8) {
                    // Consonant Halant Halant -> Consonant Halant ZWNJ
                    result.push_back(0x200c);
                } else {
                    result.push_back(char16_t(c + base));
                }
            }
            halant = chars[i] == 0xe8;
        }
        break;
    }
    case Kind::Simple: {
        // QSimpleTextCodec::convertToUnicode
        const uint16_t* values = m_simple->data() + m_index * 128;
        for (size_t i = 0; i < len; i++) {
            result.push_back(chars[i] > 127 ? char16_t(values[chars[i] - 128]) : char16_t(chars[i]));
        }
        break;
    }
    case Kind::Utf16:
    case Kind::Utf16be:
    case Kind::Utf16le: {
        // QUtf16::convertToUnicode with a stateless state: a byte order mark at the start picks the byte order of
        // UTF-16 (little-endian without one, as on this machine) and is left out; an odd last byte is U+FFFD
        if (len < 2) {
            break; // kept in the state, which is dropped
        }
        bool big = m_kind == Kind::Utf16be;
        char16_t ch = char16_t(chars[0] | (chars[1] << 8));
        if (m_kind == Kind::Utf16) {
            big = ch == 0xFFFE;
        }
        if (big) {
            ch = char16_t((ch >> 8) | ((ch & 0xff) << 8));
        }
        if (ch != 0xFEFF) {
            result.push_back(ch);
        }
        size_t i = 2;
        for (; i + 1 < len; i += 2) {
            result.push_back(big ? char16_t((chars[i] << 8) | chars[i + 1]) : char16_t(chars[i] | (chars[i + 1] << 8)));
        }
        if (i < len) {
            result.push_back(REPLACEMENT);
        }
        break;
    }
    case Kind::Utf32:
    case Kind::Utf32be:
    case Kind::Utf32le: {
        // QUtf32::convertToUnicode with a stateless state, as UTF-16; a character past U+10FFFF still becomes two
        // UTF-16 units, as QChar::fromUcs4 computes them
        if (len < 4) {
            break;
        }
        bool big = m_kind == Kind::Utf32be;
        if (m_kind == Kind::Utf32) {
            big = chars[0] == 0 && chars[1] == 0 && chars[2] == 0xfe && chars[3] == 0xff;
        }
        auto code = [&](size_t at) {
            return big ? (uint32_t(chars[at]) << 24) | (uint32_t(chars[at + 1]) << 16) | (uint32_t(chars[at + 2]) << 8) | chars[at + 3]
                   : (uint32_t(chars[at + 3]) << 24) | (uint32_t(chars[at + 2]) << 16) | (uint32_t(chars[at + 1]) << 8) | chars[at];
        };
        auto put = [&](uint32_t u) {
            if (u >= 0x10000) {
                result.push_back(char16_t((u >> 10) + 0xd7c0));
                result.push_back(char16_t(u % 0x400 + 0xdc00));
            } else {
                result.push_back(char16_t(u));
            }
        };
        const uint32_t first = code(0);
        if (first != 0xFEFF) {
            put(first);
        }
        size_t i = 4;
        for (; i + 3 < len; i += 4) {
            put(code(i));
        }
        if (i < len) {
            result.push_back(REPLACEMENT);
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
