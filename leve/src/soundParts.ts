// Which parts of the sound font a score needs (item L5d of docs/LEVE.md). The font is cut by instrument when the
// app is built (tools/leve/sound-parts.mjs): the page downloads the header and the samples of the presets the
// score's tracks can select, and puts each piece at its own place in a buffer of the font's size, which the audio
// engine reads as the whole file. Shared with tools/leve/check-sound.mjs, which proves the sound is the same.

import { fetchAgain } from './fetchAgain.ts';

/** sound/<font>/index.json, as tools/leve/sound-parts.mjs writes it. */
export interface SoundFontIndex {
  /** The file name the audio engine knows the font by ("MS Basic.sf3"). */
  file: string;
  size: number;
  hash: string;
  /** [bank, program, the groups its samples are in, the name FluidSynth gives it]. */
  presets: [bank: number, program: number, groups: number[], name: string][];
  /** [file, size, the byte ranges [offset, length] of the font it fills, one after the other]. Group 0 is the
   *  header, always needed. */
  groups: [file: string, size: number, ranges: [offset: number, length: number][]][];
  /** MS Basic's categories, as the desktop's mixer sorts the presets (msbasicpresetscategories.h): a preset is
   *  [bank, program], a category [title, items]. */
  categories?: SoundCategory[];
}
export type SoundCategory = [title: string, items: (SoundCategory | [bank: number, program: number])[]];

/** One track the audio engine will be given, from the engine (leve_play_sounds in tools/leve/engine/main.cpp). */
export interface TrackSounds {
  /** The mixer's id of the track ("track:<part>:<instrument>"). */
  id: string;
  /** The id of the track's saved sound ("MS Basic", "MS Basic\0\48"), or "" when it has none or it is not a
   *  SoundFont's. */
  sound: string;
  /** The programs FluidSynth is asked for: the standard one, then one per articulation with a sound of its own. */
  programs: [bank: number, program: number][];
  /** The most MIDI channels the track can take. */
  channels: number;
}

/** The index of the sound font the app serves (manifest.audio.soundFont: its path and hash), and the address its pieces are
 *  next to: they have their hash in their names, and the index is in the folder of its own (item L29). */
export async function loadIndex(base: string, [path, hash]: [string, string]): Promise<{ index: SoundFontIndex; url: string }> {
  const address = path.split('/').map(encodeURIComponent).join('/');
  const index = await fetchAgain(`${base}v/${hash}/${address}`, (response) => response.json() as Promise<SoundFontIndex>);
  return { index, url: `${base}${address}` };
}

/** FluidSynth plays this channel (the 10th) as drums (fluid_channel_init). */
const DRUM_CHANNEL = 9;
const DRUM_BANK = 128;

/**
 * The groups of the font the tracks need, header first. It follows what the audio engine will do with each track:
 * FluidResolver::resolveSynth (a saved sound that names one of the font's presets plays only that preset; any other
 * sound, or none, gets the instrument's own programs) and fluid_synth_program_change (a program the font does not
 * have falls back to bank 0, then to the first piano; on the drum channel, to the standard kit, in the drum bank
 * whatever the bank asked for).
 */
export function groupsFor(index: SoundFontIndex, tracks: TrackSounds[]): number[] {
  const presets = new Map(index.presets.map(([bank, program, groups]) => [`${bank}:${program}`, groups]));
  const has = (bank: number, program: number) => presets.has(`${bank}:${program}`);
  const needed = new Set([0]);
  const add = (bank: number, program: number) => {
    for (const group of presets.get(`${bank}:${program}`) ?? []) needed.add(group);
  };
  const fontName = index.file.replace(/\.[^.]*$/, '');
  for (const track of tracks) {
    // FluidResolver::refresh names each preset "<font>\<bank>\<program>".
    const saved = /^(.*)\\(\d+)\\(\d+)$/.exec(track.sound);
    const preset: [number, number] | null =
      saved && saved[1] === fontName && has(Number(saved[2]), Number(saved[3])) ? [Number(saved[2]), Number(saved[3])] : null;
    for (const [bank, program] of preset ? [preset] : track.programs) {
      if (has(bank, program)) add(bank, program);
      else if (has(0, program)) add(0, program);
      else add(0, 0);
      if (track.channels > DRUM_CHANNEL) add(DRUM_BANK, has(DRUM_BANK, program) ? program : 0);
    }
  }
  return [...needed].sort((a, b) => a - b);
}

/** Puts a group's bytes (its file) at their places in the font. */
export function place(font: Uint8Array, ranges: [number, number][], bytes: Uint8Array): void {
  let at = 0;
  for (const [offset, length] of ranges) {
    font.set(bytes.subarray(at, at + length), offset);
    at += length;
  }
  if (at !== bytes.length) throw new Error('a part of the sound font is not the size expected');
}
