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
#ifndef MU_APPSHELL_TOUCHLONGPRESS_H
#define MU_APPSHELL_TOUCHLONGPRESS_H

#include <QObject>
#include <QPointF>
#include <QPointer>
#include <QTimer>

class QWindow;
class QPointingDevice;

namespace mu::appshell {
//! parity overlay (item 2f4, touch): a finger pressed and held still is a right click, as on a touch screen
//! of Windows, Android or iPadOS, so the right-click menus (the score's, a palette's, a tab's) open
//! without a mouse. The desktop app has no touch layer of its own, and Qt for WebAssembly turns a finger into
//! touch events only.
//! After the hold time, if something under the finger takes the right button and is not a toolbar button that
//! opens its own menu on a press and hold (at 250 ms, main.cpp), the touch is cancelled (whatever the finger
//! pressed lets go, without a click) and a right press and release go to the window at that place, as a mouse
//! sends them: the item gets its right click, and Qt its context menu event. Anywhere else nothing happens, and
//! the finger goes on as before.
//! It also keeps the score's context menu to right clicks on the score itself (see eventFilter).
class TouchLongPress : public QObject
{
public:
    explicit TouchLongPress(QObject* parent = nullptr);

    //! Longer than a tap, and than the 250 ms of the toolbar's own press and hold (main.cpp)
    static constexpr int HOLD_MS = 500;

    bool eventFilter(QObject* watched, QEvent* event) override;

private:
    void onHeld();
    void stop();

    QTimer m_timer;
    QPointer<QWindow> m_window;
    const QPointingDevice* m_device = nullptr;
    QPointF m_position; // in the window
    QPointF m_globalPosition;
    int m_pointId = -1;
};
}

#endif // MU_APPSHELL_TOUCHLONGPRESS_H
