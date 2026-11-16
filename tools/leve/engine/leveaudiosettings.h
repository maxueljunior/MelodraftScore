/*
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * The mixer a score was saved with (its audiosettings.json), for the light engine.
 *
 * In the desktop app two classes read that file, both in modules that need Qt: ProjectAudioSettings
 * (src/project/internal/projectaudiosettings.cpp: the sound, volume, pan, sends and effects of each track, the aux
 * channels and the master output) and NotationSoloMuteState (src/notation/internal/notationsolomutestate.cpp: the
 * mute and solo of each track). Here they are one class that reads the same file field by field, with
 * MuseScore's JSON reader (muse::JsonDocument) in place of Qt's. A field that is missing gets what Qt gives in the
 * desktop app (0, false, an empty text), as written next to each one.
 */
#pragma once

#include <map>

#include "global/types/bytearray.h"

#include "audio/common/audiotypes.h"

#include "engraving/types/types.h"

namespace leve {
class LeveAudioSettings
{
public:
    //! IProjectAudioSettings::SoloMuteState and INotationSoloMuteState::SoloMuteState
    struct SoloMuteState {
        bool mute = false;
        bool solo = false;
    };

    //! ProjectAudioSettings::read and NotationSoloMuteState::read on the same file. False when the file is empty or
    //! missing (the desktop then makes the default settings: makeDefault).
    bool read(const muse::ByteArray& json);

    //! NotationProject::doLoad, for a file without audio settings: the mute and solo older files kept per channel.
    void applyCompat(const mu::engraving::SettingsCompat& compat);

    bool hasAnyAudioSettings() const;

    const muse::audio::AudioOutputParams& masterAudioOutputParams() const { return m_masterOutputParams; }

    bool containsAuxOutputParams(muse::audio::aux_channel_idx_t index) const;
    const muse::audio::AudioOutputParams& auxOutputParams(muse::audio::aux_channel_idx_t index) const;
    void setAuxOutputParams(muse::audio::aux_channel_idx_t index, const muse::audio::AudioOutputParams& params);
    const SoloMuteState& auxSoloMuteState(muse::audio::aux_channel_idx_t index) const;

    const muse::audio::AudioInputParams& trackInputParams(const mu::engraving::InstrumentTrackId& id) const;
    void setTrackInputParams(const mu::engraving::InstrumentTrackId& id, const muse::audio::AudioInputParams& params);
    const muse::audio::AudioOutputParams& trackOutputParams(const mu::engraving::InstrumentTrackId& id) const;
    void setTrackOutputParams(const mu::engraving::InstrumentTrackId& id, const muse::audio::AudioOutputParams& params);

    //! The score's (the master notation's) mute and solo of a track
    const SoloMuteState& trackSoloMuteState(const mu::engraving::InstrumentTrackId& id) const;

    const muse::String& activeSoundProfile() const { return m_activeSoundProfileName; }

private:
    muse::audio::AudioOutputParams m_masterOutputParams;
    std::map<muse::audio::aux_channel_idx_t, muse::audio::AudioOutputParams> m_auxOutputParams;
    std::map<muse::audio::aux_channel_idx_t, SoloMuteState> m_auxSoloMuteStatesMap;
    std::map<mu::engraving::InstrumentTrackId, muse::audio::AudioInputParams> m_trackInputParamsMap;
    std::map<mu::engraving::InstrumentTrackId, muse::audio::AudioOutputParams> m_trackOutputParamsMap;
    std::map<mu::engraving::InstrumentTrackId, SoloMuteState> m_trackSoloMuteStatesMap;
    muse::String m_activeSoundProfileName;
};
}
