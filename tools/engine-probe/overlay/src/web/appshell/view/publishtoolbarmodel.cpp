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

//! parity overlay (item 2i2): the desktop's publishtoolbarmodel.cpp at the tag. Different: "Publish to MuseScore.com…"
//! (file-publish) and "Share on Audio.com…" (file-share-audio) are left out for now: they need a MuseScore.com or an
//! Audio.com account and their upload (the cloud module, off on the web; the exception "Muse Hub, conta e publicação
//! online" of docs/PARIDADE.md, waiting for the user, as File > Save to cloud and Publish online, item 2h).

#include "publishtoolbarmodel.h"

#include "uicomponents/qml/Muse/UiComponents/toolbaritem.h"

#include "notation/inotation.h"

using namespace mu::appshell;
using namespace muse::uicomponents;
using namespace muse::actions;

void PublishToolBarModel::load()
{
    AbstractToolBarModel::load();

    ToolBarItemList items;
    const auto addItem = [this, &items](const muse::actions::ActionCode& code, const muse::TranslatableString& description = {}) {
        auto* item = makeItem(code);
        item->setShowTitle(true);

        if (!description.isEmpty()) {
            item->setDescription(description);
        }

        items << item;
    };

    addItem("print");
    // parity overlay (item 2i2): not on the web yet (see above)
    // addItem("file-publish", muse::TranslatableString("project/save", "Share this score and its audio on MuseScore.com"));
    // addItem("file-share-audio", muse::TranslatableString("project/save", "Share the audio from this score on Audio.com"));
    addItem("file-export");

    setItems(items);
}

PublishPageModel::PublishPageModel(QObject* parent)
    : QObject(parent), muse::Contextable(muse::iocCtxForQmlObject(this))
{
}

void PublishPageModel::restoreScoreViewMode()
{
    mu::notation::INotationPtr notation = globalContext()->currentNotation();
    if (!notation) {
        return;
    }

    notation->painting()->setViewMode(notation->viewState()->viewMode());
}
