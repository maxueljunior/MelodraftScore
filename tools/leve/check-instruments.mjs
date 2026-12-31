// Item L45: every instrument of MuseScore's list, exported to MusicXML and opened again, compared with what it was.
//   node tools/leve/check-instruments.mjs [--engine <engine dir>] [--language pt] [--read en] [--only id,id]
//     [--json <file>] [--show N] [--format musicxml|mid|mei|mnx] [--engine-alone]
// Each instrument is alone in a score of its own, made as File > New makes it; a percussion one has every note of its
// drumset, each once, so the file says how each is drawn. The score is exported, that file is opened, and both are
// read back from their .mscx: the instrument's id, its channels (name, bank, program), its drumset (each pitch's name,
// notehead, line, voice, stem, and the rest of what the Percussion panel shows), the notes (pitch and head), and what
// the audio engine is sent (leve_play_dump): the sound to play it with (MuseScore's PlaybackSetupData) and the notes.
// --language: the app's language when the score is made and exported (pt, es, de, fr, ja, zh; English without it);
// --read: the one it is opened in, when another. --format: other formats than MusicXML (item L45b), for
// which a pitched instrument has a note too, in the middle of its range (a MIDI without notes has no parts), and which
// the page reads with leve/src/knownInstruments.ts after the engine; --engine-alone: without it.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { knowInstruments, wholeParts } from '../../leve/src/knownInstruments.ts';
import { engineDir, startEngine } from './engine.mjs';

export { engineDir };

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

/** An engine in one of the app's languages, given the instruments' names as the page gives them. */
export async function engineIn(language = 'en', dir = engineDir) {
  const leve = await startEngine({ engineDir: dir, quiet: true });
  let texts = null;
  if (language !== 'en') {
    const source = readFileSync(join(root, `leve/src/locales/instruments.${language}.data.ts`), 'utf8');
    texts = JSON.parse(source.slice(source.indexOf('export default ') + 15, source.lastIndexOf(';')));
    leve.engine.FS.writeFile('/work/instruments.txt', texts);
    leve.call('leve_instruments_translate', 'number', ['string'], ['/work/instruments.txt']);
  }
  const text = (pointer) => {
    if (!pointer) return null;
    const value = leve.engine.UTF8ToString(pointer);
    leve.call('leve_free', null, ['number'], [pointer]);
    return value;
  };
  leve.engine.FS.mkdirTree('/work/save');
  const exported = (format) => {
    const file = `/work/save/score.${format}`;
    if (leve.call('leve_export', 'number', ['string', 'string', 'number', 'number'], [file, format, 0, 0]) !== 1) throw new Error(`could not export ${format}`);
    return leve.engine.FS.readFile(file);
  };
  return {
    ...leve,
    text,
    exported,
    json: (name) => JSON.parse(text(leve.call(name, 'number'))),
    newScore: (instruments, measures = 1) =>
      leve.call('leve_new_score', 'number', ['string'], [
        JSON.stringify({
          title: 'Instruments', subtitle: '', composer: '', lyricist: '', copyright: '',
          instruments: instruments.map((instrument) => ({ instrument, soloist: false })), order: '', customized: false,
          key: 0, atonal: false, timesig: [4, 4], timesigType: 0, measures, pickup: null, tempo: null,
        }),
      ]) === 1,
    mscx: () => Buffer.from(exported('mscx')).toString('utf8'),
    openContent(name, content) {
      leve.engine.FS.writeFile(`/work/${name}`, content);
      return leve.call('leve_open', 'number', ['string'], [`/work/${name}`]) === 1;
    },
    /** As the page opens a file of another format (item L45b): the engine, then the instruments known again */
    openAsPage(name, content) {
      const suffix = name.split('.').pop();
      const bytes = wholeParts(suffix, typeof content === 'string' ? new TextEncoder().encode(content) : content);
      if (!this.openContent(name, bytes)) return false;
      this.knownAgain = knowInstruments(leve.engine, suffix, bytes, texts);
      return true;
    },
  };
}

const tag = (xml, name) => xml.match(new RegExp(`<${name}>([^<]*)</${name}>`))?.[1] ?? null;
const all = (xml, name) => [...xml.matchAll(new RegExp(`<${name}\\b[^>]*>[\\s\\S]*?</${name}>`, 'g'))].map((m) => m[0]);

const DRUM_FIELDS = ['name', 'head', 'heads', 'line', 'voice', 'stem', 'shortcut', 'row', 'column', 'variants'];

/** The instrument each <Part> of a .mscx starts with. */
export function instrumentsOf(mscx) {
  return all(mscx, 'Part').map((part) => {
    const xml = part.slice(part.indexOf('<Instrument '), part.lastIndexOf('</Instrument>'));
    const inside = (drum, name) => (drum.match(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`))?.[1] ?? '').replace(/\s+/g, '');
    return {
      id: xml.match(/^<Instrument id="([^"]*)"/)?.[1] ?? '',
      musicXmlId: tag(xml, 'instrumentId'),
      channels: all(xml, 'Channel').map((channel) => {
        const controller = (n) => Number(channel.match(new RegExp(`<controller ctrl="${n}" value="(\\d+)"/>`))?.[1] ?? 0);
        return {
          name: channel.match(/^<Channel name="([^"]*)"/)?.[1] ?? '',
          bank: controller(0) * 128 + controller(32),
          program: Number(channel.match(/<program value="(\d+)"/)?.[1] ?? 0),
        };
      }),
      drums: Object.fromEntries(
        all(xml, 'Drum').map((drum) => [
          drum.match(/pitch="(\d+)"/)[1],
          {
            name: tag(drum, 'name'), head: tag(drum, 'head'), heads: inside(drum, 'noteheads'), line: tag(drum, 'line'), voice: tag(drum, 'voice'),
            stem: tag(drum, 'stem'), shortcut: tag(drum, 'shortcut'), row: tag(drum, 'panelRow'), column: tag(drum, 'panelColumn'), variants: inside(drum, 'variants'),
          },
        ]),
      ),
      singleNoteDynamics: tag(xml, 'singleNoteDynamics') ?? '1',
      columns: tag(xml, 'percussionPanelColumns'),
      staves: all(part, 'StaffType').map((type) => `${type.match(/group="([^"]*)"/)?.[1]} ${tag(type, 'name')}`),
    };
  });
}
export const notesOf = (mscx) => all(mscx, 'Note').map((note) => [Number(tag(note, 'pitch')), tag(note, 'head') ?? 'normal']);

/** The spelling of each pitch class (pitch2tpc in C major): the audio engine is sent the note as spelled. */
const TPC = [14, 21, 16, 11, 18, 13, 20, 15, 22, 17, 12, 19];

/** A percussion score with a quarter for each note of the drumset, in place of its rests. */
export function withDrums(mscx, instrument) {
  const pitches = Object.keys(instrument.drums);
  let next = 0;
  return mscx.replace(/<Rest>[\s\S]*?<\/Rest>/g, () => {
    const here = pitches.slice(next, next + 4);
    next += 4;
    const quarter = (pitch) => {
      const { head, stem } = instrument.drums[pitch];
      // As note input writes a drum: with the drumset's stem and notehead
      const stemXml = stem === '1' || stem === '2' ? `<StemDirection>${stem === '1' ? 'up' : 'down'}</StemDirection>` : '';
      return `<Chord><durationType>quarter</durationType>${stemXml}<Note><pitch>${pitch}</pitch><tpc>${TPC[pitch % 12]}</tpc>${head && head !== 'normal' ? `<head>${head}</head>` : ''}</Note></Chord>`;
    };
    return here.map(quarter).join('') + '<Rest><durationType>quarter</durationType></Rest>'.repeat(4 - here.length);
  });
}

/** What differs between two instruments, by field. */
export function differences(a, b) {
  const out = {};
  const put = (field, x, y) => {
    if (JSON.stringify(x) !== JSON.stringify(y)) out[field] = [x, y];
  };
  put('id', a.id, b.id);
  // (the few templates without a sound id get one from their program when their score is opened again, from any file)
  if (a.musicXmlId) put('sound id', a.musicXmlId, b.musicXmlId);
  for (const field of ['name', 'bank', 'program']) put(`channels' ${field}`, a.channels.map((c) => c[field]), b.channels.map((c) => c[field]));
  for (const field of ['singleNoteDynamics', 'staves', 'columns', 'notes', 'sound', 'played']) put(field, a[field], b[field]);
  put('drums', Object.keys(a.drums), Object.keys(b.drums));
  for (const field of DRUM_FIELDS) {
    const wrong = Object.keys(a.drums).filter((pitch) => b.drums[pitch] && a.drums[pitch][field] !== b.drums[pitch][field]);
    if (wrong.length) out[`drums' ${field}`] = wrong.map((pitch) => [pitch, a.drums[pitch][field], b.drums[pitch][field]]);
  }
  return out;
}

/** The open score's first instrument, its notes and what the audio engine plays it with (without "primary" or
 *  "secondary", which MuseScore gives a score's flutes and violins by turns when it is opened again, and MS Basic has
 *  not: soundmapping.h, findPrograms). */
export function stateOf(engine) {
  const mscx = engine.mscx();
  const track = engine.json('leve_play_dump').tracks.find(({ instrument }) => instrument !== 'metronome');
  return { ...instrumentsOf(mscx)[0], notes: notesOf(mscx), sound: track.setup.replace(/primary|secondary/g, ''), played: [track.notes, track.other, track.dynamics] };
}

/** The score open, of one measure, with a whole note in each staff of a pitched instrument: in the middle of its
 *  range, or on the first string of a tablature. */
function withNote(engine) {
  const mscx = engine.mscx();
  const music = mscx.lastIndexOf('</Part>');
  const pitches = all(mscx, 'Part').flatMap((part) => {
    const strings = [...part.matchAll(/<string[^>]*>(\d+)</g)].map((match) => Number(match[1]));
    const middle = Math.round((Number(tag(part, 'minPitchP') ?? 48) + Number(tag(part, 'maxPitchP') ?? 72)) / 2);
    return (part.slice(0, part.indexOf('<Instrument ')).match(/<Staff>[\s\S]*?<\/Staff>/g) ?? []).map((staff) => (/group="tablature"/.test(staff) ? [strings.at(-1), true] : [middle, false]));
  });
  let at = 0;
  const withNotes = mscx.slice(music).replace(/<Rest>[\s\S]*?<\/Rest>/g, () => {
    const [pitch, tab] = pitches[at++];
    return `<Chord><durationType>whole</durationType><Note><pitch>${pitch}</pitch><tpc>${TPC[pitch % 12]}</tpc>${tab ? '<fret>0</fret><string>0</string>' : ''}</Note></Chord>`;
  });
  if (!engine.openContent('note.mscx', mscx.slice(0, music) + withNotes)) throw new Error('the score with its note did not open');
}

/** Leaves open a score of these instruments, percussion with every note of its drumset; `noted`: the others with a note. */
export function scoreOf(engine, ids, noted = false) {
  if (!engine.newScore(ids)) throw new Error(`no instrument ${ids}`);
  const drums = Math.max(...instrumentsOf(engine.mscx()).map((instrument) => Object.keys(instrument.drums).length));
  if (!drums) return void (noted && withNote(engine));
  engine.newScore(ids, Math.ceil(drums / 4));
  const mscx = engine.mscx();
  const instruments = instrumentsOf(mscx);
  const music = mscx.lastIndexOf('</Part>');
  let part = 0; // each part of percussion has one staff
  const withNotes = mscx.slice(music).replace(/<Staff id="\d+">[\s\S]*?<\/Staff>/g, (staff) => withDrums(staff, instruments[part++]));
  if (!engine.openContent('drums.mscx', mscx.slice(0, music) + withNotes)) throw new Error(`${ids}: the score with its drums did not open`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const option = (name, fallback) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : fallback);
  const dir = resolve(option('--engine', engineDir));
  const language = option('--language', 'en');
  const readIn = option('--read', language);
  const format = option('--format', 'musicxml');
  const alone = process.argv.includes('--engine-alone');
  const show = Number(option('--show', '10'));
  const writer = await engineIn(language, dir);
  const reader = readIn === language ? writer : await engineIn(readIn, dir);
  const ids = option('--only') ? option('--only').split(',') : writer.json('leve_instruments').templates.map((templ) => templ.id);
  const results = {};
  for (const id of ids) {
    scoreOf(writer, [id], format !== 'musicxml');
    const before = stateOf(writer);
    const drums = Object.keys(before.drums).length;
    try {
      const file = format === 'musicxml' ? writer.musicXml() : writer.exported(format);
      results[id] = { drums, differences: (alone ? reader.openContent(`again.${format}`, file) : reader.openAsPage(`again.${format}`, file)) ? differences(before, stateOf(reader)) : { 'did not open': true } };
    } catch (error) { // (another format may not take it, or open without a part)
      results[id] = { drums, differences: { 'not written, or no part': error.message } };
    }
  }
  if (option('--json')) writeFileSync(option('--json'), JSON.stringify(results, null, 1));
  for (const [kind, list] of [['without a drumset', ids.filter((id) => !results[id].drums)], ['with a drumset', ids.filter((id) => results[id].drums)]]) {
    const fields = {};
    for (const id of list) for (const field of Object.keys(results[id].differences)) (fields[field] ??= []).push(id);
    const same = list.filter((id) => !Object.keys(results[id].differences).length).length;
    console.log(`${list.length} instruments ${kind}: ${same} the same; different: ${Object.entries(fields).map(([field, of]) => `${field} ${of.length}`).join(', ') || 'none'}`);
    for (const field of ['id', 'sound', "channels' bank", "channels' program"]) {
      for (const id of (fields[field] ?? []).slice(0, show)) console.log(`  ${field}: ${id}: ${JSON.stringify(results[id].differences[field]).slice(0, 300)}`);
    }
  }
  process.exit(0);
}
