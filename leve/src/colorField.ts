// Item L10j4: the one control for a color that can be transparent: the browser's chooser for the color (it has no
// transparency) and a box for the opacity, from 0 to 100 percent. It is where the original lets the color be chosen with
// its alpha: the Properties panel's colors (ColorSection, allowAlpha), Format > Style's (ColorLabel) and the staff's line
// color (EditStaff, also ColorLabel). A color is "#rrggbb", or "#rrggbbaa" when it is not opaque, as the engine says it.
import './colorField.css';
import { t } from './i18n';

export interface ColorField {
  el: HTMLElement;
  /** The color chooser, for a name to find it by */
  input: HTMLInputElement;
  /** The color as it is now (written in the controls without telling `set`) */
  show(color: string, enabled?: boolean): void;
}

const hex = (value: number): string => value.toString(16).padStart(2, '0');

/** The alpha (0 to 255) of a color text, 255 when it has none */
export const alphaOf = (color: string): number => (color.length === 9 ? Number.parseInt(color.slice(7), 16) : 255);

/** `color` with the alpha 0 to 255 (no suffix when opaque) */
export const withAlpha = (color: string, alpha: number): string => color.slice(0, 7) + (alpha >= 255 ? '' : hex(Math.max(0, alpha)));

/** @param name what a screen reader says for the color
 *  @param live the change is told at each step of the chooser, and of the box as it is typed; otherwise, when it is closed
 *  and when the box is left or Enter is pressed (the Properties panel makes an edit of each) */
export function colorField(name: string, live: boolean, set: (color: string) => void): ColorField {
  const el = document.createElement('span');
  el.className = 'cf';
  const input = document.createElement('input');
  input.type = 'color';
  input.className = 'cf-color';
  input.setAttribute('aria-label', name);
  const box = document.createElement('span');
  box.className = 'cf-opacity';
  const percent = document.createElement('input');
  percent.type = 'number';
  percent.className = 'cf-percent';
  percent.min = '0';
  percent.max = '100';
  percent.step = '1';
  percent.inputMode = 'numeric';
  percent.setAttribute('aria-label', `${name}: ${t('opacity')} (%)`);
  percent.title = t('opacity');
  const unit = document.createElement('span');
  unit.className = 'cf-unit';
  unit.textContent = '%';
  unit.setAttribute('aria-hidden', 'true');
  box.append(percent, unit);
  el.append(input, box);

  // (the alpha the color has now; a color picked while it is clear is made opaque, so that the pick shows: a text's
  // frame starts with no fill)
  let alpha = 255;
  const shown = (): number => Math.round((alpha * 100) / 255);
  const color = (): string => withAlpha(input.value, alpha);
  input.addEventListener(live ? 'input' : 'change', () => {
    if (alpha === 0) alpha = 255;
    percent.value = String(shown());
    set(color());
  });
  // (false when the box says what the alpha already is, to the percent: the alpha a percent has been rounded from stays)
  const typed = (): boolean => {
    const next = Number(percent.value);
    if (percent.value.trim() === '' || !Number.isFinite(next)) return false;
    const now = Math.round((Math.min(100, Math.max(0, next)) * 255) / 100);
    if (Math.round((now * 100) / 255) === shown()) return false;
    alpha = now;
    return true;
  };
  percent.addEventListener(live ? 'input' : 'change', () => typed() && set(color()));
  percent.addEventListener('change', () => (percent.value = String(shown())));
  return {
    el,
    input,
    show(next, enabled = true) {
      alpha = alphaOf(next);
      input.value = next.slice(0, 7);
      if (document.activeElement !== percent) percent.value = String(shown());
      input.disabled = !enabled;
      percent.disabled = !enabled;
    },
  };
}
