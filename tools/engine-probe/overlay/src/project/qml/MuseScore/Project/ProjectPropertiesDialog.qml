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
import MuseScore.Project

import "internal/Properties"

StyledDialogView {
    id: root

    title: qsTrc("project/properties", "Project properties")

    contentWidth: 680
    contentHeight: 500
    margins: 16

    //! parity overlay (lote H of docs/TABLET.md, a touch screen): narrowed to the page (an upright tablet, and an
    //! Android tablet on its side), Project properties is laid out at the size it got instead of being moved sideways
    //! or up and down under a finger (StyledDialogView.webCompact): the list of fields takes the height that is left
    //! and scrolls, and New property, OK and Cancel stay below it, always in sight, in a row that fits (New property
    //! at its own width at the left, OK and Cancel sharing the rest, at most 132 each, in the order the tag's ButtonBox
    //! gives them). Where the dialog is narrow (upright, under 600 logical px), each name and its field share the row's
    //! width (the name at most the tag's 160), and the version, revision and API level go one below the other. With a
    //! mouse, or where it fits, the tag's dialog.
    webFitWidth: true
    //! lote O of docs/TABLET.md: upright on a touch screen it takes the page's height (StyledDialogView.webFillHeight,
    //! as New score in lote L); the list of fields takes it (Layout.fillHeight)
    webFillHeight: root.webTouchScreen
    readonly property bool webNarrow: root.webCompact && root.width < 600

    readonly property int propertyNameWidth: root.webNarrow
                                             ? Math.max(72, Math.min(160, Math.floor((propertiesListView.width - root.propertyRowRightMargin
                                                                                      - 2 * root.propertyRowHorizontalSpacing - 30) / 2)))
                                             : 160
    readonly property int propertyRowHorizontalSpacing: 8
    readonly property int propertyRowRightMargin: propertiesListView.propertyRowRightMargin

    property NavigationPanel navigationPanel: NavigationPanel {
        name: "ProjectPropertiesPanel"
        section: root.navigationSection
        direction: NavigationPanel.Horizontal
        order: 1
        onActiveChanged: function(active) {
            if (active) {
                root.forceActiveFocus()
            }
        }
    }

    ProjectPropertiesModel {
        id: projectPropertiesModel
    }

    Component.onCompleted: {
        projectPropertiesModel.load()
    }

    //! The tag ButtonBox's own OK and Cancel (their texts) and their order, read once it has laid them out, as in
    //! PreferencesButtonsPanel (lote C)
    property var webOkButton: null
    property var webCancelButton: null
    property var webNewPropertyTagButton: null
    property bool webOkFirst: true

    function webReadStandardButtons() {
        var ok = -1
        var cancel = -1
        for (var i = 0; i < buttonBox.count; i++) {
            var b = buttonBox.itemAt(i)
            if (b && b.buttonId === ButtonBoxModel.Ok) {
                ok = i
                root.webOkButton = b
            } else if (b && b.buttonId === ButtonBoxModel.Cancel) {
                cancel = i
                root.webCancelButton = b
            } else if (b && b.buttonId === ButtonBoxModel.CustomButton + 1) {
                root.webNewPropertyTagButton = b
            }
        }
        root.webOkFirst = !(ok >= 0 && cancel >= 0 && cancel < ok)
    }

    function webAccept() {
        projectPropertiesModel.saveProperties()
        root.hide()
    }

    function webRect(item) {
        if (!item || !item.visible || item.width <= 0) {
            return null
        }
        var p = item.mapToGlobal(0, 0)
        return [Math.round(p.x), Math.round(p.y), Math.round(item.width), Math.round(item.height)]
    }

    //! For the checks: what goes past the right edge of the content, as in ExportDialog
    function webOverflow(content) {
        var result = { width: Math.round(content.width), count: 0, items: [] }
        function walk(item, depth) {
            var kids = item.children
            for (var i = 0; i < kids.length; i++) {
                var k = kids[i]
                if (!k || !k.visible || k.width <= 0 || k.opacity === 0) {
                    continue
                }
                //! what reacts to a finger or draws a shadow may lie a few px outside what it belongs to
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

    //! A row of the list: its name (the label, or the field of a property added by the user), its value field and
    //! its delete button (PropertyItem's children, in its order)
    function webRow(row) {
        if (!row) {
            return null
        }
        var label = row.children[0]
        var nameField = row.children[1]
        var loader = row.children[2]
        return {
            name: root.webRect(label && label.visible ? label : nameField),
            field: root.webRect(loader ? loader.item : null),
            remove: root.webRect(row.children[4])
        }
    }

    //! For the touch checks: where things are, in the screen's logical px ("properties layout:"), when the dialog is
    //! laid out at the size it got
    function webLogLayout() {
        var list = propertiesListView
        var first = null
        var last = null
        var rows = list.contentItem.children
        for (var i = 0; i < rows.length; i++) {
            var row = rows[i]
            if (!row.visible || row.isStandardProperty === undefined
                    || row.y + row.height <= list.contentY || row.y >= list.contentY + list.height) {
                continue
            }
            if (!first || row.y < first.y) {
                first = row
            }
            if (!last || row.y > last.y) {
                last = row
            }
        }
        var info = propertiesFileInfoPanel.webItems
        var layout = {
            narrow: root.webNarrow,
            dialog: root.webRect(webContent),
            nameWidth: root.propertyNameWidth,
            list: root.webRect(list),
            count: list.count,
            listContentHeight: Math.round(list.contentHeight),
            listContentY: Math.round(list.contentY),
            first: root.webRow(first),
            last: root.webRow(last),
            lastIsNew: last ? !last.isStandardProperty : false,
            filePath: root.webRect(info.filePath),
            openLocation: root.webRect(info.openLocation),
            version: root.webRect(info.version),
            revision: root.webRect(info.revision),
            apiLevel: root.webRect(info.apiLevel),
            compact: root.webCompact,
            newProperty: root.webRect(root.webCompact ? webNewPropertyButton : root.webNewPropertyTagButton),
            ok: root.webRect(root.webCompact ? (root.webOkFirst ? webFirstButton : webSecondButton) : root.webOkButton),
            cancel: root.webRect(root.webCompact ? (root.webOkFirst ? webSecondButton : webFirstButton) : root.webCancelButton),
            overflow: root.webOverflow(webContent)
        }
        console.info("properties layout: " + JSON.stringify(layout))
    }

    //! on a touch screen only (also where the dialog fits the page, as on an iPad on its side)
    property Timer webLayoutTimer: Timer {
        interval: 600
        repeat: false

        onTriggered: {
            if (root.webTouchScreen && root.isOpened) {
                root.webReadStandardButtons()
                root.webLogLayout()
            }
        }
    }

    onWebCompactChanged: {
        if (root.webCompact) {
            Qt.callLater(root.webReadStandardButtons)
        }
        root.webLayoutTimer.restart()
    }
    onOpened: root.webLayoutTimer.restart()
    onClosed: {
        if (root.webTouchScreen) {
            console.info("properties layout: " + JSON.stringify({ closed: true }))
        }
    }

    Connections {
        target: projectPropertiesModel
        enabled: root.webTouchScreen

        function onRowsInserted() {
            root.webLayoutTimer.restart()
        }
    }

    Connections {
        target: propertiesListView
        enabled: root.webTouchScreen

        function onMovementEnded() {
            root.webLayoutTimer.restart()
        }
    }

    ColumnLayout {
        id: webContent

        anchors.fill: parent

        spacing: 8

        ProjectPropertiesView {
            id: propertiesListView

            propertiesModel: projectPropertiesModel

            Layout.fillHeight: true
            Layout.fillWidth: true

            propertyNameWidth: root.propertyNameWidth
            propertyRowHorizontalSpacing: root.propertyRowHorizontalSpacing

            navigationPanel: root.navigationPanel
            navigationColumnStart: propertiesFileInfoPanel.navigationColumnEnd + 1
        }

        SeparatorLine {}

        ProjectPropertiesFileInfoPanel {
            id: propertiesFileInfoPanel

            propertiesModel: projectPropertiesModel

            Layout.fillWidth: true
            Layout.topMargin: 4
            Layout.rightMargin: root.propertyRowRightMargin
            Layout.bottomMargin: 8

            propertyNameWidth: root.propertyNameWidth
            propertyRowHorizontalSpacing: root.propertyRowHorizontalSpacing
            propertyRowRightMargin: root.propertyRowRightMargin

            navigationPanel: root.navigationPanel

            webNarrow: root.webNarrow
        }

        ButtonBox {
            id: buttonBox

            visible: !root.webCompact

            Layout.fillWidth: true

            buttons: [ ButtonBoxModel.Ok, ButtonBoxModel.Cancel ]

            navigationPanel.section: root.navigationSection
            navigationPanel.order: 2

            FlatButton {
                text: qsTrc("project", "New property")
                buttonRole: ButtonBoxModel.CustomRole
                buttonId: ButtonBoxModel.CustomButton + 1
                isLeftSide: true

                onClicked: {
                    projectPropertiesModel.newProperty()
                }
            }

            onStandardButtonClicked: function(buttonId) {
                if (buttonId === ButtonBoxModel.Ok) {
                    projectPropertiesModel.saveProperties()
                    root.hide()
                } else if (buttonId === ButtonBoxModel.Cancel) {
                    root.hide()
                }
            }
        }

        //! lote H (a touch screen, laid out at the size it got): the same three buttons in a row that fits the dialog
        RowLayout {
            id: webButtonRow

            visible: root.webCompact

            Layout.fillWidth: true

            spacing: 8

            readonly property real standardWidth: Math.max(72, Math.min(132, Math.floor((webButtonRow.width - webNewPropertyButton.width
                                                                                          - 3 * webButtonRow.spacing) / 2)))

            NavigationPanel {
                id: webButtonsNavPanel
                name: "ProjectPropertiesButtonsCompact"
                section: root.navigationSection
                order: 2
                enabled: webButtonRow.visible
                direction: NavigationPanel.Horizontal
            }

            FlatButton {
                id: webNewPropertyButton

                text: qsTrc("project", "New property")
                minWidth: 0

                navigation.panel: webButtonsNavPanel
                navigation.column: 0

                onClicked: {
                    projectPropertiesModel.newProperty()
                }
            }

            Item {
                Layout.fillWidth: true
            }

            FlatButton {
                id: webFirstButton

                text: root.webOkFirst ? (root.webOkButton ? root.webOkButton.text : "") : (root.webCancelButton ? root.webCancelButton.text : "")
                accentButton: root.webOkFirst
                minWidth: webButtonRow.standardWidth
                margins: 8

                navigation.panel: webButtonsNavPanel
                navigation.column: 1

                onClicked: {
                    if (root.webOkFirst) {
                        root.webAccept()
                    } else {
                        root.hide()
                    }
                }
            }

            FlatButton {
                id: webSecondButton

                text: root.webOkFirst ? (root.webCancelButton ? root.webCancelButton.text : "") : (root.webOkButton ? root.webOkButton.text : "")
                accentButton: !root.webOkFirst
                minWidth: webButtonRow.standardWidth
                margins: 8

                navigation.panel: webButtonsNavPanel
                navigation.column: 2

                onClicked: {
                    if (root.webOkFirst) {
                        root.hide()
                    } else {
                        root.webAccept()
                    }
                }
            }
        }
    }
}
