// File > Convert file… (item L74 of docs/LEVE.md): the sound of a video, taken here, on the device, so that its picture never
// leaves it and what is sent is small. A video of a phone has hundreds of MB, more than a page may hold: only the pieces with
// its sound are read (File.slice), by the file's own tables (MP4, MOV and M4V) or block by block (WEBM), and put as they are
// in a small file with the sound alone. The browser decodes that one, and it goes on as the sound of a tab does
// (tabRecorder.ts): its channels averaged, in a 16-bit WAV file at the highest rate that fits what the service takes.
// An audio file the service does not take goes the same way (item L77): M4A, the same kind of file with no picture, as a
// phone records a voice, and AAC alone (ADTS), whose frames are put in an M4A too.
// Measured in docs/LEVE-REGISTRO.md, L74 and L77. The reading is plain logic, driven by tests/unit/leveVideoSound.test.ts.
import { NotHanded, piece } from './convertRead';
import { QUIET, recordRate, wavFile } from './tabRecorder';

/** Why no sound came of a file: it has none (or only silence), it is longer than one conversion takes, this browser cannot
 *  read it, or not in Apple Lossless (Safari does), or a store locked it. */
export class NoSound extends Error {
  readonly why: 'silent' | 'long' | 'unreadable' | 'lossless' | 'protected';
  readonly seconds: number;
  constructor(why: NoSound['why'], seconds = 0) {
    super(why);
    this.why = why;
    this.seconds = seconds;
  }
}

/** A piece of the video, by its place in it. */
interface Span {
  pos: number;
  length: number;
}
type Part = Uint8Array | Span;

export interface Sound {
  /** a file with the sound alone, still compressed as it was in the video */
  bytes: Uint8Array<ArrayBuffer>;
  seconds: number;
  /** in Apple Lossless, which only Safari decodes */
  lossless?: boolean;
}
interface Going {
  signal?: AbortSignal;
  /** the share of the sound read, 0 to 1 */
  read?(share: number): void;
}

const WAIT_MS = 60_000;
const KiB = 1024;
/** What is read at a time while looking for where the sound is: in a WEBM, whose blocks are gone through one by one, more, for
 *  fewer readings (each takes milliseconds, whatever its size) */
const WINDOW = 64 * KiB;
const WEBM_WINDOW = KiB * KiB;
/** The largest table of contents taken whole (hours of video have a few MB) */
const MOST_TABLE = 64 * KiB * KiB;
/** Pieces of sound this near are read together, with the picture between them; and this many readings at a time */
const NEAR = 16 * KiB;
const AT_ONCE = 8;

/** The file's bytes by their place, a window at a time. */
class Reader {
  private from = 0;
  private held = new Uint8Array(0);
  private readonly file: Blob;
  private readonly window: number;
  private readonly signal?: AbortSignal;
  constructor(file: Blob, window: number, signal?: AbortSignal) {
    this.file = file;
    this.window = window;
    this.signal = signal;
  }
  get size(): number {
    return this.file.size;
  }
  /** `length` bytes from `pos`, or fewer at the end of the file. */
  async at(pos: number, length: number): Promise<Uint8Array> {
    const end = Math.min(this.size, pos + length);
    if (pos < this.from || end > this.from + this.held.length) {
      this.signal?.throwIfAborted();
      this.held = new Uint8Array(await piece(this.file.slice(pos, Math.max(end, Math.min(this.size, pos + this.window))), WAIT_MS));
      this.from = pos;
    }
    return this.held.subarray(pos - this.from, end - this.from);
  }
}

const viewOf = (b: Uint8Array): DataView => new DataView(b.buffer, b.byteOffset, b.byteLength);
const unreadable = (): NoSound => new NoSound('unreadable');

/** The parts one after the other: the ones made here, and the pieces of the video, read now. */
async function assemble(file: Blob, parts: readonly Part[], { signal, read }: Going): Promise<Uint8Array<ArrayBuffer>> {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  // (what is near in the file, and next here, is read together)
  const reads: { pos: number; end: number; to: { at: number; span: Span }[] }[] = [];
  let at = 0;
  for (const part of parts) {
    if (part instanceof Uint8Array) out.set(part, at);
    else if (part.length) {
      if (part.pos + part.length > file.size) throw unreadable();
      const last = reads.at(-1);
      if (last && part.pos >= last.end && part.pos - last.end <= NEAR && part.pos + part.length - last.pos <= KiB * KiB) {
        last.end = part.pos + part.length;
        last.to.push({ at, span: part });
      } else reads.push({ pos: part.pos, end: part.pos + part.length, to: [{ at, span: part }] });
    }
    at += part.length;
  }
  let next = 0;
  let done = 0;
  const work = async () => {
    while (next < reads.length) {
      signal?.throwIfAborted();
      const { pos, end, to } = reads[next++];
      const bytes = new Uint8Array(await piece(file.slice(pos, end), WAIT_MS));
      for (const { at: where, span } of to) out.set(bytes.subarray(span.pos - pos, span.pos - pos + span.length), where);
      done += 1;
      read?.(done / reads.length);
    }
  };
  await Promise.all(Array.from({ length: Math.min(AT_ONCE, reads.length) }, work));
  return out;
}

const joined = (parts: readonly Uint8Array[]): Uint8Array<ArrayBuffer> => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
};

// --- MP4, MOV and M4V (ISO/IEC 14496-12 and the QuickTime File Format)

interface Box {
  type: string;
  /** what is in it, from its own header on */
  all: Uint8Array;
  body: Uint8Array;
}
const name4 = (b: Uint8Array, at: number): string => String.fromCharCode(b[at], b[at + 1], b[at + 2], b[at + 3]);

function boxesIn(b: Uint8Array): Box[] {
  const view = viewOf(b);
  const out: Box[] = [];
  for (let at = 0; at + 8 <= b.length; ) {
    let size = view.getUint32(at);
    let head = 8;
    if (size === 1 && at + 16 <= b.length) {
      size = Number(view.getBigUint64(at + 8));
      head = 16;
    } else if (size === 0) size = b.length - at;
    if (size < head || at + size > b.length) break;
    out.push({ type: name4(b, at + 4), all: b.subarray(at, at + size), body: b.subarray(at + head, at + size) });
    at += size;
  }
  return out;
}
const inside = (b: Uint8Array | undefined, ...path: string[]): Uint8Array | undefined =>
  path.reduce<Uint8Array | undefined>((now, type) => now && boxesIn(now).find((x) => x.type === type)?.body, b);

const words = (values: readonly number[]): Uint8Array => {
  const out = new Uint8Array(values.length * 4);
  const view = viewOf(out);
  values.forEach((v, i) => view.setUint32(i * 4, v));
  return out;
};
const u32 = (...values: number[]): Uint8Array => words(values);
const text = (s: string): Uint8Array => Uint8Array.from(s, (c) => c.charCodeAt(0));
function box(type: string, ...parts: Uint8Array[]): Uint8Array {
  return joined([u32(8 + parts.reduce((n, p) => n + p.length, 0)), text(type), ...parts]);
}

/** The sound's samples: the tables that go with them and where its chunks are in the file. */
interface Samples {
  tables: Uint8Array[];
  chunks: Span[];
  /** in the track's own time; 0 when not said */
  duration: number;
}

/** From the tables of a file written whole: only the places of the chunks change. */
function samplesOf(stbl: Uint8Array, bytesPerFrame: number): Samples {
  const all = boxesIn(stbl);
  const find = (type: string) => all.find((b) => b.type === type);
  const [stts, stsc, stsz] = ['stts', 'stsc', 'stsz'].map(find);
  const offsets = find('stco') ?? find('co64');
  if (!stts || !stsc || !stsz || !offsets) throw unreadable();
  const at = viewOf(offsets.body);
  const wide = offsets.type === 'co64';
  const count = at.getUint32(4);
  const map = viewOf(stsc.body);
  const sizes = viewOf(stsz.body);
  // (a frame of sound that is not compressed is of one size, which QuickTime writes as 1)
  const same = bytesPerFrame || sizes.getUint32(4);
  const runs = map.getUint32(4);
  const chunks: Span[] = [];
  let sample = 0;
  for (let run = 0, i = 0; i < count; i += 1) {
    while (run + 1 < runs && i + 1 >= map.getUint32(8 + (run + 1) * 12)) run += 1;
    const many = map.getUint32(12 + run * 12);
    let length = same * many;
    if (!same) for (let s = 0; s < many; s += 1) length += sizes.getUint32(12 + (sample + s) * 4);
    sample += many;
    chunks.push({ pos: wide ? Number(at.getBigUint64(8 + i * 8)) : at.getUint32(8 + i * 4), length });
  }
  const times = viewOf(stts.body);
  let duration = 0;
  for (let i = 0; i < times.getUint32(4); i += 1) duration += times.getUint32(8 + i * 8) * times.getUint32(12 + i * 8);
  return { tables: [stts.all, stsc.all, stsz.all], chunks, duration };
}

/** From the fragments of one written as it went (a browser's recording, a live one): the tables are made here. */
function samplesIn(fragments: { pos: number; body: Uint8Array }[], track: number, trex: Uint8Array | undefined): Samples {
  const chunks: Span[] = [];
  const counts: number[] = [];
  const sizes: number[] = [];
  const times: [number, number][] = [];
  const given = trex && viewOf(trex);
  let duration = 0;
  for (const { pos, body } of fragments) {
    for (const traf of boxesIn(body).filter((b) => b.type === 'traf')) {
      const parts = boxesIn(traf.body);
      const head = parts.find((b) => b.type === 'tfhd');
      if (!head || viewOf(head.body).getUint32(4) !== track) continue;
      const h = viewOf(head.body);
      const flags = h.getUint32(0) & 0xffffff;
      let at = 8;
      const take = (flag: number, bytes: number): number | undefined => {
        if (!(flags & flag)) return undefined;
        at += bytes;
        return bytes === 8 ? Number(h.getBigUint64(at - 8)) : h.getUint32(at - 4);
      };
      const base = take(1, 8) ?? pos;
      take(2, 4);
      const each = take(8, 4) ?? given?.getUint32(12) ?? 0;
      const size = take(16, 4) ?? given?.getUint32(16) ?? 0;
      let from = base;
      for (const trun of parts.filter((b) => b.type === 'trun')) {
        const r = viewOf(trun.body);
        const has = r.getUint32(0) & 0xffffff;
        const count = r.getUint32(4);
        let i = 8;
        if (has & 1) {
          from = base + r.getInt32(i);
          i += 4;
        }
        if (has & 4) i += 4;
        let length = 0;
        for (let s = 0; s < count; s += 1) {
          const lasts = has & 0x100 ? r.getUint32(i) : each;
          if (has & 0x100) i += 4;
          const bytes = has & 0x200 ? r.getUint32(i) : size;
          if (has & 0x200) i += 4;
          if (has & 0x400) i += 4;
          if (has & 0x800) i += 4;
          sizes.push(bytes);
          length += bytes;
          duration += lasts;
          const last = times.at(-1);
          if (last?.[1] === lasts) last[0] += 1;
          else times.push([1, lasts]);
        }
        if (count) {
          chunks.push({ pos: from, length });
          counts.push(count);
        }
        from += length;
      }
    }
  }
  const tables = [
    box('stts', u32(0, times.length), words(times.flat())),
    box('stsc', u32(0, counts.length), words(counts.flatMap((n, i) => [i + 1, n, 1]))),
    box('stsz', u32(0, 0, sizes.length), words(sizes)),
  ];
  return { tables, chunks, duration };
}

/** How the sound is written (the track's stsd entry). AAC as MP4 says it, also from QuickTime, which keeps the same words in
 *  a box of its own; any other as it came. */
function entryOf(entry: Box): Uint8Array {
  if (entry.type === 'mp4a') {
    const version = viewOf(entry.body).getUint16(8);
    const more = entry.body.subarray(version === 1 ? 44 : 28);
    const esds = boxesIn(more).find((b) => b.type === 'esds') ?? boxesIn(inside(more, 'wave') ?? new Uint8Array(0)).find((b) => b.type === 'esds');
    if (esds && version < 2) return box('mp4a', u32(0, 1, 0, 0), entry.body.slice(16, 18), text('\0\x10'), u32(0), entry.body.slice(24, 28), esds.all);
  }
  return entry.all;
}

/** The start of a file of the sound alone, and its end with these tables; the samples go between them. */
function m4aOf(track: { entry: Uint8Array; tables: Uint8Array[]; chunks: Span[]; duration: number; scale: number; movieScale: number; seconds: number; edits?: Uint8Array }): Part[] {
  const { entry, tables, chunks, duration, scale, movieScale, seconds, edits } = track;
  const start = box('ftyp', text('M4A \0\0\0\0M4A mp42isom'));
  let at = start.length + 8;
  const places = chunks.map(({ length }) => (at += length) - length);
  const straight = [0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000];
  const end = box(
    'moov',
    box('mvhd', u32(0, 0, 0, movieScale, Math.round(seconds * movieScale), 0x10000, 0x1000000, 0, 0, ...straight, 0, 0, 0, 0, 0, 0, 2)),
    box(
      'trak',
      box('tkhd', u32(7, 0, 0, 1, 0, Math.round(seconds * movieScale), 0, 0, 0, 0x1000000, ...straight, 0, 0)),
      ...(edits ? [edits] : []),
      box(
        'mdia',
        box('mdhd', u32(0, 0, 0, scale, duration, 0x55c40000)),
        box('hdlr', u32(0, 0), text('soun'), u32(0, 0, 0), text('\0')),
        box('minf', box('smhd', u32(0, 0)), box('dinf', box('dref', u32(0, 1), box('url ', u32(1)))), box('stbl', box('stsd', u32(0, 1), entry), ...tables, box('stco', u32(0, places.length), words(places)))),
      ),
    ),
  );
  return [start, u32(at - start.length), text('mdat'), ...chunks, end];
}

async function fromMp4(file: Blob, longest: number, going: Going): Promise<Sound> {
  const reader = new Reader(file, WINDOW, going.signal);
  let moov: Uint8Array | undefined;
  const fragments: { pos: number; body: Uint8Array }[] = [];
  for (let pos = 0; pos + 8 <= file.size; ) {
    const head = await reader.at(pos, 16);
    const view = viewOf(head);
    const type = name4(head, 4);
    let size = view.getUint32(0);
    if (size === 1 && head.length === 16) size = Number(view.getBigUint64(8));
    else if (size === 0) size = file.size - pos;
    // (cut short, or not one of these after all)
    if (size < 8) throw unreadable();
    if (type === 'moov' || type === 'moof') {
      if (size > MOST_TABLE || pos + size > file.size) throw unreadable();
      const body = (await reader.at(pos, size)).slice(8);
      if (type === 'moof') fragments.push({ pos, body });
      else {
        moov = body;
        if (!inside(moov, 'mvex')) break;
      }
    }
    pos += size;
  }
  const movie = inside(moov, 'mvhd');
  if (!moov || !movie) throw unreadable();
  const tracks = boxesIn(moov)
    .filter((b) => b.type === 'trak')
    .flatMap(({ body }) => {
      const handler = inside(body, 'mdia', 'hdlr');
      if (!handler || name4(handler, 8) !== 'soun') return [];
      const entry = boxesIn((inside(body, 'mdia', 'minf', 'stbl', 'stsd') ?? new Uint8Array(0)).subarray(8))[0];
      const head = inside(body, 'tkhd');
      const media = inside(body, 'mdia', 'mdhd');
      return entry && head && media ? [{ body, entry, head, media }] : [];
    });
  // (a phone may write its sound twice, for every player and in a kind of its own: the first is the one that is on)
  const track = tracks.find((t) => t.head[3] & 1 && t.entry.type !== 'apac') ?? tracks.find((t) => t.entry.type !== 'apac') ?? tracks[0];
  if (!track) throw new NoSound('silent');
  const { body, entry, head, media } = track;
  // (bought from a store that locks what it sells, or encrypted in the common way)
  if (['drms', 'enca'].includes(entry.type)) throw new NoSound('protected');
  const scale = viewOf(media).getUint32(media[0] === 1 ? 20 : 12);
  const movieScale = viewOf(movie).getUint32(movie[0] === 1 ? 20 : 12);
  const id = viewOf(head).getUint32(head[0] === 1 ? 20 : 12);
  const kept = head[0] === 1 ? Number(viewOf(head).getBigUint64(28)) : viewOf(head).getUint32(20);
  // (16-bit sound that is not compressed, as some cameras write it: a WAV file, which every browser reads)
  const pcm = entry.type === 'sowt' || (entry.type === 'twos' && viewOf(entry.body).getUint16(18) === 16);
  const channels = viewOf(entry.body).getUint16(16);
  const trex = fragments.length ? boxesIn(inside(moov, 'mvex') ?? new Uint8Array(0)).find((b) => b.type === 'trex' && viewOf(b.body).getUint32(4) === id)?.body : undefined;
  const samples = fragments.length ? samplesIn(fragments, id, trex) : samplesOf(inside(body, 'mdia', 'minf', 'stbl')!, pcm ? channels * 2 : 0);
  if (!scale || !movieScale || !samples.chunks.length) throw new NoSound('silent');
  // (a video that was trimmed may keep more than it plays)
  const seconds = !fragments.length && kept && kept !== 0xffffffff ? Math.min(kept / movieScale, samples.duration / scale) : samples.duration / scale;
  if (seconds > longest) throw new NoSound('long', seconds);
  if (pcm) {
    const data = await assemble(file, samples.chunks, going);
    if (entry.type === 'twos') for (let i = 0; i + 1 < data.length; i += 2) [data[i], data[i + 1]] = [data[i + 1], data[i]];
    const wav = wavFile(new Int16Array(data.buffer, 0, data.length >> 1), scale);
    const said = new DataView(wav.buffer);
    said.setUint16(22, channels, true);
    said.setUint32(28, scale * channels * 2, true);
    said.setUint16(32, channels * 2, true);
    return { bytes: wav, seconds };
  }
  const edits = boxesIn(body).find((b) => b.type === 'edts')?.all;
  const parts = m4aOf({ ...samples, entry: entryOf(entry), scale, movieScale, seconds, edits });
  return { bytes: await assemble(file, parts, going), seconds, lossless: entry.type === 'alac' };
}

// --- AAC alone (item L77): frames one after the other, each with a header of its own (ADTS: ISO/IEC 13818-7, 6.2)

const AAC_RATES = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350];
const AAC_FRAME = 1024;
/** Whether these bytes begin a frame, or the tag some programs write before it (ID3). */
const isAac = (b: Uint8Array): boolean => b.length >= 10 && ((b[0] === 0xff && (b[1] & 0xf6) === 0xf0) || name4(b, 0).startsWith('ID3'));

async function fromAac(file: Blob, longest: number, going: Going): Promise<Sound> {
  const reader = new Reader(file, WEBM_WINDOW, going.signal);
  const chunks: Span[] = [];
  let kind = -1;
  for (let pos = 0; pos + 10 <= file.size; ) {
    const b = await reader.at(pos, 10);
    const tag = name4(b, 0);
    // (a tag, at the start or between the pieces of a broadcast; and the ones that end a file)
    if (tag.startsWith('ID3')) {
      pos += 10 + b[6] * 0x200000 + b[7] * 0x4000 + b[8] * 0x80 + b[9];
      continue;
    }
    if (chunks.length && (tag.startsWith('TAG') || tag === 'APET')) break;
    const head = b[1] & 1 ? 7 : 9;
    const length = (b[3] & 3) * 0x800 + b[4] * 8 + (b[5] >> 5);
    // (what kind of AAC, its rate and its channels: the same from the first frame to the last, and one block in each)
    const same = b[2] * 4 + (b[3] >> 6);
    if (!isAac(b) || length <= head || b[6] & 3 || (kind >= 0 && same !== kind)) throw unreadable();
    kind = same;
    // (cut at its end: what came before it is whole)
    if (pos + length > file.size) break;
    chunks.push({ pos: pos + head, length: length - head });
    pos += length;
    if ((chunks.length * AAC_FRAME) / (AAC_RATES[(kind >> 4) & 15] ?? 1) > longest) {
      // (as long as all of it would be, by what was read)
      throw new NoSound('long', ((chunks.length * AAC_FRAME) / AAC_RATES[(kind >> 4) & 15]) * (file.size / pos));
    }
  }
  const rate = AAC_RATES[(kind >> 4) & 15];
  const channels = kind & 7;
  if (!chunks.length || !rate || !channels) throw unreadable();
  const said = ((kind >> 8) + 1) * 0x800 + ((kind >> 4) & 15) * 0x80 + channels * 8;
  const about = Uint8Array.of(3, 25, 0, 1, 0, 4, 17, 0x40, 0x15, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 5, 2, said >> 8, said & 255, 6, 1, 2);
  const duration = chunks.length * AAC_FRAME;
  const seconds = duration / rate;
  const entry = box('mp4a', u32(0, 1, 0, 0), Uint8Array.of(0, channels === 7 ? 8 : channels, 0, 16), u32(0, rate * 0x10000), box('esds', u32(0), about));
  const tables = [box('stts', u32(0, 1, chunks.length, AAC_FRAME)), box('stsc', u32(0, 1, 1, 1, 1)), box('stsz', u32(0, 0, chunks.length), words(chunks.map((c) => c.length)))];
  return { bytes: await assemble(file, m4aOf({ entry, tables, chunks, duration, scale: rate, movieScale: rate, seconds }), going), seconds };
}

// --- WEBM (Matroska: RFC 9559)

const EBML = 0x1a45dfa3;
const SEGMENT = 0x18538067;
const CLUSTER = 0x1f43b675;

interface Element {
  id: number;
  /** its header's bytes, and what follows them; not known of one written as it went */
  head: number;
  size: number;
}
function elementAt(b: Uint8Array): Element | null {
  if (!b.length || !b[0]) return null;
  const idBytes = Math.clz32(b[0]) - 23;
  const first = b[idBytes];
  if (idBytes > 4 || !first) return null;
  const sizeBytes = Math.clz32(first) - 23;
  if (b.length < idBytes + sizeBytes) return null;
  let id = 0;
  for (let i = 0; i < idBytes; i += 1) id = id * 256 + b[i];
  let size = first & (0xff >> sizeBytes);
  let whole = size === 0xff >> sizeBytes;
  for (let i = 1; i < sizeBytes; i += 1) {
    size = size * 256 + b[idBytes + i];
    whole &&= b[idBytes + i] === 0xff;
  }
  return { id, head: idBytes + sizeBytes, size: whole ? Infinity : size };
}
function elementsIn(b: Uint8Array): { id: number; all: Uint8Array; body: Uint8Array }[] {
  const out: { id: number; all: Uint8Array; body: Uint8Array }[] = [];
  for (let at = 0; at < b.length; ) {
    const e = elementAt(b.subarray(at));
    if (!e || at + e.head + e.size > b.length) break;
    out.push({ id: e.id, all: b.subarray(at, at + e.head + e.size), body: b.subarray(at + e.head, at + e.head + e.size) });
    at += e.head + e.size;
  }
  return out;
}
const whole = (b: Uint8Array = new Uint8Array(0)): number => b.reduce((n, v) => n * 256 + v, 0);
/** The number of a block's track, and the bytes it takes. */
const trackOf = (b: Uint8Array): { track: number; bytes: number } => {
  const bytes = b.length && b[0] ? Math.clz32(b[0]) - 23 : 1;
  return { track: whole(b.subarray(0, bytes)) - 2 ** (7 * bytes), bytes };
};
const idOf = (id: number): Uint8Array => u32(id).slice(Math.clz32(id) >> 3);
const headOf = (id: number, size: number): Uint8Array => joined([idOf(id), u32(0x01000000 + Math.floor(size / 2 ** 32), size % 2 ** 32)]);
const element = (id: number, ...parts: Uint8Array[]): Uint8Array => joined([headOf(id, parts.reduce((n, p) => n + p.length, 0)), ...parts]);
const wide = (n: number): Uint8Array => u32(Math.floor(n / 2 ** 32), n % 2 ** 32);

async function fromWebm(file: Blob, longest: number, going: Going): Promise<Sound> {
  const reader = new Reader(file, WEBM_WINDOW, going.signal);
  let start: Uint8Array | undefined;
  let sound: { entry: Uint8Array; track: number } | undefined;
  let scale = 1_000_000;
  let said = 0;
  const clusters: { time: number; blocks: Span[] }[] = [];
  let ends = 0;
  // (the segment and its clusters are gone into, whether they say where they end or not; the rest is passed over)
  for (let pos = 0; pos < file.size; ) {
    const e = elementAt(await reader.at(pos, 12));
    if (!e) {
      // (cut at its end: what came before it is whole)
      if (clusters.length) break;
      throw unreadable();
    }
    const from = pos + e.head;
    if (e.id === SEGMENT || e.id === CLUSTER) {
      if (e.id === CLUSTER && !sound) throw new NoSound('silent');
      if (e.id === CLUSTER) clusters.push({ time: 0, blocks: [] });
      pos = from;
      continue;
    }
    if (e.size === Infinity || from + e.size > file.size) break;
    if (e.id === EBML) start = (await reader.at(pos, e.head + e.size)).slice();
    else if (e.id === 0x1549a966 && e.size < MOST_TABLE) {
      const info = elementsIn((await reader.at(from, e.size)).slice());
      scale = whole(info.find((x) => x.id === 0x2ad7b1)?.body) || scale;
      const length = info.find((x) => x.id === 0x4489)?.body;
      if (length) said = length.length === 4 ? viewOf(length).getFloat32(0) : length.length === 8 ? viewOf(length).getFloat64(0) : 0;
      if ((said * scale) / 1e9 > longest) throw new NoSound('long', (said * scale) / 1e9);
    } else if (e.id === 0x1654ae6b && e.size < MOST_TABLE) {
      for (const { id, all, body } of elementsIn((await reader.at(from, e.size)).slice())) {
        if (id !== 0xae || sound) continue;
        const track = elementsIn(body);
        if (whole(track.find((x) => x.id === 0x83)?.body) === 2) sound = { entry: all, track: whole(track.find((x) => x.id === 0xd7)?.body) };
      }
    } else if (clusters.length && e.id === 0xe7) clusters.at(-1)!.time = whole(await reader.at(from, e.size));
    else if (clusters.length && (e.id === 0xa3 || e.id === 0xa0)) {
      // (a block, alone or in a group with how long it lasts)
      let block = from;
      while (e.id === 0xa0 && block < from + e.size) {
        const child = elementAt(await reader.at(block, 12));
        if (!child) throw unreadable();
        block += child.head;
        if (child.id === 0xa1) break;
        block += child.size;
      }
      const head = await reader.at(block, 12);
      const { track, bytes } = trackOf(head);
      if (track === sound?.track) {
        clusters.at(-1)!.blocks.push({ pos, length: e.head + e.size });
        ends = Math.max(ends, clusters.at(-1)!.time + viewOf(head).getInt16(bytes));
        if ((ends * scale) / 1e9 > longest) throw new NoSound('long', (ends * scale) / 1e9);
      }
    }
    pos = from + e.size;
  }
  if (!start) throw unreadable();
  const full = clusters.filter((c) => c.blocks.length);
  if (!sound || !full.length) throw new NoSound('silent');
  const lasts = new Uint8Array(8);
  viewOf(lasts).setFloat64(0, ends + 20e6 / scale);
  const parts: Part[] = [element(0x1549a966, element(0x2ad7b1, wide(scale)), element(0x4489, lasts), element(0x4d80, text('Melodraft')), element(0x5741, text('Melodraft'))), element(0x1654ae6b, sound.entry)];
  for (const { time, blocks } of full) {
    const at = element(0xe7, wide(time));
    parts.push(headOf(CLUSTER, at.length + blocks.reduce((n, b) => n + b.length, 0)), at, ...blocks);
  }
  const size = parts.reduce((n, p) => n + p.length, 0);
  return { bytes: await assemble(file, [start, headOf(SEGMENT, size), ...parts], going), seconds: (ends * scale) / 1e9 };
}

/** The sound of a video, an M4A or an AAC as it is in it, in a small file of its own. */
export async function soundOf(file: Blob, longest: number, going: Going = {}): Promise<Sound> {
  if (!file.size) throw new NotHanded('empty');
  const start = new Uint8Array(await piece(file.slice(0, 12), WAIT_MS));
  try {
    if (start.length > 8 && ['ftyp', 'moov', 'mdat', 'wide', 'free', 'skip'].includes(name4(start, 4))) return await fromMp4(file, longest, going);
    if (start.length > 8 && viewOf(start).getUint32(0) === EBML) return await fromWebm(file, longest, going);
    if (isAac(start)) return await fromAac(file, longest, going);
  } catch (error) {
    // (tables that point outside themselves)
    throw error instanceof RangeError ? unreadable() : error;
  }
  throw unreadable();
}

/** The channels averaged in 16 bits, to `most` samples, a piece at a time so that the page goes on answering; and the
 *  loudest of them. */
async function monoOf(audio: AudioBuffer, most: number, signal?: AbortSignal): Promise<{ samples: Int16Array; peak: number }> {
  const channels = Array.from({ length: audio.numberOfChannels }, (_, c) => audio.getChannelData(c));
  const samples = new Int16Array(Math.min(audio.length, most));
  let peak = 0;
  for (let at = 0; at < samples.length; ) {
    const end = Math.min(samples.length, at + 1_000_000);
    for (; at < end; at += 1) {
      let v = 0;
      for (const channel of channels) v += channel[at];
      v = Math.max(-1, Math.min(1, v / channels.length));
      if (Math.abs(v) > peak) peak = Math.abs(v);
      samples[at] = Math.round(v < 0 ? v * 0x8000 : v * 0x7fff);
    }
    await new Promise((next) => setTimeout(next));
    signal?.throwIfAborted();
  }
  return { samples, peak };
}

/** The sound of one of those files as the WAV file that is converted. NoSound says why there is none; NotHanded, that the device did not
 *  give the file; and an AbortError, that it was stopped. */
export async function wavOfSound(file: File, { maxBytes, maxSeconds }: { maxBytes: number; maxSeconds: number }, going: Going = {}): Promise<Uint8Array<ArrayBuffer>> {
  // (a video of the longest time ends a moment after it: what is over is left out)
  const { bytes, seconds, lossless } = await soundOf(file, maxSeconds + 1, going);
  const rate = recordRate(maxBytes, Math.min(maxSeconds, seconds + 1));
  let audio: AudioBuffer;
  try {
    audio = await new OfflineAudioContext(1, 1, rate).decodeAudioData(bytes.buffer);
  } catch {
    throw lossless ? new NoSound('lossless') : unreadable();
  }
  going.signal?.throwIfAborted();
  // (and what a trimmed video still keeps after its end, where the browser gives it)
  const { samples, peak } = await monoOf(audio, Math.floor(Math.min(maxSeconds, seconds + 0.1) * rate), going.signal);
  if (peak < QUIET) throw new NoSound('silent');
  return wavFile(samples, rate);
}
