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

    //! parity overlay (item 2f7c, touch): the bottom frame is a drawer over the score only while the mixer is
    //! its current tab; the piano keyboard, the timeline and the percussion panel are used with the score, so
    //! there they stay under it (with 48 px of the score left at least)
    readonly property bool bottomAsDrawer: mixerAsDrawer && panelsModel.bottomCurrent === "mixerPanel"

    readonly property bool leftDrawerOpen: narrow && leftPanel.visible
    readonly property bool mixerDrawerOpen: bottomAsDrawer && bottomPanels.visible
    //! parity overlay (item 2f7a, touch): History, at the right, is a drawer from the right on a narrow screen
    readonly property bool historyDrawerOpen: narrow && rightPanel.visible

    //! parity overlay (item 4e, a phone upright): the side frames are 300 wide, as the desktop's; as drawers on a
    //! page narrower than that (a phone at 1.5 has 262) they covered the whole score and the touch bar, with nothing
    //! left outside to tap to close them. A drawer leaves 48 of the page, as the mixer's does of its height.
    //! Tablet layout (2026-11-14, touch only): on a tablet upright the drawer takes about 62 % of the width (264 of 426 on
    //! an Android tablet, which had 300, 70 %), so that more of the score stays in sight beside it; never under 240, nor
    //! narrower than it was on a phone (width - 48)
    readonly property int sidePanelWidth: !narrow ? 300
                                          : sideTabs ? Math.max(Math.min(240, width - 48), Math.min(300, Math.round(width * 0.62)))
                                          : Math.max(120, Math.min(300, width - 48))

    //! Tablet layout (2026-11-14, touch only): on a touch screen (where the touch bar is) the drawer's buttons are
    //! tabs in a narrow strip at the left edge, where the drawer comes from, instead of buttons over the score that
    //! hid its title and first system. A narrow window with a mouse keeps the buttons of item 7e, as before.
    readonly property bool sideTabs: narrow && touchBar.isOpen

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

        //! parity overlay (item 2i2): only shown, not grabbed, as the top row's (Main.qml): over the bar's lower 16 px it
        //! took the clicks and taps meant for the buttons under it
        ScrollBar.horizontal: StyledScrollBar { interactive: false }

        NoteInputBar {
            id: notToolBar

            //! parity overlay (item 2f3): the room the bar has, as the desktop gives it the toolbar's width
            //! (NotationPage.qml); with none, the bar left out its last three buttons (Voice 1, Voice 2, Add).
            //! On a narrow screen the bar scrolls, so it has all the room it needs.
            //! Tablet, lote A (docs/TABLET.md, 2026-11-14): on a narrow touch screen it shows the buttons that fit and
            //! puts the others in its "More" popup instead (NoteInputBar.qml, overlay); it doesn't scroll there
            maximumWidth: !root.narrow ? toolbars.width : webOverflow ? toolbars.width - 4 : 100000
            webOverflow: root.narrow && touchBar.isOpen
        }
    }

    //! parity overlay (item 7b, touch): where the note input bar has more buttons out of sight, a chevron says so and
    //! scrolls to them
    WebScrollHints {
        anchors.fill: toolbars
        flickable: toolbars
        visible: toolbars.visible
        name: "note input bar"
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
        anchors.bottom: root.bottomAsDrawer ? drumsetPanel.top : bottomPanels.top
        anchors.left: parent.left
        visible: tabs.length > 0
        width: visible ? root.sidePanelWidth : 0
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
        anchors.left: root.narrow ? (root.sideTabs ? sideTabsStrip.right : parent.left) : leftPanel.right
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
        anchors.bottom: root.bottomAsDrawer ? drumsetPanel.top : bottomPanels.top
        anchors.right: parent.right
        visible: panelsModel.isHistoryOpen
        width: visible ? root.sidePanelWidth : 0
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

        //! Tablet layout: across the whole width, under the side tabs too, so that the keys keep their room
        anchors.left: root.sideTabs ? parent.left : notationView.left
        anchors.right: notationView.right
        anchors.bottom: root.bottomAsDrawer ? drumsetPanel.top : bottomPanels.top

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
    //! parity overlay (item 7e, an exception the user accepted): a button for each of the drawer's tabs, as the
    //! desktop shows the frame's tabs (Palettes, Layout, Properties) beside the score at all times. Before, one
    //! button showed the current tab only, and Layout, where the desktop adds an instrument (Add > New
    //! instrument), was out of sight until the drawer was open on another tab. Each opens the drawer on its own
    //! tab; the current one keeps the arrow, and with Palettes current (the default) it is where and as the one
    //! button was. On a touch screen (where the touch bar is: there may be no keyboard for the I key), with a score
    //! open, "Add/remove instruments" follows them: the desktop's action "instruments", the one I dispatches.
    //! The buttons wrap onto more rows where they don't fit (a phone upright), leaving 48 px of the score.
    Flow {
        id: drawerButtons

        anchors.left: parent.left
        anchors.top: notationView.top
        anchors.topMargin: 40
        width: Math.max(0, notationView.width - 48)
        z: 3

        spacing: 4
        visible: root.narrow && !root.sideTabs && !leftPanel.visible

        //! For the checks (keys/instruments-check.mjs): the buttons shown, in the window's logical pixels
        function report() {
            if (!visible) {
                return
            }

            var shown = []
            for (var i = 0; i < children.length; ++i) {
                var button = children[i]
                if (!button.buttonName || !button.visible) {
                    continue
                }

                var p = button.mapToItem(null, 0, 0)
                shown.push({ name: button.buttonName, text: button.text, current: button.icon === IconCode.SMALL_ARROW_RIGHT,
                             x: Math.round(p.x), y: Math.round(p.y), width: Math.round(button.width), height: Math.round(button.height) })
            }

            console.info("drawer buttons: " + JSON.stringify(shown))
        }

        onPositioningComplete: Qt.callLater(report)
        onVisibleChanged: Qt.callLater(report)

        Repeater {
            model: panelsModel.drawerTabs

            FlatButton {
                required property string modelData
                readonly property string buttonName: modelData

                orientation: Qt.Horizontal
                icon: modelData === panelsModel.drawerCurrent ? IconCode.SMALL_ARROW_RIGHT : IconCode.NONE
                text: leftPanel.panelTitle(modelData)
                //! As wide as their names, as the one with the arrow (a text button alone is at least 132 wide)
                margins: 12
                minWidth: 24

                onClicked: {
                    panelsModel.reopenLeftPanelsAsDrawerOn(modelData)
                }
            }
        }

        FlatButton {
            readonly property string buttonName: "addInstruments"

            visible: touchBar.isOpen && panelsModel.hasNotation

            orientation: Qt.Horizontal
            icon: IconCode.PLUS
            text: qsTrc("action", "Add/remove instruments")

            onClicked: {
                panelsModel.addInstruments()
            }
        }
    }

    //! Tablet layout (2026-11-14, touch only): the drawer's tabs at the left edge of the score, written upwards as the
    //! tabs of a binder: Palettes, Layout and Properties (and the Selection filter when the workspace has it), each
    //! opening the drawer on its own tab, as the buttons of item 7e did; then "Add/remove instruments" (the action I
    //! dispatches). 32 wide (48 px at the tablet's 1.5), as tall as the score; it scrolls when the tabs are taller.
    //! The drawer, when open, lies over it.
    Rectangle {
        id: sideTabsStrip

        anchors.top: toolbars.bottom
        anchors.bottom: touchBar.top
        anchors.left: parent.left
        width: visible ? 32 : 0
        z: 1

        visible: root.sideTabs
        color: ui.theme.backgroundSecondaryColor

        //! For the checks (keys/instruments-check.mjs): as the buttons of item 7e, in the same line of the log
        function report() {
            if (!visible) {
                return
            }

            var shown = []
            var buttons = Array.prototype.slice.call(sideTabsColumn.children)
            buttons.push(addInstrumentsTab)
            for (var i = 0; i < buttons.length; ++i) {
                var button = buttons[i]
                if (!button.buttonName || !button.visible) {
                    continue
                }

                var p = button.mapToItem(null, 0, 0)
                shown.push({ name: button.buttonName, text: button.text || button.navigation.accessible.name,
                             current: button.buttonName === panelsModel.drawerCurrent,
                             x: Math.round(p.x), y: Math.round(p.y), width: Math.round(button.width), height: Math.round(button.height) })
            }

            console.info("drawer buttons: " + JSON.stringify(shown))
        }

        onVisibleChanged: Qt.callLater(report)

        //! Tablet, lote A: again when the drawer's current tab changes (it opens on the tab tapped)
        Connections {
            target: panelsModel

            function onOpenChanged() {
                Qt.callLater(sideTabsStrip.report)
            }
        }

        //! The tabs scroll, if they must, between the top and "Add/remove instruments", which stays at the bottom: on an
        //! Android tablet on its side (240 logical px for the strip) Palettes, Layout, Properties and + fit as they are
        Flickable {
            id: sideTabsFlickable

            anchors.top: parent.top
            anchors.bottom: addInstrumentsArea.top
            anchors.left: parent.left
            anchors.right: parent.right
            anchors.rightMargin: 1

            contentWidth: width
            contentHeight: sideTabsColumn.height
            flickableDirection: Flickable.VerticalFlick
            boundsBehavior: Flickable.StopAtBounds
            interactive: contentHeight > height
            clip: true

            Column {
                id: sideTabsColumn

                width: sideTabsFlickable.width
                topPadding: 2
                spacing: 0

                onPositioningComplete: Qt.callLater(sideTabsStrip.report)

                Repeater {
                    model: panelsModel.drawerTabs

                    FlatButton {
                        id: sideTab

                        required property string modelData
                        readonly property string buttonName: modelData

                        width: sideTabsColumn.width
                        height: Math.ceil(sideTabMetrics.advanceWidth) + 14 // 7 above and below the name

                        transparent: true
                        text: leftPanel.panelTitle(modelData)
                        navigation.accessible.name: text

                        TextMetrics {
                            id: sideTabMetrics
                            font: ui.theme.bodyFont
                            text: sideTab.text
                        }

                        contentItem: Item {
                            StyledTextLabel {
                                anchors.centerIn: parent
                                rotation: -90
                                text: sideTab.text
                                font: ui.theme.bodyFont
                            }
                        }

                        onClicked: {
                            panelsModel.reopenLeftPanelsAsDrawerOn(modelData)
                        }
                    }
                }
            }
        }

        Column {
            id: addInstrumentsArea

            anchors.bottom: parent.bottom
            anchors.left: parent.left
            anchors.right: parent.right
            anchors.rightMargin: 1
            visible: panelsModel.hasNotation
            height: visible ? implicitHeight : 0

            Item {
                width: parent.width
                height: 5

                Rectangle {
                    anchors.centerIn: parent
                    width: parent.width - 12
                    height: 1
                    color: ui.theme.strokeColor
                }
            }

            FlatButton {
                id: addInstrumentsTab

                readonly property string buttonName: "addInstruments"

                width: parent.width
                height: width

                transparent: true
                icon: IconCode.PLUS
                text: ""
                navigation.accessible.name: qsTrc("action", "Add/remove instruments")
                toolTipTitle: qsTrc("action", "Add/remove instruments")

                onClicked: {
                    panelsModel.addInstruments()
                }
            }
        }

        //! The separator between the strip and the score, as the dock's
        SeparatorLine {
            anchors.right: parent.right
            orientation: Qt.Vertical
        }
    }

    //! parity overlay (item 7e): the left panels, in the app's log, for the checks (keys/instruments-check.mjs)
    Connections {
        target: panelsModel

        function onOpenChanged() {
            Qt.callLater(root.reportLeftPanels)
        }
    }

    function reportLeftPanels() {
        console.info("left panels: " + panelsModel.leftTabs.join(",") + ", current: " + panelsModel.leftCurrent
                     + ", drawer open: " + root.leftDrawerOpen)
    }

    //! NOTE The desktop's horizontal panels, at the bottom across the whole window. The web shell has
    //! no docking, so this draws what DockFrame draws for horizontal panels: a tab bar (also for one panel),
    //! with the "···" menu on the current tab and the current panel's toolbar after the tabs, a 12 px gap,
    //! then the panel.
    //! parity overlay (item 2f7c): Mixer, Piano keyboard, Timeline and Percussion, the desktop's group
    //! HORIZONTAL_PANELS, share this frame as tabs (WebPanelsState keeps their order and the current one).
    //! The frame's height follows the desktop's: a frame opened empty gets its first panel's height (the
    //! mixer's and the percussion panel's content, 200 px for the others); it keeps it when other panels are
    //! added, and the mixer and the percussion panel resize it to their content when they are shown
    //! (DockPanel.resize, on panelShown). Closed, it keeps its height for the next panel opened, as the
    //! desktop's dock layout does. The desktop also lets the user drag it.
    Rectangle {
        id: bottomPanels

        readonly property var tabs: panelsModel.bottomTabs
        readonly property string currentName: panelsModel.bottomCurrent

        function panelTitle(name) {
            switch (name) {
            case "mixerPanel": return qsTrc("appshell", "Mixer")
            case "pianoKeyboardPanel": return qsTrc("appshell", "Piano keyboard")
            case "timelinePanel": return qsTrc("appshell", "Timeline")
            case "percussionPanel": return qsTrc("appshell", "Percussion")
            }
            return ""
        }

        function panelLoader(name) {
            switch (name) {
            case "mixerPanel": return mixerLoader
            case "pianoKeyboardPanel": return pianoKeyboardLoader
            case "timelinePanel": return timelineLoader
            case "percussionPanel": return percussionLoader
            }
            return null
        }

        function panelContextMenu(name) {
            const loader = panelLoader(name)
            return loader && loader.item && loader.item.contextMenuModel ? loader.item.contextMenuModel : null
        }

        function panelToolbar(name) {
            const loader = panelLoader(name)
            return loader && loader.item && loader.item.toolbarComponent ? loader.item.toolbarComponent : null
        }

        //! The panels' height in the frame, under the tab bar and the gap; 0 until a panel first opens
        property int contentHeight: 0
        property int dockHeight: Math.max(100, Math.min(520, contentHeight + tabBar.height + 12))

        //! A panel's own height (DockPanel.height in NotationPage.qml, or its content's for the two that resize)
        function defaultContentHeight(name) {
            if (name === "mixerPanel") {
                return mixerLoader.item && mixerLoader.item.implicitHeight > 0 ? mixerLoader.item.implicitHeight : 368
            }
            return 200
        }

        //! parity overlay (item 2f7c, touch): where the mixer is a drawer over the score, its height is its own:
        //! the frame under the score keeps the height it had for the other panels when the drawer closes
        property int mixerDrawerContentHeight: 368
        readonly property int mixerDrawerHeight: Math.max(100, Math.min(520, mixerDrawerContentHeight + tabBar.height + 12))

        //! DockPanel.resize(), asked by the mixer and the percussion panel while they are shown
        function resizeRequested(name, newHeight) {
            if (name !== currentName || newHeight <= 0) {
                return
            }

            if (name === "mixerPanel" && root.mixerAsDrawer) {
                mixerDrawerContentHeight = newHeight
                return
            }

            contentHeight = newHeight
        }

        function showCurrent() {
            const loader = panelLoader(currentName)
            if (loader) {
                loader.active = true
            }

            if (currentName === "mixerPanel" && root.mixerAsDrawer) {
                mixerDrawerContentHeight = defaultContentHeight(currentName)
            } else if (contentHeight === 0) {
                contentHeight = defaultContentHeight(currentName)
            }

            //! panelShown: the mixer resizes to its content (resizePanelToContentHeight), and so does the
            //! percussion panel
            if (currentName === "mixerPanel" && mixerLoader.item) {
                mixerLoader.item.resizePanelToContentHeight()
            } else if (currentName === "percussionPanel" && percussionLoader.item) {
                percussionLoader.item.resizePanelToContentHeight()
            }
        }

        onCurrentNameChanged: {
            if (currentName !== "") {
                showCurrent()
            }
        }

        //! A workspace that keeps bottom panels open shows them at the start
        Component.onCompleted: {
            if (currentName !== "") {
                showCurrent()
            }
        }

        anchors.left: parent.left
        anchors.right: parent.right
        anchors.bottom: drumsetPanel.top

        visible: tabs.length > 0
        // parity overlay (item 2f3): it leaves 48 px of the score to tap, also as a drawer over the score
        height: visible ? Math.max(0, Math.min(root.bottomAsDrawer ? mixerDrawerHeight : dockHeight,
                                               drumsetPanel.y - toolbars.y - toolbars.height - 48)) : 0
        z: root.bottomAsDrawer ? 4 : 0
        clip: true

        color: ui.theme.backgroundPrimaryColor

        //! Lote E of docs/TABLET.md (the mixer by a finger): on a touch screen, a right click (a finger's press and
        //! hold, TouchLongPress) on the drawer where nothing of it takes one (the Mute and Solo buttons, the empty
        //! parts) stops here, as on the desktop, where nothing lies under the mixer, instead of going to the dimmed
        //! score under the drawer, which closed the mixer and opened the score's menu. Under everything else of the
        //! frame (the tabs keep their menus). On a desktop screen nothing of it is made.
        //! Lote G: a tap (a left press) where no control takes it (the titles beside the faders, the gaps between
        //! controls) stops here too, and does nothing: it went on to drawerScrim, under the drawer, which closed the
        //! mixer. So did the tap outside an open list of sounds or effects that Qt's popup replays to the window: the
        //! list closes and the mixer stays. The controls and the mixer's Flickable lie over this and take theirs first.
        MouseArea {
            anchors.fill: parent
            enabled: root.bottomAsDrawer && typeof (webTouchTarget) !== "undefined" && webTouchTarget > 0
            visible: enabled
            acceptedButtons: Qt.LeftButton | Qt.RightButton
        }

        SeparatorLine { anchors.top: parent.top }

        NavigationSection {
            id: mixerNavigationSection
            name: "MixerPanelSection"
            order: 5
            enabled: bottomPanels.visible
        }

        //! The desktop's DockTabBar
        Rectangle {
            id: tabBar

            anchors.top: parent.top
            anchors.topMargin: 1
            width: parent.width
            height: 35

            clip: true
            color: ui.theme.backgroundSecondaryColor

            ListView {
                id: bottomTabsView

                anchors.top: parent.top
                anchors.bottom: parent.bottom
                anchors.left: parent.left

                width: Math.min(contentWidth, tabBar.width + 1) // + 1: the rightmost separator isn't seen

                orientation: Qt.Horizontal
                interactive: false
                spacing: 0

                model: bottomPanels.tabs

                delegate: WebDockPanelTab {
                    id: bottomTab

                    required property string modelData

                    text: bottomPanels.panelTitle(modelData)
                    isCurrent: bottomPanels.currentName === modelData
                    contextMenuModel: bottomTabMenu

                    WebDockMenuModel {
                        id: bottomTabMenu
                        panelName: bottomTab.modelData
                        customMenuModel: bottomPanels.panelContextMenu(bottomTab.modelData)
                    }

                    onClicked: {
                        panelsModel.setBottomCurrent(modelData)
                    }

                    onHandleContextMenuItemRequested: function(itemId) {
                        bottomTabMenu.handleMenuItem(itemId)
                    }
                }
            }

            //! The current panel's toolbar (DockTabBar's toolbarLoader): the percussion panel's Write, Preview,
            //! Layout and Customize kit; the mixer's is empty
            Loader {
                id: bottomToolbarLoader

                anchors.top: parent.top
                anchors.left: bottomTabsView.right
                anchors.right: parent.right
                anchors.bottom: parent.bottom
                anchors.bottomMargin: 1

                sourceComponent: bottomPanels.panelToolbar(bottomPanels.currentName)
            }

            Item {
                anchors.left: bottomTabsView.right
                anchors.right: parent.right
                anchors.bottom: parent.bottom
                height: 1

                SeparatorLine {}
            }
        }

        Item {
            id: bottomStack

            anchors.top: tabBar.bottom
            anchors.topMargin: 12
            anchors.left: parent.left
            anchors.right: parent.right
            anchors.bottom: parent.bottom

            //! NOTE Each made when first shown and kept, as the desktop keeps a closed dock's content
            Loader {
                id: mixerLoader

                anchors.fill: parent
                visible: bottomPanels.currentName === "mixerPanel"
                active: false

                sourceComponent: MixerPanel {
                    navigationSection: mixerNavigationSection
                    contentNavigationPanelOrderStart: 2

                    onResizeRequested: function(newWidth, newHeight) {
                        bottomPanels.resizeRequested("mixerPanel", newHeight)
                    }
                }

                onLoaded: bottomPanels.showCurrent()
            }

            Loader {
                id: pianoKeyboardLoader

                anchors.fill: parent
                visible: bottomPanels.currentName === "pianoKeyboardPanel"
                active: false

                sourceComponent: PianoKeyboardPanel {
                    navigationSection: mixerNavigationSection
                    contentNavigationPanelOrderStart: 2
                }
            }

            Loader {
                id: timelineLoader

                anchors.fill: parent
                visible: bottomPanels.currentName === "timelinePanel"
                active: false

                sourceComponent: Timeline {
                    navigationSection: mixerNavigationSection
                    contentNavigationPanelOrderStart: 2
                }
            }

            Loader {
                id: percussionLoader

                anchors.fill: parent
                visible: bottomPanels.currentName === "percussionPanel"
                active: false

                sourceComponent: PercussionPanel {
                    navigationSection: mixerNavigationSection
                    contentNavigationPanelOrderStart: 2

                    onResizeRequested: function(newWidth, newHeight) {
                        bottomPanels.resizeRequested("percussionPanel", newHeight)
                    }
                }
            }
        }
    }

    //! parity overlay (item 2f7c): the desktop's old "Drumset tools" panel (NotationPage.qml, drumsetPanel: no
    //! group, not closable, no title, 64 px), a dock of its own at the bottom, under the horizontal panels.
    //! It opens by itself in note input on a drum staff when Preferences > Percussion has "Use the new
    //! percussion panel" off (WebPanelsModel, as the desktop's NotationPageModel).
    Rectangle {
        id: drumsetPanel

        anchors.left: parent.left
        anchors.right: parent.right
        anchors.bottom: statusBar.top

        visible: panelsModel.isDrumsetOpen
        height: visible ? 64 : 0

        color: ui.theme.backgroundPrimaryColor

        SeparatorLine { anchors.top: parent.top }

        Loader {
            anchors.fill: parent
            anchors.topMargin: 1
            active: drumsetPanel.visible

            sourceComponent: DrumsetPanel {
                navigationSection: mixerNavigationSection
                contentNavigationPanelOrderStart: 10
            }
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

            //! Tablet layout (2026-11-14): on a touch screen it fits the width instead, and what doesn't fit goes into its
            //! "···" menu (NotationStatusBar.qml)
            contentWidth: root.narrow && !touchBar.isOpen ? Math.max(width, 640) : width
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

        //! parity overlay (item 7b, touch): where the status bar has more out of sight, a chevron says so and scrolls to it
        WebScrollHints {
            anchors.fill: statusBarFlickable
            flickable: statusBarFlickable
            name: "status bar"
        }
    }
}
