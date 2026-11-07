/*
 * SPDX-License-Identifier: GPL-3.0-only
 * MuseScore-Studio-CLA-applies
 *
 * MuseScore Studio
 * Music Composition & Notation
 *
 * Copyright (C) 2025 MuseScore Limited and others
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

import Muse.Ui 1.0
import Muse.UiComponents

import MuseScore.NotationScene 1.0
import MuseScore.Palette 1.0
import MuseScore.InstrumentsScene 1.0
import MuseScore.Inspector
import MuseScore.Playback
import MuseScore.AppShell 1.0

Item {

    Item {
        id: toolbars

        anchors.left: parent.left
        anchors.right: parent.right
        height: notToolBar.height

        NoteInputBar {
            id: notToolBar
        }
    }

    WebPanelsModel {
        id: panelsModel
    }

    Item {
        id: leftPanel
        anchors.top: toolbars.bottom
        anchors.bottom: bottomPanels.top
        anchors.left: parent.left
        width: 300

        StyledTabBar {
            id: bar
            anchors.left: parent.left
            anchors.right: parent.right
            anchors.margins: 16

            StyledTabButton {
                text: qsTrc("appshell", "Palettes")
            }
            StyledTabButton {
                text: qsTrc("appshell", "Layout")
            }
            StyledTabButton {
                text:  qsTrc("appshell", "Properties")
            }
        }

        StackLayout {
            anchors.top: bar.bottom
            anchors.topMargin: 8
            anchors.bottom: parent.bottom
            anchors.left: parent.left
            anchors.right: parent.right
            currentIndex: bar.currentIndex

            PalettesPanel {

            }

            LayoutPanel {

            }

            InspectorForm {
                notationView: notationView.paintView
            }
        }
    }

    NotationView {
        id: notationView
        name: "MainNotationView"

        anchors.top: toolbars.bottom
        anchors.left: leftPanel.right
        anchors.right: parent.right
        anchors.bottom: bottomPanels.top

        isNavigatorVisible: false
        isBraillePanelVisible: false
        isMainView: true
    }

    //! NOTE The desktop's horizontal panels, at the bottom across the whole window. The web shell has
    //! no docking, so this draws what DockFrame draws for a horizontal panel: a tab with the panel's
    //! menu, a 12 px gap, then the panel. Only the mixer so far.
    Rectangle {
        id: bottomPanels

        anchors.left: parent.left
        anchors.right: parent.right
        anchors.bottom: statusBar.top

        visible: panelsModel.isMixerOpen
        // As DockPanel's resize(): the mixer gets its content's height, within the desktop's 100 to
        // 520 px for horizontal panels; 368 before it has any. The desktop also lets the user drag it.
        property int panelHeight: mixerLoader.item && mixerLoader.item.implicitHeight > 0 ? mixerLoader.item.implicitHeight : 368
        height: visible ? Math.max(100, Math.min(520, panelHeight + tabBar.height + 12)) : 0

        color: ui.theme.backgroundPrimaryColor

        SeparatorLine { anchors.top: parent.top }

        NavigationSection {
            id: mixerNavigationSection
            name: "MixerPanelSection"
            order: 5
            enabled: bottomPanels.visible
        }

        Rectangle {
            id: tabBar

            anchors.top: parent.top
            anchors.topMargin: 1
            width: parent.width
            height: 35

            color: ui.theme.backgroundSecondaryColor

            WebDockMenuModel {
                id: mixerDockMenu
                panelName: "mixerPanel"
            }

            StyledTabButton {
                id: mixerTab

                readonly property real buttonPadding: 6

                height: 35
                width: implicitWidth
                isCurrent: true

                leftPadding: 10
                rightPadding: buttonPadding + 1
                topPadding: 0
                bottomPadding: 1

                text: qsTrc("appshell", "Mixer")

                contentItem: Row {
                    spacing: mixerTab.buttonPadding

                    StyledTextLabel {
                        anchors.verticalCenter: parent.verticalCenter
                        horizontalAlignment: Qt.AlignLeft
                        font: ui.theme.bodyBoldFont
                        text: mixerTab.text
                    }

                    MenuButton {
                        height: 20
                        width: height
                        anchors.verticalCenter: parent.verticalCenter

                        menuModel: mixerDockMenu

                        onHandleMenuItem: function(itemId) {
                            mixerDockMenu.handleMenuItem(itemId)
                        }
                    }
                }

                background: Rectangle {
                    color: ui.theme.backgroundPrimaryColor
                }

                SeparatorLine {
                    anchors.right: parent.right
                    orientation: Qt.Vertical
                }
            }

            SeparatorLine { anchors.bottom: parent.bottom; anchors.left: mixerTab.right; anchors.right: parent.right }
        }

        Loader {
            id: mixerLoader

            anchors.top: tabBar.bottom
            anchors.topMargin: 12
            anchors.left: parent.left
            anchors.right: parent.right
            anchors.bottom: parent.bottom

            //! NOTE Made on first open and kept, as the desktop keeps a closed dock's content
            active: false

            sourceComponent: MixerPanel {
                navigationSection: mixerNavigationSection
                contentNavigationPanelOrderStart: 2

                Component.onCompleted: {
                    mixerDockMenu.customMenuModel = contextMenuModel
                }
            }
        }

        onVisibleChanged: {
            if (!visible) {
                return
            }

            mixerLoader.active = true
        }
    }

    //! NOTE The desktop's status bar (DockStatusBar in NotationPage.qml): 28 px at the very bottom,
    //! across the whole window, under the horizontal panels, with the dock separator above it.
    //! View > Toolbars > Status bar ("toggle-statusbar") shows and hides it (WebPanelsState).
    Rectangle {
        id: statusBar

        anchors.left: parent.left
        anchors.right: parent.right
        anchors.bottom: parent.bottom

        visible: panelsModel.isStatusBarOpen
        height: visible ? 28 + 1 : 0

        color: ui.theme.backgroundPrimaryColor

        SeparatorLine { anchors.top: parent.top }

        NotationStatusBar {
            anchors.fill: parent
            anchors.topMargin: 1
        }
    }
}
