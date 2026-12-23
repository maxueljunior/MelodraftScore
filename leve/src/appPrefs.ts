// Edit > Preferences > General, Canvas, Score, Audio & MIDI, Braille and Note input (items L3g, L3h, L3j, L3i, L5l, L5r, L3f3 and L9r7 of
// docs/LEVE.md): the settings of those pages that the app uses, kept in this browser with the desktop's defaults
// (languagesconfiguration.cpp, notationconfiguration.cpp, engravingconfiguration.cpp, audioconfiguration.cpp,
// brailleconfiguration.cpp). The page reads them when they are
// used: the language and the default styles when it loads, the default zoom when a score is first shown, the mouse
// zoom precision at each Ctrl + wheel, the pages' orientation and the low-pass filter when OK keeps them, and the
// mute of a hidden instrument when the Layout panel hides or shows one, and Braille's when the Braille panel starts
// or OK keeps them.
import { OUTPUT_STORE } from './audioOutputs';
import { PREFS_STORE } from './languages';

/** ZoomType (notationtypes.h): Percentage, PageWidth, WholePage, TwoPages. */
export type ZoomType = 0 | 1 | 2 | 3;

export interface AppPrefs {
  /** MuseScore's language code: 'system' (the browser's language), or one of LANGUAGES (preferencesData.ts). */
  language: string;
  /** ui/canvas/zoomDefaultType and ui/canvas/zoomDefaultLevel (a percentage, used with Percentage). */
  zoomType: ZoomType;
  zoomLevel: number;
  /** ui/canvas/zoomPrecisionMouse, 1 to 16: each wheel step zooms by 2^(1/precision). */
  mouseZoomPrecision: number;
  /** ui/canvas/scroll/verticalOrientation: the pages in a column instead of a row. */
  vertical: boolean;
  /** engraving/style/defaultStyleFile, Score > "Style for full score": the file's name and text, null for none.
   *  Every score opened or imported starts from it (EngravingProject::create), as on the desktop (item L3j). */
  scoreStyle: { name: string; text: string } | null;
  /** engraving/style/partStyleFile, Score > "Style for parts": the file's name and text (the browser keeps no
   *  paths), null for none. */
  partStyle: { name: string; text: string } | null;
  /** synthesizer/useSoundFontLowPassFilter, Audio & MIDI > "Use warmer instrument sound" (audioconfiguration.cpp,
   *  on by default): the audio engine's low-pass filter on every MS Basic or SoundFont sound, at once (item L3i). */
  useSoundFontLowPassFilter: boolean;
  /** playback/mixer/muteHiddenInstruments, Audio & MIDI > "Toggle track mute by showing/hiding instruments in the
   *  Layout panel" (playbackconfiguration.cpp, on by default): hiding an instrument in the Layout panel mutes its
   *  tracks, and showing it unmutes them (PlaybackController::onPartChanged, item L5l). */
  muteHiddenInstruments: boolean;
  /** io/inputDeviceId and io/outputDeviceId, Audio & MIDI > "MIDI input" and "MIDI output" (midiconfiguration.cpp,
   *  item L5r): a Web MIDI port's id; for the input "" (the first device) by default, for the output "-1" ("No
   *  device"). midiDevices.ts connects them, as the desktop's MidiInputOutputController does. */
  midiInputDevice: string;
  midiOutputDevice: string;
  /** score/braille/table, Braille > "Braille table for lyrics" (brailleconfiguration.cpp, item L3f3): one of
   *  BrailleConfiguration::brailleTableList (BRAILLE_TABLES, preferencesData.ts), with which the Braille panel
   *  translates the lyrics and texts it shows. */
  brailleTable: string;
  /** score/braille/intervalDirection, Braille > "Interval direction" (BrailleIntervalDirection): 0 Auto (by the clef),
   *  1 Up, 2 Down, how the six-key input reads the intervals it enters. */
  brailleIntervalDirection: 0 | 1 | 2;
  /** score/defaultNoteInputMethod, Note input > "Default input mode" (notationconfiguration.cpp, by note name by
   *  default): the method N and the toolbar's pencil start (item L9r7). */
  defaultNoteInputMethod: NoteInputMethod;
  /** Item L9r13: the rest of Note input that the engine uses (leve_note_input_prefs), with the desktop's defaults (all
   *  on, 500 ms): score/addAccidentalDotsArticulationsToNextNoteEntered ("Apply accidentals, augmentation dots, and
   *  articulations" to the next note entered, else to the previous one); the note heard's "Playback duration" in ms
   *  and "Play chord when editing", "Play chord symbols and Nashville numbers", "Play preview notes with score
   *  dynamics" (PlaybackConfiguration, NotationConfiguration); "Dynamics and hairpins affect" all voices in the
   *  instrument (EngravingConfiguration::dynamicsApplyToAllVoices); fretboard diagrams autofilled when a chord symbol
   *  changes (autoUpdateFretboardDiagrams, the opposite of "Never autofill"); and the two "Note colors" (score/note/
   *  warnPitchRange and warnGuitarBends). */
  applyToNextNote: boolean;
  notePlayDuration: number;
  playChordWhenEditing: boolean;
  playChordSymbolWhenEditing: boolean;
  playPreviewWithScoreDynamics: boolean;
  dynamicsApplyToAllVoices: boolean;
  autoUpdateFretboardDiagrams: boolean;
  colorNotesOutsideRange: boolean;
  warnGuitarBends: boolean;
  /** ui/canvas/useNoteInputCursorInInputByDuration, Note input > "Input by duration cursor" (off by default: "Above
   *  staff"): the note input by duration shows the note input cursor on the staff instead of its ruler above the staff
   *  (NotationRuler, item L9r14). */
  useNoteInputCursorInInputByDuration: boolean;
  /** ui/percussionPanelUseNotationPreview (NotationSceneConfiguration, off by default): the Percussion panel's Layout >
   *  "Notation preview", each pad showing its drum's note on a staff instead of its name (item L9r20). */
  percussionPanelUseNotationPreview: boolean;
  /** Preferences > Percussion (PercussionPreferencesPage.qml, NotationSceneConfiguration, item L9r22): "Open the panel
   *  automatically" (ui/percussionPanelAutoShowMode, PercussionPanelAutoShowMode: 0 when an unpitched percussion staff
   *  is selected, the default; 1 when inputting notation on one; 2 never), "Close the panel automatically"
   *  (ui/autoClosePercussionPanel, on by default) and "Use legacy percussion panel" (the opposite of
   *  ui/useNewPercussionPanel, on by default). */
  percussionPanelAutoShowMode: PercussionAutoShowMode;
  autoClosePercussionPanel: boolean;
  useNewPercussionPanel: boolean;
  /** Item L9r19: the grid of the Inspector's "Configure grid" > Edit grid (ui/application/raster/horizontal and
   *  vertical, 1 to 20, 2 by default): the elements and grips move by at least 1 / N of a space (MScore::hRaster and
   *  vRaster, leve_set_grid). */
  gridHorizontal: number;
  gridVertical: number;
  /** Item L10h: the Properties panel's "Snap to grid" (ui/application/raster/isSnappedToHorizontalGrid and Vertical, off
   *  by default): the grips dragged move by the grid. */
  snapToGrid: boolean;
  /** Item L5r2, a MIDI keyboard's keys (NotationMidiInput, midiInput.ts), with the desktop's defaults:
   *  io/midi/enableInput, Playback > "Enable MIDI input" and Note input > MIDI devices (on: without it the keys do
   *  nothing, MidiInputOutputController); io/midi/useWrittenPitch, Playback > "MIDI input pitch" (written, else
   *  sounding); score/startNoteInputAtSelectionWhenPressingMidiKey, "When pressing a key, begin note input at the
   *  selected measure, note, or rest" (on); io/midi/advanceOnRelease, "Advance to next note on key release" (on: the
   *  MIDI mappings' setting, MidiRemote, item L5r3); io/midi/realtimeDelay, "Delay between notes" in the real-time
   *  methods (750 ms); score/note/playOnMidiInput, "Play MIDI input" (on); and io/midi/
   *  useMidiVelocityAndDurationDuringNoteInput, "Play MIDI notes with velocity and duration during note input" (on). */
  midiInputEnabled: boolean;
  midiUseWrittenPitch: boolean;
  startNoteInputOnMidiKey: boolean;
  advanceOnRelease: boolean;
  realtimeDelay: number;
  playNotesOnMidiInput: boolean;
  useMidiVelocityAndDuration: boolean;
  /** Item L5r3: io/midi/useRemoteControl, Preferences > MIDI mappings > "MIDI remote control" (MidiConfiguration, on):
   *  only greys the page's list and buttons, as on the desktop (MidiRemote::process does not read it). */
  midiUseRemoteControl: boolean;
  /** Item L9k: the piano keyboard's View > number of keys (pianoKeyboard/numberOfKeys, NotationSceneConfiguration: 128,
   *  88, 61, 49 or 25; 88 by default). */
  pianoKeyboardNumberOfKeys: number;
  /** Item L10a2: project/preferredScoreCreationMode (ProjectConfiguration, FromInstruments by default): the tab File > New
   *  opens on, the one the last new score was made from (NewScoreModel::updatePreferredScoreCreationMode). */
  preferredScoreCreationMode: ScoreCreationMode;
  /** Item L10n: View > Navigator (AppShellConfiguration::isNotationNavigatorVisible, a ui setting, hidden by default). */
  navigatorVisible: boolean;
  /** Item L10r3: project/autoSaveEnabled and project/autoSaveInterval (ProjectConfiguration, on and 5 minutes by default),
   *  Preferences > Save & publish > "Auto save every" 1 to 100 min: a copy of each score with changes, kept in this browser
   *  (autosave.ts) and offered back at the next visit. */
  autoSaveEnabled: boolean;
  autoSaveInterval: number;
}

/** PreferredScoreCreationMode (iprojectconfiguration.h), as NewScoreModel names it. */
export type ScoreCreationMode = 'FromInstruments' | 'FromTemplate';

/** PercussionPanelAutoShowMode (notationscenetypes.h): UNPITCHED_STAFF, UNPITCHED_STAFF_NOTE_INPUT, NEVER. */
export type PercussionAutoShowMode = 0 | 1 | 2;

/** The flags leve_note_input_prefs takes for the settings of item L9r13 (main.cpp), added up. */
export function noteInputFlags(prefs: AppPrefs): number {
  return (
    (prefs.applyToNextNote ? 1 : 0) +
    (prefs.dynamicsApplyToAllVoices ? 2 : 0) +
    (prefs.autoUpdateFretboardDiagrams ? 4 : 0) +
    (prefs.colorNotesOutsideRange ? 8 : 0) +
    (prefs.warnGuitarBends ? 16 : 0) +
    (prefs.playChordWhenEditing ? 32 : 0) +
    (prefs.playChordSymbolWhenEditing ? 64 : 0) +
    (prefs.playPreviewWithScoreDynamics ? 128 : 0)
  );
}

/** The two methods the page offers (NoteInputPreferencesModel::noteInputMethods). */
export type NoteInputMethod = 'by-note-name' | 'by-duration';

export const APP_DEFAULTS: Readonly<AppPrefs> = {
  language: 'system',
  zoomType: 0,
  zoomLevel: 100,
  mouseZoomPrecision: 6,
  vertical: false,
  scoreStyle: null,
  partStyle: null,
  useSoundFontLowPassFilter: true,
  muteHiddenInstruments: true,
  midiInputDevice: '',
  midiOutputDevice: '-1',
  brailleTable: 'Unified English uncontracted braille [en-ueb-g1.ctb]',
  brailleIntervalDirection: 0,
  defaultNoteInputMethod: 'by-note-name',
  applyToNextNote: true,
  notePlayDuration: 500,
  playChordWhenEditing: true,
  playChordSymbolWhenEditing: true,
  playPreviewWithScoreDynamics: true,
  dynamicsApplyToAllVoices: true,
  autoUpdateFretboardDiagrams: true,
  colorNotesOutsideRange: true,
  warnGuitarBends: true,
  useNoteInputCursorInInputByDuration: false,
  percussionPanelUseNotationPreview: false,
  percussionPanelAutoShowMode: 0,
  autoClosePercussionPanel: true,
  useNewPercussionPanel: true,
  gridHorizontal: 2,
  gridVertical: 2,
  snapToGrid: false,
  midiInputEnabled: true,
  midiUseWrittenPitch: true,
  startNoteInputOnMidiKey: true,
  advanceOnRelease: true,
  realtimeDelay: 750,
  playNotesOnMidiInput: true,
  useMidiVelocityAndDuration: true,
  midiUseRemoteControl: true,
  pianoKeyboardNumberOfKeys: 88,
  preferredScoreCreationMode: 'FromInstruments',
  navigatorVisible: false,
  autoSaveEnabled: true,
  autoSaveInterval: 5,
};

/** The settings of items L9r13 and L9r14 that are on or off. */
const NOTE_INPUT_SWITCHES = [
  'applyToNextNote',
  'playChordWhenEditing',
  'playChordSymbolWhenEditing',
  'playPreviewWithScoreDynamics',
  'dynamicsApplyToAllVoices',
  'autoUpdateFretboardDiagrams',
  'colorNotesOutsideRange',
  'warnGuitarBends',
  'useNoteInputCursorInInputByDuration',
  'percussionPanelUseNotationPreview',
  'autoClosePercussionPanel',
  'useNewPercussionPanel',
  // (item L5r2)
  'midiInputEnabled',
  'midiUseWrittenPitch',
  'startNoteInputOnMidiKey',
  'advanceOnRelease',
  'playNotesOnMidiInput',
  'useMidiVelocityAndDuration',
  // (item L5r3)
  'midiUseRemoteControl',
] as const;

const STORE = PREFS_STORE;

/** Everything the app keeps in the browser as the desktop keeps its settings, which "Reset preferences" removes
 *  (Settings::reset): Preferences > Import (importPrefs.ts), this file's settings, the audio output (audioOutputs.ts),
 *  the playback settings (main.ts),
 *  the Export dialog's choices (saving.ts), what the Mixer shows and its sound flags warning (mixer.ts), the edits'
 *  errors not to show again (editErrors.ts, ERRORS_STORE). Not the
 *  recent scores nor the sound fonts, which the desktop keeps elsewhere. */
export const SETTINGS_STORES = [
  'leve.prefs.import',
  STORE,
  OUTPUT_STORE,
  'notavia-playback',
  'leve.export',
  'notavia-mixer',
  'notavia-sound-flags-warning',
  'leve.prefs.mscoreErrors',
  // Preferences > Appearance (appearance.ts, item L10r2)
  'leve.appearance',
  // the note input toolbar's buttons (toolbarConfig.ts's TOOLBAR_STORE, item L9r7)
  'leve.toolbar.noteInput',
  // Preferences > MIDI mappings (midiRemote.ts's MIDI_MAPPINGS_STORE, item L5r3: the desktop's Reset preferences removes
  // midi_mappings.xml)
  'leve.midiMappings',
  // Preferences > Shortcuts (shortcutStore.ts: the desktop's Reset preferences deletes the custom shortcuts), > Folders >
  // Plugins (computerFolder.ts) and > Advanced > Palette scale (paletteCommon.ts), item L10r
  'leve.shortcuts',
  'leve.pluginsFolder',
  'leve.paletteScale',
  // View > Playback setup > "Set as default for new scores" (playbackSetup.ts's DEFAULT_PROFILE_STORE, item L10s)
  'leve.defaultSoundProfile',
];

/** The settings as kept, or the defaults (also when the browser keeps nothing for this site). */
export function loadAppPrefs(): AppPrefs {
  const prefs = { ...APP_DEFAULTS };
  try {
    const kept = JSON.parse(localStorage.getItem(STORE) ?? '{}') as Partial<AppPrefs>;
    if (typeof kept.language === 'string') prefs.language = kept.language;
    if ([0, 1, 2, 3].includes(kept.zoomType as number)) prefs.zoomType = kept.zoomType!;
    if (typeof kept.zoomLevel === 'number' && kept.zoomLevel >= 10 && kept.zoomLevel <= 1600) prefs.zoomLevel = Math.round(kept.zoomLevel);
    if (typeof kept.mouseZoomPrecision === 'number' && kept.mouseZoomPrecision >= 1 && kept.mouseZoomPrecision <= 16) {
      prefs.mouseZoomPrecision = Math.round(kept.mouseZoomPrecision);
    }
    if (typeof kept.vertical === 'boolean') prefs.vertical = kept.vertical;
    if (kept.scoreStyle && typeof kept.scoreStyle.name === 'string' && typeof kept.scoreStyle.text === 'string') {
      prefs.scoreStyle = { name: kept.scoreStyle.name, text: kept.scoreStyle.text };
    }
    if (kept.partStyle && typeof kept.partStyle.name === 'string' && typeof kept.partStyle.text === 'string') {
      prefs.partStyle = { name: kept.partStyle.name, text: kept.partStyle.text };
    }
    if (typeof kept.useSoundFontLowPassFilter === 'boolean') prefs.useSoundFontLowPassFilter = kept.useSoundFontLowPassFilter;
    if (typeof kept.muteHiddenInstruments === 'boolean') prefs.muteHiddenInstruments = kept.muteHiddenInstruments;
    if (typeof kept.midiInputDevice === 'string') prefs.midiInputDevice = kept.midiInputDevice;
    if (typeof kept.midiOutputDevice === 'string') prefs.midiOutputDevice = kept.midiOutputDevice;
    if (typeof kept.brailleTable === 'string' && /\[[^\]]+\]/.test(kept.brailleTable)) prefs.brailleTable = kept.brailleTable;
    if ([0, 1, 2].includes(kept.brailleIntervalDirection as number)) prefs.brailleIntervalDirection = kept.brailleIntervalDirection!;
    if (kept.defaultNoteInputMethod === 'by-note-name' || kept.defaultNoteInputMethod === 'by-duration') prefs.defaultNoteInputMethod = kept.defaultNoteInputMethod;
    if ([0, 1, 2].includes(kept.percussionPanelAutoShowMode as number)) prefs.percussionPanelAutoShowMode = kept.percussionPanelAutoShowMode!;
    // (item L9k: PianoKeyboardView::setNumberOfKeys takes these only)
    if ([128, 88, 61, 49, 25].includes(kept.pianoKeyboardNumberOfKeys as number)) prefs.pianoKeyboardNumberOfKeys = kept.pianoKeyboardNumberOfKeys!;
    if (typeof kept.navigatorVisible === 'boolean') prefs.navigatorVisible = kept.navigatorVisible;
    // (item L10r3: IncrementalPropertyControl, 1 to 100 min, in whole numbers)
    if (typeof kept.autoSaveEnabled === 'boolean') prefs.autoSaveEnabled = kept.autoSaveEnabled;
    if (typeof kept.autoSaveInterval === 'number' && kept.autoSaveInterval >= 1 && kept.autoSaveInterval <= 100) {
      prefs.autoSaveInterval = Math.round(kept.autoSaveInterval);
    }
    if (kept.preferredScoreCreationMode === 'FromInstruments' || kept.preferredScoreCreationMode === 'FromTemplate') {
      prefs.preferredScoreCreationMode = kept.preferredScoreCreationMode;
    }
    // (EditGridSizeDialog.qml: 1 to 20 in whole numbers)
    for (const key of ['gridHorizontal', 'gridVertical'] as const) {
      if (Number.isInteger(kept[key]) && kept[key]! >= 1 && kept[key]! <= 20) prefs[key] = kept[key]!;
    }
    if (typeof kept.snapToGrid === 'boolean') prefs.snapToGrid = kept.snapToGrid;
    for (const key of NOTE_INPUT_SWITCHES) if (typeof kept[key] === 'boolean') prefs[key] = kept[key];
    // (IncrementalPropertyControl: 0 to 10000 ms, NotePreviewSection)
    if (typeof kept.notePlayDuration === 'number' && kept.notePlayDuration >= 0 && kept.notePlayDuration <= 10000) {
      prefs.notePlayDuration = Math.round(kept.notePlayDuration);
    }
    // (item L5r2: IncrementalPropertyControlWithTitle, 0 to 10000 ms as the page's other delays)
    if (typeof kept.realtimeDelay === 'number' && kept.realtimeDelay >= 0 && kept.realtimeDelay <= 10000) {
      prefs.realtimeDelay = Math.round(kept.realtimeDelay);
    }
  } catch {
    // no storage here: the defaults
  }
  return prefs;
}

/** Keeps the settings; false when the browser would not keep them (no room, or storage turned off). */
export function saveAppPrefs(prefs: AppPrefs): boolean {
  try {
    localStorage.setItem(STORE, JSON.stringify(prefs));
    return true;
  } catch {
    return false;
  }
}

const startPrefs = loadAppPrefs();
/** The language this page was loaded in (the desktop's activeLanguageCode): another one needs the page loaded again,
 *  as the desktop needs a restart (LanguagesService). */
export const startLanguage = startPrefs.language;
/** The default styles this page was loaded with: the desktop reads them only when it starts (DefaultStyle::init),
 *  so another one is used after the page is loaded again (items L3j and L3h). */
export const startScoreStyle = startPrefs.scoreStyle;
export const startPartStyle = startPrefs.partStyle;
