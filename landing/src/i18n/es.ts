import type { Dict } from './en';
import { CATALOG_NUMBER } from '../version.ts';

// Every key translated (task L8): no fallback to English, so `astro check` fails if one is missing.
export default {
  langName: 'Español',
  langShort: 'Español',
  nav: {
    label: 'Principal',
    home: 'Inicio',
    whatItDoes: 'Qué hace',
    supporters: 'Quién lo usa',
    openSource: 'Código abierto',
    privacy: 'Privacidad',
    cookies: 'Política de cookies',
    languages: 'Idioma',
    skip: 'Saltar a qué hace',
    menu: 'Menú',
  },
  cta: {
    open: 'Abrir Melodraft',
    note: 'Gratis · sin registro',
    stickerVerb: 'Abrir',
    stickerName: 'Melodraft',
    stickerNote: 'gratis · sin registro',
  },
  home: {
    title: 'Melodraft: editor de partituras gratis y conversor con IA',
    description:
      'Escribe y edita partituras en el navegador, y convierte una foto, un PDF o un audio en partitura con IA. En el ordenador, la tableta o el teléfono. Gratis y sin registro.',
    heading: 'Un editor de partituras completo, en una pestaña del navegador.',
    lead: 'Gratis, sin registro y sin instalar nada.',
    edition: 'Edición gratuita',
    origin:
      'Hecho a partir del código fuente de MuseScore Studio 4.7.6, bajo la GPL-3.0. Un proyecto independiente, no afiliado ni respaldado por Muse Group.',
    compat: {
      yes: 'En ordenador, tableta y teléfono.',
      phone: 'En teléfonos: probado en un iPhone.',
      note: 'Nada que instalar. La primera visita descarga unos 5 MB, y los sonidos unos 11 MB más al reproducir. Después se abre desde la caché.',
      /** On the first screen, under the notice: a link to the Convert file insert (task L65). */
      convert: 'Foto, PDF o audio en partitura, con IA',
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
      'Melodraft con la «Oda a la alegría» abierta en tres ventanas, del tamaño de un ordenador, una tableta y un teléfono: la misma partitura en las tres, rodeada en la del ordenador por los menús, la barra de notas y las paletas.',
    videoLabel:
      'Melodraft reproduciendo la «Oda a la alegría» en ventanas del tamaño de un ordenador, una tableta y un teléfono: en las tres, el cursor de reproducción recorre a la vez los cuatro primeros compases.',
    ogImageAlt:
      'La portada de Melodraft: la funda azul cobalto de un disco con el nombre y una partitura, la app real saliendo de ella y una pegatina naranja Abrir Melodraft. Foto, PDF o audio en partitura, con IA.',
    play: 'Reproducir el clip',
    pause: 'Pausar el clip',
    soundOn: 'Activar el sonido',
    soundOff: 'Quitar el sonido',
    // Who uses Melodraft and approves of it (src/supporters.ts has the names and the links): that, and only what each one
    // says of themselves.
    supporters: {
      heading: 'Quién lo usa y lo aprueba',
      website: 'Sitio web',
      people: {
        alvaro: {
          role: 'Violinista y profesor de violín.',
          approves: 'Usa y recomienda Melodraft.',
          body: [
            'Álvaro es licenciado en Música y especialista en Docencia de la Educación Superior. Forma parte de la Orquestra Joseense y es uno de los fundadores del Centro Musical Ysaÿe®.',
            'Al frente del proyecto La Folia, trabaja en la educación musical con clases en línea, contenidos didácticos y herramientas digitales para el estudio de la música. Su trabajo reúne a más de 90 000 seguidores en las redes sociales.',
          ],
          logoAlt: 'Logotipo de La Folia: una letra L dorada y ornamentada, con un cuaderno y una pluma, sobre negro, dentro de un aro dorado.',
        },
      },
    },
    // The way to the Vitrine (docs/VITRINE.md): the wall where one sees oneself, after "Used and approved by", and the
    // invitation at the end of the guides. The button and the kinds of people are the Vitrine's own words (vitrine/src/i18n).
    vitrine: {
      heading: 'Aparece en la Vitrine',
      lead: 'Una página solo tuya, con foto, contactos y lo que tocas, para que alumnos y bandas te encuentren.',
      label: 'Mira cómo queda: escribe tu nombre',
      name: 'Tu nombre',
      placeholder: 'Tu nombre o el de la banda',
      kind: 'Lo que eres',
      small: 'Gratis. Solo quien publica crea una cuenta: el editor sigue sin registro.',
      teach: {
        heading: '¿Das clases?',
        lead: 'Que te encuentre quien busca clases en tu ciudad o en línea. Gratis, en la Vitrine de Melodraft.',
      },
    },
    // Convert file (task L63): the insert between “Used and approved by” and the obi. Only what the app does today,
    // checked against leve/src/convertTexts.ts and the band on the app’s Home (leve/src/i18n.ts, cvb…); the small print
    // agrees with privacy.convert. The picture is a drawing made from the app’s own engraving, and says so.
    convert: {
      spine: 'Convertir archivo',
      formats: 'Foto · PDF · Audio',
      heading: 'Foto, PDF o audio, conver­tidos en partitura con IA.',
      /** The words of the heading printed in cobalt, as they stand in it. */
      ai: 'con IA.',
      lead: 'La IA lee la página o escucha la grabación, escribe las notas y abre la partitura, lista para editar, reproducir y exportar. Falla en algunas notas: conviene revisarla.',
      sourcesLabel: 'Lo que entra',
      beta: 'Beta',
      // D1 to D5, in this order: a photo, a PDF, a piano recording, another instrument or a voice, a tab's sound.
      sources: [
        {
          title: 'Una foto de una partitura impresa',
          detail: 'Hecha con el teléfono: una imagen de la página.',
          tag: 'Foto',
          caption: 'A la izquierda, una página impresa tal como la muestra una foto de teléfono; a la derecha, los mismos compases en una partitura de Melodraft.',
        },
        {
          title: 'Un PDF',
          detail: 'Descargado o escaneado.',
          tag: 'PDF',
          caption: 'A la izquierda, la página de un PDF escaneado; a la derecha, los mismos compases en una partitura de Melodraft.',
        },
        {
          title: 'Una grabación de piano',
          detail: 'Lo más preciso: sale una partitura de piano.',
          tag: 'Piano',
          caption: 'A la izquierda, el sonido de un piano; a la derecha, una partitura de piano, como la escribe Melodraft.',
        },
        {
          title: 'Otro instrumento, o una voz',
          detail: 'Un pentagrama por cada instrumento que oiga: un buen borrador para revisar.',
          tag: 'Audio',
          caption: 'A la izquierda, el sonido de un violín; a la derecha, un pentagrama, como Melodraft escribe uno por instrumento.',
        },
        {
          title: 'El sonido de otra pestaña',
          detail: 'Graba lo que suena en una pestaña: solo en Chrome y Edge, en un ordenador.',
          tag: 'Pestaña',
          caption: 'A la izquierda, el sonido de una pestaña que está sonando; a la derecha, la partitura, como la escribe Melodraft.',
        },
      ],
      captionLead: 'Arrastra la línea.',
      drawing: 'Un dibujo, hecho con el grabado de la propia aplicación.',
      drag: 'Arrastra',
      slider: 'La línea entre lo que entra y la partitura',
      value: '{in} {a} %, partitura {b} %',
      score: 'Partitura',
      youtube: {
        heading: '¿De un vídeo de YouTube? No hay enlace que pegar.',
        steps: ['Elige un audio o un vídeo que ya tengas.', 'O graba el sonido de la pestaña del vídeo, en Chrome o Edge, en un ordenador.'],
      },
      fine: 'La foto, el PDF y el audio van al servicio de conversión de Melodraft y no entrenan ninguna IA. Se borran una vez convertidos, salvo que elijas enviarnos uno para ayudar a mejorar. En Chrome y Edge, en un ordenador, una foto o un PDF se pueden convertir en el propio navegador.',
      privacy: 'Qué se envía y por cuánto tiempo',
      // The stamp's three lines: it opens the app's Home, where the Convert file band is (DESIGN.md, the One Sticker Rule).
      stamp: { verb: 'Convertir', name: 'un archivo', note: 'gratis · sin cuenta' },
    },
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
            title: 'Tus archivos son tuyos',
            detail: 'Abre lo que abre la aplicación de escritorio, empezando por .mscz y MusicXML, y guarda de vuelta en tu dispositivo o, si quieres, en tu propio Google Drive u OneDrive. Abrir y guardar no nos envía nada.',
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
    obi: [CATALOG_NUMBER, 'Gratis', 'Sin registro', 'Nada que instalar', 'Ordenador, tableta y teléfono', 'GPL-3.0'],
    faq: {
      side: 'Cara C',
      title: 'Preguntas',
      items: [
        {
          q: '¿Qué es Melodraft?',
          a: 'Melodraft es un editor de partituras gratuito que funciona en una pestaña del navegador, en el ordenador, la tableta o el teléfono. Está hecho con el código fuente de MuseScore Studio 4.7.6: el mismo grabado, los mismos archivos, los mismos menús y atajos, en una interfaz propia.',
        },
        {
          q: '¿Melodraft es gratis?',
          a: 'Sí. Melodraft es gratis y de código abierto, bajo la GPL-3.0. No hay registro, ni cuenta, ni plan de pago. Solo quien publica un perfil en la Vitrine, su página para músicos, crea una cuenta allí.',
        },
        {
          q: '¿Tengo que instalar algo?',
          a: 'No. Melodraft se abre en el navegador. La primera visita descarga unos 5 MB, y los sonidos unos 11 MB más la primera vez que reproduces. Después se abre desde la caché del navegador.',
        },
        {
          q: '¿Funciona en un Chromebook, una tableta o un teléfono?',
          a: 'Sí. Funciona en ordenadores, y en tabletas y teléfonos con botones más grandes, teclas táctiles para escribir las notas y un lápiz que funciona como el ratón. Se ejecuta en Chrome, el navegador del Chromebook, pero todavía no se ha probado en un Chromebook. El teléfono en el que se ha probado es un iPhone.',
        },
        {
          q: '¿Abre archivos de MuseScore?',
          a: 'Sí. Melodraft abre lo que abre el programa de escritorio, desde .mscz y MusicXML, y guarda de vuelta en tu dispositivo.',
        },
        {
          q: '¿Puede convertir una foto, un PDF o un audio en partitura?',
          a: 'Sí, con IA. Melodraft tiene un conversor de partituras con IA, gratis: en la aplicación, Archivo › Convert file lee la foto de una partitura impresa o un PDF, o escucha una grabación, y abre en una pestaña nueva una partitura que puedes editar. Con el audio, el piano es lo más preciso; otros instrumentos y las voces salen como un borrador. La IA falla en algunas notas, así que revisa la partitura antes de usarla. Hay un límite de conversiones al día.',
        },
        {
          q: '¿Dónde usa IA Melodraft?',
          a: 'Solo para convertir archivos. Ahí, modelos de IA leen la foto o el PDF, o escuchan el audio, y escriben las notas que contiene: no componen. La edición, el grabado y la reproducción no usan IA. Los archivos que conviertes no se usan para entrenar ninguna IA. Se borran después, salvo que elijas enviarnos uno para ayudar a mejorar.',
        },
        {
          q: '¿A qué formatos puedo exportar?',
          a: 'PDF, PNG, SVG, MIDI, MusicXML, MEI, MNX, Braille y LRC; audio en MP3, WAV, OGG, FLAC y AAC; y un vídeo MP4 de la partitura mientras suena.',
        },
        {
          q: '¿Dónde se guardan mis partituras?',
          a: 'En tu propio dispositivo o, si quieres, en tu propio Google Drive u OneDrive. En los dos casos, abrir y guardar no nos envía nada. Si la pestaña se cierra antes de guardar, la próxima visita te ofrece la última copia, que el navegador guarda cada cinco minutos.',
        },
        {
          q: '¿Puedo abrir mis partituras en otro ordenador?',
          a: 'Sí. Guarda la partitura en tu Google Drive u OneDrive, con la flecha al lado de Guardar, y ábrela en el otro ordenador desde la pestaña con ese nombre, en Inicio. No es sincronización: un cambio se guarda allí cuando haces clic en Guardar.',
        },
        {
          q: '¿Qué deja fuera la versión del navegador?',
          a: 'Muse Sounds y Muse Sampler, los plugins VST, Muse Hub, tus propios SoundFonts y las cuentas de MuseScore.com y Audio.com, con lo que guardan y publican en la nube.',
        },
        {
          q: '¿Melodraft es MuseScore?',
          a: 'No. Melodraft es un proyecto independiente hecho con el código fuente de MuseScore Studio 4.7.6, que tiene licencia GPL-3.0. No está afiliado a Muse Group ni respaldado por ella.',
        },
      ],
    },
    notes: {
      heading: 'Notas del disco',
      body: [
        'Hay equipos en los que no se puede instalar nada: el del colegio, el de la oficina, un Chromebook, una tableta. Melodraft es para ellos. Es un editor de partituras completo que funciona en una pestaña del navegador, y que va contigo en el teléfono.',
        'No es una imitación. Melodraft está hecho a partir del código fuente de MuseScore Studio 4.7.6, que tiene licencia GPL-3.0, y Melodraft también tiene licencia GPL-3.0. La notación y el sonido salen de los motores de ese mismo programa; la interfaz que los rodea es de Melodraft. El código fuente completo está en el repositorio del proyecto en GitHub.',
        'Es gratis y de código abierto. No hay registro ni plan de pago. Tus partituras se abren desde tu dispositivo y se guardan de vuelta en él, o en tu propio Google Drive u OneDrive.',
        'Melodraft es un proyecto independiente. No está afiliado ni respaldado por Muse Group.',
      ],
      absent: 'Lo que se queda fuera del navegador: Muse Sounds y Muse Sampler, los plugins VST, Muse Hub, tus propios SoundFonts y las cuentas de MuseScore.com y Audio.com, con lo que guardan y publican en la nube.',
      source: 'Obtener el código fuente completo',
      more: 'Código abierto y licencia',
      trademark: 'MuseScore es una marca de MuseScore Limited. El nombre aparece aquí solo para decir de dónde viene Melodraft.',
    },
    close: {
      heading: 'Nada que instalar. Nada que pagar.',
    },
  },
  openSource: {
    title: 'Código abierto y licencia | Melodraft',
    description:
      'Melodraft es gratis y de código abierto bajo la GPL-3.0, hecho a partir del código de MuseScore Studio 4.7.6. Dónde obtener el código fuente completo.',
    heading: 'Código abierto y licencia',
    lead: 'Melodraft es gratis y de código abierto. No hay registro ni plan de pago.',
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
      body: ['Melodraft no cuesta nada. No hay registro, ni cuenta, ni plan de pago: abres la aplicación y empiezas a escribir.'],
    },
    origin: {
      heading: 'De dónde viene',
      body: [
        'Melodraft está hecho a partir del código fuente de MuseScore Studio 4.7.6, un programa de notación musical libre y de código abierto con licencia GPL-3.0. Los motores de notación y de sonido de ese programa funcionan en una pestaña del navegador, con WebAssembly, dentro de una interfaz hecha por este proyecto.',
        'Melodraft también tiene licencia GPL-3.0. Puedes usarlo, estudiarlo, compartirlo y modificarlo según esa licencia. Se ofrece sin garantía.',
      ],
      absent: 'Lo que se queda fuera del navegador: Muse Sounds y Muse Sampler, los plugins VST, Muse Hub, tus propios SoundFonts y las cuentas de MuseScore.com y Audio.com, con lo que guardan y publican en la nube.',
    },
    source: {
      heading: 'El código fuente completo',
      body: 'El código fuente completo de Melodraft, bajo la GPL-3.0, está en el repositorio del proyecto en GitHub.',
      link: 'Obtener el código fuente completo',
    },
    independent: {
      heading: 'Independiente',
      body: ['Melodraft es un proyecto independiente. No está afiliado ni respaldado por Muse Group.'],
    },
    names: {
      heading: 'Nombres',
      body: [
        'Melodraft es el nombre de este proyecto. MuseScore es una marca de MuseScore Limited. Aquí el nombre aparece solo en texto, para decir de dónde viene Melodraft, y no se usa ningún logotipo de MuseScore.',
      ],
    },
    license: 'Leer la GNU General Public License v3.0 (en inglés)',
  },
  // The guide pages (task L41), written for what people search for in this language. Only the facts of en.ts.
  guides: {
    heading: 'Sencillos',
    intro: 'Una pregunta por página.',
    plates: {
      scan: {
        label: 'Una foto de una página y la partitura hecha a partir de ella, compás a compás',
        photo: 'Foto',
        score: 'Partitura',
        again: 'Leer de nuevo',
        previous: 'Compás anterior',
        next: 'Compás siguiente',
        bar: 'Compás {n} de {total}',
        captionLead: 'Elige un compás, en la foto o en la partitura.',
        caption:
          'Se ilumina en las dos, como en la aplicación. La foto de la página impresa es simulada; la partitura es lo que el Convertidor escribió a partir de esa misma imagen, sin corregir.',
      },
      audio: {
        label: 'Una grabación de piano y la partitura hecha a partir de ella',
        play: 'Reproducir',
        pause: 'Pausar',
        position: 'Posición en la grabación',
        clock: '{now} de {total}',
        captionLead: 'Pulsa «Reproducir»: cada nota se escribe cuando suena.',
        caption:
          'La grabación es un minueto de Petzold, tocado por el piano de la propia aplicación; la partitura es lo que el Convertidor escribió a partir de ese mismo archivo, sin corregir.',
      },
      online: {
        label: 'Un pentagrama y un piano para probar',
        hear: 'Escuchar',
        stop: 'Parar',
        again: 'Empezar de nuevo',
        keys: 'Teclas del piano',
        written: '{note}: nota {n} de {total}',
        names: ['Do', 'Re', 'Mi', 'Fa', 'Sol', 'La', 'Si'],
        captionLead: 'Pulsa las teclas y escribe.',
        caption:
          'Después de la primera, también funcionan las letras de la A a la G de tu teclado. Las notas claras son el «Himno a la alegría»: síguelas o escribe tu propia música. El editor completo está a un clic.',
      },
    },
    pages: {
      scan: {
        title: 'Convertir PDF o foto en partitura, gratis | Melodraft',
        description:
          'Convierte un PDF o una foto de una partitura impresa en una partitura para editar, escuchar y exportar a MusicXML, con IA, en el navegador. Gratis, sin registro.',
        heading: 'De PDF o foto a partitura',
        lead: 'La IA lee la página impresa y escribe las notas, listas para revisar, escuchar y cambiar.',
        link: 'Convertir PDF o foto en partitura',
        facts: [
          { term: 'Acepta', value: 'PDF, JPG, PNG' },
          { term: 'Da', value: 'Partitura editable' },
          { term: 'Precio', value: 'Gratis' },
          { term: 'Registro', value: 'Ninguno' },
        ],
        figure: {
          alt: 'Melodraft después de convertir una foto de «Für Elise»: la partitura en el centro, la foto al lado, en el panel del original, y el mismo compás marcado en las dos.',
          caption: 'En la aplicación: la partitura, el original al lado y un compás marcado en los dos.',
        },
        entries: [
          {
            heading: 'Cómo convertirla',
            steps: [
              'Abre Melodraft y pulsa «Convertir un archivo».',
              'Pulsa «Seleccionar» y elige un PDF, o hasta 10 fotos de las páginas. En un teléfono, «Hacer una foto» abre la cámara.',
              'Pulsa «Convertir». La partitura se abre en una pestaña nueva, con el original al lado.',
            ],
          },
          {
            heading: 'Compárala con la página',
            body: [
              'La IA falla en algunas notas. Selecciona un compás en la partitura o en el original y queda marcado en los dos: así es fácil encontrar el error. Corrígelo ahí mismo y reproduce la partitura para escucharla.',
            ],
          },
          {
            heading: 'Qué lee',
            body: [
              'Partituras impresas: las notas y los silencios, las claves, la armadura, el compás, el título y el tempo impreso. También lee la letra y pone cada sílaba bajo su nota. Solo en alfabeto latino, y puede que tengas que corregir alguna sílaba.',
              'Para una buena foto, encuadra la página entera, desde arriba y con buena luz. La foto de una pantalla sale peor que la de un papel.',
            ],
          },
          {
            heading: 'Adónde va tu archivo',
            body: [
              'Al servicio de conversión de Melodraft, que lo borra una vez convertido, salvo que elijas enviárnoslo para ayudar a mejorar. No entrena ninguna IA. En Chrome y Edge, en un ordenador, una foto o un PDF se pueden convertir en el propio navegador.',
              'No hay cuenta ni nada que pagar, solo un límite de conversiones al día.',
            ],
          },
        ],
        question: {
          q: '¿Cómo paso un PDF a MusicXML?',
          a: 'Convierte el PDF, revisa la partitura, pulsa «Exportar» y elige MusicXML. En la misma ventana también sale como MIDI, MP3 o un PDF limpio.',
        },
      },
      audio: {
        title: 'Convertir audio en partitura con IA, gratis | Melodraft',
        description:
          'Convierte una grabación de piano, voz u otros instrumentos en una partitura editable, con IA, en el navegador. MP3, WAV, FLAC o M4A. Gratis, sin registro.',
        heading: 'De audio a partitura',
        lead: 'La IA escucha la grabación y escribe las notas: un primer borrador para corregir, escuchar e imprimir.',
        link: 'Convertir audio en partitura',
        facts: [
          { term: 'Acepta', value: 'MP3, WAV, FLAC, M4A, AAC y vídeo' },
          { term: 'Duración', value: 'Hasta 10 min' },
          { term: 'Precio', value: 'Gratis' },
          { term: 'Registro', value: 'Ninguno' },
        ],
        figure: {
          alt: 'La ventana de Melodraft que convierte audio en partitura: el archivo elegido y, en la pregunta sobre qué suena en el audio, tres respuestas: piano, voz y otros instrumentos.',
          caption: 'En la aplicación: el archivo, y lo que suena en él.',
        },
        entries: [
          {
            heading: 'Cómo convertirla',
            steps: [
              'Abre Melodraft y pulsa «Convertir un archivo».',
              'Pulsa «Seleccionar» y elige un archivo MP3, WAV, FLAC, M4A (el de Notas de Voz del iPhone) o AAC, o un vídeo MP4, MOV, M4V o WEBM, de hasta 10 minutos.',
              'Di qué suena en él, «Piano», «Voz» u «Otros instrumentos», y pulsa «Convertir». La partitura se abre en una pestaña nueva.',
            ],
          },
          {
            heading: 'Qué sale mejor',
            body: [
              'El piano es lo más preciso, y sale como partitura de piano. Voz es para una persona que canta sola, sin acompañamiento.',
              'Los otros instrumentos reciben un pentagrama cada uno: cuerdas, vientos, un coro o una banda. Cuantos menos sean, mejor sale.',
            ],
          },
          {
            heading: 'Un borrador, no la versión final',
            body: [
              'La conversión de audio está en beta, y la IA falla en algunas notas y ritmos. La partitura se abre en un editor completo: escúchala, compárala con la grabación y corrige lo que haga falta.',
              'Cuando esté bien, imprímela o expórtala como PDF, MusicXML o MIDI.',
            ],
          },
          {
            heading: 'Adónde va tu archivo',
            body: [
              'Al servicio de conversión de Melodraft, que lo borra una vez convertido, salvo que elijas enviárnoslo para ayudar a mejorar. No entrena ninguna IA. De un vídeo solo se envía el sonido: la imagen se queda en tu dispositivo.',
              'No hay cuenta ni nada que pagar, solo un límite de conversiones al día.',
            ],
          },
        ],
        question: {
          q: '¿Puedo pasar un vídeo de YouTube a partitura?',
          a: 'No hay enlace que pegar. Elige un archivo de audio o de vídeo que ya tengas o, en Chrome o Edge en un ordenador, usa «Grabar una pestaña» para grabar el sonido de la pestaña donde se reproduce el vídeo.',
        },
      },
      online: {
        title: 'Crear partituras online, gratis y sin registro | Melodraft',
        description:
          'Crea partituras online en un editor completo: notas, letra, acordes, particellas y reproducción, en el navegador. Gratis, sin registro y sin instalar nada.',
        heading: 'Escribe partituras online',
        lead: 'Pruébalo aquí mismo. Después, abre el editor completo: gratis y sin cuenta.',
        link: 'Escribir partituras online',
        facts: [
          { term: 'Funciona en', value: 'El navegador' },
          { term: 'Guarda en', value: '.mscz' },
          { term: 'Precio', value: 'Gratis' },
          { term: 'Registro', value: 'Ninguno' },
        ],
        figure: {
          alt: 'Melodraft con las primeras notas del «Himno a la alegría» en una partitura nueva: la barra con las figuras, las paletas y el pentagrama con el cursor de entrada.',
          caption: 'Las mismas primeras notas, en la aplicación.',
        },
        entries: [
          {
            heading: 'Tu primera partitura',
            steps: [
              'Abre Melodraft y pulsa «Nueva partitura». Elige una plantilla o tus instrumentos.',
              'Pulsa N, elige una figura y escribe las notas, de la A (la) a la G (sol). En un teléfono o una tableta, toca las letras.',
              'Reproduce la partitura para escucharla.',
            ],
          },
          {
            heading: 'Un editor completo',
            body: [
              'Grupos irregulares, matices, letra, cifrado de acordes, tablatura y particellas, con reproducción y mezclador. Melodraft está hecho del código fuente de MuseScore Studio 4.7.6, con los mismos menús y atajos.',
            ],
          },
          {
            heading: 'Tu música es tuya',
            body: [
              'Lo que escribes se queda en tu dispositivo, o en tu propio Google Drive u OneDrive si lo guardas allí: no se nos envía. Guárdalo como .mscz, imprímelo o expórtalo como PDF, MusicXML, MIDI o MP3.',
            ],
          },
          {
            heading: 'En cualquier pantalla',
            body: [
              'Es el mismo editor en el ordenador, la tableta y el teléfono. La primera visita descarga unos 5 MB, y los sonidos unos 11 MB más la primera vez que reproduces.',
            ],
          },
        ],
        question: {
          q: '¿Hay un límite de partituras?',
          a: 'No. Las partituras son archivos tuyos, en tu dispositivo o en tu Google Drive u OneDrive, así que escribes todas las que quieras. Melodraft es gratis y de código abierto, y no hay cuenta que crear.',
        },
      },
      mscz: {
        title: 'Abrir un archivo .mscz en el navegador, gratis | Melodraft',
        description:
          'Abre una partitura .mscz online, en el ordenador, la tableta o el teléfono. Léela, escúchala, edítala y vuelve a guardarla. Gratis y sin registro.',
        heading: 'Abre un archivo .mscz en el navegador',
        lead: 'Lee la partitura, escúchala, cámbiala y vuelve a guardarla, sin instalar nada.',
        link: 'Abrir un archivo .mscz',
        facts: [
          { term: 'Abre', value: '.mscz' },
          { term: 'Guarda', value: '.mscz' },
          { term: 'Precio', value: 'Gratis' },
          { term: 'Registro', value: 'Ninguno' },
        ],
        figure: {
          alt: 'Melodraft con el archivo ode-to-joy.mscz abierto y sonando: la partitura, el cursor de reproducción al final del primer compás y las paletas al lado.',
          caption: 'Un archivo .mscz abierto en Melodraft, sonando.',
        },
        entries: [
          {
            heading: 'Cómo abrirlo',
            steps: [
              'Abre Melodraft. Empieza en tus partituras.',
              'Pulsa «Abrir otra...» y elige el archivo .mscz. En un ordenador, también puedes soltarlo sobre la página.',
              'La partitura aparece en páginas, como impresa. Pulsa el botón de reproducir para oírla, o empieza a editar.',
            ],
          },
          {
            heading: 'Las mismas páginas',
            body: [
              'Un archivo .mscz es una partitura guardada por MuseScore Studio. Melodraft está hecho a partir del código fuente de MuseScore Studio 4.7.6, así que es el motor de ese mismo programa el que lee el archivo y compone las páginas.',
              'Los archivos guardados por versiones más antiguas también se abren.',
            ],
          },
          {
            heading: 'Volver a guardarlo',
            body: [
              'Guardar escribe un archivo .mscz en tu dispositivo. En Chrome y Edge, en un ordenador, eliges dónde; en los demás navegadores va a tus descargas. Guardando así, no se sube nada.',
              'También puedes exportar la partitura como PDF, MusicXML, MIDI o audio.',
            ],
          },
          {
            heading: 'Guardarla en Google Drive o en OneDrive',
            steps: [
              'Haz clic en la flecha al lado de Guardar y elige Google Drive u OneDrive.',
              'Entra en tu cuenta en la página que se abre y autoriza a Melodraft. La partitura va a una carpeta llamada Melodraft, en tu propia cuenta.',
              'Desde entonces, Guardar escribe en el mismo archivo. En otro dispositivo, ábrela desde la pestaña Google Drive u OneDrive de Inicio.',
            ],
          },
        ],
        question: {
          q: '¿Tengo que instalar un programa para abrir un archivo .mscz?',
          a: 'No. Melodraft abre el archivo por sí solo, en el navegador. No tiene Muse Sounds ni plugins VST, así que una partitura que los use suena con los sonidos del propio Melodraft.',
        },
      },
      chromebook: {
        title: 'Editor de partituras para Chromebook, gratis | Melodraft',
        description:
          'Un editor de partituras online y completo para Chromebook, en una pestaña del navegador. Escribe, escucha, imprime y exporta. Gratis, sin registro y sin instalar nada.',
        heading: 'Un editor de partituras para tu Chromebook',
        lead: 'Se abre en una pestaña del navegador: nada que instalar, ninguna cuenta que crear.',
        link: 'Escribir partituras en un Chromebook',
        facts: [
          { term: 'Funciona en', value: 'El navegador' },
          { term: 'Primera visita', value: 'Unos 5 MB' },
          { term: 'Precio', value: 'Gratis' },
          { term: 'Registro', value: 'Ninguno' },
        ],
        figure: {
          alt: 'La ventana de partitura nueva de Melodraft, en las plantillas: ocho categorías, de la general a la orquestal, y una vista previa de la página.',
          caption: 'Una partitura nueva, a partir de una de las 41 plantillas.',
        },
        entries: [
          {
            heading: 'Nada que instalar',
            body: [
              'Puede que un Chromebook del colegio o del trabajo no te deje añadir programas. Melodraft es una página web: ábrela y empieza a escribir.',
              'La primera visita descarga unos 5 MB, y los sonidos unos 11 MB más la primera vez que reproduces. Después se abre desde la caché del navegador. Sigue haciendo falta conexión para abrirlo.',
            ],
          },
          {
            heading: 'Un editor de partituras completo',
            body: [
              'Notas, grupos irregulares, matices, letras, cifrado de acordes y particellas, con reproducción y mezclador. Los menús y los atajos son los de MuseScore Studio 4.7.6, el programa de escritorio de cuyo código fuente está hecho Melodraft.',
            ],
          },
          {
            heading: 'Entregar el trabajo',
            body: [
              'Guarda la partitura en el Chromebook o en tu Google Drive, imprímela o expórtala como PDF, MusicXML, MIDI o MP3. No se nos envía. Con una cuenta de Google de la escuela, puede que la escuela tenga que permitir antes Google Drive.',
            ],
          },
        ],
        question: {
          q: '¿Funciona en un Chromebook administrado por el colegio?',
          a: 'Debería, siempre que el colegio permita al navegador abrir la página: no hay extensión ni programa que añadir. Melodraft se ha comprobado en Chrome en un ordenador, todavía no en un Chromebook.',
        },
      },
      tablet: {
        title: 'Editor de partituras para iPad y tablet, gratis | Melodraft',
        description:
          'Escribe partituras en un iPad u otra tablet con el dedo o un lápiz. Un editor de partituras completo en el navegador. Gratis, sin registro y sin instalar nada.',
        heading: 'Un editor de partituras para iPad y tablet',
        lead: 'Escribe con el dedo o con un lápiz, en el navegador.',
        link: 'Escribir partituras en un iPad o una tablet',
        facts: [
          { term: 'Se escribe con', value: 'Dedo o lápiz' },
          { term: 'Funciona en', value: 'El navegador' },
          { term: 'Precio', value: 'Gratis' },
          { term: 'Registro', value: 'Ninguno' },
        ],
        figure: {
          alt: 'Melodraft al tamaño de un iPad en horizontal, escribiendo notas: bajo la barra de herramientas, una fila de teclas grandes con las notas de do a si, un silencio y flechas, y la partitura debajo.',
          caption: 'Escribiendo notas al tamaño de un iPad, con las teclas táctiles.',
        },
        entries: [
          {
            heading: 'Teclas para tus dedos',
            body: [
              'Elige una duración y toca la letra de la nota, o el pentagrama en el lugar donde va. Las flechas suben y bajan la nota, y hay teclas para los silencios y para borrar.',
              'En una pantalla táctil los botones son más grandes, una pulsación larga abre el menú del clic derecho y el lápiz funciona como el ratón.',
            ],
          },
          {
            heading: 'Tus archivos se quedan contigo',
            body: [
              'Abre un archivo .mscz o MusicXML de la tablet, o de tu Google Drive u OneDrive, y vuelve a guardarlo cuando termines. En Safari, los archivos guardados en la tablet van a tus descargas. Tus partituras no se nos envían.',
            ],
          },
          {
            heading: 'Lo que conviene saber',
            body: [
              'Safari no da MIDI a las páginas web, así que un teclado MIDI no funciona ahí.',
              'El dispositivo en el que se ha probado Melodraft es un iPhone, en Safari. Las pantallas de tablet se han comprobado al tamaño de un iPad en el navegador de un ordenador, todavía no en un iPad.',
            ],
          },
        ],
        question: {
          q: '¿Hay una aplicación para descargar de la App Store?',
          a: 'No. Melodraft funciona en el navegador, así que no hay nada que descargar de una tienda. Abre la página y empieza a escribir.',
        },
      },
      export: {
        title: 'Exportar partituras a PDF, MIDI o MP3, gratis | Melodraft',
        description:
          'Convierte una partitura .mscz o MusicXML en PDF, MIDI, MP3, WAV y otros formatos, en tu navegador. No se sube nada. Gratis y sin registro.',
        heading: 'Exporta tus partituras a PDF, MIDI o MP3',
        lead: 'Abre la partitura en una pestaña del navegador y sácala en el formato que necesites.',
        link: 'Exportar a PDF, MIDI o MP3',
        facts: [
          { term: 'Páginas', value: 'PDF, PNG, SVG' },
          { term: 'Sonido', value: 'MP3, WAV, MIDI' },
          { term: 'Precio', value: 'Gratis' },
          { term: 'Registro', value: 'Ninguno' },
        ],
        figure: {
          alt: 'La ventana de exportar de Melodraft sobre una partitura: las particellas que se exportan a la izquierda y, a la derecha, el formato, PDF, con sus opciones.',
          caption: 'La ventana de exportar: qué particellas, qué formato.',
        },
        entries: [
          {
            heading: 'Cómo exportar',
            steps: [
              'Abre Melodraft y luego tu partitura: .mscz, MusicXML, MIDI y otros.',
              'Pulsa «Exportar» y elige el formato y las particellas.',
              'Pulsa «Exportar…» en la ventana. El archivo se guarda en tu dispositivo.',
            ],
          },
          {
            heading: 'PDF, para el papel',
            body: [
              'Exporta la partitura entera, cada particella en su propio archivo o todas las particellas en uno solo. PNG y SVG te dan cada página como imagen.',
              'Para imprimir en el momento, usa Imprimir: abre el cuadro de impresión del navegador.',
            ],
          },
          {
            heading: 'MIDI y MusicXML, para otros programas',
            body: [
              'MIDI lleva las notas a un secuenciador. MusicXML lleva la partitura a otro programa de notación. También están MEI, MNX, braille y LRC.',
            ],
          },
          {
            heading: 'Audio y vídeo',
            body: [
              'MP3, WAV, OGG, FLAC y AAC, con los sonidos que oyes en la aplicación, y un vídeo MP4 de la partitura mientras suena. Hacer el vídeo lleva varias veces lo que dura la música.',
            ],
          },
        ],
        question: {
          q: '¿Se sube mi partitura para convertirla?',
          a: 'No. El archivo se crea en tu navegador, en tu propio dispositivo, y no se sube nada.',
        },
      },
      musicxml: {
        title: 'Convertir MusicXML en partitura editable | Melodraft',
        description:
          'Abre un archivo MusicXML (.musicxml, .xml o .mxl) en el navegador y obtén una partitura para reproducir, editar e imprimir. Gratis, sin registro y sin instalar nada.',
        heading: 'Convierte MusicXML en una partitura editable',
        lead: 'Abre el archivo en una pestaña del navegador: se convierte en páginas de música, listas para reproducir y cambiar.',
        link: 'Convertir MusicXML en partitura',
        facts: [
          { term: 'Abre', value: '.musicxml, .xml, .mxl' },
          { term: 'Guarda', value: '.mscz' },
          { term: 'Precio', value: 'Gratis' },
          { term: 'Registro', value: 'Ninguno' },
        ],
        figure: {
          alt: 'Melodraft con el archivo ode-to-joy.musicxml abierto: hay un compás de la partitura seleccionado, y el panel de propiedades, al lado, muestra lo que se puede cambiar.',
          caption: 'Un archivo MusicXML abierto en Melodraft, con un compás seleccionado.',
        },
        entries: [
          {
            heading: 'Cómo convertirlo',
            steps: [
              'Abre Melodraft, pulsa «Abrir otra...» y elige el archivo .musicxml, .xml o .mxl.',
              'Cambia lo que necesites: notas, tonalidad, compás, letra, cifrado, instrumentos, particellas y diseño.',
              'Guárdala como .mscz, o expórtala como PDF, MIDI, audio o de nuevo MusicXML.',
            ],
          },
          {
            heading: 'De dónde sale el archivo',
            body: [
              'MusicXML es el formato con el que los programas de notación se pasan partituras unos a otros. Si el tuyo puede exportarlo, ese archivo es la manera de traer la partitura a Melodraft.',
            ],
          },
          {
            heading: 'Échale un vistazo',
            body: [
              'MusicXML dice más de las notas que de la página, así que el espaciado y los saltos de línea pueden variar respecto al programa de origen. Revísalos antes de imprimir.',
            ],
          },
        ],
        question: {
          q: '¿Puede leer un PDF o la foto de una partitura?',
          a: 'Sí, con IA. En la aplicación, Archivo › Convert file convierte un PDF o la foto de una partitura impresa en una partitura que puedes editar, abierta en una pestaña nueva: compárala con la página. Los archivos que contienen las propias notas, como MusicXML, MIDI y .mscz, se abren directamente, sin convertir nada.',
        },
      },
    },
  },
  privacy: {
    title: 'Privacidad | Melodraft',
    description: 'El sitio y la aplicación de Melodraft solo cargan Google Analytics si aceptas sus cookies. Qué registra entonces, qué envía Convert file y cómo cambiar tu elección.',
    descriptionNone: 'El sitio de Melodraft no guarda cookies y no carga herramientas de analítica. No hay registro, formulario ni publicidad.',
    heading: 'Privacidad',
    lead: {
      analytics: 'Sin analítica, salvo que digas que sí.',
      none: 'Sin cookies, sin analítica.',
    },
    facts: {
      cookies: 'Cookies',
      cookiesAnalytics: '1, o 3 si aceptas',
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
        'En tu primera visita, un aviso pregunta si Google Analytics puede guardar cookies. Aceptar y Rechazar tienen el mismo tamaño, y Google Analytics no se carga antes de que respondas, en ningún país.',
        'Tu respuesta se guarda en este navegador y vale para este sitio, para la aplicación y para la Vitrine. Cámbiala aquí, con «Configurar cookies», al pie de cada página y del Inicio de la aplicación, o con «Cookies», al pie de la Vitrine. Rechazar después de haber aceptado detiene Google Analytics y borra sus cookies.',
      ],
    },
    analytics: {
      heading: 'Si aceptas',
      body: [
        'Este sitio carga Google Analytics 4, un servicio de Google. Registra las páginas que abres aquí y cuándo, los clics que abren la aplicación o la Vitrine, el sitio que te trajo, tu idioma, el tipo de dispositivo y de navegador, el tamaño de la pantalla, y una ubicación aproximada (país y ciudad) que Google deduce de tu dirección IP. Google Analytics no registra ni guarda direcciones IP.',
        'La aplicación también lo carga. Allí registra que la aplicación se abrió, cuándo y durante cuánto tiempo, y qué funciones se usan: una partitura nueva, el formato de una partitura abierta o exportada (como PDF o MusicXML), Reproducir, un complemento incluido por su nombre, y la conversión de un archivo en partitura: que empezó, terminó o falló, solo con el tipo de archivo (imagen, PDF, archivo de audio o grabación de una pestaña; piano o no), dónde se hizo (en el servicio de conversión o en el navegador), el motivo del fallo, de una lista fija (como servicio lleno o ninguna música encontrada), y el Bien o Mal que le des al resultado. Registra también que se abrió la página de apoyo y desde dónde (support_open), y que se copió el código Pix, en portugués de Brasil (support_copy), o se abrió el enlace a Ko-fi, en los demás idiomas (support_kofi); no si pagaste, algo que la aplicación no sabe. Van también los mismos datos de dispositivo, idioma y ubicación. No se envía a Google Analytics nada de tus partituras ni de los archivos que conviertes: ni su nombre, ni su título, ni su contenido. También registra que la invitación a la Vitrine apareció después de una exportación (vitrine_offer), y que se abrió la Vitrine y desde dónde (vitrine_open). En la Vitrine, registra el tipo de página abierta, y si alguien publicó, dio una estrella, compartió o abrió un contacto; nunca qué perfil se vio ni qué se buscó.',
        'La publicidad está desactivada: Google signals y la personalización de anuncios están apagados, y no se da ningún consentimiento para anuncios. Las cifras solo muestran cuántas personas visitan, qué páginas leen, cuántas usan la aplicación y qué funciones de ella.',
      ],
      google: 'Cómo usa Google la información de los sitios que utilizan sus servicios',
    },
    declined: {
      heading: 'Si rechazas',
      body: [
        'Google Analytics no se carga y no guarda ninguna cookie; solo se conserva tu respuesta. El sitio y la aplicación funcionan igual.',
      ],
    },
    none: {
      heading: 'Sin cookies',
      body: [
        'Este sitio no guarda cookies y no carga herramientas de analítica.',
      ],
    },
    convert: {
      heading: 'Convertir un archivo a partitura',
      body: [
        'En la aplicación, Archivo › Convert file convierte una foto, un PDF o un archivo de audio en partitura. Para ello, el archivo que eliges va al servicio de conversión de Melodraft, en convert.melodraft.com: un programa en un servidor que la persona responsable de este sitio alquila a Hostinger, entregado por Cloudflare. La IA que lo lee o lo escucha funciona en ese mismo servidor: el archivo no va a ningún otro servicio de IA. Todo el audio va allí, de piano o de cualquier otro instrumento o voz, y también el sonido de una pestaña grabado con «Grabar una pestaña» (en Chrome y Edge en un ordenador), que antes se convierte en un archivo de audio. De un vídeo, la aplicación saca antes el sonido, en tu dispositivo, y solo se envía el sonido, también cuando eliges enviarnos el archivo: la imagen no sale de tu dispositivo. Solo en Chrome y Edge en un ordenador una foto o un PDF puede convertirse en el propio navegador, cuando es más rápido o el servicio no puede recibirlo; entonces no sale de tu dispositivo, salvo que nos lo envíes con tu comentario, como se explica abajo.',
        'Lo que envías para convertir se borra en cuanto termina su conversión, o cuando la cancelas. No se usa para entrenar ninguna IA. La partitura que resulta se borra en cuanto la aplicación la descarga, o 30 minutos después de estar lista si la aplicación no la descarga. No hay cuenta ni nombre. Para limitar cuántas conversiones hace cada persona al día, la aplicación envía con el archivo un número sorteado en tu dispositivo, que cambia cada día: no dice quién eres ni relaciona un día con otro. El servicio guarda ese número y tu dirección IP solo como códigos revueltos, en memoria y nunca en el disco, y los olvida al día siguiente. Su registro guarda solo el conversor, cuántas páginas o segundos tenía el archivo, cuánto tardó y la memoria usada: nada sobre quién envió qué.',
        'El servicio guarda también totales de cada día: cuántos dispositivos lo usaron, cuántas conversiones de fotos, PDF y audio empezaron, terminaron, fallaron o se cancelaron y por qué, cuántos archivos se rechazaron y por qué (si el formato no se acepta, también la extensión del archivo, como «docx», nunca su nombre) y cuánto se esperó en la cola. Son solo sumas, que no dicen quién es nadie; por eso cuentan a todos, también a quien rechaza las cookies.',
        'Tras una conversión, la aplicación pregunta qué aspecto tiene tu partitura. Si respondes Mal, un cuadro te deja escribir qué salió mal; el texto solo se envía si pulsas Enviar comentario. Ese texto va al servicio de conversión con el día (no la hora), el tipo de archivo, el conversor usado y el idioma de la aplicación: ni nombre ni dirección IP. El archivo y la partitura solo van con él si marcas la opción que se describe abajo. El texto se guarda en ese servidor para mejorar la conversión, y los textos de cada mes se borran 12 meses después del final de ese mes. No escribas nada que diga quién eres.',
        'En ese mismo cuadro puede aparecer la opción «Enviar también el archivo, para ayudar a mejorar», que siempre viene sin marcar. Solo si la marcas y envías, van también el archivo que convertiste (todas las páginas, si son varias) y la partitura que salió, para encontrar la causa del error y mejorar la conversión. El nombre del archivo no se envía. De las fotos e imágenes, la aplicación quita antes el lugar, la fecha y los demás datos que la cámara guarda en ellas; un PDF o un audio en MP3, WAV o FLAC va tal como está, con lo que lleve escrito dentro; de un audio en M4A o AAC solo va el sonido. Los archivos se quedan en el mismo servidor alquilado a Hostinger que hace la conversión, solo la persona responsable de este sitio puede abrirlos y no se usan para entrenar ninguna IA. Pueden copiarse al ordenador de esa persona para estudiar el error, y esa copia sigue el mismo plazo. No envíes un archivo que no puedas compartir.',
        'El archivo y la partitura se borran en un máximo de 90 días; el texto, en su propio plazo, indicado arriba. Para que se borre todo antes, escribe a la dirección de contacto de esta página con el código que la aplicación muestra tras el envío. Sin el código no sabemos qué archivos son los tuyos, porque no registramos quién los envió. El servidor hace además copias de seguridad automáticas: después de que algo se borra de él, al acabar su plazo o porque lo pediste, esas copias pueden conservarlo hasta tres semanas más.',
        'Si una conversión no da partitura, o si la aplicación no puede aceptar el archivo que elegiste, el mensaje que dice el motivo tiene un enlace, “Contar qué pasó”. No se envía nada si no escribes allí y pulsas Enviar comentario. Ese texto va como el de arriba y se guarda el mismo tiempo, con una cosa más: el motivo que mostró la aplicación, de una lista fija (como ninguna música encontrada o archivo demasiado grande). Cuando ver el archivo puede mostrar la causa, la misma opción, siempre sin marcar, te deja enviarlo con el texto, con las mismas reglas y los mismos 90 días; no hay partitura que vaya con él. Un archivo que la aplicación rechazó por su tipo o su tamaño no se envía.',
      ],
      host: 'Política de privacidad de Hostinger',
    },
    cloud: {
      heading: 'Google Drive y OneDrive',
      body: [
        'Es opcional: la aplicación puede abrir y guardar partituras en tu propio Google Drive u OneDrive. Hasta que elijas uno de ellos en la aplicación, no se carga nada de él y no se le envía nada.',
        'Entras en tu cuenta en la página del propio Google o de Microsoft, y nunca vemos tu contraseña. En Google Drive, la aplicación solo pide permiso para los archivos que ella crea y los que tú elijas allí (drive.file). En OneDrive, solo para su propia carpeta, Melodraft, dentro de Aplicaciones. No ve tus otros archivos.',
        'La aplicación lee el nombre, la fecha y la versión de esas partituras, para mostrar la lista, y el archivo que abres, para mostrarlo. Escribe la partitura cuando haces clic en Guardar. El archivo va directo entre tu navegador y tu cuenta: no pasa por nuestros servidores, y no lo vemos, ni lo guardamos, ni lo compartimos con nadie. No se usa para publicidad ni para entrenar IA.',
        'El permiso se guarda solo en la pestaña del navegador en la que lo diste, para que al recargar la página no se pida de nuevo: cerca de 1 hora en Google Drive y hasta 24 horas en OneDrive. Desaparece antes si cierras la pestaña o desactivas el servicio. Si el navegador vuelve a abrir una pestaña cerrada, el permiso puede volver con ella hasta que termine ese plazo. Tu navegador guarda qué servicio usas y, con las partituras recientes y las copias automáticas, una copia de la partitura y su identificador, nombre, versión y fecha allí. Google Analytics no se entera de que abriste o guardaste una partitura en ninguno de los dos.',
        'Para dejar de usarlo, abre «Cómo funciona» en la flecha al lado de Guardar, en la aplicación, y desactiva el servicio. Para quitar también el permiso, elimina Melodraft en la página de tu cuenta, abajo. Tus partituras siguen en tu cuenta.',
      ],
      limited: 'El uso que Melodraft hace de la información recibida de las API de Google, y su transferencia a cualquier otra aplicación, cumplen la Google API Services User Data Policy, incluidos los requisitos de Uso Limitado (Limited Use).',
      links: {
        googleAccount: 'Aplicaciones con acceso a tu cuenta de Google',
        microsoftAccount: 'Aplicaciones con acceso a tu cuenta de Microsoft',
        google: 'Política de privacidad de Google',
        microsoft: 'Declaración de privacidad de Microsoft',
      },
    },
    support: {
      heading: 'Apoyar a Melodraft',
      body: [
        'En todos los idiomas menos el portugués de Brasil, la página de inicio y la aplicación te permiten apoyar a Melodraft en Ko-fi. Aquí solo hay un enlace, que abre Ko-fi en otra pestaña: nada de Ko-fi se carga en este sitio ni en la aplicación. El pago ocurre en Ko-fi y en la empresa que lo procesa, PayPal o Stripe, cada una con su propia política de privacidad. Este sitio y la aplicación no te piden ningún dato para eso, no ven el pago y no saben quién pagó.',
        'La persona responsable de este sitio recibe de Ko-fi tu correo electrónico, el nombre que usas allí, el importe y el mensaje que escribas; y de PayPal o Stripe, lo que muestren de un pago, como tu nombre legal, tu correo electrónico, la dirección de la tarjeta y parte de su número. El nombre, y el mensaje si no lo marcas como privado, pueden aparecer en la página pública de Melodraft en Ko-fi. Nada de eso pasa por este sitio ni por la aplicación.',
        'Solo en portugués de Brasil, la página de inicio y la aplicación te permiten apoyar a Melodraft con un Pix, el pago instantáneo de los bancos de Brasil. El Pix ocurre en tu banco: aquí solo hay un código ya hecho, para copiarlo o leerlo con la cámara. Este sitio y la aplicación no te piden ningún dato para eso, no ven el pago y no saben quién pagó.',
        'Como en todo Pix, la persona responsable de este sitio recibe tu nombre y el importe, y lo que el banco muestre además en el comprobante, como parte de tu número fiscal (CPF) y el mensaje que escribas. Nada de eso pasa por este sitio ni por la aplicación.',
      ],
      kofi: 'Política de privacidad de Ko-fi',
    },
    delivery: {
      heading: 'Cómo te llega el sitio',
      body: [
        'Cloudflare es la empresa que entrega este sitio, la aplicación y su servicio de conversión. Para hacerlo, y para protegerlos de ataques, recibe lo que el navegador envía a cualquier sitio: tu dirección IP, la dirección que abres y datos sobre el navegador. Ocurre en cada visita.',
        'Los mensajes enviados a la dirección de contacto de esta página también pasan por Cloudflare, que los reenvía al buzón de la persona responsable de este sitio.',
      ],
      policy: 'Política de privacidad de Cloudflare',
    },
    rest: {
      heading: 'Nada más',
      body: [
        'No hay registro, formulario ni publicidad en este sitio. Las fuentes y las imágenes vienen de la dirección del propio sitio.',
        'La aplicación trabaja con tus partituras en tu propio dispositivo: se abren desde él y se guardan de vuelta en él. Una partitura solo va a Google Drive o a OneDrive si la guardas allí. La aplicación solo envía un archivo a nuestro servicio cuando conviertes uno, y solo nos manda el archivo y su partitura para estudiarlos si tú lo eliges después de responder Mal, o solo el archivo, al contarnos de una conversión que no dio partitura, como se dice arriba.',
        'La Vitrine, en vitrine.melodraft.com, donde los músicos publican su propio perfil, es un servicio aparte. El sitio y la aplicación solo tienen enlaces a ella y no le envían nada. En la página de inicio puedes escribir tu nombre para ver cómo quedaría: no sale de tu navegador y, si pulsas el botón, la Vitrine se abre con él ya escrito. Solo se envía si publicas allí. Solo allí existe una cuenta, solo para quien publica, y su propia página de privacidad dice qué guarda.',
      ],
    },
    policy: 'Leer la política de cookies',
    contact: {
      heading: 'Contacto',
      body: 'Quién es responsable de este sitio, y adónde escribir con cualquier pregunta sobre la privacidad aquí:',
    },
  },
  cookies: {
    title: 'Política de cookies | Melodraft',
    description: 'Cada cookie del sitio y la aplicación de Melodraft: quién la guarda, para qué sirve y cuánto dura. Cómo aceptar, rechazar, cambiar de opinión y borrarlas.',
    descriptionNone: 'El sitio de Melodraft no guarda cookies. Qué guarda la aplicación en tu navegador, en tu propio dispositivo, y cómo borrarlo.',
    heading: 'Política de cookies',
    lead: {
      analytics: 'Una cookie guarda tu respuesta. Las dos de Google solo llegan si aceptas.',
      none: 'Este sitio no guarda cookies.',
    },
    facts: {
      cookies: 'Cookies',
      none: 'Ninguna',
      ours: 'Nuestras',
      oursValue: '1, tu respuesta',
      google: 'De Google',
      googleValue: '2, si aceptas',
      ads: 'De anuncios',
      updated: 'Actualizada',
    },
    choice: {
      heading: 'Tu elección',
      body: [
        'En tu primera visita, un aviso te pregunta. Antes de que respondas, ni este sitio, ni la aplicación, ni la Vitrine guardan cookies de Google Analytics ni cargan nada de él, en ningún país. Aceptar y Rechazar tienen el mismo tamaño, un clic cada uno, y todo funciona igual en los dos casos.',
        'Puedes cambiar de opinión cuando quieras, aquí o con «Configurar cookies», al pie de cada página y del Inicio de la aplicación. Rechazar después de haber aceptado detiene Google Analytics al momento y borra sus dos cookies.',
      ],
    },
    list: {
      heading: 'Las cookies',
      by: 'La guarda',
      lasts: 'Duración',
      ours: 'Melodraft',
      google: 'Google Analytics',
      consent: {
        purpose: 'Guarda tu respuesta al aviso, para no preguntarte en cada visita. Solo dice «granted» (aceptaste) o «denied» (rechazaste), sin nada que te identifique.',
        lasts: '1 año desde tu última visita',
      },
      ga: {
        purpose: 'Un número aleatorio que distingue las visitas del mismo navegador. Solo si aceptas.',
        lasts: '2 años desde tu última visita',
      },
      session: {
        purpose: 'Guarda el estado de la visita, para contar juntas sus páginas. Solo si aceptas.',
        lasts: '2 años desde tu última visita',
      },
      after: [
        'Las tres valen para melodraft.com y las direcciones que dependen de él; por eso, sirven también para la aplicación, en app.melodraft.com, y para la Vitrine, en vitrine.melodraft.com: una sola respuesta para los tres. La aplicación usa las mismas tres, con las mismas reglas, y con ellas cuenta también qué funciones se usan, nunca el contenido de tus partituras. La Vitrine también usa las tres; sus otras cookies, para quien da una estrella, denuncia o tiene cuenta, están en su propia página de privacidad.',
        'Tu navegador puede acortar estos plazos: Chrome no conserva ninguna cookie más de 400 días, y Safari puede borrarlas tras 7 días de uso sin visitas.',
      ],
      privacy: 'Qué registra Google Analytics',
    },
    stored: {
      heading: 'Guardado, pero no es una cookie',
      body: 'En el almacenamiento local del navegador pueden guardarse dos cosas: una copia de tu respuesta y el idioma que elijas a mano. Allí solo puede leerlas la dirección de este sitio, y no se envían a ninguna parte.',
      answer: {
        purpose: 'Una copia de tu respuesta, que se usa si falta la cookie. El nombre viene de cuando Melodraft se llamaba Notavia.',
        lasts: 'Hasta que la borres tú o tu navegador',
      },
      language: {
        purpose: 'El idioma que elegiste a mano, en el menú o al pie de la página, para que la página de inicio se abra en él la próxima vez. Solo existe si eliges uno.',
        lasts: 'Hasta que lo borres tú o tu navegador',
      },
    },
    none: {
      heading: 'Sin cookies',
      body: [
        'Este sitio no guarda cookies y no carga herramientas de analítica, así que no hay nada que aceptar o rechazar. Usa el almacenamiento local del navegador para una sola cosa: si eliges el idioma a mano, en el menú o al pie de la página, lo guarda allí con el nombre melodraft-language, para que la página de inicio se abra en él la próxima vez. Solo la dirección de este sitio puede leerlo, no se envía a ninguna parte y se queda hasta que lo borres tú o tu navegador.',
      ],
      privacy: 'Leer la página de privacidad',
    },
    app: {
      heading: 'Qué guarda la aplicación',
      body: 'La aplicación se abre en app.melodraft.com. Si aceptas, usa Google Analytics para contar las visitas y qué funciones se usan (una partitura nueva, el formato de una partitura abierta o exportada, Reproducir, un complemento, la página de apoyo, el código Pix copiado, el enlace a Ko-fi abierto, la Vitrine abierta, la conversión de un archivo, cómo terminó y el Bien o Mal que se le da); si rechazas, Google Analytics no se carga. En los dos casos, no se envía a Google Analytics nada de tus partituras. Si eliges Google Drive u OneDrive, la aplicación carga lo que ese servicio necesita, y las partituras que guardes allí van directo a tu cuenta; sus ventanas de acceso pueden usar cookies propias. Convert file envía el archivo que eliges y el número del día descrito abajo al servicio de conversión de Melodraft, que borra el archivo una vez convertido. Si respondes Mal al resultado, o quieres contar por qué no salió ninguno, la aplicación también puede enviar el comentario que escribas y, solo si tú lo eliges, el archivo y la partitura, si la hay: la página de privacidad dice más. Para funcionar, la aplicación guarda estas cosas en tu navegador, en tu dispositivo, y, salvo ese número y lo que guardas en Google Drive o en OneDrive, no envía ninguna a ninguna parte:',
      items: [
        'Las últimas 10 partituras que abriste o guardaste, y las que trajiste de la dirección antigua de la aplicación: una copia de cada archivo y una imagen pequeña de su primera página.',
        'Una copia de la partitura con cambios sin guardar, cada 5 minutos, salvo que lo cambies en Preferencias. Desaparece cuando guardas o cierras la partitura.',
        'Para una partitura de Google Drive u OneDrive, junto con esas copias: en cuál de los dos está, y su identificador, nombre, versión y fecha allí, para que Guardar escriba en el mismo archivo.',
        'Cuál de los dos servicios usas (leve.cloud), hasta que lo desactives. Tu contraseña nunca se guarda.',
        'El permiso para usar ese servicio, solo en la pestaña en la que lo diste y enviado solo a él: hasta que cierres la pestaña o desactives el servicio, y como máximo cerca de 1 hora en Google Drive o 24 horas en OneDrive. En la misma pestaña, qué partitura de allí estaba abierta, para abrirla de nuevo cuando recargas la página.',
        'Tus preferencias, atajos, paletas y espacios de trabajo.',
        'Los plugins que instalas y el acceso que das a archivos y carpetas de tu ordenador.',
        'Los sonidos, para no descargarlos otra vez.',
        'En Chrome y Edge en un ordenador, el conversor de fotos y PDF, si se descargó para convertir uno allí, para no descargarlo otra vez.',
        'Un número sorteado, que cambia cada día, creado cuando conviertes un archivo. Va con el archivo al servicio de conversión, solo para limitar cuántas conversiones hace cada dispositivo al día.',
        'Que cerraste la franja de apoyo a Melodraft, para que no vuelva, y el día en que dejaste para más tarde la misma petición después de una conversión, para que no aparezca durante 90 días.',
        'El día en que la invitación a la Vitrine apareció después de una exportación, para que no vuelva durante 90 días.',
      ],
      after: 'Todo se queda hasta que lo borres tú o tu navegador: Safari puede limpiarlo tras 7 días de uso sin visitas. Guarda las partituras importantes como archivos en tu dispositivo. «Borrar archivos recientes», en el menú Archivo de la aplicación, borra las partituras recientes. La sección siguiente dice cómo borrarlo todo.',
    },
    remove: {
      heading: 'Cómo borrarlo todo',
      how: 'Todos los navegadores muestran lo que guarda cada sitio y permiten borrarlo. Busca melodraft.com:',
      routes: [
        'Chrome en el ordenador: escribe chrome://settings/content/all en la barra de direcciones.',
        'Safari en el iPhone: Ajustes › Apps › Safari › Avanzado › Datos de Sitios Web.',
        'Firefox en el ordenador: escribe about:preferences#privacy en la barra de direcciones y busca la parte de las cookies.',
        'Otros navegadores: los ajustes de privacidad.',
      ],
      again: 'Después de borrar los datos de melodraft.com, el aviso vuelve a preguntar en tu próxima visita.',
      app: 'Cuidado: algunos navegadores muestran juntos el sitio y la aplicación, bajo melodraft.com. Borrar los datos de la aplicación borra también las partituras recientes y las copias que guarda. Antes, guarda tus partituras como archivos en tu dispositivo.',
    },
    rights: {
      heading: 'Tus derechos',
      body: [
        'Google Analytics solo funciona en este sitio y en la aplicación con tu consentimiento. Puedes retirarlo cuando quieras, con la misma facilidad con la que lo diste. Eso no borra lo que ya se contó. Google Analytics borra por sí solo los datos ligados a la cookie, como máximo 15 meses después de tu última visita, y conserva solo los totales.',
        'Leyes como el RGPD, en la Unión Europea, y la LGPD, en Brasil, te permiten preguntar qué datos hay sobre ti y pedir que se corrijan o se borren. Este sitio no sabe quién eres: para encontrar tus visitas en Google Analytics necesitamos el número de tu cookie _ga, así que inclúyelo en el mensaje. También puedes reclamar ante la autoridad de protección de datos de tu país.',
      ],
    },
    contact: 'Quién es responsable de este sitio, y adónde escribir sobre las cookies o tus datos:',
  },
  notFound: {
    title: 'Página no encontrada | Melodraft',
    description: 'No hay ninguna página en esta dirección del sitio de Melodraft. Vuelve a la página de inicio o abre la aplicación.',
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
      homeDetail: 'Qué es Melodraft y qué hace.',
      appDetail: 'El propio editor de partituras, gratis y sin registro.',
    },
  },
  consent: {
    label: 'Cookies',
    heading: '¿Contamos esta visita?',
    body: 'Si aceptas, Google Analytics guarda cookies para contar las visitas a este sitio, a la aplicación y a la Vitrine, las páginas leídas, los clics que abren la aplicación o la Vitrine y las funciones usadas en la aplicación. Si rechazas, Google Analytics no se carga.',
    accept: 'Aceptar',
    decline: 'Rechazar',
    settings: 'Configurar cookies',
    status: 'En este navegador:',
    granted: 'aceptaste',
    denied: 'rechazaste',
    none: 'aún no has elegido',
    change: 'Cambiar tu elección',
  },
  footer: {
    follow: 'Sigue a Melodraft',
    free: 'Melodraft es gratis y de código abierto. No hay registro ni plan de pago.',
    origin:
      'Melodraft está hecho a partir del código fuente de MuseScore Studio 4.7.6, que tiene licencia GPL-3.0. Melodraft también tiene licencia GPL-3.0.',
    affiliation: 'Melodraft es un proyecto independiente. No está afiliado ni respaldado por Muse Group.',
    trademark: 'MuseScore es una marca de MuseScore Limited, citada aquí solo para decir de dónde viene Melodraft.',
    source: 'Código fuente completo',
    license: 'GNU General Public License v3.0 (en inglés)',
  },
} satisfies Dict;
