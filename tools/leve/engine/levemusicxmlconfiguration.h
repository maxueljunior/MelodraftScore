/*
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * The MusicXML settings of the light version. The values are the desktop app's defaults
 * (src/importexport/musicxml/internal/musicxmlconfiguration.cpp), without Qt's settings store.
 */
#pragma once

#include "importexport/musicxml/imusicxmlconfiguration.h"

namespace leve {
class LeveMusicXmlConfiguration : public mu::iex::musicxml::IMusicXmlConfiguration
{
public:
    bool importBreaks() const override { return true; }
    void setImportBreaks(bool) override {}
    muse::async::Channel<bool> importBreaksChanged() const override { return m_changed; }

    bool importLayout() const override { return true; }
    void setImportLayout(bool) override {}
    muse::async::Channel<bool> importLayoutChanged() const override { return m_changed; }

    bool exportLayout() const override { return true; }
    void setExportLayout(bool) override {}

    bool exportMu3Compat() const override { return false; }
    void setExportMu3Compat(bool) override {}

    MusicXmlExportBreaksType exportBreaksType() const override { return MusicXmlExportBreaksType::All; }
    void setExportBreaksType(MusicXmlExportBreaksType) override {}

    bool exportInvisibleElements() const override { return false; }
    void setExportInvisibleElements(bool) override {}

    bool needUseDefaultFont() const override { return false; }
    void setNeedUseDefaultFont(bool) override {}
    muse::async::Channel<bool> needUseDefaultFontChanged() const override { return m_changed; }
    void setNeedUseDefaultFontOverride(std::optional<bool>) override {}

    bool needAskAboutApplyingNewStyle() const override { return false; }
    void setNeedAskAboutApplyingNewStyle(bool) override {}
    muse::async::Channel<bool> needAskAboutApplyingNewStyleChanged() const override { return m_changed; }

    bool inferTextType() const override { return false; }
    void setInferTextType(bool) override {}
    muse::async::Channel<bool> inferTextTypeChanged() const override { return m_changed; }
    void setInferTextTypeOverride(std::optional<bool>) override {}

private:
    muse::async::Channel<bool> m_changed;
};
}
