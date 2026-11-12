/*
 * SPDX-License-Identifier: GPL-3.0-only
 * MuseScore-CLA-applies
 *
 * MuseScore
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
#include "webaudiodriver.h"

#include <emscripten.h>
#include <emscripten/val.h>

#include "translation.h"
#include "log.h"

using namespace muse;
using namespace muse::audio;

//! parity overlay (item 2e4d of docs/PARIDADE.md): the driver the page tells when the browser's audio outputs change
static WebAudioDriver* s_webAudioDriver = nullptr;

//! Called by the page (distr/audiooutputs.js): the list of the browser's audio outputs changed (a device plugged in
//! or out, or the browser now names them)
extern "C" EMSCRIPTEN_KEEPALIVE void parityAudioOutputsChanged()
{
    if (s_webAudioDriver) {
        s_webAudioDriver->doOutputDevicesChanged();
    }
}

static emscripten::val pageDriver()
{
    return emscripten::val::module_property("driver");
}

static bool hasPageDriver(const emscripten::val& driver)
{
    return !driver.isUndefined() && !driver.isNull();
}

static bool sameDevices(const AudioDeviceList& a, const AudioDeviceList& b)
{
    if (a.size() != b.size()) {
        return false;
    }
    for (size_t i = 0; i < a.size(); ++i) {
        if (a[i].id != b[i].id || a[i].name != b[i].name) {
            return false;
        }
    }
    return true;
}

WebAudioDriver::~WebAudioDriver()
{
    if (s_webAudioDriver == this) {
        s_webAudioDriver = nullptr;
    }
}

void WebAudioDriver::init()
{
    s_webAudioDriver = this;
    m_lastDevices = availableOutputDevices();
}

void WebAudioDriver::doOutputDevicesChanged()
{
    AudioDeviceList devices = availableOutputDevices();
    if (sameDevices(devices, m_lastDevices)) {
        return;
    }
    m_lastDevices = devices;

    //! As WasapiAudioDriver's device listener: the controller then opens the driver again on the chosen device, or on
    //! the default one when the chosen device is gone (AudioDriverController::handleOutputDeviceChange)
    m_availableOutputDevicesChanged.notify();
}

std::string WebAudioDriver::name() const
{
    return "web";
}

bool WebAudioDriver::open(const Spec& spec, Spec* activeSpec)
{
    LOGI() << "try open driver, device: " << spec.deviceId;

    //! parity overlay (item 2e4d): the sound goes to the chosen output of the browser (AudioContext.setSinkId), as
    //! WasapiAudioDriver opens the chosen endpoint; an output that isn't there can't be opened, and the controller then
    //! opens the default one, as on the desktop
    emscripten::val driver = pageDriver();
    if (!hasPageDriver(driver)) {
        LOGE() << "no driver in the page";
        return false;
    }
    if (!driver.call<bool>("setOutputDevice", spec.deviceId)) {
        LOGE() << "failed open driver, no output device: " << spec.deviceId;
        return false;
    }

    driver["open"]();

    emscripten::val specVal = emscripten::val::module_property("driver")["outputSpec"]();
    m_activeSpec = spec;
    m_activeSpec.output.sampleRate = specVal["sampleRate"].as<double>();
    m_activeSpec.output.samplesPerChannel = specVal["samplesPerChannel"].as<int>();
    m_activeSpecChanged.send(m_activeSpec);

    LOGI() << "activeSpec: "
           << "sampleRate: " << m_activeSpec.output.sampleRate
           << ", samplesPerChannel: " << m_activeSpec.output.samplesPerChannel
           << ", audioChannelCount: " << m_activeSpec.output.audioChannelCount
           << " (real: " << specVal["audioChannelCount"].as<int>() << ")";

    if (activeSpec) {
        *activeSpec = m_activeSpec;
    }

    m_opened = true;
    return true;
}

void WebAudioDriver::resume()
{
    emscripten::val::module_property("driver")["resume"]();
}

void WebAudioDriver::suspend()
{
    emscripten::val::module_property("driver")["suspend"]();
}

void WebAudioDriver::close()
{
    m_opened = false;
    emscripten::val::module_property("driver")["close"]();
}

bool WebAudioDriver::isOpened() const
{
    return m_opened;
}

const WebAudioDriver::Spec& WebAudioDriver::activeSpec() const
{
    return m_activeSpec;
}

async::Channel<WebAudioDriver::Spec> WebAudioDriver::activeSpecChanged() const
{
    return m_activeSpecChanged;
}

std::vector<samples_t> WebAudioDriver::availableOutputDeviceBufferSizes() const
{
    return { m_activeSpec.output.samplesPerChannel };
}

std::vector<sample_rate_t> WebAudioDriver::availableOutputDeviceSampleRates() const
{
    return { m_activeSpec.output.sampleRate };
}

AudioDeviceID WebAudioDriver::defaultDevice() const
{
    static AudioDeviceID id(DEFAULT_DEVICE_ID);
    return id;
}

AudioDeviceList WebAudioDriver::availableOutputDevices() const
{
    //! parity overlay (item 2e4d): "System default" and then the browser's outputs by their names, as
    //! WasapiAudioDriver::updateAudioDeviceList lists "System default" and the endpoints (the web had one entry,
    //! named "default")
    AudioDeviceList list;
    list.push_back({ DEFAULT_DEVICE_ID, muse::trc("audio", "System default") });

    emscripten::val driver = pageDriver();
    if (!hasPageDriver(driver)) {
        return list;
    }

    emscripten::val outputs = driver.call<emscripten::val>("outputDevices");
    const int count = outputs["length"].as<int>();
    for (int i = 0; i < count; ++i) {
        AudioDevice d;
        d.id = outputs[i]["id"].as<std::string>();
        d.name = outputs[i]["name"].as<std::string>();
        list.push_back(std::move(d));
    }

    return list;
}

async::Notification WebAudioDriver::availableOutputDevicesChanged() const
{
    return m_availableOutputDevicesChanged;
}
