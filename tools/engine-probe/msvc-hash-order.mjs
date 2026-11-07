// The order in which the real app (built with MSVC) lists tracks in audiosettings.json comes from
// std::unordered_map and std::unordered_set, which iterate in an order set by the hash and by how
// MSVC's containers insert and rehash. This simulates that, for checking against the real app's files.
// Usage: node tools/engine-probe/msvc-hash-order.mjs <partId>/<instrumentId> ...   (in insertion order)
const MASK = (1n << 64n) - 1n;
const fnv1a = (bytes) => {
  let h = 14695981039346656037n;
  for (const b of bytes) h = ((h ^ BigInt(b)) * 1099511628211n) & MASK;
  return h;
};
const intBytes = (n) => { const b = Buffer.alloc(4); b.writeInt32LE(n | 0); return [...b]; };
const u16Bytes = (s) => [...Buffer.from(s, 'utf16le')];
// std::hash<InstrumentTrackId>: hash<int>(partId) ^ (hash<String>(instrumentId) << 1), with MSVC's
// FNV-1a for both (String hashes as std::u16string).
export const trackHash = (partId, instrumentId) => (fnv1a(intBytes(Number(partId))) ^ (fnv1a(u16Bytes(instrumentId)) << 1n)) & MASK;

// MSVC's _Hash: one list, and per bucket the first and last node of its run in that list. A new key
// in an empty bucket goes to the end of the list; in a bucket with keys, before the first of them.
// Before an insert that would pass a load factor of 1, the buckets grow 8 times (2 times from 512),
// and the rehash keeps the list order but moves each key next to the earlier keys of its bucket.
export class MsvcHashOrder {
  constructor(buckets = 8) { this.buckets = buckets; this.list = []; }
  bucketOf(key) { return Number(key.hash & BigInt(this.buckets - 1)); }
  rehash(buckets) {
    this.buckets = buckets;
    const out = [];
    for (const key of this.list) {
      const b = this.bucketOf(key);
      let last = -1;
      for (let i = 0; i < out.length; i++) if (this.bucketOf(out[i]) === b) last = i;
      if (last < 0) out.push(key); else out.splice(last + 1, 0, key);
    }
    this.list = out;
  }
  reserve(n) {
    let want = 8;
    while (want < n) want *= 2;
    if (want > this.buckets) this.rehash(want);
  }
  insert(key) {
    if (this.list.some((k) => k.id === key.id)) return;
    if (this.list.length + 1 > this.buckets) this.rehash(this.buckets < 512 ? this.buckets * 8 : this.buckets * 2);
    const b = this.bucketOf(key);
    const first = this.list.findIndex((k) => this.bucketOf(k) === b);
    if (first < 0) this.list.push(key); else this.list.splice(first, 0, key);
  }
  // An erase takes the key out of the list (and out of its bucket's run); the buckets never shrink.
  erase(id) { this.list = this.list.filter((k) => k.id !== id); }
  ids() { return this.list.map((k) => k.id); }
}

export const key = (id) => {
  const [partId, ...rest] = id.split('/');
  return { id, hash: trackHash(partId, rest.join('/')) };
};

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}` || process.argv[1]?.endsWith('msvc-hash-order.mjs')) {
  const ids = process.argv.slice(2);
  if (ids.length) {
    const order = new MsvcHashOrder();
    for (const id of ids) {
      const k = key(id);
      order.insert(k);
      console.log(`${id}: hash ${k.hash.toString(16)} bucket(8) ${Number(k.hash & 7n)}`);
    }
    console.log(`iteration order: ${order.ids().join(' ')}`);
  }
}
