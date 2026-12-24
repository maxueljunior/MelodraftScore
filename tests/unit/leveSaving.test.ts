// @vitest-environment jsdom
// A browser that shows the save dialog but does not write the file (leve/src/saving.ts, a user's report of
// 2026-12-19): Opera on an Android tablet refused createWritable (NotAllowedError) and left an empty file each time,
// and the same user's phone wrote without an error and left the file empty. The file is downloaded instead, the empty
// one goes, and from then on this browser downloads without the dialog.
import { beforeEach, describe, expect, it, vi } from 'vitest';

type Saving = typeof import('../../leve/src/saving');

const downloads: string[] = [];
async function loadSaving(): Promise<Saving> {
  vi.resetModules();
  return import('../../leve/src/saving');
}

/** A file the save dialog gave: `mode` says what the browser does with a write. */
function fileHandle(name: string, mode: 'writes' | 'refuses' | 'empty') {
  let stored: Uint8Array = new Uint8Array(0);
  const handle = {
    name,
    removed: false,
    async createWritable() {
      if (mode === 'refuses') throw new DOMException('The request is not allowed by the user agent or the platform in the current context.', 'NotAllowedError');
      let pending: Uint8Array = new Uint8Array(0);
      return {
        async write(bytes: Uint8Array) {
          pending = bytes;
        },
        async close() {
          if (mode === 'writes') stored = pending;
        },
      };
    },
    async getFile() {
      return { size: stored.length };
    },
    async remove() {
      handle.removed = true;
    },
  };
  return handle;
}

beforeEach(() => {
  localStorage.clear();
  downloads.length = 0;
  URL.createObjectURL = () => 'blob:test';
  URL.revokeObjectURL = () => {};
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    downloads.push(this.download);
  });
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  (window as unknown as { showSaveFilePicker: unknown }).showSaveFilePicker = async () => fileHandle('x', 'writes');
});

describe('writeOrDownload', () => {
  it('writes where the browser lets it, and the dialog stays', async () => {
    const saving = await loadSaving();
    const handle = fileHandle('Song.pdf', 'writes');
    expect(await saving.writeOrDownload(handle as unknown as FileSystemFileHandle, new Uint8Array([1, 2, 3]), 'application/pdf', true)).toBe('written');
    expect(downloads).toEqual([]);
    expect(saving.canPickFile()).toBe(true);
  });

  it('downloads under the chosen name when createWritable is refused, and takes the empty file away', async () => {
    const saving = await loadSaving();
    const handle = fileHandle('teste.pdf', 'refuses');
    expect(await saving.writeOrDownload(handle as unknown as FileSystemFileHandle, new Uint8Array([1, 2, 3]), 'application/pdf', true)).toBe('downloaded');
    expect(downloads).toEqual(['teste.pdf']);
    expect(handle.removed).toBe(true);
    expect(saving.canPickFile()).toBe(false);
  });

  it('downloads when the browser wrote nothing without saying so', async () => {
    const saving = await loadSaving();
    const handle = fileHandle('Partitura sem título.musicxml', 'empty');
    expect(await saving.writeOrDownload(handle as unknown as FileSystemFileHandle, new Uint8Array([1, 2, 3]), 'application/xml', true)).toBe('downloaded');
    expect(downloads).toEqual(['Partitura sem título.musicxml']);
    expect(saving.canPickFile()).toBe(false);
  });

  it("does not take away the score's own file when Save is refused", async () => {
    const saving = await loadSaving();
    const handle = fileHandle('Song.mscz', 'refuses');
    expect(await saving.writeOrDownload(handle as unknown as FileSystemFileHandle, new Uint8Array([1]), 'application/x-musescore', false)).toBe('downloaded');
    expect(handle.removed).toBe(false);
  });

  it('keeps downloading on the next visit, without the save dialog, until the browser changes', async () => {
    const first = await loadSaving();
    await first.writeOrDownload(fileHandle('a.pdf', 'refuses') as unknown as FileSystemFileHandle, new Uint8Array([1]), 'application/pdf', true);
    const next = await loadSaving();
    expect(next.canPickFile()).toBe(false);
    expect(await next.pickFile('b.pdf', [{ description: 'PDF', mime: 'application/pdf', suffix: 'pdf' }], 'test')).toBe('download');
    localStorage.setItem('leve.writeRefused', 'an older browser');
    expect((await loadSaving()).canPickFile()).toBe(true);
  });

  it('lets the user cancelling and the page failing through, as before', async () => {
    const saving = await loadSaving();
    const handle = { name: 'c.pdf', createWritable: async () => Promise.reject(new DOMException('cancelled', 'AbortError')) };
    await expect(saving.writeOrDownload(handle as unknown as FileSystemFileHandle, new Uint8Array([1]), 'application/pdf', true)).rejects.toThrow('cancelled');
    expect(downloads).toEqual([]);
    expect(saving.canPickFile()).toBe(true);
  });
});
