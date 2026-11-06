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
#include "websoundfontcontroller.h"

#include <functional>
#include <map>

#include <emscripten.h>

#include "global/translation.h"
#include "global/io/path.h"

#include "audio/common/rpc/rpcpacker.h"

#include "audio/engine/platform/web/networksfloader.h"

#include "log.h"

using namespace muse;
using namespace muse::audio;
using namespace muse::audio::rpc;

//! parity overlay: the page keeps the user's SoundFonts (distr/usersoundfonts.js). The app asks it
//! whether one of that name is already kept, and has it keep a new one. The bytes never enter the
//! app's memory: the page holds the file the user gave it, stores it, and hands it to the engine.
EM_JS(int, parity_has_user_sound_font, (const char* name), {
    const fonts = Module.parityUserSoundFonts;
    return fonts && fonts.has(UTF8ToString(name)) ? 1 : 0;
});

EM_JS(void, parity_install_user_sound_font, (int requestId, const char* src, const char* name), {
    const fonts = Module.parityUserSoundFonts;
    if (!fonts) {
        Module._userSoundFontInstalled(requestId, 0);
        return;
    }
    fonts.install(UTF8ToString(src), UTF8ToString(name)).then(
        (ok) => Module._userSoundFontInstalled(requestId, ok ? 1 : 0),
        (error) => { console.error("[js] could not keep the SoundFont:", error); Module._userSoundFontInstalled(requestId, 0); });
});

static std::map<int, std::function<void(bool)> >& pendingInstalls()
{
    static std::map<int, std::function<void(bool)> > pending;
    return pending;
}

extern "C" EMSCRIPTEN_KEEPALIVE void userSoundFontInstalled(int requestId, int ok)
{
    auto& pending = pendingInstalls();
    auto it = pending.find(requestId);
    if (it == pending.end()) {
        LOGE() << "unknown SoundFont install: " << requestId;
        return;
    }

    std::function<void(bool)> done = std::move(it->second);
    pending.erase(it);
    done(ok != 0);
}

void WebSoundFontController::loadSoundFonts()
{
    //! NOTE The page hands the engine the default SoundFont and the user's kept ones when audio starts
    //! (distr/muimpl.js), as the desktop app loads those of its SoundFonts folders here
}

void WebSoundFontController::addSoundFont(const synth::SoundFontUri& uri)
{
    if (uri.scheme() == "file") {
        addUserSoundFont(uri.toLocalFile());
        return;
    }

    addSoundFontFromNetwork(uri);
}

//! The same questions and messages as GeneralSoundFontController::addSoundFont
void WebSoundFontController::addUserSoundFont(const io::path_t& path)
{
    std::string title = muse::qtrc("audio", "Do you want to add SoundFont %1?")
                        .arg(io::filename(path).toQString()).toStdString();

    interactive()->question(title, "", {
        IInteractive::Button::No,
        IInteractive::Button::Yes
    })
    .onResolve(this, [this, path](const IInteractive::Result& res) {
        if (res.isButton(IInteractive::Button::No)) {
            LOGI() << "soundfont addition cancelled";
            return;
        }

        RetVal<io::path_t> newPath = resolveInstallationPath(path);
        if (!newPath.ret) {
            LOGE() << "failed resolve path, err: " << newPath.ret.toString();
            return;
        }

        const std::string name = io::filename(newPath.val).toStdString();
        if (parity_has_user_sound_font(name.c_str())) {
            std::string title = muse::trc("audio", "File already exists. Do you want to overwrite it?");

            std::string body = muse::qtrc("audio", "File path: %1")
                               .arg(newPath.val.toQString()).toStdString();

            interactive()->question(title, body, {
                IInteractive::Button::No,
                IInteractive::Button::Yes
            }, IInteractive::Button::Yes, IInteractive::WithIcon)
            .onResolve(this, [this, path, newPath](const IInteractive::Result& res) {
                if (res.isButton(IInteractive::Button::No)) {
                    LOGI() << "soundfont replacement cancelled";
                    return;
                }

                installUserSoundFont(path, newPath.val);
            });
        } else {
            installUserSoundFont(path, newPath.val);
        }
    });
}

void WebSoundFontController::installUserSoundFont(const io::path_t& src, const io::path_t& dst)
{
    static int lastRequestId = 0;
    const int requestId = ++lastRequestId;

    pendingInstalls()[requestId] = [this](bool ok) {
        if (ok) {
            interactive()->info(muse::trc("audio", "SoundFont installed"),
                                muse::trc("audio", "You can assign soundfonts to instruments using the mixer panel."),
                                {}, 0, IInteractive::Option::WithIcon);
        } else {
            LOGE() << "failed add soundfont";
        }
    };

    const std::string srcStr = src.toStdString();
    const std::string name = io::filename(dst).toStdString();
    parity_install_user_sound_font(requestId, srcStr.c_str(), name.c_str());
}

RetVal<io::path_t> WebSoundFontController::resolveInstallationPath(const io::path_t& path) const
{
    io::paths_t dirs = configuration()->userSoundFontDirectories();

    for (const io::path_t& dir : dirs) {
        if (fileSystem()->isWritable(dir)) {
            io::path_t newPath = dir + "/" + io::filename(path);
            return RetVal<io::path_t>::make_ok(newPath);
        }
    }

    return RetVal<io::path_t>(make_ret(Ret::Code::UnknownError));
}

//! Upstream's web path: the app downloads the font and sends it to the engine. Used only in the audio
//! worker mode (MUSE_MODULE_AUDIO_WORKER, off); otherwise the page hands the engine its fonts itself.
void WebSoundFontController::addSoundFontFromNetwork(const synth::SoundFontUri& uri)
{
    async::Promise<RetVal<ByteArray> > promise = synth::NetworkSFLoader::load(uri);
    promise.onResolve(this, [this, uri](const RetVal<ByteArray>& rv) {
        if (!rv.ret) {
            LOGE() << rv.ret.toString();
            return;
        }

        channel()->send(rpc::make_request(Method::AddSoundFontData, RpcPacker::pack(uri, rv.val)));
    });
}
