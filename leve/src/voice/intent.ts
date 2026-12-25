// Item L26h: what the server says a phrase asks for ("measures", "slower", "fix_name"), besides its text (tools/leve/voz/servico/ear.py): a
// small open model taught with thousands of ways of asking for each thing. The rules of free.ts know which note, which length and which number;
// said in words they were not told of, they do not know what is asked. So the kind decides what is done, and the rules what it is done with.
//
// Also imported by the Node tools in tools/leve/voz/: only erasable TypeScript here.
import { has, isRequest, lengthNamed, lengthOf, longer, mended, nameOf, named, noteIn, NTH, octaveAsked, placed, setTo, sing, tokens, type About, type Step } from './free.ts';
import type { VoiceLang } from './instruments.ts';
import { ofKind } from './score.ts';
import { ACC, BEATS, measureOf, NUM } from './understand.ts';

/** What a phrase asks for, and how likely that is (0 to 1). */
export type Kind = [name: string, sure: number];

/** How likely it has to be, to do something the rules found nothing of; without a doubt; and in place of what they found. */
const LIKELY = 0.4;
const SURE = 0.65;
const RATHER = 0.6;
/** To take for something asked what the rules took for talk: how likely, and in how many words at most. */
const CLEAR = 0.8;
const WORDS = 12;
/** Less is enough with a word that is hardly ever about anything else. */
const MUSIC: Record<VoiceLang, string> = {
  pt: 'volume|notas?|notinhas?|compassos?|armadura|clave|tom|tonalidade|acordes?|andamento|melodia|oitavas?|partitura|pauta|sustenidos?|bem[oó]l|bemóis|(?:semi)?colcheias?|semínimas?|mínimas?|pausas?',
  en: 'volume|notes?|measures?|bars?|key signature|chords?|tempo|octaves?|melody|staff|sharps?|flats?|eighths?|sixteenths?|quarter notes?|half notes?|rests?',
};
/** A number is a tempo with one of these, or in a few words ("a section a hundred feet wide" is not one). */
const PACE: Record<VoiceLang, string> = { pt: 'andamento|tempo|velocidade|ritmo|metrônomo|bpm|batid\\p{L}*|por minuto', en: 'tempo|speed|pace|metronome|bpm|beats?|per minute|clicks?' };
const FEW = 7;

/** What the rules may have found that is the same thing. */
const SAME: Record<string, RegExp> = {
  write: /^[A-GR]/, run: /^[A-G]/, chord: /^[^@]*\+/, rest: /^R/, again: /^[A-G]|^@repeat/, repeat: /^@repeat|^[A-G]/,
  fix_name: /^@(?:fix|set:\d+):[A-G]/, set_nth: /^@(?:fix|set:\d+):/, sharp: /^@(?:fix|set:\d+):[A-G]/, flat: /^@(?:fix|set:\d+):[A-G]/, natural: /^@(?:fix|set:\d+):[A-G]/,
  longer: /^@(?:fix|set:\d+):\d/, shorter: /^@(?:fix|set:\d+):\d/, fix_len: /^@(?:fix|set:\d+):\d/,
  last_up: /^@up/, last_down: /^@down/, drop: /^@drop/, undo: /^@(?:undo|drop)/, play: /^@(?:play|start)/, start: /^@(?:play|start)/, goto: /^@goto/,
  low: /^@(?:staff:low|part:|voice:)/, high: /^@(?:staff:high|part:|voice:)/, dur: /^@duration/, oct_up: /^@octave/, oct_down: /^@octave/,
  measures: /^@measures/, key: /^@(?:key|cannot:key)/, time: /^@(?:time|cannot:time)/, tempo_is: /^@(?:tempo|cannot:tempo)/, faster: /^@tempo/, slower: /^@tempo/,
  dyn_soft: /^@dynamic/, dyn_very_soft: /^@dynamic/, dyn_loud: /^@dynamic/, dyn_very_loud: /^@dynamic/, dyn_mid: /^@dynamic/, cannot: /^@cannot/,
};

/** What the rules find only where it was said by its name: they are right about it. */
const PLAIN = /^@(?:key|time|tempo:[A-Z\d]|measures|cannot|part)/;
/** Kinds of where the notes go, or how they are: with notes named in the phrase, it is of those that it was said. */
const AROUND = /^(?:low|high|oct_|last_|dur$)/;
/** Kinds with no note in them: notes said by their names are not thrown away for one ("sol, lá, si e dó, subindo com leveza" is not a soft passage). */
const NONE = /^(?:dyn_|play|start|goto|faster|slower|tempo_is|key|time|measures|undo|repeat|cannot)/;

const COUNTS: Record<VoiceLang, string> = { pt: 'duas|dois|três|quatro|cinco|seis', en: 'two|three|four|five|six|couple|both' };
const countIn = (line: string, lang: VoiceLang): number => {
  const said = has(line, COUNTS[lang])?.[0].toLowerCase();
  return said === 'couple' || said === 'both' ? 2 : said ? NUM[lang][said] : 1;
};
/** What is said after "not" is what it should not be ("make that an A, not a G"). */
const NOT: Record<VoiceLang, RegExp> = { pt: /,? (?:e )?não (?:é |era )?(?:um |o )?\S+(?: (?:sustenido|bemol))?[\s.!?]*$/iu, en: /,? not (?:an? |the )?\S+(?: (?:sharp|flat))?[\s.!?]*$/i };

/** From the first note of two to the second. */
const BETWEEN: Record<VoiceLang, RegExp> = {
  pt: /(?<!\p{L})(?:(?:d[eo]|n?um|n?o) )?((?:d[óo]|r[ée]|mi|f[áa]|sol|l[áa]|si)(?: (?:sustenido|bemol))?)(?!\p{L})[\s,]+((?:[\p{L}]+[\s,]+){0,9}?)(?=(?:d[óo]|r[ée]|mi|f[áa]|sol|l[áa]|si)(?!\p{L}))/iu,
  en: /\b(?:from )?(?:an? |the )?([a-g](?: (?:sharp|flat))?)[\s,]+((?:\w+[\s,]+){0,9}?)(?=[a-g]\b(?!'))/i,
};

/** A length by its name, or by its beats. */
function lengthIn(line: string, lang: VoiceLang): string {
  const name = lengthNamed(tokens(line, lang), lang);
  if (name) return name + (has(line, lang === 'pt' ? 'pontuad[oa]' : 'dotted') ? '.' : '');
  if (has(line, lang === 'pt' ? 'meio compasso|metade do compasso' : 'half (?:the|a|of the|of a) (?:bar|measure)')) return '2';
  if (has(line, lang === 'pt' ? '(?:compasso|medida) (?:inteir|tod)[oa]' : '(?:whole|full|entire) (?:bar|measure)')) return '1';
  const beats = has(line, lang === 'pt' ? '(um|dois|três|quatro|meio) (?:tempos?|batidas?)' : '(one|two|three|four|a|half a) beats?');
  return beats ? BEATS[NUM[lang][beats[1].toLowerCase()] ?? (/^half/i.test(beats[1]) ? 0.5 : 1)] : '';
}

/** Which note of those written is spoken of, counted from the end (1 is the last); 0 when it is none of them. */
function which(line: string, lang: VoiceLang, written: string[]): number {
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

/** What a phrase of a kind asks for, or null when what it takes was not said. */
function asked(kind: string, line: string, lang: VoiceLang, about: About): string[] | null {
  const pt = lang === 'pt';
  const { written, octave } = about;
  const score = ofKind(kind, line, lang);
  if (score) return [score];
  switch (kind) {
    case 'undo':
    case 'repeat':
      return [`@${kind}`];
    case 'play':
    case 'start':
      if (has(line, pt ? 'volt\\p{L}*|vai|ir' : 'back|go|return') && !has(line, pt ? 'toc\\p{L}*|ouvi\\p{L}*|escut\\p{L}*|play|som|soa' : 'play\\w*|hear|listen|sounds?|run')) return ['@goto:1'];
      return [has(line, pt ? 'daqui|aqui' : 'from here') ? '@play' : '@start'];
    case 'last_up':
    case 'last_down':
      return written.length ? [kind === 'last_up' ? '@up' : '@down'] : null;
    case 'low':
    case 'high':
      return [`@staff:${kind}`, ...(octaveAsked(line, lang, octave) ? [`@octave:${octaveAsked(line, lang, octave)}`] : [])];
    case 'oct_up':
    case 'oct_down':
      return [`@octave:${octaveAsked(line, lang, octave) || octave + (kind === 'oct_up' ? 1 : -1)}`];
    case 'drop': {
      const many = countIn(line, lang);
      return [many > 1 ? `@drop:${many}` : '@drop'];
    }
    case 'dur': {
      const length = lengthIn(line, lang);
      return length ? [`@duration:${length}`] : null;
    }
    case 'goto': {
      const said = has(line, pt ? '(?:compasso|medida)s?(?: d?[eo])?(?: número)? (\\p{L}+(?: e \\p{L}+)?|\\d+)' : '(?:measure|bar)(?: number)? (\\w+(?: \\w+)?)');
      const words = said?.[1].toLowerCase().split(' ') ?? [];
      const nth = has(line, pt ? `(${Object.keys(NTH.pt).join('|')})[oa]` : `(${Object.keys(NTH.en).join('|')})`);
      const to = measureOf(words, lang) ?? measureOf(words.slice(0, 1), lang) ?? (nth && NTH[lang][nth[1].toLowerCase()])
        ?? (has(line, pt ? 'próxim\\p{L}*|seguinte|adiante' : 'next|following') ? '+' : has(line, pt ? 'anterior|antes|atrás' : 'previous|before|back one') ? '-' : has(line, pt ? 'começo|início|comecinho' : 'beginning|start|top') ? 1 : 0);
      return to ? [`@goto:${to}`, ...(has(line, pt ? 'toc\\p{L}*|ouvir|escutar|play' : 'play|hear|listen') ? ['@play'] : [])] : null;
    }
    case 'rest':
      return [`R${lengthIn(line, lang) || about.length}`];
    case 'again':
      return written.length ? Array.from({ length: countIn(line, lang) }, () => written.at(-1)!) : null;
    case 'chord': {
      const names = [...new Set(named(line, lang))];
      return names.length > 1 ? [`${names[0]}${lengthIn(line, lang) || '_'}+${names.slice(1).join('+')}`] : null;
    }
    case 'write':
    case 'run': {
      const notes = sing(line, lang, about, true);
      return notes.length ? notes : null;
    }
  }
  // What is written already, put right ("put a sharp on that F": it is of the F)
  const at = which(/^(?:sharp|flat|natural)$/.test(kind) ? line.replace(lang === 'pt' ? /(?<!\p{L})(?:um )?(?:sustenido|bemol|bequadro)(?!\p{L})/giu : /\b(?:an? )?(?:sharp|flat|natural)\b/gi, ' ') : line, lang, written);
  const now = at && written.at(-at)!;
  if (!now) return null;
  switch (kind) {
    case 'longer':
    case 'shorter':
    case 'fix_len': {
      const length = lengthIn(line, lang) || (kind === 'fix_len' ? '' : longer(lengthOf(now), kind === 'longer' ? 1 : -1));
      return length && at === 1 ? [`@fix:${length}`] : null;
    }
    case 'sharp':
    case 'flat':
    case 'natural':
      return nameOf(now) ? [setTo(at, nameOf(now)[0] + (kind === 'natural' ? '' : ACC.en[kind]))] : null;
    case 'fix_name':
    case 'set_nth': {
      const names = named(line.replace(NOT[lang], ''), lang);
      const into = names.at(-1);
      // (one name alone is what it should be; the note it takes the place of is the one spoken of besides)
      const from = names.length > 1 ? at : which(line.replace(/(?<!\p{L})(?:d[óo]|r[ée]|mi|f[áa]|sol|l[áa]|si)(?!\p{L})/giu, ' ').replace(lang === 'en' ? /\b[A-Ga-g]\b/g : /$^/, ' '), lang, written);
      if (into) return from ? [setTo(from, into)] : null;
      const by = has(line, pt ? '(long|comprid|demorad)\\p{L}*|(?:curt|rápid)\\p{L}*' : '(longer|long)|(?:shorter|short|quicker)');
      const length = lengthIn(line, lang) || (by ? longer(lengthOf(now), by[1] ? 1 : -1) : '');
      return length && at === 1 ? [`@fix:${length}`] : null;
    }
  }
  return null;
}

/** The step of a phrase that is over, once the server said what it asks for. */
export function decide(step: Step, kind: Kind | undefined, text: string, lang: VoiceLang, about: About): Step {
  const [name, sure] = kind ?? ['', 0];
  if (sure < LIKELY || !(name in SAME)) return step;
  const found = [...step.notes, ...step.then];
  const same = found.some((one) => SAME[name].test(one));
  const line = mended(text, lang);
  // ("agora faz descer do si pro sol": all that is between the two)
  const two = found.filter((one) => !one.startsWith('@duration'));
  if (name === 'run' && sure > 0.8 && two.length === 2 && two.every((one) => /^[A-G][^+]*$/.test(one)) && named(line, lang).length === 2) {
    const down = has(line, lang === 'pt' ? '(?:desc|cai|despenc)\\p{L}*|pra baixo' : 'down\\w*|descend\\w*|fall\\w*|drop\\w*');
    const up = has(line, lang === 'pt' ? '(?:sub|sob|escal)\\p{L}*|pra cima' : 'up|climb\\w*|ris\\w*|ascend\\w*');
    // ("up to an A and down to an E": two notes, and not a run)
    const all = up && down ? [] : sing(line.replace(BETWEEN[lang], (_, from: string) => (lang === 'pt' ? `${down ? 'desce' : 'sobe'} de ${from} até ` : `from ${from} ${down ? 'down' : 'up'} to `)), lang, about, true);
    if (all.length > 2) return { ...step, notes: all };
  }
  const { events: places, rest } = placed(line, lang);
  // ("tira essas duas notas": the rules may have missed how many)
  const more = name === 'drop' && found.length === 1 && found[0] === '@drop' && countIn(line, lang) > 1;
  if (found.length && !more && (same || sure < RATHER || found.some((one) => PLAIN.test(one)))) return step;
  const names = found.filter((one) => /^[A-G]/.test(one)).length;
  if (names && (AROUND.test(name) || (names > 1 && NONE.test(name)))) return step;
  if (!found.length) {
    const words = text.split(/\s+/).length;
    if (!step.lost && (sure < (has(line, MUSIC[lang]) ? SURE : CLEAR) || words > WORDS)) return step;
    if (name === 'tempo_is' && words > FEW && !has(line, PACE[lang])) return step;
  }
  // ("esquece o que eu falei": all of it, and not a note of it)
  if (name === 'drop' && !more && found[0] === '@undo' && !has(line, lang === 'pt' ? 'notas?|últim[oa] (?!frase|coisa)' : 'notes?|one')) return step;
  // ("that last note, say it again")
  if (/^(?:drop|undo)$/.test(name) && found[0] === '@repeat') return step;
  // ("esse ficou agudo, desce pra um sol": a note put right is hardly ever one to write)
  if (/^(?:write|run|again|rest|chord)$/.test(name) && found.some((one) => /^@(?:fix|set)/.test(one)) && sure < 0.85) return step;
  const events = asked(name, rest, lang, about) ?? (places.length ? asked(name, line, lang, about) : null);
  if (!events) return found.length ? step : { ...step, lost: true };
  const all = name === 'low' || name === 'high' ? events : [...places, ...events];
  const doubt = sure < SURE;
  return all.some(isRequest) ? { notes: [], then: all, doubt, lost: false } : { notes: all, then: [], doubt, lost: false };
}
