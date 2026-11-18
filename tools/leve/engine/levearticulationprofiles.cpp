/*
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * See levearticulationprofiles.h. Each function follows the one of the same name in MuseScore's
 * src/framework/mpe/internal/articulationprofilesrepository.cpp.
 */
#include "levearticulationprofiles.h"

#include "global/io/ifilesystem.h"
#include "global/modularity/ioc.h"
#include "global/serialization/json.h"

#include "mpe/internal/articulationstringutils.h"

#include "log.h"

using namespace muse;
using namespace muse::mpe;
using namespace leve;

static const std::map<ArticulationFamily, io::path_t> DEFAULT_ARTICULATION_PROFILES =
{
    { ArticulationFamily::Keyboards, io::path_t(":/mpe/resources/general_keyboard_articulations_profile.json") },
    { ArticulationFamily::Strings, io::path_t(":/mpe/resources/general_strings_articulations_profile.json") },
    { ArticulationFamily::Winds, io::path_t(":/mpe/resources/general_winds_articulations_profile.json") },
    { ArticulationFamily::Percussions, io::path_t(":/mpe/resources/general_percussion_articulations_profile.json") },
    { ArticulationFamily::Voices, io::path_t(":/mpe/resources/general_voice_articulations_profile.json") }
};

static const std::string SUPPORTED_FAMILIES = "supportedFamilies";
static const std::string PATTERNS_KEY = "patterns";
static const std::string PATTERN_POS_KEY = "patternPosition";
static const std::string OFFSET_POS_KEY = "offsetPosition";
static const std::string OFFSET_VAL_KEY = "offsetValue";

// Arrangement
static const std::string ARRANGEMENT_PATTERN_KEY = "arrangementPattern";
static const std::string DURATION_FACTOR_KEY = "durationFactor";
static const std::string TIMESTAMP_OFFSET_KEY = "timestampOffset";

// Pitch
static const std::string PITCH_PATTERN_KEY = "pitchPattern";
static const std::string PITCH_OFFSETS_KEY = "pitchOffsets";

// Expression
static const std::string EXPRESSION_PATTERN = "expressionPattern";
static const std::string DYNAMIC_OFFSETS_KEY = "dynamicOffsets";

std::vector<std::string> LeveArticulationProfiles::files()
{
    std::vector<std::string> result;
    for (const auto& pair : DEFAULT_ARTICULATION_PROFILES) {
        result.push_back(pair.second.toStdString().substr(2));
    }
    return result;
}

ArticulationsProfilePtr LeveArticulationProfiles::createNew() const
{
    return std::make_shared<ArticulationsProfile>();
}

ArticulationsProfilePtr LeveArticulationProfiles::defaultProfile(const ArticulationFamily family) const
{
    auto search = m_defaultProfiles.find(family);

    if (search != m_defaultProfiles.cend()) {
        return search->second;
    }

    auto pathSearch = DEFAULT_ARTICULATION_PROFILES.find(family);

    if (pathSearch == DEFAULT_ARTICULATION_PROFILES.cend()) {
        LOGE() << "Unable to find path for undefined articulations family";
        return nullptr;
    }

    ArticulationsProfilePtr result = loadProfile(pathSearch->second);
    m_defaultProfiles.emplace(family, result);

    return result;
}

ArticulationsProfilePtr LeveArticulationProfiles::loadProfile(const io::path_t& path) const
{
    std::shared_ptr<io::IFileSystem> fileSystem = modularity::globalIoc()->resolve<io::IFileSystem>("leve");
    RetVal<ByteArray> fileReading = fileSystem->readFile(path);

    if (!fileReading.ret) {
        LOGE() << "Unable to read profile, path: " << path;
        return nullptr;
    }

    std::string err;
    JsonDocument file = JsonDocument::fromJson(fileReading.val, &err);
    if (!err.empty()) {
        LOGE() << err;
        return nullptr;
    }

    ArticulationsProfilePtr result = std::make_shared<ArticulationsProfile>();

    JsonObject rootObj = file.rootObject();

    JsonArray families = rootObj.value(SUPPORTED_FAMILIES).toArray();
    result->supportedFamilies.reserve(families.size());
    for (size_t i = 0; i < families.size(); ++i) {
        result->supportedFamilies.push_back(articulationFamilyFromString(families.at(i).toStdString()));
    }

    JsonObject articulationPatterns = rootObj.value(PATTERNS_KEY).toObject();

    for (const std::string& key : articulationPatterns.keys()) {
        result->setPattern(articulationTypeFromString(key),
                           patternsScopeFromJson(articulationPatterns.value(key).toArray()));
    }

    return result;
}

void LeveArticulationProfiles::saveProfile(const io::path_t&, const ArticulationsProfilePtr)
{
    NOT_SUPPORTED;
}

async::Channel<io::path_t> LeveArticulationProfiles::profileChanged() const
{
    return m_profileChanged;
}

ArticulationPattern LeveArticulationProfiles::patternsScopeFromJson(const JsonArray& array) const
{
    ArticulationPattern result;

    for (size_t i = 0; i < array.size(); ++i) {
        JsonObject patternObj = array.at(i).toObject();

        duration_percentage_t position = patternObj.value(PATTERN_POS_KEY).toInt();
        ArrangementPattern arrangementPattern = arrangementPatternFromJson(patternObj.value(ARRANGEMENT_PATTERN_KEY).toObject());
        PitchPattern pitchPattern = pitchPatternFromJson(patternObj.value(PITCH_PATTERN_KEY).toObject());
        ExpressionPattern expressionPattern = expressionPatternFromJson(patternObj.value(EXPRESSION_PATTERN).toObject());

        ArticulationPatternSegment articulation;
        articulation.arrangementPattern = std::move(arrangementPattern);
        articulation.pitchPattern = std::move(pitchPattern);
        articulation.expressionPattern = std::move(expressionPattern);

        result.emplace(position, std::move(articulation));
    }

    return result;
}

ArrangementPattern LeveArticulationProfiles::arrangementPatternFromJson(const JsonObject& obj) const
{
    ArrangementPattern result;

    result.durationFactor = obj.value(DURATION_FACTOR_KEY).toInt();
    result.timestampOffset = obj.value(TIMESTAMP_OFFSET_KEY).toInt();

    return result;
}

PitchPattern LeveArticulationProfiles::pitchPatternFromJson(const JsonObject& obj) const
{
    PitchPattern result;

    JsonArray offsets = obj.value(PITCH_OFFSETS_KEY).toArray();

    for (size_t i = 0; i < offsets.size(); ++i) {
        JsonObject offsetObj = offsets.at(i).toObject();
        result.pitchOffsetMap.emplace(offsetObj.value(OFFSET_POS_KEY).toInt(),
                                      offsetObj.value(OFFSET_VAL_KEY).toInt());
    }

    return result;
}

ExpressionPattern LeveArticulationProfiles::expressionPatternFromJson(const JsonObject& obj) const
{
    ExpressionPattern result;

    JsonArray offsets = obj.value(DYNAMIC_OFFSETS_KEY).toArray();

    for (size_t i = 0; i < offsets.size(); ++i) {
        JsonObject offsetObj = offsets.at(i).toObject();
        result.dynamicOffsetMap.emplace(offsetObj.value(OFFSET_POS_KEY).toInt(),
                                        offsetObj.value(OFFSET_VAL_KEY).toInt());
    }

    return result;
}
