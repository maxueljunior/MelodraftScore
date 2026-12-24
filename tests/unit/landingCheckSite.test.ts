// The check of the published landing (landing/scripts/check-site.mjs): a stylesheet the edge kept in gzip is a site that is well
// (item L30b of docs/LEVE.md)
import { expect, it } from 'vitest';
import { styleProblems } from '../../landing/scripts/check-site.mjs';

const kept = 'public, max-age=31536000, immutable';
const answer = (encoding?: string, cache = kept) => new Headers({ 'cache-control': cache, ...(encoding && { 'content-encoding': encoding }) });

it('takes a stylesheet in Brotli or in gzip, and refuses one not compressed, not kept or not there', () => {
  expect(styleProblems(200, answer('br'))).toEqual([]);
  expect(styleProblems(200, answer('gzip'))).toEqual([]);
  expect(styleProblems(200, answer())).toEqual([`200, null, ${kept}`]);
  expect(styleProblems(200, answer('br', 'no-cache'))).toEqual(['200, br, no-cache']);
  expect(styleProblems(404, answer('br'))).toHaveLength(1);
});
