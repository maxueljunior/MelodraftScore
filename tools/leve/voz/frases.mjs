// Item L26a1 (voice dictation, disposable branch): what a person would say to someone writing the score for them, and
// what should be written. Each line is "phrase => events". The events, one per note:
//   C4 a quarter C, F#8 an eighth F sharp, Bb2 a half B flat, C4. dotted, C8t in a triplet, R4 a rest, C_ with the
//   duration already chosen, C2+E+G a chord. Commands: @fix:F# (the last note becomes F sharp), @undo, @repeat,
//   @goto:8, @play, @wait, @go, @up and @down (an octave).
// `treino` (tuning) is what the interpreter and the word lists were adjusted on; `prova` was only scored.
const parse = (text) =>
  text.trim().split('\n').map((line) => {
    const [say, events] = line.split('=>').map((part) => part.trim());
    return { say, events: events ? events.split(/\s+/) : [] };
  });

export const FRASES = {
  pt: {
    treino: parse(`
      colcheias dó ré mi fá, semínima sol => C8 D8 E8 F8 G4
      começa com um dó de dois tempos => C2
      dó, ré, mi, fá, sol, lá, si, dó => C_ D_ E_ F_ G_ A_ B_ C_
      agora duas colcheias, sol e lá => G8 A8
      depois uma mínima em si bemol => Bb2
      não, era fá sustenido => @fix:F#
      uma pausa de semínima e depois mi => R4 E4
      semínima pontuada dó, colcheia ré => C4. D8
      apaga isso => @undo
      repete esse compasso => @repeat
      vai pro compasso oito => @goto:8
      toca desde aqui => @play
      acorde de dó, mi, sol, mínima => C2+E+G
      semicolcheias dó ré mi fá => C16 D16 E16 F16
      um mi de um tempo e um ré de meio tempo => E4 D8
      sol, semínima => G4
      tercina de colcheias, dó ré mi => C8t D8t E8t
      hum, dó, mi, sol => C_ E_ G_
      fá sustenido, sol, lá => F#_ G_ A_
      espera => @wait`),
    prova: parse(`
      sol, sol, lá, sol, dó, si => G_ G_ A_ G_ C_ B_
      semibreve em fá => F1
      agora vem um lá bemol de um tempo => Ab4
      mi, mi, fá, sol, sol, fá, mi, ré => E_ E_ F_ G_ G_ F_ E_ D_
      duas semínimas, ré e fá sustenido => D4 F#4
      pausa de dois tempos => R2
      quatro colcheias, mi, ré, dó, si => E8 D8 C8 B8
      mínima pontuada sol => G2.
      dó semínima, ré colcheia, mi colcheia => C4 D8 E8
      não, sol => @fix:G
      o si é bemol => @fix:Bb
      desfaz => @undo
      volta pro compasso três => @goto:3
      sobe uma oitava => @up
      aí fá, sol, lá, si bemol, dó => F_ G_ A_ Bb_ C_
      depois um acorde de ré, fá sustenido e lá => D_+F#+A
      dó de quatro tempos => C1
      quatro semicolcheias, sol fá mi ré => G16 F16 E16 D16
      bota um sol sustenido aí => G#_
      colcheia pontuada lá, semicolcheia si => A8. B16
      continua => @go`),
    conversa: parse(`
      vou lá buscar um café e já volto
      se você quiser a gente vê isso depois
      o sol está forte hoje
      dá pra mim aquele papel ali em cima
      ele ficou com dó do cachorro
      só mais um minuto que eu já vou
      espera aí que o telefone está tocando
      não sei se ele vai conseguir chegar a tempo
      a pausa do almoço é ao meio dia
      quatro pessoas vieram na reunião de ontem
      você viu a menina que mora aqui do lado
      eu acho que essa música ficou muito bonita
      coloca a ré no carro e sai devagar
      depois a gente conversa sobre o preço
      o mínimo que ele podia fazer era ligar
      minha mãe mora lá em Minas Gerais`),
  },
  en: {
    treino: parse(`
      eighth notes C D E F, quarter note G => C8 D8 E8 F8 G4
      start with a C for two beats => C2
      C, D, E, F, G, A, B, C => C_ D_ E_ F_ G_ A_ B_ C_
      now two eighth notes, G and A => G8 A8
      then a half note B flat => Bb2
      no, that was F sharp => @fix:F#
      a quarter rest and then E => R4 E4
      dotted quarter C, eighth D => C4. D8
      delete that => @undo
      repeat this measure => @repeat
      go to measure eight => @goto:8
      play from here => @play
      a chord with C, E, G, half note => C2+E+G
      sixteenth notes C D E F => C16 D16 E16 F16
      an E for one beat and a D for half a beat => E4 D8
      G, quarter note => G4
      eighth note triplet, C D E => C8t D8t E8t
      um, C, E, G => C_ E_ G_
      F sharp, G, A => F#_ G_ A_
      wait => @wait`),
    prova: parse(`
      G, G, A, G, C, B => G_ G_ A_ G_ C_ B_
      whole note F => F1
      now an A flat for one beat => Ab4
      E, E, F, G, G, F, E, D => E_ E_ F_ G_ G_ F_ E_ D_
      two quarter notes, D and F sharp => D4 F#4
      rest for two beats => R2
      four eighth notes, E, D, C, B => E8 D8 C8 B8
      dotted half note G => G2.
      C quarter, D eighth, E eighth => C4 D8 E8
      no, G => @fix:G
      the B is flat => @fix:Bb
      undo => @undo
      go back to measure three => @goto:3
      up an octave => @up
      then F, G, A, B flat, C => F_ G_ A_ Bb_ C_
      then a chord with D, F sharp and A => D_+F#+A
      C for four beats => C1
      four sixteenth notes, G F E D => G16 F16 E16 D16
      put a G sharp there => G#_
      dotted eighth A, sixteenth B => A8. B16
      continue => @go`),
    conversa: parse(`
      I will be right back with some coffee
      if you want we can see that later
      the sea was very calm this morning
      can you give me that paper over there
      she said she would be here at eight
      just wait a minute please I am on the phone
      I do not know if he will be on time
      we took a rest after lunch
      four people came to the meeting yesterday
      did you see the girl who lives next door
      I think this song is really beautiful
      half of the team is working from home
      then we talked about the price
      no that is not what I meant
      let me play that video for you
      my mother lives a quarter mile from here`),
  },
};

if (import.meta.url === `file://${process.argv[1]}`) console.log(JSON.stringify(FRASES));
