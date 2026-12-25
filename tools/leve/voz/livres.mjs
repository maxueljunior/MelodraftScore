// Item L26h (voice, disposable branch): what a person says when they speak as they like, to someone who holds the pen, and what should be
// written. Each line is "phrase | what is written already => events" (frases.mjs says how the events are written; here also @drop:2, the last two
// notes; @set:3:A, the third note from the end becomes A; and an octave is MuseScore's: C_@5). Written notes are in the octave of the
// middle C unless they say another. "//" parts answers that are as good.
// `partitura` is what is asked of the score itself (score.ts), `conversa` what is said to someone else, and writes nothing.
// `ajuste` (tuning) is what the interpreter was adjusted on. `guarda` was written by another model (livres-guarda.json) and only scored.
import { existsSync, readFileSync } from 'node:fs';
import { follow, settled } from '../../../leve/src/voice/free.ts';

const parse = (text) =>
  text.trim().split('\n').map((line) => {
    const [left, right = ''] = line.split('=>').map((part) => part.trim());
    const [say, written = ''] = left.split('|').map((part) => part.trim());
    return { say, written: written ? written.split(/\s+/) : [], events: right.split('//').map((one) => one.trim()) };
  });

export const LIVRES = {
  pt: {
    ajuste: parse(`
      então, eu queria começar com um dó, aí sobe pro mi e termina num sol mais longo => C_ E_ G2
      faz uma escadinha de dó até sol, tudo rapidinho em colcheia => C8 D8 E8 F8 G8
      ih, essa última ficou errada, era pra ser um fá sustenido | C4 D4 E4 G4 => @fix:F#
      agora repete essas quatro notas mas uma oitava acima | C4 D4 E4 G4 => C4@5 D4@5 E4@5 G4@5
      coloca um acorde de lá menor segurando o compasso inteiro => A1+C+E
      deixa um silêncio de um tempo e depois volta com ré e mi => R4 D_ E_
      na mão esquerda eu quero um dó grave bem longo => @staff:low C1@< // @staff:low C2@<
      troca o segundo sol por um lá | G4 C4 G4 E4 => @set:2:A
      vê se consegue fazer dó dó sol sol lá lá sol, igual o brilha brilha estrelinha => C_ C_ G_ G_ A_ A_ G_
      as três primeiras são semínimas e a última é mínima, sol, lá, si, dó => G4 A4 B4 C2
      não gostei disso não, tira essas duas últimas aí | C4 D4 E4 G4 => @drop:2
      hum, um mi bemol, aí desce pro dó, e aí repete o mi bemol, isso tudo colcheia => Eb8 C8 Eb8
      aí você coloca um sol, depois um lá e volta pro sol => G_ A_ G_
      dó, ré, mi, fá, sol, tudo semínima => C4 D4 E4 F4 G4
      olha, eu acho que aqui cabia um ré, sabe, e depois um fá => D_ F_
      bota aí pra mim um si bemol de dois tempos => Bb2
      peraí, não, tira esse último | C4 D4 E4 => @drop
      apaga tudo que eu acabei de falar | C4 D4 E4 => @undo
      pode deixar um compasso inteiro de pausa => R1
      agora vem três colcheias em tercina, ré, mi, fá => D8t E8t F8t
      quero que a melodia vá subindo, dó, mi, sol, e lá em cima o dó de novo => C_ E_ G_ C_@5
      desce de sol até dó em semicolcheias => G16 F16 E16 D16 C16
      a primeira nota é um lá, a segunda é um si e a terceira é um dó sustenido => A_ B_ C#_
      vamos pro compasso cinco então, e lá você escreve um fá => @goto:5 F_
      volta lá no começo => @goto:1
      quero ouvir como é que ficou isso => @play // @start
      põe um dó bem curtinho e depois um mi bem comprido => C8 E2 // C8 E1 // C16 E2 // C16 E1
      esse mi aí na verdade é bemol | C4 D4 E4 => @fix:Eb
      faz a mesma coisa de novo | C4 E4 G4 => @repeat // C4 E4 G4
      um acorde de sol maior com duração de mínima => G2+B+D
      sol sustenido, não, sol natural => Gn_ // G_
      daqui pra frente é tudo colcheia tá => @duration:8
      eu quero o mesmo ré quatro vezes => D_ D_ D_ D_
      toca pra mim desde o começo => @start
      ré ré mi ré sol fá sustenido, é o parabéns pra você => D_ D_ E_ D_ G_ F#_
      coloca um fá e deixa ele soar por três tempos => F2.
      a última nota tinha que ser mais longa | C4 D4 E4 => @fix:2
      dó e mi juntos, ao mesmo tempo => C_+E
      agora na mão direita, um mi agudo => @staff:high E_@>
      depois disso vem um lá, um si e, deixa eu ver, um dó => A_ B_ C_ // A_ B_ C_@5
    `),
    partitura: parse(`
      põe mais quatro compassos | C4 D4 => @measures:4
      adiciona mais um compasso | C4 D4 => @measures:1
      preciso de mais oito compassos no final | C4 D4 => @measures:8
      coloca uns compassos a mais | C4 D4 => @measures:4
      A armadura é de sol maior. | C4 D4 => @key:1
      quero em tom de ré menor | C4 D4 => @key:-1
      a música está em lá bemol maior | C4 D4 => @key:-4
      muda para mi menor | C4 D4 => @key:1:here
      agora passa pra tonalidade de fá sustenido menor | C4 D4 => @key:3:here
      armadura com dois bemóis | C4 D4 => @key:-2
      sem armadura | C4 D4 => @key:0
      compasso três por quatro | C4 D4 => @time:3/4
      muda o compasso para seis por oito | C4 D4 => @time:6/8:here
      a fórmula de compasso é 3/4 | C4 D4 => @time:3/4
      É um compasso ternário. | C4 D4 => @time:3/4
      três por quatro | C4 D4 => @time:3/4
      andamento 120 | C4 D4 => @tempo:120
      coloca o andamento em cento e vinte | C4 D4 => @tempo:120
      noventa batidas por minuto | C4 D4 => @tempo:90
      semínima igual a 72 | C4 D4 => @tempo:72
      o andamento é allegro | C4 D4 => @tempo:Allegro
      muda o tempo pra 90 bpm | C4 D4 => @tempo:90:here
      põe um mezzo forte | C4 D4 => @dynamic:mf
      começa em pianíssimo | C4 D4 => @dynamic:pp
      dinâmica forte | C4 D4 => @dynamic:f
      dó, ré, mi em fortíssimo | C4 D4 => C_ D_ E_ @dynamic:ff:first
      coloca um crescendo aqui | C4 D4 => @cannot:hairpin
      transpõe tudo um tom acima | C4 D4 => @cannot:transpose
      apaga esse compasso | C4 D4 => @cannot:removeMeasure
      um sol de dois tempos | C4 D4 => G2
      vai para o compasso cinco | C4 D4 => @goto:5
      acorde de sol maior | C4 D4 => G_+B+D
      toca desde o começo | C4 D4 => @start
      um dó que dura o compasso inteiro | C4 D4 => C1
      vai para o piano | C4 D4 => @part:piano
    `),
    conversa: parse(`
      amor, você viu onde eu deixei a chave do carro, tá em cima da mesa =>
      deixa eu ver aqui, só um minutinho que o telefone tá tocando =>
      eu tava lá em casa ontem e o sol tava forte demais =>
      não sei se vai dar certo, mas vamos tentando =>
      cara, essa música é linda, me lembra a minha vó =>
      você quer café, tem lá na cozinha =>
      será que isso aqui grava sozinho =>
      ela falou que ia lá mais tarde, se der tempo =>
      espera, eu tô pensando no que vem agora =>
      mi avisa quando você chegar lá =>
    `),
  },
  en: {
    ajuste: parse(`
      okay so let's start on a C, then go up to E, and end on a longer G => C_ E_ G2
      give me a little run from C up to G, nice and quick, eighth notes => C8 D8 E8 F8 G8
      oops, that last one was supposed to be an F sharp | C4 D4 E4 G4 => @fix:F#
      now the same four notes again but an octave higher | C4 D4 E4 G4 => C4@5 D4@5 E4@5 G4@5
      can you put an A minor chord there and hold it for the whole bar => A1+C+E
      take those last two notes out, I did not like them | C4 D4 E4 G4 => @drop:2
      leave one beat empty and then come back in with D and E => R4 D_ E_
      then a B flat, down to G, and back to B flat, all eighth notes => Bb8 G8 Bb8
      in the left hand I want a really long low C => @staff:low C1@< // @staff:low C2@<
      change the second G to an A | G4 C4 G4 E4 => @set:2:A
      let's try C C G G A A G, like twinkle twinkle => C_ C_ G_ G_ A_ A_ G_
      the first three are quarter notes and the last one is a half note, G, A, B, C => G4 A4 B4 C2
      I think a D would fit here, you know, and then an F => D_ F_
      just drop in a B flat that lasts two beats => Bb2
      wait, no, get rid of that last one | C4 D4 E4 => @drop
      scratch everything I just said | C4 D4 E4 => @undo
      leave a whole measure of silence => R1
      now three triplet eighths, D, E, F => D8t E8t F8t
      come down from G to C in sixteenth notes => G16 F16 E16 D16 C16
      the first note is an A, the second is a B and the third is a C sharp => A_ B_ C#_
      let's jump to measure five and write an F there => @goto:5 F_
      take me back to the beginning => @goto:1
      I'd like to hear what that sounds like => @play // @start
      a really short C and then a long E => C8 E2 // C8 E1 // C16 E2 // C16 E1
      that E should actually be flat | C4 D4 E4 => @fix:Eb
      do the same thing one more time | C4 E4 G4 => @repeat // C4 E4 G4
      a G major chord as a half note => G2+B+D
      from now on everything is eighth notes => @duration:8
      I want the same D four times => D_ D_ D_ D_
      put an F and let it ring for three beats => F2.
      the last note should be longer | C4 D4 E4 => @fix:2
      C and E together at the same time => C_+E
      now in the right hand, a high E => @staff:high E_@>
      after that comes an A, a B and, let me see, a C => A_ B_ C_ // A_ B_ C_@5
      D D E D G F sharp, that's happy birthday => D_ D_ E_ D_ G_ F#_
    `),
    partitura: parse(`
      add four more measures | C4 D4 => @measures:4
      give me another bar | C4 D4 => @measures:1
      I need eight more bars at the end | C4 D4 => @measures:8
      the key is G major | C4 D4 => @key:1
      it's in the key of B flat major | C4 D4 => @key:-2
      change to E minor | C4 D4 => @key:1:here
      key signature with three sharps | C4 D4 => @key:3
      three four time | C4 D4 => @time:3/4
      make it 6/8 time | C4 D4 => @time:6/8
      time signature is five four | C4 D4 => @time:5/4
      tempo one twenty | C4 D4 => @tempo:120
      set the tempo to 96 | C4 D4 => @tempo:96
      ninety beats per minute | C4 D4 => @tempo:90
      make the tempo Allegro | C4 D4 => @tempo:Allegro
      add a mezzo forte here | C4 D4 => @dynamic:mf
      C, D, E in pianissimo | C4 D4 => C_ D_ E_ @dynamic:pp:first
      put a crescendo there | C4 D4 => @cannot:hairpin
      delete this measure | C4 D4 => @cannot:removeMeasure
      a G major chord | C4 D4 => G_+B+D
      go to measure five | C4 D4 => @goto:5
      play it from the top | C4 D4 => @start
    `),
    conversa: parse(`
      honey, have you seen my car keys, they were on the table =>
      hold on a second, my phone is ringing =>
      I can see you later if you want =>
      it was a beautiful day by the sea =>
      be careful with that, it is hot =>
      do you want some coffee, there is some in the kitchen =>
      I am not sure this is going to work but let's see =>
      she gave me a book about jazz =>
      wait, I am thinking about what comes next =>
      what a lovely song, it reminds me of my grandmother =>
    `),
  },
};
for (const [group, file] of [['guarda', './livres-guarda.json'], ['guarda2', './livres-guarda2.json'], ['guarda3', './livres-guarda3.json'], ['guarda4', './livres-guarda4.json']]) {
  const kept = new URL(file, import.meta.url);
  if (existsSync(kept)) for (const [lang, rows] of Object.entries(JSON.parse(readFileSync(kept, 'utf8')))) LIVRES[lang][group] = parse(rows.join('\n'));
}

/** A phrase as it is said: what it comes to, whether it was in doubt, and how many notes were written and taken out again. */
export function live(heard, lang, about) {
  const words = heard.split(' ');
  let mine = [];
  let before = [];
  let back = 0;
  const cut = (to) => {
    let same = 0;
    while (same < mine.length && mine[same] === to[same]) same += 1;
    back += mine.slice(same).filter((one) => !one.startsWith('@')).length;
    mine = to;
  };
  for (let n = 1; n < words.length; n += 1) {
    const { notes } = follow(words.slice(0, n).join(' '), lang, about, mine, false);
    if (notes !== mine) cut(settled(notes, before));
    before = notes;
  }
  const whole = follow(heard, lang, about, mine, true);
  cut(whole.notes);
  return { ...whole, back };
}
/** Whether what came of a phrase is one of what should. */
export const isRight = (got, events) => events.some((one) => plain(one) === plain(got));
const plain = (text) => {
  // (a note with no length said has that of the one before it, which is a quarter at first; and one over the octave worked in is the fifth)
  let length = '4';
  const events = text.split(' ').map((one) => {
    if (one.startsWith('@')) return one;
    length = /^(?:R|[A-G][#bn]*)(\d+\.?)/.exec(one)?.[1] ?? length;
    return one.replace('_', length).replace('@>', '@5').replace('@<', '@3').replace(/([A-G])n/g, '$1');
  });
  if (events.at(-1) === '@duration:4' && events.length > 1) events.pop();
  return events.join(' ');
};

if (process.argv[1] === new URL(import.meta.url).pathname) console.log(JSON.stringify(Object.values(LIVRES[process.argv[2]] ?? {}).length ? LIVRES[process.argv[2]][process.argv[3]].map((row) => row.say) : LIVRES));
