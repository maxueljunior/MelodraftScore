// Item L28 of docs/LEVE.md: the number this device sends with a file to be converted, so that the service's limits count each
// person, and not a whole class on one Wi-Fi (tools/leve/conversao/servico/queue.mjs). It is random, says nothing of who
// uses it, and is made anew each day (UTC, as the service counts), so it does not follow anybody from one day to the next.
export const DEVICE_STORE = 'leve.deviceOfDay';

let inMemory = '';

export function deviceOfDay(now = new Date()): string {
  const day = now.toISOString().slice(0, 10);
  const today = (text: string | null) => (text?.startsWith(`${day} `) ? text.slice(11) : '');
  let kept = '';
  try {
    kept = today(localStorage.getItem(DEVICE_STORE));
  } catch {
    // (no storage: it lasts while the page does)
  }
  kept ||= today(inMemory);
  if (/^[\w-]{22}$/.test(kept)) return kept;
  const made = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  inMemory = `${day} ${made}`;
  try {
    localStorage.setItem(DEVICE_STORE, inMemory);
  } catch {
    // (as above)
  }
  return made;
}
