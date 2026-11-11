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
import QtQuick
import QtQuick.Controls

import Muse.Ui
import Muse.UiComponents

BaseSection {
    id: root

    title: qsTrc("preferences", "Language")

    navigation.direction: NavigationPanel.Horizontal

    property alias languages: dropdown.model
    property string currentLanguageCode: ""
    property bool restartRequired: false

    signal languageSelected(string languageCode)
    signal checkForUpdateRequested()

    // parity overlay (item 2e2c2): the button that shows this progress is hidden on the web (below), and nothing asks
    // for an update there
    function setUpdateProgress(current, total, status) {
    }

    Row {
        spacing: 12

        // parity overlay (item 2e2c2): without the button below, the row keeps the height it has with it (the
        // button's, taller than the list with a large font), so the sections below stay where they are in the real app
        height: Math.max(dropdown.height, ui.theme.defaultButtonSize)

        StyledDropdown {
            id: dropdown

            width: root.columnWidth
            anchors.verticalCenter: parent.verticalCenter

            textRole: "name"
            valueRole: "code"

            popupItemsCount: 11
            currentIndex: dropdown.indexOfValue(root.currentLanguageCode)

            navigation.name: "LanguagesBox"
            navigation.panel: root.navigation
            navigation.column: 1

            indeterminateText: ""

            onActivated: function(index, value) {
                root.languageSelected(value)
            }
        }

        // parity overlay (item 2e2c2): "Check for language updates" downloads translations from musescore.org in the
        // real app and did nothing on the web; the user chose (2026-11-11) to hide it. The web's translations are the
        // 4.7.6 ones, the same files as the real app's.
        /*
        ProgressButton {
            id: progressBtn

            anchors.verticalCenter: parent.verticalCenter

            text: qsTrc("preferences", "Check for language updates")

            navigationName: "CheckForUpdate"
            navigationPanel: root.navigation
            navigationColumn: 2

            onClicked: {
                root.checkForUpdateRequested()
            }
        }
        */
    }

    StyledTextLabel {
        text: qsTrc("preferences", "Restart required")
        visible: root.restartRequired
    }
}
