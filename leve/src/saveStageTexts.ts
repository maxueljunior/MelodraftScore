// The words of the sign of a save (saveStage.ts, item L87 of docs/LEVE-REGISTRO.md) in the app's seven languages: short, as on
// a phone they have some 100px. The whole sentence, for the screen reader, is main.ts's.
import type { CloudName } from './cloudConfig';
import type { Lang } from './languages';

export type SavePlace = 'device' | 'downloads' | CloudName;
export type SaveState = 'saving' | 'saved' | 'downloaded' | 'failed';

export const STAGE_TEXTS: Record<Lang, Record<SaveState | 'device' | 'downloads', string>> = {
  en: { saving: 'Saving…', saved: 'Saved', downloaded: 'Downloaded', failed: 'Not saved', device: 'On this device', downloads: 'In your downloads' },
  pt: { saving: 'Salvando…', saved: 'Salva', downloaded: 'Baixada', failed: 'Não foi salva', device: 'Neste aparelho', downloads: 'Nos seus downloads' },
  es: { saving: 'Guardando…', saved: 'Guardada', downloaded: 'Descargada', failed: 'No se guardó', device: 'En este dispositivo', downloads: 'En sus descargas' },
  fr: { saving: 'Enregistrement…', saved: 'Enregistrée', downloaded: 'Téléchargée', failed: 'Non enregistrée', device: 'Sur cet appareil', downloads: 'Dans Téléchargements' },
  de: { saving: 'Speichert…', saved: 'Gespeichert', downloaded: 'Heruntergeladen', failed: 'Nicht gespeichert', device: 'Auf diesem Gerät', downloads: 'In Ihren Downloads' },
  ja: { saving: '保存中…', saved: '保存しました', downloaded: 'ダウンロード', failed: '保存できません', device: 'このデバイス', downloads: '完了しました' },
  zh: { saving: '正在保存…', saved: '已保存', downloaded: '已下载', failed: '未保存', device: '在此设备上', downloads: '在下载内容中' },
};
/** The services' own names, never translated */
export const PLACES: Record<CloudName, string> = { google: 'Google Drive', microsoft: 'OneDrive' };
