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
#ifndef MU_APPSHELL_WEBTOUCHBARMODEL_H
#define MU_APPSHELL_WEBTOUCHBARMODEL_H

#include <QObject>
#include <QString>

namespace mu::appshell {
//! parity overlay (item 2f5, touch): the touch bar of NotationFrame.qml, keys for writing without a
//! physical keyboard (the note letters, the arrows, Esc and Undo).
//!
//! A key of the bar is pressed as the platform presses a key of the keyboard: QWasmWindow::processKey
//! hands the key, its modifiers and its text to QWindowSystemInterface::handleKeyEvent with no window
//! (the focus window), and so does pressKey. So the key goes the same way as one of the keyboard: the
//! shortcuts first (A is "note-a", Right "next-chord", Ctrl+Z "undo"...), after the focused item's
//! ShortcutOverride (a text being edited takes the letters and the arrows), then the focused item.
class WebTouchBarModel : public QObject
{
    Q_OBJECT

    //! Shown when the page asks for it (NOTAVIA_TOUCH_BAR=1, given by distr/touchinput.js on a touch screen)
    Q_PROPERTY(bool isOpen READ isOpen CONSTANT)

    //! Tablet layout (2026-11-14, touch only): the width, in the window's logical pixels, that the page's own buttons
    //! take at the right end of the menu bar's row (NOTAVIA_PAGE_BAR, given by site/index.html on a touch screen,
    //! where the page's bar is no longer a row of its own above the app). 0 elsewhere: the desktop is unchanged.
    Q_PROPERTY(int pageBarWidth READ pageBarWidth CONSTANT)

public:
    explicit WebTouchBarModel(QObject* parent = nullptr);

    bool isOpen() const;
    int pageBarWidth() const;

    //! A press and a release of the key, with Qt's key code, modifiers and the text the browser gives it
    Q_INVOKABLE void pressKey(int key, int modifiers, const QString& text);
};
}

#endif // MU_APPSHELL_WEBTOUCHBARMODEL_H
