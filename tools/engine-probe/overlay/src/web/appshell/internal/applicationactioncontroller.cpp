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
#include "applicationactioncontroller.h"

#include "../appshelltypes.h"
#include "webpanelsstate.h"
#include "webworkspacelayout.h"

#include "log.h"

#ifdef Q_OS_WASM
#include <emscripten.h>
#include <emscripten/val.h>

//! parity overlay (item 2f2): the page says when the browser enters or leaves full screen (fullscreen.js),
//! as the desktop's MainWindowBridge::updateFullScreen follows the window's state.
extern "C" EMSCRIPTEN_KEEPALIVE void pageFullScreenChanged(int fullScreen)
{
    LOGI() << "full screen: " << (fullScreen != 0);
    mu::appshell::WebPanelsState::instance().setFullScreen(fullScreen != 0);
}
#endif

using namespace mu::appshell;
using namespace muse;
using namespace muse::actions;

void ApplicationActionController::preInit()
{
}

void ApplicationActionController::init()
{
    //! parity overlay: Quit closes the score first, asking to save it, as on the desktop
    //! (ProjectActionsController's "file-close" in the overlay). Then the page does what a page can:
    //! it can close only a tab it opened itself (site/index.html, onQuit).
    dispatcher()->reg(this, "quit", [this]() {
        if (globalContext()->currentProject()) {
            dispatcher()->dispatch("file-close", ActionData::make_arg1<bool>(true));
            return;
        }
#ifdef Q_OS_WASM
        emscripten::val onQuit = emscripten::val::module_property("onQuit");
        if (!onQuit.isUndefined() && !onQuit.isNull()) {
            onQuit();
        }
#endif
    });

    //! parity overlay (item 2f2): View > Full screen (F11). The desktop toggles its main window's full screen
    //! (MainWindowBridge::toggleFullScreen); on the web the window is the browser's, so the page asks the
    //! browser (Fullscreen API), during the key press or click that ran this.
    dispatcher()->reg(this, "fullscreen", []() {
#ifdef Q_OS_WASM
        emscripten::val toggle = emscripten::val::module_property("toggleFullScreen");
        if (!toggle.isUndefined() && !toggle.isNull()) {
            toggle();
        }
#endif
    });

    //! parity overlay (item 2e): Edit > Preferences…, as the desktop's ApplicationActionController
    dispatcher()->reg(this, "preference-dialog", this, &ApplicationActionController::openPreferencesDialog);

    //! parity overlay (item 2i4 of docs/PARIDADE.md): Plugins > Manage plugins…, as the desktop's
    //! ApplicationActionController (the action is the extensions module's, extensionsuiactions.cpp)
    dispatcher()->reg(this, "manage-plugins", [this]() {
        interactive()->open("musescore://home?section=plugins");
    });

    dispatcher()->reg(this, "action://copy", this, &ApplicationActionController::doGlobalCopy);
    dispatcher()->reg(this, "action://cut", this, &ApplicationActionController::doGlobalCut);
    dispatcher()->reg(this, "action://paste", this, &ApplicationActionController::doGlobalPaste);
    dispatcher()->reg(this, "action://undo", this, &ApplicationActionController::doGlobalUndo);
    dispatcher()->reg(this, "action://redo", this, &ApplicationActionController::doGlobalRedo);
    dispatcher()->reg(this, "action://delete", this, &ApplicationActionController::doGlobalDelete);
    dispatcher()->reg(this, "action://cancel", this, &ApplicationActionController::doGlobalCancel);

    //! NOTE The desktop toggles its dock panels in the dock window; the web shell keeps them in WebPanelsState.
    dispatcher()->reg(this, ActionCode("toggle-mixer"), []() { WebPanelsState::instance().toggle(MIXER_PANEL_NAME); });
    dispatcher()->reg(this, ActionCode("toggle-statusbar"), []() { WebPanelsState::instance().toggle(NOTATION_STATUSBAR_NAME); });
    //! parity overlay (item 2f1): View > Palettes, Layout and Properties (F9, F7, F8) and View > Toolbars >
    //! Playback controls and Note input, as the desktop's NotationPageModel::toggleDock ("dock-toggle")
    dispatcher()->reg(this, ActionCode("toggle-palettes"), []() { WebPanelsState::instance().toggle(PALETTES_PANEL_NAME); });
    dispatcher()->reg(this, ActionCode("toggle-instruments"), []() { WebPanelsState::instance().toggle(LAYOUT_PANEL_NAME); });
    dispatcher()->reg(this, ActionCode("inspector"), []() { WebPanelsState::instance().toggle(INSPECTOR_PANEL_NAME); });
    dispatcher()->reg(this, ActionCode("toggle-transport"), []() { WebPanelsState::instance().toggle(PLAYBACK_TOOLBAR_NAME); });
    dispatcher()->reg(this, ActionCode("toggle-noteinput"), []() { WebPanelsState::instance().toggle(NOTE_INPUT_BAR_NAME); });
    //! parity overlay (item 2f7a): View > Selection filter (a tab with the left panels) and View > History and
    //! Edit > History (at the right of the score), as the desktop's NotationPageModel::toggleDock
    dispatcher()->reg(this, ActionCode("toggle-selection-filter"), []() {
        WebPanelsState::instance().toggle(SELECTION_FILTERS_PANEL_NAME);
    });
    dispatcher()->reg(this, ActionCode("toggle-undo-history-panel"), []() {
        WebPanelsState::instance().toggle(UNDO_HISTORY_PANEL_NAME);
    });
    //! parity overlay (item 2f7c): View > Timeline (F12), Piano keyboard (P) and Percussion (O), the horizontal
    //! panels that share the mixer's frame (WebPanelsState), as the desktop's NotationPageModel::toggleDock
    dispatcher()->reg(this, ActionCode("toggle-timeline"), []() { WebPanelsState::instance().toggle(TIMELINE_PANEL_NAME); });
    dispatcher()->reg(this, ActionCode("toggle-piano-keyboard"), []() {
        WebPanelsState::instance().toggle(PIANO_KEYBOARD_PANEL_NAME);
    });
    dispatcher()->reg(this, ActionCode("toggle-percussion-panel"), []() {
        WebPanelsState::instance().toggle(PERCUSSION_PANEL_NAME);
    });
    //! parity overlay (item 2f7b): View > Navigator and View > Braille aren't dock panels on the desktop either:
    //! NotationPageModel::toggleDock flips a setting (MuseScore4.ini), and the score view shows them
    dispatcher()->reg(this, ActionCode("toggle-navigator"), [this]() {
        configuration()->setIsNotationNavigatorVisible(!configuration()->isNotationNavigatorVisible());
    });
    dispatcher()->reg(this, ActionCode("toggle-braille-panel"), [this]() {
        brailleConfiguration()->setBraillePanelEnabled(!brailleConfiguration()->braillePanelEnabled());
    });
    //! parity overlay (item 2f6): View > Restore the default layout, as the desktop's DockWindowActionsController
    dispatcher()->reg(this, ActionCode("dock-restore-default-layout"), []() { WebWorkspaceLayout::instance().restoreDefaultLayout(); });
    dispatcher()->reg(this, ActionCode("dock-set-open"), [](const ActionData& args) {
        if (args.count() >= 2) {
            WebPanelsState::instance().setOpen(args.arg<QString>(0), args.arg<bool>(1));
        }
    });
}

//! The desktop's openPreferencesDialog (appshell/internal/applicationactioncontroller.cpp): playback stops first.
void ApplicationActionController::openPreferencesDialog()
{
    const context::IPlaybackStatePtr state = globalContext()->playbackState();
    if (state && state->playbackStatus() == muse::audio::PlaybackStatus::Running) {
        dispatcher()->dispatch("stop");

        async::Channel<muse::audio::PlaybackStatus> statusChanged = state->playbackStatusChanged();
        statusChanged.onReceive(this, [statusChanged, this](muse::audio::PlaybackStatus) {
            auto statusChangedMut = statusChanged;
            statusChangedMut.disconnect(this);
            doOpenPreferencesDialog();
        });

        return;
    }

    doOpenPreferencesDialog();
}

void ApplicationActionController::doOpenPreferencesDialog()
{
    if (multiwindowsProvider()->isPreferencesAlreadyOpened()) {
        multiwindowsProvider()->activateWindowWithOpenedPreferences();
        return;
    }

    interactive()->open("muse://preferences");
}

bool ApplicationActionController::hasProjectAndIsFocused() const
{
    bool hasProject = globalContext()->currentProject() != nullptr;
    bool isFocused = uiContextResolver()->currentUiContext() == context::UiCtxProjectFocused;
    return hasProject && isFocused;
}

void ApplicationActionController::doGlobalCopy()
{
    if (hasProjectAndIsFocused()) {
        dispatcher()->dispatch("action://notation/copy");
    }
}

void ApplicationActionController::doGlobalCut()
{
    if (hasProjectAndIsFocused()) {
        dispatcher()->dispatch("action://notation/cut");
    }
}

void ApplicationActionController::doGlobalPaste()
{
    if (hasProjectAndIsFocused()) {
        dispatcher()->dispatch("action://notation/paste");
    }
}

void ApplicationActionController::doGlobalUndo()
{
    if (hasProjectAndIsFocused()) {
        dispatcher()->dispatch("action://notation/undo");
    }
}

void ApplicationActionController::doGlobalRedo()
{
    if (hasProjectAndIsFocused()) {
        dispatcher()->dispatch("action://notation/redo");
    }
}

void ApplicationActionController::doGlobalDelete()
{
    if (hasProjectAndIsFocused()) {
        dispatcher()->dispatch("action://notation/delete");
    }
}

void ApplicationActionController::doGlobalCancel()
{
    if (hasProjectAndIsFocused()) {
        dispatcher()->dispatch("action://notation/cancel");
    } else {
        dispatcher()->dispatch("nav-escape");
    }
}
