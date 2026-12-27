const PAIRS: Record<string, string> = { ß: 'ss', œ: 'oe', æ: 'ae' };
/** A text as the search compares it: small letters, no accents, no marks, and no letter three times ("altooo"). Japanese and
 *  Chinese keep their characters; what their keyboards write wide or narrow ("４") is the plain one. */
export const fold = (text: string): string =>
  text
    .replace(/[\uff01-\uff9f]+/g, (wide) => wide.normalize('NFKC'))
    .toLowerCase()
    .replace(/[ßœæ]/g, (letter) => PAIRS[letter])
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/(.)\1{2,}/g, '$1')
    .normalize('NFC')
    .replace(/[^a-z0-9\u3005\u3041-\u3096\u30a1-\u30fa\u30fc\u3400-\u9fff]+/g, ' ')
    .trim();
