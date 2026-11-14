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

#include <QDir>
#include <QDirIterator>
#include <QFile>
#include <QFileInfo>

#include "global/containers.h"
#include "global/stringutils.h"
#include "global/io/ioretcodes.h"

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

//! parity overlay (item 2e5b1 of docs/PARIDADE.md): a folder of the computer picked in Preferences > Folders (Templates,
//! Plugins), which the page reads with the browser's folder picker and writes into Emscripten's file system under
//! /computer/<kind>/<the folder's name> (distr/computerfolders.js), at each visit. The app reads it as the app's data
//! folder above: TemplatesRepository scans it for the user's templates, ExtensionsLoader for the user's plugins, and
//! the plugins' QML is loaded from there by Qt.
static const std::string COMPUTER_FOLDERS_DIR = "/computer/";

static bool isUnderAppShare(const muse::io::path_t& path)
{
    return muse::strings::startsWith(path.toStdString(), APP_SHARE_DIR)
           || muse::strings::startsWith(path.toStdString(), COMPUTER_FOLDERS_DIR);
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

//! parity overlay (item 2g of docs/PARIDADE.md): folders. The tag's file system here has none ("without directory
//! support"), and an uncompressed score folder (.mscx) is read and written as a folder: MscReader's DirReader lists it
//! (scanFiles) and reads its files, and NotationProject::doSave writes it as the desktop does, into "<folder>_saving"
//! (MscWriter's DirWriter: remove, makePath, a file per part of the score) and then moves each of its entries into the
//! folder (scanFiles, move with replace, remove). Here a folder is a path made by makePath, or the folder of a file.
//! What each call does is what the desktop's FileSystem does with a folder (filesystem.cpp of the tag).
static std::string withoutTrailingSlash(const muse::io::path_t& path)
{
    std::string s = path.toStdString();
    while (s.size() > 1 && s.back() == '/') {
        s.pop_back();
    }
    return s;
}

//! path is inside dir (at any depth)
static bool isInside(const std::string& path, const std::string& dir)
{
    return path.size() > dir.size() + 1 && path.compare(0, dir.size(), dir) == 0 && path[dir.size()] == '/';
}

bool MemFileSystem::isMemDir(const std::string& dir) const
{
    if (dir.empty() || muse::contains(m_files, muse::io::path_t(dir))) {
        return false;
    }
    for (const std::string& d : m_dirs) {
        if (d == dir || isInside(d, dir)) {
            return true;
        }
    }
    return memDirHasEntries(dir);
}

bool MemFileSystem::memDirHasEntries(const std::string& dir) const
{
    for (const auto& file : m_files) {
        if (isInside(file.first.toStdString(), dir)) {
            return true;
        }
    }
    for (const std::string& d : m_dirs) {
        if (isInside(d, dir)) {
            return true;
        }
    }
    return false;
}

void MemFileSystem::removeMemDir(const std::string& dir, bool keepItself)
{
    for (auto it = m_files.begin(); it != m_files.end();) {
        it = isInside(it->first.toStdString(), dir) ? m_files.erase(it) : std::next(it);
    }
    for (auto it = m_dirs.begin(); it != m_dirs.end();) {
        it = (isInside(*it, dir) || (!keepItself && *it == dir)) ? m_dirs.erase(it) : std::next(it);
    }
}

muse::Ret MemFileSystem::exists(const muse::io::path_t& path) const
{
    if (isRC(path)) {
        return QFile::exists(path.toQString());
    } else {
        return muse::contains(m_files, path) || isOnEmscriptenFs(path) || isMemDir(withoutTrailingSlash(path));
    }
}

muse::Ret MemFileSystem::remove(const muse::io::path_t& path, bool onlyIfEmpty)
{
    if (isRC(path)) {
        UNREACHABLE;
        return muse::Ret();
    }

    //! parity overlay (item 2g): a folder, with what is in it (unless onlyIfEmpty, as the desktop)
    const std::string dir = withoutTrailingSlash(path);
    if (!muse::contains(m_files, path) && isMemDir(dir)) {
        if (onlyIfEmpty && memDirHasEntries(dir)) {
            return muse::io::make_ret(muse::io::Err::FSDirNotEmptyError);
        }
        removeMemDir(dir, false);
        return muse::make_ok();
    }

    muse::remove(m_files, path);
    return muse::make_ok();
}

muse::Ret MemFileSystem::clear(const muse::io::path_t& path)
{
    if (isRC(path)) {
        UNREACHABLE;
        return muse::Ret();
    }

    //! parity overlay (item 2g): a folder is emptied and stays
    const std::string dir = withoutTrailingSlash(path);
    if (!muse::contains(m_files, path) && isMemDir(dir)) {
        removeMemDir(dir, true);
        return muse::make_ok();
    }

    muse::remove(m_files, path);
    return muse::make_ok();
}

muse::Ret MemFileSystem::copy(const muse::io::path_t& src, const muse::io::path_t& dst, bool replace)
{
    if (isRC(src) || isRC(dst)) {
        NOT_SUPPORTED;
        return muse::Ret();
    }

    //! parity overlay (item 2g): a folder is copied with what is in it, over a folder or file replaced first
    const std::string srcDir = withoutTrailingSlash(src);
    if (!muse::contains(m_files, src) && isMemDir(srcDir)) {
        const std::string dstDir = withoutTrailingSlash(dst);
        if (exists(dst)) {
            if (!replace) {
                return muse::io::make_ret(muse::io::Err::FSAlreadyExists);
            }
            remove(dst);
        }
        std::map<muse::io::path_t, muse::ByteArray> copied;
        for (const auto& file : m_files) {
            const std::string p = file.first.toStdString();
            if (isInside(p, srcDir)) {
                copied[muse::io::path_t(dstDir + p.substr(srcDir.size()))] = file.second;
            }
        }
        std::set<std::string> dirs { dstDir };
        for (const std::string& d : m_dirs) {
            if (isInside(d, srcDir)) {
                dirs.insert(dstDir + d.substr(srcDir.size()));
            }
        }
        for (auto& file : copied) {
            m_files[file.first] = std::move(file.second);
        }
        m_dirs.insert(dirs.begin(), dirs.end());
        return muse::make_ok();
    }

    //! parity overlay (item 2g): a file that isn't there, as the desktop, instead of stopping the app (std::map::at)
    if (!muse::contains(m_files, src)) {
        return muse::io::make_ret(muse::io::Err::FSNotExist);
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

    //! parity overlay (item 2g): a folder moves with what is in it; what is at the destination goes first (replace),
    //! as the desktop's FileSystem::move does (NotationProject::doSave moves the entries of "<folder>_saving" so)
    const std::string srcDir = withoutTrailingSlash(src);
    if (!muse::contains(m_files, src) && isMemDir(srcDir)) {
        const std::string dstDir = withoutTrailingSlash(dst);
        if (exists(dst)) {
            if (!replace) {
                return muse::io::make_ret(muse::io::Err::FSAlreadyExists);
            }
            remove(dst);
        }
        std::map<muse::io::path_t, muse::ByteArray> moved;
        for (auto it = m_files.begin(); it != m_files.end();) {
            const std::string p = it->first.toStdString();
            if (isInside(p, srcDir)) {
                moved[muse::io::path_t(dstDir + p.substr(srcDir.size()))] = std::move(it->second);
                it = m_files.erase(it);
            } else {
                ++it;
            }
        }
        std::set<std::string> dirs { dstDir };
        for (auto it = m_dirs.begin(); it != m_dirs.end();) {
            if (*it == srcDir || isInside(*it, srcDir)) {
                if (*it != srcDir) {
                    dirs.insert(dstDir + it->substr(srcDir.size()));
                }
                it = m_dirs.erase(it);
            } else {
                ++it;
            }
        }
        for (auto& file : moved) {
            m_files[file.first] = std::move(file.second);
        }
        m_dirs.insert(dirs.begin(), dirs.end());
        return muse::make_ok();
    }

    if (!muse::contains(m_files, src)) {
        return muse::io::make_ret(muse::io::Err::FSNotExist);
    }

    if (replace) {
        //! parity overlay (item 2g): a folder at the destination goes too
        if (isMemDir(withoutTrailingSlash(dst))) {
            removeMemDir(withoutTrailingSlash(dst), false);
        }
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

//! parity overlay (item 2g): the folder and the ones above it
muse::Ret MemFileSystem::makePath(const muse::io::path_t& path) const
{
    if (isRC(path)) {
        NOT_SUPPORTED;
        return muse::make_ret(muse::Ret::Code::NotSupported);
    }

    std::string dir = withoutTrailingSlash(path);
    if (muse::contains(m_files, muse::io::path_t(dir))) {
        return muse::io::make_ret(muse::io::Err::FSMakingError);
    }
    while (!dir.empty() && dir != "/") {
        m_dirs.insert(dir);
        const size_t slash = dir.rfind('/');
        if (slash == std::string::npos || slash == 0) {
            break;
        }
        dir.resize(slash);
    }
    return muse::make_ok();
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
    //! parity overlay (item 2g): a folder of this file system
    if (!muse::contains(m_files, path) && isMemDir(withoutTrailingSlash(path))) {
        return muse::io::EntryType::Dir;
    }
    if (!muse::contains(m_files, path)) {
        NOT_IMPLEMENTED;
    }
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

    //! parity overlay (item 2g): a folder of this file system, as the desktop's FileSystem::scanFiles: the same modes,
    //! the name filters matched as QDir matches them (on the entry's own name), full paths. In the order of the paths,
    //! where the desktop has the disk's order.
    muse::RetVal<muse::io::paths_t> result;
    const std::string root = withoutTrailingSlash(rootDir);
    if (!isMemDir(root)) {
        result.ret = muse::io::make_ret(muse::io::Err::FSNotExist);
        return result;
    }

    QStringList qnameFilters;
    for (const std::string& f : nameFilters) {
        qnameFilters << QString::fromStdString(f);
    }
    const auto matches = [&qnameFilters](const std::string& name) {
        return qnameFilters.isEmpty() || QDir::match(qnameFilters, QString::fromStdString(name));
    };

    const bool files = mode != muse::io::ScanMode::FoldersInCurrentDir;
    const bool folders = mode == muse::io::ScanMode::FoldersInCurrentDir || mode == muse::io::ScanMode::FilesAndFoldersInCurrentDir;
    const bool deep = mode == muse::io::ScanMode::FilesInCurrentDirAndSubdirs;

    std::set<std::string> found;
    const auto addFolderOf = [&](const std::string& path) {
        const std::string rest = path.substr(root.size() + 1);
        const size_t slash = rest.find('/');
        const std::string name = rest.substr(0, slash);
        if (matches(name)) {
            found.insert(root + "/" + name);
        }
    };
    for (const auto& file : m_files) {
        const std::string p = file.first.toStdString();
        if (!isInside(p, root)) {
            continue;
        }
        const std::string rest = p.substr(root.size() + 1);
        const bool direct = rest.find('/') == std::string::npos;
        if (files && (direct || deep) && matches(rest.substr(rest.rfind('/') == std::string::npos ? 0 : rest.rfind('/') + 1))) {
            found.insert(p);
        }
        if (folders && !direct) {
            addFolderOf(p);
        }
    }
    if (folders) {
        for (const std::string& d : m_dirs) {
            if (isInside(d, root)) {
                addFolderOf(d);
            }
        }
    }

    for (const std::string& p : found) {
        result.val.push_back(muse::io::path_t(p));
    }
    result.ret = muse::make_ok();
    return result;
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

    //! parity overlay (item 2g): a folder of this file system is not a file to read
    if (!isRC(path) && !muse::contains(m_files, path) && !isOnEmscriptenFs(path)) {
        return muse::io::make_ret(muse::io::Err::FSReadError);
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

//! parity overlay (item 2g): the folder the entry is in, as the desktop's (QFileInfo::absolutePath). The tag's gave the
//! path itself, and MscWriter's DirWriter, which makes the folder of each file it writes (FileInfo::absolutePath), would
//! have made each file a folder too.
muse::io::path_t MemFileSystem::absolutePath(const muse::io::path_t& path) const
{
    const std::string s = withoutTrailingSlash(path);
    const size_t slash = s.rfind('/');
    if (slash == std::string::npos) {
        return path;
    }
    return muse::io::path_t(slash == 0 ? std::string("/") : s.substr(0, slash));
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
