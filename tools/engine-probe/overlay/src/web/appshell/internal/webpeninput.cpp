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
#include "webpeninput.h"

#include <QTabletEvent>
#include <QWindow>

#include <qpa/qwindowsysteminterface.h>
#include <QtGui/private/qhighdpiscaling_p.h>

#include "log.h"

using namespace mu::appshell;

WebPenInput::WebPenInput(QObject* parent)
    : QObject(parent)
{
}

bool WebPenInput::eventFilter(QObject* watched, QEvent* event)
{
    const QEvent::Type type = event->type();
    if (type != QEvent::TabletPress && type != QEvent::TabletMove && type != QEvent::TabletRelease) {
        return false;
    }

    // The window gets the pen's event (and a popup open over another window gets it first); a window only
    if (!watched->isWindowType()) {
        return false;
    }

    QWindow* window = static_cast<QWindow*>(watched);
    if (!QHighDpiScaling::isActive()) {
        return false;
    }

    QTabletEvent* tablet = static_cast<QTabletEvent*>(event);
    const QPointF global = tablet->globalPosition();
    const QPointF local = window->mapFromGlobal(global);

    const QEvent::Type mouseType = type == QEvent::TabletPress ? QEvent::MouseButtonPress
                                   : type == QEvent::TabletRelease ? QEvent::MouseButtonRelease
                                   : QEvent::MouseMove;

    if (type != QEvent::TabletMove) {
        LOGI() << "pen: " << (type == QEvent::TabletPress ? "press" : "release") << " of button " << int(tablet->button())
               << " at " << local.x() << ", " << local.y() << " (Qt's place " << tablet->position().x() << ", "
               << tablet->position().y() << "), as the mouse";
    }

    // Taken: Qt makes no mouse event of it (QGuiApplicationPrivate::processTabletEvent), this one does, at the right
    // place. The platform's positions are native ones, with the scale factor.
    tablet->accept();
    QWindowSystemInterface::handleMouseEvent(window, static_cast<ulong>(tablet->timestamp()), tablet->pointingDevice(),
                                             QHighDpi::toNativeLocalPosition(local, window),
                                             QHighDpi::toNativeGlobalPosition(global, window),
                                             tablet->buttons(), tablet->button(), mouseType, tablet->modifiers());
    return true;
}
