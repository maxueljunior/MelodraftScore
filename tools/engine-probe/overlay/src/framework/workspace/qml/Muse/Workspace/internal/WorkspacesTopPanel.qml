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
import QtQuick.Layouts

import Muse.Ui
import Muse.UiComponents

Column {
    id: root

    property string firstWorkspaceTitle: ""
    //! parity overlay (lote M): a property instead of the tag's alias, so the copy of the remove button below has it too
    property bool canRemove: false

    property string appTitle: ""

    //! parity overlay (lote M of docs/TABLET.md, a touch screen): where the title and its two buttons ("Save layout as
    //! new workspace", Remove) don't fit side by side (the dialog laid out at the width of an upright Android tablet,
    //! or a long translation), the buttons go on a row of their own below the title, at the left, as "Create new part"
    //! in Parts (lote H). The tag's row stays as it is with a mouse, or where they fit.
    property bool webTouch: false
    readonly property bool webStacked: root.webTouch && root.width > 0
                                       && titleLabel.implicitWidth + createButton.implicitWidth + deleteButton.implicitWidth
                                          + 3 * headerRow.spacing + 12 > root.width
    readonly property var webTitle: root.webStacked ? webTitleLabel : titleLabel
    readonly property var webCreateButton: root.webStacked ? webCreateButtonCopy : createButton
    readonly property var webRemoveButton: root.webStacked ? webDeleteButtonCopy : deleteButton
    readonly property var webDescription: descriptionLabel

    spacing: 24

    property NavigationPanel navigationPanel: NavigationPanel {
        name: "WorkspacesTopPanel"
        direction: NavigationPanel.Horizontal
        accessible.role: MUAccessible.Dialog
        accessible.name: titleLabel.text
    }

    signal createNewWorkspaceRequested()
    signal removeSelectedWorkspaceRequested()

    function readInfo() {
        accessibleInfo.ignored = false
        accessibleInfo.focused = true
    }

    AccessibleItem {
        id: accessibleInfo
        visualItem: root
        role: MUAccessible.ListItem
        name: descriptionLabel.text + " " + root.firstWorkspaceTitle
    }

    RowLayout {
        id: headerRow

        width: parent.width
        visible: !root.webStacked

        spacing: 8

        StyledTextLabel {
            id: titleLabel
            Layout.alignment: Qt.AlignLeft

            text: qsTrc("workspace", "Workspaces")
            font: ui.theme.headerBoldFont
        }

        Item {
            Layout.fillWidth: true
        }

        FlatButton {
            id: createButton

            Layout.alignment: Qt.AlignRight

            text: qsTrc("workspace", "Save layout as new workspace")
            icon: IconCode.SAVE
            orientation: Qt.Horizontal

            navigation.name: "CreateNewWorkspaceButton"
            navigation.panel: root.navigationPanel
            navigation.column: 1

            onClicked: {
                root.createNewWorkspaceRequested()
            }
        }

        FlatButton {
            id: deleteButton

            Layout.alignment: Qt.AlignRight

            icon: IconCode.DELETE_TANK
            enabled: root.canRemove

            navigation.name: "RemoveButton"
            navigation.panel: root.navigationPanel
            navigation.column: 2
            navigation.accessible.name: qsTrc("workspace", "Remove")

            onClicked: {
                root.removeSelectedWorkspaceRequested()
            }
        }
    }

    //! lote M (a touch screen, the title and its buttons don't fit side by side): the title, and below it the same two
    //! buttons, in the tag's order, at the left
    Column {
        width: parent.width
        visible: root.webStacked

        spacing: 12

        StyledTextLabel {
            id: webTitleLabel

            width: parent.width

            text: titleLabel.text
            font: ui.theme.headerBoldFont
            horizontalAlignment: Text.AlignLeft
            wrapMode: Text.WordWrap
        }

        Row {
            spacing: 8

            FlatButton {
                id: webCreateButtonCopy

                text: createButton.text
                icon: IconCode.SAVE
                orientation: Qt.Horizontal

                navigation.name: "CreateNewWorkspaceButtonStacked"
                navigation.panel: root.navigationPanel
                navigation.column: 1

                onClicked: {
                    root.createNewWorkspaceRequested()
                }
            }

            FlatButton {
                id: webDeleteButtonCopy

                icon: IconCode.DELETE_TANK
                enabled: root.canRemove

                navigation.name: "RemoveButtonStacked"
                navigation.panel: root.navigationPanel
                navigation.column: 2
                navigation.accessible.name: qsTrc("workspace", "Remove")

                onClicked: {
                    root.removeSelectedWorkspaceRequested()
                }
            }
        }
    }

    StyledTextLabel {
        id: descriptionLabel

        anchors.left: parent.left
        anchors.right: parent.right

        text: qsTrc("workspace", "Workspaces allow you to choose different configurations of the %1 interface. You can also save your own unique configurations as new workspaces.")
        .arg(root.appTitle)

        horizontalAlignment: Qt.AlignLeft
        wrapMode: Text.WordWrap
    }
}
