// How large a name can be printed on a sleeve: by its longest word and its whole length. Shared by the server and by the
// preview in the form.

/** Roughly how wide a sign is in Archivo's narrow black capitals; a Japanese or Chinese one is a whole square. */
const width = (text: string): number =>
  [...text.toUpperCase()].reduce((sum, c) => sum + (/[\u1100-\u11ff\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff\uff00-\uff60]/.test(c) ? 2.1 : /[MW]/.test(c) ? 1.4 : /[IJ1.,'’]/.test(c) ? 0.6 : 1), 0);

export function fit(name: string): 'xl' | 'l' | 'm' | 's' | 'xs' {
  const word = Math.max(...name.split(/[\s-]+/).map(width));
  const all = width(name);
  if (word <= 5.6 && all <= 14) return 'xl';
  if (word <= 8.2 && all <= 24) return 'l';
  if (word <= 11 && all <= 36) return 'm';
  if (word <= 14.6 && all <= 52) return 's';
  return 'xs';
}
