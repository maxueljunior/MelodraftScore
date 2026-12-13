/*
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * Item L10j: the style of the score: Format > Style (EditStyle), Load style and Save style (NotationStyle), of MuseScore
 * 4.7.6. In the part "edit" (split-engine.mjs).
 */
#pragma once

#include <string>

#include "engraving/dom/score.h"

namespace leve {
//! Whether `code` is one of the style's: "edit-style", "load-style" and "style-preview" (item L10k: and Format > Page
//! settings' "page-settings" and "page-preview")
bool styleAction(const std::string& code);

//! Does it. "edit-style": with no args, `dialog` is the code (the page opens the dialog); with args, what the dialog's OK
//! keeps, one undo. The args are what was done in the dialog, in order, one after the other with "\x1e" between:
//! - "V<name>...</name>": a style's value, as the element of a .mss file
//! - "D name": the style's default value (a reset button)
//! - "R": Reset all styles to default
//! - "F name": the settings of the music font (Automatically load style settings based on font)
//! - "C name\ntext": the chord symbols' own file (item L10j3), kept as /chord-files/name
//! - "P": Apply to all parts
//! "style-preview": the same done in a command left open, for the score to show it while the dialog is open (as EditStyle's
//! prepareChanges), each call going on from the one before; with no args, all of it is taken back (rollbackChanges), and
//! "edit-style" keeps it, with what its args change besides.
//! "load-style": `args` the text of a .mss file.
//! Item L10k: "page-settings" and "page-preview" are Page settings' (PageSettings), as "edit-style" and "style-preview",
//! with its own undo ("Edit page settings"); their args, one after the other with "\x1e" between:
//! - "S name value": a page style's value (a number; "1" or "0" for pageTwosided)
//! - "O n": the page number offset (the first page's number less one)
//! - "R": Reset all page settings to default (the page styles and the offset)
//! - "P name=value … offset=n": Apply to all parts, with the dialog's fields
//! False when nothing could be done; `error` then, the window the desktop shows ("" for none)
bool styleDo(mu::engraving::Score* score, const std::string& code, const std::string& args, std::string& dialog, std::string& error);

//! Takes back the changes a dialog's preview left, when an action other than the style's is done
void stylePreviewEnd(mu::engraving::Score* score);

//! What the dialog starts from, as JSON: "style" and "defaults" (a .mss file's text each), "fonts" ([name, family]), "part"
//! (whether Apply to all parts is there) and "tags" (the metadata [name, value], those of the score before the part's)
std::string styleJson(const mu::engraving::Score* score);

//! Item L10k: what Page settings starts from, as JSON: {"values": {the page styles (pageStyles) by their names: numbers,
//! and pageTwosided true or false}, "offset": the page number offset, "dpi" and "inch": DPI and INCH}
std::string pageSettingsJson(const mu::engraving::Score* score);

//! The .mss file of the style, as JSON text (NotationStyle::saveStyle)
std::string styleFileJson(mu::engraving::Score* score);
}
