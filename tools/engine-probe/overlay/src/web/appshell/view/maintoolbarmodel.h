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

//! parity overlay (item 2i1, the Home page): the desktop's main toolbar model (src/appshell/qml/MuseScore/AppShell/
//! maintoolbarmodel.h at the tag), for the web shell, which had its own "Notation | Dev" tabs instead. The same items,
//! titles and bold "Score" title while a score is open; the desktop opens a page with api.launcher, here select()
//! opens it with the app's interactive (the same call underneath).

#include <QAbstractListModel>

#include "async/asyncable.h"

#include "modularity/ioc.h"
#include "context/iglobalcontext.h"
#include "project/iprojectfilescontroller.h"
#include "iinteractive.h"

namespace mu::appshell {
class MainToolBarModel : public QAbstractListModel, public muse::Contextable, public muse::async::Asyncable
{
    Q_OBJECT

    Q_PROPERTY(QString currentUri READ currentUri WRITE setCurrentUri NOTIFY currentUriChanged)

    muse::ContextInject<context::IGlobalContext> context = { this };
    muse::ContextInject<project::IProjectFilesController> projectFilesController = { this };
    muse::ContextInject<muse::IInteractive> interactive = { this };

public:
    explicit MainToolBarModel(QObject* parent = nullptr);

    QVariant data(const QModelIndex& index, int role) const override;
    int rowCount(const QModelIndex& parent = QModelIndex()) const override;
    QHash<int, QByteArray> roleNames() const override;

    Q_INVOKABLE void load();
    Q_INVOKABLE void select(const QString& uri);

    QString currentUri() const;
    void setCurrentUri(const QString& uri);

signals:
    void currentUriChanged();

private:
    enum Roles {
        TitleRole = Qt::UserRole + 1,
        UriRole,
        IsTitleBoldRole,
        IsCheckedRole
    };

    void updateNotationPageItem();
    void updateCheckedState();

    QList<QVariantMap> m_items;
    QString m_currentUri;
};
}
