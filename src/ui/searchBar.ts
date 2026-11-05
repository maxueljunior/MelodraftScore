/**
 * The Find / Go to bar. Behaviour from SearchPopup.qml, plus what the real app was
 * observed doing: reopening keeps the previous text, selected for replacing.
 */
export class SearchBar {
  readonly element: HTMLElement;
  private readonly input: HTMLInputElement;

  constructor(
    private readonly onSearch: (text: string) => void,
    private readonly onClosed: () => void,
  ) {
    this.element = document.createElement('div');
    this.element.className = 'search-bar';
    this.element.setAttribute('role', 'search');
    this.element.hidden = true;

    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'icon-button search-close';
    close.setAttribute('aria-label', 'Close search');
    close.textContent = '×';
    close.addEventListener('click', () => this.hide());

    const label = document.createElement('label');
    label.textContent = 'Find / Go to:';
    label.htmlFor = 'find-input';

    this.input = document.createElement('input');
    this.input.id = 'find-input';
    this.input.type = 'text';
    this.input.autocomplete = 'off';
    this.input.spellcheck = false;
    this.input.addEventListener('input', () => this.onSearch(this.input.value));
    this.input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === 'Escape') {
        event.preventDefault();
        // Qt.callLater(hide): closing happens after the key has been handled.
        setTimeout(() => this.hide());
      }
    });

    // DOM order gives the upstream tab order (input first); CSS shows close first.
    this.element.append(label, this.input, close);
  }

  show(): void {
    this.element.hidden = false;
    this.input.focus();
    this.input.select();
  }

  /** For a newly opened score: closed, with no leftover text. */
  reset(): void {
    this.element.hidden = true;
    this.input.value = '';
  }

  hide(): void {
    if (this.element.hidden) return;
    this.element.hidden = true;
    this.onClosed();
  }
}
