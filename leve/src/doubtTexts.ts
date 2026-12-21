// The texts of the notes to check (doubtBar.ts, item L23o of docs/LEVE.md) in the app's seven languages, downloaded only
// with it.
import { lang, type Lang } from './i18n';

const en = {
  title: 'Notes to check',
  many: '%1 notes to check',
  one: '1 note to check',
  at: 'Note %1 of %2 to check, measure %3',
  none: 'No marked notes left to check.',
  hint: 'The ringed notes are the ones the converter was least sure of. There can be mistakes in others, and notes missing.',
  before: 'Previous note to check',
  next: 'Next note to check',
  right: 'It’s right',
  close: 'Hide the notes to check',
};
type DoubtTexts = Record<keyof typeof en, string>;

const pt: DoubtTexts = {
  title: 'Notas para conferir',
  many: '%1 notas para conferir',
  one: '1 nota para conferir',
  at: 'Nota %1 de %2 para conferir, compasso %3',
  none: 'Nenhuma nota marcada para conferir.',
  hint: 'As notas com um anel são as que deixaram o conversor com menos certeza. Pode haver erros em outras, e notas faltando.',
  before: 'Nota anterior para conferir',
  next: 'Próxima nota para conferir',
  right: 'Está certa',
  close: 'Esconder as notas para conferir',
};
const es: DoubtTexts = {
  title: 'Notas por revisar',
  many: '%1 notas por revisar',
  one: '1 nota por revisar',
  at: 'Nota %1 de %2 por revisar, compás %3',
  none: 'No quedan notas marcadas por revisar.',
  hint: 'Las notas con un anillo son aquellas de las que el conversor estaba menos seguro. Puede haber errores en otras, y notas que falten.',
  before: 'Nota anterior por revisar',
  next: 'Siguiente nota por revisar',
  right: 'Está bien',
  close: 'Ocultar las notas por revisar',
};
const fr: DoubtTexts = {
  title: 'Notes à vérifier',
  many: '%1 notes à vérifier',
  one: '1 note à vérifier',
  at: 'Note %1 sur %2 à vérifier, mesure %3',
  none: 'Plus aucune note marquée à vérifier.',
  hint: 'Les notes entourées sont celles dont le convertisseur était le moins sûr. Il peut y avoir des erreurs ailleurs, et des notes manquantes.',
  before: 'Note précédente à vérifier',
  next: 'Note suivante à vérifier',
  right: 'Elle est juste',
  close: 'Masquer les notes à vérifier',
};
const de: DoubtTexts = {
  title: 'Noten zum Prüfen',
  many: '%1 Noten zum Prüfen',
  one: '1 Note zum Prüfen',
  at: 'Note %1 von %2 zum Prüfen, Takt %3',
  none: 'Keine markierten Noten mehr zu prüfen.',
  hint: 'Bei den eingekreisten Noten war der Konverter am unsichersten. Auch andere können falsch sein, und Noten können fehlen.',
  before: 'Vorherige Note zum Prüfen',
  next: 'Nächste Note zum Prüfen',
  right: 'Stimmt so',
  close: 'Noten zum Prüfen ausblenden',
};
const ja: DoubtTexts = {
  title: '確認する音符',
  many: '確認する音符：%1 個',
  one: '確認する音符：1 個',
  at: '確認する音符 %1 / %2（%3 小節目）',
  none: '確認する印付きの音符はもうありません。',
  hint: '丸で囲まれた音符は、変換時に最も確信が持てなかったものです。ほかの音符にも誤りや抜けがあるかもしれません。',
  before: '前の確認する音符',
  next: '次の確認する音符',
  right: 'これで正しい',
  close: '確認する音符を隠す',
};
const zh: DoubtTexts = {
  title: '待检查的音符',
  many: '%1 个待检查的音符',
  one: '1 个待检查的音符',
  at: '待检查的音符 %1 / %2，第 %3 小节',
  none: '没有待检查的标记音符了。',
  hint: '带圆圈的音符是转换时最不确定的音符。其他音符也可能有错，也可能有遗漏。',
  before: '上一个待检查的音符',
  next: '下一个待检查的音符',
  right: '没有错',
  close: '隐藏待检查的音符',
};

export const DOUBT_TEXTS: Record<Lang, DoubtTexts> = { en, pt, es, fr, de, ja, zh };
/** A text in the app's language, with %1, %2 and %3 filled in. */
export const dt = (key: keyof typeof en, ...values: (string | number)[]): string =>
  values.reduce<string>((text, value, i) => text.replace(`%${i + 1}`, String(value)), DOUBT_TEXTS[lang][key]);
