// Shared by probe-audio.mjs and probe-playback.mjs: what the page plays and what the app tells the
// audio engine, recorded from inside the page.
//
// installAudioTap: taps every AudioWorkletNode connected to the speakers. It samples the level 20
// times a second, and while window.__audioProbe.recording is on it keeps every sample, with the
// page time (performance.now) at which each block was handed over, for record.wav.
//
// installRpcTrace: traces the audio RPC between the app and the engine over the MessageChannel.
// Messages are msgpack: MSG_ID (1) or STREAM_ID (2), then callId, method and type for MSG_ID. The
// numbers inside small messages are kept too (Seek carries its position in seconds as a double).

export const METHODS = ['Undefined', 'EngineRunning', 'EngineInit', 'EngineDeinit', 'EngineConfigChanged', 'SetOutputSpec',
  'AddSequence', 'RemoveSequence', 'GetSequenceIdList', 'RemoveTrack', 'RemoveAllTracks', 'GetTrackIdList', 'GetTrackName',
  'AddTrackWithPlaybackData', 'AddTrackWithIODevice', 'AddAuxTrack', 'TrackAdded', 'TrackRemoved',
  'GetAvailableInputResources', 'GetAvailableSoundPresets', 'GetInputParams', 'SetInputParams', 'GetInputProcessingProgress',
  'InputParamsChanged', 'ProcessInput', 'ClearCache', 'ClearSources', 'PrepareToPlay', 'Play', 'Seek', 'Stop', 'Pause',
  'Resume', 'SetDuration', 'SetLoop', 'ResetLoop', 'GetPlaybackStatus', 'GetPlaybackPosition', 'GetOutputParams',
  'SetOutputParams', 'GetMasterOutputParams', 'SetMasterOutputParams', 'ClearMasterOutputParams', 'OutputParamsChanged',
  'MasterOutputParamsChanged', 'GetSignalChanges', 'GetMasterSignalChanges', 'GetAvailableOutputResources', 'SaveSoundTrack',
  'AbortSavingAllSoundTracks', 'GetSaveSoundTrackProgress', 'ClearAllFx', 'LoadSoundFonts', 'AddSoundFont',
  'AddSoundFontData', 'TransportEventReceived'];

export async function installAudioTap(context) {
  await context.addInitScript(() => {
    const probe = { samples: [], nodes: 0, chunks: [], chunkTimes: [] };
    window.__audioProbe = probe;
    const connect = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function (target, ...rest) {
      const result = connect.call(this, target, ...rest);
      if (this instanceof AudioWorkletNode && target instanceof AudioDestinationNode) {
        const ctx = this.context;
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 2048;
        connect.call(this, analyser);
        probe.nodes += 1;
        this.addEventListener('processorerror', (e) => { probe.processorError = String(e.message ?? e.type); });
        probe.sampleRate = ctx.sampleRate;
        const buf = new Float32Array(analyser.fftSize);
        setInterval(() => {
          analyser.getFloatTimeDomainData(buf);
          let sum = 0;
          let peak = 0;
          for (const v of buf) {
            sum += v * v;
            peak = Math.max(peak, Math.abs(v));
          }
          probe.samples.push({ t: performance.now(), rms: Math.sqrt(sum / buf.length), peak, state: ctx.state });
        }, 50);
        const recorder = ctx.createScriptProcessor(4096, 2, 2);
        recorder.onaudioprocess = (e) => {
          if (!probe.recording) return;
          const l = e.inputBuffer.getChannelData(0);
          const r = e.inputBuffer.getChannelData(1);
          const out = new Float32Array(l.length * 2);
          for (let i = 0; i < l.length; i++) {
            out[2 * i] = l[i];
            out[2 * i + 1] = r[i];
          }
          probe.chunks.push(out);
          probe.chunkTimes.push(performance.now());
        };
        connect.call(this, recorder);
        connect.call(recorder, ctx.destination);
      }
      return result;
    };
  });
}

// keepStreams: stream names (numbers, irpcchannel.h: 102 is PlaybackDataOffStream, the notes played while editing)
// whose whole message is kept too, in base64 (`raw`), for decode-offstream.mjs.
export async function installRpcTrace(context, { keepStreams = [] } = {}) {
  await context.addInitScript(({ methods, keepStreams }) => {
    const rpc = [];
    window.__rpcTrace = rpc;
    const readInt = (b, i) => {
      const t = b[i];
      if (t <= 0x7f) return [t, i + 1];
      if (t >= 0xe0) return [t - 256, i + 1];
      const dv = new DataView(b.buffer, b.byteOffset);
      switch (t) {
        case 0xcc: return [b[i + 1], i + 2];
        case 0xcd: return [dv.getUint16(i + 1), i + 3];
        case 0xce: return [dv.getUint32(i + 1), i + 5];
        case 0xcf: return [Number(dv.getBigUint64(i + 1)), i + 9];
        case 0xd0: return [dv.getInt8(i + 1), i + 2];
        case 0xd1: return [dv.getInt16(i + 1), i + 3];
        case 0xd2: return [dv.getInt32(i + 1), i + 5];
        case 0xd3: return [Number(dv.getBigInt64(i + 1)), i + 9];
        default: return [null, i];
      }
    };
    // Every msgpack float64 (0xcb) in a small message. A byte that only looks like the marker can
    // give a stray number, so the doubles are a hint for reading the trace, not a parser.
    const doubles = (b, from) => {
      const out = [];
      if (b.length > 256) return out;
      const dv = new DataView(b.buffer, b.byteOffset);
      for (let i = from; i + 9 <= b.length; i++) {
        if (b[i] === 0xcb) {
          const v = dv.getFloat64(i + 1);
          if (Number.isFinite(v) && Math.abs(v) < 1e7) {
            out.push(+v.toFixed(6));
            i += 8;
          }
        }
      }
      return out;
    };
    const describe = (dir, data) => {
      // The page's own messages to and from the worklet (ADD_SOUND_FONT, LOAD_SOUND_FONT...), by type.
      if (data && typeof data === 'object' && typeof data.type === 'string' && !(data instanceof Uint8Array)) {
        rpc.push({ t: Math.round(performance.now()), dir, message: data.type });
        return;
      }
      if (!(data instanceof Uint8Array)) return;
      try {
        let i = 0;
        let id;
        [id, i] = readInt(data, i);
        if (id === 1) {
          let callId, method, type;
          [callId, i] = readInt(data, i);
          [method, i] = readInt(data, i);
          [type, i] = readInt(data, i);
          rpc.push({ t: Math.round(performance.now()), dir, callId, method: methods[method] ?? method, type, size: data.length, doubles: doubles(data, i) });
        } else if (id === 2) {
          let name, streamId;
          [name, i] = readInt(data, i);
          [streamId, i] = readInt(data, i);
          const entry = { t: Math.round(performance.now()), dir, stream: name, streamId, size: data.length, doubles: doubles(data, i) };
          if (keepStreams.includes(name)) {
            let bin = '';
            for (const byte of data) bin += String.fromCharCode(byte);
            entry.raw = btoa(bin);
          }
          rpc.push(entry);
        }
      } catch (e) {
        rpc.push({ dir, error: String(e) });
      }
    };
    const post = MessagePort.prototype.postMessage;
    MessagePort.prototype.postMessage = function (data, ...rest) {
      describe('app->engine', data);
      return post.call(this, data, ...rest);
    };
    const desc = Object.getOwnPropertyDescriptor(MessagePort.prototype, 'onmessage');
    Object.defineProperty(MessagePort.prototype, 'onmessage', {
      configurable: true,
      get() { return desc.get.call(this); },
      set(fn) { desc.set.call(this, fn && ((e) => { describe('engine->app', e.data); return fn(e); })); },
    });
  }, { methods: METHODS, keepStreams });
}

// Everything recorded so far, as a 32-bit float stereo WAV, and the page time of its first sample.
export async function takeRecording(page) {
  const { b64, firstChunkAt, rate, frames } = await page.evaluate(() => {
    const p = window.__audioProbe;
    const chunks = p.chunks ?? [];
    const total = chunks.reduce((n, c) => n + c.length, 0);
    const all = new Float32Array(total);
    let at = 0;
    for (const c of chunks) {
      all.set(c, at);
      at += c.length;
    }
    // A block is handed over when it is complete, so its first sample is one block earlier.
    const blockFrames = chunks.length ? chunks[0].length / 2 : 0;
    const firstChunkAt = p.chunkTimes.length ? p.chunkTimes[0] - (blockFrames / p.sampleRate) * 1000 : null;
    p.chunks = [];
    p.chunkTimes = [];
    let bin = '';
    const bytes = new Uint8Array(all.buffer);
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return { b64: btoa(bin), firstChunkAt, rate: p.sampleRate, frames: total / 2 };
  });
  const pcm = Buffer.from(b64, 'base64');
  return { wav: wavFile(pcm, rate), pcm: new Float32Array(pcm.buffer, pcm.byteOffset, pcm.length / 4), firstChunkAt, rate, frames };
}

export function wavFile(pcm, rate) {
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write('WAVEfmt ', 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(3, 20); // IEEE float
  header.writeUInt16LE(2, 22);
  header.writeUInt32LE(rate, 24);
  header.writeUInt32LE(rate * 8, 28);
  header.writeUInt16LE(8, 32);
  header.writeUInt16LE(32, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}
