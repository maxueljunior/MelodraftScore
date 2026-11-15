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
import QtQuick.Controls

import Muse.Ui
import Muse.UiComponents

//! parity overlay (lote C of docs/TABLET.md): the tag's Row became an Item that places its two children itself, at
//! the places the Row gave them; on a touch screen where the label and the colours side by side are wider than the
//! section, the label goes above the colours (a Row can't), which come closer if they still don't fit.
Item {
    id: root

    property alias colors: colorsList.colors
    property alias currentColorIndex: colorsList.currentColorIndex

    property NavigationPanel navigation: NavigationPanel {
        name: titleLabel.text
        enabled: root.enabled && root.visible
        direction: NavigationPanel.Horizontal
        accessible.name: titleLabel.text

        onActiveChanged: function(active) {
            if (active) {
                root.forceActiveFocus()
            }
        }
    }

    property int columnWidth: 0

    signal accentColorChangeRequested(var newColorIndex)

    property real spacing: 12

    readonly property bool webTouch: typeof (webTouchTarget) !== "undefined" && webTouchTarget > 0
    readonly property real webAvailableWidth: root.parent ? root.parent.width : 0
    readonly property bool webStacked: root.webTouch && root.webAvailableWidth > 0
                                       && root.columnWidth + root.spacing + colorsList.implicitWidth > root.webAvailableWidth

    implicitWidth: root.webStacked ? Math.max(titleLabel.width, colorsList.width) : titleLabel.width + root.spacing + colorsList.width
    implicitHeight: root.webStacked ? titleLabel.height + 8 + colorsList.height : colorsList.height
    width: implicitWidth
    height: implicitHeight

    StyledTextLabel {
        id: titleLabel
        width: root.webStacked ? root.webAvailableWidth : root.columnWidth

        x: 0
        y: root.webStacked ? 0 : root.height / 2 - height / 2
        horizontalAlignment: Qt.AlignLeft

        text: qsTrc("preferences", "Accent color")
    }

    AccentColorsList {
        id: colorsList

        x: root.webStacked ? 0 : titleLabel.width + root.spacing
        y: root.webStacked ? titleLabel.height + 8 : 0
        spacing: root.webTouch ? Math.max(2, Math.min(10, Math.floor((root.webAvailableWidth - count * totalSampleSize)
                                                                      / Math.max(1, count - 1)))) : 10

        navigationPanel: root.navigation

        sampleSize: 30

        onAccentColorChangeRequested: function(newColorIndex) {
            root.accentColorChangeRequested(newColorIndex)
        }
    }
}
