/*
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * The light version's file system: plain files, as Emscripten gives them (in memory in a browser, the disk in Node).
 * Upstream reads its built-in data from Qt resources (":/fonts/..."); here those paths are files under /res.
 */
#pragma once

#include <functional>
#include <string>

#include "global/io/ifilesystem.h"

namespace leve {
class PosixFileSystem : public muse::io::IFileSystem
{
public:
    //! Item L3q2: while set, a data file (under /res) that `gate` refuses, by its path under /res, is not read: it
    //! fails as a file not there. leve_wanted_files sets it while it reads a score a first time, so that the files the
    //! page has not downloaded yet are noted and downloaded together, and not one after the other while the engine
    //! waits. Empty: every file is read.
    static void setReadGate(std::function<bool(const std::string&)> gate);

    muse::Ret exists(const muse::io::path_t& path) const override;
    muse::Ret remove(const muse::io::path_t& path, bool onlyIfEmpty = false) override;
    muse::Ret clear(const muse::io::path_t& path) override;
    muse::Ret copy(const muse::io::path_t& src, const muse::io::path_t& dst, bool replace = false) override;
    muse::Ret move(const muse::io::path_t& src, const muse::io::path_t& dst, bool replace = false) override;

    muse::Ret makePath(const muse::io::path_t& path) const override;
    muse::Ret makeLink(const muse::io::path_t& targetPath, const muse::io::path_t& linkPath) const override;

    muse::io::EntryType entryType(const muse::io::path_t& path) const override;

    muse::RetVal<uint64_t> fileSize(const muse::io::path_t& path) const override;

    muse::RetVal<muse::io::paths_t> scanFiles(const muse::io::path_t& rootDir, const std::vector<std::string>& filters,
                                              muse::io::ScanMode mode = muse::io::ScanMode::FilesInCurrentDirAndSubdirs) const override;

    void setAttribute(const muse::io::path_t& path, Attribute attribute) const override;
    bool setPermissionsAllowedForAll(const muse::io::path_t& path) const override;

    muse::RetVal<muse::ByteArray> readFile(const muse::io::path_t& filePath) const override;
    muse::Ret readFile(const muse::io::path_t& filePath, muse::ByteArray& data) const override;
    muse::Ret writeFile(const muse::io::path_t& filePath, const muse::ByteArray& data) override;

    muse::RetVal<muse::io::StreamId> openStream(const muse::io::path_t& filePath, muse::io::OpenMode mode) override;
    muse::Ret writeToStream(muse::io::StreamId fileId, const muse::ByteArray& data,
                            uint64_t offset = muse::io::STREAM_POS_CURRENT) override;
    muse::Ret closeStream(muse::io::StreamId fileId) override;

    muse::io::path_t canonicalFilePath(const muse::io::path_t& filePath) const override;
    muse::io::path_t absolutePath(const muse::io::path_t& filePath) const override;
    muse::io::path_t absoluteFilePath(const muse::io::path_t& filePath) const override;
    muse::DateTime birthTime(const muse::io::path_t& filePath) const override;
    muse::DateTime lastModified(const muse::io::path_t& filePath) const override;
    muse::Ret isWritable(const muse::io::path_t& filePath) const override;
};
}
