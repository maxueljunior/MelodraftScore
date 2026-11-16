/*
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * The settings of the importers that have them, other than MusicXML (levemusicxmlconfiguration.h).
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

    bool meiExportLayout() const override { return true; }
    void setMeiExportLayout(bool) override {}

    bool meiUseMuseScoreIds() const override { return false; }
    void setMeiUseMuseScoreIds(bool) override {}

private:
    muse::async::Channel<bool> m_changed;
};
}
