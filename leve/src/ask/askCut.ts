// "What do you want to do?" (item L45): Japanese and Chinese are written without spaces, so the dictionary (askWords.ts)
// needs their words cut first. The browsers' own cutter (Intl.Segmenter) differs from one to the other, and the same
// question has to get the same answer everywhere: a language's own list of words cuts it here, the longest one first.
// Only those languages' files use this one.

const KATAKANA = /[\u30a1-\u30fa\u30fc]/;
const HAN = /[\u3400-\u9fff\u3005]/;
const LATIN = /[a-z0-9♯♭]/;
const kind = (letter: string): RegExp | null => [KATAKANA, HAN, LATIN].find((k) => k.test(letter)) ?? null;
/** A borrowed word this short is not looked for inside a longer one: "タイ" is not in "フェルマタイ" */
const INSIDE = 3;

/** What cuts a text by a list of words (apart by spaces or lines; `more`: the empty ones, which cut it too). What is not in the
 *  list stays together while the letters are of one kind, so a borrowed word with a mistake can still be told by its
 *  letters; hiragana outside the list, the endings and the particles, is left out ("消したい" is "消"). */
export function cutter(list: string, more: Iterable<string>): (text: string) => string[] {
  const words = new Set([...list.split(/\s+/), ...more].filter(Boolean));
  const longest = Math.max(...[...words].map((word) => word.length));
  const wordAt = (text: string, at: number, end: number, least: number): string | null => {
    for (let n = Math.min(longest, end - at); n >= least; n -= 1) if (words.has(text.slice(at, at + n))) return text.slice(at, at + n);
    return null;
  };
  return (raw) => {
    const text = raw.normalize('NFKC').toLowerCase();
    const cut: string[] = [];
    let rest = '';
    const flush = () => {
      if (rest) cut.push(rest);
      rest = '';
    };
    for (let i = 0; i < text.length; ) {
      const its = kind(text[i]);
      let end = text.length;
      let least = 1;
      if (its === KATAKANA) {
        // The whole run of katakana, or the words it is made of
        let from = i;
        while (from && KATAKANA.test(text[from - 1])) from -= 1;
        for (end = i; end < text.length && KATAKANA.test(text[end]); ) end += 1;
        if (from !== i || !words.has(text.slice(from, end))) least = INSIDE;
      }
      const word = wordAt(text, i, end, least);
      if (word) {
        flush();
        cut.push(word);
        i += word.length;
      } else {
        if (!its || (rest && kind(rest.at(-1)!) !== its)) flush();
        if (its) rest += text[i];
        i += 1;
      }
    }
    flush();
    return cut;
  };
}
