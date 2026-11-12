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
#pragma once

#include "midi/imidioutport.h"

namespace muse::audio::engine {
//! parity overlay (item 2e4b of docs/PARIDADE.md): the MIDI output port as the audio engine sees it, on the web.
//! On the desktop the engine runs in a thread of the app, and FluidSynth sends each event it plays to the app's MIDI
//! output port (FluidSynth::handleEvent, doFlushSound), the one Preferences > Audio & MIDI > "MIDI output" connects. On
//! the web the engine runs in the page's audio worklet, which has no Web MIDI: this port takes the same events, as MIDI
//! 1.0 messages (as WinMidiOutPort::sendEvent does), and hands them to the worklet (audio_worklet_processor.js), which
//! passes them to the page, which sends them to the output the app's port opened (webmidi.js). Whether an output is
//! open comes from the page (setMidiOutputConnected), so the engine sends nothing when none is.
class WebEngineMidiOutPort : public midi::IMidiOutPort
{
public:
    midi::MidiDeviceList availableDevices() const override;
    async::Notification availableDevicesChanged() const override;

    Ret connect(const midi::MidiDeviceID& deviceID) override;
    void disconnect() override;
    bool isConnected() const override;
    midi::MidiDeviceID deviceID() const override;
    async::Notification deviceChanged() const override;

    bool supportsMIDI20Output() const override;

    Ret sendEvent(const midi::Event& e) override;

    // internal, from the page: whether the app's port has an output open
    void setConnected(bool connected);

private:
    bool m_connected = false;
    async::Notification m_deviceChanged;
    async::Notification m_availableDevicesChanged;
};
}
