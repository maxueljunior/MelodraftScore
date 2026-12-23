// Item L26b (writing notes by voice): how music is dictated, as a machine of states over words. The recognizer
// (whisper.ts) may only write what the machine accepts: an accidental only after a note, "tempos" only after "de dois".
// Each state says what may come next (a group of words, or a word) and the state after it; ENDS are where a phrase may end.
//
// Also imported by the Node tools in tools/leve/voz/: only erasable TypeScript here.

/** The languages one can dictate in. */
export type VoiceLang = 'pt' | 'en';

const GROUPS: Record<VoiceLang, Record<string, string>> = {
  pt: {
    N: 'dó ré mi fá sol lá si',
    A: 'sustenido bemol natural bequadro',
    P: 'pontuada pontuado',
    F: 'semibreve mínima semínima colcheia semicolcheia mínimas semínimas colcheias semicolcheias semibreves',
    FS: 'mínimas semínimas colcheias semicolcheias semibreves',
    COUNT: 'duas dois três quatro cinco seis sete oito',
    NUM: 'um dois três quatro cinco seis sete oito nove dez onze doze vinte',
    BEATS: 'um dois três quatro meio',
    LEAD: 'então agora depois aí e vem hum bota põe coloca escreve começa mais outra outro',
    ART: 'um uma o a',
    TEMPO: 'tempo tempos',
  },
  en: {
    N: 'c d e f g a b',
    A: 'sharp flat natural',
    P: 'dotted',
    F: 'whole half quarter eighth sixteenth quarters eighths sixteenths halves',
    FS: 'quarters eighths sixteenths halves',
    COUNT: 'two three four five six seven eight',
    NUM: 'one two three four five six seven eight nine ten eleven twelve twenty',
    BEATS: 'one two three four',
    LEAD: 'then now and next um put write add okay so',
    ART: 'a an the one',
    TEMPO: 'beat beats',
  },
};

const STATES: Record<VoiceLang, Record<string, string>> = {
  pt: {
    start:
      'LEAD:start com:start ART:art N:note F:figure pausa:rest silêncio:rest acorde:chord tercina:triplet COUNT:count em:em não:fix digo:fix era:fix na:actually quer:mean o:the apaga:erase desfaz:erase tira:erase repete:repeat de:again mais:more toca:play espera:wait continua:end sobe:octave desce:octave uma:octave2 vai:go volta:go',
    art: 'N:note F:figure pausa:rest acorde:chord tercina:triplet',
    note:
      'N:note A:sharp F:figure e:and de:of em:em ART:art pausa:rest COUNT:count acorde:chord depois:start agora:start aí:start aqui:end aí:end por:please tercina:triplet',
    sharp:
      'N:note F:figure e:and de:of em:em ART:art pausa:rest COUNT:count acorde:chord depois:start agora:start aí:start aqui:end aí:end por:please tercina:triplet',
    figure: 'P:dotted N:note de:em em:em e:and ART:art pausa:rest depois:start',
    dotted: 'N:note de:em em:em e:and ART:art pausa:rest depois:start',
    em: 'N:note',
    count: 'FS:figure',
    rest: 'de:of F:restfigure e:and N:note ART:art depois:start agora:start',
    restfigure: 'P:end2 e:and N:note depois:start ART:art',
    please: 'favor:end',
    end2: 'e:and N:note ART:art depois:start',
    chord: 'de:chord com:chord F:chord N:note',
    triplet: 'de:triplet em:em F:figure N:note',
    of: 'BEATS:beats F:figure um:beats',
    beats: 'TEMPO:time',
    time: 'e:andhalf N:note ART:art depois:start agora:start aí:start pausa:rest em:em',
    andhalf: 'meio:end2 N:note ART:art F:figure pausa:rest depois:start aí:start',
    and: 'N:note F:figure ART:art COUNT:count pausa:rest depois:start aí:start agora:start acorde:chord tercina:triplet vem:start',
    fix: 'não:fix era:fix é:fix digo:fix ART:fixart N:fixed quer:mean na:actually',
    fixart: 'N:fixed',
    fixed: 'A:end',
    mean: 'dizer:fix',
    actually: 'verdade:fix',
    the: 'N:thenote',
    thenote: 'é:is era:is',
    is: 'A:end',
    erase: 'isso:end essa:end esse:end tudo:end o:last a:last',
    last: 'último:end última:end',
    repeat: 'isso:end esse:bar o:bar',
    bar: 'compasso:end',
    again: 'novo:end',
    more: 'uma:time2',
    time2: 'vez:end',
    play: 'desde:here daqui:end isso:end aqui:end a:piece',
    piece: 'partitura:end música:end',
    here: 'aqui:end',
    wait: 'aí:end',
    octave: 'uma:eighth',
    octave2: 'oitava:side',
    eighth: 'oitava:side',
    side: 'acima:end abaixo:end',
    go: 'pro:tobar para:tothe no:tobar ao:tobar',
    tothe: 'o:tobar',
    tobar: 'compasso:number',
    number: 'NUM:end',
    end: '',
  },
  en: {
    start:
      'LEAD:start with:start ART:art N:note F:figure P:dot rest:rest chord:chord triplet:triplet triplets:triplet COUNT:count no:fix sorry:fix actually:fix i:mean was:fix the:the delete:erase undo:erase scratch:erase repeat:repeat again:end play:play wait:end continue:end up:octave down:octave an:octave2 go:go back:back start:start',
    art: 'N:note F:figure P:dot rest:rest chord:chord triplet:triplet',
    note:
      'N:note A:sharp F:figure P:dot and:and for:of ART:art rest:rest COUNT:count chord:chord then:start now:start here:end there:end please:end triplet:triplet',
    sharp:
      'N:note F:figure P:dot and:and for:of ART:art rest:rest COUNT:count chord:chord then:start now:start here:end there:end please:end triplet:triplet',
    dot: 'F:figure',
    figure:
      'note:named notes:named rest:rest rests:rest N:note and:and on:em ART:art then:start chord:chord triplet:triplet triplets:triplet',
    named: 'triplet:triplet triplets:triplet rest:rest N:note and:and on:em ART:art then:start',
    em: 'N:note',
    count: 'FS:figure F:figure notes:named',
    rest: 'for:of and:and N:note F:figure P:dot ART:art then:start',
    chord: 'of:chord with:chord N:note',
    triplet: 'of:triplet N:note F:figure',
    of: 'BEATS:beats a:beats half:halfa',
    halfa: 'a:beats',
    beats: 'TEMPO:time and:andhalfa',
    andhalfa: 'a:halfb',
    halfb: 'half:beats',
    time: 'and:and N:note F:figure P:dot ART:art then:start',
    and: 'N:note F:figure P:dot ART:art COUNT:count rest:rest then:start now:start',
    fix: 'it:fix that:fix was:fix i:mean ART:fixart N:fixed',
    fixart: 'N:fixed',
    fixed: 'A:end',
    mean: 'mean:fix meant:fix',
    the: 'N:thenote',
    thenote: 'is:is was:is',
    is: 'A:end',
    erase: 'that:end it:end this:end the:last',
    last: 'last:note2',
    note2: 'note:end one:end',
    repeat: 'that:end this:bar the:bar it:end',
    bar: 'measure:end bar:end',
    play: 'from:here it:end that:end the:piece',
    piece: 'score:end music:end song:end tune:end',
    here: 'here:end',
    octave: 'an:eighth',
    octave2: 'octave:side',
    eighth: 'octave:end',
    side: 'up:end down:end higher:end lower:end',
    go: 'back:back to:tobar',
    back: 'to:tobar',
    tobar: 'the:tobar measure:number bar:number',
    number: 'NUM:end',
    end: '',
  },
};

const ENDS: Record<VoiceLang, string> = {
  pt: 'note sharp figure dotted rest restfigure end2 time fixed end erase repeat play wait side',
  en: 'note sharp figure named rest time fixed end erase repeat play octave side',
};

/** The states a phrase may be in, as one text: the same states are the same key. */
export type States = string;

export class Grammar {
  /** Every word the machine knows. */
  readonly words: string[];
  private readonly next = new Map<string, Map<string, string[]>>();
  private readonly ends: Set<string>;
  private readonly known = new Map<string, States>();
  static readonly START: States = 'start';

  constructor(lang: VoiceLang) {
    const groups = GROUPS[lang];
    this.ends = new Set(ENDS[lang].split(' '));
    const words = new Set<string>();
    for (const [state, moves] of Object.entries(STATES[lang])) {
      const into = new Map<string, string[]>();
      for (const move of moves.split(' ').filter(Boolean)) {
        const [name, to] = move.split(':');
        for (const word of (groups[name] ?? name).split(' ')) {
          words.add(word);
          const list = into.get(word);
          if (!list) into.set(word, [to]);
          else if (!list.includes(to)) list.push(to);
        }
      }
      this.next.set(state, into);
    }
    this.words = [...words].sort();
  }

  /** The states after one more word; empty when it cannot come there. */
  after(states: States, word: string): States {
    const key = `${states}>${word}`;
    let found = this.known.get(key);
    if (found === undefined) {
      const to = new Set<string>();
      for (const state of states.split(' ')) for (const one of this.next.get(state)?.get(word) ?? []) to.add(one);
      found = [...to].sort().join(' ');
      this.known.set(key, found);
    }
    return found;
  }

  /** The words that may come in these states. */
  allowed(states: States): Set<string> {
    const words = new Set<string>();
    for (const state of states.split(' ')) for (const word of this.next.get(state)?.keys() ?? []) words.add(word);
    return words;
  }

  endsAt(states: States): boolean {
    return states.split(' ').some((state) => this.ends.has(state));
  }

  /** Whether a whole phrase, in lower case and without punctuation, is dictated music. */
  accepts(text: string): boolean {
    let states: States = Grammar.START;
    for (const word of text.split(/\s+/).filter(Boolean)) {
      states = this.after(states, word);
      if (!states) return false;
    }
    return this.endsAt(states);
  }
}
