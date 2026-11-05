/// <reference lib="webworker" />
/** Engraving runs off the main thread so large scores do not freeze typing. */
import createVerovioModule from 'verovio/wasm';
import { VerovioToolkit } from 'verovio/esm';
import type { EngineRequest, EngineResponse, LoadInput, LoadedScore } from './protocol';

const BASE_OPTIONS = {
  pageWidth: 2100,
  pageHeight: 2970,
  // 15 mm, the reference app's default. Page alignment while panning depends on it:
  // a target's padded corner has to fall inside the page for the view to snap to it.
  pageMarginLeft: 150,
  pageMarginRight: 150,
  pageMarginTop: 150,
  pageMarginBottom: 150,
  scale: 40,
  svgViewBox: true,
  footer: 'none',
  adjustPageHeight: false,
} as const;

/** A file with a line break at least this often carries its full layout. */
const MAX_MEASURES_PER_ENCODED_SYSTEM = 16;

const toolkit = createVerovioModule().then((module) => new VerovioToolkit(module));

function load(tk: VerovioToolkit, input: LoadInput): boolean {
  return input.kind === 'zip' ? tk.loadZipDataBuffer(input.data) : tk.loadData(input.data);
}

function count(text: string, pattern: RegExp): number {
  return text.match(pattern)?.length ?? 0;
}

/**
 * Scores exported with their full layout keep the source's page numbers, which p2
 * and friends depend on. Line breaks alone are kept but paginated automatically,
 * because 'encoded' mode never starts a page the file does not ask for. Anything
 * else is laid out automatically.
 */
function loadWithBestBreaks(tk: VerovioToolkit, input: LoadInput): string {
  tk.setOptions({ ...BASE_OPTIONS, breaks: 'encoded' });
  if (!load(tk, input)) throw new Error('This file could not be read as a score.');

  const mei = tk.getMEI({});
  const measures = count(mei, /<measure[\s>]/g);
  const lineBreaks = count(mei, /<sb[\s/>]/g);
  const pageBreaks = count(mei, /<pb[\s/>]/g);
  if (measures === 0) throw new Error('This score has no measures.');

  const hasSystemLayout = (lineBreaks + pageBreaks) * MAX_MEASURES_PER_ENCODED_SYSTEM >= measures;
  // getMEI always writes a page break for the first page, so one means none in the file.
  if (hasSystemLayout && pageBreaks > 1) return mei;

  tk.setOptions({ ...BASE_OPTIONS, breaks: hasSystemLayout ? 'line' : 'auto' });
  if (!load(tk, input)) throw new Error('This file could not be read as a score.');
  return tk.getMEI({});
}

async function loadScore(input: LoadInput): Promise<LoadedScore> {
  const tk = await toolkit;
  const mei = loadWithBestBreaks(tk, input);

  const pageOfRenderId: [string, number][] = [];
  for (const [, id] of mei.matchAll(/<measure\b[^>]*\bxml:id="([^"]+)"/g)) {
    pageOfRenderId.push([id, tk.getPageWithElement(id) - 1]);
  }

  const timemap = tk.renderToTimemap({ includeMeasures: true, includeRests: true }) as unknown as LoadedScore['timemap'];
  return { pageCount: tk.getPageCount(), mei, pageOfRenderId, timemap };
}

self.onmessage = async (event: MessageEvent<EngineRequest>) => {
  const request = event.data;
  const reply = (response: EngineResponse): void => self.postMessage(response);
  try {
    if (request.type === 'load') {
      reply({ id: request.id, ok: true, result: await loadScore(request.input) });
    } else {
      const tk = await toolkit;
      reply({ id: request.id, ok: true, result: tk.renderToSVG(request.page + 1) });
    }
  } catch (error) {
    reply({ id: request.id, ok: false, error: error instanceof Error ? error.message : String(error) });
  }
};
