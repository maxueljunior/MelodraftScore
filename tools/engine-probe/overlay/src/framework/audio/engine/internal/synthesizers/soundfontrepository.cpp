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
#include "soundfontrepository.h"

#include "audio/common/audiosanitizer.h"

#include "fluidsynth/fluidsoundfontparser.h"

#ifdef Q_OS_WASM
#include <emscripten.h>
#include <functional>
#include <map>
#endif

#include "log.h"

using namespace muse;
using namespace muse::audio;
using namespace muse::audio::synth;
using namespace muse::async;

#ifdef Q_OS_WASM
//! parity overlay: the engine runs in an AudioWorklet, which has neither fetch nor XMLHttpRequest,
//! so NetworkSFLoader can't download here. The engine asks the page instead: the page downloads
//! the sound font (or takes its kept copy), hands the bytes over without copying them, writes them
//! into this module's file system at `path`, and calls soundFontFileReady. The repository counts
//! the font as loading from the request on, so the tracks of a score opened meanwhile wait for it,
//! as they do in the desktop app while its sound fonts load (EngineRpcController, AddTrack...).
EM_JS(void, parity_request_sound_font, (int requestId, const char* url, const char* path), {
    globalThis.mainPort.postMessage({ type: "LOAD_SOUND_FONT", requestId: requestId, url: UTF8ToString(url), path: UTF8ToString(path) });
});

static std::map<int, std::function<void(bool)> >& pendingSoundFontFiles()
{
    static std::map<int, std::function<void(bool)> > pending;
    return pending;
}

extern "C" EMSCRIPTEN_KEEPALIVE void soundFontFileReady(int requestId, int ok)
{
    auto& pending = pendingSoundFontFiles();
    auto it = pending.find(requestId);
    if (it == pending.end()) {
        LOGE() << "unknown sound font request: " << requestId;
        return;
    }

    std::function<void(bool)> done = std::move(it->second);
    pending.erase(it);
    done(ok != 0);
}
#endif

bool SoundFontRepository::isSoundFontLoaded(const std::string& name) const
{
    ONLY_AUDIO_ENGINE_THREAD;
    for (const auto& p : m_soundFonts) {
        if (p.second.name == name) {
            return true;
        }
    }
    return false;
}

bool SoundFontRepository::isLoadingSoundFonts() const
{
    ONLY_AUDIO_ENGINE_THREAD;
    return m_loadingSoundFontCount > 0;
}

const SoundFontsMap& SoundFontRepository::soundFonts() const
{
    ONLY_AUDIO_ENGINE_THREAD;
    return m_soundFonts;
}

Notification SoundFontRepository::soundFontsChanged() const
{
    ONLY_AUDIO_ENGINE_THREAD;
    return m_soundFontsChanged;
}

void SoundFontRepository::addSoundFont(const SoundFontUri& uri)
{
    ONLY_AUDIO_ENGINE_THREAD;

    m_loadingSoundFontCount++;
    doAddSoundFont(uri, nullptr, [this]() {
        --m_loadingSoundFontCount;
        m_soundFontsChanged.notify();
    });
}

static io::path_t fileNameFromUri(const SoundFontUri& uri)
{
    io::path_t path = uri.toLocalFile();
    return io::filename(path);
}

void SoundFontRepository::addSoundFontData(const SoundFontUri& uri, const ByteArray& data)
{
    ONLY_AUDIO_ENGINE_THREAD;

    LOGI() << "try add sound font uri: " << uri << ", size: " << data.size();

    const io::path_t fileName = fileNameFromUri(uri);

    {
        FILE* file = fopen(fileName.c_str(), "wb");
        IF_ASSERT_FAILED(file) {
            return;
        }
        size_t wsize = fwrite(data.constChar(), sizeof(char), data.size(), file);
        IF_ASSERT_FAILED(wsize == data.size()) {
            return;
        }
        fclose(file);
    }

    RetVal<SoundFontMeta> meta = FluidSoundFontParser::parseSoundFont(fileName);

    if (meta.ret) {
        m_soundFonts.insert_or_assign(uri, std::move(meta.val));
        LOGI() << "added sound font, uri: " << uri;
    } else {
        LOGE() << "Failed parse SoundFont presets for " << fileName << ": " << meta.ret.toString();
    }

    m_soundFontsChanged.notify();
}

void SoundFontRepository::doAddSoundFont(const SoundFontUri& uri, const SoundFontsMap* cache, std::function<void()> onFinished)
{
    if (cache) {
        auto it = cache->find(uri);
        if (it != cache->cend()) {
            m_soundFonts.insert(*it);
            if (onFinished) {
                onFinished();
            }
            return;
        }
    }

    auto parseAndAdd = [this, onFinished](const SoundFontUri& uri, const SoundFontPath& path) {
        RetVal<SoundFontMeta> meta = FluidSoundFontParser::parseSoundFont(path);

        if (meta.ret) {
            m_soundFonts.insert_or_assign(uri, std::move(meta.val));
            LOGI() << "added sound font, uri: " << uri;
        } else {
            LOGE() << "Failed parse SoundFont presets for " << path << ": " << meta.ret.toString();
        }

        if (onFinished) {
            onFinished();
        }
    };

    if (uri.scheme() == "file") {
        SoundFontPath path = uri.toLocalFile();
        parseAndAdd(uri, path);
    } else {
#ifdef Q_OS_WASM
        // parity overlay: the page downloads the font and writes it at fileName (see above)
        static int lastRequestId = 0;
        const int requestId = ++lastRequestId;
        const io::path_t fileName = fileNameFromUri(uri);
        pendingSoundFontFiles()[requestId] = [uri, fileName, parseAndAdd, onFinished](bool ok) {
            if (ok) {
                parseAndAdd(uri, fileName);
                return;
            }

            LOGE() << "failed load sound font: " << uri;
            if (onFinished) {
                onFinished();
            }
        };

        const std::string url = uri.toString();
        parity_request_sound_font(requestId, url.c_str(), fileName.c_str());
#else
        NOT_SUPPORTED;
        if (onFinished) {
            onFinished();
        }
#endif
    }
}

void SoundFontRepository::loadSoundFonts(const std::vector<SoundFontUri>& uris)
{
    ONLY_AUDIO_ENGINE_THREAD;

    SoundFontsMap* cache = new SoundFontsMap();
    m_soundFonts.swap(*cache);

    m_loadingSoundFontCount = m_loadingSoundFontCount + uris.size();
    const size_t total = m_loadingSoundFontCount;

    for (const SoundFontUri& uri : uris) {
        LOGI() << "try add sound font: " << uri.toString();
        doAddSoundFont(uri, cache, [this, total, cache]() {
            --m_loadingSoundFontCount;
            LOGI() << "remaining: " << m_loadingSoundFontCount << ", total: " << total;
            if (m_loadingSoundFontCount == 0) {
                delete cache;
                m_soundFontsChanged.notify();
                LOGI() << "all added notify about sound fonts changed";
            }
        });
    }
}
