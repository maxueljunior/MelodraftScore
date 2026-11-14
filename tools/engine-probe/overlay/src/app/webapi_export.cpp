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

#include <string>

#include <QCoreApplication>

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

// parity overlay: an action the page starts (File > New in a new tab)
EMSCRIPTEN_KEEPALIVE
void dispatchAction(const char* code) { WebApi::instance()->dispatchAction(std::string(code)); }

// parity overlay: a recent file the page can no longer reach
EMSCRIPTEN_KEEPALIVE
void forgetRecentFile(const char* path) { WebApi::instance()->forgetRecentFile(std::string(path)); }

// parity overlay: the name the user picked in the browser's save picker
EMSCRIPTEN_KEEPALIVE
void renameSavedFile(const char* from, const char* to) { WebApi::instance()->renameSavedFile(std::string(from), std::string(to)); }

// parity overlay (item 2e3): autosave. The page is hidden or about to be left; an autosave it kept from an
// earlier visit; and the question about it
EMSCRIPTEN_KEEPALIVE
void autoSaveNow() { WebApi::instance()->autoSaveNow(); }

EMSCRIPTEN_KEEPALIVE
void restoreAutoSave(const void* source, unsigned int len, const char* autoSavePath, const char* projectPath)
{
    WebApi::instance()->restoreAutoSave(source, len, std::string(autoSavePath), std::string(projectPath));
}

EMSCRIPTEN_KEEPALIVE
void askToRestoreSession() { WebApi::instance()->askToRestoreSession(); }

// parity overlay (item 2g): an uncompressed score folder (.mscx): its files written where the app reads them, what the
// app had of it before, and the score saved into a folder the user picked in the browser
EMSCRIPTEN_KEEPALIVE
void writeAppFile(const void* source, unsigned int len, const char* path)
{
    WebApi::instance()->writeAppFile(source, len, std::string(path));
}

EMSCRIPTEN_KEEPALIVE
void removeAppFolder(const char* path) { WebApi::instance()->removeAppFolder(std::string(path)); }

EMSCRIPTEN_KEEPALIVE
void saveScoreFolder(const char* from, const char* to, const char* mode)
{
    WebApi::instance()->saveScoreFolder(std::string(from), std::string(to), std::string(mode));
}

// parity overlay (item 7f2): a text of the app in the app's language, for the page (distr/pagetexts.js, appText): the
// names of the file types of the browser's open and save pickers, which the desktop's dialogs show translated
// (muse::trc, which is QCoreApplication::translate). The result lasts until the next call.
EMSCRIPTEN_KEEPALIVE
const char* parityTranslate(const char* context, const char* text)
{
    static std::string translated;
    translated = QCoreApplication::translate(context, text).toStdString();
    return translated.c_str();
}
}
