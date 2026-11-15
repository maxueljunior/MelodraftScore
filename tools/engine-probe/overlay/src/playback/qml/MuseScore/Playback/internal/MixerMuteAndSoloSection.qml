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
import MuseScore.Playback

MixerPanelSection {
    id: root

    //! parity overlay (lote E of docs/TABLET.md, the mixer by a finger): on a touch screen Mute and Solo are a finger's
    //! target (webTouchTarget: 44 CSS px, the criterion of item 4a; 30 logical px at the touch scale 1.5, the size of the
    //! app's other toggle buttons, FlatToggleButton's own implicit size), instead of the tag's 20 (30 CSS px); the gap
    //! and the icons stay. The context property is set by the web app shell (appshellmodule.cpp): 0 on a desktop screen,
    //! where the tag's 20 stay.
    readonly property real webFingerTarget: typeof (webTouchTarget) !== "undefined" ? webTouchTarget : 0
    readonly property real buttonSize: webFingerTarget > 0 ? Math.max(20, webFingerTarget) : 20

    Item {
        id: content

        required property MixerChannelItem channelItem

        height: childrenRect.height
        width: root.channelItemWidth

        property string accessibleName: (Boolean(root.needReadChannelName) ? channelItem.title + " " : "") + root.headerTitle

        Row {
            anchors.horizontalCenter: parent.horizontalCenter

            spacing: 6

            FlatToggleButton {
                id: muteButton

                height: root.buttonSize
                width: root.buttonSize

                icon: IconCode.MUTE
                checked: content.channelItem.muted

                // TODO: not use `enabled` for this, but present visually in some other way
                enabled: !(content.channelItem.muted && content.channelItem.forceMute)

                navigation.name: "MuteButton"
                navigation.panel: content.channelItem.panel
                navigation.row: root.navigationRowStart
                navigation.accessible.name: content.accessibleName + " " + qsTrc("playback", "Mute")
                navigation.onActiveChanged: {
                    if (navigation.active) {
                        root.navigateControlIndexChanged({row: navigation.row, column: navigation.column})
                    }
                }

                onToggled: {
                    content.channelItem.muted = !checked
                }
            }

            FlatToggleButton {
                id: soloButton

                height: root.buttonSize
                width: root.buttonSize

                icon: IconCode.SOLO
                checked: content.channelItem.solo

                enabled: content.channelItem.type !== MixerChannelItem.Aux && (!content.channelItem.muted || content.channelItem.forceMute)
                visible: content.channelItem.type !== MixerChannelItem.Master && content.channelItem.type !== MixerChannelItem.Metronome

                navigation.name: "SoloButton"
                navigation.panel: content.channelItem.panel
                navigation.row: root.navigationRowStart + 1
                navigation.accessible.name: content.accessibleName + " " + qsTrc("playback", "Solo")
                navigation.onActiveChanged: {
                    if (navigation.active) {
                        root.navigateControlIndexChanged({row: navigation.row, column: navigation.column})
                    }
                }

                onToggled: {
                    content.channelItem.solo = !content.channelItem.solo
                }
            }
        }
    }
}
