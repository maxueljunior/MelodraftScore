// File > Project properties (item L10o of docs/LEVE.md): the rows ProjectPropertiesModel::load shows, the tags its
// saveProperties and NotationProject::setMetaInfo give the score, and QDate's two formats of the creation date
// (leve/src/projectPropertiesModel.ts).
import { describe, expect, it } from 'vitest';
import {
  fromIsoDate,
  fromTextDate,
  revisionText,
  rowsOf,
  tagsArgs,
  tagsFromRows,
  toIsoDate,
  toTextDate,
} from '../../leve/src/projectPropertiesModel';

// The tags of a score made by the desktop's MasterScore (its constructor's), with a title, a tag of the user's own and the
// cloud's revision
const TAGS: [string, string][] = [
  ['arranger', ''],
  ['composer', 'Ludwig'],
  ['copyright', ''],
  ['creationDate', '2026-12-13'],
  ['lyricist', ''],
  ['movementNumber', ''],
  ['movementTitle', ''],
  ['myTag', 'mine'],
  ['platform', 'Linux'],
  ['source', ''],
  ['sourceRevisionId', '7'],
  ['translator', ''],
  ['workNumber', ''],
  ['workTitle', 'Ode'],
];
const PLAIN = TAGS.filter(([name]) => name !== 'sourceRevisionId');

describe('the creation date (QDate)', () => {
  it('reads the ISO tag and shows Qt::TextDate', () => {
    expect(toTextDate(fromIsoDate('2026-12-13'))).toBe('Sun Dec 13 2026');
    expect(toTextDate(fromIsoDate('2024-02-29'))).toBe('Thu Feb 29 2024');
    expect(toTextDate(fromIsoDate('2023-02-29'))).toBe('');
    expect(toTextDate(fromIsoDate('2026/12/13'))).toBe('Sun Dec 13 2026');
    expect(fromIsoDate('2026-12-130')).toBeNull();
    expect(fromIsoDate('')).toBeNull();
  });
  it('reads Qt::TextDate back, its month as written, its day name not read', () => {
    expect(toIsoDate(fromTextDate('Sun Dec 13 2026'))).toBe('2026-12-13');
    expect(toIsoDate(fromTextDate('Xyz Dec 13 2026'))).toBe('2026-12-13');
    expect(toIsoDate(fromTextDate('  Sun  Dec 13   2026 '))).toBe('2026-12-13');
    expect(fromTextDate('Sun dec 13 2026')).toBeNull();
    expect(fromTextDate('Dec 13 2026')).toBeNull();
    expect(fromTextDate('Sun Feb 30 2026')).toBeNull();
    expect(toIsoDate(null)).toBe('');
  });
});

describe('the rows (ProjectPropertiesModel::load)', () => {
  it('shows the fourteen standard properties in order, then the others, without sourceRevisionId', () => {
    const rows = rowsOf(TAGS);
    expect(rows.map((row) => row.key || row.name)).toEqual([
      'workTitle', 'subtitle', 'composer', 'arranger', 'lyricist', 'translator', 'copyright', 'workNumber', 'movementTitle',
      'movementNumber', 'creationDate', 'platform', 'source', 'audioComUrl', 'myTag',
    ]);
    expect(rows[0].value).toBe('Ode');
    expect(rows[1].value).toBe('');
    expect(rows[6].multiLine).toBe(true);
    expect(rows[10].value).toBe('Sun Dec 13 2026');
    expect(rows[14]).toEqual({ key: '', name: 'myTag', value: 'mine' });
  });
});

describe('OK (saveProperties and setMetaInfo)', () => {
  it('changes nothing when nothing changed', () => {
    expect(tagsFromRows(PLAIN, rowsOf(PLAIN))).toBeNull();
  });
  it('drops sourceRevisionId, which the dialog does not show, also when nothing else changed (as the desktop does)', () => {
    const tags = tagsFromRows(TAGS, rowsOf(TAGS))!;
    expect(new Map(tags).has('sourceRevisionId')).toBe(false);
    expect(new Map(tags).get('myTag')).toBe('mine');
  });
  it('gives every tag, the represented ones first, and drops sourceRevisionId, as the desktop does', () => {
    const rows = rowsOf(TAGS);
    rows[0].value = 'Ode to Joy';
    const tags = tagsFromRows(TAGS, rows)!;
    expect(new Map(tags)).toEqual(
      new Map([
        ['workTitle', 'Ode to Joy'],
        ['subtitle', ''],
        ['composer', 'Ludwig'],
        ['arranger', ''],
        ['lyricist', ''],
        ['translator', ''],
        ['copyright', ''],
        ['creationDate', '2026-12-13'],
        ['source', ''],
        ['audioComUrl', ''],
        ['platform', 'Linux'],
        ['workNumber', ''],
        ['movementTitle', ''],
        ['movementNumber', ''],
        ['myTag', 'mine'],
      ]),
    );
  });
  it('drops a property of the user own without a name or a value, and a date it cannot read', () => {
    const rows = rowsOf(PLAIN);
    rows.push({ key: '', name: 'empty', value: '' }, { key: '', name: '', value: 'nameless' });
    expect(tagsFromRows(PLAIN, rows)).toBeNull();
    rows[10].value = 'yesterday';
    expect(new Map(tagsFromRows(PLAIN, rows)!).get('creationDate')).toBe('');
  });
  it('lets one of the user own named as a standard tag take its place', () => {
    const rows = rowsOf(TAGS);
    rows.push({ key: '', name: 'composer', value: 'Beethoven' });
    expect(new Map(tagsFromRows(TAGS, rows)!).get('composer')).toBe('Beethoven');
  });
  it('writes the tags as the engine reads them', () => {
    expect(tagsArgs([['a=b\\c', 'line 1\nline 2 = \\']])).toBe('a\\=b\\\\c=line 1\\nline 2 = \\\\');
  });
});

describe('the file information', () => {
  it('shows a revision past 99999 in hexadecimal', () => {
    expect(revisionText(5702)).toBe('5702');
    expect(revisionText(0x3543170)).toBe('3543170');
  });
});
