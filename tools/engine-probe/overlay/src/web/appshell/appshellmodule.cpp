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

#include "appshellmodule.h"

#include <qqml.h>
#include <QCoreApplication>
#include <QQmlContext>
#include <QQmlEngine>

#include "modularity/ioc.h"
#include "global/settings.h"

#include "ui/iuiactionsregister.h"
#include "ui/iinteractiveuriregister.h"
#include "ui/iuiengine.h"

#include "internal/applicationuiactions.h"
#include "internal/applicationactioncontroller.h"
#include "internal/appshellconfiguration.h"
#include "internal/applicationactioncontroller.h"
#include "internal/startupscenario.h"
#include "internal/shiftedkeyshortcuts.h"
#include "internal/touchlongpress.h"
#include "internal/webdialogfit.h"
#include "internal/webpagetheme.h"
#include "internal/webpeninput.h"
#include "internal/webtouchtargets.h"
#include "internal/webworkspacelayout.h"

#include "view/firstlaunchsetupmodel.h"
#include "view/maintoolbarmodel.h"
#include "view/notationpagemodel.h"
#include "view/notationstatusbarmodel.h"
#include "view/publishtoolbarmodel.h"
#include "view/themespagemodel.h"
#include "view/navigableappmenumodel.h"
#include "view/webpanelsmodel.h"
#include "view/webtouchbarmodel.h"

using namespace mu::appshell;
using namespace muse;
using namespace muse::modularity;
using namespace muse::ui;
using namespace muse::dock;

static void appshell_init_qrc()
{
    Q_INIT_RESOURCE(appshell);
}

std::string AppShellModule::moduleName() const
{
    return "appshell";
}

void AppShellModule::registerExports()
{
    m_appShellConfiguration = std::make_shared<AppShellConfiguration>(iocContext());

    ioc()->registerExport<IAppShellConfiguration>(moduleName(), m_appShellConfiguration);
    ioc()->registerExport<IStartupScenario>(moduleName(), new StartupScenario(iocContext()));
}

void AppShellModule::resolveImports()
{
    auto ir = ioc()->resolve<IInteractiveUriRegister>(moduleName());
    if (ir) {
        //! parity overlay (item 2i1): the Home page, as the desktop's appshellmodule.cpp registers it
        ir->registerPageUri(Uri("musescore://home"));
        ir->registerPageUri(Uri("musescore://notation"));
        //! parity overlay (item 2i2): the Publish page, as the desktop's appshellmodule.cpp registers it
        ir->registerPageUri(Uri("musescore://publish"));
        ir->registerPageUri(Uri("musescore://devtools"));
        //! parity overlay (item 7d): the "Getting started" dialog of the first start, as the desktop's appshellmodule.cpp
        //! registers it; its QML is in this module's resources (qrc:/qml/FirstLaunchSetup/), not in a QML module
        ir->registerQmlUri(Uri("musescore://firstLaunchSetup"), "FirstLaunchSetup/FirstLaunchSetupDialog.qml");
    }
}

void AppShellModule::registerResources()
{
    appshell_init_qrc();
}

void AppShellModule::registerUiTypes()
{
    qmlRegisterType<NavigableAppMenuModel>("MuseScore.AppShell", 1, 0, "AppMenuModel");
    qmlRegisterType<NotationPageModel>("MuseScore.AppShell", 1, 0, "NotationPageModel");
    qmlRegisterType<NotationStatusBarModel>("MuseScore.AppShell", 1, 0, "NotationStatusBarModel");
    qmlRegisterType<WebPanelsModel>("MuseScore.AppShell", 1, 0, "WebPanelsModel");
    qmlRegisterType<WebDockMenuModel>("MuseScore.AppShell", 1, 0, "WebDockMenuModel");
    qmlRegisterType<MainToolBarModel>("MuseScore.AppShell", 1, 0, "MainToolBarModel"); // parity overlay (item 2i1)
    qmlRegisterType<PublishToolBarModel>("MuseScore.AppShell", 1, 0, "PublishToolBarModel"); // parity overlay (item 2i2)
    qmlRegisterType<PublishPageModel>("MuseScore.AppShell", 1, 0, "PublishPageModel"); // parity overlay (item 2i2)
    qmlRegisterType<WebTouchBarModel>("MuseScore.AppShell", 1, 0, "WebTouchBarModel"); // parity overlay (item 2f5)
    // parity overlay (item 7d): the models of the "Getting started" dialog, the desktop's QML_ELEMENT types
    qmlRegisterType<FirstLaunchSetupModel>("MuseScore.AppShell", 1, 0, "FirstLaunchSetupModel");
    qmlRegisterType<ThemesPageModel>("MuseScore.AppShell", 1, 0, "ThemesPageModel");
}

void AppShellModule::onPreInit(const IApplication::RunMode& mode)
{
    if (mode == IApplication::RunMode::AudioPluginRegistration) {
        return;
    }
}

void AppShellModule::onInit(const IApplication::RunMode& mode)
{
    if (mode == IApplication::RunMode::AudioPluginRegistration) {
        return;
    }

    m_appShellConfiguration->init();
}

void AppShellModule::onAllInited(const IApplication::RunMode& mode)
{
    if (mode == IApplication::RunMode::AudioPluginRegistration) {
        return;
    }

    //! parity overlay (item 2f6): the open panels kept in the workspace. After every module's init, as the
    //! desktop's UiModule reads the workspace's layouts (UiConfiguration::load) only then.
    WebWorkspaceLayout::instance().init();

    //! Lote N of docs/TABLET.md (touch only): the page's buttons, its menu and the dialogs' title bars in the app's
    //! theme; the page is told the theme now and at each change. A desktop's page bar stays as it is.
    if (WebTouchTargets::isTouchScreen()) {
        WebPageTheme::instance().init();
    }

    //! parity overlay (item 7a4): a finger's target in logical px (44 CSS px at the touch scale), or 0 on a desktop
    //! screen, for the QML components that make their targets that large on a touch screen (CheckBox.qml,
    //! RoundedRadioButton.qml, IncrementalPropertyControl.qml). Before any QML is loaded, as the ui module's "ui".
    auto uiEngine = ioc()->resolve<IUiEngine>(moduleName());
    if (uiEngine && uiEngine->qmlEngine()) {
        uiEngine->qmlEngine()->rootContext()->setContextProperty("webTouchTarget", WebTouchTargets::touchTarget());
    }

    //! Tablet layout (2026-11-14, touch only): a score opens at the page's width, not at 100 %, where an upright
    //! tablet showed the page cut at the right: Preferences > Canvas > "Default zoom" is "Page width" (ZoomType::
    //! PageWidth, 1, of notationtypes.h; Percentage is 0), its default and, once per browser, its value when it still had
    //! the desktop's default (a setting already loaded keeps its value when only its default changes). After that,
    //! what the user chooses there is kept. A desktop keeps 100 %. After every module's init: NotationConfiguration::init
    //! sets the desktop's default.
    if (WebTouchTargets::isTouchScreen()) {
        const Settings::Key zoomType("notation", "ui/canvas/zoomDefaultType");
        const Settings::Key applied("appshell", "web/touchZoomDefaultApplied");
        settings()->setDefaultValue(zoomType, Val(1));
        settings()->setDefaultValue(applied, Val(false));
        if (!settings()->value(applied).toBool()) {
            if (settings()->value(zoomType).toInt() == 0) {
                settings()->setLocalValue(zoomType, Val(1));
            }
            settings()->setLocalValue(applied, Val(true));
        }
    }
}

void AppShellModule::onDeinit()
{
}

muse::modularity::IContextSetup* AppShellModule::newContext(const muse::modularity::ContextPtr& ctx) const
{
    return new AppShellContext(ctx);
}

void AppShellContext::registerExports()
{
    m_applicationActionController = std::make_shared<ApplicationActionController>(iocContext());
    m_applicationUiActions = std::make_shared<ApplicationUiActions>(m_applicationActionController, iocContext());
}

void AppShellContext::resolveImports()
{
    auto ar = ioc()->resolve<muse::ui::IUiActionsRegister>("appshell");
    if (ar) {
        ar->reg(m_applicationUiActions);
    }
}

void AppShellContext::onPreInit(const muse::IApplication::RunMode&)
{
    m_applicationActionController->preInit();
}

void AppShellContext::onInit(const muse::IApplication::RunMode&)
{
    m_applicationActionController->init();
    m_applicationUiActions->init();

    // parity overlay (item 5c): Shift+- and the other shortcuts of Shift and a symbol key
    m_shiftedKeyShortcuts = std::make_shared<ShiftedKeyShortcuts>(iocContext());
    qApp->installEventFilter(m_shiftedKeyShortcuts.get());

    // parity overlay (item 2f4, touch): a finger pressed and held is a right click
    m_touchLongPress = std::make_shared<TouchLongPress>();
    qApp->installEventFilter(m_touchLongPress.get());

    // parity overlay (item 7a2): a widget dialog larger than the page fits it, and its content scrolls
    m_webDialogFit = std::make_shared<WebDialogFit>();
    qApp->installEventFilter(m_webDialogFit.get());

    // parity overlay (item 7c): a pen is the mouse, at its place also with the touch scale
    m_webPenInput = std::make_shared<WebPenInput>();
    qApp->installEventFilter(m_webPenInput.get());

    // parity overlay (item 7a4): on a touch screen, the widget dialogs' check boxes, radio buttons and number fields
    // at a finger's size
    if (WebTouchTargets::isTouchScreen()) {
        m_webTouchTargets = std::make_shared<WebTouchTargets>();
        qApp->installEventFilter(m_webTouchTargets.get());
    }
}
