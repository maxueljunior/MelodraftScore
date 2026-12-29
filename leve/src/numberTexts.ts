// The texts of "Number every measure" (numberBar.ts and convertFile.ts, item L49 of docs/LEVE.md) in the app's seven
// languages, downloaded only with a conversion. The place is the menus' own names.
import { lang, type Lang } from './i18n';

const en = {
  number: 'Number every measure',
  place: 'Also in Format > Style > Measure numbers.',
  close: 'Close',
  failed: 'The numbers could not be changed. Try again.',
};
type NumberTexts = Record<keyof typeof en, string>;

export const NUMBER_TEXTS: Record<Lang, NumberTexts> = {
  en,
  pt: {
    number: 'Numerar todos os compassos',
    place: 'Também em Formatar > Estilo > Número dos compassos.',
    close: 'Fechar',
    failed: 'Não foi possível mudar os números. Tente de novo.',
  },
  es: {
    number: 'Numerar todos los compases',
    place: 'También en Formato > Estilo > Números de compás.',
    close: 'Cerrar',
    failed: 'No se pudieron cambiar los números. Inténtalo de nuevo.',
  },
  fr: {
    number: 'Numéroter toutes les mesures',
    place: 'Aussi dans Format > Style > Numéros de mesure.',
    close: 'Fermer',
    failed: 'Les numéros n’ont pas pu être changés. Réessayez.',
  },
  de: {
    number: 'Alle Takte nummerieren',
    place: 'Auch unter Formatierung > Stil > Taktnummern.',
    close: 'Schließen',
    failed: 'Die Nummern konnten nicht geändert werden. Versuchen Sie es noch einmal.',
  },
  ja: {
    number: 'すべての小節に番号を付ける',
    place: '「フォーマット > スタイル > 小節番号」でも変更できます。',
    close: '閉じる',
    failed: '番号を変更できませんでした。もう一度お試しください。',
  },
  zh: {
    number: '给所有小节编号',
    place: '也可以在“格式 > 样式 > 小节号”中设置。',
    close: '关闭',
    failed: '无法更改编号，请重试。',
  },
};
export const nt = (key: keyof NumberTexts): string => NUMBER_TEXTS[lang][key];
