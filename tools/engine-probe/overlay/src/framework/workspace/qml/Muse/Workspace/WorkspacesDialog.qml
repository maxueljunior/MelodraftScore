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

    contentWidth: 664
    contentHeight: 558
    resizable: true

    //! parity overlay (lote M of docs/TABLET.md, a touch screen): narrowed to the page (every tablet: 664 × 558 is
    //! wider than one upright and taller than one on its side), Workspaces is laid out at the size it got instead of
    //! being moved sideways or up and down under a finger (StyledDialogView.webCompact), as Parts (lote H): the
    //! description wraps at that width, the list of workspaces takes the height that is left and scrolls, and Select
    //! and Cancel (the tag's ButtonBox, which fits) stay below it, always in sight. Where the title and its two buttons
    //! don't fit side by side, the buttons go below the title (WorkspacesTopPanel). With a mouse, or where it fits, the
    //! tag's dialog.
    webFitWidth: true
    //! the space around the content where the dialog is laid out at the size of the page: less than the tag's 24, so
    //! the list keeps more rows (the 16 of Parts and Export)
    readonly property int webGap: 16

    WorkspaceListModel {
        id: workspacesModel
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

    function webButton(buttonId) {
        for (var i = 0; i < buttonBox.count; i++) {
            var b = buttonBox.itemAt(i)
            if (b && b.buttonId === buttonId) {
                return b
            }
        }
        return null
    }

    //! For the touch checks: where things are, in the screen's logical px ("workspaces layout:")
    function webLogLayout() {
        var rows = []
        var items = view.contentItem.children
        for (var i = 0; i < items.length; i++) {
            var row = items[i]
            if (!row.visible || row.title === undefined
                    || row.y + row.height <= view.contentY || row.y >= view.contentY + view.height) {
                continue
            }
            rows.push({ name: row.title, selected: row.isSelected, rect: root.webRect(row) })
        }
        rows.sort(function(a, b) { return a.rect[1] - b.rect[1] })
        var layout = {
            compact: root.webCompact,
            panSideways: root.webPanSideways,
            dialog: root.webRect(webContent.parent),
            title: root.webRect(topPanel.webTitle),
            create: root.webRect(topPanel.webCreateButton),
            remove: root.webRect(topPanel.webRemoveButton),
            stacked: topPanel.webStacked,
            description: root.webRect(topPanel.webDescription),
            descriptionLines: topPanel.webDescription.lineCount,
            list: root.webRect(view),
            count: view.count,
            listContentHeight: Math.round(view.contentHeight),
            listContentY: Math.round(view.contentY),
            rows: rows,
            select: root.webRect(webSelectButton),
            cancel: root.webRect(root.webButton(ButtonBoxModel.Cancel)),
            overflow: root.webOverflow(webContent.parent)
        }
        console.info("workspaces layout: " + JSON.stringify(layout))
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
            console.info("workspaces layout: " + JSON.stringify({ closed: true }))
        }
    }

    Connections {
        target: workspacesModel
        enabled: root.webTouchScreen

        function onSelectedWorkspaceChanged() {
            root.webLayoutTimer.restart()
        }
    }

    Connections {
        target: view
        enabled: root.webTouchScreen

        function onMovementEnded() {
            root.webLayoutTimer.restart()
        }
    }

    Component.onCompleted: {
        workspacesModel.load()
    }

    onNavigationActivateRequested: {
        view.focusOnSelected()
    }

    onAccessibilityActivateRequested: {
        topPanel.readInfo()
    }

    ColumnLayout {
        id: webContent

        anchors.fill: parent
        anchors.margins: root.webCompact ? root.webGap : 24
        spacing: 0

        WorkspacesTopPanel {
            id: topPanel

            Layout.fillWidth: true
            Layout.preferredHeight: childrenRect.height

            firstWorkspaceTitle: view.firstWorkspaceTitle
            canRemove: Boolean(workspacesModel.selectedWorkspace) && !workspacesModel.selectedWorkspace.isBuiltin

            appTitle: workspacesModel.appTitle

            webTouch: root.webCompact

            navigationPanel.section: root.navigationSection
            navigationPanel.order: 3

            onCreateNewWorkspaceRequested: {
                workspacesModel.createNewWorkspace()
            }

            onRemoveSelectedWorkspaceRequested: {
                workspacesModel.removeWorkspace(workspacesModel.selectedWorkspace.index)
            }
        }

        SeparatorLine {
            Layout.topMargin: 16
            Layout.leftMargin: -parent.anchors.leftMargin
            Layout.rightMargin: -parent.anchors.rightMargin
        }

        WorkspacesView {
            id: view
            Layout.fillWidth: true
            //! lote M: laid out at the size it got, the list takes the height that is left (the tag's 190 for the rest
            //! is the desktop's, with its one-line title row)
            Layout.fillHeight: root.webCompact
            Layout.preferredHeight: root.webCompact ? -1 : root.height - 190
            Layout.leftMargin: -parent.anchors.leftMargin
            Layout.rightMargin: -parent.anchors.rightMargin
            leftPadding: parent.anchors.leftMargin
            rightPadding: parent.anchors.rightMargin

            model: workspacesModel

            navigationPanel.section: root.navigationSection
            navigationPanel.order: 1
        }

        ButtonBox {
            id: buttonBox

            Layout.fillWidth: true
            Layout.topMargin: root.webCompact ? root.webGap : 20

            buttons: [ ButtonBoxModel.Cancel ]

            navigationPanel.section: root.navigationSection
            navigationPanel.order: 2

            FlatButton {
                id: webSelectButton

                text: qsTrc("global", "Select")
                buttonRole: ButtonBoxModel.AcceptRole
                buttonId: ButtonBoxModel.Select
                accentButton: true

                onClicked: {
                    if (!workspacesModel.apply()) {
                        return
                    }

                    root.ret = { errcode: 0, value: workspacesModel.selectedWorkspace.name }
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
