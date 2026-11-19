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
    //! The import settings are Preferences > Import's (item L4e), which the page gives before each import
    //! (leve_set_import_option); the defaults are the app's.
    bool importBreaks() const override { return m_importBreaks; }
    void setImportBreaks(bool value) override { m_importBreaks = value; }
    muse::async::Channel<bool> importBreaksChanged() const override { return m_changed; }

    bool importLayout() const override { return m_importLayout; }
    void setImportLayout(bool value) override { m_importLayout = value; }
    muse::async::Channel<bool> importLayoutChanged() const override { return m_changed; }

    //! The export settings change with the export dialog's "Layout" choice, as in the desktop app (ExportDialogModel).
    bool exportLayout() const override { return m_exportLayout; }
    void setExportLayout(bool value) override { m_exportLayout = value; }

    bool exportMu3Compat() const override { return false; }
    void setExportMu3Compat(bool) override {}

    MusicXmlExportBreaksType exportBreaksType() const override { return m_exportBreaks; }
    void setExportBreaksType(MusicXmlExportBreaksType value) override { m_exportBreaks = value; }

    bool exportInvisibleElements() const override { return false; }
    void setExportInvisibleElements(bool) override {}

    //! "Apply default typeface (Edwin) to imported scores" (import/compatibility/apply_edwin_for_xml).
    bool needUseDefaultFont() const override { return m_needUseDefaultFont; }
    void setNeedUseDefaultFont(bool value) override { m_needUseDefaultFont = value; }
    muse::async::Channel<bool> needUseDefaultFontChanged() const override { return m_changed; }
    void setNeedUseDefaultFontOverride(std::optional<bool>) override {}

    bool needAskAboutApplyingNewStyle() const override { return false; }
    void setNeedAskAboutApplyingNewStyle(bool) override {}
    muse::async::Channel<bool> needAskAboutApplyingNewStyleChanged() const override { return m_changed; }

    //! Off, as in the desktop app; MuseScore's importer tests turn it on (leve_set_musicxml_infer_text_type).
    bool inferTextType() const override { return m_inferTextType; }
    void setInferTextType(bool value) override { m_inferTextType = value; }
    muse::async::Channel<bool> inferTextTypeChanged() const override { return m_changed; }
    void setInferTextTypeOverride(std::optional<bool>) override {}

private:
    muse::async::Channel<bool> m_changed;
    bool m_importBreaks = true;
    bool m_importLayout = true;
    bool m_needUseDefaultFont = false;
    bool m_exportLayout = true;
    bool m_inferTextType = false;
    MusicXmlExportBreaksType m_exportBreaks = MusicXmlExportBreaksType::All;
};
}
