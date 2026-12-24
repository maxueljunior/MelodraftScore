// Item L26b: the recognizer (whisper.ts) off the page's thread, with its model. The model comes from this app's own address the first
// time the voice is turned on, in parts (Cloudflare Pages takes files of up to 25 MiB), and stays in the browser's cache
// storage. The sound is worked on here and goes nowhere else.
import * as ort from 'onnxruntime-web/wasm';
import runtimeUrl from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import runtimeModule from 'onnxruntime-web/ort-wasm-simd-threaded.mjs?url&no-inline';
import type { VoiceLang } from './grammar';
import pieces from './pieces.json';
import { CACHE } from './store';
import { Whisper, type Heard, type Pieces, type Vocabulary } from './whisper';

export type VoiceSize = 'small' | 'base';

/** voice/<size>/index.json, made by tools/leve/voz/cortar_modelo.mjs. */
export interface ModelIndex {
  heads: number;
  /** The name of what is kept in the browser: another model is another name. */
  version: string;
  /** Bytes to download. */
  size: number;
  encoder: ModelPart[];
  decoder: ModelPart[];
}
/** `packed`: how many bytes come down for its `size`. */
interface ModelPart {
  file: string;
  size: number;
  packed: number;
}

export type ToWorker =
  /** Two recognizers may work together: the light one gives `drafts` of each phrase to the full one, through this. */
  | { type: 'load'; base: string; size: VoiceSize; drafts?: { port: MessagePort; gives: boolean } }
  /** `played`: the names of the instruments in the score; `drafted`: the light one was asked for the same phrase; `sketch`: it is still being said, and what comes after matters more. */
  | { type: 'hear'; id: number; sound: Float32Array; lang: VoiceLang; played: string[]; drafted?: boolean; sketch?: boolean }
  | { type: 'cancel'; id: number };
export type FromWorker =
  /** `kept`: all of it so far was already in the browser. */
  | { type: 'progress'; loaded: number; size: number; kept: boolean }
  | { type: 'opening' }
  | { type: 'ready'; threads: number }
  | { type: 'heard'; id: number; heard: Heard | null; sketch?: boolean }
  | { type: 'failed'; message: string; offline: boolean };

/** The smallest program with a sum that only Relaxed SIMD has: a browser takes it or not (the one onnxruntime-web asks with). */
const RELAXED = new Uint8Array([
  0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 19, 1, 17, 0, 65, 1, 253, 15, 65, 2, 253, 15, 65, 3, 253, 15, 253, 147, 2, 11,
]);

const post = (message: FromWorker): void => self.postMessage(message);
let whisper: Whisper | null = null;
const cancelled = new Set<number>();
/** Where the drafts go to, in the light recognizer; in the full one, those that came, by phrase, and who waits for them. */
let gives: MessagePort | null = null;
const came = new Map<number, number[][]>();
let wanted: ((id: number) => void) | null = null;
/** Milliseconds: a draft later than this after the sound was heard is not waited for. */
const PATIENCE = 1200;
/** How many phrases were asked for, sketches apart: a sketch gives way to one. */
let phrases = 0;
let sketches = 0;

/** The drafts of a phrase, when the light one is done with it. */
function draftsOf(id: number): Promise<number[][]> {
  return new Promise((resolve) => {
    const done = (drafts: number[][]): void => {
      wanted = null;
      clearTimeout(late);
      for (const one of came.keys()) if (one <= id) came.delete(one);
      resolve(drafts);
    };
    const late = setTimeout(() => done([]), PATIENCE);
    wanted = (one) => {
      if (one === id) done(came.get(id)!);
    };
    if (came.has(id)) wanted(id);
  });
}
let line: Promise<void> = Promise.resolve();

async function load(base: string, size: VoiceSize, drafts?: { port: MessagePort; gives: boolean }): Promise<void> {
  if (drafts?.gives) gives = drafts.port;
  else if (drafts)
    drafts.port.onmessage = ({ data }: MessageEvent<{ id: number; drafts: number[][] }>) => {
      came.set(data.id, data.drafts);
      wanted?.(data.id);
    };
  const at = `${base}voice/${size}/`;
  // (no storage in a private window of some browsers: the model is then downloaded at each visit)
  const store = await caches.open(CACHE).catch(() => null);
  /** What a folder has now or, with no network, had the last time. */
  const read = async (url: string): Promise<unknown> => {
    const cached = await store?.match(url);
    const fresh = await fetch(url, { cache: 'no-cache' }).catch(() => null);
    const answer = fresh?.ok ? fresh : cached;
    if (!answer) throw new Error(`index.json: ${fresh?.status ?? 'offline'}`);
    const copy = answer.clone();
    const index: unknown = await answer.json();
    if (answer === fresh) await store?.put(url, copy).catch(() => {});
    return index;
  };
  const index = (await read(`${at}index.json`)) as ModelIndex;

  let loaded = 0;
  let told = 0;
  let allKept = true;
  const count = (bytes: number): void => {
    loaded += bytes;
    if (performance.now() - told < 80 && loaded < index.size) return;
    told = performance.now();
    post({ type: 'progress', loaded, size: index.size, kept: allKept });
  };
  const part = async ({ file, packed }: ModelPart, into: Uint8Array): Promise<void> => {
    const url = `${at}${file}?v=${index.version}`;
    const kept = await store?.match(url);
    if (kept) {
      into.set(new Uint8Array(await kept.arrayBuffer()));
      count(packed);
      return;
    }
    // (kept here, and not a second time in the browser's own cache)
    const response = await fetch(url, { cache: store ? 'no-store' : 'default' });
    if (!response.ok || !response.body) throw new Error(`${file}: ${response.status}`);
    allKept = false;
    let filled = 0;
    const counted = new TransformStream<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>>({
      transform: (bytes, to) => {
        count(bytes.length);
        to.enqueue(bytes);
      },
    });
    const plain = response.body.pipeThrough(counted).pipeThrough(new DecompressionStream('gzip'));
    for (const reader = plain.getReader(); ; ) {
      const { done, value } = await reader.read();
      if (done) break;
      if (filled + value.length > into.length) throw new Error(`${file}: too long`);
      into.set(value, filled);
      filled += value.length;
    }
    if (filled !== into.length) throw new Error(`${file}: cut short`);
    // (a full disk: the model works all the same, and is downloaded again next time)
    await store?.put(url, new Response(into.slice() as Uint8Array<ArrayBuffer>)).catch(() => {});
  };
  const whole = async (parts: ModelIndex['encoder']): Promise<Uint8Array> => {
    const bytes = new Uint8Array(parts.reduce((sum, one) => sum + one.size, 0));
    let from = 0;
    for (const one of parts) {
      await part(one, bytes.subarray(from, from + one.size));
      from += one.size;
    }
    return bytes;
  };

  // The runtime built with Relaxed SIMD (tools/leve/voz/montar_ort.sh), a third faster on newer processors, where the browser takes it and
  // it was built; the package's own everywhere else
  const faster = WebAssembly.validate(RELAXED) && ((await read(`${base}voice/ort/index.json`).catch(() => null)) as { version: string } | null);
  const runtime = (kind: 'wasm' | 'mjs', own: string): string => new URL(faster ? `${base}voice/ort/ort-wasm-relaxedsimd-threaded.${kind}?v=${faster.version}` : own, self.location.href).href;
  ort.env.wasm.wasmPaths = { wasm: runtime('wasm', runtimeUrl), mjs: runtime('mjs', runtimeModule) };
  // More than one thread needs a page that the browser keeps apart from others (Document-Isolation-Policy in _headers); one of the
  // processor's cores is left for the page and the score, and the light recognizer needs its own
  const cores = self.crossOriginIsolated ? Math.max(1, (navigator.hardwareConcurrency || 2) - 1) : 1;
  const light = cores >= 6 ? 2 : 1;
  const threads = drafts?.gives ? Math.min(cores, light) : Math.max(1, Math.min(4, drafts ? cores - light : cores));
  ort.env.wasm.numThreads = threads;
  ort.env.logLevel = 'error';
  const open = async (bytes: Uint8Array): Promise<ort.InferenceSession> => ort.InferenceSession.create(bytes, { executionProviders: ['wasm'], logSeverityLevel: 3 });
  const vocabulary = (await (await fetch(`${at}vocabulary.json?v=${index.version}`)).json()) as Vocabulary;
  const encoderBytes = await whole(index.encoder);
  const decoderBytes = await whole(index.decoder);
  // (an older model takes as much room as this one)
  for (const { url } of (await store?.keys().catch(() => [])) ?? []) if (url.startsWith(at) && url.includes('?v=') && !url.endsWith(`?v=${index.version}`)) await store?.delete(url);
  post({ type: 'opening' });
  const encoder = await open(encoderBytes);
  const decoder = await open(decoderBytes);
  whisper = new Whisper(ort as unknown as ConstructorParameters<typeof Whisper>[0], encoder as never, decoder as never, index.heads, vocabulary, pieces as unknown as Pieces);
  // The first time is the slowest, while the browser still works its code out: on silence, before anyone waits
  await whisper.hear(new Float32Array(16000), 'pt', { beams: 1 });
  post({ type: 'ready', threads });
}

self.onmessage = ({ data }: MessageEvent<ToWorker>) => {
  if (data.type === 'cancel') {
    cancelled.add(data.id);
    return;
  }
  if (data.type === 'hear') {
    if (data.sketch) sketches += 1;
    else phrases += 1;
  }
  const asked = phrases;
  const drawn = sketches;
  line = line.then(async () => {
    try {
      if (data.type === 'load') await load(data.base, data.size, data.drafts);
      else {
        const { id, sound, lang, played, drafted, sketch } = data;
        // (that it is not wanted any more may have been said while the one before was worked on)
        await new Promise((resolve) => setTimeout(resolve));
        const stop = (): boolean => (sketch ? phrases > asked : cancelled.has(id));
        const heard = whisper && !stop() && !(sketch && drawn !== sketches) ? await whisper.hear(sound, lang, { stop, played, drafts: drafted ? draftsOf(id) : [] }) : null;
        if (!sketch) gives?.postMessage({ id, drafts: heard?.drafts ?? [] });
        post({ type: 'heard', id, sketch, heard: !sketch && cancelled.delete(id) ? null : heard });
      }
    } catch (error) {
      post({ type: 'failed', message: error instanceof Error ? error.message : String(error), offline: !navigator.onLine });
    }
  });
};
