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
#include "webmidioutport.h"

#include <emscripten.h>
#include <emscripten/val.h>

#include "midierrors.h"
#include "translation.h"
#include "defer.h"
#include "log.h"

using namespace muse;
using namespace muse::midi;

//! (names apart from webmidiinport.cpp's: the module is built as one unity file)
static WebMidiOutPort* s_outPort = nullptr;

//! Called by the page (webmidi.js): the list of the browser's MIDI outputs changed; firstAccess when it is the first
//! list after the browser gave the page access to MIDI devices
extern "C" EMSCRIPTEN_KEEPALIVE void parityMidiOutputsChanged(int firstAccess)
{
    if (s_outPort) {
        s_outPort->doDevicesChanged(firstAccess != 0);
    }
}

static emscripten::val outPortPageMidi()
{
    return emscripten::val::module_property("parityMidi");
}

static bool outPortHasPageMidi(const emscripten::val& midi)
{
    return !midi.isUndefined() && !midi.isNull();
}

WebMidiOutPort::~WebMidiOutPort()
{
    if (s_outPort == this) {
        s_outPort = nullptr;
    }
}

void WebMidiOutPort::init()
{
    s_outPort = this;
    m_lastDevices = availableDevices();
}

void WebMidiOutPort::deinit()
{
    if (isConnected()) {
        disconnect();
    }
    if (s_outPort == this) {
        s_outPort = nullptr;
    }
}

MidiDeviceList WebMidiOutPort::availableDevices() const
{
    MidiDeviceList ret;

    ret.push_back({ NONE_DEVICE_ID, muse::trc("midi", "No device") });

    //! The page leaves out the software synthesizers, as WinMidiOutPort leaves out MOD_SWSYNTH ("Microsoft GS
    //! Wavetable Synth"): the app plays the score itself
    emscripten::val midi = outPortPageMidi();
    if (!outPortHasPageMidi(midi)) {
        return ret;
    }

    emscripten::val list = midi.call<emscripten::val>("outputs");
    const int count = list["length"].as<int>();
    for (int i = 0; i < count; ++i) {
        MidiDevice dev;
        dev.id = list[i]["id"].as<std::string>();
        dev.name = list[i]["name"].as<std::string>();
        ret.push_back(std::move(dev));
    }

    return ret;
}

async::Notification WebMidiOutPort::availableDevicesChanged() const
{
    return m_availableDevicesChanged;
}

void WebMidiOutPort::doDevicesChanged(bool firstAccess)
{
    MidiDeviceList devices = availableDevices();
    if (devices == m_lastDevices && !firstAccess) {
        return;
    }
    m_lastDevices = devices;

    //! As WinMidiOutPort's devices listener: when the connected device is gone, the port disconnects
    bool connectedDeviceRemoved = true;
    for (const MidiDevice& device: devices) {
        if (m_deviceID == device.id) {
            connectedDeviceRemoved = false;
        }
    }

    if (connectedDeviceRemoved) {
        disconnect();
    }

    //! The first list after the browser gave access: the app connects as it does at start on the desktop (the device
    //! chosen in Preferences, "No device" by default; MidiInputOutputController::checkConnection), since before it the
    //! page could see no device, and the port was on "No device" only for that reason
    if (firstAccess && m_deviceID == NONE_DEVICE_ID) {
        m_deviceID.clear();
    }

    m_availableDevicesChanged.notify();
}

Ret WebMidiOutPort::connect(const MidiDeviceID& deviceID)
{
    DEFER {
        m_deviceChanged.notify();
    };

    if (isConnected()) {
        disconnect();
    }

    if (!deviceID.empty() && deviceID != NONE_DEVICE_ID) {
        emscripten::val midi = outPortPageMidi();
        if (!outPortHasPageMidi(midi) || !midi.call<bool>("connectOutput", deviceID)) {
            return make_ret(Err::MidiFailedConnect, "failed open port: " + deviceID);
        }
    }

    m_deviceID = deviceID;

    LOGI() << "Connected to " << m_deviceID;

    return muse::make_ok();
}

void WebMidiOutPort::disconnect()
{
    if (!isConnected()) {
        return;
    }

    emscripten::val midi = outPortPageMidi();
    if (outPortHasPageMidi(midi)) {
        midi.call<void>("disconnectOutput");
    }

    LOGI() << "Disconnected from " << m_deviceID;

    m_deviceID.clear();
}

bool WebMidiOutPort::isConnected() const
{
    return !m_deviceID.empty();
}

MidiDeviceID WebMidiOutPort::deviceID() const
{
    return m_deviceID;
}

async::Notification WebMidiOutPort::deviceChanged() const
{
    return m_deviceChanged;
}

//! Web MIDI sends MIDI 1.0 messages only, as WinMM (WinMidiOutPort::supportsMIDI20Output): the box "Produce MIDI 2.0
//! output if supported by the receiver" stays hidden, as on Windows
bool WebMidiOutPort::supportsMIDI20Output() const
{
    return false;
}

//! As WinMidiOutPort::sendEvent: each MIDI 1.0 message of the event, packed (status | data1 << 8 | data2 << 16).
//! Nothing in the app sends here on the desktop either (the notes go from the audio engine), but the port is complete.
Ret WebMidiOutPort::sendEvent(const Event& e)
{
    if (!isConnected()) {
        return make_ret(Err::MidiNotConnected);
    }

    if (m_deviceID == NONE_DEVICE_ID) {
        return make_ret(Err::MidiFailedConnect, "failed send event: no device");
    }

    emscripten::val midi = outPortPageMidi();
    if (!outPortHasPageMidi(midi)) {
        return make_ret(Err::MidiNotConnected);
    }

    for (const Event& event : e.toMIDI10()) {
        midi.call<void>("sendOutput", event.toMidi10Package());
    }

    return Ret(true);
}
