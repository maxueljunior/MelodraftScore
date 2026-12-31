// Item L74 of docs/LEVE.md: the sound taken out of a video on the device (leve/src/videoSound.ts): what of the video is read,
// the small file made of it, and what is said of a video with no sound, too long, or cut. That the browsers decode that file
// is in tests/e2e/leveConvert.spec.ts. The videos are ours (tests/fixtures/video-sound/, made with ffmpeg: a test picture and
// two tones): of a phone, an iPhone's MOV, one written as it went (MP4 in fragments and WEBM), a camera's, whose sound is not
// compressed, one with silence and one with no sound at all.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { NotHanded } from '../../leve/src/convertRead';
import { DEFAULT_LIMITS, MOST_VIDEO, categoryOf, checkFiles, isVideo, refusedOf } from '../../leve/src/convertRules';
import { NoSound, soundOf } from '../../leve/src/videoSound';

const bytes = (name: string) => new Uint8Array(readFileSync(`tests/fixtures/video-sound/${name}`));
/** A video, and how much of it is read */
function video(given: string | Uint8Array<ArrayBuffer>): { file: Blob; read(): number } {
  const blob = new Blob([typeof given === 'string' ? bytes(given) : given]);
  let read = 0;
  const file = {
    size: blob.size,
    slice(from: number, to: number) {
      read += to - from;
      return blob.slice(from, to);
    },
  };
  return { file: file as unknown as Blob, read: () => read };
}
const has = (b: Uint8Array, text: string) => Buffer.from(b).includes(text, 0, 'latin1');
const why = async (file: Blob, longest = 600) => soundOf(file, longest).then(
  () => 'sound',
  (error: unknown) => (error instanceof NoSound ? error.why : error),
);

describe('the sound of a video (item L74)', () => {
  for (const name of ['phone.mp4', 'iphone.mov', 'live.mp4']) {
    it(`${name}: a file of the sound alone, that every browser reads the same way`, async () => {
      const { bytes: sound, seconds } = await soundOf(video(name).file, 600);
      // (the one in fragments keeps the fifth of a second its picture is late)
      expect(seconds).toBeCloseTo(3, 0);
      expect(sound.length).toBeLessThan(bytes(name).length);
      expect(Buffer.from(sound).toString('latin1', 4, 12)).toBe('ftypM4A ');
      expect([has(sound, 'mp4a'), has(sound, 'esds'), has(sound, 'soun')]).toEqual([true, true, true]);
      // (nothing of the picture, nor QuickTime's own way of saying AAC)
      expect([has(sound, 'avc1'), has(sound, 'vide'), has(sound, 'wave')]).toEqual([false, false, false]);
      // Every box ends where the next begins
      const view = new DataView(sound.buffer);
      let at = 0;
      while (at < sound.length) at += view.getUint32(at);
      expect(at).toBe(sound.length);
    });
  }

  it('the same sound in an MP4 written whole, in fragments and in a MOV gives the same samples', async () => {
    const samples = async (name: string) => {
      const { bytes: sound } = await soundOf(video(name).file, 600);
      const mdat = new DataView(sound.buffer).getUint32(28);
      return Buffer.from(sound.subarray(36, 28 + mdat));
    };
    const phone = await samples('phone.mp4');
    expect(phone.length).toBeGreaterThan(1000);
    expect((await samples('live.mp4')).equals(phone)).toBe(true);
    expect((await samples('iphone.mov')).equals(phone)).toBe(true);
  });

  it('a WEBM as a browser writes it: the sound alone, with how long it is', async () => {
    const { bytes: sound, seconds } = await soundOf(video('browser.webm').file, 600);
    expect(seconds).toBeCloseTo(3, 0);
    expect([has(sound, 'A_OPUS'), has(sound, 'V_VP8')]).toEqual([true, false]);
    expect(sound.length).toBeLessThan(bytes('browser.webm').length);
  });

  it('sound that is not compressed, of a camera, comes as a WAV', async () => {
    const { bytes: sound, seconds } = await soundOf(video('camera.mov').file, 600);
    const view = new DataView(sound.buffer);
    expect(Buffer.from(sound).toString('latin1', 0, 4)).toBe('RIFF');
    expect([view.getUint16(22, true), view.getUint32(24, true), Math.round(seconds)]).toEqual([1, 8000, 1]);
    // (8000 samples of 2 bytes, and a tone in them)
    expect(sound.length).toBe(44 + 16000);
    expect(Math.max(...new Int16Array(sound.buffer, 44))).toBeGreaterThan(3000);
  });

  it('of a large video, only the sound and where it is are read', async () => {
    // (a hundred MB of picture before the end of the file, which nobody reads)
    const small = bytes('phone.mp4');
    const room = 100 * 1024 * 1024;
    const large = new Uint8Array(small.length + room);
    const moov = Buffer.from(small).indexOf('moov', 0, 'latin1') - 4;
    large.set(small.subarray(0, moov));
    new DataView(large.buffer).setUint32(moov, room);
    large.set(new TextEncoder().encode('free'), moov + 4);
    large.set(small.subarray(moov), moov + room);
    const { file, read } = video(large);
    const { seconds } = await soundOf(file, 600);
    expect(seconds).toBeCloseTo(3, 1);
    expect(read()).toBeLessThan(300 * 1024);
  });

  it('says why there is no sound, before the sound is read', async () => {
    expect(await why(video('nosound.mp4').file)).toBe('silent');
    const long = video('phone.mp4');
    expect(await why(long.file, 2)).toBe('long');
    expect(await why(video('browser.webm').file, 2)).toBe('long');
    // Cut, another thing by the name of a video, and one the device did not bring
    expect(await why(video(bytes('phone.mp4').slice(0, 9000)).file)).toBe('unreadable');
    expect(await why(video(bytes('live.mp4').slice(0, 300)).file)).toBe('unreadable');
    expect(await why(new Blob(['%PDF-1.7 not a video at all']))).toBe('unreadable');
    expect(await why(new Blob([]))).toBeInstanceOf(NotHanded);
    const gone = { size: 60_000, slice: () => ({ size: 12, arrayBuffer: () => Promise.reject(new DOMException('gone', 'NotReadableError')) }) } as unknown as Blob;
    expect(await why(gone)).toBeInstanceOf(NotHanded);
  });

  it('broken in any of its bytes, it ends, and says so or gives a sound', async () => {
    for (const name of ['phone.mp4', 'live.mp4', 'browser.webm']) {
      const good = bytes(name);
      for (let i = 0; i < 400; i += 1) {
        const bad = good.slice();
        for (let k = 0; k < 6; k += 1) bad[(i * 7919 + k * 104_729 + (i % 2 ? good.length - 1800 : 0)) % bad.length] = (i * 31 + k * 97) & 255;
        const said = await why(new Blob([bad]));
        expect(['sound', 'silent', 'long', 'unreadable'], `${name} ${i}: ${String(said)}`).toContain(said);
      }
    }
  });

  it('stops when told to', async () => {
    const stop = new AbortController();
    stop.abort();
    await expect(soundOf(video('phone.mp4').file, 600, { signal: stop.signal })).rejects.toThrow(/abort/i);
  });
});

describe('a video among the files chosen (item L74)', () => {
  const f = (name: string, size = 1000) => ({ name, size });
  it('goes as an audio file, one at a time, with a limit of its own', () => {
    for (const name of ['a.mp4', 'IMG_1.MOV', 'a.m4v', 'a.webm']) expect([categoryOf(name), isVideo(name)]).toEqual(['audio', true]);
    expect([categoryOf('a.mp3'), isVideo('a.mp3'), categoryOf('a.avi')]).toEqual(['audio', false, null]);
    expect(checkFiles([f('a.mov', 900 * 1024 * 1024)], DEFAULT_LIMITS)).toEqual({ category: 'audio' });
    expect(checkFiles([f('a.mov', MOST_VIDEO + 1)], DEFAULT_LIMITS)).toEqual({ refused: 'videoTooLarge', limit: MOST_VIDEO });
    expect(checkFiles([f('a.mov'), f('b.mp4')], DEFAULT_LIMITS)).toEqual({ refused: 'tooManyAudio', limit: 1 });
    expect(checkFiles([f('a.mov'), f('b.png')], DEFAULT_LIMITS)).toEqual({ refused: 'mixed' });
    expect(refusedOf({ refused: 'videoTooLarge', limit: MOST_VIDEO }, [f('a.mov')])).toEqual({ code: 'file_too_large' });
  });
});
