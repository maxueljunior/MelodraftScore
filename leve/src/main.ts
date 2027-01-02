// The light version's app (docs/LEVE.md): the shell of direction B, "Trilho". Works today: the Home area with the
// recent scores (kept in this browser), opening by button, Ctrl+O or drag and drop, several scores in tabs,
// scrolling, zoom and the page indicator, the menus (MuseScore's, from menuData.ts), the panels' rail, the toolbars
// and the status bar, File > Save, Save as, Save a copy and Export (saving.ts), and playing (audio.ts: play, pause,
// rewind, the cursor, the speed, the loop, the metronome and the playback settings). What the engine cannot do yet (edit, the other export formats) is shown in
// place, switched off. Started by boot.ts once the texts of the app's language are here.
import { loadImages, qimageDpi, wholeFontOf, type DrawPage } from './draw';
import { EngineClient, engineCancelled, engineDownloadFailed, engineReadError, engineRestarted } from './engineClient';
import { openFilter, setAccept } from './fileAccept';
import { startConvertBand, type ConvertBand } from './convertBand';
import { tabRecording } from './tabRecording';
import { addFont } from './fonts';
import { ACTIONS, CELL_ACTIONS, UNDO_TITLES } from './actionData';
import { KEPT_SUFFIX, OLD_ADDRESS } from './addresses';
import { cloudNames, usedClouds } from './cloudConfig';
import { appEvent, formatOf, pluginName } from './appEvents';
import { startSupport, stripClosed, type SupportFrom } from './support';
import { openVitrine, startVitrine } from './vitrine';
import { PLUGINS } from './pluginCatalog';
import { startConsent } from './consent';
import { CATALOG_NUMBER, MELODRAFT_VERSION } from '../../landing/src/version';
import { busySince, newsDue, watchHands } from './news/newsDue';
import { altShortcut, APPLE_KEYBOARD, BROWSER_KEYS, browserKeeps, shownShortcut, viaAlt } from './browserKeys';
import { loadBar, saveBar, shownButtons, type BarItem } from './toolbarConfig';
import { BARS, Workspaces, type Layout } from './workspaces';
import { errorsState, showActionError, showErrors } from './editErrors';
import { openTupletDialog, parseTupletDialog } from './tupletDialog';
import {
  imageClipboard,
  pastedImage,
  putOnSystemClipboard,
  putTextLater,
  readSystemClipboard,
  readTextClipboard,
  systemClipboardCurrent,
  textPasted,
} from './clipboard';
import { followTextEdit, primeTextEdit, setupTextEdit } from './textEdit';
import { loadStatusTexts } from './statusTexts';
import { action, actionTitle, cannotReadText, criticallyCorrupted, engineText, lang, langTag, languageCode, localizeMenus, menuTitle, pick, pickCounted, plain, supportForumUrl, t, translate } from './i18n';
import type { MenuEntry } from './menuData';
import { closeMenus, menuButton, MenuBar, menusOpen, onDisabledItem, openMenu, setBackText, showWay, type MenuItem, type MenuNode } from './menus';
import {
  EMPTY_SELECTION,
  NOT_YET_FORMATS,
  OPEN_SUFFIXES,
  suffixOf,
  type AudioFormat,
  type BraillePrefs,
  type ContextMenuState,
  type ContinuousPanel,
  type EngineRequest,
  type HeldScores,
  type ImportOptions,
  type LassoRect,
  type PageFont,
  type PageSize,
  type PartOp,
  type PartsState,
  type PlayCommand,
  type PlayState,
  type SelectionState,
  type ShadowNote,
  type PianoKeys,
  type ShownNotation,
  type ViewMode,
  type WriteFormat,
  type WrittenFile,
} from './protocol';
import type { FileKind, OpenedFile } from './saving';
import type { PianoMarks } from './pianoLayout';
import { type AppPrefs, type ZoomType, loadAppPrefs, noteInputFlags, saveAppPrefs, startPartStyle, startScoreStyle } from './appPrefs';
import { importOptions } from './importPrefs';
import { giveInstrumentTexts, importsWithNames } from './instrumentTexts';
import type { PreferencesHost } from './preferencesDialog';
import type { ShortcutRow } from './shortcutStore';
import { AudioOutputs, canChooseOutput, keepOutput, keptOutput, setContextSink, sinkOf, type OutputDevice } from './audioOutputs';
import { MidiDevices } from './midiDevices';
import { MidiNoteInput, type MidiActionResult, type NoteInputMethodCode } from './midiInput';
import { MIDI_MAPPINGS_STORE, MidiRemote, type MmcAction } from './midiRemote';
import {
  PLUGINS_FOLDER_STORE,
  allPlugins,
  enabledPlugins,
  pluginActionCode,
  pluginForShortcut,
  pluginMenuItems,
  runTitle,
  runnable as runnablePlugin,
  sequencesOf,
  setEnabled,
  userShortcuts,
  word as pluginWord,
  type Plugin,
  type PluginAction,
} from './plugins';
import { engineAwaited, engineBroken, pieceNews, startNotices } from './notice';
import { onPhone } from './phone';
import { ahead, first, piecesTold } from './pieces';
import { looksAgain } from './looksAgain';
import { clearRecent, getRecent, listRecent, putRecent, recentId, recentNameOf, updateRecent, type Recent } from './recent';
import { CSS_PX_PER_UNIT, ScoreView } from './scoreView';
import { TwoFingers, type Finger } from './twoFingers';
import { modelAhead } from './ask/askAhead';
import { askShort, askTitle, HINTS } from './ask/askOpen';

// Item L29: from here on something can be open, and the page's guard (guard.ts) no longer loads the page again: a piece that
// does not come is asked for again here, and said (pieces.ts, notice.ts)
window.leveGuard?.started();
watchHands();
piecesTold((news) => void pieceNews(news));

/** MuseScore's zoom steps (NotationConfiguration::possibleZoomPercentageList), the first and last its limits
 *  (NotationViewInputController::setZoom). */
const ZOOMS = [5, 10, 15, 25, 50, 75, 100, 150, 200, 400, 800, 1600];
const MIN_ZOOM = ZOOMS[0];
const MAX_ZOOM = ZOOMS[ZOOMS.length - 1];

const $ = <T extends HTMLElement = HTMLElement>(selector: string) => document.querySelector(selector) as T;
const $$ = <T extends HTMLElement = HTMLElement>(selector: string) => [...document.querySelectorAll<T>(selector)];
const app = $('#app');
const desk = $('#score');
const fileInput = $<HTMLInputElement>('#file');
const statusLine = $('#status');
const toast = $('#toast');
const zoomBox = $<HTMLInputElement>('#zoom-level');
const narrow = matchMedia('(max-width: 1100px)');
const phone = matchMedia('(max-width: 600px)');

translate(document);

// --- Messages

let toastTimer = 0;
function tell(text: string): void {
  // (item L73: on a phone the pencil and the keys show that the writing began or ended: only for the screen reader there)
  toast.toggleAttribute('data-quiet', text === t('inputByNoteNameMode') || text === t('normalMode'));
  toast.removeAttribute('data-save');
  toast.textContent = text;
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => (toast.textContent = ''), 3500);
}
/** Item L87: the sign of a save in the menu band (saveStage.ts), the same for this device and the cloud; null until it is
 *  downloaded, and then the message alone says it, as before. It never makes a save wait. */
let saveStage: import('./saveStage').SaveStage | null = null;
const loadSaveStage = () => import('./saveStage').then(({ SaveStage }) => (saveStage ??= new SaveStage()));
/** A save ended well: the sign shows it, and the message is only for the screen reader; or also on the screen, when it says
 *  `more` than that it is saved. `name`: of a file that is not the score's own (a copy). */
function tellSaved(text: string, { end = 'saved', place = 'device', name, more = false }: import('./cloud').SaveTold = {}): void {
  const signed = saveStage?.end(end, place, name) ?? false;
  tell(text);
  toast.toggleAttribute('data-save', signed && !more);
}
onDisabledItem(tell);
setBackText(t('menuBack'));
const setStatus = (text: string) => {
  statusLine.textContent = text;
  // The whole line on hover, when it is cut (a selection's text is long: item L5j2)
  statusLine.title = text;
};

// --- The engine

const engine = new EngineClient();
document.body.dataset.engine = 'starting';
setStatus(t('starting'));
/** The engine did not start: said in the slip that stays (notice.ts), as nothing opens without it; why, in the status line
 *  and in the browser's console. */
function engineDidNotStart(error: unknown): void {
  document.body.dataset.engine = 'failed';
  setStatus(t('engineFailed', error instanceof Error ? error.message : String(error)));
  console.error('the engine did not start:', error);
  engineBroken();
}
startNotices({
  engine,
  tell,
  untell: (texts) => {
    if (texts.includes(toast.textContent ?? '')) toast.textContent = '';
  },
  engineAsked: (coming) => {
    document.body.dataset.engine = coming ? 'starting' : 'failed';
    setStatus(t(coming ? 'starting' : 'engineMissing'));
  },
  keep: autosaveTick,
  focus: () => (current ? desk : $('#new-score')).focus({ preventScroll: true }),
});
/** With #log at the end of the address, the engines' own logs go to the browser's console. */
const LOG = location.hash === '#log';
/** Preferences > Score's styles for full score and for parts go to the engine as it starts, as the desktop reads
 *  them (items L3j and L3h). */
const ready = engine.request('init', {
  base: new URL('.', document.baseURI).href,
  log: LOG,
  scoreStyle: startScoreStyle?.text,
  partStyle: startPartStyle?.text,
});

/** The playback settings, the app's and not a score's (NotationConfiguration's application/playback/...), with the
 *  desktop's defaults, kept in this browser. The engine gets them at once, after "init". */
interface PlaySettings {
  metronome: boolean;
  countIn: boolean;
  repeats: boolean;
  chordSymbols: boolean;
  /** "Pan score automatically": the view follows the cursor (and goes to what a selection action selects). */
  pan: boolean;
  /** "Hear playback when editing" (PlaybackConfiguration::playNotesWhenEditing, item L5j2): the note clicked is heard. */
  hearWhenEditing: boolean;
  /** Item L9r8: "Play when setting pitch (input by duration mode only)" (NotationConfiguration::
   *  isPlayPreviewNotesInInputByDuration): the pitch chosen by a letter or the arrows is heard. */
  previewByDuration: boolean;
}
const PLAY_STORE = 'notavia-playback';
const PLAY_DEFAULTS: Readonly<PlaySettings> = {
  metronome: false,
  countIn: false,
  repeats: true,
  chordSymbols: true,
  pan: true,
  hearWhenEditing: true,
  previewByDuration: true,
};
const playSettings: PlaySettings = { ...PLAY_DEFAULTS };
try {
  const kept = JSON.parse(localStorage.getItem(PLAY_STORE) ?? '{}') as Partial<PlaySettings>;
  for (const key of Object.keys(playSettings) as (keyof PlaySettings)[]) {
    if (typeof kept[key] === 'boolean') playSettings[key] = kept[key];
  }
} catch {
  // no storage here: the defaults
}
const settingsFlags = () =>
  (playSettings.metronome ? 1 : 0) + (playSettings.countIn ? 2 : 0) + (playSettings.repeats ? 4 : 0) + (playSettings.chordSymbols ? 8 : 0);
void engine.request('playCommand', { command: 'settings', value: settingsFlags() }).catch(() => {});
ready.then(
  () => {
    document.body.dataset.engine = 'ready';
    if (statusLine.textContent === t('starting')) setStatus(t('ready'));
  },
  engineDidNotStart,
);

/** Each font file is registered once, under the family the score asks for; drawing waits for it. */
const fonts = new Map<string, Promise<void>>();
/** Item L2f: the face registered for a font with a copy cut to some characters (draw.ts's wholeFontOf), by
 *  family, style and the whole font's file, and the order it was asked in. The copy has empty glyphs for the characters
 *  it does not cover, so it gives way to the whole font once the engine reads it, and never takes the place of a face
 *  asked for after it (two loads can end in any order). */
const cutOrWhole = new Map<string, { face: FontFace; order: number }>();
let fontOrder = 0;
function fontsReady(list: PageFont[]): Promise<unknown> {
  for (const font of list) {
    if (font.bytes && !fonts.has(font.key)) {
      const slot = `${wholeFontOf(font.key)}|${font.bold}|${font.italic}`;
      const order = (fontOrder += 1);
      fonts.set(
        font.key,
        addFont(font, font.bytes).then(
          (face) => {
            const held = cutOrWhole.get(slot);
            if (held && held.order > order) {
              document.fonts.delete(face);
              return;
            }
            if (held) document.fonts.delete(held.face);
            cutOrWhole.set(slot, { face, order });
          },
          (error: unknown) => console.warn(`font for "${font.family}" refused:`, error),
        ),
      );
    }
  }
  return Promise.all(list.map((font) => fonts.get(font.key)));
}

/** A page of the notation shown, or of the notation File > Export writes (`notation`: -1 the score itself, item L7b).
 *  `dpi`: the logical dpi of the device it is drawn for, the screen's by default (item L4t6). Item L10m5: `region`, only
 *  the elements in that part of the page ([x, y, width, height] in its units), for the screen. */
async function loadPage(index: number, notation?: number, dpi?: number, region?: [number, number, number, number], print?: boolean): Promise<DrawPage> {
  // (item L10n: `print`, as the Navigator draws the score)
  const { page, fonts: used } = await engine.request('page', { index, notation, dpi, region, print });
  await Promise.all([fontsReady(used), loadImages(page)]);
  return page;
}

/** A page's selected elements, drawn in their selection colors over it (item L5j); null when it has none. Item L10m6:
 *  `region`, only those in that part of the page (the part of it asked for with loadPage). */
async function loadSelectionPage(index: number, region?: [number, number, number, number]): Promise<DrawPage | null> {
  const drawn = await engine.request('selectionPage', { index, region });
  if (!drawn) return null;
  await Promise.all([fontsReady(drawn.fonts), loadImages(drawn.page)]);
  return drawn.page;
}

/** Item L10m4: the panel of the horizontal continuous view at the view's left edge `x` (ContinuousPanel). */
async function loadPanel(x: number, width: number): Promise<ContinuousPanel | null> {
  const panel = await engine.request('continuousPanel', { x, width });
  if (panel && !panel.none) await fontsReady(panel.fonts);
  return panel;
}

// --- The open scores

interface OpenScore {
  id: string;
  /** Item L7e: the engine's name for the score, by which it keeps it open while another tab is shown. */
  key: number;
  /** When it was last shown (a count): the engine lets go first the score shown longest ago (ENGINE_SCORES). */
  used: number;
  name: string;
  /** The file's name without its suffix: the name the save dialogs suggest. */
  title: string;
  /** The name shown for the score (NotationProject::displayName, item L5l15): on its tab, in the window's title and
   *  in the question before closing it. With the suffix for an import, a file from before version 4 (until saved
   *  here: isNewlyCreated) and an .mscx; without it for a .mscz of MuseScore 4. */
  shown: string;
  /** The score's file and its name: the one opened, or after a save the saved .mscz (Save reads its version). */
  bytes: ArrayBuffer;
  bytesName: string;
  /** What the engine opens again when the tab comes back and the engine has not kept it (item L7e: past ENGINE_SCORES,
   *  or after the engine broke): the file first opened (its bytes, name and, for an .mscx, its folder's files), also
   *  after a save, with `partOps` done on it again in order. So the undo stack comes back whole, and with the desktop's
   *  clean state, where the score was opened (item L7c). */
  source: { bytes: ArrayBuffer; name: string; folder?: WrittenFile[]; import?: ImportOptions; newScore?: string };
  /** Where File > Save writes again: the file chosen in the browser's save dialog, or the score's uncompressed
   *  folder (saved or opened here) and its main file's name. Neither before the first save (and never where the
   *  browser downloads). */
  handle?: FileSystemFileHandle;
  folder?: { dir: FileSystemDirectoryHandle; name: string };
  /** The file the score was opened from, when the browser gave it (its open dialog, or the recent list; item L6k):
   *  File > Save of a .mscz writes into it, and the save dialogs start next to it. Gone after a save elsewhere. */
  opened?: OpenedFile;
  /** An .mscx opened from its folder: the folder's other files, which open with it again (item L6e). */
  folderFiles?: WrittenFile[];
  /** The pages of the notation shown (the score's, or a part's: item L7), and the score's own. */
  sizes: PageSize[];
  mainSizes: PageSize[];
  /** The score's parts (File > Parts and the tabs), what was done to them in order since the file was first opened
   *  (the engine opens `source` again with them), and each notation's zoom and scroll, by its name ('' the score). */
  parts: PartsState;
  partOps: PartOp[];
  views: Map<string, { zoom: number; zoomType: ZoomType; scroll: [number, number] }>;
  /** Each part's own mute and solo, kept with `mixer` when the engine opens another score. */
  partsMixer?: string[];
  /** The score's work title (empty when it has none): the print job's name, as the PDF's title (item L6f). */
  workTitle: string;
  zoom: number;
  /** Item L10m: how the zoom was chosen (the notation's viewState zoomType): a percentage, or fitted to the view
   *  (page width, whole page, two pages), which fits it again when the view changes size. */
  zoomType: ZoomType;
  scroll: [number, number];
  thumbDone: boolean;
  /** Its picture for the recent list, once made */
  thumb?: Blob;
  /** The mixer changed since the file was first opened: the engine's audiosettings.json for it is kept here when
   *  the engine opens another score, and given back when this one opens again (the engine holds one at a time). */
  mixerChanged?: boolean;
  mixer?: string;
  /** Changed since it was opened or saved (NotationProject::needSave, item L7a): its tab shows "*", and closing it
   *  asks first. As the desktop's (listenIfNeedSaveChanges, item L7c): each change of the undo stack (a part made,
   *  renamed, reset or deleted, an undo, a redo) sets it to "the stack is not where the score was opened, or something
   *  outside the stack changed since the save"; a part opened or closed (Notation::openChanged) and the mixer
   *  (ProjectAudioSettings, the mute and solo) set it, and are that something (`changedOutsideStack`). */
  needSave?: boolean;
  changedOutsideStack?: boolean;
  /** Item L10r3 (auto save): how many edits came through the page, and what the copy kept in the browser (autosave.ts)
   *  was written at (`autoSig`, undefined when there is none): a score needs a new copy when it has changes and its
   *  signature is not that one. */
  rev?: number;
  autoSig?: string;
  /** Item L79: the last copy was not written, until one is; 'closed' once the person closed the notice (copyNotice.ts). */
  copyFailed?: 'shown' | 'closed';
  /** File > Export's parts selected when it last closed (ExportInfo::notations, item L7b), by name ('' the score). */
  exportSelection?: string[];
  /** Where File > Export last wrote for this score: the file chosen, or the folder (ExportDialogModel::m_exportPath,
   *  kept in ExportInfo; item L6m). Its next Export starts there. */
  exportPlace?: FileSystemHandle;
  /** The selection of the notation shown when the engine opened another score (item L5j2: leve_selection_save). */
  selection?: string;
  /** Item L7g: its note input then, with the Braille panel's six-key input (leve_braille_state; none when it was not in
   *  note input): the score the engine lets go comes back in it, as the one the engine keeps does (item L7f). Item L9c:
   *  or as the actions keep it (leve_action_state), without the panel. */
  noteInput?: string;
  /** Item L81: it was converted, and has something of the original to follow: which measure each one was (followed.ts). */
  followed?: import('./followed').Follower;
  /** Item L23n: the photos or the PDF it was converted from, for the pane next to the score (original.ts). */
  original?: import('./original').Original;
  /** Item L23o: the notes the converter was least sure of, to check (doubtBar.ts). */
  review?: import('./doubtBar').Review;
  /** Item L33: it came from a photo or a PDF without a tempo, to be chosen (tempoBar.ts). */
  tempo?: import('./tempoBar').TempoAsk;
  /** Item L50c: it was converted: asked about a mark that is on almost all its notes (sameMarkBar.ts). */
  sameMark?: import('./sameMarkBar').SameMarkAsk;
  /** Item L49: it was converted: "Number every measure" under it (numberBar.ts). */
  numbers?: import('./numberBar').NumberAsk;
  /** Item L42b: it came from a photo or a PDF, and its measures that don't add up are to be checked (measureBar.ts). */
  odd?: import('./measureBar').MeasureReview;
  /** Item L84c: it lives in Google Drive or OneDrive: File > Save writes there (cloud.ts), and no longer on the device. */
  cloud?: import('./cloudShared').CloudPlace;
}
const scores: OpenScore[] = [];
let current: OpenScore | null = null;
/** Item L79: the notice of a copy that auto save could not write (showCopyNotice). */
let copyNotice: import('./copyNotice').CopyNotice | null = null;

// --- Item L7e: the engine keeps the scores of the tabs open (each with its undo stack, parts, selections and mixer),
// and the one shown is the one it has open: a tab that comes back is the same score, with nothing read nor done again.
// Past ENGINE_SCORES, or ENGINE_BUDGET_MB, it lets go the one shown longest ago, which opens again from its file with
// its changes done again (`source`, `partOps`), as every tab did before.

/** How many scores the engine holds at most, the one shown with them. */
const ENGINE_SCORES = 4;
/** And what it may have allocated, all in all, before it lets go the ones kept (the one shown never): a kept triumph
 *  costs about 3 MB, a kept goldberg (119 pages) about 100, and the engine's memory never shrinks. It is looked at
 *  before a score is read, so the one read lands on top of it (157 MB at most on the iPhone). Item L7h: the same on
 *  every device; an iPhone held that with 6 tabs and Safari never loaded the page again. */
const ENGINE_BUDGET_MB = 128;

/** Item L7i: with #medir at the end of the address, a panel shows the measures for a real phone (measure.ts: the
 *  tabs the engine keeps and lets go, the blocks of audio that came late), downloaded only then. */
let measure: import('./measure').Measure | null = null;
if (location.hash === '#medir') {
  void import('./measure').then(({ startMeasure }) => {
    measure = startMeasure(() => ({
      tabs: scores.length,
      open: engineOpen && scores.some((score) => score.key === engineOpen) ? 1 : 0,
      kept: scores.filter((score) => engineKept.has(score.key)).length,
      usedMB: engineUsedMB,
      scoresLimit: ENGINE_SCORES,
      budgetMB: (window as unknown as { leveEngineBudgetMB?: number }).leveEngineBudgetMB ?? ENGINE_BUDGET_MB,
      position: `${lastPlay.status === 'running' ? 'tocando' : lastPlay.status === 'paused' ? 'em pausa' : 'parado'}, ${formatTime(lastPlay.secs ?? 0)}, compasso ${lastPlay.measure ?? 1}.${lastPlay.beat ?? 1}`,
    }));
  });
}
/** The scores the engine holds, by their keys, as the worker last said (HeldScores): the one open, and the others. */
let engineOpen = 0;
const engineKept = new Set<number>();
let engineUsedMB = 0;
let nextKey = 1;
let shownCount = 0;
function heldByEngine(held: HeldScores['held']): void {
  engineOpen = held.open;
  engineKept.clear();
  for (const key of held.kept) engineKept.add(key);
  engineUsedMB = held.usedMB;
}
/** The score the engine has open now. */
const inEngineScore = (): OpenScore | null => (engineOpen ? (scores.find((score) => score.key === engineOpen) ?? null) : null);
/** The worker keeps the score open, if any, when another opens or comes back: so the page counts on it as it asks,
 *  in case the request fails (the worker's answer says it again). */
function parkingOpen(): void {
  if (engineOpen) engineKept.add(engineOpen);
  engineOpen = 0;
}
/** The engine lets go the scores it keeps that were shown longest ago (a key of no tab first) while it holds more than
 *  ENGINE_SCORES, or has more than ENGINE_BUDGET_MB allocated; never the one open. Before it opens `coming` (and the
 *  one open now is kept then). Item L7g: only then, and not after a score opened or came back: what the engine let go
 *  makes room for what it reads next, but its memory never shrinks, so letting a score go at a switch only makes its
 *  tab read it again (with goldberg and a small score, every switch read goldberg again, 3 to 5 s here). */
async function fitEngine(coming: OpenScore): Promise<void> {
  const usedOf = (key: number) => scores.find((score) => score.key === key)?.used ?? -1;
  // (the browser test sets a budget of its own)
  const budget = (window as unknown as { leveEngineBudgetMB?: number }).leveEngineBudgetMB ?? ENGINE_BUDGET_MB;
  for (;;) {
    const held = new Set([...engineKept, ...(engineOpen ? [engineOpen] : []), coming.key]);
    if (held.size <= ENGINE_SCORES && engineUsedMB <= budget) return;
    const oldest = [...engineKept].filter((key) => key !== coming.key).sort((a, b) => usedOf(a) - usedOf(b))[0];
    if (oldest === undefined) return;
    heldByEngine((await engine.request('drop', { key: oldest })).held);
    measure?.dropped();
  }
}

const view = new ScoreView(
  desk,
  (index, region) => loadPage(index, undefined, undefined, region),
  (index, canvas) => {
    if (desk.dataset.state === 'opening') desk.dataset.state = 'shown';
    // (a page drawn by pieces, at a high zoom, gives no canvas: the thumbnail waits for one drawn whole)
    if (index === 0 && canvas && current && !current.thumbDone) makeThumb(current, canvas);
    showPage();
  },
  (index, count) => t('pageLabel', index + 1, count),
  loadSelectionPage,
);
view.follow = playSettings.pan;
// Item L10m4: the panel of the horizontal continuous view, at the view's left edge
view.panelWanted = () => horizontalView();
view.panelLoad = loadPanel;
// Item L10m5: the one page of a continuous view is asked for by the part of it near the view
view.regionWanted = () => !pageView() && current?.parts.viewMode !== 'float';
// Item L10c: the keyboard of the text edited (textEdit.ts)
const textEdit = setupTextEdit({
  input: view.textInput,
  send: (code, args) => void noteAction(code, args),
  moving: () =>
    selectionShown?.text?.harmony ? 'harmony'
    : selectionShown?.text?.figuredBass ? 'figuredBass'
    : selectionShown?.text?.near ? 'near'
    : selectionShown?.text?.lyrics ? 'lyrics'
    : null,
  next: (code = 'next-word') => void noteAction(code),
  cancel: () => void noteAction('action://notation/cancel'),
});

const titleOf = (name: string) => {
  const suffix = suffixOf(name);
  return suffix ? name.slice(0, -suffix.length - 1) : name;
};
// The device's file picker offers only the files the engine opens (every file on iOS and Android: fileAccept.ts).
setAccept(fileInput, [...OPEN_SUFFIXES, KEPT_SUFFIX]);

/** Preferences > General and Canvas (item L3g): the default zoom, the mouse's zoom precision, the pages' orientation. */
let appPrefs = loadAppPrefs();
/** Preferences > Audio & MIDI's low-pass filter (item L3i) goes to the engine as it starts and each time it is kept,
 *  as AudioConfiguration sends EngineConfigChanged: a sound that is playing changes at once. */
const sendLowPass = () =>
  void engine.request('playCommand', { command: 'soundfont-lowpass', value: appPrefs.useSoundFontLowPassFilter ? 1 : 0 }).catch(() => {});
sendLowPass();
/** Item L9r13: Preferences > Note input's settings the engine uses go to it as it starts and each time OK keeps them
 *  (or "Reset preferences" removes them), as the desktop's settings tell NotationConfiguration's listeners: a color of
 *  the notes changed draws the score again, as the desktop's view repaints. */
const sendNoteInputPrefs = () =>
  void engine.request('noteInputPrefs', { flags: noteInputFlags(appPrefs), duration: appPrefs.notePlayDuration }).then(
    ({ redraw }) => {
      if (redraw && current) view.reload();
    },
    () => {},
  );
sendNoteInputPrefs();
/** Item L9r19: the grid of Edit grid goes to the engine as it starts and each time it is kept or reset. */
const sendGrid = () =>
  void engine.request('grid', { horizontal: appPrefs.gridHorizontal, vertical: appPrefs.gridVertical }).catch(() => {});
sendGrid();
/** The pages lie in a column: with "Vertical", and always on a tablet or phone (the stylesheet). */
const pagesInColumn = () => appPrefs.vertical || narrow.matches;
function showOrientation(): void {
  view.pages.dataset.orientation = appPrefs.vertical ? 'vertical' : 'horizontal';
  showPage();
  // Item L10n: the Navigator follows the pages (and Reset preferences hides it, as the desktop's setting)
  if (scoreNavigator && scoreNavigator.isOpen !== appPrefs.navigatorVisible) scoreNavigator.setOpen(appPrefs.navigatorVisible);
  scoreNavigator?.orientationChanged();
}

/** The zoom a notation is first shown at (NotationViewInputController::initZoom): Preferences > Canvas's default
 *  zoom, 100% unless changed. Page width, Whole page and Two pages fit the view as the desktop fits them, with the
 *  gap this page leaves around the pages. On a tablet or phone, where a page at 100% is wider than the screen, a
 *  percentage is at most the width of the page. */
function firstZoom(size: PageSize | undefined): number {
  return zoomOf(appPrefs.zoomType, size);
}
/** Item L10m2: the page the zoom's fits take: the notation's first page, or, out of the page view (where its one page
 *  is the whole score), its paper (doZoomToPageWidth and the others take the style's page size). */
function paperOf(score: OpenScore): PageSize | undefined {
  const paper = score.parts.paper;
  return (score.parts.viewMode ?? 'page') !== 'page' && paper ? { width: paper[0], height: paper[1] } : score.sizes[0];
}
/** Item L10m: the zoom of `type` (ZoomType: a percentage, Preferences > Canvas's, or fitted to the view: page width,
 *  whole page or two pages, as NotationViewInputController's doZoomToPageWidth, doZoomToWholePage and doZoomToTwoPages
 *  fit them) for a page of `size`. */
function zoomOf(type: ZoomType, size: PageSize | undefined): number {
  if (!size) return 1;
  const shown = app.dataset.area === 'score' && desk.clientWidth > 0;
  const style = getComputedStyle(view.pages);
  const gap = parseFloat(style.paddingLeft) || PAGE_GAP();
  const width = shown ? desk.clientWidth : app.clientWidth - (matchMedia('(max-width: 600px)').matches ? 0 : 80);
  const height = shown ? desk.clientHeight : app.clientHeight * 0.75;
  const pageWidth = size.width * CSS_PX_PER_UNIT;
  const pageHeight = size.height * CSS_PX_PER_UNIT;
  // A page fitted to the width is taller than the view: the scroll bar it brings takes its width from the room
  const tall = (width - 2 * gap) * (pageHeight / pageWidth) > height - 2 * gap;
  const byWidth = (width - (shown && tall ? scrollBarWidth() : 0) - 2 * gap) / pageWidth;
  const byHeight = (height - 2 * gap) / pageHeight;
  let zoom: number;
  if (type === 1) zoom = byWidth;
  else if (type === 2) zoom = Math.min(byWidth, byHeight);
  else if (type === 3) {
    zoom = pagesInColumn() ? Math.min(byWidth, (height - 3 * gap) / (2 * pageHeight)) : Math.min(byHeight, (width - 3 * gap) / (2 * pageWidth));
  } else {
    zoom = appPrefs.zoomLevel / 100;
    if (narrow.matches) zoom = Math.min(zoom, byWidth);
  }
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom * 100)) / 100;
}
/** The width of the score's vertical scroll bar (0 where scroll bars lie over the page, as on a phone). */
function scrollBarWidth(): number {
  const before = desk.style.overflowY;
  desk.style.overflowY = 'scroll';
  const width = desk.offsetWidth - desk.clientWidth;
  desk.style.overflowY = before;
  return width;
}
/** The space around the pages, as the stylesheet sets it (.pages padding). */
const PAGE_GAP = () => (matchMedia('(max-width: 600px)').matches ? 12 : 16);

/** An .mscx's folder, as read (folders.ts) or kept in the recent list: the other files, and the folder itself. */
interface FromFolder {
  files: WrittenFile[];
  dir?: FileSystemDirectoryHandle;
}

/** Item L84d: what was opened from Google Drive or OneDrive */
const cloudFiles = new WeakSet<Blob>();
/** Opens a file: from the device, a drop, or the recent list. An .mscx picked on the device is the main file of an
 *  uncompressed score folder, and the page asks for that folder too (item L6e); one from the recent list comes with
 *  the folder's files the list kept. `handle`: the file on the device, from the browser's open dialog or the list. */
async function openFile(
  file: Blob,
  name: string,
  id: string,
  modified: number,
  from?: FromFolder,
  handle?: FileSystemFileHandle,
  restored = false,
  handleSize?: number,
  converted = false,
  original?: import('./original').Original,
  review?: import('./doubtBar').Review,
  tempo?: import('./tempoBar').TempoAsk,
  odd?: import('./measureBar').MeasureReview,
  sameMark?: import('./sameMarkBar').SameMarkAsk,
  numbers?: import('./numberBar').NumberAsk,
  cloud?: import('./cloudShared').CloudPlace,
): Promise<void> {
  let suffix = suffixOf(name);
  // Item L23c: a PDF, an image or an audio file is converted first (the desktop's ConvertFileToScoreScenario::
  // convertFiles: its question, then File > Convert file… with the file)
  if (!converted && CONVERTIBLE.test(name) && file instanceof File) {
    offerConversion([file]);
    return;
  }
  // Item L37: a file whose name does not say it is a score, or says "xml" of an .mei (which Android adds), by its content
  if (suffix === 'xml' || (!OPEN_SUFFIXES.includes(suffix) && suffix !== KEPT_SUFFIX)) {
    const found = await Promise.all([import('./scoreContent'), file.arrayBuffer()]).then(
      ([content, bytes]) => ({ suffix: content.suffixOfContent(new Uint8Array(bytes)), nameFor: content.nameForSuffix }),
      () => null,
    );
    if (found?.suffix && !(suffix === 'xml' && found.suffix === 'musicxml')) {
      name = found.nameFor(name, found.suffix);
      suffix = found.suffix;
    }
  }
  // Item L16 of docs/LEVE.md: the file with what the old address kept
  if (suffix === KEPT_SUFFIX) {
    const { bringFile } = await import('./bring');
    await bringFile(file, {
      before: () => workspaces.save(),
      after: async () => {
        workspaces.reread();
        await renderRecent();
      },
    });
    return;
  }
  if (!OPEN_SUFFIXES.includes(suffix)) {
    const format = NOT_YET_FORMATS[suffix];
    const text = format ? t('formatNotYet', name, format) : t('notAScore', name);
    setStatus(text);
    tell(text);
    return;
  }
  measure?.doing(`abrindo ${name}`);
  const already = scores.find((s) => s.id === id);
  if (already) {
    await activate(already);
    // (one that went to Google Drive or OneDrive since: the recent score is the one of there, not this file as it was before)
    if (already.cloud) void updateRecent(already.id, { opened: Date.now() }).then(renderRecent);
    else void putRecentFrom(already, file, modified);
    return;
  }
  let alone = false;
  if (suffix === 'mscx' && !from && file instanceof File) {
    const { askFolder, canOpenFolder } = await import('./folders');
    if (canOpenFolder()) {
      setStatus(t('opening', name));
      const got = await askFolder(file, handle);
      if ('reason' in got) {
        const text = got.reason === 'cancel' ? t('needsFolder', name) : t('notInFolder', name, got.folderName);
        setStatus(text);
        tell(text);
        return;
      }
      from = { files: got.files, dir: got.dir };
    } else {
      alone = true;
    }
  }
  setStatus(t('opening', name));
  tell(t('opening', name));
  desk.dataset.state = 'opening';
  // An import looks the instruments up in the app's language, as the desktop's (item L5l12): their names are given to
  // the engine first, downloaded while the file is read (without them, the English names)
  const names = importsWithNames(suffix) ? giveInstrumentTexts(engine).catch(() => {}) : null;
  try {
    const bytes = await file.arrayBuffer();
    let kept = bytes.slice(0);
    await ready;
    await names;
    // Preferences > Import as they are now (item L4e); the tab keeps them, to open the file the same way again
    const prefs = importOptions();
    const key = nextKey++;
    // (item L5u2: nothing else changes the engine's score meanwhile; a tab asked for waits for the file)
    const opened = await engineAlone(async () => {
      const before = inEngineScore();
      if (before) await keepLeaving(before);
      // Item L7e: the engine keeps the score open before (ENGINE_SCORES)
      await fitEngine({ key } as OpenScore);
      const send = (data: ArrayBuffer, askNames: boolean) => {
        parkingOpen();
        return watchOpening(engine.request('open', { name, bytes: data, folder: from?.files, import: prefs, askNames, key }, [data]), name);
      };
      // A file of MuseScore 1 looks its instruments up by their names too (item L5l14): the worker says so, and the
      // file goes again after them (without them, if they did not come)
      let got = await send(bytes, names === null);
      if ('needsNames' in got) {
        await giveInstrumentTexts(engine).catch(() => {});
        got = await send(kept.slice(0), false);
      }
      if ('needsNames' in got) throw new Error(`could not open ${name}`);
      // Item L23x: a score from a photo or a PDF whose original systems do not fit in our page's width, opened again so
      // that none leaves a measure alone, stretched over a line; the tab and the recent list keep that version
      if (converted && original) {
        const xml = new TextDecoder().decode(kept);
        const { SYSTEMS, fitSystems } = await import('./fitSystems');
        let last = xml;
        const fitted = await fitSystems(xml, async (version) => {
          if (version !== last) {
            const again = await send(new TextEncoder().encode(version).buffer as ArrayBuffer, false);
            if ('needsNames' in again) throw new Error(`could not open ${name}`);
            got = again;
            last = version;
          }
          return askLines(SYSTEMS);
        });
        if (fitted !== xml) {
          kept = new TextEncoder().encode(fitted).buffer as ArrayBuffer;
          file = new File([kept], name, { type: file.type });
        }
      }
      heldByEngine(got.held);
      return got;
    });
    // The windows the desktop app shows while it reads the file (a Capella file with an error says "Import failed",
    // item L4l): the score opens once each one is answered, with what was read.
    if (opened.warnings.length) {
      const { ask } = await import('./dialog');
      for (const { title, text } of opened.warnings) {
        await ask(engineText(title), engineText(text), [{ label: t('ok'), value: 'ok', primary: true }]);
      }
    }
    const score: OpenScore = {
      id,
      key,
      used: 0,
      name,
      title: titleOf(name),
      shown: opened.displayName,
      bytes: kept,
      bytesName: name,
      source: { bytes: kept, name, folder: from?.files, import: prefs },
      folder: from?.dir ? { dir: from.dir, name: titleOf(name) } : undefined,
      folderFiles: from?.files,
      opened: handle ? { handle, size: handleSize ?? file.size, modified } : undefined,
      sizes: opened.pageSizes,
      mainSizes: opened.mainSizes,
      parts: opened.parts,
      partOps: [],
      views: new Map(),
      workTitle: opened.workTitle,
      // Set when first shown, to fit the view then (Preferences > Canvas's default zoom)
      zoom: 0,
      zoomType: 0,
      scroll: [0, 0],
      thumbDone: false,
      followed: original || review || odd ? new (await import('./followed')).Follower(opened.parts.index) : undefined,
      original,
      review,
      odd,
      tempo,
      sameMark,
      numbers,
      cloud,
    };
    // Opening changed the file's mixer (a Muse Sounds sound became MS Basic, item L5q): not saved, outside the undo
    // stack, as the desktop's ProjectAudioSettings marks it; the mixer goes with the tab like a changed one
    if (opened.mixerChanged) {
      score.mixerChanged = true;
      score.needSave = true;
      score.changedOutsideStack = true;
    }
    // The score shown is marked open (GlobalContext::setCurrentProject, item L5l13): one the file had not open (an
    // import, a file from before version 4) is not saved, outside the undo stack (Notation::openChanged)
    if (opened.markedOpen) {
      score.needSave = true;
      score.changedOutsideStack = true;
    }
    // Item L10r3: a copy kept by auto save is the score as it was left, not the file: not saved, outside the undo stack
    if (restored) {
      score.needSave = true;
      score.changedOutsideStack = true;
      score.autoSig = '';
    }
    scores.push(score);
    toast.textContent = '';
    await activate(score);
    void followScore(score);
    // The score takes the focus, so the arrows and Page Down scroll it.
    if (current === score) desk.focus({ preventScroll: true });
    if (alone) tell(t('withoutFolder', name));
    if (!restored) void putRecentFrom(score, file, modified);
    // (item L22: the format alone, never the name; item L23c: a score converted counts as score_convert, sent there)
    // (item L84d: nothing of a file of Google Drive or OneDrive is counted, not even its format: the privacy policy says so)
    if (!restored && !converted && !cloudFiles.has(file)) appEvent('score_open', { formato: formatOf(suffix) });
  } catch (error) {
    desk.dataset.state = 'error';
    if (engineCancelled(error)) {
      // Cancel stopped the engine's worker in the middle (item L4q): no tab for the file, and no window, since nothing
      // broke. The tab shown opens again in the new worker (onRestart); the others when chosen.
      const text = t('openCancelled', name);
      setStatus(text);
      tell(text);
      return;
    }
    if (engineDownloadFailed(error)) {
      // A download the engine waited for failed (item L4o): a clean engine took its place, and the tab shown opens again
      // in it (onRestart). Not the window for a file that cannot be read: the file may open once the download comes.
      const text = t('downloadFailed', name);
      setStatus(text);
      tell(text);
      // (one the worker needed before the engine began, item L29: the same engine, which put the tab shown aside)
      if (!engineRestarted(error) && current) reopenCurrent();
      return;
    }
    if (engineRestarted(error)) {
      // The engine broke on the file (the desktop app crashes on it): the desktop's window for a file it cannot read
      // (ProjectActionsController::warnProjectCannotBeOpened), and the tab shown opens again in the new engine.
      const text = t('cannotRead', name);
      setStatus(text);
      toast.textContent = '';
      const { ask } = await import('./dialog');
      await ask(text, t('readError'), [{ label: t('ok'), value: 'ok', primary: true }]);
      return;
    }
    const readError = engineReadError(error);
    if (readError !== undefined && criticallyCorrupted(readError)) {
      // The importer says the file is critically corrupted (MEI, and Capella where the desktop crashes), or the reader of
      // .mscz files does (its XML does not read, item L4o3): the desktop's window for it (warnProjectCriticallyCorrupted,
      // item L4o2), with what it said in the details, Cancel and Get help, which opens MuseScore's support forum.
      const text = t('corruptedTitle', name);
      setStatus(text);
      toast.textContent = '';
      if (current) reopenCurrent();
      const { ask } = await import('./dialog');
      const help = await ask(
        text,
        t('corruptedHelp'),
        [
          { label: t('cancel'), value: 'cancel' },
          { label: t('getHelp'), value: 'help', primary: true },
        ],
        // As the desktop, what it said as it is (an XML error, which MuseScore does not translate), or translated
        engineText(readError.text),
      );
      if (help === 'help') window.open(supportForumUrl(), '_blank', 'noopener');
      return;
    }
    if (readError !== undefined) {
      // The importer did not open the file: the same window, with what it said (an MNX file that is not a valid MNX
      // document, item L4c), or the window's default text when it said nothing.
      const text = t('cannotRead', name);
      setStatus(text);
      toast.textContent = '';
      if (current) reopenCurrent();
      const { ask } = await import('./dialog');
      await ask(text, cannotReadText(readError), [{ label: t('ok'), value: 'ok', primary: true }]);
      return;
    }
    const text = t('openFailed', name, error instanceof Error ? error.message : String(error));
    setStatus(text);
    tell(text);
    // The engine put the score it had open aside to read this file (item L7e): the tab shown comes back.
    if (current) reopenCurrent();
  }
}

let creating = false;
/** File > New (item L10a: ProjectActionsController::newProject): the New score dialog (newScore.ts), then the score it
 *  describes made by the engine (NotationProject::createNew) in a tab of its own, not saved (Save asks where, with the
 *  title as the name), its name the title (NotationProject::displayName). The tab is made again from the same options
 *  when the engine has let it go (`source.newScore`), with what was done since. */
async function newScore(): Promise<void> {
  if (creating) return;
  creating = true;
  /** this call is the one making a score now */
  let mine = true;
  const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  try {
    await ready;
    // The names in the app's language (item L5l11), as the Instruments dialog
    await giveInstrumentTexts(engine).catch(() => {});
    const catalog = await engine.request('instruments', {});
    const { showNewScoreDialog } = await import('./newScore');
    // (the dialog is modal: while it is open nothing opens another; its close event comes a moment after it is gone)
    creating = mine = false;
    // Item L10a2: the tab "Create from template" asks for the templates, and for each preview with its fonts
    const templates = {
      list: () => engine.request('templates', {}),
      preview: async (index: number) => {
        const preview = await engine.request('templatePreview', { index });
        if (preview) await fontsReady(preview.fonts);
        return preview;
      },
    };
    const chosen = await showNewScoreDialog(catalog, opener, templates, appPrefs.preferredScoreCreationMode === 'FromTemplate');
    if (!chosen || creating) return;
    creating = mine = true;
    const name = `${chosen.title}.mscz`;
    setStatus(t('opening', chosen.title));
    desk.dataset.state = 'opening';
    const key = nextKey++;
    // (item L5u2: nothing else changes the engine's score meanwhile, as when a file opens)
    const opened = await engineAlone(async () => {
      const before = inEngineScore();
      if (before) await keepLeaving(before);
      await fitEngine({ key } as OpenScore);
      parkingOpen();
      const made = await engine.request('open', { name, bytes: new ArrayBuffer(0), newScore: chosen.options, key });
      if ('needsNames' in made) throw new Error(`could not make ${name}`);
      heldByEngine(made.held);
      return made;
    });
    const score: OpenScore = {
      id: `new\u0000${Date.now()}\u0000${key}`,
      key,
      used: 0,
      name,
      title: chosen.title,
      shown: opened.displayName,
      bytes: new ArrayBuffer(0),
      bytesName: name,
      source: { bytes: new ArrayBuffer(0), name, newScore: chosen.options },
      sizes: opened.pageSizes,
      mainSizes: opened.mainSizes,
      parts: opened.parts,
      partOps: [],
      views: new Map(),
      workTitle: opened.workTitle,
      zoom: 0,
      zoomType: 0,
      scroll: [0, 0],
      thumbDone: false,
      // NotationProject::createNew: a new score is not saved (markAsUnsaved), outside the undo stack
      needSave: true,
      changedOutsideStack: true,
    };
    scores.push(score);
    // NewScoreModel::updatePreferredScoreCreationMode: the next File > New opens on the tab this score was made from
    const mode = chosen.fromTemplate ? 'FromTemplate' : 'FromInstruments';
    if (appPrefs.preferredScoreCreationMode !== mode) {
      appPrefs = { ...appPrefs, preferredScoreCreationMode: mode };
      saveAppPrefs(appPrefs);
    }
    toast.textContent = '';
    await activate(score);
    if (current === score) desk.focus({ preventScroll: true });
    // (item L22: a score made from a template counts as one opened, as the template's format)
    if (chosen.fromTemplate) appEvent('score_open', { formato: 'modelo' });
    else appEvent('score_new');
  } catch (error) {
    if (!current) desk.dataset.state = 'error';
    const text = t('openFailed', t('newScore'), error instanceof Error ? error.message : String(error));
    setStatus(text);
    tell(text);
    if (current) reopenCurrent();
  } finally {
    if (mine) creating = false;
  }
}

/** The engine no longer has the tab shown open (it put it aside to read a file that did not open, item L7e, or the
 *  engine broke and a clean one took its place, item L4k): it comes back, from the scores the engine kept, or opened
 *  again with its parts and its undo stack (partOps), where it was scrolled. */
function reopenCurrent(): void {
  if (!current) return;
  current.scroll = [desk.scrollLeft, desk.scrollTop];
  void activate(current);
}

// --- An opening that takes long (item L4q). A file can hold the engine forever (MuseScore's own MusicXML importer
// loops on one of its test files, as the desktop app does: item L4p), and while it runs the worker cannot be reached,
// so no tab could draw or play. After a few seconds the page says so, with Cancel, which stops the worker and starts a
// new one, as when the engine breaks (item L4k). A long score that only takes long is never cancelled by the page.

/** How long an opening runs before the page says it is taking long: triumph opens in 0.7 s, a long score in a few. */
const SLOW_OPEN_MS = 4000;
const slowOpen = $('#slow-open');
const slowOpenCancel = $<HTMLButtonElement>('#slow-open-cancel');

/** Shows the "taking long" slip while `opening` (the engine opening `name`) runs past SLOW_OPEN_MS. */
function watchOpening<T>(opening: Promise<T>, name: string): Promise<T> {
  let running = true;
  let timer = 0;
  const watch = () => {
    timer = window.setTimeout(() => {
      // (item L29: while the engine is not here the opening has not begun, and another slip says so)
      if (engineAwaited()) return watch();
      $('#slow-open-text').textContent = t('slowOpen', name);
      slowOpen.hidden = false;
    }, SLOW_OPEN_MS);
  };
  watch();
  slowOpenCancel.onclick = () => {
    if (!running) return;
    // The slip goes at once; the request fails as cancelled, and openFile says so.
    end();
    // The focus was on Cancel, now hidden: back to the score, or the page's start
    if (current) desk.focus({ preventScroll: true });
    document.body.dataset.engine = 'starting';
    engine.replace().then(() => (document.body.dataset.engine = 'ready'), engineDidNotStart);
  };
  const end = () => {
    running = false;
    window.clearTimeout(timer);
    slowOpen.hidden = true;
    slowOpenCancel.onclick = null;
  };
  opening.then(end, end);
  return opening;
}

async function putRecentFrom(score: OpenScore, file: Blob, modified: number): Promise<void> {
  await putRecent(score.id, (old) => {
    if (old?.thumb) score.thumbDone = true;
    return {
      id: score.id,
      name: score.name,
      modified,
      opened: Date.now(),
      pages: score.sizes.length,
      file,
      folder: score.folderFiles?.map((other) => ({ path: other.path, file: new Blob([other.bytes.slice()]) })),
      dir: score.folderFiles ? score.folder?.dir : undefined,
      handle: score.folderFiles ? undefined : (score.handle ?? score.opened?.handle),
      // (the picture may be ready before the entry is there)
      thumb: score.thumb ?? old?.thumb,
      ...(score.cloud ? { cloud: score.cloud } : {}),
    };
  });
  await renderRecent();
}

/** A small picture of page 1 for the recent list, from the page just drawn. */
function makeThumb(score: OpenScore, page: HTMLCanvasElement): void {
  score.thumbDone = true;
  const width = 108;
  const thumb = document.createElement('canvas');
  thumb.width = width;
  thumb.height = Math.round((page.height / page.width) * width);
  const ctx = thumb.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(page, 0, 0, thumb.width, thumb.height);
  thumb.toBlob((blob) => {
    if (!blob) return;
    score.thumb = blob;
    void updateRecent(score.id, { thumb: blob }).then(renderRecent);
  }, 'image/png');
}

/** Makes a tab's score the one the engine has open: the same score, if the engine kept it (item L7e), or else opened
 *  again from its file, with everything done since. The mixer and the selection of the score it had open are kept
 *  first, for when that one has to be opened again (the engine let it go). */
/** The tab whose score the engine is opening again from its file (openInEngine). */
let openingAgain: OpenScore | null = null;

function openInEngine(score: OpenScore): Promise<void> {
  return engineAlone(async () => {
    // (one asked for while another came first, as two presses on the score while a file opened: item L5u2)
    if (inEngineScore() === score) return;
    const started = performance.now();
    measure?.doing('o motor abrindo uma aba');
    await openInEngineNow(score);
    // (item L7i: the engine's time to come back to a tab, with #medir)
    measure?.switched(openedAgain ? 'again' : 'kept', performance.now() - started);
  });
}

/** What changes the score the engine has open (a tab coming back, a file opening), one at a time. Item L5u2: a file
 *  opened while the page asked the engine for the tab shown (a press on the score, Play) made that tab come back
 *  behind the file in the engine's line, and a switch to the new tab, which looked before, found it open and did
 *  nothing: the new tab was shown with the engine holding the one before (Play played that one). */
let engineMoving: Promise<void> = Promise.resolve();
function engineAlone<T>(work: () => Promise<T>): Promise<T> {
  const run = engineMoving.then(work);
  engineMoving = run.then(
    () => {},
    () => {},
  );
  return run;
}
/** Waits until nothing changes the score the engine has open, before asking which one it is. */
async function engineSettled(): Promise<void> {
  let moving: Promise<void>;
  do {
    moving = engineMoving;
    await moving;
  } while (moving !== engineMoving);
}
/** Whether the last openInEngineNow read the score again from its file. */
let openedAgain = false;

async function openInEngineNow(score: OpenScore): Promise<void> {
  openedAgain = false;
  const before = inEngineScore();
  if (before && before !== score) await keepLeaving(before);
  // (item L7g: the note input kept goes with its use: one taken later is the score's as it is then)
  const noteInput = score.noteInput;
  score.noteInput = undefined;
  if (engineKept.has(score.key)) {
    parkingOpen();
    const back = await engine.request('use', { key: score.key });
    if (back) {
      heldByEngine(back.held);
      score.sizes = back.pageSizes;
      score.parts = back.parts;
      return;
    }
    // (the engine had it not: it started again meanwhile)
    engineKept.delete(score.key);
  }
  await fitEngine(score);
  parkingOpen();
  openingAgain = score;
  openedAgain = true;
  const opened = await engine
    .request('open', {
      name: score.source.name,
      bytes: score.source.bytes.slice(0),
      mixer: score.mixer,
      folder: score.source.folder,
      import: score.source.import,
      // Item L10a: a score made by File > New is made again from its options
      newScore: score.source.newScore,
      // Its parts as they were: opened, closed, their mute and solo, and the one shown (item L7), with what was undone
      // and redone (item L7c).
      parts: { ops: score.partOps, view: score.parts.view, mixer: score.partsMixer },
      key: score.key,
    })
    .finally(() => (openingAgain = null));
  if (!('needsNames' in opened)) heldByEngine(opened.held);
  // The selection it had when the engine opened another score (item L5j2): the score opens again the same way, so
  // the same elements are found in the same places
  if (score.selection) await engine.request('selectionRestore', { saved: score.selection }).catch(() => false);
  // And its note input, with the Braille panel's six-key input (item L7g), as a score the engine kept comes back
  if (noteInput) await engine.request('noteInputResume', { saved: noteInput }).catch(() => false);
}

/** What the page keeps of the score the engine has open when another opens or comes back, for when the engine lets
 *  that score go and opens it again (item L7e): its mixer, its selection (item L5j2) and its note input (item L7g). */
async function keepLeaving(score: OpenScore): Promise<void> {
  await keepMixer(score);
  // (item L10r3: the copy of its changes is written before the engine lets it go)
  await autosaveScore(score);
  score.selection = (await engine.request('selectionSave', {}).catch(() => '')) || undefined;
  score.noteInput = (await engine.request('noteInputState', {}).catch(() => '')) || undefined;
}

/** The mixer of the score the engine has open, kept when it changed: for when the engine lets that score go and opens
 *  it again (item L7e). */
async function keepMixer(score: OpenScore): Promise<void> {
  if (!score.mixerChanged) return;
  score.mixer = (await engine.request('mixerSettings', {})) || undefined;
  score.partsMixer = await engine.request('partsMixer', {});
}

/** Item L10c3: the editing of the text edited ended (action://notation/cancel, as Esc: TextBase::endEdit joins its
 *  changes into one), once for the switches asked for meanwhile. The desktop keeps each tab's editing in its own
 *  NotationInteraction; here the engine holds one notation at a time, and an editing left behind was lost. */
let textEnding: Promise<unknown> | null = null;
function endTextEditing(): Promise<unknown> {
  textEnding ??= noteAction('action://notation/cancel').finally(() => (textEnding = null));
  return textEnding;
}

/** Each switch waits for the one before; only the last one asked for is shown. */
let switching: Promise<void> = Promise.resolve();
let wanted: OpenScore | null = null;
function activate(score: OpenScore, textEnded = false): Promise<void> {
  // Item L10c3: the text edited ends before another tab is shown, its changes joined into one (as Esc does)
  if (!textEnded && current && current !== score && selectionShown?.text) {
    wanted = score;
    return endTextEditing().then(() => (wanted === score ? activate(score, true) : undefined));
  }
  wanted = score;
  const run = switching.then(async () => {
    if (wanted !== score || !scores.includes(score)) return;
    if (current && current !== score) current.scroll = [desk.scrollLeft, desk.scrollTop];
    await engineSettled();
    if (inEngineScore() !== score) {
      desk.dataset.state = 'opening';
      await openInEngine(score);
    }
    // (item L5r2: the real time's clocks are the score's, as each score has its NotationMidiInput)
    if (current !== score) midiNoteInput.reset();
    current = score;
    score.used = ++shownCount;
    showOriginal();
    showReview();
    if (!score.zoom) {
      // The score area shown first, so the default zoom fits the view as it will be
      app.dataset.area = 'score';
      score.zoom = firstZoom(paperOf(score));
      score.zoomType = appPrefs.zoomType;
      // Item L23n: next to its original, the page whole in its width at first
      const width = originalPane && score.original?.open ? zoomOf(1, paperOf(score)) : Infinity;
      if (width < score.zoom) {
        score.zoom = width;
        score.zoomType = 1;
      }
    }
    view.show(score.sizes, score.zoom);
    refreshSelection();
    desk.dataset.pages = String(score.sizes.length);
    desk.dataset.state = 'opening';
    desk.scrollLeft = score.scroll[0];
    desk.scrollTop = score.scroll[1];
    showTitle(score);
    renderTabs();
    showZoom();
    showPage();
    setArea('score');
    // The transport shows this score's tempo and position (the engine holds one score at a time).
    void engine.request('playState', {}).then(showPlay, () => {});
    refreshPanels();
  });
  // A switch that failed does not stop the next ones (nor File > Parts' actions, which wait in the same line)
  switching = run.catch(() => {});
  return run.catch((error: unknown) => {
    // A switch that waited behind an opening the user cancelled (item L4q): the tab shown opens again by itself.
    if (engineCancelled(error)) return;
    tell(t('openFailed', score.name, error instanceof Error ? error.message : String(error)));
  });
}

/** The browser tab's title, as the desktop's window title: the part shown, the score, and "*" when it is not saved
 *  (MainWindowTitleProvider::fileModified). */
function showWindowTitle(score: OpenScore): void {
  const part = partShown(score);
  const mark = score.needSave ? '*' : '';
  document.title = part ? `${mark}${part} – ${score.shown} – Melodraft` : `${mark}${score.shown} – Melodraft`;
}

/** The status bar as it was before the sound got ready: the score's line, or the selection's (item L5j2). */
function showTitleAgain(score: OpenScore): void {
  showTitle(score);
  if (selectionInfo) setStatus(selectionInfo);
}

function showTitle(score: OpenScore): void {
  const part = partShown(score);
  showWindowTitle(score);
  if (score === current) showReview();
  $('#score-title').textContent = part ? t('partOf', part, score.shown) : `${t('score')}: ${score.shown}`;
  const name = part ? `${score.name} – ${part}` : score.name;
  setStatus(score.sizes.length === 1 ? `${name}: ${t('pageCount1')}` : `${name}: ${t('pagesCount', score.sizes.length)}`);
}

// --- Parts (item L7): File > Parts opens them, each open one has a tab after its score's, as the desktop's tabs
// above the score (NotationSwitchListModel). The engine holds one notation shown at a time.

/** The name of the part shown, or '' for the score itself. */
const partShown = (score: OpenScore) => (score.parts.view >= 0 ? (score.parts.excerpts[score.parts.view]?.name ?? '') : '');

/** Shows what the engine now shows of `score` (after its view changed): its pages, at the zoom and scroll that
 *  notation had (the desktop keeps each notation's own view). */
function applyShown(score: OpenScore, result: ShownNotation, before: string, wasShown: boolean): void {
  score.views.set(before, { zoom: score.zoom, zoomType: score.zoomType, scroll: wasShown ? [desk.scrollLeft, desk.scrollTop] : score.scroll });
  score.parts = result.parts;
  score.sizes = result.pageSizes;
  const kept = score.views.get(partShown(score));
  score.zoom = kept?.zoom ?? firstZoom(paperOf(score));
  score.zoomType = kept?.zoomType ?? appPrefs.zoomType;
  score.scroll = kept?.scroll ?? [0, 0];
  if (score !== current) return;
  view.show(score.sizes, score.zoom);
  refreshSelection(wasShown && partShown(score) === before);
  desk.dataset.pages = String(score.sizes.length);
  desk.dataset.state = 'opening';
  desk.scrollLeft = score.scroll[0];
  desk.scrollTop = score.scroll[1];
  showTitle(score);
  renderTabs();
  showZoom();
  showPage();
  // The cursor and the loop markers are on this notation's pages, the mixer shows its mute and solo, and the Layout
  // panel its instruments.
  void engine.request('playState', {}).then(showPlay, () => {});
  refreshPanels();
}

/** Changes what the engine shows of `score` (it becomes the tab shown first), in turn with the tab switches. `op`
 *  is kept to be done again when the engine opens the score again; `outsideStack` says whether the change marks the
 *  score not saved outside the undo stack (a part opened or closed: Notation::openChanged), while a change of the
 *  stack marks it as the desktop does (NotationProject::listenIfNeedSaveChanges). Gives the engine's answer, or null
 *  when it failed (and says so). */
function changeParts<R extends ShownNotation>(
  score: OpenScore,
  change: () => Promise<R>,
  op?: PartOp,
  outsideStack?: (result: R) => boolean,
): Promise<R | null> {
  wanted = score;
  let out: R | null = null;
  const run = switching.then(async () => {
    if (!scores.includes(score)) return;
    const wasShown = current === score && app.dataset.area === 'score';
    await engineSettled();
    const wasInEngine = inEngineScore() === score;
    if (current !== score || !wasInEngine) {
      if (current && current !== score) current.scroll = [desk.scrollLeft, desk.scrollTop];
      if (!wasInEngine) await openInEngine(score);
      if (current !== score) midiNoteInput.reset();
      current = score;
      score.used = ++shownCount;
    }
    let before = partShown(score);
    const stackBefore = score.parts.index;
    const result = await change();
    out = result;
    if (op) score.partOps.push(op);
    score.followed?.step(op ?? null, result.parts.index);
    void followScore(score);
    // A part renamed while shown keeps its zoom and scroll, kept by its name (also by an undo or a redo of the name)
    const renamed = op?.[0] === 'rename' || ((op?.[0] === 'undo' || op?.[0] === 'redo' || op?.[0] === 'undoTo') && result.parts.excerpts.length === score.parts.excerpts.length);
    if (renamed && result.parts.view === score.parts.view && before) before = partShown({ ...score, parts: result.parts });
    if (outsideStack?.(result)) {
      score.needSave = true;
      score.changedOutsideStack = true;
    }
    if (result.parts.index !== stackBefore) score.needSave = !result.parts.clean || !!score.changedOutsideStack;
    // File > Parts' actions on parts not shown (and opening the dialog) leave the pages on screen as they are: only
    // the tabs and the title change. Reset and Rename of the part shown draw it again.
    const shownRow = (row: number) => score.parts.view >= 0 && score.parts.dialog[row]?.excerpt === score.parts.view;
    const keepPages =
      wasShown &&
      wasInEngine &&
      !!op &&
      ['load', 'create', 'duplicate', 'rename', 'remove'].includes(op[0]) &&
      partShown({ ...score, parts: result.parts }) === before &&
      !(op[0] === 'rename' && shownRow(op[1]));
    if (keepPages) {
      score.parts = result.parts;
      showTitle(score);
      renderTabs();
      return;
    }
    // Item L9b: Edit > Undo and Redo in the notation shown, which stays shown with its pages as many and as large:
    // only the pages the engine's layouts laid out are drawn again, and what applyShown asks for again is asked for
    // (item L10m5: or as many, with sizes of their own: the one page of a continuous view)
    if (wasShown && wasInEngine && result.pages && partShown({ ...score, parts: result.parts }) === before && (samePages(score, result) || resizedPages(score, result))) {
      score.parts = result.parts;
      takeSizes(score, result);
      view.reload(result.pages);
      refreshSelection(true);
      showTitle(score);
      renderTabs();
      void engine.request('playState', {}).then(showPlay, () => {});
      refreshPanels();
      return;
    }
    applyShown(score, result, before, wasShown);
    setArea('score');
  });
  // A change that failed does not stop the next ones
  switching = run.catch(() => {});
  return run.then(
    () => out,
    (error: unknown) => {
      tell(t('openFailed', score.name, error instanceof Error ? error.message : String(error)));
      return null;
    },
  );
}

/** One of File > Parts' actions (item L7a), or Edit > Undo or Redo (item L7c), done by the engine. */
const partsAction = (score: OpenScore, op: PartOp, outsideStack?: (result: ShownNotation & { value: number }) => boolean) =>
  changeParts(score, () => engine.request('parts', { op }), op, outsideStack);

/** The Layout panel's eye (item L5l): the instrument `part` (its index in the score) shown or hidden in the notation
 *  shown, an undoable change; with Preferences > Audio & MIDI's option its tracks are muted or unmuted too
 *  (PlaybackController::onPartChanged), which marks the score not saved outside the undo stack, as the mixer does. */
async function setPartVisible(part: number, visible: boolean): Promise<void> {
  await layoutAction(['visible', part, visible]);
}

/** The Layout panel's other changes (item L5l2): a staff's eye (StaffTreeItem; shown while its instrument is hidden,
 *  the instrument is shown too, with the same mute as its own eye) and "Add staff" under an instrument. */
async function layoutAction(op: PartOp): Promise<void> {
  const score = current;
  if (!score) return;
  await changeParts(score, () => engine.request('parts', { op, mute: appPrefs.muteHiddenInstruments }), op, (result) => {
    if (result.muted) score.mixerChanged = true;
    return !!result.muted;
  });
}

/** Item L3f2: the notation shown was changed (by the Braille panel's keys): `op` is kept to be done again when the
 *  engine opens the score again, the score is marked not saved as a change of the undo stack marks it, and its pages
 *  are drawn again (where they are, when they are as many and as large as before). Item L9b: only the pages the
 *  engine's layouts laid out (`result.pages`); and with no `op`, keys that did not change the score but whose layouts
 *  laid pages out. */
function notationEdited(score: OpenScore, op: PartOp | null, result: ShownNotation): void {
  score.rev = (score.rev ?? 0) + 1;
  if (op) score.partOps.push(op);
  score.followed?.step(op, result.parts.index);
  void followScore(score);
  if (result.parts.index !== score.parts.index) score.needSave = !result.parts.clean || !!score.changedOutsideStack;
  if (!(samePages(score, result) || resizedPages(score, result)) || score !== current) {
    applyShown(score, result, partShown(score), score === current && app.dataset.area === 'score');
    return;
  }
  score.parts = result.parts;
  takeSizes(score, result);
  view.reload(result.pages);
  showTitle(score);
  renderTabs();
}

/** Whether the notation shown has as many pages as `score` shows, each as large. */
function samePages(score: OpenScore, result: ShownNotation): boolean {
  return (
    result.pageSizes.length === score.sizes.length &&
    result.pageSizes.every((size, i) => size.width === score.sizes[i].width && size.height === score.sizes[i].height)
  );
}

/** Item L10m5: the engine listed the pages laid out (the same notation) with sizes of their own: the one page of a
 *  continuous view takes the size of its music after an edit, and is drawn again where it is. */
function resizedPages(score: OpenScore, result: ShownNotation): boolean {
  return !!result.pages && result.pageSizes.length === score.sizes.length;
}

/** Item L10m5: the pages' sizes the engine gave, when they are new. */
function takeSizes(score: OpenScore, result: ShownNotation): void {
  if (samePages(score, result)) return;
  score.sizes = result.pageSizes;
  view.resize(score.sizes);
}

/** Edit > Undo and Redo (NotationActionController::undo, redo), of the score shown. */
function undoRedo(redo: boolean): void {
  const score = current;
  // (ink not converted: its last stroke first)
  if (!redo && ink?.pending) return void ink.undo();
  if (!score || !(redo ? score.parts.redo : score.parts.undo)) return;
  // Item L9c: in turn with the note input's actions and the selection's requests (the keys' order), by the engine's
  // leve_undo, the function leve_action's Undo and Redo call (item L9a); the selection after it is asked for again
  const run = selectionQueue.then(() =>
    partsAction(score, [redo ? 'redo' : 'undo']).then((result) => {
      if (result) tell(undoTitle(redo, redo ? result.parts.undo : result.parts.redo, true));
    }),
  );
  selectionQueue = run.catch(() => {});
}

/** Edit > Undo's and Redo's titles: "Undo ‘Rename part’", or "Undo" with nothing to undo (AppMenuModel::
 *  updateUndoRedoItems). With `done`, what the screen reader hears after it: the change undone (or redone). */
function undoTitle(redo: boolean, name: string | null | undefined, done = false): string {
  const code = redo ? 'action://notation/redo' : 'action://notation/undo';
  if (!name) return action(code).title;
  const translated = undoName(name);
  if (done) return t(redo ? 'redone' : 'undone', translated);
  const which = redo ? 'redo' : 'undo';
  return pick(UNDO_TITLES[which], (l) => l.undo[which]).replace('%1', translated);
}

/** The name of a change of the undo stack (the engine's, in English), as the app's language says it: in Edit > Undo's
 *  title and the History panel's rows (item L10i3: UndoHistoryModel, lastActionNameAtIdx().qTranslated()). */
function undoName(name: string): string {
  // The pen's own names (leve/src/ink/inkWrite.ts), which the desktop does not have
  if (name === 'Draw with the pen') return t('undoPenDraw');
  if (name === 'Move note') return t('undoPenMove');
  // A name with a number put in ("Hide voice 2", item L5l4) is translated as its message ("Hide voice %1")
  // Item L10g: "Apply palette element: %1" puts in the element's type ("Clef(s)", its form for one: "Clef"); item L10g4:
  // and "Drop element: %1"
  const PALETTE = ['Apply palette element: ', 'Drop element: '].find((prefix) => name.startsWith(prefix));
  const type = PALETTE ? name.slice(PALETTE.length) : null;
  if (PALETTE && type !== null) {
    const types = UNDO_TITLES.types[type];
    const typeName = types ? pick(types, (l) => l.undo.types?.[type]) : type;
    return pick(UNDO_TITLES.names[`${PALETTE}%1`], (l) => l.undo.names[`${PALETTE}%1`]).replace('%1', typeName);
  }
  // Item L10i11: the staff visibility popup's put in a part's or a staff's name, as the popup shows it
  const NAMED = ['Change part visibility: ', 'Change staff visibility: '].find((prefix) => name.startsWith(prefix));
  if (NAMED) {
    return pick(UNDO_TITLES.names[`${NAMED}%1`], (l) => l.undo.names[`${NAMED}%1`]).replace('%1', name.slice(NAMED.length));
  }
  // Item L10h4: "Edit %1" and "Reset %1" put in a property's name (AbstractInspectorModel::setPropertyValue)
  const property = UNDO_TITLES.names[name] ? null : /^(Edit|Reset) (.+)$/.exec(name);
  if (property && (propertyNames?.[property[2]] || /^Edit /.test(name))) {
    const of = `${property[1]} %1`;
    return pick(UNDO_TITLES.names[of], (l) => l.undo.names[of]).replace('%1', propertyNames?.[property[2]]?.[lang] ?? property[2]);
  }
  const number = /\d+$/.exec(name)?.[0];
  const generic = !UNDO_TITLES.names[name] && number ? name.slice(0, -number.length) + '%1' : name;
  const known = UNDO_TITLES.names[generic];
  // Item L10b: a name with a count ("Add 3 measure(s)", the engine's "Add %Ln measure(s)") by its plural forms
  const count = known ? undefined : /\d+/.exec(name)?.[0];
  const counted = count === undefined ? undefined : name.replace(count, '%Ln');
  return known
    ? pick(known, (l) => l.undo.names[generic]).replace('%1', number ?? '')
    : counted && UNDO_TITLES.counted[counted]
      ? pickCounted(UNDO_TITLES.counted[counted], (l) => l.undo.counted?.[counted], Number(count))
      : name;
}

/** Item L10i3: a row of the History panel chosen (UndoHistoryModel::undoRedoToIndex): the score shown undone or
 *  redone until its undo stack is at `index`, in turn with the keys' actions as Undo and Redo are; the text edited
 *  ends first (NotationInteraction::undoRedoToIndex: endEditElement). */
function undoTo(index: number, textEnded = false): void {
  const score = current;
  if (!score) return;
  if (!textEnded && selectionShown?.text) {
    void endTextEditing().then(() => undoTo(index, true));
    return;
  }
  const run = selectionQueue.then(() => partsAction(score, ['undoTo', index]).then(() => {}));
  selectionQueue = run.catch(() => {});
}

/** A tab of the score or of one of its parts (-1 for the score) chosen. */
function showNotation(score: OpenScore, excerpt: number, textEnded = false): Promise<void> {
  if (score === current && score.parts.view === excerpt) return Promise.resolve();
  // (item L10c3: the text edited in the notation shown ends first)
  if (!textEnded && score === current && selectionShown?.text) return endTextEditing().then(() => showNotation(score, excerpt, true));
  if (score !== current && score.parts.view === excerpt) return activate(score);
  return changeParts(score, () => engine.request('view', { excerpt })).then(() => {});
}

/** A part's tab closed: the part is no longer open, which the desktop saves (and so marks the score not saved). */
function closePart(score: OpenScore, excerpt: number, textEnded = false): Promise<void> {
  // (item L10c3: the text edited in the part shown ends first)
  if (!textEnded && score === current && score.parts.view === excerpt && selectionShown?.text) {
    return endTextEditing().then(() => closePart(score, excerpt, true));
  }
  return changeParts(score, () => engine.request('partClose', { excerpt }), ['close', excerpt], () => true).then(() => {
    $<HTMLElement>('[role="tab"][aria-selected="true"]')?.focus();
  });
}

/** File > Parts (PartsDialog, PartListModel): its rows sorted anew, then its actions, each done at once on the score
 *  as in the desktop (item L7a); Open selected and Open all open the rows chosen, each in a tab. */
async function openPartsDialog(opener: HTMLElement | null): Promise<void> {
  const score = current;
  if (!score) return;
  const [{ showPartsDialog }, loaded] = await Promise.all([import('./partsDialog'), partsAction(score, ['load'])]);
  if (!loaded) return;
  showPartsDialog(loaded.parts, opener, {
    baseName: t('partBaseName'),
    copyWord: t('partCopyWord'),
    // A part made, duplicated, renamed in the score (not one not made yet: it only keeps the name), reset or deleted
    // changes the undo stack, which marks the score not saved
    act: (op) => partsAction(score, op),
    open: (rows) => {
      // Opening a part not open yet changes the score (Notation::openChanged)
      const before = score.parts;
      const opens = rows.some((row) => {
        const excerpt = before.dialog[row]?.excerpt ?? -1;
        return excerpt < 0 || !before.excerpts[excerpt]?.open;
      });
      void partsAction(score, ['openRows', rows], () => opens).then(() => {
        $<HTMLElement>('[role="tab"][aria-selected="true"]')?.focus();
      });
    },
  });
}

// --- Saving and exporting (saving.ts)

/** Writes the score of the tab shown, which is the one the engine has open (it holds one score at a time), or the
 *  notation of File > Export `target` names (item L7b). */
async function writeScore(format: WriteFormat, name: string, options?: number[], target?: import('./saving').ExportTarget): Promise<WrittenFile[]> {
  const score = await currentInEngine();
  const { notation, notations, title, scoreName } = target ?? {};
  const thumbnail = format === 'mscz' || format === 'mscx' ? await scoreThumbnail(score) : undefined;
  return (await engine.request('write', { format, name, options, notation, notations, title, scoreName, thumbnail })).files;
}

/** Item L10u2: the thumbnail of a save (MscSaver's, Score::createThumbnail): page 1 of the score itself, printed, in
 *  the page view (a continuous view is laid out in it for the drawing, as File > Export does, and back), as png.ts
 *  draws it. Undefined when it could not be drawn: the file then gets the opened file's, as before. */
async function scoreThumbnail(score: OpenScore): Promise<Uint8Array | undefined> {
  try {
    const [count] = (await engine.request('exportBegin', { notations: [-1] })).pageCounts;
    try {
      if (!count) return undefined;
      const [{ writeThumbnail }, page] = await Promise.all([import('./png'), loadPage(0, -1, qimageDpi(1200))]);
      return await writeThumbnail(page);
    } finally {
      const shown = await engine.request('exportEnd', {});
      if (shown && score === current && scores.includes(score)) notationEdited(score, null, shown);
    }
  } catch (error) {
    console.warn('the thumbnail was not drawn', error);
    return undefined;
  }
}

/** File > Export > PNG (item L6b): each page of the notation written (-1 the score itself; item L7b), drawn by the
 *  page's own code, with the screen's fonts (png.ts). `options`: resolution in dpi, transparent background, grayscale. */
async function writePngs(name: string, options: number[], notation: number, pages: number): Promise<WrittenFile[]> {
  await currentInEngine();
  const { writePng } = await import('./png');
  const files: WrittenFile[] = [];
  for (let index = 0; index < pages; index += 1) {
    // (the page for the PNG's QImage, of the chosen resolution: item L4t6)
    const bytes = await writePng(await loadPage(index, notation, qimageDpi(options[0])), { dpi: options[0], transparent: options[1] === 1, grayscale: options[2] === 1 });
    files.push({ path: `${name}-${index + 1}.png`, bytes });
  }
  return files;
}

/** Waits until the engine has the score of the tab shown open (it holds one score at a time). */
async function currentInEngine(): Promise<OpenScore> {
  await switching;
  const score = current;
  if (!score) throw new Error(t('noScoreOpen'));
  // (openInEngine looks again once nothing else changes the engine's score: item L5u2)
  await openInEngine(score);
  return score;
}

// --- Playing (audio.ts). Nothing of the sound is downloaded before the first Play: then the audio engine and the
// sound font come, and stay for the next scores.

const playButton = $<HTMLButtonElement>('#play');
const speedNum = $<HTMLInputElement>('#speed-num');
const speedRange = $<HTMLInputElement>('#speed-range');
let audio: import('./audio').AudioOutput | null = null;
let audioStarting = false;
/** The sound getting ready (startAudio), for the audio export to wait on as well. */
let audioStart: Promise<boolean> | null = null;
/** Also told what startAudio shows in the status bar (the audio export's progress shows it). */
let audioStatus: ((text: string) => void) | null = null;
/** What the engine said last about playing. */
let lastPlay: PlayState = { started: false, loaded: false, status: 'stopped' };
/** The audio output's block (Preferences > Audio & MIDI shows it), kept once the audio engine is let go. */
let audioBlock: number | null = null;

// Preferences > Audio & MIDI > Audio device (item L3k, audioOutputs.ts): the output the sound goes to, null for the
// system's default. Each new audio context is made to play to it (the first Play, and each one after the audio engine
// was let go); chosen while the sound plays, it goes there at once.
const audioOutputs = new AudioOutputs(navigator);
let outputDevice: OutputDevice | null = canChooseOutput() ? keptOutput() : null;
/** The audio context being made by doStartAudio, before `audio` has it. */
let startingContext: AudioContext | null = null;

/** Plays every audio context there is now to `device`. */
function playTo(device: OutputDevice | null): Promise<unknown> {
  const sink = sinkOf(device);
  return Promise.all([audio?.setSink(sink), startingContext && setContextSink(startingContext, sink)]);
}

/** The output chosen could not be opened, or is gone: back to the system's default, which is kept, as the desktop's
 *  AudioDriverController does (handleOutputDeviceChange). */
function outputGone(): void {
  outputDevice = null;
  keepOutput(null);
  void playTo(null).catch(() => {});
  audioOutputs.notify();
}

// An output unplugged: the browser's list, once it names the outputs, no longer has it. The list is followed from the
// start when an output was kept, and otherwise from when Preferences > Audio & MIDI is first opened.
audioOutputs.onChange(() => {
  if (outputDevice && audioOutputs.list().length && !audioOutputs.has(outputDevice.id)) outputGone();
});
if (outputDevice) void audioOutputs.watch();

// Preferences > Audio & MIDI > MIDI input and MIDI output (item L5r, midiDevices.ts): the browser's MIDI devices,
// connected as the desktop's MidiInputOutputController connects them. A keyboard's keys write notes in the note input
// and are heard (item L5r2, midiInput.ts: NotationMidiInput), and what the audio engine plays also goes to the MIDI
// output chosen.
/** The devices chosen in Preferences while it is open, before OK keeps them (the desktop's settings transaction:
 *  connected at once, put back by Cancel). */
let midiChosen: { input?: string; output?: string } = {};
/** Item L5r3: Preferences > MIDI mappings (midiRemote.ts), asked first for each message while "Enable MIDI input" is
 *  on (MidiInputOutputController); a mapped key or control runs its action as the dispatcher does (on when its
 *  command is), and goes no further. Another window of the app that keeps new mappings is followed. */
const midiRemote = new MidiRemote();
window.addEventListener('storage', (event) => {
  if (event.key === MIDI_MAPPINGS_STORE || event.key === null) midiRemote.read();
});
function runRemoteAction(code: string): void {
  const command = COMMANDS[code];
  if (command && command.enabled?.() !== false) command.run();
}
/** Item L5r4: MidiRemote::processMMC's dispatch: "play" (which toggles, as the Play button), "pause"
 *  (PlaybackController::pause: only while playing; stopped or paused it stays), "stop", and "rewind" to the Locate's time
 *  (PlaybackController::rewind with its argument: clamped to the playback's start and end). */
function runMmc(action: MmcAction): void {
  if (action.code === 'pause') {
    if (current && lastPlay.status === 'running') runRemoteAction('play');
  } else if (action.code === 'rewind') {
    if (current && (audio || lastPlay.secs)) void sendPlay('rewind', action.secs);
  } else {
    runRemoteAction(action.code);
  }
}
const midi = new MidiDevices(navigator, {
  preferred: () => ({ input: midiChosen.input ?? appPrefs.midiInputDevice, output: midiChosen.output ?? appPrefs.midiOutputDevice }),
  onInput: (messages) => void midiNoteInput.keys(messages),
  remote: (packed) => appPrefs.midiInputEnabled && midiRemote.process(packed, appPrefs.advanceOnRelease, runRemoteAction),
  sysex: (bytes) => appPrefs.midiInputEnabled && midiRemote.processSysex(bytes, runMmc),
  onOutputOpen: (open) => audio?.setMidiOutputOpen(open),
  log: LOG ? (text) => console.log(text) : undefined,
});
void midi.start();
/** The keys go to the engine one batch after the other. */
let midiSending: Promise<void> = Promise.resolve();

/** A keyboard's keys heard, one batch (leve_play_midi_input; item L5r2: `flags`, midiInput.ts's MIDI_PLAY_*). With no
 *  audio engine, a key pressed starts it, as Play does (the browser lets the sound start once the page was clicked or
 *  typed in); the keys before it is ready are not heard. Each batch starts again the wait before the audio engine goes
 *  (item L5v). */
function midiSound(messages: number[], flags: number): void {
  if (!current) return;
  if (!audio) {
    const keyDown = messages.some((m) => (m & 0xf0) === 0x90 && (m >>> 16) & 0x7f);
    const activated = (navigator as { userActivation?: { hasBeenActive: boolean } }).userActivation?.hasBeenActive ?? true;
    if (keyDown && activated && !audioStarting) void holdingAudio(() => startAudio());
    return;
  }
  midiSending = midiSending.then(async () => {
    const output = audio;
    if (!output || !current) return;
    try {
      await currentInEngine();
      // The score's sounds first, before the audio engine has its tracks (as any playback command)
      if (!lastPlay.loaded) await output.ensureSounds();
      const state = await engine.request('midiInput', { messages, flags });
      if (state.loaded !== lastPlay.loaded || state.status !== lastPlay.status) showPlay(state);
    } catch {
      // a key not heard
    }
    watchAudioIdle();
  });
}

// Letting the audio engine go (item L5v). WebAssembly memory never shrinks: the audio engine's (75 to 91 MB with
// triumph), with its code and the sound font's buffer, goes back to the browser only with the AudioContext that holds
// them. So once nothing has played for a while, the audio engine goes; the engine keeps the score's mixer, speed, loop
// and settings, and where the playback stood, and the next Play links a new one as the first Play does, with the
// sound font kept in the browser: 0.5 to 0.9 s from the click to the sound with triumph (0.4 of it opening the audio
// output, when it was closed long enough), against 1.3 s the first time and 0.01 s with the audio engine there.
/** How long the audio engine stays once nothing plays: a minute with the page on screen, ten seconds hidden. */
const AUDIO_IDLE_MS = 60_000;
const AUDIO_IDLE_HIDDEN_MS = 10_000;
let audioIdleTimer = 0;
/** What needs the audio engine to stay meanwhile: a Play or another playback command on its way, an audio export. */
let audioHolds = 0;
/** The audio engine being let go: a new one waits for that. */
let audioReleasing: Promise<void> | null = null;

function audioIdle(): boolean {
  return !!audio && !audioHolds && !audioStarting && lastPlay.status !== 'running';
}

/** Starts again the wait before the audio engine goes (none while it is needed). */
function watchAudioIdle(): void {
  clearTimeout(audioIdleTimer);
  audioIdleTimer = 0;
  if (!audioIdle()) return;
  // (tests/e2e/leve.spec.ts sets a shorter wait)
  const wait = (window as unknown as { leveAudioIdleMs?: number }).leveAudioIdleMs ?? (document.visibilityState === 'hidden' ? AUDIO_IDLE_HIDDEN_MS : AUDIO_IDLE_MS);
  audioIdleTimer = window.setTimeout(() => void releaseAudio(), wait);
}

/** Lets the audio engine go now, if nothing needs it (`closing`: no score is open, so nothing plays). */
async function releaseAudio(closing = false): Promise<boolean> {
  clearTimeout(audioIdleTimer);
  audioIdleTimer = 0;
  const output = audio;
  if (!output || audioHolds || audioStarting || (!closing && lastPlay.status === 'running')) return false;
  audio = null;
  audioReleasing = engine
    .request('playRelease', {})
    .then(
      () => {},
      () => {},
    )
    .finally(() => {
      output.close();
      audioReleasing = null;
    });
  await audioReleasing;
  return true;
}

/** Runs `use` with the audio engine kept (none is let go meanwhile), then starts the wait again. */
async function holdingAudio<T>(use: () => Promise<T>): Promise<T> {
  audioHolds += 1;
  clearTimeout(audioIdleTimer);
  audioIdleTimer = 0;
  try {
    return await use();
  } finally {
    audioHolds -= 1;
    watchAudioIdle();
  }
}

/** 83.26 seconds is "01:23.2", as MuseScore's playback toolbar shows the time. */
function formatTime(secs: number): string {
  const tenths = Math.floor(Math.max(0, secs) * 10);
  const two = (n: number) => String(n).padStart(2, '0');
  const hours = Math.floor(tenths / 36000);
  const rest = `${two(Math.floor(tenths / 600) % 60)}:${two(Math.floor(tenths / 10) % 60)}.${tenths % 10}`;
  return hours ? `${hours}:${rest}` : rest;
}

function showPlay(state: PlayState): void {
  // The metronome's channel in the mixer shows whether it sounds.
  if (panel === 'mixer' && (state.metronome !== lastPlay.metronome || state.countIn !== lastPlay.countIn)) void mixer?.refresh();
  if (measure && state.status !== lastPlay.status) measure.doing(state.status === 'running' ? 'Tocar' : state.status === 'paused' ? 'Pausar' : 'Parar');
  lastPlay = state;
  if (state.waiting === undefined) soundsWaited = -1;
  else if (state.waiting !== soundsWaited) void bringSounds(state.waiting);
  if (state.waiting === undefined && !state.joining) for (const go of soundsThere.splice(0)) go();
  const running = state.status === 'running';
  // The wait before the audio engine goes starts when it stops playing (item L5v).
  if (running) {
    clearTimeout(audioIdleTimer);
    audioIdleTimer = 0;
  } else if (!audioIdleTimer) {
    watchAudioIdle();
  }
  // Item L5u: while playing this comes up to 60 times a second, and the position is all that changes most times: the
  // rest is written only when it changes (each write lays the status bar out again, which a phone feels).
  const { title, shortcut } = action('play');
  const shown = `${running}|${state.loop}|${state.metronome}|${state.allowed}|${title}|${shortcut}`;
  // (the view's loop markers: a score opened again in the view has none until told)
  view.setLoop(state.loopIn ?? null, state.loopOut ?? null);
  if (shown !== playShown) {
    playShown = shown;
    $('#loop').setAttribute('aria-pressed', String(!!state.loop));
    $('#metronome').setAttribute('aria-pressed', String(!!state.metronome));
    playButton.querySelector('use')!.setAttribute('href', running ? '#i-pause' : '#i-play');
    const label = running ? t('pause') : title;
    playButton.setAttribute('aria-label', label);
    playButton.title = shortcut ? `${label} (${shortcut})` : label;
    // PlaybackController::isPlayAllowed: off while every instrument of the notation shown is hidden (item L5l)
    const allowed = state.allowed !== false;
    playButton.setAttribute('aria-disabled', String(!allowed));
    if (!allowed) playButton.title = t('playNoVisible');
  }
  if (document.body.dataset.play !== state.status) document.body.dataset.play = state.status;
  setText($('#play-time'), formatTime(state.secs ?? 0));
  setText($('#play-pos'), `${state.measure ?? 1}.${state.beat ?? 1}`);
  setText($('#play-bpm'), `= ${state.bpm ?? '–'}`);
  const percent = Math.round((state.multiplier ?? 1) * 100);
  const pct = $('#play-pct');
  setText(pct, `${percent}%`);
  pct.hidden = percent === 100;
  if (document.activeElement !== speedNum && speedNum.value !== String(percent)) speedNum.value = String(percent);
  if (speedRange.value !== String(percent)) speedRange.value = String(percent);
  $<HTMLButtonElement>('#speed-reset').disabled = percent === 100;
  view.setCursor(running ? (state.cursor ?? null) : null);
  if (running && state.cursor) measure?.cursorMoved();
}

/** Item L55: the number of what the engine last said waits for its sounds (an instrument replaced, the first chord symbol),
 *  and who waits for the audio engine to have it. */
let soundsWaited = -1;
const soundsThere: (() => void)[] = [];
/** The sounds of what waits go to the audio engine, and then the engine gives it the tracks. Without them (no network) it
 *  gives them the same, as each playback command does. */
async function bringSounds(serial: number): Promise<void> {
  soundsWaited = serial;
  await holdingAudio(async () => {
    try {
      await audio?.ensureSounds();
    } catch (error) {
      tell(t('playFailed', error instanceof Error ? error.message : String(error)));
    }
    showPlay(await engine.request('playCommand', { command: 'sounds-ready', value: serial }));
  }).catch(() => {});
}

/** What showPlay last wrote of the play button and the loop (item L5u: written again only when it changes). */
let playShown = '';
/** Writes a text only when it changes (item L5u). */
function setText(element: HTMLElement, text: string): void {
  if (element.textContent !== text) element.textContent = text;
}

async function sendPlay(command: PlayCommand, value?: number): Promise<void> {
  try {
    await holdingAudio(async () => {
      await currentInEngine();
      // Any command can add the score's tracks to the audio engine: their sounds come first.
      if (audio) await audio.ensureSounds();
      showPlay(await engine.request('playCommand', { command, value }));
    });
  } catch (error) {
    tell(t('playFailed', error instanceof Error ? error.message : String(error)));
  }
}

/** The first Play: the audio context is made here, inside the click or key press (browsers let sound start only
 *  then), and the rest (audio.ts, the audio engine, the sound font) is downloaded after. */
function startAudio(): Promise<boolean> {
  audioStart ??= doStartAudio().finally(() => {
    audioStart = null;
  });
  return audioStart;
}

async function doStartAudio(): Promise<boolean> {
  const Context = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Context || typeof AudioWorkletNode === 'undefined') {
    tell(t('audioUnsupported'));
    return false;
  }
  const context = new Context();
  void context.resume();
  // To the output chosen (item L3k); one the browser can't open any more sends the sound to the default.
  startingContext = context;
  if (outputDevice) {
    const device = outputDevice;
    setContextSink(context, sinkOf(device)).catch(() => {
      if (outputDevice === device) outputGone();
    });
  }
  audioStarting = true;
  playButton.setAttribute('aria-busy', 'true');
  setStatus(t('audioPreparing'));
  const before = current;
  try {
    // An audio engine being let go goes first (item L5v).
    if (audioReleasing) await audioReleasing;
    // The sounds downloaded first are the open score's.
    const [{ AudioOutput, measureBlocks }, { audio: files }] = await Promise.all([import('./audio'), ready, currentInEngine()]);
    // (item L7i: with #medir, the worklet counts the blocks of audio that come late)
    if (location.hash === '#medir') measureBlocks((seen) => measure?.blocks(seen));
    const midiOut = { open: () => midi.outputOpen(), send: (messages: number[]) => void midi.send(messages) };
    let lastStep = '';
    const output = new AudioOutput(context, engine, new URL('.', document.baseURI).href, files, LOG, (progress) => {
      // (item L5u: #medir says what the page did before a late block of audio)
      const step = progress.step === 'soundFont' ? (progress.received === progress.total ? 'sons baixados' : 'baixando sons') : progress.step;
      if (measure && step !== lastStep) measure.doing(step === 'starting' ? 'iniciando o som' : step === 'sons baixados' || step === 'baixando sons' ? step : 'preparando o som');
      lastStep = step;
      if (progress.step === 'soundFont') {
        // Only the sounds the score uses come: a few MB, so one decimal below 10.
        const digits = progress.total < 10e6 ? 1 : 0;
        const mb = (bytes: number) => (bytes / 1e6).toLocaleString(langTag, { minimumFractionDigits: digits, maximumFractionDigits: digits });
        setStatus(t('audioDownloading', mb(progress.received), mb(progress.total)));
        audioStatus?.(t('audioDownloading', mb(progress.received), mb(progress.total)));
        // More sounds for a score opened later: the score's own line comes back once they are here.
        if (audio && progress.received === progress.total && current) showTitleAgain(current);
      } else {
        setStatus(t(progress.step === 'starting' ? 'audioStarting' : 'audioPreparing'));
        audioStatus?.(t(progress.step === 'starting' ? 'audioStarting' : 'audioPreparing'));
      }
    }, midiOut);
    await output.ready;
    audio = output;
    audioBlock = output.samplesPerChannel;
    if (current) showTitleAgain(current);
    // The press asked to play the score that was open then.
    return current === before;
  } catch (error) {
    void context.close().catch(() => {});
    const reason = (error as { reason?: string }).reason;
    const text = reason === 'notBuilt' ? t('audioNotBuilt') : t('audioFailed', error instanceof Error ? error.message : String(error));
    setStatus(text);
    tell(text);
    return false;
  } finally {
    if (startingContext === context) startingContext = null;
    audioStarting = false;
    playButton.removeAttribute('aria-busy');
  }
}

/** A Play waits for the sound: another press in the meantime is the same one. (Not audioStarting: the sound may be getting
 *  ready for a note just written, and Play then plays once it is.) */
let playWaits = false;
/** Item L22: the scores Play was pressed in (the event goes once for each) */
const playCounted = new WeakSet<OpenScore>();
async function playOnceReady(command: PlayCommand): Promise<void> {
  if (current && !playCounted.has(current)) {
    playCounted.add(current);
    appEvent('play');
  }
  await holdingAudio(async () => {
    if (!audio) {
      playWaits = true;
      try {
        if (!(await startAudio())) return;
      } finally {
        playWaits = false;
      }
    }
    audio!.resume();
    await sendPlay(command);
  });
}

/** MuseScore's play action: plays, pauses, or goes on from where it paused. */
async function togglePlay(): Promise<void> {
  if (!current || playWaits) return;
  if (ink) await settleInk();
  if (lastPlay.allowed === false && lastPlay.status !== 'running') {
    tell(t('playNoVisible'));
    return;
  }
  await playOnceReady('play');
}

/** MuseScore's "Play from selection" (Shift+Space, item L5j): from the first selected element, or the last one clicked. */
async function playFromSelection(): Promise<void> {
  if (!current || playWaits) return;
  if (ink) await settleInk();
  await playOnceReady('play-from-selection');
}

/** A playback setting or the loop, MuseScore's toggle of the same name (PlaybackController). Needs no audio: nothing
 *  is downloaded for it. The settings are kept for the next visit. */
async function toggle(command: PlayCommand): Promise<void> {
  await sendPlay(command);
  if (command === 'loop' || command === 'loop-in' || command === 'loop-out') return;
  playSettings.metronome = !!lastPlay.metronome;
  playSettings.countIn = !!lastPlay.countIn;
  playSettings.repeats = !!lastPlay.repeats;
  playSettings.chordSymbols = !!lastPlay.chordSymbols;
  savePlaySettings();
}

function savePlaySettings(): void {
  try {
    localStorage.setItem(PLAY_STORE, JSON.stringify(playSettings));
  } catch {
    // no storage here: the setting lasts until the page closes
  }
}

function togglePan(): void {
  playSettings.pan = !playSettings.pan;
  view.follow = playSettings.pan;
  savePlaySettings();
}

/** Playback settings > "Hear playback when editing" (PlaybackController::toggleHearPlaybackWhenEditing, item L5j2). */
function toggleHearWhenEditing(): void {
  playSettings.hearWhenEditing = !playSettings.hearWhenEditing;
  savePlaySettings();
}

/** Item L5r2: Playback > Enable MIDI input and MIDI input pitch: the setting changed and kept at once, as the desktop's
 *  (NotationConfiguration::setIsMidiInputEnabled and setMidiUseWrittenPitch). */
function setMidiPref(change: Partial<Pick<AppPrefs, 'midiInputEnabled' | 'midiUseWrittenPitch'>>): void {
  appPrefs = { ...appPrefs, ...change };
  saveAppPrefs(appPrefs);
}

/** Edit > Preferences (preferencesDialog.ts): OK kept the settings, or "Reset preferences" removed every setting the
 *  app keeps (SETTINGS_STORES), which is applied at once, as the desktop's settings tell the app when they change. */
const preferencesHost: PreferencesHost = {
  bufferSize: () => audio?.samplesPerChannel ?? audioBlock,
  outputs: audioOutputs,
  outputDevice: () => outputDevice,
  // CommonAudioApiConfigurationModel::deviceSelected: at once, with or without OK, and kept, as the desktop's driver
  // controller keeps it; an output that can't be opened leaves the one before.
  async selectOutputDevice(device) {
    if (device && !(canChooseOutput() && audioOutputs.has(device.id))) return false;
    try {
      await playTo(device);
    } catch {
      await playTo(outputDevice).catch(() => {});
      return false;
    }
    outputDevice = device;
    keepOutput(device);
    return true;
  },
  // Audio & MIDI > MIDI input and MIDI output (item L5r): connected at once, kept by OK, put back by Cancel, as the
  // desktop's settings transaction does (MidiInputOutputController connects a device when its setting changes)
  midi,
  // Preferences > MIDI mappings (item L5r3)
  midiRemote,
  selectMidiDevice(kind, id) {
    midiChosen[kind] = id;
    midi.choose(kind, id);
  },
  cancelled() {
    if (midiChosen.input === undefined && midiChosen.output === undefined) return;
    midiChosen = {};
    midi.connectPreferred();
  },
  // Braille > "Show braille panel" (item L3f3): the desktop's setting that View > Braille also turns on and off
  braillePanel: () => panel === 'braille',
  hearWhenEditing: () => playSettings.hearWhenEditing,
  shortcutRows,
  shortcutsApplied: applyUserShortcuts,
  previewByDuration: () => playSettings.previewByDuration,
  applied(prefs, braillePanel, hear, preview) {
    if (hear !== playSettings.hearWhenEditing || preview !== playSettings.previewByDuration) {
      playSettings.hearWhenEditing = hear;
      playSettings.previewByDuration = preview;
      savePlaySettings();
    }
    const brailleChanged = prefs.brailleTable !== appPrefs.brailleTable || prefs.brailleIntervalDirection !== appPrefs.brailleIntervalDirection;
    // (item L9r22: percussionPanelAutoShowModeChanged updates the Percussion panel)
    const autoShowChanged = prefs.percussionPanelAutoShowMode !== appPrefs.percussionPanelAutoShowMode;
    // (item L9r23: useNewPercussionPanelChanged updates both panels and the Percussion panel's action)
    const legacyChanged = prefs.useNewPercussionPanel !== appPrefs.useNewPercussionPanel;
    appPrefs = prefs;
    // (item L10r3: the timer with the new interval, or none)
    scheduleAutosave();
    if ((autoShowChanged || legacyChanged) && selectionShown) updatePercussionPanelVisibility(selectionShown, true);
    if (legacyChanged) {
      showPercussionChoice();
      updateDrumsetPanelVisibility();
    }
    midiChosen = {};
    showOrientation();
    sendLowPass();
    sendNoteInputPrefs();
    sendGrid();
    showInputRuler();
    if (brailleChanged) braille?.preferencesChanged();
    if (braillePanel !== (panel === 'braille')) setPanel(braillePanel ? 'braille' : null);
  },
  reset() {
    // Item L10r: the shortcuts the user set are gone (their store is already removed), and so is the Plugins folder of the
    // computer (its setting is, the handle too)
    applyUserShortcuts();
    void import('./computerFolder').then(async (folder) => {
      if (!(await folder.hasKeptFolder())) return;
      await folder.keepFolder(null);
      await (await import('./userPlugins')).reloadUserPlugins();
    });
    // [io] outputDevice back to the system's default (its store is already removed, SETTINGS_STORES)
    outputDevice = null;
    void playTo(null).catch(() => {});
    appPrefs = loadAppPrefs();
    scheduleAutosave();
    // (item L9k: the piano keyboard back to 88 keys)
    piano?.numberOfKeysChanged();
    // (item L9r20: the Percussion panel's Notation preview back to pad names)
    percussion?.preferencesChanged();
    // (item L9r23: the Percussion panel used again, not the legacy one)
    showPercussionChoice();
    if (selectionShown) updatePercussionPanelVisibility(selectionShown, true);
    updateDrumsetPanelVisibility();
    // (item L5r3: MidiDeviceMappingModel::reset, resetMidiMappings: no MIDI mapping, its store already removed)
    midiRemote.reset();
    // [io] inputDeviceId and outputDeviceId back to their defaults: the first input, and no output
    midiChosen = {};
    midi.connectPreferred();
    showOrientation();
    sendLowPass();
    sendNoteInputPrefs();
    sendGrid();
    showInputRuler();
    Object.assign(playSettings, PLAY_DEFAULTS);
    view.follow = playSettings.pan;
    // The note input toolbar's buttons back to the default configuration (item L9r7)
    barItems = loadBar();
    buildNoteBar();
    showNoteBar();
    resetToolbars();
    void engine.request('playCommand', { command: 'settings', value: settingsFlags() }).then((state) => current && showPlay(state), () => {});
    mixer?.resetView();
    // score/braille/*: the table and the direction back to their defaults, and the panel, off by default, closed
    braille?.preferencesChanged();
    if (panel === 'braille') setPanel(null);
  },
};

function setSpeed(percent: number): void {
  if (!Number.isFinite(percent)) return;
  void sendPlay('tempo', Math.min(300, Math.max(10, Math.round(percent))) / 100);
}
engine.onPlay = ({ state }) => showPlay(state);
// The engine broke and a clean one took its place (item L4k): the audio engine, linked to the old one, goes (the next
// Play starts a new one, with the sounds kept in the browser), and the tab shown opens again.
engine.onRestart = () => {
  // (the new engine holds no score: each tab opens again in it when it comes back)
  heldByEngine({ open: 0, kept: [], usedMB: 0 });
  measure?.restarted();
  audio?.close();
  audio = null;
  clearTimeout(audioIdleTimer);
  audioIdleTimer = 0;
  showPlay({ started: false, loaded: false, status: 'stopped' });
  // Not when it broke opening the tab shown again (item L4o: a download that failed would fail again, and again): that
  // tab opens again when chosen.
  if (!openingAgain || openingAgain !== current) reopenCurrent();
};
playButton.addEventListener('click', () => void togglePlay());
$('#rewind').addEventListener('click', () => COMMANDS.rewind.run());
$('#loop').addEventListener('click', () => COMMANDS.loop.run());
$('#metronome').addEventListener('click', () => COMMANDS.metronome.run());
speedRange.addEventListener('input', () => setSpeed(Number(speedRange.value)));
speedNum.addEventListener('change', () => setSpeed(Number(speedNum.value)));
$('#speed-reset').addEventListener('click', () => setSpeed(100));
// The speed box opens under its button (the browser's popover: it closes with Escape or a press outside).
$('#speed-pop').addEventListener('beforetoggle', (event) => {
  if ((event as ToggleEvent).newState !== 'open') return;
  const pop = event.currentTarget as HTMLElement;
  const r = $('#tempo').getBoundingClientRect();
  pop.style.top = `${r.bottom + 6}px`;
  pop.style.left = `${Math.max(8, Math.min(r.left, innerWidth - 8 - 300))}px`;
});

const MSCZ_MIME = 'application/x-musescore';
// Saving and the Export dialog are downloaded on their own, after the page (as the menus' table).
let savingModule: Promise<typeof import('./saving')> | null = null;
// (a download that failed, with no internet at that moment, is tried again the next time and not remembered: item L23u)
const loadSaving = () => (savingModule ??= import('./saving').catch((error: unknown) => {
  savingModule = null;
  throw error;
}));
/** The types of MuseScore's save dialog (OpenSaveProjectScenario::askLocalPath). The folder needs the browser's
 *  folder picker too, which Firefox and Safari do not have. */
const saveKinds = (canPickFolder: () => boolean): FileKind[] => [
  { description: t('scoreFile'), mime: MSCZ_MIME, suffix: 'mscz' },
  ...(canPickFolder() ? [{ description: t('scoreFolder'), mime: 'application/x-musescore+xml', suffix: 'mscx' }] : []),
];

/** After File > Save or Save as, the score is the saved file, as in the desktop app: its name, and the file Save
 *  writes again. `modified`: when the saved file was last changed on the device, if the page knows. The engine keeps
 *  the score as it is (item L7e); one it let go still opens from the file first opened, with everything done since
 *  (`source`, `partOps` and the mixer): so Undo goes on past the save, as in the desktop, whose undo stack a save keeps
 *  (item L7c). */
function keep(score: OpenScore, name: string, bytes: Uint8Array, bytesName = name, modified = Date.now(), cloud?: import('./cloudShared').CloudPlace): void {
  score.name = name;
  // (item L84c: the last place it was saved in is the one it lives in)
  score.cloud = cloud;
  // Saved somewhere: Save writes there now (score.handle or score.folder), no longer into the file opened.
  score.opened = undefined;
  score.title = titleOf(name);
  // NotationProject::markAsSaved: no longer newly created, so only a .mscz loses its suffix (an .mscx folder keeps it)
  score.shown = suffixOf(name) === 'mscz' ? titleOf(name) : name;
  score.bytes = bytes.slice().buffer;
  score.bytesName = bytesName;
  score.folderFiles = undefined;
  // NotationProject::markAsSaved (setNeedSave(false) also forgets the changes outside the undo stack)
  score.needSave = false;
  score.changedOutsideStack = false;
  forgetAutosave(score);
  renderTabs();
  if (score === current) showTitle(score);
  if (bytesName === name) void putRecentFrom(score, new Blob([bytes.slice()]), modified);
}

/** Writes the score as an uncompressed folder: a new one in `where.parent` (Save as), or into the score's own folder
 *  (Save of a score saved or opened as one), which the browser may have given to read only. */
async function saveFolder(
  score: OpenScore,
  where: { parent: FileSystemDirectoryHandle } | { dir: FileSystemDirectoryHandle },
  name: string,
  copy: boolean,
  options?: number[],
): Promise<void> {
  const { allowWriting, writeFolder, writeIntoFolder } = await loadSaving();
  if ('dir' in where && !(await allowWriting(where.dir))) throw new Error(t('folderRefused', where.dir.name));
  // (item L10o: `options` [1], of Save selection, which is a copy)
  saveStage?.begin('device');
  const files = await writeScore('mscx', name, options);
  let dir: FileSystemDirectoryHandle;
  if ('dir' in where) {
    dir = where.dir;
    await writeIntoFolder(dir, files);
  } else {
    dir = await writeFolder(where.parent, files);
  }
  if (!copy) {
    // The engine opens the tab again from a .mscz of the same score (fewer files to keep than the folder's).
    const [file] = await writeScore('mscz', name);
    score.handle = undefined;
    score.folder = { dir, name };
    keep(score, `${name}.mscx`, file.bytes, `${name}.mscz`);
  }
  tellSaved(t('saved', `${dir.name}/${name}.mscx`), { name: copy ? name : undefined });
}

// --- Item L10r3: auto save (Preferences > Save & publish; ProjectAutoSaver). Every "Auto save every" minutes, the score
// shown, when it has changes not saved and none written since, is written as a .mscz into this browser (autosave.ts);
// a score left for another tab is written first (keepLeaving); the copy goes when the score is saved or closed, and the
// next visit offers the copies that are left (offerRestore). Only the score the engine has open can be written: the
// others were written when they were left.

/** autosave.ts's AUTOSAVE_FLAG: set while a copy is kept (the module itself is downloaded only when it is needed). */
const AUTOSAVE_FLAG = 'leve.autosave';

/** What a score's changes are, to know whether the copy kept is the last one. */
const autoSigOf = (score: OpenScore): string => `${score.parts.index}|${score.rev ?? 0}|${score.changedOutsideStack ? 1 : 0}`;

let autosaveLoad: Promise<typeof import('./autosave')> | null = null;
const loadAutosave = () => (autosaveLoad ??= import('./autosave').catch((error: unknown) => {
  autosaveLoad = null;
  throw error;
}));

/** The .mscz on the device that Save writes for `score` (item L10r7), with its size and change time as the page knows them:
 *  the copy kept goes back to it, so Save of the restored score writes in the same file. Nothing for a score with no file of
 *  its own (new, imported, or in a folder), or one opened from another format. */
async function placeOf(score: OpenScore): Promise<{ handle: FileSystemFileHandle; size: number; modified: number } | undefined> {
  if (score.folder) return undefined;
  try {
    if (score.handle) {
      const now = await score.handle.getFile();
      return { handle: score.handle, size: now.size, modified: now.lastModified };
    }
    const opened = score.opened;
    return opened && /\.mscz$/i.test(opened.handle.name) ? { ...opened } : undefined;
  } catch {
    return undefined;
  }
}

/** The copy of `score` to be kept, with the file it goes back to (a new, imported or folder's score has none). */
const copyOf = (score: OpenScore, bytes: Uint8Array, place: import('./autosave').Autosave['place']): import('./autosave').Autosave => ({
  id: score.id,
  name: `${score.title}.mscz`,
  saved: Date.now(),
  bytes: bytes.slice().buffer,
  place,
  ...(score.cloud ? { cloud: score.cloud } : {}),
});

/** Writes the copy of `score`, which the engine has open, when it has changes that no copy has. */
async function autosaveScore(score: OpenScore): Promise<void> {
  if (!appPrefs.autoSaveEnabled || !scores.includes(score)) return;
  if (!score.needSave) {
    // ProjectAutoSaver::update: a score back at its saved state has no use for the copy
    forgetAutosave(score);
    return;
  }
  const sig = autoSigOf(score);
  const gone = () => !scores.includes(score) || !score.needSave;
  let kept: 'kept' | 'failed' | 'refused' = 'failed';
  // (edits undone back to the last copy: it is the right one)
  if (sig === score.autoSig) kept = 'kept';
  else {
    try {
      const [file] = (await engine.request('write', { format: 'mscz', name: score.title })).files;
      // (saved or closed while it was written: the copy must not come back)
      if (gone()) return;
      const place = await placeOf(score);
      const { putAutosave } = await loadAutosave();
      if (file) kept = await putAutosave(copyOf(score, file.bytes, place));
      if (kept === 'kept') score.autoSig = sig;
    } catch (error) {
      console.warn('the copy was not kept', error);
    }
    // (or while the browser kept it)
    if (gone()) return forgetAutosave(score);
  }
  // Item L79: a copy not written is said, once, until one is. Not where the browser gives this site no storage (a private
  // window, or storage blocked by the person): it would come back at every visit, with nothing to be done about it.
  if (kept === 'failed') score.copyFailed ??= 'shown';
  else score.copyFailed = undefined;
  showCopyNotice();
}

const loadCopyNotice = () =>
  import('./copyNotice').then(({ CopyNotice }) => {
    if (copyNotice) return;
    copyNotice = new CopyNotice({
      save: () => void saveUncopied(),
      close: () => {
        for (const score of scores) if (score.copyFailed) score.copyFailed = 'closed';
        showCopyNotice();
      },
      leave: () => desk.focus({ preventScroll: true }),
    });
    app.append(copyNotice.el);
    dockWatch.observe(copyNotice.el);
  });
/** The score whose changes have no copy, to be said: the one shown first. */
function uncopied(): OpenScore | undefined {
  const fails = (score: OpenScore | null | undefined) => appPrefs.autoSaveEnabled && !!score?.needSave && score.copyFailed === 'shown';
  return fails(current) ? current! : scores.find(fails);
}
/** Shows the notice of copyNotice.ts, or takes it away, as the open scores are now. */
function showCopyNotice(): void {
  const score = uncopied();
  if (copyNotice) {
    const came = copyNotice.show(!score ? null : score === current ? '' : score.shown);
    // (a phone on its side has no height for it while the keys to write are there: said in passing, and the band comes after)
    if (came && app.dataset.area === 'score' && !copyNotice.el.offsetHeight) tell(t('copyFailed'));
  }
  else if (score) void loadCopyNotice().then(showCopyNotice, () => tell(t('copyFailed')));
}
async function saveUncopied(): Promise<void> {
  const score = uncopied();
  if (!score) return;
  if (score !== current) await activate(score);
  if (score === current) await save('save');
}

/** The score was saved or closed (or is back at its saved state): its copy is no use. */
function forgetAutosave(score: OpenScore): void {
  score.copyFailed = undefined;
  if (score.autoSig === undefined) return;
  score.autoSig = undefined;
  void loadAutosave().then(({ deleteAutosave }) => deleteAutosave(score.id));
}

/** The timer's turn: the score shown. Not while a save, an opening or a switch is under way. */
async function autosaveTick(): Promise<void> {
  const score = current;
  if (!score || saving || creating || desk.dataset.state === 'opening') return;
  await switching;
  if (score !== current || inEngineScore() !== score) return;
  await autosaveScore(score);
}

let autosaveTimer = 0;
/** (Re)starts the timer with the interval of the settings, or stops it when auto save is off. */
function scheduleAutosave(): void {
  clearTimeout(autosaveTimer);
  autosaveTimer = 0;
  showCopyNotice();
  if (!appPrefs.autoSaveEnabled) return;
  autosaveTimer = window.setTimeout(() => void autosaveTick().finally(scheduleAutosave), appPrefs.autoSaveInterval * 60_000);
}

/** At the start: the copies the last visit left (a score with changes that was not saved nor closed), offered back as the
 *  desktop offers the session of a run that quit unexpectedly. Yes opens each one, with its changes marked not saved
 *  (and not in the recent list: the copy is not the file); No removes them; Esc leaves them for the next visit. Those of a
 *  tab that is still open are not offered, nor removed (item L79, autosave.ts). False when the question was left for later. */
async function offerRestore(): Promise<boolean> {
  let kept = false;
  try {
    kept = !!localStorage.getItem(AUTOSAVE_FLAG);
  } catch {
    // (no storage here: nothing was kept)
  }
  if (!kept) return true;
  const { leftAutosaves, refuseAutosaves, scoreOf, takeAutosave } = await loadAutosave();
  // (copies the browser could not read this time stay for the next visit)
  const copies = await leftAutosaves().catch(() => null);
  if (!copies?.length) return true;
  const { ask } = await import('./dialog');
  const names = copies.map((copy) => copy.name.replace(/\.mscz$/i, '')).join(', ');
  const answer = await ask(t('restoreTitle'), t('restoreText', names), [
    { label: t('no'), value: 'no' },
    { label: t('yes'), value: 'yes', primary: true },
  ]);
  if (answer === 'no') {
    await refuseAutosaves(copies);
    return true;
  }
  if (answer !== 'yes') return false;
  for (const copy of copies) {
    const place = copy.place;
    // (two copies of one file, from two tabs: each one in its own tab here)
    const id = scores.some((score) => score.id === scoreOf(copy)) ? copy.id : scoreOf(copy);
    if (!(await takeAutosave(copy, id))) continue;
    await openFile(new File([copy.bytes], copy.name, { type: MSCZ_MIME, lastModified: copy.saved }), copy.name, id, place?.modified ?? copy.saved, undefined, place?.handle, true, place?.size, false, undefined, undefined, undefined, undefined, undefined, undefined, knownPlace(copy.cloud));
  }
  return true;
}

// --- Item L84c: Google Drive and OneDrive (cloud.ts). Nothing of it is downloaded, and nothing of it is in the page, while no
// service has its ids (cloudConfig.ts).

const withCloud = cloudNames().length > 0;
let cloud: import('./cloud').Cloud | null = null;
/** A place kept in this browser, if its service is still of use here (not turned off). */
const knownPlace = (place: import('./cloudShared').CloudPlace | undefined) => (place && usedClouds().includes(place.service) ? place : undefined);
const loadCloud = (): Promise<import('./cloud').Cloud> =>
  cloud
    ? Promise.resolve(cloud)
    : first('cloud', () => import('./cloud')).then(({ Cloud }) => {
        cloud ??= new Cloud({
          current: () => current,
          scores: () => scores,
          onDevice: (score) => {
            const { handle, folder, opened } = score as OpenScore;
            return !!(handle ?? folder ?? opened);
          },
          write: (score) => writeWhole(score as OpenScore),
          backup: async (shown, bytes, sig) => {
            const score = shown as OpenScore;
            if (!appPrefs.autoSaveEnabled || !score.needSave || score.autoSig === sig) return;
            const { putAutosave } = await loadAutosave();
            const kept = await putAutosave(copyOf(score, bytes, undefined)).catch(() => 'failed' as const);
            // (closed meanwhile, without saving: no copy comes back)
            if (kept === 'kept') score.autoSig = sig;
            if (!scores.includes(score)) forgetAutosave(score);
          },
          keep: (shown, place, bytes, sig) => {
            const score = shown as OpenScore;
            if (!scores.includes(score)) return;
            const changed = autoSigOf(score) !== sig;
            score.handle = undefined;
            score.folder = undefined;
            keep(score, /\.mscz$/i.test(place.name) ? place.name : `${place.name}.mscz`, bytes, undefined, place.modified, place);
            // What was changed while it was on its way is not there yet
            if (!changed) return;
            score.needSave = true;
            score.changedOutsideStack = true;
            renderTabs();
            if (score === current) showTitle(score);
          },
          save: () => void save('save'),
          saveTo: (service) => void saveInCloud(service),
          saveHere: (how) => void (how === 'save' && current?.cloud ? save('copy') : save(how)),
          open: async (bytes, file, again) => {
            const kept = await listRecent();
            const own = `${file.service}\u0000${file.id}`;
            // (a score that came from this file and was saved somewhere else since keeps the id: this one takes another)
            const taken = scores.some((score) => score.id === own) || kept.some((r) => r.id === own);
            const id = again ? (again as OpenScore).id : (kept.find((r) => r.cloud?.service === file.service && r.cloud.id === file.id)?.id ?? (taken ? `${own}\u0000${Date.now()}` : own));
            if (again) dropScore(again as OpenScore);
            await openFromCloud(bytes, file, id);
          },
          show: (score) => showNotation(score as OpenScore, (score as OpenScore).parts.view),
          recents: listRecent,
          forget: async (service) => {
            for (const score of scores) if (score.cloud?.service === service) score.cloud = undefined;
            for (const entry of await listRecent()) if (entry.cloud?.service === service) await updateRecent(entry.id, { cloud: undefined });
            renderTabs();
            await renderRecent();
          },
          home: () => {
            setArea('home');
            showHomePage('scores');
          },
          tell,
          saving: (state, service) => {
            if (state === 'saving') saveStage?.begin(service);
            else if (state === 'failed') saveStage?.fail(service, true);
            else saveStage?.clear();
          },
          tellSaved,
          date: formatModified,
          nameOf: recentNameOf,
          language: document.documentElement.lang,
          shortcut: shownShortcut(appShortcut('file-save', ACTIONS['file-save'].k)) ?? '',
        });
        void renderRecent();
        return cloud;
      });

/** The score shown as a .mscz, and what its changes were as it was written. Never another one's: the person may go to another
 *  tab while the service's window is open. */
async function writeWhole(score: OpenScore): Promise<{ bytes: Uint8Array; sig: string }> {
  for (;;) {
    if (!scores.includes(score)) throw new Error(t('noScoreOpen'));
    if (score !== current) await activate(score);
    const sig = autoSigOf(score);
    const shown = score.used;
    const [file] = await writeScore('mscz', score.title);
    if (score === current && score.used === shown && inEngineScore() === score) return { bytes: file.bytes, sig };
  }
}

/** Item L86: the score of Google Drive or OneDrive this tab shows, for when its page is loaded again */
const CLOUD_OPEN = 'leve.cloudOpen';
if (withCloud) {
  addEventListener('pagehide', () => {
    try {
      if (current?.cloud && app.dataset.area === 'score') sessionStorage.setItem(CLOUD_OPEN, current.id);
      else sessionStorage.removeItem(CLOUD_OPEN);
    } catch {
      // (no storage here: it opens in Home, as any other)
    }
  });
}
/** Opens it again, from the copy Recent has or as it is there now: once, and only if nothing else is open or being done */
async function reopenCloud(): Promise<void> {
  let id: string | null = null;
  try {
    id = sessionStorage.getItem(CLOUD_OPEN);
    sessionStorage.removeItem(CLOUD_OPEN);
  } catch {
    // (no storage here)
  }
  const free = () => !scores.length && !creating && desk.dataset.state !== 'opening' && !document.querySelector('dialog[open]');
  if (!id || !knownPlace((await getRecent(id))?.cloud) || !free()) return;
  await openRecent(id);
}

/** A file of a service, opened as any other. It lives there if Save may write over it: a .mscz of MuseScore 4, as on the
 *  device; any other one (an import, an older score) asks where when it is saved. */
async function openFromCloud(bytes: ArrayBuffer, file: import('./cloudShared').CloudFile, id: string): Promise<void> {
  const { service, rev, modified, name } = file;
  const { mscVersionOf } = await import('./scoreVersion');
  const lives = suffixOf(name) === 'mscz' && (await mscVersionOf(new Uint8Array(bytes), name)) >= 400;
  const place = lives ? { service, id: file.id, name, rev, modified } : undefined;
  // (an .mscx there has no folder that the page could ask for)
  const from: FromFolder | undefined = suffixOf(name) === 'mscx' ? { files: [] } : undefined;
  const given = new File([bytes], name, { lastModified: modified });
  cloudFiles.add(given);
  await openFile(given, name, id, modified, from, undefined, false, undefined, false, undefined, undefined, undefined, undefined, undefined, undefined, place);
}

/** File > Save as: a score that lives in Google Drive or OneDrive asks where (item L86), as the file it goes to would
 *  otherwise leave there without a word; any other one goes to this device. */
async function saveAs(): Promise<boolean> {
  const score = current;
  if (sending) {
    // (pressed right after Save: the file still on its way there is waited for, as the press would be lost without a word)
    if (asWaits) return false;
    asWaits = true;
    await sending;
    asWaits = false;
    if (score !== current) return false;
  }
  if (!score?.cloud || saving) return save('as');
  const it = await loadCloud().catch(() => null);
  if (!it) return save('as');
  const to = await it.askAs(score);
  if (!to || score !== current) return false;
  return to.service ? saveInCloud(to.service, to.name) : save('as', to.name);
}

/** Saves the score shown in Google Drive or OneDrive: where it lives there; or for the first time, and then it lives there; or
 *  another copy, when it lives in the other one; or in a new file named `as`, where it lives from then on (Save as). */
async function saveInCloud(service: import('./cloudConfig').CloudName, as?: string): Promise<boolean> {
  const score = current;
  if (!score || saving) return false;
  saving = true;
  let sent!: () => void;
  sending = new Promise((resolve) => (sent = resolve));
  let end: import('./cloud').CloudEnd;
  try {
    if (ink) await settleInk();
    end = await (await loadCloud()).save(score, service, as !== undefined || !score.cloud || score.cloud.service === service, as);
  } catch (error) {
    saveStage?.fail(service);
    tell(t('saveFailed', score.title, error instanceof Error ? error.message : String(error)));
    return false;
  } finally {
    saving = false;
    sending = null;
    sent();
  }
  if (typeof end === 'boolean') return end;
  // Kept on this device instead
  if (score !== current) await activate(score);
  return save(end, as);
}

let saving = false;
/** Ends with the save on its way to Google Drive or OneDrive, and whether a Save as is waiting for it */
let sending: Promise<void> | null = null;
let asWaits = false;
/** File > Save, Save as and Save a copy (ProjectActionsController::saveProject). Save writes again where the score
 *  was saved, or into the .mscz (or the folder) it was opened from; a score not saved yet here, imported from another
 *  format or saved before MuseScore 4, asks where, as the desktop does. `as`: the name given already (saveAs). */
async function save(mode: 'save' | 'as' | 'copy' | 'selection', as?: string): Promise<boolean> {
  const score = current;
  if (!score || saving) return false;
  if (mode === 'save' && score.cloud) return saveInCloud(score.cloud.service);
  saving = true;
  // (item L86: from there to here, which is said: from now on Save writes here)
  const from = mode === 'as' ? score.cloud?.service : undefined;
  const done = (text: string, name: string, told: import('./cloud').SaveTold = {}) =>
    from && cloud ? tellSaved(cloud.movedHere(from, name), { ...told, more: true }) : tellSaved(text, told);
  try {
    if (ink) await settleInk();
    if (mode === 'selection') return await saveSelection(score);
    const { canPickFolder, changedAt, download, mscVersionOf, pickFile, pickFolder, savesInPlace, writeOrDownload } = await loadSaving();
    if (mode === 'save' && score.folder && (await mscVersionOf(new Uint8Array(score.bytes), score.bytesName)) >= 400) {
      await saveFolder(score, { dir: score.folder.dir }, score.folder.name, false);
      return true;
    }
    if (mode === 'save' && !score.handle && !score.folder && score.opened && suffixOf(score.bytesName) === 'mscz') {
      if (await savesInPlace(score.opened, score.bytes, score.bytesName)) score.handle = score.opened.handle;
    }
    if (mode === 'save' && score.handle) {
      saveStage?.begin('device');
      const [file] = await writeScore('mscz', score.title);
      const name = score.handle.name;
      if ((await writeOrDownload(score.handle, file.bytes, MSCZ_MIME, false)) === 'downloaded') {
        // The browser no longer lets the page write in the score's file: it was downloaded, as where the browser has
        // no save dialog, and Save asks again (its file stays as it was).
        score.handle = undefined;
        keep(score, name, file.bytes);
        tellSaved(t('writeRefused', name), { end: 'downloaded', place: 'downloads', more: true });
        return true;
      }
      keep(score, name, file.bytes, name, await changedAt(score.handle));
      tellSaved(t('saved', name));
      return true;
    }
    const base = mode === 'copy' ? `${score.title} - ${t('copySuffix')}` : as !== undefined ? (await import('./cloudShared')).safeName(as) : score.title;
    const near = score.handle ?? score.opened?.handle;
    const picked = await pickFile(`${base}.mscz`, saveKinds(canPickFolder), 'notavia-save', near);
    if (picked === 'cancel') return false;
    if (picked === 'download') {
      saveStage?.begin('device');
      const [file] = await writeScore('mscz', base);
      download(`${base}.mscz`, file.bytes, MSCZ_MIME);
      if (mode !== 'copy') keep(score, `${base}.mscz`, file.bytes);
      done(t('downloaded', `${base}.mscz`), `${base}.mscz`, { end: 'downloaded', place: 'downloads', name: mode === 'copy' ? base : undefined });
      return true;
    }
    const chosen = picked.handle.name;
    if (/\.mscx$/i.test(chosen)) {
      // The uncompressed folder: the save dialog made an empty file of that name, which goes; the score is written
      // in a folder of that name, as the desktop app does, in a folder the user picks (starting where that file
      // was, as the prototype does; the file goes after, since the browser cannot start next to a removed one).
      const name = titleOf(chosen);
      const parent = await pickFolder(t('chooseFolderAsk', name), picked.handle);
      await (picked.handle as unknown as { remove?(): Promise<void> }).remove?.().catch(() => {});
      if (parent) {
        await saveFolder(score, { parent }, name, mode === 'copy');
        if (from) done('', `${name}.mscx`);
      }
      return !!parent;
    }
    saveStage?.begin('device');
    const [file] = await writeScore('mscz', titleOf(chosen));
    if ((await writeOrDownload(picked.handle, file.bytes, MSCZ_MIME, true)) === 'downloaded') {
      // (the browser gave the file but refused to write in it: downloaded instead, as above)
      if (mode !== 'copy') keep(score, chosen, file.bytes);
      tellSaved([t('writeRefused', chosen), ...(from && cloud ? [cloud.movedHere(from, chosen)] : [])].join(' '), { end: 'downloaded', place: 'downloads', more: true });
      return true;
    }
    if (mode !== 'copy') {
      score.handle = picked.handle;
      score.folder = undefined;
      keep(score, chosen, file.bytes, chosen, await changedAt(picked.handle));
    }
    done(t('saved', chosen), chosen, { name: mode === 'copy' ? titleOf(chosen) : undefined });
    return true;
  } catch (error) {
    const asked = error instanceof Error && 'kept' in error && !error.kept;
    saveStage?.fail('device', asked);
    // (item L79: a folder left with files of two versions is not for a message that goes by itself)
    if (asked) {
      const { ask } = await import('./dialog');
      await ask(t('scoreNotSaved'), error.message, [{ label: t('ok'), value: 'ok', primary: true }]);
      saveStage?.clear();
      return false;
    }
    tell(t('saveFailed', score.title, error instanceof Error ? error.message : String(error)));
    return false;
  } finally {
    saving = false;
    saveStage?.settle();
  }
}

/** Item L10o: File > Save outros > Save selection (ProjectActionsController::saveProject with SaveMode::SaveSelection):
 *  a new file with only the selection's range of the score, its staves and measures, as NotationProject::
 *  saveSelectionOnScore writes it (the engine's leve_export, option 1), in the same save dialog, named "<score> -
 *  selection"; the score itself stays as it was (not saved, its name and its file the same). The score's selection empty
 *  (also a list of elements, Score::selectionEmpty) gives the desktop's "Your score could not be saved" window, here
 *  before the browser's save dialog, which would leave an empty file. */
async function saveSelection(score: OpenScore): Promise<boolean> {
  const { canPickFolder, download, pickFile, pickFolder, writeOrDownload } = await loadSaving();
  const base = `${score.title} - ${t('selectionSuffix')}`;
  let first: WrittenFile;
  try {
    [first] = await writeScore('mscz', base, [1, 0]);
  } catch (error) {
    if (!(error instanceof Error) || error.message !== EMPTY_SELECTION) throw error;
    const { ask } = await import('./dialog');
    await ask(t('scoreNotSaved'), t('selectionEmpty'), [{ label: t('ok'), value: 'ok', primary: true }]);
    return false;
  }
  const picked = await pickFile(`${base}.mscz`, saveKinds(canPickFolder), 'notavia-save', score.handle ?? score.opened?.handle);
  if (picked === 'cancel') return false;
  if (picked === 'download') {
    download(`${base}.mscz`, first.bytes, MSCZ_MIME);
    tellSaved(t('downloaded', `${base}.mscz`), { end: 'downloaded', place: 'downloads', name: base });
    return true;
  }
  const chosen = picked.handle.name;
  if (/\.mscx$/i.test(chosen)) {
    // The uncompressed folder, as Save as makes it (save)
    const name = titleOf(chosen);
    const parent = await pickFolder(t('chooseFolderAsk', name), picked.handle);
    await (picked.handle as unknown as { remove?(): Promise<void> }).remove?.().catch(() => {});
    if (parent) await saveFolder(score, { parent }, name, true, [1, 0]);
    return !!parent;
  }
  saveStage?.begin('device');
  const [file] = titleOf(chosen) === base ? [first] : await writeScore('mscz', titleOf(chosen), [1, 0]);
  const how = await writeOrDownload(picked.handle, file.bytes, MSCZ_MIME, true);
  if (how === 'downloaded') tellSaved(t('writeRefused', chosen), { end: 'downloaded', place: 'downloads', more: true });
  else tellSaved(t('saved', chosen), { name: titleOf(chosen) });
  return true;
}

/** Where File > Export's dialog starts (item L6m): where this score's last export went (ExportDialogModel's
 *  m_exportPath), else next to the score (ProjectConfiguration::defaultSavingFilePath: the folder of the file saved
 *  here or opened, an import's too). Not next to an .mscx: the desktop starts beside the score's folder, which the
 *  page can't reach, and the folder's other files open with the score. Else where the browser last exported (the
 *  dialog's id). */
function exportStart(score: OpenScore): FileSystemHandle | undefined {
  const opened = score.opened && !/\.mscx$/i.test(score.opened.handle.name) ? score.opened.handle : undefined;
  return score.exportPlace ?? score.handle ?? opened;
}

async function exportScore(): Promise<void> {
  const focused = document.activeElement as HTMLElement | null;
  const opener = focused && focused !== document.body && !focused.closest('.pop') ? focused : desk;
  if (ink) await settleInk();
  const { openExport } = await loadSaving();
  const score = current;
  await openExport(
    {
      title: () => score?.title ?? null,
      workTitle: () => score?.workTitle ?? '',
      // MasterScore::name() (NotationProject::displayName, item L6l4): "reunion.mscz" until saved here
      scoreName: async () => score?.shown ?? '',
      rows: async () => {
        const open = await currentInEngine();
        // (item L10o: the work title the PDF gets, as Project properties left it)
        await refreshWorkTitle(open);
        // (item L10m2: the score's pages in the page view)
        const { rows, mainPages } = await engine.request('exportRows', {});
        return { rows, mainPages, current: open.parts.view };
      },
      savedSelection: () => score?.exportSelection ?? [],
      keepSelection: (names) => {
        if (score) score.exportSelection = names;
      },
      startIn: () => (score ? exportStart(score) : undefined),
      keepPlace: (place) => {
        if (score) score.exportPlace = place;
      },
      begin: async (notations) => {
        await currentInEngine();
        return (await engine.request('exportBegin', { notations })).pageCounts;
      },
      // Item L10m2: the notations laid out in the page view for the export go back to their view modes; the one shown
      // is drawn again when its pages changed back
      end: async () => {
        if (!score || score !== current) return;
        const shown = await engine.request('exportEnd', {});
        if (shown && scores.includes(score)) notationEdited(score, null, shown);
      },
      write: async (format, options, target) => {
        const files = await (format === 'png'
          ? writePngs(target.name, options, target.notation ?? -1, target.pages ?? 0)
          : writeScore(format, target.name, options, target));
        return files;
      },
      writeAudio: async (...args) => {
        const files = await writeAudio(...args);
        return files;
      },
      writeVideo: async (...args) => {
        const files = await writeVideo(...args);
        return files;
      },
      tell,
    },
    opener,
  );
}

/** File > Export of an audio format (item L6c): the audio engine renders the score offline with its mixer
 *  (AbstractAudioWriter). It needs the sound, which gets ready as at the first Play if it has not. */
function writeAudio(
  format: AudioFormat,
  options: [number, number, number],
  progress: import('./saving').ExportProgress,
  target: import('./saving').ExportTarget,
): Promise<WrittenFile[]> {
  // The audio engine stays while it writes (item L5v).
  return holdingAudio(() => doWriteAudio(format, options, progress, target));
}

async function doWriteAudio(
  format: AudioFormat,
  options: [number, number, number],
  progress: import('./saving').ExportProgress,
  target: import('./saving').ExportTarget,
): Promise<WrittenFile[]> {
  await currentInEngine();
  if (!audio) {
    audioStatus = (text) => progress.update(null, text);
    try {
      // When the sound did not start, startAudio has said why: nothing is written.
      if (!(await startAudio()) || !audio) return [];
    } finally {
      audioStatus = null;
    }
  }
  if (progress.cancelled) return [];
  await currentInEngine();
  await audio.ensureSounds();
  audio.resume();
  if (progress.cancelled) return [];
  // The bar moves once the audio engine says how far it is; meanwhile the file's name says what is being made.
  progress.update(null, `${target.name}.${format}`);
  engine.onExportProgress = ({ current, total }) => progress.update(total ? current / total : null);
  progress.onCancel = () => void engine.request('exportAudioAbort', {});
  try {
    // The notation written, with its own mute and solo (item L7b)
    const { files } = await engine.request('exportAudio', { format, name: target.name, options, notation: target.notation });
    return files;
  } finally {
    engine.onExportProgress = null;
    progress.onCancel = null;
  }
}

/** File > Export > MP4 video (item L6g, video.ts, downloaded the first time): the frames drawn here and encoded in a
 *  worker, the sound written by the audio engine as for the audio export (it gets ready first, as at the first Play).
 *  Null when cancelled, or when the sound did not start (the page said why). */
function writeVideo(
  options: import('./protocol').VideoOptions,
  audioOptions: [number, number],
  progress: import('./saving').ExportProgress,
  target: import('./saving').ExportTarget,
): Promise<WrittenFile[] | null> {
  // The audio engine stays while it writes the sound (item L5v).
  return holdingAudio(() => doWriteVideo(options, audioOptions, progress, target));
}

async function doWriteVideo(
  options: import('./protocol').VideoOptions,
  audioOptions: [number, number],
  progress: import('./saving').ExportProgress,
  target: import('./saving').ExportTarget,
): Promise<WrittenFile[] | null> {
  const score = await currentInEngine();
  const { video: hash } = await ready;
  if (!hash) throw new Error(t('videoNotBuilt'));
  if (!audio) {
    audioStatus = (text) => progress.update(null, text);
    try {
      if (!(await startAudio()) || !audio) return null;
    } finally {
      audioStatus = null;
    }
  }
  if (progress.cancelled) return null;
  await currentInEngine();
  await audio.ensureSounds();
  audio.resume();
  if (progress.cancelled) return null;
  progress.update(0, `${target.name}.mp4`);
  // The video of the notation written (VideoWriter::write, item L7b), its sound with that notation's mute and solo
  const notation = target.notation;
  const { writeVideo: write } = await import('./video');
  const [rate, bitRate] = audioOptions;
  const bytes = await write(
    {
      base: new URL('.', document.baseURI).href,
      hash,
      begin: (flexible, width, height, fps, leading, trailing) => engine.request('videoBegin', { flexible, width, height, fps, leading, trailing, notation }),
      page: async (index, dpi) => {
        const { page, fonts: used } = await engine.request('videoPage', { index, dpi });
        await fontsReady(used);
        return page;
      },
      end: async () => {
        await engine.request('videoEnd', {});
        // As restoreScore: the score laid out again, which the desktop shows at once; the view asks for its pages again.
        if (current === score) view.reload();
      },
      audio: async (leading, trailing) => {
        // AacWriter: the export dialog's sample rate and bit rate (AudioExportConfiguration)
        const { files } = await engine.request('exportAudio', { format: 'aac', name: target.name, options: [rate, 0, bitRate], silence: [leading, trailing], notation });
        return files[0].bytes;
      },
      abortAudio: () => void engine.request('exportAudioAbort', {}),
    },
    options,
    progress,
  );
  return bytes ? [{ path: `${target.name}.mp4`, bytes }] : null;
}

let printing = false;
/** File > Print (print.ts, downloaded the first time). */
async function printScore(): Promise<void> {
  if (printing) return;
  printing = true;
  // (the horizontal view Draw put the score in is not how it is printed)
  const drawn = ink && inkView?.mode === 'page' && horizontalView();
  try {
    if (ink) await settleInk();
    if (drawn) await noteAction('view-mode-page');
    const score = await currentInEngine();
    // (item L10o: as Project properties left it)
    await refreshWorkTitle(score);
    setStatus(t('printing'));
    const { printPages } = await import('./print');
    // PrintProvider names the job projectWorkTitleAndPartName: the work title (else the score's name), and
    // " - <part>" when a part is shown, as the part's PDF (saving.ts).
    const workTitle = score.workTitle || score.shown;
    const part = score.parts.view >= 0 ? score.parts.excerpts[score.parts.view]?.name : undefined;
    await printPages(part === undefined ? workTitle : `${workTitle} - ${part}`, score.sizes, loadPage);
    setStatus(t('ready'));
  } catch (error) {
    tell(t('printFailed', current?.title ?? '', error instanceof Error ? error.message : String(error)));
  } finally {
    if (drawn && ink) await noteAction('view-mode-continuous');
    printing = false;
  }
}

/** File > Close and the tab's cross (ProjectActionsController::closeOpenedProject): a score not saved asks first
 *  (askAboutSavingScore): Don't save closes it, Cancel keeps it, and Save saves it and closes it once saved. */
async function closeScore(score: OpenScore | null = current): Promise<void> {
  if (!score || !scores.includes(score)) return;
  if (ink && score === current) await settleInk();
  if (score.needSave) {
    const { ask } = await import('./dialog');
    const answer = await ask(t('saveBeforeClosing', score.shown), t('changesLost'), [
      { label: t('dontSave'), value: 'dontSave' },
      { label: t('cancel'), value: 'cancel' },
      { label: t('save'), value: 'save', primary: true },
    ]);
    if (answer !== 'dontSave' && answer !== 'save') return;
    if (answer === 'save') {
      if (score !== current || app.dataset.area !== 'score') await activate(score);
      if (current !== score || !(await save('save'))) return;
    }
    if (!scores.includes(score)) return;
  }
  dropScore(score);
}

function dropScore(score: OpenScore): void {
  const at = scores.indexOf(score);
  scores.splice(at, 1);
  inkKept.delete(score);
  forgetAutosave(score);
  // Item L7e: the engine lets it go now (kept, or the one open), before another tab comes
  if (scores.length && (engineOpen === score.key || engineKept.has(score.key))) {
    void engine.request('drop', { key: score.key }).then((held) => heldByEngine(held.held), () => {});
  }
  if (score === current) {
    midiNoteInput.reset();
    current = null;
    const next = scores[Math.min(at, scores.length - 1)];
    if (next) {
      void activate(next).then(() => $<HTMLElement>('[role="tab"][aria-selected="true"]')?.focus());
    } else {
      view.clear();
      showOriginal();
      showReview();
      heldByEngine({ open: 0, kept: [], usedMB: 0 });
      // No score left: the audio engine goes at once (item L5v), and every score the engine held.
      void engine.request('close', {}).finally(() => void releaseAudio(true));
      delete desk.dataset.pages;
      document.title = 'Melodraft';
      setStatus(t('ready'));
      setArea('home');
      $<HTMLButtonElement>('#open').focus();
    }
  }
  renderTabs();
}

let quitting = false;
/** Item L10o: File > Quit (Ctrl+Q; ApplicationActionController::quit, which closes the window's score, asking first
 *  when it is not saved, then the other windows'). The page cannot close the browser's tab, and the user would lose
 *  what is open there: each score closes as File > Close closes it, the one shown first, then the others in the tabs'
 *  order, each asking first when not saved; Cancel stops there, the scores not closed yet left open. With none left,
 *  the home, as after the last File > Close. */
async function quit(): Promise<void> {
  if (quitting) return;
  quitting = true;
  try {
    while (scores.length) {
      const score = current && scores.includes(current) ? current : scores[0];
      await closeScore(score);
      if (scores.includes(score)) return;
      // (the next one is shown once the engine has it, as after the tab's cross)
      await switching;
    }
    if (app.dataset.area !== 'home') setArea('home');
  } finally {
    quitting = false;
  }
}

// --- Tabs and the score's name (the tabs on narrow screens)

function renderTabs(): void {
  const list = $('.tablist');
  const tabOf = (score: OpenScore, excerpt: number) => {
    const part = excerpt >= 0 ? score.parts.excerpts[excerpt].name : '';
    const shown = score === current && score.parts.view === excerpt;
    const tab = document.createElement('div');
    tab.className = part ? 'tab part' : 'tab';
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('role', 'tab');
    button.setAttribute('aria-selected', String(shown));
    button.setAttribute('aria-controls', 'score');
    button.tabIndex = shown ? 0 : -1;
    if (part) {
      // A part's tab: its name, as the desktop's tab; which score it is of is in its title and for the screen reader.
      button.innerHTML = '<svg class="i" aria-hidden="true"><use href="#i-page"/></svg>';
      button.append(part);
      button.title = t('partOf', part, score.shown);
      button.setAttribute('aria-label', t('partOf', part, score.shown));
    } else {
      // NotationSwitchButton: "*" before the name of a score not saved, and "Not saved" for the screen reader
      button.textContent = score.needSave ? `*${score.shown}` : score.shown;
      button.title = score.name;
      if (score.needSave) button.setAttribute('aria-label', `${score.shown} ${t('notSaved')}`);
    }
    button.addEventListener('click', () => void showNotation(score, excerpt));
    const closeIt = () => (part ? void closePart(score, excerpt) : void closeScore(score));
    button.addEventListener('keydown', (event) => {
      const tabs = $$<HTMLButtonElement>('[role="tab"]');
      const i = tabs.indexOf(button);
      let j = -1;
      if (event.key === 'ArrowRight') j = (i + 1) % tabs.length;
      else if (event.key === 'ArrowLeft') j = (i - 1 + tabs.length) % tabs.length;
      else if (event.key === 'Home') j = 0;
      else if (event.key === 'End') j = tabs.length - 1;
      else if (event.key === 'Delete') closeIt();
      else return;
      event.preventDefault();
      if (j >= 0) tabs[j].focus();
    });
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'b';
    const closeLabel = part ? t('closePart', part) : t('closeScore', score.shown);
    close.setAttribute('aria-label', closeLabel);
    close.title = closeLabel;
    close.innerHTML = '<svg class="i" aria-hidden="true"><use href="#i-close"/></svg>';
    close.addEventListener('click', closeIt);
    tab.append(button, close);
    if (shown) tab.dataset.current = '';
    return tab;
  };
  // Each score, then its open parts in their order (NotationSwitchListModel::loadNotations).
  if (current) showWindowTitle(current);
  list.replaceChildren(
    ...scores.flatMap((score) => [
      tabOf(score, -1),
      ...score.parts.excerpts.flatMap((part, index) => (part.open ? [tabOf(score, index)] : [])),
    ]),
  );
  const shownTitle = current ? `${current.needSave ? '*' : ''}${current.shown}` : (scores[0]?.shown ?? '');
  const shownName = current && partShown(current) ? t('partOf', partShown(current), shownTitle) : shownTitle;
  for (const sel of $$('[data-title-sel]')) {
    sel.querySelector('.title-name')!.textContent = shownName;
    sel.setAttribute('aria-label', t('switchScore', shownName));
    sel.toggleAttribute('data-has-scores', scores.length > 0);
  }
  setAreaButtons();
  showCopyNotice();
  cloud?.update();
}

for (const sel of $$('[data-title-sel]')) {
  menuButton(
    sel,
    () => t('openScores'),
    (): MenuNode[] => [
      // (item L84c: where the score shown is saved, over the open ones)
      ...(cloud && app.dataset.area === 'score' ? [...cloud.places(), 'sep' as const] : []),
      ...scores.flatMap((score): MenuItem[] => [
        {
          label: score.shown.replace(/&/g, '&&'),
          checked: score === current && score.parts.view === -1 && app.dataset.area === 'score',
          run: () => void showNotation(score, -1),
        },
        // Its open parts, after it (on a narrow screen these are the tabs)
        ...score.parts.excerpts.flatMap((part, index): MenuItem[] =>
          part.open
            ? [
                {
                  label: t('partOf', part.name, score.shown).replace(/&/g, '&&'),
                  checked: score === current && score.parts.view === index && app.dataset.area === 'score',
                  run: () => void showNotation(score, index),
                },
              ]
            : [],
        ),
      ]),
      'sep',
      commandItem('file-open'),
      itemFor('parts', t('partsMenu')),
      commandItem('file-close'),
    ],
  );
}

// --- Areas: Home, Score, Publish

/** Item L23i: Home's band of Convert file (set at the start, below) */
let convertBandShow: ConvertBand | null = null;

function setArea(area: 'home' | 'score'): void {
  if (area === 'score' && !current) return;
  closeMenus();
  app.dataset.area = area;
  if (area === 'home') void renderRecent();
  if (area === 'home') convertBandShow?.shown();
  setAreaButtons();
  showPanel();
  resetToolbars();
}

function setAreaButtons(): void {
  for (const button of $$<HTMLButtonElement>('[data-area-go]')) {
    const go = button.dataset.areaGo!;
    if (go === app.dataset.area) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
    const off = go === 'publish' || (go === 'score' && !current);
    button.setAttribute('aria-disabled', String(off));
    button.title = go === 'publish' ? t('publishNotYet') : off ? t('noScoreOpen') : '';
  }
  // Undo and Redo follow the score shown and its undo stack, the note input toolbar its selection (item L9c)
  showUndo();
  showNoteBar();
  // Item L10m: the status bar's Concert pitch follows the notation shown (NotationStatusBarModel::updateConcertPitchItem)
  $('#concert-pitch').setAttribute('aria-pressed', String(!!current?.parts.concertPitch));
  showViewMode();
  showDrawing();
}

/** Item L10m2: the notation shown is in the page view (or none is shown). */
const pageView = (): boolean => (current?.parts.viewMode ?? 'page') === 'page';
/** Item L10m2: the notation shown is in the horizontal continuous view (LayoutMode::LINE). */
const horizontalView = (): boolean => current?.parts.viewMode === 'continuous';
/** Item L10m2: the status bar's view modes (NotationStatusBarModel's ALL_VIEW_MODE_MAP but the developers' Floating):
 *  each mode, its action and its icon (PAGE_VIEW, CONTINUOUS_VIEW and CONTINUOUS_VIEW_VERTICAL). */
const VIEW_MODES: [ViewMode, string, string][] = [
  ['page', 'view-mode-page', 'i-view-page'],
  ['continuous', 'view-mode-continuous', 'i-view-line'],
  ['single', 'view-mode-single', 'i-view-system'],
];
/** Item L10m2: the view mode's title as the status bar shows it: either continuous view is "Continuous view" there,
 *  its direction only in the menu (NotationStatusBarModel::currentViewMode) */
function viewModeTitle(): string {
  const mode = current?.parts.viewMode ?? 'page';
  const entry = VIEW_MODES.find(([m]) => m === mode);
  return mode === 'continuous' || mode === 'single' ? action('view-mode-continuous-any').title : action(entry?.[1] ?? 'view-mode-page').title;
}
/** Item L10m2: the view modes as menu items, the one in use marked (also the phone's menu's, which has no status bar) */
function viewModeItems(): MenuItem[] {
  const mode = current?.parts.viewMode;
  return VIEW_MODES.map(([m, code]) => ({ label: action(code).title.replace(/&/g, '&&'), checked: mode === m, disabled: !current, run: () => COMMANDS[code].run() }));
}
/** Item L10m2: the status bar's view mode button (ViewModeControl): the mode's icon and title; none for a mode the
 *  status bar has not (a file's Floating or fixed horizontal view) */
function showViewMode(): void {
  const button = $<HTMLButtonElement>('#view-mode');
  const mode = current?.parts.viewMode ?? 'page';
  const entry = VIEW_MODES.find(([m]) => m === mode);
  button.hidden = !entry;
  if (!entry) return;
  button.querySelector('use')!.setAttribute('href', `#${entry[2]}`);
  button.querySelector('span')!.textContent = viewModeTitle();
}
menuButton($('#view-mode'), viewModeTitle, viewModeItems, 'above');

// Item L10m: the status bar's Concert pitch (a toggle) and zoom list (NotationStatusBarModel: the zoom percentages,
// Page width, Whole page and Two pages, the one in use marked; a percentage not in the list after them)
$('#concert-pitch').addEventListener('click', () => COMMANDS['concert-pitch'].run());
/** The status bar's zoom list, as menu items (also the phone's menu's, which has no status bar) */
function zoomListItems(): MenuItem[] {
  const percent = Math.round(view.zoom * 100);
  const type = current?.zoomType ?? 0;
  const item = (label: string, checked: boolean, run: () => void): MenuItem => ({ label, checked, run, disabled: !current });
  const items = ZOOMS.map((zoom) => item(`${zoom}%`, type === 0 && percent === zoom, () => setZoom(zoom)));
  const fits: [ZoomType, string][] = [
    [1, 'zoom-type-page-width'],
    [2, 'zoom-type-whole-page'],
    [3, 'zoom-type-two-pages'],
  ];
  for (const [fit, code] of fits) items.push(item(action(code).title, type === fit, () => fitZoom(fit)));
  if (type === 0 && !ZOOMS.includes(percent)) items.push(item(`${percent}%`, true, () => setZoom(percent)));
  // (the menus take & as the letter's mark: a title with none keeps its text)
  return items.map((entry) => ({ ...entry, label: entry.label.replace(/&/g, '&&') }));
}
menuButton($('#zoom-list'), () => t('zoom'), zoomListItems, 'above');

for (const button of $$<HTMLButtonElement>('[data-area-go]')) {
  button.addEventListener('click', () => {
    const go = button.dataset.areaGo!;
    if (go === 'publish') tell(t('publishNotYet'));
    else if (go === 'score' && !current) tell(t('noScoreOpen'));
    else setArea(go as 'home' | 'score');
  });
}
$('#logo').addEventListener('click', () => setArea('home'));
// Leaving the page with a score not saved: the browser asks (the desktop asks before quitting, score by score)
addEventListener('beforeunload', (event) => {
  if (scores.some((score) => score.needSave) || ink?.pending || inkKept.size || cloud?.busy) event.preventDefault();
});

// --- Home: the recent scores

let recents: Recent[] = [];
const thumbUrls: string[] = [];
const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

function formatModified(time: number): string {
  const date = new Date(time);
  const now = new Date();
  const clock = date.toLocaleTimeString(langTag, { hour: '2-digit', minute: '2-digit' });
  const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((day(now) - day(date)) / 86_400_000);
  if (days === 0) return t('today', clock);
  if (days === 1) return t('yesterday', clock);
  return date.toLocaleDateString(langTag, date.getFullYear() === now.getFullYear() ? { day: 'numeric', month: 'long' } : { dateStyle: 'long' });
}

async function renderRecent(): Promise<void> {
  recents = await listRecent();
  const query = fold($<HTMLInputElement>('#search').value.trim());
  const shown = query ? recents.filter((r) => fold(recentNameOf(r.name)).includes(query)) : recents;
  for (const url of thumbUrls.splice(0)) URL.revokeObjectURL(url);
  const table = $('#recent');
  const body = table.querySelector('tbody')!;
  body.replaceChildren(
    ...shown.map((entry) => {
      const row = document.createElement('tr');
      const thumbCell = document.createElement('td');
      if (entry.thumb) {
        const img = document.createElement('img');
        const url = URL.createObjectURL(entry.thumb);
        thumbUrls.push(url);
        img.src = url;
        img.alt = '';
        img.className = 'thumb';
        img.width = 36;
        thumbCell.append(img);
      } else {
        const blank = document.createElement('span');
        blank.className = 'thumb blank';
        thumbCell.append(blank);
      }
      const nameCell = document.createElement('td');
      const open = document.createElement('button');
      open.type = 'button';
      open.className = 'rec-name';
      open.textContent = recentNameOf(entry.name);
      open.title = entry.name;
      open.addEventListener('click', (event) => {
        event.stopPropagation();
        void openRecent(entry.id);
      });
      nameCell.append(open);
      const place = knownPlace(entry.cloud);
      if (cloud && place) nameCell.append(cloud.whereOf(place));
      const modified = document.createElement('td');
      modified.className = 'rec-meta';
      modified.textContent = formatModified(entry.modified);
      const pages = document.createElement('td');
      pages.className = 'rec-meta c3';
      pages.textContent = entry.pages === undefined ? '' : entry.pages === 1 ? t('pageCount1') : t('pagesCount', entry.pages);
      row.append(thumbCell, nameCell, modified, pages);
      row.addEventListener('click', () => void openRecent(entry.id));
      return row;
    }),
  );
  table.hidden = shown.length === 0;
  $('#no-recent').hidden = recents.length > 0;
  const noMatch = $('#no-match');
  noMatch.hidden = !(recents.length > 0 && shown.length === 0);
  noMatch.textContent = t('noMatch', $<HTMLInputElement>('#search').value.trim());
  placeSupportStrip();
}

async function openRecent(id: string): Promise<void> {
  const entry = await getRecent(id);
  if (!entry) {
    tell(t('recentGone'));
    await renderRecent();
    return;
  }
  // Item L84c: one that lives in Google Drive or OneDrive, as it is there now if the page can tell
  const place = knownPlace(entry.cloud);
  if (place) {
    const it = await loadCloud().catch(() => null);
    const newest = scores.some((score) => score.id === id) ? null : await it?.newest(place);
    it?.warm(place.service);
    if (newest) return openFromCloud(newest.bytes, newest.file, id);
  }
  // An .mscx comes with the folder's files the list kept, and does not ask for its folder again.
  const from: FromFolder | undefined =
    suffixOf(entry.name) === 'mscx'
      ? {
          files: await Promise.all((entry.folder ?? []).map(async (other) => ({ path: other.path, bytes: new Uint8Array(await other.file.arrayBuffer()) }))),
          dir: entry.dir,
        }
      : undefined;
  if (place) cloudFiles.add(entry.file);
  await openFile(entry.file, entry.name, entry.id, entry.modified, from, entry.handle, false, undefined, false, undefined, undefined, undefined, undefined, undefined, undefined, place);
}

$('#search').addEventListener('input', () => void renderRecent());

for (const button of $$<HTMLButtonElement>('[data-home-page]')) {
  button.addEventListener('click', () => showHomePage(button.dataset.homePage!));
}
/** Shows one of Home's pages (the rail's Scores, Plugins…). Item L10q: Plugins is built, with its own code and
 *  pictures, when first shown. */
function showHomePage(name: string): void {
  for (const other of $$('[data-home-page]')) {
    if (other.dataset.homePage === name) other.setAttribute('aria-current', 'page');
    else other.removeAttribute('aria-current');
  }
  for (const page of $$('[data-home]')) {
    // (each one from its top: they share the scroll)
    if (page.hidden && page.dataset.home === name) $('#home').scrollTop = 0;
    page.hidden = page.dataset.home !== name;
  }
  if (name === 'support') void first('support', () => import('./supportPage')).then(({ fillSupportPage }) => fillSupportPage($('[data-home="support"]')));
  if (name === 'plugins') void import('./pluginsPage').then(({ showPluginsPage }) => showPluginsPage($('[data-home="plugins"]'), pluginsPageHost));
}
/** Item L39: the support page, from the rail, the strip or the ask after "Good". The two last go away as it opens, and the
 *  keyboard goes to the page's name. */
function openSupport(onde: SupportFrom): void {
  const page = $('[data-home="support"]');
  if (page.hidden || app.dataset.area !== 'home') appEvent('support_open', { onde });
  if (app.dataset.area !== 'home') setArea('home');
  showHomePage('support');
  if (onde !== 'barra') page.querySelector('h1')!.focus();
}
startVitrine();
const supportStrip = startSupport(openSupport, $('#new-score'));
/** Item L10q: Plugins > Manage plugins… (ExtensionsUiActions' "manage-plugins": Home > Plugins, the home page shown). */
function managePlugins(): void {
  setArea('home');
  showHomePage('plugins');
}
/** Item L10q: a plugin's action from the Plugins menu, done as the engine's action "plugin-run" (undone as one change).
 *  Its script comes from pluginScripts.ts, downloaded when a plugin first runs (item L10q2). */
async function runPluginAction(plugin: Plugin, pluginAction: PluginAction): Promise<void> {
  // (item L10q4: a user's plugin's script read from its files, with the JavaScript files a QML plugin imports)
  const script: { source: string; qml: boolean; libs?: string; accept?: string; open?: string; buttons?: Record<string, string>; form?: true } | undefined | null = plugin.removable
    ? await import('./userPlugins').then(({ userScript }) => userScript(plugin, pluginAction)).catch(() => null)
    : (await import('./pluginScripts')).SCRIPTS[`${plugin.uri}#${pluginAction.code}`];
  if (!script) return tell(t('pluginFailed', plugin.title));
  // (item L22: a built-in plugin by its name; one the person installed, without it)
  appEvent('plugin_run', { plugin: pluginName(plugin.uri, PLUGINS.includes(plugin)) });
  const run = async (more: object = {}): Promise<Record<string, unknown> | null> => {
    const args = { source: script.source, lang: languageCode(), func: script.qml ? '__leveOnRun' : pluginAction.func, ...(script.qml ? { qml: true } : {}), ...(script.libs ? { libs: script.libs } : {}), ...more };
    const result = await noteAction('plugin-run', JSON.stringify(args));
    if (result && !result.done) tell(t('pluginFailed', plugin.title));
    return result?.done ? (result.pluginIds ?? null) : null;
  };
  // Item L10q6: a window that stays open (Lilypond Lyrics), whose buttons each run their code with its controls, which
  // come back as the script left them; its bindings that read the score are run when it opens (with the QML's
  // Component.onCompleted, as when the desktop makes it), its buttons without
  if (script.buttons && script.open !== undefined) {
    const { openPluginPanel } = await import('./pluginWindows');
    const { buttons, open } = script;
    const title = pluginAction.title || plugin.title;
    openPluginPanel(plugin, pluginAction, (button, ids) =>
      run(button ? { func: '__leveAccept', accept: buttons[button], ids, title, completed: false } : { func: '__leveAccept', accept: open, ids, title }),
    );
    return;
  }
  // Item L10q8: a user's plugin with a window, drawn from its QML; each of its handlers runs with the window's controls
  if (script.form) {
    const [{ openQmlWindow }, { userFileUrl }, locale] = await Promise.all([import('./qmlWindow'), import('./userPlugins'), import('./qmlLocale')]);
    // (item L10q16: the app's language for the dates of its bindings, and every locale's data when it names one)
    locale.setQmlLanguage(languageCode());
    if (locale.namesLocale(script.source)) locale.setLocaleTables(await locale.localeTables());
    const title = pluginAction.title || plugin.title;
    openQmlWindow(
      script.source,
      title,
      (accept, ids, more) => run({ func: '__leveAccept', accept, ids, title, ...more }),
      `${plugin.uri}#${pluginAction.code}`,
      (relative) => userFileUrl(plugin, pluginAction, relative),
      (window) => void engine.request('pluginClosed', { window }).catch(() => undefined),
    );
    return;
  }
  if (script.accept === undefined) return void (await run());
  // Item L10q3: a plugin with a window: its window, whose button that acts runs the plugin with the window's controls
  const { openPluginWindow } = await import('./pluginWindows');
  openPluginWindow(
    plugin,
    pluginAction,
    (ids, root) => void run({ func: '__leveAccept', accept: script.accept, ids, title: pluginAction.title || plugin.title, ...(root ? { root } : {}) }),
    script.source,
  );
}
const pluginsHost = {
  run: (plugin: Plugin, pluginAction: PluginAction) => void runPluginAction(plugin, pluginAction),
  canRun: () => needsScore.enabled(),
  why: () => t('noScoreOpen'),
};
/** Item L10q4: a plugin's action run by its shortcut (ExtensionsActionController::onExtensionTriggered): an enabled
 *  plugin's runs; a disabled one's asks first whether to enable it ("The plugin “%1” is currently disabled…", No and
 *  Yes), and Yes enables it and runs it. */
async function pluginByShortcut(plugin: Plugin, pluginAction: PluginAction): Promise<void> {
  if (!enabledPlugins().has(plugin.uri)) {
    const { ask } = await import('./dialog');
    const answer = await ask(pluginWord('askEnable').replace('%1', plugin.title), pluginWord('askEnableAlt'), [
      { label: t('no'), value: 'no' },
      { label: t('yes'), value: 'yes', primary: true },
    ]);
    if (answer !== 'yes') return;
    setEnabled(plugin.uri, true);
  }
  if (!runnablePlugin(pluginAction)) return tell(t('notYet'));
  if (!pluginsHost.canRun()) return tell(pluginsHost.why());
  pluginsHost.run(plugin, pluginAction);
}
/** Item L10q4: the shortcut an app action has now: its own (MuseScore's), or what is left of it after a plugin's
 *  shortcut took one of its keys (Reassign shortcut, kept with the user's shortcuts) */
const appShortcut = (code: string, mscShortcut?: string): string | undefined => userShortcuts()[code] ?? mscShortcut;
/** Whether a key still runs an app action (not when a plugin took it) */
const keyRunsAction = (code: string, key: string): boolean => {
  const own = userShortcuts()[code];
  return own === undefined || sequencesOf(own).includes(key);
};
const pluginsPageHost = {
  /** Item L10r: "Edit shortcut" opens Preferences > Shortcuts with the plugin's actions searched, as the desktop does
   *  (ExtensionsListModel::editShortcut: muse://preferences?currentPageId=shortcuts, the action code's base) */
  editShortcut(plugin: Plugin, opener: HTMLElement | null, closed: () => void): void {
    const search = pluginActionCode(plugin.uri, '').replace(/\?action=$/, '');
    void import('./preferencesDialog').then(({ showPreferences }) => showPreferences(opener, preferencesHost, { page: 'shortcuts', search, closed }));
  },
};
// Item L10r: Preferences > Folders > Plugins, a folder of the computer, is read again at each visit (a permission the
// browser gave before is used; else the folder is read when a plugin of it runs)
try {
  if (localStorage.getItem(PLUGINS_FOLDER_STORE)) void import('./userPlugins').then(({ reloadUserPlugins }) => reloadUserPlugins()).catch(() => {});
} catch {
  // (no storage: no folder)
}

// --- Opening: the button, Ctrl+O, drag and drop

/** The file types of MuseScore's Open dialog (ProjectActionsController::selectScoreOpeningFile), in its order and
 *  with its names, of the formats the engine opens; like it, no "All files". A browser takes no "~" in a suffix, so
 *  a backup (.mscz~) opens by a drop, or from the file input. */
const OPEN_TYPES: [Parameters<typeof t>[0], string[]][] = [
  ['openScoreFiles', ['mscz']],
  ['openMusicXml', ['mxl', 'musicxml', 'xml']],
  ['openMidi', ['mid', 'midi', 'kar']],
  ['openMnx', ['mnx', 'json']],
  ['openMuseData', ['md']],
  ['openCapella', ['cap', 'capx']],
  ['openBb', ['mgu', 'sgu']],
  ['openOverture', ['ove', 'scw']],
  ['openBww', ['bmw', 'bww']],
  ['openGuitarPro', ['gtp', 'gp3', 'gp4', 'gp5', 'gpx', 'gp']],
  ['openPowerTab', ['ptb']],
  ['openMei', ['mei']],
  ['openTablEdit', ['tef']],
  ['openFolders', ['mscx']],
  ['openDeveloper', ['mscs']],
];
interface OpenPicker {
  showOpenFilePicker?(options: {
    id?: string;
    startIn?: string;
    types?: { description: string; accept: Record<string, string[]> }[];
    excludeAcceptAllOption?: boolean;
  }): Promise<FileSystemFileHandle[]>;
}
const openPicker = window as unknown as OpenPicker;

/** File > Open, the button and Ctrl+O. In Chrome and Edge the browser's open dialog, as in the prototype, which gives
 *  the page the file itself (item L6k): Save writes into it, and the folder of an .mscx is asked for starting
 *  there. It starts where the last score was opened (the id), or in Documents, as the desktop starts in its Scores
 *  folder. Elsewhere (Firefox, Safari, a phone) the page's file input. */
async function pickFile(): Promise<void> {
  if (typeof openPicker.showOpenFilePicker !== 'function') {
    fileInput.click();
    return;
  }
  let handle: FileSystemFileHandle;
  try {
    const types: typeof OPEN_TYPES = [['openAllTypes', [...OPEN_TYPES.flatMap(([, suffixes]) => suffixes), KEPT_SUFFIX]], ...OPEN_TYPES];
    [handle] = await openPicker.showOpenFilePicker({
      id: 'notavia-open',
      startIn: 'documents',
      ...openFilter(types.map(([key, suffixes]) => ({ description: t(key), accept: { 'application/octet-stream': suffixes.map((suffix) => `.${suffix}`) } }))),
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return;
    // Refused (no click to answer, for instance): the file input, as in the other browsers.
    console.warn('the open dialog was refused, using the file input:', error);
    fileInput.click();
    return;
  }
  const file = await handle.getFile();
  await openFile(file, file.name, recentId(file), file.lastModified, undefined, handle);
}
$('#open').addEventListener('click', () => void pickFile());
fileInput.addEventListener('change', () => {
  const file = fileInput.files?.[0];
  if (file) void openFile(file, file.name, recentId(file), file.lastModified);
  fileInput.value = '';
});
document.addEventListener('dragover', (event) => {
  if (!event.dataTransfer?.types.includes('Files')) return;
  event.preventDefault();
  event.dataTransfer.dropEffect = 'copy';
  document.body.classList.add('dropping');
});
document.addEventListener('dragleave', (event) => {
  if (!event.relatedTarget) document.body.classList.remove('dropping');
});
document.addEventListener('drop', (event) => {
  event.preventDefault();
  document.body.classList.remove('dropping');
  const file = event.dataTransfer?.files[0];
  // Item L10q4: a plugin (a .mext, as the desktop's drop installs one: DragTarget::Extension; or a .qml) is installed,
  // and Home > Plugins shows it
  if (file && /\.(mext|qml)$/i.test(file.name)) {
    const given = [...event.dataTransfer!.files].filter((f) => /\.(mext|qml)$/i.test(f.name)).map((f) => ({ path: f.name, file: f as Blob }));
    managePlugins();
    void import('./pluginsPage').then(({ installGiven }) => installGiven(given));
    return;
  }
  // Item L23c: images dropped together go to File > Convert file… together, as the desktop's drop does
  const dropped = [...(event.dataTransfer?.files ?? [])];
  if (dropped.length > 1 && dropped.every((f) => CONVERTIBLE.test(f.name))) {
    offerConversion(dropped);
    return;
  }
  if (file) void openFile(file, file.name, recentId(file), file.lastModified);
});

// --- File > Convert file… (item L23c of docs/LEVE.md: convertFile.ts, downloaded when first used)

/** The files the conversion service reads, and the ones whose sound it does (convertRules.ts's categoryOf), kept here so
 *  the app does not download the rules to know a dropped file is one. */
const CONVERTIBLE = /\.(pdf|png|jpe?g|hei[cf]|mp3|wav|flac|m4[ap]|aac|mp4|mov|m4v|webm)$/i;
const convertHost: import('./convertFile').ConvertHost = {
  open: async (given, from, numbered) => {
    // Item L49: its measures counted on, a pickup out of the count (what was heard has it so already, from the MIDI's importer)
    const { countMeasures } = await import('./numberMeasures');
    const file = /\.musicxml$/i.test(given.name) ? new File([countMeasures(await given.text())], given.name, { type: given.type }) : given;
    const id = `convert\u0000${file.name}\u0000${Date.now()}`;
    // Item L23n: what it was converted from, next to it (without it when the pane does not come)
    // (item L23x: its places from the file as it came, whose breaks are the original's systems; openFile may take them out)
    const original = from && (await loadOriginal().then(async ({ makeOriginal }) => makeOriginal(from.files, from.kind, await file.arrayBuffer(), from.pages, from.empty), () => undefined));
    // Item L23o: and the notes the converter was least sure of, to check
    const review = await loadReview(file).catch(() => undefined);
    // Item L33: and its tempo, when the converter found none (what it heard has one of its own)
    const tempo = from && (await loadTempo(file).catch(() => undefined));
    // Item L42b: and its measures that don't add up, for the same ones
    const odd = from && (await loadMeasures(file).catch(() => undefined));
    // Item L50c: and whether one mark is on almost all its notes
    const sameMark = await loadSameMark(file).catch(() => undefined);
    // Item L49: and the option to number all its measures
    const numbers = await loadNumbers().catch(() => undefined);
    await openFile(file, file.name, id, Date.now(), undefined, undefined, false, undefined, true, original, review, tempo, odd, sameMark, numbers);
    if (numbered() && numbers && current?.numbers === numbers) await numberBar?.set(true);
    return scores.some((s) => s.id === id);
  },
  seePage: (at) => {
    setOriginalOpen(true);
    originalPane?.goTo(at);
  },
  tell,
  leave: () => desk.focus({ preventScroll: true }),
  support: () => openSupport('boa'),
};
function openConvert(files: File[] = []): void {
  void import('./convertFile').then(({ showConvert }) => showConvert(convertHost, files));
}
function offerConversion(files: File[]): void {
  void import('./convertFile').then(({ offerConversion: offer }) => offer(convertHost, files));
}

// --- Panels

const PANELS: Record<string, 'palettes' | 'layout' | 'properties' | 'selectionFilter' | 'history' | 'mixer' | 'braille' | 'percussion'> = {
  palettes: 'palettes',
  layout: 'layout',
  properties: 'properties',
  selection: 'selectionFilter',
  history: 'history',
  mixer: 'mixer',
  braille: 'braille',
  percussion: 'percussion',
};
/** MuseScore opens the palettes at first; on a tablet or phone the panel would cover the score, so none is open. */
let panel: string | null = narrow.matches ? null : 'palettes';
const panelEl = $('#panel');

// The Mixer panel (mixer.ts) is downloaded when it first opens.
let mixer: import('./mixer').Mixer | null = null;
/** The sound font's index, for the mixer's sound menus: downloaded when one first opens (playing downloads the same). */
let soundIndex: Promise<import('./soundParts').SoundFontIndex | null> | null = null;
const panelBody = $('#panel .p-body');
const panelEmpty = $('#panel .p-body .empty');
const panelMore = $<HTMLButtonElement>('#panel-more');
// The Layout panel (layout.ts, item L5l), downloaded when it first opens, as the Mixer.
let layout: import('./layout').Layout | null = null;
/** The notation the Layout panel last asked about (its "More options" is built again for another, item L5l9). */
let notationShown: { score: OpenScore | null; view: number; serial: number } = { score: null, view: -1, serial: 0 };
function showLayout(): void {
  const open = panel === 'layout';
  if (layout) layout.el.hidden = !open;
  if (!open) {
    layout?.closeSettings();
    return;
  }
  if (layout) {
    void layout.refresh();
    return;
  }
  void loadLayout();
}
/** The Layout panel made (hidden unless it is the panel open), when first needed. */
function loadLayout(): Promise<void> {
  return first('layout', () => import('./layout').then(({ Layout }) => {
    layout = new Layout({
      engine,
      ready: async () => {
        if (!current) return false;
        await currentInEngine();
        return true;
      },
      setVisible: setPartVisible,
      setStaffVisible: (staff, visible, part) => layoutAction(['staffVisible', staff, visible, part]),
      addStaff: (part) => layoutAction(['staffAdd', part]),
      move: (staves, list, destination, after) => layoutAction(['layoutMove', staves, list, destination, after]),
      remove: (staves, list) => layoutAction(['layoutRemove', staves, list]),
      addToPart: (part, index) => layoutAction(['partAdd', part, index]),
      change: layoutAction,
      hasParts: () => !!current?.parts.excerpts.length,
      notation: () => {
        const serial = shownNotationSerial();
        return serial === null || !current ? null : { serial, main: current.parts.view < 0 };
      },
      tell,
      sounds: soundHost,
    });
    panelBody.append(layout.el);
    showLayout();
  }));
}

/** A number that changes each time another notation is shown (the desktop's currentNotationChanged), or null when
 *  none is shown. */
function shownNotationSerial(): number | null {
  if (!current) return null;
  if (notationShown.score !== current || notationShown.view !== current.parts.view) {
    notationShown = { score: current, view: current.parts.view, serial: notationShown.serial + 1 };
  }
  return notationShown.serial;
}

/** The panel open shows what the engine now has (another score or notation, or a change of it). */
function refreshPanels(): void {
  if (panel === 'mixer') void mixer?.refresh();
  if (panel === 'layout') void layout?.refresh();
  if (panel === 'braille') braille?.notationChanged();
  if (panel === 'percussion') void percussion?.refresh();
  // (item L9r23: the legacy panel follows the notation shown)
  updateDrumsetPanelVisibility();
}

// The Percussion panel (percussion.ts, item L9r10), downloaded when it first opens: the pads of the note input's
// drumset, which write their drums as the drumset's keys do.
let percussion: import('./percussion').Percussion | null = null;
function showPercussion(): void {
  const open = panel === 'percussion';
  if (percussion) percussion.el.hidden = !open;
  if (!open) return;
  if (percussion) {
    void percussion.refresh();
    return;
  }
  void first('percussion', () => import('./percussion').then(({ Percussion }) => {
    percussion = new Percussion({
      engine,
      ready: drumsReady,
      // PercussionPanelModel::writePitch: "note-action" with the drum's pitch and the adding mode
      write: (pitch, mode) => {
        if (!noteCommand('note-action').enabled!()) {
          tell(noteCommand('note-action').why!());
          return false;
        }
        void noteAction('note-action', `${pitch} ${mode}`);
        return true;
      },
      // Item L9r17: PercussionPanelModel::playPitch (PlaybackController::playElements, with "Hear playback when editing"
      // on; the first press starts the audio engine, as a click on a note does)
      play: (pitch) => {
        if (!current || !playSettings.hearWhenEditing) return;
        hear(() => engine.request('playDrum', { pitch }));
      },
      // Item L9r17: NotationParts::replaceDrumset ("Edit drumset"), then the pads as they are now
      change: async (args) => {
        await noteAction('percussion-drumset', args);
        await percussion?.refresh();
      },
      // Item L9r20: Layout > "Notation preview" (ui/percussionPanelUseNotationPreview, kept with the preferences) and the
      // pads' previews, with their fonts ready
      notationPreview: () => appPrefs.percussionPanelUseNotationPreview,
      setNotationPreview: (on) => {
        appPrefs = { ...appPrefs, percussionPanelUseNotationPreview: on };
        saveAppPrefs(appPrefs);
      },
      previews: async (pitches, width, height, lines) => {
        const list = await engine.request('drumPreviews', { pitches, width, height, lines });
        await Promise.all(list.map((preview) => fontsReady(preview.fonts)));
        return list;
      },
      // Item L9r21: the fonts of Customize kit's drawings (the noteheads' icons and the drum's picture)
      fontsReady: (list) => fontsReady(list).then(() => {}),
      tell,
    });
    panelBody.append(percussion.el);
    showPercussion();
  }));
}

/** The engine has the score shown, with the drums' names in the app's language (Drumset::translatedName, with the
 *  status bar's texts); false with none shown. */
async function drumsReady(): Promise<boolean> {
  if (!current) return false;
  await giveStatusTexts();
  await currentInEngine();
  return true;
}

// Item L9r23: Drumset tools, the legacy percussion panel (drumsetPanel.ts), downloaded when it first opens. As
// NotationPageModel::doUpdateDrumsetPanelVisibility, it is open while the note input is on with a drumset and
// Preferences > Percussion > "Use legacy percussion panel" is on; it has no button to open or close it (the desktop's
// dock is not closable and is in no menu). It is a band under the score, on every screen.
let drumset: import('./drumsetPanel').DrumsetPanel | null = null;
let drumsetOpen = false;
function updateDrumsetPanelVisibility(): void {
  const open = !appPrefs.useNewPercussionPanel && !!current && app.dataset.area === 'score' && inNoteInput() && !!selectionShown?.bar?.kit;
  if (open === drumsetOpen) {
    // (DrumsetPanelView: on each change of the note input's state the drumset is looked at again)
    if (open) void drumset?.refresh();
    return;
  }
  drumsetOpen = open;
  if (drumset) drumset.el.hidden = !open;
  if (!open) {
    drumset?.clear();
    return;
  }
  if (drumset) {
    void drumset.refresh();
    return;
  }
  void first('drumset', () => import('./drumsetPanel').then(({ DrumsetPanel }) => {
    drumset = new DrumsetPanel({
      engine,
      ready: drumsReady,
      change: async (args) => {
        await noteAction('percussion-drumset', args);
      },
      fontsReady: (list) => fontsReady(list).then(() => {}),
      cells: async (width, height) => {
        if (!(await drumsReady())) return [];
        const list = await engine.request('drumCells', { width, height });
        await Promise.all(list.map((cell) => fontsReady(cell.fonts)));
        return list;
      },
      // DrumsetPalette::drumNoteClicked (setCurrentTrack and setDrumNote) and updateDrumset (setDrumNote)
      choose: (pitch, voice) => void noteAction('drum-note', voice === null ? String(pitch) : `${pitch} ${voice}`),
      // PaletteWidget::applyElementAtIndex (NotationInteraction::applyPaletteElement)
      apply: (pitch, shift) => void noteAction('drum-apply', `${pitch} ${shift ? 1 : 0}`),
      // DrumsetPalette::previewSound (PlaybackController::playElements, with "Hear playback when editing" on)
      play: (pitch) => {
        if (!current || !playSettings.hearWhenEditing) return;
        hear(() => engine.request('playDrum', { pitch }));
      },
    });
    drumset.el.classList.add('score-only');
    drumset.el.hidden = !drumsetOpen;
    app.append(drumset.el);
    // (item L9k: the messages stay over the band)
    dockWatch.observe(drumset.el);
    if (drumsetOpen) void drumset.refresh();
  }));
}

// Item L9k: View > Piano keyboard (pianoKeyboard.ts), a band under the score as the desktop's dock at the bottom, beside
// whichever panel is open; downloaded when it first opens. Its keys go to the notation's MIDI input as a MIDI keyboard's
// (midiInput.ts: MidiNoteInput.pianoKey), and it marks the selection's notes and the notes a MIDI key entered
// (PianoKeyboardController, which follows them while the panel is closed too).
let piano: import('./pianoKeyboard').PianoKeyboard | null = null;
/** The height of the bands under the score shown (Drumset tools and the piano keyboard), which the messages stay over
 *  (style.css's --dock). */
const dockWatch = new ResizeObserver(() => {
  let height = 0;
  for (const band of [drumset?.el, piano?.el, scoreTimeline?.el, doubtBar?.el, tempoBar?.el, measureBar?.el, sameMarkBar?.el, numberBar?.el, copyNotice?.el]) if (band && !band.hidden) height += band.offsetHeight;
  // (item L10n: and the Navigator's, when it is under the score)
  if (scoreNavigator?.under) height += scoreNavigator.el.offsetHeight;
  // (docs/CANETA.md: and the pen's bar, over the foot of the score)
  const penBar = document.querySelector<HTMLElement>('.ink-bar');
  if (penBar && !penBar.closest('[data-side="top"]')) height += penBar.offsetHeight + 14;
  document.documentElement.style.setProperty('--dock', `${height}px`);
});
let pianoOpen = false;
let pianoMarks: PianoMarks = { keys: new Set(), other: new Set(), fromMidi: false };
/** The selection's keys last marked: a selection state with other keys marks them (selectionChanged). */
let pianoSelectionKeys = '';
const pianoButton = $<HTMLButtonElement>('#rail-piano');
function setPianoOpen(open: boolean): void {
  pianoOpen = open;
  pianoButton.setAttribute('aria-expanded', String(open));
  if (piano) {
    piano.el.hidden = !open;
    if (open) piano.refresh();
    else piano.release();
    return;
  }
  if (!open) return;
  void first('piano', () => import('./pianoKeyboard').then(({ PianoKeyboard }) => {
    piano = new PianoKeyboard({
      key: (key, pressed) => midiNoteInput.pianoKey(key, pressed),
      hover: (key) => pianoHover(key),
      numberOfKeys: () => appPrefs.pianoKeyboardNumberOfKeys,
      setNumberOfKeys: (count) => {
        appPrefs = { ...appPrefs, pianoKeyboardNumberOfKeys: count };
        saveAppPrefs(appPrefs);
        piano?.numberOfKeysChanged();
      },
      close: () => {
        setPianoOpen(false);
        pianoButton.focus();
      },
    });
    piano.setMarks(pianoMarks);
    piano.el.hidden = !pianoOpen;
    app.append(piano.el);
    dockWatch.observe(piano.el);
    pianoButton.setAttribute('aria-controls', 'piano');
    if (pianoOpen) piano.refresh();
  }));
}
/** PianoKeyboardController::updateNotesKeys: the keys of `keys` by "MIDI input pitch" (written or sounding), marked as
 *  a MIDI key's (`fromMidi`, notesReceived) or as the selection's. */
function setPianoMarks(keys: PianoKeys, fromMidi: boolean): void {
  const written = appPrefs.midiUseWrittenPitch;
  pianoMarks = { keys: new Set(written ? keys[0] : keys[2]), other: new Set(written ? keys[1] : keys[3]), fromMidi };
  piano?.setMarks(pianoMarks);
}
{
  const { title, shortcut } = action('toggle-piano-keyboard');
  pianoButton.title = shortcut ? `${title} (${shortcut})` : title;
  pianoButton.addEventListener('click', () => setPianoOpen(!pianoOpen));
}

// Item L10n2: View > Timeline (timeline.ts), a band under the score as the desktop's dock at the bottom, downloaded when
// it first opens: the meta rows and the grid of measures by staff, which selects (leve::selectionTimeline).
let scoreTimeline: import('./timeline').Timeline | null = null;
let timelineOpen = false;
const timelineButton = $<HTMLButtonElement>('#rail-timeline');
function setTimelineOpen(open: boolean): void {
  timelineOpen = open;
  timelineButton.setAttribute('aria-expanded', String(open));
  markMore();
  if (scoreTimeline || !open) {
    scoreTimeline?.setOpen(open);
    return;
  }
  void first('timeline', () => import('./timeline').then(({ Timeline }) => {
    scoreTimeline = new Timeline({
      main: view,
      load: async () => {
        const score = current;
        if (!score) return null;
        // (the key signatures' and barlines' names in the app's language, as the status bar's)
        await giveStatusTexts();
        await currentInEngine();
        if (score !== current || inEngineScore() !== score) return null;
        return engine.request('timeline', {});
      },
      press: (what, modifiers) => void selectRequest('selectAction', { code: `timeline ${modifiers} ${what}` }),
      // Item L10n3: the eye of a staff's row (Timeline::toggleShow), and "Edit instruments" (dispatch("instruments"):
      // the Instruments dialog, as the Layout panel's Add > New instrument)
      toggleShow: (staff) => void layoutAction(['timelineShow', staff]),
      editInstruments: (opener) => void loadLayout().then(() => layout?.addInstruments(opener)),
      close: () => {
        setTimelineOpen(false);
        timelineButton.focus();
      },
    });
    app.append(scoreTimeline.el);
    dockWatch.observe(scoreTimeline.el);
    timelineButton.setAttribute('aria-controls', 'timeline');
    scoreTimeline.setOpen(timelineOpen);
  }));
}
// Item L23n: the photo or the PDF a score was converted from, next to it (original.ts), downloaded when the first one
// has been converted. It opens with the score; the rail's button closes it and opens it again.
let originalPane: import('./original').OriginalPane | null = null;
/** Item L81: a converted score's measures and selection (the Timeline's), and which measure of the original each one is. It
 *  is asked after each change and each selection, also with nothing of it shown, so each state of the undo stack is known
 *  as it was made, and where the change was. The engine answers in order, so an answer is of the last change told of. Null
 *  when the engine has another score. */
async function followScore(score: OpenScore): Promise<import('./followed').FollowedData | null> {
  const { followed } = score;
  if (!followed || inEngineScore() !== score) return null;
  const whole = score.parts.view < 0;
  const data = await engine.request('timeline', {}).catch((error: unknown) => {
    if (!engineRestarted(error)) console.warn('measures followed:', error);
    return null;
  });
  return data && (score.parts.view < 0) === whole ? followed.follow(data, whole) : null;
}
const originalButton = $<HTMLButtonElement>('#rail-original');
async function loadOriginal(): Promise<typeof import('./original')> {
  const module = await import('./original');
  if (!originalPane) {
    originalPane = new module.OriginalPane({
      load: async () => {
        const score = current;
        if (!score) return null;
        await currentInEngine();
        return score === current ? followScore(score) : null;
      },
      press: (measure, staff) => void selectRequest('selectAction', { code: `timeline 0 cell ${measure} ${staff}` }),
      close: () => {
        setOriginalOpen(false);
        originalButton.focus();
      },
    });
    app.append(originalPane.el);
    originalButton.setAttribute('aria-controls', 'original');
    // (the measures that came or went)
    view.watch((change) => {
      if (change.kind === 'reload') originalPane!.refresh();
    });
  }
  return module;
}
/** The original of the score shown, when it has one and it is open. */
function showOriginal(): void {
  const original = current?.original;
  originalButton.hidden = !original;
  originalButton.setAttribute('aria-expanded', String(!!original?.open));
  originalPane?.show(original?.open ? original : null, current?.source.bytes);
}
function setOriginalOpen(open: boolean): void {
  if (!current?.original) return;
  current.original.open = open;
  showOriginal();
}
originalButton.title = t('original');
originalButton.addEventListener('click', () => setOriginalOpen(!current?.original?.open));

// Item L23o: the notes the converter was least sure of (doubtBar.ts), ringed on the pages, with the band under the score
// that goes through them. Downloaded when a converted file says how sure it was of its notes. The rail's button closes
// it and opens it again.
let doubtBar: import('./doubtBar').DoubtBar | null = null;
const doubtsButton = $<HTMLButtonElement>('#rail-doubts');
/** The plugins' interface's request for a script that answers in `out` (doubtNotes.ts, fitSystems.ts). */
const askArgs = (source: string, func = '__leveAsk') => JSON.stringify({ source: '', func, accept: source, ids: { out: { value: null } } });
/** Item L23x: a script's numbers about the score just opened, before it has a tab; null when it could not answer. */
async function askLines(source: string): Promise<number[] | null> {
  try {
    const result = await engine.request('action', { code: 'plugin-run', args: askArgs(source), view: view.noteInputView(), errors: errorsState() });
    const value = (result.pluginIds?.out as { value?: unknown } | undefined)?.value;
    return Array.isArray(value) ? (value as number[]) : null;
  } catch (error) {
    if (engineRestarted(error)) throw error;
    return null;
  }
}
/** A look at the score by the plugins' interface (leveplugins.cpp), or a selection by it, in turn with the actions; null
 *  when it can't be: another score, a part, or a text being edited, which it would end. */
function askScore(source: string, select = false, func?: string): Promise<unknown> {
  const score = current;
  const run = selectionQueue.then(async () => {
    if (!score || score !== current || score.parts.view >= 0 || view.textShown) return null;
    await currentInEngine();
    if (score !== current || inEngineScore() !== score) return null;
    const result = await engine.request('action', { code: 'plugin-run', args: askArgs(source, func), view: view.noteInputView(), errors: errorsState() });
    if (score !== current) return null;
    if (result.edit) notationEdited(score, result.edit.op, result.edit.shown);
    if (select || (func && result.edit)) applySelection(result.selection);
    return (result.pluginIds?.out as { value?: unknown } | undefined)?.value ?? null;
  });
  selectionQueue = run.then(() => {}, () => {});
  return run;
}
// docs/CANETA.md: Click | Draw, at the end of the note input bar. The pen mode (ink/inkMode.ts) is downloaded when Draw is
// chosen, and is there only while a score is shown; with it off, the pen and the finger do what they always did.
let ink: import('./ink/inkMode').InkMode | null = null;
let inkScore: OpenScore | null = null;
/** The ink not converted of each score, there again when Draw is */
const inkKept = new Map<OpenScore, import('./ink/inkMode').InkLeft>();
/** The view and the zoom the score had before Draw */
let inkView: { mode: ViewMode; zoom: number; type: ZoomType; scroll: [number, number] } | null = null;
let inkTurning: Promise<void> = Promise.resolve();
const DRAW_KEPT = 'leve-draw';
const kept = (key: string, value?: string): string | null => {
  try {
    if (value === undefined) return localStorage.getItem(key);
    localStorage.setItem(key, value);
  } catch {
    // (a private window keeps nothing)
  }
  return null;
};
let drawing = kept(DRAW_KEPT) === '1';
/** The ways to write. Item L73: where there is width the choice is at the end of the note input bar; on a phone it hangs from
 *  the pencil of the playback toolbar, out of the way of the durations and of the score. A third way is one more button in
 *  index.html (its data-write), a drawing i-write-<way>, and its case in write() and writingNow(). */
type Way = 'click' | 'draw';
const ways = $('#draw-mode');
const wayButtons = [...ways.querySelectorAll<HTMLButtonElement>('[data-write]')];
const pencil = $<HTMLButtonElement>('#write');
const WAY_KEPT = 'leve-write';
/** The way the pencil writes: the last one used */
let lastWay: Way = drawing || kept(WAY_KEPT) === 'draw' ? 'draw' : 'click';
const writingNow = (): Way | null => (drawing ? 'draw' : selectionShown?.input && app.dataset.area === 'score' ? 'click' : null);
/** The pencil and the ways as they are now */
function showWays(): void {
  const now = writingNow();
  if (now && now !== lastWay) kept(WAY_KEPT, (lastWay = now));
  // (in the bar one of the two is always on: a click or a touch does what it does without Draw)
  for (const button of wayButtons) button.setAttribute('aria-pressed', String(button.dataset.write === (onPhone.matches ? now : (now ?? 'click'))));
  pencil.setAttribute('aria-pressed', String(!!now));
  pencil.querySelector('use')!.setAttribute('href', `#i-write-${lastWay}`);
  const name = `${actionTitle('note-input')}: ${t(lastWay === 'draw' ? 'drawDraw' : 'drawClick')}`;
  if (pencil.title !== name) {
    pencil.title = name;
    pencil.setAttribute('aria-label', name);
  }
}
async function write(way: Way): Promise<void> {
  if (way === writingNow()) return;
  if (way === 'draw') return setDrawing(true);
  if (drawing) {
    setDrawing(false);
    await inkTurning;
  }
  if (onPhone.matches && !inNoteInput()) COMMANDS['note-input'].run();
}
let waysTimer = 0;
/** The ways, for whoever wants another than the one the pencil took: gone at the next touch, or by itself */
function openWays(open: boolean): void {
  clearTimeout(waysTimer);
  ways.toggleAttribute('data-open', open);
  pencil.setAttribute('aria-expanded', String(open));
  if (!open) return;
  // (from the pencil's edge, as far as the screen goes)
  const edge = ways.parentElement!.getBoundingClientRect().right;
  ways.style.right = `${Math.max(4, Math.min(edge - pencil.getBoundingClientRect().right, edge - ways.offsetWidth - 4))}px`;
  waysTimer = window.setTimeout(() => (ways.contains(document.activeElement) ? openWays(true) : openWays(false)), 6000);
}
function placeWays(): void {
  openWays(false);
  if (onPhone.matches) $('.tp').after(ways);
  else $('#notes').after(ways);
  showWays();
}
onPhone.addEventListener('change', placeWays);
document.addEventListener('pointerdown', (event) => {
  const { target } = event;
  if (ways.hasAttribute('data-open') && target instanceof Node && !ways.contains(target) && !pencil.contains(target)) openWays(false);
}, true);
for (const el of [pencil, ways]) {
  el.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !ways.hasAttribute('data-open')) return;
    event.preventDefault();
    event.stopPropagation();
    if (ways.contains(document.activeElement)) pencil.focus();
    openWays(false);
  });
}
pencil.addEventListener('mousedown', (event) => event.preventDefault());
// One tap writes, or ends the writing, as before; another way is one more
pencil.addEventListener('click', () => {
  const command = COMMANDS['note-input'];
  const now = writingNow();
  if (!now && command.enabled?.() === false) return tell(command.why?.() ?? t('notYet'));
  if (now === 'draw') setDrawing(false);
  else if (now) command.run();
  else void write(lastWay);
  openWays(true);
});
for (const button of wayButtons) {
  button.addEventListener('mousedown', (event) => event.preventDefault());
  button.addEventListener('click', () => {
    if (ways.contains(document.activeElement) && ways.hasAttribute('data-open')) pencil.focus();
    openWays(false);
    void write(button.dataset.write as Way);
  });
}
function setDrawing(on: boolean): void {
  drawing = on;
  kept(DRAW_KEPT, on ? '1' : '0');
  // (who has used it needs no word that it is there)
  if (on) kept('leve-draw-hint', '1');
  showDrawing();
}
function showDrawing(): void {
  showWays();
  app.toggleAttribute('data-draw', drawing);
  if (drawing || ink) inkTurning = inkTurning.then(turnInk).catch(drawFailed);
}
/** The mode did not come, or could not go on: off, with the score as it is */
function drawFailed(error: unknown): void {
  console.error('draw:', error);
  if (ink) keepInk();
  setDrawing(false);
  tell(t('drawFailed'));
}
function keepInk(): void {
  const left = ink?.stop();
  if (inkScore && left) inkKept.set(inkScore, left);
  else if (inkScore) inkKept.delete(inkScore);
  ink = null;
  inkScore = null;
}
async function turnInk(): Promise<void> {
  const wanted = drawing && app.dataset.area === 'score' ? current : null;
  if (wanted === inkScore) return;
  if (ink) {
    const score = inkScore;
    if (score === current && (await ink.settle())) tell(t('drawKept', ink.pending));
    keepInk();
    if (score === current && inkView && current) {
      const { mode, zoom, type, scroll } = inkView;
      if (horizontalView() && mode !== 'continuous') await noteAction(`view-mode-${mode}`);
      setZoom(zoom * 100, undefined, type);
      [desk.scrollLeft, desk.scrollTop] = scroll;
    }
  }
  inkView = null;
  if (!wanted) return;
  const { InkMode } = await import('./ink/inkMode');
  // (the note input the pencil has just asked for, still on its way: arriving after Draw, it would end it)
  await selectionQueue;
  if (current !== wanted || !drawing) return;
  inkScore = wanted;
  if (inNoteInput()) {
    await noteAction('action://notation/cancel');
    // ("Normal mode" would lie over the switch on a phone, and the pen's bar says what to do)
    if (toast.textContent === t('normalMode')) toast.textContent = '';
  }
  inkView = { mode: wanted.parts.viewMode ?? 'page', zoom: view.zoom, type: wanted.zoomType ?? 0, scroll: [desk.scrollLeft, desk.scrollTop] };
  if (wanted.parts.view < 0 && pageView()) await noteAction('view-mode-continuous');
  if (current !== wanted || !drawing) return void (inkScore = null);
  const run = (source: string, show = false): Promise<unknown> => askScore(source, show, '__leveInk');
  /** The engine's own Copy and Paste, beside the system's clipboard */
  const clip = (code: string, clipboard?: string): Promise<string | boolean | null> => {
    const work = selectionQueue.then(async () => {
      await currentInEngine();
      if (current !== wanted) return null;
      const result = await engine.request('action', { code, view: view.noteInputView(), errors: errorsState(), clipboard });
      if (result.edit && current === wanted) notationEdited(wanted, result.edit.op, result.edit.shown);
      return clipboard === undefined ? (result.copied ?? null) : !!result.edit;
    });
    selectionQueue = work.then(() => {}, () => {});
    return work;
  };
  ink = new InkMode({
    view,
    desk,
    app,
    run,
    selected: () => !!selectionShown && !selectionShown.none,
    ranged: () => !!selectionShown?.range,
    copy: () => clip('action://notation/copy') as Promise<string | null>,
    paste: async (copied) => !!(await clip(PASTE, copied)),
    sound: (pitch) => {
      if (!playSettings.hearWhenEditing) return;
      midiSound([0x90 | (pitch << 8) | (80 << 16)], 1);
      setTimeout(() => midiSound([0x80 | (pitch << 8)], 1), 260);
    },
    undo: () => undoRedo(false),
    canUndo: () => !!current?.parts.undo,
    redo: () => undoRedo(true),
    canRedo: () => !!current?.parts.redo,
    zoomBy: (by) => setZoom(view.zoom * by * 100, { x: 0, y: desk.clientHeight / 2 }),
    blocked: () => (current && current.parts.view >= 0 ? 'part' : null),
    fail: drawFailed,
  });
  const penBar = document.querySelector('.ink-bar');
  if (penBar) dockWatch.observe(penBar);
  const left = inkKept.get(wanted);
  if (left) ink.restore(left);
  const why = await ink.begin();
  if (why && ink && inkScore === wanted) {
    setDrawing(false);
    tell(why);
  }
}
/** What waits as ink becomes notes, where it is sure, before the score is played, saved, exported or printed */
async function settleInk(): Promise<void> {
  if (ink?.pending && (await ink.settle())) ink?.note(t('drawKept', ink.pending));
}
// The first time a pen touches the score with Draw off, one word that it can write
desk.addEventListener('pointerdown', (event) => {
  if (event.pointerType !== 'pen' || drawing || kept('leve-draw-hint')) return;
  kept('leve-draw-hint', '1');
  tell(t(onPhone.matches ? 'drawHintPhone' : 'drawHint'));
});

/** The measures of the score shown (the Timeline's), or null with one of its parts shown. */
async function scoreMeasures(): Promise<import('./followed').FollowedData | null> {
  const score = current;
  if (!score || score.parts.view >= 0) return null;
  await currentInEngine();
  return score === current ? followScore(score) : null;
}
async function loadReview(file: File): Promise<import('./doubtBar').Review | undefined> {
  const bytes = await file.arrayBuffer();
  // (what the converters write: doubts.ts)
  if (!/<!-- sure: |MDcf/.test(new TextDecoder('latin1').decode(bytes))) return undefined;
  const [{ DoubtBar, makeReview }, { NOTES, noteScript, readNotes }] = await Promise.all([import('./doubtBar'), import('./doubtNotes')]);
  if (!doubtBar) {
    doubtBar = new DoubtBar({
      view,
      timeline: scoreMeasures,
      notes: async (measures) => readNotes(await askScore(NOTES(measures))),
      select: async (note) => {
        await askScore(noteScript(note), true);
        view.showRect(note.page, note.x - 4 * note.space, note.y - 6 * note.space, note.w + 8 * note.space, note.h + 12 * note.space);
      },
      close: () => {
        if (current?.review) current.review.open = false;
        showReview();
        doubtsButton.focus();
      },
    });
    app.append(doubtBar.el);
    dockWatch.observe(doubtBar.el);
    doubtsButton.setAttribute('aria-controls', measureBar ? 'odd-measures doubts' : 'doubts');
  }
  return makeReview(bytes) ?? undefined;
}
// Item L33: the tempo of a score converted from a photo or a PDF, chosen in a band (tempoBar.ts) when the converter found
// none. Downloaded then. One band at a time: the notes to check come after it.
let tempoBar: import('./tempoBar').TempoBar | null = null;
async function loadTempo(file: File): Promise<import('./tempoBar').TempoAsk | undefined> {
  const xml = await file.text();
  // (a score with one downloads nothing; the ones of the movements after the first, L50, don't say how it begins)
  if (!xml.includes('<score-partwise') || /<metronome[\s>]|<sound\s[^>]*tempo=/.test(xml.slice(0, xml.search(/<\/measure>/)))) return undefined;
  const { TempoBar } = await import('./tempoBar');
  if (!tempoBar) {
    tempoBar = new TempoBar({ view, run: askScore, tell, leave: () => desk.focus({ preventScroll: true }) });
    app.append(tempoBar.el);
    dockWatch.observe(tempoBar.el);
  }
  return { closed: false };
}
// Item L42b: the measures of a score converted from a photo or a PDF whose notes don't add up to their time signature
// (measureBar.ts), in the same place: after the tempo to choose, before the notes to check. Downloaded with such a score.
let measureBar: import('./measureBar').MeasureBar | null = null;
async function loadMeasures(file: File): Promise<import('./measureBar').MeasureReview> {
  const [module, { unreadRests }] = await Promise.all([import('./measureBar'), import('./oddMeasures')]);
  if (!measureBar) {
    measureBar = new module.MeasureBar({
      view,
      timeline: scoreMeasures,
      run: askScore,
      select: (measure, staff) => selectRequest('selectAction', { code: `timeline 0 cell ${measure} ${staff}` }),
      double: async (args) => !!(await noteAction('double-measures', args))?.done,
      found: showReview,
      tell,
      leave: () => desk.focus({ preventScroll: true }),
      close: () => {
        if (!current?.odd) return;
        current.odd.open = false;
        showReview();
        (doubtsButton.hidden ? desk : doubtsButton).focus({ preventScroll: true });
      },
    });
    app.append(measureBar.el);
    dockWatch.observe(measureBar.el);
    doubtsButton.setAttribute('aria-controls', doubtBar ? 'odd-measures doubts' : 'odd-measures');
  }
  return module.makeMeasureReview(unreadRests(await file.text()));
}
// Item L50c: a mark on almost all the notes of a converted score (sameMarkBar.ts), in the same place, before the others.
let sameMarkBar: import('./sameMarkBar').SameMarkBar | null = null;
async function loadSameMark(file: File): Promise<import('./sameMarkBar').SameMarkAsk> {
  const module = await import('./sameMarkBar');
  if (!sameMarkBar) {
    sameMarkBar = new module.SameMarkBar({ view, run: askScore, tell, leave: () => desk.focus({ preventScroll: true }) });
    app.append(sameMarkBar.el);
    dockWatch.observe(sameMarkBar.el);
  }
  return module.makeSameMark(await file.text());
}
// Item L78: the measures counted from 1 in each movement (movements.ts): under a converted score (numberBar.ts), and in Format,
// for any score. Downloaded with the first of them.
const movementsBefore = new WeakMap<OpenScore, import('./movements').MovementsBefore>();
/** The score shown's movements, and how they are counted; counted by movement, or not, when it is said */
async function countMovements(wanted?: boolean): Promise<import('./movements').Movements | null> {
  const score = current;
  if (!score || score.parts.view >= 0) return null;
  const { countByMovement, lookAtMovements } = await import('./movements');
  if (score !== current) return null;
  if (wanted === undefined) return lookAtMovements(askScore);
  const before = movementsBefore.get(score) ?? {};
  movementsBefore.set(score, before);
  return countByMovement(askScore, wanted, before);
}
/** Format > Number measures by movement: the other choice, or (from the search) the one by movement */
async function numberByMovement(wanted?: boolean): Promise<void> {
  const [{ nt }, now] = await Promise.all([import('./numberTexts'), countMovements()]);
  if (now && !now.starts.length) return tell(nt('oneMovement'));
  const done = now && (await countMovements(wanted ?? now.each !== true));
  tell(nt(!done ? 'failed' : done.each ? 'eachNow' : 'wholeNow'));
}
/** ... whether it is on, or there is nothing to choose, as the menu opens */
async function movementsKnown(): Promise<Pick<MenuItem, 'checked' | 'disabled' | 'hint'> | null> {
  if (!wholeShown()) return null;
  const [{ nt }, now] = await Promise.all([import('./numberTexts'), countMovements()]);
  return now && (now.starts.length ? { checked: now.each === true } : { checked: false, disabled: true, hint: nt('oneMovement') });
}
const wholeShown = (): boolean => needsScore.enabled() && current!.parts.view < 0;

// Item L49: "Number every measure" of a converted score (numberBar.ts), in a row of its own over those bands.
let numberBar: import('./numberBar').NumberBar | null = null;
// Item L76: on a phone, one of these bands at a time (bandTurns.ts), with "How does your score look?" (convertFile.ts)
let turns: import('./bandTurns').BandTurns | null = null;
/** The score whose notes and measures to check were asked for with the rail's button: they go before the others */
let checksAsked: OpenScore | null = null;
async function loadNumbers(): Promise<import('./numberBar').NumberAsk> {
  const [{ NumberBar }, { BandTurns }] = await Promise.all([import('./numberBar'), import('./bandTurns')]);
  turns ??= new BandTurns({ app, checksFirst: () => !!checksAsked && checksAsked === current, turned: showChecksButton });
  if (!numberBar) {
    numberBar = new NumberBar({ view, run: askScore, movements: countMovements, tell, leave: () => desk.focus({ preventScroll: true }) });
    app.append(numberBar.el);
    dockWatch.observe(numberBar.el);
  }
  return { closed: false };
}
/** The option to number the measures, the mark on almost all the notes, the tempo to choose, the measures and the notes to check of the score shown, when it
 *  has any and they are not closed; its parts have none. */
function showReview(): void {
  const whole = current && current.parts.view < 0 ? current : undefined;
  const review = whole?.review;
  const odd = whole?.odd;
  numberBar?.show(whole?.numbers && !whole.numbers.closed ? whole.numbers : null);
  sameMarkBar?.show(whole?.sameMark ?? null);
  measureBar?.show(odd?.open ? odd : null);
  tempoBar?.show(current?.tempo && !current.tempo.closed && current.parts.view < 0 ? current.tempo : null);
  doubtBar?.show(review?.open ? review : null);
  if (!review?.open && !odd?.open) checksAsked = null;
  turns?.update();
  showChecksButton();
}
/** The rail's button: there when there is something to check, and on while it is shown */
function showChecksButton(): void {
  const { review, odd } = current && current.parts.view < 0 ? current : ({} as Partial<OpenScore>);
  const measures = !!odd?.left;
  doubtsButton.hidden = !review && !measures;
  const open = !!review?.open || (measures && !!odd?.open);
  doubtsButton.setAttribute('aria-expanded', String(open && (!turns?.on || turns.checking)));
}
function setReviewOpen(open: boolean): void {
  if (current?.review) current.review.open = open;
  if (current?.odd) current.odd.open = open;
  showReview();
}
doubtsButton.title = t('doubts');
doubtsButton.addEventListener('click', () => {
  // (on a phone what is shown now waits, and is there again after them)
  if (turns?.on) {
    const open = !turns.checking;
    checksAsked = open ? current ?? null : null;
    setReviewOpen(open);
    return;
  }
  // (asked for while the tempo is being chosen, or a mark on all the notes is asked about, they take its place)
  if ((tempoBar && !tempoBar.el.hidden) || (sameMarkBar && !sameMarkBar.el.hidden)) {
    if (tempoBar && !tempoBar.el.hidden) tempoBar.close();
    sameMarkBar?.isRight();
    setReviewOpen(true);
  } else setReviewOpen(doubtsButton.getAttribute('aria-expanded') !== 'true');
});

{
  const { title, shortcut } = action('toggle-timeline');
  timelineButton.title = shortcut ? `${title} (${shortcut})` : title;
  timelineButton.addEventListener('click', () => setTimelineOpen(!timelineOpen));
}

// Item L10n: View > Navigator (navigator.ts), the whole notation small in a band under the score (or beside it, with
// the pages in a column), with the part in view in a rectangle; downloaded when it first opens. Shown or not is kept
// (AppShellConfiguration::isNotationNavigatorVisible): kept shown, it is downloaded when a score is first shown.
let scoreNavigator: import('./navigator').Navigator | null = null;
function setNavigatorOpen(open: boolean): void {
  if (appPrefs.navigatorVisible !== open) {
    appPrefs = { ...appPrefs, navigatorVisible: open };
    saveAppPrefs(appPrefs);
  }
  if (scoreNavigator || !open) {
    scoreNavigator?.setOpen(open);
    return;
  }
  void first('navigator', () => import('./navigator').then(({ Navigator }) => {
    scoreNavigator = new Navigator({
      main: view,
      load: (index, region) => loadPage(index, undefined, undefined, region, true),
      regionWanted: () => view.regionWanted(),
      pageView,
      // (the way the notation goes: the pages' row or column in the page view; the one page of a continuous view along
      // its row or down its column, whatever the screen, where the desktop's band would show it as a thin line)
      column: () => {
        const mode = current?.parts.viewMode ?? 'page';
        return mode === 'continuous' || mode === 'fixed' ? false : mode === 'single' ? true : pagesInColumn();
      },
      name: action('toggle-navigator').title,
    });
    app.append(scoreNavigator.el);
    dockWatch.observe(scoreNavigator.el);
    scoreNavigator.setOpen(appPrefs.navigatorVisible);
  }));
}
// (kept shown: opened with the first score shown)
view.watch((change) => {
  if (change.kind === 'show' && appPrefs.navigatorVisible && !scoreNavigator) setNavigatorOpen(true);
});

/** Item L9r23: the Percussion panel is not used while the legacy panel is (ApplicationUiActions::actionEnabled of
 *  toggle-percussion-panel: useNewPercussionPanel); its rail button is off then. */
function showPercussionChoice(): void {
  const button = $<HTMLButtonElement>('#rail [data-panel="percussion"]');
  button.disabled = !appPrefs.useNewPercussionPanel;
}

// Item L9r22: the Percussion panel opened and closed by itself, as NotationPageModel::doUpdatePercussionPanelVisibility
// does on each change of the selection or of the note input's state, of the notation shown, and of Preferences >
// Percussion. Here one panel is open at a time: the panel it took the place of comes back when it closes it (on the
// desktop the Percussion panel is at the bottom and the others stay). On a tablet or a phone the panel covers the
// score, so it does not open by itself there (decision 2 of L9r22).
/** The panel the Percussion panel took the place of when it opened by itself, while it is open. */
let percussionReplaced: { was: string | null } | null = null;
/** What the panel was last updated for: the notation shown and whether it was in note input. */
let percussionWatched: { serial: number | null; input: boolean } = { serial: null, input: false };

/** Opens or closes the Percussion panel as the desktop would for `selection`; true when it opened it. `force`: the
 *  preferences changed. */
function updatePercussionPanelVisibility(selection: SelectionState, force = false): boolean {
  const serial = shownNotationSerial();
  const input = inNoteInput();
  const changed = force || selection.changed || serial !== percussionWatched.serial || input !== percussionWatched.input;
  percussionWatched = { serial, input };
  if (!changed) return false;
  // "If the user is entering percussion notes with the piano keyboard": nothing
  if (pianoOpen) return false;
  // Item L9r23: "This should never be open when the old drumset panel is in use..."
  if (!appPrefs.useNewPercussionPanel) {
    if (panel === 'percussion') {
      const back = percussionReplaced?.was ?? null;
      percussionReplaced = null;
      setPanel(back && PANELS[back] ? back : null);
    }
    return false;
  }
  const mode = appPrefs.percussionPanelAutoShowMode;
  if (serial === null || mode === 2) return false;
  const autoClose = appPrefs.autoClosePercussionPanel;
  const open = !(mode === 1 && !input) && !selection.none && !!selection.bar?.drumSel;
  if (!open) {
    if (autoClose && panel === 'percussion') {
      const back = percussionReplaced?.was ?? null;
      percussionReplaced = null;
      setPanel(back && PANELS[back] ? back : null);
    }
    return false;
  }
  if (panel === 'percussion' || narrow.matches) return false;
  percussionReplaced = { was: panel };
  setPanel('percussion');
  return true;
}

// The Braille panel (braille.ts, item L3f), downloaded when it first opens, with the engine's braille part and the
// liblouis tables.
let braille: import('./braille').Braille | null = null;
/** Preferences > Braille (item L3f3), as OK keeps them. */
const braillePrefs = (): BraillePrefs => ({ table: appPrefs.brailleTable, direction: appPrefs.brailleIntervalDirection });
function showBraille(): void {
  const open = panel === 'braille';
  if (braille) braille.el.hidden = !open;
  if (!open) return;
  if (braille) {
    braille.open();
    return;
  }
  void first('braille', () => import('./braille').then(({ Braille }) => {
    braille = new Braille({
      engine,
      ready: async () => {
        if (!current) return false;
        await currentInEngine();
        return true;
      },
      notation: shownNotationSerial,
      selected: (result) => {
        if (current) applySelection(result, true);
      },
      edited: (edit) => {
        if (current) notationEdited(current, edit.op, edit.shown);
      },
      prefs: braillePrefs,
      view: () => view.noteInputView(),
      tell,
    });
    panelBody.append(braille.el);
    showBraille();
  }));
}

// The History panel (history.ts, item L10i3), downloaded when it first opens: the undo stack of the notation shown,
// asked for again after each change of it (showUndo).
let historyPanel: import('./history').History | null = null;
let historyLoading: Promise<void> | null = null;
function showHistory(): void {
  const open = panel === 'history';
  if (historyPanel) historyPanel.el.hidden = !open;
  if (!open) return;
  if (historyPanel) {
    void historyPanel.refresh();
    return;
  }
  historyLoading ??= import('./history').then(({ History }) => {
    historyPanel = new History({
      load: async () => {
        const score = current;
        if (!score) return null;
        await currentInEngine();
        return score === current ? engine.request('undoHistory', {}) : null;
      },
      fileOpened: () => t('fileOpened'),
      nameOf: undoName,
      goTo: (index) => undoTo(index),
    });
    panelBody.append(historyPanel.el);
    showHistory();
  }, (error: unknown) => {
    console.error('history:', error);
    // (the next opening tries again)
    historyLoading = null;
  });
}

// The Selection filter panel (selectionFilter.ts, item L10i4), downloaded when it first opens: the filter of the
// notation shown, asked for again after each selection and each change of the score (applySelection, showUndo).
let selectionFilterPanel: import('./selectionFilter').SelectionFilter | null = null;
let selectionFilterLoading: Promise<void> | null = null;
function showSelectionFilter(): void {
  const open = panel === 'selection';
  if (selectionFilterPanel) selectionFilterPanel.el.hidden = !open;
  if (!open) return;
  if (selectionFilterPanel) {
    void selectionFilterPanel.refresh();
    return;
  }
  selectionFilterLoading ??= import('./selectionFilter').then(({ SelectionFilter }) => {
    selectionFilterPanel = new SelectionFilter({
      load: async () => {
        const score = current;
        if (!score) return null;
        await currentInEngine();
        return score === current ? engine.request('selectionFilter', {}) : null;
      },
      // (the range selected again, shown as each selection is: leve_select_action's "filter <what>")
      set: (what) => selectRequest('selectAction', { code: `filter ${what}` }).then(() => {}),
    });
    panelBody.append(selectionFilterPanel.el);
    showSelectionFilter();
  }, (error: unknown) => {
    console.error('selection filter:', error);
    // (the next opening tries again)
    selectionFilterLoading = null;
  });
}

// Item L10i5: Select > More… (selectDialog.ts, downloaded when it first opens): the dialog of the context item, in the
// engine's words (the status bar's translations given first), and its OK as a selection (leve_select_action's "more").
async function openSelectDialog(): Promise<void> {
  const score = current;
  if (!score || document.getElementById('select-dlg')) return;
  await giveStatusTexts();
  await currentInEngine();
  if (score !== current || inEngineScore() !== score) return;
  const [data, { openSelectDialog: open }] = await Promise.all([engine.request('selectDialog', {}), import('./selectDialog')]);
  if (!data || score !== current) return;
  open(data, (what) => void selectRequest('selectAction', { code: `more ${what}` }));
}

// Item L10g4: a cell of the palettes or of Insert special characters dragged to the score (cellDrag.ts). While it
// moves the engine draws what the drop would do there (leve_action_drop_target: NotationInteraction::updateDropSingle's
// drop rectangle, target and anchor line); let go, it is dropped ("palette-drop": dropSingle).
let dropAsked = 0;
const cellDragHost: import('./cellDrag').CellDragHost = {
  pointAt: (clientX, clientY) => {
    if (!current) return null;
    return view.pointNear(clientX, clientY);
  },
  preview: async (at, source, keys) => {
    const asked = ++dropAsked;
    if (!at || !current) {
      view.setDrop(null);
      return false;
    }
    try {
      await currentInEngine();
      const result = await engine.request('dropTarget', { page: at.page, x: at.x, y: at.y, keys, pixel: view.pixelUnits, source });
      if (asked !== dropAsked) return !!result?.accepted;
      if (result?.drawn) await fontsReady(result.drawn.fonts);
      if (asked === dropAsked) view.setDrop(result?.drawn ?? null);
      return !!result?.accepted;
    } catch {
      if (asked === dropAsked) view.setDrop(null);
      return false;
    }
  },
  drop: (at, source, keys) => {
    dropAsked += 1;
    view.setDrop(null);
    if (current) void noteAction('palette-drop', `${at.page} ${at.x} ${at.y} ${keys} ${source}`);
  },
  // Item L10g7: the score rolls near its edges while the cell is over it, but not while two fingers zoom it (item L13:
  // the pinch moves the pages itself, and sets the scroll at its end)
  scroller: (clientX, clientY) => (current && !pinch && view.pointNear(clientX, clientY) ? desk : null),
};

// The Palettes panel (palettes.ts, item L10g), downloaded when it first opens, with the default palettes the engine
// builds (leve_action_palettes); a cell clicked is applied to the selection ("palette-apply").
let palettes: import('./palettes').Palettes | null = null;
let palettesLoading: Promise<void> | null = null;
function showPalettes(): void {
  const open = panel === 'palettes';
  if (palettes) palettes.el.hidden = !open;
  if (!open) return;
  if (palettes) {
    void palettes.refresh();
    return;
  }
  palettesLoading = first('palettes', () => import('./palettes').then(({ Palettes }) => {
    palettes = new Palettes({
      engine,
      // (the engine started, with the status bar's texts: the cells' names of the engraving, such as the clefs')
      ready: async () => {
        await ready;
        await giveStatusTexts();
        return true;
      },
      fontsReady: (list) => fontsReady(list).then(() => {}),
      apply: (args) => {
        if (current) void noteAction('palette-apply', args);
      },
      drag: cellDragHost,
      sigEditor: openSigEditor,
    });
    panelBody.append(palettes.el);
    showPalettes();
  }));
}
/** The Palettes panel shown, once its code has come */
async function openPalettes(): Promise<import('./palettes').Palettes | null> {
  if (panel !== 'palettes') setPanel('palettes');
  await palettesLoading;
  return panel === 'palettes' ? palettes : null;
}

/** What changes a track's sound: the Mixer, and the sound of the chord symbols in the Layout panel and in Properties
 *  (item L55). */
const soundHost: import('./chordSound').SoundHost = {
  engine,
  ready: async () => {
    if (!current) return false;
    await currentInEngine();
    return true;
  },
  changed: (play) => {
    const inEngine = inEngineScore();
    if (inEngine) {
      inEngine.mixerChanged = true;
      // ProjectAudioSettings::settingsChanged and the mute and solo mark the desktop's score not saved, outside
      // the undo stack (m_hasNonUndoStackChanges)
      inEngine.changedOutsideStack = true;
      inEngine.rev = (inEngine.rev ?? 0) + 1;
      if (!inEngine.needSave) {
        inEngine.needSave = true;
        renderTabs();
      }
    }
    showPlay(play);
    playSettings.metronome = !!play.metronome;
    savePlaySettings();
  },
  tell,
  soundIndex: () =>
    (soundIndex ??= ready.then(async ({ audio: files }) => {
      if (!files) return null;
      const { loadIndex } = await import('./soundParts');
      return (await loadIndex(new URL('.', document.baseURI).href, files.soundFont)).index;
    })).catch((error: unknown) => {
      soundIndex = null;
      throw error;
    }),
  beforeSound: (channel, sound) =>
    holdingAudio(async () => {
      if (audio) await audio.ensureSounds({ channel, sound });
    }),
};

function showMixer(): void {
  const open = panel === 'mixer';
  panelEmpty.hidden =
    open || panel === 'palettes' || panel === 'layout' || panel === 'braille' || panel === 'percussion' || panel === 'properties' || panel === 'history' || panel === 'selection';
  if (mixer) mixer.el.hidden = !open;
  mixer?.show(open && document.visibilityState === 'visible');
  panelMore.setAttribute('aria-disabled', String(!open && panel !== 'layout' && panel !== 'palettes'));
  if (!open) return;
  if (mixer) {
    void mixer.refresh();
    return;
  }
  void first('mixer', () => import('./mixer').then(({ Mixer }) => {
    mixer = new Mixer({
      ...soundHost,
      playbackSetup: () => COMMANDS['playback-setup'].run(),
    });
    panelBody.append(mixer.el);
    showMixer();
  }));
}

// The meters are drawn only while the Mixer is open in a tab on screen.
engine.onMeters = ({ levels }) => mixer?.meters(levels);
document.addEventListener('visibilitychange', () => {
  mixer?.show(panel === 'mixer' && document.visibilityState === 'visible');
  // Hidden, the audio engine goes sooner (item L5v).
  watchAudioIdle();
});

// The Properties panel (F8, the desktop's Inspector: properties.ts, item L10h), downloaded when it first opens.
let properties: import('./properties').Properties | null = null;
let propertiesLoading: Promise<void> | null = null;
/** Item L10h4: the properties' names in the undo's "Edit %1" (undoTitle), known once the panel that does them opened. */
let propertyNames: typeof import('./propertiesData').PROPERTY_NAMES | null = null;
// Item L9r11: its section of a string tunings selected: "Fretted instruments" with "Edit strings" (StringTuningsSettings.qml), which does "edit-strings"
const propsSection = document.createElement('section');
propsSection.className = 'props-sec';
propsSection.hidden = true;
propsSection.setAttribute('aria-labelledby', 'props-strings-title');
{
  const title = document.createElement('h3');
  title.id = 'props-strings-title';
  title.dataset.t = 'frettedInstruments';
  const edit = document.createElement('button');
  edit.type = 'button';
  edit.className = 'btn props-wide';
  edit.id = 'props-edit-strings';
  edit.dataset.t = 'editStrings';
  edit.addEventListener('click', () => COMMANDS['edit-strings'].run());
  propsSection.append(title, edit);
  translate(propsSection);
  panelBody.append(propsSection);
}
/** What the Properties panel shows for the selection, asked again after each change (`fresh`: another selection): its
 *  sections (leve_action_inspector), and the string tunings' when one is selected. */
let propsAsked = 0;
let propsFresh = false;
async function showProperties(fresh = true): Promise<void> {
  const ask = ++propsAsked;
  propsFresh ||= fresh;
  if (properties) properties.el.hidden = panel !== 'properties';
  if (panel !== 'properties') return;
  if (!properties) {
    propertiesLoading ??= import('./properties').then(({ Properties, PROPERTY_NAMES }) => {
      properties = new Properties({
        set: (key, value) => void noteAction('inspector-set', `${key}\n${value}`),
        arrange: (direction) => void noteAction('inspector-arrange', direction),
        snapped: () => appPrefs.snapToGrid,
        setSnapped: (snapToGrid) => {
          appPrefs = { ...appPrefs, snapToGrid };
          saveAppPrefs(appPrefs);
        },
        configureGrid: () => COMMANDS['edit-grid-size'].run(),
        specialCharacters: () => COMMANDS['show-keys'].run(),
        action: (code, args) => void noteAction(code, args),
        textStyle: (code) => void showStyleDialog(code),
        command: (code) => COMMANDS[code],
        shortcut: (code) => action(code).shortcut,
        tell,
        sounds: soundHost,
      });
      propertyNames = PROPERTY_NAMES;
      panelBody.prepend(properties.el);
    });
    try {
      await propertiesLoading;
    } catch (error) {
      console.error('properties:', error);
      // (the next opening tries again)
      propertiesLoading = null;
      if (panel === 'properties') tell(t('propsFailed'));
      return;
    }
    if (ask !== propsAsked) return;
  }
  let strings = false;
  let state: import('./protocol').InspectorState | import('./protocol').InspectorScore | null = null;
  if (current) {
    const selected = !!selectionShown && !selectionShown.none;
    const score = current;
    await currentInEngine();
    if (score !== current) return;
    [state, strings] = await Promise.all([
      engine.request('inspector', {}).catch((error: unknown) => {
        console.error('properties:', error);
        return null;
      }),
      selected &&
        engine.request('editStrings', {}).then(
          (data) => !!data,
          () => false,
        ),
    ]);
  }
  if (ask !== propsAsked || !properties) return;
  propsSection.hidden = !strings;
  properties.show(state, propsFresh);
  propsFresh = false;
}

/** Item L9r11: "edit-strings" (NotationActionController::openEditStringsDialog): the dialog on the instrument of the
 *  string tunings selected, and its OK done as the action, with what it kept. */
async function openStringsDialog(): Promise<void> {
  const score = current;
  if (!score) return;
  await currentInEngine();
  const data = await engine.request('editStrings', {}).catch(() => null);
  if (!data || score !== current) return;
  const opener = document.activeElement as HTMLElement | null;
  const { openEditStrings } = await import('./editStrings');
  await openEditStrings(data, (args) => void noteAction('edit-strings', args));
  opener?.focus?.();
}

function showPanel(): void {
  if (panel) app.dataset.panel = panel;
  else delete app.dataset.panel;
  panelEl.hidden = !panel;
  if (panel !== 'properties') propsSection.hidden = true;
  void showProperties();
  showMixer();
  showPalettes();
  showLayout();
  showBraille();
  showPercussion();
  showHistory();
  showSelectionFilter();
  if (panel) {
    $('#panel-title').textContent = t(PANELS[panel]);
    panelEl.setAttribute('aria-label', t(PANELS[panel]));
  }
  for (const button of $$<HTMLButtonElement>('#rail [data-panel]')) {
    button.setAttribute('aria-expanded', String(button.dataset.panel === panel));
    button.setAttribute('aria-controls', 'panel');
  }
  markMore();
}
/** The rail's More marked while what it holds is open: a panel, or the Timeline's band (item L10n2). */
function markMore(): void {
  const hiddenOpen = (!!panel && !!$(`#rail [data-panel="${panel}"]`)?.classList.contains('p-hide')) || timelineOpen;
  $('#rail-more').classList.toggle('holds-open', hiddenOpen);
}

function setPanel(name: string | null, focus = false): void {
  // (item L9r22: another panel chosen, the Percussion panel no longer gives its place back)
  if (name !== 'percussion') percussionReplaced = null;
  panel = name;
  showPanel();
  if (focus && name && narrow.matches) $<HTMLButtonElement>('#panel-close').focus();
}
const togglePanel = (name: string, focus = false) => setPanel(panel === name ? null : name, focus);

showPercussionChoice();
for (const button of $$<HTMLButtonElement>('#rail [data-panel]')) {
  const { title, shortcut } = action(button.dataset.code!);
  button.title = shortcut ? `${title} (${shortcut})` : title;
  button.addEventListener('click', () => togglePanel(button.dataset.panel!, true));
}
$('#panel-close').addEventListener('click', () => {
  const was = panel;
  setPanel(null);
  $<HTMLButtonElement>(`#rail [data-panel="${was}"]`)?.focus();
});
panelEl.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || !narrow.matches) return;
  $<HTMLButtonElement>('#panel-close').click();
  event.stopPropagation();
});
// "More options" of the panel: the Mixer's view menu, the Palettes panel's (item L10g2), and the Layout panel's (item L5l9: its orders' names are read
// when it opens, so it opens once they come); the other panels have none yet.
async function openLayoutMenu(focus: 'first' | 'last' | 'none'): Promise<void> {
  if (!layout) return;
  const nodes = await layout.menu();
  if (panel !== 'layout') return;
  openMenu(nodes, panelMore, { label: t('panelOptions'), focus });
}
panelMore.addEventListener(
  'click',
  (event) => {
    if ((panel === 'mixer' && mixer) || (panel === 'palettes' && palettes)) return;
    event.stopImmediatePropagation();
    if (panel === 'layout' && layout) {
      if (panelMore.getAttribute('aria-expanded') === 'true') closeMenus();
      else void openLayoutMenu((event as PointerEvent).pointerType === 'mouse' ? 'none' : 'first');
      return;
    }
    tell(t('notYetOf', t('panelOptions')));
  },
  true,
);
panelMore.addEventListener(
  'keydown',
  (event) => {
    if (panel !== 'layout' || !layout || (event.key !== 'ArrowDown' && event.key !== 'ArrowUp')) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    void openLayoutMenu(event.key === 'ArrowDown' ? 'first' : 'last');
  },
  true,
);
menuButton(panelMore, () => t('panelOptions'), () => (panel === 'palettes' ? palettes?.menu() : mixer?.menu()) ?? []);
menuButton(
  $('#rail-more'),
  () => t('more'),
  () =>
    $$<HTMLButtonElement>('#rail .p-hide').map((button): MenuItem =>
      // (item L10n2: the Timeline is a band under the score, not a panel)
      button === timelineButton
        ? { label: t('timeline'), checked: timelineOpen, disabled: button.disabled, run: () => setTimelineOpen(!timelineOpen) }
        : {
            label: t(PANELS[button.dataset.panel!]),
            checked: panel === button.dataset.panel,
            disabled: button.disabled,
            run: () => togglePanel(button.dataset.panel!, true),
          },
    ),
  'above',
);

// --- Zoom and the page indicator

function showZoom(): void {
  const percent = Math.round(view.zoom * 100);
  if (document.activeElement !== zoomBox) zoomBox.value = `${percent}%`;
  $<HTMLButtonElement>('#zoom-out').disabled = percent <= MIN_ZOOM;
  $<HTMLButtonElement>('#zoom-in').disabled = percent >= MAX_ZOOM;
  if (current) current.zoom = view.zoom;
}

/** Item L10m: the zoom fitted to the view by `type` (Page width, Whole page, Two pages), kept so that it fits again when
 *  the view changes size (NotationViewInputController::updateZoomAfterSizeChange). */
function fitZoom(type: ZoomType, resized = false): void {
  if (!current) return;
  // (item L76: at the beginning of the score it stays there: a wider view, as when the original beside it is closed, enlarged
  // the page around the middle, and the music went out of it)
  const at = resized && desk.scrollTop <= 0 ? { x: desk.clientWidth / 2, y: 0 } : undefined;
  setZoom(zoomOf(type, paperOf(current)) * 100, at, type);
}
let fittedSize = '';
new ResizeObserver(() => {
  const size = `${desk.clientWidth}x${desk.clientHeight}`;
  if (size === fittedSize) return;
  fittedSize = size;
  if (current && current.zoomType !== 0 && app.dataset.area === 'score' && desk.clientWidth > 0) fitZoom(current.zoomType, true);
}).observe(desk);

function setZoom(percent: number, at?: { x: number; y: number }, type: ZoomType = 0): void {
  if (current) current.zoomType = type;
  if (!current) return;
  const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, percent)) / 100;
  // Item L10i8: AbstractNotationPaintView::setScaling hides the element popups
  if (zoom !== view.zoom) dismissElementPopups();
  view.setZoom(zoom, at);
  showZoom();
  showPage();
}

function stepZoom(direction: 1 | -1, at?: { x: number; y: number }): void {
  const percent = Math.round(view.zoom * 100);
  const next = direction > 0 ? ZOOMS.find((z) => z > percent) : [...ZOOMS].reverse().find((z) => z < percent);
  if (next !== undefined) setZoom(next, at);
}

$('#zoom-in').addEventListener('click', () => stepZoom(1));
$('#zoom-out').addEventListener('click', () => stepZoom(-1));
zoomBox.addEventListener('focus', () => zoomBox.select());
zoomBox.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') {
    const value = parseFloat(zoomBox.value.replace(',', '.'));
    if (Number.isFinite(value)) setZoom(Math.round(value));
    zoomBox.value = `${Math.round(view.zoom * 100)}%`;
    zoomBox.select();
  } else if (event.key === 'Escape') {
    zoomBox.value = `${Math.round(view.zoom * 100)}%`;
    desk.focus();
  } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
    stepZoom(event.key === 'ArrowUp' ? 1 : -1);
    zoomBox.value = `${Math.round(view.zoom * 100)}%`;
  } else return;
  event.preventDefault();
});
zoomBox.addEventListener('blur', showZoom);

// Ctrl + wheel zooms around the pointer, as in MuseScore (NotationViewInputController::wheelEvent): each wheel step
// multiplies the zoom by 2^(1/precision), Preferences > Canvas's "Mouse zoom precision". A step is a notch of the
// wheel: 100 pixels in Chrome and Edge, 3 lines in Firefox (Qt's 120 eighths of a degree).
desk.addEventListener(
  'wheel',
  (event) => {
    if (!event.ctrlKey && !event.metaKey) return;
    event.preventDefault();
    const unit = event.deltaMode === WheelEvent.DOM_DELTA_PIXEL ? 100 : event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 3 : 1;
    // Qt's sign: up and left are positive
    const stepsX = -event.deltaX / unit;
    const stepsY = -event.deltaY / unit;
    const steps = Math.hypot(stepsX, stepsY) * (stepsY > -stepsX ? 1 : -1);
    if (!steps || !current || ink?.holdsZoom()) return;
    const box = desk.getBoundingClientRect();
    setZoom(view.zoom * 100 * 2 ** (steps / appPrefs.mouseZoomPrecision), { x: event.clientX - box.left, y: event.clientY - box.top });
  },
  { passive: false },
);

// Two fingers on a touch screen (items L13 and L57): together they only move the score, straight along the staves or up and
// down; a clear pinch zooms it, held to the point between them (twoFingers.ts says which is which). The pages stretch and
// follow the fingers while they pinch, and are drawn again at the end. The browser's own pinch (the whole page zoomed, on
// the iPhone) is kept out of the score: `touch-action: pan-x pan-y` on the desk, the touch events of two fingers and
// Safari's gesture events prevented. The gesture follows the touch events, which go on while the browser scrolls (a
// pointer is cancelled then). The fingers on the desk are also counted for the taps and the finger held below.
const touches = new Set<number>();
let pinch: {
  fingers: TwoFingers;
  /** The browser cannot scroll the desk here (Draw on Windows, or with a finger that draws) */
  alone: boolean;
  zoom: number;
  ratio: number;
  /** Where the score should be: the desk keeps whole pixels, and a hand moves by less */
  at: { x: number; y: number };
  /** The point between the fingers when the pinch began, and how far it went */
  from: { x: number; y: number } | null;
  moved: { x: number; y: number };
} | null = null;
const fingersOf = (list: TouchList) => [list[0], list[1]].map((f) => ({ id: f.identifier, x: f.clientX, y: f.clientY })) as [Finger, Finger];
desk.addEventListener('pointerdown', (event) => {
  if (event.pointerType === 'touch') touches.add(event.pointerId);
});
const endTouch = (event: PointerEvent) => touches.delete(event.pointerId);
desk.addEventListener('pointerup', endTouch);
desk.addEventListener('pointercancel', endTouch);
desk.addEventListener(
  'touchstart',
  (event) => {
    if (event.touches.length < 2) return;
    if (event.cancelable) event.preventDefault();
    // (item L10g7: not while a finger drags a cell of a palette, whose drag rolls the score near its edges)
    if (event.touches.length === 2 && current && !pinch && !document.documentElement.classList.contains('cell-dragging')) {
      pinch = { fingers: new TwoFingers(...fingersOf(event.touches), () => !ink?.holdsZoom()), alone: getComputedStyle(desk).touchAction === 'none', zoom: view.zoom, ratio: 1, at: { x: desk.scrollLeft, y: desk.scrollTop }, from: null, moved: { x: 0, y: 0 } };
    }
  },
  { passive: false },
);
desk.addEventListener(
  'touchmove',
  (event) => {
    if (event.touches.length < 2) return;
    if (event.cancelable) event.preventDefault();
    if (!pinch || event.touches.length !== 2) return;
    const { dx, dy, ratio } = pinch.fingers.move(...fingersOf(event.touches), event.timeStamp);
    // (the browser may already scroll with the first finger, which came alone, and go on with both: it does the moving.
    // Where it cannot scroll, Chromium says the same of the event once the first finger has moved)
    const ours = event.cancelable || pinch.alone;
    if (ratio === null) {
      if (!ours) return;
      const want = { x: pinch.at.x - dx, y: pinch.at.y - dy };
      desk.scrollTo({ left: want.x, top: want.y, behavior: 'instant' });
      // (at the end of the score it stops, and comes back as soon as the hand does)
      const { scrollLeft: x, scrollTop: y } = desk;
      pinch.at = { x: Math.abs(x - want.x) < 1 ? want.x : x, y: Math.abs(y - want.y) < 1 ? want.y : y };
      return;
    }
    const { mid } = pinch.fingers;
    if (!pinch.from) {
      pinch.from = mid;
      pinch.at = { x: desk.scrollLeft, y: desk.scrollTop };
      // (the point between the fingers in the pages' own box, before they are stretched)
      const box = view.pages.getBoundingClientRect();
      view.pages.style.transformOrigin = `${mid.x - box.left}px ${mid.y - box.top}px`;
    } else if (ours) {
      pinch.moved.x += dx;
      pinch.moved.y += dy;
    }
    const min = MIN_ZOOM / 100 / pinch.zoom;
    const max = MAX_ZOOM / 100 / pinch.zoom;
    pinch.ratio = Math.min(max, Math.max(min, ratio));
    view.pages.style.transform = `translate(${pinch.moved.x}px, ${pinch.moved.y}px) scale(${pinch.ratio})`;
  },
  { passive: false },
);
const endPinch = (event: TouchEvent) => {
  if (!pinch || event.touches.length >= 2) return;
  const { zoom, ratio, at, from, moved } = pinch;
  pinch = null;
  // (fingers that only moved the score leave its zoom as it was, fitted to the page too)
  if (!from) return;
  view.pages.style.transform = '';
  const box = desk.getBoundingClientRect();
  setZoom(Math.round(zoom * ratio * 100), { x: from.x - box.left + at.x - desk.scrollLeft, y: from.y - box.top + at.y - desk.scrollTop });
  // the point that was between the fingers at the start goes where they are now
  desk.scrollLeft -= moved.x;
  desk.scrollTop -= moved.y;
};
desk.addEventListener('touchend', endPinch);
desk.addEventListener('touchcancel', endPinch);
// Safari's own pinch (gesturestart, WebKit only) zooms the whole page even where touch-action leaves it out on older
// iPhones; on the score the pinch above is the zoom.
for (const type of ['gesturestart', 'gesturechange', 'gestureend']) desk.addEventListener(type, (event) => event.preventDefault(), { passive: false });

// --- The selection (item L5j): a click (or a tap) on a page selects what it hits, as in MuseScore: Shift+click makes
// a range up to it, Ctrl+click adds it (or cycles through elements on top of each other); a click on nothing clears
// the selection, and so does Escape. While the score plays, a click only moves the playback there.

let selectionShown: SelectionState | null = null;
let selectionQueue: Promise<unknown> = Promise.resolve();
/** The status bar's text for the selection last shown (item L5j2). */
let selectionInfo = '';

/** Item L83: a phone has no status bar, so the selection's text goes also to a line only its screen reader finds (style.css
 *  shows it on a phone alone). Said when the selection rests: not each step of a key held, of the lasso or
 *  of a grip; and not again when it is the same. */
const selectionSaid = $('#selection-said');
const SAY_SELECTION_MS = 200;
let sayingSelection = 0;
function saySelection(text: string): void {
  clearTimeout(sayingSelection);
  if (text === selectionSaid.textContent) return;
  // (what is no longer selected is not left there to be read)
  if (!text) {
    selectionSaid.textContent = '';
    return;
  }
  sayingSelection = window.setTimeout(() => {
    if (pressed?.lasso === 'on' || gripPressed) saySelection(text);
    else selectionSaid.textContent = text;
  }, SAY_SELECTION_MS);
}

type SelectionReply = { selection: SelectionState; play: PlayState | null };

function applySelection(result: SelectionReply, fromBraille = false): void {
  const selection = result.selection;
  selectionShown = selection;
  // (item L9r14: the ruler instead of the note input cursor, before the cursor is placed)
  view.rulerMode = rulerWanted();
  view.setSelection(selection);
  // Item L9r12: the grips of the element edited
  if (!gripPressed) view.setGrips(selection.grips ?? null);
  // Item L10c: the text edited (EditModeRenderer::drawTextBase), and the box its keys are typed in
  view.setTextEdit(selection.text ?? null);
  // (item L10c2: not while the text bar's font or size is typed in)
  if (!textBar.contains(document.activeElement)) followTextEdit(view.textInput, !!selection.text);
  // Item L10c5: the dynamics popup, for a dynamic selected alone or edited
  showDynamicPopup(!!selection.changed);
  // Item L10i8: the other element popups, and a click again on their element (togglePopupForItemIfSupports)
  showElementPopup(!!selection.changed);
  if (selection.togglePopup && selection.popup && elementPopup) elementPopup.toggle(selection.popup, elementPlace());
  // Item L9h: out of note input there is no shadow note (NotationInteraction: hideShadowNote on the state's change)
  if (!inNoteInput()) hideShadow();
  showInputPreview();
  showInputRuler();
  showNoteBar();
  if (result.play) showPlay(result.play);
  // The mixer shows the tracks muted outside a range (PlaybackController::updateSoloMuteStates)
  if (panel === 'mixer') void mixer?.refresh();
  // The Braille panel follows the selection (item L3f: NotationBraille::doBraille, on selectionChanged); a change the
  // panel itself made came back with its text already
  if (panel === 'braille' && selection.changed && !fromBraille) braille?.selectionChanged();
  // Item L9r22: the Percussion panel opened and closed by itself (opened, it shows the state already); item L9r10: the
  // panel follows the note input's state (PercussionPanelModel: noteInput's stateChanged)
  if (!updatePercussionPanelVisibility(selection) && panel === 'percussion' && selection.changed) void percussion?.refresh();
  // Item L9r23: Drumset tools opened and closed by itself, and following the note input's state
  updateDrumsetPanelVisibility();
  // Item L9k: the piano keyboard marks the selection's notes (PianoKeyboardController: selectionChanged; with nothing
  // selected it keeps what it marked)
  if (selection.piano) {
    const keys = JSON.stringify(selection.piano);
    if (selection.changed || keys !== pianoSelectionKeys) {
      pianoSelectionKeys = keys;
      setPianoMarks(selection.piano, false);
    }
  }
  // Item L10h: the Properties panel shows the selection's, also after a change of it
  if (panel === 'properties') void showProperties(!!selection.changed);
  // Item L10i4: the Selection filter panel follows the selection (its models' onSelectionChanged: the chords' section
  // and rows by the range)
  if (panel === 'selection') void selectionFilterPanel?.refresh();
  // Item L10n2: the Timeline marks the selection's measures and values (TimelineView: selectionChanged)
  if (selection.changed) scoreTimeline?.refresh();
  // Item L23n: and the original its measure
  if (selection.changed) {
    if (current) void followScore(current);
    originalPane?.refresh();
  }
  // Item L5j2: the selection said in the status bar, as the desktop's (NotationStatusBarModel's accessibilityInfo); the
  // line keeps what it said before until there is a selection to say
  if (selection.info !== selectionInfo) {
    if (selection.info || statusLine.textContent === selectionInfo) setStatus(selection.info);
    selectionInfo = selection.info;
  }
  saySelection(selection.info);
  // NotationInteraction::showItem, when "Pan score automatically" is on (NotationConfiguration::isAutomaticallyPanEnabled)
  if (selection.show && playSettings.pan) view.showRect(...selection.show);
  if (selection.play) hearSelected();
}

/** Counts the previews asked (item L9r8): only the last one asked is shown. */
let previewGeneration = 0;

/** Item L9r8: NotationInteraction::paint draws the note input's preview by duration (drawInputPreview: the input's
 *  notes at the cursor, in the voice's highlight color) while the note input is by duration; asked again after each
 *  selection shown (each action shows one), as the desktop draws it again with the score. */
function showInputPreview(): void {
  previewGeneration += 1;
  const byDuration = inNoteInput() && !!selectionShown?.bar?.checked.includes('note-input-by-duration');
  if (!byDuration || !current) {
    if (view.previewShown) view.setPreview(null);
    return;
  }
  const generation = previewGeneration;
  const score = current;
  engine.request('inputPreview', {}).then(
    async (preview) => {
      if (preview) await fontsReady(preview.fonts);
      if (score === current && generation === previewGeneration) view.setPreview(preview);
    },
    (error: unknown) => console.error('input preview:', error),
  );
}

/** Counts the rulers asked (item L9r14): only the last one asked is shown. */
let rulerGeneration = 0;

/** Item L9r14: AbstractNotationPaintView::paint draws the ruler (NotationRuler) instead of the note input cursor while
 *  the note input is by duration and Preferences > Note input > "Input by duration cursor" is "Above staff". */
const rulerWanted = (): boolean =>
  inNoteInput() && !!selectionShown?.bar?.checked.includes('note-input-by-duration') && !appPrefs.useNoteInputCursorInInputByDuration;

/** Item L9r14: the ruler of the note input by duration, asked again after each selection shown, as the preview. */
function showInputRuler(): void {
  rulerGeneration += 1;
  view.rulerMode = rulerWanted();
  if (!view.rulerMode || !current) {
    if (view.rulerShown) view.setRuler(null);
    return;
  }
  const generation = rulerGeneration;
  const score = current;
  engine.request('inputRuler', {}).then(
    async (ruler) => {
      if (ruler) await fontsReady(ruler.fonts);
      if (score === current && generation === rulerGeneration && view.rulerMode) view.setRuler(ruler);
    },
    (error: unknown) => console.error('input ruler:', error),
  );
}

/** One selection request at a time, in order, for the score shown when it was asked. Gives the reply, or null when
 *  the score changed meanwhile (or the request failed). */
function selectRequest<T extends 'select' | 'selectClear' | 'selection' | 'selectAction' | 'selectDouble' | 'selectLasso'>(
  type: T,
  body: Omit<Extract<EngineRequest, { type: T }>, 'id' | 'type'>,
): Promise<SelectionReply | null> {
  const score = current;
  const run = selectionQueue.then(async () => {
    if (!score || score !== current) return null;
    // (the first time, the status bar's texts in the app's language go first)
    await giveStatusTexts();
    await currentInEngine();
    // (item L5u2: a press on a score while a file opened, whose tab came up meanwhile: not on the new score)
    if (score !== current || inEngineScore() !== score) return null;
    const result = (await engine.request(type, body as never)) as SelectionReply | null;
    if (result && score === current) applySelection(result);
    return score === current ? result : null;
  });
  selectionQueue = run.catch(() => {});
  return run.catch((error: unknown) => {
    console.error('selection:', error);
    return null;
  });
}

/** The notation shown changed (another tab, a part, a change of the layout): its selection, as it is. With `same`, it is the
 *  one that was shown, after an Undo or another change of it: what was selected counts until the engine answers, or a key
 *  pressed meanwhile that needs a selection, as Delete, would do nothing (item L29). */
function refreshSelection(same = false): void {
  if (!same) selectionShown = null;
  showNoteBar();
  // (the status bar shows the notation's line now: its selection's text goes over it)
  selectionInfo = '';
  void selectRequest('selection', {});
}

/** The status bar's texts in the app's language (item L5j2), downloaded at the first selection: the engine writes the
 *  selection's text with MuseScore's translation of the engraving's texts (locales/status.<code>.data.ts). */
let statusTextsGiven: Promise<void> | null = null;
function giveStatusTexts(): Promise<void> {
  statusTextsGiven ??= loadStatusTexts().then(
    (texts) => (texts === null ? undefined : engine.request('statusTexts', { texts }).then(() => {})),
    () => {
      // the file did not come: the engine's English, and the next selection tries again
      statusTextsGiven = null;
    },
  );
  return statusTextsGiven;
}

/** How long after its click an element may still be heard, when the audio engine had to start first (item L5j3). */
const HEAR_LATE_MS = 3000;
/** An element waits to be heard until the audio engine is ready (item L5j3): one wait, for the last one chosen. */
let hearWaiting = false;
let hearAsked = 0;

/** PlaybackController::playElements, for the element the last click or selection action chose (item L5j2), with
 *  "Hear playback when editing" on. With no audio engine, the click starts it, as a MIDI key does (item L5r), and the
 *  element is heard once it and the score's sounds are ready (item L5j3): if it is still the one to hear (the engine
 *  forgets it at the next click or action, or once heard) and it is not too late. */
function hearSelected(): void {
  if (!playSettings.hearWhenEditing) return;
  hear(() => engine.request('playElement', {}));
}

/** Item L9r8: PlaybackController::playNotes with the input's notes (NotationActionController::handleNoteAction and
 *  moveInputNotes in the note input by duration), with "Hear playback when editing" (playElements) and "Play when
 *  setting pitch" (isPlayPreviewNotesInInputByDuration) on. */
function hearInputNotes(): void {
  if (!playSettings.hearWhenEditing || !playSettings.previewByDuration) return;
  hear(() => engine.request('playInputNotes', {}));
}

/** Item L9r8: NotationMidiInput::doRealtimeAdvance by the pedal: enableMetronome (the metronome switched on when it is
 *  off), the click at the input's tick (PlaybackController::playMetronome, which hears no "Hear playback" setting), and
 *  disableMetronome 500 ms later, which switches it off again when the advance switched it on. */
let metronomeSwitchedOn = false;
let metronomeOffTimer = 0;
/** The metronome switched on for the real time (the click waits for it: the worker takes the requests in order). */
let metronomeSwitching: Promise<unknown> = Promise.resolve();
/** NotationMidiInput::enableMetronome: on when it is off, and then this switched it on (m_shouldDisableMetronome). */
function enableRealtimeMetronome(): void {
  clearTimeout(metronomeOffTimer);
  metronomeOffTimer = 0;
  if (!current || lastPlay.metronome || metronomeSwitchedOn) return;
  metronomeSwitchedOn = true;
  metronomeSwitching = sendPlay('metronome');
}
/** NotationMidiInput::disableMetronome: off again only when the real time switched it on. */
function disableRealtimeMetronome(): void {
  clearTimeout(metronomeOffTimer);
  metronomeOffTimer = 0;
  if (!metronomeSwitchedOn) return;
  metronomeSwitchedOn = false;
  if (lastPlay.metronome) void sendPlay('metronome');
}
/** PlaybackController::playMetronome at the raw tick `tick`. */
function realtimeMetronomeClick(tick: number): void {
  if (!current) return;
  void metronomeSwitching.then(() => hear(() => engine.request('playMetronome', { tick })));
}
function realtimeClick(tick: number): void {
  if (!current) return;
  enableRealtimeMetronome();
  realtimeMetronomeClick(tick);
  if (metronomeSwitchedOn) metronomeOffTimer = window.setTimeout(disableRealtimeMetronome, 500);
}

// Item L5r2: a MIDI keyboard's keys in the note input (midiInput.ts), and the automatic real time's clocks. Shift held
// adds the key to the chord before (QGuiApplication::queryKeyboardModifiers: item L9r22's shiftHeld).
const NOTE_INPUT_METHODS: NoteInputMethodCode[] = ['by-note-name', 'by-duration', 'rhythm', 'repitch', 'realtime-auto', 'realtime-manual', 'timewise'];
const midiNoteInput = new MidiNoteInput({
  settings: () => ({ ...appPrefs, hearWhenEditing: playSettings.hearWhenEditing, previewByDuration: playSettings.previewByDuration }),
  method: () => {
    if (!inNoteInput()) return null;
    const checked = selectionShown?.bar?.checked ?? [];
    return NOTE_INPUT_METHODS.find((m) => checked.includes(`note-input-${m}`)) ?? 'by-note-name';
  },
  noteOrRestSelected: () => !!selectionShown?.bar?.noteRest,
  shift: () => shiftHeld,
  action: (code, args) => noteAction(code, args, undefined, true),
  play: (messages, flags) => midiSound(messages, flags),
  playInputNotes: () => hearInputNotes(),
  enableMetronome: enableRealtimeMetronome,
  disableMetronome: disableRealtimeMetronome,
  click: realtimeMetronomeClick,
  // Item L9k: the notes the keys entered, marked on the piano keyboard (notesReceived)
  received: (keys) => setPianoMarks(keys, true),
});

/** What PlaybackController sends to the instruments' off stream (`request`), heard now; with no audio engine, the
 *  user's action starts it and it is heard once ready, as hearSelected. */
function hear(request: () => Promise<unknown>): void {
  if (!current) return;
  const asked = performance.now();
  const score = current;
  if (!audio) {
    const activated = (navigator as { userActivation?: { hasBeenActive: boolean } }).userActivation?.hasBeenActive ?? true;
    if (!activated) return;
    hearAsked = asked;
    hearRequest = request;
    if (hearWaiting) return;
    hearWaiting = true;
    void holdingAudio(async () => {
      try {
        if (!(await startAudio())) return;
      } finally {
        hearWaiting = false;
      }
      await hearNow(score, hearAsked, hearRequest);
    });
    return;
  }
  void holdingAudio(() => hearNow(score, asked, request));
}
/** The last thing asked to be heard while the audio engine starts. */
let hearRequest: () => Promise<unknown> = () => Promise.resolve();

async function hearNow(score: OpenScore, asked: number, request: () => Promise<unknown>): Promise<void> {
  const output = audio;
  if (!output || score !== current) return;
  try {
    await currentInEngine();
    if (!lastPlay.loaded) await output.ensureSounds();
    else {
      // Item L55: what an edit just added (the first chord symbol, another instrument) is heard once the audio engine has it
      showPlay(await engine.request('playState', {}));
      if (lastPlay.waiting !== undefined || lastPlay.joining) {
        await new Promise<void>((resolve) => {
          soundsThere.push(resolve);
          setTimeout(resolve, HEAR_LATE_MS);
        });
      }
    }
    if (score !== current || performance.now() - asked > HEAR_LATE_MS) return;
    await request();
  } catch {
    // not heard
  }
}

/** A selection action of the keyboard (item L5j2), by its MuseScore code. While the score plays, Right and Left (with
 *  Ctrl or not) move the playback by a beat or a measure (NotationActionController::move); item L9r6: on a text
 *  selected they nudge it, an edit (leve_action). */
function selectAction(code: string): void {
  if (!current) return;
  const sideways = /^notation-move-(right|left)/.test(code);
  if (lastPlay.status === 'running' && sideways) {
    const step = code.includes('right') ? 1 : -1;
    void sendPlay('seek-beat', code.endsWith('-quickly') ? 2 * step : step);
    return;
  }
  if (sideways && selectionShown?.bar?.text) {
    void noteAction(code);
    return;
  }
  void selectRequest('selectAction', { code });
}

/** NotationConfiguration::selectionProximity (6 screen pixels by default), half of it each side of the point
  (NotationViewInputController::hitWidth). A finger gets twice as much. */
const SELECTION_PROXIMITY = 6;
const hitWidth = (touch: boolean) => (SELECTION_PROXIMITY * (touch ? 2 : 1) * 0.5) / (CSS_PX_PER_UNIT * view.zoom);
/** A second click this soon and this near is a double click (Windows' default, which QApplication::doubleClickInterval
 *  reads), item L5j2. */
const DOUBLE_CLICK_MS = 500;
/** A finger held still this long is Shift+click on a touch screen: a range up to there (item L5j2). */
const LONG_PRESS_MS = 500;
interface Press {
  id: number;
  x: number;
  y: number;
  moved: boolean;
  touch: boolean;
  /** Shift and a drag that started on nothing (NotationInteraction::doDragLasso): 'maybe' until it moves */
  lasso: 'maybe' | 'on' | 'no' | null;
  /** The point it started at, on its page */
  at: { page: number; x: number; y: number } | null;
  /** The finger was held: its range was made (item L9i: in note input, its note taken out) */
  held: boolean;
  /** Item L9i: a finger in note input, which writes: a tap puts a note, held it takes one out */
  write: boolean;
  /** The lasso's first step went to the engine */
  lassoSent: boolean;
  /** Where the pointer was last (item L5j3: the lasso follows a scroll too) */
  last: { x: number; y: number };
  timer: number;
  /** Item L10g8: a press with Ctrl+Shift, which the engine answers: true when the element hit was selected to be
   *  dragged out of the score (the release then does nothing more) */
  outgoing: Promise<boolean> | null;
}
let pressed: Press | null = null;
let lastClick: { time: number; x: number; y: number; at: { page: number; x: number; y: number }; touch: boolean } | null = null;
let lastPointerTouch = false;
/** The lasso's request on its way, and the one to send after it (one at a time, the last one wins). */
type LassoStep = { at: { page: number; x: number; y: number }; rects: LassoRect[]; end: boolean };
let lassoSending = false;
let lassoNext: LassoStep | null = null;

function sendLasso(step: LassoStep, start = false): void {
  if (lassoSending && !start) {
    lassoNext = step;
    return;
  }
  lassoSending = true;
  const press = pressed;
  void selectRequest('selectLasso', { ...step, width: hitWidth(false), start }).then((result) => {
    lassoSending = false;
    // It started on an element: the desktop would drag that element instead, which the app does not do yet
    if (start && result === null && press?.lasso === 'on') {
      press.lasso = 'no';
      view.setLasso(null);
      lassoNext = null;
      return;
    }
    const next = lassoNext;
    lassoNext = null;
    if (next) sendLasso(next);
  });
}

desk.addEventListener('pointerdown', (event) => {
  lastPointerTouch = event.pointerType === 'touch';
  if (pressed) clearTimeout(pressed.timer);
  // Item L9h: in note input the mouse writes instead (NotationViewInputController::mousePressEvent)
  if (event.isPrimary && noteClick(event)) {
    pressed = null;
    return;
  }
  // Item L10i: the right button selects as the desktop's does, and the menu opens with the browser's contextmenu event
  if (event.button === 2 && current && app.dataset.area === 'score') {
    pressed = null;
    rightPress = { at: { x: event.clientX, y: event.clientY }, state: rightPressState(event) };
    return;
  }
  if (!event.isPrimary || event.button !== 0 || !current || app.dataset.area !== 'score') {
    pressed = null;
    return;
  }
  const touch = event.pointerType === 'touch';
  // Item L10c: a press on the text edited moves its cursor (or selects)
  if (textPress(event, touch)) {
    pressed = null;
    return;
  }
  // Item L9r12: a press on a grip of the element edited (mousePress_considerGrip), dragged or not
  if (gripPress(event, touch)) {
    pressed = null;
    return;
  }
  const onPage = (event.target as HTMLElement).closest?.('.pages') ? view.pointAt(event.clientX, event.clientY) : null;
  const press: Press = {
    id: event.pointerId,
    x: event.clientX,
    y: event.clientY,
    moved: false,
    touch,
    lasso: event.shiftKey && !touch && onPage ? 'maybe' : null,
    at: onPage,
    held: false,
    write: touch && inNoteInput(),
    lassoSent: false,
    last: { x: event.clientX, y: event.clientY },
    timer: 0,
    outgoing: null,
  };
  pressed = press;
  // Item L10g8: Ctrl+Shift on an element that may leave the score selects it alone, and a drag then takes a copy of it
  // to a palette, or to another place of the score (mousePress_considerDragOutgoingElement, startOutgoingDragElement);
  // on anything else the press goes on as without it (the lasso, and the click's range on the release)
  if (onPage && !touch && event.shiftKey && (event.ctrlKey || event.metaKey) && !inNoteInput()) {
    press.lasso = null;
    press.outgoing = outgoingPress(event, press, onPage);
  }
  if (touch && onPage) {
    press.timer = window.setTimeout(() => {
      if (pressed !== press || press.moved || pinch || touches.size > 1) return;
      press.held = true;
      navigator.vibrate?.(10);
      // Item L9i: in note input the finger held takes the note there out, as the desktop's right button
      if (press.write) void noteAction('remove-note', `${onPage.page} ${onPage.x} ${onPage.y}`);
      else {
        // Item L10i: then the context menu opens at the finger, for the element held (as a long press does on the iPhone)
        void selectRequest('select', { ...onPage, width: hitWidth(true), modifiers: 1, playing: lastPlay.status === 'running' })
          .then(() => contextRequest(false))
          .then((state) => {
            if (state && !press.moved && !pinch) void showContextMenu(state, press.x, press.y, false);
          });
      }
    }, LONG_PRESS_MS);
  }
});
desk.addEventListener('pointermove', (event) => {
  const press = pressed;
  if (!press || event.pointerId !== press.id) return;
  if (!press.moved && Math.hypot(event.clientX - press.x, event.clientY - press.y) > (press.touch ? 10 : 4)) {
    press.moved = true;
    clearTimeout(press.timer);
    if (press.lasso === 'maybe' && press.at && lastPlay.status !== 'running') {
      press.lasso = 'on';
      desk.setPointerCapture(event.pointerId);
    } else if (press.lasso === 'maybe') {
      press.lasso = 'no';
    }
  }
  press.last = { x: event.clientX, y: event.clientY };
  moveLasso(press);
});

/** The lasso up to where the pointer is (item L5j2), in the units of the page where it started, and on each page it
 *  covers (item L5j3). */
function lassoTo(press: Press, end: boolean): { lasso: LassoRect; step: LassoStep } | null {
  if (press.lasso !== 'on' || !press.at) return null;
  const to = view.pointOnPage(press.at.page, press.last.x, press.last.y);
  const lasso = { page: press.at.page, x1: press.at.x, y1: press.at.y, x2: to.x, y2: to.y };
  return { lasso, step: { at: press.at, rects: view.lassoRects(lasso), end } };
}

function moveLasso(press: Press): void {
  const got = lassoTo(press, false);
  if (!got) return;
  view.setLasso(got.lasso);
  const first = !press.lassoSent;
  press.lassoSent = true;
  sendLasso(got.step, first);
}
// A scroll while the lasso is drawn (the wheel, with the button held) takes it on to the pages scrolled to
desk.addEventListener('scroll', () => {
  if (pressed?.lasso === 'on') moveLasso(pressed);
}, { passive: true });
desk.addEventListener('pointercancel', () => {
  if (pressed) clearTimeout(pressed.timer);
  if (pressed?.lasso === 'on') view.setLasso(null);
  pressed = null;
});
// The browser's menu of a finger held: the hold makes a range instead. Item L9h: nor after the right button took a
// note out in note input (m_ignoreNextMouseContextMenuEvent)
desk.addEventListener('contextmenu', (event) => {
  if (noteRightClicked) {
    noteRightClicked = false;
    rightPress = null;
    event.preventDefault();
    return;
  }
  if (lastPointerTouch && (event.target as HTMLElement).closest?.('.pages')) {
    event.preventDefault();
    return;
  }
  // Item L10i: the score's context menu (AbstractNotationPaintView::event, QEvent::ContextMenu), after the right button's
  // press, or from the keyboard (the menu key, Shift+F10) at the element hit or selected
  if (!current || app.dataset.area !== 'score') return;
  event.preventDefault();
  const press = rightPress;
  rightPress = null;
  if (press) void press.state.then((state) => state && showContextMenu(state, press.at.x, press.at.y, false));
  else void contextMenuFromKeyboard();
});

/** Item L10i: the right button's press on the score, and what it answered for the context menu. */
let rightPress: { at: { x: number; y: number }; state: Promise<ContextMenuState | null> } | null = null;
/** The right button's press (NotationViewInputController::mousePressEvent): on a page, as leve_select takes it (16 in
 *  `modifiers`, with Shift and Ctrl); off the pages it hits nothing. */
function rightPressState(event: PointerEvent): Promise<ContextMenuState | null> {
  const onPage = (event.target as HTMLElement).closest?.('.pages') ? view.pointAt(event.clientX, event.clientY) : null;
  if (!onPage) return contextRequest(true);
  const modifiers = 16 | (event.shiftKey ? 1 : 0) | (event.ctrlKey || event.metaKey ? 2 : 0);
  return selectRequest('select', { ...onPage, width: hitWidth(false), modifiers, playing: lastPlay.status === 'running' }).then(
    (reply) => reply?.selection.context ?? null,
  );
}

/** What the context menu shows now (leve_context_menu), in turn with the selection's requests; `press`, after a press
 *  of the right button off the pages (the selection is then looked at again: an editing may have ended). */
function contextRequest(press: boolean): Promise<ContextMenuState | null> {
  const score = current;
  const run = selectionQueue.then(async () => {
    if (!score || score !== current) return null;
    await currentInEngine();
    if (score !== current || inEngineScore() !== score) return null;
    return engine.request('contextMenu', { press });
  });
  selectionQueue = run.catch(() => {});
  const state = run.catch(() => null);
  return press ? state.then(async (got) => (await selectRequest('selection', {}), got)) : state;
}

/** "notation-context-menu" (Shift+F10, the menu key): the menu at the element hit or selected (selectionElementPos), or
 *  in the middle of the score's view. */
async function contextMenuFromKeyboard(): Promise<void> {
  const state = await contextRequest(false);
  if (!state) return;
  const box = desk.getBoundingClientRect();
  const at = state.at ? view.clientOf(...state.at) : null;
  const inside = at && at.x >= box.left && at.x <= box.right && at.y >= box.top && at.y <= box.bottom;
  void showContextMenu(state, inside ? at.x : box.left + box.width / 2, inside ? at.y : box.top + box.height / 2, true);
}

// Item L10i2: Edit > Find / Go to (Ctrl+F), the band under the score (findBar.ts), downloaded when it first opens. Each
// change of its text is the engine's "find <text>" (SearchPopupModel::search), in turn with the other selections. The
// keys typed while it comes the first time are its box's, not the score's shortcuts (a "5" typed right after Ctrl+F).
let findLoading: Promise<import('./findBar').FindBar> | null = null;
let findTyped: string[] | null = null;
function holdFindKey(event: KeyboardEvent): void {
  if (!findTyped || event.ctrlKey || event.metaKey || event.altKey) return;
  if ([...event.key].length !== 1 && !['Backspace', 'Enter', 'Escape'].includes(event.key)) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  findTyped.push(event.key);
}
async function openFind(): Promise<void> {
  const first = !findLoading;
  if (first) {
    findTyped = [];
    document.addEventListener('keydown', holdFindKey, true);
    findLoading = import('./findBar').then(({ FindBar }) => {
      const bar = new FindBar({
        search: (text) => void selectRequest('selectAction', { code: `find ${text}` }),
        closed: () => desk.focus({ preventScroll: true }),
      });
      app.append(bar.el);
      return bar;
    });
    findLoading.catch(() => (findLoading = null)).finally(() => document.removeEventListener('keydown', holdFindKey, true));
  }
  const typed = first ? findTyped : null;
  let bar: import('./findBar').FindBar;
  try {
    bar = await (findLoading as Promise<import('./findBar').FindBar>);
  } catch (error) {
    // (it did not come: the next Ctrl+F asks again)
    findTyped = null;
    console.warn('find:', error);
    return;
  }
  if (first) findTyped = null;
  if (current && app.dataset.area === 'score') bar.show(typed ?? []);
}

/** Where the context menu is placed: a point of the window. */
let contextAnchor: HTMLElement | null = null;
/** Item L10i: the score's context menu (NotationContextMenu) for `state`, at (x, y) of the window. Its items are the app's
 *  menu items of their actions (the menu bar's: on, off and why); from the keyboard the first one is focused. */
async function showContextMenu(state: ContextMenuState, x: number, y: number, keyboard: boolean): Promise<void> {
  const score = current;
  const [{ contextMenuNodes }] = await Promise.all([import('./contextMenu'), loadMenus()]);
  const data = contextMenuData;
  if (!data || !score || score !== current || app.dataset.area !== 'score') return;
  const named = (name: string): MenuEntry => data[name];
  const nodes = contextMenuNodes(state, {
    item: (name, checked) => {
      const entry = named(name);
      const item = itemFor(entry.c, menuTitle(entry), entry.k);
      return checked === undefined ? item : { ...item, checked };
    },
    title: (name) => menuTitle(named(`${name}`)),
    editStyle: (style) => {
      const entry = named('edit-style');
      const item = itemFor(entry.c, menuTitle(entry), entry.k);
      return {
        ...item,
        run: () => {
          styleDialogAt = style;
          item.run?.();
        },
      };
    },
    // (the continuous view is item L10m's: the notation is always shown as pages)
    // (item L10m2: "Move measures" only in the page view, NotationContextMenuModel)
    pageView,
  });
  if (!nodes.length) return;
  if (!contextAnchor) {
    contextAnchor = document.createElement('span');
    contextAnchor.className = 'ctx-anchor';
    contextAnchor.setAttribute('aria-hidden', 'true');
    document.body.append(contextAnchor);
  }
  contextAnchor.style.left = `${x}px`;
  contextAnchor.style.top = `${y}px`;
  const focused = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : desk;
  openMenu(nodes, contextAnchor, { label: t('contextMenu'), focus: keyboard ? 'first' : 'none', returnTo: focused });
  // (opened by the mouse or a finger, the menu itself takes the keyboard, as the desktop's does: Esc closes it, also
  // when the focus was in a box whose own Esc keeps it, as the zoom's)
  if (!keyboard) {
    const popup = [...document.querySelectorAll<HTMLElement>('.pop[role="menu"]')].pop();
    if (popup) {
      popup.tabIndex = -1;
      popup.focus({ preventScroll: true });
    }
  }
}
desk.addEventListener('pointerup', (event) => {
  const press = pressed;
  pressed = null;
  if (press) clearTimeout(press.timer);
  if (press?.lasso === 'on' && event.pointerId === press.id && press.at) {
    // The lasso's end (NotationInteraction::endLasso): a range when it holds notes or rests
    view.setLasso(null);
    press.last = { x: event.clientX, y: event.clientY };
    const got = lassoTo(press, true);
    if (got) sendLasso(got.step);
    return;
  }
  // A click only: not a drag, a scroll or two fingers zooming, a finger held, and on the pages (not on the scroll bars)
  if (!press || event.pointerId !== press.id || press.held || pinch || touches.size > 0 || !current) return;
  // (item L10g8: after a press with Ctrl+Shift, the click only when the engine did not take the press)
  if (press.outgoing) {
    const release = { clientX: event.clientX, clientY: event.clientY, shiftKey: event.shiftKey, ctrlKey: event.ctrlKey, metaKey: event.metaKey };
    const onPages = !!(event.target as HTMLElement).closest?.('.pages');
    void press.outgoing.then((taken) => {
      if (!taken && !press.moved && onPages && current) releaseClick(press, release);
    });
    return;
  }
  if (press.moved || !(event.target as HTMLElement).closest?.('.pages')) return;
  releaseClick(press, event);
});

/** The click of a press let go (NotationViewInputController's mouseReleaseEvent and the selection of its press) */
function releaseClick(
  press: Press,
  event: { clientX: number; clientY: number; shiftKey: boolean; ctrlKey: boolean; metaKey: boolean },
): void {
  // Item L9i: in note input a tap puts a note where the finger went down, as the desktop's click (put-note, no Shift
  // nor Ctrl); on the release, since a finger that moves scrolls instead. Between the pages it does nothing.
  if (press.write) {
    lastClick = null;
    if (press.at && inNoteInput()) void noteAction('put-note', `${press.at.page} ${press.at.x} ${press.at.y} 0 0`);
    return;
  }
  const modifiers = (event.shiftKey ? 1 : 0) | (event.ctrlKey || event.metaKey ? 2 : 0);
  const at = view.pointAt(event.clientX, event.clientY);
  if (!at) {
    lastClick = null;
    // Between the pages: a click on nothing (the selection goes, without Shift or Ctrl)
    if (modifiers !== 1 && modifiers !== 2 && selectionShown && !selectionShown.none) void selectRequest('selectClear', {});
    return;
  }
  // The second click of a double click is the double click (NotationViewInputController::mouseDoubleClickEvent), on
  // what the first one hit
  const now = performance.now();
  const near = press.touch ? 16 : 5;
  if (lastClick && now - lastClick.time < DOUBLE_CLICK_MS && Math.hypot(event.clientX - lastClick.x, event.clientY - lastClick.y) < near) {
    const first = lastClick;
    lastClick = null;
    if (press.touch) primeTextEdit(view.textInput);
    void selectRequest('selectDouble', { ...first.at, width: hitWidth(first.touch), modifiers });
    return;
  }
  lastClick = { time: now, x: event.clientX, y: event.clientY, at, touch: press.touch };
  // Item L10c: a tap on a text selected alone may start its editing: a phone's keyboard comes up only for a focus in the
  // gesture
  if (press.touch && selectionShown?.textEditable) primeTextEdit(view.textInput);
  void selectRequest('select', { ...at, width: hitWidth(press.touch), modifiers, playing: lastPlay.status === 'running' });
}

/** Item L10g8: the press of Ctrl+Shift (`modifiers` 8 of "select"): when the engine selected the element hit to be dragged
 *  out, its picture is asked (startOutgoingDragElement's pixmap) and the press becomes the drag of it (cellDrag.ts, as
 *  "score"), while the button is still held. Gives whether the engine took the press. */
async function outgoingPress(event: PointerEvent, press: Press, at: { page: number; x: number; y: number }): Promise<boolean> {
  const result = await selectRequest('select', { ...at, width: hitWidth(false), modifiers: 3 | 8, playing: lastPlay.status === 'running' });
  if (!result?.selection.outgoing) {
    // (the lasso of Shift, as without Ctrl)
    if (pressed === press && !press.moved) press.lasso = 'maybe';
    return false;
  }
  lastClick = null;
  const [picture, { pressCell, setCellDragHost }] = await Promise.all([
    engine.request('dragPicture', {}).catch(() => null),
    import('./cellDrag'),
  ]);
  if (!picture || pressed !== press) return true;
  await fontsReady(picture.fonts);
  if (pressed !== press) return true;
  setCellDragHost(cellDragHost);
  pressCell(event, view.picture(picture), 'score');
  return true;
}

// --- Item L10c: the pointer on the text edited (NotationViewInputController: a press on it, updateTextCursorPosition,
// the cursor there, with Shift the selection grown to it; a drag, the selection to the pointer, NotationInteraction::drag
// on a text; a double click, its word, mouseDoubleClickEvent's selectText; a triple click, all of it). The engine gets the
// press and the points the pointer went through when it is let go, as a grip's drag.

let textClicks = { time: 0, x: 0, y: 0, count: 0 };

function textPress(event: PointerEvent, touch: boolean): boolean {
  if (!view.textShown || event.button !== 0 || !view.onText(event.clientX, event.clientY, touch ? 8 : 0)) return false;
  const start = view.pointAt(event.clientX, event.clientY);
  if (!start) return false;
  const now = performance.now();
  const near = touch ? 16 : 5;
  const again = now - textClicks.time < DOUBLE_CLICK_MS && Math.hypot(event.clientX - textClicks.x, event.clientY - textClicks.y) < near;
  textClicks = { time: now, x: event.clientX, y: event.clientY, count: again ? Math.min(textClicks.count + 1, 3) : 1 };
  const count = textClicks.count;
  const mods = (event.shiftKey ? 1 : 0) | (event.ctrlKey || event.metaKey ? 2 : 0);
  const id = event.pointerId;
  let last = start;
  let moved = false;
  // (the box typed in keeps the focus: the press is not the page's)
  event.preventDefault();
  desk.setPointerCapture(id);
  const move = (e: PointerEvent) => {
    if (e.pointerId !== id) return;
    if (!moved && Math.hypot(e.clientX - event.clientX, e.clientY - event.clientY) <= (touch ? 10 : 4)) return;
    moved = true;
    last = { page: start.page, ...view.pointOnPage(start.page, e.clientX, e.clientY) };
  };
  const up = (e: PointerEvent) => {
    if (e.pointerId !== id) return;
    desk.removeEventListener('pointermove', move);
    desk.removeEventListener('pointerup', up);
    desk.removeEventListener('pointercancel', up);
    primeTextEdit(view.textInput);
    if (e.type === 'pointercancel') return;
    if (count === 2 && !moved) void noteAction('text-select', 'word');
    else if (count === 3 && !moved) void noteAction('text-select', 'all');
    else {
      const points = moved ? `${start.page} ${start.x} ${start.y} ${start.page} ${last.x} ${last.y}` : `${start.page} ${start.x} ${start.y}`;
      void noteAction('text-click', `${mods} ${points}`);
    }
  };
  desk.addEventListener('pointermove', move);
  desk.addEventListener('pointerup', up);
  desk.addEventListener('pointercancel', up);
  return true;
}

// --- The grips of the element edited (item L9r12): a press on one makes it the current grip (NotationViewInputController::
// mousePress_considerGrip: startEditGrip), and a drag moves it (NotationInteraction::startDrag, drag and endDrag, one
// change, "Drag element(s)"): the grip follows the pointer on the screen, and the engine gets the press and the points
// the pointer went through when it is let go. Shift drags only up and down, Ctrl only sideways, as on the desktop.

interface GripPress {
  id: number;
  index: number;
  page: number;
  x: number;
  y: number;
  touch: boolean;
  moved: boolean;
  modifiers: number;
  points: { x: number; y: number }[];
}
let gripPressed: GripPress | null = null;

function gripPress(event: PointerEvent, touch: boolean): boolean {
  const grips = view.gripsShown;
  if (!grips || inNoteInput() || !(event.target as HTMLElement).closest?.('.pages')) return false;
  const index = view.gripAt(event.clientX, event.clientY, touch ? 2 : 1);
  if (index < 0) return false;
  const at = view.pointOnPage(grips.page, event.clientX, event.clientY);
  gripPressed = {
    id: event.pointerId,
    index,
    page: grips.page,
    x: event.clientX,
    y: event.clientY,
    touch,
    moved: false,
    modifiers: (event.shiftKey ? 1 : 0) | (event.ctrlKey || event.metaKey ? 2 : 0),
    points: [at],
  };
  desk.setPointerCapture(event.pointerId);
  event.preventDefault();
  lastClick = null;
  return true;
}

desk.addEventListener('pointermove', (event) => {
  const press = gripPressed;
  if (!press || event.pointerId !== press.id) return;
  if (!press.moved && Math.hypot(event.clientX - press.x, event.clientY - press.y) <= (press.touch ? 10 : 4)) return;
  press.moved = true;
  const to = view.pointOnPage(press.page, event.clientX, event.clientY);
  press.points.push(to);
  const [x0, y0] = view.gripsShown?.points[press.index] ?? [to.x, to.y];
  const start = press.points[0];
  // (the constraint of Shift and Ctrl, DragMode::OnlyY and OnlyX)
  view.setGripDrag({
    index: press.index,
    x: press.modifiers & 1 ? x0 : x0 + to.x - start.x,
    y: press.modifiers & 2 && !(press.modifiers & 1) ? y0 : y0 + to.y - start.y,
  });
});
const endGripPress = (event: PointerEvent, cancel: boolean) => {
  const press = gripPressed;
  if (!press || event.pointerId !== press.id) return;
  gripPressed = null;
  if (cancel) {
    view.setGripDrag(null);
    return;
  }
  const points = press.points.map((p) => `${press.page} ${p.x} ${p.y}`).join(' ');
  // (item L10h: 8, "Snap to grid", the Properties panel's)
  const args = `${press.index} ${hitWidth(false)} ${press.modifiers | (appPrefs.snapToGrid ? 8 : 0)} ${points}`;
  void noteAction(press.moved ? 'edit-drag' : 'edit-grip', args);
};
desk.addEventListener('pointerup', (event) => endGripPress(event, false));
desk.addEventListener('pointercancel', (event) => endGripPress(event, true));
// A finger on a grip drags it instead of scrolling
desk.addEventListener(
  'touchstart',
  (event) => {
    const touch = event.touches[0];
    if (event.touches.length === 1 && touch && view.gripsShown && view.gripAt(touch.clientX, touch.clientY, 2) >= 0) event.preventDefault();
  },
  { passive: false },
);

// --- Writing with the mouse (item L9h): in note input a click puts a note where it is, as the desktop's
// NotationViewInputController::handleClickInNoteInputMode ("put-note": Shift replaces the chord, Ctrl inserts), the
// right button takes it out ("remove-note"), and the shadow note follows the mouse (hoverMoveEvent:
// showShadowNoteForPosition). The finger (item L9i) writes on its release, in the selection's pointer handlers above.

/** Whether the notation shown is in note input (the toolbar marks "note-input", NotationUiActions::actionChecked). */
function inNoteInput(): boolean {
  return !!selectionShown?.bar?.checked.includes('note-input');
}

/** The right button took a note out: the browser's menu that follows is not shown. */
let noteRightClicked = false;

/** A press of the mouse (or a pen) on the pages in note input: its note put or taken out, on the press, as the
 *  desktop's mousePressEvent. True when it was one (the selection's click does not follow); between the pages the
 *  desktop's putNote finds no place, and nothing happens. */
function noteClick(event: PointerEvent): boolean {
  if (event.pointerType === 'touch' || !current || app.dataset.area !== 'score' || !inNoteInput()) return false;
  // (the middle button moves the canvas, on the desktop too)
  if (event.button !== 0 && event.button !== 2) return false;
  // (not the scroll bars)
  if (!(event.target as HTMLElement).closest?.('.pages')) return false;
  if (event.button === 2) noteRightClicked = true;
  const at = view.pointAt(event.clientX, event.clientY);
  if (!at) return true;
  const where = `${at.page} ${at.x} ${at.y}`;
  if (event.button === 2) void noteAction('remove-note', where);
  else void noteAction('put-note', `${where} ${event.shiftKey ? 1 : 0} ${event.ctrlKey || event.metaKey ? 1 : 0}`);
  return true;
}

/** The actions after which the desktop hides the shadow note (NotationNoteInput::padNote and addNote; item L9r5: and
 *  the percussion's keys, "note-action"). */
const SHADOW_HIDERS = /^(pad-|note-breve$|note-longa$|note-[a-g]$|chord-[a-g]$|insert-[a-g]$|note-action$)/;
/** Where the mouse asks for the shadow note next, while one request is on its way (one at a time, one a frame at most,
 *  the last place wins); item L9k2: or the pitch of the piano key under the mouse. */
let shadowWanted: { page: number; x: number; y: number } | { pitch: number } | null = null;
let shadowBusy = false;
/** Counts the hides: a shadow note asked before one is not shown. */
let shadowGeneration = 0;
/** Item L9r22: the shadow note shown now (with its drum), null when none is. */
let shadowShown: ShadowNote | null = null;
/** Item L9r22: whether Shift is held, as the last key or mouse event said. */
let shiftHeld = false;

function hideShadow(): void {
  shadowGeneration += 1;
  shadowWanted = null;
  shadowShown = null;
  showDrumPopup(false);
  if (view.shadowShown) view.setShadow(null);
}

function hoverShadow(event: PointerEvent): void {
  if (event.pointerType === 'touch' || !current || app.dataset.area !== 'score' || !inNoteInput() || touches.size) {
    hideShadow();
    return;
  }
  const at = (event.target as HTMLElement).closest?.('.pages') ? view.pointAt(event.clientX, event.clientY) : null;
  if (!at) {
    hideShadow();
    return;
  }
  // Item L9r22: with the popup open, the shadow note keeps its x (NotationViewInputController::hoverMoveEvent: "prevents
  // the popup from jumping horizontally to other input positions"); with Shift held, the popup shows
  if (!drumPopup.hidden && shadowShown?.at && shadowShown.index === at.page) at.x = shadowShown.at[0];
  shiftHeld = event.shiftKey;
  askShadow(at);
}

/** The shadow note asked at `at` (the last place wins). */
function askShadow(at: { page: number; x: number; y: number } | { pitch: number }): void {
  shadowWanted = at;
  if (shadowBusy) return;
  shadowBusy = true;
  requestAnimationFrame(sendShadow);
}

function sendShadow(): void {
  const at = shadowWanted;
  const score = current;
  const generation = shadowGeneration;
  shadowWanted = null;
  if (!at || !score) {
    shadowBusy = false;
    return;
  }
  const run = selectionQueue.then(async () => {
    if (score !== current || generation !== shadowGeneration) return;
    await currentInEngine();
    if (score !== current) return;
    const shadow = 'pitch' in at ? await engine.request('shadowPitch', at) : await engine.request('shadowNote', at);
    if (shadow) await fontsReady(shadow.fonts);
    if (score === current && generation === shadowGeneration && inNoteInput()) {
      view.setShadow(shadow);
      shadowShown = shadow;
      showDrumPopup(shiftHeld);
    }
  });
  selectionQueue = run.catch(() => {});
  void run
    .catch((error: unknown) => console.error('shadow note:', error))
    .finally(() => {
      shadowBusy = false;
      if (!shadowWanted) return;
      shadowBusy = true;
      requestAnimationFrame(sendShadow);
    });
}

desk.addEventListener('pointermove', hoverShadow);
desk.addEventListener('pointerleave', hideShadow);

/** Item L9k2: PianoKeyboardController::setHoveredKey, the key under the mouse changed (null: none): in note input, the
 *  shadow note of its pitch at the input's place (showShadowNoteForMidiPitch), or hidden (hideShadowNote); out of it,
 *  nothing. */
function pianoHover(key: number | null): void {
  if (!current || app.dataset.area !== 'score' || !inNoteInput()) return;
  if (key === null) hideShadow();
  else askShadow({ pitch: key });
}

// --- Item L9r22: the shadow note's popup on an unpitched percussion staff (ShadowNotePopup and
// PercussionNotePopupContent): with Shift held (NotationViewInputController: keyPressEvent of Shift and hoverMoveEvent
// with Shift call updateShadowNotePopupVisibility; another key, or Shift let go, hides it), beside the shadow note's
// notehead, the drum's name and key, and with other drums on the same line, the buttons that choose the previous and
// the next of them ("drum-note"), the shadow note drawn again where it is.

const drumPopup = document.createElement('div');
drumPopup.className = 'drum-popup';
drumPopup.hidden = true;
// (the desktop's popup takes no focus and has no navigation: the mouse's helper; the keys have the drums' shortcuts)
drumPopup.setAttribute('aria-hidden', 'true');
const drumPrev = document.createElement('button');
const drumNext = document.createElement('button');
const drumName = document.createElement('b');
const drumKey = document.createElement('span');
{
  const buttons = document.createElement('span');
  buttons.className = 'dp-buttons';
  for (const [button, path] of [
    [drumPrev, 'M10 4 6 8l4 4'],
    [drumNext, 'M6 4l4 4-4 4'],
  ] as const) {
    button.type = 'button';
    button.tabIndex = -1;
    button.className = 'dp-button';
    button.innerHTML = `<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="${path}" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    buttons.append(button);
  }
  const label = document.createElement('span');
  label.className = 'dp-label';
  drumKey.className = 'dp-key';
  label.append(drumName, drumKey);
  drumPopup.append(buttons, label);
}
// A press on the popup is not a click on the score (the desktop's popup is a window of its own), nor its hover
for (const type of ['pointerdown', 'pointermove', 'pointerup'] as const) {
  drumPopup.addEventListener(type, (event) => {
    event.stopPropagation();
    if (type === 'pointerdown') event.preventDefault();
  });
}
/** prevDrumNote and nextDrumNote: the input's drum, then the shadow note shown again where it is
 *  (showShadowNoteForPosition(shadowNote->pos())). */
function stepDrum(next: boolean): void {
  const shadow = shadowShown;
  const drum = shadow?.drum;
  const pitch = drum ? (next ? drum.next : drum.prev) : -1;
  if (!shadow?.at || pitch < 0) return;
  void noteAction('drum-note', String(pitch));
  askShadow({ page: shadow.index, x: shadow.at[0], y: shadow.at[1] });
}
drumPrev.addEventListener('click', () => stepDrum(false));
drumNext.addEventListener('click', () => stepDrum(true));

/** updateShadowNotePopupVisibility: shown when asked, with a shadow note on an unpitched percussion staff
 *  (ShadowNotePopupModel::canOpen); placed as ShadowNotePopup::updatePosition places it, at the right of the notehead
 *  by half its width, and centered on it. */
function showDrumPopup(show: boolean): void {
  const shadow = shadowShown;
  const drum = shadow?.drum;
  const box = show && shadow && drum ? view.pageBox(shadow.index, drum.head) : null;
  if (!box || !shadow || !drum) {
    drumPopup.hidden = true;
    return;
  }
  const buttons = drum.prev >= 0;
  drumPrev.parentElement!.hidden = !buttons;
  drumName.textContent = drum.name;
  drumKey.textContent = drum.shortcut ? `(${drum.shortcut})` : '';
  drumKey.hidden = !drum.shortcut;
  if (drumPopup.parentElement !== view.pages) view.pages.append(drumPopup);
  drumPopup.hidden = false;
  drumPopup.style.left = `${box.left + box.width * 1.5}px`;
  drumPopup.style.top = `${box.top + box.height / 2 - drumPopup.offsetHeight / 2}px`;
}
document.addEventListener(
  'keydown',
  (event) => {
    shiftHeld = event.shiftKey;
    showDrumPopup(event.key === 'Shift');
  },
  true,
);
document.addEventListener(
  'keyup',
  (event) => {
    if (event.key !== 'Shift') return;
    shiftHeld = false;
    showDrumPopup(false);
  },
  true,
);
window.addEventListener('blur', () => {
  shiftHeld = false;
  showDrumPopup(false);
});

// --- Item L10c5: the dynamics popup (dynamicPopup.ts), downloaded with the first dynamic selected, while a dynamic is
// selected alone or edited, out of note input and of a grip's drag
let dynamicPopup: import('./dynamicPopup').DynamicPopup | null = null;
/** The music font the popup's icons were drawn in */
let dynamicFont = '';
/** A button of the popup was used: the reply's selection is the same dynamic's (the popup keeps its page) */
let dynamicApplied = false;
function dynamicPlace(): import('./dynamicPopup').DynamicPlace | null {
  const dynamic = selectionShown?.dynamic;
  if (!dynamic || inNoteInput() || gripPressed) return null;
  let [x, y, w, h] = [dynamic[1], dynamic[2], dynamic[3], dynamic[4]];
  // While it is edited, around its edit frame too, which is drawn a little outside the dynamic: the popup never covers it
  const text = selectionShown?.text;
  if (text && text.page === dynamic[0]) {
    const [fx, fy, fw, fh] = text.frame;
    const [right, bottom] = [Math.max(x + w, fx + fw), Math.max(y + h, fy + fh)];
    [x, y] = [Math.min(x, fx), Math.min(y, fy)];
    [w, h] = [right - x, bottom - y];
  }
  const box = view.pageBox(dynamic[0], [x, y, w, h]);
  return box && { ...box, above: dynamic[5] };
}
function showDynamicPopup(changed: boolean): void {
  const dynamic = selectionShown?.dynamic;
  const fresh = changed && !dynamicApplied;
  dynamicApplied = false;
  if (!dynamic) {
    dynamicPopup?.hide();
    return;
  }
  if (!dynamicPopup) {
    void first('dynamic popup', () => import('./dynamicPopup').then(({ DynamicPopup }) => {
      dynamicPopup = new DynamicPopup({
        engine,
        fontsReady: (list) => fontsReady(list).then(() => {}),
        apply: (page, index) => {
          dynamicApplied = true;
          void noteAction('dynamic-popup', `${page} ${index}`);
        },
        leave: () => desk.focus({ preventScroll: true }),
      });
      showDynamicPopup(true);
    }));
    return;
  }
  if (dynamicPopup.el.parentElement !== view.pages) view.pages.append(dynamicPopup.el);
  if (dynamic[6] !== dynamicFont) {
    dynamicPopup.forget();
    dynamicFont = dynamic[6];
  }
  dynamicPopup.show(dynamicPlace(), fresh);
}
view.onLayout = () => {
  dynamicPopup?.replace(dynamicPlace());
  elementPopup?.replace(elementPlace());
  if (!drumPopup.hidden) showDrumPopup(true);
};

// --- Item L10i8: the other element popups (elementPopup.ts: the harp pedal diagram's, the capo's, the string tunings',
// the staff visibility indicator's and, item L10i12, the sound flag's and the partial tie's), downloaded with
// the first one, while their element is selected alone, out of note input and of a grip's drag
let elementPopup: import('./elementPopup').ElementPopup | null = null;
/** A control of the popup was used: the reply's selection is the same element's */
let elementApplied = false;
function elementPlace(): import('./elementPopup').ElementPlace | null {
  const popup = selectionShown?.popup;
  if (!popup || inNoteInput() || gripPressed) return null;
  const box = view.pageBox(popup.page, popup.box);
  if (!box) return null;
  const staffBox = popup.type === 'harp' && popup.staff ? view.pageBox(popup.page, [popup.box[0], popup.staff[0], popup.box[2], popup.staff[1]]) : null;
  // (item L10i12: the partial tie popup's corner)
  const at = popup.type === 'tie' ? view.pageBox(popup.page, [popup.at[0], popup.at[1], 0, 0]) : null;
  return { ...box, staff: staffBox && { top: staffBox.top, height: staffBox.height }, at: at && { left: at.left, top: at.top } };
}
function showElementPopup(changed: boolean): void {
  const popup = selectionShown?.popup;
  const fresh = changed && !elementApplied;
  elementApplied = false;
  if (!popup) {
    elementPopup?.hide();
    return;
  }
  if (!elementPopup) {
    void first('element popup', () => import('./elementPopup').then(({ ElementPopup }) => {
      elementPopup = new ElementPopup({
        apply: (args) => {
          elementApplied = true;
          void noteAction('element-popup', args);
        },
        leave: () => desk.focus({ preventScroll: true }),
        // (item L10i12: PartialTiePopupModel::onClosed, after the selection that closed it)
        tieClosed: (tie) => void noteAction('partial-tie-closed', tie),
      });
      showElementPopup(true);
    }));
    return;
  }
  if (elementPopup.el.parentElement !== view.pages) view.pages.append(elementPopup.el);
  elementPopup.show(popup, elementPlace(), fresh);
}
/** AbstractNotationPaintView::moveCanvas and setScaling: the view scrolled or zoomed by the user closes the popups */
function dismissElementPopups(): void {
  dynamicPopup?.dismiss();
  elementPopup?.dismiss();
}
view.onUserScroll = dismissElementPopups;

let pageFrame = 0;
function showPage(): void {
  cancelAnimationFrame(pageFrame);
  pageFrame = requestAnimationFrame(() => {
    const count = view.pageCount;
    const page = view.currentPage();
    const text = count && page >= 0 ? t('pageOf', page + 1, count) : '';
    $('#page-ind').textContent = text;
    $('.page-chip').textContent = count && page >= 0 ? `${page + 1}/${count}` : '';
    desk.dataset.page = String(page + 1);
  });
}
desk.addEventListener('scroll', showPage, { passive: true });

// --- The note input (item L9c): MuseScore's actions by their codes (leve_action, item L9a), from the note input
// toolbar, the shortcuts and Add > Notes; each answers the selection with the note input's cursor and the toolbar's
// buttons marked (NoteInputBarModel::updateState), and the pages to draw again (item L9b).

/** The toolbar's icons (NotationUiActions' IconCodes, drawn in the app's stroke set). */
const NOTE_ICONS: Record<string, string> = {
  'note-input-by-note-name': 'i-pencil',
  'note-input-by-duration': 'i-dcursor',
  'pad-note-64': 'i-n64',
  'pad-note-32': 'i-n32',
  'pad-note-16': 'i-n16',
  'pad-note-8': 'i-n8',
  'pad-note-4': 'i-n4',
  'pad-note-2': 'i-n2',
  'pad-note-1': 'i-n1',
  'pad-dot': 'i-adot',
  'pad-rest': 'i-rest',
  flat2: 'i-flat2',
  flat: 'i-flat',
  nat: 'i-nat',
  sharp: 'i-sharp',
  sharp2: 'i-sharp2',
  tie: 'i-tie',
  'add-slur': 'i-slur',
  'add-marcato': 'i-marcato',
  'add-sforzato': 'i-accent',
  'add-tenuto': 'i-tenuto',
  'add-staccato': 'i-stacc',
  tuplet: 'i-tuplet',
  flip: 'i-flip',
  add: 'i-plus',
  // Item L9r7: the buttons the toolbar hides until "Customize toolbar" shows them
  'note-input-rhythm': 'i-m-rhythm',
  'note-input-repitch': 'i-m-repitch',
  'note-input-realtime-auto': 'i-m-rt-auto',
  'note-input-realtime-manual': 'i-m-rt-pedal',
  'note-input-timewise': 'i-m-insert',
  'pad-note-1024': 'i-n1024',
  'pad-note-512': 'i-n512',
  'pad-note-256': 'i-n256',
  'pad-note-128': 'i-n128',
  'note-breve': 'i-breve',
  'note-longa': 'i-longa',
  'pad-dot2': 'i-adot2',
  'pad-dot3': 'i-adot3',
  'pad-dot4': 'i-adot4',
  lv: 'i-lv',
  'cross-staff-beaming': 'i-cross',
  'customize-toolbar': 'i-cog',
};
/** The toolbar's buttons that open a menu (NoteInputBarModel: the tuplets and "Add"), and the one after it. */
const NOTE_MENUS = new Set(['cross-staff-beaming', 'tuplet', 'add']);
const noteBar = $('#notes');
const noteTip = $('#note-tip');
const noteButtons = new Map<string, HTMLButtonElement>();
/** Item L9i: the touch keys, and their chord key: while on, a letter adds its note to the chord (Shift and the
 *  letter, chord-c to chord-b), until it is pressed again or the toolbar goes. */
const noteKeys = $('#note-keys');
const chordKey = $<HTMLButtonElement>('#chord-mode');
let chordMode = false;

function setChordMode(on: boolean): void {
  chordMode = on;
  chordKey.setAttribute('aria-pressed', String(on));
  noteKeys.toggleAttribute('data-chord', on);
  for (const key of noteKeys.querySelectorAll<HTMLButtonElement>('[data-key]')) {
    key.dataset.a = `${on ? 'chord' : 'note'}-${key.dataset.key}`;
    const { title, shortcut } = action(key.dataset.a);
    key.setAttribute('aria-label', title);
    key.title = shortcut ? `${title} (${shortcut})` : title;
  }
}
/** The tip is shown once in note input, until it is hidden; hidden, it does not come back (PRODUCT.md, "Didática"). */
const TIP_STORE = 'leve.noteInputTipHidden';
let tipHidden = (() => {
  try {
    return localStorage.getItem(TIP_STORE) === '1';
  } catch {
    return false;
  }
})();

/** The toolbar's configuration (item L9r7): Customize toolbar changes it, and it is kept. */
let barItems: BarItem[] = loadBar();

/** The buttons of the toolbar as the configuration has them (NoteInputBarModel::load): the ones shown, then "Add" and the
 *  customize button. Drawn again when the configuration changes. */
function buildNoteBar(): void {
  noteBar.replaceChildren();
  noteButtons.clear();
  const separator = () => noteBar.append(Object.assign(document.createElement('span'), { className: 'sep' }));
  const add = (code: string) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = /^voice-\d$/.test(code) ? 'b ic voice' : 'b ic';
    button.dataset.note = code;
    // (one tab stop for the toolbar, set by resetToolbars)
    button.tabIndex = -1;
    if (code === 'add') {
      const title = plain(t('menuAdd'));
      button.setAttribute('aria-label', title);
      button.title = title;
    } else {
      button.dataset.a = code;
    }
    if (NOTE_MENUS.has(code)) {
      button.setAttribute('aria-haspopup', 'menu');
      button.setAttribute('aria-expanded', 'false');
    } else if (code !== 'customize-toolbar') {
      button.setAttribute('aria-pressed', 'false');
    }
    const icon = NOTE_ICONS[code];
    if (icon) button.innerHTML = `<svg class="i" aria-hidden="true"><use href="#${icon}" /></svg>`;
    else button.textContent = code.slice(-1);
    // A click leaves the focus where it was, as the desktop's toolbar buttons do (they take no focus from the mouse):
    // the letters typed next go to the score
    button.addEventListener('mousedown', (event) => event.preventDefault());
    noteBar.append(button);
    noteButtons.set(code, button);
  };
  for (const entry of shownButtons(barItems)) {
    if (entry === 0) separator();
    else add(entry);
  }
  // NoteInputBarModel::makeAddItem, and the toolbar's customize button (NoteInputBar.qml)
  separator();
  add('add');
  add('customize-toolbar');
  translate(noteBar);
  for (const [code, button] of noteButtons) {
    if (NOTE_MENUS.has(code)) continue;
    if (code === 'customize-toolbar') {
      button.setAttribute('aria-haspopup', 'dialog');
      button.addEventListener('click', () => void openCustomize());
      continue;
    }
    button.addEventListener('click', () => {
      const command = COMMANDS[code];
      if (!command) tell(t('notYetOf', button.getAttribute('aria-label') ?? ''));
      else if (command.enabled?.() === false) tell(command.why?.() ?? t('notYet'));
      else command.run();
    });
    // What the app has not got yet says so, as the menus do
    if (!NOTE_COMMANDS.has(code) && code !== 'customize-toolbar') {
      button.setAttribute('aria-disabled', 'true');
      button.setAttribute('aria-description', t('notYet'));
      button.title = `${button.title}: ${t('notYet')}`;
    }
  }
  const menuOf = (code: string) => () => {
    const entry = noteInputMenus?.find((menu) => menu.c === code);
    return entry && Array.isArray(entry.sub) ? toNodes(entry.sub) : [];
  };
  for (const code of NOTE_MENUS) {
    // (the cross-staff beaming's button is hidden until Customize toolbar shows it)
    const button = noteButtons.get(code);
    if (!button) continue;
    menuButton(button, () => button.getAttribute('aria-label') ?? '', menuOf(code));
  }
}

/** What Customize toolbar opens (item L9r7), downloaded when first used. */
async function openCustomize(): Promise<void> {
  const { openCustomizeToolbar } = await import('./customizeToolbar');
  openCustomizeToolbar({
    // (the button is drawn again with the toolbar)
    anchor: () => noteButtons.get('customize-toolbar')!,
    items: barItems,
    icon: (code) => (NOTE_ICONS[code] ? { symbol: NOTE_ICONS[code] } : { text: code.slice(-1) }),
    changed(items) {
      barItems = items;
      saveBar(items);
      buildNoteBar();
      showNoteBar();
      resetToolbars();
    },
  });
}

/** The tip put away, for good. */
function hideTip(): void {
  tipHidden = true;
  try {
    localStorage.setItem(TIP_STORE, '1');
  } catch {
    // no storage here: hidden until the page loads again
  }
  showNoteBar();
}
/** Item L73: a phone's bar as it comes up, from the 16th on: the durations most used, up to the whole note, the dot and the rest
 *  are in view with no scrolling (the longer row starts with the input modes and the 64th). */
let durationsSeen = false;
let wasInput = false;
function showDurations(): void {
  durationsSeen = true;
  const first = ['pad-note-16', 'pad-note-8', 'pad-note-4'].map((code) => noteButtons.get(code)).find((button) => button);
  if (first && onPhone.matches) noteBar.scrollLeft += first.getBoundingClientRect().left - noteBar.getBoundingClientRect().left - 4;
}
/** The toolbar's other parts, set up once: the touch keys and the tip. */
function setupNoteKeys(): void {
  // Item L9i: the touch keys do what their keys do (a letter, with the chord key on Shift and the letter), by the same
  // commands; Undo and Redo are the toolbar's (undoButtons, below)
  for (const button of noteKeys.querySelectorAll<HTMLButtonElement>('button')) {
    button.addEventListener('mousedown', (event) => event.preventDefault());
    if (button === chordKey) {
      button.addEventListener('click', () => setChordMode(!chordMode));
      continue;
    }
    if (/^action:\/\/notation\/(undo|redo)$/.test(button.dataset.a ?? '')) continue;
    button.addEventListener('click', () => {
      const code = button.dataset.key ? `${chordMode ? 'chord' : 'note'}-${button.dataset.key}` : button.dataset.a!;
      const command = COMMANDS[code];
      if (command.enabled?.() === false) tell(command.why?.() ?? t('notYet'));
      else command.run();
      // (item L73: on a phone the first note written is the end of the tip, whose line goes to the score)
      if (onPhone.matches && button.closest('.knotes, .kfrets') && inNoteInput() && !tipHidden) hideTip();
    });
  }
  // (the tip's button takes no focus either: the keys typed next still go to the score)
  $('#note-tip-hide').addEventListener('mousedown', (event) => event.preventDefault());
  $('#note-tip-hide').addEventListener('click', hideTip);
}

/** The toolbar as the engine's last answer says (NoteInputBarModel::updateState): its buttons on while the score has
 *  parts (isInputAllowed), marked as the note input's state or the selection; and the tip while in note input. */
function showNoteBar(): void {
  const shown = !!current && app.dataset.area === 'score';
  const bar = shown ? selectionShown?.bar : undefined;
  const allowed = shown && (bar?.allowed ?? true);
  for (const [code, button] of noteButtons) {
    // (the customize button is always on, as in MuseScore: it has no state)
    const has = NOTE_COMMANDS.has(code) || NOTE_MENUS.has(code) || code === 'customize-toolbar';
    button.setAttribute('aria-disabled', String(code === 'customize-toolbar' ? false : !allowed || !has));
    if (button.hasAttribute('aria-pressed')) button.setAttribute('aria-pressed', String(!!bar?.checked.includes(code)));
  }
  const inInput = shown && !!selectionShown?.input;
  noteTip.hidden = tipHidden || !inInput;
  // Item L9i: on a phone the toolbar, with the touch keys, while there is a selection or note input (style.css); the
  // keys' notes, rest, arrows and Delete on as the toolbar's buttons are (Undo and Redo have their own state)
  const writing = inInput || (shown && !!selectionShown && !selectionShown.none);
  // (note input asked for with Draw on is to click the notes in)
  if (inInput && drawing && ink) setDrawing(false);
  showWays();
  if (app.hasAttribute('data-writing') !== writing) {
    app.toggleAttribute('data-writing', writing);
    resetToolbars();
  }
  if ((inInput && !wasInput) || (writing && !durationsSeen)) showDurations();
  wasInput = inInput;
  if (!writing && chordMode) setChordMode(false);
  // Item L9r11: in note input on a tablature the keys are the frets and the strings (the keyboard's contexts,
  // shortcutAllowed), with no chord key: the string moved to and a fret add a note to the chord there
  const onTab = inInput && !!bar?.tab;
  if (noteKeys.hasAttribute('data-tab') !== onTab) {
    noteKeys.toggleAttribute('data-tab', onTab);
    if (onTab && chordMode) setChordMode(false);
    for (const [button, code] of [
      [$<HTMLButtonElement>('#key-up'), onTab ? 'string-above' : 'pitch-up'],
      [$<HTMLButtonElement>('#key-down'), onTab ? 'string-below' : 'pitch-down'],
    ] as const) {
      button.dataset.a = code;
      const { title, shortcut } = action(code);
      button.setAttribute('aria-label', title);
      button.title = shortcut ? `${title} (${shortcut})` : title;
    }
  }
  for (const key of noteKeys.querySelectorAll<HTMLButtonElement>('button:not(.kundo)')) key.setAttribute('aria-disabled', String(!allowed));
  showTextBar();
}

// --- Item L10c2: the text bar. While a text is edited it takes the note input toolbar's place and shows the format of
// the text selected, or of what the cursor types next (the Properties panel's text section, TextSettingsModel): the
// font and the size, which it sets as the panel does (the engine's text-font and text-size), and text-b to text-sup.
// Its buttons leave the focus in the box typed in, so that the typing goes on (and a phone's keyboard stays up).
const textBar = $('#text-bar');
const textFont = $<HTMLInputElement>('#text-font');
const textSize = $<HTMLInputElement>('#text-size');

// Item L58: a space inside a lyric's syllable (Ctrl+Space, or Option+Space on a Mac), said there and by touch
const lyricSpace = $<HTMLButtonElement>('#lyric-space');
{
  const key = t('lyricSpaceKey', APPLE_KEYBOARD ? 'Option' : t('lyricSpaceCtrl'));
  $('#lyric-space-key').textContent = key;
  lyricSpace.title = t('lyricSpaceTitle', key);
  lyricSpace.addEventListener('mousedown', (event) => event.preventDefault());
  lyricSpace.addEventListener('click', () => {
    textEdit.space();
    view.textInput.focus({ preventScroll: true });
  });
}

function showTextBar(): void {
  const text = current && app.dataset.area === 'score' ? selectionShown?.text : undefined;
  app.toggleAttribute('data-texting', !!text);
  textBar.hidden = !text;
  // Item L10c4: Insert special characters opens only while a text is edited; item L10g2: it stays open when the editing
  // ends, as the desktop's (nothing closes its window then), and its cells apply to the selection. Closed with the score.
  if (!text) {
    if (!current || app.dataset.area !== 'score') specialChars?.close();
    return;
  }
  lyricSpace.hidden = !text.lyrics;
  const format = text.format;
  for (const button of textBar.querySelectorAll<HTMLButtonElement>('button[data-a]')) {
    const pressed = TEXT_FORMATS[button.dataset.a!];
    button.setAttribute('aria-pressed', String(pressed ? !!format && pressed(format) : !!specialChars?.open));
  }
  specialChars?.setFamily();
  if (document.activeElement !== textFont) textFont.value = format?.family ?? '';
  if (document.activeElement !== textSize) textSize.value = format?.size ? String(format.size) : '';
}

for (const button of textBar.querySelectorAll<HTMLButtonElement>('button[data-a]')) {
  button.addEventListener('mousedown', (event) => event.preventDefault());
  button.addEventListener('click', () => COMMANDS[button.dataset.a!].run());
}
for (const [input, code] of [
  [textFont, 'text-font'],
  [textSize, 'text-size'],
] as const) {
  // A value typed is kept when the box is left (Enter goes back to the text; Esc too, without it)
  input.addEventListener('change', () => {
    const value = input.value.trim();
    const format = selectionShown?.text?.format;
    if (!value || !format || value === (code === 'text-font' ? format.family : String(format.size))) return;
    if (code === 'text-size' && !(Number(value) >= 1 && Number(value) <= 99)) {
      input.value = format.size ? String(format.size) : '';
      return;
    }
    void noteAction(code, value);
  });
  input.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    if (event.key === 'Escape') showTextBarValue(input);
    if (selectionShown?.text) view.textInput.focus({ preventScroll: true });
    else input.blur();
  });
}
// --- Item L10c4: Insert special characters (show-keys, Shift+F2; PaletteActionsController::toggleSpecialCharactersDialog:
// opened only while a text is edited, closed by the same action, or by its own button), downloaded when first opened.
let specialChars: import('./specialChars').SpecialCharacters | null = null;
function toggleSpecialChars(): void {
  if (specialChars?.open) {
    specialChars.close(true);
    showTextBar();
    return;
  }
  if (!selectionShown?.text) return;
  void first('special characters', async () => {
    if (specialChars) return;
    const { SpecialCharacters } = await import('./specialChars');
    specialChars = new SpecialCharacters({
      engine,
      fontsReady: (list) => fontsReady(list).then(() => {}),
      // (in the text edited; with none, item L10g2, applied to the selection as a palette's cell, PaletteWidget::
      // applyElementAtIndex: "palette-apply" with the keys held)
      insert: (args, modifiers) => {
        if (selectionShown?.text) void noteAction('text-insert', args);
        else if (current) void noteAction('palette-apply', `${args} ${modifiers}`);
      },
      family: () => selectionShown?.text?.format?.family ?? '',
      backToText: () => {
        if (selectionShown?.text) view.textInput.focus({ preventScroll: true });
      },
      drag: cellDragHost,
    });
    specialChars.el.classList.add('score-only');
    app.append(specialChars.el);
  }).then(() => {
    if (!selectionShown?.text) return;
    specialChars!.show();
    showTextBar();
  });
}

// --- Item L10g6: the Master palette (masterpalette, Shift+F9; PaletteActionsController::toggleMasterPalette: opened
// over the score, modal=false, and closed by the same action), and the key and time signatures' editors opened alone
// from a palette's "More" (PaletteElementEditor), downloaded when first opened (masterPalette.ts).
let masterPalette: import('./masterPalette').MasterPalette | null = null;
let sigEditorWindow: import('./masterPalette').EditorWindow | null = null;
const masterHost = (): import('./masterPalette').MasterHost => ({
  engine,
  ready: async () => {
    await ready;
    await giveStatusTexts();
    return true;
  },
  fontsReady: (list) => fontsReady(list).then(() => {}),
  apply: (args) => {
    if (current) void noteAction('palette-apply', args);
  },
  drag: cellDragHost,
});
function toggleMasterPalette(): void {
  if (masterPalette?.open) {
    masterPalette.close();
    return;
  }
  void import('./masterPalette').then(({ MasterPalette }) => {
    if (!masterPalette) {
      masterPalette = new MasterPalette(masterHost());
      masterPalette.el.classList.add('score-only');
      app.append(masterPalette.el);
    }
    void masterPalette.show().then(() => masterPalette?.el.querySelector<HTMLElement>('.mp-tab[aria-selected="true"], .mp-choose')?.focus());
  });
}
function openSigEditor(kind: 'key' | 'time', added: () => Promise<void>): void {
  void import('./masterPalette').then(({ EditorWindow }) => {
    if (!sigEditorWindow) {
      sigEditorWindow = new EditorWindow(masterHost());
      sigEditorWindow.el.classList.add('score-only');
      app.append(sigEditorWindow.el);
    }
    void sigEditorWindow.show(kind, added);
  });
}

/** The box's value as the text has it (Esc: the value typed dropped) */
function showTextBarValue(input: HTMLInputElement): void {
  const format = selectionShown?.text?.format;
  input.value = input === textFont ? (format?.family ?? '') : format?.size ? String(format.size) : '';
}

/** Item L9d: the pitch's actions (the arrows up and down). Their keys are also the navigation's (nav-up and nav-down,
 *  first in shortcuts.xml), which is what they do on the note input toolbar: there they leave the score alone. */
const PITCH_COMMANDS = ['pitch-up', 'pitch-down', 'pitch-up-octave', 'pitch-down-octave'];
/** Item L9f: the tuplets' actions, on in note input or with a note or rest selected (noteOrRestSelected). */
const TUPLET_COMMANDS = ['duplet', 'triplet', 'quadruplet', 'quintuplet', 'sextuplet', 'septuplet', 'octuplet', 'nonuplet', 'tuplet-dialog'];
/** Item L9r: the intervals above (interval1 to interval10) and below (interval-2 to interval-10) */
const INTERVAL_COMMANDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, -2, -3, -4, -5, -6, -7, -8, -9, -10].map((n) => `interval${n}`);
/** Item L9r2: the note input methods (NotationActionController::toggleNoteInputMethod), and the name of each that the
 *  screen reader hears when it starts (nameOfNoteInputMethod, the engine's `announce`) */
const NOTE_METHODS = [
  'note-input-by-note-name',
  'note-input-by-duration',
  'note-input-rhythm',
  'note-input-repitch',
  'note-input-realtime-auto',
  'note-input-realtime-manual',
  'note-input-timewise',
];
const ANNOUNCED: Record<string, Parameters<typeof t>[0]> = {
  'Input by note name mode': 'inputByNoteNameMode',
  'Input by duration mode': 'inputByDurationMode',
  'Re-pitch existing notes mode': 'repitchMode',
  'Rhythm-only input mode': 'rhythmMode',
  'Metronome real-time input mode': 'realtimeAutoMode',
  'Pedal real-time input mode': 'realtimeManualMode',
  'Insert mode (grow measures)': 'timewiseMode',
  'Normal mode': 'normalMode',
};
/** Item L9r3: the other actions on notes; the last three are on with a selection (NotationActionController::hasSelection) */
const NOTE_TOOLS = [
  'chord-tie', 'lv', 'pad-dot2', 'pad-dot3', 'pad-dot4', 'inc-duration-dotted', 'dec-duration-dotted', 'extend-to-next-note',
  'mirror-note', 'full-measure-rest', 'pitch-up-diatonic', 'pitch-down-diatonic', 'pitch-up-diatonic-alterations',
  'pitch-down-diatonic-alterations', 'transpose-up', 'transpose-down', 'voice-assignment-all-in-instrument',
  'voice-assignment-all-in-staff', 'flip-horizontally', 'move-up', 'move-down',
];
/** Item L9r5: the tablature's actions (NotationActionController, "// TAB"): the frets (fret-0 to fret-13, MAX_FRET), the
 *  strings, its durations and its rest */
const TAB_DURATIONS = ['1', '2', '4', '8', '16', '32', '64', '128', '256', '512', '1024'];
const TAB_COMMANDS = [
  ...Array.from({ length: 14 }, (_, n) => `fret-${n}`),
  'string-above',
  'string-below',
  ...TAB_DURATIONS.map((n) => `pad-note-${n}-TAB`),
  'rest-TAB',
];
/** Item L9r5: the actions whose keys are the tablature's too, out of it (CTX_NOTATION_NOT_NOTE_INPUT_STAFF_TAB) */
const NOT_TAB_COMMANDS = ['pitch-up', 'pitch-down', 'rest', 'note-longa', 'note-breve', ...TAB_DURATIONS.map((n) => `pad-note-${n}`)];
/** Item L10b: Add > Measures and Frames, Tools > Measures, Remove selected range, Remove empty trailing measures and Add >
 *  Image (registered with isNotationPage: on with a score that has parts; the engine shows the error of each, such as
 *  "No measure selected") */
const MEASURE_COMMANDS = [
  'insert-measure',
  'insert-measures',
  'insert-measures-after-selection',
  'insert-measures-at-start-of-score',
  'append-measure',
  'append-measures',
  ...['hbox', 'vbox', 'textframe', 'fretframe'].flatMap((box) => [`insert-${box}`, `append-${box}`]),
  'split-measure',
  'join-measures',
  'time-delete',
  'del-empty-measures',
  'add-image',
];
/** Item L10c: Add > Text's that the app has (NotationActionController::addText) */
const TEXT_COMMANDS = [
  'title-text',
  'subtitle-text',
  'composer-text',
  'poet-text',
  'part-text',
  'frame-text',
  'system-text',
  'staff-text',
  'expression-text',
  'rehearsalmark-text',
  'tempo',
  // Item L10f
  'chord-text',
  'roman-numeral-text',
  'nashville-number-text',
  'figured-bass',
  'fingering-text',
  'sticking-text',
  // Item L10c3: it asks for its instrument (the engine's dialog "selectinstrument", as the palette's cell)
  'instrument-change-text',
  // Item L10e: Add > Text > Lyrics (Ctrl+L)
  'lyrics',
];
/** Item L10f: the keys that move between the chord symbols (the beats' only there) and the figured bass as they are typed */
const BEAT_MOVES = ['next-beat-TEXT', 'prev-beat-TEXT'];
/** Item L10c3: the ones a fingering and a sticking move by, to the next or previous note's or rest's (navigateToNearText) */
const NEAR_MOVES = ['next-word', 'next-text-element', 'prev-text-element'];
/** Item L10e: the keys of the lyric edited (isEditingLyrics): -, Shift+-, Return, Down and Up */
const LYRICS_KEYS = ['next-syllable', 'add-melisma', 'add-lyric-verse', 'next-lyric-verse', 'prev-lyric-verse'];
const TEXT_MOVES = [
  ...NEAR_MOVES,
  ...['longa', 'breve', '1', '2', '4', '8', '16', '32', '64'].map((n) => `advance-${n}`),
];
/** Item L10c2: the formatting of the text edited (registerAction("text-b", &Interaction::toggleBold, &Controller::isEditingText)
 *  and the others), and what each shows pressed: the format's style bit, or its vertical alignment */
const TEXT_FORMATS: Record<string, (format: { style: number; valign: number }) => boolean> = {
  'text-b': ({ style }) => style > 0 && (style & 1) !== 0,
  'text-i': ({ style }) => style > 0 && (style & 2) !== 0,
  'text-u': ({ style }) => style > 0 && (style & 4) !== 0,
  'text-s': ({ style }) => style > 0 && (style & 8) !== 0,
  'text-sub': ({ valign }) => valign === 2,
  'text-sup': ({ valign }) => valign === 1,
};
/** Item L10d: Add > Lines' hairpins (on a note or rest selected, noteOrRestSelected) and other lines */
const HAIRPIN_COMMANDS = ['add-hairpin', 'add-hairpin-reverse'];
const LINE_COMMANDS = [...HAIRPIN_COMMANDS, 'add-8va', 'add-8vb', 'add-noteline'];
/** Item L10k: the breaks, the system locks and Format's layout (the engine's leveedit.cpp, SYSTEM_BREAK) */
const LAYOUT_COMMANDS = [
  'system-break',
  'page-break',
  'section-break',
  'apply-system-lock',
  'toggle-score-lock',
  'stretch+',
  'stretch-',
  'reset-stretch',
  'reset-text-style-overrides',
  'reset-beammode',
  'reset',
  'reset-to-default-layout',
  'measures-per-system',
];
/** Item L10l: Tools (the engine's leveedit.cpp, TRANSPOSE): Transpose opens its dialog; Explode, Implode, the voices
 *  swapped, the slashes, the spellings, Regroup rhythms and Resequence rehearsal marks are run by their code (the menus, window.leveCommand) */
const TOOL_COMMANDS = [
  'transpose',
  'explode',
  'implode',
  ...['12', '13', '14', '23', '24', '34'].map((pair) => `voice-x${pair}`),
  'slash-fill',
  'slash-rhythm',
  'pitch-spell',
  'pitch-spell-sharps',
  'pitch-spell-flats',
  'reset-groupings',
  'resequence-rehearsal-marks',
];
/** Item L10m: View > Show (the engine's leveedit.cpp, SHOW_INVISIBLE), each with its bit of PartsState's `show` */
const SHOW_COMMANDS: [string, number][] = [
  ['show-invisible', 1],
  ['show-unprintable', 2],
  ['show-frames', 4],
  ['show-pageborders', 8],
  ['show-soundflags', 16],
  ['show-irregular', 32],
];
/** The note input's actions the app has (leve_action, item L9a), by their codes. */
const NOTE_COMMANDS = new Set([
  'note-input',
  'note-input-by-note-name',
  ...['1024', '512', '256', '128', '64', '32', '16', '8', '4', '2', '1'].map((n) => `pad-note-${n}`),
  'note-breve',
  'note-longa',
  'pad-dot',
  ...'abcdefg'.split('').map((letter) => `note-${letter}`),
  'action://notation/delete',
  // Item L9d: the rests, the accidentals, the pitch, the notes added to the chord and the voices
  'rest',
  'pad-rest',
  'flat2',
  'flat',
  'nat',
  'sharp',
  'sharp2',
  ...PITCH_COMMANDS,
  ...'abcdefg'.split('').map((letter) => `chord-${letter}`),
  ...['1', '2', '3', '4'].map((n) => `voice-${n}`),
  // Item L9e: the tie (T), the slur (S; Add > Lines > Slur) and the duration doubled and halved (W and Q)
  'tie',
  'add-slur',
  'double-duration',
  'half-duration',
  // Item L9f: the tuplets (Ctrl+2 to Ctrl+9, the toolbar's tuplet menu and Add > Tuplets)
  ...TUPLET_COMMANDS,
  // Item L9r: the intervals (Alt+number and Add > Intervals), the toolbar's four articulations (Shift+O, V, N and S),
  // flip (X), the enharmonic spellings (J and Ctrl+J) and repeat (R)
  ...INTERVAL_COMMANDS,
  'add-marcato',
  'add-sforzato',
  'add-tenuto',
  'add-staccato',
  'flip',
  'enh-both',
  'enh-current',
  'repeat-sel',
  // Item L9r2: the other methods (by duration, M; re-pitch, Ctrl+Shift+I; rhythm, real-time and insert, whose buttons
  // the toolbar hides until "Customize toolbar" shows them, item L9r7), Insert/overwrite (Ctrl+I), the real-time
  // advance (Enter on the number pad) and the notes inserted (Ctrl+Shift and the letter)
  ...NOTE_METHODS,
  'toggle-insert-mode',
  'realtime-advance',
  ...'abcdefg'.split('').map((letter) => `insert-${letter}`),
  // Item L9r3: the other actions on notes: the tied note added to the chord (Alt++), laissez vibrer, the double to
  // quadruple dots, the duration dotted (Shift+W and Shift+Q), extend to the next note (Alt+W), flip horizontally (Alt+X),
  // mirror the notehead (Shift+X), the full-measure rest (Ctrl+Shift+Del), the diatonic pitch (Alt+Shift+Up and Down), with
  // the alterations kept, the semitones, the staff above and below (Ctrl+Shift+Up and Down) and the voice assignment
  // (Ctrl+Alt+0 and Ctrl+Alt+-); the ones without a key are run by their code (window.leveCommand)
  ...NOTE_TOOLS,
  // Item L9r5: the tablature's
  ...TAB_COMMANDS,
  // Item L10b: the measures, the frames and the image
  ...MEASURE_COMMANDS,
  // Item L10c: Add > Text and the editing of the element selected
  ...TEXT_COMMANDS,
  'add-dynamic',
  'edit-element',
  'edit-text',
  // Item L10d: Add > Lines (Shift+, and Shift+.)
  ...LINE_COMMANDS,
  // Item L10f: the chord symbols' diagrams and notes
  'add-fretboard-diagram',
  'realize-chord-symbols',
  // Item L10g3: the actions of the palettes' cells (the ornaments, the bowings, the grace notes, /, the beams, the
  // brackets, Shift+9, the two clefs, the accidentals after and the guitar bends, Alt+B and Ctrl+Alt+B); the ones
  // without a key are run by their code (window.leveCommand)
  ...CELL_ACTIONS,
  // Item L10h: the visibility (V), the automatic placement and the snapping of the hairpins and gradual tempo changes;
  // all but V are run by their code (window.leveCommand)
  'toggle-visible',
  'set-visible',
  'unset-visible',
  'toggle-autoplace',
  'autoplace-enabled',
  'toggle-snap-to-previous',
  'toggle-snap-to-next',
  // Item L10h4: the Measures section's (Alt+Up, Alt+Down, Alt+L and Alt+S)
  'move-measure-to-prev-system',
  'move-measure-to-next-system',
  'toggle-system-lock',
  'make-into-system',
  // Item L10k: the breaks (Return and Ctrl+Return) and the system locks (Alt+Return and Ctrl+Alt+L), and Format's
  // layout: Stretch (} and {), the four resets (Ctrl+R) and Measures per system, which opens its dialog
  ...LAYOUT_COMMANDS,
  // Item L10l: Tools
  ...TOOL_COMMANDS,
]);
/** The actions that paste MuseScore's clipboard (item L9g; item L9r4: with a scale, and the swap). */
const PASTES = ['action://notation/paste', 'notation-paste-half', 'notation-paste-double', 'notation-paste-special', 'notation-swap'];
/** Whether an action made the engine download its part "edit" (then Escape is its action too). */
let actionsUsed = false;

/** Item L10g7: the instrument of an instrument change (NotationInteraction::selectInstrument: SelectInstrumentsScenario::
 *  selectInstrument, the Instruments dialog choosing one, none replaced): its template's id, or null when cancelled. */
async function chooseInstrument(): Promise<string | null> {
  const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  try {
    // The names in the app's language (item L5l11), as the Layout panel's dialog has them
    await giveInstrumentTexts(engine);
    const catalog = await engine.request('instruments', {});
    const { showInstrumentsDialog } = await import('./instrumentsDialog');
    const choice = await showInstrumentsDialog(catalog, opener, { instrument: '', name: '' });
    return typeof choice === 'string' ? choice : null;
  } catch {
    return null;
  }
}

/** Item L10i6: End (NotationViewInputController::endOfScore): the view at the last measure, from the engine. */
async function toEndOfScore(): Promise<void> {
  const score = current;
  if (!score) return;
  await currentInEngine();
  if (score !== current || inEngineScore() !== score) return;
  const reply = (await engine.request('selectAction', { code: 'page-end' }).catch(() => null)) as SelectionReply | null;
  const end = reply?.selection.end;
  if (end && score === current) {
    dismissElementPopups();
    view.toEnd(...end);
  }
}

/** Item L10i6: "notation-popup-menu" (AbstractNotationPaintView::toggleElementPopup) for the element selected: the
 *  dynamics popup, hidden or shown again; item L10i8: or the popup of the harp pedal diagram or the capo. */
function toggleElementPopup(): void {
  const popup = selectionShown?.popup;
  if (popup) {
    if (elementPopup) elementPopup.toggle(popup, elementPlace());
    return;
  }
  if (!selectionShown?.dynamic || !dynamicPopup) return;
  dynamicPopup.toggle(dynamicPlace());
}

/** Item L10i6: Customize kit from the context menu of a measure on a drumset's staff. Item L10i9: the engine takes the
 *  instrument of the staff the right click hit (initDrumsetAndKey's hit context), also in a range on more staves, where
 *  the note input's is the range's first staff. */
async function openKitFromMenu(): Promise<void> {
  const { openCustomizeKit } = await import('./customizeKit');
  await openCustomizeKit(
    {
      engine,
      ready: drumsReady,
      change: async (args) => {
        await noteAction('percussion-drumset', args);
        await percussion?.refresh();
      },
      fontsReady: (list) => fontsReady(list).then(() => {}),
    },
    desk,
  );
}

/** Item L10i6: Select instrument on the instrument change hit or selected (InstrumentsActionsController::changeInstrument):
 *  the Instruments dialog choosing one, in the family of the change's instrument, and the change gets it
 *  (MasterNotationParts::replaceInstrument at its tick). */
async function changeInstrument(): Promise<void> {
  const score = current;
  const change = (await contextRequest(false))?.change;
  if (!change || score !== current) return;
  try {
    await giveInstrumentTexts(engine);
    const catalog = await engine.request('instruments', {});
    const { showInstrumentsDialog } = await import('./instrumentsDialog');
    const choice = await showInstrumentsDialog(catalog, desk, { instrument: change[2], name: '' });
    if (typeof choice !== 'string' || score !== current) return;
    await layoutAction(['instrumentChange', change[0], choice, change[1]]);
  } catch (error) {
    console.error('select instrument:', error);
  }
}

/** Item L10h5: the actions that open a properties dialog (propertyDialogs.ts). */
const PROPERTY_DIALOG_CODES = ['staff-properties', 'measure-properties', 'staff-text-properties', 'system-text-properties', 'time-signature-properties'];
async function showPropertyDialog(code: string): Promise<void> {
  const score = current;
  try {
    // (the instrument's name in the app's language, as the Instruments dialog's)
    if (code === 'staff-properties') await giveInstrumentTexts(engine);
    const { openPropertyDialog } = await import('./propertyDialogs');
    if (score !== current) return;
    await openPropertyDialog(
      {
        engine,
        fontsReady,
        apply: async (applied, args) => score === current && (await noteAction(applied, args)) !== null,
        chooseInstrument,
        master: masterHost,
      },
      code,
    );
  } catch (error) {
    console.error('properties dialog:', error);
  }
}

/** Item L10i: the page (and text style) of the Style dialog the context menu's "Style…" opens it at (makeEditStyle's
 *  args), until the engine answers its "edit-style". */
let styleDialogAt: ContextMenuState['style'] = [];
/** Item L10j: Format > Style (styleDialog.ts); item L10j3: at a text style; item L10i: at a page. */
async function showStyleDialog(textStyle?: string, page?: string): Promise<void> {
  const score = current;
  try {
    const { openStyleDialog } = await import('./styleDialog');
    if (score !== current) return;
    await openStyleDialog({ engine, apply: async (applied, args) => score === current && (await noteAction(applied, args)) !== null }, page ?? (textStyle ? 'text-styles' : undefined), textStyle);
  } catch (error) {
    console.error('style dialog:', error);
  }
}

/** Item L10k: Format > Page settings and Measures per system (layoutDialogs.ts) */
async function showLayoutDialog(dialog: 'page-settings' | 'measures-per-system'): Promise<void> {
  const score = current;
  try {
    const { openPageSettings, openMeasuresPerSystem } = await import('./layoutDialogs');
    if (score !== current) return;
    const apply = async (applied: string, args: string) => score === current && (await noteAction(applied, args)) !== null;
    if (dialog === 'page-settings') await openPageSettings({ engine, apply });
    else await openMeasuresPerSystem((args) => void apply('measures-per-system', args));
  } catch (error) {
    console.error('layout dialog:', error);
  }
}

/** Item L10o: File > Project properties (projectProperties.ts): the score's tags from the engine, and OK's, when they
 *  changed, given back by the action (one undo). The file's path is its name: the browser gives no other. */
async function showProjectProperties(): Promise<void> {
  const score = current;
  try {
    const [{ openProjectProperties }, data] = await Promise.all([
      import('./projectProperties'),
      engine.request('propertyDialog', { request: 'project-properties' }),
    ]);
    if (!score || score !== current || !data) return;
    const filePath = score.bytes.byteLength === 0 ? '' : score.name;
    openProjectProperties(data as import('./projectProperties').ProjectData, filePath, (args) => {
      if (score !== current) return;
      void noteAction('project-properties', args).then((result) => {
        if (result?.done) void refreshWorkTitle(score);
      });
    });
  } catch (error) {
    console.error('project properties:', error);
  }
}

/** Item L10o: the score's work title (the print job's name and the PDF's title) as the engine has it now, after Project
 *  properties, or an undo or redo of it. */
async function refreshWorkTitle(score: OpenScore): Promise<void> {
  if (score !== current || inEngineScore() !== score) return;
  const title = await engine.request('workTitle', {}).catch(() => null);
  if (title !== null && score === current) score.workTitle = title;
}

/** Item L10j: Format > Load style and Save style (styleFiles.ts). */
async function loadStyle(): Promise<void> {
  const score = current;
  const { pickStyle } = await import('./styleFiles');
  const style = await pickStyle();
  if (style !== null && score && score === current) await noteAction('load-style', style || ' ');
}
async function saveStyle(): Promise<void> {
  const score = current;
  if (!score) return;
  const { saveStyle: save } = await import('./styleFiles');
  await save(score.title, () =>
    score === current
      ? currentInEngine()
          .then(() => engine.request('propertyDialog', { request: 'save-style' }))
          .then((style) => style as string | null)
      : Promise.resolve(null),
  );
}

/** An action of the note input, by its MuseScore code (leve_action), in turn with the selection's requests: the pages
 *  it changed drawn again (item L9b), then its selection, the toolbar, what the screen reader hears and its errors.
 *  Item L5r2: with `midi` (the MIDI keys' actions, midiInput.ts), what it heard and clicked is left to the caller, which
 *  gets the result; null when it was not done (no score). */
function noteAction(code: string, args?: string, pasted?: string, midi = false): Promise<MidiActionResult | null> {
  // docs/CANETA.md: with Draw on, the toolbar's buttons act on the note touched or on the loop's; with none selected they
  // would start the note input, which is for clicking the notes in, and Draw would end
  if (drawing && ink && !midi && ON_NOTES.test(code)) {
    return ink.idle().then(async () => {
      await selectionQueue;
      if (!drawing || !ink || (selectionShown && !selectionShown.none)) return noteActionNow(code, args, pasted, midi);
      ink.needsNote();
      return null;
    });
  }
  return noteActionNow(code, args, pasted, midi);
}
const ON_NOTES = /^(pad-(note|dot|rest).*|note-(breve|longa)|rest|flat2?|nat|sharp2?|tie|lv|add-(slur|marcato|sforzato|tenuto|staccato)|(double|half)-duration|flip|voice-\d|(du|tri|quadru|quintu|sextu|septu|octu|nonu)plet|(tuplet-dialog|custom-tuplet))$/;
function noteActionNow(code: string, args?: string, pasted?: string, midi = false): Promise<MidiActionResult | null> {
  const score = current;
  actionsUsed = true;
  const run = selectionQueue.then(async (): Promise<MidiActionResult | null> => {
    if (!score || score !== current) return null;
    await giveStatusTexts();
    await currentInEngine();
    if (score !== current) return null;
    // Item L9r4: a paste takes the system's clipboard where it can be read (a copy in another window), and a copy, a cut
    // and a swap put theirs on it (clipboard.ts). Item L9r9: `pasted` is what the browser's paste event gave (an image)
    // Item L10c: into the text edited, a text's copy or another program's text (pasteIntoTextEdit)
    const clipboard = PASTES.includes(code)
      ? (pasted ?? (code === PASTE && view.textShown ? await readTextClipboard() : await readSystemClipboard()))
      : undefined;
    const result = await engine.request('action', { code, args, view: view.noteInputView(), errors: errorsState(), clipboard });
    if (result.copied !== undefined) void putOnSystemClipboard(result.copied, result.copiedText);
    if (score !== current) return null;
    if (result.edit) notationEdited(score, result.edit.op, result.edit.shown);
    // Item L9r11: Edit strings changed the score outside the undo stack: not saved, as the mixer's changes mark it (the
    // desktop leaves its "not saved" as it was, decision 2 of L9r11)
    if (result.outsideStack) {
      score.changedOutsideStack = true;
      score.rev = (score.rev ?? 0) + 1;
      if (!score.needSave) {
        score.needSave = true;
        renderTabs();
      }
    }
    // Item L9h: a duration chosen and a note added by its name hide the shadow note until the mouse moves again
    // (NotationNoteInput::padNote and addNote: hideShadowNote)
    if (SHADOW_HIDERS.test(code)) hideShadow();
    applySelection(result.selection);
    // Item L9r8: the pitch chosen in the note input by duration heard, and the real-time advance's metronome click
    if (result.playInput && !midi) hearInputNotes();
    if (result.metronome !== undefined && !midi) realtimeClick(result.metronome);
    // What the desktop says to the screen reader (NotationNoteInput: the method's name, "Normal mode")
    const announced = result.announce && ANNOUNCED[result.announce];
    if (announced) tell(t(announced));
    showErrors(result.errors);
    showActionError(result.error);
    // Item L9f2: the windows an edit shows (Score::addTuplet: a ratio that gives no note value), as the ones at opening
    if (result.warnings.length) {
      const { ask } = await import('./dialog');
      for (const { title, text } of result.warnings) await ask(engineText(title), engineText(text), [{ label: t('ok'), value: 'ok', primary: true }]);
    }
    // Item L9f2: Quiálteras > Outro...: the dialog, which does "custom-tuplet" with its choice
    const tuplet = parseTupletDialog(result.dialog);
    if (tuplet) await openTupletDialog(tuplet, (chosen) => void noteAction('custom-tuplet', chosen));
    // Item L10b: Add > Measures' "Insert … selection…" ask how many (musescore://notation/selectmeasurescount), titled as
    // the item without its ellipsis, and Add > Image the file to add
    if (result.dialog === 'selectmeasurescount') {
      const { openMeasuresCountDialog } = await import('./measuresDialog');
      const title = plain(await menuEntryTitle(code)).replace(/\s*(…|\.\.\.)$/, '');
      await openMeasuresCountDialog(title, (count) => void noteAction(code, String(count)));
    } else if (result.dialog && PROPERTY_DIALOG_CODES.includes(result.dialog)) {
      // Item L10h5: the properties dialogs, which do the action again with their fields
      void showPropertyDialog(result.dialog);
    } else if (result.dialog === 'realize-chord-symbols') {
      // Item L10f
      const { openRealizeDialog } = await import('./realizeDialog');
      void openRealizeDialog({ engine, realize: (chosen) => void (score === current && noteAction(code, chosen)) });
    } else if (result.dialog === 'edit-style') {
      // Item L10j; item L10i: at the page the context menu asked for
      const [page, textStyle] = styleDialogAt;
      styleDialogAt = [];
      void showStyleDialog(textStyle, page);
    } else if (result.dialog === 'page-settings' || result.dialog === 'measures-per-system') {
      // Item L10k: Format > Page settings and Measures per system
      void showLayoutDialog(result.dialog);
    } else if (result.dialog === 'project-properties') {
      // Item L10o: File > Project properties, which does the action again with the tags
      void showProjectProperties();
    } else if (result.dialog?.startsWith('transpose ')) {
      // Item L10l: Tools > Transpose, which does "transpose" again with its choices
      const { openTransposeDialog, parseTransposeDialog } = await import('./transposeDialog');
      const start = parseTransposeDialog(result.dialog);
      if (start && score === current) openTransposeDialog(start, (chosen) => void (score === current && noteAction('transpose', chosen)));
    } else if (result.dialog === 'selectinstrument') {
      // Item L10g7: an instrument change applied or dropped asks for its instrument (NotationInteraction::
      // selectInstrument: the Instruments dialog choosing one), then is done again with the template's id
      void chooseInstrument().then((id) => {
        if (id) void noteAction(code, `${args ?? ''} ${id}`);
      });
    } else if (result.dialog === 'addimage') {
      void import('./measuresDialog')
        .then(({ pickImage }) => pickImage())
        .then((picked) => {
          if (picked) void noteAction('add-image', picked);
        });
    }
    // Item L10e: Edit > Paste into a lyric: what is left of the text, for the next paste (a Ctrl+V's is written in its
    // gesture, by the paste event)
    if (result.systemText !== undefined && code === PASTE && pasted === undefined) putTextLater(Promise.resolve(result.systemText));
    return { done: result.done, playInput: result.playInput, metronome: result.metronome, midiKeys: result.midiKeys, systemText: result.systemText, pluginIds: result.pluginIds };
  });
  selectionQueue = run.catch(() => {});
  return run.catch((error: unknown) => {
    console.error('action:', error);
    return null;
  });
}
buildNoteBar();
setupNoteKeys();
placeWays();

// --- Switched-off controls: they show where each thing goes, and say it is not there yet

for (const el of $$<HTMLElement>('[data-unavailable]')) {
  el.setAttribute('aria-disabled', 'true');
  el.setAttribute('aria-description', t('notYet'));
  const name = el.getAttribute('aria-label') || el.textContent?.trim() || el.title;
  el.title = el.title ? `${el.title}: ${t('notYet')}` : t('notYet');
  el.addEventListener('click', (event) => {
    event.preventDefault();
    tell(t('notYetOf', name));
  });
}

// Item L10a: the tabs' "+" and the home's New score: File > New
for (const button of $$<HTMLButtonElement>('[data-a="file-new"], [data-new-score]')) {
  button.addEventListener('click', () => COMMANDS['file-new'].run());
}

// The Export buttons of the toolbar (and of the band, on a phone), and the toolbar's Print.
for (const button of $$<HTMLButtonElement>('[data-a="file-export"], [data-a="print"], #parts-open')) {
  button.addEventListener('click', () => {
    const command = COMMANDS[button.dataset.a ?? 'parts'];
    if (command.enabled?.() === false) tell(command.why?.() ?? t('notYet'));
    else command.run();
  });
}

// The toolbar's Undo and Redo (UndoRedoToolbarModel): the title names the change, and they are off with nothing to
// undo or redo (aria-disabled, so the arrows still reach them in the toolbar).
const undoButtons = $$<HTMLButtonElement>('[data-a="action://notation/undo"], [data-a="action://notation/redo"]');
for (const button of undoButtons) {
  button.addEventListener('click', () => {
    const command = COMMANDS[button.dataset.a!];
    if (command.enabled?.() === false) tell(command.why?.() ?? t('notYet'));
    else command.run();
  });
}
function showUndo(): void {
  for (const button of undoButtons) {
    const code = button.dataset.a!;
    const command = COMMANDS[code];
    const title = command.label!();
    const off = command.enabled?.() === false;
    const { shortcut } = action(code);
    button.setAttribute('aria-label', title);
    button.title = shortcut ? `${title} (${shortcut})` : title;
    button.setAttribute('aria-disabled', String(off));
  }
  // (item L10i3: and the History panel follows the undo stack)
  if (panel === 'history') void historyPanel?.refresh();
  // (item L10i4: and the Selection filter panel its chords, which a change of the score may change)
  if (panel === 'selection') void selectionFilterPanel?.refresh();
}

// Toolbars are one tab stop each; the arrows move inside (ARIA toolbar). Which buttons show changes with the
// width and the area, so the tab stop is set again then.
const toolbarResets: (() => void)[] = [];
function setupToolbar(bar: HTMLElement): void {
  // (the buttons of a toolbar can change: the note input toolbar's, item L9r7)
  const buttons = () => [...bar.querySelectorAll<HTMLButtonElement>('button')];
  const visible = () => buttons().filter((b) => b.offsetParent !== null);
  for (const b of buttons()) b.tabIndex = -1;
  toolbarResets.push(() => {
    const shown = visible();
    if (shown.some((b) => b.tabIndex === 0)) return;
    for (const b of buttons()) b.tabIndex = b === shown[0] ? 0 : -1;
  });
  bar.addEventListener('keydown', (event) => {
    const list = visible();
    const i = list.indexOf(document.activeElement as HTMLButtonElement);
    let j: number;
    if (event.key === 'ArrowRight') j = (i + 1) % list.length;
    else if (event.key === 'ArrowLeft') j = (i - 1 + list.length) % list.length;
    else if (event.key === 'Home') j = 0;
    else if (event.key === 'End') j = list.length - 1;
    else return;
    event.preventDefault();
    for (const b of buttons()) b.tabIndex = -1;
    list[j].tabIndex = 0;
    list[j].focus();
  });
}
$$('[role="toolbar"]').forEach(setupToolbar);
const resetToolbars = () => requestAnimationFrame(() => toolbarResets.forEach((reset) => reset()));
for (const query of ['(max-width: 600px)', '(max-height: 500px)']) matchMedia(query).addEventListener('change', resetToolbars);

// --- Commands: what menus and shortcuts can run today

interface Command {
  run: () => void;
  enabled?: () => boolean;
  /** Why it is off, when it is. */
  why?: () => string;
  checked?: () => boolean;
  /** The title, when it changes (Undo and Redo name the change). */
  label?: () => string;
  /** A notation shortcut (item L5j2): its key works with the score in focus (UiCtxProjectFocused), not in a panel. */
  notation?: true;
  /** Item L9r5: the shortcut's context (UiContextResolver::isShortcutContextAllowed): 'tab' only in note input on a
   *  tablature (CTX_NOTATION_NOTE_INPUT_STAFF_TAB), 'notTab' not there (CTX_NOTATION_NOT_NOTE_INPUT_STAFF_TAB); a key's
   *  'tab' actions come before its 'notTab' ones, and those before the others (NotationShortcutContextPriority). */
  ctx?: 'tab' | 'notTab' | 'text';
}
const needsScore = { enabled: () => !!current && app.dataset.area === 'score', why: () => t('noScoreOpen') };
/** Edit > Undo and Redo: on while the score shown has a change to undo or redo (NotationActionController). */
const undoCommand = (redo: boolean): Command => ({
  enabled: () => needsScore.enabled() && !!(redo ? current?.parts.redo : current?.parts.undo || ink?.pending),
  why: () => (needsScore.enabled() ? t(redo ? 'nothingToRedo' : 'nothingToUndo') : t('noScoreOpen')),
  run: () => undoRedo(redo),
  label: () => undoTitle(redo, needsScore.enabled() ? (redo ? current?.parts.redo : current?.parts.undo) : null),
});
/** A selection action (item L5j2: NotationActionController), by its code. */
const selectCommand = (code: string): Command => ({ ...needsScore, run: () => selectAction(code), notation: true });
/** The ones enabled only with a selection (NotationActionController::hasSelection; in no menu). */
const withSelection = (code: string): Command => ({
  ...selectCommand(code),
  enabled: () => needsScore.enabled() && !!selectionShown && !selectionShown.none,
});
const panelCommand = (name: string): Command => ({ ...needsScore, run: () => togglePanel(name, true), checked: () => panel === name });
const barCommand = (flag: string): Command => ({ ...needsScore, run: () => app.classList.toggle(flag), checked: () => !app.classList.contains(flag) });
/** The note input's actions (item L9c, leve_action): on with a score shown that has parts (NoteInputBarModel::
 *  isInputAllowed; the engine's conditions past that, leve::actionEnabled, it checks itself). */
const noteCommand = (code: string): Command => ({
  enabled: () => needsScore.enabled() && selectionShown?.bar?.allowed !== false,
  why: () => (needsScore.enabled() ? t('noteInputNoParts') : t('noScoreOpen')),
  run: () => void noteAction(code),
  notation: true,
});
/** Item L10e: the text an action puts on the system's clipboard alone (Copy lyrics to clipboard, a lyric's paste) */
const systemTextOf = (run: Promise<MidiActionResult | null>): Promise<string | undefined> => run.then((result) => result?.systemText);
/** Item L10f: whether the text edited moves to the next one by `code` */
const textMoves = (code: string): boolean =>
  !!selectionShown?.text?.harmony ||
  (!!selectionShown?.text?.figuredBass && !BEAT_MOVES.includes(code)) ||
  ((!!selectionShown?.text?.near || !!selectionShown?.text?.lyrics) && NEAR_MOVES.includes(code));
const COMMANDS: Record<string, Command> = {
  // Item L10s: View > Playback setup, and the workspaces' actions (Workspaces, the status bar's button)
  'playback-setup': { ...needsScore, run: () => openPlaybackSetupDialog() },
  'configure-workspaces': { run: () => void openWorkspacesDialog() },
  'create-workspace': { run: () => void createWorkspace() },
  // Item L9r19: Edit grid, which the Inspector's "Configure grid" opens (item L10h)
  'edit-grid-size': {
    run: () =>
      void import('./gridDialog').then(({ openGridDialog }) =>
        openGridDialog({ horizontal: appPrefs.gridHorizontal, vertical: appPrefs.gridVertical }, (size) => {
          appPrefs = { ...appPrefs, gridHorizontal: size.horizontal, gridVertical: size.vertical };
          saveAppPrefs(appPrefs);
          sendGrid();
        }),
      ),
  },
  // Item L10j: Format > Style, Load style and Save style
  'edit-style': { ...needsScore, run: () => void noteAction('edit-style') },
  // Item L78 (the second one, the search's "Use now": on, also when it is on already)
  'number-by-movement': { enabled: wholeShown, why: () => t(needsScore.enabled() ? 'movementsWhole' : 'noScoreOpen'), run: () => void numberByMovement(), checked: () => false },
  'number-by-movement-on': { enabled: wholeShown, why: () => t(needsScore.enabled() ? 'movementsWhole' : 'noScoreOpen'), run: () => void numberByMovement(true) },
  // docs/CANETA.md: Click | Draw
  // (the search's "Use now": on, also when it is on already)
  'draw-on': { ...needsScore, run: () => setDrawing(true) },
  'draw-mode': { ...needsScore, run: () => setDrawing(!drawing), checked: () => drawing },
  'load-style': { ...needsScore, run: () => void loadStyle() },
  'save-style': { ...needsScore, run: () => void saveStyle() },
  // Item L10k: Format > Page settings (the engine answers with its dialog)
  'page-settings': { ...needsScore, run: () => void noteAction('page-settings') },
  // Item L10a: File > New, the tabs' "+" and the home's New score
  'file-new': { run: () => void newScore() },
  'file-open': { run: () => void pickFile() },
  'file-close': { run: () => void closeScore(), enabled: () => !!current, why: () => t('noScoreOpen') },
  'file-save': { ...needsScore, run: () => void save('save') },
  // Item L84c: only while a service has its ids; without them the File menu's entry stays as it was, not yet built
  ...(withCloud
    ? {
        'file-save-to-cloud': {
          ...needsScore,
          run: () => void loadCloud().then((it) => it.choose()).then((service) => service && saveInCloud(service), () => {}),
        },
        'file-open-from-cloud': { run: () => void loadCloud().then((it) => it.openFrom(), () => {}) },
      }
    : {}),
  'file-save-as': { ...needsScore, run: () => void saveAs() },
  'file-save-a-copy': { ...needsScore, run: () => void save('copy') },
  // Item L10o: Save selection, Project properties (the engine answers with its dialog) and Quit
  'file-save-selection': { ...needsScore, run: () => void save('selection') },
  'project-properties': { ...needsScore, run: () => void noteAction('project-properties') },
  quit: { run: () => void quit() },
  'manage-plugins': { run: managePlugins },
  'file-export': { ...needsScore, run: () => void exportScore() },
  // Item L23c: File > Convert file… (on with no score open, as on the desktop)
  'file-convert-to-score': { run: () => openConvert() },
  parts: {
    ...needsScore,
    run: () => {
      const focused = document.activeElement as HTMLElement | null;
      void openPartsDialog(focused && focused !== document.body && !focused.closest('.pop') ? focused : desk);
    },
  },
  print: { ...needsScore, run: () => void printScore() },
  // Edit > Preferences (item L4e): the dialog's page list, with Import
  'preference-dialog': {
    run: () => {
      const focused = document.activeElement as HTMLElement | null;
      const opener = focused && focused !== document.body && !focused.closest('.pop') ? focused : null;
      void import('./preferencesDialog').then(({ showPreferences }) => showPreferences(opener, preferencesHost));
    },
  },
  'action://notation/undo': undoCommand(false),
  'action://notation/redo': undoCommand(true),
  'clear-recent': {
    run: () => void clearRecent().then(renderRecent),
    enabled: () => recents.length > 0,
  },
  fullscreen: {
    run: toggleFullScreen,
    enabled: () => document.fullscreenEnabled,
    checked: () => !!document.fullscreenElement,
  },
  'toggle-palettes': panelCommand('palettes'),
  // Item L10g2: the palettes' search (PaletteRootModel's paletteSearchRequested: the panel shown, the field focused) and
  // the cell chosen applied (PaletteTree.applyCurrentElement)
  'palette-search': { ...needsScore, run: () => void openPalettes().then((shown) => shown?.startSearch()) },
  'apply-current-palette-element': { ...needsScore, run: () => palettes?.applyCurrent() },
  // Item L10g6: the Master palette (UiCtxProjectOpened, checkable: open or not)
  masterpalette: { ...needsScore, run: toggleMasterPalette, checked: () => !!masterPalette?.open },
  'toggle-instruments': panelCommand('layout'),
  inspector: panelCommand('properties'),
  'toggle-selection-filter': panelCommand('selection'),
  'toggle-mixer': panelCommand('mixer'),
  'toggle-piano-keyboard': { ...needsScore, run: () => setPianoOpen(!pianoOpen), checked: () => pianoOpen },
  // Item L10n: View > Navigator (UiCtxProjectOpened, checkable: the setting)
  'toggle-navigator': { ...needsScore, run: () => setNavigatorOpen(!appPrefs.navigatorVisible), checked: () => appPrefs.navigatorVisible },
  // Item L10n2: View > Timeline (F12), a band under the score
  'toggle-timeline': { ...needsScore, run: () => setTimelineOpen(!timelineOpen), checked: () => timelineOpen },
  'toggle-braille-panel': panelCommand('braille'),
  'toggle-undo-history-panel': panelCommand('history'),
  // (item L9r23: off while the legacy panel is used)
  'toggle-percussion-panel': { ...panelCommand('percussion'), enabled: () => needsScore.enabled() && appPrefs.useNewPercussionPanel },
  'toggle-transport': barCommand('no-tp'),
  'toggle-noteinput': barCommand('no-note'),
  'toggle-statusbar': barCommand('no-stat'),
  'dock-restore-default-layout': {
    run: () => {
      app.classList.remove('no-tp', 'no-note', 'no-stat');
      setPanel(narrow.matches ? null : 'palettes');
    },
  },
  'online-handbook': {
    run: () => window.open(`https://handbook.musescore.org/?tag=handbook&locale=${lang}`, '_blank', 'noopener'),
  },
  play: { ...needsScore, run: () => void togglePlay() },
  'play-from-selection': { ...needsScore, run: () => void playFromSelection() },
  // The selection's actions and their keys (item L5j2: NotationActionController); Edit > Select all and Select section
  ...Object.fromEntries(
    [
      'notation-move-right',
      'notation-move-left',
      'notation-move-right-quickly',
      'notation-move-left-quickly',
      'first-element',
      'last-element',
      'next-element',
      'prev-element',
      'next-segment-element',
      'prev-segment-element',
      'select-next-chord',
      'select-prev-chord',
      'select-next-measure',
      'select-prev-measure',
      'select-staff-above',
      'select-staff-below',
      'select-begin-line',
      'select-end-line',
      'select-begin-score',
      'select-end-score',
      'notation-select-all',
      'notation-select-section',
      // Item L10i6: the other moves (registerMoveSelectionAction: Track, Frame, System), the top staff, the first empty
      // trailing measure, and Shift+L (getLocation)
      'next-track',
      'prev-track',
      'next-frame',
      'prev-frame',
      'next-system',
      'prev-system',
      'top-staff',
      'empty-trailing-measure',
      'get-location',
    ].map((code) => [code, selectCommand(code)]),
  ),
  // Item L10i6: the view's keys (NotationViewInputController: PgDown and PgUp, Ctrl+PgDown and Ctrl+PgUp, Home and End),
  // with the score in focus (a list in a panel keeps its own Home and End)
  // (item L10i8: these move the canvas, moveCanvas, which hides the element popups)
  // (item L10m2: in the horizontal continuous view the screen moves sideways, and out of the page view a page is a
  // screen: NotationViewInputController::moveScreen and movePage)
  'scr-next': { ...needsScore, notation: true, run: () => (dismissElementPopups(), view.moveScreen(-1, horizontalView())) },
  'scr-prev': { ...needsScore, notation: true, run: () => (dismissElementPopups(), view.moveScreen(1, horizontalView())) },
  'page-next': { ...needsScore, notation: true, run: () => (dismissElementPopups(), pageView() ? view.movePage(-1) : view.moveScreen(-1, horizontalView())) },
  'page-prev': { ...needsScore, notation: true, run: () => (dismissElementPopups(), pageView() ? view.movePage(1) : view.moveScreen(1, horizontalView())) },
  'page-top': { ...needsScore, notation: true, run: () => (dismissElementPopups(), view.toStart()) },
  'page-end': { ...needsScore, notation: true, run: () => void toEndOfScore() },
  // Item L10i6: toggles the popup of the element selected (togglePopupForItemIfSupports); the dynamics' is the only one
  'notation-popup-menu': { ...needsScore, run: toggleElementPopup },
  // Item L10i6: the context menu's Customize kit (PaletteActionsController::openCustomizeKitDialog) and, on an instrument
  // change, Select instrument (InstrumentsActionsController::changeInstrument)
  'customize-kit': { ...needsScore, run: () => void openKitFromMenu() },
  'change-instrument': { ...needsScore, run: () => void changeInstrument() },
  ...Object.fromEntries(['up-chord', 'down-chord', 'top-chord', 'bottom-chord'].map((code) => [code, withSelection(code)])),
  // Item L10i: select similar (the context menu's Select, and a key a user gives them), and the context menu itself
  // (Shift+F10)
  ...Object.fromEntries(['select-similar', 'select-similar-staff', 'select-similar-range'].map((code) => [code, withSelection(code)])),
  // Item L10i5: Select > More… (registered with hasSelection, as the others)
  'select-dialog': { ...withSelection('select-dialog'), run: () => void openSelectDialog() },
  'notation-context-menu': { ...needsScore, run: () => void contextMenuFromKeyboard() },
  // Item L10i2: Find / Go to (SearchPopupModel registers it: on with a score shown, from any place of it)
  find: { ...needsScore, run: () => void openFind() },
  // Item L10h5: the properties dialogs, which the context menus open (the engine answers with the dialog to show)
  ...Object.fromEntries(PROPERTY_DIALOG_CODES.map((code) => [code, noteCommand(code)])),
  // Before the first Play the score is at its start already; with the audio engine let go (item L5v), the engine
  // moves where the next Play goes on from.
  stop: { ...needsScore, run: () => void ((audio || lastPlay.secs) && sendPlay('stop')) },
  rewind: { ...needsScore, run: () => void ((audio || lastPlay.secs) && sendPlay('rewind', 0)) },
  loop: { ...needsScore, run: () => void toggle('loop'), checked: () => !!lastPlay.loop },
  metronome: { ...needsScore, run: () => void toggle('metronome'), checked: () => !!lastPlay.metronome },
  countin: { ...needsScore, run: () => void toggle('countin'), checked: () => playSettings.countIn },
  repeat: { ...needsScore, run: () => void toggle('repeat'), checked: () => playSettings.repeats },
  'play-chord-symbols': { ...needsScore, run: () => void toggle('play-chord-symbols'), checked: () => playSettings.chordSymbols },
  pan: { run: togglePan, checked: () => playSettings.pan },
  'toggle-hear-playback-when-editing': { run: toggleHearWhenEditing, checked: () => playSettings.hearWhenEditing },
  // At the playing position, or else at the selection (item L5j)
  'loop-in': { ...needsScore, run: () => void toggle('loop-in') },
  'loop-out': { ...needsScore, run: () => void toggle('loop-out') },
  zoomin: { ...needsScore, run: () => stepZoom(1) },
  zoomout: { ...needsScore, run: () => stepZoom(-1) },
  zoom100: { ...needsScore, run: () => setZoom(100) },
  // Item L10m: the status bar's zoom list (NotationViewInputController::zoomToPageWidth, zoomToWholePage and
  // zoomToTwoPages: the zoom type kept, so the zoom fits the view again when it changes size)
  'zoom-page-width': { ...needsScore, run: () => fitZoom(1) },
  'zoom-whole-page': { ...needsScore, run: () => fitZoom(2) },
  'zoom-two-pages': { ...needsScore, run: () => fitZoom(3) },
  // Item L10m: View > Show, the notation's settings (NotationActionController::toggleScoreConfig, by the engine), and
  // the status bar's Concert pitch (toggleConcertPitch, an undoable change of the style)
  ...Object.fromEntries(
    SHOW_COMMANDS.map(([code, bit]) => [
      code,
      { ...needsScore, run: () => void noteAction(code), checked: () => ((current?.parts.show ?? 0) & bit) !== 0 },
    ]),
  ),
  'concert-pitch': { ...needsScore, run: () => void noteAction('concert-pitch'), checked: () => !!current?.parts.concertPitch },
  // Item L10m2: the status bar's view modes (NotationViewInputController::setViewMode, by the engine: the notation's view
  // state, saved with it and marking it not saved, outside the undo stack)
  ...Object.fromEntries(
    VIEW_MODES.map(([mode, code]) => [code, { ...needsScore, run: () => void noteAction(code), checked: () => current?.parts.viewMode === mode }]),
  ),
  // The note input (item L9c): the toolbar's, Add > Notes and their keys; Note input is checked while on
  ...Object.fromEntries([...NOTE_COMMANDS].map((code) => [code, noteCommand(code)])),
  // Item L10k: the breaks and Reset shapes and positions with a selection (toggleLayoutBreakAvailable, hasSelection)
  ...Object.fromEntries(
    ['system-break', 'page-break', 'section-break', 'reset'].map((code) => {
      const command = noteCommand(code);
      return [code, { ...command, enabled: () => command.enabled!() && !!selectionShown && !selectionShown.none }];
    }),
  ),
  // Item L10c: Add > Text, and the dynamic on a note or rest (noteOrRestSelected); the box typed in focused in the
  // gesture, for a phone's keyboard
  ...Object.fromEntries(
    [...TEXT_COMMANDS, 'add-dynamic', 'edit-element', 'edit-text'].map((code) => {
      const command = noteCommand(code);
      const parts = () => command.enabled!();
      return [
        code,
        {
          ...command,
          ...(code === 'add-dynamic' ? { enabled: () => parts() && !!selectionShown?.bar?.noteRest } : {}),
          run: () => {
            // Item L10i8: F2 on an element with a popup that is not a text shows or hides the popup instead
            // (startEditSelectedElement: "notation-popup-menu"), not the editing by its grips
            if (code === 'edit-element' && selectionShown?.popup) {
              toggleElementPopup();
              return;
            }
            primeTextEdit(view.textInput);
            void noteAction(code);
          },
        },
      ];
    }),
  ),
  // Item L10f: from a chord symbol or a figured bass edited to the next one; with Ctrl, the arrows are the measures' there
  ...Object.fromEntries(
    [...TEXT_MOVES, ...BEAT_MOVES].map((code) => [
      code,
      { ...noteCommand(code), ctx: 'text' as const, enabled: () => needsScore.enabled() && !!selectionShown?.text && textMoves(code) },
    ]),
  ),
  // Item L10e: the lyric edited's keys, before the others of the same key (- is also flat, Up and Down the pitch's)
  ...Object.fromEntries(
    LYRICS_KEYS.map((code) => [
      code,
      { ...noteCommand(code), ctx: 'text' as const, enabled: () => needsScore.enabled() && !!selectionShown?.text?.lyrics },
    ]),
  ),
  // Item L10e: Tools > Copy lyrics to clipboard (NotationInteraction::copyLyrics: the lyrics as text, alone on the
  // system's clipboard), the clipboard written in the gesture
  'copy-lyrics-to-clipboard': {
    ...noteCommand('copy-lyrics-to-clipboard'),
    run: () => putTextLater(systemTextOf(noteAction('copy-lyrics-to-clipboard'))),
  },
  ...Object.fromEntries(
    ['notation-move-left-quickly', 'notation-move-right-quickly'].map((code) => [
      code,
      { ...selectCommand(code), run: () => (textMoves(code) ? void noteAction(code) : selectAction(code)) },
    ]),
  ),
  // Item L10c2: the formatting of the text edited, on while one is (isEditingText), its keys before the others' (Ctrl+I
  // is also Insert/overwrite)
  ...Object.fromEntries(
    Object.entries(TEXT_FORMATS).map(([code, pressed]) => [
      code,
      {
        ...noteCommand(code),
        ctx: 'text' as const,
        enabled: () => needsScore.enabled() && !!selectionShown?.text,
        checked: () => !!selectionShown?.text?.format && pressed(selectionShown.text.format),
      },
    ]),
  ),
  // Item L10c4: Insert special characters (CTX_NOTATION_TEXT_EDITING)
  'show-keys': {
    ...needsScore,
    ctx: 'text' as const,
    enabled: () => needsScore.enabled() && !!selectionShown?.text,
    run: toggleSpecialChars,
  },
  // Preferences > Note input > "Default input mode" (item L9r7): the method that N and the pencil start
  'note-input': {
    ...noteCommand('note-input'),
    run: () => void noteAction(!inNoteInput() && appPrefs.defaultNoteInputMethod === 'by-duration' ? 'note-input-by-duration' : 'note-input'),
    checked: () => !!selectionShown?.input,
  },
  // Item L9f: the tuplets, on in note input or with a note or rest selected (NotationActionController::noteOrRestSelected);
  // item L10d: the hairpins too
  ...Object.fromEntries(
    [...TUPLET_COMMANDS, ...HAIRPIN_COMMANDS].map((code) => {
      const command = noteCommand(code);
      const parts = () => command.enabled!();
      return [
        code,
        { ...command, enabled: () => parts() && !!selectionShown?.bar?.noteRest, why: () => (parts() ? t('tupletNeedsNoteRest') : command.why!()) },
      ];
    }),
  ),
  // Item L9r: flip, on with a selection (NotationActionController::hasSelection); item L9r3: flip horizontally and the
  // staff above and below too
  ...Object.fromEntries(
    ['flip', 'flip-horizontally', 'move-up', 'move-down'].map((code) => [
      code,
      { ...noteCommand(code), enabled: () => needsScore.enabled() && !!selectionShown && !selectionShown.none },
    ]),
  ),
  // Item L9r2: the real-time advance, on in note input (NotationActionController::isNoteInputMode)
  // Item L5r2: in the automatic real time it starts and stops the clock (NotationMidiInput::onRealtimeAdvance); by the
  // pedal at the MIDI input's pitch
  'realtime-advance': (() => {
    const command = noteCommand('realtime-advance');
    return {
      ...command,
      enabled: () => command.enabled!() && !!selectionShown?.input,
      run: () => void (midiNoteInput.toggleRealtime() || noteAction('realtime-advance', midiNoteInput.realtimeAdvanceArgs())),
    };
  })(),
  // Item L5r2: Playback > Enable MIDI input and MIDI input pitch (PlaybackController::toggleMidiInput and
  // setMidiUseWrittenPitch), kept with Preferences > Note input's
  'midi-on': { run: () => setMidiPref({ midiInputEnabled: !appPrefs.midiInputEnabled }), checked: () => appPrefs.midiInputEnabled },
  'midi-input-written-pitch': { run: () => setMidiPref({ midiUseWrittenPitch: true }), checked: () => appPrefs.midiUseWrittenPitch },
  'midi-input-sounding-pitch': { run: () => setMidiPref({ midiUseWrittenPitch: false }), checked: () => !appPrefs.midiUseWrittenPitch },
  // Edit > Delete and Del (NotationActionController: on with a selection)
  'action://notation/delete': { ...noteCommand('action://notation/delete'), enabled: () => needsScore.enabled() && !!selectionShown && !selectionShown.none },
  // Item L9g: Edit > Cut, Copy and Paste and Ctrl+X, Ctrl+C and Ctrl+V (NotationActionController: cut and copy on with
  // a selection, paste on the score's page); MuseScore's clipboard is the engine worker's, the same in every tab
  ...Object.fromEntries(
    ['action://notation/cut', 'action://notation/copy'].map((code) => [
      code,
      { ...noteCommand(code), enabled: () => needsScore.enabled() && !!selectionShown && !selectionShown.none },
    ]),
  ),
  'action://notation/paste': noteCommand('action://notation/paste'),
  // Item L9r4: Edit > Paste half duration (Ctrl+Shift+Q) and Paste double duration (Ctrl+Shift+W), and paste special (in
  // no menu and without a key: by its code), on the score's page as Paste (isNotationPage); Edit > Swap with clipboard
  // (Ctrl+Shift+X), on with a selection (hasSelection)
  ...Object.fromEntries(['notation-paste-half', 'notation-paste-double', 'notation-paste-special'].map((code) => [code, noteCommand(code)])),
  // Item L9r11: Edit strings, from the Properties panel's string tunings
  'edit-strings': { ...needsScore, run: () => void openStringsDialog() },
  'notation-swap': { ...noteCommand('notation-swap'), enabled: () => needsScore.enabled() && !!selectionShown && !selectionShown.none },
  // Item L9r5: the tablature's keys (0 to 9 and A to K the frets, Up and Down the strings, Shift and a digit its
  // durations, ";" its rest), in note input on a tablature; the frets, the strings and the durations on while the input's
  // staff is a tablature (NotationActionController::isTablatureStaff)
  ...Object.fromEntries(
    TAB_COMMANDS.map((code) => {
      const command = noteCommand(code);
      const onTab = code !== 'rest-TAB';
      return [code, { ...command, ctx: 'tab' as const, enabled: () => command.enabled!() && (!onTab || !!selectionShown?.bar?.tab) }];
    }),
  ),
  // (and the keys they share are the others' out of it: the durations, the rest and the pitch)
  ...Object.fromEntries(
    NOT_TAB_COMMANDS.map((code) => [code, { ...noteCommand(code), ctx: 'notTab' as const }]),
  ),
  // Item L9r5: the letters (Add > Notes, the chord's and the inserted ones) are off on a tablature (noteInputActionAllowed)
  ...Object.fromEntries(
    ['note', 'chord', 'insert'].flatMap((kind) =>
      'abcdefg'.split('').map((letter) => {
        const code = `${kind}-${letter}`;
        const command = noteCommand(code);
        return [code, { ...command, enabled: () => command.enabled!() && !selectionShown?.bar?.tab }];
      }),
    ),
  ),
};
/** Item L9r5: the shortcut contexts of the note input on a tablature (Command.ctx), as the page knows its state: in
 *  note input (selectionShown.input) and the input's staff a tablature (the engine's bar.tab). */
function shortcutAllowed(command: Command): boolean {
  if (!command.ctx) return true;
  // Item L10c2: CTX_NOTATION_TEXT_EDITING
  if (command.ctx === 'text') return !!selectionShown?.text;
  const onTab = !!selectionShown?.input && !!selectionShown?.bar?.tab;
  return command.ctx === 'tab' ? onTab : !onTab;
}
const CTX_PRIORITY = { text: 0, tab: 0, notTab: 1 } as const;

/** The note on a shortcut the browser keeps for itself in this window, or undefined (item L3e; item L12: and the Alt
 *  one that works here instead). */
function shortcutNote(shortcut?: string): string | undefined {
  const kept = shortcut?.split(/;\s*/).find((s) => BROWSER_KEYS.test(s));
  if (!kept || !browserKeeps()) return undefined;
  const fullScreen = `${plain(t('menuView'))} > ${plain(actionTitle('fullscreen'))}`;
  const alt = altShortcut(kept);
  return alt ? t('browserKeyAlt', kept, alt, fullScreen) : t('browserKey', kept, fullScreen);
}

/** A command as a menu item, with MuseScore's title and shortcut. */
const commandItem = (code: string): MenuItem => itemFor(code, actionTitle(code), ACTIONS[code].k);

function itemFor(code: string, label: string, ownShortcut?: string, checkable = false): MenuItem {
  const command = COMMANDS[code];
  // (item L10q4: less a key a plugin's shortcut took)
  const mscShortcut = appShortcut(code, ownShortcut) || undefined;
  const note = shortcutNote(mscShortcut);
  // Item L12: in a tab, the menu shows the Alt shortcut of a key the browser keeps (Ctrl+Alt+N), the note says Ctrl+N's
  const shortcut = shownShortcut(mscShortcut);
  if (!command) return { label, shortcut, shortcutNote: note, disabled: true, hint: t('notYet'), checked: checkable ? false : undefined };
  const enabled = command.enabled?.() ?? true;
  return {
    label: command.label?.() ?? label,
    shortcut,
    shortcutNote: note,
    disabled: !enabled,
    hint: enabled ? undefined : (command.why?.() ?? t('notYet')),
    checked: checkable || command.checked ? (command.checked?.() ?? false) : undefined,
    run: command.run,
    // Item L23i: the function most awaited, marked in the File menu
    badge: code === 'file-convert-to-score' ? t('newBadge') : code === 'draw-mode' ? t('cvbBeta') : undefined,
  };
}

function toNodes(list: (MenuEntry | 0)[]): MenuNode[] {
  return list.map((entry) => (entry === 0 ? 'sep' : toNode(entry)));
}

function toNode(entry: MenuEntry): MenuItem {
  const label = menuTitle(entry);
  if (entry.sub === 'recent') {
    return {
      label,
      disabled: recents.length === 0,
      hint: t('noRecent'),
      sub: () => [
        ...recents.map((r): MenuItem => ({ label: r.name.replace(/&/g, '&&'), run: () => void openRecent(r.id) })),
        'sep',
        commandItem('clear-recent'),
      ],
    };
  }
  // Item L10s: View > Workspaces: the workspaces, then Edit workspaces… and Create new workspace
  if (entry.c === 'menu-workspaces') return { label, sub: workspaceItems };
  if (Array.isArray(entry.sub)) {
    const items = entry.sub;
    // docs/CANETA.md: Draw, after Note input in Add > Notes: an item of this app's own, for the phone too
    const own = (nodes: MenuNode[]): MenuNode[] => (entry.c === 'menu-notes' ? nodes.toSpliced(1, 0, { code: 'draw-mode', ...itemFor('draw-mode', t('drawNotes')) }) : nodes);
    return { code: entry.c, label, disabled: items.length === 0, hint: t('notYet'), sub: () => own(toNodes(items)) };
  }
  return { code: entry.c, ...itemFor(entry.c, label, entry.k, entry.check === 1) };
}

// The menu bar: its eight titles now, its items when first opened (menuData.ts is downloaded on its own).
let menuData: MenuEntry[] | null = null;
let playbackSettingsData: (MenuEntry | 0)[] | null = null;
/** The note input toolbar's menus (item L9c): its tuplet button's and "Add"'s. */
let noteInputMenus: MenuEntry[] | null = null;
/** Item L10i: the score's context menu's items by name. */
let contextMenuData: Record<string, MenuEntry> | null = null;
async function loadMenus(): Promise<MenuEntry[]> {
  return menuData ?? first('menus', async () => {
    // (item L10s: View > Workspaces lists the workspaces as the menu opens, with its texts already here)
    const [m] = await Promise.all([import('./menuData'), loadWorkspaceTexts().catch(() => {})]);
    playbackSettingsData = m.PLAYBACK_SETTINGS;
    noteInputMenus = m.NOTE_INPUT_MENUS;
    contextMenuData = m.CONTEXT_MENU;
    localizeMenus(m.MENUS, m.PLAYBACK_SETTINGS, m.NOTE_INPUT_MENUS, Object.values(m.CONTEXT_MENU));
    menuData = m.MENUS;
    takeMenuKeys(menuData);
    void nameConvertPlace();
    return menuData;
  });
}
/** Item L10b: the title of a menu bar item by its code (the actions only the menus have, like Add > Measures'). */
async function menuEntryTitle(code: string): Promise<string> {
  const find = (list: (MenuEntry | 0)[]): MenuEntry | undefined => {
    for (const entry of list) {
      if (!entry) continue;
      if (entry.c === code) return entry;
      const inner = Array.isArray(entry.sub) ? find(entry.sub) : undefined;
      if (inner) return inner;
    }
    return undefined;
  };
  const entry = find(await loadMenus());
  return entry ? menuTitle(entry) : code;
}
const TOP = ['menuFile','menuEdit', 'menuView', 'menuAdd', 'menuFormat', 'menuTools', 'menuPlugins', 'menuHelp'] as const;
function topItems(index: number): MenuNode[] {
  if (!menuData) {
    // (item L29: they did not come as the page started; a menu opened asks for them again)
    void loadMenus().catch(() => {});
    return [];
  }
  const list = (menuData[index].sub as (MenuEntry | 0)[]) ?? [];
  const nodes = toNodes(list);
  // Item L84c: and the other way, after Open
  if (TOP[index] === 'menuFile' && cloud) {
    const at = list.findIndex((entry) => entry !== 0 && entry.c === 'file-open');
    nodes.splice(at + 1, 0, { code: 'file-open-from-cloud', label: cloud.openLabel(), run: () => cloud?.openFrom() });
  }
  // Help's items of the Melodraft's own (MuseScore has none), after "Ask for help": item L46's news
  if (TOP[index] === 'menuHelp') {
    const at = list.findIndex((entry) => entry !== 0 && entry.c === 'ask-help');
    nodes.splice(at + 1, 0, { label: t('newsMenu'), run: () => void openNews() });
    // Item L48: and "What do you want to do?"
    nodes.splice(at + 1, 0, { label: askTitle(lang), run: () => void openAsk() });
  }
  // Item L78: how the measures are counted, after how many of them go on a line
  if (TOP[index] === 'menuFormat') {
    const at = list.findIndex((entry) => entry !== 0 && entry.c === 'measures-per-system');
    nodes.splice(at + 1, 0, { code: 'number-by-movement', ...itemFor('number-by-movement', t('movementsMenu')), later: movementsKnown });
  }
  // Item L10q: the enabled plugins, after Manage plugins…
  if (TOP[index] === 'menuPlugins') nodes.push(...pluginMenuItems(pluginsHost));
  return nodes;
}
const menuBar = new MenuBar(
  $('#menubar'),
  TOP.map((key, index) => ({ label: t(key), items: () => topItems(index) })),
);
// Before the menus are downloaded, a click waits for them.
for (const [index, button] of menuBar.buttons.entries()) {
  button.addEventListener('pointerdown', () => {
    if (!menuData) void loadMenus().then(() => menuBar.show(index, 'none'), () => {});
  });
}
// The playback toolbar's "Playback settings" menu (PlaybackToolBarModel).
menuButton($('#play-settings'), () => action('playback-settings').title, () => (playbackSettingsData ? toNodes(playbackSettingsData) : []));
menuButton($('#menu1'), () => t('menu'), (): MenuNode[] => [
  ...TOP.map((key, index): MenuItem => ({ code: menuData?.[index].c, label: t(key), sub: () => topItems(index) })),
  // Item L10m: without the status bar (a phone has none), its Concert pitch and zoom list are here, with a score shown
  ...(current && app.dataset.area === 'score' && !$('footer.stat').checkVisibility()
    ? (['sep', commandItem('concert-pitch'), { label: viewModeTitle().replace(/&/g, '&&'), sub: viewModeItems }, { label: t('zoom'), sub: zoomListItems }] as MenuNode[])
    : []),
]);

// --- Item L48: "What do you want to do?" (ask/askPanel.ts): the person says it in their own words, and it shows the function,
// where it is, and buttons to use it or see it in the menu. Downloaded when first opened; what is typed goes nowhere.
let askPanel: import('./ask/askPanel').AskPanel | null = null;
/** The palettes in the panel, by their English names, if the person has changed them (else the default ones: not asked) */
let palettesInPanel: string[] = [];
/** An action the search shows: from Home, with a score open, the score's own can run (its area opens first) */
const inScore = <T>(get: () => T): T => {
  const was = app.dataset.area;
  if (!current || was === 'score') return get();
  app.dataset.area = 'score';
  try {
    return get();
  } finally {
    app.dataset.area = was;
  }
};
/** The search's own words in the languages that have a file of theirs; without one, it speaks Portuguese and English */
const askOther: Partial<Record<typeof lang, () => Promise<{ default: import('./ask/askCatalog').AskOther }>>> = {
  es: () => import('./ask/askData.es'),
  fr: () => import('./ask/askData.fr'),
  de: () => import('./ask/askData.de'),
  ja: () => import('./ask/askData.ja'),
  zh: () => import('./ask/askData.zh'),
};
let notAhead = () => {};
async function openAsk(): Promise<void> {
  notAhead();
  if (!askPanel) {
    const [{ AskPanel }, menus, other] = await first('ask', () => Promise.all([import('./ask/askPanel'), loadMenus(), askOther[lang]?.().then((m) => m.default)]));
    askPanel ??= new AskPanel({
      lang,
      other,
      menus,
      title: menuTitle,
      why: (code) => {
        const command = COMMANDS[code];
        if (!command) return t('notYet');
        return inScore(() => ((command.enabled?.() ?? true) ? '' : (command.why?.() ?? t('notYet'))));
      },
      hasScore: () => !!current,
      hasPalette: (name) => palettesInPanel.includes(name),
      run: (code, page) => {
        const command = COMMANDS[code];
        if (!command) return;
        // (from Home, an action that only runs with the score shown: the score comes first)
        if (command.enabled && !command.enabled()) setArea('score');
        if (page) void showStyleDialog(undefined, page);
        else command.run();
      },
      open: (place, palette) => {
        if ('support' in place) openSupport('barra');
        else if ('news' in place) void openNews();
        else if ('vitrine' in place) openVitrine();
        else if ('cloudHow' in place) void loadCloud().then((it) => it.showHow(), () => {});
        else if ('preferences' in place) void import('./preferencesDialog').then(({ showPreferences }) => showPreferences($('#ask-open'), preferencesHost, { page: place.preferences }));
        else {
          setArea('score');
          if (place.panel === 'palettes') void openPalettes().then((shown) => shown?.reveal(palette));
          else if (panel !== place.panel) setPanel(place.panel, true);
        }
      },
      showInMenu: (codes) => {
        const index = menus.findIndex((menu) => menu.c === codes[0]);
        if (menuBar.el.checkVisibility()) {
          menuBar.show(index, 'none');
          showWay(codes.slice(1));
        } else {
          $('#menu1').click();
          showWay(codes);
        }
      },
    });
  }
  let changed = false;
  try {
    changed = ['leve.paletteTree', 'leve.palettesShown'].some((key) => localStorage.getItem(key));
  } catch {
    // (nothing kept)
  }
  palettesInPanel = changed ? await import('./palettes').then((m) => m.palettesShown(), () => []) : [];
  askPanel.open();
}
const askOpen = $<HTMLButtonElement>('#ask-open');
askOpen.querySelector('.ask-full')!.textContent = askOpen.title = askTitle(lang);
askOpen.querySelector('.ask-short')!.textContent = askShort(lang);
// (its name has the words shown on a phone too: who speaks to the device says what is written)
askOpen.setAttribute('aria-label', `${askTitle(lang)} ${askShort(lang)}`);
askOpen.hidden = false;
notAhead = modelAhead(lang);
askOpen.addEventListener('click', () => {
  keepVisitStore({ askHint: HINTS[lang].length });
  void openAsk();
});
// On a phone, once a visit and until it is used: the button says what it is for (askHint.ts). Not over a dialog,
// nor in a browser driven by a test that does not ask for it.
let hinted = !!navigator.webdriver && !localStorage.getItem('leve.askHintTest');
view.watch((change) => {
  if (change.kind !== 'show' || hinted) return;
  hinted = true;
  setTimeout(() => {
    const shown = visitStore().askHint ?? 0;
    const hint = HINTS[lang][shown];
    if (!hint || !phone.matches || app.dataset.area !== 'score' || document.querySelector('dialog[open]')) return;
    keepVisitStore({ askHint: shown + 1 });
    void import('./ask/askHint').then(({ showHint }) => showHint(askOpen, [askTitle(lang), hint]));
  }, 1500);
});

// --- Item L10s: Playback setup and the workspaces (playbackSetup.ts, workspaces.ts, workspacesDialog.ts)

function openPlaybackSetupDialog(): void {
  const opener = document.activeElement as HTMLElement | null;
  void import('./playbackSetup').then(({ openPlaybackSetup }) => openPlaybackSetup(() => opener?.isConnected && opener.focus()));
}

/** The window's layout, and one put on it (View > Workspaces keeps and puts these; the palettes and the note input
 *  toolbar's buttons are what their stores keep, workspaces.ts's WORKSPACE_STORES). */
const workspaces = new Workspaces(
  {
    layout: (): Layout => ({
      panel,
      piano: pianoOpen,
      timeline: timelineOpen,
      navigator: appPrefs.navigatorVisible,
      hidden: BARS.filter((bar) => app.classList.contains(bar)),
    }),
    apply: (layout, start) => applyLayout(layout, start),
    stores: () => {
      barItems = loadBar();
      buildNoteBar();
      showNoteBar();
      resetToolbars();
      // (the palettes panel is made again, from the stores: its engine tree and its drawings are the old workspace's)
      if (palettes) {
        palettes.dispose();
        palettes = null;
        showPalettes();
      }
    },
    changed: () => showWorkspace(),
  },
  () => narrow.matches,
);
/** What of a layout waits for a score: the piano keyboard, the Timeline and the Navigator are the score page's bands. */
let layoutPending: (() => void) | null = null;
function applyLayout(layout: Layout, start: boolean): void {
  for (const bar of BARS) app.classList.toggle(bar, layout.hidden.includes(bar));
  // (as the page starts on a tablet or a phone, a panel would cover the score: it stays closed; a panel the page has not
  // got is not opened)
  const wanted = layout.panel && $(`#rail [data-panel="${layout.panel}"]`)?.hidden === false ? layout.panel : null;
  if (!(start && narrow.matches) && wanted !== panel) setPanel(wanted);
  const bands = () => {
    if (pianoOpen !== layout.piano) setPianoOpen(layout.piano);
    if (timelineOpen !== layout.timeline) setTimelineOpen(layout.timeline);
    if (appPrefs.navigatorVisible !== layout.navigator) setNavigatorOpen(layout.navigator);
  };
  if (current) {
    layoutPending = null;
    bands();
  } else layoutPending = bands;
}
view.watch((change) => {
  if (change.kind !== 'show') return;
  // (the status bar's button needs its texts once a score is shown)
  void loadWorkspaceTexts();
  if (!layoutPending) return;
  const bands = layoutPending;
  layoutPending = null;
  bands();
});

/** The workspaces' texts (workspacesData.ts), downloaded when a score is first shown or the menus are (with menuData.ts):
 *  not needed on the first screen. */
let workspaceText: typeof import('./workspacesData').WORKSPACE_TEXTS | null = null;
async function loadWorkspaceTexts(): Promise<void> {
  if (workspaceText) return;
  await first('workspace texts', () => import('./workspacesData').then((data) => {
    workspaceText = data.WORKSPACE_TEXTS;
    showWorkspace();
  }));
}
/** The status bar's button: the workspace's icon and "Workspace: <name>" (NotationStatusBarModel::updateCurrentWorkspaceItem). */
function showWorkspace(): void {
  if (!workspaceText) return;
  const button = $<HTMLButtonElement>('#workspace');
  const label = `${workspaceText.status[lang]} ${workspaces.current}`;
  button.querySelector('span')!.textContent = label;
  button.title = label;
}
/** The workspaces as menu items, the one in use marked, then Edit workspaces… and Create new workspace: View >
 *  Workspaces' and the status bar's (WorkspacesMenuModel). */
function workspaceItems(): MenuNode[] {
  if (!workspaceText) return [];
  return [
    ...workspaces.names().map((name): MenuItem => ({ label: name.replace(/&/g, '&&'), checked: name === workspaces.current, run: () => workspaces.change(name) })),
    'sep',
    { label: workspaceText.edit[lang], run: () => COMMANDS['configure-workspaces'].run() },
    { label: workspaceText.add[lang], run: () => COMMANDS['create-workspace'].run() },
  ];
}
menuButton($('#workspace'), () => $('#workspace').title, workspaceItems, 'above');
async function openWorkspacesDialog(): Promise<void> {
  const opener = document.activeElement as HTMLElement | null;
  const { openWorkspacesDialog: open } = await import('./workspacesDialog');
  open(workspaces, () => {
    if (opener?.isConnected) opener.focus();
  });
}
/** Create new workspace (WorkspaceManager::createAndAppendNewWorkspace): asks the name, then keeps the layout under it. */
async function createWorkspace(): Promise<void> {
  const opener = document.activeElement as HTMLElement | null;
  const { askWorkspaceName } = await import('./workspacesDialog');
  const name = await askWorkspaceName(workspaces.names());
  if (name !== null) workspaces.create(name);
  if (opener?.isConnected) opener.focus();
}
// (the workspace in use keeps the layout it is left with: as the page is left, or hidden)
addEventListener('pagehide', () => workspaces.save());
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') workspaces.save();
});

// --- Shortcuts (MuseScore's: shortcuts.xml), and Alt for the menus

// The shortcuts a browser tab never gives the page (BROWSER_KEYS, browserKeys.ts: Chrome's reserved commands, new
// window, new tab, close, the tabs). They reach the page in full screen and in the window of an installed app, where
// Chrome reserves none; in a tab, item L12, each also works with Alt added (Ctrl+Alt+N), which the menus show, and the
// note next to it says so (shortcutNote).

// View > Full screen (F11), as the prototype does it (item 2f2, fullscreen.js): before asking for full screen, the
// keys Chrome keeps are locked (Keyboard Lock API), so in full screen they reach the app; a short Esc too (held down,
// it leaves full screen). Tab stays unlocked: locking it would also take Alt+Tab from the system. (Item L12: Ctrl and a
// digit reach a tab's page, measured: they need no lock.)
const LOCKED_KEYS = ['Escape', 'KeyN', 'KeyT', 'KeyW', 'PageUp', 'PageDown'];
type KeyboardLock = { lock?: (codes: string[]) => Promise<void>; unlock?: () => void };
const keyboardLock = (navigator as Navigator & { keyboard?: KeyboardLock }).keyboard;
function toggleFullScreen(): void {
  if (document.fullscreenElement) {
    void document.exitFullscreen();
    return;
  }
  keyboardLock?.lock?.(LOCKED_KEYS).catch(() => {});
  document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => keyboardLock?.unlock?.());
}
document.addEventListener('fullscreenchange', () => {
  if (!document.fullscreenElement) keyboardLock?.unlock?.();
});

// Redo is Qt's QKeySequence::Redo, which on Windows is also Ctrl+Y. A key can have more than one action (item L9c,
// decision 7 of L9): the first one on in its context is done, as the desktop's ShortcutsController does. Item L9g:
// shortcuts.xml gives action://delete two keys, Del (actionData.ts keeps the first) and Backspace.
const SHORTCUTS: Record<string, string[]> = {
  'Ctrl+=': ['zoomin'],
  'Ctrl+Y': ['action://notation/redo'],
  // Item L10f: Shift+; as most keyboards type it
  ':': ['prev-beat-TEXT'],
  // Item L10c3: the previous text's other key (shortcuts.xml's second <seq>), Left at a fingering's or sticking's start
  Left: ['prev-text-element'],
  Backspace: ['action://notation/delete'],
  // Item L9r3: the full-measure rest's other key
  'Ctrl+Shift+Backspace': ['full-measure-rest'],
  // Item L9r5: the frets' other keys (A to K, without I) and the tablature's durations' (the number pad's digits)
  ...Object.fromEntries('ABCDEFGHJK'.split('').map((letter, fret) => [letter, [`fret-${fret}`]])),
  ...Object.fromEntries(['128', '64', '32', '16', '8', '4', '2', '1'].map((n, digit) => [`Num+${digit}`, [`pad-note-${n}-TAB`]])),
};
for (const code of Object.keys(COMMANDS)) {
  const shortcut = ACTIONS[code]?.k;
  if (shortcut) (SHORTCUTS[shortcut] ??= []).push(code);
}
// Item L11: the actions only the menus have (Add > Measures' Ctrl+B, Ins, Ctrl+Ins and Alt+Shift+B, item L10b) have
// their keys in menuData.ts, not in actionData.ts: theirs too, once the menus are here
function takeMenuKeys(menus: MenuEntry[]): void {
  const walk = (list: (MenuEntry | 0)[]) => {
    for (const entry of list) {
      if (!entry) continue;
      if (Array.isArray(entry.sub)) walk(entry.sub);
      else if (entry.k && COMMANDS[entry.c] && !ACTIONS[entry.c]?.k) {
        // Item L10i8: a key sequence list ("F2; Alt+Shift+E", Edit element's) is each of its keys
        for (const key of entry.k.split('; ')) if (!SHORTCUTS[key]?.includes(entry.c)) (SHORTCUTS[key] ??= []).push(entry.c);
      }
    }
  };
  walk(menus);
  // Item L10i8: and the context menu's (Edit element, F2, is only there)
  walk(Object.values(contextMenuData ?? {}));
  // Item L10r: the keys as they are by default, then the user's (Preferences > Shortcuts, shortcuts.xml)
  baseShortcuts = Object.fromEntries(Object.entries(SHORTCUTS).map(([key, codes]) => [key, [...codes]]));
  applyUserShortcuts();
}
/** Item L10r: SHORTCUTS as it is by default, once the menus' keys are in */
let baseShortcuts: Record<string, string[]> | null = null;
/** Item L10r: the keys the user set for the app's actions (Preferences > Shortcuts): an action that has an entry in the
 *  user's shortcuts has those keys and none of its own (ShortcutsRegister: the user's file replaces the default of its
 *  actions); the others keep the default. A key a plugin's action has is the plugin's (pluginForShortcut), checked first. */
function applyUserShortcuts(): void {
  if (!baseShortcuts) return;
  for (const key of Object.keys(SHORTCUTS)) delete SHORTCUTS[key];
  for (const [key, codes] of Object.entries(baseShortcuts)) SHORTCUTS[key] = [...codes];
  for (const [code, sequences] of Object.entries(userShortcuts())) {
    if (!COMMANDS[code]) continue;
    for (const codes of Object.values(SHORTCUTS)) {
      const at = codes.indexOf(code);
      if (at >= 0) codes.splice(at, 1);
    }
    for (const key of sequencesOf(sequences)) (SHORTCUTS[key] ??= []).push(code);
  }
  for (const key of Object.keys(SHORTCUTS)) if (!SHORTCUTS[key].length) delete SHORTCUTS[key];
}
/** Item L10r: Preferences > Shortcuts' actions (UiActionsRegister's list, here the ones that run): the title, as the
 *  menus and the toolbars have it, and the keys the action has by default, then the plugins' actions (no key) */
async function shortcutRows(): Promise<ShortcutRow[]> {
  const menus = await loadMenus();
  const titles = new Map<string, string>();
  const take = (list: (MenuEntry | 0)[]) => {
    for (const entry of list) {
      if (!entry) continue;
      if (Array.isArray(entry.sub)) take(entry.sub);
      else if (!titles.has(entry.c)) titles.set(entry.c, plain(menuTitle(entry)));
    }
  };
  take([...menus, ...(playbackSettingsData ?? []), ...(noteInputMenus ?? []), ...Object.values(contextMenuData ?? {})]);
  const keys = new Map<string, string[]>();
  for (const [key, codes] of Object.entries(baseShortcuts ?? SHORTCUTS)) for (const code of codes) keys.set(code, [...(keys.get(code) ?? []), key]);
  const rows: ShortcutRow[] = [];
  for (const code of Object.keys(COMMANDS)) {
    const title = ACTIONS[code] ? plain(actionTitle(code)) : titles.get(code);
    if (title) rows.push({ code, title, sequence: (keys.get(code) ?? []).join('; ') });
  }
  for (const plugin of allPlugins()) {
    for (const pluginAction of plugin.actions) rows.push({ code: pluginActionCode(plugin.uri, pluginAction.code), title: plain(runTitle(plugin, pluginAction)), sequence: '' });
  }
  return rows;
}

/** The browser's names of keys that Qt's key sequences (shortcuts.xml) name otherwise (item L5j2: the arrows). */
const QT_KEYS: Record<string, string> = {
  ArrowRight: 'Right',
  ArrowLeft: 'Left',
  ArrowUp: 'Up',
  ArrowDown: 'Down',
  PageUp: 'PgUp',
  PageDown: 'PgDown',
  Delete: 'Del',
  Insert: 'Ins',
};

function shortcutOf(event: KeyboardEvent): string {
  let key = event.key === ' ' ? 'Space' : event.key.length === 1 ? event.key.toUpperCase() : (QT_KEYS[event.key] ?? event.key);
  // Item L9r2: Qt's Enter is the number pad's (the real-time advance), and Return the main one
  if (event.key === 'Enter' && event.code !== 'NumpadEnter') key = 'Return';
  // Item L9d: Ctrl+Alt is AltGr on Windows, which types another character on many layouts (Ctrl+Alt+2 is "²" on a
  // Brazilian keyboard); the voices' keys (Ctrl+Alt+1 to 4) are Qt's by the key pressed, so the digit is the key's own
  const digit = /^Digit(\d)$/.exec(event.code);
  if (digit && event.ctrlKey && event.altKey) key = digit[1];
  // (item L9r3: and Ctrl+Alt+-, all the voices on the staff)
  if (event.code === 'Minus' && event.ctrlKey && event.altKey) key = '-';
  // Item L12: and a letter with Ctrl+Alt is the key's own too (Ctrl+Alt+W is "?" on a Brazilian keyboard, measured;
  // Cmd+Option and a letter types an accent on a Mac), as Qt names it: the browser keys' Alt alternative, Ctrl+Alt+L
  const letter = /^Key([A-Z])$/.exec(event.code);
  if (letter && (event.ctrlKey || event.metaKey) && event.altKey) key = letter[1];
  // Item L9r: the intervals' keys are Alt and a digit, with Shift below (Alt+Shift+2 types "@", and Alt and a digit
  // another character on a Mac): the digit is the key's own, and Shift is named
  const altDigit = !!digit && event.altKey && !event.ctrlKey && !event.metaKey;
  if (altDigit) key = digit[1];
  // Item L9r5: the tablature's durations are Shift and a digit (Shift+5 types "%"): the digit is the key's own
  const shiftDigit = !!digit && event.shiftKey && !event.altKey && !event.ctrlKey && !event.metaKey;
  if (shiftDigit) key = digit[1];
  // Item L10d: Shift and the comma or the period (the hairpins, Shift+, and Shift+.) type another character ("<", ">" or
  // ";" and ":"): the key is named by what it types without Shift, as Qt does. Not a letter there (another alphabet),
  // nor the "<" and ">" of the key beside the left Shift
  const shiftPlain = event.shiftKey && !event.altKey && !event.ctrlKey && !event.metaKey && !/^\p{L}$/u.test(event.key);
  const shiftMark = !shiftPlain
    ? ''
    : event.code === 'Comma' || (event.key === '<' && event.code !== 'IntlBackslash')
      ? ','
      : event.code === 'Period' || (event.key === '>' && event.code !== 'IntlBackslash')
        ? '.'
        : // (item L10e: and Shift+- of the lyrics' melisma, which types "_")
          event.code === 'Minus'
          ? '-'
          : '';
  if (shiftMark) key = shiftMark;
  const parts: string[] = [];
  if (event.ctrlKey || event.metaKey) parts.push('Ctrl');
  if (event.altKey) parts.push('Alt');
  // Shift is part of typing + on most keyboards, so it is not named with it.
  if (event.shiftKey && key !== '+' && key.length > 1) parts.push('Shift');
  else if (event.shiftKey && (/^[A-Z]$/.test(key) || altDigit || shiftDigit || shiftMark)) parts.push('Shift');
  parts.push(key);
  return parts.join('+');
}

// Alt pressed and let go by itself goes to the menus (Windows). Item L58b: any other key ends that, seen here on its way down,
// before the text edited keeps it for itself: letting go of Option after Option+Space left the text for the menus. On a Mac,
// where Option writes characters and opens no menu, it never goes to them.
let altAlone = false;
document.addEventListener(
  'keydown',
  (event) => {
    altAlone = event.key === 'Alt' && !APPLE_KEYBOARD && !event.ctrlKey && !event.metaKey && !event.shiftKey;
  },
  true,
);
document.addEventListener('keydown', (event) => {
  if (event.key === 'Alt') return;
  // (item L10g2: a menu opened by the mouse leaves the keyboard on its button; Esc closes it there too)
  if (event.key === 'Escape' && !event.defaultPrevented && menusOpen()) {
    event.preventDefault();
    closeMenus(true);
    return;
  }
  if (event.defaultPrevented || (event.target as HTMLElement).closest?.('.pop, dialog')) return;
  // (item L10c: not the box of the text edited, whose other keys are the shortcuts)
  // (item L10h: a check box, a radio button and a color take no text: Ctrl+Z there is the score's)
  const typing = (event.target as HTMLElement).matches?.('input:not([type="checkbox"], [type="radio"], [type="color"]), textarea') && event.target !== view.textInput;
  // Item L12: in a text box, AltGr (Ctrl+Alt on Windows) and a letter that types another character ("ń") is typing
  if (typing && event.ctrlKey && event.altKey && /^Key[A-Z]$/.test(event.code) && [...event.key].length === 1 && event.key.toUpperCase() !== event.code.slice(3)) return;
  // (Item L9r: Alt and a digit is an interval, not a menu's letter; item L9r3: Alt and a key no menu opens by, as
  // Alt+W, Alt+X and Alt++, is its shortcut)
  if (event.altKey && !event.ctrlKey && !event.metaKey && event.key.length === 1 && !/^Digit\d$/.test(event.code) && !narrow.matches) {
    if (menuData && menuBar.openByMnemonic(event.key)) {
      document.body.classList.add('mnemonics');
      event.preventDefault();
      return;
    }
    if (!SHORTCUTS[shortcutOf(event)] && !pluginForShortcut(shortcutOf(event))) return;
  }
  if (event.key === 'Escape' && narrow.matches && panel && app.dataset.area === 'score') {
    $<HTMLButtonElement>('#panel-close').click();
    return;
  }
  // The "escape" action (NotationActionController::resetState): with a selection, it goes (item L5j)
  // (in note input, it ends the note input: item L3f2). Item L9c: once the actions are used, it is theirs
  // (action://notation/cancel), in turn with them
  const target = event.target as Node;
  const onScore = target === document.body || desk.contains(target) || noteBar.parentElement!.contains(target);
  // Item L9r12: while an element is edited, the keys its editing takes (NotationViewInputController's
  // ShortcutOverride: isEditAllowed) go to it (keyPressEvent: editElement), not to the shortcuts: the arrows but with
  // Alt, Tab and Shift+Tab, and Home on a slur's or a tie's grip
  const grips = selectionShown?.grips;
  if (grips && !typing && current && app.dataset.area === 'score' && (desk.contains(target) || target === document.body)) {
    const arrow = /^Arrow(Left|Right|Up|Down)$/.exec(event.key)?.[1]?.toLowerCase();
    const mods = (event.shiftKey ? 1 : 0) | (event.ctrlKey || event.metaKey ? 2 : 0);
    let key = '';
    if (arrow && !event.altKey) key = arrow;
    else if (event.key === 'Tab' && !event.altKey && !event.ctrlKey && !event.metaKey) key = event.shiftKey ? 'backtab' : 'tab';
    else if (event.key === 'Home' && !mods && !event.altKey && grips.slur && grips.cur >= 0) key = 'home';
    if (key) {
      event.preventDefault();
      closeMenus();
      void noteAction('edit-key', `${key} ${key === 'tab' || key === 'backtab' ? 0 : mods}`);
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      // Item L10d: the editing is over for the keys typed before the engine answers (an arrow typed right after Esc
      // went to the grip)
      if (selectionShown) selectionShown = { ...selectionShown, grips: null };
      void noteAction('action://notation/cancel');
      return;
    }
  }
  if (event.key === 'Escape' && !typing && current && app.dataset.area === 'score' && actionsUsed && onScore) {
    event.preventDefault();
    void noteAction('action://notation/cancel');
    return;
  }
  if (event.key === 'Escape' && !typing && selectionShown && (!selectionShown.none || selectionShown.input) && current && app.dataset.area === 'score') {
    event.preventDefault();
    void selectRequest('selectClear', {});
    return;
  }
  // Item L9r5: a key of the input's drumset writes its drum (NotationViewInputController::tryPercussionShortcut, before
  // the shortcuts): alone the next chord, with Shift added to the chord, with Ctrl+Shift inserted
  const drums = selectionShown?.bar?.drums;
  if (drums && !typing && onScore && current && app.dataset.area === 'score' && !event.altKey) {
    const ctrl = event.ctrlKey || event.metaKey;
    const mode = event.shiftKey ? (ctrl ? 2 : 1) : ctrl ? -1 : 0;
    const digit = /^Digit(\d)$/.exec(event.code)?.[1];
    const key = digit ?? (event.key.length === 1 ? event.key.toUpperCase() : event.key);
    const pitch = drums[key];
    if (mode >= 0 && pitch !== undefined && noteCommand('note-action').enabled!()) {
      event.preventDefault();
      closeMenus();
      void noteAction('note-action', `${pitch} ${mode}`);
      return;
    }
  }
  // Item L12: Ctrl+Alt+N is Ctrl+N, a key the browser keeps in a tab (browserKeys.ts)
  const plain = viaAlt(shortcutOf(event), (key) => !!SHORTCUTS[key]);
  // Item L9r5: a digit of the number pad is Qt's "Num+" key first (the tablature's durations), then the digit's own
  const numpad = /^Numpad\d$/.test(event.code) ? `Num+${plain}` : '';
  const usable = (code: string) => {
    const command = COMMANDS[code];
    // Undo and Redo in a text box are the box's own
    if (typing && code.startsWith('action://notation/')) return false;
    // A notation shortcut works with the score in focus (item L5j2), not in a panel or a text box; item L9c: and on
    // the note input toolbar, as the desktop's startNoteInputAllowed lets it
    if (command.notation && !onScore) return false;
    // Item L9d: on the note input toolbar the arrows up and down are the navigation's (nav-up, nav-down); item L9r5:
    // and the strings'
    if ((PITCH_COMMANDS.includes(code) || code === 'string-above' || code === 'string-below') && noteBar.parentElement!.contains(target)) return false;
    // Item L9r5: the shortcut's context
    if (!shortcutAllowed(command)) return false;
    return !command.enabled || command.enabled();
  };
  /** The first action of a key that is on, by its context's priority */
  const pick = (shortcut: string) => {
    const codes = SHORTCUTS[shortcut];
    if (!codes) return undefined;
    const rank = (code: string) => {
      const ctx = COMMANDS[code].ctx;
      return ctx ? CTX_PRIORITY[ctx] : 2;
    };
    return [...codes].filter((code) => keyRunsAction(code, shortcut)).sort((a, b) => rank(a) - rank(b)).find(usable);
  };
  // Item L10q4: a plugin's shortcut (the user's), with a score open and not in a text box
  const byPlugin = !typing && current ? pluginForShortcut(shortcutOf(event)) : null;
  if (byPlugin) {
    event.preventDefault();
    closeMenus();
    void pluginByShortcut(byPlugin.plugin, byPlugin.action);
    return;
  }
  if (!SHORTCUTS[plain] && !(numpad && SHORTCUTS[numpad])) return;
  // A key without Ctrl or a function key is typing when a text box has focus.
  if (typing && !event.ctrlKey && !event.metaKey && !/^F\d+$/.test(event.key)) return;
  // Space on a button or a tab presses it; it plays from anywhere else, as in MuseScore with the score in focus.
  if (plain === 'Space' && (event.target as HTMLElement).closest?.('button, a, input[type="checkbox"], input[type="radio"], select, summary, [role="tab"], [role="menuitem"]')) return;
  const code = (numpad && pick(numpad)) || pick(plain);
  if (!code) return;
  closeMenus();
  if (code === PASTE && !typing) {
    // Item L9r9: Ctrl+V lets the browser fire its paste event, which brings an image copied in another program; where
    // the browser fires none (no element to paste into), the paste runs as before, after this key
    pasteByKey = true;
    setTimeout(() => {
      if (!pasteByKey) return;
      pasteByKey = false;
      COMMANDS[PASTE].run();
    });
    return;
  }
  event.preventDefault();
  COMMANDS[code].run();
});
const PASTE = 'action://notation/paste';
/** Item L9r9: Ctrl+V was pressed and its paste event has not come yet */
let pasteByKey = false;
// Item L9r9: the browser's paste event (Ctrl+V, or the browser's own Paste): an image copied in another program pastes
// as on the desktop (NotationInteraction::pasteSelection, Score::cmdPaste with hasImage: on each element selected);
// anything else is the paste of before (MuseScore's clipboard, clipboard.ts). A text box or a dialog keeps its own.
document.addEventListener('paste', (event) => {
  const byKey = pasteByKey;
  pasteByKey = false;
  const target = event.target as HTMLElement;
  // Item L10c: into the text edited, another program's text (pasteIntoTextEdit), or the rich text of a copy made here
  if (target === view.textInput) {
    event.preventDefault();
    if (!view.textShown) return;
    const plain = event.clipboardData?.getData('text/plain') ?? '';
    const pasted = noteAction(PASTE, undefined, textPasted(plain));
    // Item L10e: into a lyric, another program's text leaves the clipboard with what is after the syllable taken
    // (pasteIntoTextEdit), written in this gesture
    if (selectionShown?.text?.lyrics) putTextLater(systemTextOf(pasted), plain);
    return;
  }
  if (target.closest?.('.pop, dialog') || target.matches?.('input, textarea, [contenteditable="true"]')) return;
  if (!byKey && !(current && app.dataset.area === 'score' && COMMANDS[PASTE].enabled?.() !== false)) return;
  event.preventDefault();
  const image = systemClipboardCurrent() ? pastedImage(event.clipboardData) : undefined;
  if (!image) {
    COMMANDS[PASTE].run();
    return;
  }
  void imageClipboard(image).then((pasted) => noteAction(PASTE, undefined, pasted ?? ''));
});
document.addEventListener('keyup', (event) => {
  if (event.key !== 'Alt' || !altAlone) return;
  altAlone = false;
  if (menusOpen()) {
    closeMenus(true);
    return;
  }
  event.preventDefault();
  document.body.classList.add('mnemonics');
  if (narrow.matches) $<HTMLButtonElement>('#menu1').focus();
  else if (menuBar.buttons.includes(document.activeElement as HTMLButtonElement)) (document.activeElement as HTMLElement).blur();
  else menuBar.focus(0);
});
document.addEventListener('pointerdown', () => document.body.classList.remove('mnemonics'));

narrow.addEventListener('change', () => {
  closeMenus();
  showPanel();
  resetToolbars();
  // (item L10n: the pages in a column or a row now)
  scoreNavigator?.orientationChanged();
});

// --- What this browser remembers of the visits and of what was put away on Home

/** (the name is older than its use: item L11's guide "Your first score" had it, until item L72 took the guide out. It stays, for
 *  what who already uses the app has in it, and so that what the app keeps stays as the cookie policy lists it) */
const VISIT_STORE = 'leve.guide';
/** `seen`: somebody has been here before; `news` (item L46): the last version whose news was seen; `convertHidden` (item L23i):
 *  Home's band of Convert file was closed; `askHint` (item L48): how many times the search's button said what it is for */
type VisitStore = { seen?: 1; convertHidden?: 1; askHint?: number; news?: string };
function visitStore(): VisitStore {
  try {
    return JSON.parse(localStorage.getItem(VISIT_STORE) ?? '{}') as VisitStore;
  } catch {
    return {};
  }
}
function keepVisitStore(change: VisitStore): void {
  try {
    localStorage.setItem(VISIT_STORE, JSON.stringify({ ...visitStore(), ...change }));
  } catch {
    // no storage here: each visit is the first
  }
}
const noDots = (text: string) => plain(text).replace(/\s*(…|\.\.\.)$/, '');

/** Item L39: the support, over the recent scores and only for who has worked here before; closed, it does not come back */
function placeSupportStrip(): void {
  supportStrip.hidden = !recents.length || stripClosed();
  $('#recent').before(supportStrip);
}

// Item L23i: Home's band of File > Convert file… (convertBand.ts), over everything else under the heading; its cross
// hides it for good, and the function stays in the File menu, where the band's line says it is
const convertBand = $('#convert-band');
async function nameConvertPlace(): Promise<void> {
  const place = `${plain(t('menuFile'))} > ${noDots(await menuEntryTitle('file-convert-to-score'))}`;
  $('#cvb-where').textContent = t('cvbWhere', place);
  $('#cvb-hide').setAttribute('aria-label', t('cvbHide', place));
  $('#cvb-hide').title = t('cvbHide', place);
}
// (item L23j: the way from YouTube, by what this device can do: record a tab, or only a file)
$('#cvb-yt').textContent = t(tabRecording() === 'no' ? 'cvbYtPhone' : 'cvbYt');
convertBand.hidden = !!visitStore().convertHidden;
$('#cvb-go').addEventListener('click', () => openConvert());
$('#cvb-hide').addEventListener('click', () => {
  keepVisitStore({ convertHidden: 1 });
  convertBand.hidden = true;
  $('#new-score').focus();
});
convertBandShow = startConvertBand(convertBand, { photo: t('cvbPhoto'), pdf: t('cvbPdf'), audio: t('cvbAudio'), score: t('cvbScore') }, () => openConvert());

// --- Item L46: what is new in each version (news/): the bar's number and Help > What's new open the page, and the popup comes
// by itself once for each version, over a Home where nothing was done yet; otherwise it waits for the next visit.

async function openNews(): Promise<void> {
  const { makeNewsPage } = await first('news', () => import('./news/newsView'));
  makeNewsPage($('#home'));
  keepVisitStore({ news: MELODRAFT_VERSION });
  if (app.dataset.area !== 'home') setArea('home');
  showHomePage('news');
  $('[data-home="news"] h1').focus();
}
const catalog = $<HTMLButtonElement>('#catalog');
catalog.textContent = CATALOG_NUMBER;
catalog.title = t('newsMenu');
catalog.setAttribute('aria-label', `${CATALOG_NUMBER}: ${t('newsMenu')}`);
catalog.addEventListener('click', () => void openNews());

/** (not by itself in a browser driven by a test that does not ask for it) */
const newsByItself = !navigator.webdriver || !!localStorage.getItem('leve.newsTest');
/** Nothing else on the screen, nor on its way: another notice or window, the question about Google Analytics, a score */
const newsMayOpen = (): boolean =>
  !busySince() && app.dataset.area === 'home' && !current && !creating && location.origin !== OLD_ADDRESS && $('#notice').hidden && !document.querySelector('dialog[open], #consent:not([hidden])');
async function offerNews(): Promise<void> {
  const before = visitStore().news;
  if (!newsDue(before) || !newsMayOpen()) return;
  const { showNews } = await ahead(() => import('./news/newsView'));
  if (!newsMayOpen()) return;
  keepVisitStore({ news: MELODRAFT_VERSION });
  // (a browser that keeps nothing would show it at every visit)
  if (visitStore().news !== MELODRAFT_VERSION) return;
  showNews({ all: () => void openNews(), interrupted: () => keepVisitStore({ news: before }) });
}

// --- Start

void ahead(loadMenus).catch(() => {});
looksAgain();
showPanel();
showZoom();
showOrientation();
setAreaButtons();
// (item L10s: the workspace the last visit left in, with its layout)
workspaces.start();
/** Whether somebody has worked here before this visit */
const returning = renderRecent().then(() => {
  const been = !!visitStore().seen || recents.length > 0;
  // (item L46: to who comes for the first time nothing is new, nor at the next visit)
  if (!visitStore().seen) keepVisitStore(been ? { seen: 1 } : { seen: 1, news: MELODRAFT_VERSION });
  return been;
});
// Item L17 of docs/LEVE.md: the question about Google Analytics, at app.melodraft.com alone
startConsent({ heading: $('#home [data-home="scores"] .hd'), links: $('#home [data-home="scores"] .fine-links'), next: $('#new-score') });
// Item L16 of docs/LEVE.md: at the old address, the notice that the app moved, with what this browser keeps to take along
if (location.origin === OLD_ADDRESS) {
  void import('./moving').then(({ showMoveNotice }) =>
    showMoveNotice({
      heading: $('#home [data-home="scores"] .hd'),
      links: $('#home [data-home="scores"] .fine-links'),
      openLabel: t('openOther'),
      keep: async () => {
        workspaces.save();
        await switching;
        const open = inEngineScore();
        if (open) await autosaveScore(open);
        return scores.filter((score) => score.needSave && score.autoSig !== autoSigOf(score)).map((score) => score.title);
      },
      download: (name, bytes) => void loadSaving().then(({ download }) => download(name, bytes, 'application/octet-stream')),
    }),
  );
}
// What saving needs, ready before the first Ctrl+S (the browser's save dialog wants it soon after the key), and what keeps
// a copy of the changes: in a page left open while a new version is published, both go on working (item L29).
setTimeout(() => void ahead(() => Promise.all([loadSaving(), loadAutosave(), loadCopyNotice(), loadSaveStage()])).catch(() => {}), 1500);

// For the browser test and tools/leve/measure-app.mjs: what the worker downloaded, how much memory the engine has,
// and the playback state.
Object.assign(window, {
  leveStats: () => engine.request('stats', {}),
  levePlayState: () => engine.request('playState', {}),
  leveDrawStats: () => view.drawStats(),
  leveAudioHeap: () => audio?.heapBytes() ?? Promise.resolve(0),
  leveAudioPeak: () => audio?.peak() ?? 0,
  // Item L5v: lets the audio engine go now, as a minute without playing does; true when it went.
  leveReleaseAudio: () => releaseAudio(),
  // Item L7e: the tab shown as the engine has it: each page's draw commands, of the notation shown and of the score
  // itself, and the .mscz Save writes (base64), to compare a tab that comes back with itself before.
  leveDump: async () => {
    const score = await currentInEngine();
    const shown: string[] = [];
    // (item L10i10: through loadPage, which keeps the fonts the worker sends once only: a font first used by a change,
    // sent with a page here, was lost, and the score drew that text in boxes until it was opened again)
    for (let index = 0; index < score.sizes.length; index += 1) shown.push(JSON.stringify(await loadPage(index)));
    const [count] = (await engine.request('exportBegin', { notations: [-1] })).pageCounts;
    const main: string[] = [];
    for (let index = 0; index < count; index += 1) main.push(JSON.stringify(await loadPage(index, -1)));
    // (item L10m2: as an export, in the page view, and then back in its own view mode)
    await engine.request('exportEnd', {});
    const [file] = (await engine.request('write', { format: 'mscz', name: 'dump' })).files;
    let mscz = '';
    for (let at = 0; at < file.bytes.length; at += 0x8000) mscz += String.fromCharCode(...file.bytes.subarray(at, at + 0x8000));
    return { shown, main, mscz: btoa(mscz) };
  },
  // Item L7e: the engine lets go every score it keeps besides the one shown, which then open again from their files
  // with their changes done again when their tabs come back, as before (the browser test compares the two ways).
  leveDropKept: async () => {
    await switching;
    for (const key of [...engineKept]) heldByEngine((await engine.request('drop', { key })).held);
  },
  // Item L23x: what a script of the plugins' interface answers about the score shown (where fitSystems.ts laid it out)
  leveAsk: (source: string) => askScore(source),
  // Item L9r2: a command run as its button or menu item runs it, for the actions without a key whose buttons the
  // toolbar hides (rhythm, real-time and insert), for tools/leve/check-note-input-app.mjs
  leveCommand: (code: string) => {
    const command = COMMANDS[code];
    if (!command || command.enabled?.() === false) return false;
    command.run();
    return true;
  },
  // Item L10g8: the element selected on the screen (client pixels, its drag picture's rectangle), null without one, for the browser test
  leveSelectionBox: async () => {
    // (the element selected: the rectangle of its picture, leve_action_drag_picture, on the window)
    const picture = await engine.request('dragPicture', {}).catch(() => null);
    if (!picture) return null;
    const [x, y, width, height] = picture.rect;
    const a = view.clientPoint(picture.index, x, y);
    const b = view.clientPoint(picture.index, x + width, y + height);
    return a && b ? { x: a.x, y: a.y, width: b.x - a.x, height: b.y - a.y } : null;
  },
  // Item L5r2: whether a command's menu item is checked (null for one that is never), for check-midi-input-app.mjs
  leveCommandChecked: (code: string) => COMMANDS[code]?.checked?.() ?? null,
  // Item L9k: the piano keyboard's key `key` (where to press it, null when not shown) and what it marks, for
  // tools/leve/check-piano-keyboard-app.mjs
  levePianoKey: (key: number) => piano?.keyPoint(key) ?? null,
  levePianoOverview: (key: number) => piano?.overviewPoint(key) ?? null,
  levePianoState: () => piano?.state() ?? null,
  // Item L10n2: where to press the Timeline (a measure of a staff, a value by its text, the Measures row) and what it
  // shows, for the browser test
  leveTimelinePoint: (target: Parameters<import('./timeline').Timeline['pointOf']>[0]) => scoreTimeline?.pointOf(target) ?? null,
  leveTimelineState: () => scoreTimeline?.state() ?? null,
  // Item L9k2: the shadow note shown now (its page, where its notehead is, its draw commands) and the point of the
  // window at its notehead, null when none is, for tools/leve/check-piano-keyboard-app.mjs
  leveShadow: () => {
    const shadow = shadowShown;
    if (!shadow?.at) return null;
    return { index: shadow.index, at: shadow.at, drawn: JSON.stringify(shadow.page), point: view.clientPoint(shadow.index, shadow.at[0], shadow.at[1]) };
  },
  // Item L9r20: the Percussion panel's notation previews drawn now, for tools/leve/check-percussion-preview.mjs
  levePercussionPreviews: () => percussion?.drawnPreviews() ?? [],
  // Item L10r3: the auto save's turn now, for the browser test (the timer's least interval is a minute)
  leveAutosaveNow: () => autosaveTick(),
  // Item L9c: once every key pressed so far has its answer (the actions, the selection's requests and the tab
  // switches), for tools/leve/check-note-input-app.mjs
  leveIdle: async () => {
    for (;;) {
      const queues = [selectionQueue, switching];
      await Promise.all(queues);
      if (queues[0] === selectionQueue && queues[1] === switching) return;
    }
  },
});

// Item L84c: a service has its ids: where to save and to open from
if (withCloud) void ahead(loadCloud).catch(() => {});

// Item L10r3: auto save runs from the start, and the copies the last visit left are offered once the engine is up
scheduleAutosave();
void ready.then(
  async () => {
    if (await offerRestore()) await reopenCloud().catch(() => {});
    // (item L46: after the first screen, and only when nothing was left to offer or do)
    if (newsByItself && (await returning)) await offerNews().catch(() => {});
  },
  () => {},
);
