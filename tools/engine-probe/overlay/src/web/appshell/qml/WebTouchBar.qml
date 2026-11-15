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

import Muse.Ui 1.0
import Muse.UiComponents

import MuseScore.AppShell 1.0

//! parity overlay (item 2f5, touch): a bar of keys under the score, for writing without a physical
//! keyboard: the note letters, the arrows, Esc, Undo and (item 5h) Redo. The desktop app has none; each key
//! of the bar is the keyboard's key (WebTouchBarModel), so it does what that key does in the desktop app
//! wherever the focus is: in note input C adds a C, Up raises the note, Esc leaves note input, Undo is Ctrl+Z,
//! Redo Ctrl+Shift+Z.
//! Shown on a touch screen only (the page decides, distr/touchinput.js). Its keys don't take the focus, as
//! a keyboard's don't.
Rectangle {
    id: root

    readonly property bool isOpen: touchBarModel.isOpen

    readonly property var letterKeys: [
        { label: "C", key: Qt.Key_C, text: "c" },
        { label: "D", key: Qt.Key_D, text: "d" },
        { label: "E", key: Qt.Key_E, text: "e" },
        { label: "F", key: Qt.Key_F, text: "f" },
        { label: "G", key: Qt.Key_G, text: "g" },
        { label: "A", key: Qt.Key_A, text: "a" },
        { label: "B", key: Qt.Key_B, text: "b" }
    ]

    //! The browser gives no text for these keys (QWasm's KeyEvent drops a key name longer than one character)
    //! Item 7f2: the keys' names (what a screen reader says) in the app's language: the arrows and Esc by Qt's own names
    //! of the keys (QKeySequence's, context "QShortcut", which the desktop's Preferences > Shortcuts shows), Undo and
    //! Redo by the app's names of the actions (context "action", as its Undo and Redo buttons). Esc's label stays "Esc".
    readonly property var arrowKeys: [
        { name: qsTranslate("QShortcut", "Left"), icon: IconCode.ARROW_LEFT, key: Qt.Key_Left },
        { name: qsTranslate("QShortcut", "Up"), icon: IconCode.ARROW_UP, key: Qt.Key_Up },
        { name: qsTranslate("QShortcut", "Down"), icon: IconCode.ARROW_DOWN, key: Qt.Key_Down },
        { name: qsTranslate("QShortcut", "Right"), icon: IconCode.ARROW_RIGHT, key: Qt.Key_Right }
    ]

    //! Ctrl+Z: Qt's Control, which is Command on a Mac or an iPad, as for the keyboard's.
    //! Item 5h (an exception the user accepted on 2026-11-11): Redo beside Undo. The top row's Undo and Redo
    //! (item 5g) can be scrolled out of sight on a touch screen. Redo is Ctrl+Shift+Z, the binding of the
    //! desktop app's "redo" (std key Redo, shortcuts.xml) on every system: Windows has Ctrl+Y too, a Mac
    //! (Command+Shift+Z) and Linux have only this one.
    readonly property var otherKeys: [
        { label: "Esc", name: qsTranslate("QShortcut", "Esc"), key: Qt.Key_Escape, wide: true },
        { name: qsTrc("action", "Undo"), icon: IconCode.UNDO, key: Qt.Key_Z, modifiers: Qt.ControlModifier, text: "z" },
        { name: qsTrc("action", "Redo"), icon: IconCode.REDO, key: Qt.Key_Z, modifiers: Qt.ControlModifier | Qt.ShiftModifier, text: "Z" }
    ]

    readonly property int keyCount: letterKeys.length + arrowKeys.length + otherKeys.length

    //! 36 x 30: 54 x 45 px on a tablet (scale 1.5), 43 x 36 on a phone (1.2). On one row the bar takes 600;
    //! a phone upright has 327 (393 at 1.2), where it takes two rows. Item 4a: an iPad upright has 547 (820 px
    //! at 1.5), a little less than one row, so there the keys are narrowed (to 32, 48 px, since Redo) to keep
    //! one row; never below 30 (45 px, the tablet's criterion of 44): narrower than that, two rows.
    readonly property real oneRowFixedWidth: 2 * 8 + 2 * 12 + (keyCount - 3) * 4 + 12
    readonly property bool oneRow: (width - oneRowFixedWidth) / keyCount >= 30
    //! Tablet layout (2026-11-14): where one row at 30 doesn't fit, but one row of keys at least 27 wide (40 px at 1.5)
    //! does with less room between them (4 at the sides, 2 between keys, 6 between groups, Esc not widened), the bar
    //! keeps one row: an Android tablet upright (640 px, 426 at 1.5) had two, 128 px of the score's height. The keys
    //! stay 45 px high. Narrower than that (a phone), two rows as before.
    readonly property real compactRowFixedWidth: 2 * 4 + 2 * 6 + (keyCount - 3) * 2
    readonly property bool compactRow: !oneRow && (width - compactRowFixedWidth) / keyCount >= 27
    readonly property bool singleRow: oneRow || compactRow
    readonly property real keySpacing: compactRow ? 2 : 4
    //! Item 4e, a phone upright at the tablet's scale (1.5): 262 (393 px), where the seven letters at 36 take 276
    //! with their spacing, and B was past the edge (and the arrows, Esc and Undo took two more rows). On two rows
    //! the keys are narrowed until the letters fit on the first: 31 (46 px) there, 28 (42 px) on a phone of 360 px.
    //! Item 5h: with Redo the second row (four arrows, Esc, Undo, Redo) is as long as the first, so on two rows
    //! Esc is not widened and the groups are 6 apart; the keys keep the widths they had (the second row takes
    //! 7 keys + 26, the first 7 keys + 24). The rows stay 12 apart (the letters' bottom padding), as before.
    readonly property real twoRowsWidth: width - 2 * sidePadding - (arrowKeys.length + otherKeys.length - 2) * 4 - 6
    readonly property real keyWidth: {
        var fitting = (width - oneRowFixedWidth) / keyCount
        if (oneRow) {
            return Math.min(36, Math.floor(fitting))
        }
        if (compactRow) {
            return Math.min(36, Math.floor((width - compactRowFixedWidth) / keyCount))
        }
        return Math.max(20, Math.min(36, Math.floor(twoRowsWidth / (arrowKeys.length + otherKeys.length))))
    }
    readonly property real groupSpacing: oneRow ? 12 : 6
    readonly property real sidePadding: compactRow ? 4 : 8
    readonly property real verticalPadding: 4

    implicitHeight: 1 + keysFlow.height + 2 * verticalPadding

    color: ui.theme.backgroundPrimaryColor

    function report() {
        if (!visible) {
            return
        }

        var names = [ "Left", "Up", "Down", "Right", "Esc", "Undo", "Redo" ]
        var keys = {}
        var rows = [ letters, arrows, others ]
        var n = 0
        for (var r = 0; r < rows.length; ++r) {
            for (var i = 0; i < rows[r].children.length; ++i) {
                var key = rows[r].children[i]
                if (!key.visible || key.width === 0) {
                    continue
                }
                var p = key.mapToGlobal(key.width / 2, key.height / 2)
                keys[r === 0 ? key.text : names[n++]] = [ Math.round(p.x), Math.round(p.y) ]
            }
        }
        console.info("touch bar keys: " + JSON.stringify(keys))
    }

    onVisibleChanged: Qt.callLater(root.report)

    function press(keyData) {
        touchBarModel.pressKey(keyData.key, keyData.modifiers ? keyData.modifiers : 0, keyData.text ? keyData.text : "")
    }

    WebTouchBarModel {
        id: touchBarModel
    }

    SeparatorLine { anchors.top: parent.top }

    //! The three groups (letters, arrows, Esc, Undo and Redo) on one row, centred, when they fit; otherwise the
    //! groups that don't fit go to a second row (a phone held upright: the letters, then the rest)
    Flow {
        id: keysFlow

        readonly property real oneRowWidth: letters.width + arrows.width + others.width + 2 * spacing

        anchors.top: parent.top
        anchors.topMargin: 1 + root.verticalPadding
        x: Math.max(root.sidePadding, (root.width - width) / 2)
        width: Math.min(root.width - 2 * root.sidePadding, oneRowWidth)

        spacing: root.groupSpacing

        //! Tablet, lote A (docs/TABLET.md): for the checks (keys/touchbar-check.mjs, tablet-check.mjs), the middle of each
        //! key in the screen's logical px, by its label or (the icons) its English name
        onPositioningComplete: Qt.callLater(root.report)

        Row {
            id: letters
            spacing: root.keySpacing
            bottomPadding: root.singleRow ? 0 : 12 - root.groupSpacing

            Repeater {
                model: root.letterKeys

                FlatButton {
                    required property var modelData

                    width: root.keyWidth
                    height: ui.theme.defaultButtonSize

                    text: modelData.label
                    textFont: ui.theme.largeBodyBoldFont

                    onClicked: root.press(modelData)
                }
            }
        }

        Row {
            id: arrows
            spacing: root.keySpacing

            Repeater {
                model: root.arrowKeys

                FlatButton {
                    required property var modelData

                    width: root.keyWidth
                    height: ui.theme.defaultButtonSize

                    icon: modelData.icon
                    navigation.accessible.name: modelData.name

                    onClicked: root.press(modelData)
                }
            }
        }

        Row {
            id: others
            spacing: root.keySpacing

            Repeater {
                model: root.otherKeys

                FlatButton {
                    required property var modelData

                    width: modelData.wide && root.oneRow ? root.keyWidth + 12 : root.keyWidth
                    height: ui.theme.defaultButtonSize

                    text: modelData.label ? modelData.label : ""
                    icon: modelData.icon ? modelData.icon : IconCode.NONE
                    navigation.accessible.name: modelData.name

                    onClicked: root.press(modelData)
                }
            }
        }
    }
}
