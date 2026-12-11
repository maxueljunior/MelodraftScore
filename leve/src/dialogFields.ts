// The controls of the properties dialogs (item L10h5: propertyDialogs.ts and staffDialog.ts), in style.css's .dlg style and
// propertyDialogs.css's, and how their fields go to the engine: "key=value" lines (levedialogs.cpp).
import './propertyDialogs.css';
import { button, makeDialog } from './dialog';
import type { EngineClient } from './engineClient';
import { lang } from './i18n';
import type { MasterHost } from './masterPalette';
import { PROPERTY_DIALOGS } from './propertyDialogsData';
import type { PageFont } from './protocol';

export interface PropertyDialogsHost {
  engine: EngineClient;
  fontsReady(fonts: PageFont[]): Promise<unknown>;
  /** The dialog's action done with its fields; false when the score has gone */
  apply(code: string, args: string): Promise<boolean>;
  /** The Instruments dialog choosing one: its template's id, or null */
  chooseInstrument(): Promise<string | null>;
  /** The Master palette's host, for the beam groups */
  master(): MasterHost;
}

export type Word = keyof typeof PROPERTY_DIALOGS;
export const word = (key: Word): string => PROPERTY_DIALOGS[key][lang].trim();
/** A text without its colon, for a name a screen reader says */
export const bare = (text: string): string => text.replace(/\s*[:：]\s*$/, '');

let counter = 0;
export const newId = (): string => `pd-${++counter}`;

export type Fields = Record<string, string | number | boolean>;
const escaped = (value: string | number | boolean): string =>
  typeof value === 'boolean' ? (value ? '1' : '0') : String(value).replace(/\\/g, '\\\\').replace(/\n/g, '\\n');
export const argsOf = (fields: Fields): string =>
  Object.entries(fields)
    .map(([key, value]) => `${key}=${escaped(value)}`)
    .join('\n');

/** What the engine says a dialog starts from (leve_action_dialog) */
export const asked = <T>(host: Pick<PropertyDialogsHost, 'engine'>, request: string): Promise<T | null> =>
  host.engine.request('propertyDialog', { request }).then(
    (result) => result as T | null,
    () => null,
  );

export function make<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = ''): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text) el.textContent = text;
  return el;
}

/** A control after its name, in one line; `wide`: under it */
export function row(title: string, control: HTMLElement, wide = false): HTMLElement {
  const el = make('label', wide ? 'pd-row pd-wide' : 'pd-row');
  el.append(make('span', 'pd-label', title), control);
  return el;
}

export function check(title: string, value: boolean, set: (on: boolean) => void): { el: HTMLElement; input: HTMLInputElement } {
  const el = make('label', 'dlg-check');
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.checked = value;
  input.addEventListener('change', () => set(input.checked));
  el.append(input, make('span', '', title));
  return { el, input };
}

interface NumberSpec {
  min: number;
  max: number;
  step?: number;
  decimals?: number;
  unit?: string;
}
export interface NumberField {
  el: HTMLElement;
  input: HTMLInputElement;
  show(value: number): void;
}

/** A spin box: what is typed is kept in its range */
export function number(value: number, { min, max, step = 1, decimals = 0, unit = '' }: NumberSpec, set: (value: number) => void): NumberField {
  const el = make('span', 'dlg-num');
  const input = document.createElement('input');
  input.type = 'number';
  input.min = String(min);
  input.max = String(max);
  input.step = 'any';
  let now = value;
  const kept = (next: number): number => Math.min(max, Math.max(min, Number(next.toFixed(decimals))));
  const show = (next: number): void => {
    now = next;
    input.value = String(Number(next.toFixed(decimals)));
  };
  // (at once, so that Enter's OK and a preview have it; written in its range when the field is left)
  input.addEventListener('input', () => {
    const next = Number(input.value);
    if (input.value.trim() === '' || !Number.isFinite(next)) return;
    now = kept(next);
    set(now);
  });
  input.addEventListener('change', () => show(now));
  input.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    event.preventDefault();
    show(kept(now + (event.key === 'ArrowUp' ? step : -step)));
    set(now);
  });
  show(value);
  el.append(input);
  if (unit) el.append(make('span', 'dlg-unit', unit));
  return { el, input, show };
}

export function select(choices: [string | number, string][], value: string | number, set: (value: string) => void): HTMLSelectElement {
  const el = document.createElement('select');
  for (const [choice, text] of choices) el.add(new Option(text, String(choice)));
  el.value = String(value);
  el.addEventListener('change', () => set(el.value));
  return el;
}

export interface Radios {
  el: HTMLElement;
  show(value: string | number): void;
  enable(on: boolean): void;
}
/** Radio buttons under their name */
export function radios(title: string, choices: [string | number, string][], value: string | number, set: (value: string) => void): Radios {
  const el = make('fieldset', 'pd-radios');
  const name = newId();
  if (title) el.append(make('legend', 'pd-label', title));
  const inputs = choices.map(([choice, text]) => {
    const label = make('label', 'dlg-check');
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = name;
    input.value = String(choice);
    input.checked = String(choice) === String(value);
    input.addEventListener('change', () => set(input.value));
    label.append(input, make('span', '', text));
    el.append(label);
    return input;
  });
  return {
    el,
    show: (next) => inputs.forEach((input) => (input.checked = input.value === String(next))),
    enable: (on) => inputs.forEach((input) => (input.disabled = !on)),
  };
}

export function group(title: string, ...content: HTMLElement[]): HTMLElement {
  const el = make('section', 'dlg-sec');
  const heading = make('h3', '', title);
  heading.id = newId();
  el.setAttribute('role', 'group');
  el.setAttribute('aria-labelledby', heading.id);
  el.append(heading, ...content);
  return el;
}

/** The buttons that apply and go to the thing before or after */
export function steps(before: string, after: string): { el: HTMLElement; ends: (first: boolean, last: boolean) => void; before: HTMLButtonElement; after: HTMLButtonElement } {
  const el = make('span', 'dlg-left pd-steps');
  const arrow = (title: string, icon: string): HTMLButtonElement => {
    const b = button('', 'btn pd-step');
    b.innerHTML = `<svg class="i" aria-hidden="true"><use href="#i-${icon}"/></svg>`;
    b.setAttribute('aria-label', title);
    b.title = title;
    return b;
  };
  const both = { el, before: arrow(before, 'chevl'), after: arrow(after, 'chevr') };
  el.append(both.before, both.after);
  /** At the first or the last one: its button off, the focus (and so the keys) kept in the dialog */
  const ends = (first: boolean, last: boolean): void => {
    const focused = document.activeElement;
    both.before.disabled = first;
    both.after.disabled = last;
    if (focused === both.before && first) both.after.focus();
    if (focused === both.after && last) both.before.focus();
  };
  return { ...both, ends };
}

/** Two tabs and their content (EditStaffType's tabWidget) */
export function tabs(label: string, pages: [string, HTMLElement][]): HTMLElement {
  const el = make('div', 'pd-tabs');
  const list = make('div', 'pd-tablist');
  list.setAttribute('role', 'tablist');
  list.setAttribute('aria-label', label);
  const buttons = pages.map(([title, page]) => {
    const tab = button(title, 'pd-tabname');
    tab.id = newId();
    tab.setAttribute('role', 'tab');
    page.id = newId();
    page.setAttribute('role', 'tabpanel');
    page.setAttribute('aria-labelledby', tab.id);
    tab.setAttribute('aria-controls', page.id);
    return tab;
  });
  const show = (at: number, focus = false): void => {
    for (const [index, tab] of buttons.entries()) {
      tab.setAttribute('aria-selected', String(index === at));
      tab.tabIndex = index === at ? 0 : -1;
      pages[index][1].hidden = index !== at;
    }
    if (focus) buttons[at].focus();
  };
  for (const [at, tab] of buttons.entries()) {
    tab.addEventListener('click', () => show(at));
    tab.addEventListener('keydown', (event) => {
      const by = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
      if (!by) return;
      event.preventDefault();
      show((at + by + pages.length) % pages.length, true);
    });
  }
  list.append(...buttons);
  el.append(list, ...pages.map(([, page]) => page));
  show(0);
  return el;
}

/** The dialog shown, modal; removed when it closes, the focus back where it was. Enter in a field is OK. */
export function open(dialog: ReturnType<typeof makeDialog>, ok: HTMLButtonElement, focus?: HTMLElement | null): void {
  const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  dialog.el.classList.add('pd');
  dialog.el.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.isComposing || !(event.target instanceof HTMLInputElement) || event.target.type === 'color') return;
    event.preventDefault();
    ok.click();
  });
  dialog.el.addEventListener('close', () => {
    dialog.el.remove();
    if (opener?.isConnected) opener.focus({ preventScroll: true });
  });
  document.body.append(dialog.el);
  dialog.el.showModal();
  focus?.focus();
}
