// The texts of "Number every measure" (numberBar.ts and convertFile.ts, item L49 of docs/LEVE.md) in the app's seven
// languages, downloaded only with a conversion; and of the count by movement (movements.ts, item L78), there and in Format >
// Number measures by movement. The places are the menus' and the palettes' own names.
import { lang, type Lang } from './i18n';

const en = {
  number: 'Number every measure',
  place: 'Also in Format > Style > Measure numbers.',
  close: 'Close',
  failed: 'The numbers could not be changed. Try again.',
  each: 'Start again from 1 in each movement',
  eachShort: 'By movement',
  eachNow: 'Each movement now starts at measure 1.',
  wholeNow: 'The measures are now counted from the beginning of the score to its end.',
  oneMovement: 'This score has a single movement. Where another one begins, add a Section break (Palettes > Layout).',
};
type NumberTexts = Record<keyof typeof en, string>;

export const NUMBER_TEXTS: Record<Lang, NumberTexts> = {
  en,
  pt: {
    number: 'Numerar todos os compassos',
    place: 'Também em Formatar > Estilo > Número dos compassos.',
    close: 'Fechar',
    failed: 'Não foi possível mudar os números. Tente de novo.',
    each: 'Recomeçar do 1 em cada movimento',
    eachShort: 'Por movimento',
    eachNow: 'Agora cada movimento começa no compasso 1.',
    wholeNow: 'Agora os compassos são contados do começo ao fim da partitura.',
    oneMovement: 'Esta partitura tem um movimento só. Onde começa outro, ponha uma Quebra de seção (Paletas > Layout).',
  },
  es: {
    number: 'Numerar todos los compases',
    place: 'También en Formato > Estilo > Números de compás.',
    close: 'Cerrar',
    failed: 'No se pudieron cambiar los números. Inténtalo de nuevo.',
    each: 'Volver al 1 en cada movimiento',
    eachShort: 'Por movimiento',
    eachNow: 'Ahora cada movimiento empieza en el compás 1.',
    wholeNow: 'Ahora los compases se cuentan desde el principio hasta el final de la partitura.',
    oneMovement: 'Esta partitura tiene un solo movimiento. Donde empieza otro, pon un Salto de sección (Paletas > Diseño).',
  },
  fr: {
    number: 'Numéroter toutes les mesures',
    place: 'Aussi dans Format > Style > Numéros de mesure.',
    close: 'Fermer',
    failed: 'Les numéros n’ont pas pu être changés. Réessayez.',
    each: 'Repartir de 1 à chaque mouvement',
    eachShort: 'Par mouvement',
    eachNow: 'Chaque mouvement commence maintenant à la mesure 1.',
    wholeNow: 'Les mesures sont maintenant comptées du début à la fin de la partition.',
    oneMovement: 'Cette partition n’a qu’un mouvement. Là où un autre commence, mettez un Saut de section (Palettes > Mise en page).',
  },
  de: {
    number: 'Alle Takte nummerieren',
    place: 'Auch unter Formatierung > Stil > Taktnummern.',
    close: 'Schließen',
    failed: 'Die Nummern konnten nicht geändert werden. Versuchen Sie es noch einmal.',
    each: 'In jedem Satz wieder bei 1 beginnen',
    eachShort: 'Pro Satz',
    eachNow: 'Jeder Satz beginnt jetzt mit Takt 1.',
    wholeNow: 'Die Takte werden jetzt vom Anfang bis zum Ende der Partitur gezählt.',
    oneMovement: 'Diese Partitur hat nur einen Satz. Setzen Sie dort, wo ein weiterer beginnt, einen Abschnittsumbruch (Paletten > Layout).',
  },
  ja: {
    number: 'すべての小節に番号を付ける',
    place: '「フォーマット > スタイル > 小節番号」でも変更できます。',
    close: '閉じる',
    failed: '番号を変更できませんでした。もう一度お試しください。',
    each: '楽章ごとに1から数える',
    eachShort: '楽章ごと',
    eachNow: '各楽章が1小節目から始まるようになりました。',
    wholeNow: '楽譜の最初から最後まで通して数えるようになりました。',
    oneMovement: 'この楽譜には楽章が1つしかありません。次の楽章が始まる所に「セクション区切り」（パレット > レイアウト）を入れてください。',
  },
  zh: {
    number: '给所有小节编号',
    place: '也可以在“格式 > 样式 > 小节号”中设置。',
    close: '关闭',
    failed: '无法更改编号，请重试。',
    each: '每个乐章从 1 重新编号',
    eachShort: '按乐章',
    eachNow: '现在每个乐章都从第 1 小节开始。',
    wholeNow: '现在小节从乐谱开头一直数到结尾。',
    oneMovement: '这份乐谱只有一个乐章。请在下一个乐章开始的地方放一个“分节符”（符号面板 > 版面）。',
  },
};
export const nt = (key: keyof NumberTexts): string => NUMBER_TEXTS[lang][key];
