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
import Muse.Cloud

import "internal/ScoresPage"

//! parity overlay (item 2i1 of docs/PARIDADE.md, the Home page): the tag's ScoresPage.qml, with what needs MuseScore.com
//! hidden on the web, which has no cloud module and no account: the "My online scores" tab, the "Score manager
//! (online)" button and "Convert…" (it sends the file to MuseScore.com's conversion). They wait for the user (the
//! exception "Muse Hub, conta e publicação online"; File > Save to cloud, Publish online and Convert file, item 2h,
//! aren't in the web's File menu either). The page shows "New & recent"; the tab chosen last stays in the settings
//! as it is ("project/homeScoresPageTabIndex"), unread and unwritten here. Each change is marked below.

FocusScope {
    id: root

    property string subSection: ""

    QtObject {
        id: prv

        readonly property int sideMargin: 46

        //! parity overlay (lote O of docs/TABLET.md, a touch screen): where the page is too low for a whole tile of the
        //! grid (294 logical px, and the grid's 8 px fades above and below it) between the tag's margins (the tablets
        //! on their side: on the Android one only the top 90 CSS px of "New score" showed, without its "+" or its
        //! name), the page's rows sit closer together and the buttons' panel is lower, and the grid makes its tiles
        //! lower if it still has to (ScoresGridView.qml). With a mouse, or where a tile fits, the tag's.
        readonly property bool webTouchScreen: typeof (webTouchTarget) !== "undefined" && webTouchTarget > 0
        readonly property bool webShort: prv.webTouchScreen && root.height > 0
                                         && root.height - (2 * prv.sideMargin + topLayout.height + controlsRow.height + 24 + 100) < 294 + 16
        readonly property int topMargin: prv.webShort ? 12 : prv.sideMargin
        readonly property int contentTopMargin: prv.webShort ? 4 : 24
        readonly property int buttonsPanelHeight: prv.webShort ? 56 : 100
    }

    //! lote O, for the touch checks: where the page's parts and the first tile are, in the screen's logical px
    function webLogLayout() {
        if (!prv.webTouchScreen || !root.visible) {
            return
        }
        function rect(item) {
            if (!item || !item.visible || item.width <= 0) {
                return null
            }
            var p = item.mapToGlobal(0, 0)
            return [Math.round(p.x), Math.round(p.y), Math.round(item.width), Math.round(item.height)]
        }
        var grid = contentLoader.item && contentLoader.item.item ? contentLoader.item.item : null
        var tile = grid && grid.webFirstTile ? grid.webFirstTile() : null
        console.info("home layout: " + JSON.stringify({
            short: prv.webShort,
            page: rect(root),
            title: rect(topLayout),
            controls: rect(controlsRow),
            content: rect(contentLoader),
            buttons: rect(buttonsPanel),
            tile: tile
        }))
    }

    Timer {
        id: webLayoutTimer
        interval: 800
        repeat: false
        onTriggered: root.webLogLayout()
    }

    onHeightChanged: {
        if (prv.webTouchScreen) {
            webLayoutTimer.restart()
        }
    }

    onVisibleChanged: {
        if (prv.webTouchScreen && root.visible) {
            webLayoutTimer.restart()
        }
    }

    onSubSectionChanged: applySubSection()

    function applySubSection() {
        //! parity overlay (item 2i1): "New & recent" only
        if (true) {
            return
        }

        switch (root.subSection) {
        case "newAndRecent": scoresPageModel.tabIndex = 0; break
        case "myOnlineScores": scoresPageModel.tabIndex = 1; break
        }
    }

    NavigationSection {
        id: navSec
        name: "RecentScores"
        enabled: root.enabled && root.visible
        order: 3
        onActiveChanged: {
            if (navSec.active) {
                root.forceActiveFocus()
            }
        }
    }

    ScoresPageModel {
        id: scoresPageModel

        //! parity overlay (item 2i1): "New & recent" only, whatever tab the settings have
        // onTabIndexChanged: {
        //     tabBar.currentIndex = scoresPageModel.tabIndex
        // }
    }

    Component.onCompleted: {
        applySubSection()
        tabBar.currentIndex = 0 //! parity overlay (item 2i1): scoresPageModel.tabIndex at the tag
        tabBar.completed = true
    }

    Rectangle {
        id: background

        anchors.fill: parent

        color: ui.theme.backgroundSecondaryColor
    }

    RowLayout {
        id: topLayout

        anchors.top: parent.top
        anchors.topMargin: prv.topMargin //! lote O: prv.sideMargin at the tag
        anchors.left: parent.left
        anchors.leftMargin: prv.sideMargin
        anchors.right: parent.right
        anchors.rightMargin: prv.sideMargin

        spacing: 12

        NavigationPanel {
            id: navSearchPanel
            name: "HomeScoresSearch"
            enabled: topLayout.enabled && topLayout.visible
            section: navSec
            order: 1
            accessible.name: qsTrc("project", "Scores")
        }

        StyledTextLabel {
            id: pageTitle
            Layout.fillWidth: true

            text: qsTrc("project", "Scores")
            font: ui.theme.titleBoldFont
            horizontalAlignment: Text.AlignLeft
        }

        SearchField {
            id: searchField

            Layout.preferredWidth: 220

            navigation.name: "Scores Search"
            navigation.panel: navSearchPanel
            navigation.order: 1
            accessible.name: qsTrc("project", "Search recent scores")
        }
    }

    RowLayout {
        id: controlsRow

        anchors.top: topLayout.bottom
        anchors.topMargin: prv.topMargin //! lote O: prv.sideMargin at the tag
        anchors.left: parent.left
        anchors.leftMargin: prv.sideMargin
        anchors.right: parent.right
        anchors.rightMargin: prv.sideMargin

        spacing: 12

        StyledTabBar {
            id: tabBar

            property bool completed: false

            Layout.fillWidth: true

            //! parity overlay (item 2i1): one tab, so the settings keep the one chosen last (scoresPageModel.tabIndex at the tag)
            // onCurrentIndexChanged: {
            //     if (completed) {
            //         scoresPageModel.tabIndex = currentIndex
            //     }
            // }

            NavigationPanel {
                id: navTabPanel
                name: "HomeScoresTabs"
                section: navSec
                direction: NavigationPanel.Horizontal
                order: 2
                accessible.name: qsTrc("project", "Scores tab bar")
                enabled: tabBar.enabled && tabBar.visible

                onNavigationEvent: function(event) {
                    if (event.type === NavigationEvent.AboutActive) {
                        event.setData("controlName", tabBar.currentItem.navigation.name)
                    }
                }
            }

            StyledTabButton {
                text: qsTrc("project", "New & recent")

                navigation.name: "NewAndRecent"
                navigation.panel: navTabPanel
                navigation.column: 1
            }

            //! parity overlay (item 2i1): no "My online scores" on the web
            // StyledTabButton {
            //     text: qsTrc("project", "My online scores")
            //
            //     navigation.name: "MyOnlineScores"
            //     navigation.panel: navTabPanel
            //     navigation.column: 2
            // }
        }

        NavigationPanel {
            id: viewButtonsNavPanel
            name: "ViewButtons"
            enabled: tabBar.enabled && tabBar.visible
            section: navSec
            order: 3
            direction: NavigationPanel.Horizontal
            accessible.name: qsTrc("project", "View buttons")
        }

        FlatButton {
            id: refreshButton

            visible: tabBar.currentIndex === 1

            navigation.panel: viewButtonsNavPanel
            navigation.order: 1

            icon: IconCode.UPDATE
            text: qsTrc("project", "Refresh")
            orientation: Qt.Horizontal
        }

        RadioButtonGroup {
            id: viewTypeRadioButtons

            property int navigationOrderStart: refreshButton.navigation.order + 1

            implicitHeight: ui.theme.defaultButtonSize

            model: [
                { "icon": IconCode.GRID, "title": qsTrc("project", "Grid view"), "value": ScoresPageModel.Grid },
                { "icon": IconCode.LIST, "title": qsTrc("project", "List view"), "value": ScoresPageModel.List }
            ]

            delegate: FlatRadioButton {
                implicitWidth: ui.theme.defaultButtonSize
                implicitHeight: ui.theme.defaultButtonSize

                checked: scoresPageModel.viewType === modelData.value

                iconCode: modelData.icon
                transparent: true
                checkedColor: ui.theme.buttonColor

                navigation.name: "ViewType_" + modelData.title
                navigation.panel: viewButtonsNavPanel
                navigation.order: viewTypeRadioButtons.navigationOrderStart + model.index
                navigation.accessible.name: modelData.title

                onToggled: {
                    scoresPageModel.viewType = modelData.value
                }
            }
        }
    }

    Loader {
        id: contentLoader

        anchors.top: controlsRow.bottom
        anchors.topMargin: prv.contentTopMargin //! lote O: 24 at the tag
        anchors.left: parent.left
        anchors.right: parent.right
        anchors.bottom: buttonsPanel.top

        sourceComponent: {
            if (!tabBar.completed || tabBar.currentIndex < 0) {
                return null
            }

            return [newAndRecentComp /*, onlineScoresComp: parity overlay (item 2i1) */][tabBar.currentIndex]
        }
    }

    Component {
        id: newAndRecentComp

        RecentScoresView {
            anchors.fill: parent

            viewType: scoresPageModel.viewType
            searchText: searchField.searchText

            backgroundColor: background.color
            sideMargin: prv.sideMargin

            navigationSection: navSec
            navigationOrder: 4

            onCreateNewScoreRequested: {
                scoresPageModel.createNewScore()
            }

            onOpenScoreRequested: function(scorePath, displayName) {
                Qt.callLater(scoresPageModel.openScore, scorePath, displayName)
            }

            onRevealInFileBrowserRequested: function(scorePath) {
                Qt.callLater(scoresPageModel.revealInFileBrowser, scorePath)
            }

            onViewOnlineRequested: function(scoreId) {
                Qt.callLater(scoresPageModel.viewOnline, scoreId)
            }

            onDeleteScoreRequested: function(scoreId, scoreName) {
                Qt.callLater(scoresPageModel.deleteScore, scoreId, scoreName)
            }
        }
    }

    //! parity overlay (item 2i1): "My online scores" (Muse.Cloud's CloudScoresView; the web has the module's stub, whose
    //! view has none of these signals, and the file would not load)
//     Component {
//         id: onlineScoresComp
//
//         CloudScoresView {
//             id: cloudScoresView
//             anchors.fill: parent
//
//             viewType: scoresPageModel.viewType
//             searchText: searchField.searchText
//
//             backgroundColor: background.color
//             sideMargin: prv.sideMargin
//
//             navigationSection: navSec
//             navigationOrder: 4
//
//             onCreateNewScoreRequested: {
//                 scoresPageModel.createNewScore()
//             }
//
//             onOpenScoreRequested: function(scorePath, displayName) {
//                 Qt.callLater(scoresPageModel.openScore, scorePath, displayName)
//             }
//
//             onRevealInFileBrowserRequested: function(scorePath) {
//                 Qt.callLater(scoresPageModel.revealInFileBrowser, scorePath)
//             }
//
//             onViewOnlineRequested: function(scoreId) {
//                 Qt.callLater(scoresPageModel.viewOnline, scoreId)
//             }
//
//             onDeleteScoreRequested: function(scoreId, scoreName) {
//                 Qt.callLater(scoresPageModel.deleteScore, scoreId, scoreName)
//             }
//
//             Connections {
//                 target: refreshButton
//
//                 function onClicked() {
//                     cloudScoresView.refresh()
//                 }
//             }
//         }
//     }

    Rectangle {
        id: buttonsPanel

        anchors.bottom: parent.bottom

        height: prv.buttonsPanelHeight //! lote O: 100 at the tag
        width: parent.width

        color: ui.theme.backgroundSecondaryColor

        NavigationPanel {
            id: navBottomPanel
            name: "RecentScoresBottom"
            section: navSec
            direction: NavigationPanel.Horizontal
            order: 5

            //: accessibility name for the panel at the bottom of the "Scores" page
            accessible.name: qsTrc("project", "Scores actions")
        }

        FlatButton {
            visible: false //! parity overlay (item 2i1): no "Score manager (online)" on the web

            anchors.left: parent.left
            anchors.leftMargin: prv.sideMargin
            anchors.verticalCenter: parent.verticalCenter

            navigation.name: "ScoreManager"
            navigation.panel: navBottomPanel
            navigation.column: 1

            minWidth: 216
            text: qsTrc("project", "Score manager (online)")

            onClicked: {
                scoresPageModel.openScoreManager()
            }
        }

        Row {
            anchors.right : parent.right
            anchors.rightMargin: prv.sideMargin
            anchors.verticalCenter: parent.verticalCenter

            spacing: 12

            FlatButton {
                navigation.name: "NewScore"
                navigation.panel: navBottomPanel
                navigation.column: 2

                accentButton: true
                text: qsTrc("project", "New")

                onClicked: {
                    scoresPageModel.createNewScore()
                }
            }

            FlatButton {
                visible: false //! parity overlay (item 2i1): no "Convert…" on the web

                navigation.name: "ConvertFileToScore"
                navigation.panel: navBottomPanel
                navigation.column: 3

                text: qsTrc("project", "Convert…")

                onClicked: {
                    scoresPageModel.convertFileToScore()
                }
            }

            FlatButton {
                navigation.name: "Open other Score"
                navigation.panel: navBottomPanel
                navigation.column: 4

                text: qsTrc("project", "Open other…")

                onClicked: {
                    scoresPageModel.openOther()
                }
            }
        }
    }
}
