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
import QtQuick.Window
import QtQuick.Layouts

import Muse.Ui
import Muse.UiComponents
import MuseScore.AppShell 1.0
import MuseScore.NotationScene
import MuseScore.Playback

//! parity overlay: the desktop's src/appshell/qml/MuseScore/AppShell/NotationPage/NotationStatusBar.qml
//! (v4.7.6), the same since item 2f6, when the web got its workspaces (MUSE_MODULE_WORKSPACE): before, the
//! Workspace button and the "more" button were hidden.
Item {
    id: root

    property bool viewOnly: false

    //! Tablet layout (2026-11-14, touch only): a finger's target in logical px on a touch screen (appshellmodule.cpp),
    //! 0 on a desktop, where nothing below changes
    readonly property bool touchScreen: typeof (webTouchTarget) !== "undefined" && webTouchTarget > 0

    NotationStatusBarModel {
        id: model
    }

    property NavigationSection navigationSection: NavigationSection {
        id: navSec
        name: "NotationStatusBar"
        enabled: root.enabled && root.visible
        order: 8
    }

    NavigationPanel {
        id: navPanel
        name: "NotationStatusBar"
        enabled: root.enabled && root.visible
        order: 0
        direction: NavigationPanel.Horizontal
        section: navSec
    }

    RowLayout {
        id: statusBarRow

        //! TODO: hiding of controls is disabled because there is a bug
        // Determination of the size of the window content works incorrectly
        readonly property int eps: 100
        //property int remainingSpace: Window.window ? Window.window.width - (viewModeControl.width + zoomControl.width + eps) : 0
        //! Tablet layout (2026-11-14, touch only): the desktop's own hiding, which it has turned off, on, with the
        //! bar's width (not the window's): where Workspace and Concert pitch don't fit, they go into the "···" menu
        //! at the end, and the view mode and the zoom stay in sight instead of being scrolled out of it
        property int remainingSpace: root.touchScreen
                                     ? root.width - (viewModeControl.width + zoomControl.width + eps
                                                     + (playbackLoadingInfo.visible ? playbackLoadingInfo.width : 0))
                                     : 999999

        anchors.left: parent.left
        anchors.leftMargin: 12
        anchors.right: parent.right
        anchors.rightMargin: 4

        height: parent.height

        spacing: 4

        PlaybackLoadingInfo {
            id: playbackLoadingInfo
            Layout.fillWidth: false

            enabled: !root.viewOnly

            //! Tablet layout (2026-11-14, touch only): shown once the loading has a step or a title. On the web the sound
            //! waits for the first touch (item 1e), and until then the bar was an empty one taking the room of the
            //! selection's description. A desktop shows it as before: from the start, and until the loading ends.
            property bool running: !root.touchScreen
            visible: root.touchScreen ? running && playbackLoadingInfo.hasProgress === true : running

            onStarted: {
                running = true
            }

            onFinished: {
                running = false
            }
        }

        SeparatorLine { 
            Layout.leftMargin: 2
            Layout.rightMargin: 2
            orientation: Qt.Vertical
            visible: playbackLoadingInfo.visible 
        }

        StyledTextLabel {
            id: accessibiityInfo
            Layout.alignment: Qt.AlignVCenter
            Layout.fillWidth: true

            text: model.accessibilityInfo
            horizontalAlignment: Text.AlignLeft

            //! parity overlay (item 4c): on a narrow screen, while the sound's loading bar is shown, the
            //! layout leaves this text no width, and a text of width 0 is not elided: it was drawn in full,
            //! over Workspace and Concert pitch. Now it is drawn only in the room it has.
            clip: true

            enabled: !root.viewOnly
            visible: !hiddenControlsMenuButton.visible
        }

        OnlineSoundsStatusView {
            id: onlineSoundsStatusView

            Layout.alignment: Qt.AlignVCenter
            Layout.preferredHeight: 28

            enabled: !root.viewOnly

            navigationPanel: navPanel
            navigationOrder: 1
        }

        SeparatorLine { orientation: Qt.Vertical; visible: workspaceControl.visible }

        FlatButton {
            id: workspaceControl
            Layout.alignment: Qt.AlignVCenter
            Layout.preferredHeight: 28

            text: model.currentWorkspaceItem.title
            icon: IconCode.WORKSPACE
            orientation: Qt.Horizontal

            transparent: true
            enabled: !root.viewOnly
            visible: statusBarRow.remainingSpace > width + concertPitchControl.width

            navigation.panel: navPanel
            navigation.order: 2

            onClicked: {
                menuLoader.toggleOpened(model.currentWorkspaceItem.subitems)
            }

            StyledMenuLoader {
                id: menuLoader

                menuAnchorItem: ui.rootItem

                onHandleMenuItem: function(itemId) {
                    Qt.callLater(model.handleWorkspacesMenuItem, itemId)
                }
            }
        }

        SeparatorLine { orientation: Qt.Vertical; visible: concertPitchControl.visible }

        ConcertPitchControl {
            id: concertPitchControl
            Layout.alignment: Qt.AlignVCenter
            Layout.preferredHeight: 28

            text: model.concertPitchItem.title
            icon: model.concertPitchItem.icon
            checked: model.concertPitchItem.checked
            enabled: model.concertPitchItem.enabled && !root.viewOnly
            visible: statusBarRow.remainingSpace > width

            navigation.panel: navPanel
            navigation.order: 3

            onToggleConcertPitchRequested: {
                model.toggleConcertPitch()
            }
        }

        SeparatorLine { orientation: Qt.Vertical }

        ViewModeControl {
            id: viewModeControl
            Layout.alignment: Qt.AlignVCenter
            Layout.preferredHeight: 28

            currentViewMode: model.currentViewMode
            availableViewModeList: model.availableViewModeList

            navigation.panel: navPanel
            navigation.order: 4

            onChangeCurrentViewModeRequested: function(newViewMode) {
                model.setCurrentViewMode(newViewMode)
            }
        }

        ZoomControl {
            id: zoomControl
            Layout.alignment: Qt.AlignVCenter
            Layout.preferredHeight: 28

            enabled: model.zoomEnabled
            currentZoomPercentage: model.currentZoomPercentage
            minZoomPercentage: model.minZoomPercentage()
            maxZoomPercentage: model.maxZoomPercentage()
            availableZoomList: model.availableZoomList

            navigationPanel: navPanel
            navigationOrderMin: 5

            onChangeZoomPercentageRequested: function(newZoomPercentage) {
                model.currentZoomPercentage = newZoomPercentage
            }

            onChangeZoomRequested: function(zoomId) {
                model.setCurrentZoom(zoomId)
            }

            onZoomInRequested: {
                model.zoomIn()
            }

            onZoomOutRequested: {
                model.zoomOut()
            }
        }

        SeparatorLine { orientation: Qt.Vertical; visible: hiddenControlsMenuButton.visible }

        MenuButton {
            id: hiddenControlsMenuButton

            Layout.alignment: Qt.AlignVCenter

            enabled: !root.viewOnly
            visible: !concertPitchControl.visible ||
                     !workspaceControl.visible

            navigation.panel: navPanel
            navigation.order: zoomControl.navigationOrderMax + 1

            menuModel: {
                var result = []

                if (!concertPitchControl.visible) {
                    result.push(model.concertPitchItem)
                }

                if (!workspaceControl.visible) {
                    result.push(model.currentWorkspaceItem)
                }

                return result
            }

            onHandleMenuItem: function(itemId) {
                switch (itemId) {
                case model.concertPitchItem.id:
                    model.handleAction(model.concertPitchItem.code)
                    break
                case model.currentWorkspaceItem.id:
                    model.handleAction(model.currentWorkspaceItem.code)
                    break
                }
            }
        }
    }
}
