// Item L26b: the texts of the voice band, in the two languages it hears. In the app's other languages the band is in English.
import { lang } from '../i18n';

export interface VoiceTexts {
  name: string;
  introTitle: string;
  /** In braces: {size}, in MB. */
  introText: string;
  start: string;
  startSmall: string;
  startFull: string;
  smallNote: string;
  loading: string;
  /** In braces: {done} and {size}, in MB. */
  loaded: string;
  opening: string;
  micOn: string;
  micOff: string;
  off: string;
  offHint: string;
  listening: string;
  listeningHint: string;
  thinking: string;
  wrote: string;
  fixed: string;
  undone: string;
  went: string;
  up: string;
  down: string;
  /** The octave the notes go to: the group's name, its two buttons, and what is said of it. In braces: {low} and {high}, its C and its B. */
  octave: string;
  octaveUp: string;
  octaveDown: string;
  octaveNow: string;
  /** After a note of another octave. In braces, what to say: {say}. */
  octaveStay: string;
  nothing: string;
  /** What is around is nearly as loud as the voice. */
  noisy: string;
  /** One after each of the first phrases written. In braces, what to say in the language that is spoken: `say`. */
  tips: string[];
  say: { undo: string; fix: string; length: string; octave: string };
  /** What to say for each octave, from the one called one. */
  octaves: string[];
  notDone: string;
  silence: string;
  playing: string;
  denied: string;
  deniedHint: string;
  none: string;
  noneHint: string;
  busy: string;
  busyHint: string;
  unsupported: string;
  unsupportedHint: string;
  lost: string;
  failed: string;
  failedHint: string;
  offlineHint: string;
  again: string;
  language: string;
  /** English hears a little under what was agreed (tools/leve/voz/RESULTADO-GRAMATICA.md): the band says so. */
  englishName: string;
  trying: string;
  help: string;
  helpNotes: string;
  helpCommands: string;
  close: string;
  notes: string[];
  commands: string[];
  /** What the staff shows by itself before the first use. */
  demo: [word: string, step: number, duration: number, accidental: '' | '#' | 'b'][][];
}

const pt: VoiceTexts = {
  name: 'Ditar notas',
  introTitle: 'Diga as notas. O\u00a0Melodraft\u00a0escreve.',
  introText: 'Sua voz não sai deste aparelho. Para isso, o reconhecedor é baixado uma vez: {size} MB.',
  start: 'Baixar e começar',
  startSmall: 'Baixar o leve',
  startFull: 'Baixar o completo',
  smallNote: 'O leve tem {size} MB e erra mais.',
  loading: 'Baixando',
  loaded: '{done} de {size} MB',
  opening: 'Quase lá',
  micOn: 'Ligar o microfone',
  micOff: 'Desligar o microfone',
  off: 'Desligado',
  offHint: 'Ligue o microfone, ou segure-o para falar.',
  listening: 'Ouvindo',
  listeningHint: 'Diga as notas e faça uma pausa.',
  thinking: 'Escrevendo',
  wrote: 'Escrito: {notes}',
  fixed: 'Corrigido: {notes}',
  undone: 'Frase desfeita',
  went: 'No compasso {measure}',
  up: 'Uma oitava acima',
  down: 'Uma oitava abaixo',
  octave: 'Oitava',
  octaveUp: 'Oitava mais aguda',
  octaveDown: 'Oitava mais grave',
  octaveNow: 'As notas vão do {low} ao {high}.',
  octaveStay: 'Para seguir nessa oitava, diga “{say}”.',
  nothing: 'Não ouvi notas nessa frase.',
  noisy: 'Muito barulho. Segure o microfone para falar.',
  tips: ['Errou? Diga “{undo}”.', 'Outra oitava? Diga “{octave}”.', 'Para trocar a última nota, diga “{fix}”.', 'Outra duração? Diga “{length}”.'],
  say: { undo: 'apaga isso', fix: 'não, era fá', length: 'dó mínima', octave: 'oitava quatro' },
  octaves: ['um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete'].map((one) => `oitava ${one}`),
  notDone: 'Entendi, mas não deu para fazer isso aqui.',
  silence: 'Desligado depois de 20 segundos de silêncio.',
  playing: 'Volto a ouvir quando a partitura parar.',
  denied: 'Sem permissão',
  deniedHint: 'Libere o microfone no cadeado do endereço.',
  none: 'Nenhum microfone',
  noneHint: 'Conecte um microfone e tente de novo.',
  busy: 'Microfone ocupado',
  busyHint: 'Feche o outro programa e tente de novo.',
  unsupported: 'Sem suporte',
  unsupportedHint: 'Tente no Chrome, no Edge ou no Safari.',
  lost: 'O microfone foi desconectado.',
  failed: 'Não carregou',
  failedHint: 'O que já baixou fica guardado. Tente de novo para continuar.',
  offlineHint: 'Sem internet. O que já baixou fica guardado.',
  again: 'Tentar de novo',
  language: 'Idioma da fala',
  englishName: 'Inglês (em teste)',
  trying: 'O inglês está em teste: confira as notas.',
  help: 'O que posso dizer',
  helpNotes: 'Notas',
  helpCommands: 'Comandos',
  close: 'Fechar',
  notes: ['dó ré mi fá sol', 'sol lá si colcheias', 'si uma oitava acima', 'lá, si, dó quatro', 'dó mínima pontuada', 'pausa de semínima', 'acorde dó mi sol', 'tercina dó ré mi'],
  commands: ['oitava quatro', 'não, era fá sustenido', 'uma oitava acima', 'apaga isso', 'de novo', 'vai para o compasso oito', 'toca a partitura'],
  demo: [
    [['dó', 5, 4, ''], ['ré', 6, 4, ''], ['mi', 7, 4, ''], ['fá', 8, 4, ''], ['sol', 9, 2, '']],
    [['sol', 2, 8, ''], ['lá', 3, 8, ''], ['si♭', 4, 8, 'b'], ['dó', 5, 8, ''], ['fá♯', 8, 1, '#']],
  ],
};

const en: VoiceTexts = {
  name: 'Dictate notes',
  introTitle: 'Say the notes. Melodraft\u00a0writes\u00a0them.',
  introText: 'Your voice never leaves this device. For that, the recognizer is downloaded once: {size} MB.',
  start: 'Download and start',
  startSmall: 'Download the light one',
  startFull: 'Download the full one',
  smallNote: 'The light one is {size} MB and makes more mistakes.',
  loading: 'Downloading',
  loaded: '{done} of {size} MB',
  opening: 'Almost there',
  micOn: 'Turn the microphone on',
  micOff: 'Turn the microphone off',
  off: 'Off',
  offHint: 'Turn the microphone on, or hold it to speak.',
  listening: 'Listening',
  listeningHint: 'Say the notes, then pause.',
  thinking: 'Writing',
  wrote: 'Written: {notes}',
  fixed: 'Corrected: {notes}',
  undone: 'Phrase taken back',
  went: 'At measure {measure}',
  up: 'Up an octave',
  down: 'Down an octave',
  octave: 'Octave',
  octaveUp: 'Higher octave',
  octaveDown: 'Lower octave',
  octaveNow: 'The notes go from {low} to {high}.',
  octaveStay: 'To stay in that octave, say “{say}”.',
  nothing: 'I heard no notes in that.',
  noisy: 'It is loud here. Hold the microphone to speak.',
  tips: ['Wrong? Say “{undo}”.', 'Another octave? Say “{octave}”.', 'To change the last note, say “{fix}”.', 'Another length? Say “{length}”.'],
  say: { undo: 'undo that', fix: 'no, it was F', length: 'C half note', octave: 'octave five' },
  octaves: ['one', 'two', 'three', 'four', 'five', 'six', 'seven'].map((one) => `octave ${one}`),
  notDone: 'Understood, but it cannot be done here.',
  silence: 'Turned off after 20 seconds of silence.',
  playing: 'I listen again when the score stops.',
  denied: 'No permission',
  deniedHint: 'Allow it from the padlock by the address.',
  none: 'No microphone',
  noneHint: 'Connect a microphone and try again.',
  busy: 'Microphone in use',
  busyHint: 'Close the other program and try again.',
  unsupported: 'Not supported',
  unsupportedHint: 'Try Chrome, Edge or Safari.',
  lost: 'The microphone was disconnected.',
  failed: 'It did not load',
  failedHint: 'What was downloaded is kept. Try again to go on.',
  offlineHint: 'You are offline. What was downloaded is kept.',
  again: 'Try again',
  language: 'Spoken language',
  englishName: 'English (in testing)',
  trying: 'English is in testing: check the notes.',
  help: 'What can I say',
  helpNotes: 'Notes',
  helpCommands: 'Commands',
  close: 'Close',
  notes: ['C D E F G', 'G A B eighth notes', 'F sharp', 'B an octave up', 'A, B, C five', 'quarter rest', 'chord C E G', 'triplet C D E'],
  commands: ['octave five', 'no, it was F sharp', 'up an octave', 'undo that', 'again', 'go to measure eight', 'play the score'],
  demo: [
    [['C', 5, 4, ''], ['D', 6, 4, ''], ['E', 7, 4, ''], ['F', 8, 4, ''], ['G', 9, 2, '']],
    [['G', 2, 8, ''], ['A', 3, 8, ''], ['B♭', 4, 8, 'b'], ['C', 5, 8, ''], ['F♯', 8, 1, '#']],
  ],
};

/** The band's own texts, in the app's language. */
export const voiceTexts = (): VoiceTexts => (lang === 'pt' ? pt : en);
/** What can be said, in the language that is spoken. */
export const sayings = (spoken: 'pt' | 'en'): Pick<VoiceTexts, 'notes' | 'commands' | 'demo' | 'say' | 'octaves'> => (spoken === 'pt' ? pt : en);
export const filled = (text: string, values: Record<string, string | number>): string => text.replace(/\{(\w+)\}/g, (_, name: string) => String(values[name] ?? ''));
