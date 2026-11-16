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
import MuseScore.NotationScene

Item {
    id: root

    property int sideMargin: 0

    signal createNewPartRequested()

    property NavigationPanel navigationPanel: NavigationPanel {
        name: "PartsControlPanel"
        enabled: root.enabled && root.visible
        direction: NavigationPanel.Horizontal

        //: Accessibility description of the button group at the top of the "Parts" dialog
        accessible.name: qsTrc("notation", "Parts actions")

        onActiveChanged: function(active) {
            if (active) {
                root.forceActiveFocus()
            }
        }
    }

    //! parity overlay (lote H of docs/TABLET.md, a touch screen): where the title and "Create new part" don't fit
    //! side by side (a long translation, in the dialog laid out at the width of an upright tablet), the button goes
    //! below the title, at the left. With a mouse, or where they fit, as in the tag.
    readonly property bool webStacked: typeof (webTouchTarget) !== "undefined" && webTouchTarget > 0 && root.width > 0
                                       && titleLabel.implicitWidth + createButton.width + 2 * root.sideMargin + 12 > root.width
    property alias webCreateButton: createButton

    StyledTextLabel {
        id: titleLabel

        anchors.left: parent.left
        anchors.leftMargin: root.sideMargin

        text: qsTrc("notation", "Parts")
        font: ui.theme.headerBoldFont
    }

    FlatButton {
        id: createButton

        text: qsTrc("notation", "Create new part")

        anchors.right: root.webStacked ? undefined : parent.right
        anchors.rightMargin: root.webStacked ? 0 : root.sideMargin
        anchors.left: root.webStacked ? parent.left : undefined
        anchors.leftMargin: root.webStacked ? root.sideMargin : 0
        y: root.webStacked ? titleLabel.height + 12 : 0

        navigation.name: "CreateNewPartButton"
        navigation.panel: root.navigationPanel
        navigation.column: 0

        onClicked: {
            root.createNewPartRequested()
        }
    }
}
