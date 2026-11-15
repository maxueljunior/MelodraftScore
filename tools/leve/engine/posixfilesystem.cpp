/*
 * SPDX-License-Identifier: GPL-3.0-only
 */
#include "posixfilesystem.h"

#include <cstdio>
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

Ret PosixFileSystem::remove(const path_t& path, bool)
{
    return ::remove(real(path).c_str()) == 0 ? make_ok() : make_ret(Err::FSRemoveError);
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

RetVal<paths_t> PosixFileSystem::scanFiles(const path_t&, const std::vector<std::string>&, ScanMode) const
{
    RetVal<paths_t> rv;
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

Ret PosixFileSystem::readFile(const path_t& filePath, ByteArray& data) const
{
    FILE* f = ::fopen(real(filePath).c_str(), "rb");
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
