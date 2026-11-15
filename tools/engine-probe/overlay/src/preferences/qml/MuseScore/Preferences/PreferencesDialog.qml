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
import QtQuick.Layouts

import Muse.Ui
import Muse.UiComponents
import MuseScore.Preferences

import "internal"

StyledDialogView {
    id: root

    title: qsTrc("preferences", "Preferences")

    contentWidth: 880
    contentHeight: 640
    resizable: true

    property string currentPageId: ""
    property var params: null

    //! parity overlay (lote C of docs/TABLET.md, a touch screen): narrowed to the page (every tablet; the dialog asks
    //! for 880 × 640), Preferences is laid out at the size it got instead of being moved sideways under a finger
    //! (StyledDialogView.webCompact). Where the dialog is narrow (upright, under 600 logical px) it is a tablet's
    //! settings: the list of pages takes the whole dialog, a tap opens a page, and the page has a bar with a back
    //! arrow and its name above it. Wider (on its side) the list stays at the left, 180 wide. The pages keep 16 at
    //! their sides, and where a page is narrower than its two columns they share its width (BaseSection). Reset,
    //! OK and Cancel stay in sight in a row that fits (PreferencesButtonsPanel). With a mouse, the tag's dialog.
    webFitWidth: true
    readonly property bool webNarrow: root.webCompact && root.width < 600
    //! Upright: a page is open (else the list). Opened on a given page (currentPageId), it starts on that page.
    property bool webPageOpen: root.currentPageId !== ""
    readonly property bool webShowList: !root.webNarrow || !root.webPageOpen
    readonly property bool webShowPage: !root.webNarrow || root.webPageOpen
    property string webPageTitle: ""

    function webTitleOf(pageId) {
        var n = preferencesModel.rowCount()
        for (var r = 0; r < n; r++) {
            var idx = preferencesModel.index(r, 0)
            var item = preferencesModel.data(idx, Qt.UserRole + 1)
            if (item && item.id === pageId) {
                return item.title
            }
            var m = preferencesModel.rowCount(idx)
            for (var c = 0; c < m; c++) {
                var child = preferencesModel.data(preferencesModel.index(c, 0, idx), Qt.UserRole + 1)
                if (child && child.id === pageId) {
                    return child.title
                }
            }
        }
        return ""
    }

    //! For the touch checks (keys/tablet-check.mjs and lote C's): where things are, in the screen's logical px, and
    //! what of the open page goes past its right edge, logged as "preferences layout: {...}" when the narrow layout
    //! is set, when a page opens and when the list comes back
    function webRect(item) {
        if (!item || !item.visible || item.width <= 0) {
            return null
        }
        var p = item.mapToGlobal(0, 0)
        return [Math.round(p.x), Math.round(p.y), Math.round(item.width), Math.round(item.height)]
    }

    function webOverflow(page) {
        var result = { width: 0, count: 0, items: [] }
        if (!page || !page.webContentItem) {
            return result
        }
        var content = page.webContentItem
        result.width = Math.round(content.width)
        function walk(item, depth) {
            var kids = item.children
            for (var i = 0; i < kids.length; i++) {
                var k = kids[i]
                if (!k || !k.visible || k.width <= 0 || k.opacity === 0) {
                    continue
                }
                //! what reacts to a finger or draws a shadow may lie a few px outside what it belongs to; a section's
                //! arrow hangs 5 px into the page's margin, as on a desktop
                var type = String(k).split("(")[0]
                var p = k.mapToItem(content, 0, 0)
                if (type.indexOf("QQuickMouseArea") !== 0 && type.indexOf("QQuickShaderEffect") !== 0
                        && (p.x < -8 || p.x + k.width > content.width + 1)) {
                    result.count++
                    if (result.items.length < 12) {
                        var name = String(k).split("(")[0]
                        var text = (typeof k.text === "string") ? k.text.substring(0, 32) : (typeof k.title === "string" ? k.title.substring(0, 32) : "")
                        result.items.push(name + (text ? " \"" + text + "\"" : "") + " " + Math.round(p.x) + "+" + Math.round(k.width))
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

    function webLogLayout() {
        if (!root.webCompact) {
            return
        }
        var page = root.prv.pagesObjects[preferencesModel.currentPageId]
        var layout = {
            narrow: root.webNarrow,
            pageOpen: root.webShowPage,
            listShown: root.webShowList,
            pageId: preferencesModel.currentPageId,
            dialog: root.webRect(webLayoutRoot),
            menu: root.webRect(menu),
            rows: menu.visible ? menu.webRows() : null,
            header: root.webRect(webPageHeader),
            back: root.webRect(webBackButton),
            page: root.webShowPage ? root.webRect(page) : null,
            overflow: root.webShowPage ? root.webOverflow(page) : null
        }
        var buttons = buttonsPanel.webRects(root.webRect)
        layout.reset = buttons.reset
        layout.ok = buttons.ok
        layout.cancel = buttons.cancel
        console.info("preferences layout: " + JSON.stringify(layout))
    }

    onWebCompactChanged: {
        if (root.webCompact) {
            root.webLayoutTimer.restart()
        }
    }

    onWebShowPageChanged: {
        if (root.webCompact) {
            root.webLayoutTimer.restart()
        }
    }

    property Timer webLayoutTimer: Timer {
        interval: 600
        repeat: false

        onTriggered: {
            root.webLogLayout()
        }
    }

    property QtObject prv: QtObject {
        property var pagesObjects: (new Map())

        function resolveStackCurrentIndex() {
            var keys = Object.keys(root.prv.pagesObjects)
            return keys.indexOf(preferencesModel.currentPageId)
        }

        function updateStackCurrentIndex() {
            stack.currentIndex = resolveStackCurrentIndex()
        }
    }

    Component.onCompleted: {
        preferencesModel.load(root.currentPageId)

        initPagesObjects()

        prv.updateStackCurrentIndex()

        root.webPageTitle = root.webTitleOf(preferencesModel.currentPageId)
    }

    function initPagesObjects() {
        var pages = preferencesModel.availablePages()
        for (var i in pages) {
            var pageInfo = pages[i]

            if (!Boolean(pageInfo.path)) {
                continue
            }

            var pageComponent = Qt.createComponent("../" + pageInfo.path)
            if (pageComponent.status === Component.Error) {
                console.error("Failed to load preferences page component:", pageComponent.errorString())
                continue
            }

            var properties = {
                navigationSection: root.navigationSection,
                navigationOrderStart: (i + 1) * 100
            }

            if (root.currentPageId === pageInfo.id) {
                var params = root.params
                for (var key in params) {
                    var value = params[key]
                    properties[key] = value
                }
            }

            var obj = pageComponent.createObject(stack, properties)

            if (!Boolean(obj)) {
                continue
            }

            obj.hideRequested.connect(function() {
                root.hide()
            })

            root.prv.pagesObjects[pageInfo.id] = obj

            obj.webCompact = Qt.binding(function() { return root.webCompact })
        }
    }

    PreferencesModel {
        id: preferencesModel

        onCurrentPageIdChanged: function(currentPageId) {
            prv.updateStackCurrentIndex()

            root.webPageTitle = root.webTitleOf(currentPageId)
            if (root.webCompact) {
                root.webLayoutTimer.restart()
            }
        }

        onUserAgreesToResetPreferences: {
            var pages = preferencesModel.availablePages()

            for (var i in pages) {
                var page = pages[i]
                var obj = root.prv.pagesObjects[page.id]
                obj.reset()
            }

            Qt.callLater(preferencesModel.resetFactorySettings)
        }
    }

    ColumnLayout {
        id: webLayoutRoot

        anchors.fill: parent

        spacing: 0

        //! lote C: upright on a touch screen, the open page's bar: a back arrow to the list, and the page's name
        Item {
            id: webPageHeader

            visible: root.webNarrow && root.webPageOpen
            Layout.fillWidth: true
            Layout.preferredHeight: 48

            NavigationPanel {
                id: webHeaderNavPanel
                name: "PreferencesPageHeader"
                section: root.navigationSection
                order: 0
                enabled: webPageHeader.visible
                direction: NavigationPanel.Horizontal
            }

            FlatButton {
                id: webBackButton

                anchors.left: parent.left
                anchors.leftMargin: 8
                anchors.verticalCenter: parent.verticalCenter

                icon: IconCode.ARROW_LEFT
                transparent: true
                toolTipTitle: qsTrc("global", "Back")

                navigation.name: "PreferencesBackButton"
                navigation.panel: webHeaderNavPanel
                navigation.column: 0
                navigation.accessible.name: qsTrc("global", "Back")

                onClicked: {
                    root.webPageOpen = false
                }
            }

            StyledTextLabel {
                anchors.left: webBackButton.right
                anchors.leftMargin: 8
                anchors.right: parent.right
                anchors.rightMargin: 16
                anchors.verticalCenter: parent.verticalCenter

                text: root.webPageTitle
                font: ui.theme.largeBodyBoldFont
                horizontalAlignment: Text.AlignLeft
            }
        }

        SeparatorLine {
            visible: webPageHeader.visible
        }

        RowLayout {
            Layout.fillWidth: true
            Layout.fillHeight: true

            spacing: 0

            PreferencesMenu {
                id: menu

                visible: root.webShowList
                Layout.fillHeight: true
                Layout.fillWidth: root.webNarrow
                Layout.preferredWidth: root.webNarrow ? -1 : (root.webCompact ? 180 : 220)

                navigation.section: root.navigationSection
                navigation.order: 1

                model: preferencesModel

                webDrill: root.webNarrow
                onWebPageTapped: {
                    if (root.webNarrow) {
                        root.webPageOpen = true
                    }
                    if (root.webCompact) {
                        root.webLayoutTimer.restart()
                    }
                }
            }

            SeparatorLine {
                visible: !root.webNarrow
                orientation: Qt.Vertical
            }

            StackLayout {
                id: stack

                visible: root.webShowPage
            }
        }

        SeparatorLine { }

        PreferencesButtonsPanel {
            id: buttonsPanel

            Layout.fillWidth: true
            Layout.preferredHeight: root.webCompact ? buttonsPanel.webPreferredHeight : 70

            webCompact: root.webCompact

            navigation.section: root.navigationSection
            navigation.order: 100000

            onRevertFactorySettingsRequested: {
                preferencesModel.askForConfirmationOfPreferencesReset()
            }

            onRejectRequested: {
                preferencesModel.cancel()
                root.reject()
            }

            onApplyRequested: {
                preferencesModel.apply()

                var ok = true
                var pages = preferencesModel.availablePages()

                for (var i in pages) {
                    var page = pages[i]
                    var obj = root.prv.pagesObjects[page.id]
                    ok &= obj.apply()
                }

                if (ok) {
                    root.hide()
                }
            }
        }
    }
}
