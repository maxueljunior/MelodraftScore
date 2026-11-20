// The page's side of the engine worker: one promise per request.
import type { EngineRequest, EngineResponse, EngineResult, ExportProgressEvent, MetersEvent, PlayEvent } from './protocol';

type Body<T extends EngineRequest['type']> = Omit<Extract<EngineRequest, { type: T }>, 'id' | 'type'>;

/** Whether a request failed because the engine broke on it, and the worker started a clean one (item L4k). */
export const engineRestarted = (error: unknown): boolean => (error as { restarted?: boolean } | null)?.restarted === true;
/** What the importer said when the engine did not open a file ('' when nothing), or undefined for any other error. */
export const engineReadError = (error: unknown): string | undefined => {
  const readError = (error as { readError?: unknown } | null)?.readError;
  return typeof readError === 'string' ? readError : undefined;
};

export class EngineClient {
  private readonly worker = new Worker(new URL('./engine.worker.ts', import.meta.url), { type: 'module' });
  private readonly waiting = new Map<number, { resolve(value: unknown): void; reject(error: Error): void }>();
  private next = 1;
  /** Called when the worker says the playback state changed. */
  onPlay: ((event: PlayEvent) => void) | null = null;
  /** Called when the worker sends the mixer's meters. */
  onMeters: ((event: MetersEvent) => void) | null = null;
  /** Called while the audio engine writes an exported file. */
  onExportProgress: ((event: ExportProgressEvent) => void) | null = null;
  /** Called when the engine broke on a request and the worker started a clean one (item L4k), before the request
   *  fails: the new engine has no score open, and is not linked to the audio engine. */
  onRestart: (() => void) | null = null;

  constructor() {
    this.worker.onmessage = ({ data }: MessageEvent<EngineResponse | PlayEvent | MetersEvent | ExportProgressEvent>) => {
      if ('event' in data) {
        if (data.event === 'meters') this.onMeters?.(data);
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
        request.reject(Object.assign(new Error(data.error), { restarted: true }));
      } else {
        request.reject(Object.assign(new Error(data.error), data.readError !== undefined ? { readError: data.readError } : {}));
      }
    };
    this.worker.onerror = (event) => {
      const error = new Error(event.message || 'the engine stopped');
      for (const request of this.waiting.values()) request.reject(error);
      this.waiting.clear();
    };
  }

  request<T extends EngineRequest['type']>(type: T, body: Body<T>, transfer: Transferable[] = []): Promise<EngineResult[T]> {
    const id = this.next++;
    return new Promise<EngineResult[T]>((resolve, reject) => {
      this.waiting.set(id, { resolve: resolve as (value: unknown) => void, reject });
      this.worker.postMessage({ id, type, ...body } as EngineRequest, transfer);
    });
  }
}
