import type { ScoreElement, ScoreModel } from '../score/model';
import { search } from './notationElements';
import { NO_SELECTION, selectElements, selectionStatus, type Selection } from './selection';

export interface SearchTarget {
  setSelection(selection: Selection): void;
  showItem(element: ScoreElement): Promise<void>;
}

/** The staff used when no note input is active, which is always the case in a viewer. */
const DEFAULT_STAFF = 0;

/**
 * Port of SearchPopupModel::search. It runs on every keystroke: the selection is
 * cleared first, so text that matches nothing leaves the score deselected. There
 * is no "not found" message and no next-match cycling.
 */
export class SearchController {
  private generation = 0;

  constructor(
    private readonly model: ScoreModel,
    private readonly target: SearchTarget,
    private readonly onStatus: (status: string) => void,
  ) {}

  async search(text: string): Promise<void> {
    const generation = ++this.generation;
    const elements = search(this.model, text);
    const selection = elements.length > 0 ? selectElements(elements, DEFAULT_STAFF) : NO_SELECTION;

    this.target.setSelection(selection);
    this.onStatus(selectionStatus(this.model, selection));

    if (elements.length > 0 && generation === this.generation) {
      await this.target.showItem(elements[0]);
    }
  }
}
