// Format > Load style and Save style (item L10j): the score's style from a .mss file and to one
// (NotationActionController's loadStyle and saveStyle). Downloaded when first used.
import { setAccept } from './fileAccept';
import { lang } from './i18n';
import { download, escapeFileName, pickFile, writeFile } from './saving';

const KIND = {
  description: { en: 'Style files', pt: 'Arquivos de estilo', es: 'Archivos de estilo', fr: 'Fichiers de style', de: 'Stildateien', ja: 'スタイルファイル', zh: '样式文件' }[lang],
  mime: 'application/xml',
  suffix: 'mss',
};

/** The text of the style file chosen, or null */
export async function pickStyle(): Promise<string | null> {
  const picker = window as unknown as { showOpenFilePicker?: (options: object) => Promise<FileSystemFileHandle[]> };
  if (typeof picker.showOpenFilePicker === 'function') {
    try {
      const [handle] = await picker.showOpenFilePicker({
        id: 'notavia-style',
        excludeAcceptAllOption: true,
        types: [{ description: KIND.description, accept: { [KIND.mime]: ['.mss'] } }],
      });
      return await (await handle.getFile()).text();
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return null;
      console.warn('the open dialog was refused, using the file input:', error);
    }
  }
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    setAccept(input, ['mss']);
    input.hidden = true;
    document.body.append(input);
    const done = (file: File | undefined): void => {
      input.remove();
      resolve(file ? file.text() : null);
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
  else await writeFile(picked.handle, bytes);
}
