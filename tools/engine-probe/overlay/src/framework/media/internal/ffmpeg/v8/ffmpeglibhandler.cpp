/*
 * SPDX-License-Identifier: GPL-3.0-only
 * MuseScore-Studio-CLA-applies
 *
 * MuseScore Studio
 * Music Composition & Notation
 *
 * Copyright (C) 2025 MuseScore Limited and others
 *
 * This program is free software; you can redistribute it and/or modify
 * it under the terms of the GNU General Public License version 3 as
 * published by the Free Software Foundation.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with this program; if not, see <https://www.gnu.org/licenses/>.
 */

#include "ffmpeglibhandler.h"

#if !defined(Q_OS_WIN)
#include <dlfcn.h>
#endif

#include "io/fileinfo.h"
#include "global/dlib.h"

#include "log.h"

namespace muse::media::ffmpeg::v8 {
#define RESOLVE_FROM(lib, name) do { \
        name = reinterpret_cast<decltype(name)>(getSymbol(lib, #name)); \
        if (!name) { LOGW() << "FFmpeg: missing symbol " #name; return false; } \
} while (0)

#ifdef Q_OS_WASM
} // namespace muse::media::ffmpeg::v8

extern "C" {
#include "thirdparty/ffmpeg/v8/libavutil/imgutils.h"
#include "thirdparty/ffmpeg/v8/libavutil/mathematics.h"
#include "thirdparty/ffmpeg/v8/libavutil/mem.h"
#include "thirdparty/ffmpeg/v8/libavutil/opt.h"
}

#include <cstring>

namespace muse::media::ffmpeg::v8 {
//! parity overlay: on the web there are no DLLs: FFmpeg 8.1 and x264 are linked into the app as static
//! libraries (tools/engine-probe/build-ffmpeg.sh, overlay/src/framework/media/CMakeLists.txt), and the
//! functions the desktop looks up by name in the DLLs are looked up here, in this table.
static const char WEB_LINKED_LIBRARY[] = "linked";

#define WEB_SYMBOL(name) { #name, reinterpret_cast<void*>(&::name) }
static const struct {
    const char* name;
    void* address;
} WEB_SYMBOLS[] = {
    WEB_SYMBOL(av_rescale_q), WEB_SYMBOL(av_image_fill_arrays), WEB_SYMBOL(av_image_get_buffer_size), WEB_SYMBOL(av_opt_set_int),
    WEB_SYMBOL(av_frame_alloc), WEB_SYMBOL(av_frame_free), WEB_SYMBOL(av_malloc),
    WEB_SYMBOL(av_write_trailer), WEB_SYMBOL(av_interleaved_write_frame), WEB_SYMBOL(av_read_frame), WEB_SYMBOL(avio_open),
    WEB_SYMBOL(avio_close), WEB_SYMBOL(avformat_new_stream), WEB_SYMBOL(avformat_write_header), WEB_SYMBOL(avformat_open_input),
    WEB_SYMBOL(avformat_find_stream_info), WEB_SYMBOL(avformat_close_input), WEB_SYMBOL(avformat_free_context),
    WEB_SYMBOL(avformat_alloc_output_context2), WEB_SYMBOL(avformat_alloc_context), WEB_SYMBOL(avio_alloc_context),
    WEB_SYMBOL(avio_context_free),
    WEB_SYMBOL(av_packet_alloc), WEB_SYMBOL(av_packet_free), WEB_SYMBOL(av_packet_unref), WEB_SYMBOL(av_packet_rescale_ts),
    WEB_SYMBOL(avcodec_alloc_context3), WEB_SYMBOL(avcodec_find_encoder), WEB_SYMBOL(avcodec_find_decoder),
    WEB_SYMBOL(avcodec_free_context), WEB_SYMBOL(avcodec_open2), WEB_SYMBOL(avcodec_parameters_from_context),
    WEB_SYMBOL(avcodec_parameters_to_context), WEB_SYMBOL(avcodec_parameters_copy), WEB_SYMBOL(avcodec_send_frame),
    WEB_SYMBOL(avcodec_receive_packet), WEB_SYMBOL(avcodec_send_packet), WEB_SYMBOL(avcodec_receive_frame),
    WEB_SYMBOL(sws_getCachedContext), WEB_SYMBOL(sws_scale), WEB_SYMBOL(sws_freeContext),
};
#undef WEB_SYMBOL
#endif

void* FFmpegLibHandler::getSymbol(void* lib, const char* name) const
{
    if (!lib) {
        return nullptr;
    }
#ifdef Q_OS_WASM
    for (const auto& symbol : WEB_SYMBOLS) {
        if (std::strcmp(symbol.name, name) == 0) {
            return symbol.address;
        }
    }
    return nullptr;
#endif
    void* sym = muse::getLibFunc(lib, name);
    if (!sym) {
#if !defined(Q_OS_WIN)
        sym = dlsym(RTLD_DEFAULT, name);
#endif
    }
    return sym;
}

bool FFmpegLibHandler::loadApi()
{
    if (!m_avUtilLibrary || !m_avCodecLibrary || !m_avFormatLibrary || !m_swsScaleLibrary || !m_swResampleLibrary) {
        return false;
    }

    clearFunctions();

    // libavutil
    RESOLVE_FROM(m_avUtilLibrary, av_rescale_q);
    RESOLVE_FROM(m_avUtilLibrary, av_image_fill_arrays);
    RESOLVE_FROM(m_avUtilLibrary, av_image_get_buffer_size);
    RESOLVE_FROM(m_avUtilLibrary, av_opt_set_int);
    RESOLVE_FROM(m_avUtilLibrary, av_frame_alloc);
    RESOLVE_FROM(m_avUtilLibrary, av_frame_free);
    RESOLVE_FROM(m_avUtilLibrary, av_malloc);

    // libavformat
    RESOLVE_FROM(m_avFormatLibrary, av_write_trailer);
    RESOLVE_FROM(m_avFormatLibrary, av_interleaved_write_frame);
    RESOLVE_FROM(m_avFormatLibrary, av_read_frame);
    RESOLVE_FROM(m_avFormatLibrary, avio_open);
    RESOLVE_FROM(m_avFormatLibrary, avio_close);
    RESOLVE_FROM(m_avFormatLibrary, avformat_new_stream);
    RESOLVE_FROM(m_avFormatLibrary, avformat_write_header);
    RESOLVE_FROM(m_avFormatLibrary, avformat_open_input);
    RESOLVE_FROM(m_avFormatLibrary, avformat_find_stream_info);
    RESOLVE_FROM(m_avFormatLibrary, avformat_close_input);
    RESOLVE_FROM(m_avFormatLibrary, avformat_free_context);
    RESOLVE_FROM(m_avFormatLibrary, avformat_alloc_output_context2);
    RESOLVE_FROM(m_avFormatLibrary, avformat_alloc_context);
    RESOLVE_FROM(m_avFormatLibrary, avio_alloc_context);
    RESOLVE_FROM(m_avFormatLibrary, avio_context_free);

    // libavcodec
    RESOLVE_FROM(m_avCodecLibrary, av_packet_alloc);
    RESOLVE_FROM(m_avCodecLibrary, av_packet_free);
    RESOLVE_FROM(m_avCodecLibrary, av_packet_unref);
    RESOLVE_FROM(m_avCodecLibrary, av_packet_rescale_ts);
    RESOLVE_FROM(m_avCodecLibrary, avcodec_alloc_context3);
    RESOLVE_FROM(m_avCodecLibrary, avcodec_find_encoder);
    RESOLVE_FROM(m_avCodecLibrary, avcodec_find_decoder);
    RESOLVE_FROM(m_avCodecLibrary, avcodec_free_context);
    RESOLVE_FROM(m_avCodecLibrary, avcodec_open2);
    RESOLVE_FROM(m_avCodecLibrary, avcodec_parameters_from_context);
    RESOLVE_FROM(m_avCodecLibrary, avcodec_parameters_to_context);
    RESOLVE_FROM(m_avCodecLibrary, avcodec_parameters_copy);
    RESOLVE_FROM(m_avCodecLibrary, avcodec_send_frame);
    RESOLVE_FROM(m_avCodecLibrary, avcodec_receive_packet);
    RESOLVE_FROM(m_avCodecLibrary, avcodec_send_packet);
    RESOLVE_FROM(m_avCodecLibrary, avcodec_receive_frame);

    // libswscale
    RESOLVE_FROM(m_swsScaleLibrary, sws_getCachedContext);
    RESOLVE_FROM(m_swsScaleLibrary, sws_scale);
    RESOLVE_FROM(m_swsScaleLibrary, sws_freeContext);

    return functionsValid();
}

bool FFmpegLibHandler::loadLib(const io::path_t& avUtilPath, const io::path_t& avCodecPath, const io::path_t& avFormatPath,
                               const io::path_t& swScalePath, const io::path_t& swResamplePath)
{
    unload();

#ifdef Q_OS_WASM
    // parity overlay: linked into the app, nothing to load (see WEB_SYMBOLS)
    UNUSED(avUtilPath);
    UNUSED(avCodecPath);
    UNUSED(avFormatPath);
    UNUSED(swScalePath);
    UNUSED(swResamplePath);
    void* linked = const_cast<char*>(WEB_LINKED_LIBRARY);
    m_avUtilLibrary = m_swResampleLibrary = m_swsScaleLibrary = m_avCodecLibrary = m_avFormatLibrary = linked;
    LOGI() << "FFmpeg linked into the app";
    return true;
#endif

    // Load avutil first, then swresample, swscale, avcodec, avformat (dependency order)
    if (!tryLoadPath(m_avUtilLibrary, avUtilPath)
        || !tryLoadPath(m_swResampleLibrary, swResamplePath)
        || !tryLoadPath(m_swsScaleLibrary, swScalePath)
        || !tryLoadPath(m_avCodecLibrary, avCodecPath)
        || !tryLoadPath(m_avFormatLibrary, avFormatPath)) {
        return false;
    }

    LOGI() << "FFmpeg loaded: avutil=" << avUtilPath << ", avcodec=" << avCodecPath << ", avformat=" << avFormatPath
           << ", swscale=" << swScalePath << ", swresample=" << swResamplePath;

    return true;
}

void FFmpegLibHandler::unload()
{
    closeLib(m_avFormatLibrary);
    closeLib(m_swResampleLibrary);
    closeLib(m_swsScaleLibrary);
    closeLib(m_avCodecLibrary);
    closeLib(m_avUtilLibrary);

    clearFunctions();
}

void FFmpegLibHandler::closeLib(void*& lib)
{
    if (lib) {
#ifndef Q_OS_WASM
        muse::closeLib(lib); // parity overlay: on the web nothing was loaded
#endif
        lib = nullptr;
    }
}

bool FFmpegLibHandler::tryLoadPath(void*& lib, const io::path_t& fullPath)
{
    if (!io::FileInfo::exists(fullPath)) {
        return false;
    }

    void* loaded = muse::loadLib(fullPath);
    if (loaded) {
        lib = loaded;
        return true;
    }

    return false;
}

bool FFmpegLibHandler::functionsValid() const
{
    return av_rescale_q
           && av_image_fill_arrays && av_image_get_buffer_size
           && av_opt_set_int
           && avformat_new_stream
           && avformat_write_header && av_write_trailer
           && avio_open && avio_close && av_interleaved_write_frame
           && avformat_open_input && avformat_find_stream_info
           && avformat_close_input && avformat_free_context
           && avformat_alloc_output_context2 && av_read_frame
           && avformat_alloc_context && avio_alloc_context && avio_context_free
           && avcodec_alloc_context3 && avcodec_find_encoder && avcodec_find_decoder && avcodec_free_context
           && avcodec_open2 && avcodec_parameters_from_context && avcodec_parameters_to_context && avcodec_parameters_copy
           && avcodec_send_frame && avcodec_receive_packet && avcodec_send_packet && avcodec_receive_frame
           && av_frame_alloc && av_frame_free
           && av_packet_alloc && av_packet_free && av_packet_unref && av_packet_rescale_ts
           && av_malloc
           && sws_getCachedContext && sws_scale && sws_freeContext;
}

void FFmpegLibHandler::clearFunctions()
{
    av_rescale_q = nullptr;
    av_image_fill_arrays = nullptr;
    av_image_get_buffer_size = nullptr;
    av_opt_set_int = nullptr;
    av_malloc = nullptr;
    avformat_new_stream = nullptr;
    avformat_write_header = nullptr;
    av_write_trailer = nullptr;
    avio_open = nullptr;
    avio_close = nullptr;
    av_interleaved_write_frame = nullptr;
    avformat_open_input = nullptr;
    avformat_find_stream_info = nullptr;
    avformat_close_input = nullptr;
    avformat_free_context = nullptr;
    avformat_alloc_output_context2 = nullptr;
    av_read_frame = nullptr;
    avformat_alloc_context = nullptr;
    avio_alloc_context = nullptr;
    avio_context_free = nullptr;
    avcodec_alloc_context3 = nullptr;
    avcodec_find_encoder = nullptr;
    avcodec_find_decoder = nullptr;
    avcodec_free_context = nullptr;
    avcodec_open2 = nullptr;
    avcodec_parameters_from_context = nullptr;
    avcodec_parameters_to_context = nullptr;
    avcodec_parameters_copy = nullptr;
    avcodec_send_frame = nullptr;
    avcodec_receive_packet = nullptr;
    avcodec_send_packet = nullptr;
    avcodec_receive_frame = nullptr;
    av_frame_alloc = nullptr;
    av_frame_free = nullptr;
    av_packet_alloc = nullptr;
    av_packet_free = nullptr;
    av_packet_unref = nullptr;
    av_packet_rescale_ts = nullptr;
    sws_getCachedContext = nullptr;
    sws_scale = nullptr;
    sws_freeContext = nullptr;
}
}
