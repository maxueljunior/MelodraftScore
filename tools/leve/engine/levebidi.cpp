/*
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * Item L2u3: QBidiAlgorithm, the emoji segmenter's use in QTextEngine::itemize and QTextEngine::bidiReorder, from Qt
 * 6.10.2's src/gui/text/qtextengine.cpp (LicenseRef-Qt-Commercial OR LGPL-3.0-only OR GPL-2.0-only OR GPL-3.0-only;
 * here under GPL-3.0), step by step, without Qt. The emoji scanner is the one Qt bundles (Google's emoji-segmenter
 * 0.4.0, Apache-2.0: emoji_presentation_scanner.c).
 */
#include "levebidi.h"

#include <algorithm>
#include <cstring>
#include <stdbool.h>

#include "levebididata.h"

namespace leve::bidi {
namespace {
//! A property of levebididata.h as runs: where each starts, and its value
struct Runs {
    std::vector<uint32_t> starts;
    std::vector<uint8_t> values;

    Runs(const uint8_t* data, size_t size)
    {
        uint32_t start = 0;
        for (size_t i = 0; i < size;) {
            uint32_t distance = 0;
            for (unsigned shift = 0; i < size; shift += 7) {
                const uint8_t b = data[i++];
                distance |= static_cast<uint32_t>(b & 127) << shift;
                if (!(b & 128)) {
                    break;
                }
            }
            start += distance;
            starts.push_back(start);
            values.push_back(i < size ? data[i++] : 0);
        }
    }

    uint8_t of(char32_t ucs4) const
    {
        const auto it = std::upper_bound(starts.begin(), starts.end(), static_cast<uint32_t>(ucs4));
        return values[static_cast<size_t>(it - starts.begin()) - 1];
    }
};

//! QUnicodeTables::EmojiFlags
constexpr unsigned FLAG_EMOJI = 1;
constexpr unsigned FLAG_EMOJI_PRESENTATION = 2;
constexpr unsigned FLAG_EMOJI_MODIFIER = 4;
constexpr unsigned FLAG_EMOJI_MODIFIER_BASE = 8;

unsigned emojiFlags(char32_t ucs4)
{
    static const Runs runs(bididata::EMOJI, sizeof(bididata::EMOJI));
    return ucs4 > 0x10FFFF ? 0 : runs.of(ucs4);
}

//! QChar::direction of a UTF-16 unit: a character beyond the BMP starts with a surrogate, whose class is L
Direction unitDirection(char32_t ucs4)
{
    return ucs4 > 0xFFFF ? DirL : direction(ucs4);
}

//! QScriptAnalysis's bidi fields
struct Analysis {
    Direction bidiDirection = DirL;
    uint8_t bidiLevel = 0;
    uint8_t bidiFlags = 0;
};
//! QScriptAnalysis::BidiFlags
enum BidiFlags : uint8_t {
    BidiBN = 1,
    BidiMaybeResetToParagraphLevel = 2,
    BidiResetToParagraphLevel = 4,
};

constexpr char32_t PARAGRAPH_SEPARATOR = 0x2029;

struct QBidiAlgorithm {
    QBidiAlgorithm(const char32_t* text, Analysis* analysis, int length, bool baseDirectionIsRtl)
        : text(text), analysis(analysis), length(length), baseLevel(baseDirectionIsRtl ? 1 : 0)
    {
    }

    struct IsolatePair {
        int start;
        int end;
    };

    void initScriptAnalysisAndIsolatePairs(std::vector<IsolatePair>& isolatePairs)
    {
        int isolateStack[128];
        int isolateLevel = 0;
        // load directions of string, and determine isolate pairs
        for (int i = 0; i < length; ++i) {
            int pos = i;
            const char32_t uc = text[i];
            const Direction dir = direction(uc);
            analysis[pos].bidiDirection = dir;
            switch (dir) {
            case DirLRE:
            case DirRLE:
            case DirLRO:
            case DirRLO:
            case DirPDF:
            case DirBN:
                analysis[pos].bidiFlags = BidiMaybeResetToParagraphLevel | BidiBN;
                break;
            case DirLRI:
            case DirRLI:
            case DirFSI:
                if (isolateLevel < 128) {
                    isolateStack[isolateLevel] = static_cast<int>(isolatePairs.size());
                    isolatePairs.push_back({ pos, length });
                }
                ++isolateLevel;
                analysis[pos].bidiFlags = BidiMaybeResetToParagraphLevel;
                break;
            case DirPDI:
                if (isolateLevel > 0) {
                    --isolateLevel;
                    if (isolateLevel < 128) {
                        isolatePairs[isolateStack[isolateLevel]].end = pos;
                    }
                }
                [[fallthrough]];
            case DirWS:
                analysis[pos].bidiFlags = BidiMaybeResetToParagraphLevel;
                break;
            case DirS:
            case DirB:
                analysis[pos].bidiFlags = BidiResetToParagraphLevel;
                if (uc == PARAGRAPH_SEPARATOR) {
                    // close all open isolates as we start a new paragraph
                    while (isolateLevel > 0) {
                        --isolateLevel;
                        if (isolateLevel < 128) {
                            isolatePairs[isolateStack[isolateLevel]].end = pos;
                        }
                    }
                }
                break;
            default:
                break;
            }
        }
    }

    struct DirectionalRun {
        int start;
        int end;
        int continuation;
        uint16_t level;
        bool isContinuation;
        bool hasContent;
    };

    void generateDirectionalRuns(const std::vector<IsolatePair>& isolatePairs, std::vector<DirectionalRun>& runs)
    {
        struct DirectionalStack {
            enum { MaxDepth = 125 };
            struct Item {
                uint16_t level;
                bool isOverride;
                bool isIsolate;
                int runBeforeIsolate;
            };
            Item items[128];
            int counter = 0;

            void push(Item i)
            {
                items[counter] = i;
                ++counter;
            }

            void pop() { --counter; }
            int depth() const { return counter; }
            const Item& top() const { return items[counter - 1]; }
        } stack;
        int overflowIsolateCount = 0;
        int overflowEmbeddingCount = 0;
        int validIsolateCount = 0;

        uint16_t level = baseLevel;
        bool override = false;
        stack.push({ level, false, false, -1 });

        int runStart = 0;
        int continuationFrom = -1;
        int lastRunWithContent = -1;
        bool runHasContent = false;

        auto appendRun = [&](int runEnd) {
            if (runEnd < runStart) {
                return;
            }
            bool isContinuation = false;
            if (continuationFrom != -1) {
                runs[continuationFrom].continuation = static_cast<int>(runs.size());
                isContinuation = true;
            } else if (lastRunWithContent != -1 && level == runs.at(lastRunWithContent).level) {
                runs[lastRunWithContent].continuation = static_cast<int>(runs.size());
                isContinuation = true;
            }
            if (runHasContent) {
                lastRunWithContent = static_cast<int>(runs.size());
            }
            runs.push_back({ runStart, runEnd, -1, level, isContinuation, runHasContent });
            runHasContent = false;
            runStart = runEnd + 1;
            continuationFrom = -1;
        };

        int isolatePairPosition = 0;

        for (int i = 0; i < length; ++i) {
            Direction dir = analysis[i].bidiDirection;

            auto doEmbed = [&](bool isRtl, bool isOverride, bool isIsolate) {
                if (isIsolate) {
                    if (override) {
                        analysis[i].bidiDirection = (level & 1) ? DirR : DirL;
                    }
                    runHasContent = true;
                    lastRunWithContent = -1;
                    ++isolatePairPosition;
                }
                int runBeforeIsolate = static_cast<int>(runs.size());
                uint16_t newLevel = isRtl ? ((stack.top().level + 1) | 1) : ((stack.top().level + 2) & ~1);
                if (newLevel <= DirectionalStack::MaxDepth && !overflowEmbeddingCount && !overflowIsolateCount) {
                    if (isIsolate) {
                        ++validIsolateCount;
                    } else {
                        runBeforeIsolate = -1;
                    }
                    appendRun(isIsolate ? i : i - 1);
                    stack.push({ newLevel, isOverride, isIsolate, runBeforeIsolate });
                    override = isOverride;
                    level = newLevel;
                } else {
                    if (isIsolate) {
                        ++overflowIsolateCount;
                    } else if (!overflowIsolateCount) {
                        ++overflowEmbeddingCount;
                    }
                }
                if (!isIsolate) {
                    if (override) {
                        analysis[i].bidiDirection = (level & 1) ? DirR : DirL;
                    } else {
                        analysis[i].bidiDirection = DirBN;
                    }
                }
            };

            switch (dir) {
            case DirLRE:
                doEmbed(false, false, false);
                break;
            case DirRLE:
                doEmbed(true, false, false);
                break;
            case DirLRO:
                doEmbed(false, true, false);
                break;
            case DirRLO:
                doEmbed(true, true, false);
                break;
            case DirLRI:
                doEmbed(false, false, true);
                break;
            case DirRLI:
                doEmbed(true, false, true);
                break;
            case DirFSI: {
                bool isRtl = false;
                if (isolatePairPosition < static_cast<int>(isolatePairs.size())) {
                    const IsolatePair& pair = isolatePairs.at(isolatePairPosition);
                    isRtl = isRightToLeft(text + pair.start + 1, static_cast<size_t>(pair.end - pair.start - 1));
                }
                doEmbed(isRtl, false, true);
                break;
            }

            case DirPDF:
                if (override) {
                    analysis[i].bidiDirection = (level & 1) ? DirR : DirL;
                } else {
                    analysis[i].bidiDirection = DirBN;
                }
                if (overflowIsolateCount) {
                    ; // do nothing
                } else if (overflowEmbeddingCount) {
                    --overflowEmbeddingCount;
                } else if (!stack.top().isIsolate && stack.depth() >= 2) {
                    appendRun(i);
                    stack.pop();
                    override = stack.top().isOverride;
                    level = stack.top().level;
                }
                break;
            case DirPDI:
                runHasContent = true;
                if (overflowIsolateCount) {
                    --overflowIsolateCount;
                } else if (validIsolateCount == 0) {
                    ; // do nothing
                } else {
                    appendRun(i - 1);
                    overflowEmbeddingCount = 0;
                    while (!stack.top().isIsolate) {
                        stack.pop();
                    }
                    continuationFrom = stack.top().runBeforeIsolate;
                    stack.pop();
                    override = stack.top().isOverride;
                    level = stack.top().level;
                    lastRunWithContent = -1;
                    --validIsolateCount;
                }
                if (override) {
                    analysis[i].bidiDirection = (level & 1) ? DirR : DirL;
                }
                break;
            case DirB:
                // paragraph separator, go down to base direction, reset all state
                if (text[i] == PARAGRAPH_SEPARATOR) {
                    appendRun(i - 1);
                    while (stack.counter > 1) {
                        // there might be remaining isolates on the stack that are missing a PDI. Those need to get
                        // a continuation indicating to take the eos from the end of the string (ie. the paragraph level)
                        const auto& t = stack.top();
                        if (t.isIsolate) {
                            runs[t.runBeforeIsolate].continuation = -2;
                        }
                        --stack.counter;
                    }
                    continuationFrom = -1;
                    lastRunWithContent = -1;
                    validIsolateCount = 0;
                    overflowIsolateCount = 0;
                    overflowEmbeddingCount = 0;
                    level = baseLevel;
                }
                break;
            default:
                runHasContent = true;
                [[fallthrough]];
            case DirBN:
                if (override) {
                    analysis[i].bidiDirection = (level & 1) ? DirR : DirL;
                }
                break;
            }
        }
        appendRun(length - 1);
        while (stack.counter > 1) {
            // there might be remaining isolates on the stack that are missing a PDI. Those need to get
            // a continuation indicating to take the eos from the end of the string (ie. the paragraph level)
            const auto& t = stack.top();
            if (t.isIsolate) {
                runs[t.runBeforeIsolate].continuation = -2;
            }
            --stack.counter;
        }
    }

    void resolveExplicitLevels(std::vector<DirectionalRun>& runs)
    {
        std::vector<IsolatePair> isolatePairs;

        initScriptAnalysisAndIsolatePairs(isolatePairs);
        generateDirectionalRuns(isolatePairs, runs);
    }

    struct IsolatedRunSequenceIterator {
        struct Position {
            int current = -1;
            int pos = -1;

            Position() = default;
            Position(int current, int pos)
                : current(current), pos(pos) {}

            bool isValid() const { return pos != -1; }
            void clear() { pos = -1; }
        };
        IsolatedRunSequenceIterator(const std::vector<DirectionalRun>& runs, int i)
            : runs(runs), current(i)
        {
            pos = runs.at(current).start;
        }

        int operator *() const { return pos; }
        bool atEnd() const { return pos < 0; }
        void operator++()
        {
            ++pos;
            if (pos > runs.at(current).end) {
                current = runs.at(current).continuation;
                if (current > -1) {
                    pos = runs.at(current).start;
                } else {
                    pos = -1;
                }
            }
        }

        void setPosition(Position p)
        {
            current = p.current;
            pos = p.pos;
        }

        Position position() const { return Position(current, pos); }
        bool operator !=(int position) const { return pos != position; }

        const std::vector<DirectionalRun>& runs;
        int current;
        int pos;
    };

    void resolveW1W2W3(const std::vector<DirectionalRun>& runs, int i, Direction sos)
    {
        Direction last = sos;
        Direction lastStrong = sos;
        IsolatedRunSequenceIterator it(runs, i);
        while (!it.atEnd()) {
            int pos = *it;

            // Rule W1: Resolve NSM
            Direction current = analysis[pos].bidiDirection;
            if (current == DirNSM) {
                current = last;
                analysis[pos].bidiDirection = current;
            } else if (current >= DirLRI) {
                last = DirON;
            } else if (current == DirBN) {
                current = last;
            } else {
                last = current;
            }

            // Rule W2
            if (current == DirEN && lastStrong == DirAL) {
                current = DirAN;
                analysis[pos].bidiDirection = current;
            }

            // remember last strong char for rule W2
            if (current == DirL || current == DirR) {
                lastStrong = current;
            } else if (current == DirAL) {
                // Rule W3
                lastStrong = current;
                analysis[pos].bidiDirection = DirR;
            }
            last = current;
            ++it;
        }
    }

    void resolveW4(const std::vector<DirectionalRun>& runs, int i, Direction sos)
    {
        // Rule W4
        Direction secondLast = sos;

        IsolatedRunSequenceIterator it(runs, i);
        int lastPos = *it;
        Direction last = analysis[lastPos].bidiDirection;

        ++it;
        while (!it.atEnd()) {
            int pos = *it;
            Direction current = analysis[pos].bidiDirection;
            if (current == DirBN) {
                ++it;
                continue;
            }
            if (last == DirES && current == DirEN && secondLast == DirEN) {
                last = DirEN;
                analysis[lastPos].bidiDirection = last;
            } else if (last == DirCS) {
                if (current == DirEN && secondLast == DirEN) {
                    last = DirEN;
                    analysis[lastPos].bidiDirection = last;
                } else if (current == DirAN && secondLast == DirAN) {
                    last = DirAN;
                    analysis[lastPos].bidiDirection = last;
                }
            }
            secondLast = last;
            last = current;
            lastPos = pos;
            ++it;
        }
    }

    void resolveW5(const std::vector<DirectionalRun>& runs, int i)
    {
        // Rule W5
        IsolatedRunSequenceIterator::Position lastETPosition;

        IsolatedRunSequenceIterator it(runs, i);
        int lastPos = *it;
        Direction last = analysis[lastPos].bidiDirection;
        if (last == DirET || last == DirBN) {
            lastETPosition = it.position();
        }

        ++it;
        while (!it.atEnd()) {
            int pos = *it;
            Direction current = analysis[pos].bidiDirection;
            if (current == DirBN) {
                ++it;
                continue;
            }
            if (current == DirET) {
                if (last == DirEN) {
                    current = DirEN;
                    analysis[pos].bidiDirection = current;
                } else if (!lastETPosition.isValid()) {
                    lastETPosition = it.position();
                }
            } else if (lastETPosition.isValid()) {
                if (current == DirEN) {
                    it.setPosition(lastETPosition);
                    while (it != pos) {
                        int p = *it;
                        analysis[p].bidiDirection = DirEN;
                        ++it;
                    }
                }
                lastETPosition.clear();
            }
            last = current;
            lastPos = pos;
            ++it;
        }
    }

    void resolveW6W7(const std::vector<DirectionalRun>& runs, int i, Direction sos)
    {
        Direction lastStrong = sos;
        IsolatedRunSequenceIterator it(runs, i);
        while (!it.atEnd()) {
            int pos = *it;

            // Rule W6
            Direction current = analysis[pos].bidiDirection;
            if (current == DirBN) {
                ++it;
                continue;
            }
            if (current == DirET || current == DirES || current == DirCS) {
                analysis[pos].bidiDirection = DirON;
            }
            // Rule W7
            else if (current == DirL || current == DirR) {
                lastStrong = current;
            } else if (current == DirEN && lastStrong == DirL) {
                analysis[pos].bidiDirection = lastStrong;
            }
            ++it;
        }
    }

    struct BracketPair {
        int first;
        int second;

        bool isValid() const { return second > 0; }

        Direction containedDirection(const Analysis* analysis, Direction embeddingDir) const
        {
            int isolateCounter = 0;
            Direction containedDir = DirON;
            for (int i = first + 1; i < second; ++i) {
                Direction dir = analysis[i].bidiDirection;
                if (isolateCounter) {
                    if (dir == DirPDI) {
                        --isolateCounter;
                    }
                    continue;
                }
                if (dir == DirL) {
                    containedDir = dir;
                    if (embeddingDir == dir) {
                        break;
                    }
                } else if (dir == DirR || dir == DirAN || dir == DirEN) {
                    containedDir = DirR;
                    if (embeddingDir == DirR) {
                        break;
                    }
                } else if (dir == DirLRI || dir == DirRLI || dir == DirFSI) {
                    ++isolateCounter;
                }
            }
            return containedDir;
        }
    };

    struct BracketStack {
        struct Item {
            Item() = default;
            Item(uint32_t pairedBracked, int position)
                : pairedBracked(pairedBracked), position(position) {}
            uint32_t pairedBracked = 0;
            int position = 0;
        };

        void push(uint32_t closingUnicode, int pos)
        {
            if (position < MaxDepth) {
                stack[position] = Item(closingUnicode, pos);
            }
            ++position;
        }

        int match(uint32_t unicode)
        {
            int p = position;
            while (--p >= 0) {
                if (stack[p].pairedBracked == unicode
                    // U+3009 and U+2329 are canonical equivalents of each other. Fortunately it's the only pair in Unicode 10
                    || (stack[p].pairedBracked == 0x3009 && unicode == 0x232a)
                    || (stack[p].pairedBracked == 0x232a && unicode == 0x3009)) {
                    position = p;
                    return stack[p].position;
                }
            }
            return -1;
        }

        enum { MaxDepth = 63 };
        Item stack[MaxDepth];
        int position = 0;

        bool overflowed() const { return position > MaxDepth; }
    };

    //! The bracket a BMP character is to rule N0 (QUnicodeTables::properties(char16_t)'s mirrorDiff and category, in the
    //! BMP only, as Qt asks it of the character's first UTF-16 unit), or nullptr
    static const bididata::Bracket* bracketOf(char32_t ucs4)
    {
        if (ucs4 > 0xFFFF) {
            return nullptr;
        }
        const bididata::Bracket* begin = bididata::BRACKETS;
        const bididata::Bracket* end = begin + sizeof(bididata::BRACKETS) / sizeof(bididata::BRACKETS[0]);
        const bididata::Bracket* it = std::lower_bound(begin, end, ucs4,
                                                       [](const bididata::Bracket& b, char32_t u) { return b.ch < u; });
        return it != end && it->ch == ucs4 ? it : nullptr;
    }

    void resolveN0(const std::vector<DirectionalRun>& runs, int i, Direction sos)
    {
        uint16_t level = runs.at(i).level;

        std::vector<BracketPair> bracketPairs;
        {
            BracketStack bracketStack;
            IsolatedRunSequenceIterator it(runs, i);
            while (!it.atEnd()) {
                int pos = *it;
                Direction dir = analysis[pos].bidiDirection;
                if (dir == DirON) {
                    // assumes no mirrored pirs outside BMP (util/unicode guarantees this):
                    if (const bididata::Bracket* b = bracketOf(text[pos])) {
                        // either opening or closing bracket
                        if (b->closing) {
                            // opening bracked
                            bracketStack.push(b->closing, static_cast<int>(bracketPairs.size()));
                            if (bracketStack.overflowed()) {
                                bracketPairs.clear();
                                break;
                            }
                            bracketPairs.push_back({ pos, -1 });
                        } else {
                            int pairPos = bracketStack.match(text[pos]);
                            if (pairPos != -1) {
                                bracketPairs[pairPos].second = pos;
                            }
                        }
                    }
                }
                ++it;
            }
        }

        Direction lastStrong = sos;
        IsolatedRunSequenceIterator it(runs, i);
        Direction embeddingDir = (level & 1) ? DirR : DirL;
        for (size_t k = 0; k < bracketPairs.size(); ++k) {
            const auto& pair = bracketPairs.at(k);
            if (!pair.isValid()) {
                continue;
            }
            Direction containedDir = pair.containedDirection(analysis, embeddingDir);
            if (containedDir == DirON) {
                continue;
            } else if (containedDir == embeddingDir) {
                analysis[pair.first].bidiDirection = embeddingDir;
                analysis[pair.second].bidiDirection = embeddingDir;
            } else {
                // case c.
                while (it.pos < pair.first) {
                    int pos = *it;
                    switch (analysis[pos].bidiDirection) {
                    case DirR:
                    case DirEN:
                    case DirAN:
                        lastStrong = DirR;
                        break;
                    case DirL:
                        lastStrong = DirL;
                        break;
                    default:
                        break;
                    }
                    ++it;
                }
                analysis[pair.first].bidiDirection = lastStrong;
                analysis[pair.second].bidiDirection = lastStrong;
            }
            for (int j = pair.second + 1; j < length; ++j) {
                if (unitDirection(text[j]) == DirNSM) {
                    analysis[j].bidiDirection = analysis[pair.second].bidiDirection;
                } else {
                    break;
                }
            }
        }
    }

    void resolveN1N2(const std::vector<DirectionalRun>& runs, int i, Direction sos, Direction eos)
    {
        // Rule N1 & N2
        Direction lastStrong = sos;
        IsolatedRunSequenceIterator::Position niPos;
        IsolatedRunSequenceIterator it(runs, i);
        while (1) {
            int pos = *it;

            Direction current = pos >= 0 ? analysis[pos].bidiDirection : eos;
            Direction currentStrong = current;
            switch (current) {
            case DirEN:
            case DirAN:
                currentStrong = DirR;
                [[fallthrough]];
            case DirL:
            case DirR:
                if (niPos.isValid()) {
                    Direction dir = currentStrong;
                    if (lastStrong != currentStrong) {
                        dir = (runs.at(i).level) & 1 ? DirR : DirL;
                    }
                    it.setPosition(niPos);
                    while (*it != pos) {
                        if (analysis[*it].bidiDirection != DirBN) {
                            analysis[*it].bidiDirection = dir;
                        }
                        ++it;
                    }
                    niPos.clear();
                }
                lastStrong = currentStrong;
                break;

            case DirBN:
            case DirS:
            case DirWS:
            case DirON:
            case DirFSI:
            case DirLRI:
            case DirRLI:
            case DirPDI:
            case DirB:
                if (!niPos.isValid()) {
                    niPos = it.position();
                }
                break;

            default:
                // Q_UNREACHABLE()
                break;
            }
            if (it.atEnd()) {
                break;
            }
            ++it;
        }
    }

    void resolveImplicitLevelsForIsolatedRun(const std::vector<DirectionalRun>& runs, int i)
    {
        // Rule X10
        int level = runs.at(i).level;
        int before = i - 1;
        while (before >= 0 && !runs.at(before).hasContent) {
            --before;
        }
        int level_before = (before >= 0) ? runs.at(before).level : baseLevel;
        int after = i;
        while (runs.at(after).continuation >= 0) {
            after = runs.at(after).continuation;
        }
        if (runs.at(after).continuation == -2) {
            after = static_cast<int>(runs.size());
        } else {
            ++after;
            while (after < static_cast<int>(runs.size()) && !runs.at(after).hasContent) {
                ++after;
            }
        }
        int level_after = (after == static_cast<int>(runs.size())) ? baseLevel : runs.at(after).level;
        Direction sos = (std::max(level_before, level) & 1) ? DirR : DirL;
        Direction eos = (std::max(level_after, level) & 1) ? DirR : DirL;

        resolveW1W2W3(runs, i, sos);
        resolveW4(runs, i, sos);
        resolveW5(runs, i);
        resolveW6W7(runs, i, sos);

        // Resolve neutral types

        // Rule N0
        resolveN0(runs, i, sos);
        resolveN1N2(runs, i, sos, eos);

        // Rules I1 & I2: set correct levels
        {
            uint16_t runLevel = runs.at(i).level;
            IsolatedRunSequenceIterator it(runs, i);
            while (!it.atEnd()) {
                int pos = *it;

                Direction current = analysis[pos].bidiDirection;
                switch (current) {
                case DirBN:
                    break;
                case DirL:
                    analysis[pos].bidiLevel = static_cast<uint8_t>((runLevel + 1) & ~1);
                    break;
                case DirR:
                    analysis[pos].bidiLevel = static_cast<uint8_t>(runLevel | 1);
                    break;
                case DirAN:
                case DirEN:
                    analysis[pos].bidiLevel = static_cast<uint8_t>((runLevel + 2) & ~1);
                    break;
                default:
                    // Q_UNREACHABLE()
                    break;
                }
                ++it;
            }
        }
    }

    void resolveImplicitLevels(const std::vector<DirectionalRun>& runs)
    {
        for (int i = 0; i < static_cast<int>(runs.size()); ++i) {
            if (runs.at(i).isContinuation) {
                continue;
            }

            resolveImplicitLevelsForIsolatedRun(runs, i);
        }
    }

    //! Qt reads the UTF-16 units here: a character beyond the BMP (its surrogate) never asks for the algorithm
    bool checkForBidi() const
    {
        if (baseLevel != 0) {
            return true;
        }
        for (int i = 0; i < length; ++i) {
            if (text[i] >= 0x590) {
                switch (unitDirection(text[i])) {
                case DirR: case DirAN:
                case DirLRE: case DirLRO: case DirAL:
                case DirRLE: case DirRLO: case DirPDF:
                case DirLRI: case DirRLI: case DirFSI: case DirPDI:
                    return true;
                default:
                    break;
                }
            }
        }
        return false;
    }

    bool process()
    {
        for (int i = 0; i < length; ++i) {
            analysis[i] = Analysis();
        }

        bool hasBidi = checkForBidi();

        if (!hasBidi) {
            return false;
        }

        {
            std::vector<DirectionalRun> runs;
            resolveExplicitLevels(runs);

            // now we have a list of isolated run sequences inside the vector of runs, that can be fed
            // through the implicit level resolving

            resolveImplicitLevels(runs);
        }

        // Rule L1:
        bool resetLevel = true;
        for (int i = length - 1; i >= 0; --i) {
            if (analysis[i].bidiFlags & BidiResetToParagraphLevel) {
                analysis[i].bidiLevel = static_cast<uint8_t>(baseLevel);
                resetLevel = true;
            } else if (resetLevel && analysis[i].bidiFlags & BidiMaybeResetToParagraphLevel) {
                analysis[i].bidiLevel = static_cast<uint8_t>(baseLevel);
            } else {
                resetLevel = false;
            }
        }

        // set directions for BN to the minimum of adjacent chars
        // This makes is possible to be conformant with the Bidi algorithm even though we don't
        // remove BN and explicit embedding chars from the stream of characters to reorder
        int lastLevel = baseLevel;
        int lastBNPos = -1;
        for (int i = 0; i < length; ++i) {
            if (analysis[i].bidiFlags & BidiBN) {
                if (lastBNPos < 0) {
                    lastBNPos = i;
                }
                analysis[i].bidiLevel = static_cast<uint8_t>(lastLevel);
            } else {
                int l = analysis[i].bidiLevel;
                if (lastBNPos >= 0) {
                    if (l < lastLevel) {
                        while (lastBNPos < i) {
                            analysis[lastBNPos].bidiLevel = static_cast<uint8_t>(l);
                            ++lastBNPos;
                        }
                    }
                    lastBNPos = -1;
                }
                lastLevel = l;
            }
        }
        if (lastBNPos >= 0 && baseLevel < lastLevel) {
            while (lastBNPos < length) {
                analysis[lastBNPos].bidiLevel = static_cast<uint8_t>(baseLevel);
                ++lastBNPos;
            }
        }

        return true;
    }

    const char32_t* text;
    Analysis* analysis;
    int length;
    char baseLevel;
};

namespace emoji {
//! QTextEngine's categories for the scanner
enum CharacterCategory {
    EMOJI = 0,
    EMOJI_TEXT_PRESENTATION = 1,
    EMOJI_EMOJI_PRESENTATION = 2,
    EMOJI_MODIFIER_BASE = 3,
    EMOJI_MODIFIER = 4,
    EMOJI_VS_BASE = 5,
    REGIONAL_INDICATOR = 6,
    KEYCAP_BASE = 7,
    COMBINING_ENCLOSING_KEYCAP = 8,
    COMBINING_ENCLOSING_CIRCLE_BACKSLASH = 9,
    ZWJ = 10,
    VS15 = 11,
    VS16 = 12,
    TAG_BASE = 13,
    TAG_SEQUENCE = 14,
    TAG_TERM = 15,
    OTHER = 16
};

typedef CharacterCategory* emoji_text_iter_t;

#include "emoji_presentation_scanner.c"
}
}

Direction direction(char32_t ucs4)
{
    static const Runs runs(bididata::DIRECTIONS, sizeof(bididata::DIRECTIONS));
    return ucs4 > 0x10FFFF ? DirL : static_cast<Direction>(runs.of(ucs4));
}

bool isRightToLeft(const char32_t* text, size_t length)
{
    int isolateLevel = 0;

    for (size_t i = 0; i < length; ++i) {
        switch (direction(text[i])) {
        case DirRLI:
        case DirLRI:
        case DirFSI:
            ++isolateLevel;
            break;
        case DirPDI:
            if (isolateLevel) {
                --isolateLevel;
            }
            break;
        case DirL:
            if (isolateLevel) {
                break;
            }
            return false;
        case DirR:
        case DirAL:
            if (isolateLevel) {
                break;
            }
            return true;
        default:
            break;
        }
    }
    return false;
}

bool levels(const std::u32string& text, bool rtl, std::vector<uint8_t>& out)
{
    std::vector<Analysis> analysis(text.size());
    QBidiAlgorithm bidi(text.data(), analysis.data(), static_cast<int>(text.size()), rtl);
    const bool hasBidi = bidi.process();
    out.resize(text.size());
    for (size_t i = 0; i < text.size(); ++i) {
        out[i] = analysis[i].bidiLevel;
    }
    return hasBidi;
}

std::vector<bool> emojiSequences(const std::u32string& text)
{
    using namespace emoji;
    std::vector<CharacterCategory> categories;
    categories.reserve(text.size());
    for (char32_t ucs4 : text) {
        const unsigned flags = emojiFlags(ucs4);
        if (ucs4 == 0x20E3) {
            categories.push_back(COMBINING_ENCLOSING_KEYCAP);
        } else if (ucs4 == 0x20E0) {
            categories.push_back(COMBINING_ENCLOSING_CIRCLE_BACKSLASH);
        } else if (ucs4 == 0xFE0E) {
            categories.push_back(VS15);
        } else if (ucs4 == 0xFE0F) {
            categories.push_back(VS16);
        } else if (ucs4 == 0x200D) {
            categories.push_back(ZWJ);
        } else if (ucs4 == 0x1F3F4) {
            categories.push_back(TAG_BASE);
        } else if (ucs4 == 0xE007F) {
            categories.push_back(TAG_TERM);
        } else if ((ucs4 >= 0xE0030 && ucs4 <= 0xE0039) || (ucs4 >= 0xE0061 && ucs4 <= 0xE007A)) {
            categories.push_back(TAG_SEQUENCE);
        } else if (ucs4 >= 0x1F1E6 && ucs4 <= 0x1F1FF) {
            categories.push_back(REGIONAL_INDICATOR);
        } else if ((ucs4 >= 0x0030 && ucs4 <= 0x0039) || ucs4 == 0x0023 || ucs4 == 0x002A) {
            // emoji_keycap_sequence = [0-9#*] \x{FE0F 20E3}
            categories.push_back(KEYCAP_BASE);
        } else if (flags & FLAG_EMOJI_MODIFIER_BASE) {
            categories.push_back(EMOJI_MODIFIER_BASE);
        } else if (flags & FLAG_EMOJI_MODIFIER) {
            categories.push_back(EMOJI_MODIFIER);
        } else if (flags & FLAG_EMOJI_PRESENTATION) {
            categories.push_back(EMOJI_EMOJI_PRESENTATION);
        } else if (flags & FLAG_EMOJI) {
            // If it's in the emoji list and doesn't have the emoji presentation, it is text presentation.
            categories.push_back(EMOJI_TEXT_PRESENTATION);
        } else {
            categories.push_back(OTHER);
        }
    }
    std::vector<bool> out(text.size(), false);
    emoji_text_iter_t begin = categories.data();
    emoji_text_iter_t end = begin + categories.size();
    for (emoji_text_iter_t it = begin; it < end;) {
        bool isEmoji = false;
        bool hasVs = false;
        emoji_text_iter_t next = scan_emoji_presentation(it, end, &isEmoji, &hasVs);
        if (next <= it) {
            next = it + 1;
        }
        for (emoji_text_iter_t p = it; p < next && p < end; ++p) {
            out[static_cast<size_t>(p - begin)] = isEmoji;
        }
        it = next;
    }
    return out;
}

std::vector<int> visualOrder(const std::vector<uint8_t>& levels)
{
    const int numItems = static_cast<int>(levels.size());
    std::vector<int> visualOrder(levels.size());

    // first find highest and lowest levels
    uint8_t levelLow = 128;
    uint8_t levelHigh = 0;
    int i = 0;
    while (i < numItems) {
        if (levels[i] > levelHigh) {
            levelHigh = levels[i];
        }
        if (levels[i] < levelLow) {
            levelLow = levels[i];
        }
        i++;
    }

    // implements reordering of the line (L2 according to BiDi spec):
    // L2. From the highest level found in the text to the lowest odd level on each line,
    // reverse any contiguous sequence of characters that are at that level or higher.

    // reversing is only done up to the lowest odd level
    if (!(levelLow % 2)) {
        levelLow++;
    }

    int count = numItems - 1;
    for (i = 0; i < numItems; i++) {
        visualOrder[i] = i;
    }

    while (levelHigh >= levelLow) {
        int k = 0;
        while (k < count) {
            while (k < count && levels[k] < levelHigh) {
                k++;
            }
            int start = k;
            while (k <= count && levels[k] >= levelHigh) {
                k++;
            }
            int end = k - 1;

            if (start != end) {
                for (int j = 0; j < (end - start + 1) / 2; j++) {
                    int tmp = visualOrder[start + j];
                    visualOrder[start + j] = visualOrder[end - j];
                    visualOrder[end - j] = tmp;
                }
            }
            k++;
        }
        levelHigh--;
    }
    return visualOrder;
}
}
