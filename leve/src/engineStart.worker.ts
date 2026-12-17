/// <reference lib="webworker" />
// The script the engine's worker starts with (item L19): it only takes engine.worker.ts, as a file apart. What the worker
// downloads later (a plugin's window, the PDF, the SVG images…) shares code with engine.worker.ts and imports its file;
// Safari runs the script a worker started with again when something imports it, and that second copy, with no engine and no
// score, took the page's messages over: after a plugin's window, every request answered "no score is open".
const early: MessageEvent[] = [];
const scope = self as unknown as DedicatedWorkerGlobalScope;
// (what the page sends before that file is here waits)
scope.onmessage = (event) => void early.push(event);
import('./engine.worker').then(
  () => {
    for (const event of early) scope.onmessage?.(event);
  },
  // (an error of the worker, which the page hears: engineClient.ts)
  (error: unknown) => setTimeout(() => { throw error; }),
);
