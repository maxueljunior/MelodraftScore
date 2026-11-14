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
    description: 'Ce que le site de Notavia enregistre sur vous : rien, sauf si vous acceptez les cookies de Google Analytics. Comment changer votre choix.',
    heading: 'Confidentialité',
    lead: {
      analytics: 'Aucune mesure d’audience sans votre accord.',
      none: 'Ni cookies, ni mesure d’audience.',
    },
    facts: {
      cookies: 'Cookies',
      cookiesAnalytics: 'Si vous acceptez',
      cookiesNone: 'Aucun',
      analytics: 'Audience',
      analyticsValue: 'Sur accord',
      analyticsNone: 'Aucune',
      signUp: 'Inscription',
      signUpValue: 'Aucune',
      ads: 'Publicité',
      adsValue: 'Aucune',
    },
    choice: {
      heading: 'Votre choix',
      body: [
        'Lors de votre première visite, un bandeau demande si Google Analytics peut déposer des cookies. Accepter et Refuser ont la même taille, et rien n’est chargé depuis Google avant votre réponse, dans aucun pays.',
        'Votre réponse est gardée dans le stockage local du navigateur, pas dans un cookie, et n’est envoyée nulle part. Changez-la ici ou avec « Gérer les cookies », au pied de chaque page. Refuser après avoir accepté supprime les cookies de Google Analytics de ce site.',
      ],
      status: 'Dans ce navigateur, vous avez :',
      granted: 'accepté',
      denied: 'refusé',
      none: 'pas encore choisi',
      change: 'Changer votre choix',
    },
    analytics: {
      heading: 'Si vous acceptez',
      body: [
        'Ce site charge Google Analytics 4, un service de Google. Il enregistre les pages que vous ouvrez ici et quand, le site qui vous a amené, votre langue, le type d’appareil et de navigateur, et une localisation approximative (pays et ville) que Google déduit de votre adresse IP. Google Analytics n’enregistre ni ne conserve les adresses IP.',
        'La publicité est désactivée : les Google signals et la personnalisation des annonces sont coupés, et aucun consentement publicitaire n’est donné. Les chiffres montrent seulement combien de personnes viennent et quelles pages elles lisent.',
      ],
      cookies: 'Les cookies qu’il dépose sur ce site :',
      gaCookie: 'Distingue les visites d’un même navigateur. Expire au bout de 2 ans.',
      sessionCookie: 'Garde l’état de la visite. Expire au bout de 2 ans.',
      google: 'Comment Google utilise les informations des sites qui utilisent ses services',
    },
    declined: {
      heading: 'Si vous refusez',
      body: [
        'Rien n’est chargé depuis Google et aucun cookie n’est déposé. Le site fonctionne de la même façon.',
      ],
    },
    none: {
      heading: 'Aucun cookie',
      body: [
        'Ce site ne dépose aucun cookie et ne charge aucun outil de mesure d’audience.',
      ],
    },
    rest: {
      heading: 'Rien d’autre',
      body: [
        'Il n’y a ni inscription, ni formulaire, ni publicité sur ce site. Les polices et les images viennent du site lui-même, pas d’une autre entreprise.',
        'Cette page concerne ce site. L’application qu’il ouvre travaille avec vos partitions sur votre propre ordinateur : elles s’ouvrent depuis lui et y sont enregistrées.',
      ],
    },
  },
  consent: {
    label: 'Cookies',
    heading: 'On compte cette visite ?',
    body: 'Si vous acceptez, Google Analytics dépose des cookies pour compter les visites et les pages lues. Si vous refusez, rien n’est chargé depuis Google.',
    accept: 'Accepter',
    decline: 'Refuser',
    more: 'Confidentialité',
    settings: 'Gérer les cookies',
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
