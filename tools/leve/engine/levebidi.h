/*
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * Item L2u3: what Qt's QTextEngine::itemize reads to divide a text besides the script: each character's bidi level
 * (QBidiAlgorithm) and the emoji sequences (the emoji segmenter), and the visual order of the items it makes
 * (QTextEngine::bidiReorder). Qt 6.10.2's src/gui/text/qtextengine.cpp without Qt, with Qt's own Unicode data
 * (levebididata.h, tools/leve/qt-bidi.mjs). Qt works on UTF-16 and gives the low half of a surrogate pair the
 * class NSM, which takes the high half's; here each character is one code point, with the same levels.
 */
#pragma once

#include <cstdint>
#include <string>
#include <vector>

namespace leve::bidi {
//! QChar::Direction
enum Direction : uint8_t {
    DirL, DirR, DirEN, DirES, DirET, DirAN, DirCS, DirB, DirS, DirWS, DirON,
    DirLRE, DirLRO, DirAL, DirRLE, DirRLO, DirPDF, DirNSM, DirBN,
    DirLRI, DirRLI, DirFSI, DirPDI
};

//! QChar::direction
Direction direction(char32_t ucs4);

//! QtPrivate::isRightToLeft: whether the first strong character (outside isolates) is right to left
bool isRightToLeft(const char32_t* text, size_t length);

//! QBidiAlgorithm::process: each character's bidi level, in a paragraph right to left when `rtl`. False, with every
//! level 0, when the paragraph is left to right and no character asks for the algorithm (checkForBidi).
bool levels(const std::u32string& text, bool rtl, std::vector<uint8_t>& out);

//! The emoji segmenter of QTextEngine::itemize (QFontEngine::disableEmojiSegmenter off): whether each character is in
//! an emoji sequence, whose characters take the script QFontDatabasePrivate::Script_Emoji.
std::vector<bool> emojiSequences(const std::u32string& text);

//! QTextEngine::bidiReorder: the items, by their bidi levels, in the order they are drawn from the left
std::vector<int> visualOrder(const std::vector<uint8_t>& levels);
}
