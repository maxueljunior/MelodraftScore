/*
 * SPDX-License-Identifier: GPL-3.0-only
 * MuseScore-Studio-CLA-applies
 *
 * MuseScore Studio
 * Music Composition & Notation
 *
 * Copyright (C) 2024 MuseScore Limited and others
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License version 3 as
 * published by the Free Software Foundation.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with this program.  If not, see <https://www.gnu.org/licenses/>.
 */
#include <QJsonArray>
#include <QJsonDocument>
#include <QJsonObject>

#include <algorithm>
#include <utility>
#include <vector>

#include "engraving/infrastructure/mscreader.h"

#include "notationsolomutestate.h"

using namespace muse;
using namespace mu::engraving;
using namespace mu::notation;

#ifdef Q_OS_WASM
//! NOTE The real app is built with MSVC, and an excerpt's audiosettings.json lists its tracks in the
//! order of this std::unordered_map, which the web build's libc++ iterates in another order: a part
//! saved by the web had its tracks in another order than the real app's (item 5d). The order MSVC
//! gives is followed here as the map changes: its hash (FNV-1a over the bytes, 64 bits); a key whose
//! bucket is empty goes to the end of the list, any other key before the first key of its bucket;
//! 8 buckets, 8 times more (2 times from 512) when an insert would pass a load factor of 1, and a
//! rehash keeps the list order but moves each key next to the earlier keys of its bucket; an erase
//! takes the key out. The same model as ProjectAudioSettings's (src/project) and as
//! tools/engine-probe/msvc-hash-order.mjs, which was checked against the real app's files.
namespace mu::notation::solomutemsvc {
static uint64_t fnv1aBytes(const unsigned char* data, size_t size)
{
    uint64_t h = 14695981039346656037ULL;
    for (size_t i = 0; i < size; ++i) {
        h ^= data[i];
        h *= 1099511628211ULL;
    }
    return h;
}

//! std::hash<InstrumentTrackId> (types.h) as MSVC computes it: hash<int> of the part id and
//! hash<std::u16string> of the instrument id, both FNV-1a, in 64 bits.
static uint64_t trackHash(const InstrumentTrackId& id)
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

    return fnv1aBytes(partBytes, 4) ^ (fnv1aBytes(instrumentBytes.data(), instrumentBytes.size()) << 1);
}
}

void NotationSoloMuteState::msvcOrderInsert(const InstrumentTrackId& trackId)
{
    if (std::find(m_msvcOrder.begin(), m_msvcOrder.end(), trackId) != m_msvcOrder.end()) {
        return;
    }

    auto bucketOf = [this](uint64_t hash) { return hash & (m_msvcBuckets - 1); };

    if (m_msvcOrder.size() + 1 > m_msvcBuckets) {
        m_msvcBuckets = m_msvcBuckets < 512 ? m_msvcBuckets * 8 : m_msvcBuckets * 2;

        std::vector<InstrumentTrackId> rehashed;
        std::vector<uint64_t> rehashedHashes;
        for (size_t i = 0; i < m_msvcOrder.size(); ++i) {
            const uint64_t bucket = bucketOf(m_msvcOrderHashes[i]);
            size_t at = rehashed.size();
            for (size_t j = 0; j < rehashed.size(); ++j) {
                if (bucketOf(rehashedHashes[j]) == bucket) {
                    at = j + 1;
                }
            }
            rehashed.insert(rehashed.begin() + at, m_msvcOrder[i]);
            rehashedHashes.insert(rehashedHashes.begin() + at, m_msvcOrderHashes[i]);
        }
        m_msvcOrder.swap(rehashed);
        m_msvcOrderHashes.swap(rehashedHashes);
    }

    const uint64_t hash = solomutemsvc::trackHash(trackId);
    const uint64_t bucket = bucketOf(hash);
    size_t at = m_msvcOrder.size();
    for (size_t j = 0; j < m_msvcOrder.size(); ++j) {
        if (bucketOf(m_msvcOrderHashes[j]) == bucket) {
            at = j;
            break;
        }
    }
    m_msvcOrder.insert(m_msvcOrder.begin() + at, trackId);
    m_msvcOrderHashes.insert(m_msvcOrderHashes.begin() + at, hash);
}

void NotationSoloMuteState::msvcOrderErase(const InstrumentTrackId& trackId)
{
    auto it = std::find(m_msvcOrder.begin(), m_msvcOrder.end(), trackId);
    if (it != m_msvcOrder.end()) {
        m_msvcOrderHashes.erase(m_msvcOrderHashes.begin() + (it - m_msvcOrder.begin()));
        m_msvcOrder.erase(it);
    }
}
#endif

Ret NotationSoloMuteState::read(const engraving::MscReader& reader, const muse::io::path_t& pathPrefix)
{
    const ByteArray json = reader.readAudioSettingsJsonFile(pathPrefix);

    if (json.empty()) {
        return make_ret(Ret::Code::UnknownError);
    }

    const QJsonObject rootObj = QJsonDocument::fromJson(json.toQByteArrayNoCopy()).object();

    const QJsonArray tracksArray = rootObj.value("tracks").toArray();
    for (const QJsonValueConstRef track : tracksArray) {
        const QJsonObject trackObject = track.toObject();

        const InstrumentTrackId id = {
            trackObject.value("partId").toString(),
            trackObject.value("instrumentId").toString()
        };

        QJsonObject soloMuteObj = trackObject.value("soloMuteState").toObject();
        SoloMuteState soloMuteState;
        soloMuteState.mute = soloMuteObj.value("mute").toBool();
        soloMuteState.solo = soloMuteObj.value("solo").toBool();

#ifdef Q_OS_WASM
        if (m_trackSoloMuteStatesMap.find(id) == m_trackSoloMuteStatesMap.end()) {
            msvcOrderInsert(id);
        }
#endif
        m_trackSoloMuteStatesMap.emplace(id, std::move(soloMuteState));
    }

    return make_ret(Ret::Code::Ok);
}

Ret NotationSoloMuteState::write(io::IODevice* out)
{
    QJsonObject rootObj;
    QJsonArray tracksArray;

#ifdef Q_OS_WASM
    std::vector<std::pair<InstrumentTrackId, SoloMuteState> > tracks;
    for (const InstrumentTrackId& id : m_msvcOrder) {
        auto it = m_trackSoloMuteStatesMap.find(id);
        if (it != m_trackSoloMuteStatesMap.end()) {
            tracks.emplace_back(it->first, it->second);
        }
    }
    for (const auto& pair : m_trackSoloMuteStatesMap) {
        if (std::find(m_msvcOrder.begin(), m_msvcOrder.end(), pair.first) == m_msvcOrder.end()) {
            tracks.emplace_back(pair.first, pair.second);
        }
    }
#else
    const auto& tracks = m_trackSoloMuteStatesMap;
#endif

    for (const auto& pair : tracks) {
        QJsonObject currentTrack;
        currentTrack["instrumentId"] = pair.first.instrumentId.toQString();
        currentTrack["partId"] = pair.first.partId.toQString();

        QJsonObject soloMuteStateObject;
        soloMuteStateObject["mute"] = pair.second.mute;
        soloMuteStateObject["solo"] = pair.second.solo;

        currentTrack["soloMuteState"] = soloMuteStateObject;
        tracksArray.append(currentTrack);
    }

    rootObj["tracks"] = tracksArray;

    out->write(QJsonDocument(rootObj).toJson());

    return make_ret(Ret::Code::Ok);
}

bool NotationSoloMuteState::trackSoloMuteStateExists(const engraving::InstrumentTrackId& partId) const
{
    auto search = m_trackSoloMuteStatesMap.find(partId);
    return search != m_trackSoloMuteStatesMap.end();
}

const INotationSoloMuteState::SoloMuteState& NotationSoloMuteState::trackSoloMuteState(const InstrumentTrackId& partId) const
{
    auto search = m_trackSoloMuteStatesMap.find(partId);

    if (search == m_trackSoloMuteStatesMap.end()) {
        static const SoloMuteState dummySoloMuteState;
        return dummySoloMuteState;
    }

    return search->second;
}

void NotationSoloMuteState::setTrackSoloMuteState(const InstrumentTrackId& partId, const SoloMuteState& state)
{
    auto it = m_trackSoloMuteStatesMap.find(partId);
    if (it != m_trackSoloMuteStatesMap.end() && it->second == state) {
        return;
    }

#ifdef Q_OS_WASM
    if (it == m_trackSoloMuteStatesMap.end()) {
        msvcOrderInsert(partId);
    }
#endif
    m_trackSoloMuteStatesMap.insert_or_assign(partId, state);
    m_trackSoloMuteStateChanged.send(partId, state);
}

void NotationSoloMuteState::removeTrackSoloMuteState(const engraving::InstrumentTrackId& trackId)
{
    auto soloMuteSearch = m_trackSoloMuteStatesMap.find(trackId);
    if (soloMuteSearch != m_trackSoloMuteStatesMap.end()) {
        m_trackSoloMuteStatesMap.erase(soloMuteSearch);
#ifdef Q_OS_WASM
        msvcOrderErase(trackId);
#endif
    }
}

muse::async::Channel<InstrumentTrackId, INotationSoloMuteState::SoloMuteState> NotationSoloMuteState::trackSoloMuteStateChanged() const
{
    return m_trackSoloMuteStateChanged;
}
