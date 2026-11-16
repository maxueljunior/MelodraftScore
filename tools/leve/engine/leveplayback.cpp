/*
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * See leveplayback.h.
 */
#include "leveplayback.h"

#include <cmath>
#include <map>
#include <memory>
#include <optional>
#include <set>

#include <emscripten.h>

#include "global/async/asyncable.h"
#include "global/async/processevents.h"
#include "global/modularity/ioc.h"
#include "global/types/retval.h"

#include "draw/types/drawdata.h"

#include "audio/common/audiosanitizer.h"
#include "audio/common/audiotypes.h"
#include "audio/common/audioutils.h"
#include "audio/common/rpc/rpcpacker.h"
#include "audio/common/rpc/platform/web/webrpcchannel.h"
#include "audio/main/iplayer.h"
#include "audio/main/istartaudiocontroller.h"
#include "audio/main/internal/playback.h"
#include "audio/engine/internal/synthesizers/fluidsynth/soundmapping.h"

#include "engraving/dom/instrument.h"
#include "engraving/dom/masterscore.h"
#include "engraving/dom/measure.h"
#include "engraving/dom/page.h"
#include "engraving/dom/part.h"
#include "engraving/dom/repeatlist.h"
#include "engraving/dom/segment.h"
#include "engraving/dom/staff.h"
#include "engraving/dom/system.h"
#include "engraving/dom/tempo.h"
#include "engraving/dom/utils.h"
#include "engraving/playback/playbackmodel.h"
#include "engraving/playback/playbacksetupdataresolver.h"

#include "levearticulationprofiles.h"
#include "leveaudiosettings.h"

using namespace muse;
using namespace muse::audio;
using namespace muse::audio::rpc;
using namespace mu::engraving;

//! Tells the worker that the state changed; it asks for it (playbackState) at its own pace.
EM_JS(void, leve_play_changed, (), {
    if (Module.onPlayChange) {
        Module.onPlayChange();
    }
});

namespace {
const std::string MODULE = "leve";

//! As in src/playback/playbacktypes.h
constexpr aux_channel_idx_t AUX_CHANNEL_NUM = 2;
constexpr aux_channel_idx_t REVERB_CHANNEL_IDX = 0;
//! NotationPlayback: the silence after the last note
constexpr double PLAYBACK_TAIL_SECS = 3;

//! The desktop's settings the light version has no control for yet (NotationConfiguration and
//! PlaybackConfiguration, by default): chord symbols played, the metronome and the count-in off.
constexpr bool PLAY_CHORD_SYMBOLS = true;
constexpr bool METRONOME_ENABLED = false;
constexpr bool COUNT_IN_ENABLED = false;

//! PlaybackController::makeReverbOutputParams
AudioOutputParams makeReverbOutputParams()
{
    AudioFxParams reverbParams;
    reverbParams.resourceMeta = makeReverbMeta();
    reverbParams.categories.insert(AudioFxCategory::FxReverb);
    reverbParams.chainOrder = 0;
    reverbParams.active = true;

    AudioOutputParams result;
    result.fxChain.emplace(reverbParams.chainOrder, std::move(reverbParams));

    return result;
}

//! The mixer of the open score (its audiosettings.json), set by leve_open: playbackSetAudioSettings.
std::shared_ptr<leve::LeveAudioSettings> s_audioSettings;

leve::LeveAudioSettings& audioSettings()
{
    if (!s_audioSettings) {
        s_audioSettings = std::make_shared<leve::LeveAudioSettings>();
        s_audioSettings->read(ByteArray());
    }
    return *s_audioSettings;
}

//! NotationPlayback::init, with the settings above
void setupModel(PlaybackModel& model)
{
    model.setPlayRepeats(true);
    model.setPlayChordSymbols(PLAY_CHORD_SYMBOLS);
    model.setUseScoreDynamicsForOffstreamPlayback(true);
    model.setIsMetronomeEnabled(METRONOME_ENABLED);
}

//! PlaybackController::trackOutputParams
AudioOutputParams trackOutputParams(const PlaybackModel& model, const leve::LeveAudioSettings& settings,
                                    const InstrumentTrackId& instrumentTrackId)
{
    AudioOutputParams result = settings.trackOutputParams(instrumentTrackId);

    if (instrumentTrackId == model.metronomeTrackId()) {
        result.muted = !METRONOME_ENABLED && !COUNT_IN_ENABLED;
        return result;
    }

    if (model.isChordSymbolsTrack(instrumentTrackId)) {
        result.muted = !PLAY_CHORD_SYMBOLS;
    }

    return result;
}

//! PlaybackConfiguration::defaultAuxSendValue. For a Muse Sounds instrument the reverb send is the instrument's
//! own level (MuseSamplerInfo), which the web cannot know without MuseSampler: the default, as when that level is 0.
gain_t defaultAuxSendValue(aux_channel_idx_t /*index*/, AudioSourceType sourceType)
{
    constexpr gain_t DEFAULT_VALUE = 0.30f;

    if (sourceType == AudioSourceType::Vsti) {
        return 0.f;
    }

    return DEFAULT_VALUE;
}

//! PlaybackController::doAddTrack: the parameters a track is added to the audio engine with. The sound is the one
//! saved for the track. When there is none (a score saved without its mixer, or a new instrument), the desktop asks
//! the active sound profile (SoundProfilesRepository) for the instrument's: MuseScore Basic lists every
//! SoundFont under the generic setup data only (FluidResolver::refresh) and Muse Sounds is empty without
//! MuseSampler, so the answer is "none" and the audio engine gives the track its default sound (MS Basic, by the
//! instrument's MIDI program). Here that answer is given directly.
AudioParams trackParamsToAdd(const PlaybackModel& model, const leve::LeveAudioSettings& settings,
                             const InstrumentTrackId& instrumentTrackId)
{
    AudioInputParams inParams = settings.trackInputParams(instrumentTrackId);
    AudioOutputParams outParams = trackOutputParams(model, settings, instrumentTrackId);

    const bool isMetronome = model.metronomeTrackId() == instrumentTrackId;

    if (!isMetronome && outParams.auxSends.empty()) {
        AudioSourceType sourceType = inParams.isValid() ? inParams.type() : AudioSourceType::Fluid;

        for (aux_channel_idx_t idx = 0; idx < AUX_CHANNEL_NUM; ++idx) {
            gain_t signalAmount = defaultAuxSendValue(idx, sourceType);
            outParams.auxSends.emplace_back(AuxSendParams { signalAmount, true });
        }
    }

    return { std::move(inParams), std::move(outParams) };
}

//! PlaybackController::updateSoloMuteStates, without a range selection (playing a selection is item L5c): the
//! output parameters each added track gets once it is in the audio engine.
std::map<InstrumentTrackId, AudioOutputParams> soloMuteOutputParams(const PlaybackModel& model,
                                                                    const leve::LeveAudioSettings& settings,
                                                                    const std::set<InstrumentTrackId>& addedTracks)
{
    const InstrumentTrackIdSet existingTrackIdSet = model.existingTrackIdSet();
    bool hasSolo = false;

    for (const InstrumentTrackId& instrumentTrackId : existingTrackIdSet) {
        if (instrumentTrackId == model.metronomeTrackId()) {
            continue;
        }
        if (settings.trackSoloMuteState(instrumentTrackId).solo) {
            hasSolo = true;
            break;
        }
    }

    std::map<InstrumentTrackId, AudioOutputParams> result;
    for (const InstrumentTrackId& instrumentTrackId : existingTrackIdSet) {
        if (!muse::contains(addedTracks, instrumentTrackId)) {
            continue;
        }

        if (instrumentTrackId == model.metronomeTrackId()) {
            continue;
        }

        // 1. Recall the solo-mute state for this notation
        const auto& soloMuteState = settings.trackSoloMuteState(instrumentTrackId);

        // 2. Evaluate "force mute" (disabling the mute button)
        bool shouldForceMute = hasSolo && !soloMuteState.solo;
        if (model.isChordSymbolsTrack(instrumentTrackId) && !shouldForceMute) {
            shouldForceMute = !PLAY_CHORD_SYMBOLS;
        }

        // 3. Update params for playback / mixer
        AudioOutputParams params = trackOutputParams(model, settings, instrumentTrackId);
        params.solo = soloMuteState.solo;
        params.muted = soloMuteState.mute || shouldForceMute;
        params.forceMute = shouldForceMute;

        result.emplace(instrumentTrackId, std::move(params));
    }
    return result;
}

//! PlaybackController::addAuxTrack: the parameters an aux channel is added with
AudioOutputParams auxParamsToAdd(const leve::LeveAudioSettings& settings, aux_channel_idx_t index)
{
    AudioOutputParams outParams;

    if (settings.containsAuxOutputParams(index)) {
        outParams = settings.auxOutputParams(index);
    } else if (index == REVERB_CHANNEL_IDX) {
        outParams = makeReverbOutputParams();
    }

    return outParams;
}

//! PlaybackController::updateAuxMuteStates: the aux channel's parameters when its saved mute differs from them
std::optional<AudioOutputParams> auxMuteOutputParams(const leve::LeveAudioSettings& settings, aux_channel_idx_t index)
{
    auto soloMuteState = settings.auxSoloMuteState(index);

    AudioOutputParams params = settings.auxOutputParams(index);
    if (params.muted == soloMuteState.mute) {
        return std::nullopt;
    }

    params.muted = soloMuteState.mute;
    return params;
}

//! The part of StartAudioController the web needs: whether the audio engine has started.
class LeveStartAudio : public IStartAudioController
{
public:
    void startAudioProcessing(const IApplication::RunMode&) override {}
    void stopAudioProcessing() override {}
    bool isAudioStarted() const override { return m_isAudioStarted.val; }
    async::Channel<bool> isAudioStartedChanged() const override { return m_isAudioStarted.ch; }

    void setStarted() { m_isAudioStarted.set(true); }

private:
    ValCh<bool> m_isAudioStarted;
};

//! The articulation profiles PlaybackModel asks for (in the desktop app, the mpe module registers them at start).
void registerProfiles()
{
    static bool registered = false;
    if (!registered) {
        registered = true;
        modularity::globalIoc()->registerExport<mpe::IArticulationProfilesRepository>(MODULE, new leve::LeveArticulationProfiles());
    }
}

class LevePlayback : public async::Asyncable
{
public:
    void init()
    {
        modularity::ModulesIoC* ioc = modularity::globalIoc();

        AudioSanitizer::setupMainThread();

        m_rpcChannel = std::make_shared<WebRpcChannel>();
        m_rpcChannel->setupOnMain();
        ioc->registerExport<IRpcChannel>(MODULE, m_rpcChannel);

        m_startAudio = std::make_shared<LeveStartAudio>();
        ioc->registerExport<IStartAudioController>(MODULE, m_startAudio);

        registerProfiles();

        m_playback = std::make_shared<Playback>(nullptr);
        m_playback->init();

        //! StartAudioController::init
        m_rpcChannel->onMethod(Method::EngineRunning, [this](const Msg&) {
            m_isEngineRunning = true;
            sendEngineInit();
        });
    }

    //! StartAudioController::startAudioProcessing, with the output the page's driver opened (WebAudioDriver::open)
    //! and the desktop app's default settings (AudioConfiguration::engineConfig).
    void start(double sampleRate, int samplesPerChannel)
    {
        m_outputSpec.sampleRate = static_cast<sample_rate_t>(sampleRate);
        m_outputSpec.samplesPerChannel = static_cast<samples_t>(samplesPerChannel);
        m_outputSpec.audioChannelCount = 2;
        sendEngineInit();
    }

    bool isAudioStarted() const { return m_startAudio && m_startAudio->isAudioStarted(); }

    //! PlaybackController::resetCurrentSequence
    void resetCurrentSequence()
    {
        ++m_generation;
        m_playWhenLoaded = false;
        m_playWhenStarted = nullptr;

        if (m_player) {
            m_player->playbackPositionChanged().disconnect(this);
            m_player->playbackStatusChanged().disconnect(this);
        }

        if (m_currentSequenceId != -1) {
            m_playback->clearSources();
            m_playback->clearAllFx();
            m_playback->clearMasterOutputParams();
            m_playback->removeSequence(m_currentSequenceId);
        }

        m_currentTick = 0;
        m_position = 0.0;
        m_instrumentTrackIdMap.clear();
        m_auxTrackIdMap.clear();
        m_loadingTrackCount = 0;
        m_loaded = false;
        m_currentSequenceId = -1;
        m_player = nullptr;
        m_model = nullptr;
        m_score = nullptr;
        m_totalPlayTime = 0.0;
        leve_play_changed();
    }

    //! What the desktop does when a project opens: NotationPlayback::init, then PlaybackController's
    //! currentProjectChanged (a new sequence, its tracks and its player). Here at the first "play" of a score.
    void load(MasterScore* score)
    {
        if (m_score == score || !score) {
            return;
        }
        if (m_score) {
            resetCurrentSequence();
        }
        m_score = score;

        //! NotationPlayback::init, with the desktop's default settings: repeats and chord symbols played,
        //! the metronome off.
        m_model = std::make_unique<PlaybackModel>(nullptr);
        setupModel(*m_model);
        m_model->load(score);
        updateTotalPlayTime();

        const uint64_t generation = m_generation;
        m_playback->addSequence().onResolve(this, [this, generation](const TrackSequenceId& sequenceId) {
            if (generation != m_generation) {
                m_playback->removeSequence(sequenceId);
                return;
            }
            setupNewCurrentSequence(sequenceId);
        });
        leve_play_changed();
    }

    void command(MasterScore* score, const std::string& command, double value)
    {
        if (!score) {
            return;
        }
        if (!isAudioStarted()) {
            //! The audio engine has not answered yet that it started: "play" waits for it.
            if (command == "play") {
                m_playWhenStarted = score;
            }
            return;
        }
        load(score);

        if (command == "play") {
            if (!m_loaded) {
                m_playWhenLoaded = true;
                return;
            }
            togglePlay();
        } else if (!m_player) {
            return;
        } else if (command == "stop") {
            m_player->stop();
        } else if (command == "rewind") {
            //! PlaybackController::rewind
            seek(std::clamp(value, 0.0, m_totalPlayTime));
        } else if (command == "seek") {
            seek(std::clamp(value, 0.0, m_totalPlayTime));
        } else if (command == "tempo") {
            setTempoMultiplier(value);
        }
    }

    std::string state(MasterScore* score) const
    {
        const bool mine = m_score && m_score == score;
        const PlaybackStatus status = mine && m_player ? m_player->playbackStatus() : PlaybackStatus::Stopped;

        std::string json = "{\"started\": ";
        json += isAudioStarted() ? "true" : "false";
        json += std::string(", \"loaded\": ") + (mine && m_loaded ? "true" : "false");
        json += std::string(", \"status\": \"")
                + (status == PlaybackStatus::Running ? "running" : status == PlaybackStatus::Paused ? "paused" : "stopped") + "\"";
        if (score) {
            //! As the desktop's playback toolbar shows them (PlaybackToolBarModel): measure and beat from 1,
            //! the tempo with the multiplier.
            const int tick = mine ? m_currentTick : 0;
            const MeasureBeat beat = findBeat(score, tick);
            const int bpm = static_cast<int>(std::round(score->tempomap()->multipliedTempo(tick).toBPM().val));
            json += ", \"secs\": " + std::to_string(mine ? m_position : 0.0);
            json += ", \"total\": " + std::to_string(mine ? m_totalPlayTime : 0.0);
            json += ", \"tick\": " + std::to_string(tick);
            json += ", \"measure\": " + std::to_string(beat.measureIndex + 1);
            json += ", \"beat\": " + std::to_string(static_cast<int>(beat.beat) + 1);
            json += ", \"bpm\": " + std::to_string(bpm);
            json += ", \"multiplier\": " + std::to_string(score->tempomap()->tempoMultiplier().val);
            if (mine && status == PlaybackStatus::Running) {
                json += cursorJson(score, tick);
            }
        }
        json += "}";
        return json;
    }

private:
    void sendEngineInit()
    {
        if (!m_isEngineRunning || !m_outputSpec.isValid() || m_engineInitSent) {
            return;
        }
        m_engineInitSent = true;

        AudioEngineConfig conf;
        conf.autoProcessOnlineSoundsInBackground = true;
        conf.isLazyProcessingOfOnlineSoundsEnabled = true;
        conf.useSoundFontLowPassFilter = true;

        m_rpcChannel->send(rpc::make_request(Method::EngineInit, RpcPacker::pack(m_outputSpec, conf)), [this](const Msg&) {
            m_startAudio->setStarted();
            leve_play_changed();
            if (MasterScore* score = m_playWhenStarted) {
                m_playWhenStarted = nullptr;
                command(score, "play", 0.0);
            }
        });
    }

    //! NotationPlayback::updateTotalPlayTime
    static double totalPlayTime(MasterScore* score)
    {
        score->setExpandRepeats(true);
        int lastTick = score->repeatList(true).ticks();
        return score->utick2utime(lastTick) + PLAYBACK_TAIL_SECS;
    }

    void updateTotalPlayTime()
    {
        m_totalPlayTime = totalPlayTime(m_score);
        if (m_player) {
            m_player->setDuration(secsToMilisecs(secs_t(m_totalPlayTime)));
        }
    }

    //! NotationPlayback::secToTick
    int secToTick(double sec) const
    {
        m_score->setExpandRepeats(true);
        int utick = m_score->utime2utick(sec);
        return m_score->repeatList(true).utick2tick(utick);
    }

    //! PlaybackController::setupNewCurrentSequence. The master output is the score's (audiosettings.json).
    void setupNewCurrentSequence(const TrackSequenceId sequenceId)
    {
        m_playback->removeAllTracks(m_currentSequenceId);

        m_currentSequenceId = sequenceId;
        m_player = m_playback->player(sequenceId);

        m_playback->setMasterOutputParams(audioSettings().masterAudioOutputParams());

        setupSequenceTracks();
        setupSequencePlayer();
        leve_play_changed();
    }

    //! PlaybackController::setupSequenceTracks
    void setupSequenceTracks()
    {
        m_instrumentTrackIdMap.clear();
        m_loadingTrackCount = 0;

        const InstrumentTrackIdSet trackIdSet = m_model->existingTrackIdSet();

        for (const InstrumentTrackId& trackId : trackIdSet) {
            addTrack(trackId);
        }

        for (aux_channel_idx_t idx = 0; idx < AUX_CHANNEL_NUM; ++idx) {
            addAuxTrack(idx);
        }

        if (m_loadingTrackCount == 0) {
            onLoaded();
        }
    }

    void onAddFinished(uint64_t generation)
    {
        if (generation != m_generation) {
            return;
        }
        m_loadingTrackCount--;
        if (m_loadingTrackCount == 0) {
            onLoaded();
        }
    }

    void onLoaded()
    {
        m_loaded = true;
        leve_play_changed();
        if (m_playWhenLoaded) {
            m_playWhenLoaded = false;
            togglePlay();
        }
    }

    //! PlaybackController::addTrack: the track's name
    void addTrack(const InstrumentTrackId& instrumentTrackId)
    {
        if (m_model->metronomeTrackId() == instrumentTrackId) {
            doAddTrack(instrumentTrackId, "Metronome");
            return;
        }

        const Part* part = m_score->partById(instrumentTrackId.partId);
        if (!part) {
            return;
        }

        if (m_model->isChordSymbolsTrack(instrumentTrackId)) {
            doAddTrack(instrumentTrackId, "Chords." + part->partName().toStdString());
            return;
        }

        if (instrumentTrackId.instrumentId == part->instrument()->id()) {
            doAddTrack(instrumentTrackId, part->partName().toStdString());
            return;
        }

        const Instrument* instrument = part->instrumentById(instrumentTrackId.instrumentId);
        if (instrument != nullptr) {
            doAddTrack(instrumentTrackId, "(" + instrument->trackName().toStdString() + ")");
        }
    }

    //! PlaybackController::doAddTrack: the track goes to the audio engine with the score's mixer
    //! (trackParamsToAdd), and what the audio engine applied is kept as the score's, as the desktop does.
    void doAddTrack(const InstrumentTrackId& instrumentTrackId, const std::string& title)
    {
        if (!instrumentTrackId.isValid()) {
            return;
        }

        mpe::PlaybackData playbackData = m_model->resolveTrackPlaybackData(instrumentTrackId);
        if (!playbackData.isValid()) {
            return;
        }

        AudioParams params = trackParamsToAdd(*m_model, audioSettings(), instrumentTrackId);

        const uint64_t generation = m_generation;

        m_playback->addTrack(m_currentSequenceId, title, std::move(playbackData), std::move(params))
        .onResolve(this, [this, generation, instrumentTrackId](const TrackId trackId, const AudioParams& appliedParams) {
            if (generation != m_generation) {
                return;
            }
            m_instrumentTrackIdMap.insert({ instrumentTrackId, trackId });

            audioSettings().setTrackInputParams(instrumentTrackId, appliedParams.in);
            audioSettings().setTrackOutputParams(instrumentTrackId, appliedParams.out);

            updateSoloMuteStates();

            onAddFinished(generation);
        })
        .onReject(this, [this, generation](int code, const std::string& msg) {
            LOGE() << "can't add a new track, code: [" << code << "] " << msg;
            onAddFinished(generation);
        });

        m_loadingTrackCount++;
    }

    //! PlaybackController::addAuxTrack
    void addAuxTrack(aux_channel_idx_t index)
    {
        AudioOutputParams outParams = auxParamsToAdd(audioSettings(), index);

        //! resolveAuxTrackTitle, without the effect's name
        const std::string title = "Aux " + std::to_string(index + 1);
        const uint64_t generation = m_generation;

        m_playback->addAuxTrack(m_currentSequenceId, title, outParams)
        .onResolve(this, [this, generation, index](const TrackId trackId, const AudioOutputParams& appliedParams) {
            if (generation != m_generation) {
                return;
            }
            m_auxTrackIdMap.insert({ index, trackId });

            audioSettings().setAuxOutputParams(index, appliedParams);

            updateSoloMuteStates();
            onAddFinished(generation);
        })
        .onReject(this, [this, generation](int code, const std::string& msg) {
            LOGE() << "can't add a new aux track, code: [" << code << "] " << msg;
            onAddFinished(generation);
        });

        m_loadingTrackCount++;
    }

    //! PlaybackController::updateSoloMuteStates and updateAuxMuteStates: the saved mute and solo of each track
    //! that is in the audio engine.
    void updateSoloMuteStates()
    {
        std::set<InstrumentTrackId> added;
        for (const auto& pair : m_instrumentTrackIdMap) {
            added.insert(pair.first);
        }

        for (auto& [instrumentTrackId, params] : soloMuteOutputParams(*m_model, audioSettings(), added)) {
            m_playback->setOutputParams(m_currentSequenceId, m_instrumentTrackIdMap.at(instrumentTrackId), std::move(params));
        }

        for (const auto& pair : m_auxTrackIdMap) {
            if (std::optional<AudioOutputParams> params = auxMuteOutputParams(audioSettings(), pair.first)) {
                m_playback->setOutputParams(m_currentSequenceId, pair.second, std::move(*params));
            }
        }
    }

    //! PlaybackController::setupSequencePlayer
    void setupSequencePlayer()
    {
        m_player->playbackPositionChanged().onReceive(this, [this](const secs_t pos) {
            m_position = pos;
            m_currentTick = secToTick(pos);
            leve_play_changed();

            if (pos + milisecsToSecs(1) >= secs_t(m_totalPlayTime)) {
                m_player->stop();
            }
        });

        m_player->playbackStatusChanged().onReceive(this, [](PlaybackStatus) {
            leve_play_changed();
        });

        m_player->setDuration(secsToMilisecs(secs_t(m_totalPlayTime)));
    }

    bool isPlaying() const { return m_player && m_player->playbackStatus() == PlaybackStatus::Running; }
    bool isPaused() const { return m_player && m_player->playbackStatus() == PlaybackStatus::Paused; }

    //! PlaybackController::togglePlay
    void togglePlay()
    {
        if (!m_player) {
            return;
        }

        if (isPlaying()) {
            m_player->pause();
        } else if (isPaused()) {
            m_model->sendEventsForChangedTracks();

            secs_t pos = m_player->playbackPosition();
            if (pos == secs_t(m_totalPlayTime)) {
                seek(0.0);
            }

            resume();
        } else {
            m_model->sendEventsForChangedTracks();

            play();
        }
    }

    //! PlaybackController::play, without the loop and the count-in
    void play()
    {
        const uint64_t generation = m_generation;
        m_player->prepareToPlay().onResolve(this, [this, generation](const Ret& ret) {
            if (generation != m_generation || !m_player) {
                return;
            }

            if (!ret) {
                LOGE() << ret.toString();
            }

            m_player->play(0.);
        });
    }

    //! PlaybackController::resume
    void resume()
    {
        const uint64_t generation = m_generation;
        m_player->prepareToPlay().onResolve(this, [this, generation](const Ret& ret) {
            if (generation != m_generation || !m_player) {
                return;
            }

            if (!ret) {
                LOGE() << ret.toString();
            }

            m_player->resume(0.);
        });
    }

    void seek(double secs)
    {
        m_player->seek(secs_t(secs), true);
    }

    //! PlaybackController::setTempoMultiplier and NotationPlayback::setTempoMultiplier
    void setTempoMultiplier(double multiplier)
    {
        const int tick = m_currentTick;
        const bool playing = isPlaying();

        if (playing) {
            m_player->pause();
        }

        if (m_score->tempomap()->setTempoMultiplier(multiplier)) {
            m_score->updateRepeatListTempo();
            m_model->reload();
            updateTotalPlayTime();
        }

        //! PlaybackController::seekRawTick (it does nothing when the tick is the current one)
        m_score->setExpandRepeats(true);
        const int playedTick = m_score->repeatList(true).tick2utick(tick);
        seek(m_score->utick2utime(playedTick));

        if (playing) {
            resume();
        }
        leve_play_changed();
    }

public:
    //! PlaybackCursor::resolveCursorRectByTick, with the rectangle given inside its page (the desktop draws all
    //! the pages on one canvas; the web page draws each page on its own).
    static std::string cursorJson(const MasterScore* score, int _tick)
    {
        const Fraction tick = Fraction::fromTicks(_tick);

        const Measure* measure = score->tick2measureMM(tick);
        if (!measure) {
            return std::string();
        }

        const System* system = measure->system();
        if (!system || !system->page() || system->staves().empty()) {
            return std::string();
        }

        double x = 0.0;
        Segment* s = nullptr;
        for (s = measure->first(SegmentType::ChordRest); s;) {
            Fraction t1 = s->tick();
            int x1 = s->canvasPos().x();
            double x2 = 0.0;
            Fraction t2;

            Segment* ns = s->next(SegmentType::ChordRest);
            while (ns && !ns->visible()) {
                ns = ns->next(SegmentType::ChordRest);
            }

            if (ns) {
                t2 = ns->tick();
                x2 = ns->canvasPos().x();
            } else {
                t2 = measure->endTick();
                // measure->width is not good enough because of courtesy keysig, timesig
                const Segment* seg = measure->findSegment(SegmentType::EndBarLine, measure->endTick());
                if (seg) {
                    x2 = seg->canvasPos().x();
                } else {
                    x2 = measure->canvasPos().x() + measure->width(); // safety, should not happen
                }
            }

            if (tick >= t1 && tick < t2) {
                Fraction dt = t2 - t1;
                double dx = x2 - x1;
                x = x1 + dx * (tick - t1).ticks() / dt.ticks();
                break;
            }
            s = ns;
        }

        if (!s) {
            return std::string();
        }

        const double _spatium = score->style().spatium();

        x -= _spatium;

        const double y = system->staffCanvasYpage(0) - 3 * _spatium;
        const double w = 0.4 * _spatium;
        //
        // set cursor height for whole system
        //
        double y2 = 0.0;

        for (size_t i = 0; i < score->nstaves(); ++i) {
            const SysStaff* ss = system->staff(i);
            if (!ss->show() || !score->staff(i)->show()) {
                continue;
            }
            y2 = ss->bbox().bottom();
        }

        const double h = y2 + 6 * _spatium;

        //! Inside the page, and in the units of the draw commands (leve_page_json paints at DrawData::CANVAS_DPI;
        //! the score's own units are 1/DPI inch).
        const Page* page = system->page();
        const PointF origin = page->canvasPos();
        const double scale = muse::draw::DrawData::CANVAS_DPI / mu::engraving::DPI;
        return ", \"cursor\": {\"page\": " + std::to_string(page->pageNumber())
               + ", \"x\": " + std::to_string((x - origin.x()) * scale)
               + ", \"y\": " + std::to_string((y - origin.y()) * scale)
               + ", \"w\": " + std::to_string(w * scale)
               + ", \"h\": " + std::to_string(h * scale) + "}";
    }

private:
    std::shared_ptr<WebRpcChannel> m_rpcChannel;
    std::shared_ptr<LeveStartAudio> m_startAudio;
    std::shared_ptr<Playback> m_playback;
    bool m_isEngineRunning = false;
    bool m_engineInitSent = false;
    OutputSpec m_outputSpec;

    MasterScore* m_score = nullptr;
    std::unique_ptr<PlaybackModel> m_model;
    //! Goes up when the sequence is dropped: an answer that comes later is for a score no longer open.
    uint64_t m_generation = 0;
    TrackSequenceId m_currentSequenceId = -1;
    IPlayerPtr m_player;
    std::map<InstrumentTrackId, TrackId> m_instrumentTrackIdMap;
    std::map<aux_channel_idx_t, TrackId> m_auxTrackIdMap;
    int m_loadingTrackCount = 0;
    bool m_loaded = false;
    bool m_playWhenLoaded = false;
    //! The score "play" was asked for before the audio engine had started
    MasterScore* m_playWhenStarted = nullptr;
    double m_totalPlayTime = 0.0;
    double m_position = 0.0;
    int m_currentTick = 0;
};

LevePlayback* s_playback = nullptr;

std::string jsonString(const std::string& text)
{
    std::string result = "\"";
    for (const char c : text) {
        if (c == '"' || c == '\\') {
            result += '\\';
        }
        result += c;
    }
    return result + "\"";
}

//! The parameters as the tools compare them: {"id", "type", "vendor", "attributes", "config"}
std::string inputParamsJson(const AudioInputParams& in)
{
    std::string json = "{\"id\": " + jsonString(in.resourceMeta.id)
                       + ", \"type\": " + jsonString(audioResourceTypeToString(in.resourceMeta.type).toStdString())
                       + ", \"vendor\": " + jsonString(in.resourceMeta.vendor) + ", \"attributes\": {";
    bool first = true;
    for (const auto& [key, value] : in.resourceMeta.attributes) {
        json += std::string(first ? "" : ", ") + jsonString(key.toStdString()) + ": " + jsonString(value.toStdString());
        first = false;
    }
    json += "}, \"config\": [";
    first = true;
    for (const auto& pair : in.configuration) {
        json += std::string(first ? "" : ", ") + jsonString(pair.first);
        first = false;
    }
    return json + "]}";
}

//! {"volume", "balance", "solo", "muted", "forceMute", "auxSends": [[amount, active]], "fx": [[order, id, active]]}
std::string outputParamsJson(const AudioOutputParams& out)
{
    std::string json = "{\"volume\": " + std::to_string(out.volume.raw()) + ", \"balance\": " + std::to_string(out.balance)
                       + ", \"solo\": " + (out.solo ? "true" : "false") + ", \"muted\": " + (out.muted ? "true" : "false")
                       + ", \"forceMute\": " + (out.forceMute ? "true" : "false") + ", \"auxSends\": [";
    bool first = true;
    for (const AuxSendParams& send : out.auxSends) {
        json += std::string(first ? "" : ", ") + "[" + std::to_string(send.signalAmount) + ", " + (send.active ? "true" : "false") + "]";
        first = false;
    }
    json += "], \"fx\": [";
    first = true;
    for (const auto& [order, fx] : out.fxChain) {
        json += std::string(first ? "" : ", ") + "[" + std::to_string(order) + ", " + jsonString(fx.resourceMeta.id) + ", "
                + (fx.active ? "true" : "false") + "]";
        first = false;
    }
    return json + "]}";
}
}

void leve::playbackSetAudioSettings(const ByteArray& json, const SettingsCompat* compat)
{
    s_audioSettings = std::make_shared<LeveAudioSettings>();
    if (!s_audioSettings->read(json) && compat) {
        s_audioSettings->applyCompat(*compat);
    }
}

void leve::playbackInit()
{
    if (s_playback) {
        return;
    }
    s_playback = new LevePlayback();
    s_playback->init();
}

bool leve::playbackInited()
{
    return s_playback != nullptr;
}

void leve::playbackStart(double sampleRate, int samplesPerChannel)
{
    if (s_playback) {
        s_playback->start(sampleRate, samplesPerChannel);
    }
}

void leve::playbackScoreClosing()
{
    if (s_playback) {
        s_playback->resetCurrentSequence();
        playbackPump();
    }
}

void leve::playbackCommand(MasterScore* score, const std::string& command, double value)
{
    if (s_playback && (s_playback->isAudioStarted() || command != "tempo")) {
        s_playback->command(score, command, value);
        return;
    }

    //! Before the first "play" the speed can already be set: it is the score's (NotationPlayback::setTempoMultiplier),
    //! and the playback events are made with it when they are made.
    if (score && command == "tempo") {
        if (score->tempomap()->setTempoMultiplier(value)) {
            score->updateRepeatListTempo();
        }
        leve_play_changed();
    }
}

void leve::playbackPump()
{
    //! A delivered call can queue another (a promise resolved inside a promise), so a few rounds.
    for (int i = 0; i < 8; ++i) {
        async::processMessages();
    }
}

std::string leve::playbackState(MasterScore* score)
{
    //! Before the first "play" there is no audio, but the tempo and the position shown are the score's.
    static const LevePlayback idle;
    return (s_playback ? s_playback : &idle)->state(score);
}

//! For tools/leve/check-playback.mjs: the notes PlaybackModel makes for the score, as the audio engine gets them
//! (one list per track; per note its start and length in microseconds, nominal and after the articulations,
//! the MIDI pitch, the dynamic level and the tick it starts at), and the articulation profiles as they were read.
std::string leve::playbackDump(MasterScore* score)
{
    if (!score) {
        return "{}";
    }
    registerProfiles();

    PlaybackModel model(nullptr);
    setupModel(model);
    model.load(score);

    //! The mixer as the live path sends it (LevePlayback: setupNewCurrentSequence, doAddTrack, addAuxTrack, then
    //! updateSoloMuteStates), on a copy of the score's settings, taking what the audio engine applies to be what
    //! was sent.
    leve::LeveAudioSettings settings = audioSettings();
    std::map<InstrumentTrackId, AudioParams> sent;
    std::set<InstrumentTrackId> added;
    for (const InstrumentTrackId& trackId : model.existingTrackIdSet()) {
        if (!trackId.isValid() || !model.resolveTrackPlaybackData(trackId).isValid()) {
            continue;
        }
        AudioParams params = trackParamsToAdd(model, settings, trackId);
        settings.setTrackInputParams(trackId, params.in);
        settings.setTrackOutputParams(trackId, params.out);
        sent.emplace(trackId, std::move(params));
        added.insert(trackId);
    }
    for (auto& [trackId, out] : soloMuteOutputParams(model, settings, added)) {
        sent[trackId].out = std::move(out);
    }

    std::string json = "{\"master\": " + outputParamsJson(settings.masterAudioOutputParams()) + ", \"aux\": [";
    for (aux_channel_idx_t idx = 0; idx < AUX_CHANNEL_NUM; ++idx) {
        settings.setAuxOutputParams(idx, auxParamsToAdd(settings, idx));
        const std::optional<AudioOutputParams> muted = auxMuteOutputParams(settings, idx);
        json += std::string(idx ? ", " : "") + outputParamsJson(muted ? *muted : settings.auxOutputParams(idx));
    }
    json += "], \"tracks\": [";
    bool firstTrack = true;
    for (const InstrumentTrackId& trackId : model.existingTrackIdSet()) {
        const mpe::PlaybackData& data = model.resolveTrackPlaybackData(trackId);
        json += firstTrack ? "" : ", ";
        firstTrack = false;
        json += "{\"part\": \"" + std::to_string(trackId.partId.toUint64()) + "\", \"instrument\": \""
                + trackId.instrumentId.toStdString() + "\", \"setup\": \"" + data.setupData.toString().toStdString() + "\"";
        auto params = sent.find(trackId);
        if (params != sent.end()) {
            json += ", \"in\": " + inputParamsJson(params->second.in) + ", \"out\": " + outputParamsJson(params->second.out);
        }
        json += ", \"notes\": [";
        bool firstNote = true;
        for (const auto& pair : data.originEvents) {
            for (const mpe::PlaybackEvent& event : pair.second) {
                if (!std::holds_alternative<mpe::NoteEvent>(event)) {
                    continue;
                }
                const mpe::NoteEvent& note = std::get<mpe::NoteEvent>(event);
                const mpe::ArrangementContext& a = note.arrangementCtx();
                const int midiPitch = note.pitchCtx().nominalPitchLevel / mpe::PITCH_LEVEL_STEP + mpe::ZERO_PITCH_LEVEL_MIDI_EQUIVALENT;
                score->setExpandRepeats(true);
                const int utick = score->utime2utick(a.nominalTimestamp / 1000000.0);
                json += firstNote ? "" : ", ";
                firstNote = false;
                json += "[" + std::to_string(a.nominalTimestamp) + ", " + std::to_string(a.nominalDuration)
                        + ", " + std::to_string(a.actualTimestamp) + ", " + std::to_string(a.actualDuration)
                        + ", " + std::to_string(midiPitch) + ", " + std::to_string(note.expressionCtx().nominalDynamicLevel)
                        + ", " + std::to_string(utick) + "]";
            }
        }
        json += "]}";
    }
    json += "], \"total\": " + std::to_string(score->utick2utime(score->repeatList(true).ticks()) + PLAYBACK_TAIL_SECS);

    json += ", \"profiles\": {";
    std::shared_ptr<mpe::IArticulationProfilesRepository> repository
        = modularity::globalIoc()->resolve<mpe::IArticulationProfilesRepository>(MODULE);
    bool firstProfile = true;
    for (const std::string& file : LeveArticulationProfiles::files()) {
        mpe::ArticulationsProfilePtr profile = repository->loadProfile(io::path_t(":/" + file));
        json += std::string(firstProfile ? "" : ", ") + "\"" + file + "\": {";
        firstProfile = false;
        if (profile) {
            //! In the order of the types, so the same text comes out every time.
            std::map<int, const mpe::ArticulationPattern*> patterns;
            for (const auto& pair : profile->data()) {
                patterns[static_cast<int>(pair.first)] = &pair.second;
            }
            bool firstPattern = true;
            for (const auto& [type, pattern] : patterns) {
                json += std::string(firstPattern ? "" : ", ") + "\"" + std::to_string(type) + "\": [";
                firstPattern = false;
                bool firstSegment = true;
                for (const auto& [position, segment] : *pattern) {
                    json += std::string(firstSegment ? "" : ", ") + "[" + std::to_string(position)
                            + ", " + std::to_string(segment.arrangementPattern.durationFactor)
                            + ", " + std::to_string(segment.arrangementPattern.timestampOffset) + ", [";
                    firstSegment = false;
                    bool first = true;
                    for (const auto& [at, value] : segment.pitchPattern.pitchOffsetMap) {
                        json += std::string(first ? "" : ", ") + std::to_string(at) + ", " + std::to_string(value);
                        first = false;
                    }
                    json += "], [";
                    first = true;
                    for (const auto& [at, value] : segment.expressionPattern.dynamicOffsetMap) {
                        json += std::string(first ? "" : ", ") + std::to_string(at) + ", " + std::to_string(value);
                        first = false;
                    }
                    json += "]]";
                }
                json += "]";
            }
        }
        json += "}";
    }
    json += "}}";
    return json;
}

//! Item L5d: the SoundFont programs each track may ask FluidSynth for once it is in the audio engine, so the page
//! downloads only those parts of the sound font before the tracks are added. The tracks are PlaybackModel's
//! (updateSetupData: each instrument of each part, the chord symbols of a part that has them, the metronome), each
//! with the sound it is added with (trackParamsToAdd). The programs are the audio engine's own choice
//! (FluidSynth::setupSound, ChannelMap in soundmapping.h): the instrument's standard program, then one per
//! articulation that has a sound of its own. `channels` is the most MIDI channels the track can take (ChannelMap: one
//! per voice and articulation), since FluidSynth plays channel 10 as drums. The page knows the font's presets, and
//! so whether a saved sound names one of them (FluidResolver) and what FluidSynth falls back to.
std::string leve::playbackSounds(MasterScore* score)
{
    if (!score) {
        return "[]";
    }

    PlaybackModel model(nullptr);
    PlaybackSetupDataResolver resolver;
    std::vector<std::pair<InstrumentTrackId, mpe::PlaybackSetupData> > tracks;
    std::set<InstrumentTrackId> seen;
    for (const Part* part : score->parts()) {
        for (const auto& pair : part->instruments()) {
            const InstrumentTrackId trackId { part->id(), pair.second->id() };
            if (!trackId.isValid() || !seen.insert(trackId).second) {
                continue;
            }
            mpe::PlaybackSetupData setupData;
            resolver.resolveSetupData(pair.second, setupData);
            tracks.emplace_back(trackId, std::move(setupData));
        }
        if (part->hasChordSymbol()) {
            mpe::PlaybackSetupData setupData;
            resolver.resolveChordSymbolsSetupData(part->instrument(), setupData);
            tracks.emplace_back(model.chordSymbolsTrackId(part->id()), std::move(setupData));
        }
    }
    mpe::PlaybackSetupData metronome;
    resolver.resolveMetronomeSetupData(metronome);
    tracks.emplace_back(model.metronomeTrackId(), std::move(metronome));

    std::string json = "[";
    for (const auto& [trackId, setupData] : tracks) {
        if (!setupData.isValid()) {
            continue;
        }
        const AudioInputParams in = audioSettings().trackInputParams(trackId);
        const midi::Programs& standard = synth::findPrograms(setupData);
        const synth::ArticulationMapping& articulations = synth::articulationSounds(setupData);

        json += json.size() > 1 ? ", " : "";
        json += "{\"sound\": " + jsonString(in.isValid() && in.type() == AudioSourceType::Fluid ? in.resourceMeta.id : "")
                + ", \"programs\": [[" + std::to_string(standard.at(0).bank) + ", " + std::to_string(standard.at(0).program) + "]";
        for (const auto& [type, program] : articulations) {
            json += ", [" + std::to_string(program.bank) + ", " + std::to_string(program.program) + "]";
        }
        json += "], \"channels\": " + std::to_string(mpe::MAX_VOICES * (1 + articulations.size())) + "}";
    }
    return json + "]";
}

std::string leve::playbackCursor(MasterScore* score, int tick)
{
    if (!score) {
        return "{}";
    }
    const std::string cursor = LevePlayback::cursorJson(score, tick);
    return cursor.empty() ? "{}" : "{" + cursor.substr(2) + "}";
}

std::string leve::playbackFiles()
{
    std::string json = "[";
    for (const std::string& file : LeveArticulationProfiles::files()) {
        json += (json.size() > 1 ? ", \"" : "\"") + file + "\"";
    }
    return json + "]";
}
