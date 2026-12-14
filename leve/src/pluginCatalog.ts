// Written by tools/leve/plugins.mjs from share/extensions and share/plugins of MuseScore Studio 4.7.6; do not edit by hand.
// Item L10q: the plugins the app installs (the desktop's ExtensionsProvider without the development ones), sorted by
// title as ExtensionsListModel::load sorts them: each one's address, title, description, version, category and picture
// (leve/src/plugins/<picture>.webp), and its actions; an action's script is here when the app runs it (pluginRuntime.ts).
export interface PluginAction {
  code: string;
  /** The action's own title (a plugin with more than one action has a submenu of them), or "" */
  title: string;
  /** "macros": a script that runs; "form": a window of its own */
  type: string;
  func: string;
  source?: string;
}
export interface Plugin {
  uri: string;
  title: string;
  description: string;
  version: string;
  category: string;
  picture: string;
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
        "source": "/*\n * SPDX-License-Identifier: GPL-3.0-only\n * MuseScore-Studio-CLA-applies\n *\n * MuseScore Studio\n * Music Composition & Notation\n *\n * Copyright (C) 2021 MuseScore Limited and others\n *\n * This program is free software: you can redistribute it and/or modify\n * it under the terms of the GNU General Public License version 3 as\n * published by the Free Software Foundation.\n *\n * This program is distributed in the hope that it will be useful,\n * but WITHOUT ANY WARRANTY; without even the implied warranty of\n * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the\n * GNU General Public License for more details.\n *\n * You should have received a copy of the GNU General Public License\n * along with this program.  If not, see <https://www.gnu.org/licenses/>.\n */\n\nconst colors = [ // \"#rrggbb\" with rr, gg, and bb being the hex values for red, green, and blue, respectively\n                \"#e21c48\", // C\n                \"#f26622\", // C#/Db\n                \"#f99d1c\", // D\n                \"#ffcc33\", // D#/Eb\n                \"#fff32b\", // E\n                \"#bcd85f\", // F\n                \"#62bc47\", // F#/Gb\n                \"#009c95\", // G\n                \"#0071bb\", // G#/Ab\n                \"#5e50a1\", // A\n                \"#8d5ba6\", // A#/Bb\n                \"#cf3e96\"  // B\n             ]\nconst black = \"#000000\"\n\nfunction main() {\n    api.log.info(\"hello colornotes\");\n\n    applyToNotesInSelection(colorNote)\n}\n\n// Apply the given function to all notes (elements with pitch) in selection\n// or, if nothing is selected, in the entire score\n\nfunction applyToNotesInSelection(func) {\n    var fullScore = !curScore.selection.elements.length\n    if (fullScore) {\n        cmd(\"select-all\")\n    }\n    curScore.startCmd()\n    for (var i in curScore.selection.elements)\n        if (curScore.selection.elements[i].pitch)\n            func(curScore.selection.elements[i])\n    curScore.endCmd()\n    if (fullScore) {\n        cmd(\"escape\")\n    }\n}\n\nfunction colorNote(note) {\n    // Get the base color for the note based on its pitch (modulo 12 for octave wrapping)\n    let base_color = colors[note.pitch % 12];\n\n    // Check if the note has an accidental (e.g., sharp or flat)\n    if (note.accidental) {\n        // If the accidental already has the same color as the base color, change to black\n        if (note.accidental.color == base_color) {\n            base_color = black;\n        }\n        // Set the accidental's color to the base color\n        note.accidental.color = base_color;\n\n    // If there is no accidental, but the note's color is equal to the base color, change it to black\n    } else if (note.color == base_color) {\n        base_color = black;\n    }\n\n    // Assign the final color to the note itself\n    note.color = base_color;\n\n    // If the note has dots (augmentation dots), set each dot's color to match the note's color\n    if (note.dots) {\n        for (var i = 0; i < note.dots.length; i++) {\n            if (note.dots[i]) {\n                note.dots[i].color = note.color;\n            }\n        }\n    }\n}\n"
      }
    ]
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
        "func": "main"
      },
      {
        "code": "add",
        "title": "Add",
        "type": "macros",
        "func": "main"
      },
      {
        "code": "remove",
        "title": "Remove",
        "type": "macros",
        "func": "main"
      }
    ]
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
        "func": "main"
      }
    ]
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
        "func": "main"
      }
    ]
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
        "func": "main"
      }
    ]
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
        "func": "main"
      }
    ]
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
        "func": "main"
      }
    ]
  }
];
