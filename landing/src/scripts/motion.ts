// Shared by the pointer effects of the home page: they run only with a fine pointer (a mouse or a trackpad) and when
// the reader has not asked for less motion, and they follow that setting if it changes.
export const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
export const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
export const pointerEffects = () => finePointer.matches && !reducedMotion.matches;

/** Frame-rate independent approach of v toward target: the same feel at 60, 120 and 144 Hz. */
export const approach = (v: number, target: number, rate: number, dt: number) =>
  v + (target - v) * (1 - Math.exp(-rate * dt));
