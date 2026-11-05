/** An editable MusicXML score with undo history. Each entry is a full snapshot. */
export class ScoreDocument {
  private past: string[] = [];
  private future: string[] = [];
  private saved: string;

  constructor(private current: string) {
    this.saved = current;
  }

  /** MEI and timewise MusicXML can be viewed, but edits only target partwise MusicXML. */
  static isEditable(xml: string): boolean {
    return /<score-partwise[\s>]/.test(xml);
  }

  get xml(): string {
    return this.current;
  }

  get canUndo(): boolean {
    return this.past.length > 0;
  }

  get canRedo(): boolean {
    return this.future.length > 0;
  }

  get isDirty(): boolean {
    return this.current !== this.saved;
  }

  markSaved(): void {
    this.saved = this.current;
  }

  /** Runs an edit on a parsed copy. Nothing is recorded if it changes nothing. */
  edit(change: (doc: Document) => boolean): boolean {
    const doc = new DOMParser().parseFromString(this.current, 'application/xml');
    if (doc.getElementsByTagName('parsererror').length > 0 || !change(doc)) return false;
    this.past.push(this.current);
    this.future = [];
    this.current = new XMLSerializer().serializeToString(doc);
    return true;
  }

  undo(): boolean {
    const previous = this.past.pop();
    if (previous === undefined) return false;
    this.future.push(this.current);
    this.current = previous;
    return true;
  }

  redo(): boolean {
    const next = this.future.pop();
    if (next === undefined) return false;
    this.past.push(this.current);
    this.current = next;
    return true;
  }
}
