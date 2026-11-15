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
import QtQuick

import Muse.Ui
import Muse.UiComponents

Column {
    id: root

    default property alias contentData: sectionContent.data

    width: parent.width
    spacing: 18

    property alias title: titleLabel.text
    //! parity overlay (lote C of docs/TABLET.md, a touch screen): where the section is narrower than the two columns
    //! of a label and its control (2 × 208 + 12: an Android tablet upright), the two columns share the width there is,
    //! so a label and its control stay side by side (the label wraps to two lines, as it may in the tag) and nothing
    //! is cut at the right. With a mouse, or where the page is wide enough, 208 as in the tag.
    readonly property bool webTouch: typeof (webTouchTarget) !== "undefined" && webTouchTarget > 0
    property int columnWidth: webTouch && width > 0 && width < 2 * 208 + columnSpacing
                              ? Math.max(120, Math.floor((width - columnSpacing) / 2)) : 208
    property int columnSpacing: 12
    property int rowSpacing: 12

    property int navigationOrderStart: 0
    property NavigationPanel navigation: NavigationPanel {
        name: root.title
        direction: NavigationPanel.Vertical
        accessible.name: root.title
        enabled: root.enabled && root.visible

        onActiveChanged: function(active) {
            if (active) {
                root.forceActiveFocus()
            }
        }
    }

    StyledTextLabel {
        id: titleLabel
        font: ui.theme.bodyBoldFont
    }

    Column {
        id: sectionContent
        width: parent.width
        spacing: root.rowSpacing
    }
}
