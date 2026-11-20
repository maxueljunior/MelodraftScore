/*
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * QTextCodec without Qt, for the Overture import (items L4b4 and L4m of docs/LEVE.md): its texts are decoded with the
 * character set of Preferences > Import ("Overture import character set", GBK by default; ovebase::OveSong in
 * src/importexport/ove, patch 0019). The desktop app 4.7.6 has Qt 6.10's Core5Compat, built without ICU, so its
 * codecs are Qt's own (src/core5/codecs of qt5compat): the light version has all of them, decoding as they do.
 */
#pragma once

#include <cstdint>
#include <string>
#include <vector>

#include "global/types/string.h"

namespace leve {
class TextCodec
{
public:
    //! In the order Qt registers them (qtextcodec.cpp, setup()). Iscii and Simple are several codecs each (index).
    enum class Kind {
        Tscii, Iscii, Simple, Gb18030, Gbk, Gb2312, EucJp, Jis, Sjis, EucKr, Cp949, Big5, Big5hkscs, System,
        Utf16, Utf16be, Utf16le, Utf32, Utf32be, Utf32le, Latin15, Latin1, Utf8
    };

    //! QTextCodec::codecForName: of the codecs, the last one Qt registers (each new one goes first in its list) whose
    //! name or one of its aliases matches `name`, letters and digits compared without case and the rest left out
    //! (qTextCodecNameMatch); nullptr when none does, or when the codec's table (a data file in /res/codecs) cannot be
    //! read. The table is read the first time.
    static const TextCodec* codecForName(const std::string& name);

    //! QTextCodec::toUnicode(const QByteArray&): the whole text, without a converter state (a character cut off at
    //! the end is dropped; an invalid one is U+FFFD), or, for the codecs that take Qt Core's converters (UTF-16,
    //! UTF-32, System), with a stateless one, as they do.
    muse::String toUnicode(const std::string& bytes) const;

    //! QString(const QByteArray&), what the Overture import does without a codec: UTF-8, as Qt decodes it.
    static muse::String fromUtf8AsQt(const std::string& bytes);

    Kind kind() const { return m_kind; }

private:
    TextCodec(Kind kind, int index);
    bool load();

    Kind m_kind;
    //! QIsciiCodec's idx, QSimpleTextCodec's forwardIndex
    int m_index = 0;
    bool m_loaded = false;
    //! gb18030-2.bin
    const std::vector<uint16_t>* m_gb2 = nullptr;
    //! gb18030-4.bin
    const std::vector<uint8_t>* m_gb4 = nullptr;
    //! big5.bin and big5hkscs.bin
    const std::vector<uint16_t>* m_big5 = nullptr;
    const std::vector<uint16_t>* m_big5hkscs = nullptr;
    //! jisx0208.bin and jisx0212.bin
    const std::vector<uint16_t>* m_jisx0208 = nullptr;
    const std::vector<uint16_t>* m_jisx0212 = nullptr;
    //! ksc5601.bin and cp949.bin
    const std::vector<uint16_t>* m_ksc5601 = nullptr;
    const std::vector<uint16_t>* m_cp949 = nullptr;
    //! tscii.bin, simple.bin
    const std::vector<uint16_t>* m_tscii = nullptr;
    const std::vector<uint16_t>* m_simple = nullptr;
};
}
