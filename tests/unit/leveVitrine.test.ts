// The way from the app and the site to the Vitrine (docs/VITRINE.md): each language opens its own page there.
import { expect, it, vi } from 'vitest';
import { LOCALES as SITE_LOCALES, t as siteText } from '../../landing/src/i18n';
import { SHOWN } from '../../landing/src/vitrineArt';
import { vitrineUrl } from '../../landing/src/vitrine';
import { CODES } from '../../leve/src/languages';
import { vitrineCode } from '../../leve/src/vitrine';
import { draw } from '../../vitrine/src/art';
import { LOCALES } from '../../vitrine/src/i18n';

it('opens in the language of the app, at an address that exists there', () => {
  const codes = Object.values(CODES).map(([code]) => vitrineCode(code));
  expect([...codes].sort()).toEqual([...LOCALES].sort());
  expect(vitrineUrl(vitrineCode('en_US'))).toBe('https://vitrine.melodraft.com/');
  expect(vitrineUrl(vitrineCode('pt_BR'))).toBe('https://vitrine.melodraft.com/pt-br/');
});

it('invites after an export once, and then not for 90 days, by the day alone', async () => {
  const store = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => void store.set(key, value) });
  const fresh = async () => (vi.resetModules(), import('../../leve/src/vitrine'));
  const first = await fresh();
  const day = (n: number) => new Date(2026, 11, 31 + n, 9);
  expect(first.mayInvite(day(0))).toBe(true);
  first.wasInvited(day(0));
  expect([...store]).toEqual([['leve.vitrine', '2026-12-31']]);
  expect(first.mayInvite(day(400))).toBe(false); // (never twice in a visit)
  const later = await fresh();
  expect([1, 90, 91].map((n) => later.mayInvite(day(n)))).toEqual([false, false, true]);
  store.set('leve.vitrine', 'nonsense');
  expect(later.mayInvite(day(1))).toBe(true);
  // A browser that keeps nothing: once in the visit.
  vi.stubGlobal('localStorage', undefined);
  const closed = await fresh();
  expect(closed.mayInvite()).toBe(true);
  closed.wasInvited();
  expect(closed.mayInvite()).toBe(false);
  vi.unstubAllGlobals();
});

it('shows on the site only drawings the Vitrine has, and says in every language what the app keeps and counts', () => {
  for (const file of SHOWN) expect(draw(`${file}.svg`), file).toContain('<svg');
  for (const locale of SITE_LOCALES) {
    const all = JSON.stringify(siteText(locale));
    for (const said of ['vitrine_offer', 'vitrine_open']) expect(all.split(said).length - 1, `${locale} ${said}`).toBe(1);
  }
});
