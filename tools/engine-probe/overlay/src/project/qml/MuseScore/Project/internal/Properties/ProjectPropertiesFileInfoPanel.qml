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

import MuseScore.Project
import Muse.Ui
import Muse.UiComponents

ColumnLayout {
    id: root

    required property ProjectPropertiesModel propertiesModel

    property int propertyNameWidth: 160
    property int propertyRowHorizontalSpacing: 8
    property int propertyRowRightMargin: 0

    property NavigationPanel navigationPanel: null
    property int navigationColumnEnd: apiLevelProperty.navigationColumnEnd

    spacing: 8

    //! parity overlay (lote H of docs/TABLET.md, a touch screen): set by ProjectPropertiesDialog when it is laid out at
    //! the width of an upright tablet: the version, the revision and the API level, which don't fit in one row there,
    //! go one below the other. With a mouse, or where it fits, as in the tag.
    property bool webNarrow: false

    //! For the touch checks
    readonly property var webItems: ({
        filePath: filePathProperty,
        openLocation: openFileLocation,
        version: root.webNarrow ? webVersionProperty : versionProperty,
        revision: root.webNarrow ? webRevisionProperty : revisionProperty,
        apiLevel: root.webNarrow ? webApiLevelProperty : apiLevelProperty
    })

    RowLayout {
        spacing: root.propertyRowHorizontalSpacing

        PropertyItem {
            id: filePathProperty


            propertyNameWidth: root.propertyNameWidth
            index: 0
            propertyName: qsTrc("project/properties", "File path:")
            propertyValue: root.propertiesModel.filePath
            isFileInfoPanelProperty: true
            valueFillWidth: true

            navigationPanel: root.navigationPanel
        }

        FlatButton {
            id: openFileLocation

            Layout.preferredWidth: 30
            Layout.preferredHeight: 30

            icon: IconCode.OPEN_FILE

            navigation.name: "OpenFileLocation"
            navigation.panel: root.navigationPanel
            navigation.column: filePathProperty.navigationColumnEnd + 1
            accessible.name: "Open file location"

            onClicked: root.propertiesModel.openFileLocation()
        }
    }

    RowLayout {
        visible: !root.webNarrow

        spacing: root.propertyRowHorizontalSpacing

        PropertyItem {
            id: versionProperty

            index: 2
            propertyName: qsTrc("project/properties", "MuseScore Studio version:")
            propertyValue: root.propertiesModel.version
            isFileInfoPanelProperty: true

            navigationPanel: root.navigationPanel
        }

        PropertyItem {
            id: revisionProperty

            index: 3
            propertyName: qsTrc("project/properties", "Revision:")
            propertyValue: root.propertiesModel.revision
            isFileInfoPanelProperty: true

            Layout.leftMargin: 32
            Layout.rightMargin: 32

            navigationPanel: root.navigationPanel
        }

        PropertyItem {
            id: apiLevelProperty

            index: 4
            propertyName: qsTrc("project/properties", "API-Level:")
            propertyValue: root.propertiesModel.apiLevel
            isFileInfoPanelProperty: true

            navigationPanel: root.navigationPanel
        }
    }

    //! lote H (webNarrow): the same three, one below the other
    ColumnLayout {
        visible: root.webNarrow

        Layout.fillWidth: true

        spacing: 8

        PropertyItem {
            id: webVersionProperty

            Layout.fillWidth: true

            index: 2
            propertyName: qsTrc("project/properties", "MuseScore Studio version:")
            propertyValue: root.propertiesModel.version
            isFileInfoPanelProperty: true
            valueFillWidth: true

            navigationPanel: root.navigationPanel
        }

        PropertyItem {
            id: webRevisionProperty

            Layout.fillWidth: true

            index: 3
            propertyName: qsTrc("project/properties", "Revision:")
            propertyValue: root.propertiesModel.revision
            isFileInfoPanelProperty: true
            valueFillWidth: true

            navigationPanel: root.navigationPanel
        }

        PropertyItem {
            id: webApiLevelProperty

            Layout.fillWidth: true

            index: 4
            propertyName: qsTrc("project/properties", "API-Level:")
            propertyValue: root.propertiesModel.apiLevel
            isFileInfoPanelProperty: true
            valueFillWidth: true

            navigationPanel: root.navigationPanel
        }
    }
}
