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

#include "templatesrepository.h"

#include "io/path.h"
#include "translation.h"
#include "log.h"

#include <QJsonDocument>
#include <QJsonObject>
#include <QJsonArray>

#ifdef Q_OS_WASM
#include <emscripten.h>
#include <emscripten/val.h>
#endif

using namespace muse;
using namespace mu::project;

#ifdef Q_OS_WASM
//! parity overlay (item 2j of docs/PARIDADE.md): the app's own templates on the web.
//!
//! The desktop installs its templates next to the app (appTemplatesPath(): categories.json, the 41 templates of
//! File > New > Create from template, each an uncompressed score folder, and My_First_Score.mscx, the default score of
//! Preferences > General > "Start with score"), and reads them from the disk when the New score dialog shows them. The
//! web build doesn't embed them: they are on the site (templates/templates.json, make-templates.mjs), and the page
//! downloads them when the app first needs them (Module.loadAppTemplates, distr/apptemplates.js), writes them into that
//! folder of Emscripten's file system, where the app's file system reads them (MemFileSystem, the app's data folder),
//! and calls parityAppTemplatesLoaded. Whoever waits for them (the template page of the New score dialog, a score opened
//! from that folder) then reads them as the desktop does.

//! Made on first use (on the app's thread, once the app runs), not at the module's static initialization
static muse::async::Channel<bool>& appTemplatesLoadedChannel()
{
    static muse::async::Channel<bool> channel;
    return channel;
}

static bool s_appTemplatesRequested = false;

extern "C" EMSCRIPTEN_KEEPALIVE void parityAppTemplatesLoaded(int ok)
{
    //! After a failure (no network), the next need asks again
    s_appTemplatesRequested = ok != 0;
    LOGI() << "[templates] the page wrote the app's templates: " << (ok ? "yes" : "no");
    appTemplatesLoadedChannel().send(ok != 0);
}

bool TemplatesRepository::appTemplatesReady() const
{
    //! appTemplatesPath(), the folder of My_First_Score.mscx; the page writes categories.json last
    const io::path_t appTemplatesPath = io::dirpath(configuration()->myFirstProjectPath());
    return fileSystem()->exists(configuration()->templateCategoriesJsonPath(appTemplatesPath));
}

void TemplatesRepository::requestAppTemplates() const
{
    if (s_appTemplatesRequested || appTemplatesReady()) {
        return;
    }

    emscripten::val load = emscripten::val::module_property("loadAppTemplates");
    if (load.isUndefined() || load.isNull()) {
        LOGE() << "[templates] the page can't download the app's templates";
        return;
    }

    s_appTemplatesRequested = true;
    LOGI() << "[templates] asking the page for the app's templates";
    load();
}

muse::async::Channel<bool> TemplatesRepository::appTemplatesLoaded() const
{
    return appTemplatesLoadedChannel();
}
#endif

RetVal<Templates> TemplatesRepository::templates() const
{
    TRACEFUNC;

    Templates templates;

#ifdef Q_OS_WASM
    //! parity overlay (item 2j): until the page has written them, the app's templates are not there (an empty list,
    //! filled when they arrive: TemplatesModel)
    requestAppTemplates();
#endif

    for (const muse::io::path_t& dir : configuration()->availableTemplateDirs()) {
        templates << readTemplates(dir);
    }

    return RetVal<Templates>::make_ok(templates);
}

Templates TemplatesRepository::readTemplates(const muse::io::path_t& dirPath) const
{
    TRACEFUNC;

    muse::io::path_t categoriesJsonPath = configuration()->templateCategoriesJsonPath(dirPath);

    if (!fileSystem()->exists(categoriesJsonPath)) {
        RetVal<io::paths_t> files = fileSystem()->scanFiles(dirPath, { "*.mscz", "*.mscx" });
        if (!files.ret) {
            LOGE() << files.ret.toString();
            return Templates();
        }

        return readTemplates(files.val, muse::qtrc("project", "My templates"), true /*isCustom*/);
    }

    RetVal<ByteArray> categoriesJson = fileSystem()->readFile(categoriesJsonPath);
    if (!categoriesJson.ret) {
        LOGE() << categoriesJson.ret.toString();
        return Templates();
    }

    QJsonDocument document = QJsonDocument::fromJson(categoriesJson.val.toQByteArrayNoCopy());
    QVariantList categoryObjList = document.array().toVariantList();

    Templates templates;

    for (const QVariant& obj : categoryObjList) {
        QVariantMap map = obj.toMap();
        QString categoryTitle = muse::qtrc("project", map["title"].toString().toUtf8().data());
        QStringList files = map["files"].toStringList();

        io::paths_t paths;
        for (const QString& path : files) {
            paths.push_back(path);
        }

        templates << readTemplates(paths, categoryTitle, false /*isCustom*/, dirPath);
    }

    return templates;
}

Templates TemplatesRepository::readTemplates(const io::paths_t& files, const QString& category, bool isCustom,
                                             const muse::io::path_t& dirPath) const
{
    TRACEFUNC;

    Templates templates;

    for (const muse::io::path_t& file : files) {
        muse::io::path_t path = dirPath.empty() ? file : dirPath + "/" + file;
        RetVal<ProjectMeta> meta = mscReader()->readMeta(path);
        if (!meta.ret) {
            LOGE() << QString("failed read template %1: %2")
                .arg(path.toQString())
                .arg(QString::fromStdString(meta.ret.toString()));
            continue;
        }

        Template templ;
        templ.categoryTitle = category;
        templ.meta = std::move(meta.val);
        templ.isCustom = isCustom;

        templates << templ;
    }

    return templates;
}
