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
import QtQuick.Layouts

import Muse.Ui
import Muse.UiComponents

BaseSection {
    id: root

    title: qsTrc("preferences", "Folders")

    navigation.direction: NavigationPanel.Both

    property alias model: view.model

    // parity overlay (item 2e5b1 of docs/PARIDADE.md): which folder each row is, in the order of the tag's
    // FoldersPreferencesModel::load (VST3, the last, is not built on the web), so that on the web the page's folder
    // picker knows what the app reads of the folder picked (distr/computerfolders.js). Nothing else changes here.
    readonly property var folderKinds: [ "scores", "styles", "instruments", "templates", "plugins", "soundfonts", "musicfonts", "vst3" ]

    StyledListView {
        id: view

        width: parent.width
        height: contentHeight

        spacing: 4
        interactive: false

        delegate: RowLayout {
            width: ListView.view.width
            height: 30

            spacing: root.columnSpacing

            StyledTextLabel {
                id: titleLabel
                Layout.preferredWidth: root.columnWidth
                text: model.title
                horizontalAlignment: Text.AlignLeft
            }

            FilePicker {
                Layout.fillWidth: true

                pickerType: model.isMultiDirectories ? FilePicker.PickerType.MultipleDirectories : FilePicker.PickerType.Directory
                dialogTitle: qsTrc("preferences", "Choose %1 folder").arg(model.title)
                dir: model.dir
                folderKind: root.folderKinds[model.index] ?? ""

                path: model.path

                navigation: root.navigation
                navigationRowOrderStart: model.index
                pathFieldTitle: titleLabel.text

                onPathEdited: function(newPath) {
                    model.path = newPath
                }
            }
        }
    }

    RowLayout {
        visible: root.model.vstEnabled
        width: parent.width

        Item { Layout.fillWidth: true }

        FlatButton {
            text: qsTrc("preferences", "Rescan VST3 plugins")

            navigation.name: "rescanVstPluginsButton"
            navigation.panel: root.navigation
            navigation.row: view.count + 1

            onClicked: {
                Qt.callLater(root.model.rescanVstPlugins)
            }
        }
    }
}
