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

//! parity overlay (item 2i1 of docs/PARIDADE.md): the Home page ("musescore://home") for the web shell, which has no
//! dock module (MUSE_MODULE_DOCKWINDOW is off). The desktop's HomePage/HomePage.qml at the tag is a DockPage: the
//! menu (HomeMenu) in a panel of fixed width at the left, 260 px, or 76 px with icons only when the window is
//! narrower than its minimum width plus the difference; and the chosen section in the middle, made anew each time
//! the page is loaded. The same here, with the sections the web has (Scores, Learn since item 2i3, and Plugins since
//! item 2i4).

pragma ComponentBehavior: Bound

import QtQuick

import Muse.Ui
import Muse.UiComponents
import MuseScore.Project
import Muse.Learn

Item {
    id: root

    property string section: "scores"
    property string subSection: ""

    property var window: null

    //! Whether the page is the current one: its middle is made when it is, as the desktop's DockWindow loads a page
    property bool isCurrent: false

    function setParams(params) {
        if (params && Boolean(params["section"])) {
            setCurrentCentral(params["section"])

            subSection = Boolean(params["subSection"]) ? params["subSection"] : ""
        }
    }

    function setCurrentCentral(name) {
        if (section === name || !Boolean(name)) {
            return
        }

        //! parity overlay (item 2i1): the web has the Scores, Learn (item 2i3) and Plugins (item 2i4) sections, for now.
        //! "plugins" is the desktop's old name of "extensions" (HomePage.qml: "backward compatibility"), which
        //! Plugins > Manage plugins… opens (applicationactioncontroller.cpp)
        if (name !== "scores" && name !== "learn" && name !== "extensions" && name !== "plugins") {
            return
        }

        section = name
    }

    Rectangle {
        id: menuPanel

        readonly property int maxFixedWidth: 260
        readonly property int minFixedWidth: 76
        readonly property bool iconsOnly: root.window
                                            ? root.window.width < (root.window.minimumWidth + maxFixedWidth - minFixedWidth)
                                            : false
        readonly property int currentFixedWidth: iconsOnly ? minFixedWidth : maxFixedWidth

        anchors.top: parent.top
        anchors.bottom: parent.bottom
        anchors.left: parent.left
        width: currentFixedWidth

        color: ui.theme.backgroundPrimaryColor

        HomeMenu {
            anchors.fill: parent

            currentPageName: root.section
            iconsOnly: menuPanel.iconsOnly

            onSelected: function(name) {
                root.subSection = ""
                root.setCurrentCentral(name)
            }
        }
    }

    Rectangle {
        id: separator

        anchors.top: parent.top
        anchors.bottom: parent.bottom
        anchors.left: menuPanel.right
        width: 1

        color: ui.theme.strokeColor
    }

    Loader {
        id: central

        anchors.top: parent.top
        anchors.bottom: parent.bottom
        anchors.left: separator.right
        anchors.right: parent.right

        active: root.isCurrent

        sourceComponent: {
            switch (root.section) {
            case "learn": return learnComp
            case "plugins": return extensionsComp // backward compatibility, as the desktop's HomePage.qml
            case "extensions": return extensionsComp
            }

            return scoresComp
        }
    }

    Component {
        id: extensionsComp

        PluginsPage {}
    }

    Component {
        id: scoresComp

        ScoresPage {
            subSection: root.subSection
        }
    }

    Component {
        id: learnComp

        LearnPage {
            section: root.subSection
        }
    }
}
