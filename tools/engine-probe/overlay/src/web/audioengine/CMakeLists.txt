# SPDX-License-Identifier: GPL-3.0-only
# MuseScore-Studio-CLA-applies
#
# MuseScore Studio
# Music Composition & Notation
#
# Copyright (C) 2021-2025 MuseScore Limited and others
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

cmake_minimum_required(VERSION 3.22)

project(MuseAudio LANGUAGES C CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

option(MUSE_MODULE_AUDIO_WORKER "Enable audio worker" OFF)
option(MUSE_FIX_MUSEAUDIO_FILENAME "Fix MuseAudio.js file name" OFF)

# src/web/audioengine
set(MU_ROOT ${CMAKE_CURRENT_LIST_DIR}/../../..)
set(MUSE_FRAMEWORK_PATH ${MU_ROOT})
set(MUSE_FRAMEWORK_SRC_PATH ${MU_ROOT}/src/framework)

if (NOT EXISTS ${MU_ROOT}/buildscripts)
    message(FATAL_ERROR "not root: ${MU_ROOT}")
endif()

set(CMAKE_MODULE_PATH
    ${MU_ROOT}
    ${MU_ROOT}/buildscripts
    ${MU_ROOT}/buildscripts/cmake
    ${MU_ROOT}/src/framework/cmake
    ${CMAKE_MODULE_PATH}
    )


include(MuseCreateModule)
include(SetupCompileWarnings)
include(GetBuildType)
# parity overlay: sets OS_IS_WASM, which the audio CMakeLists use to pick the web sources
include(GetPlatformInfo)

set(CMAKE_RUNTIME_OUTPUT_DIRECTORY ${MU_ROOT}/build.artifacts)

set(EMCC_COMPILE_FLAGS "-s USE_ZLIB=1 -O2")
set(CMAKE_CXX_FLAGS "${CMAKE_CXX_FLAGS} ${EMCC_COMPILE_FLAGS}")

if (BUILD_IS_DEBUG)
    set(EMCC_LINKER_FLAGS -O0)
else()
    set(EMCC_LINKER_FLAGS -Os)
endif()

# parity overlay: upstream sets these after add_subdirectory, so the audio libraries
# were compiled without NO_QT_SUPPORT and looked for Qt headers.
# The engine runs inside the AudioWorklet and is driven by its callback (mode 2, as in the app).
set(MUSE_MODULE_AUDIO_WORKMODE 2)
add_definitions(-DNO_QT_SUPPORT)
add_definitions(-DQ_OS_WASM)
set(GLOBAL_NO_INTERNAL ON)
# parity overlay: File > Export of audio (MP3, WAV, OGG, FLAC, AAC). On the web the engine renders and
# encodes the audio here, in the AudioWorklet, as the desktop's engine does in its own thread; the
# encoders (lame, opus/opusenc, flac, fdk-aac) are built from the same sources as on the desktop.
set(MUSE_MODULE_AUDIO_EXPORT ON)

configure_file(${MU_ROOT}/src/framework/cmake/muse_framework_config.h.in muse_framework_config.h )

set(AUDIO_ROOT ${MU_ROOT}/src/framework/audio)
add_subdirectory(${AUDIO_ROOT}/common common)
set(WEBWORKER_FACADE_MODE OFF)
add_subdirectory(${AUDIO_ROOT}/engine engine)

add_executable(MuseAudio
    ${CMAKE_CURRENT_LIST_DIR}/engine_export.cpp
    ${CMAKE_CURRENT_LIST_DIR}/webaudioengine.cpp
    ${CMAKE_CURRENT_LIST_DIR}/webaudioengine.h
    # parity overlay (item 2e4b): the MIDI output port of the engine (the notes FluidSynth plays, for the page)
    ${CMAKE_CURRENT_LIST_DIR}/webenginemidioutport.cpp
    ${CMAKE_CURRENT_LIST_DIR}/webenginemidioutport.h

    ${AUDIO_ROOT}/driver/platform/web/webaudiochannel.cpp
    ${AUDIO_ROOT}/driver/platform/web/webaudiochannel.h
)

# parity overlay: upstream links before add_executable, which CMake rejects
target_link_libraries(MuseAudio PRIVATE muse_audio_common muse_audio_engine)

target_include_directories(MuseAudio PRIVATE
    ${PROJECT_BINARY_DIR}
    ${CMAKE_CURRENT_BINARY_DIR}

    ${PROJECT_SOURCE_DIR}/src

    ${MUSE_FRAMEWORK_PATH}
    ${MUSE_FRAMEWORK_PATH}/framework
    ${MUSE_FRAMEWORK_PATH}/framework/global
    ${MUSE_FRAMEWORK_PATH}/framework/audio

    # compat
    ${MUSE_FRAMEWORK_PATH}/src
    ${MUSE_FRAMEWORK_PATH}/src/framework
    ${MUSE_FRAMEWORK_PATH}/src/framework/global
    ${MUSE_FRAMEWORK_PATH}/src/framework/audio
    # end compat
)


add_subdirectory(${MU_ROOT}/src/framework/global global)

target_link_libraries(MuseAudio PRIVATE
    embind
    muse::global
)

#set_target_properties(MuseAudio PROPERTIES OUTPUT_NAME "MuseAudio.wasm")
#target_link_options(MuseAudio PRIVATE "SHELL:-o MuseAudio.wasm")
target_link_options(MuseAudio PRIVATE ${EMCC_LINKER_FLAGS})
target_link_options(MuseAudio PRIVATE "SHELL:-s EXPORT_NAME=MuseAudio_entry")
target_link_options(MuseAudio PRIVATE "SHELL:-s MODULARIZE=1")
target_link_options(MuseAudio PRIVATE "SHELL:-s FETCH=1")
target_link_options(MuseAudio PRIVATE "SHELL:-s INITIAL_MEMORY=50MB")
target_link_options(MuseAudio PRIVATE "SHELL:-s ALLOW_MEMORY_GROWTH=1")
# parity overlay: the audio export's encoders keep large arrays on the stack (opus uses variable length
# arrays). Emscripten's default stack is 64 KB, and an OGG export overran it, corrupted the engine's
# memory and stopped it ("memory access out of bounds"). 5 MB is Emscripten's old default; a desktop
# thread has at least 1 MB.
target_link_options(MuseAudio PRIVATE "SHELL:-s STACK_SIZE=5MB")
# parity overlay: audio_worklet_processor.js reads the samples through MuseAudio.HEAPU8, which
# Emscripten 4 no longer exports by default (the app needed the same fix in SetupQt6.cmake)
# FS, _addSoundFont and _soundFontFileReady: the page hands the sound font to the engine and writes
# it into the engine's file system (audio_worklet_processor.js, soundfontrepository.cpp)
# _setMidiOutputConnected (item 2e4b): the page says whether the app has a MIDI output open (webenginemidioutport.cpp)
target_link_options(MuseAudio PRIVATE "SHELL:-s EXPORTED_RUNTIME_METHODS=ccall,cwrap,HEAPU8,FS")
target_link_options(MuseAudio PRIVATE "SHELL:-s EXPORTED_FUNCTIONS=[_main,_malloc,_free,_Init,_process,_addSoundFont,_soundFontFileReady,_setMidiOutputConnected]")

if (MUSE_MODULE_AUDIO_WORKER)
    target_link_options(MuseAudio PRIVATE "SHELL:-s ENVIRONMENT=worker")
else()
    target_link_options(MuseAudio PRIVATE "SHELL:-s ENVIRONMENT=shell")
    target_link_options(MuseAudio PRIVATE "SHELL:-s BINARYEN_ASYNC_COMPILATION=0")
    target_link_options(MuseAudio PRIVATE "SHELL:-s SINGLE_FILE=1")
   # target_link_options(MuseAudio PRIVATE "SHELL:-s EXPORT_ES6=1")
endif()


if (MUSE_FIX_MUSEAUDIO_FILENAME)
    add_custom_command(
        TARGET MuseAudio POST_BUILD
        COMMAND ${CMAKE_COMMAND} -E rename
                "${CMAKE_RUNTIME_OUTPUT_DIRECTORY}/MuseAudio"
                "${CMAKE_RUNTIME_OUTPUT_DIRECTORY}/MuseAudio.js"
        COMMENT "Fix output js file name"
    )
endif()
