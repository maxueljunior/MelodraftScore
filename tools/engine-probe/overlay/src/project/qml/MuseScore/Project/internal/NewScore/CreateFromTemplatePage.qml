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

import Muse.UiComponents
import Muse.Ui
import MuseScore.Project

Item {

    id: root

    property alias selectedTemplatePath: model.currentTemplatePath
    property bool hasSelectedTemplate: selectedTemplatePath !== ""

    property NavigationSection navigationSection: null

    property alias navigation: templatesView.navigationPanel

    signal done

    //! parity overlay (lote B of docs/TABLET.md, a touch screen): New score laid out at the page's width
    //! (NewScoreDialog.qml). Upright: the category as a drop-down box, the templates under it, the preview under
    //! them with its zoom buttons; on its side two columns (the box and the templates, then the preview). The same
    //! views as the tag's row, moved into the narrow layout; with a mouse, or where the dialog fits, the tag's row.
    property bool webCompact: false
    readonly property bool webStacked: width < 600

    function webLayout(rect) {
        return {
            stacked: root.webStacked,
            category: rect(webCategoryBox),
            templates: rect(webTemplatesSlot),
            preview: rect(webPreviewSlot)
        }
    }

    TemplatesModel {
        id: model

        onCurrentTemplateChanged: {
            templatePreview.load(model.currentTemplatePath)
        }
    }

    Component.onCompleted: {
        model.load()
    }

    RowLayout {
        id: row

        anchors.fill: parent
        visible: !root.webCompact

        spacing: 12

        TitleListView {
            id: webCategoryList

            Layout.minimumWidth: 200
            Layout.preferredWidth: parent.width / 5
            Layout.fillHeight: true

            navigationPanel.section: root.navigationSection
            navigationPanel.name: "Category"
            navigationPanel.order: 2

            listTitle: qsTrc("project/newscore", "Category")
            model: model.categoriesTitles
            currentIndex: model.currentCategoryIndex
            searchEnabled: false

            onTitleClicked: function(index) {
                model.currentCategoryIndex = index

                if (templatesView.searching) {
                    model.saveCurrentCategory()
                    templatesView.clearSearch()
                }
            }
        }

        SeparatorLine { orientation: Qt.Vertical }

        TitleListView {
            id: templatesView

            //! lote B: in the narrow layout, in its place there
            parent: root.webCompact ? webTemplatesSlot : row
            anchors.fill: root.webCompact ? parent : undefined

            Layout.minimumWidth: 276
            Layout.preferredWidth: parent.width / 4
            Layout.fillHeight: true

            navigationPanel.section: root.navigationSection
            navigationPanel.name: "Template"
            navigationPanel.order: 3

            listTitle: qsTrc("project/newscore", "Template")
            model: model.templatesTitles
            currentIndex: model.currentTemplateIndex

            onTitleClicked: function(index) {
                model.currentTemplateIndex = index
            }

            onDoubleClicked: function(index) {
                model.currentTemplateIndex = index
                root.done()
            }

            onSearchTextChanged: {
                model.setSearchText(searchText)
            }
        }

        SeparatorLine { orientation: Qt.Vertical; Layout.rightMargin: 30 + row.spacing }

        SeparatorLine { orientation: Qt.Vertical }

        TemplatePreview {
            id: templatePreview

            //! lote B: in the narrow layout, in its place there
            parent: root.webCompact ? webPreviewSlot : row
            anchors.fill: root.webCompact ? parent : undefined

            Layout.fillHeight: true
            Layout.fillWidth: true
        }

        SeparatorLine { orientation: Qt.Vertical }

        Column {
            //! lote B: in the narrow layout, beside the preview there
            parent: root.webCompact ? webZoomSlot : row
            anchors.fill: root.webCompact ? parent : undefined

            Layout.preferredWidth: 30
            Layout.alignment: Qt.AlignVCenter

            spacing: 12

            NavigationPanel {
                id: navZoomPanel
                name: "ZoomPanel"
                direction: NavigationPanel.Vertical
                enabled: root.enabled && root.visible
                section: root.navigationSection
                order: 4
            }

            FlatButton {
                icon: IconCode.ZOOM_IN

                navigation.name: "ZOOM_IN"
                navigation.panel: navZoomPanel
                navigation.row: 1
                navigation.accessible.name: qsTrc("project/newscore", "Zoom in")

                onClicked: {
                    templatePreview.zoomIn()
                }
            }

            FlatButton {
                icon: IconCode.ZOOM_OUT

                navigation.name: "ZOOM_OUT"
                navigation.panel: navZoomPanel
                navigation.row: 2
                navigation.accessible.name: qsTrc("project/newscore", "Zoom out")

                onClicked: {
                    templatePreview.zoomOut()
                }
            }
        }
    }

    //! lote B: the narrow layout (a touch screen, the dialog narrowed to the page)
    Item {
        id: webCompactArea

        anchors.fill: parent
        visible: root.webCompact

        readonly property int gap: 12
        //! On its side: the box and the templates in a column a little narrower than the preview's
        readonly property real columnWidth: Math.floor((width - 30 - 2 * gap) * 0.45)

        NavigationPanel {
            id: webCategoryNavPanel
            name: "CompactCategoryPanel"
            enabled: root.enabled && root.visible && root.webCompact
            section: root.navigationSection
            order: 2
        }

        //! The tag's category list, as a box
        StyledDropdown {
            id: webCategoryBox

            x: 0
            y: 0
            width: root.webStacked ? webCompactArea.width : webCompactArea.columnWidth

            navigation.name: "Category"
            navigation.panel: webCategoryNavPanel
            navigation.column: 0
            navigation.accessible.name: qsTrc("project/newscore", "Category") + " " + currentText

            model: webCategoryList.model
            currentIndex: webCategoryList.currentIndex

            onActivated: function(index, value) {
                webCategoryList.titleClicked(index)
            }
        }

        Item {
            id: webTemplatesSlot

            x: 0
            y: webCategoryBox.height + webCompactArea.gap
            width: webCategoryBox.width
            height: root.webStacked ? Math.round((webCompactArea.height - y - webCompactArea.gap) / 2)
                                    : webCompactArea.height - y
        }

        Item {
            id: webPreviewSlot

            x: root.webStacked ? 0 : webCompactArea.columnWidth + webCompactArea.gap
            y: root.webStacked ? webTemplatesSlot.y + webTemplatesSlot.height + webCompactArea.gap : 0
            width: webCompactArea.width - x - 30 - webCompactArea.gap
            height: webCompactArea.height - y
        }

        Item {
            id: webZoomSlot

            x: webCompactArea.width - width
            y: webPreviewSlot.y + Math.round((webPreviewSlot.height - height) / 2)
            width: 30
            height: 2 * 30 + 12
        }
    }
}
