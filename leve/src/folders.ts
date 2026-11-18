// Opening an uncompressed score folder (item L6e of docs/LEVE.md). MuseScore saves a score as a folder that holds
// "<name>.mscx" and the other files a .mscz holds (the style, the parts in Excerpts/, the settings), and opens it by
// its main file, reading the other files next to it (MscReader::DirReader). A browser gives the page the file the
// user picked, not the folder it is in, so the page asks for the folder too, as the prototype does (item 2g of
// docs/PARIDADE.md): with the folder picker (Chrome, Edge), or an <input webkitdirectory> (Firefox, Safari). This
// module is downloaded only when an .mscx is opened.
import { button, makeDialog } from './dialog';
import { t } from './i18n';
import type { WrittenFile } from './protocol';

/** What MscReader reads of a folder besides the main file: these files at the top, and these folders. Nothing else
 *  is taken (a score saved in Documents would otherwise bring the whole folder along). */
const FOLDER_FILES = ['score_style.mss', 'chordlist.xml', 'audio.ogg', 'audiosettings.json', 'viewsettings.json', 'automation.json'];
const FOLDER_DIRS = ['META-INF', 'Thumbnails', 'Pictures', 'Excerpts'];

const wanted = (path: string) => FOLDER_FILES.includes(path) || FOLDER_DIRS.some((dir) => path.startsWith(`${dir}/`));

interface DirPicker {
  showDirectoryPicker?(options: { id?: string; mode?: 'read' | 'readwrite'; startIn?: FileSystemHandle }): Promise<FileSystemDirectoryHandle>;
}
const picker = window as unknown as DirPicker;
type Entries = { entries(): AsyncIterable<[string, FileSystemHandle]> };

/** A score folder as read: its folder's name, the main file, the other files the engine reads (paths in the folder),
 *  and, with the folder picker, the folder itself (where File > Save writes back). */
export interface ScoreFolder {
  folderName: string;
  main: File;
  files: WrittenFile[];
  dir?: FileSystemDirectoryHandle;
}

/** Why a folder did not open: the user cancelled, or the folder picked does not hold the file. */
export type NoFolder = { reason: 'cancel' } | { reason: 'notInFolder'; folderName: string };

/** Whether this browser can give the page a folder at all (not on a phone or a tablet). */
export const canOpenFolder = () =>
  typeof picker.showDirectoryPicker === 'function' || 'webkitdirectory' in HTMLInputElement.prototype;

const bytesOf = async (file: Blob) => new Uint8Array(await file.arrayBuffer());

async function readTree(dir: FileSystemDirectoryHandle, prefix: string, out: WrittenFile[]): Promise<void> {
  for await (const [name, entry] of (dir as unknown as Entries).entries()) {
    if (entry.kind === 'directory') await readTree(entry as FileSystemDirectoryHandle, `${prefix}${name}/`, out);
    else out.push({ path: `${prefix}${name}`, bytes: await bytesOf(await (entry as FileSystemFileHandle).getFile()) });
  }
}

/** The same file, the one picked and the one in the folder: the browser gives no path to compare, so the bytes. */
async function sameFile(a: File, b: File): Promise<boolean> {
  if (a.size !== b.size) return false;
  const [x, y] = await Promise.all([bytesOf(a), bytesOf(b)]);
  return x.every((byte, i) => byte === y[i]);
}

/** Reads a score folder from the folder picker's answer. With the file's handle (the browser's open dialog, item
 *  L6k), the file must be right in the folder, as the prototype checks (resolve); without it, the file of the same
 *  name in the folder must have the same bytes. */
export async function readFolder(dir: FileSystemDirectoryHandle, chosen: File, handle?: FileSystemFileHandle): Promise<ScoreFolder | NoFolder> {
  const notIn: NoFolder = { reason: 'notInFolder', folderName: dir.name };
  let main: File;
  try {
    main = await (await dir.getFileHandle(chosen.name)).getFile();
  } catch {
    return notIn;
  }
  if (handle) {
    const where = await (dir as unknown as { resolve(h: FileSystemHandle): Promise<string[] | null> }).resolve(handle).catch(() => null);
    if (where?.length !== 1) return notIn;
  } else if (!(await sameFile(main, chosen))) {
    return notIn;
  }
  const files: WrittenFile[] = [];
  for (const name of FOLDER_FILES) {
    try {
      files.push({ path: name, bytes: await bytesOf(await (await dir.getFileHandle(name)).getFile()) });
    } catch {
      // not in this score
    }
  }
  for (const name of FOLDER_DIRS) {
    let sub: FileSystemDirectoryHandle;
    try {
      sub = await dir.getDirectoryHandle(name);
    } catch {
      continue;
    }
    await readTree(sub, `${name}/`, files);
  }
  return { folderName: dir.name, main, files, dir };
}

/** The same from an <input webkitdirectory>'s files, each with webkitRelativePath "<folder>/<path>". */
export async function readInputFolder(list: File[], chosen: File): Promise<ScoreFolder | NoFolder> {
  const folderName = (list[0]?.webkitRelativePath || '').split('/')[0];
  const inFolder = (file: File) => {
    const [root, ...rest] = (file.webkitRelativePath || '').split('/');
    return root === folderName ? rest.join('/') : '';
  };
  const main = list.find((file) => inFolder(file) === chosen.name);
  if (!main || !(await sameFile(main, chosen))) return { reason: 'notInFolder', folderName };
  const files: WrittenFile[] = [];
  for (const file of list) {
    const path = inFolder(file);
    if (path && wanted(path)) files.push({ path, bytes: await bytesOf(file) });
  }
  return { folderName, main, files };
}

function pickWithInput(): Promise<File[] | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.webkitdirectory = true;
    input.hidden = true;
    const done = (files: File[] | null) => {
      input.remove();
      resolve(files);
    };
    input.addEventListener('change', () => done(input.files?.length ? [...input.files] : null));
    input.addEventListener('cancel', () => done(null));
    document.body.append(input);
    input.click();
  });
}

/** Runs `ask` (which opens a browser dialog) in a click on a small dialog of the page, for when the browser refuses
 *  it without one: the click that chose the file is used up by then. null when the user cancels. */
function inAClick<T>(question: string, ask: () => Promise<T | null>): Promise<T | null> {
  return new Promise((resolve) => {
    const dialog = makeDialog('folder-dlg', t('chooseFolder').replace(/…$/, ''));
    const text = document.createElement('p');
    text.className = 'dlg-text';
    text.textContent = question;
    dialog.body.append(text);
    const go = button(t('chooseFolder'), 'btn primary');
    let picked: T | null = null;
    go.addEventListener('click', async () => {
      try {
        picked = await ask();
        if (picked !== null) dialog.el.close();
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

/** Asks for the folder of an .mscx the user picked, and reads from it what MuseScore reads. With the file's handle
 *  (the browser's open dialog), the folder picker starts where the file is, as in the prototype (startIn); without
 *  it, where the last folder was picked (the id). */
export async function askFolder(chosen: File, handle?: FileSystemFileHandle): Promise<ScoreFolder | NoFolder> {
  const question = t('openFolderAsk', chosen.name, chosen.name.replace(/\.mscx$/i, ''));
  if (typeof picker.showDirectoryPicker === 'function') {
    const ask = () => picker.showDirectoryPicker!({ id: 'notavia-open', mode: 'read', ...(handle ? { startIn: handle } : {}) });
    let dir: FileSystemDirectoryHandle | null = null;
    try {
      dir = await ask();
    } catch (error) {
      // Refused without a click: a small dialog asks for one. Cancelled: nothing opens.
      if (!(error instanceof DOMException && error.name === 'AbortError')) dir = await inAClick(question, ask);
    }
    return dir ? readFolder(dir, chosen, handle) : { reason: 'cancel' };
  }
  // An input needs a click to open its dialog, always.
  const list = await inAClick(question, pickWithInput);
  return list ? readInputFolder(list, chosen) : { reason: 'cancel' };
}
