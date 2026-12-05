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
 * An image or a text from another program is item L9r9.
 */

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
    return '';
  } catch {
    return undefined;
  }
}
