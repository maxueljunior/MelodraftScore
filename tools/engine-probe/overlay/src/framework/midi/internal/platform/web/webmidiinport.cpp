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
#include "webmidiinport.h"

#include <emscripten.h>
#include <emscripten/val.h>

#include "midierrors.h"
#include "translation.h"
#include "defer.h"
#include "log.h"

using namespace muse;
using namespace muse::midi;

static WebMidiInPort* s_port = nullptr;

//! Called by the page (webmidi.js): the list of the browser's MIDI inputs changed; firstAccess when it is the first
//! list after the browser gave the page access to MIDI devices
extern "C" EMSCRIPTEN_KEEPALIVE void parityMidiDevicesChanged(int firstAccess)
{
    if (s_port) {
        s_port->doDevicesChanged(firstAccess != 0);
    }
}

//! Called by the page (webmidi.js) for each channel message of the connected input, packed as WinMM gives it
//! (status | data1 << 8 | data2 << 16), with the time since the port was opened, in ms
extern "C" EMSCRIPTEN_KEEPALIVE void parityMidiMessage(uint32_t message, uint32_t ms)
{
    if (s_port) {
        s_port->doProcess(message, static_cast<tick_t>(ms));
    }
}

static emscripten::val pageMidi()
{
    return emscripten::val::module_property("parityMidi");
}

static bool hasPageMidi(const emscripten::val& midi)
{
    return !midi.isUndefined() && !midi.isNull();
}

WebMidiInPort::~WebMidiInPort()
{
    if (s_port == this) {
        s_port = nullptr;
    }
}

void WebMidiInPort::init()
{
    s_port = this;
    m_lastDevices = availableDevices();
}

void WebMidiInPort::deinit()
{
    if (isConnected()) {
        disconnect();
    }
    if (s_port == this) {
        s_port = nullptr;
    }
}

MidiDeviceList WebMidiInPort::availableDevices() const
{
    MidiDeviceList ret;

    ret.push_back({ NONE_DEVICE_ID, muse::trc("midi", "No device") });

    emscripten::val midi = pageMidi();
    if (!hasPageMidi(midi)) {
        return ret;
    }

    emscripten::val list = midi.call<emscripten::val>("inputs");
    const int count = list["length"].as<int>();
    for (int i = 0; i < count; ++i) {
        MidiDevice dev;
        dev.id = list[i]["id"].as<std::string>();
        dev.name = list[i]["name"].as<std::string>();
        ret.push_back(std::move(dev));
    }

    return ret;
}

async::Notification WebMidiInPort::availableDevicesChanged() const
{
    return m_availableDevicesChanged;
}

void WebMidiInPort::doDevicesChanged(bool firstAccess)
{
    MidiDeviceList devices = availableDevices();
    if (devices == m_lastDevices && !firstAccess) {
        return;
    }
    m_lastDevices = devices;

    //! As WinMidiInPort's devices listener: when the connected device is gone, the port disconnects
    bool connectedDeviceRemoved = true;
    for (const MidiDevice& device: devices) {
        if (m_deviceID == device.id) {
            connectedDeviceRemoved = false;
        }
    }

    if (connectedDeviceRemoved) {
        disconnect();
    }

    //! The first list after the browser gave access: the app connects as it does at start on the desktop (the
    //! device chosen before, or the first one; MidiInputOutputController::checkConnection), since before it the
    //! page could see no device, and the port was on "No device" only for that reason
    if (firstAccess && m_deviceID == NONE_DEVICE_ID) {
        m_deviceID.clear();
    }

    m_availableDevicesChanged.notify();
}

void WebMidiInPort::doProcess(uint32_t message, tick_t tick)
{
    if (!isConnected() || m_deviceID == NONE_DEVICE_ID) {
        return;
    }

    auto e = Event::fromMidi10Package(message).toMIDI20();
    if (e) {
        m_eventReceived.send(tick, e);
    }
}

Ret WebMidiInPort::connect(const MidiDeviceID& deviceID)
{
    DEFER {
        m_deviceChanged.notify();
    };

    if (isConnected()) {
        disconnect();
    }

    if (!deviceID.empty() && deviceID != NONE_DEVICE_ID) {
        emscripten::val midi = pageMidi();
        if (!hasPageMidi(midi) || !midi.call<bool>("connectInput", deviceID)) {
            return make_ret(Err::MidiFailedConnect, "failed open port: " + deviceID);
        }
    }

    m_deviceID = deviceID;

    LOGI() << "Connected to " << m_deviceID;

    return muse::make_ok();
}

void WebMidiInPort::disconnect()
{
    if (!isConnected()) {
        return;
    }

    emscripten::val midi = pageMidi();
    if (hasPageMidi(midi)) {
        midi.call<void>("disconnectInput");
    }

    LOGI() << "Disconnected from " << m_deviceID;

    m_deviceID.clear();
}

bool WebMidiInPort::isConnected() const
{
    return !m_deviceID.empty();
}

MidiDeviceID WebMidiInPort::deviceID() const
{
    return m_deviceID;
}

async::Notification WebMidiInPort::deviceChanged() const
{
    return m_deviceChanged;
}

async::Channel<tick_t, Event> WebMidiInPort::eventReceived() const
{
    return m_eventReceived;
}
