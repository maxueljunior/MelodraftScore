// "What do you want to do?" (item L48): the small model (askModel.ts) away from the page, so typing stays smooth. It
// downloads the model's file once, from the app's own address (the browser keeps it: its name has its content's hash), and
// then answers phrases. No phrase leaves the device: this worker sends nothing but that one download's request.
import { again, fetchOnce } from '../fetchAgain';
import { AskModel } from './askModel';
import type { Guess } from './askMix';
import { modelUrl } from './askModelUrl';

export type AskQuestion = { id: number; text: string };
export type AskReply =
  | { type: 'progress'; part: number }
  | { type: 'ready' }
  | { type: 'failed'; message: string }
  | { type: 'guess'; id: number; guess: Guess; ms: number };

const tell = (reply: AskReply) => postMessage(reply);

/** The file's bytes, telling how much has come */
async function read(response: Response): Promise<Blob> {
  const total = Number(response.headers.get('content-length'));
  // (an answer compressed on the way says another length: then no part is told)
  if (!response.body || !total || response.headers.get('content-encoding')) return response.blob();
  const reader = response.body.getReader();
  const parts: Uint8Array<ArrayBuffer>[] = [];
  let have = 0;
  let told = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    have += value.length;
    const part = Math.min(100, Math.floor((have / total) * 100));
    if (part > told) tell({ type: 'progress', part: (told = part) });
  }
  return new Blob(parts);
}

// (its name is the app's language: askAi.ts)
const model = again(() => fetchOnce(modelUrl(self.name), read)).then((file) => AskModel.from(file));
model.then(
  () => tell({ type: 'ready' }),
  (error: unknown) => tell({ type: 'failed', message: String(error) }),
);

addEventListener('message', (event: MessageEvent<AskQuestion>) => {
  const { id, text } = event.data;
  void model.then((m) => {
    const from = performance.now();
    const guess = m.guess(text);
    tell({ type: 'guess', id, guess, ms: performance.now() - from });
  }, () => {});
});
