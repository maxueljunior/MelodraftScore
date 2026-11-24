// The Layout panel (MuseScore's LayoutPanel, the "Instruments" panel of older versions), downloaded when the panel
// first opens (item L5l). What it lists is LayoutPanelTreeModel::load and PartTreeItem (leve_layout in
// tools/leve/engine/main.cpp): the score's instruments in its order, or in a part the part's, with the score's other
// instruments shown hidden. Each has its eye (VisibilityBox): showing or hiding the instrument is an undoable change
// of the notation shown (NotationParts::setPartVisible), and may mute its tracks (PlaybackController::onPartChanged,
// Preferences > Audio & MIDI). An instrument the notation has opens (its arrow, VisibilityControls' expand button) to
// its staves (item L5l2): each with its eye (StaffTreeItem) and, last, "Add staff" (StaffControlTreeItem). The control
// bar (LayoutControlPanel: Add, Move up, Move down, Remove), the settings (InstrumentSettingsPopup, StaffSettingsPopup)
// and the system markings are not here yet: they are shown off, and say so.
import './layout.css';
import type { EngineClient } from './engineClient';
import { lang, t } from './i18n';
import { CLEF_NAMES } from './layoutData';
import type { LayoutState, LayoutStaff } from './protocol';

export interface LayoutHost {
  engine: EngineClient;
  /** Waits until the engine has the score of the tab shown open; false when no score is shown. */
  ready(): Promise<boolean>;
  /** The eye of the instrument `part` (its index in the score): shown or hidden in the notation shown. */
  setVisible(part: number, visible: boolean): Promise<void>;
  /** The eye of the staff `staff` (its index in the score) of the instrument `part`. */
  setStaffVisible(staff: number, visible: boolean, part: number): Promise<void>;
  /** "Add staff" under the instrument `part`. */
  addStaff(part: number): Promise<void>;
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

/** Staff::staffName in the app's language (its clef's user name, which the engine gives in English), and "[LINK] …"
 *  before a staff linked to another (StaffTreeItem::init). */
function staffTitle(staff: LayoutStaff): string {
  const at = CLEF_NAMES.en.indexOf(staff.name);
  const name = at < 0 ? staff.name : (CLEF_NAMES[lang] ?? CLEF_NAMES.en)[at];
  return staff.linked ? t('layoutLinked', name) : name;
}

export class Layout {
  readonly el = document.createElement('div');
  private host: LayoutHost;
  private state: LayoutState = { parts: [] };
  private busy = false;
  /** The instruments open to their staves, by their index in the score (the tree's expanded rows). */
  private expanded = new Set<number>();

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

  /** A control shown off, which says why when pressed. */
  private off(button: HTMLButtonElement, label: string): HTMLButtonElement {
    button.setAttribute('aria-disabled', 'true');
    button.title = t('notYetOf', label);
    button.addEventListener('click', () => this.host.tell(t('notYetOf', label)));
    return button;
  }

  private button(className: string, label: string, iconId: string): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = className;
    button.setAttribute('aria-label', label);
    button.innerHTML = icon(iconId);
    return button;
  }

  /** VisibilityBox: the accessible name "<title>, Visible" or "…, Hidden"; the tooltip, what a press does. */
  private eye(title: string, visible: boolean, key: string, tip: string): HTMLButtonElement {
    const eye = this.button('b ic ly-eye', `${title}, ${t(visible ? 'layoutVisible' : 'layoutHidden')}`, visible ? 'i-eye' : 'i-eye-off');
    eye.dataset.ly = key;
    eye.title = tip;
    return eye;
  }

  /** The settings button (LayoutPanelItemDelegate's cog: InstrumentSettingsPopup, StaffSettingsPopup), not here yet. */
  private settings(key: string): HTMLButtonElement {
    const cog = this.off(this.button('b ic ly-cog', t('layoutSettings'), 'i-cog'), t('layoutSettings'));
    cog.dataset.ly = key;
    return cog;
  }

  private render(): void {
    // The control that had the focus keeps it when the list is drawn again
    const focused = (document.activeElement as HTMLElement | null)?.dataset.ly;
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
    const add = t('layoutAdd');
    const addButton = this.off(this.button('b ly-add', add, 'i-plus'), add);
    addButton.append(add);
    bar.append(
      addButton,
      this.off(this.button('b ic', t('layoutMoveUp'), 'i-up'), t('layoutMoveUp')),
      this.off(this.button('b ic', t('layoutMoveDown'), 'i-down'), t('layoutMoveDown')),
      this.off(this.button('b ic', t('layoutRemove'), 'i-del'), t('layoutRemove')),
    );
    this.el.append(bar);

    const list = document.createElement('ul');
    list.className = 'ly-list';
    list.setAttribute('aria-label', t('layout'));
    for (const part of this.state.parts) {
      const item = document.createElement('li');
      item.className = 'ly-part';
      const row = document.createElement('div');
      row.className = 'ly-row';
      row.classList.toggle('hidden', !part.visible);
      const key = `p${part.part}`;
      const eye = this.eye(part.name, part.visible, key, '');
      if (part.exists) {
        eye.title = t(part.visible ? 'hideInstrument' : 'showInstrument');
        eye.addEventListener('click', () => void this.act(() => this.host.setVisible(part.part, !part.visible)));
      } else {
        // In a part, an instrument it has not: the desktop adds it to the part (PartTreeItem::createAndAddPart)
        eye.setAttribute('aria-disabled', 'true');
        eye.title = t('layoutNotInPart', part.name);
        eye.addEventListener('click', () => this.host.tell(t('layoutNotInPart', part.name)));
      }
      row.append(eye);

      const open = part.exists && this.expanded.has(part.part);
      const staves = document.createElement('ul');
      staves.className = 'ly-staves';
      staves.id = `ly-staves-${part.part}`;
      if (part.exists) {
        // The instrument's name opens and closes its staves, with the arrow before it (VisibilityControls)
        const disclosure = document.createElement('button');
        disclosure.type = 'button';
        disclosure.className = 'ly-disc';
        disclosure.dataset.ly = `d${part.part}`;
        disclosure.setAttribute('aria-expanded', String(open));
        disclosure.setAttribute('aria-controls', staves.id);
        disclosure.title = t(open ? 'layoutCollapse' : 'layoutExpand');
        disclosure.innerHTML = icon('i-chevr');
        const name = document.createElement('span');
        name.className = 'ly-name';
        name.textContent = part.name;
        disclosure.append(name);
        disclosure.addEventListener('click', () => {
          if (this.expanded.has(part.part)) this.expanded.delete(part.part);
          else this.expanded.add(part.part);
          this.render();
        });
        row.append(disclosure, this.settings(`s${part.part}`));
      } else {
        const name = document.createElement('span');
        name.className = 'ly-name ly-name-only';
        name.textContent = part.name;
        row.append(name);
      }
      item.append(row);

      if (open) {
        for (const staff of part.staves) {
          const staffItem = document.createElement('li');
          staffItem.className = 'ly-row ly-staff';
          staffItem.classList.toggle('hidden', !staff.visible);
          const title = staffTitle(staff);
          const staffEye = this.eye(title, staff.visible, `t${staff.staff}`, t(staff.visible ? 'hideStaff' : 'showStaff'));
          staffEye.addEventListener('click', () => void this.act(() => this.host.setStaffVisible(staff.staff, !staff.visible, part.part)));
          const name = document.createElement('span');
          name.className = 'ly-name';
          name.textContent = title;
          staffItem.append(staffEye, name, this.settings(`c${staff.staff}`));
          staves.append(staffItem);
        }
        // LayoutPanelItemControl: "Add staff", the last row under the instrument
        const addItem = document.createElement('li');
        addItem.className = 'ly-staff ly-add-staff';
        const addStaff = this.button('b ly-add-row', t('layoutAddStaff'), 'i-plus');
        addStaff.removeAttribute('aria-label');
        addStaff.dataset.ly = `a${part.part}`;
        addStaff.append(t('layoutAddStaff'));
        addStaff.addEventListener('click', () => void this.act(() => this.host.addStaff(part.part)));
        addItem.append(addStaff);
        staves.append(addItem);
        item.append(staves);
      }
      list.append(item);
    }
    this.el.append(list);

    const hint = document.createElement('p');
    hint.className = 'ly-hint';
    hint.textContent = t('layoutHint');
    this.el.append(hint);

    if (focused !== undefined) this.el.querySelector<HTMLElement>(`[data-ly="${focused}"]`)?.focus();
  }

  /** One change at a time: the engine's answer redraws the panel (refresh) before the next. */
  private async act(change: () => Promise<void>): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      await change();
    } finally {
      this.busy = false;
    }
  }
}
