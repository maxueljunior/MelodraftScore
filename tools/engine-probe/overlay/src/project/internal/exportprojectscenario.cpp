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
#include "exportprojectscenario.h"

#include "project/types/filecategory.h"

#include "global/io/fileinfo.h"
#include "global/io/filestream.h"

#include "translation.h"
#include "defer.h"
#include "log.h"

#ifdef Q_OS_WASM
#include <QTimer>

#include <emscripten/bind.h>
#include <emscripten/val.h>

#include "global/io/file.h"

#include "webexport.h"
#endif

using namespace muse;
using namespace muse::io;
using namespace mu::project;
using namespace mu::notation;

#ifdef Q_OS_WASM
//! parity overlay: File > Export on the web (see webexport.h). The app writes the export into its
//! in-memory file system, under the folder WebInteractive::selectSavingFileSync makes for each save,
//! and the page writes the files where the user picked.
static const std::string WEB_SAVE_DIR = "/interactive/save/";

static std::function<void(const std::string&)> s_onExportLocationPicked;
static std::vector<muse::io::path_t> s_writtenForPage;
static std::shared_ptr<muse::IInteractive> s_interactiveForPage;
static std::shared_ptr<void> s_audioRun; // the audio export under way (exportAudioOnWeb)

static void onExportLocationPicked(std::string pickedName)
{
    auto onPicked = std::move(s_onExportLocationPicked);
    s_onExportLocationPicked = nullptr;
    if (onPicked) {
        onPicked(pickedName);
    }
}

//! The desktop asks this for each file of an export that would replace one (shouldReplaceFile). Here
//! the page asks, once the files are written, for each one already in the folder the user picked; the
//! answer is 1 Replace, 2 Replace all, 3 Skip or 4 Skip all, as the desktop's buttons.
static void askExportFileReplace(std::string fileName, emscripten::val answer)
{
    constexpr int Replace = static_cast<int>(IInteractive::Button::CustomButton) + 1;
    constexpr int ReplaceAll = static_cast<int>(IInteractive::Button::CustomButton) + 2;
    constexpr int Skip = static_cast<int>(IInteractive::Button::CustomButton) + 3;
    constexpr int SkipAll = static_cast<int>(IInteractive::Button::CustomButton) + 4;

    if (!s_interactiveForPage) {
        answer(emscripten::val(3));
        return;
    }

    s_interactiveForPage->question(
        muse::trc("project/export", "File already exists"),
        muse::qtrc("project/export", "A file already exists with the filename %1. Do you want to replace it?")
        .arg(QString::fromStdString(fileName)).toStdString(), {
        IInteractive::ButtonData(Replace, muse::trc("project/export", "Replace")),
        IInteractive::ButtonData(ReplaceAll, muse::trc("project/export", "Replace all")),
        IInteractive::ButtonData(Skip, muse::trc("project/export", "Skip")),
        IInteractive::ButtonData(SkipAll, muse::trc("project/export", "Skip all"))
    })
    .onResolve(nullptr, [answer](const IInteractive::Result& result) {
        int code = 3;
        switch (result.button()) {
        case Replace: code = 1;
            break;
        case ReplaceAll: code = 2;
            break;
        case SkipAll: code = 4;
            break;
        default: code = 3;
            break;
        }
        answer(emscripten::val(code));
    })
    .onReject(nullptr, [answer](int, const std::string&) {
        answer(emscripten::val(3));
    });
}

EMSCRIPTEN_BINDINGS(ParityWebExport) {
    emscripten::function("onExportLocationPicked", &onExportLocationPicked);
    emscripten::function("askExportFileReplace", &askExportFileReplace);
}

void mu::project::web::pickExportLocation(const std::string& suggestedName, const std::string& typeName,
                                          const std::vector<std::string>& suffixes, bool oneFile,
                                          std::function<void(const std::string& pickedName)> onPicked)
{
    emscripten::val pick = emscripten::val::module_property("pickExportLocation");
    if (pick.isUndefined() || pick.isNull()) {
        LOGE() << "the page can't pick a place for an export";
        onPicked(std::string());
        return;
    }

    emscripten::val jsSuffixes = emscripten::val::array();
    for (const std::string& suffix : suffixes) {
        jsSuffixes.call<void>("push", emscripten::val(suffix));
    }

    emscripten::val request = emscripten::val::object();
    request.set("suggestedName", emscripten::val(suggestedName));
    request.set("typeName", emscripten::val(typeName));
    request.set("suffixes", jsSuffixes);
    request.set("oneFile", emscripten::val(oneFile));

    s_onExportLocationPicked = std::move(onPicked);
    pick(request);
}

//! Hands the written files to the page, which writes them where the user picked, and forgets them here.
static void giveExportToPage(const std::shared_ptr<muse::IInteractive>& interactive)
{
    s_interactiveForPage = interactive;

    emscripten::val files = emscripten::val::array();
    for (const muse::io::path_t& path : s_writtenForPage) {
        ByteArray data;
        if (!io::File::readFile(path, data)) {
            LOGE() << "can't read the exported file " << path;
            continue;
        }

        emscripten::val view(emscripten::typed_memory_view(data.size(), data.constData()));
        emscripten::val file = emscripten::val::object();
        file.set("name", emscripten::val(io::filename(path).toStdString()));
        file.set("data", view.call<emscripten::val>("slice")); // a copy: the app's memory may move
        files.call<void>("push", file);

        io::File::remove(path);
    }
    s_writtenForPage.clear();

    emscripten::val write = emscripten::val::module_property("writeExportedFiles");
    if (write.isUndefined() || write.isNull()) {
        LOGE() << "the page can't write an export";
        return;
    }
    write(files);
}

static void forgetExportForPage()
{
    for (const muse::io::path_t& path : s_writtenForPage) {
        io::File::remove(path);
    }
    s_writtenForPage.clear();
}

#endif

std::vector<INotationWriter::UnitType> ExportProjectScenario::supportedUnitTypes(const ExportType& exportType) const
{
    IF_ASSERT_FAILED(!exportType.suffixes.isEmpty()) {
        return {};
    }

    if (auto writer = writers()->writer(exportType.suffixes.front().toStdString())) {
        return writer->supportedUnitTypes();
    }

    return {};
}

RetVal<muse::io::path_t> ExportProjectScenario::askExportPath(const INotationPtrList& notations, const ExportType& exportType,
                                                              INotationWriter::UnitType unitType, muse::io::path_t defaultPath) const
{
    INotationProjectPtr project = context()->currentProject();

    std::string filenameAddition;

    // If only one file will be created, the filename will be exactly what the user
    // types in the save dialog and therefore we can put the file dialog in charge of
    // asking the user whether an existing file should be overridden. Otherwise, we
    // will take care of that ourselves.
    bool isCreatingOnlyOneFile = guessIsCreatingOnlyOneFile(notations, unitType);
    bool isExportingOnlyOneScore = notations.size() == 1;

    if (unitType == INotationWriter::UnitType::MULTI_PART && !isExportingOnlyOneScore) {
        bool containsMaster = std::find_if(notations.cbegin(), notations.cend(), [this](INotationPtr notation) {
            return isMainNotation(notation);
        }) != notations.cend();

        if (containsMaster) {
            //: Used in export filename suggestion. Please use only characters that are valid for filenames.
            filenameAddition = "-" + muse::trc("project/export", "Score_and_Parts");
        } else {
            //: Used in export filename suggestion. Please use only characters that are valid for filenames.
            filenameAddition = "-" + muse::trc("project/export", "Parts");
        }
    } else if (isExportingOnlyOneScore) {
        if (!isMainNotation(notations.front())) {
            filenameAddition = "-" + io::escapeFileName(notations.front()->name()).toStdString();
        }

        if (unitType == INotationWriter::UnitType::PER_PAGE && isCreatingOnlyOneFile) {
            // So there is only one page
            filenameAddition += "-1";
        }
    }

    if (defaultPath == "") {
        defaultPath = configuration()->defaultSavingFilePath(project, filenameAddition, exportType.suffixes.front().toStdString());
    }

    RetVal<muse::io::path_t> exportPath;
    exportPath.val = interactive()->selectSavingFileSync(muse::trc("project/export", "Export"), defaultPath,
                                                         exportType.filter(), isCreatingOnlyOneFile);
    exportPath.ret = !exportPath.val.empty();

    return exportPath;
}

bool ExportProjectScenario::exportScores(notation::INotationPtrList notations, const muse::io::path_t destinationPath,
                                         INotationWriter::UnitType unitType, bool openDestinationFolderOnExport) const
{
    std::string suffix = io::suffix(destinationPath);
    INotationWriterPtr writer = writers()->writer(suffix);

    if (!writer) {
        return false;
    }

    IF_ASSERT_FAILED(writer->supportsUnitType(unitType)) {
        return false;
    }

    // Make sure we do this in the same as we did it in `askExportPath`, so before initializing notations
    bool isCreatingOnlyOneFile = guessIsCreatingOnlyOneFile(notations, unitType);
    bool isExportingOnlyOneScore = notations.size() == 1;

    // The user might have selected not-yet-inited excerpts
    ExcerptNotationList excerptsToInit;
    ExcerptNotationList potentialExcerpts = masterNotation()->potentialExcerpts();

    for (const INotationPtr& notation : notations) {
        auto it = std::find_if(potentialExcerpts.cbegin(), potentialExcerpts.cend(), [notation](const IExcerptNotationPtr& excerpt) {
            return excerpt->notation() == notation;
        });

        if (it != potentialExcerpts.cend()) {
            excerptsToInit.push_back(*it);
        }
    }

    masterNotation()->initExcerpts(excerptsToInit);

    // Scores that are closed may have never been laid out, so we lay them out now
    for (const INotationPtr& notation : notations) {
        mu::engraving::Score* score = notation->elements()->msScore();
        if (!score->autoLayoutEnabled()) {
            score->doLayout();
        }
    }

    // Backup view modes
    std::vector<ViewMode> viewModes = this->viewModes(notations);
    setViewModes(notations, ViewMode::PAGE);

#ifdef Q_OS_WASM
    // parity overlay: also the video (item 2c3), whose writer on the web ends in the same way
    if ((isAudioFileSuffix(suffix) || suffix == "mp4") && writer->progress()) {
        exportAudioOnWeb(writer, notations, viewModes, destinationPath, isCreatingOnlyOneFile, isExportingOnlyOneScore,
                         openDestinationFolderOnExport);
        return true;
    }
#endif

    Progress* writerProgress = writer->progress();
    size_t fileCount = exportFileCount(notations, unitType);
    size_t currentFileNum = 0;

    if (writerProgress) {
        showExportProgress(isAudioFileSuffix(suffix));
        m_exportProgress.start();

        writerProgress->progressChanged().onReceive(this, [this, &currentFileNum, fileCount](int64_t current, int64_t total,
                                                                                             const std::string& status) {
            m_exportProgress.progress(currentFileNum * total + current, fileCount * total, status);
        }, async::Asyncable::Mode::SetReplace);

        m_exportProgress.canceled().onNotify(this, [writer]() {
            writer->abort();
        }, muse::async::Asyncable::Mode::SetReplace);
    }

    DEFER {
        // Restore view modes
        setViewModes(notations, viewModes);

        if (writerProgress) {
            m_exportProgress.finish(muse::make_ok());
            writerProgress->progressChanged().disconnect(this);
            m_exportProgress.finished().disconnect(this);
        }
    };

    // If isCreatingOnlyOneFile, the save dialog has already asked whether to replace
    // any existing files. If the user cancels, the filepath will be empty, so we would
    // not reach this point. But if we do, existing files should be overridden.
    m_fileConflictPolicy = isCreatingOnlyOneFile ? FileConflictPolicy::ReplaceAll : FileConflictPolicy::Undefined;

#ifdef Q_OS_WASM
    //! parity overlay: the page asks about files already in the picked folder (askExportFileReplace)
    const bool forPage = destinationPath.toStdString().rfind(WEB_SAVE_DIR, 0) == 0;
    forgetExportForPage();
    DEFER {
        forgetExportForPage(); // what an export stopped half way wrote
    };
#endif

    INotationWriter::Options options {
        { INotationWriter::OptionKey::UNIT_TYPE, Val(unitType) },
    };

    switch (unitType) {
    case INotationWriter::UnitType::PER_PAGE: {
        for (const INotationPtr& notation : notations) {
            size_t pageCount = notation->elements()->msScore()->pages().size();
            bool isMain = isMainNotation(notation);

            for (size_t page = 0; page < pageCount; ++page) {
                options[INotationWriter::OptionKey::PAGE_NUMBER] = Val(static_cast<int>(page));

                muse::io::path_t definitivePath = isCreatingOnlyOneFile
                                                  ? destinationPath
                                                  : completeExportPath(destinationPath, notation, isMain, isExportingOnlyOneScore,
                                                                       static_cast<int>(page));

                auto exportFunction = [writer, notation, options](io::IODevice& destinationDevice) {
                        return writer->write(notation, destinationDevice, options);
                    };

                Ret ret = doExportLoop(definitivePath, exportFunction);
                if (ret.code() == static_cast<int>(Ret::Code::Cancel)) {
                    return false;
                }

                ++currentFileNum;
            }
        }
    } break;
    case INotationWriter::UnitType::PER_PART: {
        for (const INotationPtr& notation : notations) {
            muse::io::path_t definitivePath = isCreatingOnlyOneFile
                                              ? destinationPath
                                              : completeExportPath(destinationPath, notation, isMainNotation(
                                                                       notation), isExportingOnlyOneScore);

            auto exportFunction = [writer, notation, options](IODevice& destinationDevice) {
                    return writer->write(notation, destinationDevice, options);
                };

            Ret ret = doExportLoop(definitivePath, exportFunction);
            if (ret.code() == static_cast<int>(Ret::Code::Cancel)) {
                return false;
            }

            ++currentFileNum;
        }
    } break;
    case INotationWriter::UnitType::MULTI_PART: {
        auto exportFunction = [writer, notations, options](IODevice& destinationDevice) {
                return writer->writeList(notations, destinationDevice, options);
            };

        Ret ret = doExportLoop(destinationPath, exportFunction);
        if (ret.code() == static_cast<int>(Ret::Code::Cancel)) {
            return false;
        }
    } break;
    }

#ifdef Q_OS_WASM
    if (forPage) {
        giveExportToPage(interactive());
    }
#endif

    if (openDestinationFolderOnExport) {
        openFolder(destinationPath);
    }

    return true;
}

#ifdef Q_OS_WASM
//! parity overlay: File > Export of audio on the web. On the desktop, exportScores writes each file in
//! turn and waits for each (AbstractAudioWriter::doWriteAndWait runs the event loop until the engine is
//! done). A page can't wait: the engine runs in the AudioWorklet, and its answers reach the app only
//! between the page's tasks. So here the same steps run one after another as each file is done (the
//! writer's progress()->finished()): the same progress dialog ("Exporting audio…", with Cancel), the
//! same files and names (audio writers export each part to a file), the same retry question, and then
//! the files go to the page, as for the other formats.
void ExportProjectScenario::exportAudioOnWeb(INotationWriterPtr writer, const INotationPtrList& notations,
                                             const std::vector<ViewMode>& viewModes, const muse::io::path_t& destinationPath,
                                             bool isCreatingOnlyOneFile, bool isExportingOnlyOneScore,
                                             bool openDestinationFolderOnExport) const
{
    struct Run {
        std::vector<std::pair<INotationPtr, muse::io::path_t> > jobs;
        size_t current = 0;
        bool over = false;
        std::function<void()> next;
        std::function<void(bool)> finish;
    };

    auto run = std::make_shared<Run>();
    s_audioRun = run; // what holds it until the end
    for (const INotationPtr& notation : notations) {
        muse::io::path_t path = isCreatingOnlyOneFile
                                ? destinationPath
                                : completeExportPath(destinationPath, notation, isMainNotation(notation), isExportingOnlyOneScore);
        run->jobs.push_back({ notation, path });
    }

    const bool forPage = destinationPath.toStdString().rfind(WEB_SAVE_DIR, 0) == 0;
    forgetExportForPage();
    m_fileConflictPolicy = isCreatingOnlyOneFile ? FileConflictPolicy::ReplaceAll : FileConflictPolicy::Undefined;

    Progress* writerProgress = writer->progress();
    const size_t fileCount = run->jobs.size();
    std::weak_ptr<Run> weakRun = run;

    showExportProgress(isAudioFileSuffix(io::suffix(destinationPath))); // "Exporting…" for the video, as the desktop
    m_exportProgress.start();

    writerProgress->progressChanged().onReceive(this, [this, weakRun, fileCount](int64_t current, int64_t total,
                                                                                const std::string& status) {
        if (auto run = weakRun.lock()) {
            m_exportProgress.progress(run->current * total + current, fileCount * total, status);
        }
    }, async::Asyncable::Mode::SetReplace);

    // The end, as the desktop's DEFER in exportScores, and then the files go to the page
    run->finish = [this, weakRun, writer, notations, viewModes, forPage, destinationPath, openDestinationFolderOnExport](bool done) {
        auto run = weakRun.lock();
        if (!run || run->over) {
            return;
        }
        run->over = true;

        setViewModes(notations, viewModes);

        writer->progress()->finished().disconnect(this);
        writer->progress()->progressChanged().disconnect(this);
        m_exportProgress.canceled().disconnect(this);
        m_exportProgress.finish(done ? muse::make_ok() : make_ret(Ret::Code::Cancel));
        m_exportProgress.finished().disconnect(this);

        if (done && forPage) {
            giveExportToPage(interactive());
        } else if (forPage) {
            // the desktop removes the file it had started; the page removes the empty one its save
            // picker made (exportfiles.js)
            emscripten::val abandon = emscripten::val::module_property("abandonExport");
            if (!abandon.isUndefined() && !abandon.isNull()) {
                abandon();
            }
        }
        forgetExportForPage();

        if (done && openDestinationFolderOnExport) {
            openFolder(destinationPath);
        }

        // let it go once this call is over
        QTimer::singleShot(0, [run]() {
            run->next = nullptr;
            run->finish = nullptr;
            if (s_audioRun == run) {
                s_audioRun.reset();
            }
        });
    };

    m_exportProgress.canceled().onNotify(this, [weakRun, writer]() {
        writer->abort();
        if (auto run = weakRun.lock()) {
            auto finish = run->finish;
            if (finish) {
                finish(false);
            }
        }
    }, muse::async::Asyncable::Mode::SetReplace);

    // Each file in turn: doExportLoop starts it, and the writer's finished() says when it is done
    run->next = [this, weakRun, writer]() {
        auto run = weakRun.lock();
        if (!run || run->over) {
            return;
        }

        if (run->current >= run->jobs.size()) {
            auto finish = run->finish;
            finish(true);
            return;
        }

        const INotationPtr notation = run->jobs[run->current].first;
        const muse::io::path_t path = run->jobs[run->current].second;

        INotationWriter::Options options {
            { INotationWriter::OptionKey::UNIT_TYPE, Val(INotationWriter::UnitType::PER_PART) },
            { INotationWriter::OptionKey::WAIT_FOR_COMPLETION, Val(false) },
        };
        auto exportFunction = [writer, notation, options](IODevice& destinationDevice) {
            return writer->write(notation, destinationDevice, options);
        };

        Ret ret = doExportLoop(path, exportFunction);
        if (ret.code() == static_cast<int>(Ret::Code::Cancel)) {
            auto finish = run->finish;
            finish(false);
            return;
        }
        if (!ret) {
            // skipped: a file already there, and the user said Skip
            ++run->current;
            auto next = run->next;
            QTimer::singleShot(0, [next]() { next(); });
            return;
        }
        // doExportLoop listed the file for the page; it is listed again if it's written again
        const muse::io::path_t listed = path;

        writer->progress()->finished().onReceive(this, [this, weakRun, writer, listed](const ProgressResult& result) {
            std::shared_ptr<Run> run = weakRun.lock();
            const muse::io::path_t file = listed;
            writer->progress()->finished().disconnect(this);
            if (!run || run->over) {
                return;
            }

            if (result.ret) {
                ++run->current;
                auto next = run->next;
                QTimer::singleShot(0, [next]() { next(); });
                return;
            }

            if (result.ret.code() == static_cast<int>(Ret::Code::Cancel)) {
                auto finish = run->finish;
                finish(false);
                return;
            }

            LOGE() << "the audio export failed: " << result.ret.toString();
            auto it = std::find(s_writtenForPage.begin(), s_writtenForPage.end(), file);
            if (it != s_writtenForPage.end()) {
                s_writtenForPage.erase(it);
            }

            // The desktop's askForRetry, without waiting
            const String filename = FileInfo(file).fileName();
            interactive()->question(muse::trc("project/export", "Error"),
                                    muse::qtrc("project/export", "An error occurred while writing the file %1. Do you want to retry?")
                                    .arg(filename).toStdString(), { IInteractive::Button::Retry, IInteractive::Button::Abort })
            .onResolve(this, [weakRun](const IInteractive::Result& answer) {
                std::shared_ptr<Run> run = weakRun.lock();
                if (!run) {
                    return;
                }
                if (answer.standardButton() == IInteractive::Button::Retry) {
                    auto next = run->next;
                    if (next) {
                        next();
                    }
                    return;
                }
                auto finish = run->finish;
                if (finish) {
                    finish(false);
                }
            });
        }, async::Asyncable::Mode::SetReplace);
    };

    auto next = run->next;
    next();
}

#endif

const ExportInfo& ExportProjectScenario::exportInfo() const
{
    return m_exportInfo;
}

void ExportProjectScenario::setExportInfo(const ExportInfo& exportInfo)
{
    m_exportInfo = exportInfo;
}

bool ExportProjectScenario::guessIsCreatingOnlyOneFile(const notation::INotationPtrList& notations,
                                                       INotationWriter::UnitType unitType) const
{
    switch (unitType) {
    case INotationWriter::UnitType::PER_PAGE: {
        if (notations.size() == 1) {
            INotationPtr notation = notations.front();

            // Check if it is not a potential (not-yet-initialized) excerpt
            ExcerptNotationList potentialExcerpts = masterNotation()->potentialExcerpts();

            auto it = std::find_if(potentialExcerpts.cbegin(), potentialExcerpts.cend(), [notation](const IExcerptNotationPtr& excerpt) {
                    return excerpt->notation() == notation;
                });

            if (it == potentialExcerpts.cend()) {
                ViewMode viewMode = notation->painting()->viewMode();
                notation->painting()->setViewMode(ViewMode::PAGE);

                bool onePage = notations.front()->elements()->pages().size() == 1;

                notation->painting()->setViewMode(viewMode);

                return onePage;
            }
        }

        return false;
    };
    case INotationWriter::UnitType::PER_PART:
        return notations.size() == 1;
    case INotationWriter::UnitType::MULTI_PART:
        return true;
    }

    return false;
}

size_t ExportProjectScenario::exportFileCount(const INotationPtrList& notations, INotationWriter::UnitType unitType) const
{
    switch (unitType) {
    case INotationWriter::UnitType::PER_PAGE: {
        size_t count = 0;

        for (const INotationPtr& notation : notations) {
            count += notation->elements()->pages().size();
        }

        return count;
    };
    case INotationWriter::UnitType::PER_PART:
        return notations.size();
    case INotationWriter::UnitType::MULTI_PART:
        return 1;
    }

    return 0;
}

bool ExportProjectScenario::isMainNotation(INotationPtr notation) const
{
    return masterNotation()->notation() == notation;
}

IMasterNotationPtr ExportProjectScenario::masterNotation() const
{
    return context()->currentMasterNotation();
}

muse::io::path_t ExportProjectScenario::completeExportPath(const muse::io::path_t& basePath, INotationPtr notation, bool isMain,
                                                           bool isExportingOnlyOneScore, int pageIndex) const
{
    muse::io::path_t result = io::dirpath(basePath) + "/" + io::completeBasename(basePath);

    if (!isMain && !isExportingOnlyOneScore) {
        result += "-" + io::escapeFileName(notation->name()).toStdString();
    }

    if (pageIndex > -1) {
        result += "-" + std::to_string(pageIndex + 1);
    }

    result += "." + io::suffix(basePath);

    return result;
}

bool ExportProjectScenario::shouldReplaceFile(const QString& filename) const
{
    switch (m_fileConflictPolicy) {
    case FileConflictPolicy::ReplaceAll:
        return true;
    case FileConflictPolicy::SkipAll:
        return false;
    case FileConflictPolicy::Undefined: {
        constexpr int Replace = static_cast<int>(IInteractive::Button::CustomButton) + 1;
        constexpr int ReplaceAll = static_cast<int>(IInteractive::Button::CustomButton) + 2;
        constexpr int Skip = static_cast<int>(IInteractive::Button::CustomButton) + 3;
        constexpr int SkipAll = static_cast<int>(IInteractive::Button::CustomButton) + 4;

        IInteractive::Result result = interactive()->questionSync(
            muse::trc("project/export", "File already exists"),
            muse::qtrc("project/export", "A file already exists with the filename %1. Do you want to replace it?")
            .arg(filename).toStdString(), {
                IInteractive::ButtonData(Replace, muse::trc("project/export", "Replace")),
                IInteractive::ButtonData(ReplaceAll, muse::trc("project/export", "Replace all")),
                IInteractive::ButtonData(Skip, muse::trc("project/export", "Skip")),
                IInteractive::ButtonData(SkipAll, muse::trc("project/export", "Skip all"))
            });

        switch (result.button()) {
        case ReplaceAll:
            m_fileConflictPolicy = FileConflictPolicy::ReplaceAll; // fallthrough
        case Replace:
            return true;
        case SkipAll:
            m_fileConflictPolicy = FileConflictPolicy::SkipAll; // fallthrough
        case Skip:
        default:
            return false;
        }
    } break;
    }

    return false;
}

bool ExportProjectScenario::askForRetry(const QString& filename) const
{
    IInteractive::Result result = interactive()->questionSync(
        muse::trc("project/export", "Error"),
        muse::qtrc("project/export", "An error occurred while writing the file %1. Do you want to retry?")
        .arg(filename).toStdString(), { IInteractive::Button::Retry, IInteractive::Button::Abort });

    return result.standardButton() == IInteractive::Button::Retry;
}

Ret ExportProjectScenario::doExportLoop(const muse::io::path_t& scorePath, std::function<Ret(io::IODevice&)> exportFunction) const
{
    IF_ASSERT_FAILED(exportFunction) {
        return make_ret(Ret::Code::InternalError);
    }

    String filename = FileInfo(scorePath).fileName();
    if (fileSystem()->exists(scorePath) && !shouldReplaceFile(filename)) {
        return make_ret(Ret::Code::InternalError);
    }

    while (true) {
        io::FileStream outputFile(scorePath);
        outputFile.setMeta("file_path", scorePath.toStdString());
        if (!outputFile.open(FileStream::WriteOnly)) {
            if (askForRetry(filename)) {
                continue;
            } else {
                return make_ret(Ret::Code::Cancel);
            }
        }

        Ret ret = exportFunction(outputFile);
        outputFile.close();

        if (!ret || outputFile.hasError()) {
            if (ret.code() == static_cast<int>(Ret::Code::Cancel)) {
                // On Windows, remove() may fail immediately after close()
                // because the file lock has not been released yet
                for (int i = 0; i < 10; ++i) {
                    if (fileSystem()->remove(scorePath)) {
                        return ret;
                    }

                    std::this_thread::sleep_for(std::chrono::milliseconds(100));
                }

                return ret;
            }

            if (askForRetry(filename)) {
                continue;
            } else {
                return make_ret(Ret::Code::Cancel);
            }
        }

        break;
    }

#ifdef Q_OS_WASM
    s_writtenForPage.push_back(scorePath); // parity overlay: for the page (giveExportToPage)
#endif

    return muse::make_ok();
}

void ExportProjectScenario::showExportProgress(bool isAudioExport) const
{
    std::string title = isAudioExport ? muse::trc("project/export", "Exporting audio…") : muse::trc("project/export", "Exporting…");

    interactive()->showProgress(title, m_exportProgress);
}

void ExportProjectScenario::openFolder(const muse::io::path_t& path) const
{
    Ret ret = interactive()->revealInFileBrowser(path.toQString());

    if (!ret) {
        LOGE() << "Could not open folder: " << path.toQString();
    }
}

std::vector<ViewMode> ExportProjectScenario::viewModes(const notation::INotationPtrList& notations) const
{
    std::vector<ViewMode> modes;
    for (const INotationPtr& notation : notations) {
        modes.push_back(notation->painting()->viewMode());
    }

    return modes;
}

void ExportProjectScenario::setViewModes(const notation::INotationPtrList& notations,
                                         const std::vector<notation::ViewMode>& viewModes) const
{
    IF_ASSERT_FAILED(notations.size() == viewModes.size()) {
        return;
    }

    for (size_t i = 0; i < notations.size(); ++i) {
        notations[i]->painting()->setViewMode(viewModes[i]);
    }
}

void ExportProjectScenario::setViewModes(const notation::INotationPtrList& notations, ViewMode viewMode) const
{
    std::vector<notation::ViewMode> modes(notations.size(), viewMode);
    setViewModes(notations, modes);
}
