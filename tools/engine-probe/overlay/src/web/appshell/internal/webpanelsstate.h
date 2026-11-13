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
//! current one (DockPageView::setDockOpen, addPanelAsTab); closing another tab keeps the current one.
//! parity overlay (item 2f7c): closing the current tab makes the first tab current, as KDDockWidgets'
//! TabWidgetQuick does ("The current dock widget was removed, set the first one as current"), measured in
//! the real app with four bottom tabs (docs/EVIDENCE.md, "View > Timeline, Piano keyboard and Percussion");
//! item 2f1 had written "the tab now at its place", which is the same only when the first tab is closed.
//!
//! parity overlay (item 2f7c): the desktop's horizontal panels (Mixer, Piano keyboard, Timeline, Percussion;
//! NotationPage.qml, groupName HORIZONTAL_PANELS, location Bottom) share one frame at the bottom in the same
//! way. The old "Drumset tools" panel (no group, not closable) is a dock of its own under that frame.
class WebPanelsState
{
public:
    static WebPanelsState& instance()
    {
        static WebPanelsState state;
        return state;
    }

    //! parity overlay (item 2f7c): the panels of the bottom frame
    static bool isBottomPanel(const QString& name)
    {
        return name == MIXER_PANEL_NAME || name == PIANO_KEYBOARD_PANEL_NAME || name == TIMELINE_PANEL_NAME
               || name == PERCUSSION_PANEL_NAME;
    }

    //! parity overlay (item 2f7a): also the Selection filter, of the same group (VERTICAL_PANELS) and place
    //! (left) as the three others in NotationPage.qml, so View > Selection filter adds it to their frame as a tab
    static bool isLeftPanel(const QString& name)
    {
        return name == PALETTES_PANEL_NAME || name == LAYOUT_PANEL_NAME || name == INSPECTOR_PANEL_NAME
               || name == SELECTION_FILTERS_PANEL_NAME;
    }

    //! parity overlay (item 2f7a): History, the one panel at the right of the score on the desktop
    //! (NotationPage.qml, location: Location.Right), alone in its frame
    static bool isRightPanel(const QString& name)
    {
        return name == UNDO_HISTORY_PANEL_NAME;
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

        m_closedAsDrawer.remove(name);

        QStringList reopened;

        if (isLeftPanel(name)) {
            //! parity overlay (item 2f7a, touch): a left panel opened (View > Selection filter, F9…) while the
            //! drawer has closed the left panels opens the drawer with them, as a wide screen shows them: the
            //! panel is added to their tabs (one of them keeps its place) and made current. Before, the drawer
            //! opened with that panel alone, and the others were lost.
            if (open && m_leftClosedAsDrawer && m_leftTabs.isEmpty()) {
                m_leftTabs = m_drawerTabs;
                for (const QString& tab : m_drawerTabs) {
                    if (tab != name) {
                        m_open.insert(tab);
                        reopened << tab;
                    }
                }
            }

            m_leftClosedAsDrawer = false;

            updateTabs(m_leftTabs, m_leftCurrent, name, open);
        }

        //! parity overlay (item 2f7c)
        if (isBottomPanel(name)) {
            updateTabs(m_bottomTabs, m_bottomCurrent, name, open);
        }

        for (const QString& tab : reopened) {
            m_openChanged.send(tab);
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

    //! parity overlay (item 2f7c): the bottom panels open, in the order of their tabs, and the one shown
    QStringList bottomTabs() const { return m_bottomTabs; }
    QString bottomCurrent() const { return m_bottomCurrent; }

    void setBottomCurrent(const QString& name)
    {
        if (m_bottomCurrent == name || !m_bottomTabs.contains(name)) {
            return;
        }

        m_bottomCurrent = name;
        m_openChanged.send(name);
    }

    muse::async::Channel<QString> openChanged() const { return m_openChanged; }

    //! parity overlay (item 2f3, touch): on a screen narrower than the desktop's smallest window (1050 px,
    //! AppWindow.qml), the left frame is a drawer over the score. A tap outside it closes all its panels at
    //! once, keeping their tabs and the current one, and the drawer's button opens them again as they were.
    //! The View menu's check marks follow, as for any closed panel. A screen that becomes wide again opens
    //! the panels the drawer closed, unless a left panel was opened or closed in between.
    void closeLeftPanelsAsDrawer()
    {
        if (m_leftTabs.isEmpty()) {
            return;
        }

        m_drawerTabs = m_leftTabs;
        m_drawerCurrent = m_leftCurrent;

        for (const QString& name : m_leftTabs) {
            m_open.remove(name);
        }

        m_leftTabs.clear();
        m_leftCurrent.clear();
        m_leftClosedAsDrawer = true;

        for (const QString& name : m_drawerTabs) {
            m_openChanged.send(name);
        }
    }

    void reopenLeftPanelsAsDrawer()
    {
        if (!m_leftTabs.isEmpty()) {
            return;
        }

        m_leftTabs = m_drawerTabs.isEmpty() ? defaultLeftTabs() : m_drawerTabs;
        m_leftCurrent = m_drawerTabs.isEmpty() ? QString(PALETTES_PANEL_NAME) : m_drawerCurrent;

        for (const QString& name : m_leftTabs) {
            m_open.insert(name);
        }

        m_leftClosedAsDrawer = false;

        for (const QString& name : m_leftTabs) {
            m_openChanged.send(name);
        }
    }

    bool leftClosedAsDrawer() const { return m_leftClosedAsDrawer; }

    //! parity overlay (item 2f6, touch): where the mixer is a drawer over the score (NotationFrame.qml), a mixer
    //! the workspace keeps open, or one left open on a wider screen, isn't opened over the score at the start:
    //! it stays closed, as the left drawer does, and the workspace still keeps it open, for a wide screen,
    //! where it opens again. Opening or closing it by hand forgets that.
    //! parity overlay (item 2f7a, touch): the same for History, a drawer from the right on a narrow screen.
    void setPanelAsDrawer(const QString& name, bool asDrawer)
    {
        if (m_asDrawer.contains(name) == asDrawer) {
            return;
        }

        if (asDrawer) {
            m_asDrawer.insert(name);
        } else {
            m_asDrawer.remove(name);
        }

        if (asDrawer && isOpen(name)) {
            m_open.remove(name);
            m_closedAsDrawer.insert(name);
            if (isBottomPanel(name)) {
                updateTabs(m_bottomTabs, m_bottomCurrent, name, false);
            }
            m_openChanged.send(name);
        } else if (!asDrawer && m_closedAsDrawer.contains(name)) {
            m_open.insert(name);
            m_closedAsDrawer.remove(name);
            if (isBottomPanel(name)) {
                updateTabs(m_bottomTabs, m_bottomCurrent, name, true);
            }
            m_openChanged.send(name);
        }
    }

    void setMixerAsDrawer(bool asDrawer) { setPanelAsDrawer(MIXER_PANEL_NAME, asDrawer); }

    //! The panel the drawer's button shows first
    QString drawerCurrent() const { return m_drawerTabs.isEmpty() ? QString(PALETTES_PANEL_NAME) : m_drawerCurrent; }

    //! parity overlay (item 7e, touch): the tabs the drawer opens with, one button each at the score's edge
    QStringList drawerTabs() const { return m_drawerTabs.isEmpty() ? defaultLeftTabs() : m_drawerTabs; }

    //! The drawer opened on one of its tabs (item 7e: a tap on that tab's button)
    void reopenLeftPanelsAsDrawerOn(const QString& name)
    {
        if (!m_leftTabs.isEmpty()) {
            return;
        }

        if (drawerTabs().contains(name)) {
            m_drawerCurrent = name;
            if (m_drawerTabs.isEmpty()) {
                m_drawerTabs = defaultLeftTabs();
            }
        }

        reopenLeftPanelsAsDrawer();
    }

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

    //! parity overlay (item 2f6): the layout the workspace keeps, as the desktop's dock window keeps the
    //! notation page's docks in it (DockWindow::savePageState, under the page's name). On a narrow screen,
    //! where the drawer closed the left panels, the panels the drawer will open again are kept: the
    //! layout is the one a wide screen shows.
    struct Layout
    {
        QStringList open; //! the panels and toolbars open, other than the left ones
        QStringList leftTabs;
        QString leftCurrent;
        //! parity overlay (item 2f7c): the order of the bottom tabs (all of them also in "open") and the one shown
        QStringList bottomTabs;
        QString bottomCurrent;

        bool operator==(const Layout& other) const
        {
            return open == other.open && leftTabs == other.leftTabs && leftCurrent == other.leftCurrent
                   && bottomTabs == other.bottomTabs && bottomCurrent == other.bottomCurrent;
        }
    };

    //! parity overlay (item 2f7a): and History; (item 2f7c) and the other bottom panels. The old "Drumset
    //! tools" panel isn't kept: it opens and closes by itself, with note input on a drum staff.
    static QStringList otherPanels()
    {
        return { NOTE_INPUT_BAR_NAME, PLAYBACK_TOOLBAR_NAME, MIXER_PANEL_NAME, NOTATION_STATUSBAR_NAME, UNDO_HISTORY_PANEL_NAME,
                 TIMELINE_PANEL_NAME, PIANO_KEYBOARD_PANEL_NAME, PERCUSSION_PANEL_NAME };
    }

    static Layout defaultLayout()
    {
        return Layout { { NOTE_INPUT_BAR_NAME, PLAYBACK_TOOLBAR_NAME, NOTATION_STATUSBAR_NAME }, defaultLeftTabs(), PALETTES_PANEL_NAME };
    }

    Layout layout() const
    {
        Layout result;
        for (const QString& name : otherPanels()) {
            if (isOpen(name) || m_closedAsDrawer.contains(name)) {
                result.open << name;
            }
        }

        result.leftTabs = m_leftClosedAsDrawer ? m_drawerTabs : m_leftTabs;
        result.leftCurrent = m_leftClosedAsDrawer ? m_drawerCurrent : m_leftCurrent;

        //! parity overlay (item 2f7c): a bottom panel kept open but closed as a drawer (the mixer) stays a tab
        result.bottomTabs = m_bottomTabs;
        for (const QString& name : otherPanels()) {
            if (isBottomPanel(name) && m_closedAsDrawer.contains(name) && !result.bottomTabs.contains(name)) {
                result.bottomTabs << name;
            }
        }
        result.bottomCurrent = m_bottomCurrent.isEmpty() && !result.bottomTabs.isEmpty() ? result.bottomTabs.first()
                               : m_bottomCurrent;
        return result;
    }

    //! Shows a workspace's layout (another workspace chosen, or "Restore the default layout"). On a narrow
    //! screen with the drawer closed, the drawer stays closed and opens with the layout's left panels.
    void setLayout(const Layout& layout)
    {
        QStringList leftTabs;
        for (const QString& name : layout.leftTabs) {
            if (isLeftPanel(name) && !leftTabs.contains(name)) {
                leftTabs << name;
            }
        }

        QString leftCurrent = leftTabs.contains(layout.leftCurrent) ? layout.leftCurrent
                              : (leftTabs.isEmpty() ? QString() : leftTabs.first());

        QStringList changed = QStringList(m_open.values()) + leftTabs + otherPanels();
        changed.removeDuplicates();

        QSet<QString> open;
        for (const QString& name : otherPanels()) {
            if (layout.open.contains(name)) {
                open.insert(name);
            }
        }

        //! parity overlay (item 2f7c): the bottom tabs in the layout's order; a layout kept before them (the
        //! mixer only, in "open") gets them from "open"
        QStringList bottomTabs;
        for (const QString& name : layout.bottomTabs + layout.open) {
            if (isBottomPanel(name) && open.contains(name) && !bottomTabs.contains(name)) {
                bottomTabs << name;
            }
        }
        QString bottomCurrent = bottomTabs.contains(layout.bottomCurrent) ? layout.bottomCurrent
                                : (bottomTabs.isEmpty() ? QString() : bottomTabs.first());

        m_closedAsDrawer.clear();
        for (const QString& name : m_asDrawer) {
            if (open.contains(name)) {
                open.remove(name);
                m_closedAsDrawer.insert(name);
                updateTabs(bottomTabs, bottomCurrent, name, false);
            }
        }

        m_bottomTabs = bottomTabs;
        m_bottomCurrent = bottomCurrent;

        if (m_leftClosedAsDrawer) {
            m_drawerTabs = leftTabs;
            m_drawerCurrent = leftCurrent;
            m_leftTabs.clear();
            m_leftCurrent.clear();
        } else {
            for (const QString& name : leftTabs) {
                open.insert(name);
            }
            m_leftTabs = leftTabs;
            m_leftCurrent = leftCurrent;
        }

        m_open = open;

        for (const QString& name : changed) {
            m_openChanged.send(name);
        }
    }

private:
    static QStringList defaultLeftTabs() { return { PALETTES_PANEL_NAME, LAYOUT_PANEL_NAME, INSPECTOR_PANEL_NAME }; }

    //! A panel opened in a frame goes to the end of its tabs and is shown; the shown one closed, the first is
    //! shown (TabWidgetQuick); another one closed, the shown one stays
    static void updateTabs(QStringList& tabs, QString& current, const QString& name, bool open)
    {
        if (open) {
            if (!tabs.contains(name)) {
                tabs.append(name);
            }
            current = name;
            return;
        }

        tabs.removeAll(name);
        if (current == name || !tabs.contains(current)) {
            current = tabs.isEmpty() ? QString() : tabs.first();
        }
    }

    //! Open at the start as on the desktop's notation page: the left panels with Palettes shown, the
    //! note input bar, the playback controls and the status bar (the mixer and the other panels start
    //! closed).
    QSet<QString> m_open { PALETTES_PANEL_NAME, LAYOUT_PANEL_NAME, INSPECTOR_PANEL_NAME,
                           NOTE_INPUT_BAR_NAME, PLAYBACK_TOOLBAR_NAME, NOTATION_STATUSBAR_NAME };
    QStringList m_leftTabs = defaultLeftTabs();
    QString m_leftCurrent = PALETTES_PANEL_NAME;
    QStringList m_bottomTabs; //! parity overlay (item 2f7c)
    QString m_bottomCurrent;
    QStringList m_drawerTabs;
    QString m_drawerCurrent;
    bool m_leftClosedAsDrawer = false;
    QSet<QString> m_asDrawer; //! the panels that are drawers over the score now (the mixer, History)
    QSet<QString> m_closedAsDrawer; //! of those, the ones kept open in the workspace but closed as drawers
    muse::async::Channel<QString> m_openChanged;
    bool m_fullScreen = false;
    muse::async::Notification m_fullScreenChanged;
};
}

#endif // MU_APPSHELL_WEBPANELSSTATE_H
