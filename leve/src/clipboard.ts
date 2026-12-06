/**
 * Item L9r4: MuseScore's clipboard on the system's, for pasting a copy made in another window of the app.
 *
 * The desktop puts a copy on the system's clipboard (NotationInteraction::copySelection: QMimeData with the selection's
 * MIME type, application/musescore/...), and every paste reads it from there (QApplication::clipboard()), so a copy in
 * one window pastes in another, and after a copy in another program the paste finds no MuseScore data and pastes
 * nothing (Score::cmdPaste: "Unsupported MIME data"). In the browser a page puts its own data on the system's clipboard
 * as a web custom format ("web " and a MIME type; MuseScore's types have two slashes and are no MIME type, so one format
 * carries both, as the engine worker keeps it: "<MIME type>\n<data>"). Reading it needs the "clipboard-read" permission
 * (the browser asks once). Where the browser has no custom formats, refuses, or the last copy here could not be put
 * on the system's clipboard, the paste takes the engine worker's clipboard (item L9g: the last copy in this window).
 *
 * Item L9r9: an image copied in another program pastes as on the desktop (Score::cmdPaste with QMimeData::hasImage: the
 * image saved as PNG and dropped on each element selected). Ctrl+V takes it from the browser's paste event (no
 * permission needed; main.ts), and the other pastes from the system's clipboard as above (an "image/png" item when
 * there is no MuseScore data). It goes to the engine as MuseScore's clipboard does, "image/png\n<base64 of the PNG>"
 * (leveedit.cpp's ClipboardMimeData), so Undo, Redo and a tab opened again replay it. A text from another program
 * pastes only into a text being edited (pasteIntoTextEdit), which is item L10c.
 */

/** The MIME type the engine takes an image pasted from another program by (ClipboardMimeData::IMAGE_FORMAT). */
export const IMAGE_FORMAT = 'image/png';

/** The bytes of `blob` in base64. */
async function base64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  for (let at = 0; at < bytes.length; at += 0x8000) binary += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
  return btoa(binary);
}

/** An image from another program as the engine's clipboard ("image/png\n<base64>"): a PNG as it is, another format the
 *  browser decodes saved as PNG, as Qt saves the clipboard's image (QImageProvider::saveAsPng); undefined when the
 *  browser can't decode it. */
export async function imageClipboard(blob: Blob): Promise<string | undefined> {
  let png: Blob | null = blob;
  if (blob.type !== IMAGE_FORMAT) {
    try {
      const bitmap = await createImageBitmap(blob);
      const canvas = document.createElement('canvas');
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      canvas.getContext('2d')!.drawImage(bitmap, 0, 0);
      bitmap.close();
      png = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, IMAGE_FORMAT));
    } catch {
      return undefined;
    }
  }
  return png ? `${IMAGE_FORMAT}\n${await base64(png)}` : undefined;
}

/** The first image of a paste event's data (a file of an image type), or undefined. */
export function pastedImage(data: DataTransfer | null): File | undefined {
  for (const item of data?.items ?? []) {
    if (item.kind === 'file' && item.type.startsWith('image/')) return item.getAsFile() ?? undefined;
  }
  return undefined;
}

/** Whether the system's clipboard can hold what is to be pasted: false after a copy here that did not reach it (then
 *  an image there is older than that copy, and the paste takes the worker's, as readSystemClipboard does). */
export function systemClipboardCurrent(): boolean {
  return lastWriteOk;
}

export const CLIPBOARD_FORMAT = 'web application/x-notavia-musescore';

/** Whether this browser takes the custom format (ClipboardItem.supports: Chromium 121 and later). */
function supported(): boolean {
  return (
    typeof ClipboardItem !== 'undefined' &&
    typeof ClipboardItem.supports === 'function' &&
    ClipboardItem.supports(CLIPBOARD_FORMAT) &&
    typeof navigator.clipboard?.write === 'function' &&
    typeof navigator.clipboard?.read === 'function'
  );
}

/** Whether the last copy here is on the system's clipboard too (else a paste takes the worker's). */
let lastWriteOk = true;

/** A copy, a cut or a swap: what it put on MuseScore's clipboard, on the system's too. */
export async function putOnSystemClipboard(clipboard: string): Promise<void> {
  lastWriteOk = false;
  if (!supported()) return;
  try {
    const blob = new Blob([clipboard], { type: CLIPBOARD_FORMAT.slice(4) });
    await navigator.clipboard.write([new ClipboardItem({ [CLIPBOARD_FORMAT]: blob })]);
    lastWriteOk = true;
  } catch {
    // (no permission, or the page has no focus: the paste takes the worker's)
  }
}

/** A paste: MuseScore's clipboard as the system's has it ('' when it holds something else), or undefined when it can't
 *  be read (then the worker's). */
export async function readSystemClipboard(): Promise<string | undefined> {
  if (!lastWriteOk || !supported()) return undefined;
  try {
    const state = await navigator.permissions?.query({ name: 'clipboard-read' as PermissionName }).catch(() => undefined);
    if (state?.state === 'denied') return undefined;
    const items = await navigator.clipboard.read();
    for (const item of items) {
      if (item.types.includes(CLIPBOARD_FORMAT)) return await (await item.getType(CLIPBOARD_FORMAT)).text();
    }
    // Item L9r9: an image from another program (Score::cmdPaste: MuseScore's formats first, then hasImage)
    for (const item of items) {
      if (item.types.includes(IMAGE_FORMAT)) return (await imageClipboard(await item.getType(IMAGE_FORMAT))) ?? '';
    }
    return '';
  } catch {
    return undefined;
  }
}
