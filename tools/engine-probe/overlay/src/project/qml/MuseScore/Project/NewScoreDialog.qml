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

import "internal/NewScore"

StyledDialogView {
    id: root

    title: qsTrc("project", "New score")

    contentHeight: 600
    contentWidth: 1024
    resizable: true

    objectName: "NewScoreDialog"

    //! parity overlay (lote B of docs/TABLET.md, a touch screen): narrowed to the page (every tablet; the dialog
    //! asks for 1024 × 600), New score is laid out at the size it got instead of being moved sideways under a
    //! finger (StyledDialogView.webCompact): its columns one under the other where the page is narrow (upright),
    //! two columns where it is wider (on its side), and Cancel, Back, Next and Done always in sight. With a mouse,
    //! or where it fits, it is the tag's dialog.
    webFitWidth: true
    //! lote L of docs/TABLET.md: upright on a touch screen it takes the page's height (StyledDialogView.webFillHeight),
    //! for the list of instruments
    webFillHeight: root.webTouchScreen
    readonly property bool webNarrow: root.webCompact && root.width < 600
    //! Upright, the description of the chosen instrument takes a line of its own above the buttons
    readonly property bool webDescriptionAbove: root.webNarrow && pagesStack.currentIndex === 0
    //! The three buttons in sight (Cancel, Next, Done; or Cancel, Back, Done) share the footer's width
    readonly property real webButtonWidth: root.webCompact ? Math.min(132, Math.floor((footer.width - 2 * buttonBox.spacing) / 3)) : 132

    //! For the touch checks (keys/tablet-check.mjs): where the dialog's controls are, in the screen's logical px,
    //! logged as "new score layout: {...}" once the narrow layout is set, when the page changes, and on request
    function webRect(item) {
        if (!item || !item.visible || item.width <= 0) {
            return null
        }
        var p = item.mapToGlobal(0, 0)
        return [Math.round(p.x), Math.round(p.y), Math.round(item.width), Math.round(item.height)]
    }

    function webLogLayout() {
        if (!root.webCompact) {
            return
        }
        var layout = pagesStack.currentIndex === 0 ? chooseInstrumentsAndTemplatePage.webLayout(root.webRect)
                                                   : scoreInfoPage.webLayout(root.webRect)
        layout.page = pagesStack.currentIndex + 1
        layout.narrow = root.webNarrow
        layout.dialog = root.webRect(pagesStack.parent)
        layout.cancel = root.webRect(webCancelButton)
        layout.back = root.webRect(webBackButton)
        layout.next = root.webRect(webNextButton)
        layout.done = root.webRect(webDoneButton)
        layout.description = root.webRect(webDescriptionAboveLabel)
        console.info("new score layout: " + JSON.stringify(layout))
    }

    onWebCompactChanged: {
        if (root.webCompact) {
            root.webLayoutTimer.restart()
        }
    }

    property Timer webLayoutTimer: Timer {
        interval: 500
        repeat: false

        onTriggered: {
            root.webLogLayout()
        }
    }

    function onDone() {
        var result = {}

        var instrumentsAndTemplatePageResult = chooseInstrumentsAndTemplatePage.result()
        for (var key in instrumentsAndTemplatePageResult) {
            result[key] = instrumentsAndTemplatePageResult[key]
        }

        var scoreInfoPageResult = scoreInfoPage.result()
        for (key in scoreInfoPageResult) {
            result[key] = scoreInfoPageResult[key]
        }

        if (newScoreModel.createScore(result)) {
            root.activateParentOnClose = false
            root.accept()
        }
    }

    onNavigationActivateRequested: {
        chooseInstrumentsAndTemplatePage.focusOnSelected()
    }

    NewScoreModel {
        id: newScoreModel
    }

    Item {
        id: popupsAnchorItem
        anchors.fill: parent
        anchors.margins: 8
    }

    StackLayout {
        id: pagesStack

        anchors.top: parent.top
        anchors.topMargin: 12
        anchors.left: parent.left
        anchors.leftMargin: 12
        anchors.right: parent.right
        anchors.rightMargin: 12
        anchors.bottom: root.webDescriptionAbove ? webDescriptionAboveLabel.top : footer.top
        anchors.bottomMargin: root.webDescriptionAbove ? 8 : 20

        onCurrentIndexChanged: {
            if (root.webCompact) {
                root.webLayoutTimer.restart()
            }
        }

        ChooseInstrumentsAndTemplatesPage {
            id: chooseInstrumentsAndTemplatePage

            navigationSection: root.navigationSection
            webCompact: root.webCompact
            onWebRelaidOut: {
                if (root.webCompact) {
                    root.webLayoutTimer.restart()
                }
            }

            Component.onCompleted: {
                preferredScoreCreationMode = newScoreModel.preferredScoreCreationMode()
            }

            onDone: {
                root.onDone()
            }
        }

        ScoreInfoPage {
            id: scoreInfoPage

            navigationSection: root.navigationSection
            popupsAnchorItem: popupsAnchorItem
            webCompact: root.webCompact

            onWebRelaidOut: {
                if (root.webCompact) {
                    root.webLayoutTimer.restart()
                }
            }
        }
    }

    //! lote B: upright on a touch screen, the description of the chosen instrument, on one line above the buttons
    //! (beside them it would get a few letters)
    FontMetrics {
        id: webDescriptionMetrics
        font: ui.theme.bodyFont
    }

    StyledTextLabel {
        id: webDescriptionAboveLabel

        visible: root.webDescriptionAbove

        anchors.left: footer.left
        anchors.right: footer.right
        anchors.bottom: footer.top
        anchors.bottomMargin: 8
        height: Math.ceil(webDescriptionMetrics.height)

        text: root.webDescriptionAbove ? chooseInstrumentsAndTemplatePage.description : ""
        font: ui.theme.bodyFont
        opacity: 0.7
        horizontalAlignment: Text.AlignLeft
        wrapMode: Text.NoWrap
    }

    RowLayout {
        id: footer

        anchors.left: parent.left
        anchors.leftMargin: root.webCompact ? 12 : 24
        anchors.right: parent.right
        anchors.rightMargin: root.webCompact ? 12 : 16
        anchors.bottom: parent.bottom
        anchors.bottomMargin: 16

        spacing: 12

        StyledTextLabel {
            id: descriptionLabel
            text: pagesStack.currentIndex === 0 && !root.webDescriptionAbove
                  ? chooseInstrumentsAndTemplatePage.description
                  : ""
            displayTruncatedTextOnHover: true

            Layout.fillWidth: true
            Layout.maximumHeight: buttonBox.height

            font: ui.theme.bodyFont
            opacity: 0.7
            horizontalAlignment: Text.AlignLeft
            wrapMode: Text.Wrap
        }

        ButtonBox {
            id: buttonBox

            Layout.preferredWidth: implicitWidth

            spacing: root.webCompact ? 8 : 12

            navigationPanel.name: "BottomPanel"
            navigationPanel.section: root.navigationSection
            navigationPanel.order: 100

            FlatButton {
                id: webCancelButton

                text: qsTrc("global", "Cancel")
                minWidth: root.webButtonWidth
                margins: root.webCompact ? 8 : 16
                buttonRole: ButtonBoxModel.CustomRole
                buttonId: ButtonBoxModel.CustomButton + 1

                onClicked: {
                    root.reject()
                }
            }

            FlatButton {
                id: webBackButton

                text: qsTrc("global", "Back")
                minWidth: root.webButtonWidth
                margins: root.webCompact ? 8 : 16
                buttonRole: ButtonBoxModel.CustomRole
                buttonId: ButtonBoxModel.CustomButton + 2
                visible: pagesStack.currentIndex > 0

                onClicked: {
                    pagesStack.currentIndex--
                }
            }

            FlatButton {
                id: webNextButton

                text: qsTrc("global", "Next")
                minWidth: root.webButtonWidth
                margins: root.webCompact ? 8 : 16
                buttonRole: ButtonBoxModel.CustomRole
                buttonId: ButtonBoxModel.CustomButton + 3
                visible: pagesStack.currentIndex < pagesStack.count - 1
                enabled: chooseInstrumentsAndTemplatePage.hasSelection

                onClicked: {
                    pagesStack.currentIndex++
                }
            }

            FlatButton {
                id: webDoneButton

                text: qsTrc("global", "Done")
                minWidth: root.webButtonWidth
                margins: root.webCompact ? 8 : 16
                buttonRole: ButtonBoxModel.AcceptRole
                buttonId: ButtonBoxModel.Done
                accentButton: true
                enabled: chooseInstrumentsAndTemplatePage.hasSelection

                onClicked: {
                    root.onDone()
                }
            }
        }
    }
}
