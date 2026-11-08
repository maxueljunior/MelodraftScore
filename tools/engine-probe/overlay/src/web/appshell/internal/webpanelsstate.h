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
#ifndef MU_APPSHELL_WEBPANELSSTATE_H
#define MU_APPSHELL_WEBPANELSSTATE_H

#include <algorithm>

#include <QSet>
#include <QString>
#include <QStringList>

#include "async/channel.h"
#include "async/notification.h"

#include "../appshelltypes.h"

namespace mu::appshell {
//! The web shell has no docking (MUSE_MODULE_DOCKWINDOW is off), so which panels are open is kept
//! here: the toggle actions change it, the View menu's check marks read it, and NotationFrame.qml
//! shows the panels. On the desktop, the dock window keeps this.
//!
//! parity overlay (item 2f1): the desktop's left panels (Palettes, Layout, Properties; NotationPage.qml,
//! groupName VERTICAL_PANELS) share one frame as tabs. Measured in the real app (docs/EVIDENCE.md,
//! "View: the panels and toolbars"): a panel opened again goes to the end of the tabs and becomes the
//! current one (DockPageView::setDockOpen, addPanelAsTab); closing the current tab makes the tab now
//! at its place current (the one to its right, or the last); closing another tab keeps the current one.
class WebPanelsState
{
public:
    static WebPanelsState& instance()
    {
        static WebPanelsState state;
        return state;
    }

    static bool isLeftPanel(const QString& name)
    {
        return name == PALETTES_PANEL_NAME || name == LAYOUT_PANEL_NAME || name == INSPECTOR_PANEL_NAME;
    }

    bool isOpen(const QString& name) const { return m_open.contains(name); }

    void setOpen(const QString& name, bool open)
    {
        if (isOpen(name) == open) {
            return;
        }

        if (open) {
            m_open.insert(name);
        } else {
            m_open.remove(name);
        }

        if (isLeftPanel(name)) {
            if (open) {
                m_leftTabs.append(name);
                m_leftCurrent = name;
            } else {
                const qsizetype index = m_leftTabs.indexOf(name);
                m_leftTabs.removeAll(name);
                if (m_leftCurrent == name) {
                    m_leftCurrent = m_leftTabs.isEmpty() ? QString() : m_leftTabs.at(std::min(index, m_leftTabs.size() - 1));
                }
            }
        }

        m_openChanged.send(name);
    }

    void toggle(const QString& name) { setOpen(name, !isOpen(name)); }

    //! The left panels open, in the order of their tabs, and the one shown
    QStringList leftTabs() const { return m_leftTabs; }
    QString leftCurrent() const { return m_leftCurrent; }

    void setLeftCurrent(const QString& name)
    {
        if (m_leftCurrent == name || !m_leftTabs.contains(name)) {
            return;
        }

        m_leftCurrent = name;
        m_openChanged.send(name);
    }

    muse::async::Channel<QString> openChanged() const { return m_openChanged; }

    //! parity overlay (item 2f2): View > Full screen (F11). On the desktop the main window keeps this
    //! (MainWindowBridge::isFullScreen); on the web the window is the browser's, and the page tells the
    //! app when the browser enters or leaves full screen (fullscreen.js), also when the user leaves it
    //! through the browser (holding Esc).
    bool isFullScreen() const { return m_fullScreen; }

    void setFullScreen(bool fullScreen)
    {
        if (m_fullScreen == fullScreen) {
            return;
        }

        m_fullScreen = fullScreen;
        m_fullScreenChanged.notify();
    }

    muse::async::Notification fullScreenChanged() const { return m_fullScreenChanged; }

private:
    //! Open at the start as on the desktop's notation page: the left panels with Palettes shown, the
    //! note input bar, the playback controls and the status bar (the mixer and the other panels start
    //! closed).
    QSet<QString> m_open { PALETTES_PANEL_NAME, LAYOUT_PANEL_NAME, INSPECTOR_PANEL_NAME,
                           NOTE_INPUT_BAR_NAME, PLAYBACK_TOOLBAR_NAME, NOTATION_STATUSBAR_NAME };
    QStringList m_leftTabs { PALETTES_PANEL_NAME, LAYOUT_PANEL_NAME, INSPECTOR_PANEL_NAME };
    QString m_leftCurrent = PALETTES_PANEL_NAME;
    muse::async::Channel<QString> m_openChanged;
    bool m_fullScreen = false;
    muse::async::Notification m_fullScreenChanged;
};
}

#endif // MU_APPSHELL_WEBPANELSSTATE_H
