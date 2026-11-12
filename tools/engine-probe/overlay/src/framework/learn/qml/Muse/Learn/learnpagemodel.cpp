/*
 * SPDX-License-Identifier: GPL-3.0-only
 * MuseScore-CLA-applies
 *
 * MuseScore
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
#include "learnpagemodel.h"

#include <QVariant>
#include <QDateTime>

#include "translation.h"

#ifdef Q_OS_WASM
#include <map>
#include <string>

#include <QFile>
#include <QImage>
#include <QPointer>
#include <QQmlEngine>
#include <QQuickAsyncImageProvider>
#include <QQuickImageResponse>
#include <QQuickTextureFactory>
#include <QTimer>
#include <QUrl>

#include <emscripten.h>
#include <emscripten/val.h>

#include "log.h"
#endif

using namespace muse::learn;

#ifdef Q_OS_WASM
//! parity overlay (item 2i3 of docs/PARIDADE.md): the videos' thumbnails on the web.
//!
//! The desktop's PlaylistItem.qml gives its Image the thumbnail's address (YouTube's i.ytimg.com), and Qt Quick
//! downloads it through Qt Network. On the web, Qt Network's WebAssembly reply (QNetworkReplyWasmImpl, Qt 6.10.2)
//! breaks the app's memory when Qt Quick cancels such downloads, as it does when the list changes while thumbnails are
//! on the way (a search in the page): "memory access out of bounds" in malloc, a few seconds later, about one time in
//! two (none in the same steps with the thumbnails taken from the app's own resources). So on the web the thumbnails
//! come through this image provider instead ("image://learnthumbnail/<address>"): the page downloads the same address
//! with the browser's fetch (Module.loadLearnThumbnail, distr/learnplaylists.js) into Emscripten's file system, and
//! the image is read from there. Qt Quick keeps it in its pixmap cache as it keeps a downloaded one.
static const char* THUMBNAIL_PROVIDER = "learnthumbnail";

namespace {
class LearnThumbnailResponse : public QQuickImageResponse
{
public:
    QQuickTextureFactory* textureFactory() const override
    {
        return QQuickTextureFactory::textureFactoryForImage(m_image);
    }

    QString errorString() const override
    {
        return m_error;
    }

    //! The engine doesn't need it any more; it still waits for finished() to let it go
    void cancel() override
    {
        if (m_done) {
            return;
        }
        m_done = true;
        QTimer::singleShot(0, this, [this]() { emit finished(); });
    }

    void complete(const QString& path, bool ok)
    {
        if (m_done) {
            QFile::remove(path);
            return;
        }
        m_done = true;
        if (!ok || !m_image.load(path)) {
            m_error = QStringLiteral("Unable to load the thumbnail");
        }
        QFile::remove(path);
        emit finished();
    }

private:
    QImage m_image;
    QString m_error;
    bool m_done = false;
};

std::map<int, std::pair<QPointer<LearnThumbnailResponse>, std::string> >& pendingThumbnails()
{
    static std::map<int, std::pair<QPointer<LearnThumbnailResponse>, std::string> > pending;
    return pending;
}

int s_lastThumbnailRequest = 0;

class LearnThumbnailProvider : public QQuickAsyncImageProvider
{
public:
    QQuickImageResponse* requestImageResponse(const QString& id, const QSize&) override
    {
        auto response = new LearnThumbnailResponse();
        const QString url = QUrl::fromPercentEncoding(id.toUtf8());

        emscripten::val load = emscripten::val::module_property("loadLearnThumbnail");
        if (load.isUndefined() || load.isNull()) {
            response->complete(QString(), false);
            return response;
        }

        const int requestId = ++s_lastThumbnailRequest;
        const std::string path = "/tmp/learn-thumbnail-" + std::to_string(requestId);
        pendingThumbnails()[requestId] = { response, path };
        load(requestId, url.toStdString(), path);
        return response;
    }
};
}

extern "C" EMSCRIPTEN_KEEPALIVE void parityLearnThumbnailLoaded(int requestId, int ok)
{
    auto& pending = pendingThumbnails();
    auto it = pending.find(requestId);
    if (it == pending.end()) {
        return;
    }

    QPointer<LearnThumbnailResponse> response = it->second.first;
    const QString path = QString::fromStdString(it->second.second);
    pending.erase(it);

    if (response) {
        response->complete(path, ok != 0);
    } else {
        QFile::remove(path);
    }
}

//! The provider's address for a thumbnail's
static QString thumbnailSource(const QString& url)
{
    if (url.isEmpty()) {
        return url;
    }
    return QStringLiteral("image://%1/%2").arg(QString::fromLatin1(THUMBNAIL_PROVIDER), QString::fromLatin1(QUrl::toPercentEncoding(url)));
}
#endif

LearnPageModel::LearnPageModel(QObject* parent)
    : QObject(parent), Contextable(muse::iocCtxForQmlObject(this))
{
}

QVariantList LearnPageModel::startedPlaylist() const
{
    Playlist filteredPlaylist = filterPlaylistBySearch(m_startedPlaylist);
    return playlistToVariantList(filteredPlaylist);
}

QVariantList LearnPageModel::advancedPlaylist() const
{
    Playlist filteredPlaylist = filterPlaylistBySearch(m_advancedPlaylist);
    return playlistToVariantList(filteredPlaylist);
}

void LearnPageModel::load()
{
#ifdef Q_OS_WASM
    //! parity overlay (item 2i3): the thumbnails' provider, once per engine (see LearnThumbnailProvider above)
    if (QQmlEngine* engine = qmlEngine(this)) {
        if (!engine->imageProvider(QString::fromLatin1(THUMBNAIL_PROVIDER))) {
            engine->addImageProvider(QString::fromLatin1(THUMBNAIL_PROVIDER), new LearnThumbnailProvider());
        }
    }
#endif

    learnService()->refreshPlaylists();

    setStartedPlaylist(learnService()->startedPlaylist());
    learnService()->startedPlaylistChanged().onReceive(this, [this](const Playlist& playlist) {
        setStartedPlaylist(playlist);
    });

    setAdvancedPlaylist(learnService()->advancedPlaylist());
    learnService()->advancedPlaylistChanged().onReceive(this, [this](const Playlist& playlist) {
        setAdvancedPlaylist(playlist);
    });
}

void LearnPageModel::setSearchText(const QString& text)
{
    if (m_searchText == text) {
        return;
    }

    m_searchText = text;

    emit startedPlaylistChanged();
    emit advancedPlaylistChanged();
}

QVariantMap LearnPageModel::classesAuthor() const
{
    QVariantMap author;
    author["name"] = muse::qtrc("learn", "Marc Sabatella");
    author["role"] = muse::qtrc("learn", "Instructor");

    // Rename to "MuseScore Studio" in this description?
    author["position"] = muse::qtrc("learn", "Creator, Mastering MuseScore");
    author["description"] = muse::qtrc("learn", "Welcome to Mastering MuseScore – the most comprehensive resource "
                                                "for learning the world’s most popular music notation software! "
                                                "My name is Marc Sabatella, and I have been helping develop, support, "
                                                "and promote MuseScore since its initial release over ten years ago.\n\n"
                                                "Whether you are just getting started with music notation software, "
                                                "or are a power user eager to explore advanced engraving and playback techniques, "
                                                "my flagship online course Mastering MuseScore "
                                                "covers everything you need to know to get the most out of MuseScore.\n\n"
                                                "In addition, Mastering MuseScore features a supportive community of musicians, "
                                                "with discussion spaces, live streams, "
                                                "and other related courses and services to help you create your best music. "
                                                "Take advantage of this opportunity to learn MuseScore from one of its most recognized experts!\n\n"
                                                "(Note: Mastering MuseScore is available in English only)");
    author["avatarUrl"] = "qrc:/qt/qml/Muse/Learn/resources/marc_sabatella.jpg";
    author["organizationName"] = muse::qtrc("learn", "Mastering MuseScore");
    author["organizationUrl"] = "https://www.masteringmusescore.com/musescore4";

    return author;
}

bool LearnPageModel::classesEnabled()
{
    return learnConfiguration()->classesEnabled();
}

void LearnPageModel::setStartedPlaylist(Playlist startedPlaylist)
{
    if (m_startedPlaylist == startedPlaylist) {
        return;
    }

    m_startedPlaylist = startedPlaylist;
    emit startedPlaylistChanged();
}

void LearnPageModel::setAdvancedPlaylist(Playlist advancedPlaylist)
{
    if (m_advancedPlaylist == advancedPlaylist) {
        return;
    }

    m_advancedPlaylist = advancedPlaylist;
    emit advancedPlaylistChanged();
}

QVariantList LearnPageModel::playlistToVariantList(const Playlist& playlist) const
{
    QVariantList result;

    // h:mm:ss for anything over an hour
    //    m:ss for anything under an hour
    //    0:ss for anything under a minute
    auto formatDuration = [](int durationSecs) {
        int seconds = durationSecs;
        int minutes = seconds / 60;
        seconds -= minutes * 60;
        int hours = minutes / 60;
        minutes -= hours * 60;

        return ((hours > 0)
                ? (QString::number(hours) + ":" + QString::number(minutes).rightJustified(2, '0'))
                : QString::number(minutes)
                ) + ":"
               + QString::number(seconds).rightJustified(2, '0');
    };

    for (const PlaylistItem& item : playlist) {
        QVariantMap itemObj;
        itemObj["title"] = item.title;
        itemObj["author"] = item.author;
        itemObj["url"] = item.url;
#ifdef Q_OS_WASM
        //! parity overlay (item 2i3): through the page (LearnThumbnailProvider above)
        itemObj["thumbnailUrl"] = thumbnailSource(item.thumbnailUrl);
#else
        itemObj["thumbnailUrl"] = item.thumbnailUrl;
#endif
        itemObj["duration"] = formatDuration(item.durationSecs);

        result << itemObj;
    }

    return result;
}

Playlist LearnPageModel::filterPlaylistBySearch(const Playlist& playlist) const
{
    Playlist result;

    for (const PlaylistItem& playlistItem : playlist) {
        if (playlistItem.title.contains(m_searchText, Qt::CaseInsensitive)
            || playlistItem.author.contains(m_searchText, Qt::CaseInsensitive)) {
            result.push_back(playlistItem);
        }
    }

    return result;
}
