// Edit > Preferences > Appearance (item L10r2): the desktop's AppearancePreferencesPage.qml in the app's own palette.
// Its sections are the themes (with "Follow system theme", "Enable high-contrast" and the accent colors), the page (the
// score's inversion and the paper), the background and the app's text (typeface and body text size). Each choice is on
// the page at once (appearance.ts); OK keeps them and Cancel puts the kept ones back (preferencesDialog.ts).
// The "UI colors" of the high-contrast themes (accent, text and icons, disabled text, border) are chosen for each of the
// two themes (L10r5).
import './appearancePage.css';
import {
  ACCENTS,
  APPEARANCE_DEFAULTS,
  SIZE_RANGE,
  UI_DEFAULTS,
  UI_KEYS,
  applyAppearance,
  loadAppearance,
  uiField,
  themeCode,
  type Appearance,
  type UiKey,
  type ThemeCode,
} from './appearance';
import { button } from './dialog';
import { checkbox, combo, id, lead, n, numberField, offNote, section, tr, type Draft } from './preferencesDialog';

/** The colors of each theme's sample (the tokens of appearance.css, as a small window) */
const SAMPLES: Record<ThemeCode, { paper: string; card: string; ink: string; accent: string }> = {
  light: { paper: '#eeeae0', card: '#f7f5ee', ink: '#0d1120', accent: '#1f3e9e' },
  dark: { paper: '#10142a', card: '#1a2040', ink: '#ece8dc', accent: '#1f3e9e' },
  'hc-white': { paper: '#ffffff', card: '#ffffff', ink: '#000000', accent: '#0000b0' },
  'hc-black': { paper: '#000000', card: '#000000', ink: '#ffffff', accent: '#ffdd44' },
};
const THEME_NAMES: Record<ThemeCode, 'apLight' | 'apDark' | 'apWhite' | 'apBlack'> = { light: 'apLight', dark: 'apDark', 'hc-white': 'apWhite', 'hc-black': 'apBlack' };

/** Typefaces that may be on the computer, in the order shown; only the ones found are listed */
const TYPEFACES = [
  'Segoe UI', 'Arial', 'Helvetica', 'Helvetica Neue', 'Verdana', 'Tahoma', 'Trebuchet MS', 'Calibri', 'Candara', 'Georgia', 'Times New Roman',
  'Cambria', 'Palatino', 'Garamond', 'Courier New', 'Consolas', 'Menlo', 'Monaco', 'SF Pro Text', 'Avenir', 'Gill Sans', 'Optima', 'Futura',
  'Lucida Grande', 'Noto Sans', 'Noto Serif', 'Roboto', 'Open Sans', 'Ubuntu', 'DejaVu Sans', 'Liberation Sans', 'Comic Sans MS',
];

/** Whether a typeface is installed: a text in it, with a fallback, is wider or narrower than in the fallback alone */
function installed(name: string, canvas: CanvasRenderingContext2D): boolean {
  const sample = 'mmmmmmmmmmlliWWOO0123';
  return ['monospace', 'serif', 'sans-serif'].some((fallback) => {
    canvas.font = `32px ${fallback}`;
    const plain = canvas.measureText(sample).width;
    canvas.font = `32px "${name}", ${fallback}`;
    return canvas.measureText(sample).width !== plain;
  });
}

/** A picture file as a small address kept with the choices: at most 1280 pixels on a side, as a JPEG */
async function pictureAddress(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext('2d');
  if (!context) throw new Error('no canvas');
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL('image/jpeg', 0.82);
}

/** The desk's color when the user has not chosen one: the theme's paper, as "#rrggbb" */
function themePaper(): string {
  const value = getComputedStyle(document.documentElement).getPropertyValue('--paper').trim();
  return /^#[0-9a-f]{6}$/i.test(value) ? value : '#eeeae0';
}

/** A group of radios drawn as tiles (the themes' samples, the accent colors) */
function tileGroup(label: string): HTMLElement {
  const group = document.createElement('div');
  group.className = 'ap-tiles';
  group.setAttribute('role', 'radiogroup');
  group.setAttribute('aria-label', label);
  return group;
}

export function buildAppearance(panel: HTMLElement, draft: Draft): void {
  if (panel.dataset.page !== 'appearance' || panel.childElementCount) return;
  const a: Appearance = (draft.appearance ??= { ...loadAppearance() });
  const syncs: (() => void)[] = [];
  const refresh = () => syncs.forEach((sync) => sync());
  const change = (patch: Partial<Appearance>) => {
    Object.assign(a, patch);
    applyAppearance(a);
    refresh();
  };
  lead(panel, n('prefsAppearanceLead', tr('apFollowSystem')));

  // --- Theme: "Follow system theme", the theme samples, "Enable high-contrast", the accent colors
  const themes = section(tr('apTheme'));
  const themesTitle = themes.querySelector('h3') as HTMLElement;
  const follow = checkbox(tr('apFollowSystem'), a.follow, (on) => change({ follow: on }));
  const tiles = tileGroup(tr('apTheme'));
  const sampleInputs = new Map<ThemeCode, HTMLInputElement>();
  const sampleLabels = new Map<ThemeCode, HTMLLabelElement>();
  const group = id('theme');
  for (const code of Object.keys(SAMPLES) as ThemeCode[]) {
    const label = document.createElement('label');
    label.className = 'ap-tile ap-theme';
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = group;
    input.addEventListener('change', () => {
      if (!input.checked) return;
      if (code === 'light' || code === 'dark') change({ theme: code });
      else change({ contrastTheme: code === 'hc-black' ? 'black' : 'white' });
    });
    const colors = SAMPLES[code];
    const sample = document.createElement('span');
    sample.className = 'ap-sample';
    sample.setAttribute('aria-hidden', 'true');
    sample.style.cssText = `--s-paper:${colors.paper};--s-card:${colors.card};--s-ink:${colors.ink};--s-accent:${colors.accent}`;
    sample.innerHTML = '<i class="ap-bar"></i><i class="ap-card"></i><i class="ap-line"></i><i class="ap-line ap-short"></i>';
    const name = document.createElement('span');
    name.className = 'ap-name';
    name.textContent = tr(THEME_NAMES[code]);
    label.append(input, sample, name);
    tiles.append(label);
    sampleInputs.set(code, input);
    sampleLabels.set(code, label);
  }
  const fixed = offNote(n('prefsThemeFixed'));
  const contrast = checkbox(tr('apEnableHighContrast'), a.contrast, (on) => change({ contrast: on }));
  const accentTitle = document.createElement('p');
  accentTitle.className = 'ap-subtitle';
  accentTitle.textContent = tr('apAccentColor');
  const accents = tileGroup(tr('apAccentColor'));
  const accentName = id('accent');
  const accentInputs = ACCENTS.map((color, index) => {
    const label = document.createElement('label');
    label.className = 'ap-tile ap-accent';
    label.title = color;
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = accentName;
    input.setAttribute('aria-label', `${tr('apAccentColor')} ${index + 1}`);
    input.addEventListener('change', () => input.checked && change({ accent: index }));
    const dot = document.createElement('span');
    dot.className = 'ap-dot';
    dot.style.background = color;
    label.append(input, dot);
    accents.append(label);
    return input;
  });
  themes.append(follow, tiles, fixed, contrast, accentTitle, accents);
  syncs.push(() => {
    (follow.querySelector('input') as HTMLInputElement).checked = a.follow;
    (contrast.querySelector('input') as HTMLInputElement).checked = a.contrast;
    themesTitle.textContent = a.contrast ? tr('apHighContrastTheme') : tr('apTheme');
    const current = themeCode(a);
    for (const [code, input] of sampleInputs) {
      const high = code.startsWith('hc-');
      sampleLabels.get(code)!.hidden = high !== a.contrast;
      input.checked = code === current;
      input.disabled = a.follow;
    }
    fixed.hidden = !a.follow;
    accentTitle.hidden = accents.hidden = a.contrast;
    accentInputs.forEach((input, index) => (input.checked = index === a.accent));
  });

  // --- UI colors (high-contrast only): four colors, kept for each of the two themes
  const uiColors = section(tr('apUiColors'));
  const UI_NAMES: Record<UiKey, 'apAccentColor' | 'apTextIcons' | 'apDisabledText' | 'apBorderColor'> = {
    accent: 'apAccentColor',
    text: 'apTextIcons',
    disabled: 'apDisabledText',
    border: 'apBorderColor',
  };
  const uiGrid = document.createElement('div');
  uiGrid.className = 'ap-ui-colors';
  const uiChoosers = UI_KEYS.map((key) => {
    const label = document.createElement('label');
    label.className = 'ap-ui-row';
    const name = document.createElement('span');
    name.textContent = tr(UI_NAMES[key]);
    const chooser = document.createElement('input');
    chooser.type = 'color';
    chooser.className = 'ap-color';
    chooser.addEventListener('input', () => change({ [uiField(a.contrastTheme, key)]: chooser.value }));
    label.append(name, chooser);
    uiGrid.append(label);
    return { key, chooser };
  });
  uiColors.append(uiGrid);
  syncs.push(() => {
    uiColors.hidden = !a.contrast;
    for (const { key, chooser } of uiChoosers) chooser.value = a[uiField(a.contrastTheme, key)] || UI_DEFAULTS[a.contrastTheme][key];
  });

  // --- Page: the inversion and the paper; Background: the same kind of choice for what is behind the pages
  const page = section(tr('apPage'));
  const invert = checkbox(tr('apInvert'), a.invert, (on) => change({ invert: on }));
  const invertDark = checkbox(tr('apInvertDark'), a.invertDarkOnly, (on) => change({ invertDarkOnly: on }));
  syncs.push(() => {
    (invert.querySelector('input') as HTMLInputElement).checked = a.invert;
    const only = invertDark.querySelector('input') as HTMLInputElement;
    only.checked = a.invertDarkOnly;
    only.disabled = !a.invert;
    invertDark.classList.toggle('prefs-disabled', !a.invert);
  });
  const status = document.createElement('p');
  status.className = 'dlg-text prefs-restart';
  status.setAttribute('role', 'status');

  /** ColorAndWallpaperSection: "Color" with its chooser, or "Image" with its thumbnail and Choose… */
  const paper = (kind: 'sheet' | 'desk', parent: HTMLElement): void => {
    const color = `${kind}Color` as const;
    const picture = `${kind}Picture` as const;
    const image = `${kind}Image` as const;
    const box = document.createElement('div');
    box.className = 'ap-paper';
    const name = id('paper');
    const choice = (text: string) => {
      const label = document.createElement('label');
      label.className = 'dlg-check';
      const input = document.createElement('input');
      input.type = 'radio';
      input.name = name;
      const span = document.createElement('span');
      span.textContent = text;
      label.append(input, span);
      return { label, input };
    };
    const useColor = choice(tr('apColor'));
    const usePicture = choice(tr('apImage'));
    const chooser = document.createElement('input');
    chooser.type = 'color';
    chooser.className = 'ap-color';
    chooser.setAttribute('aria-label', `${parent.querySelector('h3')?.textContent ?? ''}: ${tr('apColor')}`);
    chooser.addEventListener('input', () => change({ [color]: chooser.value, [picture]: false }));
    const file = document.createElement('input');
    file.type = 'file';
    file.accept = 'image/*';
    file.hidden = true;
    file.setAttribute('aria-label', tr('apImage'));
    const thumb = document.createElement('span');
    thumb.className = 'ap-thumb';
    const choose = button(n('prefsChoose'), 'btn');
    choose.addEventListener('click', () => file.click());
    file.addEventListener('change', () => {
      const chosen = file.files?.[0];
      file.value = '';
      if (!chosen) return;
      status.textContent = '';
      void pictureAddress(chosen).then(
        (address) => change({ [image]: address, [picture]: true }),
        () => {
          status.textContent = n('prefsPictureBad');
        },
      );
    });
    usePicture.input.addEventListener('change', () => {
      if (!usePicture.input.checked) return;
      if (a[image]) change({ [picture]: true });
      else {
        // (no picture yet: back to the color until one is chosen)
        useColor.input.checked = true;
        choose.click();
      }
    });
    useColor.input.addEventListener('change', () => useColor.input.checked && change({ [picture]: false }));
    const colorRow = document.createElement('div');
    colorRow.className = 'ap-row';
    colorRow.append(useColor.label, chooser);
    const pictureRow = document.createElement('div');
    pictureRow.className = 'ap-row';
    pictureRow.append(usePicture.label, thumb, choose, file);
    box.append(colorRow, pictureRow);
    parent.append(box);
    syncs.push(() => {
      const shown = a[picture] && !!a[image];
      useColor.input.checked = !shown;
      usePicture.input.checked = shown;
      chooser.value = a[color] || (kind === 'sheet' ? '#ffffff' : themePaper());
      chooser.disabled = shown;
      thumb.style.backgroundImage = a[image] ? `url("${a[image].replace(/["\\\n]/g, '')}")` : '';
      thumb.dataset.empty = a[image] ? 'false' : 'true';
      thumb.textContent = a[image] ? '' : n('prefsNoPicture');
      thumb.setAttribute('role', 'img');
      thumb.setAttribute('aria-label', a[image] ? tr('apImage') : n('prefsNoPicture'));
    });
  };
  page.append(invert, invertDark);
  paper('sheet', page);
  const background = section(tr('apBackground'));
  paper('desk', background);

  // --- App text: the typeface and the body text size
  const text = section(tr('apAppText'));
  const canvas = document.createElement('canvas').getContext('2d');
  const found = TYPEFACES.filter((family) => (canvas ? installed(family, canvas) : false));
  if (a.font && !found.includes(a.font)) found.unshift(a.font);
  const typeface = combo(
    tr('apTypeface'),
    [{ value: '', text: n('prefsFontDefault') }, ...found.map((family) => ({ value: family, text: family }))],
    a.font,
    (family) => change({ font: family }),
  );
  const size = numberField(tr('apBodySize'), a.size, { min: SIZE_RANGE.min, max: SIZE_RANGE.max, unit: tr('apPoints') }, (value) => change({ size: value }));
  const fontsNote = offNote(n('prefsFontsNote'));
  text.append(typeface, size.el, fontsNote);
  syncs.push(() => {
    (typeface.querySelector('select') as HTMLSelectElement).value = a.font;
    size.input.value = String(a.size);
  });

  // --- "Reset appearance to default"
  const reset = button(tr('apReset'), 'btn');
  reset.addEventListener('click', () => {
    status.textContent = '';
    change({ ...APPEARANCE_DEFAULTS });
    reset.focus();
  });
  panel.append(themes, uiColors, page, background, text, status, reset);
  refresh();
}
