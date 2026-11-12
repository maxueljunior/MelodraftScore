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
#ifndef MUSE_MIDI_WEBMIDIOUTPORT_H
#define MUSE_MIDI_WEBMIDIOUTPORT_H

#include "async/asyncable.h"
#include "midi/imidioutport.h"

namespace muse::midi {
//! parity overlay (items 2e4a and 2e4b of docs/PARIDADE.md): the MIDI output port of the web, as WinMidiOutPort is the
//! desktop's on Windows. The devices are the browser's Web MIDI outputs, through the page
//! (src/web/appjs/distr/webmidi.js, Module.parityMidi), which calls parityMidiOutputsChanged when they change; connect()
//! opens the chosen one there. On the desktop the notes of playback are sent to this port by the audio engine
//! (FluidSynth::handleEvent, in the engine's thread); on the web the engine runs in the page's audio worklet, so its own
//! port (src/web/audioengine/webenginemidioutport) hands them to the page, which sends them to the output opened here.
class WebMidiOutPort : public IMidiOutPort, public async::Asyncable
{
public:
    WebMidiOutPort() = default;
    ~WebMidiOutPort();

    void init();
    void deinit();

    MidiDeviceList availableDevices() const override;
    async::Notification availableDevicesChanged() const override;

    Ret connect(const MidiDeviceID& deviceID) override;
    void disconnect() override;
    bool isConnected() const override;
    MidiDeviceID deviceID() const override;
    async::Notification deviceChanged() const override;

    bool supportsMIDI20Output() const override;

    Ret sendEvent(const Event& e) override;

    // internal, called by the page
    void doDevicesChanged(bool firstAccess);

private:
    MidiDeviceID m_deviceID;
    async::Notification m_deviceChanged;
    async::Notification m_availableDevicesChanged;
    MidiDeviceList m_lastDevices;
};
}

#endif // MUSE_MIDI_WEBMIDIOUTPORT_H
