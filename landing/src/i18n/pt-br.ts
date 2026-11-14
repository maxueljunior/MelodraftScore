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
    body: [
      'O Notavia é grátis e de código aberto. Não há cadastro nem plano pago.',
      'O código-fonte completo (o código, o patch, as fontes do Qt e o THIRD-PARTY-NOTICES.txt) está na página de código-fonte do app.',
    ],
  },
  privacy: {
    title: 'Privacidade | Notavia',
    description: 'Como o site do Notavia trata a sua privacidade.',
    heading: 'Privacidade',
    body: ['Este site não grava cookies e não carrega ferramentas de análise.'],
  },
  footer: {
    origin:
      'O Notavia é feito do código-fonte do MuseScore Studio 4.7.6, que é licenciado sob a GPL-3.0. O Notavia também é licenciado sob a GPL-3.0.',
    affiliation: 'O Notavia é um projeto independente, não afiliado nem endossado pela Muse Group.',
    source: 'Código-fonte completo',
    license: 'GNU General Public License v3.0 (em inglês)',
  },
} satisfies Dict;
