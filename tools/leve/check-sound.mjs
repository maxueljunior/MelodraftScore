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
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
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
const SAMPLE_RATE = 44100;
const BLOCK = 128;

const args = process.argv.slice(2);
const option = (name, fallback) => {
  const at = args.indexOf(name);
  if (at < 0) return fallback;
  const [, value] = args.splice(at, 2);
  return value;
};
const seconds = Number(option('--seconds', 'Infinity'));
const mode = option('--render', null);
const { groupsFor, place } = await import(join(appSourceDir, 'soundParts.ts'));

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
  const leve = await startEngine({ quiet: true });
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

  // The audio engine, as audio_worklet_processor.js starts it (the RPC port, then the module).
  const fromAudio = [];
  globalThis.mainPort = { postMessage: (message) => fromAudio.push(message) };
  // The audio engine's log: a sample decoded by a note as it plays (item L5h) is a warning there.
  const log = [];
  const audio = {
    print: (line) => log.push(line),
    printErr: (line) => log.push(line),
    midiOut: [],
    parityMidiOut: () => {},
    main_worker_rpcListen: () => {},
  };
  audio.main_worker_rpcSend = (data) => {
    const copy = new Uint8Array(data);
    queue.push(() => {
      engine.main_worker_rpcListen(copy);
      call('leve_play_pump', null);
    });
  };
  engine.main_worker_rpcSend = (data) => {
    const copy = new Uint8Array(data);
    queue.push(() => audio.main_worker_rpcListen(copy));
  };
  engine.onPlayChange = () => {};
  if (call('leve_play_init', 'number') !== 1) throw new Error('the light engine did not link');
  vm.runInThisContext(`${readFileSync(MUSE_AUDIO, 'utf8')}\nglobalThis.MuseAudio_entry = MuseAudio_entry;`);
  await new Promise((resolve) => {
    audio.onRuntimeInitialized = () => {
      audio._Init(42);
      resolve();
    };
    globalThis.MuseAudio_entry(audio);
  });

  const fileOf = (score) => score.split('#')[0];
  const optionsOf = (score) => (score.split('#')[1] ?? '').split(',').filter(Boolean);
  const command = (name, value = 0) => call('leve_play_command', null, ['string', 'number'], [name, value]);
  // The font: whole, or as the page builds it for the first score.
  leve.open(fileOf(scores[0]));
  const have = new Set();
  /** The pieces of the font the open score needs that the audio engine does not have yet, as the page sends them. */
  const newPieces = (change) =>
    groupsFor(index, sounds().map((track) => (change && track.id === change.channel ? { ...track, sound: change.sound } : track)))
      .filter((group) => !have.has(group))
      .map((group) => {
        have.add(group);
        const [file, , ranges] = index.groups[group];
        return { ranges, bytes: new Uint8Array(readFileSync(join(PARTS, file))).buffer };
      });
  const font = kind === 'whole' ? new Uint8Array(readFileSync(FONT)) : new Uint8Array(index.size);
  if (kind === 'parts') for (const { ranges, bytes } of newPieces()) place(font, ranges, new Uint8Array(bytes));
  audio.ccall('addSoundFont', null, ['string'], [`https://notavia.invalid/sound/${index.file}`]);
  const request = fromAudio.find((message) => message.type === 'LOAD_SOUND_FONT');
  if (!request) throw new Error('the audio engine did not ask for the sound font');
  audio.FS.writeFile(request.path, font, { canOwn: true });
  audio._soundFontFileReady(request.requestId, 1);
  // The page's worklet script, on a stand-in for the prototype's processor, around this audio engine.
  const worklet = { MuseAudio: audio, MuseDriverProcessor: class {}, replies: [] };
  vm.runInNewContext(
    `MuseDriverProcessor.prototype.onMessageFromMain = () => {};\n${readFileSync(AUDIO_FILES['audio/sound-parts-worklet.js'], 'utf8')}`,
    worklet,
  );
  const processor = new worklet.MuseDriverProcessor();
  processor.port = { postMessage: (message) => worklet.replies.push(message) };
  processor.debugLog = (message) => console.error(message);

  const pointer = audio._malloc(BLOCK * 2 * 4);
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
    deliver();
    for (const option of options.filter((o) => o.startsWith('sound='))) changeSound(option.slice(6));
    for (const option of options.filter((o) => o.startsWith('fx='))) changeFx(option.slice(3));
    command('play');
    deliver();
    const laterFx = options.filter((o) => o.startsWith('fxat=')).map((o) => [Number(o.slice(5).split('/')[0]), o.slice(5).split('/').slice(1).join('/')]);
    const later = options.filter((o) => o.startsWith('soundat=')).map((o) => [Number(o.slice(8).split('/')[0]), o.slice(8).split('/').slice(1).join('/')]);
    // The whole score, with the tail the playback adds, unless --seconds says less; with the loop, twice round it
    // (the loop ends where the score does, before the tail); with the count-in, its bar more.
    const total = state().total;
    const length = Math.min(seconds, (options.includes('loop') ? 2 * (total - 3) : total) + (options.includes('countin') ? 3 : 0) + 1);
    const blocks = Math.ceil((length * SAMPLE_RATE) / BLOCK);
    const out = new Float32Array(blocks * BLOCK * 2);
    for (let b = 0; b < blocks; b += 1) {
      for (const [at, option] of later) if (b === Math.round((at * SAMPLE_RATE) / BLOCK)) changeSound(option);
      for (const [at, option] of laterFx) if (b === Math.round((at * SAMPLE_RATE) / BLOCK)) changeFx(option);
      out.set(renderBlock(), b * BLOCK * 2);
    }
    const played = state();
    command('stop');
    for (let i = 0; i < 50; i += 1) renderBlock();
    writeFileSync(join(WORK, `${kind}-${n}.f32`), out);
    const lateSamples = log.filter((line) => line.includes('loaded by a note')).length;
    log.length = 0;
    report.push({ score: labelOf(score), seconds: Number((out.length / 2 / SAMPLE_RATE).toFixed(1)), status: played.status, position: Number(played.secs.toFixed(2)), groups: have.size, heapMB: Math.round(audio.HEAPU8.length / 1e6), lateSamples });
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
