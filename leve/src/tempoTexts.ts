// The texts of the tempo to choose (tempoBar.ts, item L33 of docs/LEVE.md) in the app's seven languages, downloaded only
// with it; the notes' names are the New score dialog's.
import { lang, type Lang } from './i18n';

const en = {
  title: 'Tempo',
  ask: 'We couldn’t find this score’s tempo. Want to choose it?',
  hint: 'If you close this, it plays at 120 quarter notes a minute.',
  note: 'Note',
  number: 'Beats per minute',
  put: 'Add',
  putLong: 'Add tempo',
  close: 'Close without a tempo',
  done: 'Tempo added over the first note.',
  failed: 'The tempo could not be added. Try again.',
};
type TempoTexts = Record<keyof typeof en, string>;

const pt: TempoTexts = {
  title: 'Andamento',
  ask: 'Não achamos o andamento desta partitura. Quer escolher?',
  hint: 'Se você fechar, ela toca a 120 semínimas por minuto.',
  note: 'Figura',
  number: 'Batidas por minuto',
  put: 'Pôr',
  putLong: 'Pôr andamento',
  close: 'Fechar sem andamento',
  done: 'Andamento posto na primeira nota.',
  failed: 'Não foi possível pôr o andamento. Tente de novo.',
};
const es: TempoTexts = {
  title: 'Tempo',
  ask: 'No encontramos el tempo de esta partitura. ¿Quieres elegirlo?',
  hint: 'Si cierras esto, suena a 120 negras por minuto.',
  note: 'Figura',
  number: 'Pulsaciones por minuto',
  put: 'Añadir',
  putLong: 'Añadir tempo',
  close: 'Cerrar sin tempo',
  done: 'Tempo añadido sobre la primera nota.',
  failed: 'No se pudo añadir el tempo. Inténtalo de nuevo.',
};
const fr: TempoTexts = {
  title: 'Tempo',
  ask: 'Nous n’avons pas trouvé le tempo de cette partition. Voulez-vous le choisir ?',
  hint: 'Si vous fermez, elle est jouée à 120 noires par minute.',
  note: 'Figure',
  number: 'Battements par minute',
  put: 'Ajouter',
  putLong: 'Ajouter le tempo',
  close: 'Fermer sans tempo',
  done: 'Tempo ajouté au-dessus de la première note.',
  failed: 'Le tempo n’a pas pu être ajouté. Réessayez.',
};
const de: TempoTexts = {
  title: 'Tempo',
  ask: 'Das Tempo dieser Partitur wurde nicht gefunden. Möchten Sie es wählen?',
  hint: 'Wenn Sie schließen, wird sie mit 120 Vierteln pro Minute gespielt.',
  note: 'Notenwert',
  number: 'Schläge pro Minute',
  put: 'Einfügen',
  putLong: 'Tempo einfügen',
  close: 'Ohne Tempo schließen',
  done: 'Tempo über der ersten Note eingefügt.',
  failed: 'Das Tempo konnte nicht eingefügt werden. Versuchen Sie es noch einmal.',
};
const ja: TempoTexts = {
  title: 'テンポ',
  ask: 'この楽譜のテンポが見つかりませんでした。テンポを選びますか？',
  hint: '閉じると、1分間に4分音符120のテンポで再生されます。',
  note: '音符',
  number: '1分間の拍数',
  put: '追加',
  putLong: 'テンポを追加',
  close: 'テンポなしで閉じる',
  done: '最初の音符の上にテンポを追加しました。',
  failed: 'テンポを追加できませんでした。もう一度お試しください。',
};
const zh: TempoTexts = {
  title: '速度',
  ask: '没有找到这份乐谱的速度。要选择一个吗？',
  hint: '如果关闭，将以每分钟 120 个四分音符播放。',
  note: '音符',
  number: '每分钟拍数',
  put: '添加',
  putLong: '添加速度',
  close: '不设速度并关闭',
  done: '已在第一个音符上方添加速度。',
  failed: '无法添加速度，请重试。',
};

const TEXTS: Record<Lang, TempoTexts> = { en, pt, es, fr, de, ja, zh };
export const tt = (key: keyof TempoTexts): string => TEXTS[lang][key];
