// Item L23a: Transkun in the browser. The two networks run in onnxruntime-web (transkun_export.py); the rest of
// TransKun.transcribe() and transcribeFrames() (transkun/ModelTransformer.py), the Viterbi of the semi-CRF
// (transkun/CRF/NeuralSemiCRFInterval.py, viterbiBackward) and resolveOverlapping (transkun/Data.py) are written out
// here, step by step, in float32 where Transkun computes in float32.
// ?segments=N (or a test with "segments") stops after N segments of 8 s (for the slow runs: the time per segment is what
// counts).

const f32 = Math.fround;

/** A 16-bit PCM WAV file as float32 channels, value / 32768 (as soundfile and Transkun's own reader do). */
function readWav(buffer) {
  const view = new DataView(buffer);
  let at = 12;
  let format = null;
  while (at < view.byteLength) {
    const id = String.fromCharCode(...new Uint8Array(buffer, at, 4));
    const size = view.getUint32(at + 4, true);
    if (id === 'fmt ') format = { channels: view.getUint16(at + 10, true), rate: view.getUint32(at + 12, true), bits: view.getUint16(at + 22, true) };
    if (id === 'data') {
      // 16-bit PCM, or 32-bit float as MuseScore writes it
      if (!format || (format.bits !== 16 && format.bits !== 32)) throw new Error('only 16-bit PCM or 32-bit float WAV');
      const bytes = format.bits / 8;
      const n = size / bytes / format.channels;
      const channels = Array.from({ length: format.channels }, () => new Float32Array(n));
      for (let i = 0; i < n; i++) {
        for (let c = 0; c < format.channels; c++) {
          const p = at + 8 + (i * format.channels + c) * bytes;
          channels[c][i] = bytes === 2 ? view.getInt16(p, true) / 32768 : view.getFloat32(p, true);
        }
      }
      return { rate: format.rate, channels };
    }
    at += 8 + size + (size % 2);
  }
  throw new Error('no data in the WAV file');
}

/** transkun/Util.py makeFrame(): half a window of zeros on the left, frames of windowSize every hopSize. */
function makeFrames(slices, hop, win) {
  const length = slices[0].length;
  const nFrame = Math.ceil(length / hop) + 1;
  const lPad = Math.floor(win / 2);
  const frames = new Float32Array(slices.length * nFrame * win);
  slices.forEach((slice, c) => {
    for (let f = 0; f < nFrame; f++) {
      const base = (c * nFrame + f) * win;
      const start = f * hop - lPad;
      for (let k = 0; k < win; k++) {
        const s = start + k;
        frames[base + k] = s >= 0 && s < length ? slice[s] : 0;
      }
    }
  });
  return { frames, nFrame };
}

/** viterbiBackward(score, noiseScore, forcedStartPos): score [T(end), T(begin), n], noiseScore [T-1, n]. */
function viterbiBackward(score, noise, T, n, forcedStartPos) {
  const at = (end, begin, b) => score[(end * T + begin) * n + b];
  const q = new Float32Array(T * n);
  const ptr = new Int32Array((T - 1) * n);
  for (let b = 0; b < n; b++) {
    const d = at(T - 1, T - 1, b);
    q[(T - 1) * n + b] = d > 0 ? d : 0;
  }
  for (let i = 1; i < T; i++) {
    const r = T - i - 1;
    for (let b = 0; b < n; b++) {
      let best = f32(q[(T - i) * n + b] + noise[(T - i - 1) * n + b]);
      let selection = 0;
      for (let k = 0; k < i; k++) {
        const v = f32(q[(T - i + k) * n + b] + at(T - i + k, r, b));
        if (v > best) { best = v; selection = k + 1; }
      }
      ptr[(i - 1) * n + b] = selection - 1;
      const d = at(r, r, b);
      q[r * n + b] = f32(best + (d > 0 ? d : 0));
    }
  }
  const result = [];
  for (let b = 0; b < n; b++) {
    let j = forcedStartPos[b];
    const intervals = [];
    while (j < T - 1) {
      const selection = ptr[(T - j - 2) * n + b];
      if (at(j, j, b) > 0) intervals.push([j, j]);
      if (selection < 0) j += 1;
      else {
        const i = selection + j + 1;
        intervals.push([j, i]);
        j = i;
      }
    }
    if (at(T - 1, T - 1, b) > 0) intervals.push([T - 1, T - 1]);
    result.push(intervals);
  }
  return result;
}

const byTime = (a, b) => a.start - b.start || a.end - b.end || a.pitch - b.pitch;

/** transcribeFrames() for one segment (batch of one). */
async function transcribeFrames(ort, sessions, clock, settings, frames, nChannel, nFrame, forcedStartPos, lastFrameIdx) {
  const out = await clock.run('transkun', sessions.transkun, {
    frames: new ort.Tensor('float32', frames, [1, nChannel, nFrame, settings.windowSize]),
  });
  const T = out.S.dims[0];
  const nSym = settings.targetMIDIPitch.length;
  const t = performance.now();
  const path = viterbiBackward(out.S.data, out.S_skip.data, T, nSym, forcedStartPos);
  clock.models.viterbi = (clock.models.viterbi ?? 0) + performance.now() - t;
  const total = path.reduce((sum, list) => sum + list.length, 0);
  if (total === 0) return { notes: [], lastP: new Array(nSym).fill(0) };
  const ctx = out.ctx.data; // [1, nSym, T, D]
  const D = out.ctx.dims[3];
  const a = new Float32Array(total * D);
  const b = new Float32Array(total * D);
  let k = 0;
  path.forEach((intervals, sym) => {
    for (const [begin, end] of intervals) {
      a.set(ctx.subarray((sym * T + begin) * D, (sym * T + begin + 1) * D), k * D);
      b.set(ctx.subarray((sym * T + end) * D, (sym * T + end + 1) * D), k * D);
      k++;
    }
  });
  out.S.dispose?.();
  out.ctx.dispose?.();
  const attributes = await clock.run('attributes', sessions.attributes, {
    ctx_a: new ort.Tensor('float32', a, [total, D]), ctx_b: new ort.Tensor('float32', b, [total, D]),
  });
  const velocity = attributes.velocity.data;
  const ofValue = attributes.of_value.data;
  const ofPresence = attributes.of_presence.data;
  const frameDur = settings.hopSize / settings.fs;
  const notes = [];
  const lastP = [];
  let n = 0;
  settings.targetMIDIPitch.forEach((pitch, j) => {
    let lastEnd = 0;
    let curLastP = 0;
    for (const [begin, end] of path[j]) {
      let start = (begin + ofValue[n * 2]) * frameDur;
      let stop = (end + ofValue[n * 2 + 1]) * frameDur;
      const hasOnset = begin > 0 || Boolean(ofPresence[n * 2]);
      const hasOffset = end < lastFrameIdx || Boolean(ofPresence[n * 2 + 1]);
      start = Math.max(start, lastEnd);
      stop = Math.max(stop, start + 1e-8);
      lastEnd = stop;
      notes.push({ start, end: stop, pitch, velocity: Number(velocity[n]), hasOnset, hasOffset });
      if (hasOffset) curLastP = end;
      n++;
    }
    lastP.push(curLastP);
  });
  notes.sort(byTime);
  return { notes, lastP };
}

/** transcribe(x, discardSecondHalf=False, mergeIncompleteEvent=True), then resolveOverlapping(). */
async function transcribe(ort, sessions, clock, settings, channels, maxSegments, status) {
  const { fs, hopSize, windowSize } = settings;
  const step = settings.segmentHopSizeInSecond;
  const size = settings.segmentSizeInSecond;
  const padTimeBegin = size - step;
  const pad = Math.ceil(padTimeBegin * fs);
  const padded = channels.map((c) => {
    const x = new Float32Array(c.length + 2 * pad);
    x.set(c, pad);
    return x;
  });
  const nSample = padded[0].length;
  const startFrameIdx = Math.floor((padTimeBegin * fs) / hopSize);
  let startPos = new Array(settings.targetMIDIPitch.length).fill(startFrameIdx);
  const stepSize = Math.ceil((step * fs) / hopSize) * hopSize;
  const segmentSize = Math.ceil(size * fs);
  const lastFrameIdx = Math.round(segmentSize / hopSize);
  const eventsByType = new Map();
  let segments = 0;
  const totalSegments = Math.ceil(nSample / stepSize);
  for (let i = 0; i < nSample; i += stepSize) {
    if (segments >= maxSegments) break;
    status(`Trecho ${segments + 1} de ${Math.min(totalSegments, maxSegments)}…`);
    const j = Math.min(i + segmentSize, nSample);
    const beginTime = i / fs - padTimeBegin;
    const slices = padded.map((x) => {
      const slice = new Float32Array(segmentSize);
      slice.set(x.subarray(i, j));
      return slice;
    });
    const { frames, nFrame } = makeFrames(slices, hopSize, windowSize);
    const { notes, lastP } = await transcribeFrames(ort, sessions, clock, settings, frames, slices.length, nFrame, startPos, lastFrameIdx);
    startPos = lastP.map((k) => Math.max(k - Math.trunc(stepSize / hopSize), 0));
    for (const e of notes) {
      e.start += beginTime;
      e.end += beginTime;
      e.start = Math.max(e.start, 0);
      e.end = Math.max(e.end, e.start);
    }
    for (const e of notes) {
      if (!eventsByType.has(e.pitch)) eventsByType.set(e.pitch, []);
      const list = eventsByType.get(e.pitch);
      if (list.length > 0) {
        const last = list[list.length - 1];
        if (e.start < last.end) {
          if (e.hasOnset) list[list.length - 1] = e;
          else {
            last.hasOffset = e.hasOffset;
            last.end = Math.max(e.end, last.end);
          }
          continue;
        }
      }
      if (e.hasOnset) list.push(e);
    }
    segments++;
  }
  for (const list of eventsByType.values()) if (list.length > 0) list[list.length - 1].hasOffset = true;
  const events = [...eventsByType.values()].flat().filter((e) => e.hasOffset);
  // resolveOverlapping()
  events.sort(byTime);
  const resolved = [];
  const buffer = new Map();
  for (const e of events) {
    if (buffer.has(e.pitch)) {
      const previous = resolved[buffer.get(e.pitch)];
      if (previous.end > e.start) previous.end = e.start;
    }
    buffer.set(e.pitch, resolved.length);
    resolved.push(e);
  }
  resolved.sort(byTime);
  return { notes: resolved.filter((e) => e.start < e.end), segments, totalSegments };
}

export async function transkun(ort, test, options, status) {
  const params = new URLSearchParams(location.search);
  const maxSegments = Number(params.get('segments') ?? test.segments ?? Infinity);
  const settings = await (await fetch('data/transkun/settings.json')).json();
  const expected = await (await fetch(`data/transkun/${test.doc}.json`)).json();
  status('Baixando o áudio…');
  const { rate, channels } = readWav(await (await fetch(`data/transkun/${test.doc}.wav`)).arrayBuffer());
  if (rate !== settings.fs) throw new Error(`${rate} Hz; o Transkun quer ${settings.fs}`);
  const t0 = performance.now();
  const sessions = {};
  const load = {};
  for (const name of ['transkun', 'attributes']) {
    status(`Baixando e preparando o modelo ${name}…`);
    const t = performance.now();
    sessions[name] = await ort.InferenceSession.create(`models/transkun/${name}.onnx`, options);
    load[name] = Math.round(performance.now() - t);
  }
  const loadMs = performance.now() - t0;
  const clock = {
    models: {}, calls: {},
    async run(name, session, feeds) {
      const t = performance.now();
      const out = await session.run(feeds);
      this.models[name] = (this.models[name] ?? 0) + performance.now() - t;
      this.calls[name] = (this.calls[name] ?? 0) + 1;
      return out;
    },
  };
  const t1 = performance.now();
  const { notes, segments, totalSegments } = await transcribe(ort, sessions, clock, settings, channels, maxSegments, status);
  const transcribeMs = performance.now() - t1;
  // Compared with Python's notes: the same pitch and velocity, onset and offset within a millisecond
  const complete = segments === totalSegments;
  let same = 0;
  const remaining = expected.notes.map(([start, end, pitch, velocity]) => ({ start, end, pitch, velocity }));
  for (const n of notes) {
    const i = remaining.findIndex((e) => e && e.pitch === n.pitch && e.velocity === n.velocity
      && Math.abs(e.start - n.start) < 1e-3 && Math.abs(e.end - n.end) < 1e-3);
    if (i >= 0) { same++; remaining[i] = null; }
  }
  for (const session of Object.values(sessions)) await session.release?.();
  const audioSeconds = channels[0].length / rate;
  return {
    audio_seconds: Math.round(audioSeconds * 10) / 10,
    segments, total_segments: totalSegments,
    notes: notes.length, python_notes: expected.notes.length, notes_same: same,
    same_as_python: complete ? same === notes.length && same === expected.notes.length : undefined,
    load_ms: Math.round(loadMs), load_ms_by_model: load,
    model_ms: Object.fromEntries(Object.entries(clock.models).map(([k, v]) => [k, Math.round(v)])),
    calls: clock.calls,
    models_ms_total: Math.round(transcribeMs),
    ms_per_segment: Math.round(transcribeMs / segments),
    times_real_time: Math.round((transcribeMs / 1000 / (segments * settings.segmentHopSizeInSecond)) * 100) / 100,
    python_seconds: { total: expected.seconds_python, audio: expected.audio_seconds },
    browser_notes: complete ? notes.map((n) => [n.start, n.end, n.pitch, n.velocity]) : undefined,
  };
}
