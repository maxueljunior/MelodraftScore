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

/** A script for the score (main.ts's askScore): the tempo at a time of it, a new mark or the one there changed, in one step to undo. */
export function tempoAt(text: string, quarters: number, tick: number): string {
  const number = /^\d/.test(text);
  return `
curScore.startCmd('Add tempo marking');
const cursor = curScore.newCursor();
cursor.rewindToTick(${tick});
const there = cursor.segment && [...cursor.segment.annotations].find((one) => one.type === Element.TEMPO_TEXT);
const tempo = there || newElement(Element.TEMPO_TEXT);
tempo.text = ${JSON.stringify(number ? `<sym>metNoteQuarterUp</sym> = ${text}` : text)};
if (!there) cursor.add(tempo);
tempo.tempo = ${quarters / 60};
tempo.tempoFollowText = ${number};
curScore.endCmd();
out.value = !!cursor.segment;`;
}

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
  pt: '(?:adicion|acrescent|coloc|coloqu|aument|bot|cri|inser|inclu|ger)\\p{L}*|põe|ponha|quero|queria|preciso(?: de)?|dá|falta[m]?|mais',
  en: 'add|put|insert|append|create|give me|i need|i want|another|(?:\\w+ )?more|extra',
};

/** Whether a phrase may be about the score: its notes' names are then not notes to write while it is said. */
export const MAY_BE_SCORE: Record<VoiceLang, string> = {
  pt: 'armadura|tonalidade|tom (?:de|em|é|está|pra|para)|(?:música|partitura|peça|canção) (?:é|está|tá|vai ser|fica|seja|vai) (?:em|estar em)|andamento|metrônomo|bpm|batidas|fórmula|dinâmica|modul\\p{L}*',
  en: 'key|tempo|bpm|beats per minute|time signature|signature|dynamics?|modulat\\w*|metronome|(?:piece|song|score|music) (?:is|in)',
};

/** What is asked of the score itself: "@measures:4", "@key:-2", "@time:3/4", "@tempo:120", "@tempo:Allegro", "@dynamic:mf"; with ":here" at
 *  its end when it goes from where the notes are going on. Null when the phrase is not about it. */
export function ofScore(line: string, lang: VoiceLang): string[] | null {
  const pt = lang === 'pt';
  const all = line.split(' ').length;
  const here = has(line, HERE[lang]) ? ':here' : '';
  const n = NUMBER[lang];
  if (has(line, pt ? 'acorde|escala|arpejo' : 'chord|scale|arpeggio')) return null;

  // The key
  const named = has(line, pt
    ? `(?:armadura|tonalidade|tom)(?: (?:da música|da partitura|d[ao] peça))?(?: (?:de|em|é|está|pra|para|pro|vai ser|fica|seja|agora|então|a|o))* ${KEY.pt}`
    : `key(?: signature)?(?: (?:of|to|is|in|should|be|will|the|now|a|an))* ${KEY.en}`)
    ?? has(line, pt ? `(?:música|partitura|peça|canção)(?: \\p{L}+)? (?:é|está|tá|vai ser|vai estar|fica|seja)(?: tod[ao])? em ${KEY.pt}` : `(?:piece|song|score|music)(?: \\w+)? (?:is|be|goes)(?: all)? in ${KEY.en}`)
    ?? (all < 9 ? has(line, pt ? `(?:mud[aeo]\\p{L}*|pass[ae]\\p{L}*|modul\\p{L}*|agora|estamos|tá|está|é) (?:pra|para|pro|em) (?=\\p{L}+ (?:(?:sustenido|bemol) )?(?:maior|menor))${KEY.pt}` : `(?:chang\\w*|switch\\w*|modulat\\w*|go|it's|it is|we're|we are) (?:to|into|in) (?=\\w(?:[ -](?:sharp|flat))? (?:major|minor))${KEY.en}`) : null)
    ?? has(line, pt ? `${KEY.pt.replace('(maior|menor))?', '(maior|menor))')} (?:na|de) (?:armadura|clave)` : `${KEY.en.replace('(major|minor))?', '(major|minor))')} key(?: signature)?`);
  if (named) {
    const fifths = fifthsOf(named, 1);
    return [fifths === null ? '@cannot:key' : `@key:${fifths}${here}`];
  }
  const signs = has(line, pt ? `armadura.* (${n}) (sustenidos?|bem[oó]is|bemol)` : `(?:key signature|key).* (?:with|of|has) (${n}) (sharps?|flats?)`)
    ?? has(line, pt ? `(${n}) (sustenidos?|bem[oó]is|bemol) na (?:armadura|clave)` : `(${n}) (sharps?|flats?) in the key(?: signature)?`);
  if (signs) {
    const many = numberIn(signs[1], lang);
    if (many > 0 && many <= 7) return [`@key:${/^s/i.test(signs[2]) ? many : -many}${here}`];
  }
  if (has(line, pt ? 'armadura (?:vazia|limpa|sem (?:nada|acidentes?))|sem (?:armadura|acidentes na clave)' : 'no (?:key signature|sharps or flats)|(?:empty|open) key(?: signature)?')) return [`@key:0${here}`];

  // The time signature
  const about = has(line, pt ? 'compassos?|fórmula|métrica|assinatura|ritmo|tempo' : 'time|signature|meter|metre|measures?');
  const time = has(line, pt ? `(${n}) (?:por|barra|sobre|x) (${n})` : `(${n}) (?:over|by|slash) (${n})`) ?? /(?<!\d)(\d{1,2}) ?[/xX] ?(\d{1,2})(?!\d)/.exec(line)
    ?? (pt ? null : has(line, `(${n})[ -](four|eight|quarter|two|half)(?: time)?`));
  if (time && (about || all < 5)) {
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
  const beats = has(line, pt
    ? `(?:andamento|velocidade|metrônomo|bpm)(?: \\p{L}+){0,4}? (${n})|(${n}) (?:bpm|batidas(?: por minuto)?|b p m)|(?:semínima|tempo)(?: é)? (?:igual a|a|em|de|para|pra|pro) (${n})(?! (?:tempos?|notas?|compassos?))|(?:mud[ae]\\p{L}*|coloc\\p{L}*|põe|deixa) (?:o )?tempo (?:em|para|pra|a|de) (${n})`
    : `(?:tempo|speed|metronome|bpm)(?: \\w+){0,4}? (${n})|(${n}) (?:bpm|beats (?:per|a) minute|b p m)|quarter(?: note)? (?:equals|is|=) (${n})`);
  if (beats) {
    const bpm = numberIn(beats.slice(1).find(Boolean)!, lang);
    // ("de dois tempos" is a length, not a tempo)
    if (bpm >= 20) return [bpm <= 400 ? `@tempo:${bpm}${here}` : '@cannot:tempo'];
  }
  const called = has(line, Object.keys(TEMPOS).filter((one) => !['Grave', 'Largo', 'Lento'].includes(one)).join('|'))
    ?? (has(line, pt ? 'andamento|tempo' : 'tempo') ? has(line, 'grave|largo|lento') : null);
  if (called && all < 10) return [`@tempo:${called[0][0].toUpperCase()}${called[0].slice(1).toLowerCase()}${here}`];

  // More measures, at the end of the score
  const more = has(line, pt
    ? `(?:${ADD.pt})(?: (?:mais|aí|a|pra mim|para mim|outros?|uns))* (?:(${n}) )?(?:outros? |novos? )?compassos?(?! (?:${n}|inteir|todo|de (?:pausa|silêncio)|seguinte|anterior|número)(?!\\p{L}))`
    : `(?:${ADD.en})(?: (?:me|more|another|some))* (?:(${n}) )?(?:more |new |empty |extra )?(?:measures?|bars?)(?! (?:${n}|rest|number|of rest))`);
  if (more && !has(line, pt ? 'próximo|últim[oa]|primeiro|es[st]e|naquele|no compasso|do compasso|ao compasso|compasso inteiro' : 'next|last|first|this|that|in (?:measure|bar)|whole|full')) {
    const many = more[1] ? numberIn(more[1], lang) : /s$/i.test(more[0]) ? 4 : 1;
    if (many >= 1 && many <= 200) return [`@measures:${many}`];
  }
  // (or the measure's "apaga" would take back what was said last)
  const without = NOT_YET[lang].find(([, what]) => what === 'removeMeasure')!;
  return all < 10 && has(line, without[0]) ? ['@cannot:removeMeasure'] : null;
}

/** A dynamic by its name, for the note just written or the first of those said with it. */
export function dynamicIn(line: string, lang: VoiceLang): { dynamic: string; rest: string } | null {
  const pt = lang === 'pt';
  const plain: [RegExp, string][] = [
    [/pianis?sis?simo|pianíssíssimo/iu, 'ppp'], [/fortis?sis?simo|fortissíssimo/iu, 'fff'],
    [/pian[ií]ssimo/iu, 'pp'], [/fort[ií]ssimo/iu, 'ff'], [/me[zt]?[zs]+o[ -]?pianos?/iu, 'mp'], [/me[zt]?[zs]+o[ -]?forte/iu, 'mf'], [/meio forte/iu, 'mf'], [/meio piano/iu, 'mp'], [/sfor[zc]ando/iu, 'sfz'],
  ];
  const cut = (found: RegExpExecArray): string => `${line.slice(0, found.index)} ${line.slice(found.index + found[0].length)}`.replace(/\s+/g, ' ').trim();
  const lead = pt ? '(?:(?:com|em|n?um|uma|a|o|de|dinâmica|põe|coloca|bota|aqui|toca\\p{L}*|bem) )*' : '(?:(?:with|in|an?|the|at|dynamics?|put|add|play|make it|here) )*';
  for (const [name, dynamic] of plain) {
    const found = new RegExp(`(?<!\\p{L})${lead}(?:${name.source})(?!\\p{L})(?: aqui| here)?`, 'iu').exec(line);
    if (found) return { dynamic, rest: cut(found) };
  }
  // ("piano" is the instrument too, and "forte" a way to speak of anything)
  const found = has(line, pt
    ? '(?:com |em |põe |coloca |bota )?(?:uma |a )?dinâmica (?:de |é |em |vai ser )?(forte|piano)|(?:põe|coloca|bota|quero|com) um (forte|piano) (?:aqui|nes[st]a nota|nes[st]e|nela)|(?:toca|começa|tocar|começando) (?:em |bem )?(forte)|em (forte)(?: aqui)?'
    : '(?:with |in |put |add )?(?:an? |the )?dynamics? (?:of |is |to )?(forte|piano)|(?:put|add|with|i want) an? (forte|piano) (?:here|on (?:it|that|this))|(?:play|start|begin)(?: it| this)? (?:in )?(forte)|in (forte)');
  return found ? { dynamic: found.slice(1).find(Boolean)!.toLowerCase()[0], rest: cut(found) } : null;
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
