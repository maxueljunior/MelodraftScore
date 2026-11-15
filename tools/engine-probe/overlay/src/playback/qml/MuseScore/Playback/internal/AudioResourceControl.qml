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
import QtQuick.Layouts

import Muse.Ui
import Muse.UiComponents

Item {
    id: root

    property AbstractAudioResourceItem resourceItemModel

    readonly property string title: root.resourceItemModel ? root.resourceItemModel.title : ""
    readonly property bool isActive: root.resourceItemModel ? root.resourceItemModel.isActive : false
    readonly property bool isBlank: root.resourceItemModel ? root.resourceItemModel.isBlank : true

    property bool supportsByPassing: !isBlank
    readonly property bool supportsTitle: !isBlank || !showAdditionalButtons
    readonly property bool supportsMenu: true

    readonly property color separatorColor: ui.theme.borderWidth > 0 ? ui.theme.strokeColor : Utils.colorWithAlpha(ui.theme.fontPrimaryColor, 0.3)

    property bool resourcePickingActive: false

    //! parity overlay (lote E of docs/TABLET.md, the mixer by a finger): on a touch screen the buttons the tag shows
    //! only while the mouse is over the control (Bypass, and the arrow that opens the list of sounds or effects) are
    //! always shown, as the tag shows them while the keyboard's navigation is on it: a finger doesn't hover, so a
    //! tablet could never choose a sound (an added SoundFont) or an effect. And the control is a finger's target high
    //! (webTouchTarget: 44 CSS px, the criterion of item 4a; 30 logical px) instead of 24 (36 CSS px); the side buttons
    //! are as wide as it is high, as in the tag. The context property is set by the web app shell (appshellmodule.cpp):
    //! 0 on a desktop screen, where nothing changes.
    readonly property real webFingerTarget: typeof (webTouchTarget) !== "undefined" ? webTouchTarget : 0

    readonly property bool showAdditionalButtons: webFingerTarget > 0 || rootMouseArea.containsMouse || (navigationPanel ? navigationPanel.highlight : false) || resourcePickingActive

    property NavigationPanel navigationPanel: null
    property int navigationRowStart: 0
    readonly property int navigationRowEnd: navigationRowStart + 2
    property string navigationName: ""
    property string accessibleName: ""

    signal turnedOn()
    signal turnedOff()

    signal titleClicked()

    signal navigateControlIndexChanged(var index)

    height: webFingerTarget > 0 ? Math.max(24, webFingerTarget) : 24
    width: 96

    QtObject {
        id: prv

        // We can't just check the containsMouse property of the mouseAreas of the buttons themselves,
        // because that property will always be false because this MouseArea is (and must be) on top
        readonly property bool isActivityButtonHovered: rootMouseArea.containsMouse && activityLoader.visible && rootMouseArea.mouseX < root.height // activityLoader.visible && activityLoader.contains(rootMouseArea.mapToItem(activityLoader, rootMouseArea.mouseX, rootMouseArea.mouseY))
        readonly property bool isTitleButtonHovered: rootMouseArea.containsMouse && titleLoader.visible && titleLoader.contains(rootMouseArea.mapToItem(titleLoader, rootMouseArea.mouseX, rootMouseArea.mouseY))
        readonly property bool isSelectorButtonHovered: rootMouseArea.containsMouse && selectorLoader.visible && selectorLoader.contains(rootMouseArea.mapToItem(selectorLoader, rootMouseArea.mouseX, rootMouseArea.mouseY))
    }

    RowLayout {
        anchors.fill: parent

        spacing: 0

        Loader {
            id: activityLoader

            Layout.fillHeight: true
            Layout.preferredWidth: root.height
            Layout.alignment: Qt.AlignLeft

            visible: root.supportsByPassing && root.showAdditionalButtons
            active: visible

            sourceComponent: FlatButton {
                id: activityButton

                icon: IconCode.BYPASS

                navigation.panel: root.navigationPanel
                navigation.name: root.navigationName + "ActivityButton"
                navigation.row: root.navigationRowStart + 1
                navigation.accessible.name: root.accessibleName + " " + root.title + " " + qsTrc("playback", "Bypass")
                navigation.onActiveChanged: {
                    if (navigation.active) {
                        root.navigateControlIndexChanged({row: navigation.row, column: navigation.column})
                    }
                }

                backgroundItem: RoundedRectangle {
                    id: activityButtonBackground

                    property real backgroundOpacity: ui.theme.buttonOpacityNormal
                    color: Utils.colorWithAlpha(root.isActive ? ui.theme.accentColor : ui.theme.buttonColor, backgroundOpacity)

                    topLeftRadius: 3
                    topRightRadius: 0
                    bottomLeftRadius: 3
                    bottomRightRadius: 0

                    NavigationFocusBorder {
                        navigationCtrl: activityButton.navigation
                    }

                    states: [
                        State {
                            name: "PRESSED"
                            when: activityButton.mouseArea.pressed

                            PropertyChanges {
                                target: activityButtonBackground
                                backgroundOpacity: ui.theme.buttonOpacityHit
                            }
                        },

                        State {
                            name: "HOVERED"
                            when: !activityButton.mouseArea.pressed && prv.isActivityButtonHovered

                            PropertyChanges {
                                target: activityButtonBackground
                                backgroundOpacity: ui.theme.buttonOpacityHover
                            }
                        }
                    ]

                    SeparatorLine {
                        anchors.right: parent.right
                        orientation: Qt.Vertical
                        color: root.separatorColor
                    }
                }

                onClicked: {
                    if (root.isActive) {
                        root.turnedOff()
                    } else {
                        root.turnedOn()
                    }
                }
            }
        }

        Loader {
            id: titleLoader

            Layout.fillWidth: true
            Layout.fillHeight: true

            visible: root.supportsTitle
            active: visible

            sourceComponent: FlatButton {
                id: titleButton

                anchors.fill: parent

                //! parity overlay (lote E): on a touch screen the title stays as it is without the mouse over it (the
                //! buttons beside it are always shown there; the tag greys the title out while they are)
                enabled: root.showAdditionalButtons && root.webFingerTarget <= 0
                         ? (root.resourceItemModel ? root.resourceItemModel.hasNativeEditorSupport : false)
                         : true

                navigation.panel: root.navigationPanel
                navigation.name: root.navigationName + "TitleButton"
                navigation.row: root.navigationRowStart + 2
                navigation.accessible.name: root.accessibleName + " " + root.title
                navigation.onActiveChanged: {
                    if (navigation.active) {
                        root.navigateControlIndexChanged({row: navigation.row, column: navigation.column})
                    }
                }

                backgroundItem: RoundedRectangle {
                    id: titleButtonBackground

                    property real backgroundOpacity: ui.theme.buttonOpacityNormal
                    color: Utils.colorWithAlpha(root.isActive ? ui.theme.accentColor : ui.theme.buttonColor, backgroundOpacity)

                    topLeftRadius: activityLoader.visible ? 0 : 3
                    topRightRadius: selectorLoader.visible ? 0 : 3
                    bottomLeftRadius: topLeftRadius
                    bottomRightRadius: topRightRadius

                    NavigationFocusBorder {
                        navigationCtrl: titleButton.navigation
                    }

                    states: [
                        State {
                            name: "DISABLED"
                            when: !titleButton.enabled
                        },

                        State {
                            name: "PRESSED"
                            when: titleButton.mouseArea.pressed

                            PropertyChanges {
                                target: titleButtonBackground
                                backgroundOpacity: ui.theme.buttonOpacityHit
                            }
                        },

                        State {
                            name: "HOVERED"
                            when: !titleButton.mouseArea.pressed && prv.isTitleButtonHovered

                            PropertyChanges {
                                target: titleButtonBackground
                                backgroundOpacity: ui.theme.buttonOpacityHover
                            }
                        }
                    ]
                }

                contentItem: StyledTextLabel {
                    width: titleButton.width - 8 // 4px padding on each side
                    height: titleButton.height

                    text: root.title
                }

                onClicked: {
                    //! parity overlay (lote E): on a touch screen a sound or effect with no editor of its own (a SoundFont)
                    //! opens the list a tap on the arrow opens, instead of doing nothing
                    if (root.webFingerTarget > 0 && root.supportsMenu && root.resourceItemModel
                            && !root.resourceItemModel.hasNativeEditorSupport) {
                        root.resourceItemModel.requestAvailableResources()
                        return
                    }

                    root.titleClicked()
                }
            }
        }

        Loader {
            id: selectorLoader

            Layout.fillWidth: !titleLoader.visible
            Layout.fillHeight: true
            Layout.preferredWidth: root.height
            Layout.alignment: Qt.AlignRight

            visible: root.showAdditionalButtons && root.supportsMenu
            active: visible

            sourceComponent: FlatButton {
                id: menuButton

                navigation.panel: root.navigationPanel
                navigation.name: root.navigationName + "MenuButton"
                navigation.row: root.navigationRowStart + 3
                navigation.accessible.name: root.accessibleName + " " + qsTrc("playback", "Menu")
                navigation.onActiveChanged: {
                    if (navigation.active) {
                        root.navigateControlIndexChanged({row: navigation.row, column: navigation.column})
                    }
                }

                contentItem: Item {
                    width: menuButton.width
                    height: menuButton.height

                    StyledIconLabel {
                        anchors.right: parent.right
                        width: titleLoader.visible ? parent.width : parent.height
                        height: parent.height
                        iconCode: IconCode.SMALL_ARROW_DOWN
                    }
                }

                backgroundItem: RoundedRectangle {
                    id: menuButtonBackground

                    property real backgroundOpacity: ui.theme.buttonOpacityNormal
                    color: Utils.colorWithAlpha(root.isActive ? ui.theme.accentColor : ui.theme.buttonColor, backgroundOpacity)

                    topLeftRadius: titleLoader.visible ? 0 : 3
                    bottomLeftRadius: topLeftRadius
                    topRightRadius: 3
                    bottomRightRadius: topRightRadius

                    NavigationFocusBorder {
                        navigationCtrl: menuButton.navigation
                    }

                    states: [
                        State {
                            name: "PRESSED"
                            when: menuButton.mouseArea.pressed || menuLoader.isMenuOpened

                            PropertyChanges {
                                target: menuButtonBackground
                                backgroundOpacity: ui.theme.buttonOpacityHit
                            }
                        },

                        State {
                            name: "HOVERED"
                            when: !menuButton.mouseArea.pressed && prv.isSelectorButtonHovered

                            PropertyChanges {
                                target: menuButtonBackground
                                backgroundOpacity: ui.theme.buttonOpacityHover
                            }
                        }
                    ]

                    SeparatorLine {
                        visible: titleLoader.visible
                        anchors.left: parent.left
                        orientation: Qt.Vertical
                        color: root.separatorColor
                    }
                }

                StyledMenuLoader {
                    id: menuLoader

                    isSearchable: true

                    onHandleMenuItem: function(itemId) {
                        if (root.resourceItemModel) {
                            Qt.callLater(root.resourceItemModel.handleMenuItem, itemId)
                        }
                    }

                    onOpened: {
                        root.resourcePickingActive = true
                    }

                    onClosed: {
                        root.resourcePickingActive = false
                    }
                }

                Connections {
                    target: root.resourceItemModel
                    function onAvailableResourceListResolved(resources) {
                        menuLoader.toggleOpened(resources)
                    }
                }

                onClicked: {
                    if (root.resourceItemModel) {
                        root.resourceItemModel.requestAvailableResources()
                    }
                }
            }
        }
    }

    Rectangle {
        anchors.fill: parent
        color: "transparent"
        border.color: ui.theme.strokeColor
        border.width: root.isBlank ? 1 : ui.theme.borderWidth
        radius: 3
    }

    MouseArea {
        id: rootMouseArea
        anchors.fill: parent

        enabled: parent.enabled
        acceptedButtons: Qt.NoButton
        hoverEnabled: true
    }
}
