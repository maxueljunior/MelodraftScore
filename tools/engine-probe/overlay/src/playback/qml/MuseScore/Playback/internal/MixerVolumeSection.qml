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

pragma ComponentBehavior: Bound

import QtQuick

import Muse.Ui
import Muse.UiComponents

MixerPanelSection {
    id: root

    headerTitle: qsTrc("playback", "Volume")

    //! parity overlay (lote E of docs/TABLET.md, the mixer by a finger): on a touch screen the number field is a finger's target high
    //! (webTouchTarget: 44 CSS px, the criterion of item 4a; 30 logical px) instead of 24 (36 CSS px). The context property is set by the web
    //! app shell (appshellmodule.cpp): 0 on a desktop screen, where the tag's sizes stay.
    readonly property real webFingerTarget: typeof (webTouchTarget) !== "undefined" ? webTouchTarget : 0

    Item {
        id: content

        required property MixerChannelItem channelItem

        height: childrenRect.height
        width: root.channelItemWidth

        property string accessibleName: (Boolean(root.needReadChannelName) ? channelItem.title + " " : "") + root.headerTitle

        TextInputField {
            id: volumeTextInputField

            anchors.horizontalCenter: parent.horizontalCenter

            height: root.webFingerTarget > 0 ? Math.max(24, root.webFingerTarget) : 24
            width: 46

            textHorizontalAlignment: Qt.AlignHCenter
            textSidePadding: 0
            background.radius: 2

            navigation.name: "VolumeInputField"
            navigation.panel: content.channelItem.panel
            navigation.row: root.navigationRowStart
            navigation.accessible.name: content.accessibleName + " " + currentText
            navigation.onActiveChanged: {
                if (navigation.active) {
                    root.navigateControlIndexChanged({row: navigation.row, column: navigation.column})
                }
            }

            validator: DoubleInputValidator {
                id: doubleInputValidator
                top: 12.0
                bottom: -60.0
                decimal: 1
            }

            currentText: Math.round(content.channelItem.volumeLevel * 10) / 10

            onTextChanged: function(newTextValue) {
                if (content.channelItem.volumeLevel !== Number(newTextValue)) {
                    content.channelItem.volumeLevel = Number(newTextValue)
                }
            }
        }
    }
}
