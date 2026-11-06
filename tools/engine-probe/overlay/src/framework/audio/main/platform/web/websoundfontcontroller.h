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
#pragma once

#include "../../isoundfontcontroller.h"

#include "global/async/asyncable.h"

#include "global/modularity/ioc.h"
#include "global/iinteractive.h"
#include "global/io/ifilesystem.h"
#include "../../iaudioconfiguration.h"
#include "audio/common/rpc/irpcchannel.h"

namespace muse::audio {
//! parity overlay: a SoundFont the user gives the app (a .sf2 or .sf3 dropped on the page, or picked
//! with the page's "Add SoundFont" button) goes through the same questions as in the desktop app
//! (GeneralSoundFontController::addSoundFont). The file itself stays with the page, which keeps it in
//! the browser (IndexedDB, distr/usersoundfonts.js) and hands it to the audio engine.
class WebSoundFontController : public ISoundFontController, public async::Asyncable, public muse::Contextable
{
    GlobalInject<IAudioConfiguration> configuration;
    GlobalInject<io::IFileSystem> fileSystem;
    ContextInject<IInteractive> interactive = { this };
    ContextInject<rpc::IRpcChannel> channel = { this };

public:
    WebSoundFontController(const muse::modularity::ContextPtr& iocCtx)
        : muse::Contextable(iocCtx) {}

    void loadSoundFonts() override;

    void addSoundFont(const synth::SoundFontUri& uri) override;

private:
    void addUserSoundFont(const io::path_t& path);
    void installUserSoundFont(const io::path_t& src, const io::path_t& dst);
    void addSoundFontFromNetwork(const synth::SoundFontUri& uri);

    RetVal<io::path_t> resolveInstallationPath(const io::path_t& path) const;
};
}
