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
    description: 'Qué registra sobre ti el sitio de Notavia: nada, salvo que aceptes las cookies de Google Analytics. Cómo cambiar tu elección.',
    heading: 'Privacidad',
    lead: {
      analytics: 'Sin analítica, salvo que digas que sí.',
      none: 'Sin cookies, sin analítica.',
    },
    facts: {
      cookies: 'Cookies',
      cookiesAnalytics: 'Si aceptas',
      cookiesNone: 'Ninguna',
      analytics: 'Analítica',
      analyticsValue: 'Solo si aceptas',
      analyticsNone: 'Ninguna',
      signUp: 'Registro',
      signUpValue: 'Ninguno',
      ads: 'Anuncios',
      adsValue: 'Ninguno',
    },
    choice: {
      heading: 'Tu elección',
      body: [
        'En tu primera visita, un aviso pregunta si Google Analytics puede guardar cookies. Aceptar y Rechazar tienen el mismo tamaño, y no se carga nada de Google antes de que respondas, en ningún país.',
        'Tu respuesta se guarda en el almacenamiento local del navegador, no en una cookie, y no se envía a ninguna parte. Cámbiala aquí o con «Configurar cookies», al pie de cada página. Rechazar después de haber aceptado borra las cookies de Google Analytics de este sitio.',
      ],
      status: 'En este navegador:',
      granted: 'aceptaste',
      denied: 'rechazaste',
      none: 'aún no has elegido',
      change: 'Cambiar tu elección',
    },
    analytics: {
      heading: 'Si aceptas',
      body: [
        'Este sitio carga Google Analytics 4, un servicio de Google. Registra las páginas que abres aquí y cuándo, el sitio que te trajo, tu idioma, el tipo de dispositivo y de navegador, y una ubicación aproximada (país y ciudad) que Google deduce de tu dirección IP. Google Analytics no registra ni guarda direcciones IP.',
        'La publicidad está desactivada: Google signals y la personalización de anuncios están apagados, y no se da ningún consentimiento para anuncios. Las cifras solo muestran cuántas personas visitan y qué páginas leen.',
      ],
      cookies: 'Las cookies que guarda en este sitio:',
      gaCookie: 'Distingue las visitas del mismo navegador. Caduca a los 2 años.',
      sessionCookie: 'Guarda el estado de la visita. Caduca a los 2 años.',
      google: 'Cómo usa Google la información de los sitios que utilizan sus servicios',
    },
    declined: {
      heading: 'Si rechazas',
      body: [
        'No se carga nada de Google y no se guarda ninguna cookie. El sitio funciona igual.',
      ],
    },
    none: {
      heading: 'Sin cookies',
      body: [
        'Este sitio no guarda cookies y no carga herramientas de analítica.',
      ],
    },
    rest: {
      heading: 'Nada más',
      body: [
        'No hay registro, formulario ni publicidad en este sitio. Las fuentes y las imágenes vienen del propio sitio, no de otra empresa.',
        'Esta página trata de este sitio. La aplicación que abre trabaja con tus partituras en tu propio ordenador: se abren desde él y se guardan de vuelta en él.',
      ],
    },
  },
  consent: {
    label: 'Cookies',
    heading: '¿Contamos esta visita?',
    body: 'Si aceptas, Google Analytics guarda cookies para contar las visitas y las páginas leídas. Si rechazas, no se carga nada de Google.',
    accept: 'Aceptar',
    decline: 'Rechazar',
    more: 'Privacidad',
    settings: 'Configurar cookies',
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
