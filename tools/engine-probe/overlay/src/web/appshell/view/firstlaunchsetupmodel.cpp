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
//! parity overlay (item 7d of docs/PARIDADE.md): the desktop's FirstLaunchSetup/firstlaunchsetupmodel.cpp at the tag,
//! for the web shell, the model of the "Getting started" dialog that the desktop shows at its first start
//! (StartupScenario, while [application] hasCompletedFirstLaunchSetup is not true). Two changes, while the user decides
//! (the exception "Muse Hub, conta e publicação online" in docs/PARIDADE.md): the Playback page, an advertisement of
//! MuseSounds in MuseHub ("Discover new sound libraries in MuseHub…", "Watch video"), is left out, as the welcome
//! dialog is (item 2e2c2); and closing the dialog early asks nothing (askAboutClosingEarly), since the desktop's
//! question is about MuseHub only ("…check out our free MuseSounds playback libraries on MuseHub.com", Visit MuseHub,
//! Keep going, Cancel): it closes, as the desktop's Cancel does.
#include "firstlaunchsetupmodel.h"

#include "translation.h"
#include "global/async/async.h"

#include "log.h"

using namespace muse;
using namespace mu;
using namespace mu::appshell;

//! parity overlay: whether the web shows what the desktop's dialog says about MuseHub (the Playback page, and the
//! question when the dialog is closed early); not while the user hasn't decided (see above)
static constexpr bool WEB_SHOWS_MUSEHUB = false;

FirstLaunchSetupModel::FirstLaunchSetupModel(QObject* parent)
    : QObject(parent), muse::Contextable(muse::iocCtxForQmlObject(this))
{
    m_pages = {
        Page { "ThemesPage.qml", "musescore://notation" },
        Page { "PlaybackPage.qml", "musescore://notation" },
        Page { "TutorialsPage.qml", "musescore://home?section=learn" }
    };

    //! parity overlay: no Playback page on the web (see above)
    if (!WEB_SHOWS_MUSEHUB) {
        m_pages.removeAt(1);
    }
}

void FirstLaunchSetupModel::load()
{
    setCurrentPageIndex(0);
}

int FirstLaunchSetupModel::numberOfPages() const
{
    return m_pages.size();
}

int FirstLaunchSetupModel::currentPageIndex() const
{
    return m_currentPageIndex;
}

QVariantMap FirstLaunchSetupModel::Page::toMap() const
{
    return {
        { "url", url },
    };
}

QVariantMap FirstLaunchSetupModel::currentPage() const
{
    if (m_currentPageIndex < 0 || m_currentPageIndex >= m_pages.size()) {
        return {};
    }

    return m_pages.at(m_currentPageIndex).toMap();
}

bool FirstLaunchSetupModel::canGoBack() const
{
    return m_currentPageIndex > 0;
}

bool FirstLaunchSetupModel::canGoForward() const
{
    return m_currentPageIndex < m_pages.size() - 1;
}

bool FirstLaunchSetupModel::canFinish() const
{
    return m_currentPageIndex == m_pages.size() - 1;
}

void FirstLaunchSetupModel::setCurrentPageIndex(int index)
{
    if (index == m_currentPageIndex || index < 0 || index >= m_pages.size()) {
        return;
    }

    m_currentPageIndex = index;
    emit currentPageChanged();

    async::Async::call(this, [this]() {
        interactive()->open(m_pages.at(m_currentPageIndex).backgroundUri);
    });
}

bool FirstLaunchSetupModel::askAboutClosingEarly()
{
    //! parity overlay: on the web, no question about MuseHub (see above); the dialog closes, as with the desktop's Cancel
    if (!WEB_SHOWS_MUSEHUB) {
        LOGI() << "[first launch] closed early";
        return true;
    }

    const std::string title = muse::trc("appshell/gettingstarted", "Are you sure you want to cancel?");
    const std::string body = muse::qtrc("appshell/gettingstarted",
                                        "If you choose to cancel, then be sure to check out our free "
                                        "MuseSounds playback libraries on <a href=\"%1\">MuseHub.com</a>.")
                             .arg(QString::fromStdString(configuration()->museHubFreeMuseSoundsUrl()))
                             .toStdString();
    const IInteractive::Text text(body, IInteractive::TextFormat::RichText);

    static constexpr int visitMuseHubBtnId = int(IInteractive::Button::CustomButton) + 1;
    const IInteractive::ButtonData visitMuseHubBtn {
        visitMuseHubBtnId,
        muse::trc("appshell/gettingstarted", "Visit MuseHub"),
        false,
        false,
#ifdef Q_OS_WINDOWS
        IInteractive::ApplyRole
#else
        IInteractive::AcceptRole
#endif
    };

    const IInteractive::ButtonData keepGoingBtn {
        IInteractive::Button::Continue,
        muse::trc("appshell/gettingstarted", "Keep going"),
        true,
        false,
#ifdef Q_OS_WINDOWS
        IInteractive::AcceptRole
#else
        IInteractive::ContinueRole
#endif
    };

    const IInteractive::ButtonDatas buttons {
        interactive()->buttonData(IInteractive::Button::Cancel), visitMuseHubBtn, keepGoingBtn
    };

    IInteractive::Result result = interactive()->warningSync(title, text, buttons, int(IInteractive::Button::Cancel));

    if (result.isButton(visitMuseHubBtnId)) {
        interactive()->openUrl(configuration()->museHubFreeMuseSoundsUrl());
        return true;
    }

    return result.standardButton() == IInteractive::Button::Cancel;
}

void FirstLaunchSetupModel::finish()
{
    LOGI() << "[first launch] finished";
    configuration()->setHasCompletedFirstLaunchSetup(true);
}
