// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  addArticulation,
  addDynamic,
  addInstrument,
  addRehearsalMark,
  addSlur,
  fifthsShift,
  setBarlineType,
  setClef,
  setKeySignature,
} from '../../src/edit/musicxmlEdit';
import { ScoreDocument } from '../../src/edit/scoreDocument';
import { INSTRUMENTS, PALETTES, TEMPLATES, filterPalettes, searchInstruments, searchTemplates } from '../../src/search/catalogs';
import { mscxToMusicXml } from '../../src/score/mscx';

const FIXTURE = readFileSync('tests/fixtures/search-fixture.musicxml', 'utf8');
const RICH = readFileSync('tests/fixtures/rich-fixture.export.musicxml', 'utf8');
const parse = (xml: string): Document => new DOMParser().parseFromString(xml, 'application/xml');
const part = (doc: Document, index: number): Element => doc.getElementsByTagName('part')[index];
const bar = (doc: Document, partIndex: number, index: number): Element => part(doc, partIndex).getElementsByTagName('measure')[index];
const range = (first: number, last = first, staff = 0) => ({ first, last, staff });

let doc: Document;
beforeEach(() => {
  doc = parse(FIXTURE);
});

describe('edits', () => {
  it('puts a dynamic on the chosen staff, at the start of the bar', () => {
    expect(addDynamic(doc, range(5, 5, 1), 'mf')).toBe(true);
    const direction = bar(doc, 1, 5).getElementsByTagName('direction')[0];
    expect(direction.getElementsByTagName('mf')).toHaveLength(1);
    expect(bar(doc, 0, 5).getElementsByTagName('mf')).toHaveLength(0);
    expect(direction.nextElementSibling?.localName).toBe('note');
  });

  it('writes dynamics MusicXML has no element for as other-dynamics', () => {
    addDynamic(doc, range(1), 'sff');
    expect(bar(doc, 0, 1).getElementsByTagName('other-dynamics')[0].textContent).toBe('sff');
  });

  it('adds an articulation to every chord in the range and not beyond it', () => {
    expect(addArticulation(doc, range(1, 2), 'articulations', ['staccato'])).toBe(true);
    expect(bar(doc, 0, 1).getElementsByTagName('staccato')).toHaveLength(4);
    expect(bar(doc, 0, 2).getElementsByTagName('staccato')).toHaveLength(4);
    expect(bar(doc, 0, 3).getElementsByTagName('staccato')).toHaveLength(0);
    expect(bar(doc, 1, 1).getElementsByTagName('staccato')).toHaveLength(0);
  });

  it('skips rests, and reports when a range has nothing to mark', () => {
    const restBar = parse(FIXTURE);
    Array.from(bar(restBar, 0, 1).getElementsByTagName('note')).forEach((note) => note.remove());
    expect(addArticulation(restBar, range(1), 'articulations', ['accent'])).toBe(false);
  });

  it('needs two chords for a slur', () => {
    expect(addSlur(doc, range(0))).toBe(false);
    expect(addSlur(doc, range(1))).toBe(true);
    const slurs = Array.from(bar(doc, 0, 1).getElementsByTagName('slur'));
    expect(slurs.map((slur) => slur.getAttribute('type'))).toEqual(['start', 'stop']);
    expect(slurs[0].closest('note')).not.toBe(slurs[1].closest('note'));
  });

  it('labels new rehearsal marks with the next free letter', () => {
    addRehearsalMark(doc, range(2));
    // The fixture already uses A and B.
    expect(bar(doc, 0, 2).getElementsByTagName('rehearsal')[0].textContent).toBe('C');
  });

  it('applies a barline to every part, on the right of the range', () => {
    setBarlineType(doc, range(3, 4), 'END');
    for (const index of [0, 1]) {
      const barline = bar(doc, index, 4).getElementsByTagName('barline')[0];
      expect(barline.getAttribute('location')).toBe('right');
      expect(barline.getElementsByTagName('bar-style')[0].textContent).toBe('light-heavy');
      expect(bar(doc, index, 3).getElementsByTagName('barline')).toHaveLength(0);
    }
  });

  it('replaces a barline rather than stacking them', () => {
    setBarlineType(doc, range(3), 'END');
    setBarlineType(doc, range(3), 'DOUBLE');
    expect(bar(doc, 0, 3).getElementsByTagName('barline')).toHaveLength(1);
  });

  it('places a start repeat on the left of the first bar', () => {
    setBarlineType(doc, range(3, 4), 'START_REPEAT');
    expect(bar(doc, 0, 3).getElementsByTagName('barline')[0].getAttribute('location')).toBe('left');
    expect(bar(doc, 0, 3).getElementsByTagName('repeat')[0].getAttribute('direction')).toBe('forward');
  });

  it('sets a clef with attributes in schema order', () => {
    // Bar 6 has a rehearsal mark, which must stay after the clef.
    setClef(doc, range(5), 'C3');
    const clef = bar(doc, 0, 5).getElementsByTagName('clef')[0];
    expect(clef.getElementsByTagName('sign')[0].textContent).toBe('C');
    expect(clef.getElementsByTagName('line')[0].textContent).toBe('3');
    expect(clef.parentElement?.nextElementSibling?.localName).toBe('direction');
  });

  it('replaces the clef at the start of the score', () => {
    setClef(doc, range(0), 'F');
    expect(bar(doc, 0, 0).getElementsByTagName('clef')).toHaveLength(1);
    expect(bar(doc, 0, 0).getElementsByTagName('sign')[0].textContent).toBe('F');
  });
});

describe('key signatures', () => {
  it('converts transposition to circle-of-fifths shift', () => {
    expect(fifthsShift(-2)).toBe(2); // B flat clarinet reads two sharps higher
    expect(fifthsShift(-12)).toBe(0); // octave instruments read in the same key
    expect(fifthsShift(3)).toBe(3); // E flat clarinet reads three sharps higher
    expect(fifthsShift(-7)).toBe(1); // F horn
  });

  it('gives transposing parts their written key', () => {
    const rich = parse(RICH);
    setKeySignature(rich, range(5), 0);
    const fifths = (partIndex: number) => bar(rich, partIndex, 5).getElementsByTagName('fifths')[0].textContent;
    expect(fifths(0)).toBe('2'); // Clarinet in B flat
    expect(fifths(1)).toBe('0'); // Piano
  });

  it('keeps pitches and respells accidentals for the new key', () => {
    // F natural in bar 2 of the fixture needs a natural sign in G major.
    const before = Array.from(bar(doc, 0, 2).getElementsByTagName('note')).map((note) => note.getElementsByTagName('step')[0].textContent);
    setKeySignature(doc, range(2), 1);
    const notes = Array.from(bar(doc, 0, 2).getElementsByTagName('note'));
    expect(notes.map((note) => note.getElementsByTagName('step')[0].textContent)).toEqual(before);
    const naturals = notes.filter((note) => note.getElementsByTagName('accidental')[0]?.textContent === 'natural');
    expect(naturals.map((note) => note.getElementsByTagName('step')[0].textContent)).toEqual(notes.filter((note) => note.getElementsByTagName('step')[0].textContent === 'F').map(() => 'F'));
  });
});

describe('adding an instrument', () => {
  const horn = INSTRUMENTS.find((instrument) => instrument.chromatic === -7)!;
  const piano = INSTRUMENTS.find((instrument) => instrument.id === 'piano')!;

  it('adds one bar for each bar of the score, keeping pickups', () => {
    addInstrument(doc, piano);
    const added = part(doc, 2).getElementsByTagName('measure');
    expect(added).toHaveLength(40);
    expect(added[0].getAttribute('implicit')).toBe('yes');
    expect(added[0].getElementsByTagName('duration')[0].textContent).toBe('2');
    expect(added[1].getElementsByTagName('duration')[0].textContent).toBe('8');
    expect(doc.getElementsByTagName('part-name')[2].textContent).toBe('Piano');
  });

  it('gives a grand staff instrument two staves and two clefs', () => {
    addInstrument(doc, piano);
    const first = part(doc, 2).getElementsByTagName('measure')[0];
    expect(first.getElementsByTagName('staves')[0].textContent).toBe('2');
    expect(Array.from(first.getElementsByTagName('sign')).map((sign) => sign.textContent)).toEqual(['G', 'F']);
    expect(first.getElementsByTagName('note')).toHaveLength(2);
  });

  it('writes transposition and the written key', () => {
    addInstrument(doc, horn);
    const first = part(doc, 2).getElementsByTagName('measure')[0];
    expect(first.getElementsByTagName('chromatic')[0].textContent).toBe('-7');
    expect(first.getElementsByTagName('fifths')[0].textContent).toBe('1');
  });

  it('drops saved page breaks, which no longer fit, but keeps system breaks', () => {
    addInstrument(doc, piano);
    expect(doc.querySelectorAll('print[new-page]')).toHaveLength(0);
    expect(doc.querySelectorAll('print[new-system]').length).toBeGreaterThan(0);
  });

  it('copies barlines and repeats, which apply to the whole bar', () => {
    setBarlineType(doc, range(3), 'START_REPEAT');
    setBarlineType(doc, range(4), 'END_REPEAT');
    addInstrument(doc, piano);
    const added = part(doc, 2).getElementsByTagName('measure');
    expect(added[3].getElementsByTagName('repeat')[0].getAttribute('direction')).toBe('forward');
    expect(added[3].firstElementChild?.localName).toBe('barline');
    expect(added[4].getElementsByTagName('repeat')[0].getAttribute('direction')).toBe('backward');
    expect(added[4].lastElementChild?.localName).toBe('barline');
  });

  it('never reuses a part id', () => {
    addInstrument(doc, piano);
    addInstrument(doc, piano);
    const ids = Array.from(doc.getElementsByTagName('part')).map((item) => item.getAttribute('id'));
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('undo history', () => {
  it('undoes and redoes, and forgets redo after a new edit', () => {
    const score = new ScoreDocument(FIXTURE);
    expect(score.isDirty).toBe(false);
    expect(score.edit((d) => addDynamic(d, range(1), 'f'))).toBe(true);
    const edited = score.xml;
    expect(score.isDirty).toBe(true);

    expect(score.undo()).toBe(true);
    expect(score.xml).toBe(FIXTURE);
    expect(score.isDirty).toBe(false);
    expect(score.redo()).toBe(true);
    expect(score.xml).toBe(edited);

    score.undo();
    score.edit((d) => addDynamic(d, range(1), 'p'));
    expect(score.canRedo).toBe(false);
  });

  it('records nothing when an edit changes nothing', () => {
    const score = new ScoreDocument(FIXTURE);
    expect(score.edit(() => false)).toBe(false);
    expect(score.canUndo).toBe(false);
  });

  it('only offers editing on partwise MusicXML', () => {
    expect(ScoreDocument.isEditable(FIXTURE)).toBe(true);
    expect(ScoreDocument.isEditable('<mei/>')).toBe(false);
    expect(ScoreDocument.isEditable('<score-timewise/>')).toBe(false);
  });
});

describe('palette search', () => {
  const names = (query: string) => filterPalettes(PALETTES, query).flatMap((palette) => palette.cells.map((cell) => cell.name));

  it('matches cell names, ignoring case', () => {
    expect(names('STACCATISSIMO')).toEqual(['Staccatissimo above', 'Staccatissimo stroke above']);
  });

  it('lists a whole palette when its own name matches', () => {
    expect(names('dynamics')).toHaveLength(18);
  });

  it('removes palettes with nothing left', () => {
    expect(filterPalettes(PALETTES, 'staccato').map((palette) => palette.name)).toEqual(['Articulations']);
    expect(filterPalettes(PALETTES, 'zzzz')).toEqual([]);
  });

  it('uses real names from the source', () => {
    expect(names('pianissimo')).toContain('pp (Pianissimo)');
    expect(names('treble clef')).toContain('Treble clef 8va bassa');
    expect(names('C major')).toContain('C major / A minor');
    expect(names('allegro')).toContain('Allegro');
    for (const palette of PALETTES) for (const cell of palette.cells) expect(cell.name, palette.name).toBeTruthy();
  });

  it('has a working action for every cell', () => {
    for (const palette of PALETTES) {
      for (const cell of palette.cells) {
        const fresh = parse(FIXTURE);
        expect(cell.apply(fresh, range(2, 3)), `${palette.name}: ${cell.name}`).toBe(true);
        expect(new XMLSerializer().serializeToString(fresh)).not.toBe(new XMLSerializer().serializeToString(parse(FIXTURE)));
      }
    }
  }, 120_000);
});

describe('instrument search', () => {
  it('has the searchable instruments from the real list', () => {
    expect(INSTRUMENTS).toHaveLength(616);
    expect(INSTRUMENTS.every((instrument) => instrument.name)).toBe(true);
  });

  it('puts earlier matches first and keeps file order for ties', () => {
    const list = [{ name: 'Contrabass' }, { name: 'Bass' }, { name: 'Bass Drum' }, { name: 'Electric Bass' }];
    expect(searchInstruments(list, 'bass').map((item) => item.name)).toEqual(['Bass', 'Bass Drum', 'Contrabass', 'Electric Bass']);
  });

  it('ignores case and matches inside the name', () => {
    expect(searchInstruments(INSTRUMENTS, 'PIANO').some((item) => item.name === 'Piano')).toBe(true);
    expect(searchInstruments(INSTRUMENTS, 'zzzz')).toEqual([]);
  });

  it('inherits transposition from base templates', () => {
    const bFlat = INSTRUMENTS.filter((item) => item.name === 'Clarinet' && item.chromatic === -2);
    expect(bFlat.length).toBeGreaterThan(0);
  });
});

describe('templates', () => {
  it('matches a title or category', () => {
    expect(searchTemplates(TEMPLATES, 'satb').length).toBeGreaterThan(0);
    const choral = searchTemplates(TEMPLATES, 'choral');
    expect(choral.length).toBeGreaterThan(1);
    expect(choral.every((item) => item.category === 'Choral')).toBe(true);
    expect(searchTemplates(TEMPLATES, 'zzzz')).toEqual([]);
  });

  it('every real template converts to a readable score', () => {
    expect(TEMPLATES.length).toBeGreaterThan(30);
    for (const template of TEMPLATES) {
      const result = mscxToMusicXml(readFileSync(`public/templates/${template.file}`, 'utf8'));
      expect(parse(result.musicxml).getElementsByTagName('parsererror'), template.file).toHaveLength(0);
      expect(parse(result.musicxml).getElementsByTagName('measure').length, template.file).toBeGreaterThan(0);
    }
    // (Over 5 s with the other tests running alongside, on Windows and in npm run test:linux: L21)
  }, 60_000);
});
