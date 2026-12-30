// File > Convert file…, a PDF or images converted on this computer (item L23a4 of docs/LEVE.md), by homr whole in the
// browser (homr.worker.ts), in a hidden frame of its own that is cross-origin isolated (homr.html, homrFrame.ts). The
// first time it downloads about 100 MB (homr/, with Brotli), kept after that. Only where it can: JavaScript Promise
// Integration (Chrome and Edge 137 or newer), a computer, and memory for it (it takes 1.4 to 1.7 GB, L23a3); the
// service converts everywhere else (convertRules.ts's whereToConvert decides between the two).
import { HOMR_CACHE, type HomrAnswer, type HomrRequest } from './homrTypes';
import type { FrameAnswer, FrameRequest } from './homrFrame';

/** Whether this browser can convert here: JSPI, a computer (a mouse, not a phone), and at least 4 GB where it says. Only
 *  Chromium (its userAgentData): Firefox with JSPI has no Document-Isolation-Policy, so its frame would get one thread
 *  and take about twice as long, which the choice does not count (item L23a4). */
export function canConvertHere(): boolean {
  if (typeof (WebAssembly as unknown as { Suspending?: unknown }).Suspending !== 'function') return false;
  const ua = (navigator as Navigator & { userAgentData?: { mobile?: boolean } }).userAgentData;
  if (!ua || ua.mobile || !matchMedia('(any-pointer: fine)').matches) return false;
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  return memory === undefined || memory >= 4;
}

/** The frame is asked this often whether it is there, and given up after this many questions with no answer. */
const PING_MS = 10_000;
const PINGS_LOST = 3;

const homrUrl = (path: string) => new URL(`homr/${path}`, document.baseURI).href;

/** What homr/ still has to download (bytes as stored; 0 once kept), or null when the site does not have it. */
export async function homrMissing(): Promise<number | null> {
  let manifest: { files: Record<string, { bytes: number; hash: string }> };
  try {
    const response = await fetch(homrUrl('files.json'), { cache: 'no-cache' });
    if (!response.ok) return null;
    manifest = await response.json();
  } catch {
    return null;
  }
  let missing = 0;
  const cache = await caches.open(HOMR_CACHE).catch(() => null);
  for (const [path, { bytes, hash }] of Object.entries(manifest.files)) {
    if (!(await cache?.match(`${homrUrl(path)}?v=${hash}`))) missing += bytes;
  }
  return missing;
}

/** A conversion here: `done` gives the MusicXML, `answer` is called with each step, `cancel` stops it. */
export interface HereRun {
  done: Promise<string>;
  cancel(): void;
}

/** A failed conversion here, with the service's error code for the same case. */
export class HereError extends Error {
  readonly code: Extract<HomrAnswer, { type: 'error' }>['code'];
  readonly pages?: number;
  constructor(code: HereError['code'], message: string, pages?: number) {
    super(message);
    this.code = code;
    this.pages = pages;
  }
}

export function convertHereWithHomr(files: File[], kind: HomrRequest['kind'], maxPages: number, answer: (step: HomrAnswer) => void, times?: string, score?: string): HereRun {
  const frame = document.createElement('iframe');
  frame.src = homrUrl('../homr.html');
  frame.hidden = true;
  frame.setAttribute('aria-hidden', 'true');
  frame.tabIndex = -1;
  let stop: (error: Error) => void = () => {};
  const end = () => {
    clearTimeout(waiting);
    clearInterval(asking);
    removeEventListener('message', listen);
    frame.remove();
  };
  const listen = (event: MessageEvent<FrameAnswer>) => {
    if (event.source !== frame.contentWindow || event.origin !== location.origin) return;
    void handle(event.data);
  };
  let finish: (xml: string) => void = () => {};
  // (a frame that never says it is ready, blocked or broken, ends the conversion here: the service takes it)
  const waiting = window.setTimeout(() => {
    end();
    stop(new HereError('broke', 'the converter page did not answer'));
  }, 30_000);
  // (the frame has a process of its own, which the browser may end when memory runs out, and nothing tells the app: it
  // would wait for ever; item L23u. By questions and not by time, for a computer that slept)
  let unanswered = 0;
  let asking: number | undefined;
  const ask = () => {
    if (unanswered >= PINGS_LOST) {
      end();
      stop(new HereError('broke', 'the converter page is gone'));
      return;
    }
    unanswered += 1;
    frame.contentWindow?.postMessage({ type: 'ping' } satisfies FrameRequest, location.origin);
  };
  const handle = async (message: FrameAnswer) => {
    unanswered = 0;
    if (message.type === 'pong') return;
    if (message.type === 'ready') {
      clearTimeout(waiting);
      asking = window.setInterval(ask, PING_MS);
      const given = await Promise.all(files.map(async (f) => ({ name: f.name, bytes: await f.arrayBuffer() }))).catch(() => null);
      if (!given) {
        // (a file that can no longer be read: item L23u)
        end();
        stop(new HereError('invalid_file', 'a file that cannot be read'));
        return;
      }
      const request: HomrRequest = {
        files: given,
        kind,
        // (four threads, as measured: more gave no more speed in L23a; one when the frame is not isolated)
        threads: message.isolated ? Math.max(1, Math.min(4, message.cores)) : 1,
        maxPages,
        times,
        score,
      };
      frame.contentWindow?.postMessage({ type: 'convert', request } satisfies FrameRequest, location.origin, request.files.map((f) => f.bytes));
      return;
    }
    if (message.type === 'done') {
      end();
      finish(message.xml);
      return;
    }
    if (message.type === 'error') {
      end();
      stop(new HereError(message.code, message.message, message.pages));
      return;
    }
    answer(message);
  };
  const done = new Promise<string>((resolve, reject) => {
    finish = resolve;
    stop = reject;
  });
  addEventListener('message', listen);
  frame.addEventListener('error', () => {
    end();
    stop(new HereError('broke', 'the converter page did not load'));
  });
  document.body.append(frame);
  return {
    done,
    cancel() {
      frame.contentWindow?.postMessage({ type: 'cancel' } satisfies FrameRequest, location.origin);
      end();
      stop(new HereError('broke', 'cancelled'));
    },
  };
}
