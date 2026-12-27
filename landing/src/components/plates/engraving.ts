// The app's engravings as they are printed on a live plate (scripts/proof/plates.mjs): each bar gets the box that lights
// up and takes the pointer.
const SPACE = 82.677;

export function withBoxes(svg: string, kind: 'wide' | 'narrow') {
  return svg
    .trim()
    .replace('<svg ', `<svg class="score score--${kind}" aria-hidden="true" focusable="false" data-score="${kind}" `)
    .replace(/<g class="bar" data-bar="(\d+)" data-box="([-\d ]+)">/g, (tag, _n, box: string) => {
      const [x, top, r, bottom] = box.split(' ').map(Number);
      const y = Math.round(top - 1.6 * SPACE);
      return `${tag}<rect class="bar__box" x="${x}" y="${y}" width="${r - x}" height="${Math.round(bottom + 1.6 * SPACE - y)}"/>`;
    });
}
