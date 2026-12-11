// The properties dialogs (item L10h5), downloaded when one first opens: Staff/Part properties (staffDialog.ts), the
// measure's (MeasurePropertiesDialog, src/notationscene/widgets), the staff and system texts' (StaffTextPropertiesDialog)
// and the time signature's (TimeSignaturePropertiesDialog, src/palette/widgets). What each starts from is the engine's
// (leve_action_dialog, levedialogs.cpp); OK and Apply are the action that opened it, done with the dialog's fields, so
// that each is one change with its undo.
import { button, makeDialog } from './dialog';
import { argsOf, asked, bare, check, group, make, newId, number, open, radios, row, select, steps, word, type PropertyDialogsHost } from './dialogFields';
import { lang, t } from './i18n';
import { PROLATIONS } from './propertyDialogsData';
import type { MeasureDialog, StaffTextDialog, TimeDialogData } from './protocol';

export type { PropertyDialogsHost } from './dialogFields';

/** The dialog the action `code` opens; one at a time */
export async function openPropertyDialog(host: PropertyDialogsHost, code: string): Promise<void> {
  if (document.querySelector('dialog.pd[open]')) return;
  if (code === 'staff-properties') await import('./staffDialog').then(({ staffDialog }) => staffDialog(host, code));
  else if (code === 'measure-properties') await measureDialog(host, code);
  else if (code === 'time-signature-properties') await timeDialog(host, code);
  else await textDialog(host, code);
}

// --- The measure's (MeasurePropertiesDialog)

async function measureDialog(host: PropertyDialogsHost, code: string): Promise<void> {
  const first = await asked<MeasureDialog>(host, code);
  if (!first) return;
  let data = first;
  const dialog = makeDialog('measure-dlg', word('measureTitle'));
  const heading = dialog.el.querySelector('h2')!;
  const { before, after, ends, el: stepsEl } = steps(word('previousMeasure'), word('nextMeasure'));
  const apply = button(word('apply'), 'btn');
  const ok = button(t('ok'), 'btn primary');
  ok.id = 'measure-ok';
  dialog.foot.append(stepsEl, dialog.cancel, apply, ok);
  let now = data;
  const fill = (): void => {
    now = { ...data, staves: data.staves.map(([visible, stemless]) => [visible, stemless]), len: [...data.len] };
    heading.textContent = word('measureOf').replace('%1', String(data.number));
    const table = make('table', 'pd-staves');
    const head = table.createTHead().insertRow();
    for (const title of [word('staff'), word('visible'), word('measureStemless')]) {
      const th = make('th', '', title);
      th.scope = 'col';
      head.append(th);
    }
    const rows = table.createTBody();
    now.staves.forEach((staff, at) => {
      const tr = rows.insertRow();
      const th = make('th', '', String(at + 1));
      th.scope = 'row';
      tr.append(th);
      for (const which of [0, 1] as const) {
        const label = make('label', 'pd-hit');
        const input = document.createElement('input');
        input.type = 'checkbox';
        input.checked = staff[which];
        // (the only staff cannot be invisible)
        input.disabled = which === 0 && now.staves.length === 1;
        input.setAttribute('aria-label', `${word('staff')} ${at + 1}: ${word(which ? 'measureStemless' : 'visible')}`);
        input.addEventListener('change', () => (staff[which] = input.checked));
        label.append(input);
        tr.insertCell().append(label);
      }
    });
    const box = make('div', 'pd-staves-box');
    box.append(table);

    const z = number(now.len[0], { min: 1, max: 10000 }, (value) => (now.len[0] = value));
    z.input.setAttribute('aria-label', bare(word('actual')));
    const denominators = [1, 2, 4, 8, 16, 32, 64, 128];
    const n = select(
      denominators.map((d) => [d, String(d)]),
      now.len[1],
      (value) => (now.len[1] = Number(value)),
    );
    n.setAttribute('aria-label', `${bare(word('actual'))} /`);
    const fraction = make('span', 'pd-fraction');
    fraction.append(z.el, make('span', '', '/'), n);
    const actual = make('div', 'pd-row');
    actual.append(make('span', 'pd-label', word('actual')), fraction);
    const count = row(word('playCount'), number(now.count, { min: 1, max: 9999 }, (value) => (now.count = value)).el);
    count.hidden = !now.repeat;
    const left = make('div', 'pd-col');
    left.append(group(word('staves'), box));
    const right = make('div', 'pd-col');
    right.append(
      group(word('duration'), row(word('nominal'), make('b', 'pd-value', now.nominal.join(' / '))), actual),
      group(
        word('other'),
        check(word('irregular'), now.irregular, (on) => (now.irregular = on)).el,
        check(word('breakMmr'), now.breakMmr, (on) => (now.breakMmr = on)).el,
        count,
        row(word('stretch'), number(now.stretch, { min: 0, max: 99.99, step: 0.1, decimals: 2 }, (value) => (now.stretch = value)).el),
        row(word('numberOffset'), number(now.offset, { min: -9999, max: 9999 }, (value) => (now.offset = value)).el),
        row(
          word('numberMode'),
          select([[0, word('numberAuto')], [1, word('numberShow')], [2, word('numberHide')]], now.numberMode, (value) => (now.numberMode = Number(value))),
        ),
      ),
    );
    const cols = make('div', 'dlg-cols pd-cols');
    cols.append(left, right);
    dialog.body.replaceChildren(cols);
    ends(!data.prev, !data.next);
  };
  const doApply = (go = ''): Promise<boolean> =>
    host.apply(
      code,
      argsOf({
        tick: now.tick,
        visible: now.staves.map(([visible]) => Number(visible)).join(''),
        stemless: now.staves.map(([, stemless]) => Number(stemless)).join(''),
        len: now.len.join('/'),
        irregular: now.irregular,
        breakMmr: now.breakMmr,
        count: now.count,
        stretch: now.stretch,
        offset: now.offset,
        numberMode: now.numberMode,
        ...(go ? { go } : {}),
      }),
    );
  let busy = false;
  /** Applied, then the measure before or after in the dialog ('': its own again) */
  const step = async (go: string): Promise<void> => {
    if (busy) return;
    busy = true;
    const done = await doApply(go);
    const next = done ? await asked<MeasureDialog>(host, code) : null;
    busy = false;
    if (!next) return;
    data = next;
    fill();
  };
  apply.addEventListener('click', () => void step(''));
  before.addEventListener('click', () => void step('prev'));
  after.addEventListener('click', () => void step('next'));
  ok.addEventListener('click', () => {
    if (busy) return;
    dialog.el.close();
    void doApply();
  });
  fill();
  open(dialog, ok, dialog.body.querySelector<HTMLElement>('input:not(:disabled)'));
}

// --- The staff and system texts' (StaffTextPropertiesDialog)

/** Constants::DIVISION / 2: an eighth */
const EIGHTH = 240;

async function textDialog(host: PropertyDialogsHost, code: string): Promise<void> {
  const data = await asked<StaffTextDialog>(host, code);
  if (!data) return;
  const dialog = makeDialog('stafftext-dlg', word(data.system ? 'systemTextTitle' : 'staffTextTitle'));
  const now = { ...data };
  const on = check(word('swingSettings'), now.swing, (swing) => {
    now.swing = swing;
    show();
  });
  const ways = radios(
    word('swing'),
    [[0, word('swingOff')], [EIGHTH, word('eighth')], [EIGHTH / 2, word('sixteenth')]],
    now.unit,
    (value) => {
      now.unit = Number(value);
      show();
    },
  );
  ways.el.classList.add('pd-inline');
  const ratio = number(now.ratio, { min: 25, max: 99, unit: '%' }, (value) => (now.ratio = value));
  const show = (): void => {
    ways.enable(now.swing);
    ratio.input.disabled = !now.swing || now.unit === 0;
  };
  show();
  const body = make('div', 'pd-sub');
  body.append(ways.el, row(word('swingRatio'), ratio.el));
  dialog.body.append(on.el, body);
  const ok = button(t('ok'), 'btn primary');
  ok.id = 'stafftext-ok';
  ok.addEventListener('click', () => {
    dialog.el.close();
    void host.apply(code, argsOf({ swing: now.swing, unit: now.unit, ratio: now.ratio }));
  });
  dialog.foot.append(dialog.cancel, ok);
  open(dialog, ok, on.input);
}

// --- The time signature's (TimeSignaturePropertiesDialog)

/** The NoteGroups of this dialog in the engine */
const TIME_GROUPS = 2;
/** What the texts' validator does not take */
const NOT_SIGN = /[^0-9+COXx()[\]*¢×Ø½¼]/g;

async function timeDialog(host: PropertyDialogsHost, code: string): Promise<void> {
  const [data, { beamGroups }] = await Promise.all([asked<TimeDialogData>(host, code), import('./masterPalette')]);
  if (!data) return;
  const groups = await beamGroups(host.master(), TIME_GROUPS);
  const dialog = makeDialog('timesig-dlg', word('timeTitle'));
  const now = { ...data };
  let kind = data.type === 0 ? (data.other ? 'other' : 'text') : String(data.type);
  const field = (key: 'z' | 'n'): HTMLInputElement => {
    const input = make('input', 'pd-text');
    input.type = 'text';
    input.autocomplete = 'off';
    input.value = now[key];
    input.dataset.sign = key;
    input.setAttribute('aria-label', key === 'z' ? bare(word('timeText')) : `${bare(word('timeText'))} /`);
    input.addEventListener('input', () => {
      const clean = input.value.replace(NOT_SIGN, '');
      if (clean !== input.value) input.value = clean;
      now[key] = clean;
    });
    return input;
  };
  const texts = make('span', 'pd-fraction');
  texts.append(field('z'), make('span', '', '/'), field('n'));
  const symbols = select(
    PROLATIONS.map((title, at) => [`mensuralProlation${at + 1}`, title[lang]]),
    data.other || 'mensuralProlation1',
    (value) => (now.other = value),
  );
  now.other = symbols.value;
  symbols.setAttribute('aria-label', bare(word('timeOther')));
  const radioName = newId();
  const choice = (value: string, title: string, control?: HTMLElement): HTMLElement => {
    const label = make('label', 'dlg-check');
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = radioName;
    input.value = value;
    input.checked = kind === value;
    input.addEventListener('change', () => (kind = value));
    label.append(input, make('span', '', title));
    const el = make('div', 'pd-choice');
    el.append(label);
    if (control) el.append(control);
    return el;
  };
  const appearance = group(
    word('appearance'),
    choice('text', word('timeText'), texts),
    choice('1', 'C'),
    choice('2', '¢'),
    choice('other', word('timeOther'), symbols),
  );
  dialog.body.append(appearance, groups.el);
  const ok = button(t('ok'), 'btn primary');
  ok.id = 'timesig-ok';
  ok.addEventListener('click', async () => {
    const nodes = await groups.nodes();
    dialog.el.close();
    const type = kind === 'text' || kind === 'other' ? 0 : Number(kind);
    void host.apply(code, argsOf({ type, z: now.z, n: now.n, ...(kind === 'other' ? { other: now.other } : {}), groups: nodes }));
  });
  dialog.foot.append(dialog.cancel, ok);
  open(dialog, ok, appearance.querySelector<HTMLElement>('input:checked'));
  groups.layout();
}
