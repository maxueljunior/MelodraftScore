// The obi slides once, the first time it comes into view, and stops within 5 seconds (the CSS under .obi[data-run]):
// text that moves by itself for longer needs a way to stop it on a phone and from the keyboard too (WCAG 2.2.2).
const obi = document.querySelector<HTMLElement>('[data-obi]');

if (obi) {
  const seen = new IntersectionObserver(
    (entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      seen.disconnect();
      obi.dataset.run = '';
    },
    // Wider than the screen, and tilted: its own area never shows whole, so less than half is asked for.
    { threshold: 0.4 },
  );
  seen.observe(obi);
}
