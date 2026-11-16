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
 * one it follows. Not here yet (docs/LEVE.md): the mixer's saved state (audiosettings.json), loop, metronome,
 * count-in, and playing from a selection.
 */
#pragma once

#include <string>

namespace mu::engraving {
class MasterScore;
}

namespace leve {
//! Makes the RPC channel and MuseScore's Playback. The page must have set Module.main_worker_rpcSend before.
void playbackInit();
bool playbackInited();

//! The audio driver is open, with this output: the audio engine is told to start (StartAudioController).
void playbackStart(double sampleRate, int samplesPerChannel);

//! The engine is about to open another score (or none): the sequence and its tracks go.
void playbackScoreClosing();

//! "play" (MuseScore's play action: play, pause, or resume), "stop", "rewind", "seek" (value in seconds) and
//! "tempo" (value is the multiplier: 1 is 100%). `score` is the open score.
void playbackCommand(mu::engraving::MasterScore* score, const std::string& command, double value);

//! Delivers what was queued (promises, channels): MuseScore's classes count on an event loop, and here the
//! worker calls this after each message.
void playbackPump();

//! The state as JSON, for the page: status, position, measure and beat, tempo, and where the cursor is.
std::string playbackState(mu::engraving::MasterScore* score);

//! The notes the score plays and the articulation profiles as read, as JSON, for tools/leve/check-playback.mjs.
std::string playbackDump(mu::engraving::MasterScore* score);

//! Where the playback cursor is at a tick, as JSON ({"cursor": {...}}, or {} when it has no place), for the tools.
std::string playbackCursor(mu::engraving::MasterScore* score, int tick);

//! The data files playing reads (the articulation profiles), as paths under /res.
std::string playbackFiles();
}
