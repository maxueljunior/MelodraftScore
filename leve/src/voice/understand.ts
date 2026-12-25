// Item L26 (writing notes by voice): from the words heard to what to write, as events (tools/leve/voz/frases.mjs says how
// they are written). It takes the phrase in any order ("semínima sol", "sol semínima", "um sol de um tempo"), leaves
// out the filler, and answers [] for what is not music: a phrase is written only when nearly all of it is music.
//
// Also imported by the Node tools in tools/leve/voz/, which measure this very code: only erasable TypeScript here.
import type { VoiceLang } from './grammar.ts';
import { INSTRUMENTS } from './instruments.ts';

type Table<T> = Record<VoiceLang, Record<string, T>>;
type Words = Record<VoiceLang, Set<string>>;
type Rules<T> = Record<VoiceLang, [RegExp, T][]>;

/** A word's part in the phrase. */
interface Item {
  note?: string;
  acc?: string;
  weak?: boolean;
  dur?: string;
  /** A duration said of one note ("mínima", not "mínimas"). */
  one?: boolean;
  dot?: boolean;
  beats?: number;
  chord?: boolean;
  /** Of a chord by its name: "dó maior". */
  quality?: 'major' | 'minor';
  /** How many notes share the time: 3 of a triplet. */
  tuplet?: number;
  /** An articulation: s(taccato), t(enuto), a(ccent), m(arcato); of a note, all that is on it, with "=" for one tied to the note
   *  before it, and "(" and ")" where a slur begins and ends. */
  marks?: string;
  /** Said of the notes before it, not of the last one ("em staccato", "acentuadas"). */
  many?: boolean;
  /** "ligada": a tie, or a slur. */
  link?: boolean;
  /** A duration that belongs to the note before it. */
  after?: boolean;
  /** A rest whose duration has not come yet. */
  open?: boolean;
  /** The octave said of it: a number, or one over (">") or under ("<") the one the notes go to. */
  octave?: string;
  /** What changes with it for the notes from then on: the octave, the voice, the hand, the instrument (their events). */
  change?: string[];
  /** A length for the notes from now on, not for the ones before it. */
  onward?: boolean;
}

export const NOTE: Table<string> = {
  pt: { dó: 'C', do: 'C', ré: 'D', re: 'D', mi: 'E', fá: 'F', fa: 'F', sol: 'G', lá: 'A', la: 'A', si: 'B' },
  en: { c: 'C', d: 'D', e: 'E', f: 'F', g: 'G', a: 'A', b: 'B', see: 'C', sea: 'C', be: 'B', gee: 'G' },
};
/** Heard as a note only next to other music: in a sentence they are nearly always something else. */
const WEAK: Words = { pt: new Set(['do', 're', 'la', 'fa']), en: new Set(['a', 'see', 'sea', 'be', 'gee']) };
export const ACC: Table<string> = {
  pt: { sustenido: '#', bemol: 'b', natural: 'n', bequadro: 'n' },
  en: { sharp: '#', flat: 'b', natural: 'n' },
};
export const DUR: Table<string> = {
  pt: { semibreve: '1', mínima: '2', mínimas: '2', semínima: '4', semínimas: '4', colcheia: '8', colcheias: '8', semicolcheia: '16', semicolcheias: '16', semibreves: '1', fusa: '32', fusas: '32', semifusa: '64', semifusas: '64' },
  en: { whole: '1', half: '2', halves: '2', quarter: '4', quarters: '4', eighth: '8', eighths: '8', sixteenth: '16', sixteenths: '16', 'thirty-second': '32', 'sixty-fourth': '64' },
};
export const NUM: Table<number> = {
  pt: { um: 1, uma: 1, dois: 2, duas: 2, três: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12, vinte: 20, meio: 0.5 },
  en: { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, twenty: 20 },
};
/** The number of a measure: "dezesseis", "vinte e um", "twenty one", "120". */
const TEENS: Record<VoiceLang, string[]> = {
  pt: ['treze', 'quatorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove'],
  en: ['thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'],
};
const TENS: Record<VoiceLang, string[]> = {
  pt: ['vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa'],
  en: ['twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'],
};
export function measureOf([first = '', ...more]: string[], lang: VoiceLang): number | null {
  const tens = TENS[lang].indexOf(first);
  if (tens >= 0) {
    const [unit, over] = more[0] === 'e' ? more.slice(1) : more;
    const units = unit ? NUM[lang][unit] : 0;
    return over || !(units < 10) ? null : 10 * (tens + 2) + units;
  }
  if (more.length) return null;
  const number = first === 'catorze' ? 14 : /^\d+$/.test(first) ? Number(first) : TEENS[lang].includes(first) ? 13 + TEENS[lang].indexOf(first) : NUM[lang][first];
  return number >= 1 ? number : null;
}
export const ORD: Table<number> = {
  pt: { primeira: 1, segunda: 2, terceira: 3, quarta: 4, quinta: 5, sexta: 6, sétima: 7 },
  en: { first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7 },
};
/** Beats to a duration: a beat is a quarter. */
export const BEATS: Record<number, string> = { 0.5: '8', 1: '4', 1.5: '4.', 2: '2', 3: '2.', 4: '1' };
const BEAT: Words = { pt: new Set(['tempo', 'tempos']), en: new Set(['beat', 'beats']) };
const DOT: Words = { pt: new Set(['pontuada', 'pontuado', 'ponto']), en: new Set(['dotted']) };
const REST: Words = { pt: new Set(['pausa', 'silêncio']), en: new Set(['rest']) };
const CHORD: Words = { pt: new Set(['acorde']), en: new Set(['chord']) };
export const TUPLET: Table<number> = {
  pt: { tercina: 3, tercinas: 3, duína: 2, quintina: 5, sextina: 6 },
  en: { triplet: 3, triplets: 3, duplet: 2, quintuplet: 5, sextuplet: 6 },
};
const DOUBLE: Words = { pt: new Set(['dobrado', 'duplo']), en: new Set(['double']) };
export const MARK: Table<string> = {
  pt: { staccato: 's', tenuto: 't', marcato: 'm', acento: 'a', acentuado: 'a', acentuada: 'a', acentuados: 'a', acentuadas: 'a' },
  en: { staccato: 's', tenuto: 't', marcato: 'm', accent: 'a', accents: 'a', accented: 'a' },
};
const LINK: Words = { pt: new Set(['ligado', 'ligada', 'ligados', 'ligadas', 'ligadura']), en: new Set(['tied', 'slurred', 'slur']) };
export const QUALITY: Table<'major' | 'minor'> = { pt: { maior: 'major', menor: 'minor' }, en: { major: 'major', minor: 'minor' } };
const FILLER: Words = {
  pt: new Set('hum é e aí agora depois então vem começa bota põe coloca escreve mais outro outra isso esse aqui comece com de da em no na o a os as um uma pro para pra ser quero usa faz nota notas figura com ao'.split(' ')),
  en: new Set('um uh and now then start with put make it one more another there here for to the an a of note notes that was is use with together'.split(' ')),
};
/** The words that join two heard as apart, and what the general recognizers write in place of ours (seen in the tuning phrases). */
const JOIN: Rules<string> = {
  pt: [
    [/\b(sem mínima|semibre mínima|semênima|seminima)(?!\p{L})/gu, 'semínima'],
    [/((?:colcheia|semínima|mínima)s?) só (?:ir|e) lá(?!\p{L})/gu, '$1 sol e lá'],
    [/\brepete se (com o passo|compasso)\b/g, 'repete esse compasso'],
    [/^((?:não )?(?:era )?)mínima (?=oitava (?:acima|abaixo)\b)/, '$1mi uma '],
    [/\bcocheia(s?)\b/g, 'colcheia$1'], [/\bsostenido\b/g, 'sustenido'], [/\bsemi breve\b/g, 'semibreve'], [/\bsemi (colcheias?)\b/g, 'semi$1'], [/\b(?:(?:ter|três|terça) )?sina\b/g, 'tercina'], [/\b(dó|ré|mi|fá|sol|lá|si|sustenido|bemol) é (?=(?:dó|ré|mi|fá|sol|lá|si)\b)/g, '$1 ré '], [/\bquer dizer\b/g, 'digo'], [/\bna verdade\b/g, 'digo']],
  en: [[/\baccord with\b/g, 'a chord with'], [/^lay from here$/, 'play from here'], [/\bi mean\b/g, 'sorry'], [/\bhalf a beat\b/g, 'half-beat'], [/\bin (?=octave (?:up|down|higher|lower)\b)/g, 'an '], [/\beight notes\b/g, 'eighth notes']],
};

const DIGITS: Record<VoiceLang, Record<number, string>> = {
  pt: { 1: 'um', 2: 'dois', 3: 'três', 4: 'quatro', 5: 'cinco', 6: 'seis', 7: 'sete', 8: 'oito', 9: 'nove', 10: 'dez', 11: 'onze', 12: 'doze', 20: 'vinte' },
  en: { 1: 'one', 2: 'two', 3: 'three', 4: 'four', 5: 'five', 6: 'six', 7: 'seven', 8: 'eight', 9: 'nine', 10: 'ten', 11: 'eleven', 12: 'twelve', 20: 'twenty' },
};
/** A general recognizer writes "8th note C-D-E, Bb": the same in words. */
const written = (text: string, lang: VoiceLang): string =>
  text
    .replace(/\b([A-G])b\b/g, '$1 flat')
    .replace(/\b([A-G])#/g, '$1 sharp')
    .replace(/\b[A-G]{2,}\b/g, (run) => [...run].join(' '))
    .replace(/\b1\/4\b/g, 'quarter').replace(/\b1\/8(th)?\b|\b8th\b/g, 'eighth').replace(/\b1\/16(th)?\b|\b16th\b/g, 'sixteenth').replace(/\b1\/2\b/g, 'half')
    .replace(/\b(?:1\/32(?:nd)?|32nds?|thirty[- ]seconds?)\b/g, 'thirty_second').replace(/\b(?:1\/64(?:th)?|64ths?|sixty[- ]fourths?)\b/g, 'sixty_fourth')
    .replace(/(?<=[\p{L}\d])-(?=[\p{L}\d])/gu, ' ')
    .replace(/\b\d+\b/g, (n) => DIGITS[lang][Number(n)] ?? n)
    .replace(/(thirty|sixty)_/g, '$1-');

const COMMANDS: Rules<string> = {
  pt: [
    [/^(não )?(apaga|desfaz|tira|apagar|desfazer)( isso| esse| tudo)?$/, '@undo'],
    [/^repete( isso| esse| o)?( compasso)?$/, '@repeat'],
    [/^(de novo|mais uma vez)$/, '@repeat'],
    [/^(toca|tocar)( isso| a partitura| a música)?$/, '@start'],
    [/^(toca|tocar)( desde| a partir)?( daqui| aqui)$/, '@play'],
    [/^espera( aí)?$/, '@wait'],
    [/^continua$/, '@go'],
    [/^(não )?(apaga|tira) (a última( nota)?|o último)$/, '@drop'],
    [/^(liga|ligadura)( de expressão)?( isso| tudo| (as|essas) notas)?$/, '@marks:()'],
    [/^(prolonga( isso| (a|essa)( nota)?)?|ligadura de prolongamento)$/, '@marks:='],
    [/^inverte a haste$/, '@flip'],
    [/^((vai |volta )?(pro |para o |no )?)?(próximo compasso|compasso seguinte)$/, '@goto:+'],
    [/^((vai |volta )?(pro |para o |no )?)?compasso anterior$/, '@goto:-'],
    [/^(vai |volta )?(pro |para o |no )(começo|início)$/, '@goto:1'],
    [/^(não )?(era )?(sobe )?(uma )?oitava( acima)?$/, '@up'],
    [/^(não )?(era )?(desce uma oitava|(desce )?(uma )?oitava abaixo)$/, '@down'],
  ],
  en: [
    [/^(no )?(delete|undo|scratch)( that| it)?$/, '@undo'],
    [/^repeat( this| that| the)?( measure| bar)?$/, '@repeat'],
    [/^again$/, '@repeat'],
    [/^play( it| that| the score| the music| the song| the tune)?$/, '@start'],
    [/^play( from)? here$/, '@play'],
    [/^wait$/, '@wait'],
    [/^continue$/, '@go'],
    [/^delete the last( note| one)$/, '@drop'],
    [/^slur( it| that| them| this| (those|these)( notes)?)?$/, '@marks:()'],
    [/^tie( it| that| them| this| (those|these)( notes)?)?$/, '@marks:='],
    [/^flip( it)?( the stem)?$/, '@flip'],
    [/^((go )?(back )?to )?(the )?next (measure|bar)$/, '@goto:+'],
    [/^((go )?(back )?to )?(the )?previous (measure|bar)$/, '@goto:-'],
    [/^((go )?(back )?to )(the )?(beginning|start)$/, '@goto:1'],
    [/^(no )?(it )?(was )?(up an octave|(an )?octave (up|higher))$/, '@up'],
    [/^(no )?(it )?(was )?(down an octave|(an )?octave (down|lower))$/, '@down'],
  ],
};
const GOTO = {
  pt: /^(?:vai |volta |ir |voltar )?(?:pro |para o |no |do |o )?compasso (\S+(?: e \S+)?)$/,
  en: /^(?:go |go back |back )?(?:to )?(?:the )?(?:measure|bar) (\S+(?: \S+)?)$/,
};
/** "Oitava cinco", "na oitava do dó cinco", "quinta oitava", "muda para o dó cinco": where the notes go from now on, and what else is said. */
const WAY = {
  pt: '(?:(?:hum|então|agora|depois|aí|bota|põe|coloca|escreve|começa|vai|volta|muda|troca|sobe|desce) )*',
  en: '(?:(?:um|okay|so|then|now|next|put|write|go|back|start) )*',
};
const PLACE: Record<VoiceLang, RegExp[]> = {
  pt: [
    new RegExp(`^${WAY.pt}(?:(?:para a|pra|na) )?oitava (?:do dó )?(\\S+)(?: do dó)?(?: (.+))?$`),
    new RegExp(`^${WAY.pt}(?:(?:para a|pra|na) )?(${Object.keys(ORD.pt).join('|')}) oitava(?: (.+))?$`),
    new RegExp(`^${WAY.pt}(?:para o|pro) dó (\\S+)(?: (.+))?$`),
    // (the name of an octave is its C's: "dó quatro, dó ré mi")
    new RegExp(`^${WAY.pt}dó (\\S+)(?: (dó.*))?$`),
  ],
  en: [
    new RegExp(`^${WAY.en}(?:(?:to|in|to the|in the) )?octave (\\S+)(?: (.+))?$`),
    new RegExp(`^${WAY.en}(?:(?:to|in|to the|in the) )?(${Object.keys(ORD.en).join('|')}) octave(?: (.+))?$`),
    new RegExp(`^${WAY.en}(middle) c octave(?: (.+))?$`),
    new RegExp(`^${WAY.en}c (\\S+)(?: (c\\b.*))?$`),
    new RegExp(`^${WAY.en}(middle) c(?: (c\\b.*))?$`),
  ],
};
/** What the octave of the middle C is called: in Brazil it is the third ("dó 3"); in English the fourth, as in MuseScore. The events have
 *  MuseScore's number in both. */
const MIDDLE: Record<VoiceLang, number> = { pt: 3, en: 4 };
/** An octave's number as it is said, from MuseScore's. */
export const octaveSaid = (octave: number, lang: VoiceLang): number => octave - 4 + MIDDLE[lang];
export const octaveMeant = (said: number, lang: VoiceLang): number => said + 4 - MIDDLE[lang];
const octaveOf = (word: string, lang: VoiceLang): number | null => {
  if (word === 'central' || word === 'middle') return 4;
  const said = ORD[lang][word] ?? NUM[lang][word];
  return said >= 1 && said <= 7 ? octaveMeant(said, lang) : null;
};
const SIDES: Record<string, string> = { acima: '>', abaixo: '<', agudo: '>', aguda: '>', grave: '<', cima: '>', baixo: '<', up: '>', higher: '>', high: '>', down: '<', lower: '<', low: '<' };

/** The voice, and the staff of a piano's hand, the notes go to from now on. */
const PART: Record<VoiceLang, RegExp> = {
  pt: new RegExp(`^(?:(?:vai|volta|muda|troca) )?(?:(?:para a|pra|na) )?(?:voz (um|dois|três|quatro)|(${Object.keys(ORD.pt).slice(0, 4).join('|')}) voz|mão (esquerda|direita)|clave de (fá|sol))(?= |$)`),
  en: new RegExp(`^(?:(?:go|back|switch) )*(?:(?:to the|to|in the|in|the) )?(?:voice (one|two|three|four)|(${Object.keys(ORD.en).slice(0, 4).join('|')}) voice|(left|right) hand|(bass|treble) clef)(?= |$)`),
};
const partOf = ([, number, order, hand, clef]: RegExpExecArray, lang: VoiceLang): string =>
  number || order ? `@voice:${NUM[lang][number] ?? ORD[lang][order]}` : `@staff:${/^(?:esquerda|left|fá|bass)$/.test(hand ?? clef) ? 'low' : 'high'}`;

/** The instrument the notes go to from now on: "vai para o oboé", "segundo violino", "violino dois", "próximo instrumento", "instrumento
 *  dois". (A number is of the notes when they are counted: "flauta, três colcheias".) */
export const INSTRUMENT: Record<VoiceLang, RegExp> = {
  pt: new RegExp(
    `^(?:(?:vai|volta|muda|troca) )?(?:(?:para [oa]s?|pr[oa]s?|n[oa]s?|ao|[oa]s?) )?(?:(?:(primeir|segund|terceir|quart)[oa] )?(${Object.keys(INSTRUMENTS.pt).join('|')})(?: (um|dois|três|quatro)(?! (?:mínim|semínim|colcheia|semicolcheia|semibreve|fusa|semifusa|tempo)))?|(próximo) instrumento|(?:(primeir|segund|terceir|quart)o )?instrumento(?: (anterior|seguinte|um|dois|três|quatro|cinco|seis|sete|oito))?|de instrumento)(?= |$)`,
  ),
  en: new RegExp(
    `^(?:(?:go|back|switch) )*(?:(?:to the|to|in the|in|the) )?(?:(?:(first|second|third|fourth) )?(${Object.keys(INSTRUMENTS.en).join('|')})(?: (one|two|three|four)(?! (?:halves|quarter|eighth|sixteenth|notes|beat)))?|(next|previous) instrument|(first|second|third|fourth)? ?instrument(?: (one|two|three|four|five|six|seven|eight))?)(?= |$)`,
  ),
};
const FIRSTS = ['primeir', 'segund', 'terceir', 'quart'];
export function instrumentOf([all, order, name, number, beside, first, which]: RegExpExecArray, lang: VoiceLang): string | null {
  const nth = (word: string): number => (FIRSTS.includes(word) ? FIRSTS.indexOf(word) + 1 : (ORD[lang][word] ?? NUM[lang][word]));
  if (name) {
    const said = order ?? number;
    return `@part:${INSTRUMENTS[lang][name]}${said ? `:${nth(said)}` : ''}`;
  }
  if (beside === 'previous' || which === 'anterior') return '@part:-';
  if (beside || which === 'seguinte' || /^(?:troca|muda) de instrumento$/.test(all)) return '@part:+';
  const said = first ?? which;
  return said ? `@part::${nth(said)}` : null;
}

/** The octave changed in the middle of a phrase. */
const CHANGE: Record<VoiceLang, RegExp> = {
  pt: new RegExp(`^(?:(?:muda|troca) )?(?:(?:para a|pra|na) )?(?:oitava (?:do dó )?(\\S+)(?: do dó)?|(${Object.keys(ORD.pt).join('|')}) oitava)(?= |$)`),
  en: new RegExp(`^(?:(?:go )?(?:to the|to|in the|in) )?(?:octave (\\S+)|(${Object.keys(ORD.en).join('|')}) octave)(?= |$)`),
};

/** Takes the octaves out of a phrase's words: those said of a note ("si uma oitava acima", "sol cinco", "low G"), and the changes.
 *  @returns the other words, the octave of the note at each place among them, and the changes before each (at the end, after the last) */
function octaves(words: string[], lang: VoiceLang): { words: string[]; said: Map<number, string>; changes: Map<number, string[]> } {
  const kept: string[] = [];
  const said = new Map<number, string>();
  const changes = new Map<number, string[]>();
  const changed = (to: string): void => void changes.set(kept.length, [...(changes.get(kept.length) ?? []), to]);
  let note = -1;
  /** Said before its note. */
  let waiting = '';
  const give = (octave: string): void => {
    if (note < 0) waiting = octave;
    else said.set(note, octave);
  };
  for (let i = 0; i < words.length; i += 1) {
    const w = words[i];
    const next = words[i + 1];
    const then = words[i + 2];
    // Just after a note's name and its accidental
    const close = note >= 0 && (kept.length - 1 === note || (kept.length - 2 === note && !!ACC[lang][kept[note + 1]]));
    const far = lang === 'pt' ? /^(?:uma )?oitava (acima|abaixo)\b/ : /^(?:an )?octave (up|down|higher|lower)\b|^(up|down) an octave\b/;
    const side = far.exec(words.slice(i, i + 3).join(' '));
    if (side) {
      give(SIDES[side[1] ?? side[2]]);
      i += side[0].split(' ').length - 1;
      continue;
    }
    const change = CHANGE[lang].exec(words.slice(i).join(' '));
    const to = change && octaveOf(change[1] ?? change[2], lang);
    if (to) {
      changed(`@octave:${to}`);
      i += change[0].split(' ').length - 1;
      continue;
    }
    const part = PART[lang].exec(words.slice(i).join(' '));
    if (part) {
      changed(partOf(part, lang));
      i += part[0].split(' ').length - 1;
      continue;
    }
    const played = INSTRUMENT[lang].exec(words.slice(i).join(' '));
    const instrument = played && instrumentOf(played, lang);
    if (instrument) {
      changed(instrument);
      i += played[0].split(' ').length - 1;
      continue;
    }
    if (lang === 'pt' && close) {
      if (w === 'central') {
        give('4');
        continue;
      }
      if (w === 'agudo' || w === 'aguda' || w === 'grave') {
        give(SIDES[w]);
        continue;
      }
      if (w === 'de' && (next === 'cima' || next === 'baixo')) {
        give(SIDES[next]);
        i += 1;
        continue;
      }
    }
    if (lang === 'en' && (w === 'high' || w === 'low' || w === 'middle') && NOTE.en[next]) {
      waiting = w === 'middle' ? '4' : SIDES[w];
      continue;
    }
    // ("sol, três colcheias" are three quavers, unless nothing else is said and there are not three notes)
    const many = DUR[lang][next] && (next.endsWith('s') || then === 'notes');
    const names = many ? words.filter((one) => NOTE[lang][one]).length : 0;
    const count = BEAT[lang].has(next) || (many && (names === NUM[lang][w] || words.slice(i).some((one) => NOTE[lang][one])));
    if (close && NUM[lang][w] >= 2 && NUM[lang][w] <= 7 && !count) {
      give(String(octaveMeant(NUM[lang][w], lang)));
      continue;
    }
    if (NOTE[lang][w]) {
      note = kept.length;
      if (waiting) said.set(note, waiting);
      waiting = '';
    }
    kept.push(w);
  }
  return { words: kept, said, changes };
}

const FIX: Words = { pt: new Set(['não', 'era', 'eram', 'digo']), en: new Set(['no', 'was', 'were', 'sorry', 'actually']) };

/** The length changed for the notes that come after it: "muda para semínima", "dó ré mi, agora em colcheias" (at the end; before other notes
 *  the words say so by themselves). What is before the length, and nothing of the length itself. */
const LENGTH: Record<VoiceLang, RegExp> = {
  pt: new RegExp(`^(?:(?:muda|troca)(?: a)?(?: figura)?(?: (?:para|pra))?(?: (?:a|as|uma))? (?=(?:${Object.keys(DUR.pt).join('|')})(?: |$))|agora(?: em)? (?=(?:${Object.keys(DUR.pt).join('|')})(?: pontuad[ao]s?)?$))`),
  en: new RegExp(`^(?:(?:switch|change|go)(?: to)?(?: an?| the)? (?=(?:dotted )?(?:${Object.keys(DUR.en).join('|')})(?: |$))|now(?: in)? (?=(?:dotted )?(?:${Object.keys(DUR.en).join('|')})(?: notes?)?$))`),
};

/** Whether a word is a note's name. */
export const isNote = (word: string, lang: VoiceLang): boolean => word.toLowerCase() in NOTE[lang];

/** Whether a word is a note's name and little else ("G A" are two notes, "be a" is not). */
const surely = (word: string | undefined, lang: VoiceLang): boolean => !!word && isNote(word, lang) && !WEAK[lang].has(word);

/** The events of a phrase heard (`text`, lower case, "[unk]" for what the recognizer did not know). */
export function understand(text: string, lang: VoiceLang): string[] {
  let line = written(text, lang).toLowerCase().replace(/[.,;:!?…"]/g, ' ').replace(/\s+/g, ' ').trim();
  for (const [from, to] of JOIN[lang]) line = line.replace(from, to);
  const plain = line.replace(/\[unk\]/g, ' ').replace(/\b(hum|um|uh)\b/g, (w) => (lang === 'pt' && w === 'um' ? w : ' ')).replace(/\s+/g, ' ').trim().replace(lang === 'pt' ? /^(?:é|e|aí|então|agora) (?=\S)/ : /^(?:and|then|now|okay) (?=\S)/, '');
  const unknown = (line.match(/\[unk\]/g) ?? []).length;

  if (!unknown) {
    const asked = asks(plain, lang);
    if (asked) return [asked];
    const joined = inOneBreath(plain, lang);
    if (joined) return joined;
    const there = measureOfStaff(plain, lang);
    if (there) return there;
    for (const place of PLACE[lang]) {
      const [, word, more] = place.exec(plain) ?? [];
      const octave = word && octaveOf(word, lang);
      // ("dó três colcheias" are three quavers)
      if (octave) return [`@octave:${octave}`, ...(more ? understand(more, lang) : [])];
    }
  }

  // Each word's part in the phrase
  const { words, said, changes } = octaves(line.split(' '), lang);
  const items: Item[] = [];
  let strange = unknown;
  let strong = 0;
  let fix = false;
  /** Whether a length was said before it. */
  let late = false;
  /** The octave, the voice or the hand changed since the last note. */
  let change: string[] = [];
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const next = words[i + 1];
    change = [...change, ...(changes.get(i) ?? [])];
    if (!w || w === '[unk]') continue;
    const onward = LENGTH[lang].exec(words.slice(i).join(' '));
    if (onward) {
      items.push({ onward: true });
      strong++;
      i += onward[0].trim().split(' ').length - 1;
      continue;
    }
    if (w === 'half-beat') {
      items.push({ beats: 0.5 });
      strong++;
      continue;
    }
    if (NUM[lang][w] !== undefined && BEAT[lang].has(next)) {
      items.push({ beats: NUM[lang][w] });
      strong++;
      i++;
      continue;
    }
    // "a" of English is the note after another note's name, an accidental or a duration ("F, G, A", "dotted eighth A"), and
    // the article before a duration, a rest, a chord or one note ("a quarter rest", "a C sharp", "and a D for one beat");
    // before an accidental ("an A flat"), after another note ("G A, quarter note B"), at the end ("no, it was A") and at the head of
    // a phrase that says the durations last ("A quarter, G quarter") it is always the note
    if (lang === 'en' && w === 'a' && !said.has(i) && (next || !fix) && !QUALITY.en[next] && !ACC.en[next] && !NOTE.en[words[i - 1]] && !(i === 0 && DUR.en[next] && DUR.en[words.at(-1)!] && !['note', 'rest'].includes(words[2]))) {
      const before = words[i - 1];
      const thing = DUR.en[next] || DOT.en.has(next) || REST.en.has(next) || CHORD.en.has(next) || !!TUPLET.en[next] || !!MARK.en[next];
      const listed = NOTE.en[before] || ACC.en[before] || (before === 'and' && !thing && !NOTE.en[next]);
      if (!DUR.en[before] && before !== 'note' && before !== 'notes' && (thing || (!listed && (NOTE.en[next] ? !!ACC.en[words[i + 2]] || words[i + 2] === 'for' || !NOTE.en[words[i + 2]] : words.length > 1)))) continue;
    }
    // ("in eighth notes")
    if (lang === 'en' && w === 'in' && (DUR.en[next] || DOT.en.has(next))) continue;
    if (said.has(i)) strong++;
    // ("si dobrado bemol")
    if (DOUBLE[lang].has(w) && ACC[lang][next] && ACC[lang][next] !== 'n') {
      const last = items.findLast((item) => item.note);
      if (last && !last.acc) Object.assign(last, { acc: ACC[lang][next].repeat(2), weak: false });
      else strange++;
      strong++;
      i++;
      continue;
    }
    if (MARK[lang][w]) {
      const before = words[i - 1];
      // (an accent is of one note, unless it is said of many; "staccato" goes for all of them)
      const all = w.endsWith('s') || 'st'.includes(MARK[lang][w]) || before === 'em';
      items.push({ marks: MARK[lang][w], many: all });
      strong++;
      continue;
    }
    if (LINK[lang].has(w)) {
      items.push({ link: true, many: w.endsWith('s') || w.startsWith('slur') });
      strong++;
      continue;
    }
    if (QUALITY[lang][w] && items.at(-1)?.note && words.some((one) => CHORD[lang].has(one))) {
      items.at(-1)!.quality = QUALITY[lang][w];
      strong++;
      continue;
    }
    if (NOTE[lang][w]) items.push({ note: NOTE[lang][w], acc: '', weak: WEAK[lang].has(w) && !(fix && !next) && !said.has(i) && !surely(words[i - 1], lang), octave: said.get(i), change: change.length ? change : undefined });
    else if (ACC[lang][w]) {
      const last = items.findLast((item) => item.note);
      if (last && !last.acc) {
        last.acc = ACC[lang][w];
        last.weak = false;
      } else strange++;
      strong++;
    } else if (DUR[lang][w]) {
      items.push({ dur: DUR[lang][w], one: lang === 'pt' ? !w.endsWith('s') : !w.endsWith('s') && next !== 'notes' });
      strong++;
    } else if (DOT[lang].has(w)) {
      items.push({ dot: true });
      strong++;
    } else if (REST[lang].has(w)) {
      items.push({ note: 'R', acc: '', change: change.length ? change : undefined });
    } else if (CHORD[lang].has(w)) {
      items.push({ chord: true });
      strong++;
    } else if (TUPLET[lang][w]) {
      items.push({ tuplet: TUPLET[lang][w] });
      strong++;
    } else if (FIX[lang].has(w) && !items.some((item) => item.note)) {
      late ||= !fix && items.some((item) => item.dur);
      fix = true;
    }
    else if (NUM[lang][w] !== undefined || FILLER[lang].has(w)) continue;
    else strange++;
    if (items.at(-1)?.change) change = [];
  }
  change = [...change, ...(changes.get(words.length) ?? [])];
  strong += changes.size;

  // Is it music? Every word not of music counts against it
  const notes = items.filter((item) => item.note);
  const sure = notes.filter((item) => !item.weak && item.note !== 'R').length;
  if (!notes.length) {
    // A length by itself: the last note's, put right ("não, era colcheia"; the whole phrase's when it is of many: "eram colcheias"), or that
    // of the notes from now on. (Of two, the last: "semínima, não, colcheia")
    const at = items.findLastIndex((item) => item.dur);
    if (strange) return [];
    // (an articulation by itself is of what was written last: the note, or all its phrase)
    const mark = items.findLast((item) => item.marks || item.link);
    if (at < 0 && mark) return [...change, `@mark${mark.many ? 's' : ''}:${mark.marks ?? '()'}`];
    if (at < 0) return change;
    const length = items[at].dur! + (items[at + 1]?.dot || items[at - 1]?.dot ? '.' : '');
    return [...change, fix && !late ? `@fix${items[at].one ? '' : 'all'}:${length}` : `@duration:${length}`];
  }
  if (strange > (sure + strong) / 3) return [];
  // (one note alone is said in few words; put right, in a few more: "no, it was F")
  if (!strong && sure < 2 && !(notes.length === 1 && sure === 1 && words.length <= (fix && !strange && FIX[lang].has(words[0]) ? 5 : 3))) return [];
  if (!strong && notes[0].note === 'R' && notes.length === 1) return [];

  if (notes.length === 1 && notes[0].note !== 'R' && !notes[0].quality) {
    // "não, fá sustenido", "o si é bemol": the last note written, put right
    const name = notes[0].note! + notes[0].acc! + (notes[0].octave ? `@${notes[0].octave}` : '');
    const [length, dot] = [items.findLast((item) => item.dur)?.dur ?? '', items.some((item) => item.dot) ? '.' : ''];
    const is = lang === 'pt' ? /\bo \S+ é (sustenido|bemol|natural)$/ : /\bthe \S+ is (sharp|flat|natural)$/;
    if (fix || is.test(plain)) return [`@fix:${length ? name.replace(/(?=@|$)/, length + dot) : name}`];
  }

  // The dot goes with the duration beside it: before ("dotted quarter") or after ("semínima pontuada")
  const flat: Item[] = [];
  let dotNext = false;
  let onward = false;
  for (const item of items) {
    if (item.onward) onward = true;
    else if (item.dot) {
      const last = flat.at(-1);
      if (last?.dur && !last.dur.endsWith('.')) last.dur += '.';
      else dotNext = true;
    } else if (item.dur) {
      flat.push({ dur: item.dur + (dotNext ? '.' : ''), one: item.one, onward });
      dotNext = false;
      onward = false;
    } else if (item.beats !== undefined) {
      const last = flat.findLast((other) => other.note);
      if (BEATS[item.beats]) flat.push({ dur: BEATS[item.beats], after: !!last });
    } else flat.push(item);
  }

  link(flat);

  // The durations: before their notes, or after them when the phrase begins with a note and ends with a duration
  const parts = flat.filter((item) => item.note || item.dur);
  const together = items.some((item) => item.chord || item.tuplet);
  const after = !!parts[0]?.note && parts[0].note !== 'R' && !!parts.at(-1)?.dur && !parts.at(-1)?.onward;
  let now = '_';
  let waiting: Item[] = [];
  for (const item of parts) {
    if (item.note) {
      item.dur = now;
      waiting.push(item);
      if (item.note === 'R') item.open = true;
    } else {
      const rest = waiting.at(-1);
      if (item.onward) {
        // (what was said before it stays as it was)
      } else if (rest?.open) {
        // "uma pausa de semínima", "rest for two beats"
        rest.dur = item.dur;
        rest.open = false;
      } else if (item.after && waiting.length) waiting.at(-1)!.dur = item.dur;
      // "dó ré mi, fá mínima" makes one minim, "dó ré mi colcheias" three quavers
      else if (after) for (const note of item.one && !together ? waiting.slice(-1) : waiting) note.dur = item.dur;
      now = item.dur!;
      waiting = [];
    }
  }

  // A rest without a duration: "a quarter rest" takes the one before it
  const tuplet = items.find((item) => item.tuplet)?.tuplet;
  const shared = !tuplet ? '' : tuplet === 3 ? 't' : `t${tuplet}`;
  if (items.some((item) => item.chord)) {
    const chord = notes.filter((item) => item.note !== 'R');
    const names = chord.flatMap((item) => [item.note! + item.acc!, ...(item.quality ? triad(item.note!, item.acc!, item.quality) : [])]);
    const marks = [...new Set(chord.flatMap((item) => [...(item.marks ?? '')]))].filter((one) => !'()='.includes(one)).join('');
    if (!names.length) return [];
    return [...(chord[0].change ?? []), [names[0] + chord[0].dur!, ...names.slice(1)].join('+') + (chord[0].octave ? `@${chord[0].octave}` : '') + (marks ? `~${marks}` : ''), ...change];
  }
  // An octave said of a note is of the ones after it too, to the end of the phrase
  let octave = '';
  const events = flat.filter((item) => item.note).flatMap((item) => {
    if (item.octave || item.change?.some((one) => one.startsWith('@octave'))) octave = item.octave ? `@${item.octave}` : '';
    const event = item.note! + item.acc! + item.dur! + shared + (item.note === 'R' ? '' : octave + (item.marks ? `~${item.marks}` : ''));
    return item.change ? [...item.change, event] : [event];
  });
  const last = parts.at(-1);
  if (last?.onward && last.dur) events.push(`@duration:${last.dur}`);
  return [...events, ...change];
}

/** What is asked for by a whole phrase: "apaga isso", "vai para o compasso vinte e um". */
function asks(plain: string, lang: VoiceLang): string | null {
  for (const [pattern, event] of COMMANDS[lang]) if (pattern.test(plain)) return event;
  const measure = measureOf(GOTO[lang].exec(plain)?.[1].split(' ') ?? [], lang);
  return measure ? `@goto:${measure}` : null;
}

/** "Apaga isso, dó ré mi", "próximo compasso, colcheias sol lá": something asked for and the notes after it, in one breath. */
function inOneBreath(plain: string, lang: VoiceLang): string[] | null {
  const words = plain.split(' ');
  // (of one word, "apaga", what comes after it is what it asks for)
  for (let at = Math.min(words.length - 1, 8); at > 1; at -= 1) {
    const event = asks(words.slice(0, at).join(' '), lang);
    if (!event || !/^@(?:undo|drop|goto)/.test(event)) continue;
    const rest = understand(words.slice(at).join(' '), lang);
    if (!rest.length || rest.some((one) => /^@(?!octave|duration|voice|staff|part)/.test(one))) return null;
    // ("delete that C": the note is the one to be taken out)
    return event === '@undo' && at === words.length - 1 && /^(?:esse|that)$/.test(words[at - 1]) ? [event] : [event, ...rest];
  }
  return null;
}

/** "Vai para o oboé, compasso nove, dó ré": the staff, a measure of it, and what comes after them. */
function measureOfStaff(plain: string, lang: VoiceLang): string[] | null {
  const places: string[] = [];
  let rest = plain;
  for (;;) {
    const part = PART[lang].exec(rest);
    const played = part ? null : INSTRUMENT[lang].exec(rest);
    const event = part ? partOf(part, lang) : played && instrumentOf(played, lang);
    if (!event) break;
    places.push(event);
    rest = rest.slice((part ?? played!)[0].length).trim();
  }
  if (!places.length || !rest) return null;
  rest = rest.replace(/^(?:at|in) /, '');
  const measure = asks(rest, lang);
  const events = measure ? [measure] : inOneBreath(rest, lang);
  return events?.[0].startsWith('@goto') ? [...places, ...events] : null;
}

/** Gives the notes their articulations, ties and slurs, which leave the list. */
function link(flat: Item[]): void {
  const real = (item?: Item): boolean => !!item?.note && item.note !== 'R';
  const add = (item: Item, marks: string): void => void (item.marks = [...new Set((item.marks ?? '') + marks)].join(''));
  for (let i = 0; i < flat.length; i += 1) {
    const one = flat[i];
    if (one.note || (!one.marks && !one.link)) continue;
    flat.splice(i, 1);
    const before = flat.slice(0, i).filter(real);
    const after = flat.slice(i).filter(real);
    const last = before.at(-1);
    if (one.marks) {
      // Said first, it is of all that comes; between notes, of the one before it; at the end, of that one or of them all
      const of = !last ? after : after.length || !one.many ? [last] : before.some((note) => note.marks) ? [last] : before;
      for (const note of of) add(note, one.marks);
    } else if (last) {
      const at = flat.slice(i).findIndex((item) => item.note || item.dur);
      const next = flat[i + at];
      if (at < 0 || one.many) {
        // "dó ré mi fá ligadas"; "dó ligado" goes on for as long again
        if (before.length > 1) {
          add(before[0], '(');
          add(last, ')');
        } else if (at < 0) flat.splice(i, 0, { note: last.note, acc: last.acc, octave: last.octave, marks: '=' });
      } else if (next.dur) {
        // "ligada com uma semínima": the same note again, unless its name is said too
        const named = flat[i + at + 1];
        if (named?.note === last.note && named.acc === last.acc) add(named, '=');
        else {
          next.after = true;
          flat.splice(i + at, 0, { note: last.note, acc: last.acc, octave: last.octave, marks: '=' });
        }
      } else if (next.note === last.note && next.acc === last.acc) add(next, '=');
      else if (real(next)) {
        add(last, '(');
        add(next, ')');
      }
    }
    i -= 1;
  }
}

const LETTERS = 'CDEFGAB';
const SEMITONES = [0, 2, 4, 5, 7, 9, 11];
/** The third and the fifth of a chord said by its name. */
export function triad(letter: string, accidental: string, quality: 'major' | 'minor', seventh = 0): string[] {
  const at = LETTERS.indexOf(letter);
  const root = SEMITONES[at] + (accidental.startsWith('#') ? 1 : accidental.startsWith('b') ? -1 : 0) * accidental.length;
  return [
    [2, quality === 'major' ? 4 : 3],
    [4, 7],
    ...(seventh ? [[6, seventh]] : []),
  ].map(([steps, over]) => {
    const to = at + steps;
    const off = root + over - SEMITONES[to % 7] - (to > 6 ? 12 : 0);
    return LETTERS[to % 7] + (off > 0 ? '#' : 'b').repeat(Math.abs(off));
  });
}
