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

#include "global/async/asyncable.h"

#include "global/modularity/ioc.h"
#include "global/iinteractive.h"
#include "actions/iactionsdispatcher.h"
#include "context/iglobalcontext.h"
#include "audio/main/istartaudiocontroller.h"
#include "audio/main/isoundfontcontroller.h"
#include "project/irecentfilescontroller.h"
#include "project/iprojectautosaver.h"
#include "project/iprojectconfiguration.h"

namespace mu::appjs {
class WebApi : public muse::async::Asyncable
{
    std::shared_ptr<muse::actions::IActionsDispatcher> dispatcher() const { return muse::modularity::ioc(m_ctx)->resolve<muse::actions::IActionsDispatcher>("appjs"); }
    std::shared_ptr<mu::context::IGlobalContext> globalContext() const { return muse::modularity::ioc(m_ctx)->resolve<mu::context::IGlobalContext>("appjs"); }
    std::shared_ptr<muse::audio::IStartAudioController> startAudioController() const { return muse::modularity::ioc(m_ctx)->resolve<muse::audio::IStartAudioController>("appjs"); }
    std::shared_ptr<muse::audio::ISoundFontController> soundFontController() const { return muse::modularity::ioc(m_ctx)->resolve<muse::audio::ISoundFontController>("appjs"); }
    std::shared_ptr<mu::project::IRecentFilesController> recentFilesController() const { return muse::modularity::ioc(m_ctx)->resolve<mu::project::IRecentFilesController>("appjs"); }
    std::shared_ptr<mu::project::IProjectAutoSaver> projectAutoSaver() const { return muse::modularity::ioc(m_ctx)->resolve<mu::project::IProjectAutoSaver>("appjs"); }
    std::shared_ptr<mu::project::IProjectConfiguration> projectConfiguration() const { return muse::modularity::ioc(m_ctx)->resolve<mu::project::IProjectConfiguration>("appjs"); }
    std::shared_ptr<muse::IInteractive> interactive() const { return muse::modularity::ioc(m_ctx)->resolve<muse::IInteractive>("appjs"); }

public:

    static WebApi* instance();

    void init(const muse::modularity::ContextPtr& ctx);
    void deinit();

    void load(const void* source, unsigned int len, const std::string& fileName);
    void markProjectUnsaved();
    bool hasUnsavedChanges() const;
    bool hasOpenProject() const;
    void addSoundFont(const std::string& uri);
    void startAudioProcessing();
    void exportCurrent(const std::string& suffix, int page);
    void dispatchAction(const std::string& code);
    void forgetRecentFile(const std::string& path);
    void renameSavedFile(const std::string& from, const std::string& to);

    // parity overlay (item 2e3): autosave, kept by the page between visits
    void autoSaveNow();
    void restoreAutoSave(const void* source, unsigned int len, const std::string& autoSavePath, const std::string& projectPath);
    void askToRestoreSession(int waited = 0);

    // parity overlay (item 2g): an uncompressed score folder (.mscx), opened and saved by the page
    void writeAppFile(const void* source, unsigned int len, const std::string& path);
    void removeAppFolder(const std::string& path);
    void saveScoreFolder(const std::string& from, const std::string& to, const std::string& mode);

private:

    WebApi() = default;

    void notifyPageOfProject();
    void onProjectSaved(const muse::io::path_t& path, mu::project::SaveMode mode);

    void scheduleAutoSaveSync();
    void syncAutoSaveWithPage();

    muse::modularity::ContextPtr m_ctx;
    project::INotationProjectPtr m_currentProject;
    muse::io::path_t m_lastLoadedPath;

    muse::io::path_t m_keptAutoSavePath; // the autosave file the page has a copy of
    bool m_autoSaveChanged = false;      // written again since the page got it
    bool m_autoSaveSyncScheduled = false;

    bool m_savingScoreFolder = false;    // item 2g: saveScoreFolder hands the files over itself
};
}
