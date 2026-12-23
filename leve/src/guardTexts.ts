// Item L29 of docs/LEVE.md: what the page's own first script says (guard.ts), in each language of the app. They go inside
// index.html, all seven, as the file of a language may be the one that did not come.
import type { Lang } from './languages';

/** While it tries (the heading and the text), when it gives up (the same), the button, and the text when it gives up on a
 *  script that came and did not run. */
export const TEXTS: Record<Lang, [string, string, string, string, string, string]> = {
  en: [
    'Just a moment',
    'Part of the app has not arrived yet. A new version may be going live right now. This page tries again by itself.',
    'Melodraft did not open',
    'Part of the app did not download. Check your connection, wait a few minutes and try again.',
    'Try again',
    'The browser could not run the app. Update it, close other tabs and try again.',
  ],
  pt: [
    'Só um momento',
    'Uma parte do app ainda não chegou. Uma versão nova pode estar entrando no ar agora. Esta página tenta de novo sozinha.',
    'O Melodraft não abriu',
    'Uma parte do app não foi baixada. Confira a conexão, espere alguns minutos e tente de novo.',
    'Tentar de novo',
    'O navegador não conseguiu rodar o app. Atualize-o, feche outras abas e tente de novo.',
  ],
  es: [
    'Un momento',
    'Una parte de la aplicación aún no ha llegado. Puede que se esté publicando una versión nueva ahora mismo. Esta página lo intenta de nuevo por sí sola.',
    'Melodraft no se abrió',
    'Una parte de la aplicación no se descargó. Compruebe la conexión, espere unos minutos e inténtelo de nuevo.',
    'Intentar de nuevo',
    'El navegador no pudo ejecutar la aplicación. Actualícelo, cierre otras pestañas e inténtelo de nuevo.',
  ],
  fr: [
    'Un instant',
    'Une partie de l’application n’est pas encore arrivée. Une nouvelle version est peut-être en cours de publication. Cette page réessaie toute seule.',
    'Melodraft ne s’est pas ouvert',
    'Une partie de l’application n’a pas été téléchargée. Vérifiez la connexion, attendez quelques minutes et réessayez.',
    'Réessayer',
    'Le navigateur n’a pas pu exécuter l’application. Mettez-le à jour, fermez les autres onglets et réessayez.',
  ],
  de: [
    'Einen Moment',
    'Ein Teil der App ist noch nicht angekommen. Vielleicht wird gerade eine neue Version veröffentlicht. Diese Seite versucht es von selbst noch einmal.',
    'Melodraft wurde nicht geöffnet',
    'Ein Teil der App wurde nicht heruntergeladen. Prüfen Sie die Verbindung, warten Sie einige Minuten und versuchen Sie es erneut.',
    'Erneut versuchen',
    'Der Browser konnte die App nicht ausführen. Aktualisieren Sie ihn, schließen Sie andere Tabs und versuchen Sie es erneut.',
  ],
  ja: [
    '少々お待ちください',
    'アプリの一部がまだ届いていません。新しいバージョンを公開している最中かもしれません。このページは自動でもう一度試します。',
    'Melodraft を開けませんでした',
    'アプリの一部をダウンロードできませんでした。接続を確認し、数分待ってから、もう一度お試しください。',
    'もう一度試す',
    'ブラウザーでアプリを実行できませんでした。ブラウザーを更新し、ほかのタブを閉じてから、もう一度お試しください。',
  ],
  zh: [
    '请稍候',
    '应用的一部分尚未送达。可能正在发布新版本。本页面会自动重试。',
    'Melodraft 未能打开',
    '应用的一部分未能下载。请检查网络连接，等待几分钟后重试。',
    '重试',
    '浏览器无法运行此应用。请更新浏览器，关闭其他标签页，然后重试。',
  ],
};
