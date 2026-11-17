/*
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * The settings of the importers that have them, other than MusicXML (levemusicxmlconfiguration.h), and MEI's
 * export options.
 * The values are the desktop app's defaults, without Qt's settings store:
 * MEI from src/importexport/mei/internal/meiconfiguration.cpp. Guitar Pro uses upstream's own
 * GuitarProConfiguration, which keeps no settings (both options are off unless the command line sets them).
 */
#pragma once

#include "importexport/mei/imeiconfiguration.h"

namespace leve {
class LeveMeiConfiguration : public mu::iex::mei::IMeiConfiguration
{
public:
    bool meiImportLayout() const override { return true; }
    void setMeiImportLayout(bool) override {}
    muse::async::Channel<bool> meiImportLayoutChanged() const override { return m_changed; }

    //! File > Export's MEI options ("Include page and system breaks", "Use MuseScore element IDs"), which
    //! leve_export sets for each export; the defaults are the app's.
    bool meiExportLayout() const override { return m_exportLayout; }
    void setMeiExportLayout(bool value) override { m_exportLayout = value; }

    bool meiUseMuseScoreIds() const override { return m_useMuseScoreIds; }
    void setMeiUseMuseScoreIds(bool value) override { m_useMuseScoreIds = value; }

private:
    muse::async::Channel<bool> m_changed;
    bool m_exportLayout = true;
    bool m_useMuseScoreIds = false;
};
}
