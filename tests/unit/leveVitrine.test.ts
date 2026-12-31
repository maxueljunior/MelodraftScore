// The way from the app and the site to the Vitrine (docs/VITRINE.md): each language opens its own page there.
import { expect, it } from 'vitest';
import { vitrineUrl } from '../../landing/src/vitrine';
import { CODES } from '../../leve/src/languages';
import { vitrineCode } from '../../leve/src/vitrine';
import { LOCALES } from '../../vitrine/src/i18n';

it('opens in the language of the app, at an address that exists there', () => {
  const codes = Object.values(CODES).map(([code]) => vitrineCode(code));
  expect([...codes].sort()).toEqual([...LOCALES].sort());
  expect(vitrineUrl(vitrineCode('en_US'))).toBe('https://vitrine.melodraft.com/');
  expect(vitrineUrl(vitrineCode('pt_BR'))).toBe('https://vitrine.melodraft.com/pt-br/');
});
