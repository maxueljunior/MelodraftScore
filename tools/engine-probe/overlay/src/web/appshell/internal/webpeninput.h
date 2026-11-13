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
#ifndef MU_APPSHELL_WEBPENINPUT_H
#define MU_APPSHELL_WEBPENINPUT_H

#include <QObject>
#include <QPointF>

class QWindow;

namespace mu::appshell {
//! parity overlay (item 7c, a pen on a tablet): a pen (an Apple Pencil, an S Pen) works as a mouse, as in the desktop
//! app on Windows, where Qt turns a pen into tablet events and, since no part of the app takes them, into mouse events
//! of the pen device: the tip is the left button, the side button the right one, and a pen held over the screen moves
//! the mouse. So a pen selects, drags a note to another pitch, pans the score from an empty place and shows the note
//! to be added in note input, where a finger (a touch screen's device, item 2f4) scrolls.
//! Qt for WebAssembly does the same, but with a scale factor (QT_SCALE_FACTOR, the touch scale) it places the pen
//! wrongly in every window away from the page's corner: QWasmWindow::deliverPointerEvent gives handleTabletEvent a
//! local position made by a logical function from a native one (QWindow::mapFromGlobal), so the pen landed a third of
//! the window's distance from the corner further right and down (in a dialog at 222 CSS px from the top, 74 px below
//! the pen: the fields of Project properties never got it). The global position is right. With a scale factor, the
//! pen's tablet events are taken here and given to the app as the mouse events Qt would make of them, with the local
//! position made from the global one. Without one (a desktop), nothing changes.
class WebPenInput : public QObject
{
public:
    explicit WebPenInput(QObject* parent = nullptr);

    bool eventFilter(QObject* watched, QEvent* event) override;
};
}

#endif // MU_APPSHELL_WEBPENINPUT_H
