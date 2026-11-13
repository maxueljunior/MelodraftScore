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
#ifndef MU_APPSHELL_WEBPANELSMODEL_H
#define MU_APPSHELL_WEBPANELSMODEL_H

#include <QObject>
#include <QStringList>

#include "async/asyncable.h"
#include "modularity/ioc.h"
#include "uicomponents/qml/Muse/UiComponents/abstractmenumodel.h"
#include "actions/iactionsdispatcher.h"
#include "braille/ibrailleconfiguration.h"
#include "context/iglobalcontext.h"
#include "notationscene/inotationsceneconfiguration.h"
#include "../iappshellconfiguration.h"

namespace mu::appshell {
//! Which of the web shell's panels are open, for NotationFrame.qml (see WebPanelsState).
class WebPanelsModel : public QObject, public muse::Contextable, public muse::async::Asyncable
{
    Q_OBJECT

    Q_PROPERTY(bool isMixerOpen READ isMixerOpen NOTIFY openChanged)
    Q_PROPERTY(bool isStatusBarOpen READ isStatusBarOpen NOTIFY openChanged)
    //! parity overlay (item 2f1): the left panels' tabs, and the two toolbars
    Q_PROPERTY(QStringList leftTabs READ leftTabs NOTIFY openChanged)
    Q_PROPERTY(QString leftCurrent READ leftCurrent NOTIFY openChanged)
    Q_PROPERTY(bool isNoteInputBarOpen READ isNoteInputBarOpen NOTIFY openChanged)
    Q_PROPERTY(bool isPlaybackToolBarOpen READ isPlaybackToolBarOpen NOTIFY openChanged)
    //! parity overlay (item 2f3, touch): the panel the left drawer's button shows first
    Q_PROPERTY(QString drawerCurrent READ drawerCurrent NOTIFY openChanged)
    //! parity overlay (item 7e, touch): the tabs the drawer opens with, a button each at the score's edge
    Q_PROPERTY(QStringList drawerTabs READ drawerTabs NOTIFY openChanged)
    //! parity overlay (item 2f7a): History, at the right of the score
    Q_PROPERTY(bool isHistoryOpen READ isHistoryOpen NOTIFY openChanged)
    //! parity overlay (item 2f7b): the Navigator and the Braille panel, which the score view shows, as the
    //! desktop's NotationPageModel::isNavigatorVisible and isBraillePanelVisible (settings, not dock panels)
    Q_PROPERTY(bool isNavigatorVisible READ isNavigatorVisible NOTIFY isNavigatorVisibleChanged)
    Q_PROPERTY(bool isBraillePanelVisible READ isBraillePanelVisible NOTIFY isBraillePanelVisibleChanged)

    //! parity overlay (item 2f7c): the bottom panels' tabs (Mixer, Piano keyboard, Timeline, Percussion) and
    //! the old "Drumset tools" panel under them
    Q_PROPERTY(QStringList bottomTabs READ bottomTabs NOTIFY openChanged)
    Q_PROPERTY(QString bottomCurrent READ bottomCurrent NOTIFY openChanged)
    Q_PROPERTY(bool isDrumsetOpen READ isDrumsetOpen NOTIFY openChanged)

    muse::GlobalInject<IAppShellConfiguration> configuration;
    muse::GlobalInject<braille::IBrailleConfiguration> brailleConfiguration;
    muse::GlobalInject<notation::INotationSceneConfiguration> notationSceneConfiguration;

    //! parity overlay (item 2f7a): whether a score is open, for the Selection filter (NotationFrame.qml)
    Q_PROPERTY(bool hasNotation READ hasNotation NOTIFY hasNotationChanged)
    muse::ContextInject<context::IGlobalContext> globalContext = { this };
    muse::ContextInject<muse::actions::IActionsDispatcher> dispatcher = { this };

public:
    explicit WebPanelsModel(QObject* parent = nullptr);

    bool isMixerOpen() const;
    bool isStatusBarOpen() const;
    QStringList leftTabs() const;
    QString leftCurrent() const;
    bool isNoteInputBarOpen() const;
    bool isPlaybackToolBarOpen() const;
    QString drawerCurrent() const;
    QStringList drawerTabs() const;
    bool isHistoryOpen() const;
    bool isNavigatorVisible() const;
    bool isBraillePanelVisible() const;
    bool hasNotation() const;
    QStringList bottomTabs() const;
    QString bottomCurrent() const;
    bool isDrumsetOpen() const;

    //! Called by NotationFrame.qml when it is complete (the model's context is known then)
    Q_INVOKABLE void init();

    //! A click on a tab
    Q_INVOKABLE void setLeftCurrent(const QString& name);
    Q_INVOKABLE void setBottomCurrent(const QString& name);

    //! parity overlay (item 2f3, touch): the drawers of narrow screens (see WebPanelsState)
    Q_INVOKABLE void closeLeftPanelsAsDrawer();
    Q_INVOKABLE void reopenLeftPanelsAsDrawer();
    //! parity overlay (item 7e, touch): the drawer opened on the tab whose button was tapped
    Q_INVOKABLE void reopenLeftPanelsAsDrawerOn(const QString& name);
    //! parity overlay (item 7e, touch): the drawer's "Add/remove instruments" button, the desktop's action
    //! "instruments" (the I key, and Add > New instrument in the Layout panel)
    Q_INVOKABLE void addInstruments();
    //! A screen that became wide again: the panels the drawer closed open again
    Q_INVOKABLE void reopenLeftPanelsClosedAsDrawer();
    Q_INVOKABLE void closePanel(const QString& name);
    //! parity overlay (item 2f6, touch): the mixer is a drawer over the score (see WebPanelsState)
    Q_INVOKABLE void setMixerAsDrawer(bool asDrawer);
    //! parity overlay (item 2f7a, touch): History is a drawer from the right on a narrow screen
    Q_INVOKABLE void setHistoryAsDrawer(bool asDrawer);

signals:
    void openChanged();
    void isNavigatorVisibleChanged();
    void isBraillePanelVisibleChanged();
    void hasNotationChanged();

private:
    //! parity overlay (item 2f7c): the desktop's NotationPageModel opens and closes the Percussion panel and the
    //! old Drumset tools by themselves (on a drum staff); the web page doesn't use that model (its toggles
    //! would go to a dock window the web hasn't), so this does the same with the web's panels
    void onNotationChanged();
    void scheduleUpdateDrumsetPanelVisibility();
    void doUpdateDrumsetPanelVisibility();
    void scheduleUpdatePercussionPanelVisibility();
    void doUpdatePercussionPanelVisibility();

    bool m_updateDrumsetPanelVisibilityScheduled = false;
    bool m_updatePercussionPanelVisibilityScheduled = false;
};

//! The menu of a panel's tab: the panel's own items, then Close, as DockPanelView's menu on the
//! desktop. "Undock" is left out: the web shell's panels can't float.
class WebDockMenuModel : public muse::uicomponents::AbstractMenuModel
{
    Q_OBJECT

    Q_PROPERTY(QString panelName READ panelName WRITE setPanelName NOTIFY panelNameChanged)
    Q_PROPERTY(muse::uicomponents::AbstractMenuModel * customMenuModel READ customMenuModel WRITE setCustomMenuModel NOTIFY customMenuModelChanged)

public:
    explicit WebDockMenuModel(QObject* parent = nullptr);

    QString panelName() const;
    void setPanelName(const QString& name);

    muse::uicomponents::AbstractMenuModel* customMenuModel() const;
    void setCustomMenuModel(muse::uicomponents::AbstractMenuModel* model);

    Q_INVOKABLE void load() override;

signals:
    void panelNameChanged();
    void customMenuModelChanged();

private:
    QString m_panelName;
    muse::uicomponents::AbstractMenuModel* m_customMenuModel = nullptr;
};
}

#endif // MU_APPSHELL_WEBPANELSMODEL_H
