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

//! parity overlay (item 2i2 of docs/PARIDADE.md): the Publish page ("musescore://publish") for the web shell, which has
//! no dock module (MUSE_MODULE_DOCKWINDOW is off). The desktop's PublishPage/PublishPage.qml at the tag is a DockPage:
//! the same top row as the score page (the main toolbar, the notation toolbar, the playback controls and Undo/Redo;
//! here Main.qml's row), the publish toolbar under it (Print…, Export…; the two of MuseScore.com and Audio.com wait
//! for the user, see view/publishtoolbarmodel.cpp), the score in a notation view in publish mode (page view, drawn
//! as printed: no selection, no frames, no invisible elements), and the status bar. No panels, no note input bar.
//! The desktop loads a page's central view only while the page is visible (DockPage.qml); so here the page's content
//! is made each time the page is shown, and let go when it is left.

pragma ComponentBehavior: Bound

import QtQuick
import QtQuick.Controls

import Muse.Ui 1.0
import Muse.UiComponents

import MuseScore.NotationScene 1.0
import MuseScore.AppShell 1.0

Item {
    id: root

    //! Whether the page is the current one
    property bool isCurrent: false

    //! parity overlay (item 2f3, touch): a screen narrower than the desktop's smallest window (AppWindow.qml,
    //! minimumWidth 1050): there the toolbar scrolls sideways, as the score page's
    readonly property bool narrow: width > 0 && width < 1050

    Loader {
        anchors.fill: parent

        active: root.isCurrent

        sourceComponent: Item {
            id: page

            //! The desktop's publishToolBarKeyNavSec (PublishPage.qml)
            NavigationSection {
                id: publishToolBarKeyNavSec
                name: "PublishToolBarSection"
                order: 2
                enabled: page.visible
            }

            //! The desktop's publishToolBar, a DockToolBar of the page's toolBars, not floatable (no grip): the toolbar
            //! at its left, in a row of 32 px with the dock separator under it
            Flickable {
                id: toolbars

                anchors.top: parent.top
                anchors.left: parent.left
                anchors.right: parent.right
                height: publishToolBar.height

                contentWidth: root.narrow ? publishToolBar.width : width
                contentHeight: height
                flickableDirection: Flickable.HorizontalFlick
                boundsBehavior: Flickable.StopAtBounds
                interactive: root.narrow && contentWidth > width
                clip: root.narrow

                //! only shown, not grabbed, as the top row's (Main.qml)
                ScrollBar.horizontal: StyledScrollBar { interactive: false }

                PublishToolBar {
                    id: publishToolBar

                    navigationPanel.section: publishToolBarKeyNavSec
                    navigationPanel.order: 1
                }
            }

            //! parity overlay (item 7b, touch): a chevron where the toolbar has more out of sight, as the score page's bars
            WebScrollHints {
                anchors.fill: toolbars
                flickable: toolbars
                name: "publish toolbar"
            }

            Item {
                id: toolbarsSeparator

                anchors.top: toolbars.bottom
                anchors.left: parent.left
                anchors.right: parent.right
                height: 1

                SeparatorLine {}
            }

            //! The desktop's central: NotationView { name: "PublishNotationView"; publishMode: true }
            NotationView {
                id: notationView

                name: "PublishNotationView"
                publishMode: true

                anchors.top: toolbarsSeparator.bottom
                anchors.left: parent.left
                anchors.right: parent.right
                anchors.bottom: statusBar.top
            }

            //! The desktop's publishStatusBar: NotationStatusBar in a DockStatusBar, 28 px at the very bottom, with the
            //! dock separator above it (as NotationFrame.qml draws the score page's)
            Rectangle {
                id: statusBar

                anchors.left: parent.left
                anchors.right: parent.right
                anchors.bottom: parent.bottom
                height: 28 + 1

                color: ui.theme.backgroundPrimaryColor

                SeparatorLine { anchors.top: parent.top }

                //! parity overlay (item 2f3): on a narrow screen it scrolls sideways, as the score page's
                Flickable {
                    id: statusBarFlickable

                    anchors.fill: parent
                    anchors.topMargin: 1

                    contentWidth: root.narrow ? Math.max(width, 640) : width
                    contentHeight: height
                    flickableDirection: Flickable.HorizontalFlick
                    boundsBehavior: Flickable.StopAtBounds
                    interactive: root.narrow && contentWidth > width
                    clip: root.narrow

                    NotationStatusBar {
                        width: statusBarFlickable.contentWidth
                        height: statusBarFlickable.height
                    }
                }

                //! parity overlay (item 7b, touch): as the score page's status bar
                WebScrollHints {
                    anchors.fill: statusBarFlickable
                    flickable: statusBarFlickable
                    name: "publish status bar"
                }
            }
        }
    }
}
