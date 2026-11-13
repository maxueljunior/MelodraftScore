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
#include "startupscenario.h"

#include <QByteArray>
#include <QtGlobal>

#include "async/async.h"

#include "log.h"

using namespace muse;
using namespace muse::actions;
using namespace mu::appshell;

static const muse::Uri NOTATION_PAGE_URI("musescore://notation");
static const muse::Uri HOME_PAGE_URI("musescore://home");
//! parity overlay (item 7d): as the desktop's startupscenario.cpp
static const muse::UriQuery FIRST_LAUNCH_SETUP_URI("musescore://firstLaunchSetup?floating=true");

//! parity overlay (item 2i1): the page the app starts on, as the desktop's startupPageUri(): the Home page, but the
//! score's page when a score is opened at once. The page's own start (NOTAVIA_PAGE_STARTUP) is the desktop's command
//! line and Recovery: a file given ("open") starts on the score's page; File > New ("new", the desktop's
//! --session-type start-with-new) and a session to restore ("restore", Recovery) on the Home page.
static const muse::Uri& startupPageUri(StartupModeType modeType, const QByteArray& byPage)
{
    if (byPage == "open") {
        return NOTATION_PAGE_URI;
    }
    if (!byPage.isEmpty()) {
        return HOME_PAGE_URI;
    }

    switch (modeType) {
    case StartupModeType::StartEmpty:
    case StartupModeType::StartWithNewScore:
    case StartupModeType::Recovery:
        return HOME_PAGE_URI;
    case StartupModeType::StartWithScore:
    case StartupModeType::ContinueLastSession:
        return NOTATION_PAGE_URI;
    }

    return HOME_PAGE_URI;
}

void StartupScenario::setStartupType(const std::optional<std::string>& /*type*/)
{
    NOT_IMPLEMENTED;
}

bool StartupScenario::isStartWithNewFileAsSecondaryInstance() const
{
    return false;
}

const mu::project::ProjectFile& StartupScenario::startupScoreFile() const
{
    static mu::project::ProjectFile file;
    return file;
}

void StartupScenario::setStartupScoreFile(const std::optional<project::ProjectFile>& /*file*/)
{
    NOT_IMPLEMENTED;
}

muse::async::Promise<Ret> StartupScenario::runOnSplashScreen()
{
    return async::make_promise<Ret>([](auto resolve) {
        return resolve(muse::make_ok());
    });
}

//! parity overlay (item 2e2c of docs/PARIDADE.md): Preferences > General > Program start.
//!
//! The desktop (appshell/internal/startupscenario.cpp) opens its startup page and then does what the
//! preference says: Start empty and Start with new score open the Home page (the second one then runs
//! File > New), Continue last session runs the action of that name (it opens the most recent file),
//! Start with score opens the chosen file. Its command line (a file, or --session-type, given to a second
//! window) and a session to restore after a crash (Recovery) come before the preference.
//!
//! Item 2i1: the web has the Home page now, and starts on the page the desktop starts on (startupPageUri), then does
//! the same thing. The page of the browser has the command line's part (a new tab for File > New or for a recent
//! file, while this tab had a score) and the autosave of a visit that ended without a save; when it starts
//! the app for one of those, it says so (NOTAVIA_PAGE_STARTUP=new|open|restore, site/index.html) and does
//! it itself, as before, and the preference is left alone, as on the desktop.
void StartupScenario::runAfterSplashScreen()
{
    if (m_startupCompleted) {
        return;
    }

    const QByteArray byPage = qgetenv("NOTAVIA_PAGE_STARTUP");
    const StartupModeType modeType = configuration()->startupModeType();
    LOGI() << "[startup] mode: " << static_cast<int>(modeType)
           << (byPage.isEmpty() ? std::string() : ", left to the page: " + byPage.toStdString());

    muse::async::Channel<Uri> opened = interactive()->opened();
    opened.onReceive(this, [this, opened, modeType, byPage](const Uri&) {
        static bool once = false;
        if (once) {
            return;
        }
        once = true;

        if (byPage.isEmpty()) {
            onStartupPageOpened(modeType);
        }

        //! parity overlay (item 7d): after the startup page and its action, as the desktop's onStartupPageOpened ends
        //! (showStartupDialogsIfNeed); also when the page starts the app for a file or File > New, as the desktop does
        //! for a file on its command line
        showStartupDialogsIfNeed();

        async::Async::call(this, [this, opened]() {
            muse::async::Channel<Uri> mut = opened;
            mut.disconnect(this);
            m_startupCompleted = true;
        });
    });

    interactive()->open(startupPageUri(modeType, byPage));
}

void StartupScenario::onStartupPageOpened(StartupModeType modeType)
{
    switch (modeType) {
    case StartupModeType::StartEmpty:
    case StartupModeType::Recovery:
        break;
    case StartupModeType::StartWithNewScore:
        dispatcher()->dispatch("file-new");
        break;
    case StartupModeType::ContinueLastSession:
        dispatcher()->dispatch("continue-last-session");
        break;
    case StartupModeType::StartWithScore: {
        //! On the web the file is one the page keeps a handle to (Open recent's way, distr/keptscores.js): the app
        //! doesn't have it in memory at the start, and asks the page for it (ProjectActionsController::openProject)
        const project::ProjectFile file(configuration()->startupScorePath());
        dispatcher()->dispatch("file-open", ActionData::make_arg2<QUrl, QString>(file.url, file.displayNameOverride));
    } break;
    }
}

//! parity overlay (item 7d): the desktop's showStartupDialogsIfNeed, for what the web has of it: "Getting started"
//! (FirstLaunchSetupDialog) while the first start's setup has not been completed. The rest of the desktop's is not
//! on the web: the update checks it waits for and the update dialog (no updater, item 2e2c2), the welcome dialog
//! (hidden, item 2e2c2) and MuseSampler's status (no MuseSampler, the exception "MuseSounds e Muse Sampler").
void StartupScenario::showStartupDialogsIfNeed()
{
    if (!configuration()->hasCompletedFirstLaunchSetup()) {
        LOGI() << "[first launch] Getting started";
        interactive()->open(FIRST_LAUNCH_SETUP_URI);
    }
}

bool StartupScenario::startupCompleted() const
{
    return m_startupCompleted;
}
