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
- **O modelo leve** (60 MB, oferecido no celular) fica em 88,4% com som limpo na referência; não foi medido no app.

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
