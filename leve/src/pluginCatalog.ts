// Written by tools/leve/plugins.mjs from share/extensions and share/plugins of MuseScore Studio 4.7.6; do not edit by hand.
// Item L10q: the plugins the app installs (the desktop's ExtensionsProvider without the development ones), sorted by
// title as ExtensionsListModel::load sorts them, with the order the desktop loads them in ("loaded"): each one's address, title, description, version, category and picture
// (leve/src/plugins/<picture>.webp), and its actions; "runs" when the app runs the action (pluginRuntime.ts), with its
// script in pluginScripts.ts.
export interface PluginAction {
  code: string;
  /** The action's own title (a plugin with more than one action has a submenu of them), or "" */
  title: string;
  /** "macros": a script that runs; "form": a window of its own */
  type: string;
  func: string;
  /** The app runs it; a "form" one opens its window first (pluginWindows.ts) */
  runs?: true;
}
export interface Plugin {
  uri: string;
  title: string;
  description: string;
  version: string;
  category: string;
  picture: string;
  /** The order the desktop loads it in (ExtensionsProvider's list: the extensions, then the QML plugins, by folder) */
  loaded: number;
  actions: PluginAction[];
}

export const PLUGINS: Plugin[] = [
  {
    "uri": "musescore://extensions/colornotes",
    "title": "Color Notes",
    "description": "This plugin colors notes in the selection depending on their pitch as per the Boomwhackers convention",
    "version": "3.5",
    "category": "color-notes",
    "picture": "colornotes",
    "actions": [
      {
        "code": "0",
        "title": "",
        "type": "macros",
        "func": "main",
        "runs": true
      }
    ],
    "loaded": 0
  },
  {
    "uri": "musescore://extensions/courtesy_accidentals",
    "title": "Courtesy Accidentals",
    "description": "This plugin adds courtesy accidentals",
    "version": "",
    "category": "composing-arranging-tools",
    "picture": "courtesy_accidentals",
    "actions": [
      {
        "code": "configure",
        "title": "Configure",
        "type": "form",
        "func": "main",
        "runs": true
      },
      {
        "code": "add",
        "title": "Add",
        "type": "macros",
        "func": "main",
        "runs": true
      },
      {
        "code": "remove",
        "title": "Remove",
        "type": "macros",
        "func": "main",
        "runs": true
      }
    ],
    "loaded": 1
  },
  {
    "uri": "musescore://extensions/v1/lilyrics/lilyrics.qml",
    "title": "Lilypond Lyrics",
    "description": "Apply lyrics in lilypond format.",
    "version": "1.2",
    "category": "lyrics",
    "picture": "lilyrics",
    "actions": [
      {
        "code": "main",
        "title": "",
        "type": "form",
        "func": "main",
        "runs": true
      }
    ],
    "loaded": 3
  },
  {
    "uri": "musescore://extensions/v1/intervals/mirror-intervals-3.qml",
    "title": "Mirror Intervals",
    "description": "Mirrors (inverts) intervals about a given pivot note",
    "version": "3.0.2",
    "category": "composing-arranging-tools",
    "picture": "intervals",
    "actions": [
      {
        "code": "main",
        "title": "",
        "type": "form",
        "func": "main",
        "runs": true
      }
    ],
    "loaded": 2
  },
  {
    "uri": "musescore://extensions/v1/note_names/notenames.qml",
    "title": "Note Names",
    "description": "This plugin names notes as per your language setting",
    "version": "4.7",
    "category": "composing-arranging-tools",
    "picture": "note_names",
    "actions": [
      {
        "code": "main",
        "title": "",
        "type": "macros",
        "func": "main",
        "runs": true
      }
    ],
    "loaded": 5
  },
  {
    "uri": "musescore://extensions/v1/new_retrograde/newretrograde.qml",
    "title": "Retrograde",
    "description": "Takes a selection of notes and reverses them.",
    "version": "1.0",
    "category": "composing-arranging-tools",
    "picture": "new_retrograde",
    "actions": [
      {
        "code": "main",
        "title": "",
        "type": "macros",
        "func": "main",
        "runs": true
      }
    ],
    "loaded": 4
  },
  {
    "uri": "musescore://extensions/v1/tuning/tuning.qml",
    "title": "Tuning and temperaments",
    "description": "Apply various temperaments and tunings",
    "version": "4.7",
    "category": "playback",
    "picture": "tuning",
    "actions": [
      {
        "code": "main",
        "title": "",
        "type": "form",
        "func": "main",
        "runs": true
      }
    ],
    "loaded": 6
  }
];
