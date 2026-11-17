/*
 * SPDX-License-Identifier: GPL-3.0-only
 * MuseScore-Studio-CLA-applies
 *
 * MuseScore Studio
 * Music Composition & Notation
 *
 * Copyright (C) 2022 MuseScore Limited and others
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
import MuseScore.Playback

StyledDialogView {
    id: root

    title: qsTrc("playback", "Playback setup")

    contentWidth: 896
    contentHeight: 424

    //! parity overlay (lote M of docs/TABLET.md, a touch screen): narrowed to the page (every tablet: 896 is wider than
    //! one upright and on its side, and 424 taller than an Android tablet on its side), Playback setup is laid out at
    //! the size it got instead of being moved sideways or up and down under a finger (StyledDialogView.webCompact), as
    //! Parts (lote H): the list of profiles takes the height that is left and scrolls, and the buttons stay below it,
    //! always in sight, sharing the row where two of the tag's 160 don't fit. Where the dialog is narrow (upright,
    //! under 600 logical px), "Settings" goes below the list of profiles instead of beside it. With a mouse, or where
    //! it fits, the tag's dialog.
    webFitWidth: true
    readonly property bool webNarrow: root.webCompact && root.width < 600
    //! the space around the content where the dialog is laid out at the size of the page (the 16 of Parts and Export)
    readonly property int webGap: 16
    //! each column's width beside the other: the tag's 0.45 of the dialog with a mouse; laid out at the size it got, the
    //! halves of what is left between the margins, the two gaps of 24 and the line (0.45 of the width is more than that,
    //! and the row shrinks the columns from it). Narrow, the list alone in the row, at its full width. The columns keep
    //! the default Layout.fillWidth of a nested layout (true), as in the tag: set to false, the row stops shrinking
    //! them and the desktop's dialog moved by 5 px (a first try of this lote).
    readonly property real webColumnWidth: root.webCompact ? Math.max(0, Math.floor((contentColumn.width - 2 * 24 - 1) / 2))
                                                           : root.width * 0.45

    Component.onCompleted: {
        profilesListModel.init()
    }

    SoundProfilesModel {
        id: profilesListModel
    }

    function webRect(item) {
        if (!item || !item.visible || item.width <= 0) {
            return null
        }
        var p = item.mapToGlobal(0, 0)
        return [Math.round(p.x), Math.round(p.y), Math.round(item.width), Math.round(item.height)]
    }

    //! For the checks: what goes past the right edge of the content, as in PartsDialog (lote H)
    function webOverflow(content) {
        var result = { width: Math.round(content.width), count: 0, items: [] }
        function walk(item, depth) {
            var kids = item.children
            for (var i = 0; i < kids.length; i++) {
                var k = kids[i]
                if (!k || !k.visible || k.width <= 0 || k.opacity === 0) {
                    continue
                }
                var type = String(k).split("(")[0]
                var p = k.mapToItem(content, 0, 0)
                if (type.indexOf("QQuickMouseArea") !== 0 && type.indexOf("QQuickShaderEffect") !== 0
                        && (p.x < -8 || p.x + k.width > content.width + 1)) {
                    result.count++
                    if (result.items.length < 12) {
                        var text = (typeof k.text === "string") ? k.text.substring(0, 32) : ""
                        result.items.push(type + (text ? " '" + text + "'" : "") + " " + Math.round(p.x) + "+" + Math.round(k.width))
                    }
                }
                if (depth < 40) {
                    walk(k, depth + 1)
                }
            }
        }
        walk(content, 0)
        return result
    }

    //! For the touch checks: where things are, in the screen's logical px ("playback setup layout:")
    function webLogLayout() {
        var rows = []
        var items = profilesListView.contentItem.children
        for (var i = 0; i < items.length; i++) {
            var row = items[i]
            if (!row.visible || row.title === undefined) {
                continue
            }
            rows.push({ title: row.title, enabled: row.enabled, active: row.isActive, selected: row.isSelected, rect: root.webRect(row) })
        }
        rows.sort(function(a, b) { return a.rect[1] - b.rect[1] })
        var layout = {
            compact: root.webCompact,
            narrow: root.webNarrow,
            panSideways: root.webPanSideways,
            dialog: root.webRect(contentColumn.parent),
            profilesTitle: root.webRect(profilesTitleLabel),
            list: root.webRect(profilesListView),
            listContentHeight: Math.round(profilesListView.contentHeight),
            rows: rows,
            settingsTitle: root.webRect(root.webNarrow ? webSettingsTitleLabel : settingsTitleLabel),
            defaultCheckBox: root.webRect(root.webNarrow ? webDefaultProfileCheckBox : defaultProfileCheckBox),
            activate: root.webRect(webActivateButton),
            ok: root.webRect(webOkButton),
            overflow: root.webOverflow(contentColumn.parent)
        }
        console.info("playback setup layout: " + JSON.stringify(layout))
    }

    //! on a touch screen only
    property Timer webLayoutTimer: Timer {
        interval: 600
        repeat: false

        onTriggered: {
            if (root.webTouchScreen && root.isOpened) {
                root.webLogLayout()
            }
        }
    }

    onWebCompactChanged: root.webLayoutTimer.restart()
    onOpened: root.webLayoutTimer.restart()
    onClosed: {
        if (root.webTouchScreen) {
            console.info("playback setup layout: " + JSON.stringify({ closed: true }))
        }
    }

    Connections {
        target: profilesListModel
        enabled: root.webTouchScreen
        ignoreUnknownSignals: true

        function onCurrentlySelectedProfileChanged() {
            root.webLayoutTimer.restart()
        }
    }

    onNavigationActivateRequested: {
        profilesListView.itemAtIndex(0).navigation.requestActive()
    }

    ColumnLayout {
        id: contentColumn

        anchors.fill: parent
        anchors.margins: root.webCompact ? root.webGap : 24

        RowLayout {
            Layout.fillHeight: true
            Layout.fillWidth: true
            spacing: 24

            ColumnLayout {
                id: profilesColumn

                Layout.fillHeight: true
                Layout.preferredWidth: root.webNarrow ? -1 : root.webColumnWidth

                spacing: 20

                property NavigationPanel navigationPanel: NavigationPanel {
                    name: "ProfilesView"
                    section: root.navigationSection
                    direction: NavigationPanel.Vertical
                    order: 1
                    accessible.name: profilesTitleLabel.text
                }

                StyledTextLabel {
                    id: profilesTitleLabel

                    Layout.fillWidth: true
                    Layout.alignment: Qt.AlignLeft

                    font: ui.theme.bodyBoldFont
                    text: qsTrc("playback", "Profiles")
                    horizontalAlignment: Text.AlignLeft
                }

                StyledListView {
                    id: profilesListView

                    Layout.fillWidth: true
                    Layout.fillHeight: true

                    spacing: 8

                    model: profilesListModel

                    delegate: ListItemBlank {
                        id: profileButton

                        required property string title
                        required property bool isEnabled
                        required property int index

                        height: 52

                        readonly property bool isActive: profilesListModel.activeProfile === title
                        readonly property string activeTitle: isActive ? qsTrc("playback", "Active")
                                                                       : qsTrc("playback", "Inactive")
                        isSelected: profilesListModel.currentlySelectedProfile === title

                        enabled: isEnabled

                        navigation.panel: profilesColumn.navigationPanel
                        navigation.order: index
                        navigation.accessible.name: title + "; " + activeTitle

                        RowLayout {
                            anchors.fill: parent
                            anchors.leftMargin: 2
                            anchors.rightMargin: 2
                            anchors.topMargin: 8
                            anchors.bottomMargin: 8

                            spacing: 12

                            Item {
                                Layout.minimumHeight: 30
                                Layout.minimumWidth: 30

                                StyledIconLabel {
                                    anchors.fill: parent

                                    iconCode: IconCode.TICK_RIGHT_ANGLE
                                    visible: profileButton.isActive
                                }
                            }

                            Column {
                                id: titleColumn

                                Layout.fillWidth: true
                                Layout.alignment: Qt.AlignLeft | Qt.AlignVCenter

                                spacing: 2

                                StyledTextLabel {
                                    Layout.preferredWidth: titleColumn.width

                                    font: ui.theme.tabBoldFont
                                    text: profileButton.title
                                }

                                StyledTextLabel {
                                    Layout.preferredWidth: titleColumn.width

                                    color: ui.theme.fontPrimaryColor
                                    opacity: enabled? 0.7 : 0.7 * ui.theme.itemOpacityDisabled

                                    text: profileButton.activeTitle
                                }
                            }
                        }

                        onClicked: {
                            profilesListModel.currentlySelectedProfile = title
                        }
                    }
                }
            }

            SeparatorLine {
                Layout.fillHeight: true

                //! lote M: narrow, the settings go below the list (webSettingsColumn)
                visible: !root.webNarrow
                orientation: Qt.Vertical
            }

            ColumnLayout {
                id: settingsColumn

                Layout.fillHeight: true
                Layout.preferredWidth: root.webColumnWidth
                Layout.alignment: Qt.AlignTop

                visible: !root.webNarrow

                spacing: 20

                property NavigationPanel navigationPanel: NavigationPanel {
                    name: "SettingsView"
                    section: root.navigationSection
                    direction: NavigationPanel.Vertical
                    order: 2
                    enabled: settingsColumn.visible
                    accessible.name: profilesTitleLabel.text
                }

                StyledTextLabel {
                    id: settingsTitleLabel

                    Layout.fillWidth: true

                    font: ui.theme.bodyBoldFont
                    text: qsTrc("playback", "Settings")
                    horizontalAlignment: Text.AlignLeft
                }

                CheckBox {
                    id: defaultProfileCheckBox

                    checked: profilesListModel.currentlySelectedProfile == profilesListModel.defaultProjectsProfile
                    text: qsTrc("playback", "Set as default for new scores")

                    navigation.panel: settingsColumn.navigationPanel
                    navigation.order: 1

                    onClicked: {
                        if (defaultProfileCheckBox.checked) {
                            profilesListModel.defaultProjectsProfile = ""
                        } else {
                            profilesListModel.defaultProjectsProfile = profilesListModel.currentlySelectedProfile
                        }
                    }
                }
            }
        }

        //! lote M (a touch screen, the dialog narrow): the same settings below the list of profiles, after a line across,
        //! instead of beside it; the tag's column, beside the list, is hidden then
        SeparatorLine {
            Layout.topMargin: 15
            visible: root.webNarrow
            orientation: Qt.Horizontal
        }

        ColumnLayout {
            id: webSettingsColumn

            Layout.fillWidth: true
            Layout.topMargin: 15

            visible: root.webNarrow

            spacing: 20

            property NavigationPanel navigationPanel: NavigationPanel {
                name: "SettingsViewBelow"
                section: root.navigationSection
                direction: NavigationPanel.Vertical
                order: 2
                enabled: webSettingsColumn.visible
                accessible.name: profilesTitleLabel.text
            }

            StyledTextLabel {
                id: webSettingsTitleLabel

                Layout.fillWidth: true

                font: ui.theme.bodyBoldFont
                text: settingsTitleLabel.text
                horizontalAlignment: Text.AlignLeft
            }

            CheckBox {
                id: webDefaultProfileCheckBox

                checked: defaultProfileCheckBox.checked
                text: defaultProfileCheckBox.text

                navigation.panel: webSettingsColumn.navigationPanel
                navigation.order: 1

                onClicked: {
                    if (webDefaultProfileCheckBox.checked) {
                        profilesListModel.defaultProjectsProfile = ""
                    } else {
                        profilesListModel.defaultProjectsProfile = profilesListModel.currentlySelectedProfile
                    }
                }
            }
        }

        Row {
            id: buttons

            Layout.alignment: Qt.AlignRight | Qt.AlignBottom

            spacing: 12

            property NavigationPanel navigationPanel: NavigationPanel {
                name: "ButtonsPanel"
                section: root.navigationSection
                direction: NavigationPanel.Vertical
                order: 3
            }

            //! lote M: laid out at the size it got, two of the tag's 160 share the row where they don't fit
            readonly property int webButtonWidth: root.webCompact ? Math.min(160, Math.floor((contentColumn.width - buttons.spacing) / 2)) : 160

            FlatButton {
                id: webActivateButton

                height: 30
                width: buttons.webButtonWidth

                accentButton: true
                visible: profilesListModel.currentlySelectedProfile != profilesListModel.activeProfile
                text: qsTrc("playback", "Activate this profile")

                navigation.panel: buttons.navigationPanel
                navigation.order: 1

                onClicked: {
                    profilesListModel.activeProfile = profilesListModel.currentlySelectedProfile
                }
            }

            FlatButton {
                id: webOkButton

                height: 30
                width: buttons.webButtonWidth

                text: qsTrc("global", "OK")

                navigation.panel: buttons.navigationPanel
                navigation.order: 2

                onClicked: {
                    root.hide()
                }
            }
        }
    }
}
