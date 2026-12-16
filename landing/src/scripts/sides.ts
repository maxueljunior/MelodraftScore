// The sides stack like sleeves in a crate (the CSS under .sides[data-stack]) only where Side A and Side B both fit the
// screen below the place they stop at: a stopped side taller than that is covered by the next one before its last
// tracks come into view. Without this script they do not stack. Side C is the last, so nothing ever covers it.
const sides = document.querySelector<HTMLElement>('[data-sides]');

if (sides) {
  const covered = [...sides.querySelectorAll<HTMLElement>('.side')].slice(0, -1);
  // Room under a stopped side for its turned corner (0.35 degrees across 1230 px is 4 px) and a little air.
  const AIR = 12;

  const fit = () => {
    // Asked with the stacking on, so the stylesheet alone says when a side stops, and where. Stacking changes no size,
    // so this cannot loop with the observer.
    sides.dataset.stack = '';
    const fits = covered.every((side) => {
      const style = getComputedStyle(side);
      return style.position !== 'sticky' || parseFloat(style.top) + side.offsetHeight + AIR <= window.innerHeight;
    });
    if (!fits) delete sides.dataset.stack;
  };

  new ResizeObserver(fit).observe(sides);
  window.addEventListener('resize', fit);
}
