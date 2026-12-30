// Item L55: the sound of an instrument's chord symbols, chosen where it is looked for: the instrument's settings in the
// Layout panel, the chord symbol's Properties and its channel in the Mixer, one menu and one value. By itself it is the
// desktop's (a piano, or a guitar for an instrument with strings to pluck), it can be the staff's own, which follows it,
// or any of the sound font's.
import type { EngineClient } from './engineClient';
import { t } from './i18n';
import { closeMenus, openMenu, type MenuNode } from './menus';
import type { MixerChannel, MixerSound, MixerState, PlayState } from './protocol';
import type { SoundCategory, SoundFontIndex } from './soundParts';
import './chordSound.css';

/** What a change of a track's sound needs from the page (the Mixer, and here). */
export interface SoundHost {
  engine: EngineClient;
  /** Waits until the engine has the score of the tab shown open; false when no score is shown. */
  ready(): Promise<boolean>;
  /** The score's mixer changed, and maybe the playback settings (the metronome's mute is the metronome). */
  changed(play: PlayState): void;
  tell(text: string): void;
  /** The sound font's index (its presets' names, MS Basic's categories), or null when the app has no sound. */
  soundIndex(): Promise<SoundFontIndex | null>;
  /** Before a track's new sound goes to the engine: the part of the sound font it plays reaches the audio engine,
   *  if it is running (`sound` is the audio engine's id of the sound). */
  beforeSound(channel: string, sound: string): Promise<void>;
}

/** The SoundFont's name (empty: the staff's own sound, for chord symbols), the preset's bank and program (-1: chosen by
 *  itself) and its name. */
export type SoundChoice = [font: string, bank: number, program: number, name: string];

/** A title for the menus, where "&" marks the letter that runs an item. */
const plain = (text: string) => text.replaceAll('&', '&&');

/** The SoundFont's name of the audio engine's sound font file ("MS Basic.sf3" is "MS Basic"). */
export const fontNameOf = (index: SoundFontIndex) => index.file.replace(/\.[^.]*$/, '');

/** FluidResolver's id of a sound. */
export const soundId = ([font, bank, program]: SoundChoice) => (bank < 0 ? font : `${font}\\${bank}\\${program}`);

/** The sound font's presets as the desktop's mixer lists them (InputResourceItem), the one of `current` checked. */
export function presetNodes(index: SoundFontIndex, current: MixerSound | null, choose: (...choice: SoundChoice) => void): MenuNode[] {
  const font = fontNameOf(index);
  const presets = new Map(index.presets.map(([bank, program, , name]) => [`${bank}:${program}`, name]));
  const isCurrent = (bank: number, program: number) => current?.font === font && current.bank === bank && current.program === program;
  const preset = (bank: number, program: number): MenuNode => {
    // buildMsBasicItem: a preset without a name has "Bank %1, preset %2"
    const name = presets.get(`${bank}:${program}`) || t('mxBankPreset', bank, program);
    return { label: plain(name), checked: isCurrent(bank, program), run: () => choose(font, bank, program, presets.get(`${bank}:${program}`) ?? '') };
  };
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
    return index.categories.map((c) => category(c).node);
  }
  // buildSoundFontMenuItem: the presets by bank
  const banks = new Map<number, number[]>();
  for (const [bank, program] of index.presets) banks.set(bank, [...(banks.get(bank) ?? []), program]);
  return [...banks.keys()]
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

const isSame = (channel: MixerChannel) => !!channel.chords?.same;
/** The desktop's own choice: no preset, and no sound the web has not (a Muse Sounds one keeps its name). */
const isAuto = (channel: MixerChannel) => !isSame(channel) && !!channel.sound?.fluid && channel.sound.bank < 0;
const autoName = (channel: MixerChannel) => t(channel.chords?.guitar ? 'csGuitar' : 'csPiano');

/** The sound a part's chord symbols play, in words. */
export function chordSoundText(channel: MixerChannel): string {
  if (isAuto(channel)) return t('csAuto', autoName(channel));
  const title = channel.sound?.title ?? '';
  return isSame(channel) ? t('csSameNow', channel.sound && channel.sound.bank < 0 ? autoName(channel) : title) : title;
}

/** The three choices, for the chord symbols of one part, or of several selected ones. */
export function chordSoundNodes(index: SoundFontIndex, channels: MixerChannel[], choose: (...choice: SoundChoice) => void): MenuNode[] {
  const other = !channels.some((channel) => isAuto(channel) || isSame(channel));
  const first = channels[0].sound ?? null;
  const names = [...new Set(channels.map(autoName))];
  const drums = channels.some((channel) => !channel.chords?.staff);
  return [
    { label: plain(t('csAuto', names.join(' / '))), checked: channels.every(isAuto), run: () => choose(fontNameOf(index), -1, -1, '') },
    {
      label: plain(t('csSame')),
      checked: channels.every(isSame),
      disabled: drums,
      hint: t('csNoDrums'),
      run: () => choose('', -1, -1, ''),
    },
    {
      label: plain(t('csOther')),
      checked: other,
      sub: () => presetNodes(index, other && channels.every((channel) => channel.sound?.id === first?.id) ? first : null, choose),
    },
  ];
}

/** Gives the chord symbols of `channels` a sound: the part of the sound font it plays is downloaded first, then the engine
 *  has it, and the audio engine if it plays. Returns the mixer then, or null when it failed (told). */
export async function changeChordSound(host: SoundHost, channels: MixerChannel[], choice: SoundChoice): Promise<MixerState | null> {
  let state: MixerState | null = null;
  const [font, bank, program, name] = choice;
  try {
    if (!(await host.ready())) return null;
    for (const channel of channels) {
      const { id, chords, sound } = channel;
      // (the same choice again changes nothing, as in InputResourceItem::handleMenuItem)
      if (font ? !isSame(channel) && sound?.fluid && sound.id === soundId(choice) : isSame(channel)) continue;
      await host.beforeSound(id, font ? soundId(choice) : (chords?.staff?.id ?? ''));
      const { mixer, play } = await host.engine.request('mixerSound', { channel: id, font, bank, program, name });
      state = mixer;
      host.changed(play);
    }
  } catch (error) {
    host.tell(t('csFailed', error instanceof Error ? error.message : String(error)));
  }
  return state;
}

let ids = 0;

/** The button with the sound of the chord symbols of some parts, which opens the choices. */
export class ChordSoundPicker {
  /** Its title and the button, one above the other. */
  readonly title = document.createElement('span');
  readonly button = document.createElement('button');
  private channels: MixerChannel[] = [];
  private parts: string[] = [];
  private asked = 0;
  private readonly host: SoundHost;

  constructor(host: SoundHost) {
    this.host = host;
    this.title.id = `cs-title-${++ids}`;
    this.title.textContent = t('csTitle');
    const { button } = this;
    button.type = 'button';
    button.id = `cs-${ids}`;
    button.className = 'chord-snd';
    button.dataset.set = 'chord-sound';
    button.setAttribute('aria-haspopup', 'menu');
    button.setAttribute('aria-expanded', 'false');
    button.setAttribute('aria-labelledby', `${this.title.id} ${button.id}`);
    button.disabled = true;
    button.addEventListener('click', (event) => {
      if (button.getAttribute('aria-expanded') === 'true') closeMenus();
      else void this.open((event as PointerEvent).pointerType === 'mouse' ? 'none' : 'first');
    });
    button.addEventListener('keydown', (event) => {
      if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
      event.preventDefault();
      void this.open(event.key === 'ArrowDown' ? 'first' : 'last');
    });
  }

  /** Shows the sound of the chord symbols of these parts (their ids). */
  async show(parts: string[]): Promise<void> {
    const ask = ++this.asked;
    this.parts = parts;
    const state = await this.host.engine.request('mixer', {}).catch(() => null);
    if (state && ask === this.asked) this.render(state);
  }

  private render(state: MixerState): void {
    this.channels = state.channels.filter((channel) => channel.kind === 'chords' && this.parts.some((part) => channel.id === `track:${part}:chord_symbols`));
    const texts = [...new Set(this.channels.map(chordSoundText))];
    const text = texts.length > 1 ? t('csSeveral') : (texts[0] ?? '');
    this.button.textContent = text;
    this.button.title = text;
    this.button.disabled = !texts.length;
  }

  private async open(focus: 'first' | 'last' | 'none'): Promise<void> {
    const index = await this.host.soundIndex().catch(() => null);
    if (!index || !this.channels.length) {
      this.host.tell(t('mxNoSounds'));
      return;
    }
    openMenu(chordSoundNodes(index, this.channels, (...choice) => void this.choose(choice)), this.button, { label: t('csTitle'), focus });
  }

  private async choose(choice: SoundChoice): Promise<void> {
    const ask = ++this.asked;
    const state = await changeChordSound(this.host, this.channels, choice);
    if (state && ask === this.asked) this.render(state);
  }
}
