import en, { type Dict } from './en';

// Provisional copy (task L3). Translation reviewed in L8.
export default {
  langName: 'Español',
  // Keys added in L5 fall back to English until L8 translates them.
  nav: {
    ...en.nav,
    label: 'Principal',
    home: 'Inicio',
    openSource: 'Código abierto',
    privacy: 'Privacidad',
    languages: 'Idioma',
  },
  cta: {
    ...en.cta,
    open: 'Abrir Notavia',
    note: 'Gratis · sin registro',
  },
  home: {
    ...en.home,
    title: 'Notavia: el editor de partituras en tu navegador, gratis',
    description:
      'Escribe y edita partituras en el navegador con el editor de partituras de escritorio. Gratis y de código abierto, sin registro y sin instalar nada.',
    heading: 'El editor de partituras de escritorio, en tu navegador.',
    lead: 'Gratis, sin registro y sin instalar nada.',
  },
  openSource: {
    title: 'Código abierto y licencia | Notavia',
    description:
      'Notavia es gratis y de código abierto bajo la GPL-3.0, hecho a partir del código de MuseScore Studio 4.7.6. Dónde obtener el código fuente completo.',
    heading: 'Código abierto y licencia',
    body: [
      'Notavia es gratis y de código abierto. No hay registro ni plan de pago.',
      'El código fuente completo (el código, el parche, las fuentes de Qt y THIRD-PARTY-NOTICES.txt) está en la página de código fuente de la aplicación.',
    ],
  },
  privacy: {
    title: 'Privacidad | Notavia',
    description: 'Cómo trata tu privacidad el sitio web de Notavia.',
    heading: 'Privacidad',
    body: ['Este sitio no guarda cookies y no carga herramientas de analítica.'],
  },
  footer: {
    origin:
      'Notavia está hecho a partir del código fuente de MuseScore Studio 4.7.6, que tiene licencia GPL-3.0. Notavia también tiene licencia GPL-3.0.',
    affiliation: 'Notavia es un proyecto independiente. No está afiliado ni respaldado por Muse Group.',
    source: 'Código fuente completo',
    license: 'GNU General Public License v3.0 (en inglés)',
  },
} satisfies Dict;
