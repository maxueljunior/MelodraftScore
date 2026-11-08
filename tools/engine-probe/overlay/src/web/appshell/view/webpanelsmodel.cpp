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
#include "webpanelsmodel.h"

#include "../appshelltypes.h"
#include "../internal/webpanelsstate.h"

using namespace mu::appshell;
using namespace muse;
using namespace muse::actions;
using namespace muse::ui;
using namespace muse::uicomponents;

// The same code and title as DockPanelView's menu, so the action is the one the desktop dispatches.
static const ActionCode SET_DOCK_OPEN_ACTION_CODE("dock-set-open");

WebPanelsModel::WebPanelsModel(QObject* parent)
    : QObject(parent), muse::Contextable(muse::iocCtxForQmlObject(this))
{
    WebPanelsState::instance().openChanged().onReceive(this, [this](const QString&) {
        emit openChanged();
    });

    //! parity overlay (item 2f7b)
    configuration()->isNotationNavigatorVisibleChanged().onNotify(this, [this]() {
        emit isNavigatorVisibleChanged();
    });
    brailleConfiguration()->braillePanelEnabledChanged().onNotify(this, [this]() {
        emit isBraillePanelVisibleChanged();
    });
}

bool WebPanelsModel::isMixerOpen() const
{
    return WebPanelsState::instance().isOpen(MIXER_PANEL_NAME);
}

bool WebPanelsModel::isStatusBarOpen() const
{
    return WebPanelsState::instance().isOpen(NOTATION_STATUSBAR_NAME);
}

QStringList WebPanelsModel::leftTabs() const
{
    return WebPanelsState::instance().leftTabs();
}

QString WebPanelsModel::leftCurrent() const
{
    return WebPanelsState::instance().leftCurrent();
}

bool WebPanelsModel::isNoteInputBarOpen() const
{
    return WebPanelsState::instance().isOpen(NOTE_INPUT_BAR_NAME);
}

bool WebPanelsModel::isPlaybackToolBarOpen() const
{
    return WebPanelsState::instance().isOpen(PLAYBACK_TOOLBAR_NAME);
}

void WebPanelsModel::setLeftCurrent(const QString& name)
{
    WebPanelsState::instance().setLeftCurrent(name);
}

QString WebPanelsModel::drawerCurrent() const
{
    return WebPanelsState::instance().drawerCurrent();
}

void WebPanelsModel::closeLeftPanelsAsDrawer()
{
    WebPanelsState::instance().closeLeftPanelsAsDrawer();
}

void WebPanelsModel::reopenLeftPanelsAsDrawer()
{
    WebPanelsState::instance().reopenLeftPanelsAsDrawer();
}

void WebPanelsModel::reopenLeftPanelsClosedAsDrawer()
{
    if (WebPanelsState::instance().leftClosedAsDrawer()) {
        WebPanelsState::instance().reopenLeftPanelsAsDrawer();
    }
}

void WebPanelsModel::closePanel(const QString& name)
{
    WebPanelsState::instance().setOpen(name, false);
}

void WebPanelsModel::setMixerAsDrawer(bool asDrawer)
{
    WebPanelsState::instance().setMixerAsDrawer(asDrawer);
}

bool WebPanelsModel::isHistoryOpen() const
{
    return WebPanelsState::instance().isOpen(UNDO_HISTORY_PANEL_NAME);
}

void WebPanelsModel::setHistoryAsDrawer(bool asDrawer)
{
    WebPanelsState::instance().setPanelAsDrawer(UNDO_HISTORY_PANEL_NAME, asDrawer);
}

void WebPanelsModel::init()
{
    globalContext()->currentNotationChanged().onNotify(this, [this]() {
        emit hasNotationChanged();
    });
    emit hasNotationChanged();
}

bool WebPanelsModel::hasNotation() const
{
    return globalContext() && globalContext()->currentNotation() != nullptr;
}

bool WebPanelsModel::isNavigatorVisible() const
{
    return configuration()->isNotationNavigatorVisible();
}

bool WebPanelsModel::isBraillePanelVisible() const
{
    return brailleConfiguration()->braillePanelEnabled();
}

WebDockMenuModel::WebDockMenuModel(QObject* parent)
    : AbstractMenuModel(parent)
{
}

QString WebDockMenuModel::panelName() const
{
    return m_panelName;
}

void WebDockMenuModel::setPanelName(const QString& name)
{
    if (m_panelName == name) {
        return;
    }

    m_panelName = name;
    emit panelNameChanged();

    //! parity overlay (item 2f1): Close carries the panel's name, and the left frame's menu follows its current tab
    load();
}

AbstractMenuModel* WebDockMenuModel::customMenuModel() const
{
    return m_customMenuModel;
}

void WebDockMenuModel::setCustomMenuModel(AbstractMenuModel* model)
{
    if (m_customMenuModel == model) {
        return;
    }

    //! parity overlay (item 2f1): the title bar's menu changes panels, so the old one is let go
    if (m_customMenuModel) {
        disconnect(m_customMenuModel, nullptr, this, nullptr);
    }

    m_customMenuModel = model;

    if (model) {
        connect(model, &AbstractMenuModel::itemsChanged, this, [this]() {
            load();
        });

        connect(model, &AbstractMenuModel::destroyed, this, [this]() {
            m_customMenuModel = nullptr;
        });
    }

    emit customMenuModelChanged();
    load();
}

void WebDockMenuModel::load()
{
    AbstractMenuModel::load();

    MenuItemList items;

    if (m_customMenuModel && m_customMenuModel->rowCount() > 0) {
        items << m_customMenuModel->items();
        items << makeSeparator();
    }

    MenuItem* closeItem = new MenuItem(this);
    closeItem->setId(QString::fromStdString(SET_DOCK_OPEN_ACTION_CODE));

    UiAction action;
    action.code = SET_DOCK_OPEN_ACTION_CODE;
    action.title = TranslatableString("appshell/dock", "Close");
    closeItem->setAction(action);

    UiActionState state;
    state.enabled = true;
    closeItem->setState(state);
    closeItem->setArgs(ActionData::make_arg2<QString, bool>(m_panelName, false));

    items << closeItem;

    setItems(items);
}
