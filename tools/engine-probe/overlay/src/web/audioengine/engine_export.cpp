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

#include "log.h"

using namespace muse::audio::engine;

int main()
{
    // noop
    return 0;
}

extern "C" {
void Init(unsigned int)
{
    WebAudioEngine::instance()->init();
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
