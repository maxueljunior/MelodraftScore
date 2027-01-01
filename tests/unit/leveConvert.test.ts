// File > Convert file… (item L23c of docs/LEVE.md): what may be sent to the conversion service, checked as the desktop's
// ConvertFileToScoreService::validateFiles does, the service's limits read from its answer, the progress shown for a job,
// where a PDF or images are converted (this computer or the service, item L23a4), and the dialog's texts in the seven
// languages. The dialog itself is tested in the browser (tests/e2e/leve.spec.ts).
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_LIMITS, HERE_TIMES, SERVICE_TIMES, baseName, categoryOf, checkFiles, countsRefusals, feedbackFilesOf, instrumentsOf, refusedOf, unsupported, hereSeconds, firstPages, limitsFrom, pagesText, pdfPagesGuess, readPages, progressOf, serviceSeconds, shareOf, staffOf, stepsOf, tellsProgress, todayFrom,
  whereToConvert, type Going, type WhereFacts, isHeic, pagesEmpty, pagesLeftOut, pagesMisread, partsAfter, photoName } from '../../leve/src/convertRules';
import { readFileSync } from 'node:fs';
import { INSTRUMENTS } from '../../tools/leve/conversao/servico/instruments.mjs';
import { CONVERT_TEXTS, INSTRUMENT_NAMES } from '../../leve/src/convertTexts';
import { pageScale } from '../../leve/src/homrTypes';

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
    // (by device since L28)
    expect(limitsFrom({ ...answer, per_device: { at_once: 10, jobs_per_day: 50, units_per_day: 150 } }).perDay).toEqual({ jobs: 50, units: 150 });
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

describe('the steps of a conversion (item L27)', () => {
  const photo: Going = { at: 'convert', category: 'image', pages: 1, here: false, waited: false, downloaded: false, tells: true, beat: false };
  // (each with what it is: + done, > going on)
  const steps = (g: Partial<Going>) => stepsOf({ ...photo, ...g }).map((s) => ({ done: '+', now: '>', next: '' })[s.state] + s.key).join(' ');
  const at = { page: 1, pages: 1, turn: 0, count: [1, 2, 1] as (1 | 2)[], at: [[], [], []], read: [0] };

  it('are those there are, the line only if it waited, and only what was said is done', () => {
    expect(steps({ at: 'send' })).toBe('>send staffs read write open');
    expect(steps({ at: 'wait', waited: true })).toBe('+send >wait staffs read write open');
    expect(steps({})).toBe('+send >staffs read write open');
    expect(steps({ told: { step: 'start' } })).toBe('+send >staffs read write open');
    expect(steps({ waited: true, told: { step: 'read', ...at, staff: 1 } })).toBe('+send +wait +staffs >read write open');
    expect(steps({ told: { step: 'write', ...at } })).toBe('+send +staffs +read >write open');
    expect(steps({ at: 'open' })).toBe('+send +staffs +read +write >open');
  });

  it('have the pages together when there are several, written after the last', () => {
    expect(steps({ pages: 3, told: { step: 'staffs', page: 2, pages: 3 } })).toBe('+send >pages write open');
    expect(steps({ pages: 3, told: { step: 'write', page: 2, pages: 3 } })).toBe('+send >pages write open');
    expect(steps({ pages: 3, told: { step: 'write', page: 3, pages: 3 } })).toBe('+send +pages >write open');
  });

  it('are those of the audio’s program, and one alone for a service that does not say', () => {
    expect(steps({ category: 'audio', told: { step: 'listen', done: 1, total: 4 } })).toBe('+send >listen write open');
    expect(steps({ category: 'audio', beat: true, told: { step: 'beat' } })).toBe('+send +listen >beat write open');
    expect(steps({ tells: false })).toBe('+send >convert open');
    expect(tellsProgress({ progress: true })).toBe(true);
    expect(tellsProgress({ pdf: {} })).toBe(false);
    expect(tellsProgress(null)).toBe(false);
  });

  it('knows whether the service takes a choice of instruments, and only from an answer that is one (item L41b)', () => {
    expect(instrumentsOf({ instruments: { names: INSTRUMENTS, max: 15 } })).toEqual({ names: INSTRUMENTS, max: 15 });
    expect(instrumentsOf({ instruments: { names: ['violin', 3, null], max: 2 } })).toEqual({ names: ['violin'], max: 2 });
    for (const other of [null, {}, { instruments: true }, { instruments: { names: 'violin', max: 2 } }, { instruments: { names: [], max: 2 } }, { instruments: { names: ['violin'], max: 0 } }]) expect(instrumentsOf(other)).toBeNull();
  });

  it('has the service’s instruments, each once, with a name of its own in the seven languages and no other program’s name (item L41b)', () => {
    const source = readFileSync('leve/src/convertInstruments.ts', 'utf8');
    const shown = [...source.slice(source.indexOf('FAMILIES = {'), source.indexOf('} as const')).matchAll(/'([a-z-]+)'/g)].map((m) => m[1]);
    expect([...shown].sort()).toEqual([...INSTRUMENTS].sort());
    for (const [language, names] of Object.entries(INSTRUMENT_NAMES)) {
      expect(Object.keys(names).sort(), language).toEqual([...INSTRUMENTS].sort());
      expect(new Set(Object.values(names)).size, language).toBe(INSTRUMENTS.length);
    }
    for (const texts of Object.values(CONVERT_TEXTS)) {
      const said = Object.entries(texts).filter(([key]) => key.startsWith('ins'));
      expect(said).toHaveLength(16);
      expect(said.flat(2).join(' ')).not.toMatch(/MuseScore/);
      for (const key of ['insFull', 'insOutDrums', 'insOutOthers'] as const) for (const text of texts[key]) expect(text).toContain('%n');
    }
  });

  it('on this computer, with the download only when there is one', () => {
    expect(steps({ here: true, at: 'get', downloaded: true })).toBe('>get start staffs read write open');
    expect(steps({ here: true, at: 'start' })).toBe('>start staffs read write open');
    expect(steps({ here: true, downloaded: true, told: { step: 'staffs', page: 1, pages: 1 } })).toBe('+get +start >staffs read write open');
  });

  it('count the staffs, a grand staff as two, and what is done of all', () => {
    expect(staffOf({ step: 'read', ...at, staff: 1 })).toEqual({ staff: 2, staffs: 4 });
    expect(staffOf({ step: 'staffs', page: 1, pages: 1 })).toBeNull();
    expect(shareOf({ step: 'read', ...at, staff: 1 })).toBe(0.25);
    expect(shareOf({ step: 'read', ...at, page: 2, pages: 2, staff: 1 })).toBe(0.625);
    expect(shareOf({ step: 'staffs', page: 1, pages: 1 })).toBeNull();
    expect(shareOf({ step: 'staffs', page: 3, pages: 4 })).toBe(0.5);
    // (item L60: a sheet with two pages counts as one, and its bar does not go back in the second)
    expect(shareOf({ step: 'write', ...at, part: 1, parts: 2 })).toBe(0.5);
    expect(shareOf({ step: 'staffs', page: 1, pages: 1, part: 2, parts: 2 })).toBe(0.5);
    expect(shareOf({ step: 'read', ...at, page: 2, pages: 2, part: 2, parts: 2, staff: 1 })).toBe(0.8125);
    expect(shareOf({ step: 'listen', done: 3, total: 4 })).toBe(0.75);
    expect(shareOf({ step: 'listen', done: 0, total: 1 })).toBeNull();
    expect(shareOf({ step: 'start' })).toBeNull();
  });
});

describe('where a PDF or images are converted (item L23a4)', () => {
  const MB = 1e6;
  // a computer that can, with homr/ kept, 10 Mbit/s, a service with no line and everything left today
  const facts = (more: Partial<WhereFacts> = {}): WhereFacts => ({
    here: true, pages: 1, missingBytes: 0, bytesPerSecond: 10e6 / 8, line: 0, left: { jobs: 10, units: 30 }, servicePageS: 20, ...more,
  });

  it('goes to the service when this browser cannot (no JSPI, a phone, too little memory, or no homr/ on the site)', () => {
    expect(whereToConvert(facts({ here: false, line: 50 }))).toBe('service');
    expect(whereToConvert(facts({ here: false, line: null }))).toBe('service');
  });

  it('goes to the service when its line is shorter, and here when it is longer', () => {
    // one page: 35 s on the service with no line; 83 s here
    expect(serviceSeconds(facts())).toBe(SERVICE_TIMES.startS + 20);
    expect(hereSeconds(facts())).toBe(HERE_TIMES.startS + HERE_TIMES.pageS);
    expect(whereToConvert(facts())).toBe('service');
    expect(whereToConvert(facts({ line: 1 }))).toBe('here');
    // the first time, the download counts (130 MB as stored, 84.5 with Brotli: about 68 s at 10 Mbit/s)
    expect(Math.round(hereSeconds(facts({ missingBytes: 130 * MB })))).toBe(Math.round((130 * MB * HERE_TIMES.compressed) / (10e6 / 8)) + HERE_TIMES.startS + HERE_TIMES.pageS);
    expect(whereToConvert(facts({ missingBytes: 130 * MB, line: 1 }))).toBe('service');
    expect(whereToConvert(facts({ missingBytes: 130 * MB, line: 2 }))).toBe('here');
    // more pages weigh more here (75 s) than there (20 s)
    expect(whereToConvert(facts({ pages: 4, line: 2 }))).toBe('service');
    expect(whereToConvert(facts({ pages: 4, line: 3 }))).toBe('here');
    // L23h2: the wait of the score lane, when the service says it, stands for the line (a long audio file in the
    // other lane does not hold a photo up)
    expect(whereToConvert(facts({ line: 2, waitS: 0 }))).toBe('service');
    expect(serviceSeconds(facts({ line: 2, waitS: 40 }))).toBe(SERVICE_TIMES.startS + 20 + 40);
    expect(whereToConvert(facts({ line: 0, waitS: 120 }))).toBe('here');
  });

  it('converts here when the service does not answer or has nothing left today', () => {
    expect(whereToConvert(facts({ line: null }))).toBe('here');
    expect(whereToConvert(facts({ left: { jobs: 0, units: 30 } }))).toBe('here');
    expect(whereToConvert(facts({ pages: 3, left: { jobs: 2, units: 2 } }))).toBe('here');
    expect(whereToConvert(facts({ left: null }))).toBe('service');
  });

  it('reads what is left today from GET /limits', () => {
    expect(todayFrom({ today: { jobs: 6, units: 15, jobs_left: 4, units_left: 15 } })).toEqual({ jobs: 4, units: 15 });
    expect(todayFrom({})).toBeNull();
    expect(todayFrom(null)).toBeNull();
  });

  it('guesses the pages of a PDF by its page objects, and 1 when they are packed', () => {
    const pdf = (body: string) => new TextEncoder().encode(`%PDF-1.4\n${body}\n%%EOF`);
    expect(pdfPagesGuess(pdf('1 0 obj << /Type /Pages /Count 2 >> 2 0 obj << /Type /Page >> 3 0 obj <</Type/Page/Parent 1 0 R>>'))).toBe(2);
    expect(pdfPagesGuess(pdf('1 0 obj << /Type /ObjStm /N 9 >> stream x endstream'))).toBe(1);
  });
});

describe('a page of a PDF drawn on this computer (item L23u)', () => {
  it('is drawn at 300 dpi, and a very large one at 40 megapixels, as on the service', () => {
    expect(pageScale(595, 842)).toBe(300 / 72);
    // A2 is under the 40 megapixels; A0, and the largest page a PDF may have, are not
    expect(pageScale(1191, 1684)).toBe(300 / 72);
    for (const [w, h] of [[2384, 3370], [14400, 14400]]) {
      const s = pageScale(w, h);
      expect(s).toBeLessThan(300 / 72);
      expect(w * s * h * s).toBeCloseTo(40e6, 0);
    }
    expect(pageScale(0, 0)).toBe(300 / 72);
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

describe('photos of pages (item L23r)', () => {
  it('give no name to a photo the camera calls image', () => {
    expect([photoName('image.jpg'), photoName('IMG_12.jpeg'), photoName('imagem.png')]).toEqual(['', 'IMG_12', 'imagem']);
  });
  it('know an iPhone photo still in HEIC', () => {
    expect([isHeic({ name: 'a.HEIC' }), isHeic({ name: 'b.heif' }), isHeic({ name: 'x', type: 'image/heic' }), isHeic({ name: 'c.jpg', type: 'image/jpeg' })]).toEqual([true, true, true, false]);
  });
  it('tell the pages that gave the score no measure, by the converter\'s marks', () => {
    const xml = '<!-- imgpage: 0 0 0 0 0 --><!-- imgpage: 2 10 20 800 900 --><!-- imgpage: 0 0 0 0 0 -->';
    expect(pagesLeftOut(xml, 4)).toEqual([1, 3]);
    expect(pagesLeftOut(xml.slice(0, 30), 1)).toEqual([]);
    expect(pagesLeftOut('<score-partwise/>', 3)).toEqual([]);
  });
  it('tell the pages of a PDF with nothing in the score, and not the parts left out on purpose (item L80)', () => {
    const xml = (more: string, ...pages: number[]) => `<score-partwise>${more}<part id="P1">${pages.map((p) => `<measure><!-- imgpage: ${p} 0 0 9 9 --></measure>`).join('')}</part></score-partwise>`;
    expect(pagesEmpty(xml('', 0, 2), 3)).toEqual([1]);
    expect(pagesEmpty(xml('', 0, 1, 2), 3)).toEqual([]);
    // (the two pages of an open book are one sheet, with its number twice: item L60)
    expect(pagesEmpty(xml('', 0, 0, 2, 2), 3)).toEqual([1]);
    expect(pagesEmpty(xml('<!-- parts: 3 4 -->', 0, 2), 5)).toEqual([1]);
    expect(pagesEmpty('<score-partwise><!-- parts: 1 2 --><part-list/></score-partwise>', 3)).toEqual([0]);
    // No music at all; and a converter that does not say which page is which: no number is made up
    expect(pagesEmpty(null, 3)).toEqual([0, 1, 2]);
    expect(pagesEmpty('<score-partwise><part id="P1"><measure/></part></score-partwise>', 3)).toEqual([]);
  });
  it('tell the parts of the instruments the converter left out after their score (item L59)', () => {
    expect(partsAfter('<score-partwise><!-- parts: 8 9 10 --><!-- score: 44:20:44 --><part-list/><part id="P1"></part></score-partwise>')).toEqual({ pages: [8, 9, 10], score: '44:20:44', music: true });
    expect(partsAfter('<score-partwise><!-- parts: 0 --><!-- score: 44:20:12 --><part-list /></score-partwise>')).toEqual({ pages: [0], score: '44:20:12', music: false });
    expect(partsAfter('<score-partwise><!-- score: 12:4 --><part-list/><part id="P1"/></score-partwise>')).toEqual({ pages: [], score: '12:4', music: true });
    expect(partsAfter('<score-partwise><part-list/><part id="P1"/></score-partwise>')).toEqual({ pages: [], score: undefined, music: true }); // (a converter from before)
  });
  it('tell the pages whose staves came out with different measures (item L23w)', () => {
    /** A part by its pages: how many measures on each, null for a page it isn't on. */
    const part = (...pages: (number | null)[]) =>
      `<part id="P1">${pages.flatMap((n, page) => Array.from({ length: n ?? 0 }, (_, i) => `<measure number="1">${i ? '' : `<!-- imgpage: ${page} 0 0 0 0 -->`}<note/></measure>`)).join('')}</part>`;
    const score = (...parts: string[]) => `<score-partwise><part-list><score-part id="P1"/></part-list>${parts.join('')}</score-partwise>`;
    // the iPhone's photo of a monitor; the same page read well; one measure more in twelve
    expect(pagesMisread(score(part(10), part(14), part(13), part(8)))).toEqual([0]);
    expect(pagesMisread(score(part(12), part(12), part(12), part(12)))).toEqual([]);
    expect(pagesMisread(score(part(12), part(13)))).toEqual([]);
    // one part says nothing; a second piece with more staves than the first is not a mistake; only the second page
    expect(pagesMisread(score(part(12)))).toEqual([]);
    expect(pagesMisread(score(part(23, 5), part(null, 5)))).toEqual([]);
    expect(pagesMisread(score(part(8, 6), part(8, 11)))).toEqual([1]);
    expect(pagesMisread('<score-partwise/>')).toEqual([]);
  });
  it('take the file with "Bad" only from a service that says so (item L30)', () => {
    expect(feedbackFilesOf({ feedback: { max_chars: 3000, files: { keep_days: 90, max_bytes: 1000 } } })).toEqual({ days: 90, maxBytes: 1000 });
    // the service of before, one with no room, and answers that make no sense
    for (const body of [null, {}, { feedback: { max_chars: 3000 } }, { feedback: { files: null } }, { feedback: { files: { keep_days: 90 } } }, { feedback: { files: { keep_days: 0, max_bytes: 1000 } } },
      { feedback: { files: { keep_days: '90', max_bytes: 1000 } } }]) expect(feedbackFilesOf(body)).toBeNull();
  });
  it('tell the pages the converter was little sure of, also of one staff (item L23o3)', () => {
    const page = (n: number, ...sures: number[]) => `<measure><!-- imgpage: ${n} 0 0 0 0 -->${sures.map((s) => `<note><!-- sure: ${s} --></note>`).join('')}</measure>`;
    const score = (...pages: string[]) => `<score-partwise><part id="P1">${pages.join('')}</part></score-partwise>`;
    // a hard photo that came out right (871 on average); one in the dark; the second page alone
    expect(pagesMisread(score(page(0, 999, 999, 615)))).toEqual([]);
    expect(pagesMisread(score(page(0, 999, 300, 615)))).toEqual([0]);
    expect(pagesMisread(score(page(0, 999, 980), page(1, 700, 800)))).toEqual([1]);
    // (item L23w2: a staff of the second page was thrown away that may have been a good one)
    expect(pagesMisread(score(page(0, 999, 980), page(1, 999, 980).replace('-->', '--><!-- staffsgone: 1 -->')))).toEqual([1]);
  });
});

describe('what the app says of a file it refused alone (item L38c)', () => {
  const said = (files: { name: string; size: number }[], limits = DEFAULT_LIMITS) => {
    const checked = checkFiles(files, limits);
    if (!('refused' in checked)) throw new Error('not refused');
    return refusedOf(checked, files);
  };

  it('is one of the service’s codes, and of a format not taken only an ending of its list', () => {
    expect(said([f('a.pdf'), f('Carta da Maria.DOCX')])).toEqual({ code: 'unsupported_format', format: 'docx' });
    expect(said([f('nome.segredo')])).toEqual({ code: 'unsupported_format', format: 'outra' });
    expect(unsupported('IMG_1.HEIC')).toEqual({ code: 'unsupported_format', format: 'heic' });
    expect(said([f('a.pdf'), f('b.png')])).toEqual({ code: 'mixed_file_types' });
    expect(said([f('a.pdf'), f('b.pdf')])).toEqual({ code: 'multiple_pdf_files' });
    expect(said([f('a.mp3'), f('b.mp3')])).toEqual({ code: 'too_many_audio_files' });
    expect(said(Array.from({ length: 11 }, (_, i) => f(`${i}.png`)))).toEqual({ code: 'too_many_images' });
    expect(said([f('a.pdf', 76 * MiB)])).toEqual({ code: 'file_too_large' });
    expect(said([f('a.wav', 51 * MiB)])).toEqual({ code: 'audio_file_too_large' });
    expect(said([f('a.png', 76 * MiB)])).toEqual({ code: 'combined_image_too_large' });
  });

  it('is sent only to a service that counts it', () => {
    expect([{ refusals: true }, { refusals: 'yes' }, {}, null].map(countsRefusals)).toEqual([true, false, false, false]);
  });
});

describe('the pages chosen of a long PDF (item L43)', () => {
  it('writes them as a print dialog does, whatever the order they come in', () => {
    expect(pagesText([0, 1, 2, 3, 4, 7])).toBe('1-5, 8');
    expect(pagesText([12, 3, 11])).toBe('4, 12-13');
    expect(pagesText([])).toBe('');
  });
  it('reads them in the order of the PDF, each once, with the dashes and commas of any keyboard', () => {
    for (const text of ['1-3, 8', '8,1-3', '3 - 1; 8', '1–3 8', '１－３、８', '1-2,2-3，8,', '1～3、8']) expect(readPages(text, 14), text).toEqual({ pages: [0, 1, 2, 7] });
    expect(readPages(pagesText([0, 4, 5, 13]), 14)).toEqual({ pages: [0, 4, 5, 13] });
  });
  it('says what is wrong', () => {
    expect(readPages(' , ', 14)).toEqual({ wrong: 'none' });
    for (const text of ['a', '1-', '-3', '1-2-3', '2.5', '1e2']) expect(readPages(text, 14), text).toEqual({ wrong: 'text' });
    for (const text of ['0', '15', '3-15', '1-999999']) expect(readPages(text, 14), text).toEqual({ wrong: 'missing' });
  });
  it('chooses at first the ones not converted yet, and all over again once none is left', () => {
    expect(firstPages(14, 10, new Set())).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(firstPages(14, 10, new Set([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]))).toEqual([10, 11, 12, 13]);
    expect(firstPages(4, 2, new Set([0, 1, 2, 3]))).toEqual([0, 1]);
  });
});
