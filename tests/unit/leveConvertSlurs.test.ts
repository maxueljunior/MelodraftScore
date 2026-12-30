// Item L51c: the slurs of a converted score, written so that MuseScore's importer keeps each (leve/src/convertSlurs.ts).
import { describe, expect, it } from 'vitest';
import { pairSlurs, withSlursPaired } from '../../leve/src/convertSlurs';

const slur = (said: string) => {
  const [, type, number] = /^([a-z]+)(\d*)$/.exec(said)!;
  return `<slur type="${type}"${number && ` number="${number}"`} />`;
};
/** A note as homr writes it: its name for the test, how long, its voice and its slurs ("start1 stop1"). */
const note = (name: string, duration: number, slurs = '', voice = 1, more = '') =>
  `<note>${more}<pitch><step>C</step><octave>4</octave></pitch>${more.includes('grace') ? '' : `<duration>${duration}</duration>`}<voice>${voice}</voice><lyric><text>${name}</text></lyric>${slurs && `<notations>${slurs.split(' ').map(slur).join('')}</notations>`}</note>`;
const back = (duration: number) => `<backup><duration>${duration}</duration></backup>`;
const score = (...measures: string[]) => `<score-partwise><part id="P1">${measures.map((m, i) => `<measure number="${i + 1}">${m}</measure>`).join('')}</part></score-partwise>`;

/** The slurs MuseScore makes of it, as "from>to": addSlur of its importmusicxmlpass2.cpp, one slur kept for each number. */
function opened(xml: string): string[] {
  const made: string[] = [];
  for (const [part] of xml.matchAll(/<part\s[\s\S]*?<\/part>/g)) {
    const kept = new Map<string, { type: string; name: string; tick: number }>();
    let [tick, begun] = [0, 0];
    part.split('<measure').slice(1).forEach((measure, i) => {
      tick = begun = i * 1000;
      for (const [text, kind] of measure.matchAll(/<(note|backup|forward)\b[\s\S]*?<\/\1>/g)) {
        const duration = Number(/<duration>(\d+)/.exec(text)?.[1] ?? 0);
        if (kind !== 'note') {
          tick += kind === 'backup' ? -duration : duration;
          continue;
        }
        if (!text.includes('<chord')) {
          begun = tick;
          tick += duration;
        }
        const name = /<text>(.*?)</.exec(text)![1];
        for (const [, type, number] of text.matchAll(/<slur\b(?=[^>]*type="(\w+)")(?=[^>]*number="(\d+)")[^>]*>/g)) {
          const other = kept.get(number);
          if (other?.type === type) continue;
          if (!other) {
            kept.set(number, { type, name, tick: begun });
            continue;
          }
          kept.delete(number);
          if (type === 'stop') made.push(`${other.name}>${name}`);
          else if (other.tick >= begun) made.push(`${name}>${other.name}`);
        }
      }
    });
  }
  return made.sort();
}

describe('the slurs of a converted score', () => {
  it('keeps those after a slur that lost its end, in two voices of a staff', () => {
    // (measure 73 of the concerto grosso, where the loss began)
    const xml = score(
      note('a', 2, 'start1') + note('b', 2) + note('c', 1, 'start1') + note('d', 1, 'stop1') + note('e', 2) + back(8) + note('f', 1, 'start1', 2) + note('g', 1, 'stop1', 2),
      note('h', 1, 'start1') + note('i', 1, 'stop1') + note('j', 1, 'start1') + note('k', 1, 'stop1'),
    );
    expect(opened(xml)).toEqual(['a>d', 'f>g', 'h>i', 'j>k']);
    expect(opened(pairSlurs(xml))).toEqual(['c>d', 'f>g', 'h>i', 'j>k']);
  });

  it('keeps those after an end read without its beginning', () => {
    const xml = score(note('a', 1, 'start3') + note('b', 1, 'stop3') + note('c', 1, 'stop3'), ...['d', 'e', 'f'].map((n) => note(n, 1, 'start3') + note(`${n}2`, 1, 'stop3')));
    expect(opened(xml)).toEqual(['a>b']); // (all of the others are lost)
    expect(opened(pairSlurs(xml))).toEqual(['a>b', 'd>d2', 'e>e2', 'f>f2']);
    expect(pairSlurs(xml).match(/<slur\b/g)).toHaveLength(8);
    expect(pairSlurs(xml)).not.toMatch(/<notations>\s*<\/notations>/);
  });

  it('gives slurs that overlap numbers of their own', () => {
    // one voice holds a slur over the bar line while the other has its own
    const xml = score(note('a', 2, 'start1') + note('b', 2, 'stop1') + back(4) + note('c', 4, 'start1', 2), note('d', 2, 'start1') + note('e', 2, 'stop1') + back(4) + note('f', 4, 'stop1', 2));
    expect(opened(pairSlurs(xml))).toEqual(['a>b', 'c>f', 'd>e']);
    // and a long one over two short ones
    const long = score(note('a', 1, 'start1') + note('b', 1, 'start1') + note('c', 1, 'stop1') + note('d', 1, 'start1') + note('e', 1, 'stop1') + note('f', 1, 'stop1'));
    expect(opened(pairSlurs(long))).toEqual(['a>f', 'b>c', 'd>e']);
  });

  it('takes the end in time, though the other voice comes later in the file', () => {
    const xml = score(note('a', 2) + note('b', 2, 'stop1') + back(4) + note('c', 2, 'start1', 2) + note('d', 2, '', 2));
    expect(opened(pairSlurs(xml))).toEqual(['c>b']);
  });

  it('goes from one voice to the other when they change places at the bar line', () => {
    const xml = score(note('a', 2) + note('b', 1, 'start1') + note('c', 1, 'stop1') + back(4) + note('d', 4, 'start1', 2), note('e', 4, 'stop1'), note('f', 1, 'start1') + note('g', 3, 'stop1'));
    expect(opened(pairSlurs(xml))).toEqual(['b>c', 'd>e', 'f>g']);
  });

  it('keeps one after the other on the same note, one of a grace note, and one for two notes of a chord', () => {
    const chain = score(note('a', 1, 'start1') + note('b', 1, 'stop1 start1') + note('c', 1, 'stop1'));
    expect(pairSlurs(chain)).toBe(chain);
    const grace = score(note('g', 0, 'start1', 1, '<grace/>') + note('a', 1, 'stop1'));
    expect(pairSlurs(grace)).toBe(grace);
    const graces = score(note('g', 0, 'start1', 1, '<grace/>') + note('h', 0, 'stop1', 1, '<grace/>') + note('a', 1));
    expect(pairSlurs(graces)).toBe(graces);
    const chord = score(note('a', 1, 'start1') + note('a2', 1, 'start1', 1, '<chord/>') + note('b', 1, 'stop1') + note('b2', 1, 'stop1', 1, '<chord/>'));
    expect(opened(pairSlurs(chord))).toHaveLength(1);
  });

  it('makes up nothing: a slur with one end is left out, and one that lost its end does not take a far one', () => {
    expect(pairSlurs(score(note('a', 1, 'start1') + note('b', 1)))).not.toContain('<slur');
    const far = score(note('a', 1, 'start1'), ...Array.from({ length: 9 }, () => note('x', 1)), note('b', 1, 'start1') + note('c', 1, 'stop1') + note('d', 1, 'stop1'));
    expect(opened(pairSlurs(far))).toEqual(['b>c']);
    // (nor does an end without its beginning take the slur of the other voice)
    const other = score(note('a', 4) + note('b', 4, 'stop1') + back(8) + note('c', 4, 'start1', 2) + note('d', 4, 'stop1', 2));
    expect(opened(pairSlurs(other))).toEqual(['c>d']);
  });

  it('leaves a score whose slurs are right as it came, and each part to itself', () => {
    const right = '<slur number="2" placement="above" type="start"></slur>';
    const xml = `<score-partwise><part id="P1"><measure number="1">${note('a', 1, 'start1')}${note('b', 1, 'stop1')}</measure></part><part id="P2"><measure number="1"><note><duration>1</duration><notations>${right}</notations></note><note><duration>1</duration><notations><slur number="2" type="stop"/></notations></note></measure></part></score-partwise>`;
    expect(pairSlurs(xml)).toBe(xml);
  });

  it('gives a MIDI file and a compressed one back as they are', async () => {
    for (const name of ['a.mid', 'a.mxl']) {
      const file = new File(['MThd'], name);
      expect(await withSlursPaired(file)).toBe(file);
    }
    const made = await withSlursPaired(new File([score(note('a', 1, 'stop1'))], 'a.musicxml', { type: 'text/xml' }));
    expect([made.name, made.type, (await made.text()).includes('<slur')]).toEqual(['a.musicxml', 'text/xml', false]);
  });
});
