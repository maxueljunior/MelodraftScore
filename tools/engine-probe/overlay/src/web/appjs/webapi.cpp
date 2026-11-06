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
#include "webapi.h"

#ifdef Q_OS_WASM
#include <emscripten/bind.h>
#include <emscripten/val.h>
#endif

#include <QDir>
#include <QFile>
#include <QFileInfo>

#include "global/io/file.h"
#include "global/io/buffer.h"
#include "project/inotationwritersregister.h"

#include "log.h"

using namespace muse;
using namespace mu::appjs;

#ifdef Q_OS_WASM
static void callJsWithBytes(const char* fnname, const uint8_t* data, size_t size)
{
    emscripten::val jsArray = emscripten::val::global("Uint8Array").new_(
        emscripten::typed_memory_view(size, data)
        );

    emscripten::val::module_property(fnname)(jsArray);
}

#else

static void callJsWithBytes(const char*, const uint8_t*, size_t)
{
    NOT_SUPPORTED;
}

#endif

//! NOTE On the web, muse::io::File reads and writes the app's own in-memory file system (MemFileSystem),
//! but several importers open the file themselves, with QFile or fopen, which see only Emscripten's file
//! system: MIDI, BB, Overture, Bagpipe Music Writer, Capella and MEI. Without a copy there, those formats
//! failed with "Cannot read file" or "is corrupted". So an opened file goes to both.
static void writeForDirectReaders(const io::path_t& path, const ByteArray& data)
{
    const QString filePath = path.toQString();
    QDir().mkpath(QFileInfo(filePath).absolutePath());
    QFile file(filePath);
    if (!file.open(QIODevice::WriteOnly)
        || file.write(reinterpret_cast<const char*>(data.constData()), qint64(data.size())) != qint64(data.size())) {
        LOGE() << "failed to write a copy for direct readers: " << path;
    }
}

WebApi* WebApi::instance()
{
    static WebApi a;

    return &a;
}

void WebApi::init(const muse::modularity::ContextPtr& ctx)
{
    m_ctx = ctx;

    auto onProjectChanged = [this]() {
        if (m_currentProject) {
            m_currentProject->saveComplited().disconnect(this);
        }

        m_currentProject = globalContext()->currentProject();

        if (m_currentProject) {
            m_currentProject->saveComplited().onReceive(this, [this](const muse::io::path_t& path, project::SaveMode mode) {
                onProjectSaved(path, mode);
            });
        }

        notifyPageOfProject();
    };

    globalContext()->currentProjectChanged().onNotify(this, onProjectChanged);

    onProjectChanged();
}

void WebApi::deinit()
{
    if (m_currentProject) {
        m_currentProject->saveComplited().disconnect(this);
    }
}

void WebApi::load(const void* source, unsigned int len, const std::string& fileName)
{
    LOGI() << source << ", len: " << len << ", name: " << fileName;
    //! parity overlay: a copy. fromRawData only points at the page's buffer, which the page frees as soon
    //! as this returns, and the in-memory file keeps that pointer: opening the same file again (File >
    //! Open recent after File > Close) read freed memory and failed with "empty document".
    ByteArray data(reinterpret_cast<const uint8_t*>(source), len);

    //! NOTE The real name gives the project its title, and the suffix picks the importer.
    //! parity overlay: a full path is the page's own (a file it keeps a handle for, so that it can
    //! be opened again from File > Open recent, as on the desktop: see site/index.html).
    const io::path_t givenPath(fileName);
    io::path_t tempFilePath = fileName.rfind('/', 0) == 0
                              ? givenPath
                              : io::path_t("/mu/temp").appendingComponent(io::filename(givenPath));

    //! NOTE Remove last previous
    if (!m_lastLoadedPath.empty()) {
        io::File::remove(m_lastLoadedPath);
        QFile::remove(m_lastLoadedPath.toQString());
    }
    m_lastLoadedPath = tempFilePath;

    //! NOTE Write new project
    io::File::writeFile(tempFilePath, data);
    writeForDirectReaders(tempFilePath, data);

    dispatcher()->dispatch("file-open", actions::ActionData::make_arg1(QUrl::fromLocalFile(tempFilePath.toQString())));
}

void WebApi::markProjectUnsaved()
{
    project::INotationProjectPtr current = globalContext()->currentProject();
    if (current) {
        current->markAsUnsaved();
    }
}

bool WebApi::hasUnsavedChanges() const
{
    project::INotationProjectPtr current = globalContext()->currentProject();
    return current && current->needSave().val;
}

bool WebApi::hasOpenProject() const
{
    return globalContext()->currentProject() != nullptr;
}

void WebApi::addSoundFont(const std::string& uri)
{
    soundFontController()->addSoundFont(Uri(uri));
}

void WebApi::startAudioProcessing()
{
    startAudioController()->startAudioProcessing(IApplication::RunMode::GuiApp);
}

void WebApi::exportCurrent(const std::string& suffix, int page)
{
    auto writers = muse::modularity::ioc(m_ctx)->resolve<project::INotationWritersRegister>("appjs");
    project::INotationWriterPtr writer = writers ? writers->writer(suffix) : nullptr;
    project::INotationProjectPtr current = globalContext()->currentProject();
    if (!writer || !current) {
        LOGE() << "cannot export: " << suffix << ", writer: " << (writer != nullptr) << ", project: " << (current != nullptr);
        callJsWithBytes("onExported", nullptr, 0);
        return;
    }

    ByteArray data;
    io::Buffer buffer(&data);
    buffer.open(io::IODevice::WriteOnly);

    project::INotationWriter::Options options {
        { project::INotationWriter::OptionKey::PAGE_NUMBER, Val(page) },
    };
    Ret ret = writer->write(current->masterNotation()->notation(), buffer, options);
    buffer.close();
    if (!ret) {
        LOGE() << "export failed: " << ret.toString();
    }

    callJsWithBytes("onExported", data.constData(), data.size());
}

//! parity overlay: the page's "Open score" button and a dropped file go to the app directly, so the
//! page also needs a way to give the app an action, as a new tab for File > New does.
void WebApi::dispatchAction(const std::string& code)
{
    dispatcher()->dispatch(actions::ActionCode(code));
}

//! parity overlay: the page couldn't reach a recent file any more (the browser lost it, or it is a
//! second entry for the same file), so it leaves Open recent, as a file deleted on the desktop does.
void WebApi::forgetRecentFile(const std::string& path)
{
    recentFilesController()->removeRecentFile(io::path_t(path));
}

//! parity overlay: the app saves under the name it suggests, and the browser's picker lets the user pick
//! another. The desktop's score then has the picked name, in its title and in Open recent; so the page
//! tells the app, which moves the file as ProjectActionsController::moveProject does.
void WebApi::renameSavedFile(const std::string& from, const std::string& to)
{
    project::INotationProjectPtr current = globalContext()->currentProject();
    const io::path_t oldPath(from);
    const io::path_t newPath(to);
    if (!current || current->path() != oldPath || oldPath == newPath) {
        return;
    }

    ByteArray data;
    if (io::File::readFile(oldPath, data)) {
        io::File::writeFile(newPath, data);
        io::File::remove(oldPath);
    }
    current->setPath(newPath);

    project::RecentFile file;
    file.path = newPath;
    recentFilesController()->moveRecentFile(oldPath, file);
}

//! parity overlay: the page shows the open score's name and saves to the file it came from; it must
//! know when the app closes the score (File > Close) or makes a new one (File > New).
void WebApi::notifyPageOfProject()
{
#ifdef Q_OS_WASM
    emscripten::val fn = emscripten::val::module_property("onProjectChanged");
    if (fn.isUndefined() || fn.isNull()) {
        return;
    }
    if (m_currentProject) {
        fn(true, m_currentProject->path().toStdString(), m_currentProject->displayName().toStdString());
    } else {
        fn(false, std::string(), std::string());
    }
#endif
}

void WebApi::onProjectSaved(const muse::io::path_t& path, mu::project::SaveMode mode)
{
    const char* modeName = nullptr;
    switch (mode) {
    case project::SaveMode::Save: modeName = "save";
        break;
    case project::SaveMode::SaveAs: modeName = "save-as";
        break;
    case project::SaveMode::SaveCopy: modeName = "save-copy";
        break;
    case project::SaveMode::SaveSelection: modeName = "save-selection";
        break;
    case project::SaveMode::AutoSave:
    case project::SaveMode::SavePage:
        //! NOTE Written only to the in-memory file system, nothing for the user to keep
        return;
    }

    IF_ASSERT_FAILED(io::File::exists(path)) {
        LOGE() << "file does not exist, path: " << path;
        return;
    }

    ByteArray data;
    Ret ret  = io::File::readFile(path, data);
    if (!ret) {
        LOGE() << "failed read file, path: " << path;
        return;
    }

#ifdef Q_OS_WASM
    emscripten::val jsArray = emscripten::val::global("Uint8Array").new_(
        emscripten::typed_memory_view(data.size(), data.constData())
        );
    emscripten::val::module_property("onProjectSaved")(jsArray, path.toStdString(), std::string(modeName));
#else
    UNUSED(modeName);
#endif
}
