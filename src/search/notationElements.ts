/**
 * Port of NotationElements::search and its lookups
 * (MuseScore Studio v4.7.6, src/notation/internal/notationelements.cpp).
 */
import type { MeasureRef, RehearsalMarkRef, ScoreElement, ScoreModel } from '../score/model';
import { parseSearchCommand } from './searchCommandsParser';

/** C++ converts these indices through size_t and int; `| 0` gives the same wraparound. */
function measureAt(model: ScoreModel, oneBased: number): MeasureRef | null {
  const index = (oneBased - 1) | 0;
  return model.measures[index] ?? null;
}

/** First mark in score order whose plain text starts with `name`, ignoring case. */
function rehearsalMark(model: ScoreModel, name: string): RehearsalMarkRef | null {
  const wanted = name.toLowerCase();
  return model.rehearsalMarks.find((mark) => mark.text.toLowerCase().startsWith(wanted)) ?? null;
}

export function search(model: ScoreModel, text: string): ScoreElement[] {
  const data = parseSearchCommand(text);

  switch (data.type) {
    case 'invalid':
      return [];
    case 'rehearsalMark': {
      const mark =
        rehearsalMark(model, data.name) ?? (data.literalName ? rehearsalMark(model, data.literalName) : null);
      return mark ? [{ kind: 'rehearsalMark', mark }] : [];
    }
    case 'measure': {
      const measure = measureAt(model, data.index);
      return measure ? [{ kind: 'measure', measure }] : [];
    }
    case 'measureRange': {
      // Each end is looked up alone, so a range stays usable when one end is out
      // of bounds: '0-3' selects measure 3 and '38-999' selects measure 38.
      const start = measureAt(model, data.start);
      const end = measureAt(model, data.end);
      const result: ScoreElement[] = [];
      if (start) result.push({ kind: 'measure', measure: start });
      if (end && end !== start) result.push({ kind: 'measure', measure: end });
      return result;
    }
    case 'page': {
      const page = model.pages[(data.index - 1) | 0];
      return page ? [{ kind: 'page', page }] : [];
    }
  }
}
