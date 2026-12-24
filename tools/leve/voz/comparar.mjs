// Items L26a1 and L26e1: how far the notes written are from the notes wanted, for contar.mjs (spoken) and provar_canto.mjs (sung).
const pitch = (event) => event.replace(/^([A-GR](?:##|bb|[#bn])?)[^+@~]*/, '$1');

/** The fewest changes from `want` to `got`, as counts: right, wrong duration only, wrong, missed and extra. */
export function compare(want, got) {
  const cost = Array.from({ length: want.length + 1 }, (_, i) => Array.from({ length: got.length + 1 }, (_, j) => i || j ? i + j : 0));
  const change = (a, b) => (a === b ? 0 : pitch(a) === pitch(b) ? 0.9 : 1.5);
  for (let i = 1; i <= want.length; i++)
    for (let j = 1; j <= got.length; j++) cost[i][j] = Math.min(cost[i - 1][j] + 1, cost[i][j - 1] + 1, cost[i - 1][j - 1] + change(want[i - 1], got[j - 1]));
  const out = { right: 0, duration: 0, wrong: 0, missed: 0, extra: 0 };
  for (let i = want.length, j = got.length; i || j; ) {
    if (i && j && cost[i][j] === cost[i - 1][j - 1] + change(want[i - 1], got[j - 1])) {
      i--, j--;
      if (want[i] === got[j]) out.right++;
      else if (pitch(want[i]) === pitch(got[j])) out.duration++;
      else out.wrong++;
    } else if (i && cost[i][j] === cost[i - 1][j] + 1) i--, out.missed++;
    else j--, out.extra++;
  }
  return out;
}
