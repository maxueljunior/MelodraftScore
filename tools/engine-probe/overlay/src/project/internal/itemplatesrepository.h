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

#ifndef MU_PROJECT_ITEMPLATESREPOSITORY_H
#define MU_PROJECT_ITEMPLATESREPOSITORY_H

#include "modularity/imoduleinterface.h"
#include "project/types/projecttypes.h"

#include "types/retval.h"

#ifdef Q_OS_WASM
#include "async/channel.h"
#endif

namespace mu::project {
class ITemplatesRepository : MODULE_CONTEXT_INTERFACE
{
    INTERFACE_ID(ITemplatesRepository)

public:
    virtual ~ITemplatesRepository() = default;

    virtual muse::RetVal<Templates> templates() const = 0;

#ifdef Q_OS_WASM
    //! parity overlay (item 2j of docs/PARIDADE.md): the app's own templates (appTemplatesPath()) are on the web site,
    //! and the page downloads them into that folder when the app first needs them (distr/apptemplates.js).
    //! True when they are there; requestAppTemplates() asks the page once (again only after a failure), and
    //! appTemplatesLoaded() says when the page is done, with true when they are there.
    virtual bool appTemplatesReady() const = 0;
    virtual void requestAppTemplates() const = 0;
    virtual muse::async::Channel<bool> appTemplatesLoaded() const = 0;
#endif
};
}

#endif // MU_PROJECT_ITEMPLATESREPOSITORY_H
