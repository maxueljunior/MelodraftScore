# A busca "O que você quer fazer?" (item L45): o modelo e as provas

O app usa três coisas: o dicionário (`leve/src/ask/askWords.ts`, com as frases de `askData.ts`), o modelo pequeno
(`askModel.ts`, com `leve/src/models/ask-small.bin`) e a mistura dos dois (`askMix.ts`). O modelo só diz sobre qual função a
frase fala. Ele não escreve nada, não mexe na partitura e roda no aparelho da pessoa.

- **De onde vem:** multilingual-e5-small, da Microsoft (licença MIT, código e pesos),
  <https://huggingface.co/intfloat/multilingual-e5-small>. Ensinado aqui, com 6 das 12 camadas, só com os pedaços de
  palavra que o português e o inglês do app usam, e 8 bits por número: 17 MB no lugar de 471 MB.
- **`treino.json`:** as frases que ensinam: `[frase, função, origem]`. A função `nada` é assunto de fora do app.
- **`provas.json`:** as frases que medem, e que nunca entram no treino: `[frase, funções aceitas, prova, língua]`.
  `tambem.json` tem outras respostas que também servem. As frases foram escritas por IA, não por músicos de verdade.
- **`lin.wat`:** a conta mais pesada, em WebAssembly (`wat2wasm lin.wat`; o resultado está em `askModel.ts`).

## Uma função nova no app

1. Uma linha em `leve/src/ask/askData.ts`. O dicionário já acha a função, e `tests/unit/leveAsk.test.ts` avisa se um item do
   menu ficou de fora. `tests/unit/leveAskPlaces.test.ts` confere o lugar escrito com o que o app mostra: menus, paletas do
   motor (`tests/fixtures/palettes/cells.json`), Propriedades, Preferências, Estilo e barras. O nome que ele não acha vai para
   a lista dos conferidos à mão (`__snapshots__`): só entra nela depois de visto na tela.
2. Frases dela em `treino.json` (umas 15, em português e inglês, do jeito que se fala) e outras em `provas.json`.
3. Ensinar de novo (uns 15 minutos cada um, num computador de 4 núcleos, sem placa de vídeo). O professor tem 12 camadas; o
   aluno, 6:

```bash
python ensina.py <pasta do e5> professor.pt 9 12
python ensina.py <pasta do e5> aluno.pt 12 6 professor.pt
python empacota.py <pasta do e5> aluno.pt ../../../leve/src/models/ask-small.bin
```

4. Medir, a cada mudança: `node tools/leve/busca/mede.mjs erros`
