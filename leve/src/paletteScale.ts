// The palettes' scale (PaletteConfiguration's "application/paletteScale"), in a file of its own so that Preferences >
// Advanced (item L10r) reads and sets it without the palettes' code (paletteCommon.ts, which re-exports it).
export const PALETTE_SCALE_STORE = 'leve.paletteScale';
/** The setting's range (PaletteConfiguration::init: setCanBeManuallyEdited(PALETTE_SCALE, true, 0.5, 5.0)) */
export const PALETTE_SCALE_RANGE = { min: 0.5, max: 5 };

/** PaletteConfiguration::paletteScaling: the value kept, within the setting's 0.5 to 5, else 1 */
export function paletteScaling(): number {
  let kept = NaN;
  try {
    kept = Number(localStorage.getItem(PALETTE_SCALE_STORE) ?? NaN);
  } catch {
    // (the default)
  }
  return kept >= PALETTE_SCALE_RANGE.min && kept <= PALETTE_SCALE_RANGE.max ? kept : 1;
}
