// Item L26h of docs/LEVE.md: a phrase on its way to our server while it is being said (leve/src/voice/remote.ts), and the microphone's sound at
// the recognizer's samples a second (resample.ts).
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { Remote, type Lost } from '../../leve/src/voice/remote';
import { RATE, Resampler } from '../../leve/src/voice/resample';

/** The server, as tools/leve/voz/servico/ear.py answers: it says how many samples it has of each phrase. */
class Server {
  kept = new Map<string, number>();
  asked: string[] = [];
  /** What the next requests get instead: null, no answer at all. */
  instead: ((() => Response) | null)[] = [];
  answer = async (address: string, { body }: { body?: Int16Array } = {}): Promise<Response> => {
    const at = new URL(address);
    this.asked.push(`${at.pathname}${at.search.replace(/phrase=[^&]+/, 'phrase')}`);
    const json = (status: number, said: object): Response => new Response(JSON.stringify(said), { status });
    if (this.instead.length) {
      const one = this.instead.shift();
      if (!one) throw new TypeError('no network');
      return one();
    }
    if (at.pathname === '/health') return json(200, { ok: true, people: 1, room: true });
    const name = at.searchParams.get('phrase')!;
    const have = this.kept.get(name) ?? 0;
    if (Number(at.searchParams.get('from')) !== have) return json(409, { have });
    this.kept.set(name, have + body!.length);
    return json(200, { text: `${have + body!.length}`, since: 0.1, heard: have + body!.length, ms: 1, asks: ['write', 0.9] });
  };
}
const server = { now: new Server() };
beforeEach(() => {
  server.now = new Server();
  vi.stubGlobal('fetch', (address: string, options: object) => server.now.answer(address, options));
});
afterEach(() => void vi.unstubAllGlobals());

const listen = (): { remote: Remote; said: [number, string, boolean][]; lost: Lost[] } => {
  const said: [number, string, boolean][] = [];
  const lost: Lost[] = [];
  return { remote: new Remote({ said: (id, text, all) => void said.push([id, text, all]), lost: (why) => void lost.push(why) }), said, lost };
};
const sound = (seconds: number): Float32Array => new Float32Array(RATE * seconds);

test('only what is new goes, one request at a time, and the end is told once', async () => {
  const { remote, said } = listen();
  remote.hear(1, sound(0.5), 0, 'pt', 'more');
  // (while that one goes: what came meanwhile goes in one)
  remote.hear(1, sound(0.7), 0, 'pt', 'more');
  remote.hear(1, sound(0.9), 0, 'pt', 'more');
  await vi.waitFor(() => expect(said).toHaveLength(2));
  remote.hear(1, sound(1), 0, 'pt', 'end');
  await vi.waitFor(() => expect(said).toHaveLength(3));
  expect(server.now.asked).toEqual(['/hear?phrase&from=0&lang=pt', '/hear?phrase&from=8000&lang=pt', '/hear?phrase&from=14400&lang=pt&well=1&end=1']);
  expect(said).toEqual([[1, '8000', false], [1, '14400', false], [1, '16000', true]]);
});

test('a mark the model makes up at the beginning is not shown', async () => {
  const { remote, said } = listen();
  const says = (text: string) => (): Response => new Response(JSON.stringify({ text, since: 0.1 }), { status: 200 });
  server.now.instead = [says('RKA4JL Vamos subir de dó até sol.'), says('RKA22G - Põe um lá.'), says('Põe um RKA4JL.')];
  remote.hear(1, sound(0.5), 0, 'pt', 'end');
  remote.hear(2, sound(0.5), 0, 'pt', 'end');
  remote.hear(3, sound(0.5), 0, 'pt', 'end');
  await vi.waitFor(() => expect(said).toHaveLength(3));
  expect(said.map(([, text]) => text)).toEqual(['Vamos subir de dó até sol.', 'Põe um lá.', 'Põe um RKA4JL.']);
});

test('a pause is told even with nothing new to send, and the end is always asked for: the careful text of the same sound may be another', async () => {
  const { remote, said } = listen();
  remote.hear(1, sound(0.5), 0, 'pt', 'more');
  await vi.waitFor(() => expect(said).toHaveLength(1));
  remote.hear(1, sound(0.5), 0, 'pt', 'pause');
  await vi.waitFor(() => expect(said).toHaveLength(2));
  remote.hear(1, sound(0.5), 0, 'pt', 'pause');
  remote.hear(1, sound(0.5), 0, 'pt', 'end');
  await vi.waitFor(() => expect(said).toHaveLength(3));
  expect(server.now.asked).toEqual(['/hear?phrase&from=0&lang=pt', '/hear?phrase&from=8000&lang=pt&well=1', '/hear?phrase&from=8000&lang=pt&well=1&end=1']);
  expect(said.map(([, , all]) => all)).toEqual([false, false, true]);
});

test('a phrase the server forgot, or whose line fell, goes again whole and no answer is lost', async () => {
  const { remote, said, lost } = listen();
  remote.hear(1, sound(0.5), 0, 'en', 'more');
  await vi.waitFor(() => expect(said).toHaveLength(1));
  server.now.kept.clear();
  server.now.instead = [null];
  remote.hear(1, sound(1), 0, 'en', 'end');
  await vi.waitFor(() => expect(said).toHaveLength(2));
  expect(said[1]).toEqual([1, '16000', true]);
  expect(server.now.asked.at(-1)).toBe('/hear?phrase&from=0&lang=en&well=1&end=1');
  expect(lost).toEqual([]);
});

test('a phrase that begins somewhere else is another one there', async () => {
  const { remote, said } = listen();
  remote.hear(1, sound(0.5), 0, 'pt', 'more');
  await vi.waitFor(() => expect(said).toHaveLength(1));
  remote.hear(1, sound(0.3), 1, 'pt', 'more');
  await vi.waitFor(() => expect(said).toHaveLength(2));
  expect(server.now.kept.size).toBe(2);
  expect(said[1]).toEqual([1, '4800', false]);
});

test('no room, or no answer four times in a row, is told once; and so it is before the first word', async () => {
  const busy = (): Response => new Response('{"busy":true}', { status: 503 });
  const one = listen();
  server.now.instead = [busy];
  one.remote.hear(1, sound(0.5), 0, 'pt', 'more');
  await vi.waitFor(() => expect(one.lost).toEqual(['busy']));
  const other = listen();
  server.now.instead = [null, null, null, null];
  other.remote.hear(1, sound(0.5), 0, 'pt', 'more');
  await vi.waitFor(() => expect(other.lost).toEqual(['off']), 5000);
  expect(other.said).toEqual([]);
  expect(await other.remote.ready()).toBe(null);
  server.now.instead = [() => new Response('{"ok":true,"people":24,"room":false}')];
  expect(await other.remote.ready()).toBe('busy');
  server.now.instead = [null];
  expect(await other.remote.ready()).toBe('off');
});

test('the sound at 48000 or 44100 comes out the same whatever the pieces, and what the recognizer cannot hear is let go', () => {
  for (const rate of [48000, 44100]) {
    const tone = (pitch: number): Float32Array => Float32Array.from({ length: rate / 2 }, (_, i) => Math.sin((2 * Math.PI * pitch * i) / rate));
    const loud = (all: Float32Array): number => Math.sqrt(all.slice(800, -800).reduce((sum, one) => sum + one * one, 0) / (all.length - 1600));
    const through = (all: Float32Array, piece: number): Float32Array => {
      const one = new Resampler(rate);
      const out: number[] = [];
      for (let at = 0; at < all.length; at += piece) out.push(...one.push(all.subarray(at, at + piece)));
      return Float32Array.from(out);
    };
    const whole = through(tone(1000), 1e6);
    expect(Math.abs(whole.length - RATE / 2)).toBeLessThan(60);
    expect(loud(whole)).toBeCloseTo(Math.SQRT1_2, 2);
    const pieces = through(tone(1000), 128);
    expect(pieces.length).toBe(whole.length);
    expect(Math.max(...pieces.map((value, i) => Math.abs(value - whole[i])))).toBeLessThan(1e-5);
    expect(loud(through(tone(10000), 128))).toBeLessThan(0.01);
  }
});

test('what the phrase asks for is told only once it is over', async () => {
  const asks: unknown[] = [];
  const remote = new Remote({ said: (_, __, ___, ____, kind) => void asks.push(kind), lost: () => {} });
  remote.hear(1, sound(0.5), 0, 'pt', 'more');
  await vi.waitFor(() => expect(asks).toHaveLength(1));
  remote.hear(1, sound(1), 0, 'pt', 'end');
  await vi.waitFor(() => expect(asks).toEqual([undefined, ['write', 0.9]]));
});
