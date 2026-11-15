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

import Muse.UiComponents

Row {
    id: root

    property alias isOpened: comboBox.isOpened

    property alias title: titleLabel.text

    //! parity overlay (lote C of docs/TABLET.md): where a section sets no column width (Note input's first section)
    //! and, on a touch screen, the section is narrower than the label and the control at 208 each, they share its
    //! width (as BaseSection.columnWidth does). With a mouse, 208 as in the tag.
    readonly property bool webTouch: typeof (webTouchTarget) !== "undefined" && webTouchTarget > 0
    readonly property real webAvailableWidth: root.parent ? root.parent.width : 0
    property real columnWidth: webTouch && webAvailableWidth > 0 && webAvailableWidth < 2 * 208 + spacing
                               ? Math.max(120, Math.floor((webAvailableWidth - spacing) / 2)) : 208

    property alias currentIndex: comboBox.currentIndex
    property alias currentValue: comboBox.currentValue
    property alias model: comboBox.model
    property alias control: comboBox

    property alias navigation: comboBox.navigation

    signal valueEdited(int newIndex, var newValue)

    spacing: 12

    function indexOfValue(value) {
        return comboBox.indexOfValue(value)
    }

    StyledTextLabel {
        id: titleLabel

        width: root.columnWidth
        anchors.verticalCenter: parent.verticalCenter

        horizontalAlignment: Qt.AlignLeft
        wrapMode: Text.WordWrap
        maximumLineCount: 2
    }

    StyledDropdown {
        id: comboBox

        width: root.columnWidth

        navigation.accessible.name: root.title + " " + currentText

        indeterminateText: ""

        onActivated: function(index, value) {
            root.valueEdited(index, value)
        }
    }
}
