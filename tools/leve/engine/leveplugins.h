/*
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * Items L10q and L10q2: the plugins (MuseScore's extensions, src/framework/extensions, and its plugin API, src/engraving/api/v1),
 * in the engine's part "edit". The desktop runs a plugin's JavaScript in a QJSEngine with the API's wrappers of the
 * score's elements (QObjects); here the page's worker runs it (leve/src/pluginRuntime.ts) and the wrappers are handles
 * that it asks the engine about, one request at a time (leve_action_plugin). A plugin run is one action, "plugin-run"
 * (args: what the worker needs to run it, its script), so that it is undone and done again like any other: the action
 * calls the worker back (Module.leveRunPlugin), which runs the script, whose requests come here while it runs.
 */
#pragma once

#include <string>

namespace mu::engraving {
class Score;
}

namespace leve {
struct ActionOut;

//! Whether `code` is "plugin-run"
bool pluginAction(const std::string& code);

//! Runs the plugin that `args` says (the worker's JSON, given back to it as is) on `score`: the worker runs its script,
//! whose requests leve::pluginRequest answers; a command the script left open is committed (as the desktop's undo
//! stack would at the next one). Returns false when the worker could not run it.
bool pluginRun(mu::engraving::Score* score, const std::string& args, ActionOut& out);

//! Item L10q20: the window `window` of a plugin closed: what its runs kept (see "keep") goes
void pluginForget(const std::string& window);

//! One request of the plugin running (leve_action_plugin), lines separated by "\n", the first the request's name:
//!  "selection": the selection's elements (Selection::elements), as handles; "sel", name: isRange, startSegment,
//!   endSegment, startStaff, endStaff; "selcall", method, args: select, selectRange, deselect, clear (item L10q2);
//!  "score": curScore's handle; "enums": the API's enums (item L10q2); "new", type: newElement; "remove", element:
//!   removeElement; "style", value|setValue|resetValue, key[, value]: curScore.style (MStyle);
//!  "get", handle, property: the property's value (the wrappers' own properties, then ScoreElement::get); a method
//!   answers {"m": true};
//!  "set", handle, property, value: changes it (ScoreElement::set, with undo while the score has the element, directly
//!   while the plugin owns it);
//!  "call", handle, method, args...: a wrapper's method (Cursor's, Note.add...; item L10q2);
//!  "start", name: Score::startCmd ("" for "Plugin edit"); "end", "1" to roll back: Score::endCmd;
//!  "cmd", code: PluginAPI::cmd (its old codes, "select-all", "escape"..., mapped as COMPAT_CMD_MAP does).
//!  "forget", window (with no plugin running): pluginForget; "keep", window, n, handles...: the run is a window's,
//!   whose handles are kept for its next runs, without those handles and at least n (their number: item L10q20); "same",
//!   two handles: the same element; "locate", handle, and "place", handle, locator: where the score has an element, and a
//!   handle made the one there, for a run done again when the score opens again; "new", type, handle: newElement as the
//!   handle it had.
//! A value given is one line: "b:<0|1>", "n:<number>", "s:<text, \n and \\ escaped>", "p:<x>,<y>",
//! "f:<numerator>/<denominator>", "h:<handle>" or "u:". The answer is JSON: {"v": value} ({} for undefined), a handle as
//! {"h": number, "t": type, "n": name} (a cursor's type is -1), a fraction as {"f": [n, d]}, a point as {"pt": [x, y]},
//! a rectangle as {"rect": [x, y, w, h]}, a list as an array. Null when no plugin runs.
std::string pluginRequest(const std::string& request);
}
