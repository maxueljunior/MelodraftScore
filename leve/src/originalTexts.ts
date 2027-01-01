// The texts of the original's pane (original.ts, item L23n of docs/LEVE.md) in the app's seven languages, downloaded
// only with it.
import { lang, type Lang } from './i18n';

const en = {
  original: 'Original',
  hint: 'Select a measure here or in the score to see it in both.',
  zoomIn: 'Zoom in on the original',
  zoomOut: 'Zoom out of the original',
  fit: 'Fit the original to the width',
  close: 'Close the original',
  resize: 'Change the size of the original',
  loading: 'Opening the original…',
  failed: 'The original could not be shown. The score is not affected.',
  page: 'Page %1 of the original',
  somePages: 'Pages %2 of %1',
  empty: 'Page %1: no music was found here',
};
type OriginalTexts = Record<keyof typeof en, string>;

const pt: OriginalTexts = {
  original: 'Original',
  hint: 'Selecione um compasso aqui ou na partitura: ele aparece marcado nos dois.',
  zoomIn: 'Aumentar o original',
  zoomOut: 'Diminuir o original',
  fit: 'Ajustar o original à largura',
  close: 'Fechar o original',
  resize: 'Mudar o tamanho do original',
  loading: 'Abrindo o original…',
  failed: 'Não foi possível mostrar o original. A partitura não é afetada.',
  page: 'Página %1 do original',
  somePages: 'Páginas %2 de %1',
  empty: 'Página %1: não achamos música aqui',
};
const es: OriginalTexts = {
  original: 'Original',
  hint: 'Selecciona un compás aquí o en la partitura para verlo en los dos.',
  zoomIn: 'Ampliar el original',
  zoomOut: 'Reducir el original',
  fit: 'Ajustar el original al ancho',
  close: 'Cerrar el original',
  resize: 'Cambiar el tamaño del original',
  loading: 'Abriendo el original…',
  failed: 'No se pudo mostrar el original. La partitura no se ve afectada.',
  page: 'Página %1 del original',
  somePages: 'Páginas %2 de %1',
  empty: 'Página %1: no se encontró música aquí',
};
const fr: OriginalTexts = {
  original: 'Original',
  hint: 'Sélectionnez une mesure ici ou dans la partition pour la voir dans les deux.',
  zoomIn: 'Agrandir l’original',
  zoomOut: 'Réduire l’original',
  fit: 'Ajuster l’original à la largeur',
  close: 'Fermer l’original',
  resize: 'Modifier la taille de l’original',
  loading: 'Ouverture de l’original…',
  failed: 'Impossible d’afficher l’original. La partition n’est pas affectée.',
  page: 'Page %1 de l’original',
  somePages: 'Pages %2 de %1',
  empty: 'Page %1 : aucune musique trouvée ici',
};
const de: OriginalTexts = {
  original: 'Original',
  hint: 'Wählen Sie hier oder in der Partitur einen Takt aus, um ihn in beiden zu sehen.',
  zoomIn: 'Original vergrößern',
  zoomOut: 'Original verkleinern',
  fit: 'Original an die Breite anpassen',
  close: 'Original schließen',
  resize: 'Größe des Originals ändern',
  loading: 'Original wird geöffnet…',
  failed: 'Das Original konnte nicht angezeigt werden. Die Partitur ist davon nicht betroffen.',
  page: 'Seite %1 des Originals',
  somePages: 'Seiten %2 aus %1',
  empty: 'Seite %1: hier wurden keine Noten gefunden',
};
const ja: OriginalTexts = {
  original: '元の楽譜',
  hint: 'ここかスコアで小節を選択すると、両方に表示されます。',
  zoomIn: '元の楽譜を拡大',
  zoomOut: '元の楽譜を縮小',
  fit: '元の楽譜を幅に合わせる',
  close: '元の楽譜を閉じる',
  resize: '元の楽譜のサイズを変更',
  loading: '元の楽譜を開いています…',
  failed: '元の楽譜を表示できませんでした。スコアに影響はありません。',
  page: '元の楽譜の %1 ページ',
  somePages: '%2 ページ、%1',
  empty: '%1 ページ：音楽は見つかりませんでした',
};
const zh: OriginalTexts = {
  original: '原件',
  hint: '在此处或乐谱中选择一个小节，即可在两边同时查看。',
  zoomIn: '放大原件',
  zoomOut: '缩小原件',
  fit: '使原件适合宽度',
  close: '关闭原件',
  resize: '更改原件的大小',
  loading: '正在打开原件…',
  failed: '无法显示原件。乐谱不受影响。',
  page: '原件第 %1 页',
  somePages: '第 %2 页，%1',
  empty: '第 %1 页：这里没有找到音乐',
};

export const ORIGINAL_TEXTS: Record<Lang, OriginalTexts> = { en, pt, es, fr, de, ja, zh };
/** A text in the app's language, with %1 and %2 filled in. */
export const ot = (key: keyof typeof en, ...values: (string | number)[]): string => ORIGINAL_TEXTS[lang][key].replace(/%(\d)/g, (_, n: string) => String(values[Number(n) - 1] ?? ''));
