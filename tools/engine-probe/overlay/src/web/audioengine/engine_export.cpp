/*
 * SPDX-License-Identifier: GPL-3.0-only
 * MuseScore-Studio-CLA-applies
 *
 * MuseScore Studio
 * Music Composition & Notation
 *
 * Copyright (C) 2025 MuseScore Limited and others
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

#include "webaudioengine.h"

// parity overlay: for addSoundFont below
#include "global/modularity/ioc.h"
#include "audio/engine/isoundfontrepository.h"
// parity overlay (item 2e4b): the MIDI output port FluidSynth sends the notes it plays to
#include "webenginemidioutport.h"

#include "log.h"

using namespace muse::audio::engine;

int main()
{
    // noop
    return 0;
}

// parity overlay (item 2e4b of docs/PARIDADE.md): on the desktop, FluidSynth sends each event it plays to the app's
// MIDI output port (FluidSynth::handleEvent); here the engine has its own, which hands them to the page. Registered
// before the engine starts, so each FluidSynth finds it when it is made (its midiOutPort is read in the constructor).
static std::shared_ptr<WebEngineMidiOutPort> s_midiOutPort;

extern "C" {
void Init(unsigned int)
{
    s_midiOutPort = std::make_shared<WebEngineMidiOutPort>();
    muse::modularity::globalIoc()->registerExport<muse::midi::IMidiOutPort>("audio_engine", s_midiOutPort);

    WebAudioEngine::instance()->init();
}

// parity overlay (item 2e4b): from the page (audio_worklet_processor.js): whether the app's MIDI output port has an
// output open, so the engine sends the notes it plays (as WinMidiOutPort::sendEvent sends nothing when not connected)
void setMidiOutputConnected(int connected)
{
    if (s_midiOutPort) {
        s_midiOutPort->setConnected(connected != 0);
    }
}

void process(uintptr_t ptr, unsigned samplesPerChannel)
{
    float* stream = reinterpret_cast<float*>(ptr);
    std::memset(stream, 0.0f, samplesPerChannel * 2);
    WebAudioEngine::instance()->process(stream, samplesPerChannel);
}

// parity overlay: the page asks the engine itself for the sound font, instead of the app downloading
// it and sending it over as one message (WebSoundFontController, AddSoundFontData). The font then
// never passes through the app's memory, and the engine knows a font is coming until it arrives.
void addSoundFont(const char* url)
{
    auto repository = muse::modularity::globalIoc()->resolve<muse::audio::synth::ISoundFontRepository>("audio_engine");
    IF_ASSERT_FAILED(repository) {
        return;
    }

    repository->addSoundFont(muse::Uri(std::string(url)));
}
}
