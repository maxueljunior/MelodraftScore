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
#ifndef MU_APPSHELL_WEBDIALOGFIT_H
#define MU_APPSHELL_WEBDIALOGFIT_H

#include <QObject>

class QDialog;

namespace mu::appshell {
//! parity overlay (item 7a2 of docs/PARIDADE.md, the dialogs on a tablet): every widget dialog (a QDialog: Style,
//! Staff/Part properties, Page settings, Measure properties, Transpose, Measures per system, the Master palette,
//! Special characters and the others) is kept inside the page. On Windows a dialog larger than the screen is
//! restored inside it, and the screen is larger than any of them; Qt for WebAssembly keeps a window where it is
//! asked to be, and a tablet's page is smaller than these dialogs at the touch scale (Style asks for 962 by 832
//! logical px, and an iPad upright has about 547 by 760): their right half, OK, Cancel and the close button were
//! off the page, out of a finger's reach.
//! Once the dialog is on the page (its frame, Qt's title bar drawn in the page, is measured from the page only
//! then), a dialog larger than the page is made as large as the page, and its content (its layout, moved into a
//! QScrollArea) scrolls inside it: with a finger on a touch screen (QScroller), with the wheel and the scroll bars
//! anywhere. A dialog that fits is only moved inside the page. On a desktop screen every dialog fits: nothing
//! changes there.
class WebDialogFit : public QObject
{
public:
    explicit WebDialogFit(QObject* parent = nullptr);

    bool eventFilter(QObject* watched, QEvent* event) override;

    //! The dialog no larger than the page, and inside it
    static void fit(QDialog* dialog);
};
}

#endif // MU_APPSHELL_WEBDIALOGFIT_H
