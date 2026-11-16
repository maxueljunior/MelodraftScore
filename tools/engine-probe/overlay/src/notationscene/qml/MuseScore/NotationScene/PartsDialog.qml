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
import MuseScore.NotationScene

StyledDialogView {
    id: root

    title: qsTrc("notation", "Parts")

    contentWidth: 664
    contentHeight: 558

    modal: true
    resizable: true

    //! parity overlay (lote H of docs/TABLET.md, a touch screen): narrowed to the page (every tablet: 664 × 558 is
    //! wider than one upright and taller than one on its side), Parts is laid out at the size it got instead of being
    //! moved sideways or up and down under a finger (StyledDialogView.webCompact): "Create new part" and each part's
    //! "···" stay inside the right edge, the list of parts takes the height that is left and scrolls, and Close, Open
    //! all and Open selected stay below it, always in sight, in a row that fits (Close at its own width at the left,
    //! the other two sharing the rest, at most 132 each). With a mouse, or where it fits, the tag's dialog.
    webFitWidth: true
    readonly property bool webNarrow: root.webCompact && root.width < 600
    //! the space around the list and the buttons where the dialog is laid out at the size of the page: less than the
    //! tag's, so the list keeps more rows (Export's 16, lote C)
    readonly property int webGap: 16

    PartListModel {
        id: partsModel
    }

    QtObject {
        id: privateProperties

        readonly property int sideMargin: 36
        readonly property int buttonsMargin: 24
    }

    Component.onCompleted: {
        partsModel.load()
    }

    function webRect(item) {
        if (!item || !item.visible || item.width <= 0) {
            return null
        }
        var p = item.mapToGlobal(0, 0)
        return [Math.round(p.x), Math.round(p.y), Math.round(item.width), Math.round(item.height)]
    }

    //! The first item below `item` whose QML type starts with `type`
    function webFind(item, type, depth) {
        if (!item || (depth || 0) > 30) {
            return null
        }
        var kids = item.children
        for (var i = 0; i < kids.length; i++) {
            var k = kids[i]
            if (!k || !k.visible) {
                continue
            }
            if (String(k).indexOf(type) === 0) {
                return k
            }
            var found = root.webFind(k, type, (depth || 0) + 1)
            if (found) {
                return found
            }
        }
        return null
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

    //! For the touch checks: where things are, in the screen's logical px ("parts layout:"), when the dialog is laid
    //! out at the size it got
    property var webList: null

    function webLogLayout() {
        root.webList = root.webFind(view, "StyledListView")
        var list = root.webList
        var menus = []
        if (list) {
            var rows = list.contentItem.children
            for (var i = 0; i < rows.length; i++) {
                var row = rows[i]
                if (!row.visible || row.y + row.height <= list.contentY || row.y >= list.contentY + list.height) {
                    continue
                }
                var r = root.webRect(root.webFind(row, "MenuButton"))
                if (r) {
                    menus.push(r)
                }
            }
        }
        var layout = {
            narrow: root.webNarrow,
            dialog: root.webRect(webContent),
            top: root.webRect(topPanel),
            create: root.webRect(topPanel.webCreateButton),
            stacked: topPanel.webStacked,
            list: root.webRect(list),
            parts: list ? list.count : -1,
            listContentHeight: list ? Math.round(list.contentHeight) : 0,
            listContentY: list ? Math.round(list.contentY) : 0,
            menus: menus,
            close: root.webRect(webCloseButton),
            openAll: root.webRect(webOpenAllButton),
            openSelected: root.webRect(webOpenSelectedButton),
            overflow: root.webOverflow(webContent)
        }
        console.info("parts layout: " + JSON.stringify(layout))
    }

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
            console.info("parts layout: " + JSON.stringify({ closed: true }))
        }
    }

    Connections {
        target: partsModel
        enabled: root.webTouchScreen

        function onRowsInserted() {
            root.webLayoutTimer.restart()
        }
        function onRowsRemoved() {
            root.webLayoutTimer.restart()
        }
    }

    Connections {
        target: root.webList
        enabled: root.webTouchScreen
        ignoreUnknownSignals: true

        function onMovementEnded() {
            root.webLayoutTimer.restart()
        }
    }

    ColumnLayout {
        id: webContent

        anchors.fill: parent
        spacing: 0

        PartsTopPanel {
            id: topPanel

            Layout.fillWidth: true
            Layout.preferredHeight: childrenRect.height
            Layout.topMargin: root.webCompact ? root.webGap : privateProperties.sideMargin

            sideMargin: privateProperties.sideMargin

            navigationPanel.section: root.navigationSection
            navigationPanel.order: 1

            onCreateNewPartRequested: {
                partsModel.createNewPart()
            }
        }

        PartsView {
            id: view
            Layout.fillWidth: true
            Layout.fillHeight: true
            Layout.topMargin: root.webCompact ? 20 : 38
            Layout.bottomMargin: root.webCompact ? root.webGap : 24

            model: partsModel

            navigationPanel.section: root.navigationSection
            navigationPanel.order: 2
        }

        ButtonBox {
            id: buttonBox

            visible: !root.webCompact

            Layout.fillWidth: true
            Layout.leftMargin: privateProperties.buttonsMargin
            Layout.rightMargin: privateProperties.buttonsMargin
            Layout.bottomMargin: privateProperties.buttonsMargin

            navigationPanel.section: root.navigationSection
            navigationPanel.order: 3

            FlatButton {
                text: qsTrc("global", "Close")
                buttonRole: ButtonBoxModel.CustomRole
                buttonId: ButtonBoxModel.CustomButton + 1
                isLeftSide: true

                onClicked: {
                    root.hide()
                }
            }

            FlatButton {
                text: qsTrc("global", "Open all")
                buttonRole: ButtonBoxModel.CustomRole
                buttonId: ButtonBoxModel.CustomButton + 2

                onClicked: {
                    partsModel.openAllParts()
                    root.hide()
                }
            }

            FlatButton {
                text: qsTrc("global", "Open selected")
                buttonRole: ButtonBoxModel.CustomRole
                buttonId: ButtonBoxModel.CustomButton + 3
                accentButton: true
                enabled: partsModel.hasSelection

                onClicked: {
                    partsModel.openSelectedParts()
                    root.hide()
                }
            }
        }

        //! lote H (a touch screen, laid out at the size it got): the same three buttons, in the tag's order, in a row
        //! that fits the dialog
        RowLayout {
            id: webButtonRow

            visible: root.webCompact

            Layout.fillWidth: true
            Layout.leftMargin: root.webGap
            Layout.rightMargin: root.webGap
            Layout.bottomMargin: root.webGap

            spacing: 8

            readonly property real standardWidth: Math.max(72, Math.min(132, Math.floor((webButtonRow.width - webCloseButton.width
                                                                                          - 3 * webButtonRow.spacing) / 2)))

            NavigationPanel {
                id: webButtonsNavPanel
                name: "PartsButtonsCompact"
                section: root.navigationSection
                order: 3
                enabled: webButtonRow.visible
                direction: NavigationPanel.Horizontal
            }

            FlatButton {
                id: webCloseButton

                text: qsTrc("global", "Close")
                minWidth: 0

                navigation.panel: webButtonsNavPanel
                navigation.column: 0

                onClicked: {
                    root.hide()
                }
            }

            Item {
                Layout.fillWidth: true
            }

            FlatButton {
                id: webOpenAllButton

                text: qsTrc("global", "Open all")
                minWidth: webButtonRow.standardWidth
                margins: 8

                navigation.panel: webButtonsNavPanel
                navigation.column: 1

                onClicked: {
                    partsModel.openAllParts()
                    root.hide()
                }
            }

            FlatButton {
                id: webOpenSelectedButton

                text: qsTrc("global", "Open selected")
                minWidth: webButtonRow.standardWidth
                margins: 8
                accentButton: true
                enabled: partsModel.hasSelection

                navigation.panel: webButtonsNavPanel
                navigation.column: 2

                onClicked: {
                    partsModel.openSelectedParts()
                    root.hide()
                }
            }
        }
    }
}
