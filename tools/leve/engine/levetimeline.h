/*
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * View > Timeline (item L10n2): what the desktop's Timeline (src/notationscene/widgets/timeline.cpp, a QGraphicsView)
 * reads from the score to draw its rows: the meta rows' values (Timeline::drawGrid and its tempoMeta, timeMeta,
 * rehearsalMeta, keyMeta, barlineMeta, jumpMarkerMeta and measureMeta), the grid of measures by staff (colorBox) and
 * what of them the selection marks (drawSelection). The page lays them out and draws them (leve/src/timeline.ts); a
 * press on them selects as Timeline::mousePressEvent does (leve::selectionTimeline).
 */
#pragma once

#include <string>
#include <vector>

#include "global/types/string.h"

namespace mu::engraving {
class EngravingItem;
class Measure;
class Score;
class Segment;
}

namespace leve {
//! The meta rows, in Timeline::_metas's order (the Measures row is the last)
enum TimelineRow {
    TempoRow,
    TimeSigRow,
    RehearsalRow,
    KeySigRow,
    BarlineRow,
    JumpRow,
    MeasuresRow,
};

//! A value of a meta row (Timeline::addMetaValue's arguments), in the order the desktop adds them
struct TimelineMeta {
    int row = 0;
    //! The measure's index among the score's measures (the grid's column)
    int column = 0;
    //! The measure it selects and shows (null for the first key signature added when the score has none at its start,
    //! which a press does nothing with)
    mu::engraving::Measure* measure = nullptr;
    muse::String text;
    muse::String tip;
    //! At the measure's end (an end barline, a jump, and the markers that end a section: addMetaValue's _repeatInfo)
    bool end = false;
    //! Where its stagger comes from: 0 its row's (staggerArr), 1 the markers' (drawGrid's `stagger`), 2 the jumps'
    //! (_repeatInfo's count, which the end repeats add to)
    int stagger = 0;
    //! The barline's type (BarLineType) for a barline drawn as a picture, else 0
    int bar = 0;
    //! Item L10n3: what drawGrid adds in one go (a segment's values, the first key signature added when the score has
    //! none at its start, a measure's markers, its jumps), counted up through the score: the values of one go follow
    //! the meta rows' order, which the page lets the user change (Timeline::swapMeta)
    int group = 0;
    int type = 0;
    mu::engraving::EngravingItem* element = nullptr;
    mu::engraving::Segment* segment = nullptr;
};

//! The meta values of `score`, as Timeline::drawGrid adds them
std::vector<TimelineMeta> timelineMetas(mu::engraving::Score* score);

//! The timeline of `score` as the page draws it: {"measures": [each measure's number], "irregular": [the irregular
//! measures, which the Measures row numbers "( )"], "staves":
//! [[name, shown] of each staff], "cells": [a text per staff, a digit per measure: 1 with notes, 2 selected],
//! "metas": [[row, column, text, tip, end, stagger, bar, selected, pressable, group]], "range": the selection is a range}
std::string timelineJson(mu::engraving::Score* score);
}
