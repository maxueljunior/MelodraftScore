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

Rectangle {
    id: root

    color: ui.theme.backgroundPrimaryColor

    property alias navigation: buttonBox.navigationPanel

    signal revertFactorySettingsRequested()
    signal applyRequested()
    signal rejectRequested()

    ButtonBox {
        id: buttonBox

        anchors.left: parent.left
        anchors.right: parent.right
        anchors.verticalCenter: parent.verticalCenter
        anchors.margins: 20

        visible: !root.webCompact

        buttons: [ ButtonBoxModel.Cancel, ButtonBoxModel.Ok ]

        FlatButton {
            text: qsTrc("preferences", "Reset preferences")
            buttonRole: ButtonBoxModel.CustomRole
            buttonId: ButtonBoxModel.CustomButton + 1
            isLeftSide: true

            onClicked: {
                root.revertFactorySettingsRequested()
            }
        }

        onStandardButtonClicked: function(buttonId) {
            if (buttonId === ButtonBoxModel.Cancel) {
                root.rejectRequested()
            } else if (buttonId === ButtonBoxModel.Ok) {
                root.applyRequested()
            }
        }
    }

    //! parity overlay (lote C of docs/TABLET.md, a touch screen): set by PreferencesDialog when it is laid out at the
    //! size it got (StyledDialogView.webCompact). The tag's buttons are then replaced by the same three in a row that
    //! fits the dialog: "Reset preferences" at its own width at the left, OK and Cancel at the right sharing what is
    //! left (at most 132 each), in the order the tag's ButtonBox gave them on this system (OK, Cancel on Windows).
    //! With a mouse, the tag's ButtonBox, untouched.
    property bool webCompact: false

    //! The tag ButtonBox's own OK and Cancel (their texts) and their order, read once it has laid them out
    property var webCancelButton: null
    property var webOkButton: null
    property bool webOkFirst: false

    function webReadStandardButtons() {
        var ok = -1
        var cancel = -1
        for (var i = 0; i < buttonBox.count; i++) {
            var b = buttonBox.itemAt(i)
            if (b && b.buttonId === ButtonBoxModel.Ok) {
                ok = i
                root.webOkButton = b
            } else if (b && b.buttonId === ButtonBoxModel.Cancel) {
                cancel = i
                root.webCancelButton = b
            }
        }
        root.webOkFirst = ok >= 0 && cancel >= 0 && ok < cancel
    }

    onWebCompactChanged: {
        if (root.webCompact) {
            Qt.callLater(root.webReadStandardButtons)
        }
    }

    //! Where the three don't fit one row (a phone), "Reset preferences" goes on a row of its own above OK and Cancel
    readonly property bool webTwoRows: root.webCompact && webResetButton.implicitWidth + 2 * 96 + 3 * 8 > root.width - 24
    readonly property int webPreferredHeight: root.webTwoRows ? 100 : 56

    readonly property real webStandardWidth: Math.max(72, Math.min(132, Math.floor((webRow.width - webRow.spacing
                                                                                     - (root.webTwoRows ? 0 : webResetButton.width + 2 * webRow.spacing)) / 2)))

    //! For the touch checks: where the buttons are, in the screen's logical px
    function webRects(rect) {
        return {
            reset: rect(root.webCompact ? (root.webTwoRows ? webResetAboveButton : webResetButton) : null),
            ok: rect(root.webCompact ? (root.webOkFirst ? webFirstButton : webSecondButton) : root.webOkButton),
            cancel: rect(root.webCompact ? (root.webOkFirst ? webSecondButton : webFirstButton) : root.webCancelButton)
        }
    }

    NavigationPanel {
        id: webNavPanel
        name: "PreferencesButtonsCompact"
        section: buttonBox.navigationPanel.section
        order: buttonBox.navigationPanel.order
        enabled: webRow.visible
        direction: NavigationPanel.Horizontal
    }

    FlatButton {
        id: webResetAboveButton

        visible: root.webTwoRows
        x: 12
        y: 10
        text: qsTrc("preferences", "Reset preferences")
        minWidth: 0
        margins: 8
        navigation.panel: webNavPanel
        navigation.column: 0
        onClicked: {
            root.revertFactorySettingsRequested()
        }
    }

    RowLayout {
        id: webRow

        visible: root.webCompact
        anchors.left: parent.left
        anchors.right: parent.right
        anchors.verticalCenter: root.webTwoRows ? undefined : parent.verticalCenter
        anchors.bottom: root.webTwoRows ? parent.bottom : undefined
        anchors.margins: 12
        anchors.bottomMargin: 10
        spacing: 8

        FlatButton {
            id: webResetButton
            visible: !root.webTwoRows
            text: qsTrc("preferences", "Reset preferences")
            minWidth: 0
            margins: 8
            navigation.panel: webNavPanel
            navigation.column: 0
            onClicked: {
                root.revertFactorySettingsRequested()
            }
        }

        Item {
            Layout.fillWidth: true
        }

        FlatButton {
            id: webFirstButton
            text: root.webOkFirst ? (root.webOkButton ? root.webOkButton.text : "") : (root.webCancelButton ? root.webCancelButton.text : "")
            accentButton: root.webOkFirst
            minWidth: root.webStandardWidth
            margins: 8
            navigation.panel: webNavPanel
            navigation.column: 1
            onClicked: {
                if (root.webOkFirst) {
                    root.applyRequested()
                } else {
                    root.rejectRequested()
                }
            }
        }

        FlatButton {
            id: webSecondButton
            text: root.webOkFirst ? (root.webCancelButton ? root.webCancelButton.text : "") : (root.webOkButton ? root.webOkButton.text : "")
            accentButton: !root.webOkFirst
            minWidth: root.webStandardWidth
            margins: 8
            navigation.panel: webNavPanel
            navigation.column: 2
            onClicked: {
                if (root.webOkFirst) {
                    root.rejectRequested()
                } else {
                    root.applyRequested()
                }
            }
        }
    }
}
