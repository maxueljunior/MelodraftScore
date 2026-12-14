/*
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * See leveaudiosettings.h. Each function names the one of the desktop app it follows.
 */
#include "leveaudiosettings.h"

#include <algorithm>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <limits>
#include <string>
#include <tuple>
#include <utility>
#include <vector>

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

//! QJsonValue::toObject and toArray: an empty one when the value is not an object (an array), as when it is missing.
//! MuseScore's reader keeps a missing value as JSON null, whose keys() and size() stop the program.
JsonObject qtObject(const JsonValue& value)
{
    return value.isObject() ? value.toObject() : JsonObject();
}

JsonArray qtArray(const JsonValue& value)
{
    return value.isArray() ? value.toArray() : JsonArray();
}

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
    result.attributes = attributesFromJson(qtObject(object.value("attributes")));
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
    result.resourceMeta = resourceMetaFromJson(qtObject(object.value("resourceMeta")));
    result.configuration = unitConfigFromJson(qtObject(object.value("unitConfiguration")));
    result.categories = audioFxCategoriesFromString(result.resourceMeta.attributeVal(CATEGORIES_ATTRIBUTE));
    return result;
}

//! ProjectAudioSettings::fxChainFromJson (the key is read with QString::toInt: 0 when it is not a number)
AudioFxChain fxChainFromJson(const JsonObject& fxChainObject)
{
    AudioFxChain result;
    for (const std::string& key : fxChainObject.keys()) {
        AudioFxParams params = fxParamsFromJson(qtObject(fxChainObject.value(key)));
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
        result.emplace_back(auxSendParamsFromJson(qtObject(objectList.at(i))));
    }
    return result;
}

//! ProjectAudioSettings::inputParamsFromJson
AudioInputParams inputParamsFromJson(const JsonObject& object)
{
    AudioInputParams result;
    result.resourceMeta = resourceMetaFromJson(qtObject(object.value("resourceMeta")));
    result.configuration = unitConfigFromJson(qtObject(object.value("unitConfiguration")));
    return result;
}

//! ProjectAudioSettings::outputParamsFromJson
AudioOutputParams outputParamsFromJson(const JsonObject& object)
{
    AudioOutputParams result;
    result.fxChain = fxChainFromJson(qtObject(object.value("fxChain")));
    result.balance = qtVariantFloat(object.value("balance"));
    result.volume = qtVariantFloat(object.value("volumeDb"));
    result.auxSends = auxSendsFromJson(qtArray(object.value("auxSends")));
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

//! The writing side: what ProjectAudioSettings's *ToJson functions build (QJsonObject, QJsonArray) and the text
//! QJsonDocument::toJson writes of it (Qt's qjsonwriter.cpp, indented): four spaces per level, the keys of an
//! object sorted (QJsonObject keeps them so), an empty object or array on two lines, a double in its shortest form.
struct QtJson {
    enum class Kind {
        Bool, Int, Double, String, Object, Array
    };
    Kind kind = Kind::Object;
    bool boolean = false;
    long long integer = 0;
    double number = 0.0;
    std::string text;
    std::vector<std::pair<std::string, QtJson> > members;
    std::vector<QtJson> items;

    static QtJson ofBool(bool v) { QtJson j; j.kind = Kind::Bool; j.boolean = v; return j; }
    static QtJson ofInt(long long v) { QtJson j; j.kind = Kind::Int; j.integer = v; return j; }
    //! A float goes in as QJsonValue(double): the float's exact value, written in the shortest form of that double
    static QtJson ofDouble(double v) { QtJson j; j.kind = Kind::Double; j.number = v; return j; }
    static QtJson ofString(std::string v) { QtJson j; j.kind = Kind::String; j.text = std::move(v); return j; }
    static QtJson object() { return QtJson(); }
    static QtJson array() { QtJson j; j.kind = Kind::Array; return j; }

    //! QJsonObject::insert: a key already there is replaced
    void insert(const std::string& key, QtJson value)
    {
        for (auto& member : members) {
            if (member.first == key) {
                member.second = std::move(value);
                return;
            }
        }
        members.emplace_back(key, std::move(value));
    }
};

//! qjsonwriter.cpp, escapedString: '"', '\\' and the control characters escaped; the rest as UTF-8
std::string qtEscaped(const std::string& text)
{
    static const char* hex = "0123456789abcdef";
    std::string result;
    for (const char ch : text) {
        const unsigned char c = static_cast<unsigned char>(ch);
        if (c >= 0x20 && c != '"' && c != '\\') {
            result += ch;
            continue;
        }
        result += '\\';
        switch (c) {
        case '"': result += '"';
            break;
        case '\\': result += '\\';
            break;
        case 0x8: result += 'b';
            break;
        case 0xc: result += 'f';
            break;
        case 0xa: result += 'n';
            break;
        case 0xd: result += 'r';
            break;
        case 0x9: result += 't';
            break;
        default:
            result += "u00";
            result += hex[c >> 4];
            result += hex[c & 0xf];
        }
    }
    return result;
}

//! QByteArray::number(d, 'g', QLocale::FloatingPointShortest), as qjsonwriter.cpp writes a double: the shortest
//! digits that read back as the same double, in decimal form unless the exponent form is shorter (QLocaleData's
//! rule for the shortest precision: padding zeros beyond 2 + 2 exponent digits), the exponent with two digits at least.
std::string qtDouble(double d)
{
    if (!std::isfinite(d)) {
        return "null";
    }
    if (d == 0.0) {
        return std::signbit(d) ? "-0" : "0";
    }
    //! The fewest significant digits that read back as the same double (snprintf rounds correctly)
    char buffer[64];
    for (int precision = 1; precision <= 17; ++precision) {
        std::snprintf(buffer, sizeof(buffer), "%.*e", precision - 1, d);
        if (std::strtod(buffer, nullptr) == d) {
            break;
        }
    }
    const std::string scientific(buffer);
    const bool negative = scientific[0] == '-';
    const size_t e = scientific.find('e');
    std::string digits;
    for (size_t i = negative ? 1 : 0; i < e; ++i) {
        if (scientific[i] != '.') {
            digits += scientific[i];
        }
    }
    while (digits.size() > 1 && digits.back() == '0') {
        digits.pop_back();
    }
    const int exponent = std::atoi(scientific.c_str() + e + 1);
    const int decpt = exponent + 1;
    const int digitCount = static_cast<int>(digits.size());
    constexpr int bias = 2 + 2;
    const bool useScientific = (decpt <= 0 ? 1 - decpt : decpt - digitCount) > bias;

    std::string result = negative ? "-" : "";
    if (useScientific) {
        result += digits[0];
        if (digitCount > 1) {
            result += "." + digits.substr(1);
        }
        result += exponent < 0 ? "e-" : "e+";
        const int magnitude = std::abs(exponent);
        result += (magnitude < 10 ? "0" : "") + std::to_string(magnitude);
    } else if (decpt <= 0) {
        result += "0." + std::string(static_cast<size_t>(-decpt), '0') + digits;
    } else if (decpt >= digitCount) {
        result += digits + std::string(static_cast<size_t>(decpt - digitCount), '0');
    } else {
        result += digits.substr(0, static_cast<size_t>(decpt)) + "." + digits.substr(static_cast<size_t>(decpt));
    }
    return result;
}

//! qjsonwriter.cpp: valueToJson, objectContentToJson and arrayContentToJson, not compact
void qtWrite(const QtJson& value, std::string& json, int indent)
{
    switch (value.kind) {
    case QtJson::Kind::Bool:
        json += value.boolean ? "true" : "false";
        return;
    case QtJson::Kind::Int:
        json += std::to_string(value.integer);
        return;
    case QtJson::Kind::Double:
        json += qtDouble(value.number);
        return;
    case QtJson::Kind::String:
        json += "\"" + qtEscaped(value.text) + "\"";
        return;
    case QtJson::Kind::Array: {
        json += "[\n";
        const std::string inner(static_cast<size_t>(4 * (indent + 1)), ' ');
        for (size_t i = 0; i < value.items.size(); ++i) {
            json += inner;
            qtWrite(value.items[i], json, indent + 1);
            json += i + 1 < value.items.size() ? ",\n" : "\n";
        }
        json += std::string(static_cast<size_t>(4 * indent), ' ') + "]";
        return;
    }
    case QtJson::Kind::Object: {
        json += "{\n";
        std::vector<const std::pair<std::string, QtJson>*> sorted;
        for (const auto& member : value.members) {
            sorted.push_back(&member);
        }
        //! QJsonObject orders its keys as QStrings (by UTF-16 code unit); the keys here are ASCII
        std::sort(sorted.begin(), sorted.end(), [](const auto* a, const auto* b) { return a->first < b->first; });
        const std::string inner(static_cast<size_t>(4 * (indent + 1)), ' ');
        for (size_t i = 0; i < sorted.size(); ++i) {
            json += inner + "\"" + qtEscaped(sorted[i]->first) + "\": ";
            qtWrite(sorted[i]->second, json, indent + 1);
            json += i + 1 < sorted.size() ? ",\n" : "\n";
        }
        json += std::string(static_cast<size_t>(4 * indent), ' ') + "}";
        return;
    }
    }
}

//! QByteArray::toBase64 (standard alphabet, with '=' padding)
std::string toBase64(const std::string& bytes)
{
    static const char* alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    std::string result;
    size_t i = 0;
    for (; i + 2 < bytes.size(); i += 3) {
        const unsigned n = (static_cast<unsigned char>(bytes[i]) << 16) | (static_cast<unsigned char>(bytes[i + 1]) << 8)
                           | static_cast<unsigned char>(bytes[i + 2]);
        result += alphabet[(n >> 18) & 63];
        result += alphabet[(n >> 12) & 63];
        result += alphabet[(n >> 6) & 63];
        result += alphabet[n & 63];
    }
    if (i + 1 == bytes.size()) {
        const unsigned n = static_cast<unsigned char>(bytes[i]) << 16;
        result += alphabet[(n >> 18) & 63];
        result += alphabet[(n >> 12) & 63];
        result += "==";
    } else if (i + 2 == bytes.size()) {
        const unsigned n = (static_cast<unsigned char>(bytes[i]) << 16) | (static_cast<unsigned char>(bytes[i + 1]) << 8);
        result += alphabet[(n >> 18) & 63];
        result += alphabet[(n >> 12) & 63];
        result += alphabet[(n >> 6) & 63];
        result += '=';
    }
    return result;
}

//! ProjectAudioSettings::resourceMetaToJson
QtJson resourceMetaToJson(const AudioResourceMeta& meta)
{
    QtJson result;
    result.insert("id", QtJson::ofString(meta.id));
    result.insert("hasNativeEditorSupport", QtJson::ofBool(meta.hasNativeEditorSupport));
    result.insert("vendor", QtJson::ofString(meta.vendor));
    result.insert("type", QtJson::ofString(audioResourceTypeToString(meta.type).toStdString()));
    //! attributesToJson
    QtJson attributes;
    for (const auto& pair : meta.attributes) {
        attributes.insert(pair.first.toStdString(), QtJson::ofString(pair.second.toStdString()));
    }
    result.insert("attributes", std::move(attributes));
    return result;
}

//! ProjectAudioSettings::unitConfigToJson
QtJson unitConfigToJson(const AudioUnitConfig& config)
{
    QtJson result;
    for (const auto& pair : config) {
        result.insert(pair.first, QtJson::ofString(toBase64(pair.second)));
    }
    return result;
}

//! ProjectAudioSettings::inputParamsToJson
QtJson inputParamsToJson(const AudioInputParams& params)
{
    QtJson result;
    result.insert("resourceMeta", resourceMetaToJson(params.resourceMeta));
    result.insert("unitConfiguration", unitConfigToJson(params.configuration));
    return result;
}

//! ProjectAudioSettings::outputParamsToJson (fxChainToJson, fxParamsToJson, auxSendsToJson, auxSendParamsToJson)
QtJson outputParamsToJson(const AudioOutputParams& params)
{
    QtJson fxChain;
    for (const auto& pair : params.fxChain) {
        const AudioFxParams& fx = pair.second;
        QtJson fxObject;
        fxObject.insert("active", QtJson::ofBool(fx.active));
        fxObject.insert("chainOrder", QtJson::ofInt(static_cast<int>(fx.chainOrder)));
        fxObject.insert("resourceMeta", resourceMetaToJson(fx.resourceMeta));
        fxObject.insert("unitConfiguration", unitConfigToJson(fx.configuration));
        fxChain.insert(std::to_string(static_cast<int>(pair.first)), std::move(fxObject));
    }

    QtJson result;
    result.insert("fxChain", std::move(fxChain));
    result.insert("balance", QtJson::ofDouble(params.balance));
    result.insert("volumeDb", QtJson::ofDouble(params.volume.raw()));

    if (!params.auxSends.empty()) {
        QtJson auxSends = QtJson::array();
        for (const AuxSendParams& send : params.auxSends) {
            QtJson sendObject;
            sendObject.insert("active", QtJson::ofBool(send.active));
            sendObject.insert("signalAmount", QtJson::ofDouble(send.signalAmount));
            auxSends.items.push_back(std::move(sendObject));
        }
        result.insert("auxSends", std::move(auxSends));
    }
    return result;
}

//! ProjectAudioSettings::soloMuteStateToJson
QtJson soloMuteStateToJson(const leve::LeveAudioSettings::SoloMuteState& state)
{
    QtJson result;
    result.insert("mute", QtJson::ofBool(state.mute));
    result.insert("solo", QtJson::ofBool(state.solo));
    return result;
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

    m_masterOutputParams = outputParamsFromJson(qtObject(rootObj.value("master")));

    const JsonArray auxArray = qtArray(rootObj.value("aux"));
    for (aux_channel_idx_t i = 0; i < static_cast<aux_channel_idx_t>(auxArray.size()); ++i) {
        const JsonObject auxObject = qtObject(auxArray.at(i));

        m_auxOutputParams.emplace(i, outputParamsFromJson(qtObject(auxObject.value("out"))));
        m_auxSoloMuteStatesMap.emplace(i, soloMuteStateFromJson(qtObject(auxObject.value("soloMuteState"))));
    }

    const JsonArray tracksArray = qtArray(rootObj.value("tracks"));
    for (size_t i = 0; i < tracksArray.size(); ++i) {
        const JsonObject trackObject = qtObject(tracksArray.at(i));

        const InstrumentTrackId id = {
            qtId(trackObject.value("partId").toString()),
            trackObject.value("instrumentId").toString()
        };

        AudioInputParams inParams = inputParamsFromJson(qtObject(trackObject.value("in")));
        AudioOutputParams outParams = outputParamsFromJson(qtObject(trackObject.value("out")));

        doCompatibilityConversions(inParams.resourceMeta);

        m_trackInputParamsMap.emplace(id, std::move(inParams));
        m_trackOutputParamsMap.emplace(id, std::move(outParams));
        m_tracksReadOrder.push_back(id);

        //! NotationSoloMuteState::read: every track of the file, with or without its "soloMuteState"
        m_trackSoloMuteStatesMap.emplace(id, soloMuteStateFromJson(qtObject(trackObject.value("soloMuteState"))));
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

void LeveAudioSettings::setTrackInputParams(const InstrumentTrackId& id, const AudioInputParams& params, bool firstLoad)
{
    if (!muse::contains(m_trackInputParamsMap, id)) {
        if (firstLoad) {
            m_tracksFirstAdded.push_back(id);
        } else {
            m_trackChanges.emplace_back(id, true);
        }
    }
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
    static const SoloMuteState dummySoloMuteState;
    if (m_currentPart) {
        auto part = m_parts.find(m_currentPart);
        if (part == m_parts.end()) {
            return dummySoloMuteState;
        }
        auto search = part->second.states.find(id);
        return search == part->second.states.end() ? dummySoloMuteState : search->second;
    }
    auto search = m_trackSoloMuteStatesMap.find(id);
    if (search == m_trackSoloMuteStatesMap.end()) {
        return dummySoloMuteState;
    }
    return search->second;
}

//! NotationSoloMuteState::setTrackSoloMuteState (the notation's shown: the master notation's, or a part's)
void LeveAudioSettings::setTrackSoloMuteState(const InstrumentTrackId& id, const SoloMuteState& state)
{
    if (m_currentPart) {
        m_parts[m_currentPart].set(id, state);
        return;
    }
    m_trackSoloMuteStatesMap.insert_or_assign(id, state);
}

void LeveAudioSettings::NotationSoloMute::set(const InstrumentTrackId& id, const SoloMuteState& state)
{
    states.insert_or_assign(id, state);
    if (std::find(order.begin(), order.end(), id) == order.end()) {
        order.push_back(id);
    }
}

void LeveAudioSettings::addPart(PartKey part)
{
    m_parts[part];
}

//! NotationSoloMuteState::read: each track of the file, with or without its "soloMuteState"
bool LeveAudioSettings::readPart(PartKey part, const ByteArray& json)
{
    if (json.empty()) {
        return false;
    }

    std::string err;
    const JsonDocument document = JsonDocument::fromJson(json, &err);
    if (!err.empty()) {
        LOGW() << "part audiosettings.json: " << err;
    }
    const JsonObject rootObj = document.isObject() ? document.rootObject() : JsonObject();

    NotationSoloMute& state = m_parts[part];
    const JsonArray tracksArray = qtArray(rootObj.value("tracks"));
    for (size_t i = 0; i < tracksArray.size(); ++i) {
        const JsonObject trackObject = qtObject(tracksArray.at(i));
        const InstrumentTrackId id = {
            qtId(trackObject.value("partId").toString()),
            trackObject.value("instrumentId").toString()
        };
        //! m_trackSoloMuteStatesMap.emplace: the first of two entries of one track stays
        if (!muse::contains(state.states, id)) {
            state.set(id, soloMuteStateFromJson(qtObject(trackObject.value("soloMuteState"))));
        }
    }
    return true;
}

void LeveAudioSettings::setPartTrackSoloMuteState(PartKey part, const InstrumentTrackId& id, const SoloMuteState& state)
{
    m_parts[part].set(id, state);
}

//! NotationSoloMuteState::write
ByteArray LeveAudioSettings::writePart(PartKey part) const
{
    auto it = m_parts.find(part);
    if (it == m_parts.end()) {
        return ByteArray();
    }

    QtJson tracksArray = QtJson::array();
    for (const InstrumentTrackId& id : it->second.order) {
        QtJson currentTrack;
        currentTrack.insert("instrumentId", QtJson::ofString(id.instrumentId.toStdString()));
        currentTrack.insert("partId", QtJson::ofString(id.partId.toStdString()));
        currentTrack.insert("soloMuteState", soloMuteStateToJson(it->second.states.at(id)));
        tracksArray.items.push_back(std::move(currentTrack));
    }

    QtJson rootObj;
    rootObj.insert("tracks", std::move(tracksArray));

    std::string json;
    qtWrite(rootObj, json, 0);
    json += "\n";
    return ByteArray(json.c_str(), json.size());
}

void LeveAudioSettings::setCurrentNotation(PartKey part)
{
    m_currentPart = part;
}

void LeveAudioSettings::takePartsFrom(const LeveAudioSettings& other)
{
    m_parts = other.m_parts;
    m_currentPart = other.m_currentPart;
}

//! ProjectAudioSettings::setAuxSoloMuteState
void LeveAudioSettings::setAuxSoloMuteState(aux_channel_idx_t index, const SoloMuteState& state)
{
    m_auxSoloMuteStatesMap.insert_or_assign(index, state);
}

void LeveAudioSettings::removeTrack(const InstrumentTrackId& id)
{
    if (m_trackInputParamsMap.erase(id)) {
        m_trackChanges.emplace_back(id, false);
    }
    m_trackOutputParamsMap.erase(id);
    m_trackSoloMuteStatesMap.erase(id);
    for (auto& pair : m_parts) {
        pair.second.states.erase(id);
        pair.second.order.erase(std::remove(pair.second.order.begin(), pair.second.order.end(), id), pair.second.order.end());
    }
}

bool LeveAudioSettings::trackHasInputParams(const InstrumentTrackId& id) const
{
    return muse::contains(m_trackInputParamsMap, id);
}

bool LeveAudioSettings::trackHasExistingOutputParams(const InstrumentTrackId& id) const
{
    return muse::contains(m_trackOutputParamsMap, id);
}

bool LeveAudioSettings::partTrackSoloMuteStateExists(PartKey part, const InstrumentTrackId& id) const
{
    auto it = m_parts.find(part);
    return it != m_parts.end() && muse::contains(it->second.states, id);
}

namespace {
//! The desktop app is built with MSVC. Its std::unordered_map lists keys in an order set by MSVC's hash (FNV-1a over
//! the bytes, 64 bits) and by how its containers insert and rehash: a key whose bucket is empty goes to the end of
//! the list, any other key goes before the first key of its bucket; there are 8 buckets, 8 times more (2 times from
//! 512) when an insert would pass a load factor of 1, and a rehash keeps the list order but moves each key next to
//! the earlier keys of its bucket. The same model as the prototype's (tools/engine-probe/overlay, ProjectAudioSettings,
//! and tools/engine-probe/msvc-hash-order.mjs, checked against the real app).
constexpr uint64_t FNV_OFFSET_BASIS = 14695981039346656037ULL;
constexpr uint64_t FNV_PRIME = 1099511628211ULL;

uint64_t fnv1a(const unsigned char* data, size_t size)
{
    uint64_t h = FNV_OFFSET_BASIS;
    for (size_t i = 0; i < size; ++i) {
        h ^= data[i];
        h *= FNV_PRIME;
    }
    return h;
}

//! std::hash<InstrumentTrackId> (types.h) as MSVC computes it: hash<int> of the part id and hash<std::u16string> of
//! the instrument id, both FNV-1a, in 64 bits
uint64_t msvcTrackHash(const InstrumentTrackId& id)
{
    const uint32_t partId = static_cast<uint32_t>(static_cast<int>(id.partId.toUint64()));
    const unsigned char partBytes[4] = {
        static_cast<unsigned char>(partId & 0xFF), static_cast<unsigned char>((partId >> 8) & 0xFF),
        static_cast<unsigned char>((partId >> 16) & 0xFF), static_cast<unsigned char>((partId >> 24) & 0xFF) };

    const std::u16string instrumentId = id.instrumentId.toStdU16String();
    std::vector<unsigned char> instrumentBytes;
    instrumentBytes.reserve(instrumentId.size() * 2);
    for (char16_t c : instrumentId) {
        instrumentBytes.push_back(static_cast<unsigned char>(c & 0xFF));
        instrumentBytes.push_back(static_cast<unsigned char>((c >> 8) & 0xFF));
    }

    const uint64_t h1 = fnv1a(partBytes, 4);
    const uint64_t h2 = fnv1a(instrumentBytes.data(), instrumentBytes.size());
    return h1 ^ (h2 << 1);
}

//! MSVC's std::unordered_map list, for a sequence of inserts and erases. An erase takes the key out of the list; the
//! buckets never shrink.
class MsvcUnorderedMapOrder
{
public:
    const std::vector<InstrumentTrackId>& list() const { return m_list; }

    //! The list as it already is (the buckets as few as fit it)
    void assign(const std::vector<InstrumentTrackId>& ids)
    {
        for (const InstrumentTrackId& id : ids) {
            if (std::find(m_list.begin(), m_list.end(), id) == m_list.end()) {
                m_list.push_back(id);
                m_hashes.push_back(msvcTrackHash(id));
            }
        }
        while (m_list.size() > m_buckets) {
            m_buckets = m_buckets < 512 ? m_buckets * 8 : m_buckets * 2;
        }
    }

    void insert(const InstrumentTrackId& id)
    {
        if (std::find(m_list.begin(), m_list.end(), id) != m_list.end()) {
            return;
        }

        if (m_list.size() + 1 > m_buckets) {
            m_buckets = m_buckets < 512 ? m_buckets * 8 : m_buckets * 2;

            std::vector<InstrumentTrackId> rehashed;
            std::vector<uint64_t> rehashedHashes;
            for (size_t i = 0; i < m_list.size(); ++i) {
                const uint64_t bucket = bucketOf(m_hashes[i]);
                size_t at = rehashed.size();
                for (size_t j = 0; j < rehashed.size(); ++j) {
                    if (bucketOf(rehashedHashes[j]) == bucket) {
                        at = j + 1;
                    }
                }
                rehashed.insert(rehashed.begin() + at, m_list[i]);
                rehashedHashes.insert(rehashedHashes.begin() + at, m_hashes[i]);
            }
            m_list.swap(rehashed);
            m_hashes.swap(rehashedHashes);
        }

        const uint64_t hash = msvcTrackHash(id);
        const uint64_t bucket = bucketOf(hash);
        size_t at = m_list.size();
        for (size_t j = 0; j < m_list.size(); ++j) {
            if (bucketOf(m_hashes[j]) == bucket) {
                at = j;
                break;
            }
        }
        m_list.insert(m_list.begin() + at, id);
        m_hashes.insert(m_hashes.begin() + at, hash);
    }

    void erase(const InstrumentTrackId& id)
    {
        auto it = std::find(m_list.begin(), m_list.end(), id);
        if (it != m_list.end()) {
            m_hashes.erase(m_hashes.begin() + (it - m_list.begin()));
            m_list.erase(it);
        }
    }

private:
    uint64_t bucketOf(uint64_t hash) const { return hash & (m_buckets - 1); }

    uint64_t m_buckets = 8;
    std::vector<InstrumentTrackId> m_list;
    std::vector<uint64_t> m_hashes;
};
}

//! The tracks ProjectAudioSettings::write writes: each track in m_trackInputParamsMap, which has every track of the
//! score, since each one gets the parameters the audio engine applied when it is added (at the project's opening;
//! here playbackSyncTracks, since item L5l10). A mute and solo of a track the score has not is not written: the one
//! a file of MuseScore 1 gives before its instrument has an id (instrumentId "", read400::TRead::readProperties and
//! applyCompat; item L5l16).
//! The desktop's map is an unordered_map, so its order is MSVC's; as the prototype does (item L10u), it is found by
//! replaying how the map changed: the tracks read from the file, in the file's order; then, for a project that had
//! no audio settings, the tracks its first load added; then each track added or removed since, in the order it
//! happened. The first load adds the tracks in the order of an std::unordered_set (setupSequenceTracks); five files
//! saved by the real app fit the metronome first, then the tracks by part id, a part's chord symbols after its
//! instruments (the prototype's rule).
std::vector<InstrumentTrackId> LeveAudioSettings::writeTrackIds() const
{
    MsvcUnorderedMapOrder order;
    if (m_readOrderIsListOrder) {
        order.assign(m_tracksReadOrder);
    } else {
        for (const InstrumentTrackId& id : m_tracksReadOrder) {
            order.insert(id);
        }
    }

    std::vector<InstrumentTrackId> firstAdded = m_tracksFirstAdded;
    auto rank = [](const InstrumentTrackId& id) {
        const bool isMetronome = id.partId.toUint64() == 999 && id.instrumentId == u"metronome";
        const bool isChordSymbols = id.instrumentId == u"chord_symbols";
        return std::make_tuple(isMetronome ? 0 : 1, id.partId.toUint64(), isChordSymbols ? 1 : 0);
    };
    std::stable_sort(firstAdded.begin(), firstAdded.end(), [&rank](const InstrumentTrackId& a, const InstrumentTrackId& b) {
        return rank(a) < rank(b);
    });
    for (const InstrumentTrackId& id : firstAdded) {
        order.insert(id);
    }

    for (const auto& change : m_trackChanges) {
        if (change.second) {
            order.insert(change.first);
        } else {
            order.erase(change.first);
        }
    }

    std::vector<InstrumentTrackId> result;
    for (const InstrumentTrackId& id : order.list()) {
        if (muse::contains(m_trackInputParamsMap, id)) {
            result.push_back(id);
        }
    }
    for (const auto& pair : m_trackInputParamsMap) {
        if (std::find(result.begin(), result.end(), pair.first) == result.end()) {
            result.push_back(pair.first);
        }
    }
    return result;
}

//! ProjectAudioSettings::write, buildAuxObject and buildTrackObject
ByteArray LeveAudioSettings::write() const
{
    QtJson rootObj;
    rootObj.insert("master", outputParamsToJson(m_masterOutputParams));

    QtJson auxArray = QtJson::array();
    for (const auto& pair : m_auxOutputParams) {
        QtJson auxObject;
        auxObject.insert("out", outputParamsToJson(pair.second));
        auto soloMuteSearch = m_auxSoloMuteStatesMap.find(pair.first);
        if (soloMuteSearch != m_auxSoloMuteStatesMap.end()) {
            auxObject.insert("soloMuteState", soloMuteStateToJson(soloMuteSearch->second));
        }
        auxArray.items.push_back(std::move(auxObject));
    }
    rootObj.insert("aux", std::move(auxArray));

    QtJson tracksArray = QtJson::array();
    for (const InstrumentTrackId& id : writeTrackIds()) {
        QtJson trackObject;
        trackObject.insert("partId", QtJson::ofString(id.partId.toStdString()));
        trackObject.insert("instrumentId", QtJson::ofString(id.instrumentId.toStdString()));

        auto inputParamsSearch = m_trackInputParamsMap.find(id);
        if (inputParamsSearch != m_trackInputParamsMap.end()) {
            trackObject.insert("in", inputParamsToJson(inputParamsSearch->second));
        }

        auto outputParamsSearch = m_trackOutputParamsMap.find(id);
        if (outputParamsSearch != m_trackOutputParamsMap.end()) {
            trackObject.insert("out", outputParamsToJson(outputParamsSearch->second));
        }

        //! masterSoloMuteStatePtr->trackSoloMuteStateExists(id)
        auto soloMuteSearch = m_trackSoloMuteStatesMap.find(id);
        if (soloMuteSearch != m_trackSoloMuteStatesMap.end()) {
            trackObject.insert("soloMuteState", soloMuteStateToJson(soloMuteSearch->second));
        }
        tracksArray.items.push_back(std::move(trackObject));
    }
    rootObj.insert("tracks", std::move(tracksArray));
    rootObj.insert("activeSoundProfile", QtJson::ofString(m_activeSoundProfileName.toStdString()));

    //! QJsonDocument::toJson ends the text with a line break
    std::string json;
    qtWrite(rootObj, json, 0);
    json += "\n";
    return ByteArray(json.c_str(), json.size());
}
