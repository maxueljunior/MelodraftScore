import type { Dict } from './en';

// Every key translated (task L8): no fallback to English, so `astro check` fails if one is missing.
export default {
  langName: 'Português (Brasil)',
  langShort: 'Português',
  nav: {
    label: 'Principal',
    home: 'Início',
    whatItDoes: 'O que ele faz',
    openSource: 'Código aberto',
    privacy: 'Privacidade',
    languages: 'Idioma',
    skip: 'Pular para o que ele faz',
    menu: 'Menu',
  },
  cta: {
    open: 'Abrir o Melodraft',
    note: 'Grátis · sem cadastro',
    stickerVerb: 'Abrir',
    stickerName: 'Melodraft',
    stickerNote: 'grátis · sem cadastro',
  },
  home: {
    title: 'Melodraft: o editor de partituras no navegador, grátis',
    description:
      'Escreva e edite partituras no navegador, no computador, no tablet ou no celular. Grátis e de código aberto, sem cadastro e sem instalar nada.',
    heading: 'Um editor de partituras completo, numa aba do navegador.',
    lead: 'Grátis, sem cadastro e sem instalar nada.',
    edition: 'Edição gratuita',
    origin:
      'Feito do código-fonte do MuseScore Studio 4.7.6, sob a GPL-3.0. Um projeto independente, não afiliado nem endossado pela Muse Group.',
    compat: {
      yes: 'Em computador, tablet e celular.',
      phone: 'No celular: testado num iPhone.',
      note: 'Nada para instalar. A primeira visita baixa cerca de 5 MB, e os sons, mais uns 11 MB na primeira reprodução. Depois, abre do cache do navegador.',
    },
    pull: 'Puxar o app para fora do envelope',
    catalog: {
      number: 'Catálogo nº',
      edition: 'Edição',
      editionValue: 'Grátis',
      signUp: 'Cadastro',
      signUpValue: 'Nenhum',
      license: 'Licença',
    },
    recordAlt:
      'O Melodraft com a “Ode à Alegria” aberta em três janelas, do tamanho de um computador, de um tablet e de um celular: a mesma partitura nas três, com os menus, a barra de notas e as paletas em volta na do computador.',
    videoLabel:
      'O Melodraft tocando a “Ode à Alegria” em janelas do tamanho de um computador, de um tablet e de um celular: nas três, o cursor de reprodução percorre junto os quatro primeiros compassos.',
    ogImageAlt:
      'A capa do Melodraft: a capa de um disco azul-cobalto com o nome e uma partitura, o app de verdade saindo dela e um adesivo laranja “Abrir Melodraft”.',
    play: 'Tocar o trecho',
    pause: 'Pausar o trecho',
    soundOn: 'Ligar o som',
    soundOff: 'Desligar o som',
    sides: {
      heading: 'O que ele faz',
      intro: 'A gravura, os menus e os atalhos do programa de computador, numa interface desenhada para computador, tablet e celular.',
      a: {
        side: 'Lado A',
        title: 'Escrever',
        tracks: [
          {
            title: 'Entrada de notas, completa',
            detail: 'Notas, quiálteras, dinâmicas e articulações, pelo teclado, pelas paletas ou pelo painel Propriedades.',
          },
          {
            title: 'Palavras na música',
            detail: 'Letras, cifras e textos, e mudanças de tonalidade, de fórmula de compasso e de andamento no meio da partitura.',
          },
          {
            title: 'Partitura nova, do zero ou de um modelo',
            detail: 'O assistente de Nova partitura, com os 41 modelos do app de computador, nas mesmas oito categorias.',
          },
          {
            title: 'Partes',
            detail: 'Gere as partes, edite cada uma e mantenha todas no mesmo arquivo.',
          },
          {
            title: 'Todos os painéis',
            detail: 'Paletas, Propriedades, Linha do tempo, Teclado de piano, Navegador, Histórico, Filtro de seleção, Paleta mestre e espaços de trabalho.',
          },
          {
            title: 'Um teclado MIDI',
            detail: 'Toque as notas em um teclado ligado ao computador. Menos no Safari, que não dá MIDI às páginas.',
          },
          {
            title: 'Um dedo, ou uma caneta',
            detail: 'No tablet e no celular: botões maiores, teclas de toque para escrever as notas, um toque longo para o menu do botão direito e uma caneta que funciona como o mouse.',
          },
          {
            title: 'Plugins',
            detail: 'Os sete que vêm com o app de computador, e outros que você mesmo instala.',
          },
        ],
      },
      b: {
        side: 'Lado B',
        title: 'Ouvir e compartilhar',
        tracks: [
          {
            title: 'Reprodução',
            detail: 'Do início, de uma nota ou de uma seleção, com repetição, metrônomo, contagem inicial e a velocidade de reprodução.',
          },
          {
            title: 'O mixer',
            detail: 'Volume, panorâmica, mudo e solo de cada instrumento, o timbre dele, a reverberação e os medidores de nível.',
          },
          {
            title: 'Os seus arquivos, no seu aparelho',
            detail: 'Abre o que o app de computador abre, de .mscz e MusicXML em diante, e salva de volta no seu aparelho. Nada é enviado.',
          },
          {
            title: 'Exportar',
            detail: 'PDF, PNG, SVG, MIDI, MusicXML, MEI, MNX, Braille e LRC.',
          },
          {
            title: 'Áudio e vídeo',
            detail: 'MP3, WAV, OGG, FLAC e AAC, e um vídeo MP4 da partitura enquanto ela toca.',
          },
          {
            title: 'Imprimir',
            detail: 'Pela janela de impressão do navegador, com as mesmas páginas do app de computador.',
          },
          {
            title: 'Salvamento automático',
            detail: 'Uma cópia fica no navegador a cada cinco minutos. Se a aba fechar antes de você salvar, a próxima visita a oferece de volta.',
          },
          {
            title: 'Sete idiomas',
            detail: 'A interface vem em inglês, português, espanhol, francês, alemão, japonês e chinês.',
          },
        ],
      },
    },
    obi: ['MLD 4.7.6', 'Grátis', 'Sem cadastro', 'Nada para instalar', 'Computador, tablet e celular', 'GPL-3.0'],
    faq: {
      side: 'Lado C',
      title: 'Perguntas',
      items: [
        {
          q: 'O que é o Melodraft?',
          a: 'O Melodraft é um editor de partituras grátis que roda numa aba do navegador, no computador, no tablet ou no celular. É feito do código-fonte do MuseScore Studio 4.7.6: a mesma gravura, os mesmos arquivos, os mesmos menus e atalhos, numa interface própria.',
        },
        {
          q: 'O Melodraft é grátis?',
          a: 'Sim. O Melodraft é grátis e de código aberto, sob a GPL-3.0. Não tem cadastro, nem conta, nem plano pago.',
        },
        {
          q: 'Preciso instalar alguma coisa?',
          a: 'Não. O Melodraft abre no navegador. A primeira visita baixa cerca de 5 MB, e os sons, mais uns 11 MB na primeira reprodução. Depois, abre do cache do navegador.',
        },
        {
          q: 'Funciona no Chromebook, no tablet ou no celular?',
          a: 'Sim. Funciona no computador, no tablet e no celular, com botões maiores, teclas de toque para escrever as notas e uma caneta que funciona como o mouse. Ele roda no Chrome, o navegador do Chromebook, mas ainda não foi testado num Chromebook. O celular em que ele foi testado é um iPhone.',
        },
        {
          q: 'Abre arquivos do MuseScore?',
          a: 'Sim. O Melodraft abre o que o programa de computador abre, do .mscz e do MusicXML em diante, e salva de volta no seu aparelho.',
        },
        {
          q: 'Para quais formatos posso exportar?',
          a: 'PDF, PNG, SVG, MIDI, MusicXML, MEI, MNX, Braille e LRC; áudio em MP3, WAV, OGG, FLAC e AAC; e um vídeo MP4 da partitura tocando.',
        },
        {
          q: 'Onde ficam salvas as minhas partituras?',
          a: 'No seu próprio aparelho: as partituras abrem dele e são salvas de volta nele, e nada é enviado. Se a aba fechar antes de você salvar, a próxima visita oferece a última cópia, guardada no navegador a cada cinco minutos.',
        },
        {
          q: 'O que fica de fora da versão no navegador?',
          a: 'Muse Sounds e Muse Sampler, plugins VST, Muse Hub, SoundFonts próprias e as contas do MuseScore.com e do Audio.com, com o que elas salvam e publicam na nuvem.',
        },
        {
          q: 'O Melodraft é o MuseScore?',
          a: 'Não. O Melodraft é um projeto independente, feito do código-fonte do MuseScore Studio 4.7.6, que é licenciado sob a GPL-3.0. Não é afiliado nem endossado pela Muse Group.',
        },
      ],
    },
    notes: {
      // A soft hyphen: where the heading may break when its column is narrow.
      heading: 'Texto de contra­capa',
      body: [
        'Alguns computadores não deixam instalar nada: o da escola, o do trabalho, um Chromebook, um tablet. O Melodraft é para eles. É um editor de partituras completo que roda numa aba do navegador, e que vai com você no celular.',
        'Não é uma imitação. O Melodraft é feito do código-fonte do MuseScore Studio 4.7.6, licenciado sob a GPL-3.0, e o Melodraft também é licenciado sob a GPL-3.0. A notação e o som saem dos motores desse próprio programa; a interface em volta deles é do Melodraft. O código-fonte completo está no repositório do projeto no GitHub.',
        'É grátis e de código aberto. Não há cadastro nem plano pago. As suas partituras abrem do seu aparelho e são salvas de volta nele.',
        'O Melodraft é um projeto independente, não afiliado nem endossado pela Muse Group.',
      ],
      absent: 'O que fica fora do navegador: Muse Sounds e Muse Sampler, plugins VST, Muse Hub, SoundFonts próprias e as contas do MuseScore.com e do Audio.com, com o que elas salvam e publicam na nuvem.',
      source: 'Baixar o código-fonte completo',
      more: 'Código aberto e licença',
      trademark: 'MuseScore é uma marca da MuseScore Limited. O nome aparece aqui só para dizer de onde o Melodraft vem.',
    },
    close: {
      heading: 'Nada para instalar. Nada para pagar.',
    },
  },
  openSource: {
    title: 'Código aberto e licença | Melodraft',
    description:
      'O Melodraft é grátis e de código aberto, sob a GPL-3.0, feito do código do MuseScore Studio 4.7.6. Onde baixar o código-fonte completo.',
    heading: 'Código aberto e licença',
    lead: 'O Melodraft é grátis e de código aberto. Não há cadastro nem plano pago.',
    facts: {
      price: 'Preço',
      priceValue: 'Grátis',
      signUp: 'Cadastro',
      signUpValue: 'Nenhum',
      license: 'Licença',
      builtFrom: 'Feito de',
    },
    free: {
      heading: 'Grátis',
      body: ['O Melodraft não custa nada. Não há cadastro, conta nem plano pago: você abre o app e começa a escrever.'],
    },
    origin: {
      heading: 'De onde vem',
      body: [
        'O Melodraft é feito do código-fonte do MuseScore Studio 4.7.6, um programa de notação musical livre e de código aberto, licenciado sob a GPL-3.0. Os motores de notação e de som desse programa rodam em uma aba do navegador, com WebAssembly, dentro de uma interface feita por este projeto.',
        'O Melodraft também é licenciado sob a GPL-3.0. Você pode usá-lo, estudá-lo, compartilhá-lo e modificá-lo nos termos dessa licença. Ele não tem garantia.',
      ],
      absent: 'O que fica fora do navegador: Muse Sounds e Muse Sampler, plugins VST, Muse Hub, SoundFonts próprias e as contas do MuseScore.com e do Audio.com, com o que elas salvam e publicam na nuvem.',
    },
    source: {
      heading: 'O código-fonte completo',
      body: 'O código-fonte completo do Melodraft, sob a GPL-3.0, está no repositório do projeto no GitHub.',
      link: 'Baixar o código-fonte completo',
    },
    independent: {
      heading: 'Independente',
      body: ['O Melodraft é um projeto independente, não afiliado nem endossado pela Muse Group.'],
    },
    names: {
      heading: 'Nomes',
      body: [
        'Melodraft é o nome deste projeto. MuseScore é uma marca da MuseScore Limited. Aqui o nome aparece só em texto, para dizer de onde o Melodraft vem, e nenhum logotipo do MuseScore é usado.',
      ],
    },
    license: 'Ler a GNU General Public License v3.0 (em inglês)',
  },
  // The guide pages (task L41), written for what people search for in this language. Only the facts of en.ts.
  guides: {
    heading: 'Compactos',
    intro: 'Uma pergunta por página.',
    pages: {
      mscz: {
        title: 'Abrir arquivo .mscz no navegador, grátis | Melodraft',
        description:
          'Abra uma partitura .mscz online, no computador, no tablet ou no celular. Leia, ouça, edite e salve de novo. Grátis e sem cadastro.',
        heading: 'Abra um arquivo .mscz no navegador',
        lead: 'Leia a partitura, ouça, mude o que quiser e salve de novo, sem instalar nada.',
        link: 'Abrir um arquivo .mscz',
        facts: [
          { term: 'Abre', value: '.mscz' },
          { term: 'Salva', value: '.mscz' },
          { term: 'Preço', value: 'Grátis' },
          { term: 'Cadastro', value: 'Nenhum' },
        ],
        figure: {
          alt: 'O Melodraft com o arquivo ode-to-joy.mscz aberto e tocando: a partitura, o cursor de reprodução no fim do primeiro compasso e as paletas ao lado.',
          caption: 'Um arquivo .mscz aberto no Melodraft, tocando.',
        },
        entries: [
          {
            heading: 'Como abrir',
            steps: [
              'Abra o Melodraft. Ele começa nas suas partituras.',
              'Clique em “Abrir outra…” e escolha o arquivo .mscz. No computador, você também pode soltar o arquivo na página.',
              'A partitura aparece em páginas, como impressa. Aperte o play para ouvir, ou comece a editar.',
            ],
          },
          {
            heading: 'As mesmas páginas',
            body: [
              'Um arquivo .mscz é uma partitura salva pelo MuseScore Studio. O Melodraft é feito do código-fonte do MuseScore Studio 4.7.6, então é o motor do próprio programa que lê o arquivo e monta as páginas.',
              'Arquivos salvos por versões mais antigas também abrem.',
            ],
          },
          {
            heading: 'Salvar de novo',
            body: [
              'Salvar grava um arquivo .mscz no seu aparelho. No Chrome e no Edge, no computador, você escolhe onde; nos outros navegadores, ele vai para os seus downloads. Nada é enviado.',
              'Você também pode exportar a partitura em PDF, MusicXML, MIDI ou áudio.',
            ],
          },
        ],
        question: {
          q: 'Preciso instalar um programa para abrir um arquivo .mscz?',
          a: 'Não. O Melodraft abre o arquivo sozinho, no navegador. Ele não tem Muse Sounds nem plugins VST, então uma partitura que os usa toca com os sons do próprio Melodraft.',
        },
      },
      chromebook: {
        title: 'Editor de partituras para Chromebook, grátis | Melodraft',
        description:
          'Um editor de partituras online e completo para o Chromebook, numa aba do navegador. Escreva, ouça, imprima e exporte. Grátis, sem cadastro e sem instalar nada.',
        heading: 'Um editor de partituras para o seu Chromebook',
        lead: 'Ele abre numa aba do navegador: nada para instalar, nenhuma conta para criar.',
        link: 'Escrever partituras no Chromebook',
        facts: [
          { term: 'Roda', value: 'No navegador' },
          { term: 'Primeira visita', value: 'Cerca de 5 MB' },
          { term: 'Preço', value: 'Grátis' },
          { term: 'Cadastro', value: 'Nenhum' },
        ],
        figure: {
          alt: 'A janela de partitura nova do Melodraft, nos modelos: oito categorias, da geral à orquestral, e uma prévia da página.',
          caption: 'Uma partitura nova, a partir de um dos 41 modelos.',
        },
        entries: [
          {
            heading: 'Nada para instalar',
            body: [
              'Um Chromebook da escola ou do trabalho pode não deixar você adicionar programas. O Melodraft é uma página da web: abra e comece a escrever.',
              'A primeira visita baixa cerca de 5 MB, e os sons, mais uns 11 MB na primeira reprodução. Depois, abre do cache do navegador. Ainda é preciso ter conexão para abrir.',
            ],
          },
          {
            heading: 'Um editor de partituras completo',
            body: [
              'Notas, quiálteras, dinâmicas, letras, cifras e partes, com reprodução e mixer. Os menus e os atalhos são os do MuseScore Studio 4.7.6, o programa de computador de cujo código-fonte o Melodraft é feito.',
              'Nunca escreveu uma partitura? Um guia de uns cinco minutos leva você pela primeira, dentro do próprio app.',
            ],
          },
          {
            heading: 'Entregar o trabalho',
            body: [
              'Salve a partitura no Chromebook, imprima ou exporte em PDF, MusicXML, MIDI ou MP3. Nada é enviado.',
            ],
          },
        ],
        question: {
          q: 'Funciona num Chromebook administrado pela escola?',
          a: 'Deve funcionar, desde que a escola deixe o navegador abrir a página: não há extensão nem programa para adicionar. O Melodraft foi conferido no Chrome de um computador, ainda não num Chromebook.',
        },
      },
      tablet: {
        title: 'Editor de partituras para iPad e tablet, grátis | Melodraft',
        description:
          'Escreva partituras no iPad ou em outro tablet, com o dedo ou uma caneta. Um editor de partituras completo no navegador. Grátis, sem cadastro e sem instalar nada.',
        heading: 'Um editor de partituras para iPad e tablet',
        lead: 'Escreva com o dedo ou uma caneta, no navegador.',
        link: 'Escrever partituras no iPad ou no tablet',
        facts: [
          { term: 'Escreva com', value: 'Dedo ou caneta' },
          { term: 'Roda', value: 'No navegador' },
          { term: 'Preço', value: 'Grátis' },
          { term: 'Cadastro', value: 'Nenhum' },
        ],
        figure: {
          alt: 'O Melodraft no tamanho de um iPad deitado, escrevendo notas: sob a barra de ferramentas, uma fileira de teclas grandes com as notas de dó a si, uma pausa e setas, e a partitura embaixo.',
          caption: 'Escrevendo notas no tamanho de um iPad, com as teclas de toque.',
        },
        entries: [
          {
            heading: 'Teclas para os dedos',
            body: [
              'Escolha uma duração e toque na letra da nota, ou na pauta, no lugar dela. As setas movem a nota para cima e para baixo, e há teclas para as pausas e para apagar.',
              'Os botões são maiores numa tela de toque, um toque longo abre o menu do botão direito e a caneta funciona como o mouse.',
            ],
          },
          {
            heading: 'Os arquivos ficam com você',
            body: [
              'Abra um arquivo .mscz ou MusicXML do tablet e salve de volta quando terminar. No Safari, os arquivos salvos vão para os seus downloads. Nada é enviado.',
            ],
          },
          {
            heading: 'O que saber antes',
            body: [
              'O Safari não dá MIDI às páginas da web, então um teclado MIDI não funciona nele.',
              'O aparelho em que o Melodraft foi testado é um iPhone, no Safari. As telas de tablet foram conferidas no tamanho de um iPad, no navegador de um computador, ainda não num iPad.',
            ],
          },
        ],
        question: {
          q: 'Tem um app para baixar na App Store?',
          a: 'Não. O Melodraft roda no navegador, então não há nada para baixar de uma loja. Abra a página e comece a escrever.',
        },
      },
      export: {
        title: 'Exportar partitura em PDF, MIDI ou MP3, grátis | Melodraft',
        description:
          'Converta uma partitura .mscz ou MusicXML em PDF, MIDI, MP3, WAV e outros formatos, no navegador. Nada é enviado. Grátis e sem cadastro.',
        heading: 'Exporte a partitura em PDF, MIDI ou MP3',
        lead: 'Abra a partitura numa aba do navegador e leve-a no formato de que você precisa.',
        link: 'Exportar em PDF, MIDI ou MP3',
        facts: [
          { term: 'Páginas', value: 'PDF, PNG, SVG' },
          { term: 'Som', value: 'MP3, WAV, MIDI' },
          { term: 'Preço', value: 'Grátis' },
          { term: 'Cadastro', value: 'Nenhum' },
        ],
        figure: {
          alt: 'A janela de exportar do Melodraft sobre uma partitura: as partes a exportar à esquerda e, à direita, o formato, PDF, com as opções dele.',
          caption: 'A janela de exportar: quais partes, qual formato.',
        },
        entries: [
          {
            heading: 'Como exportar',
            steps: [
              'Abra o Melodraft e depois a sua partitura: .mscz, MusicXML, MIDI e outros.',
              'Clique em “Exportar” e escolha o formato e as partes.',
              'Clique em “Exportar…” na janela. O arquivo é salvo no seu aparelho.',
            ],
          },
          {
            heading: 'PDF, para o papel',
            body: [
              'Exporte a partitura inteira, cada parte num arquivo próprio ou todas as partes num arquivo só. PNG e SVG dão cada página como imagem.',
              'Para imprimir na hora, use Imprimir: abre a janela de impressão do navegador.',
            ],
          },
          {
            heading: 'MIDI e MusicXML, para outros programas',
            body: [
              'O MIDI leva as notas para um sequenciador. O MusicXML leva a partitura para outro programa de notação. MEI, MNX, Braille e LRC também estão lá.',
            ],
          },
          {
            heading: 'Áudio e vídeo',
            body: [
              'MP3, WAV, OGG, FLAC e AAC, com os sons que você ouve no app, e um vídeo MP4 da partitura enquanto ela toca. O vídeo leva várias vezes a duração da música para ficar pronto.',
            ],
          },
        ],
        question: {
          q: 'A minha partitura é enviada para ser convertida?',
          a: 'Não. O arquivo é feito no navegador, no seu próprio aparelho, e nada é enviado.',
        },
      },
      musicxml: {
        title: 'Converter MusicXML em partitura editável | Melodraft',
        description:
          'Abra um arquivo MusicXML (.musicxml, .xml ou .mxl) no navegador e tenha uma partitura para tocar, editar e imprimir. Grátis, sem cadastro e sem instalar nada.',
        heading: 'Converta MusicXML em partitura editável',
        lead: 'Abra o arquivo numa aba do navegador: ele vira páginas de música, prontas para tocar e mudar.',
        link: 'Converter MusicXML em partitura',
        facts: [
          { term: 'Abre', value: '.musicxml, .xml, .mxl' },
          { term: 'Salva', value: '.mscz' },
          { term: 'Preço', value: 'Grátis' },
          { term: 'Cadastro', value: 'Nenhum' },
        ],
        figure: {
          alt: 'O Melodraft com o arquivo ode-to-joy.musicxml aberto: um compasso da partitura está selecionado, e o painel de propriedades ao lado mostra o que pode ser mudado.',
          caption: 'Um arquivo MusicXML aberto no Melodraft, com um compasso selecionado.',
        },
        entries: [
          {
            heading: 'Como converter',
            steps: [
              'Abra o Melodraft, clique em “Abrir outra…” e escolha o arquivo .musicxml, .xml ou .mxl.',
              'Mude o que precisar: notas, tonalidade, compasso, letra, cifras, instrumentos, partes e layout.',
              'Salve em .mscz, ou exporte em PDF, MIDI, áudio ou MusicXML de novo.',
            ],
          },
          {
            heading: 'De onde vem o arquivo',
            body: [
              'MusicXML é o formato que os programas de notação usam para passar partituras uns aos outros. Se o seu exporta nesse formato, é com esse arquivo que a partitura vem para o Melodraft.',
            ],
          },
          {
            heading: 'Dê uma olhada',
            body: [
              'O MusicXML diz mais sobre as notas do que sobre a página, então o espaçamento e as quebras de linha podem sair diferentes do programa de origem. Confira antes de imprimir.',
            ],
          },
        ],
        question: {
          q: 'Ele lê um PDF ou a foto de uma partitura?',
          a: 'Não. O Melodraft abre arquivos que guardam as próprias notas, como MusicXML, MIDI e .mscz. Ele não lê música de um PDF nem de uma imagem.',
        },
      },
    },
  },
  privacy: {
    title: 'Privacidade | Melodraft',
    description: 'O que o site do Melodraft registra sobre você: nada, a menos que você aceite os cookies do Google Analytics. Como mudar a sua escolha.',
    descriptionNone: 'O site do Melodraft não grava cookies e não carrega ferramentas de análise. Não há cadastro, formulário nem publicidade.',
    heading: 'Privacidade',
    lead: {
      analytics: 'Nenhuma análise sem o seu sim.',
      none: 'Sem cookies, sem análise.',
    },
    facts: {
      cookies: 'Cookies',
      cookiesAnalytics: 'Se você aceitar',
      cookiesNone: 'Nenhum',
      analytics: 'Análise',
      analyticsValue: 'Só com o seu sim',
      analyticsNone: 'Nenhuma',
      signUp: 'Cadastro',
      signUpValue: 'Nenhum',
      ads: 'Anúncios',
      adsValue: 'Nenhum',
    },
    choice: {
      heading: 'A sua escolha',
      body: [
        'Na primeira visita, um aviso pergunta se o Google Analytics pode gravar cookies. Aceitar e Recusar têm o mesmo tamanho, e nada é carregado do Google antes da sua resposta, em qualquer país.',
        'A sua resposta fica no armazenamento local do navegador, não em um cookie, e não é enviada a lugar nenhum. Mude-a aqui ou em “Configurar cookies”, no pé de toda página. Recusar depois de ter aceitado apaga os cookies do Google Analytics deste site.',
      ],
      status: 'Neste navegador, você:',
      granted: 'aceitou',
      denied: 'recusou',
      none: 'ainda não escolheu',
      change: 'Mudar a sua escolha',
    },
    analytics: {
      heading: 'Se você aceitar',
      body: [
        'Este site carrega o Google Analytics 4, um serviço do Google. Ele registra as páginas que você abre aqui e quando, o site que trouxe você, o seu idioma, o tipo de aparelho e de navegador, e uma localização aproximada (país e cidade) que o Google calcula a partir do seu endereço IP. O Google Analytics não registra nem guarda endereços IP.',
        'A publicidade fica desligada: os Google signals e a personalização de anúncios estão desativados, e nenhum consentimento para anúncios é dado. Os números só mostram quantas pessoas visitam e quais páginas leem.',
      ],
      cookies: 'Os cookies que ele grava neste site:',
      gaCookie: 'Distingue as visitas do mesmo navegador. Expira em 2 anos.',
      sessionCookie: 'Guarda o estado da visita. Expira em 2 anos.',
      google: 'Como o Google usa as informações dos sites que usam os serviços dele',
    },
    declined: {
      heading: 'Se você recusar',
      body: [
        'Nada é carregado do Google e nenhum cookie é gravado. O site funciona do mesmo jeito.',
      ],
    },
    none: {
      heading: 'Sem cookies',
      body: [
        'Este site não grava cookies e não carrega ferramentas de análise.',
      ],
    },
    rest: {
      heading: 'Nada mais',
      body: [
        'Não há cadastro, formulário nem publicidade neste site. As fontes e as imagens vêm do próprio site, não de outra empresa.',
        'Esta página trata deste site. O app que ele abre trabalha com as suas partituras no seu próprio aparelho: elas abrem dele e são salvas de volta nele, e nada é enviado.',
      ],
    },
    contact: {
      heading: 'Contato',
      body: 'Quem responde por este site, e para onde escrever com qualquer pergunta sobre privacidade aqui:',
    },
  },
  notFound: {
    title: 'Página não encontrada | Melodraft',
    description: 'Não há página neste endereço do site do Melodraft. Volte à página inicial ou abra o app.',
    heading: 'Não está neste disco',
    lead: 'Não há página neste endereço. Ela pode ter mudado de lugar, ou há uma letra errada nele.',
    facts: {
      track: 'Faixa',
      onRecord: 'Neste disco',
      onRecordValue: 'Não',
    },
    ways: {
      heading: 'Para onde ir',
      home: 'Voltar à página inicial',
      homeDetail: 'O que é o Melodraft e o que ele faz.',
      appDetail: 'O próprio editor de partituras, grátis e sem cadastro.',
    },
  },
  consent: {
    label: 'Cookies',
    heading: 'Contar esta visita?',
    body: 'Se você aceitar, o Google Analytics grava cookies para contar as visitas e as páginas lidas. Se recusar, nada é carregado do Google.',
    accept: 'Aceitar',
    decline: 'Recusar',
    more: 'Privacidade',
    settings: 'Configurar cookies',
  },
  footer: {
    free: 'O Melodraft é grátis e de código aberto. Não há cadastro nem plano pago.',
    origin:
      'O Melodraft é feito do código-fonte do MuseScore Studio 4.7.6, que é licenciado sob a GPL-3.0. O Melodraft também é licenciado sob a GPL-3.0.',
    affiliation: 'O Melodraft é um projeto independente, não afiliado nem endossado pela Muse Group.',
    trademark: 'MuseScore é uma marca da MuseScore Limited, citada aqui só para dizer de onde o Melodraft vem.',
    source: 'Código-fonte completo',
    license: 'GNU General Public License v3.0 (em inglês)',
  },
} satisfies Dict;
