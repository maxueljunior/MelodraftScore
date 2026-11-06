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
#ifndef MU_APPSHELL_SHIFTEDKEYSHORTCUTS_H
#define MU_APPSHELL_SHIFTEDKEYSHORTCUTS_H

#include <QObject>

#include "modularity/ioc.h"
#include "shortcuts/ishortcutsregister.h"
#include "shortcuts/ishortcutscontroller.h"

namespace mu::appshell {
// parity overlay (item 5c): shortcuts of Shift and a symbol key, such as Shift+- (add-melisma), Shift+,
// and Shift+. (crescendo, diminuendo) and Shift+; (previous beat of a chord symbol).
// The browser gives the character typed ("_" for Shift+-), so Qt for WebAssembly sees Shift+_, which
// matches no shortcut. On the desktop Qt also tries the key without Shift (QKeyMapper::possibleKeys,
// from the keyboard layout), and finds Shift+-. Qt for WebAssembly has no such list, so a key press
// that no shortcut took gets a second try here, with the unshifted character of the same key, which
// the page knows (distr/keybase.js), and only when the focused item does not want the key itself
// (the same ShortcutOverride check Qt makes before a shortcut).
class ShiftedKeyShortcuts : public QObject, public muse::Contextable
{
    muse::ContextInject<muse::shortcuts::IShortcutsRegister> shortcutsRegister = { this };
    muse::ContextInject<muse::shortcuts::IShortcutsController> shortcutsController = { this };

public:
    ShiftedKeyShortcuts(const muse::modularity::ContextPtr& iocCtx)
        : muse::Contextable(iocCtx) {}

    bool eventFilter(QObject* watched, QEvent* event) override;
};
}

#endif // MU_APPSHELL_SHIFTEDKEYSHORTCUTS_H
