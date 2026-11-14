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

import MuseScore.Playback
import Muse.UiComponents

RowLayout {
    id: root

    signal started()
    signal finished()

    //! parity overlay (tablet layout, 2026-11-14): whether the loading has shown anything yet, a step or a title. On the
    //! web the loading starts with the app but waits for the first touch or key (item 1e), with an empty bar until
    //! then; the status bar of a touch screen shows it only from its first step (NotationStatusBar.qml)
    readonly property bool hasProgress: model.currentProgress > 0 || model.progressTitle.length > 0

    PlaybackLoadingModel {
        id: model

        onStarted: {
            root.started()
        }

        onFinished: {
            root.finished()
        }
    }

    Component.onCompleted: {
        model.load()
    }

    spacing: 12

    ProgressBar {
        Layout.alignment: Qt.AlignVCenter
        Layout.preferredWidth: 160
        Layout.preferredHeight: 14

        from: 0
        to: model.totalProgress
        value: model.currentProgress
    }

    StyledTextLabel {
        Layout.alignment: Qt.AlignVCenter
        Layout.fillWidth: true

        text: model.progressTitle
        verticalAlignment: Text.AlignVCenter
        horizontalAlignment: Text.AlignLeft
    }
}
