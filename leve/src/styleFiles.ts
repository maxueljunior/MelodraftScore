// Format > Load style and Save style (item L10j): the score's style from a .mss file and to one
// (NotationActionController's loadStyle and saveStyle). Downloaded when first used.
import { setAccept } from './fileAccept';
import { lang } from './i18n';
import { download, escapeFileName, pickFile, writeOrDownload } from './saving';

const KIND = {
  description: { en: 'Style files', pt: 'Arquivos de estilo', es: 'Archivos de estilo', fr: 'Fichiers de style', de: 'Stildateien', ja: 'スタイルファイル', zh: '样式文件' }[lang],
  mime: 'application/xml',
  suffix: 'mss',
};

/** Item L10j3: a chord symbols' file */
const CHORDS = {
  description: { en: 'Chord symbols files', pt: 'Arquivos de cifras', es: 'Archivos de cifrado', fr: 'Fichiers d’accords', de: 'Akkordsymbol-Dateien', ja: 'コードネームのファイル', zh: '和弦记号文件' }[lang],
  mime: 'application/xml',
  suffix: 'xml',
};

/** The text of the style file chosen, or null */
export const pickStyle = async (): Promise<string | null> => (await pick(KIND))?.text() ?? null;

/** The chord symbols' file chosen, or null */
export async function pickChords(): Promise<{ name: string; text: string } | null> {
  const file = await pick(CHORDS);
  return file && { name: file.name, text: await file.text() };
}

async function pick(kind: typeof KIND): Promise<File | null> {
  const picker = window as unknown as { showOpenFilePicker?: (options: object) => Promise<FileSystemFileHandle[]> };
  if (typeof picker.showOpenFilePicker === 'function') {
    try {
      const [handle] = await picker.showOpenFilePicker({
        id: 'notavia-style',
        excludeAcceptAllOption: true,
        types: [{ description: kind.description, accept: { [kind.mime]: [`.${kind.suffix}`] } }],
      });
      return await handle.getFile();
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return null;
      console.warn('the open dialog was refused, using the file input:', error);
    }
  }
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    setAccept(input, [kind.suffix]);
    input.hidden = true;
    document.body.append(input);
    const done = (file: File | undefined): void => {
      input.remove();
      resolve(file ?? null);
    };
    input.addEventListener('change', () => done(input.files?.[0]));
    input.addEventListener('cancel', () => done(undefined));
    input.click();
  });
}

/** Saves the style, which `styleOf` gives once it is known where */
export async function saveStyle(title: string, styleOf: () => Promise<string | null>): Promise<void> {
  const name = `${escapeFileName(title)}.mss`;
  const picked = await pickFile(name, [KIND], 'notavia-style');
  if (picked === 'cancel') return;
  const style = await styleOf();
  if (style === null) return;
  const bytes = new TextEncoder().encode(style);
  if (picked === 'download') download(name, bytes, KIND.mime);
  else await writeOrDownload(picked.handle, bytes, KIND.mime, true);
}
