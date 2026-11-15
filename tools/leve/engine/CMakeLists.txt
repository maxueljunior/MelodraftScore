# The light version's engine: MuseScore Studio's engraving code without Qt, for WebAssembly.
# Based on upstream's tools/check_build_without_qt. Configure with:
#   emcmake cmake <this dir> -GNinja -DMU_ROOT=<MuseScore v4.7.6 source> -DHARFBUZZ_SRC=<dir with harfbuzz's CMakeLists.txt>
cmake_minimum_required(VERSION 3.16)

project(leve_engine LANGUAGES C CXX)

if (NOT MU_ROOT OR NOT HARFBUZZ_SRC)
    message(FATAL_ERROR "Pass -DMU_ROOT and -DHARFBUZZ_SRC (see tools/leve/setup.sh)")
endif()

set(CMAKE_INCLUDE_CURRENT_DIR ON)
set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_POSITION_INDEPENDENT_CODE ON)

set(MUSE_FRAMEWORK_PATH ${MU_ROOT})
set(CMAKE_MODULE_PATH
    ${MU_ROOT}/buildscripts
    ${MU_ROOT}/buildscripts/cmake
    ${MU_ROOT}/src/framework/cmake
    ${CMAKE_MODULE_PATH}
)

include(SetupBuildEnvironment)
include(GetPlatformInfo)

include_directories(${MU_ROOT}/thirdparty/dtl)
set(THIRDPARTY_DIR ${MU_ROOT}/thirdparty)

set(MUSE_QT_SUPPORT OFF)
include(${MU_ROOT}/src/framework/cmake/MuseSetupConfiguration.cmake)

set(GLOBAL_NO_INTERNAL ON)
add_subdirectory(${MU_ROOT}/src/framework/global global)

set(DRAW_NO_INTERNAL ON)
add_subdirectory(${MU_ROOT}/src/framework/draw draw)

set(ENGRAVING_NO_INTERNAL ON)
set(ENGRAVING_NO_ACCESSIBILITY ON)
add_subdirectory(${MU_ROOT}/src/engraving engraving)

# MuseScore's own MusicXML code, without Qt. For now only the export is called (leve_export_musicxml),
# to compare the engine's layout with files exported by the desktop app.
set(MUSICXML_NO_INTERNAL ON)
add_subdirectory(${MU_ROOT}/src/importexport/musicxml musicxml)

# Fonts: FreeType and HarfBuzz, the libraries Qt measures text with in the desktop app (levefontprovider.cpp).
add_subdirectory(${MU_ROOT}/src/framework/draw/thirdparty/freetype freetype)
add_subdirectory(${HARFBUZZ_SRC} harfbuzz)

set(DRAW_INTERNAL ${MU_ROOT}/src/framework/draw/internal)
set(ENGRAVING_INTERNAL ${MU_ROOT}/src/engraving/internal)

add_executable(leve_engine
    main.cpp
    posixfilesystem.cpp
    posixfilesystem.h
    leveconfiguration.h
    leveapplication.h
    levemusicxmlconfiguration.h
    levefontprovider.cpp
    levefontprovider.h

    ${DRAW_INTERNAL}/fontsdatabase.cpp

    ${ENGRAVING_INTERNAL}/engravingfont.cpp
    ${ENGRAVING_INTERNAL}/engravingfontsprovider.cpp
)

target_include_directories(leve_engine PRIVATE
    ${MU_ROOT}
    ${MU_ROOT}/src
    ${MU_ROOT}/src/framework
    ${MU_ROOT}/src/framework/global
    ${MU_ROOT}/src/framework/draw
    ${MU_ROOT}/src/engraving
    ${MU_ROOT}/src/engraving/infrastructure
    ${FREETYPE_INCLUDE_DIRS}
    ${HARFBUZZ_SRC}/harfbuzz/src
)

target_link_libraries(leve_engine
    muse::global
    muse::draw
    engraving
    iex_musicxml
    freetype
    harfbuzz
)

set(LEVE_LINK_FLAGS
    "-sUSE_ZLIB=1"
    "-sALLOW_MEMORY_GROWTH=1"
    "-sMODULARIZE=1"
    "-sEXPORT_ES6=1"
    "-sEXPORT_NAME=createLeveEngine"
    "-sENVIRONMENT=web,worker,node"
    "-sFORCE_FILESYSTEM=1"
    "-sEXPORTED_RUNTIME_METHODS=FS,ccall,UTF8ToString,HEAPU8"
    "-sEXPORTED_FUNCTIONS=_main,_leve_init,_leve_open,_leve_page_count,_leve_page_json,_leve_export_musicxml,_leve_font_file,_leve_free,_malloc,_free"
    "-sSTACK_SIZE=1048576"
)
string(REPLACE ";" " " LEVE_LINK_FLAGS "${LEVE_LINK_FLAGS}")
set_target_properties(leve_engine PROPERTIES
    LINK_FLAGS "${LEVE_LINK_FLAGS}"
    # Upstream's build setup sends executables into its own source tree; keep ours in the build folder.
    RUNTIME_OUTPUT_DIRECTORY ${CMAKE_BINARY_DIR}
)
