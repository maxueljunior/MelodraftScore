// Whether this version's popup is still to be seen here (item L46 of docs/LEVE-REGISTRO.md): once for each version and device.
import { MELODRAFT_VERSION } from '../../../landing/src/version';

/** `kept`: the last version whose news was seen here. A site put back to an older version has nothing new. */
export function newsDue(kept: string | undefined, version = MELODRAFT_VERSION): boolean {
  if (!kept) return true;
  const [a, b] = [version, kept].map((text) => text.split('.').map(Number));
  const at = a.findIndex((n, i) => n !== (b[i] ?? 0));
  return at >= 0 && a[at] > (b[at] ?? 0);
}

let touched = false;
/** Whether something was already done in the page, from its start: who is busy is not interrupted. */
export const busySince = (): boolean => touched;
export function watchHands(): void {
  for (const kind of ['pointerdown', 'keydown', 'drop'] as const) addEventListener(kind, () => (touched = true), { capture: true, passive: true });
}
