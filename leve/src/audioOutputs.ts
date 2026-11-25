// Edit > Preferences > Audio & MIDI > "Audio device" (item L3k of docs/LEVE.md), as the prototype does it (item 2e4d
// of docs/EVIDENCE.md, distr/audiooutputs.js and audiodriver.js): the desktop's list is "System default" and then every
// output by its name (WasapiAudioDriver::updateAudioDeviceList); the one chosen plays at once
// (AudioDriverController::selectOutputDevice), is kept in [io] outputDevice, and is opened again at the next start; an
// output unplugged sends the sound back to the system's default (handleOutputDeviceChange), which is then kept.
//
// Here the sound goes to an output with AudioContext.setSinkId (Chrome and Edge 110 and later; Firefox and Safari don't
// have it, and the list is then "System default" alone). A browser names its outputs only to a site allowed to use the
// microphone (enumerateDevices gives one nameless output otherwise), so the permission is asked when the box is opened,
// as the prototype does since its item 7g (the user's decision of 2026-11-13); nothing is recorded. Chrome's "Default"
// and "Communications" entries (ids "default" and "communications") are not devices, and are left out.

export interface OutputDevice {
  id: string;
  name: string;
}

/** The box's value for the system's default output, the desktop's id ("default"). */
export const DEFAULT_OUTPUT = 'default';

/** Where the chosen output is kept ([io] outputDevice): its id and name (the name shows it in the box while the
 *  browser does not name the outputs). Nothing is kept while it is the system's default, the desktop's default value. */
export const OUTPUT_STORE = 'leve.audio.outputDevice';

/** The outputs of enumerateDevices(), as the desktop lists them: real devices only, with a name. */
export function listOutputs(devices: readonly Pick<MediaDeviceInfo, 'kind' | 'deviceId' | 'label'>[] | null | undefined): OutputDevice[] {
  const out: OutputDevice[] = [];
  for (const d of devices ?? []) {
    if (!d || d.kind !== 'audiooutput') continue;
    const id = String(d.deviceId || '');
    const name = String(d.label || '');
    if (!id || !name || id === 'default' || id === 'communications') continue;
    out.push({ id, name });
  }
  return out;
}

const sameList = (a: OutputDevice[], b: OutputDevice[]) => a.length === b.length && a.every((d, i) => d.id === b[i].id && d.name === b[i].name);

/** Whether the sound can go to a chosen output (AudioContext.setSinkId). */
export function canChooseOutput(): boolean {
  const Context = typeof window !== 'undefined' ? (window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext) : undefined;
  return typeof (Context?.prototype as { setSinkId?: unknown } | undefined)?.setSinkId === 'function';
}

/** The output kept, null for the system's default. */
export function keptOutput(): OutputDevice | null {
  try {
    const kept = JSON.parse(localStorage.getItem(OUTPUT_STORE) ?? 'null') as Partial<OutputDevice> | null;
    if (kept && typeof kept.id === 'string' && kept.id && kept.id !== DEFAULT_OUTPUT && typeof kept.name === 'string') return { id: kept.id, name: kept.name };
  } catch {
    // no storage here, or not ours: the default
  }
  return null;
}

/** Keeps the output; for the default, nothing (the desktop writes nothing for a setting at its default). */
export function keepOutput(device: OutputDevice | null): void {
  try {
    if (device) localStorage.setItem(OUTPUT_STORE, JSON.stringify({ id: device.id, name: device.name }));
    else localStorage.removeItem(OUTPUT_STORE);
  } catch {
    // no storage here: the choice lasts until the page closes
  }
}

/** The setSinkId argument for an output: "" for the system's default. */
export const sinkOf = (device: OutputDevice | null): string => device?.id ?? '';

/** Plays `context` to an output ("" the system's default); nothing where the browser can't choose, or when it is
 *  that output already. Rejects for an output the browser can't open. */
export function setContextSink(context: AudioContext, sink: string): Promise<void> {
  const ctx = context as AudioContext & { setSinkId?: (id: string) => Promise<void>; sinkId?: string | object };
  if (typeof ctx.setSinkId !== 'function' || context.state === 'closed') return Promise.resolve();
  if ((typeof ctx.sinkId === 'string' ? ctx.sinkId : '') === sink) return Promise.resolve();
  return ctx.setSinkId(sink);
}

/** The microphone permission's state: "granted", "denied", "prompt", or "" where the browser can't say. */
type Permission = 'granted' | 'denied' | 'prompt' | '';

/** The browser's outputs, read again when a device comes or goes, or when the microphone permission changes. */
export class AudioOutputs {
  private outputs: OutputDevice[] = [];
  private reading: Promise<boolean> | null = null;
  private again = false;
  private asking: Promise<boolean> | null = null;
  private watching = false;
  private readonly listeners = new Set<() => void>();
  /** The permission's state as last read. */
  permission: Permission = '';

  private readonly nav: Navigator;

  constructor(nav: Navigator) {
    this.nav = nav;
  }

  private get media(): MediaDevices | null {
    return typeof this.nav.mediaDevices?.enumerateDevices === 'function' ? this.nav.mediaDevices : null;
  }

  /** The outputs named, without the system's default (the box puts "System default" first). */
  list(): OutputDevice[] {
    return this.outputs.slice();
  }

  has(id: string): boolean {
    return this.outputs.some((d) => d.id === id);
  }

  /** `listener` is told each time the list changes; returns a function that stops it. */
  onChange(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Tells the listeners, as for a new list (the output chosen changed without the list changing). */
  notify(): void {
    for (const listener of [...this.listeners]) listener();
  }

  /** Starts following the devices (devicechange) and the permission; nothing is asked. Reads the list once. */
  watch(): Promise<boolean> {
    const media = this.media;
    if (!media) return Promise.resolve(false);
    if (!this.watching) {
      this.watching = true;
      media.addEventListener?.('devicechange', () => void this.refresh());
      void this.queryPermission().then((status) => {
        if (status) status.addEventListener?.('change', () => void this.refresh());
      });
    }
    return this.refresh();
  }

  private queryPermission(): Promise<PermissionStatus | null> {
    if (typeof this.nav.permissions?.query !== 'function') return Promise.resolve(null);
    return Promise.resolve()
      .then(() => this.nav.permissions.query({ name: 'microphone' as PermissionName }))
      .then(
        (status) => {
          this.permission = (status?.state ?? '') as Permission;
          return status ?? null;
        },
        () => null,
      );
  }

  /** Reads the list again; tells the listeners when it changed. A call while a read runs reads once more after it. */
  refresh(): Promise<boolean> {
    const media = this.media;
    if (!media) return Promise.resolve(false);
    if (this.reading) {
      this.again = true;
      return this.reading;
    }
    this.reading = Promise.all([media.enumerateDevices(), this.queryPermission()])
      .then(
        ([devices]) => {
          const list = listOutputs(devices);
          if (sameList(list, this.outputs)) return false;
          this.outputs = list;
          this.notify();
          return true;
        },
        () => false,
      )
      .then((changed) => {
        this.reading = null;
        if (this.again) {
          this.again = false;
          return this.refresh().then((c) => changed || c);
        }
        return changed;
      });
    return this.reading;
  }

  /** Whether opening the box will ask the browser for the microphone (the outputs' names come only with it). */
  willAsk(): boolean {
    return (
      canChooseOutput() &&
      !this.outputs.length &&
      this.permission !== 'granted' &&
      this.permission !== 'denied' &&
      typeof this.media?.getUserMedia === 'function'
    );
  }

  /**
   * The box was opened: where the outputs aren't named yet and the permission is neither given nor refused, the
   * browser asks for the microphone; the stream it gives is stopped at once (nothing is recorded). Whatever the
   * answer, the list is read again. A second opening while the browser asks asks nothing more.
   */
  request(): Promise<boolean> {
    const media = this.media;
    if (!media || !canChooseOutput()) return Promise.resolve(false);
    if (this.asking) return this.asking;
    this.asking = this.queryPermission()
      .then(() => {
        if (!this.willAsk()) return this.refresh();
        return Promise.resolve()
          .then(() => media.getUserMedia({ audio: true }))
          .then(
            (stream) => {
              for (const track of stream?.getTracks?.() ?? []) track.stop();
            },
            () => {},
          )
          .then(() => this.refresh());
      })
      .then(
        (changed) => {
          this.asking = null;
          return changed;
        },
        () => {
          this.asking = null;
          return false;
        },
      );
    return this.asking;
  }
}
