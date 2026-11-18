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
import QtQuick.Layouts

import Muse.Ui
import Muse.UiComponents
import MuseScore.Project

import "internal/Export"

StyledDialogView {
    id: root

    title: qsTrc("project/export", "Export")

    contentWidth: 756
    contentHeight: 420
    margins: root.webCompact ? 16 : 24

    //! parity overlay (lote C of docs/TABLET.md, a touch screen): narrowed to the page (every tablet; the dialog asks
    //! for 804 × 468), Export is laid out at the size it got instead of being moved sideways under a finger
    //! (StyledDialogView.webCompact): the tag's two columns are replaced by the same views (webCompactComponent) in
    //! one column where the dialog is narrow (upright, under 600 logical px), or in the two columns at the width there
    //! is (on its side); what doesn't fit in height scrolls up and down, and Export… and Cancel stay below it, always
    //! in sight. With a mouse, or where it fits, the tag's dialog.
    webFitWidth: true
    //! lote O of docs/TABLET.md: upright on a touch screen it takes the page's height (StyledDialogView.webFillHeight,
    //! as New score in lote L), and the list of parts takes what the options leave, as the tag's column does
    webFillHeight: root.webTouchScreen
    readonly property bool webNarrow: root.webCompact && root.width < 600
    //! the model, for webCompactComponent's ExportOptionsView (whose own property has the same name)
    readonly property ExportDialogModel webExportModel: exportModel

    function webRect(item) {
        if (!item || !item.visible || item.width <= 0) {
            return null
        }
        var p = item.mapToGlobal(0, 0)
        return [Math.round(p.x), Math.round(p.y), Math.round(item.width), Math.round(item.height)]
    }

    //! For the checks: what goes past the right edge of the content, as in PreferencesDialog
    function webOverflow(content) {
        var result = { width: Math.round(content.width), count: 0, items: [] }
        function walk(item, depth) {
            var kids = item.children
            for (var i = 0; i < kids.length; i++) {
                var k = kids[i]
                if (!k || !k.visible || k.width <= 0 || k.opacity === 0) {
                    continue
                }
                //! what reacts to a finger or draws a shadow may lie a few px outside what it belongs to
                var type = String(k).split("(")[0]
                var p = k.mapToItem(content, 0, 0)
                if (type.indexOf("QQuickMouseArea") !== 0 && type.indexOf("QQuickShaderEffect") !== 0
                        && (p.x < -8 || p.x + k.width > content.width + 1)) {
                    result.count++
                    if (result.items.length < 12) {
                        var text = (typeof k.text === "string") ? k.text.substring(0, 32) : ""
                        result.items.push(String(k).split("(")[0] + (text ? " '" + text + "'" : "") + " " + Math.round(p.x) + "+" + Math.round(k.width))
                    }
                }
                if (depth < 40) {
                    walk(k, depth + 1)
                }
            }
        }
        walk(content, 0)
        return result
    }

    property Timer webLayoutTimer: Timer {
        interval: 600
        repeat: false

        onTriggered: {
            if (webCompactLoader.item) {
                webCompactLoader.item.logLayout()
            }
        }
    }

    ExportDialogModel {
        id: exportModel

        onSelectedExportTypeChanged: {
            root.webLayoutTimer.restart()
        }
    }

    onNavigationActivateRequested: {
        if (webCompactLoader.item) {
            webCompactLoader.item.scoresListView.focusOnFirst()
        } else {
            exportScoresListView.focusOnFirst()
        }
    }

    onClosed: {
        exportModel.updateExportInfo()
    }

    Loader {
        id: webCompactLoader

        anchors.fill: parent
        active: root.webCompact
        sourceComponent: webCompactComponent

        onLoaded: {
            root.webLayoutTimer.restart()
        }
    }

    Component {
        id: webCompactComponent

        Item {
            id: compact

            readonly property bool narrow: root.webNarrow
            readonly property real gap: compact.narrow ? 0 : 24
            readonly property real columnWidth: compact.narrow ? compact.width : Math.floor((compact.width - compact.gap) / 2)
            property alias scoresListView: compactScoresListView
            //! upright: the list shows its rows up to four and a half (it scrolls past that)
            property int scoresCount: 0
            //! Export… and Cancel share the width where 132 each don't fit (a phone)
            readonly property real buttonWidth: Math.min(132, Math.floor((compact.width - compactButtonBox.spacing) / 2))

            Component.onCompleted: {
                compact.scoresCount = exportModel.rowCount()
                Qt.callLater(function() {
                    for (var i = 0; i < compactButtonBox.count; i++) {
                        var b = compactButtonBox.itemAt(i)
                        if (b && b.buttonId === ButtonBoxModel.Cancel) {
                            b.minWidth = Qt.binding(function() { return compact.buttonWidth })
                        }
                    }
                })
            }

            function logLayout() {
                var layout = {
                    narrow: compact.narrow,
                    dialog: root.webRect(compact),
                    scroll: root.webRect(compactFlick),
                    scrollContentHeight: Math.round(compactFlick.contentHeight),
                    list: root.webRect(compactScoresListView),
                    selectAll: root.webRect(compactSelectAll),
                    clear: root.webRect(compactClear),
                    settings: root.webRect(compactSettingsLabel),
                    options: root.webRect(compactOptionsView),
                    exportButton: root.webRect(compactExportButton),
                    buttons: root.webRect(compactButtonBox),
                    overflow: root.webOverflow(compactContent)
                }
                console.info("export layout: " + JSON.stringify(layout))
            }

            ButtonBox {
                id: compactButtonBox

                anchors.right: parent.right
                anchors.bottom: parent.bottom

                buttons: [ ButtonBoxModel.Cancel ]

                navigationPanel.section: root.navigationSection
                navigationPanel.order: 4

                FlatButton {
                    id: compactExportButton

                    minWidth: compact.buttonWidth
                    text: qsTrc("project/export", "Export…")
                    buttonRole: ButtonBoxModel.AcceptRole
                    buttonId: ButtonBoxModel.Done
                    enabled: exportModel.selectionLength > 0 && compactOptionsView.isExportAvailable
                    accentButton: true

                    onClicked: {
                        if (exportModel.exportScores()) {
                            root.hide();
                        }
                    }
                }

                onStandardButtonClicked: function(buttonId) {
                    if (buttonId === ButtonBoxModel.Cancel) {
                        root.hide()
                    }
                }
            }

            StyledFlickable {
                id: compactFlick

                anchors.left: parent.left
                anchors.right: parent.right
                anchors.top: parent.top
                anchors.bottom: compactButtonBox.top
                anchors.bottomMargin: 12

                contentWidth: width
                contentHeight: compactContent.height
                clip: true

                ScrollBar.vertical: StyledScrollBar {}

                Item {
                    id: compactContent

                    width: compactFlick.width
                    height: compact.narrow ? compactOptionsView.y + compactOptionsView.height
                                           : Math.max(compactSelectRow.y + compactSelectRow.height,
                                                      compactOptionsView.y + compactOptionsView.height)

                    StyledTextLabel {
                        id: compactPartsLabel

                        x: 0
                        y: 0
                        width: compact.columnWidth
                        horizontalAlignment: Text.AlignLeft

                        text: qsTrc("project/export", "Select parts to export")
                        font: ui.theme.bodyBoldFont
                    }

                    ExportScoresListView {
                        id: compactScoresListView

                        x: 0
                        y: compactPartsLabel.height + 12
                        width: compact.columnWidth
                        //! upright, at least its rows up to four and a half, and more where the dialog has the room (lote O)
                        height: compact.narrow
                                ? Math.max(2 + 30 * (compact.scoresCount > 4 ? 4.5 : Math.max(2, compact.scoresCount)),
                                           compactFlick.height - compactPartsLabel.height - compactSelectRow.height
                                           - compactSettingsLabel.height - compactOptionsView.height - 12 - 12 - 24 - 12)
                                : Math.max(92, Math.max(compactFlick.height, compactSettingsLabel.height + 12 + compactOptionsView.height)
                                           - compactPartsLabel.height - compactSelectRow.height - 24)

                        scoresModel: exportModel
                        navigation.section: root.navigationSection
                        navigation.order: 1
                    }

                    RowLayout {
                        id: compactSelectRow

                        x: 0
                        y: compactScoresListView.y + compactScoresListView.height + 12
                        width: compact.columnWidth
                        spacing: 12

                        NavigationPanel {
                            id: compactLeftButtonsNavPanel
                            name: "Export dialog left buttons"
                            section: root.navigationSection
                            order: 2
                            direction: NavigationPanel.Horizontal
                        }

                        FlatButton {
                            id: compactSelectAll

                            Layout.fillWidth: true
                            minWidth: 0

                            text: qsTrc("project/export", "Select all")

                            navigation.name: "Select all"
                            navigation.panel: compactLeftButtonsNavPanel
                            navigation.column: 1

                            onClicked: {
                                exportModel.setAllSelected(true)
                            }
                        }

                        FlatButton {
                            id: compactClear

                            Layout.fillWidth: true
                            minWidth: 0

                            text: qsTrc("project/export", "Clear selection")

                            navigation.name: "Clear selection"
                            navigation.panel: compactLeftButtonsNavPanel
                            navigation.order: 2

                            onClicked: {
                                exportModel.setAllSelected(false)
                            }
                        }
                    }

                    StyledTextLabel {
                        id: compactSettingsLabel

                        x: compact.narrow ? 0 : compact.columnWidth + compact.gap
                        y: compact.narrow ? compactSelectRow.y + compactSelectRow.height + 24 : 0
                        width: compact.columnWidth
                        horizontalAlignment: Text.AlignLeft

                        text: qsTrc("project/export", "Export settings")
                        font: ui.theme.bodyBoldFont
                    }

                    ExportOptionsView {
                        id: compactOptionsView

                        x: compactSettingsLabel.x
                        y: compactSettingsLabel.y + compactSettingsLabel.height + 12
                        width: compact.columnWidth

                        exportModel: root.webExportModel
                        navigation.section: root.navigationSection
                        navigation.order: 3
                    }
                }
            }
        }
    }

    RowLayout {
        visible: !root.webCompact
        anchors.fill: parent
        spacing: 2 * root.margins

        ColumnLayout {
            Layout.fillWidth: true
            Layout.preferredWidth: (parent.width - parent.spacing) / 2
            spacing: 18

            StyledTextLabel {
                text: qsTrc("project/export", "Select parts to export")
                font: ui.theme.bodyBoldFont
            }

            ExportScoresListView {
                id: exportScoresListView
                Layout.fillWidth: true
                Layout.fillHeight: true

                scoresModel: exportModel
                navigation.section: root.navigationSection
                navigation.order: 1
            }

            RowLayout {
                spacing: 12

                NavigationPanel {
                    id: leftButtonsNavPanel
                    name: "Export dialog left buttons"
                    section: root.navigationSection
                    order: 2
                    direction: NavigationPanel.Horizontal
                }

                FlatButton {
                    Layout.fillWidth: true

                    text: qsTrc("project/export", "Select all")

                    navigation.name: "Select all"
                    navigation.panel: leftButtonsNavPanel
                    navigation.column: 1

                    onClicked: {
                        exportModel.setAllSelected(true)
                    }
                }

                FlatButton {
                    Layout.fillWidth: true

                    text: qsTrc("project/export", "Clear selection")

                    navigation.name: "Clear selection"
                    navigation.panel: leftButtonsNavPanel
                    navigation.order: 2

                    onClicked: {
                        exportModel.setAllSelected(false)
                    }
                }
            }
        }

        ColumnLayout {
            Layout.fillWidth: true
            Layout.preferredWidth: parent.width / 2 - parent.spacing / 2
            spacing: 18

            StyledTextLabel {
                text: qsTrc("project/export", "Export settings")
                font: ui.theme.bodyBoldFont
            }

            ExportOptionsView {
                id: exportOptionsView

                Layout.fillHeight: true
                Layout.fillWidth: true

                exportModel: exportModel
                navigation.section: root.navigationSection
                navigation.order: 3
            }

            RowLayout {
                Layout.alignment: Qt.AlignRight
                spacing: 12

                ButtonBox {
                    Layout.fillWidth: true

                    buttons: [ ButtonBoxModel.Cancel ]

                    navigationPanel.section: root.navigationSection
                    navigationPanel.order: 4

                    FlatButton {
                        text: qsTrc("project/export", "Export…")
                        buttonRole: ButtonBoxModel.AcceptRole
                        buttonId: ButtonBoxModel.Done
                        enabled: exportModel.selectionLength > 0 && exportOptionsView.isExportAvailable
                        accentButton: true

                        onClicked: {
                            if (exportModel.exportScores()) {
                                root.hide();
                            }
                        }
                    }

                    onStandardButtonClicked: function(buttonId) {
                        if (buttonId === ButtonBoxModel.Cancel) {
                            root.hide()
                        }
                    }
                }
            }
        }
    }
}
