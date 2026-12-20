// File > Convert file… (item L23c of docs/LEVE.md): what may be sent to the conversion service, checked as the desktop's
// ConvertFileToScoreService::validateFiles does, the service's limits read from its answer, the progress shown for a job,
// and the dialog's texts in the seven languages. The dialog itself is tested in the browser (tests/e2e/leve.spec.ts).
import { describe, expect, it } from 'vitest';
import { DEFAULT_LIMITS, baseName, categoryOf, checkFiles, limitsFrom, progressOf } from '../../leve/src/convertRules';
import { CONVERT_TEXTS } from '../../leve/src/convertTexts';

const MiB = 1024 * 1024;
const f = (name: string, size = 1000) => ({ name, size });

describe('the files that can be converted', () => {
  it('are told apart by their suffix, in any case', () => {
    expect(categoryOf('score.PDF')).toBe('pdf');
    expect(categoryOf('page 1.jpeg')).toBe('image');
    expect(categoryOf('a.b.Png')).toBe('image');
    expect(categoryOf('song.flac')).toBe('audio');
    expect(categoryOf('score.mscz')).toBeNull();
    expect(categoryOf('pdf')).toBeNull();
  });

  it('are checked in the desktop’s order: kind, one kind, the audio file’s size, how many, then the size', () => {
    const l = DEFAULT_LIMITS;
    expect(checkFiles([f('a.pdf')], l)).toEqual({ category: 'pdf' });
    expect(checkFiles([f('a.png'), f('b.jpg')], l)).toEqual({ category: 'image' });
    expect(checkFiles([f('a.mp3')], l)).toEqual({ category: 'audio' });
    expect(checkFiles([], l)).toEqual({ refused: 'unsupported' });
    expect(checkFiles([f('a.pdf'), f('b.mscz')], l)).toEqual({ refused: 'unsupported' });
    expect(checkFiles([f('a.pdf'), f('b.png')], l)).toEqual({ refused: 'mixed' });
    expect(checkFiles([f('a.pdf'), f('b.pdf')], l)).toEqual({ refused: 'multiplePdf' });
    expect(checkFiles([f('a.wav'), f('b.wav')], l)).toEqual({ refused: 'tooManyAudio', limit: 1 });
    // (an audio file too large is said before there being two)
    expect(checkFiles([f('a.wav', 51 * MiB), f('b.wav')], l)).toEqual({ refused: 'tooLarge', limit: 50 * MiB });
    expect(checkFiles(Array.from({ length: 11 }, (_, i) => f(`p${i}.png`)), l)).toEqual({ refused: 'tooManyImages', limit: 10 });
    expect(checkFiles([f('a.png', 40 * MiB), f('b.png', 36 * MiB)], l)).toEqual({ refused: 'combinedTooLarge', limit: 75 * MiB });
    expect(checkFiles([f('a.pdf', 76 * MiB)], l)).toEqual({ refused: 'tooLarge', limit: 75 * MiB });
    expect(checkFiles([f('a.pdf', 75 * MiB)], l)).toEqual({ category: 'pdf' });
  });

  it('take the limits the service gives, and the defaults for what it does not', () => {
    const answer = {
      pdf: { max_files: 1, max_bytes: 10 * MiB, max_pages: { homr: 4, audiveris: 50 } },
      images: { types: ['png', 'jpg'], max_files: 3, max_bytes: 20 * MiB, max_pixels: 1e6 },
      audio: { types: ['mp3'], max_files: 1, max_bytes: 5 * MiB, max_seconds: 120 },
      per_address: { at_once: 1, jobs_per_day: 4, units_per_day: 12 },
    };
    expect(limitsFrom(answer)).toEqual({
      pdf: { maxFiles: 1, maxBytes: 10 * MiB, maxPages: 4 },
      images: { maxFiles: 3, maxBytes: 20 * MiB, maxPixels: 1e6 },
      audio: { maxFiles: 1, maxBytes: 5 * MiB, maxSeconds: 120 },
      perDay: { jobs: 4, units: 12 },
    });
    expect(limitsFrom(null)).toEqual(DEFAULT_LIMITS);
    expect(limitsFrom({ pdf: { max_bytes: -1, max_pages: 'x' } })).toEqual(DEFAULT_LIMITS);
  });

  it('name the score after the first file', () => {
    expect(baseName('C:\\scans\\Ave Maria.page1.png')).toBe('Ave Maria.page1');
    expect(baseName('song.mp3')).toBe('song');
  });
});

describe('the progress of a job', () => {
  it('shows the place in the line, the time left, and a moving bar once the time is past', () => {
    expect(progressOf({ id: 'x', state: 'queued', ahead: 2, wait_s: 130 })).toEqual({ step: 'waiting', ahead: 2, startsIn: 130 });
    expect(progressOf({ id: 'x', state: 'running', estimate_s: 100, elapsed_s: 25 })).toEqual({ step: 'converting', share: 0.25, left: 75 });
    expect(progressOf({ id: 'x', state: 'running', estimate_s: 100, elapsed_s: 140 })).toEqual({ step: 'converting', share: null, left: 0 });
    expect(progressOf({ id: 'x', state: 'done' })).toEqual({ step: 'done' });
  });
});

describe('the texts of the dialog', () => {
  const english = CONVERT_TEXTS.en;
  const marks = (text: string) => [...text.matchAll(/%[1-9n]/g)].map((m) => m[0]).sort().join();
  for (const [lang, texts] of Object.entries(CONVERT_TEXTS)) {
    it(`in ${lang} have every text, with the same places to fill, and never the name MuseScore`, () => {
      for (const [key, value] of Object.entries(english)) {
        const mine = texts[key as keyof typeof texts];
        expect(mine, key).toBeTruthy();
        const forms = Array.isArray(mine) ? mine : [mine];
        expect(forms.length, key).toBeGreaterThan(0);
        for (const form of forms) {
          expect(form.trim(), key).not.toBe('');
          expect(form, key).not.toMatch(/muse ?score/i);
          expect(marks(form), `${lang} ${key}`).toBe(marks(Array.isArray(value) ? value[value.length - 1] : value));
        }
        // (Japanese and Chinese have one form; the others, singular and plural)
        if (Array.isArray(value)) expect(forms.length, key).toBe(lang === 'ja' || lang === 'zh' ? 1 : 2);
      }
    });
  }
});
