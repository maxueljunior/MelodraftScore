// Writes a tiny SoundFont (SF2) whose every preset of bank 0 plays a looped sine wave. Its sound is
// nothing like MS Basic's, so a recording shows at once whether an app played it: a sine has no
// overtones (compare-timbre.mjs). Used to check user SoundFonts against the real app (item 1g).
// Usage: node tools/engine-probe/make-sine-sf2.mjs <out.sf2>
import { writeFileSync } from 'node:fs';

const RATE = 44100;
const LOOP = 4410; // 26 cycles: 260 Hz, about C4
const CYCLES = 26;

const chunk = (id, body) => {
  const pad = body.length % 2;
  const head = Buffer.alloc(8);
  head.write(id, 0, 'ascii');
  head.writeUInt32LE(body.length, 4);
  return Buffer.concat([head, body, Buffer.alloc(pad)]);
};
const list = (type, parts) => chunk('LIST', Buffer.concat([Buffer.from(type, 'ascii'), ...parts]));
const zstr = (s, size) => {
  const b = Buffer.alloc(size);
  b.write(s, 0, 'ascii');
  return b;
};
const words = (...v) => {
  const b = Buffer.alloc(v.length * 2);
  v.forEach((x, i) => b.writeInt16LE(x, i * 2));
  return b;
};

// The sample: 4 loops of the sine, then the 46 zero samples SF2 asks for after each sample
const length = LOOP * 4;
const smpl = Buffer.alloc((length + 46) * 2);
for (let i = 0; i < length; i++) smpl.writeInt16LE(Math.round(16000 * Math.sin((2 * Math.PI * CYCLES * i) / LOOP)), i * 2);

const presets = 128;
const phdr = [];
for (let p = 0; p < presets; p++) {
  const b = Buffer.alloc(38);
  b.write(`Sine ${p}`, 0, 'ascii');
  b.writeUInt16LE(p, 20); // preset (program)
  b.writeUInt16LE(0, 22); // bank
  b.writeUInt16LE(p, 24); // first bag
  phdr.push(b);
}
const eop = Buffer.alloc(38);
eop.write('EOP', 0, 'ascii');
eop.writeUInt16LE(presets, 24);
phdr.push(eop);

const pbag = [];
for (let p = 0; p <= presets; p++) pbag.push(words(p, 0)); // one generator per bag, no modulators
const pgen = [];
for (let p = 0; p < presets; p++) pgen.push(words(41, 0)); // instrument 0
pgen.push(words(0, 0));

const inst = [Buffer.concat([zstr('Sine', 20), words(0)]), Buffer.concat([zstr('EOI', 20), words(1)])];
const ibag = [words(0, 0), words(2, 0)];
const igen = [words(54, 1), words(53, 0), words(0, 0)]; // loop continuously; sample 0 (last, as SF2 asks)

const shdr = Buffer.alloc(46 * 2);
shdr.write('Sine', 0, 'ascii');
shdr.writeUInt32LE(0, 20); // start
shdr.writeUInt32LE(length, 24); // end
shdr.writeUInt32LE(LOOP, 28); // loop start
shdr.writeUInt32LE(LOOP * 3, 32); // loop end
shdr.writeUInt32LE(RATE, 36);
shdr.writeUInt8(60, 40); // original pitch: middle C
shdr.writeInt8(0, 41);
shdr.writeUInt16LE(0, 42);
shdr.writeUInt16LE(1, 44); // mono
shdr.write('EOS', 46, 'ascii');

const sf2 = chunk('RIFF', Buffer.concat([
  Buffer.from('sfbk', 'ascii'),
  list('INFO', [chunk('ifil', words(2, 1)), chunk('isng', zstr('EMU8000', 8)), chunk('INAM', zstr('Parity Sine', 12))]),
  list('sdta', [chunk('smpl', smpl)]),
  list('pdta', [
    chunk('phdr', Buffer.concat(phdr)),
    chunk('pbag', Buffer.concat(pbag)),
    chunk('pmod', Buffer.alloc(10)),
    chunk('pgen', Buffer.concat(pgen)),
    chunk('inst', Buffer.concat(inst)),
    chunk('ibag', Buffer.concat(ibag)),
    chunk('imod', Buffer.alloc(10)),
    chunk('igen', Buffer.concat(igen)),
    chunk('shdr', shdr),
  ]),
]));
writeFileSync(process.argv[2], sf2);
console.log(process.argv[2], sf2.length, 'bytes');
