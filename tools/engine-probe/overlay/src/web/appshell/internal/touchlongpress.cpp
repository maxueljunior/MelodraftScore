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
#include "touchlongpress.h"

#include <QGuiApplication>
#include <QQuickItem>
#include <QQuickWindow>
#include <QStyleHints>
#include <QTouchEvent>
#include <QWindow>

#include <qpa/qwindowsysteminterface.h>
#include <QtGui/private/qhighdpiscaling_p.h>

#include "log.h"

using namespace mu::appshell;

// The topmost item at this place of the window that takes the given mouse buttons, looked for as Qt Quick
// looks for the items of a press: visible and enabled items, under the place, not clipped away by a parent,
// children over their parent and later siblings over earlier ones.
static QQuickItem* topmostItemTaking(QQuickItem* item, const QPointF& scenePosition, Qt::MouseButtons buttons)
{
    if (!item->isVisible() || !item->isEnabled()) {
        return nullptr;
    }

    const bool inside = item->contains(item->mapFromScene(scenePosition));
    if (item->clip() && !inside) {
        return nullptr;
    }

    const QList<QQuickItem*> children = item->childItems();
    for (auto it = children.crbegin(); it != children.crend(); ++it) {
        if (QQuickItem* found = topmostItemTaking(*it, scenePosition, buttons)) {
            return found;
        }
    }

    return inside && (item->acceptedMouseButtons() & buttons) ? item : nullptr;
}

// A toolbar button with a menu (StyledToolBarItem, the note input bar's buttons) opens it on its own press
// and hold; a right click on top would close it again
static bool opensMenuOnHold(const QQuickItem* item)
{
    for (const QQuickItem* it = item; it; it = it->parentItem()) {
        if (it->property("hasMenu").toBool()) {
            return true;
        }
    }
    return false;
}

// Lote E of docs/TABLET.md (the mixer by a finger): a slider or a dial (the mixer's faders and knobs, Qt Quick
// Controls' Slider and Dial, with the MouseArea the tag lays over a knob and a fader's handle) is dragged, and a
// finger that drags one slowly (a fine change, or a pause before moving) stays within a tap's distance for the hold
// time. A press and hold there is the start of a drag, not a right click: none of them has a menu of its own, and
// the right click went to what lies under them (with the mixer as a drawer, the dimmed score, which closed it).
static bool isDragControl(const QQuickItem* item)
{
    for (const QQuickItem* it = item; it; it = it->parentItem()) {
        if (it->inherits("QQuickSlider") || it->inherits("QQuickDial") || it->inherits("QQuickRangeSlider")) {
            return true;
        }
    }
    return false;
}

static bool isScoreView(const QObject* object)
{
    return object->inherits("mu::notation::AbstractNotationPaintView");
}

TouchLongPress::TouchLongPress(QObject* parent)
    : QObject(parent)
{
    m_timer.setSingleShot(true);
    m_timer.setInterval(HOLD_MS);
    connect(&m_timer, &QTimer::timeout, this, &TouchLongPress::onHeld);
}

void TouchLongPress::stop()
{
    m_timer.stop();
    m_window = nullptr;
    m_pointId = -1;
}

bool TouchLongPress::eventFilter(QObject* watched, QEvent* event)
{
    const QEvent::Type type = event->type();

    // Qt Quick offers a right click's context menu event to every item under the mouse, top first, until
    // one takes it, and the score takes any it gets. So a right click on something lying over the score
    // (the drawer of a narrow screen, item 2f3) also opened the score's menu. The score's menu is for a
    // right click whose topmost taker is the score itself, as on the desktop, where nothing lies over it.
    if (type == QEvent::ContextMenu && isScoreView(watched)) {
        const QContextMenuEvent* contextMenu = static_cast<const QContextMenuEvent*>(event);
        QQuickItem* view = static_cast<QQuickItem*>(watched);
        if (contextMenu->reason() == QContextMenuEvent::Mouse && view->window()) {
            const QPointF scenePosition = view->window()->mapFromGlobal(contextMenu->globalPos());
            QQuickItem* top = topmostItemTaking(view->window()->contentItem(), scenePosition, Qt::AllButtons);
            if (top && top != view && !view->isAncestorOf(top)) {
                event->ignore();
                return true;
            }
        }
        return false;
    }

    if (type != QEvent::TouchBegin && type != QEvent::TouchUpdate && type != QEvent::TouchEnd && type != QEvent::TouchCancel) {
        return false;
    }

    // The window gets the touch first, then its items get their own copies: watch the window's only
    if (!watched->isWindowType()) {
        return false;
    }

    QTouchEvent* touch = static_cast<QTouchEvent*>(event);
    QWindow* window = static_cast<QWindow*>(watched);

    if (type == QEvent::TouchBegin) {
        stop();
        if (touch->pointCount() != 1) {
            return false;
        }
        const QEventPoint& point = touch->point(0);
        m_window = window;
        m_device = touch->pointingDevice();
        m_pointId = point.id();
        m_position = point.position();
        m_globalPosition = point.globalPosition();
        m_timer.start();
        return false;
    }

    if (!m_timer.isActive() || window != m_window) {
        return false;
    }

    // Lifted, cancelled, a second finger, or moved further than a tap may: not a press and hold
    if (type != QEvent::TouchUpdate || touch->pointCount() != 1 || touch->point(0).id() != m_pointId
        || (touch->point(0).position() - m_position).manhattanLength() > QGuiApplication::styleHints()->startDragDistance()) {
        stop();
    }

    return false;
}

void TouchLongPress::onHeld()
{
    QWindow* window = m_window;
    const QPointF position = m_position;
    const QPointF globalPosition = m_globalPosition;
    const QPointingDevice* device = m_device;
    stop();

    QQuickWindow* quickWindow = qobject_cast<QQuickWindow*>(window);
    if (!quickWindow) {
        return;
    }

    if (isDragControl(topmostItemTaking(quickWindow->contentItem(), position, Qt::AllButtons))) {
        LOGI() << "press and hold at " << position.x() << ", " << position.y() << ": a slider or a dial, being dragged";
        return;
    }

    QQuickItem* target = topmostItemTaking(quickWindow->contentItem(), position, Qt::RightButton);
    if (!target) {
        LOGI() << "press and hold at " << position.x() << ", " << position.y() << ": nothing there takes a right click";
        return;
    }
    if (opensMenuOnHold(target)) {
        LOGI() << "press and hold at " << position.x() << ", " << position.y() << ": a button that opens its own menu";
        return;
    }

    LOGI() << "press and hold at " << position.x() << ", " << position.y() << ": a right click";

    // The finger's press lets go of what it pressed, without a click; Qt then ignores the rest of this touch
    QWindowSystemInterface::handleTouchCancelEvent(window, device);

    // The platform's positions are native ones: with a scale factor (QT_SCALE_FACTOR, a touch screen), not
    // the same as Qt's
    const QPointF local = QHighDpi::toNativeLocalPosition(position, window);
    const QPointF global = QHighDpi::toNativeGlobalPosition(globalPosition, window);
    QWindowSystemInterface::handleMouseEvent(window, local, global, Qt::RightButton, Qt::RightButton, QEvent::MouseButtonPress);
    QWindowSystemInterface::handleMouseEvent(window, local, global, Qt::NoButton, Qt::RightButton, QEvent::MouseButtonRelease);
}
