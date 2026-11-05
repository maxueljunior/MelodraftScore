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

#include "web/appjs/webapi.h"

#include <emscripten.h>

using namespace mu::appjs;

extern "C" {
EMSCRIPTEN_KEEPALIVE
void loadNamed(const void* source, unsigned int len, const char* fileName)
{
    WebApi::instance()->load(source, len, std::string(fileName));
}

EMSCRIPTEN_KEEPALIVE
void markProjectUnsaved() { WebApi::instance()->markProjectUnsaved(); }

EMSCRIPTEN_KEEPALIVE
int hasUnsavedChanges() { return WebApi::instance()->hasUnsavedChanges() ? 1 : 0; }

EMSCRIPTEN_KEEPALIVE
int hasOpenProject() { return WebApi::instance()->hasOpenProject() ? 1 : 0; }

EMSCRIPTEN_KEEPALIVE
void addSoundFont(const char* uri)
{
    WebApi::instance()->addSoundFont(std::string(uri));
}

EMSCRIPTEN_KEEPALIVE
void startAudioProcessing() { WebApi::instance()->startAudioProcessing(); }

EMSCRIPTEN_KEEPALIVE
void exportCurrent(const char* suffix, int page) { WebApi::instance()->exportCurrent(std::string(suffix), page); }
}
