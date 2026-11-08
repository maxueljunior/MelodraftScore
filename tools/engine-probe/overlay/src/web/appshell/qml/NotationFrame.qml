/*
 * SPDX-License-Identifier: GPL-3.0-only
 * MuseScore-Studio-CLA-applies
 *
 * MuseScore Studio
 * Music Composition & Notation
 *
 * Copyright (C) 2025 MuseScore Limited and others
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
import QtQuick.Layouts

import Muse.Ui 1.0
import Muse.UiComponents

import MuseScore.NotationScene 1.0
import MuseScore.Palette 1.0
import MuseScore.InstrumentsScene 1.0
import MuseScore.Inspector
import MuseScore.Playback
import MuseScore.AppShell 1.0

Item {

    //! NOTE View > Toolbars > Note input ("toggle-noteinput") shows and hides it (WebPanelsState, item 2f1)
    Item {
        id: toolbars

        anchors.left: parent.left
        anchors.right: parent.right
        visible: panelsModel.isNoteInputBarOpen
        height: visible ? notToolBar.height : 0

        NoteInputBar {
            id: notToolBar
        }
    }

    WebPanelsModel {
        id: panelsModel
    }

    //! NOTE parity overlay (item 2f1): the desktop's left dock frame (DockFrame.qml) with Palettes, Layout and
    //! Properties, which View > Palettes, Layout and Properties (F9, F7, F8) and each tab's Close open and
    //! close (WebPanelsState keeps the order of the tabs and the current one). Two or more panels: a tab bar
    //! of 35 px and a 12 px gap; one panel: a title bar with its name and its menu; none: no frame, and the
    //! score takes the width. 300 px wide, as the desktop's verticalPanelDefaultWidth.
    Rectangle {
        id: leftPanel

        readonly property var panelNames: [ "palettesPanel", "instrumentsPanel", "inspectorPanel" ]
        readonly property var tabs: panelsModel.leftTabs
        readonly property string currentName: panelsModel.leftCurrent

        function panelTitle(name) {
            switch (name) {
            case "palettesPanel": return qsTrc("appshell", "Palettes")
            case "instrumentsPanel": return qsTrc("appshell", "Layout")
            case "inspectorPanel": return qsTrc("appshell", "Properties")
            }
            return ""
        }

        function panelContextMenu(name) {
            switch (name) {
            case "palettesPanel": return palettesPanel.contextMenuModel
            case "instrumentsPanel": return layoutPanel.contextMenuModel
            }
            return null
        }

        anchors.top: toolbars.bottom
        anchors.bottom: bottomPanels.top
        anchors.left: parent.left
        visible: tabs.length > 0
        width: visible ? 300 : 0

        color: ui.theme.backgroundPrimaryColor

        //! The desktop's DockTitleBar, for a frame with one panel
        Item {
            id: leftTitleBar

            anchors.top: parent.top
            width: parent.width
            visible: leftPanel.tabs.length === 1
            height: visible ? implicitHeight : 0
            implicitHeight: leftTitleRow.implicitHeight + leftTitleRow.anchors.topMargin + leftTitleRow.anchors.bottomMargin

            WebDockMenuModel {
                id: leftTitleBarMenu
                panelName: leftPanel.tabs.length === 1 ? leftPanel.tabs[0] : ""
                customMenuModel: leftPanel.panelContextMenu(panelName)
            }

            RowLayout {
                id: leftTitleRow
                anchors.fill: parent
                anchors.topMargin: 2
                anchors.bottomMargin: 2
                anchors.leftMargin: 12
                anchors.rightMargin: 12

                spacing: 4

                StyledTextLabel {
                    Layout.fillWidth: true

                    text: leftPanel.panelTitle(leftTitleBarMenu.panelName)
                    font: ui.theme.bodyBoldFont
                    horizontalAlignment: Qt.AlignLeft
                }

                MenuButton {
                    width: 20
                    height: width

                    menuModel: leftTitleBarMenu

                    onHandleMenuItem: function(itemId) {
                        leftTitleBarMenu.handleMenuItem(itemId)
                    }
                }
            }
        }

        //! The desktop's DockTabBar, for a frame with two or more panels
        Rectangle {
            id: leftTabBar

            anchors.top: parent.top
            width: parent.width
            visible: leftPanel.tabs.length > 1
            height: visible ? 35 : 0

            clip: true
            color: ui.theme.backgroundSecondaryColor

            ListView {
                id: tabsView

                anchors.top: parent.top
                anchors.bottom: parent.bottom
                anchors.left: parent.left

                width: Math.min(contentWidth, leftTabBar.width + 1) // + 1: the rightmost separator isn't seen

                orientation: Qt.Horizontal
                interactive: false
                spacing: 0

                model: leftPanel.tabs

                delegate: WebDockPanelTab {
                    id: tab

                    required property string modelData

                    text: leftPanel.panelTitle(modelData)
                    isCurrent: leftPanel.currentName === modelData
                    contextMenuModel: tabMenu

                    WebDockMenuModel {
                        id: tabMenu
                        panelName: tab.modelData
                        customMenuModel: leftPanel.panelContextMenu(tab.modelData)
                    }

                    onClicked: {
                        panelsModel.setLeftCurrent(modelData)
                    }

                    onHandleContextMenuItemRequested: function(itemId) {
                        tabMenu.handleMenuItem(itemId)
                    }
                }
            }

            Item {
                anchors.left: tabsView.right
                anchors.right: parent.right
                anchors.bottom: parent.bottom
                height: 1

                SeparatorLine {}
            }
        }

        StackLayout {
            anchors.top: leftTabBar.visible ? leftTabBar.bottom : leftTitleBar.visible ? leftTitleBar.bottom : parent.top
            anchors.topMargin: leftTabBar.visible ? 12 : 0
            anchors.bottom: parent.bottom
            anchors.left: parent.left
            anchors.right: parent.right
            currentIndex: Math.max(0, leftPanel.panelNames.indexOf(leftPanel.currentName))

            PalettesPanel {
                id: palettesPanel
            }

            LayoutPanel {
                id: layoutPanel
            }

            InspectorForm {
                notationView: notationView.paintView
            }
        }

        //! The dock separator between the frame and the score
        SeparatorLine {
            anchors.right: parent.right
            orientation: Qt.Vertical
        }
    }

    NotationView {
        id: notationView
        name: "MainNotationView"

        anchors.top: toolbars.bottom
        anchors.left: leftPanel.right
        anchors.right: parent.right
        anchors.bottom: bottomPanels.top

        isNavigatorVisible: false
        isBraillePanelVisible: false
        isMainView: true
    }

    //! NOTE The desktop's horizontal panels, at the bottom across the whole window. The web shell has
    //! no docking, so this draws what DockFrame draws for a horizontal panel: a tab with the panel's
    //! menu, a 12 px gap, then the panel. Only the mixer so far.
    Rectangle {
        id: bottomPanels

        anchors.left: parent.left
        anchors.right: parent.right
        anchors.bottom: statusBar.top

        visible: panelsModel.isMixerOpen
        // As DockPanel's resize(): the mixer gets its content's height, within the desktop's 100 to
        // 520 px for horizontal panels; 368 before it has any. The desktop also lets the user drag it.
        property int panelHeight: mixerLoader.item && mixerLoader.item.implicitHeight > 0 ? mixerLoader.item.implicitHeight : 368
        height: visible ? Math.max(100, Math.min(520, panelHeight + tabBar.height + 12)) : 0

        color: ui.theme.backgroundPrimaryColor

        SeparatorLine { anchors.top: parent.top }

        NavigationSection {
            id: mixerNavigationSection
            name: "MixerPanelSection"
            order: 5
            enabled: bottomPanels.visible
        }

        Rectangle {
            id: tabBar

            anchors.top: parent.top
            anchors.topMargin: 1
            width: parent.width
            height: 35

            color: ui.theme.backgroundSecondaryColor

            WebDockMenuModel {
                id: mixerDockMenu
                panelName: "mixerPanel"
            }

            StyledTabButton {
                id: mixerTab

                readonly property real buttonPadding: 6

                height: 35
                width: implicitWidth
                isCurrent: true

                leftPadding: 10
                rightPadding: buttonPadding + 1
                topPadding: 0
                bottomPadding: 1

                text: qsTrc("appshell", "Mixer")

                contentItem: Row {
                    spacing: mixerTab.buttonPadding

                    StyledTextLabel {
                        anchors.verticalCenter: parent.verticalCenter
                        horizontalAlignment: Qt.AlignLeft
                        font: ui.theme.bodyBoldFont
                        text: mixerTab.text
                    }

                    MenuButton {
                        height: 20
                        width: height
                        anchors.verticalCenter: parent.verticalCenter

                        menuModel: mixerDockMenu

                        onHandleMenuItem: function(itemId) {
                            mixerDockMenu.handleMenuItem(itemId)
                        }
                    }
                }

                background: Rectangle {
                    color: ui.theme.backgroundPrimaryColor
                }

                SeparatorLine {
                    anchors.right: parent.right
                    orientation: Qt.Vertical
                }
            }

            SeparatorLine { anchors.bottom: parent.bottom; anchors.left: mixerTab.right; anchors.right: parent.right }
        }

        Loader {
            id: mixerLoader

            anchors.top: tabBar.bottom
            anchors.topMargin: 12
            anchors.left: parent.left
            anchors.right: parent.right
            anchors.bottom: parent.bottom

            //! NOTE Made on first open and kept, as the desktop keeps a closed dock's content
            active: false

            sourceComponent: MixerPanel {
                navigationSection: mixerNavigationSection
                contentNavigationPanelOrderStart: 2

                Component.onCompleted: {
                    mixerDockMenu.customMenuModel = contextMenuModel
                }
            }
        }

        onVisibleChanged: {
            if (!visible) {
                return
            }

            mixerLoader.active = true
        }
    }

    //! NOTE The desktop's status bar (DockStatusBar in NotationPage.qml): 28 px at the very bottom,
    //! across the whole window, under the horizontal panels, with the dock separator above it.
    //! View > Toolbars > Status bar ("toggle-statusbar") shows and hides it (WebPanelsState).
    Rectangle {
        id: statusBar

        anchors.left: parent.left
        anchors.right: parent.right
        anchors.bottom: parent.bottom

        visible: panelsModel.isStatusBarOpen
        height: visible ? 28 + 1 : 0

        color: ui.theme.backgroundPrimaryColor

        SeparatorLine { anchors.top: parent.top }

        NotationStatusBar {
            anchors.fill: parent
            anchors.topMargin: 1
        }
    }
}
