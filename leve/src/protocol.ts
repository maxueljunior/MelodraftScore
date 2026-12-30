// Messages between the page and the engine's worker (engine.worker.ts). Each request has a number, and the
// worker answers it with the same number, in the order the requests came.
import type { DrawPage } from './draw';
import type { TrackSounds } from './soundParts';

/** Engine units: 1/360 inch, as in the draw commands (without their factor of 1000). */
export interface PageSize {
  width: number;
  height: number;
}

/** A font file a page is drawn with. `bytes` (its copy for the browser, fontForBrowser) comes the first time the worker
 *  sends this font, and never again. */
export interface PageFont {
  key: string;
  family: string;
  bold: boolean;
  italic: boolean;
  bytes?: Uint8Array;
  /** Item L2k2: with `bytes`, for a file of Selawik, the pairs of Segoe UI's kerning the engine measures its texts with
   *  (draw.ts's segoePairs, from the table the engine read with the file). */
  kerning?: Map<string, number>;
}

export interface OpenedScore extends ShownNotation {
  /** The score's work title (File > Project properties), empty when it has none: the PDF's title and the print
   *  job's name, as Notation::projectWorkTitle (item L6f). */
  workTitle: string;
  /** The score's own pages (a part may be shown at once: a score from before version 4 opens its parts). */
  mainSizes: PageSize[];
  /** The warnings the desktop app shows in a window while it opens this file, in English (leve_open_warnings, item
   *  L4l): a Capella file with an error says "Import failed: …", and the score opens with what was read. */
  warnings: OpenWarning[];
  /** Opening changed the mixer of a file that had one, as the desktop's audio engine does when it adds the tracks (a
   *  Muse Sounds sound became MS Basic: leve_open_mixer_changed, item L5q), which marks the score not saved. */
  mixerChanged?: boolean;
  /** Opening marked the score open, which the file had not (no <open>1</open>: an imported file, one from before
   *  version 4; leve_open_marked_open, item L5l13), which marks the desktop's score not saved (Notation::openChanged). */
  markedOpen?: boolean;
  /** The name the desktop shows for the score (NotationProject::displayName, item L5l15): the file's name without
   *  ".mscz" for a score of MuseScore 4, and with its suffix otherwise (an import, a file from before version 4, an
   *  .mscx). */
  displayName: string;
}

/** The answer to an 'open' with `askNames` for a file of MuseScore 1 (item L5l14): its instruments are looked up by
 *  their names, in the app's language, so the page gives the names (instrumentTexts) and sends the file again. */
export interface NeedsNames {
  needsNames: true;
}

/** A warning window of the desktop app (MessageBox::warning): its title and its text, with an OK button. */
export interface OpenWarning {
  title: string;
  text: string;
}

/** The pages of the notation shown (the score's, or one of its parts': item L7), and the score's parts. */
export interface ShownNotation {
  pageCount: number;
  /** One per page. MuseScore gives every page of a score the same size (the style's page size). */
  pageSizes: PageSize[];
  parts: PartsState;
  /** Item L9b: after a change of the notation shown, the pages to draw again, those the engine's layouts laid out (as
   *  many and as large as before, leve_pages_laid_out); the others are drawn as they were. Absent: all of them. */
  pages?: number[];
}

/** The score's parts (leve_parts in tools/leve/engine/main.cpp): `view` is the part shown (an index of `excerpts`,
 *  or -1 for the score); `excerpts` the parts the score has, in the desktop's order (the tabs are the score and the
 *  open ones, in this order), each with its place in the saved file (`file`, another after a reset: item L7a);
 *  `dialog` the rows of File > Parts (sorted as MuseScore sorts them when it opens), each with its part's index, or
 *  -1 for a part not made yet, and whether it can be reset (`inited`), deleted (`custom`) and has instruments (not
 *  `empty`: deleting or resetting one with instruments asks first); `potential` the parts not made yet, by their
 *  instrument's index in the score, with their names. And the score's undo stack (item L7c): the English name of the
 *  change Edit > Undo and Redo would undo and redo (null: nothing to undo or redo), its place (`index`, which every
 *  change, undo and redo moves), and whether it is back where the score was opened (`clean`, UndoStack::isClean). */
/** Item L10i3: the History panel's list (UndoHistoryModel): the names of the changes that led to each state of the undo
 *  stack after the first ("File opened"), and the state the score is in (UndoStack::currentIndex). */
export interface UndoHistory {
  names: string[];
  index: number;
}

/** Item L10i4: the Selection filter panel of the notation shown (leve_selection_filter: SelectionFilterPanel's three
 *  models over the score's filter): each voice on or off; for a range with chords of several notes, each row of the
 *  chords' section from the top note to the bottom one as [shown, on], and "Include single notes" (else null); each
 *  kind of element on or off, "All" first, and "All" indeterminate (`mixed`); `all` and `none` disable Select all and
 *  Clear all. */
export interface SelectionFilterState {
  voices: boolean[];
  chords: { rows: [boolean, boolean][]; single: boolean } | null;
  elements: boolean[];
  mixed: boolean;
  all: boolean;
  none: boolean;
}

/** Item L10i5: what Select > More…'s dialog shows of the context item (leve_select_dialog): a note's (SelectNoteDialog),
 *  `durationType` the duration's name for "%1 note", or another element's (SelectDialog), `hasSubtype` enabling "Same
 *  subtype", `sameSubtype` checking it at first and `rest` enabling "Same duration"; `single` unchecks and disables "In
 *  selection". */
export type SelectDialogData =
  | { note: true; notehead: string; pitch: string; string: number; type: string; durationType: string; duration: string; name: string; single: boolean }
  | { note: false; type: string; subtype: string; hasSubtype: boolean; sameSubtype: boolean; rest: boolean; single: boolean };

export interface PartsState {
  view: number;
  excerpts: { name: string; open: boolean; file: number }[];
  dialog: { name: string; excerpt: number; inited: boolean; custom: boolean; empty: boolean }[];
  potential: { part: number; name: string }[];
  undo: string | null;
  redo: string | null;
  index: number;
  clean: boolean;
  /** Item L10m: of the notation shown, View > Show's settings (the engine's leve_parts): the sum of 1 Show invisible, 2
   *  Show formatting, 4 Show frames, 8 Show page margins, 16 Show sound flags and 32 Mark irregular measures; and the
   *  status bar's Concert pitch. Missing while no score is open. */
  show?: number;
  concertPitch?: boolean;
  /** Item L10m2: its view mode (the status bar's): the page view, the continuous view horizontal ("continuous") or
   *  vertical ("single"), or the views the status bar has not ("float", "fixed"); and the size of its paper, in the
   *  units of the pages, which the zoom's fits take. Missing while no score is open. */
  viewMode?: ViewMode;
  paper?: [number, number];
}

/** Item L10m2: a notation's view mode, by the suffix of its action's code (view-mode-page and the others). */
export type ViewMode = 'page' | 'continuous' | 'single' | 'float' | 'fixed';

/** What the page does to the parts, replayed in this order when the engine opens the score again (it holds one at a
 *  time): opening parts (their indices then, as leve_parts_open takes them), closing one, and (after a save, whose
 *  file has the parts in their order) opening one in place (leve_view). And File > Parts (item L7a): opening it
 *  (`load`: its rows sorted anew), opening its rows (their indices then), Create new part (the name it starts from,
 *  in the app's language), Duplicate (the row, and the word for a copy), Rename, Reset and Delete (the row); after a
 *  save, the tabs' order (`order`: each part's index in the file) and the names given to the parts not made yet.
 *  And Edit > Undo and Redo (item L7c), and a row of the History panel (item L10i3: `undoTo`, the state of the stack). And the Layout panel's eye (item L5l): an instrument (its index in the score)
 *  shown or hidden in the notation shown; the mute that may follow is the mixer's, kept with it, not done again. And
 *  its staves (item L5l2): a staff (its index in the score) shown or hidden, with its instrument's index for the mute
 *  that may follow; and "Add staff" under an instrument (its index). And its control bar (item L5l3): Move up and
 *  Move down (`layoutMove`: staves or instruments, their indices in the score, the instrument or staff they go before,
 *  or after it), Remove (`layoutRemove`: staves or instruments, their indices in the score); and in a part, the eye of
 *  an instrument the part has not (`partAdd`: its index in the score, and where it goes among the part's). And its
 *  settings (item L5l4): a field of an instrument's (`instrumentSet`: its index in the score, the field of
 *  leve_instrument_set and the value), in a part "Reset all formatting" (`partFormat`), a field of a staff's
 *  (`staffSet`: its index in the score, the field of leve_staff_set and the value) and "Create a linked staff"
 *  (`staffLinked`). And the system markings (item L5l5): Add > System markings on a staff (`sysAdd`: its index in the
 *  score), Remove (`sysRemove`: the staves' indices), a move (`sysMove`: the source staff, the destination staff or -1,
 *  and 1 below the bottom staff or 2 above it) and a group shown or hidden (`sysVisible`: the staff, the group, shown).
 *  And the Instruments dialog (item L5l6): its OK (`partsSet`: what leve_parts_set takes, as JSON) and an instrument's
 *  "Replace instrument" (`instrumentReplace`: its index in the score and the template's id); item L10i6: Select instrument
 *  on an instrument change (`instrumentChange`: the same, and the change's tick). And the Layout panel's
 *  "More options" > "Instrument ordering" (item L5l9: `scoreOrder`, the order's id, leve_score_order_set). And the
 *  Braille panel's keys that changed the score (item L3f2: `braille`, what the panel and the note input kept before
 *  them, and the keys, leve_braille_replay; item L7i: and 1 when what they kept is what the keys right before them in
 *  the list left, which are then done again with them with one layout; item L7n: and then 1 when their layout changed
 *  no stem's beamCorrection, leve_braille_keys's "beamsKept", so that done again it waits near beams too, 0 when it
 *  changed one, laid out as pressed; item L7o: and then 1 when their layout wrote nothing in the score that no layout
 *  puts back, leve_braille_keys's "scoreKept", so that done again it waits in a score with a tablature too, 0 when it
 *  wrote, laid out as pressed; item L7p: 2 in place of 1 for its "layoutsKept", what each layout left written at its
 *  end and the sizes of the symbols on notes as before it, so that it waits with small symbols too; and then its
 *  "layouts", the layouts it went through when they wrote in the undo stack the fretting of a note tied or bent back on
 *  a tablature, which its commands write when it waits). And an action that wrote the score (item L9a: `edit`, what
 *  leve_action kept before it, its code and its arguments, leve_action_replay). */
export type PartOp =
  | ['scoreOrder', string]
  | ['undo']
  | ['instrumentSet', number, number, string]
  | ['partFormat', number]
  | ['staffSet', number, number, number]
  | ['staffLinked', number]
  | ['sysAdd', number]
  | ['sysRemove', number[]]
  | ['sysMove', number, number, number]
  | ['sysVisible', number, number, boolean]
  | ['partsSet', string]
  | ['instrumentReplace', number, string]
  | ['instrumentChange', number, string, number]
  | ['layoutMove', boolean, number[], number, boolean]
  | ['layoutRemove', boolean, number[]]
  | ['partAdd', number, number]
  | ['visible', number, boolean]
  // (item L10n3: the eye of a staff's row in View > Timeline, leve_timeline_show)
  | ['timelineShow', number]
  | ['staffVisible', number, boolean, number]
  | ['staffAdd', number]
  | ['redo']
  | ['undoTo', number]
  | ['open', number[]]
  | ['close', number]
  | ['show', number]
  | ['load']
  | ['openRows', number[]]
  | ['create', string]
  | ['duplicate', number, string]
  | ['rename', number, string]
  | ['reset', number]
  | ['remove', number]
  | ['order', number[]]
  | ['names', [number, string][]]
  | ['braille', string, string, (0 | 1)?, (0 | 1)?, (0 | 1 | 2)?, string?]
  | ['edit', string, string, string];

/** Item L7e: the scores the engine holds, by the page's keys: the one open (0 for none, or one opened without a key)
 *  and the ones it keeps besides; and what the engine has allocated now, in MB (leve_heap_used_kb). */
export interface HeldScores {
  held: { open: number; kept: number[]; usedMB: number };
}

/** A score's parts as the page keeps them while the engine has another score open. `mixer`: each part's own mute and
 *  solo after the mixer changed, by its index once the ops are replayed. */
export interface PartsKept {
  ops: PartOp[];
  view: number;
  mixer?: string[];
}

/** Item L10a2: the score templates (TemplatesRepository: share/templates/categories.json's order): each one's category
 *  (an index in `categories`, their English titles) and title (TemplatesModel's, not translated). */
export interface TemplateList {
  categories: string[];
  templates: { category: number; title: string }[];
}

/** Item L10a2: a template's first page (leve_template_preview), and its size in the units of its draw commands. */
export interface TemplatePreview extends DrawnPage {
  size: [number, number];
}

export interface DrawnPage {
  page: DrawPage;
  fonts: PageFont[];
}

/** Item L10m4: the panel of the horizontal continuous view (ContinuousPanel), which the view lays over the score at its
 *  left edge: `width` goes back to the engine with the next request, which gives the same while the view's left edge
 *  is from `keep[0]` up to `keep[1]` (null: unknown). Shown, `rect` is what it covers and `bg` its background, the
 *  page's paper ([x, y, width, height], x from the view's left edge), with `page` and `fonts` its drawing; else `none`. */
export type ContinuousPanel = { width: number; keep: [number, number] | null } & (
  | { none: true }
  | (DrawnPage & { none?: undefined; rect: [number, number, number, number]; bg: [number, number, number, number] })
);

/** Item L9h: the note input's shadow note (NotationInteraction::paint's ShadowNote), drawn in the units of the draw
 *  commands of the page it is on: `rect`, [x, y, width, height], what it covers (NotationInteraction::shadowNoteRect). */
export interface ShadowNote extends DrawnPage {
  index: number;
  rect: [number, number, number, number];
  /** Item L9r22: where the shadow note's notehead is drawn ([x, y], leve_action_shadow's "at"; the preview and the
   *  ruler have none), and on an unpitched percussion staff what its popup shows (ShadowNotePopup): the drum's pitch,
   *  name and key, the pitches its previous and next buttons choose (-1 without other drums on the line) and `head`,
   *  the notehead's rectangle, [x, y, width, height]. */
  at?: [number, number];
  drum?: ShadowDrum | null;
}

/** Item L10g4: whether a cell dragged there would be taken (`accepted`), and what the drag shows there (the drop
 *  rectangle, the drop target in the highlight color and the anchor lines), drawn on page `index` within `rect`; null
 *  when nothing is shown. */
export interface DropTarget {
  accepted: boolean;
  drawn: ShadowNote | null;
}

/** Item L9r22: the drum of a shadow note on an unpitched percussion staff (PercussionNotePopupContentModel). */
export interface ShadowDrum {
  pitch: number;
  name: string;
  shortcut: string;
  prev: number;
  next: number;
  head: [number, number, number, number];
}

/** Item L9r10: the Percussion panel's grid (PercussionPanelPadListModel): `columns` places in a row, and each place,
 *  row by row, null when empty, or the drum: its MIDI pitch, its name (translated as the status bar's texts) and its
 *  keyboard shortcut. */
export interface PercussionPads {
  columns: number;
  /** Item L9r20: the input staff's lines (notationPreviewNumStaffLines) and the sound title (soundTitle, '' for none). */
  lines: number;
  sound: string;
  /** (`look`, item L9r20: what the drum's notation preview is drawn from: line, notehead group, voice, stem direction
   *  and its own quarter notehead) */
  pads: ({ pitch: number; name: string; shortcut: string; look: string } | null)[];
}

/** Item L9r20: the notation preview of a pad (leve_action_drum_preview), drawn in the pad's pixels: one unit of its
 *  draw commands is one pixel of the `size`, [width, height]. */
export interface DrumPreview extends DrawnPage {
  pitch: number;
  size: [number, number];
}

/** Item L9r23: a cell of the legacy percussion panel (DrumsetPalette, leve_action_drum_cell): the drum's chord drawn
 *  as the palette draws it, one unit to one pixel of `size`; its pitch, name (translated), shortcut (the cell's tag),
 *  voice (0 to 3) and `look`, what the drawing is made of. */
export interface DrumCell extends DrawnPage {
  pitch: number;
  name: string;
  shortcut: string;
  voice: number;
  look: string;
  size: [number, number];
}

/** Item L9r18: what Customize kit starts from (leve_action_kit): the pitch of the note selected (-1 for none) and, for
 *  each of the 128 pitches, the drum: [name, translated name, notehead group's XML tag ("" for none, "custom" for its own
 *  noteheads), staff line, voice (0 to 3), stem direction (0 auto, 1 up, 2 down), shortcut]. */
export interface KitData {
  pitch: number;
  drums: KitDrum[];
}
/** Item L9r21: a drum also has its noteheads of the four types (whole, half, quarter, double whole: SMuFL names). */
export type KitDrum = [string, string, string, number, number, number, string, [string, string, string, string]];

/** Item L9r21: what Customize kit's Load… read (leve_action_kit_load): `old` when the file is of another version and
 *  the reading stopped (the drumset left cleared), the file's `version`, and the drums, as KitData's. */
export interface KitLoaded {
  old: boolean;
  version: string;
  drums: KitDrum[];
}

/** Item L9r21: Edit noteheads' lists (leve_action_kit_noteheads): the noteheads in the dialog's order, [SMuFL name,
 *  name in the app's language], their icons one under the other (`icons`: [size, count]) drawn in `page`, and the four
 *  noteheads of each notehead group, by its XML tag. */
export interface KitNoteheads extends DrawnPage {
  icons: [number, number];
  syms: [string, string][];
  groups: Record<string, [string, string, string, string]>;
}

/** Item L10c4: Insert special characters' music symbols (leve_action_symbol_icons): [SMuFL name, name in the app's
 *  language] of each, and their icons one under the other (`icons`: [size, count]) drawn in `page`. */
export interface SymbolIcons extends DrawnPage {
  icons: [number, number];
  syms: [string, string][];
}

/** Item L10c5: the DynamicPopup's buttons (leve_action_dynamic_icons, DYN_POPUP_PAGES): [page, width in pixels, name in
 *  the app's language] of each, in order (the sixth page's two are the crescendo and the diminuendo, drawn by the page),
 *  and the dynamics' icons one under the other in rows of `icons` [width, height, count], left-aligned. */
export interface DynamicIcons extends DrawnPage {
  icons: [number, number, number];
  buttons: [page: number, width: number, name: string][];
}

/** Item L10g: a palette of the Palettes panel (leve_action_palettes, PaletteCreator::newDefaultPaletteTree): its name in
 *  the app's language, whether the default tree shows it, its cells' size and scale, and each cell's name, element type
 *  and, for an ActionIcon, its action's code. */
export interface PaletteData {
  name: string;
  visible: boolean;
  mag: number;
  grid: [number, number];
  drawGrid: boolean;
  /** Item L10g5: a custom palette (Palette::isCustom), editing enabled (isEditable) and the elements' offset (yOffset) */
  custom: boolean;
  editable: boolean;
  yOffset: number;
  /** Item L10g6: Palette::Type's name ("KeySig", "TimeSig"...) */
  type: string;
  /** Item L10g5: `visible` false for a cell hidden (a custom cell), `custom` for a cell the user put there */
  cells: {
    name: string;
    type: string;
    action: string;
    visible: boolean;
    custom: boolean;
    /** Item L10g5: the cell's properties (PaletteCell's mag, xoffset, yoffset and drawStaff) */
    mag: number;
    x: number;
    y: number;
    staff: boolean;
    /** Item L10g6: a cell its palette's widget cannot delete (PaletteCell::readOnly: KeyEditor's built-in ones) */
    readOnly: boolean;
  }[];
}

/** Item L10g5: the "More" popup of a palette (leve_action_palette_pool): the master tree's palette `master` (-1: none)
 *  and its cells the palette has not got */
export interface PalettePool {
  master: number;
  cells: number[];
}

/** Item L10g5: an edit of the user's palette tree done (leve_action_palette_edit): whether it was done, the tree after
 *  it, the tree as the workspace keeps it (XML), and for "save", the .mpal file */
export interface PaletteEdit {
  done: boolean;
  palettes: PaletteData[] | null;
  xml: string | null;
  file?: Uint8Array;
}

/** Item L10g6: a command of the Master palette's editors done (leve_action_sig_editor): its answer (null: not done),
 *  and after "save" the files of the palettes written (KeyEditor's and TimeDialog's), which the page keeps */
export interface SigEditor {
  answer: Record<string, unknown> | null;
  keys?: Uint8Array;
  times?: Uint8Array;
}

/** Item L10g6: the key signature's canvas of "Create key signature" drawn after an event (leve_action_key_canvas): its
 *  accidentals (how many, the one selected or -1, whether one is dragged over it) and whether the event did anything */
export interface KeyCanvas extends DrawnPage {
  keyCanvas: { count: number; selected: number; dragging: boolean };
  done: boolean;
}

/** Item L10g10: an example of the beam groups of "Create time signature" drawn (leve_action_note_groups): its size in
 *  pixels and its chords' notes, [x, y, width, height, beam mode] (BeamMode: 0 AUTO, 2 BEGIN, 3 BEGIN16, 4 BEGIN32) */
export interface NoteGroupsDrawn extends DrawnPage {
  noteGroups: { size: [number, number]; notes: [number, number, number, number, number][] };
}

/** Item L10g9: the Master palette's Symbols' music fonts, [name, file] (leve_action_symbol_fonts), and the index of the
 *  score's own (its style's musicalSymbolFont) */
export interface SymbolFonts {
  fonts: [string, string][];
  score: number;
}

/** Item L10g9: the Master palette's Symbols made (leve_action_symbol_palette): the grid's size and each cell's [SMuFL
 *  name, name in the app's language] */
export interface SymbolPalette {
  grid: [number, number];
  cells: [string, string][];
}

/** Item L10g: a palette's cells (leve_action_palette_cells), one under the other (`cells`: [width, height, count]). */
export interface PaletteCells extends DrawnPage {
  cells: [number, number, number];
}

/** Item L9r21: Customize kit's picture of the drum (leve_action_kit_example), one unit to one pixel of `size`. */
export interface KitExample extends DrawnPage {
  size: [number, number];
}

export interface EngineStats {
  /** The engine's memory (its WebAssembly heap). */
  wasmHeapBytes: number;
  /** Data files the worker has downloaded so far, and how many there are. */
  dataFilesLoaded: number;
  dataFiles: number;
  /** What the worker downloaded, from the browser's own record. */
  /** `initiatorType` is "fetch" for a file downloaded ahead, "xmlhttprequest" for one the engine waited for. */
  resources: { name: string; initiatorType: string; transferSize: number; decodedBodySize: number }[];
  /** Messages that came from the audio engine, and of them those of the mixer's signal streams (the meters). */
  audioMessages: number;
  signalMessages: number;
  /** The selected elements the page asked to hear with the audio engine there (item L5j2). */
  elementsHeard: number;
  /** Item L9r8: the input's notes heard and the metronome's clicks, with the audio engine there. */
  inputNotesHeard: number;
  metronomeClicks: number;
  /** Item L9r17: the drums the Percussion panel's Preview mode heard, with the audio engine there. */
  drumsHeard: number;
  /** The engine's parts loaded so far (item L4d), and those the engine had to wait for (none, when the worker
   *  loaded each before it was needed). */
  engineParts: string[];
  lateParts: string[];
  /** Engines that broke and were replaced (item L4k), and of them those whose memory the browser has not let go yet
   *  (0 once collected). */
  enginesReplaced: number;
  brokenEnginesHeld: number;
  /** Item L7e: the scores this engine has read from their files (each opening, also a tab opened again with its
   *  changes done again), and the ones it keeps open besides the one shown. */
  scoresRead: number;
  scoresKept: number;
  /** Item L7o: the times the Braille keys of a score opened again, done again with one layout, did not come out as
   *  pressed, and were done again key by key in the score opened anew (item L7i); and the keys done again whose
   *  layout waited (leve_braille_replay's 2). */
  keysDoneAgainAlone: number;
  keysWaited: number;
}

/** What the engine writes (leve_export in tools/leve/engine/main.cpp): MuseScore's own files (an uncompressed
 *  "mscx" is a folder) and the export formats it has a writer for; and PDF and SVG, drawn from its pages
 *  (exportPages.ts). */
export type WriteFormat = 'mscz' | 'mscx' | 'musicxml' | 'xml' | 'mxl' | 'mid' | 'mei' | 'mnx' | 'lrc' | 'brf' | 'pdf' | 'svg';

/** The audio formats of File > Export (item L6c), written by the audio engine's encoders. */
export type AudioFormat = 'mp3' | 'wav' | 'ogg' | 'flac' | 'aac';

/** One of File > Export's parts (leve_export_rows, item L7b): a part of the score or one not made yet, with what
 *  leve_export_notation takes (`notation`), whether it is made, and its pages now. The score itself is -1. */
export interface ExportRow {
  name: string;
  notation: number;
  made: boolean;
  pages: number;
}

/** A written file: `path` is its name, or for a folder its path inside the folder's parent ("Song/Song.mscx"). */
export interface WrittenFile {
  path: string;
  bytes: Uint8Array;
}

/** Where the playback cursor is: a page (0 is the first) and a rectangle inside it, in engine units. */
export interface PlayCursor {
  page: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The playback state (leve_play_state in tools/leve/engine/main.cpp). `secs` and `total` are seconds; `measure`
 *  and `beat` count from 1; `bpm` has the tempo multiplier in it (`multiplier`, 1 is 100%). */
export interface PlayState {
  /** The audio engine has started. */
  started: boolean;
  /** The open score's tracks are in the audio engine. */
  loaded: boolean;
  status: 'stopped' | 'paused' | 'running';
  secs?: number;
  total?: number;
  tick?: number;
  measure?: number;
  beat?: number;
  bpm?: number;
  multiplier?: number;
  /** Only while it plays. */
  cursor?: PlayCursor;
  /** The loop is on (PlaybackController::toggleLoopPlayback), with its two markers where they are drawn. */
  loop?: boolean;
  loopIn?: LoopMarker | null;
  loopOut?: LoopMarker | null;
  /** The loop's start and end ticks, while it is on (item L5j). */
  loopTicks?: [number, number];
  /** The playback settings (NotationConfiguration): the metronome, the count-in, repeats and chord symbols. */
  metronome?: boolean;
  countIn?: boolean;
  repeats?: boolean;
  chordSymbols?: boolean;
  /** Item L55: the number of what waits for its sounds before the audio engine gets it (a track an edit made, another sound
   *  for one it has); and whether the audio engine is taking tracks now. */
  waiting?: number;
  joining?: boolean;
  /** Playing is allowed: the notation shown has an instrument shown (PlaybackController::isPlayAllowed, item L5l). */
  allowed?: boolean;
}

/** The Layout panel of the notation shown (leve_layout, item L5l): each instrument of the score (`part`: its index
 *  there), in the score's order (in a part, the part's), with its name, whether it is shown, and whether the notation
 *  has it (a part shows the score's other instruments hidden). And its staves (item L5l2): each staff's index in the
 *  score, the English of its name (its clef's), whether it is linked to another staff and whether it is shown. `id`
 *  (item L5l3): the instrument's or the staff's id in the score, which stays when they move. `layers` (item L5l5, only
 *  in the score): the system markings' rows of its staves. */
export interface LayoutState {
  parts: LayoutPart[];
}

export interface LayoutPart {
  part: number;
  id: string;
  name: string;
  visible: boolean;
  exists: boolean;
  /** Item L55: whether the instrument has chord symbols, which play a sound of their own. */
  chords: boolean;
  staves: LayoutStaff[];
  layers: LayoutLayer[];
}

/** A system markings' row (leve_layout, item L5l5: SystemObjectsLayerTreeItem): its staff's index and id in the score,
 *  whether it is listed after its instrument (below the bottom staff), whether it is the score's first staff, and its
 *  groups: each kind's English names (TConv, plural messages), how many there are and whether they are shown. */
export interface LayoutLayer {
  staff: number;
  id: string;
  below: boolean;
  top: boolean;
  groups: LayoutGroup[];
}

export interface LayoutGroup {
  title: string;
  name: string;
  n: number;
  visible: boolean;
}

export interface LayoutStaff {
  staff: number;
  id: string;
  name: string;
  linked: boolean;
  visible: boolean;
}

/** An instrument's settings in the notation shown (leve_instrument_settings, item L5l4: InstrumentSettingsModel):
 *  its names, "Hide empty staves" (AutoOnOff: 0 Auto, 1 Always hide, 2 Never hide), whether its staves hide one by one,
 *  whether it has more than one staff, and whether the notation shown is the score. */
export interface InstrumentSettings {
  name: string;
  abbreviation: string;
  hideWhenEmpty: number;
  hideStavesWhenIndividuallyEmpty: boolean;
  multipleStaves: boolean;
  mainScore: boolean;
}

/** A staff's settings in the notation shown (leve_staff_settings, item L5l4: StaffSettingsModel): its staff type and
 *  the ones it can have (StaffTypes), small, cutaway, "Hide empty staves" (0 Follow instrument), "If the entire system
 *  is empty, show this staff", each voice visible (in a part), and whether the notation shown is the score. */
export interface StaffSettings {
  type: number;
  types: number[];
  small: boolean;
  cutaway: boolean;
  hideWhenEmpty: number;
  showIfEntireSystemEmpty: boolean;
  voices: boolean[];
  mainScore: boolean;
}

/** The Instruments dialog's data (leve_instruments, item L5l6): the repository's genres, groups and instrument templates
 *  (each with its track name, trait, group, genres, sequence order in its group, description and family), the score
 *  orders, the custom one, the score order of the notation shown and the score's instruments (each with what
 *  ScoreOrder::instrumentSortingIndex reads of it: its template's family, group and sequence order, or null). `count`:
 *  how many templates every group has. In the app's language once the page gave the engine its names (item L5l11). */
export interface InstrumentsCatalog {
  count: number;
  genres: { id: string; name: string }[];
  groups: { id: string; name: string }[];
  templates: InstrumentTemplateData[];
  orders: ScoreOrderData[];
  custom: ScoreOrderData;
  current: ScoreOrderData | null;
  parts: { part: number; instrument: string; name: string; soloist: boolean; sort: InstrumentSort | null }[];
}

/** The Layout panel's "Instrument ordering" (leve_score_orders, item L5l9): the repository's score orders, the custom
 *  one and the score's own (its `customized` whether the instruments are out of it). */
export interface ScoreOrders {
  orders: ScoreOrderData[];
  custom: ScoreOrderData | null;
  current: ScoreOrderData | null;
}

/** What ScoreOrder::instrumentSortingIndex reads of an instrument's template: its family, group and sequence order. */
export type InstrumentSort = [family: string, group: string, seq: number];

export interface InstrumentTemplateData {
  id: string;
  track: string;
  trait: string;
  /** TraitType: 0 unknown, 1 tuning, 2 transposition, 3 course. */
  traitType: number;
  isDefault: boolean;
  group: string;
  genres: string[];
  seq: number;
  /** The name the UI gives it (formatInstrumentTitle: "Horn in F"), in the app's language. */
  title: string;
  description: string;
  family: string;
}

/** A score order (ScoreOrder): its groups (each ScoreGroup's family and unsorted group) and instrumentMap. */
export interface ScoreOrderData {
  id: string;
  name: string;
  /** Its name in the app's language (item L5l11). */
  title: string;
  customized: boolean;
  groups: [family: string, unsorted: string][];
  map: Record<string, string>;
}

/** A loop marker (LoopMarker::paint), inside page `page` in engine units: a line `line` thick from (x, y) down by
 *  `h`, with a triangle `size` tall at its top, pointing into the loop. */
export interface LoopMarker {
  page: number;
  x: number;
  y: number;
  h: number;
  size: number;
  line: number;
}

/** What playing downloads, from res/manifest.json: the audio engine and the sound font, with their hashes. */
export interface AudioFiles {
  /** A hash of the audio engine's scripts (audio/MuseAudio.js, audio/audio_worklet_processor.js and
   *  audio/sound-parts-worklet.js). */
  engine: string;
  /** The sound font cut by instrument (soundParts.ts): the path of its index on the site, and the index's hash. */
  soundFont: [index: string, hash: string];
}

/** VideoExportConfiguration's resolutions for File > Export > MP4 video ("1080p" the default). */
export const VIDEO_RESOLUTIONS = ['2160p', '1440p', '1080p'] as const;
export type VideoResolution = (typeof VIDEO_RESOLUTIONS)[number];

export interface VideoOptions {
  resolution: VideoResolution;
  /** "Reflow to fit video resolution" (ViewMode::Flexible); else "Use page layout" (PageFull, the default). */
  flexible: boolean;
}

/** What the frames of a video show (leve_video_begin; item L6g). Lengths in the score's units, 1/1200 inch. */
export interface VideoPlan {
  /** The resolution the desktop paints the frames at (the painter takes it as a whole number of dpi). */
  canvasDpi: number;
  /** Where the page goes in the frame, before the painter's scale ("Use page layout" centres it). */
  moveToCenter: [x: number, y: number];
  /** The first page's size. */
  page: [width: number, height: number];
  pages: number;
  title: string;
  totalPlayTime: number;
  leadingFrames: number;
  scoreFrames: number;
  trailingFrames: number;
  /** One per frame of the score: its page and the playback cursor's rectangle in it (empty when it has no place). */
  frames: [page: number, x: number, y: number, w: number, h: number][];
}

/** "play" is MuseScore's play action (play, pause or resume); "seek" takes seconds; "tempo" the multiplier. The
 *  toggles are MuseScore's actions of the same names; "settings" sets four at once (1 metronome, 2 count-in,
 *  4 repeats, 8 chord symbols, added up). "soundfont-lowpass" is Preferences > Audio & MIDI's low-pass filter (1 on,
 *  0 off). The toggles and the settings need no audio, and no score for "settings" and "soundfont-lowpass". */
export type PlayCommand =
  | 'play'
  /** Item L55: the sounds of what waits, up to the number `value`, are in the audio engine. */
  | 'sounds-ready'
  | 'play-from-selection'
  | 'stop'
  | 'rewind'
  | 'seek'
  /** Item L5j2: Right and Left while playing (value 1, -1; with Ctrl 2, -2): to the next or the previous beat or measure. */
  | 'seek-beat'
  | 'tempo'
  | 'loop'
  | 'loop-in'
  | 'loop-out'
  | 'metronome'
  | 'countin'
  | 'repeat'
  | 'play-chord-symbols'
  | 'settings'
  | 'soundfont-lowpass';

/** Edit > Preferences > Import (item L4e, importPrefs.ts), for an import: each setting by the desktop app's key
 *  (leve_set_import_option), and the text of the import style file, if one is chosen. */
export interface ImportOptions {
  options: [string, string][];
  style?: string;
}

/** The lasso of Shift and a drag on one page (item L5j3), from (x1, y1) to (x2, y2) in the units of the page's draw
 *  commands (not kept inside the page). */
export interface LassoRect {
  page: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

/** Item L10n2: View > Timeline's rows (leve::timelineJson): each measure's number and the irregular ones (the Measures
 *  row writes "( )" for them), each staff's name (its part's) and whether its part is shown, a text per staff with a digit per
 *  measure (1: notes in it, 2: selected), and the meta rows' values in the desktop's order: [row (0 Tempo to 5 Jumps and
 *  markers), measure, text, tooltip, at the measure's end, stagger (0 the row's, 1 the markers', 2 the jumps'), the
 *  barline's type for its picture or 0, selected, a press selects it, the go drawGrid adds it in (item L10n3: a segment's
 *  values, the first key signature added, a measure's markers or its jumps, counted up through the score)]. `range`: the
 *  selection is a range. */
export interface TimelineData {
  measures: number[];
  irregular: number[];
  staves: [string, boolean][];
  cells: string[];
  metas: [number, number, string, string, number, number, number, number, number, number][];
  range: boolean;
}

/** The selection in the notation shown (item L5j, leve_select): what the view draws of it. `pages`: the pages with a
 *  selected element or a piece of the range (each drawn again with 'selectionPage'); `rects`: the range's area,
 *  [page, x, y, w, h] in the units of the page's draw commands; `pen`: the least width of the range's outline in the
 *  same units (the desktop's is 3 screen pixels, or 0.2 spatium when wider). */
export interface SelectionState {
  none: boolean;
  range: boolean;
  count: number;
  changed: boolean;
  pages: number[];
  rects: [page: number, x: number, y: number, w: number, h: number][];
  pen: number;
  /** Item L5j2: the element clicked or moved to is to be heard ('playElement', PlaybackController::playElements). */
  play: boolean;
  /** Item L5j2: where the view goes to show it (NotationInteraction::showItem), in the same units, or null. */
  show: [page: number, x: number, y: number, w: number, h: number] | null;
  /** Item L5j2: the status bar's text for the selection (NotationAccessibility), '' without one. */
  info: string;
  /** Item L3f2: the note input cursor (NoteInputCursor::paint), in the same units, with the input's voice (its
   *  selection color fills it) and the width of its left line; null out of note input. */
  input?: [page: number, x: number, y: number, w: number, h: number, voice: number, line: number] | null;
  /** Item L9a: the note input toolbar (NoteInputBarModel::updateState): `allowed`, its buttons are on (the score has
   *  parts, isInputAllowed); `checked`, the codes of the buttons marked. Item L9f: `noteRest`, in note input or a note
   *  or rest selected (NotationActionController::noteOrRestSelected, which enables the tuplets). Item L9r5: `tab`, the
   *  input's staff is a tablature (isTablatureStaff); `drums`, the keys of the input's drumset and their pitches. Item
   *  L9r6: `text`, the element selected is a text, which Left and Right nudge (an edit, so an action). Item L9r22:
   *  `drumSel`, something is selected and all of it is on unpitched percussion (NotationPageModel::
   *  doUpdatePercussionPanelVisibility's test), and `kit`, the note input's state has a drumset. */
  bar?: { allowed: boolean; checked: string[]; noteRest?: boolean; tab?: boolean; drums?: Record<string, number>; text?: boolean; drumSel?: boolean; kit?: boolean };
  /** Item L9r12: the grips of the element edited (NotationInteraction::drawGripPoints), null when none is. */
  grips?: GripsState | null;
  /** Item L10c: the text edited (EditModeRenderer::drawTextBase), null when none is; and whether the element selected
   *  alone is one whose text is edited (textEditingAllowed). */
  text?: TextEditState | null;
  textEditable?: boolean;
  /** Item L9k: the keys the piano keyboard marks for the selection's notes; null with nothing selected. */
  piano?: PianoKeys | null;
  /** Item L10g8: after a press with Ctrl+Shift (`modifiers` 8), whether the element hit was selected alone to be dragged
   *  out of the score (mousePress_considerDragOutgoingElement). */
  outgoing?: boolean;
  /** Item L10c5: a dynamic selected alone, or edited, which the DynamicPopup is shown for: its rectangle in the units of
   *  the page's draw commands, whether the popup goes above it (DynamicPopupModel::placeAbove) and the score's music
   *  font (the popup's icons are drawn in it); null otherwise. */
  dynamic?: [page: number, x: number, y: number, w: number, h: number, above: boolean, font: string] | null;
  /** Item L10i8: the other element popups' (AbstractElementPopupModel), for the element selected alone; null otherwise. */
  popup?: ElementPopupState | null;
  /** Item L10i8: that element was clicked again while it was selected alone: its popup is shown or hidden. */
  togglePopup?: boolean;
  /** Item L10i: after a press of the right button, what the context menu shows (leve::contextMenuJson). */
  context?: ContextMenuState | null;
  /** Item L10i6: after "page-end", the last measure's rectangle and 5 spaces, in the same units (endOfScore), or null. */
  end?: [page: number, x: number, y: number, w: number, h: number, space: number] | null;
}

/** Item L10i8: a popup's element (leve::elementPopupJson): its page and rectangle in the units of the page's draw
 *  commands, and what the popup shows. */
interface PopupPlace {
  page: number;
  box: [x: number, y: number, w: number, h: number];
}
/** HarpPedalPopupModel: the seven pedals (D C B E F G A; 0 flat, 1 natural, 2 sharp, 3 unset), the diagram or the text,
 *  and the top and height of the harp's staves in that measure (staffPos), or null. */
export interface HarpPopupState extends PopupPlace {
  type: 'harp';
  staff: [y: number, h: number] | null;
  pedals: number[];
  diagram: boolean;
}
/** CapoSettingsModel: on or off, the transpose mode (0 to 2), the fret (1 to 12), whether it is on each string, the text
 *  given by the user (with `user`), and the placement (0 above, 1 below). */
export interface CapoPopupState extends PopupPlace {
  type: 'capo';
  on: boolean;
  mode: number;
  fret: number;
  strings: boolean[];
  user: boolean;
  text: string;
  placement: number;
}
/** Item L10i10: StringTuningsSettingsModel: the instrument's id and family (which find its presets), the number of strings
 *  (STRINGTUNINGS_STRINGS_COUNT), the preset's name ("" for none), and each string from the lowest: its pitch, whether it
 *  is spelt with a flat, and whether it is shown. */
export interface TuningsPopupState extends PopupPlace {
  type: 'tunings';
  instrument: string;
  family: string;
  count: number;
  preset: string;
  strings: [pitch: number, flat: boolean, shown: boolean][];
}
/** Item L10i11: StaffVisibilityPopupModel, for a staff visibility indicator: its system's index (0 the first, as the
 *  popup's "System %1" shows it), whether a staff of the system has an override to reset (canResetAll), and each part
 *  (EmptyStavesVisibilityModel's rows): its name, whether it is shown and can be shown or hidden (one of its staves is,
 *  one can be), and its staves the same way. */
export interface StavesPopupState extends PopupPlace {
  type: 'staves';
  system: number;
  canResetAll: boolean;
  parts: [name: string, shown: boolean, canChange: boolean, staves: [name: string, shown: boolean, canChange: boolean][]][];
}
/** Item L10i12: SoundFlagSettingsModel: the title (the track's sound, "<category>: <name>"); its presets and playing
 *  techniques are the sound's, and MS Basic has none. */
export interface SoundPopupState extends PopupPlace {
  type: 'sound';
  title: string;
}
/** Item L10i12: PartialTiePopupModel: the tie's key (its start note's track, tick and place in its chord: the page says
 *  it closed with "partial-tie-closed"), whether it is up (the popup opens above), where the popup starts (dialogPosition, in the page's units), and each place the tie
 *  goes to: [id, its title in English ("Tie to <place> (m. <n>)"), on]. */
export interface TiePopupState extends PopupPlace {
  type: 'tie';
  tie: string;
  up: boolean;
  at: [x: number, y: number];
  items: [id: string, title: string, on: boolean][];
}
export type ElementPopupState = HarpPopupState | CapoPopupState | TuningsPopupState | StavesPopupState | SoundPopupState | TiePopupState;

/** Item L10i: what the score's context menu shows (NotationContextMenuModel), as the engine gives it. */
export interface ContextMenuState {
  /** The list of items, by the element's type (makeItemsByElementType). */
  kind:
    | 'measure'
    | 'page'
    | 'staff-text'
    | 'system-text'
    | 'timesig'
    | 'instrument-name'
    | 'harmony'
    | 'fret'
    | 'instrument-change'
    | 'vbox'
    | 'hbox'
    | 'hairpin'
    | 'gradual-tempo'
    | 'text'
    | 'element';
  /** One element selected (isSingleSelection), a range, and an element hit or selected alone (canSelectSimilar). */
  single: boolean;
  range: boolean;
  current: boolean;
  /** A text is edited (isTextEditingStarted), and the current element isEditable. */
  editing: boolean;
  editable: boolean;
  /** A chord symbol or a diagram in a fretboard diagram legend; a chord symbol on a diagram; a diagram with its chord. */
  inFretBox: boolean;
  linkedFret: boolean;
  fretHarmony: boolean;
  /** A hairpin's or a gradual tempo change's snaps, selected alone; null without them. */
  snapPrev: boolean | null;
  snapNext: boolean | null;
  /** The staff hit has a drumset (isDrumsetStaff). */
  drumset: boolean;
  /** A text on a barline (a repeat's play count). */
  playCount: boolean;
  /** The Style dialog's page and text style for the element (EditStyleUtils), [] for none. */
  style: [] | [page: string] | [page: string, sub: string];
  /** Where the keyboard opens the menu (selectionElementPos), in the units of the page's draw commands. */
  at: [page: number, x: number, y: number] | null;
  /** Item L10i6: the instrument change hit or selected (Select instrument's InstrumentKey): the part's index in the main
   *  score, the tick and the instrument's id; null for another element. */
  change: [part: number, tick: number, instrument: string] | null;
}

/** Item L9k: the keys the piano keyboard marks for some notes (PianoKeyboardController::updateNotesKeys): the notes'
 *  written pitches, the written pitches of the other notes of their chords, then the same two by sounding pitch. */
export type PianoKeys = [written: number[], writtenChords: number[], sounding: number[], soundingChords: number[]];

/** Item L9r12: the grips of the element edited, in the units of the page's draw commands on `page`: each grip's
 *  center, the current one (-1 for none), whether they are a slur's or a tie's (the line through them is drawn), and
 *  the anchor lines [x1, y1, x2, y2]. */
export interface GripsState {
  page: number;
  points: [x: number, y: number][];
  cur: number;
  slur: boolean;
  lines: [x1: number, y1: number, x2: number, y2: number][];
}

/** Item L10c: the text edited, in the units of the page's draw commands on `page`: the text's rectangle, the frame
 *  drawn a spatium around it, the cursor [x, y, w, h] (null while some text is selected), the selection's rectangles (one
 *  a line), the cursor's color, the selection's and the frame's (MuseScore's preferences), and whether it is a chord
 *  symbol or a lyric. */
export interface TextEditState {
  page: number;
  box: [x: number, y: number, w: number, h: number];
  frame: [x: number, y: number, w: number, h: number];
  cursor: [x: number, y: number, w: number, h: number] | null;
  selection: [x: number, y: number, w: number, h: number][];
  color: string;
  selectionColor: string;
  frameColor: string;
  harmony: boolean;
  /** Item L10f: a figured bass (which moves to the next one by the keys, as a chord symbol) */
  figuredBass: boolean;
  lyrics: boolean;
  /** Item L10c3: a fingering or a sticking (which moves to the next note's or rest's by Space; by Left and Right at the
   *  cursor's first and last column too, which the engine does with the keys sent to the text, in their order) */
  near: boolean;
  /** Item L10c2: the format of the text selected, or the cursor's (TextBase::getProperty: the selected fragments'), as
   *  the text bar shows it: the FontStyle's bits (1 bold, 2 italic, 4 underline, 8 strikethrough; -1 when they differ),
   *  the family ("" when they differ), the size in points (0 when they differ) and the vertical alignment (0 normal, 1
   *  superscript, 2 subscript, -1 when they differ) */
  format?: { style: number; family: string; size: number; valign: number };
}

/** Item L3f: what the Braille panel shows (NotationBraille's brailleInfo): the selected measure in braille, and where
 *  the current item is in it (`start` and `end`, in UTF-16 units, -1 before any). */
export interface BrailleText {
  text: string;
  start: number;
  end: number;
  /** Item L3f2: the panel's mode (BrailleMode): 1 navigation, 2 the six-key input (the note input on). */
  mode: 1 | 2;
}

/** Item L3f: why the Braille panel looks at the score again (leve_braille): 0 the selection changed, 1 the notation
 *  changed (an edit, an undo), 2 another notation is shown or the score opened again, 3 nothing (the panel opened). */
export type BrailleChange = 0 | 1 | 2 | 3;

/** Item L10h: a property of the Properties panel: its value (null when the elements selected differ: "undefined" on the
 *  desktop), whether one of them has it, whether one differs from its default, and whether a style gives it. */
export interface InspectorProperty {
  value: boolean | number | string | [number, number] | null;
  enabled: boolean;
  modified: boolean;
  styled: boolean;
}
/** What the Properties panel shows (leve_action_inspector, leveinspector.h): the General section's, whether it and its
 *  Appearance are enabled, the main score's, the offset's units ("" when they differ) and whether it goes up and down;
 *  the notes' section (null without one), with the beams' feathering (its kind null when they differ), and whether the
 *  rests' shows; item L10h2, the other signs' sections and what of each shows or is enabled; and the properties by name
 *  ("head/small"). */
export interface InspectorState {
  general: boolean;
  master: boolean;
  units: string;
  verticalOffset: boolean;
  appearance: boolean;
  note: {
    tab: 'head' | 'stem' | 'beam' | '';
    trillCue: boolean;
    slash: boolean;
    slashEnabled: boolean;
    crossStaff: boolean;
    straightFlags: boolean;
    feathering: { available: boolean; mode: 0 | 1 | 2 | null };
    headUnits: string;
    stemUnits: string;
    hookUnits: string;
  } | null;
  rest: boolean;
  signs: Record<string, Record<string, boolean | number | string[]>>;
  /** Item L10h3: the Text section (null without it): whether it is on, a text is being edited, a chord symbol is there,
   *  there are dynamics only, the alignment, the symbols' size (or else their scale) and the placement show, the placement
   *  is fixed, what the position is relative to, and the score's names of the user's twelve text styles. */
  text: {
    properties: boolean;
    on: boolean;
    editing: boolean;
    harmony: boolean;
    dynamics: boolean;
    align: boolean;
    symbolSize: boolean;
    placement: boolean;
    fixed: boolean;
    relative: 'frame' | 'note' | 'barline';
    userStyles: string[];
  } | null;
  /** Item L10h4: a range's Measures section (how many systems it is in, whether all are locked, and whether they can be
   *  made into one) and Empty staves visibility one (what its buttons can do), null without a range; the Score and part
   *  synchronization one (null without it): whether it has the links to the main score, the text's, and the exclusion;
   *  and whether a glissando selected is a harp's. */
  /** (item L10m2: `pageView`, the system buttons shown: not in the horizontal continuous view) */
  measures: { systems: number; locked: boolean; makeSystem: boolean; pageView: boolean } | null;
  emptyStaves: { hide: boolean; show: boolean; reset: boolean } | null;
  parts: { linking: boolean; text: boolean; exclude: boolean } | null;
  harpGliss: boolean;
  /** Item L10h6: the bends' section (null without one), the chords of a fretboard diagrams' frame (null without one), and
   *  the choices of a symbol's font. */
  bend: InspectorBend | null;
  chords: { title: string; plain: string; visible: boolean }[] | null;
  symbolFonts: string[];
  /** Item L10f2: the fretboard diagram selected, null without one alone. */
  fret: InspectorFret | null;
  properties: Record<string, InspectorProperty>;
}
/** Item L10f2: a fretboard diagram as the panel draws it: its strings are from 0, the lowest, its frets from 1. A dot:
 *  [string, fret, FretDotType]; a marker: [string, 1 circle or 2 cross]; a barre: [fret, first string, last (-1: to the
 *  end)]; its fingers, from the highest string (0: none). */
export interface InspectorFret {
  strings: number;
  frets: number;
  offset: number;
  nut: boolean;
  slurs: boolean;
  barWidth: number;
  showFingers: boolean;
  dots: [string: number, fret: number, type: number][];
  markers: [string: number, type: number][];
  barres: [fret: number, from: number, to: number][];
  fingers: number[];
}
/** Item L10h6: the bends selected: hold lines only, whether their hold line and their place on a tablature show, all of
 *  a tablature, dives or dips; and the first one's curve: each point's time (up to 60) and pitch (a hundred a whole tone),
 *  which ways it moves ("h" time, "v" pitch, "b" both), whether the line to it is dashed, its name (1 start, 2 middle, 3 end),
 *  and whether its neighbors limit it (those generated do not). */
export interface InspectorBend {
  hold: boolean;
  showHold: boolean;
  tabPos: boolean;
  tab: boolean;
  dive: boolean;
  dip: boolean;
  curve: { time: number; pitch: number; moves: '' | 'h' | 'v' | 'b'; dashed: boolean; name: number; limited: boolean; generated: boolean }[];
}
/** Item L10h4: what the Properties panel shows with nothing selected: the score's styles of its Score appearance section. */
export interface InspectorScore {
  score: Record<string, boolean>;
}
/** Item L9r11: an instrument's strings, as Edit strings shows them (EditStringData): its frets, and its strings from the
 *  lowest, each [pitch, open (1 or 0), startFret, useFlat (1 or 0)]. */
export interface StringsData {
  frets: number;
  strings: [pitch: number, open: 0 | 1, startFret: number, useFlat: 0 | 1][];
}

/** Item L10h5: what the properties dialogs start from (leve_action_dialog, levedialogs.h). A staff type (EditStaffType):
 *  its StaffGroup (0 standard, 1 percussion, 2 tablature), its scale in percent, and a tablature's own. */
export interface DialogStaffType {
  group: 0 | 1 | 2;
  name: string;
  lines: number;
  lineDistance: number;
  genClef: boolean;
  showBarlines: boolean;
  genTimesig: boolean;
  invisible: boolean;
  color: string;
  mag: number;
  genKeysig: boolean;
  ledgerLines: boolean;
  stemless: boolean;
  headScheme: number;
  upsideDown?: boolean;
  fingering?: boolean;
  fretTextStyle?: boolean;
  fretStyle?: number;
  fretFont?: number;
  fretSize?: number;
  fretY?: number;
  numbers?: boolean;
  onLines?: boolean;
  linesThrough?: boolean;
  durFont?: string;
  durSize?: number;
  durY?: number;
  stemsDown?: boolean;
  stemThrough?: boolean;
  minim?: number;
  repeat?: number;
  durations?: boolean;
  rests?: boolean;
}
/** An instrument (EditStaff::updateInstrument): `title` null for one the repository has not; `pitches`: the lowest and the
 *  highest of the amateurs, then of the professionals; `interval`: in EditStaff's list. */
export interface DialogInstrument {
  id: string;
  title: string | null;
  long: string;
  short: string;
  pitches: [number, number, number, number];
  octave: number;
  interval: number;
  up: boolean;
  drums: boolean;
  frets: number;
  strings: StringsData['strings'];
}
/** Staff/Part properties: the staff and the tick of its instrument (`start`: the first one's is -1), StaffType::presets, the
 *  tablature's fonts (each with its size and offset) and the text styles. */
export interface StaffDialog {
  staff: number;
  staves: number;
  tick: number;
  start: number;
  distance: number;
  hideBarline: boolean;
  merge: number;
  reflect: boolean;
  sharpFlat: number;
  type: DialogStaffType;
  instrument: DialogInstrument;
  presets: DialogStaffType[];
  fretFonts: [string, number, number][];
  durFonts: [string, number, number][];
  textStyles: number[];
}
/** Item L10f: what Realize chord symbols shows: the chord symbols selected */
export interface RealizeDialogData {
  chords: [id: number, name: string, intervals: string, notes: string][];
}

export interface MeasureDialog {
  tick: number;
  number: number;
  next: boolean;
  prev: boolean;
  staves: [visible: boolean, stemless: boolean][];
  len: [number, number];
  nominal: [number, number];
  irregular: boolean;
  breakMmr: boolean;
  count: number;
  repeat: boolean;
  stretch: number;
  offset: number;
  numberMode: number;
}
export interface StaffTextDialog {
  system: boolean;
  swing: boolean;
  unit: number;
  ratio: number;
}
/** `type`: TimeSigType; `other`: the mensural sign's symbol that stands for the numbers, or "" */
export interface TimeDialogData {
  type: number;
  z: string;
  n: string;
  other: string;
}

export type EngineRequest =
  /** `log`: the engine's own log goes to the browser's console (the page's address ends in #log). `scoreStyle` and
   *  `partStyle`: Preferences > Score's "Style for full score" and "Style for parts" as the page was loaded with
   *  (items L3j and L3h), the text of each .mss file. */
  | { id: number; type: 'init'; base: string; log?: boolean; scoreStyle?: string; partStyle?: string }
  /** `mixer`: the score's audiosettings.json as the page kept it after the mixer changed (a tab that comes back).
   *  `folder`: for an .mscx, the other files of its folder (paths in the folder: "score_style.mss", "Excerpts/..."),
   *  which the engine reads next to it, as MuseScore's DirReader does (item L6e). */
  /** `parts`: the parts as the page kept them, put back once the score is open (item L7). `import`: Preferences >
   *  Import as they were when the file was first opened (item L4e), so a tab that comes back imports it the same. */
  /** `askNames`: answer NeedsNames, without opening, when reading the file would look its instruments up by their
   *  names and the page has not given them yet (item L5l14). */
  /** `key` (item L7e): the page's name for the score, by which the engine keeps it while another tab is shown. The
   *  score open before is kept so, under its own key (one opened without a key is closed, as before). */
  | {
      id: number;
      type: 'open';
      name: string;
      bytes: ArrayBuffer;
      mixer?: string;
      folder?: WrittenFile[];
      parts?: PartsKept;
      import?: ImportOptions;
      askNames?: boolean;
      key?: number;
      /** Item L10a: File > New's options (NewScoreOptions as JSON): the engine makes that new score
       *  (leve_new_score) instead of reading `bytes`, which are empty; `name` is the title with ".mscz". */
      newScore?: string;
    }
  /** Item L7e: the score the engine kept under `key` is the one open again, as it was (the one open before is kept
   *  under its key). Answers null when the engine has it not (it started again): the page opens it again. */
  | { id: number; type: 'use'; key: number }
  /** Item L7e: the engine lets the score `key` go (kept, or the one open: then none is). */
  | { id: number; type: 'drop'; key: number }
  /** A page of the notation shown, or of the notation File > Export writes (`notation`: -1 the score itself, or an
   *  ExportRow's; item L7b). `dpi`: the logical dpi of the device it is drawn for (item L4t6: an SVG image's text is
   *  in the painter's font, its size by that); the desktop's screen's by default. Item L10m5: `region`, [x, y, width,
   *  height] in the page's units: only the elements there, as the whole page draws them (the screen's view of a long
   *  page). Item L10n: `print`, drawn as the Navigator draws the score (as printing: no invisible elements and no
   *  selection colors). */
  | { id: number; type: 'page'; index: number; notation?: number; dpi?: number; region?: [number, number, number, number]; print?: boolean }
  /** File > Export (item L7b): its parts (leve_export_rows). */
  | { id: number; type: 'exportRows' }
  /** File > Export (item L7b): the notations about to be written, made ready as ExportProjectScenario::exportScores
   *  does (a part not made yet is made for the export, a closed one laid out); answers each one's pages. */
  | { id: number; type: 'exportBegin'; notations: number[] }
  /** Item L10m2: File > Export is done: the notations it laid out in the page view go back to their view modes
   *  (leve_export_end); answers the notation shown when its pages changed back, else null. */
  | { id: number; type: 'exportEnd' }
  /** File > Parts > Open selected or Open all (leve_parts_open): parts of the score, by their indices. */
  | { id: number; type: 'partsOpen'; excerpts: number[] }
  /** A part's tab closed (leve_part_close). */
  | { id: number; type: 'partClose'; excerpt: number }
  /** The notation shown becomes a part (its index), or the score with -1 (leve_view). */
  | { id: number; type: 'view'; excerpt: number }
  /** Each part's own mute and solo, to keep with the score's mixer (leve_part_mixer). */
  | { id: number; type: 'partsMixer' }
  /** File > Parts (item L7a): one of its actions on the score's parts. For 'visible' (item L5l), 'staffVisible'
   *  (item L5l2: when it shows the instrument too) and 'partAdd' (item L5l3), `mute`: Preferences >
   *  Audio & MIDI's "Toggle track mute by showing/hiding instruments" (PlaybackController::onPartChanged). */
  | { id: number; type: 'parts'; op: PartOp; mute?: boolean }
  /** The Layout panel's instruments (leve_layout, item L5l). */
  | { id: number; type: 'layout' }
  /** Item L10i3: the History panel's list (leve_undo_history). */
  | { id: number; type: 'undoHistory' }
  /** Item L10i4: the Selection filter panel (leve_selection_filter); null without a score. */
  | { id: number; type: 'selectionFilter' }
  /** Item L10i5: Select > More…'s dialog (leve_select_dialog); null without a context item. */
  | { id: number; type: 'selectDialog' }
  /** The settings of an instrument or, with `staff`, of a staff (item L5l4), by its index in the score. */
  | { id: number; type: 'layoutSettings'; staff: boolean; index: number }
  /** The Instruments dialog's data (leve_instruments, item L5l6). */
  | { id: number; type: 'instruments' }
  /** Item L10a2: the New score dialog's templates (res/templates.json, downloaded the first time). */
  | { id: number; type: 'templates' }
  /** Item L10a2: the first page of the template `index` (of 'templates'), as the dialog's preview draws it
   *  (leve_template_preview); null when it does not read. */
  | { id: number; type: 'templatePreview'; index: number }
  /** The score orders of the Layout panel's "More options" (leve_score_orders, item L5l9). */
  | { id: number; type: 'scoreOrders' }
  /** The instruments' names in the app's language (leve_instruments_translate, items L5l11 and L5l12:
   *  locales/instruments.<code>.data.ts), given before the Instruments dialog and before an import; the worker keeps
   *  them. Answers how many translations the engine got (0 when it had them, or before it started: then when it starts). */
  | { id: number; type: 'instrumentTexts'; texts: string }
  | { id: number; type: 'close' }
  | { id: number; type: 'stats' }
  /** Writes the open score. `name` is the file's name without the suffix (and the folder's, for "mscx").
   *  `options` are the export dialog's, as leve_export takes them: for MusicXML [export the layout (1 or 0),
   *  breaks (0 all, 1 manual only, 2 none)], for MIDI [expand repeats, export RPNs]; for PDF [transparent background,
   *  grayscale] and SVG [transparent background], which the worker writes from the pages' draw commands (item L6b).
   *  `notation`: what is written (item L7b), -1 the score itself (the default) or an ExportRow's; for PDF, several
   *  in one file (`notations`, UnitType::MULTI_PART). `title`: the PDF's title (projectWorkTitleAndPartName), and
   *  `scoreName` the SVG's (score->name(): a part's name), when they are not the score's. Item L10u2: `thumbnail`, of
   *  "mscz" and "mscx", the PNG the page drew of page 1 (png.ts, writeThumbnail), which the file gets as the desktop's
   *  save draws it; without one, the opened file's. */
  | {
      id: number;
      type: 'write';
      format: WriteFormat;
      name: string;
      options?: number[];
      notation?: number;
      notations?: number[];
      title?: string;
      scoreName?: string;
      thumbnail?: Uint8Array;
    }
  /** Links the engine to the audio engine (MuseAudio.js in the page's AudioWorklet): `port` is the other end of
   *  the port the worklet got. From then on the worker sends the page a PlayEvent when the playback state changes. */
  | { id: number; type: 'playInit'; port: MessagePort }
  /** The page's audio output is open and the audio engine has the sound font. */
  | { id: number; type: 'playStart'; sampleRate: number; samplesPerChannel: number }
  /** Item L5v: the page lets the audio engine go while nothing plays (it closes the AudioContext after the answer).
   *  The engine keeps the score's mixer, speed, loop and settings, and where its playback stood; the next Play links a
   *  new one ('playInit', 'playStart'). `released` is false when none was linked. */
  | { id: number; type: 'playRelease' }
  | { id: number; type: 'playCommand'; command: PlayCommand; value?: number }
  /** A MIDI keyboard's messages (item L5r, midiDevices.ts): one 20 ms batch of MIDI 1.0 channel messages packed as
   *  WinMM gives them (status | data1 << 8 | data2 << 16), for the sound preview (leve_play_midi_input). Heard only while
   *  the audio engine runs and has the open score's tracks. Item L5r2: `flags`, MIDI_PLAY_* of midiInput.ts added up
   *  (the notes heard, in note input with the notes the action "midi-input" entered, with velocity and duration, the
   *  written pitch). */
  | { id: number; type: 'midiInput'; messages: number[]; flags: number }
  /** File > Export of an audio format (leve_play_export): the audio engine renders the open score offline, with its
   *  mixer, and writes the file. `options` are [sample rate, sample format (0 for the lossy formats, 1 16-bit,
   *  2 24-bit, 3 32-bit float), bit rate in kbit/s]. The audio must have started (the page's first Play does it).
   *  Meanwhile the worker sends ExportProgressEvents. Does not hold back the requests after it. `silence`: seconds of
   *  silence before and after, which the video export asks for (item L6g). */
  | {
      id: number;
      type: 'exportAudio';
      format: AudioFormat;
      name: string;
      options: [number, number, number];
      silence?: [leading: number, trailing: number];
      /** The notation written, whose mute and solo play (item L7b): -1 the score itself (the default), or an ExportRow's. */
      notation?: number;
    }
  /** File > Export > MP4 video (item L6g): the open score laid out as the video shows it (VideoWriter::prepareScore),
   *  and what each frame shows (VideoPlan). Until 'videoEnd' the pages are the video's: 'page' requests from the view
   *  wait, and 'videoPage' draws the video's pages. */
  /** `notation`: the notation the video is of (item L7b), as for 'exportAudio'. */
  | { id: number; type: 'videoBegin'; flexible: boolean; width: number; height: number; fps: number; leading: number; trailing: number; notation?: number }
  /** `dpi`: the logical dpi of the frames' image (item L4t6). */
  | { id: number; type: 'videoPage'; index: number; dpi?: number }
  | { id: number; type: 'videoEnd' }
  /** Cancel in the audio export's progress: the export ends at once (its late file is dropped). Not queued. */
  | { id: number; type: 'exportAudioAbort' }
  /** The sounds the open score's tracks can ask the audio engine for (soundParts.ts). Needs no audio. */
  | { id: number; type: 'playSounds' }
  | { id: number; type: 'playState' }
  /** A left click on a page (item L5j, leve_select): x, y and the hit width in the units of the page's draw commands;
   *  `modifiers` 1 Shift, 2 Ctrl; `playing`: the score plays, and the click only moves the playback. Item L10i: 16 in
   *  `modifiers`, the right button's press, which answers with the context menu's state (SelectionState.context). */
  | { id: number; type: 'select'; page: number; x: number; y: number; width: number; modifiers: number; playing: boolean }
  /** Item L10i: what the score's context menu shows now, for the keyboard (Shift+F10, the menu key: leve_context_menu);
   *  `press`: after a press of the right button on no page, which hits nothing (the hit context let go). */
  | { id: number; type: 'contextMenu'; press: boolean }
  /** The "escape" action with a selection (leve_select_clear). */
  | { id: number; type: 'selectClear' }
  /** The selection as it is (after the view changed). */
  | { id: number; type: 'selection' }
  /** Item L10n2: View > Timeline's rows for the notation shown (leve_timeline_json); null without a score. */
  | { id: number; type: 'timeline' }
  /** The selected elements of a page, drawn in their selection colors (leve_selection_page_json); null when it has none.
   *  Item L10m6: `region`, only those in that part of the page, as the 'page' request's (leve_selection_region_json). */
  | { id: number; type: 'selectionPage'; index: number; region?: [number, number, number, number] }
  /** Item L10m4: the panel of the horizontal continuous view (leve_continuous_panel): `x`, where the view's left edge
   *  is on the page, and `width`, the width the answer before gave (0 at first), in the units of its draw commands. */
  | { id: number; type: 'continuousPanel'; x: number; width: number }
  /** Item L5j2: a selection action by its MuseScore code (the arrows, Shift and the arrows, Ctrl+A...: leve_select_action). */
  | { id: number; type: 'selectAction'; code: string }
  /** Item L5j2: a double click, as 'select' takes a click (leve_select_double). */
  | { id: number; type: 'selectDouble'; page: number; x: number; y: number; width: number; modifiers: number }
  /** Item L5j2: Shift and a drag (leve_select_lasso): `start` on its first step, `end` on release. Answers null when
   *  it started on an element (no lasso). Item L5j3: `rects` is the lasso on each page it covers, in the page order and
   *  each in its page's units, and `at` where the drag started. */
  | { id: number; type: 'selectLasso'; at: { page: number; x: number; y: number }; rects: LassoRect[]; width: number; start: boolean; end: boolean }
  /** Item L5j2: the selection as text, kept when the engine opens another score, and given back when this one opens
   *  again; of each of its notations, the score and its parts (item L5j3). */
  | { id: number; type: 'selectionSave' }
  | { id: number; type: 'selectionRestore'; saved: string }
  /** Item L5j2: the status bar's texts in the app's language (locales/status.<code>.data.ts); the worker keeps them. */
  | { id: number; type: 'statusTexts'; texts: string }
  /** Item L5j2: the element the last click or action chose, heard (leve_play_element), with the audio engine there. */
  | { id: number; type: 'playElement' }
  /** Item L3f: the Braille panel's text after `change` (leve_braille). The first downloads the braille part and the
   *  liblouis tables (res/braille), and starts the panel with `prefs`, Preferences > Braille (item L3f3). */
  | { id: number; type: 'braille'; change: BrailleChange; prefs: BraillePrefs }
  /** Item L3f3: Preferences > Braille changed (leve_braille_preferences), for the panel once started: the table's
   *  tables are downloaded first. The text shown stays, as on the desktop. */
  | { id: number; type: 'braillePreferences'; prefs: BraillePrefs }
  /** Item L3f: the cursor moved to `pos` in the panel's text (leve_braille_cursor). */
  | { id: number; type: 'brailleCursor'; pos: number }
  /** Item L3f: keys pressed together in the panel, joined as it joins them ("Ctrl+Left", leve_braille_keys). Item
   *  L3f4: `view`, where the note input starts without a selection (ScoreView.noteInputView), and `errors`, what the
   *  page shows of the edits' errors (editErrors.ts, errorsState). */
  | { id: number; type: 'brailleKeys'; keys: string; view: string; errors: string }
  /** Item L7g: the note input of the notation shown as text, kept when the engine opens another score: with the Braille
   *  panel started, its own and the six-key input's (leve_braille_state); else, item L9c, as the actions keep it
   *  (leve_action_state, once an action loaded the part "edit"); '' when it is not in note input. */
  | { id: number; type: 'noteInputState' }
  /** Item L7g: the score opened again (the engine let it go) back in that note input (leve_braille_resume; item L9c:
   *  leve_action_replay with the code ""). */
  | { id: number; type: 'noteInputResume'; saved: string }
  /** Item L9c: an action of MuseScore by its code (leve_action): the note input's (N, the durations, the letters, Esc,
   *  Delete). `view` and `errors` as 'brailleKeys' takes them. The first downloads the engine's part "edit". */
  | { id: number; type: 'action'; code: string; args?: string; view: string; errors: string; clipboard?: string }
  /** Item L9h: the shadow note of the note input with the mouse at x, y of page `page`, in the units of the page's draw
   *  commands (leve_action_shadow). The first downloads the engine's part "edit". */
  | { id: number; type: 'shadowNote'; page: number; x: number; y: number }
  /** Item L9k2: the shadow note of the note input for the MIDI pitch `pitch` (a key of the piano keyboard under the
   *  mouse: showShadowNoteForMidiPitch, leve_action_shadow_pitch), on the page of the input's segment; null out of note
   *  input and on a drum or tablature staff. The first downloads the engine's part "edit". */
  | { id: number; type: 'shadowPitch'; pitch: number }
  /** Item L10q20: a user's plugin's window closed (PluginRun.session) */
  | { id: number; type: 'pluginClosed'; window: string }
  /** Item L9r8: the note input's preview by duration (NotationInteraction::drawInputPreview: leve_action_preview), the
   *  input's notes drawn at the cursor, on the page it is on; null out of the note input by duration. */
  | { id: number; type: 'inputPreview' }
  /** Item L9r14: the ruler of the note input by duration (NotationRuler::paint: leve_action_ruler), the marks of the
   *  beats and the DURATION_CURSOR icon above the input's staff, on the page it is on; null out of the note input by
   *  duration. */
  | { id: number; type: 'inputRuler' }
  /** Item L9r10: the Percussion panel's pads for the drumset of the note input's state (leve_action_percussion); null
   *  without one. The first downloads the engine's part "edit". */
  | { id: number; type: 'percussion' }
  /** Item L9r20: the notation previews of the drums `pitches` of the input's drumset, in pads of `width` by `height`
   *  pixels with `lines` staff lines (leve_action_drum_preview); a drum the drumset has not is left out. */
  | { id: number; type: 'drumPreviews'; pitches: number[]; width: number; height: number; lines: number }
  /** Item L9r23: the cells of the legacy percussion panel (Drumset tools), one for each drum of the input's drumset in
   *  the order of the pitches, each drawn in `width` by `height` pixels (leve_action_drum_cell). */
  | { id: number; type: 'drumCells'; width: number; height: number }
  /** Item L9r11: what Edit strings starts from: the strings and frets of the instrument of the string tunings selected
   *  (leve_action_strings); null without one. */
  | { id: number; type: 'editStrings' }
  /** Item L10h: what the Properties panel shows of the selection (leve_action_inspector); of the score with nothing selected. */
  | { id: number; type: 'inspector' }
  /** Item L10h5: what a properties dialog starts from (leve_action_dialog's `request`) */
  | { id: number; type: 'propertyDialog'; request: string }
  /** Item L10o: the open score's work title now (leve_meta_tag), which File > Project properties and its undo change */
  | { id: number; type: 'workTitle' }
  /** Item L10h5: Edit staff type's preview: the sample score `sample` (called `name`) with the staff type of `args` */
  | { id: number; type: 'staffPreview'; name: string; sample: string; args: string; scale: number }
  /** Item L9r18: what Customize kit starts from: the drumset of the note input's instrument (leve_action_kit); null
   *  without one. */
  | { id: number; type: 'kit' }
  /** Item L9r21: Customize kit's Load… of the drumset file `xml` on the dialog's drumset (`args`, as "percussion-drumset
   *  kit"'s), past the version's warning when `force` (leve_action_kit_load); its Save as… (leve_action_kit_save: the
   *  file of the instrument's drumset); Edit noteheads' lists with their icons of `size` pixels in `color`
   *  (leve_action_kit_noteheads); and the picture of the drum (leve_action_kit_example). */
  | { id: number; type: 'kitLoad'; args: string; xml: string; force: boolean }
  | { id: number; type: 'kitSave' }
  | { id: number; type: 'kitNoteheads'; size: number; color: string }
  /** Item L10c4: Insert special characters' "Musical symbols" list, [name, count] (leve_action_symbol_ranges); and
   *  `count` symbols from `first` of the list `range` (-1: those of "Common symbols"), with icons of `size` pixels in
   *  `color` (leve_action_symbol_icons) */
  | { id: number; type: 'symbolRanges' }
  | { id: number; type: 'symbolIcons'; range: number; first: number; count: number; size: number; color: string }
  /** Item L10c5: the DynamicPopup's buttons, the dynamics drawn in the shown score's music font in `color`
   *  (leve_action_dynamic_icons) */
  | { id: number; type: 'dynamicIcons'; color: string }
  /** Item L10g: the Palettes panel's tree, with the actions' icons and names (paletteData.ts) and the palettes' texts in
   *  the app's language (locales/palette.<code>.data.ts; null in English) (leve_action_palettes); and the cells of a
   *  palette, each `width` by `height` pixels at the palettes' scale `scale`, in `color` (leve_action_palette_cells).
   *  Item L10g2: with `master`, of the master palette tree, which the search filters (`actions` "" keeps the last ones).
   *  Item L10g6: with `editors`, of the Master palette's editors (KeyEditor's and TimeDialog's palettes, with `sigFiles`,
   *  the user's own the page kept, put where the engine reads them first) */
  | {
      id: number;
      type: 'palettes';
      actions: string;
      texts: string | null;
      master?: boolean;
      editors?: boolean;
      tree?: string | null;
      sigFiles?: { keys: Uint8Array | null; times: Uint8Array | null };
    }
  /** Item L10g6: a command of the Master palette's editors (leve_action_sig_editor), and an event of a key signature's
   *  canvas `canvas` of `width` by `height` pixels, then drawn (leve_action_key_canvas) */
  | { id: number; type: 'sigEditor'; command: string }
  | { id: number; type: 'keyCanvas'; canvas: number; command: string; width: number; height: number }
  /** Item L10g10: the example `view` of the beam groups `which` drawn at `scale`, its chord `target` the drop target
   *  (-1: none; leve_action_note_groups) */
  | { id: number; type: 'noteGroups'; which: number; view: number; scale: number; target: number }
  /** Item L10g5: an edit of the user's palette tree (leve_action_palette_edit's `command`); "save P" gives the .mpal
   *  file, "load P" reads `file` */
  | { id: number; type: 'paletteEdit'; command: string; file?: Uint8Array }
  /** Item L10g5: the "More" popup of the palette `palette`, with the master palette `master` (-1: of its type) */
  | { id: number; type: 'palettePool'; palette: number; master: number }
  | {
      id: number;
      type: 'paletteCells';
      palette: number;
      width: number;
      height: number;
      scale: number;
      color: string;
      master?: boolean;
      editors?: boolean;
      /** Item L10g9: of the Master palette's Symbols (the last symbolPalette made), the cells from `first`, `count` of
       *  them (0: all) */
      symbols?: boolean;
      first?: number;
      count?: number;
    }
  /** Item L10g9: the Master palette's Symbols' music fonts; and its Symbols made of the SMuFL range `range` (the order of
   *  symbolRanges), in the font `font`, those whose names contain `search`, with the system flag `system` */
  | { id: number; type: 'symbolFonts' }
  | { id: number; type: 'symbolPalette'; range: number; font: number; search: string; system: boolean }
  /** Item L10g4: what a cell (`source`, as "palette-drop" takes it) dragged with the pointer at x, y of page `page` (in
   *  its units) shows, with the keys `keys` (1 Shift, 2 Ctrl) and `pixel` a pixel of the screen in those units
   *  (leve_action_drop_target); nothing of the score changes. */
  | { id: number; type: 'dropTarget'; page: number; x: number; y: number; keys: number; pixel: number; source: string }
  /** Item L10g8: the element selected to be dragged out of the score, drawn alone (leve_action_drag_picture) */
  | { id: number; type: 'dragPicture' }
  | {
      id: number;
      type: 'kitExample';
      pitch: number;
      line: number;
      head: string;
      voice: number;
      stem: number;
      quarter: string;
      width: number;
      height: number;
      color: string;
    }
  /** Item L9r8: the input's notes heard (leve_play_input_notes) and the metronome's click at a raw tick
   *  (leve_play_metronome), with the audio engine there. */
  | { id: number; type: 'playInputNotes' }
  | { id: number; type: 'playMetronome'; tick: number }
  /** Item L9r17: the drum of `pitch` of the input's drumset heard, a pad in the Percussion panel's Preview mode
   *  (leve_play_drum), with the audio engine there. */
  | { id: number; type: 'playDrum'; pitch: number }
  /** Item L9r13: Preferences > Note input's settings the engine uses (leve_note_input_prefs: appPrefs.ts's
   *  noteInputFlags, and the playback duration in ms), kept by the worker for an engine that starts again. */
  | { id: number; type: 'noteInputPrefs'; flags: number; duration: number }
  /** Item L9r19: the grid of the Edit grid dialog (leve_set_grid: 1 / N of a space, horizontal and vertical), kept by the
   *  worker for an engine that starts again. */
  | { id: number; type: 'grid'; horizontal: number; vertical: number }
  /** The mixer panel's channels (leve_mixer). Needs no audio. */
  | { id: number; type: 'mixer' }
  /** A change made in the mixer panel (leve_mixer_set): the channel's id, the field and its value. */
  | { id: number; type: 'mixerSet'; channel: string; field: MixerField; value: number }
  /** A track's new sound, chosen in the mixer panel (leve_mixer_sound): a preset of the SoundFont `font` (bank,
   *  program and name), or with bank -1 the font's "Choose automatically"; with no font, a part's chord symbols play
   *  their staff's sound (item L55). */
  | { id: number; type: 'mixerSound'; channel: string; font: string; bank: number; program: number; name: string }
  /** Whether the track has sound flags, which a new sound takes away (leve_mixer_sound_flags). */
  | { id: number; type: 'mixerSoundFlags'; channel: string }
  /** An effect slot changed (leve_mixer_fx): `slots` are the orders of the slots the channel shows, `order` the
   *  slot's; `effect` is the effect it gets ('' for "No effect"), or `active` switches its effect on or off. */
  | { id: number; type: 'mixerFx'; channel: string; slots: number[]; order: number; effect?: string; active?: boolean }
  /** The open score's audiosettings.json as it would be saved ('' when none would be), to keep for its tab. */
  | { id: number; type: 'mixerSettings' }
  /** Whether the page shows the mixer's meters (leve_mixer_meters): while on, the worker sends MetersEvents. */
  | { id: number; type: 'mixerMeters'; on: boolean };

export type EngineResult = {
  init: { ready: true; audio: AudioFiles | null; video: string | null };
  open: (OpenedScore & HeldScores) | NeedsNames;
  use: (ShownNotation & HeldScores) | null;
  drop: HeldScores;
  page: DrawnPage;
  /** (item L10m2: `mainPages`, the score's own pages in the page view, leve_export_main_pages) */
  exportRows: { rows: ExportRow[]; mainPages: number };
  exportBegin: { pageCounts: number[] };
  exportEnd: ShownNotation | null;
  partsOpen: ShownNotation;
  partClose: ShownNotation;
  view: ShownNotation;
  partsMixer: string[];
  /** `value`: the engine's answer (leve_part_create and leve_part_duplicate: the new row; leve_part_rename: 1 renamed
   *  in the score, 2 a part not made yet, 0 not renamed; the others 1, or 0 when nothing was done). */
  parts: ShownNotation & { value: number; muted?: boolean };
  layout: LayoutState;
  undoHistory: UndoHistory;
  selectionFilter: SelectionFilterState | null;
  selectDialog: SelectDialogData | null;
  /** null when the notation shown has not the instrument or the staff. */
  layoutSettings: InstrumentSettings | StaffSettings | null;
  instruments: InstrumentsCatalog;
  templates: TemplateList;
  templatePreview: TemplatePreview | null;
  scoreOrders: ScoreOrders;
  instrumentTexts: number;
  close: { closed: true };
  stats: EngineStats;
  write: { files: WrittenFile[] };
  playInit: { ready: true };
  playStart: { started: true };
  playRelease: { released: boolean };
  playCommand: PlayState;
  midiInput: PlayState;
  exportAudio: { files: WrittenFile[] };
  exportAudioAbort: { aborted: true };
  videoBegin: VideoPlan;
  videoPage: DrawnPage;
  videoEnd: { ended: true };
  playSounds: TrackSounds[];
  playState: PlayState;
  /** `play`: the playback state, when the playback code is there to hear of the selection (it moved, or the mute
   *  changed); null before the first Play. */
  select: { selection: SelectionState; play: PlayState | null };
  selectClear: { selection: SelectionState; play: PlayState | null };
  selection: { selection: SelectionState; play: PlayState | null };
  timeline: TimelineData | null;
  contextMenu: ContextMenuState | null;
  selectionPage: DrawnPage | null;
  continuousPanel: ContinuousPanel | null;
  selectAction: { selection: SelectionState; play: PlayState | null };
  selectDouble: { selection: SelectionState; play: PlayState | null };
  selectLasso: { selection: SelectionState; play: PlayState | null } | null;
  selectionSave: string;
  selectionRestore: boolean;
  statusTexts: null;
  playElement: null;
  braille: BrailleText;
  braillePreferences: null;
  noteInputState: string;
  noteInputResume: boolean;
  /** Item L9c: `done`, the action was enabled and done; `announce`, what the screen reader is told (MuseScore's English:
   *  "Input by note name mode", "Normal mode", or ''); `edit`, as 'brailleKeys' gives it: when the action changed the
   *  score (the op to keep: ['edit', …]), or its layouts laid out pages. Item L9f: `error`, the error the desktop shows
   *  in a dialog of its own (interactive()->error), by its English title ("Cannot create tuplet"), or ''. Item L9f2:
   *  `dialog`, the dialog the desktop opens (interactive()->open) with what it needs: "othertupletdialog <number>
   *  <bracket>" (the style's tuplet number and bracket types, as the enums' values), or ''; `warnings`, the windows the
   *  action showed with MessageBox::warning ("Cannot create tuplet with ratio 7/6 for duration 1/2"), in English. */
  action: {
    done: boolean;
    selection: { selection: SelectionState; play: PlayState | null };
    announce: string;
    edit: { op: PartOp | null; shown: ShownNotation } | null;
    errors: string[];
    error: string;
    dialog: string;
    warnings: OpenWarning[];
    /** Item L9r4: what a copy, a cut or a swap put on MuseScore's clipboard ("<MIME type>\n<data>"), for the system's */
    copied?: string;
    /** Item L10c: a copy of the text edited: its plain text, which goes on the system's clipboard too */
    copiedText?: string;
    /** Item L10e: the text the system's clipboard takes alone (Copy lyrics to clipboard; what is left of a text pasted
     *  into a lyric, for the next paste) */
    systemText?: string;
    /** Item L9r8: the input's notes are to be heard ('playInputNotes'): the pitch chosen in the note input by duration. */
    playInput?: boolean;
    /** Item L9r8: the metronome's click at this raw tick ('playMetronome'): the real-time advance by the pedal. */
    metronome?: number;
    /** Item L9r11: the action changed the score outside the undo stack (Edit strings' OK), which marks it not saved. */
    outsideStack?: boolean;
    /** Item L9k: the notes a MIDI key entered ("midi-input": NotationMidiInput's notesReceived), as the piano keyboard
     *  marks them (PianoKeys). */
    midiKeys?: PianoKeys;
    /** Item L10q6: "plugin-run" of a plugin's window: its controls as the script left them, by their QML ids */
    pluginIds?: Record<string, unknown>;
  };
  /** Item L9h: null where there is no place for a note (or out of note input). */
  shadowNote: ShadowNote | null;
  /** Item L9k2: null without a place for it (as 'shadowNote'). */
  shadowPitch: ShadowNote | null;
  pluginClosed: boolean;
  /** Item L9r8: null out of the note input by duration. */
  inputPreview: ShadowNote | null;
  /** Item L9r14: null out of the note input by duration. */
  inputRuler: ShadowNote | null;
  /** Item L9r10: null without a drumset (the panel is disabled). */
  percussion: PercussionPads | null;
  drumPreviews: DrumPreview[];
  drumCells: DrumCell[];
  editStrings: StringsData | null;
  propertyDialog: unknown;
  workTitle: string;
  staffPreview: (DrawnPage & { example: [number, number] }) | null;
  inspector: InspectorState | InspectorScore | null;
  kit: KitData | null;
  kitLoad: KitLoaded | null;
  kitSave: string | null;
  kitNoteheads: KitNoteheads | null;
  symbolRanges: [string, number][];
  symbolIcons: SymbolIcons | null;
  dynamicIcons: DynamicIcons | null;
  palettes: PaletteData[] | null;
  paletteEdit: PaletteEdit;
  palettePool: PalettePool | null;
  paletteCells: PaletteCells | null;
  symbolFonts: SymbolFonts | null;
  symbolPalette: SymbolPalette | null;
  sigEditor: SigEditor;
  keyCanvas: KeyCanvas | null;
  noteGroups: NoteGroupsDrawn | null;
  dropTarget: DropTarget | null;
  dragPicture: ShadowNote | null;
  kitExample: KitExample | null;
  playInputNotes: null;
  playMetronome: null;
  playDrum: null;
  /** Item L9r13: `redraw`, the score is drawn otherwise (a color of the notes changed): the view asks for its pages
   *  again. */
  noteInputPrefs: { redraw: boolean };
  grid: null;
  /** `selection`: when the cursor was on an element, which is selected, as 'select' answers; else null. */
  brailleCursor: { braille: BrailleText; selection: { selection: SelectionState; play: PlayState | null } | null };
  /** null for keys that do nothing (in navigation mode, only the moves do something). */
  /** Item L3f2: `announce`, what the screen reader is told ('input', 'navigation', 'tuplet <n>' or ''); `edit`, when
   *  the keys changed the score: the op to keep (done again when the engine opens the score again) and the notation
   *  as it is now. Item L9b: also when they did not change it but their layouts laid out pages (`op` null). */
  brailleKeys: {
    braille: BrailleText;
    selection: { selection: SelectionState; play: PlayState | null };
    announce: string;
    edit: { op: PartOp | null; shown: ShownNotation } | null;
    /** Item L3f4: the errors to show, by MScore::errorToString's names (editErrors.ts) */
    errors: string[];
  } | null;
  mixer: MixerState;
  mixerSet: { mixer: MixerState; play: PlayState };
  mixerSound: { mixer: MixerState; play: PlayState };
  mixerSoundFlags: boolean;
  mixerFx: { mixer: MixerState; play: PlayState };
  mixerSettings: string;
  mixerMeters: { on: boolean };
};

/** A channel of the mixer (MixerChannelItem): a track of the score, an aux channel or the master output. `volume`
 *  is in dB (-60 to 12), `balance` from -1 (left) to 1, `sends` the aux sends (amount from 0 to 1, on or off).
 *  `forceMute`: muted because another track is soloed. */
export interface MixerChannel {
  id: string;
  kind: 'instrument' | 'secondary' | 'chords' | 'metronome' | 'aux' | 'master';
  /** The part's name (a secondary instrument's track name), for a track. */
  name?: string;
  /** An aux channel's number from 0, and the id of its one effect ("Muse Reverb"), if it has one. */
  index?: number;
  effect?: string;
  volume: number;
  balance: number;
  muted: boolean;
  solo: boolean;
  forceMute: boolean;
  sends: [amount: number, active: boolean][];
  /** The effects (OutputResourceItem), by their order in the chain: the effect's id ('' for a blank slot) and
   *  whether it is on. */
  fx: [order: number, id: string, active: boolean][];
  /** A track's sound (InputResourceItem). */
  sound?: MixerSound;
  /** Item L55, of the track of a part's chord symbols: whether it plays the sound of the part's staff (and follows it),
   *  that sound (null for a drum kit), and whether the sound it has by itself is the guitar's (else the piano's). */
  chords?: { same: boolean; staff: MixerSound | null; guitar: boolean };
}

/** The sound a track plays: the audio engine's resource id, whether it is a SoundFont's, its title
 *  (audioSourceName), and for a SoundFont the font's name and the preset's bank and program (-1 when the font
 *  chooses automatically). */
export interface MixerSound {
  id: string;
  fluid: boolean;
  title: string;
  font: string;
  bank: number;
  program: number;
}

export interface MixerState {
  channels: MixerChannel[];
  /** The effects the audio engine has (MuseFxResolver: only Muse Reverb on the web): id and vendor. */
  effects: [id: string, vendor: string][];
}

/** "send0" and "send1" are an aux send's amount; "send0-on" and "send1-on" switch it. */
export type MixerField = 'volume' | 'balance' | 'mute' | 'solo' | `send${number}` | `send${number}-on`;

/** Sent by the worker without a request, when the playback state changes (at most once per screen frame). */
export interface PlayEvent {
  event: 'play';
  state: PlayState;
}

/** Sent by the worker while the audio engine writes an exported file (SaveSoundTrackProgress): `stage` 1 while it
 *  processes online sounds, 0 while it writes. */
export interface ExportProgressEvent {
  event: 'exportProgress';
  current: number;
  total: number;
  stage: number;
}

/** Sent by the worker while the page shows the mixer's meters, at most once per screen frame: the channels whose
 *  signal changed (by their MixerChannel id), with the pressure of each side in dBFS as the audio engine measured it
 *  (AudioSignalVal, -100 for silence). */
export interface MetersEvent {
  event: 'meters';
  levels: Record<string, [left: number, right: number]>;
}

/** Sent by the worker while it writes a PDF with an SVG image that svgImage.ts does not read as paths (item L4r; a
 *  gradient, text… item L4s): a worker has no SVG decoder, so the page draws the file at `width` × `height` pixels
 *  and answers with a RasterizedMessage of the same `raster`. */
export interface RasterizeEvent {
  event: 'rasterize';
  raster: number;
  bytes: Uint8Array;
  width: number;
  height: number;
}
/** The page's answer to a RasterizeEvent: the pixels, 8-bit RGBA not premultiplied, or null when the file did not
 *  decode. Taken at once, not after the request the worker is busy with. */
export interface RasterizedMessage {
  type: 'rasterized';
  raster: number;
  rgba: Uint8ClampedArray | null;
}

/** `restarted`: the engine broke on the request (a WebAssembly trap, as the desktop app crashes on two MuseData files
 *  of MuseScore's tests) and the worker started a clean one in its place (item L4k): it has no score open, and the
 *  audio engine is no longer linked to it. With `download`, what broke it was a download it waited for that failed
 *  (item L4o). */
/** `missing`: a file the worker downloads for the request did not come (item L29); the engine is as it was. */
/** `readError`: the engine did not open the file (leve_open gave 0), with what its importer or the reader of .mscz files
 *  said ('' when it said nothing), for the desktop's window for a file it cannot read (item L4c); `readCode`, the code
 *  it said that with (engravingerrors.h's Err, by which the desktop picks the window, item L4o3). */
export type EngineResponse =
  | { id: number; ok: true; result: unknown }
  | { id: number; ok: false; error: string; restarted?: true; download?: true; missing?: true; readError?: string; readCode?: number };

/** Item L29: the worker's own script did not come (engineStart.worker.ts), so there is no engine to answer. */
export interface MissingEvent {
  event: 'missing';
}

/** The file suffixes the engine opens: MuseScore's own files and the importers in tools/leve/engine/main.cpp
 *  (initReaders), with the suffixes each MuseScore module registers. */
export const OPEN_SUFFIXES = [
  'mscz', 'mscx', 'mscs', 'mscz~',
  'musicxml', 'xml', 'mxl',
  'gp', 'gpx', 'gp3', 'gp4', 'gp5', 'gtp', 'ptb',
  'mei',
  'tef',
  'mid', 'midi', 'kar',
  'mgu', 'sgu',
  'md',
  'bmw', 'bww',
  'cap', 'capx',
  'ove', 'scw',
  'mnx', 'json',
];

/** What MuseScore Studio also opens and the engine does not yet (their importers still use Qt; docs/LEVE.md),
 *  with the format's name, so the page can say which format it is. None since MNX (item L4c). */
export const NOT_YET_FORMATS: Record<string, string> = {};

/** Item L10o: the error 'write' gives for File > Save selection with the score's selection empty (leve_export's -1),
 *  which the page says as the desktop does (notation::Err::EmptySelection). */
export const EMPTY_SELECTION = 'EmptySelection';

/** A file name's suffix, in lower case ("score.MXL" gives "mxl"; "score.mscz~" gives "mscz~"). */
export const suffixOf = (name: string): string => name.toLowerCase().match(/\.([a-z0-9]+~?)$/)?.[1] ?? '';

/** What the build puts at v/<its hash>/res/manifest.json (tools/leve/manifest.mjs, leve/vite.config.ts); each file of the
 *  lists below is in the folder of its hash too (item L29). */
export interface ResManifest {
  engine: string;
  /** The engine's parts (engine/leve_engine.<part>.wasm, item L4d): the importers, the exporters and playback. */
  parts?: string[];
  files: Record<string, [size: number, hash: string]>;
  start: string[];
  /** Missing when the audio engine was not built (tools/leve/setup.sh). */
  audio?: AudioFiles;
  /** The hash of export/leve_hb.mjs and .wasm (HarfBuzz for PDF and SVG) and of export/leve_ft.mjs and .wasm
   *  (FreeType for SVG, item L6l2), when they were built. */
  fonts?: string;
  /** The hash of video/ (the encoder, the title's font and the end clip of an MP4 video, item L6g), when built. */
  video?: string;
  /** The hash of res/braille.json (item L3f3), the list of the liblouis tables in res/braille, not in `files`. */
  braille?: string;
}

/** res/braille.json (tools/leve/braille-tables.mjs, item L3f3): the liblouis tables, as `files` in ResManifest, and
 *  the tables each includes, by name. */
export interface BrailleIndex {
  files: Record<string, [size: number, hash: string]>;
  includes: Record<string, string[]>;
}

/** Preferences > Braille (BrailleConfiguration, item L3f3): "Braille table for lyrics", as the desktop keeps it
 *  ("Unified English uncontracted braille [en-ueb-g1.ctb]"), and "Interval direction" (BrailleIntervalDirection:
 *  0 Auto, by the clef; 1 Up; 2 Down). */
export interface BraillePrefs {
  table: string;
  direction: 0 | 1 | 2;
}
