// The Mixer panel (MuseScore's MixerPanel, F10), downloaded when the panel first opens. What it shows and what each
// control does is MuseScore's MixerPanelModel and MixerChannelItem, which the engine follows (leve_mixer and
// leve_mixer_set in tools/leve/engine/leveplayback.cpp): the score's tracks in the desktop's order, the aux channels
// and the master output, each with its volume, pan, mute and solo, and a track's aux sends. It needs no sound: what
// changes is the score's (saved in its audiosettings.json) and reaches the audio engine at once when it plays.
// The arrangement is the Notavia's, for a side panel and for touch: one channel under the other, each a few rows.
import './mixer.css';
import type { EngineClient } from './engineClient';
import { lang, t } from './i18n';
import type { MenuNode } from './menus';
import type { MixerChannel, MixerField, MixerState, PlayState } from './protocol';

export interface MixerHost {
  engine: EngineClient;
  /** Waits until the engine has the score of the tab shown open; false when no score is shown. */
  ready(): Promise<boolean>;
  /** The mixer changed the score's mixer, and maybe the playback settings (the metronome's mute is the metronome). */
  changed(play: PlayState): void;
  tell(text: string): void;
}

/** What the desktop's mixer shows (PlaybackConfiguration): the aux send of the reverb (the first), no aux channel.
 *  The app's setting, as there; kept in the browser. */
interface View {
  sends: boolean[];
  aux: boolean[];
}
const VIEW_STORE = 'notavia-mixer';
function loadView(): View {
  const view: View = { sends: [true, false], aux: [false, false] };
  try {
    const kept = JSON.parse(localStorage.getItem(VIEW_STORE) ?? 'null') as Partial<View> | null;
    if (Array.isArray(kept?.sends)) view.sends = [0, 1].map((i) => kept.sends![i] === true);
    if (Array.isArray(kept?.aux)) view.aux = [0, 1].map((i) => kept.aux![i] === true);
  } catch {
    // no storage here: the defaults
  }
  return view;
}

const number = (value: number, digits: number) =>
  value.toLocaleString(lang, { minimumFractionDigits: digits, maximumFractionDigits: digits }).replace('-', '−');

/** The channel's title, as the desktop's mixer names it (PlaybackController: addTrack, resolveAuxTrackTitle). */
function titleOf(channel: MixerChannel): string {
  switch (channel.kind) {
    case 'instrument':
      return channel.name ?? '';
    case 'secondary':
      return `(${channel.name ?? ''})`;
    case 'chords':
      return `${t('mxChords')}.${channel.name ?? ''}`;
    case 'metronome':
      return t('mxMetronome');
    case 'aux':
      return t('mxAux', (channel.index ?? 0) + 1);
    case 'master':
      return t('mxMaster');
  }
}

/** An aux channel's name in the sends (PlaybackController::auxChannelName): its one effect's, or "Aux n". */
function auxName(aux: MixerChannel | undefined, index: number): string {
  const effect = aux?.effect ?? '';
  if (effect === 'Muse Reverb') return t('mxReverb');
  return effect || t('mxAux', index + 1);
}

/** The track's teal part, from `from` to `to` (in the slider's own units). */
function fill(input: HTMLInputElement, from: number, to: number): void {
  const min = Number(input.min);
  const span = Number(input.max) - min;
  const at = (v: number) => `${(((v - min) / span) * 100).toFixed(2)}%`;
  input.style.setProperty('--a', at(Math.min(from, to)));
  input.style.setProperty('--b', at(Math.max(from, to)));
}

interface Controls {
  el: HTMLElement;
  mute?: HTMLButtonElement;
  solo?: HTMLButtonElement;
  volume: HTMLInputElement;
  volumeOut: HTMLOutputElement;
  pan: HTMLInputElement;
  panOut: HTMLOutputElement;
  sends: { row: HTMLElement; on: HTMLButtonElement; amount: HTMLInputElement; out: HTMLOutputElement }[];
}

let ids = 0;

export class Mixer {
  readonly el = document.createElement('div');
  private state: MixerState = { channels: [] };
  private controls = new Map<string, Controls>();
  private view = loadView();
  private readonly pending = new Map<string, { channel: string; field: MixerField; value: number }>();
  private sending = false;
  private readonly host: MixerHost;

  constructor(host: MixerHost) {
    this.host = host;
    this.el.className = 'mx';
  }

  /** Reads the channels again from the engine (another score, or the playback settings changed). */
  async refresh(): Promise<void> {
    try {
      if (!(await this.host.ready())) {
        this.state = { channels: [] };
      } else {
        this.state = await this.host.engine.request('mixer', {});
      }
    } catch (error) {
      this.host.tell(t('mxFailed', error instanceof Error ? error.message : String(error)));
      return;
    }
    this.render();
  }

  /** The panel's "More options" menu: what the desktop's mixer menu shows or hides (MixerPanelContextMenuModel). */
  menu(): MenuNode[] {
    const toggle = (list: 'sends' | 'aux', index: number) => () => {
      this.view[list][index] = !this.view[list][index];
      try {
        localStorage.setItem(VIEW_STORE, JSON.stringify(this.view));
      } catch {
        // no storage here: the choice lasts until the page closes
      }
      this.render();
    };
    return [
      ...[0, 1].map((i): MenuNode => ({ label: t('mxAuxSendShow', i + 1), checked: this.view.sends[i], run: toggle('sends', i) })),
      'sep',
      ...[0, 1].map((i): MenuNode => ({ label: t('mxAuxChannelShow', i + 1), checked: this.view.aux[i], run: toggle('aux', i) })),
    ];
  }

  private shown(): MixerChannel[] {
    return this.state.channels.filter((c) => c.kind !== 'aux' || this.view.aux[c.index ?? 0]);
  }

  private render(): void {
    const channels = this.shown();
    const key = channels.map((c) => c.id).join('|') + `|${this.view.sends.join()}`;
    if (this.el.dataset.key !== key) this.build(channels, key);
    for (const channel of channels) this.update(channel);
  }

  private build(channels: MixerChannel[], key: string): void {
    const focused = document.activeElement instanceof HTMLElement && this.el.contains(document.activeElement) ? document.activeElement.dataset.mx : undefined;
    this.el.dataset.key = key;
    this.el.replaceChildren();
    this.controls.clear();
    if (!channels.length) {
      const empty = document.createElement('p');
      empty.className = 'empty';
      empty.textContent = t('mxNoScore');
      this.el.append(empty);
      return;
    }
    const auxes = this.state.channels.filter((c) => c.kind === 'aux');
    for (const channel of channels) {
      const title = titleOf(channel);
      const el = document.createElement('section');
      el.className = 'mx-ch';
      el.dataset.kind = channel.kind;
      const nameId = `mx-name-${++ids}`;
      el.setAttribute('aria-labelledby', nameId);
      const top = document.createElement('div');
      top.className = 'mx-top';
      const name = document.createElement('h3');
      name.className = 'mx-name';
      name.id = nameId;
      name.textContent = title;
      name.title = title;
      top.append(name);

      const toggleButton = (field: 'mute' | 'solo', icon: string, label: string) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = `b ic mx-t mx-${field}`;
        button.dataset.mx = `${channel.id}|${field}`;
        button.setAttribute('aria-label', `${title} ${label}`);
        button.title = label;
        button.innerHTML = `<svg class="i" aria-hidden="true"><use href="#${icon}" /></svg>`;
        button.addEventListener('click', () => {
          const on = button.getAttribute('aria-pressed') === 'true';
          this.send(channel.id, field, on ? 0 : 1);
        });
        top.append(button);
        return button;
      };
      // MixerMuteAndSoloSection: no solo for the master output and the metronome; an aux channel's solo is always
      // off there, so it is not shown. The master's mute changes nothing in the desktop (its item's mute goes
      // nowhere), so it is not shown either.
      const mute = channel.kind === 'master' ? undefined : toggleButton('mute', 'i-mute', t('mxMute'));
      const solo = channel.kind === 'master' || channel.kind === 'metronome' || channel.kind === 'aux' ? undefined : toggleButton('solo', 'i-solo', t('mxSolo'));
      el.append(top);

      const row = (label: string, field: string, min: number, max: number, step: number) => {
        const line = document.createElement('div');
        line.className = 'mx-row';
        const id = `mx-in-${++ids}`;
        const caption = document.createElement('label');
        caption.className = 'mx-l';
        caption.htmlFor = id;
        caption.textContent = label;
        const input = document.createElement('input');
        input.type = 'range';
        input.className = 'mx-r';
        input.id = id;
        input.min = String(min);
        input.max = String(max);
        input.step = String(step);
        input.dataset.mx = `${channel.id}|${field}`;
        input.setAttribute('aria-label', `${title} ${label}`);
        const out = document.createElement('output');
        out.className = 'mx-v';
        out.htmlFor.add(id);
        out.setAttribute('aria-hidden', 'true');
        line.append(caption, input, out);
        el.append(line);
        return { line, input, out };
      };

      const volume = row(t('mxVolume'), 'volume', -60, 12, 0.1);
      volume.input.addEventListener('input', () => {
        const value = Number(volume.input.value);
        this.showVolume(volume.input, volume.out, value);
        this.send(channel.id, 'volume', value);
      });
      // VolumeSlider: the keys step a whole dB (dragging, a tenth).
      volume.input.addEventListener('keydown', (event) => {
        const step = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 6, PageDown: -6 }[event.key];
        if (step === undefined) return;
        event.preventDefault();
        const value = Math.min(12, Math.max(-60, Math.round((Number(volume.input.value) + step) * 10) / 10));
        volume.input.value = String(value);
        this.showVolume(volume.input, volume.out, value);
        this.send(channel.id, 'volume', value);
      });
      const pan = row(t('mxPan'), 'balance', -100, 100, 1);
      pan.input.addEventListener('input', () => {
        const value = Number(pan.input.value);
        this.showPan(pan.input, pan.out, value);
        this.send(channel.id, 'balance', value / 100);
      });

      const sends: Controls['sends'] = [];
      channel.sends.forEach((_, index) => {
        if (!this.view.sends[index]) return;
        const send = row(auxName(auxes[index], index), `send${index}`, 0, 100, 1);
        send.line.classList.add('mx-send');
        const on = document.createElement('button');
        on.type = 'button';
        on.className = 'b mx-on';
        on.dataset.mx = `${channel.id}|send${index}-on`;
        on.setAttribute('aria-label', t('mxSendOn', `${title} ${auxName(auxes[index], index)}`));
        on.addEventListener('click', () => this.send(channel.id, `send${index}-on`, on.getAttribute('aria-pressed') === 'true' ? 0 : 1));
        send.line.insertBefore(on, send.input);
        send.input.addEventListener('input', () => {
          const value = Number(send.input.value);
          send.out.textContent = `${value}%`;
          send.input.setAttribute('aria-valuetext', `${value}%`);
          fill(send.input, 0, value);
          this.send(channel.id, `send${index}`, value / 100);
        });
        sends.push({ row: send.line, on, amount: send.input, out: send.out });
      });

      this.el.append(el);
      this.controls.set(channel.id, { el, mute, solo, volume: volume.input, volumeOut: volume.out, pan: pan.input, panOut: pan.out, sends });
    }
    if (focused) this.el.querySelector<HTMLElement>(`[data-mx="${CSS.escape(focused)}"]`)?.focus();
  }

  private showVolume(input: HTMLInputElement, out: HTMLOutputElement, db: number): void {
    const text = `${number(db, 1)} dB`;
    out.textContent = text;
    input.setAttribute('aria-valuetext', text);
    fill(input, -60, db);
  }

  private showPan(input: HTMLInputElement, out: HTMLOutputElement, value: number): void {
    const text = number(value, 0);
    out.textContent = text;
    input.setAttribute('aria-valuetext', text);
    fill(input, 0, value);
  }

  private update(channel: MixerChannel): void {
    const c = this.controls.get(channel.id);
    if (!c) return;
    // A control being moved keeps what the hand says; the engine gives back the same.
    const busy = (input: HTMLInputElement) => document.activeElement === input && this.pending.size > 0;
    c.el.classList.toggle('muted', channel.muted);
    if (c.mute) {
      c.mute.setAttribute('aria-pressed', String(channel.muted));
      // MixerMuteAndSoloSection: muted because another track is soloed, the mute cannot be pressed.
      c.mute.disabled = channel.muted && channel.forceMute;
    }
    if (c.solo) {
      c.solo.setAttribute('aria-pressed', String(channel.solo));
      c.solo.disabled = channel.muted && !channel.forceMute;
    }
    const db = Math.round(channel.volume * 10) / 10;
    if (!busy(c.volume)) c.volume.value = String(db);
    this.showVolume(c.volume, c.volumeOut, Number(c.volume.value));
    const pan = Math.round(channel.balance * 100);
    if (!busy(c.pan)) c.pan.value = String(pan);
    this.showPan(c.pan, c.panOut, Number(c.pan.value));
    const visible = channel.sends.map((_, i) => i).filter((i) => this.view.sends[i]);
    c.sends.forEach((send, n) => {
      const [amount, active] = channel.sends[visible[n]];
      const percent = Math.round(amount * 100);
      send.on.setAttribute('aria-pressed', String(active));
      send.row.classList.toggle('off', !active);
      if (!busy(send.amount)) send.amount.value = String(percent);
      send.out.textContent = `${send.amount.value}%`;
      send.amount.setAttribute('aria-valuetext', `${send.amount.value}%`);
      fill(send.amount, 0, Number(send.amount.value));
    });
  }

  /** Each change goes to the engine in order; while one is on its way, a newer value of the same control replaces
   *  the one waiting (a drag sends only what the engine can take). */
  private send(channel: string, field: MixerField, value: number): void {
    this.pending.set(`${channel}|${field}`, { channel, field, value });
    if (!this.sending) void this.flush();
  }

  private async flush(): Promise<void> {
    this.sending = true;
    try {
      if (!(await this.host.ready())) return;
      while (this.pending.size) {
        const [key, change] = this.pending.entries().next().value!;
        this.pending.delete(key);
        const { mixer, play } = await this.host.engine.request('mixerSet', change);
        this.state = mixer;
        this.host.changed(play);
      }
    } catch (error) {
      this.pending.clear();
      this.host.tell(t('mxFailed', error instanceof Error ? error.message : String(error)));
    } finally {
      this.sending = false;
    }
    this.render();
  }
}
