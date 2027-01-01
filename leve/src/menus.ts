// Menus: the menu bar and the pop-up menus (and their submenus), with the ARIA menu roles and the keyboard of a
// desktop program: Alt reaches the bar, arrows move, Enter or Space runs, Right and Left go in and out of
// submenus, Esc closes, and the underlined letter runs its item. Titles use MuseScore's & before that letter.
// A submenu with no room beside its menu (a phone) opens in the menu's place, with a row at the top to go back.

export interface MenuItem {
  /** Item L48: the entry's code in the menus' data, by which showWay finds it */
  code?: string;
  /** The title, with & before the letter that runs it from the keyboard. */
  label: string;
  shortcut?: string;
  /** Said about the shortcut (one the browser keeps for itself here): its tooltip, and read with the item. */
  shortcutNote?: string;
  /** Shown but not runnable; `hint` says why. */
  disabled?: boolean;
  hint?: string;
  /** On or off; undefined when the item is not a toggle. */
  checked?: boolean;
  /** The items of a submenu, built when it opens. */
  sub?: () => MenuNode[];
  run?: () => void;
  /** Item L23i: a short word beside the title, in the shortcut's place (the File menu's "New" on Convert file…); read
   *  with the item, not as part of its name. */
  badge?: string;
  /** Item L78: what is only known once the engine answers (whether it is on, or can run at all), put in the open menu then */
  later?: () => Promise<Pick<MenuItem, 'checked' | 'disabled' | 'hint'> | null>;
  /** Item L84c: an icon (its symbol in the page, without "i-") in the check's place */
  icon?: string;
  /** Item L84c: words over this item, which are not one (where the score is; the name of a group) */
  before?: HTMLElement;
}
export type MenuNode = MenuItem | 'sep';

/** Where the menus tell about an item that cannot run yet. */
let tell: (text: string) => void = () => {};
export function onDisabledItem(callback: (text: string) => void): void {
  tell = callback;
}

/** The name of the row that goes back from a submenu opened in its menu's place. */
let backText = 'Back';
export function setBackText(text: string): void {
  backText = text;
}

/** A title split at its keyboard letter: "&&" is a plain "&", and the first other "&" marks the next letter. */
function splitLabel(label: string): { before: string; letter: string; after: string } {
  let before = '';
  for (let i = 0; i < label.length; i += 1) {
    if (label[i] !== '&') before += label[i];
    else if (label[i + 1] === '&') {
      before += '&';
      i += 1;
    } else if (i + 1 < label.length) {
      return { before, letter: label[i + 1], after: label.slice(i + 2).replace(/&(.)/g, '$1') };
    }
  }
  return { before, letter: '', after: '' };
}

/** The letter that runs an item from the keyboard, lower case, or ''. */
export const mnemonicOf = (label: string): string => splitLabel(label).letter.toLowerCase();
const plainLabel = (label: string): string => {
  const { before, letter, after } = splitLabel(label);
  return before + letter + after;
};

/** Writes a title into `el`, with its keyboard letter underlined (the underline shows while the keyboard is in use). */
export function writeLabel(el: HTMLElement, label: string): void {
  const { before, letter, after } = splitLabel(label);
  if (!letter) {
    el.textContent = before;
    return;
  }
  const u = document.createElement('u');
  u.textContent = letter;
  el.replaceChildren(before, u, after);
}

const SVG = 'http://www.w3.org/2000/svg';
function icon(name: string): SVGSVGElement {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('class', 'i');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(SVG, 'use');
  use.setAttribute('href', `#i-${name}`);
  svg.append(use);
  return svg;
}

interface Owner {
  /** The element focus goes back to when the menu closes. */
  anchor: HTMLElement;
  /** Item L9f: where focus goes back instead, when the menu was opened by a button that took no focus from the mouse
   *  (the note input toolbar's, as the desktop's: the keys typed after a choice still go to the score). */
  returnTo?: HTMLElement;
  /** Left and Right at the top level move through the menu bar. */
  bar?: MenuBar;
  onClose?: () => void;
}

const open: Popup[] = [];
/** Item L48: the codes from the first menu opened to the item being shown (showWay) */
let way: string[] = [];
/** Where the mouse was pressed last: a menu that opens under it, still, does not take the item there for the one meant */
let pressed = { x: -1, y: -1 };

/** Closes every open menu. With `restore`, focus goes back to where the first one came from. */
export function closeMenus(restore = false): void {
  const first = open[0];
  way = [];
  while (open.length) open.pop()!.remove();
  if (restore && first) (first.owner.returnTo ?? first.owner.anchor).focus();
}

export const menusOpen = (): boolean => open.length > 0;

class Popup {
  readonly el: HTMLDivElement;
  readonly items: HTMLButtonElement[] = [];
  private readonly nodes: MenuItem[] = [];
  private hoverTimer = 0;
  child: Popup | null = null;
  anchorIndex = -1;
  /** Opened in the parent's place, with a back row first (drillIn). */
  drilled = false;
  readonly owner: Owner;
  readonly parent: Popup | null;

  constructor(nodes: MenuNode[], owner: Owner, parent: Popup | null, label: string) {
    this.owner = owner;
    this.parent = parent;
    this.el = document.createElement('div');
    this.el.className = 'pop';
    this.el.setAttribute('role', 'menu');
    this.el.setAttribute('aria-label', plainLabel(label));
    // Measured from the window's edge, and not from where it is put in the page: in a popover it had only the room beside it
    this.el.style.left = '0';
    for (const node of nodes) {
      if (node === 'sep') {
        const hr = document.createElement('hr');
        hr.setAttribute('role', 'separator');
        this.el.append(hr);
        continue;
      }
      if (node.before) {
        node.before.setAttribute('role', 'presentation');
        this.el.append(node.before);
      }
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'mi';
      button.tabIndex = -1;
      // A submenu's check says the current choice is inside it (the mixer's sound menus): it stays a menu item.
      button.setAttribute('role', node.checked === undefined || node.sub ? 'menuitem' : 'menuitemcheckbox');
      if (node.checked !== undefined && !node.sub) button.setAttribute('aria-checked', String(node.checked));
      const check = document.createElement('span');
      if (node.checked) check.append(icon('check'));
      else if (node.icon) check.append(icon(node.icon));
      const text = document.createElement('span');
      writeLabel(text, node.label);
      const key = document.createElement('span');
      key.className = 'k';
      if (node.shortcut) key.textContent = node.shortcut;
      else if (node.badge) {
        const badge = document.createElement('span');
        badge.className = 'm-badge';
        badge.textContent = node.badge;
        badge.setAttribute('aria-hidden', 'true');
        key.append(badge);
      }
      if (node.shortcut && node.shortcutNote) {
        key.classList.add('kept');
        key.title = node.shortcutNote;
      }
      const arrow = document.createElement('span');
      if (node.sub) {
        arrow.append(icon('chevr'));
        button.setAttribute('aria-haspopup', 'menu');
        button.setAttribute('aria-expanded', 'false');
      }
      button.append(check, text, key, arrow);
      const description = [node.disabled ? node.hint : undefined, node.shortcut ? node.shortcutNote : undefined, node.shortcut ? undefined : node.badge]
        .filter(Boolean)
        .join(' ');
      if (node.disabled) {
        button.setAttribute('aria-disabled', 'true');
        if (node.hint) button.title = node.hint;
      }
      if (description) button.setAttribute('aria-description', description);
      this.listen(button);
      this.items.push(button);
      this.nodes.push(node);
      this.el.append(button);
      if (node.later) void node.later().then((known) => known && this.know(node, button, check, known), () => {});
    }
    this.el.addEventListener('keydown', (event) => this.key(event));
    // Inside the modal dialog its button is in (File > Parts' row menus), which keeps the rest of the page inert, or the
    // popover (an instrument's settings, item L55), which is above the rest of the page
    (owner.anchor.closest('dialog[open], [popover]') ?? parent?.el.parentElement ?? document.body).append(this.el);
    open.push(this);
    this.markWay();
  }

  private know(node: MenuItem, button: HTMLButtonElement, check: HTMLElement, known: Pick<MenuItem, 'checked' | 'disabled' | 'hint'>): void {
    Object.assign(node, known);
    button.setAttribute('aria-checked', String(!!node.checked));
    check.replaceChildren(...(node.checked ? [icon('check')] : []));
    button.toggleAttribute('aria-disabled', !!node.disabled);
    if (!node.disabled) return;
    button.setAttribute('aria-disabled', 'true');
    if (node.hint) button.title = node.hint;
    if (node.hint) button.setAttribute('aria-description', node.hint);
  }

  /** Item L48: marks this menu's item on the way being shown, and gives its place (-1: none) */
  markWay(): number {
    let depth = 0;
    for (let p = this.parent; p; p = p.parent) depth += 1;
    const code = way[depth];
    const at = code ? this.nodes.findIndex((node) => node.code === code) : -1;
    this.items[at]?.classList.add('way');
    this.items[at]?.scrollIntoView({ block: 'nearest' });
    return at;
  }

  /** Item L48: the menus on the way opened one beside the other, the keyboard on the item; with no room beside (a phone)
   *  only this one: the marks lead through the others, which open in its place */
  followWay(): void {
    const at = this.markWay();
    if (at < 0) return;
    this.focusItem(at);
    if (!this.nodes[at].sub || this.nodes[at].disabled) return;
    this.openChild(at, false);
    if (this.child?.drilled) this.closeChild();
    else this.child?.followWay();
  }

  /** Click and mouse hover on an item; its place is looked up then, since a back row can come before it. */
  private listen(button: HTMLButtonElement): void {
    button.addEventListener('click', () => this.activate(this.items.indexOf(button)));
    button.addEventListener('pointerenter', (event) => {
      if (event.pointerType !== 'mouse') return;
      if (way.length && event.clientX === pressed.x && event.clientY === pressed.y) return;
      button.focus();
      clearTimeout(this.hoverTimer);
      this.hoverTimer = window.setTimeout(() => {
        const index = this.items.indexOf(button);
        if (!this.nodes[index]?.sub || this.nodes[index].disabled) this.closeChild();
        else if (this.child?.anchorIndex !== index) {
          this.openChild(index, false);
          // With no room beside, it would take this menu's place under the still mouse, and open the next one: a click does
          if (this.child?.drilled) this.closeChild();
        }
      }, 180);
    });
  }

  /** Whether this submenu fits beside its parent menu, on either side, inside the window. */
  fitsBeside(): boolean {
    const p = this.parent!.el.getBoundingClientRect();
    const w = this.el.offsetWidth;
    const vw = document.documentElement.clientWidth;
    return p.right - 2 + w <= vw - 8 || p.left - w + 2 >= 8;
  }

  /** Opens this submenu in its parent's place (no room beside it): the parent hides, and a first row, with the
   *  submenu's own title, goes back to it, as Left and Esc do. */
  drillIn(title: string): void {
    const parent = this.parent!;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'mi back';
    button.tabIndex = -1;
    button.setAttribute('role', 'menuitem');
    button.setAttribute('aria-label', `${backText}: ${plainLabel(parent.el.getAttribute('aria-label') ?? '')}`);
    const arrow = document.createElement('span');
    arrow.append(icon('chevl'));
    const text = document.createElement('span');
    text.textContent = plainLabel(title);
    button.append(arrow, text);
    const hr = document.createElement('hr');
    hr.setAttribute('role', 'separator');
    this.el.prepend(button, hr);
    this.items.unshift(button);
    this.nodes.unshift({ label: '', run: () => this.back() });
    this.listen(button);
    this.drilled = true;
    const p = parent.el.getBoundingClientRect();
    this.el.classList.add('drill');
    this.el.style.minWidth = `${p.width}px`;
    parent.el.style.visibility = 'hidden';
    const vw = document.documentElement.clientWidth;
    const vh = window.innerHeight;
    this.el.style.left = `${Math.max(8, Math.min(p.left, vw - this.el.offsetWidth - 8))}px`;
    this.el.style.top = `${Math.max(8, Math.min(p.top, vh - this.el.offsetHeight - 8))}px`;
  }

  /** Closes this submenu and puts focus on the item that opened it. */
  private back(): void {
    const parent = this.parent!;
    const at = this.anchorIndex;
    parent.closeChild();
    parent.focusItem(at);
  }

  /** Places the menu under `anchor` (a menu bar button), or beside it (an item of the parent menu), inside the window. */
  place(anchor: HTMLElement, side: 'below' | 'above' | 'right'): void {
    const a = anchor.getBoundingClientRect();
    const w = this.el.offsetWidth;
    const h = this.el.offsetHeight;
    const vw = document.documentElement.clientWidth;
    const vh = window.innerHeight;
    let x: number;
    let y: number;
    if (side === 'right') {
      const p = this.parent!.el.getBoundingClientRect();
      x = p.right - 2;
      if (x + w > vw - 8) x = p.left - w + 2;
      y = a.top - 5;
    } else {
      x = a.left;
      // (above its button when there is no room below: over it, the menu would hide what it changes)
      y = (side === 'above' && (a.top - h >= 8 || a.top > vh - a.bottom)) || (a.bottom + h > vh - 8 && a.top - h >= 8) ? a.top - h : a.bottom;
    }
    x = Math.max(8, Math.min(x, vw - w - 8));
    y = Math.max(8, Math.min(y, vh - h - 8));
    this.el.style.left = `${x}px`;
    this.el.style.top = `${y}px`;
  }

  focusItem(index: number): void {
    const n = this.items.length;
    if (!n) {
      this.el.tabIndex = -1;
      this.el.focus();
      return;
    }
    this.items[((index % n) + n) % n].focus();
  }

  private indexOfFocus(): number {
    return this.items.indexOf(document.activeElement as HTMLButtonElement);
  }

  private activate(index: number): void {
    const node = this.nodes[index];
    if (!node) return;
    if (node.disabled) {
      tell(node.hint ? `${plainLabel(node.label)}: ${node.hint}` : plainLabel(node.label));
      return;
    }
    if (node.sub) {
      this.openChild(index, true);
      return;
    }
    if (this.drilled && index === 0) {
      this.back();
      return;
    }
    closeMenus(true);
    node.run?.();
  }

  private openChild(index: number, focusFirst: boolean): void {
    if (this.child && this.child.anchorIndex === index) {
      if (focusFirst) this.child.focusItem(this.child.drilled ? 1 : 0);
      return;
    }
    this.closeChild();
    const node = this.nodes[index];
    const child = new Popup(node.sub!(), { anchor: this.items[index] }, this, node.label);
    child.anchorIndex = index;
    this.child = child;
    this.items[index].setAttribute('aria-expanded', 'true');
    if (child.fitsBeside()) child.place(this.items[index], 'right');
    else child.drillIn(node.label);
    if (focusFirst) child.focusItem(child.drilled ? 1 : 0);
  }

  closeChild(): void {
    if (!this.child) return;
    this.child.closeChild();
    if (this.child.drilled) this.el.style.visibility = '';
    this.items[this.child.anchorIndex]?.setAttribute('aria-expanded', 'false');
    const at = open.indexOf(this.child);
    if (at >= 0) open.splice(at, 1);
    this.child.el.remove();
    this.child = null;
  }

  remove(): void {
    clearTimeout(this.hoverTimer);
    this.el.remove();
    if (!this.parent) this.owner.onClose?.();
  }

  private key(event: KeyboardEvent): void {
    const i = this.indexOfFocus();
    switch (event.key) {
      case 'ArrowDown':
        this.focusItem(i + 1);
        break;
      case 'ArrowUp':
        this.focusItem(i < 0 ? -1 : i - 1);
        break;
      case 'Home':
        this.focusItem(0);
        break;
      case 'End':
        this.focusItem(-1);
        break;
      case 'Enter':
      case ' ':
        if (i >= 0) this.activate(i);
        break;
      case 'ArrowRight':
        if (i >= 0 && this.nodes[i].sub && !this.nodes[i].disabled) this.openChild(i, true);
        else this.root().owner.bar?.step(1);
        break;
      case 'ArrowLeft':
        if (this.parent) {
          const parent = this.parent;
          const at = this.anchorIndex;
          parent.closeChild();
          parent.focusItem(at);
        } else this.owner.bar?.step(-1);
        break;
      case 'Escape':
        if (this.parent) {
          const parent = this.parent;
          const at = this.anchorIndex;
          parent.closeChild();
          parent.focusItem(at);
        } else closeMenus(true);
        break;
      case 'Tab':
        closeMenus(true);
        break;
      default: {
        if (event.key.length !== 1 || event.ctrlKey || event.metaKey) return;
        const letter = event.key.toLowerCase();
        const byMnemonic = this.nodes.findIndex((n) => mnemonicOf(n.label) === letter);
        if (byMnemonic >= 0) {
          this.items[byMnemonic].focus();
          this.activate(byMnemonic);
        } else {
          const n = this.items.length;
          for (let step = 1; step <= n; step += 1) {
            const j = (i + step + n) % n;
            if (plainLabel(this.nodes[j].label).toLowerCase().startsWith(letter)) {
              this.focusItem(j);
              break;
            }
          }
        }
      }
    }
    event.preventDefault();
    event.stopPropagation();
  }

  private root(): Popup {
    let p: Popup = this;
    while (p.parent) p = p.parent;
    return p;
  }
}

/** Opens a menu for `anchor` (a button with aria-haspopup="menu"). */
export function openMenu(
  nodes: MenuNode[],
  anchor: HTMLElement,
  options: { label: string; side?: 'below' | 'above'; focus?: 'first' | 'last' | 'none'; bar?: MenuBar; onClose?: () => void; returnTo?: HTMLElement },
): void {
  closeMenus();
  anchor.setAttribute('aria-expanded', 'true');
  const popup = new Popup(nodes, {
    anchor,
    returnTo: options.returnTo,
    bar: options.bar,
    onClose: () => {
      anchor.setAttribute('aria-expanded', 'false');
      options.onClose?.();
    },
  }, null, options.label);
  popup.place(anchor, options.side ?? 'below');
  if (options.focus === 'last') popup.focusItem(-1);
  else if (options.focus !== 'none') popup.focusItem(0);
  else popup.el.focus({ preventScroll: true });
}

/** Item L48: in the menu just opened, shows the way to an item by the entries' codes: each is marked, and the submenus open. */
export function showWay(codes: string[]): void {
  way = codes;
  open[0]?.followWay();
}

/** A button that opens a menu on click, Enter, Space, Down (first item) and Up (last item). */
export function menuButton(button: HTMLElement, label: () => string, nodes: () => MenuNode[], side: 'below' | 'above' = 'below'): void {
  const show = (focus: 'first' | 'last' | 'none', returnTo?: HTMLElement) => openMenu(nodes(), button, { label: label(), side, focus, returnTo });
  button.addEventListener('click', (event) => {
    if (button.getAttribute('aria-expanded') === 'true') closeMenus();
    else if ((event as PointerEvent).pointerType === 'mouse') {
      // (a button that kept the focus where it was gives it back there)
      const focused = document.activeElement;
      show('none', focused instanceof HTMLElement && focused !== button && focused !== document.body ? focused : undefined);
    } else show('first');
  });
  button.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      show(event.key === 'ArrowDown' ? 'first' : 'last');
    }
  });
}

/** The menu bar: one tab stop, Left and Right between its menus, and the menus opened from it. */
export class MenuBar {
  readonly buttons: HTMLButtonElement[] = [];
  private current = 0;
  private openIndex = -1;
  readonly el: HTMLElement;
  private readonly menus: { label: string; items: () => MenuNode[] }[];

  constructor(el: HTMLElement, menus: { label: string; items: () => MenuNode[] }[]) {
    this.el = el;
    this.menus = menus;
    menus.forEach((menu, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'b';
      button.setAttribute('role', 'menuitem');
      button.setAttribute('aria-haspopup', 'menu');
      button.setAttribute('aria-expanded', 'false');
      button.tabIndex = index === 0 ? 0 : -1;
      const text = document.createElement('span');
      writeLabel(text, menu.label);
      button.append(text);
      button.addEventListener('click', (event) => {
        if (this.openIndex === index) closeMenus();
        else this.show(index, (event as PointerEvent).pointerType === 'mouse' ? 'none' : 'first');
      });
      button.addEventListener('pointerenter', (event) => {
        if (event.pointerType === 'mouse' && this.openIndex >= 0 && this.openIndex !== index) this.show(index, 'none');
      });
      button.addEventListener('keydown', (event) => this.key(event, index));
      this.buttons.push(button);
      el.append(button);
    });
  }

  private setCurrent(index: number): void {
    const n = this.buttons.length;
    this.current = ((index % n) + n) % n;
    this.buttons.forEach((b, i) => (b.tabIndex = i === this.current ? 0 : -1));
  }

  focus(index = this.current): void {
    this.setCurrent(index);
    this.buttons[this.current].focus();
  }

  /** Opens the menu at `index`; focus goes to its first or last item, or stays on the bar. */
  show(index: number, focus: 'first' | 'last' | 'none'): void {
    this.setCurrent(index);
    const button = this.buttons[this.current];
    const at = this.current;
    openMenu(this.menus[at].items(), button, {
      label: this.menus[at].label,
      focus,
      bar: this,
      onClose: () => {
        if (this.openIndex === at) this.openIndex = -1;
      },
    });
    this.openIndex = at;
    if (focus === 'none') button.focus();
  }

  /** Left or Right from inside an open menu: the next menu of the bar opens. */
  step(direction: 1 | -1): void {
    this.show(this.current + direction, 'first');
  }

  /** Opens the menu whose title has this underlined letter (Alt+letter). */
  openByMnemonic(letter: string): boolean {
    const index = this.menus.findIndex((m) => mnemonicOf(m.label) === letter.toLowerCase());
    if (index < 0) return false;
    this.show(index, 'first');
    return true;
  }

  private key(event: KeyboardEvent, index: number): void {
    switch (event.key) {
      case 'ArrowRight':
        if (this.openIndex >= 0) this.show(index + 1, 'first');
        else this.focus(index + 1);
        break;
      case 'ArrowLeft':
        if (this.openIndex >= 0) this.show(index - 1, 'first');
        else this.focus(index - 1);
        break;
      case 'Home':
        this.focus(0);
        break;
      case 'End':
        this.focus(this.buttons.length - 1);
        break;
      case 'ArrowDown':
      case 'Enter':
      case ' ':
        this.show(index, 'first');
        break;
      case 'ArrowUp':
        this.show(index, 'last');
        break;
      case 'Escape':
        closeMenus();
        this.buttons[index].blur();
        document.body.classList.remove('mnemonics');
        break;
      default:
        if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && this.openByMnemonic(event.key)) break;
        return;
    }
    event.preventDefault();
  }
}

// A press outside every menu closes them.
document.addEventListener(
  'pointerdown',
  (event) => {
    pressed = { x: event.clientX, y: event.clientY };
    if (!open.length) return;
    const target = event.target as Node;
    if (open.some((p) => p.el.contains(target))) return;
    if (open[0].owner.anchor.contains(target)) return;
    if (open[0].owner.bar?.el.contains(target)) return;
    closeMenus();
  },
  true,
);
window.addEventListener('resize', () => closeMenus());
