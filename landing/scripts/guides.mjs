// The guide pages of each language (task L40), read from the site's own dictionaries, for the checks that walk every
// page: guidePages('en') is [{ name: 'open-mscz-file', path: 'open-mscz-file/' }, ...], empty where a language has none.
import { registerHooks } from 'node:module';

// The dictionaries are TypeScript with extensionless imports: Node strips the types, this adds the extension.
registerHooks({
  resolve(specifier, context, next) {
    try {
      return next(specifier, context);
    } catch (error) {
      if (specifier.startsWith('.') && !specifier.endsWith('.ts')) return next(`${specifier}.ts`, context);
      throw error;
    }
  },
});
const { GUIDES, pageLocales } = await import('../src/i18n/index.ts');

export const guidePages = (locale) =>
  Object.keys(GUIDES)
    .filter((guide) => pageLocales(guide).includes(locale))
    .map((guide) => ({ name: GUIDES[guide], path: `${GUIDES[guide]}/` }));
