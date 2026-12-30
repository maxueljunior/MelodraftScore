// Item L16 of docs/LEVE.md: the app answers at two addresses, and a browser keeps what people saved by address. At the
// old one a notice offers to take it to the new one (moving.ts); the new one receives it at #bring (bring.ts).
export const OLD_ADDRESS = 'https://notavia.pages.dev';
export const NEW_ADDRESS = 'https://app.melodraft.com';
/** Item L23c: the conversion service of File > Convert file… (tools/leve/conversao/servico/, item L23b), in the app's
 *  Content-Security-Policy's connect-src (public/_headers). Item L28: the one on the larger server; the one before,
 *  https://converter.melodraft.com, stays up in reserve, and docs/CONVERSOR.md says how to go back to it. */
export const CONVERTER_ADDRESS = 'https://convert.melodraft.com';
/** Item L71: a test site, where something not in the app yet is tried (testSite.ts). */
export const isTestSite = (): boolean => location.hostname.startsWith('teste.');
/** The end of the new address's URL that receives instead of starting the app. */
export const BRING = '#bring';
/** A page that is to receive, not to start the app. */
export const isBringing = (): boolean => location.hash === BRING && location.origin !== OLD_ADDRESS;
/** The suffix of the file that carries the same data (keptData.ts). Not .zip, though it is one: Safari on a Mac unpacks
 *  a .zip as it is downloaded, and nothing is left to open. */
export const KEPT_SUFFIX = 'melodraft';

/** What the two windows say to each other. The new one speaks first (`ready`); the old one answers at once (`coming`)
 *  and then sends the data, the bytes of the file keptData.ts writes; the new one says how it ended. */
export type MoveMessage =
  | { melodraft: 'ready' }
  | { melodraft: 'coming' }
  | { melodraft: 'data'; bytes: ArrayBuffer }
  | { melodraft: 'done' }
  | { melodraft: 'failed' };

/** The message of an event that comes from that window and that exact origin, and is one of the above; else null. */
export function moveMessage(event: MessageEvent, from: Window | null, origin: string): MoveMessage | null {
  if (!from || event.source !== from || event.origin !== origin) return null;
  const data = event.data as { melodraft?: unknown; bytes?: unknown } | null;
  if (typeof data !== 'object' || data === null) return null;
  if (data.melodraft === 'data') return data.bytes instanceof ArrayBuffer ? { melodraft: 'data', bytes: data.bytes } : null;
  if (data.melodraft === 'ready' || data.melodraft === 'coming' || data.melodraft === 'done' || data.melodraft === 'failed') return { melodraft: data.melodraft };
  return null;
}
