// What is new in each version of Melodraft (item L46 of docs/LEVE-REGISTRO.md), in the app's seven languages: the only file a
// publication changes for it, with the number itself (landing/src/version.ts). Downloaded with the popup or the page.
//
// A new version goes first, over the others. `main` is what the popup says, from 2 to 4 (one is enough for a small fix, such
// as 4.8.1); `more`, what only the page says. Only what a musician notices and is already true in the app: short sentences, no
// programming, nobody's name, nor MuseScore's. tests/unit/leveNews.test.ts fails when something is missing.
import type { Lang } from '../languages';

type Said = Record<Lang, string>;
export interface NewsItem {
  /** A drawing of leve/index.html's sprite */
  icon: string;
  title: Said;
  text: Said;
}
export interface Release {
  version: string;
  /** The month it went on air, "2027-01" */
  month: string;
  main: NewsItem[];
  more: Said[];
}

export const NEWS: Release[] = [
  {
    version: '4.9.4',
    month: '2026-12',
    main: [
      {
        icon: 'i-page',
        title: {
          pt: 'Compassos partidos, contados uma vez',
          en: 'Split measures, counted once',
          es: 'Compases partidos, contados una vez',
          fr: 'Mesures coupées, comptées une fois',
          de: 'Geteilte Takte, einmal gezählt',
          ja: '分かれた小節も一つと数えます',
          zh: '拆开的小节只算一个',
        },
        text: {
          pt: 'Numa partitura convertida, um compasso que uma barra de repetição ou dupla corta em dois passa a contar como um só na numeração, quando a leitura não deixa dúvida.',
          en: 'In a converted score, a measure that a repeat or a double barline cuts in two is now numbered as one, when the reading leaves no doubt.',
          es: 'En una partitura convertida, un compás que una barra de repetición o doble corta en dos cuenta ahora como uno solo en la numeración, cuando la lectura no deja dudas.',
          fr: 'Dans une partition convertie, une mesure coupée en deux par une barre de reprise ou une double barre compte pour une seule dans la numérotation, si la lecture est sans ambiguïté.',
          de: 'In einer konvertierten Partitur zählt ein Takt, den ein Wiederholungszeichen oder Doppelstrich teilt, bei der Nummerierung jetzt nur einmal, wenn die Erkennung eindeutig ist.',
          ja: '変換した楽譜で、反復記号や複縦線で二つに分かれた小節を、読み取りがはっきりしているときは、小節番号で一つと数えるようになりました。',
          zh: '在转换得到的乐谱中，被反复记号或双小节线分成两半的小节，在识别结果明确时，编号只算一个。',
        },
      },
    ],
    more: [],
  },
  {
    version: '4.9.3',
    month: '2026-12',
    main: [
      {
        icon: 'i-page',
        title: {
          pt: 'Quando a conversão não dá certo',
          en: 'When a conversion does not work',
          es: 'Cuando una conversión no sale bien',
          fr: 'Quand une conversion n’aboutit pas',
          de: 'Wenn eine Konvertierung nicht klappt',
          ja: '変換できなかったときに',
          zh: '转换不成功时',
        },
        text: {
          pt: 'O Converter agora diz melhor por que não saiu partitura e o que você pode tentar. Se quiser, conte para nós o que houve, ali mesmo na mensagem.',
          en: 'Convert file now says more clearly why no score came out and what you can try. If you like, tell us what happened, right there in the message.',
          es: 'El conversor ahora dice mejor por qué no salió una partitura y qué puedes probar. Si quieres, cuéntanos qué pasó, ahí mismo en el mensaje.',
          fr: 'La conversion dit maintenant plus clairement pourquoi il n’y a pas de partition et quoi essayer. Si vous le souhaitez, dites-nous ce qui s’est passé, dans le message même.',
          de: 'Die Konvertierung sagt jetzt klarer, warum keine Partitur entstanden ist und was Sie versuchen können. Wenn Sie möchten, sagen Sie uns gleich in der Meldung, was passiert ist.',
          ja: '楽譜ができなかった理由と、試せることが、よりわかりやすく表示されます。何が起きたかを、そのメッセージから知らせることもできます。',
          zh: '现在会更清楚地说明为什么没有得到乐谱，以及您可以尝试什么。如果愿意，可以直接在消息中告诉我们发生了什么。',
        },
      },
    ],
    more: [],
  },
  {
    version: '4.9.2',
    month: '2026-12',
    main: [
      {
        icon: 'i-page',
        title: {
          pt: 'Mais partitura no celular',
          en: 'More score on a phone',
          es: 'Más partitura en el celular',
          fr: 'Plus de partition sur le téléphone',
          de: 'Mehr Noten auf dem Handy',
          ja: 'スマホで楽譜が広く見える',
          zh: '手机上看到更多乐谱',
        },
        text: {
          pt: 'Clicar e Desenhar agora ficam no lápis, no alto: um toque escreve do último jeito usado, e o outro aparece ao lado. As figuras ficam livres, e as barras ocupam menos.',
          en: 'Click and Draw are now in the pencil at the top: one tap writes the way you last used, and the other shows beside it. The note values are clear, and the bars take less room.',
          es: 'Hacer clic y Dibujar están ahora en el lápiz de arriba: un toque escribe como la última vez, y la otra forma aparece al lado. Las figuras quedan libres y las barras ocupan menos.',
          fr: 'Cliquer et Dessiner sont maintenant dans le crayon, en haut\u00a0: une touche reprend la dernière façon d’écrire, et l’autre s’affiche à côté. Les durées sont dégagées, les barres plus petites.',
          de: 'Klicken und Zeichnen sind jetzt oben im Stift: Ein Tippen schreibt wie zuletzt, die andere Art erscheint daneben. Die Notenwerte sind frei, und die Leisten brauchen weniger Platz.',
          ja: '「クリック」と「手書き」は上の鉛筆に移りました。1回のタップで前回の方法で書き始め、もう一方も表示されます。音価のボタンが隠れず、バーも小さくなりました。',
          zh: '“点击”和“手写”现在位于顶部的铅笔中：点一下即以上次的方式书写，另一种方式显示在旁边。时值按钮不再被遮住，工具栏占用的空间也更小。',
        },
      },
    ],
    more: [],
  },
  {
    version: '4.9.1',
    month: '2026-12',
    main: [
      {
        icon: 'i-pencil',
        title: {
          pt: 'Desenhar pergunta antes de errar',
          en: 'Draw asks before getting it wrong',
          es: 'Dibujar pregunta antes de equivocarse',
          fr: 'Dessiner demande avant de se tromper',
          de: 'Zeichnen fragt lieber nach',
          ja: '「手書き」が確認するように',
          zh: '“手写”会先问您',
        },
        text: {
          pt: 'Um “p”, uma clave de sol ou uma letra desenhados viram nota por engano bem menos vezes: o app pergunta. Claves, dinâmicas e textos continuam nas Paletas.',
          en: 'A “p”, a treble clef or a letter you draw turns into a note by mistake far less often: the app asks. Clefs, dynamics and text are still in the Palettes.',
          es: 'Una “p”, una clave de sol o una letra dibujadas se convierten en una nota por error mucho menos: la app pregunta. Claves, matices y textos siguen en las Paletas.',
          fr: 'Un «\u00a0p\u00a0», une clé de sol ou une lettre dessinés deviennent bien moins souvent une note par erreur\u00a0: l’app demande. Clés, nuances et textes restent dans les Palettes.',
          de: 'Ein gezeichnetes „p“, ein Violinschlüssel oder ein Buchstabe wird viel seltener versehentlich zur Note: Die App fragt nach. Schlüssel, Dynamik und Text bleiben in den Paletten.',
          ja: '「p」やト音記号、文字を描いたとき、誤って音符になることがずっと少なくなり、アプリが確認します。音部記号、強弱記号、テキストは引き続きパレットにあります。',
          zh: '手绘的“p”、高音谱号或字母被误认成音符的情况少了很多：应用会先询问。谱号、力度和文字仍在“符号面板”中。',
        },
      },
    ],
    more: [
      {
        pt: 'O guia “Sua primeira partitura” saiu, e o app abre direto no Início.',
        en: 'The guide “Your first score” is gone, and the app opens straight on Home.',
        es: 'La guía “Tu primera partitura” ya no está, y la app se abre directamente en Inicio.',
        fr: 'Le guide «\u00a0Votre première partition\u00a0» a disparu, et l’app s’ouvre directement sur l’Accueil.',
        de: 'Der Leitfaden „Ihre erste Partitur“ ist weg, und die App öffnet sich direkt auf der Startseite.',
        ja: 'ガイド「はじめての楽譜」はなくなり、アプリはすぐにホームで開きます。',
        zh: '向导“你的第一份乐谱”已移除，应用打开后直接进入主页。',
      },
    ],
  },
  {
    version: '4.9.0',
    month: '2026-12',
    main: [
      {
        icon: 'i-page',
        title: {
          pt: 'A letra da música vem junto',
          en: 'The lyrics come along',
          es: 'La letra viene incluida',
          fr: 'Les paroles suivent la musique',
          de: 'Der Liedtext kommt mit',
          ja: '歌詞も一緒に',
          zh: '歌词也一起转换',
        },
        text: {
          pt: 'Converta a foto ou o PDF de um hinário, coro ou canção: a letra sai embaixo das notas, com as estrofes. Só no alfabeto latino. Confira: alguma sílaba pode faltar ou sair trocada.',
          en: 'Convert a photo or PDF of a hymn, choir piece or song: the lyrics go under the notes, verse by verse. Latin alphabet only. Check them: a syllable may be missing or wrong.',
          es: 'Convierte la foto o el PDF de un himno, un coro o una canción: la letra sale bajo las notas, con sus estrofas. Solo alfabeto latino. Revísala: puede faltar o cambiar alguna sílaba.',
          fr: 'Convertissez la photo ou le PDF d’un cantique, d’un chœur ou d’une chanson\u00a0: les paroles vont sous les notes, par couplet. Alphabet latin seulement. Vérifiez\u00a0: une syllabe peut manquer.',
          de: 'Wandeln Sie Foto oder PDF eines Kirchenlieds, Chorsatzes oder Lieds um: Der Text steht unter den Noten, mit Strophen. Nur lateinische Schrift. Bitte prüfen, einzelne Silben können fehlen.',
          ja: '賛美歌、合唱曲、歌の写真やPDFを変換すると、歌詞も番ごとに音符の下に入ります。今はラテン文字の歌詞だけです。抜けや間違いがないか確認してください。',
          zh: '转换赞美诗、合唱或歌曲的照片或 PDF 时，歌词会按段落写在音符下方。目前只支持拉丁字母。请检查：个别音节可能缺失或有误。',
        },
      },
      {
        icon: 'i-pencil',
        title: {
          pt: 'Escreva com a mão apoiada',
          en: 'Write with your hand resting',
          es: 'Escribe con la mano apoyada',
          fr: 'Écrivez la main posée',
          de: 'Schreiben mit aufgelegter Hand',
          ja: '手を置いたまま書けます',
          zh: '手放在屏幕上也能写',
        },
        text: {
          pt: 'No Desenhar, dá para apoiar a mão na tela enquanto você escreve com a caneta ou com o dedo.',
          en: 'In Draw, you can rest your hand on the screen while you write with a pen or a finger.',
          es: 'En Dibujar, puedes apoyar la mano en la pantalla mientras escribes con el lápiz o con el dedo.',
          fr: 'Dans Dessiner, vous pouvez poser la main sur l’écran pendant que vous écrivez au stylet ou au doigt.',
          de: 'Beim Zeichnen können Sie die Hand auf dem Bildschirm ablegen, während Sie mit Stift oder Finger schreiben.',
          ja: '「手書き」では、ペンや指で書きながら手を画面に置けます。',
          zh: '在“手写”中，用笔或手指书写时可以把手放在屏幕上。',
        },
      },
      {
        icon: 'i-up',
        title: {
          pt: 'A barra do Desenhar, longe da mão',
          en: 'Draw’s bar, away from your hand',
          es: 'La barra de Dibujar, lejos de la mano',
          fr: 'La barre de Dessiner, loin de la main',
          de: 'Die Zeichnen-Leiste, weg von der Hand',
          ja: '「手書き」のバーを手から離す',
          zh: '“手写”工具栏，不碍手',
        },
        text: {
          pt: 'A barra do Desenhar pode ficar em cima da partitura, longe da mão. E quem já usou uma caneta pode voltar a desenhar com o dedo.',
          en: 'Draw’s bar can go at the top of the score, away from your hand. And after using a pen, you can go back to drawing with a finger.',
          es: 'La barra de Dibujar puede ir arriba de la partitura, lejos de la mano. Y quien ya usó un lápiz puede volver a dibujar con el dedo.',
          fr: 'La barre de Dessiner peut se placer en haut de la partition, loin de la main. Et après un stylet, on peut à nouveau dessiner au doigt.',
          de: 'Die Leiste von Zeichnen kann oben an der Partitur stehen, weg von der Hand. Und nach einem Stift können Sie wieder mit dem Finger zeichnen.',
          ja: '「手書き」のバーを、手の邪魔にならない楽譜の上側に置けます。ペンを使った後でも、また指で描けます。',
          zh: '“手写”的工具栏可以放在乐谱上方，不碍手。用过手写笔之后，也可以重新用手指书写。',
        },
      },
    ],
    more: [
      {
        pt: 'No celular, sair da partitura com o Desenhar ligado não divide mais a tela ao meio.',
        en: 'On a phone, leaving the score with Draw on no longer splits the screen in two.',
        es: 'En el móvil, salir de la partitura con Dibujar activado ya no parte la pantalla en dos.',
        fr: 'Sur téléphone, quitter la partition avec Dessiner activé ne coupe plus l’écran en deux.',
        de: 'Auf dem Handy teilt sich der Bildschirm nicht mehr, wenn Sie die Partitur mit eingeschaltetem Zeichnen verlassen.',
        ja: 'スマートフォンで「手書き」をオンにしたまま楽譜を離れても、画面が二つに分かれなくなりました。',
        zh: '在手机上，开着“手写”离开乐谱时，屏幕不再被分成两半。',
      },
      {
        pt: 'No celular, o aviso de novidades ficou menor e não cobre mais a tela toda.',
        en: 'On a phone, the notice about what’s new is smaller and no longer covers the whole screen.',
        es: 'En el móvil, el aviso de novedades es más pequeño y ya no cubre toda la pantalla.',
        fr: 'Sur téléphone, l’annonce des nouveautés est plus petite et ne couvre plus tout l’écran.',
        de: 'Auf dem Handy ist der Hinweis auf Neuerungen kleiner und verdeckt nicht mehr den ganzen Bildschirm.',
        ja: 'スマートフォンで、新機能のお知らせが小さくなり、画面全体を覆わなくなりました。',
        zh: '在手机上，新功能提示变小了，不再遮住整个屏幕。',
      },
      {
        pt: 'Uma partitura em MusicXML, ou convertida, com uma respiração numa apojatura agora abre. Antes, dava erro.',
        en: 'A MusicXML or converted score with a breath mark on a grace note now opens. Before, it gave an error.',
        es: 'Una partitura en MusicXML, o convertida, con una respiración en una nota de adorno ahora se abre. Antes daba error.',
        fr: 'Une partition MusicXML, ou convertie, avec une respiration sur une petite note s’ouvre maintenant. Avant, il y avait une erreur.',
        de: 'Eine MusicXML- oder umgewandelte Partitur mit einem Atemzeichen an einer Vorschlagsnote lässt sich jetzt öffnen. Vorher gab es einen Fehler.',
        ja: '装飾音符にブレス記号が付いたMusicXMLや変換した楽譜が開けるようになりました。以前はエラーになりました。',
        zh: '倚音上带有换气记号的 MusicXML 乐谱或转换的乐谱，现在可以打开了。以前会出错。',
      },
    ],
  },
  {
    version: '4.8.0',
    month: '2026-12',
    main: [
      {
        icon: 'i-search',
        title: {
          pt: 'Diga o que você quer fazer',
          en: 'Say what you want to do',
          es: 'Di lo que quieres hacer',
          fr: 'Dites ce que vous voulez faire',
          de: 'Sagen Sie, was Sie tun möchten',
          ja: 'したいことを言葉で',
          zh: '说出你想做什么',
        },
        text: {
          pt: 'Não sabe onde fica uma função? Escreva do seu jeito, e o Melodraft mostra qual é e onde está.',
          en: 'Can’t find a function? Write it in your own words, and Melodraft shows which one it is and where.',
          es: '¿No sabes dónde está una función? Escríbelo a tu manera, y Melodraft te muestra cuál es y dónde está.',
          fr: 'Vous ne trouvez pas une fonction\u00a0? Écrivez-le à votre façon, et Melodraft vous montre laquelle c’est et où elle se trouve.',
          de: 'Sie finden eine Funktion nicht? Schreiben Sie es in Ihren Worten, und Melodraft zeigt, welche es ist und wo sie steht.',
          ja: '機能の場所がわからないときは、自分の言葉で入力してください。どの機能で、どこにあるかを表示します。',
          zh: '找不到某个功能？用你自己的话写下来，Melodraft 会告诉你是哪个功能、在哪里。',
        },
      },
      {
        icon: 'i-pencil',
        title: {
          pt: 'Escreva à mão na partitura (Beta)',
          en: 'Write on the score by hand (Beta)',
          es: 'Escribe a mano en la partitura (Beta)',
          fr: 'Écrivez à la main sur la partition (Bêta)',
          de: 'Mit der Hand in die Partitur schreiben (Beta)',
          ja: '楽譜に手書き（ベータ版）',
          zh: '在乐谱上手写（测试版）',
        },
        text: {
          pt: 'Escolha Desenhar, em cima da partitura: o que você faz com a caneta, o dedo ou o mouse vira nota. Ainda em testes, confira o resultado.',
          en: 'Choose Draw, above the score: what you draw with the pen, a finger or the mouse becomes notes. Still in testing, so check the result.',
          es: 'Elige Dibujar, encima de la partitura: lo que haces con el lápiz, el dedo o el ratón se convierte en notas. Todavía en pruebas: revisa el resultado.',
          fr: 'Choisissez Dessiner, au-dessus de la partition\u00a0: ce que vous tracez au stylet, au doigt ou à la souris devient des notes. Encore en test\u00a0: vérifiez le résultat.',
          de: 'Wählen Sie Zeichnen über der Partitur: Was Sie mit Stift, Finger oder Maus zeichnen, wird zu Noten. Noch in der Testphase: Bitte prüfen Sie das Ergebnis.',
          ja: '楽譜の上の「手書き」を選ぶと、ペン、指、マウスで描いたものが音符になります。まだテスト中です。結果を確認してください。',
          zh: '选择乐谱上方的“手写”：用笔、手指或鼠标画的内容会变成音符。仍在测试中，请检查结果。',
        },
      },
      {
        icon: 'i-page',
        title: {
          pt: 'PDF longo, uma partitura só',
          en: 'A long PDF, one single score',
          es: 'Un PDF largo, una sola partitura',
          fr: 'Un long PDF, une seule partition',
          de: 'Ein langes PDF, eine einzige Partitur',
          ja: '長いPDFも1つの楽譜に',
          zh: '长 PDF，一份乐谱',
        },
        text: {
          pt: 'Mande o PDF uma vez: o app converte de 10 em 10 páginas e junta tudo. Também dá para escolher só algumas páginas.',
          en: 'Send the PDF once: the app converts it 10 pages at a time and joins everything. You can also choose only some pages.',
          es: 'Envía el PDF una vez: la aplicación lo convierte de 10 en 10 páginas y lo une todo. También puedes elegir solo algunas páginas.',
          fr: 'Envoyez le PDF une seule fois\u00a0: l’application le convertit par groupes de 10 pages et réunit le tout. Vous pouvez aussi ne choisir que certaines pages.',
          de: 'Senden Sie das PDF einmal: Die App wandelt je 10 Seiten um und fügt alles zusammen. Sie können auch nur einzelne Seiten auswählen.',
          ja: 'PDFを一度送るだけで、10ページずつ変換して1つにまとめます。必要なページだけを選ぶこともできます。',
          zh: 'PDF 只需发送一次：应用每次转换 10 页，再合成一份。也可以只选择其中几页。',
        },
      },
      {
        icon: 'i-metro',
        title: {
          pt: 'O ritmo do áudio sai mais certo',
          en: 'Rhythm from audio, closer to the music',
          es: 'El ritmo del audio sale más exacto',
          fr: 'Le rythme de l’audio, plus juste',
          de: 'Der Rhythmus aus Audio stimmt besser',
          ja: '音声からのリズムがより正確に',
          zh: '音频的节奏更准确',
        },
        text: {
          pt: 'A IA que converte o som de um piano, de uma voz ou de vários instrumentos acerta mais o ritmo. No piano e nos vários instrumentos, também o compasso e as barras.',
          en: 'The AI that converts the sound of a piano, a voice or several instruments gets the rhythm right more often. With piano and several instruments, the time signature and barlines too.',
          es: 'La IA que convierte el sonido de un piano, una voz o varios instrumentos acierta más el ritmo. Con el piano y con varios instrumentos, también el compás y las barras.',
          fr: 'L’IA qui convertit le son d’un piano, d’une voix ou de plusieurs instruments trouve mieux le rythme. Pour le piano et plusieurs instruments, la mesure et les barres aussi.',
          de: 'Die KI, die Klavier, Gesang oder mehrere Instrumente umwandelt, trifft den Rhythmus öfter. Bei Klavier und mehreren Instrumenten auch die Taktart und die Taktstriche.',
          ja: 'ピアノ、歌、複数の楽器の音を変換するAIが、リズムをより正確に書き取ります。ピアノと複数の楽器では、拍子と小節線もより正確です。',
          zh: '转换钢琴、人声或多种乐器声音的 AI，节奏写得更准。钢琴和多种乐器的拍号与小节线也更准。',
        },
      },
    ],
    more: [
      {
        pt: 'Escolha o som dos acordes: automático, o do instrumento da pauta ou outro da lista. E o instrumento trocado soa na hora.',
        en: 'Choose the sound of the chord symbols: automatic, the staff’s own instrument or another from the list. And a replaced instrument sounds at once.',
        es: 'Elige el sonido de los acordes: automático, el del instrumento del pentagrama u otro de la lista. Y el instrumento cambiado suena al momento.',
        fr: 'Choisissez le son des accords\u00a0: automatique, celui de l’instrument de la portée ou un autre de la liste. Et l’instrument remplacé s’entend aussitôt.',
        de: 'Wählen Sie den Klang der Akkordsymbole: automatisch, das Instrument der Notenzeile oder ein anderes aus der Liste. Ein ersetztes Instrument klingt sofort.',
        ja: 'コード記号の音を選べます：自動、その五線の楽器、または一覧の別の音。変更した楽器の音もすぐに鳴ります。',
        zh: '可以选择和弦符号的声音：自动、谱表自己的乐器，或列表中的其他声音。更换乐器后声音立即生效。',
      },
      {
        pt: 'Ao escrever a letra, dá para pôr um espaço na sílaba sem ir à próxima nota: há um botão na barra de texto.',
        en: 'While writing lyrics, you can put a space inside a syllable without moving to the next note: there is a button in the text bar.',
        es: 'Al escribir la letra, puedes poner un espacio en la sílaba sin pasar a la nota siguiente: hay un botón en la barra de texto.',
        fr: 'En écrivant les paroles, vous pouvez mettre une espace dans une syllabe sans passer à la note suivante\u00a0: un bouton est dans la barre de texte.',
        de: 'Beim Eingeben von Liedtext können Sie ein Leerzeichen in die Silbe setzen, ohne zur nächsten Note zu springen: mit einer Taste in der Textleiste.',
        ja: '歌詞の入力中、次の音符に進まずに音節の中へスペースを入れられます。テキストバーにボタンがあります。',
        zh: '输入歌词时，可以在音节里加空格而不跳到下一个音符：文字栏里有按钮。',
      },
      {
        pt: 'Dois dedos que andam juntos só movem a partitura, também no Desenhar. O zoom fica para a pinça.',
        en: 'Two fingers moving together only move the score, in Draw too. Zooming takes a pinch.',
        es: 'Dos dedos que se mueven juntos solo mueven la partitura, también en Dibujar. El zoom queda para el pellizco.',
        fr: 'Deux doigts qui avancent ensemble déplacent seulement la partition, même dans Dessiner. Le zoom se fait en pinçant.',
        de: 'Zwei gemeinsam bewegte Finger verschieben nur die Partitur, auch beim Zeichnen. Zum Zoomen ziehen Sie die Finger auseinander.',
        ja: '2本の指を一緒に動かすと、「手書き」でも楽譜が移動するだけになりました。拡大縮小はピンチで行います。',
        zh: '两指一起移动只会移动乐谱，在“手写”中也一样；缩放请用双指捏合。',
      },
      {
        pt: 'PDF com a grade e as partes de cada instrumento: sai só a grade, sem repetir a música. Se quiser, converta com as partes.',
        en: 'A PDF with the full score and each instrument’s part: only the score is converted, with no music repeated. You can also include the parts.',
        es: 'PDF con la partitura general y las partes de cada instrumento: sale solo la general, sin repetir la música. Si quieres, conviértelo con las partes.',
        fr: 'PDF avec le conducteur et les parties de chaque instrument\u00a0: seul le conducteur est converti, sans répéter la musique. Vous pouvez aussi inclure les parties.',
        de: 'PDF mit Partitur und Einzelstimmen: Nur die Partitur wird umgewandelt, ohne Musik zu wiederholen. Auf Wunsch auch mit den Stimmen.',
        ja: '総譜と各楽器のパート譜が入ったPDFは、総譜だけを変換し、同じ音楽を繰り返しません。パート譜も含めて変換できます。',
        zh: '同时包含总谱和各乐器分谱的 PDF：只转换总谱，不会重复音乐。需要时也可以连同分谱一起转换。',
      },
      {
        pt: 'No áudio com vários instrumentos, você diz quais tocam, e a partitura sai só com eles.',
        en: 'With audio of several instruments, you say which ones play, and the score has only those.',
        es: 'En un audio con varios instrumentos, dices cuáles tocan, y la partitura sale solo con ellos.',
        fr: 'Pour un audio à plusieurs instruments, vous dites lesquels jouent, et la partition ne contient qu’eux.',
        de: 'Bei Audio mit mehreren Instrumenten geben Sie an, welche spielen, und die Partitur enthält nur diese.',
        ja: '複数の楽器の音声では、鳴っている楽器を指定すると、その楽器だけの楽譜になります。',
        zh: '音频里有多种乐器时，你可以指定是哪些，乐谱里就只有它们。',
      },
      {
        pt: 'Orquestra e coro em PDF: cada pauta vai para o seu instrumento, mesmo quando a página esconde as que estão em pausa.',
        en: 'Orchestra and choir in PDF: each staff goes to its own instrument, even when the page hides the resting ones.',
        es: 'Orquesta y coro en PDF: cada pentagrama va a su instrumento, incluso cuando la página oculta los que están en silencio.',
        fr: 'Orchestre et chœur en PDF\u00a0: chaque portée va à son instrument, même quand la page cache celles qui sont en silence.',
        de: 'Orchester und Chor als PDF: Jede Notenzeile kommt zu ihrem Instrument, auch wenn die Seite pausierende ausblendet.',
        ja: 'オーケストラや合唱のPDF：休みの段が省かれたページでも、それぞれの五線が正しい楽器に入ります。',
        zh: '管弦乐和合唱的 PDF：即使页面隐藏了休止的谱表，每行谱表也会归到自己的乐器。',
      },
      {
        pt: 'O piano convertido sai numa parte só, com as duas mãos, e não se desencontra mais das vozes.',
        en: 'A converted piano comes out as one part, with both hands, and no longer drifts apart from the voices.',
        es: 'El piano convertido sale en una sola parte, con las dos manos, y ya no se desfasa de las voces.',
        fr: 'Le piano converti forme une seule partie, avec les deux mains, et ne se décale plus des voix.',
        de: 'Ein umgewandeltes Klavier ist eine einzige Stimme mit beiden Händen und läuft nicht mehr am Gesang vorbei.',
        ja: '変換したピアノは両手で1つのパートになり、歌とずれなくなりました。',
        zh: '转换后的钢琴是一个声部，包含双手，不再与人声错位。',
      },
      {
        pt: 'As pausas de vários compassos, a barra grossa com um número em cima, duram o que está escrito.',
        en: 'Rests of several measures, the thick bar with a number above, last as long as written.',
        es: 'Los silencios de varios compases, la barra gruesa con un número encima, duran lo que está escrito.',
        fr: 'Les silences de plusieurs mesures, la barre épaisse surmontée d’un nombre, durent ce qui est écrit.',
        de: 'Mehrtaktige Pausen, der dicke Balken mit einer Zahl darüber, dauern so lange wie notiert.',
        ja: '長休符（上に数字がある太い線）が、書かれているとおりの長さになります。',
        zh: '多小节休止（上方有数字的粗线）的长度与谱面一致。',
      },
      {
        pt: 'Os números dos exercícios, os textos sobre a pauta (como “dolce” e “pizz.”) e os dedilhados vêm junto.',
        en: 'Exercise numbers, words over the staff (such as “dolce” and “pizz.”) and fingerings come along.',
        es: 'Los números de los ejercicios, los textos sobre el pentagrama (como «dolce» y «pizz.») y las digitaciones también vienen.',
        fr: 'Les numéros d’exercice, les textes au-dessus de la portée (comme «\u00a0dolce\u00a0» et «\u00a0pizz.\u00a0») et les doigtés sont repris.',
        de: 'Übungsnummern, Texte über der Notenzeile (wie „dolce“ und „pizz.“) und Fingersätze werden übernommen.',
        ja: '練習曲の番号、五線の上の文字（「dolce」「pizz.」など）、運指も読み取ります。',
        zh: '练习编号、谱表上方的文字（如“dolce”和“pizz.”）以及指法也会一并保留。',
      },
      {
        pt: 'Nos arquivos convertidos, andamentos, nomes das partes, ligaduras e pausas saem mais certos.',
        en: 'In converted files, tempos, part names, slurs, ties and rests are more accurate.',
        es: 'En los archivos convertidos, los tempos, los nombres de las partes, las ligaduras y los silencios salen más exactos.',
        fr: 'Dans les fichiers convertis, les tempos, les noms des parties, les liaisons et les silences sont plus justes.',
        de: 'In umgewandelten Dateien stimmen Tempi, Stimmennamen, Bögen und Pausen besser.',
        ja: '変換したファイルの速度、パート名、スラーとタイ、休符がより正確になりました。',
        zh: '转换后的文件中，速度、声部名称、连线和休止符更准确。',
      },
      {
        pt: '“Numerar todos os compassos”: um toque numa partitura convertida, e o número fica também no PDF.',
        en: '“Number every measure”: one tap on a converted score, and the numbers are in the PDF too.',
        es: '«Numerar todos los compases»: un toque en una partitura convertida, y los números salen también en el PDF.',
        fr: '«\u00a0Numéroter toutes les mesures\u00a0»\u00a0: un geste sur une partition convertie, et les numéros sont aussi dans le PDF.',
        de: '„Alle Takte nummerieren“: ein Tippen in einer umgewandelten Partitur, und die Zahlen stehen auch im PDF.',
        ja: '「すべての小節に番号を付ける」：変換した楽譜でワンタップ。番号はPDFにも入ります。',
        zh: '“给所有小节编号”：在转换后的乐谱上点一下，编号也会出现在 PDF 中。',
      },
      {
        pt: 'Se quase todas as notas convertidas saem com o mesmo sinal, o app avisa, e um toque tira de todas.',
        en: 'If almost every converted note has the same mark, the app tells you, and one tap removes them all.',
        es: 'Si casi todas las notas convertidas salen con el mismo signo, la aplicación avisa, y un toque lo quita de todas.',
        fr: 'Si presque toutes les notes converties portent le même signe, l’application vous prévient, et un geste l’enlève partout.',
        de: 'Tragen fast alle umgewandelten Noten dasselbe Zeichen, meldet es die App, und ein Tippen entfernt es überall.',
        ja: '変換した音符のほとんどに同じ記号が付いたときはお知らせし、ワンタップですべて消せます。',
        zh: '如果几乎每个转换出的音符都带有同一个记号，应用会提醒你，点一下即可全部去掉。',
      },
      {
        pt: 'Se o arquivo não chegar inteiro ao conversor, ou se a conversão se perder, o app o envia de novo sozinho.',
        en: 'If a file does not reach the converter whole, or the conversion is lost, the app sends it again by itself.',
        es: 'Si el archivo no llega entero al conversor, o si la conversión se pierde, la aplicación lo envía de nuevo por sí sola.',
        fr: 'Si le fichier n’arrive pas entier au convertisseur, ou si la conversion se perd, l’application le renvoie d’elle-même.',
        de: 'Kommt eine Datei nicht vollständig beim Konverter an oder geht die Umwandlung verloren, sendet die App sie von selbst noch einmal.',
        ja: 'ファイルが変換サービスに完全に届かなかったときや、変換が失われたときは、自動でもう一度送ります。',
        zh: '如果文件没有完整送达转换服务，或转换中途丢失，应用会自动重新发送。',
      },
      {
        pt: 'Uma partitura com percussão, exportada em MusicXML e aberta de novo, volta com os mesmos instrumentos e sons.',
        en: 'A score with percussion, exported to MusicXML and opened again, keeps the same instruments and sounds.',
        es: 'Una partitura con percusión, exportada en MusicXML y abierta de nuevo, conserva los mismos instrumentos y sonidos.',
        fr: 'Une partition avec percussions, exportée en MusicXML puis rouverte, garde les mêmes instruments et les mêmes sons.',
        de: 'Eine Partitur mit Schlagwerk, als MusicXML exportiert und wieder geöffnet, behält dieselben Instrumente und Klänge.',
        ja: '打楽器のある楽譜をMusicXMLに書き出して開き直しても、同じ楽器と音のままです。',
        zh: '带打击乐的乐谱导出为 MusicXML 后再打开，乐器和声音保持不变。',
      },
    ],
  },
];

/** The words around them; %1 is the version. */
export const NEWS_TEXTS: Record<Lang, { version: string; also: string; all: string }> = {
  pt: { version: 'Versão %1', also: 'Também nesta versão', all: 'Ver todas' },
  en: { version: 'Version %1', also: 'Also in this version', all: 'See all' },
  es: { version: 'Versión %1', also: 'También en esta versión', all: 'Ver todas' },
  fr: { version: 'Version %1', also: 'Aussi dans cette version', all: 'Tout voir' },
  de: { version: 'Version %1', also: 'Auch in dieser Version', all: 'Alle ansehen' },
  ja: { version: 'バージョン %1', also: 'このバージョンのその他の変更', all: 'すべて見る' },
  zh: { version: '版本 %1', also: '此版本还有', all: '查看全部' },
};
