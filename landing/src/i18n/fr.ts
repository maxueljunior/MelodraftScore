import type { Dict } from './en';
import { CATALOG_NUMBER } from '../version.ts';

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
    supporters: 'Qui l’utilise',
    openSource: 'Open source',
    privacy: 'Confidentialité',
    cookies: 'Politique de cookies',
    languages: 'Langue',
    skip: 'Aller à « Ce qu’il fait »',
    menu: 'Menu',
  },
  cta: {
    open: 'Ouvrir Melodraft',
    note: 'Gratuit · sans inscription',
    stickerVerb: 'Ouvrir',
    stickerName: 'Melodraft',
    stickerNote: 'gratuit · sans inscription',
  },
  home: {
    title: 'Melodraft : éditeur de partitions gratuit, conversion par IA',
    description:
      'Écrivez et modifiez des partitions dans le navigateur, et changez une photo, un PDF ou un audio en partition par l’IA. Sur ordinateur, tablette ou téléphone. Gratuit.',
    heading: 'Un éditeur de partitions complet, dans un onglet du navigateur.',
    lead: 'Gratuit, sans inscription, sans rien installer.',
    edition: 'Édition gratuite',
    origin:
      'Construit à partir du code source de MuseScore Studio 4.7.6, sous GPL-3.0. Un projet indépendant, ni affilié à Muse Group ni approuvé par Muse Group.',
    compat: {
      yes: 'Sur ordinateur, tablette et mobile.',
      phone: 'Mobile : testé sur un iPhone.',
      note: 'Rien à installer. La première visite télécharge environ 5 Mo, les sons environ 11 Mo de plus à la première lecture. Ensuite, tout s’ouvre depuis le cache.',
      /** On the first screen, under the notice: a link to the Convert file insert (task L65). */
      convert: 'Photo, PDF ou audio en partition, par l’IA',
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
      'Melodraft avec l’« Ode à la joie » ouverte dans trois fenêtres, de la taille d’un ordinateur, d’une tablette et d’un téléphone : la même partition dans les trois, entourée sur celle de l’ordinateur des menus, de la barre des notes et des palettes.',
    videoLabel:
      'Melodraft joue l’« Ode à la joie » dans des fenêtres de la taille d’un ordinateur, d’une tablette et d’un téléphone : dans les trois, le curseur de lecture parcourt ensemble les quatre premières mesures.',
    ogImageAlt:
      'La pochette de Melodraft : la pochette bleu cobalt d’un disque avec le nom et une partition, la vraie application qui en sort, et une pastille orange Ouvrir Melodraft. Photo, PDF ou audio en partition, par l’IA.',
    play: 'Lire l’extrait',
    pause: 'Mettre l’extrait en pause',
    soundOn: 'Activer le son',
    soundOff: 'Couper le son',
    // Who uses Melodraft and approves of it (src/supporters.ts has the names and the links): that, and only what each one
    // says of themselves.
    supporters: {
      heading: 'Utilisé et approuvé par',
      website: 'Site web',
      people: {
        alvaro: {
          role: 'Violoniste et professeur de violon.',
          approves: 'Il utilise et recommande Melodraft.',
          body: [
            'Álvaro est diplômé en musique, avec une spécialisation en enseignement supérieur. Il est membre de l’Orquestra Joseense et l’un des fondateurs du Centro Musical Ysaÿe®.',
            'À la tête du projet La Folia, il œuvre à l’éducation musicale avec des cours en ligne, des contenus pédagogiques et des outils numériques pour l’étude de la musique. Son travail réunit plus de 90 000 abonnés sur les réseaux sociaux.',
          ],
          logoAlt: 'Logo de La Folia : une lettre L dorée et ornée, avec un carnet et une plume, sur fond noir, dans un anneau doré.',
        },
      },
    },
    // The way to the Vitrine (docs/VITRINE.md): the wall where one sees oneself, after "Used and approved by", and the
    // invitation at the end of the guides. The button and the kinds of people are the Vitrine's own words (vitrine/src/i18n).
    vitrine: {
      heading: 'Montrez-vous dans la Vitrine',
      lead: 'Une page à vous, avec une photo, vos contacts et ce que vous jouez, pour que les élèves et les groupes vous trouvent.',
      label: 'Voyez le résultat : écrivez votre nom',
      name: 'Votre nom',
      placeholder: 'Votre nom ou celui du groupe',
      kind: 'Ce que vous êtes',
      small: 'Gratuit. Seuls ceux qui publient créent un compte : l’éditeur reste sans inscription.',
      teach: {
        heading: 'Vous donnez des cours ?',
        lead: 'Faites-vous trouver par ceux qui cherchent des cours dans votre ville ou en ligne. Gratuit, dans la Vitrine de Melodraft.',
      },
    },
    // Convert file (task L63): the insert between “Used and approved by” and the obi. Only what the app does today,
    // checked against leve/src/convertTexts.ts and the band on the app’s Home (leve/src/i18n.ts, cvb…); the small print
    // agrees with privacy.convert. The picture is a drawing made from the app’s own engraving, and says so.
    convert: {
      spine: 'Convertir un fichier',
      formats: 'Photo · PDF · Audio',
      heading: 'Photo, PDF ou audio en partition, par l’IA.',
      /** The words of the heading printed in cobalt, as they stand in it. */
      ai: 'par l’IA.',
      lead: 'L’IA lit la page ou écoute l’enregistrement, écrit les notes et ouvre la partition, prête à modifier, écouter et exporter. Elle se trompe sur certaines notes : relisez la partition.',
      sourcesLabel: 'Ce qui entre',
      beta: 'Bêta',
      // D1 to D5, in this order: a photo, a PDF, a piano recording, another instrument or a voice, a tab's sound.
      sources: [
        {
          title: 'Une photo d’une partition imprimée',
          detail: 'Prise avec le téléphone\u00a0: une image de la page.',
          tag: 'Photo',
          caption: 'À gauche, une page imprimée telle qu’une photo de téléphone la montre\u00a0; à droite, les mêmes mesures en partition dans Melodraft.',
        },
        {
          title: 'Un PDF',
          detail: 'Téléchargé ou scanné.',
          tag: 'PDF',
          caption: 'À gauche, la page d’un PDF scanné\u00a0; à droite, les mêmes mesures en partition dans Melodraft.',
        },
        {
          title: 'Un enregistrement de piano',
          detail: 'Le plus précis\u00a0: il en sort une partition de piano.',
          tag: 'Piano',
          caption: 'À gauche, le son d’un piano\u00a0; à droite, une partition de piano, telle que Melodraft l’écrit.',
        },
        {
          title: 'Un autre instrument, ou une voix',
          detail: 'Une portée pour chaque instrument entendu\u00a0: un bon brouillon à relire.',
          tag: 'Audio',
          caption: 'À gauche, le son d’un violon\u00a0; à droite, une portée, comme Melodraft en écrit une par instrument.',
        },
        {
          title: 'Le son d’un autre onglet',
          detail: 'Enregistrez ce qui joue dans un onglet\u00a0: seulement dans Chrome et Edge, sur un ordinateur.',
          tag: 'Onglet',
          caption: 'À gauche, le son d’un onglet en cours de lecture\u00a0; à droite, la partition, telle que Melodraft l’écrit.',
        },
      ],
      captionLead: 'Faites glisser la ligne.',
      drawing: 'Un dessin, fait avec la gravure de l’application elle-même.',
      drag: 'Glisser',
      slider: 'La ligne entre ce qui entre et la partition',
      value: '{in} {a}\u00a0%, partition {b}\u00a0%',
      score: 'Partition',
      youtube: {
        heading: 'À partir d’une vidéo YouTube\u00a0? Il n’y a pas de lien à coller.',
        steps: ['Choisissez un fichier audio ou vidéo que vous avez déjà.', 'Ou enregistrez le son de l’onglet de la vidéo, dans Chrome ou Edge, sur un ordinateur.'],
      },
      fine: 'La photo, le PDF et l’audio partent au service de conversion de Melodraft et n’entraînent aucune IA. Ils sont effacés une fois convertis, sauf si vous choisissez de nous en envoyer un pour nous aider à progresser. Dans Chrome et Edge, sur un ordinateur, une photo ou un PDF peut être converti dans le navigateur même.',
      privacy: 'Ce qui est envoyé, et pour combien de temps',
      // The stamp's three lines: it opens the app's Home, where the Convert file band is (DESIGN.md, the One Sticker Rule).
      stamp: { verb: 'Convertir', name: 'un fichier', note: 'gratuit · sans compte' },
    },
    sides: {
      heading: 'Ce qu’il fait',
      intro: 'La gravure, les menus et les raccourcis du programme de bureau, dans une interface dessinée pour l’ordinateur, la tablette et le téléphone.',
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
            detail: 'Sur tablette ou téléphone : des boutons plus grands, des touches tactiles pour écrire les notes, un appui long pour le menu du clic droit, et un stylet qui fonctionne comme la souris.',
          },
          {
            title: 'Les plugins',
            detail: 'Les sept fournis avec l’application de bureau, et ceux que vous installez vous-même.',
          },
        ],
      },
      b: {
        side: 'Face B',
        title: 'Écouter et partager',
        tracks: [
          {
            title: 'La lecture',
            detail: 'Depuis le début, une note ou une sélection, avec boucle, métronome, décompte et la vitesse de lecture.',
          },
          {
            title: 'La table de mixage',
            detail: 'Volume, panoramique, muet et solo pour chaque instrument, sa sonorité, la réverbération et les indicateurs de niveau.',
          },
          {
            title: 'Vos fichiers restent à vous',
            detail: 'Ouvre ce qu’ouvre l’application de bureau, à commencer par .mscz et MusicXML, et enregistre sur votre appareil ou, si vous voulez, dans votre propre Google Drive ou OneDrive. Ouvrir et enregistrer ne nous envoie rien.',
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
            detail: 'Toutes les cinq minutes, une copie reste dans votre navigateur. Si l’onglet se ferme avant que vous n’ayez enregistré, la visite suivante vous la rend.',
          },
          {
            title: 'Sept langues',
            detail: 'L’interface existe en anglais, portugais, espagnol, français, allemand, japonais et chinois.',
          },
        ],
      },
    },
    obi: [CATALOG_NUMBER, 'Gratuit', 'Sans inscription', 'Rien à installer', 'Ordinateur, tablette et téléphone', 'GPL-3.0'],
    faq: {
      side: 'Face C',
      title: 'Questions',
      items: [
        {
          q: 'Qu’est-ce que Melodraft ?',
          a: 'Melodraft est un éditeur de partitions gratuit qui tourne dans un onglet du navigateur, sur ordinateur, tablette ou téléphone. Il est construit à partir du code source de MuseScore Studio 4.7.6 : la même gravure, les mêmes fichiers, les mêmes menus et raccourcis, dans une interface qui lui est propre.',
        },
        {
          q: 'Melodraft est-il gratuit ?',
          a: 'Oui. Melodraft est gratuit et open source, sous la GPL-3.0. Pas d’inscription, pas de compte, pas d’offre payante. Seuls ceux qui publient un profil dans la Vitrine, sa page pour les musiciens, y créent un compte.',
        },
        {
          q: 'Faut-il installer quelque chose ?',
          a: 'Non. Melodraft s’ouvre dans le navigateur. La première visite télécharge environ 5 Mo, les sons environ 11 Mo de plus à la première lecture. Ensuite, tout s’ouvre depuis le cache du navigateur.',
        },
        {
          q: 'Est-ce que ça marche sur Chromebook, sur tablette ou sur téléphone ?',
          a: 'Oui. Sur ordinateur, sur tablette et sur téléphone, avec des boutons plus grands, des touches tactiles pour écrire les notes et un stylet qui fait office de souris. Il tourne dans Chrome, le navigateur du Chromebook, mais n’a pas encore été testé sur un Chromebook. Le téléphone sur lequel il a été testé est un iPhone.',
        },
        {
          q: 'Est-ce qu’il ouvre les fichiers MuseScore ?',
          a: 'Oui. Melodraft ouvre ce qu’ouvre le programme de bureau, à commencer par .mscz et MusicXML, et enregistre sur votre appareil.',
        },
        {
          q: 'Peut-il changer une photo, un PDF ou un audio en partition ?',
          a: 'Oui, avec l’IA. Melodraft a un convertisseur de partitions par IA, gratuit : dans l’application, Fichier › Convert file lit la photo d’une partition imprimée ou un PDF, ou écoute un enregistrement, et ouvre dans un nouvel onglet une partition que vous pouvez modifier. Pour l’audio, le piano est le plus précis ; les autres instruments et les voix donnent un brouillon. L’IA se trompe sur certaines notes : relisez la partition avant de vous en servir. Le nombre de conversions par jour est limité.',
        },
        {
          q: 'Où Melodraft utilise-t-il l’IA ?',
          a: 'Seulement pour convertir des fichiers. Là, des modèles d’IA lisent la photo ou le PDF, ou écoutent l’audio, et écrivent les notes qui s’y trouvent : ils ne composent pas. L’édition, la gravure et la lecture n’utilisent pas d’IA. Les fichiers que vous convertissez ne servent à entraîner aucune IA. Ils sont ensuite effacés, sauf si vous choisissez de nous en envoyer un pour nous aider à progresser.',
        },
        {
          q: 'Vers quels formats puis-je exporter ?',
          a: 'PDF, PNG, SVG, MIDI, MusicXML, MEI, MNX, Braille et LRC ; l’audio en MP3, WAV, OGG, FLAC et AAC ; et une vidéo MP4 de la partition pendant la lecture.',
        },
        {
          q: 'Où sont enregistrées mes partitions ?',
          a: 'Sur votre propre appareil ou, si vous voulez, dans votre propre Google Drive ou OneDrive. Dans les deux cas, ouvrir et enregistrer ne nous envoie rien. Si l’onglet se ferme avant l’enregistrement, la visite suivante vous propose la dernière copie, gardée dans le navigateur toutes les cinq minutes.',
        },
        {
          q: 'Puis-je ouvrir mes partitions sur un autre ordinateur ?',
          a: 'Oui. Enregistrez la partition dans votre Google Drive ou OneDrive, avec la flèche à côté d’Enregistrer, et ouvrez-la sur l’autre ordinateur depuis l’onglet de ce nom, dans l’accueil. Ce n’est pas une synchronisation : une modification y est enregistrée quand vous cliquez sur Enregistrer.',
        },
        {
          q: 'Qu’est-ce qui manque dans la version navigateur ?',
          a: 'Muse Sounds et Muse Sampler, les plugins VST, Muse Hub, vos propres SoundFonts, et les comptes MuseScore.com et Audio.com, avec l’enregistrement et la publication en ligne.',
        },
        {
          q: 'Melodraft, c’est MuseScore ?',
          a: 'Non. Melodraft est un projet indépendant construit à partir du code source de MuseScore Studio 4.7.6, distribué sous la GPL-3.0. Il n’est ni affilié à Muse Group ni approuvé par elle.',
        },
      ],
    },
    notes: {
      heading: 'Le texte au dos',
      body: [
        'Certains ordinateurs ne laissent rien installer : celui de l’école, celui du bureau, un Chromebook, une tablette. Melodraft est fait pour eux. C’est un éditeur de partitions complet qui tourne dans un onglet du navigateur, et qui vous suit sur le téléphone.',
        'Ce n’est pas une imitation. Melodraft est construit à partir du code source de MuseScore Studio 4.7.6, distribué sous licence GPL-3.0, et Melodraft est lui aussi sous licence GPL-3.0. La notation et le son viennent des moteurs mêmes de ce programme ; l’interface qui les entoure est celle de Melodraft. Le code source complet se trouve dans le dépôt du projet sur GitHub.',
        'C’est gratuit et open source. Il n’y a ni inscription ni offre payante. Vos partitions s’ouvrent depuis votre appareil et s’y enregistrent, ou dans votre propre Google Drive ou OneDrive.',
        'Melodraft est un projet indépendant, ni affilié à Muse Group ni approuvé par Muse Group.',
      ],
      absent: 'Ce qui reste hors du navigateur : Muse Sounds et Muse Sampler, les plugins VST, Muse Hub, vos propres SoundFonts, et les comptes MuseScore.com et Audio.com, avec l’enregistrement et la publication en ligne.',
      source: 'Obtenir le code source complet',
      more: 'Open source et licence',
      trademark: 'MuseScore est une marque de MuseScore Limited. Le nom n’apparaît ici que pour dire d’où vient Melodraft.',
    },
    close: {
      heading: 'Rien à installer. Rien à payer.',
    },
  },
  openSource: {
    title: 'Open source et licence | Melodraft',
    description:
      'Melodraft est gratuit et open source sous GPL-3.0, construit à partir du code de MuseScore Studio 4.7.6. Où obtenir le code source complet.',
    heading: 'Open source et licence',
    lead: 'Melodraft est gratuit et open source. Il n’y a ni inscription ni offre payante.',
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
      body: ['Melodraft ne coûte rien. Il n’y a ni inscription, ni compte, ni offre payante : vous ouvrez l’application et vous commencez à écrire.'],
    },
    origin: {
      heading: 'D’où il vient',
      body: [
        'Melodraft est construit à partir du code source de MuseScore Studio 4.7.6, un logiciel de notation musicale libre et open source, distribué sous licence GPL-3.0. Les moteurs de notation et de son de ce programme tournent dans un onglet du navigateur, avec WebAssembly, au sein d’une interface faite par ce projet.',
        'Melodraft est lui aussi sous licence GPL-3.0. Vous pouvez l’utiliser, l’étudier, le partager et le modifier selon les termes de cette licence. Il est fourni sans garantie.',
      ],
      absent: 'Ce qui reste hors du navigateur : Muse Sounds et Muse Sampler, les plugins VST, Muse Hub, vos propres SoundFonts, et les comptes MuseScore.com et Audio.com, avec l’enregistrement et la publication en ligne.',
    },
    source: {
      heading: 'Le code source complet',
      body: 'Le code source complet de Melodraft, sous GPL-3.0, se trouve dans le dépôt du projet sur GitHub.',
      link: 'Obtenir le code source complet',
    },
    independent: {
      heading: 'Indépendant',
      body: ['Melodraft est un projet indépendant, ni affilié à Muse Group ni approuvé par Muse Group.'],
    },
    names: {
      heading: 'Noms',
      body: [
        'Melodraft est le nom de ce projet. MuseScore est une marque de MuseScore Limited. Ici, le nom n’apparaît que dans le texte, pour dire d’où vient Melodraft, et aucun logo de MuseScore n’est utilisé.',
      ],
    },
    license: 'Lire la GNU General Public License v3.0 (en anglais)',
  },
  // The guide pages (task L41), written for what people search for in this language. Only the facts of en.ts.
  guides: {
    heading: '45 tours',
    intro: 'Une question par page.',
    plates: {
      scan: {
        label: 'Une photo d’une page et la partition qui en est tirée, mesure par mesure',
        photo: 'Photo',
        score: 'Partition',
        again: 'Relire la page',
        previous: 'Mesure précédente',
        next: 'Mesure suivante',
        bar: 'Mesure {n} sur {total}',
        captionLead: 'Choisissez une mesure, sur la photo ou dans la partition.',
        caption:
          'Elle s’allume sur les deux, comme dans l’application. La photo de la page imprimée est simulée ; la partition est ce que le convertisseur a écrit à partir de cette même image, sans correction.',
      },
      audio: {
        label: 'Un enregistrement de piano et la partition qui en est tirée',
        play: 'Écouter',
        pause: 'Pause',
        position: 'Position dans l’enregistrement',
        clock: '{now} sur {total}',
        captionLead: 'Appuyez sur « Écouter » : chaque note s’écrit quand elle sonne.',
        caption:
          'L’enregistrement est un menuet de Petzold, joué par le piano de l’application ; la partition est ce que le convertisseur a écrit à partir de ce même fichier, sans correction.',
      },
      online: {
        label: 'Une portée et un piano pour essayer',
        hear: 'Écouter',
        stop: 'Arrêter',
        again: 'Recommencer',
        keys: 'Touches du piano',
        written: '{note} : note {n} sur {total}',
        names: ['Do', 'Ré', 'Mi', 'Fa', 'Sol', 'La', 'Si'],
        captionLead: 'Appuyez sur les touches et écrivez.',
        caption:
          'Après la première, les lettres A à G de votre clavier marchent aussi. Les notes pâles sont l’« Ode à la joie » : suivez-les ou écrivez votre musique. L’éditeur complet est à un clic.',
      },
    },
    pages: {
      scan: {
        title: 'PDF ou photo en partition modifiable, gratuit | Melodraft',
        description:
          'Convertissez un PDF ou une photo de partition imprimée en partition à modifier, écouter et exporter en MusicXML, par l’IA, dans le navigateur. Gratuit.',
        heading: 'Du PDF ou de la photo à la partition',
        lead: 'L’IA lit la page imprimée et écrit les notes, prêtes à relire, écouter et modifier.',
        link: 'Convertir un PDF ou une photo en partition',
        facts: [
          { term: 'Accepte', value: 'PDF, JPG, PNG' },
          { term: 'Donne', value: 'Partition modifiable' },
          { term: 'Prix', value: 'Gratuit' },
          { term: 'Inscription', value: 'Aucune' },
        ],
        figure: {
          alt: 'Melodraft après la conversion d’une photo de « Für Elise » : la partition au centre, la photo à côté, dans le panneau de l’original, et la même mesure marquée sur les deux.',
          caption: 'Dans l’application : la partition, l’original à côté et une mesure marquée sur les deux.',
        },
        entries: [
          {
            heading: 'Comment convertir',
            steps: [
              'Ouvrez Melodraft et appuyez sur « Convertir un fichier ».',
              'Appuyez sur « Sélectionner » et choisissez un PDF, ou jusqu’à 10 photos des pages. Sur un téléphone, « Prendre une photo » ouvre l’appareil photo.',
              'Appuyez sur « Convertir ». La partition s’ouvre dans un nouvel onglet, avec l’original à côté.',
            ],
          },
          {
            heading: 'Comparez avec la page',
            body: [
              'L’IA se trompe sur certaines notes. Sélectionnez une mesure dans la partition ou sur l’original : elle est marquée sur les deux, et l’erreur se trouve vite. Corrigez-la sur place, puis lancez la lecture pour écouter.',
            ],
          },
          {
            heading: 'Ce qu’elle lit',
            body: [
              'Les partitions imprimées : les notes et les silences, les clés, l’armure, le chiffrage de mesure, le titre et le tempo imprimé. Elle lit aussi les paroles et place chaque syllabe sous sa note. Alphabet latin seulement, et quelques syllabes peuvent être à corriger.',
              'Pour une bonne photo, cadrez la page entière, bien d’en haut, avec un bon éclairage. La photo d’un écran donne un moins bon résultat que celle d’une feuille.',
            ],
          },
          {
            heading: 'Où va votre fichier',
            body: [
              'Au service de conversion de Melodraft, qui l’efface une fois converti, sauf si vous choisissez de nous l’envoyer pour nous aider à progresser. Il n’entraîne aucune IA. Dans Chrome et Edge, sur un ordinateur, une photo ou un PDF peut être converti dans le navigateur même.',
              'Il n’y a ni compte ni rien à payer, seulement une limite de conversions par jour.',
            ],
          },
        ],
        question: {
          q: 'Comment convertir un PDF en MusicXML ?',
          a: 'Convertissez le PDF, relisez la partition, appuyez sur « Exporter » et choisissez MusicXML. Dans la même fenêtre, elle sort aussi en MIDI, en MP3 ou en PDF propre.',
        },
      },
      audio: {
        title: 'Convertir un audio en partition, gratuit, par IA | Melodraft',
        description:
          'Transformez un enregistrement de piano, de voix ou d’autres instruments en partition modifiable, par l’IA, dans le navigateur. MP3, WAV, FLAC ou M4A. Gratuit.',
        heading: 'De l’audio à la partition',
        lead: 'L’IA écoute l’enregistrement et écrit les notes : un premier jet à corriger, écouter et imprimer.',
        link: 'Convertir un audio en partition',
        facts: [
          { term: 'Accepte', value: 'MP3, WAV, FLAC, M4A, AAC et vidéo' },
          { term: 'Durée', value: 'Jusqu’à 10 min' },
          { term: 'Prix', value: 'Gratuit' },
          { term: 'Inscription', value: 'Aucune' },
        ],
        figure: {
          alt: 'La fenêtre de Melodraft qui convertit un audio en partition : le fichier choisi et, à la question de ce qu’on y entend, trois réponses : piano, voix et d’autres instruments.',
          caption: 'Dans l’application : le fichier, et ce qu’on y entend.',
        },
        entries: [
          {
            heading: 'Comment convertir',
            steps: [
              'Ouvrez Melodraft et appuyez sur « Convertir un fichier ».',
              'Appuyez sur « Sélectionner » et choisissez un fichier MP3, WAV, FLAC, M4A (celui du Dictaphone de l’iPhone) ou AAC, ou une vidéo MP4, MOV, M4V ou WEBM, de 10 minutes au plus.',
              'Dites ce qu’on y entend, « Piano », « Voix » ou « D’autres instruments », puis appuyez sur « Convertir ». La partition s’ouvre dans un nouvel onglet.',
            ],
          },
          {
            heading: 'Ce qui sort le mieux',
            body: [
              'Le piano est le plus précis, et donne une partition de piano. La voix, c’est une personne qui chante seule, sans accompagnement.',
              'Les autres instruments ont chacun leur portée : des cordes, des vents, un chœur ou un groupe. Moins il y en a, meilleur est le résultat.',
            ],
          },
          {
            heading: 'Un premier jet à relire',
            body: [
              'La conversion d’audio est en bêta, et l’IA se trompe sur certaines notes et certains rythmes. La partition s’ouvre dans un éditeur complet : écoutez-la, comparez-la à l’enregistrement et corrigez ce qu’il faut.',
              'Quand elle est juste, imprimez-la ou exportez-la en PDF, MusicXML ou MIDI.',
            ],
          },
          {
            heading: 'Où va votre fichier',
            body: [
              'Au service de conversion de Melodraft, qui l’efface une fois converti, sauf si vous choisissez de nous l’envoyer pour nous aider à progresser. Il n’entraîne aucune IA. D’une vidéo, seul le son est envoyé : l’image reste sur votre appareil.',
              'Il n’y a ni compte ni rien à payer, seulement une limite de conversions par jour.',
            ],
          },
        ],
        question: {
          q: 'Peut-on tirer une partition d’une vidéo YouTube ?',
          a: 'Il n’y a pas de lien à coller. Choisissez un fichier audio ou vidéo que vous avez déjà ou, dans Chrome ou Edge sur un ordinateur, utilisez « Enregistrer un onglet » pour enregistrer le son de l’onglet où la vidéo est lue.',
        },
      },
      online: {
        title: 'Écrire une partition en ligne, gratuitement | Melodraft',
        description:
          'Écrivez vos partitions en ligne dans un éditeur complet : notes, paroles, accords, parties et lecture, dans le navigateur. Gratuit, sans rien installer.',
        heading: 'Écrivez vos partitions en ligne',
        lead: 'Essayez ici même. Ouvrez ensuite l’éditeur complet : gratuit et sans compte.',
        link: 'Écrire une partition en ligne',
        facts: [
          { term: 'Fonctionne', value: 'Dans le navigateur' },
          { term: 'Enregistre', value: '.mscz' },
          { term: 'Prix', value: 'Gratuit' },
          { term: 'Inscription', value: 'Aucune' },
        ],
        figure: {
          alt: 'Melodraft avec les premières notes de l’« Ode à la joie » dans une nouvelle partition : la barre des durées, les palettes et la portée avec le curseur de saisie.',
          caption: 'Les mêmes premières notes, dans l’application.',
        },
        entries: [
          {
            heading: 'Votre première partition',
            steps: [
              'Ouvrez Melodraft et appuyez sur « Nouvelle partition ». Choisissez un modèle ou vos instruments.',
              'Appuyez sur N, choisissez une durée et tapez les notes, de A (la) à G (sol). Sur un téléphone ou une tablette, touchez les lettres.',
              'Lancez la lecture pour écouter.',
            ],
          },
          {
            heading: 'Un éditeur complet',
            body: [
              'N-olets, nuances, paroles, symboles d’accords, tablature et parties, avec lecture et table de mixage. Melodraft est construit à partir du code source de MuseScore Studio 4.7.6, avec les mêmes menus et raccourcis.',
            ],
          },
          {
            heading: 'Votre musique reste à vous',
            body: [
              'Ce que vous écrivez reste sur votre appareil, ou dans votre propre Google Drive ou OneDrive si vous l’y enregistrez : ce n’est pas envoyé chez nous. Enregistrez en .mscz, imprimez, ou exportez en PDF, MusicXML, MIDI ou MP3.',
            ],
          },
          {
            heading: 'Sur tous les écrans',
            body: [
              'C’est le même éditeur sur ordinateur, tablette et téléphone. La première visite télécharge environ 5 Mo, les sons environ 11 Mo de plus à la première lecture.',
            ],
          },
        ],
        question: {
          q: 'Y a-t-il une limite de partitions ?',
          a: 'Non. Les partitions sont vos fichiers, sur votre appareil ou dans votre Google Drive ou OneDrive : écrivez-en autant que vous voulez. Melodraft est gratuit et open source, et il n’y a pas de compte à créer.',
        },
      },
      mscz: {
        title: 'Ouvrir un fichier .mscz dans le navigateur | Melodraft',
        description:
          'Ouvrez une partition .mscz en ligne, sur ordinateur, tablette ou téléphone. Lisez-la, écoutez-la, modifiez-la et enregistrez-la. Gratuit, sans inscription.',
        heading: 'Ouvrir un fichier .mscz dans le navigateur',
        lead: 'Lisez la partition, écoutez-la, modifiez-la et enregistrez-la de nouveau, sans rien installer.',
        link: 'Ouvrir un fichier .mscz',
        facts: [
          { term: 'Ouvre', value: '.mscz' },
          { term: 'Enregistre', value: '.mscz' },
          { term: 'Prix', value: 'Gratuit' },
          { term: 'Inscription', value: 'Aucune' },
        ],
        figure: {
          alt: 'Melodraft avec le fichier ode-to-joy.mscz ouvert, en lecture : la partition gravée, le curseur de lecture à la fin de la première mesure et les palettes à côté.',
          caption: 'Un fichier .mscz ouvert dans Melodraft, en lecture.',
        },
        entries: [
          {
            heading: 'Comment l’ouvrir',
            steps: [
              'Ouvrez Melodraft. Il démarre sur vos partitions.',
              'Cliquez sur « Ouvrir un autre fichier… » et choisissez le fichier .mscz. Sur ordinateur, vous pouvez aussi le déposer sur la page.',
              'La partition s’affiche en pages, comme imprimée. Lancez la lecture pour l’écouter, ou commencez à la modifier.',
            ],
          },
          {
            heading: 'Les mêmes pages',
            body: [
              'Un fichier .mscz est une partition enregistrée par MuseScore Studio. Melodraft est construit à partir du code source de MuseScore Studio 4.7.6 : c’est donc le moteur même de ce programme qui lit le fichier et met les pages en forme.',
              'Les fichiers enregistrés par des versions plus anciennes s’ouvrent aussi.',
            ],
          },
          {
            heading: 'L’enregistrer de nouveau',
            body: [
              'Enregistrer écrit un fichier .mscz sur votre appareil. Dans Chrome et Edge, sur ordinateur, vous choisissez où ; dans les autres navigateurs, il va dans vos téléchargements. Enregistré ainsi, rien n’est envoyé.',
              'Vous pouvez aussi exporter la partition en PDF, MusicXML, MIDI ou audio.',
            ],
          },
          {
            heading: 'L’enregistrer dans Google Drive ou OneDrive',
            steps: [
              'Cliquez sur la flèche à côté d’Enregistrer et choisissez Google Drive ou OneDrive.',
              'Connectez-vous sur la page qui s’ouvre et autorisez Melodraft. La partition va dans un dossier appelé Melodraft, dans votre propre compte.',
              'Ensuite, Enregistrer écrit dans le même fichier. Sur un autre appareil, ouvrez-la depuis l’onglet Google Drive ou OneDrive de l’accueil.',
            ],
          },
        ],
        question: {
          q: 'Faut-il installer un logiciel pour ouvrir un fichier .mscz ?',
          a: 'Non. Melodraft ouvre le fichier à lui seul, dans le navigateur. Il n’a ni Muse Sounds ni plugins VST : une partition qui les utilise joue donc avec les sons de Melodraft.',
        },
      },
      chromebook: {
        title: 'Éditeur de partitions pour Chromebook, gratuit | Melodraft',
        description:
          'Un éditeur de partitions en ligne et complet pour Chromebook, dans un onglet du navigateur. Écrivez, écoutez, imprimez, exportez. Gratuit, sans rien installer.',
        heading: 'Un éditeur de partitions pour votre Chromebook',
        lead: 'Il s’ouvre dans un onglet du navigateur : rien à installer, aucun compte à créer.',
        link: 'Écrire des partitions sur Chromebook',
        facts: [
          { term: 'Fonctionne', value: 'Dans le navigateur' },
          { term: 'Première visite', value: 'Environ 5 Mo' },
          { term: 'Prix', value: 'Gratuit' },
          { term: 'Inscription', value: 'Aucune' },
        ],
        figure: {
          alt: 'La fenêtre de nouvelle partition de Melodraft, sur les modèles : huit catégories, de la générale à l’orchestrale, et un aperçu de la page.',
          caption: 'Une nouvelle partition, d’après l’un des 41 modèles.',
        },
        entries: [
          {
            heading: 'Rien à installer',
            body: [
              'Un Chromebook de l’école ou du bureau peut vous empêcher d’ajouter des logiciels. Melodraft est une page web : ouvrez-la et commencez à écrire.',
              'La première visite télécharge environ 5 Mo, les sons environ 11 Mo de plus à la première lecture. Ensuite, tout s’ouvre depuis le cache du navigateur. Il faut tout de même une connexion pour l’ouvrir.',
            ],
          },
          {
            heading: 'Un éditeur de partitions complet',
            body: [
              'Notes, n-olets, nuances, paroles, symboles d’accords et parties, avec lecture et table de mixage. Les menus et les raccourcis sont ceux de MuseScore Studio 4.7.6, le programme de bureau dont le code source a servi à construire Melodraft.',
            ],
          },
          {
            heading: 'Rendre le devoir',
            body: [
              'Enregistrez la partition sur le Chromebook ou dans votre Google Drive, imprimez-la ou exportez-la en PDF, MusicXML, MIDI ou MP3. Elle ne nous est pas envoyée. Avec un compte Google de l’école, l’école doit parfois autoriser Google Drive d’abord.',
            ],
          },
        ],
        question: {
          q: 'Est-ce que ça marche sur un Chromebook géré par l’école ?',
          a: 'Cela devrait, si l’école laisse le navigateur ouvrir la page : il n’y a ni extension ni logiciel à ajouter. Melodraft a été vérifié dans Chrome sur un ordinateur, pas encore sur un Chromebook.',
        },
      },
      tablet: {
        title: 'Éditeur de partitions pour iPad et tablette | Melodraft',
        description:
          'Écrivez des partitions sur iPad ou sur une autre tablette, au doigt ou au stylet. Un éditeur de partitions complet dans le navigateur. Gratuit, sans rien installer.',
        heading: 'Un éditeur de partitions pour iPad et tablette',
        lead: 'Écrivez au doigt ou au stylet, dans le navigateur.',
        link: 'Écrire des partitions sur iPad ou tablette',
        facts: [
          { term: 'On écrit', value: 'Au doigt ou au stylet' },
          { term: 'Fonctionne', value: 'Dans le navigateur' },
          { term: 'Prix', value: 'Gratuit' },
          { term: 'Inscription', value: 'Aucune' },
        ],
        figure: {
          alt: 'Melodraft à la taille d’un iPad à l’horizontale, pendant la saisie des notes : sous la barre d’outils, une rangée de grandes touches avec les notes de do à si, un silence et des flèches, et la partition en dessous.',
          caption: 'La saisie des notes à la taille d’un iPad, avec les touches tactiles.',
        },
        entries: [
          {
            heading: 'Des touches pour vos doigts',
            body: [
              'Choisissez une durée, puis touchez la lettre de la note, ou la portée à l’endroit voulu. Les flèches montent et descendent la note, et il y a des touches pour les silences et pour effacer.',
              'Sur un écran tactile, les boutons sont plus grands, un appui long ouvre le menu du clic droit, et le stylet fonctionne comme la souris.',
            ],
          },
          {
            heading: 'Vos fichiers restent chez vous',
            body: [
              'Ouvrez un fichier .mscz ou MusicXML depuis la tablette, ou depuis votre Google Drive ou OneDrive, et enregistrez-le quand vous avez fini. Dans Safari, les fichiers enregistrés sur la tablette vont dans vos téléchargements. Vos partitions ne nous sont pas envoyées.',
            ],
          },
          {
            heading: 'À savoir avant de commencer',
            body: [
              'Safari ne donne pas le MIDI aux pages web : un clavier MIDI n’y fonctionne donc pas.',
              'L’appareil sur lequel Melodraft a été testé est un iPhone, dans Safari. Les écrans de tablette ont été vérifiés à la taille d’un iPad dans le navigateur d’un ordinateur, pas encore sur un iPad.',
            ],
          },
        ],
        question: {
          q: 'Y a-t-il une application à télécharger sur l’App Store ?',
          a: 'Non. Melodraft tourne dans le navigateur : il n’y a donc rien à télécharger dans une boutique. Ouvrez la page et commencez à écrire.',
        },
      },
      export: {
        title: 'Exporter une partition en PDF, MIDI ou MP3 | Melodraft',
        description:
          'Convertissez une partition .mscz ou MusicXML en PDF, MIDI, MP3, WAV et d’autres formats, dans votre navigateur. Rien n’est envoyé. Gratuit, sans inscription.',
        heading: 'Exporter une partition en PDF, MIDI ou MP3',
        // A word joiner after the hyphen: the line never breaks "sortez- / la".
        lead: 'Ouvrez la partition dans un onglet du navigateur et sortez-⁠la dans le format qu’il vous faut.',
        link: 'Exporter en PDF, MIDI ou MP3',
        facts: [
          { term: 'Pages', value: 'PDF, PNG, SVG' },
          { term: 'Son', value: 'MP3, WAV, MIDI' },
          { term: 'Prix', value: 'Gratuit' },
          { term: 'Inscription', value: 'Aucune' },
        ],
        figure: {
          alt: 'La fenêtre d’exportation de Melodraft par-dessus une partition : les parties à exporter à gauche et, à droite, le format, PDF, avec ses réglages.',
          caption: 'La fenêtre d’exportation : quelles parties, quel format.',
        },
        entries: [
          {
            heading: 'Comment exporter',
            steps: [
              'Ouvrez Melodraft, puis votre partition : .mscz, MusicXML, MIDI et d’autres.',
              'Cliquez sur « Exporter » et choisissez le format et les parties.',
              'Cliquez sur « Exporter… » dans la fenêtre. Le fichier est enregistré sur votre appareil.',
            ],
          },
          {
            heading: 'Le PDF, pour le papier',
            body: [
              'Exportez la partition entière, chaque partie dans son propre fichier, ou toutes les parties dans un seul. PNG et SVG donnent chaque page sous forme d’image.',
              'Pour imprimer tout de suite, utilisez Imprimer : la boîte d’impression du navigateur s’ouvre.',
            ],
          },
          {
            heading: 'MIDI et MusicXML, pour d’autres logiciels',
            body: [
              'Le MIDI emporte les notes vers un séquenceur. Le MusicXML emporte la partition vers un autre logiciel de notation. MEI, MNX, braille et LRC sont là aussi.',
            ],
          },
          {
            heading: 'Audio et vidéo',
            body: [
              'MP3, WAV, OGG, FLAC et AAC, avec les sons que vous entendez dans l’application, et une vidéo MP4 de la partition pendant qu’elle joue. Faire la vidéo prend plusieurs fois la durée de la musique.',
            ],
          },
        ],
        question: {
          // The same for "est- / elle".
          q: 'Ma partition est-⁠elle envoyée pour être convertie ?',
          a: 'Non. Le fichier est créé dans votre navigateur, sur votre propre appareil, et rien n’est envoyé.',
        },
      },
      musicxml: {
        title: 'Convertir MusicXML en partition modifiable | Melodraft',
        description:
          'Ouvrez un fichier MusicXML (.musicxml, .xml ou .mxl) dans le navigateur et obtenez une partition à écouter, modifier et imprimer. Gratuit, sans inscription.',
        heading: 'Convertir MusicXML en partition modifiable',
        lead: 'Ouvrez le fichier dans un onglet du navigateur : il devient des pages de musique, prêtes à jouer et à modifier.',
        link: 'Convertir MusicXML en partition',
        facts: [
          { term: 'Ouvre', value: '.musicxml, .xml, .mxl' },
          { term: 'Enregistre', value: '.mscz' },
          { term: 'Prix', value: 'Gratuit' },
          { term: 'Inscription', value: 'Aucune' },
        ],
        figure: {
          alt: 'Melodraft avec le fichier ode-to-joy.musicxml ouvert : une mesure de la partition est sélectionnée, et le panneau des propriétés, à côté, montre ce qu’on peut changer.',
          caption: 'Un fichier MusicXML ouvert dans Melodraft, avec une mesure sélectionnée.',
        },
        entries: [
          {
            heading: 'Comment le convertir',
            steps: [
              'Ouvrez Melodraft, cliquez sur « Ouvrir un autre fichier… » et choisissez le fichier .musicxml, .xml ou .mxl.',
              'Changez ce qu’il faut : notes, armure, mesure, paroles, symboles d’accords, instruments, parties et mise en page.',
              'Enregistrez en .mscz, ou exportez en PDF, MIDI, audio ou de nouveau en MusicXML.',
            ],
          },
          {
            heading: 'D’où vient le fichier',
            body: [
              'MusicXML est le format par lequel les logiciels de notation s’échangent des partitions. Si le vôtre sait l’exporter, c’est avec ce fichier que la partition passe dans Melodraft.',
            ],
          },
          {
            heading: 'Jetez-y un œil',
            body: [
              'Le MusicXML en dit plus sur les notes que sur la page : l’espacement et les sauts de ligne peuvent donc différer du logiciel d’origine. Vérifiez-les avant d’imprimer.',
            ],
          },
        ],
        question: {
          q: 'Peut-il lire un PDF ou la photo d’une partition ?',
          a: 'Oui, avec l’IA. Dans l’application, Fichier › Convert file transforme un PDF ou la photo d’une partition imprimée en une partition que vous pouvez modifier, ouverte dans un nouvel onglet\u00a0: comparez-la avec la page. Les fichiers qui contiennent les notes elles-mêmes, comme MusicXML, MIDI et .mscz, s’ouvrent directement, sans conversion.',
        },
      },
    },
  },
  privacy: {
    title: 'Confidentialité | Melodraft',
    description: 'Le site et l’app Melodraft ne chargent Google Analytics que si vous acceptez ses cookies. Ce qu’il enregistre alors, ce qu’envoie Convert file, et comment changer d’avis.',
    descriptionNone: 'Le site de Melodraft ne dépose aucun cookie et ne charge aucun outil de mesure d’audience. Ni inscription, ni formulaire, ni publicité.',
    // A soft hyphen: where the word breaks when the phone is narrower than it (360 px).
    heading: 'Confiden­tialité',
    lead: {
      analytics: 'Aucune mesure d’audience sans votre accord.',
      none: 'Ni cookies, ni mesure d’audience.',
    },
    facts: {
      cookies: 'Cookies',
      cookiesAnalytics: '1, ou 3 si vous acceptez',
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
        'Lors de votre première visite, un bandeau demande si Google Analytics peut déposer des cookies. Accepter et Refuser ont la même taille, et Google Analytics n’est pas chargé avant votre réponse, dans aucun pays.',
        'Votre réponse est gardée dans ce navigateur et vaut pour ce site, pour l’application et pour la Vitrine. Changez-la ici, avec « Cookies » au pied de la Vitrine, ou avec « Gérer les cookies », au pied de chaque page et de l’accueil de l’application. Refuser après avoir accepté arrête Google Analytics et supprime ses cookies.',
      ],
    },
    analytics: {
      heading: 'Si vous acceptez',
      body: [
        'Ce site charge Google Analytics 4, un service de Google. Il enregistre les pages que vous ouvrez ici et quand, les clics qui ouvrent l’application ou la Vitrine, le site qui vous a amené, votre langue, le type d’appareil et de navigateur, la taille de l’écran, et une localisation approximative (pays et ville) que Google déduit de votre adresse IP. Google Analytics n’enregistre ni ne conserve les adresses IP.',
        'L’application le charge aussi. Il y enregistre que l’application a été ouverte, quand et pendant combien de temps, et quelles fonctions sont utilisées : une nouvelle partition, le format d’une partition ouverte ou exportée (comme PDF ou MusicXML), Lecture, un plugin intégré par son nom, et la conversion d’un fichier en partition : qu’elle a commencé, abouti ou échoué, avec seulement le type de fichier (image, PDF, fichier audio ou enregistrement d’un onglet ; piano ou non), l’endroit où elle s’est faite (le service de conversion ou le navigateur), la raison d’un échec, tirée d’une liste fixe (comme service complet ou aucune musique trouvée), et le Bon ou Mauvais que vous donnez au résultat. Il enregistre aussi que la page de soutien a été ouverte et d’où (support_open), et que le code Pix a été copié, en portugais du Brésil (support_copy), ou le lien vers Ko-fi ouvert, dans les autres langues (support_kofi) ; pas si vous avez payé, ce que l’application ne sait pas. S’y ajoutent les mêmes informations sur l’appareil, la langue et la localisation. Rien de vos partitions ni des fichiers que vous convertissez n’est envoyé à Google Analytics : ni leur nom, ni leur titre, ni leur contenu. Il enregistre aussi que l’invitation à la Vitrine s’est affichée après un export (vitrine_offer), et que la Vitrine a été ouverte et d’où (vitrine_open). Dans la Vitrine, il enregistre le type de page ouverte, et si quelqu’un a publié, donné une étoile, partagé ou ouvert un contact ; jamais quel profil a été vu ni ce qui a été cherché.',
        'La publicité est désactivée : les Google signals et la personnalisation des annonces sont coupés, et aucun consentement publicitaire n’est donné. Les chiffres montrent seulement combien de personnes viennent, quelles pages elles lisent, combien utilisent l’application et quelles fonctions.',
      ],
      google: 'Comment Google utilise les informations des sites qui utilisent ses services',
    },
    declined: {
      heading: 'Si vous refusez',
      body: [
        'Google Analytics n’est pas chargé et ne dépose aucun cookie ; seule votre réponse est gardée. Le site et l’application fonctionnent de la même façon.',
      ],
    },
    none: {
      heading: 'Aucun cookie',
      body: [
        'Ce site ne dépose aucun cookie et ne charge aucun outil de mesure d’audience.',
      ],
    },
    convert: {
      heading: 'Convertir un fichier en partition',
      body: [
        'Dans l’application, Fichier › Convert file transforme une photo, un PDF ou un fichier audio en partition. Pour cela, le fichier que vous choisissez part au service de conversion de Melodraft, sur convert.melodraft.com : un programme sur un serveur que la personne responsable de ce site loue à Hostinger, distribué par Cloudflare. L’IA qui le lit ou l’écoute tourne sur ce même serveur : le fichier ne part vers aucun autre service d’IA. Tout l’audio y part, piano ou tout autre instrument ou voix, de même que le son d’un onglet enregistré avec « Enregistrer un onglet » (dans Chrome et Edge sur un ordinateur), qui devient d’abord un fichier audio. D’une vidéo, l’application extrait d’abord le son, sur votre appareil, et seul le son est envoyé, même quand vous choisissez de nous envoyer le fichier : l’image ne quitte pas votre appareil. Seulement dans Chrome et Edge sur un ordinateur, une photo ou un PDF peut être converti dans le navigateur lui-même, quand c’est plus rapide ou que le service ne peut pas le prendre ; il ne quitte alors pas votre appareil, sauf si vous nous l’envoyez avec votre commentaire, comme expliqué plus bas.',
        'Ce que vous envoyez à convertir est effacé dès la fin de sa conversion, ou quand vous l’annulez. Il ne sert à entraîner aucune IA. La partition obtenue est effacée dès que l’application la télécharge, ou 30 minutes après qu’elle est prête si l’application ne le fait pas. Il n’y a ni compte ni nom. Pour limiter le nombre de conversions de chaque personne par jour, l’application envoie avec le fichier un nombre tiré au hasard sur votre appareil, remplacé par un autre chaque jour : il ne dit pas qui vous êtes et ne relie pas un jour à l’autre. Le service garde ce nombre et votre adresse IP seulement sous forme de codes brouillés, en mémoire et jamais sur le disque, et les oublie le lendemain. Son journal ne garde que le convertisseur, le nombre de pages ou de secondes du fichier, la durée et la mémoire utilisée : rien sur qui a envoyé quoi.',
        'Le service garde aussi des totaux pour chaque jour : combien d’appareils l’ont utilisé, combien de conversions de photos, de PDF et d’audio ont commencé, abouti, échoué ou été annulées et pourquoi, combien de fichiers ont été refusés et pourquoi (si le format n’est pas accepté, aussi l’extension du fichier, comme « docx », jamais son nom) et combien de temps on a attendu dans la file. Ce ne sont que des sommes, qui ne disent rien de l’identité de quiconque ; elles comptent donc tout le monde, y compris les personnes qui refusent les cookies.',
        'Après une conversion, l’application demande à quoi ressemble votre partition. Si vous répondez Mauvais, une zone vous laisse écrire ce qui n’a pas fonctionné ; le texte n’est envoyé que si vous appuyez sur Envoyer le commentaire. Ce texte part au service de conversion avec le jour (pas l’heure), le type de fichier, le convertisseur utilisé et la langue de l’application : ni nom, ni adresse IP. Le fichier et la partition ne partent avec lui que si vous cochez l’option décrite plus bas. Le texte est gardé sur ce serveur pour améliorer la conversion, et les textes de chaque mois sont effacés 12 mois après la fin de ce mois. N’y écrivez rien qui dise qui vous êtes.',
        'La même zone peut proposer l’option « Envoyer aussi le fichier, pour nous aider à progresser », qui n’est jamais cochée d’avance. Seulement si vous la cochez et envoyez, nous recevons aussi le fichier que vous avez converti (toutes les pages, s’il y en a plusieurs) et la partition obtenue, pour trouver la cause de l’erreur et améliorer la conversion. Le nom du fichier n’est pas envoyé. Des photos et des images, l’application retire d’abord le lieu, la date et les autres données que l’appareil photo y enregistre ; un PDF ou un fichier audio MP3, WAV ou FLAC part tel quel, avec ce qui est écrit dedans ; d’un fichier audio M4A ou AAC, seul le son part. Les fichiers restent sur le même serveur loué à Hostinger qui fait la conversion, seule la personne responsable de ce site peut les ouvrir, et ils ne servent à entraîner aucune IA. Ils peuvent être copiés sur l’ordinateur de cette personne pour étudier l’erreur, et cette copie suit le même délai. N’envoyez pas un fichier que vous n’avez pas le droit de partager.',
        'Le fichier et la partition sont effacés sous 90 jours ; le texte, dans son propre délai, indiqué plus haut. Pour tout faire effacer plus tôt, écrivez à l’adresse de contact de cette page avec le code que l’application affiche après l’envoi. Sans ce code, nous ne savons pas quels fichiers sont les vôtres, car nous n’enregistrons pas qui les a envoyés. Le serveur fait aussi des copies de sauvegarde automatiques : après l’effacement d’un élément, à la fin de son délai ou à votre demande, ces copies peuvent encore le contenir pendant trois semaines au plus.',
        'Si une conversion ne donne pas de partition, ou si l’application ne peut pas accepter le fichier choisi, le message qui dit pourquoi comporte un lien, « Nous dire ce qui s’est passé ». Rien n’est envoyé si vous n’y écrivez pas et n’appuyez pas sur Envoyer le commentaire. Ce texte part comme celui décrit plus haut et est gardé aussi longtemps, avec une chose en plus : la raison affichée par l’application, tirée d’une liste fixe (comme aucune musique trouvée ou fichier trop volumineux). Quand voir le fichier peut montrer la cause, la même option, toujours décochée, vous permet de l’envoyer avec le texte, avec les mêmes règles et les mêmes 90 jours ; il n’y a pas de partition pour l’accompagner. Un fichier que l’application a refusé pour son type ou sa taille n’est pas envoyé.',
      ],
      host: 'Politique de confidentialité de Hostinger',
    },
    cloud: {
      heading: 'Google Drive et OneDrive',
      body: [
        'C’est facultatif : l’application peut ouvrir et enregistrer des partitions dans votre propre Google Drive ou OneDrive. Tant que vous n’en choisissez pas un dans l’application, rien n’en est chargé et rien ne lui est envoyé.',
        'Vous vous connectez sur la page de Google ou de Microsoft, et nous ne voyons jamais votre mot de passe. Dans Google Drive, l’application ne demande l’autorisation que pour les fichiers qu’elle crée et ceux que vous y choisissez (drive.file). Dans OneDrive, seulement pour son propre dossier, Melodraft, sous Applications. Elle ne voit pas vos autres fichiers.',
        'L’application lit le nom, la date et la version de ces partitions, pour afficher la liste, et le fichier que vous ouvrez, pour l’afficher. Elle écrit la partition quand vous cliquez sur Enregistrer. Le fichier va directement de votre navigateur à votre compte et retour : il ne passe pas par nos serveurs, et nous ne le voyons pas, ne le gardons pas et ne le partageons avec personne. Il ne sert ni à la publicité ni à entraîner une IA.',
        'L’autorisation est gardée seulement dans l’onglet du navigateur où vous l’avez donnée, pour que recharger la page ne la redemande pas : environ 1 heure pour Google Drive et jusqu’à 24 heures pour OneDrive. Elle disparaît avant si vous fermez l’onglet ou désactivez le service. Si votre navigateur rouvre un onglet fermé, l’autorisation peut revenir avec lui jusqu’à la fin de ce délai. Votre navigateur garde le service que vous utilisez et, avec les partitions récentes et les copies automatiques, une copie de la partition et son identifiant, son nom, sa version et sa date là-bas. Google Analytics ne sait pas que vous avez ouvert ou enregistré une partition dans l’un ou l’autre.',
        'Pour arrêter, ouvrez « Comment ça marche » dans la flèche à côté d’Enregistrer, dans l’application, et désactivez le service. Pour retirer aussi l’autorisation, supprimez Melodraft sur la page de votre compte, ci-dessous. Vos partitions restent dans votre compte.',
      ],
      limited: 'L’utilisation par Melodraft des informations reçues des API Google, et leur transfert à toute autre application, respectent la Google API Services User Data Policy, y compris les exigences d’utilisation limitée (Limited Use).',
      links: {
        googleAccount: 'Applications ayant accès à votre compte Google',
        microsoftAccount: 'Applications ayant accès à votre compte Microsoft',
        google: 'Règles de confidentialité de Google',
        microsoft: 'Déclaration de confidentialité de Microsoft',
      },
    },
    support: {
      heading: 'Soutenir Melodraft',
      body: [
        'Dans toutes les langues sauf le portugais du Brésil, la page d’accueil et l’application permettent de soutenir Melodraft sur Ko-fi. Il n’y a ici qu’un lien, qui ouvre Ko-fi dans un nouvel onglet : rien de Ko-fi n’est chargé sur ce site ni dans l’application. Le paiement se fait sur Ko-fi et auprès de l’entreprise qui le traite, PayPal ou Stripe, chacun avec sa propre politique de confidentialité. Ce site et l’application ne vous demandent rien pour cela, ne voient pas le paiement et ne savent pas qui a payé.',
        'La personne responsable de ce site reçoit de Ko-fi votre adresse e-mail, le nom que vous y utilisez, le montant et le message que vous écrivez ; et de PayPal ou de Stripe, ce qu’ils affichent d’un paiement, comme votre nom légal, votre adresse e-mail, l’adresse de la carte et une partie de son numéro. Le nom, et le message si vous ne le marquez pas comme privé, peuvent apparaître sur la page publique de Melodraft sur Ko-fi. Rien de tout cela ne passe par ce site ni par l’application.',
        'Seulement en portugais du Brésil, la page d’accueil et l’application permettent de soutenir Melodraft avec un Pix, le paiement instantané des banques brésiliennes. Le Pix se fait dans votre banque : il n’y a ici qu’un code tout prêt, à copier ou à scanner. Ce site et l’application ne vous demandent rien pour cela, ne voient pas le paiement et ne savent pas qui a payé.',
        'Comme pour tout Pix, la personne responsable de ce site reçoit votre nom et le montant, et ce que la banque affiche d’autre sur le reçu, comme une partie de votre numéro fiscal (CPF) et le message que vous écrivez. Rien de tout cela ne passe par ce site ni par l’application.',
      ],
      kofi: 'Politique de confidentialité de Ko-fi',
    },
    delivery: {
      heading: 'Comment le site vous parvient',
      body: [
        'Cloudflare est l’entreprise qui distribue ce site, l’application et son service de conversion. Pour cela, et pour les protéger des attaques, elle reçoit ce qu’un navigateur envoie à n’importe quel site : votre adresse IP, l’adresse que vous ouvrez et des informations sur le navigateur. Cela vaut pour chaque visite.',
        'Les messages envoyés à l’adresse de contact de cette page passent aussi par Cloudflare, qui les transmet à la boîte mail de la personne responsable de ce site.',
      ],
      policy: 'Politique de confidentialité de Cloudflare',
    },
    rest: {
      heading: 'Rien d’autre',
      body: [
        'Il n’y a ni inscription, ni formulaire, ni publicité sur ce site. Les polices et les images viennent de l’adresse du site lui-même.',
        'L’application travaille avec vos partitions sur votre propre appareil : elles s’ouvrent depuis lui et y sont enregistrées. Une partition ne va dans Google Drive ou OneDrive que si vous l’y enregistrez. L’application n’envoie un fichier à notre service que quand vous en convertissez un, et ne nous transmet le fichier et sa partition pour étude que si vous le choisissez après avoir répondu Mauvais, ou le fichier seul, en nous parlant d’une conversion qui n’a pas donné de partition, comme dit plus haut.',
        'La Vitrine, sur vitrine.melodraft.com, où les musiciens publient leur propre profil, est un service à part. Le site et l’application n’ont que des liens vers elle et ne lui envoient rien. Sur la page d’accueil, vous pouvez écrire votre nom pour voir le résultat : il ne quitte pas votre navigateur et, si vous appuyez sur le bouton, la Vitrine s’ouvre avec ce nom déjà rempli. Il n’est envoyé que si vous y publiez. Un compte n’existe que là, seulement pour qui publie, et sa propre page de confidentialité dit ce qu’elle conserve.',
      ],
    },
    policy: 'Lire la politique de cookies',
    contact: {
      heading: 'Contact',
      body: 'Qui est responsable de ce site, et où écrire pour toute question sur la confidentialité ici :',
    },
  },
  cookies: {
    title: 'Politique de cookies | Melodraft',
    description: 'Chaque cookie du site et de l’application : qui le dépose, à quoi il sert et combien de temps il dure. Comment accepter, refuser, changer d’avis et les supprimer.',
    descriptionNone: 'Le site de Melodraft ne dépose aucun cookie. Ce que l’application garde dans votre navigateur, sur votre appareil, et comment le supprimer.',
    heading: 'Politique de cookies',
    lead: {
      analytics: 'Un cookie garde votre réponse. Les deux de Google ne viennent que si vous acceptez.',
      none: 'Ce site ne dépose aucun cookie.',
    },
    facts: {
      cookies: 'Cookies',
      none: 'Aucun',
      ours: 'De nous',
      oursValue: '1, votre réponse',
      google: 'De Google',
      googleValue: '2, sur accord',
      ads: 'Publicitaires',
      updated: 'Mise à jour',
    },
    choice: {
      heading: 'Votre choix',
      body: [
        'Lors de votre première visite, un bandeau vous pose la question. Avant votre réponse, ni ce site, ni l’application, ni la Vitrine ne déposent de cookie de Google Analytics ni ne chargent rien de lui, dans aucun pays. Accepter et Refuser ont la même taille, un clic chacun, et tout fonctionne de la même façon dans les deux cas.',
        'Vous pouvez changer d’avis à tout moment, ici ou avec « Gérer les cookies », au pied de chaque page et de l’accueil de l’application. Refuser après avoir accepté arrête aussitôt Google Analytics et supprime ses deux cookies.',
      ],
    },
    list: {
      heading: 'Les cookies',
      by: 'Déposé par',
      lasts: 'Durée',
      ours: 'Melodraft',
      google: 'Google Analytics',
      consent: {
        purpose: 'Garde votre réponse au bandeau, pour ne pas vous la redemander à chaque visite. Il dit seulement « granted » (accepté) ou « denied » (refusé), sans rien qui vous identifie.',
        lasts: '1 an après votre dernière visite',
      },
      ga: {
        purpose: 'Un nombre aléatoire qui distingue les visites d’un même navigateur. Seulement si vous acceptez.',
        lasts: '2 ans après votre dernière visite',
      },
      session: {
        purpose: 'Garde l’état de la visite, pour compter ensemble ses pages. Seulement si vous acceptez.',
        lasts: '2 ans après votre dernière visite',
      },
      after: [
        'Tous les trois valent pour melodraft.com et les adresses qui en dépendent ; ils servent donc aussi à l’application, sur app.melodraft.com, et à la Vitrine, sur vitrine.melodraft.com : une seule réponse pour les trois. L’application utilise les trois mêmes, avec les mêmes règles, et compte aussi avec eux quelles fonctions sont utilisées, jamais le contenu de vos partitions. La Vitrine utilise aussi les trois ; ses autres cookies, pour qui donne une étoile, signale ou a un compte, sont sur sa propre page de confidentialité.',
        'Votre navigateur peut raccourcir ces durées : Chrome ne garde aucun cookie plus de 400 jours, et Safari peut les supprimer après 7 jours d’utilisation sans visite.',
      ],
      privacy: 'Ce que Google Analytics enregistre',
    },
    stored: {
      heading: 'Gardé, mais pas un cookie',
      body: 'Deux choses peuvent être gardées dans le stockage local du navigateur : une copie de votre réponse et la langue que vous choisissez vous-même. Là, seule l’adresse de ce site peut les lire, et elles ne sont envoyées nulle part.',
      answer: {
        purpose: 'Une copie de votre réponse, utilisée si le cookie manque. Le nom date de l’époque où Melodraft s’appelait Notavia.',
        lasts: 'Jusqu’à ce que vous ou votre navigateur la supprimiez',
      },
      language: {
        purpose: 'La langue que vous avez choisie vous-même, dans le menu ou en bas de page, pour que la page d’accueil s’ouvre dans cette langue la prochaine fois. Elle n’existe que si vous en choisissez une.',
        lasts: 'Jusqu’à ce que vous ou votre navigateur la supprimiez',
      },
    },
    none: {
      heading: 'Aucun cookie',
      body: [
        'Ce site ne dépose aucun cookie et ne charge aucun outil de mesure d’audience : il n’y a donc rien à accepter ni à refuser. Il n’utilise le stockage local du navigateur que pour une chose : si vous choisissez vous-même la langue, dans le menu ou en bas de page, il la garde là sous le nom melodraft-language, pour que la page d’accueil s’ouvre dans cette langue la prochaine fois. Seule l’adresse de ce site peut la lire, elle n’est envoyée nulle part et elle reste jusqu’à ce que vous ou votre navigateur la supprimiez.',
      ],
      privacy: 'Lire la page de confidentialité',
    },
    app: {
      heading: 'Ce que garde l’application',
      body: 'L’application s’ouvre sur app.melodraft.com. Si vous acceptez, elle utilise Google Analytics pour compter les visites et les fonctions utilisées (une nouvelle partition, le format d’une partition ouverte ou exportée, Lecture, un plugin, la page de soutien, le code Pix copié, le lien vers Ko-fi ouvert, la Vitrine ouverte, la conversion d’un fichier, son issue et le Bon ou Mauvais qui lui est donné) ; si vous refusez, Google Analytics n’est pas chargé. Dans les deux cas, rien de vos partitions n’est envoyé à Google Analytics. Si vous choisissez Google Drive ou OneDrive, l’application charge ce dont ce service a besoin, et les partitions que vous y enregistrez vont directement dans votre compte ; leurs fenêtres de connexion peuvent utiliser leurs propres cookies. Convert file envoie le fichier que vous choisissez et le nombre du jour décrit plus bas au service de conversion de Melodraft, qui efface le fichier une fois converti. Si vous répondez Mauvais au résultat, ou voulez nous dire pourquoi il n’y en a pas eu, l’application peut aussi envoyer le commentaire que vous écrivez et, seulement si vous le choisissez, le fichier et la partition, s’il y en a une : la page de confidentialité en dit plus. Pour fonctionner, l’application garde ceci dans votre navigateur, sur votre appareil, et, à part ce nombre et ce que vous enregistrez dans Google Drive ou OneDrive, n’en envoie rien nulle part :',
      items: [
        'Les 10 dernières partitions que vous avez ouvertes ou enregistrées, et celles apportées de l’ancienne adresse de l’application : une copie de chaque fichier et une petite image de sa première page.',
        'Une copie de la partition dont les modifications ne sont pas enregistrées, toutes les 5 minutes, sauf si vous changez cela dans les Préférences. Elle disparaît quand vous enregistrez ou fermez la partition.',
        'Pour une partition de Google Drive ou OneDrive, avec ces copies : dans lequel des deux elle est, et son identifiant, son nom, sa version et sa date là-bas, pour qu’Enregistrer écrive dans le même fichier.',
        'Lequel des deux services vous utilisez (leve.cloud), jusqu’à ce que vous le désactiviez. Votre mot de passe n’est jamais gardé.',
        'L’autorisation d’utiliser ce service, seulement dans l’onglet où vous l’avez donnée et envoyée seulement à lui : jusqu’à ce que vous fermiez l’onglet ou désactiviez le service, et au plus environ 1 heure pour Google Drive ou 24 heures pour OneDrive. Dans le même onglet, quelle partition de là-bas était ouverte, pour la rouvrir quand vous rechargez la page.',
        'Vos préférences, raccourcis, palettes et espaces de travail.',
        'Les plugins que vous installez et l’accès que vous donnez à des fichiers et dossiers de votre ordinateur.',
        'Les sons, pour ne pas les télécharger à nouveau.',
        'Dans Chrome et Edge sur un ordinateur, le convertisseur de photos et de PDF, s’il a été téléchargé pour en convertir un sur place, pour ne pas le télécharger à nouveau.',
        'Un nombre tiré au hasard, remplacé chaque jour, créé quand vous convertissez un fichier. Il part avec le fichier au service de conversion, seulement pour limiter le nombre de conversions de chaque appareil par jour.',
        'Le fait que vous avez fermé le bandeau de soutien à Melodraft, pour qu’il ne revienne pas, et le jour où vous avez remis à plus tard la même demande après une conversion, pour qu’elle ne s’affiche pas pendant 90 jours.',
        'Le jour où l’invitation à la Vitrine s’est affichée après un export, pour qu’elle ne revienne pas pendant 90 jours.',
      ],
      after: 'Tout reste jusqu’à ce que vous ou votre navigateur le supprimiez : Safari peut l’effacer après 7 jours d’utilisation sans visite. Gardez les partitions importantes comme fichiers sur votre appareil. « Effacer les fichiers récents », dans le menu Fichier de l’application, supprime les partitions récentes. La section suivante dit comment tout supprimer.',
    },
    remove: {
      heading: 'Comment tout supprimer',
      how: 'Chaque navigateur montre ce que garde chaque site et permet de le supprimer. Cherchez melodraft.com :',
      routes: [
        'Chrome sur ordinateur : saisissez chrome://settings/content/all dans la barre d’adresse.',
        'Safari sur iPhone : Réglages › Apps › Safari › Avancé › Données de sites.',
        'Firefox sur ordinateur : saisissez about:preferences#privacy dans la barre d’adresse et cherchez la partie sur les cookies.',
        'Autres navigateurs : les réglages de confidentialité.',
      ],
      again: 'Après avoir supprimé les données de melodraft.com, le bandeau vous repose la question à la visite suivante.',
      app: 'Attention : certains navigateurs montrent ensemble le site et l’application, sous melodraft.com. Supprimer les données de l’application supprime aussi les partitions récentes et les copies qu’elle garde. Enregistrez d’abord vos partitions comme fichiers sur votre appareil.',
    },
    rights: {
      heading: 'Vos droits',
      body: [
        'Google Analytics ne fonctionne sur ce site et dans l’application qu’avec votre consentement. Vous pouvez le retirer à tout moment, aussi facilement que vous l’avez donné. Cela n’efface pas ce qui a déjà été compté. Google Analytics supprime de lui-même les données liées au cookie, au plus tard 15 mois après votre dernière visite, et ne garde que les totaux.',
        'Des lois comme le RGPD, dans l’Union européenne, et la LGPD, au Brésil, vous permettent de demander quelles données existent sur vous et de les faire corriger ou supprimer. Ce site ne sait pas qui vous êtes : pour retrouver vos visites dans Google Analytics, il nous faut le nombre de votre cookie _ga ; indiquez-le dans votre message. Vous pouvez aussi adresser une réclamation à l’autorité de protection des données de votre pays.',
      ],
    },
    contact: 'Qui est responsable de ce site, et où écrire au sujet des cookies ou de vos données :',
  },
  notFound: {
    title: 'Page introuvable | Melodraft',
    description: 'Il n’y a pas de page à cette adresse sur le site de Melodraft. Revenez à l’accueil ou ouvrez l’application.',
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
      homeDetail: 'Ce qu’est Melodraft et ce qu’il fait.',
      appDetail: 'L’éditeur de partitions lui-même, gratuit et sans inscription.',
    },
  },
  consent: {
    label: 'Cookies',
    heading: 'On compte cette visite ?',
    body: 'Si vous acceptez, Google Analytics dépose des cookies pour compter les visites de ce site, de l’application et de la Vitrine, les pages lues, les clics qui ouvrent l’application ou la Vitrine et les fonctions utilisées dans l’application. Si vous refusez, Google Analytics n’est pas chargé.',
    accept: 'Accepter',
    decline: 'Refuser',
    settings: 'Gérer les cookies',
    status: 'Dans ce navigateur, vous avez :',
    granted: 'accepté',
    denied: 'refusé',
    none: 'pas encore choisi',
    change: 'Changer votre choix',
  },
  footer: {
    follow: 'Suivre Melodraft',
    free: 'Melodraft est gratuit et open source. Il n’y a ni inscription ni offre payante.',
    origin:
      'Melodraft est construit à partir du code source de MuseScore Studio 4.7.6, distribué sous licence GPL-3.0. Melodraft est lui aussi sous licence GPL-3.0.',
    affiliation: 'Melodraft est un projet indépendant, ni affilié à Muse Group ni approuvé par Muse Group.',
    trademark: 'MuseScore est une marque de MuseScore Limited, citée ici uniquement pour dire d’où vient Melodraft.',
    source: 'Code source complet',
    license: 'GNU General Public License v3.0 (en anglais)',
  },
} satisfies Dict;
