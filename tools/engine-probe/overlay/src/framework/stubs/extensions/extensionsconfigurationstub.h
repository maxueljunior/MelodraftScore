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
#pragma once

//! parity overlay (item 2e): with the extensions module off (the web), nothing registered
//! IExtensionsConfiguration, and Preferences > Folders called it through a null pointer ("null function").
//! This stub keeps the desktop's folder settings (extensions/internal/extensionsconfiguration.cpp: the same
//! key, "application/paths/myPlugins", and the same default, <user data>/Plugins), so the Plugins row
//! shows and saves the same value; the plugins themselves are not loaded on the web.

#include "extensions/iextensionsconfiguration.h"

#include "modularity/ioc.h"
#include "global/iglobalconfiguration.h"
#include "global/async/asyncable.h"

namespace muse::extensions {
class ExtensionsConfigurationStub : public IExtensionsConfiguration, public Contextable, public async::Asyncable
{
    GlobalInject<IGlobalConfiguration> globalConfiguration;

public:
    ExtensionsConfigurationStub(const modularity::ContextPtr& iocCtx)
        : Contextable(iocCtx) {}

    void init();

    io::path_t defaultPath() const override;
    io::path_t userPath() const override;

    Ret setManifestConfigs(const std::map<Uri, Manifest::Config>& configs) override;
    std::map<Uri, Manifest::Config> manifestConfigs() const override;

    io::path_t pluginsDefaultPath() const override;
    io::path_t pluginsUserPath() const override;
    void setUserPluginsPath(const io::path_t& path) override;
    async::Channel<io::path_t> pluginsUserPathChanged() const override;

private:
    async::Channel<io::path_t> m_pluginsUserPathChanged;
};
}
