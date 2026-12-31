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

/** Who comes from another notation program says its name, which says nothing of what they want ("in MuseScore 3, how do I…",
 *  item L48c): the search reads the text without it. The names that are also words ("Finale") go only after "in" or "with". */
const IN = '(?:no|na|em|in|on|using|with|usando|com|en|con|dans|sur|avec|mit)\\s+';
const VERSION = '(?:\\s*[1-4](?:\\.\\d+)*(?![\\w/]))?';
const PROGRAMS = new RegExp(`\\b(?:(?:${IN})?(?:muse\\s?score(?:\\s+studio)?|melodraft)|${IN}(?:sibelius|finale|dorico|encore)(?:\\s+ultimate)?)\\b${VERSION}\\s*[:,]?`, 'gi');
/** What a person wrote, as the dictionary and the model read it: without the program's name, and not all in capitals, which
 *  the model, that tells "A" from "a", hardly knows ("COMO OCULTAR PAUSAS") */
export function asAsked(text: string): string {
  const rest = text.replace(PROGRAMS, ' ').replace(/\s+/g, ' ').trim();
  // (only the name was written)
  const said = /[\p{L}\p{N}]/u.test(rest) ? rest : text;
  return said.length > 5 && /\p{Lu}/u.test(said) && !/\p{Ll}/u.test(said) ? said.toLowerCase() : said;
}
