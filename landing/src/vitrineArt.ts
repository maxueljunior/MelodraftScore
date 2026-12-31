// What the site shows of the Vitrine (docs/VITRINE.md): the people one can be, each with the drawing the Vitrine gives to
// whoever has no photo, and the pictures around them.
import type { Kind } from '../../vitrine/src/env';

export const PEOPLE: { kind: Kind; art: string; sleeve: string }[] = [
  { kind: 'musician', art: 'violin', sleeve: 'wine' },
  { kind: 'teacher', art: 'guitar', sleeve: 'green' },
  { kind: 'band', art: 'accordion', sleeve: 'mustard' },
  { kind: 'school', art: 'piano', sleeve: 'green' },
  { kind: 'luthier', art: 'luthier', sleeve: 'cream' },
];
export const WALL = ['piano-cobalt', 'trumpet-sky', 'disc-cobalt', 'pandeiro-ink', 'score-sky', 'mic-wine', 'studio-ink', 'drum-mustard', 'flute-green'];
// (not a cobalt guitar: on a phone it melts into the cobalt under it)
export const TEACHER = 'guitar-green';
export const SHOWN = [...new Set([...PEOPLE.map(({ art, sleeve }) => `${art}-${sleeve}`), ...WALL, TEACHER])];
