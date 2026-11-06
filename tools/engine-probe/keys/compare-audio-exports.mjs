// Compares the audio files File > Export wrote in the WebAssembly version with the real app's
// (MuseScore4.exe -o x.mp3 / .wav / .ogg / .flac / .aac), item 2c2. Both are offline renders of the same
// score by the same engine and sound font, so they are compared closely:
// - the container: what the header of each format says (sample rate, channels, sample format, bit rate,
//   length in samples, the encoder's name), and whether the files are identical byte for byte;
// - the sound: each file decoded by Chrome (an OfflineAudioContext at the file's rate, so nothing is
//   resampled), then the length in samples, the loudness, the peak, the envelope (20 ms windows) and the
//   difference sample by sample, as a signal-to-difference ratio (how far below the music the difference
//   is), at the best shift within +/- 64 samples.
// Usage: node tools/engine-probe/keys/compare-audio-exports.mjs <realDir> <webDir> [report.json]
// The files are paired by name: <realDir>/<name>.<suffix> against <webDir>/<name>.<suffix>.
import { chromium } from '@playwright/test';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';

const AUDIO = ['mp3', 'wav', 'ogg', 'flac', 'aac'];

// What each format's header says
function headerInfo(suffix, b) {
  const info = { bytes: b.length };
  if (suffix === 'wav') {
    for (let at = 12; at + 8 <= b.length;) {
      const id = b.toString('ascii', at, at + 4);
      const size = b.readUInt32LE(at + 4);
      if (id === 'fmt ') Object.assign(info, { format: b.readUInt16LE(at + 8), channels: b.readUInt16LE(at + 10), rate: b.readUInt32LE(at + 12), bits: b.readUInt16LE(at + 22) });
      if (id === 'data') info.frames = size / (info.channels * info.bits / 8);
      at += 8 + size + (size % 2);
    }
  } else if (suffix === 'flac') {
    // fLaC, then the STREAMINFO block
    const s = 8;
    const rate = (b[s + 10] << 12) | (b[s + 11] << 4) | (b[s + 12] >> 4);
    const channels = ((b[s + 12] >> 1) & 7) + 1;
    const bits = (((b[s + 12] & 1) << 4) | (b[s + 13] >> 4)) + 1;
    const frames = (b[s + 13] & 15) * 2 ** 32 + b.readUInt32BE(s + 14);
    Object.assign(info, { magic: b.toString('ascii', 0, 4), rate, channels, bits, frames });
    const vendorAt = b.indexOf('reference libFLAC');
    if (vendorAt >= 0) info.vendor = b.toString('ascii', vendorAt, vendorAt + 30).replace(/[^\x20-\x7e].*$/, '');
  } else if (suffix === 'mp3') {
    let at = 0;
    if (b.toString('ascii', 0, 3) === 'ID3') {
      info.id3 = true;
      at = 10 + ((b[6] << 21) | (b[7] << 14) | (b[8] << 7) | b[9]);
    }
    while (at + 4 < b.length && !(b[at] === 0xff && (b[at + 1] & 0xe0) === 0xe0)) at++;
    const h = b.readUInt32BE(at);
    const BITRATES = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
    const RATES = [44100, 48000, 32000];
    Object.assign(info, { firstFrameAt: at, bitrate: BITRATES[(h >> 12) & 15], rate: RATES[(h >> 10) & 3], channelMode: (h >> 6) & 3 });
    for (const tag of ['Xing', 'Info', 'LAME']) if (b.indexOf(tag) >= 0 && b.indexOf(tag) < 4096) info[tag] = true;
    let frames = 0;
    for (let p = at; p + 4 <= b.length;) {
      const fh = b.readUInt32BE(p);
      if (fh >>> 21 !== 0x7ff) break; // the frame sync (unsigned: & would give a negative number)
      const br = BITRATES[(fh >> 12) & 15] * 1000;
      const sr = RATES[(fh >> 10) & 3];
      const len = Math.floor((144 * br) / sr) + ((fh >> 9) & 1);
      if (!len) break;
      frames++;
      p += len;
    }
    info.mpegFrames = frames;
  } else if (suffix === 'ogg') {
    const head = b.indexOf('OpusHead');
    if (head >= 0) Object.assign(info, { codec: 'opus', channels: b[head + 9], preSkip: b.readUInt16LE(head + 10), inputRate: b.readUInt32LE(head + 12) });
    const vorbis = b.indexOf('vorbis');
    if (head < 0 && vorbis >= 0) info.codec = 'vorbis';
    const tags = b.indexOf('OpusTags');
    if (tags >= 0) {
      const n = b.readUInt32LE(tags + 8);
      info.vendor = b.toString('utf8', tags + 12, tags + 12 + n);
    }
    // the last page's granule position: the length in 48 kHz samples, with the pre-skip
    const last = b.lastIndexOf('OggS');
    info.lastGranule = Number(b.readBigUInt64LE(last + 6));
    let pages = 0;
    for (let p = b.indexOf('OggS'); p >= 0; p = b.indexOf('OggS', p + 4)) pages++;
    info.pages = pages;
  } else if (suffix === 'aac') {
    const RATES = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350];
    if (b[0] === 0xff && (b[1] & 0xf0) === 0xf0) {
      Object.assign(info, { adts: true, profile: (b[2] >> 6) + 1, rate: RATES[(b[2] >> 2) & 15], channels: ((b[2] & 1) << 2) | (b[3] >> 6) });
      let frames = 0;
      for (let p = 0; p + 7 <= b.length;) {
        if (!(b[p] === 0xff && (b[p + 1] & 0xf0) === 0xf0)) break;
        const len = ((b[p + 3] & 3) << 11) | (b[p + 4] << 3) | (b[p + 5] >> 5);
        if (!len) break;
        frames++;
        p += len;
      }
      info.adtsFrames = frames;
    } else {
      info.adts = false;
      info.start = b.toString('hex', 0, 12);
    }
  }
  return info;
}

// Runs in the page: decodes both files and compares them
const COMPARE = async ([realB64, webB64, rate]) => {
  const bytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer;
  const decode = async (s) => {
    const ctx = new OfflineAudioContext(2, 1, rate);
    try {
      return await ctx.decodeAudioData(bytes(s));
    } catch (e) {
      return { error: String(e) };
    }
  };
  const real = await decode(realB64);
  const web = await decode(webB64);
  if (real.error || web.error) return { error: real.error ?? web.error, which: real.error ? 'real' : 'web' };
  const mono = (buf) => {
    const out = new Float32Array(buf.length);
    for (let c = 0; c < buf.numberOfChannels; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < d.length; i++) out[i] += d[i] / buf.numberOfChannels;
    }
    return out;
  };
  const a = mono(real);
  const b = mono(web);
  const db = (x) => 20 * Math.log10(Math.max(x, 1e-12));
  const rms = (x) => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length);
  const peak = (x) => x.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  const n = Math.min(a.length, b.length);
  let best = { shift: 0, snr: -Infinity, maxDiff: 0 };
  for (let shift = -64; shift <= 64; shift++) {
    let sig = 0;
    let diff = 0;
    let maxDiff = 0;
    for (let i = Math.max(0, -shift); i < n && i + shift < b.length; i++) {
      const d = a[i] - b[i + shift];
      sig += a[i] * a[i];
      diff += d * d;
      if (Math.abs(d) > maxDiff) maxDiff = Math.abs(d);
    }
    const snr = 10 * Math.log10(sig / Math.max(diff, 1e-30));
    if (snr > best.snr) best = { shift, snr, maxDiff };
  }
  const win = Math.round(rate * 0.02);
  const env = (x) => {
    const out = [];
    for (let at = 0; at + win <= x.length; at += win) {
      let s = 0;
      for (let i = at; i < at + win; i++) s += x[i] * x[i];
      out.push(Math.sqrt(s / win));
    }
    return out;
  };
  const ea = env(a);
  const eb = env(b);
  const m = Math.min(ea.length, eb.length);
  const mean = (x) => x.slice(0, m).reduce((s, v) => s + v, 0) / m;
  const ma = mean(ea);
  const mb = mean(eb);
  let num = 0;
  let da = 0;
  let dbb = 0;
  for (let i = 0; i < m; i++) {
    num += (ea[i] - ma) * (eb[i] - mb);
    da += (ea[i] - ma) ** 2;
    dbb += (eb[i] - mb) ** 2;
  }
  return {
    channels: { real: real.numberOfChannels, web: web.numberOfChannels },
    frames: { real: real.length, web: web.length },
    seconds: { real: +(real.length / rate).toFixed(3), web: +(web.length / rate).toFixed(3) },
    levelDb: { real: +db(rms(a)).toFixed(2), web: +db(rms(b)).toFixed(2), difference: +(db(rms(b)) - db(rms(a))).toFixed(2) },
    peakDb: { real: +db(peak(a)).toFixed(2), web: +db(peak(b)).toFixed(2) },
    envelopeCorrelation: +(num / Math.sqrt(da * dbb)).toFixed(4),
    bestShiftSamples: best.shift,
    signalToDifferenceDb: +best.snr.toFixed(1),
    maxSampleDifferenceDb: +db(best.maxDiff).toFixed(1),
  };
};

async function main() {
  const [realDir, webDir, reportPath] = process.argv.slice(2);
  const pairs = readdirSync(webDir)
    .filter((f) => AUDIO.includes(extname(f).slice(1)) && existsSync(join(realDir, f)))
    .sort();
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage();
  await page.goto('about:blank');
  const report = [];
  for (const file of pairs) {
    const suffix = extname(file).slice(1);
    const real = readFileSync(join(realDir, file));
    const web = readFileSync(join(webDir, file));
    const header = { real: headerInfo(suffix, real), web: headerInfo(suffix, web) };
    const rate = header.real.rate ?? 44100;
    const sound = await page.evaluate(COMPARE, [real.toString('base64'), web.toString('base64'), suffix === 'ogg' ? 48000 : rate]);
    const entry = { file, identical: real.equals(web), header, sound };
    report.push(entry);
    console.log(JSON.stringify(entry));
  }
  await browser.close();
  if (reportPath) writeFileSync(reportPath, JSON.stringify(report, null, 2));
}

await main();
