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
#ifndef MU_APPSHELL_APPLICATIONCONTROLLER_H
#define MU_APPSHELL_APPLICATIONCONTROLLER_H

#include <QObject>

#include "actions/actionable.h"
#include "async/asyncable.h"

#include "modularity/ioc.h"
#include "actions/iactionsdispatcher.h"
#include "context/iglobalcontext.h"
#include "context/iuicontextresolver.h"
#include "global/iinteractive.h"
#include "multiwindows/imultiwindowsprovider.h"
#include "braille/ibrailleconfiguration.h"
#include "../iappshellconfiguration.h"

namespace mu::appshell {
class ApplicationActionController : public QObject, public muse::Contextable, public muse::actions::Actionable,
    public muse::async::Asyncable
{
    muse::GlobalInject<muse::mi::IMultiWindowsProvider> multiwindowsProvider;
    //! parity overlay (item 2f7b): View > Navigator and View > Braille, as the desktop's NotationPageModel
    muse::GlobalInject<IAppShellConfiguration> configuration;
    muse::GlobalInject<braille::IBrailleConfiguration> brailleConfiguration;
    muse::ContextInject<muse::actions::IActionsDispatcher> dispatcher = { this };
    muse::ContextInject<context::IGlobalContext> globalContext = { this };
    muse::ContextInject<context::IUiContextResolver> uiContextResolver = { this };
    muse::ContextInject<muse::IInteractive> interactive = { this };

public:
    ApplicationActionController(const muse::modularity::ContextPtr& iocCtx)
        : muse::Contextable(iocCtx) {}

    void preInit();
    void init();

private:
    void openPreferencesDialog();
    void doOpenPreferencesDialog();

    bool hasProjectAndIsFocused() const;
    void doGlobalCopy();
    void doGlobalCut();
    void doGlobalPaste();
    void doGlobalUndo();
    void doGlobalRedo();
    void doGlobalDelete();
    void doGlobalCancel();
};
}

#endif // MU_APPSHELL_APPLICATIONCONTROLLER_H
