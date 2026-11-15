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
import Muse.UiComponents.LegacyTreeView

Item {
    id: root

    property alias model: treeView.model

    //! parity overlay (lote C of docs/TABLET.md, a narrow touch screen): the list of pages takes the whole dialog and
    //! a tap on a page opens it (PreferencesDialog), as a tablet's settings do; each row then ends in an arrow that
    //! says so. webPageTapped: a row was tapped, the current page or another. With a mouse, the tag's list.
    property bool webDrill: false
    signal webPageTapped()

    //! For the touch checks: where the rows are, in the screen's logical px (the first row and the row height)
    function webRows() {
        var p = treeView.mapToGlobal(0, 0)
        return { x: Math.round(p.x), y: Math.round(p.y), width: Math.round(treeView.width), height: Math.round(treeView.height), rowHeight: 36 }
    }

    property NavigationPanel navigation: NavigationPanel {
        name: "PreferencesMenuPanel"
        enabled: root.enabled && root.visible
        direction: NavigationPanel.Both
        onActiveChanged: function(active) {
            if (active) {
                root.forceActiveFocus()
            }
        }

        onNavigationEvent: function(event) {
            if (event.type === NavigationEvent.AboutActive) {
                event.setData("controlIndex", prv.currentItemNavigationIndex)
            }
        }
    }

    QtObject {
        id: prv

        property var currentItemNavigationIndex: []
    }

    Rectangle {
        id: background
        anchors.fill: parent
        color: ui.theme.backgroundPrimaryColor
    }

    LegacyTreeView {
        id: treeView

        anchors.fill: parent
        anchors.topMargin: 12

        alternatingRowColors: false
        headerVisible: false

        TableViewColumn {
            role: "item"
        }

        style: LegacyTreeViewStyle {
            indentation: 0
            branchDelegate: null
            backgroundColor: background.color

            rowDelegate: Item {
                id: rowTreeDelegate

                height: 36
                width: parent.width
            }
        }

        itemDelegate: PageTabButton {
            property bool expanded: Boolean(model) ? model.item.expanded : false
            property int navigationRow: styleData.index.row
            property int navigationColumn: styleData.depth

            orientation: Qt.Horizontal

            spacing: 16
            leftPadding: spacing * (styleData.depth + 1)

            normalStateFont: ui.theme.bodyFont
            selectedStateFont: ui.theme.bodyBoldFont

            title: Boolean(model) ? model.item.title : ""
            checked: Boolean(model) && Boolean(model.item) ? model.item.id === treeView.model.currentPageId : false
            enabled: visible

            navigation.name: "PreferencesMenuItem"
            navigation.panel: root.navigation
            navigation.row: navigationRow
            navigation.column: navigationColumn
            navigation.accessible.name: title
            navigation.accessible.role: MUAccessible.ListItem
            navigation.onActiveChanged: {
                if (navigation.active) {
                    treeView.model.selectRow(styleData.index)
                }
            }

            Component.onCompleted: {
                updateExpandedState()
            }

            onExpandedChanged: {
                updateExpandedState()
            }

            function updateExpandedState() {
                if (expanded) {
                    treeView.expand(styleData.index)
                } else {
                    treeView.collapse(styleData.index)
                }
            }

            iconComponent: StyledIconLabel {
                width: 24
                height: width
                iconCode: Boolean(model) ? model.item.icon : IconCode.NONE
            }

            onCheckedChanged: {
                if (checked) {
                    prv.currentItemNavigationIndex = [navigationRow, navigationColumn]
                }
            }

            onClicked: {
                treeView.model.selectRow(styleData.index)
                root.webPageTapped()
            }

            StyledIconLabel {
                anchors.right: parent.right
                anchors.rightMargin: 16
                anchors.verticalCenter: parent.verticalCenter
                visible: root.webDrill
                iconCode: IconCode.SMALL_ARROW_RIGHT
            }
        }
    }
}
