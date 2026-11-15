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

FlatButton {
    id: root

    property var model: null
    readonly property var mode: bar.currentIndex === 0 ? "major" : "minor"
    property string currentValueAccessibleName: title.text

    property alias popupAnchorItem: popup.anchorItem

    //! parity overlay (lote B of docs/TABLET.md, a touch screen): where the dialog is narrower than the popup
    //! (684 + its margins), the popup takes the dialog's width, less its margins and its frame's 8 on each side,
    //! and its grid as many columns as fit there; it is as high as its rows ask, up to 400, and its grid scrolls
    //! beyond that. With a mouse, or where it fits, the tag's 684 × 236.
    readonly property bool webFit: typeof (webTouchTarget) !== "undefined" && webTouchTarget > 0
                                   && Boolean(popup.anchorItem) && popup.anchorItem.width < 684 + 2 * popup.margins + 16
    readonly property real webPopupWidth: webFit ? popup.anchorItem.width - 2 * popup.margins - 16 : 684
    readonly property int webColumns: Math.max(1, Math.floor((webPopupWidth + 4) / 86))
    readonly property int webRows: root.model ? Math.ceil(root.model.keySignatureList().length / webColumns) : 1

    height: 96
    accentButton: popup.isOpened

    KeySignature {
        id: title
        icon: root.model.keySignature.icon
        text: root.mode === "major" ? root.model.keySignature.titleMajor : root.model.keySignature.titleMinor
    }

    onClicked: {
        if (!popup.isOpened) {
            popup.open()
        } else {
            popup.close()
        }
    }

    StyledPopupView {
        id: popup

        margins: 20

        contentWidth: root.webPopupWidth
        contentHeight: root.webFit ? Math.min(400, bar.implicitHeight + 20 + root.webRows * 94) : 236

        onOpened: {
            majorTab.navigation.requestActive()

            //! lote B, for the touch checks: where the tabs and the first row of keys are, in logical px
            if (typeof (webTouchTarget) !== "undefined" && webTouchTarget > 0) {
                webLogTimer.restart()
            }
        }

        property Timer webLogTimer: Timer {
            interval: 600
            repeat: false

            onTriggered: {
                var rect = function(item) {
                    var p = item.mapToGlobal(0, 0)
                    return [Math.round(p.x), Math.round(p.y), Math.round(item.width), Math.round(item.height)]
                }
                var cells = {}
                for (var i = 0; i < webKeyList.count; ++i) {
                    var cell = webKeyList.itemAtIndex(i)
                    if (cell) {
                        cells[cell.modelData.titleMajor] = rect(cell)
                    }
                }
                console.info("key signature popup: " + JSON.stringify({ major: rect(majorTab), minor: rect(webMinorTab),
                                                                        list: rect(webKeyList), cells: cells }))
            }
        }

        ColumnLayout {
            id: content
            anchors.fill: parent
            spacing: 20

            StyledTabBar {
                id: bar
                Layout.alignment: Qt.AlignHCenter

                onCurrentItemChanged: {
                    if (currentItem && currentItem.navigation) {
                        currentItemNavigationIndex = [currentItem.navigation.row, currentItem.navigation.column]
                    }
                }

                property var currentItemNavigationIndex: []

                property NavigationPanel navigationPanel: NavigationPanel {
                    name: "KeySignatureTabPanel"
                    section: popup.navigationSection
                    direction: NavigationPanel.Horizontal
                    order: 1

                    onNavigationEvent: function(event) {
                        if (event.type === NavigationEvent.AboutActive) {
                            event.setData("controlIndex", bar.currentItemNavigationIndex)
                        }
                    }
                }

                StyledTabButton {
                    id: majorTab
                    //: mode of a key signature, not an interval
                    text: qsTrc("project/newscore", "Major", "key signature mode")

                    navigation.name: "MajorTab"
                    navigation.panel: bar.navigationPanel
                    navigation.column: 0
                }

                StyledTabButton {
                    id: webMinorTab

                    //: mode of a key signature, not an interval
                    text: qsTrc("project/newscore", "Minor", "key signature mode")

                    navigation.name: "MinorTab"
                    navigation.panel: bar.navigationPanel
                    navigation.column: 1
                }
            }

            KeySignatureListView {
                id: webKeyList

                Layout.fillHeight: true
                Layout.fillWidth: true

                model: root.model.keySignatureList()
                currentSignature: root.model.keySignature
                mode: root.mode

                navigationPanel.name: "KeySignaturesPanel"
                navigationPanel.section: popup.navigationSection
                navigationPanel.order: 2

                onSignatureSelected: function(signature) {
                    root.model.keySignature = signature
                }
            }
        }
    }
}
