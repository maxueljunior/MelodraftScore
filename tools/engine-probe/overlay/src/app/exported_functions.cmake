set(EXPORTED_FUNCTIONS "SHELL:-s EXPORTED_FUNCTIONS=[_main,_malloc,_free,_loadNamed,_markProjectUnsaved,_hasUnsavedChanges,_hasOpenProject,_startAudioProcessing,_addSoundFont,_exportCurrent,_userSoundFontInstalled,_dispatchAction,_forgetRecentFile,_pageSaveWritten,_renameSavedFile,_pageFullScreenChanged,_autoSaveNow,_restoreAutoSave,_askToRestoreSession,_parityBrailleTableLoaded,_parityAppTemplatesLoaded,_parityLearnPlaylistLoaded,_parityLearnThumbnailLoaded,_parityMidiDevicesChanged,_parityMidiMessage,_parityMidiOutputsChanged,_parityAudioOutputsChanged,_writeAppFile,_removeAppFolder,_saveScoreFolder,_parityAppShareFileLoaded,_parityDumpTargets,_parityTranslate,_parityLanguageFileLoaded,_parityLanguageFileProgress,_parityFolderPicked,_parityComputerFoldersRead]")
# parity overlay (item 2e5b1): _parityFolderPicked and _parityComputerFoldersRead, by which the page (distr/computerfolders.js)
# gives a folder button of Preferences > Folders the folder picked (src/framework/uicomponents/qml/Muse/UiComponents/filepickermodel.cpp)
# and tells the extensions module that the folders were read again after a start (src/framework/extensions/internal/extensionsprovider.cpp).
# parity overlay (item 7f3): _parityLanguageFileLoaded and _parityLanguageFileProgress, by which the page (distr/languageupdates.js)
# tells the LanguagesService (src/framework/languages/internal/languagesservice.cpp) that a file of "Check for language updates"
# it asked for is written, and how much of it is downloaded.
# parity overlay (item 7f2): _parityTranslate, by which the page (distr/pagetexts.js) asks for a text of the app in the app's
# language (src/app/webapi_export.cpp): the names of the file types of the browser's open and save pickers.
# parity overlay (item 7a4): _parityDumpTargets, by which the page's checks (keys/targets-check.mjs) ask the app for the
# targets of its shown windows and the size a finger has on each (src/web/appshell/internal/webtouchtargets.cpp).
# parity overlay (item 2i4): _parityAppShareFileLoaded, by which the page (distr/appsharefiles.js) tells the Plugins
# section's thumbnail provider (src/framework/extensions/qml/Muse/Extensions/extensionslistmodel.cpp) that a picture of
# the app's data folder it asked for is written.
# parity overlay (item 2g): _writeAppFile, _removeAppFolder and _saveScoreFolder, by which the page opens and saves an
# uncompressed score folder (.mscx) of the computer (src/web/appjs/webapi.cpp, distr/scorefolders.js).
# parity overlay (item 2i3): _parityLearnPlaylistLoaded and _parityLearnThumbnailLoaded, by which the page
# (distr/learnplaylists.js) tells the Learn page's LearnService (src/framework/learn/internal/learnservice.cpp) that a playlist it asked for is written, and its image provider
# (src/framework/learn/qml/Muse/Learn/learnpagemodel.cpp) that a thumbnail is.
# parity overlay (item 2e4a): _parityMidiDevicesChanged and _parityMidiMessage, by which the page (distr/webmidi.js) gives
# the browser's MIDI inputs and their messages to the app's MIDI input port (src/framework/midi/internal/platform/web).
# _parityMidiOutputsChanged (item 2e4b): the browser's MIDI outputs changed, for the app's MIDI output port.
# _parityAudioOutputsChanged (item 2e4d): the browser's audio outputs changed (distr/audiooutputs.js), for the app's
# WebAudioDriver (src/framework/audio/driver/platform/web), which lists them in Preferences > Audio & MIDI > Audio device.

# parity overlay: the braille tables that File > Export > Braille reads with the default settings, and the
# tables they include (liblouis opens them with fopen, so they must be in Emscripten's file system). The
# desktop installs all 421 tables (12 MB) next to the app; these are the 22 the default tables need (187 KB).
# They go where NotationBraille::tablesDefaultDirPath() looks: appDataPath() + "tables", and on the web
# appDataPath() is "/files/share", with no slash at the end.
# Item 2e3e: the other tables are on the site (braille-tables/, make-braille-tables.mjs, run by build-app-web.sh), and
# the page downloads one when the app asks (distr/brailletables.js, whose EMBEDDED_TABLES is this list); the app is
# told by _parityBrailleTableLoaded (overlay/src/braille/internal/notationbraille.cpp, in the braille module).
# parity overlay (item 2j): the app's score templates aren't embedded either: the page downloads them
# (templates/templates.json, make-templates.mjs) into appDataPath() + "/templates" when the app asks
# (distr/apptemplates.js), and tells it by _parityAppTemplatesLoaded (src/project/internal/templatesrepository.cpp).
# parity overlay (item 2f6): the built-in workspace, where WorkspaceConfiguration::builtinWorkspacesFilePaths()
# looks for it (appDataPath() + "/workspaces/"), read with Qt's file classes (webworkspacefiles.h).
# parity overlay (item 2i4): the plugins the desktop installs next to the app (share/extensions and share/plugins, in
# the folders where ExtensionsConfiguration looks: appDataPath() + "/extensions" and "/plugins"), which the extensions
# module lists at start (the Home page's Plugins section, the Plugins menu) and runs. Their text files (manifests, QML,
# JavaScript; 170 KB) are embedded; their pictures (the thumbnails, 2.8 MB) are on the site (appshare/, build-app-web.sh)
# and come when the Plugins section shows them (distr/appsharefiles.js, _parityAppShareFileLoaded).
if (MUSE_MODULE_EXTENSIONS)
    foreach(PLUGINS_DIR extensions plugins)
        file(GLOB_RECURSE PLUGIN_FILES RELATIVE ${CMAKE_SOURCE_DIR}/share/${PLUGINS_DIR} ${CMAKE_SOURCE_DIR}/share/${PLUGINS_DIR}/*)
        foreach(PLUGIN_FILE ${PLUGIN_FILES})
            if (NOT PLUGIN_FILE MATCHES "\\.png$")
                string(APPEND EXPORTED_FUNCTIONS " --embed-file ${CMAKE_SOURCE_DIR}/share/${PLUGINS_DIR}/${PLUGIN_FILE}@/files/share/${PLUGINS_DIR}/${PLUGIN_FILE}")
            endif()
        endforeach()
    endforeach()
endif()

if (MUSE_MODULE_WORKSPACE)
    string(APPEND EXPORTED_FUNCTIONS " --embed-file ${CMAKE_SOURCE_DIR}/share/workspaces/Default.mws@/files/share/workspaces/Default.mws")
endif()

if (MUE_BUILD_BRAILLE_MODULE)
    set(PARITY_BRAILLE_TABLES
        ascii-to-unicode.dis ascii-us-patterns.cti braille-patterns.cti en-chardefs.cti en-ueb-chardefs.uti
        en-ueb-g1.ctb en-ueb-math.ctb en-us-compbrl.uti en-us-emphasis.uti en-us-g1.ctb en-us-g2.ctb
        en-us-symbols.mus latinLetterDef6Dots.uti latinUppercaseComp6.uti litdigits6Dots.uti
        loweredDigits6Dots.uti smufl-symbols.mus spaces.uti text_nabcc.dis unicode-to-ascii.dis
        unicode-without-blank.dis unicode.dis)
    foreach(TABLE ${PARITY_BRAILLE_TABLES})
        if (EXISTS ${CMAKE_SOURCE_DIR}/src/braille/tables/${TABLE})
            set(TABLE_SOURCE ${CMAKE_SOURCE_DIR}/src/braille/tables/${TABLE})
        else()
            set(TABLE_SOURCE ${CMAKE_SOURCE_DIR}/src/braille/thirdparty/liblouis/tables/${TABLE})
        endif()
        string(APPEND EXPORTED_FUNCTIONS " --embed-file ${TABLE_SOURCE}@/files/sharetables/${TABLE}")
    endforeach()
endif()
