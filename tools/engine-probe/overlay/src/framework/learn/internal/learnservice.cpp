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

#include "learnservice.h"

#include <QJsonArray>
#include <QJsonDocument>
#include <QJsonObject>
#include <QBuffer>
#include <QLocale>

#include "dataformatter.h"
#include "learnerrors.h"
#include "log.h"

#ifdef Q_OS_WASM
#include <map>
#include <string>

#include <QFile>

#include <emscripten.h>
#include <emscripten/val.h>

#include "global/async/async.h"
#endif

using namespace muse;
using namespace muse::learn;
using namespace muse::network;

#ifdef Q_OS_WASM
//! parity overlay (item 2i3 of docs/PARIDADE.md): the Learn page's playlists on the web.
//!
//! The desktop downloads them with its network manager (Qt Network) from the addresses of learn.cfg, on Muse Group's
//! Amazon S3 bucket. The web build has no network module (MUSE_MODULE_NETWORK is off), and that bucket doesn't let a
//! page of another site read it (no CORS headers), so the page downloads them through its own server, which fetches
//! the same files from the same addresses (Module.loadLearnPlaylist, distr/learnplaylists.js; serve.mjs), writes the
//! answer into Emscripten's file system at the path given, and calls parityLearnPlaylistLoaded. The list is then read
//! here as the desktop reads it (parsePlaylist), on the next turn of the event loop.
static std::map<int, std::function<void(bool)> >& pendingPlaylists()
{
    static std::map<int, std::function<void(bool)> > pending;
    return pending;
}

static int s_lastPlaylistRequest = 0;

extern "C" EMSCRIPTEN_KEEPALIVE void parityLearnPlaylistLoaded(int requestId, int ok)
{
    auto& pending = pendingPlaylists();
    auto it = pending.find(requestId);
    if (it == pending.end()) {
        LOGE() << "[learn] unknown playlist request: " << requestId;
        return;
    }

    std::function<void(bool)> done = std::move(it->second);
    pending.erase(it);

    async::Async::call(nullptr, [done, ok]() {
        done(ok != 0);
    });
}
#endif

static Playlist parsePlaylist(const QJsonDocument& playlistDoc)
{
    Playlist result;

    QJsonObject obj = playlistDoc.object();
    QString preferredPlaylistTag = QLocale().name();
    QJsonArray items = obj.value(preferredPlaylistTag).toArray();
    if (items.isEmpty()) {
        items = obj.value("default").toArray();
    }

    for (const QJsonValue itemVal : items) {
        QJsonObject itemObj = itemVal.toObject();

        PlaylistItem item;
        item.title = itemObj.value("title").toString();
        item.author = itemObj.value("author").toString();
        item.url = itemObj.value("url").toString();
        item.thumbnailUrl = itemObj.value("thumbnailUrl").toString();
        item.durationSecs = itemObj.value("durationSecs").toInt();

        result << item;
    }

    return result;
}

void LearnService::refreshPlaylists()
{
    auto startedPlaylistCallBack = [this](const RetVal<Playlist>& result) {
        if (!result.ret) {
            LOGE() << "Unable to get started playlist: " << result.ret.toString();
            return;
        }

        if (m_startedPlaylist == result.val) {
            return;
        }

        m_startedPlaylist = result.val;
        m_startedPlaylistChannel.send(m_startedPlaylist);
    };

    auto advancedPlaylistCallBack = [this](const RetVal<Playlist>& result) {
        if (!result.ret) {
            LOGE() << "Unable to get advanced playlist: " << result.ret.toString();
            return;
        }

        if (m_advancedPlaylist == result.val) {
            return;
        }

        m_advancedPlaylist = result.val;
        m_advancedPlaylistChannel.send(m_advancedPlaylist);
    };

    downloadPlaylist(configuration()->startedPlaylistUrl(), startedPlaylistCallBack);
    downloadPlaylist(configuration()->advancedPlaylistUrl(), advancedPlaylistCallBack);
}

Playlist LearnService::startedPlaylist() const
{
    return m_startedPlaylist;
}

async::Channel<Playlist> LearnService::startedPlaylistChanged() const
{
    return m_startedPlaylistChannel;
}

Playlist LearnService::advancedPlaylist() const
{
    return m_advancedPlaylist;
}

async::Channel<Playlist> LearnService::advancedPlaylistChanged() const
{
    return m_advancedPlaylistChannel;
}

void LearnService::downloadPlaylist(const QUrl& playlistUrl, std::function<void(RetVal<Playlist>)> callBack)
{
    TRACEFUNC;

#ifdef Q_OS_WASM
    //! parity overlay (item 2i3): through the page (see parityLearnPlaylistLoaded above)
    emscripten::val load = emscripten::val::module_property("loadLearnPlaylist");
    if (load.isUndefined() || load.isNull()) {
        LOGE() << "[learn] the page can't download the playlists";
        callBack(make_ret(Ret::Code::NotSupported));
        return;
    }

    const int requestId = ++s_lastPlaylistRequest;
    const std::string path = "/tmp/learn-playlist-" + std::to_string(requestId) + ".json";

    pendingPlaylists()[requestId] = [callBack, path, playlistUrl](bool ok) {
        QFile file(QString::fromStdString(path));
        if (!ok || !file.open(QIODevice::ReadOnly)) {
            LOGE() << "[learn] unable to download " << playlistUrl.toString();
            file.remove();
            callBack(make_ret(Ret::Code::UnknownError));
            return;
        }

        const QByteArray data = file.readAll();
        file.close();
        file.remove();

        QJsonDocument playlistInfoDoc = QJsonDocument::fromJson(data);

        RetVal<Playlist> result;
        result.ret = make_ret(Ret::Code::Ok);
        result.val = parsePlaylist(playlistInfoDoc);

        callBack(result);
    };

    load(requestId, playlistUrl.toString().toStdString(), path);
#else
    if (!m_networkManager) {
        m_networkManager = networkManagerCreator()->makeNetworkManager();
    }

    RequestHeaders headers = configuration()->headers();
    auto playlistInfoData = std::make_shared<QBuffer>();

    RetVal<Progress> progress = m_networkManager->get(playlistUrl, playlistInfoData, headers);
    if (!progress.ret) {
        callBack(progress.ret);
        return;
    }

    progress.val.finished().onReceive(this, [callBack, playlistInfoData](const muse::ProgressResult& res) {
        if (!res.ret) {
            callBack(res.ret);
            return;
        }

        QJsonDocument playlistInfoDoc = QJsonDocument::fromJson(playlistInfoData->data());

        RetVal<Playlist> result;
        result.ret = make_ret(Ret::Code::Ok);
        result.val = parsePlaylist(playlistInfoDoc);

        callBack(result);
    });
#endif
}
