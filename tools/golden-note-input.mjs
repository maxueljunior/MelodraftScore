// Turns the real app's export of the recorded score into tests/fixtures/note-input/golden.json.
// Usage: node tools/golden-note-input.mjs <real export .musicxml>
import fs from 'node:fs';
import { JSDOM } from 'jsdom';
import { describeBar } from '../tests/fixtures/note-input/describe.mjs';

const xml = fs.readFileSync(process.argv[2], 'utf8');
const { window } = new JSDOM('');
const doc = new window.DOMParser().parseFromString(xml, 'application/xml');
const bars = Array.from(doc.getElementsByTagName('part')[0].getElementsByTagName('measure'));
const scenarios = JSON.parse(fs.readFileSync('tests/fixtures/note-input/scenarios.json', 'utf8'));

const golden = {};
for (const scenario of scenarios) {
  golden[scenario.name] = bars.slice(scenario.bar - 1, scenario.bar - 1 + scenario.bars).map(describeBar);
}
fs.writeFileSync('tests/fixtures/note-input/golden.json', `${JSON.stringify(golden, null, 1)}\n`);
for (const [name, value] of Object.entries(golden)) {
  console.log(`${name}  [${scenarios.find((s) => s.name === name).keys}]`);
  for (const bar of value) console.log(`   ${bar.join('  |  ')}`);
}
