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
#include "webpagetheme.h"

#include <QColor>
#include <QJsonDocument>
#include <QJsonObject>

#ifdef Q_OS_WASM
#include <emscripten/val.h>
#endif

#include "log.h"

using namespace mu::appshell;
using namespace muse::ui;

WebPageTheme& WebPageTheme::instance()
{
    static WebPageTheme self;
    return self;
}

void WebPageTheme::init()
{
    uiConfiguration()->currentThemeChanged().onNotify(this, [this]() {
        tellPage();
    });
    tellPage();
}

static QString colorName(const QVariant& value)
{
    QColor color = value.typeId() == QMetaType::QColor ? value.value<QColor>() : QColor::fromString(value.toString());
    return color.isValid() ? color.name(QColor::HexRgb) : QString();
}

QString WebPageTheme::themeJson() const
{
    const ThemeInfo& theme = uiConfiguration()->currentTheme();
    QJsonObject json;
    json["code"] = QString::fromStdString(theme.codeKey);
    const std::pair<const char*, ThemeStyleKey> colors[] = {
        { "backgroundPrimary", BACKGROUND_PRIMARY_COLOR },
        { "backgroundSecondary", BACKGROUND_SECONDARY_COLOR },
        { "popupBackground", POPUP_BACKGROUND_COLOR },
        { "accent", ACCENT_COLOR },
        { "stroke", STROKE_COLOR },
        { "button", BUTTON_COLOR },
        { "fontPrimary", FONT_PRIMARY_COLOR },
        { "link", LINK_COLOR },
    };
    for (const auto& [name, key] : colors) {
        json[name] = colorName(theme.values.value(key));
    }
    const std::pair<const char*, ThemeStyleKey> numbers[] = {
        { "borderWidth", BORDER_WIDTH },
        { "buttonOpacityNormal", BUTTON_OPACITY_NORMAL },
        { "buttonOpacityHit", BUTTON_OPACITY_HIT },
    };
    for (const auto& [name, key] : numbers) {
        json[name] = theme.values.value(key).toDouble();
    }
    return QString::fromUtf8(QJsonDocument(json).toJson(QJsonDocument::Compact));
}

void WebPageTheme::tellPage()
{
    const QString json = themeJson();
    LOGI() << "[web] page theme: " << json.toStdString();
#ifdef Q_OS_WASM
    emscripten::val fn = emscripten::val::global("notaviaPageTheme");
    if (fn.isUndefined() || fn.isNull()) {
        return;
    }
    fn(json.toStdString());
#endif
}
