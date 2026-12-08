// Every text of the app in one place. English is MuseScore Studio's own text; Portuguese (Brazil) uses the names
// of MuseScore's Portuguese translation. The titles of MuseScore's actions (menus, toolbars) come from its source,
// in actionData.ts and menuData.ts (tools/leve/menus.mjs); the rest is here. The other languages (item L3d) are each
// in a file of their own, downloaded before the page starts only by who uses it (locales/<code>.ts): MuseScore's own
// translation of its texts (locales/<code>.data.ts, written by tools/leve/menus.mjs) and the app's messages by hand.
import { ACTIONS } from './actionData';
import { shownShortcut } from './browserKeys';
import { startLanguage } from './appPrefs';
import type { MenuEntry } from './menuData';
import type { NoteKey } from './preferencesDialog';

export type Lang = 'en' | 'pt' | 'es' | 'fr' | 'de' | 'ja' | 'zh';
/** Each language by MuseScore's code (share/locale, Preferences > General) and its BCP 47 tag. */
const CODES: Record<Lang, [string, string]> = {
  en: ['en_US', 'en'],
  pt: ['pt_BR', 'pt-BR'],
  es: ['es', 'es'],
  fr: ['fr', 'fr'],
  de: ['de', 'de'],
  ja: ['ja', 'ja'],
  zh: ['zh_CN', 'zh-CN'],
};
/** With "System default", the first of the browser's languages the app has, as LanguagesService::effectiveLanguageCode
 *  takes the first of the system's (with "zh" for zh_CN and "en" for en_US); a language the app has only in another
 *  country's form (pt-PT, es-MX, zh-TW) gets that one (decision of items L3g and L3d), and English when none. */
function systemLanguage(): Lang {
  for (const tag of navigator.languages?.length ? navigator.languages : [navigator.language ?? 'en']) {
    const base = tag.toLowerCase().split(/[-_]/)[0];
    if (base in CODES) return base as Lang;
  }
  return 'en';
}
const chosen = (Object.keys(CODES) as Lang[]).find((l) => CODES[l][0] === startLanguage);

/** The titles of MuseScore's texts in a language other than English and Portuguese (locales/<code>.data.ts). */
export interface LocaleData {
  /** The titles of menuData.ts's MENUS and then PLAYBACK_SETTINGS, in their order, separators left out. */
  menus: string[];
  /** By action code, as actionData.ts's ACTIONS. */
  actions: Record<string, string>;
  undo: { undo: string; redo: string; names: Record<string, string>; counted: Record<string, string[]> };
  /** preferencesData.ts: the pages by id, the texts by key, and SHORTEST_NOTES's in its order. */
  prefs: { pages: Record<string, string>; texts: Record<string, string>; shortest: string[] };
  /** File > Export's texts, by their English (msText). */
  texts: Record<string, string>;
}
/** A language other than English and Portuguese: MuseScore's texts, and the app's messages and the Preferences
 *  dialog's notes. */
export interface Locale extends LocaleData {
  messages: Record<MessageKey, string>;
  notes: Record<NoteKey, string>;
}
const LOADERS: Record<Exclude<Lang, 'en' | 'pt'>, () => Promise<{ default: Locale }>> = {
  es: () => import('./locales/es'),
  fr: () => import('./locales/fr'),
  de: () => import('./locales/de'),
  ja: () => import('./locales/ja'),
  zh: () => import('./locales/zh'),
};

/** The language of Preferences > General (item L3g) when the page loaded, or with "System default" the browser's.
 *  English if the file of the language did not come. */
export let lang: Lang = chosen ?? systemLanguage();
/** The file of the language, when it is not English or Portuguese. */
export let locale: Locale | null = null;
/** The app's language as a BCP 47 tag (for <html lang>, dates and numbers). */
export let langTag = CODES[lang][1];
/** Done when the language's file has come (at once for English and Portuguese): boot.ts starts the app only then.
 *  Not a top-level await, which would make the bundler split the app's first download into more files. */
export const localeReady: Promise<void> =
  lang === 'en' || lang === 'pt'
    ? Promise.resolve()
    : LOADERS[lang]().then(
        (module) => void (locale = module.default),
        (error: unknown) => {
          console.error(`The ${CODES[lang][0]} texts did not come:`, error);
          lang = 'en';
          langTag = CODES.en[1];
        },
      );

const en = {
  menus: 'Menus',
  menu: 'Menu',
  // The eight menus, as in menuData.ts (which is downloaded only when a menu opens).
  menuFile: '&File',
  menuEdit: '&Edit',
  menuView: '&View',
  menuAdd: '&Add',
  menuFormat: 'F&ormat',
  menuTools: '&Tools',
  menuPlugins: '&Plugins',
  menuHelp: '&Help',
  homeLink: 'Notavia: Home',
  areas: 'Areas',
  home: 'Home',
  score: 'Score',
  publish: 'Publish',
  openScores: 'Open scores',
  closeScore: 'Close %1',
  switchScore: 'Open score: %1. Switch score',
  // Parts (item L7): MuseScore's File > Parts dialog (PartsDialog.qml) and the parts' tabs
  partsMenu: 'Parts…',
  partsTitle: 'Parts',
  partOf: '%1 (part of %2)',
  closePart: 'Close the part %1',
  partsHelp: 'A part is the music of one or more instruments on pages of its own, for the players. Choose the parts to open: each gets a tab after the score’s, and one not made yet is made then. Create new part, and the … button of each part, make, duplicate, rename, reset and delete parts.',
  createNewPart: 'Create new part',
  partName: 'Name',
  openAll: 'Open all',
  openSelected: 'Open selected',
  partOpen: 'open',
  partNotMade: 'not made yet: made when opened',
  noParts: 'This score has no instruments, so it has no parts.',
  // Item L7a: making and editing parts (PartListModel, PartDelegate.qml), and a score not saved
  partBaseName: 'Part',
  partCopyWord: '(copy)',
  partActions: 'Actions for the part %1',
  partNameLabel: 'Name of the part',
  duplicate: 'Duplicate',
  rename: 'Rename',
  reset: 'Reset',
  delete: 'Delete',
  resetWhy: 'A part not made yet has nothing to reset',
  resetPartAsk: 'Are you sure you want to reset this part?',
  deletePartAsk: 'Are you sure you want to delete this part?',
  yes: 'Yes',
  no: 'No',
  nameExists: 'Name already exists',
  notSaved: 'Not saved',
  saveBeforeClosing: 'Do you want to save changes to the score “%1” before closing?',
  changesLost: 'Your changes will be lost if you don’t save them.',
  dontSave: 'Don’t save',
  save: 'Save',
  playback: 'Playback controls',
  noteInput: 'Note input',
  elapsed: 'Elapsed time',
  position: 'Measure and beat',
  tempo: 'Tempo',
  pause: 'Pause',
  speed: 'Speed',
  speedTitle: 'Tempo and playback speed',
  speedReset: 'Reset',
  audioPreparing: 'Getting the sound ready…',
  audioDownloading: 'Downloading the sounds: %1 of %2 MB…',
  audioStarting: 'Starting the sound…',
  audioUnsupported: 'This browser cannot play sound on this page.',
  audioNotBuilt: 'This copy of Notavia came without its sounds.',
  audioFailed: 'The sound did not start: %1. Press Play to try again.',
  playFailed: 'Could not play: %1',
  undoRedo: 'Undo and redo',
  exportShort: 'Export',
  panels: 'Panels',
  more: 'More',
  palettes: 'Palettes',
  layout: 'Layout',
  properties: 'Properties',
  selection: 'Selection',
  selectionFilter: 'Selection filter',
  mixer: 'Mixer',
  piano: 'Piano',
  pianoKeyboard: 'Piano keyboard',
  timeline: 'Timeline',
  closePanel: 'Close the panel',
  panelOptions: 'More options',
  notYet: 'Not available yet',
  notYetOf: '%1: not available yet',
  panelEmpty: 'Not available yet. To write notes, use the note input toolbar above the score.',
  pageView: 'Page view',
  zoom: 'Zoom',
  zoomBox: 'Zoom percentage',
  pageOf: 'Page %1 of %2',
  pageLabel: 'Page %1 of %2',
  scores: 'Scores',
  plugins: 'Plugins',
  learn: 'Learn',
  homeNav: 'Home',
  search: 'Search',
  searchScores: 'Search scores',
  newScore: 'New score',
  openOther: 'Open other…',
  name: 'Name',
  modified: 'Modified',
  pages: 'Pages',
  pagesCount: '%1 pages',
  pageCount1: '1 page',
  today: 'Today, %1',
  yesterday: 'Yesterday, %1',
  noRecent: 'No recent scores yet.',
  noRecentHint: 'Open a score from your device (MuseScore, MusicXML, Guitar Pro, MEI or TablEdit), or drop one here. It stays on this device, in this browser.',
  noMatch: 'No recent score matches “%1”.',
  removeRecent: 'Remove %1 from the list',
  drop: 'Drop a score file here to open it.',
  fine: 'Notavia is free and open source (GPL-3.0), made from the code of MuseScore Studio 4.7.6. An independent project, not affiliated with or endorsed by Muse Group. Your score stays on your device: nothing is sent.',
  pluginsPage: 'Plugins are not available yet.',
  guideMenu: 'Guide: your first score',
  guideTitle: 'Your first score',
  guideStrip: 'A guide of about five minutes: create, write notes, play, save and export, on the real screen.',
  guideOpen: 'Open the guide',
  guideHide: 'Hide (the guide stays in Help and in Learn)',
  publishNotYet: 'Publish: not available yet',
  starting: 'Starting…',
  ready: 'Ready.',
  opening: 'Opening %1…',
  openFailed: 'Could not open %1: %2',
  // The desktop's window for a file it cannot read (ProjectActionsController::warnProjectCannotBeOpened), item L4k
  cannotRead: 'Cannot read file %1',
  readError: 'An error occurred while reading this file.',
  // ... its texts for a file not found and for one that did not open (Err::FileNotFound and FileOpenError), item L4o
  notFoundBody: 'This file does not exist or cannot be accessed at the moment.',
  openErrorBody: 'This file could not be opened. Please make sure that MuseScore Studio has permission to read this file.',
  // The importers' errors (engravingerrors.h, make_ret), in English: translated by engineText (item L4o).
  errUnknown: 'Unknown error',
  errBadFormat: 'Bad format',
  errUnknownType: 'Unknown filetype',
  errOld300: 'This file was last saved in a development version of 3.0.',
  errCorrupted: 'File “%1” is corrupted.',
  errCriticallyCorrupted: 'File “%1” is critically corrupted and cannot be processed.',
  // The desktop's window for a file critically corrupted (warnProjectCriticallyCorrupted), item L4o2
  corruptedTitle: 'File “%1” is corrupted and cannot be opened',
  corruptedHelp: 'Get help for this issue on MuseScore.org.',
  getHelp: 'Get help',
  // The details of a window (StandardDialog's toggle and ErrorDetailsView), item L4o2
  showDetails: 'Show details',
  hideDetails: 'Hide details',
  copyDetails: 'Copy',
  detailsCopied: 'Error details have been copied to the clipboard.',
  // A download the engine waited for that failed (item L4o): the desktop has nothing to download
  downloadFailed: 'Could not open %1: a file it needs did not download. Check the connection and try again.',
  // A file that takes long to open, with Cancel (item L4q): the desktop has no such window (it hangs as long as the file)
  slowOpen: 'Opening %1 is taking longer than usual.',
  slowOpenHint: 'A long score can take a minute, and some files never finish opening. Cancel stops it; your other scores stay as they were.',
  openCancelled: 'Opening %1 was cancelled.',
  ok: 'OK',
  // The engine's warnings (MessageBox::warning, item L4l), in English: translated by engineText.
  importCapella: 'Import Capella',
  importFailed: 'Import failed: %1',
  // Item L9f2: Score::addTuplet's window for a ratio that gives no note value (7/6 on a half note)
  tupletBadRatio: 'Cannot create tuplet with ratio %1 for duration %2',
  engineFailed: 'The engine did not start: %1',
  notAScore: '%1 is not a score file Notavia opens. It opens MuseScore files (.mscz, .mscx), MusicXML (.musicxml, .xml, .mxl), Guitar Pro, MEI and TablEdit.',
  formatNotYet: '%1 cannot be opened yet: Notavia does not open %2 files yet.',
  recentGone: 'This recent file is no longer stored in this browser.',
  clearRecent: 'Clear recent files',
  noScoreOpen: 'Open a score first.',
  nothingToUndo: 'Nothing to undo.',
  nothingToRedo: 'Nothing to redo.',
  undone: 'Undone: %1',
  redone: 'Redone: %1',
  // File > Save and File > Export (saving.ts). MuseScore's texts where it has them (project/export, project/save).
  exportTitle: 'Export',
  selectParts: 'Select parts to export',
  mainScore: 'Main score',
  // File > Export's files (ExportDialogModel::availableUnitTypes) and the names ExportProjectScenario suggests (item L7b)
  unitPerPart: 'Each part to a separate file',
  unitMultiPart: 'All parts combined in one file',
  scoreAndPartsFile: 'Score_and_Parts',
  partsFile: 'Parts',
  selectAll: 'Select all',
  clearSelection: 'Clear selection',
  exportSettings: 'Export settings',
  formatLabel: 'Format:',
  fileTypeLabel: 'File type:',
  expandRepeats: 'Expand repeats',
  exportRpns: 'Export RPNs',
  meiLayout: 'Include page and system breaks',
  meiIds: 'Use MuseScore element IDs',
  lrcEnhanced: 'LRC enhanced format',
  jsonIndent: 'JSON indent:',
  noLineBreaks: 'No line breaks',
  spaces: '%1 space(s)',
  mnxBeams: 'Export beams',
  mnxBeamsHint: 'Disable to let the importing app choose beam groupings.',
  mnxRests: 'Export rest positions',
  mnxRestsHint: 'Enable to export the staff line of every rest. Disable to let the importing app decide.',
  midiNote: 'Each selected part will be exported as a separate MIDI file.',
  resolution: 'Resolution:',
  dpi: 'dpi',
  transparentBg: 'Transparent background',
  grayscale: 'Grayscale',
  illustratorCompat: 'Masking compatibility (Adobe Illustrator only)',
  pagesNote: 'Each page of the selected parts will be exported as a separate %1 file.',
  sampleRate: 'Sample rate:',
  bitRate: 'Bit rate:',
  sampleFormat: 'Sample format:',
  hz: '%1 Hz',
  kbits: '%1 kBit/s',
  int16: '16-bit integer',
  int24: '24-bit integer',
  float32: '32-bit float',
  audioNote: 'Each selected part will be exported as a separate audio file.',
  videoResolution: 'Video resolution',
  videoLayout: 'Video layout',
  usePageLayout: 'Use page layout',
  reflowVideo: 'Reflow to fit video resolution',
  videoNote: 'Each selected part will be exported as a separate video file.',
  videoTime: 'Making the video takes several times as long as the music lasts, and longer in 1440p and 2160p. It can be cancelled at any time.',
  videoNotBuilt: 'this build has no MP4 video export',
  exportingAudio: 'Exporting audio…',
  exportedFiles: 'Exported %1 files into %2.',
  downloadedFiles: '%1 files are in your downloads.',
  fileExists: 'File already exists',
  fileExistsAsk: 'A file already exists with the filename %1. Do you want to replace it?',
  replace: 'Replace',
  replaceAll: 'Replace all',
  skip: 'Skip',
  skipAll: 'Skip all',
  printing: 'Preparing the pages to print…',
  printFailed: 'Could not print %1: %2',
  printNote: 'To print the score, use File > Print in Notavia (Ctrl+P).',
  exportGo: 'Export…',
  exporting: 'Exporting…',
  cancel: 'Cancel',
  close: 'Close',
  downloadNote: 'This browser does not let a page choose the folder: the file goes to your downloads.',
  exported: 'Exported %1.',
  downloaded: '%1 is in your downloads.',
  exportFailed: 'Could not export %1: %2',
  saved: 'Saved %1.',
  saveFailed: 'Could not save %1: %2',
  saving: 'Saving %1…',
  museScoreFile: 'MuseScore file',
  museScoreFolder: 'Uncompressed MuseScore folder (experimental)',
  copySuffix: 'copy',
  chooseFolder: 'Choose folder…',
  chooseFolderAsk: 'Choose the folder where the score’s folder, %1, goes.',
  openFolderAsk: '%1 is a score in an uncompressed folder: its style and its parts are in the files next to it. Choose that folder (%2) so they open too.',
  needsFolder: '%1 did not open: it needs the folder it is in.',
  notInFolder: '%1 is not in the folder %2. Choose the folder that holds it.',
  withoutFolder: '%1 opened without its folder (this browser cannot give a page a folder): the style and the parts next to it did not come.',
  folderRefused: 'the browser did not let the page write in the folder %1',
  fileRefused: 'the browser did not let the page write in the file %1',
  // The file types of MuseScore's Open dialog (ProjectActionsController::selectScoreOpeningFile).
  openAllTypes: 'All supported files',
  openMuseScore: 'MuseScore files',
  openMusicXml: 'MusicXML files',
  openMidi: 'MIDI files',
  openMuseData: 'MuseData files',
  openBb: 'BB files (experimental)',
  openBww: 'Bagpipe Music Writer files (experimental)',
  openCapella: 'Capella files',
  openMnx: 'MNX files (experimental)',
  openOverture: 'Overture / Score Writer files (experimental)',
  openGuitarPro: 'Guitar Pro files',
  openPowerTab: 'Power Tab Editor files (experimental)',
  openMei: 'MEI files',
  openTablEdit: 'TablEdit files (experimental)',
  openFolders: 'Uncompressed MuseScore folders (experimental)',
  openDeveloper: 'MuseScore developer files',
  // The mixer panel (mixer.ts): MuseScore's own words (the "playback" context of its translation).
  mxMute: 'Mute',
  mxSolo: 'Solo',
  mxVolume: 'Volume',
  mxPan: 'Pan',
  mxAuxSends: 'Aux sends',
  mxMaster: 'Master',
  mxMetronome: 'Metronome',
  mxChords: 'Chords',
  mxReverb: 'Reverb',
  mxAux: 'Aux %1',
  mxAuxSendShow: 'Aux send %1',
  mxAuxChannelShow: 'Aux channel %1',
  mxSendOn: '%1: send on',
  mxNoScore: 'Open a score to see its mixer.',
  mxFailed: 'The mixer did not change: %1',
  mxSound: 'Sound',
  mxLabels: 'Labels',
  mxFader: 'Fader',
  mxMuteSolo: 'Mute and solo',
  mxName: 'Name',
  mxView: 'View',
  mxPlaybackSetup: 'Playback setup',
  mxChooseAuto: 'Choose automatically',
  mxSoundFonts: 'SoundFonts',
  mxMoreSounds: 'Get more sounds',
  mxBank: 'Bank %1',
  mxBankPreset: 'Bank %1, preset %2',
  mxNoSounds: 'The sounds could not be listed: this copy of the app has no sound.',
  mxAudioFx: 'Audio FX',
  mxNoFx: 'No effect',
  mxMoreFx: 'Get more effects',
  mxFxOn: '%1: on',
  mxChangeSoundAsk: 'Are you sure you want to change this sound?',
  mxChangeSoundText: 'Sound flags on this instrument may be reset, but staff text will remain. This action can’t be undone.',
  mxChangeSound: 'Change sound',
  dontShowAgain: 'Don’t show again',
  // The Layout panel (layout.ts, item L5l): MuseScore's words, then the app's
  layoutAdd: 'Add',
  layoutMoveUp: 'Move selected instruments up',
  layoutMoveDown: 'Move selected instruments down',
  layoutRemove: 'Remove selected instruments',
  layoutVisible: 'Visible',
  layoutHidden: 'Hidden',
  hideInstrument: 'Hide instrument',
  showInstrument: 'Show instrument',
  // Its staves (item L5l2): StaffControlTreeItem, StaffTreeItem, VisibilityControls and LayoutPanelItemDelegate
  layoutAddStaff: 'Add staff',
  layoutLinked: '[LINK] %1',
  layoutSettings: 'Settings',
  layoutExpand: 'Expand',
  layoutCollapse: 'Collapse',
  hideStaff: 'Hide staff',
  showStaff: 'Show staff',
  // Its control bar and the eye in a part (item L5l3): LayoutControlPanel, LayoutPanel and NotationParts::insertPart
  layoutMoveUpStaves: 'Move selected staves up',
  layoutMoveDownStaves: 'Move selected staves down',
  layoutRemoveStaves: 'Remove selected staves',
  layoutEmpty: 'There are no instruments in your score. To choose some, press <b>Add</b>.',
  addInstrument: 'Add instrument',
  // The settings (item L5l4): InstrumentSettingsPopup, StaffSettingsPopup and PartTreeItem::resetAllFormatting
  isNameMain: 'Name on main score',
  isNamePart: 'Name on part score',
  isAbbreviation: 'Abbreviated name',
  isHideEmpty: 'Hide empty staves',
  isAuto: 'Auto',
  isAlwaysHide: 'Always hide',
  isNeverHide: 'Never hide',
  isHideTogether: 'Only hide staves on a system if the entire instrument is empty',
  isReplace: 'Replace instrument',
  isResetFormatting: 'Reset all formatting',
  ssType: 'Staff type',
  ssVoices: 'Voices visible in the score',
  ssSmall: 'Small staff',
  ssCutaway: 'Hide all measures that do not contain notation (cutaway)',
  ssHideEmpty: 'Hide empty staves',
  ssFollow: 'Follow instrument',
  ssAlwaysHide: 'Always hide',
  ssNeverHide: 'Never hide',
  ssShowIfEmpty: 'If the entire system is empty, show this staff',
  ssLinked: 'Create a linked staff',
  ssLinkedText: 'Linked staves contain identical notation (e.g. for guitar tablature)',
  resetFormattingAsk: 'Are you sure you want to reset all formatting?',
  resetFormattingText: 'This action can not be undone',
  ssOneVoice: 'A staff keeps at least one voice visible.',
  ssOneType: 'This instrument has no other staff type: tablature needs fretted strings, and percussion a drumset.',
  layoutNoScore: 'Open a score to see its instruments.',
  layoutNotInPart: '%1 is not in this part.',
  layoutSelectFirst: 'First select instruments or staves in the list (Ctrl or Shift selects more than one).',
  layoutNotTogether: 'Select rows next to each other: instruments, or staves of one instrument.',
  layoutAtTop: 'The selection is already at the top.',
  layoutAtBottom: 'The selection is already at the bottom.',
  layoutKeepOneStaff: 'An instrument keeps at least one staff.',
  layoutHint: 'Select instruments or staves (Ctrl or Shift for more than one; on a touch screen, Select several) to move them with the arrows or remove them, or drag a row to its place (on a touch screen, hold it first). The eye shows or hides them on the pages shown, and in a part it adds an instrument the part does not have. The cog opens the settings of an instrument or staff. Undo brings any change back. A hidden instrument is also muted, unless Preferences > Audio & MIDI says otherwise.',
  playNoVisible: 'Every instrument is hidden. Show one in the Layout panel to play.',
  // The system markings (item L5l5): LayoutPanelAddButton, LayoutControlPanel, SystemObjectsLayerTreeItem and its popup,
  // then the app's
  layoutAddWhat: 'Add instruments or system markings',
  layoutNewInstrument: 'New instrument',
  layoutAddSystem: 'System markings (tempo, rehearsal marks, etc.)',
  layoutMoveUpSystem: 'Move selected system markings up',
  layoutMoveDownSystem: 'Move selected system markings down',
  layoutRemoveSystem: 'Remove selected system markings',
  layoutSystem: 'System markings',
  layoutSystemHidden: 'System markings hidden',
  layoutListNext: '%1, %2',
  layoutListLast: '%1 & %2',
  sysDisplayHere: 'Display at this position on the score',
  sysMakeVisible: 'Make system marking(s) visible',
  sysMakeInvisible: 'Make system marking(s) invisible',
  layoutSysInPart: 'System markings are arranged in the full score.',
  layoutSysEnough: 'There are already as many rows of system markings as instruments.',
  layoutMulti: 'Select several',
  layoutMultiTip: 'When on, each press on a row adds it to the selection or takes it away.',
  layoutSysTop: 'The system markings at the top of the score stay there. Their cog shows or hides each kind.',
  layoutSysOne: 'System markings move one row at a time.',
  layoutSysNone: 'There are no system markings on this staff yet.',
  layoutSysHint: 'Rows with a dash are the system markings (tempo, rehearsal marks and the like), drawn above the instrument below them: Add > System markings puts in one more, the arrows move it, and its cog shows or hides each kind.',
  // Menus (menus.ts): the row that goes back from a submenu on a phone, and a shortcut the browser keeps (item L3e)
  // The Instruments dialog (item L5l6): ChooseInstrumentsPage.qml, its views and models
  instAddRemove: 'Add or remove instruments',
  instSelect: 'Select instrument',
  instFamily: 'Family',
  instInstruments: 'Instruments',
  instYourScore: 'Your score',
  instOrder: 'Order:',
  instAddSelected: 'Add selected instruments to score',
  instMoveUp: 'Move selected instruments up',
  instMoveDown: 'Move selected instruments down',
  instRemove: 'Remove selected instruments from score',
  instSoloist: 'Soloist:',
  instMakeSoloist: 'Make soloist',
  instUndoSoloist: 'Undo soloist',
  instChoose: 'Choose your instruments by adding them to this list',
  instAll: 'All instruments',
  instTraits: 'traits',
  instCustomized: '%1 (Customized)',
  instCustom: 'Custom',
  // The Layout panel's "More options" (item L5l9): LayoutPanelContextMenuModel
  layoutOrdering: 'Instrument ordering',
  layoutExpandAll: 'Expand all instruments',
  layoutCollapseAll: 'Collapse all instruments',
  instHelp: 'Choose a family, select instruments and add them to your score with the arrow (or a double click). OK applies the list: an instrument taken off it leaves the score.',
  instReplaceHelp: 'Choose the instrument that takes the place of %1, then OK (or a double click).',
  instNone: 'No instrument is called “%1”.',
  menuBack: 'Back',
  // Item L9r11: the Inspector's section of a string tunings (StringTuningsSettings.qml): MuseScore's texts (inspector)
  frettedInstruments: 'Fretted instruments',
  editStrings: 'Edit strings',
  browserKeyAlt: 'In a browser tab the browser keeps %1 for itself: here it is %2. %1 works in full screen (%3, F11) or with Notavia installed as an app (the browser’s Install button, in the address bar).',
  browserKey: 'In a browser tab the browser keeps %1 for itself. It works here in full screen (%2, F11) or with Notavia installed as an app (the browser’s Install button, in the address bar).',
  // The Percussion panel (percussion.ts, item L9r10): MuseScore's texts (appshell and notation/percussion)
  percussion: 'Percussion',
  percWrite: 'Write',
  percPreview: 'Preview',
  percLayout: 'Layout',
  percCustomizeKit: 'Customize kit',
  percNoDrumset: 'Select an unpitched percussion staff to see available sounds',
  // Item L9r23: the legacy panel, Drumset tools (NotationPage.qml's drumsetPanel, DrumsetPanel.qml)
  drumsetTools: 'Drumset tools',
  drumsetCustomizeKit: 'Customize kit',
  percMidi: 'MIDI %1',
  percShortcut: 'Shortcut %1',
  percEmptyPad: 'Empty pad',
  percPadNames: 'Pad names',
  percNotationPreview: 'Notation preview',
  percColumns: '%1 columns',
  percEditLayout: 'Edit layout',
  percFinishEditing: 'Finish editing',
  percResetLayout: 'Reset layout',
  percAddRow: 'Add row',
  percDeletePad: 'Delete pad',
  percRow: 'Row %1',
  percColumn: 'Column %1',
  percOptions: 'options',
  percDefineShortcut: 'Define keyboard shortcut…',
  scEnterShortcut: 'Enter shortcut',
  scDefinePercussion: 'Define percussion keyboard shortcut',
  scOld: 'Old shortcut:',
  scNew: 'New shortcut:',
  scTypeToSet: 'Type to set shortcut',
  scAssignedTo: 'This shortcut is already assigned to: <b>%1</b>',
  scReassign: 'Reassign shortcut for <b>%1</b>',
  scSureAssign: 'Are you sure you want to assign it to <b>%1</b> instead?',
  scNoLongerRun: 'When this instrument is selected, <b>%1</b> will no longer run <b>%2</b>.',
  clear: 'Clear',
  // The Braille panel (braille.ts, item L3f): MuseScore's "Braille" and "Navigation mode" (braille/view)
  braille: 'Braille',
  brNavigation: 'Navigation mode',
  brHint: 'The selected measure in braille. Move the cursor through it to select what it is on; Ctrl+Left and Ctrl+Right go to another measure, Alt+Left and Alt+Right element by element.',
  brLoading: 'Getting the braille ready…',
  brFailed: 'The Braille panel did not open: %1',
  // Item L3f2: MuseScore's "Six-key input mode" and "Tuplet %1" (braille/view and braille/notation), and the mode's hint
  brInput: 'Six-key input mode',
  brInputHint: 'Six-key input: F, D, S and J, K, L are the dots 1, 2, 3 and 4, 5, 6 of a braille cell; press a cell’s dots together, and the note, rest or interval it writes is entered in the score. Space with F, D or S chooses the group of durations; Plus and Minus double and halve the duration; Delete deletes. N goes back to navigation.',
  brTuplet: 'Tuplet %1',
  // Item L9c: the note input. MuseScore's "Input by note name mode" and "Normal mode" (noteInputMethod), what the screen
  // reader hears; the tip under the toolbar while in note input, and why the toolbar's buttons are off
  inputByNoteNameMode: 'Input by note name mode',
  normalMode: 'Normal mode',
  // Item L9r2: the other methods' names (nameOfNoteInputMethod)
  inputByDurationMode: 'Input by duration mode',
  repitchMode: 'Re-pitch existing notes mode',
  rhythmMode: 'Rhythm-only input mode',
  realtimeAutoMode: 'Metronome real-time input mode',
  realtimeManualMode: 'Pedal real-time input mode',
  timewiseMode: 'Insert mode (grow measures)',
  // Item L9r7: "Customize toolbar" (NoteInputBarCustomisePopup.qml): MuseScore's texts, and a line that says what it does
  customizeActions: 'Customization actions',
  addSeparatorLine: 'Add separator line',
  separatorLine: 'Separator line',
  moveUp: 'Move up',
  moveDown: 'Move down',
  customizeLead: 'Tick the buttons to show on the note input toolbar and move them with the arrows. Changes apply at once.',
  noteInputTip: 'Choose a duration on the toolbar or with the keys 1 to 9, then type the note’s letter, A to G. Esc ends note input.',
  noteInputTipHide: 'Hide this tip',
  // Item L9i: the touch keys (a toolbar), their chord key, and the tip on a touch screen
  noteKeys: 'Note input keys',
  chordMode: 'Add to chord',
  noteInputTipTouch: 'Choose a duration on the toolbar, then tap the note’s letter, C to B, or tap the staff where it goes; hold a note to delete it. The pencil ends note input.',
  noteInputNoParts: 'The score has no instruments to write on.',
  tupletNeedsNoteRest: 'Select a note or rest first, or start note input.',
  // Edit > Preferences (item L4e): the texts MuseScore's dialog has are in preferencesData.ts; these are the app's
};
type Key = keyof typeof en;
export type MessageKey = Key;

const pt: Record<Key, string> = {
  menus: 'Menus',
  menu: 'Menu',
  menuFile: '&Arquivo',
  menuEdit: '&Editar',
  menuView: '&Visualizar',
  menuAdd: 'A&dicionar',
  menuFormat: 'F&ormatar',
  menuTools: '&Ferramentas',
  menuPlugins: '&Plugins',
  menuHelp: 'A&juda',
  homeLink: 'Notavia: início',
  areas: 'Áreas',
  home: 'Início',
  score: 'Partitura',
  publish: 'Publicar',
  openScores: 'Partituras abertas',
  closeScore: 'Fechar %1',
  switchScore: 'Partitura aberta: %1. Trocar de partitura',
  partsMenu: 'Partes…',
  partsTitle: 'Partes',
  partOf: '%1 (parte de %2)',
  closePart: 'Fechar a parte %1',
  partsHelp: 'Uma parte é a música de um ou mais instrumentos em páginas próprias, para quem toca. Escolha as partes para abrir: cada uma ganha uma aba depois da aba da partitura, e uma ainda não criada é criada nessa hora. Criar nova parte, e o botão … de cada parte, criam, duplicam, renomeiam, redefinem e excluem partes.',
  createNewPart: 'Criar nova parte',
  partName: 'Nome',
  openAll: 'Abrir todas',
  openSelected: 'Abrir selecionada',
  partOpen: 'aberta',
  partNotMade: 'ainda não criada: criada ao abrir',
  noParts: 'Esta partitura não tem instrumentos, então não tem partes.',
  partBaseName: 'Parte',
  partCopyWord: '(copiar)',
  partActions: 'Ações da parte %1',
  partNameLabel: 'Nome da parte',
  duplicate: 'Duplicar',
  rename: 'Renomear',
  reset: 'Redefinir',
  delete: 'Excluir',
  resetWhy: 'Uma parte ainda não criada não tem o que redefinir',
  resetPartAsk: 'Tem certeza de que deseja redefinir esta parte?',
  deletePartAsk: 'Tem certeza que deseja excluir esta parte?',
  yes: 'Sim',
  no: 'Não',
  nameExists: 'O nome já existe',
  notSaved: 'Não salvo',
  saveBeforeClosing: 'Você deseja salvar as alterações na partitura “%1” antes de fechá-la?',
  changesLost: 'Suas alterações serão perdidas caso não sejam salvas.',
  dontSave: 'Não salvar',
  save: 'Salvar',
  playback: 'Controles de reprodução',
  noteInput: 'Inserção de notas',
  elapsed: 'Tempo decorrido',
  position: 'Compasso e tempo',
  tempo: 'Andamento',
  pause: 'Pausar',
  speed: 'Velocidade',
  speedTitle: 'Andamento e velocidade da reprodução',
  speedReset: 'Redefinir',
  audioPreparing: 'Preparando o som…',
  audioDownloading: 'Baixando os sons: %1 de %2 MB…',
  audioStarting: 'Iniciando o som…',
  audioUnsupported: 'Este navegador não consegue tocar som nesta página.',
  audioNotBuilt: 'Esta cópia do Notavia veio sem os sons.',
  audioFailed: 'O som não começou: %1. Aperte Tocar para tentar de novo.',
  playFailed: 'Não foi possível tocar: %1',
  undoRedo: 'Desfazer e refazer',
  exportShort: 'Exportar',
  panels: 'Painéis',
  more: 'Mais',
  palettes: 'Paletas',
  layout: 'Layout',
  properties: 'Propriedades',
  selection: 'Seleção',
  selectionFilter: 'Filtro de seleção',
  mixer: 'Mixer',
  piano: 'Piano',
  pianoKeyboard: 'Teclado de piano',
  timeline: 'Linha do tempo',
  closePanel: 'Fechar o painel',
  panelOptions: 'Mais opções',
  notYet: 'Ainda não disponível',
  notYetOf: '%1: ainda não disponível',
  panelEmpty: 'Ainda não disponível. Para escrever notas, use a barra de entrada de notas, acima da partitura.',
  pageView: 'Visão de página',
  zoom: 'Zoom',
  zoomBox: 'Porcentagem do zoom',
  pageOf: 'Página %1 de %2',
  pageLabel: 'Página %1 de %2',
  scores: 'Partituras',
  plugins: 'Plugins',
  learn: 'Aprender',
  homeNav: 'Início',
  search: 'Buscar',
  searchScores: 'Buscar nas partituras',
  newScore: 'Nova partitura',
  openOther: 'Abrir outra…',
  name: 'Nome',
  modified: 'Modificada',
  pages: 'Páginas',
  pagesCount: '%1 páginas',
  pageCount1: '1 página',
  today: 'Hoje, %1',
  yesterday: 'Ontem, %1',
  noRecent: 'Nenhuma partitura recente ainda.',
  noRecentHint: 'Abra uma partitura do seu aparelho (MuseScore, MusicXML, Guitar Pro, MEI ou TablEdit), ou solte uma aqui. Ela fica neste aparelho, neste navegador.',
  noMatch: 'Nenhuma partitura recente com “%1”.',
  removeRecent: 'Tirar %1 da lista',
  drop: 'Solte aqui um arquivo de partitura para abrir.',
  fine: 'O Notavia é grátis e de código aberto (GPL-3.0), feito do código do MuseScore Studio 4.7.6. Projeto independente, sem vínculo com a Muse Group nem endosso dela. A partitura fica no seu aparelho: nada é enviado.',
  pluginsPage: 'Os plugins ainda não estão disponíveis.',
  guideMenu: 'Guia: sua primeira partitura',
  guideTitle: 'Sua primeira partitura',
  guideStrip: 'Um guia de uns cinco minutos: criar, escrever notas, tocar, salvar e exportar, na tela de verdade.',
  guideOpen: 'Abrir o guia',
  guideHide: 'Esconder (o guia continua em Ajuda e em Aprender)',
  publishNotYet: 'Publicar: ainda não disponível',
  starting: 'Iniciando…',
  ready: 'Pronto.',
  opening: 'Abrindo %1…',
  openFailed: 'Não foi possível abrir %1: %2',
  cannotRead: 'Não foi possível ler o arquivo %1',
  readError: 'Ocorreu um erro ao ler este arquivo.',
  notFoundBody: 'Este arquivo não existe ou não pode ser acessado no momento.',
  openErrorBody: 'Este arquivo não pôde ser aberto. Certifique-se de que o MuseScore Studio tenha permissão para ler este arquivo.',
  errUnknown: 'Erro desconhecido',
  errBadFormat: 'Formato incorreto',
  errUnknownType: 'Tipo de arquivo desconhecido',
  errOld300: 'Este arquivo foi salvo pela última vez em uma versão de desenvolvimento 3.0.',
  errCorrupted: 'O arquivo "%1" está corrompido.',
  errCriticallyCorrupted: 'O arquivo "%1" está critiamente corrompido e não pode ser processado.',
  corruptedTitle: 'O arquivo "%1" está corrompido e não pode ser aberto',
  corruptedHelp: 'Peça ajuda com esse problema em MuseScore.org.',
  getHelp: 'Obter ajuda',
  showDetails: 'Exibir detalhes',
  hideDetails: 'Ocultar detalhes',
  copyDetails: 'Copiar',
  detailsCopied: 'Detalhes do erro foram copiados para a área de transferência.',
  downloadFailed: 'Não foi possível abrir %1: um arquivo de que ele precisa não foi baixado. Confira a conexão e tente de novo.',
  slowOpen: 'Abrir %1 está demorando mais que o normal.',
  slowOpenHint: 'Uma partitura longa pode levar um minuto, e alguns arquivos nunca terminam de abrir. Cancelar interrompe; as outras partituras ficam como estavam.',
  openCancelled: 'A abertura de %1 foi cancelada.',
  ok: 'OK',
  importCapella: 'Importar Capella',
  importFailed: 'A importação falhou: %1',
  tupletBadRatio: 'Não é possível criar quiáltera com relação %1 para a duração %2',
  engineFailed: 'O motor não iniciou: %1',
  notAScore: '%1 não é um arquivo de partitura que o Notavia abre. Ele abre arquivos do MuseScore (.mscz, .mscx), MusicXML (.musicxml, .xml, .mxl), Guitar Pro, MEI e TablEdit.',
  formatNotYet: 'Ainda não é possível abrir %1: o Notavia ainda não abre arquivos %2.',
  recentGone: 'Este arquivo recente não está mais guardado neste navegador.',
  clearRecent: 'Limpar arquivos recentes',
  noScoreOpen: 'Abra uma partitura primeiro.',
  nothingToUndo: 'Nada para desfazer.',
  nothingToRedo: 'Nada para refazer.',
  undone: 'Desfeito: %1',
  redone: 'Refeito: %1',
  exportTitle: 'Exportar',
  selectParts: 'Selecionar partes para exportar',
  mainScore: 'Partitura principal',
  unitPerPart: 'Cada parte em um arquivo separado',
  unitMultiPart: 'Todas as partes combinadas em um arquivo',
  scoreAndPartsFile: 'Partitura_e_Partes',
  partsFile: 'Partes',
  selectAll: 'Selecionar tudo',
  clearSelection: 'Limpar seleção',
  exportSettings: 'Exportar configurações',
  formatLabel: 'Formato:',
  fileTypeLabel: 'Tipo de arquivo:',
  expandRepeats: 'Expandir repetições',
  exportRpns: 'Exportar RPNs',
  meiLayout: 'Incluir quebras de página e de sistema',
  meiIds: 'Usar IDs de elementos do MuseScore',
  // (the app's own translation has no text for these yet: English, as the app shows them)
  lrcEnhanced: 'LRC enhanced format',
  jsonIndent: 'JSON indent:',
  noLineBreaks: 'No line breaks',
  spaces: '%1 space(s)',
  mnxBeams: 'Exportar barras',
  mnxBeamsHint: 'Disable to let the importing app choose beam groupings.',
  mnxRests: 'Export rest positions',
  mnxRestsHint: 'Enable to export the staff line of every rest. Disable to let the importing app decide.',
  midiNote: 'Cada parte selecionada será exportada em um arquivo MIDI separado.',
  resolution: 'Resolução:',
  dpi: 'dpi',
  transparentBg: 'Plano de fundo transparente',
  grayscale: 'Escala de cinza',
  illustratorCompat: 'Compatibilidade de máscara (somente Adobe Illustrator)',
  pagesNote: 'Cada página das partes selecionadas será exportada como um arquivo %1 separado.',
  sampleRate: 'Taxa de Amostragem:',
  bitRate: 'Bit rate:',
  sampleFormat: 'Sample format:',
  hz: '%1 Hz',
  kbits: '%1 kBit/s',
  int16: '16-bit integer',
  int24: '24-bit integer',
  float32: '32-bit float',
  videoResolution: 'Video resolution',
  usePageLayout: 'Use page layout',
  reflowVideo: 'Reflow to fit video resolution',
  videoNote: 'Each selected part will be exported as a separate video file.',
  videoLayout: 'Disposição do vídeo',
  videoTime: 'Fazer o vídeo leva várias vezes a duração da música, e mais em 1440p e 2160p. Dá para cancelar a qualquer momento.',
  videoNotBuilt: 'esta versão não tem a exportação de vídeo MP4',
  audioNote: 'Cada parte selecionada será exportada em um arquivo de áudio separado.',
  exportingAudio: 'Exportando áudio…',
  exportedFiles: '%1 arquivos exportados em %2.',
  downloadedFiles: '%1 arquivos foram para os downloads.',
  fileExists: 'O arquivo já existe',
  fileExistsAsk: 'Um arquivo já existe com o nome %1. Deseja substituir?',
  replace: 'Substituir',
  replaceAll: 'Substituir todos',
  skip: 'Pular',
  skipAll: 'Pular todos',
  printing: 'Preparando as páginas para imprimir…',
  printFailed: 'Não foi possível imprimir %1: %2',
  printNote: 'Para imprimir a partitura, use Arquivo > Imprimir no Notavia (Ctrl+P).',
  exportGo: 'Exportar…',
  exporting: 'Exportando…',
  cancel: 'Cancelar',
  close: 'Fechar',
  downloadNote: 'Este navegador não deixa a página escolher a pasta: o arquivo vai para os downloads.',
  exported: 'Exportado: %1.',
  downloaded: '%1 foi para os downloads.',
  exportFailed: 'Não foi possível exportar %1: %2',
  saved: 'Salvo: %1.',
  saveFailed: 'Não foi possível salvar %1: %2',
  saving: 'Salvando %1…',
  museScoreFile: 'Arquivo do MuseScore',
  museScoreFolder: 'Pasta do MuseScore não comprimida (experimental)',
  copySuffix: 'copiar',
  chooseFolder: 'Escolher pasta…',
  chooseFolderAsk: 'Escolha a pasta onde fica a pasta da partitura, %1.',
  openFolderAsk: '%1 é uma partitura numa pasta não comprimida: o estilo e as partes dela ficam nos arquivos ao lado. Escolha essa pasta (%2) para que abram também.',
  needsFolder: '%1 não abriu: ela precisa da pasta em que está.',
  notInFolder: '%1 não está na pasta %2. Escolha a pasta que a contém.',
  withoutFolder: '%1 abriu sem a pasta dela (este navegador não dá uma pasta a uma página): o estilo e as partes ao lado não vieram.',
  folderRefused: 'o navegador não deixou a página gravar na pasta %1',
  fileRefused: 'o navegador não deixou a página gravar no arquivo %1',
  openAllTypes: 'Todos os arquivos suportados',
  openMuseScore: 'Arquivos do MuseScore',
  openMusicXml: 'Arquivos MusicXML',
  openMidi: 'Arquivos MIDI',
  openMuseData: 'Arquivos MuseData',
  openBb: 'Arquivos BB (experimental)',
  openBww: 'Arquivos Bagpipe Music Writer (experimental)',
  openCapella: 'Arquivos Capella',
  // Without a translation in MuseScore's .ts: in English, as in the app
  openMnx: 'MNX files (experimental)',
  openOverture: 'Arquivos Overture/Score Writer (experimental)',
  openGuitarPro: 'Arquivos Guitar Pro',
  openPowerTab: 'Arquivos Power Tab Editor (experimental)',
  openMei: 'Arquivos MEI',
  openTablEdit: 'Arquivos TablEdit (experimental)',
  openFolders: 'Pastas do MuseScore não comprimidas (experimental)',
  openDeveloper: 'Arquivos de desenvolvimento do MuseScore',
  mxMute: 'Mudo',
  mxSolo: 'Solo',
  mxVolume: 'Volume',
  mxPan: 'Pan',
  mxAuxSends: 'Envios auxiliares',
  mxMaster: 'Master',
  mxMetronome: 'Metrônomo',
  mxChords: 'Acordes',
  mxReverb: 'Reverb',
  mxAux: 'Aux %1',
  mxAuxSendShow: 'Aux send %1',
  mxAuxChannelShow: 'Aux channel %1',
  mxSendOn: '%1: envio ligado',
  mxNoScore: 'Abra uma partitura para ver o mixer dela.',
  mxFailed: 'O mixer não mudou: %1',
  mxSound: 'Timbre',
  mxLabels: 'Rótulos',
  mxFader: 'Fader',
  mxMuteSolo: 'Mute e solo',
  mxName: 'Nome',
  mxView: 'Visualizar',
  mxPlaybackSetup: 'Configuração de reprodução',
  mxChooseAuto: 'Escolher automaticamente',
  mxSoundFonts: 'SoundFonts',
  mxMoreSounds: 'Adquirir mais sons',
  mxBank: 'Banco %1',
  mxBankPreset: 'Banco %1, predefinição %2',
  mxNoSounds: 'Os sons não puderam ser listados: esta cópia do app não tem som.',
  mxAudioFx: 'Áudio FX',
  mxNoFx: 'Sem efeitos',
  mxMoreFx: 'Adquirir mais efeitos',
  mxFxOn: '%1: ligado',
  mxChangeSoundAsk: 'Tem certeza que gostaria de mudar esse som?',
  mxChangeSoundText: 'Os sound flags deste instrumento podem ser redefinidos, mas o texto da pauta permanecerá. Esta ação não pode ser desfeita.',
  mxChangeSound: 'Mudar som',
  dontShowAgain: 'Não mostre novamente',
  layoutAdd: 'Adicionar',
  layoutMoveUp: 'Mover instrumentos selecionados para cima',
  layoutMoveDown: 'Mover instrumentos selecionados para baixo',
  layoutRemove: 'Remover instrumentos selecionados',
  layoutVisible: 'Visível',
  layoutHidden: 'Ocultar',
  hideInstrument: 'Ocultar instrumento',
  showInstrument: 'Exibir instrumento',
  layoutAddStaff: 'Adicionar pauta',
  layoutLinked: '[LIGAÇÃO] %1',
  layoutSettings: 'Configurações',
  layoutExpand: 'Expandir',
  layoutCollapse: 'Recolher',
  hideStaff: 'Ocultar pauta',
  showStaff: 'Exibir pauta',
  layoutMoveUpStaves: 'Mover as pautas selecionadas para cima',
  layoutMoveDownStaves: 'Mover as pautas selecionadas para baixo',
  layoutRemoveStaves: 'Remover as pautas selecionadas',
  layoutEmpty: 'Não há instrumentos na sua partitura. Para escolher algum, pressione <b>Adicionar</b>.',
  addInstrument: 'Adicionar instrumento',
  isNameMain: 'Nome na pauta principal',
  isNamePart: 'Nome na parte da partitura',
  isAbbreviation: 'Nome abreviado',
  isHideEmpty: 'Ocultar pautas vazias',
  isAuto: 'Automático',
  isAlwaysHide: 'Sempre ocultar',
  isNeverHide: 'Nunca ocultar',
  isHideTogether: 'Ocultar pautas em um sistema somente se o instrumento inteiro estiver vazio',
  isReplace: 'Substituir instrumento',
  isResetFormatting: 'Redefinir todas as formatações',
  ssType: 'Tipo de pauta',
  ssVoices: 'Vozes visíveis na pauta',
  ssSmall: 'Pauta pequena',
  ssCutaway: 'Ocultar todos os compassos que não contêm notação (cutaway)',
  ssHideEmpty: 'Ocultar pautas vazias',
  ssFollow: 'Seguir instrumento',
  ssAlwaysHide: 'Sempre ocultar',
  ssNeverHide: 'Nunca ocultar',
  ssShowIfEmpty: 'Se todo o sistema estiver vazio, mostre esta pauta',
  ssLinked: 'Criar uma pauta vinculada',
  ssLinkedText: 'Pautas vinculadas contêm notação idêntica (e.g. para tablatura de violão)',
  resetFormattingAsk: 'Tem certeza que deseja redefinir todas as formatações?',
  resetFormattingText: 'Esta ação não pode ser desfeita',
  ssOneVoice: 'Uma pauta fica com pelo menos uma voz visível.',
  ssOneType: 'Este instrumento não tem outro tipo de pauta: a tablatura pede cordas com trastes, e a percussão, uma bateria.',
  layoutNoScore: 'Abra uma partitura para ver os instrumentos dela.',
  layoutNotInPart: '%1 não está nesta parte.',
  layoutSelectFirst: 'Primeiro selecione instrumentos ou pautas na lista (Ctrl ou Shift seleciona mais de um).',
  layoutNotTogether: 'Selecione linhas vizinhas: instrumentos, ou pautas de um mesmo instrumento.',
  layoutAtTop: 'A seleção já está no alto.',
  layoutAtBottom: 'A seleção já está embaixo.',
  layoutKeepOneStaff: 'Um instrumento fica com pelo menos uma pauta.',
  layoutHint: 'Selecione instrumentos ou pautas (Ctrl ou Shift para mais de um; no toque, Selecionar vários) para movê-los com as setas ou removê-los, ou arraste uma linha para o lugar dela (no toque, segure-a antes). O olho os exibe ou oculta nas páginas à vista, e numa parte acrescenta um instrumento que ela não tem. A engrenagem abre as configurações de um instrumento ou pauta. Desfazer traz de volta qualquer mudança. Um instrumento oculto também fica mudo, a não ser que Preferências > Áudio & MIDI diga outra coisa.',
  playNoVisible: 'Todos os instrumentos estão ocultos. Exiba um no painel Layout para tocar.',
  layoutAddWhat: 'Adicionar instrumentos ou marcações de sistema',
  layoutNewInstrument: 'Novo instrumento',
  layoutAddSystem: 'Marcações do sistema (andamento, marcações de ensaio etc.)',
  layoutMoveUpSystem: 'Mover marcações do sistema selecionado para cima',
  layoutMoveDownSystem: 'Mover marcações do sistema selecionado para baixo',
  layoutRemoveSystem: 'Remover marcações do sistema selecionado',
  layoutSystem: 'Marcações de sistema',
  layoutSystemHidden: 'Marcações de sistema escondidas',
  layoutListNext: '%1, %2',
  layoutListLast: '%1 e %2',
  sysDisplayHere: 'Exibir nesta posição na partitura',
  sysMakeVisible: 'Tornar marcação(ões) do sistema visíveis',
  sysMakeInvisible: 'Tornar marcação(ões) do sistema invisíveis',
  layoutSysInPart: 'As marcações de sistema se arrumam na partitura completa.',
  layoutSysEnough: 'Já há tantas linhas de marcações de sistema quanto instrumentos.',
  layoutMulti: 'Selecionar vários',
  layoutMultiTip: 'Ligado, cada toque numa linha a junta à seleção ou a tira dela.',
  layoutSysTop: 'As marcações de sistema do alto da partitura ficam lá. A engrenagem delas mostra ou oculta cada tipo.',
  layoutSysOne: 'As marcações de sistema se movem uma linha por vez.',
  layoutSysNone: 'Ainda não há marcações de sistema nesta pauta.',
  layoutSysHint: 'As linhas com um traço são as marcações de sistema (andamento, marcações de ensaio e outras), desenhadas acima do instrumento abaixo delas: Adicionar > Marcações do sistema põe mais uma, as setas a movem, e a engrenagem dela mostra ou oculta cada tipo.',
  // The Instruments dialog (item L5l6): ChooseInstrumentsPage.qml, its views and models
  instAddRemove: 'Adicionar ou remover instrumentos',
  instSelect: 'Selecionar instrumento',
  instFamily: 'Família',
  instInstruments: 'Instrumentos',
  instYourScore: 'Sua partitura',
  instOrder: 'Ordem:',
  instAddSelected: 'Adicionar instrumentos selecionados à partitura',
  instMoveUp: 'Mover os instrumentos selecionados para cima',
  instMoveDown: 'Mover os instrumentos selecionados para baixo',
  instRemove: 'Remove instrumentos selecionados da partitura',
  instSoloist: 'Solista:',
  instMakeSoloist: 'Definir como solista',
  instUndoSoloist: 'Desfazer solista',
  instChoose: 'Escolha seus instrumentos adicionando-os a esta lista',
  instAll: 'Todos os instrumentos',
  instTraits: 'características',
  instCustomized: '%1 (Personalizado)',
  instCustom: 'Personalizado',
  layoutOrdering: 'Ordenação dos instrumentos',
  layoutExpandAll: 'Expandir todos os instrumentos',
  layoutCollapseAll: 'Recolher todos os instrumentos',
  instHelp: 'Escolha uma família, selecione instrumentos e adicione-os à sua partitura com a seta (ou um clique duplo). OK aplica a lista: o instrumento tirado dela sai da partitura.',
  instReplaceHelp: 'Escolha o instrumento que fica no lugar de %1 e depois OK (ou um clique duplo).',
  instNone: 'Nenhum instrumento se chama “%1”.',
  menuBack: 'Voltar',
  frettedInstruments: 'Instrumentos de cordas trastejadas',
  editStrings: 'Editar cordas',
  browserKeyAlt: 'Numa aba, o navegador fica com %1 para ele: aqui o atalho é %2. O %1 funciona em tela cheia (%3, F11) ou com o Notavia instalado como app (o botão Instalar do navegador, na barra de endereço).',
  browserKey: 'Numa aba, o navegador fica com %1 para ele. Aqui o atalho funciona em tela cheia (%2, F11) ou com o Notavia instalado como app (o botão Instalar do navegador, na barra de endereço).',
  // The Percussion panel (percussion.ts, item L9r10): MuseScore's texts (appshell and notation/percussion)
  percussion: 'Percussão',
  percWrite: 'Escrever',
  percPreview: 'Visualização',
  percLayout: 'Layout',
  percCustomizeKit: 'Customizar kit',
  percNoDrumset: 'Selecione uma pauta de percussão sem afinação para ver os sons disponíveis',
  drumsetTools: 'Ferramentas de Bateria',
  drumsetCustomizeKit: 'Customizar kit',
  percMidi: 'MIDI %1',
  percShortcut: 'Atalho %1',
  percEmptyPad: 'Pad vazio',
  percPadNames: 'Nomes dos pads',
  percNotationPreview: 'Preview de notação',
  percColumns: '%1 colunas',
  percEditLayout: 'Editar layout',
  percFinishEditing: 'Finalizar edição',
  percResetLayout: 'Redefinir layout',
  percAddRow: 'Adicionar linha',
  percDeletePad: 'Excluir pad',
  percRow: 'Linha %1',
  percColumn: 'Coluna %1',
  percOptions: 'opções',
  percDefineShortcut: 'Definir atalho de teclado…',
  scEnterShortcut: 'Digite atalho',
  scDefinePercussion: 'Definir atalho de teclado de percussão',
  scOld: 'Atalho antigo:',
  scNew: 'Novo atalho:',
  scTypeToSet: 'Digite para definir atalho',
  scAssignedTo: 'Este atalho já está atribuído a: <b>%1</b>',
  scReassign: 'Trocar atalho para <b>%1</b>',
  scSureAssign: 'Você tem certeza que deseja atribuir a <b>%1</b> em vez disso?',
  scNoLongerRun: 'Quando este instrumento é selecionado, <b>%1</b> não funcionará mais<b>%2</b>.',
  clear: 'Limpar',
  // The Braille panel (braille.ts, item L3f): MuseScore's "Braille" and "Navigation mode" (braille/view)
  braille: 'Braille',
  brNavigation: 'Modo de navegação',
  brHint: 'O compasso selecionado em braille. Mova o cursor por ele para selecionar o que estiver sob o cursor; Ctrl+Esquerda e Ctrl+Direita vão a outro compasso, Alt+Esquerda e Alt+Direita, elemento por elemento.',
  brLoading: 'Preparando o braille…',
  brFailed: 'O painel Braille não abriu: %1',
  // Item L3f2: MuseScore's "Six-key input mode" and "Tuplet %1" (braille/view and braille/notation), and the mode's hint
  brInput: 'Modo de entrada de seis teclas',
  brInputHint: 'Entrada de seis teclas: F, D, S e J, K, L são os pontos 1, 2, 3 e 4, 5, 6 de uma cela braille; aperte juntos os pontos de uma cela, e a nota, a pausa ou o intervalo que ela escreve entra na partitura. Espaço com F, D ou S escolhe o grupo de durações; Mais e Menos dobram e reduzem à metade a duração; Delete exclui. N volta à navegação.',
  brTuplet: 'Quiáltera %1',
  inputByNoteNameMode: 'Inserir por nome da nota',
  normalMode: 'Modo normal',
  inputByDurationMode: 'Modo de inserção por duração',
  repitchMode: 'Modo de redefinição de alturas de notas existentes',
  rhythmMode: 'Modo de inserção apenas por ritmo',
  realtimeAutoMode: 'Modo de inserção em tempo real (metrônomo)',
  realtimeManualMode: 'Modo de inserção em tempo real (pedal)',
  timewiseMode: 'Modo de inserção (expandir compassos)',
  customizeActions: 'Ações de personalização',
  addSeparatorLine: 'Adicionar linha separadora',
  separatorLine: 'Linha separadora',
  moveUp: 'Mover para cima',
  moveDown: 'Mover para baixo',
  customizeLead: 'Marque os botões que aparecem na barra de entrada de notas e mova-os com as setas. As mudanças valem na hora.',
  noteInputTip: 'Escolha a duração na barra ou com as teclas 1 a 9 e digite a letra da nota, de A a G. Esc termina a inserção de notas.',
  noteInputTipHide: 'Ocultar esta dica',
  noteKeys: 'Teclas da entrada de notas',
  chordMode: 'Adicionar ao acorde',
  noteInputTipTouch: 'Escolha a duração na barra e toque na letra da nota, de C a B, ou toque na pauta onde ela vai; segure uma nota para apagá-la. O lápis termina a inserção de notas.',
  noteInputNoParts: 'A partitura não tem instrumentos onde escrever.',
  tupletNeedsNoteRest: 'Selecione antes uma nota ou pausa, ou comece a entrada de notas.',
};

/** The message `key`, with %1, %2… replaced by `args`. */
export function t(key: Key, ...args: (string | number)[]): string {
  return (locale?.messages ?? (lang === 'pt' ? pt : en))[key].replace(/%(\d)/g, (_, n: string) => String(args[Number(n) - 1] ?? ''));
}

/** A MuseScore text kept as its English and Portuguese (File > Export's), in the app's language. */
export const msText = (english: string, portuguese = english): string =>
  lang === 'pt' ? portuguese : (locale?.texts[english] ?? english);

/** A text of preferencesData.ts or actionData.ts ({ en, pt }) in the app's language; `other` gives it in the others. */
export const pick = (text: { en: string; pt: string }, other: (locale: Locale) => string | undefined): string =>
  locale ? (other(locale) ?? text.en) : text[lang as 'en' | 'pt'];

/** Item L10b: a text with a count (%Ln, a numerus message of actionData.ts: each language's plural forms) in the app's
 *  language, the form Qt's tr picks for `n` (its numerus rules: one form in Japanese and Chinese; in French and Portuguese
 *  0 and 1 are the first; in Spanish, French and Portuguese a million and its multiples the second), with %Ln the count. */
export function pickCounted(text: { en: string[]; pt: string[] }, other: (locale: Locale) => string[] | undefined, n: number): string {
  const forms = locale ? (other(locale) ?? text.en) : text[lang as 'en' | 'pt'];
  const many = n !== 0 && n % 1000000 === 0;
  const index =
    lang === 'ja' || lang === 'zh' ? 0 : lang === 'fr' || lang === 'pt' ? (n < 2 ? 0 : many ? 1 : 2) : lang === 'es' ? (n === 1 ? 0 : many ? 1 : 2) : n === 1 ? 0 : 1;
  return forms[Math.min(index, forms.length - 1)].replace('%Ln', String(n));
}

const menuTitles = new WeakMap<MenuEntry, string>();
/** Gives menuData.ts's entries their titles in the app's language, when it has arrived. */
export function localizeMenus(...lists: (MenuEntry | 0)[][]): void {
  if (!locale) return;
  let index = 0;
  const walk = (list: (MenuEntry | 0)[]) => {
    for (const entry of list) {
      if (!entry) continue;
      menuTitles.set(entry, locale!.menus[index++]);
      if (Array.isArray(entry.sub)) walk(entry.sub);
    }
  };
  lists.forEach(walk);
}
/** A menu entry's title in the app's language. */
export const menuTitle = (entry: MenuEntry): string => (locale ? (menuTitles.get(entry) ?? entry.en) : entry[lang as 'en' | 'pt']);

/** An action's title (with the & of its keyboard letter) in the app's language. */
export const actionTitle = (code: string): string => pick(ACTIONS[code], (l) => l.actions[code]);

/** The engine's messages, in English as MuseScore's source has them, with their message key. */
const ENGINE_TEXTS: Key[] = ['importCapella', 'importFailed', 'tupletBadRatio', 'errUnknown', 'errBadFormat', 'errUnknownType', 'errOld300', 'errCorrupted', 'errCriticallyCorrupted'];

/** engravingerrors.h's Err codes the desktop picks its window by (ProjectActionsController::shouldRetryLoadAfterError
 *  and warnProjectCannotBeOpened), item L4o3. */
const Err = { FileNotFound: 2002, FileOpenError: 2003, FileCriticallyCorrupted: 2010 } as const;

/** What the engine said when it did not open a file: the importer's or the .mscz reader's text, and its code. */
type ReadError = { text: string; code: number };

/** The text of the desktop's window for a file it cannot read (ProjectActionsController::warnProjectCannotBeOpened),
 *  from what the importer said (`readError`, item L4c): its own text for a file not found or that did not open (by the
 *  code, item L4o3), what the importer said in the app's language (item L4o), or its default text when it said nothing. */
export function cannotReadText({ text, code }: ReadError): string {
  if (code === Err.FileNotFound) return t('notFoundBody');
  if (code === Err.FileOpenError) return t('openErrorBody');
  if (!text) return t('readError');
  return engineText(text);
}

/** Whether the engine said Err::FileCriticallyCorrupted: the MEI importer, the Capella importer where the desktop
 *  crashes (item L4o2), and the reader of .mscz files, for a file whose XML does not read (MscLoader::readMasterScore,
 *  with the XML's error as the text, item L4o3). The desktop opens another window for it,
 *  warnProjectCriticallyCorrupted, with that text in the details. */
export const criticallyCorrupted = ({ code }: ReadError): boolean => code === Err.FileCriticallyCorrupted;

/** ProjectConfiguration::supportForumUrl: in English the support forum, in another language the forum's first page,
 *  where the support forum is linked at the top (item L4o2). */
export const supportForumUrl = (): string => (lang.startsWith('en') ? 'https://musescore.org/forum/6' : 'https://musescore.org/forum');

/** A message of the engine in the app's language, as MuseScore's translation has it: the message whose English
 *  matches, with what stands for %1 kept as it is (the importer's own error, which MuseScore does not translate).
 *  Any other text stays in English. */
export function engineText(text: string): string {
  for (const key of ENGINE_TEXTS) {
    // The English with its %1 and %2 (item L9f2: two) each standing for any text
    const parts = en[key].split(/%[12]/);
    if (parts.length === 1) {
      if (text === parts[0]) return t(key);
      continue;
    }
    const found = new RegExp('^' + parts.map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('([\\s\\S]*?)') + '$').exec(text);
    if (found) return t(key, ...found.slice(1));
  }
  return text;
}

/** A MuseScore title without the & that marks the letter for the keyboard ("&Open…" is "Open…"), as Qt's
 *  QPlatformTheme::removeMnemonics: the Japanese and Chinese form, the letter in brackets after the title
 *  ("開く…(&O)", "文件 (&F)"), goes with its brackets and the space before them. */
export const plain = (title: string): string => title.replace(/\s*\(&[^&]\)/g, '').replace(/&(.)/g, '$1');

/** A MuseScore action's title in the app's language, and its shortcut (in a tab, the Alt one of a key the browser
 *  keeps: item L12). */
export function action(code: string): { title: string; shortcut?: string } {
  return { title: plain(actionTitle(code)), shortcut: shownShortcut(ACTIONS[code].k) };
}

/** Fills the page's texts: data-t (text), data-t-label (aria-label), data-t-title (title) take a message key;
 *  data-a takes a MuseScore action code and sets aria-label to its title and title to "title (shortcut)". */
export function translate(root: ParentNode): void {
  document.documentElement.lang = langTag;
  for (const el of root.querySelectorAll<HTMLElement>('[data-t]')) el.textContent = t(el.dataset.t as Key);
  for (const el of root.querySelectorAll<HTMLElement>('[data-t-label]')) el.setAttribute('aria-label', t(el.dataset.tLabel as Key));
  for (const el of root.querySelectorAll<HTMLElement>('[data-t-title]')) el.title = t(el.dataset.tTitle as Key);
  for (const el of root.querySelectorAll<HTMLElement>('[data-t-placeholder]')) {
    (el as HTMLInputElement).placeholder = t(el.dataset.tPlaceholder as Key);
  }
  for (const el of root.querySelectorAll<HTMLElement>('[data-a]')) {
    const { title, shortcut } = action(el.dataset.a!);
    const text = el.querySelector<HTMLElement>('[data-a-text]');
    if (text) text.textContent = title.replace(/…$/, '');
    else el.setAttribute('aria-label', title);
    el.title = shortcut ? `${title} (${shortcut})` : title;
    if (shortcut) el.setAttribute('aria-keyshortcuts', shortcut.replace(/Ctrl/g, 'Control'));
  }
}
