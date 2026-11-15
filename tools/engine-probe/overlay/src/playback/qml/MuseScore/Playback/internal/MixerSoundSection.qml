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

    property bool resourcePickingActive: false

    headerTitle: qsTrc("playback", "Sound")

    //! parity overlay (lote E of docs/TABLET.md, the mixer by a finger): on a touch screen the sound's buttons are a
    //! finger's target high (webTouchTarget: 44 CSS px, the criterion of item 4a; 30 logical px) instead of 26 (39 CSS
    //! px). The context property is set by the web app shell (appshellmodule.cpp): 0 on a desktop screen, where the
    //! tag's 26 stay.
    readonly property real webFingerTarget: typeof (webTouchTarget) !== "undefined" ? webTouchTarget : 0

    Item {
        id: content

        required property MixerChannelItem channelItem

        height: resourceControl.height
        width: root.channelItemWidth

        property string accessibleName: (Boolean(root.needReadChannelName) ? channelItem.title + " " : "") + root.headerTitle

        visible: !channelItem.outputOnly

        AudioResourceControl {
            id: resourceControl

            anchors.horizontalCenter: parent.horizontalCenter
            height: root.webFingerTarget > 0 ? Math.max(26, root.webFingerTarget) : 26

            supportsByPassing: false
            resourceItemModel: content.channelItem.inputResourceItem ?? null

            navigationPanel: content.channelItem.panel
            navigationRowStart: root.navigationRowStart
            accessibleName: content.accessibleName

            onTitleClicked: {
                if (content.channelItem.inputResourceItem) {
                    content.channelItem.inputResourceItem.requestToLaunchNativeEditorView()
                }
            }

            onNavigateControlIndexChanged: function(index) {
                root.navigateControlIndexChanged(index)
            }

            onResourcePickingActiveChanged: {
                root.resourcePickingActive = resourceControl.resourcePickingActive
            }
        }
    }
}
