// The Mixer panel (MuseScore's MixerPanel, F10), downloaded when the panel first opens. What it shows and what each
// control does is MuseScore's MixerPanelModel and MixerChannelItem, which the engine follows (leve_mixer and
// leve_mixer_set in tools/leve/engine/leveplayback.cpp): the score's tracks in the desktop's order, the aux channels
// and the master output, each with its volume, pan, mute and solo, and a track's aux sends. It needs no sound: what
// changes is the score's (saved in its audiosettings.json) and reaches the audio engine at once when it plays.
// The arrangement is the Melodraft's, for a side panel and for touch: one channel under the other, each a few rows.
// The meters (VolumePressureMeter) show what the audio engine streams while it plays, only while the panel is shown.
import './mixer.css';
import { button, makeDialog } from './dialog';
import type { EngineClient } from './engineClient';
import { langTag, t } from './i18n';
import { openMenu, type MenuNode } from './menus';
import type { MixerChannel, MixerField, MixerSound, MixerState, PlayState } from './protocol';
import type { SoundCategory, SoundFontIndex } from './soundParts';

export interface MixerHost {
  engine: EngineClient;
  /** Waits until the engine has the score of the tab shown open; false when no score is shown. */
  ready(): Promise<boolean>;
  /** The mixer changed the score's mixer, and maybe the playback settings (the metronome's mute is the metronome). */
  changed(play: PlayState): void;
  tell(text: string): void;
  /** The sound font's index (its presets' names, MS Basic's categories), or null when the app has no sound. */
  soundIndex(): Promise<SoundFontIndex | null>;
  /** Before a track's new sound goes to the engine: the part of the sound font it plays reaches the audio engine,
   *  if it is running (`sound` is the audio engine's id of the sound). */
  beforeSound(channel: string, sound: string): Promise<void>;
  /** Item L10s: "Playback setup" of the panel's menu (the dialog of the View menu's item). */
  playbackSetup(): void;
}

/** The mixer's sections that can be shown or hidden (MixerSectionType). */
const SECTIONS = ['labels', 'sound', 'fx', 'pan', 'volume', 'fader', 'muteSolo', 'title'] as const;
type Section = (typeof SECTIONS)[number];

/** What the desktop's mixer shows (PlaybackConfiguration): every section but the volume's number, the aux send of
 *  the reverb (the first), no aux channel. The app's setting, as there; kept in the browser. */
interface View {
  sends: boolean[];
  aux: boolean[];
  sections: Record<Section, boolean>;
}
const VIEW_STORE = 'notavia-mixer';
function loadView(): View {
  const view: View = { sends: [true, false], aux: [false, false], sections: Object.fromEntries(SECTIONS.map((s) => [s, s !== 'volume'])) as Record<Section, boolean> };
  try {
    const kept = JSON.parse(localStorage.getItem(VIEW_STORE) ?? 'null') as Partial<View> | null;
    if (Array.isArray(kept?.sends)) view.sends = [0, 1].map((i) => kept.sends![i] === true);
    if (Array.isArray(kept?.aux)) view.aux = [0, 1].map((i) => kept.aux![i] === true);
    for (const section of SECTIONS) {
      if (typeof kept?.sections?.[section] === 'boolean') view.sections[section] = kept.sections[section];
    }
  } catch {
    // no storage here: the defaults
  }
  return view;
}

/** MixerPanelContextMenuModel's titles of the sections. */
const SECTION_TITLES: Record<Section, Parameters<typeof t>[0]> = {
  labels: 'mxLabels',
  sound: 'mxSound',
  fx: 'mxAudioFx',
  pan: 'mxPan',
  volume: 'mxVolume',
  fader: 'mxFader',
  muteSolo: 'mxMuteSolo',
  title: 'mxName',
};

/** A title for the menus, where "&" marks the letter that runs an item. */
const plain = (text: string) => text.replaceAll('&', '&&');

/** The SoundFont's name of the audio engine's sound font file ("MS Basic.sf3" is "MS Basic"). */
const fontNameOf = (index: SoundFontIndex) => index.file.replace(/\.[^.]*$/, '');

/**
 * The sound menu of a track, as InputResourceItem builds it from the audio engine's resources (FluidResolver: each
 * SoundFont chosen automatically, and each of its presets). The web has only MuseScore's own SoundFont, no Muse
 * Sounds and no VST: the current sound, then "SoundFonts", then "Get more sounds". `choose` gets the font's name,
 * the preset's bank and program (-1 to choose automatically) and its name.
 */
function soundMenu(index: SoundFontIndex, current: MixerSound, choose: (font: string, bank: number, program: number, name: string) => void): MenuNode[] {
  const font = fontNameOf(index);
  const isCurrentFont = current.font === font || current.id === font;
  const presets = new Map(index.presets.map(([bank, program, , name]) => [`${bank}:${program}`, name]));
  const isCurrent = (bank: number, program: number) => isCurrentFont && current.bank === bank && current.program === program;
  const preset = (bank: number, program: number): MenuNode => {
    // buildMsBasicItem: a preset without a name has "Bank %1, preset %2"
    const name = presets.get(`${bank}:${program}`) || t('mxBankPreset', bank, program);
    return { label: plain(name), checked: isCurrent(bank, program), run: () => choose(font, bank, program, presets.get(`${bank}:${program}`) ?? '') };
  };
  let items: MenuNode[];
  if (index.categories) {
    // buildMsBasicMenuItem: MS_BASIC_PRESET_CATEGORIES, without the presets the font has not and those named "Expr."
    const category = ([title, list]: SoundCategory): { node: MenuNode; current: boolean } => {
      const sub: MenuNode[] = [];
      let current = false;
      for (const item of list) {
        if (typeof item[0] === 'string') {
          const inner = category(item as SoundCategory);
          sub.push(inner.node);
          current ||= inner.current;
        } else {
          const [bank, program] = item as [number, number];
          if (!presets.has(`${bank}:${program}`) || (presets.get(`${bank}:${program}`) ?? '').includes('Expr.')) continue;
          sub.push(preset(bank, program));
          current ||= isCurrent(bank, program);
        }
      }
      return { node: { label: plain(title), checked: current, sub: () => sub }, current };
    };
    items = index.categories.map((c) => category(c).node);
  } else {
    // buildSoundFontMenuItem: the presets by bank
    const banks = new Map<number, number[]>();
    for (const [bank, program] of index.presets) banks.set(bank, [...(banks.get(bank) ?? []), program]);
    items = [...banks.keys()]
      .sort((a, b) => a - b)
      .map((bank) => {
        const programs = banks.get(bank)!.sort((a, b) => a - b);
        return {
          label: t('mxBank', bank),
          checked: programs.some((p) => isCurrent(bank, p)),
          sub: () => programs.map((program) => preset(bank, program)),
        };
      });
  }
  const fontItems: MenuNode[] = [{ label: t('mxChooseAuto'), checked: isCurrentFont && current.bank < 0, run: () => choose(font, -1, -1, '') }, 'sep', ...items];
  return [
    { label: plain(current.title), checked: true, run: () => {} },
    'sep',
    { label: t('mxSoundFonts'), checked: current.fluid, sub: () => [{ label: plain(font), checked: isCurrentFont, sub: () => fontItems }] },
    'sep',
    { label: t('mxMoreSounds'), run: () => window.open(MORE_SOUNDS, '_blank', 'noopener') },
  ];
}

/** An effect slot of a channel (OutputResourceItem): its order in the chain, its effect's id ('' when blank) and
 *  whether the effect is on. */
type FxSlot = [order: number, id: string, active: boolean];

/** MixerChannelItem's OUTPUT_RESOURCE_COUNT_LIMIT */
const FX_SLOT_LIMIT = 4;

/**
 * The effect slots each shown channel has (MixerPanelModel::updateOutputResourceItemCount and
 * MixerChannelItem::setOutputResourceItemCount): as many as the longest chain of the shown channels reaches, plus a
 * blank one, at most 4; each channel's effects, then blank slots in the orders resolveNewBlankOutputResourceItemOrder
 * gives them.
 */
function fxSlots(channels: MixerChannel[]): Map<string, FxSlot[]> {
  let longest = 0;
  for (const channel of channels) {
    if (channel.fx.length) longest = Math.max(longest, channel.fx[channel.fx.length - 1][0] + 1);
  }
  const count = Math.min(longest + 1, FX_SLOT_LIMIT);
  const result = new Map<string, FxSlot[]>();
  for (const channel of channels) {
    const slots = new Map<number, FxSlot>(channel.fx.map((slot) => [slot[0], slot]));
    while (slots.size < count) {
      const last = Math.max(-1, ...slots.keys());
      let order = last + 1;
      if (last >= FX_SLOT_LIMIT - 1) {
        order = [...Array(FX_SLOT_LIMIT).keys()].find((o) => !slots.has(o)) ?? FX_SLOT_LIMIT - 1;
      }
      slots.set(order, [order, '', false]);
    }
    const sorted = [...slots.values()].sort((a, b) => a[0] - b[0]);
    // removeBlankSlotsFromEnd
    while (sorted.length > count && !sorted[sorted.length - 1][1]) sorted.pop();
    result.set(channel.id, sorted);
  }
  return result;
}

/**
 * An effect slot's menu (OutputResourceItem::requestAvailableResources): the current effect, "No effect", the
 * audio engine's effects by vendor (on the web only Muse's "Muse Reverb"), and "Get more effects".
 */
function fxMenu(effects: MixerState['effects'], slot: FxSlot, choose: (effect: string) => void): MenuNode[] {
  const [, current] = slot;
  const vendors = new Map<string, string[]>();
  for (const [id, vendor] of effects) vendors.set(vendor, [...(vendors.get(vendor) ?? []), id]);
  const currentVendor = effects.find(([id]) => id === current)?.[1];
  return [
    ...(current ? [{ label: plain(current), checked: true, run: () => {} }, 'sep' as const] : []),
    { label: t('mxNoFx'), checked: !current, run: () => choose('') },
    ...(vendors.size ? ['sep' as const] : []),
    ...[...vendors].map(
      ([vendor, ids]): MenuNode => ({
        label: plain(vendor),
        checked: vendor === currentVendor,
        sub: () => [...ids].sort((a, b) => a.localeCompare(b)).map((id) => ({ label: plain(id), checked: id === current, run: () => choose(id) })),
      }),
    ),
    'sep',
    { label: t('mxMoreFx'), run: () => window.open(MORE_EFFECTS, '_blank', 'noopener') },
  ];
}

/** OutputResourceItem's "Get more effects": MuseHub's page of plugins. */
const MORE_EFFECTS = 'https://www.musehub.com/plugins?utm_medium=Referral&utm_source=mss&utm_campaign=MH_WW_REF_MSS_DESKTOP_ALL_261026_crosslink&utm_content=mixer_fx';

/** The desktop's "Don't show again" of the question before a new sound takes sound flags away
 *  (PlaybackConfiguration::needToShowResetSoundFlagsWhenChangeSoundWarning), kept in the browser. */
const SOUND_FLAGS_STORE = 'notavia-sound-flags-warning';

/**
 * MixerChannelItem::askAboutChangingSound: before a track whose part has sound flags gets another sound, the warning
 * with "Change sound" and "Don't show again". True to go on.
 */
function askAboutChangingSound(): Promise<boolean> {
  return new Promise((resolve) => {
    const dialog = makeDialog('ask-dlg', t('mxChangeSoundAsk'));
    const text = document.createElement('p');
    text.className = 'dlg-text';
    text.textContent = t('mxChangeSoundText');
    const check = document.createElement('label');
    check.className = 'dlg-check';
    const box = document.createElement('input');
    box.type = 'checkbox';
    const caption = document.createElement('span');
    caption.textContent = t('dontShowAgain');
    check.append(box, caption);
    dialog.body.append(text, check);
    const change = button(t('mxChangeSound'), 'btn primary');
    let go = false;
    change.addEventListener('click', () => {
      go = true;
      if (box.checked) {
        try {
          localStorage.setItem(SOUND_FLAGS_STORE, 'off');
        } catch {
          // no storage here: asked again next time
        }
      }
      dialog.el.close();
    });
    dialog.foot.append(dialog.cancel, change);
    dialog.el.addEventListener('close', () => {
      dialog.el.remove();
      resolve(go);
    });
    document.body.append(dialog.el);
    dialog.el.showModal();
    change.focus();
  });
}

function soundFlagsWarningOn(): boolean {
  try {
    return localStorage.getItem(SOUND_FLAGS_STORE) !== 'off';
  } catch {
    return true;
  }
}

/** InputResourceItem's "Get more sounds": MuseHub's page of sounds (GlobalConfiguration::museHubWebUrl). */
const MORE_SOUNDS = 'https://www.musehub.com/muse-sounds?utm_medium=Referral&utm_source=mss&utm_campaign=MH_WW_REF_MSS_DESKTOP_ALL_261026_crosslink&utm_content=mixer_sounds';

const number = (value: number, digits: number) =>
  value.toLocaleString(langTag, { minimumFractionDigits: digits, maximumFractionDigits: digits }).replace('-', '−');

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

/** The track's cobalt part, from `from` to `to` (in the slider's own units). */
function fill(input: HTMLInputElement, from: number, to: number): void {
  const min = Number(input.min);
  const span = Number(input.max) - min;
  const at = (v: number) => `${(((v - min) / span) * 100).toFixed(2)}%`;
  input.style.setProperty('--a', at(Math.min(from, to)));
  input.style.setProperty('--b', at(Math.max(from, to)));
}

/** MixerChannelItem's MIN_DISPLAYED_DBFS and MAX_DISPLAYED_DBFS: the meter's scale, in dBFS. */
const METER_MIN = -60;
const METER_MAX = 0;

/** A side's bar of a meter: the cover over the part the level does not reach, and the bar, which shows clipping. */
interface MeterSide {
  bar: HTMLElement;
  cover: HTMLElement;
  /** What is drawn: the share of the scale (0 to 1) and whether it clips. */
  at: number;
  clip: boolean;
}

interface Controls {
  el: HTMLElement;
  meter: [MeterSide, MeterSide];
  mute?: HTMLButtonElement;
  solo?: HTMLButtonElement;
  sound?: HTMLButtonElement;
  volume: HTMLInputElement;
  volumeOut: HTMLOutputElement;
  pan: HTMLInputElement;
  panOut: HTMLOutputElement;
  sends: { row: HTMLElement; on: HTMLButtonElement; amount: HTMLInputElement; out: HTMLOutputElement }[];
  fx: { order: number; on?: HTMLButtonElement; pick: HTMLButtonElement }[];
}

let ids = 0;

export class Mixer {
  readonly el = document.createElement('div');
  private state: MixerState = { channels: [], effects: [] };
  private slots = new Map<string, FxSlot[]>();
  private controls = new Map<string, Controls>();
  private view = loadView();
  private readonly pending = new Map<string, { channel: string; field: MixerField; value: number }>();
  private sending = false;
  private readonly host: MixerHost;
  /** The pressure of each side of each channel (dBFS), as the audio engine sent it last. */
  private readonly levels = new Map<string, [number, number]>();
  /** The channels whose meters wait for the next frame. */
  private readonly dirty = new Set<string>();
  private frame = 0;
  /** The panel is open in a tab on screen; the engine is told whether to send the meters (`metersOn`). */
  private shownOnScreen = false;
  private metersOn = false;

  constructor(host: MixerHost) {
    this.host = host;
    this.el.className = 'mx';
  }

  /** Edit > Preferences > "Reset preferences" removed what the panel shows: it shows the desktop's sections again. */
  resetView(): void {
    this.view = loadView();
    this.render();
  }

  /** Reads the channels again from the engine (another score, or the playback settings changed). */
  async refresh(): Promise<void> {
    const before = this.state.channels.map((c) => c.id).join('|');
    try {
      if (!(await this.host.ready())) {
        this.state = { channels: [], effects: [] };
      } else {
        this.state = await this.host.engine.request('mixer', {});
      }
    } catch (error) {
      this.host.tell(t('mxFailed', error instanceof Error ? error.message : String(error)));
      return;
    }
    // Another score: its tracks' meters start at the bottom.
    if (this.state.channels.map((c) => c.id).join('|') !== before) this.levels.clear();
    this.render();
  }

  /** Whether the panel is open in a tab on screen. The meters cost nothing otherwise: the engine sends none and no
   *  frame is drawn (they are also off while "View" hides the fader, where the desktop has them). */
  show(onScreen: boolean): void {
    this.shownOnScreen = onScreen;
    this.syncMeters();
  }

  private syncMeters(): void {
    const on = this.shownOnScreen && this.view.sections.fader;
    if (on === this.metersOn) return;
    this.metersOn = on;
    if (!on) {
      cancelAnimationFrame(this.frame);
      this.frame = 0;
      this.dirty.clear();
      this.levels.clear();
      for (const id of this.controls.keys()) this.drawMeter(id);
    }
    this.host.engine.request('mixerMeters', { on }).catch(() => {});
  }

  /** The worker's MetersEvent: drawn at the next frame, once for all that came before it. */
  meters(levels: Record<string, [number, number]>): void {
    if (!this.metersOn) return;
    for (const [id, level] of Object.entries(levels)) {
      this.levels.set(id, level);
      this.dirty.add(id);
    }
    if (!this.frame) {
      this.frame = requestAnimationFrame(() => {
        this.frame = 0;
        for (const id of this.dirty) this.drawMeter(id);
        this.dirty.clear();
      });
    }
  }

  /**
   * MixerChannelItem::subscribeOnAudioSignalChanges and VolumePressureMeter: each side's pressure, clamped to -60 to
   * 0 dBFS, fills its bar in proportion to the dB; at 0 the overload mark lights. A muted channel's stays at the
   * bottom (the desktop resets it on mute and ignores what is still on its way).
   */
  private drawMeter(id: string): void {
    const c = this.controls.get(id);
    if (!c) return;
    const muted = this.state.channels.find((channel) => channel.id === id)?.muted ?? false;
    const level = muted ? undefined : this.levels.get(id);
    c.meter.forEach((side, n) => {
      const db = Math.min(METER_MAX, Math.max(METER_MIN, level?.[n] ?? METER_MIN));
      const at = (db - METER_MIN) / (METER_MAX - METER_MIN);
      const clip = db >= METER_MAX;
      if (at !== side.at) {
        side.at = at;
        side.cover.style.transform = `scaleX(${(1 - at).toFixed(4)})`;
      }
      if (clip !== side.clip) {
        side.clip = clip;
        side.bar.classList.toggle('clip', clip);
      }
    });
  }

  /** The panel's "More options" menu: what the desktop's mixer menu shows or hides (MixerPanelContextMenuModel). */
  menu(): MenuNode[] {
    const changed = () => {
      try {
        localStorage.setItem(VIEW_STORE, JSON.stringify(this.view));
      } catch {
        // no storage here: the choice lasts until the page closes
      }
      this.render();
      this.syncMeters();
    };
    const toggle = (list: 'sends' | 'aux', index: number) => () => {
      this.view[list][index] = !this.view[list][index];
      changed();
    };
    const section = (name: Section): MenuNode => ({
      label: t(SECTION_TITLES[name]),
      checked: this.view.sections[name],
      run: () => {
        this.view.sections[name] = !this.view.sections[name];
        changed();
      },
    });
    // The desktop's order: labels, sound, effects, the aux sends, the aux channels, pan, volume, fader, mute and
    // solo, name.
    const view = (): MenuNode[] => [
      section('labels'),
      section('sound'),
      section('fx'),
      ...[0, 1].map((i): MenuNode => ({ label: t('mxAuxSendShow', i + 1), checked: this.view.sends[i], run: toggle('sends', i) })),
      ...[0, 1].map((i): MenuNode => ({ label: t('mxAuxChannelShow', i + 1), checked: this.view.aux[i], run: toggle('aux', i) })),
      ...(['pan', 'volume', 'fader', 'muteSolo', 'title'] as const).map(section),
    ];
    return [
      { label: t('mxPlaybackSetup'), run: () => this.host.playbackSetup() },
      { label: t('mxView'), sub: view },
    ];
  }

  private shown(): MixerChannel[] {
    return this.state.channels.filter((c) => c.kind !== 'aux' || this.view.aux[c.index ?? 0]);
  }

  private render(): void {
    for (const section of SECTIONS) this.el.classList.toggle(`no-${section}`, !this.view.sections[section]);
    const channels = this.shown();
    this.slots = fxSlots(channels);
    const fxKey = (id: string) => (this.slots.get(id) ?? []).map(([order, effect]) => `${order}${effect ? '+' : '-'}`).join('');
    const key = channels.map((c) => `${c.id}:${fxKey(c.id)}`).join('|') + `|${this.view.sends.join()}`;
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

      // MixerSoundSection: a track's sound, as a menu (InputResourceItem)
      let sound: HTMLButtonElement | undefined;
      if (channel.sound) {
        const line = document.createElement('div');
        line.className = 'mx-row mx-sound';
        const caption = document.createElement('span');
        caption.className = 'mx-l';
        caption.id = `mx-l-${++ids}`;
        caption.textContent = t('mxSound');
        sound = document.createElement('button');
        sound.type = 'button';
        sound.className = 'b mx-snd';
        sound.dataset.mx = `${channel.id}|sound`;
        sound.setAttribute('aria-haspopup', 'menu');
        sound.setAttribute('aria-expanded', 'false');
        sound.innerHTML = '<span class="mx-snd-t"></span><svg class="i" aria-hidden="true"><use href="#i-chev" /></svg>';
        const button = sound;
        const open = async (focus: 'first' | 'last' | 'none') => {
          const index = await this.host.soundIndex().catch(() => null);
          const current = this.state.channels.find((c) => c.id === channel.id)?.sound;
          if (!index || !current) {
            this.host.tell(t('mxNoSounds'));
            return;
          }
          const nodes = soundMenu(index, current, (font, bank, program, name) => void this.changeSound(channel.id, font, bank, program, name));
          openMenu(nodes, button, { label: `${title} ${t('mxSound')}`, focus });
        };
        sound.addEventListener('click', (event) => {
          if (button.getAttribute('aria-expanded') === 'true') return;
          void open((event as PointerEvent).pointerType === 'mouse' ? 'none' : 'first');
        });
        sound.addEventListener('keydown', (event) => {
          if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
          event.preventDefault();
          void open(event.key === 'ArrowDown' ? 'first' : 'last');
        });
        line.append(caption, sound);
        el.append(line);
      }

      // MixerFxSection: the channel's effect slots (AudioResourceControl): a switch for an effect, and the menu that
      // picks it. Muse Reverb has no editor of its own (MixerChannelItem opens only a VST's), so its title opens the
      // menu too.
      const fx: Controls['fx'] = [];
      (this.slots.get(channel.id) ?? []).forEach(([order, effect], n) => {
        const line = document.createElement('div');
        line.className = 'mx-row mx-fx';
        const caption = document.createElement('span');
        caption.className = 'mx-l';
        caption.textContent = n ? '' : t('mxAudioFx');
        caption.setAttribute('aria-hidden', 'true');
        let on: HTMLButtonElement | undefined;
        if (effect) {
          on = document.createElement('button');
          on.type = 'button';
          on.className = 'b mx-on';
          on.dataset.mx = `${channel.id}|fx${order}-on`;
          const toggle = on;
          on.addEventListener('click', () => void this.changeFx(channel.id, order, { active: toggle.getAttribute('aria-pressed') !== 'true' }));
        }
        const pick = document.createElement('button');
        pick.type = 'button';
        pick.className = 'b mx-snd mx-fxb';
        pick.dataset.mx = `${channel.id}|fx${order}`;
        pick.setAttribute('aria-haspopup', 'menu');
        pick.setAttribute('aria-expanded', 'false');
        pick.innerHTML = '<span class="mx-snd-t"></span><svg class="i" aria-hidden="true"><use href="#i-chev" /></svg>';
        const open = (focus: 'first' | 'last' | 'none') => {
          const slot = this.slots.get(channel.id)?.find(([o]) => o === order);
          if (!slot) return;
          const nodes = fxMenu(this.state.effects, slot, (id) => void this.changeFx(channel.id, order, { effect: id }));
          openMenu(nodes, pick, { label: `${title} ${t('mxAudioFx')} ${n + 1}`, focus });
        };
        pick.addEventListener('click', (event) => {
          if (pick.getAttribute('aria-expanded') === 'true') return;
          open((event as PointerEvent).pointerType === 'mouse' ? 'none' : 'first');
        });
        pick.addEventListener('keydown', (event) => {
          if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
          event.preventDefault();
          open(event.key === 'ArrowDown' ? 'first' : 'last');
        });
        line.append(caption, on ?? document.createElement('span'), pick);
        el.append(line);
        fx.push({ order, on, pick });
      });

      const volume = row(t('mxVolume'), 'volume', -60, 12, 0.1);
      volume.line.classList.add('mx-vol');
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
      // MixerFaderSection's two VolumePressureMeters, left over right, under the fader.
      const meterRow = document.createElement('div');
      meterRow.className = 'mx-row mx-meter';
      meterRow.setAttribute('aria-hidden', 'true');
      const meterEl = document.createElement('div');
      meterEl.className = 'mx-m';
      const side = (): MeterSide => {
        const bar = document.createElement('i');
        const cover = document.createElement('b');
        bar.append(cover);
        meterEl.append(bar);
        return { bar, cover, at: 0, clip: false };
      };
      const meter: [MeterSide, MeterSide] = [side(), side()];
      const spacer = document.createElement('span');
      spacer.className = 'mx-l';
      meterRow.append(spacer, meterEl);
      el.append(meterRow);

      const pan = row(t('mxPan'), 'balance', -100, 100, 1);
      pan.line.classList.add('mx-pan');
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
      this.controls.set(channel.id, { el, meter, mute, solo, sound, volume: volume.input, volumeOut: volume.out, pan: pan.input, panOut: pan.out, sends, fx });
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
    this.drawMeter(channel.id);
    if (c.sound && channel.sound) {
      c.sound.querySelector('.mx-snd-t')!.textContent = channel.sound.title;
      c.sound.title = channel.sound.title;
      c.sound.setAttribute('aria-label', `${titleOf(channel)} ${t('mxSound')}: ${channel.sound.title}`);
    }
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
    const slots = this.slots.get(channel.id) ?? [];
    c.fx.forEach(({ order, on, pick }, n) => {
      const [, effect, active] = slots.find(([o]) => o === order) ?? [order, '', false];
      const shown = effect || t('mxNoFx');
      pick.querySelector('.mx-snd-t')!.textContent = shown;
      pick.classList.toggle('blank', !effect);
      pick.title = shown;
      pick.setAttribute('aria-label', `${titleOf(channel)} ${t('mxAudioFx')} ${n + 1}: ${shown}`);
      if (on) {
        on.setAttribute('aria-pressed', String(active));
        on.setAttribute('aria-label', t('mxFxOn', `${titleOf(channel)} ${effect}`));
        on.title = t('mxFxOn', effect);
        pick.closest('.mx-fx')!.classList.toggle('off', !active);
      }
    });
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

  /** A track's new sound (InputResourceItem::handleMenuItem, then MixerChannelItem and MixerPanelModel): the part of
   *  the sound font it plays is downloaded first, then the engine has it, and the audio engine if it plays. */
  private async changeSound(channel: string, font: string, bank: number, program: number, name: string): Promise<void> {
    try {
      if (!(await this.host.ready())) return;
      // InputResourceItem::handleMenuItem: the same sound again changes nothing, and is not asked about
      const current = this.state.channels.find((c) => c.id === channel)?.sound;
      if (current?.fluid && current.id === (bank < 0 ? font : `${font}\\${bank}\\${program}`)) return;
      if (soundFlagsWarningOn() && (await this.host.engine.request('mixerSoundFlags', { channel })) && !(await askAboutChangingSound())) return;
      // FluidResolver's id of the sound
      await this.host.beforeSound(channel, bank < 0 ? font : `${font}\\${bank}\\${program}`);
      const { mixer, play } = await this.host.engine.request('mixerSound', { channel, font, bank, program, name });
      this.state = mixer;
      this.host.changed(play);
    } catch (error) {
      this.host.tell(t('mxFailed', error instanceof Error ? error.message : String(error)));
    }
    this.render();
  }

  /** An effect slot changed (OutputResourceItem: another effect, or its switch), sent with the slots the channel
   *  shows, as MixerChannelItem sends its whole chain. */
  private async changeFx(channel: string, order: number, change: { effect?: string; active?: boolean }): Promise<void> {
    try {
      if (!(await this.host.ready())) return;
      const slots = (this.slots.get(channel) ?? []).map(([o]) => o);
      const { mixer, play } = await this.host.engine.request('mixerFx', { channel, slots, order, ...change });
      this.state = mixer;
      this.host.changed(play);
    } catch (error) {
      this.host.tell(t('mxFailed', error instanceof Error ? error.message : String(error)));
    }
    this.render();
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
