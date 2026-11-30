/*
 * SPDX-License-Identifier: GPL-3.0-only
 */
#include "posixfilesystem.h"

#include <cstdio>
#include <dirent.h>
#include <fnmatch.h>
#include <sys/stat.h>
#include <unistd.h>

#include "global/io/ioretcodes.h"

using namespace muse;
using namespace muse::io;
using namespace leve;

//! Qt resource paths (":/x" and upstream's occasional "://x") are files under /res.
static std::string real(const path_t& path)
{
    std::string p = path.toStdString();
    if (p.rfind(":/", 0) == 0) {
        size_t i = 1;
        while (i < p.size() && p[i] == '/') {
            ++i;
        }
        return "/res/" + p.substr(i);
    }
    return p;
}

static Ret notSupported()
{
    return make_ret(Err::Undefined);
}

Ret PosixFileSystem::exists(const path_t& path) const
{
    struct stat st;
    return ::stat(real(path).c_str(), &st) == 0 ? make_ok() : make_ret(Err::FSNotExist);
}

//! A file, or a folder with everything in it, as the desktop's FileSystem::remove (QDir::removeRecursively):
//! a path that is not there counts as removed. The .mscx folder writer clears its folder with it.
static bool removeAll(const std::string& p)
{
    struct stat st;
    if (::lstat(p.c_str(), &st) != 0) {
        return true;
    }
    if (S_ISDIR(st.st_mode)) {
        if (DIR* dir = ::opendir(p.c_str())) {
            while (dirent* entry = ::readdir(dir)) {
                std::string name = entry->d_name;
                if (name != "." && name != "..") {
                    removeAll(p + "/" + name);
                }
            }
            ::closedir(dir);
        }
        return ::rmdir(p.c_str()) == 0;
    }
    return ::unlink(p.c_str()) == 0;
}

Ret PosixFileSystem::remove(const path_t& path, bool)
{
    return removeAll(real(path)) ? make_ok() : make_ret(Err::FSRemoveError);
}

Ret PosixFileSystem::clear(const path_t&)
{
    return notSupported();
}

Ret PosixFileSystem::copy(const path_t& src, const path_t& dst, bool)
{
    ByteArray data;
    Ret ret = readFile(src, data);
    return ret ? writeFile(dst, data) : ret;
}

Ret PosixFileSystem::move(const path_t& src, const path_t& dst, bool)
{
    return ::rename(real(src).c_str(), real(dst).c_str()) == 0 ? make_ok() : make_ret(Err::FSMoveErrors);
}

Ret PosixFileSystem::makePath(const path_t& path) const
{
    std::string p = real(path);
    for (size_t i = 1; i <= p.size(); ++i) {
        if (i == p.size() || p[i] == '/') {
            ::mkdir(p.substr(0, i).c_str(), 0777);
        }
    }
    return make_ok();
}

Ret PosixFileSystem::makeLink(const path_t&, const path_t&) const
{
    return notSupported();
}

EntryType PosixFileSystem::entryType(const path_t& path) const
{
    struct stat st;
    if (::stat(real(path).c_str(), &st) != 0) {
        return EntryType::Undefined;
    }
    return S_ISDIR(st.st_mode) ? EntryType::Dir : EntryType::File;
}

RetVal<uint64_t> PosixFileSystem::fileSize(const path_t& path) const
{
    RetVal<uint64_t> rv;
    struct stat st;
    if (::stat(real(path).c_str(), &st) != 0) {
        rv.ret = make_ret(Err::FSNotExist);
        return rv;
    }
    rv.ret = make_ok();
    rv.val = static_cast<uint64_t>(st.st_size);
    return rv;
}

//! The entries of a folder, as the desktop's FileSystem::scanFiles: name filters such as "*.mscx", and the
//! files of the subfolders too with FilesInCurrentDirAndSubdirs. The .mscx folder reader lists its files with it.
static void scan(const std::string& dirPath, const std::string& shown, const std::vector<std::string>& filters, ScanMode mode,
                 paths_t& out)
{
    DIR* dir = ::opendir(dirPath.c_str());
    if (!dir) {
        return;
    }
    while (dirent* entry = ::readdir(dir)) {
        std::string name = entry->d_name;
        if (name == "." || name == "..") {
            continue;
        }
        struct stat st;
        if (::stat((dirPath + "/" + name).c_str(), &st) != 0) {
            continue;
        }
        bool isDir = S_ISDIR(st.st_mode);
        if (isDir && mode == ScanMode::FilesInCurrentDirAndSubdirs) {
            scan(dirPath + "/" + name, shown + "/" + name, filters, mode, out);
            continue;
        }
        bool wanted = isDir ? (mode == ScanMode::FoldersInCurrentDir || mode == ScanMode::FilesAndFoldersInCurrentDir)
                      : mode != ScanMode::FoldersInCurrentDir;
        bool matches = filters.empty();
        for (const std::string& filter : filters) {
            matches = matches || ::fnmatch(filter.c_str(), name.c_str(), 0) == 0;
        }
        if (wanted && matches) {
            out.push_back(path_t(shown + "/" + name));
        }
    }
    ::closedir(dir);
}

RetVal<paths_t> PosixFileSystem::scanFiles(const path_t& rootDir, const std::vector<std::string>& filters, ScanMode mode) const
{
    RetVal<paths_t> rv;
    scan(real(rootDir), rootDir.toStdString(), filters, mode, rv.val);
    rv.ret = make_ok();
    return rv;
}

void PosixFileSystem::setAttribute(const path_t&, Attribute) const
{
}

bool PosixFileSystem::setPermissionsAllowedForAll(const path_t&) const
{
    return true;
}

RetVal<ByteArray> PosixFileSystem::readFile(const path_t& filePath) const
{
    RetVal<ByteArray> rv;
    rv.ret = readFile(filePath, rv.val);
    return rv;
}

static std::function<bool(const std::string&)> s_readGate;

void PosixFileSystem::setReadGate(std::function<bool(const std::string&)> gate)
{
    s_readGate = std::move(gate);
}

Ret PosixFileSystem::readFile(const path_t& filePath, ByteArray& data) const
{
    const std::string p = real(filePath);
    if (s_readGate && p.rfind("/res/", 0) == 0 && !s_readGate(p.substr(5))) {
        return make_ret(Err::FSNotExist);
    }
    FILE* f = ::fopen(p.c_str(), "rb");
    if (!f) {
        return make_ret(Err::FSNotExist);
    }
    ::fseek(f, 0, SEEK_END);
    long size = ::ftell(f);
    ::fseek(f, 0, SEEK_SET);
    data.resize(static_cast<size_t>(size));
    size_t got = size > 0 ? ::fread(data.data(), 1, static_cast<size_t>(size), f) : 0;
    ::fclose(f);
    return got == static_cast<size_t>(size) ? make_ok() : make_ret(Err::FSReadError);
}

Ret PosixFileSystem::writeFile(const path_t& filePath, const ByteArray& data)
{
    FILE* f = ::fopen(real(filePath).c_str(), "wb");
    if (!f) {
        return make_ret(Err::FSWriteError);
    }
    size_t put = data.size() > 0 ? ::fwrite(data.constData(), 1, data.size(), f) : 0;
    ::fclose(f);
    return put == data.size() ? make_ok() : make_ret(Err::FSWriteError);
}

RetVal<StreamId> PosixFileSystem::openStream(const path_t&, OpenMode)
{
    RetVal<StreamId> rv;
    rv.ret = notSupported();
    rv.val = INVALID_STREAM_ID;
    return rv;
}

Ret PosixFileSystem::writeToStream(StreamId, const ByteArray&, uint64_t)
{
    return notSupported();
}

Ret PosixFileSystem::closeStream(StreamId)
{
    return notSupported();
}

path_t PosixFileSystem::canonicalFilePath(const path_t& filePath) const
{
    return filePath;
}

path_t PosixFileSystem::absolutePath(const path_t& filePath) const
{
    std::string p = filePath.toStdString();
    size_t slash = p.find_last_of('/');
    return slash == std::string::npos ? path_t() : path_t(p.substr(0, slash));
}

path_t PosixFileSystem::absoluteFilePath(const path_t& filePath) const
{
    return filePath;
}

DateTime PosixFileSystem::birthTime(const path_t&) const
{
    return DateTime();
}

DateTime PosixFileSystem::lastModified(const path_t&) const
{
    return DateTime();
}

Ret PosixFileSystem::isWritable(const path_t&) const
{
    return make_ok();
}
