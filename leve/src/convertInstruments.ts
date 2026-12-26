// File > Convert file…, an audio of "Other instruments" (item L41b of docs/LEVE.md): the person may say which instruments
// play, and the converter then gives its notes to those alone (choose.py on the service). Only offered when the service says
// it takes a choice (GET /limits), closed until it is opened, and nothing is asked of who just wants to convert.
import './convertInstruments.css';
import { INSTRUMENT_NAMES, cn, ct } from './convertTexts';
import { button } from './dialog';
import { lang, langTag } from './i18n';

/** The instruments by family, as they are shown; those of tools/leve/conversao/servico/instruments.mjs (a test compares). */
export const FAMILIES = {
  insKeys: ['voice', 'piano', 'harpsichord', 'organ', 'accordion', 'synth'],
  insStrings: ['violin', 'viola', 'cello', 'double-bass', 'strings', 'harp', 'acoustic-guitar', 'electric-guitar', 'electric-bass'],
  insWoodwinds: ['flute', 'piccolo', 'recorder', 'oboe', 'english-horn', 'clarinet', 'bassoon', 'soprano-sax', 'alto-sax', 'tenor-sax', 'baritone-sax'],
  insBrass: ['trumpet', 'horn', 'trombone', 'tuba', 'brass'],
  insPercussion: ['drums', 'timpani', 'vibraphone', 'marimba', 'xylophone', 'glockenspiel'],
} as const;
export type Instrument = (typeof FAMILIES)[keyof typeof FAMILIES][number];

const CHEVRON = '<svg class="i cv-ins-arrow" width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="m5.5 7.8 4.5 4.6 4.5-4.6"/></svg>';

/** The picker for `now.instruments`, kept there as it is changed. */
export function instrumentsPicker(now: { instruments?: Instrument[] }, takes: { names: string[]; max: number }): HTMLElement {
  const el = document.createElement('div');
  el.className = 'cv-ins';
  const toggle = button('', 'cv-ins-toggle');
  toggle.innerHTML = `<span><span class="cv-ins-ask"></span><span class="cv-ins-now"></span></span>${CHEVRON}`;
  toggle.querySelector('.cv-ins-ask')!.textContent = ct('insAsk');
  const summary = toggle.querySelector('.cv-ins-now')!;
  const panel = document.createElement('div');
  panel.className = 'cv-ins-panel';
  panel.id = 'cv-ins-panel';
  toggle.setAttribute('aria-controls', panel.id);
  const open = (is: boolean): void => {
    panel.hidden = !is;
    toggle.setAttribute('aria-expanded', String(is));
  };
  toggle.addEventListener('click', () => open(!!panel.hidden));

  const how = document.createElement('p');
  how.className = 'cv-ins-how';
  how.textContent = ct('insHow');
  panel.append(how);
  const boxes: { id: Instrument; input: HTMLInputElement }[] = [];
  for (const [family, all] of Object.entries(FAMILIES) as [keyof typeof FAMILIES, readonly Instrument[]][]) {
    const known = all.filter((id) => takes.names.includes(id));
    if (!known.length) continue;
    const group = document.createElement('div');
    group.className = 'cv-ins-group';
    group.setAttribute('role', 'group');
    const title = document.createElement('p');
    title.className = 'cv-ins-family';
    title.id = `cv-${family}`;
    title.textContent = ct(family);
    group.setAttribute('aria-labelledby', title.id);
    const list = document.createElement('div');
    list.className = 'cv-ins-list';
    for (const id of known) {
      const label = document.createElement('label');
      label.className = 'cv-ins-one';
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.value = id;
      input.checked = !!now.instruments?.includes(id);
      input.addEventListener('change', changed);
      label.append(input, INSTRUMENT_NAMES[lang][id]);
      list.append(label);
      boxes.push({ id, input });
    }
    group.append(title, list);
    panel.append(group);
  }
  const foot = document.createElement('div');
  foot.className = 'cv-ins-foot';
  const said = document.createElement('p');
  said.setAttribute('role', 'status');
  const clear = button(ct('insClear'), 'btn');
  clear.addEventListener('click', () => {
    for (const { input } of boxes) input.checked = false;
    changed();
    boxes[0].input.focus();
  });
  foot.append(said, clear);
  panel.append(foot);

  function changed(): void {
    const marked = boxes.filter((b) => b.input.checked);
    now.instruments = marked.map((b) => b.id);
    // (the drums take none of the places there are)
    const full = marked.filter((b) => b.id !== 'drums').length >= takes.max;
    for (const { id, input } of boxes) input.disabled = full && !input.checked && id !== 'drums';
    summary.textContent = marked.length ? new Intl.ListFormat(langTag, { type: 'conjunction', style: 'narrow' }).format(marked.map((b) => INSTRUMENT_NAMES[lang][b.id])) : ct('insNone');
    said.textContent = full ? cn('insFull', takes.max) : '';
    clear.disabled = !marked.length;
  }
  changed();
  open(false);
  el.append(toggle, panel);
  return el;
}
