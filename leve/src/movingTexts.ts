// The texts of taking what a browser keeps from the old address to the new one (moving.ts, bring.ts; item L16 of
// docs/LEVE.md), in the app's seven languages; downloaded only with them. In braces: {new} and {old}, the two
// addresses; {file}, the name of a file; {names}, scores; {open}, Home's button; {n}, a count; {list}, the counts.
import { NEW_ADDRESS, OLD_ADDRESS } from './addresses';
import { lang, type Lang } from './i18n';

export interface MovingTexts {
  // The notice at the old address
  title: string;
  text: string;
  /** With nothing kept in this browser */
  textEmpty: string;
  /** In the app installed on an iPhone or iPad, which keeps its scores apart from Safari */
  textInstalled: string;
  take: string;
  openNew: string;
  download: string;
  hide: string;
  again: string;
  sending: string;
  sent: string;
  blocked: string;
  silent: string;
  closed: string;
  refusedThere: string;
  packFailed: string;
  downloaded: string;
  unread: string;
  unsaved: string;
  // The page that receives at the new address, and the file opened in the app
  waitTitle: string;
  waitText: string;
  doneTitle: string;
  nothingTitle: string;
  nothingText: string;
  kept: string;
  copiesNote: string;
  noRoom: string;
  failTitle: string;
  failText: string;
  choose: string;
  openApp: string;
  badTitle: string;
  badText: string;
  refusedTitle: string;
  refusedText: string;
  askTitle: string;
  askText: string;
  bring: string;
  reloadText: string;
  reload: string;
  later: string;
  /** One, and several */
  scores: [string, string];
  copies: [string, string];
  plugins: [string, string];
  settings: string;
}

const en: MovingTexts = {
  title: 'Melodraft is now at {new}',
  text: 'A browser keeps your scores apart for each address. Take your recent scores, unsaved copies, plugins and preferences there. Nothing is deleted here.',
  textEmpty: 'Open the app there from now on.',
  textInstalled: 'The installed app keeps its scores to itself. Download them in a file, open {new} in Safari, add it to the Home Screen and open the file in the new app. Nothing is deleted here.',
  take: 'Take to the new address',
  openNew: 'Open the new address',
  download: 'Download a file',
  hide: 'Close this notice',
  again: 'Take my scores to {new}',
  sending: 'Taking your scores to the other window…',
  sent: 'Done: your scores are at {new}. They are still here too.',
  blocked: 'The browser did not open the other window. Download a file and open it at {new}.',
  silent: 'The other window did not answer. Download a file and open it at {new}.',
  closed: 'The other window was closed too soon. Try again, or download a file.',
  refusedThere: 'The other window could not keep the scores. Nothing was lost here: download a file and open it at {new}.',
  packFailed: 'The scores could not be read. Nothing was lost here: reload the page and try again.',
  downloaded: '{file} downloaded. At {new}, press “{open}” and choose this file.',
  unread: 'Could not be read, and stayed here: {names}.',
  unsaved: 'Changes not saved stayed here: {names}. Save them and do this again.',
  waitTitle: 'Bringing your scores',
  waitText: 'Keep the {old} window open.',
  doneTitle: 'Your scores are here',
  nothingTitle: 'Everything was here already',
  nothingText: 'There was nothing new to bring.',
  kept: 'What was already here has not changed.',
  copiesNote: 'When Melodraft opens, it offers the unsaved copies.',
  noRoom: 'The browser had no room for some preferences.',
  failTitle: 'The scores did not arrive',
  failText: 'At {old}, choose “{download}”. Then open that file here.',
  choose: 'Open the file',
  openApp: 'Open Melodraft',
  badTitle: 'This file could not be read',
  badText: 'It is damaged, or it is not the file downloaded at {old}. Download it there again.',
  refusedTitle: 'The scores could not be kept',
  refusedText: 'The browser refused: it may have no room left, or this is a private window. What was already here has not changed.',
  askTitle: 'Bring what is in this file?',
  askText: 'It has {list}. Only what is missing here is added; what is already here does not change.',
  bring: 'Bring',
  reloadText: 'Reload the page to use the preferences that came with them.',
  reload: 'Reload',
  later: 'Later',
  scores: ['1 recent score', '{n} recent scores'],
  copies: ['1 unsaved copy', '{n} unsaved copies'],
  plugins: ['1 plugin', '{n} plugins'],
  settings: 'preferences',
};

const pt: MovingTexts = {
  title: 'O Melodraft agora fica em {new}',
  text: 'O navegador guarda suas partituras separadas por endereço. Leve para lá as partituras recentes, as cópias não salvas, os plugins e as preferências. Nada é apagado daqui.',
  textEmpty: 'Abra o app por lá daqui em diante.',
  textInstalled: 'O app instalado guarda as partituras só nele. Baixe um arquivo com elas, abra {new} no Safari, adicione à Tela de Início e abra o arquivo no app novo. Nada é apagado daqui.',
  take: 'Levar para o novo endereço',
  openNew: 'Abrir o novo endereço',
  download: 'Baixar um arquivo',
  hide: 'Fechar este aviso',
  again: 'Levar minhas partituras para {new}',
  sending: 'Levando suas partituras para a outra janela…',
  sent: 'Pronto: suas partituras estão em {new}. Elas continuam aqui também.',
  blocked: 'O navegador não abriu a outra janela. Baixe um arquivo e abra-o em {new}.',
  silent: 'A outra janela não respondeu. Baixe um arquivo e abra-o em {new}.',
  closed: 'A outra janela foi fechada antes do fim. Tente de novo ou baixe um arquivo.',
  refusedThere: 'A outra janela não conseguiu guardar as partituras. Nada se perdeu aqui: baixe um arquivo e abra-o em {new}.',
  packFailed: 'Não foi possível ler as partituras. Nada se perdeu aqui: recarregue a página e tente de novo.',
  downloaded: '{file} baixado. Em {new}, use “{open}” e escolha esse arquivo.',
  unread: 'Não foi possível ler, e ficou aqui: {names}.',
  unsaved: 'Mudanças não salvas ficaram aqui: {names}. Salve e leve de novo.',
  waitTitle: 'Trazendo suas partituras',
  waitText: 'Deixe aberta a janela de {old}.',
  doneTitle: 'Suas partituras estão aqui',
  nothingTitle: 'Já estava tudo aqui',
  nothingText: 'Não havia nada novo para trazer.',
  kept: 'O que já estava aqui não mudou.',
  copiesNote: 'Ao abrir, o Melodraft oferece as cópias não salvas.',
  noRoom: 'O navegador não tinha espaço para algumas preferências.',
  failTitle: 'As partituras não chegaram',
  failText: 'Em {old}, escolha “{download}”. Depois abra esse arquivo aqui.',
  choose: 'Abrir o arquivo',
  openApp: 'Abrir o Melodraft',
  badTitle: 'Não foi possível ler este arquivo',
  badText: 'Ele está danificado ou não é o arquivo baixado em {old}. Baixe-o de novo lá.',
  refusedTitle: 'Não foi possível guardar as partituras',
  refusedText: 'O navegador recusou: pode estar sem espaço, ou esta é uma janela privada. O que já estava aqui não mudou.',
  askTitle: 'Trazer o que há neste arquivo?',
  askText: 'Ele tem {list}. Só entra o que falta aqui; o que já está aqui não muda.',
  bring: 'Trazer',
  reloadText: 'Recarregue a página para usar as preferências que vieram junto.',
  reload: 'Recarregar',
  later: 'Depois',
  scores: ['1 partitura recente', '{n} partituras recentes'],
  copies: ['1 cópia não salva', '{n} cópias não salvas'],
  plugins: ['1 plugin', '{n} plugins'],
  settings: 'preferências',
};

const es: MovingTexts = {
  title: 'Melodraft ahora está en {new}',
  text: 'El navegador guarda tus partituras por separado en cada dirección. Lleva allí las partituras recientes, las copias sin guardar, los plugins y las preferencias. Aquí no se borra nada.',
  textEmpty: 'Abre la aplicación allí de ahora en adelante.',
  textInstalled: 'La aplicación instalada guarda las partituras solo en ella. Descárgalas en un archivo, abre {new} en Safari, añádela a la pantalla de inicio y abre el archivo en la aplicación nueva. Aquí no se borra nada.',
  take: 'Llevar a la nueva dirección',
  openNew: 'Abrir la nueva dirección',
  download: 'Descargar un archivo',
  hide: 'Cerrar este aviso',
  again: 'Llevar mis partituras a {new}',
  sending: 'Llevando tus partituras a la otra ventana…',
  sent: 'Listo: tus partituras están en {new}. También siguen aquí.',
  blocked: 'El navegador no abrió la otra ventana. Descarga un archivo y ábrelo en {new}.',
  silent: 'La otra ventana no respondió. Descarga un archivo y ábrelo en {new}.',
  closed: 'La otra ventana se cerró antes de terminar. Inténtalo de nuevo o descarga un archivo.',
  refusedThere: 'La otra ventana no pudo guardar las partituras. Aquí no se perdió nada: descarga un archivo y ábrelo en {new}.',
  packFailed: 'No se pudieron leer las partituras. Aquí no se perdió nada: recarga la página e inténtalo de nuevo.',
  downloaded: '{file} descargado. En {new}, usa «{open}» y elige este archivo.',
  unread: 'No se pudo leer y se quedó aquí: {names}.',
  unsaved: 'Los cambios sin guardar se quedaron aquí: {names}. Guárdalos y vuelve a llevarlo todo.',
  waitTitle: 'Trayendo tus partituras',
  waitText: 'Deja abierta la ventana de {old}.',
  doneTitle: 'Tus partituras están aquí',
  nothingTitle: 'Ya estaba todo aquí',
  nothingText: 'No había nada nuevo que traer.',
  kept: 'Lo que ya estaba aquí no ha cambiado.',
  copiesNote: 'Al abrirse, Melodraft ofrece las copias sin guardar.',
  noRoom: 'El navegador no tenía espacio para algunas preferencias.',
  failTitle: 'Las partituras no llegaron',
  failText: 'En {old}, elige «{download}». Después abre ese archivo aquí.',
  choose: 'Abrir el archivo',
  openApp: 'Abrir Melodraft',
  badTitle: 'No se pudo leer este archivo',
  badText: 'Está dañado o no es el archivo descargado en {old}. Descárgalo allí de nuevo.',
  refusedTitle: 'No se pudieron guardar las partituras',
  refusedText: 'El navegador se negó: puede que no tenga espacio o que esta sea una ventana privada. Lo que ya estaba aquí no ha cambiado.',
  askTitle: '¿Traer lo que hay en este archivo?',
  askText: 'Contiene {list}. Solo se añade lo que falta aquí; lo que ya está aquí no cambia.',
  bring: 'Traer',
  reloadText: 'Recarga la página para usar las preferencias que llegaron.',
  reload: 'Recargar',
  later: 'Más tarde',
  scores: ['1 partitura reciente', '{n} partituras recientes'],
  copies: ['1 copia sin guardar', '{n} copias sin guardar'],
  plugins: ['1 plugin', '{n} plugins'],
  settings: 'preferencias',
};

const fr: MovingTexts = {
  title: 'Melodraft est maintenant sur {new}',
  text: 'Le navigateur garde vos partitions séparément pour chaque adresse. Emportez-y vos partitions récentes, vos copies non enregistrées, vos plugins et vos préférences. Rien n’est supprimé ici.',
  textEmpty: 'Ouvrez désormais l’application à cette adresse.',
  textInstalled: 'L’application installée garde ses partitions pour elle. Téléchargez-les dans un fichier, ouvrez {new} dans Safari, ajoutez-la à l’écran d’accueil et ouvrez le fichier dans la nouvelle application. Rien n’est supprimé ici.',
  take: 'Emporter à la nouvelle adresse',
  openNew: 'Ouvrir la nouvelle adresse',
  download: 'Télécharger un fichier',
  hide: 'Fermer cet avis',
  again: 'Emporter mes partitions sur {new}',
  sending: 'Transfert de vos partitions vers l’autre fenêtre…',
  sent: 'C’est fait : vos partitions sont sur {new}. Elles restent aussi ici.',
  blocked: 'Le navigateur n’a pas ouvert l’autre fenêtre. Téléchargez un fichier et ouvrez-le sur {new}.',
  silent: 'L’autre fenêtre n’a pas répondu. Téléchargez un fichier et ouvrez-le sur {new}.',
  closed: 'L’autre fenêtre a été fermée trop tôt. Réessayez ou téléchargez un fichier.',
  refusedThere: 'L’autre fenêtre n’a pas pu garder les partitions. Rien n’est perdu ici : téléchargez un fichier et ouvrez-le sur {new}.',
  packFailed: 'Les partitions n’ont pas pu être lues. Rien n’est perdu ici : rechargez la page et réessayez.',
  downloaded: '{file} téléchargé. Sur {new}, utilisez « {open} » et choisissez ce fichier.',
  unread: 'Illisible, resté ici : {names}.',
  unsaved: 'Des modifications non enregistrées sont restées ici : {names}. Enregistrez-les et recommencez.',
  waitTitle: 'Arrivée de vos partitions',
  waitText: 'Laissez ouverte la fenêtre de {old}.',
  doneTitle: 'Vos partitions sont ici',
  nothingTitle: 'Tout était déjà ici',
  nothingText: 'Il n’y avait rien de nouveau à apporter.',
  kept: 'Ce qui était déjà ici n’a pas changé.',
  copiesNote: 'À l’ouverture, Melodraft propose les copies non enregistrées.',
  noRoom: 'Le navigateur n’avait pas assez de place pour certaines préférences.',
  failTitle: 'Les partitions ne sont pas arrivées',
  failText: 'Sur {old}, choisissez « {download} ». Ouvrez ensuite ce fichier ici.',
  choose: 'Ouvrir le fichier',
  openApp: 'Ouvrir Melodraft',
  badTitle: 'Ce fichier n’a pas pu être lu',
  badText: 'Il est endommagé, ou ce n’est pas le fichier téléchargé sur {old}. Téléchargez-le de nouveau là-bas.',
  refusedTitle: 'Les partitions n’ont pas pu être gardées',
  refusedText: 'Le navigateur a refusé : il manque peut-être de place, ou cette fenêtre est privée. Ce qui était déjà ici n’a pas changé.',
  askTitle: 'Importer le contenu de ce fichier ?',
  askText: 'Il contient {list}. Seul ce qui manque ici est ajouté ; ce qui est déjà ici ne change pas.',
  bring: 'Importer',
  reloadText: 'Rechargez la page pour utiliser les préférences importées.',
  reload: 'Recharger',
  later: 'Plus tard',
  scores: ['1 partition récente', '{n} partitions récentes'],
  copies: ['1 copie non enregistrée', '{n} copies non enregistrées'],
  plugins: ['1 plugin', '{n} plugins'],
  settings: 'préférences',
};

const de: MovingTexts = {
  title: 'Melodraft ist jetzt unter {new}',
  text: 'Der Browser bewahrt Ihre Partituren für jede Adresse getrennt auf. Nehmen Sie zuletzt geöffnete Partituren, nicht gespeicherte Kopien, Plugins und Einstellungen dorthin mit. Hier wird nichts gelöscht.',
  textEmpty: 'Öffnen Sie die App ab jetzt dort.',
  textInstalled: 'Die installierte App behält ihre Partituren für sich. Laden Sie sie als Datei herunter, öffnen Sie {new} in Safari, fügen Sie die Seite zum Home-Bildschirm hinzu und öffnen Sie die Datei in der neuen App. Hier wird nichts gelöscht.',
  take: 'Zur neuen Adresse mitnehmen',
  openNew: 'Neue Adresse öffnen',
  download: 'Datei herunterladen',
  hide: 'Diesen Hinweis schließen',
  again: 'Meine Partituren zu {new} mitnehmen',
  sending: 'Ihre Partituren gehen an das andere Fenster…',
  sent: 'Fertig: Ihre Partituren sind unter {new}. Hier sind sie auch noch.',
  blocked: 'Der Browser hat das andere Fenster nicht geöffnet. Laden Sie eine Datei herunter und öffnen Sie sie unter {new}.',
  silent: 'Das andere Fenster hat nicht geantwortet. Laden Sie eine Datei herunter und öffnen Sie sie unter {new}.',
  closed: 'Das andere Fenster wurde zu früh geschlossen. Versuchen Sie es erneut oder laden Sie eine Datei herunter.',
  refusedThere: 'Das andere Fenster konnte die Partituren nicht aufbewahren. Hier ging nichts verloren: Laden Sie eine Datei herunter und öffnen Sie sie unter {new}.',
  packFailed: 'Die Partituren konnten nicht gelesen werden. Hier ging nichts verloren: Laden Sie die Seite neu und versuchen Sie es erneut.',
  downloaded: '{file} heruntergeladen. Wählen Sie unter {new} „{open}“ und dann diese Datei.',
  unread: 'Nicht lesbar und hier geblieben: {names}.',
  unsaved: 'Nicht gespeicherte Änderungen sind hier geblieben: {names}. Speichern Sie sie und wiederholen Sie den Vorgang.',
  waitTitle: 'Ihre Partituren kommen an',
  waitText: 'Lassen Sie das Fenster von {old} offen.',
  doneTitle: 'Ihre Partituren sind hier',
  nothingTitle: 'Es war schon alles hier',
  nothingText: 'Es gab nichts Neues zu übernehmen.',
  kept: 'Was schon hier war, ist unverändert.',
  copiesNote: 'Beim Öffnen bietet Melodraft die nicht gespeicherten Kopien an.',
  noRoom: 'Der Browser hatte für einige Einstellungen keinen Platz.',
  failTitle: 'Die Partituren sind nicht angekommen',
  failText: 'Wählen Sie unter {old} „{download}“. Öffnen Sie dann diese Datei hier.',
  choose: 'Datei öffnen',
  openApp: 'Melodraft öffnen',
  badTitle: 'Diese Datei konnte nicht gelesen werden',
  badText: 'Sie ist beschädigt oder nicht die unter {old} heruntergeladene Datei. Laden Sie sie dort erneut herunter.',
  refusedTitle: 'Die Partituren konnten nicht aufbewahrt werden',
  refusedText: 'Der Browser hat es abgelehnt: Vielleicht fehlt der Platz, oder dies ist ein privates Fenster. Was schon hier war, ist unverändert.',
  askTitle: 'Inhalt dieser Datei übernehmen?',
  askText: 'Sie enthält {list}. Nur was hier fehlt, kommt hinzu; was schon hier ist, bleibt unverändert.',
  bring: 'Übernehmen',
  reloadText: 'Laden Sie die Seite neu, um die übernommenen Einstellungen zu verwenden.',
  reload: 'Neu laden',
  later: 'Später',
  scores: ['1 zuletzt geöffnete Partitur', '{n} zuletzt geöffnete Partituren'],
  copies: ['1 nicht gespeicherte Kopie', '{n} nicht gespeicherte Kopien'],
  plugins: ['1 Plugin', '{n} Plugins'],
  settings: 'Einstellungen',
};

const ja: MovingTexts = {
  title: 'Melodraft は {new} に移りました',
  text: 'ブラウザは楽譜をアドレスごとに分けて保存します。最近使った楽譜、未保存のコピー、プラグイン、環境設定を新しいアドレスへ移せます。ここにあるものは消えません。',
  textEmpty: '今後は新しいアドレスでアプリを開いてください。',
  textInstalled: 'インストールしたアプリの楽譜は、そのアプリの中だけに保存されています。ファイルをダウンロードし、Safari で {new} を開いてホーム画面に追加してから、新しいアプリでそのファイルを開いてください。ここにあるものは消えません。',
  take: '新しいアドレスへ移す',
  openNew: '新しいアドレスを開く',
  download: 'ファイルをダウンロード',
  hide: 'このお知らせを閉じる',
  again: '楽譜を {new} へ移す',
  sending: '楽譜をもう一つのウィンドウへ移しています…',
  sent: '完了しました。楽譜は {new} にあります。ここにも残っています。',
  blocked: 'ブラウザがもう一つのウィンドウを開けませんでした。ファイルをダウンロードして、{new} で開いてください。',
  silent: 'もう一つのウィンドウから応答がありません。ファイルをダウンロードして、{new} で開いてください。',
  closed: 'もう一つのウィンドウが途中で閉じられました。もう一度試すか、ファイルをダウンロードしてください。',
  refusedThere: 'もう一つのウィンドウで楽譜を保存できませんでした。ここにあるものは失われていません。ファイルをダウンロードして、{new} で開いてください。',
  packFailed: '楽譜を読み込めませんでした。ここにあるものは失われていません。ページを再読み込みして、もう一度試してください。',
  downloaded: '{file} をダウンロードしました。{new} で「{open}」からこのファイルを選んでください。',
  unread: '読み込めず、ここに残ったもの：{names}',
  unsaved: '未保存の変更はここに残っています：{names}。保存してから、もう一度移してください。',
  waitTitle: '楽譜を受け取っています',
  waitText: '{old} のウィンドウは開いたままにしてください。',
  doneTitle: '楽譜が届きました',
  nothingTitle: 'すべてここにあります',
  nothingText: '新しく受け取るものはありませんでした。',
  kept: 'もともとここにあったものは変わっていません。',
  copiesNote: 'Melodraft を開くと、未保存のコピーを開くかどうか確認します。',
  noRoom: '空き容量が足りず、一部の環境設定を保存できませんでした。',
  failTitle: '楽譜が届きませんでした',
  failText: '{old} で「{download}」を選び、そのファイルをここで開いてください。',
  choose: 'ファイルを開く',
  openApp: 'Melodraft を開く',
  badTitle: 'このファイルを読み込めませんでした',
  badText: 'ファイルが壊れているか、{old} でダウンロードしたファイルではありません。もう一度ダウンロードしてください。',
  refusedTitle: '楽譜を保存できませんでした',
  refusedText: '空き容量が足りないか、プライベートウィンドウのため、ブラウザに保存できませんでした。もともとここにあったものは変わっていません。',
  askTitle: 'このファイルの内容を取り込みますか？',
  askText: '内容：{list}。ここにないものだけを追加します。すでにあるものは変わりません。',
  bring: '取り込む',
  reloadText: '取り込んだ環境設定を使うには、ページを再読み込みしてください。',
  reload: '再読み込み',
  later: 'あとで',
  scores: ['最近使った楽譜 1 件', '最近使った楽譜 {n} 件'],
  copies: ['未保存のコピー 1 件', '未保存のコピー {n} 件'],
  plugins: ['プラグイン 1 件', 'プラグイン {n} 件'],
  settings: '環境設定',
};

const zh: MovingTexts = {
  title: 'Melodraft 已迁至 {new}',
  text: '浏览器按网址分开保存您的乐谱。您可以把最近的乐谱、未保存的副本、插件和首选项带到新网址。这里的内容不会被删除。',
  textEmpty: '今后请在新网址打开本应用。',
  textInstalled: '已安装的应用只在自身内部保存乐谱。请下载文件，在 Safari 中打开 {new}，将其添加到主屏幕，然后在新应用中打开该文件。这里的内容不会被删除。',
  take: '带到新网址',
  openNew: '打开新网址',
  download: '下载文件',
  hide: '关闭此通知',
  again: '把我的乐谱带到 {new}',
  sending: '正在把乐谱传到另一个窗口…',
  sent: '完成：您的乐谱已在 {new}。这里的乐谱仍然保留。',
  blocked: '浏览器没有打开另一个窗口。请下载文件，然后在 {new} 打开。',
  silent: '另一个窗口没有响应。请下载文件，然后在 {new} 打开。',
  closed: '另一个窗口过早关闭。请重试，或下载文件。',
  refusedThere: '另一个窗口无法保存乐谱。这里没有丢失任何内容：请下载文件，然后在 {new} 打开。',
  packFailed: '无法读取乐谱。这里没有丢失任何内容：请重新加载页面后再试。',
  downloaded: '已下载 {file}。请在 {new} 使用“{open}”选择此文件。',
  unread: '无法读取，仍留在这里：{names}。',
  unsaved: '未保存的更改仍留在这里：{names}。请保存后再带一次。',
  waitTitle: '正在接收您的乐谱',
  waitText: '请不要关闭 {old} 的窗口。',
  doneTitle: '您的乐谱已到这里',
  nothingTitle: '所有内容都已在这里',
  nothingText: '没有新的内容需要接收。',
  kept: '这里原有的内容没有改变。',
  copiesNote: 'Melodraft 打开时会询问是否恢复未保存的副本。',
  noRoom: '浏览器空间不足，部分首选项未能保存。',
  failTitle: '乐谱没有传到',
  failText: '请在 {old} 选择“{download}”，然后在这里打开该文件。',
  choose: '打开文件',
  openApp: '打开 Melodraft',
  badTitle: '无法读取此文件',
  badText: '文件已损坏，或者不是在 {old} 下载的文件。请在那里重新下载。',
  refusedTitle: '无法保存乐谱',
  refusedText: '浏览器拒绝了保存：可能空间不足，或者这是无痕窗口。这里原有的内容没有改变。',
  askTitle: '导入此文件中的内容？',
  askText: '其中包含：{list}。只添加这里没有的内容；已有的内容不会改变。',
  bring: '导入',
  reloadText: '请重新加载页面，以使用一并导入的首选项。',
  reload: '重新加载',
  later: '以后',
  scores: ['1 份最近的乐谱', '{n} 份最近的乐谱'],
  copies: ['1 份未保存的副本', '{n} 份未保存的副本'],
  plugins: ['1 个插件', '{n} 个插件'],
  settings: '首选项',
};

export const MOVING_TEXTS: Record<Lang, MovingTexts> = { en, pt, es, fr, de, ja, zh };

type TextKey = { [K in keyof MovingTexts]: MovingTexts[K] extends string ? K : never }[keyof MovingTexts];
const host = (address: string): string => address.replace('https://', '');
const fill = (text: string, args: Record<string, string>): string => text.replace(/\{(\w+)\}/g, (whole, name: string) => args[name] ?? whole);

/** A text in the app's language, its braces filled. */
export function mt(key: TextKey, args: Record<string, string> = {}): string {
  const texts = MOVING_TEXTS[lang];
  return fill(texts[key], { new: host(NEW_ADDRESS), old: host(OLD_ADDRESS), download: texts.download, ...args });
}

/** What there is (or what was added), counted: "3 recent scores", "1 plugin", "preferences". */
export function counted({ scores, copies, plugins, settings }: { scores: number; copies: number; plugins: number; settings: number }): string[] {
  const texts = MOVING_TEXTS[lang];
  const of = (n: number, [one, several]: [string, string]): string[] => (n ? [n === 1 ? one : fill(several, { n: String(n) })] : []);
  return [...of(scores, texts.scores), ...of(copies, texts.copies), ...of(plugins, texts.plugins), ...(settings ? [texts.settings] : [])];
}
