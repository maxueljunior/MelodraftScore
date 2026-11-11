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

import Muse.Ui 1.0
import Muse.UiComponents

import MuseScore.AppShell 1.0
import MuseScore.Playback 1.0
import MuseScore.NotationScene 1.0

AppWindow {
    id: root

    flags: Qt.FramelessWindowHint

    //! parity overlay (item 2f3, touch): a screen narrower than the desktop's smallest window (AppWindow.qml,
    //! minimumWidth 1050). There the toolbar row scrolls sideways instead of being cut off at the right;
    //! at 1050 px and wider it is laid out as before, and doesn't scroll.
    readonly property bool narrow: width > 0 && width < 1050

    InteractiveProvider {
        id: interactiveProvider
        topParent: root

        onRequestedDockPage: function(uri, params) {
            Qt.callLater(interactiveProvider.onPageOpened)
        }
    }

    AppMenuBar {
        id: appMenuBar
        anchors.top: parent.top
        anchors.left: parent.left
        anchors.right: parent.right

        //! parity overlay (item 2f4, touch): on a narrow screen the menu bar scrolls sideways too, as the
        //! toolbars below it (item 2f3), when its titles don't fit (a longer language, or the larger scale of a
        //! touch screen), instead of leaving out its last menus. All its menus are made at once, so that the
        //! keyboard reaches one scrolled out of sight.
        interactive: root.narrow && contentWidth > width
        boundsBehavior: Flickable.StopAtBounds
        clip: root.narrow
        cacheBuffer: 2000
    }

    Item {
        id: contentItem
        anchors.top: appMenuBar.bottom
        anchors.left: parent.left
        anchors.right: parent.right
        anchors.bottom: parent.bottom

        Flickable {
            id: topRow

            anchors.top: parent.top
            anchors.left: parent.left
            anchors.right: parent.right
            height: topRowContent.height

            contentWidth: root.narrow ? topRowContent.width : width
            contentHeight: height
            flickableDirection: Flickable.HorizontalFlick
            boundsBehavior: Flickable.StopAtBounds
            interactive: root.narrow && contentWidth > width
            clip: root.narrow

            ScrollBar.horizontal: StyledScrollBar {}

            Row {
                id: topRowContent

                leftPadding: 16
                rightPadding: 16
                spacing: 16

                StyledTabBar {
                    id: bar
                    width: 300

                    StyledTabButton {
                        text: "Notation"
                    }
                    StyledTabButton {
                        text: "Dev"
                    }
                }

                //! NOTE The desktop's notation toolbar (Parts, Mixer), before the playback controls as there
                NotationToolBar {
                    id: notationToolBar
                }

                //! NOTE View > Toolbars > Playback controls ("toggle-transport") shows and hides it (WebPanelsState, item 2f1)
                PlaybackToolBar {
                    id: playbackToolBar
                    visible: panelsModel.isPlaybackToolBarOpen
                }

                //! parity overlay (the undo/redo toolbar, 2026-11-11): the desktop's top row ends with the Undo and
                //! Redo buttons, aligned right (NotationPage.qml, undoRedoToolBar, DockToolBarAlignment.Right; it
                //! can't be closed); the web's row had neither. On a narrow screen, where the row scrolls, they
                //! come last, after the playback controls.
                Item {
                    visible: !root.narrow
                    height: 1
                    width: Math.max(0, topRow.width - topRowContent.leftPadding - topRowContent.rightPadding
                                    - bar.width - notationToolBar.width - undoRedoToolBar.width - 3 * topRowContent.spacing
                                    - (playbackToolBar.visible ? playbackToolBar.width + topRowContent.spacing : 0))
                }

                UndoRedoToolBar {
                    id: undoRedoToolBar
                }
            }
        }

        WebPanelsModel {
            id: panelsModel
        }

        StackLayout {
            anchors.top: topRow.top
            anchors.topMargin: bar.height + 8
            anchors.bottom: parent.bottom
            anchors.left: parent.left
            anchors.right: parent.right
            currentIndex: bar.currentIndex

            NotationFrame {

            }

            DevFrame {

            }

        }
    }
}
