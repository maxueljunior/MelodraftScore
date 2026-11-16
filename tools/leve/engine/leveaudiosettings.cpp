/*
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * See leveaudiosettings.h. Each function names the one of the desktop app it follows.
 */
#include "leveaudiosettings.h"

#include <cmath>
#include <cstdlib>
#include <limits>

#include "global/containers.h"
#include "global/serialization/json.h"

#include "audio/common/audioutils.h"

#include "log.h"

using namespace muse;
using namespace muse::audio;
using namespace mu::engraving;

namespace {
//! PlaybackConfiguration: the profile names
const String BASIC_PROFILE_NAME(u"MuseScore Basic");
const String MUSESOUNDS_PROFILE_NAME(u"MuseSounds");
const String COMPAT_MUSESOUNDS_PROFILE_NAME(u"Muse Sounds");

//! What Qt gives for a value of another type or a missing one, where MuseScore's reader differs.

//! QJsonValue::toBool: false unless it is a boolean (MuseScore's reader would also read a number or a text).
bool qtBool(const JsonValue& value)
{
    return value.isBool() && value.toBool();
}

//! QJsonValue::toInt: the number when it is a whole number an int holds, else 0.
int qtInt(const JsonValue& value)
{
    if (!value.isNumber()) {
        return 0;
    }
    const double d = value.toDouble();
    if (d != std::floor(d) || d < std::numeric_limits<int>::min() || d > std::numeric_limits<int>::max()) {
        return 0;
    }
    return static_cast<int>(d);
}

//! QJsonValue::toVariant().toFloat(): a number, a boolean as 1 or 0, a text that reads as a number, else 0.
float qtVariantFloat(const JsonValue& value)
{
    if (value.isNumber()) {
        return static_cast<float>(value.toDouble());
    }
    if (value.isBool()) {
        return value.toBool() ? 1.f : 0.f;
    }
    if (value.isString()) {
        bool ok = false;
        const float f = value.toString().toFloat(&ok);
        return ok ? f : 0.f;
    }
    return 0.f;
}

//! QString to muse::ID (ID(const QString&): QString::toULongLong, 0 when it is not a number)
ID qtId(const String& text)
{
    const std::string s = text.toStdString();
    if (s.empty()) {
        return ID();
    }
    char* end = nullptr;
    const unsigned long long n = std::strtoull(s.c_str(), &end, 10);
    if (!end || *end != '\0' || s[0] == '-') {
        return ID();
    }
    return ID(static_cast<uint64_t>(n));
}

//! QByteArray::fromBase64, in its default mode: the standard alphabet, other characters skipped, '=' ends it.
std::string fromBase64(const std::string& text)
{
    std::string result;
    unsigned int buffer = 0;
    int bits = 0;
    for (const char c : text) {
        int v;
        if (c >= 'A' && c <= 'Z') {
            v = c - 'A';
        } else if (c >= 'a' && c <= 'z') {
            v = c - 'a' + 26;
        } else if (c >= '0' && c <= '9') {
            v = c - '0' + 52;
        } else if (c == '+') {
            v = 62;
        } else if (c == '/') {
            v = 63;
        } else if (c == '=') {
            break;
        } else {
            continue;
        }
        buffer = (buffer << 6) | static_cast<unsigned int>(v);
        bits += 6;
        if (bits >= 8) {
            bits -= 8;
            result.push_back(static_cast<char>((buffer >> bits) & 0xFF));
        }
    }
    return result;
}

//! ProjectAudioSettings::resourceTypeFromString
AudioResourceType resourceTypeFromString(const String& string)
{
    for (const auto& pair : RESOURCE_TYPE_MAP) {
        if (pair.second == string) {
            return pair.first;
        }
    }
    return AudioResourceType::Undefined;
}

//! ProjectAudioSettings::attributesFromJson
AudioResourceAttributes attributesFromJson(const JsonObject& object)
{
    AudioResourceAttributes result;
    for (const std::string& key : object.keys()) {
        result.emplace(String::fromStdString(key), object.value(key).toString());
    }
    return result;
}

//! ProjectAudioSettings::resourceMetaFromJson
AudioResourceMeta resourceMetaFromJson(const JsonObject& object)
{
    AudioResourceMeta result;
    result.id = object.value("id").toString().toStdString();
    result.hasNativeEditorSupport = qtBool(object.value("hasNativeEditorSupport"));
    result.vendor = object.value("vendor").toString().toStdString();
    result.type = resourceTypeFromString(object.value("type").toString());
    result.attributes = attributesFromJson(object.value("attributes").toObject());
    return result;
}

//! ProjectAudioSettings::unitConfigFromJson
AudioUnitConfig unitConfigFromJson(const JsonObject& object)
{
    AudioUnitConfig result;
    for (const std::string& key : object.keys()) {
        result.emplace(key, fromBase64(object.value(key).toString().toStdString()));
    }
    return result;
}

//! ProjectAudioSettings::fxParamsFromJson
AudioFxParams fxParamsFromJson(const JsonObject& object)
{
    AudioFxParams result;
    result.active = qtBool(object.value("active"));
    result.chainOrder = static_cast<AudioFxChainOrder>(qtInt(object.value("chainOrder")));
    result.resourceMeta = resourceMetaFromJson(object.value("resourceMeta").toObject());
    result.configuration = unitConfigFromJson(object.value("unitConfiguration").toObject());
    result.categories = audioFxCategoriesFromString(result.resourceMeta.attributeVal(CATEGORIES_ATTRIBUTE));
    return result;
}

//! ProjectAudioSettings::fxChainFromJson (the key is read with QString::toInt: 0 when it is not a number)
AudioFxChain fxChainFromJson(const JsonObject& fxChainObject)
{
    AudioFxChain result;
    for (const std::string& key : fxChainObject.keys()) {
        AudioFxParams params = fxParamsFromJson(fxChainObject.value(key).toObject());
        bool ok = false;
        const int order = String::fromStdString(key).toInt(&ok);
        result.emplace(static_cast<AudioFxChainOrder>(ok ? order : 0), std::move(params));
    }
    return result;
}

//! ProjectAudioSettings::auxSendParamsFromJson
AuxSendParams auxSendParamsFromJson(const JsonObject& object)
{
    AuxSendParams result;
    result.signalAmount = qtVariantFloat(object.value("signalAmount"));
    result.active = qtBool(object.value("active"));
    return result;
}

//! ProjectAudioSettings::auxSendsFromJson
AuxSendsParams auxSendsFromJson(const JsonArray& objectList)
{
    AuxSendsParams result;
    for (size_t i = 0; i < objectList.size(); ++i) {
        result.emplace_back(auxSendParamsFromJson(objectList.at(i).toObject()));
    }
    return result;
}

//! ProjectAudioSettings::inputParamsFromJson
AudioInputParams inputParamsFromJson(const JsonObject& object)
{
    AudioInputParams result;
    result.resourceMeta = resourceMetaFromJson(object.value("resourceMeta").toObject());
    result.configuration = unitConfigFromJson(object.value("unitConfiguration").toObject());
    return result;
}

//! ProjectAudioSettings::outputParamsFromJson
AudioOutputParams outputParamsFromJson(const JsonObject& object)
{
    AudioOutputParams result;
    result.fxChain = fxChainFromJson(object.value("fxChain").toObject());
    result.balance = qtVariantFloat(object.value("balance"));
    result.volume = qtVariantFloat(object.value("volumeDb"));
    result.auxSends = auxSendsFromJson(object.value("auxSends").toArray());
    return result;
}

//! ProjectAudioSettings::soloMuteStateFromJson
leve::LeveAudioSettings::SoloMuteState soloMuteStateFromJson(const JsonObject& object)
{
    leve::LeveAudioSettings::SoloMuteState result;
    result.mute = qtBool(object.value("mute"));
    result.solo = qtBool(object.value("solo"));
    return result;
}

//! projectaudiosettings.cpp: doCompatibilityConversions
void doCompatibilityConversions(AudioResourceMeta& meta)
{
    if (meta.type == AudioResourceType::MuseSamplerSoundPack) {
        // MS 4.5: resource name and category have been excluded from ID
        // Old format: category\\name\\uid
        if (meta.id.find("\\") == std::string::npos) {
            return;
        }

        const String& museUID = meta.attributeVal(u"museUID");
        if (!museUID.empty()) {
            meta.id = museUID.toStdString();
        }
    }
}
}

using namespace leve;

//! ProjectAudioSettings::read, then NotationSoloMuteState::read (the master notation's) on the same file
bool LeveAudioSettings::read(const ByteArray& json)
{
    if (json.empty()) {
        //! ProjectAudioSettings::makeDefault: the profile for new projects (the desktop's setting, by default
        //! Muse Sounds when MuseSampler is loaded, which the web never has)
        m_activeSoundProfileName = BASIC_PROFILE_NAME;
        return false;
    }

    std::string err;
    const JsonDocument document = JsonDocument::fromJson(json, &err);
    if (!err.empty()) {
        LOGW() << "audiosettings.json: " << err;
    }
    //! QJsonDocument::fromJson(...).object(): an empty object when the text is not one
    const JsonObject rootObj = document.isObject() ? document.rootObject() : JsonObject();

    m_masterOutputParams = outputParamsFromJson(rootObj.value("master").toObject());

    const JsonArray auxArray = rootObj.value("aux").toArray();
    for (aux_channel_idx_t i = 0; i < static_cast<aux_channel_idx_t>(auxArray.size()); ++i) {
        const JsonObject auxObject = auxArray.at(i).toObject();

        m_auxOutputParams.emplace(i, outputParamsFromJson(auxObject.value("out").toObject()));
        m_auxSoloMuteStatesMap.emplace(i, soloMuteStateFromJson(auxObject.value("soloMuteState").toObject()));
    }

    const JsonArray tracksArray = rootObj.value("tracks").toArray();
    for (size_t i = 0; i < tracksArray.size(); ++i) {
        const JsonObject trackObject = tracksArray.at(i).toObject();

        const InstrumentTrackId id = {
            qtId(trackObject.value("partId").toString()),
            trackObject.value("instrumentId").toString()
        };

        AudioInputParams inParams = inputParamsFromJson(trackObject.value("in").toObject());
        AudioOutputParams outParams = outputParamsFromJson(trackObject.value("out").toObject());

        doCompatibilityConversions(inParams.resourceMeta);

        m_trackInputParamsMap.emplace(id, std::move(inParams));
        m_trackOutputParamsMap.emplace(id, std::move(outParams));

        //! NotationSoloMuteState::read: every track of the file, with or without its "soloMuteState"
        m_trackSoloMuteStatesMap.emplace(id, soloMuteStateFromJson(trackObject.value("soloMuteState").toObject()));
    }

    m_activeSoundProfileName = rootObj.value("activeSoundProfile").toString();
    if (m_activeSoundProfileName.empty()) {
        m_activeSoundProfileName = BASIC_PROFILE_NAME;
    } else if (m_activeSoundProfileName == COMPAT_MUSESOUNDS_PROFILE_NAME) {
        m_activeSoundProfileName = MUSESOUNDS_PROFILE_NAME;
    }

    return true;
}

//! NotationProject::doLoad: "Apply compat audio settings" (NotationSoloMuteState::setTrackSoloMuteState)
void LeveAudioSettings::applyCompat(const SettingsCompat& compat)
{
    for (const auto& audioCompat : compat.audioSettings) {
        m_trackSoloMuteStatesMap.insert_or_assign(audioCompat.second.instrumentId,
                                                  SoloMuteState { audioCompat.second.mute, audioCompat.second.solo });
    }
}

bool LeveAudioSettings::hasAnyAudioSettings() const
{
    return !m_trackInputParamsMap.empty() || !m_trackOutputParamsMap.empty() || !m_auxOutputParams.empty();
}

bool LeveAudioSettings::containsAuxOutputParams(aux_channel_idx_t index) const
{
    return muse::contains(m_auxOutputParams, index);
}

const AudioOutputParams& LeveAudioSettings::auxOutputParams(aux_channel_idx_t index) const
{
    auto it = m_auxOutputParams.find(index);
    if (it != m_auxOutputParams.end()) {
        return it->second;
    }

    static const AudioOutputParams _dummy;
    return _dummy;
}

void LeveAudioSettings::setAuxOutputParams(aux_channel_idx_t index, const AudioOutputParams& params)
{
    m_auxOutputParams.insert_or_assign(index, params);
}

const LeveAudioSettings::SoloMuteState& LeveAudioSettings::auxSoloMuteState(aux_channel_idx_t index) const
{
    auto it = m_auxSoloMuteStatesMap.find(index);
    if (it == m_auxSoloMuteStatesMap.end()) {
        static const SoloMuteState _dummy;
        return _dummy;
    }
    return it->second;
}

const AudioInputParams& LeveAudioSettings::trackInputParams(const InstrumentTrackId& id) const
{
    auto it = m_trackInputParamsMap.find(id);
    if (it == m_trackInputParamsMap.end()) {
        static const AudioInputParams _dummy;
        return _dummy;
    }
    return it->second;
}

void LeveAudioSettings::setTrackInputParams(const InstrumentTrackId& id, const AudioInputParams& params)
{
    m_trackInputParamsMap.insert_or_assign(id, params);
}

const AudioOutputParams& LeveAudioSettings::trackOutputParams(const InstrumentTrackId& id) const
{
    auto search = m_trackOutputParamsMap.find(id);
    if (search == m_trackOutputParamsMap.end()) {
        static const AudioOutputParams _dummy;
        return _dummy;
    }
    return search->second;
}

void LeveAudioSettings::setTrackOutputParams(const InstrumentTrackId& id, const AudioOutputParams& params)
{
    m_trackOutputParamsMap.insert_or_assign(id, params);
}

const LeveAudioSettings::SoloMuteState& LeveAudioSettings::trackSoloMuteState(const InstrumentTrackId& id) const
{
    auto search = m_trackSoloMuteStatesMap.find(id);
    if (search == m_trackSoloMuteStatesMap.end()) {
        static const SoloMuteState dummySoloMuteState;
        return dummySoloMuteState;
    }
    return search->second;
}
