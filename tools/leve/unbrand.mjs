// Item L14: the app does not show the name MuseScore (decision of the user, 2026-12-10). The generated texts
// (leve/src/*Data.ts and leve/src/locales/*.data.ts) come from MuseScore's own translation, which has the name in a
// few of them: tools/leve/menus.mjs gives each file to `unbrand` before it writes or compares it, and the texts
// below take the name's place, in the seven languages. Written here, in one place, and not in the generated files.
// `en` is the English source, pt Brazilian Portuguese, and es, fr, de, ja and zh the other languages.

/** The whole JSON strings of the generated files that change: [old, new]. */
export const STRING_PAIRS = [
  // Edit > Preferences > Import: the style file's filter
  ['MuseScore style file', 'Style file'],
  ['Arquivo de estilos do MuseScore', 'Arquivo de estilos'],
  ['Archivo de estilo de MuseScore', 'Archivo de estilo'],
  ['Fichier de style MuseScore', 'Fichier de style'],
  ['MuseScore Stildatei', 'Stildatei'],
  ['MuseScore スタイルファイル', 'スタイルファイル'],
  ['MuseScore样式文件', '样式文件'],
  // Preferences > General: the welcome screen
  ['Show welcome screen when MuseScore Studio launches', 'Show welcome screen when Melodraft launches'],
  ['Mostrar tela de boas-vindas quando o MuseScore Studio for iniciado', 'Mostrar tela de boas-vindas quando o Melodraft for iniciado'],
  ['Mostrar la pantalla de bienvenida cuando se inicia MuseScore Studio', 'Mostrar la pantalla de bienvenida cuando se inicia Melodraft'],
  ["Afficher l'écran de bienvenue au lancement de MuseScore Studio", "Afficher l'écran de bienvenue au lancement de Melodraft"],
  ['Willkommensbildschirm beim Start von MuseScore Studio anzeigen', 'Willkommensbildschirm beim Start von Melodraft anzeigen'],
  ['MuseScore Studio を起動したときにようこそ画面を表示', 'Melodraft を起動したときにようこそ画面を表示'],
  ['MuseScore Studio 启动时显示欢迎屏幕', 'Melodraft 启动时显示欢迎屏幕'],
  // A file that did not open (the only language data files have the translation; English and Portuguese are in i18n.ts)
  [
    'Diese Datei konnte nicht geöffnet werden. Bitte stellen Sie sicher, dass MuseScore Studio die Berechtigung hat diese Datei zu lesen.',
    'Diese Datei konnte nicht geöffnet werden. Bitte stellen Sie sicher, dass Melodraft die Berechtigung hat diese Datei zu lesen.',
  ],
  [
    'Este archivo no se pudo abrir. Asegúrese de que MuseScore Studio tenga permiso para leer este archivo.',
    'Este archivo no se pudo abrir. Asegúrese de que Melodraft tenga permiso para leer este archivo.',
  ],
  [
    "Ce fichier n'a pas pu être ouvert. Assurez vous que MuseScore Studio a la permission de lire ce fichier.",
    "Ce fichier n'a pas pu être ouvert. Assurez vous que Melodraft a la permission de lire ce fichier.",
  ],
  [
    'このファイルを開けませんでした。 MuseScore Studio にこのファイルを読み取る権限があることを確認してください。',
    'このファイルを開けませんでした。 Melodraft にこのファイルを読み取る権限があることを確認してください。',
  ],
  ['无法打开此文件。请确保 MuseScore Studio 有权限来读此文件。', '无法打开此文件。请确保 Melodraft 有权限来读此文件。'],
  // The format of a score saved by a development version of 3.0
  [
    'Diese Datei wurde zuletzt mit einer Entwicklungsversion von MuseScore 3.0 gespeichert.',
    'Diese Datei wurde zuletzt mit einer Entwicklungsversion von 3.0 gespeichert.',
  ],
  ['此文件上一次是用 MuseScore 3.0 的开发版本保存的。', '此文件上一次是用 3.0 的开发版本保存的。'],
  // "Get help for this issue on MuseScore.org" (the Get help button still opens the support forum)
  ['Erhalten Sie Hilfe zu diesem Problem auf MuseScore.org.', 'Erhalten Sie Hilfe zu diesem Problem.'],
  ['Obtenga ayuda para este problema en musescore.org.', 'Obtenga ayuda para este problema.'],
  ["Trouver de l'aide pour ce problème sur MuseScore.org.", "Trouver de l'aide pour ce problème."],
  ['MuseScore.org でこの問題に対するヘルプを取得できます。', 'この問題に対するヘルプを取得できます。'],
  ['在MuseScore.org上获取有关此问题的帮助。', '获取有关此问题的帮助。'],
  // Export > MEI: the element IDs
  ['MuseScore Element IDs benutzen', 'Element-IDs benutzen'],
  ['Usar IDs de elemento de MuseScore', 'Usar IDs de elemento'],
  ["Utiliser les ID d'élément MuseScore", "Utiliser les ID d'élément"],
  ['MuseScore 要素 ID を使用', '要素 ID を使用'],
  ['使用MuseScore元素ID', '使用元素ID'],
  // The kinds of file of the Save and the Open dialogs
  ['MuseScore-Datei', 'Partiturdatei'],
  ['Archivo de MuseScore', 'Archivo de partitura'],
  ['Fichier MuseScore', 'Fichier de partition'],
  ['MuseScore ファイル', 'スコアファイル'],
  ['MuseScore文件', '乐谱文件'],
  ['Unkomprimiertes MuseScore-Verzeichnis (experimentell)', 'Unkomprimiertes Partitur-Verzeichnis (experimentell)'],
  ['Carpeta de MuseScore sin comprimir (experimental)', 'Carpeta de partitura sin comprimir (experimental)'],
  ['Dossier MuseScore non compressé (expérimental)', 'Dossier de partition non compressé (expérimental)'],
  ['非圧縮 MuseScore フォルダー (実験的)', '非圧縮スコアフォルダー (実験的)'],
  ['未压缩的MuseScore文件夹（实验）', '未压缩的乐谱文件夹（实验）'],
  ['MuseScore-Dateien', 'Partiturdateien'],
  ['Archivos MuseScore', 'Archivos de partitura'],
  ['Fichiers MuseScore', 'Fichiers de partition'],
  ['Unkomprimierte MuseScore-Verzeichnis (experimentell)', 'Unkomprimierte Partitur-Verzeichnisse (experimentell)'],
  ['Carpetas descomprimidas de MuseScore (experimental)', 'Carpetas de partitura descomprimidas (experimental)'],
  ['Dossiers MuseScore non compressé (expérimental)', 'Dossiers de partition non compressés (expérimental)'],
  ['MuseScore-Entwicklerdateien', 'Entwicklerdateien'],
  ['Archivos de desarrollador de MuseScore', 'Archivos de desarrollador'],
  ['Fichiers pour développeur MuseScore', 'Fichiers pour développeur'],
  ['MuseScore 開発者ファイル', '開発者ファイル'],
  ['MuseScore开发文件', '开发文件'],
  // The English of i18n.ts's messages (menus.mjs checks them against MuseScore's English, by unbrandText)
  ['This file could not be opened. Please make sure that MuseScore Studio has permission to read this file.', 'This file could not be opened. Please make sure that Melodraft has permission to read this file.'],
  ['Get help for this issue on MuseScore.org.', 'Get help for this issue.'],
  ['Use MuseScore element IDs', 'Use element IDs'],
  ['MuseScore file', 'Score file'],
  ['Uncompressed MuseScore folder (experimental)', 'Uncompressed score folder (experimental)'],
  ['MuseScore files', 'Score files'],
  ['Uncompressed MuseScore folders (experimental)', 'Uncompressed score folders (experimental)'],
  ['MuseScore developer files', 'Developer files'],
  // The drumset file of Customize kit (kitData.ts)
  ['MuseScore drumset file', 'Drumset file'],
  ['Arquivo de bateria do MuseScore', 'Arquivo de bateria'],
  ['MuseScore archivo de batería', 'Archivo de batería'],
  ['Fichier de set de batterie MuseScore', 'Fichier de set de batterie'],
  ['MuseScore Schlagwerk Datei', 'Schlagwerk-Datei'],
  ['MuseScore ドラムセットファイル', 'ドラムセットファイル'],
  ['MuseScore鼓组文件', '鼓组文件'],
  ['MuseScore Studio may not be able to load this drumset file.', 'Melodraft may not be able to load this drumset file.'],
  ['MuseScore Studio pode não conseguir carregar esse arquivo de bateria.', 'O Melodraft pode não conseguir carregar esse arquivo de bateria.'],
  ['MuseScore Studio puede no ser capaz de cargar este set de percusión.', 'Melodraft puede no ser capaz de cargar este set de percusión.'],
  ['MuseScore Studio ne peut pas charger ce fichier de Set de batterie.', 'Melodraft ne peut pas charger ce fichier de Set de batterie.'],
  ['MuseScore Studio kann diese Schlagwerkdatei möglicherweise nicht laden.', 'Melodraft kann diese Schlagwerkdatei möglicherweise nicht laden.'],
  ['MuseScore Studio はこのドラムセットファイルを読み込めない可能性があります。', 'Melodraft はこのドラムセットファイルを読み込めない可能性があります。'],
  ['MuseScore Studio 可能无法加载此鼓组文件。', 'Melodraft 可能无法加载此鼓组文件。'],
];

/** The palette file's kind (the Save dialog of a palette), which the page asks by its English: the old name, then the new one. */
const PALETTE_KIND = 'Palette file';
const PALETTE_KINDS = {
  de: ['MuseScore Studio palette', 'Palettendatei'],
  es: ['MuseScore Studio palette', 'Archivo de paleta'],
  fr: ['MuseScore Studio palette', 'Fichier de palette'],
  ja: ['MuseScore Studio palette', 'パレットファイル'],
  pt: ['MuseScore Studio palette', 'Arquivo de paleta'],
  zh: ['MuseScore Studio palette', '面板文件'],
};

/** MuseScore's English text as the app says it (the same text when it has no name). */
export const unbrandText = (en) => STRING_PAIRS.find(([from]) => from === en)?.[1] ?? en;

const NAME = /muse ?score|musehub|muse sounds/i;

/** A translation file's text ("export default \"...\";", lines "disambiguation\tsource\ttranslation" under "\x01context"
 *  lines): the lines that speak of the name are left out, and the palette file's kind is the new text. */
function unbrandLines(file, content) {
  const m = /^([\s\S]*?\nexport default )("[\s\S]*")(;\n?)$/.exec(content);
  if (!m) throw new Error(`${file}: not a translation file`);
  const language = /\.(\w+)\.data\.ts$/.exec(file)?.[1];
  const lines = JSON.parse(m[2]).split('\n').flatMap((line) => {
    if (!NAME.test(line)) return [line];
    const [, source] = line.split('\t');
    if (source === 'MuseScore Studio palette' && PALETTE_KINDS[language]) return [`\t${PALETTE_KIND}\t${PALETTE_KINDS[language][1]}`];
    return [];
  });
  return m[1] + JSON.stringify(lines.join('\n')) + m[3];
}

/** The text of a generated file, without the name in the texts the app shows. Comments are left as they are. */
export function unbrand(file, content) {
  if (/locales[\\/](palette|status)\.\w+\.data\.ts$/.test(file)) return unbrandLines(file, content);
  let text = content;
  for (const [from, to] of STRING_PAIRS) {
    const old = JSON.stringify(from);
    if (text.includes(old)) text = text.split(old).join(JSON.stringify(to));
  }
  return text;
}
