/*
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * Item L10h: the Properties panel (the desktop's Inspector, src/inspector) as the page's panel reads and writes it. The
 * Inspector's models read the properties of the elements selected (AbstractInspectorModel::loadPropertyItem: the value
 * shown, undefined when the elements differ, "modified" when one is unstyled or not its default, and the style it
 * follows) and write them in one command each (setPropertyValue: "Edit %1", unstyled; resetPropertyValue: "Reset %1";
 * the style: "Edit style"). Here the General section (GeneralSettingsModel: Visible, Cue size, Auto-place, Play) and its
 * Appearance (AppearanceSettingsModel: leading space, measure width, minimum distance, offset, stacking order, color), and
 * the Notation section of the notes (NoteSettingsProxyModel: Head, Stem and Beam) and of the rests. The other sections
 * are items of their own (docs/LEVE.md). In the engine's part "edit", with leveedit.cpp, which runs the codes.
 */
#pragma once

#include <string>

namespace mu::engraving {
class Score;
}

namespace leve {
//! Whether `code` is the Properties panel's: "inspector-set" (args "<property>\n<value>", the property by its name in
//! the file, as propertyName gives it, after "head/", "chord/", "stem/", "hook/", "beam/" or "rest/" for the notes' and
//! rests', or "straight-flags"; and the value as the panel shows it: "1" or "0", a number, "x,y" for a point,
//! an enum's number, "#rrggbb" or "#rrggbbaa" for a color), "inspector-reset" (args the property's name), "inspector-style" (args the
//! property's name: its value as the score's style, PropertyItem::applyToStyle) and "inspector-arrange" (args
//! "forwards", "backwards", "front" or "back": the stacking order's buttons)
bool inspectorAction(const std::string& code);

//! Does it on the score's selection; false when the args are not the panel's or nothing selected takes the property
bool inspectorDo(mu::engraving::Score* score, const std::string& code, const std::string& args);

//! What the panel shows for the selection, as JSON: {"general": whether the General section is enabled, "master": the
//! main score (Play is shown only there), "units": the offset's ("sp", "mm" or "" when they differ), "verticalOffset":
//! whether the vertical offset can change (not on a beam), "appearance": whether Appearance has elements,
//! "note": the notes' section ({"tab": the tab it opens at, "" to keep it; "trillCue", "slash", "slashEnabled",
//! "crossStaff", "straightFlags", "headUnits", "stemUnits", "hookUnits"}) or null, "rest": whether the rests' shows,
//! "properties": {name: {"value", "enabled", "modified", "styled"}}} with "value" null when the elements differ; "null"
//! with nothing selected
std::string inspectorJson(const mu::engraving::Score* score);
}
