// "What do you want to do?" (item L45): what the app has to know before the search is opened: its name, in the
// app's languages. The rest (the panel, its phrases and the small model) is downloaded when it first opens.
import type { Lang } from '../languages';

const TITLES: Record<Lang, string> = { pt: 'O que você quer fazer no Melodraft?', en: 'What do you want to do in Melodraft?', es: '¿Qué quieres hacer en Melodraft?', fr: 'Que faire dans Melodraft ?', de: 'Was möchten Sie in Melodraft tun?', ja: 'Melodraftで何をしたいですか？', zh: '您想在 Melodraft 里做什么？' };

/** On a phone with a score open there is no room for the name beside the score's: a label that still says what it is for */
const SHORT: Record<Lang, string> = { pt: 'Como faço?', en: 'How do I?', es: '¿Cómo hago?', fr: 'Comment faire ?', de: 'Wie geht das?', ja: '使い方は？', zh: '怎么做？' };
/** What it says for a moment on the first visits, one a visit (askHint.ts): each one finds its function */
export const HINTS: Record<Lang, string[]> = {
  pt: ['Ex.: mudar o tom', 'Ex.: colocar a letra', 'Ex.: apagar um compasso'],
  en: ['E.g. change the key', 'E.g. add lyrics', 'E.g. delete a measure'],
  es: ['Ej.: cambiar el tono', 'Ej.: poner la letra', 'Ej.: borrar un compás'],
  fr: ['Ex. : changer le ton', 'Ex. : mettre les paroles', 'Ex. : effacer une mesure'],
  de: ['Z. B. Tonart ändern', 'Z. B. Liedtext eintragen', 'Z. B. Takt löschen'],
  ja: ['例: 調を変える', '例: 歌詞を入力', '例: 小節を消す'],
  zh: ['例如：换调', '例如：写歌词', '例如：删除小节'],
};
export const askShort = (lang: Lang): string => SHORT[lang];

export const askTitle = (lang: Lang): string => TITLES[lang];
