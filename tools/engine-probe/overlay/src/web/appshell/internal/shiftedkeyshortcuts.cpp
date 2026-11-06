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
#include "shiftedkeyshortcuts.h"

#include <QCoreApplication>
#include <QGuiApplication>
#include <QKeyEvent>
#include <QKeySequence>

#ifdef Q_OS_WASM
#include <emscripten/val.h>
#endif

#include "log.h"

using namespace mu::appshell;

// The unshifted character of the last key pressed, from the page (distr/keybase.js), or none.
static QChar unshiftedCharOfLastKey()
{
#ifdef Q_OS_WASM
    emscripten::val fn = emscripten::val::global("parityKeyBase");
    if (fn.typeOf().as<std::string>() != "function") {
        return QChar();
    }
    const QString base = QString::fromStdString(fn().as<std::string>());
    return base.size() == 1 ? base.at(0) : QChar();
#else
    return QChar();
#endif
}

static std::string portableText(const QKeyCombination& combination)
{
    return QKeySequence(combination).toString(QKeySequence::PortableText).toStdString();
}

bool ShiftedKeyShortcuts::eventFilter(QObject* watched, QEvent* event)
{
    // A key press reaches the window first, after the shortcuts had their try, and the item after that.
    if (event->type() != QEvent::KeyPress || !watched->isWindowType()) {
        return false;
    }

    const QKeyEvent* keyEvent = static_cast<const QKeyEvent*>(event);
    const Qt::KeyboardModifiers modifiers = keyEvent->modifiers() & ~Qt::KeypadModifier;
    const int key = keyEvent->key();
    if (!(modifiers & Qt::ShiftModifier) || key == 0 || key >= Qt::Key_Escape || (key >= Qt::Key_A && key <= Qt::Key_Z)) {
        return false;
    }

    const QChar base = unshiftedCharOfLastKey().toUpper();
    if (base.isNull() || base.unicode() == key) {
        return false;
    }

    const std::string typed = portableText(QKeyCombination(modifiers, Qt::Key(key)));
    const std::string unshifted = portableText(QKeyCombination(modifiers, Qt::Key(base.unicode())));
    if (!shortcutsRegister() || !shortcutsController() || !shortcutsRegister()->active()
        || shortcutsRegister()->isRegistered(typed) || !shortcutsRegister()->isRegistered(unshifted)) {
        return false;
    }

    // As before a shortcut: the focused item may want the key itself (a text field, or a text being
    // edited that takes "_").
    if (QObject* focus = QGuiApplication::focusObject()) {
        QKeyEvent shortcutOverride(QEvent::ShortcutOverride, key, keyEvent->modifiers(), keyEvent->text(),
                                   keyEvent->isAutoRepeat(), keyEvent->count());
        shortcutOverride.ignore();
        QCoreApplication::sendEvent(focus, &shortcutOverride);
        if (shortcutOverride.isAccepted()) {
            return false;
        }
    }

    LOGI() << "shortcut " << typed << " tried as " << unshifted;
    shortcutsController()->activate(unshifted);
    return true;
}
