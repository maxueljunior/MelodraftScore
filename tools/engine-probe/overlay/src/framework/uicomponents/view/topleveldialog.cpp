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

using namespace muse::uicomponents;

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

    //! parity overlay (item 7a2): on the web, a dialog larger than the page is fitted into it once shown, as every
    //! widget dialog is (src/web/appshell/internal/webdialogfit.cpp; it was done here for this class in item 2f7d)
    return QDialog::event(e);
}
