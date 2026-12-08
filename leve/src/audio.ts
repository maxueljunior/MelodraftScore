// The sound. Downloaded only when the user first plays (never with the first screen): this file, then the audio
// engine and the sound font.
//
// The audio engine is the web prototype's MuseAudio.js (MuseScore's own audio engine: sequencer, mixer and
// FluidSynth, compiled apart from the app), run in an AudioWorklet by the prototype's worklet script, both as they
// are. This file does what the prototype's page code does around them (tools/engine-probe/overlay/src/web/appjs/
// distr/audiodriver.js and the sound font part of muimpl.js): it makes the worklet, hands it one end of a
// MessagePort and the engine's worker the other (the two then talk without the page), and gives the worklet the
// sound font when it asks: only the pieces of it the open score needs (item L5d; soundParts.ts), and later the
// pieces another score adds.
import type { EngineClient } from './engineClient';
import type { AudioFiles } from './protocol';
import { setContextSink } from './audioOutputs';
import { groupsFor, loadIndex, place, type SoundFontIndex, type TrackSounds } from './soundParts';

/** What the page is told while the sound gets ready: the step, and for the sound font how much has come. */
export type AudioProgress = { step: 'engine' } | { step: 'soundFont'; received: number; total: number } | { step: 'starting' };

/** Why there is no sound, for a message to the user. */
export class AudioError extends Error {
  readonly reason: 'notBuilt' | 'failed';
  constructor(reason: 'notBuilt' | 'failed', message?: string) {
    super(message ?? reason);
    this.reason = reason;
  }
}

/** Where the pieces of the sound font are kept between visits. Each address has the piece's hash, so a kept copy
 *  is never stale. The first version kept the whole font (51 MB): it goes. */
const SOUND_FONT_CACHE = 'notavia-sound-fonts-v2';
const OLD_SOUND_FONT_CACHES = ['notavia-sound-fonts-v1'];

type WorkletMessage =
  | { type: 'DRIVER_INITED' }
  | { type: 'LOAD_SOUND_FONT'; requestId: number; url: string; path: string }
  | { type: 'SOUND_FONT_ADDED'; requestId: number; url: string; ok: number }
  | { type: 'LEVE_SOUND_FONT_PARTS_ADDED'; requestId: number; ok: number }
  | { type: 'LEVE_HEAP'; bytes: number }
  | { type: 'debug'; msg: unknown }
  | { type: 'MIDI_OUT'; messages: number[] }
  | { type: 'LEVE_BLOCKS'; seen: BlockFigures };

/** Item L7i: what the worklet's probe counts (with #medir), as tools/leve/measure-app.mjs --blocks (item L5i). */
export interface BlockFigures {
  /** One per audio engine (each has its own worklet scope): a new one starts its counts from zero. */
  run: number;
  /** The counts, from the first block with sound. */
  blocks: number;
  /** Blocks that ended 20 ms or more behind the audio clock (against the block most on time), and how many times a
   *  run of them began. Item L5u: the audio clock does not catch up after such a jump (Safari), so the probe measures
   *  again from there, as after a stop: each jump is one late block, and the ones after it are on time again. */
  late: number;
  lateTimes: number;
  /** Item L5u: the last late blocks (up to 20), each with when it was: `atS`, the seconds of audio since the first
   *  block with sound; `behindMs`, how far behind; `at`, the worklet's Date.now at its end (the page's clock too);
   *  `waited`, the messages that held the audio thread since the block before (see `held`). */
  episodes: { atS: number; behindMs: number; at: number; waited: { what: string; ms: number }[] }[];
  /** Item L5u: the last messages (up to 20) that held the audio thread 20 ms or more between two blocks: the page's
   *  (`what` is their type: the sound font read, its pieces put in place) and the engine worker's ("rpc": tracks added,
   *  sounds chosen), with `ms` and `at` (Date.now at their end), and `jumpMs`, how much the audio clock fell behind
   *  across them (unknown before the first block with sound): none where a browser skips the frames it missed. */
  held: { what: string; ms: number; at: number; jumpMs?: number }[];
  /** Blocks that took 3 ms or more to make. */
  slow: number;
  /** The worst block behind, and the slowest one's time, since the last message (the page keeps the worst). */
  worstBehindMs: number;
  worstBlockMs: number;
  /** The time the blocks took, all in all (whole milliseconds, right on average). */
  busyMs: number;
  /** Times the audio clock stopped for more than a second (the system took the sound: a call, the screen locked). */
  stops: number;
  sampleRate: number;
}

/** Item L7i: who is told the probe's counts; the probe goes into the worklet only while there is one (#medir). */
let onBlocks: ((seen: BlockFigures) => void) | null = null;
export function measureBlocks(listener: (seen: BlockFigures) => void): void {
  onBlocks = listener;
}

/** Item L7i: the probe of tools/leve/measure-app.mjs (blockProbe, item L5i), joined to the worklet's script, which then
 *  tells the page what it counted (on the worklet's own port) every 100 blocks and at each late block. The clock is
 *  the worklet's Date.now (whole milliseconds). A jump of more than a second is the audio clock stopped by the
 *  system, not a late block: the count goes on from there. Item L5u: so does a late block (20 ms or more behind): on
 *  the iPhone the audio clock never caught up after one, and every block after it counted as late (76,316 "in 2
 *  times"); now each is one late block, kept in `episodes` with when it came, and the probe measures from there. A
 *  browser that catches up (blocks closer together after a late one) takes the measure back down by itself. */
export const BLOCK_PROBE = `
{
  const process = MuseDriverProcessor.prototype.process;
  const seen = { run: Math.random(), blocks: 0, late: 0, lateTimes: 0, episodes: [], held: [], worstBehindMs: 0, slow: 0, worstBlockMs: 0, busyMs: 0, stops: 0, sampleRate };
  const timed = (what, handle, self, event) => {
    const from = Date.now();
    try {
      return handle.call(self, event);
    } finally {
      const end = Date.now();
      if (end - from >= 20) {
        const entry = { what: what(event), ms: end - from, at: end };
        seen.held.push(entry);
        if (seen.held.length > 20) seen.held.shift();
        between.push(entry);
      }
    }
  };
  /** The messages that held the thread since the last block, and the last block's gap. */
  let between = [];
  let lastGap = null;
  const onMessageFromMain = MuseDriverProcessor.prototype.onMessageFromMain;
  MuseDriverProcessor.prototype.onMessageFromMain = function (event) {
    return timed((e) => String((e.data && e.data.type) || 'page'), onMessageFromMain, this, event);
  };
  const init = MuseDriverProcessor.prototype.init;
  MuseDriverProcessor.prototype.init = function (data) {
    init.call(this, data);
    const port = typeof MuseAudio !== 'undefined' && MuseAudio.mainPort;
    if (port && port.onmessage) {
      const listen = port.onmessage;
      port.onmessage = (event) => timed(() => 'rpc', listen, port, event);
    }
  };
  let onTime = Infinity;
  let sounding = false;
  let wasLate = false;
  let firstFrame = 0;
  MuseDriverProcessor.prototype.process = function (inputs, outputs, parameters) {
    const start = Date.now();
    const result = process.call(this, inputs, outputs, parameters);
    const end = Date.now();
    if (!sounding) {
      const out = outputs[0] && outputs[0][0];
      for (let i = 0; out && i < out.length && !sounding; i += 1) sounding = out[i] > 1e-3 || out[i] < -1e-3;
      if (!sounding) {
        between = [];
        return result;
      }
      firstFrame = currentFrame;
    }
    const gap = end - (currentFrame / sampleRate) * 1000;
    // (how much the audio clock fell behind across a message that held the thread: none where the browser skips the
    // frames it missed, all of it where it does not)
    const waited = between;
    between = [];
    if (waited.length && lastGap !== null) waited[waited.length - 1].jumpMs = Math.round(gap - lastGap);
    lastGap = gap;
    if (gap < onTime) onTime = gap;
    let behind = gap - onTime;
    if (behind > 1000) {
      seen.stops += 1;
      onTime = gap;
      behind = 0;
    }
    seen.blocks += 1;
    seen.busyMs += end - start;
    if (end - start >= 3) seen.slow += 1;
    if (end - start > seen.worstBlockMs) seen.worstBlockMs = end - start;
    const late = behind >= 20;
    if (late) {
      seen.late += 1;
      if (!wasLate) seen.lateTimes += 1;
      seen.episodes.push({ atS: Math.round(((currentFrame - firstFrame) / sampleRate) * 10) / 10, behindMs: Math.round(behind * 10) / 10, at: end, waited: waited.map(({ what, ms }) => ({ what, ms })) });
      if (seen.episodes.length > 20) seen.episodes.shift();
      onTime = gap;
    }
    wasLate = late;
    if (behind > seen.worstBehindMs) seen.worstBehindMs = Math.round(behind * 10) / 10;
    if (late || seen.blocks % 100 === 0) {
      this.port.postMessage({ type: 'LEVE_BLOCKS', seen });
      seen.worstBehindMs = 0;
      seen.worstBlockMs = 0;
    }
    return result;
  };
}`;

/** Preferences > Audio & MIDI > MIDI output (item L5r, midiDevices.ts): whether an output is open, and where what the
 *  audio engine plays goes (as the prototype's audiodriver.js and webmidi.js). */
export interface MidiOutputLink {
  open(): boolean;
  send(messages: number[]): void;
}

/** The address of the audio engine's script for the worklet, made once per page (item L5v). */
let workletScript: Promise<string> | null = null;

/** Where MuseAudio.js (an Emscripten build in one file) has its WebAssembly, in base64. */
const WASM_IN_SCRIPT = 'function findWasmBinary(){return base64Decode("';

/** One of the audio engine's scripts. Its address has the scripts' hash, so the copy the browser keeps (on disk) is
 *  never stale: `kept` takes it without asking the server (an audio engine made again, item L5w). */
async function audioScript(base: string, version: string, name: string, kept = false): Promise<string> {
  const response = await fetch(`${base}${name}?v=${version}`, kept ? { cache: 'force-cache' } : undefined);
  if (!response.ok) throw new Error(`could not download ${name} (${response.status})`);
  return response.text();
}

/** MuseAudio.js without its WebAssembly, and the WebAssembly's bytes (null if the script has it elsewhere). */
function takeWasm(script: string): { script: string; wasm: Uint8Array | null } {
  const at = script.indexOf(WASM_IN_SCRIPT);
  const end = at < 0 ? -1 : script.indexOf('")}', at + WASM_IN_SCRIPT.length);
  if (end < 0) return { script, wasm: null };
  const binary = atob(script.slice(at + WASM_IN_SCRIPT.length, end));
  const wasm = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) wasm[i] = binary.charCodeAt(i);
  return { script: `${script.slice(0, at)}function findWasmBinary(){return globalThis.leveWasmBinary${script.slice(end + 2)}`, wasm };
}

/**
 * The worklet's script: the prototype's scripts as one, as in the prototype (each calls what the one before
 * defines), at an address of the page's own. Item L5v: the browser keeps something of each worklet script an
 * AudioContext loaded, also once the context is closed, about as big as the script (Chromium: 4.5 MB for each audio
 * engine let go and made again, with MuseAudio.js as it is; 0.4 MB for a script of a few lines), and keeps a script by
 * its address for the page's life (a new address each time kept 9 MB more). So the address is the same each time,
 * and the WebAssembly (3.7 of the script's 3.8 MB, in base64) is taken out of the script: the page sends it with
 * INITIALIZE_DRIVER (sound-parts-worklet.js), and findWasmBinary gives it. The bytes are the same. Item L5w: the page
 * does not keep the WebAssembly (2.8 MB) while no audio engine runs; the next one takes MuseAudio.js again from the
 * browser's own copy.
 */
async function workletCode(base: string, version: string): Promise<{ url: string; wasm: Uint8Array | null }> {
  if (workletScript) {
    const [url, museAudio] = await Promise.all([workletScript, audioScript(base, version, 'audio/MuseAudio.js', true)]);
    return { url, wasm: takeWasm(museAudio).wasm };
  }
  let wasm: Uint8Array | null = null;
  workletScript = Promise.all(['audio/MuseAudio.js', 'audio/audio_worklet_processor.js', 'audio/sound-parts-worklet.js'].map((name) => audioScript(base, version, name))).then(
    (texts) => {
      const taken = takeWasm(texts[0]);
      wasm = taken.wasm;
      texts[0] = taken.script;
      if (onBlocks) texts.push(BLOCK_PROBE);
      return URL.createObjectURL(new Blob([texts.join('\n')], { type: 'application/javascript' }));
    },
    (error: unknown) => {
      // the next press downloads them again
      workletScript = null;
      throw error;
    },
  );
  return { url: await workletScript, wasm };
}

async function openCache(): Promise<Cache | null> {
  try {
    // Cache Storage exists only on HTTPS and localhost; elsewhere the browser's own cache keeps the pieces.
    if (!globalThis.caches) return null;
    for (const name of OLD_SOUND_FONT_CACHES) void caches.delete(name).catch(() => false);
    return await caches.open(SOUND_FONT_CACHE);
  } catch {
    return null;
  }
}

/** One piece of the sound font, from the kept copy or the network. `onBytes` is told each part that comes. */
async function fetchPiece(cache: Cache | null, url: string, size: number, onBytes: (count: number) => void): Promise<Uint8Array> {
  const kept = await cache?.match(url).catch(() => undefined);
  if (kept) {
    const bytes = new Uint8Array(await kept.arrayBuffer());
    if (bytes.length === size) {
      onBytes(size);
      return bytes;
    }
  }
  const response = await fetch(url, cache ? { cache: 'no-store' } : undefined);
  if (!response.ok || !response.body) throw new Error(`HTTP ${response.status}`);
  const bytes = new Uint8Array(size);
  let received = 0;
  const reader = response.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (received + value.length > bytes.length) throw new Error('a piece of the sound font is not the size expected');
    bytes.set(value, received);
    received += value.length;
    onBytes(value.length);
  }
  if (received !== size) throw new Error('a piece of the sound font did not come whole');
  // With no room to keep it, it is downloaded again on the next visit.
  await cache?.put(url, new Response(bytes.slice(), { headers: { 'content-type': 'application/octet-stream' } })).catch((error: unknown) => {
    console.warn('could not keep a piece of the sound font:', error);
  });
  return bytes;
}

/** The sound font, cut by instrument (soundParts.ts): what the audio engine has of it, and what a score adds. */
class SoundFont {
  readonly index: SoundFontIndex;
  /** The groups the audio engine has. */
  private readonly have = new Set<number>();
  private readonly folder: string;
  private readonly cache: Promise<Cache | null>;

  constructor(index: SoundFontIndex, indexUrl: string) {
    this.index = index;
    this.folder = indexUrl.slice(0, indexUrl.lastIndexOf('/') + 1);
    this.cache = openCache();
  }

  static async load(base: string, files: [string, string]): Promise<SoundFont> {
    const { index, url } = await loadIndex(base, files);
    return new SoundFont(index, url);
  }

  /** Downloads the groups the tracks need that the audio engine does not have yet. */
  async download(tracks: TrackSounds[], onProgress: (progress: AudioProgress) => void): Promise<{ group: number; ranges: [number, number][]; bytes: Uint8Array }[]> {
    const groups = groupsFor(this.index, tracks).filter((group) => !this.have.has(group));
    if (!groups.length) return [];
    const total = groups.reduce((sum, group) => sum + this.index.groups[group][1], 0);
    let received = 0;
    onProgress({ step: 'soundFont', received, total });
    const cache = await this.cache;
    const pieces = await Promise.all(
      groups.map(async (group) => {
        const [file, size, ranges] = this.index.groups[group];
        const bytes = await fetchPiece(cache, `${this.folder}${encodeURIComponent(file)}`, size, (count) => {
          received += count;
          onProgress({ step: 'soundFont', received, total });
        });
        return { group, ranges, bytes };
      }),
    );
    return pieces;
  }

  /** The audio engine has these groups now. */
  had(groups: number[]): void {
    for (const group of groups) this.have.add(group);
  }

  /** Kept pieces of another build of the font go (after the sound started, so it does not wait for this). */
  async forgetOthers(): Promise<void> {
    const cache = await this.cache;
    if (!cache) return;
    const current = new Set(this.index.groups.map(([file]) => `${this.folder}${encodeURIComponent(file)}`));
    for (const request of await cache.keys()) {
      if (!current.has(request.url)) await cache.delete(request);
    }
  }
}

export class AudioOutput {
  private readonly context: AudioContext;
  private node: AudioWorkletNode | null = null;
  private analyser: AnalyserNode | null = null;
  private readonly log: boolean;
  private readonly engine: EngineClient;
  private readonly onProgress: (progress: AudioProgress) => void;
  private soundFont: SoundFont | null = null;
  /** Where the audio engine keeps the sound font in its file system. */
  private fontPath = '';
  /** More of the sound font goes to the audio engine one score at a time. */
  private adding: Promise<void> = Promise.resolve();
  private readonly partsAdded = new Map<number, (ok: boolean) => void>();
  private lastPartsRequest = 0;
  private heapAsked: ((bytes: number) => void)[] = [];
  private readonly midi: MidiOutputLink | null;
  readonly ready: Promise<void>;

  /** The block the audio engine renders, as the prototype's driver reports it (audiodriver.js, outputSpec): the
   *  browser's latency, at least the AudioWorklet's 128 frames. Preferences > Audio & MIDI shows it as the buffer size. */
  get samplesPerChannel(): number {
    return Math.max(Math.round(this.context.baseLatency * this.context.sampleRate), 128);
  }

  /** `context` was made (and resumed) inside a click or key press: browsers let sound start only then. The open
   *  score is the engine's: its sounds are downloaded first. */
  constructor(
    context: AudioContext,
    engine: EngineClient,
    base: string,
    files: AudioFiles | null,
    /** The audio engine's own log goes to the browser's console. */
    log: boolean,
    onProgress: (progress: AudioProgress) => void,
    /** The MIDI output the audio engine also plays to, while one is open (item L5r). */
    midi: MidiOutputLink | null = null,
  ) {
    this.context = context;
    this.midi = midi;
    this.engine = engine;
    this.log = log;
    this.onProgress = onProgress;
    this.ready = (files ? this.start(engine, base, files, onProgress) : Promise.reject(new AudioError('notBuilt'))).catch((error: unknown) => {
      void this.context.close();
      throw error instanceof AudioError ? error : new AudioError('failed', error instanceof Error ? error.message : String(error));
    });
  }

  private async start(engine: EngineClient, base: string, files: AudioFiles, onProgress: (progress: AudioProgress) => void): Promise<void> {
    const context = this.context;
    onProgress({ step: 'engine' });
    // Everything is downloaded before anything is linked: if the network fails here, the next press starts again.
    const [code, soundFont, tracks] = await Promise.all([workletCode(base, files.engine), SoundFont.load(base, files.soundFont), engine.request('playSounds', {})]);
    this.soundFont = soundFont;
    // The font as one file of its size: the pieces this score needs at their places, the rest left empty (and
    // so, untouched, it takes no memory).
    const font = new Uint8Array(soundFont.index.size);
    const groups: number[] = [];
    for (const { group, ranges, bytes } of await soundFont.download(tracks, onProgress)) {
      place(font, ranges, bytes);
      groups.push(group);
    }
    onProgress({ step: 'starting' });
    // The audio engine names a sound font by its file name ("MS Basic"): the address it is told is never fetched.
    const fontUrl = `${base}sound/${encodeURIComponent(soundFont.index.file)}`;
    await context.audioWorklet.addModule(code.url);
    const node = new AudioWorkletNode(context, 'musedriver-processor', {
      numberOfInputs: 0,
      numberOfOutputs: 1,
      outputChannelCount: [2],
    });
    this.node = node;

    const fontAdded = new Promise<void>((resolve, reject) => {
      node.port.onmessage = ({ data }: MessageEvent<WorkletMessage>) => {
        // What the audio engine played, for the MIDI output (FluidSynth::handleEvent through the prototype's
        // webenginemidioutport.cpp): many a second while playing, so first and not logged
        if (data.type === 'MIDI_OUT') {
          this.midi?.send(data.messages);
          return;
        }
        if (data.type === 'LEVE_BLOCKS') {
          onBlocks?.(data.seen);
          return;
        }
        if (this.log) console.log('[audio]', data.type === 'debug' ? data.msg : data);
        if (data.type === 'DRIVER_INITED') {
          node.port.postMessage({ type: 'ADD_SOUND_FONT', url: fontUrl });
        } else if (data.type === 'LOAD_SOUND_FONT') {
          // Handed over, not copied: the worklet's file system keeps this same buffer as the file.
          this.fontPath = data.path;
          node.port.postMessage({ type: 'SOUND_FONT_DATA', requestId: data.requestId, url: data.url, path: data.path, buffer: font.buffer }, [
            font.buffer,
          ]);
        } else if (data.type === 'SOUND_FONT_ADDED') {
          if (!data.ok) {
            reject(new Error('the audio engine could not read the sound font'));
            return;
          }
          soundFont.had(groups);
          resolve();
        } else if (data.type === 'LEVE_SOUND_FONT_PARTS_ADDED') {
          this.partsAdded.get(data.requestId)?.(Boolean(data.ok));
          this.partsAdded.delete(data.requestId);
        } else if (data.type === 'LEVE_HEAP') {
          for (const resolve of this.heapAsked.splice(0)) resolve(data.bytes);
        }
      };
    });

    // One end of the port to the worklet, the other to the engine's worker.
    const channel = new MessageChannel();
    const linked = engine.request('playInit', { port: channel.port2 }, [channel.port2]);
    // (the audio engine's WebAssembly, handed over: the page does not keep it, item L5w)
    node.port.postMessage({ type: 'INITIALIZE_DRIVER', config: { MUSE_MODULE_AUDIO_WORKER: 'OFF' }, rpcPort: channel.port1, options: {}, leveWasm: code.wasm }, [
      channel.port1,
      ...(code.wasm ? [code.wasm.buffer] : []),
    ]);
    // An output opened before the audio engine was made (audio_worklet_processor.js tells the engine once it starts)
    if (this.midi?.open()) node.port.postMessage({ type: 'MIDI_OUTPUT_CONNECTED', connected: true });
    await Promise.all([linked, fontAdded]);

    // The audio engine starts only once it has the sound font: it then knows which sounds there are when the
    // score's tracks are added (the prototype does the same; a track added before would stay silent).
    node.connect(context.destination);
    void context.resume();
    // The output as the prototype's driver reports it (audiodriver.js, outputSpec).
    await engine.request('playStart', { sampleRate: context.sampleRate, samplesPerChannel: this.samplesPerChannel });
    void soundFont.forgetOthers().catch(() => {});
  }

  /**
   * Before the open score's tracks go to the audio engine (its first "play", or any other playback command): the
   * pieces of the sound font it needs that no score before needed are downloaded and put into the audio engine's
   * copy of the font (sound-parts-worklet.js). FluidSynth reads a preset's samples when a channel selects it, which
   * is when the track is added: a missing piece then would leave that sound silent. `change` is a track's sound
   * chosen in the mixer that the engine does not have yet.
   */
  ensureSounds(change?: { channel: string; sound: string }): Promise<void> {
    const next = this.adding.then(async () => {
      const node = this.node;
      if (!node || !this.soundFont) return;
      // A track's sound changed in the mixer (item L5k): the new one, before the engine has it.
      const tracks = (await this.engine.request('playSounds', {})).map((track) =>
        change && track.id === change.channel ? { ...track, sound: change.sound } : track,
      );
      const pieces = await this.soundFont.download(tracks, this.onProgress);
      if (!pieces.length) return;
      const requestId = ++this.lastPartsRequest;
      const added = new Promise<boolean>((resolve) => this.partsAdded.set(requestId, resolve));
      const parts = pieces.map(({ ranges, bytes }) => ({ ranges, bytes: bytes.buffer }));
      node.port.postMessage({ type: 'LEVE_SOUND_FONT_PARTS', requestId, path: this.fontPath, parts }, parts.map((part) => part.bytes));
      if (!(await added)) throw new Error('the audio engine could not take more of the sound font');
      this.soundFont.had(pieces.map(({ group }) => group));
    });
    // A failure is the caller's; the next call tries again.
    this.adding = next.catch(() => {});
    return next;
  }

  /** The size of the audio engine's WebAssembly memory (for tools/leve/measure-app.mjs, item L6i). */
  heapBytes(): Promise<number> {
    const node = this.node;
    if (!node) return Promise.resolve(0);
    return new Promise((resolve) => {
      this.heapAsked.push(resolve);
      node.port.postMessage({ type: 'LEVE_HEAP' });
    });
  }

  /** Stops the sound and lets the audio engine go: the engine it is linked to broke (item L4k), or nothing played for a
   *  while (item L5v). Closing the context ends its AudioWorklet, and with it the audio engine's WebAssembly memory
   *  (which never shrinks) and the sound font's buffer. */
  close(): void {
    if (this.node) {
      this.node.port.onmessage = null;
      this.node.disconnect();
    }
    this.node = null;
    this.analyser?.disconnect();
    this.analyser = null;
    for (const resolve of this.heapAsked.splice(0)) resolve(0);
    for (const done of this.partsAdded.values()) done(false);
    this.partsAdded.clear();
    void this.context.close().catch(() => {});
  }

  /** A MIDI output was opened or closed (item L5r): the audio engine sends what it plays only while one is open
   *  (webenginemidioutport.cpp, setMidiOutputConnected). */
  setMidiOutputOpen(open: boolean): void {
    this.node?.port.postMessage({ type: 'MIDI_OUTPUT_CONNECTED', connected: open });
  }

  /** Plays to an output, "" for the system's default (Preferences > Audio & MIDI > Audio device, item L3k). */
  setSink(sink: string): Promise<void> {
    return setContextSink(this.context, sink);
  }

  /** Before each "play": a context the browser suspended (a tab left in the background) plays again. */
  resume(): void {
    if (this.context.state !== 'running') void this.context.resume();
  }

  /** The loudest sample going out now, from 0 to 1 (for the browser test, and later the mixer's meters). */
  peak(): number {
    if (!this.node) return 0;
    if (!this.analyser) {
      this.analyser = this.context.createAnalyser();
      this.analyser.fftSize = 2048;
      this.node.connect(this.analyser);
    }
    const samples = new Float32Array(this.analyser.fftSize);
    this.analyser.getFloatTimeDomainData(samples);
    let peak = 0;
    for (const sample of samples) peak = Math.max(peak, Math.abs(sample));
    return peak;
  }
}
