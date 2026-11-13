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

//! parity overlay (item 2i1, the Home page): the desktop's HomePage/HomeMenu.qml at the tag, for the web shell. The
//! menu at the left of the Home page. The desktop's has the account button ("My accounts"), then Scores, Plugins,
//! MuseSounds and Learn. On the web, for now, Scores, Plugins (item 2i4) and Learn (item 2i3) (marked "parity overlay"
//! below): the account and MuseSounds wait for the user (the exception "Muse Hub, conta e publicação online" of
//! docs/PARIDADE.md; the web has no cloud module). The account button's place is kept, so that Scores is where it is
//! on the desktop.

pragma ComponentBehavior: Bound

import QtQuick
import QtQuick.Controls
import QtQuick.Layouts

import Muse.Ui
import Muse.UiComponents

Item {
    id: root

    property string currentPageName: ""
    property bool iconsOnly: false

    signal selected(string name)

    NavigationSection {
        id: navSec
        name: "HomeMenuSection"
        enabled: root.enabled && root.visible
        order: 2
    }

    NavigationPanel {
        id: navPanel
        name: "HomeMenuPanel"
        enabled: root.enabled && root.visible
        section: navSec
        order: 1
        direction: NavigationPanel.Vertical

        accessible.name: qsTrc("appshell", "Home menu") + " " + navPanel.directionInfo
    }

    ColumnLayout {
        anchors.fill: parent

        spacing: 0

        //! parity overlay (item 2i1): the place of the desktop's account button (AccountInfoButton, "My accounts"),
        //! which waits for the user on the web
        Item {
            Layout.fillWidth: true
            Layout.preferredHeight: 60
            Layout.topMargin: 20
        }

        RadioButtonGroup {
            id: radioButtonList

            Layout.fillHeight: true
            Layout.fillWidth: true

            orientation: ListView.Vertical
            spacing: 0

            //! parity overlay (items 2i1, 2i3 and 2i4): Scores, Plugins and Learn, for now (the desktop's list also has,
            //! between Plugins and Learn, MuseSounds: { "name": "musesounds", "title": qsTrc("appshell", "MuseSounds"),
            //! "iconCode": IconCode.PLAY })
            model: [
                { "name": "scores", "title": qsTrc("appshell", "Scores"), "iconCode": IconCode.MUSIC_NOTES },
                { "name": "extensions", "title": qsTrc("appshell", "Plugins"), "iconCode":  IconCode.PLUGIN },
                { "name": "learn", "title": qsTrc("appshell", "Learn"), "iconCode":  IconCode.MORTAR_BOARD }
            ]

            currentIndex: 0

            delegate: PageTabButton {
                id: radioButtonDelegate

                required title
                required property int iconCode
                required property string name
                required property int index

                width: radioButtonList.width

                navigation.name: title
                navigation.panel: navPanel
                navigation.row: 2 + index

                spacing: 30
                leftPadding: spacing

                ButtonGroup.group: radioButtonList.radioButtonGroup
                orientation: Qt.Horizontal
                checked: name === root.currentPageName

                iconOnly: root.iconsOnly

                iconComponent: StyledIconLabel {
                    iconCode: radioButtonDelegate.iconCode
                }

                onToggled: {
                    radioButtonList.currentIndex = index
                    root.selected(name)
                }
            }
        }
    }
}
