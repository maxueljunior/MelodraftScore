/*
 * SPDX-License-Identifier: GPL-3.0-only
 * MuseScore-CLA-applies
 *
 * MuseScore
 * Music Composition & Notation
 *
 * Copyright (C) 2024 MuseScore Limited and others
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
#include "extensionsconfiguration.h"

#include "global/settings.h"
#include "global/serialization/json.h"
#include "global/io/file.h"
#include "global/io/dir.h"
#include "multiwindows/resourcelockguard.h"
#include "legacy/extpluginsloader.h"

#include "log.h"

#ifdef Q_OS_WASM
#include <QDir>
#include <QFile>
#include <QFileInfo>
#endif

using namespace muse;
using namespace muse::extensions;

#ifdef Q_OS_WASM
//! parity overlay (item 2i4 of docs/PARIDADE.md): the plugins' configuration file on the web.
//!
//! The desktop keeps which plugins are enabled (Home > Plugins, Enable and Disable) in userPath()/config.json
//! (%LOCALAPPDATA%/MuseScore/MuseScore4/extensions/config.json), written when one changes and read at start. On the web
//! the app's IFileSystem is MemFileSystem, which keeps files in memory, gone at the next visit. So the file is read and
//! written here with Qt's file classes, in Emscripten's file system, at the same path (/files/data/extensions/config.json),
//! where the page keeps it between visits (distr/keptfiles.js, as the shortcuts file, item 2e5a). Its bytes are the
//! desktop's (the same JsonDocument).
namespace {
bool configExists(const io::path_t& path)
{
    return QFileInfo::exists(path.toQString());
}

Ret readConfig(const io::path_t& path, ByteArray& data)
{
    QFile file(path.toQString());
    if (!file.open(QIODevice::ReadOnly)) {
        return make_ret(Ret::Code::UnknownError);
    }
    const QByteArray bytes = file.readAll();
    data = ByteArray(reinterpret_cast<const uint8_t*>(bytes.constData()), bytes.size());
    return make_ok();
}

Ret writeConfig(const io::path_t& path, const ByteArray& data)
{
    QDir().mkpath(QFileInfo(path.toQString()).absolutePath());
    QFile file(path.toQString());
    if (!file.open(QIODevice::WriteOnly | QIODevice::Truncate)) {
        return make_ret(Ret::Code::UnknownError);
    }
    const qint64 written = file.write(reinterpret_cast<const char*>(data.constData()), static_cast<qint64>(data.size()));
    file.close();
    return written == static_cast<qint64>(data.size()) ? make_ok() : make_ret(Ret::Code::UnknownError);
}
}
#endif

static const muse::Settings::Key USER_PLUGINS_PATH("plugins", "application/paths/myPlugins");

static const std::string EXTENSIONS_RESOURCE_NAME("EXTENSIONS");

void ExtensionsConfiguration::init()
{
    settings()->setDefaultValue(USER_PLUGINS_PATH, Val(globalConfiguration()->userDataPath() + "/Plugins"));
    settings()->valueChanged(USER_PLUGINS_PATH).onReceive(nullptr, [this](const Val& val) {
        m_pluginsUserPathChanged.send(val.toString());
    });

    if (!pluginsUserPath().empty()) {
        io::Dir::mkpath(pluginsUserPath());
    }

    io::Dir::mkpath(userPath());
}

io::path_t ExtensionsConfiguration::defaultPath() const
{
    return globalConfiguration()->appDataPath() + "/extensions";
}

io::path_t ExtensionsConfiguration::userPath() const
{
    return globalConfiguration()->userAppDataPath() + "/extensions";
}

io::path_t ExtensionsConfiguration::pluginsDefaultPath() const
{
    return globalConfiguration()->appDataPath() + "/plugins";
}

io::path_t ExtensionsConfiguration::pluginsUserPath() const
{
    return settings()->value(USER_PLUGINS_PATH).toPath();
}

void ExtensionsConfiguration::setUserPluginsPath(const io::path_t& path)
{
    settings()->setSharedValue(USER_PLUGINS_PATH, Val(path));
}

async::Channel<io::path_t> ExtensionsConfiguration::pluginsUserPathChanged() const
{
    return m_pluginsUserPathChanged;
}

Ret ExtensionsConfiguration::setManifestConfigs(const std::map<Uri, Manifest::Config>& configs)
{
    JsonArray arr;
    for (const auto& p : configs) {
        JsonObject obj;
        obj["uri"] = p.first.toString();

        const Manifest::Config& c = p.second;
        JsonArray acts;
        for (const auto& a : c.actions) {
            JsonObject act;
            act["code"] = a.first;
            act["exec_point"] = a.second.execPoint;
            acts.append(act);
        }
        obj["actions"] = acts;

        arr.append(obj);
    }

    Ret ret;
    ByteArray data = JsonDocument(arr).toJson();
    {
        mi::WriteResourceLockGuard lock_guard(multiwindowsProvider.get(), EXTENSIONS_RESOURCE_NAME);
#ifdef Q_OS_WASM
        ret = writeConfig(userPath() + "/config.json", data); // parity overlay (item 2i4): see above
#else
        ret = io::File::writeFile(userPath() + "/config.json", data);
#endif
    }

    if (!ret) {
        LOGE() << "failed write config data, err: " << ret.toString();
    }

    return ret;
}

std::map<muse::Uri, Manifest::Config> ExtensionsConfiguration::manifestConfigs() const
{
    const io::path_t configPath = userPath() + "/config.json";
    const io::path_t oldPluginsConfigPath = globalConfiguration()->userAppDataPath() + "/plugins/plugins.json";

    //! NOTE Load current config
#ifdef Q_OS_WASM
    if (configExists(configPath)) { // parity overlay (item 2i4): see above
#else
    if (io::File::exists(configPath)) {
#endif
        ByteArray data;
        {
            mi::ReadResourceLockGuard lock_guard(multiwindowsProvider.get(), EXTENSIONS_RESOURCE_NAME);
#ifdef Q_OS_WASM
            Ret ret = readConfig(configPath, data);
#else
            Ret ret = io::File::readFile(configPath, data);
#endif
            if (!ret) {
                LOGE() << "failed read config data, err: " << ret.toString() << ", file: " << configPath;
                return {};
            }
        }

        std::string err;
        JsonDocument doc = JsonDocument::fromJson(data, &err);
        if (!err.empty()) {
            LOGE() << "failed parse json, err: " << err;
            return {};
        }

        if (!doc.isArray()) {
            LOGE() << "bad format of config file";
            return {};
        }

        std::map<Uri, Manifest::Config> result;
        JsonArray arr = doc.rootArray();
        for (size_t i = 0; i < arr.size(); ++i) {
            JsonObject obj = arr.at(i).toObject();

            Manifest::Config c;
            Uri uri = Uri(obj.value("uri").toStdString());

            JsonValue actsVal = obj.value("actions");
            if (!actsVal.isArray()) {
                LOGE() << "bad format, field `actions` does not exist or is not an array";
                continue;
            }
            JsonArray acts = actsVal.toArray();
            for (size_t ai = 0; ai < acts.size(); ++ai) {
                JsonObject ao = acts.at(ai).toObject();

                std::string code = ao.value("code").toStdString();
                Action::Config ac;
                ac.execPoint = ao.value("exec_point").toStdString();

                c.actions[code] = ac;
            }

            result.insert({ uri, c });
        }

        return result;
    }
    //! NOTE Load old plugins config
    else {
        ByteArray data;

        {
            mi::ReadResourceLockGuard lock_guard(multiwindowsProvider.get(), EXTENSIONS_RESOURCE_NAME);
            Ret ret = io::File::readFile(oldPluginsConfigPath, data);
            if (!ret) {
                LOGE() << "failed read config data, err: " << ret.toString() << ", file: " << oldPluginsConfigPath;
                return {};
            }
        }

        std::string err;
        JsonDocument doc = JsonDocument::fromJson(data, &err);
        if (!err.empty()) {
            LOGE() << "failed parse json, err: " << err;
            return {};
        }

        if (!doc.isArray()) {
            LOGE() << "bad format of config file";
            return {};
        }

        std::map<std::string /*codeKey*/, Uri> uris;
        {
            legacy::ExtPluginsLoader pluginsLoader;
            uris = pluginsLoader.loadCodekeyUriMap(pluginsDefaultPath(), pluginsUserPath());
        }

        std::map<Uri, Manifest::Config> result;
        JsonArray arr = doc.rootArray();
        for (size_t i = 0; i < arr.size(); ++i) {
            JsonObject obj = arr.at(i).toObject();

            Manifest::Config c;
            std::string codeKey = obj.value("codeKey").toStdString();
            Uri uri = muse::value(uris, codeKey);
            if (!uri.isValid()) {
                LOGW() << "not found plugin with codeKey: " << codeKey;
                continue;
            }

            bool enabled = obj.value("enabled").toBool();
            Action::Config ac;
            ac.execPoint = enabled ? EXEC_MANUALLY : EXEC_DISABLED;

            //! NOTE Special case
            if (codeKey == "addCourtesyAccidentals") {
                c.actions["add"] = ac;
            } else {
                c.actions["main"] = ac;
            }

            result.insert({ uri, c });
        }

        return result;
    }
}
