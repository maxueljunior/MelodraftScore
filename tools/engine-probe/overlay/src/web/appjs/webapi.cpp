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
#include <QTimer>

#include "global/io/file.h"
#include "global/io/dir.h"
#include "global/io/fileinfo.h"
#include "global/io/buffer.h"
#include "global/async/async.h"
#include "global/translation.h"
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

//! parity overlay (item 2g of docs/PARIDADE.md): an uncompressed score folder (.mscx) is the folder of its main file,
//! with the same files as a .mscz (META-INF/container.xml, score_style.mss, Excerpts/…, Pictures/…, Thumbnails/…); the
//! page writes them into the folder the user picked. Each one, with its path in the folder: [{ name, data }].
static emscripten::val folderFilesForPage(const io::path_t& folder)
{
    emscripten::val files = emscripten::val::array();
    RetVal<io::paths_t> paths = io::Dir::scanFiles(folder, {}, io::ScanMode::FilesInCurrentDirAndSubdirs);
    if (!paths.ret) {
        LOGE() << "failed to list the score folder: " << folder << ", " << paths.ret.toString();
        return files;
    }

    const std::string root = folder.toStdString() + "/";
    for (const io::path_t& path : paths.val) {
        ByteArray data;
        if (!io::File::readFile(path, data)) {
            LOGE() << "failed to read: " << path;
            continue;
        }
        emscripten::val file = emscripten::val::object();
        file.set("name", path.toStdString().substr(root.size()));
        //! NOTE A copy (new Uint8Array of a view): the view points at memory freed when data goes
        file.set("data", emscripten::val::global("Uint8Array").new_(emscripten::typed_memory_view(data.size(), data.constData())));
        files.call<void>("push", file);
    }
    return files;
}

#else

static void callJsWithBytes(const char*, const uint8_t*, size_t)
{
    NOT_SUPPORTED;
}

#endif

//! parity overlay (item 2g): the main file of an uncompressed score folder
static bool isScoreFolderPath(const io::path_t& path)
{
    return io::suffix(path) == "mscx";
}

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
                //! parity overlay (item 2e3): an autosave was written, or a save made the app remove it
                if (mode == project::SaveMode::AutoSave) {
                    m_autoSaveChanged = true;
                }
                scheduleAutoSaveSync();
            });

            //! parity overlay (item 2e3): when ProjectAutoSaver looks at its file again (ProjectAutoSaver::init)
            m_currentProject->pathChanged().onNotify(this, [this]() {
                scheduleAutoSaveSync();
            });

            m_currentProject->needSave().notification.onNotify(this, [this]() {
                scheduleAutoSaveSync();
            });
        }

        notifyPageOfProject();
        scheduleAutoSaveSync();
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

//! parity overlay (item 2e3 of docs/PARIDADE.md): autosave.
//!
//! The desktop's ProjectAutoSaver writes the open score every few minutes (Preferences > Save & publish)
//! next to its file, as "<file>.autosave", or, for a score that has no file yet, as "new_project.mscz" in
//! the app's data folder. It removes that file when the score is saved or closed. If the app ends any other
//! way the file is still there at the next start, and the app asks "The previous session quit unexpectedly.
//! Do you want to restore the session?" (StartupScenario::restoreLastSession).
//!
//! On the web the same ProjectAutoSaver runs and writes the same file, but into the app's in-memory file
//! system, which is gone with the page. So the page keeps a copy (distr/keptautosave.js, in IndexedDB): it is
//! given the file each time the app writes it and told when the app removed it, and at the next visit it
//! gives the file back and the app asks the same question.
//!
//! The app's own file is what is mirrored, whatever made the app write or remove it: after each event that
//! makes ProjectAutoSaver look at it (and after it has looked: the call is queued), the file is looked for.
void WebApi::scheduleAutoSaveSync()
{
    if (m_autoSaveSyncScheduled) {
        return;
    }
    m_autoSaveSyncScheduled = true;
    async::Async::call(this, [this]() {
        m_autoSaveSyncScheduled = false;
        syncAutoSaveWithPage();
    });
}

void WebApi::syncAutoSaveWithPage()
{
#ifdef Q_OS_WASM
    emscripten::val fn = emscripten::val::module_property("onAutoSaveChanged");
    if (fn.isUndefined() || fn.isNull()) {
        return;
    }

    io::path_t autoSavePath;
    io::path_t projectPath;
    project::INotationProjectPtr current = globalContext()->currentProject();
    if (current) {
        //! NOTE As ProjectAutoSaver::onTrySave: a score with no file yet is written to the temporary path itself
        const bool isNew = current->isNewlyCreated();
        projectPath = isNew ? projectConfiguration()->newProjectTemporaryPath() : current->path();
        const io::path_t candidate = isNew ? projectPath : projectAutoSaver()->projectAutoSavePath(projectPath);
        if (io::File::exists(candidate)) {
            //! Item 2g: the autosave of a score saved as an uncompressed folder is a folder too ("<folder>.autosave"),
            //! which the page doesn't keep (it keeps one file)
            if (io::FileInfo(candidate).entryType() == io::EntryType::Dir) {
                LOGI() << "[autosave] a folder, not kept by the page: " << candidate;
            } else {
                autoSavePath = candidate;
            }
        }
    }

    if (autoSavePath.empty()) {
        if (!m_keptAutoSavePath.empty()) {
            LOGI() << "[autosave] removed by the app, the page lets its copy go: " << m_keptAutoSavePath;
            fn(emscripten::val::null(), m_keptAutoSavePath.toStdString(), std::string(), std::string());
            m_keptAutoSavePath = io::path_t();
        }
        m_autoSaveChanged = false;
        return;
    }

    if (autoSavePath == m_keptAutoSavePath && !m_autoSaveChanged) {
        return;
    }

    ByteArray data;
    Ret ret = io::File::readFile(autoSavePath, data);
    if (!ret) {
        LOGE() << "[autosave] failed to read: " << autoSavePath;
        return;
    }

    LOGI() << "[autosave] " << data.size() << " bytes to the page: " << autoSavePath;
    emscripten::val jsArray = emscripten::val::global("Uint8Array").new_(
        emscripten::typed_memory_view(data.size(), data.constData())
        );
    fn(jsArray, autoSavePath.toStdString(), projectPath.toStdString(), current->displayName().toStdString());

    m_keptAutoSavePath = autoSavePath;
    m_autoSaveChanged = false;
#endif
}

//! The desktop's autosave waits for its timer, and what was done since the last one is lost if the app is
//! killed. A page is ended far more often than a desktop app: a phone or a tablet ends a page in the
//! background to get its memory back, without telling it. So the page asks for an autosave when it is
//! hidden or about to be left, and the app does what ProjectAutoSaver::onTrySave does when its timer fires.
void WebApi::autoSaveNow()
{
    project::INotationProjectPtr current = globalContext()->currentProject();
    if (!current || !projectConfiguration()->isAutoSaveEnabled() || !current->needAutoSave() || !current->canSave()) {
        return;
    }

    const bool isNew = current->isNewlyCreated();
    const io::path_t projectPath = isNew ? projectConfiguration()->newProjectTemporaryPath() : current->path();
    const io::path_t savePath = isNew ? projectPath : projectAutoSaver()->projectAutoSavePath(projectPath);

    Ret ret = current->save(savePath, project::SaveMode::AutoSave);
    if (!ret) {
        LOGE() << "[autosave] failed to save project, err: " << ret.toString();
        return;
    }

    current->setNeedAutoSave(false);
    LOGI() << "[autosave] saved as the page is hidden or left";

    //! NOTE At once, not queued: the page may be gone before a queued call runs
    m_autoSaveChanged = true;
    syncAutoSaveWithPage();
}

//! The file kept from a visit that ended without the score being saved or closed, put back where the app
//! wrote it; then the score is opened from its own path, as SessionsManager::restore does, and
//! ProjectActionsController::loadProject reads the autosave in its place.
void WebApi::restoreAutoSave(const void* source, unsigned int len, const std::string& autoSavePath, const std::string& projectPath)
{
    LOGI() << "[autosave] restore: " << autoSavePath << ", len: " << len << ", project: " << projectPath;
    ByteArray data(reinterpret_cast<const uint8_t*>(source), len);

    const io::path_t filePath(autoSavePath);
    io::File::writeFile(filePath, data);
    writeForDirectReaders(filePath, data);

    m_keptAutoSavePath = filePath;
    m_autoSaveChanged = false;

    dispatcher()->dispatch("file-open", actions::ActionData::make_arg1(QUrl::fromLocalFile(QString::fromStdString(projectPath))));
}

//! The question of StartupScenario::restoreLastSession, with its texts. The page asks for it when it has
//! an autosave from a visit that is over, and does what the answer says (Module.onRestoreSessionAnswer).
//!
//! The desktop asks once its startup page is open (StartupScenario::onStartupPageOpened), and so must this:
//! a page that opens after a dialog takes the dialog's place in InteractiveProvider's stack (the page is
//! always its first entry), and the dialog's answer is then lost. The app's start opens the page a moment
//! after the page of the browser hears that the app is loaded, so the question waits for it.
void WebApi::askToRestoreSession(int waited)
{
    static const muse::Uri NOTATION_PAGE_URI("musescore://notation");
    if (waited < 100 && !interactive()->isOpened(NOTATION_PAGE_URI).val) {
        QTimer::singleShot(100, [this, waited]() { askToRestoreSession(waited + 1); });
        return;
    }
    LOGI() << "[autosave] asking whether to restore the session, after " << waited * 100 << " ms";

    interactive()->question(muse::trc("appshell", "The previous session quit unexpectedly."),
                            muse::trc("appshell", "Do you want to restore the session?"),
                            { IInteractive::Button::No, IInteractive::Button::Yes })
    .onResolve(this, [](const IInteractive::Result& res) {
        const bool yes = res.isButton(IInteractive::Button::Yes);
        LOGI() << "[autosave] restore the session: " << (yes ? "yes" : "no");
#ifdef Q_OS_WASM
        emscripten::val fn = emscripten::val::module_property("onRestoreSessionAnswer");
        if (!fn.isUndefined() && !fn.isNull()) {
            fn(yes);
        }
#endif
    });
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
        //! parity overlay (item 2e3): kept by the page between visits, see syncAutoSaveWithPage
        return;
    case project::SaveMode::SavePage:
        //! NOTE Written only to the in-memory file system, nothing for the user to keep
        return;
    }

    //! parity overlay (item 2g): saveScoreFolder gives the page the folder it saved, itself
    if (m_savingScoreFolder) {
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
    //! parity overlay (item 2g): a score saved as an uncompressed folder (File > Save of a score opened from one) is
    //! its main file and the others of its folder, all of which the page writes
    emscripten::val folderFiles = isScoreFolderPath(path) ? folderFilesForPage(io::absoluteDirpath(path)) : emscripten::val::undefined();
    emscripten::val::module_property("onProjectSaved")(jsArray, path.toStdString(), std::string(modeName), folderFiles);
#else
    UNUSED(modeName);
#endif
}

//! parity overlay (item 2g of docs/PARIDADE.md): uncompressed score folders (.mscx).
//!
//! The desktop opens the main file of such a folder and reads the others next to it (MscReader's DirReader); the page
//! asks the browser for the folder, and writes its files where the app will look for them, before the app opens the
//! main one (site/index.html, distr/scorefolders.js).
void WebApi::writeAppFile(const void* source, unsigned int len, const std::string& path)
{
    ByteArray data(reinterpret_cast<const uint8_t*>(source), len);
    Ret ret = io::File::writeFile(io::path_t(path), data);
    if (!ret) {
        LOGE() << "failed to write: " << path << ", " << ret.toString();
    }
}

//! What the app has of a folder, gone before the page writes it again (Open recent of a folder that changed)
void WebApi::removeAppFolder(const std::string& path)
{
    io::Dir(io::path_t(path)).removeRecursively();
}

//! The desktop's Save dialog offers "Uncompressed MuseScore folder (experimental)", and the app then saves into a folder
//! of the name typed (OpenSaveProjectScenario::askLocalPath, NotationProject::doSave). On the web the app saves first,
//! under the name it suggests, and then the browser's save picker asks where (onProjectSaved). When the user picks the
//! folder type there, the page asks for the folder and calls this: the app saves the score again, as the desktop would
//! have, into "<folder>/<name>.mscx" (Save as: the score is the folder's from now on; a copy or a selection: not), and the
//! page is given the folder's files (Module.onScoreFolderSaved) to write. The file saved first goes, from the app's
//! memory and from Open recent.
void WebApi::saveScoreFolder(const std::string& from, const std::string& to, const std::string& mode)
{
    project::INotationProjectPtr current = globalContext()->currentProject();
    const io::path_t fromPath(from);
    const io::path_t toPath(to);
    const project::SaveMode saveMode = mode == "save-copy" ? project::SaveMode::SaveCopy
                                       : mode == "save-selection" ? project::SaveMode::SaveSelection
                                       : project::SaveMode::SaveAs;

    Ret ret = make_ret(Ret::Code::UnknownError);
    if (current && isScoreFolderPath(toPath)) {
        m_savingScoreFolder = true;
        ret = current->save(toPath, saveMode);
        m_savingScoreFolder = false;
    }
    LOGI() << "[score folder] " << mode << " to " << to << ": " << (ret ? "saved" : ret.toString());

#ifdef Q_OS_WASM
    const io::path_t folder = io::absoluteDirpath(toPath);
    emscripten::val files = ret ? folderFilesForPage(folder) : emscripten::val::null();
#endif

    if (ret) {
        if (!from.empty() && fromPath != toPath) {
            io::File::remove(fromPath);
        }
        if (saveMode == project::SaveMode::SaveAs) {
            project::RecentFile file;
            file.path = toPath;
            recentFilesController()->moveRecentFile(fromPath, file);
        } else {
            //! A copy, or a selection: the score stays where it was, and nothing of the folder stays in the app
            io::Dir(io::absoluteDirpath(toPath)).removeRecursively();
        }
    }

#ifdef Q_OS_WASM
    emscripten::val fn = emscripten::val::module_property("onScoreFolderSaved");
    if (!fn.isUndefined() && !fn.isNull()) {
        fn(files, to);
    }
#endif
}
