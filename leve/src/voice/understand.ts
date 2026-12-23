// Item L26 (writing notes by voice): from the words heard to what to write, as events (tools/leve/voz/frases.mjs says how
// they are written). It takes the phrase in any order ("semínima sol", "sol semínima", "um sol de um tempo"), leaves
// out the filler, and answers [] for what is not music: a phrase is written only when nearly all of it is music.
//
// Also imported by the Node tools in tools/leve/voz/, which measure this very code: only erasable TypeScript here.
import type { VoiceLang } from './grammar.ts';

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
  tuplet?: boolean;
  /** A duration that belongs to the note before it. */
  after?: boolean;
  /** A rest whose duration has not come yet. */
  open?: boolean;
  /** The octave said of it: a number, or one over (">") or under ("<") the one the notes go to. */
  octave?: string;
  /** From it on the notes go to this octave. */
  change?: number;
}

const NOTE: Table<string> = {
  pt: { dó: 'C', do: 'C', ré: 'D', re: 'D', mi: 'E', fá: 'F', fa: 'F', sol: 'G', lá: 'A', la: 'A', si: 'B' },
  en: { c: 'C', d: 'D', e: 'E', f: 'F', g: 'G', a: 'A', b: 'B', see: 'C', sea: 'C', be: 'B', gee: 'G' },
};
/** Heard as a note only next to other music: in a sentence they are nearly always something else. */
const WEAK: Words = { pt: new Set(['do', 're', 'la', 'fa']), en: new Set(['a', 'see', 'sea', 'be', 'gee']) };
const ACC: Table<string> = {
  pt: { sustenido: '#', bemol: 'b', natural: 'n', bequadro: 'n' },
  en: { sharp: '#', flat: 'b', natural: 'n' },
};
const DUR: Table<string> = {
  pt: { semibreve: '1', mínima: '2', mínimas: '2', semínima: '4', semínimas: '4', colcheia: '8', colcheias: '8', semicolcheia: '16', semicolcheias: '16' },
  en: { whole: '1', half: '2', halves: '2', quarter: '4', quarters: '4', eighth: '8', eighths: '8', sixteenth: '16', sixteenths: '16' },
};
const NUM: Table<number> = {
  pt: { um: 1, uma: 1, dois: 2, duas: 2, três: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12, vinte: 20, meio: 0.5 },
  en: { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, twenty: 20 },
};
const ORD: Table<number> = {
  pt: { primeira: 1, segunda: 2, terceira: 3, quarta: 4, quinta: 5, sexta: 6, sétima: 7 },
  en: { first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7 },
};
/** Beats to a duration: a beat is a quarter. */
const BEATS: Record<number, string> = { 0.5: '8', 1: '4', 1.5: '4.', 2: '2', 3: '2.', 4: '1' };
const BEAT: Words = { pt: new Set(['tempo', 'tempos']), en: new Set(['beat', 'beats']) };
const DOT: Words = { pt: new Set(['pontuada', 'pontuado', 'ponto']), en: new Set(['dotted']) };
const REST: Words = { pt: new Set(['pausa', 'silêncio']), en: new Set(['rest']) };
const CHORD: Words = { pt: new Set(['acorde']), en: new Set(['chord']) };
const TUPLET: Words = { pt: new Set(['tercina']), en: new Set(['triplet', 'triplets']) };
const FILLER: Words = {
  pt: new Set('hum é e aí agora depois então vem começa bota põe coloca escreve mais outro outra isso esse aqui comece com de da em no na o a os as um uma pro para'.split(' ')),
  en: new Set('um uh and now then start with put make it one more another there here for to the an a of note notes that was is'.split(' ')),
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
    .replace(/(?<=[\p{L}\d])-(?=[\p{L}\d])/gu, ' ')
    .replace(/\b\d+\b/g, (n) => DIGITS[lang][Number(n)] ?? n);

const COMMANDS: Rules<string> = {
  pt: [
    [/^(não )?(apaga|desfaz|tira|apagar|desfazer)( isso| esse| o último| tudo)?$/, '@undo'],
    [/^repete( isso| esse| o)?( compasso)?$/, '@repeat'],
    [/^(de novo|mais uma vez)$/, '@repeat'],
    [/^(toca|tocar)( isso| a partitura| a música)?$/, '@start'],
    [/^(toca|tocar)( desde| a partir)?( daqui| aqui)$/, '@play'],
    [/^espera( aí)?$/, '@wait'],
    [/^continua$/, '@go'],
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
    [/^(no )?(it )?(was )?(up an octave|(an )?octave (up|higher))$/, '@up'],
    [/^(no )?(it )?(was )?(down an octave|(an )?octave (down|lower))$/, '@down'],
  ],
};
const GOTO = {
  pt: /^(?:vai |volta |ir |voltar )?(?:pro |para o |no |do |o )?compasso (\S+)$/,
  en: /^(?:go |go back |back )?(?:to )?(?:the )?(?:measure|bar) (\S+)$/,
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
const octaveMeant = (said: number, lang: VoiceLang): number => said + 4 - MIDDLE[lang];
const octaveOf = (word: string, lang: VoiceLang): number | null => {
  if (word === 'central' || word === 'middle') return 4;
  const said = ORD[lang][word] ?? NUM[lang][word];
  return said >= 1 && said <= 7 ? octaveMeant(said, lang) : null;
};
const SIDES: Record<string, string> = { acima: '>', abaixo: '<', agudo: '>', aguda: '>', grave: '<', cima: '>', baixo: '<', up: '>', higher: '>', high: '>', down: '<', lower: '<', low: '<' };

/** The octave changed in the middle of a phrase. */
const CHANGE: Record<VoiceLang, RegExp> = {
  pt: new RegExp(`^(?:(?:muda|troca) )?(?:(?:para a|pra|na) )?(?:oitava (?:do dó )?(\\S+)(?: do dó)?|(${Object.keys(ORD.pt).join('|')}) oitava)(?= |$)`),
  en: new RegExp(`^(?:(?:go )?(?:to the|to|in the|in) )?(?:octave (\\S+)|(${Object.keys(ORD.en).join('|')}) octave)(?= |$)`),
};

/** Takes the octaves out of a phrase's words: those said of a note ("si uma oitava acima", "sol cinco", "low G"), and the changes.
 *  @returns the other words, the octave of the note at each place among them, and the changes before each (at the end, after the last) */
function octaves(words: string[], lang: VoiceLang): { words: string[]; said: Map<number, string>; changes: Map<number, number> } {
  const kept: string[] = [];
  const said = new Map<number, string>();
  const changes = new Map<number, number>();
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
      changes.set(kept.length, to);
      i += change[0].split(' ').length - 1;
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

const FIX: Words = { pt: new Set(['não', 'era', 'digo']), en: new Set(['no', 'was', 'sorry', 'actually']) };

/** Whether a word is a note's name. */
export const isNote = (word: string, lang: VoiceLang): boolean => word.toLowerCase() in NOTE[lang];

/** The events of a phrase heard (`text`, lower case, "[unk]" for what the recognizer did not know). */
export function understand(text: string, lang: VoiceLang): string[] {
  let line = written(text, lang).toLowerCase().replace(/[.,;:!?…"]/g, ' ').replace(/\s+/g, ' ').trim();
  for (const [from, to] of JOIN[lang]) line = line.replace(from, to);
  const plain = line.replace(/\[unk\]/g, ' ').replace(/\b(hum|um|uh)\b/g, (w) => (lang === 'pt' && w === 'um' ? w : ' ')).replace(/\s+/g, ' ').trim().replace(lang === 'pt' ? /^(?:é|e|aí|então|agora) (?=\S)/ : /^(?:and|then|now|okay) (?=\S)/, '');
  const unknown = (line.match(/\[unk\]/g) ?? []).length;

  if (!unknown) {
    for (const [pattern, event] of COMMANDS[lang]) if (pattern.test(plain)) return [event];
    const bar = plain.match(GOTO[lang]);
    if (bar && NUM[lang][bar[1]] >= 1) return [`@goto:${NUM[lang][bar[1]]}`];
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
  /** The octave changed since the last note. */
  let change = 0;
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const next = words[i + 1];
    change = changes.get(i) ?? change;
    if (!w || w === '[unk]') continue;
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
    if (lang === 'en' && w === 'a' && !said.has(i) && (next || !fix) && !ACC.en[next] && !NOTE.en[words[i - 1]] && !(i === 0 && DUR.en[next] && DUR.en[words.at(-1)!] && !['note', 'rest'].includes(words[2]))) {
      const before = words[i - 1];
      const thing = DUR.en[next] || DOT.en.has(next) || REST.en.has(next) || CHORD.en.has(next) || TUPLET.en.has(next);
      const listed = NOTE.en[before] || ACC.en[before] || (before === 'and' && !thing && !NOTE.en[next]);
      if (!DUR.en[before] && before !== 'note' && before !== 'notes' && (thing || (!listed && (NOTE.en[next] ? !!ACC.en[words[i + 2]] || words[i + 2] === 'for' || !NOTE.en[words[i + 2]] : words.length > 1)))) continue;
    }
    if (said.has(i)) strong++;
    if (NOTE[lang][w]) items.push({ note: NOTE[lang][w], acc: '', weak: WEAK[lang].has(w) && !(fix && !next) && !said.has(i), octave: said.get(i), change });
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
      items.push({ note: 'R', acc: '', change });
    } else if (CHORD[lang].has(w)) {
      items.push({ chord: true });
      strong++;
    } else if (TUPLET[lang].has(w)) {
      items.push({ tuplet: true });
      strong++;
    } else if (FIX[lang].has(w) && !items.some((item) => item.note)) fix = true;
    else if (NUM[lang][w] !== undefined || FILLER[lang].has(w)) continue;
    else strange++;
    if (items.at(-1)?.change) change = 0;
  }
  change = changes.get(words.length) ?? change;
  strong += changes.size;

  // Is it music? Every word not of music counts against it
  const notes = items.filter((item) => item.note);
  const sure = notes.filter((item) => !item.weak && item.note !== 'R').length;
  if (!notes.length) return [];
  if (strange > (sure + strong) / 3) return [];
  // (one note alone is said in few words; put right, in a few more: "no, it was F")
  if (!strong && sure < 2 && !(notes.length === 1 && sure === 1 && words.length <= (fix && !strange && FIX[lang].has(words[0]) ? 5 : 3))) return [];
  if (!strong && notes[0].note === 'R' && notes.length === 1) return [];

  if (notes.length === 1 && notes[0].note !== 'R') {
    // "não, fá sustenido", "o si é bemol": the last note written, put right
    const name = notes[0].note! + (notes[0].acc === 'n' ? '' : notes[0].acc) + (notes[0].octave ? `@${notes[0].octave}` : '');
    const is = lang === 'pt' ? /\bo \S+ é (sustenido|bemol|natural)$/ : /\bthe \S+ is (sharp|flat|natural)$/;
    if (fix || is.test(plain)) return [`@fix:${name}`];
  }

  // The dot goes with the duration beside it: before ("dotted quarter") or after ("semínima pontuada")
  const flat: Item[] = [];
  let dotNext = false;
  for (const item of items) {
    if (item.dot) {
      const last = flat.at(-1);
      if (last?.dur && !last.dur.endsWith('.')) last.dur += '.';
      else dotNext = true;
    } else if (item.dur) {
      flat.push({ dur: item.dur + (dotNext ? '.' : ''), one: item.one });
      dotNext = false;
    } else if (item.beats !== undefined) {
      const last = flat.findLast((other) => other.note);
      if (BEATS[item.beats]) flat.push({ dur: BEATS[item.beats], after: !!last });
    } else flat.push(item);
  }

  // The durations: before their notes, or after them when the phrase begins with a note and ends with a duration
  const parts = flat.filter((item) => item.note || item.dur);
  const together = items.some((item) => item.chord || item.tuplet);
  const after = !!parts[0]?.note && parts[0].note !== 'R' && !!parts.at(-1)?.dur;
  let now = '_';
  let waiting: Item[] = [];
  for (const item of parts) {
    if (item.note) {
      item.dur = now;
      waiting.push(item);
      if (item.note === 'R') item.open = true;
    } else {
      const rest = waiting.at(-1);
      if (rest?.open) {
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
  const tuplet = items.some((item) => item.tuplet);
  if (items.some((item) => item.chord)) {
    const chord = notes.filter((item) => item.note !== 'R');
    const names = chord.map((item) => item.note! + (item.acc === 'n' ? '' : item.acc));
    return names.length ? [[names[0] + chord[0].dur!, ...names.slice(1)].join('+') + (chord[0].octave ? `@${chord[0].octave}` : '')] : [];
  }
  // An octave said of a note is of the ones after it too, to the end of the phrase
  let octave = '';
  const events = notes.flatMap((item) => {
    if (item.octave || item.change) octave = item.octave ? `@${item.octave}` : '';
    const event = item.note! + (item.acc === 'n' ? '' : item.acc) + item.dur! + (item.note === 'R' ? '' : (tuplet ? 't' : '') + octave);
    return item.change ? [`@octave:${item.change}`, event] : [event];
  });
  return change ? [...events, `@octave:${change}`] : events;
}
