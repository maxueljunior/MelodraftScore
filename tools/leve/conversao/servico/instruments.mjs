// Item L41b: the instruments a person may say play in an audio of "other instruments", before it is converted. One closed
// list for the service (which refuses anything else), the app (leve/src/convertInstruments.ts, which shows those that the
// service it talks to says it knows: GET /limits) and choose.py (which gives each of them its notes; a test compares the two).

export const INSTRUMENTS = [
    'voice',
    'piano', 'harpsichord', 'organ', 'accordion', 'synth',
    'acoustic-guitar', 'electric-guitar', 'electric-bass',
    'violin', 'viola', 'cello', 'double-bass', 'strings', 'harp',
    'flute', 'piccolo', 'recorder', 'oboe', 'english-horn', 'clarinet', 'bassoon',
    'soprano-sax', 'alto-sax', 'tenor-sax', 'baritone-sax',
    'trumpet', 'horn', 'trombone', 'tuba', 'brass',
    'drums', 'timpani', 'vibraphone', 'marimba', 'xylophone', 'glockenspiel',
];
/** How many at a time, the drums aside: a MIDI file has 15 channels for them. */
export const MOST_INSTRUMENTS = 15;
/** The longest answer there can be, in bytes: nothing longer is even read. */
export const INSTRUMENTS_MAX_BYTES = INSTRUMENTS.join(',').length;

/** The ones named in a text ("violin,cello"), each once, in the list's order; none for an empty text; null when anything in
 *  it is not in the list, or they are too many. */
export function instrumentsIn(text) {
    if (typeof text !== 'string' || text.length > INSTRUMENTS_MAX_BYTES) return null;
    if (!text) return [];
    const named = new Set(text.split(','));
    const known = INSTRUMENTS.filter(i => named.has(i));
    return known.length === named.size && known.filter(i => i !== 'drums').length <= MOST_INSTRUMENTS ? known : null;
}
