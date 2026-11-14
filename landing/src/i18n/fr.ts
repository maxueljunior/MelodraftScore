import en, { type Dict } from './en';

// Provisional copy (task L3). Translation reviewed in L8.
export default {
  langName: 'Français',
  // Keys added in L5 fall back to English until L8 translates them.
  nav: {
    ...en.nav,
    label: 'Principale',
    home: 'Accueil',
    openSource: 'Open source',
    privacy: 'Confidentialité',
    languages: 'Langue',
  },
  cta: {
    ...en.cta,
    open: 'Ouvrir Notavia',
    note: 'Gratuit · sans inscription',
  },
  home: {
    ...en.home,
    title: 'Notavia : l’éditeur de partitions dans votre navigateur, gratuit',
    description:
      'Écrivez et modifiez des partitions dans le navigateur avec l’éditeur de partitions de bureau. Gratuit et open source, sans inscription, sans rien installer.',
    heading: 'L’éditeur de partitions de bureau, dans votre navigateur.',
    lead: 'Gratuit, sans inscription, sans rien installer.',
  },
  openSource: {
    title: 'Open source et licence | Notavia',
    description:
      'Notavia est gratuit et open source sous GPL-3.0, construit à partir du code de MuseScore Studio 4.7.6. Où obtenir le code source complet.',
    heading: 'Open source et licence',
    body: [
      'Notavia est gratuit et open source. Il n’y a ni inscription ni offre payante.',
      'Le code source complet (le code, le correctif, les sources de Qt et THIRD-PARTY-NOTICES.txt) se trouve sur la page du code source de l’application.',
    ],
  },
  privacy: {
    title: 'Confidentialité | Notavia',
    description: 'Comment le site de Notavia traite votre vie privée.',
    heading: 'Confidentialité',
    body: ['Ce site ne dépose aucun cookie et ne charge aucun outil de mesure d’audience.'],
  },
  footer: {
    origin:
      'Notavia est construit à partir du code source de MuseScore Studio 4.7.6, distribué sous licence GPL-3.0. Notavia est lui aussi sous licence GPL-3.0.',
    affiliation: 'Notavia est un projet indépendant, ni affilié à Muse Group ni approuvé par Muse Group.',
    source: 'Code source complet',
    license: 'GNU General Public License v3.0 (en anglais)',
  },
} satisfies Dict;
