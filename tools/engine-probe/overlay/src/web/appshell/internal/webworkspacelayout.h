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

#include <QByteArray>

#include "async/asyncable.h"
#include "modularity/ioc.h"
#include "ui/iuiconfiguration.h"

#include "webpanelsstate.h"

namespace mu::appshell {
//! parity overlay (item 2f6 of docs/PARIDADE.md): the open panels kept in the workspace.
//!
//! On the desktop the dock window writes the notation page's layout (which docks are open, their tabs
//! and places, as KDDockWidgets saves it) into the current workspace, under the page's name "Notation"
//! (IUiConfiguration::setPageState, the workspace's "ui_states"), when the app quits, when another page
//! opens and before another workspace is chosen; it reads it back when the page opens and when the
//! workspace changes; and View > Restore the default layout empties it and shows the docks as the page
//! declares them. The web shell has no dock window (WebPanelsState), so this does the same with the web's
//! panels: under the same name, in the same workspace file, in the web's own form (a small JSON object,
//! not KDDockWidgets' layout, which describes docks the web doesn't have). It is written whenever the
//! panels change, since a page gets no reliable "quit".
class WebWorkspaceLayout : public muse::async::Asyncable
{
    muse::GlobalInject<muse::ui::IUiConfiguration> uiConfiguration;

public:
    static WebWorkspaceLayout& instance();

    void init();

    //! View > Restore the default layout
    void restoreDefaultLayout();

    static QByteArray toJson(const WebPanelsState::Layout& layout);
    static bool fromJson(const QByteArray& json, WebPanelsState::Layout& layout);

private:
    void showStoredLayout();
    void storeLayout();

    bool m_busy = false;
};
}
