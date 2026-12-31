// Item L45b: the instruments of a MIDI, MEI or MNX file written by MuseScore, known again when it is opened. None of the
// three says which instrument of the list a part was: a MIDI has the part's name and its General MIDI program, MEI those and
// the abbreviated name, the transposition and the staff lines, and MNX the names, the transposition and a drumset's
// drums. MuseScore's importers look at only some of it (MIDI at the program, MEI at the names as a pitched instrument, MNX
// at none: a piano, or a drumset), so most parts came back as another instrument, with another sound. Here, once the
// importer has read the file, each part is compared with every instrument of the list by all the file tells; one that is
// another is replaced, as "Replace instrument" does, and the score is read again from its own .mscx, without the
// replacement in its undo stack. A file of another program, and a part whose name is not of the list, stay as they were.

/** What this needs of the engine: the worker's, and the tools' in Node. */
export interface ReadingEngine {
  ccall(name: string, returns: string | null, types?: string[], values?: unknown[]): unknown;
  FS: {
    readFile(path: string): Uint8Array;
    writeFile(path: string, data: string | Uint8Array): void;
    mkdirTree(path: string): void;
  };
}

interface Drums {
  /** The drums' names by their pitch; null for the whole General MIDI drumset */
  names: Map<number, string> | null;
}

/** An instrument of instruments.xml, as far as a file can tell it. */
export interface KnownInstrument {
  id: string;
  /** The names the score gives it, and others MuseScore gives it (the Replace instrument's, and those without its key) */
  onScore: Set<string>;
  others: Set<string>;
  /** Its long name in the app's language, without its key: a MIDI's names start with it */
  plainName: string;
  shortNames: Set<string>;
  /** Of its channels, the first one's first */
  programs: number[];
  transpose: string;
  drums: Drums | null;
  tablature: boolean;
  lines: number;
  staves: number;
  /** Its first staff's clefs, at concert pitch and transposed */
  clefs: string[];
  range: [number, number];
  /** The one of its kind MuseScore offers first: the clarinet in B♭ */
  usual: boolean;
}

/** A part as an importer made it, or as its file has it. */
export interface PartRead {
  id: string;
  longName: string;
  shortName: string;
  /** -1 when the file does not say it */
  program: number;
  transpose: string;
  /** Its drums, for a part with a drumset, or one of MEI with the percussion clef */
  drums: Drums | null;
  lines: number;
  staves: number;
  clefs: string[];
  pitches: number[];
}

type Format = 'midi' | 'mei' | 'mnx';
const FORMATS: Record<string, Format> = { mid: 'midi', midi: 'midi', kar: 'midi', mei: 'mei', mnx: 'mnx', json: 'mnx' };

const unescape = (xml: string): string =>
  xml.replace(/&(?:lt|gt|quot|apos|amp);/g, (entity) => ({ '&lt;': '<', '&gt;': '>', '&quot;': '"', '&apos;': "'", '&amp;': '&' })[entity]!);
const inner = (xml: string, name: string): string | undefined => xml.match(new RegExp(`<${name}(?:\\s[^>]*)?>([^<]*)</${name}>`))?.[1];
const textOf = (xml: string, name: string): string => unescape(inner(xml, name) ?? '');
const numberOf = (xml: string, name: string, otherwise: number): number => Number(inner(xml, name) ?? otherwise);
const blocks = (xml: string, name: string): string[] => xml.match(new RegExp(`<${name}(?:\\s[^>]*)?>[\\s\\S]*?</${name}>`, 'g')) ?? [];
const transposeOf = (xml: string): string => `${numberOf(xml, 'transposeDiatonic', 0)},${numberOf(xml, 'transposeChromatic', 0)}`;

/** The clefs these tags give the first staff (the others say theirs: <clef staff="2">); the treble one without any */
const clefsOf = (xml: string, ...tags: string[]): string[] => {
  const clefs = tags.flatMap((tag) => xml.match(new RegExp(`<${tag}>([^<]*)<`))?.[1] ?? []);
  return clefs.length ? clefs : ['G'];
};

/** The translations the page gives the engine (tools/leve/menus.mjs), looked up as MuseScore's mtrc does. */
function translator(texts: string | null): (context: string, source: string, disambiguation: string) => string {
  const table = new Map<string, string>();
  let context = '';
  for (const line of texts?.split('\n') ?? []) {
    if (line.startsWith('\x01')) context = line.slice(1);
    else {
      const [disambiguation, source, translation] = line.split('\t');
      if (translation !== undefined) table.set(`${context}\x01${disambiguation}\x01${source}`, translation);
    }
  }
  return (where, source, disambiguation) => table.get(`${where}\x01${disambiguation}\x01${source}`) ?? table.get(`${where}\x01\x01${source}`) ?? source;
}

/** Every instrument of the list MuseScore offers, with its names in English and in the app's language. */
export function knownInstruments(xml: string, texts: string | null): KnownInstrument[] {
  const own = new Map<string, string>();
  for (const block of xml.replace(/<!--[\s\S]*?-->/g, '').match(/<Instrument id="[^"]*">[\s\S]*?<\/Instrument>/g) ?? []) own.set(block.slice(16, block.indexOf('"', 16)), block);
  /** With what it takes from another (<init>) after its own, so its own is found first */
  const whole = (block: string): string => {
    const from = own.get(textOf(block, 'init'));
    return from ? block + whole(from) : block;
  };
  const languages = [translator(null), ...(texts ? [translator(texts)] : [])];
  const known: KnownInstrument[] = [];
  for (const [id, block] of own) {
    // (the few without a name are what others are made from)
    if (!inner(block, 'trackName') || !inner(block, 'longName')) continue;
    const all = whole(block);
    const onScore = new Set<string>();
    const others = new Set<string>();
    const shortNames = new Set<string>();
    let plainName = '';
    const trait = all.match(/<traitName type="([^"]*)">([^<]*)</);
    for (const tr of languages) {
      const name = (tag: string): string => tr('engraving/instruments', textOf(all, tag), `${id} ${tag}`);
      const [long, short, track] = [name('longName'), name('shortName'), name('trackName')];
      const mark = trait ? tr('engraving/instruments', unescape(trait[2]), `${id} traitName`).replace(/[*()]/g, '') : '';
      const inKey = (what: string, where: string): string =>
        tr('notation', '%1 in %2', `Transposing instrument displayed in the ${where}`).replace('%1', what).replace('%2', mark);
      const shown = trait?.[1] === 'transposition' && !trait[2].includes('(');
      plainName = long;
      onScore.add(shown ? inKey(long, 'score') : long);
      shortNames.add(shown ? inKey(short, 'score') : short);
      others.add(long).add(track);
      if (trait?.[1] === 'transposition') others.add(inKey(track, 'UI'));
      else if (trait?.[1] === 'tuning') others.add(tr('notation', '%1 %2', 'Tuned instrument displayed in the UI').replace('%1', mark).replace('%2', track));
      else if (trait?.[1] === 'course') others.add(tr('notation', '%1 (%2)', 'String instrument displayed in the UI').replace('%1', track).replace('%2', mark));
    }
    const drums = blocks(all, 'Drum').map((drum): [number, string] => [Number(drum.match(/pitch="(\d+)"/)?.[1]), textOf(drum, 'name')]);
    const staffType = all.match(/<stafftype(?: staffTypePreset="([^"]*)")?>([^<]*)</);
    const range = (inner(all, 'pPitchRange') ?? '0-127').split('-').map(Number);
    const programs = blocks(all, 'Channel').map((channel) => Number(channel.match(/<program value="(\d+)"/)?.[1] ?? 0));
    known.push({
      id, onScore, others, plainName, shortNames,
      programs: programs.length ? programs : [0],
      transpose: transposeOf(all),
      drums: numberOf(all, 'drumset', 0) ? { names: drums.length ? new Map(drums) : null } : null,
      tablature: staffType?.[2] === 'tablature',
      lines: staffType?.[1] === 'perc1Line' ? 1 : numberOf(all, 'stafflines', 5),
      staves: numberOf(all, 'staves', 1),
      clefs: clefsOf(all, 'clef', 'concertClef', 'transposingClef'),
      range: [range[0], range[1]],
      usual: trait?.[2].includes('*') ?? false,
    });
  }
  return known;
}

/** How a part's name is an instrument's: 2 as the score shows it, 1 another name of it, 0 not. One of several
 *  has a number after it ("Flute 2"). */
function nameMatch(name: string, instrument: KnownInstrument): number {
  const single = name.replace(/\s\d+$/, '');
  if (!name) return 0;
  if (instrument.onScore.has(name) || instrument.onScore.has(single)) return 2;
  return instrument.others.has(name) || instrument.others.has(single) ? 1 : 0;
}

/** Of the drums of both, the part that are the same (pitch and name), from 0 to 1. */
function drumsAlike(part: Map<number, string>, names: Map<number, string>): number {
  let same = 0;
  for (const [pitch, name] of part) if (names.get(pitch) === name) same += 1;
  return same / Math.max(part.size, names.size);
}

/** The instrument of the list a part is, by all its file tells; the one it was taken for when nothing else fits
 *  better, or null when the file does not tell. */
export function instrumentOf(part: PartRead, format: Format, known: KnownInstrument[]): KnownInstrument | null {
  let best: KnownInstrument | null = null;
  let most = 0;
  for (const instrument of known) {
    if (!part.drums !== !instrument.drums) continue;
    const named = nameMatch(part.longName, instrument);
    let score = named * 10;
    const kit = part.drums?.names;
    if (format === 'mnx' && kit) {
      // A drumset is known by its drums (as MusicXML's, patch 0055): more than half of them the same
      // (the General MIDI drumset is not in the list: the part's name tells, and that it has as many)
      const alike = instrument.drums!.names ? drumsAlike(kit, instrument.drums!.names) : named && kit.size > 40 ? 0.51 : 0;
      if (alike <= 0.5) continue;
      score += alike * 1000;
    } else if (!named) continue;
    if (format !== 'mnx' && part.program >= 0) {
      if (!instrument.programs.includes(part.program)) continue;
      if (instrument.programs[0] === part.program) score += 4;
    }
    if (format !== 'midi') {
      if (instrument.transpose !== part.transpose) continue;
      if (instrument.shortNames.has(part.shortName.replace(/\s\d+$/, '')) || instrument.shortNames.has(part.shortName)) score += 8;
      // (a MIDI's clefs are of the importer's choice)
      if (instrument.clefs.some((clef) => part.clefs.includes(clef))) score += 3;
      if (format === 'mei' && instrument.drums && instrument.lines === part.lines) score += 4;
    }
    if (instrument.staves === part.staves) score += 2;
    const drumNames = instrument.drums?.names;
    if (part.pitches.every((pitch) => (instrument.drums ? !drumNames || drumNames.has(pitch) : pitch >= instrument.range[0] && pitch <= instrument.range[1]))) score += 6;
    // The importers make no tablature
    if (instrument.tablature) score -= 9;
    if (instrument.usual) score += 1;
    if (instrument.id === part.id) score += 0.5;
    if (score > most) [best, most] = [instrument, score];
  }
  return best;
}

/** Whether MuseScore wrote the file: what of it no other program is likely to write the same. */
export function writtenByMuseScore(format: Format, bytes: Uint8Array): boolean {
  if (format === 'midi') {
    // 480 ticks, and a channel starts with these controllers in this order, then the port (ExportMidi::write)
    const start = asLatin1(bytes.subarray(0, 8192));
    return start.startsWith('MThd\0\0\0\x06\0\x01') && start.slice(12, 14) === '\x01\xe0'
      && /[\xb0-\xbf]\x79\0(?:\0[^\xc0-\xcf][^]?[^]?){0,12}?\0[\xc0-\xcf][^]\0[\xb0-\xbf]\x07[^]\0\x0a[^]\0\x5b[^]\0\x5d[^]\0\xff\x21\x01/.test(start);
  }
  const text = new TextDecoder().decode(bytes);
  if (format === 'mei') return /<section xml:id="s1"/.test(text) && /<staff xml:id="m1s1"/.test(text) && /<layer xml:id="m1s1l1"/.test(text);
  try {
    // Each part has its element's id in MuseScore (EID: two numbers in base 64)
    const { parts } = JSON.parse(text) as { parts?: { id?: string }[] };
    return !!parts?.length && parts.every(({ id }) => /^[A-Za-z0-9+/]{6,11}_[A-Za-z0-9+/]{6,11}$/.test(id ?? ''));
  } catch {
    return false;
  }
}

/** The names of a MIDI's tracks that MuseScore wrote: one for each staff, at the start of its track. */
export function trackNames(bytes: Uint8Array): string[] {
  const names: string[] = [];
  const size = (at: number): number => new DataView(bytes.buffer, bytes.byteOffset).getUint32(at);
  for (let at = 14; at + 12 <= bytes.length; at += 8 + size(at + 4)) {
    // (delta 0, FF 03, the length in one byte)
    const named = bytes[at + 8] === 0 && bytes[at + 9] === 0xff && bytes[at + 10] === 3 && bytes[at + 11] < 128;
    names.push(named ? new TextDecoder().decode(bytes.subarray(at + 12, at + 12 + bytes[at + 11])) : '');
  }
  return names;
}

/** The bytes as a string, one character each (TextDecoder's latin1 is windows-1252, which moves 0x80 to 0x9f) */
function asLatin1(bytes: Uint8Array): string {
  let out = '';
  for (const byte of bytes) out += String.fromCharCode(byte);
  return out;
}

/** A MEI file as its importer has to read it: MuseScore's exporter leaves a staff outside its part's bracket (an organ's
 *  pedal) without a label, which its importer takes for another part, a piano. The part's label is put on a group around
 *  all of its staves. Any other file, as it is. */
export function wholeParts(suffix: string, bytes: Uint8Array): Uint8Array {
  if (FORMATS[suffix.toLowerCase()] !== 'mei' || !writtenByMuseScore('mei', bytes)) return bytes;
  const text = new TextDecoder().decode(bytes);
  // Every part has an <instrDef>, so a staff without one is of the part before it
  const label = '\\s*(?:<label>(?:(?!</label>)[^])*</label>\\s*)?(?:<labelAbbr>(?:(?!</labelAbbr>)[^])*</labelAbbr>\\s*)?<instrDef[^>]*/>';
  const staff = '\\s*<staffDef\\s(?:(?!</staffDef>|<instrDef)[^])*</staffDef>';
  const part = new RegExp(`(<(staffGrp|staffDef)(?:\\s[^>]*)?>)(${label})((?:(?!</\\2>|<instrDef)[^])*</\\2>)((?:${staff})+)`, 'g');
  const end = text.indexOf('</scoreDef>');
  const start = text.slice(0, end).replace(part, (_all, open: string, _tag: string, names: string, own: string, others: string) => `<staffGrp>${names}${open}${own}${others}</staffGrp>`);
  return start.length === end ? bytes : new TextEncoder().encode(start + text.slice(end));
}

const PART = /<Part id="[\s\S]*?<\/Part>/g;
const instrumentBlock = (part: string): string => part.match(/<Instrument id="[\s\S]*<\/Instrument>/)?.[0] ?? '';

/** The parts of a .mscx an importer's score was written to. */
export function partsRead(mscx: string, format: Format): PartRead[] {
  const music = mscx.slice(mscx.lastIndexOf('</Part>'));
  const staves = music.match(/<Staff id="\d+">[\s\S]*?<\/Staff>/g) ?? [];
  let staff = 0;
  return (mscx.match(PART) ?? []).map((part) => {
    const xml = instrumentBlock(part);
    const count = part.slice(0, part.indexOf('<Instrument ')).match(/<Staff[\s>]/g)?.length ?? 1;
    const own = staves.slice(staff, staff + count).join('');
    staff += count;
    const kit = blocks(xml, 'Drum').map((drum): [number, string] => [Number(drum.match(/pitch="(\d+)"/)?.[1]), textOf(drum, 'name')]);
    // MEI has no drumset: its percussion clef tells (the clef at the start, the first of the staff's)
    const percussion = format === 'mei' ? /^PERC/.test(inner(own, 'concertClefType') ?? '') : /<useDrumset>1</.test(xml);
    return {
      id: xml.match(/^<Instrument id="([^"]*)"/)?.[1] ?? '',
      longName: textOf(xml, 'longName'),
      shortName: textOf(xml, 'shortName'),
      program: Number(xml.match(/<program value="(\d+)"/)?.[1] ?? -1),
      transpose: transposeOf(xml),
      drums: percussion ? { names: kit.length ? new Map(kit) : null } : null,
      lines: numberOf(part, 'lines', 5),
      staves: count,
      clefs: clefsOf(own.match(/<Clef>[\s\S]*?<\/Clef>/)?.[0] ?? '', 'concertClefType', 'transposingClefType'),
      pitches: [...new Set([...own.matchAll(/<pitch>(\d+)</g)].map((match) => Number(match[1])))],
    };
  });
}

const escape = (text: string): string => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
/** `xml` with its first <name> saying `text` */
const withText = (xml: string, name: string, text: string): string => xml.replace(new RegExp(`<${name}(?:\\s*/>|>[^<]*</${name}>)`), () => `<${name}>${escape(text)}</${name}>`);
const drumsOf = (xml: string): Map<string, string> => new Map(blocks(xml, 'Drum').map((drum) => [drum.match(/pitch="(\d+)"/)?.[1] ?? '', drum]));

/** The part `after` its instrument was replaced, with what its file said of it (`before`): its names, its volume, its
 *  staves as they were, or for percussion as many lines, and the drums of its drumset. */
export function partKeeping(before: string, after: string, format: Format, fileName: string): string {
  let instrument = instrumentBlock(after);
  const read = instrumentBlock(before);
  let part = after.slice(0, after.indexOf('<Instrument '));
  // MuseScore names a MIDI's part after its instrument and its track
  const name = format === 'midi' ? `${textOf(instrument, 'longName')}, ${fileName}` : textOf(read, 'longName');
  instrument = withText(instrument, 'longName', name);
  if (format !== 'midi') instrument = withText(instrument, 'shortName', textOf(read, 'shortName'));
  part = withText(part, 'trackName', name);

  const volume = read.match(/<Channel[\s\S]*?<\/Channel>/)?.[0].match(/<controller ctrl="7" value="\d+"\/>/)?.[0];
  if (volume) instrument = instrument.replace(/<controller ctrl="7" value="\d+"\/>\s*/, '').replace(/<program value/, `${volume}<program value`);

  let lines = numberOf(before, 'lines', 5);
  if (!/<useDrumset>1</.test(instrument)) {
    // A pitched part's staves are as they were
    const header = before.slice(0, before.indexOf('<trackName'));
    return header + part.slice(part.indexOf('<trackName')) + instrument + after.slice(after.lastIndexOf('</Instrument>') + '</Instrument>'.length);
  }
  const own = drumsOf(read);
  const list = drumsOf(instrument);
  if (format === 'mnx' && list.size) {
    // The importer counts the lines from the middle of a staff of five (createDrumset); the drums that are the
    // instrument's say how far that is from its own, and so how many lines the staff had
    const line = (drum: string): number => numberOf(drum, 'line', 0);
    const known = [...own].filter(([pitch, drum]) => list.has(pitch) && textOf(list.get(pitch)!, 'name') === textOf(drum, 'name'));
    const off = known.map(([pitch, drum]) => line(list.get(pitch)!) - line(drum)).sort((a, b) => a - b)[known.length >> 1] ?? 0;
    lines += off;
    const kept = [...own].map(([pitch, drum]) => {
      const same = known.some(([of]) => of === pitch);
      return withText(same ? list.get(pitch)! : drum, 'line', String(line(drum) + off));
    });
    const first = instrument.indexOf('<Drum ');
    instrument = instrument.slice(0, first) + kept.join('') + instrument.slice(instrument.lastIndexOf('</Drum>') + '</Drum>'.length);
  }
  if (format !== 'midi' && lines > 0 && lines <= 14) {
    part = part.replace(/<StaffType [\s\S]*?<\/StaffType>/g, (type) =>
      numberOf(type, 'lines', 5) === lines ? type : /<lines>/.test(type) ? withText(type, 'lines', String(lines)) : type.replace('</name>', `</name><lines>${lines}</lines>`),
    );
  }
  return part + instrument + after.slice(after.lastIndexOf('</Instrument>') + '</Instrument>'.length);
}

/** The notes of a percussion staff with the noteheads (and in a MIDI, which has none, the stems) of the drumset they
 *  are now of: the importer gave them those of the one it took it for. */
export function notesOfDrums(staff: string, instrument: string, format: Format): string {
  const drums = drumsOf(instrument);
  if (!drums.size) return staff;
  return staff.replace(/<Chord>[\s\S]*?<\/Chord>/g, (chord) => {
    let stem: string | undefined;
    const out = chord.replace(/<Note>[\s\S]*?<\/Note>/g, (note) => {
      const drum = drums.get(inner(note, 'pitch') ?? '');
      if (!drum) return note;
      stem ??= inner(drum, 'stem');
      // (MEI says a notehead that is not the usual one)
      if (format === 'mei' && /<head>/.test(note)) return note;
      const head = inner(drum, 'head') ?? 'normal';
      const plain = note.replace(/<head>[^<]*<\/head>\s*/, '');
      return head === 'normal' ? plain : plain.replace(/<\/tpc2?>(?![\s\S]*<\/tpc2?>)/, (end) => `${end}<head>${head}</head>`);
    });
    if (format !== 'midi' || !stem) return out;
    const direction = stem === '1' ? 'up' : stem === '2' ? 'down' : '';
    const bare = out.replace(/<StemDirection>[^<]*<\/StemDirection>\s*/, '');
    return direction ? bare.replace('<Note>', `<StemDirection>${direction}</StemDirection><Note>`) : bare;
  });
}

const FOLDER = '/work/known';
const FILE = `${FOLDER}/score.mscx`;
const NO_MEI = `${FOLDER}/none.mei`;
const LIST = '/res/engraving/instruments/instruments.xml';
let listed: { texts: string | null; known: KnownInstrument[] } | null = null;

/**
 * After an importer read the file `bytes` (its suffix `suffix`): when MuseScore wrote it and a part is another
 * instrument than the one it was taken for, the score is open again with it. `texts` are the instruments' names in the
 * app's language, as the engine was given them. True when the score open is another than the importer's; throws when it
 * could not be read again, and then the importer has to read the file once more.
 */
export function knowInstruments(engine: ReadingEngine, suffix: string, bytes: Uint8Array, texts: string | null): boolean {
  const format = FORMATS[suffix.toLowerCase()];
  if (!format || !writtenByMuseScore(format, bytes)) return false;
  const decoder = new TextDecoder();
  const written = (): string => {
    engine.FS.mkdirTree(FOLDER);
    if (engine.ccall('leve_export', 'number', ['string', 'string', 'number', 'number'], [FILE, 'mscx', 0, 0]) !== 1) return '';
    return decoder.decode(engine.FS.readFile(FILE));
  };
  if (!listed || listed.texts !== texts) listed = { texts, known: knownInstruments(decoder.decode(engine.FS.readFile(LIST)), texts) };
  const { known } = listed;
  const before = written();
  const names: string[] = [];
  let wrong = false;
  let staffAt = 0;
  const found = partsRead(before, format).map((part, index) => {
    if (format === 'midi') {
      // The importer puts its instrument's name before the track's; one it has no name for (the generic recorder,
      // harmonica, sheng, balalaika), it calls by its General MIDI program's, which has no comma
      const plain = known.find(({ id }) => id === part.id)?.plainName;
      const comma = plain === undefined ? part.longName.indexOf(', ') : part.longName.startsWith(`${plain}, `) ? plain.length : -1;
      part.longName = comma < 0 ? '' : part.longName.slice(comma + 2);
    }
    names[index] = part.longName;
    const track = staffAt;
    staffAt += part.staves;
    // (it calls an organ's manuals "Manual", whatever their track's name)
    if (format === 'midi' && part.staves === 3 && part.longName === 'Manual') part.longName = trackNames(bytes)[track] ?? '';
    const instrument = instrumentOf(part, format, known);
    if (instrument && (instrument.id !== part.id || (part.drums && format !== 'midi'))) wrong = true;
    // (what else the instrument has, MIDI's importer gives it from the list; MEI's never does, nor MNX's to a drumset)
    const whole = format === 'midi' || (format === 'mnx' && !part.drums);
    return instrument && !(whole && instrument.id === part.id) ? instrument : null;
  });
  if (!wrong) return false;
  const replaced = found.map((instrument, part) => !!instrument && engine.ccall('leve_instrument_replace', 'number', ['number', 'string'], [part, instrument.id]) === 1);
  const after = written();
  const partsAfter = after.match(PART) ?? [];
  const end = '</Part>';
  const STAFF = /<Staff id="\d+">[\s\S]*?<\/Staff>/g;
  const musicAfter = after.slice(after.lastIndexOf(end)).match(STAFF) ?? [];
  // The score as it was read, but the parts replaced; and their notes where the new instrument transposes them otherwise
  // (a MIDI says only how they sound) or is a drumset
  const staves: ((xml: string, staff: number) => string)[] = [];
  let index = 0;
  const head = before.slice(0, before.lastIndexOf(end) + end.length).replace(PART, (part) => {
    const at = index;
    index += 1;
    const out = replaced[at] ? partKeeping(part, partsAfter[at], format, names[at]) : part;
    const [was, is] = [instrumentBlock(part), instrumentBlock(out)];
    const moved = replaced[at] && transposeOf(was) !== transposeOf(is);
    const count = part.slice(0, part.indexOf('<Instrument ')).match(/<Staff[\s>]/g)?.length ?? 1;
    for (let i = 0; i < count; i += 1) staves.push((xml, staff) => (replaced[at] ? notesOfDrums(moved ? musicAfter[staff] : xml, is, format) : xml));
    return out;
  });
  let staff = 0;
  const rest = before.slice(before.lastIndexOf(end) + end.length).replace(STAFF, (xml) => {
    const out = staves[staff](xml, staff);
    staff += 1;
    return out;
  });
  engine.FS.writeFile(FILE, head + rest);
  if (format === 'mei') {
    // The importer keeps each element's xml:id by its address, for the exporter: the score read again has other elements,
    // at addresses of these. Reading any MEI file forgets them.
    engine.FS.writeFile(NO_MEI, '<mei/>');
    engine.ccall('leve_free', null, ['number'], [engine.ccall('leve_wanted_files', 'number', ['string'], [NO_MEI])]);
  }
  if (engine.ccall('leve_open', 'number', ['string'], [FILE]) !== 1) throw new Error('the score with its instruments did not open');
  return true;
}
