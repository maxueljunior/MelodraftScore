/*
 * SPDX-License-Identifier: GPL-3.0-only
 * MuseScore-CLA-applies
 *
 * MuseScore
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
#ifndef MUSE_IO_COMPUTERFOLDERS_H
#define MUSE_IO_COMPUTERFOLDERS_H

#include "global/async/notification.h"

namespace muse::io {
//! parity overlay (items 2e5b1 and 2e5b3a of docs/PARIDADE.md): the folders of Preferences > Folders read late, on
//! the web only.
//!
//! The desktop app reads the user's folders (Plugins, Instruments and score orders, Musical symbol fonts) from the disk
//! at its start. On the web the page reads them with the browser's folder picker (distr/computerfolders.js) into
//! Emscripten's file system before the app starts; but at a later visit the browser may ask the user first, and then
//! the folders arrive after the start, once the user has allowed them (the page's button "Allow your folders"). The
//! page then calls parityComputerFoldersRead (extensionsprovider.cpp), which notifies this, and each part that read a
//! folder at its start reads it again, as if it had been there then: the plugins (ExtensionsProvider), the instruments
//! and score orders (InstrumentsRepository) and the musical symbol fonts (EngravingFontsController).
//! One notification for the whole app (an inline function: one static, whichever module asks).
inline muse::async::Notification& computerFoldersRead()
{
    static muse::async::Notification notification;
    return notification;
}
}

#endif // MUSE_IO_COMPUTERFOLDERS_H
