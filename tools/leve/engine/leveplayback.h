/*
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * Playback for the light engine: the part of MuseScore that sits between the score and the audio engine.
 *
 * The audio engine is the web prototype's MuseAudio.js (MuseScore's src/framework/audio/engine: sequencer, mixer,
 * FluidSynth), running in the page's AudioWorklet. This side talks to it exactly as the desktop and web apps do:
 * MuseScore's own Playback and Player classes (src/framework/audio/main) over its RPC channel, which the page
 * carries on a MessagePort between this engine's worker and the worklet. The notes come from MuseScore's
 * PlaybackModel (src/engraving/playback).
 *
 * What is written here is what in the desktop app lives in modules that need Qt: PlaybackController
 * (src/playback), NotationPlayback (src/notation) and PlaybackCursor (src/notationscene). Each function names the
 * one it follows. The mixer's saved state (audiosettings.json) is read and written by leveaudiosettings.cpp; the
 * mixer panel's side of MixerPanelModel and MixerChannelItem is here (playbackMixer). What follows the selection
 * (item L5j: the loop from it, playing from it, the mute outside a range) reads the selection the page made
 * (leveselection.cpp).
 */
#pragma once

#include <cstdint>
#include <memory>
#include <string>
#include <utility>
#include <vector>

#include "global/types/bytearray.h"

namespace mu::engraving {
class EngravingItem;
class MasterScore;
class Note;
class Part;
class Score;
struct SettingsCompat;
}

namespace leve {
class LeveAudioSettings;
//! Makes the RPC channel and MuseScore's Playback. The page must have set Module.main_worker_rpcSend before. After
//! playbackRelease, makes them anew for a new audio engine.
void playbackInit();
bool playbackInited();

//! Item L5v: the page lets the audio engine go (nothing plays). The score's sequence and this side of the link go;
//! the score's mixer, speed, loop and playback settings stay, and where the playback stood, from which the next
//! "play" goes on once the page linked a new audio engine (playbackInit, then playbackStart). Meanwhile "stop",
//! "rewind", "seek" and "tempo" move that position, and the state shows it.
void playbackRelease();

//! The audio driver is open, with this output: the audio engine is told to start (StartAudioController).
void playbackStart(double sampleRate, int samplesPerChannel);

//! The mixer of the score just opened: its audiosettings.json (empty when it has none) and, for a file without
//! one, the mute and solo older files kept per channel (NotationProject::doLoad). The tracks get it when they
//! are added to the audio engine, at the first "play".
void playbackSetAudioSettings(const muse::ByteArray& json, const mu::engraving::SettingsCompat* compat);

//! The open score's mixer, with each part's own mute and solo (item L7).
LeveAudioSettings& playbackAudioSettings();

//! Item L5l10: the tracks of the score's mixer as the desktop's audio engine leaves them, which there is always on
//! (PlaybackController: setupSequenceTracks when the score opens, then addTrack and removeTrack each time
//! NotationPlayback's model gains or loses a track: an instrument added, removed, replaced, or back with Undo). Each
//! track the score gains gets the parameters doAddTrack sends, as the audio engine applies them (its sound when the web's
//! audio engine has it, else MS Basic chosen automatically; the aux sends at 0.3), and the parts' mute of a new track
//! (onTrackNewlyAdded: muted in a part that has not its instrument, or hides it); each track it loses goes; and when
//! the score opens (`opening`), the two aux channels as addAuxTrack adds them. `parts` are the part notations
//! (MasterNotation::excerpts: each one's key in playbackAudioSettings, and its score). With `opening`, true when that
//! changed the mixer of a file that had one: the desktop then marks the score not saved (ProjectAudioSettings's
//! settingsChanged), as for a Muse Sounds sound the web has not (item L5q).
bool playbackSyncTracks(const mu::engraving::MasterScore* score,
                        const std::vector<std::pair<const void*, const mu::engraving::Score*> >& parts, bool opening);

//! The notation shown changed (PlaybackController::setNotation, item L7): a part's (its Excerpt as the key of its
//! mute and solo in playbackAudioSettings, and its score) or the score's own (nullptr, nullptr). Its mute and solo
//! are the ones that play and that the mixer shows; the cursor and the loop markers are on its pages.
void playbackSetNotation(const void* part, const mu::engraving::Score* view);

//! File > Export of an audio format (AbstractAudioWriter): the audio engine renders the score offline with its mixer
//! and writes the file at `path` in its own file system, then sends its bytes on its port (PARITY_EXPORTED_AUDIO).
//! `type` is a SoundTrackType (0 MP3, 1 OGG, 2 FLAC, 3 WAV, 4 AAC), `sampleFormat` an AudioSampleFormat (0 none for
//! the lossy formats, 1 16-bit, 2 24-bit, 3 32-bit float), `bitRate` in kbit/s (MP3, AAC; OGG 128), `block` the frames
//! rendered at a time (0: the app's 4096; the tools give the playback's, to compare the two). Returns the
//! export's id, or 0 when it cannot start (the audio engine not linked, another export running, a format that is not
//! valid); when the audio engine has not said yet that it started, the export waits for it. The
//! page hears of it through Module.onExportProgress(current, total, stage) and Module.onExportDone(id, ok, message).
//! `part` is the notation written (item L7b): a part's key in playbackAudioSettings, whose mute and solo play, or
//! nullptr for the score itself.
int playbackExportAudio(mu::engraving::MasterScore* score, const void* part, const std::string& path, int type, int sampleRate, int sampleFormat,
                        int bitRate, int block = 0, double leadingSilenceSec = 0, double trailingSilenceSec = 0);

//! File > Export > MP4 video (item L6g), VideoWriter: the score laid out as the video shows it (prepareScore: page
//! view; "Reflow to fit video resolution" when `flexible`, else "Use page layout"), and what the frames show, as JSON:
//! {"canvasDpi", "moveToCenter": [x, y], "page": [width, height] of the first page, "pages", "title",
//! "totalPlayTime", "leadingFrames", "scoreFrames", "trailingFrames", "frames": [[page, x, y, w, h], ...]}, one item
//! per frame of the score (the playback cursor's rectangle inside the page, empty when it has no place). The
//! score's units are 1/1200 inch. The score stays so (its pages are the video's) until videoEnd. Empty when the
//! score has no pages or a video is already being made. `score` is the notation written: the score itself or one of
//! its parts' (item L7b).
std::string videoBegin(mu::engraving::Score* score, bool flexible, int width, int height, int fps, double leadingSec,
                       double trailingSec);
//! The score as it was before videoBegin (restoreScore).
void videoEnd();
bool videoOn();

//! Cancel in the export's progress: the export ends now (AbstractAudioWriter::abort).
void playbackAbortExport();

//! The engine is about to open another score (or none): the sequence and its tracks go.
void playbackScoreClosing();

//! Item L7e: what the playback holds of a score the engine keeps open while another is shown (main.cpp,
//! leve_score_park): its mixer (audiosettings.json and each part's mute and solo, with the notation shown), whether
//! that is written when it is saved, its loop being on, the part shown and the tracks the desktop's audio engine would
//! have. Nothing of the audio itself.
struct PlaybackKept;
//! The open score's, taken away (none is left): what plays stops and its sequence goes first, as when another score
//! opens (playbackScoreClosing).
std::shared_ptr<PlaybackKept> playbackKeep();
//! Given back, for the same score open again (leve_score_resume).
void playbackPutBack(const std::shared_ptr<PlaybackKept>& kept);

//! The mixer panel (MixerPanelModel), which needs no audio: its channels as JSON, {"channels": [{"id", "kind",
//! "volume" (dB), "balance" (-1 to 1), "muted", "solo", "forceMute", "sends": [[amount 0 to 1, active]]}]}, in the
//! desktop's order: the tracks ("kind" "instrument", "secondary", "chords" or "metronome", with "name": the part's
//! name or a secondary instrument's), the two aux channels ("aux", with "index" and "effect", the id of its one
//! effect), and the master output ("master").
std::string playbackMixer(mu::engraving::MasterScore* score);

//! Item L9r20: the Percussion panel's sound title (PercussionPanelModel::updateSoundTitle) for the track of `part`'s
//! instrument at `tick`: its sound's name, after its pack's or its category's when they differ ("MS Basic", or "MS
//! Basic: Standard" for a preset); "" without one.
std::string playbackSoundTitle(const mu::engraving::Part* part, int tick);

//! Item L10i12: the sound flag popup's title (SoundFlagSettingsModel::initTitle) for the track of `item`
//! (makeInstrumentTrackId): its sound's category, ": " and its name ("MS Basic: Violin"), as the mixer has it.
std::string playbackSoundFlagTitle(const mu::engraving::EngravingItem* item);

//! A change made in the mixer panel: `channel` is a channel's "id"; `field` is "volume" (dB), "balance" (-1 to 1),
//! "mute" or "solo" (1 or 0), "send<n>" (0 to 1) or "send<n>-on" (1 or 0). It is kept as the score's (and saved with
//! it), and the audio engine gets it at once if the score's tracks are there. False for a channel the score has not.
bool playbackMixerSet(mu::engraving::MasterScore* score, const std::string& channel, const std::string& field, double value);

//! PlaybackController::onPartChanged, after the Layout panel showed or hid `part` of the notation shown (`shown`,
//! the score's or a part's; item L5l): playing pauses when the notation has no instrument shown any more (and "play"
//! is not allowed then); with `muteHidden`, each track of the part (and its chord symbols') gets mute = hidden in
//! that notation's mute and solo, its solo as it was, and the audio engine gets it at once. True when it muted.
bool playbackPartChanged(mu::engraving::MasterScore* score, const mu::engraving::Score* shown, const mu::engraving::Part* part, bool muteHidden);

//! A track's new sound, chosen in the mixer (InputResourceItem): a preset of the SoundFont `font` (its bank, program
//! and name), or with a bank below 0 the font's "Choose automatically". Kept as the score's; when the track is in the
//! audio engine it gets it at once (the page has put the preset's part of the sound font there first). With an empty
//! `font`, a part's chord symbols play the sound of their staff, and follow it (item L55). False for a channel that is not
//! one of the score's tracks (or, with an empty `font`, not chord symbols).
bool playbackMixerSound(mu::engraving::MasterScore* score, const std::string& channel, const std::string& font, int bank,
                        int program, const std::string& presetName);

//! Whether the track of the mixer channel `channel` has sound flags (NotationPlayback::hasSoundFlags): changing its
//! sound takes them away, and the page asks first (MixerChannelItem::askAboutChangingSound).
bool playbackMixerSoundFlags(mu::engraving::MasterScore* score, const std::string& channel);

//! An effect slot of a mixer channel changed (OutputResourceItem): `slots` are the orders of the slots the channel
//! shows ("0,1"), `order` the slot's. With `active` below 0 the slot gets the effect `effect` (an id of the mixer's
//! "effects", or "" for "No effect"); otherwise the effect is switched on (1) or off (0). Kept as the score's; the
//! audio engine gets it at once if the score's tracks are there. False for a channel or an effect there is not.
bool playbackMixerFx(mu::engraving::MasterScore* score, const std::string& channel, const std::string& slots, int order,
                     const std::string& effect, int active);

//! The audiosettings.json saved with the open score (ProjectAudioSettings::write).
muse::ByteArray playbackAudioSettingsToWrite();

//! The mixer the page kept for a score it opens again (the engine holds one score at a time), in place of the file's.
void playbackRestoreAudioSettings(const muse::ByteArray& json);

//! "play" (MuseScore's play action: play, pause, or resume), "play-from-selection" (item L5j), "stop", "rewind", "seek" (value in seconds) and
//! "tempo" (value is the multiplier: 1 is 100%). The toggles of PlaybackController, which need no audio: "loop",
//! "loop-in", "loop-out", "metronome", "countin", "repeat" and "play-chord-symbols"; and "settings", the four
//! settings at once (value: 1 metronome, 2 count-in, 4 repeats, 8 chord symbols, added up). `score` is the open
//! score.
void playbackCommand(mu::engraving::MasterScore* score, const std::string& command, double value);

//! Item L5j: the selection changed (PlaybackController::onSelectionChanged, and the seek of a click): the score's
//! sequence hears of it now if it is made, else when it is (leveselection.h, SelectionNews).
void playbackSelectionChanged(mu::engraving::MasterScore* score);

//! Item L5r: the messages of a MIDI keyboard, one 20 ms batch of MIDI 1.0 channel messages packed as WinMM gives them
//! (status | data1 << 8 | data2 << 16): NotationMidiInput's sound preview outside note input (each key heard on the
//! first staff's instrument while it is held, and the modulation wheel, the sustain pedal and the pitch bend). Only
//! while the audio engine runs; `score` is the open score.
//! Item L5r2: the rest of NotationMidiInput::doProcessEvents' sound, by `flags` (MidiPlayFlag added up): the notes heard
//! at all ("Hear playback when editing" and "Play MIDI input": PlaybackController::playElements' isMidi), in note input
//! the notes `entered` (leve::midiNotesEntered) instead of a preview note of each key, there with "Play MIDI notes with
//! velocity and duration" the key's velocity until its release (else the note heard as an edit is), and the MIDI input's
//! written pitch. The keys' releases and the controllers are heard either way.
enum MidiPlayFlag {
    MIDI_PLAY_NOTES = 1,
    MIDI_PLAY_NOTE_INPUT = 2,
    MIDI_PLAY_VELOCITY_AND_DURATION = 4,
    MIDI_PLAY_WRITTEN_PITCH = 8,
};
void playbackMidiInput(mu::engraving::MasterScore* score, const std::vector<uint32_t>& messages, int flags,
                       const std::vector<std::pair<mu::engraving::Note*, int> >& entered);

//! Item L5j2: PlaybackController::playElements for one element (the note clicked, the chord moved to), with the
//! desktop's defaults ("Play chord when editing" and "Play chord symbol when editing" on, 500 ms): its events go to its
//! instrument's off stream. Only while the audio engine runs; `score` is the open score.
void playbackPlayElement(mu::engraving::MasterScore* score, const mu::engraving::EngravingItem* element);

//! Item L9r8: PlaybackController::playNotes with the input state's notes of `shown` (the notation shown: `score` or
//! one of its parts), as the note input by duration hears the pitch chosen; and PlaybackController::playMetronome, the
//! metronome's click at a raw tick (the real-time advance by the pedal). Only while the audio engine runs.
void playbackPlayInputNotes(mu::engraving::MasterScore* score, mu::engraving::Score* shown);
void playbackPlayMetronome(mu::engraving::MasterScore* score, int tick);

//! Item L9r17: PercussionPanelModel::playPitch, the drum of `pitch` of the input state's drumset of `shown` heard (the
//! Percussion panel's Preview mode). Only while the audio engine runs.
void playbackPlayDrum(mu::engraving::MasterScore* score, mu::engraving::Score* shown, int pitch);

//! Whether the page shows the mixer's meters (MixerChannelItem's VolumePressureMeter). While on, each channel's
//! signal changes from the audio engine go to Module.onMeter(channel id, left dBFS, right dBFS); the first time
//! for a track, it subscribes to them (MixerPanelModel). Needs no audio: with none yet, it waits for the tracks.
void playbackMeters(bool on);

//! Delivers what was queued (promises, channels): MuseScore's classes count on an event loop, and here the
//! worker calls this after each message.
void playbackPump();

//! The state as JSON, for the page: status, position, measure and beat, tempo, where the cursor is, the settings,
//! and the loop with its markers.
std::string playbackState(mu::engraving::MasterScore* score);

//! The notes the score plays and the articulation profiles as read, as JSON, for tools/leve/check-playback.mjs.
std::string playbackDump(mu::engraving::MasterScore* score);

//! Item L9j: what the live path sends the audio engine while the score is edited, without one, for
//! tools/leve/check-playback.mjs (`step`: "start", "play", "stop" or "dump"; leveplayback.cpp says each).
std::string playbackProbe(mu::engraving::MasterScore* score, const std::string& step);

//! The SoundFont programs each track of the score may ask for in the audio engine, as JSON, so the page downloads
//! those parts of the sound font first: [{"sound": the saved sound's id, "programs": [[bank, program]], "channels"}].
std::string playbackSounds(mu::engraving::MasterScore* score);

//! Where the playback cursor is at a tick, as JSON ({"cursor": {...}}, or {} when it has no place), for the tools.
std::string playbackCursor(mu::engraving::MasterScore* score, int tick);

//! The data files playing reads (the articulation profiles), as paths under /res.
std::string playbackFiles();
}
