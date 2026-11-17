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

Row {
    id: root

    property string type: "INFO" // "QUESTION", "INFO", "WARNING", "ERROR"

    property alias title: titleLabel.text
    property alias text: textLabel.text
    property alias textFormat: textLabel.textFormat

    property bool withIcon: false
    property alias iconCode: icon.iconCode

    property alias withDontShowAgainCheckBox: dontShowAgainCheckBox.visible

    property var buttons: []
    property var customButtons: []
    property int defaultButtonId: 0

    property alias navigation: navPanel

    //! parity overlay (lote K of docs/TABLET.md, a touch screen): the question is laid out at the width it got
    //! (webCompact, with that width in webWidth, StandardDialog.qml): the texts wrap in the width left beside the
    //! icon, and the buttons share that width in a row, in the tag's order, or go one below the other where one of
    //! them doesn't fit its share (webArrangeButtons). With a mouse, or where the question fits, the tag's panel.
    property bool webCompact: false
    property real webWidth: 0

    function webArrangeButtons() {
        if (!root.webCompact || buttons.width <= 0) {
            return
        }
        var shown = []
        for (var i = 0; i < buttons.count; i++) {
            var item = buttons.itemAt(i)
            if (!item) {
                continue
            }
            if (Boolean(item.isSeparator)) {
                //! the gap between the left and the right buttons: the buttons fill the row
                item.visible = false
                continue
            }
            if (!item.visible) {
                continue
            }
            //! the button's own width (its text and narrower margins, as in the other dialogs' rows on a touch
            //! screen), read with no minimum
            item.margins = 8
            item.minWidth = 0
            shown.push({ button: item, natural: Math.ceil(item.implicitWidth) })
        }
        if (shown.length === 0) {
            return
        }
        var share = Math.floor((buttons.width - (shown.length - 1) * buttons.spacing) / shown.length)
        var fits = true
        for (var j = 0; j < shown.length; j++) {
            if (shown[j].natural > share) {
                fits = false
            }
        }
        buttons.webStacked = !fits
        for (var k = 0; k < shown.length; k++) {
            shown[k].button.minWidth = fits ? share : Math.floor(buttons.width)
        }
    }

    function webRect(item) {
        if (!item || !item.visible || item.width <= 0) {
            return null
        }
        var p = item.mapToGlobal(0, 0)
        return [Math.round(p.x), Math.round(p.y), Math.round(item.width), Math.round(item.height)]
    }

    //! For the touch checks (StandardDialog.webLogLayout): where the parts are, in the screen's logical px
    function webLayout() {
        var list = []
        for (var i = 0; i < buttons.count; i++) {
            var b = buttons.itemAt(i)
            if (b && !Boolean(b.isSeparator) && b.visible) {
                list.push({ text: b.text, rect: root.webRect(b) })
            }
        }
        return {
            screen: [Screen.width, Screen.height],
            panel: root.webRect(root),
            icon: root.webRect(icon),
            title: root.webRect(titleLabel),
            titleLines: titleLabel.lineCount,
            titleTruncated: titleLabel.truncated,
            text: root.webRect(textLabel),
            textLines: textLabel.lineCount,
            textTruncated: textLabel.truncated,
            stacked: buttons.webStacked,
            buttons: list
        }
    }

    onWebCompactChanged: Qt.callLater(root.webArrangeButtons)

    signal clicked(int buttonId, bool showAgain)

    onCustomButtonsChanged: {
        if (!root.customButtons) {
            return
        }

        var result = []
        for (var i = 0; i < root.customButtons.length; i++) {
            var customButton = root.customButtons[i]

            var button = buttons.addButton(customButton.text, customButton.buttonId, customButton.role, customButton.isAccent, customButton.isLeftSide)

            if (Boolean(customButton.icon)) {
                button.icon = customButton.icon
                button.orientation = Qt.Horizontal
            }

            const buttonId = customButton.buttonId
            button.clicked.connect(function() {
                root.clicked(buttonId, !dontShowAgainCheckBox.checked)
            })
        }
    }

    function focusOnFirst() {
        var btn = buttons.firstFocusBtn
        if (btn) {
            btn.navigation.requestActive()
        }
    }

    function readInfo() {
        accessibleInfo.readInfo()
    }

    function standardIcon(type) {
        switch (type) {
        case "QUESTION": return IconCode.QUESTION
        case "INFO": return IconCode.INFO
        case "WARNING": return IconCode.WARNING
        case "ERROR": return IconCode.ERROR
        }

        return IconCode.NONE
    }

    function standardName(type) {
        switch (type) {
        case "QUESTION": return qsTrc("global", "Question")
        case "INFO": return qsTrc("global", "Information")
        case "WARNING": return qsTrc("global", "Warning")
        case "ERROR": return qsTrc("global", "Error")
        }

        return qsTrc("global", "Information")
    }

    NavigationPanel {
        id: navPanel
        name: "StandardDialog"
        order: 1
        enabled: root.enabled && root.visible
        direction: NavigationPanel.Horizontal
        accessible.role: MUAccessible.Dialog
        accessible.name: root.standardName(root.type)

        onNavigationEvent: function(event) {
            if (event.type === NavigationEvent.AboutActive) {
                var btn = buttons.firstFocusBtn
                if (Boolean(btn) && btn.enabled) {
                    event.setData("controlIndex", [ btn.navigation.row, btn.navigation.column ])
                }
            } else {
                buttons.restoreAccessibility()
                accessibleInfo.resetFocus()
            }
        }
    }

    //! NOTE By default accessibility for buttons ignored.
    // On dialog open, set focus on accessibleInfo item, so Screen Reader reads completed info for dialog.
    // On button navigation active turned on accessibility for button.
    AccessibleItem {
        id: accessibleInfo
        accessibleParent: navPanel.accessible
        visualItem: root
        role: MUAccessible.Button
        name: root.title + " " + root.text + " " + buttons.firstFocusBtn.text

        function readInfo() {
            accessibleInfo.ignored = false
            accessibleInfo.focused = true
        }

        function resetFocus() {
            accessibleInfo.ignored = true
            accessibleInfo.focused = false
        }
    }

    spacing: 27

    StyledIconLabel {
        id: icon

        anchors.top: parent.top
        width: 48
        height: 48

        font.pixelSize: 48
        iconCode: root.standardIcon(root.type)

        visible: root.withIcon && !isEmpty
    }

    Column {
        // Unclear why "+ 1" is needed; apparently implicitWidth is incorrect
        readonly property real textsImplicitWidth: Math.max(titleLabel.implicitWidth,
                                                            textLabel.implicitWidth,
                                                            dontShowAgainCheckBox.implicitWidth) + 1

        // Allow the text to make the dialog wider, but not too much wider
        readonly property real textsImplicitWidthBounded: Math.min(420, textsImplicitWidth)

        // But if the buttons need more space, then the dialog becomes as wide as necessary
        //! parity overlay (lote K): laid out at the width the question got, the width left beside the icon
        width: root.webCompact && root.webWidth > 0
               ? Math.max(0, Math.floor(root.webWidth - (icon.visible ? icon.width + root.spacing : 0)))
               : Math.max(buttons.implicitWidth, textsImplicitWidthBounded)

        spacing: 18

        Column {
            width: parent.width
            height: Math.max(implicitHeight, 32)
            spacing: 18

            StyledTextLabel {
                id: titleLabel
                width: parent.width

                font: ui.theme.largeBodyBoldFont
                horizontalAlignment: Text.AlignLeft
                wrapMode: Text.Wrap

                visible: !isEmpty
            }

            StyledTextLabel {
                id: textLabel
                width: parent.width

                horizontalAlignment: Text.AlignLeft
                wrapMode: Text.Wrap

                visible: !isEmpty
            }

            CheckBox {
                id: dontShowAgainCheckBox
                width: parent.width
                visible: false

                text: qsTrc("global", "Don’t show this message again")
                checked: false

                navigation.panel: navPanel
                navigation.column: buttons.count + 1

                onClicked: {
                    checked = !checked
                }
            }
        }

        ButtonBox {
            id: buttons

            width: parent.width

            buttons: root.buttons
            clip: false

            navigationPanel: navPanel
            isAccessibilityDisabledWhenInit: true

            onStandardButtonClicked: function(buttonId) {
                root.clicked(buttonId, !dontShowAgainCheckBox.checked)
            }

            //! parity overlay (lote K): on a touch screen the buttons are laid out by a grid, one row as the tag's
            //! RowLayout, or one column where they don't fit the question's width (webStacked, webArrangeButtons);
            //! with a mouse, the tag's RowLayout. Each layout's Repeater takes the buttons only when it is the one shown.
            readonly property bool webTouch: typeof (webTouchTarget) !== "undefined" && webTouchTarget > 0
            property bool webStacked: false

            property Item webTagRow: RowLayout {
                spacing: buttons.spacing
                Repeater {
                    model: buttons.webTouch ? null : buttons.contentModel
                }
            }

            property Item webTouchGrid: GridLayout {
                columns: buttons.webStacked ? 1 : Math.max(1, buttons.count)
                columnSpacing: buttons.spacing
                rowSpacing: 8
                Repeater {
                    model: buttons.webTouch ? buttons.contentModel : null
                }
            }

            contentItem: buttons.webTouch ? buttons.webTouchGrid : buttons.webTagRow

            onWidthChanged: {
                if (root.webCompact) {
                    Qt.callLater(root.webArrangeButtons)
                }
            }
            onCountChanged: {
                if (root.webCompact) {
                    Qt.callLater(root.webArrangeButtons)
                }
            }
        }
    }
}
