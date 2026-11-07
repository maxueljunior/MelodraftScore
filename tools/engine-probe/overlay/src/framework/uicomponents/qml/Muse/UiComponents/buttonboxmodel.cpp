/*
 * SPDX-License-Identifier: GPL-3.0-only
 * MuseScore-CLA-applies
 *
 * MuseScore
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

#include "buttonboxmodel.h"

#include "containers.h"

#include "log.h"

#ifdef Q_OS_WASM
#include <emscripten.h>
#endif

using namespace muse::uicomponents;

#ifdef Q_OS_WASM
//! parity overlay: the desktop app picks the order of a dialog's buttons when it is built, for the
//! system it runs on (OK, Cancel and Yes, No on Windows; Cancel, OK and No, Yes on macOS and Linux).
//! The web build counts as Unix, so it always had the Linux order. Here the order follows the user's
//! system, from the browser, the same way as the "platform" tag of a new score (masterscore.cpp):
//! 0 Windows, 1 macOS, 2 Linux and anything else (Android, iOS, unknown).
static size_t webButtonLayoutIndex()
{
    static const int index = EM_ASM_INT({
        if (typeof navigator === "undefined") {
            return 2;
        }
        const name = String((navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || "");
        if (/android/i.test(navigator.userAgent || "")) {
            return 2;
        }
        if (/^win/i.test(name)) {
            return 0;
        }
        if (/^mac/i.test(name)) {
            return 1;
        }
        return 2;
    });
    return static_cast<size_t>(index);
}

#endif

ButtonBoxModel::ButtonBoxModel(QObject* parent)
    : QObject(parent), m_buttonsItems(this)
{
}

QList<int> ButtonBoxModel::load()
{
    QList<int> result;
    std::unordered_map <int, std::vector <LayoutButton*> > sortedButtons;
    int maxCustomRole = static_cast<int>(ButtonRole::CustomRole);

    const QList<QQuickItem*> buttonsItems = m_buttonsItems.list();
    for (const QQuickItem* item : buttonsItems) {
        QVariant buttonTypeVar = item->property("buttonId");
        int type = static_cast<int>(ButtonType::CustomButton);
        LayoutButton* button = nullptr;
        if (buttonTypeVar.isValid()) {
            type = buttonTypeVar.toInt();
            if (type >= static_cast<int>(ButtonType::CustomButton)) {
                button = layoutButton(item);
            } else {
                button = m_layoutButtons[static_cast<ButtonType>(type)];
            }
        } else {
            button = m_layoutButtons[static_cast<ButtonType>(type)];
        }

        IF_ASSERT_FAILED(button) {
            continue;
        }

        ButtonRole role = button->buttonRole;
        if (role >= ButtonRole::CustomRole) {
            maxCustomRole = std::max(maxCustomRole, static_cast<int>(role));
        }

        sortedButtons[role].push_back(button);
    }

    const std::vector<ButtonRole>& currentLayout = chooseButtonLayoutType();

    auto buttonsByRole = [&sortedButtons, maxCustomRole](ButtonRole buttonRole) -> std::vector<LayoutButton*> {
        bool isCustom = buttonRole == ButtonRole::CustomRole;
        if (!isCustom) {
            if (muse::contains(sortedButtons, static_cast<int>(buttonRole))) {
                return sortedButtons[buttonRole];
            }

            return {};
        }

        std::vector<LayoutButton*> buttons;
        for (int role = static_cast<int>(ButtonRole::CustomRole); role <= maxCustomRole; ++role) {
            for (LayoutButton* button : sortedButtons[role]) {
                buttons.push_back(button);
            }
        }

        return buttons;
    };

    for (ButtonRole buttonRole : currentLayout) {
        std::vector<LayoutButton*> buttons = buttonsByRole(buttonRole);

        for (LayoutButton* button : buttons) {
            result << button->buttonType;
        }
    }

    return result;
}

void ButtonBoxModel::setButtons(const QVariantList& buttons)
{
    for (const QVariant& buttonTypeVar : buttons) {
        LayoutButton* button = m_layoutButtons[ButtonType(buttonTypeVar.toInt())];
        emit addButton(button->text, button->buttonType, button->buttonRole, button->isAccent, button->isLeftSide);
    }
}

const std::vector <ButtonBoxModel::ButtonRole>& ButtonBoxModel::chooseButtonLayoutType()
{
    size_t index = 0;
    if (m_buttonLayout != ButtonLayout::UnknownLayout) {
        index = static_cast<size_t>(m_buttonLayout);
    } else {
#if defined (Q_OS_WASM)
        index = webButtonLayoutIndex();
#elif defined (Q_OS_MACOS)
        index = 1;
#elif defined (Q_OS_LINUX) || defined (Q_OS_UNIX) || defined(Q_OS_FREEBSD)
        index = 2;
#endif
    }

    IF_ASSERT_FAILED(index < buttonRoleLayouts.size()) {
        index = 0;
    }

    return buttonRoleLayouts[index];
}

ButtonBoxModel::LayoutButton* ButtonBoxModel::layoutButton(const QQuickItem* item) const
{
    QString text = item->property("text").toString();
    ButtonRole role = static_cast<ButtonRole>(item->property("buttonRole").toInt());
    int type = item->property("buttonId").toInt();
    bool isAccent = item->property("accentButton").toBool();
    bool isLeftSide = item->property("isLeftSide").toBool();

    return new LayoutButton(text, type, role, isAccent, isLeftSide);
}

ButtonBoxModel::ButtonLayout ButtonBoxModel::buttonLayout() const
{
    return m_buttonLayout;
}

void ButtonBoxModel::setButtonLayout(ButtonLayout newButtonLayout)
{
    if (m_buttonLayout == newButtonLayout) {
        return;
    }
    m_buttonLayout = newButtonLayout;
    emit buttonLayoutChanged();

    emit reloadRequested();
}

QQmlListProperty<QQuickItem> ButtonBoxModel::buttonsItems()
{
    return m_buttonsItems.property();
}
