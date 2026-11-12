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
#include "memfilesystem.h"

#include <cstring>

#include <QDirIterator>
#include <QFile>
#include <QFileInfo>

#include "global/containers.h"
#include "global/stringutils.h"

#include "log.h"

using namespace muse::io;

//! NOTE Very simple implementation without directory support

static bool isRC(const muse::io::path_t& path)
{
    return muse::strings::startsWith(path.toStdString(), ":/");
}

//! parity overlay (item 2e3d of docs/PARIDADE.md): a file the user picked for a field of Preferences (a style file of
//! Preferences > Score and Import, an image of Appearance) is kept by the page between visits and put back, before the
//! app starts, into Emscripten's file system under the app's data folder (distr/keptpicks.js, /files/data/picked/<id>/
//! <name>), where Qt's file classes read it. This file system (the app's own, in memory) is empty at each start, so
//! muse::io::File, with which the styles are read (DefaultStyle::init at the start, the import style at each import),
//! didn't find the file at a later visit, and the style wasn't used. Such a file, when it isn't here, is read from there.
static const std::string KEPT_PICKS_DIR = "/files/data/picked/";

static bool isKeptPick(const muse::io::path_t& path)
{
    return muse::strings::startsWith(path.toStdString(), KEPT_PICKS_DIR) && QFile::exists(path.toQString());
}

//! parity overlay (item 2j of docs/PARIDADE.md): the app's own data folder, appDataPath() ("/files/share" on the web),
//! which the desktop installs next to the app and reads from the disk: on the web, its files are in Emscripten's file
//! system, put there by the build (the default workspace, the default braille tables) or by the page (the score
//! templates, distr/apptemplates.js, written in /files/share/templates when the app first needs them). The templates
//! are read through this file system (TemplatesRepository, MscMetaReader, MscReader's DirReader: an uncompressed score
//! folder), so a file or folder there, when it isn't here, is read from there, and a folder there can be scanned, as
//! the desktop's FileSystem does.
static const std::string APP_SHARE_DIR = "/files/share/";

static bool isUnderAppShare(const muse::io::path_t& path)
{
    return muse::strings::startsWith(path.toStdString(), APP_SHARE_DIR);
}

static bool isAppShareEntry(const muse::io::path_t& path)
{
    return isUnderAppShare(path) && QFileInfo::exists(path.toQString());
}

//! A file of Emscripten's file system read in place of one of this file system (a kept pick, or the app's data)
static bool isOnEmscriptenFs(const muse::io::path_t& path)
{
    return isKeptPick(path) || isAppShareEntry(path);
}

muse::Ret MemFileSystem::exists(const muse::io::path_t& path) const
{
    if (isRC(path)) {
        return QFile::exists(path.toQString());
    } else {
        return muse::contains(m_files, path) || isOnEmscriptenFs(path);
    }
}

muse::Ret MemFileSystem::remove(const muse::io::path_t& path, bool onlyIfEmpty)
{
    UNUSED(onlyIfEmpty);
    if (isRC(path)) {
        UNREACHABLE;
        return muse::Ret();
    } else {
        muse::remove(m_files, path);
        return muse::make_ok();
    }
}

muse::Ret MemFileSystem::clear(const muse::io::path_t& path)
{
    if (isRC(path)) {
        UNREACHABLE;
        return muse::Ret();
    } else {
        muse::remove(m_files, path);
        return muse::make_ok();
    }
}

muse::Ret MemFileSystem::copy(const muse::io::path_t& src, const muse::io::path_t& dst, bool replace)
{
    if (isRC(src) || isRC(dst)) {
        NOT_SUPPORTED;
        return muse::Ret();
    }

    if (replace) {
        m_files[dst] = m_files.at(src);
    } else {
        if (!muse::contains(m_files, dst)) {
            m_files[dst] = m_files.at(src);
        }
    }
    return muse::make_ok();
}

muse::Ret MemFileSystem::move(const muse::io::path_t& src, const muse::io::path_t& dst, bool replace)
{
    if (isRC(src) || isRC(dst)) {
        NOT_SUPPORTED;
        return muse::Ret();
    }

    if (replace) {
        m_files[dst] = m_files.at(src);
        muse::remove(m_files, src);
    } else {
        if (!muse::contains(m_files, dst)) {
            m_files[dst] = m_files.at(src);
            muse::remove(m_files, src);
        }
    }
    return muse::make_ok();
}

muse::Ret MemFileSystem::makePath(const muse::io::path_t& /*path*/) const
{
    NOT_IMPLEMENTED;
    return muse::make_ret(muse::Ret::Code::NotImplemented);
}

muse::Ret MemFileSystem::makeLink(const muse::io::path_t& /*targetPath*/, const muse::io::path_t& /*linkPath*/) const
{
    NOT_IMPLEMENTED;
    return muse::make_ret(muse::Ret::Code::NotImplemented);
}

muse::io::EntryType MemFileSystem::entryType(const muse::io::path_t& path) const
{
    //! parity overlay (item 2j): a folder of the app's data is a folder
    if (!muse::contains(m_files, path) && isAppShareEntry(path)) {
        return QFileInfo(path.toQString()).isDir() ? muse::io::EntryType::Dir : muse::io::EntryType::File;
    }
    NOT_IMPLEMENTED;
    return muse::io::EntryType::File;
}

muse::RetVal<uint64_t> MemFileSystem::fileSize(const muse::io::path_t& path) const
{
    muse::RetVal<uint64_t> rv;
    rv.ret = exists(path);
    if (!rv.ret) {
        return rv;
    }

    //! parity overlay (items 2e3d and 2j): a kept pick or a file of the app's data not written here is read from Emscripten's file system
    if (isRC(path) || !muse::contains(m_files, path)) {
        QFileInfo fi(path.toQString());
        return muse::RetVal<uint64_t>::make_ok(fi.size());
    } else {
        return muse::RetVal<uint64_t>::make_ok(m_files.at(path).size());
    }
}

muse::RetVal<muse::io::paths_t> MemFileSystem::scanFiles(const muse::io::path_t& rootDir, const std::vector<std::string>& nameFilters,
                                                         muse::io::ScanMode mode) const
{
    //! parity overlay (item 2j): a folder of the app's data is scanned in Emscripten's file system, as the desktop's
    //! FileSystem::scanFiles scans the disk (the same filters and modes)
    if (isUnderAppShare(rootDir)) {
        muse::RetVal<muse::io::paths_t> result;
        if (!QFileInfo::exists(rootDir.toQString())) {
            result.ret = muse::make_ret(muse::Ret::Code::UnknownError);
            return result;
        }

        QDirIterator::IteratorFlags flags = QDirIterator::NoIteratorFlags;
        QDir::Filters filters = QDir::NoDotAndDotDot | QDir::Readable;
        switch (mode) {
        case muse::io::ScanMode::FilesInCurrentDir:
            filters |= QDir::Files;
            break;
        case muse::io::ScanMode::FoldersInCurrentDir:
            filters |= QDir::Dirs;
            break;
        case muse::io::ScanMode::FilesAndFoldersInCurrentDir:
            filters |= QDir::Files | QDir::Dirs;
            break;
        case muse::io::ScanMode::FilesInCurrentDirAndSubdirs:
            flags |= QDirIterator::Subdirectories;
            filters |= QDir::Files;
            break;
        }

        QStringList qnameFilters;
        for (const std::string& f : nameFilters) {
            qnameFilters << QString::fromStdString(f);
        }

        QDirIterator it(rootDir.toQString(), qnameFilters, filters, flags);
        while (it.hasNext()) {
            result.val.push_back(it.next());
        }

        result.ret = muse::make_ok();
        return result;
    }

    NOT_IMPLEMENTED;
    return muse::make_ret(muse::Ret::Code::NotImplemented);
}

void MemFileSystem::setAttribute(const muse::io::path_t& /*path*/, Attribute /*attribute*/) const
{
    NOT_IMPLEMENTED;
}

bool MemFileSystem::setPermissionsAllowedForAll(const muse::io::path_t& /*path*/) const
{
    NOT_IMPLEMENTED;
    return false;
}

muse::RetVal<muse::ByteArray> MemFileSystem::readFile(const muse::io::path_t& path) const
{
    muse::RetVal<muse::ByteArray> rv;
    rv.ret = readFile(path, rv.val);
    return rv;
}

muse::Ret MemFileSystem::readFile(const muse::io::path_t& path, muse::ByteArray& data) const
{
    muse::Ret ret = exists(path);
    if (!ret) {
        return ret;
    }

    //! parity overlay (items 2e3d and 2j): a kept pick or a file of the app's data not written here is read from Emscripten's file system
    if (isRC(path) || !muse::contains(m_files, path)) {
        QFile file(path.toQString());
        file.open(QIODevice::ReadOnly);
        qint64 size = file.size();
        data.resize(static_cast<size_t>(size));
        file.read(reinterpret_cast<char*>(data.data()), size);
    } else {
        data = m_files.at(path);
    }

    return muse::make_ok();
}

muse::Ret MemFileSystem::writeFile(const muse::io::path_t& path, const muse::ByteArray& data)
{
    if (isRC(path)) {
        UNREACHABLE;
        return muse::Ret();
    }
    m_files[path] = data;
    return muse::make_ok();
}

muse::RetVal<StreamId> MemFileSystem::openStream(const muse::io::path_t& path, muse::io::OpenMode mode)
{
    muse::RetVal<StreamId> result;

    if (isRC(path)) {
        UNREACHABLE;
        result.ret = muse::Ret();
        return result;
    }

    if (mode == muse::io::OpenMode::WriteOnly) {
        m_files[path] = muse::ByteArray();
    } else {
        // Append: ensure entry exists, if not, create empty
        m_files.emplace(path, muse::ByteArray());
    }

    size_t initialPos = m_files[path].size(); // 0 for WriteOnly (just cleared), existing size for Append

    StreamId id = m_nextStreamId++;
    m_openStates.emplace(id, OpenFileState { path, initialPos });

    result.ret = muse::make_ok();
    result.val = id;
    return result;
}

muse::Ret MemFileSystem::writeToStream(StreamId fileId, const muse::ByteArray& data, uint64_t offset)
{
    auto it = m_openStates.find(fileId);
    if (it == m_openStates.end()) {
        return muse::make_ret(muse::Ret::Code::UnknownError);
    }

    OpenFileState& state = it->second;
    muse::ByteArray& buf = m_files[state.path];

    size_t writePos = (offset == STREAM_POS_CURRENT) ? state.pos : static_cast<size_t>(offset);

    size_t end = writePos + data.size();
    if (end > buf.size()) {
        buf.resize(end);
    }
    std::memcpy(buf.data() + writePos, data.constData(), data.size());

    state.pos = end;
    return muse::make_ok();
}

muse::Ret MemFileSystem::closeStream(StreamId fileId)
{
    auto it = m_openStates.find(fileId);
    if (it == m_openStates.end()) {
        return muse::make_ret(muse::Ret::Code::UnknownError);
    }

    m_openStates.erase(it);

    return muse::make_ok();
}

muse::io::path_t MemFileSystem::canonicalFilePath(const muse::io::path_t& path) const
{
    return path;
}

muse::io::path_t MemFileSystem::absolutePath(const muse::io::path_t& path) const
{
    return path;
}

muse::io::path_t MemFileSystem::absoluteFilePath(const muse::io::path_t& path) const
{
    return path;
}

muse::DateTime MemFileSystem::birthTime(const muse::io::path_t& /*path*/) const
{
    NOT_IMPLEMENTED;
    return muse::DateTime();
}

muse::DateTime MemFileSystem::lastModified(const muse::io::path_t& /*path*/) const
{
    NOT_IMPLEMENTED;
    return muse::DateTime();
}

muse::Ret MemFileSystem::isWritable(const muse::io::path_t& /*path*/) const
{
    return muse::make_ok();
}
