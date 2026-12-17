// The page's side of the engine worker: one promise per request.
import { svgPixels } from './draw';
import type { EngineRequest, EngineResponse, EngineResult, ExportProgressEvent, MetersEvent, PlayEvent, RasterizedMessage, RasterizeEvent } from './protocol';

type Body<T extends EngineRequest['type']> = Omit<Extract<EngineRequest, { type: T }>, 'id' | 'type'>;

/** Whether a request failed because the engine broke on it, and the worker started a clean one (item L4k), or because
 *  the user cancelled it and a new worker took the old one's place (item L4q). */
export const engineRestarted = (error: unknown): boolean => (error as { restarted?: boolean } | null)?.restarted === true;
/** Whether the engine broke on a request because a download it waited for failed (item L4o). */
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

export class EngineClient {
  private worker: Worker;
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

  constructor() {
    this.worker = this.start();
  }

  private start(): Worker {
    const worker = new Worker(new URL('./engineStart.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }: MessageEvent<EngineResponse | PlayEvent | MetersEvent | ExportProgressEvent | RasterizeEvent>) => {
      if (worker !== this.worker) return;
      if ('event' in data) {
        if (data.event === 'rasterize') {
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
      const request = this.waiting.get(data.id);
      if (!request) return;
      this.waiting.delete(data.id);
      if (data.ok) {
        request.resolve(data.result);
      } else if (data.restarted) {
        this.onRestart?.();
        request.reject(Object.assign(new Error(data.error), { restarted: true }, data.download ? { download: true } : {}));
      } else {
        request.reject(Object.assign(new Error(data.error), data.readError !== undefined ? { readError: data.readError, readCode: data.readCode ?? 0 } : {}));
      }
    };
    worker.onerror = (event) => {
      if (worker !== this.worker) return;
      const error = new Error(event.message || 'the engine stopped');
      for (const request of this.waiting.values()) request.reject(error);
      this.waiting.clear();
    };
    return worker;
  }

  request<T extends EngineRequest['type']>(type: T, body: Body<T>, transfer: Transferable[] = []): Promise<EngineResult[T]> {
    const id = this.next++;
    const message = { id, type, ...body } as EngineRequest;
    const setting = settingOf(message);
    if (setting) this.settings.set(setting, message);
    return new Promise<EngineResult[T]>((resolve, reject) => {
      this.waiting.set(id, { resolve: resolve as (value: unknown) => void, reject });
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
    this.worker = this.start();
    let ready: Promise<unknown> = Promise.resolve();
    for (const setting of this.settings.values()) {
      const id = this.next++;
      // Only the start's answer matters: the settings' are the engine's state, which the page asks for when it needs.
      if (setting.type === 'init') ready = new Promise((resolve, reject) => this.waiting.set(id, { resolve, reject }));
      this.worker.postMessage({ ...setting, id });
    }
    this.onRestart?.();
    for (const request of waiting) request.reject(Object.assign(new Error('cancelled'), { restarted: true, cancelled: true }));
    return ready;
  }
}
