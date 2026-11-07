/*
 * SPDX-License-Identifier: GPL-3.0-only
 * MuseScore-CLA-applies
 *
 * MuseScore
 * Music Composition & Notation
 *
 * Copyright (C) 2025 MuseScore Limited and others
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
#include "extensionsconfigurationstub.h"

#include "settings.h"

using namespace muse;
using namespace muse::extensions;

static const muse::Settings::Key USER_PLUGINS_PATH("plugins", "application/paths/myPlugins");

void ExtensionsConfigurationStub::init()
{
    settings()->setDefaultValue(USER_PLUGINS_PATH, Val(globalConfiguration()->userDataPath() + "/Plugins"));
    settings()->valueChanged(USER_PLUGINS_PATH).onReceive(nullptr, [this](const Val& val) {
        m_pluginsUserPathChanged.send(val.toString());
    });
}

io::path_t ExtensionsConfigurationStub::defaultPath() const
{
    return globalConfiguration()->appDataPath() + "/extensions";
}

io::path_t ExtensionsConfigurationStub::userPath() const
{
    return globalConfiguration()->userAppDataPath() + "/extensions";
}

Ret ExtensionsConfigurationStub::setManifestConfigs(const std::map<Uri, Manifest::Config>&)
{
    return make_ret(Ret::Code::NotSupported);
}

std::map<Uri, Manifest::Config> ExtensionsConfigurationStub::manifestConfigs() const
{
    return {};
}

io::path_t ExtensionsConfigurationStub::pluginsDefaultPath() const
{
    return globalConfiguration()->appDataPath() + "/plugins";
}

io::path_t ExtensionsConfigurationStub::pluginsUserPath() const
{
    return settings()->value(USER_PLUGINS_PATH).toPath();
}

void ExtensionsConfigurationStub::setUserPluginsPath(const io::path_t& path)
{
    settings()->setSharedValue(USER_PLUGINS_PATH, Val(path));
}

async::Channel<io::path_t> ExtensionsConfigurationStub::pluginsUserPathChanged() const
{
    return m_pluginsUserPathChanged;
}
