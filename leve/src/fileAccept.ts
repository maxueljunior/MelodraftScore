/** The suffixes a file picker offers. iOS and iPadOS grey out every file whose type they do not know (.mscz, .drm,
 *  .mss and most score formats), so there the picker offers every file and the app checks the suffix itself. */
const IOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

export function setAccept(input: HTMLInputElement, suffixes: readonly string[]): void {
  if (IOS) input.removeAttribute('accept');
  else input.accept = suffixes.map((suffix) => `.${suffix}`).join(',');
}
