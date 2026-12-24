// Item L26b (writing notes by voice): how music is dictated, as a machine of states over words. The recognizer
// (whisper.ts) may only write what the machine accepts: an accidental only after a note, "tempos" only after "de dois".
// Each state says what may come next (a group of words, or a word) and the state after it; ENDS are where a phrase may end.
//
// Also imported by the Node tools in tools/leve/voz/: only erasable TypeScript here.

import { INSTRUMENTS } from './instruments.ts';

/** The languages one can dictate in. */
export type VoiceLang = 'pt' | 'en';

/** The numbers of measures as Whisper writes them, in figures (one to eight are cuts of their words: pedacos.py). */
const FIGURES = Array.from({ length: 191 }, (_, i) => i + 9).join(' ');

const GROUPS: Record<VoiceLang, Record<string, string>> = {
  pt: {
    N: 'dó ré mi fá sol lá si',
    A: 'sustenido bemol natural bequadro',
    P: 'pontuada pontuado',
    F: 'semibreve mínima semínima colcheia semicolcheia fusa semifusa mínimas semínimas colcheias semicolcheias semibreves fusas semifusas',
    FS: 'mínimas semínimas colcheias semicolcheias semibreves fusas semifusas',
    COUNT: 'duas dois três quatro cinco seis sete oito',
    NUM: `um dois três quatro cinco seis sete oito nove dez onze doze treze quatorze catorze quinze dezesseis dezessete dezoito dezenove ${FIGURES}`,
    TENS: 'vinte trinta quarenta cinquenta sessenta setenta oitenta noventa',
    UNITS: 'um dois três quatro cinco seis sete oito nove',
    BEATS: 'um dois três quatro meio',
    LEAD: 'então agora depois aí e vem hum bota põe coloca escreve começa outra outro quero usa faz',
    ART: 'um uma o a',
    TEMPO: 'tempo tempos',
    // (one, eight and nine are not said of a note: "um" is an article too)
    OCT: 'dois três quatro cinco seis sete',
    ORD: 'primeira segunda terceira quarta quinta sexta sétima',
    HIGH: 'agudo aguda grave',
    MARK: 'staccato tenuto marcato acentuado acentuada acentuados acentuadas',
    LINK: 'ligado ligada ligados ligadas',
    TUPLET: 'tercina tercinas duína quintina sextina',
    INST: Object.keys(INSTRUMENTS.pt).join(' '),
    // (which of them: "violino dois", "segundo violino")
    WHICH: 'um dois três quatro',
    ORDM: 'primeiro segundo terceiro quarto',
  },
  en: {
    N: 'c d e f g a b',
    A: 'sharp flat natural',
    P: 'dotted',
    F: 'whole half quarter eighth sixteenth thirty-second sixty-fourth quarters eighths sixteenths halves',
    FS: 'quarters eighths sixteenths halves',
    COUNT: 'two three four five six seven eight',
    NUM: `one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen ${FIGURES}`,
    TENS: 'twenty thirty forty fifty sixty seventy eighty ninety',
    UNITS: 'one two three four five six seven eight nine',
    BEATS: 'one two three four',
    LEAD: 'then now and next um put write add okay so make use',
    ART: 'a an the one',
    TEMPO: 'beat beats',
    OCT: 'two three four five six seven',
    ORD: 'first second third fourth fifth sixth seventh',
    HIGH: 'high low',
    SIDE: 'up down higher lower',
    MARK: 'staccato tenuto marcato accent accents accented',
    LINK: 'tied slurred',
    TUPLET: 'triplet triplets duplet quintuplet sextuplet',
    INST: Object.keys(INSTRUMENTS.en).join(' '),
    WHICH: 'one two three four',
    SIDEHAND: 'left right',
    CLEF: 'bass treble',
  },
};

const STATES: Record<VoiceLang, Record<string, string>> = {
  pt: {
    start:
      'LEAD:start com:start com:withm ART:art N:note F:bare pausa:rest silêncio:rest acorde:chord TUPLET:triplet COUNT:count em:em não:fix digo:fix era:fix na:actually quer:mean o:the eram:fix nota:art notas:art figura:length apaga:erase desfaz:erase tira:erase repete:repeat de:again mais:more toca:play espera:wait continua:end sobe:octave desce:octave uma:octave2 vai:go volta:go muda:go troca:go oitava:oct na:onoct ORD:ordoct MARK:marked LINK:linked voz:voice mão:hand clave:clef ligadura:slur liga:slur prolonga:slur inverte:flip próximo:nextbar compasso:beside INST:inst instrumento:which ORDM:ordinst no:toinst',
    beside: 'anterior:done seguinte:done',
    art: 'N:note F:bare pausa:rest acorde:chord TUPLET:triplet figura:length',
    note:
      'N:note A:sharp dobrado:double duplo:double MARK:marked com:withm LINK:linked F:figure e:and de:of em:em ART:art pausa:rest COUNT:count acorde:chord depois:start agora:start aí:start aqui:end aí:end por:please TUPLET:triplet OCT:noted central:noted HIGH:noted uma:uoct oitava:nside CHANGE',
    sharp:
      'N:note MARK:marked com:withm LINK:linked F:figure e:and de:of em:em ART:art pausa:rest COUNT:count acorde:chord depois:start agora:start aí:start aqui:end aí:end por:please TUPLET:triplet OCT:noted central:noted HIGH:noted uma:uoct oitava:nside CHANGE',
    double: 'sustenido:sharp bemol:sharp',
    // ("dó staccato", "sol com acento", "dó ré mi em staccato")
    withm: 'acento:marked MARK:marked ligadura:linked',
    marked: 'N:note F:figure e:and em:em com:withm MARK:marked LINK:linked ART:art pausa:rest acorde:chord depois:start agora:start aí:start TUPLET:triplet CHANGE',
    // ("dó mínima ligada com uma semínima", "dó ré mi fá ligadas")
    linked: 'com:linkto a:linkto em:linkto na:linkto ao:linkto no:linkto N:note e:and depois:start aí:start CHANGE',
    linkto: 'um:linkto uma:linkto o:linkto a:linkto outro:linkto outra:linkto N:note F:figure',
    slur: 'isso:end tudo:end essas:those as:those essa:those a:those com:linkto de:slurof',
    those: 'nota:end notas:end',
    slurof: 'expressão:end prolongamento:end',
    voice: 'um:octdone dois:octdone três:octdone quatro:octdone',
    hand: 'esquerda:octdone direita:octdone',
    clef: 'de:clefof',
    clefof: 'fá:octdone sol:octdone',
    flip: 'a:flip haste:end',
    nextbar: 'compasso:done instrumento:octdone',
    // ("violino", "violino dois", "segundo violino", "instrumento dois", "próximo instrumento")
    inst: 'WHICH:octdone compasso:number no:tobar próximo:nextbar mão:hand clave:clef voz:voice oitava:oct N:note F:bare ART:art pausa:rest acorde:chord TUPLET:triplet em:em e:and depois:start agora:start',
    which: 'WHICH:octdone COUNT:octdone anterior:octdone seguinte:octdone',
    ordinst: 'INST:octdone instrumento:octdone',
    toinst: 'INST:inst ORDM:ordinst instrumento:which próximo:nextinst',
    nextinst: 'instrumento:octdone',
    // (said of a note: "si uma oitava acima", "sol cinco", "dó agudo")
    noted:
      'N:note MARK:marked com:withm LINK:linked F:figure e:and de:of em:em ART:art pausa:rest acorde:chord depois:start agora:start aí:start por:please TUPLET:triplet CHANGE',
    uoct: 'oitava:nside',
    nside: 'acima:noted abaixo:noted',
    // (a length before its note: with none after it, another length is a slip: "semibreve a colcheias" is "semicolcheias")
    bare: 'P:baredot N:note N:end2 de:figureof em:em MARK:marked e:bareand depois:start CHANGE',
    baredot: 'N:note de:figureof em:em MARK:marked e:bareand depois:start CHANGE',
    bareand: 'N:note ART:barenote',
    barenote: 'N:note',
    figure: 'P:dotted com:withm MARK:marked LINK:linked N:note de:figureof em:em e:and ART:art pausa:rest depois:start uma:uoct oitava:nside CHANGE',
    dotted: 'com:withm MARK:marked LINK:linked N:note de:figureof em:em e:and ART:art pausa:rest depois:start uma:uoct oitava:nside CHANGE',
    figureof: 'N:note pausa:rest',
    em: 'N:note F:figure MARK:marked',
    // (the length of the notes from now on: "muda para semínima", "figura colcheia")
    length: 'de:length é:length F:figure',
    count: 'FS:bare',
    rest: 'de:of F:restfigure e:and N:note ART:art depois:start agora:start CHANGE',
    restfigure: 'P:end2 e:and N:note depois:start ART:art',
    please: 'favor:end',
    end2: 'e:and N:note ART:art depois:start',
    chord: 'de:chord com:chord F:chord N:note N:chordroot',
    // ("acorde de dó maior")
    chordroot: 'A:chordroot maior:noted menor:noted',
    // ("tercina colcheias" is what "semicolcheias" sounds like: the word between them has to be said)
    triplet: 'de:tripletof em:em N:note',
    tripletof: 'F:bare',
    of: 'BEATS:beats F:figure um:beats cima:noted baixo:noted',
    beats: 'TEMPO:time',
    time: 'e:andhalf N:note ART:art depois:start agora:start aí:start pausa:rest em:em',
    andhalf: 'meio:end2 N:note ART:art F:figure pausa:rest depois:start aí:start',
    and: 'N:note F:bare ART:art COUNT:count pausa:rest depois:start aí:start agora:start acorde:chord TUPLET:triplet vem:start',
    fix: 'não:fix era:fix eram:fix é:fix digo:fix pra:fixbe para:fixbe em:fixfigure ART:fixart N:fixed F:fixfigured quer:mean na:actually uma:octave2',
    fixbe: 'ser:fix',
    fixart: 'N:fixed F:fixfigured',
    fixed: 'A:fixeda dobrado:fixdouble duplo:fixdouble F:fixfigured de:fixfigure em:fixfigure OCT:end central:end HIGH:end uma:foct',
    fixdouble: 'sustenido:fixeda bemol:fixeda',
    fixeda: 'F:fixfigured de:fixfigure em:fixfigure OCT:end HIGH:end uma:foct',
    fixfigure: 'F:fixfigured',
    fixfigured: 'P:end',
    foct: 'oitava:fside',
    fside: 'acima:end abaixo:end',
    mean: 'dizer:fix',
    actually: 'verdade:fix',
    the: 'N:thenote INST:inst ORDM:ordinst instrumento:which próximo:nextinst',
    thenote: 'é:is era:is',
    is: 'A:end',
    erase: 'isso:done essa:end esse:end tudo:done o:last a:last',
    last: 'último:done última:lastnote',
    lastnote: 'nota:done',
    repeat: 'isso:end esse:bar o:bar',
    bar: 'compasso:end',
    again: 'novo:end',
    more: 'uma:time2 um:time2 COUNT:count',
    time2: 'vez:end N:note F:bare pausa:rest',
    play: 'desde:here daqui:end isso:end aqui:end a:piece',
    piece: 'partitura:end música:end',
    here: 'aqui:end',
    wait: 'aí:end',
    octave: 'uma:eighth para:tothe pra:onoct pro:octof',
    octave2: 'oitava:side',
    eighth: 'oitava:side',
    side: 'acima:octdone abaixo:octdone',
    go: 'pro:tobar pro:octof pro:toinst para:tothe pra:onoct pra:tolength no:tobar no:toinst ao:tobar F:figure a:ofigure de:instof',
    // ("troca de instrumento")
    instof: 'instrumento:octdone',
    tothe: 'o:tobar o:octof o:toinst os:toinst a:onoct a:tolength as:tolength as:toinst F:figure',
    tolength: 'a:tolength F:figure',
    ofigure: 'figura:length2',
    length2: 'para:tolength pra:tolength',
    // (the octave the notes go to from now on: "oitava cinco", "na oitava do dó cinco", "quinta oitava")
    onoct: 'oitava:oct ORD:ordoct voz:voice mão:hand clave:clef INST:inst',
    ordoct: 'oitava:octdone voz:octdone INST:octdone',
    oct: 'um:octdone OCT:octdone ORD:octdone ORD:octord central:octdone do:octof acima:octdone abaixo:octdone',
    octord: 'do:octlast',
    octlast: 'dó:octdone',
    octof: 'dó:octc',
    octc: 'um:octdone OCT:octdone central:octdone',
    octdone: 'compasso:number no:tobar N:note F:bare ART:art pausa:rest acorde:chord TUPLET:triplet COUNT:count em:em e:and depois:start agora:start',
    tobar: 'compasso:number próximo:nextbar começo:done início:done',
    number: 'NUM:done TENS:tens anterior:done seguinte:done',
    tens: 'e:units N:note depois:start agora:start',
    units: 'UNITS:done',
    // (what was asked for is done, and the notes may come in the same breath: "apaga isso, dó ré mi", "próximo compasso, sol")
    done: 'mão:hand clave:clef voz:voice na:onoct no:toinst N:note F:bare ART:art pausa:rest acorde:chord TUPLET:triplet em:em e:and depois:start agora:start',
    end: '',
  },
  en: {
    start:
      'LEAD:start with:start ART:art N:note N:triadroot F:figure P:dot rest:rest chord:chord TUPLET:triplet COUNT:count no:fix sorry:fix actually:fix i:mean was:fix were:fix it:art switch:length change:length the:the LINK:linked delete:erase undo:erase scratch:erase repeat:repeat again:end play:play wait:end continue:end up:octave down:octave an:octave2 go:go back:back start:start octave:oct in:onoct middle:middle HIGH:high ORD:ordoct MARK:marked with:withm voice:voice SIDEHAND:hand CLEF:clef tie:slur slur:slur flip:flip next:nextbar previous:nextbar INST:inst instrument:which',
    art: 'N:note N:triadroot F:figure P:dot rest:rest chord:chord TUPLET:triplet',
    // ("a C major chord")
    triadroot: 'A:triadroot major:triad minor:triad',
    triad: 'chord:noted',
    note:
      'N:note A:sharp double:double MARK:marked with:withm LINK:linked F:figure P:dot and:and for:of ART:art rest:rest COUNT:count chord:chord then:start now:start here:end there:end please:end TUPLET:triplet OCT:noted an:uoct up:upan down:upan octave:nside CHANGE',
    sharp:
      'N:note MARK:marked with:withm LINK:linked F:figure P:dot and:and for:of ART:art rest:rest COUNT:count chord:chord then:start now:start here:end there:end please:end TUPLET:triplet OCT:noted an:uoct up:upan down:upan octave:nside CHANGE',
    double: 'A:sharp',
    // ("C staccato", "G with an accent")
    withm: 'an:withm a:withm MARK:marked',
    marked: 'N:note F:figure P:dot and:and MARK:marked with:withm LINK:linked ART:art rest:rest chord:chord then:start now:start TUPLET:triplet CHANGE',
    // ("half note C tied to a quarter note", "C D E F slurred")
    linked: 'to:linkto together:end N:note and:and then:start CHANGE',
    linkto: 'a:linkto an:linkto another:linkto the:linkto N:note F:figure P:dot',
    slur: 'it:end that:end them:end this:end those:those these:those to:linkto',
    those: 'notes:end',
    voice: 'one:octdone two:octdone three:octdone four:octdone',
    hand: 'hand:octdone',
    clef: 'clef:octdone',
    flip: 'the:flip it:end stem:end',
    nextbar: 'measure:done bar:done instrument:octdone',
    inst: 'WHICH:octdone measure:number bar:number at:tobar SIDEHAND:hand CLEF:clef voice:voice octave:oct N:note F:figure P:dot ART:art rest:rest chord:chord TUPLET:triplet and:and then:start now:start',
    which: 'WHICH:octdone COUNT:octdone',
    noted:
      'N:note MARK:marked with:withm LINK:linked F:figure P:dot and:and for:of ART:art rest:rest chord:chord then:start now:start here:end there:end please:end TUPLET:triplet CHANGE',
    uoct: 'octave:nside',
    nside: 'SIDE:noted',
    upan: 'an:upoct',
    upoct: 'octave:noted',
    high: 'N:note',
    middle: 'c:note c:middleoct',
    middleoct: 'octave:octdone',
    dot: 'F:figure',
    figure:
      'note:named notes:named MARK:marked with:withm LINK:linked rest:rest rests:rest N:note and:and on:em ART:art then:start chord:chord TUPLET:triplet an:uoct CHANGE',
    named: 'MARK:marked with:withm LINK:linked TUPLET:triplet rest:rest N:note and:and on:em ART:art then:start an:uoct CHANGE',
    em: 'N:note',
    // (the length of the notes from now on: "switch to eighth notes")
    length: 'to:tolength',
    tolength: 'ART:tolength F:figure P:dot INST:inst ORD:ordinst instrument:which next:nextinst previous:nextinst',
    ordinst: 'INST:octdone',
    nextinst: 'instrument:octdone',
    count: 'FS:figure F:figure notes:named',
    rest: 'for:of and:and N:note F:figure P:dot ART:art then:start CHANGE',
    chord: 'of:chord with:chord N:note N:chordroot',
    chordroot: 'A:chordroot major:noted minor:noted',
    triplet: 'of:triplet N:note F:figure',
    of: 'BEATS:beats a:beats half:halfa',
    halfa: 'a:beats',
    beats: 'TEMPO:time and:andhalfa',
    andhalfa: 'a:halfb',
    halfb: 'half:beats',
    time: 'and:and N:note F:figure P:dot ART:art then:start',
    and: 'N:note F:figure P:dot ART:art COUNT:count rest:rest then:start now:start',
    fix: 'it:fix that:fix they:fix was:fix were:fix i:mean ART:fixart N:fixed HIGH:fixart F:fixfigured P:fixdot an:octave2',
    fixart: 'N:fixed F:fixfigured P:fixdot',
    fixed: 'A:fixeda double:fixdouble F:fixfigured P:fixdot OCT:end an:foct',
    fixdouble: 'sharp:fixeda flat:fixeda',
    fixeda: 'F:fixfigured P:fixdot OCT:end an:foct',
    fixdot: 'F:fixfigured',
    fixfigured: 'note:end notes:end',
    foct: 'octave:fside',
    fside: 'SIDE:end',
    mean: 'mean:fix meant:fix',
    the: 'N:thenote INST:inst ORD:ordinst next:nextbar previous:nextbar',
    thenote: 'is:is was:is',
    is: 'A:end',
    erase: 'that:done it:done this:done the:last',
    last: 'last:note2',
    note2: 'note:done one:done',
    repeat: 'that:end this:bar the:bar it:end',
    bar: 'measure:end bar:end',
    play: 'from:here it:end that:end the:piece',
    piece: 'score:end music:end song:end tune:end',
    here: 'here:end',
    octave: 'an:eighth',
    octave2: 'octave:side',
    eighth: 'octave:octdone',
    side: 'SIDE:octdone',
    onoct: 'octave:oct ORD:ordoct F:figure P:dot the:onoct voice:voice SIDEHAND:hand CLEF:clef INST:inst',
    ordoct: 'octave:octdone voice:octdone INST:octdone',
    oct: 'one:octdone OCT:octdone SIDE:octdone',
    octdone: 'measure:number bar:number at:tobar N:note F:figure P:dot ART:art rest:rest chord:chord TUPLET:triplet COUNT:count and:and then:start now:start',
    go: 'back:back to:tobar',
    back: 'to:tobar',
    tobar: 'the:tobar next:nextbar previous:nextbar beginning:done start:done voice:voice SIDEHAND:hand CLEF:clef measure:number bar:number octave:oct ORD:ordoct INST:inst instrument:which',
    number: 'NUM:done TENS:tens',
    tens: 'UNITS:done N:note then:start now:start',
    // (what was asked for is done, and the notes may come in the same breath: "undo that, C D E", "next measure, G")
    done: 'SIDEHAND:hand CLEF:clef voice:voice in:onoct N:note F:figure P:dot ART:art rest:rest chord:chord TUPLET:triplet and:and then:start now:start',
    end: '',
  },
};

const ENDS: Record<VoiceLang, string> = {
  pt: 'note sharp marked linked slur those bare baredot figure dotted rest restfigure end2 time fixed end done tens lastnote erase repeat play wait side noted octdone fixeda fixfigured inst',
  en: 'note sharp marked linked slur those figure named rest time fixed end done tens erase repeat play octave side noted octdone fixeda fixfigured inst',
};

/** The octave and the length may change in the middle of a phrase too ("dó ré mi, oitava cinco, fá sol"). */
const CHANGE: Record<VoiceLang, string> = { pt: 'oitava:oct na:onoct ORD:ordoct muda:go troca:go', en: 'octave:oct in:onoct ORD:ordoct go:go switch:length' };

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
      for (const move of moves.replace('CHANGE', CHANGE[lang]).split(' ').filter(Boolean)) {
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
