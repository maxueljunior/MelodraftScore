// Edit > Preferences (items L4e, L3g, L3h, L3j and L3i of docs/LEVE.md): MuseScore Studio's PreferencesDialog
// (PreferencesDialog.qml, PreferencesModel), in the app's dialog style. The pages are listed in MuseScore's order; each
// page whose functions exist here is a function in PAGES below (General, Canvas, Note input, Score, Audio & MIDI, MIDI mappings, Video, Percussion, Import, Braille; item L10r: Shortcuts, Folders and Advanced, in preferencesPages.ts), and the others
// stay in the list, switched off, saying so. Inside a page, a section whose function does not exist yet is drawn switched off, with the reason.
// The settings change a copy, OK keeps it (PreferencesModel::apply) and Cancel, Esc or the cross drop it
// (rollbackSettings); "Reset preferences" asks first and puts the defaults back at once, as resetFactorySettings does,
// for everything the app keeps as the desktop keeps its settings (SETTINGS_STORES). Downloaded the first time the
// dialog opens.
import { setAccept } from './fileAccept';
import { APP_DEFAULTS, SETTINGS_STORES, loadAppPrefs, saveAppPrefs, startLanguage, startPartStyle, startScoreStyle, type AppPrefs, type ZoomType } from './appPrefs';
import { DEFAULT_OUTPUT, canChooseOutput, type AudioOutputs, type OutputDevice } from './audioOutputs';
import { NONE_DEVICE, type MidiDevices } from './midiDevices';
import { buildMidiMappingPage, word as mappingWord } from './midiMappingPage';
import type { MidiMapping, MidiRemote } from './midiRemote';
import { ask, button, makeDialog } from './dialog';
import { action, lang, locale, pick, t } from './i18n';
import { IMPORT_DEFAULTS, OVERTURE_CHARSETS, loadImportPrefs, saveImportPrefs, type ImportPrefs } from './importPrefs';
import { BRAILLE_TABLES, LANGUAGES, PREFERENCE_PAGES, PREFERENCE_TEXTS, SHORTEST_NOTES } from './preferencesData';
import { replaceUserShortcuts, type ShortcutRow } from './shortcutStore';
import { applyAppearance, loadAppearance, saveAppearance, type Appearance } from './appearance';

export const tr = (key: keyof typeof PREFERENCE_TEXTS): string => pick(PREFERENCE_TEXTS[key], (l) => l.prefs.texts[key]);

/** The dialog's own messages (Melodraft's, not MuseScore's), here and not in i18n.ts so that they are downloaded only
 *  with the dialog; in the other languages, in the language's file (locales/<code>.ts). %1 is the first argument. */
const NOTES = {
  en: {
    prefsImportLead: 'These settings are used when you open a file from another program, such as MusicXML, MIDI or MEI. A score already open stays as it was opened.',
    prefsNoFile: 'No file chosen',
    prefsChoose: 'Choose…',
    prefsNotKept: 'The browser did not keep the preferences (its storage for this site is full or turned off). Nothing was changed.',
    prefsReload: 'Load the page again to use the new language.',
    prefsStartNotYet: 'The app always starts empty, on Home: the other ways to start are not available yet.',
    prefsWelcomeNotYet: 'Melodraft has no welcome screen yet.',
    prefsCanvasLead: 'The default zoom is used when a score or a part is first shown. The other settings work at once.',
    prefsColumnNarrow: 'On a tablet or a phone the pages are always in a column.',
    prefsLimitScroll: 'Here the view always stops at the edges of the pages.',
    prefsNoSelection: 'Selecting elements is not available yet.',
    prefsVideoBuiltIn: 'Here the video converter comes with the app, downloaded the first time you export a video: there is nothing to install or locate.',
    prefsScoreLead: '“%1” is used when a score from another program is imported, such as MusicXML or MIDI; a saved score keeps its own style. “%2” is used when a part is made: created in File > Parts, reset, or exported before it was opened; the parts already made keep their own style.',
    prefsStyleReload: 'Load the page again to use the new style.',
    prefsClear: 'Clear',
    prefsAudioLead: '“%1” works at once, also while a score plays, and in the audio you export.',
    prefsOutputAsk: 'The browser names its outputs only to a site allowed to use the microphone, so it asks when you open the list. Nothing is recorded.',
    prefsOutputDenied: 'The browser names its outputs only to a site allowed to use the microphone, and this site is not. You can allow it in the site’s settings, from the address bar; nothing is recorded.',
    prefsOutputNone: 'This browser always plays through the system’s default output. Choosing another output works in Chrome and Edge.',
    prefsBufferNote: 'The browser chooses the buffer size.',
    prefsBufferBrowser: 'Chosen by the browser',
    prefsMidiLead: 'The keys you play on the MIDI input sound with the score’s first instrument (the first key starts the sound), and what the score plays also goes to the MIDI output. In note input the keys write notes (Edit > Preferences > Note input).',
    prefsMidiAsk: 'The browser asks before a site can use MIDI devices: allow it to choose yours here.',
    prefsMidiDenied: 'This site is not allowed to use MIDI devices. You can allow it in the site’s settings, from the address bar.',
    prefsMidiNone: 'This browser does not give sites MIDI devices (Safari, also on the iPhone and iPad). They work in Chrome, Edge and Firefox.',
    prefsMidiError: 'The browser could not open the MIDI devices.',
    prefsMuteHidden: 'It acts when you hide or show an instrument in the Layout panel; a score opens with its mixer as it was saved.',
    prefsBrailleLead: 'The table translates the lyrics and texts the Braille panel shows, from the next measure it shows. The interval direction is how the six-key input reads the intervals of a chord: “Auto” follows the clef (down in the treble clefs and in the C clefs up to alto; up in the others, such as bass and tenor).',
    prefsBrailleOff: 'These options work with the Braille panel: show it to change them.',
    prefsNoteInputLead: 'The default input mode is used by the Note input item (in the Add > Notes menu, and the pencil on a phone); N always starts input by note name. The other settings work at once.',
    prefsPercussionLead: 'The panel opens and closes by itself as you select and enter notes, as chosen below. On a tablet or a phone it does not open by itself, so that it does not cover the score: open it from the side bar.',
    prefsMidiMappingLead: 'A key or a control of your MIDI keyboard can run one of these actions instead of writing a note: select the action, choose “%1”, then press the key or move the control. The mappings work while “%2” is on (Playback menu), from when you choose OK.',
    prefsMmcLead: 'Your MIDI keyboard’s transport buttons (MIDI Machine Control) can also play, pause and stop the score and move it to a time, while “%1” is on. The browser asks first, with a warning about controlling your MIDI devices: the app only reads what the buttons send.',
    prefsMmcOn: 'Your MIDI keyboard’s transport buttons (MIDI Machine Control) play, pause and stop the score and move it to a time, while “%1” is on.',
    prefsMmcDenied: 'This site is not allowed to receive system exclusive messages, so your MIDI keyboard’s transport buttons do not reach it. You can allow them in the site’s settings, from the address bar.',
    prefsMmcAllow: 'Allow transport buttons…',
    prefsShortcutsLead: 'Select an action and choose “%1” (or press Enter) to set its shortcut; the changes are kept when you choose OK. In a browser tab, Ctrl+N, Ctrl+T, Ctrl+W and a few other keys belong to the browser, so they also work with Alt added (Ctrl+Alt+N), and the list shows that one.',
    prefsShortcutsNone: 'No action matches the search.',
    prefsShortcutsBadFile: 'This file has no shortcuts the app knows.',
    prefsFoldersLead: 'Scores, styles and the other files are chosen in the browser’s own windows each time, so only the Plugins folder is a folder of your computer here: it is read again each time the page opens, together with the plugins installed in this browser (Home > Plugins).',
    prefsFolderNone: 'No folder chosen',
    prefsFolderOff: 'In the browser’s window, when needed',
    prefsFolderNoPicker: 'This browser cannot choose a folder. Install the plugins in Home > Plugins instead.',
    prefsFolderAsk: 'If the browser asks to read the folder when you run a plugin, allow it.',
    prefsAdvancedLead: 'Only the advanced settings the app uses are listed here.',
    prefsAdvancedNone: 'No setting matches the search.',
    prefsAppearanceLead: 'The choices show at once; Cancel puts back the ones you had. “%1” follows your browser or system, and the paper and background take a color or a picture.',
    prefsNoPicture: 'No picture chosen',
    prefsPictureBad: 'The browser could not read this file as a picture.',
    prefsFontDefault: 'The app’s own',
    prefsFontsNote: 'Only typefaces installed on this computer are listed; the text changes at once.',
    prefsThemeFixed: 'The theme follows the system now. Turn it off to choose one.',
    prefsSaveLead: 'A copy of each score with changes you have not saved is kept in this browser, and the app offers to restore it the next time you open it. Saving or closing a score removes its copy, which never leaves your device. Google Drive and OneDrive are written to only when you click Save. Publishing is not available yet.',
  },
  pt: {
    prefsImportLead: 'Estas configurações valem quando você abre um arquivo de outro programa, como MusicXML, MIDI ou MEI. Uma partitura já aberta fica como foi aberta.',
    prefsNoFile: 'Nenhum arquivo escolhido',
    prefsChoose: 'Escolher…',
    prefsNotKept: 'O navegador não guardou as preferências (o espaço dele para este site está cheio ou desligado). Nada foi mudado.',
    prefsReload: 'Recarregue a página para usar o novo idioma.',
    prefsStartNotYet: 'O app sempre começa vazio, no Início: as outras formas de começar ainda não estão disponíveis.',
    prefsWelcomeNotYet: 'O Melodraft ainda não tem tela de boas-vindas.',
    prefsCanvasLead: 'A ampliação padrão vale quando uma partitura ou uma parte é mostrada pela primeira vez. As outras configurações valem na hora.',
    prefsColumnNarrow: 'No tablet e no celular as páginas ficam sempre em coluna.',
    prefsLimitScroll: 'Aqui a rolagem sempre para nas bordas das páginas.',
    prefsNoSelection: 'Selecionar elementos ainda não está disponível.',
    prefsVideoBuiltIn: 'Aqui o conversor de vídeo vem com o app e é baixado na primeira vez que você exporta um vídeo: não há nada a instalar nem localizar.',
    prefsScoreLead: '“%1” vale quando uma partitura de outro programa é importada, como MusicXML ou MIDI; uma partitura salva mantém o próprio estilo. “%2” vale quando uma parte é feita: criada em Arquivo > Partes, redefinida, ou exportada antes de ser aberta; as partes já feitas mantêm o próprio estilo.',
    prefsStyleReload: 'Recarregue a página para usar o novo estilo.',
    prefsClear: 'Limpar',
    prefsAudioLead: '“%1” vale na hora, também com uma partitura tocando, e no áudio que você exporta.',
    prefsOutputAsk: 'O navegador só mostra os nomes das saídas a um site com permissão para usar o microfone, por isso ele pede quando você abre a lista. Nada é gravado.',
    prefsOutputDenied: 'O navegador só mostra os nomes das saídas a um site com permissão para usar o microfone, e este site não tem. Você pode dar a permissão nas configurações do site, pela barra de endereço; nada é gravado.',
    prefsOutputNone: 'Este navegador sempre toca pela saída padrão do sistema. Escolher outra saída funciona no Chrome e no Edge.',
    prefsBufferNote: 'O tamanho do buffer é escolhido pelo navegador.',
    prefsBufferBrowser: 'Escolhido pelo navegador',
    prefsMidiLead: 'As teclas tocadas na entrada MIDI soam com o primeiro instrumento da partitura (a primeira tecla liga o som), e o que a partitura toca vai também para a saída MIDI. Na inserção de notas as teclas escrevem notas (Editar > Preferências > Inserção de notas).',
    prefsMidiAsk: 'O navegador pede permissão antes de um site usar dispositivos MIDI: permita para escolher os seus aqui.',
    prefsMidiDenied: 'Este site não tem permissão para usar dispositivos MIDI. Você pode dar a permissão nas configurações do site, pela barra de endereço.',
    prefsMidiNone: 'Este navegador não dá dispositivos MIDI aos sites (o Safari, também no iPhone e no iPad). Eles funcionam no Chrome, no Edge e no Firefox.',
    prefsMidiError: 'O navegador não conseguiu abrir os dispositivos MIDI.',
    prefsMuteHidden: 'Vale quando você oculta ou exibe um instrumento no painel Layout; uma partitura abre com o mixer como foi salvo.',
    prefsBrailleLead: 'A tabela traduz a letra e os textos que o painel Braille mostra, a partir do próximo compasso que ele mostrar. A direção dos intervalos é como a entrada de seis teclas lê os intervalos de um acorde: “Automático” segue a clave (para baixo nas claves de sol e nas de dó até a de contralto; para cima nas outras, como as de fá e de tenor).',
    prefsBrailleOff: 'Estas opções são do painel Braille: mostre o painel para mudá-las.',
    prefsNoteInputLead: 'O modo de inserção padrão vale para o item “Inserção de notas” (no menu Adicionar > Notas, e o lápis no celular); N sempre começa por nome da nota. As outras configurações valem na hora.',
    prefsPercussionLead: 'O painel abre e fecha sozinho conforme você seleciona e escreve notas, como escolhido abaixo. No tablet e no celular ele não abre sozinho, para não cobrir a partitura: abra-o pela barra lateral.',
    prefsMidiMappingLead: 'Uma tecla ou um controle do seu teclado MIDI pode fazer uma destas ações em vez de escrever uma nota: selecione a ação, escolha “%1” e aperte a tecla ou mexa no controle. Os mapeamentos valem com “%2” ligado (menu Reprodução), a partir do OK.',
    prefsMmcLead: 'Os botões de transporte do seu teclado MIDI (MIDI Machine Control) também podem tocar, pausar e parar a partitura e levá-la a um tempo, com “%1” ligado. O navegador pede antes, com um aviso sobre controlar os seus dispositivos MIDI: o app só lê o que os botões mandam.',
    prefsMmcOn: 'Os botões de transporte do seu teclado MIDI (MIDI Machine Control) tocam, pausam e param a partitura e a levam a um tempo, com “%1” ligado.',
    prefsMmcDenied: 'Este site não tem permissão para receber mensagens de sistema exclusivo, então os botões de transporte do seu teclado MIDI não chegam a ele. Você pode dar a permissão nas configurações do site, pela barra de endereço.',
    prefsMmcAllow: 'Permitir os botões de transporte…',
    prefsShortcutsLead: 'Selecione uma ação e escolha “%1” (ou aperte Enter) para definir o atalho dela; as mudanças valem quando você escolhe OK. Numa aba do navegador, Ctrl+N, Ctrl+T, Ctrl+W e mais algumas teclas são do navegador, então também funcionam com Alt (Ctrl+Alt+N), e a lista mostra essa.',
    prefsShortcutsNone: 'Nenhuma ação corresponde à busca.',
    prefsShortcutsBadFile: 'Este arquivo não tem atalhos que o app conheça.',
    prefsFoldersLead: 'Partituras, estilos e os outros arquivos são escolhidos nas janelas do próprio navegador, a cada vez; por isso só a pasta Plugins é uma pasta do seu computador aqui: ela é lida de novo cada vez que a página abre, junto com os plugins instalados neste navegador (Início > Plugins).',
    prefsFolderNone: 'Nenhuma pasta escolhida',
    prefsFolderOff: 'Na janela do navegador, se preciso',
    prefsFolderNoPicker: 'Este navegador não escolhe pastas. Instale os plugins em Início > Plugins.',
    prefsFolderAsk: 'Se o navegador pedir para ler a pasta quando você rodar um plugin, permita.',
    prefsAdvancedLead: 'Aqui estão só as configurações avançadas que o app usa.',
    prefsAdvancedNone: 'Nenhuma configuração corresponde à busca.',
    prefsAppearanceLead: 'As escolhas aparecem na hora; Cancelar devolve as que você tinha. “%1” segue o navegador ou o sistema, e o papel e o fundo aceitam uma cor ou uma imagem.',
    prefsNoPicture: 'Nenhuma imagem escolhida',
    prefsPictureBad: 'O navegador não conseguiu ler este arquivo como imagem.',
    prefsFontDefault: 'A do próprio app',
    prefsFontsNote: 'Só aparecem as fontes instaladas neste computador; o texto muda na hora.',
    prefsThemeFixed: 'O tema segue o sistema agora. Desligue para escolher um.',
    prefsSaveLead: 'Uma cópia de cada partitura com alterações não salvas fica guardada neste navegador, e o app oferece restaurá-la na próxima vez que você o abrir. Ao salvar ou fechar a partitura, a cópia é removida; ela nunca sai do seu aparelho. No Google Drive e no OneDrive, a partitura só é salva quando você clica em Salvar. Publicar ainda não está disponível.',
  },
} as const;
export type NoteKey = keyof (typeof NOTES)['en'];
export const n = (key: NoteKey, ...args: string[]): string =>
  (locale?.notes ?? NOTES[lang as 'en' | 'pt'])[key].replace(/%(\d)/g, (_, i: string) => args[Number(i) - 1] ?? '');

/** The page last opened (PreferencesModel's preferencesDialogLastOpenedPageId), while the app is open. */
let lastPage = 'general';

/** What the dialog changes: a copy of the settings, kept by OK. */
export interface Draft {
  import: ImportPrefs;
  app: AppPrefs;
  /** Braille > "Show braille panel" (score/braille/status): the panel shown, as View > Braille shows it. */
  braillePanel: boolean;
  /** Note input > "Hear playback when adding, editing, and selecting notes" (the Playback settings' item too). */
  hear: boolean;
  /** Item L9r8: Note input > "Play when setting pitch (input by duration mode only)". */
  preview: boolean;
  /** Item L5r3: MIDI mappings' list (the 19 actions), once the page was shown; OK keeps it (MidiDeviceMappingModel::apply). */
  mappings?: MidiMapping[];
  /** Item L10r: Shortcuts' list, the shortcuts the user set (shortcutStore.ts), once the page was shown; OK keeps it
   *  (ShortcutsModel::apply) */
  shortcuts?: Record<string, string>;
  /** Item L10r: the Shortcuts page's search (Home > Plugins' "Edit shortcut" starts it with the plugin) */
  shortcutSearch?: string;
  /** Item L10r: Folders > Plugins, a folder chosen (null: cleared), kept by OK; undefined: as it was */
  pluginsFolder?: FileSystemDirectoryHandle | null;
  /** Item L10r: Advanced > Palette scale, once changed; kept by OK */
  paletteScale?: number;
  /** Item L10r2: Appearance's choices, once the page was shown; each is on the page at once and OK keeps them */
  appearance?: Appearance;
}

/** What the app does when the settings change: OK kept them, or "Reset preferences" removed them all. */
export interface PreferencesHost {
  /** The audio's block once the sound has started (Audio & MIDI's buffer size), null before. */
  bufferSize(): number | null;
  /** The browser's audio outputs (Audio & MIDI's Audio device), and the one the sound goes to, null for the default. */
  outputs: AudioOutputs;
  outputDevice(): OutputDevice | null;
  /** Plays to that output at once and keeps it; false when it could not be opened (the one before stays). */
  selectOutputDevice(device: OutputDevice | null): Promise<boolean>;
  /** The browser's MIDI devices (Audio & MIDI's MIDI input and MIDI output, item L5r). */
  midi: MidiDevices;
  /** A MIDI device chosen in the box: connected at once, kept by OK, put back by Cancel. */
  selectMidiDevice(kind: 'input' | 'output', id: string): void;
  /** Preferences > MIDI mappings' mappings (item L5r3). */
  midiRemote: MidiRemote;
  /** The dialog closed without OK. */
  cancelled(): void;
  /** Whether the Braille panel is shown (Braille > "Show braille panel", item L3f3). */
  braillePanel(): boolean;
  /** Whether a note is heard when it is added, edited or selected (item L5j2). */
  hearWhenEditing(): boolean;
  /** Whether the pitch chosen in the note input by duration is heard (item L9r8). */
  previewByDuration(): boolean;
  /** OK kept the settings; `braillePanel`, the Braille panel to show or not, `hear` the note heard or not, and
   *  `preview` the pitch chosen by duration heard or not. */
  applied(app: AppPrefs, braillePanel: boolean, hear: boolean, preview: boolean): void;
  reset(): void;
  /** Item L10r: the actions of Preferences > Shortcuts, with the shortcut each has by default */
  shortcutRows(): Promise<ShortcutRow[]>;
  /** OK kept other shortcuts (shortcutStore.ts) */
  shortcutsApplied(): void;
}

/** A page of the dialog: it draws its settings into `panel` from `draft`, and draws them again after a reset. */
interface Page {
  build(panel: HTMLElement, draft: Draft, host: PreferencesHost): void;
}

let uid = 0;
export const id = (name: string) => `prefs-${name}-${++uid}`;

export function section(title: string): HTMLElement {
  const sec = document.createElement('section');
  sec.className = 'dlg-sec prefs-sec';
  const h = document.createElement('h3');
  h.id = id('sec');
  h.textContent = title;
  sec.setAttribute('aria-labelledby', h.id);
  sec.append(h);
  return sec;
}

export function checkbox(text: string, checked: boolean, change?: (on: boolean) => void, hint?: string): HTMLLabelElement {
  const label = document.createElement('label');
  label.className = 'dlg-check';
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.checked = checked;
  if (change) input.addEventListener('change', () => change(input.checked));
  else input.disabled = true;
  const span = document.createElement('span');
  span.textContent = text;
  if (hint) {
    const small = document.createElement('small');
    small.className = 'dlg-hint';
    small.textContent = hint;
    span.append(small);
  }
  label.append(input, span);
  return label;
}

/** ComboBoxWithTitle: the title at the left and the choice beside it, at the column's width. */
export function combo(title: string, options: { value: string; text: string }[], value: string, change?: (value: string) => void): HTMLLabelElement {
  const label = document.createElement('label');
  label.className = 'prefs-combo';
  const span = document.createElement('span');
  span.textContent = title;
  span.id = id('title');
  const select = document.createElement('select');
  select.setAttribute('aria-labelledby', span.id);
  for (const option of options) select.add(new Option(option.text, option.value, false, option.value === value));
  if (change) select.addEventListener('change', () => change(select.value));
  else select.disabled = true;
  label.append(span, select);
  return label;
}

/** A choice among a few (RoundedRadioButton in a RadioButtonGroup); `change` undefined draws them switched off. */
function radios<T>(options: { value: T; text: string }[], value: T, change?: (value: T) => void): HTMLDivElement {
  const group = document.createElement('div');
  group.setAttribute('role', 'radiogroup');
  const name = id('radio');
  for (const option of options) {
    const label = document.createElement('label');
    label.className = 'dlg-check';
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = name;
    input.checked = option.value === value;
    if (change) input.addEventListener('change', () => input.checked && change(option.value));
    else input.disabled = true;
    const span = document.createElement('span');
    span.textContent = option.text;
    label.append(input, span);
    group.append(label);
  }
  return group;
}

/** IncrementalPropertyControl: a whole number between `min` and `max`, with its unit after it. A value typed out of
 *  range goes back to the nearest end when the field is left, as the desktop's control does. */
export function numberField(
  title: string | null,
  value: number,
  range: { min: number; max: number; step?: number; unit?: string },
  change?: (value: number) => void,
): { el: HTMLElement; input: HTMLInputElement } {
  const el = document.createElement(title ? 'label' : 'span');
  el.className = 'prefs-num';
  const input = document.createElement('input');
  input.type = 'number';
  input.inputMode = 'numeric';
  input.min = String(range.min);
  input.max = String(range.max);
  input.step = String(range.step ?? 1);
  input.value = String(value);
  if (change) {
    const commit = () => {
      const typed = Math.round(Number(input.value));
      const kept = Number.isFinite(typed) && input.value !== '' ? Math.min(range.max, Math.max(range.min, typed)) : value;
      input.value = String(kept);
      value = kept;
      change(kept);
    };
    input.addEventListener('change', commit);
  } else input.disabled = true;
  if (title) {
    const span = document.createElement('span');
    span.textContent = title;
    el.append(span);
  }
  const box = document.createElement('span');
  box.className = 'dlg-num';
  box.append(input);
  if (range.unit) {
    const unit = document.createElement('span');
    unit.className = 'dlg-unit';
    unit.textContent = range.unit;
    unit.setAttribute('aria-hidden', 'true');
    box.append(unit);
  }
  el.append(box);
  return { el, input };
}

/** Why a setting is switched off here: drawn under it. */
export function offNote(text: string): HTMLParagraphElement {
  const p = document.createElement('p');
  p.className = 'dlg-text prefs-off';
  p.textContent = text;
  return p;
}

/** A line at the top of a page saying when its settings take effect (PRODUCT.md: the app explains itself). */
export function lead(panel: HTMLElement, text: string): void {
  const p = document.createElement('p');
  p.className = 'dlg-text prefs-lead';
  p.textContent = text;
  panel.append(p);
}

/** Preferences > General (GeneralPreferencesPage.qml): the language, the program start and the welcome screen.
 *  The automatic update section is not drawn, as in a desktop app that cannot update itself (isAppUpdatable): the
 *  page is always the latest. The keyboard layout and the remote control are commented out in MuseScore too. */
const generalPage: Page = {
  build(panel, draft) {
    // LanguagesSection: "System default" and the languages, sorted by code. The new one is used after a restart
    // (LanguagesService: restartRequiredToApplyLanguage), here when the page is loaded again. Its "Check for language
    // updates" is not drawn: the translations come with the page.
    const language = section(tr('language'));
    const select = document.createElement('select');
    select.setAttribute('aria-labelledby', language.querySelector('h3')!.id);
    select.className = 'prefs-select';
    for (const option of [{ code: 'system', name: tr('systemDefault') }, ...LANGUAGES]) {
      select.add(new Option(option.name, option.code, false, option.code === draft.app.language));
    }
    if (select.selectedIndex < 0) select.value = 'system';
    const restart = document.createElement('p');
    restart.className = 'dlg-text prefs-restart';
    restart.setAttribute('role', 'status');
    const showRestart = () => {
      restart.textContent = draft.app.language !== startLanguage ? `${tr('restartRequired')}. ${n('prefsReload')}` : '';
    };
    select.addEventListener('change', () => {
      draft.app.language = select.value;
      showRestart();
    });
    showRestart();
    language.append(select, restart);

    // ProgramStartSection: the app always starts empty, on Home (StartEmpty, the desktop's default)
    const start = section(tr('programStart'));
    start.classList.add('prefs-disabled');
    start.append(
      radios(
        [
          { value: 0, text: tr('startEmpty') },
          { value: 1, text: tr('continueSession') },
          { value: 2, text: tr('startNewScore') },
          { value: 3, text: tr('startWithScore') },
        ],
        0,
      ),
      offNote(n('prefsStartNotYet')),
    );

    const welcome = section(tr('welcome'));
    welcome.classList.add('prefs-disabled');
    welcome.append(checkbox(tr('showWelcome'), false), offNote(n('prefsWelcomeNotYet')));

    panel.append(language, start, welcome);
  },
};

/** The zoom a field allows: MuseScore's 10 to 1600%. */
const ZOOM_FIELD = { min: 10, max: 1600, step: 10, unit: '%' };

/** Preferences > Canvas (CanvasPreferencesPage.qml): the zoom, the pages' scrolling and the selection. */
const canvasPage: Page = {
  build(panel, draft) {
    lead(panel, n('prefsCanvasLead'));

    // ZoomSection: the default zoom's type, its percentage beside it (only for Percentage), the mouse's precision
    const zoom = section(tr('zoom'));
    const types: { value: ZoomType; key: 'zoomPercentage' | 'zoomPageWidth' | 'zoomWholePage' | 'zoomTwoPages' }[] = [
      { value: 0, key: 'zoomPercentage' },
      { value: 1, key: 'zoomPageWidth' },
      { value: 2, key: 'zoomWholePage' },
      { value: 3, key: 'zoomTwoPages' },
    ];
    const level = numberField(null, Math.min(ZOOM_FIELD.max, draft.app.zoomLevel), ZOOM_FIELD, (value) => (draft.app.zoomLevel = value));
    level.input.setAttribute('aria-label', `${tr('defaultZoom')} (%)`);
    level.input.disabled = draft.app.zoomType !== 0;
    const type = combo(
      tr('defaultZoom'),
      types.map(({ value, key }) => ({ value: String(value), text: tr(key) })),
      String(draft.app.zoomType),
      (value) => {
        draft.app.zoomType = Number(value) as ZoomType;
        level.input.disabled = draft.app.zoomType !== 0;
      },
    );
    // The percentage in the same row, named on its own (the choice is the row's labelled control)
    type.append(level.el);
    const precision = numberField(tr('mouseZoomPrecision'), draft.app.mouseZoomPrecision, { min: 1, max: 16 }, (value) => (draft.app.mouseZoomPrecision = value));
    precision.el.classList.add('prefs-combo');
    zoom.append(type, precision.el);

    // ScrollPagesSection: horizontal or vertical. The view never scrolls past the pages here: "Limit scroll area"
    // is drawn as it works, on and switched off.
    const scroll = section(tr('scrollPages'));
    scroll.append(
      radios(
        [
          { value: false, text: tr('horizontal') },
          { value: true, text: tr('vertical') },
        ],
        draft.app.vertical,
        (vertical) => (draft.app.vertical = vertical),
      ),
      offNote(n('prefsColumnNarrow')),
    );
    const limit = document.createElement('div');
    limit.className = 'prefs-disabled';
    limit.append(checkbox(tr('limitScroll'), true), offNote(n('prefsLimitScroll')));
    scroll.append(limit);

    // MiscellaneousSection: selecting does not exist yet
    const misc = section(tr('misc'));
    misc.classList.add('prefs-disabled');
    misc.append(numberField(tr('proximity'), 2, { min: 1, max: 99, unit: tr('px') }).el, offNote(n('prefsNoSelection')));
    misc.querySelector('.prefs-num')!.classList.add('prefs-combo');

    panel.append(zoom, scroll, misc);
  },
};

/** The major version of the FFmpeg the video export is built with (tools/leve/video/build-ffmpeg.sh, n8.1.3), as
 *  VideoEncoderResolver gives it (FFmpegVersion). */
const FFMPEG_VERSION = 8;

/** Preferences > Video (VideoPreferencesPage.qml): the video converter. Here it comes with the app, so there is no
 *  folder to locate and nothing to download: those buttons are drawn switched off, with the reason. */
const videoPage: Page = {
  build(panel) {
    const video = section(tr('videoConverter'));
    const version = document.createElement('p');
    version.className = 'dlg-text';
    version.textContent = `${tr('ffmpegVersion')} ${FFMPEG_VERSION}`;
    const buttons = document.createElement('div');
    buttons.className = 'prefs-file prefs-flat';
    const locate = button(tr('ffmpegLocate'), 'btn');
    const download = button(tr('ffmpegDownload'), 'btn');
    locate.disabled = true;
    download.disabled = true;
    buttons.append(locate, download);
    video.append(version, buttons, offNote(n('prefsVideoBuiltIn')));
    panel.append(video);
  },
};

/** FilePicker beside its title (ComboBoxWithTitle's layout): the file's name, Choose… and Clear. The browser keeps no
 *  paths, so the field shows the name and is not typed in, and Clear stands for emptying the desktop's field (the
 *  setting is the path, empty for none). `pick` undefined draws it switched off. */
function filePicker(
  title: string,
  file: { name: string } | null,
  pick?: { dialogTitle: string; change(file: { name: string; text: string } | null): void },
): HTMLElement {
  const row = document.createElement('div');
  row.className = 'prefs-combo';
  const span = document.createElement('span');
  span.textContent = title;
  span.id = id('title');
  const box = document.createElement('div');
  box.className = 'prefs-file prefs-picker';
  const path = document.createElement('input');
  path.type = 'text';
  path.readOnly = true;
  path.value = file?.name ?? '';
  path.placeholder = n('prefsNoFile');
  path.setAttribute('aria-labelledby', span.id);
  const choose = button(n('prefsChoose'), 'btn');
  const clear = button(n('prefsClear'), 'btn');
  box.append(path, choose, clear);
  if (!pick) {
    path.disabled = true;
    choose.disabled = true;
    clear.disabled = true;
  } else {
    choose.title = pick.dialogTitle;
    clear.disabled = !file;
    const picker = document.createElement('input');
    picker.type = 'file';
    setAccept(picker, ['mss']);
    picker.hidden = true;
    picker.setAttribute('aria-label', `${pick.dialogTitle} (${tr('styleFilter')} (*.mss))`);
    choose.addEventListener('click', () => picker.click());
    picker.addEventListener('change', () => {
      const chosen = picker.files?.[0];
      picker.value = '';
      if (!chosen) return;
      void chosen.text().then((text) => {
        pick.change({ name: chosen.name, text });
        path.value = chosen.name;
        clear.disabled = false;
      });
    });
    clear.addEventListener('click', () => {
      pick.change(null);
      path.value = '';
      clear.disabled = true;
      choose.focus();
    });
    box.append(picker);
  }
  row.append(span, box);
  return row;
}

/** Preferences > Score (ScorePreferencesPage.qml, DefaultStyleSection.qml): the default styles, read when the page
 *  loads, as the desktop reads them only when it starts (DefaultStyle::init), so a new one says so. Every score opened
 *  or imported starts from the style for full score (EngravingProject::create), every part made from the style for
 *  parts. */
const scorePage: Page = {
  build(panel, draft) {
    lead(panel, n('prefsScoreLead', tr('scoreStyle'), tr('partStyle')));
    const styles = section(tr('defaultStyle'));
    const restart = document.createElement('p');
    restart.className = 'dlg-text prefs-restart';
    restart.setAttribute('role', 'status');
    const changed = (now: AppPrefs['partStyle'], start: AppPrefs['partStyle']) => (now?.text ?? null) !== (start?.text ?? null);
    const showRestart = () => {
      restart.textContent = changed(draft.app.scoreStyle, startScoreStyle) || changed(draft.app.partStyle, startPartStyle) ? n('prefsStyleReload') : '';
    };
    const full = filePicker(tr('scoreStyle'), draft.app.scoreStyle, {
      dialogTitle: tr('chooseScoreStyle'),
      change(file) {
        draft.app.scoreStyle = file;
        showRestart();
      },
    });
    const parts = filePicker(tr('partStyle'), draft.app.partStyle, {
      dialogTitle: tr('choosePartStyle'),
      change(file) {
        draft.app.partStyle = file;
        showRestart();
      },
    });
    showRestart();
    styles.append(full, parts, restart);
    panel.append(styles);
  },
};

/**
 * Audio & MIDI > "Audio device" (CommonAudioApiConfiguration.qml, item L3k): "System default" and the browser's
 * outputs by their names (audioOutputs.ts). A choice plays at once and is kept, with or without OK, as on the desktop
 * (CommonAudioApiConfigurationModel::deviceSelected); one that can't be opened says so, with the desktop's message, and
 * the one before stays. The browser names the outputs only to a site allowed to use the microphone: opening the box
 * asks for it first, as the prototype does (its item 7g), and opens the box again with the outputs once the browser
 * lets it (showPicker). Where the sound can't go to a chosen output (Firefox, Safari), the box is "System default"
 * alone, switched off, saying so.
 */
function audioDevice(host: PreferencesHost): HTMLElement {
  const outputs = host.outputs;
  const choose = canChooseOutput();
  const wrap = document.createElement('div');
  const row = combo(tr('audioDevice'), [], DEFAULT_OUTPUT, choose ? () => void chosen() : undefined);
  row.classList.add('prefs-wide');
  const select = row.querySelector('select')!;
  const hint = document.createElement('p');
  hint.className = 'dlg-text prefs-off prefs-hint';
  hint.id = id('hint');
  select.setAttribute('aria-describedby', hint.id);
  wrap.append(row, hint);
  if (!choose) wrap.className = 'prefs-disabled';
  let asking = false;

  const fill = () => {
    const current = host.outputDevice();
    const list = outputs.list();
    // The output kept, by its kept name, while the browser does not name the outputs
    if (current && !list.some((d) => d.id === current.id)) list.push(current);
    select.replaceChildren(new Option(tr('audioSystemDefault'), DEFAULT_OUTPUT), ...list.map((d) => new Option(d.name, d.id)));
    select.value = current?.id ?? DEFAULT_OUTPUT;
    hint.textContent = !choose
      ? n('prefsOutputNone')
      : outputs.list().length
        ? ''
        : outputs.permission === 'denied'
          ? n('prefsOutputDenied')
          : outputs.willAsk()
            ? n('prefsOutputAsk')
            : '';
  };

  async function chosen(): Promise<void> {
    const value = select.value;
    const device = value === DEFAULT_OUTPUT ? null : (outputs.list().find((d) => d.id === value) ?? host.outputDevice());
    if (!(await host.selectOutputDevice(device))) {
      await ask(tr('driverNotOpened'), '', [{ label: tr('ok'), value: 'ok', primary: true }]);
      select.focus();
    }
    fill();
  }

  if (choose) {
    // Opening the box while the outputs have no names: the browser's question first, and the box after it
    const opening = (event: Event) => {
      if (asking) {
        event.preventDefault();
        return;
      }
      if (!outputs.willAsk()) return;
      event.preventDefault();
      asking = true;
      select.setAttribute('aria-busy', 'true');
      void outputs.request().then(() => {
        asking = false;
        select.removeAttribute('aria-busy');
        fill();
        if (!select.isConnected) return;
        select.focus();
        // The browser opens it only within a few seconds of the click (its user activation)
        if (outputs.list().length) {
          try {
            select.showPicker();
          } catch {
            // opened by the next click
          }
        }
      });
    };
    select.addEventListener('pointerdown', (event) => event.button === 0 && opening(event));
    select.addEventListener('mousedown', (event) => event.button === 0 && opening(event));
    select.addEventListener('keydown', (event) => {
      if (event.key === ' ' || event.key === 'Enter' || event.key === 'F4' || (event.altKey && (event.key === 'ArrowDown' || event.key === 'ArrowUp'))) {
        opening(event);
      }
    });
    // A device plugged in or out, or the permission given, while the page is open
    const stop = outputs.onChange(() => (select.isConnected ? fill() : stop()));
    void outputs.watch().then(() => select.isConnected && fill());
  }
  fill();
  return wrap;
}

/**
 * Audio & MIDI > MidiDevicesSection (item L5r): "MIDI input" and "MIDI output", each "No device" and then the browser's
 * devices (midiDevices.ts), showing the device connected (the port's deviceID). A choice connects at once and goes in the
 * draft, which OK keeps and Cancel drops (the desktop's settings transaction: inputDeviceSelected sets the setting, and
 * MidiInputOutputController connects it). The browser asks before a site sees MIDI devices: the page asks when it opens,
 * as the prototype does (its item 2e4a). Until the devices are there (not asked yet, refused, or no Web MIDI), the boxes
 * have "No device" only, switched off, and a line says why.
 */
function midiDevices(draft: Draft, host: PreferencesHost): HTMLElement {
  const midi = host.midi;
  const sec = section(tr('midi'));
  const rows = document.createElement('div');
  const inputRow = combo(tr('midiInput'), [], NONE_DEVICE, (value) => {
    draft.app.midiInputDevice = value;
    host.selectMidiDevice('input', value);
  });
  const outputRow = combo(tr('midiOutput'), [], NONE_DEVICE, (value) => {
    draft.app.midiOutputDevice = value;
    host.selectMidiDevice('output', value);
  });
  for (const row of [inputRow, outputRow]) row.classList.add('prefs-wide');
  const hint = document.createElement('p');
  hint.className = 'dlg-text prefs-off prefs-hint';
  hint.id = id('hint');
  rows.append(inputRow, outputRow);
  sec.append(rows, hint);

  const fill = () => {
    const granted = midi.state === 'granted';
    rows.className = granted ? '' : 'prefs-disabled';
    const lists: [HTMLLabelElement, { id: string; name: string }[], string][] = [
      [inputRow, midi.inputList(), midi.inputDevice()],
      [outputRow, midi.outputList(), midi.outputDevice()],
    ];
    for (const [row, list, current] of lists) {
      const select = row.querySelector('select')!;
      select.replaceChildren(new Option(tr('noDevice'), NONE_DEVICE), ...list.map((d) => new Option(d.name, d.id)));
      select.value = list.some((d) => d.id === current) ? current : NONE_DEVICE;
      select.disabled = !granted;
      select.setAttribute('aria-describedby', hint.id);
    }
    hint.textContent = n(
      midi.state === 'granted' ? 'prefsMidiLead' : midi.state === 'denied' ? 'prefsMidiDenied' : midi.state === 'unsupported' ? 'prefsMidiNone' : midi.state === 'error' ? 'prefsMidiError' : 'prefsMidiAsk',
    );
  };
  // A device plugged in or out, a port connected, or the browser's answer, while the page is open
  const stop = midi.onChange(() => (sec.isConnected ? fill() : stop()));
  void midi.request().then(() => sec.isConnected && fill());
  fill();
  return sec;
}

/** Preferences > Audio & MIDI (AudioMidiPreferencesPage.qml), its sections in MuseScore's order. "Audio driver" is not
 *  drawn, as the desktop hides it when there is one driver (AudioApiSection.qml); "Sample rate" only shows on Linux,
 *  "Produce MIDI 2.0 output" only for a port that has it, and "Online sounds" only on Windows and macOS, for the Muse
 *  Sounds the web does not have. The output, the MIDI devices, the low-pass filter and the mixer's option work; the
 *  buffer size is the browser's, drawn switched off. */
const audioMidiPage: Page = {
  build(panel, draft, host) {
    lead(panel, n('prefsAudioLead', tr('playbackQuality')));

    // AudioApiSection, CommonAudioApiConfiguration: the output device (item L3k), and the buffer size, the browser's
    // (the prototype's driver shows it the same way)
    const audio = section(tr('audio'));
    const block = host.bufferSize();
    const buffer = document.createElement('div');
    buffer.className = 'prefs-disabled';
    buffer.append(combo(tr('bufferSize'), [{ value: '', text: block ? String(block) : n('prefsBufferBrowser') }], ''), offNote(n('prefsBufferNote')));
    audio.append(audioDevice(host), buffer);

    const midi = midiDevices(draft, host);

    // PlaybackQualitySection: the low-pass filter, which the engine gets when OK keeps it (main.ts: sendLowPass)
    const quality = section(tr('playbackQuality'));
    quality.append(checkbox(tr('warmerSound'), draft.app.useSoundFontLowPassFilter, (on) => (draft.app.useSoundFontLowPassFilter = on)));

    // MixerSection: on by default; it mutes or unmutes an instrument's tracks when the Layout panel hides or shows it
    // (PlaybackController::onPartChanged, item L5l), read when that happens
    const mixer = section(tr('mixer'));
    mixer.append(
      checkbox(tr('muteHidden'), draft.app.muteHiddenInstruments, (on) => (draft.app.muteHiddenInstruments = on), n('prefsMuteHidden')),
    );

    panel.append(audio, midi, quality, mixer);
  },
};

/** Preferences > Import (ImportPreferencesPage.qml), its sections in MuseScore's order. */
const importPage: Page = {
  build(panel, { import: draft }) {
    const lead = document.createElement('p');
    lead.className = 'dlg-text prefs-lead';
    lead.textContent = n('prefsImportLead');
    panel.append(lead);

    // ImportStyleSection: "Built-in style", or "Use style file" with the file. Choosing "Use style file" without a
    // file keeps the built-in style, as in MuseScore (the setting is the file's path, empty for none).
    const style = section(tr('styleSection'));
    const group = id('style');
    const radio = (text: string, checked: boolean) => {
      const label = document.createElement('label');
      label.className = 'dlg-check';
      const input = document.createElement('input');
      input.type = 'radio';
      input.name = group;
      input.checked = checked;
      const span = document.createElement('span');
      span.textContent = text;
      label.append(input, span);
      return { label, input };
    };
    const builtIn = radio(tr('builtInStyle'), !draft.style);
    const useFile = radio(tr('useStyleFile'), !!draft.style);
    const fileRow = document.createElement('div');
    fileRow.className = 'prefs-file';
    const path = document.createElement('input');
    path.type = 'text';
    path.readOnly = true;
    path.value = draft.style?.name ?? '';
    path.placeholder = n('prefsNoFile');
    path.setAttribute('aria-label', tr('useStyleFile'));
    const choose = button(n('prefsChoose'), 'btn');
    choose.title = tr('chooseStyle');
    const picker = document.createElement('input');
    picker.type = 'file';
    setAccept(picker, ['mss']);
    picker.hidden = true;
    picker.setAttribute('aria-label', `${tr('chooseStyle')} (${tr('styleFilter')} (*.mss))`);
    const filePart = (on: boolean) => {
      path.disabled = !on;
      choose.disabled = !on;
    };
    filePart(!!draft.style);
    builtIn.input.addEventListener('change', () => {
      draft.style = null;
      path.value = '';
      filePart(false);
    });
    useFile.input.addEventListener('change', () => filePart(true));
    choose.addEventListener('click', () => picker.click());
    picker.addEventListener('change', () => {
      const file = picker.files?.[0];
      picker.value = '';
      if (!file) return;
      void file.text().then((text) => {
        draft.style = { name: file.name, text };
        path.value = file.name;
      });
    });
    fileRow.append(path, choose, picker);
    style.append(builtIn.label, useFile.label, fileRow);

    // CharsetsSection: only Overture reads it (items L4b4, L4m). Every codec of Qt, by its names, sorted as MuseScore
    // sorts them (OVERTURE_CHARSETS); the engine decodes each.
    const charsets = section(tr('charsets'));
    charsets.append(
      combo(
        tr('overtureCharset'),
        OVERTURE_CHARSETS.map((name) => ({ value: name, text: name })),
        draft.overtureCharset,
        (value) => (draft.overtureCharset = value),
      ),
    );

    const musicXml = section(tr('musicXml'));
    musicXml.append(
      checkbox(tr('importLayout'), draft.musicXmlLayout, (on) => (draft.musicXmlLayout = on)),
      checkbox(tr('importBreaks'), draft.musicXmlBreaks, (on) => (draft.musicXmlBreaks = on)),
      checkbox(tr('defaultFont'), draft.musicXmlDefaultFont, (on) => (draft.musicXmlDefaultFont = on)),
      checkbox(tr('inferText'), draft.musicXmlInferText, (on) => (draft.musicXmlInferText = on)),
    );

    const midi = section(tr('midi'));
    midi.append(
      combo(
        tr('shortestNote'),
        SHORTEST_NOTES.map((note, index) => ({ value: String(note.value), text: pick(note, (l) => l.prefs.shortest[index]) })),
        String(draft.midiShortestNote),
        (value) => (draft.midiShortestNote = Number(value)),
      ),
      checkbox(tr('roundTempo'), draft.midiRoundTempo, (on) => (draft.midiRoundTempo = on)),
    );

    const mei = section(tr('mei'));
    mei.append(checkbox(tr('meiLayout'), draft.meiLayout, (on) => (draft.meiLayout = on)));

    // MnxSection (item L4c): on by default, with MuseScore's tooltip written out.
    const mnx = section(tr('mnx'));
    mnx.append(checkbox(tr('mnxExact'), draft.mnxExactValidation, (on) => (draft.mnxExactValidation = on), tr('mnxExactTip')));

    panel.append(style, charsets, musicXml, midi, mei, mnx);
  },
};

/** Preferences > Braille (BraillePreferencesPage.qml, item L3f3): BrailleSection's "Show braille panel" (the setting
 *  View > Braille also turns on and off), and BrailleAdvancedSection's table for lyrics and interval direction, which
 *  the desktop switches off while the panel is not shown (enabled: braillePanelEnabled). The tables' names are
 *  BrailleConfiguration's, in English there too. */
const braillePage: Page = {
  build(panel, draft) {
    lead(panel, n('prefsBrailleLead'));
    const enable = section(tr('brailleEnable'));
    const advanced = section(tr('brailleAdvanced'));
    const table = combo(
      tr('brailleTable'),
      BRAILLE_TABLES.map((name) => ({ value: name, text: name })),
      draft.app.brailleTable,
      (value) => (draft.app.brailleTable = value),
    );
    // (the names are long: the box takes more room, as the Audio device's)
    table.classList.add('prefs-wide');
    const directions = [
      { value: '0', text: tr('brailleAuto') },
      { value: '1', text: tr('brailleUp') },
      { value: '2', text: tr('brailleDown') },
    ];
    const direction = combo(tr('brailleDirection'), directions, String(draft.app.brailleIntervalDirection), (value) => {
      draft.app.brailleIntervalDirection = Number(value) as 0 | 1 | 2;
    });
    const off = offNote(n('prefsBrailleOff'));
    const enabled = (on: boolean) => {
      for (const select of advanced.querySelectorAll('select')) select.disabled = !on;
      advanced.classList.toggle('prefs-disabled', !on);
      off.hidden = on;
    };
    enable.append(
      checkbox(tr('showBraillePanel'), draft.braillePanel, (on) => {
        draft.braillePanel = on;
        enabled(on);
      }),
    );
    advanced.append(table, direction, off);
    enabled(draft.braillePanel);
    panel.append(enable, advanced);
  },
};

/** Preferences > Note input (NoteInputPreferencesPage.qml, item L9r7), its sections in MuseScore's order. The default input
 *  mode (N and the toolbar's pencil start it), "Hear playback when adding, editing, and selecting notes", (item L9r8)
 *  "Play when setting pitch (input by duration mode only)" and (item L9r13) the rest the engine uses (appPrefs.ts)
 *  and (item L9r14) the input by duration's cursor work; item L5r2: MIDI devices and the two of MIDI under Note preview
 *  (midiInput.ts). */
const noteInputPage: Page = {
  build(panel, draft) {
    lead(panel, n('prefsNoteInputLead'));

    const input = section(tr('noteInputSection'));
    input.append(
      combo(
        tr('defaultInputMode'),
        [
          { value: 'by-note-name', text: action('note-input-by-note-name').title },
          { value: 'by-duration', text: action('note-input-by-duration').title },
        ],
        draft.app.defaultNoteInputMethod,
        (value) => (draft.app.defaultNoteInputMethod = value as AppPrefs['defaultNoteInputMethod']),
      ),
      combo(
        tr('applyAccidentals'),
        [{ value: '0', text: tr('toNextNote') }, { value: '1', text: tr('toPreviousNote') }],
        draft.app.applyToNextNote ? '0' : '1',
        (value) => (draft.app.applyToNextNote = value === '0'),
      ),
      // (item L9r14: "Above staff" draws the ruler, NotationRuler, and "On staff" the note input cursor)
      combo(
        tr('durationCursor'),
        [{ value: '0', text: tr('aboveStaff') }, { value: '1', text: tr('onStaff') }],
        draft.app.useNoteInputCursorInInputByDuration ? '1' : '0',
        (value) => (draft.app.useNoteInputCursorInInputByDuration = value === '1'),
      ),
    );

    // MidiInputSection (item L5r2): the toggle, then what it switches on (enabled: root.midiInputEnabled), the real-time
    // modes in a block closed at first (ExpandableBlank, isExpanded: false)
    const midi = section(tr('midiDevices'));
    const delay = numberField(tr('delayBetweenNotes'), draft.app.realtimeDelay, { min: 0, max: 10000, step: 50, unit: tr('ms') }, (value) => {
      draft.app.realtimeDelay = value;
    });
    const realtime = document.createElement('details');
    realtime.className = 'prefs-expand';
    const realtimeTitle = document.createElement('summary');
    realtimeTitle.textContent = tr('realtimeModes');
    // (a block switched off does not open, as the desktop's)
    realtimeTitle.addEventListener('click', (event) => {
      if (!draft.app.midiInputEnabled) event.preventDefault();
    });
    realtime.append(
      realtimeTitle,
      checkbox(tr('advanceOnRelease'), draft.app.advanceOnRelease, (on) => (draft.app.advanceOnRelease = on)),
      delay.el,
    );
    const underMidi = [checkbox(tr('startOnKey'), draft.app.startNoteInputOnMidiKey, (on) => (draft.app.startNoteInputOnMidiKey = on)), realtime];
    midi.append(
      checkbox(tr('enableMidiInput'), draft.app.midiInputEnabled, (on) => {
        draft.app.midiInputEnabled = on;
        midiChanged();
      }),
      ...underMidi,
    );

    // NotePreviewSection (items L9r8 and L9r13): the options under "Hear playback" are enabled while it is on, as the
    // desktop's (enabled: root.playNotesWhenEditing); the MIDI input's wait for it (item L5r2)
    const preview = section(tr('notePreview'));
    const duration = numberField(tr('playbackDuration'), draft.app.notePlayDuration, { min: 0, max: 10000, step: 50, unit: tr('ms') }, (value) => {
      draft.app.notePlayDuration = value;
    });
    const underHear = [
      duration.el,
      checkbox(tr('playChordEditing'), draft.app.playChordWhenEditing, (on) => (draft.app.playChordWhenEditing = on)),
      checkbox(tr('playChordSymbols'), draft.app.playChordSymbolWhenEditing, (on) => (draft.app.playChordSymbolWhenEditing = on)),
      checkbox(tr('playWhenPitch'), draft.preview, (on) => (draft.preview = on)),
      checkbox(tr('playWithDynamics'), draft.app.playPreviewWithScoreDynamics, (on) => (draft.app.playPreviewWithScoreDynamics = on)),
    ];
    // (item L5r2: "Play MIDI input" enabled with MIDI input and "Hear playback" on, and shown unchecked while off;
    // "…velocity and duration…" enabled with "Hear playback" and "Play MIDI input" both on: NoteInputPreferencesPage)
    const playMidi = checkbox(tr('playMidiInput'), draft.app.playNotesOnMidiInput, (on) => {
      draft.app.playNotesOnMidiInput = on;
      midiChanged();
    });
    const playVelocity = checkbox(tr('playMidiVelocity'), draft.app.useMidiVelocityAndDuration, (on) => (draft.app.useMidiVelocityAndDuration = on));
    const setEnabled = (control: HTMLElement, on: boolean) => {
      for (const input of control.querySelectorAll<HTMLInputElement | HTMLSelectElement>('input, select')) input.disabled = !on;
      control.classList.toggle('prefs-disabled', !on);
    };
    const setShown = (control: HTMLElement, checked: boolean) => (control.querySelector('input')!.checked = checked);
    function midiChanged(): void {
      for (const control of [...underMidi, delay.el]) setEnabled(control, draft.app.midiInputEnabled);
      if (draft.app.midiInputEnabled) realtimeTitle.removeAttribute('aria-disabled');
      else realtimeTitle.setAttribute('aria-disabled', 'true');
      const playMidiOn = draft.app.midiInputEnabled && draft.hear;
      setEnabled(playMidi, playMidiOn);
      setShown(playMidi, playMidiOn && draft.app.playNotesOnMidiInput);
      setEnabled(playVelocity, draft.hear && playMidiOn && draft.app.playNotesOnMidiInput);
      setShown(playVelocity, playMidiOn && draft.app.useMidiVelocityAndDuration);
    }
    const hearChanged = (on: boolean) => {
      for (const control of underHear) setEnabled(control, on);
      midiChanged();
    };
    preview.append(
      checkbox(tr('hearPlayback'), draft.hear, (on) => {
        draft.hear = on;
        hearChanged(on);
      }),
      ...underHear,
      playMidi,
      playVelocity,
    );

    // VoiceAssignmentSection: what a dynamic or a hairpin added applies to (setInitialTrackAndVoiceAssignment)
    const voices = section(tr('voiceAssignment'));
    const dynamics = document.createElement('p');
    dynamics.className = 'dlg-text';
    dynamics.textContent = tr('dynamicsAffect');
    voices.append(
      dynamics,
      radios([{ value: 1, text: tr('allVoices') }, { value: 0, text: tr('onlyVoice') }], draft.app.dynamicsApplyToAllVoices ? 1 : 0, (value) => {
        draft.app.dynamicsApplyToAllVoices = value === 1;
      }),
    );

    // FretboardDiagramsSection: checked is !autoUpdateFretboardDiagrams
    const fretboard = section(tr('fretboardDiagrams'));
    fretboard.append(checkbox(tr('neverAutofill'), !draft.app.autoUpdateFretboardDiagrams, (on) => (draft.app.autoUpdateFretboardDiagrams = !on)));

    const colors = section(tr('noteColors'));
    colors.append(
      checkbox(tr('colorOutside'), draft.app.colorNotesOutsideRange, (on) => (draft.app.colorNotesOutsideRange = on)),
      checkbox(tr('colorBends'), draft.app.warnGuitarBends, (on) => (draft.app.warnGuitarBends = on)),
    );

    hearChanged(draft.hear);
    panel.append(input, midi, preview, voices, fretboard, colors);
  },
};

/** Preferences > Percussion (PercussionPreferencesPage.qml, PercussionPreferencesModel, item L9r22): "Triggering the
 *  percussion panel", switched off while the legacy panel is used (enabled: useNewPercussionPanel), with "Close the panel
 *  automatically" off and unchecked under "Never" (enabled and checked: !neverAutoShow); then "Legacy panel". The pad
 *  swap options are commented out in MuseScore too. Item L9r23: "Use legacy percussion panel" (ui/useNewPercussionPanel
 *  off) uses Drumset tools (drumsetPanel.ts) instead of the Percussion panel. */
const percussionPage: Page = {
  build(panel, draft) {
    lead(panel, n('prefsPercussionLead'));
    const trigger = section(tr('percTriggering'));
    const open = document.createElement('p');
    open.className = 'dlg-text';
    open.textContent = tr('percOpenAuto');
    const modes = radios(
      [
        { value: 0, text: tr('percWhenSelected') },
        { value: 1, text: tr('percWhenInput') },
        { value: 2, text: tr('percNever') },
      ],
      draft.app.percussionPanelAutoShowMode,
      (value) => {
        draft.app.percussionPanelAutoShowMode = value as AppPrefs['percussionPanelAutoShowMode'];
        closeEnabled();
      },
    );
    modes.setAttribute('aria-label', tr('percOpenAuto'));
    const close = checkbox(tr('percCloseAuto'), draft.app.autoClosePercussionPanel, (on) => (draft.app.autoClosePercussionPanel = on));
    const closeInput = close.querySelector('input')!;
    function closeEnabled(): void {
      const never = draft.app.percussionPanelAutoShowMode === 2;
      closeInput.disabled = never;
      closeInput.checked = !never && draft.app.autoClosePercussionPanel;
      close.classList.toggle('prefs-disabled', never);
    }
    trigger.append(open, modes, close);
    closeEnabled();

    // (the section above is off while the legacy panel is used: autoShowSection's enabled)
    function triggerEnabled(): void {
      const legacyOn = !draft.app.useNewPercussionPanel;
      trigger.classList.toggle('prefs-disabled', legacyOn);
      for (const control of trigger.querySelectorAll('input')) control.disabled = legacyOn || (control === closeInput && draft.app.percussionPanelAutoShowMode === 2);
    }
    const legacy = section(tr('legacyPanel'));
    legacy.append(
      checkbox(tr('useLegacyPanel'), !draft.app.useNewPercussionPanel, (on) => {
        draft.app.useNewPercussionPanel = !on;
        triggerEnabled();
      }),
    );
    triggerEnabled();
    panel.append(trigger, legacy);
  },
};

/** Preferences > MIDI mappings (MidiDeviceMappingPreferencesPage.qml, item L5r3): midiMappingPage.ts; "MIDI remote
 *  control" is a setting (io/midi/useRemoteControl), the list the dialog's copy until OK. */
const midiMappingPage: Page = {
  build(panel, draft, host) {
    const midi = host.midi;
    buildMidiMappingPage(panel, {
      get mappings() {
        return draft.mappings;
      },
      set mappings(list) {
        draft.mappings = list;
      },
      useRemoteControl: draft.app.midiUseRemoteControl,
      setUseRemoteControl(on) {
        draft.app.midiUseRemoteControl = on;
        this.useRemoteControl = on;
      },
      remote: host.midiRemote,
      midi,
      lead: n('prefsMidiMappingLead', mappingWord('assign'), tr('enableMidiInput')),
      midiNote: () =>
        midi.state === 'denied' ? n('prefsMidiDenied') : midi.state === 'unsupported' ? n('prefsMidiNone') : midi.state === 'error' ? n('prefsMidiError') : '',
      noDevice: tr('noDevice'),
      mmc: {
        lead: n('prefsMmcLead', tr('enableMidiInput')),
        on: n('prefsMmcOn', tr('enableMidiInput')),
        denied: n('prefsMmcDenied'),
        allow: n('prefsMmcAllow'),
      },
    });
  },
};

/** Item L10r: the pages of preferencesPages.ts, downloaded when first shown */
const lazyPage = (name: 'shortcuts' | 'folders' | 'advanced' | 'cloud'): Page => ({
  build(panel, draft, host) {
    void import('./preferencesPages').then(({ buildPage }) => buildPage(name, panel, draft, host));
  },
});

/** The pages that exist here, by PreferencesModel's id. The others wait for their functions: docs/LEVE-REGISTRO.md,
 *  item L3g, says which. */
const PAGES: Record<string, Page> = {
  general: generalPage,
  canvas: canvasPage,
  'note-input': noteInputPage,
  score: scorePage,
  'audio-midi': audioMidiPage,
  'midi-device-mapping': midiMappingPage,
  video: videoPage,
  percussion: percussionPage,
  import: importPage,
  braille: braillePage,
  appearance: {
    // (item L10r2: its own file, downloaded when the page is first shown)
    build(panel, draft) {
      void import('./appearancePage').then(({ buildAppearance }) => buildAppearance(panel, draft));
    },
  },
  shortcuts: lazyPage('shortcuts'),
  'general-folders': lazyPage('folders'),
  advanced: lazyPage('advanced'),
  // (item L10r3)
  cloud: lazyPage('cloud'),
};

/** Opens Edit > Preferences. The keyboard goes back to `opener` when it closes; `host` applies what changed. `open`: the
 *  page to show, and, for Shortcuts, what to search (the desktop's "muse://preferences?currentPageId=…&params=…"). */
export function showPreferences(opener: HTMLElement | null, host: PreferencesHost, open?: { page: string; search?: string; closed?: () => void }): void {
  if (document.getElementById('prefs-dlg')) return;
  const dialog = makeDialog('prefs-dlg', tr('title'));
  let draft: Draft = { import: loadImportPrefs(), app: loadAppPrefs(), braillePanel: host.braillePanel(),
    hear: host.hearWhenEditing(),
    preview: host.previewByDuration(),
  };
  if (open && PAGES[open.page]) {
    lastPage = open.page;
    draft.shortcutSearch = open.search;
  }
  if (!PAGES[lastPage]) lastPage = 'general';

  const layout = document.createElement('div');
  layout.className = 'prefs';
  const nav = document.createElement('div');
  nav.className = 'prefs-nav';
  nav.setAttribute('role', 'tablist');
  nav.setAttribute('aria-label', tr('title'));
  nav.setAttribute('aria-orientation', 'vertical');
  const side = document.createElement('div');
  side.className = 'prefs-main';
  const note = document.createElement('p');
  note.className = 'dlg-text prefs-note';
  note.setAttribute('role', 'status');
  const panel = document.createElement('div');
  panel.className = 'prefs-page';
  panel.setAttribute('role', 'tabpanel');
  panel.tabIndex = -1;
  side.append(note, panel);
  layout.append(nav, side);
  dialog.body.append(layout);
  dialog.body.classList.add('prefs-body');

  const tabs = PREFERENCE_PAGES.map((page) => {
    const tab = button(pick(page, (l) => l.prefs.pages[page.id]), 'prefs-tab');
    tab.id = `prefs-tab-${page.id}`;
    tab.setAttribute('role', 'tab');
    const exists = !!PAGES[page.id];
    if (!exists) {
      tab.setAttribute('aria-disabled', 'true');
      tab.title = t('notYet');
    }
    tab.addEventListener('click', () => {
      if (!exists) {
        note.textContent = t('notYetOf', pick(page, (l) => l.prefs.pages[page.id]));
        return;
      }
      note.textContent = '';
      show(page.id);
    });
    nav.append(tab);
    return { tab, page };
  });
  // Up and down (and on a phone, where the list is a row, left and right) move along the list; Home and End.
  nav.addEventListener('keydown', (event) => {
    const list = tabs.map(({ tab }) => tab);
    const i = list.indexOf(document.activeElement as HTMLButtonElement);
    if (i < 0) return;
    let j: number;
    if (event.key === 'ArrowDown' || event.key === 'ArrowRight') j = (i + 1) % list.length;
    else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') j = (i - 1 + list.length) % list.length;
    else if (event.key === 'Home') j = 0;
    else if (event.key === 'End') j = list.length - 1;
    else return;
    event.preventDefault();
    list[j].focus();
  });

  function show(pageId: string): void {
    lastPage = pageId;
    for (const { tab, page } of tabs) {
      const selected = page.id === pageId;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
      if (selected) panel.setAttribute('aria-labelledby', tab.id);
    }
    panel.replaceChildren();
    panel.dataset.page = pageId;
    PAGES[pageId].build(panel, draft, host);
    tabs.find(({ page }) => page.id === pageId)?.tab.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  // PreferencesButtonsPanel: "Reset preferences" at the left, then Cancel and OK
  const reset = button(tr('reset'), 'btn dlg-left');
  reset.addEventListener('click', () => {
    void ask(tr('resetAsk'), tr('resetText'), [
      { label: t('cancel'), value: 'cancel', primary: true },
      { label: tr('resetButton'), value: 'reset' },
    ]).then((answer) => {
      if (answer !== 'reset') return;
      // Settings::reset: every setting back to its default, and the app told at once
      for (const store of SETTINGS_STORES) {
        try {
          localStorage.removeItem(store);
        } catch {
          // no storage here: nothing was kept
        }
      }
      draft = { import: { ...IMPORT_DEFAULTS }, app: { ...APP_DEFAULTS }, braillePanel: false, hear: true, preview: true };
      applyAppearance(loadAppearance());
      host.reset();
      show(lastPage);
    });
  });
  const ok = button(tr('ok'), 'btn primary');
  let kept = false;
  ok.addEventListener('click', () => {
    // (item L5r3: the MIDI mappings, when the page was shown, as the desktop's pages apply)
    // (item L10r: the shortcuts, when the page was shown, as ShortcutsModel::apply)
    if (!saveImportPrefs(draft.import) || !saveAppPrefs(draft.app) || (draft.mappings && !host.midiRemote.set(draft.mappings)) || (draft.shortcuts && !replaceUserShortcuts(draft.shortcuts)) || (draft.appearance && !saveAppearance(draft.appearance))) {
      note.textContent = n('prefsNotKept');
      return;
    }
    kept = true;
    host.applied(draft.app, draft.braillePanel, draft.hear, draft.preview);
    if (draft.shortcuts) host.shortcutsApplied();
    // (item L10r: the folder and the advanced settings, in the page's own file, downloaded only when they changed)
    if (draft.pluginsFolder !== undefined || draft.paletteScale !== undefined) {
      const changed = { pluginsFolder: draft.pluginsFolder, paletteScale: draft.paletteScale };
      void import('./preferencesPages').then(({ keepPages }) => keepPages(changed));
    }
    dialog.el.close();
  });
  dialog.foot.append(reset, dialog.cancel, ok);

  dialog.el.addEventListener('close', () => {
    // Cancel, Esc or the cross: what was tried at once goes back (PreferencesModel's rollbackSettings)
    if (!kept) {
      host.cancelled();
      if (draft.appearance) applyAppearance(loadAppearance());
    }
    dialog.el.remove();
    // (this event comes a moment after the window closed: whoever is on the score already stays there, and the keys too)
    if (!document.activeElement?.closest('#score')) opener?.focus();
    open?.closed?.();
  });
  document.body.append(dialog.el);
  show(lastPage);
  dialog.el.showModal();
  tabs.find(({ page }) => page.id === lastPage)?.tab.focus();
}
