// Item L26g (writing notes by voice): the instruments one can ask for by name ("vai para o oboé", "second violin"), and which staves of
// the score they are. MuseScore's id of an instrument (share/instruments/instruments.xml) is the same in every language.
//
// Also imported by the Node tools in tools/leve/voz/: only erasable TypeScript here.
import type { VoiceLang } from './grammar.ts';

/** What is known of a staff's instrument. */
interface Played {
  instrument: string;
  name: string;
}

/** Each kind's ids; where there are two, the second is for a score with none of the first ("violão" is any guitar when there is no other). */
const KINDS: Record<string, RegExp[]> = {
  violin: [/^violins?$/],
  viola: [/^violas?$/],
  cello: [/^(?:violoncellos?|celo)$/],
  contrabass: [/^(?:contrabass(?:es)?|double-bass|octobass)$/],
  bassguitar: [/^(?:.*(?:electric-bass|bass-guitar).*|acoustic-bass)$/, /^bass(?:-synthesizer)?$/, /^(?:contrabass(?:es)?|double-bass)$/],
  bass: [/^(?:contrabass(?:es)?|double-bass)$/, /^(?:.*(?:electric-bass|bass-guitar).*|acoustic-bass)$/, /^bass(?:-synthesizer)?$/],
  piccolo: [/piccolo$/],
  flute: [/^(?:.+-)?flute$/, /recorder$|flageolet$|^traverso$/],
  recorder: [/recorder$/],
  oboe: [/oboe$/],
  clarinet: [/clarinet(?:-bass-clef)?$/],
  bassoon: [/bassoon$/],
  sax: [/saxophone$/],
  trumpet: [/trumpet$/, /cornet$|^flugelhorn$/],
  horn: [/^(?:(?:[a-g]b?|vienna)-)?horn(?:-|$)/],
  trombone: [/trombone(?:-treble)?$/],
  tuba: [/tuba(?:-treble)?$/, /sousaphone|^euphonium/],
  piano: [/piano$/],
  guitar: [/^guitar-|^(?:.+-string|soprano|alto|contra|baritone)-(?:alto-)?guitar/, /guitar/],
  electricguitar: [/^electric-guitar/, /guitar/],
  ukulele: [/ukulele/],
  cavaquinho: [/^cavaquinho/],
  mandolin: [/mandolin|mandola/],
  harp: [/^harp$/],
  organ: [/organ$/, /^harmonium$/],
  keyboard: [/^(?:electric-piano|clavinet)$|synth/, /organ$|piano$|^harpsichord$/],
  accordion: [/^(?:accordion|bandoneon|concertina)$/],
  harpsichord: [/^(?:harpsichord|virginal|clavichord)$/],
  harmonica: [/harmonica/],
  timpani: [/^timpani$/],
  xylophone: [/xylophone$/],
  vibraphone: [/^vibraphone$/],
  marimba: [/marimba/],
  vocals: [/^(?:voice|women|men|(?:boy-|mezzo-)?soprano|contralto|alto|countertenor|tenor|baritone|bass)(?:-c-clef)?$/],
  soprano: [/^(?:boy-|mezzo-)?soprano(?:-c-clef)?$/, /^women$/],
  alto: [/^(?:contralto|alto|countertenor)(?:-c-clef)?$/],
  tenor: [/^tenor(?:-c-clef)?$/, /^men$/],
  baritone: [/^baritone(?:-c-clef)?$/],
  banjo: [/banjo/],
  drums: [/^(?:drumset|drum-kit-\d)$/, /drum|percussion/],
};

/** Each kind's names, as they are said. */
export const INSTRUMENTS: Record<VoiceLang, Record<string, string>> = {
  pt: {
    violino: 'violin', violinos: 'violin', viola: 'viola', violas: 'viola', violoncelo: 'cello', violoncelos: 'cello', cello: 'cello', contrabaixo: 'contrabass', contrabaixos: 'contrabass', baixo: 'bassguitar',
    flauta: 'flute', flautas: 'flute', flautim: 'piccolo', oboé: 'oboe', clarinete: 'clarinet', clarinetes: 'clarinet', fagote: 'bassoon', saxofone: 'sax', sax: 'sax',
    trompete: 'trumpet', trompetes: 'trumpet', trompa: 'horn', trompas: 'horn', trombone: 'trombone', trombones: 'trombone', tuba: 'tuba',
    piano: 'piano', violão: 'guitar', guitarra: 'electricguitar', ukulele: 'ukulele', cavaquinho: 'cavaquinho', bandolim: 'mandolin', harpa: 'harp', órgão: 'organ', teclado: 'keyboard', acordeão: 'accordion', sanfona: 'accordion', cravo: 'harpsichord', gaita: 'harmonica', banjo: 'banjo',
    tímpano: 'timpani', tímpanos: 'timpani', xilofone: 'xylophone', vibrafone: 'vibraphone', marimba: 'marimba', bateria: 'drums',
    canto: 'vocals', soprano: 'soprano', contralto: 'alto', tenor: 'tenor', barítono: 'baritone',
  },
  en: {
    violin: 'violin', violins: 'violin', viola: 'viola', violas: 'viola', cello: 'cello', cellos: 'cello', bass: 'bass',
    flute: 'flute', flutes: 'flute', piccolo: 'piccolo', recorder: 'recorder', oboe: 'oboe', clarinet: 'clarinet', clarinets: 'clarinet', bassoon: 'bassoon', saxophone: 'sax', sax: 'sax',
    trumpet: 'trumpet', trumpets: 'trumpet', horn: 'horn', horns: 'horn', trombone: 'trombone', trombones: 'trombone', tuba: 'tuba',
    piano: 'piano', guitar: 'guitar', ukulele: 'ukulele', mandolin: 'mandolin', harp: 'harp', organ: 'organ', keyboard: 'keyboard', accordion: 'accordion', harpsichord: 'harpsichord', harmonica: 'harmonica', banjo: 'banjo',
    timpani: 'timpani', xylophone: 'xylophone', vibraphone: 'vibraphone', marimba: 'marimba', drums: 'drums',
    vocals: 'vocals', soprano: 'soprano', alto: 'alto', tenor: 'tenor', baritone: 'baritone',
  },
};

/** The staves of an instrument asked for; those whose name says so, when their id does not (a score of another program). */
export function ofKind<T extends Played>(kind: string, staves: T[]): T[] {
  for (const pattern of KINDS[kind] ?? []) {
    const found = staves.filter((one) => pattern.test(one.instrument));
    if (found.length) return found;
  }
  const names = Object.values(INSTRUMENTS).flatMap((all) => Object.keys(all).filter((name) => all[name] === kind));
  return staves.filter((one) => one.name.toLowerCase().split(/[^\p{L}]+/u).some((word) => names.includes(word)));
}

/** The names a score's instruments may be asked for by. */
export const namesIn = (staves: Played[], lang: VoiceLang): string[] => {
  const kinds = new Set(Object.values(INSTRUMENTS[lang]).filter((kind) => ofKind(kind, staves).length));
  return Object.keys(INSTRUMENTS[lang]).filter((name) => kinds.has(INSTRUMENTS[lang][name]));
};

/** Whether an instrument is written in the bass clef. */
export const isLow = ({ instrument }: Played): boolean =>
  /^(?:violoncellos?|contrabass(?:es)?|double-bass|bassoon|contrabassoon|euphonium|timpani|baritone|bass|men|.*(?:tuba|sousaphone)|(?:tenor-|bass-|contrabass-)?trombone|.*(?:electric-bass|bass-guitar).*|acoustic-bass|viola-da-gamba|baryton)$/.test(instrument);
