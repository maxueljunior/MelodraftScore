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

//! parity overlay (item 2i2 of docs/PARIDADE.md): the desktop's PublishPage/PublishToolBar.qml at the tag, unchanged,
//! for the web shell (its model, PublishToolBarModel, is the web shell's: view/publishtoolbarmodel.cpp)

import QtQuick

import Muse.UiComponents

import MuseScore.AppShell

StyledToolBarView {
    navigationPanel.name: "PublishToolBar"
    navigationPanel.accessible.name: qsTrc("publish", "Publish toolbar")

    spacing: 8

    model: PublishToolBarModel { }
}
