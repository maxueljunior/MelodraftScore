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
import MuseScore.InstrumentsScene

import "internal"

Rectangle {
    id: root

    required property InstrumentsOnScoreListModel instrumentsOnScoreModel

    property bool canSelectMultipleInstruments: true
    property string currentInstrumentId: ""
    property string description: instrumentsModel.selectedInstrument ? instrumentsModel.selectedInstrument.description : ""

    readonly property bool hasSelectedInstruments: root.canSelectMultipleInstruments
                                                   ? instrumentsOnScoreModel.count > 0
                                                   : Boolean(instrumentsModel.selectedInstrument)

    property NavigationSection navigationSection: null

    property alias navigation: instrumentsView.navigation

    signal submitRequested()

    //! parity overlay (lote B of docs/TABLET.md, a touch screen): the dialog around this page (New score, Add or
    //! remove instruments) was narrowed to the page and lays it out at that width (StyledDialogView.webCompact).
    //! The columns then go one under the other where the page is narrow (upright): the family as two drop-down
    //! boxes (the genre box that exists, and the family list as a box beside it), the instruments, an Add button
    //! across the page, and "Your score" with its order box and its up and down buttons. Where it is wider (on its
    //! side) two columns: the boxes over the instruments, then Add, then "Your score". The same views and models
    //! as the tag's columns, moved into the narrow layout; with a mouse, or where the dialog fits, the tag's row.
    property bool webCompact: false
    readonly property bool webStacked: !root.canSelectMultipleInstruments || width < 600
    signal webRelaidOut()

    //! For the touch checks: where the controls are (NewScoreDialog.qml logs it), with the rows of the two lists
    function webListOf(view) {
        for (var i = 0; i < view.children.length; ++i) {
            if (typeof view.children[i].itemAtIndex === "function") {
                return view.children[i]
            }
        }
        return null
    }

    function webListRows(view, rect) {
        var rows = {}
        var list = root.webListOf(view)
        if (!list) {
            return rows
        }
        for (var r = 0; r < Math.min(list.count, 12); ++r) {
            var item = list.itemAtIndex(r)
            if (item) {
                rows[item.name !== undefined ? item.name : String(r)] = rect(item)
            }
        }
        return rows
    }

    function webLayout(rect) {
        return {
            stacked: root.webStacked,
            genre: rect(webGenreBox),
            family: rect(webFamilyBox),
            instruments: rect(webInstrumentsSlot),
            instrumentRows: root.webListRows(instrumentsView, rect),
            //! lote L: the lists themselves (the rows they show: their height over 30), and the rows "Your score" was given
            instrumentsList: rect(root.webListOf(instrumentsView)),
            add: rect(webAddButton),
            addBesideTitle: webCompactArea.addBesideTitle,
            yourScore: rect(webOnScoreSlot),
            chosenRows: root.canSelectMultipleInstruments ? root.webListRows(instrumentsOnScoreView, rect) : {},
            chosenList: root.canSelectMultipleInstruments ? rect(root.webListOf(instrumentsOnScoreView)) : null,
            onScoreRows: webCompactArea.stackedMulti ? webCompactArea.onScoreRows : 0,
            up: rect(webUpButton),
            down: rect(webDownButton)
        }
    }

    function instruments() {
        if (root.canSelectMultipleInstruments) {
            return root.instrumentsOnScoreModel.instruments()
        }

        return [ instrumentsModel.selectedInstrument ]
    }

    function currentOrder() {
        if (root.canSelectMultipleInstruments) {
            return root.instrumentsOnScoreModel.currentOrder()
        }

        return undefined
    }

    function focusOnFirst() {
        if (root.webCompact) {
            webGenreBox.navigation.requestActive()
            return
        }

        familyView.focusOnFirst()
    }

    color: ui.theme.backgroundPrimaryColor

    InstrumentListModel {
        id: instrumentsModel

        onFocusRequested: function(groupIndex, instrumentIndex) {
            familyView.scrollToGroup(groupIndex)
            instrumentsView.focusInstrument(instrumentIndex)
        }
    }

    QtObject {
        id: prv

        function addSelectedInstrumentsToScore() {
            root.instrumentsOnScoreModel.addInstruments(instrumentsModel.selectedInstrumentIdList())

            Qt.callLater(instrumentsOnScoreView.scrollViewToEnd)

            if (root.webCompact) {
                Qt.callLater(root.webRelaidOut)
            }
        }
    }

    Component.onCompleted: {
        instrumentsModel.load(canSelectMultipleInstruments, currentInstrumentId)
    }

    RowLayout {
        id: webRow

        anchors.fill: parent
        visible: !root.webCompact

        spacing: 12

        FamilyView {
            id: familyView

            Layout.minimumWidth: 200
            Layout.preferredWidth: root.canSelectMultipleInstruments ? root.width / 5 : 0
            Layout.fillWidth: !root.canSelectMultipleInstruments
            Layout.fillHeight: true

            navigation.section: root.navigationSection
            navigation.order: 2

            genres: instrumentsModel.genres
            groups: instrumentsModel.groups

            currentGenreIndex: instrumentsModel.currentGenreIndex
            currentGroupIndex: instrumentsModel.currentGroupIndex

            onGenreSelected: function(newIndex) {
                instrumentsModel.currentGenreIndex = newIndex
                instrumentsView.clearSearch()
            }

            onGroupSelected: function(newIndex) {
                instrumentsModel.currentGroupIndex = newIndex

                if (instrumentsView.searching) {
                    instrumentsModel.saveCurrentGroup()
                    instrumentsView.clearSearch()
                }

                focusGroupNavigation(newIndex)
            }
        }

        SeparatorLine { orientation: Qt.Vertical }

        InstrumentsView {
            id: instrumentsView

            //! lote B: in the narrow layout, in its place there
            parent: root.webCompact ? webInstrumentsSlot : webRow
            anchors.fill: root.webCompact ? parent : undefined

            Layout.minimumWidth: 276
            Layout.preferredWidth: root.canSelectMultipleInstruments ? root.width / 4 : 0
            Layout.fillWidth: !root.canSelectMultipleInstruments
            Layout.fillHeight: true

            navigation.section: root.navigationSection
            navigation.order: 3

            instrumentsModel: instrumentsModel

            onAddSelectedInstrumentsToScoreRequested: {
                if (root.canSelectMultipleInstruments) {
                    prv.addSelectedInstrumentsToScore()
                } else {
                    root.submitRequested()
                }
            }
        }

        SeparatorLine {
            visible: root.canSelectMultipleInstruments
            orientation: Qt.Vertical
        }

        FlatButton {
            NavigationPanel {
                id: navSelectPanel
                name: "SelectPanel"
                enabled: root.enabled && root.visible
                section: root.navigationSection
                order: 4
            }

            navigation.name: "Select"
            navigation.panel: navSelectPanel
            navigation.order: 1

            toolTipTitle: qsTrc("instruments", "Add selected instruments to score")

            visible: root.canSelectMultipleInstruments

            Layout.preferredWidth: 30

            enabled: instrumentsModel.hasSelection

            icon: IconCode.ARROW_RIGHT

            onClicked: {
                prv.addSelectedInstrumentsToScore()
            }
        }

        SeparatorLine {
            visible: root.canSelectMultipleInstruments
            orientation: Qt.Vertical
        }

        InstrumentsOnScoreView {
            id: instrumentsOnScoreView

            //! lote B: in the narrow layout, in its place there
            parent: root.webCompact ? webOnScoreSlot : webRow
            anchors.fill: root.webCompact ? parent : undefined

            navigation.section: root.navigationSection
            navigation.order: 5

            visible: root.canSelectMultipleInstruments

            Layout.fillWidth: true
            Layout.fillHeight: true

            instrumentsOnScoreModel: root.instrumentsOnScoreModel
        }

        SeparatorLine {
            visible: root.canSelectMultipleInstruments
            orientation: Qt.Vertical
        }

        Column {
            visible: root.canSelectMultipleInstruments

            //! lote B: in the narrow layout, beside "Your score" there
            parent: root.webCompact ? webUpDownSlot : webRow
            anchors.fill: root.webCompact ? parent : undefined

            Layout.preferredWidth: 30
            Layout.alignment: Qt.AlignVCenter

            spacing: 12

            NavigationPanel {
                id: navUpDownPanel
                name: "UpDownSelected"
                enabled: root.enabled && root.visible
                section: root.navigationSection
                order: 6
                direction: NavigationPanel.Vertical
            }

            FlatButton {
                id: webUpButton

                enabled: root.instrumentsOnScoreModel.isMovingUpAvailable
                icon: IconCode.ARROW_UP

                navigation.name: "Up"
                navigation.panel: navUpDownPanel
                navigation.row: 1

                toolTipTitle: qsTrc("instruments", "Move selected instruments up")

                onClicked: {
                    root.instrumentsOnScoreModel.moveSelectionUp()
                }
            }

            FlatButton {
                id: webDownButton

                enabled: root.instrumentsOnScoreModel.isMovingDownAvailable
                icon: IconCode.ARROW_DOWN

                navigation.name: "Down"
                navigation.panel: navUpDownPanel
                navigation.row: 2

                toolTipTitle: qsTrc("instruments", "Move selected instruments down")

                onClicked: {
                    root.instrumentsOnScoreModel.moveSelectionDown()
                }
            }
        }
    }

    //! lote B: the narrow layout (a touch screen, the dialog narrowed to the page). Its places: the views above
    //! move into the slots, at their full size there.
    Item {
        id: webCompactArea

        anchors.fill: parent
        visible: root.webCompact

        readonly property bool multi: root.canSelectMultipleInstruments
        readonly property int gap: 12
        //! Two columns on its side: the boxes and the instruments, Add (an arrow), "Your score" and its up and down
        readonly property real columnWidth: Math.floor((width - 2 * 30 - 3 * gap) / 2)
        //! The label and box over each list (a title, 16, a box of 30, 8)
        readonly property real overList: 72

        //! lote L of docs/TABLET.md: upright, "Your score" takes the height of its rows, two to four (as many as the
        //! score has, and fewer where seven rows of instruments would not fit), and the list of instruments all the
        //! rest (until lote L the two shared it, 0.55 to the instruments: 4½ rows in New score). "Add selected
        //! instruments to score" goes beside the title "Your score", where it fits there, instead of a row of its own.
        readonly property real rowHeight: 30
        readonly property bool stackedMulti: multi && root.webStacked
        readonly property bool addBesideTitle: stackedMulti
                                               && webAddButton.implicitWidth <= width - Math.ceil(webOnScoreTitleMetrics.advanceWidth) - gap
        //! From the top of Add to the top of "Your score": its title centred on Add beside it, or under Add
        readonly property real onScoreTop: addBesideTitle ? Math.max(0, Math.round((30 - webOnScoreTitleFont.height) / 2)) : 30 + 8
        readonly property real stackedRoom: height - 30 - gap - 8 - onScoreTop
        readonly property int onScoreRows: Math.max(2, Math.min(4, root.instrumentsOnScoreModel.count,
                                                                Math.floor((stackedRoom - 2 * overList - 7 * rowHeight) / rowHeight)))

        TextMetrics {
            id: webOnScoreTitleMetrics
            font: ui.theme.bodyBoldFont
            text: qsTrc("instruments", "Your score")
        }

        FontMetrics {
            id: webOnScoreTitleFont
            font: ui.theme.bodyBoldFont
        }

        NavigationPanel {
            id: webFamilyNavPanel
            name: "CompactFamilyPanel"
            enabled: root.enabled && root.visible && root.webCompact
            section: root.navigationSection
            order: 2
            direction: NavigationPanel.Horizontal
            accessible.name: qsTrc("instruments", "Family")
        }

        Item {
            id: webFamilyRow

            x: 0
            y: 0
            width: webCompactArea.multi && !root.webStacked ? webCompactArea.columnWidth : webCompactArea.width
            height: 30

            StyledDropdown {
                id: webGenreBox

                anchors.left: parent.left
                anchors.top: parent.top
                width: Math.floor((parent.width - 8) / 2)

                navigation.name: "genreBox"
                navigation.panel: webFamilyNavPanel
                navigation.column: 0
                navigation.accessible.name: qsTrc("instruments", "Family") + " " + currentText

                model: instrumentsModel.genres
                currentIndex: instrumentsModel.currentGenreIndex

                onActivated: function(index, value) {
                    instrumentsModel.currentGenreIndex = index
                    instrumentsView.clearSearch()
                }
            }

            //! The family list of the tag's first column, as a box (it reads "Family" while a search is on)
            StyledDropdown {
                id: webFamilyBox

                anchors.right: parent.right
                anchors.top: parent.top
                width: parent.width - webGenreBox.width - 8

                navigation.name: "FamilyView"
                navigation.panel: webFamilyNavPanel
                navigation.column: 1
                navigation.accessible.name: qsTrc("instruments", "Family") + " " + currentText

                model: instrumentsModel.groups
                currentIndex: instrumentsModel.currentGroupIndex
                indeterminateText: qsTrc("instruments", "Family")

                onActivated: function(index, value) {
                    instrumentsModel.currentGroupIndex = index

                    if (instrumentsView.searching) {
                        instrumentsModel.saveCurrentGroup()
                        instrumentsView.clearSearch()
                    }
                }
            }
        }

        Item {
            id: webInstrumentsSlot

            x: 0
            y: webFamilyRow.height + webCompactArea.gap
            width: webFamilyRow.width
            height: webCompactArea.stackedMulti
                    ? Math.max(webCompactArea.overList, webCompactArea.stackedRoom - webCompactArea.overList
                                                         - webCompactArea.onScoreRows * webCompactArea.rowHeight)
                    : webCompactArea.height - y
        }

        NavigationPanel {
            id: webAddNavPanel
            name: "CompactSelectPanel"
            enabled: root.enabled && root.visible && root.webCompact && webCompactArea.multi
            section: root.navigationSection
            order: 4
        }

        //! Add: across the page with its words upright (lote L: beside the title "Your score", where it fits), an arrow
        //! between the columns on its side
        FlatButton {
            id: webAddButton

            visible: webCompactArea.multi
            //! lote L: over "Your score" where it is beside its title (the title's line has nothing else that a finger takes)
            z: 1

            x: root.webStacked ? (webCompactArea.addBesideTitle ? Math.ceil(webOnScoreTitleMetrics.advanceWidth) + webCompactArea.gap : 0)
                               : webCompactArea.columnWidth + webCompactArea.gap
            y: root.webStacked ? webInstrumentsSlot.y + webInstrumentsSlot.height + 8 : Math.round((webCompactArea.height - height) / 2)
            width: root.webStacked ? webCompactArea.width - x : 30
            height: 30

            orientation: Qt.Horizontal
            icon: root.webStacked ? IconCode.ARROW_DOWN : IconCode.ARROW_RIGHT
            text: root.webStacked ? qsTrc("instruments", "Add selected instruments to score") : ""
            toolTipTitle: qsTrc("instruments", "Add selected instruments to score")

            navigation.name: "Select"
            navigation.panel: webAddNavPanel
            navigation.order: 1

            enabled: instrumentsModel.hasSelection

            onClicked: {
                prv.addSelectedInstrumentsToScore()
            }
        }

        Item {
            id: webOnScoreSlot

            visible: webCompactArea.multi

            x: root.webStacked ? 0 : webAddButton.x + webAddButton.width + webCompactArea.gap
            y: root.webStacked ? webAddButton.y + webCompactArea.onScoreTop : 0
            width: root.webStacked ? webCompactArea.width - 30 - webCompactArea.gap : webCompactArea.columnWidth
            height: webCompactArea.height - y
        }

        Item {
            id: webUpDownSlot

            visible: webCompactArea.multi

            x: webCompactArea.width - width
            y: webOnScoreSlot.y + Math.round((webOnScoreSlot.height - height) / 2)
            width: 30
            height: 2 * 30 + 12
        }
    }
}
