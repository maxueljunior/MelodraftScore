// Every text of the app in one place. English is MuseScore Studio's own text; Portuguese (Brazil) uses the names
// of MuseScore's Portuguese translation. The titles of MuseScore's actions (menus, toolbars) come from its source,
// in actionData.ts and menuData.ts (tools/leve/menus.mjs); the rest is here. Portuguese for pt*, English otherwise.
import { ACTIONS } from './actionData';

export type Lang = 'en' | 'pt';
export const lang: Lang = (navigator.languages?.[0] ?? navigator.language ?? 'en').toLowerCase().startsWith('pt') ? 'pt' : 'en';

const en = {
  menus: 'Menus',
  menu: 'Menu',
  // The eight menus, as in menuData.ts (which is downloaded only when a menu opens).
  menuFile: '&File',
  menuEdit: '&Edit',
  menuView: '&View',
  menuAdd: '&Add',
  menuFormat: 'F&ormat',
  menuTools: '&Tools',
  menuPlugins: '&Plugins',
  menuHelp: '&Help',
  homeLink: 'Notavia: Home',
  areas: 'Areas',
  home: 'Home',
  score: 'Score',
  publish: 'Publish',
  openScores: 'Open scores',
  closeScore: 'Close %1',
  switchScore: 'Open score: %1. Switch score',
  playback: 'Playback controls',
  noteInput: 'Note input',
  elapsed: 'Elapsed time',
  position: 'Measure and beat',
  tempo: 'Tempo',
  undoRedo: 'Undo and redo',
  exportShort: 'Export',
  panels: 'Panels',
  more: 'More',
  palettes: 'Palettes',
  layout: 'Layout',
  properties: 'Properties',
  selection: 'Selection',
  selectionFilter: 'Selection filter',
  mixer: 'Mixer',
  piano: 'Piano',
  pianoKeyboard: 'Piano keyboard',
  timeline: 'Timeline',
  closePanel: 'Close the panel',
  panelOptions: 'More options',
  notYet: 'Not available yet',
  notYetOf: '%1: not available yet',
  panelEmpty: 'Not available yet. For now this version opens and shows scores; writing comes later.',
  pageView: 'Page view',
  zoom: 'Zoom',
  zoomBox: 'Zoom percentage',
  pageOf: 'Page %1 of %2',
  pageLabel: 'Page %1 of %2',
  scores: 'Scores',
  plugins: 'Plugins',
  learn: 'Learn',
  homeNav: 'Home',
  search: 'Search',
  searchScores: 'Search scores',
  newScore: 'New score',
  openOther: 'Open other…',
  name: 'Name',
  modified: 'Modified',
  pages: 'Pages',
  pagesCount: '%1 pages',
  pageCount1: '1 page',
  today: 'Today, %1',
  yesterday: 'Yesterday, %1',
  noRecent: 'No recent scores yet.',
  noRecentHint: 'Open a score from your device (MuseScore, MusicXML, Guitar Pro, MEI or TablEdit), or drop one here. It stays on this device, in this browser.',
  noMatch: 'No recent score matches “%1”.',
  removeRecent: 'Remove %1 from the list',
  drop: 'Drop a score file here to open it.',
  fine: 'Notavia is free and open source (GPL-3.0), made from the code of MuseScore Studio 4.7.6. An independent project, not affiliated with or endorsed by Muse Group. Your score stays on your device: nothing is sent.',
  pluginsPage: 'Plugins are not available yet.',
  learnPage: 'Learn is not available yet.',
  publishNotYet: 'Publish: not available yet',
  starting: 'Starting…',
  ready: 'Ready.',
  opening: 'Opening %1…',
  openFailed: 'Could not open %1: %2',
  engineFailed: 'The engine did not start: %1',
  notAScore: '%1 is not a score file Notavia opens. It opens MuseScore files (.mscz, .mscx), MusicXML (.musicxml, .xml, .mxl), Guitar Pro, MEI and TablEdit.',
  formatNotYet: '%1 cannot be opened yet: Notavia does not open %2 files yet.',
  recentGone: 'This recent file is no longer stored in this browser.',
  clearRecent: 'Clear recent files',
  noScoreOpen: 'Open a score first.',
};
type Key = keyof typeof en;

const pt: Record<Key, string> = {
  menus: 'Menus',
  menu: 'Menu',
  menuFile: '&Arquivo',
  menuEdit: '&Editar',
  menuView: '&Visualizar',
  menuAdd: 'A&dicionar',
  menuFormat: 'F&ormatar',
  menuTools: '&Ferramentas',
  menuPlugins: '&Plugins',
  menuHelp: 'A&juda',
  homeLink: 'Notavia: início',
  areas: 'Áreas',
  home: 'Início',
  score: 'Partitura',
  publish: 'Publicar',
  openScores: 'Partituras abertas',
  closeScore: 'Fechar %1',
  switchScore: 'Partitura aberta: %1. Trocar de partitura',
  playback: 'Controles de reprodução',
  noteInput: 'Inserção de notas',
  elapsed: 'Tempo decorrido',
  position: 'Compasso e tempo',
  tempo: 'Andamento',
  undoRedo: 'Desfazer e refazer',
  exportShort: 'Exportar',
  panels: 'Painéis',
  more: 'Mais',
  palettes: 'Paletas',
  layout: 'Layout',
  properties: 'Propriedades',
  selection: 'Seleção',
  selectionFilter: 'Filtro de seleção',
  mixer: 'Mixer',
  piano: 'Piano',
  pianoKeyboard: 'Teclado de piano',
  timeline: 'Linha do tempo',
  closePanel: 'Fechar o painel',
  panelOptions: 'Mais opções',
  notYet: 'Ainda não disponível',
  notYetOf: '%1: ainda não disponível',
  panelEmpty: 'Ainda não disponível. Por enquanto esta versão abre e mostra partituras; escrever vem depois.',
  pageView: 'Visão de página',
  zoom: 'Zoom',
  zoomBox: 'Porcentagem do zoom',
  pageOf: 'Página %1 de %2',
  pageLabel: 'Página %1 de %2',
  scores: 'Partituras',
  plugins: 'Plugins',
  learn: 'Aprender',
  homeNav: 'Início',
  search: 'Buscar',
  searchScores: 'Buscar nas partituras',
  newScore: 'Nova partitura',
  openOther: 'Abrir outra…',
  name: 'Nome',
  modified: 'Modificada',
  pages: 'Páginas',
  pagesCount: '%1 páginas',
  pageCount1: '1 página',
  today: 'Hoje, %1',
  yesterday: 'Ontem, %1',
  noRecent: 'Nenhuma partitura recente ainda.',
  noRecentHint: 'Abra uma partitura do seu aparelho (MuseScore, MusicXML, Guitar Pro, MEI ou TablEdit), ou solte uma aqui. Ela fica neste aparelho, neste navegador.',
  noMatch: 'Nenhuma partitura recente com “%1”.',
  removeRecent: 'Tirar %1 da lista',
  drop: 'Solte aqui um arquivo de partitura para abrir.',
  fine: 'O Notavia é grátis e de código aberto (GPL-3.0), feito do código do MuseScore Studio 4.7.6. Projeto independente, sem vínculo com a Muse Group nem endosso dela. A partitura fica no seu aparelho: nada é enviado.',
  pluginsPage: 'Os plugins ainda não estão disponíveis.',
  learnPage: 'Aprender ainda não está disponível.',
  publishNotYet: 'Publicar: ainda não disponível',
  starting: 'Iniciando…',
  ready: 'Pronto.',
  opening: 'Abrindo %1…',
  openFailed: 'Não foi possível abrir %1: %2',
  engineFailed: 'O motor não iniciou: %1',
  notAScore: '%1 não é um arquivo de partitura que o Notavia abre. Ele abre arquivos do MuseScore (.mscz, .mscx), MusicXML (.musicxml, .xml, .mxl), Guitar Pro, MEI e TablEdit.',
  formatNotYet: 'Ainda não é possível abrir %1: o Notavia ainda não abre arquivos %2.',
  recentGone: 'Este arquivo recente não está mais guardado neste navegador.',
  clearRecent: 'Limpar arquivos recentes',
  noScoreOpen: 'Abra uma partitura primeiro.',
};

const MESSAGES: Record<Lang, Record<Key, string>> = { en, pt };

/** The message `key`, with %1, %2… replaced by `args`. */
export function t(key: Key, ...args: (string | number)[]): string {
  return MESSAGES[lang][key].replace(/%(\d)/g, (_, n: string) => String(args[Number(n) - 1] ?? ''));
}

/** A MuseScore title without the & that marks the letter for the keyboard ("&Open…" is "Open…"). */
export const plain = (title: string): string => title.replace(/&(.)/g, '$1');

/** A MuseScore action's title in the app's language, and its shortcut. */
export function action(code: string): { title: string; shortcut?: string } {
  const a = ACTIONS[code];
  return { title: plain(a[lang]), shortcut: a.k };
}

/** Fills the page's texts: data-t (text), data-t-label (aria-label), data-t-title (title) take a message key;
 *  data-a takes a MuseScore action code and sets aria-label to its title and title to "title (shortcut)". */
export function translate(root: ParentNode): void {
  document.documentElement.lang = lang === 'pt' ? 'pt-BR' : 'en';
  for (const el of root.querySelectorAll<HTMLElement>('[data-t]')) el.textContent = t(el.dataset.t as Key);
  for (const el of root.querySelectorAll<HTMLElement>('[data-t-label]')) el.setAttribute('aria-label', t(el.dataset.tLabel as Key));
  for (const el of root.querySelectorAll<HTMLElement>('[data-t-title]')) el.title = t(el.dataset.tTitle as Key);
  for (const el of root.querySelectorAll<HTMLElement>('[data-t-placeholder]')) {
    (el as HTMLInputElement).placeholder = t(el.dataset.tPlaceholder as Key);
  }
  for (const el of root.querySelectorAll<HTMLElement>('[data-a]')) {
    const { title, shortcut } = action(el.dataset.a!);
    const text = el.querySelector<HTMLElement>('[data-a-text]');
    if (text) text.textContent = title.replace(/…$/, '');
    else el.setAttribute('aria-label', title);
    el.title = shortcut ? `${title} (${shortcut})` : title;
    if (shortcut) el.setAttribute('aria-keyshortcuts', shortcut.replace(/Ctrl/g, 'Control'));
  }
}
