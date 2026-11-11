// Reads what the app sends to the audio engine for a note played while editing: a PlaybackDataOffStream message
// (stream 102, kept in base64 by installRpcTrace(context, { keepStreams: [102] })).
//
// The web's RPC (webrpcchannel.cpp in the tag) packs a stream message as msgpack: STREAM_ID (2), the stream's name,
// its id, and the payload as a bin. The payload is RpcPacker::pack(events, dynamics, flushSound), the arguments of
// PlaybackModel::triggerEventsForItems's offStream.send. In the tag's msgpack (kors_msgpack and rpcpacker.h) a
// struct is its fields one after the other, with no header; containers have a header (array or map) with the
// number of elements; an optional is a bool and then the value. So the payload is read here as a flat list of
// tokens, and the note events are picked out of it by their shape (rpcpacker.h, "MPE"):
//   PlaybackEvent    the variant's index (uint8; 1 is a NoteEvent), then the event
//   NoteEvent        ArrangementContext, PitchContext, ExpressionContext
//   ArrangementContext  nominalTimestamp, actualTimestamp, nominalDuration, actualDuration (µs), voiceLayerIndex,
//                    staffLayerIndex, bps (a double)
//   PitchContext     nominalPitchLevel, pitchCurve (a map)
//   ExpressionContext  articulations (a map), nominalDynamicLevel, expressionCurve (a map), velocityOverride
// What is read: each note's durations, pitch level and dynamic level, and the dynamics map (DynamicLevelLayers,
// empty unless "Play preview notes with score dynamics" is on).

export function tokens(buf) {
  const out = [];
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let i = 0;
  const str = (n) => {
    const s = Buffer.from(buf.subarray(i, i + n)).toString('utf8');
    i += n;
    return s;
  };
  while (i < buf.length) {
    const b = buf[i++];
    if (b <= 0x7f) out.push(b);
    else if (b >= 0xe0) out.push(b - 256);
    else if (b >= 0x80 && b <= 0x8f) out.push({ map: b & 0x0f });
    else if (b >= 0x90 && b <= 0x9f) out.push({ arr: b & 0x0f });
    else if (b >= 0xa0 && b <= 0xbf) out.push(str(b & 0x1f));
    else {
      switch (b) {
        case 0xc0: out.push(null); break;
        case 0xc2: out.push(false); break;
        case 0xc3: out.push(true); break;
        case 0xc4: { const n = buf[i]; i += 1; out.push({ bin: buf.subarray(i, i + n) }); i += n; break; }
        case 0xc5: { const n = dv.getUint16(i); i += 2; out.push({ bin: buf.subarray(i, i + n) }); i += n; break; }
        case 0xc6: { const n = dv.getUint32(i); i += 4; out.push({ bin: buf.subarray(i, i + n) }); i += n; break; }
        case 0xca: out.push(dv.getFloat32(i)); i += 4; break;
        case 0xcb: out.push({ double: dv.getFloat64(i) }); i += 8; break;
        case 0xcc: out.push(buf[i]); i += 1; break;
        case 0xcd: out.push(dv.getUint16(i)); i += 2; break;
        case 0xce: out.push(dv.getUint32(i)); i += 4; break;
        case 0xcf: out.push(Number(dv.getBigUint64(i))); i += 8; break;
        case 0xd0: out.push(dv.getInt8(i)); i += 1; break;
        case 0xd1: out.push(dv.getInt16(i)); i += 2; break;
        case 0xd2: out.push(dv.getInt32(i)); i += 4; break;
        case 0xd3: out.push(Number(dv.getBigInt64(i))); i += 8; break;
        case 0xd9: { const n = buf[i]; i += 1; out.push(str(n)); break; }
        case 0xda: { const n = dv.getUint16(i); i += 2; out.push(str(n)); break; }
        case 0xdb: { const n = dv.getUint32(i); i += 4; out.push(str(n)); break; }
        case 0xdc: out.push({ arr: dv.getUint16(i) }); i += 2; break;
        case 0xdd: out.push({ arr: dv.getUint32(i) }); i += 4; break;
        case 0xde: out.push({ map: dv.getUint16(i) }); i += 2; break;
        case 0xdf: out.push({ map: dv.getUint32(i) }); i += 4; break;
        default: throw new Error(`msgpack byte 0x${b.toString(16)} at ${i - 1} not read here`);
      }
    }
  }
  return out;
}

const isInt = (t) => typeof t === 'number' && Number.isInteger(t);

// One kept message (base64) -> { name, streamId, notes: [{ nominalDuration, actualDuration, pitchLevel, dynamicLevel }],
// dynamics: the dynamics map's levels, flush, payload: the tokens }
export function decodeOffStream(raw) {
  const outer = tokens(new Uint8Array(Buffer.from(raw, 'base64')));
  const [, name, streamId, payloadToken] = outer;
  const payload = tokens(payloadToken.bin);
  const isMap = (t) => t && typeof t === 'object' && 'map' in t;
  const notes = [];
  let afterLast = -1;
  // A NoteEvent: 1, then four integers (timestamps and durations), two integers (layers) and a double (bps), then
  // the pitch level and the pitch curve's map header.
  for (let k = 0; k + 9 < payload.length; k++) {
    if (payload[k] !== 1) continue;
    const a = payload.slice(k + 1, k + 10);
    if (!(a.slice(0, 6).every(isInt) && a[6] && typeof a[6].double === 'number' && isInt(a[7]) && isMap(a[8]))) continue;
    // The ExpressionContext ends with the nominal dynamic level, the expression curve (a map of int -> int) and the
    // velocity override (an optional: a bool, then a float if true). The first bool after the pitch curve is the
    // velocity override (the articulations hold only integers and maps); the curve's header is the map whose entries
    // end right before it, and the level is just before the header.
    const from = k + 10 + a[8].map * 2;
    let b = from;
    while (b < payload.length && typeof payload[b] !== 'boolean') b++;
    let dynamicLevel = null;
    for (let h = b - 1; h > from; h--) {
      if (isMap(payload[h]) && h + 1 + payload[h].map * 2 === b) {
        dynamicLevel = payload[h - 1];
        break;
      }
    }
    const velocityOverride = payload[b] === true ? payload[b + 1] : null;
    notes.push({ nominalTimestamp: a[0], nominalDuration: a[2], actualDuration: a[3], voice: a[4], staff: a[5], pitchLevel: a[7], dynamicLevel, velocityOverride });
    afterLast = payload[b] === true ? b + 2 : b + 1;
    k = b;
  }
  // DynamicLevelLayers after the events: a map of layer -> (a map of timestamp -> level); then flushSound.
  const dynamics = [];
  let flush = null;
  if (afterLast >= 0 && isMap(payload[afterLast])) {
    let p = afterLast + 1;
    for (let l = 0; l < payload[afterLast].map; l++) {
      const layer = payload[p];
      const n = payload[p + 1].map;
      p += 2;
      for (let s = 0; s < n; s++, p += 2) dynamics.push({ layer, timestamp: payload[p], level: payload[p + 1] });
    }
    flush = payload[p];
  }
  return { name, streamId, notes, dynamics, flush, payload };
}

// mpe's pitch level as a MIDI note number: pitchLevel(PitchClass, octave) is (octave * 12 + class) * 50
// and level 0 is MIDI 12, C0 (ZERO_PITCH_LEVEL_MIDI_EQUIVALENT, mpe/mpetypes.h in the tag); so C5, MIDI 72, is 3000
// (seen: the C typed first on a flute's empty staff, drawn on the third space, sends 3000, and the E above it 3200).
export const pitchLevelToMidi = (level) => level / 50 + 12;
// mpe's dynamic levels (mpe/mpetypes.h, DynamicType, ONE_PERCENT = 100): "Natural", the level with no dynamic, 5000
export const DYNAMIC_LEVELS = { ppp: 3250, pp: 3750, p: 4250, mp: 4750, natural: 5000, mf: 5250, f: 5750, ff: 6250, fff: 6750 };
