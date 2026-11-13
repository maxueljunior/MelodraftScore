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

//! parity overlay (item 2i4 of docs/PARIDADE.md): the desktop's HomePage/PluginsPage.qml at the tag, unchanged, for the
//! web shell's Home page (HomeFrame.qml): the Plugins section, with its search, its category list, "Reload plugins" and
//! the plugins (Muse.Extensions' ExtensionsListPanel).
//! Item 7a4: on a page narrower than the top row (an iPad upright, narrower than the desktop's smallest window), the
//! title goes above the search and the category list, which share the row; on a wider page, the tag's row.

import QtQuick
import QtQuick.Layouts

import Muse.Ui
import Muse.UiComponents
import Muse.Extensions

FocusScope {
    id: root

    property alias color: background.color

    QtObject {
        id: prv

        readonly property int sideMargin: 46
    }

    NavigationSection {
        id: navSec
        name: "Extensions"
        enabled: root.enabled && root.visible
        order: 3
        onActiveChanged: function(active) {
            if (active) {
                root.forceActiveFocus()
            }
        }
    }

    Rectangle {
        id: background
        anchors.fill: parent
        color: ui.theme.backgroundSecondaryColor
    }

    NavigationPanel {
        id: navTopPanel
        name: "PluginsTopPanel"
        section: navSec
        order: 1
        accessible.name: qsTrc("appshell", "Plugins")
    }

    Column {
        id: topLayout

        anchors.top: parent.top
        anchors.topMargin: prv.sideMargin
        anchors.left: parent.left
        anchors.leftMargin: prv.sideMargin
        anchors.right: parent.right
        anchors.rightMargin: prv.sideMargin

        spacing: 24

        //! parity overlay (item 7a4): whether the tag's row, with the title, the search and the category list
        //! (220 px each), is wider than the page
        readonly property bool webNarrow: width < webTitle.implicitWidth + 12 + 220 + 12 + 220

        //! parity overlay (item 7a4): the title on its own row, above the others, on a narrow page
        StyledTextLabel {
            id: webTitle
            width: parent.width
            visible: topLayout.webNarrow

            text: qsTrc("appshell", "Plugins")
            font: ui.theme.titleBoldFont
            horizontalAlignment: Text.AlignLeft
        }

        RowLayout {
            width: parent.width

            spacing: 12

            StyledTextLabel {
                id: pageTitle
                Layout.fillWidth: true
                //! parity overlay (item 7a4): above, on a narrow page
                visible: !topLayout.webNarrow

                text: qsTrc("appshell", "Plugins")
                font: ui.theme.titleBoldFont
                horizontalAlignment: Text.AlignLeft
            }

            SearchField {
                id: searchField

                //! parity overlay (item 7a4): the search and the category list share a narrow page's row
                Layout.preferredWidth: topLayout.webNarrow ? Math.floor((topLayout.width - 12) / 2) : 220

                navigation.name: "PluginsSearch"
                navigation.panel: navTopPanel
                navigation.order: 1
                accessible.name: qsTrc("appshell", "Plugins search")

                onSearchTextChanged: {
                    categoryDropdown.selectedCategory = ""
                }
            }

            StyledDropdown {
                id: categoryDropdown

                width: searchField.width
                //! parity overlay (item 7a4): as wide as the search, on a narrow page (the tag's -1 elsewhere)
                Layout.preferredWidth: topLayout.webNarrow ? searchField.width : -1

                navigation.name: "CategoryDropdown"
                navigation.panel: navTopPanel
                navigation.order: 2

                readonly property string allCategoryValue: "ALL_CATEGORY"
                property string selectedCategory: (currentValue !== allCategoryValue) ? currentValue : ""

                displayText: qsTrc("appshell", "Category:") + " " + categoryDropdown.currentText
                currentIndex: indexOfValue(allCategoryValue)

                function initModel() {
                    var categories = pluginsPage.categories()
                    var result = []

                    //: The title of an option to display the plugins from all categories.
                    result.push({ "text": qsTrc("appshell", "All"), "value": allCategoryValue })

                    for (var i = 0; i < categories.length; ++i) {
                        var category = categories[i]
                        result.push({ "text": category.title, "value": category.code })
                    }

                    model = result
                }

                Component.onCompleted: {
                    initModel()
                }

                onActivated: function(index, value) {
                    currentIndex = index
                }
            }
        }

        FlatButton {
            id: reloadButton

            anchors.right: parent.right

            text: qsTrc("extensions", "Reload plugins")
            icon: IconCode.UPDATE
            orientation: Qt.Horizontal

            navigation.name: "PluginsReloadButton"
            navigation.panel: navTopPanel
            navigation.order: 3

            onClicked: {
                pluginsPage.reloadPlugins()
            }
        }
    }

    ExtensionsListPanel {
        id: pluginsPage

        anchors.top: topLayout.bottom
        anchors.topMargin: 24
        anchors.left: parent.left
        anchors.right: parent.right
        anchors.bottom: parent.bottom

        search: searchField.searchText
        selectedCategory: categoryDropdown.selectedCategory
        backgroundColor: root.color

        sideMargin: prv.sideMargin

        navigationSection: navSec
    }
}
