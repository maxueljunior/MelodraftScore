// Item L26a1 (voice dictation, disposable branch): what a person would say to someone writing the score for them, and
// what should be written. Each line is "phrase => events". The events, one per note:
//   C4 a quarter C, F#8 an eighth F sharp, Bb2 a half B flat, C4. dotted, C8t in a triplet, R4 a rest, C_ with the
//   duration already chosen, C2+E+G a chord. Commands: @fix:F# (the last note becomes F sharp), @undo, @repeat,
//   @goto:8, @play (from the selection), @start (the score from its start), @wait, @go, @up and @down (the last note, by an octave).
//   Octaves: @octave:5 is where the notes go from now on; C_@5 a note of another one, and of the rest of its phrase; B_@> and
//   B_@< one octave over and under where the notes go.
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
const list = (text) => text.trim().split('\n').map((line) => { const [say, events] = line.split(' = ').map((part) => part.trim()); return { say, events: events ? events.split(' ') : [] }; });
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

// Item L26c: the octave one works in, and a note of another. The events have MuseScore's numbers: "oitava três", as in Brazil, is the 4. `oitava` was for adjusting; `oitava2` was only scored, with voices nothing
// was adjusted on.
FRASES.pt.oitava = list(`
oitava cinco = @octave:6
oitava do dó quatro = @octave:5
na oitava do dó três = @octave:4
dó cinco = @octave:6
dó seis = @octave:7
muda para a oitava seis = @octave:7
quarta oitava = @octave:5
coloca na oitava sétima do dó = @octave:8
oitava do dó central = @octave:4
vai para o dó três = @octave:4
sobe para a oitava cinco = @octave:6
si uma oitava acima = B_@>
lá, uma oitava abaixo = A_@<
dó agudo = C_@>
fá sol lá grave = F_ G_ A_@<
dó cinco, ré, mi = C_@6 D_@6 E_@6
sol cinco = G_@6
dó, ré, mi, fá, sol, lá, si, dó cinco = C_ D_ E_ F_ G_ A_ B_ C_@6
oitava quatro, dó, ré, mi, fá = @octave:5 C_ D_ E_ F_
dó quatro, dó, ré, mi, fá, sol = @octave:5 C_ D_ E_ F_ G_
uma oitava acima, dó, ré, mi = C_@> D_@> E_@>
si bemol cinco, colcheia = Bb8@6
fá sustenido quatro, sol, lá = F#_@5 G_@5 A_@5
não, era si uma oitava acima = @fix:B@>
mínima dó cinco = C2@6
lá, si, dó cinco, si quatro = A_ B_ C_@6 B_@5
dó ré mi, oitava cinco, fá sol = C_ D_ E_ @octave:6 F_ G_
sol sol, na oitava do dó três, mi mi colcheias = G8 G8 @octave:4 E8 E8
lá si, muda para a oitava cinco, dó ré = A_ B_ @octave:6 C_ D_
três colcheias, dó ré mi = C8 D8 E8
dó ré mi, três colcheias fá sol lá = C_ D_ E_ F8 G8 A8
sol sustenido, lá sustenido, si sustenido = G#_ A#_ B#_
ré sustenido, mi sustenido, colcheias = D#8 E#8
mi uma oitava acima = E_@>`);
FRASES.pt.oitava2 = list(`
oitava três = @octave:4
oitava do dó seis = @octave:7
dó quatro = @octave:5
troca para a oitava quatro = @octave:5
quinta oitava = @octave:6
escreve na oitava cinco = @octave:6
volta para a oitava quatro = @octave:5
muda para o dó cinco = @octave:6
oitava dois = @octave:3
sol uma oitava acima = G_@>
mi uma oitava abaixo = E_@<
ré cinco = D_@6
mi cinco, fá, sol = E_@6 F_@6 G_@6
sol, lá, si, dó cinco, ré, mi = G_ A_ B_ C_@6 D_@6 E_@6
dó três, dó, mi, sol = @octave:4 C_ E_ G_
oitava cinco, sol, fá, mi, ré = @octave:6 G_ F_ E_ D_
lá bemol três = Ab_@4
sol grave = G_@<
mi agudo, semínima = E4@>
colcheias dó ré mi fá sol lá si dó cinco = C8 D8 E8 F8 G8 A8 B8 C8@6
não, era dó cinco = @fix:C@6
ré cinco, colcheia, si quatro, colcheia = D8@6 B8@5
fá sustenido uma oitava acima = F#_@>
semínima lá, mínima dó cinco = A4 C2@6
mi fá sol, oitava cinco, dó ré = E_ F_ G_ @octave:6 C_ D_
dó si lá, na oitava três, sol fá = C_ B_ A_ @octave:4 G_ F_
colcheias sol lá, oitava do dó seis, dó dó = G8 A8 @octave:7 C8 C8`);
FRASES.en.oitava = list(`
octave five = @octave:5
C four = @octave:4
C five = @octave:5
go to octave three = @octave:3
in octave six = @octave:6
fourth octave = @octave:4
middle C octave = @octave:4
B an octave up = B_@>
A, an octave lower = A_@<
high C = C_@>
low G = G_@<
C five, D, E = C_@5 D_@5 E_@5
G five = G_@5
C, D, E, F, G, A, B, C five = C_ D_ E_ F_ G_ A_ B_ C_@5
octave four, C, D, E, F = @octave:4 C_ D_ E_ F_
B flat five, eighth note = Bb8@5
F sharp four, G, A = F#_@4 G_@4 A_@4
no, it was B an octave up = @fix:B@>
half note C five = C2@5
A, B, C five, B four = A_ B_ C_@5 B_@4
three eighth notes, C D E = C8 D8 E8
C D E, octave five, F G = C_ D_ E_ @octave:5 F_ G_
A B, go to octave five, C D = A_ B_ @octave:5 C_ D_`);
FRASES.en.oitava2 = list(`
octave three = @octave:3
C six = @octave:6
go to octave four = @octave:4
fifth octave = @octave:5
go back to octave four = @octave:4
G an octave up = G_@>
E an octave down = E_@<
D five = D_@5
E five, F, G = E_@5 F_@5 G_@5
G, A, B, C five, D, E = G_ A_ B_ C_@5 D_@5 E_@5
octave five, G, F, E, D = @octave:5 G_ F_ E_ D_
A flat three = Ab_@3
low A = A_@<
eighth notes C D E F G A B C five = C8 D8 E8 F8 G8 A8 B8 C8@5
no, C five = @fix:C@5
F sharp an octave up = F#_@>
quarter note A, half note C five = A4 C2@5
E F G, octave five, C D = E_ F_ G_ @octave:5 C_ D_
C B A, in octave three, G F = C_ B_ A_ @octave:3 G_ F_`);


// Item L26f: how long the notes are, said by itself. `figura` was for adjusting; `figura2` only for measuring, with voices kept apart.
FRASES.pt.figura = list(`
semínima = @duration:4
semicolcheia = @duration:16
semibreve = @duration:1
colcheias = @duration:8
agora semicolcheias = @duration:16
muda para colcheia = @duration:8
muda para mínima = @duration:2
troca para semicolcheias = @duration:16
semínima pontuada = @duration:4.
fusa = @duration:32
quero semínimas = @duration:4
não, era semínima = @fix:4
não, era uma semicolcheia = @fix:16
não, eram semínimas = @fixall:4
dó ré mi fá em colcheias = C8 D8 E8 F8
sol em semínima = G4
semicolcheia, sol lá si dó = G16 A16 B16 C16
mínima de pausa = R2
dó ré mi, muda para semicolcheia, fá sol = C_ D_ E_ F16 G16
mi, dó, si = E_ C_ B_
si, mínima = B2
não, era si bemol = @fix:Bb
não, era sol mínima = @fix:G2
`);
FRASES.pt.figura2 = list(`
mínima = @duration:2
colcheia = @duration:8
semínimas = @duration:4
semicolcheias = @duration:16
agora colcheias = @duration:8
agora em semínimas = @duration:4
muda para semínima = @duration:4
muda para semicolcheia = @duration:16
troca para mínima = @duration:2
muda para semibreve = @duration:1
colcheia pontuada = @duration:8.
mínima pontuada = @duration:2.
fusas = @duration:32
usa semicolcheias = @duration:16
não, era colcheia = @fix:8
não, era mínima = @fix:2
não, era uma semibreve = @fix:1
não, eram colcheias = @fixall:8
lá si dó ré em semicolcheias = A16 B16 C16 D16
mi em mínima = E2
fusa, dó ré mi fá = C32 D32 E32 F32
colcheia de pausa = R8
sol lá, muda para colcheias, si dó = G_ A_ B8 C8
não, era lá bemol = @fix:Ab
`);
FRASES.en.figura = list(`
quarter note = @duration:4
sixteenth notes = @duration:16
whole note = @duration:1
now eighth notes = @duration:8
switch to quarter notes = @duration:4
change to half notes = @duration:2
dotted quarter note = @duration:4.
thirty-second notes = @duration:32
make it quarter notes = @duration:4
no, it was a quarter note = @fix:4
no, eighth notes = @fixall:8
C D E F in eighth notes = C8 D8 E8 F8
C D E, switch to sixteenth notes, F G = C_ D_ E_ F16 G16
no, it was B flat = @fix:Bb
`);
FRASES.en.figura2 = list(`
eighth notes = @duration:8
half note = @duration:2
sixteenth note = @duration:16
quarter notes = @duration:4
now sixteenth notes = @duration:16
switch to eighth notes = @duration:8
change to a whole note = @duration:1
dotted half note = @duration:2.
use eighth notes = @duration:8
no, it was an eighth note = @fix:8
no, it was a half note = @fix:2
no, sixteenth notes = @fixall:16
G A B C in sixteenth notes = G16 A16 B16 C16
G F, switch to eighth notes, C D = G_ F_ C8 D8
no, it was A flat = @fix:Ab
`);

// Item L26f too: the rest of the note input toolbar. `marca` for adjusting, `marca2` only for measuring.
FRASES.pt.marca = list(`
dó ré mi em staccato = C_~s D_~s E_~s
sol com acento = G_~a
lá tenuto = A_~t
dó ré mi fá ligadas = C_~( D_ E_ F_~)
dó mínima ligada com uma semínima = C2 C4~=
fá bequadro = Fn_
dó dobrado sustenido = C##_
quintina de semicolcheias, dó ré mi fá sol = C16t5 D16t5 E16t5 F16t5 G16t5
acorde de dó maior = C_+E+G
acorde de lá menor = A_+C+E
voz dois = @voice:2
mão esquerda = @staff:low
na mão direita, dó mi sol = @staff:high C_ E_ G_
clave de fá = @staff:low
próximo compasso = @goto:+
apaga a última nota = @drop
liga essas notas = @marks:()
staccato = @marks:s
inverte a haste = @flip
`);
FRASES.pt.marca2 = list(`
sol lá si em staccato = G_~s A_~s B_~s
mi com acento = E_~a
ré staccato = D_~s
fá marcato = F_~m
sol lá si dó ligadas = G_~( A_ B_ C_~)
sol mínima ligada com uma colcheia = G2 G8~=
si bequadro = Bn_
fá natural = Fn_
si dobrado bemol = Bbb_
sextina de semicolcheias, sol lá si dó ré mi = G16t6 A16t6 B16t6 C16t6 D16t6 E16t6
acorde de sol maior = G_+B+D
acorde de ré menor = D_+F+A
segunda voz = @voice:2
na voz um, dó ré = @voice:1 C_ D_
mão direita = @staff:high
na mão esquerda, sol ré sol = @staff:low G_ D_ G_
clave de sol = @staff:high
compasso anterior = @goto:-
apaga a última = @drop
liga isso = @marks:()
prolonga = @marks:=
com acento = @mark:a
`);
FRASES.en.marca = list(`
C D E staccato = C_~s D_~s E_~s
G with an accent = G_~a
C D E F slurred = C_~( D_ E_ F_~)
half note C tied to a quarter note = C2 C4~=
F natural = Fn_
C double sharp = C##_
a C major chord = C_+E+G
voice two = @voice:2
left hand = @staff:low
in the right hand, C E G = @staff:high C_ E_ G_
next measure = @goto:+
delete the last note = @drop
staccato = @marks:s
`);
FRASES.en.marca2 = list(`
G A B staccato = G_~s A_~s B_~s
D with an accent = D_~a
G A B C slurred = G_~( A_ B_ C_~)
half note G tied to an eighth note = G2 G8~=
B natural = Bn_
B double flat = Bbb_
quintuplet, C D E F G = C_t5 D_t5 E_t5 F_t5 G_t5
a G major chord = G_+B+D
a D minor chord = D_+F+A
voice one = @voice:1
right hand = @staff:high
in the left hand, G D G = @staff:low G_ D_ G_
bass clef = @staff:low
previous measure = @goto:-
slur those notes = @marks:()
flip the stem = @flip
`);

if (import.meta.url === `file://${process.argv[1]}`) console.log(JSON.stringify(FRASES));

// Item L26g: from one instrument to another
FRASES.pt.instrumento = list(`
vai para o violino = @part:violin
troca para a flauta = @part:flute
vai para o oboé, dó ré mi = @part:oboe C_ D_ E_
violoncelo = @part:cello
piano, sol lá si = @part:piano G_ A_ B_
violino dois = @part:violin:2
segundo violino, sol lá = @part:violin:2 G_ A_
flauta, três colcheias dó ré mi = @part:flute C8 D8 E8
próximo instrumento = @part:+
instrumento anterior = @part:-
instrumento dois = @part::2
troca de instrumento = @part:+
volta para o piano, mão esquerda, dó sol = @part:piano @staff:low C_ G_
vai para o oboé, compasso nove = @part:oboe @goto:9
mão esquerda, no compasso três, dó sol = @staff:low @goto:3 C_ G_
vai para o compasso cinco, mão esquerda = @goto:5 @staff:low
`);
FRASES.en.instrumento = list(`
go to the violin = @part:violin
switch to the flute = @part:flute
go to the oboe, C D E = @part:oboe C_ D_ E_
cello = @part:cello
piano, G A B = @part:piano G_ A_ B_
violin two = @part:violin:2
second violin, G A = @part:violin:2 G_ A_
flute, C D E = @part:flute C_ D_ E_
next instrument = @part:+
previous instrument = @part:-
instrument two = @part::2
back to the piano, left hand, C G = @part:piano @staff:low C_ G_
go to the oboe, measure nine = @part:oboe @goto:9
left hand, at measure three, C G = @staff:low @goto:3 C_ G_
go to measure five, left hand = @goto:5 @staff:low
`);
