// Turns the real app's export of a recorded score into a golden file.
// Usage: node tools/golden-note-input.mjs <real export .musicxml> [scenarios.json] [golden.json]
// The defaults are tests/fixtures/note-input/scenarios.json and golden.json.
import fs from 'node:fs';
import { JSDOM } from 'jsdom';
import { describeBar } from '../tests/fixtures/note-input/describe.mjs';

const xml = fs.readFileSync(process.argv[2], 'utf8');
const scenarioFile = process.argv[3] ?? 'tests/fixtures/note-input/scenarios.json';
const goldenFile = process.argv[4] ?? 'tests/fixtures/note-input/golden.json';
const { window } = new JSDOM('');
const doc = new window.DOMParser().parseFromString(xml, 'application/xml');
const bars = Array.from(doc.getElementsByTagName('part')[0].getElementsByTagName('measure'));
const scenarios = JSON.parse(fs.readFileSync(scenarioFile, 'utf8'));

const golden = {};
for (const scenario of scenarios) {
  golden[scenario.name] = bars.slice(scenario.bar - 1, scenario.bar - 1 + scenario.bars).map(describeBar);
}
fs.writeFileSync(goldenFile, `${JSON.stringify(golden, null, 1)}\n`);
for (const [name, value] of Object.entries(golden)) {
  console.log(`${name}  [${scenarios.find((s) => s.name === name).keys}]`);
  for (const bar of value) console.log(`   ${bar.join('  |  ')}`);
}
