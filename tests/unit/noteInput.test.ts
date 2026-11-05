// @vitest-environment jsdom
import { readFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { NoteInput, clearBars } from '../../src/edit/noteInput';
import { ScoreDocument } from '../../src/edit/scoreDocument';
import { TimeSignature, toDurationList, toRhythmicDurationList, type Duration } from '../../src/edit/rhythm';
import { describeBar } from '../fixtures/note-input/describe.mjs';

const DIR = 'tests/fixtures/note-input';
const SCENARIOS: { name: string; bar: number; bars: number; keys: string }[] = JSON.parse(readFileSync(`${DIR}/scenarios.json`, 'utf8'));
const GOLDEN: Record<string, string[][]> = JSON.parse(readFileSync(`${DIR}/golden.json`, 'utf8'));
const BASE = readFileSync(`${DIR}/base.musicxml`, 'utf8');
const RECORDED = readFileSync(`${DIR}/recorded.export.musicxml`, 'utf8');

const parse = (xml: string): Document => new DOMParser().parseFromString(xml, 'application/xml');
const barsOf = (doc: Document): Element[] => Array.from(doc.getElementsByTagName('part')[0].getElementsByTagName('measure'));

/** Plays one scenario's keys, the way tools/record-note-input.ps1 types them. */
function play(document: ScoreDocument, input: NoteInput, keys: string, startBar: number): void {
  let selectedBar = startBar - 1;
  for (const token of keys.split(/\s+/)) {
    const find = /^find:(\d+)$/.exec(token);
    if (find) {
      input.stop();
      selectedBar = Number(find[1]) - 1;
    } else if (token === 'n') {
      if (input.active) input.stop();
      else input.start(selectedBar, 0);
    } else if (token === 'esc') {
      input.stop();
    } else if (token === 'ctrl+z') {
      document.undo();
      input.syncWithDocument();
    } else if (token === 'delete') {
      document.edit((doc) => clearBars(doc, { first: selectedBar, last: selectedBar, staff: 0 }));
    } else {
      input.key(token);
    }
  }
  input.stop();
}

function playAll(): ScoreDocument {
  const document = new ScoreDocument(BASE);
  const input = new NoteInput(document);
  for (const scenario of SCENARIOS) play(document, input, scenario.keys, scenario.bar);
  return document;
}

const compact = (list: Duration[]): string =>
  list.map((duration) => (duration.measure ? 'bar' : `${duration.type}${'.'.repeat(duration.dots)}`)).join(' ');

/** A one-part score from bars of inner XML, with the given divisions. */
function score(bars: string[], divisions = 480, staves = 1, time = '<beats>4</beats><beat-type>4</beat-type>'): string {
  const attributes = `<attributes><divisions>${divisions}</divisions><key><fifths>0</fifths></key><time>${time}</time>${staves > 1 ? `<staves>${staves}</staves>` : ''}<clef><sign>G</sign><line>2</line></clef></attributes>`;
  const measures = bars.map((bar, index) => `<measure number="${index + 1}">${index === 0 ? attributes : ''}${bar}</measure>`).join('');
  return `<score-partwise><part-list><score-part id="P1"><part-name>A</part-name></score-part></part-list><part id="P1">${measures}</part></score-partwise>`;
}

const pitched = (step: string, octave: number, duration: number, extra = '', type = 'quarter'): string =>
  `<note><pitch><step>${step}</step><octave>${octave}</octave></pitch><duration>${duration}</duration>${extra.match(/<tie [^>]*>/g)?.join('') ?? ''}<voice>1</voice><type>${type}</type>${extra.replace(/<tie [^>]*>/g, '')}</note>`;
const fullRest = (duration: number): string => `<note><rest measure="yes"/><duration>${duration}</duration><voice>1</voice></note>`;

function typed(xml: string, bar: number, keys: string, staff = 0): { document: ScoreDocument; input: NoteInput; results: ReturnType<NoteInput['key']>[]; bars: Element[] } {
  const document = new ScoreDocument(xml);
  const input = new NoteInput(document);
  input.start(bar, staff);
  const results = keys.split(/\s+/).map((token) => input.key(token));
  return { document, input, results, bars: barsOf(parse(document.xml)) };
}

describe('note input on existing scores', () => {
  it('rescales other divisions before writing', () => {
    const { bars, document } = typed(score([fullRest(4)], 1), 0, '4 c');
    expect(describeBar(bars[0])).toEqual(['C5 8', 'r 8', 'r q', 'r h']);
    expect(parse(document.xml).getElementsByTagName('divisions')[0].textContent).toBe('480');
  });

  it('keeps directions at their position and barlines at the end', () => {
    const direction = '<direction><direction-type><words>hi</words></direction-type></direction>';
    const bar = `<note><rest/><duration>480</duration><voice>1</voice><type>quarter</type></note>${direction}<note><rest/><duration>480</duration><voice>1</voice><type>quarter</type></note><note><rest/><duration>960</duration><voice>1</voice><type>half</type></note><barline location="right"><bar-style>light-heavy</bar-style></barline>`;
    const { bars } = typed(score([bar]), 0, '5 c');
    const names = Array.from(bars[0].children).map((child) => child.localName);
    expect(names).toEqual(['attributes', 'note', 'direction', 'note', 'note', 'barline']);
  });

  it('removes the far end of a tie when a note is overwritten, even in another bar', () => {
    const tied = pitched('C', 5, 1920, '<tie type="start"/><notations><tied type="start"/></notations>', 'whole');
    const after = `${pitched('C', 5, 960, '<tie type="stop"/><notations><tied type="stop"/></notations>', 'half')}<note><rest/><duration>960</duration><voice>1</voice><type>half</type></note>`;
    const { bars } = typed(score([tied, after]), 0, '7 d');
    expect(describeBar(bars[0])).toEqual(['D5 w']);
    expect(describeBar(bars[1])).toEqual(['C5 h', 'r h']);
    expect(bars[1].getElementsByTagName('tied')).toHaveLength(0);
  });

  it('removes the other end of a slur when one end goes', () => {
    const start = pitched('C', 5, 960, '<notations><slur type="start" number="1"/></notations>', 'half');
    const stop = pitched('D', 5, 960, '<notations><slur type="stop" number="1"/></notations>', 'half');
    const { bars } = typed(score([start + stop]), 0, '6 e');
    expect(bars[0].getElementsByTagName('slur')).toHaveLength(0);
    expect(describeBar(bars[0])).toEqual(['E5 h', 'D5 h']);
  });

  it('moves a whole tied chain with Up', () => {
    const { bars } = typed(score([fullRest(1920), fullRest(1920)]), 0, '5 c t up');
    expect(describeBar(bars[0])).toEqual(['C#5 q tie> [sharp]', 'C#5 q >tie', 'r h']);
  });

  it('refuses to overwrite a tuplet and leaves the score alone', () => {
    const triplet = Array.from({ length: 3 }, () => '<note><pitch><step>C</step><octave>5</octave></pitch><duration>160</duration><voice>1</voice><type>eighth</type><time-modification><actual-notes>3</actual-notes><normal-notes>2</normal-notes></time-modification></note>').join('');
    const xml = score([`${triplet}<note><rest/><duration>480</duration><voice>1</voice><type>quarter</type></note><note><rest/><duration>960</duration><voice>1</voice><type>half</type></note>`]);
    const { results, document } = typed(xml, 0, '5 d');
    expect(results[1].kind).toBe('ignored');
    expect(results[1].message).toMatch(/tuplet/);
    expect(document.xml).toBe(xml);
    expect(document.canUndo).toBe(false);
  });

  it('refuses percussion staves', () => {
    const xml = score([fullRest(1920)]).replace('<sign>G</sign><line>2</line>', '<sign>percussion</sign>');
    const { results, document } = typed(xml, 0, 'c');
    expect(results[0].message).toMatch(/percussion/);
    expect(document.canUndo).toBe(false);
  });

  it('types into the second staff of a piano part', () => {
    const staffRest = (voice: number, staff: number): string => `<note><rest measure="yes"/><duration>1920</duration><voice>${voice}</voice><staff>${staff}</staff></note>`;
    const xml = score([`${staffRest(1, 1)}<backup><duration>1920</duration></backup>${staffRest(5, 2)}`], 480, 2).replace('<clef><sign>G</sign><line>2</line></clef>', '<clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef>');
    const { bars } = typed(xml, 0, '5 c', 1);
    expect(describeBar(bars[0])).toEqual(['r bar', 'v5 C3 q', 'v5 r q', 'v5 r h']);
    const staves = Array.from(bars[0].getElementsByTagName('note')).map((note) => note.getElementsByTagName('staff')[0].textContent);
    expect(staves).toEqual(['1', '2', '2', '2']);
  });

  it('fills a pickup bar by what it holds', () => {
    const { bars } = typed(score([fullRest(480), fullRest(1920)]), 0, '5 c d');
    expect(describeBar(bars[0])).toEqual(['C5 q']);
    expect(describeBar(bars[1])[0]).toBe('D5 q');
  });

  it('marks an accidental the bar already implies as a courtesy, and keeps it', () => {
    const { bars } = typed(score([fullRest(1920)]), 0, '5 num+ f num+ f');
    const accidentals = Array.from(bars[0].getElementsByTagName('accidental'));
    expect(accidentals.map((item) => item.getAttribute('cautionary'))).toEqual([null, 'yes']);
  });

  it('puts the cursor back on undo and redo', () => {
    const { document, input } = typed(score([fullRest(1920)]), 0, '5 c d');
    expect(input.state.tick).toBe(960);
    document.undo();
    input.syncWithDocument();
    expect(input.state.tick).toBe(480);
    document.redo();
    input.syncWithDocument();
    expect(input.state.tick).toBe(960);
  });

  it('a click adds to a chord of the same length, and removes a pitch it already has', () => {
    const document = new ScoreDocument(score([fullRest(1920)]));
    const input = new NoteInput(document);
    input.start(0, 0);
    // Steps down from the top line, F5: 0 is F5, 2 is D5, 4 is B4.
    input.placeAt(0, 0, 4);
    expect(describeBar(barsOf(parse(document.xml))[0])).toEqual(['B4 q', 'r q', 'r h']);
    input.placeAt(0, 0, 2);
    expect(describeBar(barsOf(parse(document.xml))[0])).toEqual(['B4 q', '+D5 q', 'r q', 'r h']);
    input.placeAt(0, 0, 4);
    expect(describeBar(barsOf(parse(document.xml))[0])).toEqual(['D5 q', 'r q', 'r h']);
    // A different length replaces.
    input.key('6');
    input.placeAt(0, 0, 0);
    expect(describeBar(barsOf(parse(document.xml))[0])).toEqual(['F5 h', 'r h']);
  });

  it('stops at the end of the score', () => {
    const { bars, input } = typed(score([fullRest(1920)]), 0, '7 c d');
    expect(describeBar(bars[0])).toEqual(['D5 w']);
    expect(input.state.tick).toBe(0);
  });

  it('cuts a note in another voice\'s way only in its own voice', () => {
    const { bars } = typed(score([fullRest(1920)]), 0, '7 c ctrl+alt+2 5 e');
    expect(describeBar(bars[0])[0]).toBe('C5 w');
  });
});

describe('durations', () => {
  it('splits new notes into the longest values, with dots', () => {
    expect(compact(toDurationList(480, true))).toBe('quarter');
    expect(compact(toDurationList(720, true))).toBe('quarter.');
    expect(compact(toDurationList(1200, true))).toBe('half eighth');
  });

  const bar = (numerator: number, denominator: number, ticks?: number) => {
    const nominal = new TimeSignature(numerator, denominator);
    return { ticks: ticks ?? nominal.ticksPerMeasure, nominal };
  };

  it.each([
    ['4/4 after a quarter', 1440, 480, bar(4, 4), 'quarter half'],
    ['3/4 after a quarter', 960, 480, bar(3, 4), 'quarter quarter'],
    ['2/4 after an eighth', 720, 240, bar(2, 4), 'eighth quarter'],
    ['6/8 after an eighth', 1200, 240, bar(6, 8), 'eighth eighth quarter eighth'],
    ['a whole bar', 1920, 0, bar(4, 4), 'bar'],
  ])('splits rests by the beat: %s', (_name, length, start, info, expected) => {
    expect(compact(toRhythmicDurationList(length, true, start, info, 0))).toBe(expected);
  });

  it('counts a pickup from the end of the bar', () => {
    expect(compact(toRhythmicDurationList(480, true, 0, bar(4, 4, 480), 0))).toBe('quarter');
  });
});

describe('note input against the real app', () => {
  const xml = playAll().xml;
  const bars = barsOf(parse(xml));
  // For importing the result into the real app. See docs/EVIDENCE.md.
  if (process.env.NOTE_INPUT_OUT) writeFileSync(process.env.NOTE_INPUT_OUT, xml);

  it.each(SCENARIOS.map((scenario) => [scenario.name, scenario] as const))('%s', (_name, scenario) => {
    const actual = bars.slice(scenario.bar - 1, scenario.bar - 1 + scenario.bars).map(describeBar);
    expect(actual).toEqual(GOLDEN[scenario.name]);
  });

  it('writes the same beams as the real export', () => {
    const recorded = barsOf(parse(RECORDED));
    const beams = (measure: Element): string[] =>
      Array.from(measure.getElementsByTagName('note')).map((note) =>
        Array.from(note.getElementsByTagName('beam')).map((beam) => `${beam.getAttribute('number')}:${beam.textContent}`).join(' '),
      );
    for (const scenario of SCENARIOS) {
      for (let index = scenario.bar - 1; index < scenario.bar - 1 + scenario.bars; index++) {
        expect(beams(bars[index]), `${scenario.name}, bar ${index + 1}`).toEqual(beams(recorded[index]));
      }
    }
  });

  it('keeps every bar the right length in every voice', () => {
    const lengths = new Set<string>();
    for (const scenario of SCENARIOS) {
      const measure = bars[scenario.bar - 1];
      let cursor = 0;
      let longest = 0;
      for (const child of Array.from(measure.children)) {
        const duration = Number(child.getElementsByTagName('duration')[0]?.textContent) || 0;
        if (child.localName === 'backup') cursor -= duration;
        else if (child.localName === 'forward') cursor += duration;
        else if (child.localName === 'note' && child.getElementsByTagName('chord').length === 0) cursor += duration;
        longest = Math.max(longest, cursor);
      }
      lengths.add(`${scenario.name}:${longest}`);
    }
    const expected = (name: string): number => {
      if (name.startsWith('3/4')) return 1440;
      if (name.startsWith('6/8')) return 1440;
      if (name.startsWith('2/4')) return 960;
      return 1920;
    };
    for (const entry of lengths) {
      const [name, length] = entry.split(':');
      expect(Number(length), name).toBe(expected(name));
    }
  });
});

describe('tuplets against the real app', () => {
  const TUPLETS: typeof SCENARIOS = JSON.parse(readFileSync(`${DIR}/tuplets.json`, 'utf8'));
  const TUPLETS_GOLDEN: Record<string, string[][]> = JSON.parse(readFileSync(`${DIR}/tuplets.golden.json`, 'utf8'));
  const TUPLETS_RECORDED = readFileSync(`${DIR}/tuplets.recorded.export.musicxml`, 'utf8');

  const document = new ScoreDocument(BASE);
  const input = new NoteInput(document);
  for (const scenario of TUPLETS) play(document, input, scenario.keys, scenario.bar);
  const doc = parse(document.xml);
  const bars = barsOf(doc);
  if (process.env.TUPLETS_OUT) writeFileSync(process.env.TUPLETS_OUT, document.xml);

  it.each(TUPLETS.map((scenario) => [scenario.name, scenario] as const))('%s', (_name, scenario) => {
    const actual = bars.slice(scenario.bar - 1, scenario.bar - 1 + scenario.bars).map(describeBar);
    expect(actual).toEqual(TUPLETS_GOLDEN[scenario.name]);
  });

  it('writes the same beams as the real export', () => {
    const recorded = barsOf(parse(TUPLETS_RECORDED));
    const beams = (measure: Element): string[] =>
      Array.from(measure.getElementsByTagName('note')).map((note) =>
        Array.from(note.getElementsByTagName('beam')).map((beam) => `${beam.getAttribute('number')}:${beam.textContent}`).join(' '),
      );
    for (const scenario of TUPLETS) {
      for (let index = scenario.bar - 1; index < scenario.bar - 1 + scenario.bars; index++) {
        expect(beams(bars[index]), `${scenario.name}, bar ${index + 1}`).toEqual(beams(recorded[index]));
      }
    }
  });

  it('keeps every bar the right length in every voice', () => {
    const divisions = Number(doc.getElementsByTagName('divisions')[0].textContent);
    for (const scenario of TUPLETS) {
      for (let index = scenario.bar - 1; index < scenario.bar - 1 + scenario.bars; index++) {
        const measure = bars[index];
        const ends = new Map<string, number>();
        let cursor = 0;
        for (const child of Array.from(measure.children)) {
          const duration = Number(child.getElementsByTagName('duration')[0]?.textContent) || 0;
          if (child.localName === 'backup') cursor -= duration;
          else if (child.localName === 'forward') cursor += duration;
          else if (child.localName === 'note' && child.getElementsByTagName('chord').length === 0) {
            cursor += duration;
            const voice = child.getElementsByTagName('voice')[0]?.textContent ?? '1';
            ends.set(voice, Math.max(ends.get(voice) ?? 0, cursor));
          }
        }
        const quarters = index + 1 >= 69 && index + 1 <= 84 ? 3 : index + 1 >= 85 && index + 1 <= 92 ? 2 : 4;
        expect(ends.get('1'), `${scenario.name}, bar ${index + 1}`).toBe(quarters * divisions);
        for (const [voice, end] of ends) expect(end, `${scenario.name}, bar ${index + 1}, voice ${voice}`).toBeLessThanOrEqual(quarters * divisions);
      }
    }
  });

  it('undo puts back the duration the edit started with', () => {
    const doc2 = new ScoreDocument(score([fullRest(1920)]));
    const input2 = new NoteInput(doc2);
    input2.start(0, 0);
    input2.key('5');
    input2.key('ctrl+3');
    expect(input2.state.duration).toBe('eighth');
    doc2.undo();
    input2.syncWithDocument();
    expect(input2.state.duration).toBe('quarter');
  });

  it('refuses tuplets inside tuplets, and tuplets from a file it can\'t follow', () => {
    const loose = Array.from({ length: 3 }, () => '<note><pitch><step>C</step><octave>5</octave></pitch><duration>160</duration><voice>1</voice><type>eighth</type><time-modification><actual-notes>3</actual-notes><normal-notes>2</normal-notes></time-modification></note>').join('');
    const xml = score([`${loose}<note><rest/><duration>480</duration><voice>1</voice><type>quarter</type></note><note><rest/><duration>960</duration><voice>1</voice><type>half</type></note>`]);
    const { results, document: edited } = typed(xml, 0, '5 d');
    expect(results[1].kind).toBe('ignored');
    expect(results[1].message).toMatch(/tuplet/);
    expect(edited.xml).toBe(xml);

    const nested = typed(score([fullRest(1920)]), 0, '5 ctrl+3 ctrl+3');
    expect(nested.results[2].message).toMatch(/inside tuplets/);
  });

  it('reads a tuplet from a file and writes into it', () => {
    const member = (step: string, mark: string): string =>
      `<note><pitch><step>${step}</step><octave>5</octave></pitch><duration>160</duration><voice>1</voice><type>eighth</type><time-modification><actual-notes>3</actual-notes><normal-notes>2</normal-notes></time-modification>${mark ? `<notations>${mark}</notations>` : ''}</note>`;
    const triplet = member('C', '<tuplet type="start" bracket="no"/>') + member('D', '') + member('E', '<tuplet type="stop"/>');
    const xml = score([`${triplet}<note><rest/><duration>480</duration><voice>1</voice><type>quarter</type></note><note><rest/><duration>960</duration><voice>1</voice><type>half</type></note>`]);
    const { bars: edited } = typed(xml, 0, 'right 4 g');
    expect(describeBar(edited[0])).toEqual(['C5 8 3:2 {', 'G4 8 3:2', 'E5 8 3:2 }', 'r q', 'r h']);
  });
});
