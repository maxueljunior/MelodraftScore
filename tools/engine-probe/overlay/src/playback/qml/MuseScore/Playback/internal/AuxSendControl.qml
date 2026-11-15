/*
 * SPDX-License-Identifier: GPL-3.0-only
 * MuseScore-Studio-CLA-applies
 *
 * MuseScore Studio
 * Music Composition & Notation
 *
 * Copyright (C) 2023 MuseScore Limited and others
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

Item {
    id: root

    property AuxSendItem auxSendItemModel: null

    readonly property string title: root.auxSendItemModel ? root.auxSendItemModel.title : ""

    property NavigationPanel navigationPanel: null
    property int navigationRowStart: 0
    readonly property int navigationRowEnd: navigationRowStart + 2
    property string navigationName: ""
    property string accessibleName: ""

    signal navigateControlIndexChanged(var index)

    //! parity overlay (lote E of docs/TABLET.md, the mixer by a finger): on a touch screen the knob is the pan knob's
    //! size (KnobControl's own radius of 16: 32 logical px, 48 CSS px at the touch scale 1.5, instead of 27 and 40) and
    //! the bypass button beside it a finger's target high (webTouchTarget: 44 CSS px, the criterion of item 4a; 30
    //! logical px), so the row is 32 high instead of 24; the width stays. The context property is set by the web app
    //! shell (appshellmodule.cpp): 0 on a desktop screen, where the tag's sizes stay.
    readonly property real webFingerTarget: typeof (webTouchTarget) !== "undefined" ? webTouchTarget : 0
    readonly property real webKnobRadius: 16

    height: webFingerTarget > 0 ? webKnobRadius * 2 : 24
    width: 96

    RowLayout {
        id: content

        anchors.fill: parent

        spacing: 8

        KnobControl {
            id: audioSignalAmountKnob

            radius: root.webFingerTarget > 0 ? root.webKnobRadius : root.height / 2 + 1.5

            from: 0
            to: 100
            stepSize: 1
            value: root.auxSendItemModel.audioSignalPercentage

            accentControl: root.auxSendItemModel.isActive

            navigation.panel: root.navigationPanel
            navigation.row: root.navigationRowStart
            navigation.accessible.name: root.accessibleName
            navigation.onActiveChanged: {
                if (navigation.active) {
                    root.navigateControlIndexChanged({row: navigation.row, column: navigation.column})
                }
            }

            onNewValueRequested: function(newValue) {
                root.auxSendItemModel.audioSignalPercentage = newValue
            }
        }

        FlatButton {
            id: bypassBtn

            readonly property bool isHovering: bypassBtn.mouseArea.containsMouse

            Layout.fillWidth: true
            Layout.preferredHeight: root.webFingerTarget > 0 ? Math.max(audioSignalAmountKnob.backgroundHeight, root.webFingerTarget)
                                                            : audioSignalAmountKnob.backgroundHeight
            Layout.alignment: Qt.AlignTop

            navigation.panel: root.navigationPanel
            navigation.row: root.navigationRowStart + 1
            navigation.accessible.name: bypassBtn.isHovering ? root.accessibleName + " " + root.title + " " + qsTrc("playback", "Bypass") : root.title
            navigation.onActiveChanged: {
                if (navigation.active) {
                    root.navigateControlIndexChanged({row: navigation.row, column: navigation.column})
                }
            }

            text: {
                if (audioSignalAmountKnob.mouseArea.pressed) {
                    return audioSignalAmountKnob.value + "%"
                }

                return bypassBtn.isHovering ? "" : root.title
            }

            icon: bypassBtn.isHovering ? IconCode.BYPASS : IconCode.NONE

            accentButton: root.auxSendItemModel.isActive

            onClicked: {
                root.auxSendItemModel.isActive = !root.auxSendItemModel.isActive
            }
        }
    }
}
