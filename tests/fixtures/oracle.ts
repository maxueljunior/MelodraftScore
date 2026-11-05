/**
 * Ground truth transcribed from the status bar of MuseScore Studio 4.7.6
 * (build 261022093) while typing each query into its real Find / Go to bar, using
 * tests/fixtures/search-fixture.mscz. Screenshots: docs/evidence/.
 *
 * Fixture: 40 physical measures, the first being a pickup. Pages hold measures
 * 1-13, 14-25, 26-37 and 38-40. Rehearsal marks: A(6) B(12) Bridge(18) Refrain(24)
 * 5(28) Coda(34) r2(36).
 */
export interface OracleRow {
  query: string;
  status: string;
  /** Why this project intentionally differs from the observed text. */
  deviation?: { expected: string; reason: string };
}

const range = (start: number, end: number, endBeat = 4): string => {
  const part = (label: string, measure: number): string => {
    const displayed = measure === 1 ? 1 : measure - 1;
    return `${label} measure: ${measure}${displayed !== measure ? `; ${label} displayed measure: ${displayed}` : ''}`;
  };
  return `Range selection; ${part('Start', start)}; Start beat: 1; ${part('End', end)}; End beat: ${endBeat}`;
};

const mark = (name: string, measure: number): string =>
  `Rehearsal mark: ${name}; Measure: ${measure}; Displayed measure: ${measure - 1}; Beat: 1; Staff 1 (Flute)`;

export const ORACLE: OracleRow[] = [
  { query: '5', status: range(5, 5) },
  { query: '3-7', status: range(3, 7) },
  { query: '7-3', status: '' },
  { query: '5-5', status: range(5, 5) },
  { query: '38-999', status: range(38, 38) },
  { query: '999-1000', status: '' },
  { query: '0-3', status: range(3, 3) },
  { query: '0', status: '' },
  { query: '41', status: '' },
  {
    query: '40',
    status:
      'Range selection; Start measure: 40; Start displayed measure: 39; Start beat: 1; End measure: 41; End displayed measure: 39; End beat: 1',
    deviation: {
      expected: range(40, 40),
      reason: 'The real status bar reports a nonexistent measure 41 for the final bar; the selection itself is measure 40.',
    },
  },
  { query: '1', status: range(1, 1, 1) },
  { query: 'p1', status: 'Page' },
  { query: 'p2', status: 'Page' },
  { query: 'P3', status: 'Page' },
  { query: 'p4', status: 'Page' },
  { query: 'p5', status: '' },
  { query: 'p0', status: '' },
  { query: 'p', status: '' },
  { query: 'p 2', status: '' },
  { query: 'p2x', status: '' },
  { query: 'a', status: mark('A', 6) },
  { query: 'rA', status: mark('A', 6) },
  { query: 'RB', status: mark('B', 12) },
  { query: 'b', status: mark('B', 12) },
  { query: 'br', status: mark('Bridge', 18) },
  { query: 'bridge', status: mark('Bridge', 18) },
  {
    query: 'refrain',
    status: '',
    deviation: {
      expected: mark('Refrain', 24),
      reason: 'The real app strips the r and looks for "efrain", so marks starting with R cannot be found by name.',
    },
  },
  { query: 'rrefrain', status: mark('Refrain', 24) },
  { query: 'efrain', status: '' },
  { query: 'r5', status: mark('5', 28) },
  { query: 'r', status: mark('Refrain', 24) },
  { query: 'rr2', status: mark('r2', 36) },
  {
    query: 'r2',
    status: '',
    deviation: {
      expected: mark('r2', 36),
      reason: 'Same cause: the real app only finds a mark named r2 when typing rr2.',
    },
  },
  { query: 'coda', status: mark('Coda', 34) },
  { query: 'zzz', status: '' },
  { query: '2-', status: '' },
  { query: '-5', status: '' },
  { query: ' 5', status: range(5, 5) },
  { query: '5 ', status: range(5, 5) },
  { query: '+5', status: range(5, 5) },
  { query: '1-2-3', status: '' },
  { query: '0x10', status: '' },
  { query: '05', status: range(5, 5) },
  { query: '٣', status: '' },
  { query: '', status: '' },
];

/** First measure of each page, as reported by the app's `-o fixture.mpos` export. */
export const ORACLE_PAGE_STARTS = [1, 14, 26, 38];
