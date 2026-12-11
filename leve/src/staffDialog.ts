// Staff/Part properties (item L10h5: EditStaff, src/notationscene/widgets/editstaff.cpp and .ui), with the dialog of its
// "Advanced style properties…" (EditStaffType, editstafftype.cpp and .ui), downloaded when it first opens.
import { button, makeDialog } from './dialog';
import {
  argsOf, asked, bare, check, group, make, newId, number, open, radios, row, select, steps, tabs, word,
  type Fields, type NumberField, type PropertyDialogsHost, type Word,
} from './dialogFields';
import { drawPage } from './draw';
import { openEditStrings, pickPitch, pitchName, stringsArgs } from './editStrings';
import { lang, t } from './i18n';
import { HEAD_SCHEMES, TEXT_STYLES } from './propertiesData';
import { INTERVALS, STAFF_GROUPS, STAFF_PRESETS } from './propertyDialogsData';
import type { DialogInstrument, DialogStaffType, StaffDialog } from './protocol';

/** The staff type the dialogs work on: the one it starts from, and its fields as they are now */
interface TypeState {
  /** "own" (the staff's), "template" (the new instrument's) or a preset's index */
  base: string;
  start: DialogStaffType;
  type: DialogStaffType;
  /** Advanced style properties was used */
  full: boolean;
}
const stateOf = (base: string, type: DialogStaffType): TypeState => ({ base, start: type, type: { ...type }, full: false });

/** The type as the engine takes it: where it starts from, and the fields that differ */
function typeFields(state: TypeState): Fields {
  const fields: Fields = { base: state.base };
  if (state.full) fields.full = 1;
  for (const [key, value] of Object.entries(state.type)) {
    if (key !== 'group' && value !== state.start[key as keyof DialogStaffType]) fields[key] = value as string | number | boolean;
  }
  return fields;
}

export async function staffDialog(host: PropertyDialogsHost, code: string): Promise<void> {
  const first = await asked<StaffDialog>(host, code);
  if (!first) return;
  const dialog = makeDialog('staff-dlg', word('staffTitle'));
  const { before, after, ends, el: stepsEl } = steps(word('previousStaff'), word('nextStaff'));
  const apply = button(word('apply'), 'btn');
  const ok = button(t('ok'), 'btn primary');
  ok.id = 'staff-ok';
  dialog.foot.append(stepsEl, dialog.cancel, apply, ok);

  let data = first;
  let state = stateOf('own', data.type);
  let instrument: DialogInstrument = data.instrument;
  let replaced = '';
  let strings: DialogInstrument['strings'] | null = null;
  let frets = 0;
  /** The other fields changed */
  let fields: Fields = {};

  /** The fields for the staff and the instrument as they are now */
  const fill = (): void => {
    const { type } = state;
    const set =
      <T extends keyof DialogStaffType>(key: T) =>
      (value: DialogStaffType[T]): void =>
        void (state.type[key] = value);
    const color = document.createElement('input');
    color.type = 'color';
    color.className = 'pd-color';
    color.value = type.color.slice(0, 7);
    color.addEventListener('input', () => (state.type.color = color.value === state.start.color.slice(0, 7) ? state.start.color : color.value));
    const advanced = button(word('advanced'), 'btn pd-advanced');
    advanced.addEventListener('click', async () => {
      const chosen = await typeDialog(host, data, state, instrument, replaced, strings);
      if (!chosen) return;
      state = chosen;
      fill();
      dialog.body.querySelector<HTMLElement>('.pd-advanced')?.focus();
    });
    const sp = (value: number, min: number, max: number, changed: (value: number) => void): HTMLElement =>
      number(value, { min, max, step: 0.25, decimals: 2, unit: 'sp' }, changed).el;
    const staffGroup = group(
      word('staffGroup'),
      row(word('lines'), number(type.lines, { min: 1, max: 14 }, set('lines')).el),
      row(word('lineDistance'), sp(type.lineDistance, 0, 99.99, set('lineDistance'))),
      row(word('extraDistance'), sp(Number(fields.distance ?? data.distance), -50, 50, (value) => (fields.distance = value))),
      row(word('scale'), number(type.mag, { min: 10, max: 1000, decimals: 1, unit: '%' }, set('mag')).el),
      row(word('lineColor'), color),
      check(word('showClef'), type.genClef, set('genClef')).el,
      check(word('showTime'), type.genTimesig, set('genTimesig')).el,
      check(word('showBarlines'), type.showBarlines, set('showBarlines')).el,
      check(word('hideBarline'), Boolean(fields.hideBarline ?? data.hideBarline), (on) => (fields.hideBarline = on)).el,
      check(word('invisible'), type.invisible, set('invisible')).el,
      row(
        word('mergeRests'),
        select([[0, word('auto')], [1, word('on')], [2, word('off')]], Number(fields.merge ?? data.merge), (value) => (fields.merge = Number(value))),
      ),
      row(word('styleGroup'), make('b', 'pd-value', STAFF_GROUPS[type.group][lang])),
      advanced,
    );

    const replace = button(word('replaceInstrument'), 'btn pd-replace');
    replace.addEventListener('click', async () => {
      const id = await host.chooseInstrument();
      const found = id ? await asked<{ instrument: DialogInstrument; type: DialogStaffType }>(host, `instrument\n${id}`) : null;
      if (!id || !found || !dialog.el.isConnected) return;
      replaced = id;
      instrument = found.instrument;
      state = stateOf('template', found.type);
      strings = null;
      for (const key of ['long', 'short', 'pitches', 'octave', 'interval', 'up']) delete fields[key];
      fill();
      dialog.body.querySelector<HTMLElement>('.pd-replace')?.focus();
    });
    const name = (key: 'long' | 'short', title: Word): HTMLElement => {
      const area = document.createElement('textarea');
      area.className = 'pd-text';
      area.rows = 2;
      area.spellcheck = false;
      area.dataset.name = key;
      area.value = String(fields[key] ?? instrument[key]);
      area.addEventListener('input', () => (fields[key] = area.value));
      return row(word(title), area, true);
    };
    const pitches = fields.pitches === undefined ? [...instrument.pitches] : String(fields.pitches).split(',').map(Number);
    const range = (title: Word, from: number): HTMLElement => {
      const el = make('div', 'pd-range');
      el.setAttribute('role', 'group');
      el.setAttribute('aria-label', `${bare(word('pitchRange'))}, ${bare(word(title))}`);
      const buttons = [from, from + 1].map((at) => {
        const pitch = button(pitchName(pitches[at]), 'btn pd-pitch');
        const named = (): void => pitch.setAttribute('aria-label', `${word('edit')} ${pitch.textContent}`);
        named();
        pitch.addEventListener('click', async () => {
          const chosen = await pickPitch(pitches[at]);
          if (chosen === null) return;
          pitches[at] = chosen;
          fields.pitches = pitches.join(',');
          pitch.textContent = pitchName(chosen);
          named();
        });
        return pitch;
      });
      el.append(make('span', 'pd-label', word(title)), buttons[0], make('span', '', '–'), buttons[1]);
      return el;
    };
    const ranges = make('div', 'pd-ranges');
    ranges.append(make('span', 'pd-label', word('pitchRange')), range('amateur', 0), range('professional', 2));

    const sharpFlat = row(
      word('preferSharpFlat'),
      select(
        [[0, word('sharpFlatNone')], [1, word('sharps')], [2, word('flats')], [3, word('auto')]],
        Number(fields.sharpFlat ?? data.sharpFlat),
        (value) => (fields.sharpFlat = Number(value)),
      ),
      true,
    );
    const interval = Number(fields.interval ?? instrument.interval);
    // (transpositionChanged: nothing to prefer for an instrument that does not transpose, or by octaves)
    const prefers = (now: number): boolean => (sharpFlat.hidden = now === 0 || now === 25);
    prefers(interval);
    const octave = number(Number(fields.octave ?? instrument.octave), { min: 0, max: 10 }, (value) => (fields.octave = value));
    octave.input.setAttribute('aria-label', word('octave'));
    const list = select(
      INTERVALS.map((text, at) => [at, text[lang]]),
      interval,
      (value) => {
        fields.interval = Number(value);
        prefers(Number(value));
      },
    );
    list.setAttribute('aria-label', word('interval'));
    const tip = make('small', 'pd-tip', word('transpositionTip'));
    tip.id = newId();
    const octaves = make('div', 'pd-octave');
    octaves.append(octave.el, make('span', '', word('octaves')), list);
    const ways = radios('', [[1, word('up')], [0, word('down')]], Number(fields.up ?? instrument.up), (value) => (fields.up = Number(value)));
    ways.el.setAttribute('aria-label', bare(word('transposition')));
    ways.el.classList.add('pd-inline');
    const transposition = make('fieldset', 'pd-transposition');
    transposition.setAttribute('aria-describedby', tip.id);
    transposition.append(make('legend', 'pd-label', word('transposition')), tip, octaves, ways.el);

    const count = make('b', 'pd-value', String((strings ?? instrument.strings).length));
    const editStrings = button(word('editStrings'), 'btn');
    editStrings.addEventListener('click', () => {
      void openEditStrings({ frets: strings ? frets : instrument.frets, strings: strings ?? instrument.strings }, (_, nowFrets, now) => {
        strings = now;
        frets = nowFrets;
        count.textContent = String(now.length);
      });
    });
    const counted = make('span', 'pd-label', `${word('stringCount')} `);
    counted.append(count);
    const stringRow = make('div', 'pd-row pd-strings');
    stringRow.hidden = !instrument.strings.length;
    stringRow.append(counted, editStrings);
    const noReflect = check(word('noReflect'), !(fields.reflect ?? data.reflect), (on) => (fields.reflect = !on)).el;
    // (the same frame as the strings on the desktop)
    noReflect.hidden = stringRow.hidden;
    const titled = make('span', 'pd-label', `${word('instrument')} `);
    titled.append(make('b', 'pd-value pd-instrument', instrument.title ?? '—'));
    const instrumentRow = make('div', 'pd-row');
    instrumentRow.append(titled, replace);
    const partGroup = group(
      word('partGroup'),
      instrumentRow,
      name('long', 'longName'),
      name('short', 'shortName'),
      ranges,
      transposition,
      sharpFlat,
      stringRow,
      noReflect,
    );
    const cols = make('div', 'dlg-cols pd-cols');
    cols.append(staffGroup, partGroup);
    const { scrollTop } = dialog.body;
    dialog.body.replaceChildren(cols);
    dialog.body.scrollTop = scrollTop;
    ends(data.staff === 0, data.staff >= data.staves - 1);
  };

  /** EditStaff::apply */
  const doApply = (): Promise<boolean> =>
    host.apply(
      code,
      argsOf({
        staff: data.staff,
        tick: data.tick,
        interval: instrument.interval,
        octave: instrument.octave,
        up: instrument.up,
        sharpFlat: data.sharpFlat,
        ...fields,
        ...typeFields(state),
        ...(replaced ? { instrument: replaced } : {}),
        ...(strings ? { strings: stringsArgs(frets, strings) } : {}),
      }),
    );
  let busy = false;
  /** Applied, then the staff `by` staves away in the dialog (0: its own again) */
  const go = async (by: number): Promise<void> => {
    if (busy) return;
    busy = true;
    const done = await doApply();
    const next = done ? await asked<StaffDialog>(host, `${code}\n${data.staff + by} ${data.start}`) : null;
    busy = false;
    if (!next) return;
    data = next;
    state = stateOf('own', data.type);
    instrument = data.instrument;
    replaced = '';
    strings = null;
    fields = {};
    fill();
  };
  apply.addEventListener('click', () => void go(0));
  before.addEventListener('click', () => void go(-1));
  after.addEventListener('click', () => void go(1));
  ok.addEventListener('click', () => {
    if (busy) return;
    dialog.el.close();
    void doApply();
  });
  fill();
  open(dialog, ok, dialog.body.querySelector<HTMLElement>('input'));
}

/** StaffGroup */
const STANDARD = 0;
const PERCUSSION = 1;
const TAB = 2;

/** Advanced style properties on the staff type of `from`; gives the type it leaves, or null for Cancel */
function typeDialog(
  host: PropertyDialogsHost,
  data: StaffDialog,
  from: TypeState,
  instrument: DialogInstrument,
  replaced: string,
  strings: DialogInstrument['strings'] | null,
): Promise<TypeState | null> {
  return new Promise((resolve) => {
    const dialog = makeDialog('stafftype-dlg', word('typeTitle'));
    let state: TypeState = { ...from, type: { ...from.type }, full: true };
    let chosen: TypeState | null = null;

    // EditStaffType::setInstrument: the templates for the instrument
    const fretted = (strings ?? instrument.strings).filter(([, isOpen]) => !isOpen).length;
    const offered = data.presets
      .map((preset, at) => ({ preset, at }))
      .filter(({ preset }) => (preset.group === TAB ? fretted > 0 && preset.lines <= fretted : (preset.group === PERCUSSION) === instrument.drums));
    const templates = select(
      [['', ''], ...offered.map(({ preset, at }): [number, string] => [at, STAFF_PRESETS[at]?.[lang] ?? preset.name])],
      '',
      (value) => (reset.disabled = value === ''),
    );
    const reset = button(word('resetTemplate').replace(/^<\s*/, ''), 'btn pd-reset');
    reset.disabled = true;
    const body = make('div', 'dlg-cols pd-cols');
    const preview = make('figure', 'pd-preview');
    const box = make('div', 'pd-preview-box');
    const canvas = document.createElement('canvas');
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', word('preview'));
    box.append(canvas);
    preview.append(make('figcaption', 'pd-label', word('preview')), box);
    const template = make('div', 'pd-row pd-template');
    const templateName = row(word('template'), templates);
    templateName.classList.add('pd-grow');
    template.append(templateName, reset);
    dialog.body.append(body, preview, template);

    // The preview (ExampleView): drawn again after each change; those asked while one is drawn are one
    let drawing = false;
    let again = false;
    const draw = async (): Promise<void> => {
      // (the percussion's page has none)
      preview.hidden = state.type.group === PERCUSSION;
      again = !preview.hidden;
      if (drawing) return;
      drawing = true;
      try {
        while (again) {
          again = false;
          const kind = state.type.group === TAB ? 'tab' : 'std';
          const { SAMPLES } = await import('./staffSamples');
          const args = argsOf({ staff: data.staff, ...(replaced ? { instrument: replaced } : {}), ...typeFields(state) });
          const result = await host.engine.request('staffPreview', { name: kind, sample: SAMPLES[kind], args, scale: 1 });
          if (!result || !dialog.el.isConnected) break;
          await host.fontsReady(result.fonts);
          const [width, height] = result.example;
          const ratio = Math.max(1, Math.ceil(window.devicePixelRatio || 1));
          canvas.width = Math.round(width * ratio);
          canvas.height = Math.round(height * ratio);
          canvas.style.width = `${width}px`;
          canvas.style.height = `${height}px`;
          const ctx = canvas.getContext('2d');
          if (!ctx) break;
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          drawPage(ctx, result.page, ratio, 0, 0);
          canvas.dataset.drawn = String(Number(canvas.dataset.drawn ?? 0) + 1);
        }
      } catch (error) {
        console.error('staff preview:', error);
      }
      drawing = false;
    };
    const set = <T extends keyof DialogStaffType>(key: T, value: DialogStaffType[T]): void => {
      state.type[key] = value;
      void draw();
    };
    type Flag = 'genClef' | 'genTimesig' | 'showBarlines' | 'genKeysig' | 'ledgerLines' | 'stemless' | 'upsideDown' | 'fingering' | 'rests';
    const flag = (key: Flag, title: Word): HTMLElement => check(word(title), state.type[key] === true, (on) => set(key, on)).el;
    const typePage = (): HTMLElement[] => {
      const name = make('input', 'pd-text');
      name.type = 'text';
      name.autocomplete = 'off';
      name.value = state.type.name;
      name.addEventListener('input', () => (state.type.name = name.value));
      return [
        row(`${STAFF_GROUPS[state.type.group][lang]}:`, name),
        row(word('lines'), number(state.type.lines, { min: 1, max: 14 }, (value) => set('lines', value)).el),
        row(
          word('lineDistance'),
          number(state.type.lineDistance, { min: 0, max: 99.99, step: 0.25, decimals: 2, unit: 'sp' }, (value) => set('lineDistance', value)).el,
        ),
        flag('genClef', 'showClef'),
        flag('genTimesig', 'showTime'),
        flag('showBarlines', 'showBarlines'),
      ];
    };
    // (the tablature's fonts by their own names, without the application's before them)
    const fontName = (name: string): string => name.replace(/^MuseScore\s+/, '');
    const size = (key: 'fretSize' | 'durSize'): NumberField =>
      number(Number(state.type[key]), { min: 5, max: 99.9, step: 1, decimals: 1, unit: 'pt' }, (value) => set(key, value));
    const offset = (key: 'fretY' | 'durY'): NumberField =>
      number(Number(state.type[key]), { min: -99.99, max: 99.99, step: 0.25, decimals: 2, unit: 'sp' }, (value) => set(key, value));
    const either = (key: 'onLines' | 'linesThrough' | 'numbers', title: Word, yes: Word, no: Word): HTMLElement =>
      radios(word(title), [[1, word(yes)], [0, word(no)]], Number(state.type[key]), (value) => set(key, value === '1')).el;

    /** The tab "Fret marks" of the tablature's page */
    const fretMarks = (): HTMLElement => {
      const { type } = state;
      const fretSize = size('fretSize');
      const fretY = offset('fretY');
      const font = select(
        data.fretFonts.map(([name], at) => [at, fontName(name)]),
        type.fretFont ?? 0,
        (value) => {
          // (fretFontNameChanged: the font's own size and offset)
          const [, newSize, newY] = data.fretFonts[Number(value)];
          Object.assign(state.type, { fretFont: Number(value), fretSize: newSize, fretY: newY });
          fretSize.show(newSize);
          fretY.show(newY);
          void draw();
        },
      );
      const styles = select(
        data.textStyles.map((style) => [style, TEXT_STYLES[style - 1]?.[lang] ?? String(style)]),
        type.fretStyle ?? 1,
        (value) => set('fretStyle', Number(value)),
      );
      const editStyle = button(word('editTextStyle'), 'btn');
      // (EditStaffType: always at the frets' own text style)
      editStyle.addEventListener('click', () => void import('./styleDialog').then(({ openStyleDialog }) => openStyleDialog(host, 'text-styles', 'tab-fret-number')));
      const styled = make('div', 'pd-sub');
      styled.append(row(word('textStyle'), styles), editStyle);
      const preset = make('div', 'pd-sub');
      preset.append(row(word('font'), font), row(word('size'), fretSize.el), row(word('verticalOffset'), fretY.el));
      const which = (): void => {
        styled.hidden = !state.type.fretTextStyle;
        preset.hidden = !!state.type.fretTextStyle;
      };
      which();
      const kind = radios('', [[1, word('textStyle')], [0, word('fontPreset')]], Number(type.fretTextStyle), (value) => {
        set('fretTextStyle', value === '1');
        which();
      });
      kind.el.setAttribute('aria-label', word('fretMarks'));
      const el = make('div', 'pd-tab');
      el.append(
        kind.el,
        styled,
        preset,
        either('onLines', 'marksDrawn', 'onLines', 'aboveLines'),
        either('linesThrough', 'linesAre', 'continuous', 'broken'),
        either('numbers', 'marksAre', 'numbers', 'letters'),
        flag('fingering', 'fingering'),
      );
      return el;
    };
    /** The tab "Note values" */
    const noteValues = (): HTMLElement => {
      const { type } = state;
      const durSize = size('durSize');
      const durY = offset('durY');
      const known = data.durFonts.findIndex(([name]) => name.toLowerCase() === String(type.durFont).toLowerCase());
      const durFont = select(
        data.durFonts.map(([name], at) => [at, fontName(name)]),
        Math.max(0, known),
        (value) => {
          const [name, newSize, newY] = data.durFonts[Number(value)];
          Object.assign(state.type, { durFont: name, durSize: newSize, durY: newY });
          durSize.show(newSize);
          durY.show(newY);
          void draw();
        },
      );
      const shown = (): string => (state.type.durations ? 'symbols' : state.type.stemless ? 'none' : 'stems');
      const shownAs = radios(
        word('shownAs'),
        [['none', word('valuesNone')], ['symbols', word('noteSymbols')], ['stems', word('stemsBeams')]],
        shown(),
        (value) => {
          state.type.durations = value === 'symbols';
          state.type.stemless = value !== 'stems';
          compatible();
          void draw();
        },
      );
      const repeat = radios(
        word('repeat'),
        [[0, word('never')], [1, word('newSystem')], [2, word('newMeasure')], [3, word('always')]],
        Number(type.repeat),
        (value) => set('repeat', Number(value)),
      );
      const through = radios(word('stemStyle'), [[0, word('besideStaff')], [1, word('throughStaff')]], Number(type.stemThrough), (value) => {
        state.type.stemThrough = value === '1';
        // (tabStemThroughCompatibility: a short stem is not for stems through the staff)
        if (state.type.stemThrough && state.type.minim === 1) state.type.minim = 2;
        compatible();
        void draw();
      });
      const place = radios(word('stemPosition'), [[0, word('above')], [1, word('below')]], Number(type.stemsDown), (value) => set('stemsDown', value === '1'));
      const minim = radios(
        word('halfNotes'),
        [[0, word('minimNone')], [1, word('shortStem')], [2, word('slashedStem')]],
        Number(type.minim),
        (value) => {
          state.type.minim = Number(value);
          // (tabMinimShortCompatibility)
          if (state.type.minim === 1) state.type.stemThrough = false;
          compatible();
          void draw();
        },
      );
      /** What each choice leaves to choose (tabStemsCompatibility and the others) */
      const compatible = (): void => {
        const stems = shown() === 'stems';
        repeat.enable(shown() === 'symbols');
        through.enable(stems);
        place.enable(stems && !state.type.stemThrough);
        minim.enable(stems);
        through.show(Number(state.type.stemThrough));
        minim.show(Number(state.type.minim));
      };
      compatible();
      const el = make('div', 'pd-tab');
      el.append(
        row(word('font'), durFont),
        row(word('size'), durSize.el),
        row(word('verticalOffset'), durY.el),
        shownAs.el,
        repeat.el,
        through.el,
        place.el,
        minim.el,
        flag('rests', 'showRests'),
      );
      return el;
    };

    const render = (): void => {
      const { group: kind } = state.type;
      const left = make('div', 'pd-col');
      left.append(...typePage());
      const right = make('div', 'pd-col');
      if (kind === TAB) {
        right.append(flag('upsideDown', 'upsideDown'), tabs(word('typeTitle'), [[word('fretMarks'), fretMarks()], [word('noteValues'), noteValues()]]));
      } else {
        right.append(flag('genKeysig', 'showKey'), flag('ledgerLines', 'ledgerLines'), flag('stemless', 'stemless'));
        if (kind === STANDARD) {
          const schemes = HEAD_SCHEMES.slice(1).map((name, at): [number, string] => [at, name[lang]]);
          right.append(row(word('headScheme'), select(schemes, state.type.headScheme, (value) => set('headScheme', Number(value))), true));
        }
      }
      body.replaceChildren(left, right);
      void draw();
    };
    reset.addEventListener('click', () => {
      const type = data.presets[Number(templates.value)];
      if (!type) return;
      state = { base: templates.value, start: type, type: { ...type }, full: true };
      render();
    });
    const ok = button(t('ok'), 'btn primary');
    ok.id = 'stafftype-ok';
    ok.addEventListener('click', () => {
      chosen = state;
      dialog.el.close();
    });
    dialog.foot.append(dialog.cancel, ok);
    dialog.el.addEventListener('close', () => resolve(chosen));
    render();
    open(dialog, ok, body.querySelector<HTMLElement>('input'));
  });
}
