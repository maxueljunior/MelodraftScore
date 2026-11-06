import { describe, expect, it } from 'vitest';
import { createPrinter, printFileName } from '../../tools/engine-probe/overlay/src/web/appjs/distr/printscore.js';

// File > Print in the WebAssembly version (item 2d): the app paints the pages for a printer into a PDF,
// and the page prints it from a hidden frame, through the browser's print dialog. Here a stand-in page.

function fakeFrame() {
  const listeners = new Map<string, () => void>();
  const frame = {
    title: '',
    tabIndex: 0,
    src: '',
    style: { cssText: '' },
    attributes: new Map<string, string>(),
    removed: false,
    printed: 0,
    contentWindow: { print: () => { frame.printed++; } },
    setAttribute(name: string, value: string) { frame.attributes.set(name, value); },
    addEventListener(type: string, fn: () => void) { listeners.set(type, fn); },
    remove() { frame.removed = true; },
    load() { listeners.get('load')?.(); },
  };
  return frame;
}

function fakePage({ pdfViewerEnabled = true }: { pdfViewerEnabled?: boolean } = {}) {
  const frames: ReturnType<typeof fakeFrame>[] = [];
  const winListeners = new Map<string, Set<() => void>>();
  const blobs: { parts: unknown[]; type: string }[] = [];
  const revoked: string[] = [];
  const downloads: { data: Uint8Array; name: string }[] = [];
  const doc = {
    title: 'Score Editor (WebAssembly)',
    body: { appendChild: (f: ReturnType<typeof fakeFrame>) => frames.push(f) },
    createElement: (tag: string) => {
      expect(tag).toBe('iframe');
      return fakeFrame();
    },
  };
  class Blob {
    parts: unknown[];
    type: string;
    constructor(parts: unknown[], opts: { type: string }) {
      this.parts = parts;
      this.type = opts.type;
      blobs.push(this);
    }
  }
  const win = {
    navigator: { pdfViewerEnabled },
    Blob,
    URL: {
      createObjectURL: () => `blob:pdf-${blobs.length}`,
      revokeObjectURL: (url: string) => revoked.push(url),
    },
    addEventListener: (type: string, fn: () => void) => {
      if (!winListeners.has(type)) winListeners.set(type, new Set());
      winListeners.get(type)!.add(fn);
    },
    removeEventListener: (type: string, fn: () => void) => winListeners.get(type)?.delete(fn),
    fire: (type: string) => [...(winListeners.get(type) ?? [])].forEach((fn) => fn()),
  };
  const printer = createPrinter({ doc, win, download: (data, name) => downloads.push({ data, name }) });
  return { doc, win, frames, blobs, revoked, downloads, printer };
}

const PDF = new Uint8Array([0x25, 0x50, 0x44, 0x46]);

describe('print file name', () => {
  it('is the doc name, with the characters a file name cannot have replaced', () => {
    expect(printFileName('Sonata')).toBe('Sonata.pdf');
    expect(printFileName('Sonata - Flute')).toBe('Sonata - Flute.pdf');
    expect(printFileName('A/B: "C"?')).toBe('A_B_ _C__.pdf');
    expect(printFileName('')).toBe('score.pdf');
  });
});

describe('print', () => {
  it('prints the PDF from a hidden frame once it has loaded', () => {
    const page = fakePage();
    expect(page.printer.print(PDF, 'Sonata')).toBe('dialog');
    expect(page.blobs).toHaveLength(1);
    expect(page.blobs[0].type).toBe('application/pdf');
    expect(page.blobs[0].parts[0]).toBe(PDF);
    const [frame] = page.frames;
    expect(frame.src).toBe('blob:pdf-1');
    expect(frame.attributes.get('aria-hidden')).toBe('true');
    expect(frame.tabIndex).toBe(-1);
    expect(frame.style.cssText).toContain('opacity: 0');
    expect(frame.printed).toBe(0);
    frame.load();
    expect(frame.printed).toBe(1);
  });

  it('names the print job after the score while the dialog is open, and gives the page its name back after', () => {
    const page = fakePage();
    page.printer.print(PDF, 'Sonata - Flute');
    expect(page.doc.title).toBe('Score Editor (WebAssembly)');
    page.frames[0].load();
    expect(page.doc.title).toBe('Sonata - Flute');
    page.win.fire('pointerdown');
    expect(page.doc.title).toBe('Score Editor (WebAssembly)');
    page.win.fire('focus');
    expect(page.doc.title).toBe('Score Editor (WebAssembly)');
  });

  it('removes the frame of the previous print', () => {
    const page = fakePage();
    page.printer.print(PDF, 'One');
    page.frames[0].load();
    page.printer.print(PDF, 'Two');
    expect(page.frames[0].removed).toBe(true);
    expect(page.revoked).toEqual(['blob:pdf-1']);
    // A late load of the old frame prints nothing
    page.frames[0].load();
    expect(page.frames[0].printed).toBe(1);
    page.frames[1].load();
    expect(page.frames[1].printed).toBe(1);
    expect(page.printer.frame).toBe(page.frames[1]);
    expect(page.doc.title).toBe('Two');
    page.win.fire('keydown');
    expect(page.doc.title).toBe('Score Editor (WebAssembly)');
  });

  it('downloads the PDF in a browser that cannot show one in a page', () => {
    const page = fakePage({ pdfViewerEnabled: false });
    expect(page.printer.print(PDF, 'Sonata')).toBe('download');
    expect(page.frames).toHaveLength(0);
    expect(page.downloads).toEqual([{ data: PDF, name: 'Sonata.pdf' }]);
  });
});
