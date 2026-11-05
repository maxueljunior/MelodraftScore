// Compact form of a bar, used to compare note input with the real app.
// `C5 q`, `C#5 q. tie>`, `+E5 q` (chord member), `r h`, `v2 G5 q`, `C5 q [sharp]`,
// and in tuplets `C5 8 3:2 {` (start, `{b` with a bracket), `D5 q 3:2/8` (normal-type), `E5 8 3:2 }` (stop).

const TYPE = {
  whole: 'w', half: 'h', quarter: 'q', eighth: '8', '16th': '16', '32nd': '32', '64th': '64', '128th': '128', breve: 'b', long: 'l',
};
const ALTER = { '-2': 'bb', '-1': 'b', 0: '', 1: '#', 2: '##' };

const child = (node, name) => Array.from(node.children).find((c) => c.localName === name);
const text = (node, name) => child(node, name)?.textContent?.trim() ?? '';

export function describeNote(note) {
  const pitch = child(note, 'pitch');
  const rest = child(note, 'rest');
  let what;
  if (rest) {
    what = 'r';
  } else if (pitch) {
    what = `${text(pitch, 'step')}${ALTER[Number(text(pitch, 'alter')) || 0]}${text(pitch, 'octave')}`;
  } else {
    what = 'drum';
  }
  const fullBar = rest?.getAttribute('measure') === 'yes';
  const type = fullBar ? 'bar' : (TYPE[text(note, 'type')] ?? text(note, 'type'));
  const dots = '.'.repeat(Array.from(note.children).filter((c) => c.localName === 'dot').length);
  const ties = Array.from(note.children).filter((c) => c.localName === 'tie').map((tie) => tie.getAttribute('type'));
  const accidental = text(note, 'accidental');
  const voice = text(note, 'voice') || '1';
  const hidden = note.getAttribute('print-object') === 'no';
  // Tuplets: `3:2` on every member (`/8` adds a normal-type), `{` starts one (`{b` with a bracket), `}` ends it.
  const modification = child(note, 'time-modification');
  const normalType = modification && text(modification, 'normal-type');
  const ratio = modification
    ? ` ${text(modification, 'actual-notes')}:${text(modification, 'normal-notes')}${normalType ? `/${TYPE[normalType] ?? normalType}${'.'.repeat(Array.from(modification.children).filter((c) => c.localName === 'normal-dot').length)}` : ''}`
    : '';
  const tuplets = Array.from(note.children)
    .filter((c) => c.localName === 'notations')
    .flatMap((notations) => Array.from(notations.children).filter((c) => c.localName === 'tuplet'));
  const tupletMarks = tuplets
    .map((tuplet) => (tuplet.getAttribute('type') === 'start' ? ` {${tuplet.getAttribute('bracket') === 'yes' ? 'b' : ''}` : ' }'))
    .join('');
  return [
    voice === '1' ? '' : `v${voice} `,
    child(note, 'chord') ? '+' : '',
    hidden ? '(' : '',
    what,
    ' ',
    type,
    dots,
    hidden ? ')' : '',
    ratio,
    tupletMarks,
    ties.includes('stop') ? ' >tie' : '',
    ties.includes('start') ? ' tie>' : '',
    accidental ? ` [${accidental}]` : '',
  ].join('');
}

export function describeBar(measure) {
  return Array.from(measure.children).filter((c) => c.localName === 'note').map(describeNote);
}
