// Item L5d of docs/LEVE.md: proves that playing with the sound font cut by instrument sounds the same, sample by
// sample, as playing with the whole font.
//   node tools/leve/check-sound.mjs [--seconds N] [score ...]
//
// Each run plays the scores one after the other, each to its end (or for --seconds), in one Node process, with
// the two engines the page uses: the light engine (tools/leve/engine) and the audio engine (MuseAudio.js,
// MuseScore's own), linked by MuseScore's RPC messages as in the page, the audio made by calling the audio engine
// as the AudioWorklet does, without a clock. The first run gives the audio engine the whole font. The second gives
// it what the page would: a buffer of the font's size with only the header and the groups the first score needs
// (leve/src/soundParts.ts), and before each later score the groups it adds, put into the same file by the page's
// worklet script (leve/audio/sound-parts-worklet.js). The two outputs must be equal, sample by sample.
// Item L5h: the audio engine decodes the samples of a track's notes when the notes arrive, before playing. A sample
// it decodes only as its note starts (a warning in its log) would be late in the page: there must be none.
// Without scores: triumph, a flute and a cello the mixer gave other sounds (a preset of the font chosen for a track
// plays alone), a band (flute, cello with pizzicato, and drum kit, made from two playback fixtures),
// MuseScore's demo "Dynamic Strings" (strings with articulations that have sounds of their own, and more MIDI
// channels per track than the 10th, which FluidSynth plays as drums), and a piano in quarter tones, soft and loud
// (FluidSynth picks a note's samples by the key nearest to its tuned pitch, and by its velocity). Item L5c: a score
// of rests with the metronome and the count-in on (the clicks are the metronome track's events, and the count-in
// comes as events of their own just before playing), and a score with chord symbols played twice round its loop.
// A score can be given as file#option,option: metronome, countin, norepeats, nochords (the playback settings) and
// loop (the loop on, from the start to the end, as the Loop button sets it, played twice round).
// Item L5k: a track's sound changed in the mixer, as option sound=<instrument>/<bank>/<program> (before playing,
// once the audio engine runs) or soundat=<seconds>/<instrument>/<bank>/<program> (while playing). The page first
// puts the new sound's part of the font into the audio engine, then changes the sound; the audio engine makes the
// track a new synthesizer and gives it the track's events again, so their samples are decoded before they play.
// Item L5m: an effect slot changed in the mixer, as option fx=<channel>/<order>/<what> (before playing) or
// fxat=<seconds>/<channel>/<order>/<what> (while playing): the channel is an instrument, "master" or "aux0"; what is
// "reverb" (Muse Reverb, the one effect on the web), "none" ("No effect"), "on" or "off" (its switch). After the
// comparison above, a run of its own with the whole font: Muse Reverb on a track or on the master changes the sound;
// switched off, or taken away again, the sound is the same as without it, sample by sample; put on while playing,
// the sound is the same until then.
// Item L6c: File > Export of audio, as option export=<format>/<sample rate>/<sample format>/<bit rate>[/<block>]
// (format wav, mp3, ogg, flac or aac; sample format 1 16-bit, 2 24-bit, 3 32-bit float, 0 for the lossy ones; block
// the frames rendered at a time, the app's 4096 when left out), "exportonly" (the score does not play first), and a
// mixer change as option set=<instrument>/<field>/<value> (the page's leve_mixer_set). The audio engine renders the
// score offline and writes the file (EnginePlayback::saveSoundTrack, SoundTrackWriter), which comes on its port as
// in the page. Run without scores: exported in the playback's blocks, without Muse Reverb, the WAV is the sound that
// played, sample by sample, with the score's mixer changed; with the app's blocks and reverb, the same length, level
// and envelope; each format reads back in ffprobe and ffmpeg with its rate and length, the FLAC with the WAV's
// samples. --block and --rate set the playback's block and sample rate (128 and 44100, as the page).
// Item L5e: option cursor writes where the playback cursor is after each block, for tools/leve/check-cursor.mjs.
// Item L55: options chords=<choice> and chordsat=<seconds>/<choice> (the sound of the first part's chord symbols: "auto",
// "staff" or <bank>/<program>), replaceat=<seconds>/<part>/<instrument> (the Layout panel's "Replace instrument") and
// undoat=<seconds>, with what an edit makes wait brought as the page does ("sounds-ready"). Run without scores: a new
// instrument sounds from where the playback is, and the chord symbols with the sound chosen.
// Item L7b: option exportpart=<name> exports that part of the score (made or not yet, by its name in File > Export)
// instead of the score: its own mute and solo play. Run without scores: the Flute part of a score without parts is
// the score's export with the other instrument muted in the mixer, sample by sample.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import vm from 'node:vm';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { appSourceDir, cacheDir, startEngine } from './engine.mjs';
import { AUDIO_FILES, SOUND_FONT, soundDir } from './manifest.mjs';
import { soundFontParts } from './sound-parts.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const FONT = SOUND_FONT;
const PARTS = join(soundDir, 'MS Basic');
const MUSE_AUDIO = join(cacheDir, 'ms-audio/build.artifacts/MuseAudio.js');
const WORK = join(cacheDir, 'sound-check');
/** SoundTrackType, as the engine's leve_play_export takes it. */
const EXPORT_TYPES = { mp3: 0, ogg: 1, flac: 2, wav: 3, aac: 4 };

const args = process.argv.slice(2);
const option = (name, fallback) => {
  const at = args.indexOf(name);
  if (at < 0) return fallback;
  const [, value] = args.splice(at, 2);
  return value;
};
const seconds = Number(option('--seconds', 'Infinity'));
/** The audio engine's block: the AudioWorklet's 128 frames, or the export's 4096 (AudioExportConfiguration). */
const BLOCK = Number(option('--block', '128'));
const SAMPLE_RATE = Number(option('--rate', '44100'));
const mode = option('--render', null);
/** Item L3i: the low-pass filter as the engine starts (EngineInit), "on" as the desktop's default, or "off". */
const LOWPASS_INIT = option('--lowpass', 'on') !== 'off';
/** Another build of the light engine (a copy of .cache/leve/engine/split), to compare with what it played. */
const ENGINE_DIR = option('--engine', null);
const { groupsFor, place } = await import(pathToFileURL(join(appSourceDir, 'soundParts.ts')).href);

/** A score's name for the report, with its options ("chords.mscz#loop"). */
const labelOf = (score) => {
  const [file, options] = score.split('#');
  return basename(file) + (options ? `#${options}` : '');
};

/** Flute and cello (playback/mixer.musicxml) with a drum kit (playback/drums.musicxml), in one score. */
function band() {
  const fixtures = join(root, 'tests/fixtures/playback');
  const mixer = readFileSync(join(fixtures, 'mixer.musicxml'), 'utf8');
  const drums = readFileSync(join(fixtures, 'drums.musicxml'), 'utf8').replaceAll('"P1', '"P9');
  const between = (text, from, to) => text.slice(text.indexOf(from), text.lastIndexOf(to) + to.length);
  const drumPart = between(drums, '<score-part id="P9"', '</score-part>');
  const drumMusic = between(drums, '<part id="P9"', '</part>');
  // The cello plays pizzicato in bars 2 and 3: a sound of its own, on a channel of its own.
  const cello = mixer.indexOf('<part id="P2">');
  const technique = (bar, words, pizzicato) => [
    `<measure number="${bar}">`,
    `<measure number="${bar}"><direction placement="above"><direction-type><words>${words}</words></direction-type><sound pizzicato="${pizzicato}"/></direction>`,
  ];
  const withPizz = mixer.slice(0, cello) + mixer.slice(cello).replace(...technique(2, 'pizz.', 'yes')).replace(...technique(4, 'arco', 'no'));
  const score = withPizz.replace('</part-list>', `${drumPart}</part-list>`).replace('</score-partwise>', `${drumMusic}\n</score-partwise>`);
  const file = join(WORK, 'band.musicxml');
  writeFileSync(file, score);
  return file;
}

/** A piano playing quarter tones, each one twice (the second finds the key tuned by the first), from pp to ff. */
function quarterTones() {
  const steps = [['C', 0], ['C', 1], ['D', 0], ['D', 1], ['E', 0], ['F', 0], ['F', 1], ['G', 0]];
  const note = ([step, alter], octave) =>
    `<note><pitch><step>${step}</step><alter>${alter + 0.5}</alter><octave>${octave}</octave></pitch><duration>1</duration><voice>1</voice><type>eighth</type><accidental>${alter ? 'three-quarters-sharp' : 'quarter-sharp'}</accidental></note>`;
  const first =
    '<attributes><divisions>2</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes><direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>120</per-minute></metronome></direction-type><sound tempo="120"/></direction>';
  const measures = [2, 4, 5].flatMap((octave) => [steps.slice(0, 4), steps.slice(4)].map((half) => half.map((step) => note(step, octave).repeat(2)).join('')));
  const music = measures.map(
    (notes, n) =>
      `<measure number="${n + 1}">${n ? '' : first}<direction placement="below"><direction-type><dynamics><${['pp', 'ff', 'mf', 'p'][n % 4]}/></dynamics></direction-type></direction>${notes}</measure>`,
  );
  const score = `<?xml version="1.0" encoding="UTF-8"?>\n<score-partwise version="4.0">\n<work><work-title>Quarter tones</work-title></work>\n<part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="P1-I1"><instrument-name>Piano</instrument-name><instrument-sound>keyboard.piano</instrument-sound></score-instrument></score-part></part-list>\n<part id="P1">\n${music.join('\n')}\n</part>\n</score-partwise>\n`;
  const file = join(WORK, 'quarter-tones.musicxml');
  writeFileSync(file, score);
  return file;
}

/** The desktop's flute and cello (audio-midi/real-hide-off.mscz) with sounds chosen in the mixer: the flute plays a
 *  trumpet and the cello a choir (presets of the font, saved as "MS Basic\<bank>\<program>", as the desktop does). */
function presets() {
  const files = unzipSync(readFileSync(join(root, 'tests/fixtures/audio-midi/real-hide-off.mscz')));
  const settings = JSON.parse(strFromU8(files['audiosettings.json']));
  const choose = (instrumentId, program, name) => {
    const track = settings.tracks.find((t) => t.instrumentId === instrumentId);
    const meta = track.in.resourceMeta;
    track.in.resourceMeta = { ...meta, id: `MS Basic\\0\\${program}`, attributes: { ...meta.attributes, presetBank: '0', presetName: name, presetProgram: String(program) } };
  };
  choose('flute', 56, 'Trumpet');
  choose('violoncello', 52, 'Choir Aahs');
  files['audiosettings.json'] = strToU8(JSON.stringify(settings, null, 4));
  const file = join(WORK, 'presets.mscz');
  writeFileSync(file, zipSync(files));
  return file;
}

/** One run: plays each score to its end (or for `seconds`) and writes what came out (stereo, interleaved, 32-bit float). */
async function render(kind, scores) {
  const index = soundFontParts(FONT, PARTS);
  const leve = await startEngine({ quiet: true, ...(ENGINE_DIR ? { engineDir: resolve(ENGINE_DIR) } : {}) });
  const { engine, call } = leve;
  const text = (pointer) => {
    const value = engine.UTF8ToString(pointer);
    call('leve_free', null, ['number'], [pointer]);
    return value;
  };
  const state = () => JSON.parse(text(call('leve_play_state', 'number')));
  const sounds = () => JSON.parse(text(call('leve_play_sounds', 'number')));

  // The messages between the two engines wait in one queue and go in order, as through the page's MessagePort.
  const queue = [];
  const deliver = () => {
    while (queue.length) queue.shift()();
  };

  // An exported file comes on the audio engine's RPC port (Module.mainPort), before the answer to SaveSoundTrack.
  const exportedFiles = new Map();
  const exportsDone = [];
  // The audio engine's log: a sample decoded by a note as it plays (item L5h) is a warning there.
  const log = [];
  engine.main_worker_rpcSend = (data) => {
    const copy = new Uint8Array(data);
    queue.push(() => audio.main_worker_rpcListen(copy));
  };
  engine.onPlayChange = () => {};
  engine.onExportProgress = () => {};
  engine.onExportDone = (id, ok, message) => exportsDone.push({ id, ok, message });
  if (call('leve_play_init', 'number') !== 1) throw new Error('the light engine did not link');
  vm.runInThisContext(`${readFileSync(MUSE_AUDIO, 'utf8')}\nglobalThis.MuseAudio_entry = MuseAudio_entry;`);

  const fileOf = (score) => score.split('#')[0];
  const optionsOf = (score) => (score.split('#')[1] ?? '').split(',').filter(Boolean);
  const command = (name, value = 0) => call('leve_play_command', null, ['string', 'number'], [name, value]);
  leve.open(fileOf(scores[0]));
  let have = new Set();
  /** The pieces of the font the open score needs that the audio engine does not have yet, as the page sends them. */
  const newPieces = (change) =>
    groupsFor(index, sounds().map((track) => (change && track.id === change.channel ? { ...track, sound: change.sound } : track)))
      .filter((group) => !have.has(group))
      .map((group) => {
        have.add(group);
        const [file, , ranges] = index.groups[group];
        return { ranges, bytes: new Uint8Array(readFileSync(join(PARTS, file))).buffer };
      });

  // The audio engine, as audio_worklet_processor.js starts it (the RPC port, then the module), with the sound font:
  // whole, or as the page builds it for the open score; and the page's worklet script around it. Made again after the
  // page lets it go (item L5v: releaseat).
  let audio;
  let request;
  let processor;
  let pointer;
  let worklet;
  const startAudio = async () => {
    const fromAudio = [];
    globalThis.mainPort = { postMessage: (message) => fromAudio.push(message) };
    const made = {
      print: (line) => log.push(line),
      printErr: (line) => log.push(line),
      midiOut: [],
      parityMidiOut: () => {},
      main_worker_rpcListen: () => {},
    };
    made.mainPort = {
      postMessage: (message) => {
        if (message?.type === 'PARITY_EXPORTED_AUDIO') queue.push(() => exportedFiles.set(message.path, message.ok ? new Uint8Array(message.buffer) : null));
      },
    };
    made.main_worker_rpcSend = (data) => {
      const copy = new Uint8Array(data);
      queue.push(() => {
        engine.main_worker_rpcListen(copy);
        call('leve_play_pump', null);
      });
    };
    await new Promise((resolve) => {
      made.onRuntimeInitialized = () => {
        made._Init(42);
        resolve();
      };
      globalThis.MuseAudio_entry(made);
    });
    audio = made;
    have = new Set();
    const font = kind === 'whole' ? new Uint8Array(readFileSync(FONT)) : new Uint8Array(index.size);
    if (kind === 'parts') for (const { ranges, bytes } of newPieces()) place(font, ranges, new Uint8Array(bytes));
    audio.ccall('addSoundFont', null, ['string'], [`https://notavia.invalid/sound/${index.file}`]);
    request = fromAudio.find((message) => message.type === 'LOAD_SOUND_FONT');
    if (!request) throw new Error('the audio engine did not ask for the sound font');
    audio.FS.writeFile(request.path, font, { canOwn: true });
    audio._soundFontFileReady(request.requestId, 1);
    worklet = { MuseAudio: audio, MuseDriverProcessor: class {}, replies: [] };
    vm.runInNewContext(
      `MuseDriverProcessor.prototype.onMessageFromMain = () => {};\nMuseDriverProcessor.prototype.init = () => {};\n${readFileSync(AUDIO_FILES['audio/sound-parts-worklet.js'], 'utf8')}`,
      worklet,
    );
    processor = new worklet.MuseDriverProcessor();
    processor.port = { postMessage: (message) => worklet.replies.push(message) };
    processor.debugLog = (message) => console.error(message);
    // What the worklet script adds once the audio engine is made (item L6i: the exported file taken out of its file
    // system), so the files exported here come the way they come in the page.
    processor.IS_USED_WORKER = false;
    const fsOpen = audio.FS.open;
    processor.init({});
    if (audio.FS.open === fsOpen) throw new Error('the worklet script did not take the exported files');
    pointer = audio._malloc(BLOCK * 2 * 4);
  };
  await startAudio();

  const renderBlock = () => {
    audio._process(pointer, BLOCK);
    deliver();
    return new Float32Array(audio.HEAPU8.buffer, pointer, BLOCK * 2).slice();
  };
  const waitFor = (test) => {
    for (let i = 0; i < 10000 && !test(); i += 1) {
      deliver();
      if (!test()) renderBlock();
    }
    if (!test()) throw new Error('the playback did not get there');
  };

  // Item L3i: the filter off before the engine starts goes with EngineInit, as the page sends it at load.
  if (!LOWPASS_INIT) command('soundfont-lowpass', 0);
  call('leve_play_start', null, ['number', 'number'], [SAMPLE_RATE, BLOCK]);
  waitFor(() => state().started);

  /** A track's new sound from the mixer, as the page sends it (mixer.ts: changeSound, audio.ts: ensureSounds). */
  let partsRequest = 1000;
  const changeSound = (option) => {
    const [instrument, bank, program] = option.split('/');
    const channel = JSON.parse(text(call('leve_mixer', 'number'))).channels.find((c) => c.id.endsWith(`:${instrument}`))?.id;
    if (!channel) throw new Error(`no track ${instrument}`);
    const preset = index.presets.find(([b, p]) => b === Number(bank) && p === Number(program));
    if (!preset) throw new Error(`the font has no preset ${bank}/${program}`);
    const font = index.file.replace(/\.[^.]*$/, '');
    if (kind === 'parts') {
      const before = have.size;
      const requestId = ++partsRequest;
      processor.onMessageFromMain({ data: { type: 'LEVE_SOUND_FONT_PARTS', requestId, path: request.path, parts: newPieces({ channel, sound: `${font}\\${bank}\\${program}` }) } });
      if (!worklet.replies.some((reply) => reply.requestId === requestId && reply.ok)) throw new Error('the worklet script did not take the pieces');
      if (have.size === before) throw new Error(`the sound ${bank}/${program} needed no new part of the font: the case proves nothing`);
    }
    if (call('leve_mixer_sound', 'number', ['string', 'string', 'number', 'number', 'string'], [channel, font, Number(bank), Number(program), preset[3]]) !== 1) {
      throw new Error(`the engine did not change the sound of ${channel}`);
    }
    deliver();
  };

  /** Item L55: the sound of the first part's chord symbols, as the page sends it (chordSound.ts: changeChordSound). */
  const changeChords = (choice) => {
    const { id, chords } = JSON.parse(text(call('leve_mixer', 'number'))).channels.find((c) => c.kind === 'chords');
    const font = index.file.replace(/\.[^.]*$/, '');
    const [bank, program] = choice.includes('/') ? choice.split('/').map(Number) : [-1, -1];
    const sound = choice === 'staff' ? chords.staff.id : bank < 0 ? font : `${font}\\${bank}\\${program}`;
    if (kind === 'parts') bringPieces({ channel: id, sound });
    const name = index.presets.find(([b, p]) => b === bank && p === program)?.[3] ?? '';
    if (call('leve_mixer_sound', 'number', ['string', 'string', 'number', 'number', 'string'], [id, choice === 'staff' ? '' : font, bank, program, name]) !== 1) {
      throw new Error(`the engine did not change the sound of the chord symbols to ${choice}`);
    }
    deliver();
  };
  const bringPieces = (change) => {
    const requestId = ++partsRequest;
    processor.onMessageFromMain({ data: { type: 'LEVE_SOUND_FONT_PARTS', requestId, path: request.path, parts: newPieces(change) } });
    if (!worklet.replies.some((reply) => reply.requestId === requestId && reply.ok)) throw new Error('the worklet script did not take the pieces');
  };
  /** What an edit made wait for its sounds, brought as the page does (main.ts: bringSounds). */
  const bringWaiting = () => {
    const { waiting } = state();
    if (waiting === undefined) throw new Error('nothing waits for its sounds after the edit');
    if (kind === 'parts') bringPieces();
    command('sounds-ready', waiting);
    deliver();
    if (state().waiting !== undefined) throw new Error('it still waits for its sounds');
  };
  const replaceInstrument = (option) => {
    const [part, template] = option.split('/');
    if (call('leve_instrument_replace', 'number', ['number', 'string'], [Number(part), template]) !== 1) throw new Error(`the instrument was not replaced: ${option}`);
    bringWaiting();
  };
  const undo = () => {
    call('leve_free', null, ['number'], [call('leve_action', 'number', ['string', 'string', 'string', 'string'], ['action://notation/undo', '', '', '-'])]);
    bringWaiting();
  };

  /** An effect slot changed in the mixer, as the page sends it (mixer.ts: changeFx), with the slots the channel has. */
  const changeFx = (option) => {
    const [who, order, what] = option.split('/');
    const channels = JSON.parse(text(call('leve_mixer', 'number'))).channels;
    const id = who === 'master' ? 'master' : who.startsWith('aux') ? `aux:${who.slice(3)}` : channels.find((c) => c.id.endsWith(`:${who}`))?.id;
    const channel = channels.find((c) => c.id === id);
    if (!channel) throw new Error(`no channel ${who}`);
    const slots = [...new Set([...channel.fx.map(([o]) => o), Number(order)])].join(',');
    const effect = what === 'reverb' ? 'Muse Reverb' : '';
    const active = what === 'on' ? 1 : what === 'off' ? 0 : -1;
    if (call('leve_mixer_fx', 'number', ['string', 'string', 'number', 'string', 'number'], [id, slots, Number(order), effect, active]) !== 1) {
      throw new Error(`the engine did not change the effect ${option}`);
    }
    deliver();
  };

  /** A change made in the mixer panel, as the page sends it (mixer.ts: leve_mixer_set). */
  const mixerSet = (option) => {
    const [who, field, value] = option.split('/');
    const channels = JSON.parse(text(call('leve_mixer', 'number'))).channels;
    const id = who === 'master' ? 'master' : who.startsWith('aux') ? `aux:${who.slice(3)}` : channels.find((c) => c.id.endsWith(`:${who}`))?.id;
    if (!id || call('leve_mixer_set', 'number', ['string', 'string', 'number'], [id, field, Number(value)]) !== 1) throw new Error(`the mixer did not take ${option}`);
    deliver();
  };

  const report = [];
  for (const [n, score] of scores.entries()) {
    if (n > 0) {
      leve.open(fileOf(score));
      if (kind === 'parts') {
        processor.onMessageFromMain({ data: { type: 'LEVE_SOUND_FONT_PARTS', requestId: n, path: request.path, parts: newPieces() } });
        if (!worklet.replies.some((reply) => reply.requestId === n && reply.ok)) throw new Error('the worklet script did not take the pieces');
      }
    }
    // The playback settings, as the page sets them (the desktop's defaults, then the score's options).
    const options = optionsOf(score);
    command('settings', (options.includes('metronome') ? 1 : 0) + (options.includes('countin') ? 2 : 0) + (options.includes('norepeats') ? 0 : 4) + (options.includes('nochords') ? 0 : 8));
    if (options.includes('loop')) command('loop');
    // Item L3i: each score starts with the run's filter, then the options' changes (EngineConfigChanged)
    command('soundfont-lowpass', LOWPASS_INIT ? 1 : 0);
    for (const option of options.filter((o) => o.startsWith('lowpass='))) command('soundfont-lowpass', option === 'lowpass=on' ? 1 : 0);
    deliver();
    for (const option of options.filter((o) => o.startsWith('sound='))) changeSound(option.slice(6));
    for (const option of options.filter((o) => o.startsWith('chords='))) changeChords(option.slice(7));
    for (const option of options.filter((o) => o.startsWith('fx='))) changeFx(option.slice(3));
    for (const option of options.filter((o) => o.startsWith('set='))) mixerSet(option.slice(4));
    // Item L5v: releaseat=<seconds> plays, changes the mixer meanwhile (soundat=, fxat=, setat=<seconds>/<who>/<field>/<value>),
    // pauses there, and lets the audio engine go as the page does (leve_play_release, its port closed); then the
    // released state's commands (thentempo=<multiplier>), a new audio engine linked (leve_play_init, leve_play_start),
    // and "play". startat=<seconds> is the reference: a fresh audio engine, with the same mixer set before playing
    // (tempo=<multiplier> once the sequence is made), started at that position. Both write what sounded from the first
    // sample that is not 0, for capture=<seconds> (4 by default; with the loop, past its end and round again).
    const releaseAt = options.find((o) => o.startsWith('releaseat='));
    const startAt = options.find((o) => o.startsWith('startat='));
    if (releaseAt || startAt) {
      const timed = (prefix) => options.filter((o) => o.startsWith(prefix)).map((o) => [Number(o.slice(prefix.length).split('/')[0]), o.slice(prefix.length).split('/').slice(1).join('/')]);
      let capture = Number(options.find((o) => o.startsWith('capture='))?.slice(8) ?? 4);
      let resumedAt = null;
      let pausedAt = null;
      if (releaseAt) {
        const pauseBlock = Math.round((Number(releaseAt.slice(10)) * SAMPLE_RATE) / BLOCK);
        command('play');
        deliver();
        for (let b = 0; b < pauseBlock; b += 1) {
          for (const [at, option] of timed('soundat=')) if (b === Math.round((at * SAMPLE_RATE) / BLOCK)) changeSound(option);
          for (const [at, option] of timed('fxat=')) if (b === Math.round((at * SAMPLE_RATE) / BLOCK)) changeFx(option);
          for (const [at, option] of timed('setat=')) if (b === Math.round((at * SAMPLE_RATE) / BLOCK)) mixerSet(option);
          renderBlock();
        }
        command('play');
        for (let i = 0; i < 20; i += 1) renderBlock();
        const paused = state();
        if (paused.status !== 'paused') throw new Error(`not paused before letting the audio engine go: ${paused.status}`);
        pausedAt = paused.secs;
        call('leve_play_release', null);
        // The page closes the old audio engine's port: what the engine sent it, and any answer, never arrive.
        queue.length = 0;
        const released = state();
        if (released.status !== 'paused' || released.secs !== paused.secs || released.started) {
          throw new Error(`let go, the state is not where it paused: ${JSON.stringify(released)}`);
        }
        for (const option of options.filter((o) => o.startsWith('thentempo='))) command('tempo', Number(option.slice(10)));
        await startAudio();
        if (call('leve_play_init', 'number') !== 1) throw new Error('the light engine did not link again');
        call('leve_play_start', null, ['number', 'number'], [SAMPLE_RATE, BLOCK]);
        waitFor(() => state().started);
        resumedAt = state().secs;
        if (options.includes('loop')) capture = state().total - 3 - resumedAt + 2;
        command('play');
      } else {
        // The score's sequence first (the tempo needs it), then the position.
        command('seek', 0);
        deliver();
        waitFor(() => state().loaded);
        for (const option of options.filter((o) => o.startsWith('tempo='))) command('tempo', Number(option.slice(6)));
        deliver();
        const to = Number(startAt.slice(8));
        command('seek', to);
        // (there before "play": the count-in starts from the position the engine knows)
        waitFor(() => Math.abs(state().secs - to) < 1e-6);
        command('play');
      }
      deliver();
      const blocks = Math.ceil((capture * SAMPLE_RATE) / BLOCK);
      const out = new Float32Array(blocks * BLOCK * 2);
      for (let b = 0; b < blocks; b += 1) out.set(renderBlock(), b * BLOCK * 2);
      const played = state();
      let first = 0;
      while (first < out.length && out[first] === 0) first += 1;
      writeFileSync(join(WORK, `${kind}-${n}.f32`), out.subarray(first - (first % 2)));
      const lateSamples = log.filter((line) => line.includes('loaded by a note')).length;
      log.length = 0;
      report.push({
        score: labelOf(score),
        seconds: Number((capture).toFixed(1)),
        silenceBefore: Number((first / 2 / SAMPLE_RATE).toFixed(3)),
        status: played.status,
        position: Number(played.secs.toFixed(2)),
        loop: !!played.loop,
        pausedAt,
        resumedAt,
        groups: have.size,
        heapMB: Math.round(audio.HEAPU8.length / 1e6),
        lateSamples,
        exports: [],
      });
      continue;
    }
    // With "exportonly", the score does not play: the export is the first thing the audio engine renders.
    const playing = !options.includes('exportonly');
    if (playing) command('play');
    deliver();
    const laterFx = options.filter((o) => o.startsWith('fxat=')).map((o) => [Number(o.slice(5).split('/')[0]), o.slice(5).split('/').slice(1).join('/')]);
    const later = options.filter((o) => o.startsWith('soundat=')).map((o) => [Number(o.slice(8).split('/')[0]), o.slice(8).split('/').slice(1).join('/')]);
    const laterEdits = [['chordsat=', changeChords], ['replaceat=', replaceInstrument], ['undoat=', undo]].flatMap(([prefix, run]) =>
      options.filter((o) => o.startsWith(prefix)).map((o) => [Number(o.slice(prefix.length).split('/')[0]), run, o.slice(prefix.length).split('/').slice(1).join('/')]),
    );
    const laterLowPass = options.filter((o) => o.startsWith('lowpassat=')).map((o) => [Number(o.slice(10).split('/')[0]), o.endsWith('/on') ? 1 : 0]);
    // The whole score, with the tail the playback adds, unless --seconds says less; with the loop, twice round it
    // (the loop ends where the score does, before the tail); with the count-in, its bar more.
    const total = state().total;
    const length = Math.min(seconds, (options.includes('loop') ? 2 * (total - 3) : total) + (options.includes('countin') ? 3 : 0) + 1);
    const blocks = playing ? Math.ceil((length * SAMPLE_RATE) / BLOCK) : 0;
    const out = new Float32Array(blocks * BLOCK * 2);
    // Item L5e: with "cursor", where the playback cursor is after each block, as the page reads it (leve_play_state):
    // [seconds the audio engine played, tick, page, x, y, w, h], the rectangle inside its page in 1/360 inch.
    const cursor = options.includes('cursor') ? [] : null;
    for (let b = 0; b < blocks; b += 1) {
      for (const [at, option] of later) if (b === Math.round((at * SAMPLE_RATE) / BLOCK)) changeSound(option);
      for (const [at, option] of laterFx) if (b === Math.round((at * SAMPLE_RATE) / BLOCK)) changeFx(option);
      for (const [at, run, option] of laterEdits) if (b === Math.round((at * SAMPLE_RATE) / BLOCK)) run(option);
      for (const [at, on] of laterLowPass) {
        if (b === Math.round((at * SAMPLE_RATE) / BLOCK)) {
          command('soundfont-lowpass', on);
          deliver();
        }
      }
      out.set(renderBlock(), b * BLOCK * 2);
      if (cursor) {
        const now = state();
        if (now.cursor) cursor.push([now.secs, now.tick, now.cursor.page, now.cursor.x, now.cursor.y, now.cursor.w, now.cursor.h]);
      }
    }
    if (cursor) writeFileSync(join(WORK, `${kind}-${n}.cursor.json`), JSON.stringify(cursor));
    const played = state();
    if (playing) {
      command('stop');
      for (let i = 0; i < 50; i += 1) renderBlock();
    }
    writeFileSync(join(WORK, `${kind}-${n}.f32`), out);
    const exports = [];
    for (const [k, option] of options.filter((o) => o.startsWith('export=')).entries()) {
      const [format, rate, sampleFormat, bitRate, block = 0] = option.slice(7).split('/');
      const path = `/export/${n}-${k}/score.${format}`;
      const started = performance.now();
      // A part instead of the score (File > Export, item L7b): made ready as the export makes it, then written.
      const part = options.find((o) => o.startsWith('exportpart='))?.slice(11);
      if (part) {
        const row = JSON.parse(text(call('leve_export_rows', 'number'))).find((r) => r.name === part);
        if (!row || call('leve_export_notation', 'number', ['number', 'number'], [row.notation, 1]) !== 1) throw new Error(`no part ${part}`);
      }
      const id = call('leve_play_export', 'number', ['string', 'number', 'number', 'number', 'number', 'number'], [path, EXPORT_TYPES[format], Number(rate), Number(sampleFormat), Number(bitRate), Number(block)]);
      if (part) call('leve_export_notation', 'number', ['number', 'number'], [-2, 0]);
      if (!id) throw new Error(`the export ${option} did not start`);
      waitFor(() => exportsDone.some((done) => done.id === id));
      const done = exportsDone.find((d) => d.id === id);
      const bytes = exportedFiles.get(path);
      if (!done.ok || !bytes) throw new Error(`the export ${option} failed: ${done.message}`);
      const file = join(WORK, `${kind}-${n}-${k}.${format}`);
      writeFileSync(file, bytes);
      exports.push({ option: option.slice(7), file, bytes: bytes.length, ms: Math.round(performance.now() - started) });
    }
    const lateSamples = log.filter((line) => line.includes('loaded by a note')).length;
    log.length = 0;
    report.push({ score: labelOf(score), seconds: Number((out.length / 2 / SAMPLE_RATE).toFixed(1)), status: played.status, position: Number(played.secs.toFixed(2)), groups: have.size, heapMB: Math.round(audio.HEAPU8.length / 1e6), lateSamples, exports });
  }
  const bytesIn = kind === 'whole' ? index.size : [...have].reduce((total, group) => total + index.groups[group][1], 0);
  console.log(JSON.stringify({ kind, fontBytes: bytesIn, scores: report }));
}

if (mode) {
  await render(mode, args);
  process.exit(0);
}

mkdirSync(WORK, { recursive: true });
const scores = args.length ? args.map((score) => resolve(score)) : [
  join(root, 'tests/fixtures/canvas/triumph.mscz'),
  // Before the band: its flute and cello would otherwise be there already.
  presets(),
  band(),
  join(cacheDir, 'ms/demos/Dynamic_Strings.mscx'),
  quarterTones(),
  `${join(root, 'tests/fixtures/playback/metronome.mscz')}#metronome,countin`,
  `${join(root, 'tests/fixtures/playback/chords.mscz')}#loop`,
  // Item L5k: the cello a banjo before it plays, then the flute a vibraphone while it plays.
  `${join(root, 'tests/fixtures/audio-midi/real-hide-off.mscz')}#sound=violoncello/0/105,soundat=1.5/flute/0/11`,
];
const runs = {};
for (const kind of ['whole', 'parts']) {
  const output = execFileSync(process.execPath, [fileURLToPath(import.meta.url), '--render', kind, '--seconds', String(seconds), ...scores], {
    encoding: 'utf8',
    maxBuffer: 1 << 26,
  });
  runs[kind] = JSON.parse(output.trim().split('\n').pop());
}
let same = true;
const results = scores.map((score, n) => {
  const read = (kind) => new Float32Array(readFileSync(join(WORK, `${kind}-${n}.f32`)).buffer.slice(0));
  const whole = read('whole');
  const parts = read('parts');
  let differ = 0;
  let peak = 0;
  for (let i = 0; i < whole.length; i += 1) {
    if (Object.is(whole[i], parts[i]) === false) differ += 1;
    peak = Math.max(peak, Math.abs(whole[i]));
  }
  if (differ || whole.length !== parts.length) same = false;
  return { score: labelOf(score), samples: whole.length, differ, peak: Number(peak.toFixed(3)) };
});
console.log(JSON.stringify({ seconds, fontMB: { whole: runs.whole.fontBytes / 1e6, parts: runs.parts.fontBytes / 1e6 }, runs, results }, null, 1));
if (!same) {
  console.error('the sound differs');
  process.exit(1);
}
const late = Object.values(runs).flatMap((run) => run.scores.filter((score) => score.lateSamples));
if (late.length) {
  console.error(`samples decoded as their note started: ${late.map((score) => `${score.score} ${score.lateSamples}`).join(', ')}`);
  process.exit(1);
}
// With the loop, the playback is still going after the score's length, back inside the loop.
for (const run of Object.values(runs)) {
  for (const [n, score] of scores.entries()) {
    if (!score.endsWith('#loop')) continue;
    const { status, position } = run.scores[n];
    if (status !== 'running' || position > 2 * 60) {
      console.error(`the loop did not go round: ${labelOf(score)} ${status} at ${position} s`);
      process.exit(1);
    }
  }
}
if (results.some((r) => r.peak < 0.005)) {
  console.error('a score played silence');
  process.exit(1);
}
console.log('same sound, sample by sample');

// Item L5m: the effects. Only in the run without scores given.
if (!args.length) {
  const desktop = join(root, 'tests/fixtures/audio-midi/real-hide-off.mscz');
  const FX_SECONDS = 4;
  const AT = 1.5;
  const cases = [
    ['without effects', ''],
    ['Muse Reverb on the flute', 'fx=flute/0/reverb'],
    ['Muse Reverb on the master', 'fx=master/0/reverb'],
    ['Muse Reverb on the flute, switched off', 'fx=flute/0/reverb,fx=flute/0/off'],
    ['Muse Reverb on the flute, then "No effect"', 'fx=flute/0/reverb,fx=flute/0/none'],
    ['the reverb of aux 1 taken away', 'fx=aux0/0/none'],
    [`Muse Reverb on the flute at ${AT} s, while playing`, `fxat=${AT}/flute/0/reverb`],
  ];
  execFileSync(process.execPath, [fileURLToPath(import.meta.url), '--render', 'whole', '--seconds', String(FX_SECONDS), ...cases.map(([, o]) => `${desktop}#${o}`)], {
    encoding: 'utf8',
    maxBuffer: 1 << 26,
  });
  const out = cases.map((_, n) => new Float32Array(readFileSync(join(WORK, `whole-${n}.f32`)).buffer.slice(0)));
  /** The first sample, from `from` seconds on, where the case differs from the one without effects (-1: none). */
  const firstDiff = (n, from = 0) => {
    for (let i = Math.round(from * SAMPLE_RATE) * 2; i < out[0].length; i += 1) if (!Object.is(out[0][i], out[n][i])) return i;
    return -1;
  };
  const expect = [false, true, true, false, false, true, true];
  const report = cases.map(([name], n) => ({ name, differs: firstDiff(n) >= 0, from: firstDiff(n) >= 0 ? Number((firstDiff(n) / 2 / SAMPLE_RATE).toFixed(3)) : null }));
  console.log(JSON.stringify(report, null, 1));
  const wrong = report.filter((r, n) => r.differs !== expect[n] || out[n].length !== out[0].length);
  const atWhile = report[report.length - 1];
  if (wrong.length || atWhile.from < AT) {
    console.error(`the effects: ${wrong.map((r) => r.name).join(', ') || `the reverb put on at ${AT} s changed the sound at ${atWhile.from} s`}`);
    process.exit(1);
  }
  console.log('the effects: Muse Reverb changes the sound; switched off or taken away, the same sound, sample by sample');
}

// Item L55: an instrument replaced while the score plays, and the sound of the chord symbols. Only in the run without scores
// given, with the font whole and in parts. A piano of 8 bars of 4 beats at 60, a chord (a note, and its chord symbol) held
// in each: a piano fades in the bar, an organ does not. Each case says what each bar should be; the new instrument was
// silent until the playback stopped.
if (!args.length) {
  const bars = 5;
  const score = (name, notes) => {
    const music = Array.from({ length: bars }, (_, n) =>
      `<measure number="${n + 1}">${n ? '' : '<attributes><divisions>1</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes><direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>60</per-minute></metronome></direction-type><sound tempo="60"/></direction>'}${notes ? '<note><pitch><step>C</step><octave>5</octave></pitch><duration>4</duration><type>whole</type></note>' : '<harmony><root><root-step>C</root-step></root><kind text="">major</kind></harmony><note><rest measure="yes"/><duration>4</duration></note>'}</measure>`,
    );
    const file = join(WORK, name);
    writeFileSync(file, `<?xml version="1.0" encoding="UTF-8"?>\n<score-partwise version="4.0">\n<part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="P1-I1"><instrument-name>Piano</instrument-name><instrument-sound>keyboard.piano</instrument-sound></score-instrument></score-part></part-list>\n<part id="P1">\n${music.join('\n')}\n</part>\n</score-partwise>\n`);
    return file;
  };
  const notes = score('held-notes.musicxml', true);
  const chords = score('held-chords.musicxml', false);
  // (changes a little before a bar, which then starts with the new sound)
  const cases = [
    ['the piano replaced by an organ in bar 2, undone in bar 4', `${notes}#replaceat=6/0/organ,undoat=14`, 'fades ? holds ? fades'],
    ['chord symbols by themselves, the piano replaced by an organ', `${chords}#replaceat=6/0/organ`, 'fades ? fades fades fades'],
    ['chord symbols an organ from the mixer, by themselves again in bar 4', `${chords}#chords=0/19,chordsat=14/auto`, 'holds holds holds ? fades'],
    ["chord symbols with the staff's sound, the piano replaced by an organ in bar 2, undone in bar 4", `${chords}#chords=staff,replaceat=6/0/organ,undoat=14`, 'fades ? holds ? fades'],
    ["chord symbols given the staff's sound in bar 4, an organ", `${chords}#replaceat=2/0/organ,chordsat=14/staff`, '? fades fades ? holds'],
  ];
  const level = (samples, from, to) => {
    let sum = 0;
    const [a, b] = [from, to].map((s) => Math.round(s * SAMPLE_RATE) * 2);
    for (let i = a; i < b; i += 1) sum += samples[i] * samples[i];
    return Math.sqrt(sum / (b - a));
  };
  const heard = [];
  let wrong = false;
  for (const kind of ['whole', 'parts']) {
    execFileSync(process.execPath, [fileURLToPath(import.meta.url), '--render', kind, '--seconds', String(4 * bars), ...cases.map(([, o]) => o)], { encoding: 'utf8', maxBuffer: 1 << 26 });
    for (const [n, [name, , want]] of cases.entries()) {
      const samples = new Float32Array(readFileSync(join(WORK, `${kind}-${n}.f32`)).buffer.slice(0));
      const got = Array.from({ length: bars }, (_, bar) => {
        const [early, late] = [level(samples, 4 * bar + 0.3, 4 * bar + 1), level(samples, 4 * bar + 3, 4 * bar + 3.7)];
        return early < 1e-3 ? 'silence' : late / early > 0.6 ? 'holds' : 'fades';
      });
      const right = want.split(' ').every((w, bar) => w === '?' || w === got[bar]);
      wrong ||= !right;
      heard.push({ font: kind, name, bars: got.join(' '), ...(right ? {} : { want }) });
    }
  }
  console.log(JSON.stringify(heard, null, 1));
  if (wrong) {
    console.error('the instrument replaced, and the sound of the chord symbols: not what was chosen');
    process.exit(1);
  }
  console.log('an instrument replaced sounds from where the playback is, and the chord symbols with the sound chosen');
}

// Item L3i: Preferences > Audio & MIDI > "Use warmer instrument sound", the low-pass filter of every FluidSynth. Only
// in the run without scores given. The page sends it as the desktop's AudioConfiguration does: with EngineInit, and
// then as EngineConfigChanged, also while playing. On (the default) and sent again, the same sound; off, another one,
// which is the sound of an audio engine started without the filter, sample by sample (so the difference is the
// filter's alone), with more high frequencies; turned off while playing, the same sound until then; and the audio
// export follows it.
if (!args.length) {
  const desktop = join(root, 'tests/fixtures/audio-midi/real-hide-off.mscz');
  const SECONDS = 4;
  const AT = 1.5;
  const WAV = 'exportonly,export=wav/44100/3/0';
  const cases = [
    ['on (the default)', ''],
    ['on, sent again', 'lowpass=on'],
    ['off before playing', 'lowpass=off'],
    ['off, then on again', 'lowpass=off,lowpass=on'],
    [`off at ${AT} s, while playing`, `lowpassat=${AT}/off`],
    ['exported, on', WAV],
    ['exported, off', `lowpass=off,${WAV}`],
  ];
  const render = (list, extra = []) =>
    execFileSync(process.execPath, [fileURLToPath(import.meta.url), '--render', 'whole', '--seconds', String(SECONDS), ...extra, ...list.map((o) => `${desktop}#${o}`)], {
      encoding: 'utf8',
      maxBuffer: 1 << 26,
    });
  render(cases.map(([, o]) => o));
  const out = cases.map((_, n) => new Float32Array(readFileSync(join(WORK, `whole-${n}.f32`)).buffer.slice(0)));
  const wavOn = readFileSync(join(WORK, 'whole-5-0.wav'));
  const wavOff = readFileSync(join(WORK, 'whole-6-0.wav'));
  // An audio engine started without the filter (EngineInit), as the page starts it when the setting is off.
  render(['', WAV], ['--lowpass', 'off']);
  const initOff = new Float32Array(readFileSync(join(WORK, 'whole-0.f32')).buffer.slice(0));
  const wavInitOff = readFileSync(join(WORK, 'whole-1-0.wav'));
  const firstDiff = (a, b) => {
    for (let i = 0; i < Math.max(a.length, b.length); i += 1) if (!Object.is(a[i], b[i])) return i;
    return -1;
  };
  /** The share of the sound's energy in its sample-to-sample changes: more with more high frequencies. */
  const brightness = (s) => {
    let all = 0;
    let change = 0;
    for (let i = 2; i < s.length; i += 1) {
      all += s[i] * s[i];
      change += (s[i] - s[i - 2]) ** 2;
    }
    return change / all;
  };
  const at = (i) => (i < 0 ? null : Number((i / 2 / SAMPLE_RATE).toFixed(3)));
  /** How far apart two sounds are: the level of their difference against the first's, in dB. */
  const apart = (a, b) => {
    let level = 0;
    let diff = 0;
    for (let i = 0; i < a.length; i += 1) {
      level += a[i] * a[i];
      diff += (a[i] - (b[i] ?? 0)) ** 2;
    }
    return Number((10 * Math.log10(diff / level)).toFixed(1));
  };
  const report = {
    offApartDb: apart(out[0], out[2]),
    sentAgain: at(firstDiff(out[0], out[1])),
    off: at(firstDiff(out[0], out[2])),
    offThenOn: at(firstDiff(out[0], out[3])),
    offWhilePlaying: at(firstDiff(out[0], out[4])),
    offAgainstStartedOff: at(firstDiff(out[2], initOff)),
    brightness: { on: Number(brightness(out[0]).toFixed(5)), off: Number(brightness(out[2]).toFixed(5)) },
    export: { onBytes: wavOn.length, offBytes: wavOff.length, offDiffersFromOn: !wavOn.equals(wavOff), offSameAsStartedOff: wavOff.equals(wavInitOff) },
  };
  console.log(JSON.stringify(report, null, 1));
  const wrong = [];
  if (report.sentAgain !== null) wrong.push(`sent again, the sound changed at ${report.sentAgain} s`);
  if (report.offThenOn !== null) wrong.push(`off and on again, the sound changed at ${report.offThenOn} s`);
  if (report.off === null) wrong.push('off, the sound did not change');
  if (report.offWhilePlaying === null || report.offWhilePlaying < AT) wrong.push(`off at ${AT} s changed the sound at ${report.offWhilePlaying} s`);
  if (report.offAgainstStartedOff !== null || out[2].length !== initOff.length) wrong.push(`off is not the sound of an engine started without the filter (from ${report.offAgainstStartedOff} s)`);
  if (!(report.brightness.off > report.brightness.on)) wrong.push('off has no more high frequencies than on');
  if (!report.export.offDiffersFromOn || !report.export.offSameAsStartedOff) wrong.push('the export does not follow the filter');
  if (wrong.length) {
    console.error(`the low-pass filter: ${wrong.join('; ')}`);
    process.exit(1);
  }
  console.log('the low-pass filter: on, the same sound; off, the sound of the audio engine without the filter, sample by sample, also exported');
}

// Item L6c: File > Export of audio. Only in the run without scores given.
if (!args.length) {
  const desktop = join(root, 'tests/fixtures/audio-midi/real-hide-off.mscz');
  const triumph = join(root, 'tests/fixtures/canvas/triumph.mscz');
  const bandFile = join(WORK, 'band.musicxml');
  // The score's mixer, as the page changes it: volume, pan, mute, and a sound chosen in the mixer.
  const mixer = 'set=flute/volume/-9,set=violoncello/balance/-0.6,set=drumset/mute/1,sound=violoncello/0/105';
  /** One run of its own (a fresh audio engine), with --block 128 as the page plays. */
  const runRender = (scores, extra = []) =>
    JSON.parse(execFileSync(process.execPath, [fileURLToPath(import.meta.url), '--render', 'whole', ...extra, ...scores], { encoding: 'utf8', maxBuffer: 1 << 26 }).trim().split('\n').pop());
  const keep = (from, to) => {
    writeFileSync(join(WORK, to), readFileSync(join(WORK, from)));
    return join(WORK, to);
  };
  /** The samples of a WAV the export wrote (WavEncoder): the "fmt " chunk, then the "data" chunk, PCM or float. */
  const readWav = (file) => {
    const bytes = readFileSync(file);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let format = 0;
    let channels = 0;
    let rate = 0;
    let bits = 0;
    for (let at = 12; at + 8 <= bytes.length; ) {
      const id = bytes.toString('latin1', at, at + 4);
      const size = view.getUint32(at + 4, true);
      if (id === 'fmt ') {
        format = view.getUint16(at + 8, true);
        channels = view.getUint16(at + 10, true);
        rate = view.getUint32(at + 12, true);
        bits = view.getUint16(at + 22, true);
      } else if (id === 'data') {
        const count = Math.floor(Math.min(size, bytes.length - at - 8) / (bits / 8));
        const samples = new Float32Array(count);
        for (let i = 0; i < count; i += 1) {
          const p = at + 8 + (i * bits) / 8;
          samples[i] = format === 3 ? view.getFloat32(p, true) : bits === 16 ? view.getInt16(p, true) : view.getUint8(p) | (view.getUint8(p + 1) << 8) | (view.getInt8(p + 2) << 16);
        }
        return { format, channels, rate, bits, samples };
      }
      at += 8 + size + (size & 1);
    }
    throw new Error(`${file}: no data chunk`);
  };
  const readF32 = (file) => new Float32Array(readFileSync(file).buffer.slice(0));
  const dB = (value) => Number((20 * Math.log10(value)).toFixed(1));
  /** How much longer the playback's notes come than the export's: the audio engine moves its clock by a block's
   *  length in whole microseconds (Mixer::process, FluidSynth::process), 2902 µs for the 2902.49 of 128 frames,
   *  92879 µs for the 92879.82 of the export's 4096. */
  const clockStretch = (block) => {
    const exact = (block * 1e6) / SAMPLE_RATE;
    return exact / Math.floor(exact);
  };
  const STRETCH = clockStretch(128) / clockStretch(4096);
  /** The export against what played (a block later: "play" starts the playback at the next block; `stretch` the
   *  playback's slower clock): samples that differ, the largest difference, the level of each, and their envelopes
   *  (RMS of 20 ms windows) correlated. */
  const against = (exported, played, stretch = 1, lag = 128) => {
    let differ = 0;
    let largest = 0;
    let sumE = 0;
    let sumP = 0;
    const window = Math.round(0.02 * SAMPLE_RATE) * 2;
    const envE = [];
    const envP = [];
    let we = 0;
    let wp = 0;
    for (let i = 0; i < exported.length; i += 1) {
      const e = exported[i];
      const p = played[(lag + Math.round((i >> 1) * stretch)) * 2 + (i & 1)] ?? 0;
      if (e !== p) differ += 1;
      largest = Math.max(largest, Math.abs(e - p));
      sumE += e * e;
      sumP += p * p;
      we += e * e;
      wp += p * p;
      if ((i + 1) % window === 0) {
        envE.push(Math.sqrt(we / window));
        envP.push(Math.sqrt(wp / window));
        we = 0;
        wp = 0;
      }
    }
    const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
    const [mE, mP] = [mean(envE), mean(envP)];
    let num = 0;
    let dE = 0;
    let dP = 0;
    for (let k = 0; k < envE.length; k += 1) {
      num += (envE[k] - mE) * (envP[k] - mP);
      dE += (envE[k] - mE) ** 2;
      dP += (envP[k] - mP) ** 2;
    }
    let peak = 0;
    for (const v of exported) peak = Math.max(peak, Math.abs(v));
    return {
      differ,
      largestDiffDb: largest ? dB(largest) : null,
      peakDb: dB(peak),
      levelDiffDb: Number((10 * Math.log10(sumE / sumP)).toFixed(3)),
      envelope: Number((num / Math.sqrt(dE * dP)).toFixed(5)),
    };
  };
  const failures = [];
  const report = {};

  // 1. Exactly what plays. Without Muse Reverb (aux 1's effect), the first thing a fresh audio engine renders is the
  // same in an export as in the playback, sample by sample, when both render in blocks of the page's 128 frames,
  // with the score's mixer changed in the page. (Muse Reverb's state depends on what the audio engine rendered
  // before, and the export renders in blocks of 4096 frames: see 2.)
  const exact = `${bandFile}#${mixer},fx=aux0/0/none`;
  runRender([exact]);
  const playedExact = readF32(keep('whole-0.f32', 'l6c-played-exact.f32'));
  runRender([`${exact},exportonly,export=wav/44100/3/0/128`]);
  report.exact = against(readWav(keep('whole-0-0.wav', 'l6c-exact.wav')).samples, playedExact);
  if (report.exact.differ) failures.push(`the export rendered as the page plays differs from the playback in ${report.exact.differ} samples`);
  // The mixer is in the export: without its changes, the export is another sound.
  runRender([`${bandFile}#fx=aux0/0/none,exportonly,export=wav/44100/3/0/128`]);
  report.withoutMixerChanges = against(readWav(keep('whole-0-0.wav', 'l6c-nomixer.wav')).samples, playedExact);
  if (!report.withoutMixerChanges.differ) failures.push('the mixer changes are not in the export');

  // 1b (item L7b). A part's own mute and solo in its export (AbstractAudioWriter: setNotation): the Flute part of a
  // score with no parts made (made for the export only; MasterNotation::initNotationSoloMuteState mutes the cello) is
  // the score's export with the cello muted in the mixer, sample by sample; the score's own, another sound.
  runRender([`${desktop}#exportonly,exportpart=Flute,export=wav/44100/3/0`]);
  const partSamples = readWav(keep('whole-0-0.wav', 'l7b-part-flute.wav')).samples;
  runRender([`${desktop}#set=violoncello/mute/1,exportonly,export=wav/44100/3/0`]);
  report.part = against(partSamples, readWav(keep('whole-0-0.wav', 'l7b-score-cello-muted.wav')).samples, 1, 0);
  if (report.part.differ) failures.push(`the Flute part's export is not the score's with the cello muted: ${report.part.differ} samples differ`);
  runRender([`${desktop}#exportonly,export=wav/44100/3/0`]);
  report.partAgainstScore = against(partSamples, readWav(keep('whole-0-0.wav', 'l7b-score.wav')).samples, 1, 0);
  if (!report.partAgainstScore.differ) failures.push("the Flute part's export is the score's: its mute is not in it");

  // 2. The app's export (blocks of 4096 frames, Muse Reverb on aux 1, as the app has it) against the playback.
  // FluidSynth starts a note at the next of its 64-frame steps, counted from what that synthesizer rendered before,
  // and the playback's clock moves a block's length in whole microseconds (128 frames: 2902 µs for 2902.49), so
  // a note can start up to 64 frames apart (the playback's notes come 0.016% later: 26 ms after 163 s); Muse Reverb's
  // state also depends on what it rendered before. So: the same length, level and envelope, the clock's stretch
  // taken into account.
  const cases = [triumph, `${bandFile}#${mixer}`, desktop];
  runRender(cases);
  cases.forEach((_, n) => keep(`whole-${n}.f32`, `l6c-played-${n}.f32`));
  const lossless = ['wav/44100/3/0', 'wav/48000/3/0', 'wav/44100/1/0', 'wav/44100/2/0', 'flac/44100/1/0', 'flac/48000/2/0', 'wav/48000/2/0'];
  const lossy = ['mp3/44100/0/128', 'mp3/48000/0/320', 'ogg/44100/0/128', 'aac/44100/0/128'];
  const exportCases = [
    `${triumph}#exportonly,export=wav/44100/3/0`,
    `${bandFile}#${mixer},exportonly,export=wav/44100/3/0`,
    `${desktop}#exportonly,${[...lossless, ...lossy].map((o) => `export=${o}`).join(',')}`,
  ];
  const run = runRender(exportCases);
  report.app = [];
  for (const [n, score] of run.scores.entries()) {
    const total = score.exports[0];
    const wav = readWav(total.file);
    const compared = against(wav.samples, readF32(join(WORK, `l6c-played-${n}.f32`)), STRETCH);
    const entry = { score: basename(score.score.split('#')[0]), ms: total.ms, bytes: total.bytes, seconds: Number((wav.samples.length / 2 / wav.rate).toFixed(3)), ...compared };
    report.app.push(entry);
    if (Math.abs(compared.levelDiffDb) > 0.05 || compared.envelope < 0.995) failures.push(`${entry.score}: the export is not the sound that played (${JSON.stringify(compared)})`);
  }

  // 3. Each format: the file ffprobe and ffmpeg read, at the rate asked for (OGG: Opus is always 48 kHz) and with
  // the WAV's length; the FLAC's samples are the WAV's of the same rate and sample format.
  let ffmpeg = true;
  try {
    execFileSync('ffprobe', ['-version'], { stdio: 'ignore' });
  } catch {
    ffmpeg = false;
  }
  const decode = (file, codec) => execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-f', codec, '-'], { maxBuffer: 1 << 30 });
  const formats = run.scores[2].exports;
  const reference = readWav(formats[0].file);
  const length = reference.samples.length / 2 / reference.rate;
  report.formats = [];
  for (const exported of formats) {
    const [format, rate, sampleFormat] = exported.option.split('/').map((v, i) => (i ? Number(v) : v));
    const entry = { format: exported.option, bytes: exported.bytes, ms: exported.ms };
    if (format === 'wav') {
      const wav = readWav(exported.file);
      entry.header = `${wav.rate} Hz, ${wav.bits} bits, ${wav.format === 3 ? 'float' : 'PCM'}, ${wav.channels} channels`;
      if (wav.rate !== rate || wav.channels !== 2 || wav.bits !== [0, 16, 24, 32][sampleFormat]) failures.push(`${exported.option}: the header says ${entry.header}`);
    }
    if (ffmpeg) {
      const out = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-of', 'json', exported.file], { encoding: 'utf8' }));
      const stream = out.streams[0];
      entry.probe = `${stream.codec_name}, ${stream.sample_rate} Hz, ${stream.channels} channels, ${stream.sample_fmt}`;
      const expectRate = format === 'ogg' ? 48000 : rate;
      if (Number(stream.sample_rate) !== expectRate || stream.channels !== 2) failures.push(`${exported.option}: ffprobe reads ${entry.probe}`);
      // The length decoded (ffprobe guesses a raw AAC stream's from its bit rate), against the WAV's.
      const pcm = new Float32Array(decode(exported.file, 'f32le').buffer.slice(0));
      entry.decodedSeconds = Number((pcm.length / 2 / expectRate).toFixed(4));
      let peak = 0;
      for (const v of pcm) peak = Math.max(peak, Math.abs(v));
      entry.decodedPeakDb = dB(peak);
      if (Math.abs(entry.decodedSeconds - length) > 0.1 || peak < 0.005) failures.push(`${exported.option}: decoded, ${entry.decodedSeconds} s (the WAV ${length} s), peak ${peak}`);
      if (format === 'flac') {
        const wavOf = formats.find((e) => e.option === `wav/${rate}/${sampleFormat}/0`);
        const codec = sampleFormat === 1 ? 's16le' : 's32le';
        entry.sameSamplesAsWav = wavOf ? Buffer.compare(decode(exported.file, codec), decode(wavOf.file, codec)) === 0 : null;
        if (!entry.sameSamplesAsWav) failures.push(`${exported.option}: the FLAC's samples are not the WAV's`);
      }
    }
    report.formats.push(entry);
  }
  console.log(JSON.stringify(report, null, 1));
  if (!ffmpeg) console.log('no ffprobe and ffmpeg here: the formats were not decoded');
  if (failures.length) {
    console.error(`the audio export: ${failures.join('; ')}`);
    process.exit(1);
  }
  console.log('the audio export: what plays, sample by sample (without Muse Reverb, in the same blocks), with the score\'s mixer; a part with its own mute (item L7b); each format reads back with its rate and length, the FLAC with the WAV\'s samples');
}

// Item L5v: the audio engine let go and a new one linked. Only in the run without scores given. The page lets the
// audio engine go once nothing played for a while; the engine keeps the score's mixer, speed, loop and settings, and
// where the playback stood, and the next Play goes on from there with a new audio engine. That one must sound as a
// fresh audio engine given the same state before playing, started at the same position: sample by sample, with the
// mixer changed before and while playing (volume, pan, mute, a send, an aux channel, the master, an effect, a sound),
// with the metronome, the count-in, a solo and the speed changed while let go; with the loop, round it again. And a
// reference without one of the changes must differ (the comparison would see a change lost).
if (!args.length) {
  const bandFile = join(WORK, 'band.musicxml');
  const chords = join(root, 'tests/fixtures/playback/chords.mscz');
  const render = (score) =>
    JSON.parse(execFileSync(process.execPath, [fileURLToPath(import.meta.url), '--render', 'whole', score], { encoding: 'utf8', maxBuffer: 1 << 26 }).trim().split('\n').pop())
      .scores[0];
  const read = () => new Float32Array(readFileSync(join(WORK, 'whole-0.f32')).buffer.slice(0));
  const before = 'set=flute/volume/-9,set=violoncello/balance/-0.6,set=master/volume/-2';
  const cases = [
    {
      name: 'the mixer changed before and while playing',
      released: `${bandFile}#${before},setat=1/drumset/mute/1,setat=1.2/flute/send0/0.6,soundat=1.5/violoncello/0/105,fxat=1.6/flute/0/reverb,setat=1.8/aux0/volume/-5,releaseat=3`,
      fresh: `${bandFile}#${before},set=drumset/mute/1,set=flute/send0/0.6,sound=violoncello/0/105,fx=flute/0/reverb,set=aux0/volume/-5`,
      // without the aux channel's volume: another sound
      control: `${bandFile}#${before},set=drumset/mute/1,set=flute/send0/0.6,sound=violoncello/0/105,fx=flute/0/reverb`,
    },
    {
      name: 'metronome, count-in, a solo, and the speed changed while let go',
      released: `${bandFile}#metronome,countin,set=violoncello/solo/1,releaseat=2.5,thentempo=0.75`,
      fresh: `${bandFile}#metronome,countin,set=violoncello/solo/1,tempo=0.75`,
      control: `${bandFile}#metronome,countin,set=violoncello/solo/1`,
    },
  ];
  const report = [];
  const failures = [];
  for (const { name, released, fresh, control } of cases) {
    const run = render(released);
    const after = read();
    const freshRun = render(`${fresh},startat=${run.resumedAt},capture=4`);
    const reference = read();
    render(`${control},startat=${run.resumedAt},capture=4`);
    const other = read();
    const length = Math.min(after.length, reference.length);
    let differ = 0;
    let peak = 0;
    for (let i = 0; i < length; i += 1) {
      if (!Object.is(after[i], reference[i])) differ += 1;
      peak = Math.max(peak, Math.abs(after[i]));
    }
    let controlDiffers = false;
    for (let i = 0; i < Math.min(length, other.length) && !controlDiffers; i += 1) controlDiffers = !Object.is(after[i], other[i]);
    const entry = { name, pausedAt: run.pausedAt, resumedAt: run.resumedAt, samples: length, seconds: Number((length / 2 / SAMPLE_RATE).toFixed(2)), differ, peak: Number(peak.toFixed(3)), controlDiffers, lateSamples: run.lateSamples + freshRun.lateSamples };
    report.push(entry);
    if (differ || length < 2 * SAMPLE_RATE * 3) failures.push(`${name}: ${differ} samples differ from a fresh audio engine (${entry.seconds} s compared)`);
    if (peak < 0.005) failures.push(`${name}: silence after the new audio engine`);
    if (!controlDiffers) failures.push(`${name}: the reference without a change sounds the same, the comparison proves nothing`);
    if (entry.lateSamples) failures.push(`${name}: ${entry.lateSamples} samples decoded as their note started`);
  }
  // The loop: let go inside it, the new audio engine plays on past its end and round again.
  const loop = render(`${chords}#loop,releaseat=1.5`);
  report.push({ name: 'the loop', pausedAt: loop.pausedAt, resumedAt: loop.resumedAt, seconds: loop.seconds, status: loop.status, position: loop.position, loop: loop.loop });
  if (!loop.loop || loop.status !== 'running' || !(loop.position < loop.resumedAt + loop.seconds - 1)) failures.push(`the loop: ${JSON.stringify(loop)}`);
  console.log(JSON.stringify(report, null, 1));
  if (failures.length) {
    console.error(`the audio engine let go: ${failures.join('; ')}`);
    process.exit(1);
  }
  console.log('the audio engine let go and linked again: the same sound as a fresh one with the same state, sample by sample, from where the playback stood; the loop goes round');
}
