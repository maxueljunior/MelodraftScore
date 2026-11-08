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
#include "uicomponents/qml/Muse/UiComponents/abstractmenumodel.h"

namespace mu::appshell {
//! Which of the web shell's panels are open, for NotationFrame.qml (see WebPanelsState).
class WebPanelsModel : public QObject, public muse::async::Asyncable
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

public:
    explicit WebPanelsModel(QObject* parent = nullptr);

    bool isMixerOpen() const;
    bool isStatusBarOpen() const;
    QStringList leftTabs() const;
    QString leftCurrent() const;
    bool isNoteInputBarOpen() const;
    bool isPlaybackToolBarOpen() const;
    QString drawerCurrent() const;

    //! A click on a tab
    Q_INVOKABLE void setLeftCurrent(const QString& name);

    //! parity overlay (item 2f3, touch): the drawers of narrow screens (see WebPanelsState)
    Q_INVOKABLE void closeLeftPanelsAsDrawer();
    Q_INVOKABLE void reopenLeftPanelsAsDrawer();
    //! A screen that became wide again: the panels the drawer closed open again
    Q_INVOKABLE void reopenLeftPanelsClosedAsDrawer();
    Q_INVOKABLE void closePanel(const QString& name);
    //! parity overlay (item 2f6, touch): the mixer is a drawer over the score (see WebPanelsState)
    Q_INVOKABLE void setMixerAsDrawer(bool asDrawer);

signals:
    void openChanged();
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
