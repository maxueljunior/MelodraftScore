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

import Muse.Ui
import Muse.UiComponents

Row {
    id: root

    property alias canEditAction: editActionButton.enabled

    spacing: 8

    //! parity overlay (lote C of docs/TABLET.md): on a narrow touch screen (Preferences upright on an Android tablet)
    //! the three buttons take their text's width, with 8 at their sides, so the row fits the page. With a mouse, the
    //! tag's (132 at least, and 100 for Clear and Clear all).
    readonly property bool webNarrow: typeof (webTouchTarget) !== "undefined" && webTouchTarget > 0
                                      && root.parent && root.parent.width > 0 && root.parent.width < 420

    signal editActionRequested()
    signal clearSelectedActionsRequested()
    signal clearAllActionsRequested()

    property NavigationPanel navigation: NavigationPanel {
        name: "MidiMappingBottomPanel"
        enabled: root.enabled && root.visible
        direction: NavigationPanel.Horizontal
        accessible.name: qsTrc("shortcuts", "MIDI mapping bottom panel")

        onActiveChanged: function(active) {
            if (active) {
                root.forceActiveFocus()
            }
        }
    }

    FlatButton {
        id: editActionButton

        minWidth: root.webNarrow ? 0 : 132
        margins: root.webNarrow ? 8 : 16

        text: qsTrc("shortcuts", "Assign MIDI mapping…")

        navigation.name: "EditActionButton"
        navigation.panel: root.navigation
        navigation.column: 0

        onClicked: {
            root.editActionRequested()
        }
    }

    FlatButton {
        width: root.webNarrow ? implicitWidth : 100
        minWidth: root.webNarrow ? 0 : 132
        margins: root.webNarrow ? 8 : 16

        text: qsTrc("global", "Clear")

        navigation.name: "ClearSelectedButton"
        navigation.panel: root.navigation
        navigation.column: 1

        onClicked: {
            root.clearSelectedActionsRequested()
        }
    }

    FlatButton {
        width: root.webNarrow ? implicitWidth : 100
        minWidth: root.webNarrow ? 0 : 132
        margins: root.webNarrow ? 8 : 16

        text: qsTrc("global", "Clear all")

        navigation.name: "ClearAllButton"
        navigation.panel: root.navigation
        navigation.column: 2

        onClicked: {
            root.clearAllActionsRequested()
        }
    }
}
