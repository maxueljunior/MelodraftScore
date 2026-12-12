// Item L10c5: the dynamics popup (DynamicPopup.qml and DynamicPopupModel), shown while a dynamic is selected alone or
// edited (NotationViewInputController: selectionChanged and textEditingStarted), above it or below it (placeAbove).
// Seven pages of buttons (DYN_POPUP_PAGES): the dynamics, drawn by the engine in the score's music font
// (leve_action_dynamic_icons), and on the sixth the crescendo and the diminuendo. A dynamic's button gives the
// dynamic its type ("dynamic-popup <page> <index>": addOrChangeDynamic), a hairpin's adds one after it, or removes or
// changes the one there (addHairpinToDynamic). The arrows go round the pages; with the keyboard, Left and Right move
// among the buttons and past the ends to the other pages, and Esc closes it. It takes no focus from a press (the
// popup's focusPolicies: no ClickFocus), so the dynamic's text stays edited.
import { drawPage } from './draw';
import { t } from './i18n';
import type { EngineClient } from './engineClient';
import type { DynamicIcons, PageFont } from './protocol';

export interface DynamicPopupHost {
  engine: EngineClient;
  fontsReady: (list: PageFont[]) => Promise<void>;
  /** "dynamic-popup" with the button's page and index */
  apply: (page: number, index: number) => void;
  /** Esc in the popup: the keyboard back to the score */
  leave: () => void;
}

/** Where it goes: the dynamic's box in the pages' pixels, and whether above it */
export interface DynamicPlace {
  left: number;
  top: number;
  width: number;
  height: number;
  above: boolean;
}

/** The theme's ink, as #rrggbb (the icons' color) */
function inkColor(): string {
  const probe = document.createElement('span');
  probe.style.color = 'var(--ink)';
  document.body.append(probe);
  const [r, g, b] = (getComputedStyle(probe).color.match(/\d+/g) ?? ['0', '0', '0']).map(Number);
  probe.remove();
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

/** The crescendo's and the diminuendo's lines (the popup's Canvas: from 4 pixels in, 4 pixels apart at the open end) */
function hairpinIcon(width: number, crescendo: boolean): string {
  const [closed, open] = crescendo ? [4, width - 4] : [width - 4, 4];
  return `<svg viewBox="0 0 ${width} 30" width="${width}" height="30" aria-hidden="true"><path d="M${open} 11 ${closed} 15 ${open} 19" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}

const ARROW = (path: string) =>
  `<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="${path}" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

export class DynamicPopup {
  readonly el = document.createElement('div');
  private readonly host: DynamicPopupHost;
  private readonly prev = document.createElement('button');
  private readonly next = document.createElement('button');
  private readonly row = document.createElement('div');
  private icons: Promise<{ data: DynamicIcons; sprite: string } | null> | null = null;
  private loaded: { data: DynamicIcons; sprite: string } | null = null;
  private page = 0;
  private place: DynamicPlace | null = null;
  /** Closed by Esc until the next dynamic is chosen */
  private dismissed = false;

  constructor(host: DynamicPopupHost) {
    this.host = host;
    this.el.className = 'dyn-popup';
    this.el.hidden = true;
    this.el.setAttribute('role', 'toolbar');
    this.el.setAttribute('aria-label', t('dynPopup'));
    this.row.className = 'dyn-row';
    for (const [button, path, label, step] of [
      [this.prev, 'M10 4 6 8l4 4', t('dynPrev'), -1],
      [this.next, 'M6 4l4 4-4 4', t('dynNext'), 1],
    ] as const) {
      button.type = 'button';
      button.className = 'dyn-arrow';
      button.tabIndex = -1;
      button.innerHTML = ARROW(path);
      button.setAttribute('aria-label', label);
      button.title = label;
      button.addEventListener('click', () => this.turn(step, null));
    }
    this.el.append(this.prev, this.row, this.next);
    // A press here is not a click on the score (the desktop's popup is a window of its own), and takes no focus
    for (const type of ['pointerdown', 'pointermove', 'pointerup', 'dblclick'] as const) {
      this.el.addEventListener(type, (event) => {
        event.stopPropagation();
        if (type === 'pointerdown') event.preventDefault();
      });
    }
    this.el.addEventListener('keydown', (event) => this.key(event));
  }

  /** Shown for a dynamic at `place` (null: hidden). `fresh`: another dynamic than the last one, which a closed popup
   *  shows again for, on its first page (a new popup in the desktop app). */
  show(place: DynamicPlace | null, fresh: boolean): void {
    if (fresh) {
      this.dismissed = false;
      this.page = 0;
    }
    this.place = place;
    if (!place || this.dismissed) {
      this.hide();
      return;
    }
    if (!this.loaded) {
      void this.load().then((ok) => ok && this.place === place && this.render());
      return;
    }
    this.render();
  }

  hide(): void {
    if (this.el.contains(document.activeElement)) this.host.leave();
    this.el.hidden = true;
  }

  /** Item L10i8: the view scrolled or zoomed by the user (AbstractNotationPaintView::moveCanvas, setScaling): closed until
   *  another dynamic is chosen, as by Esc */
  dismiss(): void {
    if (this.el.hidden) return;
    this.dismissed = true;
    this.hide();
  }

  /** Item L10i6: "notation-popup-menu" (AbstractNotationPaintView::toggleElementPopup): hidden when it is shown, else
   *  shown for its dynamic at `place` (also after Esc closed it). */
  toggle(place: DynamicPlace | null): void {
    if (!this.el.hidden) {
      this.dismissed = true;
      this.hide();
      return;
    }
    this.dismissed = false;
    this.show(place, false);
  }

  /** Placed again where its dynamic is now (the zoom changed) */
  replace(place: DynamicPlace | null): void {
    if (this.el.hidden) return;
    this.place = place;
    if (!place) this.hide();
    else this.position();
  }

  /** The icons of another score's music font are asked for again */
  forget(): void {
    if (this.loaded?.sprite) URL.revokeObjectURL(this.loaded.sprite);
    this.loaded = null;
    this.icons = null;
  }

  private load(): Promise<boolean> {
    this.icons ??= this.host.engine
      .request('dynamicIcons', { color: inkColor() })
      .then(async (data) => {
        if (!data) return null;
        await this.host.fontsReady(data.fonts);
        const ratio = Math.max(1, Math.ceil(window.devicePixelRatio || 1));
        const [width, height, count] = data.icons;
        const canvas = document.createElement('canvas');
        canvas.width = width * ratio;
        canvas.height = Math.max(1, height * count * ratio);
        const ctx = canvas.getContext('2d');
        if (!ctx) return null;
        drawPage(ctx, data.page, ratio, 0, 0);
        const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve));
        return (this.loaded = { data, sprite: blob ? URL.createObjectURL(blob) : '' });
      })
      .catch((error: unknown) => {
        console.error('dynamics popup:', error);
        this.icons = null;
        return null;
      });
    return this.icons.then((icons) => !!icons);
  }

  /** The buttons of the page shown */
  private render(): void {
    const loaded = this.loaded;
    if (!loaded) return;
    const { data, sprite } = loaded;
    const [width, height] = data.icons;
    const focused = [...this.row.children].indexOf(document.activeElement as Element);
    this.row.replaceChildren();
    let icon = 0;
    let first = -1;
    data.buttons.forEach(([page, buttonWidth, name], at) => {
      const hairpin = page === 5;
      if (page !== this.page) {
        if (!hairpin) icon += 1;
        return;
      }
      if (first < 0) first = at;
      const index = at - first;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'dyn-button';
      button.tabIndex = index === 0 ? 0 : -1;
      button.style.width = `${buttonWidth}px`;
      button.setAttribute('aria-label', name);
      button.title = name;
      if (hairpin) {
        button.innerHTML = hairpinIcon(buttonWidth, index === 0);
      } else {
        const picture = document.createElement('span');
        picture.className = 'dyn-icon';
        picture.setAttribute('aria-hidden', 'true');
        picture.style.width = `${buttonWidth}px`;
        picture.style.height = `${height}px`;
        picture.style.backgroundImage = `url(${sprite})`;
        picture.style.backgroundSize = `${width}px auto`;
        picture.style.backgroundPosition = `0 ${-icon * height}px`;
        button.append(picture);
        icon += 1;
      }
      button.addEventListener('click', () => this.host.apply(this.page, index));
      this.row.append(button);
    });
    if (this.el.parentElement && this.el.hidden) this.el.hidden = false;
    this.position();
    if (focused >= 0) this.focusButton(Math.min(focused, this.row.childElementCount - 1));
  }

  /** Above or below the dynamic (PopupView's PreferAbove and PreferBelow: the other side when there is no room in the
   *  view), centred on it, inside the pages */
  private position(): void {
    const place = this.place;
    const pages = this.el.parentElement;
    if (!place || !pages) return;
    this.el.hidden = false;
    const gap = 6;
    const { offsetWidth: width, offsetHeight: height } = this.el;
    const scroller = pages.parentElement;
    const viewTop = scroller ? scroller.scrollTop - pages.offsetTop : 0;
    const viewBottom = scroller ? viewTop + scroller.clientHeight : Infinity;
    const above = place.top - gap - height;
    const below = place.top + place.height + gap;
    let top = place.above ? above : below;
    if (place.above && above < viewTop && below + height <= viewBottom) top = below;
    else if (!place.above && below + height > viewBottom && above >= viewTop) top = above;
    const left = Math.min(Math.max(0, place.left + place.width / 2 - width / 2), Math.max(0, pages.scrollWidth - width));
    this.el.style.left = `${Math.round(left)}px`;
    this.el.style.top = `${Math.round(top)}px`;
  }

  private pageCount(): number {
    const buttons = this.loaded?.data.buttons ?? [];
    return buttons.length ? buttons[buttons.length - 1][0] + 1 : 1;
  }

  /** goToPreviousPage and goToNextPage, round the pages; `focus` the button to give the keyboard to (first or last) */
  private turn(step: number, focus: 'first' | 'last' | null): void {
    const count = this.pageCount();
    this.page = (this.page + step + count) % count;
    this.render();
    if (focus) this.focusButton(focus === 'first' ? 0 : this.row.childElementCount - 1);
  }

  private focusButton(index: number): void {
    const buttons = [...this.row.children] as HTMLButtonElement[];
    buttons.forEach((button, at) => (button.tabIndex = at === index ? 0 : -1));
    buttons[index]?.focus();
  }

  private key(event: KeyboardEvent): void {
    const buttons = [...this.row.children] as HTMLButtonElement[];
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      this.dismissed = true;
      this.hide();
      return;
    }
    if (at < 0) return;
    if (event.key === 'Enter' || event.key === ' ') {
      // (the score's shortcuts are not to have these keys: Enter edits the element there)
      event.preventDefault();
      event.stopPropagation();
      buttons[at].click();
      return;
    }
    const back = event.key === 'ArrowLeft' || event.key === 'ArrowUp';
    const forth = event.key === 'ArrowRight' || event.key === 'ArrowDown';
    if (!back && !forth && event.key !== 'Home' && event.key !== 'End') return;
    event.preventDefault();
    event.stopPropagation();
    if (event.key === 'Home') this.focusButton(0);
    else if (event.key === 'End') this.focusButton(buttons.length - 1);
    else if (back && at === 0) this.turn(-1, 'last');
    else if (forth && at === buttons.length - 1) this.turn(1, 'first');
    else this.focusButton(at + (back ? -1 : 1));
  }
}
