/*
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * The settings of the importers that have them, other than MusicXML (levemusicxmlconfiguration.h), and MEI's
 * export options.
 * The values are the desktop app's defaults, without Qt's settings store:
 * MEI from src/importexport/mei/internal/meiconfiguration.cpp, MIDI from src/importexport/midi/internal/
 * midiconfiguration.cpp, Overture from src/importexport/ove/internal/oveconfiguration.cpp, MNX from
 * src/importexport/mnx/internal/mnxconfiguration.cpp. Guitar Pro uses upstream's own GuitarProConfiguration, which keeps no settings (both
 * options are off unless the command line sets them).
 */
#pragma once

#include <algorithm>

#include "importexport/mei/imeiconfiguration.h"
#include "importexport/midi/imidiconfiguration.h"
#include "importexport/ove/ioveconfiguration.h"
#include "importexport/mnx/imnxconfiguration.h"
#include "engraving/types/constants.h"

namespace leve {
class LeveMeiConfiguration : public mu::iex::mei::IMeiConfiguration
{
public:
    //! Preferences > Import's "Import MEI layout" (item L4e, leve_set_import_option); on by default, as in the app.
    bool meiImportLayout() const override { return m_importLayout; }
    void setMeiImportLayout(bool value) override { m_importLayout = value; }
    muse::async::Channel<bool> meiImportLayoutChanged() const override { return m_changed; }

    //! File > Export's MEI options ("Include page and system breaks", "Use MuseScore element IDs"), which
    //! leve_export sets for each export; the defaults are the app's.
    bool meiExportLayout() const override { return m_exportLayout; }
    void setMeiExportLayout(bool value) override { m_exportLayout = value; }

    bool meiUseMuseScoreIds() const override { return m_useMuseScoreIds; }
    void setMeiUseMuseScoreIds(bool value) override { m_useMuseScoreIds = value; }

private:
    muse::async::Channel<bool> m_changed;
    bool m_importLayout = true;
    bool m_exportLayout = true;
    bool m_useMuseScoreIds = false;
};

//! MIDI (item L4a). Preferences > Import's "Shortest note" (a 16th, in ticks) and "Round tempo" (on), which the
//! importer reads; the export's two options come with each export (leve_export), as the export dialog gives them.
class LeveMidiConfiguration : public mu::iex::midi::IMidiImportExportConfiguration
{
public:
    int midiShortestNote() const override { return m_shortestNote; }
    void setMidiShortestNote(int ticks) override { m_shortestNote = ticks; }
    muse::async::Channel<int> midiShortestNoteChanged() const override { return m_shortestNoteChanged; }

    bool roundTempo() const override { return m_roundTempo; }
    void setRoundTempo(bool round) override { m_roundTempo = round; }
    muse::async::Channel<bool> roundTempoChanged() const override { return m_roundTempoChanged; }

    //! Only the desktop's command line gives a file of import operations (-M).
    void setMidiImportOperationsFile(const std::optional<muse::io::path_t>&) const override {}

    bool isExpandRepeats() const override { return m_expandRepeats; }
    void setExpandRepeats(bool expand) override { m_expandRepeats = expand; }

    bool isMidiExportRpns() const override { return m_exportRpns; }
    void setIsMidiExportRpns(bool exportRpns) override { m_exportRpns = exportRpns; }

private:
    muse::async::Channel<int> m_shortestNoteChanged;
    muse::async::Channel<bool> m_roundTempoChanged;
    int m_shortestNote = mu::engraving::Constants::DIVISION / 4;
    bool m_roundTempo = true;
    bool m_expandRepeats = true;
    bool m_exportRpns = true;
};

//! Overture (item L4b4). Preferences > Import's "Overture import character set", GBK by default, as the app's
//! (src/importexport/ove/internal/oveconfiguration.cpp, which keeps it in Qt's settings). The importer decodes its
//! texts with it (levetextcodec.h).
class LeveOveConfiguration : public mu::iex::ove::IOveConfiguration
{
public:
    std::string importOvertureCharset() const override { return m_charset; }
    void setImportOvertureCharset(const std::string& charset) override { m_charset = charset; }
    muse::async::Channel<std::string> importOvertureCharsetChanged() const override { return m_changed; }

private:
    muse::async::Channel<std::string> m_changed;
    std::string m_charset = "GBK";
};

//! MNX (item L4c). Preferences > Import's "Require exact schema validation" (on), which the reader reads: off, a file
//! that does not validate against the MNX schema still opens when its document root is valid. The export's options
//! come with each export (leve_export, levemnx.cpp); they are kept here only because the interface has them.
class LeveMnxConfiguration : public mu::iex::mnxio::IMnxConfiguration
{
public:
    int mnxIndentSpaces() const override { return m_indentSpaces; }
    void setMnxIndentSpaces(int value) override { m_indentSpaces = std::clamp(value, -1, 8); }

    bool mnxExportBeams() const override { return m_exportBeams; }
    void setMnxExportBeams(bool value) override { m_exportBeams = value; }

    bool mnxExportRestPositions() const override { return m_exportRestPositions; }
    void setMnxExportRestPositions(bool value) override { m_exportRestPositions = value; }

    bool mnxRequireExactSchemaValidation() const override { return m_requireExactSchemaValidation; }
    void setMnxRequireExactSchemaValidation(bool value) override { m_requireExactSchemaValidation = value; }

private:
    int m_indentSpaces = 4;
    bool m_exportBeams = true;
    bool m_exportRestPositions = false;
    bool m_requireExactSchemaValidation = true;
};
}
