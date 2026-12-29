// The texts of the same mark on almost every note (sameMarkBar.ts, item L50c of docs/LEVE.md) in the app's seven
// languages, downloaded only with it. {0} is the mark's name.
import { lang, type Lang } from './i18n';
import type { MarkName } from './sameMark';

const en = {
  title: 'The same mark on the notes',
  all: 'Every note has {0}. Is the original like this?',
  almost: 'Almost every note has {0}. Is the original like this?',
  hint: 'If not, take it off all of them at once. You can undo it.',
  out: 'Remove from all',
  right: 'It’s right',
  done: 'Removed from all the notes.',
  failed: 'It could not be removed. Try again.',
  Staccato: 'a staccato',
  Staccatissimo: 'a staccatissimo',
  Tenuto: 'a tenuto',
  Accent: 'an accent',
  Marcato: 'a marcato',
  other: 'the same mark',
} satisfies Record<MarkName, string> & Record<string, string>;
type SameMarkTexts = Record<keyof typeof en, string>;

const pt: SameMarkTexts = {
  title: 'O mesmo sinal nas notas',
  all: 'Todas as notas têm {0}. No original é assim?',
  almost: 'Quase todas as notas têm {0}. No original é assim?',
  hint: 'Se não é, tire de todas de uma vez. Dá para desfazer.',
  out: 'Tirar de todas',
  right: 'Está certo',
  done: 'Tirado de todas as notas.',
  failed: 'Não foi possível tirar. Tente de novo.',
  Staccato: 'staccato',
  Staccatissimo: 'staccatissimo',
  Tenuto: 'tenuto',
  Accent: 'acento',
  Marcato: 'marcato',
  other: 'o mesmo sinal',
};
const es: SameMarkTexts = {
  title: 'El mismo signo en las notas',
  all: 'Todas las notas tienen {0}. ¿El original es así?',
  almost: 'Casi todas las notas tienen {0}. ¿El original es así?',
  hint: 'Si no, quítalo de todas a la vez. Se puede deshacer.',
  out: 'Quitar de todas',
  right: 'Está bien',
  done: 'Quitado de todas las notas.',
  failed: 'No se pudo quitar. Inténtalo de nuevo.',
  Staccato: 'staccato',
  Staccatissimo: 'staccatissimo',
  Tenuto: 'tenuto',
  Accent: 'acento',
  Marcato: 'marcato',
  other: 'el mismo signo',
};
const fr: SameMarkTexts = {
  title: 'Le même signe sur les notes',
  all: 'Toutes les notes ont {0}. L’original est-il ainsi ?',
  almost: 'Presque toutes les notes ont {0}. L’original est-il ainsi ?',
  hint: 'Sinon, retirez-le de toutes en une fois. Vous pouvez annuler.',
  out: 'Retirer de toutes',
  right: 'C’est correct',
  done: 'Retiré de toutes les notes.',
  failed: 'Le retrait n’a pas pu se faire. Réessayez.',
  Staccato: 'un staccato',
  Staccatissimo: 'un staccatissimo',
  Tenuto: 'un tenuto',
  Accent: 'un accent',
  Marcato: 'un marcato',
  other: 'le même signe',
};
const de: SameMarkTexts = {
  title: 'Dasselbe Zeichen auf den Noten',
  all: 'Alle Noten haben {0}. Ist das im Original so?',
  almost: 'Fast alle Noten haben {0}. Ist das im Original so?',
  hint: 'Wenn nicht, entfernen Sie es auf einmal von allen. Das lässt sich rückgängig machen.',
  out: 'Von allen entfernen',
  right: 'Ist richtig',
  done: 'Von allen Noten entfernt.',
  failed: 'Das Entfernen ist nicht gelungen. Versuchen Sie es noch einmal.',
  Staccato: 'ein Staccato',
  Staccatissimo: 'ein Staccatissimo',
  Tenuto: 'ein Tenuto',
  Accent: 'einen Akzent',
  Marcato: 'ein Marcato',
  other: 'dasselbe Zeichen',
};
const ja: SameMarkTexts = {
  title: '音符に付いた同じ記号',
  all: 'すべての音符に{0}が付いています。原譜もそうですか？',
  almost: 'ほとんどの音符に{0}が付いています。原譜もそうですか？',
  hint: '違う場合は、すべての音符から一度に外せます。元に戻すこともできます。',
  out: 'すべて外す',
  right: 'これで正しい',
  done: 'すべての音符から外しました。',
  failed: '外せませんでした。もう一度お試しください。',
  Staccato: 'スタッカート',
  Staccatissimo: 'スタッカーティッシモ',
  Tenuto: 'テヌート',
  Accent: 'アクセント',
  Marcato: 'マルカート',
  other: '同じ記号',
};
const zh: SameMarkTexts = {
  title: '音符上的同一记号',
  all: '所有音符都带有{0}。原谱是这样吗？',
  almost: '几乎所有音符都带有{0}。原谱是这样吗？',
  hint: '如果不是，可以一次从所有音符上去掉，也可以撤销。',
  out: '全部去掉',
  right: '没有错',
  done: '已从所有音符上去掉。',
  failed: '无法去掉，请重试。',
  Staccato: '断奏记号',
  Staccatissimo: '顿音记号',
  Tenuto: '保持音记号',
  Accent: '重音记号',
  Marcato: '强音记号',
  other: '同一个记号',
};

export const SAME_MARK_TEXTS: Record<Lang, SameMarkTexts> = { en, pt, es, fr, de, ja, zh };
export const st = (key: keyof SameMarkTexts, value = ''): string => SAME_MARK_TEXTS[lang][key].replace('{0}', value);
