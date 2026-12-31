// File > Convert file… (item L43d of docs/LEVE.md): the files read before they are sent. A browser does not say when it cannot
// give a file whole: WebKit sends one that changed after it was chosen as it is now, cut or with other bytes, in a form that
// looks right, while reading it here fails. So every file is read to its end first, a piece at a time, and nothing goes out of
// one the device does not hand over (one still in iCloud, moved or changed). Up to KEEP bytes, what goes is the copy read, and
// no longer the file on the disk; a larger one is only checked and goes from the disk as before, since a copy costs WebKit up to
// six times its size while it is sent (docs/LEVE-REGISTRO.md, L43d). Plain logic, driven by tests/unit/leveConvertRead.test.ts.

const MiB = 1024 * 1024;
const PIECE = 4 * MiB;
/** The most that is copied, of all the files of a conversion together. */
const KEEP = 16 * MiB;
/** The longest wait for one piece: a file that a cloud is still bringing must not hold the screen for good. */
const WAIT_MS = 60_000;

/** The device did not hand a file over. */
export class NotHanded extends Error {}

/** One piece of a file, whole; NotHanded when it does not come in time. */
export async function piece(part: Blob, waitMs: number): Promise<ArrayBuffer> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, fail) => (timer = setTimeout(() => fail(new NotHanded('late')), waitMs)));
  try {
    const bytes = await Promise.race([part.arrayBuffer(), late]);
    if (bytes.byteLength !== part.size) throw new NotHanded('short');
    return bytes;
  } catch (error) {
    throw error instanceof NotHanded ? error : new NotHanded(String(error));
  } finally {
    clearTimeout(timer);
  }
}

/** Whether the files can be read at all, by their first byte: a file of nothing is one the device has not brought. */
export const stillThere = (files: readonly File[], waitMs = WAIT_MS): Promise<boolean> =>
  Promise.all(files.map((f) => (f.size > 0 ? piece(f.slice(0, 1), waitMs) : Promise.reject(new NotHanded('empty'))))).then(
    () => true,
    () => false,
  );

/** The files to send, read whole: copies up to `keep` bytes in all, and the others themselves. NotHanded when one cannot be. */
export async function readToSend(files: readonly File[], { keep = KEEP, size = PIECE, waitMs = WAIT_MS } = {}): Promise<File[]> {
  const out: File[] = [];
  let kept = 0;
  for (const file of files) {
    const copy = kept + file.size <= keep;
    if (copy) kept += file.size;
    const pieces: Blob[] = [];
    for (let at = 0; at < file.size; at += size) {
      const bytes = await piece(file.slice(at, Math.min(file.size, at + size)), waitMs);
      if (copy) pieces.push(new Blob([bytes]));
    }
    out.push(copy ? new File(pieces, file.name, { type: file.type }) : file);
  }
  return out;
}
