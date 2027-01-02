import type { Dict } from './en';
import { CATALOG_NUMBER } from '../version.ts';

// Every key translated (task L8): no fallback to English, so `astro check` fails if one is missing.
export default {
  langName: 'Português (Brasil)',
  langShort: 'Português',
  nav: {
    label: 'Principal',
    home: 'Início',
    whatItDoes: 'O que ele faz',
    supporters: 'Quem usa',
    openSource: 'Código aberto',
    privacy: 'Privacidade',
    cookies: 'Política de cookies',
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
    title: 'Melodraft: editor de partituras grátis e conversor com IA',
    description:
      'Escreva e edite partituras no navegador, e transforme foto, PDF ou áudio em partitura com IA. No computador, tablet ou celular. Grátis, sem cadastro e sem instalar nada.',
    heading: 'Um editor de partituras completo, numa aba do navegador.',
    lead: 'Grátis, sem cadastro e sem instalar nada.',
    edition: 'Edição gratuita',
    origin:
      'Feito do código-fonte do MuseScore Studio 4.7.6, sob a GPL-3.0. Um projeto independente, não afiliado nem endossado pela Muse Group.',
    compat: {
      yes: 'Em computador, tablet e celular.',
      phone: 'No celular: testado num iPhone.',
      note: 'Nada para instalar. A primeira visita baixa cerca de 5 MB, e os sons, mais uns 11 MB na primeira reprodução. Depois, abre do cache do navegador.',
      /** On the first screen, under the notice: a link to the Convert file insert (task L65). */
      convert: 'Foto, PDF ou áudio viram partitura com IA',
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
      'A capa do Melodraft: a capa de um disco azul-cobalto com o nome e uma partitura, o app de verdade saindo dela e um adesivo laranja “Abrir Melodraft”. Foto, PDF ou áudio viram partitura com IA.',
    play: 'Tocar o trecho',
    pause: 'Pausar o trecho',
    soundOn: 'Ligar o som',
    soundOff: 'Desligar o som',
    // Who uses Melodraft and approves of it (src/supporters.ts has the names and the links): that, and only what each one
    // says of themselves.
    supporters: {
      heading: 'Quem usa e aprova',
      website: 'Site',
      people: {
        alvaro: {
          role: 'Violinista e professor de violino.',
          approves: 'Ele usa e recomenda o Melodraft.',
          body: [
            'Álvaro é licenciado em Música e especialista em Docência do Ensino Superior. Integra a Orquestra Joseense e é um dos fundadores do Centro Musical Ysaÿe®.',
            'À frente do projeto La Folia, atua na educação musical com aulas online, conteúdos didáticos e ferramentas digitais para o estudo da música. Seu trabalho reúne mais de 90 mil seguidores nas redes sociais.',
          ],
          logoAlt: 'Logo do La Folia: uma letra L dourada e ornamentada, com um caderno e uma pena, sobre preto, dentro de um aro dourado.',
        },
      },
    },
    // The way to the Vitrine (docs/VITRINE.md): the wall where one sees oneself, after "Used and approved by", and the
    // invitation at the end of the guides. The button and the kinds of people are the Vitrine's own words (vitrine/src/i18n).
    vitrine: {
      heading: 'Apareça na Vitrine',
      lead: 'Uma página só sua, com foto, contatos e o que você toca. É para alunos e bandas encontrarem você.',
      label: 'Veja como fica: escreva seu nome',
      name: 'Seu nome',
      placeholder: 'Seu nome ou o da banda',
      kind: 'O que você é',
      small: 'Grátis. Só quem publica cria conta: o editor continua sem cadastro.',
      teach: {
        heading: 'Você dá aula?',
        lead: 'Apareça para quem procura professor na sua cidade ou online. Grátis, na Vitrine do Melodraft.',
      },
    },
    // Convert file (task L63): the insert between “Used and approved by” and the obi. Only what the app does today,
    // checked against leve/src/convertTexts.ts and the band on the app’s Home (leve/src/i18n.ts, cvb…); the small print
    // agrees with privacy.convert. The picture is a drawing made from the app’s own engraving, and says so.
    convert: {
      spine: 'Converter arquivo',
      formats: 'Foto · PDF · Áudio',
      heading: 'Foto, PDF ou áudio viram partitura com IA.',
      /** The words of the heading printed in cobalt, as they stand in it. */
      ai: 'com IA.',
      lead: 'A IA lê a página ou ouve a gravação, escreve as notas e abre a partitura, pronta para editar, tocar e exportar. Ela erra algumas notas: vale conferir.',
      sourcesLabel: 'O que entra',
      beta: 'Beta',
      // D1 to D5, in this order: a photo, a PDF, a piano recording, another instrument or a voice, a tab's sound.
      sources: [
        {
          title: 'Uma foto da partitura impressa',
          detail: 'Tirada com o celular: uma imagem da página.',
          tag: 'Foto',
          caption: 'À esquerda, uma página impressa como uma foto de celular a mostra; à direita, os mesmos compassos numa partitura do Melodraft.',
        },
        {
          title: 'Um PDF',
          detail: 'Baixado ou escaneado.',
          tag: 'PDF',
          caption: 'À esquerda, a página de um PDF escaneado; à direita, os mesmos compassos numa partitura do Melodraft.',
        },
        {
          title: 'Uma gravação de piano',
          detail: 'O mais preciso: sai uma partitura de piano.',
          tag: 'Piano',
          caption: 'À esquerda, o som de um piano; à direita, uma partitura de piano, como o Melodraft escreve.',
        },
        {
          title: 'Outro instrumento, ou voz',
          detail: 'Uma pauta para cada instrumento que ele ouvir: um bom rascunho para revisar.',
          tag: 'Áudio',
          caption: 'À esquerda, o som de um violino; à direita, uma pauta, como o Melodraft escreve para cada instrumento.',
        },
        {
          title: 'O som de outra aba',
          detail: 'Grave o que toca numa aba: só no Chrome e no Edge do computador.',
          tag: 'Aba',
          caption: 'À esquerda, o som de uma aba que está tocando; à direita, a partitura, como o Melodraft escreve.',
        },
      ],
      captionLead: 'Arraste a linha.',
      drawing: 'Um desenho, feito com a gravura do próprio app.',
      drag: 'Arraste',
      slider: 'A linha entre o que entra e a partitura',
      value: '{in} {a}%, partitura {b}%',
      score: 'Partitura',
      youtube: {
        heading: 'De um vídeo do YouTube? Não há link para colar.',
        steps: ['Escolha um áudio ou um vídeo que você já tem.', 'Ou grave o som da aba do vídeo, no Chrome ou no Edge do computador.'],
      },
      fine: 'A foto, o PDF e o áudio vão para o serviço de conversão do Melodraft e não treinam nenhuma IA. São apagados depois de convertidos, a não ser que você escolha nos enviar um para ajudar a melhorar. No Chrome e no Edge do computador, a foto e o PDF podem ser convertidos no próprio navegador.',
      privacy: 'O que é enviado, e por quanto tempo',
      // The stamp's three lines: it opens the app's Home, where the Convert file band is (DESIGN.md, the One Sticker Rule).
      stamp: { verb: 'Converter', name: 'um arquivo', note: 'grátis · sem conta' },
    },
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
            title: 'Os seus arquivos são seus',
            detail: 'Abre o que o app de computador abre, de .mscz e MusicXML em diante, e salva de volta no seu aparelho ou, se você quiser, no seu próprio Google Drive ou OneDrive. Abrir e salvar não nos envia nada.',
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
    obi: [CATALOG_NUMBER, 'Grátis', 'Sem cadastro', 'Nada para instalar', 'Computador, tablet e celular', 'GPL-3.0'],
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
          a: 'Sim. O Melodraft é grátis e de código aberto, sob a GPL-3.0. Não tem cadastro, nem conta, nem plano pago. Só quem publica um perfil na Vitrine, a página dele para músicos, cria uma conta lá.',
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
          q: 'Dá para transformar uma foto, um PDF ou um áudio em partitura?',
          a: 'Sim, com IA. O Melodraft tem um conversor de partituras com IA, grátis: no app, Arquivo › Convert file lê a foto de uma partitura impressa ou um PDF, ou ouve uma gravação, e abre numa aba nova uma partitura que você edita. No áudio, o piano sai mais preciso; outros instrumentos e voz saem como um rascunho. A IA erra algumas notas, então confira a partitura antes de usar. Há um limite de conversões por dia.',
        },
        {
          q: 'Onde o Melodraft usa IA?',
          a: 'Só para converter arquivos. Ali, modelos de IA leem a foto ou o PDF, ou ouvem o áudio, e escrevem as notas que estão lá: eles não compõem. A edição, a gravura e a reprodução não usam IA. Os arquivos que você converte não são usados para treinar nenhuma IA. Eles são apagados depois, a não ser que você escolha nos enviar um para ajudar a melhorar.',
        },
        {
          q: 'Para quais formatos posso exportar?',
          a: 'PDF, PNG, SVG, MIDI, MusicXML, MEI, MNX, Braille e LRC; áudio em MP3, WAV, OGG, FLAC e AAC; e um vídeo MP4 da partitura tocando.',
        },
        {
          q: 'Onde ficam salvas as minhas partituras?',
          a: 'No seu próprio aparelho ou, se você quiser, no seu próprio Google Drive ou OneDrive. Nos dois casos, abrir e salvar não nos envia nada. Se a aba fechar antes de você salvar, a próxima visita oferece a última cópia, guardada no navegador a cada cinco minutos.',
        },
        {
          q: 'Posso abrir as minhas partituras em outro computador?',
          a: 'Pode. Salve a partitura no seu Google Drive ou OneDrive, pela setinha ao lado de Salvar, e abra no outro computador pela aba com esse nome, no Início. Não é sincronização: uma mudança é salva lá quando você clica em Salvar.',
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
        'É grátis e de código aberto. Não há cadastro nem plano pago. As suas partituras abrem do seu aparelho e são salvas de volta nele, ou no seu próprio Google Drive ou OneDrive.',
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
    plates: {
      scan: {
        label: 'Uma foto de uma página e a partitura feita dela, compasso por compasso',
        photo: 'Foto',
        score: 'Partitura',
        again: 'Ler de novo',
        previous: 'Compasso anterior',
        next: 'Próximo compasso',
        bar: 'Compasso {n} de {total}',
        captionLead: 'Escolha um compasso, na foto ou na partitura.',
        caption:
          'Ele acende nas duas, como no app. A foto da página impressa é simulada; a partitura é o que o Converter escreveu a partir dessa mesma imagem, sem correção.',
      },
      audio: {
        label: 'Uma gravação de piano e a partitura feita dela',
        play: 'Tocar',
        pause: 'Pausar',
        position: 'Posição na gravação',
        clock: '{now} de {total}',
        captionLead: 'Aperte “Tocar”: cada nota é escrita quando soa.',
        caption:
          'A gravação é um minueto de Petzold, tocado pelo piano do próprio app; a partitura é o que o Converter escreveu a partir desse mesmo arquivo, sem correção.',
      },
      online: {
        label: 'Uma pauta e um piano para experimentar',
        hear: 'Ouvir',
        stop: 'Parar',
        again: 'Recomeçar',
        keys: 'Teclas do piano',
        written: '{note}: nota {n} de {total}',
        names: ['Dó', 'Ré', 'Mi', 'Fá', 'Sol', 'Lá', 'Si'],
        captionLead: 'Aperte as teclas e escreva.',
        caption:
          'Depois da primeira, as letras de A a G do seu teclado também funcionam. As notas claras são a “Ode à Alegria”: siga por elas ou escreva a sua música. O editor completo está a um clique.',
      },
    },
    pages: {
      scan: {
        title: 'Converter PDF ou foto em partitura, grátis | Melodraft',
        description:
          'Transforme um PDF ou uma foto de partitura impressa em partitura para editar, tocar e exportar em MusicXML, com IA, no navegador. Grátis, sem cadastro.',
        heading: 'PDF ou foto vira partitura',
        lead: 'A IA lê a página impressa e escreve as notas, prontas para conferir, tocar e mudar.',
        link: 'Converter PDF ou foto em partitura',
        facts: [
          { term: 'Recebe', value: 'PDF, JPG, PNG' },
          { term: 'Entrega', value: 'Partitura editável' },
          { term: 'Preço', value: 'Grátis' },
          { term: 'Cadastro', value: 'Nenhum' },
        ],
        figure: {
          alt: 'O Melodraft depois de converter uma foto de “Für Elise”: a partitura no meio, a foto ao lado, no painel do original, e o mesmo compasso marcado nas duas.',
          caption: 'No app: a partitura, o original ao lado e um compasso marcado nos dois.',
        },
        entries: [
          {
            heading: 'Como converter',
            steps: [
              'Abra o Melodraft e aperte “Converter um arquivo”.',
              'Aperte “Selecionar” e escolha um PDF, ou até 10 fotos das páginas. No celular, “Tirar foto” abre a câmera.',
              'Aperte “Converter”. A partitura abre numa aba nova, com o original ao lado.',
            ],
          },
          {
            heading: 'Confira com a página',
            body: [
              'A IA erra algumas notas. Selecione um compasso na partitura ou no original e ele fica marcado nos dois: assim é fácil achar o erro. Corrija ali mesmo e aperte o play para ouvir.',
            ],
          },
          {
            heading: 'O que ela lê',
            body: [
              'Partituras impressas: as notas e as pausas, as claves, a armadura, a fórmula de compasso, o título e o andamento impresso. Lê também a letra da música, com cada sílaba embaixo da sua nota. Só no alfabeto latino, e uma ou outra sílaba pode precisar de correção.',
              'Para uma boa foto, enquadre a página inteira, bem de cima e com boa luz. A foto de uma tela sai pior que a de um papel.',
            ],
          },
          {
            heading: 'Para onde vai o arquivo',
            body: [
              'Para o serviço de conversão do Melodraft, que o apaga depois de convertido, a não ser que você escolha nos enviar para ajudar a melhorar. Ele não treina nenhuma IA. No Chrome e no Edge do computador, a foto e o PDF podem ser convertidos no próprio navegador.',
              'Não há conta nem nada a pagar, só um limite de conversões por dia.',
            ],
          },
        ],
        question: {
          q: 'Como transformar um PDF em MusicXML?',
          a: 'Converta o PDF, confira a partitura, aperte “Exportar” e escolha MusicXML. Na mesma janela, ela também sai em MIDI, MP3 ou num PDF limpo.',
        },
      },
      audio: {
        title: 'Transformar áudio em partitura com IA, grátis | Melodraft',
        description:
          'Transforme uma gravação de piano, voz ou outros instrumentos em partitura editável, com IA, no navegador. MP3, WAV, FLAC ou M4A. Grátis, sem cadastro.',
        heading: 'Áudio vira partitura',
        lead: 'A IA ouve a gravação e escreve as notas: um primeiro rascunho para corrigir, tocar e imprimir.',
        link: 'Transformar áudio em partitura',
        facts: [
          { term: 'Recebe', value: 'MP3, WAV, FLAC, M4A, AAC e vídeo' },
          { term: 'Duração', value: 'Até 10 min' },
          { term: 'Preço', value: 'Grátis' },
          { term: 'Cadastro', value: 'Nenhum' },
        ],
        figure: {
          alt: 'A janela do Melodraft que converte áudio em partitura: o arquivo escolhido e, na pergunta sobre o que toca no áudio, três respostas: piano, voz e outros instrumentos.',
          caption: 'No app: o arquivo, e o que toca nele.',
        },
        entries: [
          {
            heading: 'Como converter',
            steps: [
              'Abra o Melodraft e aperte “Converter um arquivo”.',
              'Aperte “Selecionar” e escolha um arquivo MP3, WAV, FLAC, M4A (o do Gravador do iPhone) ou AAC, ou um vídeo MP4, MOV, M4V ou WEBM, de até 10 minutos.',
              'Diga o que toca nele, “Piano”, “Voz” ou “Outros instrumentos”, e aperte “Converter”. A partitura abre numa aba nova.',
            ],
          },
          {
            heading: 'O que sai melhor',
            body: [
              'Piano é o mais preciso, e sai como partitura de piano. Voz é para uma pessoa cantando sozinha, sem acompanhamento.',
              'Outros instrumentos ganham uma pauta cada: cordas, sopros, um coro ou uma banda. Quanto menos deles, melhor o resultado.',
            ],
          },
          {
            heading: 'Um rascunho, não a versão final',
            body: [
              'A conversão de áudio está em beta, e a IA erra algumas notas e ritmos. A partitura abre num editor completo: ouça, compare com a gravação e corrija o que precisar.',
              'Quando estiver certa, imprima ou exporte em PDF, MusicXML ou MIDI.',
            ],
          },
          {
            heading: 'Para onde vai o arquivo',
            body: [
              'Para o serviço de conversão do Melodraft, que o apaga depois de convertido, a não ser que você escolha nos enviar para ajudar a melhorar. Ele não treina nenhuma IA. De um vídeo, só o som é enviado: a imagem fica no seu aparelho.',
              'Não há conta nem nada a pagar, só um limite de conversões por dia.',
            ],
          },
        ],
        question: {
          q: 'Dá para transformar um vídeo do YouTube em partitura?',
          a: 'Não há link para colar. Escolha um arquivo de áudio ou de vídeo que você já tenha ou, no Chrome ou no Edge do computador, use “Gravar uma aba” para gravar o som da aba em que o vídeo toca.',
        },
      },
      online: {
        title: 'Criar partitura online, grátis e sem cadastro | Melodraft',
        description:
          'Escreva partituras online num editor completo: notas, letra, cifras, partes e reprodução, no navegador. Grátis, sem cadastro e sem instalar nada.',
        heading: 'Escreva partituras online',
        lead: 'Experimente aqui mesmo. Depois, abra o editor completo: grátis e sem conta.',
        link: 'Criar partitura online',
        facts: [
          { term: 'Roda', value: 'No navegador' },
          { term: 'Salva em', value: '.mscz' },
          { term: 'Preço', value: 'Grátis' },
          { term: 'Cadastro', value: 'Nenhum' },
        ],
        figure: {
          alt: 'O Melodraft com as primeiras notas da “Ode à Alegria” numa partitura nova: a barra com as figuras, as paletas e a pauta com o cursor de entrada.',
          caption: 'As mesmas primeiras notas, no app.',
        },
        entries: [
          {
            heading: 'Sua primeira partitura',
            steps: [
              'Abra o Melodraft e aperte “Nova partitura”. Escolha um modelo ou os seus instrumentos.',
              'Aperte N, escolha uma figura e digite as notas, de A (lá) a G (sol). No celular ou no tablet, toque nas letras.',
              'Aperte o play para ouvir.',
            ],
          },
          {
            heading: 'Um editor completo',
            body: [
              'Quiálteras, dinâmicas, letra, cifras, tablatura e partes, com reprodução e mixer. O Melodraft é feito do código-fonte do MuseScore Studio 4.7.6, com os mesmos menus e atalhos.',
            ],
          },
          {
            heading: 'Sua música fica com você',
            body: [
              'O que você escreve fica no seu aparelho, ou no seu próprio Google Drive ou OneDrive, se você salvar lá: não é enviado para nós. Salve em .mscz, imprima ou exporte em PDF, MusicXML, MIDI ou MP3.',
            ],
          },
          {
            heading: 'Em qualquer tela',
            body: [
              'É o mesmo editor no computador, no tablet e no celular. A primeira visita baixa cerca de 5 MB, e os sons, mais uns 11 MB na primeira reprodução.',
            ],
          },
        ],
        question: {
          q: 'Existe um limite de partituras?',
          a: 'Não. As partituras são arquivos seus, no seu aparelho ou no seu Google Drive ou OneDrive, então você escreve quantas quiser. O Melodraft é grátis e de código aberto, e não há conta para criar.',
        },
      },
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
              'Salvar grava um arquivo .mscz no seu aparelho. No Chrome e no Edge, no computador, você escolhe onde; nos outros navegadores, ele vai para os seus downloads. Salvando assim, nada é enviado.',
              'Você também pode exportar a partitura em PDF, MusicXML, MIDI ou áudio.',
            ],
          },
          {
            heading: 'Salvar no Google Drive ou no OneDrive',
            steps: [
              'Clique na setinha ao lado de Salvar e escolha Google Drive ou OneDrive.',
              'Entre na sua conta na página que abre e autorize o Melodraft. A partitura vai para uma pasta chamada Melodraft, na sua própria conta.',
              'Daí em diante, Salvar grava no mesmo arquivo. Em outro aparelho, abra pela aba Google Drive ou OneDrive do Início.',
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
            ],
          },
          {
            heading: 'Entregar o trabalho',
            body: [
              'Salve a partitura no Chromebook ou no seu Google Drive, imprima ou exporte em PDF, MusicXML, MIDI ou MP3. Ela não é enviada para nós. Com uma conta do Google da escola, pode ser preciso que a escola libere o Google Drive antes.',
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
              'Abra um arquivo .mscz ou MusicXML do tablet, ou do seu Google Drive ou OneDrive, e salve de volta quando terminar. No Safari, os arquivos salvos no tablet vão para os seus downloads. As suas partituras não são enviadas para nós.',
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
          a: 'Sim, com IA. No app, Arquivo › Convert file transforma um PDF ou a foto de uma partitura impressa numa partitura que você edita, aberta numa aba nova: confira com a página. Arquivos que guardam as próprias notas, como MusicXML, MIDI e .mscz, abrem direto, sem conversão.',
        },
      },
    },
  },
  privacy: {
    title: 'Privacidade | Melodraft',
    description: 'O site e o app do Melodraft só carregam o Google Analytics se você aceitar os cookies. O que ele registra, o que a conversão de arquivos envia e como mudar a escolha.',
    descriptionNone: 'O site do Melodraft não grava cookies e não carrega ferramentas de análise. Não há cadastro, formulário nem publicidade.',
    heading: 'Privacidade',
    lead: {
      analytics: 'Nenhuma análise sem o seu sim.',
      none: 'Sem cookies, sem análise.',
    },
    facts: {
      cookies: 'Cookies',
      cookiesAnalytics: '1, ou 3 se você aceitar',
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
        'Na primeira visita, um aviso pergunta se o Google Analytics pode gravar cookies. Aceitar e Recusar têm o mesmo tamanho, e o Google Analytics não é carregado antes da sua resposta, em qualquer país.',
        'A sua resposta fica neste navegador e vale para este site, para o app e para a Vitrine. Mude-a aqui ou em “Configurar cookies”, no pé de toda página e do Início do app, ou em “Cookies”, no pé da Vitrine. Recusar depois de ter aceitado desliga o Google Analytics e apaga os cookies dele.',
      ],
    },
    analytics: {
      heading: 'Se você aceitar',
      body: [
        'Este site carrega o Google Analytics 4, um serviço do Google. Ele registra as páginas que você abre aqui e quando, os cliques que abrem o app ou a Vitrine, o site que trouxe você, o seu idioma, o tipo de aparelho e de navegador, o tamanho da tela, e uma localização aproximada (país e cidade) que o Google calcula a partir do seu endereço IP. O Google Analytics não registra nem guarda endereços IP.',
        'O app também o carrega. Lá, ele registra que o app foi aberto, quando e por quanto tempo, e quais funções são usadas: uma partitura nova, o formato de uma partitura aberta ou exportada (como PDF ou MusicXML), o Tocar, um plugin de fábrica pelo nome, e a conversão de um arquivo em partitura: que começou, terminou ou falhou, só com o tipo do arquivo (imagem, PDF, arquivo de áudio ou gravação de uma aba; piano ou não), onde foi feita (no serviço de conversão ou no navegador), o motivo da falha, de uma lista fixa (como serviço cheio ou nenhuma música encontrada), e o Boa ou Ruim que você der ao resultado. Registra também que a página de apoio foi aberta e de onde (support_open), e que o código Pix foi copiado, em português do Brasil (support_copy), ou o link do Ko-fi foi aberto, nos outros idiomas (support_kofi); não se você pagou, o que o app não sabe. Vão também os mesmos dados de aparelho, idioma e localização. Nada das suas partituras nem dos arquivos que você converte é enviado ao Google Analytics: nem o nome, nem o título, nem o conteúdo. Registra também que o convite para a Vitrine apareceu depois de uma exportação (vitrine_offer), e que ela foi aberta e de onde (vitrine_open). Na Vitrine, ele registra o tipo de página aberta, e se alguém publicou, deu uma estrela, compartilhou ou abriu um contato; nunca qual perfil foi visto nem o que foi procurado.',
        'A publicidade fica desligada: os Google signals e a personalização de anúncios estão desativados, e nenhum consentimento para anúncios é dado. Os números só mostram quantas pessoas visitam, quais páginas leem, quantas usam o app e quais funções dele.',
      ],
      google: 'Como o Google usa as informações dos sites que usam os serviços dele',
    },
    declined: {
      heading: 'Se você recusar',
      body: [
        'O Google Analytics não é carregado e não grava nenhum cookie; só a sua resposta fica guardada. O site e o app funcionam do mesmo jeito.',
      ],
    },
    none: {
      heading: 'Sem cookies',
      body: [
        'Este site não grava cookies e não carrega ferramentas de análise.',
      ],
    },
    convert: {
      heading: 'Converter um arquivo em partitura',
      body: [
        'No app, Arquivo › Convert file transforma uma foto, um PDF ou um arquivo de áudio em partitura. Para isso, o arquivo que você escolhe vai ao serviço de conversão do Melodraft, em convert.melodraft.com: um programa num servidor que quem responde por este site aluga da Hostinger, entregue pela Cloudflare. A IA que o lê ou ouve roda nesse mesmo servidor: o arquivo não vai a nenhum outro serviço de IA. Todo áudio vai para lá, de piano ou de qualquer outro instrumento ou voz, e também o som de uma aba gravado com “Gravar uma aba” (no Chrome e no Edge do computador), que antes vira um arquivo de áudio. De um vídeo, o app tira antes o som, no seu aparelho, e só o som é enviado, também quando você escolhe nos enviar o arquivo: a imagem não sai do aparelho. Só no Chrome e no Edge do computador uma foto ou um PDF pode ser convertido no próprio navegador, quando isso é mais rápido ou o serviço não pode recebê-lo; aí ele não sai do seu aparelho, a não ser que você o envie com o seu comentário, como explicado abaixo.',
        'O que você envia para converter é apagado assim que a conversão termina, ou quando você a cancela. Não é usado para treinar nenhuma IA. A partitura que sai dela é apagada assim que o app a baixa, ou 30 minutos depois de pronta, se o app não a baixar. Não há conta nem nome. Para limitar quantas conversões cada pessoa faz por dia, o app envia junto com o arquivo um número sorteado no seu aparelho, trocado por outro a cada dia: ele não diz quem você é nem liga um dia ao outro. O serviço guarda esse número e o seu endereço IP só como códigos embaralhados, na memória e nunca no disco, e os esquece no dia seguinte. O registro dele guarda só o conversor, quantas páginas ou segundos o arquivo tinha, quanto tempo levou e a memória usada: nada sobre quem enviou o quê.',
        'O serviço também guarda totais de cada dia: quantos aparelhos o usaram, quantas conversões de foto, PDF e áudio começaram, terminaram, falharam ou foram canceladas e por quê, quantos arquivos foram recusados e por quê (quando o formato não é aceito, também a extensão do arquivo, como “docx”, nunca o nome dele) e quanto se esperou na fila. São só números somados, que não dizem quem é ninguém; por isso contam todos, também quem recusa os cookies.',
        'Depois de uma conversão, o app pergunta como ficou a sua partitura. Se você responder Ruim, uma caixa deixa escrever o que deu errado; o texto só é enviado se você apertar Enviar comentário. Esse texto vai ao serviço de conversão com o dia (não a hora), o tipo de arquivo, o conversor usado e o idioma do app: nada de nome nem de endereço IP. O arquivo e a partitura só vão junto se você marcar a opção descrita abaixo. O texto fica guardado naquele servidor para melhorar a conversão, e os textos de cada mês são apagados 12 meses depois do fim desse mês. Não escreva nada que diga quem você é.',
        'Nesse mesmo quadro pode aparecer a opção “Enviar também o arquivo, para ajudar a melhorar”, que vem sempre desmarcada. Só se você a marcar e enviar, vão também o arquivo que você converteu (todas as páginas, se forem várias) e a partitura que saiu, para encontrarmos a causa do erro e melhorarmos a conversão. O nome do arquivo não vai. Das fotos e imagens, o app tira antes o local, a data e os outros dados que a câmera guarda nelas; um PDF ou um áudio em MP3, WAV ou FLAC vai como está, com o que estiver escrito dentro dele; de um áudio em M4A ou AAC vai só o som. Os arquivos ficam no mesmo servidor alugado da Hostinger que faz a conversão, só o responsável por este site pode abri-los, e eles não são usados para treinar nenhuma IA. Podem ser copiados para o computador dele para estudar o erro, e essa cópia segue o mesmo prazo. Não envie um arquivo que você não possa compartilhar.',
        'O arquivo e a partitura são apagados em até 90 dias; o texto, no prazo dele, dito acima. Para apagar tudo antes, escreva para o endereço de contato desta página com o código que o app mostra depois do envio. Sem o código não sabemos quais arquivos são os seus, porque não registramos quem os enviou. O servidor também faz cópias de segurança automáticas: depois que algo é apagado dele, no fim do prazo ou a seu pedido, essas cópias ainda podem guardá-lo por até três semanas.',
        'Se uma conversão não der partitura, ou se o app não puder aceitar o arquivo que você escolheu, a mensagem que diz o motivo tem um link, “Contar o que houve”. Nada é enviado se você não escrever ali e apertar Enviar comentário. Esse texto vai como o de cima e fica guardado pelo mesmo tempo, com uma coisa a mais: o motivo que o app mostrou, de uma lista fixa (como nenhuma música encontrada ou arquivo grande demais). Quando ver o arquivo pode mostrar a causa, a mesma opção, sempre desmarcada, deixa enviá-lo junto com o texto, com as mesmas regras e os mesmos 90 dias; não há partitura para ir com ele. Um arquivo que o app recusou pelo tipo ou pelo tamanho não é enviado.',
      ],
      host: 'Política de privacidade da Hostinger',
    },
    cloud: {
      heading: 'Google Drive e OneDrive',
      body: [
        'Isto é opcional: o app pode abrir e salvar partituras no seu próprio Google Drive ou OneDrive. Até você escolher um deles no app, nada é carregado dele e nada é enviado a ele.',
        'Você entra na conta na página do próprio Google ou da Microsoft, e nós nunca vemos a sua senha. No Google Drive, o app só pede permissão para os arquivos que ele cria e os que você escolher lá (drive.file). No OneDrive, só para a pasta dele, Melodraft, dentro de Aplicativos. Ele não vê os seus outros arquivos.',
        'O app lê o nome, a data e a versão dessas partituras, para mostrar a lista, e o arquivo que você abre, para mostrá-lo. Ele grava a partitura quando você clica em Salvar. O arquivo vai direto entre o seu navegador e a sua conta: não passa pelos nossos servidores, e nós não o vemos, não o guardamos e não o passamos a ninguém. Ele não é usado para anúncios nem para treinar IA.',
        'A permissão fica guardada só na aba do navegador em que você a deu, para recarregar a página não pedir de novo: por cerca de 1 hora no Google Drive e por até 24 horas no OneDrive. Ela some antes disso quando você fecha a aba ou desliga o serviço. Se o navegador reabrir uma aba fechada, a permissão pode voltar com ela até esse prazo acabar. O seu navegador guarda qual serviço você usa e, com as partituras recentes e as cópias automáticas, uma cópia da partitura e o identificador, o nome, a versão e a data dela lá. O Google Analytics não fica sabendo que você abriu ou salvou uma partitura em nenhum dos dois.',
        'Para parar, abra “Como funciona” na setinha ao lado de Salvar, no app, e desligue o serviço. Para tirar também a permissão, remova o Melodraft na página da sua conta, abaixo. As suas partituras continuam na sua conta.',
      ],
      limited: 'O uso que o Melodraft faz das informações recebidas das APIs do Google, e a transferência delas para qualquer outro app, seguem a Google API Services User Data Policy, inclusive os requisitos de Uso Limitado (Limited Use).',
      links: {
        googleAccount: 'Apps com acesso à sua Conta do Google',
        microsoftAccount: 'Apps com acesso à sua conta da Microsoft',
        google: 'Política de privacidade do Google',
        microsoft: 'Política de privacidade da Microsoft',
      },
    },
    support: {
      heading: 'Apoiar o Melodraft',
      body: [
        'Só em português do Brasil, a página inicial e o app deixam você apoiar o Melodraft com um Pix. O Pix acontece no seu banco: aqui há apenas um código pronto, para copiar ou ler com a câmera. Este site e o app não pedem nenhum dado para isso, não veem o pagamento e não sabem quem pagou.',
        'Como em todo Pix, o responsável por este site recebe o seu nome e o valor, e o que mais o banco mostrar no comprovante, como parte do seu CPF e a mensagem que você escrever. Nada disso passa por este site nem pelo app.',
        'Nos outros idiomas, a página inicial e o app deixam você apoiar o Melodraft pelo Ko-fi. Aqui há apenas um link, que abre o Ko-fi em outra aba: nada do Ko-fi é carregado neste site nem no app. O pagamento acontece no Ko-fi e na empresa que o processa, o PayPal ou o Stripe, cada um com a sua política de privacidade. Este site e o app não pedem nenhum dado para isso, não veem o pagamento e não sabem quem pagou.',
        'O responsável por este site recebe do Ko-fi o seu e-mail, o nome que você usa lá, o valor e a mensagem que você escrever; e do PayPal ou do Stripe, o que eles mostrarem de um pagamento, como o seu nome legal, o seu e-mail, o endereço do cartão e parte do número dele. O nome, e a mensagem se você não a marcar como privada, podem aparecer na página pública do Melodraft no Ko-fi. Nada disso passa por este site nem pelo app.',
      ],
      kofi: 'Política de privacidade do Ko-fi',
    },
    delivery: {
      heading: 'Como o site chega até você',
      body: [
        'A Cloudflare é a empresa que entrega este site, o app e o serviço de conversão dele. Para isso, e para protegê-los de ataques, ela recebe o que o navegador envia a qualquer site: o seu endereço IP, o endereço que você abre e dados sobre o navegador. Isso acontece em toda visita.',
        'As mensagens enviadas ao endereço de contato desta página também passam pela Cloudflare, que as encaminha para a caixa de e-mail do responsável por este site.',
      ],
      policy: 'Política de privacidade da Cloudflare',
    },
    rest: {
      heading: 'Nada mais',
      body: [
        'Não há cadastro, formulário nem publicidade neste site. As fontes e as imagens vêm do endereço do próprio site.',
        'O app trabalha com as suas partituras no seu próprio aparelho: elas abrem dele e são salvas de volta nele. Uma partitura só vai para o Google Drive ou o OneDrive se você a salvar lá. O app só envia um arquivo ao nosso serviço quando você converte um, e só nos manda o arquivo e a partitura para estudo se você escolher isso depois de responder Ruim, ou só o arquivo, ao contar de uma conversão que não deu partitura, como dito acima.',
        'A Vitrine, em vitrine.melodraft.com, onde músicos publicam o próprio perfil, é um serviço à parte. O site e o app só têm links para ela, e não enviam nada a ela. Na página inicial você pode escrever seu nome para ver como ficaria: ele não sai do seu navegador, e, se você apertar o botão, a Vitrine abre com ele já preenchido. Só é enviado se você publicar lá. Conta só existe lá, só para quem publica, e a página de privacidade dela diz o que fica guardado.',
      ],
    },
    policy: 'Ler a política de cookies',
    contact: {
      heading: 'Contato',
      body: 'Quem responde por este site, e para onde escrever com qualquer pergunta sobre privacidade aqui:',
    },
  },
  cookies: {
    title: 'Política de cookies do Melodraft',
    description: 'Cada cookie do site e do app do Melodraft: quem grava, para que serve e quanto dura. Como aceitar, recusar, mudar de ideia e apagar.',
    descriptionNone: 'O site do Melodraft não grava cookies. O que o app guarda no seu navegador, no seu próprio aparelho, e como apagar.',
    heading: 'Política de cookies',
    lead: {
      analytics: 'Um cookie guarda a sua resposta. Os dois do Google só vêm se você aceitar.',
      none: 'Este site não grava cookies.',
    },
    facts: {
      cookies: 'Cookies',
      none: 'Nenhum',
      ours: 'Nossos',
      oursValue: '1, a sua resposta',
      google: 'Do Google',
      googleValue: '2, se você aceitar',
      ads: 'De anúncios',
      updated: 'Atualizada',
    },
    choice: {
      heading: 'A sua escolha',
      body: [
        'Na primeira visita, um aviso pergunta. Antes da sua resposta, nem este site, nem o app, nem a Vitrine gravam cookies do Google Analytics ou carregam algo dele, em qualquer país. Aceitar e Recusar têm o mesmo tamanho, um clique cada, e tudo funciona igual nos dois casos.',
        'Você pode mudar de ideia quando quiser, aqui ou em “Configurar cookies”, no pé de toda página e do Início do app. Recusar depois de ter aceitado desliga o Google Analytics na hora e apaga os dois cookies dele.',
      ],
    },
    list: {
      heading: 'Os cookies',
      by: 'Quem grava',
      lasts: 'Duração',
      ours: 'Melodraft',
      google: 'Google Analytics',
      consent: {
        purpose: 'Guarda a sua resposta ao aviso, para não perguntar a cada visita. Diz só “granted” (aceitou) ou “denied” (recusou), sem nada que identifique você.',
        lasts: '1 ano desde a sua última visita',
      },
      ga: {
        purpose: 'Um número aleatório que distingue as visitas do mesmo navegador. Só se você aceitar.',
        lasts: '2 anos desde a sua última visita',
      },
      session: {
        purpose: 'Guarda o estado da visita, para contar juntas as páginas dela. Só se você aceitar.',
        lasts: '2 anos desde a sua última visita',
      },
      after: [
        'Os três valem para melodraft.com e os endereços abaixo dele; por isso, servem também ao app, em app.melodraft.com, e à Vitrine, em vitrine.melodraft.com: uma resposta só para os três. O app usa os mesmos três, com as mesmas regras, e com eles conta também quais funções são usadas, nunca o conteúdo das suas partituras. A Vitrine também usa os três; os outros cookies dela, para quem dá estrela, denuncia ou tem conta, estão na página de privacidade dela.',
        'O navegador pode encurtar esses prazos: o Chrome não guarda nenhum cookie por mais de 400 dias, e o Safari pode apagá-los depois de 7 dias de uso sem visita.',
      ],
      privacy: 'O que o Google Analytics registra',
    },
    stored: {
      heading: 'Guardado, mas não é cookie',
      body: 'Duas coisas podem ficar no armazenamento local do navegador: uma cópia da sua resposta e a língua que você escolher à mão. Ali, só o endereço deste site pode lê-las, e elas não são enviadas a lugar nenhum.',
      answer: {
        purpose: 'Uma cópia da sua resposta, usada se o cookie não existir. O nome vem de quando o Melodraft se chamava Notavia.',
        lasts: 'Até você ou o navegador apagar',
      },
      language: {
        purpose: 'A língua que você escolheu à mão, no menu ou no pé da página, para a página inicial abrir nela da próxima vez. Só existe se você escolher uma.',
        lasts: 'Até você ou o navegador apagar',
      },
    },
    none: {
      heading: 'Sem cookies',
      body: [
        'Este site não grava cookies e não carrega ferramentas de análise; não há nada para aceitar ou recusar. Ele usa o armazenamento local do navegador para uma coisa só: se você escolher a língua à mão, no menu ou no pé da página, ela fica guardada ali com o nome melodraft-language, para a página inicial abrir nela da próxima vez. Só o endereço deste site pode lê-la, ela não é enviada a lugar nenhum e fica até você ou o navegador apagar.',
      ],
      privacy: 'Ler a página de privacidade',
    },
    app: {
      heading: 'O que o app guarda',
      body: 'O app abre em app.melodraft.com. Se você aceitar, ele usa o Google Analytics para contar as visitas e quais funções são usadas (uma partitura nova, o formato de uma partitura aberta ou exportada, o Tocar, um plugin, a página de apoio, o código Pix copiado, o link do Ko-fi aberto, a Vitrine aberta, a conversão de um arquivo, como ela terminou e o Boa ou Ruim dado a ela); se recusar, o Google Analytics não é carregado. Nos dois casos, nada das suas partituras é enviado ao Google Analytics. Se você escolher o Google Drive ou o OneDrive, o app carrega o que esse serviço precisa, e as partituras que você salvar lá vão direto para a sua conta; as janelas de entrada deles podem usar cookies próprios. A conversão de arquivos (Convert file) envia o arquivo que você escolhe e o número do dia descrito abaixo ao serviço de conversão do Melodraft, que apaga o arquivo depois de convertido. Se você responder Ruim ao resultado, ou quiser contar por que nenhum saiu, o app também pode enviar o comentário que você escrever e, só se você escolher, o arquivo e a partitura, se houver: a página de privacidade diz mais. Para funcionar, o app guarda estas coisas no seu navegador, no seu aparelho, e, fora esse número e o que você salva no Google Drive ou no OneDrive, não envia nenhuma delas a lugar nenhum:',
      items: [
        'As últimas 10 partituras que você abriu ou salvou, e as que trouxe do endereço antigo do app: uma cópia de cada arquivo e uma imagem pequena da primeira página.',
        'Uma cópia da partitura com alterações não salvas, a cada 5 minutos, a menos que você mude isso nas Preferências. Ela some quando você salva ou fecha a partitura.',
        'Para uma partitura do Google Drive ou do OneDrive, junto com essas cópias: em qual dos dois ela está, e o identificador, o nome, a versão e a data dela lá, para Salvar gravar no mesmo arquivo.',
        'Qual dos dois serviços você usa (leve.cloud), até você desligar. A sua senha nunca fica guardada.',
        'A permissão para usar esse serviço, só na aba em que você a deu e enviada só a ele: até você fechar a aba ou desligar o serviço, e por no máximo cerca de 1 hora no Google Drive ou 24 horas no OneDrive. Na mesma aba, qual partitura de lá estava aberta, para abri-la de novo quando você recarrega a página.',
        'As suas preferências, atalhos, paletas e áreas de trabalho.',
        'Os plugins que você instala e o acesso que você dá a arquivos e pastas do computador.',
        'Os sons, para não baixar de novo.',
        'No Chrome e no Edge do computador, o conversor de fotos e PDF, se ele foi baixado para converter um ali, para não baixar de novo.',
        'Um número sorteado, trocado a cada dia, criado quando você converte um arquivo. Ele vai com o arquivo ao serviço de conversão, só para limitar quantas conversões cada aparelho faz por dia.',
        'Que você fechou a faixa de apoio ao Melodraft, para ela não voltar, e o dia em que respondeu “Agora não” ao mesmo pedido depois de uma conversão, para ele não aparecer por 90 dias.',
        'O dia em que o convite para a Vitrine apareceu depois de uma exportação, para ele não voltar por 90 dias.',
      ],
      after: 'Tudo fica até você ou o navegador apagar: o Safari pode limpar depois de 7 dias de uso sem visita. Guarde as partituras importantes como arquivos no aparelho. “Limpar arquivos recentes”, no menu Arquivo do app, apaga as partituras recentes. A próxima seção diz como apagar tudo.',
    },
    remove: {
      heading: 'Como apagar tudo',
      how: 'Todo navegador mostra o que cada site guarda e permite apagar. Procure melodraft.com:',
      routes: [
        'Chrome no computador: digite chrome://settings/content/all na barra de endereço.',
        'Safari no iPhone: Ajustes › Apps › Safari › Avançado › Dados do Site.',
        'Firefox no computador: digite about:preferences#privacy na barra de endereço e procure a parte dos cookies.',
        'Outros navegadores: as configurações de privacidade.',
      ],
      again: 'Depois de você apagar os dados de melodraft.com, o aviso pergunta de novo na próxima visita.',
      app: 'Cuidado: alguns navegadores mostram o site e o app juntos, em melodraft.com. Apagar os dados do app apaga também as partituras recentes e as cópias que ele guarda. Antes, salve as suas partituras como arquivos no aparelho.',
    },
    rights: {
      heading: 'Os seus direitos',
      body: [
        'O Google Analytics só funciona neste site e no app com o seu consentimento. Você pode retirá-lo quando quiser, com a mesma facilidade com que o deu. Isso não apaga o que já foi contado. O Google Analytics apaga sozinho os dados ligados ao cookie, no máximo 15 meses depois da sua última visita, e fica só com os totais.',
        'Leis como a LGPD, no Brasil, e o GDPR, na União Europeia, permitem que você pergunte quais dados existem sobre você e peça a correção ou a exclusão deles. Este site não sabe quem você é: para achar as suas visitas no Google Analytics, precisamos do número do seu cookie _ga; inclua-o na mensagem. Você também pode reclamar à autoridade de proteção de dados do seu país (no Brasil, a ANPD).',
      ],
    },
    contact: 'Quem responde por este site, e para onde escrever sobre cookies ou sobre os seus dados:',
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
    body: 'Se você aceitar, o Google Analytics grava cookies para contar as visitas a este site, ao app e à Vitrine, as páginas lidas, os cliques que abrem o app ou a Vitrine e as funções usadas no app. Se recusar, o Google Analytics não é carregado.',
    accept: 'Aceitar',
    decline: 'Recusar',
    settings: 'Configurar cookies',
    status: 'Neste navegador, você:',
    granted: 'aceitou',
    denied: 'recusou',
    none: 'ainda não escolheu',
    change: 'Mudar a sua escolha',
  },
  footer: {
    follow: 'Siga o Melodraft',
    free: 'O Melodraft é grátis e de código aberto. Não há cadastro nem plano pago.',
    origin:
      'O Melodraft é feito do código-fonte do MuseScore Studio 4.7.6, que é licenciado sob a GPL-3.0. O Melodraft também é licenciado sob a GPL-3.0.',
    affiliation: 'O Melodraft é um projeto independente, não afiliado nem endossado pela Muse Group.',
    trademark: 'MuseScore é uma marca da MuseScore Limited, citada aqui só para dizer de onde o Melodraft vem.',
    source: 'Código-fonte completo',
    license: 'GNU General Public License v3.0 (em inglês)',
  },
} satisfies Dict;
