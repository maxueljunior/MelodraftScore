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
    lead: 'Notavia es gratis y de código abierto. No hay registro ni plan de pago.',
    facts: {
      price: 'Precio',
      priceValue: 'Gratis',
      signUp: 'Registro',
      signUpValue: 'Ninguno',
      license: 'Licencia',
      builtFrom: 'Hecho de',
    },
    free: {
      heading: 'Gratis',
      body: ['Notavia no cuesta nada. No hay registro, ni cuenta, ni plan de pago: abres la aplicación y empiezas a escribir.'],
    },
    origin: {
      heading: 'De dónde viene',
      body: [
        'Notavia está hecho a partir del código fuente de MuseScore Studio 4.7.6, un programa de notación musical libre y de código abierto con licencia GPL-3.0. Los cambios de este proyecto hacen que ese programa funcione en una pestaña del navegador, con WebAssembly.',
        'Notavia también tiene licencia GPL-3.0. Puedes usarlo, estudiarlo, compartirlo y modificarlo según esa licencia. Se ofrece sin garantía.',
      ],
    },
    source: {
      heading: 'El código fuente completo',
      intro: 'Todo lo necesario para compilar el programa que ejecuta la aplicación está en la página de código fuente de la propia aplicación, servida por el mismo servidor:',
      items: [
        'el código de MuseScore Studio 4.7.6 con los cambios de este proyecto ya aplicados, y los scripts de compilación;',
        'el parche, solo con los cambios de este proyecto;',
        'las fuentes de Qt, el framework con el que está hecho el programa;',
        'THIRD-PARTY-NOTICES.txt: cada biblioteca, fuente tipográfica y sonido del programa, con su licencia.',
      ],
      link: 'Obtener el código fuente completo',
    },
    independent: {
      heading: 'Independiente',
      body: ['Notavia es un proyecto independiente. No está afiliado ni respaldado por Muse Group.'],
    },
    names: {
      heading: 'Nombres',
      body: [
        'Notavia es el nombre de este proyecto. MuseScore es una marca de MuseScore Limited. Aquí el nombre aparece solo en texto, para decir de dónde viene Notavia, y no se usa ningún logotipo de MuseScore.',
      ],
    },
    license: 'Leer la GNU General Public License v3.0 (en inglés)',
  },
  privacy: {
    title: 'Privacidad | Notavia',
    description: 'Cómo trata tu privacidad el sitio web de Notavia.',
    heading: 'Privacidad',
    body: ['Este sitio no guarda cookies y no carga herramientas de analítica.'],
  },
  footer: {
    free: 'Notavia es gratis y de código abierto. No hay registro ni plan de pago.',
    origin:
      'Notavia está hecho a partir del código fuente de MuseScore Studio 4.7.6, que tiene licencia GPL-3.0. Notavia también tiene licencia GPL-3.0.',
    affiliation: 'Notavia es un proyecto independiente. No está afiliado ni respaldado por Muse Group.',
    trademark: 'MuseScore es una marca de MuseScore Limited, citada aquí solo para decir de dónde viene Notavia.',
    source: 'Código fuente completo',
    license: 'GNU General Public License v3.0 (en inglés)',
  },
} satisfies Dict;
