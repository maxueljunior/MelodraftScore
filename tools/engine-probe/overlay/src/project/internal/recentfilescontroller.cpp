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
#include "recentfilescontroller.h"

#include "global/async/async.h"
#include "global/defer.h"
#include "global/serialization/json.h"

#include "multiwindows/resourcelockguard.h"

#include "app_config.h"

#ifdef QT_CONCURRENT_SUPPORTED
#include "global/concurrency/concurrent.h"
#endif

#include "log.h"

#ifdef Q_OS_WASM
#include <QDir>
#include <QFile>
#include <QFileInfo>
#include <QPixmap>

#include <cstdint>
#include <cstdlib>

#include <emscripten.h>

//! parity overlay. In the browser the app's files (muse::io, MemFileSystem) live in memory, and are gone
//! when the page is reloaded. Two things change, so that File > Open recent works as on the desktop:
//! - recent_files.json is written into Emscripten's file system, at the same path, which the page keeps
//!   between visits as it keeps MuseScore4.ini (distr/keptfiles.js);
//! - a recent file still "exists" when the page keeps a handle to it (distr/keptscores.js), because the
//!   page can read it again; it leaves the list when the page can't, as a deleted file does on the desktop.
static bool pageKeepsFile(const muse::io::path_t& path)
{
    const std::string p = path.toStdString();
    return EM_ASM_INT({
        const has = Module.hasKeptScore;
        return typeof has === "function" && has(UTF8ToString($0)) ? 1 : 0;
    }, p.c_str()) != 0;
}

//! parity overlay (item 2i1, the Home page): the thumbnail of a recent file, for the Home page's Scores. The desktop reads
//! it from the file (Thumbnails/thumbnail.png in the .mscz) each time it isn't in its cache. The page can't read a file of
//! an earlier visit without a click (the browser asks first), so it keeps the thumbnail of each file it opens or saves,
//! taken from the bytes it has then (distr/keptscores.js), and gives it here. Null when it keeps none.
static QPixmap keptThumbnail(const muse::io::path_t& path)
{
    const std::string p = path.toStdString();
    int size = 0;
    const int ptr = EM_ASM_INT({
        const get = Module.keptScoreThumbnail;
        const bytes = typeof get === "function" ? get(UTF8ToString($0)) : null;
        if (!bytes || !bytes.length) {
            return 0;
        }
        const at = _malloc(bytes.length);
        HEAPU8.set(bytes, at);
        HEAP32[$1 >> 2] = bytes.length;
        return at;
    }, p.c_str(), &size);

    QPixmap pixmap;
    if (ptr) {
        unsigned char* data = reinterpret_cast<unsigned char*>(static_cast<uintptr_t>(ptr));
        pixmap.loadFromData(data, static_cast<uint>(size), "PNG");
        free(data);
    }
    return pixmap;
}

static muse::RetVal<muse::ByteArray> readKeptJson(const muse::io::path_t& path)
{
    muse::RetVal<muse::ByteArray> rv;
    QFile file(path.toQString());
    if (!file.open(QIODevice::ReadOnly)) {
        rv.ret = muse::make_ret(muse::Ret::Code::UnknownError);
        return rv;
    }
    rv.val = muse::ByteArray::fromQByteArray(file.readAll());
    rv.ret = muse::make_ok();
    return rv;
}

static muse::Ret writeKeptJson(const muse::io::path_t& path, const muse::ByteArray& data)
{
    const QString filePath = path.toQString();
    QDir().mkpath(QFileInfo(filePath).absolutePath());
    QFile file(filePath);
    if (!file.open(QIODevice::WriteOnly)
        || file.write(reinterpret_cast<const char*>(data.constData()), qint64(data.size())) != qint64(data.size())) {
        return muse::make_ret(muse::Ret::Code::UnknownError);
    }
    return muse::make_ok();
}
#endif

using namespace mu::project;
using namespace muse;
using namespace muse::async;

static const std::string RECENT_FILES_RESOURCE_NAME("RECENT_FILES");

void RecentFilesController::init()
{
    TRACEFUNC;

    m_dirty = true;

    multiwindowsProvider()->resourceChanged().onReceive(this, [this](const std::string& resourceName) {
        if (resourceName == RECENT_FILES_RESOURCE_NAME) {
            if (!m_isSaving) {
                m_dirty = true;

                m_recentFilesListChanged.send(RecentFilesReset {});
            }
        }
    });
}

const RecentFilesList& RecentFilesController::recentFilesList() const
{
    TRACEFUNC;

    if (m_dirty) {
        const_cast<RecentFilesController*>(this)->loadRecentFilesList();
    }

    const_cast<RecentFilesController*>(this)->removeNonexistentFiles();

    return m_recentFilesList;
}

Channel<RecentFilesChange> RecentFilesController::recentFilesListChanged() const
{
    return m_recentFilesListChanged;
}

void RecentFilesController::prependRecentFile(const RecentFile& newFile)
{
    if (!newFile.isValid()) {
        return;
    }

    TRACEFUNC;

    RecentFilesList newList;
    newList.reserve(m_recentFilesList.size() + 1);
    newList.push_back(newFile);

    bool nonexistentRemoved = false;

    for (const RecentFile& file : m_recentFilesList) {
        if (file.path == newFile.path) {
            continue;
        }

#ifdef Q_OS_WASM
        if (fileSystem()->exists(file.path) || pageKeepsFile(file.path)) {
#else
        if (fileSystem()->exists(file.path)) {
#endif
            newList.push_back(file);
        } else {
            nonexistentRemoved = true;
        }
    }

    if (nonexistentRemoved) {
        setRecentFilesListAndNotify(newList, RecentFilesReset {});
    } else {
        setRecentFilesListAndNotify(newList, RecentFilePrepended { newFile });
    }

    prependPlatformRecentFile(newFile.path);
}

void RecentFilesController::moveRecentFile(const muse::io::path_t& before, const RecentFile& after)
{
    TRACEFUNC;

    bool moved = false;
    RecentFilesList newList = m_recentFilesList;

    for (RecentFile& file : newList) {
        if (file.path == before) {
            file = after;
            moved = true;
            break;
        }
    }

    if (moved) {
        setRecentFilesListAndNotify(newList, RecentFilePathChanged { before, after });
    }
}

void RecentFilesController::removeRecentFile(const muse::io::path_t& path)
{
    if (path.empty()) {
        return;
    }

    TRACEFUNC;

    RecentFilesList newList;
    newList.reserve(m_recentFilesList.size());

    bool removed = false;

    for (const RecentFile& file : m_recentFilesList) {
        if (file.path == path) {
            removed = true;
            continue;
        }

        newList.push_back(file);
    }

    if (removed) {
        setRecentFilesListAndNotify(newList, RecentFileRemoved { path });
    }
}

void RecentFilesController::clearRecentFiles()
{
    setRecentFilesListAndNotify({}, RecentFilesReset {});

    clearPlatformRecentFiles();
}

void RecentFilesController::prependPlatformRecentFile(const muse::io::path_t&) {}

void RecentFilesController::clearPlatformRecentFiles() {}

void RecentFilesController::loadRecentFilesList()
{
    RecentFilesList newList;

    DEFER {
        setRecentFilesList(newList);
    };

    RetVal<ByteArray> data;
    {
        mi::ReadResourceLockGuard lock_guard(multiwindowsProvider(), RECENT_FILES_RESOURCE_NAME);
#ifdef Q_OS_WASM
        data = readKeptJson(configuration()->recentFilesJsonPath());
#else
        data = fileSystem()->readFile(configuration()->recentFilesJsonPath());
#endif
    }

    if (!data.ret || data.val.empty()) {
        data.val = configuration()->compatRecentFilesData();
    }

    if (data.val.empty()) {
        return;
    }

    std::string err;
    const JsonDocument json = JsonDocument::fromJson(data.val, &err);
    if (!err.empty()) {
        LOGE() << "Loading JSON failed: " << err;
        return;
    }

    if (!json.isArray()) {
        return;
    }

    const JsonArray array = json.rootArray();
    for (size_t i = 0; i < array.size(); ++i) {
        const JsonValue val = array.at(i);

        if (val.isString()) {
            newList.emplace_back(muse::io::path_t(val.toStdString()));
        } else if (val.isObject()) {
            const JsonObject obj = val.toObject();
            RecentFile file;
            file.path = obj["path"].toStdString();
            file.displayNameOverride = QString::fromStdString(obj["displayName"].toStdString());
            newList.emplace_back(std::move(file));
        } else {
            continue;
        }
    }
}

void RecentFilesController::removeNonexistentFiles()
{
    bool removed = false;

    RecentFilesList newList;
    newList.reserve(m_recentFilesList.size());

    for (const RecentFile& file : m_recentFilesList) {
#ifdef Q_OS_WASM
        if (fileSystem()->exists(file.path) || pageKeepsFile(file.path)) {
#else
        if (fileSystem()->exists(file.path)) {
#endif
            newList.push_back(file);
        } else {
            removed = true;
        }
    }

    if (removed) {
        setRecentFilesList(newList);

        async::Async::call(nullptr, [this, newList]() {
            saveRecentFilesList();

            m_recentFilesListChanged.send(RecentFilesReset {});
        });
    }
}

bool RecentFilesController::setRecentFilesList(const RecentFilesList& list)
{
    if (m_recentFilesList == list) {
        return false;
    }

    m_recentFilesList = list;

    cleanUpThumbnailCache(list);

    return true;
}

void RecentFilesController::setRecentFilesListAndNotify(const RecentFilesList& list, const RecentFilesChange& change)
{
    if (!setRecentFilesList(list)) {
        return;
    }

    saveRecentFilesList();

    m_recentFilesListChanged.send(change);
}

void RecentFilesController::saveRecentFilesList()
{
    TRACEFUNC;

    m_isSaving = true;

    DEFER {
        m_isSaving = false;
    };

    JsonArray jsonArray;
    for (const RecentFile& file : m_recentFilesList) {
        if (!file.displayNameOverride.isEmpty()) {
            JsonObject obj;
            obj["path"] = file.path.toStdString();
            obj["displayName"] = file.displayNameOverride.toStdString();
            jsonArray << obj;
        } else {
            jsonArray << file.path.toStdString();
        }
    }

    JsonDocument json(jsonArray);

    {
        mi::WriteResourceLockGuard resource_guard(multiwindowsProvider(), RECENT_FILES_RESOURCE_NAME);
#ifdef Q_OS_WASM
        Ret ret = writeKeptJson(configuration()->recentFilesJsonPath(), json.toJson());
#else
        Ret ret = fileSystem()->writeFile(configuration()->recentFilesJsonPath(), json.toJson());
#endif
        if (!ret) {
            LOGE() << "Failed to save recent files list: " << ret.toString();
        }
    }
}

Promise<QPixmap> RecentFilesController::thumbnail(const muse::io::path_t& filePath) const
{
    return Promise<QPixmap>([this, filePath](auto resolve, auto reject) {
        if (filePath.empty()) {
            return reject(int(Ret::Code::UnknownError), "Invalid file specified");
        }
#ifdef Q_OS_WASM
        //! parity overlay (item 2i1): the thumbnail the page keeps (keptThumbnail), or, for a file it keeps none of (one
        //! opened without a handle, in memory for this visit), the one in the file, read as the desktop reads it. On the
        //! next turn of the event loop, as the desktop's comes from another thread (resolved in the body, before the
        //! caller's onResolve, it would be lost).
        Async::call(nullptr, [this, filePath, resolve, reject]() mutable {
            const QPixmap kept = keptThumbnail(filePath);
            if (!kept.isNull()) {
                (void)resolve(kept);
                return;
            }
            if (!fileSystem()->exists(filePath)) {
                (void)reject(int(Ret::Code::UnknownError), "No thumbnail kept for this file");
                return;
            }
            RetVal<ProjectMeta> meta = mscMetaReader()->readMeta(filePath);
            if (!meta.ret) {
                (void)reject(meta.ret.code(), meta.ret.toString());
                return;
            }
            (void)resolve(meta.val.thumbnail);
        });
#elif defined(QT_CONCURRENT_SUPPORTED)
        Concurrent::run([this, filePath, resolve, reject]() {
            std::lock_guard lock(m_thumbnailCacheMutex);

            DateTime lastModified = fileSystem()->lastModified(filePath);

            auto it = m_thumbnailCache.find(filePath);
            if (it != m_thumbnailCache.cend()) {
                if (lastModified == it->second.lastModified) {
                    (void)resolve(it->second.thumbnail);
                    return;
                }
            }

            RetVal<ProjectMeta> rv = mscMetaReader()->readMeta(filePath);
            if (!rv.ret) {
                m_thumbnailCache[filePath] = CachedThumbnail();
                (void)reject(rv.ret.code(), rv.ret.toString());
            } else {
                m_thumbnailCache[filePath] = CachedThumbnail { rv.val.thumbnail, lastModified };
                (void)resolve(rv.val.thumbnail);
            }
        });
#else
        UNUSED(resolve);
        UNUSED(this);
        return reject(int(Ret::Code::NotSupported), "NotSupported");
#endif

        return Promise<QPixmap>::Result::unchecked();
    }, PromiseType::AsyncByBody);
}

void RecentFilesController::cleanUpThumbnailCache(const RecentFilesList& files)
{
#ifdef QT_CONCURRENT_SUPPORTED
    Concurrent::run([this, files] {
        std::lock_guard lock(m_thumbnailCacheMutex);

        if (files.empty()) {
            m_thumbnailCache.clear();
        } else {
            std::map<muse::io::path_t, CachedThumbnail> cleanedCache;

            for (const RecentFile& file : files) {
                auto it = m_thumbnailCache.find(file.path);
                if (it != m_thumbnailCache.cend()) {
                    cleanedCache[file.path] = it->second;
                }
            }

            m_thumbnailCache = cleanedCache;
        }
    });
#else
    UNUSED(files);
#endif
}
