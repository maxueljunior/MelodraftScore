// Item L26a1 (voice dictation, disposable branch): what a person would say to someone writing the score for them, and
// what should be written. Each line is "phrase => events". The events, one per note:
//   C4 a quarter C, F#8 an eighth F sharp, Bb2 a half B flat, C4. dotted, C8t in a triplet, R4 a rest, C_ with the
//   duration already chosen, C2+E+G a chord. Commands: @fix:F# (the last note becomes F sharp), @undo, @repeat,
//   @goto:8, @play (from the selection), @start (the score from its start), @wait, @go, @up and @down (an octave).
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


// A second set, written before the recognizer that must choose among musical phrases was tried, and read by voices nothing was
// adjusted on: `prova` had been looked at by then.
const list = (text) => text.trim().split('\n').map((line) => { const [say, events] = line.split('=').map((part) => part.trim()); return { say, events: events ? events.split(' ') : [] }; });
FRASES.pt.prova2 = list(`
semínima sol, duas colcheias lá si = G4 A8 B8
dó, dó, sol, sol, lá, lá, sol = C_ C_ G_ G_ A_ A_ G_
agora mi bemol = Eb_
fá, mi, ré, dó = F_ E_ D_ C_
mínima lá, mínima sol = A2 G2
semibreve de dó = C1
põe um ré sustenido = D#_
pausa de colcheia = R8
si, lá, sol, lá, si, si, si = B_ A_ G_ A_ B_ B_ B_
semicolcheias mi fá sol lá, semínima si = E16 F16 G16 A16 B4
um sol de três tempos = G2.
apaga = @undo
repete = @repeat
vai pro compasso doze = @goto:12
toca = @start
acorde de fá, lá e dó = F_+A+C
semínima pontuada ré, colcheia mi = D4. E8
colcheia sol, colcheia fá, semínima mi = G8 F8 E4
não, era si bemol = @fix:Bb
tercina de colcheias, sol lá si = G8t A8t B8t
agora dó sustenido, ré, mi = C#_ D_ E_
depois vem um fá de dois tempos = F2
ré, ré, mi, ré, sol, fá sustenido = D_ D_ E_ D_ G_ F#_
lá semínima, sol semínima, fá mínima = A4 G4 F2
volta pro compasso um = @goto:1
uma oitava acima = @up
mínima si bemol = Bb2
mi, sol, dó = E_ G_ C_
pausa de um tempo, depois sol = R4 G4
espera = @wait`);
FRASES.en.prova2 = list(`
quarter note G, two eighth notes A and B = G4 A8 B8
C, C, G, G, A, A, G = C_ C_ G_ G_ A_ A_ G_
now E flat = Eb_
F, E, D, C = F_ E_ D_ C_
half note A, half note G = A2 G2
whole note C = C1
put a D sharp = D#_
eighth rest = R8
B, A, G, A, B, B, B = B_ A_ G_ A_ B_ B_ B_
sixteenth notes E F G A, quarter note B = E16 F16 G16 A16 B4
a G for three beats = G2.
undo = @undo
repeat that = @repeat
go to measure twelve = @goto:12
play = @start
chord with F, A and C = F_+A+C
dotted quarter D, eighth E = D4. E8
eighth G, eighth F, quarter E = G8 F8 E4
no, B flat = @fix:Bb
triplet eighth notes, G A B = G8t A8t B8t
then C sharp, D, E = C#_ D_ E_
and an F for two beats = F2
D, D, E, D, G, F sharp = D_ D_ E_ D_ G_ F#_
A quarter, G quarter, F half = A4 G4 F2
back to measure one = @goto:1
octave up = @up
half note B flat = Bb2
E, G, C = E_ G_ C_
a quarter rest, then G = R4 G4
wait = @wait`);
FRASES.pt.conversa2 = list(`
vamos lá então
só um instante por favor
me dá um copo de água
se você quiser a gente vai amanhã
faz sol hoje em São Paulo
eu dou aula de piano na quarta
meu filho tem oito anos
o tempo está bom
acho que ele já foi embora
tira o prato da mesa
a música é linda demais
que horas são agora
não sei se vai dar tempo
pode deixar que eu faço
oi tudo bem com você
ela mora lá perto da praia
o menino caiu da escada
liga para mim mais tarde
hoje tem ensaio às sete
esse violão está desafinado
vou tomar um banho rápido
a mínima hoje foi de doze graus
nossa que frio
fecha a porta por favor`);
FRASES.en.conversa2 = list(`
let us go then
just a moment please
can you give me a glass of water
if you want we can go tomorrow
it is sunny in London today
I teach piano on Wednesdays
my son is eight years old
the weather is nice
I think he has already left
take the plate off the table
that song is so beautiful
what time is it now
I am not sure we have time
do not worry I will do it
hi how are you doing
she lives there near the beach
the boy fell down the stairs
call me later today
rehearsal is at seven tonight
this guitar is out of tune
I am going to take a quick shower
the bus was half empty
wow it is cold
close the door please`);


// Item L26b: tunes, which say a note again far more often than the phrases above. `melodia` was for adjusting how a reading is chosen;
// `melodia2` was only scored, with voices nothing was adjusted on.
FRASES.pt.melodia = list(`
sol sol lá sol dó si = G_ G_ A_ G_ C_ B_
sol sol lá sol ré dó = G_ G_ A_ G_ D_ C_
mi mi mi, mi mi mi = E_ E_ E_ E_ E_ E_
mi sol dó ré mi = E_ G_ C_ D_ E_
fá fá fá fá fá mi mi mi = F_ F_ F_ F_ F_ E_ E_ E_
ré ré mi fá fá mi ré ré = D_ D_ E_ F_ F_ E_ D_ D_
lá lá si dó dó = A_ A_ B_ C_ C_
dó dó ré ré mi mi, fá mínima = C_ C_ D_ D_ E_ E_ F2
colcheias sol sol sol, mínima mi bemol = G8 G8 G8 Eb2
si si dó ré ré dó si lá = B_ B_ C_ D_ D_ C_ B_ A_
ré ré colcheias, ré semínima, sol semínima = D8 D8 D4 G4
dó mi mi sol sol mi semínimas = C4 E4 E4 G4 G4 E4
lá lá lá fá dó = A_ A_ A_ F_ C_
mi mi ré ré, dó mínima = E_ E_ D_ D_ C2
si lá lá sol sol fá sustenido = B_ A_ A_ G_ G_ F#_
ré ré ré ré mínimas = D2 D2 D2 D2
fá sol sol lá lá si bemol = F_ G_ G_ A_ A_ Bb_
mi ré dó ré mi mi mi = E_ D_ C_ D_ E_ E_ E_
ré ré ré mi sol sol = D_ D_ D_ E_ G_ G_
semicolcheias dó dó dó ré = C16 C16 C16 D16
lá semínima pontuada, sol colcheia, fá mínima = A4. G8 F2
sol sol fá fá mi mi ré = G_ G_ F_ F_ E_ E_ D_`);
FRASES.pt.melodia2 = list(`
mi mi fá sol sol fá mi ré = E_ E_ F_ G_ G_ F_ E_ D_
dó dó ré mi = C_ C_ D_ E_
mi semínima pontuada, ré colcheia, ré mínima = E4. D8 D2
dó dó sol sol lá lá, sol mínima = C_ C_ G_ G_ A_ A_ G2
fá fá mi mi ré ré semínimas, dó mínima = F4 F4 E4 E4 D4 D4 C2
sol sol ré ré mi mi, ré mínima = G_ G_ D_ D_ E_ E_ D2
dó dó si si lá lá sol = C_ C_ B_ B_ A_ A_ G_
lá sol lá lá sol lá = A_ G_ A_ A_ G_ A_
mi fá sol sol sol lá sol = E_ F_ G_ G_ G_ A_ G_
dó ré ré mi mi fá fá semínimas = C4 D4 D4 E4 E4 F4 F4
ré si si lá lá sol = D_ B_ B_ A_ A_ G_
mi mi mi ré ré dó = E_ E_ E_ D_ D_ C_
colcheias dó dó ré ré mi mi = C8 C8 D8 D8 E8 E8
sol mi mi, fá ré ré = G_ E_ E_ F_ D_ D_
si bemol si bemol lá lá sol = Bb_ Bb_ A_ A_ G_
fá fá sol lá lá sol, fá mínima = F_ F_ G_ A_ A_ G_ F2
sol sol sol sol colcheias = G8 G8 G8 G8
ré fá fá mi ré ré = D_ F_ F_ E_ D_ D_`);
FRASES.en.melodia = list(`
G G A G C B = G_ G_ A_ G_ C_ B_
E E E, E E E = E_ E_ E_ E_ E_ E_
E G C D E = E_ G_ C_ D_ E_
D D E F F E D D = D_ D_ E_ F_ F_ E_ D_ D_
C C D D E E, F half note = C_ C_ D_ D_ E_ E_ F2
eighth notes G G G, half note E flat = G8 G8 G8 Eb2
C E E G G E quarter notes = C4 E4 E4 G4 G4 E4
B A A G G F sharp = B_ A_ A_ G_ G_ F#_
D D D D half notes = D2 D2 D2 D2
G G F F E E D = G_ G_ F_ F_ E_ E_ D_`);
FRASES.en.melodia2 = list(`
E E F G G F E D = E_ E_ F_ G_ G_ F_ E_ D_
C C G G A A, G half note = C_ C_ G_ G_ A_ A_ G2
F F E E D D quarter notes, C half note = F4 F4 E4 E4 D4 D4 C2
C C B B A A G = C_ C_ B_ B_ A_ A_ G_
E F G G G A G = E_ F_ G_ G_ G_ A_ G_
D B B A A G = D_ B_ B_ A_ A_ G_
eighth notes C C D D E E = C8 C8 D8 D8 E8 E8
G E E, F D D = G_ E_ E_ F_ D_ D_
G G G G eighth notes = G8 G8 G8 G8`);

if (import.meta.url === `file://${process.argv[1]}`) console.log(JSON.stringify(FRASES));
