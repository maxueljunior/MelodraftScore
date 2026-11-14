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
    lead: 'Notavia est gratuit et open source. Il n’y a ni inscription ni offre payante.',
    facts: {
      price: 'Prix',
      priceValue: 'Gratuit',
      signUp: 'Inscription',
      signUpValue: 'Aucune',
      license: 'Licence',
      builtFrom: 'Construit à partir de',
    },
    free: {
      heading: 'Gratuit',
      body: ['Notavia ne coûte rien. Il n’y a ni inscription, ni compte, ni offre payante : vous ouvrez l’application et vous commencez à écrire.'],
    },
    origin: {
      heading: 'D’où il vient',
      body: [
        'Notavia est construit à partir du code source de MuseScore Studio 4.7.6, un logiciel de notation musicale libre et open source, distribué sous licence GPL-3.0. Les modifications de ce projet font tourner ce programme dans un onglet du navigateur, avec WebAssembly.',
        'Notavia est lui aussi sous licence GPL-3.0. Vous pouvez l’utiliser, l’étudier, le partager et le modifier selon les termes de cette licence. Il est fourni sans garantie.',
      ],
    },
    source: {
      heading: 'Le code source complet',
      intro: 'Tout ce qu’il faut pour compiler le programme qu’exécute l’application se trouve sur la page du code source de l’application elle-même, servie par le même serveur :',
      items: [
        'le code de MuseScore Studio 4.7.6 avec les modifications de ce projet déjà appliquées, et les scripts de compilation ;',
        'le correctif, avec seulement les modifications de ce projet ;',
        'les sources de Qt, le framework avec lequel le programme est construit ;',
        'THIRD-PARTY-NOTICES.txt : chaque bibliothèque, police et son du programme, avec sa licence.',
      ],
      link: 'Obtenir le code source complet',
    },
    independent: {
      heading: 'Indépendant',
      body: ['Notavia est un projet indépendant, ni affilié à Muse Group ni approuvé par Muse Group.'],
    },
    names: {
      heading: 'Noms',
      body: [
        'Notavia est le nom de ce projet. MuseScore est une marque de MuseScore Limited. Ici, le nom n’apparaît que dans le texte, pour dire d’où vient Notavia, et aucun logo de MuseScore n’est utilisé.',
      ],
    },
    license: 'Lire la GNU General Public License v3.0 (en anglais)',
  },
  privacy: {
    title: 'Confidentialité | Notavia',
    description: 'Comment le site de Notavia traite votre vie privée.',
    heading: 'Confidentialité',
    body: ['Ce site ne dépose aucun cookie et ne charge aucun outil de mesure d’audience.'],
  },
  footer: {
    free: 'Notavia est gratuit et open source. Il n’y a ni inscription ni offre payante.',
    origin:
      'Notavia est construit à partir du code source de MuseScore Studio 4.7.6, distribué sous licence GPL-3.0. Notavia est lui aussi sous licence GPL-3.0.',
    affiliation: 'Notavia est un projet indépendant, ni affilié à Muse Group ni approuvé par Muse Group.',
    trademark: 'MuseScore est une marque de MuseScore Limited, citée ici uniquement pour dire d’où vient Notavia.',
    source: 'Code source complet',
    license: 'GNU General Public License v3.0 (en anglais)',
  },
} satisfies Dict;
