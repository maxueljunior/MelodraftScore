# SPDX-License-Identifier: GPL-3.0-only
# MuseScore-Studio-CLA-applies
#
# MuseScore Studio
# Music Composition & Notation
#
# Copyright (C) 2025 MuseScore Limited and others
#
# This program is free software: you can redistribute it and/or modify
# it under the terms of the GNU General Public License version 3 as
# published by the Free Software Foundation.
#
# This program is distributed in the hope that it will be useful,
# but WITHOUT ANY WARRANTY; without even the implied warranty of
# MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
# GNU General Public License for more details.
#
# You should have received a copy of the GNU General Public License
# along with this program.  If not, see <https://www.gnu.org/licenses/>.

muse_create_module(muse_media ALIAS muse::media NO_PCH NO_UNITY)

target_sources(muse_media PRIVATE
    mediamodule.cpp
    mediamodule.h
    mediatypes.h
    imediaconfiguration.h

    ivideoencoder.h
    ivideoencoderresolver.h

    internal/mediaconfiguration.cpp
    internal/videoencoderresolver.cpp
    internal/mediaconfiguration.h
    internal/videoencoderresolver.h

    internal/ffmpegutils.cpp
    internal/ffmpegutils.h

    internal/ffmpeg/v8/ffmpeglibhandler.cpp
    internal/ffmpeg/v8/ffmpeglibhandler.h
    internal/ffmpeg/v8/videoencoder.cpp
    internal/ffmpeg/v8/videoencoder.h

    internal/ffmpeg/v7/ffmpeglibhandler.cpp
    internal/ffmpeg/v7/ffmpeglibhandler.h
    internal/ffmpeg/v7/videoencoder.cpp
    internal/ffmpeg/v7/videoencoder.h

    internal/ffmpeg/v6/ffmpeglibhandler.cpp
    internal/ffmpeg/v6/ffmpeglibhandler.h
    internal/ffmpeg/v6/videoencoder.cpp
    internal/ffmpeg/v6/videoencoder.h

    internal/ffmpeg/v5/ffmpeglibhandler.cpp
    internal/ffmpeg/v5/ffmpeglibhandler.h
    internal/ffmpeg/v5/videoencoder.cpp
    internal/ffmpeg/v5/videoencoder.h

    internal/ffmpeg/v4/ffmpeglibhandler.cpp
    internal/ffmpeg/v4/ffmpeglibhandler.h
    internal/ffmpeg/v4/videoencoder.cpp
    internal/ffmpeg/v4/videoencoder.h
)

set_source_files_properties(
    internal/ffmpeg/v8/ffmpeglibhandler.cpp
    internal/ffmpeg/v8/videoencoder.cpp
    PROPERTIES INCLUDE_DIRECTORIES "${CMAKE_CURRENT_SOURCE_DIR}/thirdparty/ffmpeg/v8"
)

set_source_files_properties(
    internal/ffmpeg/v7/ffmpeglibhandler.cpp
    internal/ffmpeg/v7/videoencoder.cpp
    PROPERTIES INCLUDE_DIRECTORIES "${CMAKE_CURRENT_SOURCE_DIR}/thirdparty/ffmpeg/v7"
)

set_source_files_properties(
    internal/ffmpeg/v6/ffmpeglibhandler.cpp
    internal/ffmpeg/v6/videoencoder.cpp
    PROPERTIES INCLUDE_DIRECTORIES "${CMAKE_CURRENT_SOURCE_DIR}/thirdparty/ffmpeg/v6"
)

set_source_files_properties(
    internal/ffmpeg/v5/ffmpeglibhandler.cpp
    internal/ffmpeg/v5/videoencoder.cpp
    PROPERTIES INCLUDE_DIRECTORIES "${CMAKE_CURRENT_SOURCE_DIR}/thirdparty/ffmpeg/v5"
)

set_source_files_properties(
    internal/ffmpeg/v4/ffmpeglibhandler.cpp
    internal/ffmpeg/v4/videoencoder.cpp
    PROPERTIES INCLUDE_DIRECTORIES "${CMAKE_CURRENT_SOURCE_DIR}/thirdparty/ffmpeg/v4"
)

# parity overlay: on the web there are no FFmpeg DLLs to load. The site brings FFmpeg 8.1 and x264 as
# static libraries (tools/engine-probe/build-ffmpeg.sh), and the "v8" code calls them directly
# (internal/ffmpeg/v8/ffmpeglibhandler.cpp, internal/videoencoderresolver.cpp).
if (OS_IS_WASM)
    set(MUSE_FFMPEG_WASM_PREFIX "/work/ffmpeg-wasm/prefix" CACHE PATH "FFmpeg and x264 built for WebAssembly")
    target_link_libraries(muse_media PRIVATE
        ${MUSE_FFMPEG_WASM_PREFIX}/lib/libavformat.a
        ${MUSE_FFMPEG_WASM_PREFIX}/lib/libavcodec.a
        ${MUSE_FFMPEG_WASM_PREFIX}/lib/libswscale.a
        ${MUSE_FFMPEG_WASM_PREFIX}/lib/libswresample.a
        ${MUSE_FFMPEG_WASM_PREFIX}/lib/libavutil.a
        ${MUSE_FFMPEG_WASM_PREFIX}/lib/libx264.a
    )
endif()
