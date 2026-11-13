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

import Muse.Ui 1.0
import Muse.UiComponents

//! parity overlay (item 7b of docs/PARIDADE.md, touch; an exception the user accepted): on a screen narrower than the
//! desktop's smallest window (1050 px) the menu bar, the top row, the note input bar, the status bar and the Publish
//! page's bars scroll sideways (item 2f3), and nothing showed that they had more: the scroll bar shows only while a
//! row moves, and a row was often cut between two buttons (on a Galaxy Tab upright the top row ended with Parts, and
//! Mixer, the playback controls, Undo and Redo were out of sight). The desktop has no such layout (its window is at
//! least 1050 wide). Laid over a row (anchors.fill the row's Flickable): at each end where the row has more, the row
//! fades out under a button with a chevron, which scrolls the row by most of its width; at the row's ends, none.
//! The fade takes no press: a press there reaches the row's button under it, as before.
Item {
    id: root

    //! The row: a Flickable that scrolls sideways (a ListView too)
    property Flickable flickable: null
    //! The background the row lies on
    property color color: ui.theme.backgroundPrimaryColor
    //! The row's name in the app's log, for the checks (keys/bars-check.mjs)
    property string name: ""

    //! 30 x the row's height: 45 px on a tablet or a phone (scale 1.5), the tablet's criterion of 44
    property real buttonWidth: 30
    property real fadeWidth: 24

    readonly property real overflow: flickable && flickable.interactive ? flickable.contentWidth - flickable.width : 0
    readonly property bool moreAtLeft: overflow > 1 && flickable.contentX > flickable.originX + 1
    readonly property bool moreAtRight: overflow > 1 && flickable.contentX < flickable.originX + overflow - 1

    function scrollBy(direction) {
        if (!flickable) {
            return
        }
        flickable.cancelFlick()
        var step = Math.max(flickable.width / 2, flickable.width - 2 * (buttonWidth + fadeWidth))
        var to = Math.max(flickable.originX, Math.min(flickable.originX + overflow, flickable.contentX + direction * step))
        scrollAnimation.to = to
        scrollAnimation.restart()
        console.info("scroll hints: " + name + " moved " + (direction < 0 ? "left" : "right") + " by its button")
    }

    function report() {
        console.info("scroll hints: " + name + " more at the left: " + moreAtLeft + ", more at the right: " + moreAtRight)
    }

    onMoreAtLeftChanged: Qt.callLater(report)
    onMoreAtRightChanged: Qt.callLater(report)

    NumberAnimation {
        id: scrollAnimation

        target: root.flickable
        property: "contentX"
        duration: 200
        easing.type: Easing.OutCubic
    }

    component Hint: Item {
        id: hint

        property bool atLeft: false

        anchors.top: parent.top
        anchors.bottom: parent.bottom
        width: root.buttonWidth + root.fadeWidth

        Rectangle {
            id: fade

            anchors.top: parent.top
            anchors.bottom: parent.bottom
            x: hint.atLeft ? root.buttonWidth : 0
            width: root.fadeWidth

            gradient: Gradient {
                orientation: Gradient.Horizontal
                GradientStop { position: 0.0; color: hint.atLeft ? root.color : Qt.rgba(root.color.r, root.color.g, root.color.b, 0) }
                GradientStop { position: 1.0; color: hint.atLeft ? Qt.rgba(root.color.r, root.color.g, root.color.b, 0) : root.color }
            }
        }

        Rectangle {
            anchors.top: parent.top
            anchors.bottom: parent.bottom
            x: hint.atLeft ? 0 : root.fadeWidth
            width: root.buttonWidth
            color: root.color

            FlatButton {
                anchors.fill: parent

                icon: hint.atLeft ? IconCode.CHEVRON_LEFT : IconCode.CHEVRON_RIGHT
                transparent: true

                navigation.accessible.name: hint.atLeft ? qsTrc("global", "Back") : qsTrc("global", "Next")

                onClicked: root.scrollBy(hint.atLeft ? -1 : 1)
            }
        }
    }

    Hint {
        anchors.left: parent.left
        atLeft: true
        visible: root.moreAtLeft
    }

    Hint {
        anchors.right: parent.right
        visible: root.moreAtRight
    }
}
