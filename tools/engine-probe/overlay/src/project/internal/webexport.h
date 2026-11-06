/*
 * SPDX-License-Identifier: GPL-3.0-only
 * MuseScore-Studio-CLA-applies
 *
 * MuseScore Studio
 * Music Composition & Notation
 *
 * Copyright (C) 2025 MuseScore Limited and others
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License version 3 as
 * published by the Free Software Foundation.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with this program.  If not, see <https://www.gnu.org/licenses/>.
 */
#ifndef MU_PROJECT_WEBEXPORT_H
#define MU_PROJECT_WEBEXPORT_H

//! parity overlay: File > Export on the web. The desktop's save dialog is replaced by the browser's
//! pickers, which the page shows (site/index.html, distr/exportfiles.js). Defined in
//! exportprojectscenario.cpp.

#include <functional>
#include <string>
#include <vector>

namespace mu::project::web {
//! Asks the page where to put an export: one file (the browser's save picker, with the name the
//! desktop suggests and the format's file types), or several (a folder, where the files get the names
//! the desktop gives them). Calls onPicked with the file name picked, the suggested name for a folder,
//! or "" when the user cancelled.
void pickExportLocation(const std::string& suggestedName, const std::string& typeName, const std::vector<std::string>& suffixes,
                        bool oneFile, std::function<void(const std::string& pickedName)> onPicked);
}

#endif // MU_PROJECT_WEBEXPORT_H
