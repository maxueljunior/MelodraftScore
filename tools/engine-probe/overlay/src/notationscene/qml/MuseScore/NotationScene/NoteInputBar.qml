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

pragma ComponentBehavior: Bound

import QtQuick

import Muse.Ui
import Muse.UiComponents
import MuseScore.NotationScene

Item {
    id: root

    property alias orientation: gridView.orientation

    property bool floating: false

    property int maximumWidth: 0
    property int maximumHeight: 0

    //! parity overlay (tablet, lote A of docs/TABLET.md, 2026-11-14, touch only): on a narrow touch screen the bar
    //! (about 27 buttons, 1046 logical px) scrolled sideways, with the accidentals, the ties, the voices and Add out
    //! of sight. Set there (NotationFrame.qml), the bar shows the buttons that fit in maximumWidth, then a "More"
    //! button in the cog's place, which opens the rest (and the cog) in a popup under it, grouped as on the bar:
    //! the overflow menu of a toolbar too narrow for its tools. The bar keeps its height (no second row over the
    //! score, which would also jump at each entry into note input). false on a desktop, where nothing changes.
    property bool webOverflow: false
    readonly property bool webOverflowing: webOverflow && gridView.isHorizontal && !floating
                                           && prv.webShownCount < noteInputModel.length

    width: gridView.isHorizontal ? childrenRect.width : 76
    height: !gridView.isHorizontal ? childrenRect.height : 40

    property NavigationPanel navigationPanel: NavigationPanel {
        name: "NoteInputBar"
        enabled: root.enabled && root.visible
        accessible.name: qsTrc("notation", "Note input toolbar")
    }

    NoteInputBarModel {
        id: noteInputModel
    }

    QtObject {
        id: prv

        //! The x where each button ends on the bar, as GridViewSectional lays it out (horizontal): each section is its
        //! separator (sectionWidth, 1) and its cells, columnSpacing after the separator, between the cells and
        //! between the sections. The model's buttons are in the bar's order, a section's buttons together.
        readonly property var webEnds: {
            var ends = []
            if (!root.webOverflow) {
                return ends
            }

            var count = noteInputModel.length
            var x = 0
            var lastSection = null
            for (var i = 0; i < count; ++i) {
                var section = noteInputModel.get(i)["section"]
                if (section !== lastSection) {
                    x += (lastSection !== null ? gridView.columnSpacing : 0) + 1 + gridView.columnSpacing
                    lastSection = section
                } else {
                    x += gridView.columnSpacing
                }
                x += gridView.cellWidth
                ends.push(x)
            }
            return ends
        }

        //! How many buttons the bar shows: all, with the cog after them (4 + 32), when they fit; else those that fit
        //! before the "More" button, which takes the cog's place
        readonly property int webShownCount: {
            var ends = webEnds
            var tail = gridView.columnSpacing + gridView.cellWidth
            if (ends.length === 0 || ends[ends.length - 1] + tail <= root.maximumWidth) {
                return ends.length > 0 ? ends.length : noteInputModel.length
            }

            var shown = 0
            while (shown < ends.length && ends[shown] + tail <= root.maximumWidth) {
                ++shown
            }
            return shown
        }

        //! The buttons the bar doesn't show, by section, for the popup: [[index, ...], ...]
        readonly property var webHiddenGroups: {
            var groups = []
            if (!root.webOverflowing) {
                return groups
            }

            var lastSection = null
            for (var i = webShownCount; i < noteInputModel.length; ++i) {
                var section = noteInputModel.get(i)["section"]
                if (section !== lastSection) {
                    groups.push([])
                    lastSection = section
                }
                groups[groups.length - 1].push(i)
            }
            return groups
        }

        function resolveHorizontalGridViewWidth() {
            if (root.floating) {
                return gridView.contentWidth
            }

            //! parity overlay (tablet, lote A): up to the end of the last button shown; the bar's clip hides the rest
            if (root.webOverflow) {
                return root.webOverflowing ? (webShownCount > 0 ? webEnds[webShownCount - 1] : 0) : gridView.contentWidth
            }

            var requiredFreeSpace = gridView.cellWidth * 3 + gridView.rowSpacing * 4

            if (root.maximumWidth - gridView.contentWidth < requiredFreeSpace) {
                return gridView.contentWidth - requiredFreeSpace
            }

            return gridView.contentWidth
        }

        function resolveVerticalGridViewHeight() {
            if (root.floating) {
                return gridView.contentHeight
            }

            var requiredFreeSpace = gridView.cellHeight * 3 + gridView.rowSpacing * 4

            if (root.maximumHeight - gridView.contentHeight < requiredFreeSpace) {
                return gridView.contentHeight - requiredFreeSpace
            }

            return gridView.contentHeight
        }
    }

    GridViewSectional {
        id: gridView

        sectionRole: "section"

        rowSpacing: 4
        columnSpacing: 4

        cellWidth: 32
        cellHeight: cellWidth

        sectionWidth: isHorizontal ? 1 : width
        sectionHeight: isHorizontal ? height : 1

        clip: true

        model: noteInputModel

        sectionDelegate: SeparatorLine {
            required property int itemIndex

            orientation: gridView.isHorizontal ? Qt.Vertical : Qt.Horizontal
            visible: itemIndex !== 0
        }

        itemDelegate: noteInputButton
    }

    //! parity overlay (tablet, lote A): the bar's button, named so that the "More" popup makes the same ones
    Component {
        id: noteInputButton

        FlatButton {
            id: btn

            required property var itemModel

            readonly property MenuItem item: Boolean(itemModel) ? itemModel.item : null
            readonly property bool hasMenu: Boolean(item) && item.subitems.length !== 0

            //! parity overlay (tablet, lote A): in the "More" popup (its cells say so), not on the bar
            readonly property bool webInMore: Boolean(parent) && parent.webMoreCell === true

            width: gridView.cellWidth
            height: gridView.cellWidth

            enabled: noteInputModel.isInputAllowed

            accentButton: (Boolean(item) && item.checked) || menuLoader.isMenuOpened
            transparent: !accentButton

            icon: Boolean(item) ? item.icon : IconCode.NONE
            iconFont: ui.theme.toolbarIconsFont

            toolTipTitle: Boolean(item) ? item.title : ""
            toolTipDescription: Boolean(item) ? item.description : ""
            toolTipShortcut: Boolean(item) ? item.shortcuts : ""

            navigation.panel: webInMore ? webMoreNavigationPanel : root.navigationPanel
            navigation.name: Boolean(item) ? item.id : ""
            navigation.order: Boolean(itemModel) ? itemModel.order : 0
            isClickOnKeyNavTriggered: false
            navigation.onTriggered: {
                if (btn.hasMenu) {
                    toggleMenuOpened()
                } else {
                    handleMenuItem()
                }
            }

            function toggleMenuOpened() {
                menuLoader.toggleOpened(item.subitems)
            }

            function handleMenuItem() {
                //! parity overlay (tablet, lote A): the popup closes, as a menu does, and the score is in sight again
                if (btn.webInMore) {
                    webMorePopup.close()
                }
                Qt.callLater(noteInputModel.handleMenuItem, item.id)
            }

            onClicked: {
                if (btn.hasMenu) {
                    toggleMenuOpened()
                } else {
                    handleMenuItem()
                }
            }

            mouseArea.onPressAndHold: function(event) {
                if (menuLoader.isMenuOpened || !btn.hasMenu) {
                    event.accepted = false // do not suppress the click event
                    return
                }

                btn.toggleMenuOpened()
            }

            StyledMenuLoader {
                id: menuLoader

                onHandleMenuItem: function(itemId) {
                    if (btn.webInMore) {
                        webMorePopup.close()
                    }
                    noteInputModel.handleMenuItem(itemId)
                }
            }
        }
    }

    FlatButton {
        id: customizeButton

        //! parity overlay (tablet, lote A): in the "More" popup where the bar overflows
        visible: !root.webOverflowing

        anchors.margins: 4

        width: gridView.cellWidth
        height: gridView.cellHeight

        icon: IconCode.SETTINGS_COG
        iconFont: ui.theme.toolbarIconsFont
        toolTipTitle: qsTrc("notation", "Customize toolbar")
        toolTipDescription: qsTrc("notation", "Show/hide toolbar buttons")
        transparent: true

        enabled: noteInputModel.isInputAllowed

        navigation.panel: root.navigationPanel
        navigation.order: 100
        navigation.accessible.name: qsTrc("notation", "Customize toolbar")

        onClicked: {
            customizePopup.toggleOpened()
        }

        NoteInputBarCustomisePopup {
            id: customizePopup

            anchorItem: !root.floating ? ui.rootItem : null
        }
    }

    //! parity overlay (tablet, lote A, touch only): where the bar overflows, "More" in the cog's place, and its popup
    //! with the buttons the bar doesn't show (the same buttons, which do the same and close it, as a menu's items),
    //! grouped by the bar's sections, and the cog at the end
    FlatButton {
        id: webMoreButton

        anchors.left: gridView.right
        anchors.leftMargin: 4
        anchors.verticalCenter: root.verticalCenter

        width: gridView.cellWidth
        height: gridView.cellHeight

        visible: root.webOverflowing

        icon: IconCode.MENU_THREE_DOTS
        iconFont: ui.theme.toolbarIconsFont
        //! The palettes' own "More" (context "palette"), which also opens what doesn't fit
        toolTipTitle: qsTrc("palette", "More")
        accentButton: webMorePopup.isOpened
        transparent: !accentButton

        enabled: noteInputModel.isInputAllowed

        navigation.panel: root.navigationPanel
        navigation.order: 100
        navigation.accessible.name: qsTrc("palette", "More")

        onClicked: {
            webMorePopup.toggleOpened()
        }

        StyledPopupView {
            id: webMorePopup

            //! Never wider than the page lets a popup be (PopupContent.qml's webMaxContentWidth, overlay): past that, the
            //! popup pans sideways with a scroll bar over its last row
            readonly property int maxContentWidth: Math.max(gridView.cellWidth, Math.min(root.maximumWidth - 2 * margins - 16,
                (contentItem && contentItem.webMaxContentWidth > 0) ? contentItem.webMaxContentWidth : 100000))

            anchorItem: ui.rootItem
            margins: 8

            contentWidth: Math.min(maxContentWidth, webMoreFlow.naturalWidth)
            contentHeight: webMoreFlow.height

            onOpened: {
                webMoreReportTimer.restart()
            }

            //! For the checks: the popup's buttons, by action, in the screen's logical px (the popup is a window of
            //! its own), once it has taken its place
            Timer {
                id: webMoreReportTimer
                interval: 300

                onTriggered: {
                    var buttons = {}
                    for (var g = 0; g < webMoreFlow.children.length; ++g) {
                        var group = webMoreFlow.children[g]
                        for (var c = 0; c < group.children.length; ++c) {
                            var cell = group.children[c]
                            for (var b = 0; cell && b < cell.children.length; ++b) {
                                var button = cell.children[b]
                                if (button.item && button.item.id) {
                                    var p = button.mapToGlobal(0, 0)
                                    buttons[button.item.id] = [ Math.round(p.x), Math.round(p.y), Math.round(button.width), Math.round(button.height) ]
                                }
                            }
                        }
                    }
                    console.info("note input bar: More opened, " + root.webReport() + ", buttons: " + JSON.stringify(buttons))
                }
            }

            NavigationPanel {
                id: webMoreNavigationPanel
                name: "NoteInputBarMore"
                section: webMorePopup.navigationSection
                order: 1
                enabled: webMorePopup.isOpened
                accessible.name: qsTrc("notation", "Note input toolbar")
            }

            Flow {
                id: webMoreFlow

                //! The groups on one row, with their spacing, and the cog
                readonly property int naturalWidth: {
                    var w = 0
                    var groups = prv.webHiddenGroups
                    for (var g = 0; g < groups.length; ++g) {
                        w += groups[g].length * (gridView.cellWidth + 4) - 4 + spacing
                    }
                    return w + gridView.cellWidth
                }

                width: webMorePopup.contentWidth
                spacing: 8

                Repeater {
                    model: prv.webHiddenGroups

                    Row {
                        id: webMoreGroup

                        required property var modelData

                        spacing: 4

                        Repeater {
                            model: webMoreGroup.modelData

                            Item {
                                id: webMoreCellItem

                                required property int modelData
                                readonly property bool webMoreCell: true

                                width: gridView.cellWidth
                                height: gridView.cellHeight

                                //! As GridViewDelegate passes the row's roles to the bar's buttons
                                Repeater {
                                    model: [ { itemModel: noteInputModel.get(webMoreCellItem.modelData) } ]
                                    delegate: noteInputButton
                                }
                            }
                        }
                    }
                }

                FlatButton {
                    width: gridView.cellWidth
                    height: gridView.cellHeight

                    icon: IconCode.SETTINGS_COG
                    iconFont: ui.theme.toolbarIconsFont
                    toolTipTitle: qsTrc("notation", "Customize toolbar")
                    toolTipDescription: qsTrc("notation", "Show/hide toolbar buttons")
                    transparent: true

                    enabled: noteInputModel.isInputAllowed

                    navigation.panel: webMoreNavigationPanel
                    navigation.order: 1000
                    navigation.accessible.name: qsTrc("notation", "Customize toolbar")

                    onClicked: {
                        webMorePopup.close()
                        if (webCustomizeLoader.item) {
                            webCustomizeLoader.item.toggleOpened()
                        }
                    }
                }
            }
        }

        //! The cog's popup, opened from "More" while the cog is in it
        Loader {
            id: webCustomizeLoader

            anchors.fill: parent
            active: root.webOverflow

            sourceComponent: NoteInputBarCustomisePopup {
                anchorItem: ui.rootItem
            }
        }
    }

    //! parity overlay (tablet, lote A): for the checks (keys/tablet-check.mjs, touchbar-check.mjs), in the
    //! screen's logical px: how many buttons the bar shows, and where "More" is
    function webReport() {
        var p = webMoreButton.mapToGlobal(0, 0)
        var bar = gridView.mapToGlobal(0, 0)
        var buttons = {}
        for (var i = 0; i < prv.webShownCount && i < prv.webEnds.length; ++i) {
            var item = noteInputModel.get(i)["item"]
            if (item) {
                buttons[item.id] = [ Math.round(bar.x + prv.webEnds[i] - gridView.cellWidth / 2), Math.round(bar.y + root.height / 2) ]
            }
        }
        return JSON.stringify({ shown: prv.webShownCount, count: noteInputModel.length, overflowing: root.webOverflowing,
                                more: [ Math.round(p.x), Math.round(p.y), Math.round(webMoreButton.width), Math.round(webMoreButton.height) ],
                                buttons: buttons })
    }

    function webLogReport() {
        if (root.webOverflow) {
            console.info("note input bar: " + root.webReport())
        }
    }

    onWebOverflowingChanged: Qt.callLater(root.webLogReport)
    onMaximumWidthChanged: {
        if (root.webOverflow) {
            Qt.callLater(root.webLogReport)
        }
    }

    Connections {
        target: noteInputModel
        enabled: root.webOverflow

        function onIsInputAllowedChanged() {
            Qt.callLater(root.webLogReport)
        }
    }

    states: [
        State {
            when: gridView.isHorizontal

            PropertyChanges {
                target: gridView
                width: prv.resolveHorizontalGridViewWidth()
                height: root.height
                sectionWidth: 1
                sectionHeight: root.height
                rows: 1
                columns: gridView.noLimit
            }

            AnchorChanges {
                target: customizeButton
                anchors.left: gridView.right
                anchors.verticalCenter: root.verticalCenter
            }
        },
        State {
            when: !gridView.isHorizontal

            PropertyChanges {
                target: gridView
                width: root.width
                height: prv.resolveVerticalGridViewHeight()
                sectionWidth: root.width
                sectionHeight: 1
                rows: gridView.noLimit
                columns: 2
            }

            AnchorChanges {
                target: customizeButton
                anchors.top: gridView.bottom
                anchors.right: parent.right
            }
        }
    ]
}
