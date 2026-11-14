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
//! parity overlay (item 7g of docs/PARIDADE.md): the tag's CommonAudioApiConfiguration.qml. A browser names the audio
//! outputs only to a page with the microphone permission; the page asks for it when the user opens the Audio device
//! box (the user's decision of 2026-11-13), and the list, completed after the answer, is shown in the box. The real app
//! lists the outputs without asking. Each change is marked below.
import QtQuick

import Muse.Ui
import Muse.UiComponents
import MuseScore.Preferences

Item {
    id: root

    property int columnWidth: 0

    property NavigationPanel navigation: null
    property int navigationOrderStart: 0

    width: parent.width
    height: content.height

    CommonAudioApiConfigurationModel {
        id: apiModel
    }

    Component.onCompleted: {
        apiModel.load()
    }

    Column {
        id: content

        spacing: 12

        ComboBoxWithTitle {
            id: deviceBox //! parity overlay (item 7g)

            title: qsTrc("preferences", "Audio device")
            columnWidth: root.columnWidth

            currentIndex: indexOfValue(apiModel.currentDeviceId)
            model: apiModel.deviceList

            navigation.name: "AudioDeviceBox"
            navigation.panel: root.navigation
            navigation.row: root.navigationOrderStart

            onValueEdited: function(newIndex, newValue) {
                apiModel.deviceSelected(newValue)
            }

            //! parity overlay (item 7g): opening the box asks the browser for the outputs' names
            onIsOpenedChanged: {
                if (deviceBox.isOpened) {
                    apiModel.deviceListOpened()
                }
            }
        }

        //! parity overlay (item 7g): the list that comes after the answer, shown in the box while it is still open (the
        //! dropdown takes its list when it opens, StyledDropdownLoader.open)
        Connections {
            target: apiModel

            function onDeviceListChanged() {
                let dropdown = deviceBox.isOpened ? deviceBox.control.dropdown : null
                if (!Boolean(dropdown) || !dropdown.isOpened) {
                    return
                }
                dropdown.model = apiModel.deviceList
                Qt.callLater(dropdown.repositionWindowIfNeed)
            }
        }

        ComboBoxWithTitle {
            id: bufferSize

            title: qsTrc("preferences", "Buffer size")
            columnWidth: root.columnWidth

            currentIndex: indexOfValue(apiModel.bufferSize)
            model: apiModel.bufferSizeList

            navigation.name: "BufferSizeBox"
            navigation.panel: root.navigation
            navigation.row: root.navigationOrderStart + 1

            onValueEdited: function(newIndex, newValue) {
                apiModel.bufferSizeSelected(newValue)
            }
        }

        ComboBoxWithTitle {
            id: sampleRate

            title: qsTrc("preferences", "Sample rate")
            columnWidth: root.columnWidth

            currentIndex: indexOfValue(apiModel.sampleRate)
            model: apiModel.sampleRateList

            navigation.name: "SampleRateBox"
            navigation.panel: root.navigation
            navigation.row: root.navigationOrderStart + 2

            onValueEdited: function(newIndex, newValue) {
                apiModel.sampleRateSelected(newValue)
            }

            visible: Qt.platform.os === "linux"
        }
    }
}
