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
#include "webinteractive.h"

#ifdef Q_OS_WASM
#include <emscripten/bind.h>
#endif

#include <QDateTime>
#include <QDir>
#include <QFile>
#include <QFileInfo>

#include "global/io/dir.h"
#include "global/io/file.h"

#include "log.h"

using namespace muse;

struct FileOpenData {
    std::string lastOpenedFileName;
    std::function<void(const std::string&, const ByteArray&)> callback;
};

static FileOpenData g_fileOpenData;

//! NOTE muse::io::File writes to the app's in-memory file system (MemFileSystem) on the web, but the
//! MIDI, BB, Overture, Bagpipe Music Writer, Capella and MEI importers open the file with QFile or fopen,
//! which see only Emscripten's file system. So an opened file goes to both (as in WebApi::load).
static void writeForDirectReaders(const std::string& path, const ByteArray& data)
{
    const QString filePath = QString::fromStdString(path);
    QDir().mkpath(QFileInfo(filePath).absolutePath());
    QFile file(filePath);
    if (!file.open(QIODevice::WriteOnly)
        || file.write(reinterpret_cast<const char*>(data.constData()), qint64(data.size())) != qint64(data.size())) {
        LOGE() << "failed to write a copy for direct readers: " << path;
    }
}

#ifdef Q_OS_WASM
//! parity overlay (item 2e2b2): File > Open asks for a score (ProjectActionsController::selectScoreOpeningFile, the
//! only caller on the desktop until then); any other file (an image for the page or the background in Preferences >
//! Appearance, through FilePicker) is picked and kept by the page by its own rules (distr/keptpicks.js), and must not
//! remove the score opened before, nor be removed by the next File > Open.
//! Item 2e2c: Preferences > General > "Start with score" asks for a score through FilePicker too, with its own filter
//! ("MuseScore file (*.mscz)", "All (*)"); File > Open's is told apart by the other formats it offers (MusicXML).
static bool isScoreFilter(const std::vector<std::string>& filter)
{
    bool mscz = false;
    bool mxl = false;
    for (const std::string& f : filter) {
        mscz = mscz || f.find("*.mscz") != std::string::npos;
        mxl = mxl || f.find("*.mxl") != std::string::npos;
    }
    return mscz && mxl;
}

static void openFileDialog(const emscripten::val& callback, const std::vector<std::string>& filter, const io::path_t& dir)
{
    //! parity overlay (item 2e2b2): the page is given the filter ("Images (*.jpg *.png)", "All (*)"), for its picker
    emscripten::val filters = emscripten::val::array();
    for (const std::string& f : filter) {
        filters.call<void>("push", emscripten::val(f));
    }
    //! Item 2e5b2: and the dialog's folder, where the desktop's dialog starts (File > Open: the folder of the last score
    //! opened, else the Scores folder of Preferences > Folders; Format > Load style: the Styles folder). When it is a
    //! folder of the computer the page keeps (distr/computerfolders.js), the browser's picker starts there.
    emscripten::val::module_property("openFileDialog")(callback, filters, emscripten::val(dir.toStdString()));
}

static bool isUint8Array(const emscripten::val& v)
{
    return v.instanceof(emscripten::val::global("Uint8Array"));
}

static void onFileSelected(emscripten::val fileName, emscripten::val fileData)
{
    IF_ASSERT_FAILED(g_fileOpenData.callback) {
        return;
    }

    IF_ASSERT_FAILED(fileName.isString()) {
        return;
    }

    IF_ASSERT_FAILED(isUint8Array(fileData)) {
        return;
    }

    std::string fn = fileName.as<std::string>();
    LOGDA() << "fileName: " << fn;

    size_t length = fileData["length"].as<size_t>();
    ByteArray data(length);

    emscripten::val memoryView = emscripten::val(emscripten::typed_memory_view(
                                                     data.size(),
                                                     data.data()
                                                     ));
    memoryView.call<void>("set", fileData);

    LOGDA() << "length: " << length;

    g_fileOpenData.callback(fn, data);
}

EMSCRIPTEN_BINDINGS(WebInteractive) {
    function("onFileSelected", &onFileSelected);
}
#endif

WebInteractive::WebInteractive(std::shared_ptr<muse::IInteractive> origin)
    : m_origin(origin)
{
}

IInteractive::ButtonData WebInteractive::buttonData(Button b) const
{
    return m_origin->buttonData(b);
}

IInteractive::Result WebInteractive::questionSync(const std::string& contentTitle, const Text& text,
                                                  const ButtonDatas& buttons, int defBtn,
                                                  const Options& options, const std::string& dialogTitle)
{
    return m_origin->questionSync(contentTitle, text, buttons, defBtn, options, dialogTitle);
}

async::Promise<IInteractive::Result> WebInteractive::question(const std::string& contentTitle, const Text& text,
                                                              const ButtonDatas& buttons, int defBtn,
                                                              const Options& options, const std::string& dialogTitle)
{
    return m_origin->question(contentTitle, text, buttons, defBtn, options, dialogTitle);
}

IInteractive::Result WebInteractive::infoSync(const std::string& contentTitle, const Text& text,
                                              const ButtonDatas& buttons, int defBtn,
                                              const Options& options, const std::string& dialogTitle)
{
    return m_origin->infoSync(contentTitle, text, buttons, defBtn, options, dialogTitle);
}

async::Promise<IInteractive::Result> WebInteractive::info(const std::string& contentTitle, const Text& text,
                                                          const ButtonDatas& buttons, int defBtn,
                                                          const Options& options, const std::string& dialogTitle)
{
    return m_origin->info(contentTitle, text, buttons, defBtn, options, dialogTitle);
}

IInteractive::Result WebInteractive::warningSync(const std::string& contentTitle, const Text& text,
                                                 const ButtonDatas& buttons, int defBtn,
                                                 const Options& options, const std::string& dialogTitle)
{
    return m_origin->warningSync(contentTitle, text, buttons, defBtn, options, dialogTitle);
}

async::Promise<IInteractive::Result> WebInteractive::warning(const std::string& contentTitle, const Text& text,
                                                             const ButtonDatas& buttons, int defBtn,
                                                             const Options& options, const std::string& dialogTitle)
{
    return m_origin->warning(contentTitle, text, buttons, defBtn, options, dialogTitle);
}

IInteractive::Result WebInteractive::errorSync(const std::string& contentTitle, const Text& text,
                                               const ButtonDatas& buttons, int defBtn,
                                               const Options& options, const std::string& dialogTitle)
{
    return m_origin->errorSync(contentTitle, text, buttons, defBtn, options, dialogTitle);
}

async::Promise<IInteractive::Result> WebInteractive::error(const std::string& contentTitle, const Text& text,
                                                           const ButtonDatas& buttons, int defBtn,
                                                           const Options& options, const std::string& dialogTitle)
{
    return m_origin->error(contentTitle, text, buttons, defBtn, options, dialogTitle);
}

void WebInteractive::showProgress(const std::string& title, Progress progress)
{
    m_origin->showProgress(title, progress);
}

async::Promise<io::path_t> WebInteractive::selectOpeningFile(const std::string& title, const io::path_t& dir,
                                                             const std::vector<std::string>& filter)
{
#ifdef Q_OS_WASM
    return async::make_promise<io::path_t>([title, dir, filter](auto resolve, auto reject) {
        IF_ASSERT_FAILED(!g_fileOpenData.callback) {
            LOGE() << "Opening file already open";
            return reject((int)Ret::Code::InternalError, "Opening file already open");
        }

        const bool forScore = isScoreFilter(filter);

        if (forScore && !g_fileOpenData.lastOpenedFileName.empty()) {
            io::File::remove(g_fileOpenData.lastOpenedFileName);
            QFile::remove(QString::fromStdString(g_fileOpenData.lastOpenedFileName));
            g_fileOpenData.lastOpenedFileName.clear();
        }

        g_fileOpenData.callback = [resolve, reject, forScore](const std::string& fileName, const ByteArray& data) {
            if (fileName.empty()) {
                g_fileOpenData.callback = nullptr;
                (void)reject((int)Ret::Code::Cancel, "Cancel");
                return;
            }

            //! parity overlay: a full path is the page's own, for a file it keeps a handle for (Open recent)
            std::string fullFN = fileName.rfind('/', 0) == 0 ? fileName : "/interactive/" + fileName;

            if (forScore) {
                g_fileOpenData.lastOpenedFileName = fullFN;
            }

            //! NOTE Write to mem FS
            io::File::writeFile(fullFN, data);
            writeForDirectReaders(fullFN, data);
            LOGDA() << "writeFile: " << fullFN << ", size: " << data.size();

            (void)resolve(fullFN);
            g_fileOpenData.callback = nullptr;
        };

        openFileDialog(emscripten::val::module_property("onFileSelected"), filter, dir);

        return async::Promise<io::path_t>::Result::unchecked();
    }, async::PromiseType::AsyncByBody);
#else
    return m_origin->selectOpeningFile(title, dir, filter);
#endif
}

io::path_t WebInteractive::selectOpeningFileSync(const std::string& title, const io::path_t& dir, const std::vector<std::string>& filter,
                                                 const int options)
{
#ifdef Q_OS_WASM
    UNUSED(title);
    UNUSED(dir);
    UNUSED(filter);
    UNUSED(options);
    NOT_SUPPORTED;
    return io::path_t();
#else
    return m_origin->selectOpeningFileSync(title, dir, filter, options);
#endif
}

io::paths_t WebInteractive::selectOpeningFilesSync(const std::string& title, const io::path_t& dir, const std::vector<std::string>& filter,
                                                   const int options)
{
#ifdef Q_OS_WASM
    UNUSED(title);
    UNUSED(dir);
    UNUSED(filter);
    UNUSED(options);
    NOT_SUPPORTED;
    return io::paths_t();
#else
    return m_origin->selectOpeningFilesSync(title, dir, filter, options);
#endif
}

io::path_t WebInteractive::selectSavingFileSync(const std::string& title, const io::path_t& dir, const std::vector<std::string>& filter,
                                                bool confirmOverwrite)
{
#ifdef Q_OS_WASM
    // A browser can only pick the destination asynchronously, so save into the in-memory file system
    // under the suggested name. The page then asks where to put the bytes (see WebApi::onProjectSaved).
    UNUSED(title);
    UNUSED(filter);
    UNUSED(confirmOverwrite);
    //! parity overlay: each place gets its own folder, so that two files of the same name saved to
    //! different places stay two entries in File > Open recent, as on the desktop.
    const io::path_t saveDir = io::path_t("/interactive/save").appendingComponent(
        QString::number(QDateTime::currentMSecsSinceEpoch(), 36));
    io::Dir::mkpath(saveDir);
    const io::path_t savePath = saveDir.appendingComponent(io::filename(dir));
    //! parity overlay (item 2e5b2 of docs/PARIDADE.md): dir is where the desktop's save dialog would start, with the
    //! name it suggests (ProjectConfiguration::defaultSavingFilePath: a new score's first save and its Export start in
    //! the Scores folder of Preferences > Folders; a score from a file, next to it). The page is told, for the save
    //! made to savePath: when that folder is one of the computer it keeps, its save picker starts there.
    emscripten::val note = emscripten::val::module_property("noteSavingDir");
    if (!note.isUndefined() && !note.isNull()) {
        note(emscripten::val(savePath.toStdString()), emscripten::val(io::dirpath(dir).toStdString()));
    }
    return savePath;
#else
    return m_origin->selectSavingFileSync(title, dir, filter, confirmOverwrite);
#endif
}

io::path_t WebInteractive::selectDirectory(const std::string& title, const io::path_t& dir)
{
#ifdef Q_OS_WASM
    UNUSED(title);
    UNUSED(dir);
    NOT_SUPPORTED;
    return io::path_t();
#else
    return m_origin->selectDirectory(title, dir);
#endif
}

io::paths_t WebInteractive::selectMultipleDirectories(const std::string& title, const io::path_t& dir,
                                                      const io::paths_t& selectedDirectories)
{
#ifdef Q_OS_WASM
    UNUSED(title);
    UNUSED(dir);
    UNUSED(selectedDirectories);
    NOT_SUPPORTED;
    return io::paths_t();
#else
    return m_origin->selectMultipleDirectories(title, dir, selectedDirectories);
#endif
}

muse::async::Promise<muse::Color> WebInteractive::selectColor(const muse::Color& color, const std::string& title, bool allowAlpha)
{
    return m_origin->selectColor(color, title, allowAlpha);
}

bool WebInteractive::isSelectColorOpened() const
{
    return m_origin->isSelectColorOpened();
}

RetVal<Val> WebInteractive::openSync(const UriQuery& uri)
{
    return m_origin->openSync(uri);
}

async::Promise<Val> WebInteractive::open(const UriQuery& uri)
{
    return m_origin->open(uri);
}

RetVal<bool> WebInteractive::isOpened(const UriQuery& uri) const
{
    return m_origin->isOpened(uri);
}

RetVal<bool> WebInteractive::isOpened(const Uri& uri) const
{
    return m_origin->isOpened(uri);
}

async::Channel<Uri> WebInteractive::opened() const
{
    return m_origin->opened();
}

void WebInteractive::raise(const UriQuery& uri)
{
    m_origin->raise(uri);
}

async::Promise<Ret> WebInteractive::close(const UriQuery& uri)
{
    return m_origin->close(uri);
}

async::Promise<Ret> WebInteractive::close(const Uri& uri)
{
    return m_origin->close(uri);
}

Ret WebInteractive::closeSync(const UriQuery& uri)
{
    return m_origin->closeSync(uri);
}

Ret WebInteractive::closeAllDialogsSync()
{
    return m_origin->closeAllDialogsSync();
}

ValCh<Uri> WebInteractive::currentUri() const
{
    return m_origin->currentUri();
}

RetVal<bool> WebInteractive::isCurrentUriDialog() const
{
    return m_origin->isCurrentUriDialog();
}

std::vector<Uri> WebInteractive::stack() const
{
    return m_origin->stack();
}

Ret WebInteractive::openUrl(const std::string& url) const
{
    return openUrl(QUrl(QString::fromStdString(url)));
}

Ret WebInteractive::openUrl(const QUrl& url) const
{
    return m_origin->openUrl(url);
}

Ret WebInteractive::isAppExists(const std::string& appIdentifier) const
{
    return m_origin->isAppExists(appIdentifier);
}

Ret WebInteractive::canOpenApp(const UriQuery& uri) const
{
    return m_origin->canOpenApp(uri);
}

async::Promise<Ret> WebInteractive::openApp(const UriQuery& uri) const
{
    return m_origin->openApp(uri);
}

Ret WebInteractive::revealInFileBrowser(const io::path_t& filePath) const
{
    return m_origin->revealInFileBrowser(filePath);
}
