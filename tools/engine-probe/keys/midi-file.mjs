// A small Standard MIDI File reader (item 2e4b of docs/PARIDADE.md): the notes of the real app's MIDI export
// (MuseScore4.exe -o x.mid), to compare with what the web's MIDI output sends while playing.
// readMidiNotes(bytes) -> { format, division, tracks: [[{ ms, tick, channel, pitch, velocity, off }]] } (note ons only, with
// the time of their note off in "off"), the times in ms from the tempo map (FF 51; 120 bpm until the first one).
// Usage as a script: node tools/engine-probe/keys/midi-file.mjs <file.mid>
import { readFileSync } from 'node:fs';

export function readMidiNotes(bytes) {
  const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let pos = 0;
  const u32 = () => { const v = (data[pos] << 24 | data[pos + 1] << 16 | data[pos + 2] << 8 | data[pos + 3]) >>> 0; pos += 4; return v; };
  const u16 = () => { const v = data[pos] << 8 | data[pos + 1]; pos += 2; return v; };
  const tag = () => { const t = String.fromCharCode(...data.subarray(pos, pos + 4)); pos += 4; return t; };
  const vlq = () => { let v = 0; for (;;) { const b = data[pos++]; v = (v << 7) | (b & 0x7F); if (!(b & 0x80)) return v; } };

  if (tag() !== 'MThd') throw new Error('not a MIDI file');
  const headerLength = u32();
  const format = u16();
  const count = u16();
  const division = u16();
  pos = 8 + headerLength;

  const raw = [];
  const tempos = [];
  for (let t = 0; t < count && pos < data.length; t++) {
    const kind = tag();
    const length = u32();
    const end = pos + length;
    if (kind !== 'MTrk') { pos = end; continue; }
    let tick = 0;
    let running = 0;
    const events = [];
    while (pos < end) {
      tick += vlq();
      let status = data[pos];
      if (status & 0x80) pos++; else status = running;
      if (status === 0xFF) {
        const type = data[pos++];
        const len = vlq();
        if (type === 0x51 && len === 3) tempos.push({ tick, usPerQuarter: data[pos] << 16 | data[pos + 1] << 8 | data[pos + 2] });
        pos += len;
      } else if (status === 0xF0 || status === 0xF7) {
        pos += vlq();
      } else {
        running = status;
        const kindNibble = status & 0xF0;
        const d1 = data[pos++];
        const d2 = kindNibble === 0xC0 || kindNibble === 0xD0 ? 0 : data[pos++];
        events.push({ tick, status, d1, d2 });
      }
    }
    pos = end;
    raw.push(events);
  }

  tempos.sort((a, b) => a.tick - b.tick);
  const toMs = (tick) => {
    let ms = 0;
    let lastTick = 0;
    let us = 500000;
    for (const tempo of tempos) {
      if (tempo.tick > tick) break;
      ms += ((tempo.tick - lastTick) * us) / division / 1000;
      lastTick = tempo.tick;
      us = tempo.usPerQuarter;
    }
    return ms + ((tick - lastTick) * us) / division / 1000;
  };

  const tracks = raw.map((events) => {
    const notes = [];
    const open = new Map();
    for (const e of events) {
      const kind = e.status & 0xF0;
      const channel = e.status & 0x0F;
      const key = `${channel}:${e.d1}`;
      if (kind === 0x90 && e.d2 > 0) {
        const note = { ms: toMs(e.tick), tick: e.tick, channel, pitch: e.d1, velocity: e.d2, off: null };
        notes.push(note);
        if (!open.has(key)) open.set(key, []);
        open.get(key).push(note);
      } else if (kind === 0x80 || (kind === 0x90 && e.d2 === 0)) {
        const waiting = open.get(key);
        const note = waiting && waiting.shift();
        if (note) note.off = toMs(e.tick);
      }
    }
    return notes;
  }).filter((notes) => notes.length);

  return { format, division, tracks };
}

if (process.argv[1] && process.argv[1].endsWith('midi-file.mjs') && process.argv[2]) {
  const { tracks } = readMidiNotes(readFileSync(process.argv[2]));
  for (const [i, notes] of tracks.entries()) {
    console.log(`track ${i}: ${notes.length} notes`);
    console.log(notes.slice(0, 12).map((n) => `${Math.round(n.ms)}ms ch${n.channel} ${n.pitch}`).join(', '));
  }
}
