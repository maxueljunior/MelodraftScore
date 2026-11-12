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

#include "midierrors.h"
#include "translation.h"
#include "defer.h"
#include "log.h"

using namespace muse;
using namespace muse::midi;

void WebMidiOutPort::init()
{
}

void WebMidiOutPort::deinit()
{
    disconnect();
}

MidiDeviceList WebMidiOutPort::availableDevices() const
{
    MidiDeviceList ret;
    ret.push_back({ NONE_DEVICE_ID, muse::trc("midi", "No device") });
    return ret;
}

async::Notification WebMidiOutPort::availableDevicesChanged() const
{
    return m_availableDevicesChanged;
}

Ret WebMidiOutPort::connect(const MidiDeviceID& deviceID)
{
    DEFER {
        m_deviceChanged.notify();
    };

    if (!deviceID.empty() && deviceID != NONE_DEVICE_ID) {
        m_deviceID.clear();
        return make_ret(Err::MidiFailedConnect, "no MIDI output on the web yet: " + deviceID);
    }

    m_deviceID = deviceID;
    return muse::make_ok();
}

void WebMidiOutPort::disconnect()
{
    m_deviceID.clear();
}

bool WebMidiOutPort::isConnected() const
{
    return !m_deviceID.empty() && m_deviceID != NONE_DEVICE_ID;
}

MidiDeviceID WebMidiOutPort::deviceID() const
{
    return m_deviceID;
}

async::Notification WebMidiOutPort::deviceChanged() const
{
    return m_deviceChanged;
}

bool WebMidiOutPort::supportsMIDI20Output() const
{
    return false;
}

Ret WebMidiOutPort::sendEvent(const Event&)
{
    return make_ret(Err::MidiNotConnected);
}
