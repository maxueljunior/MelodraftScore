# A busca "O que você quer fazer?" (item L48): o modelo e as provas

O app usa três coisas: o dicionário (`leve/src/ask/askWords.ts`, com as frases de `askData.ts`), o modelo pequeno
(`askModel.ts`, com `leve/src/models/ask-small.bin`) e a mistura dos dois (`askMix.ts`). O modelo só diz sobre qual função a
frase fala. Ele não escreve nada, não mexe na partitura e roda no aparelho da pessoa.

- **De onde vem:** multilingual-e5-small, da Microsoft (licença MIT, código e pesos),
  <https://huggingface.co/intfloat/multilingual-e5-small>. Ensinado aqui, com 6 das 12 camadas, só com os pedaços de
  palavra que o português e o inglês do app usam, e 8 bits por número: 17 MB no lugar de 471 MB.
- **`treino.json`:** as frases que ensinam: `[frase, função, origem]`. A função `nada` é assunto de fora do app.
- **`provas.json`:** as frases que medem, e que nunca entram no treino: `[frase, funções aceitas, prova, língua]`.
  `tambem.json` tem outras respostas que também servem. As frases foram escritas por IA, não por músicos de verdade.
- **`reais.json`** (item L48c): 280 perguntas de músicos de verdade: `[frase, funções aceitas, metade, língua, de onde veio]`. Mede-se com
  `node tools/leve/busca/reais.mjs [língua] [prova] [erros]`. Conserta-se só pela metade `trabalho`; a `prova` já foi lida uma vez, no
  L48c: para provar um ensino novo, junte frases novas. As do Music Stack Exchange são de lá, com a licença CC BY-SA, encurtadas e sem o
  nome do programa; as do musescore.org foram reescritas com palavras nossas, porque a licença do fórum não é clara. Sem nomes de pessoas.
- **O que a pessoa escreve é arrumado antes** (`asAsked`, em `askFold.ts`): sai o nome do programa ("no MuseScore 4") e o que veio todo em
  maiúsculas fica em minúsculas. Quem cita um VST ou uma soundfont tem sempre a resposta de que o app não abre (`askMix.ts`).
- **Espanhol, francês, alemão, japonês e chinês** (`es`, `fr`, `de`, `ja`, `zh`) têm cada um a sua busca, para que ensinar uma
  língua nunca mude as respostas de outra. As palavras e os textos ficam em `leve/src/ask/askData.<língua>.ts` (só quem usa o app
  nessa língua baixa), as frases em `treino.<língua>.json` e `provas.<língua>.json`, e o modelo em
  `leve/src/models/ask-small-<língua>.bin`. As funções, os lugares e os itens são os mesmos de `askData.ts`.
- **Japonês e chinês** não separam as palavras com espaço: `askCut.ts` corta a frase pela lista de palavras (`WORDS`) do arquivo
  da língua. Uma palavra que falta ali não some: fica num pedaço maior, que o dicionário não acha. A palavra nova de uma frase
  entra em `WORDS`.
- **Não é uma busca na internet.** Quem testou achou que podia perguntar qualquer coisa. Os textos (`askTexts.ts` e cada `askData`)
  dizem sempre "no Melodraft", e os exemplos são só de funções. Um texto novo segue isso, e o teste confere.
- **`lin.wat`:** a conta mais pesada, em WebAssembly (`wat2wasm lin.wat`; o resultado está em `askModel.ts`).

## A cada mudança no app

Regra do usuário (2026-12-26): toda alteração que tenha impacto nesta busca exige conferir tudo, para ver se é preciso
acrescentar algo na IA.

| O que mudou no app | O que fazer na busca |
|---|---|
| função nova | a seção "Uma função nova no app", abaixo, inteira, **em cada língua da busca** (português e inglês juntos; espanhol, francês, alemão, japonês e chinês, cada um à parte) |
| nome novo de uma função, menu, paleta ou painel | corrigir em `askData.ts` e no `askData` de cada língua; o nome antigo fica como outra palavra, porque as pessoas ainda o usam |
| função em outro lugar | corrigir o caminho, no computador, no tablet e no celular (o caminho do toque é outro) |
| função que faz algo a mais ou de outro jeito | reler a explicação dela e as frases; se já se pede outra coisa com ela, frases novas e ensinar de novo |
| função retirada | tirar das listas (`askData.ts` e o de cada língua), dos `treino*.json` e das `provas*.json`, e ensinar de novo; ou, sem ensinar, a seção "Uma função retirada, sem ensinar de novo" |
| o app passou a fazer algo que a busca diz que ele não faz (`x-...`) | tirar dali e tratar como função nova |
| barra de cima, menus ou diálogos das telas pequenas | abrir a busca e apertar "Usar agora" e "Mostrar no menu" em 1600×1000, 820×1180, 390×844 e 844×390 |

Depois, sempre:

1. `npx vitest run tests/unit/leveAsk.test.ts tests/unit/leveAskPlaces.test.ts` e `tests/e2e/leveAsk.spec.ts`. Se as paletas
   mudaram, também `node tools/leve/check-palettes.mjs`.
2. **Os testes não veem tudo.** Eles avisam de um item de menu sem função e de um caminho com nome que não existe. Não
   avisam de uma função nova só num painel, numa paleta ou numa barra, nem de uma explicação que deixou de ser verdade:
   isso se confere lendo e abrindo a função no app.
3. Se o modelo foi ensinado de novo, medir e comparar com a tabela de `docs/LEVE-REGISTRO.md`, L48: não pode piorar.
4. Dizer no fim o que foi conferido e o que mudou.

Ao juntar o ramo da busca com o `main`, vale o mesmo para tudo o que entrou no `main` enquanto ela estava à parte.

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

4. Medir, a cada mudança: `node tools/leve/busca/mede.mjs erros` e `node tools/leve/busca/reais.mjs erros`

**Uma função só, sem o modelo original** (item L53; `huggingface.co` pode estar fechado na rede da sessão): os passos 1, 2 e 4,
e no lugar do 3, em cada língua, um destes. Os dois começam do modelo que está no app:

```bash
node tools/leve/busca/acrescenta.mjs <função> [es|fr|de|ja|zh]                  # 2 minutos, sem instalar nada
python tools/leve/busca/acrescenta.py <função> pt saida.bin 4                   # 1 a 4 minutos, com torch e numpy
node tools/leve/busca/mede.mjs [língua] erros modelo=saida.bin                  # mede um arquivo antes de pôr no app
```

- O primeiro só põe uma linha na última camada; o resto fica igual, número por número. Serviu para `es`, `fr`, `ja` e `zh`.
- O segundo treina também as duas camadas de cima, preso ao que o modelo já respondia. Serviu para o português com o inglês e
  para `de` (12 épocas), onde a linha sozinha tomava frases das outras funções ("book a flight" virava o Desenhar).
- Em `treino.json` entram também frases parecidas que são de outra função ("desenha a clave" é a clave) e de assunto de fora.
- Para várias funções juntas, ou um assunto que o app não tinha, ensine de novo: as frases já estão nos arquivos.

## Uma função retirada, sem ensinar de novo

O modelo continua a responder com a função que saiu. Em `leve/src/ask/askMix.ts`, `GONE` diz quais funções entram no lugar
dela (item L72: `a-guia`, o guia que saiu, vira Nova partitura ou o Manual online; vale a que o dicionário achou primeiro). O
modelo não muda, e por isso nenhuma outra resposta muda. As frases dela passam, em `askData.ts`, no `askData` de cada língua e nos
`treino*.json`, para a função que ajuda; nas `provas*.json`, as duas valem. Quando os modelos forem ensinados de novo, tire a linha.

No L84d, `x-nuvem` ("o Melodraft não guarda na internet") virou três: salvar lá, abrir de lá e como funciona. O modelo não as
distingue, então só a frase igual à do dicionário responde sozinha; as outras mostram as três. `THERE` e `CLOUD`, no mesmo arquivo,
levam "abrir" e "salvar" para as de lá quando a frase diz "drive" ou "nuvem". Saem juntos com a linha.

## Em espanhol, francês, alemão, japonês e chinês

A linha da função em `askData.<língua>.ts` (`SAYS`: `id@o que faz@frases`) e, em `NAMES`, os nomes que não são dos menus, iguais
aos que o app mostra nessa língua: `leveAskPlaces.test.ts` confere. Uma frase que falta faz o teste da língua falhar. O modelo
começa do professor do português e do inglês, que já sabe as funções (sem ele, comece do original, com mais épocas). Uns 20
minutos por língua; aqui, em francês:

```bash
python ensina.py <pasta do e5> professor-fr.pt 6 12 --lingua fr --parte professor.pt
python ensina.py <pasta do e5> aluno-fr.pt 12 6 professor-fr.pt --lingua fr
pip install wordfreq
python empacota.py <pasta do e5> aluno-fr.pt ../../../leve/src/models/ask-small-fr.bin fr
node tools/leve/busca/mede.mjs fr erros
```

O `wordfreq` só escolhe quais pedaços de palavras ficam no modelo: a
lista dele não vai no arquivo nem no app.

O app só tem o chinês simplificado. O que se escreve em caracteres tradicionais não foi ensinado nem medido.
