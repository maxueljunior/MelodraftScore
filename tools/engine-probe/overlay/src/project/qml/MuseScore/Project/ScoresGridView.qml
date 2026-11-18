/*
 * SPDX-License-Identifier: GPL-3.0-only
 * MuseScore-Studio-CLA-applies
 *
 * MuseScore Studio
 * Music Composition & Notation
 *
 * Copyright (C) 2023 MuseScore Limited and others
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
import MuseScore.Project

import "internal/ScoresPage"

Item {
    id: root

    property AbstractScoresModel model
    property string searchText

    property bool isNoResultsMessageAllowed: true
    property bool allowRemoveFromRecentFiles: false

    property color backgroundColor: ui.theme.backgroundSecondaryColor
    property real sideMargin: 46

    property alias view: view

    property alias navigation: navPanel

    signal createNewScoreRequested()
    signal openScoreRequested(var scorePath, var displayName)
    signal revealInFileBrowserRequested(var scorePath)
    signal viewOnlineRequested(var scoreId)
    signal removeFromRecentFilesRequested(var scorePath)
    signal deleteScoreRequested(var scoreId, var scoreName)
    signal retryRequested()
    signal cancelConversionRequested(int convertType, int convertId)
    signal cancelUploadRequested(int uploadId)

    clip: true

    //! lote O, for the touch checks (ScoresPage.webLogLayout): the first tile, its thumbnail and its name, in the
    //! screen's logical px, and the part of the grid a tile is seen in (between its fades)
    function webFirstTile() {
        var cell = view.itemAtIndex(0)
        var item = cell ? cell.children[0] : null
        if (!item || !item.webRects) {
            return null
        }
        var rects = item.webRects()
        var p = root.mapToGlobal(0, topGradient.height)
        rects.seen = [Math.round(p.x), Math.round(p.y), Math.round(root.width), Math.round(view.webRoom)]
        rects.contentY = Math.round(view.contentY)
        return rects
    }

    SortFilterProxyModel {
        id: searchFilterModel
        sourceModel: root.model

        alwaysIncludeIndices: root.model.nonScoreItemIndices

        filters: [
            FilterValue {
                roleName: "name"
                roleValue: root.searchText
                compareType: CompareType.Contains
            }
        ]
    }

    SortFilterProxyModel {
        id: itemTypeFilterModel
        sourceModel: searchFilterModel

        filters: [
            FilterValue {
                roleName: "isNoResultsFound"
                roleValue: true
                compareType: CompareType.NotEqual
                enabled: !Boolean(root.searchText) || searchFilterModel.rowCount > root.model.nonScoreItemIndices.length
                async: true
            }
        ]
    }

    NavigationPanel {
        id: navPanel
        name: "ScoresGridView"
        direction: NavigationPanel.Both
        accessible.name: qsTrc("project", "Scores grid")
    }

    GradientRectangle {
        id: topGradient

        anchors.left: parent.left
        anchors.right: parent.right
        anchors.top: parent.top

        startColor: root.backgroundColor
        endColor: "transparent"
    }

    StyledGridView {
        id: view

        anchors.fill: parent
        anchors.topMargin: -spacingBetweenRows / 2
        anchors.leftMargin: root.sideMargin - spacingBetweenColumns / 2
        anchors.rightMargin: root.sideMargin - spacingBetweenColumns / 2
        anchors.bottomMargin: -spacingBetweenRows / 2

        topMargin: topGradient.height
        bottomMargin: bottomGradient.height

        readonly property int columns: Math.max(0, Math.floor(width / cellWidth))
        readonly property int rows: Math.max(0, Math.ceil(height / cellHeight))

        readonly property real spacingBetweenColumns: 60
        readonly property real spacingBetweenRows: 40

        //! parity overlay (lote O of docs/TABLET.md, a touch screen): where the grid is lower than a whole tile
        //! between its fades (the Home page on a tablet on its side, ScoresPage.qml), the tiles are as high as the grid
        //! has room for (not under 150), their thumbnail keeping the tag's proportions (172 × 224) and the name and
        //! date below it the tag's 70 px. With a mouse, or where a tile fits, the tag's 172 × 294.
        readonly property bool webTouchScreen: typeof (webTouchTarget) !== "undefined" && webTouchTarget > 0
        readonly property real webRoom: root.height - topGradient.height - bottomGradient.height
        readonly property real thumbnailHeight: view.webTouchScreen && root.height > 0 && view.webRoom < 294
                                                ? Math.max(80, Math.floor(view.webRoom) - 70) : 224
        readonly property real thumbnailWidth: thumbnailHeight === 224 ? 172 : Math.round(172 * thumbnailHeight / 224)

        readonly property real actualCellWidth: view.thumbnailWidth //! lote O: 172 at the tag
        readonly property real actualCellHeight: view.thumbnailHeight + 70 //! lote O: 294 at the tag

        cellWidth: actualCellWidth + spacingBetweenColumns
        cellHeight: actualCellHeight + spacingBetweenRows

        flickableDirection: Flickable.VerticalFlick

        ScrollBar.vertical: StyledScrollBar {
            parent: root

            anchors.top: parent.top
            anchors.bottom: parent.bottom
            anchors.right: parent.right

            visible: view.contentHeight > view.height
            z: 2
        }

        model: itemTypeFilterModel

        delegate: Item {
            width: view.cellWidth
            height: view.cellHeight

            Connections {
                target: view

                function onContentYChanged() {
                    item.closeMenu()
                }
            }

            ScoreGridItem {
                id: item

                anchors.centerIn: parent

                width: view.actualCellWidth
                height: view.actualCellHeight
                thumbnailWidth: view.thumbnailWidth //! lote O
                thumbnailHeight: view.thumbnailHeight //! lote O

                navigation.panel: navPanel
                navigation.row: view.columns === 0 ? 0 : Math.floor(model.index / view.columns)
                navigation.column: (model.index - (navigation.row * view.columns)) * 4 // * 4 because of controls inside ScoreItem
                navigation.onActiveChanged: {
                    if (navigation.active) {
                        view.positionViewAtIndex(index, GridView.Contain)
                    }
                }

                name: score.name
                path: score.path ?? ""
                suffix: score.suffix ?? ""
                thumbnailUrl: score.thumbnailUrl ?? ""
                isCreateNew: score.isCreateNew
                isNoResultsFound: score.isNoResultsFound
                processingStatus: score.processingStatus
                convertType: score.convertType ?? 0
                convertId: score.convertId ?? 0
                uploadId: score.uploadId
                isCloud: score.isCloud
                cloudScoreId: score.scoreId ?? 0
                timeSinceModified: score.timeSinceModified ?? ""
                showRemoveFromRecentFiles: root.allowRemoveFromRecentFiles

                onClicked: {
                    if (item.isCreateNew) {
                        root.createNewScoreRequested()
                    } else if (!item.isNoResultsFound && !item.isProcessing) {
                        root.openScoreRequested(score.path, score.name)
                    }
                }

                onRevealInFileBrowserRequested: function(scorePath) {
                    root.revealInFileBrowserRequested(scorePath)
                }

                onViewOnlineRequested: function(scoreId) {
                    root.viewOnlineRequested(scoreId)
                }

                onRemoveFromRecentFilesRequested: function(scorePath) {
                    root.removeFromRecentFilesRequested(scorePath)
                }

                onDeleteScoreRequested: function(scoreId, scoreName) {
                    root.deleteScoreRequested(scoreId, scoreName)
                }

                onRetryRequested: root.retryRequested()

                onCancelUploadRequested: function(uploadId) {
                    root.cancelUploadRequested(uploadId)
                }

                onCancelConversionRequested: function(convertType, convertId) {
                    root.cancelConversionRequested(convertType, convertId)
                }
            }
        }
    }

    GradientRectangle {
        id: bottomGradient
        anchors.left: parent.left
        anchors.right: parent.right
        anchors.bottom: parent.bottom

        startColor: "transparent"
        endColor: root.backgroundColor
    }

    Item {
        id: noResultsMessage
        anchors.fill: parent

        visible: Boolean(root.searchText) && view.count === 0 && root.isNoResultsMessageAllowed

        Message {
            anchors.top: parent.top
            anchors.topMargin: Math.max(parent.height / 3 - height / 2, 0)
            anchors.left: parent.left
            anchors.leftMargin: root.sideMargin
            anchors.right: parent.right
            anchors.rightMargin: root.sideMargin

            title: qsTrc("global", "No results found")
        }
    }
}
