# Escrever falando, segunda tentativa: só frases de música (L26a1c)

23/12/2026. Prova feita sem mexer no app, neste branch descartável. A meta continua **95% das notas certas**. Só português; o inglês foi medido depois, já no app (abaixo).

## Resposta curta

- **Quase na meta: 94,7% com som limpo e 93,7% em sala**, em 30 frases e 3 vozes que não serviram para nenhum ajuste. Nas mesmas gravações, o método anterior (Vosk) faz 83,1% e 77,3%.
- **Com vozes mais difíceis ainda cai:** 92,6% limpo e 83% em sala.
- **Conversa ainda escreve notas demais:** 3 de 24 gravações de pessoas falando de outros assuntos. O microfone só pode ouvir quando a pessoa liga.
- **Falta a voz de uma pessoa de verdade ditando.** Todas as vozes de ditado são sintéticas.

## O que mudou

O reconhecedor (Whisper pequeno, que roda no navegador) só pode escrever frases que um músico diria: `gramatica.py` descreve essas frases. "Sustenido" só vem depois de uma nota, "tempos" só depois de "de dois". Antes ele escrevia "sou, sou, lá" ou "sem mínima".

## Notas certas em português

| Reconhecedor | Vozes e frases novas, limpo | Novas, sala | Vozes difíceis, limpo | Vozes difíceis, sala |
|---|---|---|---|---|
| **Whisper pequeno com gramática** (249 MB) | **94,7%** | **93,7%** | **92,6%** | **83,0%** |
| Whisper mínimo com gramática (77 MB) | 88,4% | não medido | não medido | não medido |
| Vosk (31 MB), o anterior | 83,1% | 77,3% | 72% | 66% |
| IA do Google na nuvem (`gemini-3.5-flash-lite`) | não medido | não medido | 81,9% | não medido |

- "Vozes e frases novas": 207 notas por lugar. Olhei só os totais, nunca os erros, para poder usar de novo.
- "Vozes difíceis": as vozes nunca foram usadas em ajuste, mas eu vi os erros nestas frases ao escrever a gramática. São 94 notas por lugar. O Vosk ali usa três velocidades de fala, e os outros só a normal.
- A IA na nuvem recebeu a explicação de que era ditado de música e a lista de palavras. Pagar um serviço, portanto, não resolveria.

## Conversa que vira nota

O corte compara o que o reconhecedor escreveria livremente com a frase de música. Com ele, 2 de 24 frases sintéticas e 3 de 24 gravações de pessoas escreveram algo (o Vosk: 1 de 300). O corte custa meio ponto no acerto limpo (94,2%). As amostras são pequenas.

## O que não foi medido

- **Uma pessoa de verdade ditando.** É o que mais pesa.
- **Tempo no celular.** Num núcleo de um servidor, cada frase leva de 4 a 6 segundos. No navegador com placa de vídeo deve ser menos, e num celular simples pode ser mais.
- **O download.** 249 MB na primeira vez é muito para um app que hoje abre com 5 MB.
- **O microfone longe.** (O inglês foi medido depois, abaixo.)

## No app (L26b, 23/12/2026)

O mesmo reconhecedor, agora dentro do navegador (`leve/src/voice/`), medido com `ouvir_app.mjs` nas mesmas gravações guardadas. Todas as vozes são sintéticas.

| O que | Português | Inglês |
|---|---|---|
| Notas certas, som limpo | 91,3% (207 notas) | 94,3% (141 notas) |
| Notas certas, sala | 91,3% | 91,5% |
| Notas certas com o corte de conversa ligado, os dois lugares | **91,3%** | **89,4%** |
| Pessoas falando de outra coisa que viraram nota | **0 de 75** | **0 de 75** |

- **O português ficou 3,4 pontos abaixo da referência em Python com som limpo (94,7%): a meta de no máximo 1 ponto não foi cumprida.** São 2 frases em 90. As duas versões acertam as mesmas 79 e erram juntas 9. A referência usa outro formato do mesmo modelo.
- **Ouvir os 30 segundos inteiros não ajuda:** 90,8%, e o som leva cerca de dez vezes mais para ser lido. Descartado.
- **O corte de conversa** (`talk.ts`) foi ajustado com metade das gravações de pessoas e com as frases de prática, e medido com a outra metade. Em inglês ele rejeitava ditados certos, porque o Whisper abrevia ("F#", "4/8 notes"); as duas escritas passaram a usar a mesma forma curta. Depois disso, as frases finais em inglês foram medidas pela segunda vez.
- **O inglês fica como "em teste"**, por estar abaixo de 90%.
- **Tempo** neste servidor, da pausa até a nota escrita: perto de 2 s; o pior caso, uns 3,2 s. No Safari e no Firefox, cerca de 1,7 vez mais. Num notebook comum e num celular, não medido.
- **O modelo leve**: abaixo, medido no app.

### Melodias com notas repetidas (23/12/2026)

As frases acima quase não repetem notas. Uma melodia repete ("sol sol lá lá"), e o Whisper engolia a segunda, ou a repetia sem parar. Frases novas: `melodia` (prática) e `melodia2` (medida só com as vozes guardadas).

| Notas certas, som limpo e sala juntos | Antes | Agora | Modelo leve, agora |
|---|---|---|---|
| Português, `melodia2` (654 notas) | 68,5% | **86,9%** | 74,5% |
| Português, `prova2` (414 notas) | 91,3% | **93,2%** | 83,6% |
| Inglês, `melodia2` (348 notas) | 71,8% | **81,9%** | 73,0% |
| Inglês, `prova` (282 notas) | 92,9% | **93,3%** | 87,6% |

Com o corte de conversa ligado: português 86,9% e 93,0%; inglês 81,9% e 89,4%. Pessoas falando de outra coisa que viraram nota: 0 de 150 em português, 1 de 150 em inglês.

**A primeira voz de verdade:** em 23/12/2026 o usuário testou na página privada e disse que "escreveu quase tudo". Não há contagem das notas, nem se sabe ainda o que falhou.

- **O que mudou** em `whisper.ts`: uma nota dita de novo ganha um empurrão na busca (`AGAIN`); as leituras são comparadas por palavra, e não por pedaço, porque as vírgulas faziam ganhar a leitura errada; e uma nota repetida mais de 4 vezes só vale se o Whisper, livre, escreve parecido (`ALIKE`).
- **Parte do ganho é regra, não ouvido:** "dó dó ré, mi mínima" agora faz só o mi mínima, e "colcheias", no plural, vale para todas. Cerca de 14 dos 18 pontos do português vêm daí, e as frases de prova foram escritas com essa regra.
- **A última mudança** (`ALIKE`) nasceu de erros vistos no app com as vozes guardadas. Não mudou o acerto; as notas a mais caíram de 5,2% para 3,4%.
- **Frases inteiras certas ainda são poucas nas melodias:** 47,2% em português e 29,6% em inglês.
- **Contar as sílabas pelo som** (certo em 55% das frases, erro de no máximo uma em 84%) não ajudou a escolher a leitura. Descartado.
- **"Ré ré" sai destas vozes como "cheche"**, e o Whisper livre também não entende. Pode ser só da voz sintética; falta uma pessoa dizendo.
- **O modelo leve é o primeiro que o celular oferece, e erra bem mais.** Falta medir o completo num celular de verdade para decidir a troca.

### A oitava (L26c, 23/12/2026)

No teste do usuário, "si uma oitava acima" não escreveu a nota certa. Agora todas as notas ficam na oitava escolhida (dó a si), por voz ou pelos botões da faixa, até a pessoa mudar: "oitava quatro", "dó quatro", também no meio da frase. "Si uma oitava acima", "sol cinco" e "dó agudo" valem só para aquela nota. Frases novas: `oitava` (prática) e `oitava2` (só para medir, com as vozes guardadas).

| Notas certas, som limpo e sala juntos | Primeira medida | Agora | Com o corte de conversa | Modelo leve, agora |
|---|---|---|---|---|
| Português, `oitava2` (384 notas) | 89,6% | **96,9%** | 95,8% | 90,4% |
| Inglês, `oitava2` (288 notas) | 87,5% | **95,1%** | 94,4% | 90,6% |

- **Só a primeira medida é limpa.** Eu vi os erros dela antes de corrigir; a coluna "Agora" usa as mesmas frases e vozes. Nas vozes de prática o português foi de 87,4% para 88,9%: uma delas (jeff) erra quase todas as frases com "dó seis" e "dó agudo".
- **O que mudou:** o reconhecedor pode escrever "5" no lugar de "cinco", como o Whisper prefere; "si sustenido" e "mi sustenido" perdem um pouco na busca (`RARE`), porque "si, dó cinco" soava assim (ditos de propósito, continuam certos em 6 de 6 gravações cada); "mínima oitava abaixo" é "mi uma oitava abaixo". Em inglês, "eight notes" é "eighth notes".
- **As outras frases não pioraram:** `prova2` 93,5% e `melodia2` 86,2% em português (antes 93,2% e 86,9%); `prova` 93,3% e `melodia2` 84,5% em inglês (antes 93,3% e 81,9%). Diferenças de até um ponto são do acaso: a mesma gravação muda de leitura quando duas estão empatadas.
- **Conversa de pessoas que virou nota:** 0 de 150 em cada idioma.
- **O que ainda falha:** "dó três" (soa como "dó, ré"; "oitava três" funciona) e "si quatro, colcheia" ("e quatro colcheias").
- **O número da oitava em português é o brasileiro (L26d):** o dó central é o dó 3, na fala e na faixa. O usuário tinha escolhido o dó 4 do MuseScore; depois de testar, mostrou uma imagem com o dó central como dó 3, e a escolha mudou. Em inglês ele continua C4, e a barra de baixo do app mostra sempre o número do MuseScore. Os eventos (`@octave:4`) também têm o número do MuseScore; `understand.ts` faz a troca (`MIDDLE`).
- **A faixa tem clave de fá** da oitava 2 para baixo: cada nota aparece no lugar em que um pianista a lê. O "8" na clave só fica na oitava 0 e da 5 para cima.

### Barulho e demora (L26d, 23/12/2026)

O usuário testou e disse que o microfone pegava muito ruído dos lados e às vezes demorava. As duas queixas eram, em boa parte, o mesmo defeito: com barulho, o app não percebia o fim da frase, e tudo o que se ouvia em volta entrava na fila na frente da voz.

Medido com `ruido.mjs`: 6 vozes guardadas (3 em cada idioma) ditando frases seguidas, com um barulho que nunca para, 12 dB mais baixo que a voz. "Antes" é a versão da L26c. O redutor de ruído do navegador não entra nesta conta.

| Barulho em volta | Fim percebido em 1 s: antes | Agora | Notas certas (português): antes | Agora | Notas a mais: antes | Agora |
|---|---|---|---|---|---|---|
| Silêncio | 100% | 100% | 92,5% | 91,2% | 0% | 0% |
| Ventilador | 41% | **100%** | 88,1% | 84,9% | 94% | **0%** |
| Teclas e batidas | 8% | **100%** | 80,5% | **90,6%** | 158% | **0%** |
| Rua | 45% | **92%** | 86,8% | **89,3%** | 19% | **0%** |
| TV ou várias pessoas | 11% | **80%** | 37,1% | **76,7%** | 266% | **0%** |
| Uma pessoa falando ao lado | 12% | **58%** | 58,5% | **73,6%** | 70% | **3,8%** |

- "Notas a mais" são quase todas das frases vizinhas, emendadas porque o fim não era percebido. As notas certas são de uma amostra pequena (159 por linha): uma diferença de 2 ou 3 pontos é de 3 a 5 notas.
- **Metas:** o fim da frase com ventilador e teclas (95%) e com TV ou pessoas (80%) foi cumprido. **Uma pessoa sozinha falando ao lado ficou em 58%**: se fala tão alto e tão perto quanto quem dita, não há como separar. Para isso há o aviso na faixa: "Muito barulho. Segure o microfone para falar."
- **Com 6 dB (barulho a metade da voz) ainda falha:** 42% com várias pessoas e 34% com uma. Com 20 dB, 98% e 92%.
- **O que mudou:** `phrases.ts` mede o barulho constante pelo momento mais quieto dos últimos 2 s, ignora batidas mais curtas que uma palavra, aprende a altura da voz de quem dita (pelas frases que viraram música) e a do resto da sala. O detector de fala (Silero) não foi preciso.
- **Conversa ao lado gasta menos:** o reconhecedor desiste no meio quando o que se ouve é claramente conversa (`isTalk`) ou só barulho (`isNoise`). Em 300 gravações de pessoas, a escrita foi de 269 para 103 linhas de trabalho, contra 105 de uma frase ditada. O som é mais longo que o de uma frase, e por isso cada uma ainda leva 1,5 s contra 1 s (antes, 3,5 s). Nenhuma das 300 virou nota.
- **O acerto no silêncio não mudou** nas 2.370 notas em português e inglês das frases guardadas: `prova2` 93,5%, `melodia2` 86,2%, `oitava2` 96,9%; em inglês, 93,3%, 84,2% (antes 84,5%) e 95,1%.

**A demora, na página de teste** (moldura igual à do claude.ai, um núcleo só), do fim da voz até as notas escritas, numa frase de 8 notas dita três vezes:

| Em volta | Antes | Agora |
|---|---|---|
| Silêncio | 3,9 a 5 s | 3,9 a 5,9 s |
| Ventilador | 5,4 a 23,9 s, com notas a mais | 4 a 5,8 s |
| TV ligada | nada em 40 s em 2 de 3 vezes | 4,5 a 6,3 s |

- **A meta de 3 s não foi cumprida, e no silêncio nada mudou.** De uns 4 s de trabalho, 1,4 s é ouvir e 2,2 s é escrever, quase tudo em contas do próprio modelo; não sobrou trabalho repetido para cortar.
- **Cortes testados e descartados por perderem acerto:** menos leituras ao mesmo tempo (5 em vez de 8: um terço mais rápido, mas perde de 5 a 11 pontos com som de sala); ler a dica uma vez só (5 a 6 pontos); dica mais curta (6 a 11 pontos); adivinhar pedaços à frente (não ganha tempo).
- **O que ainda pode acelerar sem perder acerto:** uma compilação do `onnxruntime-web` com SIMD relaxado, que o pacote não traz (feita depois: L26e, abaixo), ou a placa de vídeo (outro formato do modelo). No app de verdade, com a página isolada, Chrome e Edge já usam vários núcleos.

### Resposta mais rápida (L26e, 23/12/2026)

As mesmas contas, feitas mais depressa: `montar_ort.sh` compila o `onnxruntime-web` 1.31.1 com SIMD relaxado, que o pacote do npm não traz. Medido no Chromium deste servidor, na mesma página de teste (um núcleo só), com a frase de 8 notas:

| | Biblioteca do pacote | Compilada |
|---|---|---|
| Trabalho por frase | 4,4 s | **3,1 s** (−31%) |
| Do fim da voz às notas escritas, em silêncio (6 vezes cada) | 4,7 a 5,5 s | **3,5 a 3,8 s** |
| Em lote, 16 frases (Node 26, um núcleo) | 3,3 s | **2,1 s** (−37%), as 16 iguais |

Na página final, com as correções abaixo (6 vezes cada): 2,8 a 3,5 s em silêncio, 2,9 a 3,3 s com ventilador, 3,0 a 4,1 s com TV. **A meta de 3 s foi quase cumprida.** O que sobra está espalhado em muitas contas pequenas.

| Notas certas, vozes guardadas | Antes | Compilada |
|---|---|---|
| Português: `prova2` / `melodia2` / `oitava2` | 93,5% / 86,2% / 96,9% | 94,7% / 87,6% / 97,1% |
| Inglês: `prova` / `melodia2` / `oitava2` | 93,3% / 84,2% / 95,1% | 92,6% / 84,2% / 95,1% |
| Conversa que virou nota | 0 de 300 | 1 de 300 (3 notas) |

- **As diferenças de acerto são do acaso** (leituras quase empatadas que trocam de lugar), para os dois lados.
- **Quem ganha:** Chrome e Edge 114, Firefox 145 e Safari 27.3 em diante, num processador com soma de produtos de 8 bits (nos Intel, AVX-VNNI). Sem isso no processador, a biblioteca usa o caminho antigo; sem SIMD relaxado no navegador, `whisper.worker.ts` baixa a do pacote. Só uma das duas é baixada (19 MB contra 15 MB).
- **Medir no Node 22 engana:** ele não faz essa soma como o Chromium, e a biblioteca volta ao caminho antigo sem avisar. Use o Node 26 ou mais novo.
- **A cada troca de versão do `onnxruntime-web`**, compilar de novo (perto de 35 minutos com 4 núcleos).

**A oitava guardada:** a página lembra a última oitava. Quem a escolheu quando o dó central era "dó 4" voltava uma oitava abaixo ("dó 2"); essa escolha antiga agora é esquecida, e a faixa abre no dó 3. Um teste com piano confere o dó central nas duas claves.

**Duas frases certas que se perdiam:**

- **"Oitava três" virava conversa** (3 vezes em 13): a escrita livre do Whisper abrevia para "8.3", e "quarta oitava" para "4/8"; as letras não batiam. Agora as abreviações contam (`talk.ts`), e a música mais provável que a escrita livre é sempre aceita. Nas gravações já medidas, as frases certas jogadas fora caíram de 26 para 15 em 1.658, sem nenhuma conversa a mais; "oitava três" passou em 16 de 16.
- **Com ventilador, a escala saía repetida** (16 vezes em 24): o ruído contava como tempo de voz, e a escala dita uma vez parecia curta demais. Agora só conta o que passa do ruído de fundo (`voicedSeconds`).

| Com barulho 12 dB abaixo da voz | Antes | Agora |
|---|---|---|
| Escala com 24 ventiladores: notas a mais | 51% | **0** |
| Escala com 24 ventiladores: inteiras certas | 12,5% | **62,5%** |
| Vozes guardadas, melodias, notas a mais: rua / TV | 6% / 24% | 0 / 20% |
| Vozes guardadas, melodias, notas certas: ventilador / rua / TV | 81,0 / 78,6 / 83,3% | 79,8 / 78,6 / 83,3% |

No silêncio nada muda (o tempo de voz é o mesmo nas 566 frases conferidas).

**A página de teste** tem limite de 256 MB no claude.ai: as duas bibliotecas e uma parte do modelo ficam compactadas nela, e um trecho só dela as abre (`DecompressionStream`). O app não usa isso.

### A figura por voz, a barra de notas e a resposta mais rápida (L26f, 24/12/2026)

O usuário pediu "semínima", "semicolcheia" e "semibreve" e nada acontecia: a palavra era ouvida e jogada fora, porque só valia junto de uma nota. Depois pediu que tudo o que se faz para inserir notas funcione por voz, sem perder rapidez, nos dois idiomas.

**O que se pode dizer agora** (português / inglês):

| | Exemplos |
|---|---|
| Figura para as próximas notas | "semínima", "muda para colcheia", "semínima pontuada" / "quarter note", "change to eighth notes", "dotted quarter" |
| Correção | "não, era mínima", "apaga a última nota" / "no, it was a half note", "delete the last note" |
| Alteração, articulação e ligadura | "fá sustenido", "com staccato", "liga essas notas" / "F sharp", "staccato", "tie these notes", "slur these notes" |
| Pausa, acorde e quiáltera | "pausa de semínima", "acorde de dó maior", "tercina dó ré mi" / "quarter rest", "C major chord", "triplet C D E" |
| Onde escrever | "mão esquerda", "voz dois", "vai para o compasso três", "oitava quatro" / "left hand", "voice two", "go to measure three", "octave five" |

**Ficou de fora:** apojaturas, figuras maiores que a semibreve ou menores que a semifusa, dois pontos de aumento, vozes além da 4, e os outros modos de entrada (só ritmo, trocar alturas, tempo real).

Frases novas: `figura` e `marca` (prática), `figura2` e `marca2` (só para medir, com as vozes guardadas).

| Notas ou pedidos certos, vozes guardadas | Português | Inglês |
|---|---|---|
| Figura (`figura2`) | 94,9% | 95,2% |
| O resto da barra (`marca2`) | 92,1% | 91,4% |
| Conversa que virou nota | 0 de 150 | 0 de 150 |

- **Inglês:** quase todos os erros são letras parecidas ("B", "D", "E", "G") numa das três vozes, que são americanas; brasileiros falando inglês não foram medidos.
- **As frases antigas**, com as palavras novas na gramática e a busca nova:

| Notas certas | Antes (L26e) | Agora |
|---|---|---|
| Português: `prova2` / `melodia2` / `oitava2` | 94,0 / 85,5 / 96,6% | 95,2 / 85,0 / 95,6% |
| Inglês: `melodia2` / `oitava2` | 83,9 / 94,8% | 83,9 / 94,4% |

**De onde vem a rapidez:**

1. **A biblioteca arrumava os pesos do modelo a cada sílaba.** Em WebAssembly, o `onnxruntime` não guarda essa arrumação, como faz nas outras plataformas. `montar_ort.sh` agora liga isso: cada passo caiu de 42 para 25 ms, com as mesmas contas.
2. **Dois reconhecedores no computador.** O leve escreve um rascunho com até 10 opções; o completo as confere de uma vez. Onde ele preferiria outra sílaba, segue só esse desvio (até dois por vez, `ASIDE`), em vez de recomeçar. Se está seguro do que saiu (`SURE`), acabou; senão, faz a busca inteira, como antes. Frase com nota repetida vai sempre para a busca inteira: é o que os dois costumam engolir juntos, por mais seguros que estejam (56 aceitas pelo atalho custaram 10 notas; 212 sem repetição, 1).

**O que foi tentado e não ficou:** aceitar o rascunho sempre (até 4 pontos a menos nas melodias); cinco hipóteses em vez de oito, e cortar cedo as que ficam para trás (pior nas notas repetidas); recomeçar do zero à primeira dúvida (o atalho quase não valia nas frases longas, que ficavam com o tempo de antes); somar várias linhas de uma vez no `onnxruntime` (7%, por 60 linhas de remendo).

**As notas a lápis:** enquanto a pessoa fala, o leve mostra na pauta azul o que já ouviu; quando o completo confirma, elas viram tinta e vão para a partitura. O rascunho nunca entra nela.

**Do fim da voz à nota**, na página de teste (moldura igual à do claude.ai, um núcleo só para o reconhecedor, processador com AVX-VNNI):

| | Antes (L26e) | Agora |
|---|---|---|
| Só a figura, nos dois idiomas | não entendia | **1,2 s** (0,8 a 1,5 s) |
| 6 a 8 notas, sem repetir | 3,4 s | 3,3 s no meio; de 1,3 a 1,8 s quando o atalho vale (4 de 9) |
| 8 notas, com notas repetidas | 3,4 s | 3,0 s |
| "colcheias dó ré mi fá sol lá si dó cinco", 4 vezes | 4,1 s | 2,6 s |

- **A meta de 2 s para 8 notas não foi atingida.** Os dois reconhecedores ficaram assim mesmo: os pedidos curtos ganham, o acerto não muda além do acaso e o rascunho a lápis depende do leve. O custo é a memória de dois modelos no computador.
- **Com a página isolada e 4 núcleos**, como no site: 0,6 s no pedido curto e perto de 2,9 s nas frases longas. Mais núcleos quase não ajudam nelas; o próximo caminho é a placa de vídeo.
- **Os botões não mudaram:** figura, oitava e desfazer respondem em 0,01 s, e escrever 8 notas já entendidas leva 0,16 s, nos dois idiomas.
- **Com ventilador, na página**, a última nota da escala ("dó") às vezes sai "sol", na versão de antes e na de agora: com os mesmos 14 sons captados, as duas responderam igual em todos.

**Download:** os modelos viajam compactados (`cortar_modelo.mjs`) e o navegador os abre: 175 MB os dois, contra 225 MB antes só do completo. O celular continua só com o leve (36 MB).

### O que a voz gasta, e a auditoria (24/12/2026)

Medido no Chromium, com o app construído. Pedido do usuário: quem não quer a voz não gasta nada com ela.

| | Antes | Agora |
|---|---|---|
| Usar o app sem abrir a voz | 0 | 0 |
| Abrir a faixa, sem aceitar | 0,1 MB | 0,1 MB |
| Aceitar | 176 MB baixados | igual |
| Fechar a faixa no meio do download | baixava até o fim | para, e ao abrir de novo diz quanto falta |
| Memória depois de fechar a faixa | cerca de 1 GB a mais, até recarregar | devolvida em 30 s: a aba volta a 0,3 GB (5 min com o microfone desligado) |
| No disco | duas cópias | uma (286 MB), com um botão para apagar |

O reconhecedor volta do disco em 1,8 s (leve) e 4,3 s (completo); o microfone abre logo e o que se diz espera. Depois de apagar, o Chrome só devolve o disco quando a página é recarregada.

**Consertado na auditoria:** um pedido e as notas ditos de um fôlego ("apaga isso, dó ré mi", "próximo compasso, dó ré mi"); compassos de qualquer número até 199 (antes, só de 1 a 12 e o 20); um compasso que não existe (escrevia por cima de outras notas); a figura, a voz e a mão, que se perdiam ao mudar de compasso; "G A" sozinho em inglês. As mesmas 918 gravações de antes (618 de música, 300 de conversa) deram as mesmas respostas.

**Continua assim:** "não, era fá, sol lá" de um fôlego corrige o fá e perde o resto. É preciso uma pausa depois da correção.

### Cada pauta no seu lugar, e ir a um instrumento (L26g, 24/12/2026)

**O defeito** (achado pelo usuário): ao trocar de mão, de voz ou de instrumento, a escrita ia para o tempo da última nota, na outra pauta, e a nota seguinte apagava uma já escrita. Agora cada pauta e cada voz lembra onde parou, e a que está vazia começa onde o trecho começou. "Vai para o compasso 9" e um clique mudam esse começo para todas. Se a pauta, o instrumento ou o compasso não existe, a faixa diz isso e nada se move.

Outros dois jeitos de perder notas, achados no caminho: no último compasso da partitura a nota nova apagava a anterior (agora nasce um compasso); e numa pauta de bateria a faixa dizia "Escrito: dó, ré, mi" sem escrever nada (agora diz que percussão não se escreve pelo nome das notas).

**Nomes de instrumento.** Certo quer dizer: foi para o lugar pedido e escreveu as notas ditas junto. Vozes sintéticas, som limpo.

| Vozes | Português | Inglês |
|---|---|---|
| Nunca usadas em ajuste (2 por idioma, 34 frases cada) | **67 de 68** | **65 de 68** |
| Usadas para ajustar as grafias (2 por idioma, 28 frases cada; as do português são difíceis) | 48 de 56 | 56 de 56 |
| A do português que mais erra quando a frase começa pelo nome ("oboé, dó ré mi") | 96 de 108 | |

- **O reconhecedor sabe quais instrumentos estão na partitura** (`namesIn`) e prefere esses nomes quando fica em dúvida; os outros ficam menos prováveis. Sem isso, as duas vozes difíceis do português acertavam 39 de 56: "flauta" saía "fusa". Pedir um instrumento que **não** está na partitura: com as quatro vozes nunca usadas em ajuste, a faixa avisa em 100 de 116 pedidos, e 3 vão parar em outro instrumento ("flautim" vira flauta, "viola" em inglês vira violino); com as vozes difíceis, 80 de 100, e 8 vão para outro. A caneta e a etiqueta mostram para onde foi, e "desfaz" volta.
- **Palavras que o modelo cortado não tem** (saxofone, trompete, tuba, "saxophone", "vibraphone") são escritas com os pedaços que ele tem, e com as grafias que o Whisper usa sozinho ("sexaphone", "tompete"): `pedacos.py`, terceiro argumento. O modelo não mudou, então ninguém baixa nada de novo.
- **"Vai para o oboé" é mais seguro que "oboé, dó ré mi"**: começando pelo nome, a primeira sílaba às vezes se perde, e as notas entram na pauta onde a caneta já estava.
- **Os nomes novos quase custaram notas.** Eles ocupavam lugar na busca, e o português caía 1 ponto. Tirar força deles já no primeiro pedaço da palavra devolvia as notas, mas aí um instrumento ausente passava por outro. Ficou assim: até o fim da palavra, o nome de um instrumento que não está na partitura tem um lugar só dele, além dos 8 da busca. Das mesmas 918 gravações de antes, 907 dão a mesma resposta; das outras 11, 6 melhoram, 4 pioram (duas são da mesma melodia, que já saía errada) e uma continua errada. As 300 de conversa não escrevem nota nem mudam de pauta, e a busca não ficou mais pesada (91,6 linhas por frase; antes, 91,7).

### Falar ou tocar na tela

Duas melodias de 8 compassos ("Ode à Alegria", 30 notas; "Brilha, Brilha, Estrelinha", 28), três vozes guardadas com som de sala, no app construído. Foi antes de "toca a partitura" entrar na gramática.

| | Tempo | Notas erradas |
|---|---|---|
| Tocando os botões de nota | 38 toques: 23 a 38 s, a 0,6 a 1 s por toque (ritmo suposto) | 0 |
| Falando, esperando cada resposta | 24 a 35 s | 1 a 11 |
| Falando sem esperar | 18 a 26 s | 1 a 11 |

- **Falar ainda não ganha do toque:** nenhuma das 12 vezes saiu inteira certa. Uma duração errada estraga as notas seguintes, e por isso os números altos.
- **O que mais falha:** "mi semínima pontuada, ré colcheia, ré mínima" e "ré ré semínimas".
- **Tempo da resposta** aqui: 1,2 a 4 s, quase sempre perto de 2,5 s. Sem a página isolada (Safari, Firefox, a página de teste do claude.ai), 4 a 6 s numa frase de 8 notas (depois da L26e, 2,8 a 3,5 s em processador recente).

## Como repetir

```bash
python ouvir_gramatica.py <pasta> pt small int8 <index.json> saida.json
```
```bash
python ouvir_nuvem.py pt gemini-3.5-flash-lite <index.json> saida.json
```
```bash
node contar.mjs pt saida.json --show
```
```bash
node ouvir_app.mjs <pasta do modelo> pt <index.json> saida.json
```
```bash
node conferir.mjs <modelo completo> <modelo leve> pt <index.json> saida.json
```
```bash
node ruido.mjs pt <index.json> <index.json de pessoas falando> [pasta para as frases cortadas]
```
```bash
bash montar_ort.sh
```
