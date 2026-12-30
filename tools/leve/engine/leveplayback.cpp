/*
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * See leveplayback.h.
 */
#include "leveplayback.h"

#include <algorithm>
#include <climits>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <map>
#include <memory>
#include <optional>
#include <set>
#include <utility>
#include <vector>

#include <emscripten.h>

#include "global/containers.h"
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

#include "engraving/compat/dummyelement.h"
#include "engraving/dom/chord.h"
#include "engraving/dom/drumset.h"
#include "engraving/dom/factory.h"
#include "engraving/dom/input.h"
#include "engraving/dom/instrument.h"
#include "engraving/dom/linkedobjects.h"
#include "engraving/dom/note.h"
#include "engraving/dom/masterscore.h"
#include "engraving/dom/measure.h"
#include "engraving/dom/page.h"
#include "engraving/dom/part.h"
#include "engraving/dom/repeatlist.h"
#include "engraving/dom/segment.h"
#include "engraving/dom/sig.h"
#include "engraving/dom/soundflag.h"
#include "engraving/dom/staff.h"
#include "engraving/dom/stafftext.h"
#include "engraving/dom/system.h"
#include "engraving/dom/tempo.h"
#include "engraving/dom/text.h"
#include "engraving/dom/utils.h"
#include "engraving/iengravingfont.h"
#include "engraving/playback/playbackcontext.h"
#include "engraving/playback/playbackmodel.h"
#include "engraving/playback/playbacksetupdataresolver.h"

#include "levearticulationprofiles.h"
#include "leveaudiosettings.h"
#include "leveconfiguration.h"
#include "leveselection.h"
#include "levesoundfontpresets.h"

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

//! A mixer channel's meters changed (MixerChannelItem::subscribeOnAudioSignalChanges): the channel's id and the
//! pressure of each side in dBFS, NaN for a side the change does not have. Only while the page shows the meters.
EM_JS(void, leve_meter_changed, (const char* channel, double left, double right), {
    if (Module.onMeter) {
        Module.onMeter(UTF8ToString(channel), left, right);
    }
});

//! File > Export of audio (AbstractAudioWriter): how far the audio engine is with the file, as SaveSoundTrackProgress
//! sends it (stage 1 while it processes online sounds, 0 while it writes the file).
EM_JS(void, leve_export_progress, (double current, double total, int stage), {
    if (Module.onExportProgress) {
        Module.onExportProgress(current, total, stage);
    }
});

//! The export `id` ended: written (1), failed or cancelled (0, with the audio engine's message). The file's bytes came
//! before, on the audio engine's port (PARITY_EXPORTED_AUDIO, from the web prototype's engineplayback.cpp).
EM_JS(void, leve_export_done, (int id, int ok, const char* message), {
    if (Module.onExportDone) {
        Module.onExportDone(id, ok, UTF8ToString(message));
    }
});

namespace {
const std::string MODULE = "leve";

//! The page shows the mixer's meters (its panel is open, in a tab on screen).
bool s_metersOn = false;
//! Each channel's last pressures (left, right), which the page gets when it shows the meters again: the audio engine
//! streams only changes.
std::map<std::string, std::pair<double, double> > s_meterLast;

//! As in src/playback/playbacktypes.h
constexpr aux_channel_idx_t AUX_CHANNEL_NUM = 2;
constexpr aux_channel_idx_t REVERB_CHANNEL_IDX = 0;
//! NotationPlayback: the silence after the last note
constexpr double PLAYBACK_TAIL_SECS = 3;

//! The playback settings of NotationConfiguration (application/playback/...), with the desktop's defaults: repeats
//! and chord symbols played, the metronome and the count-in off. They are the app's, not the score's: the page keeps
//! them and sets them (leve::playbackCommand, "settings") when the engine starts.
struct PlaybackSettings {
    bool playRepeats = true;
    bool playChordSymbols = true;
    bool metronome = false;
    bool countIn = false;
};
PlaybackSettings s_settings;

//! Preferences > Audio & MIDI > "Use warmer instrument sound" (AudioConfiguration's synthesizer/useSoundFontLowPassFilter,
//! on by default): the one setting of AudioConfiguration::engineConfig the page has. The page sets it
//! (leve::playbackCommand, "soundfont-lowpass") when the engine starts and when it changes (item L3i).
bool s_useSoundFontLowPassFilter = true;

//! NotationPlayback's loop: the score keeps the boundaries (MasterScore::loopBoundaryTick), NotationPlayback whether
//! the loop is on. Here for the open score, which is the only one the engine holds.
struct LoopState {
    const MasterScore* score = nullptr;
    bool enabled = false;
};
LoopState s_loop;

//! NotationPlayback::loopBoundaries
struct LoopBoundaries {
    Fraction loopInTick;
    Fraction loopOutTick;
    bool enabled = false;

    bool isNull() const { return loopInTick.isZero() && loopOutTick.isZero(); }
};

LoopBoundaries loopBoundaries(const MasterScore* score)
{
    LoopBoundaries result;
    if (score) {
        result.loopInTick = score->loopInTick();
        result.loopOutTick = score->loopOutTick();
        result.enabled = s_loop.score == score && s_loop.enabled;
    }
    return result;
}

//! NotationPlayback::isLoopEnabled
bool isLoopEnabled(const MasterScore* score)
{
    const LoopBoundaries loop = loopBoundaries(score);
    return !loop.isNull() && loop.enabled;
}

//! NotationPlayback::setLoopBoundariesEnabled
void setLoopBoundariesEnabled(const MasterScore* score, bool enabled)
{
    s_loop.score = score;
    s_loop.enabled = enabled;
}

//! INotationPlayback::BoundaryTick
enum BoundaryTick {
    FirstScoreTick = 0,
    SelectedNoteTick,
    LastScoreTick
};

//! NotationPlayback::addLoopIn
void addLoopIn(MasterScore* score, int _tick)
{
    Fraction tick = Fraction::fromTicks(_tick);

    if (_tick == BoundaryTick::SelectedNoteTick) {
        tick = score->pos();
    }

    if (tick >= score->loopOutTick()) { // If In pos >= Out pos, reset Out pos to end of score
        score->setLoopOutTick(score->lastMeasure()->endTick());
    }

    score->setLoopInTick(tick);
}

//! NotationPlayback::addLoopOut
void addLoopOut(MasterScore* score, int _tick)
{
    Fraction tick = Fraction::fromTicks(_tick);

    if (_tick == BoundaryTick::SelectedNoteTick) {
        tick = score->pos() + score->inputState().ticks();
    }

    if (tick <= score->loopInTick()) { // If Out pos <= In pos, reset In pos to beginning of score
        score->setLoopInTick(Fraction(0, 1));
    } else {
        if (tick > score->lastMeasure()->endTick()) {
            tick = score->lastMeasure()->endTick();
        }
    }

    score->setLoopOutTick(tick);
}

//! NotationPlayback::addLoopBoundary
void addLoopBoundary(MasterScore* score, LoopBoundaryType boundaryType, int tick)
{
    const Measure* first = score->firstMeasure();
    const Measure* last = score->lastMeasure();
    if (!first || !last) {
        return;
    }

    if (tick == BoundaryTick::FirstScoreTick) {
        tick = first->tick().ticks();
    } else if (tick == BoundaryTick::LastScoreTick) {
        tick = last->endTick().ticks();
    }

    switch (boundaryType) {
    case LoopBoundaryType::LoopIn:
        addLoopIn(score, tick);
        break;
    case LoopBoundaryType::LoopOut:
        addLoopOut(score, tick);
        break;
    case LoopBoundaryType::Unknown:
        break;
    }
}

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
//! Whether the open score's audiosettings.json is written when it is saved (playbackAudioSettingsToWrite): it had
//! one, or the mixer changed something
bool s_writeAudioSettings = false;

leve::LeveAudioSettings& audioSettings()
{
    if (!s_audioSettings) {
        s_audioSettings = std::make_shared<leve::LeveAudioSettings>();
        s_audioSettings->read(ByteArray());
    }
    return *s_audioSettings;
}

//! The score shown (item L7): a part's, or null for the open score itself. The playback cursor and the loop markers
//! are on its pages (PlaybackCursor and LoopMarker paint on the current notation's view).
const Score* s_viewScore = nullptr;

//! Notation::hasVisibleParts: playing is allowed only when the notation shown has an instrument shown
//! (PlaybackController::isPlayAllowed; item L5l)
bool hasVisibleParts(const Score* score)
{
    if (!score) {
        return false;
    }
    for (const Part* part : score->parts()) {
        if (part->show()) {
            return true;
        }
    }
    return false;
}

//! NotationPlayback::init, with the settings above
void setupModel(PlaybackModel& model)
{
    model.setPlayRepeats(s_settings.playRepeats);
    model.setPlayChordSymbols(s_settings.playChordSymbols);
    model.setUseScoreDynamicsForOffstreamPlayback(leve::noteInputSettings.playPreviewNotesWithScoreDynamics);
    model.setIsMetronomeEnabled(s_settings.metronome);
}

//! PlaybackController::trackOutputParams
AudioOutputParams trackOutputParams(const PlaybackModel& model, const leve::LeveAudioSettings& settings,
                                    const InstrumentTrackId& instrumentTrackId)
{
    AudioOutputParams result = settings.trackOutputParams(instrumentTrackId);

    if (instrumentTrackId == model.metronomeTrackId()) {
        result.muted = !s_settings.metronome && !s_settings.countIn;
        return result;
    }

    if (model.isChordSymbolsTrack(instrumentTrackId)) {
        result.muted = !s_settings.playChordSymbols;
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

//! The score whose selection the playback follows (PlaybackController::selection: the current notation's): the part
//! shown, or the score itself
const Score* selectionScore(const MasterScore* score)
{
    return s_viewScore ? s_viewScore : score;
}

//! PlaybackController::instrumentTrackIdSetForRangePlayback (item L5j): the tracks of the parts a range selection
//! has (NotationSelectionRange::selectedParts), from the instrument at its start on, and their chord symbols'
InstrumentTrackIdSet instrumentTrackIdSetForRangePlayback(const PlaybackModel& model, const Score* score)
{
    InstrumentTrackIdSet result;
    if (!score || !score->selection().isRange()) {
        return result;
    }
    const Selection& selection = score->selection();
    std::vector<const Part*> selectedParts;
    for (staff_idx_t i = selection.staffStart(); i < selection.staffEnd(); ++i) {
        const Staff* staff = score->staff(i);
        if (staff && staff->part()) {
            selectedParts.push_back(staff->part());
        }
    }
    const Fraction startTick = selection.tickStart();
    const int startTicks = startTick.ticks();

    for (const Part* part : selectedParts) {
        if (const Instrument* startInstrument = part->instrument(startTick)) {
            result.insert({ part->id(), startInstrument->id() });
        }

        for (auto [tick, instrument] : part->instruments()) {
            if (tick > startTicks) {
                result.insert({ part->id(), instrument->id() });
            }
        }

        if (part->hasChordSymbol()) {
            result.insert(model.chordSymbolsTrackId(part->id()));
        }
    }

    return result;
}

//! PlaybackController::updateSoloMuteStates: the output parameters each added track gets once it is in the audio
//! engine. With a range selected in `rangeScore` (null while an audio export runs), the tracks outside it are
//! force-muted (item L5j).
//! `existingTrackIdSet` is the model's (PlaybackModel::existingTrackIdSet); the mixer, before the model is made,
//! gives the same tracks from the score's parts (scoreTrackIds).
std::map<InstrumentTrackId, AudioOutputParams> soloMuteOutputParams(const PlaybackModel& model,
                                                                    const leve::LeveAudioSettings& settings,
                                                                    const std::set<InstrumentTrackId>& addedTracks,
                                                                    const InstrumentTrackIdSet& existingTrackIdSet,
                                                                    const Score* rangeScore)
{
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

    const InstrumentTrackIdSet allowedInstrumentTrackIdSet = instrumentTrackIdSetForRangePlayback(model, rangeScore);
    const bool isRangePlaybackMode = rangeScore && rangeScore->selection().isRange() && !allowedInstrumentTrackIdSet.empty();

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
            shouldForceMute = !s_settings.playChordSymbols;
        }

        if (isRangePlaybackMode && !shouldForceMute) {
            shouldForceMute = !muse::contains(allowedInstrumentTrackIdSet, instrumentTrackId);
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

//! PlaybackController::playElements with PlayParams' defaults (the sound flushed), "Play notes when editing" on (the
//! page asks only then): what isPlayable, but not a chord without "Play chord when editing" nor a chord symbol without
//! "Play chord symbols and Nashville numbers", for the note play duration (NotationConfiguration::
//! notePlayDurationMilliseconds); the score's dynamics or not as "Play preview notes with score dynamics" says
//! (NotationPlayback sets it on the model when it changes). Item L9r13: those settings are Preferences > Note input's.
void triggerForEditing(PlaybackModel& model, const std::vector<const EngravingItem*>& elements)
{
    const leve::NoteInputSettings& settings = leve::noteInputSettings;
    if (model.useScoreDynamicsForOffstreamPlayback() != settings.playPreviewNotesWithScoreDynamics) {
        model.setUseScoreDynamicsForOffstreamPlayback(settings.playPreviewNotesWithScoreDynamics);
    }
    std::vector<const EngravingItem*> playable;
    playable.reserve(elements.size());
    for (const EngravingItem* element : elements) {
        if (!element || !element->isPlayable()) {
            continue;
        }
        if (element->isChord() && !settings.playChordWhenEditing) {
            continue;
        }
        if (element->isHarmony() && !settings.playHarmonyWhenEditing) {
            continue;
        }
        playable.push_back(element);
    }
    const mpe::duration_t duration = static_cast<mpe::duration_t>(settings.notePlayDurationMilliseconds) * 1000;
    model.triggerEventsForItems(playable, duration, true);
}

//! Item L9r8: PlaybackController::playNotes(state.notes(), state.staffIdx(), state.segment()) with the input state of
//! `shown`, through PlaybackController::playElements (triggerForEditing): a note of each NoteVal in a chord of their own
//! on the input segment, given to the instrument's off stream, then deleted.
void triggerInputNotes(PlaybackModel& model, Score* shown)
{
    const InputState& is = shown->inputState();
    Segment* seg = is.segment();
    if (!seg || is.notes().empty()) {
        return;
    }
    Chord* chord = Factory::createChord(seg);
    chord->setParent(seg);
    std::vector<const EngravingItem*> elements;
    elements.reserve(is.notes().size());
    for (const NoteVal& nval : is.notes()) {
        Note* note = Factory::createNote(chord);
        note->setParent(chord);
        note->setStaffIdx(is.staffIdx());
        note->setNval(nval);
        elements.push_back(note);
    }
    triggerForEditing(model, elements);
    delete chord;
    muse::DeleteAll(elements);
}

//! Item L5v: the sides of the links to audio engines the page let go. Never destroyed: a WebRpcChannel's members go
//! in an order in which its streams, going last, would write into the map of their handlers already gone.
std::vector<std::shared_ptr<void> > s_retired;

class LevePlayback : public async::Asyncable
{
public:
    void init()
    {
        registerProfiles();
        link();
    }

    //! Item L5v: the page links a new audio engine after it let the last one go (release).
    void relink()
    {
        if (!m_linked) {
            link();
        }
    }

    //! Item L5v: the page lets the audio engine go while nothing plays: its WebAssembly memory, which never shrinks,
    //! goes back to the browser only with the module. The score's sequence goes with it, and so does this side of the
    //! link (the RPC channel, Playback and the started state), which relink makes anew: a new audio engine numbers its
    //! streams and its sequences from the start again, and an old receive stream with the same number would put the
    //! new one out. What the next sequence is made of is kept, as for the first "play": the score's mixer
    //! (audioSettings), its speed (the tempo map), the loop and the playback settings; and here where the playback
    //! stood, from which the next "play" goes on (restorePosition).
    void release()
    {
        if (!m_linked) {
            return;
        }
        Resume resume = m_resume;
        if (m_score && m_player) {
            resume.score = m_score;
            resume.paused = m_resumePaused || m_player->playbackStatus() != PlaybackStatus::Stopped;
            resume.position = m_position;
        }
        m_playWhenStarted = nullptr;
        m_exportScore = nullptr;
        //! (what it sends goes to the old audio engine, which the page closes next)
        resetCurrentSequence();
        dropMeterStreams(true);
        s_meterLast.clear();
        m_resume = resume;

        m_playback->inputParamsChanged().disconnect(this);
        s_retired.push_back(m_playback);
        s_retired.push_back(m_rpcChannel);
        s_retired.push_back(m_startAudio);
        modularity::ModulesIoC* ioc = modularity::globalIoc();
        ioc->unregister<IRpcChannel>(MODULE);
        ioc->unregister<IStartAudioController>(MODULE);
        m_playback = nullptr;
        m_rpcChannel = nullptr;
        m_startAudio = nullptr;
        m_isEngineRunning = false;
        m_engineInitSent = false;
        m_outputSpec = OutputSpec();
        m_linked = false;
        leve_play_changed();
    }

    //! The score closes (another opens, or none): its sequence goes, and where it stood.
    void scoreClosing()
    {
        resetCurrentSequence();
        m_resume = Resume();
    }

    //! Item L5v: whether `score`'s audio engine was let go and its sequence is not made again yet
    bool resumes(const MasterScore* score) const { return score && !m_score && m_resume.score == score; }

private:
    void link()
    {
        modularity::ModulesIoC* ioc = modularity::globalIoc();

        AudioSanitizer::setupMainThread();

        m_rpcChannel = std::make_shared<WebRpcChannel>();
        m_rpcChannel->setupOnMain();
        ioc->registerExport<IRpcChannel>(MODULE, m_rpcChannel);

        m_startAudio = std::make_shared<LeveStartAudio>();
        ioc->registerExport<IStartAudioController>(MODULE, m_startAudio);

        m_playback = std::make_shared<Playback>(nullptr);
        m_playback->init();

        //! PlaybackController::subscribeOnAudioParamsChanges: the sound the audio engine applied to a track is kept as
        //! the score's (a sound it cannot find gives the default)
        m_playback->inputParamsChanged().onReceive(this, [this](const TrackSequenceId sequenceId, const TrackId trackId,
                                                                const AudioInputParams& params) {
            if (sequenceId != m_currentSequenceId) {
                return;
            }
            for (const auto& pair : m_instrumentTrackIdMap) {
                if (pair.second == trackId) {
                    audioSettings().setTrackInputParams(pair.first, params);
                    leve_play_changed();
                    return;
                }
            }
        });

        //! StartAudioController::init
        m_rpcChannel->onMethod(Method::EngineRunning, [this](const Msg&) {
            m_isEngineRunning = true;
            sendEngineInit();
        });
        m_linked = true;
    }

public:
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
        //! An export started (or waiting) for the score whose sequence goes
        if (m_export.id && (m_exportScore || m_exportWhenLoaded || m_exportSequenceId != -1)) {
            finishExport(m_export.id, false, "the score was closed");
        }
        ++m_generation;
        m_playWhenLoaded = false;
        m_playWhenStarted = nullptr;
        m_resumePaused = false;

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

        dropMeterStreams(false);
        for (auto it = s_meterLast.begin(); it != s_meterLast.end();) {
            it = it->first == "master" ? std::next(it) : s_meterLast.erase(it);
        }

        dropPlayingNotes();
        m_currentTick = 0;
        m_position = 0.0;
        m_instrumentTrackIdMap.clear();
        m_auxTrackIdMap.clear();
        m_waitingTracks.clear();
        m_waitingSounds.clear();
        m_joiningTrackCount = 0;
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

        //! NotationPlayback::init, with the playback settings (s_settings)
        m_model = std::make_unique<PlaybackModel>(nullptr);
        setupModel(*m_model);
        m_model->load(score);
        updateTotalPlayTime();
        //! Item L9j: the model follows the score's changes (PlaybackModel::load's changesChannel: an edit, an undo, a
        //! paste), and NotationPlayback::init's tracksDataChanged updates the total play time with them
        m_model->tracksDataChanged().onReceive(this, [this](const InstrumentTrackIdSet&) {
            const double before = m_totalPlayTime;
            updateTotalPlayTime();
            if (m_totalPlayTime != before) {
                leve_play_changed();
            }
        });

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
        //! Item L5v: with its audio engine let go, what moves the position moves where the next "play" goes on from
        if (resumes(score) && command != "play") {
            resumeCommand(score, command, value);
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
            //! PlaybackController::togglePlay: not while the notation shown has no instrument shown
            if (!hasVisibleParts(s_viewScore ? s_viewScore : score)) {
                return;
            }
            if (!m_loaded) {
                m_playWhenLoaded = true;
                return;
            }
            togglePlay();
        } else if (!m_player) {
            return;
        } else if (command == "stop") {
            //! (paused before its audio engine was let go, the new player is stopped already: Clock::stop's seek to 0)
            if (m_resumePaused) {
                m_resumePaused = false;
                seek(0.0);
            }
            m_player->stop();
        } else if (command == "rewind") {
            //! PlaybackController::rewind
            seek(std::clamp(value, playbackStartSecs(), m_totalPlayTime));
        } else if (command == "seek") {
            seek(std::clamp(value, 0.0, m_totalPlayTime));
        } else if (command == "tempo") {
            setTempoMultiplier(value);
        } else if (command == "seek-beat") {
            //! Item L5j2: Right and Left while playing (1 and -1), with Ctrl (2 and -2)
            seekBeat(value > 0 ? 1 : -1, std::abs(value) > 1.5);
        }
    }

    //! Item L5r: the keys of a MIDI keyboard, NotationMidiInput::doProcessEvents as the desktop runs it outside note
    //! input (the app has no note input nor selection yet): a sound preview of each key on the first staff's
    //! instrument (makePreviewNote), with the key's velocity, held until the key is released (releasePlayingNotes), and
    //! the modulation wheel, the sustain pedal and the pitch bend (triggerControllers). `messages` are MIDI 1.0 channel
    //! messages packed as WinMM gives them (status | data1 << 8 | data2 << 16), those of one 20 ms batch (the desktop's
    //! PROCESS_INTERVAL), in order. PlaybackController::playElements with "Play notes when editing" and "Play MIDI
    //! input" at their defaults (on): the app has no Note input page yet. Only while the audio engine runs and has the
    //! score's tracks; the keys before that are not heard, as no note is before the audio engine starts.
    //! Item L5r2: by `flags` (leveplayback.h): in note input the notes `entered` are heard (seekElement is the action's
    //! seek), with velocity and duration held until their keys' release (setUserVelocity, then 0), else as an edit is
    //! heard (playElements' 500 ms); the notes only with "Hear playback when editing" and "Play MIDI input" on.
    void midiInput(MasterScore* score, const std::vector<uint32_t>& messages, int flags,
                   const std::vector<std::pair<Note*, int> >& entered)
    {
        if (!score || score->noStaves() || !isAudioStarted()) {
            return;
        }
        //! (another score playing keeps playing: its tab is not the one shown)
        if (m_score && m_score != score && m_player && m_player->playbackStatus() == PlaybackStatus::Running) {
            return;
        }
        load(score);
        if (!m_loaded || !m_model) {
            return;
        }

        const bool noteInput = flags & leve::MIDI_PLAY_NOTE_INPUT;
        const bool hearNotes = flags & leve::MIDI_PLAY_NOTES;
        const bool written = flags & leve::MIDI_PLAY_WRITTEN_PITCH;
        //! useDurationAndVelocity: always for the sound preview
        const bool held = !noteInput || (flags & leve::MIDI_PLAY_VELOCITY_AND_DURATION);
        std::vector<const EngravingItem*> notesOn;
        std::vector<int> notesOff;
        //! ControllerEventMap: only the last of each kind (to prevent spam)
        std::map<int, uint32_t> controllers;

        auto keep = [&](Note* note, bool preview) {
            //! (a key pressed again before its release: the note before is let go, as the desktop's map forgets it)
            auto it = m_playingNotes.find(note->pitch());
            if (it != m_playingNotes.end() && it->second.preview) {
                deletePreviewNote(it->second.note);
            }
            m_playingNotes[note->pitch()] = { note, preview };
        };

        for (const uint32_t message : messages) {
            const int status = message & 0xF0;
            const int data1 = (message >> 8) & 0x7F;
            const int data2 = (message >> 16) & 0x7F;
            if (status == 0xB0 || status == 0xE0) {
                controllers[status] = message;
                continue;
            }
            if (status != 0x90 && status != 0x80) {
                continue;
            }
            const bool noteOff = status == 0x80 || data2 == 0;
            if (!noteOff) {
                if (!noteInput) {
                    Note* note = makePreviewNote(score, data1, written);
                    note->setUserVelocity(data2);
                    keep(note, true);
                    notesOn.push_back(note);
                }
            } else if (held) {
                notesOff.push_back(data1);
            }
        }
        if (noteInput) {
            for (const auto& [note, velocity] : entered) {
                if (held) {
                    note->setUserVelocity(velocity);
                    keep(note, false);
                }
                notesOn.push_back(note);
            }
        }

        if (!controllers.empty()) {
            triggerControllers(score, controllers);
        }
        if (!notesOn.empty() && hearNotes) {
            if (held) {
                //! makeNoteOnParams(true): note on only, the sound not flushed
                m_model->triggerEventsForItems(notesOn, mpe::INFINITE_DURATION, false);
            } else {
                //! makeNoteOnParams(false): the edit's duration, the sound flushed
                triggerForEditing(*m_model, notesOn);
            }
        }
        if (!notesOff.empty()) {
            releasePlayingNotes(score, notesOff, written, hearNotes);
        }
        async::processMessages();
    }

    //! Item L5j2: PlaybackController::playElements for one element (triggerForEditing: item L9r13, with Preferences >
    //! Note input's settings). Only while the audio engine runs and has the score's tracks, as the MIDI keys (midiInput).
    void playElement(MasterScore* score, const EngravingItem* element)
    {
        if (!score || !element || !isAudioStarted() || !element->isPlayable()) {
            return;
        }
        //! (another score playing keeps playing: its tab is not the one shown)
        if (m_score && m_score != score && m_player && m_player->playbackStatus() == PlaybackStatus::Running) {
            return;
        }
        load(score);
        if (!m_loaded || !m_model) {
            return;
        }
        triggerForEditing(*m_model, { element });
        async::processMessages();
    }

    //! Item L9r8: PlaybackController::playNotes with the input state's notes, staff and segment of `shown` (the
    //! notation shown, a part or `score`), as NotationActionController::handleNoteAction and moveInputNotes ask for
    //! them in the note input by duration: a note of each, in a chord of their own on the input segment, heard as
    //! playElement hears (PlayParams' defaults: 500 ms, the sound flushed).
    void playInputNotes(MasterScore* score, Score* shown)
    {
        if (!score || !shown || !isAudioStarted()) {
            return;
        }
        //! (another score playing keeps playing: its tab is not the one shown)
        if (m_score && m_score != score && m_player && m_player->playbackStatus() == PlaybackStatus::Running) {
            return;
        }
        const InputState& is = shown->inputState();
        if (!is.segment() || is.notes().empty()) {
            return;
        }
        load(score);
        if (!m_loaded || !m_model) {
            return;
        }
        triggerInputNotes(*m_model, shown);
        async::processMessages();
    }

    //! Item L9r17: PercussionPanelModel::playPitch, a pad pressed in the Percussion panel's Preview mode: the drum
    //! note PercussionUtilities::getDrumNoteForPreview makes for `pitch` of the input state's drumset (a quarter chord
    //! with the drum's note, line, notehead and voice), on the input segment and track, heard by playElements.
    void playDrum(MasterScore* score, Score* shown, int pitch)
    {
        if (!score || !shown || !isAudioStarted()) {
            return;
        }
        if (m_score && m_score != score && m_player && m_player->playbackStatus() == PlaybackStatus::Running) {
            return;
        }
        const InputState& is = shown->inputState();
        const Drumset* drumset = is.drumset();
        Segment* seg = is.segment();
        if (!drumset || !seg || pitch < 0 || pitch >= DRUM_INSTRUMENTS || !drumset->isValid(pitch)) {
            return;
        }
        load(score);
        if (!m_loaded || !m_model) {
            return;
        }
        const int voice = drumset->voice(pitch);
        Chord* chord = Factory::createChord(seg);
        chord->setDurationType(DurationType::V_QUARTER);
        chord->setStemDirection(drumset->stemDirection(pitch));
        chord->setTrack(voice);
        Note* note = Factory::createNote(chord);
        note->setParent(chord);
        note->setTrack(voice);
        note->setPitch(pitch);
        note->setTpcFromPitch();
        note->setLine(drumset->line(pitch));
        note->setHeadGroup(drumset->noteHead(pitch));
        chord->add(note);
        //! (chord->setParent(inputState.segment()); chord->setTrack(inputState.track()), which its note takes too)
        chord->setParent(seg);
        chord->setTrack(is.track());
        triggerForEditing(*m_model, { chord });
        delete chord;
        async::processMessages();
    }

    //! Item L9r8: PlaybackController::playMetronome (PlaybackModel::triggerMetronome): the metronome's click at the raw
    //! tick `tick`, as NotationMidiInput::doRealtimeAdvance asks for it
    void playMetronome(MasterScore* score, int tick)
    {
        if (!score || tick < 0 || !isAudioStarted()) {
            return;
        }
        if (m_score && m_score != score && m_player && m_player->playbackStatus() == PlaybackStatus::Running) {
            return;
        }
        load(score);
        if (!m_loaded || !m_model) {
            return;
        }
        m_model->triggerMetronome(tick);
        async::processMessages();
    }

    //! Item L5j2: NotationActionController::move's Right and Left while the score plays: the playback goes to the next
    //! or the previous beat (`step` 1 or -1), or with `quickly` to the next or the previous measure's start
    //! (PlaybackController::seekBeat and beatToSecs)
    void seekBeat(int step, bool quickly)
    {
        if (!m_score) {
            return;
        }
        const MeasureBeat beat = findBeat(m_score, m_currentTick);
        int targetBeatIdx = static_cast<int>(beat.beat);
        int targetMeasureIdx = beat.measureIndex;
        if (quickly) {
            targetBeatIdx = 0;
            targetMeasureIdx += step;
            if (targetMeasureIdx > beat.maxMeasureIndex) {
                targetMeasureIdx = beat.maxMeasureIndex;
            } else if (targetMeasureIdx < 0) {
                targetMeasureIdx = 0;
            }
        } else {
            targetBeatIdx += step;
            if (targetBeatIdx > beat.maxBeatIndex) {
                targetBeatIdx = 0;
                targetMeasureIdx += 1;
            } else if (targetBeatIdx < 0) {
                targetMeasureIdx -= 1;

                // Set target beat to max beat of previous bar
                TimeSigMap* timeSigMap = m_score->sigmap();
                int targetBarStartTick = timeSigMap->bar2tick(targetMeasureIdx, 0);
                targetBeatIdx = timeSigMap->timesig(Fraction::fromTicks(targetBarStartTick)).timesig().numerator() - 1;
            }
        }
        const int rawTick = m_score->sigmap()->bar2tick(targetMeasureIdx, targetBeatIdx);
        seek(m_score->utick2utime(playPositionTickByRawTick(m_score, rawTick)));
        leve_play_changed();
    }

private:
    //! NotationMidiInput::makePreviewNote: a note of the pitch on the input state's staff (the first, with nothing
    //! selected), in a chord of its own outside the score; at the MIDI input's written pitch or (item L5r2) sounding
    static Note* makePreviewNote(Score* score, int pitch, bool written)
    {
        const InputState& inputState = score->inputState();
        Segment* seg = inputState.lastSegment() ? inputState.lastSegment() : score->dummy()->segment();
        Chord* chord = Factory::createChord(seg);
        chord->setParent(seg);
        const ChordRest* cr = inputState.cr();
        const staff_idx_t staffIdx = cr ? track2staff(cr->track()) : 0;
        Note* note = Factory::createNote(chord);
        note->setParent(chord);
        note->setStaffIdx(staffIdx);
        note->setNval(score->noteVal(pitch, staffIdx, written));
        return note;
    }

    //! (the desktop deletes the note and leaves its chord; here the chord goes too)
    static void deletePreviewNote(Note* note)
    {
        EngravingItem* chord = note->parentItem();
        delete note;
        delete chord;
    }

    //! NotationMidiInput::releasePlayingNotes: the notes of the keys released, note off only, then let go
    //! (item L5r2: a note of the score entered by its key keeps living, its velocity back to 0; `hear` false: nothing
    //! sent, as playElements returns at once)
    void releasePlayingNotes(Score* score, const std::vector<int>& pitches, bool written, bool hear)
    {
        std::vector<const EngravingItem*> notesOff;
        std::vector<Note*> notesToDelete;
        const staff_idx_t staffIdx = score->inputState().staffIdx();
        for (const int pitch : pitches) {
            const NoteVal nval = score->noteVal(pitch, staffIdx, written);
            auto it = m_playingNotes.find(nval.pitch);
            if (it == m_playingNotes.end()) {
                continue;
            }
            Note* note = it->second.note;
            note->setUserVelocity(0);
            notesOff.push_back(note);
            if (it->second.preview) {
                notesToDelete.push_back(note);
            }
            m_playingNotes.erase(it);
        }
        //! makeNoteOffParams: note off only (duration 0), the sound not flushed
        if (hear && !notesOff.empty()) {
            m_model->triggerEventsForItems(notesOff, 0, false);
        }
        for (Note* note : notesToDelete) {
            deletePreviewNote(note);
        }
    }

    //! The keys held when the sequence goes: their notes go with it (the score's stay in the score)
    void dropPlayingNotes()
    {
        for (auto& pair : m_playingNotes) {
            if (pair.second.preview) {
                deletePreviewNote(pair.second.note);
            }
        }
        m_playingNotes.clear();
    }

    //! NotationMidiInput::triggerControllers and NotationPlayback::triggerControllers: the modulation wheel (CC 1),
    //! the sustain pedal (CC 64) and the pitch bend, on the input state's track, to the instrument's off stream
    void triggerControllers(Score* score, const std::map<int, uint32_t>& events)
    {
        const InputState& is = score->inputState();
        mpe::ControllerChangeEventList list;
        for (const auto& [status, message] : events) {
            const int data1 = (message >> 8) & 0x7F;
            const int data2 = (message >> 16) & 0x7F;
            mpe::ControllerChangeEvent cc;
            if (status == 0xE0) {
                cc.type = mpe::ControllerChangeEvent::PitchBend;
                cc.val = static_cast<float>((data2 << 7) | data1) / 16383.f;
            } else {
                cc.type = data1 == 1 ? mpe::ControllerChangeEvent::Modulation
                          : data1 == 64 ? mpe::ControllerChangeEvent::SustainPedalOnOff : mpe::ControllerChangeEvent::Undefined;
                cc.val = static_cast<float>(data2) / 127.f;
            }
            if (cc.type != mpe::ControllerChangeEvent::Undefined) {
                cc.layerIdx = static_cast<mpe::layer_idx_t>(is.track());
                list.push_back(cc);
            }
        }
        if (list.empty()) {
            return;
        }
        const Staff* staff = score->staff(is.staffIdx());
        if (!staff) {
            return;
        }
        const Part* part = staff->part();
        const InstrumentTrackId trackId { part->id(), part->instrumentId(Fraction::fromTicks(is.tick().ticks())) };
        const mpe::PlaybackEventsMap events2 { { 0, mpe::PlaybackEventList(list.begin(), list.end()) } };
        mpe::PlaybackData& data = m_model->resolveTrackPlaybackData(trackId);
        data.offStream.send(events2, {}, false);
    }

public:

    std::string state(MasterScore* score) const
    {
        const bool mine = m_score && m_score == score;
        //! Item L5v: a score whose audio engine was let go shows where its playback stood
        const bool resumed = resumes(score);
        PlaybackStatus status = mine && m_player ? m_player->playbackStatus() : PlaybackStatus::Stopped;
        if (status == PlaybackStatus::Stopped && ((mine && m_resumePaused) || (resumed && m_resume.paused))) {
            status = PlaybackStatus::Paused;
        }

        std::string json = "{\"started\": ";
        json += isAudioStarted() ? "true" : "false";
        json += std::string(", \"loaded\": ") + (mine && m_loaded ? "true" : "false");
        json += std::string(", \"status\": \"")
                + (status == PlaybackStatus::Running ? "running" : status == PlaybackStatus::Paused ? "paused" : "stopped") + "\"";
        json += std::string(", \"loop\": ") + (isLoopEnabled(score) ? "true" : "false");
        json += std::string(", \"metronome\": ") + (s_settings.metronome ? "true" : "false");
        json += std::string(", \"countIn\": ") + (s_settings.countIn ? "true" : "false");
        json += std::string(", \"repeats\": ") + (s_settings.playRepeats ? "true" : "false");
        json += std::string(", \"chordSymbols\": ") + (s_settings.playChordSymbols ? "true" : "false");
        if (mine && (!m_waitingTracks.empty() || !m_waitingSounds.empty())) {
            //! Item L55: the page brings their sounds, then says so with this number ("sounds-ready")
            json += ", \"waiting\": " + std::to_string(m_waitingSerial);
        }
        if (mine && m_joiningTrackCount > 0) {
            //! ... and the audio engine has not answered yet for those it got: what they would play now is not heard
            json += ", \"joining\": true";
        }
        if (score) {
            //! As the desktop's playback toolbar shows them (PlaybackToolBarModel): measure and beat from 1,
            //! the tempo with the multiplier.
            const int tick = mine ? m_currentTick : resumed ? secToTick(score, m_resume.position) : 0;
            const MeasureBeat beat = findBeat(score, tick);
            const int bpm = static_cast<int>(std::round(score->tempomap()->multipliedTempo(tick).toBPM().val));
            json += ", \"secs\": " + std::to_string(mine ? m_position : resumed ? m_resume.position : 0.0);
            json += ", \"total\": " + std::to_string(mine ? m_totalPlayTime : resumed ? totalPlayTime(score) : 0.0);
            json += ", \"tick\": " + std::to_string(tick);
            json += ", \"measure\": " + std::to_string(beat.measureIndex + 1);
            json += ", \"beat\": " + std::to_string(static_cast<int>(beat.beat) + 1);
            json += ", \"bpm\": " + std::to_string(bpm);
            json += ", \"multiplier\": " + std::to_string(score->tempomap()->tempoMultiplier().val);
            //! On the pages of the notation shown (a part's, or the score's)
            const Score* shown = s_viewScore ? s_viewScore : score;
            //! PlaybackController::isPlayAllowed (the play action is off without an instrument shown)
            json += std::string(", \"allowed\": ") + (hasVisibleParts(shown) ? "true" : "false");
            if (mine && status == PlaybackStatus::Running) {
                json += cursorJson(shown, tick);
            }
            //! AbstractNotationPaintView::updateLoopMarkers: the markers show while the loop is on.
            const LoopBoundaries loop = loopBoundaries(score);
            if (loop.enabled) {
                //! (and its ticks, for the tools: item L5j)
                json += ", \"loopTicks\": [" + std::to_string(loop.loopInTick.ticks()) + ", " + std::to_string(loop.loopOutTick.ticks()) + "]";
                json += ", \"loopIn\": " + loopMarkerJson(shown, LoopBoundaryType::LoopIn, loop.loopInTick);
                json += ", \"loopOut\": " + loopMarkerJson(shown, LoopBoundaryType::LoopOut, loop.loopOutTick);
            }
        }
        json += "}";
        return json;
    }

    //! AudioConfiguration::setUseSoundFontLowPassFilter: onEngineConfigChanged, the whole config sent to the audio
    //! engine, which sets it on every FluidSynth at once (synth.iir-lowpass-filter.active), also while playing.
    //! Before the engine starts, EngineInit carries it.
    void engineConfigChanged()
    {
        if (m_engineInitSent) {
            m_rpcChannel->send(rpc::make_notification(Method::EngineConfigChanged, RpcPacker::pack(engineConfig())));
        }
    }

private:
    //! AudioConfiguration::engineConfig: the online sounds' settings are the desktop's defaults (there are none here)
    static AudioEngineConfig engineConfig()
    {
        AudioEngineConfig conf;
        conf.autoProcessOnlineSoundsInBackground = true;
        conf.isLazyProcessingOfOnlineSoundsEnabled = conf.autoProcessOnlineSoundsInBackground;
        conf.useSoundFontLowPassFilter = s_useSoundFontLowPassFilter;
        return conf;
    }

    void sendEngineInit()
    {
        if (!m_isEngineRunning || !m_outputSpec.isValid() || m_engineInitSent) {
            return;
        }
        m_engineInitSent = true;

        //! (item L5v: an answer from an audio engine let go meanwhile is not this one's)
        std::shared_ptr<LeveStartAudio> startAudio = m_startAudio;
        m_rpcChannel->send(rpc::make_request(Method::EngineInit, RpcPacker::pack(m_outputSpec, engineConfig())), [this, startAudio](const Msg&) {
            if (startAudio != m_startAudio) {
                return;
            }
            m_startAudio->setStarted();
            leve_play_changed();
            if (MasterScore* score = m_exportScore) {
                m_exportScore = nullptr;
                beginExport(score);
            }
            if (MasterScore* score = m_playWhenStarted) {
                m_playWhenStarted = nullptr;
                command(score, "play", 0.0);
            }
        });
    }

    //! NotationPlayback::updateTotalPlayTime
    static double totalPlayTime(MasterScore* score)
    {
        score->setExpandRepeats(s_settings.playRepeats);
        int lastTick = score->repeatList(s_settings.playRepeats).ticks();
        return score->utick2utime(lastTick) + PLAYBACK_TAIL_SECS;
    }

    void updateTotalPlayTime()
    {
        const double total = totalPlayTime(m_score);
        if (total == m_totalPlayTime) {
            return;
        }
        m_totalPlayTime = total;
        if (m_player) {
            //! PlaybackController::setupSequencePlayer (totalPlayTimeChanged), then the controller's
            //! m_totalPlayTimeChanged: updateLoop
            m_player->setDuration(secsToMilisecs(secs_t(m_totalPlayTime)));
            updateLoop();
        }
    }

    //! NotationPlayback::secToTick
    static int secToTick(MasterScore* score, double sec)
    {
        score->setExpandRepeats(s_settings.playRepeats);
        int utick = score->utime2utick(sec);
        return score->repeatList(s_settings.playRepeats).utick2tick(utick);
    }

    int secToTick(double sec) const { return secToTick(m_score, sec); }

    //! NotationPlayback::playPositionTickByRawTick
    static int playPositionTickByRawTick(MasterScore* score, int tick)
    {
        score->setExpandRepeats(s_settings.playRepeats);
        return score->repeatList(s_settings.playRepeats).tick2utick(tick);
    }

    //! PlaybackController::playbackStartSecs
    static double playbackStartSecs(MasterScore* score)
    {
        const LoopBoundaries loop = loopBoundaries(score);
        if (loop.enabled) {
            // Convert from raw ticks (visual tick != playback tick due to repeats etc)
            return score->utick2utime(playPositionTickByRawTick(score, loop.loopInTick.ticks()));
        }
        return 0.0;
    }

    double playbackStartSecs() const { return playbackStartSecs(m_score); }

    //! Item L5v: "stop", "rewind", "seek" and "tempo" for a score whose audio engine was let go, as command and
    //! setTempoMultiplier do them, on where its playback stood (the status stays, as the player's does; "stop" is
    //! Clock::stop's: stopped, at the start).
    void resumeCommand(MasterScore* score, const std::string& command, double value)
    {
        const double total = totalPlayTime(score);
        if (command == "stop") {
            m_resume.paused = false;
            m_resume.position = 0.0;
        } else if (command == "rewind") {
            m_resume.position = std::clamp(value, playbackStartSecs(score), total);
        } else if (command == "seek") {
            m_resume.position = std::clamp(value, 0.0, total);
        } else if (command == "tempo") {
            //! NotationPlayback::setTempoMultiplier, then PlaybackController::seekRawTick: the same tick, at its time now
            const int tick = secToTick(score, m_resume.position);
            if (score->tempomap()->setTempoMultiplier(value)) {
                score->updateRepeatListTempo();
            }
            m_resume.position = score->utick2utime(playPositionTickByRawTick(score, tick));
        } else {
            return;
        }
        leve_play_changed();
    }

    //! Item L5v: the score's sequence is made again after its audio engine was let go: the player goes where the
    //! playback stood, and a pause there stays a pause (the next "play" goes on from it, togglePlay).
    void restorePosition()
    {
        const Resume resume = m_resume;
        m_resume = Resume();
        if (resume.score != m_score || !m_player) {
            return;
        }
        m_resumePaused = resume.paused;
        if (resume.position > 0.0) {
            m_position = resume.position;
            m_currentTick = secToTick(resume.position);
            seek(resume.position);
        }
        leve_play_changed();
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

        //! The tracks of an instrument added to the score or removed from it later (item L5l3), as PlaybackController
        //! subscribes to NotationPlayback's trackAdded and trackRemoved (here the model's own: the model is this
        //! score's, made again with the next sequence)
        //! Item L55: here they wait until the page has put their sounds into the audio engine's sound font (soundsReady).
        m_model->trackAdded().onReceive(this, [this](const InstrumentTrackId& instrumentTrackId) {
            m_waitingTracks.insert(instrumentTrackId);
            ++m_waitingSerial;
            leve_play_changed();
        });
        m_model->trackRemoved().onReceive(this, [this](const InstrumentTrackId& instrumentTrackId) {
            m_waitingTracks.erase(instrumentTrackId);
            m_waitingSounds.erase(instrumentTrackId);
            removeTrack(instrumentTrackId);
        });

        if (m_loadingTrackCount == 0) {
            onLoaded();
        }
    }

    //! PlaybackController::removeTrack: the track leaves the audio engine and the score's mixer (its parameters, and
    //! its mute and solo in the score's and in each part's)
    void removeTrack(const InstrumentTrackId& instrumentTrackId)
    {
        auto search = m_instrumentTrackIdMap.find(instrumentTrackId);
        if (search == m_instrumentTrackIdMap.end()) {
            return;
        }
        m_playback->removeTrack(m_currentSequenceId, search->second);
        audioSettings().removeTrack(instrumentTrackId);
        m_instrumentTrackIdMap.erase(search);
        leve_play_changed();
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
        restorePosition();
        //! Item L5j: what the selection did before the sequence was made (a click on a note before the first Play)
        selectionChanged(leve::selectionTakeNews());
        leve_play_changed();
        if (m_exportWhenLoaded) {
            m_exportWhenLoaded = false;
            startExport();
        }
        if (m_playWhenLoaded) {
            m_playWhenLoaded = false;
            togglePlay();
        }
    }

    //! PlaybackController::addTrack: the track's name. `loading`: one of the tracks the sequence starts with, which
    //! the score waits for before it plays (a track added later, item L5l3, is not). `late`: the sequence is there already
    void addTrack(const InstrumentTrackId& instrumentTrackId, bool loading = true, bool late = false)
    {
        if (m_model->metronomeTrackId() == instrumentTrackId) {
            doAddTrack(instrumentTrackId, "Metronome", loading, late);
            return;
        }

        const Part* part = m_score->partById(instrumentTrackId.partId);
        if (!part) {
            return;
        }

        if (m_model->isChordSymbolsTrack(instrumentTrackId)) {
            doAddTrack(instrumentTrackId, "Chords." + part->partName().toStdString(), loading, late);
            return;
        }

        if (instrumentTrackId.instrumentId == part->instrument()->id()) {
            doAddTrack(instrumentTrackId, part->partName().toStdString(), loading, late);
            return;
        }

        const Instrument* instrument = part->instrumentById(instrumentTrackId.instrumentId);
        if (instrument != nullptr) {
            doAddTrack(instrumentTrackId, "(" + instrument->trackName().toStdString() + ")", loading, late);
        }
    }

    //! PlaybackController::doAddTrack: the track goes to the audio engine with the score's mixer
    //! (trackParamsToAdd), and what the audio engine applied is kept as the score's, as the desktop does.
    //! Item L55: a track the audio engine gets while the sequence is there (`late`) is neither active nor where the
    //! playback stands (Mixer::addChannel): it was silent, or played from the start of the score. The mixer sets both only
    //! when a channel's mute ends (mutedChanged), so it is added muted, and updateSoloMuteStates gives it its own mute.
    void doAddTrack(const InstrumentTrackId& instrumentTrackId, const std::string& title, bool loading, bool late)
    {
        if (!instrumentTrackId.isValid()) {
            return;
        }

        mpe::PlaybackData playbackData = m_model->resolveTrackPlaybackData(instrumentTrackId);
        if (!playbackData.isValid()) {
            return;
        }

        AudioParams params = trackParamsToAdd(*m_model, audioSettings(), instrumentTrackId);
        const bool muted = params.out.muted;
        if (late) {
            params.out.muted = true;
        }

        const uint64_t generation = m_generation;

        m_playback->addTrack(m_currentSequenceId, title, std::move(playbackData), std::move(params))
        .onResolve(this, [this, generation, instrumentTrackId, loading, late, muted](const TrackId trackId, const AudioParams& appliedParams) {
            if (generation != m_generation) {
                return;
            }
            m_joiningTrackCount -= late ? 1 : 0;
            if (late && !muse::contains(m_model->existingTrackIdSet(), instrumentTrackId)) {
                //! (gone from the score, by another edit, before the audio engine answered)
                m_playback->removeTrack(m_currentSequenceId, trackId);
                if (loading) {
                    onAddFinished(generation);
                } else {
                    leve_play_changed();
                }
                return;
            }
            m_instrumentTrackIdMap.insert({ instrumentTrackId, trackId });

            AudioOutputParams appliedOut = appliedParams.out;
            if (late) {
                appliedOut.muted = muted;
                //! onPlaybackStatusChanged, which a track there from the start had
                m_model->setSendEventsOnScoreChange(instrumentTrackId, isPlaying());
            }
            audioSettings().setTrackInputParams(instrumentTrackId, appliedParams.in);
            audioSettings().setTrackOutputParams(instrumentTrackId, appliedOut);

            updateSoloMuteStates();
            updateMeters();

            if (loading) {
                onAddFinished(generation);
            } else {
                leve_play_changed();
            }
        })
        .onReject(this, [this, generation, loading, late](int code, const std::string& msg) {
            LOGE() << "can't add a new track, code: [" << code << "] " << msg;
            if (generation == m_generation) {
                m_joiningTrackCount -= late ? 1 : 0;
            }
            if (loading) {
                onAddFinished(generation);
            }
        });

        if (loading) {
            m_loadingTrackCount++;
        }
        m_joiningTrackCount += late ? 1 : 0;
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
            updateMeters();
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

        for (auto& [instrumentTrackId, params] : soloMuteOutputParams(*m_model, audioSettings(), added, m_model->existingTrackIdSet(),
                                                                                  m_isExportingAudio ? nullptr : selectionScore(m_score))) {
            m_playback->setOutputParams(m_currentSequenceId, m_instrumentTrackIdMap.at(instrumentTrackId), std::move(params));
        }

        for (const auto& pair : m_auxTrackIdMap) {
            if (std::optional<AudioOutputParams> params = auxMuteOutputParams(audioSettings(), pair.first)) {
                m_playback->setOutputParams(m_currentSequenceId, pair.second, std::move(*params));
            }
        }
    }

public:
    //! What the mixer panel changed goes to the audio engine, as MixerPanelModel sends it (playback()->setOutputParams,
    //! setMasterOutputParams): the changed track with its mute and solo as updateSoloMuteStates gives them (the
    //! metronome as trackOutputParams gives it), an aux channel with its mute, the master output. A track not in
    //! the audio engine yet gets it when it is added (doAddTrack).
    void mixerTrackChanged(const InstrumentTrackId& instrumentTrackId)
    {
        auto it = m_instrumentTrackIdMap.find(instrumentTrackId);
        if (it == m_instrumentTrackIdMap.end() || !m_model) {
            return;
        }
        if (instrumentTrackId == m_model->metronomeTrackId()) {
            m_playback->setOutputParams(m_currentSequenceId, it->second, trackOutputParams(*m_model, audioSettings(), instrumentTrackId));
            return;
        }
        auto params = soloMuteOutputParams(*m_model, audioSettings(), { instrumentTrackId }, m_model->existingTrackIdSet(),
                                           m_isExportingAudio ? nullptr : selectionScore(m_score));
        auto found = params.find(instrumentTrackId);
        if (found != params.end()) {
            m_playback->setOutputParams(m_currentSequenceId, it->second, std::move(found->second));
        }
    }

    //! MixerPanelModel: a track's new sound (MixerChannelItem::inputParamsChanged) goes to the audio engine
    //! (playback()->setInputParams), which makes the track a new synthesizer and gives it the track's events again.
    void mixerSoundChanged(const InstrumentTrackId& instrumentTrackId)
    {
        auto it = m_instrumentTrackIdMap.find(instrumentTrackId);
        if (it != m_instrumentTrackIdMap.end()) {
            m_playback->setInputParams(m_currentSequenceId, it->second, audioSettings().trackInputParams(instrumentTrackId));
        }
    }

    //! Item L55: a track's sound changed with an edit of the score, and not in the mixer, where the page brings the sound
    //! before the change: the audio engine gets it once the page has brought it (soundsReady).
    void soundWaits(const InstrumentTrackId& instrumentTrackId)
    {
        if (muse::contains(m_instrumentTrackIdMap, instrumentTrackId)) {
            m_waitingSounds.insert(instrumentTrackId);
            ++m_waitingSerial;
            leve_play_changed();
        }
    }

    //! Item L55: the page put the sounds the tracks need into the audio engine's sound font, as they were at `serial`
    //! (state's "waiting"; more waits now if it moved on): the audio engine gets the tracks and the sounds that waited.
    //! FluidSynth reads a preset's samples only when a channel selects it, so before that they would stay silent.
    void soundsReady(uint64_t serial)
    {
        if (m_model && serial == m_waitingSerial) {
            bringWaiting(false);
            leve_play_changed();
        }
    }

private:
    void bringWaiting(bool loading)
    {
        const std::set<InstrumentTrackId> tracks = std::exchange(m_waitingTracks, {});
        const std::set<InstrumentTrackId> sounds = std::exchange(m_waitingSounds, {});
        for (const InstrumentTrackId& id : tracks) {
            if (!muse::contains(m_instrumentTrackIdMap, id)) {
                addTrack(id, loading, true);
            }
        }
        for (const InstrumentTrackId& id : sounds) {
            mixerSoundChanged(id);
        }
    }

public:
    //! NotationPlayback::removeSoundFlags: the playback model reloads, and the tracks get their events again
    void soundFlagsRemoved()
    {
        if (m_model) {
            m_model->reload();
        }
    }

    //! PlaybackController::pause, while it plays
    void pause()
    {
        if (m_player && isPlaying()) {
            m_player->pause();
            leve_play_changed();
        }
    }

    void mixerSoloMuteChanged()
    {
        if (m_model && m_currentSequenceId != -1) {
            updateSoloMuteStates();
        }
    }

    void mixerAuxChanged(aux_channel_idx_t index)
    {
        auto it = m_auxTrackIdMap.find(index);
        if (it != m_auxTrackIdMap.end()) {
            m_playback->setOutputParams(m_currentSequenceId, it->second, audioSettings().auxOutputParams(index));
        }
    }

    void mixerMasterChanged()
    {
        if (m_currentSequenceId != -1) {
            m_playback->setMasterOutputParams(audioSettings().masterAudioOutputParams());
        }
    }

    //! MixerPanelModel::loadItems: each channel's item subscribes to its signal changes (signalChanges, and
    //! masterSignalChanges for the master), which the audio engine then streams over the RPC port. Here only once
    //! the page shows the meters (s_metersOn), and once per channel. When the page stops showing them, every stream is
    //! dropped on both sides (RemoveStream, a method of the light version's audio patch 0003): the audio engine
    //! would otherwise go on streaming each change while it plays. The desktop app keeps them (MuseScore has no way
    //! to close a stream); there the messages stay in the process.
    void updateMeters()
    {
        if (!s_metersOn) {
            //! Dropped, the last pressures would no longer follow the audio engine (a pause sends the bottom): the
            //! meters start again at the bottom, as a new MixerChannelItem does in the desktop app.
            dropMeterStreams(true);
            s_meterLast.clear();
            return;
        }
        if (!m_playback || m_currentSequenceId == -1) {
            return;
        }
        for (const auto& [channel, last] : s_meterLast) {
            leve_meter_changed(channel.c_str(), last.first, last.second);
        }
        for (const auto& [instrumentTrackId, trackId] : m_instrumentTrackIdMap) {
            subscribeMeter("track:" + instrumentTrackId.partId.toStdString() + ":" + instrumentTrackId.instrumentId.toStdString(),
                           Method::GetSignalChanges, RpcPacker::pack(m_currentSequenceId, trackId), StreamName::AudioSignalStream);
        }
        for (const auto& [index, trackId] : m_auxTrackIdMap) {
            subscribeMeter("aux:" + std::to_string(index),
                           Method::GetSignalChanges, RpcPacker::pack(m_currentSequenceId, trackId), StreamName::AudioSignalStream);
        }
        subscribeMeter("master", Method::GetMasterSignalChanges, ByteArray(), StreamName::AudioMasterSignalStream);
    }

private:
    //! Playback::signalChanges and Playback::masterSignalChanges, which do not give the stream's id: asked here, to be
    //! able to drop the stream. An answer for a channel dropped or asked again meanwhile drops its stream at once.
    void subscribeMeter(const std::string& channel, Method method, const ByteArray& args, StreamName name)
    {
        if (m_meterStreams.count(channel)) {
            return;
        }
        const uint64_t request = ++m_meterRequests;
        m_meterStreams[channel].request = request;
        m_rpcChannel->send(rpc::make_request(method, args), [this, channel, request, name](const Msg& res) {
            RetVal<StreamId> ret;
            IF_ASSERT_FAILED(RpcPacker::unpack(res.data, ret)) {
                return;
            }
            auto it = m_meterStreams.find(channel);
            const bool current = it != m_meterStreams.end() && it->second.request == request;
            if (!ret.ret) {
                if (current) {
                    m_meterStreams.erase(it);
                }
                return;
            }
            if (!current) {
                m_rpcChannel->send(rpc::make_request(Method::RemoveStream, RpcPacker::pack(ret.val)));
                return;
            }
            it->second.streamId = ret.val;
            m_rpcChannel->addReceiveStream(name, ret.val, it->second.changes);
            listenMeter(it->second.changes, channel);
        });
    }

    //! Drops the meters' streams, on this side and on the audio engine's: the tracks' (the sequence is dropped), and
    //! the master's too when `master` (the page no longer shows the meters).
    void dropMeterStreams(bool master)
    {
        for (auto it = m_meterStreams.begin(); it != m_meterStreams.end();) {
            if (!master && it->first == "master") {
                ++it;
                continue;
            }
            if (it->second.streamId) {
                m_rpcChannel->send(rpc::make_request(Method::RemoveStream, RpcPacker::pack(it->second.streamId)));
                m_rpcChannel->removeStream(it->second.streamId);
            }
            it->second.changes.disconnect(this);
            it = m_meterStreams.erase(it);
        }
    }

    //! MixerChannelItem::subscribeOnAudioSignalChanges: the pressure of each side (audio channel 0 is the left);
    //! the page clamps it to what the meter shows and leaves a muted channel's at the bottom.
    void listenMeter(AudioSignalChanges changes, const std::string& channel)
    {
        changes.onReceive(this, [channel](const AudioSignalValuesMap& values) {
            //! The map holds every side the channel has had: the right stays where it is for a mono channel.
            auto& last = s_meterLast.try_emplace(channel, std::nan(""), std::nan("")).first->second;
            for (const auto& [audioChNum, value] : values) {
                if (audioChNum == 0) {
                    last.first = value.pressure.raw();
                } else if (audioChNum == 1) {
                    last.second = value.pressure.raw();
                }
            }
            if (s_metersOn) {
                leve_meter_changed(channel.c_str(), last.first, last.second);
            }
        });
    }

private:
    //! PlaybackController::setupSequencePlayer
    void setupSequencePlayer()
    {
        m_player->playbackPositionChanged().onReceive(this, [this](const secs_t pos) {
            if (m_isExportingAudio) {
                return;
            }
            m_position = pos;
            m_currentTick = secToTick(pos);
            leve_play_changed();

            if (pos + milisecsToSecs(1) >= secs_t(m_totalPlayTime)) {
                m_player->stop();
            }
        });

        m_player->playbackStatusChanged().onReceive(this, [this](PlaybackStatus status) {
            if (m_isExportingAudio) {
                return;
            }
            //! (item L5v: the pause from before the audio engine was let go ends when the player moves)
            if (status != PlaybackStatus::Stopped) {
                m_resumePaused = false;
            }
            onPlaybackStatusChanged();
            leve_play_changed();
        });

        m_player->setDuration(secsToMilisecs(secs_t(m_totalPlayTime)));

        //! The loop may have been switched on before the score's sequence was made (the first "play").
        updateLoop();
    }

    //! Item L9j: PlaybackController::onPlaybackStatusChanged. While it plays, a change of the score goes to the audio
    //! engine at once; else when the next "play" starts (togglePlay's sendEventsForChangedTracks). (No track has an
    //! online sound here.)
    void onPlaybackStatusChanged()
    {
        if (!m_model) {
            return;
        }
        const bool playing = isPlaying();
        for (const auto& pair : m_instrumentTrackIdMap) {
            m_model->setSendEventsOnScoreChange(pair.first, playing);
        }
    }

public:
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
        } else if (isPaused() || m_resumePaused) {
            //! (item L5v: or paused before its audio engine was let go, at m_position, where restorePosition sent it)
            const bool restored = !isPaused();
            m_resumePaused = false;
            m_model->sendEventsForChangedTracks();

            secs_t pos = restored ? secs_t(m_position) : m_player->playbackPosition();
            if (pos == secs_t(m_totalPlayTime)) {
                seek(playbackStartSecs());
            }

            resume();
        } else {
            m_model->sendEventsForChangedTracks();

            play();
        }
    }

    //! PlaybackController::play
    void play()
    {
        if (isLoopEnabled(m_score)) {
            seek(playbackStartSecs());
        }

        const uint64_t generation = m_generation;
        m_player->prepareToPlay().onResolve(this, [this, generation](const Ret& ret) {
            if (generation != m_generation || !m_player) {
                return;
            }

            if (!ret) {
                LOGE() << ret.toString();
            }

            m_player->play(countIn());
        });
    }

    //! The count-in of PlaybackController::play and resume (NotationPlayback::triggerCountIn): the metronome's
    //! clicks before the position, and how long they last.
    secs_t countIn()
    {
        secs_t delay = 0.;
        if (s_settings.countIn) {
            mpe::duration_t durationInMicrosecs = 0;
            m_model->triggerCountIn(m_currentTick, durationInMicrosecs);
            delay = microsecsToSecs(durationInMicrosecs);
        }
        return delay;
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

            m_player->resume(countIn());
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
        seek(m_score->utick2utime(playPositionTickByRawTick(m_score, tick)));
        updateLoop();

        if (playing) {
            resume();
        }
        leve_play_changed();
    }

public:
    //! Item L5j: PlaybackController::onSelectionChanged (a range resets the player's loop, and a range that goes sets
    //! it again; the mute outside the range, updateSoloMuteStates) and the click's seek (seekElement,
    //! seekRangeSelection), as the selection news tell them
    void selectionChanged(const leve::SelectionNews& news)
    {
        if (!news.any || !m_player || !m_model || m_currentSequenceId == -1) {
            return;
        }
        if (news.isRange) {
            m_player->resetLoop();
            updateSoloMuteStates();
        } else if (news.wasRange) {
            updateLoop();
            updateSoloMuteStates();
        }
        //! (an action's seek, seekSelectedElement, is not done while the loop is on: item L5j2)
        if (news.seekTick >= 0 && !(news.seekUnlessLoop && isLoopEnabled(m_score))) {
            seekRawTick(news.seekTick);
        }
        leve_play_changed();
    }

    //! PlaybackController::seekRawTick
    void seekRawTick(int tick)
    {
        if (m_currentTick == tick) {
            return;
        }
        seek(m_score->utick2utime(playPositionTickByRawTick(m_score, tick)));
    }

    bool isLoaded() const { return m_loaded; }

    //! The rest of PlaybackController::playFromSelection, once the sequence is there: from `startTick` (a raw tick)
    void playFrom(int startTick)
    {
        seek(m_score->utick2utime(playPositionTickByRawTick(m_score, startTick)));

        if (isPaused()) {
            resume();
        } else if (!isPlaying()) {
            play();
        }
        leve_play_changed();
    }

public:
    //! File > Export of an audio format, for the score `score` (AbstractAudioWriter::doWriteAndWait and doWrite, with
    //! WAIT_FOR_COMPLETION off, as the web prototype does): the score's sequence is made if it was not, with its
    //! tracks and mixer, and the audio engine renders it offline and writes the file at `path` in its own file system
    //! (EnginePlayback::saveSoundTrack). Returns the export's id (leve_export_done tells when it ends), or 0 when the
    //! audio engine has not started or another export is running.
    int exportAudio(MasterScore* score, leve::LeveAudioSettings::PartKey part, const std::string& path, const SoundTrackFormat& format)
    {
        if (!score || !m_engineInitSent || m_export.id) {
            return 0;
        }
        m_export = { ++m_exportCount, path, format, part };
        if (isAudioStarted()) {
            beginExport(score);
        } else {
            //! The audio engine has not answered yet that it started (AbstractAudioWriter::doWriteAndWait waits too)
            m_exportScore = score;
        }
        return m_export.id;
    }

    //! AbstractAudioWriter::abort: the audio engine is told, and the export ends now; what the audio engine sends
    //! later for it is dropped (on the web it hears of it only once it is done with the file).
    void abortExport()
    {
        if (!m_export.id) {
            return;
        }
        m_playback->abortSavingAllSoundTracks();
        finishExport(m_export.id, false, "cancelled");
    }

private:
    //! The score's sequence and tracks, then the export once they are there
    void beginExport(MasterScore* score)
    {
        load(score);
        if (m_loaded && !m_waitingTracks.empty()) {
            //! Item L55: what waits goes first (the page has brought every sound before an export)
            bringWaiting(true);
            m_loaded = m_loadingTrackCount == 0;
        }
        if (m_loaded) {
            startExport();
        } else {
            m_exportWhenLoaded = true;
        }
    }

    //! AbstractAudioWriter::doWrite: PlaybackController::setIsExportingAudio(true) first (the mute and solo without a
    //! selection's range, and the tracks' changed events), then SaveSoundTrack, listening to its progress.
    void startExport()
    {
        if (!m_player || !m_export.id) {
            return;
        }
        const int id = m_export.id;
        const TrackSequenceId sequenceId = m_currentSequenceId;
        m_exportSequenceId = sequenceId;

        //! AbstractAudioWriter::doWriteAndWait: playbackController()->setNotation(the notation written), the score
        //! itself or a part (item L7b): its mute and solo, not those of the notation shown
        m_notationAfterExport = audioSettings().currentNotation();
        audioSettings().setCurrentNotation(m_export.part);
        m_isExportingAudio = true;
        updateSoloMuteStates();
        m_model->sendEventsForChangedTracks();

        m_playback->saveSoundTrackProgressChanged(sequenceId)
        .onReceive(this, [this, id](int64_t current, int64_t total, SaveSoundTrackStage stage) {
            if (id == m_export.id) {
                leve_export_progress(static_cast<double>(current), static_cast<double>(total),
                                     stage == SaveSoundTrackStage::ProcessingOnlineSounds ? 1 : 0);
            }
        });

        m_playback->saveSoundTrack(sequenceId, io::path_t(m_export.path), m_export.format)
        .onResolve(this, [this, id](const bool) {
            finishExport(id, true, "");
        })
        .onReject(this, [this, id](int code, const std::string& msg) {
            LOGE() << "the audio export failed, code: [" << code << "] " << msg;
            finishExport(id, false, msg.empty() ? "the audio engine could not write the file" : msg);
        });
    }

    //! The restoreState of AbstractAudioWriter::doWrite: setIsExportingAudio(false).
    void finishExport(int id, bool ok, const std::string& message)
    {
        if (id != m_export.id) {
            return;
        }
        m_export = ExportJob();
        m_exportWhenLoaded = false;
        m_exportScore = nullptr;
        if (m_exportSequenceId != -1) {
            m_playback->saveSoundTrackProgressChanged(m_exportSequenceId).disconnect(this);
            m_exportSequenceId = -1;
        }
        if (m_isExportingAudio) {
            m_isExportingAudio = false;
            //! ... and back to the current notation (setNotation(globalContext()->currentNotation()))
            audioSettings().setCurrentNotation(m_notationAfterExport);
            m_notationAfterExport = nullptr;
            if (m_currentSequenceId != -1 && m_model) {
                updateSoloMuteStates();
            }
        }
        leve_export_done(id, ok ? 1 : 0, message.c_str());
        leve_play_changed();
    }

public:
    bool hasScore(const MasterScore* score) const { return m_score && m_score == score; }
    int currentTick() const { return m_currentTick; }

    //! PlaybackController::setNotation (item L7): the notation shown changed, and the tracks in the audio engine get
    //! its mute and solo (updateSoloMuteStates). While an audio export runs, the score's stay until it ends, which
    //! then puts back the notation shown (AbstractAudioWriter::doWriteAndWait).
    void setNotation(leve::LeveAudioSettings::PartKey part)
    {
        if (m_isExportingAudio) {
            m_notationAfterExport = part;
            return;
        }
        audioSettings().setCurrentNotation(part);
        if (m_model && m_currentSequenceId != -1) {
            updateSoloMuteStates();
        }
    }

    //! PlaybackController::updateLoop, called where the desktop's loopBoundariesChanged and totalPlayTimeChanged
    //! would call it
    void updateLoop()
    {
        if (!m_player || !m_score) {
            return;
        }

        const LoopBoundaries boundaries = loopBoundaries(m_score);

        if (!boundaries.enabled) {
            disableLoop();
            return;
        }

        // Convert from raw ticks (visual tick != playback tick due to repeats etc)
        const int playbackTickFrom = playPositionTickByRawTick(m_score, boundaries.loopInTick.ticks());
        const int playbackTickTo = playPositionTickByRawTick(m_score, boundaries.loopOutTick.ticks());

        const secs_t fromSecs = m_score->utick2utime(playbackTickFrom);
        const secs_t toSecs = m_score->utick2utime(playbackTickTo);
        m_player->setLoop(secsToMilisecs(fromSecs), secsToMilisecs(toSecs));

        setLoopBoundariesEnabled(m_score, true);
    }

    //! PlaybackController::disableLoop
    void disableLoop()
    {
        if (m_player) {
            m_player->resetLoop();
        }
        setLoopBoundariesEnabled(m_score, false);
    }

    //! What the desktop's NotationPlayback and PlaybackController do when a playback setting changes:
    //! togglePlayRepeats, togglePlayChordSymbols, toggleMetronome and toggleCountIn, and NotationPlayback's
    //! isPlayRepeatsChanged, isPlayChordSymbolsChanged and isMetronomeEnabledChanged. `before` is what the
    //! settings were; s_settings is what they are now.
    void settingsChanged(const PlaybackSettings& before)
    {
        if (!m_model) {
            return;
        }

        if (before.playRepeats != s_settings.playRepeats) {
            m_model->setPlayRepeats(s_settings.playRepeats);
            m_model->reload();
            //! The model's tracksDataChanged: NotationPlayback::updateTotalPlayTime
            updateTotalPlayTime();
        }

        if (before.playChordSymbols != s_settings.playChordSymbols) {
            m_model->setPlayChordSymbols(s_settings.playChordSymbols);
            m_model->reload();
            updateTotalPlayTime();
            for (const auto& pair : m_instrumentTrackIdMap) {
                if (m_model->isChordSymbolsTrack(pair.first)) {
                    setTrackActivity(pair.first, s_settings.playChordSymbols);
                }
            }
        }

        if (before.metronome != s_settings.metronome) {
            m_model->setIsMetronomeEnabled(s_settings.metronome);
        }

        if (before.metronome != s_settings.metronome || before.countIn != s_settings.countIn) {
            setTrackActivity(m_model->metronomeTrackId(), s_settings.metronome || s_settings.countIn);
        }
    }

private:
    //! PlaybackController::setTrackActivity
    void setTrackActivity(const InstrumentTrackId& instrumentTrackId, const bool isActive)
    {
        auto it = m_instrumentTrackIdMap.find(instrumentTrackId);
        if (it == m_instrumentTrackIdMap.end()) {
            return;
        }

        AudioOutputParams outParams = audioSettings().trackOutputParams(instrumentTrackId);

        outParams.muted = !isActive;

        m_playback->setOutputParams(m_currentSequenceId, it->second, std::move(outParams));
    }

public:
    //! LoopMarker::resolveMarkerRectByTick and LoopMarker::paint: where a loop marker is drawn, inside its page and
    //! in the units of the draw commands, as {"page", "x", "y", "h", "size", "line"}: the line goes down from
    //! (x, y) by h, `line` thick; the triangle at its top is `size` tall and points into the loop. Null when the
    //! tick has no place.
    static std::string loopMarkerJson(const Score* score, LoopBoundaryType type, Fraction tick)
    {
        // set mark height for whole system
        if (type == LoopBoundaryType::LoopOut && tick > Fraction(0, 1)) {
            tick -= Fraction::fromTicks(1);
        }

        const Measure* measure = score->tick2measureMM(tick);
        if (!measure) {
            return "null";
        }

        const System* system = measure->system();
        if (!system || !system->page() || system->staves().empty()) {
            return "null";
        }

        double x = 0.0;
        const Segment* s = nullptr;
        for (s = measure->first(SegmentType::ChordRest); s;) {
            Fraction t1 = s->tick();
            int x1 = s->canvasPos().x();
            double x2 = 0.0;
            Fraction t2;

            const Segment* ns = s->next(SegmentType::ChordRest);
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
            return "null";
        }

        const double _spatium = score->style().spatium();
        const double mag = _spatium / score->style().defaultSpatium();

        const double width = (_spatium * 2.0 + score->engravingFont()->width(SymId::noteheadBlack, mag)) / 3;

        if (type == LoopBoundaryType::LoopIn) {
            x = x - _spatium + width / 1.5;
        } else {
            x = x - _spatium * .5;
        }

        const double y = system->staffCanvasYpage(0) - 3 * _spatium;

        // set cursor height for whole system
        double y2 = 0.0;

        for (size_t i = 0; i < score->nstaves(); ++i) {
            const SysStaff* ss = system->staff(i);
            if (!ss->show() || !score->staff(i)->show()) {
                continue;
            }
            y2 = ss->y() + ss->bbox().height();
        }

        const double height = y2 + 6 * _spatium;

        //! LoopMarker::paint: the triangle is two spaces tall, the line 0.15 of a space thick. (The desktop starts the
        //! loop-in triangle one score unit, 1/1200 inch, left of the line; here it starts at the line.)
        const double size = _spatium * 2;
        const double line = 0.15 * _spatium;

        const Page* page = system->page();
        const PointF origin = page->canvasPos();
        const double scale = muse::draw::DrawData::CANVAS_DPI / mu::engraving::DPI;
        return "{\"page\": " + std::to_string(page->pageNumber())
               + ", \"x\": " + std::to_string((x - origin.x()) * scale)
               + ", \"y\": " + std::to_string((y - origin.y()) * scale)
               + ", \"h\": " + std::to_string(height * scale)
               + ", \"size\": " + std::to_string(size * scale)
               + ", \"line\": " + std::to_string(line * scale) + "}";
    }

    //! PlaybackCursor::resolveCursorRectByTick: the cursor's rectangle on the canvas (all the pages side by side, in
    //! the score's units), and the page of its system. False when it has no place (the desktop's empty RectF).
    static bool cursorRect(const Score* score, int _tick, RectF& rect, const Page*& page)
    {
        const Fraction tick = Fraction::fromTicks(_tick);

        const Measure* measure = score->tick2measureMM(tick);
        if (!measure) {
            return false;
        }

        const System* system = measure->system();
        if (!system || !system->page() || system->staves().empty()) {
            return false;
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
            return false;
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

        rect = RectF(x, y, w, h);
        page = system->page();
        return true;
    }

    //! The cursor (cursorRect), with the rectangle given inside its page (the desktop draws all the pages on one
    //! canvas; the web page draws each page on its own).
    static std::string cursorJson(const Score* score, int tick)
    {
        RectF rect;
        const Page* page = nullptr;
        if (!cursorRect(score, tick, rect, page)) {
            return std::string();
        }

        //! Inside the page, and in the units of the draw commands (leve_page_json paints at DrawData::CANVAS_DPI;
        //! the score's own units are 1/DPI inch).
        const PointF origin = page->canvasPos();
        const double scale = muse::draw::DrawData::CANVAS_DPI / mu::engraving::DPI;
        return ", \"cursor\": {\"page\": " + std::to_string(page->pageNumber())
               + ", \"x\": " + std::to_string((rect.x() - origin.x()) * scale)
               + ", \"y\": " + std::to_string((rect.y() - origin.y()) * scale)
               + ", \"w\": " + std::to_string(rect.width() * scale)
               + ", \"h\": " + std::to_string(rect.height() * scale) + "}";
    }

private:
    std::shared_ptr<WebRpcChannel> m_rpcChannel;
    std::shared_ptr<LeveStartAudio> m_startAudio;
    std::shared_ptr<Playback> m_playback;
    //! Item L5v: this side of the link is there (link), or the audio engine was let go (release)
    bool m_linked = false;
    bool m_isEngineRunning = false;
    bool m_engineInitSent = false;
    OutputSpec m_outputSpec;
    //! Item L5v: where the playback of `score` stood when its audio engine was let go (release), until its sequence is
    //! made again (restorePosition) or the score closes
    struct Resume {
        MasterScore* score = nullptr;
        bool paused = false;
        double position = 0.0;
    };
    Resume m_resume;
    //! Item L5v: the player of the sequence made again stands where a pause left the playback (the player itself is
    //! stopped): the next "play" goes on from there, as from the pause
    bool m_resumePaused = false;

    //! Item L5r: NotationMidiInput's m_playingNotes for the sound preview, by pitch: the notes made for the keys held
    //! Item L5r2: and the score's notes entered by them in note input (not previews)
    struct PlayingNote {
        Note* note = nullptr;
        bool preview = true;
    };
    std::map<int, PlayingNote> m_playingNotes;

    MasterScore* m_score = nullptr;
    std::unique_ptr<PlaybackModel> m_model;
    //! Goes up when the sequence is dropped: an answer that comes later is for a score no longer open.
    uint64_t m_generation = 0;
    TrackSequenceId m_currentSequenceId = -1;
    IPlayerPtr m_player;
    std::map<InstrumentTrackId, TrackId> m_instrumentTrackIdMap;
    std::map<aux_channel_idx_t, TrackId> m_auxTrackIdMap;
    //! The meters' streams by channel (the page's id): the request that asked for it, and the stream's id once the
    //! audio engine answered (the tracks' are dropped with the sequence, all of them when the meters close)
    struct MeterStream {
        uint64_t request = 0;
        StreamId streamId = 0;
        AudioSignalChanges changes;
    };
    std::map<std::string, MeterStream> m_meterStreams;
    uint64_t m_meterRequests = 0;
    //! Item L55: the tracks the audio engine has not yet, and those it has with another sound, until the page brings
    //! their sounds; and a number that goes up with each
    std::set<InstrumentTrackId> m_waitingTracks;
    std::set<InstrumentTrackId> m_waitingSounds;
    uint64_t m_waitingSerial = 0;
    //! Those it is being given now
    int m_joiningTrackCount = 0;
    int m_loadingTrackCount = 0;
    bool m_loaded = false;
    bool m_playWhenLoaded = false;
    //! The score "play" was asked for before the audio engine had started
    MasterScore* m_playWhenStarted = nullptr;
    double m_totalPlayTime = 0.0;
    double m_position = 0.0;
    int m_currentTick = 0;
    //! The audio export running (id 0: none), and whether it waits for the score's tracks
    struct ExportJob {
        int id = 0;
        std::string path;
        SoundTrackFormat format;
        //! the notation written: a part, or nullptr for the score (item L7b)
        leve::LeveAudioSettings::PartKey part = nullptr;
    };
    ExportJob m_export;
    int m_exportCount = 0;
    bool m_exportWhenLoaded = false;
    MasterScore* m_exportScore = nullptr;
    TrackSequenceId m_exportSequenceId = -1;
    //! PlaybackController::m_isExportingAudio: the player's position and status are not the playback's meanwhile
    bool m_isExportingAudio = false;
    //! The notation shown, whose mute and solo come back when the audio export ends
    leve::LeveAudioSettings::PartKey m_notationAfterExport = nullptr;
};

LevePlayback* s_playback = nullptr;

//! Item L9j, for tools/leve/check-playback.mjs: the live path without an audio engine (leve::playbackProbe). A model
//! made as LevePlayback::load makes it at the first "play", kept while the score is edited, and what each of its
//! tracks would have in the audio engine: the events it is added with (doAddTrack's PlaybackData), replaced by each
//! sending of its main stream (the audio engine's EventSequencer::updateMainStreamEvents).
struct PlaybackProbe : public async::Asyncable {
    struct Track {
        mpe::PlaybackEventsMap events;
        mpe::DynamicLevelLayers dynamics;
        int sent = 0;
        //! Item L9r8: the last sending of its off stream (the notes heard while editing, the metronome's click), how
        //! many there were, and whether the last flushed the sound
        mpe::PlaybackEventsMap offEvents;
        mpe::DynamicLevelLayers offDynamics;
        int offSent = 0;
        bool offFlush = false;
    };

    MasterScore* score = nullptr;
    std::unique_ptr<PlaybackModel> model;
    std::map<InstrumentTrackId, Track> tracks;

    //! (the tracks doAddTrack adds)
    void add(const InstrumentTrackId& trackId)
    {
        if (!trackId.isValid()) {
            return;
        }
        mpe::PlaybackData data = model->resolveTrackPlaybackData(trackId);
        if (!data.isValid()) {
            return;
        }
        Track& track = tracks[trackId];
        track.events = data.originEvents;
        track.dynamics = data.dynamics;
        data.mainStream.onReceive(this, [this, trackId](const mpe::PlaybackEventsMap& events, const mpe::DynamicLevelLayers& dynamics) {
            Track& received = tracks[trackId];
            received.events = events;
            received.dynamics = dynamics;
            received.sent++;
        });
        data.offStream.onReceive(this, [this, trackId](const mpe::PlaybackEventsMap& events, const mpe::DynamicLevelLayers& dynamics,
                                                       bool flush) {
            Track& received = tracks[trackId];
            received.offEvents = events;
            received.offDynamics = dynamics;
            received.offFlush = flush;
            received.offSent++;
        });
    }

    void setPlaying(bool playing)
    {
        for (const auto& pair : tracks) {
            model->setSendEventsOnScoreChange(pair.first, playing);
        }
    }
};
std::unique_ptr<PlaybackProbe> s_probe;

std::string jsonString(const std::string& text)
{
    static const char* hex = "0123456789abcdef";
    std::string result = "\"";
    for (const char c : text) {
        if (static_cast<unsigned char>(c) < 0x20) {
            result += "\\u00";
            result += hex[(c >> 4) & 0xf];
            result += hex[c & 0xf];
            continue;
        }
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
    s_writeAudioSettings = s_audioSettings->read(json);
    if (!s_writeAudioSettings && compat) {
        s_audioSettings->applyCompat(*compat);
        s_writeAudioSettings = !compat->audioSettings.empty();
    }
}

void leve::playbackInit()
{
    if (s_playback) {
        //! Item L5v: a new audio engine, after the page let the last one go
        s_playback->relink();
        return;
    }
    s_playback = new LevePlayback();
    s_playback->init();
}

void leve::playbackRelease()
{
    if (s_playback) {
        s_playback->release();
        playbackPump();
    }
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

int leve::playbackExportAudio(MasterScore* score, const void* part, const std::string& path, int type, int sampleRate, int sampleFormat,
                              int bitRate, int block, double leadingSilenceSec, double trailingSilenceSec)
{
    if (!s_playback) {
        return 0;
    }
    //! The writers (WaveWriter, Mp3Writer, OggWriter, FlacWriter, AacWriter::write): two channels, and the block of
    //! AudioExportConfiguration::exportBufferSize (the tools may ask for another, to compare with what played).
    SoundTrackFormat format;
    format.type = static_cast<SoundTrackType>(type);
    format.outputSpec.sampleRate = static_cast<sample_rate_t>(sampleRate);
    format.outputSpec.samplesPerChannel = block > 0 ? static_cast<samples_t>(block) : 4096;
    format.outputSpec.audioChannelCount = 2;
    format.sampleFormat = static_cast<AudioSampleFormat>(sampleFormat);
    format.bitRate = bitRate;
    //! AbstractAudioWriter::write: the silence before and after that the video writer asks for (item L6g)
    format.leadingSilenceDuration = std::isfinite(leadingSilenceSec) ? static_cast<msecs_t>(leadingSilenceSec * 1000000.0) : 0;
    format.trailingSilenceDuration = std::isfinite(trailingSilenceSec) ? static_cast<msecs_t>(trailingSilenceSec * 1000000.0) : 0;
    if (!format.isValid()) {
        return 0;
    }
    return s_playback->exportAudio(score, part, path, format);
}

void leve::playbackAbortExport()
{
    if (s_playback) {
        s_playback->abortExport();
    }
}

void leve::playbackScoreClosing()
{
    //! The loop is the open score's (NotationPlayback): it goes with it, and so does the part shown.
    s_loop = LoopState();
    s_viewScore = nullptr;
    s_probe = nullptr;
    if (s_playback) {
        s_playback->scoreClosing();
        playbackPump();
    }
}

//! The playback settings and the loop, which need no audio: PlaybackController's toggles (the actions "repeat",
//! "play-chord-symbols", "metronome", "countin", "loop", "loop-in" and "loop-out"), "settings", which sets the
//! four settings at once (value: 1 metronome, 2 count-in, 4 repeats, 8 chord symbols, added up), and
//! "soundfont-lowpass" (value 1 on, 0 off), Preferences > Audio & MIDI's low-pass filter. Returns false for another
//! command.
static bool settingsCommand(MasterScore* score, const std::string& command, double value)
{
    const PlaybackSettings before = s_settings;
    if (command == "soundfont-lowpass") {
        const bool use = value != 0;
        if (use != s_useSoundFontLowPassFilter) {
            s_useSoundFontLowPassFilter = use;
            if (s_playback) {
                s_playback->engineConfigChanged();
            }
        }
        return true;
    }
    if (command == "settings") {
        const int flags = static_cast<int>(value);
        s_settings.metronome = flags & 1;
        s_settings.countIn = flags & 2;
        s_settings.playRepeats = flags & 4;
        s_settings.playChordSymbols = flags & 8;
    } else if (command == "repeat") {
        s_settings.playRepeats = !s_settings.playRepeats;
    } else if (command == "play-chord-symbols") {
        s_settings.playChordSymbols = !s_settings.playChordSymbols;
    } else if (command == "metronome") {
        s_settings.metronome = !s_settings.metronome;
    } else if (command == "countin") {
        s_settings.countIn = !s_settings.countIn;
    } else if (command == "loop" || command == "loop-in" || command == "loop-out") {
        if (!score || !score->firstMeasure()) {
            return true;
        }
        LevePlayback* live = s_playback && s_playback->hasScore(score) ? s_playback : nullptr;
        if (command == "loop") {
            //! PlaybackController::toggleLoopPlayback: from the selection of the notation shown (item L5j), else the
            //! whole score
            const Selection& selection = selectionScore(score)->selection();
            if (isLoopEnabled(score)) {
                if (live) {
                    live->disableLoop();
                } else {
                    setLoopBoundariesEnabled(score, false);
                }
            } else if (!loopBoundaries(score).isNull() && !selection.isRange()) {
                setLoopBoundariesEnabled(score, true);
            } else {
                int loopInTick = 0;
                int loopOutTick = 0;

                if (!selection.isNone()) {
                    loopInTick = selection.tickStart().ticks();
                    loopOutTick = selection.tickEnd().ticks();
                }

                if (loopInTick <= 0) {
                    loopInTick = BoundaryTick::FirstScoreTick;
                }

                if (loopOutTick <= 0) {
                    loopOutTick = BoundaryTick::LastScoreTick;
                }

                addLoopBoundary(score, LoopBoundaryType::LoopIn, loopInTick);
                addLoopBoundary(score, LoopBoundaryType::LoopOut, loopOutTick);
                setLoopBoundariesEnabled(score, true);
            }
        } else {
            //! PlaybackController::addLoopBoundary: at the playing position, or else at the selection (NotationPlayback's
            //! own score's: Score::pos, the score's start with none)
            const LoopBoundaryType type = command == "loop-in" ? LoopBoundaryType::LoopIn : LoopBoundaryType::LoopOut;
            addLoopBoundary(score, type, live && live->isPlaying() ? live->currentTick() : BoundaryTick::SelectedNoteTick);
            setLoopBoundariesEnabled(score, true);
        }
        //! NotationPlayback::loopBoundariesChanged: PlaybackController::updateLoop
        if (live) {
            live->updateLoop();
        }
        leve_play_changed();
        return true;
    } else {
        return false;
    }

    if (s_playback) {
        s_playback->settingsChanged(before);
    }
    leve_play_changed();
    return true;
}

//! PlaybackController::playFromSelection's start (item L5j): the first tick of the selection of the notation shown, or
//! the element the last click hit, inside the loop when it is on (a raw tick)
static int playFromSelectionTick(MasterScore* score)
{
    int startTick = 0;

    const Selection& selection = selectionScore(score)->selection();
    if (!selection.isNone()) {
        startTick = INT_MAX;
        for (const EngravingItem* item : selection.elements()) {
            startTick = std::min(startTick, item->tick().ticks());
        }
    } else {
        // Selection is none - fall back to last element hit...
        if (leve::selectionLastHitTick() >= 0) {
            startTick = leve::selectionLastHitTick();
        }
    }

    const LoopBoundaries loop = loopBoundaries(score);
    if (loop.enabled) {
        if (startTick < loop.loopInTick.ticks() || startTick > loop.loopOutTick.ticks()) {
            startTick = loop.loopInTick.ticks();
        }
    }
    return startTick;
}

void leve::playbackCommand(MasterScore* score, const std::string& command, double value)
{
    if (settingsCommand(score, command, value)) {
        return;
    }

    if (command == "sounds-ready") {
        if (s_playback && s_playback->hasScore(score)) {
            s_playback->soundsReady(static_cast<uint64_t>(value));
        }
        return;
    }

    //! "play-from-selection" (Shift+Space): with the score's sequence there, at once; else the start waits for it
    //! (the selection news), and the score plays as "play" does
    if (command == "play-from-selection") {
        if (!score) {
            return;
        }
        const int startTick = playFromSelectionTick(score);
        if (s_playback && s_playback->hasScore(score) && s_playback->isLoaded() && s_playback->isAudioStarted()) {
            s_playback->playFrom(startTick);
            return;
        }
        leve::selectionTellSeek(startTick);
        if (s_playback) {
            s_playback->command(score, "play", 0.0);
        }
        return;
    }

    if (s_playback && (s_playback->isAudioStarted() || command != "tempo" || s_playback->resumes(score))) {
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

void leve::playbackSelectionChanged(MasterScore* score)
{
    if (s_playback && s_playback->hasScore(score) && s_playback->isLoaded()) {
        s_playback->selectionChanged(leve::selectionTakeNews());
    }
}

void leve::playbackMidiInput(MasterScore* score, const std::vector<uint32_t>& messages, int flags,
                             const std::vector<std::pair<Note*, int> >& entered)
{
    if (s_playback) {
        s_playback->midiInput(score, messages, flags, entered);
    }
}

void leve::playbackPlayElement(MasterScore* score, const EngravingItem* element)
{
    if (s_playback) {
        s_playback->playElement(score, element);
    }
}

void leve::playbackPlayInputNotes(MasterScore* score, Score* shown)
{
    if (s_playback) {
        s_playback->playInputNotes(score, shown);
    }
}

void leve::playbackPlayDrum(MasterScore* score, Score* shown, int pitch)
{
    if (s_playback) {
        s_playback->playDrum(score, shown, pitch);
    }
}

void leve::playbackPlayMetronome(MasterScore* score, int tick)
{
    if (s_playback) {
        s_playback->playMetronome(score, tick);
    }
}

//! The tracks of the score in the order of the desktop's mixer (MixerPanelModel::loadItems): each part's instruments
//! (Part::instrumentTrackIdList), the chord symbols of the parts that have them, then the metronome. They are
//! PlaybackModel's tracks (updateSetupData) that have playback data (doAddTrack adds no other), made from the parts
//! as playbackSounds does, without the playback events.
struct MixerTrack {
    InstrumentTrackId id;
    std::string kind; //! "instrument", "secondary", "chords" or "metronome"
    std::string name; //! the part's name; a secondary instrument's track name
};

static std::vector<MixerTrack> scoreTrackIds(const MasterScore* score, InstrumentTrackIdSet* all)
{
    PlaybackModel model(nullptr);
    PlaybackSetupDataResolver resolver;
    std::vector<MixerTrack> tracks;
    std::vector<MixerTrack> chords;
    for (const Part* part : score->parts()) {
        const String primary = part->instrument()->id();
        for (const InstrumentTrackId& trackId : part->instrumentTrackIdList()) {
            const Instrument* instrument = part->instrumentById(trackId.instrumentId);
            if (!trackId.isValid() || !instrument) {
                continue;
            }
            all->insert(trackId);
            mpe::PlaybackSetupData setupData;
            resolver.resolveSetupData(instrument, setupData);
            if (!setupData.isValid()) {
                continue;
            }
            const bool isPrimary = trackId.instrumentId == primary;
            tracks.push_back({ trackId, isPrimary ? "instrument" : "secondary",
                               (isPrimary ? part->partName() : instrument->trackName()).toStdString() });
        }
        if (part->hasChordSymbol()) {
            const InstrumentTrackId trackId = model.chordSymbolsTrackId(part->id());
            all->insert(trackId);
            mpe::PlaybackSetupData setupData;
            resolver.resolveChordSymbolsSetupData(part->instrument(), setupData);
            if (setupData.isValid()) {
                chords.push_back({ trackId, "chords", part->partName().toStdString() });
            }
        }
    }
    tracks.insert(tracks.end(), chords.begin(), chords.end());
    all->insert(model.metronomeTrackId());
    tracks.push_back({ model.metronomeTrackId(), "metronome", "" });
    return tracks;
}

//! What a channel of the mixer shows (MixerChannelItem: loadOutputParams, loadSoloMuteState): the parameters the
//! track has, or is added to the audio engine with (trackParamsToAdd), with its mute and solo as
//! updateSoloMuteStates gives them; the metronome's mute is whether it sounds (trackOutputParams).
static AudioOutputParams mixerTrackOutput(const MasterScore* score, const PlaybackModel& model, const InstrumentTrackIdSet& all,
                                          const InstrumentTrackId& id)
{
    AudioOutputParams out = trackParamsToAdd(model, audioSettings(), id).out;
    if (id == model.metronomeTrackId()) {
        return out;
    }
    auto params = soloMuteOutputParams(model, audioSettings(), { id }, all, selectionScore(score));
    auto found = params.find(id);
    if (found != params.end()) {
        out.solo = found->second.solo;
        out.muted = found->second.muted;
        out.forceMute = found->second.forceMute;
    }
    return out;
}

//! An aux channel as the mixer shows it: what it is added with (auxParamsToAdd), with its mute
static AudioOutputParams mixerAuxOutput(aux_channel_idx_t index)
{
    AudioOutputParams out = auxParamsToAdd(audioSettings(), index);
    out.muted = audioSettings().auxSoloMuteState(index).mute;
    return out;
}

static std::string mixerParamsJson(const AudioOutputParams& out)
{
    std::string json = "\"volume\": " + std::to_string(out.volume.raw()) + ", \"balance\": " + std::to_string(out.balance)
                       + ", \"muted\": " + (out.muted ? "true" : "false") + ", \"solo\": " + (out.solo ? "true" : "false")
                       + ", \"forceMute\": " + (out.forceMute ? "true" : "false") + ", \"sends\": [";
    bool first = true;
    for (const AuxSendParams& send : out.auxSends) {
        json += std::string(first ? "" : ", ") + "[" + std::to_string(send.signalAmount) + ", " + (send.active ? "true" : "false") + "]";
        first = false;
    }
    //! MixerChannelItem's outputResourceItemList: each effect of the chain, [order, id, active]
    json += "], \"fx\": [";
    first = true;
    for (const auto& [order, fx] : out.fxChain) {
        json += std::string(first ? "" : ", ") + "[" + std::to_string(order) + ", " + jsonString(fx.resourceMeta.id) + ", "
                + (fx.active ? "true" : "false") + "]";
        first = false;
    }
    return json + "]";
}

//! MuseFxResolver::resolveResources: the effects the audio engine has (the web build has no VST)
static AudioResourceMetaList availableFxResources()
{
    return { makeReverbMeta() };
}

//! FluidResolver::refresh: the audio engine's resource for a SoundFont's preset, named "<font>\<bank>\<program>", or,
//! with a bank below 0, for the font's "Choose automatically" (the instrument's own programs), named as the font.
static AudioResourceMeta soundFontResourceMeta(const std::string& font, int bank, int program, const std::string& presetName)
{
    AudioResourceMeta meta;
    meta.type = AudioResourceType::FluidSoundfont;
    meta.vendor = "Fluid";
    meta.hasNativeEditorSupport = false;
    if (bank < 0) {
        meta.id = font;
        meta.attributes = {
            { PLAYBACK_SETUP_DATA_ATTRIBUTE, mpe::GENERIC_SETUP_DATA_STRING },
            { synth::SOUNDFONT_NAME_ATTRIBUTE, String::fromStdString(font) }
        };
        return meta;
    }
    meta.id = font + "\\" + std::to_string(bank) + "\\" + std::to_string(program);
    meta.attributes = {
        { PLAYBACK_SETUP_DATA_ATTRIBUTE, mpe::GENERIC_SETUP_DATA_STRING },
        { synth::SOUNDFONT_NAME_ATTRIBUTE, String::fromStdString(font) },
        { synth::PRESET_NAME_ATTRIBUTE, String::fromStdString(presetName) },
        { synth::PRESET_BANK_ATTRIBUTE, String::number(bank) },
        { synth::PRESET_PROGRAM_ATTRIBUTE, String::number(program) },
    };
    return meta;
}

//! The audio engine's default sound (AudioEngineConfiguration), which a track added without one gets
static const std::string DEFAULT_SOUND_FONT_NAME = "MS Basic";

//! The sound a track plays, as the mixer's sound control shows it (InputResourceItem): the saved one, or, for a track
//! not given one yet, the one the audio engine will give it.
static AudioInputParams mixerTrackInput(const InstrumentTrackId& id)
{
    AudioInputParams in = audioSettings().trackInputParams(id);
    if (!in.isValid()) {
        in.resourceMeta = soundFontResourceMeta(DEFAULT_SOUND_FONT_NAME, -1, -1, "");
    }
    return in;
}

//! Item L55: the chord symbols of a part play by themselves the desktop's sound for them (resolveChordSymbolsSetupData: a
//! guitar for an instrument with strings to pluck, a piano for the others). With this attribute in their track's sound,
//! they play the staff's instead, and follow it when the instrument, or its sound in the mixer, is another. The sound
//! saved is an ordinary preset of MS Basic, so the desktop plays it too; it keeps the attribute, which it does not know,
//! when it saves the score (ProjectAudioSettings::attributesFromJson and attributesToJson), and drops it when another
//! sound is chosen in its mixer.
static const String SAME_AS_STAFF_ATTRIBUTE(u"melodraftSameAsStaff");

static bool isSameAsStaff(const AudioInputParams& in)
{
    return in.resourceMeta.attributeVal(SAME_AS_STAFF_ATTRIBUTE) == u"1";
}

//! The preset the audio engine plays for a program: itself, else bank 0's, else the first piano
//! (fluid_synth_program_change; soundParts.ts's groupsFor)
static AudioResourceMeta presetResourceMeta(int bank, int program)
{
    const leve::SoundFontPreset* found = nullptr;
    for (const leve::SoundFontPreset& preset : leve::SOUND_FONT_PRESETS) {
        if (preset.bank == bank && preset.program == program) {
            found = &preset;
            break;
        }
        if (preset.bank == 0 && (preset.program == program || (preset.program == 0 && !found))) {
            found = &preset;
        }
    }
    return soundFontResourceMeta(DEFAULT_SOUND_FONT_NAME, found->bank, found->program, found->name);
}

//! The sound of the part's staff as one preset, for its chord symbols: the one chosen for it in the mixer, or its
//! instrument's. Not valid for a drum kit, which has no pitches for chords.
static AudioInputParams staffSound(const Part* part)
{
    constexpr int DRUM_BANK = 128;
    const Instrument* instrument = part->instrument();
    if (instrument->useDrumset()) {
        return AudioInputParams();
    }
    AudioInputParams in;
    const AudioInputParams& chosen = audioSettings().trackInputParams({ part->id(), instrument->id() });
    bool isPreset = false;
    int bank = 0;
    if (chosen.isValid() && chosen.type() == AudioSourceType::Fluid) {
        bank = chosen.resourceMeta.attributeVal(synth::PRESET_BANK_ATTRIBUTE).toInt(&isPreset);
    }
    if (isPreset) {
        in.resourceMeta = chosen.resourceMeta;
    } else {
        mpe::PlaybackSetupData setupData;
        PlaybackSetupDataResolver().resolveSetupData(instrument, setupData);
        const midi::Program& program = synth::findPrograms(setupData).at(0);
        bank = program.bank;
        in.resourceMeta = presetResourceMeta(program.bank, program.program);
    }
    return bank == DRUM_BANK ? AudioInputParams() : in;
}

//! The sound of chord symbols that play the staff's: with a drum kit there, the desktop's for them meanwhile
static AudioInputParams sameAsStaffSound(const Part* part)
{
    AudioInputParams in = staffSound(part);
    if (!in.isValid()) {
        in.resourceMeta = soundFontResourceMeta(DEFAULT_SOUND_FONT_NAME, -1, -1, "");
    }
    in.resourceMeta.attributes[SAME_AS_STAFF_ATTRIBUTE] = u"1";
    return in;
}

//! The chord symbols that play their staff's sound get the one it has now. Returns the tracks that changed.
static std::vector<InstrumentTrackId> followStaffSounds(const MasterScore* score)
{
    std::vector<InstrumentTrackId> changed;
    PlaybackModel model(nullptr);
    for (const Part* part : score->parts()) {
        const InstrumentTrackId id = model.chordSymbolsTrackId(part->id());
        if (!part->hasChordSymbol() || !isSameAsStaff(audioSettings().trackInputParams(id))) {
            continue;
        }
        const AudioInputParams in = sameAsStaffSound(part);
        if (audioSettings().trackInputParams(id).resourceMeta != in.resourceMeta) {
            audioSettings().setTrackInputParams(id, in);
            changed.push_back(id);
        }
    }
    return changed;
}

//! {"id", "fluid", "title" (audioSourceName), "font", "bank", "program"}: what InputResourceItem's menu needs to mark
//! the current sound (bank and program -1 when it is no preset)
static std::string mixerSoundJson(const AudioInputParams& in)
{
    int bank = -1;
    int program = -1;
    const String& font = in.resourceMeta.attributeVal(synth::SOUNDFONT_NAME_ATTRIBUTE);
    if (!font.empty()) {
        bool bankOk = false;
        bool programOk = false;
        const int b = in.resourceMeta.attributeVal(synth::PRESET_BANK_ATTRIBUTE).toInt(&bankOk);
        const int p = in.resourceMeta.attributeVal(synth::PRESET_PROGRAM_ATTRIBUTE).toInt(&programOk);
        if (bankOk && programOk) {
            bank = b;
            program = p;
        }
    }
    return "{\"id\": " + jsonString(in.resourceMeta.id) + ", \"fluid\": "
           + (in.resourceMeta.type == AudioResourceType::FluidSoundfont ? "true" : "false")
           + ", \"title\": " + jsonString(audioSourceName(in).toStdString()) + ", \"font\": " + jsonString(font.toStdString())
           + ", \"bank\": " + std::to_string(bank) + ", \"program\": " + std::to_string(program) + "}";
}

std::string leve::playbackSoundTitle(const Part* part, int tick)
{
    //! PercussionPanelModel::currentTrackId: the part's instrument at the input's tick
    if (!part) {
        return std::string();
    }
    const InstrumentTrackId id { part->id(), part->instrumentId(Fraction::fromTicks(tick)) };
    if (!id.isValid()) {
        return std::string();
    }
    //! updateSoundTitle, with the track's sound as the mixer shows it (a track not given one yet: the one the audio
    //! engine will give it, as the desktop's has by the time its panel shows)
    const AudioInputParams in = mixerTrackInput(id);
    const String name = audioSourceName(in);
    if (name.empty()) {
        return std::string();
    }
    const String pack = audioSourcePackName(in);
    if (!pack.empty() && pack != name) {
        return (pack + u": " + name).toStdString();
    }
    const String category = audioSourceCategoryName(in);
    if (!category.empty() && category != name) {
        return (category + u": " + name).toStdString();
    }
    return name.toStdString();
}

std::string leve::playbackSoundFlagTitle(const EngravingItem* item)
{
    if (!item || !item->part()) {
        return std::string();
    }
    //! SoundFlagSettingsModel::currentAudioInputParams: the track's sound (a track not given one yet: the one the audio
    //! engine will give it, as playbackSoundTitle)
    const AudioInputParams in = mixerTrackInput(makeInstrumentTrackId(item));
    return (audioSourceCategoryName(in) + u": " + audioSourceName(in)).toStdString();
}

std::string leve::playbackMixer(MasterScore* score)
{
    if (!score) {
        return "{\"channels\": []}";
    }
    PlaybackModel model(nullptr);
    InstrumentTrackIdSet all;
    const std::vector<MixerTrack> tracks = scoreTrackIds(score, &all);

    std::string json = "{\"channels\": [";
    bool first = true;
    for (const MixerTrack& track : tracks) {
        json += first ? "" : ", ";
        first = false;
        json += "{\"id\": " + jsonString("track:" + track.id.partId.toStdString() + ":" + track.id.instrumentId.toStdString())
                + ", \"kind\": \"" + track.kind + "\", \"name\": " + jsonString(track.name) + ", "
                + mixerParamsJson(mixerTrackOutput(score, model, all, track.id))
                + ", \"sound\": " + mixerSoundJson(mixerTrackInput(track.id));
        if (track.kind == "chords") {
            //! Item L55: whether they play the staff's sound, that sound (null for a drum kit), and whether the sound the
            //! desktop gives them is the guitar's
            const Part* part = score->partById(track.id.partId);
            const AudioInputParams staff = staffSound(part);
            json += std::string(", \"chords\": {\"same\": ") + (isSameAsStaff(mixerTrackInput(track.id)) ? "true" : "false")
                    + ", \"staff\": " + (staff.isValid() ? mixerSoundJson(staff) : "null")
                    + ", \"guitar\": " + (part->instrument()->hasStrings() ? "true" : "false") + "}";
        }
        json += "}";
    }
    for (aux_channel_idx_t idx = 0; idx < AUX_CHANNEL_NUM; ++idx) {
        //! PlaybackController::resolveAuxTrackTitle: the name of its one effect ("Reverb" for Muse Reverb), for the sends
        const AudioOutputParams out = mixerAuxOutput(idx);
        std::string effect;
        if (out.fxChain.size() == 1) {
            effect = out.fxChain.cbegin()->second.resourceMeta.id;
        }
        json += ", {\"id\": \"aux:" + std::to_string(idx) + "\", \"kind\": \"aux\", \"index\": " + std::to_string(idx)
                + ", \"effect\": " + jsonString(effect) + ", " + mixerParamsJson(out) + "}";
    }
    json += ", {\"id\": \"master\", \"kind\": \"master\", " + mixerParamsJson(audioSettings().masterAudioOutputParams()) + "}";
    //! playback()->availableOutputResources(), which OutputResourceItem's menu lists by vendor
    json += "], \"effects\": [";
    first = true;
    for (const AudioResourceMeta& meta : availableFxResources()) {
        json += std::string(first ? "" : ", ") + "[" + jsonString(meta.id) + ", " + jsonString(meta.vendor) + "]";
        first = false;
    }
    return json + "]}";
}

//! MixerChannelItem::setSolo and setMuted (each change of the pair goes out as it is made), then
//! PlaybackController::setTrackSoloMuteState: the metronome's mute switches the metronome (toggleMetronome) when it
//! asks for what the metronome is not; another track's goes to the score's (NotationSoloMuteState), and the tracks
//! in the audio engine get it (updateSoloMuteStates).
static void mixerSoloMute(MasterScore* score, const PlaybackModel& model, const InstrumentTrackIdSet& all,
                          const InstrumentTrackId& id, bool isSolo, bool value)
{
    const AudioOutputParams shown = mixerTrackOutput(score, model, all, id);
    leve::LeveAudioSettings::SoloMuteState state { shown.muted, shown.solo };

    auto setTrackSoloMuteState = [&](const leve::LeveAudioSettings::SoloMuteState& s) {
        if (id == model.metronomeTrackId()) {
            if (s.mute != s_settings.metronome) {
                return;
            }
            settingsCommand(score, "metronome", 0);
            return;
        }
        audioSettings().setTrackSoloMuteState(id, s);
    };

    if (isSolo) {
        if (state.solo == value) {
            return;
        }
        state.solo = value;
        setTrackSoloMuteState(state);
        if (value && state.mute) {
            state.mute = false;
            setTrackSoloMuteState(state);
        }
    } else {
        if (state.mute == value) {
            return;
        }
        state.mute = value;
        setTrackSoloMuteState(state);
        if (value && state.solo) {
            state.solo = false;
            setTrackSoloMuteState(state);
        }
    }
    if (s_playback && s_playback->hasScore(score)) {
        s_playback->mixerSoloMuteChanged();
    }
}

//! The rest of a channel's parameters: MixerChannelItem::setVolumeLevel, setBalance (the knob's -100 to 100 over 100),
//! and AuxSendItem's isActive and audioSignalPercentage (the percentage over 100), each sent whole as the item's
//! output parameters; PlaybackController keeps what the audio engine applied as the score's (ProjectAudioSettings).
static void mixerOutput(AudioOutputParams& out, const std::string& field, double value)
{
    if (field == "volume") {
        out.volume = static_cast<float>(value);
    } else if (field == "balance") {
        out.balance = static_cast<float>(std::round(value * 100.0) / 100.0);
    } else if (field.rfind("send", 0) == 0 && field.size() >= 5) {
        //! "send<index>" (0 to 1) and "send<index>-on" (1 or 0)
        const size_t index = static_cast<size_t>(field[4] - '0');
        if (index < out.auxSends.size()) {
            if (field.find("-on") != std::string::npos) {
                out.auxSends[index].active = value != 0.0;
            } else {
                out.auxSends[index].signalAmount = static_cast<float>(std::round(value * 100.0) / 100.0);
            }
        }
    }
}

//! The score's track a mixer channel id ("track:<part>:<instrument>") names, with all the score's tracks
static bool mixerTrackOf(const MasterScore* score, const std::string& channel, InstrumentTrackIdSet* all, InstrumentTrackId* id)
{
    if (channel.rfind("track:", 0) != 0) {
        return false;
    }
    const size_t colon = channel.find(':', 6);
    if (colon == std::string::npos) {
        return false;
    }
    *id = InstrumentTrackId { ID(static_cast<uint64_t>(std::strtoull(channel.substr(6, colon - 6).c_str(), nullptr, 10))),
                              String::fromStdString(channel.substr(colon + 1)) };
    const std::vector<MixerTrack> tracks = scoreTrackIds(score, all);
    return std::any_of(tracks.begin(), tracks.end(), [id](const MixerTrack& t) { return t.id == *id; });
}

//! NotationPlayback::hasSoundFlags, for one track: PlaybackModel::hasSoundFlags asks the track's PlaybackContext,
//! which the model makes from the track's part (PlaybackModel::updateContext). Made here for the part alone, so the
//! question needs no playback model (no sound).
static bool trackHasSoundFlags(const MasterScore* score, const InstrumentTrackId& id)
{
    PlaybackContext ctx;
    ctx.update(id.partId, score, s_settings.playRepeats);
    return ctx.hasSoundFlags();
}

//! NotationPlayback::collectStaffText, with sound flags
static std::vector<StaffText*> staffTextWithSoundFlags(const MasterScore* score, const InstrumentTrackIdSet& trackIdSet)
{
    std::vector<StaffText*> result;
    const Measure* fm = score->firstMeasure();
    if (trackIdSet.empty() || !fm) {
        return result;
    }
    for (const Segment* seg = fm->first(SegmentType::ChordRest); seg; seg = seg->next1(SegmentType::ChordRest)) {
        for (EngravingItem* annotation : seg->annotations()) {
            if (!annotation || !annotation->isStaffText()) {
                continue;
            }
            StaffText* staffText = toStaffText(annotation);
            if (!staffText->hasSoundFlag()) {
                continue;
            }
            if (muse::contains(trackIdSet, makeInstrumentTrackId(annotation))) {
                result.push_back(staffText);
            }
        }
    }
    return result;
}

//! NotationPlayback::removeSoundFlags: the sound flags of the tracks' staff text go (and of the staff text linked to
//! it, in the parts), with no undo; the staff text stays
static void removeSoundFlags(MasterScore* score, const InstrumentTrackIdSet& trackIdSet)
{
    std::vector<StaffText*> staffTextList = staffTextWithSoundFlags(score, trackIdSet);
    if (staffTextList.empty()) {
        return;
    }

    for (StaffText* staffText : staffTextList) {
        if (!staffText->hasSoundFlag()) {
            continue;
        }

        staffText->remove(staffText->soundFlag());

        const LinkedObjects* links = staffText->links();
        if (!links) {
            continue;
        }

        for (EngravingObject* obj : *links) {
            if (obj && obj->isStaffText() && obj != staffText) {
                StaffText* linkedStaffText = toStaffText(obj);
                if (!linkedStaffText->hasSoundFlag()) {
                    continue;
                }

                linkedStaffText->remove(linkedStaffText->soundFlag());
            }
        }
    }

    score->update();

    if (s_playback && s_playback->hasScore(score)) {
        s_playback->soundFlagsRemoved();
    }
}

bool leve::playbackMixerSoundFlags(MasterScore* score, const std::string& channel)
{
    InstrumentTrackIdSet all;
    InstrumentTrackId id;
    if (!score || !mixerTrackOf(score, channel, &all, &id)) {
        return false;
    }
    return trackHasSoundFlags(score, id);
}

bool leve::playbackMixerSound(MasterScore* score, const std::string& channel, const std::string& font, int bank, int program,
                              const std::string& presetName)
{
    InstrumentTrackIdSet all;
    InstrumentTrackId id;
    if (!score || !mixerTrackOf(score, channel, &all, &id)) {
        return false;
    }

    //! InputResourceItem::handleMenuItem: the same sound again changes nothing
    const AudioInputParams before = mixerTrackInput(id);
    AudioInputParams in;
    if (font.empty()) {
        //! Item L55: chord symbols with the sound of their staff
        if (!PlaybackModel(nullptr).isChordSymbolsTrack(id)) {
            return false;
        }
        in = sameAsStaffSound(score->partById(id.partId));
    } else {
        in.resourceMeta = soundFontResourceMeta(font, bank, program, presetName);
    }
    if (before.resourceMeta == in.resourceMeta) {
        return true;
    }

    //! InputResourceItem::setParamsRecourceMeta (the configuration goes), then MixerChannelItem's inputParamsChanged: a
    //! sound of another kind (a Muse Sounds or VST one saved by the desktop) gives the aux sends their default
    //! amounts for the new kind (PlaybackConfiguration::defaultAuxSendValue)
    PlaybackModel model(nullptr);
    s_writeAudioSettings = true;
    //! PlaybackController::onAudioResourceChanged, when the audio engine has applied the sound: another resource
    //! takes the track's sound flags away (the page asked first, MixerChannelItem::askAboutChangingSound)
    if (before.resourceMeta.type != in.resourceMeta.type || before.resourceMeta.id != in.resourceMeta.id) {
        removeSoundFlags(score, { id });
    }
    audioSettings().setTrackInputParams(id, in);
    if (before.type() != in.type()) {
        AudioOutputParams out = trackParamsToAdd(model, audioSettings(), id).out;
        for (aux_channel_idx_t idx = 0; idx < out.auxSends.size(); ++idx) {
            out.auxSends[idx].signalAmount = defaultAuxSendValue(idx, in.type());
        }
        audioSettings().setTrackOutputParams(id, out);
    }

    if (s_playback && s_playback->hasScore(score)) {
        s_playback->mixerSoundChanged(id);
        if (before.type() != in.type()) {
            s_playback->mixerTrackChanged(id);
        }
    }
    //! Item L55: the chord symbols that play this track's sound have it too (the page brought it for this track)
    for (const InstrumentTrackId& follower : followStaffSounds(score)) {
        if (s_playback && s_playback->hasScore(score)) {
            s_playback->mixerSoundChanged(follower);
        }
    }
    leve_play_changed();
    return true;
}

bool leve::playbackMixerSet(MasterScore* score, const std::string& channel, const std::string& field, double value)
{
    if (!score) {
        return false;
    }
    LevePlayback* live = s_playback && s_playback->hasScore(score) ? s_playback : nullptr;
    s_writeAudioSettings = true;

    if (channel == "master") {
        AudioOutputParams out = audioSettings().masterAudioOutputParams();
        mixerOutput(out, field, value);
        audioSettings().setMasterAudioOutputParams(out);
        if (live) {
            live->mixerMasterChanged();
        }
        leve_play_changed();
        return true;
    }

    if (channel.rfind("aux:", 0) == 0) {
        const aux_channel_idx_t index = static_cast<aux_channel_idx_t>(std::atoi(channel.c_str() + 4));
        if (index >= AUX_CHANNEL_NUM) {
            return false;
        }
        if (field == "mute") {
            //! MixerPanelModel: an aux channel's mute goes to ProjectAudioSettings::setAuxSoloMuteState, and
            //! PlaybackController::updateAuxMuteStates sends it
            audioSettings().setAuxSoloMuteState(index, { value != 0.0, false });
        } else if (field != "solo") {
            AudioOutputParams out = mixerAuxOutput(index);
            mixerOutput(out, field, value);
            audioSettings().setAuxOutputParams(index, out);
        }
        audioSettings().setAuxOutputParams(index, mixerAuxOutput(index));
        if (live) {
            live->mixerAuxChanged(index);
        }
        leve_play_changed();
        return true;
    }

    PlaybackModel model(nullptr);
    InstrumentTrackIdSet all;
    InstrumentTrackId id;
    if (!mixerTrackOf(score, channel, &all, &id)) {
        return false;
    }

    if (field == "mute" || field == "solo") {
        mixerSoloMute(score, model, all, id, field == "solo", value != 0.0);
        leve_play_changed();
        return true;
    }

    //! The parameters kept are the ones the track is added with (the audio engine applies them as they are sent)
    AudioOutputParams out = trackParamsToAdd(model, audioSettings(), id).out;
    mixerOutput(out, field, value);
    audioSettings().setTrackOutputParams(id, out);
    if (live) {
        live->mixerTrackChanged(id);
    }
    leve_play_changed();
    return true;
}

bool leve::playbackPartChanged(MasterScore* score, const Score* shown, const Part* part, bool muteHidden)
{
    if (!score || !shown || !part) {
        return false;
    }
    LevePlayback* live = s_playback && s_playback->hasScore(score) ? s_playback : nullptr;
    //! if (!m_notation->hasVisibleParts()) pause();
    if (live && !hasVisibleParts(shown)) {
        live->pause();
    }
    if (!muteHidden) {
        return false;
    }
    //! The notation shown's mute and solo (audioSettings follows setCurrentNotation): mute = !part->show()
    PlaybackModel model(nullptr);
    std::vector<InstrumentTrackId> tracks;
    for (const InstrumentTrackId& trackId : part->instrumentTrackIdList()) {
        tracks.push_back(trackId);
    }
    if (part->hasChordSymbol()) {
        tracks.push_back(model.chordSymbolsTrackId(part->id()));
    }
    for (const InstrumentTrackId& trackId : tracks) {
        leve::LeveAudioSettings::SoloMuteState state = audioSettings().trackSoloMuteState(trackId);
        state.mute = !part->show();
        audioSettings().setTrackSoloMuteState(trackId, state);
    }
    s_writeAudioSettings = true;
    if (live) {
        live->mixerSoloMuteChanged();
    }
    leve_play_changed();
    return true;
}

//! OutputResourceItem::handleMenuItem, updateCurrentFxParams and setIsActive, then MixerChannelItem: the channel's
//! chain is its items' (each slot shown, `slots`, a blank one included), sent whole; the audio engine keeps only the
//! effects it can make (MixerChannel::applyOutputParams), and that is what PlaybackController saves.
static bool mixerFx(AudioOutputParams& out, const std::string& slots, int order, const std::string& effect, int active)
{
    AudioFxChain chain = out.fxChain;
    for (size_t at = 0; at < slots.size();) {
        const size_t comma = std::min(slots.find(',', at), slots.size());
        const AudioFxChainOrder slot = static_cast<AudioFxChainOrder>(std::atoi(slots.substr(at, comma - at).c_str()));
        if (chain.find(slot) == chain.end()) {
            AudioFxParams blank;
            blank.chainOrder = slot;
            chain.emplace(slot, blank);
        }
        at = comma + 1;
    }

    auto it = chain.find(static_cast<AudioFxChainOrder>(order));
    if (it == chain.end()) {
        return false;
    }
    AudioFxParams& params = it->second;

    if (active >= 0) {
        if (params.active == (active != 0)) {
            return true;
        }
        params.active = active != 0;
    } else {
        AudioResourceMeta meta;
        if (!effect.empty()) {
            const AudioResourceMetaList available = availableFxResources();
            auto found = std::find_if(available.begin(), available.end(), [&](const AudioResourceMeta& m) { return m.id == effect; });
            if (found == available.end()) {
                return false;
            }
            meta = *found;
        }
        if (params.resourceMeta == meta) {
            return true;
        }
        params.categories = audioFxCategoriesFromString(meta.attributeVal(CATEGORIES_ATTRIBUTE));
        params.resourceMeta = meta;
        params.configuration.clear();
        params.active = meta.isValid();
    }

    const AudioResourceMetaList available = availableFxResources();
    for (auto fx = chain.begin(); fx != chain.end();) {
        const bool known = std::any_of(available.begin(), available.end(), [&](const AudioResourceMeta& m) { return m == fx->second.resourceMeta; });
        fx = known ? std::next(fx) : chain.erase(fx);
    }
    out.fxChain = std::move(chain);
    return true;
}

bool leve::playbackMixerFx(MasterScore* score, const std::string& channel, const std::string& slots, int order,
                           const std::string& effect, int active)
{
    if (!score) {
        return false;
    }
    LevePlayback* live = s_playback && s_playback->hasScore(score) ? s_playback : nullptr;

    if (channel == "master") {
        AudioOutputParams out = audioSettings().masterAudioOutputParams();
        if (!mixerFx(out, slots, order, effect, active)) {
            return false;
        }
        s_writeAudioSettings = true;
        audioSettings().setMasterAudioOutputParams(out);
        if (live) {
            live->mixerMasterChanged();
        }
        leve_play_changed();
        return true;
    }

    if (channel.rfind("aux:", 0) == 0) {
        const aux_channel_idx_t index = static_cast<aux_channel_idx_t>(std::atoi(channel.c_str() + 4));
        if (index >= AUX_CHANNEL_NUM) {
            return false;
        }
        AudioOutputParams out = mixerAuxOutput(index);
        if (!mixerFx(out, slots, order, effect, active)) {
            return false;
        }
        s_writeAudioSettings = true;
        audioSettings().setAuxOutputParams(index, out);
        if (live) {
            live->mixerAuxChanged(index);
        }
        leve_play_changed();
        return true;
    }

    PlaybackModel model(nullptr);
    InstrumentTrackIdSet all;
    InstrumentTrackId id;
    if (!mixerTrackOf(score, channel, &all, &id)) {
        return false;
    }
    AudioOutputParams out = trackParamsToAdd(model, audioSettings(), id).out;
    if (!mixerFx(out, slots, order, effect, active)) {
        return false;
    }
    s_writeAudioSettings = true;
    audioSettings().setTrackOutputParams(id, out);
    if (live) {
        live->mixerTrackChanged(id);
    }
    leve_play_changed();
    return true;
}

ByteArray leve::playbackAudioSettingsToWrite()
{
    //! Since item L5l10 every score has its tracks here from its opening (playbackSyncTracks), as in the desktop; only
    //! a score with no track at all has none.
    if (!s_writeAudioSettings && !audioSettings().hasAnyAudioSettings()) {
        return ByteArray();
    }
    return audioSettings().write();
}

void leve::playbackRestoreAudioSettings(const ByteArray& json)
{
    if (json.empty()) {
        return;
    }
    std::shared_ptr<LeveAudioSettings> before = s_audioSettings;
    s_audioSettings = std::make_shared<LeveAudioSettings>();
    s_audioSettings->read(json);
    s_audioSettings->keepReadOrder();
    //! The parts' own mute and solo are not in the score's file: they stay
    if (before) {
        s_audioSettings->takePartsFrom(*before);
    }
    s_writeAudioSettings = true;
}

leve::LeveAudioSettings& leve::playbackAudioSettings()
{
    return audioSettings();
}

//! The tracks the desktop's audio engine would have now (PlaybackController's m_instrumentTrackIdMap, item L5l10)
static std::set<InstrumentTrackId> s_engineTracks;

//! What the audio engine applies of the sound a track is added with (EventAudioSource::applyInputParams): that sound
//! when a synthesizer resolves it (SynthResolver::resolveSynth; the web's audio engine has only FluidSynth, with the
//! MS Basic SoundFont: FluidResolver::refresh lists the font, as "Choose automatically", and each of its presets, as
//! "MS Basic\<bank>\<program>"), and else its default sound (resolveDefaultSynth: MS Basic chosen automatically,
//! AudioEngineConfiguration's DEFAULT_AUDIO_RESOURCE_META), as for a Muse Sounds or VST sound (item L5q).
static AudioInputParams appliedInputParams(const AudioInputParams& in)
{
    if (in.isValid() && in.type() == AudioSourceType::Fluid
        && (in.resourceMeta.id == DEFAULT_SOUND_FONT_NAME || in.resourceMeta.id.rfind(DEFAULT_SOUND_FONT_NAME + "\\", 0) == 0)) {
        return in;
    }
    AudioInputParams result;
    result.resourceMeta = soundFontResourceMeta(DEFAULT_SOUND_FONT_NAME, -1, -1, "");
    return result;
}

bool leve::playbackSyncTracks(const MasterScore* score, const std::vector<std::pair<const void*, const Score*> >& parts,
                              bool opening)
{
    if (opening) {
        s_engineTracks.clear();
    }
    if (!score) {
        return false;
    }
    leve::LeveAudioSettings& settings = audioSettings();
    PlaybackModel model(nullptr);
    InstrumentTrackIdSet all;
    const std::vector<MixerTrack> tracks = scoreTrackIds(score, &all);
    auto inScore = [&tracks](const InstrumentTrackId& id) {
        return std::any_of(tracks.begin(), tracks.end(), [&id](const MixerTrack& t) { return t.id == id; });
    };

    //! PlaybackModel::clearExpiredTracks, then PlaybackController::removeTrack
    for (auto it = s_engineTracks.begin(); it != s_engineTracks.end();) {
        if (inScore(*it)) {
            ++it;
            continue;
        }
        settings.removeTrack(*it);
        it = s_engineTracks.erase(it);
    }

    //! setupSequenceTracks: projectHadNoAudioSettings, read before any track is added
    const bool projectHadNoAudioSettings = opening && !settings.hasAnyAudioSettings();
    //! ProjectAudioSettings's settingsChanged, which each setter sends only for what it changes
    bool changed = false;

    //! PlaybackController::addTrack, for each track the model has that the audio engine has not (PlaybackModel::load,
    //! notifyAboutChanges), and doAddTrack's onResolve
    for (const MixerTrack& track : tracks) {
        const InstrumentTrackId& id = track.id;
        if (muse::contains(s_engineTracks, id)) {
            continue;
        }
        s_engineTracks.insert(id);

        AudioParams params = trackParamsToAdd(model, settings, id);
        params.in = appliedInputParams(params.in);

        const bool trackNewlyAdded = projectHadNoAudioSettings || !settings.trackHasExistingOutputParams(id);
        //! ProjectAudioSettings::setTrackInputParams and setTrackOutputParams (only these fields count as a change)
        if (!settings.trackHasInputParams(id) || !(settings.trackInputParams(id) == params.in)) {
            changed = true;
            //! doAddTrack: notifySettingsChanged is !projectHadNoAudioSettings (the order it is written in, item L10u)
            settings.setTrackInputParams(id, params.in, projectHadNoAudioSettings);
        }
        const AudioOutputParams& before = settings.trackOutputParams(id);
        if (!settings.trackHasExistingOutputParams(id) || !muse::RealIsEqual(before.volume, params.out.volume)
            || !muse::RealIsEqual(before.balance, params.out.balance) || before.fxChain != params.out.fxChain
            || before.auxSends != params.out.auxSends) {
            changed = true;
        }
        settings.setTrackOutputParams(id, params.out);

        //! onTrackNewlyAdded: in each part notation but the one shown, a track it has no mute and solo for is muted
        //! when the part has not the track's instrument, or hides it
        if (trackNewlyAdded) {
            for (const auto& [key, partScore] : parts) {
                if (!partScore || key == settings.currentNotation() || settings.partTrackSoloMuteStateExists(key, id)) {
                    continue;
                }
                const Part* part = partScore->partById(id.partId);
                settings.setPartTrackSoloMuteState(key, id, { !part || !part->show(), /*solo*/ false });
            }
        }
    }

    //! Item L55: another instrument on the staff (or the one before, with Undo) is another sound for the chord symbols that
    //! play its own; the audio engine gets it once the page has brought it
    for (const InstrumentTrackId& follower : followStaffSounds(score)) {
        changed = true;
        if (!opening) {
            s_writeAudioSettings = true;
            if (s_playback && s_playback->hasScore(score)) {
                s_playback->soundWaits(follower);
            }
        }
    }

    //! PlaybackController::addAuxTrack (ProjectAudioSettings::setAuxOutputParams)
    if (opening) {
        for (aux_channel_idx_t idx = 0; idx < AUX_CHANNEL_NUM; ++idx) {
            const AudioOutputParams out = auxParamsToAdd(settings, idx);
            if (!settings.containsAuxOutputParams(idx) || !(settings.auxOutputParams(idx) == out)) {
                changed = true;
                settings.setAuxOutputParams(idx, out);
            }
        }
    }

    return opening && changed && !projectHadNoAudioSettings;
}

void leve::playbackSetNotation(const void* part, const Score* view)
{
    s_viewScore = view;
    if (s_playback) {
        s_playback->setNotation(part);
    } else {
        audioSettings().setCurrentNotation(part);
    }
}

struct leve::PlaybackKept {
    std::shared_ptr<LeveAudioSettings> audioSettings;
    bool writeAudioSettings = false;
    const MasterScore* loopScore = nullptr;
    bool loopEnabled = false;
    const Score* viewScore = nullptr;
    std::set<InstrumentTrackId> engineTracks;
};

std::shared_ptr<leve::PlaybackKept> leve::playbackKeep()
{
    auto kept = std::make_shared<PlaybackKept>();
    //! (playbackScoreClosing forgets the loop and the part shown; the mixer stays the score's while its sequence goes)
    kept->loopScore = s_loop.score;
    kept->loopEnabled = s_loop.enabled;
    kept->viewScore = s_viewScore;
    playbackScoreClosing();
    kept->audioSettings = std::move(s_audioSettings);
    s_audioSettings = nullptr;
    kept->writeAudioSettings = s_writeAudioSettings;
    s_writeAudioSettings = false;
    kept->engineTracks = std::move(s_engineTracks);
    s_engineTracks.clear();
    return kept;
}

void leve::playbackPutBack(const std::shared_ptr<PlaybackKept>& kept)
{
    if (!kept) {
        return;
    }
    s_audioSettings = kept->audioSettings;
    s_writeAudioSettings = kept->writeAudioSettings;
    s_loop.score = kept->loopScore;
    s_loop.enabled = kept->loopEnabled;
    s_viewScore = kept->viewScore;
    s_engineTracks = kept->engineTracks;
}

void leve::playbackMeters(bool on)
{
    s_metersOn = on;
    if (s_playback) {
        s_playback->updateMeters();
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

//! A track's events as the tools compare them: "notes", per note its start and length in microseconds, nominal and
//! after the articulations, the MIDI pitch, the dynamic level and the tick it starts at, in the order of the events;
//! "other", the other events (text articulations, sound presets, syllables, controllers: [timestamp, kind]); and
//! "dynamics", [layer, timestamp, level] (item L9j)
static std::string eventsJson(MasterScore* score, const mpe::PlaybackEventsMap& events, const mpe::DynamicLevelLayers& dynamics)
{
    std::string notes;
    std::string other;
    for (const auto& pair : events) {
        for (const mpe::PlaybackEvent& event : pair.second) {
            if (!std::holds_alternative<mpe::NoteEvent>(event)) {
                other += std::string(other.empty() ? "" : ", ") + "[" + std::to_string(pair.first) + ", "
                         + std::to_string(event.index()) + "]";
                continue;
            }
            const mpe::NoteEvent& note = std::get<mpe::NoteEvent>(event);
            const mpe::ArrangementContext& a = note.arrangementCtx();
            const int midiPitch = note.pitchCtx().nominalPitchLevel / mpe::PITCH_LEVEL_STEP + mpe::ZERO_PITCH_LEVEL_MIDI_EQUIVALENT;
            score->setExpandRepeats(s_settings.playRepeats);
            const int utick = score->utime2utick(a.nominalTimestamp / 1000000.0);
            notes += std::string(notes.empty() ? "" : ", ") + "[" + std::to_string(a.nominalTimestamp) + ", "
                     + std::to_string(a.nominalDuration) + ", " + std::to_string(a.actualTimestamp) + ", "
                     + std::to_string(a.actualDuration) + ", " + std::to_string(midiPitch) + ", "
                     + std::to_string(note.expressionCtx().nominalDynamicLevel) + ", " + std::to_string(utick) + "]";
        }
    }
    std::string levels;
    for (const auto& [layer, map] : dynamics) {
        for (const auto& [at, level] : map) {
            levels += std::string(levels.empty() ? "" : ", ") + "[" + std::to_string(layer) + ", " + std::to_string(at) + ", "
                      + std::to_string(level) + "]";
        }
    }
    return "\"notes\": [" + notes + "], \"other\": [" + other + "], \"dynamics\": [" + levels + "]";
}

//! Item L9j, for tools/leve/check-playback.mjs: what the live path sends the audio engine while the score is edited,
//! without one (PlaybackProbe). `step`: "start", the model of the open score made as the first "play" makes it (the
//! playback settings as they are), its tracks added; "play", as the "play" that starts it (togglePlay's
//! sendEventsForChangedTracks, then onPlaybackStatusChanged while it runs: each change is sent at once); "stop", as it
//! stops (the changes wait for the next "play"); "dump", what each track has, as playbackDump gives the tracks ({"tracks":
//! [{"part", "instrument", "sent": main stream sendings, "notes", "other", "dynamics"}], "total"}). The probe goes when
//! the score closes. Returns "" for a step it cannot do. Item L9r8: "input" and "metronome <tick>", what the note input
//! by duration and the real-time advance send to the off streams (playbackPlayInputNotes, playbackPlayMetronome), and
//! in "dump" each track's off stream: "offSent" sendings, "offFlush" whether the last flushed, "off" its events.
std::string leve::playbackProbe(MasterScore* score, const std::string& step)
{
    if (!score) {
        return std::string();
    }
    if (step == "start") {
        registerProfiles();
        s_probe = std::make_unique<PlaybackProbe>();
        PlaybackProbe* probe = s_probe.get();
        probe->score = score;
        probe->model = std::make_unique<PlaybackModel>(nullptr);
        setupModel(*probe->model);
        probe->model->load(score);
        for (const InstrumentTrackId& trackId : probe->model->existingTrackIdSet()) {
            probe->add(trackId);
        }
        //! (LevePlayback::setupSequenceTracks: the tracks of an instrument added or removed later)
        probe->model->trackAdded().onReceive(probe, [probe](const InstrumentTrackId& trackId) {
            probe->add(trackId);
        });
        probe->model->trackRemoved().onReceive(probe, [probe](const InstrumentTrackId& trackId) {
            probe->tracks.erase(trackId);
        });
        return "{}";
    }
    if (!s_probe || s_probe->score != score) {
        return std::string();
    }
    if (step == "play") {
        s_probe->model->sendEventsForChangedTracks();
        s_probe->setPlaying(true);
        return "{}";
    }
    if (step == "stop") {
        s_probe->setPlaying(false);
        return "{}";
    }
    //! Item L9r8: "input", the input state's notes heard (playbackPlayInputNotes, on the score's own input state);
    //! "metronome <tick>", the metronome's click (playbackPlayMetronome)
    if (step == "input") {
        triggerInputNotes(*s_probe->model, score);
        async::processMessages();
        return "{}";
    }
    if (step.rfind("metronome ", 0) == 0) {
        s_probe->model->triggerMetronome(std::atoi(step.c_str() + 10));
        async::processMessages();
        return "{}";
    }
    //! Item L9r13: "element chord", "element note" and "element harmony", the score's first chord, note or chord symbol
    //! heard as a selected element is (playbackPlayElement: triggerForEditing)
    if (step.rfind("element ", 0) == 0) {
        const std::string kind = step.substr(8);
        const EngravingItem* found = nullptr;
        for (Segment* seg = score->firstSegment(SegmentType::ChordRest); seg && !found; seg = seg->next1(SegmentType::ChordRest)) {
            if (kind == "harmony") {
                for (EngravingItem* annotation : seg->annotations()) {
                    if (annotation->isHarmony()) {
                        found = annotation;
                        break;
                    }
                }
                continue;
            }
            for (EngravingItem* e : seg->elist()) {
                if (e && e->isChord()) {
                    found = kind == "note" ? static_cast<EngravingItem*>(toChord(e)->upNote()) : e;
                    break;
                }
            }
        }
        if (!found) {
            return std::string();
        }
        triggerForEditing(*s_probe->model, { found });
        async::processMessages();
        return "{}";
    }
    if (step != "dump") {
        return std::string();
    }
    std::string json = "{\"tracks\": [";
    bool first = true;
    for (const auto& [trackId, track] : s_probe->tracks) {
        json += std::string(first ? "" : ", ") + "{\"part\": \"" + std::to_string(trackId.partId.toUint64()) + "\", \"instrument\": \""
                + trackId.instrumentId.toStdString() + "\", \"sent\": " + std::to_string(track.sent) + ", "
                + eventsJson(score, track.events, track.dynamics) + ", \"offSent\": " + std::to_string(track.offSent)
                + ", \"offFlush\": " + (track.offFlush ? "true" : "false") + ", \"off\": {"
                + eventsJson(score, track.offEvents, track.offDynamics) + "}}";
        first = false;
    }
    return json + "], \"total\": " + std::to_string(score->utick2utime(score->repeatList(s_settings.playRepeats).ticks()) + PLAYBACK_TAIL_SECS)
           + "}";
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
    for (auto& [trackId, out] : soloMuteOutputParams(model, settings, added, model.existingTrackIdSet(), selectionScore(score))) {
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
        json += ", " + eventsJson(score, data.originEvents, data.dynamics) + "}";
    }
    json += "], \"total\": "
            + std::to_string(score->utick2utime(score->repeatList(s_settings.playRepeats).ticks()) + PLAYBACK_TAIL_SECS);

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
        json += "{\"id\": " + jsonString("track:" + trackId.partId.toStdString() + ":" + trackId.instrumentId.toStdString())
                + ", \"sound\": " + jsonString(in.isValid() && in.type() == AudioSourceType::Fluid ? in.resourceMeta.id : "")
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

//! File > Export > MP4 video (item L6g): VideoWriter's prepareScore and restoreScore, and what its frames show
//! (generateScoreFrames). The page draws the frames and the encoder (tools/leve/video) makes the video.
namespace {
//! VideoWriter::ScoreRestoreData
struct VideoRestore {
    Score* score = nullptr;
    MStyle style;
    LayoutMode layoutMode = LayoutMode::PAGE;
    bool showFrames = false;
    bool showInstrumentNames = false;
    bool showInvisible = false;
    bool showPageborders = false;
    bool showUnprintable = false;
    bool showVBox = false;
};
std::optional<VideoRestore> s_videoRestore;

std::string videoText(const String& text)
{
    std::string out = "\"";
    for (const char c : text.toStdString()) {
        if (c == '"' || c == '\\') {
            out += '\\';
            out += c;
        } else if (static_cast<unsigned char>(c) < 0x20) {
            char escaped[8];
            std::snprintf(escaped, sizeof(escaped), "\\u%04x", c);
            out += escaped;
        } else {
            out += c;
        }
    }
    return out + "\"";
}

std::string videoNumber(double value)
{
    char text[32];
    std::snprintf(text, sizeof(text), "%.17g", value);
    return text;
}
}

std::string leve::videoBegin(Score* score, bool flexible, int width, int height, int fps, double leadingSec,
                             double trailingSec)
{
    if (!score || s_videoRestore) {
        return std::string();
    }

    //! VideoWriter::makeConfig: the canvas resolution starts at Config's 300 dpi
    double canvasDpi = 300.0;
    PointF moveToCenter;

    //! VideoWriter::prepareScore
    VideoRestore result;
    result.score = score;
    result.style = score->style();
    result.layoutMode = score->layoutMode();
    result.showFrames = score->showFrames();
    result.showInstrumentNames = score->showInstrumentNames();
    result.showInvisible = score->isShowInvisible();
    result.showPageborders = score->showPageborders();
    result.showUnprintable = score->showUnprintable();
    result.showVBox = score->layoutOptions().isShowVBox;
    s_videoRestore = result;

    score->setLayoutMode(LayoutMode::PAGE);

    score->setShowFrames(false);
    score->setShowInvisible(false);
    score->setShowPageborders(false);
    score->setShowUnprintable(false);

    if (flexible) {
        score->setShowInstrumentNames(false);
        score->setShowVBox(false);
    }

    score->doLayout();

    if (score->pages().empty()) {
        videoEnd();
        return std::string();
    }

    const Page* page = score->pages().front();

    if (!flexible) {
        double scaleX = width / page->width();
        double scaleY = height / page->height();
        double scale = std::min(scaleX, scaleY);
        canvasDpi = scale * DPI;
        moveToCenter = PointF(0.5 * (width / scale - page->width()), 0.5 * (height / scale - page->height()));
    } else {
        if (score->staves().size() > 3) {
            //! NOTE: Calculate the dpi to display all page elements
            double originalPageHeight = page->height() - score->style().styleD(Sid::pageOddTopMargin)
                                        - score->style().styleD(Sid::pageOddBottomMargin);
            double margin = 100.0;
            double ttboxHeight = originalPageHeight + margin * 2;
            double scale = height / ttboxHeight;
            canvasDpi = scale * DPI;
        }

        score->style().set(Sid::pageHeight, height / canvasDpi);
        score->style().set(Sid::pageWidth, width / canvasDpi);
        score->style().set(Sid::pagePrintableWidth, score->style().styleD(Sid::pageWidth)
                           - score->style().styleD(Sid::pageOddLeftMargin)
                           - score->style().styleD(Sid::pageEvenLeftMargin));

        score->style().set(Sid::pageEvenTopMargin, 0.0);
        score->style().set(Sid::pageEvenBottomMargin, 0.0);
        score->style().set(Sid::pageOddTopMargin, 0.0);
        score->style().set(Sid::pageOddBottomMargin, 0.0);
        score->style().set(Sid::pageTwosided, false);
        score->style().set(Sid::showHeader, false);
        score->style().set(Sid::showFooter, false);

        score->style().set(Sid::minSystemDistance, Spatium(10));
        score->style().set(Sid::maxSystemDistance, Spatium(10));
        score->style().set(Sid::staffLowerBorder, Spatium(5));
        score->style().set(Sid::staffUpperBorder, Spatium(7));

        score->setLayoutAll();
        score->doLayout();
    }

    //! notationTitle: the score's title text, else the master's, else its workTitle
    String title;
    if (const Text* text = score->getText(TextStyleType::TITLE)) {
        title = text->plainText();
    }
    if (title.isEmpty()) {
        if (const Text* text = score->masterScore()->getText(TextStyleType::TITLE)) {
            title = text->plainText();
        }
    }
    if (title.isEmpty()) {
        title = score->masterScore()->metaTag(u"workTitle");
    }

    //! doGenerate: the duration (NotationPlayback::totalPlayTime) and the frame counts
    score->masterScore()->setExpandRepeats(s_settings.playRepeats);
    const float totalPlayTimeSec = static_cast<float>(score->utick2utime(score->repeatList(s_settings.playRepeats).ticks())
                                                      + PLAYBACK_TAIL_SECS);
    const int leadingFrameCount = static_cast<int>(leadingSec * fps);
    const int scoreFrameCount = static_cast<int>(totalPlayTimeSec * fps);
    const int trailingFrameCount = static_cast<int>(trailingSec * fps);

    //! generateScoreFrames: each frame's page (the one whose ticks hold the playback position) and the playback
    //! cursor on it, inside the page. A page without measures gives no frame; past the last page the frames end.
    const std::vector<Page*>& pages = score->pages();
    std::string frames;
    int frameCount = 0;
    for (int f = 0; f < scoreFrameCount; f++) {
        float currentTimeSec = static_cast<float>(f) / fps;
        if (currentTimeSec > totalPlayTimeSec) {
            currentTimeSec = totalPlayTimeSec;
        }

        //! NotationPlayback::secToTick
        const int utick = score->utime2utick(currentTimeSec);
        const int tick = score->repeatList(s_settings.playRepeats).utick2tick(utick);

        const Page* framePage = nullptr;
        for (const Page* p : pages) {
            if (tick < p->endTick().ticks()) {
                framePage = p;
                break;
            }
        }
        if (!framePage) {
            break;
        }
        if (!framePage->firstMeasure()) {
            continue;
        }

        RectF cursor;
        const Page* cursorPage = nullptr;
        if (LevePlayback::cursorRect(score, tick, cursor, cursorPage)) {
            cursor = cursor.translated(-framePage->pos());
        } else {
            cursor = RectF();
        }
        frames += (frameCount++ ? ",[" : "[") + std::to_string(framePage->pageNumber()) + "," + videoNumber(cursor.x()) + ","
                  + videoNumber(cursor.y()) + "," + videoNumber(cursor.width()) + "," + videoNumber(cursor.height()) + "]";
    }

    const RectF pageRect = pages.front()->ldata()->bbox();
    return "{\"canvasDpi\": " + videoNumber(canvasDpi)
           + ", \"moveToCenter\": [" + videoNumber(moveToCenter.x()) + ", " + videoNumber(moveToCenter.y()) + "]"
           + ", \"page\": [" + videoNumber(pageRect.width()) + ", " + videoNumber(pageRect.height()) + "]"
           + ", \"pages\": " + std::to_string(pages.size())
           + ", \"title\": " + videoText(title)
           + ", \"totalPlayTime\": " + videoNumber(totalPlayTimeSec)
           + ", \"leadingFrames\": " + std::to_string(leadingFrameCount)
           + ", \"scoreFrames\": " + std::to_string(scoreFrameCount)
           + ", \"trailingFrames\": " + std::to_string(trailingFrameCount)
           + ", \"frames\": [" + frames + "]}";
}

void leve::videoEnd()
{
    if (!s_videoRestore) {
        return;
    }
    //! VideoWriter::restoreScore
    const VideoRestore data = *s_videoRestore;
    s_videoRestore.reset();
    Score* score = data.score;

    score->style() = data.style;

    score->setShowFrames(data.showFrames);
    score->setShowInstrumentNames(data.showInstrumentNames);
    score->setShowInvisible(data.showInvisible);
    score->setShowPageborders(data.showPageborders);
    score->setShowUnprintable(data.showUnprintable);
    score->setShowVBox(data.showVBox);

    score->setLayoutMode(data.layoutMode);

    score->setLayoutAll();
    score->update();
}

bool leve::videoOn()
{
    return s_videoRestore.has_value();
}
