import { describe, expect, it } from 'vitest';
import type { MeasureRef, RehearsalMarkRef, ScoreModel } from '../../src/score/model';
import { search } from '../../src/search/notationElements';
import { selectElements, selectionStatus } from '../../src/search/selection';
import { ORACLE, ORACLE_PAGE_STARTS } from '../fixtures/oracle';

function fixtureModel(): ScoreModel {
  const measures: MeasureRef[] = Array.from({ length: 40 }, (_, index) => ({
    index,
    renderId: `m${index + 1}`,
    displayed: index === 0 ? 1 : index,
    lastBeat: index === 0 ? 1 : 4,
  }));
  const rehearsalMarks: RehearsalMarkRef[] = (
    [['A', 6], ['B', 12], ['Bridge', 18], ['Refrain', 24], ['5', 28], ['Coda', 34], ['r2', 36]] as const
  ).map(([text, measure], i) => ({
    id: `reh${i}`,
    text,
    measureIndex: measure - 1,
    beat: 1,
    staff: 1,
    staffName: 'Flute',
  }));
  return {
    measures,
    rehearsalMarks,
    pages: ORACLE_PAGE_STARTS.map((start, index) => ({ index, firstMeasureIndex: start - 1 })),
    pageOfRenderId: new Map(),
  };
}

const status = (query: string): string => {
  const model = fixtureModel();
  return selectionStatus(model, selectElements(search(model, query), 0));
};

describe('Find / Go to matches MuseScore Studio 4.7.6', () => {
  for (const row of ORACLE) {
    it(`${JSON.stringify(row.query)}${row.deviation ? ' (documented deviation)' : ''}`, () => {
      expect(status(row.query)).toBe(row.deviation?.expected ?? row.status);
    });
  }
});

describe('resolved elements', () => {
  const kinds = (query: string): string[] => search(fixtureModel(), query).map((element) => element.kind);

  it('counts physical measures, ignoring the printed number', () => {
    const [element] = search(fixtureModel(), '5');
    expect(element).toMatchObject({ kind: 'measure', measure: { index: 4, displayed: 4 } });
  });

  it('prefers a measure over a rehearsal mark named with a number', () => {
    expect(kinds('5')).toEqual(['measure']);
    expect(kinds('r5')).toEqual(['rehearsalMark']);
  });

  it('keeps the upstream reading first, so queries that worked there are unchanged', () => {
    const model = fixtureModel();
    model.rehearsalMarks.unshift({ ...model.rehearsalMarks[0], id: 'ra', text: 'RA', measureIndex: 0 });
    expect(search(model, 'ra')[0]).toMatchObject({ mark: { text: 'A' } });
    expect(search(model, 'rrefrain')[0]).toMatchObject({ mark: { text: 'Refrain' } });
    expect(search(model, 'efrain')).toEqual([]);
  });

  it('returns the first mark in score order for a shared prefix', () => {
    expect(search(fixtureModel(), 'b')[0]).toMatchObject({ mark: { text: 'B' } });
  });

  it('selects a whole multimeasure rest when going to a bar inside it', () => {
    const model = fixtureModel();
    const covering = { first: 9, last: 13 };
    for (let i = covering.first; i <= covering.last; i++) {
      model.measures[i] = { ...model.measures[i], renderId: 'mm', covering };
    }
    expect(selectElements(search(model, '12'), 0)).toEqual({ state: 'range', first: 9, last: 13, staff: 0 });
  });

  it('survives indices that wrap in the original C++ integer conversions', () => {
    expect(kinds('4294967295')).toEqual([]);
    expect(kinds('4294967296')).toEqual([]);
    expect(kinds('p4294967295')).toEqual([]);
  });
});
