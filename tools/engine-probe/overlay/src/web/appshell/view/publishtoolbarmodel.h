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
#pragma once

//! parity overlay (item 2i2 of docs/PARIDADE.md, the Publish page): the desktop's publish toolbar model
//! (src/appshell/qml/MuseScore/AppShell/PublishPage/publishtoolbarmodel.h at the tag), for the web shell, registered
//! with qmlRegisterType (the web shell has no QML module of its own for QML_ELEMENT). See the .cpp for what differs.
//! PublishPageModel: what the desktop does by making the score page's notation view anew on each visit.

#include <QObject>

#include "uicomponents/qml/Muse/UiComponents/abstracttoolbarmodel.h"

#include "modularity/ioc.h"
#include "context/iglobalcontext.h"

namespace mu::appshell {
class PublishToolBarModel : public muse::uicomponents::AbstractToolBarModel
{
    Q_OBJECT

public:
    Q_INVOKABLE void load() override;
};

class PublishPageModel : public QObject, public muse::Contextable
{
    Q_OBJECT

    muse::ContextInject<context::IGlobalContext> globalContext = { this };

public:
    explicit PublishPageModel(QObject* parent = nullptr);

    //! The Publish page's notation view lays the score out in page view (AbstractNotationPaintView::onLoadNotation,
    //! publishMode). On the desktop, the score page's notation view is made anew each time that page loads (its
    //! DockPage loads its central only while visible), and its onLoadNotation sets the score's own view mode again.
    //! The web keeps the score page's view, so the page calls this each time it shows the score page.
    Q_INVOKABLE void restoreScoreViewMode();
};
}
