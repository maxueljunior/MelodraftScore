/*
 * SPDX-License-Identifier: GPL-3.0-only
 * MuseScore-Studio-CLA-applies
 *
 * MuseScore Studio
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

#include <QString>

#include "async/asyncable.h"
#include "modularity/ioc.h"
#include "ui/iuiconfiguration.h"

namespace mu::appshell {
//! parity overlay (lote N of docs/TABLET.md, touch screens only): the page's own parts on a touch screen (its two
//! buttons at the end of the menu bar row, its menu, and the dialogs' title bars, which Qt draws in the page) take the
//! app's theme. The page has no theme of its own: it is told the current theme's colours (the code, and the values of
//! IUiConfiguration::currentTheme that it paints with) when the app starts and each time the theme changes
//! (Preferences > Appearance, also while that page is open, and back on Cancel), by calling the page's
//! notaviaPageTheme(json) (site/index.html, distr/touchinput.js). A desktop screen is not told: its page bar stays
//! as it is.
class WebPageTheme : public muse::async::Asyncable
{
    muse::GlobalInject<muse::ui::IUiConfiguration> uiConfiguration;

public:
    static WebPageTheme& instance();

    void init();

    //! The current theme as the page reads it: {"code": ..., "backgroundPrimary": "#rrggbb", ..., "borderWidth": 1, ...}
    QString themeJson() const;

private:
    void tellPage();
};
}
