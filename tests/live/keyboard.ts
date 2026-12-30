// A MIDI keyboard that is not there, for the tests of "Play and write" (item L71): it takes the place of
// navigator.requestMIDIAccess, and plays notes at their own time, by the page's clock, as a real one's messages come.
import type { Page } from '@playwright/test';

/** A note: its pitch, its start and length in ticks (480 to a quarter) from the first measure played */
export type Note = [pitch: number, at: number, ticks: number];

export const fakeKeyboard = ({ plugged, permission }: { plugged: boolean; permission: 'prompt' | 'granted' | 'denied' }): void => {
  type Port = { id: string; name: string; type: string; state: string; onmidimessage: ((e: { data: Uint8Array; timeStamp: number }) => void) | null; open(): Promise<void>; close(): Promise<void> };
  const inputs = new Map<string, Port>();
  let access: { inputs: Map<string, Port>; outputs: Map<string, Port>; onstatechange: (() => void) | null } | null = null;
  let allowed = permission;
  const add = (): void => {
    inputs.set('k', { id: 'k', name: 'Piano de teste', type: 'input', state: 'connected', onmidimessage: null, open: async () => {}, close: async () => {} });
    access?.onstatechange?.();
  };
  const send = (bytes: number[], timeStamp = performance.now()): void => inputs.get('k')?.onmidimessage?.({ data: new Uint8Array(bytes), timeStamp });
  const keyboard = {
    asked: 0,
    plug: add,
    /** `quiet`: as Firefox, which tells nobody */
    unplug(quiet = false): void {
      inputs.delete('k');
      if (!quiet) access?.onstatechange?.();
    },
    send,
    /** Plays from the first measure of the mode's own clock; resolves after the last key goes up. `late`: every key by so much */
    async play(notes: [number, number, number][], late = 0): Promise<void> {
      const layer = document.querySelector<HTMLElement>('.live-layer')!;
      while (!layer.dataset.start) await new Promise((done) => setTimeout(done, 10));
      const start = Number(layer.dataset.start) + late;
      const ms = Number(layer.dataset.tick);
      const events = notes.flatMap(([pitch, at, ticks]) => [
        { time: start + at * ms, bytes: [0x90, pitch, 80] },
        // (a hand that plays the notes joined, letting go just before the next)
        { time: start + (at + ticks) * ms - 25, bytes: [0x80, pitch, 0] },
      ]);
      events.sort((a, b) => a.time - b.time);
      for (const { time, bytes } of events) {
        const wait = time - performance.now();
        if (wait > 0) await new Promise((done) => setTimeout(done, wait));
        keyboard.send(bytes, time);
      }
    },
  };
  if (plugged) add();
  Object.assign(window, { keyboard });
  Object.assign(navigator, {
    requestMIDIAccess: async () => {
      keyboard.asked += 1;
      if (allowed === 'denied') throw new DOMException('no', 'NotAllowedError');
      allowed = 'granted';
      access ??= { inputs, outputs: new Map(), onstatechange: null };
      return access;
    },
  });
  const query = navigator.permissions.query.bind(navigator.permissions);
  navigator.permissions.query = (async (d: PermissionDescriptor) => (d.name === ('midi' as PermissionName) ? { state: allowed } : query(d))) as typeof navigator.permissions.query;
};

type Keyboard = { asked: number; plug(): void; unplug(quiet?: boolean): void; send(bytes: number[], time?: number): void; play(notes: Note[], late?: number): Promise<void> };
export const keyboard = {
  asked: (page: Page): Promise<number> => page.evaluate(() => (window as unknown as { keyboard: Keyboard }).keyboard.asked),
  plug: (page: Page): Promise<void> => page.evaluate(() => (window as unknown as { keyboard: Keyboard }).keyboard.plug()),
  unplug: (page: Page, quiet = false): Promise<void> => page.evaluate((q) => (window as unknown as { keyboard: Keyboard }).keyboard.unplug(q), quiet),
  send: (page: Page, bytes: number[]): Promise<void> => page.evaluate((b) => (window as unknown as { keyboard: Keyboard }).keyboard.send(b), bytes),
  play: (page: Page, notes: Note[], late = 0): Promise<void> => page.evaluate(([n, l]) => (window as unknown as { keyboard: Keyboard }).keyboard.play(n, l), [notes, late] as const),
};
