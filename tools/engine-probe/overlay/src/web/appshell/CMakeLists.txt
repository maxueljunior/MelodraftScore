# SPDX-License-Identifier: GPL-3.0-only
# Port of upstream src/web/appshell/CMakeLists.txt (v4.7.6) to muse_create_module.
# Upstream still calls declare_module(), which no longer exists, so the app-web
# configuration cannot even be configured at that tag.

muse_create_module(appshell)

muse_module_add_qrc(appshell appshell.qrc)

target_sources(appshell PRIVATE
    appshellmodule.cpp
    appshellmodule.h
    iappshellconfiguration.h
    appshelltypes.h
    internal/applicationuiactions.cpp
    internal/applicationuiactions.h
    internal/appshellconfiguration.cpp
    internal/appshellconfiguration.h
    internal/applicationactioncontroller.cpp
    internal/applicationactioncontroller.h
    internal/istartupscenario.h
    internal/startupscenario.cpp
    internal/startupscenario.h
    internal/shiftedkeyshortcuts.cpp
    internal/shiftedkeyshortcuts.h
    internal/touchlongpress.cpp
    internal/touchlongpress.h
    internal/webdialogfit.cpp
    internal/webdialogfit.h
    internal/webpeninput.cpp
    internal/webpeninput.h
    internal/webpagetheme.cpp
    internal/webpagetheme.h
    internal/webtouchtargets.cpp
    internal/webtouchtargets.h
    view/appmenumodel.cpp
    view/firstlaunchsetupmodel.cpp
    view/firstlaunchsetupmodel.h
    view/themespagemodel.cpp
    view/themespagemodel.h
    view/maintoolbarmodel.cpp
    view/maintoolbarmodel.h
    view/appmenumodel.h
    view/notationpagemodel.cpp
    view/notationpagemodel.h
    view/notationstatusbarmodel.cpp
    view/notationstatusbarmodel.h
    view/publishtoolbarmodel.cpp
    view/publishtoolbarmodel.h
    view/navigableappmenumodel.cpp
    view/navigableappmenumodel.h
    view/webpanelsmodel.cpp
    view/webpanelsmodel.h
    view/webtouchbarmodel.cpp
    view/webtouchbarmodel.h
    internal/webpanelsstate.h
    internal/webworkspacelayout.cpp
    internal/webworkspacelayout.h
)

target_link_libraries(appshell PRIVATE
    muse::ui
    muse::uicomponents
    Qt::Quick
    Qt::Widgets
)

find_package(Qt6 REQUIRED COMPONENTS GuiPrivate)
target_link_libraries(appshell PRIVATE Qt6::GuiPrivate)
