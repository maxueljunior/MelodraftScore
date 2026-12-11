// Tools > Realize chord symbols (RealizeHarmonyDialog and VoicingSelect, src/notationscene/widgets), downloaded when it
// first opens (item L10f): the chord symbols selected (leve_action_dialog, levedialogs.cpp), and how to write their notes.
import { button, makeDialog } from './dialog';
import { asked, check, make, newId, open, row, select, word, type PropertyDialogsHost } from './dialogFields';
import { t } from './i18n';
import type { RealizeDialogData } from './protocol';

interface RealizeHost extends Pick<PropertyDialogsHost, 'engine'> {
  /** OK: "<literal> <voicing> <duration>", the last two -1 without options of its own */
  realize(args: string): void;
}

export async function openRealizeDialog(host: RealizeHost): Promise<void> {
  if (document.querySelector('dialog.pd[open]')) return;
  const data = await asked<RealizeDialogData>(host, 'realize-chord-symbols');
  if (!data) return;
  const dialog = makeDialog('realize-dlg', word('realizeTitle'));
  const now = { own: false, literal: 1, voicing: 0, duration: 0 };
  const names = make('p', 'pd-chords', data.chords.map(([, name]) => name).join(' ') || '–');

  const table = make('table', 'pd-staves pd-chord-table');
  table.id = newId();
  const heads = table.createTHead().insertRow();
  for (const title of ['ID', word('realizeName'), word('realizeIntervals'), word('realizeNotes')]) {
    const th = make('th', '', title);
    th.scope = 'col';
    heads.append(th);
  }
  const rows = table.createTBody();
  for (const chord of data.chords) {
    const tr = rows.insertRow();
    for (const text of chord) tr.insertCell().textContent = String(text).trim();
  }
  const box = make('div', 'pd-staves-box');
  box.append(table);
  box.hidden = true;
  const more = button(word('realizeMore'), 'btn pd-more');
  more.setAttribute('aria-expanded', 'false');
  more.setAttribute('aria-controls', table.id);
  more.hidden = data.chords.length === 0;
  more.addEventListener('click', () => {
    box.hidden = !box.hidden;
    more.textContent = word(box.hidden ? 'realizeMore' : 'realizeLess');
    more.setAttribute('aria-expanded', String(!box.hidden));
  });

  const options = [
    select([[0, word('jazz')], [1, word('literal')]], now.literal, (value) => (now.literal = Number(value))),
    select(
      (['voicingAuto', 'rootOnly', 'closeVoicing', 'dropTwo', 'sixNote', 'fourNote', 'threeNote'] as const).map((name, at) => [at, word(name)]),
      now.voicing,
      (value) => (now.voicing = Number(value)),
    ),
    select(
      (['untilChord', 'untilMeasure', 'restDuration'] as const).map((name, at) => [at, word(name)]),
      now.duration,
      (value) => (now.duration = Number(value)),
    ),
  ];
  const show = (): void => options.forEach((control) => (control.disabled = !now.own));
  const own = check(word('override'), now.own, (on) => {
    now.own = on;
    show();
  });
  const fields = make('div', 'pd-sub');
  fields.append(row(word('interpretation'), options[0]), row(word('voicing'), options[1]), row(word('chordDuration'), options[2]));
  show();

  const label = make('p', 'pd-label', word('toBeRealized'));
  dialog.body.append(label, names, own.el, fields, more, box);
  const ok = button(t('ok'), 'btn primary');
  ok.id = 'realize-ok';
  ok.addEventListener('click', () => {
    dialog.el.close();
    host.realize(now.own ? `${now.literal} ${now.voicing} ${now.duration}` : `${now.literal} -1 -1`);
  });
  dialog.foot.append(dialog.cancel, ok);
  open(dialog, ok, own.input);
}
