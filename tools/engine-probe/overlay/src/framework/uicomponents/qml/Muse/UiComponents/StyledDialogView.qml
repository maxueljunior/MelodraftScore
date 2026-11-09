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
        //! only sideways, at the width the dialog wanted.
        Item {
            id: contentFrame
            anchors.fill: parent
            anchors.margins: root.margins

            implicitWidth: root.contentWidth
            implicitHeight: root.contentHeight

            Flickable {
                id: webPan
                anchors.fill: parent

                visible: root.webRequestedWidth > 0
                contentWidth: Math.max(width, root.webRequestedWidth - root.margins * 2)
                contentHeight: height
                flickableDirection: Flickable.HorizontalFlick
                boundsBehavior: Flickable.StopAtBounds
                interactive: visible && contentWidth > width
                clip: visible

                ScrollBar.horizontal: StyledScrollBar {
                    policy: webPan.interactive ? ScrollBar.AlwaysOn : ScrollBar.AsNeeded
                }
            }

            Item {
                id: contentBody

                readonly property bool panned: root.webRequestedWidth > 0

                parent: panned ? webPan.contentItem : contentFrame
                anchors.fill: panned ? undefined : contentFrame
                width: panned ? webPan.contentWidth : undefined
                height: panned ? webPan.height : undefined

                implicitWidth: root.contentWidth
                implicitHeight: root.contentHeight
            }
        }
    }
}
