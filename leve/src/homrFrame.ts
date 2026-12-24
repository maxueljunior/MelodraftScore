// File > Convert file…, a PDF or images on this computer (item L23a4 of docs/LEVE.md): the page homr.html, which the app
// puts in a hidden frame (homrHere.ts). It is cross-origin isolated on its own, which the models need for more than one
// thread (Document-Isolation-Policy in the frame; COOP and COEP when opened by itself): the app's own isolation (item L26b,
// public/_headers) does not reach a frame, and COOP would cut the link between the two windows of the move. It only passes
// the app's request to homr.worker.ts and the worker's answers back, and says first whether it is isolated.
import type { HomrAnswer, HomrRequest } from './homrTypes';

/** What the frame says to the app. */
export type FrameAnswer = { type: 'ready'; isolated: boolean; cores: number } | { type: 'pong' } | HomrAnswer;
/** What the app says to the frame. */
export type FrameRequest = { type: 'convert'; request: HomrRequest } | { type: 'cancel' } | { type: 'ping' };

let worker: Worker | null = null;
const tell = (answer: FrameAnswer) => parent.postMessage(answer, location.origin);

addEventListener('message', (event: MessageEvent<FrameRequest>) => {
  if (event.origin !== location.origin || event.source !== parent) return;
  const message = event.data;
  if (message.type === 'ping') {
    tell({ type: 'pong' });
    return;
  }
  if (message.type === 'cancel') {
    worker?.terminate();
    worker = null;
    return;
  }
  if (message.type !== 'convert' || worker) return;
  worker = new Worker(new URL('./homr.worker.ts', import.meta.url), { type: 'module', name: 'homr' });
  worker.onmessage = (answer: MessageEvent<HomrAnswer>) => {
    tell(answer.data);
    if (answer.data.type === 'done' || answer.data.type === 'error') {
      worker?.terminate();
      worker = null;
    }
  };
  worker.onerror = (error) => {
    tell({ type: 'error', code: 'broke', message: error.message || 'the converter did not start' });
    worker?.terminate();
    worker = null;
  };
  const { request } = message;
  worker.postMessage(request, request.files.map((f) => f.bytes));
});

if (parent !== window) tell({ type: 'ready', isolated: globalThis.crossOriginIsolated === true, cores: navigator.hardwareConcurrency || 1 });
