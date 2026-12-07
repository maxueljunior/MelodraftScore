// Preferences > MIDI mappings (item L5r3 of docs/LEVE.md): the desktop's MidiRemote (src/framework/midiremote/internal/
// midiremote.cpp), which MidiInputOutputController::onMidiEventReceived asks first for each message of the MIDI keyboard:
// a key (note on) or a control (control change) mapped to an action runs the action and goes no further; anything else
// goes on to the note input (midiInput.ts). A release (note off, a note on of velocity 0, a control at 0) is ignored,
// unless "Advance to next note on key release" is on and it is the key or control of "Real-time advance", which then
// advances again. While the Assign dialog waits for a key (setting mode) every message goes on.
//
// The mappings are kept as the desktop keeps them in midi_mappings.xml (MidiRemote::writeMidiMappings: the same bytes),
// in this browser (MIDI_MAPPINGS_STORE), read at start (only the valid ones) and when another window of the app writes
// them (the desktop's multiwindows resource), and removed by Reset preferences (SETTINGS_STORES).

/** RemoteEventType: Undefined, Note, Controller. */
export type RemoteEventType = 0 | 1 | 2;

export interface RemoteEvent {
  type: RemoteEventType;
  value: number;
}

export interface MidiMapping {
  action: string;
  event: RemoteEvent;
}

/** Where the mappings are kept (the desktop's userAppDataPath()/midi_mappings.xml). */
export const MIDI_MAPPINGS_STORE = 'leve.midiMappings';

/** allMidiActions (mididevicemappingmodel.cpp), in the page's order. */
export const MIDI_ACTIONS = [
  'rewind',
  'loop',
  'play',
  'stop',
  'note-input',
  'pad-note-1',
  'pad-note-2',
  'pad-note-4',
  'pad-note-8',
  'pad-note-16',
  'pad-note-32',
  'pad-note-64',
  'action://notation/undo',
  'rest',
  'pad-rest',
  'tie',
  'pad-dot',
  'pad-dot2',
  'realtime-advance',
] as const;

const REALTIME_ADVANCE = 'realtime-advance';

export const NO_EVENT: RemoteEvent = { type: 0, value: -1 };

/** RemoteEvent::isValid. */
export const validEvent = (event: RemoteEvent): boolean => event.type !== 0 && event.value !== -1;

export const sameEvent = (a: RemoteEvent, b: RemoteEvent): boolean => a.type === b.type && a.value === b.value;

/** remoteEventFromMidiEvent: a note on or off is its note, a control change its controller; anything else none. The
 *  message is packed as midiDevices.ts packs it (status | data1 << 8 | data2 << 16). */
export function remoteEventOf(packed: number): RemoteEvent {
  const kind = packed & 0xf0;
  const data1 = (packed >>> 8) & 0x7f;
  if (kind === 0x80 || kind === 0x90) return { type: 1, value: data1 };
  if (kind === 0xb0) return { type: 2, value: data1 };
  return { ...NO_EVENT };
}

/** The 19 actions with their mappings from `list` (MidiDeviceMappingModel::load), the others Inactive. */
export function pageMappings(list: readonly MidiMapping[]): MidiMapping[] {
  return MIDI_ACTIONS.map((action) => ({ action, event: { ...(list.find((m) => m.action === action)?.event ?? NO_EVENT) } }));
}

const escapeXml = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const unescapeXml = (text: string) =>
  text.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');

/** MidiRemote::writeMidiMappings, as XmlStreamWriter writes it (the closing Event and MidiMapping one level too deep, as
 *  on the desktop). */
export function writeMappings(list: readonly MidiMapping[]): string {
  let xml = '<?xml version="1.0" encoding="UTF-8"?>\n<MidiMapping>\n';
  for (const { action, event } of list) {
    xml += `  <Event>\n    <key>${escapeXml(action)}</key>\n    <EventType>${event.type}</EventType>\n    <EventValue>${event.value}</EventValue>\n    </Event>\n`;
  }
  return `${xml}  </MidiMapping>\n`;
}

/** MidiRemote::readMidiMappings: the root must be MidiMapping; each Event's key, EventType and EventValue; only the
 *  valid ones are kept. */
export function readMappings(xml: string | null | undefined): MidiMapping[] {
  if (!xml) return [];
  const body = xml.replace(/<\?xml[^>]*\?>/, '').match(/^\s*<MidiMapping\s*>([\s\S]*)<\/MidiMapping>\s*$/);
  if (!body) return [];
  const list: MidiMapping[] = [];
  for (const m of body[1].matchAll(/<Event\s*>([\s\S]*?)<\/Event>/g)) {
    const tag = (name: string) => m[1].match(new RegExp(`<${name}\\s*>([^<]*)</${name}>`))?.[1];
    const type = Number.parseInt(tag('EventType') ?? '', 10);
    const value = Number.parseInt(tag('EventValue') ?? '', 10);
    const mapping: MidiMapping = {
      action: unescapeXml((tag('key') ?? '').trim()),
      event: { type: (type === 1 || type === 2 ? type : 0) as RemoteEventType, value: Number.isFinite(value) ? value : -1 },
    };
    if (mapping.action && validEvent(mapping.event)) list.push(mapping);
  }
  return list;
}

const sameList = (a: readonly MidiMapping[], b: readonly MidiMapping[]) =>
  a.length === b.length && a.every((m, i) => m.action === b[i].action && sameEvent(m.event, b[i].event));

/** Where the mappings are kept: localStorage, or nothing (the tests). */
export interface MappingsStore {
  get(): string | null;
  set(xml: string): boolean;
  remove(): void;
}

export const browserStore: MappingsStore = {
  get: () => {
    try {
      return localStorage.getItem(MIDI_MAPPINGS_STORE);
    } catch {
      return null;
    }
  },
  set: (xml) => {
    try {
      localStorage.setItem(MIDI_MAPPINGS_STORE, xml);
      return true;
    } catch {
      return false;
    }
  },
  remove: () => {
    try {
      localStorage.removeItem(MIDI_MAPPINGS_STORE);
    } catch {
      // nothing was kept
    }
  },
};

export class MidiRemote {
  private mappings: MidiMapping[] = [];
  /** The Assign dialog is waiting for a key: every message goes on (MidiRemote::setIsSettingMode). */
  settingMode = false;
  private readonly store: MappingsStore;

  constructor(store: MappingsStore = browserStore) {
    this.store = store;
    this.read();
  }

  /** The valid mappings, as read or set. */
  list(): MidiMapping[] {
    return this.mappings.map((m) => ({ action: m.action, event: { ...m.event } }));
  }

  /** readMidiMappings, again (the store changed in another window, or Reset preferences removed it). */
  read(): void {
    this.mappings = readMappings(this.store.get());
  }

  /** setMidiMappings: written (all of `list`, as the page gives them) only when they differ from the ones in use; false
   *  when the browser would not keep them, and then nothing changes. */
  set(list: readonly MidiMapping[]): boolean {
    if (sameList(this.mappings, list)) return true;
    if (!this.store.set(writeMappings(list))) return false;
    this.mappings = list.map((m) => ({ action: m.action, event: { ...m.event } }));
    return true;
  }

  /** resetMidiMappings: the store removed, no mapping. */
  reset(): void {
    this.store.remove();
    this.mappings = [];
  }

  /** The event of `action`, or none (MidiRemote::remoteEvent). */
  eventOf(action: string): RemoteEvent {
    return this.mappings.find((m) => m.action === action)?.event ?? NO_EVENT;
  }

  /** MidiRemote::process for one packed message: true when a mapping took it (its action given to `run`), false when it
   *  goes on to the note input. `advanceOnRelease` is "Advance to next note on key release". */
  process(packed: number, advanceOnRelease: boolean, run: (action: string) => void): boolean {
    if (this.settingMode) return false;
    const kind = packed & 0xf0;
    if (kind !== 0x80 && kind !== 0x90 && kind !== 0xb0) return false;
    const data2 = (packed >>> 16) & 0x7f;
    // (Event::toMIDI20 turns a note on of velocity 0 into a note off)
    const release = kind === 0x80 || (kind === 0x90 && data2 === 0) || (kind === 0xb0 && data2 === 0);
    const event = remoteEventOf(packed);
    if (release) {
      if (!advanceOnRelease) return false;
      const realtime = this.eventOf(REALTIME_ADVANCE);
      if (!validEvent(realtime) || !sameEvent(event, realtime)) return false;
    }
    const mapping = this.mappings.find((m) => sameEvent(m.event, event));
    if (!mapping) return false;
    run(mapping.action);
    return true;
  }
}
