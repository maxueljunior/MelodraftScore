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
#ifndef MUSE_MIDI_WEBMIDIINPORT_H
#define MUSE_MIDI_WEBMIDIINPORT_H

#include "async/asyncable.h"

#include "imidiinport.h"

namespace muse::midi {
//! parity overlay (item 2e4a of docs/PARIDADE.md): the MIDI input port of the web, as WinMidiInPort is the desktop's
//! on Windows. The devices and their messages come from the browser's Web MIDI, through the page
//! (src/web/appjs/distr/webmidi.js, Module.parityMidi), which calls parityMidiDevicesChanged and parityMidiMessage.
class WebMidiInPort : public IMidiInPort, public async::Asyncable
{
public:
    WebMidiInPort() = default;
    ~WebMidiInPort();

    void init();
    void deinit();

    MidiDeviceList availableDevices() const override;
    async::Notification availableDevicesChanged() const override;

    Ret connect(const MidiDeviceID& deviceID) override;
    void disconnect() override;
    bool isConnected() const override;
    MidiDeviceID deviceID() const override;
    async::Notification deviceChanged() const override;

    async::Channel<tick_t, Event> eventReceived() const override;

    // internal, called by the page
    void doDevicesChanged(bool firstAccess);
    void doProcess(uint32_t message, tick_t tick);

private:
    MidiDeviceID m_deviceID;
    async::Notification m_deviceChanged;
    async::Notification m_availableDevicesChanged;
    MidiDeviceList m_lastDevices;
    async::Channel<tick_t, Event > m_eventReceived;
};
}

#endif // MUSE_MIDI_WEBMIDIINPORT_H
