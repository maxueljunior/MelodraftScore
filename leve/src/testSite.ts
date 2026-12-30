// A test site (item L71 of docs/LEVE.md): the app at an address that starts with "teste." (addresses.ts), where something
// not in the app yet is tried. It says so, in a band that closes; its scores are kept by address, so they are not the
// app's; and Convert file, whose service answers the app alone, says so instead of failing. Nothing here runs elsewhere.
import './testSite.css';
import { button } from './dialog';
import { lang, type Lang } from './i18n';

const TEXTS: Record<Lang, { band: string; close: string; convert: string }> = {
  en: {
    band: 'This is a test version. Scores made here do not appear in the real app: to keep one, save the file.',
    close: 'Close',
    convert: 'Converting files does not work in this test version. Use it in the app, at app.melodraft.com.',
  },
  pt: {
    band: 'Esta é uma versão de teste. As partituras daqui não aparecem no app de verdade: para guardar uma, salve o arquivo.',
    close: 'Fechar',
    convert: 'Converter arquivos não funciona nesta versão de teste. Use no app, em app.melodraft.com.',
  },
  es: {
    band: 'Esta es una versión de prueba. Las partituras de aquí no aparecen en la aplicación de verdad: para conservar una, guarda el archivo.',
    close: 'Cerrar',
    convert: 'Convertir archivos no funciona en esta versión de prueba. Úsalo en la aplicación, en app.melodraft.com.',
  },
  fr: {
    band: 'Ceci est une version de test. Les partitions créées ici n’apparaissent pas dans la vraie application : pour en garder une, enregistrez le fichier.',
    close: 'Fermer',
    convert: 'La conversion de fichiers ne marche pas dans cette version de test. Utilisez-la dans l’application, sur app.melodraft.com.',
  },
  de: {
    band: 'Dies ist eine Testversion. Partituren von hier erscheinen nicht in der richtigen App: Speichern Sie die Datei, um eine zu behalten.',
    close: 'Schließen',
    convert: 'Dateien umwandeln geht in dieser Testversion nicht. Nutzen Sie es in der App unter app.melodraft.com.',
  },
  ja: {
    band: 'これはテスト版です。ここで作った楽譜は本番のアプリには表示されません。残すにはファイルを保存してください。',
    close: '閉じる',
    convert: 'このテスト版ではファイルの変換は使えません。app.melodraft.com のアプリでお使いください。',
  },
  zh: {
    band: '这是测试版。这里的乐谱不会出现在正式应用中：要保留乐谱，请保存文件。',
    close: '关闭',
    convert: '此测试版不能转换文件。请在 app.melodraft.com 的应用中使用。',
  },
};
export const noConvertHere = (): string => TEXTS[lang].convert;

const CLOSED = 'leve.testBand';
export function showTestBand(heading: HTMLElement): void {
  try {
    if (localStorage.getItem(CLOSED)) return;
  } catch {
    // (no storage: it is shown)
  }
  const band = document.createElement('section');
  band.className = 'ts';
  const text = document.createElement('p');
  text.id = 'test-band';
  text.textContent = TEXTS[lang].band;
  band.setAttribute('aria-labelledby', text.id);
  const close = button('', 'b ic');
  close.innerHTML = '<svg class="i" aria-hidden="true"><use href="#i-close"/></svg>';
  close.setAttribute('aria-label', TEXTS[lang].close);
  close.title = TEXTS[lang].close;
  close.addEventListener('click', () => {
    band.remove();
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
    try {
      localStorage.setItem(CLOSED, '1');
    } catch {
      // (closed for this visit)
    }
  });
  band.append(text, close);
  heading.after(band);
}
