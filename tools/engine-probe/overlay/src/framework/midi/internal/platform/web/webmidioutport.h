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
//! parity overlay (item 2e4a of docs/PARIDADE.md): the MIDI output port of the web. Until MIDI output is done (item
//! 2e4b: the notes are played by the audio engine, in the page's audio worklet, which has no Web MIDI), it has only
//! "No device", as a desktop with no MIDI output has.
class WebMidiOutPort : public IMidiOutPort, public async::Asyncable
{
public:
    WebMidiOutPort() = default;
    ~WebMidiOutPort() = default;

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

private:
    MidiDeviceID m_deviceID;
    async::Notification m_deviceChanged;
    async::Notification m_availableDevicesChanged;
};
}

#endif // MUSE_MIDI_WEBMIDIOUTPORT_H
