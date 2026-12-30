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
# The playback events (src/engraving/playback: PlaybackModel), for leveplayback.cpp
set(MUE_BUILD_ENGRAVING_PLAYBACK ON)
add_subdirectory(${MU_ROOT}/src/engraving engraving)

# MuseScore's own MusicXML code, without Qt: the import (leve_open) and the export (leve_export_musicxml).
set(MUSICXML_NO_INTERNAL ON)
add_subdirectory(${MU_ROOT}/src/importexport/musicxml musicxml)

# The other importers the desktop app opens files with, as they are (src/importexport/<format>).
# Guitar Pro and TablEdit build as upstream modules. MEI's module file also registers its writer, which needs
# the notation module (Qt), so only its import and export sources are built here, from the list in its
# CMakeLists.txt (the exporter itself has no Qt; leve_export calls it as MeiWriter::write does).
set(IEX ${MU_ROOT}/src/importexport)
add_subdirectory(${IEX}/guitarpro guitarpro)
add_subdirectory(${IEX}/tabledit tabledit)
target_link_libraries(iex_tabledit PRIVATE engraving)

muse_create_module(leve_iex_mei)
target_sources(leve_iex_mei PRIVATE
    ${IEX}/mei/internal/meiconverter.cpp
    ${IEX}/mei/internal/meiimporter.cpp
    ${IEX}/mei/internal/meiexporter.cpp
    ${IEX}/mei/thirdparty/libmei/att.cpp
    ${IEX}/mei/thirdparty/libmei/attconverter.cpp
    ${IEX}/mei/thirdparty/libmei/atts_cmn.cpp
    ${IEX}/mei/thirdparty/libmei/atts_cmnornaments.cpp
    ${IEX}/mei/thirdparty/libmei/atts_externalsymbols.cpp
    ${IEX}/mei/thirdparty/libmei/atts_fingering.cpp
    ${IEX}/mei/thirdparty/libmei/atts_gestural.cpp
    ${IEX}/mei/thirdparty/libmei/atts_harmony.cpp
    ${IEX}/mei/thirdparty/libmei/atts_midi.cpp
    ${IEX}/mei/thirdparty/libmei/atts_shared.cpp
    ${IEX}/mei/thirdparty/libmei/atts_stringtab.cpp
    ${IEX}/mei/thirdparty/libmei/atts_visual.cpp
    ${IEX}/mei/thirdparty/libmei/cmn.cpp
    ${IEX}/mei/thirdparty/libmei/cmnornaments.cpp
    ${IEX}/mei/thirdparty/libmei/fingering.cpp
    ${IEX}/mei/thirdparty/libmei/harmony.cpp
    ${IEX}/mei/thirdparty/libmei/lyrics.cpp
    ${IEX}/mei/thirdparty/libmei/midi.cpp
    ${IEX}/mei/thirdparty/libmei/shared.cpp
)
target_include_directories(leve_iex_mei PRIVATE
    ${MU_ROOT}/src
    ${IEX}/mei
    ${IEX}/mei/internal
    ${MU_ROOT}/src/framework/global/thirdparty/pugixml
)
target_link_libraries(leve_iex_mei PRIVATE engraving)

# MNX export and import (items L6d, L4c): MuseScore's exporter, importer and reader, and the mnxdom library its
# CMakeLists.txt fetches (the same commit), with nlohmann's JSON 3.12.0 and the JSON schema validator that mnxdom
# fetches (the import validates each file against the MNX schema mnxdom embeds); tools/leve/setup.sh downloads
# them into .cache/leve/deps. The writer is levemnx.cpp (NotationMnxWriter::write without the notation module).
# Not built: the module file and its configuration, which keep the settings in Qt's settings (leveimportconfiguration.h
# has them).
# C++ exceptions: the import validates and reports a broken file with them (NotationMnxReader catches what mnxdom,
# nlohmann's JSON and the importer throw, and so does the writer), and the rest of the engine is built without them.
# So this module alone is built with WebAssembly exceptions (-fwasm-exceptions, linked below), as the desktop app
# runs it; what it throws is caught in it. Frames of the rest of the engine that an exception crosses on its way do
# not run their destructors (in the WebAssembly engine, unwinding through them is defined).
if (NOT LEVE_DEPS)
    get_filename_component(LEVE_DEPS ${MU_ROOT}/../deps ABSOLUTE)
endif()
muse_create_module(leve_iex_mnx)
set(LEVE_JSV ${LEVE_DEPS}/json-schema-validator/src)
target_sources(leve_iex_mnx PRIVATE
    ${IEX}/mnx/internal/export/mnxexportglobal.cpp
    ${IEX}/mnx/internal/export/mnxexportlayouts.cpp
    ${IEX}/mnx/internal/export/mnxexportparts.cpp
    ${IEX}/mnx/internal/export/mnxexportsequences.cpp
    ${IEX}/mnx/internal/export/mnxexporter.cpp
    ${IEX}/mnx/internal/import/mnximporter.cpp
    ${IEX}/mnx/internal/import/mnximportmarkings.cpp
    ${IEX}/mnx/internal/import/mnximportpartmeasures.cpp
    ${IEX}/mnx/internal/shared/mnxtypesconv.cpp
    ${IEX}/mnx/internal/notationmnxreader.cpp
    ${LEVE_DEPS}/mnxdom/src/EnumerationMaps.cpp
    ${LEVE_DEPS}/mnxdom/src/Implementations.cpp
    ${LEVE_DEPS}/mnxdom/src/validation/SchemaValidate.cpp
    ${LEVE_DEPS}/mnxdom/src/validation/SemanticValidate.cpp
    ${LEVE_JSV}/json-validator.cpp
    ${LEVE_JSV}/json-uri.cpp
    ${LEVE_JSV}/json-patch.cpp
    ${LEVE_JSV}/json-schema-draft7.json.cpp
    ${LEVE_JSV}/string-format-check.cpp
    ${LEVE_JSV}/smtp-address-validator.cpp
    ${CMAKE_CURRENT_SOURCE_DIR}/levemnx.cpp
)
target_include_directories(leve_iex_mnx PRIVATE
    ${MU_ROOT}/src
    ${IEX}/mnx
    ${LEVE_DEPS}/mnxdom/src
    ${LEVE_DEPS}/mnxdom/third_party/w3c-mnx
    ${LEVE_DEPS}/json/include
    ${LEVE_JSV}
)
target_compile_options(leve_iex_mnx PRIVATE -fwasm-exceptions)
target_link_libraries(leve_iex_mnx PRIVATE engraving)

# MIDI import (item L4a): MuseScore's importer, with Qt's types swapped for muse:: and std types (patch 0015), and
# beatroot, the beat tracker it finds the beats of a played file with. Not built: the import dialog's table
# (importmidi_model.cpp, a Qt model; the options are the app's defaults, leveimportconfiguration.h) and the module
# file, which registers the Qt settings. The MIDI file itself is the export's (midifile.cpp, below).
muse_create_module(leve_iex_midi)
include(${IEX}/midi/internal/midiimport/midiimport.cmake)
list(FILTER MIDIIMPORT_SRC EXCLUDE REGEX "importmidi_model")
target_sources(leve_iex_midi PRIVATE
    ${MIDIIMPORT_SRC}
    ${IEX}/midi/internal/midishared/generalmidi.cpp
    ${IEX}/midi/internal/notationmidireader.cpp
)
target_include_directories(leve_iex_midi PRIVATE
    ${MU_ROOT}/src
    ${IEX}/midi
)
add_subdirectory(${IEX}/midi/thirdparty/beatroot beatroot)
target_link_libraries(leve_iex_midi PRIVATE engraving beatroot)

# Band-in-a-Box and MuseData import (item L4b): MuseScore's importers as upstream modules, with Qt's types swapped
# for muse:: and std types (patch 0016). MuseData decodes its file with the MIDI import's UTF-8 decoder, which
# decodes as Qt does.
add_subdirectory(${IEX}/bb bb)
add_subdirectory(${IEX}/musedata musedata)
target_link_libraries(iex_musedata PRIVATE leve_iex_midi)
# Bagpipe Music Writer import (item L4b2): the same way (patch 0017), with the same UTF-8 decoder.
add_subdirectory(${IEX}/bww bww)
target_link_libraries(iex_bww PRIVATE leve_iex_midi)
# Capella import (item L4b3): the same way (patch 0018), with rtf2html (the text objects of .cap files) without
# Qt too, and the same UTF-8 decoder.
add_subdirectory(${IEX}/capella capella)
target_link_libraries(iex_capella PRIVATE leve_iex_midi)
# Overture import (item L4b4): MuseScore's importer with Qt's types swapped for muse:: and std types (patch 0019),
# and QTextCodec for levetextcodec.cpp, which decodes the texts with the character set of Preferences > Import as
# Qt's codecs do, its tables read from res/codecs when used. Not built: the module file and its configuration,
# which keep the setting in Qt's settings (leveimportconfiguration.h has it).
muse_create_module(leve_iex_ove)
target_sources(leve_iex_ove PRIVATE
    ${IEX}/ove/internal/importove.cpp
    ${IEX}/ove/internal/ove.cpp
    ${IEX}/ove/internal/overeader.cpp
    levetextcodec.cpp
)
target_include_directories(leve_iex_ove PRIVATE ${MU_ROOT}/src ${CMAKE_CURRENT_SOURCE_DIR})
target_link_libraries(leve_iex_ove PRIVATE engraving leve_iex_midi)

# Fonts: FreeType and HarfBuzz, the libraries Qt measures text with in the desktop app (levefontprovider.cpp).
add_subdirectory(${MU_ROOT}/src/framework/draw/thirdparty/freetype freetype)
# FreeType reports errors with setjmp and longjmp. With WebAssembly exceptions in the engine (the MNX module, above)
# Emscripten does them with WebAssembly exceptions too, and every file that calls setjmp must be built so.
target_compile_options(freetype PRIVATE -sSUPPORT_LONGJMP=wasm)
add_subdirectory(${HARFBUZZ_SRC} harfbuzz)

# liblouis (item L3f), the braille translator of the Braille panel (louis.cpp), as src/braille/thirdparty/liblouis's
# CMakeLists.txt builds it: its two configured headers written next to its source, where louis.cpp includes them from.
# Without EMSCRIPTEN_KEEPALIVE on its functions (liblouis.h marks them so for Emscripten), which would export them and
# keep them out of the braille part, nor emscripten.h, which it includes inside its extern "C" (C++ refuses that). Its tables are data files (res/braille, tools/leve/make-res.mjs).
set(LOUIS ${MU_ROOT}/src/braille/thirdparty/liblouis)
set(WIDECHARS_ARE_UCS4 TRUE)
set(WIDECHAR_TYPE "unsigned int")
configure_file(${LOUIS}/configMS.h ${LOUIS}/liblouis/config.h @ONLY)
file(READ ${LOUIS}/liblouis/liblouis.h.in LOUIS_HEADER)
string(REPLACE "#include \"emscripten.h\"
#define EXPORT_CALL EMSCRIPTEN_KEEPALIVE" "#define EXPORT_CALL" LOUIS_HEADER "${LOUIS_HEADER}")
file(WRITE ${CMAKE_BINARY_DIR}/liblouis.h.in "${LOUIS_HEADER}")
configure_file(${CMAKE_BINARY_DIR}/liblouis.h.in ${LOUIS}/liblouis/liblouis.h @ONLY)
add_library(leve_liblouis STATIC
    ${LOUIS}/liblouis/commonTranslationFunctions.c
    ${LOUIS}/liblouis/compileTranslationTable.c
    ${LOUIS}/liblouis/logging.c
    ${LOUIS}/liblouis/lou_backTranslateString.c
    ${LOUIS}/liblouis/lou_translateString.c
    ${LOUIS}/liblouis/maketable.c
    ${LOUIS}/liblouis/pattern.c
    ${LOUIS}/liblouis/utils.c
)
target_compile_definitions(leve_liblouis PRIVATE TABLESDIR=dataPathPtr)
target_compile_options(leve_liblouis PRIVATE -w)

set(DRAW_INTERNAL ${MU_ROOT}/src/framework/draw/internal)
set(AUDIO ${MU_ROOT}/src/framework/audio)
set(ENGRAVING_INTERNAL ${MU_ROOT}/src/engraving/internal)

add_executable(leve_engine
    main.cpp
    posixfilesystem.cpp
    posixfilesystem.h
    leveconfiguration.h
    leveapplication.h
    levemusicxmlconfiguration.h
    leveimportconfiguration.h
    levefontprovider.cpp
    levefontprovider.h
    levebidi.cpp
    levebidi.h
    levebididata.h
    leveengravingfonts.cpp
    leveengravingfonts.h
    leveimages.cpp
    leveimages.h
    levearticulationprofiles.cpp
    levearticulationprofiles.h
    leveaudiosettings.cpp
    leveaudiosettings.h
    leveplayback.cpp
    leveplayback.h
    levesoundfontpresets.h
    leveselection.cpp
    leveselection.h
    # Item L10n2: View > Timeline's rows
    levetimeline.cpp
    levetimeline.h
    levebraille.cpp
    levebraille.h
    levenoteinput.cpp
    levenoteinput.h
    # Item L9a: the actions that write the score, by their codes (the engine's part "edit", split-engine.mjs)
    leveedit.cpp
    leveedit.h
    # Item L10g: the palettes (MuseScore's palettecreator.cpp and EngravingItemPreviewPainter, compiled in it), in the
    # part "edit" too
    levepalette.cpp
    levepalette.h
    # Item L10h: the Properties panel, in the part "edit" too
    leveinspector.cpp
    leveinspector.h
    # Item L10h5: the properties dialogs, in the part "edit" too
    levedialogs.cpp
    levedialogs.h
    # Item L10j: the style of the score, in the part "edit" too
    levestyle.cpp
    levestyle.h
    # Item L10q: the plugins' runtime (the plugin API's properties: leveapiproperties.h), in the part "edit" too
    leveplugins.cpp
    leveplugins.h
    leveapiproperties.h
    # Item L10q2: the plugin API's enums
    leveapienums.h

    ${DRAW_INTERNAL}/fontsdatabase.cpp

    ${ENGRAVING_INTERNAL}/engravingfont.cpp
    ${ENGRAVING_INTERNAL}/engravingfontsprovider.cpp

    # The MusicXML module's reader is in its "internal" part, which also holds the Qt settings; the reader itself has no Qt.
    ${IEX}/musicxml/internal/musicxmlreader.cpp

    # MIDI export (leve_export): the writer and the MIDI file, with Qt's file classes swapped for muse::io's (patch 0005).
    # The import is the leve_iex_midi module, above.
    ${IEX}/midi/internal/midiexport/exportmidi.cpp
    ${IEX}/midi/internal/midishared/midifile.cpp

    # LRC export (leve_export): the writer's core, with QString swapped for muse::String (patch 0008).
    ${IEX}/lyricsexport/internal/lrcwriter.cpp

    # Braille export (leve_export): Braille::write, with QString swapped for muse::String (patch 0011). And the Braille
    # panel (item L3f, levebraille.cpp): the panel's functions in braille.cpp, the braille codes (braillecode.cpp, made
    # constants by patch 0035: they were 515 objects built at start) and liblouis's wrapper (louis.cpp, without Qt by
    # the same patch). All in the engine's braille part (split-engine.mjs). And the panel's six-key input (item L3f2):
    # its state and its parser, without Qt by patch 0036, with the note input it calls (levenoteinput.cpp; item L9a: what
    # the actions call of it too goes back to the engine).
    ${MU_ROOT}/src/braille/internal/braille.cpp
    ${MU_ROOT}/src/braille/internal/braillecode.cpp
    ${MU_ROOT}/src/braille/internal/brailleinput.cpp
    ${MU_ROOT}/src/braille/internal/brailleinputparser.cpp
    ${MU_ROOT}/src/braille/internal/louis.cpp

    # Playback (leveplayback.cpp): the app's side of MuseScore's audio module, as it is. Playback and Player send
    # the audio engine (the web prototype's MuseAudio.js, in the page's AudioWorklet) the same RPC messages as
    # the desktop app, over the web RPC channel.
    ${AUDIO}/main/internal/playback.cpp
    ${AUDIO}/main/internal/player.cpp
    ${AUDIO}/common/audiosanitizer.cpp
    ${AUDIO}/common/rpc/platform/web/webrpcchannel.cpp
)

target_include_directories(leve_engine PRIVATE
    ${MU_ROOT}
    ${MU_ROOT}/src
    ${MU_ROOT}/src/framework
    ${MU_ROOT}/src/framework/global
    ${MU_ROOT}/src/framework/draw
    ${MU_ROOT}/src/framework/audio
    ${MU_ROOT}/src/engraving
    ${MU_ROOT}/src/engraving/infrastructure
    # (brailleinput.h includes the module's brailletypes.h by its name)
    ${MU_ROOT}/src/braille
    ${FREETYPE_INCLUDE_DIRS}
    ${HARFBUZZ_SRC}/harfbuzz/src
    ${IEX}/mei
    ${IEX}/mei/internal
    ${MU_ROOT}/src/framework/global/thirdparty/pugixml
    ${IEX}/mnx
    ${LEVE_DEPS}/mnxdom/src
    ${LEVE_DEPS}/json/include
)

target_link_libraries(leve_engine
    muse::global
    muse::draw
    engraving
    iex_musicxml
    iex_guitarpro
    iex_tabledit
    leve_iex_mei
    leve_iex_mnx
    leve_iex_midi
    iex_bb
    iex_musedata
    iex_bww
    iex_capella
    leve_iex_ove
    leve_liblouis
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
    "-sEXPORTED_RUNTIME_METHODS=FS,ENV,ccall,UTF8ToString,HEAPU8"
    "-sEXPORTED_FUNCTIONS=_main,_leve_init,_leve_open,_leve_wanted_files,_leve_wanted_missed,_leve_page_count,_leve_page_json,_leve_page_region_json,_leve_page_size,_leve_page_svg_json,_leve_meta_tag,_leve_open_warnings,_leve_open_error,_leve_open_error_code,_leve_parts,_leve_view,_leve_parts_open,_leve_part_close,_leve_export_rows,_leve_export_notation,_leve_export_end,_leve_thumbnail,_leve_export_main_pages,_leve_part_mixer,_leve_part_mixer_restore,_leve_parts_load,_leve_parts_open_rows,_leve_part_create,_leve_part_duplicate,_leve_part_rename,_leve_part_reset,_leve_part_remove,_leve_undo,_leve_undo_to,_leve_undo_history,_leve_select,_leve_select_measure,_leve_select_clear,_leve_selection,_leve_selection_page_json,_leve_selection_region_json,_leve_continuous_panel,_leve_select_action,_leve_select_double,_leve_select_lasso,_leve_context_menu,_leve_selection_filter,_leve_select_dialog,_leve_selection_save,_leve_selection_restore,_leve_timeline_json,_leve_braille_init,_leve_braille,_leve_braille_cursor,_leve_braille_keys,_leve_braille_replay,_leve_braille_replay_end,_leve_braille_state,_leve_braille_resume,_leve_braille_preferences,_leve_note_input_end_all,_leve_action,_leve_action_replay,_leve_actions_enabled,_leve_action_state,_leve_action_shadow,_leve_action_shadow_pitch,_leve_action_heads,_leve_action_percussion,_leve_action_strings,_leve_action_inspector,_leve_action_dialog,_leve_action_plugin,_leve_action_staff_preview,_leve_action_kit,_leve_action_kit_load,_leve_action_kit_save,_leve_action_kit_noteheads,_leve_action_symbol_ranges,_leve_action_symbol_icons,_leve_action_dynamic_icons,_leve_action_symbol_fonts,_leve_action_symbol_palette,_leve_action_palettes,_leve_action_palette_cells,_leve_action_palette_edit,_leve_action_palette_xml,_leve_action_sig_editor,_leve_action_key_canvas,_leve_action_note_groups,_leve_action_palette_pool,_leve_action_kit_example,_leve_action_drum_preview,_leve_action_drum_cell,_leve_action_preview,_leve_action_ruler,_leve_action_drop_target,_leve_action_drag_picture,_leve_pages_laid_out,_leve_braille_forget,_leve_braille_keep,_leve_braille_back,_leve_braille_drop,_leve_score_park,_leve_score_resume,_leve_score_drop,_leve_heap_used_kb,_leve_status_translate,_leve_layout,_leve_part_visible,_leve_timeline_show,_leve_staff_visible,_leve_staff_add,_leve_layout_move,_leve_layout_remove,_leve_part_add_to_view,_leve_instrument_settings,_leve_instrument_set,_leve_part_reset_formatting,_leve_staff_settings,_leve_staff_set,_leve_staff_add_linked,_leve_system_add,_leve_system_remove,_leve_system_move,_leve_system_visible,_leve_instruments,_leve_parts_set,_leve_new_score,_leve_template_preview,_leve_template_preview_size,_leve_instrument_replace,_leve_instrument_change,_leve_score_orders,_leve_score_order_set,_leve_instruments_translate,_leve_play_part_changed,_leve_parts_order,_leve_parts_names,_leve_export_musicxml,_leve_set_musicxml_infer_text_type,_leve_set_import_option,_leve_set_default_styles,_leve_note_input_prefs,_leve_set_grid,_leve_set_midi_test_operations,_leve_save_mscz,_leve_export,_leve_font_file,_leve_font_data,_leve_font_data_size,_leve_svg_unmeasured,_leve_svg_measured,_leve_sym_codes_write,_leve_sym_codes_check,_leve_fallback_syms_write,_leve_fallback_syms_check,_leve_text_subset_check,_leve_play_init,_leve_play_start,_leve_play_command,_leve_play_midi_input,_leve_play_selection,_leve_play_element,_leve_play_input_notes,_leve_play_drum,_leve_play_metronome,_leve_play_export,_leve_play_export_abort,_leve_video_begin,_leve_video_end,_leve_play_reset,_leve_play_release,_leve_play_pump,_leve_play_state,_leve_play_files,_leve_play_dump,_leve_play_probe,_leve_play_sounds,_leve_play_cursor,_leve_mixer,_leve_mixer_set,_leve_mixer_sound,_leve_mixer_sound_flags,_leve_mixer_fx,_leve_mixer_meters,_leve_mixer_settings,_leve_mixer_restore,_leve_open_mixer_changed,_leve_open_marked_open,_leve_free,_malloc,_free"
    "-sSTACK_SIZE=1048576"
    # The MNX module's exceptions (item L4c): the C++ runtime that throws and catches them as WebAssembly exceptions.
    "-fwasm-exceptions"
    # embind: MuseScore's web RPC channel hands its messages to the page with emscripten::val
    "-lembind"
    # The engine in parts (item L4d): tools/leve/split-engine.mjs splits leve_engine.wasm after the build, by the
    # functions' mangled names in leve_engine.js.symbols, and leveparts.js loads the parts.
    "--emit-symbol-map"
    "-Wl,--no-demangle"
    # And the static data that only a part's code reaches goes into the part (item L4h): split-engine.mjs finds each
    # piece of the data (each input section, with its address and size) in the linker's map.
    "-Wl,-Map=leve_engine.map"
    "--pre-js ${CMAKE_CURRENT_SOURCE_DIR}/leveparts.js"
)
string(REPLACE ";" " " LEVE_LINK_FLAGS "${LEVE_LINK_FLAGS}")
set_target_properties(leve_engine PROPERTIES
    LINK_FLAGS "${LEVE_LINK_FLAGS}"
    LINK_DEPENDS ${CMAKE_CURRENT_SOURCE_DIR}/leveparts.js
    # Upstream's build setup sends executables into its own source tree; keep ours in the build folder.
    RUNTIME_OUTPUT_DIRECTORY ${CMAKE_BINARY_DIR}
)
