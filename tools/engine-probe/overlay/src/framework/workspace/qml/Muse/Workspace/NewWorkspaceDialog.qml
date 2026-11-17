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
import Muse.Workspace

import "internal"

StyledDialogView {
    id: root

    property string workspaceNames: ""

    contentWidth: 552
    contentHeight: 118

    margins: 12

    //! parity overlay (lote M of docs/TABLET.md, a touch screen): narrowed to the page (an upright tablet: 552 + 2 × 12
    //! is wider than the Android tablet, and than the iPad less the room at its sides), Create workspace is laid out
    //! at the width it got instead of being moved sideways under a finger (StyledDialogView.webCompact): the name's
    //! field takes the dialog's width, and Create and Cancel (the tag's ButtonBox, which fits) stay in sight, with no
    //! sideways scroll bar over them. With a mouse, or where it fits (on its side), the tag's dialog.
    webFitWidth: true

    NewWorkspaceModel {
        id: workspaceModel
    }

    function webRect(item) {
        if (!item || !item.visible || item.width <= 0) {
            return null
        }
        var p = item.mapToGlobal(0, 0)
        return [Math.round(p.x), Math.round(p.y), Math.round(item.width), Math.round(item.height)]
    }

    //! For the checks: what goes past the right edge of the content, as in PartsDialog (lote H)
    function webOverflow(content) {
        var result = { width: Math.round(content.width), count: 0, items: [] }
        function walk(item, depth) {
            var kids = item.children
            for (var i = 0; i < kids.length; i++) {
                var k = kids[i]
                if (!k || !k.visible || k.width <= 0 || k.opacity === 0) {
                    continue
                }
                var type = String(k).split("(")[0]
                var p = k.mapToItem(content, 0, 0)
                if (type.indexOf("QQuickMouseArea") !== 0 && type.indexOf("QQuickShaderEffect") !== 0
                        && (p.x < -8 || p.x + k.width > content.width + 1)) {
                    result.count++
                    if (result.items.length < 12) {
                        var text = (typeof k.text === "string") ? k.text.substring(0, 32) : ""
                        result.items.push(type + (text ? " '" + text + "'" : "") + " " + Math.round(p.x) + "+" + Math.round(k.width))
                    }
                }
                if (depth < 40) {
                    walk(k, depth + 1)
                }
            }
        }
        walk(content, 0)
        return result
    }

    function webButton(buttonId) {
        for (var i = 0; i < buttonBox.count; i++) {
            var b = buttonBox.itemAt(i)
            if (b && b.buttonId === buttonId) {
                return b
            }
        }
        return null
    }

    //! For the touch checks: where things are, in the screen's logical px ("new workspace layout:")
    function webLogLayout() {
        var layout = {
            compact: root.webCompact,
            panSideways: root.webPanSideways,
            dialog: root.webRect(content),
            title: root.webRect(workspaceNameTitle),
            field: root.webRect(workspaceNameField),
            create: root.webRect(webCreateButton),
            createEnabled: webCreateButton.enabled,
            cancel: root.webRect(root.webButton(ButtonBoxModel.Cancel)),
            overflow: root.webOverflow(content)
        }
        console.info("new workspace layout: " + JSON.stringify(layout))
    }

    //! on a touch screen only
    property Timer webLayoutTimer: Timer {
        interval: 600
        repeat: false

        onTriggered: {
            if (root.webTouchScreen && root.isOpened) {
                root.webLogLayout()
            }
        }
    }

    onWebCompactChanged: root.webLayoutTimer.restart()
    onOpened: root.webLayoutTimer.restart()
    onClosed: {
        if (root.webTouchScreen) {
            console.info("new workspace layout: " + JSON.stringify({ closed: true }))
        }
    }

    Component.onCompleted: {
        workspaceModel.load(root.workspaceNames)
    }

    onNavigationActivateRequested: {
        workspaceNameField.navigation.requestActive()
    }

    ColumnLayout {
        id: content
        anchors.fill: parent
        spacing: 0

        property NavigationPanel navigationPanel: NavigationPanel {
            name: "NewWorkspacePanel"
            direction: NavigationPanel.Vertical
            section: root.navigationSection
            order: 1
        }

        StyledTextLabel {
            id: workspaceNameTitle

            text: qsTrc("workspace", "Workspace name:")
        }

        TextInputField {
            id: workspaceNameField
            Layout.topMargin: 4
            Layout.fillWidth: true

            currentText: workspaceModel.workspaceName

            navigation.name: "WorkspaceNameInputField"
            navigation.panel: content.navigationPanel
            navigation.row: 1
            navigation.accessible.name: workspaceNameTitle.text + " " + currentText

            maximumLength: 40

            onTextChanged: function(newTextValue) {
                workspaceModel.workspaceName = newTextValue
            }

            Component.onCompleted: {
                selectAll()
            }
        }

        StyledTextLabel {
            Layout.topMargin: 4
            Layout.fillWidth: true

            horizontalAlignment: Text.AlignLeft
            text: workspaceModel.errorMessage
        }

        SeparatorLine {
            Layout.topMargin: 4
        }

        ButtonBox {
            id: buttonBox

            Layout.fillWidth: true
            Layout.topMargin: 12

            buttons: [ ButtonBoxModel.Cancel ]

            navigationPanel.section: root.navigationSection
            navigationPanel.order: 2

            FlatButton {
                id: webCreateButton

                text: qsTrc("global", "Create")
                buttonRole: ButtonBoxModel.AcceptRole
                buttonId: ButtonBoxModel.CustomButton + 1
                accentButton: true
                enabled: workspaceModel.isWorkspaceNameAllowed

                onClicked: {
                    root.ret = { errcode: 0, value: workspaceModel.createWorkspace() }
                    root.hide()
                }
            }

            onStandardButtonClicked: function(buttonId) {
                if (buttonId === ButtonBoxModel.Cancel) {
                    root.reject()
                }
            }
        }
    }
}
