/**
 * The parts of Score::select that Find / Go to reaches, and the status text from
 * NotationAccessibility (MuseScore Studio v4.7.6, src/engraving/dom/score.cpp and
 * src/notation/internal/notationaccessibility.cpp).
 */
import type { MeasureRef, RehearsalMarkRef, PageRef, ScoreElement, ScoreModel } from '../score/model';

export type Selection =
  | { state: 'none' }
  /** Physical measure indices, inclusive, on a single staff. */
  | { state: 'range'; first: number; last: number; staff: number }
  | { state: 'single'; element: { kind: 'rehearsalMark'; mark: RehearsalMarkRef } | { kind: 'page'; page: PageRef } };

export const NO_SELECTION: Selection = { state: 'none' };

/** Measure::coveringMMRestOrThis: a measure inside a multimeasure rest selects the rest. */
function coveringSpan(measure: MeasureRef): { first: number; last: number } {
  return measure.covering ?? { first: measure.index, last: measure.index };
}

/**
 * SearchPopupModel::search picks SINGLE for one element and RANGE otherwise. A
 * measure always becomes a range selection, and it only ever spans one staff.
 */
export function selectElements(elements: ScoreElement[], staff: number): Selection {
  let selection: Selection = NO_SELECTION;

  for (const element of elements) {
    if (element.kind !== 'measure') {
      selection = { state: 'single', element };
      continue;
    }
    const span = coveringSpan(element.measure);
    selection =
      selection.state === 'range'
        ? { ...selection, first: Math.min(selection.first, span.first), last: Math.max(selection.last, span.last) }
        : { state: 'range', first: span.first, last: span.last, staff };
  }

  return selection;
}

function displayedPart(label: string, measure: MeasureRef): string {
  return measure.displayed !== measure.index + 1 ? `; ${label}: ${measure.displayed}` : '';
}

function rangeStatus(model: ScoreModel, first: number, last: number): string {
  const start = model.measures[first];
  const end = model.measures[last];
  return (
    `Range selection; Start measure: ${start.index + 1}${displayedPart('Start displayed measure', start)}; Start beat: 1; ` +
    `End measure: ${end.index + 1}${displayedPart('End displayed measure', end)}; End beat: ${end.lastBeat}`
  );
}

function markStatus(model: ScoreModel, mark: RehearsalMarkRef): string {
  const measure = model.measures[mark.measureIndex];
  const staffName = mark.staffName ? ` (${mark.staffName})` : '';
  return (
    `Rehearsal mark: ${mark.text}; Measure: ${measure.index + 1}${displayedPart('Displayed measure', measure)}; ` +
    `Beat: ${mark.beat}; Staff ${mark.staff}${staffName}`
  );
}

/** The status bar text. Empty when nothing is selected. */
export function selectionStatus(model: ScoreModel, selection: Selection): string {
  switch (selection.state) {
    case 'none':
      return '';
    case 'range':
      return rangeStatus(model, selection.first, selection.last);
    case 'single':
      return selection.element.kind === 'page' ? 'Page' : markStatus(model, selection.element.mark);
  }
}
