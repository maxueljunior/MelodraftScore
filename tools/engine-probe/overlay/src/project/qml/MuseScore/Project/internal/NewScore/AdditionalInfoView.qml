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

import Muse.Ui
import Muse.UiComponents
import MuseScore.Project

Item {
    id: root

    property alias keySignature: infoModel.keySignature
    property alias timeSignature: infoModel.timeSignature
    property alias timeSignatureType: infoModel.timeSignatureType

    property alias withTempo: infoModel.withTempo
    property alias tempo: infoModel.tempo

    property alias withPickupMeasure: infoModel.withPickupMeasure
    property alias pickupTimeSignature: infoModel.pickupTimeSignature
    property alias measureCount: infoModel.measureCount

    property alias navigationPanel: navPanel
    property var popupsAnchorItem: null

    //! parity overlay (lote B of docs/TABLET.md, a touch screen): New score laid out at the page's width. The four
    //! tiles (key, time, tempo, measures) then go in a grid of two, with tiles of 96 (the tiles' own height). The
    //! root is an Item since lote B (a Row in the tag) and places its four columns itself: with a mouse, or where
    //! the dialog fits, at the places the tag's Row gave them (one after the other, 20 apart, the root's height).
    property bool webCompact: false

    function webLayout(rect) {
        return {
            key: rect(keySignatureSettings),
            time: rect(webTimeSettings),
            tempo: rect(webTempoSettings),
            measures: rect(webMeasuresSettings)
        }
    }

    readonly property int spacing: 20
    implicitWidth: 4 * privatesProperties.contentWidth + 3 * root.spacing
    implicitHeight: root.webCompact ? 2 * keySignatureColumn.implicitHeight + root.spacing : 150

    //! lote B: the place of the column at this index (key, time, tempo, measures)
    function webColumnX(index) {
        return root.webCompact ? (index % 2) * (privatesProperties.contentWidth + root.spacing)
                               : index * (privatesProperties.contentWidth + root.spacing)
    }

    function webColumnY(index) {
        return root.webCompact ? Math.floor(index / 2) * (keySignatureColumn.implicitHeight + root.spacing) : 0
    }

    function focusOnFirst() {
        keySignatureSettings.navigation.requestActive()
    }

    QtObject {
        id: privatesProperties

        property real contentWidth: root.webCompact ? Math.floor((root.width - root.spacing) / 2) : (root.width / 4) - 15
        readonly property real buttonHeight: root.webCompact ? 96 : 120
    }

    Component.onCompleted: {
        infoModel.init()
    }

    AdditionalInfoModel {
        id: infoModel
    }

    NavigationPanel {
        id: navPanel
        name: "NavPanel"
        direction: NavigationPanel.Horizontal
        enabled: root.enabled && root.visible
        accessible.name: qsTrc("project/newscore", "Score options")
    }

    Column {
        id: keySignatureColumn

        x: root.webColumnX(0)
        y: root.webColumnY(0)
        height: root.webCompact ? implicitHeight : root.height
        width: privatesProperties.contentWidth

        spacing: 10

        StyledTextLabel {
            id: keySignatureTitle

            anchors.left: parent.left
            anchors.right: parent.right

            font: ui.theme.bodyBoldFont
            horizontalAlignment: Text.AlignLeft
            text: qsTrc("project/newscore", "Key signature")
        }

        KeySignatureSettings {
            id: keySignatureSettings

            anchors.left: parent.left
            anchors.right: parent.right

            height: privatesProperties.buttonHeight

            model: infoModel

            popupAnchorItem: root.popupsAnchorItem

            navigation.name: "KeySignatureButton"
            navigation.panel: navPanel
            navigation.column: 0
            accessible.name: keySignatureTitle.text + " " + currentValueAccessibleName
        }
    }

    Column {
        id: timeSignatureColumn

        x: root.webColumnX(1)
        y: root.webColumnY(1)
        height: root.webCompact ? implicitHeight : root.height
        width: privatesProperties.contentWidth

        spacing: 10

        StyledTextLabel {
            id: timeSignatureTitle

            anchors.left: parent.left
            anchors.right: parent.right

            font: ui.theme.bodyBoldFont
            horizontalAlignment: Text.AlignLeft
            text: qsTrc("project/newscore", "Time signature")
        }

        TimeSignatureSettings {
            id: webTimeSettings

            anchors.left: parent.left
            anchors.right: parent.right

            height: privatesProperties.buttonHeight

            model: infoModel

            popupAnchorItem: root.popupsAnchorItem

            navigation.name: "TimeSignatureButton"
            navigation.panel: navPanel
            navigation.column: 1
            accessible.name: timeSignatureTitle.text + " " + currentValueAccessibleName
        }
    }

    Column {
        id: tempoColumn

        x: root.webColumnX(2)
        y: root.webColumnY(2)
        height: root.webCompact ? implicitHeight : root.height
        width: privatesProperties.contentWidth

        spacing: 10

        StyledTextLabel {
            id: tempoSignatureTitle
            anchors.left: parent.left
            anchors.right: parent.right

            font: ui.theme.bodyBoldFont
            horizontalAlignment: Text.AlignLeft
            text: qsTrc("project/newscore", "Tempo")
        }

        TempoSettings {
            id: webTempoSettings

            anchors.left: parent.left
            anchors.right: parent.right

            height: privatesProperties.buttonHeight

            model: infoModel

            popupAnchorItem: root.popupsAnchorItem

            navigation.name: "TempoSignatureButton"
            navigation.panel: navPanel
            navigation.column: 2
            accessible.name: tempoSignatureTitle.text + " " + currentValueAccessibleName
        }
    }

    Column {
        id: measuresColumn

        x: root.webColumnX(3)
        y: root.webColumnY(3)
        height: root.webCompact ? implicitHeight : root.height
        width: privatesProperties.contentWidth

        spacing: 10

        StyledTextLabel {
            id: measuresSignatureTitle
            anchors.left: parent.left
            anchors.right: parent.right

            font: ui.theme.bodyBoldFont
            horizontalAlignment: Text.AlignLeft
            text: qsTrc("project/newscore", "Measures")
        }

        MeasuresSettings {
            id: webMeasuresSettings

            anchors.left: parent.left
            anchors.right: parent.right

            height: privatesProperties.buttonHeight

            model: infoModel

            popupAnchorItem: root.popupsAnchorItem

            navigation.name: "MeasuresSignatureButton"
            navigation.panel: navPanel
            navigation.column: 3
            accessible.name: measuresSignatureTitle.text + " " + currentValueAccessibleName
        }
    }
}
