// The order in which the real app lists tracks in audiosettings.json, as the web version now writes
// it (overlay/src/project/internal/projectaudiosettings.cpp). The real app keeps them in an MSVC
// std::unordered_map (msvc-hash-order.mjs), so the order is that map's for the order of inserts:
//   - tracks read from a file are inserted in the file's order (checked with MuseScore4.exe -o, which
//     reads and writes the file: a file listing cello, metronome, flute came out metronome, cello,
//     flute, as the model says);
//   - for a new score, the model that fits the five files the real app saved is: the metronome
//     first, then the tracks in score order. (A model where the tracks come in the reverse order of
//     PlaybackModel's map fit only three of the five.)
// Usage: node tools/engine-probe/msvc-order-check.mjs "<score order>" "<order in the file>" ...
//   e.g. "1/flute 999/metronome" "999/metronome 1/flute"
import { MsvcHashOrder, key } from './msvc-hash-order.mjs';

const isMetronome = (id) => id === '999/metronome';

/** MSVC's order for these inserts. */
export function insertOrder(ids) {
  const map = new MsvcHashOrder();
  for (const id of ids) map.insert(key(id));
  return map.ids();
}

/**
 * MSVC's order after a sequence of changes to the map: an id inserts it, "-id" erases it (item 5f;
 * the web replays the changes the same way, overlay projectaudiosettings.cpp).
 */
export function changesOrder(changes) {
  const map = new MsvcHashOrder();
  for (const change of changes) {
    if (change.startsWith('-')) map.erase(change.slice(1));
    else map.insert(key(change));
  }
  return map.ids();
}

/** The order the real app writes for a new score whose tracks are, in score order, `logical`. */
export function newScoreOrder(logical) {
  return insertOrder([...logical.filter(isMetronome), ...logical.filter((id) => !isMetronome(id))]);
}

const args = process.argv[1]?.endsWith('msvc-order-check.mjs') ? process.argv.slice(2) : [];
let failures = 0;
for (let i = 0; i + 1 < args.length; i += 2) {
  const got = newScoreOrder(args[i].split(' ')).join(' ');
  const ok = got === args[i + 1];
  if (!ok) failures++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${args[i]} -> ${got}${ok ? '' : ` (file: ${args[i + 1]})`}`);
}
if (failures) process.exitCode = 1;
