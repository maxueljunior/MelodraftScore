/*
 * SPDX-License-Identifier: GPL-3.0-only
 * MuseScore-Studio-CLA-applies
 *
 * MuseScore Studio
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
#include "abstractaudiowriter.h"

#include <QCoreApplication>
#include <QFile>
#include <QFileInfo>
#include <QThread>

#include "global/containers.h"

#include "log.h"

#ifdef Q_OS_WASM
#include <emscripten/bind.h>
#include <emscripten/val.h>

#include "global/io/file.h"
#endif

using namespace muse;
using namespace muse::audio;
using namespace mu::iex::audioexport;
using namespace mu::project;
using namespace mu::notation;

#ifdef Q_OS_WASM
//! parity overlay: on the web the engine runs in the AudioWorklet, with a file system of its own. It
//! writes the file there and sends the bytes back on the RPC port, just before it answers
//! SaveSoundTrack (engineplayback.cpp); the page hands them here (muimpl.js), and they go into the
//! app's file system, where the desktop's engine would have written them. Only the file of the export
//! under way is kept: one that an export already given up on sends late is dropped.
static std::string s_audioExportPath;
// Which export the engine's answers are for: one given up on (abort) answers late, and is ignored
static int s_audioExportGeneration = 0;

static void onExportedAudioFile(std::string path, bool ok, emscripten::val bytes)
{
    if (path != s_audioExportPath) {
        LOGW() << "dropped an exported audio file nobody waits for: " << path;
        return;
    }

    if (!ok) {
        LOGE() << "the audio engine could not write " << path;
        return;
    }

    ByteArray data(bytes["length"].as<size_t>());
    emscripten::val(emscripten::typed_memory_view(data.size(), data.data())).call<void>("set", bytes);

    Ret ret = io::File::writeFile(io::path_t(path), data);
    LOGI() << "exported audio file from the engine: " << path << ", " << data.size() << " bytes, " << ret.toString();
}

EMSCRIPTEN_BINDINGS(ParityAudioExport) {
    emscripten::function("parityExportedAudioFile", &onExportedAudioFile);
}
#endif

std::vector<INotationWriter::UnitType> AbstractAudioWriter::supportedUnitTypes() const
{
    return { UnitType::PER_PART };
}

bool AbstractAudioWriter::supportsUnitType(UnitType unitType) const
{
    std::vector<UnitType> unitTypes = supportedUnitTypes();
    return std::find(unitTypes.cbegin(), unitTypes.cend(), unitType) != unitTypes.cend();
}

Ret AbstractAudioWriter::write(INotationPtr, io::IODevice&, const Options& options)
{
    IF_ASSERT_FAILED(unitTypeFromOptions(options) != UnitType::MULTI_PART) {
        return Ret(Ret::Code::NotSupported);
    }

    if (supportsUnitType(muse::value(options, OptionKey::UNIT_TYPE, Val(UnitType::PER_PAGE)).toEnum<UnitType>())) {
        NOT_IMPLEMENTED;
        return Ret(Ret::Code::NotImplemented);
    }

    NOT_SUPPORTED;
    return Ret(Ret::Code::NotSupported);
}

Ret AbstractAudioWriter::writeList(const INotationPtrList&, io::IODevice&, const Options& options)
{
    IF_ASSERT_FAILED(unitTypeFromOptions(options) == UnitType::MULTI_PART) {
        return Ret(Ret::Code::NotSupported);
    }

    if (supportsUnitType(muse::value(options, OptionKey::UNIT_TYPE, Val(UnitType::PER_PAGE)).toEnum<UnitType>())) {
        NOT_IMPLEMENTED;
        return Ret(Ret::Code::NotImplemented);
    }

    NOT_SUPPORTED;
    return Ret(Ret::Code::NotSupported);
}

void AbstractAudioWriter::abort()
{
#ifdef Q_OS_WASM
    //! parity overlay: an export still waiting for the audio to start doesn't start; a file the engine
    //! sends after this is dropped (onExportedAudioFile)
    startAudioController()->isAudioStartedChanged().disconnect(this);
    if (!s_audioExportPath.empty()) {
        // The engine finishes the file it is writing before it hears this, and answers then: the app
        // goes back to the score now, not then, and that answer is ignored
        s_audioExportPath.clear();
        ++s_audioExportGeneration;
        playbackController()->setIsExportingAudio(false);
        playbackController()->setNotation(globalContext()->currentNotation());
    }
#endif
    playback()->abortSavingAllSoundTracks();
    m_writeRet = make_ret(Ret::Code::Cancel);
    m_isCompleted = true;
}

muse::Progress* AbstractAudioWriter::progress()
{
    return &m_progress;
}

Ret AbstractAudioWriter::doWriteAndWait(INotationPtr notation,
                                        io::IODevice& destinationDevice,
                                        const SoundTrackFormat& format,
                                        const Options& options)
{
    //!Note Temporary workaround, since QIODevice is the alias for QIODevice, which falls with SIGSEGV
    //!     on any call from background thread. Once we have our own implementation of QIODevice
    //!     we can pass QIODevice directly into IPlayback::IAudioOutput::saveSoundTrack

    QString path = QString::fromStdString(destinationDevice.meta("file_path"));
    IF_ASSERT_FAILED(!path.isEmpty()) {
        return make_ret(Ret::Code::InternalError);
    }

#ifdef Q_OS_WASM
    //! parity overlay: the desktop waits here, running the event loop, until the audio has started and
    //! then until the export is done. A page can't: the engine's messages reach the app only after it
    //! returns. So on the web this always returns at once, as with WAIT_FOR_COMPLETION off (what the
    //! desktop's video export uses), and the end comes through progress()->finished(), which
    //! ExportProjectScenario::exportScores waits for. The audio starts on the user's first press or
    //! key, once the sound font is in the engine (muimpl.js); if it hasn't yet, the export starts then.
    {
        m_isCompleted = false;
        m_writeRet = muse::Ret();

        SoundTrackFormat actualFormat = format;

        double leadingSilenceSec = muse::value(options, OptionKey::LEADING_SILENCE_SEC, Val(0.0)).toDouble();
        actualFormat.leadingSilenceDuration = std::isfinite(leadingSilenceSec)
                                              ? static_cast<msecs_t>(leadingSilenceSec * 1000000.0) : 0;

        double trailingSilenceSec = muse::value(options, OptionKey::TRAILING_SILENCE_SEC, Val(0.0)).toDouble();
        actualFormat.trailingSilenceDuration = std::isfinite(trailingSilenceSec)
                                               ? static_cast<msecs_t>(trailingSilenceSec * 1000000.0) : 0;

        s_audioExportPath = path.toStdString();
        ++s_audioExportGeneration;

        auto start = [this, notation, path, actualFormat]() {
            playbackController()->setNotation(notation);
            playbackController()->setIsExportingAudio(true);
            doWrite(path, actualFormat);
        };

        if (startAudioController()->isAudioStarted()) {
            start();
        } else {
            LOGI() << "the audio hasn't started yet: the export starts with it";
            startAudioController()->isAudioStartedChanged().onReceive(this, [this, start](bool started) {
                if (!started) {
                    return;
                }
                startAudioController()->isAudioStartedChanged().disconnect(this);
                start();
            });
        }

        return muse::make_ok();
    }
#endif

    //! NOTE Waiting for the audio system to start if it is not already running
    while (!startAudioController()->isAudioStarted()) {
        application()->processEvents();
        QThread::yieldCurrentThread();
    }

    m_isCompleted = false;
    m_writeRet = muse::Ret();

    playbackController()->setNotation(notation);
    playbackController()->setIsExportingAudio(true);

    SoundTrackFormat actualFormat = format;

    double leadingSilenceSec = muse::value(options, OptionKey::LEADING_SILENCE_SEC, Val(0.0)).toDouble();
    actualFormat.leadingSilenceDuration = std::isfinite(leadingSilenceSec)
                                          ? static_cast<msecs_t>(leadingSilenceSec * 1000000.0) : 0;

    double trailingSilenceSec = muse::value(options, OptionKey::TRAILING_SILENCE_SEC, Val(0.0)).toDouble();
    actualFormat.trailingSilenceDuration = std::isfinite(trailingSilenceSec)
                                           ? static_cast<msecs_t>(trailingSilenceSec * 1000000.0) : 0;

    doWrite(path, actualFormat);

    bool waitForCompletion = muse::value(options, OptionKey::WAIT_FOR_COMPLETION, Val(true)).toBool();
    if (waitForCompletion) {
        while (!m_isCompleted) {
            application()->processEvents();
            QThread::yieldCurrentThread();
        }
    }

    return m_writeRet;
}

void AbstractAudioWriter::doWrite(const QString& path, const SoundTrackFormat& format)
{
    const std::string processingOnlineSoundsMsg = trc("iex_audio", "Processing online sounds…");

    auto restoreState = [this]() {
        playbackController()->setIsExportingAudio(false);
        playbackController()->setNotation(globalContext()->currentNotation());
    };

    auto sendProgress = [this, processingOnlineSoundsMsg](int64_t current, int64_t total, SaveSoundTrackStage stage) {
        switch (stage) {
        case SaveSoundTrackStage::ProcessingOnlineSounds:
            m_progress.progress(current, total, processingOnlineSoundsMsg);
            break;
        case SaveSoundTrackStage::WritingSoundTrack:
        case SaveSoundTrackStage::Unknown:
            m_progress.progress(current, total);
            break;
        }
    };

#ifdef Q_OS_WASM
    const int generation = s_audioExportGeneration;
    auto isStale = [generation]() { return generation != s_audioExportGeneration; };
#else
    auto isStale = []() { return false; };
#endif

    playback()->sequenceIdList()
    .onResolve(this, [this, path, format, sendProgress, restoreState, isStale](const TrackSequenceIdList& sequenceIdList) {
        if (isStale()) {
            return; // parity overlay: given up on before it started
        }
        m_progress.start();

        for (const TrackSequenceId sequenceId : sequenceIdList) {
            playback()->saveSoundTrackProgressChanged(sequenceId)
            .onReceive(this, [sendProgress](int64_t current, int64_t total, SaveSoundTrackStage stage) {
                sendProgress(current, total, stage);
            });

            playback()->saveSoundTrack(sequenceId, muse::io::path_t(path), std::move(format))
            .onResolve(this, [this, path, sequenceId, restoreState, isStale](const bool /*result*/) {
                if (isStale()) {
                    LOGI() << "an export given up on is done: " << path; // parity overlay
                    playback()->saveSoundTrackProgressChanged(sequenceId).disconnect(this);
                    return;
                }
                LOGI() << "Successfully saved sound track by path: " << path;
                m_writeRet = muse::make_ok();
                m_isCompleted = true;
                m_progress.finish(muse::make_ok());
                playback()->saveSoundTrackProgressChanged(sequenceId).disconnect(this);

                restoreState();
            })
            .onReject(this, [this, sequenceId, restoreState, isStale](int errorCode, const std::string& msg) {
                if (isStale()) {
                    playback()->saveSoundTrackProgressChanged(sequenceId).disconnect(this); // parity overlay
                    return;
                }
                m_writeRet = Ret(errorCode, msg);
                m_isCompleted = true;
                m_progress.finish(make_ret(errorCode, msg));
                playback()->saveSoundTrackProgressChanged(sequenceId).disconnect(this);

                restoreState();
            });
        }
    })
    .onReject(this, [this, restoreState, isStale](int errorCode, const std::string& msg) {
        LOGE() << "errorCode: " << errorCode << ", " << msg;
        if (isStale()) {
            return; // parity overlay
        }
        m_isCompleted = true;
#ifdef Q_OS_WASM
        m_writeRet = Ret(errorCode, msg);
        m_progress.finish(make_ret(errorCode, msg)); // parity overlay: on the web the export waits for this
#endif

        restoreState();
    });
}

INotationWriter::UnitType AbstractAudioWriter::unitTypeFromOptions(const Options& options) const
{
    std::vector<UnitType> supported = supportedUnitTypes();
    IF_ASSERT_FAILED(!supported.empty()) {
        return UnitType::PER_PART;
    }

    UnitType defaultUnitType = supported.front();
    UnitType unitType = muse::value(options, OptionKey::UNIT_TYPE, Val(defaultUnitType)).toEnum<UnitType>();
    if (!supportsUnitType(unitType)) {
        return defaultUnitType;
    }

    return unitType;
}
