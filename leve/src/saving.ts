// Writing files on the user's device (item L6a of docs/LEVE.md): File > Save, Save as, Save a copy, and the Export
// dialog. Where the browser has the File System Access API (Chrome, Edge), the user picks the place and the name in
// the browser's own save dialog, and Save writes to the same file again later; elsewhere (Firefox, Safari) the file
// is downloaded, and the page says so. The prototype made the same choice (docs/PARIDADE.md, items 2a, 2c and 2g).
import { appEvent, formatOf } from './appEvents';
import { button, makeDialog } from './dialog';
import { savedType } from './fileAccept';
import { msText, t } from './i18n';
import { VIDEO_RESOLUTIONS, type AudioFormat, type ExportRow, type VideoOptions, type VideoResolution, type WriteFormat, type WrittenFile } from './protocol';
import { mscVersionOf } from './scoreVersion';
import { offerVitrine } from './vitrine';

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

// Some browsers show the save dialog but refuse to write in the file it gives: Opera on an Android tablet (a user's
// report, 2026-12-19) makes the empty file, then createWritable fails with NotAllowedError. Once a write is refused,
// this browser downloads from then on, as Firefox and Safari do, without opening the dialog (which would leave an
// empty file each time). Kept with the browser's user agent: an update of the browser tries the dialog again.
const REFUSED = 'leve.writeRefused';
let writeRefused = (() => {
  try {
    return localStorage.getItem(REFUSED) === navigator.userAgent;
  } catch {
    return false;
  }
})();
/** Remembers that this browser refused to write in a file it gave. */
export function rememberRefusal(): void {
  writeRefused = true;
  try {
    localStorage.setItem(REFUSED, navigator.userAgent);
  } catch {
    // no storage: for this visit only
  }
}
/** Whether an error is the browser refusing to let the page write. */
const isRefusal = (error: unknown) => error instanceof DOMException && (error.name === 'NotAllowedError' || error.name === 'SecurityError');
/** Whether writing a file failed in the browser (refused, no room...), not by the user cancelling nor in the page. */
const isWriteFailure = (error: unknown) => error instanceof DOMException && error.name !== 'AbortError';

/** Whether the browser lets the page ask where to save (else files are downloaded). */
export const canPickFile = () => !writeRefused && typeof pickers.showSaveFilePicker === 'function';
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
      types: kinds.map((kind) => ({ description: kind.description, accept: { [savedType(kind.mime, `.${kind.suffix}`)]: [`.${kind.suffix}`] } })),
    });
    return { handle };
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return 'cancel';
    console.warn('the save dialog was refused, downloading instead:', error);
    return 'download';
  }
}

/** Begins to write a file: the browser writes beside it, and it is the old one until the stream is closed. */
async function writableOf(handle: FileSystemFileHandle): Promise<FileSystemWritableFileStream> {
  try {
    // (a browser with the save dialog but without writing gives a file that cannot be written at all)
    if (typeof handle.createWritable !== 'function') throw new DOMException('This browser cannot write files', 'NotAllowedError');
    return await handle.createWritable();
  } catch (error) {
    if (isRefusal(error)) rememberRefusal();
    throw error;
  }
}

export async function writeFile(handle: FileSystemFileHandle, bytes: Uint8Array): Promise<void> {
  const writable = await writableOf(handle);
  await writable.write(bytes as Uint8Array<ArrayBuffer>);
  await writable.close();
  await checkWritten(handle, bytes);
}

async function checkWritten(handle: FileSystemFileHandle, bytes: Uint8Array): Promise<void> {
  // The same user's phone wrote without any error, and the file stayed empty: the file is read back, and one that did
  // not take the bytes is a refusal too. (A browser that does not let the page read it back is trusted.)
  const written = await (async () => handle.getFile())().catch(() => null);
  if (written && written.size !== bytes.length) {
    rememberRefusal();
    throw new DOMException(`The browser wrote ${written.size} of ${bytes.length} bytes`, 'NotAllowedError');
  }
}

/** Writes into the file the save dialog gave (`fresh`: just made by it, so empty) or the score's own file. When the
 *  browser refuses (see `writeRefused`), the file is downloaded under the same name instead, and the empty file the
 *  dialog made is taken away (where the browser lets the page). */
export async function writeOrDownload(handle: FileSystemFileHandle, bytes: Uint8Array, mime: string, fresh: boolean): Promise<'written' | 'downloaded'> {
  try {
    await writeFile(handle, bytes);
    return 'written';
  } catch (error) {
    if (!isWriteFailure(error)) throw error;
    console.warn('the browser did not write the file, downloading instead:', error);
    if (isRefusal(error)) rememberRefusal();
    if (fresh) await (handle as unknown as { remove?(): Promise<void> }).remove?.().catch(() => {});
    download(handle.name, bytes, mime);
    return 'downloaded';
  }
}

export function download(name: string, bytes: Uint8Array, mime: string): void {
  const url = URL.createObjectURL(new Blob([bytes as Uint8Array<ArrayBuffer>], { type: savedType(mime, name) }));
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
  const name = files[0].path.split('/')[0];
  const there = await parent.getDirectoryHandle(name).then(() => true, () => false);
  const dir = await parent.getDirectoryHandle(name, { create: true });
  try {
    await writeIntoFolder(dir, files);
  } catch (error) {
    // (made here, and empty again)
    if (!there) await parent.removeEntry(name).catch(() => {});
    throw error;
  }
  return dir;
}

/** The score's folder was not written (item L79). `kept`: it has its version from before, whole. */
export class FolderNotWritten extends Error {
  readonly kept: boolean;
  constructor(folder: string, kept: boolean, cause: unknown) {
    super(t(kept ? 'folderKept' : 'folderMixed', folder, cause instanceof Error ? cause.message : String(cause)), { cause });
    this.kept = kept;
  }
}

const sameBytes = (a: Uint8Array, b: Uint8Array): boolean => a.length === b.length && a.every((byte, i) => byte === b[i]);
/** A path and the folders it is in: "a/b/c" gives "a", "a/b" and "a/b/c". */
const waysTo = (path: string): string[] => path.split('/').map((_, i, parts) => parts.slice(0, i + 1).join('/'));
/** The same name for a disk that does not tell capitals apart (Windows, macOS). */
const folded = (path: string): string => path.normalize('NFC').toLowerCase();

/** What is at the top of a folder under these names, whole: the files with their bytes, and the folders. */
async function readUnder(folder: FileSystemDirectoryHandle, tops: Set<string>): Promise<{ files: Map<string, Uint8Array>; dirs: Set<string> }> {
  const files = new Map<string, Uint8Array>();
  const dirs = new Set<string>();
  const read = async (dir: FileSystemDirectoryHandle, prefix: string): Promise<void> => {
    for await (const [name, entry] of (dir as unknown as { entries(): AsyncIterable<[string, FileSystemHandle]> }).entries()) {
      if (!prefix && !tops.has(folded(name))) continue;
      if (entry.kind === 'directory') {
        dirs.add(prefix + name);
        await read(entry as FileSystemDirectoryHandle, `${prefix}${name}/`);
      } else files.set(prefix + name, new Uint8Array(await (await (entry as FileSystemFileHandle).getFile()).arrayBuffer()));
    }
  };
  await read(folder, '');
  return { files, dirs };
}

/** Writes a folder the engine made into the score's folder, as the desktop app saves one (NotationProject::doSave,
 *  for Save and Save as): each entry at the top that the engine wrote (a file, or a folder such as Excerpts) takes
 *  the place of the one there, and what it did not write stays.
 *
 *  Item L79: what was there goes only once the new is written. The browser writes each file beside the old one until its
 *  stream is closed, so first all of them are written (no room, or no leave, shows here, with the folder untouched); then
 *  they are closed, the score itself last; then what the score no longer has goes. A failure at any point puts back what
 *  had changed, from memory. It fails with FolderNotWritten. The one thing it cannot undo: the page closed, or the computer
 *  off, while the files are being closed, which leaves each file whole, but some new and some old. */
export async function writeIntoFolder(folder: FileSystemDirectoryHandle, files: WrittenFile[]): Promise<void> {
  const next = new Map(files.map((file) => [file.path.split('/').slice(1).join('/'), file.bytes]));
  const nextDirs = new Set([...next.keys()].flatMap((path) => waysTo(path).slice(0, -1)));
  const tops = new Set([...next.keys()].map((path) => path.split('/')[0]));
  const old = await readUnder(folder, new Set([...tops].map(folded))).catch((error: unknown) => {
    throw new FolderNotWritten(folder.name, true, error);
  });

  const dirOf = async (path: string, create = false): Promise<FileSystemDirectoryHandle> => {
    let dir = folder;
    for (const part of path.split('/').slice(0, -1)) dir = await dir.getDirectoryHandle(part, { create });
    return dir;
  };
  const nameOf = (path: string) => path.slice(path.lastIndexOf('/') + 1);
  const fileAt = async (path: string) => (await dirOf(path, true)).getFileHandle(nameOf(path), { create: true });
  const remove = async (path: string, recursive = false): Promise<void> => {
    try {
      await (await dirOf(path)).removeEntry(nameOf(path), { recursive });
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'NotFoundError')) throw error;
    }
  };

  /** Whether the disk has something at a name that the folder did not list: then it has it with other capitals. */
  const isThere = (path: string) =>
    dirOf(path).then((dir) => dir.getFileHandle(nameOf(path))).then(
      () => true,
      (error: unknown) => error instanceof DOMException && error.name === 'TypeMismatchError',
    );
  /** What the score may have had, and not another file of the person's whose name only has other capitals */
  const ours = (path: string) => tops.has(path.split('/')[0]);

  /** The files that may not be the old ones any more, and the old entries taken out */
  const touched = new Set<string>();
  const out = new Set<string>();
  const wasOut = (path: string) => waysTo(path).some((above) => out.has(above));
  const takeOut = async (path: string): Promise<void> => {
    out.add(path);
    for (const file of old.files.keys()) if (file === path || file.startsWith(`${path}/`)) touched.add(file);
    await remove(path, true);
  };
  const writing: { path: string; bytes: Uint8Array; handle: FileSystemFileHandle; stream: FileSystemWritableFileStream }[] = [];

  const putBack = async (): Promise<boolean> => {
    let whole = true;
    const attempt = (work: Promise<unknown>) => work.catch(() => (whole = false));
    // (one that closed has nothing left to abort, and says so)
    for (const { stream } of writing) await stream.abort().catch(() => {});
    for (const path of touched) if (!old.files.has(path)) await attempt(remove(path));
    // (the new folders, the inner ones first: only the ones left empty)
    for (const path of [...nextDirs].sort().reverse()) if (!old.dirs.has(path)) await remove(path).catch(() => {});
    for (const path of old.dirs) if (wasOut(path)) await attempt(dirOf(`${path}/`, true));
    for (const path of touched) {
      const bytes = old.files.get(path);
      if (!bytes) continue;
      // (one that did not change after all needs no room to be written again)
      const now = await dirOf(path).then((dir) => dir.getFileHandle(nameOf(path))).then((handle) => handle.getFile()).then((file) => file.arrayBuffer()).catch(() => null);
      if (!now || !sameBytes(new Uint8Array(now), bytes)) await attempt(fileAt(path).then((handle) => writeFile(handle, bytes)));
    }
    return whole;
  };

  try {
    // (an entry of another kind, or with other capitals, at a name that is needed)
    const ways = new Map([...nextDirs, ...next.keys()].map((path) => [folded(path), path]));
    for (const path of [...old.dirs, ...old.files.keys()]) {
      const way = ways.get(folded(path));
      if (way === undefined || wasOut(path)) continue;
      if (way === path ? nextDirs.has(way) !== old.dirs.has(path) : !old.files.has(way) && !old.dirs.has(way) && (await isThere(way))) await takeOut(path);
    }
    const last = (path: string) => Number(!path.includes('/') && /\.mscx$/i.test(path));
    for (const [path, bytes] of [...next].sort(([a], [b]) => last(a) - last(b))) {
      const before = old.files.get(path);
      if (before && !touched.has(path) && sameBytes(before, bytes)) continue;
      // (a new one is there, empty, from here on)
      if (!before) touched.add(path);
      const handle = await fileAt(path);
      const stream = await writableOf(handle);
      writing.push({ path, bytes, handle, stream });
      await stream.write(bytes as Uint8Array<ArrayBuffer>);
    }
    for (const file of writing) {
      touched.add(file.path);
      await file.stream.close();
      await checkWritten(file.handle, file.bytes);
    }
    for (const path of old.files.keys()) if (ours(path) && !next.has(path) && !touched.has(path)) await takeOut(path);
  } catch (error) {
    throw new FolderNotWritten(folder.name, await putBack(), error);
  }
  // (the folders of the parts that are gone, empty by now)
  for (const path of [...old.dirs].sort().reverse()) if (ours(path) && !nextDirs.has(path) && !wasOut(path)) await remove(path).catch(() => {});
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
const nameOf = (format: Format) => msText(format.en, format.pt);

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
  /** The files the export makes (INotationWriter::UnitType, ExportInfo::unitType): each part to a separate file, or
   *  all parts combined in one (PDF); a format with a file per page has only that. */
  unit: 'part' | 'multi';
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
    // exportdialogmodel.cpp: DEFAULT_EXPORT_UNITTYPE
    unit: 'part',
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

/** What one write of the export is of (item L7b): `notation` -1 the score itself, else an ExportRow's; for one PDF of
 *  several, `notations`. `name` names the files (without the suffix; "-1", "-2"… added for a file per page), `pages`
 *  is how many the notation has (PNG), `title` the PDF's title and `scoreName` the SVG's. */
export interface ExportTarget {
  name: string;
  notation?: number;
  notations?: number[];
  pages?: number;
  title?: string;
  scoreName?: string;
}

export interface ExportHost {
  /** The score the export is for: its name without the suffix. */
  title(): string | null;
  /** Its work title (File > Project properties), empty when it has none. */
  workTitle(): string;
  /** Its name in the SVG's titles and, without a work title, in the PDF's (MasterScore::name(), item L6l4). */
  scoreName(): Promise<string>;
  /** "Select parts to export" (ExportDialogModel::init, item L7b): the score's parts and the ones not made yet, the
   *  score's own pages, and the notation shown (-1 the score itself, else its row's `notation`). */
  rows(): Promise<{ rows: ExportRow[]; mainPages: number; current: number }>;
  /** The parts selected the last time the dialog closed for this score (ExportInfo::notations), by their names ('' is
   *  the score itself), in the order they were selected; and keeping them. */
  savedSelection(): string[];
  keepSelection(names: string[]): void;
  /** Where the dialog asking where to export starts (item L6m: the last export of this score, else next to it), and
   *  keeping where the export went. */
  startIn(): FileSystemHandle | undefined;
  keepPlace(place: FileSystemHandle | undefined): void;
  /** Makes the notations about to be written ready (a part not made yet is made for the export, a closed one laid
   *  out), and answers each one's pages. */
  begin(notations: number[]): Promise<number[]>;
  /** Item L10m2: the export is done (the notations laid out in the page view for it go back to their view modes). */
  end(): Promise<void>;
  /** Writes a notation; a format with a file per page gives them in order, named "<name>-1.png" and so on. */
  write(format: WriteFormat | 'png', options: number[], target: ExportTarget): Promise<WrittenFile[]>;
  /** Writes an audio format: `options` are [sample rate, sample format, bit rate]. The sound gets ready first if it
   *  has not (the first Play does the same). */
  writeAudio(format: AudioFormat, options: [number, number, number], progress: ExportProgress, target: ExportTarget): Promise<WrittenFile[]>;
  /** Writes the MP4 video, its sound with `audio` [sample rate, bit rate]; null when cancelled or the sound did not
   *  start. */
  writeVideo(options: VideoOptions, audio: [number, number], progress: ExportProgress, target: ExportTarget): Promise<WrittenFile[] | null>;
  tell(text: string): void;
}

/** muse::io::escapeFileName: a part's name in a file's name. */
export function escapeFileName(name: string): string {
  const swaps: [string, string][] = [
    ['\u00e4', 'ae'],
    ['\u00f6', 'oe'],
    ['\u00fc', 'ue'],
    ['\u00df', 'ss'],
    ['\u00c4', 'Ae'],
    ['\u00d6', 'Oe'],
    ['\u00dc', 'Ue'],
    ['\u266d', 'b'],
    ['\u266f', '#'],
  ];
  // String::simplified, then the spaces and the characters FAT and NTFS refuse
  let out = name.trim().replace(/\s+/g, ' ').replace(/[ \n]/g, '_');
  for (const [from, to] of swaps) out = out.split(from).join(to);
  return out.replace(/[<>:"/\\|?*]/g, '_');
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

/** Writes an export's files into a folder, asking before one replaces a file there (ExportProjectScenario::
 *  shouldReplaceFile; `policy` keeps "Replace all" and "Skip all" for the export's next files). Returns how many it
 *  wrote. */
async function writeInto(folder: FileSystemDirectoryHandle, files: WrittenFile[], policy: { answer: Answer | null } = { answer: null }): Promise<number> {
  let written = 0;
  for (const file of files) {
    const there = await folder.getFileHandle(file.path).then(
      () => true,
      () => false,
    );
    if (there && policy.answer !== 'replaceAll') {
      const answer: Answer = policy.answer === 'skipAll' ? 'skip' : await askReplace(file.path);
      if (answer === 'replaceAll' || answer === 'skipAll') policy.answer = answer;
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
        fill.style.transform = '';
      } else {
        const percent = Math.round(Math.min(1, Math.max(0, fraction)) * 100);
        bar.setAttribute('aria-valuenow', String(percent));
        delete bar.dataset.busy;
        fill.style.transform = `scaleX(${percent / 100})`;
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

/** The progress of one file of several (ExportProjectScenario::exportScores: the file's own, inside the export's). */
function partProgress(progress: ExportProgress, at: number, count: number): ExportProgress {
  return {
    update: (fraction, text) => progress.update(fraction === null ? (at ? at / count : null) : (at + fraction) / count, text),
    get cancelled() {
      return progress.cancelled;
    },
    get onCancel() {
      return progress.onCancel;
    },
    set onCancel(run) {
      progress.onCancel = run;
    },
  };
}

let exportOpening = false;
/** Opens File > Export for the open score. The keyboard goes back to `opener` when it closes. */
export async function openExport(host: ExportHost, opener: HTMLElement | null): Promise<void> {
  const title = host.title();
  if (!title || exportOpening || document.getElementById('export-dlg')) return;
  exportOpening = true;
  let found: Awaited<ReturnType<ExportHost['rows']>>;
  try {
    found = await host.rows();
  } finally {
    exportOpening = false;
  }
  const choices = loadChoices();
  const dialog = makeDialog('export-dlg', t('exportTitle'));
  dialog.el.classList.add('dlg-export');

  // Select parts to export (ExportScoresListView.qml, ExportDialogModel): the main score, in bold, and the score's
  // parts with the ones not made yet, in MuseScore's order (item L7b).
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
  list.id = 'export-parts-list';
  list.setAttribute('role', 'group');
  list.setAttribute('aria-labelledby', 'export-parts');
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
  const entries = [
    { notation: -1, name: '', made: true, pages: found.mainPages, box: check(t('mainScore'), false) },
    ...found.rows.map((row) => ({ ...row, box: check(row.name, false) })),
  ];
  entries[0].box.label.classList.add('dlg-main');
  list.append(...entries.map((entry) => entry.box.label));
  /** The parts selected, in the order they were (QItemSelectionModel::selectedIndexes: the order of a PDF of several). */
  let order: number[] = [];
  const entryOf = (notation: number) => entries.find((entry) => entry.notation === notation)!;
  const setSelected = (notation: number, on: boolean) => {
    if (on && !order.includes(notation)) order.push(notation);
    if (!on) order = order.filter((n) => n !== notation);
    entryOf(notation).box.input.checked = on;
  };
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
    span.textContent = msText(en, pt);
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
  // "Each part to a separate file" or "All parts combined in one file" (ExportOptionsView.qml), after the format's
  // options, where its writer has both (PDF: PdfWriter::supportedUnitTypes).
  type Unit = 'page' | 'part' | 'multi';
  const unitsOf = (format: Format): Unit[] => (format.perPage ? ['page'] : format.settings === 'pdf' ? ['part', 'multi'] : ['part']);
  let unit: Unit = 'part';
  const unitOpts = document.createElement('div');
  unitOpts.className = 'dlg-opts dlg-units';
  const unitRadios = (['part', 'multi'] as const).map((value) => {
    const label = document.createElement('label');
    label.className = 'dlg-check';
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = 'export-unit';
    input.value = value;
    input.addEventListener('change', () => {
      if (input.checked) unit = value;
    });
    const span = document.createElement('span');
    span.textContent = t(value === 'part' ? 'unitPerPart' : 'unitMultiPart');
    label.append(input, span);
    unitOpts.append(label);
    return { value, input };
  });
  set.append(setTitle, formatRow, subtypeRow, musicXml, midi, images, audioOpts, videoOpts, meiOpts, mnxOpts, lrcOpts, unitOpts);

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

  const chosenOf = (format: Format): Format => format.subtypes?.find((s) => s.id === subtypeBox.value) ?? format.subtypes?.[0] ?? format;
  const chosen = (): Format => chosenOf(FORMATS.find((f) => f.id === formatBox.value)!);
  const show = () => {
    const format = FORMATS.find((f) => f.id === formatBox.value)!;
    // ExportDialogModel::setExportType: a writer without the files chosen takes its first kind
    const units = unitsOf(chosenOf(format));
    if (!units.includes(unit)) unit = units[0];
    unitOpts.hidden = units.length < 2;
    for (const radio of unitRadios) radio.input.checked = radio.value === unit;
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
    go.disabled = !order.length || !chosen().write;
  };
  // The notation shown comes selected, then the ones selected the last time (selectCurrentNotation,
  // selectSavedNotations); the files as the last time, if this format has them (setUnitType).
  setSelected(found.current, true);
  for (const name of host.savedSelection()) {
    const entry = entries.find((e) => (e.notation === -1 ? '' : e.name) === name);
    if (entry) setSelected(entry.notation, true);
  }
  unit = choices.unit;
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
  for (const entry of entries) {
    entry.box.input.addEventListener('change', () => {
      setSelected(entry.notation, entry.box.input.checked);
      show();
    });
  }
  all.addEventListener('click', () => {
    for (const entry of entries) setSelected(entry.notation, true);
    show();
  });
  none.addEventListener('click', () => {
    for (const entry of entries) setSelected(entry.notation, false);
    show();
  });
  show();

  /** Where the files go: the file chosen in the save dialog, a folder (several files), or the downloads. When the
   *  browser refuses to write where the user chose, the files are downloaded instead (`onRefused`: the place is not
   *  kept), and the status bar says so. */
  const sinkOf = (chosen: Picked | { folder: FileSystemDirectoryHandle }, mime: string, onRefused: () => void) => {
    const policy = { answer: null as Answer | null };
    let picked = chosen;
    let refused = false;
    let count = 0;
    let last = '';
    const downloadAll = (files: WrittenFile[]) => {
      for (const file of files) download(file.path, file.bytes, mime);
      count += files.length;
      last = files[files.length - 1]?.path ?? last;
    };
    const fallBack = () => {
      refused = true;
      picked = 'download';
      onRefused();
    };
    return {
      async write(files: WrittenFile[]) {
        if (picked === 'cancel') return;
        if (picked === 'download') {
          downloadAll(files);
        } else if ('folder' in picked) {
          try {
            count += await writeInto(picked.folder, files, policy);
          } catch (error) {
            if (!(error instanceof DOMException) || error.name === 'AbortError') throw error;
            // (writeFile remembered a refusal)
            console.warn('the browser did not write in the folder, downloading instead:', error);
            fallBack();
            downloadAll(files);
          }
        } else if ((await writeOrDownload(picked.handle, files[0].bytes, mime, true)) === 'downloaded') {
          last = picked.handle.name;
          fallBack();
          count = 1;
        } else {
          count = 1;
        }
      },
      /** What the status bar says once done. */
      done(): string {
        if (refused) return count > 1 ? t('writeRefusedFiles', count) : t('writeRefused', last);
        if (picked === 'download') return count > 1 ? t('downloadedFiles', count) : t('downloaded', last);
        if (picked !== 'cancel' && 'folder' in picked) return t('exportedFiles', count, picked.folder.name);
        return picked !== 'cancel' ? t('exported', picked.handle.name) : '';
      },
    };
  };

  let busy = false;
  go.addEventListener('click', async () => {
    const format = chosen();
    if (busy || !format.write || !format.files || !order.length) return;
    const write = format.write;
    const suffix = format.id;
    // ExportDialogModel::exportScores and ExportProjectScenario (item L7b): the parts in the order they were selected.
    const selected = order.slice();
    const one = selected.length === 1;
    const isMain = (notation: number) => notation === -1;
    const pagesOf = (notation: number) => (entryOf(notation).made ? entryOf(notation).pages : -1);
    // guessIsCreatingOnlyOneFile: then the save dialog names the file; else the files go into a folder the user picks.
    const single = unit === 'multi' || (unit === 'part' && one) || (unit === 'page' && one && pagesOf(selected[0]) === 1);
    // askExportPath's suggestion: the score's name, "-Score_and_Parts" or "-Parts" for one PDF of several, the part's
    // name for one part, and "-1" for a file per page that makes one file.
    let addition = '';
    if (unit === 'multi' && !one) addition = `-${t(selected.includes(-1) ? 'scoreAndPartsFile' : 'partsFile')}`;
    else if (one && !isMain(selected[0])) addition = `-${escapeFileName(entryOf(selected[0]).name)}`;
    const base = `${title}${addition}`;
    const name = `${base}${unit === 'page' && single ? '-1' : ''}.${suffix}`;
    // completeExportPath, without the page and the suffix: a part of several adds its name
    const baseOf = (notation: number) => (isMain(notation) || one ? base : `${base}-${escapeFileName(entryOf(notation).name)}`);
    const [en, pt, mime] = format.files;
    // The save dialog first, while the click still counts: the browser opens it only right after one.
    // It starts where this score's last export went, else next to the score (askExportPath's defaultPath, item L6m).
    const startIn = host.startIn();
    let picked: Picked | { folder: FileSystemDirectoryHandle };
    if (!single && canPickFolder()) {
      try {
        picked = { folder: await pickers.showDirectoryPicker!({ id: 'notavia-export', mode: 'readwrite', ...(startIn ? { startIn } : {}) }) };
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return;
        picked = 'download';
      }
    } else {
      picked = !single ? 'download' : await pickFile(name, [{ description: msText(en, pt), mime, suffix }], 'notavia-export', startIn);
    }
    if (picked === 'cancel') return; // as in the desktop app, the Export dialog stays open
    // ExportDialogModel keeps the path chosen (m_exportPath) before it writes.
    if (picked !== 'download') host.keepPlace('folder' in picked ? picked.folder : picked.handle);
    // (refused: the next export starts where this one did, as after a Cancel)
    const sink = sinkOf(picked, mime, () => host.keepPlace(startIn));
    /** On Cancel or an error the desktop removes the file it had started; here the empty one the save dialog made,
     *  and the next export starts where this one did (the browser can't start next to a removed file). */
    const dropPicked = async () => {
      if (picked !== 'download' && !('folder' in picked)) {
        await (picked.handle as unknown as { remove?(): Promise<void> }).remove?.().catch(() => {});
        host.keepPlace(startIn);
      }
    };

    // The audio formats and the video (AbstractAudioWriter, VideoWriter): the Export dialog goes first, as the desktop
    // hides it, then "Exporting audio…" or "Exporting…" with its bar and Cancel, a file per part in turn.
    if (isAudio(write) || write === 'mp4') {
      dialog.el.close();
      const progress = openProgress(t(isAudio(write) ? 'exportingAudio' : 'exporting'));
      progress.update(null, t('audioPreparing'));
      try {
        await host.begin(selected);
        for (const [at, notation] of selected.entries()) {
          const part = partProgress(progress, at, selected.length);
          const target: ExportTarget = { name: baseOf(notation), notation };
          let files: WrittenFile[] | null;
          if (isAudio(write)) {
            const [rate, bitRate, wav, flac] = choices.audio;
            const options: [number, number, number] =
              write === 'wav' ? [rate, wav, 0] : write === 'flac' ? [rate, flac, 0] : write === 'ogg' ? [rate, 0, 128] : [rate, 0, bitRate];
            files = await host.writeAudio(write, options, part, target);
          } else {
            const [rate, bitRate] = choices.audio;
            files = await host.writeVideo({ resolution: choices.video[0], flexible: choices.video[1] === 1 }, [rate, bitRate], part, target);
          }
          // Cancelled, or the sound did not start (the page said why).
          if (progress.cancelled || !files?.length) throw new Error('cancelled');
          await sink.write(files);
        }
        progress.close();
        host.tell(sink.done());
        appEvent('export', { formato: formatOf(write) });
        offerVitrine();
      } catch (error) {
        progress.close();
        await dropPicked();
        if (!progress.cancelled && !(error instanceof Error && error.message === 'cancelled')) host.tell(t('exportFailed', name, error instanceof Error ? error.message : String(error)));
      } finally {
        await host.end().catch(() => {});
      }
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
                    : write === 'brf'
                      ? [0, 0]
                      : [...choices.layout];
      const pageCounts = await host.begin(selected);
      // Notation::projectWorkTitle, and projectWorkTitleAndPartName for a part (the PDF's title): the work title, else
      // MasterScore::name(), which also titles the score's SVG
      const scoreName = await host.scoreName();
      const workTitle = host.workTitle() || scoreName;
      const titleOf = (notation: number) => (isMain(notation) ? workTitle : `${workTitle} - ${entryOf(notation).name}`);
      if (unit === 'multi') {
        // PdfWriter::writeList: the parts one after the other in one file, titled as the first one's project
        await sink.write(await host.write('pdf', options, { name: base, notations: selected, title: workTitle }));
      } else {
        for (const [at, notation] of selected.entries()) {
          const target: ExportTarget = { name: baseOf(notation), notation, pages: pageCounts[at], title: titleOf(notation) };
          // SvgWriter titles each page with score->name(): a part's name
          target.scoreName = isMain(notation) ? scoreName : entryOf(notation).name;
          await sink.write(await host.write(write as WriteFormat | 'png', options, target));
        }
      }
      host.tell(sink.done());
      // (item L22: the format alone, once for each export, whatever the parts and pages)
      appEvent('export', { formato: formatOf(write) });
      dialog.el.close();
      offerVitrine();
    } catch (error) {
      host.tell(t('exportFailed', name, error instanceof Error ? error.message : String(error)));
    } finally {
      await host.end().catch(() => {});
      busy = false;
      go.removeAttribute('aria-busy');
      go.textContent = t('exportGo');
    }
  });

  dialog.el.addEventListener('close', () => {
    // ExportDialogModel::updateExportInfo: the parts selected and the files, for the next time
    host.keepSelection(order.map((notation) => (notation === -1 ? '' : entryOf(notation).name)));
    choices.unit = unit === 'multi' ? 'multi' : 'part';
    saveChoices(choices);
    dialog.el.remove();
    opener?.focus({ preventScroll: true });
  });
  document.body.append(dialog.el);
  dialog.el.showModal();
  formatBox.focus();
}
