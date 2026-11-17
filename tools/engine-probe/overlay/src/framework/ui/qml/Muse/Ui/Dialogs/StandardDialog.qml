/*
 * SPDX-License-Identifier: GPL-3.0-only
 * MuseScore-CLA-applies
 *
 * MuseScore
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

StyledDialogView {
    id: root

    property alias type: mainPanel.type

    property alias dialogTitle: root.title
    property alias contentTitle: mainPanel.title
    property alias text: mainPanel.text
    property alias textFormat: mainPanel.textFormat
    property string detailedText: ""

    property alias withIcon: mainPanel.withIcon
    property alias iconCode: mainPanel.iconCode

    property alias withDontShowAgainCheckBox: mainPanel.withDontShowAgainCheckBox

    property var buttons
    property var customButtons
    property alias defaultButtonId: mainPanel.defaultButtonId

    QtObject {
        id: toggleDetailsButton

        property int buttonId: 999
        property string text: detailsLoader.active ? qsTrc("global", "Hide details") : qsTrc("global", "Show details")
        property int role: ButtonBoxModel.CustomRole
        property bool isAccent: false
        property bool isLeftSide: true
        property int icon: 0
    }

    //! parity overlay (lote K of docs/TABLET.md, a touch screen): a question wider than the page (File > Close after a
    //! change, upright on an Android tablet) is laid out at the width it got instead of being moved sideways under a
    //! finger (StyledDialogView.webCompact): its text wraps in the width left beside the icon, and its buttons share
    //! that width in a row, or go one below the other where they don't fit (StandardDialogPanel.qml); the dialog then
    //! grows to its content's height. It asks for only 8 px of room at the sides of the page (webSideRoom), so where it
    //! fits (an iPad upright) it keeps its width. With a mouse, or where it fits, the tag's dialog.
    webFitWidth: true
    webSideRoom: root.webTouchScreen ? 8 : -1

    contentWidth: root.webCompact && root.webGotWidth > 0 ? root.webGotWidth : mainPanel.implicitWidth
    contentHeight: content.implicitHeight

    margins: 16

    function webRect(item) {
        if (!item || !item.visible || item.width <= 0) {
            return null
        }
        var p = item.mapToGlobal(0, 0)
        return [Math.round(p.x), Math.round(p.y), Math.round(item.width), Math.round(item.height)]
    }

    //! For the touch checks: where things are, in the screen's logical px ("question layout:")
    function webLogLayout() {
        var layout = mainPanel.webLayout()
        layout.compact = root.webCompact
        layout.sideways = root.webPanSideways
        layout.dialog = root.webRect(content)
        console.info("question layout: " + JSON.stringify(layout))
    }

    property Timer webLayoutTimer: Timer {
        interval: 600
        repeat: false

        onTriggered: {
            if (root.webTouchScreen && root.isOpened) {
                root.webLogLayout()
            }
        }
    }

    onOpened: {
        if (root.webCompact) {
            //! DialogView::updateGeometry sets contentHeight to the height the question had before its text wrapped;
            //! the binding again, so the window takes the height of the content laid out at the narrower width
            root.contentHeight = Qt.binding(function() { return content.implicitHeight })
        }
        if (root.webTouchScreen) {
            root.webLayoutTimer.restart()
        }
    }

    onDetailedTextChanged: {
        if (root.detailedText.length <= 0) {
            return
        }

        var tmp = []
        tmp.push(toggleDetailsButton)

        for (var i = 0; i < root.customButtons.length; ++i) {
            tmp.push(root.customButtons[i])
        }

        root.customButtons = tmp
    }

    onNavigationActivateRequested: {
        mainPanel.focusOnFirst()
    }

    onAccessibilityActivateRequested: {
        mainPanel.readInfo()
    }

    Column {
        id: content

        //! lote K: laid out at the width the question got (the tag's Column takes its implicit width)
        width: root.webCompact ? root.contentWidth : implicitWidth

        spacing: 16

        StandardDialogPanel {
            id: mainPanel

            navigation.section: root.navigationSection
            navigation.order: 1

            webCompact: root.webCompact
            webWidth: root.webCompact ? content.width : 0

            buttons: root.buttons
            customButtons: root.customButtons

            onClicked: function(buttonId, showAgain) {
                if (buttonId === toggleDetailsButton.buttonId) {
                    detailsLoader.active = !detailsLoader.active
                    return
                }

                root.ret = { "errcode": 0, "value": { "buttonId": buttonId, "showAgain": showAgain }}
                root.hide()
            }
        }

        Loader {
            id: detailsLoader

            width: parent.width
            height: visible ? implicitHeight : 0

            active: false
            visible: active

            sourceComponent: ErrorDetailsView {
                detailedText: root.detailedText

                navigationSection: root.navigationSection
                navigationOrder: 2
            }
        }
    }
}
