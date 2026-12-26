// "What do you want to do?" (item L45): on a phone, the search's button opens for a moment inside the top bar, over the score's
// name and never over the score, says what it is for and gives an example, and closes again. Under 5 seconds in all, ended by
// any touch or key. (The idea: 21st.dev's "Expanding Search Bar" and "Placeholders And Vanish Input"; nothing of their code.)
const EACH = 2300;

/** `text`: the search's name and an example. */
export function showHint(button: HTMLElement, text: [string, string]): void {
  const head = button.parentElement!;
  const label = button.querySelector<HTMLElement>('.ask-full')!;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ends = new AbortController();
  let next = 0;
  const change = (open: boolean) => {
    const from = button.getBoundingClientRect().width;
    head.toggleAttribute('data-ask-hint', open);
    const to = button.getBoundingClientRect().width;
    if (!still) button.animate([{ width: `${from}px` }, { width: `${to}px` }], { duration: 360, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' });
  };
  const say = (words: string) => {
    label.textContent = words;
    if (!still) label.animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 240, easing: 'ease-out' });
  };
  const end = () => {
    if (ends.signal.aborted) return;
    ends.abort();
    clearTimeout(next);
    label.textContent = text[0];
    change(false);
  };
  // (after the touch did its own work: what was under the finger does not move before)
  for (const kind of ['click', 'keydown', 'wheel', 'touchmove']) addEventListener(kind, () => setTimeout(end), { signal: ends.signal, passive: true });
  matchMedia('(max-width: 600px)').addEventListener('change', end, { signal: ends.signal });
  change(true);
  say(text[0]);
  next = window.setTimeout(() => {
    say(text[1]);
    next = window.setTimeout(end, EACH);
  }, EACH);
}
