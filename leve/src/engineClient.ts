// The page's side of the engine worker: one promise per request.
import { svgPixels } from './draw';
import type { EngineRequest, EngineResponse, EngineResult, ExportProgressEvent, MetersEvent, MissingEvent, PlayEvent, RasterizedMessage, RasterizeEvent } from './protocol';

type Body<T extends EngineRequest['type']> = Omit<Extract<EngineRequest, { type: T }>, 'id' | 'type'>;

/** Whether a request failed because the engine broke on it, and the worker started a clean one (item L4k), or because
 *  the user cancelled it and a new worker took the old one's place (item L4q). */
export const engineRestarted = (error: unknown): boolean => (error as { restarted?: boolean } | null)?.restarted === true;
/** Whether a request failed because a download it needed did not come: the engine broke on it, half way (item L4o), or the
 *  worker did not have what it needed to begin (item L29). */
export const engineDownloadFailed = (error: unknown): boolean => (error as { download?: boolean } | null)?.download === true;
/** Whether a request failed because the user cancelled it: the worker was stopped in the middle (item L4q). */
export const engineCancelled = (error: unknown): boolean => (error as { cancelled?: boolean } | null)?.cancelled === true;
/** What the importer or the reader of .mscz files said when the engine did not open a file ('' when nothing), and its
 *  code (engravingerrors.h's Err, item L4o3), or undefined for any other error. */
export const engineReadError = (error: unknown): ReadError | undefined => {
  const { readError, readCode } = (error ?? {}) as { readError?: unknown; readCode?: unknown };
  return typeof readError === 'string' ? { text: readError, code: typeof readCode === 'number' ? readCode : 0 } : undefined;
};
export type ReadError = { text: string; code: number };

/** The requests a new worker needs again to be like the one it replaces (item L4q), by what they set: how the page
 *  started the engine, the app's playback settings, the mixer's meters and the instruments' names in the app's
 *  language (item L5l12), and the status bar's texts (item L5j2). The last of each is kept. */
function settingOf(request: EngineRequest): string | null {
  if (request.type === 'init' || request.type === 'mixerMeters' || request.type === 'instrumentTexts' || request.type === 'statusTexts') return request.type;
  if (request.type === 'playCommand' && (request.command === 'settings' || request.command === 'soundfont-lowpass')) return `play:${request.command}`;
  return null;
}

/** Item L29: the waits before each new worker, in milliseconds, while the files the engine starts with do not come: three
 *  minutes in all, longer than a publishing was seen to take to be everywhere (guard.ts). */
const START_AGAIN_MS = [500, 1000, 2000, 4000, 8000, 10_000, 15_000, 15_000, 20_000, 20_000, 25_000, 30_000, 30_000];

export class EngineClient {
  private worker!: Worker;
  /** What was asked for before the engine started, in order: the worker gets it once it has (null then). */
  private held: [EngineRequest, Transferable[]][] | null = [];
  /** The request the engine starts with, and how many workers in a row did not have what it needs. */
  private first: EngineRequest | null = null;
  private tries = 0;
  /** onStart said that the engine is late, or did not come. */
  private late = false;
  private readonly waiting = new Map<number, { resolve(value: unknown): void; reject(error: Error): void }>();
  private readonly settings = new Map<string, EngineRequest>();
  private next = 1;
  /** Called when the worker says the playback state changed. */
  onPlay: ((event: PlayEvent) => void) | null = null;
  /** Called when the worker sends the mixer's meters. */
  onMeters: ((event: MetersEvent) => void) | null = null;
  /** Called while the audio engine writes an exported file. */
  onExportProgress: ((event: ExportProgressEvent) => void) | null = null;
  /** Called when the engine broke on a request and the worker started a clean one (item L4k), or when a new worker
   *  took the old one's place (item L4q), before the request fails: the new engine has no score open, and is not
   *  linked to the audio engine. */
  onRestart: (() => void) | null = null;
  /** Item L29: called when the files the engine starts with do not come and are asked for again ('waiting'), when they did
   *  not come after every wait ('missing'; begin() asks for them again), and when the engine started after that ('here'). */
  onStart: ((what: 'waiting' | 'missing' | 'here') => void) | null = null;
  /** Item L29: called when a file the engine, or the worker, needed later did not come, before the request fails. */
  onMissing: (() => void) | null = null;

  constructor() {
    this.start();
  }

  private start(): void {
    const worker = new Worker(new URL('./engineStart.worker.ts', import.meta.url), { type: 'module' });
    this.worker = worker;
    worker.onmessage = ({ data }: MessageEvent<EngineResponse | PlayEvent | MetersEvent | ExportProgressEvent | RasterizeEvent | MissingEvent>) => {
      if (worker !== this.worker) return;
      if ('event' in data) {
        if (data.event === 'missing') this.startLater();
        else if (data.event === 'rasterize') {
          // An SVG image of a PDF the worker writes (item L4r): only the page can decode it.
          void svgPixels(data.bytes, data.width, data.height).catch(() => null).then((rgba) => {
            const answer: RasterizedMessage = { type: 'rasterized', raster: data.raster, rgba };
            worker.postMessage(answer, rgba ? [rgba.buffer] : []);
          });
        } else if (data.event === 'meters') this.onMeters?.(data);
        else if (data.event === 'exportProgress') this.onExportProgress?.(data);
        else this.onPlay?.(data);
        return;
      }
      if (data.id === this.first?.id && this.held) {
        if (!data.ok && data.missing) {
          this.startLater();
          return;
        }
        for (const [message, transfer] of this.held) worker.postMessage(message, transfer);
        this.held = null;
        this.tries = 0;
        if (this.late) this.onStart?.('here');
        this.late = false;
      }
      const request = this.waiting.get(data.id);
      if (!request) return;
      this.waiting.delete(data.id);
      if (!data.ok && (data.missing || data.download)) this.onMissing?.();
      if (data.ok) {
        request.resolve(data.result);
      } else if (data.restarted) {
        this.onRestart?.();
        request.reject(Object.assign(new Error(data.error), { restarted: true }, data.download ? { download: true } : {}));
      } else {
        request.reject(Object.assign(new Error(data.error), data.missing ? { download: true } : {}, data.readError !== undefined ? { readError: data.readError, readCode: data.readCode ?? 0 } : {}));
      }
    };
    worker.onerror = (event) => {
      if (worker !== this.worker) return;
      // (item L29: with nothing to say, the worker's own script did not come)
      if (this.held && !event.message) {
        this.startLater();
        return;
      }
      const error = new Error(event.message || 'the engine stopped');
      for (const request of this.waiting.values()) request.reject(error);
      this.waiting.clear();
    };
  }

  /** Item L29: a file the engine starts with did not come. A worker does not ask again for a script that failed in it (Safari
   *  never, Chrome and Firefox only since version 156 and 155), so another one starts after a wait, with the same first
   *  request; what came is in the browser's cache. */
  private startLater(): void {
    const worker = this.worker;
    worker.terminate();
    worker.onmessage = worker.onerror = null;
    const wait = START_AGAIN_MS[this.tries];
    this.tries += 1;
    this.late = true;
    if (wait === undefined) {
      this.tries = 0;
      this.onStart?.('missing');
      return;
    }
    this.onStart?.('waiting');
    setTimeout(() => {
      if (worker === this.worker) this.begin();
    }, wait);
  }

  /** Starts a worker, with the request the engine starts with: again after onStart said 'missing', too. */
  begin(): void {
    this.start();
    if (this.first) this.worker.postMessage(this.first);
  }

  request<T extends EngineRequest['type']>(type: T, body: Body<T>, transfer: Transferable[] = []): Promise<EngineResult[T]> {
    const id = this.next++;
    const message = { id, type, ...body } as EngineRequest;
    const setting = settingOf(message);
    if (setting) this.settings.set(setting, message);
    return new Promise<EngineResult[T]>((resolve, reject) => {
      this.waiting.set(id, { resolve: resolve as (value: unknown) => void, reject });
      if (type === 'init') this.first = message;
      else if (this.held) {
        this.held.push([message, transfer]);
        return;
      }
      this.worker.postMessage(message, transfer);
    });
  }

  /** Stops the worker at once and starts a new one in its place (item L4q). A call into the engine can never end (a
   *  file MuseScore's own importer loops on forever, as the desktop app does: item L4p), and the worker cannot be
   *  reached while it runs; only stopping it frees the page. The new worker starts the engine as the page started the
   *  first, with the same settings; what it downloads comes from the browser's cache. The requests waiting fail as
   *  cancelled. Resolves when the new engine is ready. */
  replace(): Promise<unknown> {
    this.worker.terminate();
    const waiting = [...this.waiting.values()];
    this.waiting.clear();
    this.tries = 0;
    this.held = [];
    let ready: Promise<unknown> = Promise.resolve();
    for (const setting of this.settings.values()) {
      const message = { ...setting, id: this.next++ };
      // Only the start's answer matters: the settings' are the engine's state, which the page asks for when it needs.
      if (setting.type === 'init') {
        this.first = message;
        ready = new Promise((resolve, reject) => this.waiting.set(message.id, { resolve, reject }));
      } else this.held.push([message, []]);
    }
    this.begin();
    this.onRestart?.();
    for (const request of waiting) request.reject(Object.assign(new Error('cancelled'), { restarted: true, cancelled: true }));
    return ready;
  }
}
