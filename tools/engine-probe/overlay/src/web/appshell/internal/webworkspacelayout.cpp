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
#include "webworkspacelayout.h"

#include <QJsonArray>
#include <QJsonDocument>
#include <QJsonObject>

#include "log.h"

using namespace mu::appshell;
using namespace muse;

//! The desktop's notation page (NotationPage.qml, objectName "Notation"), whose layout the workspace keeps
static const QString NOTATION_PAGE_NAME("Notation");

//! Marks the web's form of the layout, so that a desktop layout (KDDockWidgets' JSON) is never read as one
static const QString WEB_LAYOUT_KEY("webPanels");

WebWorkspaceLayout& WebWorkspaceLayout::instance()
{
    static WebWorkspaceLayout layout;
    return layout;
}

QByteArray WebWorkspaceLayout::toJson(const WebPanelsState::Layout& layout)
{
    QJsonObject panels;
    panels["open"] = QJsonArray::fromStringList(layout.open);
    panels["leftTabs"] = QJsonArray::fromStringList(layout.leftTabs);
    panels["leftCurrent"] = layout.leftCurrent;
    //! parity overlay (item 2f7c): the bottom frame's tabs, when there are any
    if (!layout.bottomTabs.isEmpty()) {
        panels["bottomTabs"] = QJsonArray::fromStringList(layout.bottomTabs);
        panels["bottomCurrent"] = layout.bottomCurrent;
    }

    QJsonObject obj;
    obj[WEB_LAYOUT_KEY] = panels;

    return QJsonDocument(obj).toJson(QJsonDocument::Compact);
}

bool WebWorkspaceLayout::fromJson(const QByteArray& json, WebPanelsState::Layout& layout)
{
    const QJsonObject panels = QJsonDocument::fromJson(json).object().value(WEB_LAYOUT_KEY).toObject();
    if (panels.isEmpty()) {
        return false;
    }

    layout = WebPanelsState::Layout();
    for (const QJsonValue& v : panels.value("open").toArray()) {
        layout.open << v.toString();
    }
    for (const QJsonValue& v : panels.value("leftTabs").toArray()) {
        layout.leftTabs << v.toString();
    }
    layout.leftCurrent = panels.value("leftCurrent").toString();
    for (const QJsonValue& v : panels.value("bottomTabs").toArray()) {
        layout.bottomTabs << v.toString();
    }
    layout.bottomCurrent = panels.value("bottomCurrent").toString();

    return true;
}

void WebWorkspaceLayout::init()
{
    //! As DockWindow::restorePageState: the layout is read when the page opens, and again when it changes in
    //! the workspace (another workspace chosen; UiArrangement notifies the page's state then)
    ValNt<QByteArray> state = uiConfiguration()->pageState(NOTATION_PAGE_NAME);
    state.notification.onNotify(this, [this]() {
        if (!m_busy) {
            showStoredLayout();
        }
    });

    showStoredLayout();

    WebPanelsState::instance().openChanged().onReceive(this, [this](const QString&) {
        if (!m_busy) {
            storeLayout();
        }
    });
}

void WebWorkspaceLayout::showStoredLayout()
{
    const QByteArray stored = uiConfiguration()->pageState(NOTATION_PAGE_NAME).val;

    //! No layout in the workspace (a new one, or one restored to the default): the page's own, as the
    //! desktop's dock window shows the docks as NotationPage.qml declares them
    WebPanelsState::Layout layout = WebPanelsState::defaultLayout();
    if (!stored.isEmpty() && !fromJson(stored, layout)) {
        LOGW() << "the workspace's layout of the notation page is not the web's; the default is shown";
        layout = WebPanelsState::defaultLayout();
    }

    if (WebPanelsState::instance().layout() == layout) {
        return;
    }

    LOGI() << "the workspace's layout: " << toJson(layout).toStdString();

    m_busy = true;
    WebPanelsState::instance().setLayout(layout);
    m_busy = false;
}

void WebWorkspaceLayout::storeLayout()
{
    const WebPanelsState::Layout layout = WebPanelsState::instance().layout();
    const QByteArray json = toJson(layout);
    const QByteArray stored = uiConfiguration()->pageState(NOTATION_PAGE_NAME).val;

    if (json == stored) {
        return;
    }

    //! Nothing stored means the default layout: a workspace isn't written only to say so
    if (stored.isEmpty() && layout == WebPanelsState::defaultLayout()) {
        return;
    }

    m_busy = true;
    uiConfiguration()->setPageState(NOTATION_PAGE_NAME, json);
    m_busy = false;
}

void WebWorkspaceLayout::restoreDefaultLayout()
{
    //! As DockWindow::restoreDefaultLayout: the page's layout in the workspace is emptied, and the page
    //! shows its docks as it declares them. The workspace stays the same one.
    m_busy = true;
    if (!uiConfiguration()->pageState(NOTATION_PAGE_NAME).val.isEmpty()) {
        uiConfiguration()->setPageState(NOTATION_PAGE_NAME, QByteArray());
    }
    WebPanelsState::instance().setLayout(WebPanelsState::defaultLayout());
    m_busy = false;
}
