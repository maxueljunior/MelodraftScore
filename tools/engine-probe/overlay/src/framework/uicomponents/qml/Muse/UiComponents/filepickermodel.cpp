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

#include "filepickermodel.h"

#ifdef Q_OS_WASM
#include <map>

#include <QPointer>

#include <emscripten.h>
#include <emscripten/val.h>

#include "log.h"
#endif

using namespace muse::uicomponents;

#ifdef Q_OS_WASM
//! parity overlay (item 2e5b1 of docs/PARIDADE.md): a folder of Preferences > Folders, picked on the web.
//!
//! The desktop's folder button opens the system's folder dialog (IInteractive::selectDirectory, which answers at once)
//! and the app then reads the folder from the disk, by its path, whenever it needs it. A page gets a folder of the
//! computer only from the browser's folder picker (showDirectoryPicker, Chrome and Edge on a computer), which answers
//! later, and never learns its path. So the page (Module.pickFolderForApp, distr/computerfolders.js) asks with that
//! picker, reads what the app reads of the folder into Emscripten's file system under a path of its own
//! (/computer/<kind>/<the folder's name>, which MemFileSystem reads there), keeps the folder's handle to read it again
//! at the next visits, and gives the path here (_parityFolderPicked), which FilePicker.qml takes as the desktop takes
//! this function's result. "" when nothing was picked (Cancel, a folder the page doesn't read, another browser).
namespace {
std::map<int, QPointer<FilePickerModel> >& pendingFolderPicks()
{
    static std::map<int, QPointer<FilePickerModel> > pending;
    return pending;
}

int s_lastFolderPick = 0;
}

extern "C" EMSCRIPTEN_KEEPALIVE void parityFolderPicked(int requestId, const char* path)
{
    auto& pending = pendingFolderPicks();
    auto it = pending.find(requestId);
    if (it == pending.end()) {
        return;
    }
    QPointer<FilePickerModel> model = it->second;
    pending.erase(it);

    const QString picked = QString::fromUtf8(path ? path : "");
    LOGI() << "[folders] the page picked: " << (picked.isEmpty() ? QString("nothing") : picked);
    if (model) {
        model->folderPicked(picked);
    }
}
#endif

FilePickerModel::FilePickerModel(QObject* parent)
    : QObject(parent), muse::Contextable(muse::iocCtxForQmlObject(this))
{
}

QString FilePickerModel::folderKind() const
{
    return m_folderKind;
}

void FilePickerModel::setFolderKind(const QString& kind)
{
    if (kind == m_folderKind) {
        return;
    }

    m_folderKind = kind;
    emit folderKindChanged(kind);
}

void FilePickerModel::folderPicked(const QString& path)
{
    if (path.isEmpty()) {
        return;
    }
    m_dir = path;
    emit fileSelected(path);
}

QString FilePickerModel::title() const
{
    return m_title;
}

QString FilePickerModel::dir() const
{
    return m_dir;
}

QStringList FilePickerModel::filter() const
{
    return m_filter;
}

QString FilePickerModel::selectFile()
{
    std::vector<std::string> filter;
    for (const QString& nameFilter : m_filter) {
        filter.push_back(nameFilter.toStdString());
    }

#ifdef Q_OS_WASM
    //! parity overlay (item 2e2b2): a browser has no picker that answers at once (selectOpeningFileSync is not
    //! there on the web), so the browser's picker answers later, with the file put into the app's file system
    //! (WebInteractive::selectOpeningFile); the file then comes as fileSelected, which FilePicker.qml takes as
    //! the desktop takes this function's result. Cancel gives nothing, as the desktop's empty result.
    interactive()->selectOpeningFile(m_title.toStdString(), m_dir, filter)
    .onResolve(this, [this](const io::path_t& file) {
        if (file.empty()) {
            return;
        }
        m_dir = io::dirpath(file).toQString();
        emit fileSelected(file.toQString());
    });
    return QString();
#else
    io::path_t file = interactive()->selectOpeningFileSync(m_title.toStdString(), m_dir, filter);

    if (!file.empty()) {
        m_dir = io::dirpath(file).toQString();
    }

    return file.toQString();
#endif
}

QString FilePickerModel::selectDirectory()
{
#ifdef Q_OS_WASM
    //! parity overlay (item 2e5b1): through the page, which answers later (see parityFolderPicked above)
    emscripten::val pick = emscripten::val::module_property("pickFolderForApp");
    if (pick.isUndefined() || pick.isNull()) {
        LOGE() << "[folders] the page can't pick a folder";
        return QString();
    }
    const int requestId = ++s_lastFolderPick;
    pendingFolderPicks()[requestId] = this;
    pick(requestId, m_folderKind.toStdString(), m_dir.toStdString(), m_title.toStdString());
    return QString();
#else
    io::path_t directory = interactive()->selectDirectory(m_title.toStdString(), m_dir);

    if (!directory.empty()) {
        m_dir = directory.toQString();
    }

    return directory.toQString();
#endif
}

QString FilePickerModel::selectMultipleDirectories(const QString& selectedDirectoriesStr)
{
    io::paths_t selectedDirectories = io::pathsFromString(selectedDirectoriesStr.toStdString());
    io::paths_t directories = interactive()->selectMultipleDirectories(m_title.toStdString(), m_dir, selectedDirectories);

    QStringList result;
    for (const io::path_t& dir: directories) {
        result << dir.toQString();
    }

    return result.join(";");
}

QString FilePickerModel::selectAny()
{
    std::vector<std::string> filter;
    for (const QString& nameFilter : m_filter) {
        filter.push_back(nameFilter.toStdString());
    }

    io::path_t file = interactive()->selectSavingFileSync(m_title.toStdString(), m_dir, filter);

    if (!file.empty()) {
        m_dir = io::dirpath(file).toQString();
    }

    return file.toQString();
}

void FilePickerModel::setTitle(const QString& title)
{
    if (title == m_title) {
        return;
    }

    m_title = title;
    emit titleChanged(title);
}

void FilePickerModel::setDir(const QString& dir)
{
    if (dir == m_dir) {
        return;
    }

    m_dir = dir;
    emit dirChanged(dir);
}

void FilePickerModel::setFilter(const QStringList& filter)
{
    if (filter == m_filter) {
        return;
    }

    m_filter = filter;
    emit filterChanged(filter);
}
