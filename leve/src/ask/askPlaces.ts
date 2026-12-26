// "What do you want to do?" (item L45): what the search can open by itself for a function that is not an item of the menus,
// by its id in the catalog. The ones that are items run their own command.
export type AskPlace =
  | { command: string }
  /** A panel of the rail; for the Palettes, the palette is the second step of the place */
  | { panel: 'palettes' | 'properties' | 'layout' }
  /** A page of the Preferences */
  | { preferences: string }
  | { guide: true }
  | { support: true };

const COMMANDS: Record<string, string> = {
  'b-sustenido': 'sharp',
  'b-bemol': 'flat',
  'b-bequadro': 'nat',
  'b-pausa': 'rest',
  'b-ponto': 'pad-dot',
  'b-prolongar': 'tie',
  'b-inverter': 'flip',
  'b-tocar': 'play',
  'b-rebobinar': 'rewind',
  'b-metronomo': 'metronome',
  'b-loop': 'loop',
  'b-contagem': 'countin',
  'b-midi': 'midi-on',
  'b-concerto': 'concert-pitch',
  'a-gravar-aba': 'file-convert-to-score',
  's-espera': 'edit-style',
  's-numeros': 'edit-style',
  's-cabecalho': 'edit-style',
  's-swing': 'edit-style',
  's-fonte': 'edit-style',
  's-nomes': 'edit-style',
};
const PREFERENCES: Record<string, string> = { 'f-idioma': 'general', 'f-autosave': 'general', 'f-atalhos': 'shortcuts', 'f-aparencia': 'appearance' };

export function placeOf(id: string, path: readonly string[]): AskPlace | null {
  // (an item of a function, "b-duracao:Whole note", is where its function is)
  const own = id.split(':')[0];
  if (COMMANDS[own]) return { command: COMMANDS[own] };
  if (PREFERENCES[own]) return { preferences: PREFERENCES[own] };
  if (own === 'a-guia') return { guide: true };
  if (own === 'a-apoiar') return { support: true };
  if (path[0] === 'Paletas') return { panel: 'palettes' };
  if (path[0] === 'Propriedades') return { panel: 'properties' };
  if (path[0] === 'Layout') return { panel: 'layout' };
  return null;
}
