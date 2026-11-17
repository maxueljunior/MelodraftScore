/*
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * The MNX schema's id and version, which mnxdom writes into every exported document (Document.h: "version" and the
 * "schemaVersion" extension). mnxdom reads them from the schema it embeds for its validation
 * (src/validation/SchemaValidate.cpp), which also needs the JSON schema validator library; the export does not
 * validate, so the engine builds without that file and takes the same "$id" from the same schema file, read by
 * CMakeLists.txt (LEVE_MNX_SCHEMA_ID). The version is parsed from it as SchemaValidate.cpp does.
 */
#include <charconv>
#include <cstdlib>
#include <string>

#include "mnxdom.h"

namespace mnx {
const std::string& getMnxSchemaId()
{
    static const std::string schemaId = LEVE_MNX_SCHEMA_ID;
    return schemaId;
}

int getMnxSchemaVersion()
{
    static const int version = [] {
        const std::string& schemaId = getMnxSchemaId();
        const size_t slashPos = schemaId.find_last_of('/');
        const size_t start = (slashPos == std::string::npos) ? 0 : slashPos + 1;
        int value = 0;
        const char* last = schemaId.data() + schemaId.size();
        const auto parseResult = std::from_chars(schemaId.data() + start, last, value);
        if (start >= schemaId.size() || parseResult.ec != std::errc {} || parseResult.ptr != last) {
            std::abort(); // (SchemaValidate.cpp throws; the engine has no exceptions)
        }
        return value;
    }();
    return version;
}
}
