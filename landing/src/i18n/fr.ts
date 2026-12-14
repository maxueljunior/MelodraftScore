import type { Dict } from './en';

// Every key translated (task L8): no fallback to English, so `astro check` fails if one is missing.
// French puts a no-break space ( ) before : ; ? ! and », and after « (task L36: on every
// page, not only the home one), so the mark never starts a line.
export default {
  langName: 'Français',
  langShort: 'Français',
  nav: {
    label: 'Principale',
    home: 'Accueil',
    whatItDoes: 'Ce qu’il fait',
    openSource: 'Open source',
    privacy: 'Confidentialité',
    languages: 'Langue',
    skip: 'Aller à « Ce qu’il fait »',
    menu: 'Menu',
  },
  cta: {
    open: 'Ouvrir Notavia',
    note: 'Gratuit · sans inscription',
    stickerVerb: 'Ouvrir',
    stickerName: 'Notavia',
    stickerNote: 'gratuit · sans inscription',
  },
  home: {
    title: 'Notavia : éditeur de partitions dans le navigateur, gratuit',
    description:
      'Écrivez et modifiez des partitions dans le navigateur avec l’éditeur de partitions de bureau. Gratuit et open source, sans inscription, sans rien installer.',
    heading: 'L’éditeur de partitions de bureau, dans un onglet du navigateur.',
    lead: 'Gratuit, sans inscription, sans rien installer.',
    edition: 'Édition gratuite',
    origin:
      'Construit à partir du code source de MuseScore Studio 4.7.6, sous GPL-3.0. Un projet indépendant, ni affilié à Muse Group ni approuvé par Muse Group.',
    compat: {
      yes: 'Tourne sur ordinateur et tablette.',
      no: 'Téléphones : pas encore.',
      note: 'Rien à installer. La première visite télécharge environ 22 Mo, les sons environ 51 Mo de plus à la première lecture. Ensuite, tout s’ouvre depuis le cache.',
    },
    pull: 'Sortir l’application de la pochette',
    catalog: {
      number: 'Réf. catalogue',
      edition: 'Édition',
      editionValue: 'Gratuite',
      signUp: 'Inscription',
      signUpValue: 'Aucune',
      license: 'Licence',
    },
    recordAlt:
      'Notavia dans un onglet du navigateur avec l’« Ode à la joie » ouverte : les menus, la barre de saisie des notes, les palettes et la partition gravée, avec la première note sélectionnée.',
    videoLabel: 'Notavia joue l’« Ode à la joie » : le curseur de lecture parcourt les cinq premières mesures.',
    ogImageAlt:
      'La pochette de Notavia : la pochette bleu cobalt d’un disque avec le nom et une partition, la vraie application qui en sort, et une pastille orange Ouvrir Notavia.',
    play: 'Lire l’extrait',
    pause: 'Mettre l’extrait en pause',
    soundOn: 'Activer le son',
    soundOff: 'Couper le son',
    sides: {
      heading: 'Ce qu’il fait',
      intro: 'Le même programme que l’application de bureau : les mêmes menus, la même gravure, les mêmes fichiers.',
      a: {
        side: 'Face A',
        title: 'Écrire',
        tracks: [
          {
            title: 'La saisie des notes, en entier',
            detail: 'Notes, n-olets, nuances et articulations, au clavier, depuis les palettes ou le panneau Propriétés.',
          },
          {
            title: 'Des mots sur la musique',
            detail: 'Paroles, symboles d’accords et textes, et changements d’armure, de mesure et de tempo au milieu de la partition.',
          },
          {
            title: 'Nouvelle partition, vierge ou d’après un modèle',
            detail: 'L’assistant Nouvelle partition, avec les 41 modèles de l’application de bureau, dans les mêmes huit catégories.',
          },
          {
            title: 'Les parties',
            detail: 'Créez les parties, modifiez chacune d’elles et gardez-les toutes dans le même fichier.',
          },
          {
            title: 'Tous les panneaux',
            detail: 'Palettes, Propriétés, Chronologie, Clavier de piano, Navigateur, Historique, Filtre de sélection, Palette principale et espaces de travail.',
          },
          {
            title: 'Un clavier MIDI',
            detail: 'Entrez les notes depuis un clavier branché sur l’ordinateur. Sauf dans Safari, qui ne donne pas le MIDI aux pages.',
          },
          {
            title: 'Un doigt, ou un stylet',
            detail: 'Sur tablette : une interface plus grande, une barre tactile pour la saisie des notes, un appui long pour le menu du clic droit, et un stylet qui fonctionne comme la souris.',
          },
        ],
      },
      b: {
        side: 'Face B',
        title: 'Écouter et partager',
        tracks: [
          {
            title: 'La lecture',
            detail: 'Depuis le début, une note ou une sélection, avec boucle, métronome, décompte, la table de mixage et la vitesse de lecture.',
          },
          {
            title: 'Vos propres SoundFonts',
            detail: 'Ajoutez des fichiers .sf2 et .sf3. Ils restent dans votre navigateur pour la prochaine visite.',
          },
          {
            title: 'Vos fichiers, sur votre ordinateur',
            detail: 'Ouvre ce qu’ouvre l’application de bureau, à commencer par .mscz et MusicXML, et enregistre sur votre ordinateur.',
          },
          {
            title: 'Exporter',
            detail: 'PDF, PNG, SVG, MIDI, MusicXML, MEI, MNX, braille et LRC.',
          },
          {
            title: 'Audio et vidéo',
            detail: 'MP3, WAV, OGG, FLAC et AAC, et une vidéo MP4 de la partition pendant qu’elle joue.',
          },
          {
            title: 'Imprimer',
            detail: 'Par la boîte d’impression du navigateur, avec les mêmes pages que l’application de bureau.',
          },
          {
            title: 'Enregistrement automatique',
            detail: 'Si l’onglet se ferme avant que vous n’ayez enregistré, la visite suivante vous rend votre partition.',
          },
          {
            title: 'Soixante et onze langues',
            detail: 'L’interface existe dans toutes les langues de l’application de bureau.',
          },
        ],
      },
    },
    workshop: 'À l’atelier : un moteur maison, plus rapide. Travail en cours.',
    obi: ['NTV 4.7.6', 'Gratuit', 'Sans inscription', 'Rien à installer', 'Ordinateur et tablette', 'GPL-3.0'],
    faq: {
      side: 'Face C',
      title: 'Questions',
      items: [
        {
          q: 'Qu’est-ce que Notavia ?',
          a: 'Notavia est un éditeur de partitions gratuit qui tourne dans un onglet du navigateur. C’est le programme de bureau, construit à partir du code source de MuseScore Studio 4.7.6 : les mêmes menus, la même gravure, les mêmes fichiers.',
        },
        {
          q: 'Notavia est-il gratuit ?',
          a: 'Oui. Notavia est gratuit et open source, sous la GPL-3.0. Pas d’inscription, pas de compte, pas d’offre payante.',
        },
        {
          q: 'Faut-il installer quelque chose ?',
          a: 'Non. Notavia s’ouvre dans le navigateur. La première visite télécharge environ 22 Mo, les sons environ 51 Mo de plus à la première lecture. Ensuite, tout s’ouvre depuis le cache du navigateur.',
        },
        {
          q: 'Est-ce que ça marche sur Chromebook, sur tablette ou sur téléphone ?',
          a: 'Sur ordinateur, Chromebook compris, et sur tablette, avec une interface plus grande, une barre tactile pour la saisie des notes et un stylet qui fait office de souris. Sur téléphone, pas encore.',
        },
        {
          q: 'Est-ce qu’il ouvre les fichiers MuseScore ?',
          a: 'Oui. Notavia ouvre ce qu’ouvre le programme de bureau, à commencer par .mscz et MusicXML, et enregistre sur votre ordinateur.',
        },
        {
          q: 'Vers quels formats puis-je exporter ?',
          a: 'PDF, PNG, SVG, MIDI, MusicXML, MEI, MNX, Braille et LRC ; l’audio en MP3, WAV, OGG, FLAC et AAC ; et une vidéo MP4 de la partition pendant la lecture.',
        },
        {
          q: 'Où sont enregistrées mes partitions ?',
          a: 'Sur votre propre ordinateur : les partitions s’ouvrent depuis lui et s’y enregistrent. Si l’onglet se ferme avant l’enregistrement, la visite suivante vous propose de la récupérer.',
        },
        {
          q: 'Qu’est-ce qui manque dans la version navigateur ?',
          a: 'Les modules complémentaires et les services en ligne autour du programme : Muse Sounds et Muse Sampler, les plugins VST, Muse Hub, et les comptes MuseScore.com et Audio.com.',
        },
        {
          q: 'Notavia, c’est MuseScore ?',
          a: 'Non. Notavia est un projet indépendant construit à partir du code source de MuseScore Studio 4.7.6, distribué sous la GPL-3.0. Il n’est ni affilié à Muse Group ni approuvé par elle.',
        },
      ],
    },
    notes: {
      heading: 'Le texte au dos',
      body: [
        'Certains ordinateurs ne laissent rien installer : celui de l’école, celui du bureau, un Chromebook, une tablette. Notavia est fait pour eux. C’est l’éditeur de partitions de bureau, le programme entier, qui tourne dans un onglet du navigateur.',
        'Ce n’est pas une imitation. Notavia est construit à partir du code source de MuseScore Studio 4.7.6, distribué sous licence GPL-3.0, et Notavia est lui aussi sous licence GPL-3.0. Le code source complet (le code, le patch, les sources de Qt et THIRD-PARTY-NOTICES.txt) se trouve sur la page du code source de l’application.',
        'C’est gratuit et open source. Il n’y a ni inscription ni offre payante. Vos partitions s’ouvrent depuis votre ordinateur et s’y enregistrent.',
        'Notavia est un projet indépendant, ni affilié à Muse Group ni approuvé par Muse Group.',
      ],
      absent: 'Les modules complémentaires et les services en ligne autour du programme restent hors du navigateur : Muse Sounds et Muse Sampler, les plugins VST, Muse Hub, et les comptes MuseScore.com et Audio.com.',
      source: 'Obtenir le code source complet',
      more: 'Open source et licence',
      trademark: 'MuseScore est une marque de MuseScore Limited. Le nom n’apparaît ici que pour dire d’où vient Notavia.',
    },
    close: {
      heading: 'Rien à installer. Rien à payer.',
    },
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
      body: ['Notavia ne coûte rien. Il n’y a ni inscription, ni compte, ni offre payante : vous ouvrez l’application et vous commencez à écrire.'],
    },
    origin: {
      heading: 'D’où il vient',
      body: [
        'Notavia est construit à partir du code source de MuseScore Studio 4.7.6, un logiciel de notation musicale libre et open source, distribué sous licence GPL-3.0. Les modifications de ce projet font tourner ce programme dans un onglet du navigateur, avec WebAssembly.',
        'Notavia est lui aussi sous licence GPL-3.0. Vous pouvez l’utiliser, l’étudier, le partager et le modifier selon les termes de cette licence. Il est fourni sans garantie.',
      ],
      absent: 'Les modules complémentaires et les services en ligne autour de ce programme restent hors du navigateur : Muse Sounds et Muse Sampler, les plugins VST, Muse Hub, et les comptes MuseScore.com et Audio.com.',
    },
    source: {
      heading: 'Le code source complet',
      intro: 'Tout ce qu’il faut pour compiler le programme qu’exécute l’application se trouve sur la page du code source de l’application elle-même, servie par le même serveur :',
      items: [
        'le code de MuseScore Studio 4.7.6 avec les modifications de ce projet déjà appliquées, et les scripts de compilation ;',
        'le correctif, avec seulement les modifications de ce projet ;',
        'les sources de Qt, le framework avec lequel le programme est construit ;',
        'THIRD-PARTY-NOTICES.txt : chaque bibliothèque, police et son du programme, avec sa licence.',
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
    description: 'Ce que le site de Notavia enregistre sur vous : rien, sauf si vous acceptez les cookies de Google Analytics. Comment changer votre choix.',
    descriptionNone: 'Le site de Notavia ne dépose aucun cookie et ne charge aucun outil de mesure d’audience. Ni inscription, ni formulaire, ni publicité.',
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
        'Votre réponse est gardée dans le stockage local du navigateur, pas dans un cookie, et n’est envoyée nulle part. Changez-la ici ou avec « Gérer les cookies », au pied de chaque page. Refuser après avoir accepté supprime les cookies de Google Analytics de ce site.',
      ],
      status: 'Dans ce navigateur, vous avez :',
      granted: 'accepté',
      denied: 'refusé',
      none: 'pas encore choisi',
      change: 'Changer votre choix',
    },
    analytics: {
      heading: 'Si vous acceptez',
      body: [
        'Ce site charge Google Analytics 4, un service de Google. Il enregistre les pages que vous ouvrez ici et quand, le site qui vous a amené, votre langue, le type d’appareil et de navigateur, et une localisation approximative (pays et ville) que Google déduit de votre adresse IP. Google Analytics n’enregistre ni ne conserve les adresses IP.',
        'La publicité est désactivée : les Google signals et la personnalisation des annonces sont coupés, et aucun consentement publicitaire n’est donné. Les chiffres montrent seulement combien de personnes viennent et quelles pages elles lisent.',
      ],
      cookies: 'Les cookies qu’il dépose sur ce site :',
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
        'Cette page concerne ce site. L’application qu’il ouvre travaille avec vos partitions sur votre propre ordinateur : elles s’ouvrent depuis lui et y sont enregistrées.',
      ],
    },
    contact: {
      heading: 'Contact',
      body: 'Qui est responsable de ce site, et où écrire pour toute question sur la confidentialité ici :',
    },
  },
  notFound: {
    title: 'Page introuvable | Notavia',
    description: 'Il n’y a pas de page à cette adresse sur le site de Notavia. Revenez à l’accueil ou ouvrez l’application.',
    heading: 'Pas sur ce disque',
    lead: 'Il n’y a pas de page à cette adresse. Elle a peut-être changé de place, ou une lettre est fausse.',
    facts: {
      track: 'Plage',
      onRecord: 'Sur ce disque',
      onRecordValue: 'Non',
    },
    ways: {
      heading: 'Où aller',
      home: 'Revenir à l’accueil',
      homeDetail: 'Ce qu’est Notavia et ce qu’il fait.',
      appDetail: 'L’éditeur de partitions lui-même, gratuit et sans inscription.',
    },
  },
  consent: {
    label: 'Cookies',
    heading: 'On compte cette visite ?',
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
