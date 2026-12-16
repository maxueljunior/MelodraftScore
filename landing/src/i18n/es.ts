import type { Dict } from './en';

// Every key translated (task L8): no fallback to English, so `astro check` fails if one is missing.
export default {
  langName: 'Español',
  langShort: 'Español',
  nav: {
    label: 'Principal',
    home: 'Inicio',
    whatItDoes: 'Qué hace',
    openSource: 'Código abierto',
    privacy: 'Privacidad',
    languages: 'Idioma',
    skip: 'Saltar a qué hace',
    menu: 'Menú',
  },
  cta: {
    open: 'Abrir Notavia',
    note: 'Gratis · sin registro',
    stickerVerb: 'Abrir',
    stickerName: 'Notavia',
    stickerNote: 'gratis · sin registro',
  },
  home: {
    title: 'Notavia: el editor de partituras en tu navegador, gratis',
    description:
      'Escribe y edita partituras en el navegador, en el ordenador, la tableta o el teléfono. Gratis y de código abierto, sin registro y sin instalar nada.',
    heading: 'Un editor de partituras completo, en una pestaña del navegador.',
    lead: 'Gratis, sin registro y sin instalar nada.',
    edition: 'Edición gratuita',
    origin:
      'Hecho a partir del código fuente de MuseScore Studio 4.7.6, bajo la GPL-3.0. Un proyecto independiente, no afiliado ni respaldado por Muse Group.',
    compat: {
      yes: 'En ordenador, tableta y teléfono.',
      phone: 'En teléfonos: probado en un iPhone.',
      note: 'Nada que instalar. La primera visita descarga unos 5 MB, y los sonidos unos 11 MB más la primera vez que reproduces. Después se abre desde la caché.',
    },
    pull: 'Sacar la aplicación de la funda',
    catalog: {
      number: 'Catálogo n.º',
      edition: 'Edición',
      editionValue: 'Gratis',
      signUp: 'Registro',
      signUpValue: 'Ninguno',
      license: 'Licencia',
    },
    recordAlt:
      'Notavia con la «Oda a la alegría» abierta en tres ventanas, del tamaño de un ordenador, una tableta y un teléfono: la misma partitura en las tres, rodeada en la del ordenador por los menús, la barra de notas y las paletas.',
    videoLabel:
      'Notavia reproduciendo la «Oda a la alegría» en ventanas del tamaño de un ordenador, una tableta y un teléfono: en las tres, el cursor de reproducción recorre a la vez los cuatro primeros compases.',
    ogImageAlt:
      'La portada de Notavia: la funda azul cobalto de un disco con el nombre y una partitura, la app real saliendo de ella y una pegatina naranja Abrir Notavia.',
    play: 'Reproducir el clip',
    pause: 'Pausar el clip',
    soundOn: 'Activar el sonido',
    soundOff: 'Quitar el sonido',
    sides: {
      heading: 'Qué hace',
      intro: 'El grabado, los menús y los atajos del programa de escritorio, en una interfaz diseñada para ordenador, tableta y teléfono.',
      a: {
        side: 'Cara A',
        title: 'Escribir',
        tracks: [
          {
            title: 'La entrada de notas, entera',
            detail: 'Notas, grupos irregulares, matices y articulaciones, desde el teclado, las paletas o el panel Propiedades.',
          },
          {
            title: 'Palabras sobre la música',
            detail: 'Letras, cifrado de acordes y textos, y cambios de tonalidad, de compás y de tempo en mitad de la partitura.',
          },
          {
            title: 'Partitura nueva, desde cero o con una plantilla',
            detail: 'El asistente de Nueva partitura, con las 41 plantillas de la aplicación de escritorio en las mismas ocho categorías.',
          },
          {
            title: 'Particellas',
            detail: 'Crea las particellas, edita cada una y guárdalas todas en el mismo archivo.',
          },
          {
            title: 'Todos los paneles',
            detail: 'Paletas, Propiedades, Línea de tiempo, Teclado de piano, Navegador, Historial, Filtro de selección, Paleta maestra y espacios de trabajo.',
          },
          {
            title: 'Un teclado MIDI',
            detail: 'Toca las notas desde un teclado conectado al equipo. No en Safari, que no da MIDI a las páginas.',
          },
          {
            title: 'Un dedo, o un lápiz',
            detail: 'En una tableta o un teléfono: botones más grandes, teclas táctiles para escribir las notas, una pulsación larga para el menú del clic derecho y un lápiz que funciona como el ratón.',
          },
          {
            title: 'Plugins',
            detail: 'Los siete que trae la aplicación de escritorio, y otros que instalas tú.',
          },
        ],
      },
      b: {
        side: 'Cara B',
        title: 'Escuchar y compartir',
        tracks: [
          {
            title: 'Reproducción',
            detail: 'Desde el principio, una nota o una selección, con bucle, metrónomo, cuenta previa y la velocidad de reproducción.',
          },
          {
            title: 'El mezclador',
            detail: 'Volumen, panorama, silencio y solo de cada instrumento, su sonido, la reverberación y los medidores de nivel.',
          },
          {
            title: 'Tus archivos, en tu dispositivo',
            detail: 'Abre lo que abre la aplicación de escritorio, empezando por .mscz y MusicXML, y guarda de vuelta en tu dispositivo. No se sube nada.',
          },
          {
            title: 'Exportar',
            detail: 'PDF, PNG, SVG, MIDI, MusicXML, MEI, MNX, braille y LRC.',
          },
          {
            title: 'Audio y vídeo',
            detail: 'MP3, WAV, OGG, FLAC y AAC, y un vídeo MP4 de la partitura mientras suena.',
          },
          {
            title: 'Imprimir',
            detail: 'Con el cuadro de impresión del navegador, con las mismas páginas que la aplicación de escritorio.',
          },
          {
            title: 'Guardado automático',
            detail: 'Cada cinco minutos queda una copia en tu navegador. Si la pestaña se cierra antes de que guardes, la próxima visita te la devuelve.',
          },
          {
            title: 'Siete idiomas',
            detail: 'La interfaz viene en inglés, portugués, español, francés, alemán, japonés y chino.',
          },
        ],
      },
    },
    obi: ['NTV 4.7.6', 'Gratis', 'Sin registro', 'Nada que instalar', 'Ordenador, tableta y teléfono', 'GPL-3.0'],
    faq: {
      side: 'Cara C',
      title: 'Preguntas',
      items: [
        {
          q: '¿Qué es Notavia?',
          a: 'Notavia es un editor de partituras gratuito que funciona en una pestaña del navegador, en el ordenador, la tableta o el teléfono. Está hecho con el código fuente de MuseScore Studio 4.7.6: el mismo grabado, los mismos archivos, los mismos menús y atajos, en una interfaz propia.',
        },
        {
          q: '¿Notavia es gratis?',
          a: 'Sí. Notavia es gratis y de código abierto, bajo la GPL-3.0. No hay registro, ni cuenta, ni plan de pago.',
        },
        {
          q: '¿Tengo que instalar algo?',
          a: 'No. Notavia se abre en el navegador. La primera visita descarga unos 5 MB, y los sonidos unos 11 MB más la primera vez que reproduces. Después se abre desde la caché del navegador.',
        },
        {
          q: '¿Funciona en un Chromebook, una tableta o un teléfono?',
          a: 'Sí. Funciona en ordenadores, Chromebook incluido, y en tabletas y teléfonos, con botones más grandes, teclas táctiles para escribir las notas y un lápiz que funciona como el ratón. El teléfono en el que se ha probado es un iPhone.',
        },
        {
          q: '¿Abre archivos de MuseScore?',
          a: 'Sí. Notavia abre lo que abre el programa de escritorio, desde .mscz y MusicXML, y guarda de vuelta en tu dispositivo.',
        },
        {
          q: '¿A qué formatos puedo exportar?',
          a: 'PDF, PNG, SVG, MIDI, MusicXML, MEI, MNX, Braille y LRC; audio en MP3, WAV, OGG, FLAC y AAC; y un vídeo MP4 de la partitura mientras suena.',
        },
        {
          q: '¿Dónde se guardan mis partituras?',
          a: 'En tu propio dispositivo: las partituras se abren desde él y se guardan de vuelta en él, y no se sube nada. Si la pestaña se cierra antes de guardar, la próxima visita te ofrece la última copia, que el navegador guarda cada cinco minutos.',
        },
        {
          q: '¿Qué deja fuera la versión del navegador?',
          a: 'Muse Sounds y Muse Sampler, los plugins VST, Muse Hub, tus propios SoundFonts y las cuentas de MuseScore.com y Audio.com, con lo que guardan y publican en la nube.',
        },
        {
          q: '¿Notavia es MuseScore?',
          a: 'No. Notavia es un proyecto independiente hecho con el código fuente de MuseScore Studio 4.7.6, que tiene licencia GPL-3.0. No está afiliado a Muse Group ni respaldado por ella.',
        },
      ],
    },
    notes: {
      heading: 'Notas del disco',
      body: [
        'Hay equipos en los que no se puede instalar nada: el del colegio, el de la oficina, un Chromebook, una tableta. Notavia es para ellos. Es un editor de partituras completo que funciona en una pestaña del navegador, y que va contigo en el teléfono.',
        'No es una imitación. Notavia está hecho a partir del código fuente de MuseScore Studio 4.7.6, que tiene licencia GPL-3.0, y Notavia también tiene licencia GPL-3.0. La notación y el sonido salen de los motores de ese mismo programa; la interfaz que los rodea es de Notavia. El código fuente completo está en el repositorio del proyecto en GitHub.',
        'Es gratis y de código abierto. No hay registro ni plan de pago. Tus partituras se abren desde tu dispositivo y se guardan de vuelta en él.',
        'Notavia es un proyecto independiente. No está afiliado ni respaldado por Muse Group.',
      ],
      absent: 'Lo que se queda fuera del navegador: Muse Sounds y Muse Sampler, los plugins VST, Muse Hub, tus propios SoundFonts y las cuentas de MuseScore.com y Audio.com, con lo que guardan y publican en la nube.',
      source: 'Obtener el código fuente completo',
      more: 'Código abierto y licencia',
      trademark: 'MuseScore es una marca de MuseScore Limited. El nombre aparece aquí solo para decir de dónde viene Notavia.',
    },
    close: {
      heading: 'Nada que instalar. Nada que pagar.',
    },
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
        'Notavia está hecho a partir del código fuente de MuseScore Studio 4.7.6, un programa de notación musical libre y de código abierto con licencia GPL-3.0. Los motores de notación y de sonido de ese programa funcionan en una pestaña del navegador, con WebAssembly, dentro de una interfaz hecha por este proyecto.',
        'Notavia también tiene licencia GPL-3.0. Puedes usarlo, estudiarlo, compartirlo y modificarlo según esa licencia. Se ofrece sin garantía.',
      ],
      absent: 'Lo que se queda fuera del navegador: Muse Sounds y Muse Sampler, los plugins VST, Muse Hub, tus propios SoundFonts y las cuentas de MuseScore.com y Audio.com, con lo que guardan y publican en la nube.',
    },
    source: {
      heading: 'El código fuente completo',
      body: 'El código fuente completo de Notavia, bajo la GPL-3.0, está en el repositorio del proyecto en GitHub.',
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
    descriptionNone: 'El sitio de Notavia no guarda cookies y no carga herramientas de analítica. No hay registro, formulario ni publicidad.',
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
        'Esta página trata de este sitio. La aplicación que abre trabaja con tus partituras en tu propio dispositivo: se abren desde él y se guardan de vuelta en él, y no se sube nada.',
      ],
    },
    contact: {
      heading: 'Contacto',
      body: 'Quién es responsable de este sitio, y adónde escribir con cualquier pregunta sobre la privacidad aquí:',
    },
  },
  notFound: {
    title: 'Página no encontrada | Notavia',
    description: 'No hay ninguna página en esta dirección del sitio de Notavia. Vuelve a la página de inicio o abre la aplicación.',
    heading: 'No está en este disco',
    lead: 'No hay ninguna página en esta dirección. Puede que se haya movido, o que tenga una letra mal.',
    facts: {
      track: 'Pista',
      onRecord: 'En este disco',
      onRecordValue: 'No',
    },
    ways: {
      heading: 'Adónde ir',
      home: 'Volver a la página de inicio',
      homeDetail: 'Qué es Notavia y qué hace.',
      appDetail: 'El propio editor de partituras, gratis y sin registro.',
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
