/*
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * MNX's writer (items L6d and L4c): NotationMnxWriter::write (src/importexport/mnx/internal/notationmnxwriter.cpp)
 * without the notation module, with the export dialog's options given by leve_export instead of the app's settings:
 * "JSON indent" (`option`, -1 for no line breaks), and "Export beams" (bit 0 of `option2`) and "Export rest
 * positions" (bit 1). Built in the MNX module, with C++ exceptions (CMakeLists.txt): where mnxdom or the exporter
 * throws, the export fails, as the desktop's writer reports it.
 */
#include <exception>
#include <string>

#include "importexport/mnx/internal/export/mnxexporter.h"

#include "engraving/dom/score.h"
#include "io/iodevice.h"
#include "types/bytearray.h"
#include "log.h"

namespace leve {
bool writeMnx(mu::engraving::Score* score, const std::string&, muse::io::IODevice* out, int option, int option2)
{
    mu::iex::mnxio::MnxExporter exporter(score, (option2 & 1) != 0, (option2 & 2) != 0);
    try {
        if (!exporter.exportMnx()) {
            return false;
        }
        const std::string json = option >= 0 ? exporter.mnxDocument().root()->dump(option) : exporter.mnxDocument().root()->dump();
        out->write(muse::ByteArray::fromRawData(json.data(), json.size()));
        return true;
    } catch (const std::exception& ex) {
        LOGE() << muse::String::fromStdString(ex.what());
        return false;
    }
}
}
