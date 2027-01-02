// "What do you want to do?" (item L48): what the search can open by itself for a function that is not an item of the menus,
// by its id in the catalog. The ones that are items run their own command.
export type AskPlace =
  /** (`page`: of Format > Style, for "edit-style") */
  | { command: string; page?: string }
  /** A panel of the rail; for the Palettes, the palette is the second step of the place */
  | { panel: 'palettes' | 'properties' | 'layout' }
  /** A page of the Preferences */
  | { preferences: string }
  | { support: true }
  | { news: true }
  | { vitrine: true }
  /** How Google Drive and OneDrive work, and turning them off (item L84d) */
  | { cloudHow: true };

const COMMANDS: Record<string, string> = {
  'b-sustenido': 'sharp',
  'b-bemol': 'flat',
  'b-bequadro': 'nat',
  'b-pausa': 'rest',
  'b-ponto': 'pad-dot',
  'b-prolongar': 'tie',
  'b-inverter': 'flip',
  'b-desenhar': 'draw-on',
  'b-movimentos': 'number-by-movement-on',
  'b-tocar': 'play',
  'b-rebobinar': 'rewind',
  'b-metronomo': 'metronome',
  'b-loop': 'loop',
  'b-contagem': 'countin',
  'b-midi': 'midi-on',
  'b-concerto': 'concert-pitch',
  'a-gravar-aba': 'file-convert-to-score',
};
/** Items with a command of their own: an item is not what its function does ("Set loop marker left" is not Loop) */
const ITEMS: Record<string, string> = { 'b-loop:Set loop marker left': 'loop-in', 'b-loop:Set loop marker right': 'loop-out' };
/** The page of Format > Style where a function is (styleData.ts's codes) */
export const STYLE_PAGE_OF: Record<string, string> = {
  's-espera': 'rests',
  's-numeros': 'measure-number',
  's-cabecalho': 'header-and-footer',
  's-swing': 'score',
  's-fonte': 'score',
  's-nomes': 'score',
};
export const PREFERENCES: Record<string, string> = {
  'f-idioma': 'general',
  'f-autosave': 'cloud',
  'f-atalhos': 'shortcuts',
  'f-aparencia': 'appearance',
  'b-midi:Audio & MIDI': 'audio-midi',
};

/** The palette a place is in, by its English name: the ones that are not in the panel at first are in Add palettes */
export const paletteOf = (path: readonly string[]): string => (path[1] === 'Add palettes' ? (path[2] ?? '') : path[1]);

export function placeOf(id: string, path: readonly string[]): AskPlace | null {
  const command = COMMANDS[id] ?? ITEMS[id];
  if (command) return { command };
  if (STYLE_PAGE_OF[id]) return { command: 'edit-style', page: STYLE_PAGE_OF[id] };
  if (PREFERENCES[id]) return { preferences: PREFERENCES[id] };
  if (id === 'a-apoiar') return { support: true };
  if (id === 'a-novidades') return { news: true };
  if (id === 'a-vitrine') return { vitrine: true };
  if (id === 'a-nuvem-como') return { cloudHow: true };
  if (path[0] === 'Paletas') return { panel: 'palettes' };
  if (path[0] === 'Propriedades') return { panel: 'properties' };
  if (path[0] === 'Layout') return { panel: 'layout' };
  return null;
}
