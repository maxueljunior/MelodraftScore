/** Item L23o3 of docs/LEVE.md: a page homr was, on average, less sure of than this (0 to 1000) was read badly. Chosen on
 *  496 readings with their truth: none of the 378 with nine in ten of the notes right is under it (the lowest is 844), and
 *  27 of the 118 others are (docs/LEVE-REGISTRO.md, L23o3). It holds for a page of one staff too. */
export const BADLY_READ = 820;

/** By how sure homr was of each note and rest of the page. */
export const badlyRead = (sures: readonly number[]): boolean =>
  sures.length > 0 && sures.reduce((sum, sure) => sum + sure, 0) / sures.length < BADLY_READ;
