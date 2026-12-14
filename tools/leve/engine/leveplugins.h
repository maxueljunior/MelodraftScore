/*
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * Item L10q: the plugins (MuseScore's extensions, src/framework/extensions, and its plugin API, src/engraving/api/v1),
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

//! One request of the plugin running (leve_action_plugin), lines separated by "\n", the first the request's name:
//!  "selection": the selection's elements (Selection::elements), as handles;
//!  "get", handle, property: the property's value (ScoreElement::get, and the wrappers' own properties: parent, type,
//!   name, staffIdx, accidental, dots, notes);
//!  "set", handle, property, value: changes it (ScoreElement::set, with undo while the score is the plugin's), the value
//!   as "b:<0|1>", "n:<number>", "s:<text>" or "p:<x>,<y>";
//!  "start", name: Score::startCmd ("" for "Plugin edit"); "end", "1" to roll back: Score::endCmd;
//!  "cmd", code: PluginAPI::cmd (its old codes, "select-all", "escape"..., mapped as COMPAT_CMD_MAP does).
//! The answer is JSON: {"v": value} ({} for undefined), a handle as {"h": number, "t": type, "n": name}, a list as an
//! array of them. Null when no plugin runs.
std::string pluginRequest(const std::string& request);
}
