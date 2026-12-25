// Item L26b: the texts of the voice band, in the two languages it hears. In the app's other languages the band is in English.
import { lang } from '../i18n';

export interface VoiceTexts {
  name: string;
  introTitle: string;
  introText: string;
  start: string;
  /** The recognizer has no room, or does not answer: the browser's own can be used instead. */
  fullTitle: string;
  awayTitle: string;
  reserveText: string;
  laterText: string;
  useBrowser: string;
  again: string;
  /** While the browser's own hears. */
  browserHint: string;
  micOn: string;
  micOff: string;
  off: string;
  offHint: string;
  listening: string;
  listeningHint: string;
  /** What was said is being understood; its notes are going in the score; it is done; it was done, and may not be what was meant; it was
   *  about music, and nothing came of it; it was understood, and cannot be done. */
  thinking: string;
  writing: string;
  done: string;
  doubt: string;
  /** In braces: {notes}. */
  doubtHint: string;
  /** After what was done and is no note. */
  isIt: string;
  unsure: string;
  unsureHint: string;
  cannot: string;
  undo: string;
  wrote: string;
  fixed: string;
  undone: string;
  dropped: string;
  droppedMany: string;
  flipped: string;
  voice: string;
  hands: Record<'low' | 'high', string>;
  up: string;
  down: string;
  /** The octave the notes go to: the group's name, its two buttons, and what is said of it. In braces: {low} and {high}, its C and its B. */
  octave: string;
  octaveUp: string;
  octaveDown: string;
  octaveNow: string;
  /** After a note of another octave. In braces, what to say: {say}. */
  octaveStay: string;
  /** How long the next notes are: what it is called, each one's name (4: a quarter), and with a dot. In braces: {length}. */
  length: string;
  lengths: Record<number, string>;
  dotted: string;
  lengthNow: string;
  nothing: string;
  /** What is around is nearly as loud as the voice. */
  noisy: string;
  /** One after each of the first phrases written. In braces, what to say in the language that is spoken: `say`. */
  tips: string[];
  say: { undo: string; fix: string; length: string; octave: string };
  /** What to say for each octave, from the one called one. */
  octaves: string[];
  notDone: string;
  noMeasure: string;
  /** The other hand of an instrument of one staff; an instrument that the score does not have; the one before the first or after the last. */
  noHand: string;
  noInstrument: string;
  noOther: string;
  noNames: string;
  /** What was done to the score itself, or cannot be. In braces: {what}. */
  measuresAdded: string;
  keyNow: string;
  keySigns: (fifths: number) => string;
  timeNow: string;
  tempoNow: string;
  faster: string;
  slower: string;
  dynamicNow: string;
  notYet: string;
  things: Record<string, string>;
  /** Where the notes go. In braces: {name} (the instrument, its hand and its voice) and {measure}. */
  place: string;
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
  language: string;
  englishName: string;
  help: string;
  /** That these are only examples. */
  helpFree: string;
  helpNotes: string;
  helpMarks: string;
  helpCommands: string;
  helpScore: string;
  helpPen: string;
  close: string;
  notes: string[];
  marks: string[];
  commands: string[];
  /** What is asked of the score itself. */
  score: string[];
  /** What the staff shows by itself before the first use. */
  demo: [word: string, step: number, duration: number, accidental: '' | '#' | 'b'][][];
}

const pt: VoiceTexts = {
  name: 'Ditar notas',
  introTitle: 'Fale. O\u00a0Melodraft\u00a0escreve.',
  introText: 'Fale do seu jeito, como falaria a alguém que escreve para você. Sua voz vai ao servidor do Melodraft só para virar texto. Ela não é guardada.',
  start: 'Ligar o microfone',
  fullTitle: 'Muita gente falando agora',
  awayTitle: 'O reconhecedor não respondeu',
  reserveText: 'O deste navegador pode ouvir no lugar. Nesse caso, sua voz vai para a empresa que faz o navegador, como Google ou Apple.',
  laterText: 'O que você já escreveu está na partitura. Tente de novo daqui a pouco.',
  useBrowser: 'Usar o do navegador',
  again: 'Tentar de novo',
  browserHint: 'Quem ouve agora é o navegador.',
  micOn: 'Ligar o microfone',
  micOff: 'Desligar o microfone',
  off: 'Desligado',
  offHint: 'Ligue o microfone, ou segure-o para falar.',
  listening: 'Ouvindo',
  listeningHint: 'Fale do seu jeito: “começa com um dó e sobe pro mi”.',
  thinking: 'Entendendo',
  writing: 'Escrevendo',
  done: 'Feito',
  doubt: 'Em dúvida',
  doubtHint: 'Escrevi {notes}. Era isso?',
  isIt: 'Era isso?',
  unsure: 'Não entendi',
  unsureHint: 'Nada foi escrito. Tente de outro jeito.',
  cannot: 'Não deu',
  undo: 'Desfazer',
  wrote: 'Escrito: {notes}',
  fixed: 'Corrigido: {notes}',
  undone: 'Frase desfeita',
  dropped: 'Última nota apagada',
  droppedMany: 'Últimas {many} notas apagadas',
  flipped: 'Haste invertida',
  voice: 'voz {voice}',
  hands: { low: 'Mão esquerda', high: 'Mão direita' },
  up: 'Uma oitava acima',
  down: 'Uma oitava abaixo',
  octave: 'Oitava',
  octaveUp: 'Oitava mais aguda',
  octaveDown: 'Oitava mais grave',
  octaveNow: 'As notas vão do {low} ao {high}.',
  octaveStay: 'Para seguir nessa oitava, diga “{say}”.',
  length: 'Figura das próximas notas',
  lengths: { 1: 'semibreve', 2: 'mínima', 4: 'semínima', 8: 'colcheia', 16: 'semicolcheia', 32: 'fusa', 64: 'semifusa' },
  dotted: '{length} pontuada',
  lengthNow: 'Próximas notas: {length}.',
  nothing: 'Não achei notas nessa frase.',
  noisy: 'Muito barulho. Segure o microfone para falar.',
  tips: ['Errou? Diga “{undo}”.', 'Outra oitava? Diga “{octave}”.', 'Para trocar a última nota, diga “{fix}”.', 'Outra figura? Diga “{length}”.'],
  say: { undo: 'apaga isso', fix: 'não, era fá', length: 'semicolcheia', octave: 'oitava quatro' },
  octaves: ['um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete'].map((one) => `oitava ${one}`),
  notDone: 'Entendi, mas não deu para fazer isso aqui.',
  noMeasure: 'A partitura não tem esse compasso.',
  noHand: 'Este instrumento tem uma pauta só.',
  noInstrument: 'Não achei esse instrumento na partitura.',
  noOther: 'Não há outro instrumento nessa direção.',
  noNames: 'Percussão não se escreve pelo nome das notas.',
  measuresAdded: 'Compassos no fim da partitura: mais {what}.',
  keyNow: 'Armadura: {what}.',
  keySigns: (fifths) => (fifths ? `${Math.abs(fifths)} ${fifths > 0 ? (fifths > 1 ? 'sustenidos' : 'sustenido') : fifths < -1 ? 'bemóis' : 'bemol'}` : 'sem sustenidos nem bemóis'),
  timeNow: 'Fórmula de compasso: {what}.',
  tempoNow: 'Andamento: {what}.',
  faster: 'um pouco mais rápido',
  slower: 'um pouco mais devagar',
  dynamicNow: 'Dinâmica: {what}.',
  notYet: 'Ainda não sei fazer isso por voz: {what}. Use o menu ou as paletas.',
  things: { key: 'armadura com mais de 7 acidentes', time: 'essa fórmula de compasso', tempo: 'andamento acima de 400', hairpin: 'crescendo e diminuendo', repeat: 'repetições', lyrics: 'letra', chords: 'cifras', title: 'título e autor', transpose: 'transpor', ornament: 'ornamentos', pedal: 'pedal', removeMeasure: 'apagar compassos', file: 'salvar, exportar e imprimir' },
  place: '{name}\u00a0· compasso {measure}',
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
  language: 'Idioma da fala',
  englishName: 'Inglês',
  help: 'O que posso dizer',
  helpFree: 'Fale do seu jeito. Estes são só exemplos.',
  helpNotes: 'Notas',
  helpMarks: 'Sinais e ligaduras',
  helpCommands: 'Pedidos',
  helpScore: 'A partitura',
  helpPen: 'Com o microfone ligado, clicar ou tocar na partitura leva a caneta para lá, sem escrever nota.',
  close: 'Fechar',
  notes: ['começa com um dó, aí sobe pro mi', 'uma escadinha de dó até sol em colcheia', 'um sol mais longo, de dois tempos', 'si uma oitava acima', 'uma pausa de um tempo', 'um acorde de lá menor', 'três notinhas em tercina: dó, ré, mi'],
  marks: ['dó, ré, mi em staccato', 'um sol com acento', 'dó, ré, mi, fá ligadas', 'dó mínima ligada com uma semínima', 'um fá bequadro'],
  commands: ['troca a última nota por um lá', 'não, era fá sustenido', 'apaga as duas últimas', 'apaga isso', 'repete essas quatro notas', 'daqui pra frente é tudo colcheia', 'oitava quatro', 'mão esquerda', 'vai para o violino', 'vai para o compasso cinco', 'toca a partitura'],
  score: ['põe mais quatro compassos', 'a armadura é de sol maior', 'compasso três por quatro', 'o andamento é allegro', 'andamento em noventa', 'toca isso mais devagar', 'começa em pianíssimo'],
  demo: [
    [['dó', 5, 4, ''], ['ré', 6, 4, ''], ['mi', 7, 4, ''], ['fá', 8, 4, ''], ['sol', 9, 2, '']],
    [['sol', 2, 8, ''], ['lá', 3, 8, ''], ['si♭', 4, 8, 'b'], ['dó', 5, 8, ''], ['fá♯', 8, 1, '#']],
  ],
};

const en: VoiceTexts = {
  name: 'Dictate notes',
  introTitle: 'Speak. Melodraft\u00a0writes.',
  introText: 'Speak your own way, as you would to someone writing it down for you. Your voice goes to the Melodraft server only to become text. It is not kept.',
  start: 'Turn on the microphone',
  fullTitle: 'Many people are speaking now',
  awayTitle: 'The recognizer did not answer',
  reserveText: 'This browser can listen instead. Then your voice goes to the company that makes the browser, such as Google or Apple.',
  laterText: 'What you wrote is in the score. Try again in a while.',
  useBrowser: 'Use the browser’s',
  again: 'Try again',
  browserHint: 'The browser is listening now.',
  micOn: 'Turn the microphone on',
  micOff: 'Turn the microphone off',
  off: 'Off',
  offHint: 'Turn the microphone on, or hold it to speak.',
  listening: 'Listening',
  listeningHint: 'Speak your own way: “start with a C, then up to E”.',
  thinking: 'Understanding',
  writing: 'Writing',
  done: 'Done',
  doubt: 'In doubt',
  doubtHint: 'I wrote {notes}. Is that right?',
  isIt: 'Is that right?',
  unsure: 'Not understood',
  unsureHint: 'Nothing was written. Try another way.',
  cannot: 'Not possible',
  undo: 'Undo',
  wrote: 'Written: {notes}',
  fixed: 'Corrected: {notes}',
  undone: 'Phrase taken back',
  dropped: 'Last note deleted',
  droppedMany: 'Last {many} notes deleted',
  flipped: 'Stem flipped',
  voice: 'voice {voice}',
  hands: { low: 'Left hand', high: 'Right hand' },
  up: 'Up an octave',
  down: 'Down an octave',
  octave: 'Octave',
  octaveUp: 'Higher octave',
  octaveDown: 'Lower octave',
  octaveNow: 'The notes go from {low} to {high}.',
  octaveStay: 'To stay in that octave, say “{say}”.',
  length: 'Length of the next notes',
  lengths: { 1: 'whole', 2: 'half', 4: 'quarter', 8: 'eighth', 16: 'sixteenth', 32: 'thirty-second', 64: 'sixty-fourth' },
  dotted: 'dotted {length}',
  lengthNow: 'Next notes: {length}.',
  nothing: 'I found no notes in that.',
  noisy: 'It is loud here. Hold the microphone to speak.',
  tips: ['Wrong? Say “{undo}”.', 'Another octave? Say “{octave}”.', 'To change the last note, say “{fix}”.', 'Another length? Say “{length}”.'],
  say: { undo: 'undo that', fix: 'no, it was F', length: 'sixteenth notes', octave: 'octave five' },
  octaves: ['one', 'two', 'three', 'four', 'five', 'six', 'seven'].map((one) => `octave ${one}`),
  notDone: 'Understood, but it cannot be done here.',
  noMeasure: 'The score has no such measure.',
  noHand: 'This instrument has only one staff.',
  noInstrument: 'I did not find that instrument in the score.',
  noOther: 'There is no other instrument that way.',
  noNames: 'Percussion is not written by the names of notes.',
  measuresAdded: 'Measures at the end of the score: {what} more.',
  keyNow: 'Key signature: {what}.',
  keySigns: (fifths) => (fifths ? `${Math.abs(fifths)} ${fifths > 0 ? 'sharp' : 'flat'}${Math.abs(fifths) > 1 ? 's' : ''}` : 'no sharps or flats'),
  timeNow: 'Time signature: {what}.',
  tempoNow: 'Tempo: {what}.',
  faster: 'a little faster',
  slower: 'a little slower',
  dynamicNow: 'Dynamic: {what}.',
  notYet: 'I can’t do that by voice yet: {what}. Use the menu or the palettes.',
  things: { key: 'a key signature with more than 7 accidentals', time: 'that time signature', tempo: 'a tempo over 400', hairpin: 'crescendo and diminuendo', repeat: 'repeats', lyrics: 'lyrics', chords: 'chord symbols', title: 'title and author', transpose: 'transposing', ornament: 'ornaments', pedal: 'pedal', removeMeasure: 'deleting measures', file: 'saving, exporting and printing' },
  place: '{name}\u00a0· measure {measure}',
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
  language: 'Spoken language',
  englishName: 'English',
  help: 'What can I say',
  helpFree: 'Speak your own way. These are only examples.',
  helpNotes: 'Notes',
  helpMarks: 'Marks and slurs',
  helpCommands: 'Requests',
  helpScore: 'The score',
  helpPen: 'With the microphone on, a click or a tap on the score takes the pen there and writes no note.',
  close: 'Close',
  notes: ['start with a C, then up to E', 'a little run from C up to G in eighth notes', 'a longer G, for two beats', 'B an octave up', 'a rest for one beat', 'an A minor chord', 'a triplet: C, D, E'],
  marks: ['C, D, E staccato', 'a G with an accent', 'C, D, E, F slurred', 'half note C tied to a quarter note', 'an F natural'],
  commands: ['change the last note to an A', 'no, it was F sharp', 'delete the last two notes', 'undo that', 'repeat those four notes', 'from now on it is all eighth notes', 'octave five', 'left hand', 'go to the violin', 'go to measure five', 'play the score'],
  score: ['add four more measures', 'the key is G major', 'three four time', 'the tempo is allegro', 'tempo at ninety', 'slow it down a bit', 'start pianissimo'],
  demo: [
    [['C', 5, 4, ''], ['D', 6, 4, ''], ['E', 7, 4, ''], ['F', 8, 4, ''], ['G', 9, 2, '']],
    [['G', 2, 8, ''], ['A', 3, 8, ''], ['B♭', 4, 8, 'b'], ['C', 5, 8, ''], ['F♯', 8, 1, '#']],
  ],
};

/** The band's own texts, in the app's language. */
export const voiceTexts = (): VoiceTexts => (lang === 'pt' ? pt : en);
/** What can be said, in the language that is spoken. */
export const sayings = (spoken: 'pt' | 'en'): Pick<VoiceTexts, 'notes' | 'marks' | 'commands' | 'score' | 'demo' | 'say' | 'octaves'> => (spoken === 'pt' ? pt : en);
export const filled = (text: string, values: Record<string, string | number>): string => text.replace(/\{(\w+)\}/g, (_, name: string) => String(values[name] ?? ''));
