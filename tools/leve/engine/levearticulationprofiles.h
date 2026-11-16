/*
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * The articulation profiles the playback events are made with (how long a staccato note sounds, and so on).
 * The same as MuseScore's ArticulationProfilesRepository (src/framework/mpe/internal), which reads them with
 * Qt's JSON classes: here the same files are read with MuseScore's own JSON reader, with the same steps.
 * Only reading: the desktop app's editor of these profiles is a developer tool.
 */
#pragma once

#include <map>

#include "mpe/iarticulationprofilesrepository.h"

namespace muse {
class JsonArray;
class JsonObject;
}

namespace leve {
class LeveArticulationProfiles : public muse::mpe::IArticulationProfilesRepository
{
public:
    //! The profile files, as paths under /res without the "/res/" (for the page to download them before playing).
    static std::vector<std::string> files();

    muse::mpe::ArticulationsProfilePtr createNew() const override;
    muse::mpe::ArticulationsProfilePtr defaultProfile(const muse::mpe::ArticulationFamily family) const override;
    muse::mpe::ArticulationsProfilePtr loadProfile(const muse::io::path_t& path) const override;
    void saveProfile(const muse::io::path_t& path, const muse::mpe::ArticulationsProfilePtr profilePtr) override;
    muse::async::Channel<muse::io::path_t> profileChanged() const override;

private:
    muse::mpe::ArticulationPattern patternsScopeFromJson(const muse::JsonArray& array) const;
    muse::mpe::ArrangementPattern arrangementPatternFromJson(const muse::JsonObject& obj) const;
    muse::mpe::PitchPattern pitchPatternFromJson(const muse::JsonObject& obj) const;
    muse::mpe::ExpressionPattern expressionPatternFromJson(const muse::JsonObject& obj) const;

    mutable std::map<muse::mpe::ArticulationFamily, muse::mpe::ArticulationsProfilePtr> m_defaultProfiles;
    muse::async::Channel<muse::io::path_t> m_profileChanged;
};
}
