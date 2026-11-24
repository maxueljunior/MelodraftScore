// The version of MuseScore's file format a score was saved in (item L6k of docs/LEVE.md). The desktop app treats a
// score saved before MuseScore 4 as imported, and File > Save asks where instead of writing over it
// (NotationProject::load: treatAsImported for mscVersion() < 400); the page reads the version from the file it
// opened, without the engine. Part of saving.ts's download. The worker reads the names in a .mscz with it too
// (item L2p).

/** MasterScore::mscVersion of a score file: 302, 420, 470..., from the version of its root tag ("4.70": 4 × 100 +
 *  70, as MuseScore reads it); in a .mscz, of the .mscx at the top of the zip. 0 when it cannot be read. */
export async function mscVersionOf(bytes: Uint8Array, name: string): Promise<number> {
  const main = /\.mscz$/i.test(name) ? await mainOfZip(bytes) : bytes;
  const found = main && /<museScore\b[^>]*?\bversion="(\d+)\.(\d+)"/.exec(new TextDecoder().decode(main.subarray(0, 4096)));
  return found ? Number(found[1]) * 100 + Number(found[2]) : 0;
}

/** MasterScore::name() of the score opened as `name` (NotationProject::displayName, item L6l4), with `bytes` its file
 *  now (`bytesName` that file's name): the name with its suffix while the score is taken as imported (another format,
 *  a backup, or saved before MuseScore 4, until it is saved here: isNewlyCreated), or when it is not a .mscz. */
export async function displayNameOf(name: string, bytes: Uint8Array, bytesName: string): Promise<string> {
  const suffix = /\.([^./\\]+)$/.exec(name)?.[1].toLowerCase() ?? '';
  const museScore = suffix === 'mscz' || suffix === 'mscx' || suffix === 'mscs';
  if (!museScore || (await mscVersionOf(bytes, bytesName)) < 400) return name;
  return suffix === 'mscz' ? name.slice(0, -suffix.length - 1) : name;
}

interface ZipEntry {
  name: string;
  /** How it is stored: 0 as it is, 8 deflated. */
  method: number;
  /** Its size in the zip. */
  size: number;
  /** Where its local header is. */
  local: number;
}

/** The entries of a zip's central directory, in its order; none when it is not a zip. */
export function zipEntries(zip: Uint8Array): ZipEntry[] {
  const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  // The end of the central directory: its signature, searched from the end (after it, at most a comment).
  let end = zip.length - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end -= 1;
  if (end < 0) return [];
  const entries: ZipEntry[] = [];
  let at = view.getUint32(end + 16, true);
  for (let left = view.getUint16(end + 10, true); left > 0 && at + 46 <= zip.length && view.getUint32(at, true) === 0x02014b50; left -= 1) {
    const nameLength = view.getUint16(at + 28, true);
    entries.push({
      name: new TextDecoder().decode(zip.subarray(at + 46, at + 46 + nameLength)),
      method: view.getUint16(at + 10, true),
      size: view.getUint32(at + 20, true),
      local: view.getUint32(at + 42, true),
    });
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  }
  return entries;
}

/** The first .mscx at the top of a zip (where MuseScore writes the score's own file), unpacked; null if none. */
async function mainOfZip(zip: Uint8Array): Promise<Uint8Array | null> {
  const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  for (const { name, method, size, local } of zipEntries(zip)) {
    if (name.includes('/') || !/\.mscx$/i.test(name) || local + 30 > zip.length) continue;
    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    const data = zip.subarray(start, start + size);
    if (method === 0) return data;
    if (method !== 8) return null;
    try {
      const stream = new Blob([data as Uint8Array<ArrayBuffer>]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      return new Uint8Array(await new Response(stream).arrayBuffer());
    } catch {
      return null;
    }
  }
  return null;
}
