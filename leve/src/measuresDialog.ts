// Item L10b: what Add > Measures and Add > Image ask before they act, downloaded when first used.
// - The number of measures (MuseScore's SelectMeasuresCountDialog, musescore://notation/selectmeasurescount): "Insert
//   before selection…", "Insert after selection…", "Insert at start of score…" and "Insert at end of score…" open it
//   (NotationActionController::addMeasures). One spin box, 1 to 999 in whole numbers, starting at 1 each time; Enter and
//   OK insert that many, Cancel and Esc nothing.
// - The image file (NotationActionController::addImage: selectOpeningFileSync "Insert Image" with its filters), read and
//   given to the engine as "<name>\n<base64 of its bytes>".
import { button, makeDialog } from './dialog';
import { ANDROID, setAccept } from './fileAccept';
import { lang, t } from './i18n';

export const MEASURES_MIN = 1;
export const MEASURES_MAX = 999;

/** Opens the dialog, titled as the action that opened it; `insert` gets the count OK chose. Focus goes back to where it
 *  was when it closes. */
export async function openMeasuresCountDialog(title: string, insert: (count: number) => void): Promise<void> {
  const { MEASURES_TEXTS: text } = await import('./measuresData');
  document.getElementById('measures-dlg')?.remove();
  const dialog = makeDialog('measures-dlg', title);

  const input = document.createElement('input');
  input.type = 'number';
  input.id = 'measures-count';
  input.min = String(MEASURES_MIN);
  input.max = String(MEASURES_MAX);
  input.step = '1';
  input.inputMode = 'numeric';
  input.value = String(MEASURES_MIN);
  const label = document.createElement('label');
  label.htmlFor = input.id;
  label.textContent = text.count[lang];
  const line = document.createElement('div');
  line.className = 'dlg-num dlg-measures-row';
  line.append(label, input);
  dialog.body.append(line);
  const ok = button(t('ok'), 'btn primary');
  ok.id = 'measures-ok';
  dialog.foot.append(dialog.cancel, ok);

  /** The spin box keeps its value in range, and the last one it had when it is not a number (IncrementalPropertyControl). */
  let last = MEASURES_MIN;
  const inRange = (): number => {
    const value = Math.round(Number(input.value));
    return input.value.trim() === '' || Number.isNaN(value) ? last : Math.min(MEASURES_MAX, Math.max(MEASURES_MIN, value));
  };
  input.addEventListener('change', () => {
    last = inRange();
    input.value = String(last);
  });
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      ok.click();
    }
  });
  ok.addEventListener('click', () => {
    const count = inRange();
    dialog.el.close();
    insert(count);
  });

  dialog.el.addEventListener('close', () => dialog.el.remove());
  document.body.append(dialog.el);
  dialog.el.showModal();
  input.focus();
  input.select();
}

/** The suffixes addImage's filters take (and addImageToItem: suffixToType) */
const IMAGE_SUFFIXES = ['svg', 'svgz', 'jpg', 'jpeg', 'png', 'bmp', 'tif', 'tiff'];

/** The bytes of a file in base64, a part at a time (btoa takes a string of bytes, and a long one at once is slow). */
function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

/** The system's open dialog for an image (the desktop's filters: all supported files first, then each kind, then all
 *  files), and what the engine takes: "<name>\n<base64>"; null when the user cancels. */
export async function pickImage(): Promise<string | null> {
  const { MEASURES_TEXTS: text } = await import('./measuresData');
  const word = (key: keyof typeof text): string => text[key][lang];
  const read = async (file: File): Promise<string> => `${file.name}\n${toBase64(new Uint8Array(await file.arrayBuffer()))}`;
  const picker = window as unknown as { showOpenFilePicker?: (options: object) => Promise<FileSystemFileHandle[]> };
  if (typeof picker.showOpenFilePicker === 'function') {
    const kinds: [string, Record<string, string[]>][] = [
      [word('allSupported'), { 'image/*': IMAGE_SUFFIXES.map((s) => `.${s}`) }],
      [word('svg'), { 'image/svg+xml': ['.svg', '.svgz'] }],
      [word('jpeg'), { 'image/jpeg': ['.jpg', '.jpeg'] }],
      [word('png'), { 'image/png': ['.png'] }],
      [word('bmp'), { 'image/bmp': ['.bmp'] }],
      [word('tiff'), { 'image/tiff': ['.tif', '.tiff'] }],
    ];
    try {
      const [handle] = await picker.showOpenFilePicker({
        id: 'notavia-image',
        types: kinds.map(([description, accept]) => ({ description, accept })),
      });
      return await read(await handle.getFile());
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return null;
      console.warn('the open dialog was refused, using the file input:', error);
    }
  }
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    // (a picker only of pictures: Android knows their types and shows its photos)
    if (ANDROID) input.accept = IMAGE_SUFFIXES.map((suffix) => `.${suffix}`).join(',');
    else setAccept(input, IMAGE_SUFFIXES);
    input.hidden = true;
    input.setAttribute('aria-label', word('insertImage'));
    document.body.append(input);
    input.addEventListener('change', () => {
      const file = input.files?.[0];
      input.remove();
      resolve(file ? read(file) : null);
    });
    input.addEventListener('cancel', () => {
      input.remove();
      resolve(null);
    });
    input.click();
  });
}
