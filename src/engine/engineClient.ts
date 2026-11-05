import type { EngineRequest, EngineResponse, LoadInput, LoadedScore } from './protocol';

type Pending = { resolve: (value: LoadedScore | string) => void; reject: (reason: Error) => void };
type WithoutId<T> = T extends unknown ? Omit<T, 'id'> : never;

export class EngineClient {
  private readonly worker = new Worker(new URL('./engine.worker.ts', import.meta.url), { type: 'module' });
  private readonly pending = new Map<number, Pending>();
  private nextId = 1;

  constructor() {
    this.worker.onmessage = (event: MessageEvent<EngineResponse>) => {
      const response = event.data;
      const pending = this.pending.get(response.id);
      if (!pending) return;
      this.pending.delete(response.id);
      if (response.ok) pending.resolve(response.result);
      else pending.reject(new Error(response.error));
    };
    this.worker.onerror = (event) => {
      for (const pending of this.pending.values()) pending.reject(new Error(event.message || 'The score engine failed to start.'));
      this.pending.clear();
    };
  }

  private send(request: WithoutId<EngineRequest>): Promise<LoadedScore | string> {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.worker.postMessage({ ...request, id } as EngineRequest);
    });
  }

  load(input: LoadInput): Promise<LoadedScore> {
    return this.send({ type: 'load', input }) as Promise<LoadedScore>;
  }

  renderPage(page: number): Promise<string> {
    return this.send({ type: 'render', page }) as Promise<string>;
  }
}
