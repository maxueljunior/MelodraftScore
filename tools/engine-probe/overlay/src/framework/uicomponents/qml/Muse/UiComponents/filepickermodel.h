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

#pragma once

#include <QObject>
#include <qqmlintegration.h>

#include "modularity/ioc.h"
#include "async/asyncable.h"
#include "iinteractive.h"

namespace muse::uicomponents {
//! parity overlay (item 2e2b2): on the web, a file is picked by the browser's own picker, which answers later, so
//! selectFile() returns nothing there and the picked file comes with fileSelected (FilePicker.qml takes both)
//! Item 2e5b1: the same for a folder (selectDirectory), picked by the browser's folder picker through the page, which
//! reads what the app reads of it; folderKind says which folder of Preferences > Folders it is ("templates", ...).
class FilePickerModel : public QObject, public muse::Contextable, public muse::async::Asyncable
{
    Q_OBJECT
    QML_ELEMENT;

    Q_PROPERTY(QString title READ title WRITE setTitle NOTIFY titleChanged)
    Q_PROPERTY(QString dir READ dir WRITE setDir NOTIFY dirChanged)
    Q_PROPERTY(QStringList filter READ filter WRITE setFilter NOTIFY filterChanged)
    Q_PROPERTY(QString folderKind READ folderKind WRITE setFolderKind NOTIFY folderKindChanged)

    muse::ContextInject<IInteractive> interactive = { this };

public:
    explicit FilePickerModel(QObject* parent = nullptr);

    QString title() const;
    QString dir() const;
    QStringList filter() const;
    QString folderKind() const;

    //! parity overlay (item 2e5b1): the page's answer to selectDirectory on the web ("" when nothing was picked)
    void folderPicked(const QString& path);

    Q_INVOKABLE QString selectFile();
    Q_INVOKABLE QString selectDirectory();
    Q_INVOKABLE QString selectMultipleDirectories(const QString& selectedDirectoriesStr);
    Q_INVOKABLE QString selectAny();

public slots:
    void setTitle(const QString& title);
    void setDir(const QString& dir);
    void setFilter(const QStringList& filter);
    void setFolderKind(const QString& kind);

signals:
    void titleChanged(const QString& title);
    void dirChanged(const QString& dir);
    void filterChanged(const QStringList& filter);
    void folderKindChanged(const QString& kind);
    void fileSelected(const QString& file);

private:
    QString m_title;
    QString m_dir;
    QStringList m_filter;
    QString m_folderKind;
};
}
