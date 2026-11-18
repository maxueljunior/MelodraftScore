// Writing files on the user's device (item L6a of docs/LEVE.md): File > Save, Save as, Save a copy, and the Export
// dialog. Where the browser has the File System Access API (Chrome, Edge), the user picks the place and the name in
// the browser's own save dialog, and Save writes to the same file again later; elsewhere (Firefox, Safari) the file
// is downloaded, and the page says so. The prototype made the same choice (docs/PARIDADE.md, items 2a, 2c and 2g).
import { button, makeDialog } from './dialog';
import { lang, t } from './i18n';
import { VIDEO_RESOLUTIONS, type AudioFormat, type VideoOptions, type VideoResolution, type WriteFormat, type WrittenFile } from './protocol';
import { mscVersionOf } from './scoreVersion';

export { mscVersionOf };

interface PickerType {
  description: string;
  accept: Record<string, string[]>;
}
interface Pickers {
  showSaveFilePicker?(options: {
    suggestedName?: string;
    id?: string;
    startIn?: FileSystemHandle;
    types?: PickerType[];
    excludeAcceptAllOption?: boolean;
  }): Promise<FileSystemFileHandle>;
  showDirectoryPicker?(options: { id?: string; mode?: 'read' | 'readwrite'; startIn?: FileSystemHandle }): Promise<FileSystemDirectoryHandle>;
}
const pickers = window as unknown as Pickers;

/** Whether the browser lets the page ask where to save (else files are downloaded). */
export const canPickFile = () => typeof pickers.showSaveFilePicker === 'function';
/** Whether it can write a folder (MuseScore's "Uncompressed MuseScore folder"). */
export const canPickFolder = () => canPickFile() && typeof pickers.showDirectoryPicker === 'function';

/** A kind of file, for the browser's save dialog and for a download. */
export interface FileKind {
  description: string;
  mime: string;
  suffix: string;
}

export type Picked = { handle: FileSystemFileHandle } | 'cancel' | 'download';

/** Asks where to save, in the browser's save dialog. "download" when the browser has no such dialog or refuses it
 *  (for instance when the click that asked for it is too long ago). It starts next to `startIn` when the page has
 *  the score's file (the desktop's dialog starts next to the score: defaultSavingFilePath), else where the last file
 *  of this `id` was saved. */
export async function pickFile(suggestedName: string, kinds: FileKind[], id: string, startIn?: FileSystemHandle): Promise<Picked> {
  if (!canPickFile()) return 'download';
  try {
    const handle = await pickers.showSaveFilePicker!({
      suggestedName,
      id,
      ...(startIn ? { startIn } : {}),
      excludeAcceptAllOption: true,
      types: kinds.map((kind) => ({ description: kind.description, accept: { [kind.mime]: [`.${kind.suffix}`] } })),
    });
    return { handle };
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return 'cancel';
    console.warn('the save dialog was refused, downloading instead:', error);
    return 'download';
  }
}

export async function writeFile(handle: FileSystemFileHandle, bytes: Uint8Array): Promise<void> {
  const writable = await handle.createWritable();
  await writable.write(bytes as Uint8Array<ArrayBuffer>);
  await writable.close();
}

export function download(name: string, bytes: Uint8Array, mime: string): void {
  const url = URL.createObjectURL(new Blob([bytes as Uint8Array<ArrayBuffer>], { type: mime }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.hidden = true;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

/** Asks for a folder. The browser wants a click for it; when the one that started the save is used up, a small
 *  dialog asks for another. null when the user cancels. */
export async function pickFolder(question: string, startIn?: FileSystemHandle): Promise<FileSystemDirectoryHandle | null> {
  const ask = () => pickers.showDirectoryPicker!({ id: 'notavia-save', mode: 'readwrite', ...(startIn ? { startIn } : {}) });
  try {
    return await ask();
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return null;
  }
  return new Promise((resolve) => {
    const dialog = makeDialog('ask-dlg', t('chooseFolder').replace(/…$/, ''));
    const text = document.createElement('p');
    text.className = 'dlg-text';
    text.textContent = question;
    dialog.body.append(text);
    const go = button(t('chooseFolder'), 'btn primary');
    let picked: FileSystemDirectoryHandle | null = null;
    go.addEventListener('click', async () => {
      try {
        picked = await ask();
        dialog.el.close();
      } catch (error) {
        if (!(error instanceof DOMException && error.name === 'AbortError')) dialog.el.close();
      }
    });
    dialog.foot.append(dialog.cancel, go);
    dialog.el.addEventListener('close', () => {
      dialog.el.remove();
      resolve(picked);
    });
    document.body.append(dialog.el);
    dialog.el.showModal();
    go.focus();
  });
}

/** Writes a folder the engine made ("Song/Song.mscx", "Song/score_style.mss", ...) into `parent`, and gives the
 *  score's folder. */
export async function writeFolder(parent: FileSystemDirectoryHandle, files: WrittenFile[]): Promise<FileSystemDirectoryHandle> {
  const dir = await parent.getDirectoryHandle(files[0].path.split('/')[0], { create: true });
  await writeIntoFolder(dir, files);
  return dir;
}

/** Writes a folder the engine made into the score's folder, as the desktop app saves one (NotationProject::doSave,
 *  for Save and Save as): each entry at the top that the engine wrote (a file, or a folder such as Excerpts) takes
 *  the place of the one there, and what it did not write stays. */
export async function writeIntoFolder(folder: FileSystemDirectoryHandle, files: WrittenFile[]): Promise<void> {
  const inside = files.map((file) => ({ parts: file.path.split('/').slice(1), bytes: file.bytes }));
  for (const top of new Set(inside.map((file) => file.parts[0]))) await folder.removeEntry(top, { recursive: true }).catch(() => {});
  for (const file of inside) {
    let dir = folder;
    for (const part of file.parts.slice(0, -1)) dir = await dir.getDirectoryHandle(part, { create: true });
    await writeFile(await dir.getFileHandle(file.parts[file.parts.length - 1], { create: true }), file.bytes);
  }
}

/** Asks the browser to let the page write in a folder or a file it was given to read (the folder of a score opened
 *  from one, a file opened with the browser's open dialog or from the recent list). It asks the user, during the key
 *  press or click that saves. */
export async function allowWriting(target: FileSystemHandle): Promise<boolean> {
  const handle = target as unknown as {
    queryPermission?(o: { mode: 'readwrite' }): Promise<PermissionState>;
    requestPermission?(o: { mode: 'readwrite' }): Promise<PermissionState>;
  };
  if (!handle.requestPermission) return true;
  if ((await handle.queryPermission?.({ mode: 'readwrite' })) === 'granted') return true;
  return (await handle.requestPermission({ mode: 'readwrite' })) === 'granted';
}

/** The score's file as it was opened (with the browser's open dialog, or from the recent list, which keeps it). */
export interface OpenedFile {
  handle: FileSystemFileHandle;
  size: number;
  modified: number;
}

/** Whether File > Save of a score opened from a .mscz writes into that file, as the desktop app does
 *  (ProjectActionsController::saveProject: an existing project is saved where it is). Not a score saved before
 *  MuseScore 4, which the desktop treats as imported and asks where (NotationProject::load), nor a file changed or
 *  gone on the device since it was opened: a recent score opens from the copy the list kept, and writing over a
 *  newer file would lose it. The browser is asked for leave to write; a refusal is an error. */
export async function savesInPlace(opened: OpenedFile, bytes: ArrayBuffer, name: string): Promise<boolean> {
  if ((await mscVersionOf(new Uint8Array(bytes), name)) < 400) return false;
  if (!(await allowWriting(opened.handle))) throw new Error(t('fileRefused', opened.handle.name));
  const now = await opened.handle.getFile().catch(() => null);
  return Boolean(now && now.size === opened.size && now.lastModified === opened.modified);
}

/** When a file was last changed on the device, after the page wrote it (what the recent list keeps). */
export const changedAt = async (handle: FileSystemFileHandle): Promise<number> => (await handle.getFile().catch(() => null))?.lastModified ?? Date.now();

// --- File > Export

/** What the export writes: the engine's formats, PDF and SVG (drawn by the worker from the pages, item L6b), PNG
 *  (drawn by the page itself), the audio formats (written by the audio engine, item L6c) and the MP4 video (item L6g). */
export type ExportFormat = WriteFormat | 'png' | AudioFormat | 'mp4';
const AUDIO_FORMATS: readonly string[] = ['mp3', 'wav', 'ogg', 'flac', 'aac'];
const isAudio = (format: ExportFormat | undefined): format is AudioFormat => AUDIO_FORMATS.includes(format ?? '');

interface Format {
  id: string;
  /** MuseScore's name for it (ExportDialogModel), and its translation. */
  en: string;
  pt?: string;
  /** What is written; formats without it are listed and switched off, as elsewhere in the app. */
  write?: ExportFormat;
  /** The browser's save dialog's description of the file type, and its MIME type. */
  files?: [string, string, string];
  settings?: 'musicxml' | 'midi' | 'pdf' | 'png' | 'svg' | 'audio' | 'video' | 'mei' | 'mnx' | 'lrc';
  /** One file per page (the writer's UnitType::PER_PAGE). */
  perPage?: boolean;
  subtypes?: Format[];
}

const MUSICXML_FILES: [string, string] = ['Uncompressed MusicXML files', 'Arquivo MusicXML descomprimido'];
/** The list of MuseScore Studio 4.7.6's Export dialog (ExportDialogModel's constructor), in its order. */
const FORMATS: Format[] = [
  { id: 'pdf', en: 'PDF file', pt: 'Arquivo PDF', write: 'pdf', files: ['PDF files', 'Arquivos PDF', 'application/pdf'], settings: 'pdf' },
  { id: 'png', en: 'PNG images', pt: 'Imagens PNG', write: 'png', files: ['PNG images', 'Imagens PNG', 'image/png'], settings: 'png', perPage: true },
  { id: 'svg', en: 'SVG images', pt: 'Imagens SVG', write: 'svg', files: ['SVG images', 'Imagens SVG', 'image/svg+xml'], settings: 'svg', perPage: true },
  { id: 'mp3', en: 'MP3 audio', pt: 'Áudio MP3', write: 'mp3', files: ['MP3 audio files', 'Arquivos de áudio MP3', 'audio/mpeg'], settings: 'audio' },
  { id: 'wav', en: 'WAV audio', pt: 'Áudio WAV', write: 'wav', files: ['WAV audio files', 'Arquivos de áudio WAV', 'audio/wav'], settings: 'audio' },
  { id: 'ogg', en: 'OGG audio', pt: 'Áudio OGG', write: 'ogg', files: ['OGG audio files', 'Arquivos de áudio OGG', 'audio/ogg'], settings: 'audio' },
  { id: 'flac', en: 'FLAC audio', pt: 'Áudio FLAC', write: 'flac', files: ['FLAC audio files', 'Arquivos de áudio FLAC', 'audio/flac'], settings: 'audio' },
  { id: 'aac', en: 'AAC audio', write: 'aac', files: ['AAC audio files', 'AAC audio files', 'audio/aac'], settings: 'audio' },
  // "MP4 video" is both its name and its files' in the desktop (no translation there)
  { id: 'mp4', en: 'MP4 video', write: 'mp4', files: ['MP4 video', 'MP4 video', 'video/mp4'], settings: 'video' },
  { id: 'mid', en: 'MIDI file', pt: 'Arquivo MIDI', write: 'mid', files: ['MIDI files', 'Arquivos MIDI', 'audio/midi'], settings: 'midi' },
  {
    id: 'musicxml',
    en: 'MusicXML',
    settings: 'musicxml',
    subtypes: [
      { id: 'mxl', en: 'Compressed (*.mxl)', pt: 'Compactado (*.mxl)', write: 'mxl', files: ['Compressed MusicXML files', 'Arquivo MusicXML comprimido', 'application/vnd.recordare.musicxml'] },
      { id: 'musicxml', en: 'Uncompressed (*.musicxml)', pt: 'Descompactado (*.musicxml)', write: 'musicxml', files: [...MUSICXML_FILES, 'application/vnd.recordare.musicxml+xml'] },
      { id: 'xml', en: 'Uncompressed (outdated) (*.xml)', pt: 'Descompactado (obsoleto) (*.xml)', write: 'xml', files: [...MUSICXML_FILES, 'application/xml'] },
    ],
  },
  { id: 'brf', en: 'Braille (basic bar-over-bar)', pt: 'Braille (básico compasso sobre compasso)', write: 'brf', files: ['Braille files', 'Arquivos em Braille', 'text/plain'] },
  { id: 'mei', en: 'MEI', write: 'mei', files: ['MEI files', 'Arquivos MEI', 'application/xml'], settings: 'mei' },
  { id: 'mnx', en: 'MNX (experimental)', write: 'mnx', files: ['MNX files (experimental)', 'MNX files (experimental)', 'application/json'], settings: 'mnx' },
  { id: 'lrc', en: 'LRC file', write: 'lrc', files: ['LRC files', 'LRC files', 'text/plain'], settings: 'lrc' },
];
const nameOf = (format: Format) => (lang === 'pt' && format.pt) || format.en;

/** The export dialog's choices. The desktop keeps them in its settings; here in this browser. MusicXML's "Layout"
 *  is kept as the desktop keeps it: whether to export the layout, and which breaks (0 all, 1 manual, 2 none). */
interface Choices {
  format: string;
  subtype: string;
  layout: [number, number];
  midi: [number, number];
  /** PDF and PNG: resolution in dpi, transparent background, grayscale (1 or 0). SVG: transparent background,
   *  Illustrator's masking compatibility. */
  pdf: [number, number, number];
  png: [number, number, number];
  svg: [number, number];
  /** The audio formats (AudioExportConfiguration): sample rate (all but OGG), MP3 and AAC's bit rate in kbit/s, and
   *  the sample format of WAV and of FLAC (AudioSampleFormat: 1 16-bit, 2 24-bit, 3 32-bit float). */
  audio: [rate: number, bitRate: number, wav: number, flac: number];
  /** MEI: include page and system breaks, use MuseScore's element IDs. LRC: the enhanced format. MNX: the JSON
   *  indent (-1 for no line breaks), export beams, export rest positions. (1 or 0) */
  mei: [number, number];
  lrc: [number];
  mnx: [number, number, number];
  /** MP4 video (VideoExportConfiguration): the resolution, and the view mode (0 "Use page layout", 1 "Reflow to fit
   *  video resolution"). Its sound takes the audio formats' sample rate and bit rate (AacWriter). */
  video: [resolution: VideoResolution, viewMode: number];
}
/** AudioExportConfiguration's choices: sample rates, MP3 bit rates, and WAV's and FLAC's sample formats. */
const SAMPLE_RATES = [32000, 44100, 48000];
const BIT_RATES = [32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
const SAMPLE_FORMATS: Record<'wav' | 'flac', [number, 'int16' | 'int24' | 'float32'][]> = {
  wav: [[1, 'int16'], [2, 'int24'], [3, 'float32']],
  flac: [[1, 'int16'], [2, 'int24']],
};
/** The desktop's resolutions (ImagesExportConfiguration: mu::engraving::DPI, 1200, for both) and their limits
 *  (PdfSettingsPage.qml, PngSettingsPage.qml). */
const RESOLUTION = { pdf: [72, 2400], png: [32, 5000] } as const;
const STORE = 'leve.export';
function loadChoices(): Choices {
  // MuseScore opens on the first format, PDF. Every option starts as the desktop's default (midiconfiguration.cpp,
  // musicxmlconfiguration.cpp, imagesexportconfiguration.cpp).
  // The audio formats: 44100 Hz, 128 kbit/s, WAV in 32-bit float and FLAC in 16-bit (audioexportconfiguration.cpp).
  const choices: Choices = {
    format: 'pdf',
    subtype: 'mxl',
    layout: [1, 0],
    midi: [1, 1],
    pdf: [1200, 0, 0],
    png: [1200, 0, 0],
    svg: [0, 0],
    audio: [44100, 128, 3, 1],
    // meiconfiguration.cpp, lyricsexportconfiguration.cpp, mnxconfiguration.cpp
    mei: [1, 0],
    lrc: [1],
    mnx: [4, 1, 0],
    // videoexportconfiguration.cpp: 1080p, ViewMode::PageFull
    video: ['1080p', 0],
  };
  try {
    Object.assign(choices, JSON.parse(localStorage.getItem(STORE) ?? '{}'));
  } catch {
    // no storage: the defaults
  }
  return choices;
}
function saveChoices(choices: Choices): void {
  try {
    localStorage.setItem(STORE, JSON.stringify(choices));
  } catch {
    // no storage: kept for this visit only
  }
}

const LAYOUTS: [string, string, (c: Choices) => boolean, (c: Choices) => void][] = [
  ['All layout', 'Todos os layouts', (c) => c.layout[0] === 1, (c) => (c.layout = [1, c.layout[1]])],
  ['System and page breaks', 'Quebras de sistema e de página', (c) => c.layout[0] === 0 && c.layout[1] === 0, (c) => (c.layout = [0, 0])],
  ['Manually added system and page breaks only', 'Apenas quebras de sistema e de páginas adicionadas manualmente', (c) => c.layout[0] === 0 && c.layout[1] === 1, (c) => (c.layout = [0, 1])],
  ['No system or page breaks', 'Sem quebras de sistema e páginas', (c) => c.layout[0] === 0 && c.layout[1] === 2, (c) => (c.layout = [0, 2])],
];

export interface ExportHost {
  /** The score the export is for: its name without the suffix. */
  title(): string | null;
  /** How many pages it has. */
  pageCount(): number;
  /** The name of the part shown (item L7), '' for the score: the export still writes the main score. */
  partShown?(): string;
  /** Writes it; a format with a file per page gives them in order, named "<title>-1.png" and so on. */
  write(format: WriteFormat | 'png', options: number[]): Promise<WrittenFile[]>;
  /** Writes an audio format: `options` are [sample rate, sample format, bit rate]. The sound gets ready first if it
   *  has not (the first Play does the same). */
  writeAudio(format: AudioFormat, options: [number, number, number], progress: ExportProgress): Promise<WrittenFile[]>;
  /** Writes the MP4 video, its sound with `audio` [sample rate, bit rate]; null when cancelled or the sound did not
   *  start. */
  writeVideo(options: VideoOptions, audio: [number, number], progress: ExportProgress): Promise<WrittenFile[] | null>;
  tell(text: string): void;
}

type Answer = 'replace' | 'replaceAll' | 'skip' | 'skipAll';
/** The desktop's question for a file of an export of several that is already there (ExportProjectScenario). */
function askReplace(name: string): Promise<Answer> {
  return new Promise((resolve) => {
    const dialog = makeDialog('replace-dlg', t('fileExists'));
    const text = document.createElement('p');
    text.className = 'dlg-text';
    text.textContent = t('fileExistsAsk', name);
    dialog.body.append(text);
    let answer: Answer = 'skip';
    const choices: [Answer, string][] = [['replace', t('replace')], ['replaceAll', t('replaceAll')], ['skip', t('skip')], ['skipAll', t('skipAll')]];
    const buttons = choices.map(([value, label]) => {
      const b = button(label, value === 'replace' ? 'btn primary' : 'btn');
      b.addEventListener('click', () => {
        answer = value;
        dialog.el.close();
      });
      return b;
    });
    dialog.foot.append(...buttons);
    dialog.el.addEventListener('close', () => {
      dialog.el.remove();
      resolve(answer);
    });
    document.body.append(dialog.el);
    dialog.el.showModal();
    buttons[0].focus();
  });
}

/** Writes an export's files into a folder, asking before one replaces a file there. Returns how many it wrote. */
async function writeInto(folder: FileSystemDirectoryHandle, files: WrittenFile[]): Promise<number> {
  let policy: Answer | null = null;
  let written = 0;
  for (const file of files) {
    const there = await folder.getFileHandle(file.path).then(
      () => true,
      () => false,
    );
    if (there && policy !== 'replaceAll') {
      const answer: Answer = policy === 'skipAll' ? 'skip' : await askReplace(file.path);
      if (answer === 'replaceAll' || answer === 'skipAll') policy = answer;
      if (answer === 'skip' || answer === 'skipAll') continue;
    }
    await writeFile(await folder.getFileHandle(file.path, { create: true }), file.bytes);
    written += 1;
  }
  return written;
}

/** The progress of an audio export (the desktop's "Exporting audio…" dialog, with its bar and Cancel). */
export interface ExportProgress {
  /** From 0 to 1, or null while it cannot say (the sound getting ready), with what it does. */
  update(fraction: number | null, text?: string): void;
  readonly cancelled: boolean;
  /** Called when the user cancels. */
  onCancel: (() => void) | null;
}

function openProgress(title: string): ExportProgress & { close(): void } {
  const dialog = makeDialog('progress-dlg', title);
  const text = document.createElement('p');
  text.className = 'dlg-text';
  text.id = 'progress-dlg-text';
  // A bar of the app's own (a native <progress> cannot be drawn alike in every browser), as a progressbar to
  // assistive technology: no value while it cannot say how far it is.
  const bar = document.createElement('div');
  bar.className = 'dlg-progress';
  bar.setAttribute('role', 'progressbar');
  bar.setAttribute('aria-labelledby', 'progress-dlg-title');
  bar.setAttribute('aria-describedby', 'progress-dlg-text');
  bar.setAttribute('aria-valuemin', '0');
  bar.setAttribute('aria-valuemax', '100');
  const fill = document.createElement('span');
  bar.append(fill);
  dialog.body.append(text, bar);
  dialog.foot.append(dialog.cancel);
  const progress = {
    cancelled: false,
    onCancel: null as (() => void) | null,
    update(fraction: number | null, words?: string) {
      if (words !== undefined) text.textContent = words;
      if (fraction === null) {
        bar.removeAttribute('aria-valuenow');
        bar.dataset.busy = '';
        fill.style.width = '';
      } else {
        const percent = Math.round(Math.min(1, Math.max(0, fraction)) * 100);
        bar.setAttribute('aria-valuenow', String(percent));
        delete bar.dataset.busy;
        fill.style.width = `${percent}%`;
      }
    },
    close() {
      if (dialog.el.open) {
        closing = true;
        dialog.el.close();
      }
    },
  };
  let closing = false;
  // Esc, the cross and Cancel all cancel (as the desktop's Cancel); closing it when the export is done does not.
  dialog.el.addEventListener('close', () => {
    dialog.el.remove();
    if (closing) return;
    progress.cancelled = true;
    progress.onCancel?.();
  });
  document.body.append(dialog.el);
  dialog.el.showModal();
  dialog.cancel.focus();
  return progress;
}

/** Opens File > Export for the open score. The keyboard goes back to `opener` when it closes. */
export function openExport(host: ExportHost, opener: HTMLElement | null): void {
  const title = host.title();
  if (!title || document.getElementById('export-dlg')) return;
  const choices = loadChoices();
  const dialog = makeDialog('export-dlg', t('exportTitle'));
  dialog.el.classList.add('dlg-export');

  // Select parts to export: the main score; the parts come with item L7b.
  const parts = document.createElement('section');
  parts.className = 'dlg-sec';
  parts.setAttribute('aria-labelledby', 'export-parts');
  const partsHead = document.createElement('div');
  partsHead.className = 'dlg-sec-head';
  const partsTitle = document.createElement('h3');
  partsTitle.id = 'export-parts';
  partsTitle.textContent = t('selectParts');
  partsHead.append(partsTitle);
  const list = document.createElement('div');
  list.className = 'dlg-list';
  const check = (text: string, checked: boolean, off = false) => {
    const label = document.createElement('label');
    label.className = 'dlg-check';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = checked;
    input.disabled = off;
    const span = document.createElement('span');
    span.textContent = text;
    label.append(input, span);
    return { label, input, span };
  };
  const main = check(t('mainScore'), true);
  const others = check(t('partsLabel'), false, true);
  const notYet = document.createElement('small');
  notYet.textContent = t('notYet');
  others.span.append(notYet);
  others.label.setAttribute('aria-disabled', 'true');
  list.append(main.label, others.label);
  // A part is shown: say that what is written is the main score (the desktop would select the part shown).
  const shownPart = host.partShown?.() ?? '';
  if (shownPart) {
    const note = document.createElement('p');
    note.className = 'dlg-text';
    note.textContent = t('exportMainNotPart', shownPart);
    list.append(note);
  }
  const all = button(t('selectAll'), 'b link');
  const none = button(t('clearSelection'), 'b link');
  const selectRow = document.createElement('div');
  selectRow.className = 'dlg-row';
  selectRow.append(all, none);
  parts.append(partsHead, list, selectRow);

  // Export settings: Format, File type and the format's own page.
  const set = document.createElement('section');
  set.className = 'dlg-sec';
  set.setAttribute('aria-labelledby', 'export-settings');
  const setTitle = document.createElement('h3');
  setTitle.id = 'export-settings';
  setTitle.textContent = t('exportSettings');
  const field = (labelText: string, control: HTMLElement) => {
    const label = document.createElement('label');
    label.className = 'dlg-field';
    const span = document.createElement('span');
    span.textContent = labelText;
    label.append(span, control);
    return label;
  };
  const formatBox = document.createElement('select');
  formatBox.id = 'export-format';
  for (const format of FORMATS) {
    const ready = !!(format.write || format.subtypes?.some((s) => s.write));
    const option = new Option(ready ? nameOf(format) : `${nameOf(format)} (${t('notYet')})`, format.id);
    option.disabled = !ready;
    formatBox.add(option);
  }
  const subtypeBox = document.createElement('select');
  subtypeBox.id = 'export-subtype';
  const formatRow = field(t('formatLabel'), formatBox);
  const subtypeRow = field(t('fileTypeLabel'), subtypeBox);

  const musicXml = document.createElement('div');
  musicXml.className = 'dlg-opts';
  musicXml.setAttribute('role', 'radiogroup');
  musicXml.setAttribute('aria-label', 'MusicXML');
  const radios = LAYOUTS.map(([en, pt, isOn, choose], n) => {
    const label = document.createElement('label');
    label.className = 'dlg-check';
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = 'export-layout';
    input.value = String(n);
    input.addEventListener('change', () => {
      choose(choices);
      saveChoices(choices);
    });
    const span = document.createElement('span');
    span.textContent = lang === 'pt' ? pt : en;
    label.append(input, span);
    musicXml.append(label);
    return { input, isOn };
  });

  const midi = document.createElement('div');
  midi.className = 'dlg-opts';
  const repeats = check(t('expandRepeats'), choices.midi[0] === 1);
  const rpns = check(t('exportRpns'), choices.midi[1] === 1);
  for (const [n, box] of [repeats, rpns].entries()) {
    box.input.addEventListener('change', () => {
      choices.midi[n] = box.input.checked ? 1 : 0;
      saveChoices(choices);
    });
  }
  const midiNote = document.createElement('p');
  midiNote.className = 'dlg-text';
  midiNote.textContent = t('midiNote');
  midi.append(repeats.label, rpns.label, midiNote);

  // PDF, PNG and SVG (PdfSettingsPage.qml, PngSettingsPage.qml, SvgSettingsPage.qml).
  const resolutionBox = document.createElement('input');
  resolutionBox.type = 'number';
  resolutionBox.id = 'export-resolution';
  resolutionBox.step = '1';
  resolutionBox.inputMode = 'numeric';
  const dpi = document.createElement('span');
  dpi.className = 'dlg-unit';
  dpi.textContent = t('dpi');
  const resolutionWrap = document.createElement('span');
  resolutionWrap.className = 'dlg-num';
  resolutionWrap.append(resolutionBox, dpi);
  const resolutionRow = field(t('resolution'), resolutionWrap);
  const transparent = check(t('transparentBg'), false);
  const grayscale = check(t('grayscale'), false);
  const illustrator = check(t('illustratorCompat'), false);
  const pagesNote = document.createElement('p');
  pagesNote.className = 'dlg-text';
  const images = document.createElement('div');
  images.className = 'dlg-opts';
  images.append(resolutionRow, transparent.label, grayscale.label, illustrator.label, pagesNote);
  /** The chosen image format's options. */
  const imageChoices = (): number[] | null => {
    const id = FORMATS.find((f) => f.id === formatBox.value)?.settings;
    return id === 'pdf' || id === 'png' || id === 'svg' ? choices[id] : null;
  };
  resolutionBox.addEventListener('change', () => {
    const id = formatBox.value as 'pdf' | 'png';
    const [min, max] = RESOLUTION[id];
    const value = Math.round(Number(resolutionBox.value));
    choices[id][0] = Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : choices[id][0];
    resolutionBox.value = String(choices[id][0]);
    saveChoices(choices);
  });
  for (const [box, at] of [[transparent, 'transparent'], [grayscale, 'grayscale'], [illustrator, 'illustrator']] as const) {
    box.input.addEventListener('change', () => {
      const options = imageChoices();
      if (!options) return;
      const svg = formatBox.value === 'svg';
      const index = at === 'transparent' ? (svg ? 0 : 1) : at === 'grayscale' ? 2 : 1;
      options[index] = box.input.checked ? 1 : 0;
      saveChoices(choices);
    });
  }
  // The audio formats (AudioSettings.qml in Mp3SettingsPage.qml and the others): Sample rate (not for OGG: Opus is
  // always 48 kHz), Bit rate (MP3, AAC) and Sample format (WAV, FLAC).
  const select = (id: string, items: [number, string][], value: number) => {
    const box = document.createElement('select');
    box.id = id;
    for (const [v, label] of items) box.add(new Option(label, String(v)));
    box.value = String(value);
    return box;
  };
  const rateBox = select('export-rate', SAMPLE_RATES.map((r) => [r, t('hz', r)]), choices.audio[0]);
  const bitBox = select('export-bitrate', BIT_RATES.map((r) => [r, t('kbits', r)]), choices.audio[1]);
  const sampleBox = document.createElement('select');
  sampleBox.id = 'export-sample-format';
  const rateRow = field(t('sampleRate'), rateBox);
  const bitRow = field(t('bitRate'), bitBox);
  const sampleRow = field(t('sampleFormat'), sampleBox);
  const audioNote = document.createElement('p');
  audioNote.className = 'dlg-text';
  audioNote.textContent = t('audioNote');
  const audioOpts = document.createElement('div');
  audioOpts.className = 'dlg-opts dlg-audio';
  audioOpts.append(rateRow, bitRow, sampleRow, audioNote);
  rateBox.addEventListener('change', () => {
    choices.audio[0] = Number(rateBox.value);
    saveChoices(choices);
  });
  bitBox.addEventListener('change', () => {
    choices.audio[1] = Number(bitBox.value);
    saveChoices(choices);
  });
  sampleBox.addEventListener('change', () => {
    choices.audio[formatBox.value === 'flac' ? 3 : 2] = Number(sampleBox.value);
    saveChoices(choices);
  });
  // MP4 video (Mp4SettingsPage.qml): the audio settings (Sample rate, Bit rate), Video resolution, the two view modes,
  // and the parts' sentence. A line says how long it takes, which the desktop does not need to (it is fast there).
  const resolutionVideoBox = select(
    'export-video-resolution',
    VIDEO_RESOLUTIONS.map((r, n) => [n, r]),
    Math.max(0, VIDEO_RESOLUTIONS.indexOf(choices.video[0])),
  );
  resolutionVideoBox.addEventListener('change', () => {
    choices.video[0] = VIDEO_RESOLUTIONS[Number(resolutionVideoBox.value)];
    saveChoices(choices);
  });
  const viewModes = document.createElement('div');
  viewModes.className = 'dlg-opts';
  viewModes.setAttribute('role', 'radiogroup');
  viewModes.setAttribute('aria-label', t('videoLayout'));
  const viewRadios = (['usePageLayout', 'reflowVideo'] as const).map((text, n) => {
    const label = document.createElement('label');
    label.className = 'dlg-check';
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = 'export-view-mode';
    input.value = String(n);
    input.checked = choices.video[1] === n;
    input.addEventListener('change', () => {
      choices.video[1] = n;
      saveChoices(choices);
    });
    const span = document.createElement('span');
    span.textContent = t(text);
    label.append(input, span);
    viewModes.append(label);
    return input;
  });
  const videoNote = document.createElement('p');
  videoNote.className = 'dlg-text';
  videoNote.textContent = t('videoNote');
  const videoTime = document.createElement('p');
  videoTime.className = 'dlg-text';
  videoTime.textContent = t('videoTime');
  const videoOpts = document.createElement('div');
  videoOpts.className = 'dlg-opts';
  videoOpts.append(field(t('videoResolution'), resolutionVideoBox), viewModes, videoNote, videoTime);
  // MEI, MNX and LRC (MeiSettingsPage.qml, MnxSettingsPage.qml, LrcSettingsPage.qml). MNX's checkboxes show the
  // desktop's tooltips as a line of help below them, where a touch screen can read them too.
  type Text = Parameters<typeof t>[0];
  const toggles = (list: [Text, number][], values: number[]) =>
    list.map(([text, at]) => {
      const box = check(t(text), values[at] === 1);
      box.input.addEventListener('change', () => {
        values[at] = box.input.checked ? 1 : 0;
        saveChoices(choices);
      });
      return box;
    });
  const hint = (box: ReturnType<typeof check>, text: Text, id: string) => {
    const small = document.createElement('small');
    small.className = 'dlg-hint';
    small.id = id;
    small.textContent = t(text);
    box.span.append(small);
    box.input.setAttribute('aria-describedby', id);
  };
  const meiOpts = document.createElement('div');
  meiOpts.className = 'dlg-opts';
  meiOpts.append(...toggles([['meiLayout', 0], ['meiIds', 1]], choices.mei).map((box) => box.label));
  const lrcOpts = document.createElement('div');
  lrcOpts.className = 'dlg-opts';
  lrcOpts.append(...toggles([['lrcEnhanced', 0]], choices.lrc).map((box) => box.label));
  const indentBox = select(
    'export-mnx-indent',
    [[-1, t('noLineBreaks')], ...Array.from({ length: 9 }, (_, n): [number, string] => [n, t('spaces', n)])],
    choices.mnx[0],
  );
  indentBox.addEventListener('change', () => {
    choices.mnx[0] = Number(indentBox.value);
    saveChoices(choices);
  });
  const [beams, rests] = toggles([['mnxBeams', 1], ['mnxRests', 2]], choices.mnx);
  hint(beams, 'mnxBeamsHint', 'export-mnx-beams-hint');
  hint(rests, 'mnxRestsHint', 'export-mnx-rests-hint');
  const mnxOpts = document.createElement('div');
  mnxOpts.className = 'dlg-opts';
  mnxOpts.append(field(t('jsonIndent'), indentBox), beams.label, rests.label);
  set.append(setTitle, formatRow, subtypeRow, musicXml, midi, images, audioOpts, videoOpts, meiOpts, mnxOpts, lrcOpts);

  const body = document.createElement('div');
  body.className = 'dlg-cols';
  body.append(parts, set);
  dialog.body.append(body);

  const where = document.createElement('p');
  where.className = 'dlg-where';
  where.textContent = canPickFile() ? '' : t('downloadNote');
  where.hidden = canPickFile();
  const go = button(t('exportGo'), 'btn primary');
  go.id = 'export-go';
  dialog.foot.append(where, dialog.cancel, go);

  const chosen = (): Format => {
    const format = FORMATS.find((f) => f.id === formatBox.value)!;
    return format.subtypes?.find((s) => s.id === subtypeBox.value) ?? format;
  };
  const show = () => {
    const format = FORMATS.find((f) => f.id === formatBox.value)!;
    subtypeBox.replaceChildren(...(format.subtypes ?? []).map((s) => new Option(nameOf(s), s.id)));
    subtypeRow.hidden = !format.subtypes;
    if (format.subtypes) subtypeBox.value = format.subtypes.some((s) => s.id === choices.subtype) ? choices.subtype : format.subtypes[0].id;
    musicXml.hidden = format.settings !== 'musicxml';
    midi.hidden = format.settings !== 'midi';
    const image = format.settings === 'pdf' || format.settings === 'png' || format.settings === 'svg' ? format.settings : null;
    images.hidden = !image;
    if (image) {
      const svg = image === 'svg';
      resolutionRow.hidden = svg;
      grayscale.label.hidden = svg;
      illustrator.label.hidden = !svg;
      pagesNote.hidden = !format.perPage;
      pagesNote.textContent = t('pagesNote', image.toUpperCase());
      if (!svg) {
        const [min, max] = RESOLUTION[image];
        resolutionBox.min = String(min);
        resolutionBox.max = String(max);
        resolutionBox.value = String(choices[image][0]);
        grayscale.input.checked = choices[image][2] === 1;
      }
      transparent.input.checked = choices[image][svg ? 0 : 1] === 1;
      illustrator.input.checked = svg && choices.svg[1] === 1;
    }
    // The video's page starts with the audio settings (AudioSettings with the bit rate, as AAC's).
    audioOpts.hidden = format.settings !== 'audio' && format.settings !== 'video';
    audioNote.hidden = format.settings === 'video';
    videoOpts.hidden = format.settings !== 'video';
    if (format.settings === 'video') {
      rateRow.hidden = false;
      bitRow.hidden = false;
      sampleRow.hidden = true;
      resolutionVideoBox.value = String(Math.max(0, VIDEO_RESOLUTIONS.indexOf(choices.video[0])));
      viewRadios.forEach((input, n) => (input.checked = choices.video[1] === n));
    }
    if (format.settings === 'audio') {
      rateRow.hidden = format.id === 'ogg';
      bitRow.hidden = format.id !== 'mp3' && format.id !== 'aac';
      const formats = format.id === 'wav' || format.id === 'flac' ? SAMPLE_FORMATS[format.id] : null;
      sampleRow.hidden = !formats;
      if (formats) {
        sampleBox.replaceChildren(...formats.map(([v, key]) => new Option(t(key), String(v))));
        sampleBox.value = String(choices.audio[format.id === 'flac' ? 3 : 2]);
      }
    }
    meiOpts.hidden = format.settings !== 'mei';
    mnxOpts.hidden = format.settings !== 'mnx';
    lrcOpts.hidden = format.settings !== 'lrc';
    for (const radio of radios) radio.input.checked = radio.isOn(choices);
    const off = !main.input.checked || !chosen().write;
    go.disabled = off;
  };
  formatBox.value = FORMATS.some((f) => f.id === choices.format && (f.write || f.subtypes)) ? choices.format : 'pdf';
  formatBox.addEventListener('change', () => {
    choices.format = formatBox.value;
    saveChoices(choices);
    show();
  });
  subtypeBox.addEventListener('change', () => {
    choices.subtype = subtypeBox.value;
    saveChoices(choices);
    show();
  });
  main.input.addEventListener('change', show);
  all.addEventListener('click', () => {
    main.input.checked = true;
    show();
  });
  none.addEventListener('click', () => {
    main.input.checked = false;
    show();
  });
  show();

  /** An audio format (ExportProjectScenario::exportScores): the Export dialog goes first, as the desktop hides it,
   *  then "Exporting audio…" shows with its bar and Cancel until the audio engine has written the file. */
  const exportAudio = async (format: AudioFormat, picked: Picked, name: string, mime: string) => {
    const [rate, bitRate, wav, flac] = choices.audio;
    const options: [number, number, number] =
      format === 'wav' ? [rate, wav, 0] : format === 'flac' ? [rate, flac, 0] : format === 'ogg' ? [rate, 0, 128] : [rate, 0, bitRate];
    dialog.el.close();
    const progress = openProgress(t('exportingAudio'));
    progress.update(null, t('audioPreparing'));
    try {
      const files = await host.writeAudio(format, options, progress);
      // Cancelled, or the sound did not start (the page said why).
      if (progress.cancelled || !files.length) throw new Error('cancelled');
      progress.close();
      if (picked === 'download') {
        download(files[0].path, files[0].bytes, mime);
        host.tell(t('downloaded', files[0].path));
      } else if (picked !== 'cancel') {
        await writeFile(picked.handle, files[0].bytes);
        host.tell(t('exported', picked.handle.name));
      }
    } catch (error) {
      progress.close();
      // On Cancel the desktop removes the file it had started; here the empty one the save dialog made goes.
      if (picked !== 'download' && picked !== 'cancel') await (picked.handle as unknown as { remove?(): Promise<void> }).remove?.().catch(() => {});
      if (!progress.cancelled && !(error instanceof Error && error.message === 'cancelled')) host.tell(t('exportFailed', name, error instanceof Error ? error.message : String(error)));
    }
  };

  /** The MP4 video (VideoWriter, through ExportProjectScenario as the audio formats on the web): the Export dialog goes
   *  first, then "Exporting…" with its bar and Cancel until the video is written. */
  const exportVideo = async (picked: Picked, name: string, mime: string) => {
    const [rate, bitRate] = choices.audio;
    dialog.el.close();
    const progress = openProgress(t('exporting'));
    progress.update(null, t('audioPreparing'));
    try {
      const files = await host.writeVideo({ resolution: choices.video[0], flexible: choices.video[1] === 1 }, [rate, bitRate], progress);
      if (progress.cancelled || !files?.length) throw new Error('cancelled');
      progress.close();
      if (picked === 'download') {
        download(files[0].path, files[0].bytes, mime);
        host.tell(t('downloaded', files[0].path));
      } else if (picked !== 'cancel') {
        await writeFile(picked.handle, files[0].bytes);
        host.tell(t('exported', picked.handle.name));
      }
    } catch (error) {
      progress.close();
      if (picked !== 'download' && picked !== 'cancel') await (picked.handle as unknown as { remove?(): Promise<void> }).remove?.().catch(() => {});
      if (!progress.cancelled && !(error instanceof Error && error.message === 'cancelled')) host.tell(t('exportFailed', name, error instanceof Error ? error.message : String(error)));
    }
  };

  let busy = false;
  go.addEventListener('click', async () => {
    const format = chosen();
    if (busy || !format.write || !format.files) return;
    const suffix = format.id;
    const pages = format.perPage ? host.pageCount() : 1;
    // A file per page: the desktop asks one name and adds "-1", "-2"…, and a single page is "-1" already
    // (ExportProjectScenario::askExportPath). Here several go into a folder the user picks.
    const name = format.perPage ? `${title}-1.${suffix}` : `${title}.${suffix}`;
    const [en, pt, mime] = format.files;
    // The save dialog first, while the click still counts: the browser opens it only right after one.
    let picked: Picked | { folder: FileSystemDirectoryHandle };
    if (pages > 1 && canPickFolder()) {
      try {
        picked = { folder: await pickers.showDirectoryPicker!({ id: 'notavia-export', mode: 'readwrite' }) };
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return;
        picked = 'download';
      }
    } else {
      picked = pages > 1 ? 'download' : await pickFile(name, [{ description: lang === 'pt' ? pt : en, mime, suffix }], 'notavia-export');
    }
    if (picked === 'cancel') return; // as in the desktop app, the Export dialog stays open
    if (isAudio(format.write)) {
      await exportAudio(format.write, picked as Picked, name, mime);
      return;
    }
    if (format.write === 'mp4') {
      await exportVideo(picked as Picked, name, mime);
      return;
    }
    busy = true;
    go.setAttribute('aria-busy', 'true');
    go.textContent = t('exporting');
    try {
      // leve_export takes two options: MNX's are the indent, and beams and rest positions as two bits.
      const options: number[] =
        format.settings === 'mei'
          ? [...choices.mei]
          : format.settings === 'lrc'
            ? [choices.lrc[0], 0]
            : format.settings === 'mnx'
              ? [choices.mnx[0], choices.mnx[1] | (choices.mnx[2] << 1)]
              : format.settings === 'midi'
          ? [...choices.midi]
          : format.settings === 'pdf' || format.settings === 'png'
            ? [...choices[format.settings]]
            : format.settings === 'svg'
              ? [...choices.svg]
              : format.write === 'brf'
                ? [0, 0]
                : [...choices.layout];
      const files = await host.write(format.write as WriteFormat | 'png', options);
      if (picked === 'download') {
        for (const file of files) download(file.path, file.bytes, mime);
        host.tell(files.length > 1 ? t('downloadedFiles', files.length) : t('downloaded', files[0].path));
      } else if ('folder' in picked) {
        const written = await writeInto(picked.folder, files);
        host.tell(t('exportedFiles', written, picked.folder.name));
      } else {
        await writeFile(picked.handle, files[0].bytes);
        host.tell(t('exported', picked.handle.name));
      }
      dialog.el.close();
    } catch (error) {
      host.tell(t('exportFailed', name, error instanceof Error ? error.message : String(error)));
    } finally {
      busy = false;
      go.removeAttribute('aria-busy');
      go.textContent = t('exportGo');
    }
  });

  dialog.el.addEventListener('close', () => {
    dialog.el.remove();
    opener?.focus({ preventScroll: true });
  });
  document.body.append(dialog.el);
  dialog.el.showModal();
  formatBox.focus();
}
