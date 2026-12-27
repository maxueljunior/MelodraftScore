// "What do you want to do?" (item L45): the small model's file (17 or 18 MB) downloaded ahead, so the AI answers from the first time
// the search opens. It is more than four times what the app itself downloads, so only where that costs the person nothing: not
// on mobile data, not on a slow connection, not where the browser asks for less data. A phone or a tablet whose browser does
// not say how it is connected (every iPhone) waits for the search to open. Only the file, into the browser's cache: no memory.
import type { Lang } from '../languages';
import { modelUrl } from './askModelUrl';

/** After the page is there: the engine, the score and the sound come first */
const WAIT_MS = 20_000;

export type Connection = { saveData?: boolean; type?: string; effectiveType?: string };

/** Whether so much may come without being asked for */
export function mayComeAhead(connection: Connection | undefined, touch: boolean): boolean {
  if (!connection) return !touch;
  if (connection.saveData || (connection.effectiveType && connection.effectiveType !== '4g')) return false;
  // (only a phone's or a tablet's browser says the type)
  return touch ? connection.type === 'wifi' || connection.type === 'ethernet' : connection.type !== 'cellular';
}

/** Gives back what calls it off: a search opened before that asks for the file itself, and no browser downloads it twice */
export function modelAhead(lang: Lang): () => void {
  const may = () => mayComeAhead((navigator as { connection?: Connection }).connection, matchMedia('(pointer: coarse)').matches);
  const timer = setTimeout(() => {
    if (!may()) return;
    // Read to its end, or the browser does not keep it. A failure is nothing: the search asks for it again.
    void fetch(modelUrl(lang), { priority: 'low' }).then((response) => response.blob()).catch(() => {});
  }, WAIT_MS);
  return () => clearTimeout(timer);
}
