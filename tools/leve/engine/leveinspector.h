/*
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * Item L10h: the Properties panel (the desktop's Inspector, src/inspector) as the page's panel reads and writes it. The
 * Inspector's models read the properties of the elements selected (AbstractInspectorModel::loadPropertyItem: the value
 * shown, undefined when the elements differ, "modified" when one is unstyled or not its default, and the style it
 * follows) and write them in one command each (setPropertyValue: "Edit %1", unstyled; resetPropertyValue: "Reset %1";
 * the style: "Edit style"). Here the General section (GeneralSettingsModel: Visible, Cue size, Auto-place, Play) and its
 * Appearance (AppearanceSettingsModel: leading space, measure width, minimum distance, offset, stacking order, color), and
 * the Notation section of the notes (NoteSettingsProxyModel: Head, Stem and Beam), of the rests and, item L10h2, of the
 * accidentals, articulations, clefs, key and time signatures, barlines, tremolos, tuplets, frames, fermatas, brackets,
 * spacers, section breaks, multimeasure rests, measure repeats, jumps and markers, and, item L10h3, of the lines, slurs,
 * ties, dynamics, expressions, tempos, lyrics and chord brackets, and the Text section. The other sections are items of their
 * own (docs/LEVE.md). In the engine's part "edit", with leveedit.cpp, which runs the codes.
 */
#pragma once

#include <string>

namespace mu::engraving {
class Score;
}

namespace leve {
//! Whether `code` is the Properties panel's: "inspector-set" (args "<property>\n<value>", the property by its name in
//! the file, as propertyName gives it, after "head/", "chord/", "stem/", "hook/", "beam/" or "rest/" for the notes' and
//! rests', or "straight-flags"; item L10h2, after the sign's section, "accidental/", "vbox/"..., with "time/scaleX" and
//! "time/scaleY", "beam/posLeft" and "beam/posRight" ("<height>,1" with the two locked together), "beam/feathering"
//! (0 none, 1 slowing down, 2 speeding up), "barline/spanPreset" (0 to 4) and "barline/staffDefault"; item L10h3, "pedal/lineType" (a HookType), "hairpin/voice" and the like (changeVoice),
//! "text/alignH" and "text/alignV"; item L10h6, "ornament/intervalAbove" (OrnamentTypes::BasicInterval), "ornament/intervalStep" and
//! "ornament/intervalType", "ambitus/update", "bend/curve" and "tremolobar/tremoloBarCurve" ("<time>,<pitch>;..."), "fbox/chordVisible"
//! ("<index>,<1 or 0>"), "fbox/chordsUp" and "fbox/chordsDown" ("<first>,<count>") and "fbox/chordsReset"; and the value as the panel
//! shows it: "1" or "0", a number, "x,y" for a point, an enum's number, "#rrggbb" or "#rrggbbaa" for a color, or a text),
//! "inspector-reset" (args the property's name), "inspector-style" (args the property's name: its value as the score's style, PropertyItem::applyToStyle) and "inspector-arrange" (args
//! "forwards", "backwards", "front" or "back": the stacking order's buttons). Item L10h4: "score/hideEmptyStaves",
//! "score/dontHideStavesInFirstSystem" and "score/alwaysShowBracketsWhenEmptyStavesAreHidden" (the score's styles, with or
//! without a selection); "inspector-measures" (args "delete"), "inspector-empty-staves" (args "hide", "show" or "reset"),
//! and the desktop's "move-measure-to-prev-system", "move-measure-to-next-system", "toggle-system-lock" and "make-into-system"
bool inspectorAction(const std::string& code);

//! Does it on the score's selection; false when the args are not the panel's or nothing selected takes the property
bool inspectorDo(mu::engraving::Score* score, const std::string& code, const std::string& args);

//! What the panel shows for the selection, as JSON: {"general": whether the General section is enabled, "master": the
//! main score (Play is shown only there), "units": the offset's ("sp", "mm" or "" when they differ), "verticalOffset":
//! whether the vertical offset can change (not on a beam), "appearance": whether Appearance has elements,
//! "note": the notes' section ({"tab": the tab it opens at, "" to keep it; "trillCue", "slash", "slashEnabled",
//! "crossStaff", "straightFlags", "headUnits", "stemUnits", "hookUnits", "feathering": {"available", "mode"}}) or null,
//! "rest": whether the rests' shows, "signs": {section: what of it shows or is enabled} (item L10h2), "text": the Text section's
//! (item L10h3; null without it), "properties": {name:
//! {"value", "enabled", "modified", "styled"}}} with "value" null when the elements differ. Item L10h4: "measures": {"systems", "locked", "makeSystem"} and
//! "emptyStaves": {"hide", "show", "reset"} (a range's, else null), "parts": {"linking", "text", "exclude"} or null, and
//! "harpGliss". Item L10h6: "bend": the bends' section ({"hold", "showHold", "tabPos", "tab", "dive", "dip", "curve": its points}) or
//! null, "chords": the first fretboard diagrams' frame's ([{"title", "plain", "visible"}]) or null, and "symbolFonts": the choices of a symbol's font. With nothing selected, {"score": {"score/hideEmptyStaves"...: the score's styles}}; "null" without a score
std::string inspectorJson(const mu::engraving::Score* score);
}
