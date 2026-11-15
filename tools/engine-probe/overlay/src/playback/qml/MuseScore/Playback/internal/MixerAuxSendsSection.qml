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

pragma ComponentBehavior: Bound

import QtQuick

import Muse.Ui
import Muse.UiComponents

MixerPanelSection {
    id: root

    //! parity overlay (lote E of docs/TABLET.md, the mixer by a finger): on a touch screen each aux send's row is 32 high
    //! (AuxSendControl.qml), and the title is as high as the first row. The context property is set by the web
    //! app shell (appshellmodule.cpp): 0 on a desktop screen, where the tag's sizes stay.
    readonly property real webFingerTarget: typeof (webTouchTarget) !== "undefined" ? webTouchTarget : 0

    headerTitle: qsTrc("playback", "Aux sends")
    headerHeight: webFingerTarget > 0 ? 32 : 24

    Column {
        id: content

        required property MixerChannelItem channelItem

        y: 0

        height: childrenRect.height
        width: root.channelItemWidth

        property string accessibleName: (Boolean(root.needReadChannelName) ? channelItem.title + " " : "") + root.headerTitle

        spacing: 4

        Repeater {
            id: repeater
            anchors.horizontalCenter: parent.horizontalCenter

            model: content.channelItem.auxSendItemList

            delegate: AuxSendControl {
                id: auxSendControl

                required property AuxSendItem modelData
                required property int index

                anchors.horizontalCenter: parent.horizontalCenter

                auxSendItemModel: modelData

                navigationPanel: content.channelItem.panel
                navigationRowStart: root.navigationRowStart + index * 2 // NOTE: 2 - because AuxSendControl has 2 controls
                navigationName: content.accessibleName
                accessibleName: content.accessibleName

                onNavigateControlIndexChanged: function(index) {
                    root.navigateControlIndexChanged(index)
                }
            }
        }
    }
}
