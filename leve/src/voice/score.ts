// Item L26h (writing notes by voice): what is said of the score itself and not of its notes: more measures, the key, the time signature, the
// tempo, the dynamics ("põe mais quatro compassos", "it's in G major"). And what someone may well ask for that the voice does not do yet, for
// the band to say so.
//
// Also imported by the Node tools in tools/leve/voz/: only erasable TypeScript here.
import type { VoiceLang } from './instruments.ts';

/** The cells of the Master palette that the voice puts in the score, "master P C" (PaletteCreator::newMasterPaletteTree). */
const TIMES = ['2/4', '3/4', '4/4', '5/4', '6/4', '3/8', '4/8', '5/8', '6/8', '7/8', '9/8', '12/8', 'C', 'C|', '2/2', '3/2', '4/2'];
const DYNAMICS = ['pppppp', 'ppppp', 'pppp', 'ppp', 'pp', 'p', 'mp', 'mf', 'f', 'ff', 'fff', 'ffff', 'fffff', 'ffffff', 'fp', 'pf', 'sf', 'sfz'];
export const keyCell = (fifths: number): string => `master 1 ${fifths > 0 ? fifths - 1 : fifths < 0 ? fifths + 14 : 14} 0`;
export const timeCell = (time: string): string => `master 2 ${TIMES.indexOf(time)} 0`;
export const dynamicCell = (dynamic: string): string => `master 6 ${DYNAMICS.indexOf(dynamic)} 0`;

/** The tempos with a name, and how fast MuseScore plays each (its Tempo palette). */
export const TEMPOS: Record<string, number> = {
  Grave: 35, Largo: 50, Lento: 52.5, Larghetto: 63, Adagio: 71, Andante: 92, Andantino: 94, Moderato: 114, Allegretto: 116, Allegro: 144, Vivace: 172, Presto: 187, Prestissimo: 200,
};

/** A script for the score (main.ts's askScore): the tempo at a time of it, a new mark or the one there changed, in one step to undo. "+" and
 *  "-" are a little more and a little less than what it is there. */
export function tempoAt(text: string, quarters: number, tick: number): string {
  const by = /^[+-]$/.test(text);
  const number = by || /^\d/.test(text);
  // (a tempo element does not tell its tempo to a script; the cursor tells the one in force there)
  return `
const cursor = curScore.newCursor();
cursor.rewindToTick(${tick});
const quarters = ${by ? `Math.min(400, Math.max(20, Math.round((cursor.tempo || 2) * 60 * ${text === '+' ? 1.15 : 0.87})))` : quarters};
curScore.startCmd('Add tempo marking');
const there = cursor.segment && [...cursor.segment.annotations].find((one) => one.type === Element.TEMPO_TEXT);
const tempo = there || newElement(Element.TEMPO_TEXT);
tempo.text = ${by ? "'<sym>metNoteQuarterUp</sym> = ' + quarters" : JSON.stringify(number ? `<sym>metNoteQuarterUp</sym> = ${text}` : text)};
if (!there) cursor.add(tempo);
tempo.tempo = quarters / 60;
tempo.tempoFollowText = ${number};
curScore.endCmd();
out.value = !!cursor.segment;`;
}

/** A script for the score: the tick its last note ends at, 0 with none. A new score is 32 measures, and whoever says "toca" after four of them
 *  is not to wait for the empty ones with the microphone off. */
export const LAST_NOTE = `
let end = 0;
for (let m = curScore.firstMeasure; m; m = m.nextMeasure) {
  for (let s = m.firstSegment; s; s = s.nextInMeasure) {
    if (s.segmentType !== Segment.ChordRest) continue;
    for (let track = 0; track < curScore.nstaves * 4; track += 1) {
      const chord = s.elementAt(track);
      if (chord && chord.type === Element.CHORD) end = Math.max(end, s.tick + (chord.actualDuration?.ticks ?? 480));
    }
  }
}
out.value = end;`;

const has = (line: string, pattern: string): RegExpExecArray | null => new RegExp(`(?<![\\p{L}\\d])(?:${pattern})(?![\\p{L}\\d])`, 'iu').exec(line);

const UNITS: Record<VoiceLang, string[]> = {
  pt: 'zero um dois três quatro cinco seis sete oito nove dez onze doze treze quatorze quinze dezesseis dezessete dezoito dezenove'.split(' '),
  en: 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' '),
};
const TENS: Record<VoiceLang, string[]> = {
  pt: ' - vinte trinta quarenta cinquenta sessenta setenta oitenta noventa'.trim().split(' '),
  en: ' - twenty thirty forty fifty sixty seventy eighty ninety'.trim().split(' '),
};
const HUNDREDS: Record<string, number> = { cem: 100, cento: 100, duzentos: 200, duzentas: 200, trezentos: 300, trezentas: 300, hundred: 100 };
const OTHERS: Record<string, number> = { uma: 1, duas: 2, catorze: 14, a: 1, an: 1, couple: 2 };
const NUMBER: Record<VoiceLang, string> = {
  pt: `(?:\\d+|(?:cem|cento|duzent[oa]s|trezent[oa]s|${TENS.pt.slice(1).join('|')}|${UNITS.pt.join('|')}|uma|duas|catorze)(?: e (?:${TENS.pt.slice(1).join('|')}|${UNITS.pt.join('|')}|uma|duas))*)`,
  en: `(?:\\d+|(?:an? |one |two |three )?hundred(?:(?: and)?(?: (?:${TENS.en.slice(1).join('|')}|${UNITS.en.join('|')}))+)?|(?:one )?(?:${TENS.en.slice(1).join('|')})(?:[ -](?:${UNITS.en.slice(1, 10).join('|')}))?|${UNITS.en.join('|')}|a couple(?: of)?)`,
};
/** "cento e vinte", "one hundred and twenty", "one twenty", "90" */
export function numberIn(said: string, lang: VoiceLang): number {
  if (/^\d+$/.test(said)) return Number(said);
  if (/couple/i.test(said)) return 2;
  let all = 0;
  for (const word of said.toLowerCase().split(/[ -]+/)) {
    const unit = UNITS[lang].indexOf(word);
    const ten = TENS[lang].indexOf(word);
    if (word === 'hundred') all = Math.max(1, all) * 100;
    // ("one twenty": a hundred and twenty)
    else if (ten > 0) all = (lang === 'en' && all > 0 && all < 4 ? all * 100 : all) + (ten + 1) * 10;
    else all += unit >= 0 ? unit : (HUNDREDS[word] ?? OTHERS[word] ?? 0);
  }
  return all;
}

/** How many sharps (or flats, below zero) each major key has. */
const FIFTHS: Record<string, number> = { C: 0, G: 1, D: 2, A: 3, E: 4, B: 5, F: -1 };
const LETTER: Record<string, string> = { dó: 'C', do: 'C', ré: 'D', re: 'D', mi: 'E', fá: 'F', fa: 'F', sol: 'G', lá: 'A', la: 'A', si: 'B' };
const KEY: Record<VoiceLang, string> = {
  pt: '(dó|do|ré|re|mi|fá|fa|sol|lá|la|si)(?: (sustenido|bemol))?(?: (maior|menor))?',
  en: '([a-g])(?:[ -](sharp|flat))?(?: (major|minor))?',
};
function fifthsOf(said: RegExpExecArray, from: number): number | null {
  const [letter, accidental, mode] = said.slice(from, from + 3).map((one) => one?.toLowerCase() ?? '');
  const major = FIFTHS[LETTER[letter] ?? letter.toUpperCase()] + (/^s/.test(accidental) ? 7 : accidental ? -7 : 0);
  const fifths = major - (/^men|^min/.test(mode) ? 3 : 0);
  return Math.abs(fifths) <= 7 ? fifths : null;
}

/** It is to change from where the notes are going, and not all the score. */
const HERE: Record<VoiceLang, string> = {
  pt: 'daqui|aqui|agora|a partir|nes[st]e compasso|nesse ponto|nessa parte|mud[aeo]\\p{L}*|pass[ae]\\p{L}*|modul\\p{L}*',
  en: 'here|now|from this|this (?:measure|bar|point)|switch\\w*|chang\\w*|modulat\\w*',
};

const ADD: Record<VoiceLang, string> = {
  pt: '(?:adicion|acrescent|coloc|coloqu|aument|bot|cri|inser|inclu|ger)\\p{L}*|põe|ponha|quero|queria|preciso(?: de)?|dá|falt(?:a|am|ando|ou)|mais',
  en: 'add|put|insert|append|create|throw in|tack on|stick (?:in|on)|slap|pop|drop(?: in)?|open(?: up)?|leave|sketch|give me|i need|i want|another|(?:\\w+ )?more|extra',
};

/** Whether a phrase may be about the score: its notes' names are then not notes to write while it is said. */
export const MAY_BE_SCORE: Record<VoiceLang, string> = {
  pt: 'armadura|tonalidade|tom (?:de|em|é|está|pra|para|com)|(?:música|partitura|peça|canção|pauta)(?: \\p{L}+){0,2} em|andamento|velocidade|metrônomo|bpm|batidas|batimentos|fórmula|dinâmica|modul\\p{L}*|sustenidos|bemóis',
  en: 'key|tempo|bpm|beats per minute|time signature|signature|dynamics?|modulat\\w*|metronome|(?:piece|song|score|music|thing|everything) (?:is|in)|sharps|flats',
};

/** What is asked of the score itself: "@measures:4", "@key:-2", "@time:3/4", "@tempo:120", "@tempo:Allegro", "@dynamic:mf"; with ":here" at
 *  its end when it goes from where the notes are going on. Null when the phrase is not about it. */
export function ofScore(line: string, lang: VoiceLang): string[] | null {
  const pt = lang === 'pt';
  const all = line.split(' ').length;
  const here = has(line, HERE[lang]) ? ':here' : '';
  const n = NUMBER[lang];
  if (has(line, pt ? 'acorde|escala|arpejo' : 'chord|scale|arpeggio')) return null;
  // ("three flats on the clef, E flat major": the signs say it by themselves)
  const drawn = has(line, pt
    ? `(${n}) (sustenidos?|bem[oó]is|bemol)(?: só| apenas| aí| logo)*(?: (?:na|no|pr[ao]) (?:arma(?:dura|ção)|clave|começo|início|tom))|(?:arma(?:dura|ção)|clave|começo|início)(?: \\p{L}+){0,2}? (?:com|de|tem|são) (${n}) (sustenidos?|bem[oó]is|bemol)`
    : `(${n}) (sharps?|flats?)(?: \\w+)? (?:in|on|at|to) (?:the )?(?:key|signature|clef|beginning|start|front|staff)`);
  if (drawn) {
    const many = numberIn(drawn[1] ?? drawn[3], lang);
    if (many > 0 && many <= 7) return [`@key:${/^s/i.test(drawn[2] ?? drawn[4]) ? many : -many}`];
  }

  // The key
  const named = has(line, pt
    ? `(?:armadura|tonalidade|(?<!(?:um|meio) )tom)(?: (?:da música|da partitura|d[ao] peça))?(?: (?:de|em|é|está|pra|para|pro|vai ser|fica|seja|agora|então|a|o))* ${KEY.pt}`
    : `key(?: signature)?(?: (?:of|to|is|in|should|be|will|the|now|a|an))* ${KEY.en}`)
    ?? has(line, pt ? `(?:música|partitura|peça|canção)(?: \\p{L}+)? (?:é|está|tá|vai ser|vai estar|fica|seja)(?: tod[ao])? em ${KEY.pt}` : `(?:piece|song|score|music)(?: \\w+)? (?:is|be|goes)(?: all)? in ${KEY.en}`)
    // ("bota essa pauta em ré maior", "let's put the whole thing in G major")
    ?? has(line, pt
      ? `(?:música|partitura|peça|canção|pauta|tudo|isso|isto|coisa)(?: \\p{L}+){0,2}? (?:pra|para|em) (?=\\p{L}+ (?:(?:sustenido|bemol) )?(?:maior|menor))${KEY.pt}`
      : `(?:piece|song|score|music|thing|everything|this|it|all)(?: \\w+){0,2}? (?:in|into|to) (?=\\w(?:[ -](?:sharp|flat))? (?:major|minor))${KEY.en}`)
    ?? (all < 9 ? has(line, pt ? `(?:mud[aeo]\\p{L}*|pass[ae]\\p{L}*|modul\\p{L}*|agora|estamos|tá|está|é) (?:pra|para|pro|em) (?=\\p{L}+ (?:(?:sustenido|bemol) )?(?:maior|menor))${KEY.pt}` : `(?:chang\\w*|switch\\w*|modulat\\w*|go|it's|it is|we're|we are) (?:to|into|in) (?=\\w(?:[ -](?:sharp|flat))? (?:major|minor))${KEY.en}`) : null)
    ?? has(line, pt ? `${KEY.pt.replace('(maior|menor))?', '(maior|menor))')} (?:na|de) (?:armadura|clave)` : `${KEY.en.replace('(major|minor))?', '(major|minor))')} key(?: signature)?`);
  if (named) {
    const fifths = fifthsOf(named, 1);
    return [fifths === null ? '@cannot:key' : `@key:${fifths}${here}`];
  }
  const signs = has(line, pt ? `(?:armadura|tom|tonalidade|clave).* (${n}) (sustenidos?|bem[oó]is|bemol)` : `(?:key signature|key|signature).* (${n}) (sharps?|flats?)`)
    ?? has(line, pt ? `(${n}) (sustenidos?|bem[oó]is|bemol)(?: só| apenas)? na (?:armadura|clave)` : `(${n}) (sharps?|flats?) in the (?:key|signature)(?: signature)?|(an?|one) (sharp|flat) (?:to|in|on|at) the (?:key|signature)(?: signature)?`)
    // ("bota três bemóis aí": more than one, and of no note)
    ?? (all < 12 ? has(line, pt ? `(?<!(?:dó|ré|mi|fá|sol|lá|si) )(${n}) (sustenidos|bem[oó]is)` : `(?<!\\b[a-g] )(${n}) (sharps|flats)`) : null);
  if (signs) {
    const many = numberIn(signs[1] ?? signs[3], lang);
    if (many > 0 && many <= 7) return [`@key:${/^s/i.test(signs[2] ?? signs[4]) ? many : -many}${here}`];
  }
  if (has(line, pt ? 'armadura (?:vazia|limpa|sem (?:nada|acidentes?))|sem (?:armadura|acidentes na clave)' : 'no (?:key signature|sharps or flats)|(?:empty|open) key(?: signature)?')) return [`@key:0${here}`];

  // The time signature
  const each = has(line, pt ? `(${n}) (?:tempos|batidas) (?:por|em cada|a cada|pra cada|para cada|no|em um|num) compasso|compassos? (?:de|com) (${n}) tempos` : `(${n}) beats (?:per|a|to a|to the|in each|in every|in a|every|each) (?:bar|measure)|(${n})[- ](?:count|beat) (?:beat|feel|bars?|measures?|meter|groove)`);
  if (each) {
    const beats = numberIn(each[1] ?? each[2], lang);
    if (beats) return [TIMES.includes(`${beats}/4`) ? `@time:${beats}/4${here}` : '@cannot:time'];
  }
  const about = has(line, pt ? 'compassos?|fórmula|métrica|assinatura|ritmo|tempo' : 'time|signature|meter|metre|measures?');
  const time = has(line, pt ? `(${n}) (?:por|barra|sobre|x) (${n})` : `(${n}) (?:over|by|slash) (${n})`) ?? /(?<!\d)(\d{1,2}) ?[/xX] ?(\d{1,2})(?!\d)/.exec(line)
    ?? (pt ? null : has(line, `(${n})[ -](four|eight|quarter|two|half)(?: time)?`));
  const so = time && has(line.slice(0, time.index + time[0].length), pt ? `(?:em|num|n?um|pra|para|pro|é|de) (?:${n}|\\d+) ?(?:por|barra|sobre|x|/) ?(?:${n}|\\d+)$` : `(?:in|into|to|it's|a) (?:${n}|\\d+)[ /-](?:(?:over|by|slash) )?(?:four|eight|\\d+)$`) && !has(line, pt ? 'reais|vezes|notas?' : 'notes?|times|dollars|bucks');
  if (time && (about || all < 5 || (so && all < 12))) {
    const under = /^quarter$/i.test(time[2]) ? 4 : /^half$/i.test(time[2]) ? 2 : numberIn(time[2], lang);
    const over = numberIn(time[1], lang);
    if (under && over && [1, 2, 4, 8, 16, 32].includes(under)) return [TIMES.includes(`${over}/${under}`) ? `@time:${over}/${under}${here}` : '@cannot:time'];
  }
  const kind = has(line, pt ? 'compasso (?:em |de )?(binário|ternário|quaternário|valsa)|(?:ritmo|tempo) de (valsa)' : '(waltz|common|cut) time');
  if (kind) {
    const which = (kind[1] ?? kind[2]).toLowerCase();
    return [`@time:${/^bin/.test(which) ? '2/4' : /^(?:ter|val|wal)/.test(which) ? '3/4' : which === 'common' ? 'C' : which === 'cut' ? 'C|' : '4/4'}${here}`];
  }

  // The tempo
  const pace = has(line, pt ? 'andamento|velocidade|metrônomo|bpm|batimentos|batidas' : 'tempo|speed|metronome|bpm|beats per minute|pace');
  // ("at a brisk pace")
  const fast = pace && [...line.matchAll(new RegExp(`(?<![\\p{L}\\d])${n}(?![\\p{L}\\d])`, 'giu'))].map(([one]) => numberIn(one, lang)).find((one) => one >= 20);
  // ("bota bem rápida, 140")
  const alone = pace || all > 18 ? null : has(line, pt ? '(?:rápid|corr|devagar|lent|ligeir|animad|acelerad|calm)\\p{L}*.* (\\d{2,3}|cento e \\p{L}+)$' : '(?:fast|quick|slow|lively|upbeat|steady|chill)\\w*.* (\\d{2,3}|(?:one|a) hundred(?: and)? \\w+)$');
  // ("let's clock it at like one hundred and ten beats")
  const clocked = all < 26 ? has(line, pt ? `(${n}) (?:batidas|batimentos|de marcha)` : `(${n}) beats(?! (?:per|a|to|each|every|in|for|of|long) )`) : null;
  if (clocked && numberIn(clocked[1], lang) >= 40 && numberIn(clocked[1], lang) <= 300) return [`@tempo:${numberIn(clocked[1], lang)}${here}`];
  if (alone && numberIn(alone[1], lang) >= 40 && numberIn(alone[1], lang) <= 300) return [`@tempo:${numberIn(alone[1], lang)}${here}`];
  if (fast) return [fast <= 400 ? `@tempo:${fast}${here}` : '@cannot:tempo'];
  const beats = has(line, pt
    ? `(?:andamento|velocidade|metrônomo|bpm)(?: \\p{L}+){0,4}? (${n})|(${n}) (?:bpm|batidas(?: por minuto)?|b p m)|(?:semínima|tempo)(?: é)? (?:igual a|a|em|de|para|pra|pro) (${n})(?! (?:tempos?|notas?|compassos?))|(?:mud[ae]\\p{L}*|coloc\\p{L}*|põe|deixa) (?:o )?tempo (?:em|para|pra|a|de) (${n})`
    : `(?:tempo|speed|metronome|bpm)(?: \\w+){0,4}? (${n})|(${n}) (?:bpm|beats (?:per|a) minute|b p m)|quarter(?: note)? (?:equals|is|=) (${n})`);
  if (beats) {
    const bpm = numberIn(beats.slice(1).find(Boolean)!, lang);
    // ("de dois tempos" is a length, not a tempo)
    if (bpm >= 20) return [bpm <= 400 ? `@tempo:${bpm}${here}` : '@cannot:tempo'];
  }
  const called = has(line, `alegro|${Object.keys(TEMPOS).filter((one) => !['Grave', 'Largo', 'Lento'].includes(one)).join('|')}`)
    ?? (has(line, pt ? 'andamento|tempo' : 'tempo') ? has(line, 'grave|largo|lento') : null);
  const name = called && (/^alegro$/i.test(called[0]) ? 'Allegro' : called[0][0].toUpperCase() + called[0].slice(1).toLowerCase());
  if (called && (all < 10 || (all < 24 && (pace || has(line, pt ? 'tempo|escrev\\p{L}*|marc\\p{L}*|põe|bota|coloca' : 'mark\\w*|write|call it|make it|put'))))) return [`@tempo:${name}${here}`];

  // ("acelera um pouco", "bump up the tempo a bit": from the one there is)
  const quicker = has(line, pt
    ? 'aceler\\p{L}*|(?:aument|sob|sub)\\p{L}* (?:um pou\\p{L}* |mais )?(?:o |esse |a |essa )?(?:andamento|velocidade|tempo)|(?:andamento|velocidade|tempo|ritmo|levada)(?: \\p{L}+){0,3}? (?:(?:mais|bem|muito|super) (?:rápid[oa]|ligeir[oa]|acelerad[oa]|animad[oa]|agitad[oa])|rapidão|correndo)|(?:toca|tocar|música|tudo|isso)(?: \\p{L}+){0,3}? mais rápido|^(?:um pou\\p{L}* |bem )?mais (?:rápido|depressa|ligeiro)(?: um pou\\p{L}*| aí| por favor)*$'
    : 'speed (?:it|this|that|things|the \\w+)? ?up|(?:brisk|lively|fast|quick|upbeat|snappy|faster|quicker) (?:pace|tempo|speed)|(?:bump|raise|increase|push|crank|pick)(?: up)? the (?:tempo|speed|pace)(?: up)?|(?:tempo|speed|pace)(?: \\w+){0,3}? (?:faster|quicker|up)|faster tempo|(?:play|make|take) (?:it|this|that|the \\w+)(?: \\w+){0,2}? faster|^(?:(?:a (?:bit|little)|much|go|even) )?(?:faster|quicker)(?: please)?$');
  const slower = has(line, pt
    ? 'desaceler\\p{L}*|(?:diminu|abaix|reduz|baix)\\p{L}* (?:um pou\\p{L}* |mais )?(?:o |esse |a |essa )?(?:andamento|velocidade|tempo)|(?:andamento|velocidade|tempo|ritmo|levada)(?: \\p{L}+){0,3}? (?:(?:mais|bem|muito|super) (?:lent[oa]|devagar|calm[oa]|arrastad[oa]|tranquil[oa])|devagarzinho|calminh[oa])|(?:toca|tocar|música|tudo|isso)(?: \\p{L}+){0,3}? mais (?:devagar|lento)|^(?:um pou\\p{L}* |bem )?mais (?:devagar|lento|calmo)(?: um pou\\p{L}*| aí| por favor)*$'
    : 'slow (?:it|this|that|things|the \\w+)? ?down|(?:slow|slower|relaxed|gentle|calm|easy) (?:pace|tempo|speed)|(?:lower|drop|reduce|decrease|bring down|pull back)(?: down)? the (?:tempo|speed|pace)|(?:tempo|speed|pace)(?: \\w+){0,3}? (?:slower|down)|slower tempo|(?:play|make|take) (?:it|this|that|the \\w+)(?: \\w+){0,2}? slower|^(?:(?:a (?:bit|little)|much|go|even) )?slower(?: please)?$');
  if ((quicker || slower) && all < 14 && !has(line, pt ? 'notas?|última|colcheias?|semínimas?|mínimas?' : 'notes?|last|eighths?|quarters?')) return [`@tempo:${slower ? '-' : '+'}${here}`];

  // More measures, at the end of the score
  const more = has(line, pt
    ? `(?:${ADD.pt}|abr[ae]|deix[ae]|separa|reserva)(?: (?:mais|aí|a|pra mim|para mim|outros?|uns))* (?:(${n}) )?(?:outros? |novos? )?compassos?(?! (?:${n}|inteir|todo|composto|simples|(?:de|em) (?:pausa|silêncio|espera|descanso)|seguinte|anterior|número)(?!\\p{L}))`
    : `(?:${ADD.en})(?: (?:me|more|another|some))* (?:(${n}) )?(?:more |new |empty |extra |blank )*(?:measures?|bars?)(?! (?:${n}|rest|number|of (?:rest|silence)))`);
  if (more && !has(line, pt ? 'próximo|últim[oa]|primeiro|es[st]e|naquele|no compasso|do compasso|ao compasso|compasso inteiro' : '(?:next|last|first|this|that) (?:\\w+ )?(?:measures?|bars?)|in (?:measure|bar)|whole|full')) {
    const many = more[1] ? numberIn(more[1], lang) : /s$/i.test(more[0]) ? 4 : 1;
    if (many >= 1 && many <= 200) return [`@measures:${many}`];
  }
  // (or the measure's "apaga" would take back what was said last)
  const without = NOT_YET[lang].find(([, what]) => what === 'removeMeasure')!;
  return all < 10 && has(line, without[0]) ? ['@cannot:removeMeasure'] : null;
}

const NAMES: [RegExp, string][] = [[/al+egr[oe]t+o/i, 'Allegretto'], [/al+egr[oe]/i, 'Allegro'], [/andantin[oe]/i, 'Andantino'], [/andante/i, 'Andante'], [/ad[aá]gi?o/i, 'Adagio'], [/moderad?t?o/i, 'Moderato'], [/pr[eé]stis+imo/i, 'Prestissimo'], [/pr[eé]st[oe]/i, 'Presto'], [/viva(?:ce|che|z)/i, 'Vivace'], [/larghet+o/i, 'Larghetto'], [/largo/i, 'Largo'], [/lento/i, 'Lento'], [/\bgrave\b/i, 'Grave']];
const LOUDNESS: Record<string, string> = { dyn_soft: 'p', dyn_very_soft: 'pp', dyn_loud: 'f', dyn_very_loud: 'ff', dyn_mid: 'mf' };

/** The same, of a phrase that is known to ask for it (`kind`, intent.ts), whatever its words: only what goes with it is looked for. Null when that
 *  was not said, or when the kind is not one of the score's. */
export function ofKind(kind: string, line: string, lang: VoiceLang): string | null {
  const pt = lang === 'pt';
  const n = NUMBER[lang];
  const here = has(line, HERE[lang]) ? ':here' : '';
  const said = [...line.matchAll(new RegExp(`(?<![\\p{L}\\d])${n}(?![\\p{L}\\d])`, 'giu'))].map(([one]) => one);
  // ("um" and "a" are numbers only when there is no other)
  const sure = said.filter((one) => !/^(?:uma?|an?|one)$/i.test(one));
  const numbers = (sure.length ? sure : said).map((one) => numberIn(one, lang));
  if (kind === 'key') {
    const named = has(line, KEY[lang].replace(pt ? '(maior|menor))?' : '(major|minor))?', pt ? '(maior|menor))' : '(major|minor))'));
    const signs = has(line, pt ? `(${n}) (sustenidos?|bem[oó]is|bemol)` : `(${n}|an?) (sharps?|flats?)`);
    if (!named && !signs && has(line, pt ? 'sem (?:nenhum )?(?:sustenidos?|bemol|bem[oó]is|acidentes?|nada)|limp[ao]' : 'no (?:sharps?|flats?|accidentals)|without (?:any )?(?:sharps?|flats?)|clean')) return `@key:0${here}`;
    // ("em sol": a major one)
    const plain = named ?? (signs ? null : has(line, pt ? `(?:em|pra|para|tom de|armadura de) ${KEY.pt}` : `(?:in|to|key of) ${KEY.en}`));
    if (plain) {
      const fifths = fifthsOf(plain, 1);
      return fifths === null ? '@cannot:key' : `@key:${fifths}${here}`;
    }
    const many = signs ? numberIn(signs[1], lang) : 0;
    return many > 0 && many <= 7 ? `@key:${/^s/i.test(signs![2]) ? many : -many}${here}` : null;
  }
  if (kind === 'time') {
    const two = /(?<!\d)(\d{1,2}) ?[/xX-] ?(\d{1,2})(?!\d)/.exec(line) ?? has(line, `(${n})(?: (?:por|barra|sobre|x|over|by|slash) |[ -])(${n}${pt ? '' : '|quarters?|half'})`);
    const [over, under] = two ? [numberIn(two[1], lang), /^quarter/i.test(two[2]) ? 4 : /^half/i.test(two[2]) ? 2 : numberIn(two[2], lang)] : [numbers.find((one) => one > 1) ?? 0, 4];
    if (over) return TIMES.includes(`${over}/${under}`) ? `@time:${over}/${under}${here}` : '@cannot:time';
    const kindOf = has(line, pt ? '(valsa|ternário)|(marcha|binário)|(quaternário|comum)' : '(waltz)|(march)|(common)');
    return kindOf ? `@time:${kindOf[1] ? '3/4' : kindOf[2] ? '2/4' : '4/4'}${here}` : null;
  }
  if (kind === 'tempo_is' || kind === 'faster' || kind === 'slower') {
    const bpm = numbers.findLast((one) => one >= 20 && one <= 400);
    if (bpm) return `@tempo:${bpm}${here}`;
    const name = NAMES.find(([word]) => word.test(line))?.[1];
    if (name) return `@tempo:${name}${here}`;
    // ("tá muito rápido, marca pra ficar mais devagar": what it is to be, not what it is)
    const slower = has(line, pt ? 'mais (?:lent|devagar|calm|tranquil|arrastad)\\p{L}*|desaceler\\p{L}*|segura|freia|(?:tá|está|muito) (?:rápid|corrid|aceler|depressa)\\p{L}*' : 'slower|slow(?: \\w+)? down|(?:too|so) (?:fast|quick|rushed)|calmer|ease up|easier');
    const faster = has(line, pt ? 'mais (?:rápid|ligeir|depressa|animad|aceler|agit)\\p{L}*|(?<!des)aceler\\p{L}*|(?:tá|está|muito) (?:lent|devagar|arrastad|parad)\\p{L}*' : 'faster|speed(?: \\w+)? up|quicker|(?:too|so) slow|pick(?: \\w+)? up|livelier|drag\\w*');
    if (kind === 'tempo_is' && !slower && !faster) return null;
    return `@tempo:${slower && !faster ? '-' : faster && !slower ? '+' : kind === 'slower' ? '-' : '+'}${here}`;
  }
  if (kind === 'measures') {
    if (has(line, pt ? 'par' : 'couple|pair')) return '@measures:2';
    const many = numbers.find((one) => one > 0 && one <= 200) ?? 0;
    const some = has(line, pt ? 'compassos|medidas' : 'measures|bars');
    return `@measures:${many > 1 ? many : some ? 4 : 1}`;
  }
  if (kind in LOUDNESS) {
    const word = has(line, pt ? '(?:um |em |de )(forte|piano)' : '(?:an? |in |to |at )(forte|piano)')?.[1].toLowerCase()[0];
    return `@dynamic:${dynamicIn(line, lang)?.dynamic ?? word ?? LOUDNESS[kind]}`;
  }
  return null;
}

/** A dynamic by its name, for the note just written or the first of those said with it. */
export function dynamicIn(line: string, lang: VoiceLang): { dynamic: string; rest: string } | null {
  const pt = lang === 'pt';
  const plain: [RegExp, string][] = [
    [/pianis?sis?simo|pianíssíssimo/iu, 'ppp'], [/fortis?sis?simo|fortissíssimo/iu, 'fff'],
    [/pian[ií]ssimo/iu, 'pp'], [/fort[ií]ssimo/iu, 'ff'], [/me[zt]?[zs]+o[ -]?pianos?/iu, 'mp'], [/me[zt]?[zs]+o[ -]?forte/iu, 'mf'], [/meio[ -]?forte/iu, 'mf'], [/meio[ -]?piano/iu, 'mp'], [/sfor[zc]ando/iu, 'sfz'], [/pianinho/iu, 'p'], [/fort(?:ezão|ão|issimão)/iu, 'f'],
  ];
  const cut = (found: RegExpExecArray): string => `${line.slice(0, found.index)} ${line.slice(found.index + found[0].length)}`.replace(/\s+/g, ' ').trim();
  const lead = pt ? '(?:(?:com|em|n?um|uma|a|o|de|dinâmica|põe|coloca|bota|aqui|toca\\p{L}*|bem) )*' : '(?:(?:with|in|an?|the|at|dynamics?|put|add|play|make it|here) )*';
  for (const [name, dynamic] of plain) {
    const found = new RegExp(`(?<!\\p{L})${lead}(?:${name.source})(?!\\p{L})(?: aqui| here)?`, 'iu').exec(line);
    if (found) return { dynamic, rest: cut(found) };
  }
  // ("piano" is the instrument too, and "forte" a way to speak of anything)
  const found = has(line, pt
    ? '(?:com |em |põe |coloca |bota )?(?:uma |a )?dinâmica (?:de |é |em |vai ser )?(forte|piano)|(?:põe|coloca|bota|quero|com) um (forte|piano) (?:aqui|nes[st]a nota|nes[st]e|nela)|(?:põe|ponha|coloc\\p{L}*|bot[ae]|quero|marc\\p{L}*|marque|mand[ae]|us[ae]|precis\\p{L}*|com) (?:de )?um (forte)(?! \\p{L}+(?:o|e|al|a)(?!\\p{L}))|(?:toca|começa|tocar|começando) (?:em |bem )?(forte)|em (forte)(?: aqui)?|(?:sinal|indicação|marca|marcação|dinâmica) (?:de |d[eo] )?(forte|piano|suave)'
    : '(?:with |in |put |add )?(?:an? |the )?dynamics? (?:of |is |to )?(forte|piano)|(?:put|add|with|i want|mark|need) an? (forte|piano) (?:here|on (?:it|that|this)|mark\\w*|dynamic|sign)|(?:put|add|mark|need) an? (forte)|(?:play|start|begin)(?: it| this)? (?:in )?(forte)|in (forte)');
  return found ? { dynamic: found.slice(1).find(Boolean)!.toLowerCase()[0].replace('s', 'p'), rest: cut(found) } : null;
}

/** How loud it is to be, by any other word ("faz essa parte bem suave", "make this section pretty quiet"): only for a phrase with nothing else in it. */
export function loudness(line: string, lang: VoiceLang): string | null {
  const pt = lang === 'pt';
  if (line.split(' ').length > 14) return null;
  const where = has(line, pt ? 'aqui|trecho|parte|seção|passagem|frase|compasso|refrão|final|começo|toc\\p{L}*|dinâmica|volume' : 'here|section|part|passage|phrase|bars?|measures?|chorus|ending|intro|verse|bit|dynamics?|volume|play\\w*|sing');
  if (!where) return null;
  if (has(line, pt ? 'piano' : 'piano') && has(line, pt ? 'suave|suavemente|baixinho|fraquinho|delicad[oa]|macio' : 'soft|softly|quiet|quietly|gentle|gently')) return 'p';
  // ("it should really be a bit louder")
  const very = !has(line, pt ? 'um pou\\p{L}*' : '(?:a|just a) (?:bit|little|touch|tad)') && has(line, pt ? 'muito|super|bem|bastante|o mais' : 'very|super|really|extra|as \\w+ as');
  const half = has(line, pt ? 'meio|mais ou menos|médio|moderadamente' : 'medium|moderately|fairly|kind of|kinda|sort of');
  if (has(line, pt ? 'suave|suavemente|baixinho|fraquinho|delicad[oa]|delicadamente' : 'soft|softly|softer|quiet|quietly|quieter|gentle|gently|gentler')) return half ? 'mp' : very ? 'pp' : 'p';
  if (has(line, pt ? 'com força|bem forte|mais volume|volume mais alto|(?:toc\\p{L}*|parte|trecho|aqui|frase|refrão)(?: \\p{L}+){0,3}? forte' : 'loud|loudly|louder|strong|stronger|powerful')) return half ? 'mf' : very ? 'ff' : 'f';
  return null;
}

/** What one may well ask for and the voice does not do yet, each with the name the band gives it (texts.ts). */
const NOT_YET: Record<VoiceLang, [string, string][]> = {
  pt: [
    ['crescendo|decrescendo|diminuendo', 'hairpin'], ['ritornelos?|barra de repetição|casa (?:um|dois|1|2)|da capo|dal segno|coda', 'repeat'],
    ['(?:a |uma )?letra (?:da|de|na|para|pra|nova)|escrev\\p{L}* a letra', 'lyrics'], ['cifras?', 'chords'], ['título|nome da (?:música|partitura)|compositor', 'title'],
    ['transp[oõ]\\p{L}*', 'transpose'], ['trinados?|trêmulos?|mordentes?|grupetos?|arpejos?|glissandos?|apogiaturas?', 'ornament'], ['pedal', 'pedal'],
    ['(?:apag|tir|remov|delet|exclu)\\p{L}* (?:(?:o|os|es[st]e|esses|um|dois|três|quatro) )*(?:últimos? |primeiros? )?compassos?', 'removeMeasure'],
    ['export\\p{L}*|imprim\\p{L}*|salv[ae]\\p{L}*|pdf', 'file'],
  ],
  en: [
    ['crescendo|decrescendo|diminuendo|hairpin', 'hairpin'], ['repeat (?:sign|bar|barline)|(?:first|second) ending|da capo|dal segno|coda', 'repeat'],
    ['lyrics?', 'lyrics'], ['chord symbols?', 'chords'], ['title|composer', 'title'], ['transpos\\w*', 'transpose'],
    ['trills?|tremolos?|mordents?|arpeggios?|glissandos?|grace notes?', 'ornament'], ['pedal', 'pedal'],
    ['(?:delete|erase|remove|get rid of) (?:(?:the|this|that|these|those|last|first|two|three|four) )*(?:measures?|bars?)', 'removeMeasure'], ['export|print|save|pdf', 'file'],
  ],
};
/** That something known was asked for that the voice does not do: "@cannot:hairpin". Only for a short phrase: in a long one the word may be talk. */
export function notYet(line: string, lang: VoiceLang): string | null {
  if (line.split(' ').length > 12) return null;
  const found = NOT_YET[lang].find(([words]) => has(line, words));
  return found ? `@cannot:${found[1]}` : null;
}
