// Edit > Preferences > MIDI mappings (item L5r3 of docs/LEVE.md): the desktop's MidiDeviceMappingPage.qml
// (MidiDeviceMappingModel) and its Assign dialog (EditMidiMappingDialog.qml, EditMidiMappingModel), in the app's dialog
// style. "MIDI remote control" at the top, which only greys what is under it, as on the desktop; the 19 actions with their
// mapping ("Note C4", "CC 64") or Inactive, in a list that sorts by its two headers (ValueList: ascending, descending,
// off) and selects as a list does (Ctrl or Shift and a click, Shift and an arrow); "Assign MIDI mapping…" (or a double
// click, or Enter) opens the dialog, which waits for a key or a control of the MIDI keyboard; Clear and Clear all. The
// changes are the dialog's until OK keeps them (MidiDeviceMappingModel::apply, midiRemote.ts).
import './midiMapping.css';
import { button, makeDialog } from './dialog';
import { lang } from './i18n';
import { MIDI_MAPPING_ACTIONS, MIDI_MAPPING_TEXTS, PITCH_NAMES } from './midiMappingData';
import { NO_EVENT, pageMappings, remoteEventOf, validEvent, type MidiMapping, type MidiRemote, type RemoteEvent } from './midiRemote';
import type { MidiDevices } from './midiDevices';

/** A text of the page in the app's language. */
export const word = (key: keyof typeof MIDI_MAPPING_TEXTS): string => MIDI_MAPPING_TEXTS[key][lang];

/** The IconCodes of the 19 actions, drawn in the app's stroke set (index.html's symbols). */
const ICONS: Record<string, string> = {
  REWIND: 'i-rewind',
  LOOP: 'i-loop',
  PLAY: 'i-play',
  STOP: 'i-stop',
  EDIT: 'i-pencil',
  NOTE_WHOLE: 'i-n1',
  NOTE_HALF: 'i-n2',
  NOTE_QUARTER: 'i-n4',
  NOTE_8TH: 'i-n8',
  NOTE_16TH: 'i-n16',
  NOTE_32ND: 'i-n32',
  NOTE_64TH: 'i-n64',
  UNDO: 'i-undo',
  REST: 'i-rest',
  NOTE_TIE: 'i-tie',
  NOTE_DOTTED: 'i-adot',
  NOTE_DOTTED_2: 'i-adot2',
  METRONOME: 'i-metro',
};

/** RemoteEvent::name: "Note C4" (muse::pitchToString, the sharps, translated as global/pitchName) or "CC 64". */
export function eventName(event: RemoteEvent): string {
  if (event.type === 1) return word('note').replace('%1', (PITCH_NAMES[lang] ?? PITCH_NAMES.en)[event.value] ?? '');
  if (event.type === 2) return word('cc').replace('%1', String(event.value));
  return '';
}

/** What the page needs from the dialog. */
export interface MidiMappingContext {
  /** The page's list (the 19 actions), the dialog's copy until OK; set the first time the page is shown. */
  mappings?: MidiMapping[];
  /** "MIDI remote control", the dialog's copy. */
  useRemoteControl: boolean;
  setUseRemoteControl(on: boolean): void;
  remote: MidiRemote;
  midi: MidiDevices;
  /** The line at the top of the page, and why the Assign dialog may get no key (the MIDI devices' state). */
  lead: string;
  midiNote(): string;
  /** "No device" (the desktop's device of that name). */
  noDevice: string;
  /** Item L5r4: the MMC line (asks for the "sysex" permission, it was given, it was refused) and its button. */
  mmc: { lead: string; on: string; denied: string; allow: string };
}

const titleOf = (action: string) => MIDI_MAPPING_ACTIONS.find((a) => a.code === action)?.title[lang] ?? action;
const iconOf = (action: string) => ICONS[MIDI_MAPPING_ACTIONS.find((a) => a.code === action)?.icon ?? ''] ?? '';
const statusOf = (m: MidiMapping) => (validEvent(m.event) ? eventName(m.event) : word('inactive'));

/** Draws the page into `panel`. */
export function buildMidiMappingPage(panel: HTMLElement, ctx: MidiMappingContext): void {
  const mappings = (ctx.mappings ??= pageMappings(ctx.remote.list()));
  const page = document.createElement('div');
  page.className = 'mm-page';

  const lead = document.createElement('p');
  lead.className = 'dlg-text prefs-lead';
  lead.textContent = ctx.lead;

  // MidiMappingTopPanel: the check box, in bold
  const top = document.createElement('label');
  top.className = 'dlg-check mm-top';
  const topBox = document.createElement('input');
  topBox.type = 'checkbox';
  topBox.checked = ctx.useRemoteControl;
  const topText = document.createElement('span');
  topText.textContent = word('remoteControl');
  top.append(topBox, topText);

  // ValueList: the headers that sort, then the rows
  const list = document.createElement('div');
  list.className = 'mm-list';
  const head = document.createElement('div');
  head.className = 'mm-head';
  const rows = document.createElement('div');
  rows.className = 'mm-rows';
  rows.setAttribute('role', 'listbox');
  rows.setAttribute('aria-multiselectable', 'true');
  rows.setAttribute('aria-label', word('remoteControl'));
  rows.tabIndex = 0;
  list.append(head, rows);

  type SortKey = 'title' | 'status';
  let sort: { key: SortKey; descending: boolean } | null = null;
  const headers = (['title', 'status'] as const).map((key) => {
    const b = button(word(key === 'title' ? 'action' : 'status'), `b mm-sort mm-col-${key}`);
    b.insertAdjacentHTML('beforeend', '<svg class="i" aria-hidden="true"><use href="#i-chev"/></svg>');
    b.addEventListener('click', () => {
      // ValueList's toggleSorter: on, ascending; descending; off; the selection cleared
      if (sort?.key !== key) sort = { key, descending: false };
      else if (!sort.descending) sort.descending = true;
      else sort = null;
      selected.clear();
      draw();
    });
    head.append(b);
    return { key, b };
  });

  // The rows in the order shown, by their index in `mappings`
  let order: number[] = [];
  const selected = new Set<number>();
  let current = 0;
  let anchor = 0;

  function sortedOrder(): number[] {
    const indexes = mappings.map((_, i) => i);
    if (!sort) return indexes;
    const { key, descending } = sort;
    const text = (i: number) => (key === 'title' ? titleOf(mappings[i].action) : statusOf(mappings[i]));
    indexes.sort((a, b) => text(a).localeCompare(text(b)) * (descending ? -1 : 1));
    return indexes;
  }

  function draw(): void {
    order = sortedOrder();
    for (const { key, b } of headers) {
      const on = sort?.key === key;
      b.classList.toggle('on', on);
      b.classList.toggle('desc', on && sort!.descending);
    }
    rows.replaceChildren(
      ...order.map((index, position) => {
        const m = mappings[index];
        const row = document.createElement('div');
        row.className = 'mm-row';
        row.id = `mm-row-${index}`;
        row.setAttribute('role', 'option');
        row.setAttribute('aria-selected', String(selected.has(index)));
        row.dataset.index = String(index);
        if (position === current) row.dataset.current = '';
        const name = document.createElement('span');
        name.className = 'mm-name';
        const icon = iconOf(m.action);
        if (icon) name.innerHTML = `<svg class="i" aria-hidden="true"><use href="#${icon}"/></svg>`;
        const title = document.createElement('span');
        title.textContent = titleOf(m.action);
        name.append(title);
        const status = document.createElement('span');
        status.className = 'mm-status';
        status.textContent = statusOf(m);
        if (!validEvent(m.event)) status.dataset.inactive = '';
        row.append(name, status);
        return row;
      }),
    );
    const active = order[current];
    if (active !== undefined) rows.setAttribute('aria-activedescendant', `mm-row-${active}`);
    assign.disabled = !ctx.useRemoteControl || selected.size === 0;
  }

  /** ItemMultiSelectionModel: a click selects one row; Ctrl adds or takes one away; Shift selects from the anchor. */
  function choose(position: number, how: { ctrl?: boolean; shift?: boolean } = {}): void {
    position = Math.max(0, Math.min(order.length - 1, position));
    if (how.shift) {
      selected.clear();
      const [from, to] = anchor <= position ? [anchor, position] : [position, anchor];
      for (let p = from; p <= to; p += 1) selected.add(order[p]);
    } else if (how.ctrl) {
      const index = order[position];
      if (selected.has(index)) selected.delete(index);
      else selected.add(index);
      anchor = position;
    } else {
      selected.clear();
      selected.add(order[position]);
      anchor = position;
    }
    current = position;
    draw();
    rows.querySelector<HTMLElement>('[data-current]')?.scrollIntoView({ block: 'nearest' });
  }

  const positionOf = (target: EventTarget | null) => {
    const row = (target as HTMLElement | null)?.closest<HTMLElement>('.mm-row');
    return row ? order.indexOf(Number(row.dataset.index)) : -1;
  };
  rows.addEventListener('click', (event) => {
    const position = positionOf(event.target);
    if (position < 0 || !ctx.useRemoteControl) return;
    choose(position, { ctrl: event.ctrlKey || event.metaKey, shift: event.shiftKey });
  });
  // (a double click is the row's handleItem: the Assign dialog)
  rows.addEventListener('dblclick', (event) => {
    const position = positionOf(event.target);
    if (position < 0 || !ctx.useRemoteControl) return;
    choose(position);
    openAssign();
  });
  rows.addEventListener('keydown', (event) => {
    if (!ctx.useRemoteControl) return;
    const page = Math.max(1, Math.floor(rows.clientHeight / 44));
    const moves: Record<string, number> = { ArrowDown: current + 1, ArrowUp: current - 1, Home: 0, End: order.length - 1, PageDown: current + page, PageUp: current - page };
    if (event.key in moves) {
      event.preventDefault();
      choose(moves[event.key], { shift: event.shiftKey });
    } else if (event.key === ' ' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      choose(current, { ctrl: true });
    } else if (event.key === 'Enter' && selected.size) {
      event.preventDefault();
      openAssign();
    }
  });
  // (the keyboard's first stop selects the first row, so that the buttons have one to act on; not a click, which
  // selects its own row)
  rows.addEventListener('focus', () => {
    if (ctx.useRemoteControl && !selected.size && order.length && rows.matches(':focus-visible')) choose(current);
  });

  // MidiMappingBottomPanel: Assign MIDI mapping…, Clear and Clear all, at the right
  const bottom = document.createElement('div');
  bottom.className = 'mm-buttons';
  const assign = button(word('assign'), 'btn');
  const clear = button(word('clear'), 'btn');
  const clearAll = button(word('clearAll'), 'btn');
  bottom.append(assign, clear, clearAll);
  assign.addEventListener('click', openAssign);
  // (clearSelectedActions and clearAllActions)
  clear.addEventListener('click', () => {
    for (const index of selected) mappings[index].event = { ...NO_EVENT };
    draw();
  });
  clearAll.addEventListener('click', () => {
    for (const m of mappings) m.event = { ...NO_EVENT };
    draw();
  });

  // "MIDI remote control" greys the list and the buttons (enabled: mappingsModel.useRemoteControl)
  function enabled(): void {
    const on = ctx.useRemoteControl;
    list.classList.toggle('prefs-disabled', !on);
    rows.setAttribute('aria-disabled', String(!on));
    rows.tabIndex = on ? 0 : -1;
    for (const b of [...headers.map((h) => h.b), clear, clearAll]) b.disabled = !on;
    draw();
  }
  topBox.addEventListener('change', () => {
    ctx.setUseRemoteControl(topBox.checked);
    enabled();
  });

  /** EditMidiMappingDialog: the selected action (the first selected, as currentAction), and its key or control. */
  function openAssign(): void {
    if (!ctx.useRemoteControl || !selected.size) return;
    const index = [...selected].sort((a, b) => order.indexOf(a) - order.indexOf(b))[0];
    const m = mappings[index];
    let event: RemoteEvent = { ...m.event };
    const dialog = makeDialog('mm-dlg', word('remoteControl'));
    const name = document.createElement('p');
    name.className = 'mm-action';
    const icon = iconOf(m.action);
    if (icon) name.innerHTML = `<svg class="i" aria-hidden="true"><use href="#${icon}"/></svg>`;
    const strong = document.createElement('strong');
    strong.textContent = titleOf(m.action);
    name.append(strong);
    const text = document.createElement('p');
    text.className = 'dlg-text mm-press';
    text.textContent = word('pressKey');
    const field = document.createElement('label');
    field.className = 'mm-field';
    const label = document.createElement('span');
    label.textContent = word('mapping');
    const input = document.createElement('input');
    input.type = 'text';
    input.readOnly = true;
    input.setAttribute('aria-live', 'polite');
    field.append(label, input);
    const why = document.createElement('p');
    why.className = 'dlg-text mm-why';
    why.setAttribute('role', 'status');
    dialog.body.append(name, text, field, why);
    const add = button(word('add'), 'btn primary');
    dialog.foot.append(dialog.cancel, add);

    // EditMidiMappingModel::mappingTitle: "<device> > Note C4", or Waiting… with no key yet
    const show = () => {
      input.value = validEvent(event) ? `${ctx.midi.inputName() || ctx.noDevice} > ${eventName(event)}` : word('waiting');
      why.textContent = ctx.midiNote();
    };
    show();
    // (the port's messages: a note on or a control change, MidiRemote meanwhile in setting mode)
    ctx.remote.settingMode = true;
    const stopListening = ctx.midi.onMessage((packed) => {
      const kind = packed & 0xf0;
      if ((kind === 0x90 && (packed >>> 16) & 0x7f) || kind === 0xb0) {
        event = remoteEventOf(packed);
        show();
      }
    });
    const stopWatching = ctx.midi.onChange(show);
    // (the browser asks for the MIDI devices now, if the site has not got them yet)
    void ctx.midi.request().then(show);
    add.addEventListener('click', () => {
      // mapCurrentActionToMidiEvent
      m.event = { ...event };
      dialog.el.close();
    });
    dialog.el.addEventListener('close', () => {
      ctx.remote.settingMode = false;
      stopListening();
      stopWatching();
      dialog.el.remove();
      draw();
      rows.focus();
    });
    document.body.append(dialog.el);
    dialog.el.showModal();
    input.focus();
  }

  page.append(lead, top, list, bottom);
  const mmc = mmcBlock(ctx);
  if (mmc) page.append(mmc);
  panel.append(page);
  enabled();
}

/** Item L5r4: the keyboard's MMC buttons (Play, Pause, Stop, Locate), which the desktop always takes, need the browser's
 *  "sysex" permission here: a line that says so, and the button that asks for it (the browser's stronger warning comes
 *  only from this click). Nothing in a browser without Web MIDI. */
function mmcBlock(ctx: MidiMappingContext): HTMLElement | null {
  const midi = ctx.midi;
  if (midi.state === 'unsupported') return null;
  const block = document.createElement('div');
  block.className = 'mm-mmc';
  const text = document.createElement('p');
  text.className = 'dlg-text';
  text.id = 'mm-mmc-text';
  text.setAttribute('role', 'status');
  const allow = button(ctx.mmc.allow, 'btn');
  allow.setAttribute('aria-describedby', text.id);
  block.append(text, allow);
  const show = () => {
    const granted = midi.sysex;
    text.textContent = granted ? ctx.mmc.on : midi.sysexState === 'denied' ? ctx.mmc.denied : ctx.mmc.lead;
    allow.hidden = granted || midi.sysexState === 'denied' || midi.state === 'denied';
  };
  allow.addEventListener('click', () => {
    allow.disabled = true;
    void midi.requestSysex().finally(() => {
      allow.disabled = false;
      show();
    });
  });
  // (the dialog's page is built again when it is shown again: the listener goes with it)
  const stop = midi.onChange(() => (block.isConnected ? show() : stop()));
  show();
  return block;
}
