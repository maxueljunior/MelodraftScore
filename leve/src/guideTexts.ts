// Item L11: the texts of the guide "Your first score" (guide.ts), in the app's seven languages; downloaded with the guide,
// only when it opens. The words in braces are the app's own names, put in by the guide in the app's language (the
// menus and buttons of MuseScore, as the screen shows them): {file}, {fileNew}, {new} (Home's button), {add},
// {measures}, {append}, {help}, {guide} (the Help item), {menu} (the phone's menu button), {save}, {export}, {next} and
// {done} (the New score dialog's), {yourScore} (its list), {score} (the Score area), {name} (the file saved), {mod}.
// Portuguese is passos.md's (item L11a, approved by the user on 2026-12-07); the others say the same.
import type { Lang } from './i18n';

export type StepId = 'new' | 'instrument' | 'info' | 'input' | 'notes' | 'durations' | 'pitch' | 'measures' | 'play' | 'save' | 'export';

/** A step's balloon: its title, its text (`touch`: on a touch screen), and "Do this" (`doTouch`), with a note below. */
export interface StepText {
  title: string;
  text: string;
  touch?: string;
  do: string;
  doTouch?: string;
  fine?: string;
}

export interface GuideText {
  welcome: { title: string; text: string[]; fine: string; skip: string; start: string; alt: string };
  steps: Record<StepId, StepText>;
  /** The marks of the steps that wait for two things */
  checks: { duration: string; rest: string; pitch: string; octave: string };
  /** The way back: the score left for Home, and the note input turned off in a step that needs it */
  toScore: StepText;
  toInput: StepText;
  end: { title: string; text: string; fine: string; finish: string };
  back: string;
  next: string;
  close: string;
  expand: string;
  collapse: string;
  waiting: string;
  done: string;
  /** "3 of 11" */
  of: string;
  /** What the screen reader hears at each step: "Step 3 of 11: title. text" */
  step: string;
  space: string;
}

const pt: GuideText = {
  welcome: {
    title: 'Sua primeira partitura',
    text: [
      'Em onze passos, uns cinco minutos: criar uma partitura, escrever notas e pausas, mudar a altura, acrescentar compassos, tocar, salvar e exportar em PDF.',
      'Você faz cada passo na tela de verdade, e o guia espera por você.',
    ],
    fine: 'Para abrir de novo: {help} > {guide}.',
    skip: 'Pular',
    start: 'Começar',
    alt: 'Um compasso de piano com quatro semínimas: C, D, E e F.',
  },
  steps: {
    new: {
      title: 'Crie a partitura',
      text: 'Comece uma partitura vazia. Pelo menu, é {file} > {fileNew}.',
      do: 'Clique em {new}.',
      doTouch: 'Toque em {new}.',
    },
    instrument: {
      title: 'Escolha o instrumento',
      text: 'Busque Piano, escolha na lista e aperte a seta para pô-lo em {yourScore}. Depois, {next}.',
      do: 'Piano em {yourScore}, e {next}.',
    },
    info: {
      title: 'Título, tom e compasso',
      text: 'Dê um título à partitura e escolha o tom e o compasso. Tudo isso dá para mudar depois.',
      do: 'Aperte {done}.',
      doTouch: 'Toque em {done}.',
      fine: 'O título vira o nome do arquivo.',
    },
    input: {
      title: 'Ligue a entrada de notas',
      text: 'As notas entram onde está o cursor azul, no primeiro compasso. Para escrever, ligue a entrada de notas.',
      do: 'Aperte N, ou clique no lápis.',
      doTouch: 'Toque no lápis.',
    },
    notes: {
      title: 'Escreva quatro notas',
      text: 'A semínima (5) já está escolhida. Cada letra põe uma nota no cursor, e o cursor anda.',
      touch: 'A semínima já está escolhida. Cada letra que você toca põe uma nota no cursor, e o cursor anda.',
      do: 'Digite C, D, E e F',
      doTouch: 'Toque em C, D, E e F',
      fine: 'Errou? {mod}+Z desfaz a última nota.',
    },
    durations: {
      title: 'Outras durações e a pausa',
      text: '0 põe uma pausa no cursor. Depois, escolha a colcheia (4) e escreva uma nota.',
      touch: 'Toque na pausa. Depois, toque na colcheia, na barra, e numa letra.',
      do: 'Uma pausa e outra duração',
      fine: 'As teclas 1 a 9 escolhem as durações.',
    },
    pitch: {
      title: 'Suba e desça a nota',
      text: 'As setas para cima e para baixo sobem e descem a última nota; com {mod}, uma oitava.',
      touch: 'As setas sobem e descem a última nota; as setas duplas, uma oitava.',
      do: 'Mude a nota e a oitava',
    },
    measures: {
      title: 'Acrescente compassos',
      text: '{add} > {measures} > {append} põe mais um compasso no fim da partitura.',
      do: 'Aperte {mod}+B, ou use o menu {add}.',
      doTouch: '{menu} > {add} > {measures} > {append}.',
    },
    play: {
      title: 'Toque',
      text: 'Esc sai da entrada de notas. Depois, ouça o que escreveu.',
      touch: 'Toque no lápis para sair da entrada de notas. Depois, ouça o que escreveu.',
      do: 'Aperte Espaço, ou o botão tocar.',
      doTouch: 'Toque no botão tocar.',
      fine: 'Na primeira vez o som é baixado (uns 10 MB).',
    },
    save: {
      title: 'Salve',
      text: 'Salve no seu aparelho. O arquivo .mscz abre aqui e no MuseScore Studio.',
      do: 'Aperte {mod}+S, ou {file} > {save}.',
      doTouch: '{menu} > {file} > {save}.',
    },
    export: {
      title: 'Exporte',
      text: 'Para imprimir ou mandar a alguém, exporte em PDF.',
      do: 'Clique em {export}, escolha PDF e {export}.',
      doTouch: 'Toque em {export}, escolha PDF e {export}.',
    },
  },
  checks: { duration: 'Outra duração', rest: 'Pausa', pitch: 'Nota', octave: 'Oitava' },
  toScore: {
    title: 'Volte à partitura',
    text: 'O guia continua na partitura que você criou.',
    do: 'Clique em {score}.',
    doTouch: 'Toque em {score}.',
  },
  toInput: {
    title: 'Ligue a entrada de notas',
    text: 'Este passo se faz com a entrada de notas ligada.',
    do: 'Aperte N, ou clique no lápis.',
    doTouch: 'Toque no lápis.',
  },
  end: {
    title: 'Pronto: sua primeira partitura',
    text: 'Você criou, escreveu, tocou, salvou e exportou. Ela está no seu aparelho como {name}, e abre aqui ou no MuseScore Studio.',
    fine: 'O guia volta quando quiser: {help} > {guide}.',
    finish: 'Concluir',
  },
  back: 'Voltar',
  next: 'Próximo',
  close: 'Fechar o guia',
  expand: 'Abrir o passo',
  collapse: 'Recolher o passo',
  waiting: 'Esperando…',
  done: 'Feito',
  of: '%1 de %2',
  step: 'Passo %1 de %2: %3',
  space: 'Espaço',
};

const en: GuideText = {
  welcome: {
    title: 'Your first score',
    text: [
      'Eleven steps, about five minutes: create a score, write notes and rests, change the pitch, add measures, play, save and export as PDF.',
      'You do each step on the real screen, and the guide waits for you.',
    ],
    fine: 'To open it again: {help} > {guide}.',
    skip: 'Skip',
    start: 'Start',
    alt: 'A piano measure with four quarter notes: C, D, E and F.',
  },
  steps: {
    new: {
      title: 'Create the score',
      text: 'Start an empty score. From the menu, it is {file} > {fileNew}.',
      do: 'Click {new}.',
      doTouch: 'Tap {new}.',
    },
    instrument: {
      title: 'Choose the instrument',
      text: 'Search for Piano, choose it in the list and press the arrow to put it in {yourScore}. Then, {next}.',
      do: 'Piano in {yourScore}, and {next}.',
    },
    info: {
      title: 'Title, key and time signature',
      text: 'Give the score a title and choose the key and the time signature. All of it can be changed later.',
      do: 'Press {done}.',
      doTouch: 'Tap {done}.',
      fine: 'The title becomes the file’s name.',
    },
    input: {
      title: 'Turn on note input',
      text: 'Notes go where the blue cursor is, in the first measure. To write, turn on note input.',
      do: 'Press N, or click the pencil.',
      doTouch: 'Tap the pencil.',
    },
    notes: {
      title: 'Write four notes',
      text: 'The quarter note (5) is already chosen. Each letter puts a note at the cursor, and the cursor moves on.',
      touch: 'The quarter note is already chosen. Each letter you tap puts a note at the cursor, and the cursor moves on.',
      do: 'Type C, D, E and F',
      doTouch: 'Tap C, D, E and F',
      fine: 'A mistake? {mod}+Z undoes the last note.',
    },
    durations: {
      title: 'Other durations and the rest',
      text: '0 puts a rest at the cursor. Then choose the eighth note (4) and write a note.',
      touch: 'Tap the rest. Then tap the eighth note on the toolbar, and a letter.',
      do: 'A rest and another duration',
      fine: 'The keys 1 to 9 choose the durations.',
    },
    pitch: {
      title: 'Move the note up and down',
      text: 'The up and down arrows raise and lower the last note; with {mod}, by an octave.',
      touch: 'The arrows raise and lower the last note; the double arrows, by an octave.',
      do: 'Change the note and the octave',
    },
    measures: {
      title: 'Add measures',
      text: '{add} > {measures} > {append} puts one more measure at the end of the score.',
      do: 'Press {mod}+B, or use the {add} menu.',
      doTouch: '{menu} > {add} > {measures} > {append}.',
    },
    play: {
      title: 'Play',
      text: 'Esc leaves note input. Then listen to what you wrote.',
      touch: 'Tap the pencil to leave note input. Then listen to what you wrote.',
      do: 'Press Space, or the play button.',
      doTouch: 'Tap the play button.',
      fine: 'The first time, the sound is downloaded (about 10 MB).',
    },
    save: {
      title: 'Save',
      text: 'Save it on your device. The .mscz file opens here and in MuseScore Studio.',
      do: 'Press {mod}+S, or {file} > {save}.',
      doTouch: '{menu} > {file} > {save}.',
    },
    export: {
      title: 'Export',
      text: 'To print it or send it to someone, export it as PDF.',
      do: 'Click {export}, choose PDF and {export}.',
      doTouch: 'Tap {export}, choose PDF and {export}.',
    },
  },
  checks: { duration: 'Another duration', rest: 'Rest', pitch: 'Note', octave: 'Octave' },
  toScore: {
    title: 'Back to the score',
    text: 'The guide goes on in the score you created.',
    do: 'Click {score}.',
    doTouch: 'Tap {score}.',
  },
  toInput: {
    title: 'Turn on note input',
    text: 'This step is done with note input on.',
    do: 'Press N, or click the pencil.',
    doTouch: 'Tap the pencil.',
  },
  end: {
    title: 'Done: your first score',
    text: 'You created, wrote, played, saved and exported. It is on your device as {name}, and it opens here or in MuseScore Studio.',
    fine: 'The guide comes back whenever you want: {help} > {guide}.',
    finish: 'Finish',
  },
  back: 'Back',
  next: 'Next',
  close: 'Close the guide',
  expand: 'Open the step',
  collapse: 'Fold the step',
  waiting: 'Waiting…',
  done: 'Done',
  of: '%1 of %2',
  step: 'Step %1 of %2: %3',
  space: 'Space',
};

const es: GuideText = {
  welcome: {
    title: 'Tu primera partitura',
    text: [
      'En once pasos, unos cinco minutos: crear una partitura, escribir notas y silencios, cambiar la altura, añadir compases, reproducir, guardar y exportar en PDF.',
      'Haces cada paso en la pantalla de verdad, y la guía te espera.',
    ],
    fine: 'Para abrirla de nuevo: {help} > {guide}.',
    skip: 'Omitir',
    start: 'Empezar',
    alt: 'Un compás de piano con cuatro negras: C, D, E y F.',
  },
  steps: {
    new: {
      title: 'Crea la partitura',
      text: 'Empieza una partitura vacía. Por el menú, es {file} > {fileNew}.',
      do: 'Haz clic en {new}.',
      doTouch: 'Toca {new}.',
    },
    instrument: {
      title: 'Elige el instrumento',
      text: 'Busca Piano, elígelo en la lista y pulsa la flecha para ponerlo en {yourScore}. Después, {next}.',
      do: 'Piano en {yourScore}, y {next}.',
    },
    info: {
      title: 'Título, tonalidad y compás',
      text: 'Ponle un título a la partitura y elige la tonalidad y el compás. Todo se puede cambiar después.',
      do: 'Pulsa {done}.',
      doTouch: 'Toca {done}.',
      fine: 'El título será el nombre del archivo.',
    },
    input: {
      title: 'Activa la introducción de notas',
      text: 'Las notas entran donde está el cursor azul, en el primer compás. Para escribir, activa la introducción de notas.',
      do: 'Pulsa N, o haz clic en el lápiz.',
      doTouch: 'Toca el lápiz.',
    },
    notes: {
      title: 'Escribe cuatro notas',
      text: 'La negra (5) ya está elegida. Cada letra pone una nota en el cursor, y el cursor avanza.',
      touch: 'La negra ya está elegida. Cada letra que tocas pone una nota en el cursor, y el cursor avanza.',
      do: 'Escribe C, D, E y F',
      doTouch: 'Toca C, D, E y F',
      fine: '¿Un error? {mod}+Z deshace la última nota.',
    },
    durations: {
      title: 'Otras duraciones y el silencio',
      text: '0 pone un silencio en el cursor. Después, elige la corchea (4) y escribe una nota.',
      touch: 'Toca el silencio. Después, toca la corchea en la barra y una letra.',
      do: 'Un silencio y otra duración',
      fine: 'Las teclas 1 a 9 eligen las duraciones.',
    },
    pitch: {
      title: 'Sube y baja la nota',
      text: 'Las flechas arriba y abajo suben y bajan la última nota; con {mod}, una octava.',
      touch: 'Las flechas suben y bajan la última nota; las flechas dobles, una octava.',
      do: 'Cambia la nota y la octava',
    },
    measures: {
      title: 'Añade compases',
      text: '{add} > {measures} > {append} pone un compás más al final de la partitura.',
      do: 'Pulsa {mod}+B, o usa el menú {add}.',
      doTouch: '{menu} > {add} > {measures} > {append}.',
    },
    play: {
      title: 'Reproduce',
      text: 'Esc sale de la introducción de notas. Después, escucha lo que escribiste.',
      touch: 'Toca el lápiz para salir de la introducción de notas. Después, escucha lo que escribiste.',
      do: 'Pulsa Espacio, o el botón de reproducir.',
      doTouch: 'Toca el botón de reproducir.',
      fine: 'La primera vez se descarga el sonido (unos 10 MB).',
    },
    save: {
      title: 'Guarda',
      text: 'Guárdala en tu dispositivo. El archivo .mscz se abre aquí y en MuseScore Studio.',
      do: 'Pulsa {mod}+S, o {file} > {save}.',
      doTouch: '{menu} > {file} > {save}.',
    },
    export: {
      title: 'Exporta',
      text: 'Para imprimirla o enviarla a alguien, expórtala en PDF.',
      do: 'Haz clic en {export}, elige PDF y {export}.',
      doTouch: 'Toca {export}, elige PDF y {export}.',
    },
  },
  checks: { duration: 'Otra duración', rest: 'Silencio', pitch: 'Nota', octave: 'Octava' },
  toScore: {
    title: 'Vuelve a la partitura',
    text: 'La guía sigue en la partitura que creaste.',
    do: 'Haz clic en {score}.',
    doTouch: 'Toca {score}.',
  },
  toInput: {
    title: 'Activa la introducción de notas',
    text: 'Este paso se hace con la introducción de notas activada.',
    do: 'Pulsa N, o haz clic en el lápiz.',
    doTouch: 'Toca el lápiz.',
  },
  end: {
    title: 'Listo: tu primera partitura',
    text: 'Creaste, escribiste, reprodujiste, guardaste y exportaste. Está en tu dispositivo como {name}, y se abre aquí o en MuseScore Studio.',
    fine: 'La guía vuelve cuando quieras: {help} > {guide}.',
    finish: 'Terminar',
  },
  back: 'Atrás',
  next: 'Siguiente',
  close: 'Cerrar la guía',
  expand: 'Abrir el paso',
  collapse: 'Plegar el paso',
  waiting: 'Esperando…',
  done: 'Hecho',
  of: '%1 de %2',
  step: 'Paso %1 de %2: %3',
  space: 'Espacio',
};

const fr: GuideText = {
  welcome: {
    title: 'Votre première partition',
    text: [
      'En onze étapes, environ cinq minutes : créer une partition, écrire des notes et des silences, changer la hauteur, ajouter des mesures, lire, enregistrer et exporter en PDF.',
      'Vous faites chaque étape sur le vrai écran, et le guide vous attend.',
    ],
    fine: 'Pour le rouvrir : {help} > {guide}.',
    skip: 'Passer',
    start: 'Commencer',
    alt: 'Une mesure de piano avec quatre noires : C, D, E et F.',
  },
  steps: {
    new: {
      title: 'Créez la partition',
      text: 'Commencez une partition vide. Par le menu, c’est {file} > {fileNew}.',
      do: 'Cliquez sur {new}.',
      doTouch: 'Touchez {new}.',
    },
    instrument: {
      title: 'Choisissez l’instrument',
      text: 'Cherchez Piano, choisissez-le dans la liste et appuyez sur la flèche pour le mettre dans {yourScore}. Ensuite, {next}.',
      do: 'Piano dans {yourScore}, puis {next}.',
    },
    info: {
      title: 'Titre, tonalité et métrique',
      text: 'Donnez un titre à la partition et choisissez la tonalité et la métrique. Tout cela peut changer plus tard.',
      do: 'Appuyez sur {done}.',
      doTouch: 'Touchez {done}.',
      fine: 'Le titre devient le nom du fichier.',
    },
    input: {
      title: 'Activez la saisie des notes',
      text: 'Les notes entrent là où est le curseur bleu, dans la première mesure. Pour écrire, activez la saisie des notes.',
      do: 'Appuyez sur N, ou cliquez sur le crayon.',
      doTouch: 'Touchez le crayon.',
    },
    notes: {
      title: 'Écrivez quatre notes',
      text: 'La noire (5) est déjà choisie. Chaque lettre met une note au curseur, et le curseur avance.',
      touch: 'La noire est déjà choisie. Chaque lettre que vous touchez met une note au curseur, et le curseur avance.',
      do: 'Tapez C, D, E et F',
      doTouch: 'Touchez C, D, E et F',
      fine: 'Une erreur ? {mod}+Z annule la dernière note.',
    },
    durations: {
      title: 'D’autres durées et le silence',
      text: '0 met un silence au curseur. Ensuite, choisissez la croche (4) et écrivez une note.',
      touch: 'Touchez le silence. Ensuite, touchez la croche dans la barre, puis une lettre.',
      do: 'Un silence et une autre durée',
      fine: 'Les touches 1 à 9 choisissent les durées.',
    },
    pitch: {
      title: 'Montez et descendez la note',
      text: 'Les flèches haut et bas montent et descendent la dernière note ; avec {mod}, d’une octave.',
      touch: 'Les flèches montent et descendent la dernière note ; les flèches doubles, d’une octave.',
      do: 'Changez la note et l’octave',
    },
    measures: {
      title: 'Ajoutez des mesures',
      text: '{add} > {measures} > {append} met une mesure de plus à la fin de la partition.',
      do: 'Appuyez sur {mod}+B, ou utilisez le menu {add}.',
      doTouch: '{menu} > {add} > {measures} > {append}.',
    },
    play: {
      title: 'Écoutez',
      text: 'Échap quitte la saisie des notes. Ensuite, écoutez ce que vous avez écrit.',
      touch: 'Touchez le crayon pour quitter la saisie des notes. Ensuite, écoutez ce que vous avez écrit.',
      do: 'Appuyez sur Espace, ou sur le bouton de lecture.',
      doTouch: 'Touchez le bouton de lecture.',
      fine: 'La première fois, le son est téléchargé (environ 10 Mo).',
    },
    save: {
      title: 'Enregistrez',
      text: 'Enregistrez-la sur votre appareil. Le fichier .mscz s’ouvre ici et dans MuseScore Studio.',
      do: 'Appuyez sur {mod}+S, ou {file} > {save}.',
      doTouch: '{menu} > {file} > {save}.',
    },
    export: {
      title: 'Exportez',
      text: 'Pour l’imprimer ou l’envoyer à quelqu’un, exportez-la en PDF.',
      do: 'Cliquez sur {export}, choisissez PDF puis {export}.',
      doTouch: 'Touchez {export}, choisissez PDF puis {export}.',
    },
  },
  checks: { duration: 'Autre durée', rest: 'Silence', pitch: 'Note', octave: 'Octave' },
  toScore: {
    title: 'Revenez à la partition',
    text: 'Le guide continue dans la partition que vous avez créée.',
    do: 'Cliquez sur {score}.',
    doTouch: 'Touchez {score}.',
  },
  toInput: {
    title: 'Activez la saisie des notes',
    text: 'Cette étape se fait avec la saisie des notes activée.',
    do: 'Appuyez sur N, ou cliquez sur le crayon.',
    doTouch: 'Touchez le crayon.',
  },
  end: {
    title: 'Fini : votre première partition',
    text: 'Vous avez créé, écrit, écouté, enregistré et exporté. Elle est sur votre appareil sous le nom {name}, et s’ouvre ici ou dans MuseScore Studio.',
    fine: 'Le guide revient quand vous voulez : {help} > {guide}.',
    finish: 'Terminer',
  },
  back: 'Retour',
  next: 'Suivant',
  close: 'Fermer le guide',
  expand: 'Ouvrir l’étape',
  collapse: 'Replier l’étape',
  waiting: 'En attente…',
  done: 'Fait',
  of: '%1 sur %2',
  step: 'Étape %1 sur %2 : %3',
  space: 'Espace',
};

const de: GuideText = {
  welcome: {
    title: 'Ihre erste Partitur',
    text: [
      'Elf Schritte, etwa fünf Minuten: eine Partitur erstellen, Noten und Pausen schreiben, die Tonhöhe ändern, Takte hinzufügen, abspielen, speichern und als PDF exportieren.',
      'Sie machen jeden Schritt auf dem echten Bildschirm, und der Leitfaden wartet auf Sie.',
    ],
    fine: 'Zum erneuten Öffnen: {help} > {guide}.',
    skip: 'Überspringen',
    start: 'Beginnen',
    alt: 'Ein Klaviertakt mit vier Viertelnoten: C, D, E und F.',
  },
  steps: {
    new: {
      title: 'Partitur erstellen',
      text: 'Beginnen Sie eine leere Partitur. Im Menü ist es {file} > {fileNew}.',
      do: 'Klicken Sie auf {new}.',
      doTouch: 'Tippen Sie auf {new}.',
    },
    instrument: {
      title: 'Instrument wählen',
      text: 'Suchen Sie Klavier, wählen Sie es in der Liste und drücken Sie den Pfeil, um es in {yourScore} zu setzen. Dann {next}.',
      do: 'Klavier in {yourScore}, dann {next}.',
    },
    info: {
      title: 'Titel, Tonart und Taktart',
      text: 'Geben Sie der Partitur einen Titel und wählen Sie Tonart und Taktart. Alles lässt sich später ändern.',
      do: 'Drücken Sie {done}.',
      doTouch: 'Tippen Sie auf {done}.',
      fine: 'Der Titel wird zum Dateinamen.',
    },
    input: {
      title: 'Noteneingabe einschalten',
      text: 'Die Noten kommen dorthin, wo der blaue Cursor steht, in den ersten Takt. Zum Schreiben schalten Sie die Noteneingabe ein.',
      do: 'Drücken Sie N, oder klicken Sie auf den Stift.',
      doTouch: 'Tippen Sie auf den Stift.',
    },
    notes: {
      title: 'Vier Noten schreiben',
      text: 'Die Viertelnote (5) ist schon gewählt. Jeder Buchstabe setzt eine Note an den Cursor, und der Cursor rückt weiter.',
      touch: 'Die Viertelnote ist schon gewählt. Jeder Buchstabe, den Sie tippen, setzt eine Note an den Cursor, und der Cursor rückt weiter.',
      do: 'Tippen Sie C, D, E und F',
      doTouch: 'Tippen Sie auf C, D, E und F',
      fine: 'Ein Fehler? {mod}+Z macht die letzte Note rückgängig.',
    },
    durations: {
      title: 'Andere Notenwerte und die Pause',
      text: '0 setzt eine Pause an den Cursor. Danach wählen Sie die Achtelnote (4) und schreiben eine Note.',
      touch: 'Tippen Sie auf die Pause. Danach tippen Sie auf die Achtelnote in der Leiste und auf einen Buchstaben.',
      do: 'Eine Pause und ein anderer Notenwert',
      fine: 'Die Tasten 1 bis 9 wählen die Notenwerte.',
    },
    pitch: {
      title: 'Note höher und tiefer',
      text: 'Die Pfeile nach oben und unten heben und senken die letzte Note; mit {mod} um eine Oktave.',
      touch: 'Die Pfeile heben und senken die letzte Note; die Doppelpfeile um eine Oktave.',
      do: 'Note und Oktave ändern',
    },
    measures: {
      title: 'Takte hinzufügen',
      text: '{add} > {measures} > {append} setzt einen Takt mehr ans Ende der Partitur.',
      do: 'Drücken Sie {mod}+B, oder nutzen Sie das Menü {add}.',
      doTouch: '{menu} > {add} > {measures} > {append}.',
    },
    play: {
      title: 'Abspielen',
      text: 'Esc beendet die Noteneingabe. Dann hören Sie, was Sie geschrieben haben.',
      touch: 'Tippen Sie auf den Stift, um die Noteneingabe zu beenden. Dann hören Sie, was Sie geschrieben haben.',
      do: 'Drücken Sie die Leertaste, oder die Wiedergabetaste.',
      doTouch: 'Tippen Sie auf die Wiedergabetaste.',
      fine: 'Beim ersten Mal wird der Klang geladen (etwa 10 MB).',
    },
    save: {
      title: 'Speichern',
      text: 'Speichern Sie sie auf Ihrem Gerät. Die .mscz-Datei öffnet sich hier und in MuseScore Studio.',
      do: 'Drücken Sie {mod}+S, oder {file} > {save}.',
      doTouch: '{menu} > {file} > {save}.',
    },
    export: {
      title: 'Exportieren',
      text: 'Zum Drucken oder Verschicken exportieren Sie sie als PDF.',
      do: 'Klicken Sie auf {export}, wählen Sie PDF und {export}.',
      doTouch: 'Tippen Sie auf {export}, wählen Sie PDF und {export}.',
    },
  },
  checks: { duration: 'Anderer Notenwert', rest: 'Pause', pitch: 'Note', octave: 'Oktave' },
  toScore: {
    title: 'Zurück zur Partitur',
    text: 'Der Leitfaden geht in der Partitur weiter, die Sie erstellt haben.',
    do: 'Klicken Sie auf {score}.',
    doTouch: 'Tippen Sie auf {score}.',
  },
  toInput: {
    title: 'Noteneingabe einschalten',
    text: 'Dieser Schritt geht mit eingeschalteter Noteneingabe.',
    do: 'Drücken Sie N, oder klicken Sie auf den Stift.',
    doTouch: 'Tippen Sie auf den Stift.',
  },
  end: {
    title: 'Fertig: Ihre erste Partitur',
    text: 'Sie haben erstellt, geschrieben, abgespielt, gespeichert und exportiert. Sie liegt auf Ihrem Gerät als {name} und öffnet sich hier oder in MuseScore Studio.',
    fine: 'Der Leitfaden kommt zurück, wann Sie wollen: {help} > {guide}.',
    finish: 'Abschließen',
  },
  back: 'Zurück',
  next: 'Weiter',
  close: 'Leitfaden schließen',
  expand: 'Schritt öffnen',
  collapse: 'Schritt einklappen',
  waiting: 'Wartet…',
  done: 'Erledigt',
  of: '%1 von %2',
  step: 'Schritt %1 von %2: %3',
  space: 'Leertaste',
};

const ja: GuideText = {
  welcome: {
    title: 'はじめての楽譜',
    text: [
      '11 のステップ、約 5 分：楽譜を作り、音符と休符を書き、音の高さを変え、小節を追加し、再生し、保存して PDF に書き出します。',
      'どのステップも実際の画面で行います。ガイドはあなたを待ちます。',
    ],
    fine: 'もう一度開くには：{help} > {guide}。',
    skip: 'スキップ',
    start: '始める',
    alt: '4 つの四分音符 C、D、E、F のピアノの小節。',
  },
  steps: {
    new: {
      title: '楽譜を作る',
      text: '空の楽譜を始めます。メニューでは {file} > {fileNew} です。',
      do: '{new} をクリック。',
      doTouch: '{new} をタップ。',
    },
    instrument: {
      title: '楽器を選ぶ',
      text: 'ピアノを検索し、リストで選んで矢印を押し、{yourScore} に入れます。次に {next}。',
      do: 'ピアノを {yourScore} に入れて {next}。',
    },
    info: {
      title: 'タイトル、調、拍子',
      text: '楽譜にタイトルを付け、調と拍子を選びます。どれも後で変えられます。',
      do: '{done} を押す。',
      doTouch: '{done} をタップ。',
      fine: 'タイトルがファイル名になります。',
    },
    input: {
      title: '音符入力をオンにする',
      text: '音符は最初の小節の青いカーソルの位置に入ります。書くには音符入力をオンにします。',
      do: 'N を押すか、鉛筆をクリック。',
      doTouch: '鉛筆をタップ。',
    },
    notes: {
      title: '4 つの音符を書く',
      text: '四分音符 (5) はもう選ばれています。文字キーごとにカーソルに音符が入り、カーソルが進みます。',
      touch: '四分音符はもう選ばれています。文字をタップするごとにカーソルに音符が入り、カーソルが進みます。',
      do: 'C、D、E、F を入力',
      doTouch: 'C、D、E、F をタップ',
      fine: '間違えたら {mod}+Z で最後の音符を取り消せます。',
    },
    durations: {
      title: 'ほかの音価と休符',
      text: '0 でカーソルに休符が入ります。次に八分音符 (4) を選んで音符を書きます。',
      touch: '休符をタップします。次にバーの八分音符と文字をタップします。',
      do: '休符とほかの音価',
      fine: '1〜9 のキーで音価を選べます。',
    },
    pitch: {
      title: '音を上げ下げする',
      text: '上下の矢印キーで最後の音符を上げ下げします。{mod} と一緒なら 1 オクターブ。',
      touch: '矢印で最後の音符を上げ下げします。二重の矢印なら 1 オクターブ。',
      do: '音とオクターブを変える',
    },
    measures: {
      title: '小節を追加する',
      text: '{add} > {measures} > {append} で楽譜の最後に小節が 1 つ増えます。',
      do: '{mod}+B を押すか、{add} メニューを使う。',
      doTouch: '{menu} > {add} > {measures} > {append}。',
    },
    play: {
      title: '再生する',
      text: 'Esc で音符入力を終えます。それから書いたものを聴きましょう。',
      touch: '鉛筆をタップして音符入力を終えます。それから書いたものを聴きましょう。',
      do: 'スペースか再生ボタンを押す。',
      doTouch: '再生ボタンをタップ。',
      fine: '初回は音源をダウンロードします（約 10 MB）。',
    },
    save: {
      title: '保存する',
      text: 'お使いの端末に保存します。.mscz ファイルはここでも MuseScore Studio でも開けます。',
      do: '{mod}+S か、{file} > {save}。',
      doTouch: '{menu} > {file} > {save}。',
    },
    export: {
      title: '書き出す',
      text: '印刷したり誰かに送ったりするには、PDF に書き出します。',
      do: '{export} をクリックし、PDF を選んで {export}。',
      doTouch: '{export} をタップし、PDF を選んで {export}。',
    },
  },
  checks: { duration: 'ほかの音価', rest: '休符', pitch: '音', octave: 'オクターブ' },
  toScore: {
    title: '楽譜に戻る',
    text: 'ガイドは作った楽譜で続きます。',
    do: '{score} をクリック。',
    doTouch: '{score} をタップ。',
  },
  toInput: {
    title: '音符入力をオンにする',
    text: 'このステップは音符入力がオンのときに行います。',
    do: 'N を押すか、鉛筆をクリック。',
    doTouch: '鉛筆をタップ。',
  },
  end: {
    title: '完成：はじめての楽譜',
    text: '作って、書いて、再生して、保存して、書き出しました。楽譜は {name} として端末にあり、ここでも MuseScore Studio でも開けます。',
    fine: 'ガイドはいつでも開けます：{help} > {guide}。',
    finish: '完了',
  },
  back: '戻る',
  next: '次へ',
  close: 'ガイドを閉じる',
  expand: 'ステップを開く',
  collapse: 'ステップをたたむ',
  waiting: '待っています…',
  done: '完了',
  of: '%1 / %2',
  step: 'ステップ %1 / %2：%3',
  space: 'スペース',
};

const zh: GuideText = {
  welcome: {
    title: '你的第一份乐谱',
    text: [
      '十一个步骤，约五分钟：创建乐谱，写音符和休止符，改变音高，添加小节，播放，保存并导出为 PDF。',
      '每一步都在真实的界面上完成，向导会等你。',
    ],
    fine: '再次打开：{help} > {guide}。',
    skip: '跳过',
    start: '开始',
    alt: '一个钢琴小节，有四个四分音符：C、D、E、F。',
  },
  steps: {
    new: {
      title: '创建乐谱',
      text: '新建一份空白乐谱。在菜单中是 {file} > {fileNew}。',
      do: '点击 {new}。',
      doTouch: '轻触 {new}。',
    },
    instrument: {
      title: '选择乐器',
      text: '搜索钢琴，在列表中选中，按箭头把它放进 {yourScore}。然后点 {next}。',
      do: '钢琴放进 {yourScore}，然后 {next}。',
    },
    info: {
      title: '标题、调号和拍号',
      text: '给乐谱起个标题，选择调号和拍号。这些以后都能改。',
      do: '按 {done}。',
      doTouch: '轻触 {done}。',
      fine: '标题会成为文件名。',
    },
    input: {
      title: '打开音符输入',
      text: '音符会写在第一小节蓝色光标所在的位置。要书写，请打开音符输入。',
      do: '按 N，或点击铅笔。',
      doTouch: '轻触铅笔。',
    },
    notes: {
      title: '写四个音符',
      text: '四分音符 (5) 已经选好。每按一个字母，就在光标处放一个音符，光标随之前进。',
      touch: '四分音符已经选好。每轻触一个字母，就在光标处放一个音符，光标随之前进。',
      do: '输入 C、D、E、F',
      doTouch: '轻触 C、D、E、F',
      fine: '写错了？{mod}+Z 撤销最后一个音符。',
    },
    durations: {
      title: '其他时值和休止符',
      text: '按 0 在光标处放一个休止符。然后选择八分音符 (4) 并写一个音符。',
      touch: '轻触休止符。然后轻触工具栏上的八分音符和一个字母。',
      do: '一个休止符和另一种时值',
      fine: '按键 1 到 9 选择时值。',
    },
    pitch: {
      title: '升高和降低音符',
      text: '上下方向键升高和降低最后一个音符；按住 {mod} 则移动一个八度。',
      touch: '箭头升高和降低最后一个音符；双箭头移动一个八度。',
      do: '改变音符和八度',
    },
    measures: {
      title: '添加小节',
      text: '{add} > {measures} > {append} 在乐谱末尾多加一个小节。',
      do: '按 {mod}+B，或使用 {add} 菜单。',
      doTouch: '{menu} > {add} > {measures} > {append}。',
    },
    play: {
      title: '播放',
      text: 'Esc 退出音符输入。然后听听你写的内容。',
      touch: '轻触铅笔退出音符输入。然后听听你写的内容。',
      do: '按空格键，或播放按钮。',
      doTouch: '轻触播放按钮。',
      fine: '第一次会下载音色（约 10 MB）。',
    },
    save: {
      title: '保存',
      text: '保存到你的设备。.mscz 文件可以在这里和 MuseScore Studio 中打开。',
      do: '按 {mod}+S，或 {file} > {save}。',
      doTouch: '{menu} > {file} > {save}。',
    },
    export: {
      title: '导出',
      text: '要打印或发给别人，就导出为 PDF。',
      do: '点击 {export}，选择 PDF，再点 {export}。',
      doTouch: '轻触 {export}，选择 PDF，再点 {export}。',
    },
  },
  checks: { duration: '其他时值', rest: '休止符', pitch: '音符', octave: '八度' },
  toScore: {
    title: '回到乐谱',
    text: '向导在你创建的乐谱中继续。',
    do: '点击 {score}。',
    doTouch: '轻触 {score}。',
  },
  toInput: {
    title: '打开音符输入',
    text: '这一步需要打开音符输入。',
    do: '按 N，或点击铅笔。',
    doTouch: '轻触铅笔。',
  },
  end: {
    title: '完成：你的第一份乐谱',
    text: '你已创建、书写、播放、保存并导出。它以 {name} 保存在你的设备上，可以在这里或 MuseScore Studio 中打开。',
    fine: '随时可以再打开向导：{help} > {guide}。',
    finish: '完成',
  },
  back: '上一步',
  next: '下一步',
  close: '关闭向导',
  expand: '展开步骤',
  collapse: '收起步骤',
  waiting: '等待中…',
  done: '已完成',
  of: '%1 / %2',
  step: '第 %1 步，共 %2 步：%3',
  space: '空格',
};

export const GUIDE_TEXTS: Record<Lang, GuideText> = { en, pt, es, fr, de, ja, zh };
