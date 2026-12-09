// Item L10g2: the Palettes panel's search (PalettesPanelHeader's search field, Ctrl+F9). MuseScore filters the master
// palette tree (PaletteProvider::setFilter: a PaletteCellFilterProxyModel over m_masterPaletteModel, case-insensitive,
// on the ToolTipRole): a cell is found when its name contains the text, or when its palette's name does (the "search by
// palette name" of PaletteCellFilterProxyModel::filterAcceptsRow); a palette with no cell found is not shown. Without
// types the runtime cannot strip, so that tools/leve/check-palettes.mjs runs it as it is.

/** What the search reads of a palette: its name and its cells' names, in the app's language */
export interface Searchable {
  name: string;
  cells: readonly { name: string }[];
}

/** QString::contains with Qt::CaseInsensitive (the text folded to lower case both sides) */
function contains(text: string, filter: string): boolean {
  return text.toLowerCase().includes(filter);
}

/** The palettes found, in the tree's order, each with its cells found (their numbers in the palette, in its order);
 *  none for an empty text (setFilter unbinds the model then) */
export function searchPalettes(tree: readonly Searchable[], text: string): { palette: number; cells: number[] }[] {
  if (!text) return [];
  const filter = text.toLowerCase();
  const found: { palette: number; cells: number[] }[] = [];
  tree.forEach((palette, index) => {
    const all = contains(palette.name, filter);
    const cells: number[] = [];
    palette.cells.forEach((cell, at) => {
      if (all || contains(cell.name, filter)) cells.push(at);
    });
    if (cells.length) found.push({ palette: index, cells });
  });
  return found;
}
