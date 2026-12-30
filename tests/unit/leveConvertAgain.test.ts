// Item L63 of docs/LEVE.md: what tells that the conversion service restarted, and the waits while it is away.
import { expect, it } from 'vitest';
import { againIn, KEPT_MS, noAnswer, unknownThere } from '../../leve/src/convertAgain';
import { settings } from '../../tools/leve/conversao/servico/config.mjs';

it('tells an answer that is not the service’s: the connection broken, or a page in its place', () => {
  for (const [status, error] of [[0, undefined], [404, undefined], [502, null], [503, undefined], [200, undefined]] as const) expect(noAnswer(status, error), `${status}`).toBe(true);
  for (const [status, error] of [
    [202, undefined], [400, undefined], [400, 'bad_request'], [404, 'not_found'], [429, 'daily_limit'], [500, 'internal'], [503, 'busy'],
  ] as const) expect(noAnswer(status, error), `${status} ${error}`).toBe(false);
});

it('takes only the service’s own word for a conversion it does not know', async () => {
  expect(await unknownThere(new Response('{"error":"not_found"}', { status: 404 }))).toBe(true);
  expect(await unknownThere(new Response('<!doctype html>404 page not found', { status: 404 }))).toBe(false);
  expect(await unknownThere(new Response('', { status: 404 }))).toBe(false);
  expect(await unknownThere(new Response('{"error":"gone"}', { status: 410 }))).toBe(false);
  expect(KEPT_MS).toBe((settings({}) as unknown as { keepJobS: number }).keepJobS * 1000);
});

it('waits longer at each try with no answer, up to 20 seconds', () => {
  const waits = [1, 2, 3, 4, 5, 6, 7, 50].map(againIn);
  expect(waits[0]).toBe(3000);
  expect(waits).toEqual([...waits].sort((a, b) => a - b));
  expect(waits.slice(-2)).toEqual([20_000, 20_000]);
  expect(againIn(0)).toBe(3000);
});
