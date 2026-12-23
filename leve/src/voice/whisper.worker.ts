// Item L26b: the recognizer (whisper.ts) off the page's thread, with its model. The model comes from this app's own address the first
// time the voice is turned on, in parts (Cloudflare Pages takes files of up to 25 MiB), and stays in the browser's cache
// storage. The sound is worked on here and goes nowhere else.
import * as ort from 'onnxruntime-web/wasm';
import runtimeUrl from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import runtimeModule from 'onnxruntime-web/ort-wasm-simd-threaded.mjs?url&no-inline';
import type { VoiceLang } from './grammar';
import pieces from './pieces.json';
import { Whisper, type Heard, type Pieces, type Vocabulary } from './whisper';

export type VoiceSize = 'small' | 'base';

/** voice/<size>/index.json, made by tools/leve/voz/cortar_modelo.mjs. */
export interface ModelIndex {
  heads: number;
  /** The name of what is kept in the browser: another model is another name. */
  version: string;
  size: number;
  encoder: { file: string; size: number }[];
  decoder: { file: string; size: number }[];
}

export type ToWorker =
  | { type: 'load'; base: string; size: VoiceSize }
  | { type: 'hear'; id: number; sound: Float32Array; lang: VoiceLang }
  | { type: 'cancel'; id: number };
export type FromWorker =
  /** `kept`: all of it so far was already in the browser. */
  | { type: 'progress'; loaded: number; size: number; kept: boolean }
  | { type: 'opening' }
  | { type: 'ready'; threads: number }
  | { type: 'heard'; id: number; heard: Heard | null }
  | { type: 'failed'; message: string; offline: boolean };

export const CACHE = 'melodraft-voice';

const post = (message: FromWorker): void => self.postMessage(message);
let whisper: Whisper | null = null;
const cancelled = new Set<number>();
let line: Promise<void> = Promise.resolve();

async function load(base: string, size: VoiceSize): Promise<void> {
  const at = `${base}voice/${size}/`;
  // (no storage in a private window of some browsers: the model is then downloaded at each visit)
  const store = await caches.open(CACHE).catch(() => null);
  const cached = await store?.match(`${at}index.json`);
  const fresh = await fetch(`${at}index.json`, { cache: 'no-cache' }).catch(() => null);
  const answer = fresh?.ok ? fresh : cached;
  if (!answer) throw new Error(`index.json: ${fresh?.status ?? 'offline'}`);
  if (answer === fresh) await store?.put(`${at}index.json`, fresh.clone()).catch(() => {});
  const index = (await answer.json()) as ModelIndex;

  let loaded = 0;
  let told = 0;
  let allKept = true;
  const count = (bytes: number): void => {
    loaded += bytes;
    if (performance.now() - told < 80 && loaded < index.size) return;
    told = performance.now();
    post({ type: 'progress', loaded, size: index.size, kept: allKept });
  };
  const part = async (file: string, into: Uint8Array): Promise<void> => {
    const url = `${at}${file}?v=${index.version}`;
    const kept = await store?.match(url);
    if (kept) {
      into.set(new Uint8Array(await kept.arrayBuffer()));
      count(into.length);
      return;
    }
    const response = await fetch(url);
    if (!response.ok || !response.body) throw new Error(`${file}: ${response.status}`);
    allKept = false;
    let filled = 0;
    for (const reader = response.body.getReader(); ; ) {
      const { done, value } = await reader.read();
      if (done) break;
      if (filled + value.length > into.length) throw new Error(`${file}: too long`);
      into.set(value, filled);
      filled += value.length;
      count(value.length);
    }
    if (filled !== into.length) throw new Error(`${file}: cut short`);
    // (a full disk: the model works all the same, and is downloaded again next time)
    await store?.put(url, new Response(into.slice() as Uint8Array<ArrayBuffer>)).catch(() => {});
  };
  const whole = async (parts: ModelIndex['encoder']): Promise<Uint8Array> => {
    const bytes = new Uint8Array(parts.reduce((sum, one) => sum + one.size, 0));
    let from = 0;
    for (const one of parts) {
      await part(one.file, bytes.subarray(from, from + one.size));
      from += one.size;
    }
    return bytes;
  };

  ort.env.wasm.wasmPaths = { wasm: new URL(runtimeUrl, self.location.href).href, mjs: new URL(runtimeModule, self.location.href).href };
  // More than one thread needs a page that the browser keeps apart from others (Document-Isolation-Policy in _headers); one of the
  // processor's cores is left for the page and the score
  const threads = self.crossOriginIsolated ? Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1)) : 1;
  ort.env.wasm.numThreads = threads;
  ort.env.logLevel = 'error';
  const open = async (bytes: Uint8Array): Promise<ort.InferenceSession> => ort.InferenceSession.create(bytes, { executionProviders: ['wasm'], logSeverityLevel: 3 });
  const vocabulary = (await (await fetch(`${at}vocabulary.json?v=${index.version}`)).json()) as Vocabulary;
  const encoderBytes = await whole(index.encoder);
  const decoderBytes = await whole(index.decoder);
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
  line = line.then(async () => {
    try {
      if (data.type === 'load') await load(data.base, data.size);
      else {
        const { id, sound, lang } = data;
        // (that it is not wanted any more may have been said while the one before was worked on)
        await new Promise((resolve) => setTimeout(resolve));
        const heard = whisper && !cancelled.has(id) ? await whisper.hear(sound, lang, { stop: () => cancelled.has(id) }) : null;
        post({ type: 'heard', id, heard: cancelled.delete(id) ? null : heard });
      }
    } catch (error) {
      post({ type: 'failed', message: error instanceof Error ? error.message : String(error), offline: !navigator.onLine });
    }
  });
};
