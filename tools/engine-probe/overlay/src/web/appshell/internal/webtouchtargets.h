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

#ifndef MU_APPSHELL_WEBTOUCHTARGETS_H
#define MU_APPSHELL_WEBTOUCHTARGETS_H

#include <QObject>
#include <QPointer>

class QAbstractSpinBox;
class QWidget;

namespace mu::appshell {
//! parity overlay (item 7a4 of docs/PARIDADE.md, the dialogs on a tablet): the small targets inside the widget
//! dialogs, at a finger's size on a touch screen (the criterion of item 4a: 44 CSS px, the iOS point and the Android
//! dp). Nothing of this happens on a desktop screen, where the filter isn't installed.
//! - A check box or a radio button (QCheckBox, QRadioButton) is at least as high as a finger's target, and a press
//!   anywhere on it is a press on its box: Qt takes only the box and the text's own rectangle (SE_CheckBoxClickRect,
//!   20 logical px high, 30 CSS px at the touch scale 1.5).
//! - A button (OK, Cancel, Reset, a tool button: 28 logical px, 42 CSS px) and a number field (26, 39 CSS px) are at
//!   least as high as a finger's target too (the criterion names the dialogs' buttons).
//! - A number field (QSpinBox, QDoubleSpinBox) keeps its arrows (about 14 by 12 logical px), and, while a finger
//!   is editing it (it has the focus), two larger buttons beside it step its value down and up, as its arrows do.
//!   The arrows can't be larger inside the field without making every field wider (a dialog's fields are often
//!   50 to 100 logical px wide, set in its layout), so the larger ones are shown only beside the one being edited.
//! The QML dialogs do the same in their own components (CheckBox.qml, RoundedRadioButton.qml and
//! IncrementalPropertyControl.qml, with the context property webTouchTarget set by appshellmodule.cpp).
class WebTouchTargets : public QObject
{
public:
    explicit WebTouchTargets(QObject* parent = nullptr);

    bool eventFilter(QObject* watched, QEvent* event) override;

    //! Whether the page said it is a touch screen (distr/touchinput.js): the touch scale, or the touch bar
    static bool isTouchScreen();

    //! A finger's target in logical px (44 CSS px at the touch scale), or 0 on a desktop screen
    static int touchTarget();

    //! Lote D of docs/TABLET.md: on a touch screen, the lists, trees and plain scroll areas of a widget dialog move
    //! with a finger (WebDialogFit::grabFinger) and their rows are a finger's target high (done also on each one's
    //! Polish)
    static void touchLists(QWidget* window);

    //! The page's checks (keys/targets-check.mjs): every target of the shown windows, with the size a finger has,
    //! logged as JSON ("parity targets: {...}"). With labels, also the texts shown.
    static void dump(bool labels);

private:
    bool remapPress(QWidget* button, QEvent* event);
    void showStepper(QAbstractSpinBox* spinBox);
    void hideStepper();
    void placeStepper();

    QPointer<QAbstractSpinBox> m_spinBox;
    QPointer<QWidget> m_stepper;
    bool m_remapping = false;
};
}

#endif // MU_APPSHELL_WEBTOUCHTARGETS_H
