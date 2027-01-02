// "What do you want to do?" (item L48) in French: downloaded only by who uses the app in French, with a small model of its
// own (../models/ask-small-fr.bin), so nothing here changes an answer in another language. The functions, their places and
// their items are askData.ts's; here are the French names, explanations and phrases of each one. The names of the menus
// come from the menus themselves (locales/fr.data.ts); the others are checked against the app by tests/unit/leveAskPlaces.
import type { AskOther } from './askCatalog';

/** id@what it does (or, for what the app does not do, why)@phrases */
const SAYS = `
fingering-text@Écrit, à côté de la note, le numéro du doigt qui la joue.@doigté;doigtés;numéros des doigts;doigt;quel doigt;avec quel doigt jouer;mettre les doigtés;numéroter les doigts;position des doigts;doigts de la main droite;doigts de la main gauche;pouce;index;majeur;annulaire;auriculaire;doigt de la note;chiffre sur la note;1 2 3 4 5
sticking-text@Indique quelle main joue chaque note de la percussion : D ou G.@sticking;quelle main joue;main de la baguette;baguettes;droite ou gauche à la batterie;doigté de percussion
nashville-number-text@Écrit l'accord par le numéro de son degré, à la manière de Nashville.@numéro nashville;accord en chiffre;grille en chiffres;degrés en chiffres
roman-numeral-text@Écrit l'analyse harmonique en chiffres romains.@chiffres romains;analyse harmonique;degré de l'accord;analyse par degrés
figured-bass@Écrit les chiffres de la basse chiffrée.@basse continue;basse figurée;chiffres de la basse;chiffrage de la basse
chord-text@Écrit le nom de l'accord (C, Am, G7) au-dessus de la portée.@accords;accord;nom de l'accord;grille d'accords;accord au-dessus de la note;accords de guitare;chiffrage américain;accords au-dessus de la portée;symboles d'accords
add-fretboard-diagram@Met le dessin du manche de la guitare avec les doigts de l'accord.@diagramme d'accord;dessin de l'accord;dessin du manche;position de l'accord à la guitare;petits points de l'accord;grille de guitare
realize-chord-symbols@Transforme les accords écrits en notes sur la portée.@convertir les accords;accords en notes;transformer les accords en notes;réaliser les accords
lyrics@Écrit les paroles, syllabe par syllabe, sous les notes.@paroles;paroles de la chanson;paroles sous les notes;syllabes;texte à chanter;mots à chanter;couplet;strophe
copy-lyrics-to-clipboard@Copie toutes les paroles, pour les coller ailleurs.@copier les paroles;récupérer les paroles
title-text@Écrit le nom de l'œuvre en haut de la page.@titre;nom de la chanson;nom de la partition;nom du morceau;mettre un titre
subtitle-text@Écrit une deuxième ligne, plus petite, sous le titre.@sous-titre;deuxième ligne du titre
composer-text@Écrit qui a composé la musique.@compositeur;auteur de la musique;qui a composé;nom de l'auteur;arrangeur;arrangement;arrangement de
poet-text@Écrit qui a fait les paroles.@parolier;auteur des paroles;qui a écrit les paroles
staff-text@Écrit un texte libre près de la portée d'un instrument.@texte libre;écrire du texte;commentaire dans la partition;annotation;remarque;indication pour le musicien
system-text@Écrit un texte qui vaut pour tous les instruments.@texte de système;texte pour tous les instruments
expression-text@Écrit le caractère de la musique : dolce, con anima, legato.@texte d'expression;expression;dolce;caractère de la musique
rehearsalmark-text@Met des lettres ou des numéros qui marquent les sections pour la répétition.@repère;repères;lettre de répétition;lettres de répétition;marquer les parties de la chanson;partie a et partie b;refrain
add-dynamic@Dit si la note sonne fort ou doucement : p, mf, f, sfz. Aussi dans Palettes > Nuances.@nuances;nuance;fort et piano;plus fort;plus doux;jouer doucement;jouer fort;volume de la note;intensité;sforzando;dynamique
instrument-change-text@Change d'instrument au milieu de la portée.@changer d'instrument au milieu;le musicien change d'instrument;changement d'instrument sur la même portée
part-text@Écrit le nom de la partie en haut de la page.@nom de la partie;nom de l'instrument en haut
tempo@Écrit la vitesse de la musique : Allegro, ou noire égale 120.@tempo;vitesse de la musique;bpm;plus rapide;plus lent;accélérer la musique;allegro;noire égale 120;tempo du morceau;mouvement métronomique;ralentir le morceau
add-slur@Relie des notes différentes, jouées d'un souffle ou d'un seul coup d'archet.@liaison;liaison d'expression;lier les notes;arc au-dessus des notes;legato;phrase;relier deux notes;courbe sur les notes;d'une seule traite;jouer sans séparer les notes
add-hairpin@Met le signe de jouer de plus en plus fort.@crescendo;augmenter le volume peu à peu;de plus en plus fort;soufflet;soufflet qui s'ouvre;du doux au fort;de piano à forte;monter le son peu à peu
add-hairpin-reverse@Met le signe de jouer de plus en plus doucement.@diminuendo;decrescendo;baisser le volume peu à peu;de moins en moins fort;soufflet qui se ferme;du fort au doux;de forte à piano;le son s'efface;s'effacer peu à peu
add-8va@Dit que le passage sonne une octave plus haut que ce qui est écrit.@8va;octave au-dessus;jouer une octave plus haut;ligne d'octave vers le haut
add-8vb@Dit que le passage sonne une octave plus bas que ce qui est écrit.@8vb;octave en dessous;jouer une octave plus bas;ligne d'octave vers le bas
add-noteline@Relie deux notes par une ligne droite.@ligne entre deux notes;ligne droite d'une note à l'autre;ligne ancrée
note-input@Active l'écriture : chaque lettre ou clic devient une note.@écrire des notes;mettre des notes;ajouter une note;ajouter des notes;commencer à écrire;saisir des notes;entrer des notes;crayon
triplet@Met trois notes dans le temps de deux.@triolets;trois notes dans le temps de deux;trois notes dans un temps;trois croches avec un 3
append-measures@Ajoute autant de mesures que vous voulez à la fin.@ajouter des mesures;plus de mesures;allonger la partition;plus de place;une mesure à la fin;une autre mesure;une mesure de plus;insérer des mesures à la fin
split-measure@Coupe une mesure en deux à la note choisie.@diviser la mesure;couper la mesure;scinder une mesure;partager une mesure en deux
join-measures@Réunit les mesures choisies en une seule.@joindre les mesures;réunir des mesures;fusionner des mesures
del-empty-measures@Enlève les mesures vides qui restent à la fin.@enlever les mesures vides;effacer les mesures vides;mesures vides en trop;supprimer les mesures de la fin
time-delete@Efface le passage et referme le trou, avec les mesures.@supprimer une mesure;effacer une mesure;effacer des mesures;enlever une mesure;supprimer la plage;retirer une mesure;enlever les premières mesures;effacer des temps;jeter une mesure;mesure à la poubelle;refermer un trou
transpose@Passe toute la musique, ou un passage, dans une autre tonalité.@transposer;transposition;changer le ton;changer de tonalité;autre tonalité;monter le ton;baisser le ton;un demi-ton plus haut;monter d'un ton;passer de do majeur à ré majeur;en ré mineur;en mineur;en majeur;je joue d'un autre instrument
explode@Répartit les accords, une note pour chaque instrument.@éclater;séparer les voix de l'accord;répartir l'accord;distribuer l'accord entre les instruments;séparer soprano et alto;une voix sur chaque portée
implode@Réunit plusieurs portées en une seule.@rassembler;réunir les portées;réduire à une portée;combiner les portées;réduction;partition plus compacte
reset-groupings@Refait le groupement des croches selon la mesure.@regrouper les rythmes;ranger les croches;grouper les croches;corriger le groupement
edit-style@Change l'aspect de la partition : lettres, distances, numéros de mesure.@style;aspect de la partition;espace entre les portées;distance entre les systèmes
page-settings@Change le format du papier, les marges et la taille des portées.@format de la page;taille de la page;feuille a4;marges;feuille horizontale;paysage;agrandir les notes;notes plus grandes;portée plus grande;taille de la feuille;papier;bord de la feuille
measures-per-system@Choisit combien de mesures tiennent sur chaque ligne.@mesures par système;mesures par ligne;quatre mesures par ligne;nombre de mesures par ligne;régler les sauts de ligne
insert-textframe@Met un bloc de texte entre les portées.@cadre de texte;bloc de texte;zone de texte;paragraphe;explication de l'exercice
file-new@Commence une partition vide ou à partir d'un modèle.@nouveau;nouvelle partition;partir de zéro;partition vierge;créer une partition;modèle;comment commencer;par où commencer;votre première partition;ma première partition;premiers pas
file-open@Ouvre une partition enregistrée sur votre appareil.@ouvrir;ouvrir un fichier;ouvrir une partition;ouvrir un musicxml;ouvrir un midi
file-save@Enregistre la partition dans le même fichier : sur votre appareil ou, si elle y est déjà, dans Google Drive ou OneDrive.@enregistrer;sauvegarder;sauver;enregistrer le fichier;sauvegarder la partition;ne pas perdre mon travail
file-save-as@Enregistre la partition sous un autre nom ou dans un autre dossier. Si elle est dans Google Drive ou OneDrive, il demande où.@enregistrer sous;enregistrer sous un autre nom;changer le nom du fichier;renommer le fichier
file-save-to-cloud@Enregistre la partition dans votre propre Google Drive ou OneDrive, dans un dossier appelé Melodraft. Ensuite, chaque clic sur Enregistrer écrit dans le même fichier.@enregistrer dans le cloud;cloud;google drive;onedrive;one drive;enregistrer dans google drive;enregistrer dans le drive;enregistrer dans onedrive;enregistrer sur internet;sauvegarde en ligne;synchroniser
file-save-a-copy@Enregistre une copie et laisse l'original tel quel.@enregistrer une copie;dupliquer la partition;copie du fichier
file-export@Crée un PDF, une image, un MP3, un MIDI, un MusicXML ou une vidéo.@exporter;enregistrer en pdf;faire un pdf;sortir un pdf;mp3;fichier audio;télécharger la partition;image de la partition;png;exporter en midi;musicxml;vidéo de la partition;convertir en image
file-convert-to-score@Lit une photo, un PDF, un enregistrement ou le son d’une vidéo et écrit la partition, avec les paroles imprimées. On peut choisir les pages du PDF et les instruments de l’enregistrement. Peut se tromper sur quelques notes.@convertir un fichier;photo de la partition;photo en partition;pdf en partition;audio en partition;scanner une partition;numériser;transcrire un enregistrement;passer du papier à l'ordinateur;rendre un pdf modifiable;convertir un long pdf;pdf avec beaucoup de pages;choisir les pages du pdf;choisir les instruments de l'enregistrement;quels instruments jouent dans l'audio;mp3 en partition;convertir une vidéo;vidéo en partition;mp4 en partition;transcrire une vidéo;tirer les notes d'une vidéo;j'ai une vidéo et je veux la partition;ouvrir mp4;ouvrir une vidéo;webm;m4a en partition;convertir un m4a;ouvrir m4a;aac en partition;mémo vocal en partition;enregistrement du téléphone en partition
print@Imprime la partition.@imprimer;imprimante;mettre sur papier;sortir sur papier;impression
parts@Montre ou crée la feuille de chaque instrument.@parties;parties séparées;matériel d'orchestre;partition de chaque instrument;séparer par instrument;feuille de chaque musicien;partie individuelle;une feuille pour moi, une pour le piano;extraire les parties
project-properties@Garde les informations de l'œuvre : titre, auteur, droits.@propriétés de la partition;droits d'auteur;copyright;informations de l'œuvre
action://notation/undo@Revient sur la dernière modification.@annuler;revenir en arrière;je me suis trompé;ctrl z;défaire ce que j'ai fait;revenir sur une erreur
action://notation/redo@Refait ce que vous avez annulé.@rétablir;refaire ce que j'ai annulé;ctrl y
action://notation/cut@Enlève le passage et le garde pour le coller.@couper;déplacer un passage;couper et coller
action://notation/copy@Copie le passage choisi.@copier;copier un passage;copier une mesure;répéter un passage ailleurs
action://notation/paste@Colle ce que vous avez copié.@coller;coller le passage;coller ce que j'ai copié
action://notation/delete@Efface ce qui est sélectionné.@supprimer;effacer;enlever;effacer une note;enlever une note;retirer;gommer
notation-select-all@Sélectionne toute la partition.@tout sélectionner;sélectionner tout;toute la partition
find@Va directement à une mesure, une page ou un repère.@rechercher;aller à;aller à la mesure;aller à la page;chercher une mesure
preference-dialog@Change le fonctionnement de l'application : langue, couleurs, raccourcis.@préférences;configuration;réglages;options;paramètres
fullscreen@Utilise tout l'écran de l'appareil.@plein écran;écran entier
toggle-mixer@Règle le volume et le son de chaque instrument.@mélangeur;mixeur;table de mixage;volume de chaque instrument;baisser un instrument;couper un instrument;muet;monter le volume d'un instrument;monter le volume de la guitare;baisser le volume du piano;changer le son;faire taire un instrument
toggle-piano-keyboard@Ouvre un clavier de piano pour jouer et écrire des notes.@clavier de piano;touches du piano;piano à l'écran;afficher le piano;ouvrir le piano
toggle-instruments@Montre les instruments : ajouter, masquer, changer l'ordre.@disposition;ajouter un instrument;autre instrument;enlever un instrument;une portée de plus;mettre une flûte;ajouter un violon;ordre des instruments;sans batterie;enlever la batterie
toggle-palettes@Ouvre les Palettes : clés, armures, barres, signes.@palettes;symboles;signes musicaux;où sont les symboles
inspector@Montre et change les détails de ce qui est sélectionné.@propriétés;détails de la note;inspecteur
toggle-braille-panel@Montre la partition en braille.@braille;partition pour aveugles;malvoyant
toggle-undo-history-panel@Liste tout ce que vous avez fait, pour revenir à n'importe quel point.@historique;voir ce que j'ai fait;revenir plusieurs fois en arrière
toggle-selection-filter@Choisit ce qui entre dans la sélection : seulement les notes, seulement les paroles.@filtre de sélection;sélectionner seulement les notes
manage-plugins@Active et ouvre les plugins de l'application.@plugins;modules complémentaires;gérer les plugins;extensions
online-handbook@Ouvre le manuel sur internet.@manuel;manuel en ligne;mode d'emploi;documentation;guide;tutoriel;leçon;apprendre à utiliser;apprends-moi à l'utiliser
p-clave@Change la clé : de sol, de fa, d'ut.@clé;clés;clé de fa;clé de sol;clé d'ut;changer la clé;clef
p-armadura@Met les dièses ou les bémols au début de la portée.@armure;armature;altérations à la clé;dièses au début de la portée;bémols au début de la portée;bémol à la clé;dièse à la clé;mettre les bémols une seule fois;signes avant la première mesure;bémol fixe
p-formula@Change la mesure : 4/4, 3/4, 6/8.@indication de mesure;chiffrage de mesure;changer la mesure;mesure à 3 temps;3 4;6 8;trois quatre;mesure de valse
p-repeticao@Met les signes de reprise, D.C., coda et les fins 1 et 2.@reprise;répéter un passage;signe de reprise;barres de reprise;première et deuxième fois;fin 1 et fin 2;coda;da capo;segno;renvoi;revenir au début;barre avec deux points;deux fins;fins différentes;jouer encore une fois;dal segno;répéter la mesure précédente
p-barra@Change la barre : double, finale, de reprise.@barre de mesure;double barre;barre finale;gros trait de la fin
p-artic@Met staccato, accent, tenuto, marcato et les coups d'archet. Les quatre premiers sont aussi dans la barre des notes.@articulation;staccato;piqué;point au-dessus de la note;accent;tenuto;marcato;staccatissimo;poussé;tiré;coups d'archet;notes très courtes;notes courtes
b-sustenido@Monte la note d'un demi-ton.@dièse;mettre un dièse;dièse sur la note
b-bemol@Baisse la note d'un demi-ton.@bémol;mettre un bémol
b-pausa@Écrit un silence.@silence;pause;soupir;demi-soupir;mettre un silence
b-ponto@Allonge la note de la moitié de sa valeur.@point d'augmentation;note pointée;noire pointée;point à côté de la note
b-prolongar@Additionne deux notes identiques en une seule, plus longue.@liaison;liaison de durée;relier deux notes identiques;prolonger la note;tenir la note sur la mesure suivante;la note continue à sonner;son continu;continuer dans la mesure suivante
b-tocar@Joue la partition.@lecture;lire;jouer;écouter la partition;entendre;play;lancer la musique
b-metronomo@Active le clic des temps pendant la lecture.@métronome;clic des temps;marquer la pulsation;battre la mesure;son des temps
x-junto@Deux personnes ne peuvent pas travailler sur la même partition en même temps.@travailler avec un ami par internet;modifier ensemble;collaborer;collaboration;deux personnes en même temps;temps réel avec un ami
x-enviar@Melodraft n'envoie pas de messages. Vous exportez le fichier et vous l'envoyez depuis votre application.@envoyer par whatsapp;whatsapp;envoyer par mail;envoyer à quelqu'un;partager;partager un lien;publier;à mon prof par whatsapp
x-compor@Melodraft ne compose pas. Il écrit, joue et imprime la musique que vous créez.@compose-moi une chanson;fais-moi une chanson;créer de la musique tout seul;inventer une mélodie;arrangement automatique;musique automatique
x-gravar@Melodraft n'enregistre pas le micro. Les notes entrent à la souris, au doigt ou au clavier, et vous pouvez convertir un enregistrement que vous avez déjà, comme celui du dictaphone du téléphone.@enregistrer ma voix;enregistrer du son;m'enregistrer en train de jouer;enregistrer l'audio;microphone;micro;chanter dans le micro
x-vst@Le navigateur n'ouvre ni instruments VST ni banques de sons extérieures.@vst;vsti;soundfont;installer des sons;banque de sons;kontakt;sf2;utiliser une autre soundfont
x-link@Il n'y a pas d'endroit où coller le lien d'une vidéo. Si la vidéo est sur votre appareil, vous pouvez la convertir ; dans Chrome ou Edge sur ordinateur, vous pouvez enregistrer le son de l'onglet.@lien youtube;youtube;coller le lien de la vidéo;spotify
x-conta@L'éditeur n'a ni compte ni mot de passe. Seuls ceux qui publient dans la Vitrine en créent un.@créer un compte;se connecter;entrer dans mon compte;mot de passe;s'inscrire;inscription;mot de passe oublié;où s'inscrire;je veux m'inscrire
menu-file-open@Montre les dernières partitions que vous avez ouvertes.@ouvrir récent;partitions récentes;dernières partitions;fichiers récents
file-close@Ferme la partition ouverte.@fermer;fermer la partition;fermer le fichier;fermer l'onglet
file-save-selection@Enregistre dans un nouveau fichier seulement le passage choisi.@enregistrer la sélection;enregistrer seulement un passage;enregistrer un morceau de la partition;enregistrer seulement une partie
quit@Ferme tout et revient à l'Accueil.@quitter;quitter le programme;tout fermer;terminer
a-nuvem-abrir@Ouvre une partition qui est dans votre Google Drive ou OneDrive, aussi celle enregistrée sur un autre appareil. Les mêmes onglets sont dans l’accueil, à côté de Récents.@ouvrir depuis google drive;ouvrir depuis le drive;ouvrir depuis onedrive;ouvrir une partition du cloud;depuis un autre ordinateur;sur un autre ordinateur;continuer sur un autre appareil;chercher dans google drive
a-nuvem-como@Dit ce que Melodraft voit dans votre compte, où est le fichier et quand il est enregistré, avec le bouton pour désactiver. C’est aussi dans la flèche à côté d’Enregistrer.@désactiver google drive;désactiver onedrive;déconnecter google drive;déconnecter mon compte google;retirer l’autorisation;où est mon fichier;où est enregistrée ma partition;melodraft voit mes fichiers;confidentialité
g-colar@Colle le passage avec des notes de durée moitié ou double.@coller à la moitié de la durée;coller au double de la durée;coller plus rapide;coller plus lent
notation-swap@Échange le passage choisi avec ce que vous avez copié, et garde ce qui en sort.@échanger avec le presse-papier;échanger avec ce que j'ai copié;échanger deux passages
g-selecionar@Sélectionne d'un coup tout ce qui est semblable, ou une section entière.@sélectionner les semblables;sélectionner les pareils;sélectionner la section;sélectionner tout ce qui se ressemble;sélectionner plus
masterpalette@Ouvre la liste de tous les symboles de musique.@palette principale;tous les symboles;liste des symboles;symboles musicaux;symbole rare
toggle-navigator@Montre les pages en miniature, pour se déplacer dans la partition.@navigateur;miniatures des pages;petites pages;vue d'ensemble
toggle-timeline@Montre toute l'œuvre dans une grille : mesures, tonalités et tempos.@timeline;ligne de temps;frise;grille des mesures;plan de l'œuvre;voir la forme
toggle-percussion-panel@Ouvre les boutons de percussion, pour écrire en les touchant.@percussion;panneau de percussion;batterie;boutons de la batterie;écrire de la batterie
playback-setup@Choisit la place des instruments et les sons avec lesquels ils jouent.@configuration de la lecture;configurer les sons;profil sonore;sons de la lecture
g-barras-tela@Affiche ou masque les barres : lecture, notes et état.@barre d'outils;afficher la barre;masquer la barre;barre des notes;barre d'état;commandes de lecture
menu-workspaces@Garde la façon dont l'écran est rangé : panneaux, palettes et barres.@espaces de travail;espace de travail;enregistrer l'agencement de l'écran;organisation de l'écran
g-exibir@Affiche ou masque ce qui ne sort pas sur le papier : invisibles, cadres, marges.@afficher les invisibles;afficher la mise en forme;afficher les cadres;afficher les marges;mesures irrégulières;marques grises
dock-restore-default-layout@Remet les panneaux comme au début.@restaurer la disposition par défaut;remettre l'écran normal;ranger les panneaux;récupérer les panneaux
b-visao@Montre la partition en pages ou d'un seul tenant, à l'horizontale ou à la verticale.@affichage par page;affichage continu;mode continu;voir en pages;vue continue
b-zoom@Agrandit ou réduit la partition à l'écran, sans changer le papier. Dans Dessiner, « Verrouiller le zoom » laisse les doigts seulement la déplacer.@zoom;agrandir à l'écran;réduire à l'écran;rapprocher;éloigner;page entière à l'écran;largeur de page
b-concerto@Montre les instruments transpositeurs en sons réels ou dans le ton écrit.@sons réels;ton de concert;tonalité réelle;en ut;instrument transpositeur
g-notas@Écrit la note avec sa lettre : C est do, D est ré, E est mi.@note do;note ré;note mi;note fa;note sol;note la;note si;lettres des notes
g-acorde@Met une autre note avec celle qui existe déjà, et forme un accord.@ajouter à l'accord;faire un accord;notes ensemble;deux notes en même temps;écrire un accord;empiler des notes;une note au-dessus d'une autre
g-intervalos@Ajoute à la note une autre, à la distance que vous choisissez, vers le haut ou vers le bas.@intervalles;ajouter un intervalle;tierce;quinte;sixte;octave;deuxième voix à la tierce;tierce au-dessus;intervalle de tierce;doubler à l'octave;une octave au-dessus de la note;intervalle d'octave;harmoniser en tierces
g-quialteras@Met un autre nombre de notes dans le temps : 2, 4, 5, 6, 7 et d'autres.@division irrégulière;divisions irrégulières;n-olet;duolet;quartolet;quintolet;sextolet;septolet;autres divisions irrégulières
g-inserir-compassos@Ouvre des mesures nouvelles avant ou après le passage, ou au début de la musique.@insérer des mesures;insérer une mesure avant;insérer une mesure après;mesure au début;mesure au milieu;insérer des mesures au milieu;ajouter une mesure au milieu
g-quadros@Ouvre un espace vide dans la page : en haut, en bas, à côté ou à la fin.@cadre;cadres;cadre vertical;cadre horizontal;espace vide;cadre à la fin;espace entre deux morceaux;cadre pour le titre
g-espaco@Donne plus ou moins de place aux notes du passage.@étirement;étirements;largeur de la mesure;écarter les notes;serrer les notes;plus d'espace entre les notes;moins d'espace;notes trop serrées;élargir la mesure
g-redefinir@Revient aux réglages par défaut : positions, textes, ligatures ou toute la partition.@réinitialiser;réinitialiser les formes et les positions;revenir aux réglages par défaut;réinitialiser toute la partition;annuler les réglages manuels;réinitialiser les positions;remettre à sa place;arranger ce qui a bougé
g-arquivo-estilo@Garde l'aspect de la partition dans un fichier, pour l'utiliser dans une autre.@enregistrer le style;charger un style;copier l'aspect;style d'une autre partition
g-trocar-vozes@Échange deux voix entre elles.@échanger les voix;échanger voix 1 et 2;échanger voix 1 et 3;inverser les voix;passer de la voix 1 à la 2
g-slash@Écrit des barres à la place des notes, pour improviser l'accompagnement ou marquer le rythme.@remplir avec des slashs;notation rythmique avec des barres;barres de rythme;slash;barres obliques
g-enarmonia@Écrit la même note avec un autre nom : sol dièse ou la bémol.@enharmonie;enharmonique;changer un dièse en bémol;même note autre nom;changer un bémol en dièse;écrire avec des dièses;écrire avec des bémols
resequence-rehearsal-marks@Refait l'ordre des repères : A, B, C.@remettre les repères dans l'ordre;ranger les lettres de répétition;renuméroter les repères
b-desenhar@Vous dessinez notes, silences, altérations et liaisons sur la portée, avec le stylet, le doigt ou la souris, et Melodraft les écrit. Fermez la mesure par une barre dessinée, et elle a la durée que vous avez écrite ; la gomme efface. Deux doigts déplacent la partition, et « Verrouiller le zoom », dans sa barre, ne laisse que déplacer. Touchez une note écrite pour lui appliquer les boutons et les palettes. Si le doigt déplace seulement la partition, activez « Dessiner avec le doigt » dans les options de la barre. C’est un essai : une note peut être fausse.@dessiner les notes;dessiner une liaison;dessiner un dièse;dessiner un silence;dessiner avec le stylet;écrire avec le stylet;écrire à la main;écrire les notes à la main;stylet;stylo de la tablette;apple pencil;s pen;écriture manuscrite;écriture à la main;gribouiller les notes;reconnaître ce que je dessine;à main levée;dessiner la mesure;effacer ce que j’ai dessiné;gomme du stylet;par mesure;convertir par mesure;dessiner le chiffrage de mesure;gomme;verrouiller le zoom;déverrouiller le zoom;bloquer le zoom;déplacer sans zoomer;aller sur le côté sans zoomer;ça zoome sans arrêt;déplacer la partition avec deux doigts;ce que font les doigts;dessiner avec le doigt;le doigt ne dessine pas;redessiner avec le doigt;poser la main sur l’écran;gaucher;ce que l’on peut dessiner
b-duracao@Choisit la figure de la note : ronde, blanche, noire, croche et les plus petites.@durée de la note;ronde;blanche;noire;croche;double croche;triple croche;quadruple croche;carrée;figure de note;valeur de la note
b-bequadro@Annule le dièse ou le bémol de la note.@bécarre;mettre un bécarre;note naturelle;annuler le dièse;annuler le bémol;enlever le dièse
b-dobrados@Monte ou baisse la note d'un ton entier.@double dièse;double bémol;deux dièses sur la note;deux bémols sur la note
b-vozes@Écrit des rythmes différents sur la même portée : voix 1 à 4.@voix;voix 1;voix 2;voix 3;voix 4;deuxième voix;deux voix sur la même portée
b-inverter@Passe la hampe, la liaison ou le signe de l'autre côté.@changer de sens;inverser la direction;retourner la hampe;hampe vers le haut;hampe vers le bas;retourner la liaison;queue de la note à l'envers
b-modos@Choisit comment les notes entrent : par le nom, par la durée, seulement le rythme, en changeant les hauteurs ou en temps réel.@modes de saisie;saisie par la durée;saisie par le nom des notes;seulement le rythme;changer seulement les hauteurs;temps réel
b-loop@Joue le même passage sans s'arrêter.@lecture en boucle;boucle;loop;jouer en boucle;répéter un passage à l'écoute;repères de boucle
b-rebobinar@Ramène la lecture au début.@rembobiner;revenir au début de la lecture;jouer depuis le début;aller au début
b-velocidade@Joue plus lentement ou plus vite, sans changer le tempo écrit.@vitesse;vitesse de lecture;jouer plus lentement;jouer plus vite;écouter plus lentement;ralentir l'écoute;ralentir l'écoute sans désaccorder
b-contagem@Donne une mesure de clics avant que la musique commence.@décompte;compte à rebours;compter avant de jouer;mesure pour rien;précompte
b-midi@Écrit les notes que vous jouez sur un clavier relié à l'ordinateur.@clavier midi;entrée midi;brancher un clavier;clavier maître;brancher le piano numérique
b-ajustes-tocar@Choisit ce qui sonne : reprises, accords et le son pendant l'édition.@paramètres de lecture;jouer les reprises;jouer les accords chiffrés;son pendant l'édition;entendre pendant l'édition;les reprises ne sont pas jouées
k-mover@Monte ou baisse la note choisie : d'un demi-ton ou, avec Ctrl, d'une octave.@monter la note;baisser la note;déplacer la note;une octave plus haut;une octave plus bas;changer la hauteur de la note
k-dobrar@Réduit de moitié ou double la durée des notes choisies.@doubler la durée;moitié de la durée;notes plus longues;notes plus courtes
k-ocultar@Masque sur le papier ce qui est sélectionné, sans l'effacer. Sur l'ordinateur, la touche V.@masquer;cacher;rendre invisible;masquer le silence;masquer un élément;cacher une note;note invisible
k-repetir@Copie le passage choisi et le colle juste après.@répéter la sélection;répéter la mesure;dupliquer le passage;répéter ce qui est sélectionné
k-pauta@Passe les notes sur la portée du dessus ou du dessous, avec la même ligature.@déplacer à la portée supérieure;déplacer à la portée inférieure;notes entre les deux portées;croiser les mains
k-navegar@Se déplace dans la partition : page, début et fin.@page suivante;page précédente;première page;dernière page;aller à la fin;aller au début;retourner au début
p-quebra@Passe la musique à la ligne ou à la page suivante à partir de cette mesure.@saut de système;saut de ligne;retour à la ligne;saut de page;saut de section;passer à la ligne;passer à une autre page
p-travar@Garde les mesures sur la même ligne, ou en passe une à la ligne voisine. Sélectionnez d'abord les mesures.@verrouiller le système;fixer la ligne;créer un système à partir de la sélection;déplacer la mesure vers le système suivant;déplacer la mesure vers le système précédent
p-acidentes@Contient toutes les altérations. Celles de quart de ton, les parenthèses et les crochets sont dans le bouton Plus de la palette.@altérations;altération;altération accidentelle;altération de précaution;altération de courtoisie;altération entre parenthèses;quart de ton;microton
p-andamento@Fait accélérer ou ralentir la musique peu à peu, ou revenir au tempo : rit., accel., a tempo.@ritardando;rallentando;accelerando;rit;rall;accel;a tempo;tempo primo;ralentir peu à peu;accélérer peu à peu;modulation métrique
p-tecnica@Écrit la manière de jouer : pizz., arco, con sordino.@pizzicato;pizz;revenir à l'archet;arco;sourdine;con sordino;col legno;sul ponticello;mode de jeu
p-altura@Met deux octaves au-dessus ou en dessous, et l'ambitus : la note la plus grave et la plus aiguë.@15ma;deux octaves au-dessus;deux octaves en dessous;22ma;ambitus;tessiture;étendue;note la plus grave et la plus aiguë
p-digitacoes@Met le numéro de la corde et les doigts de la guitare : p, i, m, a.@numéro de corde;corde;corde dans un cercle;p i m a;doigts de la main droite à la guitare;position du pouce
p-cabecas@Change le dessin de la tête de la note : croix, losange, triangle.@tête de note;têtes de note;note en croix;note en losange;forme de la note
p-ornamentos@Met le trille, le mordant et le gruppetto.@ornements;ornement;trille;mordant;gruppetto;ornement sur la note
p-acordeao@Met les registres et les signes de l'accordéon.@accordéon;registre d'accordéon;bandonéon;concertina
p-colchetes@Relie les portées à gauche avec une accolade ou un crochet.@crochets;accolade;accolade du piano;relier les portées;grouper les portées;crochet à gauche
p-fermata@Tient la note ou le silence plus longtemps que ce qui est écrit.@point d'orgue;fermata;point d'arrêt;mettre un point d'orgue;tenir la note sans compter;s'arrêter sur la note
p-respiracao@Marque où respirer ou couper le son : virgule et césure.@respiration;respirations;virgule de respiration;césure;où respirer
p-arpejo@Met l'arpège de l'accord et le glissando entre les notes.@arpège;glissando;portamento;accord arpégé;glisser d'une note à l'autre
p-ornamentais@Met de petites notes avant ou après la note : acciaccatura, appoggiature.@fioritures;appoggiature;acciaccatura;petite note avant la note;petites notes;notes d'agrément
p-tremolo@Répète la note très vite, ou alterne deux notes.@trémolo;roulement;petits traits sur la hampe
p-harpa@Met le diagramme des pédales de la harpe.@harpe;pédales de la harpe;diagramme des pédales
p-violao@Met bend, barré, palm mute, vibrato et d'autres signes de cordes.@signes de guitare;bend;barré;capodastre;capo;vibrato au levier;hammer-on;pull-off;palm mute;tiré de corde
p-gaita@Met les ornements de la cornemuse.@cornemuse;cornemuse écossaise;biniou;ornements de cornemuse
p-sinos@Met les signes des cloches à main.@cloches à main;clochettes;handbells
p-barra-ligacao@Relie ou sépare les croches et les notes plus courtes.@ligature;ligatures;barre des croches;relier les croches;joindre les croches;séparer les croches;sans ligature;couper la ligature
p-pedal@Marque où appuyer et relâcher la pédale du piano.@pédale;pédale du piano;ped;relâcher la pédale;astérisque de la pédale
p-linhas@Contient les lignes qui couvrent un passage : trille, texte, laisser vibrer, vibrato.@lignes;ligne de trille;ligne de texte;ligne pointillée;laisser vibrer;vibrato
p-adicionar@Montre les palettes qui ne sont pas encore dans le panneau, crée la vôtre et cherche un signe.@ajouter des palettes;plus de palettes;créer une palette;palette personnalisée;rechercher dans les palettes
d-pauta@Change la portée : nombre de lignes, tablature, taille, nom de l'instrument.@propriétés de la portée;tablature;tab;portée plus petite;lignes de la portée;nom de l'instrument;type de portée
d-compasso@Change la durée réelle de la mesure, comme pour l'anacrouse, et la façon de la compter.@propriétés de la mesure;anacrouse;levée;mesure incomplète;mesure irrégulière;durée de la mesure;ne pas compter la mesure;mesure plus courte
d-imagem@Met une image dans un cadre. S'il n'y a pas de cadre, créez-en un dans Ajouter > Cadres.@image;mettre une image;photo dans la partition;logo;dessin
d-trocar@Remplace l'instrument de toute la portée par un autre.@changer d'instrument;remplacer l'instrument;remplacer un instrument;échanger l'instrument
d-som-acordes@Choisit avec quel instrument sonnent les symboles d'accord : piano, orgue, guitare, le même que la portée ou un autre. Aussi dans les Propriétés du symbole d'accord et dans le Mélangeur.@son des accords;instrument des accords;changer l'instrument des accords;changer le son des accords;accords à l'orgue;accords avec un son d'orgue;accords avec un autre son;grilles avec un autre son;accords à la guitare;jouer les accords avec un autre instrument;les accords sonnent comme un piano;timbre des accords
d-kit@Choisit la ligne, la tête et la touche de chaque élément de la percussion.@personnaliser le set;modifier la batterie;plan de la batterie;ligne de chaque tambour;charger une batterie
d-cordas@Change l'accord des cordes de la guitare ou de la basse.@accord des cordes;accordage;accordage de la guitare;accord ouvert;open tuning;modifier les cordes
s-pautas-vazias@Masque les portées des instruments qui ne jouent pas dans ce système. Apparaît sans rien de sélectionné.@masquer les portées vides;cacher les portées vides;portées sans notes;cacher l'instrument qui ne joue pas
s-espera@Réunit plusieurs mesures de silence en une seule, avec le nombre au-dessus.@pauses multimesures;mesures à compter;silences de plusieurs mesures;réunir les silences;mesures de silence
s-numeros@Montre le numéro des mesures, sur toutes ou seulement au début des lignes, et choisit où il apparaît. Dans une partition convertie, « Numéroter toutes les mesures » est en dessous ; sur un téléphone, après les autres messages.@numéros de mesure;numéro de mesure;numéroter les mesures;numérotation des mesures;numéroter toutes les mesures;numéro sur toutes les mesures;un numéro sur chaque mesure;compter les mesures
b-movimentos@Numérote les mesures de chaque mouvement à partir de 1, au lieu de compter la partition du début à la fin. Il faut plus d’un mouvement : là où un autre commence, mettez un Saut de section. Dans une partition convertie, le même choix est en dessous.@numéroter par mouvement;numéroter les mesures par mouvement;mesures par mouvement;recommencer la numérotation;réinitialiser les numéros de mesure;repartir de 1 à chaque mouvement;chaque mouvement commence à la mesure 1;numérotation par mouvement
s-cabecalho@Écrit en haut et en bas de toutes les pages : numéro de page, titre, droits.@en-tête;pied de page;numéro de page;texte sur toutes les pages;droits d'auteur en bas
s-swing@Fait sonner les croches avec du swing.@swing;croches swing;swing jazz;jazz;ternaire
s-fonte@Change le dessin des notes et des lettres de la partition.@police musicale;police de la partition;police de caractères;typographie;dessin des notes;changer la police
s-nomes@Montre, masque ou abrège les noms des instruments à gauche de la portée.@noms des instruments;masquer le nom de l'instrument;noms à gauche de la portée;abréger les noms
t-formatar@Change l'écriture du texte que vous êtes en train d'écrire : gras, italique, taille et police.@gras;italique;souligné;taille des lettres;police du texte;exposant;indice
t-especiais@Met des symboles de musique dans un texte.@caractères spéciaux;symbole dans le texte;note dans le texte;dièse dans le texte
t-estrofe@Commence le deuxième couplet des paroles, sous le premier.@deuxième couplet;deuxième strophe;plusieurs couplets;ajouter un couplet;troisième couplet
t-melisma@Sépare les syllabes par un tiret et étire une syllabe sur plusieurs notes avec la ligne.@mélisme;tiret dans les paroles;séparer les syllabes;ligne d'extension;syllabe sur plusieurs notes
t-espaco@Met une espace dans la syllabe, sans passer à la note suivante : Ctrl+Espace, ou Option+Espace sur Mac. L'espace seule passe à la note suivante ; Maj+Espace revient à la précédente.@espace dans les paroles;espace dans la syllabe;espace sans avancer;deux mots sur la même note;deux syllabes sur la même note;élision
pr-cor@Change la couleur de ce qui est sélectionné.@couleur;colorier;changer la couleur;note en couleur;colorer;couleur de la note
pr-pequena@Rend la note plus petite, comme pour les notes repères.@petite note;petite taille;note plus petite;petite tête de note;réplique
f-idioma@Change la langue de Melodraft.@langue;changer la langue;mettre en français;language
f-atalhos@Montre et change les touches de chaque fonction.@raccourcis;raccourcis clavier;touches rapides;changer un raccourci
f-aparencia@Change le thème clair ou sombre, les couleurs et la taille des lettres de l'application.@thème;thème sombre;mode sombre;mode nuit;contraste élevé;apparence de l'application
f-autosave@Garde toute seule sur cet appareil, à intervalles de quelques minutes, une copie de ce qui n’est pas encore enregistré.@enregistrement automatique;enregistrer automatiquement;sauvegarde automatique;enregistrer tout seul
a-novidades@Dit ce qui a changé dans Melodraft à chaque version.@nouveautés;ce qui a changé;quoi de neuf;nouvelle version;version de l’application;historique des versions;mises à jour
a-vitrine@Ouvre, dans un autre onglet, la page où musiciens, professeurs, groupes, écoles et luthiers publient leur propre profil. Seul celui qui publie crée un compte.@vitrine;faire connaître mon travail;faire connaître mon groupe;publier mon profil;trouver un professeur de musique;trouver des musiciens
a-apoiar@Aide à garder Melodraft en ligne, avec le montant que vous voulez.@soutenir;faire un don;don;contribuer
a-original@Montre la photo ou le PDF converti à côté de la partition.@original;voir la photo d'origine;comparer avec le pdf;photo à côté
a-conferir@Liste les mesures que la conversion a peut-être mal lues.@vérifier;erreurs de la conversion;mesures douteuses;notes douteuses
a-gravar-aba@Enregistre le son d'un onglet du navigateur et écrit la partition. Seulement dans Chrome et Edge sur ordinateur. Peut se tromper sur quelques notes.@enregistrer le son d'un onglet;son du navigateur;enregistrer le son d'une vidéo
a-instalar@Met Melodraft comme application sur l'appareil.@installer;installer l'appli;application;icône à l'écran;utiliser sans internet
`;

/** English = French, for the names and the steps that are not in the menus. "Palettes>Layout" is that step only under Palettes */
const NAMES = `
Palettes=Palettes
Clefs=Clefs
Key signatures=Armures
Time signatures=Indications de mesure
Repeats & jumps=Reprises et sauts
Barlines=Barres de mesure
Articulations=Articulations
Note bar=Barre des notes
Draw=Dessiner
Draw with the pen=Dessiner avec le stylet
Sharp=Dièse
Flat=Bémol
Rest=Silence
Augmentation dot=Pointée
Tie=Liaison de prolongation
Top bar=Barre du haut
Play=Lecture
Metronome=Métronome
Edit=Édition
Paste half duration or Paste double duration=Collage demi durée ou Collage double durée
Paste at half or double length=Coller à la moitié ou au double de la durée
Right-click a note=Clic droit sur la note
Select=Sélectionner
Hold a finger on the note=Garder le doigt sur la note
Select similar=Sélectionner les semblables
Similar=Similaire
Similar on this staff=Similaire sur cette portée
More…=Plus…
View=Affichage
Toolbars=Barre d'outils
Show=Afficher
Show what is not printed=Afficher ce qui n'est pas imprimé
Bottom bar=Barre du bas
Page view=Affichage par page
☰=☰
View mode=Mode d'affichage
Continuous view (horizontal)=Affichage continu (horizontal)
Continuous view (vertical)=Affichage continu (vertical)
Zoom=Zoom
Pinch the score with two fingers=Deux doigts sur la partition, en les écartant ou en les rapprochant
Zoom in=Augmenter le zoom
Zoom out=Diminuer le zoom
Page width=Largeur de page
Whole page=Page entière
Two pages=Deux pages
Concert pitch=Tonalité réelle
Add=Ajouter
Notes=Notes
Intervals=Intervalles
Tuplets=Divisions irrégulières
Measures=Mesures
Frames=Cadres
Stretch=Étirements
C to B=C à B
Notes by letter=Notes par leur lettre
Add C to chord=Ajouter un Do à l'accord
Add to chord=Ajouter à l’accord
Format=Format
Reset shapes and positions=Réinitialiser les formes et les positions
Reset=Réinitialiser
Load style… or Save style…=Charger un style… ou Enregistrer le style…
Load or save style=Charger ou enregistrer un style
Tools=Outils
Voices=Voix
Exchange voices=Échanger les voix
Fill with slashes=Remplir avec des slashs
Slash notation=Barres de rythme
Enharmonic spelling=Écriture des notes enharmoniques
Duration=Durée
Note duration=Durée de la note
Whole note=Ronde
Half note=Blanche
Quarter note=Noire
Eighth note=Croche
16th note=Double-croche
32nd note=Triple-croche
64th note=Quadruple-croche
Double whole note=Carrée
Customize toolbar=Personnaliser la barre d'outils
Longa=Longue
Natural=Bécarre
Double sharp and double flat=Double dièse et double bémol
Double sharp=Double dièse
Double flat=Double bémol
Voice 1=Voix 1
Voice 2=Voix 2
Voice 3=Voix 3
Voice 4=Voix 4
Flip direction=Changer de sens
Input by note name or Input by duration=Saisie par le nom des notes ou Saisie par la durée
Input modes=Modes de saisie
Input by note name=Saisie par le nom des notes
Input by duration=Saisie par la durée
Rhythm only (not pitch)=Rythme (Sans hauteur)
Re-pitch existing notes=Hauteur des notes existantes
Real-time (metronome)=Temps réel (métronome)
Real-time (foot pedal)=Temps réel (pédale)
Insert=Insérer
Loop playback=Lecture en boucle
Set loop marker left=Définir le repère de boucle de gauche
Playback settings=Paramètres de lecture
Set loop marker right=Définir le repère de boucle de droite
Rewind=Aller au début
Tempo and playback speed=Tempo et vitesse de lecture
Playback speed=Vitesse de lecture
Enable count-in when playing=Activer le décompte pendant la lecture
Count-in=Décompte
Enable MIDI input=Activer l'entrée MIDI
MIDI keyboard=Clavier MIDI
Audio & MIDI=Audio et MIDI
Preferences…=Préférences…
Written pitch=Tonalité écrite
MIDI input pitch=Hauteur de la note de l'entrée MIDI
Sounding pitch=Tonalité réelle
Play repeats=Jouer les reprises
Play chord symbols=Jouer les symboles d'accord
Hear playback when editing=Jouer les notes pendant l'édition
Pan score automatically=Suivre la partition automatiquement
Keyboard=Clavier
↑ and ↓ arrows=Flèches ↑ et ↓
Arrows=Flèches
Move the note up or down=Monter ou baisser la note
Up=Vers le haut
Down=Vers le bas
Up octave=Monter d'une octave
Down octave=Descendre d'une octave
Q or W=Q ou W
Double or halve the duration=Doubler ou réduire la durée
Double duration=Durée double
Halve duration=Réduire la durée de moitié
Properties=Propriétés
General=Général
Visible=Visible
Hide=Masquer
R=R
Copy and then Paste=Copier puis Coller
Repeat selection=Répéter la sélection
Ctrl+Shift+↑ or ↓=Ctrl+Shift+↑ ou ↓
Cut and then Paste=Couper puis Coller
Move to another staff=Déplacer sur une autre portée
Move to staff above=Déplacer à la portée supérieure
Move to staff below=Déplacer à la portée inférieure
Home, End, Page Up and Page Down=Début, Fin, Page préc. et Page suiv.
Drag the score with a finger=Faire glisser la partition avec le doigt
Move through the pages=Parcourir les pages
Layout=Disposition
Palettes>Layout=Mise en page
Line and page breaks=Sauts de ligne et de page
System break=Saut de système
Page break=Saut de page
Section break=Saut de section
Move to system=Déplacer vers le système
Keep measures on a line=Garder les mesures sur la ligne
Move measure(s) to previous system=Déplacer les mesures vers le système précédent
Move measure(s) to next system=Déplacer les mesures vers le système suivant
Lock selected system=Verrouiller le système sélectionné
Create system from selection=Créer un système à partir de la sélection
Accidentals=Altérations
Add parentheses to element=Ajouter des parenthèses à l'élément
More=Plus
Add brackets to accidental=Ajouter des crochets à l'altération
Tempo=Tempo
rit., accel. and a tempo=rit., accel. et a tempo
rit.=rit.
rall.=rallentando.
accel.=accelerando.
a tempo=a tempo
Metric modulation=Modulation métrique
Text=Texte
Pizzicato, arco and mute=Pizzicato, arco et sourdine
Pizzicato=Pizzicato
Arco=Arco
With a mute=Avec sourdine
Pitch=Hauteur
Two octaves and ambitus=Deux octaves et ambitus
15ma alta=15ma alta
15ma bassa=15ma bassa
Ambitus=Ambitus
Add palettes=Ajouter des palettes
Fingerings=Doigtés
String number and guitar fingers=Numéro de corde et doigts de la guitare
String number=Numéro de corde
Noteheads=Têtes de note
Ornaments=Ornements
Accordion=Accordéon
Brackets=Crochets
Breaths & pauses=Respirations et pauses
Fermata=Point d'orgue
Short fermata=Point d'orgue court
Long fermata=Point d'orgue long
Arpeggios & glissandos=Arpèges et glissandos
Grace notes=Fioritures
Tremolos=Trémolos
Harp=Harpe
Guitar=Guitare
Standard bend=Bend standard
Pre-bend=Pré-bend
Grace note bend=Bend des fioritures
Slight bend=Bend léger
Dive=Dive
Dip=Dip
Scoop=Scoop
Capo=Capodastre
Barré line=Ligne de barré
Palm mute=Palm mute
Bagpipe embellishments=Ornements pour cornemuse
Handbells=Cloches à main
Beam properties=Propriétés des ligatures
Beams=Ligatures
Auto beam=Ligature automatique
No beam=Note seule sans ligature
Join beams=Joindre les ligatures
Break beam left=Supprimer la ligature à gauche de la note
Piano pedal=Pédale du piano
Pedal (with ped and line)=Pédale (avec signe PED et ligne)
Pedal (with ped and asterisk)=Pédale (avec signe PED et astérisque)
Pedal (straight hooks)=Pédale (crochets droits)
Lines=Lignes
Create custom palette=Créer une palette personnalisée
Search palettes=Rechercher dans les palettes
Right-click a measure=Clic droit sur la mesure
Staff/Part properties…=Propriétés de la Portée / Partie…
Hold a finger on the measure=Garder le doigt sur la mesure
Staff properties=Propriétés de la portée
Measure properties…=Propriétés de la mesure…
Measure properties=Propriétés de la mesure
Right-click a frame=Clic droit sur un cadre
Image=Image
Hold a finger on a frame=Garder le doigt sur un cadre
The instrument's cog=Roue dentée de l'instrument
Sound of the chords=Son des accords
Replace instrument=Changer d'instrument
Right-click a percussion measure=Clic droit sur une mesure de percussion
Customize kit…=Personnaliser le set…
Hold a finger on a percussion measure=Garder le doigt sur une mesure de percussion
Customize kit=Personnaliser le set
String tunings=Accord des cordes
Score appearance=Apparence de la partition
Automatically hide all empty staves=Masquer automatiquement toutes les portées vides
Hide empty staves=Masquer les portées vides
Style=Style
Rests=Silences et Pauses multimesures
Multimeasure rests=Pauses multimesures
Measure numbers=Numéros de mesure
Header & footer=En-tête et Pied de page
Score=Partition
Swing settings=Paramètres du swing
Swing=Swing
Score font=Police de la partition
Instrument names=Noms des instruments
Text bar=Barre de texte
Bold, italic, size=Gras, italique, taille
Bold, italic and size=Gras, italique et taille
Bold face=Caractère gras
Italic=Italique
Underline=Souligné
Strikethrough=Barré
Subscript=Indice
Superscript=Exposant
Insert special characters…=Insérer des caractères spéciaux…
Special characters=Caractères spéciaux
While writing lyrics=En écrivant les paroles
Enter=Entrée
Second verse=Deuxième couplet
Hyphen or underscore=Tiret ou tiret bas
Lyrics hyphen and line=Tiret et ligne des paroles
Space in syllable=Espace dans la syllabe
Appearance=Apparence
Color=Couleur
Cue size=Petite taille
Language=Langue
Shortcuts=Raccourcis
Keyboard shortcuts=Raccourcis clavier
App appearance=Apparence de l'application
Save & publish=Enregistrer et publier
Auto save=Enregistrement automatique
Help=Aide
Home=Accueil
What’s new=Nouveautés
Number measures by movement=Numéroter les mesures par mouvement
Support us=Soutenir
Vitrine, the musicians’ page=Vitrine des musiciens
Vitrine=Vitrine
Support Melodraft=Soutenez Melodraft
Side bar (at the bottom on a phone)=Barre latérale (en bas, sur le téléphone)
Original=Original
Open from the cloud…=Ouvrir depuis le cloud…
How it works=Comment ça marche
Google Drive and OneDrive: how it works=Google Drive et OneDrive : comment ça marche
Original beside the score=Original à côté
Review=Vérifier
Review the conversion=Vérifier la conversion
File=Fichier
Convert file…=Convert file…
Record a tab=Enregistrer un onglet
Browser menu=Menu du navigateur
Install Melodraft=Installer Melodraft
`;

const set = (text: string) => new Set(text.split(' '));

const french: AskOther = {
  says: SAYS,
  names: NAMES,
  // (words without their accents, as askFold.ts leaves them)
  words: {
    empty: set(
      'a au aux avec ce ces cet cette ca d dans de des du en est et il elle ils elles on j je l la le les leur leurs lui m ma me mes moi mon n ne nos notre nous ou par pas pour qu que quel quelle quelles quels qui s sa se ses si son sont sur t ta te tes toi ton tu un une vos votre vous y ' +
        'veux voudrais voudrait aimerais besoin faut faudrait comment faire fais fait faites peux peut pouvoir puis possible avoir ai as ont trouve trouver etre soit ete deja plus tres bien juste ' +
        'mettre mets met mette mettez poser placer ajouter ajoute rajouter inserer insere ecrire ecris utiliser utilise ' +
        'ici la cela ceci chose truc stp svp plait aide aidez aider dis dites dois doit quoi quand veut manque va vais aller indiquer marquer marque',
    ),
    around: set(
      'note notes partition partitions chanson musique morceau piece oeuvre piano guitare violon flute clavier eleve eleves enfant enfants main droite gauche',
    ),
    deletes: /^(effac|supprim|enlev|retir|vir(er|e)$|gomm|jet(er|te)$|ot(er|e)$)/,
    stem: (word) =>
      word.length < 4
        ? word
        : word
            .replace(/(issements?|issement)$/, '')
            .replace(/(ations?|itions?)$/, '')
            .replace(/eaux$/, 'eau')
            .replace(/aux$/, 'al')
            .replace(/([a-z])[sx]$/, '$1')
            .replace(/(erai[ts]?|erait|aient|ait|ais|ant|ent|ez|er|ir|ee|e)$/, '')
            .replace(/(.)\1$/, '$1') || word,
  },
  texts: {
    title: 'Que faire dans Melodraft ?',
    clear: 'Effacer',
    close: 'Fermer',
    begin: 'Trouvez une fonction de Melodraft',
    beginHint: 'Écrivez à votre façon ce que vous voulez faire, même sans connaître le nom exact. Ce n’est pas une recherche sur Internet : ici, vous ne trouvez que des fonctions de Melodraft.',
    examples: ['c’est trop haut pour ma voix', 'le piano couvre la voix', 'chaque musicien avec sa feuille', 'chaque do d’une couleur pour les élèves', 'je veux noter les doigts', 'effacer une mesure'],
    menuCalls: (text) => `C’est ainsi que le menu appelle « ${text} ».`,
    menuSame: 'Vous connaissez déjà le nom qui est dans le menu.',
    menuName: 'Voici le nom qui est dans le menu.',
    which: 'Lequel voulez-vous ?',
    seeAll: (name) => `Voir tout de ${name}`,
    where: 'Où c’est',
    whereMenu: 'Où c’est : commencez dans',
    menuButton: 'Menu',
    pencil: 'Crayon (en haut)',
    more: 'Plus',
    useNow: 'Utiliser maintenant',
    openPalette: 'Ouvrir la palette',
    openPanel: 'Ouvrir le panneau',
    open: 'Ouvrir',
    showInMenu: 'Montrer dans le menu',
    needScore: 'Pour l’utiliser, ouvrez d’abord une partition.',
    needSelection: 'Pour l’utiliser, sélectionnez d’abord l’endroit dans la partition.',
    notNow: (why) => `Impossible pour l’instant : ${why}`,
    not: 'Ce n’était pas ça ?',
    themesTitle: 'Choisissez un thème',
    themesHint: 'Les fonctions sont rangées selon ce qu’elles font.',
    maybe: 'C’est peut-être l’une de celles-ci',
    maybeOne: 'C’est bien ça ?',
    maybeHint: (text) => `« ${text} » correspond à plusieurs fonctions. Laquelle voulez-vous ?`,
    maybeOneHint: (text) => `Je ne suis pas sûr d’avoir bien compris « ${text} ».`,
    maybeModel: 'Je ne sais pas bien ce que vous vouliez dire. Est-ce l’une de ces fonctions de Melodraft ?',
    near: 'Le plus proche dans Melodraft',
    nearHint: 'Je ne sais pas si c’est ça. Ici, il n’y a que des fonctions de Melodraft : les questions sur d’autres sujets n’ont pas de réponse.',
    deleting: 'Pour effacer, sélectionnez l’élément dans la partition et utilisez Supprimer.',
    none: 'Aucune de celles-ci',
    back: 'Revenir aux choix',
    backThemes: 'Revenir aux thèmes',
    cannot: 'Melodraft ne fait pas cela',
    canInstead: 'Ce que vous pouvez faire',
    unknown: 'Je n’ai pas trouvé cela dans Melodraft',
    unknownHint: (text) => `Ici, on ne trouve que des fonctions de Melodraft, et aucune ne correspond à « ${text} ». Essayez avec d’autres mots, ou choisissez un thème.`,
    saidSure: (name) => `Trouvé : ${name}.`,
    saidMaybe: (n) => `${n} choix.`,
    modelReady: 'Ici, c’est une IA qui répond.',
    modelReadyMore: 'Elle ne connaît que les fonctions de Melodraft et peut se tromper. Elle fonctionne sur cet appareil : rien de ce que vous écrivez ici n’est envoyé.',
    modelComing: (part) => (part ? `Téléchargement de l’IA (18 Mo, seulement la première fois) : ${part} %` : 'Ouverture de l’IA…'),
    modelComingMore: 'En attendant, un dictionnaire répond.',
    modelFailed: 'L’IA ne s’est pas ouverte cette fois.',
    modelFailedMore: 'Un dictionnaire répond. Rouvrez la recherche pour réessayer.',
    themes: {
      notas: 'Écrire des notes', texto: 'Texte, paroles et accords', sinais: 'Signes et expression', compassos: 'Mesures et tonalité', som: 'Son', tela: 'Écran et panneaux', trocar: 'Déplacer et corriger', app: 'Aide et réglages', pagina: 'Aspect de la page', arquivo: 'Ouvrir, enregistrer et imprimer',
    },
  },
};
export default french;
