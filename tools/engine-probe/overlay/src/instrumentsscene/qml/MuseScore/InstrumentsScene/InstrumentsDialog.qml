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

StyledDialogView {
    id: root

    property bool canSelectMultipleInstruments: true
    property string currentInstrumentId: ""

    contentHeight: 500
    contentWidth: root.canSelectMultipleInstruments ? 900 : 600
    margins: 12

    title: canSelectMultipleInstruments ? qsTrc("instruments", "Add or remove instruments") :
                                          qsTrc("instruments", "Select instrument")

    //! parity overlay (lote B of docs/TABLET.md, a touch screen): narrowed to the page (it asks for 900, or 600 to
    //! select one instrument), the dialog is laid out at the size it got instead of being moved sideways under a
    //! finger (StyledDialogView.webCompact), and its page takes its narrow layout (ChooseInstrumentsPage.qml).
    //! Upright, the description of the chosen instrument goes on a line of its own above OK and Cancel. With a
    //! mouse, or where it fits, the tag's dialog.
    webFitWidth: true
    //! lote L of docs/TABLET.md: upright on a touch screen it takes the page's height (StyledDialogView.webFillHeight)
    //! instead of the tag's 500, for the list of instruments
    webFillHeight: root.webTouchScreen
    readonly property bool webNarrow: root.webCompact && root.width < 600

    //! For the touch checks: where the controls are, in the screen's logical px ("instruments dialog layout:")
    function webLogLayout() {
        if (!root.webCompact) {
            return
        }
        var rect = function(item) {
            if (!item || !item.visible || item.width <= 0) {
                return null
            }
            var p = item.mapToGlobal(0, 0)
            return [Math.round(p.x), Math.round(p.y), Math.round(item.width), Math.round(item.height)]
        }
        var layout = instrumentsPage.webLayout(rect)
        layout.narrow = root.webNarrow
        layout.dialog = rect(instrumentsPage.parent)
        layout.buttons = rect(buttonBox)
        console.info("instruments dialog layout: " + JSON.stringify(layout))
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

    onNavigationActivateRequested: {
        instrumentsPage.focusOnFirst()
    }

    function submit() {
        var result = {}
        result["instruments"] = instrumentsPage.instruments()
        result["scoreOrder"] = instrumentsPage.currentOrder()

        root.ret = { errcode: 0, value: result }
        root.hide()
    }

    Component.onCompleted: {
        theInstrumentsOnScoreModel.load()
    }

    InstrumentsOnScoreListModel {
        id: theInstrumentsOnScoreModel
    }

    ColumnLayout {
        anchors.fill: parent
        spacing: 20

        ChooseInstrumentsPage {
            id: instrumentsPage

            Layout.fillWidth: true
            Layout.fillHeight: true

            canSelectMultipleInstruments: root.canSelectMultipleInstruments
            currentInstrumentId: root.currentInstrumentId

            navigationSection: root.navigationSection

            onSubmitRequested: {
                root.submit()
            }

            instrumentsOnScoreModel: theInstrumentsOnScoreModel
            webCompact: root.webCompact

            onWebRelaidOut: {
                root.webLayoutTimer.restart()
            }
        }

        //! lote B: upright on a touch screen, the description on a line of its own
        StyledTextLabel {
            visible: root.webNarrow

            Layout.fillWidth: true

            text: root.webNarrow ? instrumentsPage.description : ""
            font: ui.theme.bodyFont
            opacity: 0.7
            horizontalAlignment: Text.AlignLeft
            wrapMode: Text.NoWrap
        }

        RowLayout {
            spacing: 12

            StyledTextLabel {
                id: descriptionLabel
                text: root.webNarrow ? "" : instrumentsPage.description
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

                buttons: [ ButtonBoxModel.Cancel ]

                navigationPanel.section: root.navigationSection
                navigationPanel.order: 100

                FlatButton {
                    text: qsTrc("global", "OK")
                    buttonRole: ButtonBoxModel.AcceptRole
                    buttonId: ButtonBoxModel.Ok
                    enabled: instrumentsPage.hasSelectedInstruments
                    accentButton: true

                    onClicked: {
                        root.submit()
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
}
