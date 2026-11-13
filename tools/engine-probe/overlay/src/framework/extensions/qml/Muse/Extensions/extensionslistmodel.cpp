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

#include "extensionslistmodel.h"

#include "translation.h"
#include "shortcuts/shortcutstypes.h"

#include "log.h"

#ifdef Q_OS_WASM
#include <map>
#include <string>

#include <QFileInfo>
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
#endif

using namespace muse::extensions;
using namespace muse::async;

static constexpr int INVALID_INDEX = -1;

#ifdef Q_OS_WASM
//! parity overlay (item 2i4 of docs/PARIDADE.md): the plugins' pictures on the web.
//!
//! The desktop gives each plugin's Image (ExtensionItem.qml) the path of its thumbnail, a PNG next to the plugin in the
//! app's data folder (share/extensions, share/plugins), read from the disk. On the web the plugins' text files are
//! embedded in Emscripten's file system at the same paths (src/app/exported_functions.cmake), but not their pictures
//! (2.8 MB, which every visit would download): those are on the site, in appshare/ (build-app-web.sh). So here the
//! Image gets "image://pluginthumbnail/<path>": a picture already in the file system is read from there; another is
//! asked of the page (Module.loadAppShareFile, distr/appsharefiles.js), which downloads it into the same path, and is
//! read when the page says it is there (_parityAppShareFileLoaded). Qt Quick keeps it in its pixmap cache, as it keeps
//! one read from the disk, and the next visit to the section reads it from the file system.
static const char* THUMBNAIL_PROVIDER = "pluginthumbnail";

namespace {
class PluginThumbnailResponse : public QQuickImageResponse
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
            return;
        }
        m_done = true;
        if (!ok || !m_image.load(path)) {
            m_error = QStringLiteral("Unable to load the thumbnail");
        }
        //! finished() after the engine has the response (requestImageResponse returns first)
        QTimer::singleShot(0, this, [this]() { emit finished(); });
    }

private:
    QImage m_image;
    QString m_error;
    bool m_done = false;
};

std::map<int, std::pair<QPointer<PluginThumbnailResponse>, QString> >& pendingThumbnails()
{
    static std::map<int, std::pair<QPointer<PluginThumbnailResponse>, QString> > pending;
    return pending;
}

int s_lastThumbnailRequest = 0;

class PluginThumbnailProvider : public QQuickAsyncImageProvider
{
public:
    QQuickImageResponse* requestImageResponse(const QString& id, const QSize&) override
    {
        auto response = new PluginThumbnailResponse();
        const QString path = QUrl::fromPercentEncoding(id.toUtf8());

        if (QFileInfo::exists(path)) {
            response->complete(path, true);
            return response;
        }

        emscripten::val load = emscripten::val::module_property("loadAppShareFile");
        if (load.isUndefined() || load.isNull()) {
            response->complete(path, false);
            return response;
        }

        const int requestId = ++s_lastThumbnailRequest;
        pendingThumbnails()[requestId] = { response, path };
        load(requestId, path.toStdString());
        return response;
    }
};
}

extern "C" EMSCRIPTEN_KEEPALIVE void parityAppShareFileLoaded(int requestId, int ok)
{
    auto& pending = pendingThumbnails();
    auto it = pending.find(requestId);
    if (it == pending.end()) {
        return;
    }

    QPointer<PluginThumbnailResponse> response = it->second.first;
    const QString path = it->second.second;
    pending.erase(it);

    if (response) {
        response->complete(path, ok != 0);
    }
}

//! The provider's address for a thumbnail's path
static QString thumbnailSource(const QString& path)
{
    return QStringLiteral("image://%1/%2").arg(QString::fromLatin1(THUMBNAIL_PROVIDER), QString::fromLatin1(QUrl::toPercentEncoding(path)));
}
#endif

ExtensionsListModel::ExtensionsListModel(QObject* parent)
    : QAbstractListModel(parent), Contextable(muse::iocCtxForQmlObject(this))
{
    m_roles = {
        { rUri, "uri" },
        { rName, "name" },
        { rDescription, "description" },
        { rThumbnailUrl, "thumbnailUrl" },
        { rEnabled, "enabled" },
        { rCategory, "category" },
        { rVersion, "version" },
        { rShortcuts, "shortcuts" },
        { rIsRemovable, "isRemovable" }
    };
}

void ExtensionsListModel::classBegin()
{
    init();
}

void ExtensionsListModel::init()
{
#ifdef Q_OS_WASM
    //! parity overlay (item 2i4): the thumbnails' provider, once per engine (see PluginThumbnailProvider above)
    if (QQmlEngine* engine = qmlEngine(this)) {
        if (!engine->imageProvider(QString::fromLatin1(THUMBNAIL_PROVIDER))) {
            engine->addImageProvider(QString::fromLatin1(THUMBNAIL_PROVIDER), new PluginThumbnailProvider());
        }
    }
#endif

    provider()->manifestListChanged().onNotify(this, [this]() {
        load();
    });

    provider()->manifestChanged().onReceive(this, [this](const Manifest& plugin) {
        updatePlugin(plugin);
    });

    load();
}

void ExtensionsListModel::load()
{
    beginResetModel();

    m_plugins = provider()->manifestList();
    if (m_plugins.empty()) {
        LOGE() << "Not found plugins";
        endResetModel();
        return;
    }

    std::sort(m_plugins.begin(), m_plugins.end(), [](const Manifest& l, const Manifest& r) {
        return l.title < r.title;
    });

    endResetModel();
}

QVariant ExtensionsListModel::data(const QModelIndex& index, int role) const
{
    if (!index.isValid()) {
        return QVariant();
    }

    Manifest plugin = m_plugins.at(index.row());

    switch (role) {
    case rUri:
        return QString::fromStdString(plugin.uri.toString());
    case rName:
        return plugin.title.toQString();
    case rDescription:
        return plugin.description.toQString();
    case rThumbnailUrl:
        if (plugin.thumbnail.empty()) {
            return "qrc:/qt/qml/Muse/Extensions/internal/resources/placeholder.png";
        }

#ifdef Q_OS_WASM
        //! parity overlay (item 2i4): through the page, see PluginThumbnailProvider above
        return thumbnailSource(plugin.thumbnail.toQString());
#else
        return QUrl::fromLocalFile(plugin.thumbnail.toQString());
#endif
    case rEnabled:
        return plugin.enabled();
    case rCategory:
        return plugin.category.toQString();
    case rVersion:
        if (plugin.version.empty()) {
            //: No version is specified for this plugin.
            return muse::qtrc("extensions", "Not specified");
        }
        return plugin.version.toQString();
    case rShortcuts: {
        std::vector<std::string> shortcuts;
        for (const auto& action : plugin.actions) {
            actions::ActionCode code = makeActionCode(plugin.uri, action.code);
            shortcuts::Shortcut shortcut = shortcutsRegister()->shortcut(code);
            shortcuts.insert(shortcuts.end(), shortcut.sequences.cbegin(), shortcut.sequences.cend());
        }

        if (!shortcuts.empty()) {
            return shortcuts::sequencesToNativeText(shortcuts);
        }

        //: No keyboard shortcut is assigned to this plugin.
        return muse::qtrc("extensions", "Not defined");
    }
    case rIsRemovable: {
        return plugin.isRemovable;
    }
    }

    return QVariant();
}

int ExtensionsListModel::rowCount(const QModelIndex&) const
{
    return static_cast<int>(m_plugins.size());
}

QHash<int, QByteArray> ExtensionsListModel::roleNames() const
{
    return m_roles;
}

const std::vector<ExecPoint>& ExtensionsListModel::execPoints(const QString& uri) const
{
    if (m_execPointsCache.uri != uri) {
        m_execPointsCache.uri = uri;
        m_execPointsCache.points = provider()->execPoints(Uri(uri.toStdString()));
    }
    return m_execPointsCache.points;
}

int ExtensionsListModel::currentExecPointIndex(const QString& uri) const
{
    ExecPointName currentName;
    Manifest m = provider()->manifest(Uri(uri.toStdString()));
    IF_ASSERT_FAILED(m.actions.size() > 0) {
        return 0;
    }

    //! NOTE For complex extensions, execution point selection is not currently supported.
    if (m.actions.size() > 1) {
        currentName = m.enabled() ? EXEC_MANUALLY : EXEC_DISABLED;
    } else {
        currentName = m.config.aconfig(m.actions.at(0).code).execPoint;
    }

    const std::vector<ExecPoint>& points = execPoints(uri);
    for (size_t i = 0; i < points.size(); ++i) {
        if (points.at(i).name == currentName) {
            return int(i);
        }
    }
    return 0;
}

QVariantList ExtensionsListModel::execPointsModel(const QString& uri) const
{
    QVariantList model;
    const std::vector<ExecPoint>& points = execPoints(uri);
    for (const ExecPoint& p : points) {
        QVariantMap item;
        item["text"] = p.title.qTranslated();
        item["value"] = QString::fromStdString(p.name);
        model << item;
    }
    return model;
}

void ExtensionsListModel::selectExecPoint(const QString& uri, int index)
{
    const std::vector<ExecPoint>& points = execPoints(uri);

    provider()->setExecPoint(Uri(uri.toStdString()), points.at(index).name);

    emit finished();
}

void ExtensionsListModel::editShortcut(const QString& extensionUri)
{
    int index = itemIndexByUri(extensionUri);
    if (index == INVALID_INDEX) {
        return;
    }

    QString actionCodeBase
        = QString::fromStdString(makeActionCodeBase(Uri(extensionUri.toStdString())));

    UriQuery preferencesUri("muse://preferences");
    preferencesUri.addParam("currentPageId", Val("shortcuts"));

    QVariantMap params;
    params["shortcutCodeKey"] = actionCodeBase;
    preferencesUri.addParam("params", Val::fromQVariant(params));

#ifdef Q_OS_WASM
    //! parity overlay (item 2i4): the web has no synchronous dialogs (openSync stops the app,
    //! MUSE_MODULE_UI_SYNCINTERACTIVE_SUPPORTED is off): the same dialog, opened without waiting for it to close
    interactive()->open(preferencesUri);
#else
    RetVal<Val> retVal = interactive()->openSync(preferencesUri);

    if (!retVal.ret) {
        LOGE() << retVal.ret.toString();
    }
#endif
}

void ExtensionsListModel::reloadPlugins()
{
    provider()->reloadExtensions();
}

void ExtensionsListModel::removeExtension(const QString& uri)
{
    installer()->uninstallExtension(Uri(uri.toStdString()));
}

QVariantList ExtensionsListModel::categories() const
{
    QVariantList result;

    for (const auto& category : provider()->knownCategories()) {
        QVariantMap obj;
        obj["code"] = QString::fromStdString(category.first);
        obj["title"] = category.second.qTranslated();

        result << obj;
    }

    return result;
}

void ExtensionsListModel::updatePlugin(const Manifest& plugin)
{
    for (size_t i = 0; i < m_plugins.size(); ++i) {
        if (m_plugins.at(i).uri == plugin.uri) {
            Manifest tmp = m_plugins.at(i);
            m_plugins[i] = plugin;
            m_plugins[i].thumbnail = tmp.thumbnail;
            m_plugins[i].category = tmp.category;
            QModelIndex index = createIndex(int(i), 0);
            emit dataChanged(index, index);
            return;
        }
    }
}

int ExtensionsListModel::itemIndexByUri(const QString& uri_) const
{
    Uri uri(uri_.toStdString());
    for (size_t i = 0; i < m_plugins.size(); ++i) {
        if (m_plugins[i].uri == uri) {
            return static_cast<int>(i);
        }
    }

    return INVALID_INDEX;
}
