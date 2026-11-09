/*
 * SPDX-License-Identifier: GPL-3.0-only
 * MuseScore-CLA-applies
 *
 * MuseScore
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

#include "topleveldialog.h"

#include <QWindow>

#ifdef Q_OS_WASM
#include <QLayout>
#include <QScreen>

#include <algorithm>
#endif

using namespace muse::uicomponents;

#ifdef Q_OS_WASM
//! parity overlay (item 2f7d): the Master palette is 878 by about 590 px, wider than a tablet's screen in the
//! web's units (an iPad at the touch scale of item 2f4 is 585 by 843 upright, 843 by 586 on its side), and Qt for
//! WebAssembly doesn't keep a window's size inside the page. On Windows the dialog is restored inside the screen
//! (QWidget::restoreGeometry); here, after the dialog has placed itself, it is made no larger than the page and
//! moved inside it, so its title bar and its close button stay in reach. On a desktop window it fits as it is.
static void fitIntoScreen(QWidget* dialog)
{
    const QScreen* screen = dialog->screen();
    if (!screen) {
        return;
    }

    const QRect available = screen->availableGeometry();
    const QSize frameExtra = dialog->frameGeometry().size() - dialog->size();
    const QSize room = available.size() - frameExtra;
    if (dialog->width() > room.width() || dialog->height() > room.height()) {
        //! its contents ask for more than the page has (about 750 px wide at the tablet's scale): the layout no
        //! longer holds the dialog at that minimum, so the window fits and its contents are cut on the right
        if (dialog->layout()) {
            dialog->layout()->setSizeConstraint(QLayout::SetNoConstraint);
        }
        dialog->setMinimumSize(0, 0);
    }
    const QSize size = dialog->size().boundedTo(room).expandedTo(dialog->minimumSize());
    if (size != dialog->size()) {
        dialog->resize(size);
    }

    const QRect frame = dialog->frameGeometry();
    const int x = std::clamp(frame.x(), available.left(), std::max(available.left(), available.right() + 1 - frame.width()));
    const int y = std::clamp(frame.y(), available.top(), std::max(available.top(), available.bottom() + 1 - frame.height()));
    if (x != frame.x() || y != frame.y()) {
        dialog->move(x, y);
    }
}

#endif

TopLevelDialog::TopLevelDialog(QWidget* parent)
    : QDialog(parent), muse::Contextable(muse::iocCtxForQWidget(this))
{
    setWindowFlag(Qt::WindowContextHelpButtonHint, false);

#ifdef Q_OS_MAC
    setWindowFlags(Qt::Tool);
#endif

#ifdef Q_OS_WASM
    //! parity overlay (item 2f7d of docs/PARIDADE.md, View > Master palette): on Windows a dialog whose transient
    //! parent is the main window is owned by it and stays above it, so the non-modal Master palette stays in front
    //! when the score is clicked, and when a palette cell is applied (PaletteWidget activates the main window).
    //! Qt for WebAssembly keeps a window above its transient parent only when it is modal or a tool window
    //! (QWasmWindow::shouldBeAboveTransientParentFlags), so a non-modal dialog went behind the score. As a tool
    //! window, as on macOS here, it keeps its title bar and stays above the main window; modal dialogs were already.
    setWindowFlag(Qt::Tool, true);
#endif
}

bool TopLevelDialog::event(QEvent* e)
{
#ifndef Q_OS_MAC
    if (e->type() == QEvent::Show) {
        windowHandle()->setTransientParent(mainWindow()->qWindow());
    }
#endif

#ifdef Q_OS_WASM
    const bool result = QDialog::event(e);
    if (e->type() == QEvent::Show) {
        //! after the subclass's showEvent (the Master palette restores its saved geometry there)
        fitIntoScreen(this);
    }
    return result;
#else
    return QDialog::event(e);
#endif
}
