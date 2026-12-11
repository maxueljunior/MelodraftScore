/*
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * Item L10h5: the properties dialogs: Staff/Part properties (EditStaff and EditStaffType), Measure properties
 * (MeasurePropertiesDialog), Staff and System text properties (StaffTextPropertiesDialog) and Time signature properties
 * (TimeSignaturePropertiesDialog), of MuseScore 4.7.6. In the part "edit" (split-engine.mjs).
 */
#pragma once

#include <string>

#include "draw/painter.h"
#include "engraving/dom/instrument.h"
#include "engraving/dom/score.h"
#include "engraving/types/groupnode.h"

namespace leve {
//! Whether `code` is one of the dialogs': "staff-properties", "measure-properties", "staff-text-properties",
//! "system-text-properties" and "time-signature-properties"
bool dialogAction(const std::string& code);

//! Does it: with no args, `dialog` is the code (the page opens the dialog, which asks dialogJson for what it shows) and
//! the measure of the measure's dialog is selected. With args (lines "key=value", the value with "\\n" for a line break and "\\\\" for a
//! backslash), what the dialog's Apply does, one undo. Staff/Part properties: "staff", "tick", "distance", "hideBarline", "merge",
//! "reflect", the staff type's ("base": "own", "template" or a preset's index; "lines", "lineDistance", "genClef",
//! "genTimesig", "showBarlines", "invisible", "color", "mag"; with "full", EditStaffType's too), the instrument's
//! ("instrument": a template's id, when replaced; "long", "short", "pitches": four numbers, "octave", "interval", "up",
//! "strings": as "edit-strings" takes them; "sharpFlat"). Measure properties: "tick", "visible" and "stemless" (a digit for each
//! staff), "len" ("3/4"), "irregular", "breakMmr", "count", "stretch", "offset", "numberMode", "go" ("next" or
//! "prev"). Text properties: "swing", "unit", "ratio". Time signature properties: "type", "z", "n", "other" (a symbol's name), "groups"
//! ("pos:action,..."). False when nothing could be done; `error` then, the window the desktop shows ("" for none)
bool dialogDo(mu::engraving::Score* score, const std::string& code, const std::string& args, std::string& dialog, std::string& error);

//! What a dialog starts from, as JSON ("null" without its element): `request` the action's code, with "\n<staff>
//! <tick>" after it for the staff the arrows of Staff/Part properties went to; or "instrument\n<template's id>": what
//! Replace instrument brings
std::string dialogJson(mu::engraving::Score* score, const std::string& request);

//! EditStaffType's preview: the sample score in the file `path` (kept once read), its staff with the staff type of `args`
//! (as "staff-properties" takes them); its size in pixels at `scale`. False when the score does not read
bool staffPreview(mu::engraving::Score* score, const std::string& path, const std::string& args, double scale, double& width, double& height);
void paintStaffPreview(const std::string& path, double scale, muse::draw::Painter& painter);

//! formatInstrumentTitle (main.cpp)
mu::engraving::String instrumentTitle(const mu::engraving::String& name, const mu::engraving::Trait& trait);
}
