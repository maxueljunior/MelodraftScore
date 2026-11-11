/*
 * SPDX-License-Identifier: GPL-3.0-only
 * MuseScore-CLA-applies
 *
 * MuseScore
 * Music Composition & Notation
 *
 * Copyright (C) 2022 MuseScore Limited and others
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

#include "stubplatformtheme.h"

#include <QtGlobal>

#ifdef Q_OS_WASM
#include <emscripten/bind.h>
#include <emscripten/val.h>
#endif

using namespace muse::ui;
using namespace muse::async;

#ifdef Q_OS_WASM
//! parity overlay (item 2e2b of docs/PARIDADE.md, Preferences > Appearance > "Follow system theme"): on Windows
//! the real app offers the option and follows the system's light or dark mode (WindowsPlatformTheme, which reads
//! the "AppsUseLightTheme" registry value and watches it). The web target compiles this stub, which said the option
//! is not available, so the page didn't show it. In a browser the system's mode is the page's
//! "prefers-color-scheme" media query (Chrome on Windows answers it from the same system setting), and its
//! "change" event says when the system switches; so here the stub answers from it, as the Windows theme does from
//! the registry.
static StubPlatformTheme* s_listeningTheme = nullptr;

//! the query the listener was added to (removeEventListener needs the same object)
static emscripten::val& listenedQuery()
{
    static emscripten::val query = emscripten::val::undefined();
    return query;
}

static emscripten::val darkSchemeQuery()
{
    emscripten::val window = emscripten::val::global("window");
    if (window.isUndefined() || window["matchMedia"].isUndefined()) {
        return emscripten::val::undefined();
    }

    return window.call<emscripten::val>("matchMedia", std::string("(prefers-color-scheme: dark)"));
}

static void onColorSchemeChanged()
{
    if (s_listeningTheme) {
        s_listeningTheme->notifyPlatformThemeChanged();
    }
}

EMSCRIPTEN_BINDINGS(ParityPlatformTheme) {
    emscripten::function("parityColorSchemeChanged", &onColorSchemeChanged);
}

void StubPlatformTheme::notifyPlatformThemeChanged()
{
    m_platformThemeChanged.notify();
}

void StubPlatformTheme::startListening()
{
    if (s_listeningTheme == this) {
        return;
    }

    emscripten::val query = darkSchemeQuery();
    if (query.isUndefined()) {
        return;
    }

    query.call<void>("addEventListener", std::string("change"), emscripten::val::module_property("parityColorSchemeChanged"));
    listenedQuery() = query;
    s_listeningTheme = this;
}

void StubPlatformTheme::stopListening()
{
    if (s_listeningTheme != this) {
        return;
    }

    emscripten::val& query = listenedQuery();
    if (!query.isUndefined()) {
        query.call<void>("removeEventListener", std::string("change"), emscripten::val::module_property("parityColorSchemeChanged"));
    }

    query = emscripten::val::undefined();
    s_listeningTheme = nullptr;
}

bool StubPlatformTheme::isFollowSystemThemeAvailable() const
{
    return !darkSchemeQuery().isUndefined();
}

bool StubPlatformTheme::isSystemThemeDark() const
{
    emscripten::val query = darkSchemeQuery();
    return !query.isUndefined() && query["matches"].as<bool>();
}
#else
void StubPlatformTheme::startListening()
{
}

void StubPlatformTheme::stopListening()
{
}

bool StubPlatformTheme::isFollowSystemThemeAvailable() const
{
    return false;
}

bool StubPlatformTheme::isSystemThemeDark() const
{
    return false;
}
#endif

bool StubPlatformTheme::isGlobalMenuAvailable() const
{
    return false;
}

Notification StubPlatformTheme::platformThemeChanged() const
{
    return m_platformThemeChanged;
}

void StubPlatformTheme::applyPlatformStyleOnAppForTheme(const ThemeCode&)
{
}

void StubPlatformTheme::applyPlatformStyleOnWindowForTheme(QWindow*, const ThemeCode&)
{
}
