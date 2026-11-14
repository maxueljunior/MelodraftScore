import en, { type Dict } from './en';

// Provisional copy (task L3). Translation reviewed in L8.
export default {
  langName: 'Português (Brasil)',
  // Keys added in L5 fall back to English until L8 translates them.
  nav: {
    ...en.nav,
    label: 'Principal',
    home: 'Início',
    openSource: 'Código aberto',
    privacy: 'Privacidade',
    languages: 'Idioma',
  },
  cta: {
    ...en.cta,
    open: 'Abrir o Notavia',
    note: 'Grátis · sem cadastro',
  },
  home: {
    ...en.home,
    title: 'Notavia: o editor de partituras no navegador, grátis',
    description:
      'Escreva e edite partituras no navegador com o editor de partituras de computador. Grátis e de código aberto, sem cadastro e sem instalar nada.',
    heading: 'O editor de partituras de computador, no navegador.',
    lead: 'Grátis, sem cadastro e sem instalar nada.',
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
    description: 'Como o site do Notavia trata a sua privacidade.',
    heading: 'Privacidade',
    body: ['Este site não grava cookies e não carrega ferramentas de análise.'],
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
