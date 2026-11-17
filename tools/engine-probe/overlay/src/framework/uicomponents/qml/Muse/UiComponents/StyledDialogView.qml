/*
 * SPDX-License-Identifier: GPL-3.0-only
 * MuseScore-CLA-applies
 *
 * MuseScore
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

import Muse.Ui
import Muse.UiComponents

DialogView {
    id: root

    default property alias contentData: contentBody.data

    property alias background: contentBackground

    property alias width: rootContainer.width
    property alias height: rootContainer.height

    property int margins: 0

    property alias navigationSection: navSec

    property bool closeOnEscape : true

    //! parity overlay (item 4a of docs/PARIDADE.md, a tablet upright): the width this dialog wanted when it was
    //! narrowed to fit the page (DialogView::updateGeometry, on the web), or 0. The content is then laid out at
    //! that width, as on a desktop, and a finger moves it sideways inside the dialog (a scroll bar shows it can).
    property int webRequestedWidth: 0
    //! parity overlay (item 4b, an Android tablet on its side): the same for the height. A dialog narrowed in
    //! either direction is laid out at the size it wanted in that direction, and moves that way under a finger.
    property int webRequestedHeight: 0
    readonly property bool webPanned: webRequestedWidth > 0 || webRequestedHeight > 0
    //! lote B of docs/TABLET.md (a touch screen): a dialog that can lay its content out at a narrower size sets
    //! webFitWidth (New score, Add or remove instruments). On a touch screen, when it was narrowed to the page, it is
    //! then laid out at the size it got, not moved sideways (or up and down), and webCompact tells its content to
    //! take its narrow layout. With a mouse, or where the dialog fits, nothing changes.
    property bool webFitWidth: false
    readonly property bool webTouchScreen: typeof (webTouchTarget) !== "undefined" && webTouchTarget > 0
    readonly property bool webCompact: webFitWidth && webTouchScreen && webPanned
    //! lote K of docs/TABLET.md: the width (without the margins) DialogView::updateGeometry gave this dialog on the
    //! web, set before webRequestedWidth, so a dialog whose contentWidth follows its content (the questions) can keep
    //! the width it got once its content is laid out narrower
    property int webGotWidth: 0
    //! lote K: the room left at each side of the page when a dialog is moved into it (DialogView::updateGeometry, on
    //! the web), in logical px; below 0, the tag's 20. The questions set 8 on a touch screen, so one that fits the
    //! page (on an iPad upright) keeps its width instead of being narrowed by the 40 px of room.
    property int webSideRoom: -1
    //! lote K, for the checks: the content moves sideways under a finger (it is wider than the dialog)
    readonly property bool webPanSideways: webPan.visible && webPan.sideways
    //! lote L of docs/TABLET.md: a dialog whose lists can use more room sets this on a touch screen (New score, Add or
    //! remove instruments); where it was narrowed under 600 logical px (a tablet upright, where its columns go one
    //! under the other), DialogView::updateGeometry then gives it the page's height, with the same room around it as
    //! a dialog narrowed to the page. With a mouse, or wider, the height it asks for.
    property bool webFillHeight: false

    contentWidth: 240
    contentHeight: contentBody.childrenRect.height

    onOpened: {
        navSec.requestActive()
        root.navigationActivateRequested()
        accessibilityActiveTimer.start()
    }

    signal navigationActivateRequested()
    signal accessibilityActivateRequested()

    property Timer accessibilityActiveTimer: Timer {
        interval: 500
        repeat: false

        onTriggered: {
            root.accessibilityActivateRequested()
        }
    }

    contentItem: FocusScope {
        id: rootContainer
        width: contentFrame.width + root.margins * 2
        height: contentFrame.height + root.margins * 2

        implicitWidth: contentFrame.implicitWidth + root.margins * 2
        implicitHeight: contentFrame.implicitHeight + root.margins * 2

        //! NOTE: must to be inside QQuickItem to define a window by parent
        NavigationSection {
            id: navSec
            name: root.objectName !== "" ? root.objectName : "StyledDialogView"
            type: NavigationSection.Exclusive
            enabled: root.isOpened
            order: 1

            onActiveChanged: {
                if (navSec.active) {
                    rootContainer.forceActiveFocus()
                }
            }

            onNavigationEvent: function(event) {
                if (event.type === NavigationEvent.Escape && root.closeOnEscape) {
                    root.close()
                }
            }
        }

        StyledRectangularShadow {
            anchors.fill: contentBackground
            visible: root.frameless
            radius: contentBackground.radius
        }

        Rectangle {
            id: contentBackground
            anchors.fill: parent
            color: ui.theme.backgroundPrimaryColor
            radius: root.frameless ? 4 : 0
            border.width: root.frameless ? 1 : 0
            border.color: ui.theme.strokeColor
        }

        //! parity overlay (item 4a): a dialog that fits has contentBody filling the frame, exactly as in the tag (its
        //! children are laid out when created at that size: ButtonBox, for one, places its buttons once, then). When
        //! the dialog was narrowed (webRequestedWidth, set as it opens), contentBody moves into a Flickable that moves
        //! only sideways, at the width the dialog wanted. Item 4b: narrowed in height (webRequestedHeight), it is
        //! laid out at the height the dialog wanted and moves up and down too.
        Item {
            id: contentFrame
            anchors.fill: parent
            anchors.margins: root.margins

            implicitWidth: root.contentWidth
            implicitHeight: root.contentHeight

            Flickable {
                id: webPan
                anchors.fill: parent

                readonly property bool sideways: contentWidth > width
                readonly property bool upAndDown: contentHeight > height

                visible: root.webPanned
                //! item 7a3: the size the content wanted, as on a desktop. webRequestedWidth is the content's own width,
                //! without the margins, which lie outside this Flickable (until 7a3 they were taken off it, and the
                //! content was laid out narrower than on a desktop by twice the margins)
                contentWidth: root.webCompact ? width : Math.max(width, root.webRequestedWidth)
                contentHeight: root.webCompact ? height : Math.max(height, root.webRequestedHeight)
                flickableDirection: sideways && upAndDown ? Flickable.HorizontalAndVerticalFlick
                                                          : (upAndDown ? Flickable.VerticalFlick : Flickable.HorizontalFlick)
                boundsBehavior: Flickable.StopAtBounds
                interactive: visible && (sideways || upAndDown)
                clip: visible

                ScrollBar.horizontal: StyledScrollBar {
                    policy: webPan.visible && webPan.sideways ? ScrollBar.AlwaysOn : ScrollBar.AsNeeded
                }
                ScrollBar.vertical: StyledScrollBar {
                    policy: webPan.visible && webPan.upAndDown ? ScrollBar.AlwaysOn : ScrollBar.AsNeeded
                }
            }

            Item {
                id: contentBody

                readonly property bool panned: root.webPanned

                parent: panned ? webPan.contentItem : contentFrame
                anchors.fill: panned ? undefined : contentFrame
                width: panned ? webPan.contentWidth : undefined
                height: panned ? webPan.contentHeight : undefined

                implicitWidth: root.contentWidth
                implicitHeight: root.contentHeight
            }
        }
    }
}
