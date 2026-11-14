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

    //! Tablet layout (2026-11-14, touch only): on a narrow touch screen the top row puts the playback controls right
    //! after Home, Score and Publish (which take their own width, not 300), and Parts and Mixer after them: upright,
    //! Play was scrolled out of sight at the right. A narrow window with a mouse keeps the desktop's order.
    readonly property bool touchRow: narrow && pageBarModel.isOpen

    //! parity overlay (item 2i1, the Home page): the page shown, as the desktop's DockWindow.currentPageUri. The web
    //! shell has no dock module: its pages are the frames of the StackLayout below, the Home page and the score's.
    property string currentPageUri: ""
    readonly property bool isHome: currentPageUri === "musescore://home"
    //! parity overlay (item 2i2): the Publish page
    readonly property bool isPublish: currentPageUri === "musescore://publish"

    PublishPageModel {
        id: publishPageModel
    }

    InteractiveProvider {
        id: interactiveProvider
        topParent: root

        onRequestedDockPage: function(uri, params) {
            //! parity overlay (item 2i1): the page asked for is shown (DockWindow::loadPage), with its parameters
            //! ("musescore://home?section=...")
            root.currentPageUri = uri
            if (root.isHome) {
                homeFrame.setParams(params)
            }
            //! parity overlay (item 2i2): the score's own view mode, which the Publish page's view sets to page view;
            //! the desktop's score page sets it again as it loads (see PublishPageModel::restoreScoreViewMode)
            if (uri.startsWith("musescore://notation")) {
                publishPageModel.restoreScoreViewMode()
            }
            Qt.callLater(interactiveProvider.onPageOpened)
        }
    }

    //! Tablet layout (2026-11-14, touch only): the page's buttons (Open score and its menu) lie over the right end of
    //! the menu bar's row instead of taking a row of their own above the app; the menu bar leaves them that room.
    //! 0 on a desktop, where the page keeps its bar above the app and nothing here changes.
    WebTouchBarModel {
        id: pageBarModel
    }

    AppMenuBar {
        id: appMenuBar
        anchors.top: parent.top
        anchors.left: parent.left
        anchors.right: parent.right
        anchors.rightMargin: pageBarModel.pageBarWidth

        //! parity overlay (item 2f4, touch): on a narrow screen the menu bar scrolls sideways too, as the
        //! toolbars below it (item 2f3), when its titles don't fit (a longer language, or the larger scale of a
        //! touch screen), instead of leaving out its last menus. All its menus are made at once, so that the
        //! keyboard reaches one scrolled out of sight.
        interactive: root.narrow && contentWidth > width
        boundsBehavior: Flickable.StopAtBounds
        clip: root.narrow
        cacheBuffer: 2000
    }

    //! parity overlay (item 7b, touch): where the menu bar has more menus out of sight, a chevron says so and scrolls to them
    WebScrollHints {
        anchors.fill: appMenuBar
        flickable: appMenuBar
        name: "menu bar"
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

            //! parity overlay (item 2i2): only shown, not grabbed: the scroll bar lies over the lower 16 px of the row (its
            //! thickness and padding), and as a control it took the clicks and taps meant for the buttons under it (the
            //! tabs Home, Score and Publish could not be clicked there on a narrow screen). The row is scrolled by
            //! dragging it, as before.
            ScrollBar.horizontal: StyledScrollBar { interactive: false }

            Row {
                id: topRowContent

                leftPadding: 16
                rightPadding: 16
                spacing: 16

                //! parity overlay (item 2i1, the Home page): the desktop's main toolbar ("Home | Score"; MainToolBar.qml),
                //! where the web shell had "Notation | Dev" tabs, in the same place and size, so that the rest of the
                //! row and the frames below stay where they were. On the Home page the row has only this, as on the
                //! desktop, whose other toolbars of the row are the score page's.
                Item {
                    id: bar
                    width: root.touchRow ? mainToolBar.width : 300
                    height: 32

                    MainToolBar {
                        id: mainToolBar
                        currentUri: root.currentPageUri
                    }
                }

                //! NOTE The desktop's notation toolbar (Parts, Mixer), before the playback controls as there
                NotationToolBar {
                    id: notationToolBar
                    visible: !root.isHome && !root.touchRow
                }

                //! NOTE View > Toolbars > Playback controls ("toggle-transport") shows and hides it (WebPanelsState, item 2f1)
                PlaybackToolBar {
                    id: playbackToolBar
                    visible: panelsModel.isPlaybackToolBarOpen && !root.isHome
                }

                //! Tablet layout (touch only): Parts and Mixer, after the playback controls
                NotationToolBar {
                    id: notationToolBarAfterPlayback
                    visible: !root.isHome && root.touchRow
                }

                //! parity overlay (the undo/redo toolbar, 2026-11-11): the desktop's top row ends with the Undo and
                //! Redo buttons, aligned right (NotationPage.qml, undoRedoToolBar, DockToolBarAlignment.Right; it
                //! can't be closed); the web's row had neither. On a narrow screen, where the row scrolls, they
                //! come last, after the playback controls.
                Item {
                    visible: !root.narrow && !root.isHome
                    height: 1
                    width: Math.max(0, topRow.width - topRowContent.leftPadding - topRowContent.rightPadding
                                    - bar.width - notationToolBar.width - undoRedoToolBar.width - 3 * topRowContent.spacing
                                    - (playbackToolBar.visible ? playbackToolBar.width + topRowContent.spacing : 0))
                }

                UndoRedoToolBar {
                    id: undoRedoToolBar
                    visible: !root.isHome
                }
            }
        }

        //! parity overlay (item 7b, touch): where the top row has more out of sight (Mixer, the playback controls,
        //! Undo and Redo on a tablet upright), a chevron says so and scrolls to it
        WebScrollHints {
            anchors.fill: topRow
            flickable: topRow
            name: "top row"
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
            //! parity overlay (item 2i1): the Home page, then the score's page (the web shell's "Dev" tab and frame are
            //! gone: the desktop shows its DevTools page only in its dev mode, and the web is built in release mode);
            //! the Publish page since item 2i2
            currentIndex: root.isHome ? 0 : root.isPublish ? 2 : 1

            HomeFrame {
                id: homeFrame
                window: root
                isCurrent: root.isHome
            }

            NotationFrame {

            }

            PublishFrame {
                isCurrent: root.isPublish
            }

        }
    }
}
