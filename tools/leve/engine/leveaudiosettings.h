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
 * desktop app (0, false, an empty text), as written next to each one. The same class writes the file back
 * (ProjectAudioSettings::write), in the text Qt's QJsonDocument::toJson writes.
 */
#pragma once

#include <map>
#include <utility>
#include <vector>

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
    //! The text read was written here (the mixer the page kept for a tab, leve::playbackRestoreAudioSettings): its
    //! tracks are already in the order the desktop's map had, which goes on from there (item L10u).
    void keepReadOrder() { m_readOrderIsListOrder = true; }

    //! NotationProject::doLoad, for a file without audio settings: the mute and solo older files kept per channel.
    void applyCompat(const mu::engraving::SettingsCompat& compat);

    bool hasAnyAudioSettings() const;

    //! ProjectAudioSettings::write, with NotationSoloMuteState of the master notation for the tracks' mute and solo,
    //! as the desktop's NotationProject::writeProject calls it. The tracks are written in the order the desktop's
    //! unordered_map lists them (writeTrackIds).
    muse::ByteArray write() const;

    const muse::audio::AudioOutputParams& masterAudioOutputParams() const { return m_masterOutputParams; }
    void setMasterAudioOutputParams(const muse::audio::AudioOutputParams& params) { m_masterOutputParams = params; }

    bool containsAuxOutputParams(muse::audio::aux_channel_idx_t index) const;
    const muse::audio::AudioOutputParams& auxOutputParams(muse::audio::aux_channel_idx_t index) const;
    void setAuxOutputParams(muse::audio::aux_channel_idx_t index, const muse::audio::AudioOutputParams& params);
    const SoloMuteState& auxSoloMuteState(muse::audio::aux_channel_idx_t index) const;
    void setAuxSoloMuteState(muse::audio::aux_channel_idx_t index, const SoloMuteState& state);

    const muse::audio::AudioInputParams& trackInputParams(const mu::engraving::InstrumentTrackId& id) const;
    //! `firstLoad`: the track is added by the first load of a project that had no audio settings (the desktop's
    //! PlaybackController::doAddTrack calls it with notifySettingsChanged false); else a track new here is an added one.
    void setTrackInputParams(const mu::engraving::InstrumentTrackId& id, const muse::audio::AudioInputParams& params,
                             bool firstLoad = false);
    const muse::audio::AudioOutputParams& trackOutputParams(const mu::engraving::InstrumentTrackId& id) const;
    void setTrackOutputParams(const mu::engraving::InstrumentTrackId& id, const muse::audio::AudioOutputParams& params);

    //! PlaybackController::removeTrack (item L5l3): the track's parameters (ProjectAudioSettings::removeTrackParams)
    //! and its mute and solo in the score's and in each part's (removeTrackSoloMuteState) go.
    void removeTrack(const mu::engraving::InstrumentTrackId& id);
    //! Whether the track has a sound saved (m_trackInputParamsMap), and output parameters
    //! (ProjectAudioSettings::trackHasExistingOutputParams)
    bool trackHasInputParams(const mu::engraving::InstrumentTrackId& id) const;
    bool trackHasExistingOutputParams(const mu::engraving::InstrumentTrackId& id) const;
    //! The mute and solo of a track in the notation shown (PlaybackController's m_notation->soloMuteState()): the
    //! score's (the master notation's, read and written with the rest of this file), or a part's (setCurrentNotation)
    const SoloMuteState& trackSoloMuteState(const mu::engraving::InstrumentTrackId& id) const;
    void setTrackSoloMuteState(const mu::engraving::InstrumentTrackId& id, const SoloMuteState& state);

    //! Each part (an excerpt notation) keeps its own mute and solo (its NotationSoloMuteState), in its own file,
    //! Excerpts/<name>/audiosettings.json (item L7). A part is known by a key: its Excerpt.
    using PartKey = const void*;
    //! The part has a mute and solo of its own from now on, empty at first (a part read from a file without one).
    void addPart(PartKey part);
    //! The part's mute and solo emptied, before the page gives back the one it kept (leve_part_mixer_restore).
    void clearPart(PartKey part) { m_parts[part] = NotationSoloMute(); }
    //! A part not made yet that File > Export gave a mute and solo (item L7b) is let go.
    void removePart(PartKey part) { m_parts.erase(part); }
    //! A part reset (MasterNotation::resetExcerpt, item L7a) is a new Excerpt with the old one's notation, whose mute
    //! and solo stay: they move to the new key.
    void movePart(PartKey from, PartKey to)
    {
        auto it = m_parts.find(from);
        if (it == m_parts.end()) {
            return;
        }
        NotationSoloMute kept = it->second;
        m_parts.erase(it);
        m_parts[to] = kept;
        if (m_currentPart == from) {
            m_currentPart = to;
        }
    }
    //! NotationSoloMuteState::read, of the part's file. False when it is empty (the part's stays as it was).
    bool readPart(PartKey part, const muse::ByteArray& json);
    //! NotationSoloMuteState::setTrackSoloMuteState on a part's (MasterNotation::initNotationSoloMuteState)
    void setPartTrackSoloMuteState(PartKey part, const mu::engraving::InstrumentTrackId& id, const SoloMuteState& state);
    //! NotationSoloMuteState::trackSoloMuteStateExists on a part's (item L5l10)
    bool partTrackSoloMuteStateExists(PartKey part, const mu::engraving::InstrumentTrackId& id) const;
    //! NotationSoloMuteState::write, the part's file. Empty for a part that has none.
    muse::ByteArray writePart(PartKey part) const;
    //! The notation shown, whose mute and solo trackSoloMuteState gives: a part, or nullptr for the score.
    void setCurrentNotation(PartKey part);
    PartKey currentNotation() const { return m_currentPart; }
    //! The parts' mute and solo of `other`, which the page kept when it opened another score (a new file read in
    //! place of the old one keeps the parts it had).
    void takePartsFrom(const LeveAudioSettings& other);

    const muse::String& activeSoundProfile() const { return m_activeSoundProfileName; }

private:
    //! A notation's mute and solo (NotationSoloMuteState): by track, and the tracks in the order they came (the
    //! desktop's map is an unordered_map; here it is the file's order, then the order they came, as writeTrackIds).
    struct NotationSoloMute {
        std::map<mu::engraving::InstrumentTrackId, SoloMuteState> states;
        std::vector<mu::engraving::InstrumentTrackId> order;
        void set(const mu::engraving::InstrumentTrackId& id, const SoloMuteState& state);
    };

    std::vector<mu::engraving::InstrumentTrackId> writeTrackIds() const;

    muse::audio::AudioOutputParams m_masterOutputParams;
    std::map<muse::audio::aux_channel_idx_t, muse::audio::AudioOutputParams> m_auxOutputParams;
    std::map<muse::audio::aux_channel_idx_t, SoloMuteState> m_auxSoloMuteStatesMap;
    std::map<mu::engraving::InstrumentTrackId, muse::audio::AudioInputParams> m_trackInputParamsMap;
    std::map<mu::engraving::InstrumentTrackId, muse::audio::AudioOutputParams> m_trackOutputParamsMap;
    std::map<mu::engraving::InstrumentTrackId, SoloMuteState> m_trackSoloMuteStatesMap;
    muse::String m_activeSoundProfileName;
    //! How m_trackInputParamsMap came to be, for writeTrackIds (as the prototype's ProjectAudioSettings, item L10u):
    //! the tracks read from the file, in the file's order; those the first load of a project without audio settings
    //! added; and each track added (true) or removed (false) since, in the order it happened.
    std::vector<mu::engraving::InstrumentTrackId> m_tracksReadOrder;
    std::vector<mu::engraving::InstrumentTrackId> m_tracksFirstAdded;
    std::vector<std::pair<mu::engraving::InstrumentTrackId, bool> > m_trackChanges;
    //! The tracks read are already in the desktop's order (keepReadOrder)
    bool m_readOrderIsListOrder = false;
    std::map<PartKey, NotationSoloMute> m_parts;
    PartKey m_currentPart = nullptr;
};
}
