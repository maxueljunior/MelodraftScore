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

pragma ComponentBehavior: Bound

import QtQuick

import Muse.Ui
import Muse.UiComponents
import MuseScore.Project

Column {
    id: root

    property alias title: titleInfo.info
    property alias subtitle: subtitleInfo.info
    property alias composer: composerInfo.info
    property alias lyricist: lyricistInfo.info
    property alias copyright: copyrightInfo.info

    spacing: 20

    property alias navigationPanel: navPanel

    //! parity overlay (lote B of docs/TABLET.md, a touch screen): New score laid out at the page's width. The text
    //! fields then go in one column (Title, Composer, Subtitle, Lyricist, Copyright). The two rows are Items since
    //! lote B (Rows in the tag) and place their two fields themselves: with a mouse, or where the dialog fits, at
    //! the places the tag's Rows gave them (side by side, 20 apart, the row's height); in the narrow layout one
    //! under the other.
    property bool webCompact: false

    function webLayout(rect) {
        return {
            title: rect(titleInfo),
            composer: rect(composerInfo),
            subtitle: rect(subtitleInfo),
            lyricist: rect(lyricistInfo),
            copyright: rect(copyrightInfo)
        }
    }

    NavigationPanel {
        id: navPanel
        name: "NavPanel"
        direction: NavigationPanel.Horizontal
        enabled: root.visible
        accessible.name: qsTrc("project/newscore", "General score info")
    }

    Item {
        id: webRowOne

        anchors.left: parent.left
        anchors.right: parent.right

        height: root.webCompact ? 2 * 60 + spacing : 60

        property real childWidth: root.webCompact ? width : (width - spacing) / 2

        readonly property int spacing: 20

        GeneralInfoItem {
            id: titleInfo

            x: 0
            y: 0
            height: 60
            width: webRowOne.childWidth

            title: qsTrc("project", "Title")

            defaultText: qsTrc("project", "Untitled score")

            navigationPanel: root.navigationPanel
            navigationColumn: 0
        }
        GeneralInfoItem {
            id: composerInfo

            x: root.webCompact ? 0 : webRowOne.childWidth + webRowOne.spacing
            y: root.webCompact ? 60 + webRowOne.spacing : 0
            height: 60
            width: webRowOne.childWidth

            title: qsTrc("project", "Composer")

            defaultText: qsTrc("project", "Composer / arranger")

            navigationPanel: root.navigationPanel
            navigationColumn: 1
        }
    }

    Item {
        id: webRowTwo

        anchors.left: parent.left
        anchors.right: parent.right

        height: root.webCompact ? 2 * 60 + spacing : 60

        property real childWidth: root.webCompact ? width : (width - spacing) / 2

        readonly property int spacing: 20

        GeneralInfoItem {
            id: subtitleInfo

            x: 0
            y: 0
            height: 60
            width: webRowTwo.childWidth

            title: qsTrc("project", "Subtitle")

            navigationPanel: root.navigationPanel
            navigationColumn: 2
        }

        GeneralInfoItem {
            id: lyricistInfo

            x: root.webCompact ? 0 : webRowTwo.childWidth + webRowTwo.spacing
            y: root.webCompact ? 60 + webRowTwo.spacing : 0
            height: 60
            width: webRowTwo.childWidth

            title: qsTrc("project", "Lyricist")

            navigationPanel: root.navigationPanel
            navigationColumn: 3
        }
    }

    GeneralInfoItem {
        id: copyrightInfo

        anchors.left: parent.left
        anchors.right: parent.right

        isMultiLineEdit: true

        //: The caption of a field to specify copyright information
        title: qsTrc("project", "Copyright")

        navigationPanel: root.navigationPanel
        navigationColumn: 4
    }
}
