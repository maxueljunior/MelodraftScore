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
import QtQuick.Window

import Muse.Ui 1.0
import Muse.UiComponents

import MuseScore.NotationScene 1.0
import MuseScore.Palette 1.0
import MuseScore.InstrumentsScene 1.0
import MuseScore.Inspector
import MuseScore.Playback
import MuseScore.AppShell 1.0

Item {
    id: root

    //! parity overlay (item 2f3, touch): a screen narrower than the desktop's smallest window (AppWindow.qml,
    //! minimumWidth 1050), where the desktop has no layout to follow. There the left frame (Palettes, Layout,
    //! Properties) is a drawer over the score, closed at the start and closed again by a tap outside it, with
    //! a button at the score's left edge that opens it again; the bars scroll sideways instead of being cut
    //! off. On a screen narrower or lower (minimumHeight 500) than the desktop's smallest window, the mixer
    //! also opens over the score and closes with a tap outside it. At 1050 x 500 and larger, nothing changes.
    readonly property bool narrow: width > 0 && width < 1050
    readonly property int windowHeight: Window.window ? Window.window.height : 0
    readonly property bool mixerAsDrawer: narrow || (windowHeight > 0 && windowHeight < 500)

    readonly property bool leftDrawerOpen: narrow && leftPanel.visible
    readonly property bool mixerDrawerOpen: mixerAsDrawer && bottomPanels.visible
    //! parity overlay (item 2f7a, touch): History, at the right, is a drawer from the right on a narrow screen
    readonly property bool historyDrawerOpen: narrow && rightPanel.visible

    function updateDrawers() {
        if (narrow) {
            panelsModel.closeLeftPanelsAsDrawer()
        } else {
            panelsModel.reopenLeftPanelsClosedAsDrawer()
        }
        //! parity overlay (item 2f6): a mixer kept open in the workspace isn't opened over the score either
        panelsModel.setMixerAsDrawer(mixerAsDrawer)
        //! parity overlay (item 2f7a): nor History
        panelsModel.setHistoryAsDrawer(narrow)
    }

    onNarrowChanged: updateDrawers()
    onMixerAsDrawerChanged: panelsModel.setMixerAsDrawer(mixerAsDrawer)
    Component.onCompleted: {
        panelsModel.init()
        updateDrawers()
    }

    //! NOTE View > Toolbars > Note input ("toggle-noteinput") shows and hides it (WebPanelsState, item 2f1)
    Flickable {
        id: toolbars

        anchors.left: parent.left
        anchors.right: parent.right
        visible: panelsModel.isNoteInputBarOpen
        height: visible ? notToolBar.height : 0

        //! parity overlay (item 2f3): scrolls sideways on a narrow screen
        contentWidth: root.narrow ? notToolBar.width : width
        contentHeight: height
        flickableDirection: Flickable.HorizontalFlick
        boundsBehavior: Flickable.StopAtBounds
        interactive: root.narrow && contentWidth > width
        clip: root.narrow

        ScrollBar.horizontal: StyledScrollBar {}

        NoteInputBar {
            id: notToolBar

            //! parity overlay (item 2f3): the room the bar has, as the desktop gives it the toolbar's width
            //! (NotationPage.qml); with none, the bar left out its last three buttons (Voice 1, Voice 2, Add).
            //! On a narrow screen the bar scrolls, so it has all the room it needs.
            maximumWidth: root.narrow ? 100000 : toolbars.width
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

        //! parity overlay (item 2f7a): and the Selection filter, a tab of this frame on the desktop too
        readonly property var panelNames: [ "palettesPanel", "instrumentsPanel", "inspectorPanel", "selectionFiltersPanel" ]
        readonly property var tabs: panelsModel.leftTabs
        readonly property string currentName: panelsModel.leftCurrent

        function panelTitle(name) {
            switch (name) {
            case "palettesPanel": return qsTrc("appshell", "Palettes")
            case "instrumentsPanel": return qsTrc("appshell", "Layout")
            case "inspectorPanel": return qsTrc("appshell", "Properties")
            case "selectionFiltersPanel": return qsTrc("appshell", "Selection filter")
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
        anchors.bottom: root.mixerAsDrawer ? statusBar.top : bottomPanels.top
        anchors.left: parent.left
        visible: tabs.length > 0
        width: visible ? 300 : 0
        z: root.narrow ? 4 : 0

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

            //! parity overlay (item 2f7a): made when it is shown with a score open, as the desktop makes it on
            //! a notation page that has a score: its models read the score's filter when they load, and
            //! "Select all" and "Clear all" follow only the filter's own changes after that (made at the
            //! start, before a score, "Select all" stayed enabled with everything selected).
            Loader {
                active: panelsModel.hasNotation && leftPanel.visible
                        && leftPanel.currentName === "selectionFiltersPanel"

                sourceComponent: SelectionFilterPanel {}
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
        anchors.left: root.narrow ? parent.left : leftPanel.right
        anchors.right: root.narrow ? parent.right : rightPanel.left
        anchors.bottom: touchBar.top

        //! parity overlay (item 2f7b): View > Navigator and View > Braille, as the desktop's NotationPage.qml
        isNavigatorVisible: panelsModel.isNavigatorVisible
        isBraillePanelVisible: panelsModel.isBraillePanelVisible
        isMainView: true
    }

    //! parity overlay (item 2f7a): the desktop's History panel (NotationPage.qml, location Right), the one panel
    //! at the right of the score, alone in its frame: the title bar of DockTitleBar.qml with the panel's menu
    //! (Close), then the panel, 300 px wide, from the toolbars down to the horizontal panels, as the left frame.
    //! View > History and Edit > History open and close it. On a narrow screen (item 2f3) it is a drawer from
    //! the right over the score, closed by a tap outside it.
    Rectangle {
        id: rightPanel

        anchors.top: toolbars.bottom
        anchors.bottom: root.mixerAsDrawer ? statusBar.top : bottomPanels.top
        anchors.right: parent.right
        visible: panelsModel.isHistoryOpen
        width: visible ? 300 : 0
        z: root.narrow ? 4 : 0

        color: ui.theme.backgroundPrimaryColor

        Item {
            id: rightTitleBar

            anchors.top: parent.top
            width: parent.width
            height: implicitHeight
            implicitHeight: rightTitleRow.implicitHeight + rightTitleRow.anchors.topMargin + rightTitleRow.anchors.bottomMargin

            WebDockMenuModel {
                id: rightTitleBarMenu
                panelName: "undoHistoryPanel"
            }

            RowLayout {
                id: rightTitleRow
                anchors.fill: parent
                anchors.topMargin: 2
                anchors.bottomMargin: 2
                anchors.leftMargin: 12
                anchors.rightMargin: 12

                spacing: 4

                StyledTextLabel {
                    Layout.fillWidth: true

                    text: qsTrc("notation", "History")
                    font: ui.theme.bodyBoldFont
                    horizontalAlignment: Qt.AlignLeft
                }

                MenuButton {
                    width: 20
                    height: width

                    menuModel: rightTitleBarMenu

                    onHandleMenuItem: function(itemId) {
                        rightTitleBarMenu.handleMenuItem(itemId)
                    }
                }
            }
        }

        UndoHistoryPanel {
            anchors.top: rightTitleBar.bottom
            anchors.bottom: parent.bottom
            anchors.left: parent.left
            anchors.right: parent.right
        }

        //! The dock separator between the score and the frame
        SeparatorLine {
            anchors.left: parent.left
            orientation: Qt.Vertical
        }
    }

    //! parity overlay (item 2f5, touch): the touch bar (the note letters, the arrows, Esc and Undo), under
    //! the score, across the score's width, on a touch screen only
    WebTouchBar {
        id: touchBar

        anchors.left: notationView.left
        anchors.right: notationView.right
        anchors.bottom: root.mixerAsDrawer ? statusBar.top : bottomPanels.top

        visible: isOpen
        height: visible ? implicitHeight : 0
    }

    //! parity overlay (item 2f3, touch): over the score while a drawer is open; a tap on it closes the
    //! drawers and does nothing else (it doesn't select or add a note). Over the touch bar too (item 2f5).
    Rectangle {
        id: drawerScrim

        anchors.top: notationView.top
        anchors.left: notationView.left
        anchors.right: notationView.right
        anchors.bottom: touchBar.bottom
        z: 2

        visible: root.leftDrawerOpen || root.mixerDrawerOpen || root.historyDrawerOpen
        color: "#000000"
        opacity: 0.2

        MouseArea {
            anchors.fill: parent
            acceptedButtons: Qt.AllButtons
            hoverEnabled: true

            onPressed: function(mouse) {
                mouse.accepted = true

                if (root.leftDrawerOpen) {
                    panelsModel.closeLeftPanelsAsDrawer()
                }

                if (root.mixerDrawerOpen) {
                    panelsModel.closePanel("mixerPanel")
                }

                if (root.historyDrawerOpen) {
                    panelsModel.closePanel("undoHistoryPanel")
                }
            }

            onWheel: function(wheel) {
                wheel.accepted = true
            }
        }
    }

    //! parity overlay (item 2f3, touch): the drawer's button, at the score's left edge while the left
    //! panels are closed on a narrow screen; it opens them again as the drawer closed them.
    FlatButton {
        id: drawerButton

        anchors.left: parent.left
        anchors.top: notationView.top
        anchors.topMargin: 40
        z: 3

        visible: root.narrow && !leftPanel.visible

        orientation: Qt.Horizontal
        icon: IconCode.SMALL_ARROW_RIGHT
        text: leftPanel.panelTitle(panelsModel.drawerCurrent)

        onClicked: {
            panelsModel.reopenLeftPanelsAsDrawer()
        }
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
        property int dockHeight: Math.max(100, Math.min(520, panelHeight + tabBar.height + 12))
        // parity overlay (item 2f3): as a drawer over the score, it leaves 48 px of the score to tap
        height: visible ? (root.mixerAsDrawer ? Math.max(0, Math.min(dockHeight, statusBar.y - toolbars.y - toolbars.height - 48)) : dockHeight) : 0
        z: root.mixerAsDrawer ? 4 : 0
        clip: root.mixerAsDrawer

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

        //! parity overlay (item 2f3): on a narrow screen it scrolls sideways instead of being cut off at the
        //! right, with room for the selection's description and the controls at the right
        Flickable {
            id: statusBarFlickable

            anchors.fill: parent
            anchors.topMargin: 1

            contentWidth: root.narrow ? Math.max(width, 640) : width
            contentHeight: height
            flickableDirection: Flickable.HorizontalFlick
            boundsBehavior: Flickable.StopAtBounds
            interactive: root.narrow && contentWidth > width
            clip: root.narrow

            NotationStatusBar {
                width: statusBarFlickable.contentWidth
                height: statusBarFlickable.height
            }
        }
    }
}
