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

Item {
    id: root

    property NavigationSection navigationSection: null
    property var popupsAnchorItem: null

    //! parity overlay (lote B of docs/TABLET.md, a touch screen): New score laid out at the page's width
    //! (NewScoreDialog.qml). The page then scrolls up and down under a finger, the four tiles in a grid of two
    //! (AdditionalInfoView.qml) and the text fields in one column (GeneralInfoView.qml). With a mouse, or where the
    //! dialog fits, the tag's page: webFrame is then the page itself.
    property bool webCompact: false
    //! Upright (narrow) the grid of two and the one column; on its side the tag's rows, in the scrolling page
    readonly property bool webNarrow: root.webCompact && root.width > 0 && root.width < 600
    //! The page was scrolled: the dialog logs again where the controls are (for keys/tablet-check.mjs)
    signal webRelaidOut()

    function webLayout(rect) {
        var layout = additionalInfo.webLayout(rect)
        var fields = generalInfo.webLayout(rect)
        for (var key in fields) {
            layout[key] = fields[key]
        }
        layout.scrolled = Math.round(webFlick.contentY)
        layout.scrollable = Math.round(webFlick.contentHeight - webFlick.height)
        return layout
    }

    function result() {
        var result = {
            title: generalInfo.title,
            subtitle: generalInfo.subtitle,
            composer: generalInfo.composer,
            lyricist: generalInfo.lyricist,
            copyright: generalInfo.copyright,
            keySignature: additionalInfo.keySignature,
            timeSignature: additionalInfo.timeSignature,
            timeSignatureType: additionalInfo.timeSignatureType,
            withTempo: additionalInfo.withTempo,
            tempo: additionalInfo.tempo,
            withPickupMeasure: additionalInfo.withPickupMeasure,
            pickupTimeSignature: additionalInfo.pickupTimeSignature,
            measureCount: additionalInfo.measureCount
        }

        return result
    }

    function focusOnFirst() {
        additionalInfo.focusOnFirst()
    }

    Flickable {
        id: webFlick

        anchors.fill: parent
        visible: root.webCompact
        clip: true

        contentWidth: width
        contentHeight: root.webCompact ? webFrame.height : 0
        flickableDirection: Flickable.VerticalFlick
        boundsBehavior: Flickable.StopAtBounds
        interactive: root.webCompact && contentHeight > height

        onMovementEnded: {
            root.webRelaidOut()
        }

        ScrollBar.vertical: StyledScrollBar {
            policy: webFlick.interactive ? ScrollBar.AlwaysOn : ScrollBar.AsNeeded
        }
    }

    Item {
        id: webFrame

        parent: root.webCompact ? webFlick.contentItem : root
        width: root.webCompact ? webFlick.width : root.width
        height: root.webCompact ? webColumn.implicitHeight + 16 : root.height

        ColumnLayout {
            id: webColumn

            anchors.fill: parent
            anchors.margins: 8

            spacing: root.webCompact ? 20 : 30

            StyledTextLabel {
                id: title

                Layout.fillWidth: true

                font: ui.theme.largeBodyBoldFont
                text: qsTrc("project/newscore", "Additional score information")
            }

            AdditionalInfoView {
                id: additionalInfo

                Layout.preferredHeight: root.webNarrow ? implicitHeight : 150
                Layout.fillWidth: true

                popupsAnchorItem: root.popupsAnchorItem
                webCompact: root.webNarrow

                navigationPanel.section: root.navigationSection
                navigationPanel.order: 1
            }

            GeneralInfoView {
                id: generalInfo

                Layout.fillWidth: true
                webCompact: root.webNarrow

                navigationPanel.section: root.navigationSection
                navigationPanel.order: 2
            }
        }
    }
}
