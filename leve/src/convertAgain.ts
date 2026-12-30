// File > Convert file… (item L63 of docs/LEVE.md): the conversion service restarts, and what was in its line is gone, since it
// keeps the line, the files and its counts of the day only in its memory. What tells that from the other ends of a conversion,
// and how long the app waits between two tries while the service is away. Plain logic, driven by
// tests/unit/leveConvertAgain.test.ts; convertFile.ts sends the files again (lostThere and send).
import { cameBroken } from './convertRules';

/** The service knows a conversion for this long after it ended (config.mjs's KEEP_JOB_S). */
export const KEPT_MS = 60 * 60_000;

/** The refusals of a line that is long now: everybody sends again when the service comes back. */
export const FULL = new Set(['busy', 'queue_full']);

/** The service itself says that it does not know the conversion, and not a page of what is in front of it while it starts. */
export const unknownThere = async (r: Response): Promise<boolean> =>
  r.status === 404 && ((await r.json().catch(() => null)) as { error?: unknown } | null)?.error === 'not_found';

/** Whether it was not the service that answered a sending: the connection broke (0), or what is in front of it gave a page of
 *  its own while it was starting. The service always says a code when it refuses. */
export const noAnswer = (status: number, error: unknown): boolean => status !== 202 && !cameBroken(status, error) && typeof error !== 'string';

/** How long to wait before the next try, after so many in a row with no answer: 3 seconds, then longer each time, up to 20. */
export const againIn = (misses: number): number => Math.min(20_000, Math.round(3000 * 1.5 ** (Math.max(1, misses) - 1)));
