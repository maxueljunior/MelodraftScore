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
#pragma once

//! parity overlay (item 2f6 of docs/PARIDADE.md): the workspace files on the web.
//!
//! On the web the app's IFileSystem is MemFileSystem, which keeps files in the app's memory, cannot list
//! a directory and is gone when the page is reloaded. The desktop keeps the workspaces as .mws files in
//! userAppDataPath()/workspaces (and the built-in Default.mws in appDataPath()/workspaces), so here they
//! are read and written with Qt's own file classes, in Emscripten's file system, where the page keeps
//! them between visits (distr/keptfiles.js, as MuseScore4.ini and recent_files.json) and where the build
//! puts the built-in Default.mws (exported_functions.cmake). The calls are the ones FileSystem makes on
//! the desktop (global/io/internal/filesystem.cpp), with the same results for a missing file.

#include <QDir>
#include <QFile>
#include <QFileInfo>

#include "global/io/path.h"
#include "global/types/bytearray.h"
#include "global/types/ret.h"

namespace muse::workspace::webfiles {
inline bool exists(const io::path_t& path)
{
    return QFileInfo::exists(path.toQString());
}

inline Ret makePath(const io::path_t& path)
{
    return QDir().mkpath(path.toQString()) ? make_ok() : make_ret(Ret::Code::UnknownError);
}

inline Ret readFile(const io::path_t& path, ByteArray& out)
{
    QFile file(path.toQString());
    if (!file.open(QIODevice::ReadOnly)) {
        return make_ret(Ret::Code::UnknownError);
    }
    out = ByteArray::fromQByteArray(file.readAll());
    return make_ok();
}

inline Ret writeFile(const io::path_t& path, const ByteArray& data)
{
    const QString filePath = path.toQString();
    QDir().mkpath(QFileInfo(filePath).absolutePath());
    QFile file(filePath);
    if (!file.open(QIODevice::WriteOnly)
        || file.write(reinterpret_cast<const char*>(data.constData()), qint64(data.size())) != qint64(data.size())) {
        return make_ret(Ret::Code::UnknownError);
    }
    return make_ok();
}

//! As FileSystem::remove: a file that isn't there is removed already
inline Ret remove(const io::path_t& path)
{
    const QString filePath = path.toQString();
    if (!QFileInfo::exists(filePath)) {
        return make_ok();
    }
    return QFile::remove(filePath) ? make_ok() : make_ret(Ret::Code::UnknownError);
}

//! As FileSystem::copy and move with replace (the workspace code calls them with the default, false,
//! only where the destination is new or is the same workspace's own file)
inline Ret copy(const io::path_t& src, const io::path_t& dst)
{
    ByteArray data;
    Ret ret = readFile(src, data);
    if (!ret) {
        return ret;
    }
    return writeFile(dst, data);
}

inline Ret move(const io::path_t& src, const io::path_t& dst)
{
    Ret ret = copy(src, dst);
    if (!ret) {
        return ret;
    }
    return remove(src);
}

//! The files of one directory whose names match the filter ("*.mws"), as FileSystem::scanFiles does
//! with ScanMode::FilesInCurrentDir
inline io::paths_t scanFiles(const io::path_t& dirPath, const std::string& filter)
{
    io::paths_t paths;
    const QDir dir(dirPath.toQString());
    for (const QString& name : dir.entryList({ QString::fromStdString(filter) }, QDir::Files, QDir::Name)) {
        paths.push_back(io::path_t(dir.filePath(name)));
    }
    return paths;
}
}
