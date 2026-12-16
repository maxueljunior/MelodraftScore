// The guide pages (tasks L40 and L41), read from the site's own list, for the checks that walk every page of a
// language: [{ name: 'open-mscz-file', path: 'open-mscz-file/' }, ...].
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
const { GUIDES } = await import('../src/i18n/index.ts');

export const GUIDE_PAGES = Object.values(GUIDES).map((slug) => ({ name: slug, path: `${slug}/` }));
