/*
 * SPDX-License-Identifier: GPL-3.0-only
 * MuseScore-CLA-applies
 *
 * MuseScore
 * Music Composition & Notation
 *
 * Copyright (C) 2021 MuseScore Limited and others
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
#include "webenginemidioutport.h"

#include <emscripten.h>

#include "midi/midierrors.h"

using namespace muse;
using namespace muse::midi;
using namespace muse::audio::engine;

//! One MIDI 1.0 message for the page (packed as WinMM takes it: status | data1 << 8 | data2 << 16); the worklet
//! collects them during a process() call and posts them to the page after it (audio_worklet_processor.js)
EM_JS(void, parity_engine_midi_out, (uint32_t message), {
    if (Module.parityMidiOut) {
        Module.parityMidiOut(message >>> 0);
    }
});

MidiDeviceList WebEngineMidiOutPort::availableDevices() const
{
    //! The devices are the app's (WebMidiOutPort); the engine only sends
    return {};
}

async::Notification WebEngineMidiOutPort::availableDevicesChanged() const
{
    return m_availableDevicesChanged;
}

Ret WebEngineMidiOutPort::connect(const MidiDeviceID&)
{
    return make_ret(Err::MidiNotSupported);
}

void WebEngineMidiOutPort::disconnect()
{
}

bool WebEngineMidiOutPort::isConnected() const
{
    return m_connected;
}

MidiDeviceID WebEngineMidiOutPort::deviceID() const
{
    return MidiDeviceID();
}

async::Notification WebEngineMidiOutPort::deviceChanged() const
{
    return m_deviceChanged;
}

bool WebEngineMidiOutPort::supportsMIDI20Output() const
{
    return false;
}

//! As WinMidiOutPort::sendEvent: nothing when no output is open; else each MIDI 1.0 message of the event
Ret WebEngineMidiOutPort::sendEvent(const Event& e)
{
    if (!m_connected) {
        return make_ret(Err::MidiNotConnected);
    }

    for (const Event& event : e.toMIDI10()) {
        parity_engine_midi_out(event.toMidi10Package());
    }

    return Ret(true);
}

void WebEngineMidiOutPort::setConnected(bool connected)
{
    m_connected = connected;
}
