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
    open: 'Abrir o Notavia',
    note: 'Grátis · sem cadastro',
    stickerVerb: 'Abrir',
    stickerName: 'Notavia',
    stickerNote: 'grátis · sem cadastro',
  },
  home: {
    title: 'Notavia: o editor de partituras no navegador, grátis',
    description:
      'Escreva e edite partituras no navegador com o editor de partituras de computador. Grátis e de código aberto, sem cadastro e sem instalar nada.',
    heading: 'O editor de partituras de computador, numa aba do navegador.',
    lead: 'Grátis, sem cadastro e sem instalar nada.',
    edition: 'Edição gratuita',
    origin:
      'Feito do código-fonte do MuseScore Studio 4.7.6, sob a GPL-3.0. Um projeto independente, não afiliado nem endossado pela Muse Group.',
    compat: {
      yes: 'Roda no computador e no tablet.',
      no: 'No celular: ainda não.',
      note: 'Nada para instalar. A primeira visita baixa cerca de 22 MB, e os sons, mais uns 51 MB na primeira reprodução. Depois, abre do cache do navegador.',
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
      'O Notavia em uma aba do navegador com a “Ode à Alegria” aberta: os menus, a barra de entrada de notas, as paletas e a partitura gravada, com a primeira nota selecionada.',
    videoLabel: 'O Notavia tocando a “Ode à Alegria”: o cursor de reprodução percorre os cinco primeiros compassos.',
    ogImageAlt:
      'A capa do Notavia: a capa de um disco azul-cobalto com o nome e uma partitura, o app de verdade saindo dela e um adesivo laranja “Abrir Notavia”.',
    play: 'Tocar o trecho',
    pause: 'Pausar o trecho',
    soundOn: 'Ligar o som',
    soundOff: 'Desligar o som',
    sides: {
      heading: 'O que ele faz',
      intro: 'O mesmo programa do app de computador: os mesmos menus, a mesma gravura, os mesmos arquivos.',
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
            detail: 'No tablet: uma interface maior, uma barra de toque para a entrada de notas, um toque longo para o menu do botão direito e uma caneta que funciona como o mouse.',
          },
        ],
      },
      b: {
        side: 'Lado B',
        title: 'Ouvir e compartilhar',
        tracks: [
          {
            title: 'Reprodução',
            detail: 'Do início, de uma nota ou de uma seleção, com repetição, metrônomo, contagem inicial, o mixer e a velocidade de reprodução.',
          },
          {
            title: 'As suas SoundFonts',
            detail: 'Acrescente arquivos .sf2 e .sf3. Eles ficam no navegador para a próxima visita.',
          },
          {
            title: 'Os seus arquivos, no seu computador',
            detail: 'Abre o que o app de computador abre, de .mscz e MusicXML em diante, e salva de volta no seu computador.',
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
            detail: 'Se a aba fechar antes de você salvar, a próxima visita oferece a sua partitura de volta.',
          },
          {
            title: 'Setenta e um idiomas',
            detail: 'A interface vem em todos os idiomas que o app de computador tem.',
          },
        ],
      },
    },
    workshop: 'Na oficina: um motor próprio, mais rápido. Trabalho em andamento.',
    obi: ['NTV 4.7.6', 'Grátis', 'Sem cadastro', 'Nada para instalar', 'Computador e tablet', 'GPL-3.0'],
    faq: {
      side: 'Lado C',
      title: 'Perguntas',
      items: [
        {
          q: 'O que é o Notavia?',
          a: 'O Notavia é um editor de partituras grátis que roda numa aba do navegador. É o programa de computador, feito do código-fonte do MuseScore Studio 4.7.6: os mesmos menus, a mesma gravura, os mesmos arquivos.',
        },
        {
          q: 'O Notavia é grátis?',
          a: 'Sim. O Notavia é grátis e de código aberto, sob a GPL-3.0. Não tem cadastro, nem conta, nem plano pago.',
        },
        {
          q: 'Preciso instalar alguma coisa?',
          a: 'Não. O Notavia abre no navegador. A primeira visita baixa cerca de 22 MB, e os sons, mais uns 51 MB na primeira reprodução. Depois, abre do cache do navegador.',
        },
        {
          q: 'Funciona no Chromebook, no tablet ou no celular?',
          a: 'Funciona no computador, Chromebook incluído, e no tablet, com a interface maior, uma barra de toque para escrever as notas e uma caneta que funciona como o mouse. No celular, ainda não.',
        },
        {
          q: 'Abre arquivos do MuseScore?',
          a: 'Sim. O Notavia abre o que o programa de computador abre, do .mscz e do MusicXML em diante, e salva de volta no seu computador.',
        },
        {
          q: 'Para quais formatos posso exportar?',
          a: 'PDF, PNG, SVG, MIDI, MusicXML, MEI, MNX, Braille e LRC; áudio em MP3, WAV, OGG, FLAC e AAC; e um vídeo MP4 da partitura tocando.',
        },
        {
          q: 'Onde ficam salvas as minhas partituras?',
          a: 'No seu próprio computador: as partituras abrem dele e são salvas de volta nele. Se a aba fechar antes de você salvar, a próxima visita oferece a partitura de volta.',
        },
        {
          q: 'O que fica de fora da versão no navegador?',
          a: 'Os complementos e serviços on-line em volta do programa: Muse Sounds e Muse Sampler, plugins VST, Muse Hub e as contas do MuseScore.com e do Audio.com.',
        },
        {
          q: 'O Notavia é o MuseScore?',
          a: 'Não. O Notavia é um projeto independente, feito do código-fonte do MuseScore Studio 4.7.6, que é licenciado sob a GPL-3.0. Não é afiliado nem endossado pela Muse Group.',
        },
      ],
    },
    notes: {
      // A soft hyphen: where the heading may break when its column is narrow.
      heading: 'Texto de contra­capa',
      body: [
        'Alguns computadores não deixam instalar nada: o da escola, o do trabalho, um Chromebook, um tablet. O Notavia é para eles. É o editor de partituras de computador, o programa inteiro, rodando numa aba do navegador.',
        'Não é uma imitação. O Notavia é feito do código-fonte do MuseScore Studio 4.7.6, licenciado sob a GPL-3.0, e o Notavia também é licenciado sob a GPL-3.0. O código-fonte completo (o código, o patch, as fontes do Qt e o THIRD-PARTY-NOTICES.txt) está na página de código-fonte do app.',
        'É grátis e de código aberto. Não há cadastro nem plano pago. As suas partituras abrem do seu computador e são salvas de volta nele.',
        'O Notavia é um projeto independente, não afiliado nem endossado pela Muse Group.',
      ],
      absent: 'Os complementos e serviços on-line em volta do programa ficam fora do navegador: Muse Sounds e Muse Sampler, plugins VST, Muse Hub e as contas do MuseScore.com e do Audio.com.',
      source: 'Baixar o código-fonte completo',
      more: 'Código aberto e licença',
      trademark: 'MuseScore é uma marca da MuseScore Limited. O nome aparece aqui só para dizer de onde o Notavia vem.',
    },
    close: {
      heading: 'Nada para instalar. Nada para pagar.',
    },
  },
  openSource: {
    title: 'Código aberto e licença | Notavia',
    description:
      'O Notavia é grátis e de código aberto, sob a GPL-3.0, feito do código do MuseScore Studio 4.7.6. Onde baixar o código-fonte completo.',
    heading: 'Código aberto e licença',
    lead: 'O Notavia é grátis e de código aberto. Não há cadastro nem plano pago.',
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
      body: ['O Notavia não custa nada. Não há cadastro, conta nem plano pago: você abre o app e começa a escrever.'],
    },
    origin: {
      heading: 'De onde vem',
      body: [
        'O Notavia é feito do código-fonte do MuseScore Studio 4.7.6, um programa de notação musical livre e de código aberto, licenciado sob a GPL-3.0. As mudanças deste projeto fazem esse programa rodar em uma aba do navegador, com WebAssembly.',
        'O Notavia também é licenciado sob a GPL-3.0. Você pode usá-lo, estudá-lo, compartilhá-lo e modificá-lo nos termos dessa licença. Ele não tem garantia.',
      ],
      absent: 'Os complementos e serviços on-line em volta desse programa ficam fora do navegador: Muse Sounds e Muse Sampler, plugins VST, Muse Hub e as contas do MuseScore.com e do Audio.com.',
    },
    source: {
      heading: 'O código-fonte completo',
      intro: 'Tudo o que é preciso para compilar o programa que o app roda está na página de código-fonte do próprio app, servida pelo mesmo servidor:',
      items: [
        'o código do MuseScore Studio 4.7.6 com as mudanças deste projeto já aplicadas, e os scripts de compilação;',
        'o patch, só com as mudanças deste projeto;',
        'as fontes do Qt, o framework com que o programa é feito;',
        'o THIRD-PARTY-NOTICES.txt: cada biblioteca, fonte e som do programa, com a sua licença.',
      ],
      link: 'Baixar o código-fonte completo',
    },
    independent: {
      heading: 'Independente',
      body: ['O Notavia é um projeto independente, não afiliado nem endossado pela Muse Group.'],
    },
    names: {
      heading: 'Nomes',
      body: [
        'Notavia é o nome deste projeto. MuseScore é uma marca da MuseScore Limited. Aqui o nome aparece só em texto, para dizer de onde o Notavia vem, e nenhum logotipo do MuseScore é usado.',
      ],
    },
    license: 'Ler a GNU General Public License v3.0 (em inglês)',
  },
  privacy: {
    title: 'Privacidade | Notavia',
    description: 'O que o site do Notavia registra sobre você: nada, a menos que você aceite os cookies do Google Analytics. Como mudar a sua escolha.',
    descriptionNone: 'O site do Notavia não grava cookies e não carrega ferramentas de análise. Não há cadastro, formulário nem publicidade.',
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
        'Esta página trata deste site. O app que ele abre trabalha com as suas partituras no seu próprio computador: elas abrem dele e são salvas de volta nele.',
      ],
    },
    contact: {
      heading: 'Contato',
      body: 'Quem responde por este site, e para onde escrever com qualquer pergunta sobre privacidade aqui:',
    },
  },
  notFound: {
    title: 'Página não encontrada | Notavia',
    description: 'Não há página neste endereço do site do Notavia. Volte à página inicial ou abra o app.',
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
      homeDetail: 'O que é o Notavia e o que ele faz.',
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
    free: 'O Notavia é grátis e de código aberto. Não há cadastro nem plano pago.',
    origin:
      'O Notavia é feito do código-fonte do MuseScore Studio 4.7.6, que é licenciado sob a GPL-3.0. O Notavia também é licenciado sob a GPL-3.0.',
    affiliation: 'O Notavia é um projeto independente, não afiliado nem endossado pela Muse Group.',
    trademark: 'MuseScore é uma marca da MuseScore Limited, citada aqui só para dizer de onde o Notavia vem.',
    source: 'Código-fonte completo',
    license: 'GNU General Public License v3.0 (em inglês)',
  },
} satisfies Dict;
