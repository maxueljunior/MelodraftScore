// The Layout panel (MuseScore's LayoutPanel, the "Instruments" panel of older versions), downloaded when the panel
// first opens (item L5l). What it lists is LayoutPanelTreeModel::load and PartTreeItem (leve_layout in
// tools/leve/engine/main.cpp): the score's instruments in its order, or in a part the part's, with the score's other
// instruments shown hidden. Each has its eye (VisibilityBox): showing or hiding the instrument is an undoable change
// of the notation shown (NotationParts::setPartVisible), and may mute its tracks (PlaybackController::onPartChanged,
// Preferences > Audio & MIDI). The control bar (LayoutControlPanel: Add, Move up, Move down, Remove), the staves under
// each instrument, its settings and the system markings are not here yet: they are shown off, and say so.
import './layout.css';
import type { EngineClient } from './engineClient';
import { t } from './i18n';
import type { LayoutState } from './protocol';

export interface LayoutHost {
  engine: EngineClient;
  /** Waits until the engine has the score of the tab shown open; false when no score is shown. */
  ready(): Promise<boolean>;
  /** The eye of the instrument `part` (its index in the score): shown or hidden in the notation shown. */
  setVisible(part: number, visible: boolean): Promise<void>;
  tell(text: string): void;
}

/** The panel's icons, drawn as the app's (20 px, a 1.6 stroke), here because only the panel uses them. */
const ICONS = `<svg xmlns="http://www.w3.org/2000/svg" style="display:none">
<symbol id="i-eye" viewBox="0 0 20 20"><path d="M2.5 10s2.8-5 7.5-5 7.5 5 7.5 5-2.8 5-7.5 5-7.5-5-7.5-5z"/><circle cx="10" cy="10" r="2.3"/></symbol>
<symbol id="i-eye-off" viewBox="0 0 20 20"><path d="M2.5 9s2.8 5 7.5 5 7.5-5 7.5-5M5.2 12.4 3.8 14.3M10 14v2.4M14.8 12.4l1.4 1.9"/></symbol>
<symbol id="i-up" viewBox="0 0 20 20"><path d="M10 16V4.5M5 9.5l5-5 5 5"/></symbol>
<symbol id="i-down" viewBox="0 0 20 20"><path d="M10 4v11.5M5 10.5l5 5 5-5"/></symbol>
<symbol id="i-del" viewBox="0 0 20 20"><path d="M4 6h12M8 6V4h4v2M5.8 6l.9 10.5h6.6L14.2 6"/></symbol>
</svg>`;

const icon = (id: string) => `<svg class="i" aria-hidden="true"><use href="#${id}" /></svg>`;

export class Layout {
  readonly el = document.createElement('div');
  private host: LayoutHost;
  private state: LayoutState = { parts: [] };
  private busy = false;

  constructor(host: LayoutHost) {
    this.host = host;
    this.el.className = 'ly';
    if (!document.getElementById('i-eye')) document.body.insertAdjacentHTML('beforeend', ICONS);
  }

  /** Reads the instruments again from the engine (another score or part, or a change of the score). */
  async refresh(): Promise<void> {
    try {
      this.state = (await this.host.ready()) ? await this.host.engine.request('layout', {}) : { parts: [] };
    } catch {
      this.state = { parts: [] };
    }
    this.render();
  }

  private render(): void {
    // The eye that had the focus keeps it when the list is drawn again
    const focused = (document.activeElement as HTMLElement | null)?.dataset.lyPart;
    this.el.replaceChildren();
    if (!this.state.parts.length) {
      const empty = document.createElement('p');
      empty.className = 'empty';
      empty.textContent = t('layoutNoScore');
      this.el.append(empty);
      return;
    }

    // LayoutControlPanel: "Add" and the selection's Move up, Move down and Remove, not here yet
    const bar = document.createElement('div');
    bar.className = 'ly-bar';
    const off = (label: string, iconId: string, text?: string) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = text ? 'b ly-add' : 'b ic';
      button.setAttribute('aria-disabled', 'true');
      button.setAttribute('aria-label', label);
      button.title = t('notYetOf', label);
      button.innerHTML = icon(iconId);
      if (text) button.append(text);
      button.addEventListener('click', () => this.host.tell(t('notYetOf', label)));
      return button;
    };
    const add = t('layoutAdd');
    bar.append(off(add, 'i-plus', add), off(t('layoutMoveUp'), 'i-up'), off(t('layoutMoveDown'), 'i-down'), off(t('layoutRemove'), 'i-del'));
    this.el.append(bar);

    const list = document.createElement('ul');
    list.className = 'ly-list';
    list.setAttribute('aria-label', t('layout'));
    for (const part of this.state.parts) {
      const row = document.createElement('li');
      row.className = 'ly-row';
      row.classList.toggle('hidden', !part.visible);
      const eye = document.createElement('button');
      eye.type = 'button';
      eye.className = 'b ic ly-eye';
      eye.dataset.lyPart = String(part.part);
      // VisibilityBox's accessible name: "<instrument>, Visible" or "…, Hidden"; the tooltip, what a press does
      eye.setAttribute('aria-label', `${part.name}, ${t(part.visible ? 'layoutVisible' : 'layoutHidden')}`);
      eye.innerHTML = icon(part.visible ? 'i-eye' : 'i-eye-off');
      if (part.exists) {
        eye.title = t(part.visible ? 'hideInstrument' : 'showInstrument');
        eye.addEventListener('click', () => void this.toggle(part.part, !part.visible));
      } else {
        // In a part, an instrument it has not: the desktop adds it to the part (PartTreeItem::createAndAddPart)
        eye.setAttribute('aria-disabled', 'true');
        eye.title = t('layoutNotInPart', part.name);
        eye.addEventListener('click', () => this.host.tell(t('layoutNotInPart', part.name)));
      }
      const name = document.createElement('span');
      name.className = 'ly-name';
      name.textContent = part.name;
      row.append(eye, name);
      list.append(row);
    }
    this.el.append(list);

    const hint = document.createElement('p');
    hint.className = 'ly-hint';
    hint.textContent = t('layoutHint');
    this.el.append(hint);

    if (focused !== undefined) this.el.querySelector<HTMLElement>(`[data-ly-part="${focused}"]`)?.focus();
  }

  private async toggle(part: number, visible: boolean): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      await this.host.setVisible(part, visible);
    } finally {
      this.busy = false;
    }
  }
}
