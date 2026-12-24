/// <reference lib="webworker" />
// The script the engine's worker starts with (item L19): it only takes engine.worker.ts, as a file apart. What the worker
// downloads later (a plugin's window, the PDF, the SVG images…) shares code with engine.worker.ts and imports its file;
// Safari runs the script a worker started with again when something imports it, and that second copy, with no engine and no
// score, took the page's messages over: after a plugin's window, every request answered "no score is open".
import type { MissingEvent } from './protocol';

const early: MessageEvent[] = [];
const scope = self as unknown as DedicatedWorkerGlobalScope;
// (what the page sends before that file is here waits)
const wait = (event: MessageEvent) => void early.push(event);
scope.onmessage = wait;
import('./engine.worker').then(
  () => {
    for (const event of early) scope.onmessage?.(event);
  },
  (error: unknown) => {
    // Item L29: a script that did not come is a TypeError, before any of it ran: the page starts another worker, as this one
    // would not ask for it again (engineClient.ts). Anything else is an error of the worker, which the page hears.
    if (error instanceof TypeError && scope.onmessage === wait) scope.postMessage({ event: 'missing' } satisfies MissingEvent);
    else setTimeout(() => { throw error; });
  },
);
