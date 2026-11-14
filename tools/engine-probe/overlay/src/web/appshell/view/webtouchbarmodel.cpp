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
#include "webtouchbarmodel.h"

#include <algorithm>

#include <QKeySequence>

#include <qpa/qwindowsysteminterface.h>

#include "log.h"

using namespace mu::appshell;

WebTouchBarModel::WebTouchBarModel(QObject* parent)
    : QObject(parent)
{
}

bool WebTouchBarModel::isOpen() const
{
    return qEnvironmentVariableIntValue("NOTAVIA_TOUCH_BAR") == 1;
}

int WebTouchBarModel::pageBarWidth() const
{
    return std::max(0, qEnvironmentVariableIntValue("NOTAVIA_PAGE_BAR"));
}

void WebTouchBarModel::pressKey(int key, int modifiers, const QString& text)
{
    const Qt::KeyboardModifiers mods = Qt::KeyboardModifiers(modifiers);

    LOGI() << "touch bar key: " << QKeySequence(QKeyCombination(mods, Qt::Key(key))).toString(QKeySequence::PortableText);

    // As QWasmWindow::processKey: no window, so Qt takes the focus window, as for a key of the keyboard
    QWindowSystemInterface::handleKeyEvent(nullptr, QEvent::KeyPress, key, mods, text);
    QWindowSystemInterface::handleKeyEvent(nullptr, QEvent::KeyRelease, key, mods, text);
}
