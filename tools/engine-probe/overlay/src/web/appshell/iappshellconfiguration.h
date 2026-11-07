/*
 * SPDX-License-Identifier: GPL-3.0-only
 * MuseScore-Studio-CLA-applies
 *
 * MuseScore Studio
 * Music Composition & Notation
 *
 * Copyright (C) 2021 MuseScore Limited and others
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
#pragma once

//! parity overlay (item 2e): the web shell uses the desktop's IAppShellConfiguration.
//! Upstream's web shell declared its own, smaller class with the same name, while the preferences
//! module (generalpreferencesmodel.h, preferencesmodel.h) includes the desktop one: two classes with one
//! name and different virtual tables, so the Preferences dialog would call the wrong functions.
//! Now there is one interface, and internal/appshellconfiguration.cpp implements all of it.
#include "../../appshell/iappshellconfiguration.h"
