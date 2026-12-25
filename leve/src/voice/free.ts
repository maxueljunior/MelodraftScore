// Item L26h: what someone means when they speak as they like to who holds the pen ("aí sobe pro mi e termina num sol mais longo", "tira essas
// duas últimas", "faz uma escadinha de dó até sol"), as understand.ts's events. understand.ts reads a phrase that is nearly all music; this
// looks for the music, and for what is asked, in the middle of the rest. More events than its: "@drop:2" (the last two notes) and
// "@set:3:A" (the third note from the end becomes A). It answers [] for what is not about the score.
//
// Also imported by the Node tools in tools/leve/voz/, which measure this very code: only erasable TypeScript here.
import { ACC, DUR, INSTRUMENT, instrumentOf, measureOf, NUM, octaveMeant, ORD, QUALITY, triad, TUPLET, understand } from './understand.ts';
import type { VoiceLang } from './instruments.ts';
import { dynamicIn, loudness, MAY_BE_SCORE, notYet, ofScore } from './score.ts';

/** What the phrase may be about: the last notes written, as events ("C4", "Eb8@5"), the last at the end; the octave and the length the next
 *  ones have. */
export interface About {
  written: string[];
  octave: number;
  length: string;
  /** What came just before was only that the last note is wrong: the note that comes is what it should be. */
  wrong?: boolean;
}

type Rules<T> = Record<VoiceLang, [RegExp, T][]>;

const LETTERS = 'CDEFGAB';
/** The lengths, each twice the next. */
const LONGER = ['1', '2', '4', '8', '16', '32', '64'];
const bare = (word: string): string => word.normalize('NFD').replace(/[\u0300-\u036f]/g, '');

// ---- What the recognizer writes in place of a musician's words

/** (`~` is a letter's end or beginning, which \b does not know after "ó") */
const word = (pattern: string): RegExp => new RegExp(`(?<![\\p{L}\\d])(?:${pattern})(?![\\p{L}\\d])`, 'giu');
const MEND: Rules<string> = {
  pt: [
    [word('sem[ií](?:c[oôó]l?|com|cor)?[ -]?(?:c[oôó]l?)?ch[eê]i?a(s?)'), 'semicolcheia$1'],
    [word('(?:com|cor|cou|c[oôó]l?|coxa|couche)[ -]?ch[eê]i?a(s?)|cocheia(s?)|colch[eê]'), 'colcheia$1$2'],
    [word('coxias|coxeias|coche[iy]as?|coxeis'), 'colcheias'], [word('(?:com )?(?:[oa] )?coche[iy]'), 'colcheia'], [word('mandamento'), 'andamento'],
    [word('(?:sem|sim|si|se|ser|c)[ -]?m[ií]nima(s?)|semina|semênima'), 'semínima$1'],
    [word('(?:bem )?(?:sem|cem|sen|semi)[ -]?(?:col ?cheio|por cheio|com cheio|cor cheio|cor cheia|col cheia)s?'), 'semicolcheia'],
    [word('col ch(?:eia|eio)|cor cheio'), 'colcheia'],
    [word('(d[oó]|r[eé]|mi|f[aá]|sol|l[aá]|si)(bemol|sustenido|maior|menor)'), '$1 $2'],
    [word('(?:susos|susus|suos)tenid[oa]'), 'sustenido'],
    [word('d[eê]u?(?= (?:um|dois|três|quatro|meio) tempos?)'), 'de'],
    [word('clara de fá|chave de fá'), 'clave de fá'], [word('chave de sol'), 'clave de sol'],
    [word('semi breve'), 'semibreve'],
    [word('tersina|tércina|ter sina|triplet[eo]|trio de (?=(?:dó|ré|mi|fá|sol|lá|si) ?,)'), 'tercina'],
    [word('(?<=(?:uns|um|dois|três|quatro|cinco|seis|sete) )(?:b[eê]m[ou]s|bem[oõôó][ei]?s|dem[oõ]e?s|bem (?:mais|us|mois))'), 'bemóis'],
    [word('se o (?=(?:últim|primeir|segund|terceir)[oa] (?:é|era) )'), 'esse '],
    [word('(?<=(?:últim[oa]|ess[ea]|aquel[ea]|nota)(?: aí)? (?:é|era) )lá(?=[,.!?]|$)'), 'um lá'],
    [word('sostenido|os tenido'), 'sustenido'],
    [word('b[eé] mol|bem mol|bemou|bemó'), 'bemol'],
    [word('(?:dog|dobra|dó|do)[ -]?(?:grave|brave|ave|av)|dobrave|dograve'), 'dó grave'],
    [word('mi[ -]?agudo|mi[lh]+[oa]? ?a?gudo|miagudo'), 'mi agudo'],
    [word('(?:t|d)[oóô][iey]*[ -]?(?:mi|me|e)?(?= juntos)'), 'dó e mi'],
    [word('r[aeéê][iy]?m[iey]'), 'ré mi'],
    [word('um lar'), 'um lá'], [word('um far'), 'um fá'],
    [word('ci(?= bemol)|cy(?= bemol)'), 'si'],
    [word('s[oó](?= (?:sustenido|bemol|natural|bequadro|maior|menor))'), 'sol'],
    [word('(?<=(?:sobe|desce|vai|volta|cai|pula) (?:para|pra|pro) (?:o )?)mim'), 'mi'],
    [word('(?<=(?:um|o|no|pro) )me(?=(?: (?:bemol|sustenido|natural|agudo|grave))|[,.]|$)'), 'mi'],
    // (its first sound is lost: "é, mi, fá")
    [/(?<=(?:^|[.;:,!?]) ?)é(?=, (?:mi|fá|sol|lá|si|dó)(?![\p{L}\d]))/giu, 'ré'],
    [/(?<=(?:^|[.;:,!?]) ?)(?:vol|lol|dol|do)(?=, (?:ré|mi)(?![\p{L}\d]))/giu, 'dó'],
    [word('(?:toc|bot|coloc|p)(?:a|e|o|õe|or)(?= [oa] (?:primeir|segund|terceir|quart|quint|sext|últim|penúltim)[oa] (?:dó|ré|mi|fá|sol|lá|si)(?: (?:bemol|sustenido))? (?:por|pro|para) (?:um |o )?(?:dó|ré|mi|fá|sol|lá|si))'), 'troca'],
    [word('ver(?= como (?:é que )?(?:ficou|está|tá|soa|vai ficar))'), 'ouvir'],
    [word('(?:a ?para|apada|a paga)(?= (?:[oa]s? (?:últim|penúltim|primeir|du[ao]s|três|quatro)|ess|iss|tud|aquel))'), 'apaga'],
    [word('(?:que|qui) altera|quialtera'), 'quiáltera'],
    [word('(?<=(?:de uma|em|de) )coxinha(s?)'), 'colcheia$1'],
    [word('um[a]? (?:depois|atrás|em cima|ao lado) d[oa] outr[oa]'), 'em seguida'],
    [word('(?<=(?:um|o|no|pro|por) )mei(?=[,.!?]|$)'), 'mi'], [word('por o (?=(?:dó|ré|mi|fá|sol|lá|si)(?!\\p{L}))'), 'por um '],
    // ("… e um mi pra mim")
    [/(?<= um mi) (?:para|pra) mi(?=[.!?]*$)/iu, ''],
    [word('para o'), 'pro'], [word('para (?=dó|ré|mi|fá|sol|lá|si)'), 'pro '],
  ],
  en: [
    [word('see (?=and [a-g]\\b)'), 'C '],
    [word(',? ?(?:down |up )?(?:an octave )?(?:from|below|above|of|over|under) middle c'), ''],
    [word('b-flat'), 'B flat'],
    // ("that note is a sharp": of the note, and no A; the recognizer writes the note's name with a capital)
    [/(?<=\b(?:is|was|be|been|it's|that's)(?: (?:definitely|really|actually|probably|just|clearly|supposed to be))?) a (?=(?:sharp|flat|natural)\b(?! [a-gA-G]\b))/g, ' '],
    // ("a D5 in there")
    [/\b([A-G])([1-8])\b/g, '$1 $2'],
    [word('add an? (sharp|flat) to (?:the |that )?([a-g])'), 'add $2 $1'],
    // ("an F and a sharp G": the sign before its note)
    [/\b(an?|the) (sharp|flat) ([A-G])\b(?! (?:sharp|flat|major|minor|chord))/g, '$1 $3 $2'],
    [/\bA ([A-G]) and A ([A-G])\b/g, 'a $1 and a $2'],
    [/(?<=\b[A-G],? )and a (?=(?:down|up)\b)/gi, 'and A '],
    [word('((?:make|all|as|in)(?: (?:them|those|these|it|all))*) eights?(?! \\w)'), '$1 eighths'],
    [word('(two|three|four)[- ](?:counts?|beats?)(?= (?:rest|silence|pause|hold))'), '$1 beats'],
    [word('half[- ]beats?'), 'eighth notes'], [word('counts'), 'beats'],
    [word('f-sharp'), 'F sharp'],
    [word('accord'), 'chord'],
    [word('eight notes?'), 'eighth notes'],
    [word('sixteen notes?'), 'sixteenth notes'],
    [word('(?:put|throw|play|add) in a (?=(?:minor|major) c(?:h?ord))'), 'put an A '],
    [word('cord'), 'chord'], [word('the a n'), 'the end'],
  ],
};

/** The names of notes that came as one word: "dodosol", "remifá", "solfa". */
const RUN = /^(?:d[oó]l?|r[eé]|mi|f[aá]|sol|l[aá]|s[ií]|ci)+$/i;
const APART = /d[oó]l?|r[eé]|mi|f[aá]|sol|l[aá]|s[ií]|ci/gi;
const WORDS = new Set('do la fala fale sola solo lado mila mire sila cila dola sim sido si mi re fa domina reside resido fila lasi'.split(' '));

// ---- The words of a phrase

interface Token {
  /** In lower case; "," for any pause of the writing. */
  w: string;
  /** Written with a capital in the middle of the phrase: a name. */
  cap: boolean;
  /** "Ds", "flats": more than one of it. */
  many?: boolean;
}

export function tokens(text: string, lang: VoiceLang): Token[] {
  let line = text.normalize('NFC').replace(/[“”"()¿¡]/g, ' ').replace(/[’']/g, "'");
  for (const [from, to] of MEND[lang]) line = line.replace(from, to);
  if (lang === 'en')
    line = line
      .replace(/\b([A-Ga-g])b\b(?=[\s,.]|$)/g, '$1 flat').replace(/\b([A-Ga-g])#/g, '$1 sharp')
      .replace(/\b[A-G]{2,}\b/g, (run) => (/^(?:BAD|DAD|BE|AD|ADD|FACE|BED|CAFE|FEED|DEAF|BAG|CAB|FAB|GAB|DEAD|EGG|FEE|FED|ACE|AGE|BEE)$/.test(run) && text !== text.toUpperCase() ? run : [...run].join(' ')))
      .replace(/\b([A-G])(?:'s|s)\b/g, '$1*').replace(/\b([A-G]) (sharp|flat)s\b/gi, '$1* $2');
  line = line
    .replace(/\b1\/4\b/g, lang === 'pt' ? 'semínima' : 'quarter').replace(/\b1\/8(?:th)?\b|\b8th\b/g, lang === 'pt' ? 'colcheia' : 'eighth').replace(/\b1\/16(?:th)?\b|\b16th\b/g, lang === 'pt' ? 'semicolcheia' : 'sixteenth')
    .replace(/\.{2,}|…/g, ', ').replace(/[;:!?]|\.(?=\s|$)| - /g, ' . ').replace(/,/g, ' , ').replace(/(?<=[\p{L}\d])-(?=[\p{L}\d])/gu, ' ');
  const all: Token[] = [];
  let start = true;
  for (const said of line.split(/\s+/).filter(Boolean)) {
    const raw = said.replace('*', '');
    if (raw === ',' || raw === '.') {
      start = raw === '.';
      if (all.length && all.at(-1)!.w !== ',') all.push({ w: ',', cap: false });
      continue;
    }
    const w = raw.toLowerCase();
    const cap = !start && raw !== w;
    if (lang === 'pt' && RUN.test(w) && !WORDS.has(bare(w)) && (w.match(APART)?.length ?? 0) > 1) for (const one of w.match(APART)!) all.push({ w: PT_NOTE[bare(one)] ? one : 'dó', cap: true });
    else all.push({ w: /^\d+$/.test(w) ? (digits(w, lang) ?? w) : w, cap, many: said !== raw });
    start = false;
  }
  if (all.at(-1)?.w === ',') all.pop();
  if (lang === 'pt') heardAsWords(all);
  return all;
}
/** What the recognizer writes for a note's name when it takes it for a word. */
const SOUNDS: Record<string, string> = {
  dom: 'dó', dol: 'dó', doi: 'dó', doe: 'dó', deu: 'dó', dou: 'dó', dog: 'dó', dor: 'dó', rei: 'ré', rem: 'ré', reh: 'ré', me: 'mi', mim: 'mi', min: 'mi', meu: 'mi',
  far: 'fá', sou: 'sol', som: 'sol', so: 'sol', soul: 'sol', lar: 'lá', se: 'si', cim: 'si', sim: 'si', ci: 'si', cy: 'si', sin: 'si', mais: '',
};
const ONLY_ONE = /^(?:um|num|outro|pro|segundo|terceiro|primeiro|último)$/;
/** ("um som com…" is no "sol") */
const GOES_ON = /^(?:,|e|de|depois|aí|então|com|bemol|sustenido|maior|menor|natural|bequadro|agudo|grave|alto|normal|em|pro|para|pra|desce|sobe|desc\p{L}*|sub\p{L}*|vai|volta|igual\p{L}*|curt\p{L}*|long\p{L}*|mais|bem|semínima|colcheia|mínima|semicolcheia|)$/u;
/** Portuguese only: "um se" and "dó, me, sol" are "um si" and "dó, mi, sol", where a note is what comes. */
function heardAsWords(all: Token[]): void {
  const say = (i: number): string => all[i]?.w ?? '';
  const isNote = (i: number): boolean => !!PT_NOTE[bare(say(i))] && say(i) !== 'do' && say(i) !== 'la';
  const near = (i: number, by: 1 | -1): number => {
    let at = i + by;
    while (say(at) === ',' || say(at) === 'e' || say(at) === 'depois' || say(at) === 'um') at += by;
    return at;
  };
  const some = all.filter((_, i) => isNote(i)).length;
  all.forEach((token, i) => {
    const note = SOUNDS[bare(token.w)];
    if (!note || isNote(i)) return;
    const [before, after] = [say(i - 1), say(i + 1)];
    const [last, next] = [isNote(near(i, -1)), isNote(near(i, 1))];
    if (token.w === 'som' && after === 'com') return;
    const one = ONLY_ONE.test(before) && GOES_ON.test(after) && (some > 0 || /^(?:se|réi|rei|cim|sim|deu|mim|me|bemol)$/.test(token.w));
    const place = /^(?:o|no|esse|ao)$/.test(before) && some > 0 && /^(?:,|e|depois|aí|)$/.test(after) && !/^(?:rei|som|lar|dom)$/.test(token.w) || (/^(?:no|num)$/.test(before) && token.w === 'dom' && !after);
    const signed = /^(?:bemol|sustenido|maior|menor|bequadro)$/.test(after) && !/^(?:mais|deu|faz|se|me)$/.test(token.w);
    const listed = (last && next && some > 1) || (some > 2 && ((last && (after === '' || after === ',')) || (next && isNote(near(near(i, 1), 1)) && (before === '' || before === ','))));
    const then = before === 'depois' && some > 1 && /^(?:se|cim|sim|me|mim|rei|réi)$/.test(token.w) && /^(?:,|e|)$/.test(after);
    if (one || place || signed || listed || then) all[i] = { ...token, w: note, cap: true };
  });
  // ("para o do quatro alto")
  all.forEach((token, i) => {
    if (token.w === 'do' && ((ONLY_ONE.test(say(i - 1)) && GOES_ON.test(say(i + 1))) || (/^(?:o|no|pro)$/.test(say(i - 1)) && some > 0 && NUM.pt[say(i + 1)]))) all[i] = { ...token, w: 'dó' };
  });
}
const digits = (n: string, lang: VoiceLang): string | undefined => Object.keys(NUM[lang]).find((key) => NUM[lang][key] === Number(n));

// ---- Which words are notes

const PT_NOTE: Record<string, string> = { do: 'C', re: 'D', mi: 'E', fa: 'F', sol: 'G', la: 'A', si: 'B' };
/** Before a note's name: "um lá", "pro mi", "de dó até sol". */
const BEFORE: Record<VoiceLang, Set<string>> = {
  pt: new Set('um uma o os no num pro pra para ao de do em com depois aí então nota mesmo segundo primeiro terceiro quarto último outro dois duas três quatro cinco seis esse aquele até acorde próximo mais só'.split(' ')),
  en: new Set('a an the to on in with from of note same another by and then second first third last chord that two three four five six low high middle at up into'.split(' ')),
};
/** What may stand between two notes of a list. */
const JOINS: Record<VoiceLang, Set<string>> = { pt: new Set([',', 'e', 'um', 'uma', 'o', 'depois', 'aí', 'então']), en: new Set([',', 'and', 'then', 'a', 'an']) };
/** "Lá" is a place after these, or before those. */
const THERE_AFTER = new Set('no na nos nas em pra pro para embaixo dentro fora você eu ele ela a gente vem vai é tem está tá tava estava pelas pelos por perto longe onde que quando mais'.split(' '));
const THERE_BEFORE = new Set('vai volta vou vamos ia foi está tá tava estava viu olha chegar cheguei pula vem fica até por pra e aí é então deixa bota põe joga tem'.split(' '));
/** "O sol" of the sky. */
const SUN = new Set('não se sobe já ainda tá tava está estava nasce nasceu brilha brilhando forte quente saiu bate raiou pôs'.split(' '));

const GIVE = 'gimme|give|me|put|play|write|add|hit|throw|drop|want|need|is|as|just|then|like';
/** The letters of the notes at each word, "" where it is none; and whether each is one for sure. */
function notes(all: Token[], lang: VoiceLang): { letter: string; sure: boolean }[] {
  const say = (i: number): string => all[i]?.w ?? '';
  const named = (i: number): string => (lang === 'pt' ? PT_NOTE[bare(say(i))] ?? '' : /^[a-g]$/.test(say(i)) ? say(i).toUpperCase() : '');
  /** (the next word that is not a comma or an "and") */
  const over = (i: number, by: 1 | -1): number => {
    let at = i + by;
    while (JOINS[lang].has(say(at))) at += by;
    return at;
  };
  const signed = (i: number): boolean => !!ACC[lang][say(i + 1)] || (!!QUALITY[lang][say(i + 1)]);
  return all.map((token, i) => {
    const letter = named(i);
    if (!letter) return { letter: '', sure: false };
    const [before, after] = [say(i - 1), say(i + 1)];
    if (signed(i) && (letter !== 'A' || lang === 'pt' || token.cap || say(i + 2) === 'chord' || !!ACC.en[after] || BEFORE.en.has(before))) return { letter, sure: true };
    const listed = !!named(over(i, -1)) || !!named(over(i, 1));
    const supported = BEFORE[lang].has(before);
    if (lang === 'pt') {
      const plain = token.w;
      if (letter === 'A') {
        // (the adverb: "volta lá no começo", "e lá você escreve", "lá em cima")
        const article = before === 'um' || before === 'o' || before === 'pro' || before === 'no' || before === 'ao' || before === 'de' || before === 'mesmo' || before === 'num' || before === 'do' || before === 'segundo';
        if (article) return { letter, sure: !(before === 'de' && after === 'pra') };
        if (THERE_AFTER.has(after) && !token.cap) return { letter: '', sure: false };
        if (token.cap || say(over(i, -1)) === 'acorde') return { letter, sure: true };
        const near = (named(i - 1) && say(i - 1) !== 'do') || (before === ',' && named(i - 2)) || (named(i + 1) && (after !== 'do' || !!named(i + 2))) || (after === ',' && named(i + 2)) || (after === 'e' && named(over(i, 1))) || (before === 'e' && (named(i - 2) || ACC.pt[say(i - 2)]) && (!after || /^(?:,|junt[oa]s?|num|numa|tudo|todas|todos|empilhad[oa]s?)$/.test(after)));
        if (near) return { letter, sure: true };
        if (THERE_BEFORE.has(before)) return { letter: '', sure: false };
        return { letter: supported ? letter : '', sure: supported };
      }
      if (letter === 'G' && (SUN.has(after) || /^(?:raio|pôr|banho|óculos|dia|luz)$/.test(say(i - 2)))) return { letter: '', sure: false };
      // ("do" with no accent is nearly always "of the")
      if (plain === 'do' && !token.cap && named(i + 1) && (/^(?:até|ao|pro|pra)$/.test(say(i + 2)) || /^(?:desc|sub|vai|part|sai|escal|acorde|come)/.test(before))) return { letter: '', sure: false };
      if (plain === 'do' && !token.cap && after && !/^(?:,|e|até|sustenido|bemol|agudo|grave|depois)$/.test(after) && !named(i + 1)) return { letter: '', sure: false };
      if (plain === 'do' && !token.cap) return { letter: before === ',' || after === ',' || named(i - 1) || named(i + 1) || /^(?:um|de|o|pro)$/.test(before) ? letter : '', sure: !!named(i - 1) || !!named(i + 1) || (listed && (before === ',' || after === ',')) || (/^(?:um|de|pro)$/.test(before) && (after === '' || after === ',' || after === 'até')) };
      return { letter, sure: listed || supported || token.cap || i === 0 && all.length <= 3 };
    }
    // English: a letter is a name but for "a", which is nearly always the article
    if (letter === 'A') {
      const next = say(i + 1);
      // ("gimme A G")
      if (named(i + 1) && !named(i + 2) && !named(i - 1) && new RegExp(`^(?:${GIVE})$`).test(before)) return { letter: '', sure: false };
      if (token.cap) return { letter, sure: true };
      if (named(i - 1) && (named(i + 1) || !next || next === ',')) return { letter, sure: true };
      if (next === ',' && named(i + 2) && (!before || before === ',')) return { letter, sure: true };
      const place = /^(?:an|to|by|from)$/.test(before) && (!next || next === ',' || next === 'and' || next === 'then');
      return { letter: place ? letter : '', sure: place };
    }
    return { letter, sure: listed || supported || token.cap || all.length <= 3 };
  });
}

// ---- What is asked for

const COUNT: Record<VoiceLang, string> = {
  pt: 'uma|um|duas|dois|três|quatro|cinco|seis|sete|oito',
  en: 'one|two|three|four|five|six|seven|eight|couple',
};
const many = (said: string | undefined, lang: VoiceLang): number => (said === 'couple' ? 2 : said ? (NUM[lang][said] ?? 1) : 1);
export const NTH: Record<VoiceLang, Record<string, number>> = {
  pt: { primeir: 1, segund: 2, terceir: 3, quart: 4, quint: 5, sext: 6, sétim: 7, oitav: 8 },
  en: ORD.en,
};
const AWAY = {
  pt: 'apag\\p{L}*|tir[aeo]\\p{L}*|remov\\p{L}*|delet\\p{L}*|exclu\\p{L}*|cort[ae]\\p{L}*|elimin\\p{L}*|arranc\\p{L}*|limp[ae]|some com|joga fora|risc[ae]|elimin\\p{L}*',
  en: 'take(?=.* (?:out|off|away|back)\\b)(?! (?:it|us|me) (?:right )?back to)|delete|erase|remove|get rid of|scratch|scrap|trash|axe|nix|strike|chop|cut|drop(?! (?:an?|in|down)\\b)|lose|kill|ditch|wipe|toss(?! in)|pull|knock off|scrub|cross out|dump|clear|bin|yank|nuke',
};
export const has = (line: string, pattern: string): RegExpExecArray | null => new RegExp(`(?<![\\p{L}\\d])(?:${pattern})(?![\\p{L}\\d])`, 'iu').exec(line);

interface Asked {
  events: string[];
  /** What was said besides it. */
  rest?: string;
}

/** The first length said by its name. ("The whole song" and "half of it" say none.) */
export const lengthNamed = (said: Token[], lang: VoiceLang): string => said.map(({ w }, i) => (lang === 'pt' || !/^(?:whole|half)$/.test(w) || /^(?:notes?|)$/.test(said[i + 1]?.w ?? '') ? DUR[lang][w] : undefined)).find(Boolean) ?? '';

/** The name of one note said alone. */
const nameIn = (said: string, lang: VoiceLang): string => noteIn(lang === 'pt' ? `um ${said}` : said.replace(/^[a-g]/, (letter) => letter.toUpperCase()), lang);

/** The letter and the accidental of a note written: "F#8@5" is "F#". */
export const nameOf = (event: string): string => /^[A-G](?:##|bb|[#bn])?/.exec(event)?.[0] ?? '';
export const lengthOf = (event: string): string => /^(?:R|[A-G](?:##|bb|[#bn])?)(\d+)/.exec(event)?.[1] ?? '';
export const longer = (length: string, by: number): string => LONGER[Math.min(LONGER.length - 1, Math.max(0, LONGER.indexOf(length.replace('.', '')) - by))] ?? '4';

/** The last note named in a piece of the phrase, with its accidental: "por um lá bemol". */
export function noteIn(line: string, lang: VoiceLang, first = false): string {
  const all = tokens(line, lang);
  const found = notes(all, lang);
  const at = first ? found.findIndex(({ letter }) => letter) : found.findLastIndex(({ letter }) => letter);
  return at < 0 ? '' : found[at].letter + (ACC[lang][all[at + 1]?.w] ?? '');
}

/** All the notes named in it. */
export function named(line: string, lang: VoiceLang): string[] {
  const all = tokens(line, lang);
  return notes(all, lang).flatMap(({ letter }, i) => (letter ? [letter + (ACC[lang][all[i + 1]?.w] ?? '')] : []));
}

/** Nothing but the accidental that a note written should have: whoever stops in the middle of "dó… sustenido" ends the phrase there, and goes
 *  on in the next one. "Esse sol é bemol" and "that G is flat" name the note. */
const SIGN: Record<VoiceLang, RegExp> = {
  pt: /^(?:(?:e|ah|ai|aí|ih|opa|então|não|na verdade|aliás|quer dizer|digo|só que|mas|desculpa)[\s,.]+)*(?:(?:[ao]|ess[ae]|aquel[ae]|est[ae])\s+(?:últim[ao]\s+)?(?:nota\s+)?(?:(d[óo]|r[ée]|mi|f[áa]|sol|l[áa]|si)\s+)?(?:(?:aí|aqui|ali)[\s,]+)*)?(?:(?:na verdade|só que)[\s,]+)*((?:é|era|fica|ficou|vai ser|tem que ser|com)\s+)?(?:um\s+)?(sustenido|bemol|bequadro|natural)(?:[\s,]+(?:tá|viu|sabe|né|por favor|aí))*[\s.!?…]*$/iu,
  en: /^(?:(?:and|oh|ah|no|wait|sorry|actually|i mean|but|oops)[\s,.]+)*(?:(?:the|that|this)\s+(?:last\s+)?(?:(?:one|note)\s+)?(?:([a-g])\s+)?)?(?:actually[\s,]+)?((?:is|was|should be|has to be|it's|that's|it is|it was|it should be|make (?:it|that))\s+)?(sharp|flat|natural)(?:[\s,]+(?:please|okay|though))*[\s.!?…]*$/iu,
};
function signed(line: string, lang: VoiceLang, written: string[]): string {
  const [, letter = '', is, sign] = SIGN[lang].exec(line) ?? [];
  if (!sign || (letter && !is)) return '';
  const named = letter && noteIn(lang === 'pt' ? `um ${letter}` : letter.toUpperCase(), lang)[0];
  const at = written.findLastIndex((one) => nameOf(one) && (!letter || nameOf(one)[0] === named));
  return at < 0 ? '' : setTo(written.length - at, nameOf(written[at])[0] + ACC[lang][sign.toLowerCase()]);
}

/** Which note of those written is spoken of, counted from the end (1 is the last); 0 when it is none of them. */
export function which(line: string, lang: VoiceLang, written: string[]): number {
  const pt = lang === 'pt';
  if (has(line, pt ? 'penúltim[oa]' : 'second to last|next to last')) return written.length > 1 ? 2 : 0;
  if (has(line, pt ? 'últim[oa]' : 'last')) return 1;
  if (written.length % 2 && written.length > 1 && has(line, pt ? 'do meio' : 'middle')) return (written.length + 1) / 2;
  const nth = has(line, pt ? `(${Object.keys(NTH.pt).join('|')})[oa]` : `(${Object.keys(NTH.en).join('|')})(?= (?:note|one|[a-g])\\b)`);
  if (nth) {
    const n = NTH[lang][nth[1].toLowerCase()];
    return n > written.length ? 0 : has(line, pt ? 'de trás|do fim' : 'from the end') ? n : written.length - n + 1;
  }
  // ("that G was too short", "faz esse fá mais longo")
  const letter = noteIn(line, lang, true)[0];
  const at = written.findLastIndex((one) => nameOf(one)[0] === letter);
  return !letter ? 1 : at < 0 ? 0 : written.length - at;
}

/** Taking away, putting right, repeating, going somewhere, hearing it, and how the next notes are. */
function asked(line: string, lang: VoiceLang, about: About): Asked | null {
  const { written } = about;
  const pt = lang === 'pt';
  const count = COUNT[lang];
  const nth = Object.keys(NTH[lang]).join('|');
  const away = has(line, AWAY[lang]);
  const names = notes(tokens(line, lang), lang).filter(({ sure }) => sure).length;

  // "Tira esse sustenido", "that sharp shouldn't be there, take it off"; "that F sounds sour, put a sharp on it"
  const wears = written.findLastIndex((one) => nameOf(one).length > 1);
  if (wears === written.length - 1 && wears >= 0 && has(line, pt
    ? `(?:${AWAY.pt}|sem) (?:(?:ess[ea]|[oa]|aquel[ea]) )?(?:sustenido|bemol)|(?:ess[ea]|aquel[ea]|[oa]) (?:sustenido|bemol) (?:não|tá errad|está errad|sai|sobr)\\p{L}*`
    : "(?:take|lose|drop|remove|delete|get rid of|kill|no|without) (?:off |out )?(?:the|that|this) (?:sharp|flat)|(?:the|that|this) (?:sharp|flat) (?:shouldn't|should not|doesn't|isn't|is wrong|is not|was wrong|wasn't|has to go)")) return { events: [`@fix:${nameOf(written[wears])[0]}`] };
  const onIt = written.length ? has(line, pt ? '(?:põe|coloca|bota|falta|precisa de|mete) (?:um )?(sustenido|bemol|bequadro) (?:nel[ea]|aí|nis[st]o|ness[ae]|nest[ae])(?! (?:dó|ré|mi|fá|sol|lá|si))' : '(?:put|add|stick|throw|slap|needs?) (?:an? )?(sharp|flat|natural) (?:on|to|in front of) (?:it|that|this)(?! (?:[a-g]|key|signature))') : null;
  if (onIt) {
    const named = noteIn(line.slice(0, onIt.index), lang)[0];
    const at = named ? written.findLastIndex((one) => nameOf(one)[0] === named) : written.length - 1;
    if (at >= 0 && nameOf(written[at])) return { events: [setTo(written.length - at, nameOf(written[at])[0] + ACC[lang][onIt[1].toLowerCase()])] };
  }

  // "The second one is sharp", "a do meio é bemol", "that F sharp in the bass should actually be natural"
  const be = written.length ? has(line, pt ? '(?:é|era|fica|(?:tem|tinha) que ser|(?:devia|deveria|precisa) ser) (?:pr?a ser )?(?:um )?(sustenido|bemol|bequadro|natural)' : "(?:is|was|be|been)(?: \\w+ly| supposed to be)? (sharp|flat|natural)(?! [a-g])") : null;
  const head = be ? line.slice(0, be.index) : '';
  if (be && names < 2 && !has(head, pt ? 'não|nem' : "not|\\w+n't") && (has(head, pt ? `(?:${nth})[oa]|do meio` : `(?:${nth})(?: one| note)?|middle`) || noteIn(head, lang).length > 1)) {
    const at = which(head, lang, written);
    const it = at && nameOf(written.at(-at)!);
    if (it) return { events: [setTo(at, it[0] + ACC[lang][be[1].toLowerCase()])] };
  }

  // "Deleta a última nota e troca por um mi", "delete that last one and put an E instead"
  const instead = written.length && away ? has(line, pt ? `(?:${AWAY.pt}) (?:\\p{L}+ ){0,3}?(?:últim[oa]|ess[ea]|aquel[ea]|nota)(?: nota)?(?: aí)?,? (?:e |aí )*(?:troc\\p{L}*(?: el[ea])? por|(?:põe|coloca|bota)(?: no lugar(?: del[ea])?)?) (?:um |o )?((?:dó|ré|mi|fá|sol|lá|si)(?: (?:sustenido|bemol))?)(?: no lugar(?: del[ea])?)?[.!]*$`
    : `(?:${AWAY.en}) (?:\\w+ ){0,3}?(?:last|that|this|note)(?: (?:note|one))?,? (?:and |then )*(?:(?:replace|swap|switch) it (?:with|for)|change it to|make it|(?:put|write)(?: in)?(?= .* instead)) (?:an? )?([a-g](?: (?:sharp|flat))?)(?: instead)?[.!]*$`) : null;
  if (instead && names === 1) return { events: [`@fix:${nameIn(instead[1], lang)}`] };

  // "Tira essas duas últimas", "chop off those last three notes"
  if (away) {
    if (!names && has(line, pt ? '(?:as|ess[ae]s|os) (?:duas|dois)(?: notas?)?' : 'both')) return { events: ['@drop:2'] };
    const mine = has(line, pt ? '(?:que|o que) (?:eu )?(?:falei|disse|cantei)|bobagem|besteira|últim[oa] (?:frase|parte|coisa|trecho|ideia|sequência|escadinha|escala)|ess[ea] (?:frase|parte|trecho|ideia)' : "(?:what|thing|bit|stuff|part) (?:that )?i(?:'ve)? (?:just )?said|whole (?:last )?thing|(?:whole )?last (?:run|sequence|scale|chord progression|blunder|mess|bit|part|phrase|line|thing|idea)");
    if (mine && !names && !has(line, pt ? 'notas?|duas|dois|três|quatro' : 'notes?|two|three|four')) return { events: ['@undo'] };
    if (!names && has(line, pt ? 'nota que (?:você |eu )?(?:acab|escrev)\\p{L}*' : 'note (?:that )?(?:you|i) just')) return { events: ['@drop'] };
    const some = pt ? has(line, `(?:(${count}) )?últim[oa]s?(?: (${count}))?`) : has(line, `last(?: (${count}))?`) ?? has(line, `(?:(${count}) )?last`);
    if (some) {
      const n = many(some[1] ?? some[2], lang);
      return { events: [n > 1 ? `@drop:${n}` : '@drop'] };
    }
    // ("tira esse sol": the last one of that name, when it is the last note)
    const one = names === 1 && written.length && noteIn(line, lang);
    if (one && nameOf(written.at(-1)!)[0] === one[0]) return { events: ['@drop'] };
    if (!names && words(line) < 15 && has(line, pt ? 'tudo|iss[oae]|ess[ae]s?|aquilo|falei|disse|falar|fazer|fiz|escreveu|nota' : 'that|it|everything|all|this|said|wrote|those|them|what')) return { events: ['@undo'] };
  }
  if (!names && has(line, pt ? 'desfa[zç]\\p{L}*|esquece (?:isso|tudo|o que)|cancela|volta atrás|deixa quieto' : 'undo|never ?mind|forget (?:it|that|what)|take (?:that|it) back(?! to)|cancel')) return { events: ['@undo'] };

  if (!names && words(line) < 12 && has(line, pt ? 'últim[oa] (?:mudança|alteração|coisa|ação)' : 'last (?:change|edit|thing|action|step)') && has(line, pt ? 'desf\\p{L}*|tir[ae]|apag\\p{L}*|volt\\p{L}*|esquec\\p{L}*|remov\\p{L}*|cancel\\p{L}*' : 'undo|scrub|scratch|remove|erase|delete|take|drop|forget|kill|lose|revert|cancel')) return { events: ['@undo'] };
  // "Troca o segundo sol por um lá", "change the second G to an A"
  const swap = (pt
    ? /(?<!\p{L})(?:troc|mud|mex|alter|substitu|transform)\p{L}* (?:es[st][ea] |aquel[ea] |[oa] |meu )?(?:(\p{L}+)[oa] |últim[oa] )?(.+?) (?:por|para|pra|pro|em|num) (.+)/iu
    : /\b(?:changed?|switch|swap|turn|make) (?:the |that |this )?(?:(\w+) )?(.+?) (?:to|into|for|with|an?) (.+)/i
  ).exec(line);
  if (swap && written.length) {
    const [, order = '', what, to] = swap;
    const from = noteIn(`${pt ? 'um' : 'the'} ${what}`, lang, true);
    const into = noteIn(to, lang);
    if (into) {
      const n = NTH[lang][order.toLowerCase()];
      const end = has(what, pt ? 'de trás|do fim|do final' : 'from the end|back');
      if (from) {
        const same = written.flatMap((one, i) => (nameOf(one)[0] === from[0] ? [i] : []));
        const at = n ? same[n - 1] : same.at(-1);
        if (at !== undefined) return { events: [setTo(written.length - at, into)] };
      } else if (n && has(what, pt ? 'nota' : 'note')) return { events: [setTo(end ? n : written.length - n + 1, into)] };
      else if (/^(?:last)$/i.test(order) || has(line, pt ? 'últim[oa]' : 'last')) return { events: [`@fix:${into}`] };
    }
  }
  // "A penúltima não é sol, é mi"; "não era mi, era fá sustenido"
  const not = (pt ? /(?<!\p{L})não (?:é|era|foi) (?:um |o )?(.+?),? (?:é|era|foi|tinha que ser|tem que ser|devia ser|deveria ser) (?:pr?a ser |para ser )?(?:um |o )?(.+)/iu : /(?:\bnot|n't) (?:an? |the )?(.+?),? (?:it's|its|it is|it was|but|that's|it should be|it has to be|it must be) (?:gotta be |got to be |supposed to be |meant to be )?(?:an? |the )?(.+)/i).exec(line);
  const place = has(line, pt ? '(antepenúltim)[oa]|(penúltim)[oa]' : '(third to last|third from last)|(second to last|next to last|second from last|(?:one|note)(?: right)? before (?:the )?last(?: one)?)');
  const middle = written.length % 2 ? has(line, pt ? 'nota do meio|do meio' : 'in the middle|middle (?:one|note)') : null;
  if (written.length && (not || place || middle)) {
    const into = noteIn(not && !place && !middle ? `${pt ? 'um' : 'the'} ${not[2]}` : line.slice((place ?? middle)!.index + (place ?? middle)![0].length).replace(pt ? /,? não (?:é |era )?(?:um |o )?(?=[^,]*$).*$/iu : /,? not .*$/i, (tail) => (not ? tail : '')), lang);
    // (a name that is not there was heard wrong: it is the last note)
    const was = not && noteIn(`${pt ? 'um' : 'the'} ${not[1]}`, lang);
    const at = place ? written.length - (place[1] ? 3 : 2) : middle ? written.length >> 1 : was ? (written.findLastIndex((one) => nameOf(one)[0] === was[0]) + 1 || written.length) - 1 : -1;
    const alone = has(line, pt ? '(?:põe|coloca|é|era|faz|bota) (?:um )?(sustenido|bemol|bequadro)' : '(?:make it|put a|add a) (sharp|flat|natural)');
    if (alone && at >= 0) return { events: [setTo(written.length - at, nameOf(written[at])[0] + ACC[lang][alone[1].toLowerCase()])] };
    if (into && at >= 0) return { events: [setTo(written.length - at, into)] };
  }
  const back = has(line, pt ? `(${count}) (?:notas|posições|casas) (?:atrás|pra trás)` : `(${count}) (?:notes|spots|ones) (?:back|ago)`);
  if (back) {
    const into = noteIn(line.slice(back.index + back[0].length).replace(pt ? /,? não (?:um |o |era )?.*$/iu : /,? not .*$/i, ''), lang);
    const n = many(back[1].toLowerCase(), lang);
    if (into && n <= written.length) return { events: [setTo(n, into)] };
  }
  const sign = has(line, pt ? '(sustenido|bemol|bequadro) n[ea]ss[ea] últim[oa]' : '(sharp|flat|natural) (?:on|to) (?:that|the) last');
  if (written.length && sign) return { events: [`@fix:${nameOf(written.at(-1)!)[0]}${ACC[lang][sign[1].toLowerCase()]}`] };
  // "Desce esse ré pra um dó", "queria que aquele mi ali fosse um fá sustenido", "essa nota é um dó, não um ré"; "a B flat instead of that B",
  // "put a sharp on that F"
  if (written.length) {
    const one = pt ? '((?:d[óo]|r[ée]|mi|f[áa]|sol|l[áa]|si)(?: (?:sustenido|bemol))?)' : '([a-g](?:[ -](?:sharp|flat))?)';
    const into = (pt
      ? has(line, `(?:ess[ea]|est[ea]|aquel[ea]) ${one}(?: ali| aí| lá)?(?: (?:devia|deveria|tinha que|tem que|podia))? (?:fosse|seja|virasse|vire|ser|pr[oa]|para|pra|por)(?: ser)? (?:um |uma |o )?${one}`)
      : has(line, `(?<!from )(?:that|this) ${one}(?: there| here)?(?: down| up)? (?:to|into|should be|to be|were|was) (?:an? |the )?${one}`))?.slice(1);
    const instead = (pt
      ? has(line, `${one}(?: aí| ali)?(?: (?:no lugar|em vez|ao invés) d(?:[oea]|ess[ea]|aquel[ea])|,? (?:e )?não (?:é |era )?(?:um|o)) (?:um )?${one}`)
      : has(line, `${one}(?: in)?(?: there| here)?(?: instead of|,? not) (?:that |the |an? )?${one}`))?.slice(1).reverse();
    const signed = has(line, pt ? 'não|nada|tir[ae]\\p{L}*|errad[oa]|sem' : "not?|\\w+n't|wrong|remove|take") ? null : has(line, pt ? '(sustenido|bemol|bequadro) (?:n[eo]ss[ea]|naquel[ea]|n[oa]) (d[óo]|r[ée]|mi|f[áa]|sol|l[áa]|si)' : '(sharp|flat|natural) (?:on|to|onto|in front of) (?:that|the|this) ([a-g])');
    const [from, to] = signed ? [signed[2], ''] : (into ?? instead ?? ['', '']);
    const letter = from && nameIn(from, lang)[0];
    const at = letter ? written.findLastIndex((name) => nameOf(name)[0] === letter) : -1;
    if (at >= 0 && names < 3) return { events: [setTo(written.length - at, to ? nameIn(to, lang) : letter + ACC[lang][signed![1].toLowerCase()])] };
  }
  // "Aquele ré lá atrás era sustenido", "the last A needs a sharp"; "o lá não era sustenido"; "bota fá normal"
  const accidental = written.length ? (pt
    ? /(?<!\p{L})(?:ess[ea]|aquel[ea]|est[ea]|[oa])s? (?:últim[oa] )?(?:nota )?(d[óo]|r[ée]|mi|f[áa]|sol|l[áa]|si)(?!\p{L})(?!.*(?<!\p{L})(?:d[óo]|r[ée]|mi|f[áa]|sol|si) (?:sustenido|bemol))(?:(?!,).){0,40}? (não )?(?:é|era|devia ser|deveria ser|tem que ser|precisa de|precisava de|falta|faltou|leva|pede|tinha) (?:pr?a ser |para ser )?(?:um )?(sustenido|bemol|natural|bequadro)(?!\p{L})/iu
    : /\b(?:the|that|this)(?: last| first| second)? ([a-g])\b(?!.*\b[a-g] (?:sharp|flat)\b)(?:(?!,).){0,30}? (?:(isn't|wasn't|is not|was not|shouldn't be|doesn't need)|is|was|should be|needs|need|gets|wants|has to be|must be)(?: supposed to be)?(?: an?)? (sharp|flat|natural)\b/i
  ).exec(line) : null;
  if (accidental) {
    const letter = noteIn(pt ? `um ${accidental[1]}` : accidental[1].toUpperCase(), lang)[0];
    const at = written.findLastIndex((one) => nameOf(one)[0] === letter);
    if (at >= 0) return { events: [setTo(written.length - at, letter + (accidental[2] ? '' : ACC[lang][accidental[3].toLowerCase()]))] };
  }
  const plain = has(line, pt ? '(d[óo]|r[ée]|mi|f[áa]|sol|l[áa]|si) (?:normal|natural|bequadro)' : '([a-g]) natural');
  if (plain && written.length && has(line, pt ? 'aquel[ea]|ess[ea]|errad[oa]|nada a ver|não' : 'that|this|wrong|not')) {
    const letter = noteIn(pt ? `um ${plain[1]}` : plain[1].toUpperCase(), lang)[0];
    const at = written.findLastIndex((one) => nameOf(one)[0] === letter && nameOf(one).length > 1);
    if (at >= 0) return { events: [setTo(written.length - at, letter)] };
  }
  // ("desce esse ré uma oitava": the last note)
  if (written.length && names < 2 && nameOf(written.at(-1)!) && has(line, pt ? 'ess[ea]|est[ea]|aquel[ea]|últim[oa]' : 'that|this|last') && !has(line, pt ? 'parte|trecho|mão|frase|notas' : 'part|section|hand|phrase|bit|line|notes')) {
    const by = names && noteIn(line, lang)[0] !== nameOf(written.at(-1)!)[0] ? null : has(line, pt ? '(?:uma )?oitava (?:(pra cima|para cima|acima|mais alta)|pra baixo|para baixo|abaixo|mais baixa)|(sobe|suba|subir|levanta) (?:\\p{L}+ ){0,3}?(?:uma )?oitava|(?:desce|desça|descer|abaixa) (?:\\p{L}+ ){0,3}?(?:uma )?oitava' : '(?:an |one )?octave (?:(up|higher|above)|down|lower|below)|(up|raise)(?: \\w+){0,3}? an octave|(?:down|lower|drop)(?: \\w+){0,3}? an octave');
    if (by) return { events: [by[1] ?? by[2] ? '@up' : '@down'] };
  }
  const wrong = has(line, pt ? 'deix\\p{L}*(?=.*(?:long|curt|comprid|demorad|mínima|breve|colcheia))|(?:ficou|tá|está|é) (?:\\p{L}+ ){0,2}?(?:baix|alt|grav|agud|estranh|ruim|feio)\\p{L}*|along\\p{L}*|encurt\\p{L}*|ajust\\p{L}*|passa|dur\\p{L}*|dobro|metade|era pr?a ser|era para ser|era|eram|tinha que ser|tem que ser|devia ser|deveria ser|deve ser|na verdade|errad[oa]|esqueci|viu|faz virar|vira|troca|muda|mexe|altera|estica|segur\\p{L}*|põe|fica' : "(?:bring|move|raise|lower|take|drop|push) (?:it|that)(?: \\w+)? to|was supposed to be|supposed to be|should(?: actually)? be|should have been|was|is|make|turn|actually|instead|wrong|meant|flatten|sharpen|not|hold|let|double|twice|could|stretch");
  if (written.length && wrong) {
    // "A terceira nota de trás pra frente era um lá", "o primeiro ali é um si"
    const which = new RegExp(pt ? `(?<!\\p{L})(${nth})[oa](?: nota)?(?!\\p{L})` : `\\b(${nth})\\b`, 'iu').exec(line);
    const after = which && line.slice(which.index + which[0].length);
    const into = after && noteIn(after.replace(pt ? /,? não (?:um |o |era )?.*$/iu : /,? not .*$/i, ''), lang);
    if (which && into && !new RegExp(pt ? `(?<!\\p{L})(?:${nth})[oa](?!\\p{L}).*(?<!\\p{L})(?:${nth}|últim)[oa](?!\\p{L})` : `\\b(?:${nth})\\b.*\\b(?:${nth}|last)\\b`, 'iu').test(line)) {
      const n = NTH[lang][which[1].toLowerCase()];
      const end = has(line, pt ? 'de trás|do fim|do final' : 'from the end|back|to last');
      if (n <= written.length) return { events: [setTo(end ? n : written.length - n + 1, into)] };
    }
    // "Essa última era pra ser um fá sustenido", "esse mi aí na verdade é bemol", "that E should be flat"
    const last = has(line, pt ? 'últim[oa]|ess[ae]|aquel[ea]|(?:nota )?de agora' : 'last|that|this');
    const old = nameOf(written.at(-1)!);
    if (last && old && !NTH[lang][swap?.[1]?.toLowerCase() ?? '']) {
      const tail = line.slice(last.index + last[0].length).replace(pt ? /,? (?:e )?não (?:(?:um|o|era|é) )?\S+(?: \S+)?$/iu : /,? not (?:an? |the )?\S+(?: \S+)?$/i, '');
      const said = tokens(tail, lang);
      const found = notes(said, lang).map(({ letter }, i) => ({ letter, acc: ACC[lang][said[i + 1]?.w] ?? '' })).filter(({ letter }) => letter);
      const sign = said.map(({ w }) => ACC[lang][w]).find(Boolean) ?? (has(line, 'flatten') ? 'b' : has(line, 'sharpen') ? '#' : '');
      const to = found.at(-1);
      const named = found.length > 1 && found[0].letter !== old[0] ? written.findLastIndex((one) => nameOf(one)[0] === found[0].letter) : -1;
      if (to && named >= 0 && has(line, pt ? 'era|devia|deveria|é|ser' : 'should|supposed|was|is')) return { events: [setTo(written.length - named, to.letter + to.acc)] };
      if (to && found.length <= 2 && (to.letter + to.acc !== old || found.length > 1)) {
        // ("esse último sol aí é sustenido": its own name, and the sign further on)
        if (found.length === 1 && to.letter === old[0] && !to.acc && sign) return { events: [`@fix:${old[0]}${sign}`] };
        if (!(found.length === 1 && to.letter === old[0] && !to.acc)) return { events: [`@fix:${to.letter}${to.acc}`] };
      }
      if ((!to || to.letter === old[0]) && sign) return { events: [`@fix:${old[0]}${sign}`] };
      if (found.length <= 1) {
        const length = lengthNamed(said, lang);
        if (length) return { events: [`@fix:${length}${has(tail, pt ? 'pontuad[oa]' : 'dotted') ? '.' : ''}`] };
        const beats = has(tail, pt ? `(${count}|meio|meia) (?:tempos?|batidas?)` : `(${count}|half|a) (?:a )?beats?`);
        const lasts = beats && BEATS[NUM[lang][beats[1].toLowerCase()] ?? (/^(?:meio|meia|half)$/i.test(beats[1]) ? 0.5 : 1)];
        if (lasts) return { events: [`@fix:${lasts}`] };
        const twice = has(tail, pt ? '(dobro)|(metade)' : '(double|twice)|(half (?:as long|the (?:length|time)))');
        if (twice && lengthOf(written.at(-1)!)) return { events: [`@fix:${longer(lengthOf(written.at(-1)!), twice[1] ? 1 : -1)}`] };
        const now = lengthOf(written.at(-1)!);
        if (now && has(tail, pt ? 'long[oa]|comprid[oa]|maior|demorad[oa]|estica|segura' : 'longer|stretch|hold')) return { events: [`@fix:${longer(now, 1)}`] };
        if (now && has(tail, pt ? 'curt[oa]|curtinh[oa]|menor|rápid[oa]|rapidinh[oa]' : 'shorter|quicker|faster')) return { events: [`@fix:${longer(now, -1)}`] };
      }
    }
  }

  // "Daqui pra frente é tudo colcheia", "we're taking the next notes up an octave"
  const onward = has(line, pt ? 'daqui (?:pra|para a|em) (?:frente|diante)|a partir (?:de agora|daqui)|de agora em diante|agora (?:é|vai ser|faz|em|tudo)(?: tudo| todas)?|muda o ritmo|(?:o|as) próxim[oa]s|(?:(?:d?as|nas|pras) )?(?:notas|figuras) (?:seguintes|que vêm)|(?:agora )?a gente vai|vamos (?:pro|para|subir|descer)|o resto|o que v(?:em|ier)' : 'from (?:now|here|this point|here on)(?: on| out| forward| onwards?)?|after this|(?:all )?the upcoming|coming up|(?:the|these|those|this|my) next (?:\\w+ )?(?:notes?|ones?|lines?|parts?|bits?|section|phrase|few|bunch|measures?|bars?|two|three|four|five|six)|what comes next|for a (?:bit|while)|the rest|going forward|onwards?|make the next');
  if (onward && names < 2 && !has(line, pt ? 'pausa|silêncio' : 'rest')) {
    const events: string[] = [];
    const said = tokens(line, lang);
    const length = lengthNamed(said, lang);
    if (length && !names) events.push(`@duration:${length}${has(line, pt ? 'pontuad[oa]s?' : 'dotted') ? '.' : ''}`);
    const half = !length && has(line, pt ? 'meio tempo' : 'half beats?');
    if (half) events.push('@duration:8');
    const by = octaveAsked(line, lang, about.octave);
    if (by) events.push(`@octave:${by}`);
    if (events.length) return { events };
  }

  if (!names && has(line, pt ? 'd(?:o|esde o) (?:começo|início|comecinho)' : 'from the (?:very )?(?:top|beginning|start)') && !has(line, pt ? 'volt\\p{L}*|vai|vamos|escrev\\p{L}*' : 'back|go|write')) return { events: ['@start'] };
  if (!names && !pt && has(line, '(?:back|go|take|return).*(?:beginning|start|top).*(?:try|hear|run|listen|play)')) return { events: ['@start'] };
  // "Sobe pra oitava de cima agora", "joga a mão lá na ponta aguda"
  if (!names && !again_(line, lang) && !has(pt ? line : line.replace(/\b(?:for|in|on) this (?:next )?(?:part|section|phrase|bit|line|passage|one)\b/gi, ' '), pt ? 'últim\\p{L}*|ess[ae]s?|iss[oa]|aquel\\p{L}*' : 'last|that|this|those|it')) {
    const by = octaveAsked(line, lang, about.octave);
    if (by && words(line) < 16) return { events: [`@octave:${by}`] };
  }
  if (!names && !written.length) {
    const up = has(line, pt ? '(?:sob|sub|vai|vamos|pul|pass|jog)\\p{L}* (?:pr?a|para a) oitava de cima|oitava de cima|ponta aguda' : '(?:up|higher) (?:to|in|into) the next octave|(?:next|higher) octave');
    const down = has(line, pt ? 'oitava de baixo|ponta grave' : '(?:lower|bottom) octave');
    if (up || down) return { events: [`@octave:${about.octave + (up ? 1 : -1)}`] };
  }

  // "Quero ouvir como ficou", "solta o som desde o começo"
  if (!names && !has(line, pt ? 'não (?:toca|quero)|para de tocar|pausas?|silêncio|baixinho|suave|suavemente|fraquinho|bem forte' : "don't|softly|quietly|loudly|rests?")) {
    const play = has(line, pt ? 'ouvir|escutar|toca|tocar|solta o som|(?:dá|solta|aperta) (?:[oa] )?(?:play|reprodução)|play|reproduz\\p{L}*' : 'hear|listen|play|press play|(?:how|what)(?: \\w+){0,5} sounds?(?: like)?|sounds? so far');
    const what = has(line, pt ? 'como|começo|início|som|isso|música|partitura|pra mim|para mim|parte|trecho|tudo|play|daqui|aqui|melodia|ver|aí|checar' : 'it|that|this|top|beginning|start|back|song|tune|here|score|what|press|transition|part');
    const again = has(line, pt ? 'mesm[oa]|faz (?:isso )?de novo|repete' : 'one more time|once more|again|same');
    if (play && what && !again && !has(line, pt ? 'compasso' : 'measure|bar')) return { events: [has(line, pt ? 'daqui|aqui|parte|trecho' : 'here|part') && !has(line, pt ? 'começo|início' : 'top|beginning|start') ? '@play' : '@start'] };
  }

  const from = has(line, pt ? '(?:ouvir|escutar|toca\\p{L}*).*compasso (?:número )?(\\p{L}+)' : '(?:hear|listen|play).*(?:measure|bar)(?: number)? (\\w+)');
  if (from && measureOf([from[1].toLowerCase()], lang)) return { events: [`@goto:${measureOf([from[1].toLowerCase()], lang)}`, '@play'] };

  // "Vamos pro compasso cinco, e lá você escreve um fá"
  const to = has(line, pt ? 'compasso (?:número )?(\\p{L}+(?: e \\p{L}+)?|\\d+)' : '(?:measure|bar)(?: number)? (\\w+(?: \\w+)?)');
  const nthMeasure = has(line, pt ? `(${nth})o compasso` : `(${nth}) (?:measure|bar)`);
  if (nthMeasure && !to) return { events: [`@goto:${NTH[lang][nthMeasure[1].toLowerCase()]}`], rest: line.slice(nthMeasure.index + nthMeasure[0].length) };
  if (to) {
    const words = to[1].toLowerCase().split(' ');
    const measure = measureOf(words, lang) ?? measureOf(words.slice(0, 1), lang);
    const used = measureOf(words, lang) ? to[0].length : to[0].length - words.slice(1).join(' ').length;
    if (measure) return { events: [`@goto:${measure}`], rest: line.slice(to.index + used) };
  }
  const beside = has(line, pt ? '(próximo compasso|compasso seguinte)|(compasso anterior|compasso de antes)' : '(next (?:measure|bar))|(previous (?:measure|bar)|(?:measure|bar) before)');
  if (beside && !has(line, pt ? 'repete|copia|duplic\\p{L}*' : 'repeat|copy|duplicate')) return { events: [beside[1] ? '@goto:+' : '@goto:-'], rest: `${line.slice(0, beside.index)} ${line.slice(beside.index + beside[0].length)}` };
  if (!names && has(line, pt ? '(?:volt|vai|vamo|começ|leva)\\p{L}*.*(?:começo|início|inicio)' : '(?:back|go|take|return).*(?:beginning|start|top)')) return { events: ['@goto:1'] };

  // "Repete essas quatro notas uma oitava acima", "do the same thing one more time"
  const again = has(line, pt ? 'rep[ei]t(?!iç)\\p{L}*|reitere|duplic\\p{L}*|de novo|quase a mesma coisa|mais um[a]? igual|novamente|outra vez|mais uma vez|igualzinho|bis|mesma coisa|mesm[oa]s (?:notas|trecho|coisas?)|copia' : 'again|repeat|one more time|once more|same (?:thing|notes|phrase|bit|line|four|three|two)|ditto|copy|duplicate');
  if (again && names < 1) {
    const by = has(line, pt ? '(?:uma )?oitava (acima|abaixo)|oitava mais (alta|baixa|aguda|grave)|(agudo|grave)' : 'octave (up|down|higher|lower|above|below)|(up|down) an octave');
    const some = has(line, `(${count}) (?:notas|notes|últim[oa]s)`) ?? has(line, `last (${count})`);
    if (written.length && has(line, pt ? 'mesma nota|essa nota' : 'same note|that note')) return { events: [written.at(-1)!] };
    if (!by && !some) return { events: ['@repeat'] };
    const n = some ? many(some[1], lang) : written.length;
    if (!written.length) return { events: ['@repeat'] };
    const sign = !by ? 0 : /acima|alta|agud|up|higher|above/i.test(by.slice(1).filter(Boolean)[0] ?? '') ? 1 : -1;
    return {
      events: written.slice(-n).map((one) => {
        const at = /@(\d)/.exec(one)?.[1];
        return one.startsWith('R') || !sign ? one : `${one.replace(/@\d/, '')}@${Number(at ?? about.octave) + sign}`;
      }),
    };
  }
  return null;
}
const again_ = (line: string, lang: VoiceLang): boolean => !!has(line, lang === 'pt' ? 'repet\\p{L}*|copi\\p{L}*|duplic\\p{L}*|de novo|outra vez|mesm\\p{L}*' : 'repeat|copy|again|same|duplicate|once more|one more');
export const setTo = (fromEnd: number, name: string): string => (fromEnd === 1 ? `@fix:${name}` : `@set:${fromEnd}:${name}`);

/** The octave asked for, as MuseScore's number, or 0. */
export function octaveAsked(line: string, lang: VoiceLang, now: number): number {
  const pt = lang === 'pt';
  const numbered = has(line, pt ? 'oitava (?:do dó )?(\\p{L}+|\\d)|dó (dois|três|quatro|cinco|seis|\\d)' : 'octave (\\w+)');
  const said = numbered && (numbered[1] ?? numbered[2]);
  const n = said ? (NUM[lang][said.toLowerCase()] ?? Number(said)) : 0;
  if (n >= 1 && n <= 7) return octaveMeant(n, lang);
  const up = has(line, pt ? 'oitava (?:acima|mais (?:alta|aguda))|(?:sobe|subir|subindo) (?:uma )?oitava|(?:mais|pro|oitava|região|registro) agud[oa]' : 'up an octave|octave (?:up|higher|above)|high(?:er)? octave|(?:upper|high|higher) register');
  const down = has(line, pt ? 'oitava (?:abaixo|mais (?:baixa|grave))|(?:desce|descer|descendo) (?:uma )?oitava|(?:mais|pro|oitava|região|registro) grave' : 'down an octave|octave (?:down|lower|below)|low(?:er)? octave|(?:lower|low|bottom) register');
  return up ? now + 1 : down ? now - 1 : 0;
}

// ---- The notes

/** A note, a chord or a rest being put together. */
interface Put {
  names: string[];
  length?: string;
  octave?: string;
  tuplet?: number;
  marks?: string;
  /** The clause it was said in. */
  clause: number;
  sure: boolean;
  /** Its length was said only in comparison ("mais longo"): the ones after it are as before. */
  relative?: boolean;
  /** Of a rest: which word it is. */
  at?: number;
  /** Of "de dó até sol". */
  run?: boolean;
  /** Which part of the phrase, between one "then" and the next. */
  part?: number;
  /** Its notes are those of a chord said by its name. */
  named?: boolean;
}

/** Who asks for something to be written says one of these. */
const WRITE: Record<VoiceLang, string> = {
  pt: 'põe|ponha|coloc\\p{L}*|bot[ae]\\p{L}*|escrev\\p{L}*|faz|faça|fazer|manda|mandar|joga|começ\\p{L}*|comec\\p{L}*|termin\\p{L}*|quero|queria|vem|sobe|subindo|desce|desci|descendo|volta|cai|pula|cabia|cabe|deixa|grava|anota|toca|repete|fecha|morre|entra|segue|soar|dá|vamos|agora|depois|primeir[oa]|últim[oa]|nota|notas|melodia|usa|adiciona|acrescenta|insere|inclui|marca|marque|desenh\\p{L}*|anot\\p{L}*|mete|lanç\\p{L}*|solt\\p{L}*|pux\\p{L}*|encaix\\p{L}*|crav\\p{L}*|traz|larg\\p{L}*|segur\\p{L}*|sustent\\p{L}*|pint\\p{L}*|tasc\\p{L}*|toqu\\p{L}*',
  en: "put|write|start|begin|give|gimme|drop|throw|add|want|hit|slap|go|end|finish|play|make|leave|jump|step|move|come|let's|then|note|notes|first|last|run|stack|hold|tack|try|glide|slide|follow\\w*|need|do|get|now|fit|place|insert|sing|just|draw|blow|stick|toss|pop|lay|slide|bring|strike|grab|let|set|mark|jot|pluck|strum",
};
const TOGETHER: Record<VoiceLang, string> = { pt: 'junt(?:inh)?[oa]s?|ao mesmo tempo|empilh\\p{L}*|acorde|num bloco(?: só)?', en: 'together|same time|stack|stacked|chord|combo|at once' };
const ALL: Record<VoiceLang, string> = { pt: 'tudo|todas|todos|isso tudo|cada uma|cada', en: 'all|everything|each|every' };
const UP: Record<VoiceLang, string> = { pt: 'sobe|subindo|subir|pra cima|para cima', en: 'up|rise|climb|ascending' };
const DOWN: Record<VoiceLang, string> = { pt: 'desce|desci|descendo|descer|pra baixo|para baixo|caindo|cai', en: 'down|descend|descending|fall' };

/** Where a phrase begins to say something else: how long, how high and how many are of what is around them. */
const CUT: Record<VoiceLang, Set<string>> = {
  pt: new Set([',', 'depois', 'aí', 'então', 'sobe', 'desce', 'termina', 'volta', 'fecha', 'cai', 'morre', 'joga', 'manda']),
  en: new Set([',', 'then', 'and', 'followed', 'next']),
};

/** @param asked it is known to ask for notes, whatever its words */
export function sing(line: string, lang: VoiceLang, about: About, asked = false): string[] {
  const pt = lang === 'pt';
  const all = tokens(line, lang);
  const found = notes(all, lang);
  const w = (i: number): string => all[i]?.w ?? '';
  const put: Put[] = [];
  /** Lengths said of all, of the first ones and of the last. */
  let every = '';
  const spans: { from: 'first' | 'last'; many: number; length: string }[] = [];
  /** A length said before its notes. */
  let next: { length: string; many: number; relative?: boolean } | null = null;
  let octaveNext = '';
  /** "Desce rapidinho de lá até ré": said before the run. */
  let quickly = '';
  let clause = 0;
  /** What comes before and after a "then"; and the parts said to be together. */
  let part = 0;
  const together = new Set<number>();
  let tuplet = 0;
  let marks = '';
  let evidence = has(line, TOGETHER[lang]) || (pt && has(line, '(?:um|num|pro) (?:dó|ré|mi|fá|lá|si)(?! menor)')) ? 1 : 0;
  if (asked) evidence += 1;
  let not = false;
  let dotted = false;
  /** A rest was said, and its length not yet. */
  let quiet: Put | null = null;
  const last = (): Put | undefined => put.at(-1);
  /** ("um dó e um mi pro pessoal cantar junto": it is they who are together) */
  const near = (i: number): boolean => !pt || !/^junt/.test(w(i)) || found.slice(Math.max(0, i - 5), i + 4).some(({ letter }) => letter);
  const joined = has(line, TOGETHER[lang]);
  /** ("put a C, E, and G chord": of all of them, and not a G major) */
  const listed = (i: number): boolean => !pt && w(i - 1) === 'and' && put.length > 1 && !!(found[i - 2]?.letter || found[i - 3]?.letter);
  /** How many notes are said one after another from there, with nothing but commas and an "and" between them ("a quick C, D, E and F"). */
  const inRow = (i: number): number => {
    let n = 0;
    for (; w(i) === ',' || w(i) === 'and' || found[i]?.letter || (n && ACC[lang][w(i)]); i += 1) if (found[i]?.letter) n += 1;
    return n > 2 ? n : 1;
  };
  const alone = has(line, pt ? 'nota por nota|uma a uma|separad[oa]s?' : 'one by one|separately');
  /** Gives a length to what it is said of. */
  const long = (length: string, i: number, size: number, plural: boolean): void => {
    evidence += 1;
    const to = length + (dotted || (pt ? /^pontuad/.test(w(i + size)) : false) ? '.' : '');
    dotted = false;
    if (quiet) {
      Object.assign(quiet, { length: to, relative: false });
      quiet = null;
      return;
    }
    // "As três primeiras são semínimas e a última é mínima"
    const behind = all.slice(Math.max(0, i - 6), i).map((one) => one.w).join(' ');
    const firsts = pt ? new RegExp(`(?:(${COUNT.pt}) )?(primeir|últim)[oa]s?(?: (${COUNT.pt}))?(?: notas?)? (?:é|são|em|como|de|fica|vai ser)(?: uma| um)?$`, 'u').exec(behind) : new RegExp(`(first|last)(?: (${COUNT.en}))?(?: one| ones| notes?)? (?:is|are|as|in|be)(?: an?)?$`).exec(behind);
    if (firsts) {
      const said = pt ? firsts[1] ?? firsts[3] : firsts[2];
      spans.push({ from: /primeir|first/.test(firsts[0]) ? 'first' : 'last', many: many(said, lang), length: to });
      return;
    }
    const before = [w(i - 1), w(i - 2), w(i - 3)];
    if (before.some((one) => new RegExp(`^(?:${ALL[lang]})$`).test(one)) || (pt && /tudo rapidinho em$|isso tudo(?: em)?$/.test(behind)) || (!pt && /quick$|fast$/.test(behind.replace(/ ,$/, '')) && plural)) {
      every = to;
      return;
    }
    // Before its notes ("duas colcheias, sol e lá", "eighth note C"), or after the note ("um sol de mínima", "si bemol, uma mínima")
    let at = i + size;
    while (/^(?:notes?|note|pontuad[oa]s?|de|em|com|,|:|the|on|for|of|no|na|um|uma|o|a|an|como|as)$/.test(w(at)) && !found[at]?.letter) at += 1;
    const linked = pt ? /^(?:de|em|com|como|duração|por|numa|uma|é|são|for|fazer)$/.test(w(i - 1)) : /^(?:as|for|a|an|in|is|of|like|with)$/.test(w(i - 1));
    const mine = last();
    const close = mine && mine.clause === clause && (mine.length === undefined || !next);
    const number = NUM[lang][w(i - (/^(?:fast|quick|little|short|long)$/.test(w(i - 1)) ? 2 : 1))] ?? 0;
    if (found[at]?.letter && !(close && linked && !number && w(i + size) !== '' && w(i + size) === ',')) next = { length: to, many: number > 1 ? number : plural ? 99 : 1 };
    else if (mine && plural && number < 2) for (const one of put) one.length ??= to;
    // ("uma escadinha de dó até sol em colcheia", "dó, ré, mi e fá em colcheia")
    else if (mine && pt && w(i - 1) === 'em' && number < 2 && (mine.run || (put.length > 2 && put.every((one) => one.length === undefined && !one.relative && one.names.length)))) for (const one of put) one.length ??= to;
    // ("um dó e um ré bem curtos, de colcheia")
    else if (mine && put.length > 1 && put.every((one) => one.relative)) for (const one of put) Object.assign(one, { length: to, relative: false });
    else if (mine) Object.assign(mine, { length: to, relative: false });
    else next = { length: to, many: plural ? 99 : 1 };
  };

  for (let i = 0; i < all.length; i += 1) {
    const one = w(i);
    if (CUT[lang].has(one)) clause += 1;
    if ((pt ? /^(?:depois|então)$/ : /^(?:then|followed)$/).test(one) || (one === ',' && (pt ? /^(?:aí|agora)$/ : /^(?:now)$/).test(w(i + 1)))) part += 1;
    if (new RegExp(`^(?:${TOGETHER[lang]})(?!\\p{L})`, 'u').test(all.slice(i, i + 4).map((token) => token.w).join(' ')) && near(i)) together.add(part);
    if (one === ',') continue;
    const ahead = all.slice(i, i + 7).map((token) => token.w).join(' ');
    let hit: RegExpExecArray | null;

    // "De dó até sol", "from C up to G"
    hit = null;
    const { letter } = found[i];
    // ("um lá grave, lá no dó 2")
    if (letter === 'C' && pt && /^(?:no|na|do)$/.test(w(i - 1)) && last()?.names.length && NUM.pt[w(i + 1)] >= 1 && /^(?:,|quer|ou|e|depois|)$/.test(w(i + 2))) {
      last()!.octave = String(octaveMeant(NUM.pt[w(i + 1)], lang));
      evidence += 1;
      i += 1;
      continue;
    }
    if (letter) {
      const sign = ACC[lang][w(i + 1)] ?? '';
      let at = i + (sign ? 2 : 1);
      const gap: string[] = [];
      // ("do dó três até o sol quatro")
      const own = NUM[lang][w(at)];
      if (own >= 1 && own <= 7 && (pt ? /^(?:até|pro|ao)$/ : /^(?:up|down|to|all)$/).test(w(at + 1))) at += 1;
      else if (own) at = i + (sign ? 2 : 1);
      const numbered = at > i + (sign ? 2 : 1) ? own : 0;
      while (at < all.length && gap.length < 8 && !found[at].letter) gap.push(w(at++));
      const between = gap.join(' ');
      const to = found[at]?.letter;
      const starts = pt ? /^(?:de|do|desde)$/.test(w(i - 1)) || /^(?:de|do|desde)$/.test(w(i - 2)) : /(?:^| )from (?:a |the |that |this )?(?:low |high |middle )?$/.test(`${all.slice(Math.max(0, i - 4), i).map((token) => token.w).join(' ')} `) || (!!to && /^(?:run|scale|walk|walkup|line|riff|climb|slide|glissando)$/.test(w(at + 1) || '') && /^(?:up |down )?to$/.test(between));
      const goes = pt ? /^(?:, |e |depois |aí |então |vai )*(?:desc\p{L}*|sub\p{L}*|corre|cai|caindo|escorreg\p{L}*) (?:\p{L}+ ){0,3}?até(?: n?o| ao)?$/u : /^(?:, |and |then )*(?:run|walk|climb|slide|glide|step|go|come)(?: it| up| down| step by step| all the way)* to(?: an?| the)?(?: high| low)?$/;
      // ("starting from that high E, could we step down to a C")
      const walks = !pt && starts && /^(?:, )?(?:(?:can|could|let's|should|you|we|just|and|then|i|want|to) )*(?:run|walk|climb|slide|glide|step|go|come|move)(?: it)? (?:all the way )?(?:up|down) to(?: an?| the)?(?: high| low)?$/.test(between);
      const leaps = has(all.slice(Math.max(0, i - 5), i).map((token) => token.w).join(' '), pt ? 'pul\\p{L}*|salt\\p{L}*' : 'jump\\w*|leap\\w*|skip\\w*');
      const run = to && !leaps && (walks || (pt && /(?<!\p{L})(?:escala|escad\p{L}*)(?!\p{L}).* até(?: o)?$/u.test(between)) || (goes.test(between) && (pt || /step by step|all the way|run|walk/.test(between))) || (pt ? /^até(?: cheg\p{L}*| cair| bater| parar)?(?: n?o| ao)?$|^(?:pro|ao)$/u.test(between) && (between.startsWith('até') || (starts && !!has(line, 'escad\\p{L}*|escala'))) : (starts && /^(?:.* )?(?:up |down )?to(?: an?| the)?(?: high| low)?$/.test(between) && !between.includes(',')) || /^(?:then |and )*(?:run (?:it )?|(?:run|walk|climb|slide|go|glide) (?:it )?all the way |all the way )+(?:up|down) to(?: an?| the)?(?: high| low)?$/.test(between)));
      if (run) {
        const end = ACC[lang][w(at + 1)] ?? '';
        const around = all.slice(Math.max(0, i - 8), at + 6).map((token) => token.w).join(' ');
        const down = !!has(around, DOWN[lang]) && !has(between, UP[lang]);
        const [a, b] = [LETTERS.indexOf(letter), LETTERS.indexOf(to)];
        const from = numbered ? octaveMeant(numbered, lang) : octaveNext && !/high$/.test(between) ? about.octave + (octaveNext === '<' ? -1 : 1) : about.octave;
        const till = NUM[lang][w(at + (end ? 2 : 1))];
        if (numbered && till >= 1 && till <= 7) i = at + (end ? 2 : 1);
        octaveNext = '';
        const steps = down ? (a - b + 7) % 7 || 7 : (b - a + 7) % 7 || 7;
        for (let k = 0; k <= steps; k += 1) {
          const step = a + (down ? -k : k);
          const by = Math.floor(step / 7);
          put.push({ names: [LETTERS[((step % 7) + 7) % 7] + (k === 0 ? sign : k === steps ? end : '')], octave: from + by !== about.octave ? String(from + by) : undefined, clause, sure: true, run: true, length: next?.length ?? (quickly || undefined), relative: next ? next.relative : !!quickly });
        }
        next = null;
        evidence += 2;
        i = Math.max(i, at + (end ? 1 : 0));
        continue;
      }
      // "Um dó agudo, aquele dó 4": the same note, said better
      const better = NUM[lang][w(i + 1)];
      if (pt && put.length && better >= 1 && better <= 7 && last()!.names[0] === letter && /^(?:aquele|esse|o)$/.test(w(i - 1)) && w(i - 2) === ',') {
        last()!.octave = String(octaveMeant(better, lang));
        i += 1;
        continue;
      }
      // "Sol sustenido, não, sol natural": the one before it is taken back
      if (not && put.length && last()!.clause >= clause - 2) put.pop();
      not = false;
      // "Acorde de lá menor", "a C major chord"
      const quality = QUALITY[lang][w(i + (sign ? 2 : 1))] ?? ((pt ? /^acorde(?: de)?$/.test(`${w(i - 2)} ${w(i - 1)}`.trim()) || (w(i - 2) === 'acorde' && w(i - 1) === 'de') || w(i - 1) === 'acorde' : /^(?:chord|triad)$/.test(w(i + (sign ? 2 : 1))) && !listed(i)) && !found[i + (sign ? 2 : 1) + 1]?.letter && !found[i + 1]?.letter ? ('major' as const) : undefined);
      const after = i + (sign ? 2 : 1) + (QUALITY[lang][w(i + (sign ? 2 : 1))] ? 1 : 0);
      const chord = quality && (pt ? true : /chord|triad/.test(ahead) || !!joined || !/^in$/.test(w(i - 1)));
      const seventh = !chord ? null : (pt ? /^(?:com|de) sétima( maior)?/ : /^(?:(?:chord )?with an? )?(major )?(?:seventh|seven)\b/).exec(all.slice(after, after + 5).map((token) => token.w).join(' '));
      const note: Put = { named: !!chord, part, names: quality && chord ? [letter + sign, ...triad(letter, sign, quality, seventh ? (seventh[1] ? 11 : 10) : 0)] : [letter + sign], clause, sure: found[i].sure };
      if (sign) evidence += 1;
      if (quality) evidence += 1;
      if (next) {
        note.length = next.length;
        note.relative = next.relative;
        next.many -= 1;
        if (next.many < 1) next = null;
      }
      if (octaveNext) {
        note.octave = octaveNext;
        evidence += 1;
      }
      octaveNext = '';
      if (tuplet) note.tuplet = tuplet;
      // "Quatro dós", "four Cs", "o mesmo ré quatro vezes"
      const lead = all.slice(Math.max(0, i - 6), i).map((token) => token.w).join(' ');
      const told = pt ? /(?:^| )(duas|três|quatro|cinco|seis|oito) not\p{L}*(?: (?!e )\p{L}+){0,3} (?:de|em|no|do)$/u.exec(lead) : /\b(two|three|four|five|six|eight)(?: \w+){0,2}(?: notes (?:on|of|at)(?: an?| the)?| \w+)?$/.exec(lead);
      const single = !found.slice(i + 1).some((later) => later.letter);
      let times = told && (all[i].many || told[0].endsWith(told[1]) || (/ (?:not\p{L}*|notes) /u.test(told[0]) && single)) ? many(told[1], lang) : 1;
      if ((all[i].many || (/^(?:on|of|no|em|de)$/.test(w(i - 1)) && !found.slice(i + 1).some((later) => later.letter))) && next && next.many < 9) [times, next] = [next.many + 1, null];
      for (let k = 0; k < times; k += 1) put.push({ ...note });
      i += (sign ? 1 : 0) + (quality ? 1 : 0);
      quiet = null;
      continue;
    }

    // How many times
    hit = new RegExp(`^(${COUNT[lang]}) (?:vezes|times)`, 'u').exec(ahead);
    if (hit && put.length) {
      const n = many(hit[1], lang);
      const again = last()!;
      for (let k = 1; k < n; k += 1) put.push({ ...again });
      i += 1;
      evidence += 1;
      continue;
    }
    // "Outro igual", "the same note again"
    hit = (pt ? /^(?:(?:outro|outra|mais (?:um|uma)) (?:igual\p{L}*|del[ea]|dess[ea])|a mesma(?: nota)?(?: de novo| outra vez)?)(?!\p{L})/u : /^(?:another one|(?:the|that) (?:exact |very )?same (?:one|note)(?: again)?)/).exec(ahead);
    const wrote = put.length || !hit ? null : /^([A-G](?:##|bb|[#bn])?)(\d+\.?)((?:\+[A-G][#bn]*)*)(?:@(\d))?/.exec(about.written.at(-1) ?? '');
    if (hit && (put.length || wrote)) {
      // (of the note written before the phrase, only its name: "and then another one, shorter")
      put.push(wrote ? { names: [wrote[1], ...wrote[3].split('+').filter(Boolean)], octave: wrote[4] && Number(wrote[4]) !== about.octave ? wrote[4] : undefined, clause, sure: true, part } : { ...last()!, clause });
      if (wrote) evidence += 1;
      i += hit[0].split(' ').length - 1;
      continue;
    }

    // Rests
    hit = (pt ? /^(?:(?:paus(?!ad)\p{L}*|parad(?:a|inha)(?= de \p{L}+ tempos?))|silêncio|descanso|respiro|respirad\p{L}*|vazio)(?!\p{L})/u : /^(?:rests?|silence|breather|pause|empty|quiet(?= (?:for|here|right|beats?|bars?|measures?|moment)|,|$))\b/).exec(ahead);
    if (hit && !(pt ? /sem (?:pausa|silêncio)$/ : /\bno$/).test(`${w(i - 1)}`)) {
      evidence += 1;
      const rest: Put = { names: [], clause, sure: true, at: i };
      const before = all.slice(Math.max(0, i - 4), i).map((token) => token.w).join(' ');
      const beats = new RegExp(pt ? `(${COUNT.pt}|meio) tempos? (?:inteiros? )?(?:em |de )?$` : `(${COUNT.en}|half|a) (?:full |whole )?beats? (?:of )?$`, 'u').exec(`${before} `);
      const length = DUR[lang][w(i - 1)] ?? (w(i - 1) === 'note' ? DUR[lang][w(i - 2)] : undefined);
      if (length) {
        rest.length = length;
        next = null;
      } else if (has(before, pt ? 'compasso inteiro' : '(?:whole|full) (?:measure|bar)') || (pt && /^inteir/.test(w(i + 1)))) rest.length = '1';
      else if (beats) rest.length = BEATS[NUM[lang][beats[1]] ?? (beats[1] === 'half' ? 0.5 : 1)];
      else quiet = rest;
      put.push(rest);
      continue;
    }

    // "Can we just skip a beat here", "pula um tempo"
    hit = new RegExp(pt ? `^(?:pul[ae]|pular|salt[ae]|espera) (${COUNT.pt}|meio) (?:tempos?|batidas?)(?!\\p{L})` : `^(?:skip|wait) (${COUNT.en}|half a|a) beats?\\b`, 'u').exec(ahead);
    if (hit) {
      evidence += 1;
      put.push({ names: [], length: BEATS[NUM[lang][hit[1]] ?? (/^(?:half|meio)/.test(hit[1]) ? 0.5 : 1)] ?? '4', clause, sure: true, at: i });
      i += hit[0].split(' ').length - 1;
      continue;
    }
    // How many beats
    hit = (pt ? new RegExp(`^(${COUNT.pt}|meio) (?:tempos?|batidas?)(?: e (meio))?(?!\\p{L})`, 'u') : new RegExp(`^(${COUNT.en}|half|a)(?: and a (half))? (?:a |full |whole )?beats?\\b`)).exec(ahead);
    if (hit && !/^(?:vazi|em |empty|of silence|de silêncio|de pausa)/.test(ahead.slice(hit[0].length + 1))) {
      const beats = (NUM[lang][hit[1]] ?? (hit[1] === 'half' ? 0.5 : 1)) + (hit[2] ? 0.5 : 0);
      const to = BEATS[beats];
      if (to && (put.length || quiet) && !(pt && /^(?:ao|mesmo)$/.test(w(i - 1)))) {
        if (new RegExp(`^(?:${ALL[lang]})$`).test(w(i - 1)) || new RegExp(`^(?:${ALL[lang]})$`).test(w(i - 2))) every = to;
        else Object.assign(last()!, { length: to, relative: false });
        quiet = null;
        evidence += 1;
      } else if (to) next = { length: to, many: 1 };
      i += hit[0].split(' ').length - 1;
      continue;
    }
    // "Um compasso de espera", "two bars of rest"
    hit = (pt ? /^compassos? (?:inteir[oa]s? )?(?:de|em) (?:espera|silêncio|pausa|descanso)(?!\p{L})/u : /^(?:bars?|measures?) (?:of )?(?:rest|silence)\b/).exec(ahead);
    if (hit) {
      const n = NUM[lang][w(i - 1)] ?? 1;
      for (let k = 0; k < Math.min(n, 8); k += 1) put.push({ names: [], length: '1', clause, sure: true });
      i += hit[0].split(' ').length - 1;
      quiet = null;
      next = null;
      evidence += 1;
      continue;
    }
    // "Segurando o compasso inteiro", "for the whole bar"
    hit = (pt ? /^(?:o |um |pelo )?compasso (?:inteiro|todo)/ : /^(?:the |a |an )?(?:whole|full|entire) (?:bar|measure)/).exec(ahead);
    if (hit) {
      const more = pt ? /^ (?:de|em) (?:pausa|silêncio)/ : /^ (?:of )?(?:rest|silence)/;
      if (!more.test(ahead.slice(hit[0].length))) {
        if (put.length) last()!.length = '1';
        else next = { length: '1', many: 1 };
        i += hit[0].split(' ').length - 1;
      } else {
        put.push({ names: [], length: '1', clause, sure: true });
        i += hit[0].split(' ').length + 1;
      }
      quiet = null;
      evidence += 1;
      continue;
    }
    // Triplets
    if (TUPLET[lang][one] || (pt && /^(?:quiálteras?|trinca)$/.test(one)) || (pt ? /^(?:três|3) not(?:inh)?as? (?:(?:bem |muito )?(?:rápidas|rapidinhas|juntas|juntinhas|coladas|coladinhas) )?(?:no tempo|n?um (?:só )?tempo|em um (?:só )?tempo)|^(?:três|3) not(?:inh)?as? (?:juntas )?(?:bem |muito )?(?:rápidas|rapidinhas)|^trio(?:zinho)? (?:bem )?(?:rápido|rapidinho)/ : /^three (?:quick |fast )?notes in (?:one|a|the) (?:single )?beat/).test(ahead)) {
      tuplet = TUPLET[lang][one] ?? 3;
      for (const each of put) if (each.names.length) each.tuplet = tuplet;
      evidence += 1;
      if (!TUPLET[lang][one]) i += Math.max(0, ahead.split(' ').findIndex((each) => /^(?:tempo|beat|rápidas|rapidinhas|rápido|rapidinho)$/.test(each)));
      continue;
    }
    // "Half the length of a quarter note", "metade de uma semínima"
    hit = (pt ? /^(metade|o dobro) d[eao] (?:tempo d[eao] |duração d[eao] )?(?:uma |um )?(\p{L}+)/u : /^(half|twice) (?:the length of |as long as )(?:an? )?(\w+)(?: note)?/).exec(ahead);
    if (hit && DUR[lang][hit[2]] && put.length) {
      Object.assign(last()!, { length: longer(DUR[lang][hit[2]], /metade|half/.test(hit[1]) ? -1 : 1), relative: false });
      i += hit[0].split(' ').length - 1;
      evidence += 1;
      continue;
    }
    // "Com o dobro do tamanho", "twice as long"; "estica", "segura mais o dó"
    hit = (pt ? /^(?:(?:o )?dobro (?:do|de) (?:tamanho|tempo|duração|normal)|(?:estic\p{L}*|segur\p{L}*|prolong\p{L}*)(?! n[oa]| num)(?: mais| bem)?(?: (?:ele|ela|esse|essa|o|a)(?! compasso))?)(?!\p{L})/u : /^(?:twice as long|double the length|(?:hold|stretch)(?: on)?(?: (?:it|that|the))?)\b/).exec(ahead);
    if (hit && put.length && last()!.names.length) {
      const size = hit[0].split(' ').length;
      if (!last()!.length) Object.assign(last()!, { length: longer(about.length, 1), relative: true });
      i += size - 1;
      evidence += 1;
      // (the note named again is the same one)
      if (found[i + 1]?.letter && found[i + 1].letter === last()!.names[0][0]) i += 1;
      continue;
    }
    // Lengths by their names
    if (DUR[lang][one]) {
      // ("a whole lot", "half of it")
      if (pt || /^(?:notes?|rest|,|[a-g]|ones?|)$/.test(w(i + 1)) || one !== 'whole' && one !== 'half') {
        if (!pt && /^rests?$/.test(w(i + 1))) continue;
        long(DUR[lang][one], i, !pt && /^notes?$/.test(w(i + 1)) ? 2 : 1, one.endsWith('s') || w(i + 1) === 'notes');
        if (!pt && /^notes?$/.test(w(i + 1))) i += 1;
      }
      continue;
    }
    if (one === 'dotted' && put.length > 1 && !DUR.en[w(i + 1)] && !found[i + 1]?.letter && /^(?:all|both|them|everything)$/.test(w(i - 1))) {
      for (const each of put) if (each.names.length) each.length = `${(each.length ?? about.length).replace('.', '')}.`;
      continue;
    }
    if (one === 'dotted') {
      dotted = true;
      continue;
    }
    if ((pt ? /^pontuad[oa]s?$/.test(one) || /^(?:pont(?:o de aumento|inho)|pingo)/.test(ahead) : /^dot(?: on it)?$/.test(one)) && put.length) {
      const mine = last()!;
      // ("um lá, si e dó, todos pontuados")
      const those = put.length > 1 && new RegExp(`^(?:${ALL[lang]}|both|them)$`).test(w(i - 1)) ? put.filter((each) => each.names.length) : [mine];
      for (const each of those) each.length = `${(each.length ?? about.length).replace('.', '')}.`;
      continue;
    }
    if ((pt ? /^(?:normal|normais|comum)$/ : /^(?:normal|regular|plain)$/).test(one) && last()?.clause === clause) {
      last()!.length ??= about.length;
      continue;
    }
    // "Mais longo", "bem curtinho", "real quick"
    hit = (pt ? /^(?:mais |bem |muito |um pouco )?(?:(long[oa]s?|comprid\p{L}*|demorad[oa]s?|segurad[oa]|sustentad[oa]|tempão|esticad[oa])|(curt[oa]s?|curtinh[oa]s?|rapidinh[oa]s?|rápid[oa]s?|pequen[io]\p{L}*|ligeir[oa]))(?!\p{L})/u : /^(?:nice and |real |really |very |a bit |super )?(?:(longer|long)|(quick|quickly|fast|short|shorter))\b/).exec(ahead);
    if (hit) {
      const to = longer(about.length, hit[1] ? 1 : -1);
      const size = hit[0].split(' ').length;
      const mine = last();
      if (!put.length && !hit[1]) quickly = to;
      // ("uma nota bem comprida no mi")
      if (pt && !put.length && /^notas?$/.test(w(i - 1)) && !/s$/.test(w(i + size - 1)) && found.slice(i + size, i + size + 4).some((later) => later.letter)) {
        next = { length: to, many: found.slice(i + size).filter((later) => later.letter).length, relative: true };
        i += size - 1;
        continue;
      }
      // ("um dó e um sol, bem rápido", "try a D and a B, nice and quick", "keep them short")
      const ending = !hit[1] && put.length > 1 && i + size >= found.length - 2 && !found.slice(i).some((later) => later.letter) && /^(?:,|\.|them|those|em|'em|elas|eles|and)$/.test(w(i - 1));
      if (ending && put.every((each) => !each.length || each.relative)) {
        for (const each of put) Object.assign(each, { length: to, relative: true });
        i += size - 1;
        continue;
      }
      const every_ = !hit[1] && (pt ? /^(?:tudo|todas)$/.test(w(i - 1)) : put.length > 2 && !found.slice(i).some((later) => later.letter));
      // ("a really short C": the note comes after it)
      if (!pt && found[i + size + (/^(?:low|high)$/.test(w(i + size)) ? 1 : 0)]?.letter) next = { length: to, many: hit[2] ? Math.max(1, inRow(i + size)) : 1, relative: true };
      else if (!mine && (/s$/.test(hit[2] ?? '') || w(i + size) === 'notes')) every ||= to;
      // ("sobe do sol até o si, uma escadinha rápida"; "um dó e um ré bem curtos")
      else if (mine?.run && !hit[1] && !mine.length) for (const each of put) Object.assign(each, each.length ? {} : { length: to, relative: true });
      else if (pt && mine && put.length > 1 && /s$/.test(hit[2] ?? hit[1] ?? '') && put.every((each) => !each.length)) for (const each of put) Object.assign(each, { length: to, relative: true });
      else if (every_ || (put.length > 4 && !hit[1])) every ||= to;
      else if (mine && !mine.length && mine.clause >= clause - (hit[1] || !found.slice(i + size, i + size + 4).some((later) => later.letter) ? 1 : 0)) Object.assign(mine, { length: to, relative: true });
      i += size - 1;
      continue;
    }

    // Higher and lower
    hit = (pt ? /^(?:lá em cima|(?:uma )?oitava (?:acima|mais alta)|agud\p{L}*|bem alto|alto|de cima)(?!\p{L})/u : /^(?:high(?! up to)|(?:in )?the (?:upper|higher|next) octave|(?:an )?octave (?:up|higher)|up high)\b/).exec(ahead) ?? null;
    const low = hit ? null : (pt ? /^(?:lá embaixo|(?:uma )?oitava (?:abaixo|mais baixa)|grave|graves|gravão|de baixo)(?!\p{L})/u : /^(?:low|deep|bottom|(?:in )?the lower octave|(?:an )?octave (?:down|lower))\b/).exec(ahead);
    if (hit || low) {
      const side = hit ? '>' : '<';
      const size = (hit ?? low)![0].split(' ').length;
      const mine = last();
      const forward = pt ? /^lá em/.test(ahead) && found.slice(i + size, i + size + 3).some((later) => later.letter) : !!found[i + size]?.letter;
      if (forward) octaveNext = side;
      else if (mine && mine.clause >= clause - 1 && mine.names.length) {
        mine.octave = side;
        evidence += 1;
      }
      i += size - 1;
      continue;
    }
    // "Dó quatro alto", "na oitava três"
    const n = NUM[lang][one];
    if (n >= 2 && n <= 7 && last()?.names.length && found[i - 1]?.letter && !/^(?:tempos?|vezes|beats?|times|notas?|notes?)$/.test(w(i + 1)) && !DUR[lang][w(i + 1)]) {
      last()!.octave = String(octaveMeant(n, lang));
      continue;
    }
    hit = (pt ? /^oitava (\p{L}+)/u : /^octave (\w+)/).exec(ahead);
    if (hit && NUM[lang][hit[1]] && last()?.names.length) {
      last()!.octave = String(octaveMeant(NUM[lang][hit[1]], lang));
      evidence += 1;
      i += 1;
      continue;
    }

    // Articulations
    if (/^(?:staccato|tenuto|marcato)$/.test(one)) marks = one[0];
    else if (/^(?:ligad[oa]s|slurred|slur)$/.test(one)) marks = '(';
    else if (pt ? /^(?:não|digo|aliás)$/.test(one) || /^(?:quer dizer|ou melhor)/.test(ahead) : /^(?:no|sorry|actually|oops)$/.test(one) || /^i mean/.test(ahead)) {
      // (only when the note comes at once: "não, sol natural")
      let at = i + (pt ? (/^(?:quer|ou)$/.test(one) ? 2 : 1) : one === 'i' ? 2 : 1);
      while (/^(?:,|um|uma|era|é|a|an|it|was|o|the|wait)$/.test(w(at)) && !found[at]?.letter) at += 1;
      not = !!found[at]?.letter && put.length > 0;
    }
  }

  // ---- Is it about music, and which notes are those?
  const real = put.filter((one) => one.names.length);
  const onwards = next as { length: string; many: number } | null;
  if (!put.length && onwards && onwards.many === 99 && words(line) < 14 && has(line, pt ? 'agora|aqui|tudo|todas|usa|usar|fica|segue|vai de|trabalh\\p{L}*' : 'now|here|all|everything')) return [`@duration:${onwards.length}`];
  if (!put.length && next && words(line) < 14 && has(line, pt ? 'fica|usa|usar|segue|vai de|trabalh\\p{L}*|muda pr?a|troca pr?a|passa pr?a' : 'stick with|stay (?:with|on)|keep (?:to|it|using|with)|use|go with|work with|switch to|change to')) return [`@duration:${(next as { length: string }).length}`];
  if (!put.length) return every && words(line) < 16 && has(line, `${WRITE[lang]}|${ALL[lang]}`) ? [`@duration:${every}`] : [];
  const sure = real.filter((one) => one.sure).length;
  const asks = !!has(line, WRITE[lang]);
  const size = all.filter((token) => token.w !== ',').length;
  if (real.length) {
    if (!sure && !evidence) return [];
    if (sure < 2 && !evidence && !asks && size > 3) return [];
    if (sure === 2 && !evidence && !asks && size > 8) return [];
  } else if ((!asks && !evidence) || (size > 9 && put.every((one) => !one.length) && !has(line.split(' ').slice(0, 5).join(' '), WRITE[lang]))) return [];

  // What was told first, and then said note by note, is one thing ("a escala: dó, ré, mi", "do ré até o lá: ré, mi, fá, sol e lá")
  let kept = put.filter((one) => !one.names.length || one.sure || sure === 0 || evidence > 0);
  const key = (some: Put[]): string => some.map((one) => one.names.join('+')).join(' ');
  if (kept.length % 2 === 0 && kept.length >= 6 && key(kept.slice(0, kept.length / 2)) === key(kept.slice(kept.length / 2))) kept = kept.slice(kept.length / 2);

  if (!every && quickly && real.length > 2 && real.every((one) => !one.length && one.names.length === 1) && has(line, pt ? 'notas?(?:inhas?)? (?:bem |muito )?(?:rápid|curt|rapidinh)\\p{L}*' : '(?:fast|quick|short)(?: \\w+)? notes?')) every = quickly;
  if (every) for (const one of kept) if (one.names.length) one.length = every;
  for (const { from, many: n, length } of spans) for (const one of from === 'first' ? kept.slice(0, n) : kept.slice(-n)) one.length = length;
  const mark = (i: number): string => (!marks ? '' : marks === '(' ? (kept.length < 2 ? '' : i === 0 ? '~(' : i === kept.length - 1 ? '~)' : '') : `~${marks}`);

  // ("take a breather here, just a quarter rest": one rest; "acorde de dó maior, dó, mi e sol": one chord)
  kept = kept.filter((one, i) => {
    const after = kept[i + 1];
    const before = kept[i - 1];
    if (one.names.length) return true;
    if (after && !after.names.length && (!one.length || one.relative) && (after.length || !has(all.slice(one.at ?? 0, after.at).map((token) => token.w).join(' '), pt ? 'depois|outra|mais uma|duas|e' : 'then|another|more|two|and'))) return false;
    return !(before && !before.names.length && before.length && (!one.length || (one.length === before.length && !has(all.slice(before.at ?? 0, one.at).map((token) => token.w).join(' '), pt ? 'depois|outra|mais uma|duas|compassos' : 'then|another|more|two|bars|measures'))));
  });
  let run = kept.filter((one) => one.run);
  const told = kept.filter((one) => one.names.length && !one.run);
  // ("um arpejo do dó até o fá: dó, mi, sol, dó, fá")
  if (run.length && told.length > 2 && kept.indexOf(told[0]) > kept.indexOf(run.at(-1)!) && told[0].names[0] === run[0].names[0] && told.at(-1)!.names[0] === run.at(-1)!.names[0]) {
    kept = kept.filter((one) => !one.run);
    run = [];
  }
  // ("um riff até o ré agudo: dó, ré, mi, fá, ré")
  if (!run.length && told.length > 3 && told[0].names[0] === told.at(-1)!.names[0] && has(line.slice(0, 90), pt ? 'até o' : 'up to')) {
    kept = kept.filter((one) => one !== told[0]);
    told.at(-1)!.octave ??= told[0].octave;
  }
  if (run.length && told.length > 2 && told.every((one) => run.some((each) => each.names[0] === one.names[0]))) kept = kept.filter((one) => !told.includes(one));
  const chord = kept.find((one) => one.named);
  if (chord) {
    const others = kept.filter((one) => one !== chord && one.names.length === 1);
    if (others.length === chord.names.length && others.every((one) => chord.names.some((name) => name[0] === one.names[0][0]))) {
      chord.length ??= others.findLast((one) => one.length)?.length;
      kept = kept.filter((one) => !others.includes(one));
    }
  }

  // ("um ré, depois fá, lá, um acorde cheio": all of them)
  if (together.size && kept.length > 2 && kept.every((one) => one.names.length === 1 && !one.run) && has(line, pt ? ',? (?:um |num )?acorde(?: cheio| completo| só)?[.!]*$' : ',? (?:a |as a )?(?:full |whole )?chord[.!]*$')) for (const one of kept) one.part = [...together][0];
  // Together: those of the clause that says so
  for (const each of alone ? [] : together) {
    const some = kept.filter((one) => one.names.length === 1 && !one.run && one.part === each);
    if (some.length < 2 || some.every((one) => one.tuplet) || kept.some((one) => one.named && one.part === each)) continue;
    const [first, ...others] = some;
    Object.assign(first, { names: [...new Set(some.map((one) => one.names[0]))], length: some.map((one) => one.length).findLast(Boolean) });
    kept = kept.filter((one) => !others.includes(one));
  }
  // ("sol, lá, si e dó, subindo": the C is the one over them)
  const way = has(line, pt ? 'subi(?:ndo|da|dinha)' : 'going up|climbing|ascending|rising') ? 1 : has(line, pt ? 'desc(?:endo|ida|idinha)' : 'going down|descending|falling') ? -1 : 0;
  if (way && kept.length > 2 && kept.every((one) => one.names.length === 1 && !one.octave)) {
    let at = about.octave;
    kept.forEach((one, i) => {
      const [now, was] = [LETTERS.indexOf(one.names[0][0]), i ? LETTERS.indexOf(kept[i - 1].names[0][0]) : -1];
      if (i && (way > 0 ? now < was : now > was)) at += way;
      if (at !== about.octave) one.octave = String(at);
    });
  }
  if (kept.length === 1 && kept[0].tuplet === 3 && kept[0].names.length) kept = [kept[0], { ...kept[0] }, { ...kept[0] }];
  const later = has(line, pt ? '(?:o|a) próxim[oa] (?:\\p{L}+ ){0,3}?(?:(mais long[oa]|o dobro)|(mais curt[oa]|metade))' : 'make the next (?:one|note)s? (?:(longer|twice as long|double)|(shorter|half as long))');
  if (later && kept.at(-1)?.relative) kept.at(-1)!.length = undefined;
  const events = kept.map((one, i) => {
    // (a triplet lasts as long as one note did)
    if (one.tuplet === 3 && !one.length) Object.assign(one, { length: longer(about.length, -1), relative: true });
    const length = one.length ?? (kept[i - 1]?.relative ? about.length : '_');
    if (!one.names.length) return `R${length === '_' ? about.length : length}`;
    const [first, ...others] = one.names;
    return [first + length + (one.tuplet ? (one.tuplet === 3 ? 't' : `t${one.tuplet}`) : ''), ...others].join('+') + (one.octave ? `@${one.octave}` : '') + mark(i);
  });
  if (later) return [...events, `@duration:${longer(about.length, later[1] ? 1 : -1)}`];
  return kept.at(-1)?.relative && kept.at(-1)!.length !== about.length ? [...events, `@duration:${about.length}`] : events;
}
const words = (line: string): number => line.split(' ').length;
const BEATS: Record<number, string> = { 0.5: '8', 1: '4', 1.5: '4.', 2: '2', 3: '2.', 4: '1' };

const HANDS: Record<VoiceLang, string> = {
  pt: '(?:(?:para |pra |n)?a )?(?:na |pra |para a )?(?:mão (esquerda|direita)|clave de (fá|sol)|pauta (?:de |mais |do )?(baixo|baixa|grave|cima|alta|aguda|inferior|superior))',
  en: '(?:in |to |with |on )?(?:the )?(?:(left|right)[ -]hand|(bass|treble) clef|(?=(?:bottom|lower|low|top|upper|high|higher) (?:staff|stave|line))((?:bottom|lower|top|upper) (?:staff|stave|line)|(?:low|high|higher) (?:staff|stave)))',
};
/** Another hand or instrument for what comes: "na mão esquerda eu quero…", "agora passa pra clave de fá". */
export function placed(line: string, lang: VoiceLang): { events: string[]; rest: string } {
  const pt = lang === 'pt';
  const hand = has(line, HANDS[lang]);
  if (hand) while (true) {
    const more = has(line.slice(hand.index + hand[0].length), HANDS[lang]);
    if (!more) break;
    const at = hand.index + hand[0].length + more.index;
    line = `${line.slice(0, at)} , ${line.slice(at + more[0].length)}`;
  }
  if (hand) return { events: [`@staff:${/esquerda|fá|left|bass|bottom|low|baix|grave|inferior/i.test(hand[1] ?? hand[2] ?? hand[3]) ? 'low' : 'high'}`], rest: `${line.slice(0, hand.index)} , ${line.slice(hand.index + hand[0].length)}` };
  // (an instrument, only where it is asked for as a place: "vai pro oboé", "agora na flauta")
  const words = line.split(/\s+/);
  for (let i = 0; i < words.length; i += 1) {
    if (!(pt ? /^(?:pr[oa]|para|n[oa]|troca|muda)$/i : /^(?:to|in|on)$/i).test(words[i])) continue;
    const found = INSTRUMENT[lang].exec(words.slice(i).join(' ').toLowerCase().replace(/[.,;:!?]/g, ''));
    const event = found && instrumentOf(found, lang);
    // ("uma oitava pra baixo" is no bass)
    if (pt && /^pra$/i.test(words[i]) && /^baixo\P{L}*$/iu.test(words[i + 1] ?? '')) continue;
    // ("pro acordeão soar cheio" is not a place)
    if (event && !/r$/i.test(words[i + found[0].split(' ').length] ?? '')) return { events: [event], rest: [...words.slice(0, i), ',', ...words.slice(i + found[0].split(' ').length)].join(' ') };
  }
  return { events: [], rest: line };
}

/** What only free speech has: understand.ts would leave it out and write the rest. */
const FREE: Record<VoiceLang, string> = {
  pt: 'acorde|todos|em (?:semi)?(?:colcheia|mínima|fusa)|sub[ie]\\p{L}*|desc[ei]\\p{L}*|até|escad\\p{L}*|escala|subindo|descendo|mais long\\p{L}*|comprid\\p{L}*|curtinh\\p{L}*|juntos|junto|ao mesmo tempo|vezes|primeir[oa]s?|últim[oa]s?|tudo|igual\\p{L}*|segund[oa]|terceir[oa]|verdade|mesm[oa]s?|inteiro|quer dizer|lá em cima|tempão|troca|tira|não|frente|agud[oa]|grave|rapidinh[oa]|pequeninh[oa]',
  en: 'from|up to|down to|longer|long|short|quick|fast|together|times|in a row|first|last|all|same|second|third|actually|instead|whole bar|full bar|stack|high|low|change|get rid|take|not|no|everything|empty|quiet|next|chord',
};

/** The phrase with a musician's words where the recognizer wrote others like them. */
export function mended(text: string, lang: VoiceLang): string {
  let line = text.normalize('NFC').replace(/’/g, "'").replace(/\s*[—–]\s*/g, ', ').replace(/\s+/g, ' ').trim();
  for (const [from, to] of MEND[lang]) line = line.replace(from, to);
  return line;
}

/** Without the note that only says where: "a quarter rest after that C", "um si bemol logo depois do lá", of the one just written. */
function noPlace(line: string, lang: VoiceLang, about: About): string {
  const behind = about.written.length ? (lang === 'pt' ? /(?<!\p{L}),? ?(?:logo |bem )?depois d(?:esse|aquele|este|o último|o) (d[óo]|r[ée]|mi|f[áa]|sol|l[áa]|si)(?!\p{L})/iu : /,? ?\b(?:right |just )?after (?:that|this|the last|the|my) ([a-g])\b/i).exec(line) : null;
  if (!behind || (lang === 'pt' ? noteIn(`um ${behind[1]}`, lang)[0] : behind[1].toUpperCase()) !== nameOf(about.written.at(-1)!)[0]) return line;
  return `${line.slice(0, behind.index)} ${line.slice(behind.index + behind[0].length)}`.replace(/\s+/g, ' ').trim();
}

/** What a phrase means, as events; [] when it is not about the score. */
export function meant(text: string, lang: VoiceLang, about: About): string[] {
  let line = mended(text, lang);
  line = noPlace(line, lang, about);
  const score = ofScore(line, lang);
  if (score) return score;
  const loud = dynamicIn(line, lang);
  if (loud) {
    // (with notes, it goes at the first of them)
    const with_ = loud.rest ? meant(loud.rest, lang, about).filter((one) => !/^@(?:dynamic|play|start|goto)/.test(one)) : [];
    return with_.some((one) => !one.startsWith('@')) ? [...with_, `@dynamic:${loud.dynamic}:first`] : [`@dynamic:${loud.dynamic}`, ...with_];
  }
  const only = signed(line, lang, about.written);
  if (only) return [only];
  const strict = understand(line, lang);
  if (strict.length && (!has(line, FREE[lang]) || (strict[0].startsWith('@fix') && about.written.length))) return strict;
  const { events: places, rest } = placed(line, lang);
  const asks = asked(rest, lang, about);
  if (asks) {
    // ("let me hear how that left hand sounds")
    if (/^@(?:play|start)$/.test(asks.events[0])) return asks.events;
    const more = asks.rest ? sing(asks.rest, lang, about) : [];
    return [...places, ...asks.events, ...more];
  }
  const free = sing(rest, lang, about);
  if (free.length) return [...places, ...free];
  if (places.length) return strict.length ? strict : places;
  const said = strict.length || notes(tokens(line, lang), lang).some(({ sure }) => sure) ? null : loudness(line, lang);
  return said ? [`@dynamic:${said}`] : strict;
}

// ---- While it is being said

/** Words of a request about what is written, or about the score: nothing after one of them is a note to write before the phrase is over. */
const WAIT: Record<VoiceLang, string> = {
  pt: 'troc\\p{L}*|mud[aeo]\\p{L}*|mex[ae]\\p{L}*|alter\\p{L}*|substitu\\p{L}*|tir[aeo]\\p{L}*|apag\\p{L}*|remov\\p{L}*|delet\\p{L}*|exclu\\p{L}*|cort[ae]\\p{L}*|elimin\\p{L}*|arranc\\p{L}*|risc[ae]\\p{L}*|limp[ae]|desfa\\p{L}*|cancel\\p{L}*|esquec\\p{L}*|corrig\\p{L}*|ajust\\p{L}*|era|eram|errad[oa]|errei|últim\\p{L}*|penúltim\\p{L}*|antepenúltim\\p{L}*|(?:[oa]|d[oa]|n[oa]) (?:primeir|segund|terceir|quart|quint|sext)[oa]|ess[ae]s?|iss[oe]|aquel\\p{L}*|repet\\p{L}*(?! (?:o|um|mais um|a nota) (?:dó|do|ré|re|mi|fá|fa|sol|lá|la|si)(?!\\p{L}))|reit\\p{L}*|copi\\p{L}*|duplic\\p{L}*|de novo|outra vez|ouvir|escutar|play|toca(?! um)|reproduz\\p{L}*|compassos?|começo|início|daqui|de agora|frente|próxim\\p{L}*|seguintes?|oitava de (?:cima|baixo)',
  en: "chang\\w*|switch|swap|turn|make (?:it|that|the)|delete|erase|remove|get rid|scratch|scrap|scrub|cross|undo|take (?:that|it|those|the|out|back|us|me)|never ?mind|forget|was|were|should|supposed|wrong|last|(?:the|that|my) (?:first|second|third|fourth|fifth|sixth|middle)|previous|repeat(?! (?:the|an?|that) [a-g]\\b)|again|same|copy|duplicate|hear|listen|play (?:it|that|this|from|back|the|me)|measures?|bars?|next|now on|this point|on out|after this|instead|meant|that|those|this|oops|whoops|beginning|top",
};
/** "A primeira nota é um lá, a segunda é…", "as três primeiras são semínimas e a última é mínima, sol…": the notes to come in their order, or how
 *  they are, and not one already written; the order's own words are then no request. */
const ORDER: Record<VoiceLang, [RegExp, RegExp]> = {
  pt: [/^(?:\P{L}|e|então|aí|bom|ó|olha|tá|ok)*[oa]s? (?:(?:du[oa]s|dois|três|quatro|cinco|\d) )?primeir[oa]s?(?: notas?)? (?:é|são|vai ser|vão ser|seria)(?!\p{L})/iu, /[oa]s? (?:(?:du[oa]s|dois|três|quatro|cinco|\d) )?(?:primeir|segund|terceir|quart|quint|sext|últim|próxim|seguinte)(?:[oa]s?)?(?!\p{L})/giu],
  en: [/^(?:\P{L}|so|and|then|okay|ok|now|well)*the first (?:(?:two|three|four|five|\d) )?(?:notes? |ones? )?(?:is|are|will be|would be|'s)(?!\p{L})/iu, /the (?:first|second|third|fourth|fifth|sixth|last|next)(?!\p{L})/giu],
};
/** Of those, the ones that leave no doubt that something was asked for. */
const ASKED: Record<VoiceLang, string> = {
  pt: `${AWAY.pt}|troc\\p{L}*|substitu\\p{L}*|desfa\\p{L}*|errad[oa]|errei|era pra ser|corrig\\p{L}*|penúltim\\p{L}*|copi\\p{L}*|duplic\\p{L}*`,
  en: `${AWAY.en}|undo|wrong|supposed|should have|switch the|swap|second to last|duplicate|copy`,
};
const WRONG: Record<VoiceLang, string> = { pt: 'errad[oa]|errei', en: 'wrong|mistake' };
/** Where a request may begin, before the word that shows it is one. */
const TURNS: Record<VoiceLang, RegExp> = { pt: /[,.;:!?…]\s*|\s(?=(?:e|aí|então|depois|mas|agora|não|ah|opa|ops|só que)\s)/giu, en: /[,.;:!?…]\s*|\s(?=(?:and|then|but|now|no|wait|oh|oops)\s)/gi };
/** What says something of the notes to come, or of where they go; anything else beginning with "@" is a request. */
const OF_NOTES = /^@(?:octave|duration|staff|part|voice):/;
export const isRequest = (event: string): boolean => event.startsWith('@') && !OF_NOTES.test(event);
/** A note, with the octave and the length that go for it said in full: what `About` has. */
export function inFull(events: string[], octave: number, length: string): string[] {
  let now = length;
  const all: string[] = [];
  for (const event of events) {
    if (event.startsWith('@octave:')) octave = Number(event.slice(8));
    if (event.startsWith('@duration:')) now = event.slice(10);
    if (event.startsWith('@')) continue;
    const said = /^(?:R|[A-G](?:##|bb|[#bn])?)(\d+\.?|_)/.exec(event)!;
    if (said[1] !== '_') now = said[1];
    const at = /@([<>\d])/.exec(event)?.[1];
    const own = !at ? octave : at === '>' ? octave + 1 : at === '<' ? octave - 1 : Number(at);
    const name = event.replace(/@.*|~.*/g, '').replace(/(?<=^(?:R|[A-G](?:##|bb|[#bn])?))_/, now);
    all.push(event.startsWith('R') ? name : `${name}@${own}`);
  }
  return all;
}

export interface Step {
  /** The phrase's own notes, all of them, as they are to stand now. */
  notes: string[];
  /** What is asked for besides them, once the phrase is over. */
  then: string[];
  /** Over, and part of it was not understood. */
  doubt: boolean;
  /** Over, and it was about music, though nothing came of it. */
  lost: boolean;
  /** Over, and all it said is that the last note is wrong: what it should be may come next. */
  wrong?: boolean;
}

/** What to do of a phrase as it stands: its notes go in while it is said, what it asks for waits for its end.
 *  @param about before the phrase
 *  @param mine its notes already in the score, as `notes` gave them */
export function follow(text: string, lang: VoiceLang, about: About, mine: string[], over: boolean): Step {
  const line = text.normalize('NFC').replace(/’/g, "'").replace(/\s+/g, ' ').trim();
  const wait = has(line, `${WAIT[lang]}|${AWAY[lang]}`);
  const none = { then: [], doubt: false, lost: false };
  // "Essa última ficou errada…", "…um fá sustenido"
  if (about.wrong && about.written.length) {
    const [should, ...more] = meant(line, lang, about);
    if (!more.length && /^[A-G]/.test(should ?? '') && !should.includes('+')) return over ? { ...none, notes: [], then: [`@fix:${nameOf(should)}`] } : { ...none, notes: mine };
  }
  if (!over && has(line, MAY_BE_SCORE[lang])) return { ...none, notes: mine };
  if (wait && !over && !(ORDER[lang][0].test(line) && !has(line.replace(ORDER[lang][1], ' '), `${WAIT[lang]}|${AWAY[lang]}`))) return { ...none, notes: mine };
  // "Dó, ré, mi, a última era fá": the notes, and what is asked of them
  if (wait) {
    let at = 0;
    for (const turn of line.slice(0, wait.index).matchAll(TURNS[lang])) at = turn.index + turn[0].length;
    const head = at ? meant(line.slice(0, at), lang, about) : [];
    if (head.some((one) => !one.startsWith('@')) && !head.some(isRequest)) {
      const asks = meant(line.slice(at), lang, { ...about, written: [...about.written, ...inFull(head, about.octave, about.length)] });
      if (asks.some(isRequest)) return { ...none, notes: head, then: asks };
    }
  }
  const events = meant(line, lang, about);
  // (the notes go in while they are said, and the dynamic of the first of them at the end)
  if (events.at(-1)?.endsWith(':first') && !events.slice(0, -1).some(isRequest)) return { ...none, notes: events.slice(0, -1), then: over ? events.slice(-1) : [] };
  const asks = events.some(isRequest);
  if (!over) return { ...none, notes: asks ? mine : events };
  const all = tokens(noPlace(line, lang, about), lang);
  const named = notes(all, lang).filter(({ sure }) => sure);
  // (what is said to someone else is longer, and hardly names a note)
  const not = events.length ? null : notYet(line, lang);
  if (not) return { ...none, notes: [], then: [not] };
  if (!events.length) return { ...none, notes: [], lost: (named.length > 0 && all.length < 25) || (all.length < 9 && (!!wait || all.some(({ w }) => !!DUR[lang][w]))), wrong: all.length < 12 && !!has(line, WRONG[lang]) };
  // (a request with nothing done of it, or a note named that is not among those written)
  const names = events.filter((one) => !one.startsWith('@')).join('+');
  const left = !!names && named.some(({ letter }) => !names.includes(letter));
  return { ...none, notes: asks ? [] : events, then: asks ? events : [], doubt: !asks && (!!has(line, ASKED[lang]) || left) };
}

/** Seconds of sound from when a word began, after which it was said whole. */
const WHOLE = 0.2;
/** The text ends in a note. */
const LAST: Record<VoiceLang, RegExp> = { pt: /(?:^|[^\p{L}])(?:d[óo]|r[ée]|mi|f[áa]|sol|l[áa]|si)\P{L}*$/iu, en: /(?:^|[^\p{L}])[a-g]\P{L}*$/iu };
/** Of a phrase still being said, the notes that can go in the score: all but the last, which may be the beginning of another word ("mi"
 *  of "mínima"), unless something was said after it, or the sound goes on for longer than a word, or the update before had it too. */
export function settled(now: string[], before: string[], text = '', since = 0, lang: VoiceLang = 'pt'): string[] {
  const last = now.findLastIndex((one) => !one.startsWith('@'));
  // ("mão esquerda", and nothing more: the same)
  if (last < 0) return now.length && now.join(' ') === before.join(' ') && !now.some((one) => one.startsWith('@part:')) ? now : [];
  if (since >= WHOLE || (text && !LAST[lang].test(text))) return now;
  if (before[last] && now[last].split(/[\d_]/)[0] === before[last].split(/[\d_]/)[0]) return now;
  const most = now.slice(0, last);
  return most.some((one) => !one.startsWith('@')) ? most : [];
}
